# Rencana Persiapan Hosting Backend di Noconfig — PrintHub

Status: **ter-deploy & terverifikasi berfungsi** (frontend Vercel ↔ backend Noconfig) — menggantikan Render di `hosting-gratis.md` (Render meminta kartu kredit; user tidak punya). Frontend tetap di Vercel Hobby. Rangkaian perbaikan selama deploy tercatat sebagai Masalah 0, 0b, D-002…D-006.

## Fakta Platform (dari noconfig.app/docs & /pricing, diverifikasi 2026-12-27)

| Hal | Free | Relevansi ke PrintHub |
|---|---|---|
| Harga | £0, *"no card needed"* | Masalah kartu kredit selesai |
| Memori **saat runtime** | **256 MB/app** | Batas keras utama — lihat strategi di bawah |
| Memori **saat install/build** | **1 GB** | `npm install` + `tsc` + `prisma generate` aman di fase ini |
| CPU | 50% | Cukup untuk demo; jangan worker berat |
| Storage | 1 GB/proyek | `node_modules` + DB + PDF demo muat; PDF dibatasi |
| Sleep | Tidur setelah 5 mnt idle, bangun ~1–12 detik | Jauh lebih baik dari Render Free (~1 mnt cold start) |
| Cara run | Baca `package.json` root: `start` → jalan; server wajib listen di `process.env.PORT`; Node 22, TypeScript jalan apa adanya | Backend sudah listen di `env.port` dari `PORT` (`backend/src/config/env.ts`) |
| Data persisten | Folder **`.data/`** bertahan melewati sleep & restart, tidak di-remix/serve | SQLite + PDF demo **tidak hilang** — lebih baik dari Render ephemeral |
| Managed Postgres | Free: 1 DB 250 MB, di luar memori app | Opsi eskalasi bila SQLite/Prisma tak muat (lihat "Kapan pindah") |
| Secrets | Tab Secrets / `.env` (nilai tak terekspos ke remix/visitor) | `JWT_SECRET` dll. di sini |
| Git | Import repo GitHub / clone / export | Backend harus jadi root proyek (lihat Masalah Root) |
| Log | Disimpan 24 jam (Free) | Debug deploy hanya punya jendela 24 jam — screenshot log penting |
| Visibilitas | Proyek Free bersifat **publik** (private = Pro) | Kode terekspos publik; `.env` values & `.data/` tidak ikut. Akun demo `password123` sudah diterima terekspos untuk tugas sekolah |

```mermaid
flowchart LR
    User[Browser] --> FE[Vercel Hobby<br/>frontend statis]
    FE -->|VITE_API_URL| BE[Noconfig Free<br/>Express backend, 256 MB]
    BE --> DB[(SQLite di .data/printhub.db)]
    BE --> PDF[(PDF di .data/storage/private)]
```

## Masalah yang Harus Diselesaikan Sebelum Deploy

### 0. `/app/package.json` tidak ditemukan (SUDAH TERJADI di deploy pertama)
Log: `Starting: sh -c npm start (256 MB limit)` lalu `ENOENT ... open '/app/package.json'`, app exit code 254. Noconfig selalu menjalankan `npm start` di **root proyek (`/app`)** — file itu tidak ada di sana, artinya yang ter-impor ke Noconfig adalah root repo monorepo (isi `backend/package.json` ada di `/app/backend/package.json`, bukan di `/app/package.json`), atau proyek dibuat kosong.
- **Perbaikan (wajib, sebelum hal lain):** isi root proyek Noconfig harus persis isi folder `backend/` — terverifikasi dari daftar file di editor/Terminal (`ls /app`): `package.json`, `dist/server.js`, `prisma/schema.prisma`, `src/` semuanya langsung di `/app`, bukan di subfolder. `frontend/` dan folder lain repo tidak boleh ikut.
- **Cara termudah:** proyek Noconfig baru → salin isi `backend/` (exclude `node_modules/`, `.env` lokal, `prisma/dev.db`, `storage/`) ke root proyek. Git import repo utuh **tidak** menyelesaikan masalah ini karena tidak ada konsep subdir di Noconfig.
- **Ditolak:** root `package.json` shim yang isinya `cd backend && npm start` — install dependency hanya terjadi di root, shim tanpa deps akan gagal di langkah berikutnya dan path `.data`/`dist` jadi rancu.
- **Selesai bila:** log boot menampilkan `npm start` tanpa ENOENT dan aplikasi menjawab `/api/health`.

### 1. Root proyek: noconfig membaca `package.json` di root proyek
Repo ini monorepo (`frontend/`, `backend/`, tanpa `package.json` root) — noconfig tidak punya konsep "root directory" seperti Render. **Spike dulu** (Milestone 1): coba Git import repo utuh dan lihat apa yang terdeteksi; bila gagal, salin isi `backend/` saja ke proyek noconfig baru (exclude `node_modules/`, `prisma/dev.db`, `storage/`, `.env` lokal). Risiko salinan: dua sumber kebenaran — mitigasi: proyek noconfig hanya menerima salinan dari `backend/` repo utama, tidak diedit dua arah.

### 2. Build di dalam start command = OOM (SUDAH TERJADI — ini akar kegagalan deploy user)
Deploy pertama gagal: start command menjalankan build (`tsc`/`prisma generate`) di dalam limit **runtime 256 MB** → out of memory → deploy gagal. Allowance 1 GB hanya berlaku untuk fase install/package, **bukan** untuk yang dijalankan start command. Karena itu aturannya sekarang keras:

> **Start command tidak boleh menjalankan `tsc`, `prisma generate`, atau build apa pun.** Start hanya: `mkdir -p .data && npx prisma migrate deploy && node dist/server.js`.

- **Keputusan (D-002):** build dilakukan **di luar noconfig** (lokal/CI): `npm run build` menghasilkan `backend/dist/` yang **di-commit ke repo** (keluarkan `backend/dist/` dari `.gitignore` — saat ini baris `dist/` di `.gitignore` root). `prisma` dipindah dari `devDependencies` ke `dependencies` agar `prisma migrate deploy` tersedia saat runtime; `@prisma/client` men-generate client lewat postinstall-nya saat fase install (allowance 1 GB).
- **Risiko tercatat:** (a) `dist/` basi bila lupa build sebelum push → mitigasi checklist + smoke test; (b) binary engine Prisma hasil generate di noconfig harus cocok platform Linux-nya — generate terjadi di server noconfig (postinstall), jadi cocok secara konstruksi; (c) `migrate deploy` saat start belum terukur memorinya — jauh lebih ringan dari `tsc`, dan diverifikasi di M1. Bila migrate ikut OOM: fallback terakhir = commit file DB SQLite yang sudah termigrasi dari lokal ke `.data/printhub.db`, start command tinggal `node dist/server.js`.
- **Ditolak:** build lewat `prestart`/`build` script di noconfig (terbukti OOM di 256 MB), commit seluruh `node_modules` (storage 1 GB), dan `tsx` saat runtime (memori ekstra).

### 3. Jalur data pindah ke `.data/`
- `DATABASE_URL=file:../.data/printhub.db` — relatif terhadap lokasi `prisma/schema.prisma`, jadi file DB di `backend/.data/printhub.db`. Folder `.data/` **wajib dibuat sebelum** `prisma migrate deploy` (SQLite tidak membuat folder induk) → start command diawali `mkdir -p .data`.
- Upload PDF: `PRIVATE_STORAGE_DIR` di `backend/src/config/upload.ts` sekarang `storage/private/` relatif kode → diarahkan ke `.data/storage/private` lewat env opsional `DATA_DIR` (default perilaku lama untuk lokal). **Asumsi:** perubahan kecil ini aman untuk test lokal yang ada.
- Manfaat: data demo (akun, order, PDF hasil presentasi) bertahan melewati sleep/restart — tidak perlu seed ulang tiap deploy seperti di Render. `seedIfEmpty()` tetap jalan dan sekarang hanya mengisi DB yang benar-benar kosong.

### 0b. `DATABASE_URL` tidak ditemukan (P1012) — env belum diisi
Setelah Masalah 0 benar, error berikutnya yang muncul: `Environment variable not found: DATABASE_URL` (P1012) saat `prisma migrate deploy`. Ini bukan bug kode — variabel memang belum ada di Secrets Noconfig, dan Prisma membaca `.env` di root proyek.
- **Perbaikan:** di tab **Secrets** Noconfig (atau file `/app/.env`), isi persis:
  ```
  DATABASE_URL=file:../.data/printhub.db
  ```
  Path relatif terhadap lokasi `prisma/schema.prisma` → file DB di `/app/.data/printhub.db`. Nilai ini wajib ada **sebelum** start command menjalankan migrate, dan folder `.data/` dibuat oleh `mkdir -p .data` di start command.
- **Sekalian isi** (sumber tiap nilai — semua dibuat sendiri di komputer user, **tidak** dari Noconfig, dan tidak boleh dibagikan/dicommit):

  | Variabel | Cara mendapat nilai | Contoh bentuk |
  |---|---|---|
  | `JWT_SECRET` | Generate acak lokal: `python -c "import secrets; print(secrets.token_hex(32))"` (atau `openssl rand -hex 32`) | 64 karakter hex |
  | `PAYMENT_WEBHOOK_SECRET` | Generate acak lokal dengan cara sama, **nilai berbeda** dari JWT_SECRET. Kelak bila payment gateway sandbox dipakai, secret ini harus sama dengan yang diberitahukan ke provider | 64 karakter hex |
  | `CORS_ORIGIN` | Salin URL frontend Vercel yang sudah live, tanpa `/` di akhir. Belum deploy frontend? sementara kosongkan/* dulu, isi setelah URL Vercel ada lalu restart backend | `https://printhub-xxx.vercel.app` |
  | `DATABASE_URL` | Tetap persis `file:../.data/printhub.db` (bukan rahasia) | — |
  | `NODE_ENV` | Ketik persis `production` | — |
  | `NODE_OPTIONS` | **Jangan diisi/hapus bila ada** — terbukti membatasi heap fase build (lihat D-005) | — |

  `PORT` dan `HOST` disediakan Noconfig — jangan diisi. `JWT_EXPIRES_IN` opsional (default kode `7d`).
- **Verifikasi:** di Terminal Noconfig, `printenv DATABASE_URL` harus mengembalikan nilainya; setelah restart app, log tidak lagi menampilkan P1012 dan migrate selesai sebelum `PrintHub API berjalan di:`.
- **Catatan:** jangan commit `.env` yang berisi nilai asli ke repo — di Noconfig nilai hanya hidup di Secrets/`.env` proyek (remix tidak ikut membawanya).

## Strategi Mengatasi Batas 256 MB (Runtime)

Perkiraan kasar Express + Prisma/SQLite: RSS umumnya jauh di bawah 256 MB untuk beban demo — yang berbahaya adalah lonjakan. Pagarnya:

1. **Heap Node TIDAK dibatasi manual** — `NODE_OPTIONS=--max-old-space-size=192` terbukti membuat `tsc` OOM saat build karena env diwarisi proses build (D-005, dicabut). Limit kontainer 256 MB sudah menjadi pagar runtime; fase build memakai allowance 1 GB.
2. **Satu proses saja** — tidak ada cluster/worker; Prisma `connection_limit=1` untuk SQLite bila perlu (tambah di `DATABASE_URL` hanya bila spike menunjukkan masalah).
3. **PDF tetap `diskStorage`** (sudah benar di `config/upload.ts`) — file 20 MB tidak pernah masuk RAM. Pertahankan batas 20 MB, atau turunkan ke 10 MB untuk demo bila storage 1 GB terasa sempit. **Dilarang** mengganti ke `memoryStorage`.
4. **Tidak ada build saat runtime** (lihat Masalah 2 — terbukti OOM, bukan sekadar risiko) dan tidak ada dependency baru yang berat (hindari `sharp`, puppeteer, dsb.). Satu-satunya proses berat yang tersisa di start command adalah `prisma migrate deploy` (sekali per boot, bukan per request).
5. **Health endpoint murah**: `/api/health` yang ada tidak menyentuh DB berat — dipakai untuk "bangunkan" app sebelum presentasi (app tidur setelah 5 menit idle, bangun 1–12 detik).
6. **Pantau dari log**: bila app mati karena memori, log noconfig mencatat pemakaian terakhirnya — catat angkanya di `decisions.md` sebelum mencoba mitigasi lain.

## Setting Deploy

### Backend — Noconfig (proyek baru dari spike Milestone 1)
- Isi proyek: `backend/` sebagai root (lihat Masalah 1–2).
- `start` script (kontrak, bukan implementasi): `mkdir -p .data && npx prisma migrate deploy && node dist/server.js` — **tanpa** `tsc`/`prisma generate` dalam bentuk apa pun (D-002; penyebab OOM yang sudah terbukti).
- Secrets (tab Secrets): `JWT_SECRET` (acak ≥32 karakter), `PAYMENT_WEBHOOK_SECRET` (sandbox), `CORS_ORIGIN` (= domain Vercel), `DATABASE_URL=file:../.data/printhub.db`, `NODE_OPTIONS=--max-old-space-size=192`, `NODE_ENV=production`. `PORT` disediakan noconfig.
- URL backend: `https://<proyek>.noconfig.online`.

### Frontend — Vercel (tidak berubah dari hosting-gratis.md)
- `VITE_API_URL` = URL noconfig backend **diakhiri `/api`** (untuk PrintHub: `https://print-hub.noconfig.online/api`) — semua path di `apiRequest(...)` tidak membawa awalan `/api`, jadi tanpa akhiran itu request jatuh ke catch-all 404 backend.
- Setelah URL Vercel final: isi `CORS_ORIGIN` di Secrets noconfig, redeploy/restart backend.

### Urutan
1. Milestone 1 (spike): proyek noconfig kosong dari salinan `backend/`, pastikan terdeteksi sebagai Node app dan `/api/health` menjawab. Catat: apakah build jalan, dan berapa RSS idle.
2. Terapkan Masalah 2 & 3 sesuai hasil spike, deploy, smoke test login `budi@student.ac.id` / `password123`.
3. Set `VITE_API_URL` di Vercel ke URL noconfig, redeploy frontend.
   - **Catatan:** membuka URL root backend (`https://<proyek>.noconfig.online/`) akan menampilkan `{"status":"error","message":"Endpoint tidak ditemukan."}` — itu **respons normal** catch-all 404 di `backend/src/app.ts`, bukan error deploy, dan justru membuktikan server hidup. Backend ini API-only (tidak menyajikan halaman). Verifikasi yang benar: buka `https://<proyek>.noconfig.online/api/health` → harus `{"status":"success", …}`.
4. Set `CORS_ORIGIN`, restart backend, smoke test alur lengkap dari Vercel.

## Risiko yang Diterima (sadar) & Risiko Sisa

- **Diterima:** app sleep setelah 5 menit idle (wake 1–12 dtk); proyek Free publik; log hanya 24 jam; badge noconfig di domain `.noconfig.online` (API JSON — tidak mengganggu demo; custom domain gratis 1/app bisa dipakai bila ganggu).
- **Risiko sisa:** (a) deteksi root/build noconfig belum terverifikasi — ini alasan Milestone 1 berupa spike, bukan langsung migrasi penuh; (b) RSS Prisma+Express di 256 MB belum terukur — bila spike >~200 MB, turunkan heap limit dan/atau pindah ke Managed Postgres Free (0 MB memori app, tapi perlu migrasi provider Prisma SQLite→Postgres — pekerjaan M/L, hanya bila terbukti perlu); (c) storage 1 GB bisa habis oleh `node_modules` + PDF demo bila dibiarkan — batas ukuran PDF & bersih-bersih berkala cukup untuk ujian.

## Kapan Rencana Ini Berubah
- RSS runtime terbukti >200 MB di spike → eskalasi Managed Postgres (Free, 250 MB) sesuai langkah (b) di atas, catat di `decisions.md`.
- Proyek berkembang jadi layanan sungguhan → keluar dari Free tier (256 MB, publik, sleep) sama sekali; bukan scope tugas ujian.

## Milestone (untuk Build agent — setelah spike membuktikan Masalah 1–2)

### M1 — Spike deteksi & start command tanpa build (S)
- **Tugas:** buat proyek noconfig dari salinan `backend/` **yang sudah berisi `dist/` ter-commit dan `prisma` di dependencies**; pertama verifikasi Masalah 0 (`ls /app` — `package.json` di root, bukan di `backend/`); start command persis kontrak di Masalah 2 (tanpa `tsc`/`prisma generate`); catat di log: mode deteksi, RSS idle & saat `/api/health`, dan apakah `migrate deploy` muat di 256 MB.
- **Selesai bila:** URL noconfig menjawab `/api/health` **tanpa OOM**; temuan dicatat di `decisions.md`. **Dependensi:** tidak ada. **Risiko:** deteksi root gagal → fallback salinan subfolder; migrate ikut OOM → fallback DB termigrasi ter-commit (Masalah 2).

### M2 — Persistensi `.data/` (S)
- **Tugas:** `DATA_DIR` env (default lama), `DATABASE_URL` ke `.data/`, start command dengan `mkdir -p .data` + `migrate deploy`.
- **Selesai bila:** restart/sleep app → akun demo & 1 PDF upload tetap ada; `npm test` backend tetap hijau. **Dependensi:** M1.

### M3 — Deploy penuh + frontend (S)
- **Tugas:** Secrets lengkap, `NODE_OPTIONS`, `VITE_API_URL` di Vercel, `CORS_ORIGIN`.
- **Selesai bila:** alur register → order → escrow → pickup → review jalan dari URL Vercel melawan backend noconfig. **Dependensi:** M2.
