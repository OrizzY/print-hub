import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { EscrowStatus, OrderStatus, PaymentStatus } from '../constants/enums';
import { AppError } from '../middlewares/errorHandler';
import { generatePickupCode } from '../utils/pickupCode';
import { broadcastRealtimeEvent } from '../utils/realtime';
import { formatOrderResponse } from './order.controller';

const rejectOrderSchema = z.object({
  rejection_reason: z
    .string()
    .trim()
    .min(3, 'Alasan penolakan wajib diisi minimal 3 karakter.')
    .max(500),
});

const pickupVerifySchema = z.object({
  pickup_code: z.string().trim().min(3, 'Kode pickup wajib diisi.').max(20),
});

function parsePositiveInt(raw: string, label: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, `${label} tidak valid.`);
  }
  return num;
}

async function getMerchantOrderOrThrow(userId: number, orderId: number) {
  const merchant = await prisma.merchant.findUnique({
    where: { userId },
  });
  if (!merchant) {
    throw new AppError(404, 'Profil toko merchant tidak ditemukan.');
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payments: true, escrow: true },
  });
  if (!order) {
    throw new AppError(404, 'Pesanan tidak ditemukan.');
  }
  if (order.merchantId !== merchant.id) {
    throw new AppError(403, 'Anda tidak diizinkan mengakses pesanan milik merchant lain.');
  }

  return { merchant, order };
}

function assertOrderPaid(payments: Array<{ paymentStatus: string }>): void {
  const isPaid = payments.some((p) => p.paymentStatus === PaymentStatus.paid);
  if (!isPaid) {
    throw new AppError(
      409,
      'Pesanan belum dibayar ke Rekening Bersama (payment_status belum paid). Proses cetak ditolak (BR-20).'
    );
  }
}

export async function listMerchantOrders(req: Request, res: Response): Promise<void> {
  const merchant = await prisma.merchant.findUnique({
    where: { userId: req.user!.id },
  });
  if (!merchant) {
    throw new AppError(404, 'Profil toko merchant tidak ditemukan.');
  }

  const statusFilter =
    typeof req.query.status === 'string' && req.query.status.trim() !== ''
      ? req.query.status.trim()
      : undefined;

  const orders = await prisma.order.findMany({
    where: {
      merchantId: merchant.id,
      ...(statusFilter ? { orderStatus: statusFilter } : {}),
    },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      items: {
        include: {
          documents: {
            select: { id: true, fileName: true, fileSize: true, pageCount: true, mimeType: true },
          },
        },
      },
      payments: { orderBy: { createdAt: 'desc' } },
      escrow: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.status(200).json({
    status: 'success',
    message: 'Daftar pesanan masuk berhasil dimuat.',
    data: orders.map(formatOrderResponse),
  });
}

// Alur Baru: Merchant menyetujui pengajuan pesanan -> status menjadi pending_payment (buka pembayaran customer)
export async function acceptMerchantOrder(req: Request, res: Response): Promise<void> {
  const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
  const { order } = await getMerchantOrderOrThrow(req.user!.id, orderId);

  if (order.orderStatus !== OrderStatus.awaiting_merchant) {
    throw new AppError(
      409,
      `Pesanan berstatus '${order.orderStatus}' tidak dapat disetujui. Harus berstatus 'awaiting_merchant'.`
    );
  }

  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: OrderStatus.pending_payment,
        expiresAt,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: OrderStatus.awaiting_merchant,
        newStatus: OrderStatus.pending_payment,
        changedBy: req.user!.id,
        note: 'Pesanan disetujui merchant. Pembayaran dibuka untuk customer (batas 15 menit).',
      },
    });

    return saved;
  });

  broadcastRealtimeEvent('order_updated', {
    orderId: updated.id,
    merchantId: updated.merchantId,
  });

  res.status(200).json({
    status: 'success',
    message: 'Pesanan disetujui! Menunggu customer melakukan pembayaran ke Rekening Bersama.',
    data: {
      order_id: updated.id,
      order_status: updated.orderStatus,
      expires_at: updated.expiresAt,
    },
  });
}

// Alur Baru: Merchant menolak sebelum customer membayar -> langsung rejected tanpa perlu refund
export async function rejectMerchantOrder(req: Request, res: Response): Promise<void> {
  const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
  const input = rejectOrderSchema.parse(req.body);
  const { order } = await getMerchantOrderOrThrow(req.user!.id, orderId);

  if (order.orderStatus !== OrderStatus.awaiting_merchant) {
    throw new AppError(
      409,
      `Pesanan berstatus '${order.orderStatus}' tidak dapat ditolak. Harus berstatus 'awaiting_merchant'.`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: OrderStatus.rejected,
        rejectionReason: input.rejection_reason,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: OrderStatus.awaiting_merchant,
        newStatus: OrderStatus.rejected,
        changedBy: req.user!.id,
        note: `Pengajuan pesanan ditolak merchant: ${input.rejection_reason}.`,
      },
    });

    return saved;
  });

  broadcastRealtimeEvent('order_updated', {
    orderId: updated.id,
    merchantId: updated.merchantId,
  });

  res.status(200).json({
    status: 'success',
    message: 'Pengajuan pesanan ditolak (customer belum melakukan pembayaran).',
    data: {
      order_id: updated.id,
      order_status: updated.orderStatus,
      rejection_reason: updated.rejectionReason,
    },
  });
}

export async function startProcessingOrder(req: Request, res: Response): Promise<void> {
  const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
  const { order } = await getMerchantOrderOrThrow(req.user!.id, orderId);

  assertOrderPaid(order.payments);

  if (order.orderStatus !== OrderStatus.accepted) {
    throw new AppError(
      409,
      `Pesanan berstatus '${order.orderStatus}' tidak dapat diproses cetak. Harus berstatus 'accepted' (sudah dibayar).`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.order.update({
      where: { id: order.id },
      data: { orderStatus: OrderStatus.processing },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: OrderStatus.accepted,
        newStatus: OrderStatus.processing,
        changedBy: req.user!.id,
        note: 'Merchant mulai mencetak dokumen.',
      },
    });

    return saved;
  });

  broadcastRealtimeEvent('order_updated', {
    orderId: updated.id,
    merchantId: updated.merchantId,
  });

  res.status(200).json({
    status: 'success',
    message: 'Status pesanan diperbarui menjadi sedang diproses cetak.',
    data: {
      order_id: updated.id,
      order_status: updated.orderStatus,
    },
  });
}

export async function markOrderReadyForPickup(req: Request, res: Response): Promise<void> {
  const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
  const { order } = await getMerchantOrderOrThrow(req.user!.id, orderId);

  assertOrderPaid(order.payments);

  if (order.orderStatus !== OrderStatus.processing) {
    throw new AppError(
      409,
      `Pesanan berstatus '${order.orderStatus}' belum dapat ditandai siap diambil. Harus berstatus 'processing'.`
    );
  }

  const pickupCode = generatePickupCode();

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: OrderStatus.ready_for_pickup,
        pickupCode,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: OrderStatus.processing,
        newStatus: OrderStatus.ready_for_pickup,
        changedBy: req.user!.id,
        note: 'Pesanan selesai dicetak dan siap diambil oleh customer.',
      },
    });

    return saved;
  });

  broadcastRealtimeEvent('order_updated', {
    orderId: updated.id,
    merchantId: updated.merchantId,
  });

  res.status(200).json({
    status: 'success',
    message: 'Pesanan siap diambil. Kode pickup telah diterbitkan.',
    data: {
      order_id: updated.id,
      order_status: updated.orderStatus,
      pickup_code: updated.pickupCode,
    },
  });
}

export async function verifyOrderPickup(req: Request, res: Response): Promise<void> {
  const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
  const input = pickupVerifySchema.parse(req.body);
  const { merchant, order } = await getMerchantOrderOrThrow(req.user!.id, orderId);

  if (order.orderStatus !== OrderStatus.ready_for_pickup) {
    throw new AppError(
      409,
      `Verifikasi pickup ditolak. Status pesanan saat ini '${order.orderStatus}', bukan 'ready_for_pickup'.`
    );
  }

  if (!order.pickupCode || input.pickup_code.toUpperCase() !== order.pickupCode.toUpperCase()) {
    throw new AppError(400, 'Kode pickup tidak valid. Pastikan kode sesuai dengan milik customer.');
  }

  const completedAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const saved = await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: OrderStatus.completed,
      },
    });

    let releasedAmount = 0;
    if (order.escrow && order.escrow.status === EscrowStatus.held) {
      await tx.escrowTransaction.update({
        where: { id: order.escrow.id },
        data: {
          status: EscrowStatus.released,
          releasedAt: completedAt,
        },
      });

      await tx.user.update({
        where: { id: merchant.userId },
        data: {
          walletBalance: { increment: order.escrow.merchantAmount },
        },
      });

      releasedAmount = order.escrow.merchantAmount;
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: OrderStatus.ready_for_pickup,
        newStatus: OrderStatus.completed,
        changedBy: req.user!.id,
        note:
          releasedAmount > 0
            ? `Kode pickup terverifikasi. Pesanan selesai & dana Rekening Bersama sebesar Rp ${releasedAmount} dilepas ke saldo merchant.`
            : 'Kode pickup terverifikasi. Hasil cetakan telah diserahkan ke customer.',
      },
    });

    return { saved, releasedAmount };
  });

  broadcastRealtimeEvent('order_updated', {
    orderId: result.saved.id,
    merchantId: result.saved.merchantId,
  });

  res.status(200).json({
    status: 'success',
    message: 'Verifikasi pickup berhasil. Pesanan selesai dan dana Rekening Bersama dilepas ke saldo toko.',
    data: {
      order_id: result.saved.id,
      order_status: result.saved.orderStatus,
      completed_at: completedAt.toISOString(),
      escrow_released_amount: result.releasedAmount,
    },
  });
}
