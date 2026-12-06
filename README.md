# Luber

Aplikasi pencatatan keuangan komunitas berbasis Nuxt 4. Fondasi autentikasi dan role sudah tersedia; fitur keuangan serta launchpad lengkap masih menunggu task berikutnya.

## Menjalankan proyek

Gunakan Node.js 20 atau lebih baru dan pnpm versi yang tertera di `package.json`. Salin `.env.example` menjadi `.env`, lalu ganti `NUXT_BETTER_AUTH_SECRET` dengan secret acak minimal 32 karakter.

```bash
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Server development tersedia di `http://localhost:3000`. Login memakai email/password; pendaftaran mandiri dinonaktifkan. Buat akun admin awal dengan `pnpm exec auth create-admin --config auth.ts`, lalu buat pengguna di `/admin/users` (role awal `member`). Admin menetapkan atau mereset password setelah pengguna menghubungi admin. Produk tidak menggunakan 2FA atau trust device.

Jika schema auth berubah, jalankan `pnpm exec auth generate --config auth.ts --output server/database/schema/auth.ts -y`, lalu `pnpm db:generate` dan `pnpm db:migrate`. Migration yang sudah diterapkan harus dipertahankan sebagai riwayat.

Untuk database Turso, set `DATABASE_URL` ke URL `libsql://...` dan `DATABASE_AUTH_TOKEN` ke token database, lalu jalankan migration dan seed dari environment yang memiliki akses ke database:

```bash
DATABASE_URL=libsql://nama-db.turso.io DATABASE_AUTH_TOKEN=... pnpm db:migrate
DATABASE_URL=libsql://nama-db.turso.io DATABASE_AUTH_TOKEN=... pnpm db:seed
```

`pnpm db:seed` aman dijalankan berulang kali. Rekening awal diidentifikasi oleh nama unik dan baris yang sudah ada tidak ditimpa.

### Redis transaksi

`NUXT_REDIS_URL` digunakan untuk rate limit dan cache idempotensi cepat. Reservasi idempotensi yang menjadi sumber kebenaran tetap disimpan atomik di SQLite/Turso, sehingga transaksi tetap dapat diproses saat Redis sedang mati atau belum tersedia. Pada deployment production, tetap sediakan Redis yang persisten agar rate limit dan respons duplikat lintas instance konsisten.

Admin dapat membaca audit log melalui `GET /api/admin/audit-logs`. Endpoint ini hanya menerima session dengan role `admin`, mendukung filter `from`, `to`, `eventType`, `actorId`, `page`, dan `limit`, serta tidak menyediakan operasi edit atau hapus.

## Verifikasi

```bash
pnpm build
pnpm lint
pnpm typecheck
```

Untuk menjalankan hasil build dalam mode production, sediakan `NUXT_BETTER_AUTH_SECRET` minimal 32 karakter, `NUXT_PUBLIC_SITE_URL`, dan database yang sudah dimigrasi sebelum `pnpm preview`. Simpan secret di environment lokal atau platform deployment, bukan di repository.

### Google Apps Script attachment storage

Lampiran disimpan melalui Google Apps Script Web App. Konfigurasikan `NUXT_GOOGLE_DRIVE_WEB_APP_URL`, `NUXT_GOOGLE_DRIVE_FOLDER_ID`, dan `NUXT_GOOGLE_DRIVE_WEB_APP_TOKEN`. Folder ID dan token juga disimpan sebagai Script Properties `DRIVE_FOLDER_ID` dan `WEB_APP_TOKEN`; Apps Script tidak mempercayai folder ID dari request.

Alur transaksi harus memakai `persistWithAttachment`: file diunggah terlebih dahulu, transaksi disimpan setelah upload berhasil, lalu file dibersihkan bila penyimpanan transaksi gagal. Jangan memanggil `uploadAttachment` lalu menyimpan transaksi secara terpisah tanpa cleanup karena dapat meninggalkan file yatim.

File `.env` lokal harus tetap di luar Git dan memiliki permission terbatas (`chmod 600 .env`).

## Rencana implementasi

- [Task plan](.doc/task-plan.md)
- [Audit baseline Task 1](.doc/task-1-baseline.md)
- [Spesifikasi produk](.doc/prd.md)

Kode aplikasi berada di `app/`, kode backend di `server/`, dan tipe/constants yang digunakan kedua sisi akan berada di `shared/`.
