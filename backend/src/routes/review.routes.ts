import { Router } from 'express';
import { UserRole } from '../constants/enums';
import { createOrderReview } from '../controllers/review.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

export const reviewRouter = Router();

reviewRouter.post(
  '/orders/:id/review',
  authenticate,
  authorize(UserRole.customer),
  asyncHandler(createOrderReview)
);
