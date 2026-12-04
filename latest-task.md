# Rencana Perbaikan Alur Upload Attachment

## Tujuan

Memastikan transaksi hanya mengunggah bukti setelah validasi bisnis selesai, menjaga error utama saat cleanup gagal, dan menyediakan kontrak cleanup yang dapat diulang secara idempotent.

## Ruang lingkup

- Perubahan service transaksi dan attachment.
- Validasi lintas entity sebelum akses Google Drive.
- Error terstruktur untuk kegagalan persistensi dan cleanup.
- Pencatatan serta pemrosesan ulang cleanup yang gagal.
- Unit test untuk setiap jalur sukses dan gagal.

Status `PENDING` untuk transaksi dan resumable upload tidak termasuk tahap awal karena belum diperlukan oleh flow synchronous dengan batas file 10 MiB.

## Tahap implementasi

### 1. Petakan kontrak dan dependency

- Tinjau route transaksi, transaction service, repository, `attachment-service`, dan schema transaksi.
- Tetapkan tipe input validasi bisnis dan tipe hasil upload.
- Tetapkan kode error server yang tidak membocorkan detail internal.

**Verifikasi:** semua aturan bisnis dan pemanggilan Google Drive memiliki owner layer yang jelas; route tidak mengakses database secara langsung.

### 2. Pindahkan validasi bisnis sebelum upload

- Validasi member, role, rekening aktif, arah transaksi, saldo, referensi terkait, dan aturan khusus transaksi.
- Jalankan validasi tersebut sebelum `persistWithAttachment()`.
- Pertahankan pemeriksaan atomik di dalam transaksi database untuk data yang dapat berubah karena request bersamaan.

**Verifikasi:** request bisnis tidak valid tidak memanggil Google Drive dan tidak membuat file orphan.

### 3. Perkuat error gabungan

- Bedakan error persistensi asli dari error cleanup.
- Buat error internal yang menyimpan `originalError`, `cleanupError`, `attachmentDriveId`, dan `cleanupRequired`.
- Petakan ke response client yang aman dengan kode `TRANSACTION_SAVE_AND_CLEANUP_FAILED`.
- Catat detail lengkap di server log atau monitoring tanpa secret dan isi file.

**Verifikasi:** error database tetap dapat ditelusuri ketika delete Drive juga gagal; client tidak menerima stack trace atau credential.

### 4. Implementasikan kontrak retry cleanup

- Tambahkan penyimpanan pekerjaan cleanup dengan status `pending`, `processing`, `completed`, dan `failed`, atau integrasikan durable queue yang sudah tersedia.
- Simpan `driveFileId`, jumlah retry, error terakhir, waktu retry berikutnya, dan timestamp.
- Buat worker atau reconciliation job dengan backoff, lease/timeout, batas retry, dan logging.
- Perlakukan delete `404` sebagai sukses.
- Pastikan retry idempotent dan tidak membuat atau mengubah transaksi baru.
- Sediakan fallback durable log atau queue eksternal jika database tidak tersedia saat pencatatan.

**Verifikasi:** cleanup yang gagal dapat diproses ulang, worker crash tidak meninggalkan pekerjaan berstatus `processing` selamanya, dan file yang sudah terhapus tidak menyebabkan kegagalan ulang.

### 5. Tambahkan pengujian

- Validasi bisnis gagal sebelum upload.
- Upload gagal sebelum callback persist.
- Persistensi gagal dan cleanup berhasil.
- Persistensi gagal dan cleanup gagal.
- Retry berhasil setelah kegagalan sementara.
- Delete `404` dianggap selesai.
- Retry dijalankan dua kali tanpa efek samping tambahan.

**Verifikasi:** `pnpm test` lulus dan mock Google Drive memastikan tidak ada request upload pada kasus validasi bisnis yang gagal.

### 6. Dokumentasi dan operasional

- Sinkronkan kontrak error dan retry dengan `.doc/upload.md`.
- Dokumentasikan cara menjalankan worker/reconciliation job.
- Tambahkan metrik atau alert untuk pekerjaan cleanup `failed` dan `ATTACHMENT_CLEANUP_FAILED`.

**Verifikasi:** operator dapat menemukan, memantau, dan menjalankan ulang cleanup yang gagal tanpa mengubah data transaksi secara manual.

## Urutan prioritas

1. Validasi bisnis sebelum upload.
2. Error gabungan dan logging aman.
3. Penyimpanan serta worker retry cleanup.
4. Pengujian dan dokumentasi operasional.

---

## Task 11 — Service transaksi cash in/cash out

Dokumen ini adalah hasil validasi kebutuhan Task 11. Implementasi kode belum termasuk di sini. Implementer wajib mengikuti keputusan berikut dan tidak menambahkan perilaku bisnis tanpa keputusan baru.

### Scope dan akses

Task 11 hanya mencakup `HIBAH_MASUK`, `SIMPANAN_MASUK`, `PENARIKAN_SIMPANAN`, `PENCAIRAN_PINJAMAN`, `ANGSURAN_PINJAMAN`, dan `BEBAN_OPERASIONAL`. Tipe transfer, saldo awal defisit, dan alokasi hibah ditunda ke Task 12–13.

Semua tipe dapat dibuat role `pengurus` dan `admin`; role `member` menerima HTTP `403`. Transaksi berhasil menyimpan `createdById` dari session actor dan mencatat audit `TRANSACTION_CREATED`.

### Payload umum

Endpoint: `POST /api/admin/transactions`.

- `amount` integer Rupiah tanpa desimal, minimum `1`, maksimum `100_000_000`.
- `txDate` format `YYYY-MM-DD`, tidak boleh tanggal masa depan, dan boleh lebih lama daripada transaksi sebelumnya.
- `description` wajib, tidak kosong, maksimum 100 karakter.
- `createdById` tidak boleh dipercaya dari payload; ambil dari session server.
- Semua payload divalidasi dengan Zod.

| Tipe | `memberId` | Rekening wajib | `fundPurpose` |
|---|---|---|---|
| `HIBAH_MASUK` | Opsional | `destinationAccount` | Wajib |
| `SIMPANAN_MASUK` | Wajib | `destinationAccount` | Dilarang |
| `PENARIKAN_SIMPANAN` | Wajib | `sourceAccount` | Dilarang |
| `PENCAIRAN_PINJAMAN` | Wajib | `sourceAccount` | Dilarang |
| `ANGSURAN_PINJAMAN` | Wajib | `destinationAccount` | Dilarang |
| `BEBAN_OPERASIONAL` | Dilarang | `sourceAccount` | Dilarang |

`fundPurpose` untuk hibah hanya boleh `PENUTUPAN_DEFISIT`, `MODAL_PUTAR`, atau `OPERASIONAL`. `memberId` yang dikirim atau diwajibkan harus menunjuk anggota `ACTIVE`; anggota tidak ditemukan atau `INACTIVE` ditolak HTTP `400` dengan pesan jelas.

Rekening harus ada dan `ACTIVE`; rekening `INACTIVE` ditolak HTTP `400`. Saldo rekening baru adalah `0`. Saldo = total dana masuk melalui `destinationAccount` dikurangi total dana keluar melalui `sourceAccount`. Cash out ditolak HTTP `409` bila saldo sumber lebih kecil dari nominal.

### Jurnal wajib

| Tipe | Debit | Kredit |
|---|---|---|
| `HIBAH_MASUK` | `1-1001` | `3-1001` |
| `SIMPANAN_MASUK` | `1-1001` | `2-1001` |
| `PENARIKAN_SIMPANAN` | `2-1001` | `1-1001` |
| `PENCAIRAN_PINJAMAN` | `1-1002` | `1-1001` |
| `ANGSURAN_PINJAMAN` | `1-1001` | `1-1002` |
| `BEBAN_OPERASIONAL` | `5-1001` | `1-1001` |

Baris jurnal menyimpan tipe, tanggal, nominal, keterangan, debit/kredit, rekening fisik, anggota bila berlaku, attachment, actor, dan timestamp; baris immutable setelah dibuat.

### Attachment dan atomicity

Semua tipe wajib tepat satu attachment valid. Validasi mengikuti Task 10 (nama, MIME, magic bytes, ukuran, dan kredensial Drive). Upload harus selesai sebelum persistensi. Kegagalan validasi/upload tidak membuat baris transaksi. Jika persistensi gagal setelah upload, cleanup Task 10 dijalankan dan error persistensi asli dipertahankan. Jurnal, saldo, dan audit harus konsisten tanpa transaksi parsial.

### Idempotensi dan rate limit

- `Idempotency-Key` wajib pada endpoint.
- Tambahkan Redis dependency dan runtime config `REDIS_URL`; Pinia tidak digunakan untuk state idempotensi backend.
- Simpan hasil idempotensi 24 jam.
- Key sama + payload sama mengembalikan hasil pertama tanpa baris baru.
- Key sama + payload berbeda menghasilkan HTTP `409 Conflict`.
- Rate limit per user: maksimum 10 request per 1 menit; pelanggaran HTTP `429`.
- Frontend menonaktifkan submit selama request dan memakai `AbortController`.
- Backend memakai lock/transaction database dan unique constraint untuk race condition.
- Jika Redis tidak tersedia/terkonfigurasi, request transaksi ditolak sebagai error konfigurasi server.

### Verification

Uji enam tipe, seluruh validasi field, anggota/rekening/saldo, jurnal, attachment dan cleanup, atomicity, role, idempotensi (termasuk concurrent request dan expiry 24 jam), Redis unavailable, serta rate limit. Jalankan `pnpm test`, `pnpm typecheck`, dan `pnpm lint`.

