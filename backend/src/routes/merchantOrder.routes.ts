import { Router } from 'express';
import { UserRole } from '../constants/enums';
import {
  acceptMerchantOrder,
  listMerchantOrders,
  markOrderReadyForPickup,
  rejectMerchantOrder,
  startProcessingOrder,
  verifyOrderPickup,
} from '../controllers/merchantOrder.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

export const merchantOrderRouter = Router();

merchantOrderRouter.use('/merchant/orders', authenticate, authorize(UserRole.merchant));

merchantOrderRouter.get('/merchant/orders', asyncHandler(listMerchantOrders));
merchantOrderRouter.post('/merchant/orders/:id/accept', asyncHandler(acceptMerchantOrder));
merchantOrderRouter.post('/merchant/orders/:id/reject', asyncHandler(rejectMerchantOrder));
merchantOrderRouter.post('/merchant/orders/:id/processing', asyncHandler(startProcessingOrder));
merchantOrderRouter.post('/merchant/orders/:id/ready', asyncHandler(markOrderReadyForPickup));
merchantOrderRouter.post('/merchant/orders/:id/pickup', asyncHandler(verifyOrderPickup));
