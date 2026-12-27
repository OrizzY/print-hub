import { Router } from 'express';
import {
  getPublicMerchantById,
  listMerchantPublicProducts,
  listPublicMerchants,
} from '../controllers/merchant.controller';
import { asyncHandler } from '../utils/asyncHandler';

export const merchantRouter = Router();

merchantRouter.get('/merchants', asyncHandler(listPublicMerchants));
merchantRouter.get('/merchants/:id', asyncHandler(getPublicMerchantById));
merchantRouter.get('/merchants/:id/products', asyncHandler(listMerchantPublicProducts));
