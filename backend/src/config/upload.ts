import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { AppError } from '../middlewares/errorHandler';

export const PRIVATE_STORAGE_DIR = path.resolve(__dirname, '../../storage/private');
export const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

if (!fs.existsSync(PRIVATE_STORAGE_DIR)) {
  fs.mkdirSync(PRIVATE_STORAGE_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, PRIVATE_STORAGE_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

export const uploadPdfMiddleware = multer({
  storage,
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.mimetype !== 'application/pdf' || ext !== '.pdf') {
      cb(new AppError(422, 'Format file tidak valid. Hanya file PDF (.pdf) yang diperbolehkan.'));
      return;
    }
    cb(null, true);
  },
});
