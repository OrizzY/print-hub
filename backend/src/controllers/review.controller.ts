import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { OrderStatus } from '../constants/enums';
import { AppError } from '../middlewares/errorHandler';
import { broadcastRealtimeEvent } from '../utils/realtime';

const createReviewSchema = z.object({
  rating: z.coerce
    .number()
    .int('Rating harus bilangan bulat')
    .min(1, 'Rating minimal 1')
    .max(5, 'Rating maksimal 5'),
  comment: z.string().trim().max(1000).optional(),
});

export async function createOrderReview(req: Request, res: Response): Promise<void> {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new AppError(400, 'ID pesanan tidak valid.');
  }

  const input = createReviewSchema.parse(req.body);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { review: true },
  });

  if (!order) {
    throw new AppError(404, 'Pesanan tidak ditemukan.');
  }
  if (order.userId !== req.user!.id) {
    throw new AppError(403, 'Anda hanya dapat mengulas pesanan milik Anda sendiri.');
  }
  if (order.orderStatus !== OrderStatus.completed) {
    throw new AppError(
      409,
      'Ulasan hanya dapat dikirim untuk pesanan yang sudah selesai (completed).'
    );
  }
  if (order.review) {
    throw new AppError(409, 'Pesanan ini sudah pernah diberi ulasan (BR-32).');
  }

  const review = await prisma.review.create({
    data: {
      orderId: order.id,
      userId: req.user!.id,
      merchantId: order.merchantId,
      rating: input.rating,
      comment: input.comment ?? null,
      isVisible: true,
    },
  });

  broadcastRealtimeEvent('order_updated', {
    orderId: order.id,
    merchantId: order.merchantId,
  });

  res.status(201).json({
    status: 'success',
    message: 'Terima kasih! Ulasan Anda berhasil disimpan.',
    data: review,
  });
}
