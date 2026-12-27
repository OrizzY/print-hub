import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CheckoutPage } from '../pages/customer/CheckoutPage';

describe('CheckoutPage', () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('menghitung ulang estimasi harga realtime saat jumlah halaman & finishing diubah', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'success',
          message: 'Detail merchant berhasil dimuat.',
          data: {
            id: 1,
            storeName: 'Print Cepat Kampus',
            address: 'Jl. Pendidikan No. 12',
            phone: '081311112222',
            operatingHours: '08.00-21.00',
            isOpen: true,
            status: 'active',
            activeProductCount: 1,
            startingPrice: 500,
            averageRating: 5,
            reviewCount: 1,
            products: [
              {
                id: 10,
                merchantId: 1,
                categoryId: 1,
                name: 'Print Hitam Putih A4',
                description: 'HVS 75gsm',
                price: 500,
                estDuration: '20 menit',
                requiresDocument: true,
                status: 'active',
              },
            ],
            reviews: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <MemoryRouter initialEntries={['/checkout/1?productId=10']}>
        <Routes>
          <Route path="/checkout/:merchantId" element={<CheckoutPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Toko tujuan: Print Cepat Kampus/i)).toBeInTheDocument();
    });

    // Default: subtotal 500 * 10 hal * 1 = Rp 5.000, biaya admin 5% = Rp 250, total = Rp 5.250
    expect(screen.getByTestId('estimated-subtotal')).toHaveTextContent('5.000');
    expect(screen.getByTestId('estimated-admin-fee')).toHaveTextContent('250');
    expect(screen.getByTestId('estimated-total')).toHaveTextContent('5.250');

    // Ubah halaman -> 20, rangkap -> 2, finishing -> jilid_spiral (+10.000)
    // Subtotal = (500*20 + 10000)*2 = Rp 40.000, biaya admin 5% = Rp 2.000, total = Rp 42.000
    fireEvent.change(screen.getByLabelText(/Jumlah Halaman/i), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText(/Jumlah Rangkap/i), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Finishing/i), { target: { value: 'jilid_spiral' } });

    expect(screen.getByTestId('estimated-subtotal')).toHaveTextContent('40.000');
    expect(screen.getByTestId('estimated-admin-fee')).toHaveTextContent('2.000');
    expect(screen.getByTestId('estimated-total')).toHaveTextContent('42.000');
  });
});
