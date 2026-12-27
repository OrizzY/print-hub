import { Router } from 'express';
import { UserRole } from '../constants/enums';
import {
  cancelCustomerOrder,
  createOrder,
  getCustomerOrderById,
  listCustomerOrders,
} from '../controllers/order.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

export const orderRouter = Router();

orderRouter.post(
  '/orders',
  authenticate,
  authorize(UserRole.customer),
  asyncHandler(createOrder)
);
orderRouter.get(
  '/orders',
  authenticate,
  authorize(UserRole.customer),
  asyncHandler(listCustomerOrders)
);
orderRouter.get(
  '/orders/:id',
  authenticate,
  authorize(UserRole.customer),
  asyncHandler(getCustomerOrderById)
);
orderRouter.post(
  '/orders/:id/cancel',
  authenticate,
  authorize(UserRole.customer),
  asyncHandler(cancelCustomerOrder)
);
