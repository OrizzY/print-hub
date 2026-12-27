# Rencana Hosting Gratis — PrintHub (Proyek Tugas Ujian)

Status: **direvisi** — scope disederhanakan untuk tugas ujian sekolah. Versi sebelumnya (migrasi Postgres + R2) dibatalkan; alasannya: tidak perlu.

## Kenapa bukan migrasi Postgres?

Migrasi SQLite → PostgreSQL hanya diperlukan bila data **harus bertahan persisten** di hosting gratis yang filesystem-nya ephemeral. Untuk proyek tugas ujian:

- Backend yang di-spin-down Render memang kehilangan file SQLite/PDF lokal saat redeploy — tapi data demo bisa dibuat ulang dalam hitungan detik lewat seed, dan tidak ada data pengguna asli yang hilang.
- Nilai yang dinilai adalah demo alur aplikasi (register → order → escrow → pickup → review), bukan ketahanan data production.
- Migrasi Postgres menambah pekerjaan besar (provider Prisma baru, migration ulang, database test baru, storage S3 baru) tanpa manfaat untuk ujian.

## Rencana Paling Ringan

```mermaid
flowchart LR
    User[Browser] --> FE[Vercel Hobby<br/>frontend statis]
    FE -->|VITE_API_URL| BE[Render Free Web Service<br/>Express + SQLite lokal]
```

| Komponen | Layanan | Catatan |
|---|---|---|
| Frontend | Vercel Hobby ($0) | SPA rewrite ke `index.html`; set `VITE_API_URL` ke URL backend Render. Frontend sudah mendukung ini (`frontend/src/api/client.ts`). |
| Backend | Render Free Web Service | Root `backend/`; build `npm install && prisma generate && npm run build`; start `prisma db push` (atau `migrate deploy`) + seed bila DB kosong + `node dist/server.js`. Tepatnya: karena SQLite di disk ephemeral, DB dibuat segar tiap deploy lalu di-seed. |
| Database & PDF | SQLite + folder `storage/private/` lokal (tidak berubah) | Hilang tiap redeploy/spin-down — diterima untuk demo. Upload PDF saat presentasi tetap berfungsi selama server hidup; file hilang hanya bila server restart/redeploy. |

Perubahan kode yang benar-benar dibutuhkan hanya:

1. **Seed otomatis saat backend start bila database kosong** — sudah dibuat: `seedIfEmpty()` di `backend/src/utils/seedDemo.ts`, dipanggil di `backend/src/server.ts` sebelum `app.listen`.
   - **Peringatan deploy:** `seedIfEmpty()` hanya mengecek `prisma.user.count()`. Bila tabel belum ada (DB SQLite segar di filesystem ephemeral), ia melempar error dan hanya di-log — API tetap start tapi database kosong/rusak. Karena itu start command **wajib** membuat tabel lebih dulu: `npx prisma migrate deploy && node dist/server.js` (folder `prisma/migrations/` sudah ada di repo), atau `npx prisma db push && node dist/server.js`.
2. **Env production di Render**: `DATABASE_URL=file:./dev.db` (sudah default), `JWT_SECRET` dan `PAYMENT_WEBHOOK_SECRET` diisi nilai apa pun yang konsisten, `CORS_ORIGIN` = domain Vercel.
3. **`VITE_API_URL`** di Vercel = URL backend Render.

Itu saja. Tidak ada perubahan Prisma, tidak ada storage eksternal.

## Konsekuensi yang Diterima (sadar, bukan terlewat)

- Cold start ~1 menit setelah 15 menit idle di Render Free. Mitigasi: buka `/api/health` backend beberapa saat sebelum presentasi.
- Data hasil demo (order, upload PDF) hilang bila server redeploy/restart. Untuk ujian tidak masalah; seed ulang mengembalikan data awal.
- Akun demo `password123` terekspos — diterima untuk tugas sekolah, jangan dipakai untuk layanan publik sungguhan.

## Setting Deploy Persisnya

### Backend — Render (New → Web Service, hubungkan repo GitHub)

- Root Directory: `backend`
- Build Command: `npm install && npx prisma generate && npm run build`
- Start Command: `npx prisma migrate deploy && node dist/server.js`
- Env: `JWT_SECRET` (acak, ≥32 karakter), `PAYMENT_WEBHOOK_SECRET` (nilai sandbox), `CORS_ORIGIN` (domain Vercel, diisi setelah frontend jadi), `NODE_ENV=production`. `PORT` dan `DATABASE_URL=file:./dev.db` sudah ditangani kode/default.
- Log yang benar setelah deploy: "Mulai seeding data demo PrintHub..." lalu "PrintHub API berjalan di:". Bila muncul "Auto-seed dilewati", start command belum menjalankan `migrate deploy`.

### Frontend — Vercel (New Project, hubungkan repo yang sama)

- Root Directory: `frontend`
- Build Command & Output: default Vite (`npm run build` → `dist`)
- Env: `VITE_API_URL=https://<backend>.onrender.com` (tanpa `/api` di akhir)
- SPA routing: tambahkan `frontend/vercel.json` berisi rewrite semua path ke `/index.html` (React Router butuh ini agar refresh di `/login` dll. tidak 404) — **Asumsi:** tugas implementasi kecil untuk Build agent, atau atur rewrites di dashboard Vercel.

### Urutan

1. Push repo ke GitHub (pastikan `backend/prisma/dev.db` dan `storage/private/` tidak ikut ter-commit).
2. Deploy backend di Render → salin URL-nya.
3. Deploy frontend di Vercel dengan `VITE_API_URL` = URL Render.
4. Kembali ke Render, isi `CORS_ORIGIN` = domain Vercel, redeploy backend.
5. Smoke test: buka URL Vercel, login `budi@student.ac.id` / `password123`.

## Kapan Postgres/R2 Baru Perlu?

Hanya bila proyek ini dikembangkan menjadi layanan sungguhan dengan pengguna asli yang datanya tidak boleh hilang. Versi rencana itu ada di git history dokumen ini (revisi sebelumnya) dan bisa dihidupkan kembali nanti — bukan sekarang.
