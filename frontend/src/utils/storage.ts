import type { AuthUser } from '../api/types';

export const TOKEN_KEY = 'printhub_token';
export const USER_KEY = 'printhub_user';
const CHECKOUT_DRAFT_PREFIX = 'printhub_checkout_draft_';

export interface CheckoutDraft {
  selectedProductId: number;
  paperSize: string;
  printSide: 'single_sided' | 'double_sided';
  pageCount: number;
  quantity: number;
  finishing: string;
  notes: string;
  paymentMethod: string;
}

export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = sessionStorage.getItem(USER_KEY) ?? localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveAuthSession(
  token: string,
  user: AuthUser,
  options: { remember?: boolean } = {}
): void {
  clearAuthSession();
  const target = options.remember ? localStorage : sessionStorage;
  target.setItem(TOKEN_KEY, token);
  target.setItem(USER_KEY, JSON.stringify(user));
}

export function updateStoredUser(user: AuthUser): void {
  if (sessionStorage.getItem(TOKEN_KEY)) {
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  } else if (localStorage.getItem(TOKEN_KEY)) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function clearAuthSession(): void {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function saveCheckoutDraft(merchantId: string | number, draft: CheckoutDraft): void {
  sessionStorage.setItem(`${CHECKOUT_DRAFT_PREFIX}${merchantId}`, JSON.stringify(draft));
}

export function loadCheckoutDraft(merchantId: string | number): Partial<CheckoutDraft> | null {
  const raw = sessionStorage.getItem(`${CHECKOUT_DRAFT_PREFIX}${merchantId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Partial<CheckoutDraft>;
  } catch {
    return null;
  }
}

export function clearCheckoutDraft(merchantId: string | number): void {
  sessionStorage.removeItem(`${CHECKOUT_DRAFT_PREFIX}${merchantId}`);
}
