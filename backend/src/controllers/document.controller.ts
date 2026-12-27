import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { PRIVATE_STORAGE_DIR } from '../config/upload';
import { UserRole } from '../constants/enums';
import { AppError } from '../middlewares/errorHandler';

function hasPdfMagicBytes(filePath: string): boolean {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(5);
    const bytesRead = fs.readSync(fd, buffer, 0, 5, 0);
    return bytesRead === 5 && buffer.toString('ascii') === '%PDF-';
  } finally {
    fs.closeSync(fd);
  }
}

function safeUnlink(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Abaikan jika file sudah terhapus
  }
}

export async function uploadDocument(req: Request, res: Response): Promise<void> {
  const file = req.file;
  if (!file) {
    throw new AppError(422, 'File PDF wajib diunggah pada field "file".');
  }

  if (!hasPdfMagicBytes(file.path)) {
    safeUnlink(file.path);
    throw new AppError(422, 'File korup atau bukan dokumen PDF yang valid.');
  }

  const rawPageCount = req.body?.page_count;
  const parsedPageCount = rawPageCount !== undefined ? Number(rawPageCount) : 1;
  if (!Number.isInteger(parsedPageCount) || parsedPageCount <= 0) {
    safeUnlink(file.path);
    throw new AppError(422, 'Jumlah halaman (page_count) harus berupa bilangan bulat positif.');
  }

  const relativePath = path.basename(file.path);

  const document = await prisma.document.create({
    data: {
      uploadedBy: req.user!.id,
      fileName: file.originalname,
      filePath: relativePath,
      fileSize: file.size,
      pageCount: parsedPageCount,
      mimeType: 'application/pdf',
    },
  });

  res.status(201).json({
    status: 'success',
    message: 'Dokumen PDF berhasil diunggah ke private storage.',
    data: {
      id: document.id,
      file_name: document.fileName,
      file_size: document.fileSize,
      page_count: document.pageCount,
      mime_type: document.mimeType,
      created_at: document.createdAt,
    },
  });
}

export async function downloadDocument(req: Request, res: Response): Promise<void> {
  const docId = Number(req.params.id);
  if (!Number.isInteger(docId) || docId <= 0) {
    throw new AppError(400, 'ID dokumen tidak valid.');
  }

  const document = await prisma.document.findUnique({
    where: { id: docId },
    include: {
      orderItem: {
        include: {
          order: {
            select: {
              id: true,
              userId: true,
              merchantId: true,
            },
          },
        },
      },
    },
  });

  if (!document) {
    throw new AppError(404, 'Dokumen tidak ditemukan.');
  }

  const user = req.user!;
  const isOwner = document.uploadedBy === user.id;
  const isOrderMerchant =
    user.role === UserRole.merchant &&
    user.merchant &&
    document.orderItem?.order.merchantId === user.merchant.id;
  const isAdmin = user.role === UserRole.admin;

  if (!isOwner && !isOrderMerchant && !isAdmin) {
    throw new AppError(403, 'Anda tidak memiliki akses untuk mengunduh dokumen ini.');
  }

  const fullPath = path.join(PRIVATE_STORAGE_DIR, path.basename(document.filePath));
  if (!fs.existsSync(fullPath)) {
    throw new AppError(404, 'File fisik dokumen tidak ditemukan di storage.');
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(document.fileName)}"`
  );
  fs.createReadStream(fullPath).pipe(res);
}
