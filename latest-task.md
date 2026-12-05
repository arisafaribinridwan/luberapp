# Validasi Final Task 12: Saldo Awal Defisit dan Pemulihan Hibah

Dokumen ini adalah sumber kebenaran implementasi Task 12. Jika dokumen lama berbeda, keputusan di sini yang dipakai untuk implementasi dan pengujian.

## Tujuan

Menyediakan alur terproteksi untuk mencatat saldo awal kas minus, mencatat penerimaan hibah, dan mengalokasikan saldo hibah untuk menutup defisit. Seluruh perubahan harus atomik, idempotent, dapat diaudit, dan tidak mengubah saldo rekening fisik saat alokasi internal.

## Endpoint

Semua endpoint memerlukan session valid dan role `admin`.

- `POST /api/admin/recovery/deficit` — membuat `SALDO_AWAL_DEFISIT`.
- `POST /api/admin/recovery/grants` — membuat `HIBAH_MASUK`.
- `POST /api/admin/recovery/allocations` — membuat `ALOKASI_HIBAH_PENUTUP_DEFISIT`.

Route hanya memvalidasi request, memanggil service, dan mengembalikan DTO/error terstruktur. Query Drizzle dan aturan bisnis berada di repository/service.

## Kontrak dan aturan umum

- Payload mengikuti schema di `.doc/backend.md`.
- `amount` adalah integer Rupiah positif. Alokasi parsial boleh dilakukan berulang sampai saldo hibah atau defisit menjadi nol.
- `txDate` tidak boleh berada di masa depan; `description` wajib dan mengikuti batas Task 11.
- `meetingReference` wajib untuk saldo awal dan alokasi, panjang 1–200 karakter.
- Hanya `HIBAH_MASUK` yang wajib memiliki tepat satu attachment valid dari Task 10 sebelum commit. Saldo awal dan alokasi tidak wajib attachment.
- Semua mutation memakai `Idempotency-Key`, reservation unik, rate limit, dan atomic transaction/locking seperti Task 11. Request key yang sama dengan payload berbeda menghasilkan `409`; request paralel tidak boleh melewati saldo yang tersedia.
- Transaksi tidak boleh diedit atau dihapus. Koreksi dilakukan melalui transaksi reversal yang mereferensikan transaksi asli, memiliki actor, timestamp, audit log, dan mengikuti guard yang sama.
- Kegagalan pada langkah mana pun melakukan rollback sehingga tidak ada transaksi, jurnal, saldo, atau audit log parsial.

## Aturan hibah (perubahan global)

- `HIBAH_MASUK` tetap wajib menyimpan `fundPurpose` (`PENUTUPAN_DEFISIT`, `MODAL_PUTAR`, atau `OPERASIONAL`) sebagai informasi tujuan.
- Nilai `fundPurpose` tidak membatasi pemakaian. Hibah dengan tujuan apa pun boleh dipakai untuk alokasi penutupan defisit.
- Alokasi menggunakan saldo hibah gabungan. `relatedTransactionId` tidak wajib menunjuk satu penerimaan hibah tertentu dan tidak boleh mengharuskan ownership terhadap satu transaksi.

## Jurnal dan saldo

- `SALDO_AWAL_DEFISIT`: Debit `3-1002 Akumulasi Defisit Kas`, Kredit `1-1001 Kas & Bank Utama`. `amount` adalah nilai absolut defisit dan membuat saldo kas utama negatif.
- `HIBAH_MASUK`: Debit `1-1001`, Kredit `3-1001 Modal Hibah`. Penerimaan dana harus memiliki rekening tujuan aktif dan bukti valid.
- `ALOKASI_HIBAH_PENUTUP_DEFISIT`: Debit `3-1001`, Kredit `3-1002`. Operasi internal ini tidak mengubah saldo rekening fisik.
- Alokasi ditolak jika nominal melebihi defisit tersisa atau saldo hibah tersedia.
- Hanya satu saldo awal aktif yang boleh ada pada periode setup. Pembuatan ulang hanya melalui reversal yang sah.

## Dashboard

- Defisit awal = nilai `SALDO_AWAL_DEFISIT` setelah memperhitungkan reversal.
- Defisit tertutup = total alokasi hibah setelah memperhitungkan reversal.
- Sisa defisit = `max(0, defisit awal - defisit tertutup)`.
- Sisa hibah = total `HIBAH_MASUK` dikurangi total alokasi, setelah memperhitungkan reversal.
- Status `Defisit Tertutup` hanya jika sisa defisit sama dengan nol.

## Acceptance criteria

- Admin dapat membuat tepat satu saldo awal defisit dengan `meetingReference` valid.
- Penerimaan hibah dengan salah satu dari tiga `fundPurpose` tersimpan; semua tujuan dapat dialokasikan untuk defisit.
- Alokasi gabungan dapat dilakukan parsial/berulang dan tidak pernah melewati defisit tersisa maupun saldo hibah.
- Alokasi tidak mengubah saldo rekening fisik.
- Guest, `member`, dan `pengurus` menerima `403` untuk ketiga mutation.
- Transaksi, jurnal, audit log, dan saldo konsisten setelah sukses; semuanya rollback saat terjadi kegagalan.
- Koreksi hanya melalui reversal; tidak ada edit/delete transaksi asli.

## Verification

- Uji role guard dan validasi payload untuk ketiga endpoint.
- Uji saldo awal tunggal, duplicate setup, dan reversal.
- Uji hibah untuk ketiga tujuan, attachment wajib, upload gagal, dan rollback.
- Uji alokasi penuh, parsial berulang, hibah habis, defisit habis, nominal melebihi batas, dan request paralel.
- Uji idempotency key: pengulangan payload sama, payload berbeda, reservation race, serta rate limit.
- Uji bahwa alokasi tidak mengubah saldo rekening fisik dan rumus dashboard menghasilkan empat metrik yang benar.
- Jalankan `pnpm test`, `pnpm typecheck`, dan `pnpm lint`.

## Files likely touched

`server/validation/recovery.ts`, `server/services/recovery-service.ts`, `server/repositories/transaction-repository.ts`, `server/api/admin/recovery/deficit.post.ts`, `server/api/admin/recovery/grants.post.ts`, `server/api/admin/recovery/allocations.post.ts`, `shared/types/recovery.ts`, serta schema/migration dan test yang diperlukan.
