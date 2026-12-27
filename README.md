# PrintHub — Marketplace Multi-Merchant Jasa Percetakan Online

Proyek Akhir (UAS) E-Business: platform web marketplace percetakan online model **Pickup** dengan 3 peran pengguna (**Customer**, **Merchant**, dan **Admin**).

## Tech Stack
- **Frontend**: Vite + React + TypeScript + Tailwind CSS + React Router
- **Backend**: Node.js + Express + TypeScript + Prisma ORM + Zod + JWT + Multer
- **Database**: SQLite (`backend/prisma/dev.db` untuk dev, `test.db` untuk automated test)
- **Testing**: Vitest + Supertest (Backend), Vitest + React Testing Library (Frontend)

## Struktur Folder
```text
PrintHub/
├── backend/                # REST API Express + Prisma + SQLite
│   ├── prisma/             # schema.prisma (10 tabel), migrations/, seed.ts
│   ├── storage/private/    # Penyimpanan file PDF non-publik (BR-33)
│   ├── src/                # config, constants, middlewares, routes, controllers, utils
│   └── tests/              # Integration tests (Vitest + Supertest)
└── frontend/               # Web App Vite + React + Tailwind
    └── src/                # api, components, context, pages (auth/customer/merchant/admin), __tests__
```

## Cara Menjalankan Proyek

### 1. Jalankan Backend (`http://localhost:4000`)
```powershell
cd backend
npm install
copy .env.example .env
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

### 2. Jalankan Frontend (`http://localhost:5173`)
Buka terminal baru:
```powershell
cd frontend
npm install
npm run dev
```
Lalu buka browser ke `http://localhost:5173` (request `/api/*` otomatis diteruskan ke backend melalui proxy Vite).

### 3. Akses dari Perangkat Lain di Jaringan (Wi-Fi/LAN) yang Sama
Backend (`HOST=0.0.0.0`) dan Frontend (`host: true`) sudah dikonfigurasi agar bisa diakses dari HP atau laptop lain pada Wi-Fi yang sama:
1. Saat menjalankan `npm run dev` di `frontend/`, lihat alamat **Network** yang tampil di terminal (contoh: `http://192.168.1.10:5173`).
2. Buka alamat tersebut di browser HP/laptop lain — seluruh request `/api` otomatis diteruskan ke backend di laptop server.
3. Jika tidak bisa dibuka dari perangkat lain, izinkan Node.js / port `5173` (dan `4000` untuk akses API langsung) di **Windows Defender Firewall** untuk jaringan Private.

## Akun Demo (Hasil Seeder)
Semua akun demo menggunakan password: `password123`

| Role | Email | Status |
|---|---|---|
| Admin | `admin@printhub.id` | Aktif |
| Customer | `budi@student.ac.id` | Aktif |
| Merchant 1 | `toko1@printhub.id` | `active` (Print Cepat Kampus) |
| Merchant 2 | `toko2@printhub.id` | `active` (Grafika Sejahtera Copy & Print) |
| Merchant 3 | `toko3@printhub.id` | `pending` (Cetak Kilat Baru — untuk uji verifikasi Admin) |

## Menjalankan Automated Test & Build
```powershell
# Backend (20 integration tests + build TypeScript)
cd backend
npm test
npm run build

# Frontend (5 component/flow tests + production build Vite)
cd frontend
npm test
npm run build
```

## Ringkasan Endpoint API
- **Auth**: `POST /api/register`, `POST /api/login`, `POST /api/logout`, `GET /api/me`
- **Publik**: `GET /api/health`, `GET /api/categories`, `GET /api/merchants`, `GET /api/merchants/:id`, `GET /api/merchants/:id/products`, `GET /api/products`
- **Produk Merchant**: `GET/POST/PUT/DELETE /api/merchant/products`
- **Dokumen PDF Privat**: `POST /api/documents/upload`, `GET /api/documents/:id/download`
- **Order Customer**: `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel`
- **Payment**: `POST /api/payments`, `POST /api/payments/webhook` (HMAC-SHA512 + idempotent)
- **Workflow Merchant**: `GET /api/merchant/orders`, `POST /api/merchant/orders/:id/{accept,reject,processing,ready,pickup}`
- **Review & Admin**: `POST /api/orders/:id/review`, `GET /api/admin/{dashboard,merchants,orders,escrow}`, `POST /api/admin/merchants/:id/verify`, `POST /api/admin/payouts/:id/process`, `POST /api/admin/orders/:id/refund`
- **Simulasi Rekening Bersama (Virtual Wallet & Escrow)**: `GET /api/wallet`, `POST /api/wallet/topup`, `GET /api/merchant/wallet`, `POST /api/merchant/payouts`

## Alur Transaksi & Simulasi Rekening Bersama
1. **Customer Ajukan Pesanan** (`awaiting_merchant`) — unggah PDF & spesifikasi cetak tanpa membayar dulu.
2. **Merchant Periksa & Setujui / Tolak** — jika ditolak (`rejected`), tidak perlu refund; jika disetujui (`pending_payment`), pembayaran dibuka.
3. **Customer Pilih Metode Pembayaran & Isi Nominal** (QRIS, ATM/VA BCA/BNI/Mandiri, GoPay, DANA; input otomatis berformat `Rp. 100.000`) — dana ditahan di `escrow_transactions` (`held`), status pesanan jadi `accepted`.
4. **Cetak & Verifikasi Pickup** (`processing` → `ready_for_pickup` dengan `PH-XXXX` → `completed`) — dana Rekening Bersama otomatis dilepas (`released`): **100% harga toko** masuk saldo siap tarik Merchant dan **5% biaya admin / pajak** menjadi pendapatan Platform PrintHub.
