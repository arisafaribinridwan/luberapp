# Alur Upload Bukti Transaksi

Dokumen ini menjelaskan alur lengkap penyimpanan bukti transaksi Luber, mulai dari file diterima sampai file ditampilkan kembali melalui endpoint yang terautentikasi.

## Tujuan

Setiap transaksi yang membutuhkan bukti harus memiliki dua data yang konsisten:

1. File bukti tersimpan di Google Drive.
2. Record transaksi menyimpan attachmentDriveId dan attachmentUrl.

File Google Drive tetap private. Browser tidak mengakses Google Drive secara langsung dan tidak pernah menerima credential service account.

## Komponen

~~~text
server/utils/file-validation.ts
  Validasi nama, tipe, ukuran, dan isi file.

server/services/attachment-service.ts
  Upload, access token Google, download private, dan cleanup file.

server/repositories/attachment-repository.ts
  Memastikan Drive file ID memang terdaftar pada transaksi.

server/api/attachments/[driveId].get.ts
  Endpoint authenticated untuk preview/download.

server/database/schema/transaction.ts
  Menyimpan attachmentUrl dan attachmentDriveId.
~~~

## Alur penyimpanan transaksi

~~~mermaid
sequenceDiagram
  participant U as Browser
  participant R as Transaction API
  participant S as Attachment Service
  participant G as Google Drive
  participant D as Database

  U->>R: Payload transaksi + file
  R->>R: Validasi session, role, payload
  R->>R: Validasi aturan bisnis transaksi
  R->>S: persistWithAttachment(file, persist)
  S->>S: Validasi file
  S->>G: Minta OAuth access token
  G-->>S: Access token
  S->>G: Upload multipart ke folder private
  G-->>S: attachmentDriveId
  S-->>R: attachmentUrl + attachmentDriveId
  R->>D: Simpan record transaksi
  D-->>R: Commit berhasil
  R-->>U: Response sukses
~~~

### Urutan yang wajib digunakan

Service transaksi harus memakai helper berikut:

~~~ts
await persistWithAttachment(fileInput, async (attachment) => {
    return createTransactionAtomic(transactionInput, actorId, idempotencyKey, fingerprint, attachment)
})
~~~

persistWithAttachment berada di server/services/attachment-service.ts.

Endpoint transaksi juga melakukan validasi entity dan saldo sebelum helper upload dipanggil. Reservation idempotency disimpan di tabel `transaction_idempotency` selama 24 jam dengan unique `(actorId, idempotencyKey)`, sehingga retry tetap aman ketika cache Redis hilang setelah commit.

Helper tersebut melakukan urutan berikut:

1. Memanggil uploadAttachment.
2. Tidak memanggil callback persist jika upload gagal.
3. Menyediakan attachmentDriveId dan attachmentUrl kepada callback.
4. Menunggu callback menyelesaikan penyimpanan transaksi.
5. Jika callback gagal, memanggil cleanupAttachment untuk menghapus file Drive.
6. Jika cleanup gagal, mengembalikan error ATTACHMENT_CLEANUP_FAILED agar kegagalan tidak dianggap berhasil.

Jangan melakukan pola berikut:

~~~ts
const attachment = await uploadAttachment(file)
await insertTransaction(transactionInput)
~~~

Pola tersebut tidak memiliki cleanup ketika insert database gagal.

### Validasi bisnis sebelum upload

Validasi bisnis dilakukan setelah session, role, payload, dan file tersedia, tetapi sebelum `uploadAttachment()` memanggil Google Drive. Validasi minimal meliputi:

- member yang dirujuk tersedia dan boleh digunakan oleh actor;
- rekening sumber/tujuan tersedia, aktif, dan sesuai jenis transaksi;
- rekening sumber dan tujuan berbeda untuk transfer;
- saldo dan batas transaksi mencukupi bila aturan transaksi memerlukannya;
- referensi transaksi terkait valid dan masih memenuhi aturan bisnis;
- aturan khusus seperti saldo awal hanya dapat dibuat sekali dan alokasi hibah tidak melebihi saldo tersedia.

Validasi ini tidak menyimpan transaksi dan tidak memanggil Google Drive. Service transaksi harus menyelesaikan validasi tersebut sebelum memanggil `persistWithAttachment`. Pemeriksaan yang harus atomik dengan insert, seperti saldo yang dapat berubah bersamaan, tetap diulang atau dikunci dalam transaksi database pada tahap persistensi.

## Validasi file

Validasi dilakukan sebelum credential Google Drive digunakan.

| Validasi | Aturan |
| --- | --- |
| Nama file | Wajib diisi, maksimal 255 karakter |
| Isi file | Tidak boleh kosong |
| Ukuran | Maksimal 10 MiB |
| MIME type | application/pdf, image/jpeg, image/png, image/webp |
| Base64 | Wajib dapat didekode dengan benar |

Validasi berada di:

~~~text
server/utils/file-validation.ts
~~~

## Autentikasi Google Drive

Service menggunakan service account dan Google OAuth JWT flow:

1. Private key service account dipakai untuk menandatangani JWT RS256.
2. JWT dikirim ke https://oauth2.googleapis.com/token.
3. Google mengembalikan access token.
4. Access token dipakai untuk upload, membaca metadata, mengambil file, dan menghapus file.

Credential hanya dibaca dari server runtime config:

~~~ts
const config = useRuntimeConfig().googleDrive
~~~

Credential tidak boleh diletakkan di:

- runtimeConfig.public;
- app.config.ts;
- komponen Vue atau composable client;
- response API;
- audit log;
- source control.

## Environment configuration

.env.example:

~~~env
NUXT_GOOGLE_DRIVE_SERVICE_ACCOUNT_EMAIL=
NUXT_GOOGLE_DRIVE_PRIVATE_KEY=
NUXT_GOOGLE_DRIVE_FOLDER_ID=
~~~

nuxt.config.ts hanya menyediakan key private dengan default kosong:

~~~ts
runtimeConfig: {
  googleDrive: {
    serviceAccountEmail: '',
    privateKey: '',
    folderId: ''
  }
}
~~~

Nuxt 4 memetakan environment variable berawalan NUXT_ ke runtimeConfig saat runtime. Credential dapat diganti pada host deployment tanpa memasukkannya ke bundle client.

File lokal harus memiliki permission terbatas:

~~~bash
chmod 600 .env
~~~

Jika private key pernah masuk Git, CI log, atau chat, revoke key lama di Google Cloud dan buat key baru.

## Struktur file Google Drive

Upload membuat file di folder yang ditentukan oleh NUXT_GOOGLE_DRIVE_FOLDER_ID.

File tidak diberi permission anyone/reader. Karena itu, URL Google Drive langsung bukan URL yang digunakan aplikasi.

Nilai yang disimpan pada transaksi adalah:

~~~text
attachmentDriveId = ID file Google Drive
attachmentUrl = /api/attachments/{driveId}
~~~

## Preview/download private

Endpoint aplikasi:

~~~http
GET /api/attachments/:driveId
~~~

Implementasi berada di:

~~~text
server/api/attachments/[driveId].get.ts
~~~

Alurnya:

~~~mermaid
sequenceDiagram
  participant B as Browser
  participant A as Attachment API
  participant S as Better Auth
  participant D as Database
  participant G as Google Drive

  B->>A: GET /api/attachments/:driveId
  A->>S: Validasi session dan role
  S-->>A: Session valid
  A->>A: Validasi format driveId
  A->>D: Cari transaksi dengan attachmentDriveId
  D-->>A: Attachment terdaftar
  A->>G: Ambil metadata file private
  G-->>A: Nama, MIME type, ukuran
  A->>G: Ambil media dengan alt=media
  G-->>A: ReadableStream
  A-->>B: Stream file
~~~

### Proteksi endpoint

- Guest menerima 401 dari session guard.
- Role `member` menerima 403 untuk preview bukti.
- Preview bukti hanya dapat dilakukan oleh `pengurus` dan `admin`; kontrol preview tidak ditampilkan pada dashboard.
- Role yang tidak valid menerima 403.
- driveId dibatasi karakter alfanumerik, _ , dan -.
- File harus terdaftar pada tabel transactions.
- File yang tidak terdaftar mengembalikan 404.
- Metadata MIME type harus termasuk tipe attachment yang diizinkan.
- Ukuran metadata maksimal 10 MiB.
- Service account credential tidak pernah dikirim ke browser.

### Response security headers

Endpoint mengirim:

~~~http
Content-Type: application/pdf
Content-Disposition: inline; filename="attachment"
X-Content-Type-Options: nosniff
Cache-Control: private, no-store, max-age=0
Referrer-Policy: no-referrer
Content-Length: <file-size>
~~~

Cache-Control: no-store mencegah bukti transaksi disimpan sebagai cache browser atau cache service worker.

## Failure handling

| Tahap gagal | Perilaku |
| --- | --- |
| Validasi file | Request ditolak, Google Drive tidak dipanggil |
| Credential Google invalid | Upload gagal dengan error DRIVE_AUTH_FAILED |
| Upload Google gagal | Callback penyimpanan tidak dijalankan |
| Database insert gagal | cleanupAttachment menghapus file Drive |
| Cleanup gagal | Error ATTACHMENT_CLEANUP_FAILED dikembalikan |
| Download metadata gagal | Error DRIVE_READ_FAILED atau 404 |
| Session tidak valid | Request ditolak sebelum akses database/Drive |

Cleanup menganggap response 404 sebagai sukses karena file sudah tidak ada di Google Drive.

### Struktur error gabungan

Jika persistensi database gagal dan cleanup Drive berhasil, kembalikan error asli dari persistensi. Jika persistensi dan cleanup sama-sama gagal, service harus:

1. mempertahankan error persistensi sebagai penyebab utama;
2. menyimpan `cleanupError` dan `attachmentDriveId` pada konteks error server;
3. mencatat pekerjaan cleanup durable dengan status `pending` (atau fallback log operasional bila database tidak tersedia);
4. mengembalikan kode aplikasi `TRANSACTION_SAVE_AND_CLEANUP_FAILED` tanpa stack trace atau detail credential ke client.

Contoh konteks internal:

~~~ts
{
  code: 'TRANSACTION_SAVE_AND_CLEANUP_FAILED',
  originalError,
  cleanupError,
  attachmentDriveId,
  cleanupRequired: true
}
~~~

### Kontrak retry cleanup

Cleanup yang gagal harus dapat diproses ulang tanpa membuat transaksi baru. Setiap pekerjaan cleanup minimal membawa:

~~~text
driveFileId
status: pending | processing | completed | failed
retryCount
lastError
nextRetryAt
createdAt
updatedAt
~~~

Kontrak pemrosesan:

- `pending` siap diproses oleh worker atau reconciliation job;
- `processing` memiliki lease atau timeout agar dapat diambil kembali setelah worker crash;
- response delete `404` dianggap `completed`;
- error sementara dijadwalkan ulang dengan backoff dan menambah `retryCount`;
- error permanen menjadi `failed` dan memerlukan monitoring atau tindakan manual;
- pemrosesan bersifat idempotent: retry hanya menghapus `driveFileId` yang sama dan tidak mengubah transaksi sukses.

Implementasi menyimpan pekerjaan pada tabel `attachment_cleanup_jobs`. Worker dapat dijalankan dengan memanggil `reconcileAttachmentCleanup()` dari scheduler Nitro/cron. Worker mengambil lease lima menit, mengambil kembali pekerjaan lease yang kedaluwarsa, memakai backoff eksponensial sampai delapan percobaan, dan mengubah pekerjaan terminal menjadi `failed`. `DELETE` dengan respons `404` tetap diselesaikan oleh `cleanupAttachment`.

Pencatatan pekerjaan cleanup harus dilakukan setelah kegagalan utama. Jika database tidak tersedia, error tersebut wajib dicatat pada durable log atau queue eksternal agar tidak hilang.

## Batas transaksi lintas sistem

Google Drive dan SQLite adalah sistem berbeda. Keduanya tidak dapat dikunci dalam satu transaksi ACID.

Implementasi memakai pola kompensasi:

~~~text
upload Drive
  → simpan database
  → hapus Drive jika database gagal
~~~

Kontrak aplikasi:

- Operasi sukses hanya dikembalikan setelah upload Drive dan persist database berhasil.
- Kegagalan persist selalu mencoba cleanup file Drive.
- Kegagalan cleanup tidak disembunyikan.

Untuk production dengan kebutuhan recovery penuh, ATTACHMENT_CLEANUP_FAILED perlu dimasukkan ke retry queue atau reconciliation job. Job tersebut dapat mencoba penghapusan ulang berdasarkan driveId tanpa membuat transaksi baru.

## Testing

### Unit test

~~~bash
pnpm test
~~~

Unit test menggunakan mock fetch, sehingga tidak mengunggah ke Google Drive sungguhan. Skenario yang diuji:

- Upload berhasil.
- File kosong ditolak.
- Download private melalui metadata dan media endpoint.
- Error pembacaan file.
- Cleanup manual.
- Cleanup setelah database gagal.
- Error ketika cleanup gagal.

File test:

~~~text
tests/attachment-service.test.ts
~~~

### Integration test Google Drive

Integration test hanya berjalan jika diaktifkan secara eksplisit:

~~~bash
set -a
source .env
set +a
pnpm test:drive
~~~

Test tersebut mengunggah fixture PDF kecil dan menghapusnya kembali setelah selesai. Jalankan hanya pada folder Drive test yang terpisah dari folder production.

File test:

~~~text
tests/attachment-service.integration.test.ts
~~~

## Checklist implementasi transaksi

Sebelum Task 11 atau endpoint transaksi dirilis, pastikan:

- [ ] Route memvalidasi session dan role.
- [ ] Payload transaksi divalidasi dengan Zod.
- [ ] File divalidasi sebelum upload.
- [ ] Service transaksi memakai persistWithAttachment.
- [ ] attachmentDriveId dan attachmentUrl disimpan pada record yang sama dengan transaksi.
- [ ] Insert database gagal jika metadata attachment tidak tersedia.
- [ ] Cleanup diuji ketika insert database gagal.
- [ ] Tidak ada permission anyone pada file Drive.
- [ ] Endpoint download memeriksa session dan role.
- [ ] Endpoint hanya mengambil driveId yang terdaftar sebagai attachment transaksi.
- [ ] Response attachment menggunakan no-store.
- [ ] Error cleanup dimonitor dan memiliki prosedur retry.
- [ ] File lama yang masih memiliki permission public sudah direview dan dicabut aksesnya.

