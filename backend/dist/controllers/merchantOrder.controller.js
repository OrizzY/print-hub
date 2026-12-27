"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listMerchantOrders = listMerchantOrders;
exports.acceptMerchantOrder = acceptMerchantOrder;
exports.rejectMerchantOrder = rejectMerchantOrder;
exports.startProcessingOrder = startProcessingOrder;
exports.markOrderReadyForPickup = markOrderReadyForPickup;
exports.verifyOrderPickup = verifyOrderPickup;
const zod_1 = require("zod");
const prisma_1 = require("../config/prisma");
const enums_1 = require("../constants/enums");
const errorHandler_1 = require("../middlewares/errorHandler");
const pickupCode_1 = require("../utils/pickupCode");
const realtime_1 = require("../utils/realtime");
const order_controller_1 = require("./order.controller");
const rejectOrderSchema = zod_1.z.object({
    rejection_reason: zod_1.z
        .string()
        .trim()
        .min(3, 'Alasan penolakan wajib diisi minimal 3 karakter.')
        .max(500),
});
const pickupVerifySchema = zod_1.z.object({
    pickup_code: zod_1.z.string().trim().min(3, 'Kode pickup wajib diisi.').max(20),
});
function parsePositiveInt(raw, label) {
    const num = Number(raw);
    if (!Number.isInteger(num) || num <= 0) {
        throw new errorHandler_1.AppError(400, `${label} tidak valid.`);
    }
    return num;
}
async function getMerchantOrderOrThrow(userId, orderId) {
    const merchant = await prisma_1.prisma.merchant.findUnique({
        where: { userId },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Profil toko merchant tidak ditemukan.');
    }
    const order = await prisma_1.prisma.order.findUnique({
        where: { id: orderId },
        include: { payments: true, escrow: true },
    });
    if (!order) {
        throw new errorHandler_1.AppError(404, 'Pesanan tidak ditemukan.');
    }
    if (order.merchantId !== merchant.id) {
        throw new errorHandler_1.AppError(403, 'Anda tidak diizinkan mengakses pesanan milik merchant lain.');
    }
    return { merchant, order };
}
function assertOrderPaid(payments) {
    const isPaid = payments.some((p) => p.paymentStatus === enums_1.PaymentStatus.paid);
    if (!isPaid) {
        throw new errorHandler_1.AppError(409, 'Pesanan belum dibayar ke Rekening Bersama (payment_status belum paid). Proses cetak ditolak (BR-20).');
    }
}
async function listMerchantOrders(req, res) {
    const merchant = await prisma_1.prisma.merchant.findUnique({
        where: { userId: req.user.id },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Profil toko merchant tidak ditemukan.');
    }
    const statusFilter = typeof req.query.status === 'string' && req.query.status.trim() !== ''
        ? req.query.status.trim()
        : undefined;
    const orders = await prisma_1.prisma.order.findMany({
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
        data: orders.map(order_controller_1.formatOrderResponse),
    });
}
// Alur Baru: Merchant menyetujui pengajuan pesanan -> status menjadi pending_payment (buka pembayaran customer)
async function acceptMerchantOrder(req, res) {
    const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
    const { order } = await getMerchantOrderOrThrow(req.user.id, orderId);
    if (order.orderStatus !== enums_1.OrderStatus.awaiting_merchant) {
        throw new errorHandler_1.AppError(409, `Pesanan berstatus '${order.orderStatus}' tidak dapat disetujui. Harus berstatus 'awaiting_merchant'.`);
    }
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const updated = await prisma_1.prisma.$transaction(async (tx) => {
        const saved = await tx.order.update({
            where: { id: order.id },
            data: {
                orderStatus: enums_1.OrderStatus.pending_payment,
                expiresAt,
            },
        });
        await tx.orderStatusHistory.create({
            data: {
                orderId: order.id,
                previousStatus: enums_1.OrderStatus.awaiting_merchant,
                newStatus: enums_1.OrderStatus.pending_payment,
                changedBy: req.user.id,
                note: 'Pesanan disetujui merchant. Pembayaran dibuka untuk customer (batas 15 menit).',
            },
        });
        return saved;
    });
    (0, realtime_1.broadcastRealtimeEvent)('order_updated', {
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
async function rejectMerchantOrder(req, res) {
    const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
    const input = rejectOrderSchema.parse(req.body);
    const { order } = await getMerchantOrderOrThrow(req.user.id, orderId);
    if (order.orderStatus !== enums_1.OrderStatus.awaiting_merchant) {
        throw new errorHandler_1.AppError(409, `Pesanan berstatus '${order.orderStatus}' tidak dapat ditolak. Harus berstatus 'awaiting_merchant'.`);
    }
    const updated = await prisma_1.prisma.$transaction(async (tx) => {
        const saved = await tx.order.update({
            where: { id: order.id },
            data: {
                orderStatus: enums_1.OrderStatus.rejected,
                rejectionReason: input.rejection_reason,
            },
        });
        await tx.orderStatusHistory.create({
            data: {
                orderId: order.id,
                previousStatus: enums_1.OrderStatus.awaiting_merchant,
                newStatus: enums_1.OrderStatus.rejected,
                changedBy: req.user.id,
                note: `Pengajuan pesanan ditolak merchant: ${input.rejection_reason}.`,
            },
        });
        return saved;
    });
    (0, realtime_1.broadcastRealtimeEvent)('order_updated', {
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
async function startProcessingOrder(req, res) {
    const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
    const { order } = await getMerchantOrderOrThrow(req.user.id, orderId);
    assertOrderPaid(order.payments);
    if (order.orderStatus !== enums_1.OrderStatus.accepted) {
        throw new errorHandler_1.AppError(409, `Pesanan berstatus '${order.orderStatus}' tidak dapat diproses cetak. Harus berstatus 'accepted' (sudah dibayar).`);
    }
    const updated = await prisma_1.prisma.$transaction(async (tx) => {
        const saved = await tx.order.update({
            where: { id: order.id },
            data: { orderStatus: enums_1.OrderStatus.processing },
        });
        await tx.orderStatusHistory.create({
            data: {
                orderId: order.id,
                previousStatus: enums_1.OrderStatus.accepted,
                newStatus: enums_1.OrderStatus.processing,
                changedBy: req.user.id,
                note: 'Merchant mulai mencetak dokumen.',
            },
        });
        return saved;
    });
    (0, realtime_1.broadcastRealtimeEvent)('order_updated', {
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
async function markOrderReadyForPickup(req, res) {
    const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
    const { order } = await getMerchantOrderOrThrow(req.user.id, orderId);
    assertOrderPaid(order.payments);
    if (order.orderStatus !== enums_1.OrderStatus.processing) {
        throw new errorHandler_1.AppError(409, `Pesanan berstatus '${order.orderStatus}' belum dapat ditandai siap diambil. Harus berstatus 'processing'.`);
    }
    const pickupCode = (0, pickupCode_1.generatePickupCode)();
    const updated = await prisma_1.prisma.$transaction(async (tx) => {
        const saved = await tx.order.update({
            where: { id: order.id },
            data: {
                orderStatus: enums_1.OrderStatus.ready_for_pickup,
                pickupCode,
            },
        });
        await tx.orderStatusHistory.create({
            data: {
                orderId: order.id,
                previousStatus: enums_1.OrderStatus.processing,
                newStatus: enums_1.OrderStatus.ready_for_pickup,
                changedBy: req.user.id,
                note: 'Pesanan selesai dicetak dan siap diambil oleh customer.',
            },
        });
        return saved;
    });
    (0, realtime_1.broadcastRealtimeEvent)('order_updated', {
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
async function verifyOrderPickup(req, res) {
    const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
    const input = pickupVerifySchema.parse(req.body);
    const { merchant, order } = await getMerchantOrderOrThrow(req.user.id, orderId);
    if (order.orderStatus !== enums_1.OrderStatus.ready_for_pickup) {
        throw new errorHandler_1.AppError(409, `Verifikasi pickup ditolak. Status pesanan saat ini '${order.orderStatus}', bukan 'ready_for_pickup'.`);
    }
    if (!order.pickupCode || input.pickup_code.toUpperCase() !== order.pickupCode.toUpperCase()) {
        throw new errorHandler_1.AppError(400, 'Kode pickup tidak valid. Pastikan kode sesuai dengan milik customer.');
    }
    const completedAt = new Date();
    const result = await prisma_1.prisma.$transaction(async (tx) => {
        const saved = await tx.order.update({
            where: { id: order.id },
            data: {
                orderStatus: enums_1.OrderStatus.completed,
            },
        });
        let releasedAmount = 0;
        if (order.escrow && order.escrow.status === enums_1.EscrowStatus.held) {
            await tx.escrowTransaction.update({
                where: { id: order.escrow.id },
                data: {
                    status: enums_1.EscrowStatus.released,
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
                previousStatus: enums_1.OrderStatus.ready_for_pickup,
                newStatus: enums_1.OrderStatus.completed,
                changedBy: req.user.id,
                note: releasedAmount > 0
                    ? `Kode pickup terverifikasi. Pesanan selesai & dana Rekening Bersama sebesar Rp ${releasedAmount} dilepas ke saldo merchant.`
                    : 'Kode pickup terverifikasi. Hasil cetakan telah diserahkan ke customer.',
            },
        });
        return { saved, releasedAmount };
    });
    (0, realtime_1.broadcastRealtimeEvent)('order_updated', {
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
