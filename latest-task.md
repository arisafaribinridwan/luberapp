# Task 17 — Implementasi Form Transaksi, Pemulihan, dan Transfer

Dokumen ini adalah **sumber kebenaran implementasi** untuk Task 17. Kode yang dibuat harus mengikuti keputusan dan kriteria di bawah ini.

## Tujuan

Menyediakan form untuk pengurus/admin untuk membuat pemasukan, pengeluaran, pemulihan defisit, dan transfer antar rekening, termasuk pemilihan anggota, rekening aktif, nominal terformat, bukti transaksi, serta penanganan submit dan kegagalan proses.

## Keputusan yang sudah divalidasi

1. **Tipe transaksi:** pemasukan, pengeluaran, pemulihan defisit, dan transfer admin.
2. **Rekening:** hanya rekening berstatus aktif yang boleh dipilih; rekening nonaktif tidak muncul sebagai pilihan baru.
3. **Anggota:** pemasukan, pengeluaran, dan pemulihan memakai auto-complete anggota. Transfer admin tidak memakai anggota.
   - Auto-complete mencari berdasarkan nama atau nomor anggota.
   - Hasil menampilkan identitas yang cukup untuk memilih anggota yang benar.
4. **Nominal:** UI menampilkan Rupiah tanpa desimal dan pemisah ribuan, misalnya `Rp1.250.000`; request mengirim integer `1250000`.
5. **Bukti:** wajib untuk semua tipe transaksi.
   - Format: JPG, PNG, atau PDF.
   - Maksimal: 5 MB per file.
   - Jumlah: satu file per transaksi.
6. **Pemulihan defisit:** referensi rapat/notulen wajib, tujuan hibah wajib dipilih, dan nominal harus menutup atau mengurangi defisit yang tercatat.
7. **Transfer admin:** rekening sumber dan tujuan wajib berbeda, keduanya aktif, dan saldo sumber harus mencukupi.
8. **Submit ganda:** tiru pattern submit yang sudah ada di aplikasi; tombol submit dinonaktifkan sejak klik pertama sampai respons selesai dan request memakai idempotency key.
9. **Kegagalan:** pesan error harus spesifik, input yang sudah diisi dipertahankan, pengguna dapat mencoba lagi, dan transaksi tidak boleh tersimpan sebagian.

## Rencana implementasi

### 1. Petakan kontrak dan pattern yang sudah ada

- Baca schema/endpoint transaksi, rekening, anggota, attachment, dan autentikasi dari Tasks 9–16.
- Temukan pattern form loading, submit lock, upload progress, error, dan idempotency key yang sudah dipakai aplikasi.
- Ikuti nama field, tipe response, komponen UI, dan composable yang sudah ada; jangan membuat abstraksi baru jika pattern yang sama tersedia.

### 2. Implementasi form transaksi

Target utama: `app/pages/transactions/index.vue`, `app/pages/transactions/new.vue`, `app/components/transactions/*`, dan composable/type terkait bila diperlukan.

- Sediakan pemilihan tipe transaksi: pemasukan, pengeluaran, pemulihan, transfer.
- Tampilkan field rekening sesuai arah transaksi dan hanya ambil rekening aktif.
- Untuk pemasukan/pengeluaran/pemulihan, tampilkan auto-complete anggota.
- Format nominal hanya di UI dan normalisasi ke integer sebelum request.
- Tampilkan upload satu bukti wajib dengan validasi tipe dan ukuran, progress, error, serta retry.

### 3. Implementasi field pemulihan

- Tampilkan referensi rapat/notulen dan tujuan hibah hanya pada pemulihan.
- Jadikan keduanya wajib.
- Validasi nominal terhadap defisit yang tercatat sesuai kontrak server.

### 4. Implementasi form transfer admin

Target utama: `app/pages/transfers/new.vue` dan `app/components/transfers/*`.

- Tampilkan rekening sumber dan tujuan.
- Cegah pemilihan rekening yang sama di UI.
- Validasi ulang di server bahwa kedua rekening aktif dan saldo sumber mencukupi.
- Sertakan bukti wajib dan idempotency key.

### 5. Submit, error, dan hasil sukses

- Kunci submit pada klik pertama menggunakan pattern aplikasi yang sudah ada.
- Buat idempotency key baru untuk setiap percobaan submit yang benar-benar baru; pertahankan key saat retry request yang sama.
- Pertahankan nilai form saat session expired, upload gagal, atau penyimpanan gagal.
- Tampilkan pesan error yang sesuai konteks dan sediakan retry.
- Pastikan kegagalan upload atau penyimpanan tidak meninggalkan transaksi parsial.
- Setelah sukses, tampilkan ID transaksi, refresh summary/feed, dan cegah submit ulang untuk transaksi yang sama.

## Kriteria penerimaan

- Field rekening berubah sesuai arah transaksi; transfer menampilkan sumber/tujuan dan menolak rekening yang sama.
- Nominal terformat di UI dan dikirim sebagai integer.
- Bukti wajib tervalidasi (JPG/PNG/PDF, maksimal 5 MB, satu file), menampilkan progress/error, dan submit tidak dapat digandakan.
- Pemulihan mewajibkan referensi rapat/notulen, tujuan hibah, dan aturan nominal defisit.
- Setelah sukses, summary/feed diperbarui dan ID transaksi ditampilkan.
- Semua validasi client memiliki padanan validasi server.

## Verifikasi wajib

- Uji validasi client dan server untuk setiap tipe transaksi.
- Uji rekening nonaktif, rekening transfer yang sama, dan saldo sumber tidak mencukupi.
- Uji format nominal dan payload integer.
- Uji bukti wajib, format/ukuran invalid, progress, dan upload gagal.
- Uji submit ganda/idempotency.
- Uji session expired, retry, dan kegagalan penyimpanan tanpa transaksi parsial.
- Uji refresh summary/feed serta ID transaksi setelah sukses.

## File yang kemungkinan berubah

- `app/pages/transactions/index.vue`
- `app/pages/transactions/new.vue`
- `app/pages/transfers/new.vue`
- `app/components/transactions/*`
- `app/components/transfers/*`
- `app/composables/*` dan `app/types/*` hanya bila diperlukan oleh kontrak form.

## Batasan

- Jangan mengubah kontrak backend atau schema tanpa kebutuhan yang ditemukan saat pemetaan kontrak.
- API route tidak boleh mengakses Drizzle secara langsung; gunakan service/repository yang sudah ditetapkan proyek.
- Jangan menambahkan tipe `any` atau fitur di luar keputusan dan kriteria dokumen ini.
