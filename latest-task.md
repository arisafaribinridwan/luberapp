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

