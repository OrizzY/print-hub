import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import type { OrderData } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents';
import { formatDateTime, formatRupiah } from '../../utils/format';

export function OrdersPage() {
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadOrders(silent = false) {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest<OrderData[]>('/orders');
      setOrders(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat pesanan.');
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrders();
  }, []);

  useRealtimeEvents(['order_updated'], () => {
    void loadOrders(true);
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">Pesanan Saya</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau persetujuan toko, lakukan pembayaran, dan lihat kode pickup Anda.
          </p>
        </div>
        <Link
          to="/merchants"
          className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-indigo-700 sm:w-auto sm:py-2"
        >
          Ajukan Pesanan Baru
        </Link>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-slate-500">Memuat pesanan...</p>
      ) : orders.length === 0 ? (
        <div className="mt-8 ticket p-8 text-center text-sm text-slate-500">
          Anda belum memiliki pesanan cetak.
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {orders.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="block ticket p-4 transition hover:border-indigo-300 sm:p-5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {order.orderNumber}
                  </span>
                  <span className="ml-2 block text-xs text-slate-500 sm:ml-3 sm:inline">
                    {formatDateTime(order.createdAt)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {order.escrow && <StatusBadge status={order.escrow.status} />}
                  <StatusBadge status={order.orderStatus} />
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-slate-800">{order.merchant?.storeName}</p>
                  <p className="text-xs text-slate-500">
                    {order.items.map((i) => `${i.productNameSnapshot} (×${i.quantity})`).join(', ')}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="font-bold text-indigo-700">{formatRupiah(order.total)}</p>
                  {order.orderStatus === 'ready_for_pickup' && order.pickupCode && (
                    <p className="mt-1 inline-block border-2 border-dashed border-ink bg-stabilo px-3 py-1 font-mono text-base font-bold">
                      Kode Pickup: {order.pickupCode}
                    </p>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
