import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';

export class AppError extends Error {
  statusCode: number;
  errors?: Record<string, string[]>;

  constructor(statusCode: number, message: string, errors?: Record<string, string[]>) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      status: 'error',
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran file melebihi batas maksimum (20 MB).'
        : `Gagal mengunggah file: ${err.message}`;
    res.status(422).json({
      status: 'error',
      message,
    });
    return;
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'body';
      if (!fieldErrors[key]) {
        fieldErrors[key] = [];
      }
      fieldErrors[key].push(issue.message);
    }

    res.status(422).json({
      status: 'error',
      message: 'Validasi data gagal.',
      errors: fieldErrors,
    });
    return;
  }

  const prismaErr = err as { code?: string; meta?: { target?: string[] } };
  if (prismaErr?.code === 'P2002') {
    res.status(409).json({
      status: 'error',
      message: 'Data duplikat sudah terdaftar.',
    });
    return;
  }

  if (prismaErr?.code === 'P2025') {
    res.status(404).json({
      status: 'error',
      message: 'Data tidak ditemukan.',
    });
    return;
  }

  console.error('[Unhandled Error]', err);
  res.status(500).json({
    status: 'error',
    message: 'Terjadi kesalahan pada server.',
  });
}
