import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from '../components/StatusBadge';
import {
  calculateEstimatedSubtotal,
  formatRupiahInput,
  parseRupiahInput,
} from '../utils/format';

describe('StatusBadge & Format Utility', () => {
  it('menampilkan label status Bahasa Indonesia yang sesuai', () => {
    render(<StatusBadge status="ready_for_pickup" />);
    expect(screen.getByText('Siap Diambil')).toBeInTheDocument();
  });

  it('menghitung estimasi subtotal cetak + finishing dengan benar', () => {
    const subtotal = calculateEstimatedSubtotal({
      unitPrice: 500,
      pageCount: 20,
      quantity: 2,
      finishing: 'jilid_spiral',
    });
    expect(subtotal).toBe(40000);
  });

  it('memformat input angka pembayaran secara otomatis menjadi Rp. 100.000 dan tidak menyisakan angka 0 terkunci', () => {
    expect(formatRupiahInput('100000')).toBe('Rp. 100.000');
    expect(formatRupiahInput('Rp. 42.000')).toBe('Rp. 42.000');
    expect(formatRupiahInput('00025000')).toBe('Rp. 25.000');
    expect(formatRupiahInput('0')).toBe('');
    expect(formatRupiahInput('Rp. 0')).toBe('');
    expect(formatRupiahInput('')).toBe('');
    expect(parseRupiahInput('Rp. 100.000')).toBe(100000);
  });
});
