import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { EscrowStatus, OrderStatus, PaymentStatus } from '../constants/enums';
import { AppError } from '../middlewares/errorHandler';
import { broadcastRealtimeEvent } from '../utils/realtime';

const ALLOWED_PAYMENT_METHODS = [
  'qris',
  'va_bca',
  'va_bni',
  'va_mandiri',
  'atm_transfer',
  'ewallet_gopay',
  'ewallet_ovo',
  'ewallet_dana',
  'sandbox_sim',
] as const;

const initiatePaymentSchema = z.object({
  order_id: z.coerce.number().int().positive('ID pesanan wajib diisi'),
  payment_method: z
    .string()
    .trim()
    .min(2, 'Metode pembayaran wajib dipilih')
    .max(50)
    .refine(
      (val) => (ALLOWED_PAYMENT_METHODS as readonly string[]).includes(val),
      'Metode pembayaran tidak dikenali.'
    ),
  amount: z.coerce.number().positive('Nominal pembayaran harus lebih dari 0').optional(),
});

const webhookSchema = z.object({
  payment_reference: z.string().trim().min(3),
  order_number: z.string().trim().min(3),
  transaction_status: z.enum(['settlement', 'capture', 'pending', 'failed', 'deny', 'expire']),
  gross_amount: z.coerce.number().nonnegative(),
  signature_key: z.string().trim().min(1),
});

export function computeWebhookSignature(params: {
  paymentReference: string;
  orderNumber: string;
  transactionStatus: string;
  grossAmount: number;
}): string {
  const payload = `${params.paymentReference}:${params.orderNumber}:${params.transactionStatus}:${params.grossAmount}`;
  return crypto
    .createHmac('sha512', env.paymentWebhookSecret)
    .update(payload)
    .digest('hex');
}

export async function initiatePayment(req: Request, res: Response): Promise<void> {
  const input = initiatePaymentSchema.parse(req.body);

  const order = await prisma.order.findUnique({
    where: { id: input.order_id },
  });

  if (!order) {
    throw new AppError(404, 'Pesanan tidak ditemukan.');
  }
  if (order.userId !== req.user!.id) {
    throw new AppError(403, 'Anda tidak diizinkan membayar pesanan milik pengguna lain.');
  }
  if (order.orderStatus === OrderStatus.awaiting_merchant) {
    throw new AppError(
      409,
      'Pesanan belum disetujui merchant. Anda baru dapat membayar setelah toko menerima pesanan.'
    );
  }
  if (order.orderStatus !== OrderStatus.pending_payment) {
    throw new AppError(
      409,
      `Pesanan berstatus '${order.orderStatus}' tidak dapat dibayar lagi.`
    );
  }
  if (order.expiresAt && order.expiresAt.getTime() < Date.now()) {
    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: { orderStatus: OrderStatus.cancelled },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: OrderStatus.pending_payment,
          newStatus: OrderStatus.cancelled,
          changedBy: null,
          note: 'Batas waktu pembayaran berakhir sebelum pembayaran dilakukan.',
        },
      });
    });
    throw new AppError(409, 'Batas waktu pembayaran pesanan sudah berakhir.');
  }

  const paymentReference = `TRX-RKB-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // Mode 1: Pembayaran langsung dengan metode pilihan customer & nominal yang diinput customer
  if (input.amount !== undefined) {
    if (Math.round(input.amount) !== Math.round(order.total)) {
      throw new AppError(
        422,
        `Nominal pembayaran harus sesuai total tagihan (Rp. ${Math.round(order.total).toLocaleString('id-ID')}).`
      );
    }

    const merchantAmount = order.subtotal;

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          orderId: order.id,
          paymentMethod: input.payment_method,
          paymentReference,
          amount: order.total,
          paymentStatus: PaymentStatus.paid,
          paidAt: new Date(),
        },
      });

      const escrow = await tx.escrowTransaction.create({
        data: {
          orderId: order.id,
          customerId: order.userId,
          merchantId: order.merchantId,
          grossAmount: order.total,
          commissionAmount: order.commission,
          merchantAmount,
          status: EscrowStatus.held,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: { orderStatus: OrderStatus.accepted },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: OrderStatus.pending_payment,
          newStatus: OrderStatus.accepted,
          changedBy: req.user!.id,
          note: `Pembayaran berhasil via ${input.payment_method.toUpperCase()} (${paymentReference}). Dana ditahan di Rekening Bersama (HELD) hingga pickup selesai.`,
        },
      });

      return { payment, escrow };
    });

    broadcastRealtimeEvent('order_updated', {
      orderId: order.id,
      merchantId: order.merchantId,
    });

    res.status(201).json({
      status: 'success',
      message:
        'Pembayaran berhasil! Dana ditahan di Rekening Bersama (Escrow) dan pesanan siap dicetak toko.',
      data: {
        payment_id: result.payment.id,
        order_id: order.id,
        order_number: order.orderNumber,
        payment_method: result.payment.paymentMethod,
        payment_reference: result.payment.paymentReference,
        amount: result.payment.amount,
        payment_status: result.payment.paymentStatus,
        order_status: OrderStatus.accepted,
        escrow_status: result.escrow.status,
      },
    });
    return;
  }

  // Mode 2: Payment Gateway Sandbox (menunggu callback webhook settlement)
  const payment = await prisma.payment.create({
    data: {
      orderId: order.id,
      paymentMethod: input.payment_method,
      paymentReference,
      amount: order.total,
      paymentStatus: PaymentStatus.pending,
    },
  });

  const sandboxSignature = computeWebhookSignature({
    paymentReference: payment.paymentReference,
    orderNumber: order.orderNumber,
    transactionStatus: 'settlement',
    grossAmount: payment.amount,
  });

  res.status(201).json({
    status: 'success',
    message: 'Pembayaran sandbox diinisiasi. Selesaikan transaksi agar dana masuk ke Rekening Bersama.',
    data: {
      payment_id: payment.id,
      order_id: order.id,
      order_number: order.orderNumber,
      payment_method: payment.paymentMethod,
      payment_reference: payment.paymentReference,
      amount: payment.amount,
      payment_status: payment.paymentStatus,
      ...(env.nodeEnv !== 'production'
        ? {
            sandbox_webhook_payload: {
              payment_reference: payment.paymentReference,
              order_number: order.orderNumber,
              transaction_status: 'settlement',
              gross_amount: payment.amount,
              signature_key: sandboxSignature,
            },
          }
        : {}),
    },
  });
}

export async function handlePaymentWebhook(req: Request, res: Response): Promise<void> {
  const input = webhookSchema.parse(req.body);

  const expectedSignature = computeWebhookSignature({
    paymentReference: input.payment_reference,
    orderNumber: input.order_number,
    transactionStatus: input.transaction_status,
    grossAmount: input.gross_amount,
  });

  if (input.signature_key !== expectedSignature) {
    throw new AppError(401, 'Signature webhook pembayaran tidak valid.');
  }

  const payment = await prisma.payment.findUnique({
    where: { paymentReference: input.payment_reference },
    include: { order: true },
  });

  if (!payment || payment.order.orderNumber !== input.order_number) {
    throw new AppError(404, 'Referensi pembayaran atau nomor pesanan tidak ditemukan.');
  }

  if (Math.round(input.gross_amount) !== Math.round(payment.amount)) {
    throw new AppError(422, 'Nominal pembayaran pada webhook tidak sesuai tagihan.');
  }

  if (payment.paymentStatus === PaymentStatus.paid) {
    res.status(200).json({
      status: 'success',
      message: 'Webhook sudah pernah diproses (idempotent). Tidak ada perubahan ganda.',
      data: {
        payment_reference: payment.paymentReference,
        payment_status: payment.paymentStatus,
        order_status: payment.order.orderStatus,
        escrow_status: EscrowStatus.held,
      },
    });
    return;
  }

  if (input.transaction_status === 'settlement' || input.transaction_status === 'capture') {
    if (payment.order.orderStatus !== OrderStatus.pending_payment) {
      throw new AppError(
        409,
        `Order berstatus '${payment.order.orderStatus}' tidak dapat dikonfirmasi pembayarannya.`
      );
    }

    const merchantAmount = payment.order.subtotal;

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          paymentStatus: PaymentStatus.paid,
          paidAt: new Date(),
        },
      });

      await tx.escrowTransaction.upsert({
        where: { orderId: payment.orderId },
        update: {
          status: EscrowStatus.held,
        },
        create: {
          orderId: payment.orderId,
          customerId: payment.order.userId,
          merchantId: payment.order.merchantId,
          grossAmount: payment.order.total,
          commissionAmount: payment.order.commission,
          merchantAmount,
          status: EscrowStatus.held,
        },
      });

      await tx.order.update({
        where: { id: payment.orderId },
        data: {
          orderStatus: OrderStatus.accepted,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: payment.orderId,
          previousStatus: OrderStatus.pending_payment,
          newStatus: OrderStatus.accepted,
          changedBy: null,
          note: `Pembayaran terkonfirmasi (${payment.paymentReference}). Dana ditahan di Rekening Bersama (HELD) dan pesanan siap dicetak.`,
        },
      });
    });

    broadcastRealtimeEvent('order_updated', {
      orderId: payment.orderId,
      merchantId: payment.order.merchantId,
    });

    res.status(200).json({
      status: 'success',
      message:
        'Webhook diproses. Dana ditahan di Rekening Bersama (HELD) dan pesanan siap dicetak (accepted).',
      data: {
        payment_reference: payment.paymentReference,
        payment_status: PaymentStatus.paid,
        order_status: OrderStatus.accepted,
        escrow_status: EscrowStatus.held,
      },
    });
    return;
  }

  if (input.transaction_status === 'failed' || input.transaction_status === 'deny') {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { paymentStatus: PaymentStatus.failed },
    });

    res.status(200).json({
      status: 'success',
      message: 'Status pembayaran diperbarui menjadi failed. Customer dapat mencoba bayar ulang.',
      data: {
        payment_reference: payment.paymentReference,
        payment_status: PaymentStatus.failed,
        order_status: payment.order.orderStatus,
      },
    });
    return;
  }

  if (input.transaction_status === 'expire') {
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: { paymentStatus: PaymentStatus.expired },
      });

      if (payment.order.orderStatus === OrderStatus.pending_payment) {
        await tx.order.update({
          where: { id: payment.orderId },
          data: { orderStatus: OrderStatus.cancelled },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: payment.orderId,
            previousStatus: OrderStatus.pending_payment,
            newStatus: OrderStatus.cancelled,
            changedBy: null,
            note: 'Pembayaran kedaluwarsa (expired). Pesanan dibatalkan.',
          },
        });
      }
    });

    res.status(200).json({
      status: 'success',
      message: 'Pembayaran kedaluwarsa. Pesanan dibatalkan.',
      data: {
        payment_reference: payment.paymentReference,
        payment_status: PaymentStatus.expired,
        order_status: OrderStatus.cancelled,
      },
    });
    return;
  }

  res.status(200).json({
    status: 'success',
    message: 'Status pembayaran masih pending.',
    data: {
      payment_reference: payment.paymentReference,
      payment_status: payment.paymentStatus,
      order_status: payment.order.orderStatus,
    },
  });
}
