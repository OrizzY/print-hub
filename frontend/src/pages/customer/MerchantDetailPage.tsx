import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import type { MerchantDetail } from '../../api/types';
import { useAuth } from '../../context/AuthContext';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents';
import { formatDateTime, formatRupiah } from '../../utils/format';

export function MerchantDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [merchant, setMerchant] = useState<MerchantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDetail(silent = false) {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await apiRequest<MerchantDetail>(`/merchants/${id}`);
      setMerchant(res.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail percetakan.');
    } finally {
      if (!silent) setLoading(false);
    }
  }

  const isOtherMerchantBlocked =
    user?.role === 'merchant' && Number(id) !== user.merchant?.id;

  useEffect(() => {
    if (isOtherMerchantBlocked) return;
    void loadDetail();
  }, [id, isOtherMerchantBlocked]);

  useRealtimeEvents(
    ['merchant_updated', 'product_updated', 'order_updated'],
    () => {
      void loadDetail(true);
    },
    !isOtherMerchantBlocked
  );

  if (isOtherMerchantBlocked) {
    return <Navigate to="/merchant/products" replace />;
  }

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-500">Memuat...</div>;
  }

  if (error || !merchant) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {error || 'Percetakan tidak ditemukan.'}
        </div>
        <Link to="/merchants" className="mt-4 inline-block text-sm text-indigo-600 hover:underline">
          &larr; Kembali ke daftar percetakan
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link to="/merchants" className="text-sm font-medium text-indigo-600 hover:underline">
        &larr; Semua Percetakan
      </Link>

      <div className="ticket mt-4 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">{merchant.storeName}</h1>
            <p className="mt-1 text-sm text-slate-600">{merchant.address}</p>
            <p className="mt-1 text-xs text-slate-500">
              Kontak: {merchant.phone}
              {merchant.operatingHours ? ` • ${merchant.operatingHours}` : ''}
            </p>
          </div>
          <div className="sm:text-right">
            <span
              className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                merchant.isOpen
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {merchant.isOpen ? 'Sedang Buka' : 'Sedang Tutup'}
            </span>
            <p className="mt-2 text-xs text-slate-600">
              ★ {merchant.averageRating > 0 ? merchant.averageRating : 'Belum ada rating'} (
              {merchant.reviewCount} ulasan)
            </p>
          </div>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-bold text-slate-900">Katalog Layanan Cetak</h2>
        {merchant.products.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Belum ada layanan aktif pada toko ini.</p>
        ) : (
          <div className="ticket mt-4">
            {merchant.products.map((product, i) => (
              <div
                key={product.id}
                className={`grid gap-4 p-5 sm:grid-cols-[1fr_16rem] sm:items-center ${i ? 'tear' : ''}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-slate-900">{product.name}</h3>
                    <span className="display tabular whitespace-nowrap text-2xl font-extrabold">
                      {formatRupiah(product.price)}
                    </span>
                  </div>
                  {product.category && (
                    <span className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {product.category.name}
                    </span>
                  )}
                  {product.description && (
                    <p className="mt-2 text-sm text-slate-600">{product.description}</p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    {product.estDuration ? `Estimasi: ${product.estDuration}` : ''}
                    {product.requiresDocument ? ' • Wajib upload PDF' : ''}
                  </p>
                </div>

                <div>
                  {user?.role === 'customer' ? (
                    <Link
                      to={`/checkout/${merchant.id}?productId=${product.id}`}
                      className={`block w-full rounded-lg py-2 text-center text-sm font-semibold text-white ${
                        merchant.isOpen
                          ? 'bg-indigo-600 hover:bg-indigo-700'
                          : 'pointer-events-none bg-slate-400'
                      }`}
                    >
                      {merchant.isOpen ? 'Pesan Layanan Ini' : 'Toko Sedang Tutup'}
                    </Link>
                  ) : !user ? (
                    <Link
                      to="/login"
                      className="block w-full rounded-lg border border-indigo-600 py-2 text-center text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      Masuk sebagai Customer untuk Memesan
                    </Link>
                  ) : (
                    <span className="block text-center text-xs text-slate-500">
                      Hanya akun Customer yang dapat membuat pesanan.
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-bold text-slate-900">Ulasan Pelanggan</h2>
        {merchant.reviews.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Belum ada ulasan untuk toko ini.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {merchant.reviews.map((review) => (
              <div key={review.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-900">
                    {review.user?.name ?? 'Customer'}
                  </span>
                  <span className="text-amber-600">{'★'.repeat(review.rating)}</span>
                </div>
                {review.comment && <p className="mt-1 text-sm text-slate-600">{review.comment}</p>}
                <p className="mt-1 text-xs text-slate-400">{formatDateTime(review.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
