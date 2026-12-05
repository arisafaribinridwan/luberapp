import { describe, expect, it } from 'vitest'
import { normalizeRecoveryInput } from '../server/validation/recovery'
import { normalizeRecoveryReversalInput } from '../server/validation/reversal'

const today = new Date().toISOString().slice(0, 10)
const attachment = { fileBase64: 'ZmlsZQ==', fileName: 'hibah.pdf', mimeType: 'application/pdf' }

describe('recovery validation', () => {
  it('menerima saldo awal, tiga tujuan hibah, dan alokasi tanpa hibah tunggal', () => {
    expect(normalizeRecoveryInput({ txType: 'SALDO_AWAL_DEFISIT', amount: 10_000, txDate: today, description: 'Defisit awal', meetingReference: 'Rapat 1' }).txType).toBe('SALDO_AWAL_DEFISIT')
    for (const fundPurpose of ['PENUTUPAN_DEFISIT', 'MODAL_PUTAR', 'OPERASIONAL'] as const) {
      expect(normalizeRecoveryInput({ txType: 'HIBAH_MASUK', amount: 10_000, txDate: today, description: 'Hibah', destinationAccount: 'kas-tunai', fundPurpose, attachment }).fundPurpose).toBe(fundPurpose)
    }
    expect(normalizeRecoveryInput({ txType: 'ALOKASI_HIBAH_PENUTUP_DEFISIT', amount: 5_000, txDate: today, description: 'Alokasi', meetingReference: 'Rapat 1' }).txType).toBe('ALOKASI_HIBAH_PENUTUP_DEFISIT')
  })

  it('menolak referensi rapat, bukti hibah, dan tanggal masa depan yang tidak valid', () => {
    expect(() => normalizeRecoveryInput({ txType: 'SALDO_AWAL_DEFISIT', amount: 1, txDate: today, description: 'Defisit', meetingReference: '' })).toThrow()
    expect(() => normalizeRecoveryInput({ txType: 'HIBAH_MASUK', amount: 1, txDate: today, description: 'Hibah', destinationAccount: 'kas-tunai', fundPurpose: 'OPERASIONAL' })).toThrow()
    expect(() => normalizeRecoveryInput({ txType: 'ALOKASI_HIBAH_PENUTUP_DEFISIT', amount: 1, txDate: '2999-01-01', description: 'Alokasi', meetingReference: 'Rapat 1' })).toThrow(/masa depan/)
  })

  it('menerima reversal beralasan dan menolak alasan kosong', () => {
    expect(normalizeRecoveryReversalInput({ originalTransactionId: 'tx-1', reversalReason: 'Koreksi nominal', txDate: today, description: 'Reversal' }).originalTransactionId).toBe('tx-1')
    expect(() => normalizeRecoveryReversalInput({ originalTransactionId: 'tx-1', reversalReason: '', txDate: today, description: 'Reversal' })).toThrow()
    expect(() => normalizeRecoveryReversalInput({ originalTransactionId: 'tx-1', reversalReason: 'Koreksi', txDate: '2020-02-31', description: 'Reversal' })).toThrow(/tidak valid/)
  })
})
