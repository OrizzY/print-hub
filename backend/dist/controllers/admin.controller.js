"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAdminDashboard = getAdminDashboard;
exports.listAdminMerchants = listAdminMerchants;
exports.verifyAdminMerchant = verifyAdminMerchant;
exports.listAdminOrders = listAdminOrders;
exports.getAdminEscrowOverview = getAdminEscrowOverview;
exports.processAdminPayout = processAdminPayout;
exports.refundOrderEscrow = refundOrderEscrow;
const zod_1 = require("zod");
const prisma_1 = require("../config/prisma");
const enums_1 = require("../constants/enums");
const errorHandler_1 = require("../middlewares/errorHandler");
const realtime_1 = require("../utils/realtime");
const order_controller_1 = require("./order.controller");
const verifyMerchantSchema = zod_1.z.object({
    status: zod_1.z.enum([enums_1.MerchantStatus.active, enums_1.MerchantStatus.rejected, enums_1.MerchantStatus.suspended]),
});
const processPayoutSchema = zod_1.z.object({
    action: zod_1.z.enum(['approve', 'reject']),
    note: zod_1.z.string().trim().max(300).optional(),
});
const refundOrderSchema = zod_1.z.object({
    reason: zod_1.z.string().trim().min(3, 'Alasan refund wajib diisi').max(500).optional(),
});
function getPeriodStartDate(rawPeriod) {
    if (typeof rawPeriod !== 'string')
        return null;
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
async function getAdminDashboard(req, res) {
    const since = getPeriodStartDate(req.query.period);
    const [users, merchants, orders, escrows, payouts] = await Promise.all([
        prisma_1.prisma.user.findMany({ select: { role: true } }),
        prisma_1.prisma.merchant.findMany({ select: { status: true } }),
        prisma_1.prisma.order.findMany({
            where: since ? { createdAt: { gte: since } } : undefined,
            select: { orderStatus: true, total: true, commission: true },
        }),
        prisma_1.prisma.escrowTransaction.findMany({
            where: since ? { heldAt: { gte: since } } : undefined,
            select: { status: true, grossAmount: true, commissionAmount: true, merchantAmount: true },
        }),
        prisma_1.prisma.payoutRequest.findMany({
            where: since ? { createdAt: { gte: since } } : undefined,
            select: { status: true, amount: true },
        }),
    ]);
    const paidStatuses = new Set([
        enums_1.OrderStatus.accepted,
        enums_1.OrderStatus.processing,
        enums_1.OrderStatus.ready_for_pickup,
        enums_1.OrderStatus.completed,
    ]);
    const paidOrders = orders.filter((o) => paidStatuses.has(o.orderStatus));
    const totalGmv = paidOrders.reduce((sum, o) => sum + o.total, 0);
    const totalCommission = paidOrders.reduce((sum, o) => sum + o.commission, 0);
    const totalHeld = escrows
        .filter((e) => e.status === enums_1.EscrowStatus.held)
        .reduce((sum, e) => sum + e.grossAmount, 0);
    const totalReleased = escrows
        .filter((e) => e.status === enums_1.EscrowStatus.released)
        .reduce((sum, e) => sum + e.merchantAmount, 0);
    const totalRefunded = escrows
        .filter((e) => e.status === enums_1.EscrowStatus.refunded)
        .reduce((sum, e) => sum + e.grossAmount, 0);
    const pendingPayouts = payouts.filter((p) => p.status === enums_1.PayoutStatus.pending).length;
    res.status(200).json({
        status: 'success',
        message: 'Ringkasan dashboard admin berhasil dimuat.',
        data: {
            users: {
                total: users.length,
                customers: users.filter((u) => u.role === enums_1.UserRole.customer).length,
                merchants: users.filter((u) => u.role === enums_1.UserRole.merchant).length,
                admins: users.filter((u) => u.role === enums_1.UserRole.admin).length,
            },
            merchants: {
                total: merchants.length,
                pending: merchants.filter((m) => m.status === enums_1.MerchantStatus.pending).length,
                active: merchants.filter((m) => m.status === enums_1.MerchantStatus.active).length,
                suspended: merchants.filter((m) => m.status === enums_1.MerchantStatus.suspended).length,
                rejected: merchants.filter((m) => m.status === enums_1.MerchantStatus.rejected).length,
            },
            orders: {
                total: orders.length,
                completed: orders.filter((o) => o.orderStatus === enums_1.OrderStatus.completed).length,
                in_progress: orders.filter((o) => o.orderStatus === enums_1.OrderStatus.awaiting_merchant ||
                    o.orderStatus === enums_1.OrderStatus.pending_payment ||
                    o.orderStatus === enums_1.OrderStatus.accepted ||
                    o.orderStatus === enums_1.OrderStatus.processing ||
                    o.orderStatus === enums_1.OrderStatus.ready_for_pickup).length,
                cancelled_or_rejected: orders.filter((o) => o.orderStatus === enums_1.OrderStatus.cancelled || o.orderStatus === enums_1.OrderStatus.rejected).length,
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
async function listAdminMerchants(req, res) {
    const statusFilter = typeof req.query.status === 'string' && req.query.status.trim() !== ''
        ? req.query.status.trim()
        : undefined;
    const merchants = await prisma_1.prisma.merchant.findMany({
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
async function verifyAdminMerchant(req, res) {
    const merchantId = Number(req.params.id);
    if (!Number.isInteger(merchantId) || merchantId <= 0) {
        throw new errorHandler_1.AppError(400, 'ID merchant tidak valid.');
    }
    const input = verifyMerchantSchema.parse(req.body);
    const existing = await prisma_1.prisma.merchant.findUnique({
        where: { id: merchantId },
    });
    if (!existing) {
        throw new errorHandler_1.AppError(404, 'Merchant tidak ditemukan.');
    }
    const updated = await prisma_1.prisma.merchant.update({
        where: { id: merchantId },
        data: { status: input.status },
        include: {
            user: { select: { id: true, name: true, email: true } },
        },
    });
    (0, realtime_1.broadcastRealtimeEvent)('merchant_updated', { merchantId: updated.id });
    res.status(200).json({
        status: 'success',
        message: `Status merchant berhasil diperbarui menjadi '${updated.status}'.`,
        data: updated,
    });
}
async function listAdminOrders(req, res) {
    const statusFilter = typeof req.query.status === 'string' && req.query.status.trim() !== ''
        ? req.query.status.trim()
        : undefined;
    const since = getPeriodStartDate(req.query.period);
    const orders = await prisma_1.prisma.order.findMany({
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
        data: orders.map(order_controller_1.formatOrderResponse),
    });
}
async function getAdminEscrowOverview(req, res) {
    const since = getPeriodStartDate(req.query.period);
    const [escrows, payouts] = await Promise.all([
        prisma_1.prisma.escrowTransaction.findMany({
            where: since ? { heldAt: { gte: since } } : undefined,
            include: {
                order: { select: { id: true, orderNumber: true, orderStatus: true } },
                customer: { select: { id: true, name: true, email: true } },
                merchant: { select: { id: true, storeName: true } },
            },
            orderBy: { heldAt: 'desc' },
        }),
        prisma_1.prisma.payoutRequest.findMany({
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
async function processAdminPayout(req, res) {
    const payoutId = Number(req.params.id);
    if (!Number.isInteger(payoutId) || payoutId <= 0) {
        throw new errorHandler_1.AppError(400, 'ID pencairan tidak valid.');
    }
    const input = processPayoutSchema.parse(req.body);
    const payout = await prisma_1.prisma.payoutRequest.findUnique({
        where: { id: payoutId },
        include: { merchant: { select: { userId: true } } },
    });
    if (!payout) {
        throw new errorHandler_1.AppError(404, 'Permintaan pencairan tidak ditemukan.');
    }
    if (payout.status !== enums_1.PayoutStatus.pending) {
        throw new errorHandler_1.AppError(409, `Permintaan pencairan sudah berstatus '${payout.status}'.`);
    }
    const updated = await prisma_1.prisma.$transaction(async (tx) => {
        const saved = await tx.payoutRequest.update({
            where: { id: payout.id },
            data: {
                status: input.action === 'approve' ? enums_1.PayoutStatus.approved : enums_1.PayoutStatus.rejected,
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
    (0, realtime_1.broadcastRealtimeEvent)('payout_updated', {
        merchantId: payout.merchantId,
        payoutId: updated.id,
    });
    res.status(200).json({
        status: 'success',
        message: input.action === 'approve'
            ? 'Pencairan dana merchant disetujui (simulasi transfer berhasil).'
            : 'Pencairan dana ditolak dan saldo dikembalikan ke dompet merchant.',
        data: updated,
    });
}
async function refundOrderEscrow(req, res) {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
        throw new errorHandler_1.AppError(400, 'ID pesanan tidak valid.');
    }
    const input = refundOrderSchema.parse(req.body ?? {});
    const order = await prisma_1.prisma.order.findUnique({
        where: { id: orderId },
        include: { escrow: true },
    });
    if (!order) {
        throw new errorHandler_1.AppError(404, 'Pesanan tidak ditemukan.');
    }
    if (!order.escrow || order.escrow.status !== enums_1.EscrowStatus.held) {
        throw new errorHandler_1.AppError(409, 'Pesanan tidak memiliki dana Rekening Bersama berstatus held untuk direfund.');
    }
    const reason = input.reason ?? 'Refund disetujui Admin PrintHub.';
    await prisma_1.prisma.$transaction(async (tx) => {
        await tx.escrowTransaction.update({
            where: { id: order.escrow.id },
            data: {
                status: enums_1.EscrowStatus.refunded,
                refundedAt: new Date(),
            },
        });
        await tx.payment.updateMany({
            where: { orderId: order.id, paymentStatus: enums_1.PaymentStatus.paid },
            data: { paymentStatus: enums_1.PaymentStatus.refunded },
        });
        await tx.user.update({
            where: { id: order.userId },
            data: { walletBalance: { increment: order.escrow.grossAmount } },
        });
        await tx.order.update({
            where: { id: order.id },
            data: { orderStatus: enums_1.OrderStatus.cancelled },
        });
        await tx.orderStatusHistory.create({
            data: {
                orderId: order.id,
                previousStatus: order.orderStatus,
                newStatus: enums_1.OrderStatus.cancelled,
                changedBy: req.user.id,
                note: `Dana Rekening Bersama Rp ${order.escrow.grossAmount} dikembalikan ke saldo virtual customer. Alasan: ${reason}`,
            },
        });
    });
    res.status(200).json({
        status: 'success',
        message: 'Dana Rekening Bersama berhasil dikembalikan ke saldo virtual customer.',
        data: {
            order_id: order.id,
            order_status: enums_1.OrderStatus.cancelled,
            escrow_status: enums_1.EscrowStatus.refunded,
            refunded_amount: order.escrow.grossAmount,
        },
    });
}
