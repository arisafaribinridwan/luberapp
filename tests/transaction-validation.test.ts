import { describe, expect, it } from 'vitest'
import { normalizeTransactionInput } from '../server/validation/transaction'

const attachment = { fileBase64: 'ZmlsZQ==', fileName: 'bukti.pdf', mimeType: 'application/pdf' }
const today = new Date().toISOString().slice(0, 10)

describe('transaction validation', () => {
  it('menerima enam tipe dengan matriks field yang benar', () => {
    const inputs = [
      { txType: 'HIBAH_MASUK', memberId: undefined, destinationAccount: 'REK-01', fundPurpose: 'OPERASIONAL' },
      { txType: 'SIMPANAN_MASUK', memberId: 'MBR-01', destinationAccount: 'REK-01' },
      { txType: 'PENARIKAN_SIMPANAN', memberId: 'MBR-01', sourceAccount: 'REK-01' },
      { txType: 'PENCAIRAN_PINJAMAN', memberId: 'MBR-01', sourceAccount: 'REK-01' },
      { txType: 'ANGSURAN_PINJAMAN', memberId: 'MBR-01', destinationAccount: 'REK-01' },
      { txType: 'BEBAN_OPERASIONAL', sourceAccount: 'REK-01' }
    ] as const

    for (const input of inputs) {
      expect(normalizeTransactionInput({ ...input, amount: 1000, txDate: today, description: 'Transaksi', attachment })).toMatchObject(input)
    }
  })

  it('menolak field yang tidak sesuai arah transaksi', () => {
    expect(() => normalizeTransactionInput({
      txType: 'SIMPANAN_MASUK', amount: 1000, txDate: today, description: 'Transaksi',
      memberId: 'MBR-01', sourceAccount: 'REK-01', attachment
    })).toThrow(/Rekening tujuan wajib diisi/)
  })

  it('menolak nominal, keterangan, tanggal, dan bukti yang tidak valid', () => {
    expect(() => normalizeTransactionInput({ txType: 'HIBAH_MASUK', amount: 0, txDate: today, description: '', destinationAccount: 'REK-01', fundPurpose: 'OPERASIONAL', attachment })).toThrow()
    expect(() => normalizeTransactionInput({ txType: 'HIBAH_MASUK', amount: 1, txDate: '2999-01-01', description: 'Transaksi', destinationAccount: 'REK-01', fundPurpose: 'OPERASIONAL', attachment })).toThrow(/masa depan/)
    expect(() => normalizeTransactionInput({ txType: 'HIBAH_MASUK', amount: 1, txDate: today, description: 'Transaksi', destinationAccount: 'REK-01', fundPurpose: 'OPERASIONAL', attachment: { ...attachment, fileBase64: '' } })).toThrow(/Bukti transaksi wajib/)
  })
})
