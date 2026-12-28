import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { formatRupiah } from '../utils/format';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-slate-200 bg-white">
      <div aria-hidden="true" className="h-1 bg-[linear-gradient(90deg,var(--color-cyan-ink)_25%,var(--color-indigo-500)_25%_50%,var(--color-stabilo)_50%_75%,var(--color-ink)_75%)]" />
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          aria-label="PrintHub"
          onClick={closeMenu}
          className="display flex items-center gap-2 text-2xl font-extrabold"
        >
          <svg aria-hidden="true" className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <circle cx="12" cy="12" r="7" />
            <circle cx="12" cy="12" r="2.5" fill="var(--color-indigo-600)" stroke="none" />
            <path d="M12 1v22M1 12h22" strokeWidth={1.25} />
          </svg>
          <span className="flex items-center"><span className="text-black">Print</span><span className="rounded-md bg-orange-500 px-1.5 py-0.5 text-black">Hub</span></span>
        </Link>

        {/* Tombol menu hamburger untuk layar mobile */}
        <button
          type="button"
          aria-label="Toggle menu navigasi"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-100 md:hidden"
        >
          {menuOpen ? (
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>

        {/* Navigasi Desktop */}
        <nav className="hidden items-center gap-4 text-sm font-medium text-slate-700 md:flex">
          {user?.role !== 'merchant' && (
            <NavLink to="/merchants" className={({ isActive }) =>
                `rounded-lg px-3 py-2 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }>
              Percetakan
            </NavLink>
          )}

          {user?.role === 'customer' && (
            <NavLink to="/orders" className={({ isActive }) =>
                `rounded-lg px-3 py-2 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }>
              Pesanan Saya
            </NavLink>
          )}

          {user?.role === 'merchant' && (
            <>
              <NavLink to="/merchant/orders" className={({ isActive }) =>
                `rounded-lg px-3 py-2 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }>
                Pesanan Masuk
              </NavLink>
              <NavLink to="/merchant/products" className={({ isActive }) =>
                `rounded-lg px-3 py-2 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }>
                Kelola Layanan
              </NavLink>
              <NavLink to="/merchant/wallet" className={({ isActive }) =>
                `rounded-lg px-3 py-2 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }>
                Dompet Toko
              </NavLink>
            </>
          )}

          {user?.role === 'admin' && (
            <NavLink to="/admin" className={({ isActive }) =>
                `rounded-lg px-3 py-2 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }>
              Dashboard Admin
            </NavLink>
          )}

          {user ? (
            <div className="flex items-center gap-3 border-l border-slate-200 pl-3">
              {user.role === 'merchant' && typeof user.walletBalance === 'number' && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                  Saldo Toko: {formatRupiah(user.walletBalance)}
                </span>
              )}
              <span className="text-xs text-slate-500">
                {user.name} ({user.role})
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Keluar
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-lg px-3 py-1.5 text-slate-700 hover:bg-slate-100"
              >
                Masuk
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-white hover:bg-indigo-700"
              >
                Daftar
              </Link>
            </div>
          )}
        </nav>
      </div>

      {/* Menu Mobile Dropdown */}
      {menuOpen && (
        <div className="max-h-[calc(100vh-3.75rem)] overflow-y-auto border-t border-slate-200 bg-white px-4 py-3 shadow-lg md:hidden">
          <nav className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            {user?.role !== 'merchant' && (
              <NavLink
                to="/merchants"
                onClick={closeMenu}
                className={({ isActive }) =>
                `rounded-lg px-3 py-3 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }
              >
                Percetakan
              </NavLink>
            )}

            {user?.role === 'customer' && (
              <NavLink
                to="/orders"
                onClick={closeMenu}
                className={({ isActive }) =>
                `rounded-lg px-3 py-3 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }
              >
                Pesanan Saya
              </NavLink>
            )}

            {user?.role === 'merchant' && (
              <>
                <NavLink
                  to="/merchant/orders"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                `rounded-lg px-3 py-3 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }
                >
                  Pesanan Masuk
                </NavLink>
                <NavLink
                  to="/merchant/products"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                `rounded-lg px-3 py-3 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }
                >
                  Kelola Layanan
                </NavLink>
                <NavLink
                  to="/merchant/wallet"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                `rounded-lg px-3 py-3 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }
                >
                  Dompet Toko
                </NavLink>
              </>
            )}

            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                onClick={closeMenu}
                className={({ isActive }) =>
                `rounded-lg px-3 py-3 ${isActive ? 'bg-stabilo text-ink' : 'hover:bg-slate-100'}`
              }
              >
                Dashboard Admin
              </NavLink>
            )}

            <div className="mt-2 border-t border-slate-200 pt-3">
              {user ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 text-xs text-slate-600">
                    <span>
                      {user.name} ({user.role})
                    </span>
                    {user.role === 'merchant' && typeof user.walletBalance === 'number' && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                        Saldo: {formatRupiah(user.walletBalance)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full rounded-lg border border-slate-300 py-2 text-center text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Keluar
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={closeMenu}
                    className="rounded-lg border border-slate-300 py-2 text-center text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Masuk
                  </Link>
                  <Link
                    to="/register"
                    onClick={closeMenu}
                    className="rounded-lg bg-indigo-600 py-2 text-center text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    Daftar
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
