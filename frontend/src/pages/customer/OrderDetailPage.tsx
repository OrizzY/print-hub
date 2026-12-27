import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest, downloadPrivateDocument } from '../../api/client';
import type { OrderData } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents';
import {
  formatDateTime,
  formatFinishing,
  formatPrintSide,
  formatRupiah,
  formatRupiahInput,
  parseRupiahInput,
  PAYMENT_METHOD_OPTIONS,
} from '../../utils/format';

const ORDER_STEPS = [
  { status: 'awaiting_merchant', label: 'Diajukan' },
  { status: 'pending_payment', label: 'Bayar' },
  { status: 'accepted', label: 'Dibayar' },
  { status: 'processing', label: 'Dicetak' },
  { status: 'ready_for_pickup', label: 'Siap diambil' },
  { status: 'completed', label: 'Selesai' },
];

export function OrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<OrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<string>('qris');
  const [amountInput, setAmountInput] = useState<string>('');

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  async function loadOrder(silent = false) {
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const res = await apiRequest<OrderData>(`/orders/${id}`);
      setOrder(res.data ?? null);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Gagal memuat detail pesanan.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrder();
  }, [id]);

  useRealtimeEvents(['order_updated'], () => {
    void loadOrder(true);
  });

  async function handleSubmitPayment(e: FormEvent) {
    e.preventDefault();
    if (!order) return;

    const numericAmount = parseRupiahInput(amountInput);
    if (numericAmount <= 0) {
      setError('Masukkan nominal pembayaran terlebih dahulu.');
      return;
    }
    if (Math.round(numericAmount) !== Math.round(order.total)) {
      setError(
        `Nominal yang dimasukkan (${formatRupiah(numericAmount)}) harus sesuai dengan total tagihan (${formatRupiah(order.total)}).`
      );
      return;
    }

    setBusy(true);
    setError('');
    setActionMessage('');
    try {
      const res = await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          order_id: order.id,
          payment_method: paymentMethod,
          amount: numericAmount,
        }),
      });
      setActionMessage(res.message);
      setAmountInput('');
      await loadOrder();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    if (!order) return;
    setBusy(true);
    setError('');
    setActionMessage('');
    try {
      await apiRequest(`/orders/${order.id}/cancel`, { method: 'POST' });
      setActionMessage('Pesanan berhasil dibatalkan.');
      await loadOrder();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membatalkan pesanan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (!order) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/orders/${order.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: comment.trim() || undefined }),
      });
      setActionMessage('Terima kasih! Ulasan Anda berhasil disimpan.');
      await loadOrder();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-500">Memuat...</div>;
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-rose-700">
        {error || 'Pesanan tidak ditemukan.'}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <Link to="/orders" className="text-sm font-medium text-indigo-600 hover:underline">
        &larr; Kembali ke Pesanan Saya
      </Link>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}
      {actionMessage && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {actionMessage}
        </div>
      )}

      <div className="ticket mt-4 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs text-slate-500">Nomor Pesanan</p>
            <h1 className="font-mono text-lg font-bold text-slate-900 sm:text-xl">
              {order.orderNumber}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {order.merchant?.storeName} — {order.merchant?.address}
            </p>
          </div>
          <div className="self-start">
            <StatusBadge status={order.orderStatus} />
          </div>
        </div>

        {ORDER_STEPS.some((s) => s.status === order.orderStatus) && (
          <ol aria-label="Progres pesanan" className="mt-5 grid grid-cols-3 gap-x-1 gap-y-3 sm:grid-cols-6">
            {ORDER_STEPS.map((step, i) => {
              const current = ORDER_STEPS.findIndex((s) => s.status === order.orderStatus);
              return (
                <li
                  key={step.status}
                  aria-current={i === current ? 'step' : undefined}
                  className={`border-t-4 pt-1.5 text-xs font-semibold ${
                    i < current ? 'border-ink' : i === current ? 'border-indigo-600 text-indigo-700' : 'border-slate-200 text-slate-500'
                  }`}
                >
                  {step.label}
                </li>
              );
            })}
          </ol>
        )}

        {/* Status 1: Menunggu persetujuan toko */}
        {order.orderStatus === 'awaiting_merchant' && (
          <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
            <strong>Menunggu Konfirmasi Toko:</strong> File PDF dan spesifikasi cetak Anda sedang
            diperiksa oleh <strong>{order.merchant?.storeName}</strong>. Form pembayaran akan aktif
            setelah toko menyetujui pesanan ini.
          </div>
        )}

        {/* Status 2: Disetujui merchant -> Pilih metode & isi nominal sendiri (auto format Rp. 100.000) */}
        {order.orderStatus === 'pending_payment' && (
          <form
            onSubmit={handleSubmitPayment}
            className="mt-5 border-2 border-ink p-4 sm:p-5"
          >
            <h2 className="text-xl font-bold">
              Pesanan Disetujui Toko! Pilih Metode &amp; Lakukan Pembayaran
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              Dana Anda akan <strong>ditahan di Rekening Bersama (Escrow)</strong> dan baru dilepas
              ke toko setelah cetakan diambil dengan kode pickup.
            </p>

            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-700">1. Pilih Metode Pembayaran</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PAYMENT_METHOD_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition ${
                      paymentMethod === opt.value
                        ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value={opt.value}
                      checked={paymentMethod === opt.value}
                      onChange={() => setPaymentMethod(opt.value)}
                      className="mt-0.5 text-indigo-600"
                    />
                    <span>
                      <span className="block font-semibold text-slate-900">{opt.label}</span>
                      <span className="block text-xs text-slate-500">{opt.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="payment-amount"
                className="block text-xs font-semibold text-slate-700"
              >
                2. Masukkan Nominal Pembayaran (sesuai tagihan:{' '}
                <span className="font-bold text-indigo-700">{formatRupiah(order.total)}</span>)
              </label>
              <input
                id="payment-amount"
                type="text"
                inputMode="numeric"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(formatRupiahInput(e.target.value))}
                placeholder="Rp. 100.000"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none sm:max-w-xs"
              />
              <p className="mt-1 text-xs text-slate-500">
                Ketik angka saja, format otomatis berubah menjadi contoh: Rp. 100.000
              </p>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-4 w-full rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:w-auto"
            >
              {busy ? 'Memproses Pembayaran...' : 'Konfirmasi & Bayar ke Rekening Bersama'}
            </button>
          </form>
        )}

        {/* Panel Rekening Bersama jika sudah dibayar */}
        {order.escrow && (
          <div className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-indigo-950">Status Rekening Bersama (Escrow)</span>
              <StatusBadge status={order.escrow.status} />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-indigo-900">
              Total Ditahan: <strong>{formatRupiah(order.escrow.grossAmount)}</strong> • Bagian
              Toko (100% Harga Toko): <strong>{formatRupiah(order.escrow.merchantAmount)}</strong> •
              Biaya Admin / Pajak ({order.commissionRate}%):{' '}
              <strong>{formatRupiah(order.escrow.commissionAmount)}</strong>
            </p>
          </div>
        )}

        {order.orderStatus === 'ready_for_pickup' && order.pickupCode && (
          <div className="mt-5 border-2 border-dashed border-ink bg-stabilo p-4 text-center sm:p-6">
            <p className="text-sm font-semibold">
              Pesanan Siap Diambil — Tunjukkan Kode Pickup ke Petugas Toko
            </p>
            <p className="mt-2 font-mono text-4xl font-extrabold tracking-widest sm:text-6xl">
              {order.pickupCode}
            </p>
            <p className="mt-2 text-xs">
              Setelah kode diverifikasi toko, dana Rekening Bersama akan dilepas ke toko.
            </p>
          </div>
        )}

        {order.rejectionReason && (
          <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
            <strong>Alasan Penolakan Toko:</strong> {order.rejectionReason}
          </div>
        )}

        <div className="mt-6 border-t border-slate-200 pt-4">
          <h2 className="text-sm font-bold text-slate-900">Rincian Item Cetak</h2>
          <div className="mt-3 space-y-3">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-lg bg-slate-50 p-4 text-sm sm:flex-row sm:items-start sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-slate-900">{item.productNameSnapshot}</p>
                  <p className="text-xs text-slate-600">
                    {formatRupiah(item.priceSnapshot)} × {item.specifications?.page_count ?? 1} hal
                    × {item.quantity} rangkap
                  </p>
                  {item.specifications && (
                    <p className="mt-1 text-xs text-slate-500">
                      Kertas: {item.specifications.paper_size ?? '-'} • Sisi:{' '}
                      {formatPrintSide(item.specifications.print_side)} • Finishing:{' '}
                      {formatFinishing(item.specifications.finishing)}
                      {item.specifications.notes ? ` • Catatan: ${item.specifications.notes}` : ''}
                    </p>
                  )}
                  {item.documents && item.documents.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {item.documents.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => void downloadPrivateDocument(doc.id, doc.fileName)}
                          className="rounded border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                        >
                          Unduh PDF: {doc.fileName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <p className="font-bold text-slate-900 sm:text-right">
                  {formatRupiah(item.subtotal)}
                </p>
              </div>
            ))}
          </div>

          <dl className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 text-sm">
            <div className="flex justify-between gap-2 text-slate-600">
              <dt>Subtotal Layanan (Harga Toko)</dt>
              <dd className="shrink-0">{formatRupiah(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2 text-amber-700">
              <dt>Biaya Admin / Pajak Platform ({order.commissionRate}%)</dt>
              <dd className="shrink-0">+ {formatRupiah(order.commission)}</dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-slate-200 pt-2 text-base font-bold">
              <dt>Total Pembayaran</dt>
              <dd className="shrink-0 text-indigo-700">{formatRupiah(order.total)}</dd>
            </div>
          </dl>
        </div>

        {(order.orderStatus === 'awaiting_merchant' || order.orderStatus === 'pending_payment') && (
          <div className="mt-6">
            <button
              type="button"
              disabled={busy}
              onClick={handleCancel}
              className="w-full rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 sm:w-auto"
            >
              Batalkan Pengajuan Pesanan
            </button>
          </div>
        )}
      </div>

      {order.orderStatus === 'completed' && (
        <div className="mt-6 ticket p-4 sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">Ulasan Pesanan</h2>
          {order.review ? (
            <div className="mt-3 text-sm">
              <p className="text-amber-600">{'★'.repeat(order.review.rating)}</p>
              {order.review.comment && (
                <p className="mt-1 text-slate-700">{order.review.comment}</p>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmitReview} className="mt-3 space-y-3">
              <div>
                <label htmlFor="rating" className="block text-sm font-medium text-slate-700">
                  Rating (1–5)
                </label>
                <select
                  id="rating"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm sm:w-44"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} Bintang
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="comment" className="block text-sm font-medium text-slate-700">
                  Komentar
                </label>
                <textarea
                  id="comment"
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Bagikan pengalaman cetak Anda..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:w-auto"
              >
                Kirim Ulasan
              </button>
            </form>
          )}
        </div>
      )}

      {order.statusHistory && order.statusHistory.length > 0 && (
        <div className="mt-6 ticket p-4 sm:p-6">
          <h2 className="text-sm font-bold text-slate-900">Riwayat Status Pesanan</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {order.statusHistory.map((h) => (
              <li
                key={h.id}
                className="flex flex-col gap-1 border-b border-slate-100 pb-2 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={h.newStatus} />
                  {h.note && <span className="text-xs text-slate-600 sm:text-sm">{h.note}</span>}
                </div>
                <span className="text-xs text-slate-400">{formatDateTime(h.createdAt)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
