import { useEffect, useState } from 'react';
import { apiRequest } from '../../api/client';
import type {
  AdminDashboardStats,
  AdminEscrowData,
  AdminMerchantItem,
  OrderData,
} from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents';
import { formatDateTime, formatRupiah } from '../../utils/format';

type HistoryPeriod = 'all' | '1w' | '1m' | '1y';

const PERIOD_OPTIONS: Array<{ value: HistoryPeriod; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: '1w', label: '1 Minggu' },
  { value: '1m', label: '1 Bulan' },
  { value: '1y', label: '1 Tahun' },
];

export function AdminDashboardPage() {
  const [period, setPeriod] = useState<HistoryPeriod>('all');
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [merchants, setMerchants] = useState<AdminMerchantItem[]>([]);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [escrowData, setEscrowData] = useState<AdminEscrowData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadAdminData(selectedPeriod: HistoryPeriod = period, silent = false) {
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const qs = selectedPeriod === 'all' ? '' : `?period=${selectedPeriod}`;
      const [dashRes, merchRes, ordRes, escRes] = await Promise.all([
        apiRequest<AdminDashboardStats>(`/admin/dashboard${qs}`),
        apiRequest<AdminMerchantItem[]>('/admin/merchants'),
        apiRequest<OrderData[]>(`/admin/orders${qs}`),
        apiRequest<AdminEscrowData>(`/admin/escrow${qs}`),
      ]);
      setStats(dashRes.data ?? null);
      setMerchants(merchRes.data ?? []);
      setOrders(ordRes.data ?? []);
      setEscrowData(escRes.data ?? null);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Gagal memuat data admin.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadAdminData(period);
  }, [period]);

  useRealtimeEvents(['order_updated', 'merchant_updated', 'payout_updated'], () => {
    void loadAdminData(period, true);
  });

  async function handleVerify(merchantId: number, status: 'active' | 'rejected' | 'suspended') {
    setError('');
    setMessage('');
    try {
      const res = await apiRequest(`/admin/merchants/${merchantId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setMessage(res.message);
      await loadAdminData(period);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status merchant.');
    }
  }

  async function handleProcessPayout(payoutId: number, action: 'approve' | 'reject') {
    setError('');
    setMessage('');
    try {
      const res = await apiRequest(`/admin/payouts/${payoutId}/process`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          note: action === 'approve' ? 'Disetujui Admin (Simulasi Transfer)' : 'Ditolak Admin',
        }),
      });
      setMessage(res.message);
      await loadAdminData(period);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pencairan.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">Dashboard Admin PrintHub</h1>
          <p className="mt-1 text-sm text-slate-600">
            Ringkasan platform, Rekening Bersama (Escrow), verifikasi merchant, dan pencairan dana.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter periode riwayat"
          className="inline-flex w-full rounded-lg border border-slate-200 bg-white p-1 shadow-xs sm:w-auto"
        >
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPeriod(opt.value)}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition sm:flex-none ${
                period === opt.value
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}
      {message && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {loading || !stats ? (
        <p className="mt-8 text-sm text-slate-500">Memuat dashboard admin...</p>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="ticket p-4">
              <p className="text-xs font-medium text-slate-500">Total Pengguna</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{stats.users.total}</p>
              <p className="mt-1 text-xs text-slate-500">
                {stats.users.customers} customer • {stats.users.merchants} merchant
              </p>
            </div>
            <div className="ticket p-4">
              <p className="text-xs font-medium text-slate-500">Mitra Percetakan</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {stats.merchants.active} Aktif
              </p>
              <p className="mt-1 text-xs text-amber-700">
                {stats.merchants.pending} menunggu verifikasi
              </p>
            </div>
            <div className="ticket p-4">
              <p className="text-xs font-medium text-slate-500">Total Pesanan</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{stats.orders.total}</p>
              <p className="mt-1 text-xs text-slate-500">
                {stats.orders.completed} selesai • {stats.orders.in_progress} berjalan
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
              <p className="text-xs font-medium text-amber-800">Dana Ditahan (Rekber)</p>
              <p className="mt-1 text-xl font-bold text-amber-950">
                {formatRupiah(stats.escrow.total_held)}
              </p>
              <p className="mt-1 text-xs text-amber-800">
                {stats.escrow.pending_payouts} payout menunggu
              </p>
            </div>
            <div className="ticket p-4">
              <p className="text-xs font-medium text-slate-500">Biaya Admin / Pajak (5%)</p>
              <p className="mt-1 text-xl font-bold text-indigo-700">
                {formatRupiah(stats.revenue.total_commission)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                GMV: {formatRupiah(stats.revenue.total_gmv)}
              </p>
            </div>
          </div>

          {/* Persetujuan Pencairan Merchant */}
          <section className="mt-8 sm:mt-10">
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              Permintaan Pencairan Dana Merchant (Simulasi Payout)
            </h2>

            {!escrowData || escrowData.payout_requests.length === 0 ? (
              <div className="mt-3 rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                Belum ada pengajuan pencairan dana dari merchant.
              </div>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="mt-3 space-y-3 md:hidden">
                  {escrowData.payout_requests.map((p) => (
                    <div
                      key={p.id}
                      className="ticket p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">{p.merchant?.storeName}</p>
                          <p className="text-xs text-slate-600">
                            {p.bankName} — {p.accountNumber} ({p.accountName})
                          </p>
                        </div>
                        <StatusBadge status={p.status} />
                      </div>
                      <p className="mt-2 text-base font-bold text-slate-900">
                        {formatRupiah(p.amount)}
                      </p>
                      {p.status === 'pending' && (
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => void handleProcessPayout(p.id, 'approve')}
                            className="rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Setujui Transfer
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleProcessPayout(p.id, 'reject')}
                            className="rounded-lg border border-rose-300 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="mt-3 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Toko</th>
                        <th className="px-4 py-3">Rekening Tujuan</th>
                        <th className="px-4 py-3">Nominal</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {escrowData.payout_requests.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-medium">{p.merchant?.storeName}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {p.bankName} — {p.accountNumber} ({p.accountName})
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {formatRupiah(p.amount)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={p.status} />
                          </td>
                          <td className="px-4 py-3">
                            {p.status === 'pending' ? (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleProcessPayout(p.id, 'approve')}
                                  className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  Setujui Transfer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleProcessPayout(p.id, 'reject')}
                                  className="rounded border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  Tolak
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Selesai diproses</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Verifikasi Merchant */}
          <section className="mt-8 sm:mt-10">
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              Verifikasi &amp; Daftar Merchant
            </h2>

            {/* Mobile cards */}
            <div className="mt-3 space-y-3 md:hidden">
              {merchants.map((m) => (
                <div
                  key={m.id}
                  className="ticket p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{m.storeName}</p>
                      <p className="text-xs text-slate-500">{m.address}</p>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>
                  <div className="mt-2 text-xs text-slate-600">
                    <p>
                      Pemilik: <strong>{m.user.name}</strong> ({m.user.email})
                    </p>
                    {m.bankAccountNumber && (
                      <p className="mt-1 font-mono text-[11px] text-indigo-700">
                        Rek: {m.bankName} {m.bankAccountNumber} ({m.bankAccountName})
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {m.status !== 'active' && (
                      <button
                        type="button"
                        onClick={() => void handleVerify(m.id, 'active')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Setujui
                      </button>
                    )}
                    {m.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => void handleVerify(m.id, 'rejected')}
                        className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Tolak
                      </button>
                    )}
                    {m.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => void handleVerify(m.id, 'suspended')}
                        className="rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="mt-3 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Toko</th>
                    <th className="px-4 py-3">Pemilik &amp; Rekening</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Aksi Verifikasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {merchants.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{m.storeName}</p>
                        <p className="text-xs text-slate-500">{m.address}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p className="font-medium text-slate-800">{m.user.name}</p>
                        <p>{m.user.email}</p>
                        {m.bankAccountNumber && (
                          <p className="mt-1 font-mono text-[11px] text-indigo-700">
                            Rek: {m.bankName} {m.bankAccountNumber} ({m.bankAccountName})
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={m.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {m.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleVerify(m.id, 'active')}
                              className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              Setujui
                            </button>
                          )}
                          {m.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void handleVerify(m.id, 'rejected')}
                              className="rounded border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              Tolak
                            </button>
                          )}
                          {m.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleVerify(m.id, 'suspended')}
                              className="rounded border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Monitoring Transaksi & Rekening Bersama (tanpa tombol refund) */}
          <section className="mt-8 sm:mt-10">
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              Monitoring Transaksi &amp; Rekening Bersama
            </h2>

            {orders.length === 0 ? (
              <div className="mt-3 rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                Belum ada transaksi di platform.
              </div>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="mt-3 space-y-3 md:hidden">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="ticket p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-bold text-slate-900">
                            {order.orderNumber}
                          </p>
                          <p className="text-xs text-slate-400">
                            {formatDateTime(order.createdAt)}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <StatusBadge status={order.orderStatus} />
                          {order.escrow && <StatusBadge status={order.escrow.status} />}
                        </div>
                      </div>
                      <div className="mt-2 text-xs text-slate-600">
                        <p>
                          Customer: <strong>{order.user?.name}</strong>
                        </p>
                        <p>
                          Toko: <strong>{order.merchant?.storeName}</strong>
                        </p>
                      </div>
                      <div className="mt-2 border-t border-slate-100 pt-2 text-xs">
                        <p className="font-bold text-indigo-700">
                          Total: {formatRupiah(order.total)}
                        </p>
                        <p className="text-slate-500">
                          Toko: {formatRupiah(order.subtotal)} • Biaya Admin:{' '}
                          {formatRupiah(order.commission)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="mt-3 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Invoice</th>
                        <th className="px-4 py-3">Customer / Merchant</th>
                        <th className="px-4 py-3">Total / Biaya Admin</th>
                        <th className="px-4 py-3">Status Order &amp; Rekber</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.map((order) => (
                        <tr key={order.id}>
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs font-bold">{order.orderNumber}</p>
                            <p className="text-xs text-slate-400">
                              {formatDateTime(order.createdAt)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-slate-800">{order.user?.name}</p>
                            <p className="text-slate-500">{order.merchant?.storeName}</p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-semibold">Total: {formatRupiah(order.total)}</p>
                            <p className="text-slate-500">
                              Toko: {formatRupiah(order.subtotal)} • Biaya Admin:{' '}
                              {formatRupiah(order.commission)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col items-start gap-1">
                              <StatusBadge status={order.orderStatus} />
                              {order.escrow && <StatusBadge status={order.escrow.status} />}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
