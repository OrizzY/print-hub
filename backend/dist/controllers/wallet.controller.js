"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerWallet = getCustomerWallet;
exports.topupCustomerWallet = topupCustomerWallet;
exports.getMerchantWallet = getMerchantWallet;
exports.createMerchantPayout = createMerchantPayout;
const zod_1 = require("zod");
const prisma_1 = require("../config/prisma");
const enums_1 = require("../constants/enums");
const errorHandler_1 = require("../middlewares/errorHandler");
const realtime_1 = require("../utils/realtime");
const topupSchema = zod_1.z.object({
    amount: zod_1.z.coerce
        .number()
        .min(10000, 'Minimal top-up simulasi Rp 10.000')
        .max(10000000, 'Maksimal top-up simulasi Rp 10.000.000'),
});
const payoutRequestSchema = zod_1.z.object({
    amount: zod_1.z.coerce.number().min(10000, 'Minimal pencairan dana Rp 10.000'),
    bank_name: zod_1.z.string().trim().min(2, 'Nama bank/e-wallet wajib diisi').max(50),
    account_number: zod_1.z.string().trim().min(5, 'Nomor rekening wajib diisi').max(40),
    account_name: zod_1.z.string().trim().min(2, 'Nama pemilik rekening wajib diisi').max(100),
});
async function getCustomerWallet(req, res) {
    const [user, escrows] = await Promise.all([
        prisma_1.prisma.user.findUnique({
            where: { id: req.user.id },
            select: { walletBalance: true },
        }),
        prisma_1.prisma.escrowTransaction.findMany({
            where: { customerId: req.user.id },
            include: {
                order: { select: { id: true, orderNumber: true, orderStatus: true } },
                merchant: { select: { id: true, storeName: true } },
            },
            orderBy: { heldAt: 'desc' },
        }),
    ]);
    const heldBalance = escrows
        .filter((e) => e.status === enums_1.EscrowStatus.held)
        .reduce((sum, e) => sum + e.grossAmount, 0);
    res.status(200).json({
        status: 'success',
        message: 'Saldo virtual customer berhasil dimuat.',
        data: {
            wallet_balance: user?.walletBalance ?? 0,
            held_in_escrow: heldBalance,
            escrow_transactions: escrows,
        },
    });
}
async function topupCustomerWallet(req, res) {
    const input = topupSchema.parse(req.body);
    const updated = await prisma_1.prisma.user.update({
        where: { id: req.user.id },
        data: { walletBalance: { increment: input.amount } },
        select: { walletBalance: true },
    });
    res.status(200).json({
        status: 'success',
        message: `Top-up simulasi sebesar Rp ${input.amount.toLocaleString('id-ID')} berhasil.`,
        data: {
            wallet_balance: updated.walletBalance,
        },
    });
}
async function getMerchantWallet(req, res) {
    const merchant = await prisma_1.prisma.merchant.findUnique({
        where: { userId: req.user.id },
        include: { user: { select: { walletBalance: true } } },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Profil toko merchant tidak ditemukan.');
    }
    const [escrows, payouts] = await Promise.all([
        prisma_1.prisma.escrowTransaction.findMany({
            where: { merchantId: merchant.id },
            include: {
                order: { select: { id: true, orderNumber: true, orderStatus: true } },
                customer: { select: { id: true, name: true } },
            },
            orderBy: { heldAt: 'desc' },
        }),
        prisma_1.prisma.payoutRequest.findMany({
            where: { merchantId: merchant.id },
            orderBy: { createdAt: 'desc' },
        }),
    ]);
    const heldBalance = escrows
        .filter((e) => e.status === enums_1.EscrowStatus.held)
        .reduce((sum, e) => sum + e.merchantAmount, 0);
    const totalEarned = escrows
        .filter((e) => e.status === enums_1.EscrowStatus.released)
        .reduce((sum, e) => sum + e.merchantAmount, 0);
    res.status(200).json({
        status: 'success',
        message: 'Dompet toko berhasil dimuat.',
        data: {
            available_balance: merchant.user.walletBalance,
            held_balance: heldBalance,
            total_earned: totalEarned,
            bank_account: {
                bank_name: merchant.bankName,
                account_number: merchant.bankAccountNumber,
                account_name: merchant.bankAccountName,
            },
            escrow_transactions: escrows,
            payout_requests: payouts,
        },
    });
}
async function createMerchantPayout(req, res) {
    const input = payoutRequestSchema.parse(req.body);
    const merchant = await prisma_1.prisma.merchant.findUnique({
        where: { userId: req.user.id },
        include: { user: { select: { id: true, walletBalance: true } } },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Profil toko merchant tidak ditemukan.');
    }
    if (input.amount > merchant.user.walletBalance) {
        throw new errorHandler_1.AppError(422, 'Nominal pencairan melebihi saldo siap tarik toko Anda.');
    }
    const result = await prisma_1.prisma.$transaction(async (tx) => {
        const updatedUser = await tx.user.update({
            where: { id: merchant.userId },
            data: { walletBalance: { decrement: input.amount } },
            select: { walletBalance: true },
        });
        const payout = await tx.payoutRequest.create({
            data: {
                merchantId: merchant.id,
                amount: input.amount,
                bankName: input.bank_name,
                accountNumber: input.account_number,
                accountName: input.account_name,
                status: enums_1.PayoutStatus.pending,
            },
        });
        return { payout, remainingBalance: updatedUser.walletBalance };
    });
    (0, realtime_1.broadcastRealtimeEvent)('payout_updated', {
        merchantId: merchant.id,
        payoutId: result.payout.id,
    });
    res.status(201).json({
        status: 'success',
        message: 'Permintaan pencairan dana berhasil diajukan. Menunggu persetujuan Admin.',
        data: {
            payout: result.payout,
            available_balance: result.remainingBalance,
        },
    });
}
