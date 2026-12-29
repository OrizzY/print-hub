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

  it('hanya satu request upload untuk file yang sama meski tombol ditekan berkali-kali', async () => {
    const merchantBody = {
      status: 'success',
      data: {
        id: 1,
        storeName: 'Print Cepat Kampus',
        address: 'Jl. Pendidikan No. 12',
        phone: '0813',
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
    };
    let uploadCalls = 0;
    const urlOf = (input: unknown) =>
      typeof input === 'string' ? input : ((input as Request)?.url ?? String(input));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = urlOf(input);
      if (url.includes('/documents/upload')) {
        uploadCalls += 1;
        return new Response(
          JSON.stringify({ status: 'success', data: { id: uploadCalls, file_name: 'dokumen.pdf' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify(merchantBody), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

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

    const input = document.getElementById('pdf-file') as HTMLInputElement;
    const pdf = new File(['%PDF-1.4 isi'], 'dokumen.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [pdf] } });
    expect(screen.getByText(/dokumen\.pdf/)).toBeInTheDocument();

    const uploadBtn = screen.getByRole('button', { name: /Unggah PDF/i });
    fireEvent.click(uploadBtn);
    await waitFor(() => {
      expect(screen.getByText(/✓ Terunggah: dokumen\.pdf/i)).toBeInTheDocument();
    });

    const doneBtn = screen.getByRole('button', { name: /Sudah Terunggah/i });
    expect(doneBtn).toBeDisabled();
    fireEvent.click(doneBtn);
    fireEvent.click(doneBtn);
    expect(uploadCalls).toBe(1);
    expect(
      fetchMock.mock.calls.filter((c) => urlOf(c[0]).includes('/documents/upload'))
    ).toHaveLength(1);

    const pdf2 = new File(['%PDF-1.4 baru'], 'dokumen-baru.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [pdf2] } });
    const uploadBtn2 = screen.getByRole('button', { name: /Unggah PDF/i });
    expect(uploadBtn2).not.toBeDisabled();
    fireEvent.click(uploadBtn2);
    await waitFor(() => {
      expect(uploadCalls).toBe(2);
    });
  });
});
