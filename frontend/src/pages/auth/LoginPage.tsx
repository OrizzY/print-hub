import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import type { AuthUser, MerchantBasic } from '../../api/types';
import { useAuth } from '../../context/AuthContext';

export function LoginPage() {
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        merchant?: MerchantBasic;
      }>('/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      const loggedUser: AuthUser = {
        ...res.data!.user,
        merchant: res.data?.merchant ?? null,
      };
      loginWithToken(res.data!.token, loggedUser, rememberMe);

      if (loggedUser.role === 'merchant') {
        navigate('/merchant/orders');
      } else if (loggedUser.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/merchants');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="ticket p-6">
        <h1 className="text-4xl font-extrabold text-slate-900">Masuk ke PrintHub</h1>
        <p className="mt-1 text-sm text-slate-600">
          Gunakan akun customer, merchant, atau admin Anda.
        </p>

        {error && (
          <div className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="budi@student.ac.id"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Ingat sesi di browser ini (jika tidak dicentang, sesi disimpan di sessionStorage per tab)
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? 'Memproses...' : 'Masuk'}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-600">
          Belum punya akun?{' '}
          <Link to="/register" className="font-medium text-indigo-600 hover:underline">
            Daftar di sini
          </Link>
        </p>

        <div className="mt-6 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <p className="font-semibold text-slate-800">Akun Demo (password: password123):</p>
          <ul className="mt-1 space-y-0.5">
            <li>Customer: budi@student.ac.id</li>
            <li>Merchant: toko1@printhub.id</li>
            <li>Admin: admin@printhub.id</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
