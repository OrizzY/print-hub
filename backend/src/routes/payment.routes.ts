import { Router } from 'express';
import { UserRole } from '../constants/enums';
import { handlePaymentWebhook, initiatePayment } from '../controllers/payment.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

export const paymentRouter = Router();

paymentRouter.post(
  '/payments',
  authenticate,
  authorize(UserRole.customer),
  asyncHandler(initiatePayment)
);

paymentRouter.post('/payments/webhook', asyncHandler(handlePaymentWebhook));
