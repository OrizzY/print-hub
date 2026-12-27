export function formatRupiah(amount: number): string {
  return `Rp. ${Math.round(amount).toLocaleString('id-ID')}`;
}

export function formatRupiahInput(raw: string | number): string {
  const digits = String(raw).replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp. ${formatted}`;
}

export function parseRupiahInput(formatted: string): number {
  const digits = formatted.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export const PAYMENT_METHOD_OPTIONS = [
  { value: 'qris', label: 'QRIS', desc: 'Scan QR semua bank & e-wallet' },
  { value: 'va_bca', label: 'ATM / VA BCA', desc: 'Transfer Virtual Account BCA' },
  { value: 'va_bni', label: 'ATM / VA BNI', desc: 'Transfer Virtual Account BNI' },
  { value: 'va_mandiri', label: 'ATM / VA Mandiri', desc: 'Transfer Virtual Account Mandiri' },
  { value: 'atm_transfer', label: 'Transfer ATM Bersama', desc: 'Transfer antar bank via ATM' },
  { value: 'ewallet_gopay', label: 'GoPay', desc: 'Pembayaran via GoPay' },
  { value: 'ewallet_dana', label: 'DANA', desc: 'Pembayaran via DANA' },
] as const;

export const FINISHING_OPTIONS = [
  { value: 'none', label: 'Tanpa Finishing', fee: 0 },
  { value: 'staples', label: 'Staples Tengah / Pojok', fee: 1000 },
  { value: 'laminating', label: 'Laminating', fee: 5000 },
  { value: 'jilid_spiral', label: 'Jilid Spiral', fee: 10000 },
  { value: 'jilid_softcover', label: 'Jilid Softcover', fee: 15000 },
  { value: 'jilid_hardcover', label: 'Jilid Hardcover', fee: 25000 },
] as const;

export const ADMIN_FEE_RATE_PERCENT = 5;

export function calculateEstimatedSubtotal(params: {
  unitPrice: number;
  pageCount: number;
  quantity: number;
  finishing: string;
}): number {
  const finishingFee =
    FINISHING_OPTIONS.find((opt) => opt.value === params.finishing)?.fee ?? 0;
  return Math.round((params.unitPrice * params.pageCount + finishingFee) * params.quantity);
}

export function calculateOrderBreakdown(subtotal: number) {
  const adminFee = Math.round((subtotal * ADMIN_FEE_RATE_PERCENT) / 100);
  return {
    subtotal,
    adminFeeRate: ADMIN_FEE_RATE_PERCENT,
    adminFee,
    total: subtotal + adminFee,
  };
}

export function formatPrintSide(value?: string): string {
  if (value === 'single_sided') return 'Satu sisi';
  if (value === 'double_sided') return 'Bolak-balik';
  return value ?? '-';
}

export function formatFinishing(value?: string): string {
  const key = value ?? 'none';
  return FINISHING_OPTIONS.find((opt) => opt.value === key)?.label ?? key;
}
