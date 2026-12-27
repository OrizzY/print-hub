export const UserRole = {
  customer: 'customer',
  merchant: 'merchant',
  admin: 'admin',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const MerchantStatus = {
  pending: 'pending',
  active: 'active',
  suspended: 'suspended',
  rejected: 'rejected',
} as const;
export type MerchantStatus = (typeof MerchantStatus)[keyof typeof MerchantStatus];

export const ProductStatus = {
  active: 'active',
  inactive: 'inactive',
} as const;
export type ProductStatus = (typeof ProductStatus)[keyof typeof ProductStatus];

export const OrderStatus = {
  awaiting_merchant: 'awaiting_merchant',
  pending_payment: 'pending_payment',
  accepted: 'accepted',
  processing: 'processing',
  ready_for_pickup: 'ready_for_pickup',
  completed: 'completed',
  rejected: 'rejected',
  cancelled: 'cancelled',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const PaymentStatus = {
  unpaid: 'unpaid',
  pending: 'pending',
  paid: 'paid',
  failed: 'failed',
  refund_pending: 'refund_pending',
  refunded: 'refunded',
  expired: 'expired',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const EscrowStatus = {
  held: 'held',
  released: 'released',
  refunded: 'refunded',
} as const;
export type EscrowStatus = (typeof EscrowStatus)[keyof typeof EscrowStatus];

export const PayoutStatus = {
  pending: 'pending',
  approved: 'approved',
  rejected: 'rejected',
} as const;
export type PayoutStatus = (typeof PayoutStatus)[keyof typeof PayoutStatus];
