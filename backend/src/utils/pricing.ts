export const COMMISSION_RATE_PERCENT = 5.0;

export const FINISHING_FEES: Record<string, number> = {
  none: 0,
  staples: 1000,
  jilid_spiral: 10000,
  jilid_softcover: 15000,
  jilid_hardcover: 25000,
  laminating: 5000,
};

export interface PrintSpecifications {
  paper_size?: string;
  print_side?: 'single_sided' | 'double_sided';
  page_count?: number;
  finishing?: string;
  notes?: string;
}

export function calculateItemSubtotal(params: {
  unitPrice: number;
  quantity: number;
  specifications?: PrintSpecifications | null;
}): number {
  const pageCount = params.specifications?.page_count ?? 1;
  const finishingKey = params.specifications?.finishing ?? 'none';
  const finishingFee = FINISHING_FEES[finishingKey] ?? 0;

  return Math.round((params.unitPrice * pageCount + finishingFee) * params.quantity);
}

export function calculateOrderTotals(itemSubtotals: number[]) {
  const subtotal = itemSubtotals.reduce((sum, val) => sum + val, 0);
  // Pajak / biaya admin (5%) ditambahkan di atas harga yang dibuat merchant
  const commission = Math.round((subtotal * COMMISSION_RATE_PERCENT) / 100);
  const total = subtotal + commission;

  return {
    subtotal,
    commissionRate: COMMISSION_RATE_PERCENT,
    commission,
    total,
  };
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `PH-${y}${m}${d}-${rand}`;
}
