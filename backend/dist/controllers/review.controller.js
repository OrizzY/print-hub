"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOrderReview = createOrderReview;
const zod_1 = require("zod");
const prisma_1 = require("../config/prisma");
const enums_1 = require("../constants/enums");
const errorHandler_1 = require("../middlewares/errorHandler");
const realtime_1 = require("../utils/realtime");
const createReviewSchema = zod_1.z.object({
    rating: zod_1.z.coerce
        .number()
        .int('Rating harus bilangan bulat')
        .min(1, 'Rating minimal 1')
        .max(5, 'Rating maksimal 5'),
    comment: zod_1.z.string().trim().max(1000).optional(),
});
async function createOrderReview(req, res) {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
        throw new errorHandler_1.AppError(400, 'ID pesanan tidak valid.');
    }
    const input = createReviewSchema.parse(req.body);
    const order = await prisma_1.prisma.order.findUnique({
        where: { id: orderId },
        include: { review: true },
    });
    if (!order) {
        throw new errorHandler_1.AppError(404, 'Pesanan tidak ditemukan.');
    }
    if (order.userId !== req.user.id) {
        throw new errorHandler_1.AppError(403, 'Anda hanya dapat mengulas pesanan milik Anda sendiri.');
    }
    if (order.orderStatus !== enums_1.OrderStatus.completed) {
        throw new errorHandler_1.AppError(409, 'Ulasan hanya dapat dikirim untuk pesanan yang sudah selesai (completed).');
    }
    if (order.review) {
        throw new errorHandler_1.AppError(409, 'Pesanan ini sudah pernah diberi ulasan (BR-32).');
    }
    const review = await prisma_1.prisma.review.create({
        data: {
            orderId: order.id,
            userId: req.user.id,
            merchantId: order.merchantId,
            rating: input.rating,
            comment: input.comment ?? null,
            isVisible: true,
        },
    });
    (0, realtime_1.broadcastRealtimeEvent)('order_updated', {
        orderId: order.id,
        merchantId: order.merchantId,
    });
    res.status(201).json({
        status: 'success',
        message: 'Terima kasih! Ulasan Anda berhasil disimpan.',
        data: review,
    });
}
