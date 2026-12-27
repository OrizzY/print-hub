import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import {
  EscrowStatus,
  MerchantStatus,
  OrderStatus,
  PaymentStatus,
  PayoutStatus,
  UserRole,
} from '../constants/enums';
import { AppError } from '../middlewares/errorHandler';
import { broadcastRealtimeEvent } from '../utils/realtime';
import { formatOrderResponse } from './order.controller';

const verifyMerchantSchema = z.object({
  status: z.enum([MerchantStatus.active, MerchantStatus.rejected, MerchantStatus.suspended]),
});

const processPayoutSchema = z.object({
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional(),
});

const refundOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Alasan refund wajib diisi').max(500).optional(),
});

function getPeriodStartDate(rawPeriod: unknown): Date | null {
  if (typeof rawPeriod !== 'string') return null;
  const period = rawPeriod.trim().toLowerCase();
  const now = new Date();

  if (period === '1w') {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  if (period === '1m') {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 1);
    return d;
  }
  if (period === '1y') {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - 1);
    return d;
  }
  return null;
}

export async function getAdminDashboard(req: Request, res: Response): Promise<void> {
  const since = getPeriodStartDate(req.query.period);

  const [users, merchants, orders, escrows, payouts] = await Promise.all([
    prisma.user.findMany({ select: { role: true } }),
    prisma.merchant.findMany({ select: { status: true } }),
    prisma.order.findMany({
      where: since ? { createdAt: { gte: since } } : undefined,
      select: { orderStatus: true, total: true, commission: true },
    }),
    prisma.escrowTransaction.findMany({
      where: since ? { heldAt: { gte: since } } : undefined,
      select: { status: true, grossAmount: true, commissionAmount: true, merchantAmount: true },
    }),
    prisma.payoutRequest.findMany({
      where: since ? { createdAt: { gte: since } } : undefined,
      select: { status: true, amount: true },
    }),
  ]);

  const paidStatuses = new Set<string>([
    OrderStatus.accepted,
    OrderStatus.processing,
    OrderStatus.ready_for_pickup,
    OrderStatus.completed,
  ]);

  const paidOrders = orders.filter((o) => paidStatuses.has(o.orderStatus));
  const totalGmv = paidOrders.reduce((sum, o) => sum + o.total, 0);
  const totalCommission = paidOrders.reduce((sum, o) => sum + o.commission, 0);

  const totalHeld = escrows
    .filter((e) => e.status === EscrowStatus.held)
    .reduce((sum, e) => sum + e.grossAmount, 0);
  const totalReleased = escrows
    .filter((e) => e.status === EscrowStatus.released)
    .reduce((sum, e) => sum + e.merchantAmount, 0);
  const totalRefunded = escrows
    .filter((e) => e.status === EscrowStatus.refunded)
    .reduce((sum, e) => sum + e.grossAmount, 0);
  const pendingPayouts = payouts.filter((p) => p.status === PayoutStatus.pending).length;

  res.status(200).json({
    status: 'success',
    message: 'Ringkasan dashboard admin berhasil dimuat.',
    data: {
      users: {
        total: users.length,
        customers: users.filter((u) => u.role === UserRole.customer).length,
        merchants: users.filter((u) => u.role === UserRole.merchant).length,
        admins: users.filter((u) => u.role === UserRole.admin).length,
      },
      merchants: {
        total: merchants.length,
        pending: merchants.filter((m) => m.status === MerchantStatus.pending).length,
        active: merchants.filter((m) => m.status === MerchantStatus.active).length,
        suspended: merchants.filter((m) => m.status === MerchantStatus.suspended).length,
        rejected: merchants.filter((m) => m.status === MerchantStatus.rejected).length,
      },
      orders: {
        total: orders.length,
        completed: orders.filter((o) => o.orderStatus === OrderStatus.completed).length,
        in_progress: orders.filter(
          (o) =>
            o.orderStatus === OrderStatus.awaiting_merchant ||
            o.orderStatus === OrderStatus.pending_payment ||
            o.orderStatus === OrderStatus.accepted ||
            o.orderStatus === OrderStatus.processing ||
            o.orderStatus === OrderStatus.ready_for_pickup
        ).length,
        cancelled_or_rejected: orders.filter(
          (o) =>
            o.orderStatus === OrderStatus.cancelled || o.orderStatus === OrderStatus.rejected
        ).length,
      },
      revenue: {
        total_gmv: totalGmv,
        total_commission: totalCommission,
      },
      escrow: {
        total_held: totalHeld,
        total_released: totalReleased,
        total_refunded: totalRefunded,
        pending_payouts: pendingPayouts,
      },
    },
  });
}

export async function listAdminMerchants(req: Request, res: Response): Promise<void> {
  const statusFilter =
    typeof req.query.status === 'string' && req.query.status.trim() !== ''
      ? req.query.status.trim()
      : undefined;

  const merchants = await prisma.merchant.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      _count: { select: { products: true, orders: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.status(200).json({
    status: 'success',
    message: 'Daftar seluruh merchant berhasil dimuat.',
    data: merchants,
  });
}

export async function verifyAdminMerchant(req: Request, res: Response): Promise<void> {
  const merchantId = Number(req.params.id);
  if (!Number.isInteger(merchantId) || merchantId <= 0) {
    throw new AppError(400, 'ID merchant tidak valid.');
  }

  const input = verifyMerchantSchema.parse(req.body);

  const existing = await prisma.merchant.findUnique({
    where: { id: merchantId },
  });
  if (!existing) {
    throw new AppError(404, 'Merchant tidak ditemukan.');
  }

  const updated = await prisma.merchant.update({
    where: { id: merchantId },
    data: { status: input.status },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  broadcastRealtimeEvent('merchant_updated', { merchantId: updated.id });

  res.status(200).json({
    status: 'success',
    message: `Status merchant berhasil diperbarui menjadi '${updated.status}'.`,
    data: updated,
  });
}

export async function listAdminOrders(req: Request, res: Response): Promise<void> {
  const statusFilter =
    typeof req.query.status === 'string' && req.query.status.trim() !== ''
      ? req.query.status.trim()
      : undefined;
  const since = getPeriodStartDate(req.query.period);

  const orders = await prisma.order.findMany({
    where: {
      ...(statusFilter ? { orderStatus: statusFilter } : {}),
      ...(since ? { createdAt: { gte: since } } : {}),
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      merchant: { select: { id: true, storeName: true } },
      items: true,
      payments: { orderBy: { createdAt: 'desc' } },
      escrow: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  res.status(200).json({
    status: 'success',
    message: 'Daftar seluruh pesanan platform berhasil dimuat.',
    data: orders.map(formatOrderResponse),
  });
}

export async function getAdminEscrowOverview(req: Request, res: Response): Promise<void> {
  const since = getPeriodStartDate(req.query.period);

  const [escrows, payouts] = await Promise.all([
    prisma.escrowTransaction.findMany({
      where: since ? { heldAt: { gte: since } } : undefined,
      include: {
        order: { select: { id: true, orderNumber: true, orderStatus: true } },
        customer: { select: { id: true, name: true, email: true } },
        merchant: { select: { id: true, storeName: true } },
      },
      orderBy: { heldAt: 'desc' },
    }),
    prisma.payoutRequest.findMany({
      where: since ? { createdAt: { gte: since } } : undefined,
      include: {
        merchant: { select: { id: true, storeName: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  res.status(200).json({
    status: 'success',
    message: 'Data Rekening Bersama & pencairan berhasil dimuat.',
    data: {
      escrow_transactions: escrows,
      payout_requests: payouts,
    },
  });
}

export async function processAdminPayout(req: Request, res: Response): Promise<void> {
  const payoutId = Number(req.params.id);
  if (!Number.isInteger(payoutId) || payoutId <= 0) {
    throw new AppError(400, 'ID pencairan tidak valid.');
  }

  const input = processPayoutSchema.parse(req.body);

  const payout = await prisma.payoutRequest.findUnique({
    where: { id: payoutId },
    include: { merchant: { select: { userId: true } } },
  });

  if (!payout) {
    throw new AppError(404, 'Permintaan pencairan tidak ditemukan.');
  }
  if (payout.status !== PayoutStatus.pending) {
    throw new AppError(409, `Permintaan pencairan sudah berstatus '${payout.status}'.`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.payoutRequest.update({
      where: { id: payout.id },
      data: {
        status: input.action === 'approve' ? PayoutStatus.approved : PayoutStatus.rejected,
        note: input.note ?? null,
        processedAt: new Date(),
      },
    });

    if (input.action === 'reject') {
      await tx.user.update({
        where: { id: payout.merchant.userId },
        data: { walletBalance: { increment: payout.amount } },
      });
    }

    return saved;
  });

  broadcastRealtimeEvent('payout_updated', {
    merchantId: payout.merchantId,
    payoutId: updated.id,
  });

  res.status(200).json({
    status: 'success',
    message:
      input.action === 'approve'
        ? 'Pencairan dana merchant disetujui (simulasi transfer berhasil).'
        : 'Pencairan dana ditolak dan saldo dikembalikan ke dompet merchant.',
    data: updated,
  });
}

export async function refundOrderEscrow(req: Request, res: Response): Promise<void> {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new AppError(400, 'ID pesanan tidak valid.');
  }

  const input = refundOrderSchema.parse(req.body ?? {});

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { escrow: true },
  });

  if (!order) {
    throw new AppError(404, 'Pesanan tidak ditemukan.');
  }
  if (!order.escrow || order.escrow.status !== EscrowStatus.held) {
    throw new AppError(409, 'Pesanan tidak memiliki dana Rekening Bersama berstatus held untuk direfund.');
  }

  const reason = input.reason ?? 'Refund disetujui Admin PrintHub.';

  await prisma.$transaction(async (tx) => {
    await tx.escrowTransaction.update({
      where: { id: order.escrow!.id },
      data: {
        status: EscrowStatus.refunded,
        refundedAt: new Date(),
      },
    });

    await tx.payment.updateMany({
      where: { orderId: order.id, paymentStatus: PaymentStatus.paid },
      data: { paymentStatus: PaymentStatus.refunded },
    });

    await tx.user.update({
      where: { id: order.userId },
      data: { walletBalance: { increment: order.escrow!.grossAmount } },
    });

    await tx.order.update({
      where: { id: order.id },
      data: { orderStatus: OrderStatus.cancelled },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: order.orderStatus,
        newStatus: OrderStatus.cancelled,
        changedBy: req.user!.id,
        note: `Dana Rekening Bersama Rp ${order.escrow!.grossAmount} dikembalikan ke saldo virtual customer. Alasan: ${reason}`,
      },
    });
  });

  res.status(200).json({
    status: 'success',
    message: 'Dana Rekening Bersama berhasil dikembalikan ke saldo virtual customer.',
    data: {
      order_id: order.id,
      order_status: OrderStatus.cancelled,
      escrow_status: EscrowStatus.refunded,
      refunded_amount: order.escrow.grossAmount,
    },
  });
}
