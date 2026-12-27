# Log Keputusan — PrintHub

## D-001: Backend hosting di Noconfig Free, bukan Render
- **Keputusan:** Backend Express pindah dari Render Free ke Noconfig Free (£0, tanpa kartu kredit); frontend tetap Vercel Hobby. Rincian: `hosting-noconfig.md` (menggantikan rencana Render di `hosting-gratis.md`).
- **Alternatif ditolak:** Render (meminta kartu kredit — user tidak punya); migrasi Managed Postgres sekarang (pekerjaan besar tanpa bukti kebutuhan; SQLite di `.data/` justru persisten di Noconfig).
- **Alasan:** Noconfig Free memberi 256 MB runtime / 1 GB install, sleep 5 menit dengan wake 1–12 detik, dan data persisten di `.data/` — cukup untuk demo ujian.
- **Konsekuensi:** proyek Free publik; log 24 jam; batas memori runtime harus dijaga (build di fase install, PDF disk-streaming) — diverifikasi lewat spike M1 di `hosting-noconfig.md`.

## D-002: Dilarang build di start command — `dist/` di-commit, build di luar Noconfig
- **Keputusan:** Start command hanya `mkdir -p .data && npx prisma migrate deploy && node dist/server.js`. Hasil `npm run build` (`backend/dist/`) di-commit ke repo (dikeluarkan dari `.gitignore`); `prisma` dipindah ke `dependencies`; client Prisma di-generate lewat postinstall saat fase install (allowance 1 GB).
- **Alternatif ditolak:** `tsc`/`prisma generate` di start command atau `prestart` — **terbukti menyebabkan OOM** pada deploy pertama user (limit runtime 256 MB); commit `node_modules` (storage 1 GB); `tsx` runtime (memori berlebih).
- **Alasan:** allowance 1 GB hanya untuk install/build package, tidak untuk start command.
- **Konsekuensi:** risiko `dist/` basi bila lupa build sebelum push (mitigasi: checklist + smoke test). Fallback bila `migrate deploy` ikut OOM: commit DB SQLite termigrasi (`backend/.data/printhub.db`), start tinggal `node dist/server.js`.

## D-003: Root proyek Noconfig = isi folder `backend/`, bukan repo monorepo
- **Keputusan:** Proyek Noconfig diisi salinan isi `backend/` persis di root `/app` (`package.json`, `dist/`, `prisma/`, `src/`), karena Noconfig menjalankan `npm start` di root proyek tanpa konsep subdir.
- **Alternatif ditolak:** Git import repo utuh (terbukti gagal: `ENOENT /app/package.json`, exit 254) dan root `package.json` shim `cd backend` (install deps hanya di root; path `dist`/`.data` rancu).
- **Konsekuensi:** salinan `backend/` di Noconfig adalah turunan dari repo utama — jangan edit dua arah; perbarui salinan dari `backend/` repo. Diperbarui per **Masalah 0** di `hosting-noconfig.md`.

## D-004: `DATABASE_URL` wajib di Secrets sebelum migrate pertama
- **Keputusan:** `DATABASE_URL=file:../.data/printhub.db` diisi di tab Secrets/`.env` Noconfig sebagai bagian dari checklist deploy (bersama `JWT_SECRET` dll.), karena error P1012 membuktikan Prisma menolak jalan tanpanya.
- **Konsekuensi:** urutan deploy tidak berubah — Secrets diisi dulu, baru restart app. Rincian: **Masalah 0b** di `hosting-noconfig.md`.

## D-005: `NODE_OPTIONS=--max-old-space-size=192` DICABUT — penyebab OOM saat build
- **Keputusan:** Hapus `NODE_OPTIONS` dari Secrets Noconfig. Bukti log deploy: `Building (npm run build)… heap limit …191.8 MB → FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory` — angka ~192 MB persis sama dengan nilai `NODE_OPTIONS` yang disarankan sebelumnya. Environment variable itu diwarisi proses build, jadi `tsc` kehabisan heap di fase yang seharusnya punya allowance 1 GB.
- **Alternatif ditolak:** menaikkan angka (mis. 512/768) — tetap mengotak-atik heap global; perlindungan runtime tidak perlu karena limit kontainer 256 MB sudah membunuh proses yang lewat batas.
- **Konsekuensi:** FATAL ERROR ini **bukan bug kode aplikasi** dan bukan bukti `tsc` tidak muat di Noconfig — setelah variabel dihapus, build boleh memakai allowance 1 GB fase build. Catatan: D-002 (build di luar Noconfig, `dist/` ter-commit) tetap berlaku sebagai jalur utama; bila build di Noconfig tetap dijalankan, ia harus tanpa `NODE_OPTIONS`.

## D-006: `VITE_API_URL` wajib diakhiri `/api` (koreksi atas instruksi sebelumnya)
- **Keputusan:** Nilai `VITE_API_URL` di Vercel adalah `https://print-hub.noconfig.online/api`. Instruksi lama "tanpa `/api` di akhir" **dicabut — itu keliru**.
- **Alasan:** Bukti dari bundle produksi (`const $0 = "https://print-hub.noconfig.online"`, `fetch(`${$0}${s}`)`) dan source: semua pemanggilan memakai path tanpa awalan (`apiRequest('/merchant/products')`, `'/orders'`, …), sedangkan fallback lokal di `frontend/src/api/client.ts` adalah `'/api'` dan proxy dev di `vite.config.ts` meneruskan `/api` ke backend. Backend memasang semua router di bawah `/api` (`backend/src/app.ts`), jadi base URL harus menyertakan `/api`.
- **Konsekuensi:** Tanpa akhiran `/api`, halaman merchant (dan semua halaman berdasar `apiRequest`) menerima catch-all 404 backend. Setelah memperbaiki env, **Redeploy Vercel tanpa build cache** wajib agar bundle baru menanam nilai ini.

## D-003: Hasil spike M1 lokal (2026-12-28) — muat 256 MB, deploy Noconfig menunggu sesi user
- **Diukur lokal** (bukan di Noconfig — belum ada akses akun/sesi dari agent): `npm run build` sukses, `npm test` 21/21 hijau; start kontrak `mkdir -p .data && npx prisma migrate deploy && node dist/server.js` jalan; `/api/health` menjawab sukses.
- **RSS terukur:** server idle & setelah 5× `/api/health` = **94 MB**; `prisma migrate deploy` peak (termasuk wrapper `npx`) = **179 MB** — di bawah limit runtime 256 MB, tanpa OOM. `NODE_OPTIONS=--max-old-space-size=192` dipakai saat pengukuran server.
- **Belum terverifikasi di platform:** deteksi root oleh Noconfig & RSS aktual di server Noconfig (log 24 jam — screenshot saat deploy). Sisa langkah: buat proyek dari salinan `backend/` di `noconfig.app`, set Secrets, tempel start command kontrak, catat RSS dari log ke D-003 bila berbeda dari angka lokal.
- **Perubahan kode M1:** `backend/dist/` dikeluarkan dari `.gitignore` & di-commit; `prisma` pindah `devDependencies`→`dependencies`; `start` tanpa build.
