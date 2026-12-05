# Latest Task: Task 14 — Authenticated Read API dan Laporan

**Status validasi:** Siap diimplementasikan

**Tanggal validasi:** 2026-12-05

Dokumen ini adalah sumber kebenaran implementasi Task 14. Task ini hanya membuat atau merapikan endpoint baca dan layer laporan. Tidak ada endpoint mutasi baru di Task 14.

## 1. Tujuan

Sediakan API baca yang hanya dapat digunakan setelah login untuk:

1. ringkasan dashboard dan pemulihan kas;
2. feed transaksi komunitas;
3. daftar anggota dan profil/mutasi anggota;
4. daftar rekening manual untuk admin.

Setiap response harus berupa DTO yang aman untuk role pemanggil. Jangan mengirim password, token, nomor telepon pada lookup, isi lampiran, `debitAccount`, `creditAccount`, atau metadata database yang tidak diperlukan UI.

## 2. Keputusan produk yang sudah disetujui

| Area | Keputusan |
| --- | --- |
| Path dashboard, transaksi, anggota | Pertahankan namespace `/api/public/*` untuk kompatibilitas. Semua path ini tetap authenticated dan tidak public secara akses. |
| Feed transaksi | Semua user yang login (`member`, `pengurus`, `admin`) dapat melihat feed transaksi komunitas secara read-only. |
| Hubungan akun dan anggota | Gunakan `members.userId` yang sudah ada. Jangan mencocokkan berdasarkan email. Jika `member` tidak memiliki `members.userId` yang cocok, endpoint profil/mutasi mengembalikan `404`. |
| Daftar anggota | `pengurus` dan `admin` dapat mencari anggota aktif. `member` hanya menerima record dirinya sendiri. Lookup tidak mengembalikan nomor telepon. |
| Rekening manual | Hanya `admin` yang dapat membaca endpoint rekening manual. `member` dan `pengurus` menerima `403`. Admin menerima nomor rekening sesuai data tersimpan. |
| Pagination | Gunakan offset `page` dan `limit`, default `page=1`, default `limit=20`, maksimum `limit=100`, dan response menyertakan `total` serta `totalPages`. |
| Nilai uang | Semua nominal dikirim sebagai integer Rupiah. Formatting Rupiah dilakukan client. |
| Bukti transaksi | DTO mengembalikan URL endpoint aplikasi yang terproteksi session: `/api/attachments/:driveId`. Jangan mengembalikan URL Google Drive langsung. |
| Status pemulihan | Gunakan enum API `BELUM_DIATUR`, `AKTIF`, atau `TERTUTUP`. `AKTIF` berarti sisa defisit lebih dari nol; `TERTUTUP` hanya jika defisit sudah dikonfigurasi dan sisa defisit sama dengan nol. |
| Filter feed | Feed menerima `from`, `to`, `txType`, dan `memberId`. Tanpa `from` dan `to`, gunakan 30 hari kalender terakhir termasuk hari ini. |

## 3. Endpoint dan kontrak akses

Semua endpoint di bawah wajib menjalankan `requireUserSession(event)` **sebelum** membaca query atau database. Gunakan `requireRole(event, ...)` setelah session tersedia jika endpoint memiliki pembatasan role. Response baca menggunakan `Cache-Control: private, no-store`.

### 3.1 `GET /api/public/summary`

Role: `member`, `pengurus`, `admin`.

Mengembalikan satu object berikut. Semua field nominal adalah integer Rupiah.

```ts
type SummaryResponse = {
  kasUtama: number
  totalPiutang: number
  totalModalHibah: number
  defisitAwal: number
  defisitTertutup: number
  sisaDefisit: number
  sisaHibah: number
  recoveryStatus: 'BELUM_DIATUR' | 'AKTIF' | 'TERTUTUP'
}
```

Rumus jurnal:

- `kasUtama` = total debit akun `1-1001` dikurangi total kredit akun `1-1001`.
- `totalPiutang` = total debit akun `1-1002` dikurangi total kredit akun `1-1002`.
- `totalModalHibah` = total kredit akun `3-1001` dikurangi total debit akun `3-1001`.
- `defisitAwal` = nilai bersih transaksi `SALDO_AWAL_DEFISIT` dan reversal terkait pada akun `3-1002` sisi debit.
- `defisitTertutup` = nilai bersih transaksi `ALOKASI_HIBAH_PENUTUP_DEFISIT` dan reversal terkait pada akun `3-1002` sisi kredit.
- `sisaDefisit` = `max(0, defisitAwal - defisitTertutup)`.
- `sisaHibah` = saldo bersih akun `3-1001` setelah seluruh alokasi dan reversal.

Jika belum ada `SALDO_AWAL_DEFISIT`, status adalah `BELUM_DIATUR`. Jika sudah ada dan `sisaDefisit > 0`, status adalah `AKTIF`; jika `sisaDefisit === 0`, status adalah `TERTUTUP`.

### 3.2 `GET /api/public/transactions`

Role: `member`, `pengurus`, `admin`. Semua role melihat feed komunitas yang sama.

Query Zod:

```ts
{
  page?: number // integer >= 1, default 1
  limit?: number // integer 1..100, default 20
  from?: string // YYYY-MM-DD
  to?: string // YYYY-MM-DD
  txType?: TransactionType
  memberId?: string
}
```

Aturan query:

- `from` dan `to` bersifat inclusive dan harus berupa tanggal ISO `YYYY-MM-DD`.
- Jika keduanya tidak dikirim, gunakan rentang 30 hari kalender terakhir termasuk hari ini.
- Jika hanya salah satu dikirim, sisi lainnya tidak dibatasi.
- Jika `from > to`, kembalikan `400`.
- Urutkan stabil dari terbaru: `txDate DESC`, lalu `createdAt DESC`, lalu `id DESC`.
- Response dataset kosong tetap `200` dengan `items: []` dan metadata pagination normal.

DTO item hanya berisi field aman berikut:

```ts
type TransactionFeedItem = {
  id: string
  txDate: string
  txType: TransactionType
  amount: number
  description: string
  member: { id: string; name: string } | null
  sourceAccount: { id: string; name: string } | null
  destinationAccount: { id: string; name: string } | null
  actor: { id: string; name: string } | null
  createdAt: string
  attachmentUrl: string | null
}

type TransactionFeedResponse = {
  items: TransactionFeedItem[]
  page: number
  limit: number
  total: number
  totalPages: number
}
```

`attachmentUrl` bernilai `null` jika tidak ada attachment. Jika ada, nilainya adalah URL aplikasi `/api/attachments/:driveId`; endpoint attachment melakukan pemeriksaan session sendiri.

### 3.3 `GET /api/public/members`

Role: `member`, `pengurus`, `admin`.

Query untuk `pengurus` dan `admin`:

```ts
{
  q?: string // pencarian nama atau ID, trim, maksimal 80 karakter
  page?: number // default 1
  limit?: number // default 20, maksimum 100
}
```

Hanya anggota `ACTIVE` yang ditampilkan pada daftar/lookup. `q` kosong berarti daftar aktif terurut `name ASC`, lalu `id ASC`. DTO daftar hanya `id`, `name`, dan `status`; jangan kirim `phone`.

Untuk `member`, server mengabaikan `q` dan membatasi hasil ke baris `members.userId === session.user.id`. Jangan mempercayai `memberId` atau filter dari client untuk melewati pembatasan ini.

Response memakai bentuk pagination yang sama dengan feed:

```ts
type MemberListResponse = {
  items: Array<{ id: string; name: string; status: 'ACTIVE' | 'INACTIVE' }>
  page: number
  limit: number
  total: number
  totalPages: number
}
```

### 3.4 `GET /api/public/members/:id`

Role: `member`, `pengurus`, `admin`.

- `member` hanya boleh meminta `:id` yang sama dengan `members.userId === session.user.id`; permintaan ke anggota lain mengembalikan `403` atau `404` tanpa membocorkan keberadaan record.
- `pengurus` dan `admin` boleh meminta profil anggota mana pun berdasarkan ID.
- Profil tidak mengembalikan nomor telepon atau data login.
- Endpoint mengembalikan profil ringkas dan mutasi anggota dalam response terstruktur.

```ts
type MemberMutationResponse = {
  member: { id: string; name: string; status: 'ACTIVE' | 'INACTIVE' }
  totalSimpananBersih: number
  sisaPiutang: number
  transactions: TransactionFeedItem[]
  page: number
  limit: number
  total: number
  totalPages: number
}
```

Rumus mutasi:

- `totalSimpananBersih` = total `SIMPANAN_MASUK` dikurangi total `PENARIKAN_SIMPANAN` untuk `memberId` tersebut.
- `sisaPiutang` = total `PENCAIRAN_PINJAMAN` dikurangi total `ANGSURAN_PINJAMAN` untuk `memberId` tersebut.
- Transaksi tanpa `memberId` tidak masuk ke dua saldo anggota.
- Gunakan pagination yang sama (`page`, `limit`, default 20, maksimum 100) untuk `transactions`.

### 3.5 `GET /api/admin/manual-accounts`

Role: `admin` saja. Path admin yang sudah ada dipertahankan.

Query: `q`, `status`, `page`, dan `limit`, dengan `page`/`limit` mengikuti aturan pagination Task 14. `q` mencari ID, nama, atau pemilik rekening. Admin dapat melihat rekening `ACTIVE` dan `INACTIVE` untuk kebutuhan audit.

DTO mengembalikan `id`, `name`, `accountNumber`, `holderName`, `status`, `createdAt`, dan `updatedAt`. `member` dan `pengurus` menerima `403`; jangan membuat endpoint publik untuk rekening manual.

## 4. Arsitektur implementasi wajib

Gunakan alur:

```text
API route (session + role + Zod query)
  → report/member service (aturan akses dan perhitungan)
  → repository (query Drizzle)
  → DTO shared
```

- Route tidak boleh berisi query Drizzle atau rumus laporan yang kompleks.
- Gunakan repository terpisah atau method terpisah untuk summary, feed, member lookup, member mutation, dan manual account list.
- Semua query memakai Drizzle query builder; jangan memakai SQL string mentah.
- Tipe internal database tetap di `server/types/`.
- DTO dan tipe query yang dipakai client/server berada di `shared/types/`.
- `shared/types/` tidak boleh mengimpor tipe dari `server/`. Jika constants domain diperlukan client, pindahkan constant aman ke `shared/` atau definisikan tipe DTO bersama tanpa membocorkan schema server.
- Error query invalid adalah `400`, session tidak ada/kedaluwarsa adalah `401`, role tidak berwenang adalah `403`, dan anggota tidak ditemukan adalah `404`.
- Jangan memasukkan password, token, nomor telepon lookup, isi file, `debitAccount`, atau `creditAccount` ke response atau log.

## 5. Acceptance criteria

- [ ] Semua endpoint Task 14 memanggil `requireUserSession` sebelum query.
- [ ] Role matrix diterapkan di server: summary/feed untuk semua role; daftar anggota dibatasi sesuai role; detail member milik sendiri untuk `member`; rekening manual admin-only.
- [ ] Summary mengembalikan tujuh nominal/status sesuai rumus jurnal dan menangani `BELUM_DIATUR`, `AKTIF`, serta `TERTUTUP`.
- [ ] Feed memiliki pagination offset, default tanggal 30 hari, filter `from`/`to`/`txType`/`memberId`, urutan stabil terbaru, dan DTO tanpa field sensitif.
- [ ] Link attachment memakai endpoint aplikasi terproteksi, bukan URL Google Drive langsung.
- [ ] Lookup anggota hanya menampilkan anggota aktif dan tidak mengembalikan nomor telepon.
- [ ] Mutasi anggota menghitung simpanan bersih dan sisa piutang dengan filter `memberId` yang benar.
- [ ] Rekening manual hanya dapat dibaca admin dan mendukung pagination/filter yang telah ditetapkan.
- [ ] Semua nominal response berupa integer Rupiah, bukan string terformat.
- [ ] Tidak ada route Task 14 yang mengakses Drizzle langsung; route memanggil service/repository.
- [ ] DTO bersama tidak mengimpor tipe dari `server/`.

## 6. Verification checklist

1. Jalankan typecheck, lint, dan test yang tersedia.
2. Dengan fixture jurnal normal, cocokkan seluruh rumus summary secara manual.
3. Uji fixture defisit: belum diatur, masih aktif, tepat tertutup, alokasi tidak melebihi batas, dan reversal.
4. Uji fixture transaksi: cash in, cash out, hibah, pinjaman, simpanan, transfer, serta transaksi tanpa anggota.
5. Uji role `member`, `pengurus`, dan `admin` untuk setiap endpoint; pastikan guest mendapat `401` dan role yang tidak sesuai mendapat `403`.
6. Uji `member` tidak dapat membaca profil/mutasi anggota lain meskipun mengubah path atau query.
7. Uji pagination halaman pertama, halaman terakhir, dataset kosong, `limit=100`, dan `limit` di atas 100.
8. Uji tanggal default 30 hari, `from`/`to`, `from > to`, filter tipe, dan filter anggota.
9. Uji response feed dan member mutation tidak memiliki password, token, phone, isi attachment, COA mentah, atau URL Google Drive langsung.
10. Uji transfer tidak mengubah total `kasUtama`, tetapi tetap muncul di feed dengan rekening sumber/tujuan yang aman.

## 7. File yang kemungkinan disentuh

`server/api/public/summary.get.ts`, route `server/api/public/transactions/*`, route `server/api/public/members/*`, `server/api/admin/manual-accounts/index.get.ts`, `server/services/report-service.ts`, `server/repositories/report-repository.ts`, `server/repositories/member-repository.ts`, `shared/types/report.ts`, `shared/types/member.ts`, `shared/types/transaction.ts`, serta test repository/service/API yang relevan.

Jangan membuat endpoint mutation baru dalam Task 14 dan jangan melakukan refactor file yang tidak diperlukan oleh kontrak ini.
