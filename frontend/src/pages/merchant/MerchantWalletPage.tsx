import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../api/client';
import type { MerchantWalletData } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents';
import {
  formatDateTime,
  formatRupiah,
  formatRupiahInput,
  parseRupiahInput,
} from '../../utils/format';

export function MerchantWalletPage() {
  const { refreshMe } = useAuth();
  const [wallet, setWallet] = useState<MerchantWalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [amountInput, setAmountInput] = useState('');
  const [bankName, setBankName] = useState('BCA');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadWallet(silent = false) {
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const res = await apiRequest<MerchantWalletData>('/merchant/wallet');
      const data = res.data ?? null;
      setWallet(data);
      if (!silent && data?.bank_account) {
        if (data.bank_account.bank_name) setBankName(data.bank_account.bank_name);
        if (data.bank_account.account_number) setAccountNumber(data.bank_account.account_number);
        if (data.bank_account.account_name) setAccountName(data.bank_account.account_name);
      }
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Gagal memuat dompet toko.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadWallet();
  }, []);

  useRealtimeEvents(['order_updated', 'payout_updated'], () => {
    void loadWallet(true);
  });

  async function handleRequestPayout(e: FormEvent) {
    e.preventDefault();
    const numericAmount = parseRupiahInput(amountInput);
    if (numericAmount < 10000) {
      setError('Minimal pencairan dana adalah Rp. 10.000.');
      return;
    }

    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      const res = await apiRequest('/merchant/payouts', {
        method: 'POST',
        body: JSON.stringify({
          amount: numericAmount,
          bank_name: bankName,
          account_number: accountNumber,
          account_name: accountName,
        }),
      });
      setMessage(res.message);
      setAmountInput('');
      await Promise.all([loadWallet(), refreshMe()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan pencairan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-4xl font-extrabold text-slate-900">Dompet Toko &amp; Rekening Bersama</h1>
      <p className="mt-1 text-sm text-slate-600">
        100% harga toko masuk ke saldo siap tarik setelah kode pickup terverifikasi (pajak / biaya
        admin 5% dibayar customer di atas harga toko).
      </p>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}
      {message && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {loading || !wallet ? (
        <p className="mt-8 text-sm text-slate-500">Memuat dompet toko...</p>
      ) : (
        <>
          {wallet.bank_account && wallet.bank_account.account_number && (
            <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/50 px-4 py-3 text-xs text-indigo-900">
              <strong>Rekening Terdaftar Toko:</strong> {wallet.bank_account.bank_name} —{' '}
              <span className="font-mono font-semibold">{wallet.bank_account.account_number}</span>{' '}
              a.n. {wallet.bank_account.account_name}
            </div>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
              <p className="text-xs font-medium text-emerald-800">Saldo Siap Tarik (Virtual)</p>
              <p className="mt-1 text-2xl font-bold text-emerald-950">
                {formatRupiah(wallet.available_balance)}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
              <p className="text-xs font-medium text-amber-800">Dana Ditahan di Rekber (HELD)</p>
              <p className="mt-1 text-2xl font-bold text-amber-950">
                {formatRupiah(wallet.held_balance)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Pendapatan Bersih</p>
              <p className="mt-1 text-2xl font-bold text-indigo-700">
                {formatRupiah(wallet.total_earned)}
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleRequestPayout}
              className="h-fit space-y-4 ticket p-5"
            >
              <h2 className="text-base font-bold text-slate-900">
                Ajukan Pencairan Dana (Simulasi)
              </h2>
              <div>
                <label htmlFor="payout-amount" className="block text-sm font-medium text-slate-700">
                  Nominal Pencairan (Rp)
                </label>
                <input
                  id="payout-amount"
                  type="text"
                  inputMode="numeric"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(formatRupiahInput(e.target.value))}
                  placeholder="Rp. 50.000"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="bank-name" className="block text-sm font-medium text-slate-700">
                  Bank / E-Wallet
                </label>
                <input
                  id="bank-name"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="BCA / BNI / GoPay"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="acc-num" className="block text-sm font-medium text-slate-700">
                  Nomor Rekening / HP
                </label>
                <input
                  id="acc-num"
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="acc-name" className="block text-sm font-medium text-slate-700">
                  Nama Pemilik Rekening
                </label>
                <input
                  id="acc-name"
                  required
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || wallet.available_balance < 10000}
                className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Mengirim...' : 'Ajukan Tarik Dana'}
              </button>
            </form>

            <div className="space-y-6 lg:col-span-2">
              <div className="ticket p-5">
                <h2 className="text-base font-bold text-slate-900">
                  Riwayat Dana Rekening Bersama (Escrow)
                </h2>
                {wallet.escrow_transactions.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">Belum ada transaksi Rekber.</p>
                ) : (
                  <div className="mt-3 space-y-2 text-sm">
                    {wallet.escrow_transactions.map((e) => (
                      <div
                        key={e.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3"
                      >
                        <div>
                          <p className="font-mono text-xs font-bold">{e.order?.orderNumber}</p>
                          <p className="text-xs text-slate-500">
                            Total {formatRupiah(e.grossAmount)} • Komisi{' '}
                            {formatRupiah(e.commissionAmount)}
                          </p>
                        </div>
                        <div className="text-right">
                          <StatusBadge status={e.status} />
                          <p className="mt-1 font-bold text-emerald-700">
                            +{formatRupiah(e.merchantAmount)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="ticket p-5">
                <h2 className="text-base font-bold text-slate-900">Riwayat Pencairan Dana</h2>
                {wallet.payout_requests.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">Belum ada pengajuan pencairan.</p>
                ) : (
                  <div className="mt-3 space-y-2 text-sm">
                    {wallet.payout_requests.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {p.bankName} — {p.accountNumber} ({p.accountName})
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateTime(p.createdAt)}
                            {p.note ? ` • ${p.note}` : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <StatusBadge status={p.status} />
                          <p className="mt-1 font-bold text-slate-900">{formatRupiah(p.amount)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
