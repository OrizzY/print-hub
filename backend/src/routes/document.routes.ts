import { Router } from 'express';
import { UserRole } from '../constants/enums';
import { uploadPdfMiddleware } from '../config/upload';
import { downloadDocument, uploadDocument } from '../controllers/document.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

export const documentRouter = Router();

documentRouter.post(
  '/documents/upload',
  authenticate,
  authorize(UserRole.customer),
  uploadPdfMiddleware.single('file'),
  asyncHandler(uploadDocument)
);

documentRouter.get(
  '/documents/:id/download',
  authenticate,
  authorize(UserRole.customer, UserRole.merchant, UserRole.admin),
  asyncHandler(downloadDocument)
);
