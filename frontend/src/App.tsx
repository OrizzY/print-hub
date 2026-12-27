import { Link, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { CheckoutPage } from './pages/customer/CheckoutPage';
import { MerchantDetailPage } from './pages/customer/MerchantDetailPage';
import { MerchantListPage } from './pages/customer/MerchantListPage';
import { OrderDetailPage } from './pages/customer/OrderDetailPage';
import { OrdersPage } from './pages/customer/OrdersPage';
import { MerchantOrdersPage } from './pages/merchant/MerchantOrdersPage';
import { MerchantProductsPage } from './pages/merchant/MerchantProductsPage';
import { MerchantWalletPage } from './pages/merchant/MerchantWalletPage';

function HomePage() {
  const { user } = useAuth();

  const primary =
    'inline-flex min-h-12 items-center justify-center rounded-lg bg-indigo-600 px-6 font-semibold text-white hover:bg-indigo-700';
  const secondary =
    'inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-ink px-6 font-semibold hover:bg-white';
  const steps = [
    ['Ajukan', 'Unggah PDF dan atur spesifikasi cetak.'],
    ['Disetujui toko', 'Toko memeriksa file Anda dulu.'],
    ['Bayar', 'Dana ditahan di Rekening Bersama.'],
    ['Ambil', 'Tunjukkan kode pickup, tanpa antre.'],
  ];

  return (
    <main className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:min-h-[calc(100vh-3.75rem)] lg:grid-cols-[1.4fr_1fr]">
      <div>
        <h1 className="text-5xl font-extrabold sm:text-6xl lg:text-7xl">
          Marketplace Percetakan Online Multi-Merchant
        </h1>
        <p className="mt-5 max-w-xl text-base text-slate-700 sm:text-lg">
          Unggah file PDF, atur spesifikasi cetak, bayar secara online lewat Rekening Bersama, dan
          ambil hasil cetakan dengan kode pickup unik tanpa antre.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          {user?.role === 'merchant' ? (
            <>
              <Link to="/merchant/products" className={primary}>
                Kelola Layanan Toko Saya
              </Link>
              <Link to="/merchant/orders" className={secondary}>
                Pesanan Masuk
              </Link>
            </>
          ) : (
            <>
              <Link to="/merchants" className={primary}>
                Jelajahi Percetakan
              </Link>
              {!user && (
                <Link to="/login" className={secondary}>
                  Masuk
                </Link>
              )}
            </>
          )}
        </div>
      </div>

      <ol aria-label="Alur pesanan" className="ticket">
        {steps.map(([title, desc], i) => (
          <li key={title} className={`flex gap-4 p-5 ${i ? 'tear' : ''}`}>
            <span className="display w-7 text-3xl font-extrabold text-indigo-600">{i + 1}</span>
            <span>
              <span className="display block text-xl font-bold">{title}</span>
              <span className="block text-sm text-slate-600">{desc}</span>
            </span>
          </li>
        ))}
      </ol>
    </main>
  );
}

export default function App() {
  return (
    <div className="min-h-screen pt-15">
      <Navbar />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/merchants" element={<MerchantListPage />} />
        <Route path="/merchants/:id" element={<MerchantDetailPage />} />

        {/* Rute Khusus Customer */}
        <Route
          path="/checkout/:merchantId"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <OrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:id"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <OrderDetailPage />
            </ProtectedRoute>
          }
        />

        {/* Rute Khusus Merchant */}
        <Route
          path="/merchant/products"
          element={
            <ProtectedRoute allowedRoles={['merchant']}>
              <MerchantProductsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/merchant/orders"
          element={
            <ProtectedRoute allowedRoles={['merchant']}>
              <MerchantOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/merchant/wallet"
          element={
            <ProtectedRoute allowedRoles={['merchant']}>
              <MerchantWalletPage />
            </ProtectedRoute>
          }
        />

        {/* Rute Khusus Admin */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </div>
  );
}
