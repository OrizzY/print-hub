import { Router } from 'express';
import { UserRole } from '../constants/enums';
import {
  createMerchantPayout,
  getCustomerWallet,
  getMerchantWallet,
  topupCustomerWallet,
} from '../controllers/wallet.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

export const walletRouter = Router();

walletRouter.get(
  '/wallet',
  authenticate,
  authorize(UserRole.customer),
  asyncHandler(getCustomerWallet)
);
walletRouter.post(
  '/wallet/topup',
  authenticate,
  authorize(UserRole.customer),
  asyncHandler(topupCustomerWallet)
);

walletRouter.get(
  '/merchant/wallet',
  authenticate,
  authorize(UserRole.merchant),
  asyncHandler(getMerchantWallet)
);
walletRouter.post(
  '/merchant/payouts',
  authenticate,
  authorize(UserRole.merchant),
  asyncHandler(createMerchantPayout)
);
