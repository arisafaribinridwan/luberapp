# Design Guideline & UI/UX Source of Truth — Luber

Dokumen ini adalah acuan utama untuk mendesain ulang seluruh antarmuka Luber. Isi halaman mengikuti implementasi aktual di `app/pages` dan komponen form terkait. Jika desain baru memerlukan perubahan data atau perilaku, tandai sebagai keputusan produk sebelum implementasi.

## 1. Produk dan prinsip pengalaman

Luber (Lunas Bersama) adalah aplikasi pencatatan dan transparansi keuangan organisasi/komunitas. Pengguna harus dapat memahami kondisi kas, melihat riwayat yang dapat dipercaya, dan mencatat transaksi dengan bukti.

Prinsip desain:
- **Trust & clarity:** angka, tanggal, status, dan sumber dana selalu jelas.
- **Content first:** nominal dan tindakan utama mudah dipindai.
- **Progressive disclosure:** detail, aksi berisiko, dan field kondisional muncul saat relevan.
- **Mobile first:** target sentuh minimal 44×44 px dan tanpa horizontal scroll.
- **Feedback lengkap:** sediakan loading, empty, error, success, dan disabled state.
- **Aksesibel:** kontras minimal 4,5:1, label terlihat, fokus keyboard jelas.

## 2. Aturan produk yang tidak boleh dilanggar

1. Jangan tampilkan kode akun akuntansi formal seperti `(1-1001)` pada antarmuka utama.
2. Jangan menampilkan tombol **Masuk Admin** di header/card utama pengguna.
3. Jangan gunakan tag statis `Transparan • Read-Only`.
4. Jangan menampilkan timestamp pembaruan statis di kaki kartu kas utama.
5. Jangan gunakan warna sebagai satu-satunya penanda status; sertakan teks atau ikon.
6. Jangan mengarang angka contoh yang tampak seperti data resmi. Data contoh harus diberi label demo.

## 3. Fondasi visual

### Tipografi dan layout

- Font utama: **Poppins**; fallback Inter, Roboto, atau system sans-serif.
- Body minimal 16 px; line-height sekitar 1,5.
- Hero balance `text-3xl`/800; judul section `text-sm`/700; metadata `10–12 px`/500.
- Gunakan radius 12–24 px, border tipis, dan shadow rendah.
- Container desktop maksimum sekitar `640–960 px`; mobile padding horizontal 20 px.

### Interaksi dan state

- Tombol submit menampilkan loading dan tidak dapat diklik dua kali.
- Error muncul dekat field atau dalam alert jelas; success menyebut hasil tindakan.
- Skeleton dipakai saat data belum tersedia; empty state menjelaskan langkah berikutnya.
- Modal/drawer dapat ditutup dengan tombol jelas dan `Esc`, dengan fokus terkelola.
- File upload menjelaskan tipe dan batas: JPG/PNG/PDF, maksimal 5 MB.

## 4. Peta navigasi dan hak akses

| Rute | Halaman | Audiens/akses |
|---|---|---|
| `/` | Launchpad atau welcome | semua |
| `/login` | Masuk | semua |
| `/dashboard` | Dashboard keuangan | pengguna login |
| `/members` | Data anggota & mutasi | member melihat diri; pengurus/admin mencari anggota |
| `/transactions` | Pintu masuk transaksi | pengguna berwenang |
| `/transactions/new` | Form transaksi | pengurus/admin |
| `/transfers` | Pintu masuk transfer | pengguna berwenang |
| `/transfers/new` | Form transfer | pengurus/admin |
| `/profile` | Profil | pengguna login |
| `/admin/users` | Kelola pengguna | admin |
| `/admin/user-form` | Tambah/edit/reset pengguna | admin |
| `/admin/manual-accounts` | Kelola rekening | admin |
| `/admin/audit-logs` | Log aktivitas | admin |
| `/403` | Akses ditolak | pengguna yang ditolak |

## 5. Spesifikasi halaman dan data

### `/` — Launchpad / Welcome

Saat sesi siap dan login, tampilkan `AppLaunchpad` dengan shortcut sesuai hak akses. Saat belum login, tampilkan `WelcomeScreen` dengan nilai produk dan CTA masuk. Saat memeriksa sesi, tampilkan logo, spinner, dan “Memeriksa sesi…”. Data runtime: `ready: boolean`, `loggedIn: boolean`. Sediakan state loading, welcome, launchpad, dan kegagalan sesi.

### `/login` — Masuk

Konten: sapaan “Assalamu’alaikum”, penjelasan singkat, `AuthLoginForm`, dan logo. Field: `email`, `password`, toggle tampil/sembunyikan password. State: idle, submitting, kredensial salah, validasi field, dan sukses.

### `/dashboard` — Dashboard Keuangan

`SummaryResponse` berisi `kasUtama`, `totalPiutang`, `totalModalHibah`, `defisitAwal`, `defisitTertutup`, `sisaDefisit`, `sisaHibah`, serta `recoveryStatus` (`BELUM_DIATUR | AKTIF | TERTUTUP`). Tampilkan minimal kartu Kas Utama dan Total Piutang; siapkan ruang untuk hibah/defisit dan status pemulihan.

Feed transaksi (`TransactionFeedItem`) berisi `id`, `txDate`, `txType`, `amount`, `description`, `member { id, name }`, `sourceAccount`, `destinationAccount`, `actor`, `createdAt`, `attachmentUrl`. Dashboard menampilkan 5 item terbaru, tanggal, tipe, nama anggota/tipe, nominal, dan link semua transaksi. Sediakan skeleton, error ringkasan/feed terpisah, dan empty “Belum ada transaksi”.

### `/members` — Data Anggota & Mutasi

Mode pengurus/admin menyediakan autocomplete minimal 2 karakter berdasarkan `name` atau `id`; mode member otomatis memuat profil sendiri. Data ringkas: `{ id, name, status: ACTIVE | INACTIVE }`. Detail (`MemberProfile`) menambah `netSavings`, `remainingReceivable`, `transactions[]`, `page`, `totalPages`; item mutasi `{ id, txDate, txType, amount }`. Tampilkan status, dua metrik, daftar mutasi, pagination, error, dan empty state.

### `/transactions` — Pencatatan Transaksi

Halaman pengantar berisi judul, deskripsi “Catat kas dengan bukti yang lengkap”, dan CTA **Tambah** ke `/transactions/new`. Area daftar/riwayat hanya dibuat jika endpoint datanya tersedia.

### `/transactions/new` — Tambah Transaksi

Field dasar: `txType`, `txDate`, `amount`, `description`, `attachment`. Pilihan: `SIMPANAN_MASUK` (anggota + rekening tujuan), `HIBAH_MASUK` (rekening tujuan + `fundPurpose`), `PENARIKAN_SIMPANAN` (anggota + rekening sumber), `BEBAN_OPERASIONAL` (rekening sumber). Field kondisional: `memberId`, `destinationAccount`/`sourceAccount`, `fundPurpose` (`PENUTUPAN_DEFISIT | MODAL_PUTAR | OPERASIONAL`). Bukti wajib JPG/PNG/PDF maksimal 5 MB. Sediakan loading rekening, autocomplete anggota, progress upload, validasi, error, success dengan ID, dan submit loading.

### `/transfers` — Transfer Antar Rekening

Halaman pengantar CTA **Transfer baru** ke `/transfers/new`; jelaskan transfer internal antar rekening aktif dan bukti wajib.

### `/transfers/new` — Transfer Rekening

Field: `sourceAccount`, `destinationAccount`, `amount`, `txDate`, `description`, `attachment`. Rekening tujuan tidak boleh sama dengan sumber. State: loading rekening, validasi, upload/submit loading, error, success dengan `transactionId`.

### `/profile` — Profil

Saat ini hanya menampilkan informasi bahwa pengaturan autentikasi dua faktor belum tersedia. Pertahankan sebagai empty/coming-soon state; jangan membuat kontrol yang seolah-olah berfungsi.

### `/admin/users` — Kelola Pengguna

`MemberDto`: `id`, `userId`, `name`, `email`, `image`, `role` (`admin | pengurus | member | null`), `phone`, `status`, `createdAt`, `updatedAt`. Komponen: search nama/ID, filter Semua/Aktif/Nonaktif, jumlah hasil, kartu avatar/initial, nama, ID, role, telepon, status, menu aksi drawer, pagination, skeleton, empty, alert sukses/error.

### `/admin/user-form` — Tambah/Edit/Reset Pengguna

Query `id` menentukan edit; `mode=reset` menentukan reset password. Field create/edit: nama lengkap, email, nomor HP (format 08, 10–13 digit), tipe anggota (`admin`, `pengurus`, `member`), foto JPG/PNG. Mode reset: password baru minimal 8 karakter. Role: Admin (akses penuh), Pengurus (input & transaksi), Member (hanya melihat). Sediakan load edit, preview foto, validasi, saving, error, success.

### `/admin/manual-accounts` — Rekening

`ManualAccountDto`: `id`, `name`, `provider`, `accountNumber | null`, `holderName`, `status: ACTIVE | INACTIVE`, `createdAt`, `updatedAt`. Komponen: search nama/provider/pemilik, filter Semua/Aktif/Nonaktif, pagination 20 item, kartu rekening, tambah/edit form, action drawer, ubah status, hapus dengan konfirmasi, skeleton, empty, notice/error. Field: nama rekening, pemilik, bank/provider, nomor rekening. Data nomor/kode di area admin tidak boleh dipromosikan sebagai kode akun akuntansi formal di UI utama.

### `/admin/audit-logs` — Log Aktivitas

Filter: `from`, `to`, multi-select `eventType`, `actorId`, dan limit 20/50/100. Jenis kejadian: `LOGIN_SUCCEEDED`, `LOGIN_FAILED`, `LOGOUT`, `ACTION_REJECTED`, `TRANSACTION_CREATED`, `TRANSFER_CREATED`, `MANUAL_ACCOUNT_CREATED`, `MANUAL_ACCOUNT_UPDATED`, `USER_UPDATED`, `CONFIG_UPDATED`. `AdminAuditLogTable` perlu ruang untuk waktu, kejadian, actor, target/detail, dan metadata sesuai response composable. Sediakan total, pagination, loading, error, reset, dan empty.

### `/403` — Akses Ditolak

Halaman mandiri: ikon shield, judul “Akses ditolak”, penjelasan izin, dan CTA kembali ke menu utama. Tidak memiliki data; gunakan satu state yang jelas dan ramah.

## 6. Checklist handoff ke desainer

- Setiap halaman memiliki desktop, mobile, loading, empty, error, success, dan disabled state yang relevan.
- Rupiah memakai format Indonesia (`Rp 1.250.000`) dan tanggal lokal Indonesia.
- Data sensitif (email, nomor rekening, ID) memiliki hierarki visual yang tepat.
- CTA utama hanya satu per konteks; aksi destruktif memakai konfirmasi.
- Prototype memakai nama field dan enum yang sama dengan dokumen ini.
- Ikon memakai Lucide/Nuxt UI atau SVG konsisten; jangan gunakan emoji sebagai ikon UI.
- Handoff menyertakan breakpoint, spacing, token warna, states, dan perilaku keyboard/fokus.

## 7. Referensi implementasi

Sumber data dan perilaku berada di `app/pages`, `app/components/TransactionsForm.vue`, `app/components/TransfersForm.vue`, `shared/types/report.ts`, `shared/types/member.ts`, dan `shared/types/manual-account.ts`. Perubahan signifikan pada kontrak data harus memperbarui dokumen ini.
