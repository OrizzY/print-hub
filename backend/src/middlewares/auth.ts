import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import type { UserRole } from '../constants/enums';
import { isTokenRevoked } from '../utils/tokenBlacklist';
import { AppError } from './errorHandler';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  walletBalance: number;
  merchant?: {
    id: number;
    storeName: string;
    bankName: string;
    bankAccountNumber: string;
    bankAccountName: string;
    status: string;
    isOpen: boolean;
  } | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      token?: string;
    }
  }
}

interface JwtPayload {
  userId: number;
  email: string;
  role: UserRole;
}

export function signAuthToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Token autentikasi tidak ditemukan.');
    }

    const token = authHeader.slice(7).trim();
    if (!token || isTokenRevoked(token)) {
      throw new AppError(401, 'Token tidak valid atau sudah logout.');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    } catch {
      throw new AppError(401, 'Token tidak valid atau sudah kedaluwarsa.');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        walletBalance: true,
        merchant: {
          select: {
            id: true,
            storeName: true,
            bankName: true,
            bankAccountNumber: true,
            bankAccountName: true,
            status: true,
            isOpen: true,
          },
        },
      },
    });

    if (!user) {
      throw new AppError(401, 'Akun pengguna tidak ditemukan.');
    }

    req.user = {
      ...user,
      role: user.role as UserRole,
    };
    req.token = token;
    next();
  } catch (err) {
    next(err);
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Silakan login terlebih dahulu.'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'Akses ditolak. Peran Anda tidak diizinkan untuk aksi ini.'));
      return;
    }

    next();
  };
}
