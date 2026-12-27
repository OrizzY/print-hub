"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayoutStatus = exports.EscrowStatus = exports.PaymentStatus = exports.OrderStatus = exports.ProductStatus = exports.MerchantStatus = exports.UserRole = void 0;
exports.UserRole = {
    customer: 'customer',
    merchant: 'merchant',
    admin: 'admin',
};
exports.MerchantStatus = {
    pending: 'pending',
    active: 'active',
    suspended: 'suspended',
    rejected: 'rejected',
};
exports.ProductStatus = {
    active: 'active',
    inactive: 'inactive',
};
exports.OrderStatus = {
    awaiting_merchant: 'awaiting_merchant',
    pending_payment: 'pending_payment',
    accepted: 'accepted',
    processing: 'processing',
    ready_for_pickup: 'ready_for_pickup',
    completed: 'completed',
    rejected: 'rejected',
    cancelled: 'cancelled',
};
exports.PaymentStatus = {
    unpaid: 'unpaid',
    pending: 'pending',
    paid: 'paid',
    failed: 'failed',
    refund_pending: 'refund_pending',
    refunded: 'refunded',
    expired: 'expired',
};
exports.EscrowStatus = {
    held: 'held',
    released: 'released',
    refunded: 'refunded',
};
exports.PayoutStatus = {
    pending: 'pending',
    approved: 'approved',
    rejected: 'rejected',
};
