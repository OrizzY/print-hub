import { Router } from 'express';
import { UserRole } from '../constants/enums';
import {
  getAdminDashboard,
  getAdminEscrowOverview,
  listAdminMerchants,
  listAdminOrders,
  processAdminPayout,
  refundOrderEscrow,
  verifyAdminMerchant,
} from '../controllers/admin.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { asyncHandler } from '../utils/asyncHandler';

export const adminRouter = Router();

adminRouter.use('/admin', authenticate, authorize(UserRole.admin));

adminRouter.get('/admin/dashboard', asyncHandler(getAdminDashboard));
adminRouter.get('/admin/merchants', asyncHandler(listAdminMerchants));
adminRouter.post('/admin/merchants/:id/verify', asyncHandler(verifyAdminMerchant));
adminRouter.get('/admin/orders', asyncHandler(listAdminOrders));
adminRouter.get('/admin/escrow', asyncHandler(getAdminEscrowOverview));
adminRouter.post('/admin/payouts/:id/process', asyncHandler(processAdminPayout));
adminRouter.post('/admin/orders/:id/refund', asyncHandler(refundOrderEscrow));
