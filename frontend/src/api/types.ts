export type UserRole = 'customer' | 'merchant' | 'admin';

export interface MerchantBasic {
  id: number;
  storeName: string;
  address?: string;
  phone?: string;
  operatingHours?: string | null;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  isOpen?: boolean;
  status?: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  walletBalance?: number;
  merchant?: MerchantBasic | null;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
}

export interface Product {
  id: number;
  merchantId: number;
  categoryId: number;
  name: string;
  description: string | null;
  price: number;
  estDuration: string | null;
  requiresDocument: boolean;
  status: 'active' | 'inactive';
  category?: { id: number; name: string; slug: string };
}

export interface MerchantSummary {
  id: number;
  storeName: string;
  address: string;
  phone: string;
  operatingHours: string | null;
  isOpen: boolean;
  status: string;
  activeProductCount: number;
  startingPrice: number | null;
  averageRating: number;
  reviewCount: number;
}

export interface ReviewItem {
  id: number;
  orderId: number;
  rating: number;
  comment: string | null;
  createdAt: string;
  user?: { id: number; name: string };
}

export interface MerchantDetail extends MerchantSummary {
  products: Product[];
  reviews: ReviewItem[];
}

export interface DocumentSummary {
  id: number;
  fileName: string;
  fileSize: number;
  pageCount: number;
  mimeType: string;
}

export interface PrintSpecifications {
  paper_size?: string;
  print_side?: 'single_sided' | 'double_sided';
  page_count?: number;
  finishing?: string;
  notes?: string;
}

export interface OrderItemData {
  id: number;
  productId: number;
  productNameSnapshot: string;
  priceSnapshot: number;
  quantity: number;
  specifications: PrintSpecifications | null;
  subtotal: number;
  documents?: DocumentSummary[];
}

export interface PaymentData {
  id: number;
  paymentMethod: string;
  paymentReference: string;
  amount: number;
  paymentStatus: string;
  paidAt: string | null;
  createdAt: string;
}

export interface EscrowTransactionData {
  id: number;
  orderId: number;
  customerId: number;
  merchantId: number;
  grossAmount: number;
  commissionAmount: number;
  merchantAmount: number;
  status: 'held' | 'released' | 'refunded';
  heldAt: string;
  releasedAt: string | null;
  refundedAt: string | null;
  order?: { id: number; orderNumber: string; orderStatus: string };
  customer?: { id: number; name: string; email?: string };
  merchant?: { id: number; storeName: string };
}

export interface PayoutRequestData {
  id: number;
  merchantId: number;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  status: 'pending' | 'approved' | 'rejected';
  note: string | null;
  createdAt: string;
  processedAt: string | null;
  merchant?: { id: number; storeName: string };
}

export interface OrderStatusHistoryItem {
  id: number;
  previousStatus: string | null;
  newStatus: string;
  note: string | null;
  createdAt: string;
}

export interface OrderData {
  id: number;
  userId: number;
  merchantId: number;
  orderNumber: string;
  subtotal: number;
  commissionRate: number;
  commission: number;
  total: number;
  orderStatus: string;
  pickupCode: string | null;
  rejectionReason: string | null;
  expiresAt: string | null;
  createdAt: string;
  merchant?: MerchantBasic;
  user?: { id: number; name: string; email: string; phone?: string | null };
  items: OrderItemData[];
  payments: PaymentData[];
  escrow?: EscrowTransactionData | null;
  statusHistory?: OrderStatusHistoryItem[];
  review?: ReviewItem | null;
}

export interface CustomerWalletData {
  wallet_balance: number;
  held_in_escrow: number;
  escrow_transactions: EscrowTransactionData[];
}

export interface MerchantWalletData {
  available_balance: number;
  held_balance: number;
  total_earned: number;
  bank_account?: {
    bank_name: string;
    account_number: string;
    account_name: string;
  };
  escrow_transactions: EscrowTransactionData[];
  payout_requests: PayoutRequestData[];
}

export interface AdminDashboardStats {
  users: { total: number; customers: number; merchants: number; admins: number };
  merchants: {
    total: number;
    pending: number;
    active: number;
    suspended: number;
    rejected: number;
  };
  orders: {
    total: number;
    completed: number;
    in_progress: number;
    cancelled_or_rejected: number;
  };
  revenue: { total_gmv: number; total_commission: number };
  escrow: {
    total_held: number;
    total_released: number;
    total_refunded: number;
    pending_payouts: number;
  };
}

export interface AdminMerchantItem {
  id: number;
  storeName: string;
  address: string;
  phone: string;
  operatingHours: string | null;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  isOpen: boolean;
  status: string;
  createdAt: string;
  user: { id: number; name: string; email: string; phone: string | null };
  _count: { products: number; orders: number };
}

export interface AdminEscrowData {
  escrow_transactions: EscrowTransactionData[];
  payout_requests: PayoutRequestData[];
}
