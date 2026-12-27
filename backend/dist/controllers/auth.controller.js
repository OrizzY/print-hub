"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.register = register;
exports.login = login;
exports.logout = logout;
exports.me = me;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const zod_1 = require("zod");
const prisma_1 = require("../config/prisma");
const enums_1 = require("../constants/enums");
const auth_1 = require("../middlewares/auth");
const errorHandler_1 = require("../middlewares/errorHandler");
const tokenBlacklist_1 = require("../utils/tokenBlacklist");
const realtime_1 = require("../utils/realtime");
const registerSchema = zod_1.z
    .object({
    name: zod_1.z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
    email: zod_1.z.string().trim().email('Format email tidak valid').max(150),
    password: zod_1.z.string().min(6, 'Password minimal 6 karakter').max(100),
    phone: zod_1.z.string().trim().min(8).max(20).optional(),
    role: zod_1.z.enum([enums_1.UserRole.customer, enums_1.UserRole.merchant]).default(enums_1.UserRole.customer),
    store_name: zod_1.z.string().trim().min(2).max(150).optional(),
    address: zod_1.z.string().trim().min(5).optional(),
    operating_hours: zod_1.z.string().trim().max(100).optional(),
    bank_name: zod_1.z.string().trim().min(2, 'Nama bank/e-wallet minimal 2 karakter').max(50).optional(),
    bank_account_number: zod_1.z.string().trim().min(5, 'Nomor rekening minimal 5 digit').max(40).optional(),
    bank_account_name: zod_1.z.string().trim().min(2, 'Nama pemilik rekening minimal 2 karakter').max(100).optional(),
})
    .superRefine((data, ctx) => {
    if (data.role === enums_1.UserRole.merchant) {
        if (!data.store_name) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ['store_name'],
                message: 'Nama toko wajib diisi untuk pendaftaran merchant.',
            });
        }
        if (!data.address) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ['address'],
                message: 'Alamat toko wajib diisi untuk pendaftaran merchant.',
            });
        }
        if (!data.phone) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ['phone'],
                message: 'Nomor HP/kontak toko wajib diisi untuk pendaftaran merchant.',
            });
        }
        if (!data.bank_name) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ['bank_name'],
                message: 'Nama bank / e-wallet wajib diisi untuk pendaftaran merchant.',
            });
        }
        if (!data.bank_account_number) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ['bank_account_number'],
                message: 'Nomor rekening wajib diisi untuk pendaftaran merchant.',
            });
        }
        if (!data.bank_account_name) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ['bank_account_name'],
                message: 'Nama pemilik rekening wajib diisi untuk pendaftaran merchant.',
            });
        }
    }
});
const loginSchema = zod_1.z.object({
    email: zod_1.z.string().trim().email('Format email tidak valid'),
    password: zod_1.z.string().min(1, 'Password wajib diisi'),
});
async function register(req, res) {
    const input = registerSchema.parse(req.body);
    const normalizedEmail = input.email.toLowerCase();
    const existing = await prisma_1.prisma.user.findUnique({
        where: { email: normalizedEmail },
    });
    if (existing) {
        throw new errorHandler_1.AppError(409, 'Email sudah terdaftar.');
    }
    const hashedPassword = await bcryptjs_1.default.hash(input.password, 10);
    const created = await prisma_1.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
            data: {
                name: input.name,
                email: normalizedEmail,
                password: hashedPassword,
                phone: input.phone ?? null,
                role: input.role,
                walletBalance: input.role === enums_1.UserRole.customer ? 200000 : 0,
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
        if (input.role === enums_1.UserRole.merchant) {
            merchant = await tx.merchant.create({
                data: {
                    userId: user.id,
                    storeName: input.store_name,
                    address: input.address,
                    phone: input.phone,
                    operatingHours: input.operating_hours ?? null,
                    bankName: input.bank_name,
                    bankAccountNumber: input.bank_account_number,
                    bankAccountName: input.bank_account_name,
                    isOpen: true,
                    status: enums_1.MerchantStatus.pending,
                },
            });
        }
        return { user, merchant };
    });
    const token = (0, auth_1.signAuthToken)({
        userId: created.user.id,
        email: created.user.email,
        role: created.user.role,
    });
    if (created.merchant) {
        (0, realtime_1.broadcastRealtimeEvent)('merchant_updated', { merchantId: created.merchant.id });
    }
    res.status(201).json({
        status: 'success',
        message: input.role === enums_1.UserRole.merchant
            ? 'Registrasi merchant berhasil. Menunggu verifikasi Admin.'
            : 'Registrasi berhasil.',
        data: {
            token,
            user: created.user,
            ...(created.merchant ? { merchant: created.merchant } : {}),
        },
    });
}
async function login(req, res) {
    const input = loginSchema.parse(req.body);
    const normalizedEmail = input.email.toLowerCase();
    const user = await prisma_1.prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: {
            merchant: true,
        },
    });
    if (!user) {
        throw new errorHandler_1.AppError(401, 'Email atau password salah.');
    }
    const passwordValid = await bcryptjs_1.default.compare(input.password, user.password);
    if (!passwordValid) {
        throw new errorHandler_1.AppError(401, 'Email atau password salah.');
    }
    const token = (0, auth_1.signAuthToken)({
        userId: user.id,
        email: user.email,
        role: user.role,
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
async function logout(req, res) {
    if (req.token) {
        (0, tokenBlacklist_1.revokeToken)(req.token);
    }
    res.status(200).json({
        status: 'success',
        message: 'Logout berhasil. Token telah dicabut.',
    });
}
async function me(req, res) {
    res.status(200).json({
        status: 'success',
        message: 'Profil pengguna berhasil dimuat.',
        data: {
            user: req.user,
        },
    });
}
