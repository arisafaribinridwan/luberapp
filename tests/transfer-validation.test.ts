import { describe, expect, it } from 'vitest'
import { normalizeTransferInput } from '../server/validation/transfer'

const attachment = { fileBase64: 'aGVsbG8=', fileName: 'transfer.txt', mimeType: 'text/plain' }
const base = { sourceAccount: 'source', destinationAccount: 'destination', amount: 1000, txDate: new Date().toISOString().slice(0, 10), description: 'Transfer kas', attachment }

describe('transfer validation', () => {
  it('normalizes a valid transfer', () => expect(normalizeTransferInput(base)).toMatchObject(base))
  it('rejects the same account', () => expect(() => normalizeTransferInput({ ...base, destinationAccount: base.sourceAccount })).toThrow(/berbeda/))
  it('rejects a future date', () => expect(() => normalizeTransferInput({ ...base, txDate: '2999-01-01' })).toThrow(/masa depan/))
  it('rejects an invalid amount', () => expect(() => normalizeTransferInput({ ...base, amount: 0 })).toThrow())
})
