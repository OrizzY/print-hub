import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import type { AuthUser, MerchantBasic } from '../../api/types';
import { useAuth } from '../../context/AuthContext';

export function RegisterPage() {
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<'customer' | 'merchant'>('customer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [address, setAddress] = useState('');
  const [operatingHours, setOperatingHours] = useState('Senin–Sabtu 08.00–20.00');
  const [bankName, setBankName] = useState('BCA');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload =
        role === 'merchant'
          ? {
              name,
              email,
              phone,
              password,
              role,
              store_name: storeName,
              address,
              operating_hours: operatingHours,
              bank_name: bankName,
              bank_account_number: bankAccountNumber,
              bank_account_name: bankAccountName,
            }
          : { name, email, phone: phone || undefined, password, role };

      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        merchant?: MerchantBasic;
      }>('/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const createdUser: AuthUser = {
        ...res.data!.user,
        merchant: res.data?.merchant ?? null,
      };
      loginWithToken(res.data!.token, createdUser);

      if (createdUser.role === 'merchant') {
        navigate('/merchant/products');
      } else {
        navigate('/merchants');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registrasi gagal.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="ticket p-6">
        <h1 className="text-4xl font-extrabold text-slate-900">Daftar Akun PrintHub</h1>
        <p className="mt-1 text-sm text-slate-600">Pilih jenis akun sesuai kebutuhan Anda.</p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setRole('customer')}
            className={`rounded-lg border py-2 text-sm font-semibold ${
              role === 'customer'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-slate-300 text-slate-600'
            }`}
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => setRole('merchant')}
            className={`rounded-lg border py-2 text-sm font-semibold ${
              role === 'merchant'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-slate-300 text-slate-600'
            }`}
          >
            Mitra Percetakan
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-slate-700">
              Nama Lengkap
            </label>
            <input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
                Nomor HP {role === 'merchant' ? '*' : '(opsional)'}
              </label>
              <input
                id="phone"
                required={role === 'merchant'}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {role === 'merchant' && (
            <div className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50/40 p-4">
              <p className="text-xs font-semibold text-indigo-800">
                Profil Toko Percetakan (akan diverifikasi Admin)
              </p>
              <div>
                <label htmlFor="store-name" className="block text-sm font-medium text-slate-700">
                  Nama Toko
                </label>
                <input
                  id="store-name"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="store-address" className="block text-sm font-medium text-slate-700">
                  Alamat Lokasi Pickup
                </label>
                <textarea
                  id="store-address"
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="store-hours" className="block text-sm font-medium text-slate-700">
                  Jam Operasional
                </label>
                <input
                  id="store-hours"
                  value={operatingHours}
                  onChange={(e) => setOperatingHours(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="border-t border-indigo-200 pt-3">
                <p className="text-xs font-semibold text-indigo-800">
                  Rekening Pencairan Dana Toko (Wajib)
                </p>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="bank-name"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Bank / E-Wallet
                    </label>
                    <input
                      id="bank-name"
                      required
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="BCA / BNI / Mandiri / GoPay"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="bank-account-number"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Nomor Rekening
                    </label>
                    <input
                      id="bank-account-number"
                      required
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                      placeholder="Contoh: 1234567890"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label
                    htmlFor="bank-account-name"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Nama Pemilik Rekening
                  </label>
                  <input
                    id="bank-account-name"
                    required
                    value={bankAccountName}
                    onChange={(e) => setBankAccountName(e.target.value)}
                    placeholder="Sesuai buku tabungan / akun e-wallet"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? 'Mendaftar...' : 'Daftar Sekarang'}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-600">
          Sudah punya akun?{' '}
          <Link to="/login" className="font-medium text-indigo-600 hover:underline">
            Masuk
          </Link>
        </p>
      </div>
    </div>
  );
}
