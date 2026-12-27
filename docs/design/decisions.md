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

## D-003: Hasil spike M1 lokal (2026-12-28) — muat 256 MB, deploy Noconfig menunggu sesi user
- **Diukur lokal** (bukan di Noconfig — belum ada akses akun/sesi dari agent): `npm run build` sukses, `npm test` 21/21 hijau; start kontrak `mkdir -p .data && npx prisma migrate deploy && node dist/server.js` jalan; `/api/health` menjawab sukses.
- **RSS terukur:** server idle & setelah 5× `/api/health` = **94 MB**; `prisma migrate deploy` peak (termasuk wrapper `npx`) = **179 MB** — di bawah limit runtime 256 MB, tanpa OOM. `NODE_OPTIONS=--max-old-space-size=192` dipakai saat pengukuran server.
- **Belum terverifikasi di platform:** deteksi root oleh Noconfig & RSS aktual di server Noconfig (log 24 jam — screenshot saat deploy). Sisa langkah: buat proyek dari salinan `backend/` di `noconfig.app`, set Secrets, tempel start command kontrak, catat RSS dari log ke D-003 bila berbeda dari angka lokal.
- **Perubahan kode M1:** `backend/dist/` dikeluarkan dari `.gitignore` & di-commit; `prisma` pindah `devDependencies`→`dependencies`; `start` tanpa build.
