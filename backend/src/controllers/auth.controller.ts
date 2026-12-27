import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { MerchantStatus, UserRole } from '../constants/enums';
import { signAuthToken } from '../middlewares/auth';
import { AppError } from '../middlewares/errorHandler';
import { revokeToken } from '../utils/tokenBlacklist';
import { broadcastRealtimeEvent } from '../utils/realtime';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
    email: z.string().trim().email('Format email tidak valid').max(150),
    password: z.string().min(6, 'Password minimal 6 karakter').max(100),
    phone: z.string().trim().min(8).max(20).optional(),
    role: z.enum([UserRole.customer, UserRole.merchant]).default(UserRole.customer),
    store_name: z.string().trim().min(2).max(150).optional(),
    address: z.string().trim().min(5).optional(),
    operating_hours: z.string().trim().max(100).optional(),
    bank_name: z.string().trim().min(2, 'Nama bank/e-wallet minimal 2 karakter').max(50).optional(),
    bank_account_number: z.string().trim().min(5, 'Nomor rekening minimal 5 digit').max(40).optional(),
    bank_account_name: z.string().trim().min(2, 'Nama pemilik rekening minimal 2 karakter').max(100).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === UserRole.merchant) {
      if (!data.store_name) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['store_name'],
          message: 'Nama toko wajib diisi untuk pendaftaran merchant.',
        });
      }
      if (!data.address) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['address'],
          message: 'Alamat toko wajib diisi untuk pendaftaran merchant.',
        });
      }
      if (!data.phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phone'],
          message: 'Nomor HP/kontak toko wajib diisi untuk pendaftaran merchant.',
        });
      }
      if (!data.bank_name) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bank_name'],
          message: 'Nama bank / e-wallet wajib diisi untuk pendaftaran merchant.',
        });
      }
      if (!data.bank_account_number) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bank_account_number'],
          message: 'Nomor rekening wajib diisi untuk pendaftaran merchant.',
        });
      }
      if (!data.bank_account_name) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bank_account_name'],
          message: 'Nama pemilik rekening wajib diisi untuk pendaftaran merchant.',
        });
      }
    }
  });

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

export async function register(req: Request, res: Response): Promise<void> {
  const input = registerSchema.parse(req.body);
  const normalizedEmail = input.email.toLowerCase();

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (existing) {
    throw new AppError(409, 'Email sudah terdaftar.');
  }

  const hashedPassword = await bcrypt.hash(input.password, 10);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: normalizedEmail,
        password: hashedPassword,
        phone: input.phone ?? null,
        role: input.role,
        walletBalance: input.role === UserRole.customer ? 200000 : 0,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        walletBalance: true,
        createdAt: true,
      },
    });

    let merchant = null;
    if (input.role === UserRole.merchant) {
      merchant = await tx.merchant.create({
        data: {
          userId: user.id,
          storeName: input.store_name!,
          address: input.address!,
          phone: input.phone!,
          operatingHours: input.operating_hours ?? null,
          bankName: input.bank_name!,
          bankAccountNumber: input.bank_account_number!,
          bankAccountName: input.bank_account_name!,
          isOpen: true,
          status: MerchantStatus.pending,
        },
      });
    }

    return { user, merchant };
  });

  const token = signAuthToken({
    userId: created.user.id,
    email: created.user.email,
    role: created.user.role as UserRole,
  });

  if (created.merchant) {
    broadcastRealtimeEvent('merchant_updated', { merchantId: created.merchant.id });
  }

  res.status(201).json({
    status: 'success',
    message:
      input.role === UserRole.merchant
        ? 'Registrasi merchant berhasil. Menunggu verifikasi Admin.'
        : 'Registrasi berhasil.',
    data: {
      token,
      user: created.user,
      ...(created.merchant ? { merchant: created.merchant } : {}),
    },
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = loginSchema.parse(req.body);
  const normalizedEmail = input.email.toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      merchant: true,
    },
  });

  if (!user) {
    throw new AppError(401, 'Email atau password salah.');
  }

  const passwordValid = await bcrypt.compare(input.password, user.password);
  if (!passwordValid) {
    throw new AppError(401, 'Email atau password salah.');
  }

  const token = signAuthToken({
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
  });

  res.status(200).json({
    status: 'success',
    message: 'Login berhasil.',
    data: {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        walletBalance: user.walletBalance,
      },
      ...(user.merchant ? { merchant: user.merchant } : {}),
    },
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (req.token) {
    revokeToken(req.token);
  }

  res.status(200).json({
    status: 'success',
    message: 'Logout berhasil. Token telah dicabut.',
  });
}

export async function me(req: Request, res: Response): Promise<void> {
  res.status(200).json({
    status: 'success',
    message: 'Profil pengguna berhasil dimuat.',
    data: {
      user: req.user,
    },
  });
}
