# Task 16 — Dashboard dan Lookup Anggota UI

**Status:** Siap diimplementasikan setelah validasi aktual

## Tujuan

Menyelesaikan dashboard terautentikasi dan lookup anggota berdasarkan API serta service yang sudah tersedia.

## Scope yang disepakati

### 1. Dashboard

- Tampilkan hanya dua summary utama:
  - Kas Utama
  - Total Piutang
- Summary mengambil nilai aktual dari `GET /api/public/summary`.
- Status pemulihan tidak perlu ditampilkan di dashboard.
- Tampilkan lima transaksi terakhir dari API feed transaksi.
- Setiap item transaksi menampilkan:
  - tanggal,
  - tipe transaksi,
  - nominal,
  - anggota terkait jika tersedia.
- Sediakan tombol **Lihat semua transaksi** yang mengarah ke halaman `/transactions`.
- Sediakan state loading, empty, dan error yang sesuai.
- Jika summary tidak memiliki data, kartu tetap menampilkan nilai `Rp 0`.

### 2. Preview bukti transaksi

- Preview bukti hanya boleh dilihat oleh role `admin` dan `pengurus`.
- Preview bukti hanya tersedia di halaman list transaksi.
- Dashboard tidak menampilkan link atau kontrol untuk melihat bukti transaksi.
- Penegakan akses preview tetap dilakukan di server, bukan hanya dengan menyembunyikan kontrol di client.

### 3. Lookup anggota

- `member` hanya melihat profilnya sendiri beserta:
  - simpanan bersih,
  - sisa piutang,
  - feed mutasi anggota.
- `pengurus` dan `admin` dapat mencari anggota aktif dan nonaktif berdasarkan nama atau ID.
- Saat anggota dipilih, tampilkan data anggota, simpanan bersih, sisa piutang, dan feed mutasi anggota.
- Feed mutasi anggota mendukung pagination.
- Detail anggota menggunakan endpoint `GET /api/public/members/[id]`.
- Perubahan endpoint/service/repository/shared types diperbolehkan jika diperlukan agar kontrak API mendukung scope ini.

## Di luar scope

- Menampilkan status pemulihan pada dashboard.
- Menampilkan preview atau link bukti transaksi dari dashboard.
- Menampilkan lebih dari lima transaksi pada ringkasan dashboard.
- Mengubah alur input transaksi, pemulihan, transfer, atau pengaturan rekening.
- Menambahkan pencarian anggota untuk role `member`.

## Aturan tampilan

- Gunakan format Rupiah tanpa pecahan desimal.
- Gunakan format tanggal yang konsisten dengan design guideline.
- Gunakan warna status/transaksi sesuai `.doc/design_guideline.md`.
- Pertahankan layout responsive untuk mobile dan desktop.
- Pertahankan link kembali ke launchpad.

## Acceptance criteria

- [ ] Dashboard menampilkan Kas Utama dan Total Piutang dari API.
- [ ] Dashboard menampilkan lima transaksi terakhir.
- [ ] Tombol Lihat semua transaksi mengarah ke `/transactions`.
- [ ] Item transaksi menampilkan tanggal, tipe, nominal, dan anggota.
- [ ] Dashboard memiliki state loading, empty, dan error.
- [ ] Summary kosong menampilkan `Rp 0`.
- [ ] Preview bukti tidak tersedia di dashboard.
- [ ] Preview bukti hanya dapat diakses admin/pengurus pada halaman list transaksi.
- [ ] Member hanya dapat melihat profil, saldo, dan mutasinya sendiri.
- [ ] Pengurus/admin dapat mencari anggota aktif dan nonaktif berdasarkan nama/ID.
- [ ] Detail anggota menampilkan simpanan bersih, sisa piutang, dan feed mutasi.
- [ ] Feed mutasi mendukung pagination.
- [ ] Akses role tetap ditegakkan oleh server.

## Verifikasi

- Uji dashboard dengan data normal, data kosong, dan error API.
- Uji lima transaksi terakhir dan navigasi ke `/transactions`.
- Uji role `member`, `pengurus`, dan `admin` pada lookup anggota.
- Uji anggota aktif dan nonaktif.
- Uji saldo, piutang, dan feed mutasi dengan pagination.
- Uji akses preview bukti dari dashboard dan halaman transaksi untuk setiap role.
- Uji mobile, desktop, dan slow network.
- Jalankan `pnpm lint`, `pnpm typecheck`, dan test yang relevan.

## Catatan aktual sebelum implementasi

- Dashboard dan kartu pemulihan sudah ada, tetapi dashboard belum menampilkan Kas Utama, Total Piutang, atau feed transaksi.
- API feed transaksi sudah mendukung pagination dan menyediakan `attachmentUrl`, tetapi belum dipakai oleh UI dashboard.
- Lookup anggota dasar sudah ada, tetapi saldo bersih dan sisa piutang masih berupa placeholder.
- Repository sudah memiliki perhitungan saldo anggota melalui `getMemberBalances` dan feed melalui `readMemberMutation`.
- Kontrak `GET /api/public/members/[id]` perlu dipastikan mendukung data detail anggota dan mutasi sesuai scope di atas.
