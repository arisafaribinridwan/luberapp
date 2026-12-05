# Task 15 — Improvement Auth dan Role Guard

**Status:** Siap diimplementasikan

## Baseline yang dipertahankan

Login email/password, logout, launchpad role-aware, signup publik yang ditolak, dan panel manajemen akun admin sudah tersedia. Jangan membangun ulang atau mengubah kontrak yang sudah berjalan kecuali diperlukan langsung oleh empat improvement di bawah.

## Scope implementasi

### 1. Nonaktifkan jalur 2FA

- 2FA tidak digunakan oleh produk.
- Nonaktifkan integrasi/plugin, client flow, route, dan UI 2FA yang masih aktif.
- Jangan menambahkan trust device, backup code, challenge, endpoint, dependency, atau migration baru.
- Jangan menghapus data/migration lama secara destruktif tanpa kebutuhan migrasi yang jelas; fokus utama adalah memastikan jalur 2FA tidak dapat digunakan.

### 2. Tambahkan audit log reset password

- Setiap reset password oleh admin harus menghasilkan audit event.
- Event harus menyimpan actor admin, target user, waktu, dan ringkasan operasi.
- Password, token, dan data sensitif tidak boleh masuk response, log server, metadata audit, atau source code.
- Kegagalan reset tidak boleh dicatat sebagai operasi berhasil.

### 3. Tegakkan status akun `INACTIVE`

- User dengan status `INACTIVE` tidak boleh login.
- User yang sudah memiliki session harus ditolak saat statusnya menjadi `INACTIVE`.
- Endpoint aplikasi harus menolak user nonaktif dengan status HTTP yang sesuai.
- Perubahan status harus tetap menggunakan role guard admin dan menghasilkan audit log yang sudah tersedia.
- Status `ACTIVE` harus memulihkan akses sesuai role yang tersimpan.

### 4. Tambahkan UI forbidden/403 dan konsistensi guard halaman

- Sediakan halaman atau state UI khusus untuk akses ditolak (`403`).
- Route server tetap menjadi sumber enforcement; menyembunyikan menu di client saja tidak cukup.
- Akses guest ke halaman terproteksi diarahkan ke welcome `/` dan API mengembalikan `401`.
- Akses user dengan role tidak sesuai diarahkan/ditampilkan sebagai `403`.
- Pesan harus menjelaskan bahwa user tidak memiliki izin dan menyediakan tautan kembali ke launchpad `/`.

## Di luar scope

- Membangun ulang login, logout, launchpad, signup restriction, atau panel akun yang sudah berjalan.
- Perubahan dashboard, transaksi, laporan, PWA, atau domain keuangan.
- Penambahan 2FA/MFA atau trust device.
- Penghapusan permanen data 2FA lama tanpa rencana migrasi yang diperlukan.
- Penghapusan akun user permanen.

## Acceptance criteria

- [x] Tidak ada jalur UI/client/server yang memungkinkan pengguna mengaktifkan atau menjalankan 2FA.
- [x] Reset password admin menghasilkan audit log sukses dengan actor dan target yang benar.
- [x] Reset password gagal tidak menghasilkan event sukses dan tidak membocorkan password.
- [x] Akun `INACTIVE` ditolak saat login, saat mengambil session, dan saat mengakses endpoint aplikasi.
- [x] Akun `ACTIVE` dapat mengakses aplikasi sesuai role setelah login.
- [x] Guest mendapat redirect ke welcome `/` untuk halaman terproteksi dan `401` dari API.
- [x] User dengan role tidak sesuai mendapat `403` dan UI forbidden yang jelas.
- [x] UI forbidden memiliki tautan kembali ke launchpad `/`.
- [x] Login, logout, launchpad, signup restriction, dan panel akun yang sudah ada tetap berfungsi.

## Verifikasi

- Uji bahwa seluruh jalur 2FA tidak dapat digunakan.
- Uji reset password berhasil/gagal dan pemeriksaan audit log.
- Uji login, refresh/session aktif, dan request API untuk akun `ACTIVE` serta `INACTIVE`.
- Uji guest, role salah, halaman forbidden, dan tautan kembali ke launchpad.
- Uji regresi login, logout, launchpad, signup publik, dan panel akun admin.
- Jalankan `pnpm lint`, `pnpm typecheck`, dan test yang relevan.

## File yang mungkin disentuh

Hanya file yang diperlukan setelah audit, terutama konfigurasi/komponen auth, session guard, endpoint reset password, audit hook/service, dan halaman forbidden. Jangan melakukan refactor drive-by pada domain lain.
