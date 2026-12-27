import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import type { MerchantSummary } from '../../api/types';
import { useAuth } from '../../context/AuthContext';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents';
import { formatRupiah } from '../../utils/format';

export function MerchantListPage() {
  const { user } = useAuth();
  const [merchants, setMerchants] = useState<MerchantSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadMerchants(keyword = '', silent = false) {
    if (!silent) setLoading(true);
    setError('');
    try {
      const qs = keyword.trim() ? `?search=${encodeURIComponent(keyword.trim())}` : '';
      const res = await apiRequest<MerchantSummary[]>(`/merchants${qs}`);
      setMerchants(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar percetakan.');
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    if (user?.role === 'merchant') return;
    void loadMerchants();
  }, [user?.role]);

  useRealtimeEvents(
    ['merchant_updated', 'product_updated'],
    () => {
      void loadMerchants(search, true);
    },
    user?.role !== 'merchant'
  );

  if (user?.role === 'merchant') {
    return <Navigate to="/merchant/products" replace />;
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    void loadMerchants(search);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-4xl font-extrabold text-slate-900">Daftar Percetakan Aktif</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pilih toko percetakan terdekat, lihat daftar layanan, dan pesan cetak online.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex w-full gap-2 sm:w-auto">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama toko atau alamat..."
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none sm:w-64 sm:flex-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Cari
          </button>
        </form>
      </div>

      {error && (
        <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
          <button type="button" onClick={() => void loadMerchants(search)} className="font-semibold underline">
            Coba lagi
          </button>
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-slate-500">Memuat daftar percetakan...</p>
      ) : merchants.length === 0 ? (
        !error && (
          <div className="ticket mt-8 p-8 text-center text-sm text-slate-600">
            Tidak ada toko percetakan aktif yang cocok dengan pencarian Anda.
          </div>
        )
      ) : (
        <ul className="ticket mt-6">
          {merchants.map((merchant, i) => (
            <li
              key={merchant.id}
              className={`grid gap-4 p-5 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-8 ${i ? 'tear' : ''}`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-bold">{merchant.storeName}</h2>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                      merchant.isOpen ? 'bg-stabilo text-ink' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {merchant.isOpen ? 'Buka' : 'Tutup'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-700">{merchant.address}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {merchant.operatingHours && `Jam ${merchant.operatingHours} · `}
                  {merchant.activeProductCount} layanan ·{' '}
                  {merchant.reviewCount > 0
                    ? `★ ${merchant.averageRating} (${merchant.reviewCount} ulasan)`
                    : 'Belum ada ulasan'}
                </p>
              </div>
              <div className="sm:text-right">
                {merchant.startingPrice !== null && (
                  <>
                    <span className="block text-xs text-slate-500">Mulai</span>
                    <span className="display tabular block text-3xl font-extrabold">
                      {formatRupiah(merchant.startingPrice)}
                    </span>
                  </>
                )}
              </div>
              <Link
                to={`/merchants/${merchant.id}`}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Lihat Layanan
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
