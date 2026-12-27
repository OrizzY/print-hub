import { useEffect, useState } from 'react';
import { apiRequest, downloadPrivateDocument } from '../../api/client';
import type { OrderData } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents';
import { formatDateTime, formatFinishing, formatPrintSide, formatRupiah } from '../../utils/format';

export function MerchantOrdersPage() {
  const { refreshMe } = useAuth();
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const [rejectReasons, setRejectReasons] = useState<Record<number, string>>({});
  const [pickupInputs, setPickupInputs] = useState<Record<number, string>>({});

  async function loadOrders(filter = statusFilter, silent = false) {
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const qs = filter ? `?status=${encodeURIComponent(filter)}` : '';
      const res = await apiRequest<OrderData[]>(`/merchant/orders${qs}`);
      setOrders(res.data ?? []);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Gagal memuat pesanan masuk.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrders();
  }, [statusFilter]);

  useRealtimeEvents(['order_updated'], () => {
    void loadOrders(statusFilter, true);
  });

  async function runOrderAction(
    orderId: number,
    action: 'accept' | 'reject' | 'processing' | 'ready' | 'pickup',
    body?: Record<string, unknown>
  ) {
    setBusyId(orderId);
    setError('');
    setMessage('');
    try {
      const res = await apiRequest(`/merchant/orders/${orderId}/${action}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      setMessage(res.message);
      await loadOrders();
      if (action === 'pickup') {
        await refreshMe();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aksi pesanan gagal.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold text-slate-900">Pesanan Masuk Toko</h1>
          <p className="mt-1 text-sm text-slate-600">
            Periksa file PDF pengajuan customer, setujui agar pembayaran Rekber terbuka, lalu cetak
            &amp; verifikasi kode pickup.
          </p>
        </div>

        <select
          aria-label="Filter status pesanan"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:w-auto"
        >
          <option value="">Semua Status</option>
          <option value="awaiting_merchant">Menunggu Persetujuan Toko</option>
          <option value="pending_payment">Disetujui — Menunggu Bayar Customer</option>
          <option value="accepted">Sudah Dibayar — Siap Cetak</option>
          <option value="processing">Sedang Dicetak</option>
          <option value="ready_for_pickup">Siap Diambil</option>
          <option value="completed">Selesai</option>
          <option value="rejected">Ditolak</option>
        </select>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}
      {message && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-slate-500">Memuat pesanan masuk...</p>
      ) : orders.length === 0 ? (
        <div className="mt-8 ticket p-8 text-center text-sm text-slate-500">
          Belum ada pesanan untuk filter yang dipilih.
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {orders.map((order) => (
            <div
              key={order.id}
              className="ticket p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-base font-bold text-slate-900">
                    {order.orderNumber}
                  </span>
                  <span className="ml-3 text-xs text-slate-500">
                    {formatDateTime(order.createdAt)}
                  </span>
                  <p className="mt-1 text-sm text-slate-700">
                    Customer: <strong>{order.user?.name}</strong> (
                    {order.user?.phone || order.user?.email})
                  </p>
                </div>
                <div className="text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    {order.escrow && <StatusBadge status={order.escrow.status} />}
                    <StatusBadge status={order.orderStatus} />
                  </div>
                  <p className="mt-1 text-sm font-bold text-indigo-700">
                    Total Bayar: {formatRupiah(order.total)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Harga Toko: {formatRupiah(order.subtotal)} • Biaya Admin ({order.commissionRate}
                    %): {formatRupiah(order.commission)}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
                {order.items.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-900">
                        {item.productNameSnapshot} × {item.quantity}
                      </p>
                      {item.specifications && (
                        <p className="text-xs text-slate-500">
                          {item.specifications.paper_size ?? '-'} •{' '}
                          {formatPrintSide(item.specifications.print_side)} •{' '}
                          {item.specifications.page_count ?? 1} hal • Finishing:{' '}
                          {formatFinishing(item.specifications.finishing)}
                          {item.specifications.notes ? ` • "${item.specifications.notes}"` : ''}
                        </p>
                      )}
                    </div>
                    {item.documents?.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => void downloadPrivateDocument(doc.id, doc.fileName)}
                        className="rounded border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        Unduh PDF ({doc.fileName})
                      </button>
                    ))}
                  </div>
                ))}
              </div>

              {/* Aksi sesuai alur baru */}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {order.orderStatus === 'awaiting_merchant' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => void runOrderAction(order.id, 'accept')}
                      className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 sm:w-auto"
                    >
                      Setujui Pesanan (Buka Pembayaran Customer)
                    </button>

                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={rejectReasons[order.id] ?? ''}
                        onChange={(e) =>
                          setRejectReasons((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Alasan penolakan (wajib jika tolak)"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs sm:w-60 sm:py-1.5"
                      />
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() =>
                          void runOrderAction(order.id, 'reject', {
                            rejection_reason: rejectReasons[order.id] ?? '',
                          })
                        }
                        className="w-full rounded-lg border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 sm:w-auto sm:py-1.5"
                      >
                        Tolak Pengajuan
                      </button>
                    </div>
                  </>
                )}

                {order.orderStatus === 'pending_payment' && (
                  <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                    Pesanan sudah disetujui. Menunggu customer menyelesaikan pembayaran ke Rekening
                    Bersama sebelum proses cetak dimulai.
                  </p>
                )}

                {order.orderStatus === 'accepted' && (
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => void runOrderAction(order.id, 'processing')}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Dana Rekber Masuk — Mulai Proses Cetak
                  </button>
                )}

                {order.orderStatus === 'processing' && (
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => void runOrderAction(order.id, 'ready')}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Selesai Cetak (Terbitkan Kode Pickup)
                  </button>
                )}

                {order.orderStatus === 'ready_for_pickup' && (
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={pickupInputs[order.id] ?? ''}
                      onChange={(e) =>
                        setPickupInputs((prev) => ({ ...prev, [order.id]: e.target.value }))
                      }
                      placeholder="Masukkan kode PH-XXXX"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs uppercase sm:w-48 sm:py-1.5"
                    />
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() =>
                        void runOrderAction(order.id, 'pickup', {
                          pickup_code: pickupInputs[order.id] ?? '',
                        })
                      }
                      className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 sm:w-auto sm:py-1.5"
                    >
                      Verifikasi Pickup &amp; Lepas Dana Rekber
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
