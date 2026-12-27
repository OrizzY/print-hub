import { afterEach, describe, expect, it } from 'vitest';
import {
  clearAuthSession,
  clearCheckoutDraft,
  getStoredToken,
  getStoredUser,
  loadCheckoutDraft,
  saveAuthSession,
  saveCheckoutDraft,
} from '../utils/storage';

describe('sessionStorage utility', () => {
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('menyimpan, membaca, dan menghapus sesi auth di sessionStorage secara default', () => {
    saveAuthSession('tok-123', {
      id: 1,
      name: 'Budi',
      email: 'budi@student.ac.id',
      phone: null,
      role: 'customer',
    });

    expect(sessionStorage.getItem('printhub_token')).toBe('tok-123');
    expect(localStorage.getItem('printhub_token')).toBeNull();
    expect(getStoredToken()).toBe('tok-123');
    expect(getStoredUser()?.email).toBe('budi@student.ac.id');

    clearAuthSession();
    expect(getStoredToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
  });

  it('menyimpan dan menghapus draft spesifikasi checkout di sessionStorage', () => {
    saveCheckoutDraft(2, {
      selectedProductId: 5,
      paperSize: 'F4',
      printSide: 'double_sided',
      pageCount: 25,
      quantity: 3,
      finishing: 'jilid_spiral',
      notes: 'Cover bening',
      paymentMethod: 'qris',
    });

    const loaded = loadCheckoutDraft(2);
    expect(loaded?.paperSize).toBe('F4');
    expect(loaded?.pageCount).toBe(25);
    expect(loaded?.finishing).toBe('jilid_spiral');

    clearCheckoutDraft(2);
    expect(loadCheckoutDraft(2)).toBeNull();
  });
});
