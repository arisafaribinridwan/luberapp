# Validasi Final Task 13: Transfer Antar Rekening Pusat

Dokumen ini adalah sumber kebenaran implementasi Task 13. Jika dokumen lain berbeda, keputusan di sini yang dipakai untuk implementasi dan pengujian.

## Tujuan

Admin dapat memindahkan dana dari satu rekening manual aktif ke rekening manual aktif lain. Transfer disimpan sebagai satu transaksi jurnal dengan akun COA yang sama pada sisi debit dan kredit. Saldo rekening asal berkurang, saldo rekening tujuan bertambah, dan total kas komunitas tetap.

Task ini hanya membuat transfer asli. Koreksi atau reversal transfer dikerjakan pada task terpisah.

## Endpoint dan akses

- `POST /api/admin/transfers`
- Wajib memiliki session Better Auth yang valid.
- Hanya role `admin` yang boleh membuat transfer. Guest, `member`, dan `pengurus` menerima HTTP `403`.
- Route hanya melakukan session/role guard, parsing input, pemanggilan service, dan pemetaan response/error. Query Drizzle serta aturan bisnis berada di repository/service.

## Payload

Payload wajib memiliki:

```ts
{
  sourceAccount: string
  destinationAccount: string
  amount: number
  txDate: string
  description: string
  fileBase64: string
  fileName: string
}
```

- `sourceAccount` dan `destinationAccount` adalah ID rekening manual, bukan nama bebas.
- Kedua rekening harus ada dan berstatus `ACTIVE`.
- Kedua rekening harus berbeda.
- `amount` harus integer Rupiah positif antara `1` dan `100_000_000`.
- `txDate` harus berformat ISO `YYYY-MM-DD` dan tidak boleh berada di masa depan.
- `description` wajib dan maksimal 100 karakter, mengikuti kontrak Task 11.
- Attachment memakai kontrak Task 10/11: tepat satu file valid melalui multipart atau Base64. Validasi tipe, ukuran, nama, dan magic bytes dilakukan sebelum commit.
- `Idempotency-Key` wajib dikirim pada header.

## Idempotensi dan rate limit

- Hasil request disimpan di Redis selama 24 jam.
- Reservation unik di database menjadi race guard.
- Pengulangan `Idempotency-Key` dengan payload sama mengembalikan hasil yang sama dan tidak membuat transaksi kedua.
- Key yang sama dengan payload berbeda menghasilkan HTTP `409`.
- Request paralel untuk key yang sama tidak boleh membuat duplikasi.
- Batas request adalah 10 request per menit per user; pelanggaran menghasilkan HTTP `429`.

## Jurnal dan saldo

- `txType` selalu `TRANSFER_ANTAR_REKENING`.
- `debitAccount` dan `creditAccount` sama-sama `1-1001` (Kas & Bank Utama).
- `sourceAccount` dan `destinationAccount` disimpan sebagai audit trail rekening fisik.
- Saldo rekening manual dihitung dari jurnal: total transaksi masuk dikurangi total transaksi keluar. Tidak menambah kolom saldo tersimpan pada tabel rekening.
- Transfer ditolak dengan HTTP `409` jika saldo rekening asal kurang dari `amount`.
- Rekening asal baru memiliki saldo nol; rekening nonaktif tidak dapat dipakai untuk transfer baru.
- Total saldo kas komunitas tidak berubah karena debit dan kredit memakai COA yang sama.
- Record transfer immutable. Tidak ada edit atau delete pada transfer yang sudah tersimpan.

## Urutan proses dan atomicity

1. Validasi session, role, header idempotensi, dan payload.
2. Validasi rekening asal/tujuan, status aktif, perbedaan ID, dan saldo sumber dalam transaksi database yang sama dengan penulisan jurnal.
3. Upload attachment ke Google Drive sebelum persistensi transaksi.
4. Simpan transaksi jurnal, reservation/idempotency result, dan audit log `TRANSFER_CREATED` dalam transaksi database atomik.
5. Kembalikan response sukses setelah seluruh operasi database berhasil.

Jika validasi, upload, penulisan jurnal, perhitungan saldo, reservation, atau audit gagal, tidak boleh ada transaksi, reservation, audit log, atau perubahan saldo parsial. Jika upload berhasil tetapi persistensi database gagal, gunakan cleanup retry durable dari Task 10; error persistensi asli tetap dipertahankan.

## Response

Response sukses mengembalikan DTO lengkap yang aman untuk client:

```ts
{
  transactionId: string
  sourceAccount: string
  destinationAccount: string
  amount: number
  txDate: string
  description: string
  attachmentUrl: string
  createdById: string
  createdAt: string
}
```

Secret Google Drive, token, isi file, dan metadata internal tidak boleh dikembalikan.

Gunakan error terstruktur:

- `401` session tidak valid.
- `403` role bukan `admin`.
- `400` payload atau attachment tidak valid.
- `404` rekening tidak ditemukan.
- `409` rekening sama, rekening nonaktif, saldo kurang, konflik idempotensi, atau aturan bisnis gagal.
- `429` rate limit terlampaui.

## Acceptance criteria

- Admin dapat membuat transfer dengan dua rekening aktif yang berbeda.
- Transfer memakai jurnal `TRANSFER_ANTAR_REKENING` dengan debit/kredit `1-1001`.
- Saldo sumber berkurang dan saldo tujuan bertambah sebesar nominal berdasarkan perhitungan jurnal.
- Total saldo kas komunitas tetap.
- Tepat satu attachment valid tersimpan melalui Google Drive sebelum transaksi commit.
- Transfer menyimpan actor, timestamp, rekening sumber/tujuan, dan audit log `TRANSFER_CREATED`.
- Kegagalan pada langkah mana pun tidak meninggalkan data parsial.
- Transfer immutable; reversal tidak termasuk scope Task 13.
- Idempotensi dan rate limit mengikuti aturan di atas.

## Verification

- Uji role guard: guest/member/pengurus `403`, admin berhasil.
- Uji payload: field wajib, batas nominal, tanggal masa depan, description, dan attachment.
- Uji rekening tidak ditemukan, nonaktif, sama, dan saldo tidak mencukupi.
- Uji transfer berhasil: jurnal, saldo sumber, saldo tujuan, total kas, attachment, actor, dan audit log.
- Uji upload gagal dan simulasi kegagalan database/audit di tengah proses; pastikan rollback dan cleanup retry.
- Uji idempotency key: pengulangan payload sama, payload berbeda, request paralel, dan expiry 24 jam.
- Uji rate limit 10 request/menit per user.
- Jalankan `pnpm test`, `pnpm typecheck`, dan `pnpm lint`.

## Files likely touched

`server/validation/transfer.ts`, `server/services/transfer-service.ts`, `server/repositories/transfer-repository.ts`, `server/api/admin/transfers.post.ts`, `shared/types/transfer.ts`, service idempotency/rate-limit yang dipakai Task 11, serta test dan migration/schema bila diperlukan.
