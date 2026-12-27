"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FINISHING_FEES = exports.COMMISSION_RATE_PERCENT = void 0;
exports.calculateItemSubtotal = calculateItemSubtotal;
exports.calculateOrderTotals = calculateOrderTotals;
exports.generateOrderNumber = generateOrderNumber;
exports.COMMISSION_RATE_PERCENT = 5.0;
exports.FINISHING_FEES = {
    none: 0,
    staples: 1000,
    jilid_spiral: 10000,
    jilid_softcover: 15000,
    jilid_hardcover: 25000,
    laminating: 5000,
};
function calculateItemSubtotal(params) {
    const pageCount = params.specifications?.page_count ?? 1;
    const finishingKey = params.specifications?.finishing ?? 'none';
    const finishingFee = exports.FINISHING_FEES[finishingKey] ?? 0;
    return Math.round((params.unitPrice * pageCount + finishingFee) * params.quantity);
}
function calculateOrderTotals(itemSubtotals) {
    const subtotal = itemSubtotals.reduce((sum, val) => sum + val, 0);
    // Pajak / biaya admin (5%) ditambahkan di atas harga yang dibuat merchant
    const commission = Math.round((subtotal * exports.COMMISSION_RATE_PERCENT) / 100);
    const total = subtotal + commission;
    return {
        subtotal,
        commissionRate: exports.COMMISSION_RATE_PERCENT,
        commission,
        total,
    };
}
function generateOrderNumber() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const rand = String(Math.floor(1000 + Math.random() * 9000));
    return `PH-${y}${m}${d}-${rand}`;
}
