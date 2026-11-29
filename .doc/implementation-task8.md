# Task 8 — Status Implementasi & Pekerjaan Tersisa

## Hasil pencocokan dengan aplikasi

Menu **Pengguna** di Launchpad hanya tampil untuk `admin` dan mengarah ke `/admin/users`. Halaman tersebut sudah menyediakan pencarian nama/ID, filter status, pagination, tambah/edit pengguna, ubah role, reset password, serta aktif/nonaktif anggota.

Backend yang sudah tersedia:

- `GET /api/admin/members` (admin-only, search/filter/pagination).
- `POST /api/admin/members` dan `PATCH /api/admin/members/:id`.
- `GET /api/members/lookup` untuk `pengurus`/`admin`, hanya anggota aktif dan field ringan.
- `GET /api/members/me` untuk profil anggota terhubung.
- Repository, service, DTO, validasi, dan audit event dasar sudah tersedia.

## Saran penyelarasan dokumentasi dan aplikasi

- Gunakan istilah **Pengguna** untuk menu admin karena halaman mengelola akun, role, password, dan data anggota sekaligus. Istilah **Anggota** dipakai untuk lookup dan profil/mutasi.
- Pertahankan pengurus tanpa akses menu CRUD; lookup tetap tersedia hanya pada alur yang membutuhkannya.
- Jangan menjadikan `phone`, email, role, atau image sebagai field lookup publik. Data tersebut hanya untuk tampilan admin.
- Pertahankan perubahan status melalui `PATCH` (tidak perlu endpoint activate/deactivate terpisah) agar sesuai implementasi saat ini.
- Hubungkan identitas `userId` dan `memberId` secara eksplisit pada alur profil; member tidak boleh melihat anggota lain.

## Pekerjaan yang belum selesai

### 1. Halaman data anggota dan mutasi

- [x] Ganti placeholder pada `app/pages/members/index.vue` dengan lookup anggota aktif menggunakan `/api/members/lookup`.
- [x] Tampilkan profil ringkas anggota yang dipilih; ringkasan mutasi menunggu read API Task 16.
- [x] Untuk `member`, tampilkan otomatis data sendiri dari `/api/members/me`; sembunyikan pencarian anggota lain.
- [ ] Tambahkan endpoint/service read-only untuk ringkasan mutasi (simpanan bersih dan sisa piutang) sesuai kontrak Task 16/financial read API.

### 2. Integrasi lookup ke fitur

- [ ] Hubungkan komponen autocomplete ke form transaksi dan dashboard mutasi.
- [x] Simpan pilihan anggota sebagai objek ID/nama; integrasi payload transaksi menunggu Task 17.
- [ ] Tolak anggota `INACTIVE` pada transaksi baru dan tampilkan state yang jelas bila data lama merujuk anggota nonaktif.

### 3. Penyempurnaan kontrak dan keamanan

- [ ] Tambahkan test matrix akses: guest `401`, member hanya diri sendiri, pengurus lookup aktif, admin CRUD.
- [ ] Verifikasi response lookup tidak memuat `phone`, email, role, image, atau field internal.
- [ ] Verifikasi audit event untuk create, update, perubahan status, dan penolakan akses.
- [ ] Selaraskan `shared/types/member.ts` bila DTO read-only dipisah dari DTO admin agar kontrak lebih jelas.

### 4. Verifikasi akhir

- [ ] Uji pencarian minimal 2 karakter, hasil kosong, pagination, anggota nonaktif, dan ID duplikat.
- [x] Jalankan lint dan typecheck setelah halaman anggota selesai; build penuh menunggu integrasi transaksi.
