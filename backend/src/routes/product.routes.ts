import { Router } from 'express';
import { UserRole } from '../constants/enums';
import {
  createMerchantProduct,
  deleteMerchantProduct,
  listCategories,
  listOwnMerchantProducts,
  listPublicProducts,
  updateMerchantProduct,
} from '../controllers/product.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

export const productRouter = Router();

// Endpoint Publik
productRouter.get('/categories', asyncHandler(listCategories));
productRouter.get('/products', asyncHandler(listPublicProducts));

// Endpoint CRUD Produk Khusus Merchant
productRouter.get(
  '/merchant/products',
  authenticate,
  authorize(UserRole.merchant),
  asyncHandler(listOwnMerchantProducts)
);
productRouter.post(
  '/merchant/products',
  authenticate,
  authorize(UserRole.merchant),
  asyncHandler(createMerchantProduct)
);
productRouter.put(
  '/merchant/products/:id',
  authenticate,
  authorize(UserRole.merchant),
  asyncHandler(updateMerchantProduct)
);
productRouter.delete(
  '/merchant/products/:id',
  authenticate,
  authorize(UserRole.merchant),
  asyncHandler(deleteMerchantProduct)
);
