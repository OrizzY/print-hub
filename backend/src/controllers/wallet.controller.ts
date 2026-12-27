import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { EscrowStatus, PayoutStatus } from '../constants/enums';
import { AppError } from '../middlewares/errorHandler';
import { broadcastRealtimeEvent } from '../utils/realtime';

const topupSchema = z.object({
  amount: z.coerce
    .number()
    .min(10000, 'Minimal top-up simulasi Rp 10.000')
    .max(10000000, 'Maksimal top-up simulasi Rp 10.000.000'),
});

const payoutRequestSchema = z.object({
  amount: z.coerce.number().min(10000, 'Minimal pencairan dana Rp 10.000'),
  bank_name: z.string().trim().min(2, 'Nama bank/e-wallet wajib diisi').max(50),
  account_number: z.string().trim().min(5, 'Nomor rekening wajib diisi').max(40),
  account_name: z.string().trim().min(2, 'Nama pemilik rekening wajib diisi').max(100),
});

export async function getCustomerWallet(req: Request, res: Response): Promise<void> {
  const [user, escrows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { walletBalance: true },
    }),
    prisma.escrowTransaction.findMany({
      where: { customerId: req.user!.id },
      include: {
        order: { select: { id: true, orderNumber: true, orderStatus: true } },
        merchant: { select: { id: true, storeName: true } },
      },
      orderBy: { heldAt: 'desc' },
    }),
  ]);

  const heldBalance = escrows
    .filter((e) => e.status === EscrowStatus.held)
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

export async function topupCustomerWallet(req: Request, res: Response): Promise<void> {
  const input = topupSchema.parse(req.body);

  const updated = await prisma.user.update({
    where: { id: req.user!.id },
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

export async function getMerchantWallet(req: Request, res: Response): Promise<void> {
  const merchant = await prisma.merchant.findUnique({
    where: { userId: req.user!.id },
    include: { user: { select: { walletBalance: true } } },
  });

  if (!merchant) {
    throw new AppError(404, 'Profil toko merchant tidak ditemukan.');
  }

  const [escrows, payouts] = await Promise.all([
    prisma.escrowTransaction.findMany({
      where: { merchantId: merchant.id },
      include: {
        order: { select: { id: true, orderNumber: true, orderStatus: true } },
        customer: { select: { id: true, name: true } },
      },
      orderBy: { heldAt: 'desc' },
    }),
    prisma.payoutRequest.findMany({
      where: { merchantId: merchant.id },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const heldBalance = escrows
    .filter((e) => e.status === EscrowStatus.held)
    .reduce((sum, e) => sum + e.merchantAmount, 0);

  const totalEarned = escrows
    .filter((e) => e.status === EscrowStatus.released)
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

export async function createMerchantPayout(req: Request, res: Response): Promise<void> {
  const input = payoutRequestSchema.parse(req.body);

  const merchant = await prisma.merchant.findUnique({
    where: { userId: req.user!.id },
    include: { user: { select: { id: true, walletBalance: true } } },
  });

  if (!merchant) {
    throw new AppError(404, 'Profil toko merchant tidak ditemukan.');
  }

  if (input.amount > merchant.user.walletBalance) {
    throw new AppError(422, 'Nominal pencairan melebihi saldo siap tarik toko Anda.');
  }

  const result = await prisma.$transaction(async (tx) => {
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
        status: PayoutStatus.pending,
      },
    });

    return { payout, remainingBalance: updatedUser.walletBalance };
  });

  broadcastRealtimeEvent('payout_updated', {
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
