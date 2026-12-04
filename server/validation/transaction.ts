import { createError } from 'h3'
import { z, type ZodError } from 'zod'
import { FUND_PURPOSES } from '../database/schema/constants'
import type { CreateTransactionInput } from '../../shared/types/transaction'

const cashTypes = ['HIBAH_MASUK', 'SIMPANAN_MASUK', 'PENARIKAN_SIMPANAN', 'PENCAIRAN_PINJAMAN', 'ANGSURAN_PINJAMAN', 'BEBAN_OPERASIONAL'] as const

const amount = z.preprocess((value) => {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value)
  return value
}, z.number().int('Nominal harus berupa bilangan bulat').min(1).max(100_000_000))

const baseSchema = z.object({
  txType: z.enum(cashTypes),
  amount,
  txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berformat YYYY-MM-DD').refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Tanggal tidak valid').refine(value => value <= new Date().toISOString().slice(0, 10), 'Tanggal tidak boleh di masa depan'),
  description: z.string().trim().min(1, 'Keterangan wajib diisi').max(100, 'Keterangan maksimal 100 karakter'),
  memberId: z.string().trim().min(1).max(100).optional(),
  destinationAccount: z.string().trim().min(1).max(100).optional(),
  sourceAccount: z.string().trim().min(1).max(100).optional(),
  fundPurpose: z.enum(FUND_PURPOSES).optional(),
  attachment: z.object({
    fileBase64: z.string().min(1, 'Bukti transaksi wajib diunggah'),
    fileName: z.string().trim().min(1, 'Nama file bukti wajib diisi').max(255),
    mimeType: z.string().trim().max(100).optional()
  })
}).strict()

const destinationTypes = new Set(['HIBAH_MASUK', 'SIMPANAN_MASUK', 'ANGSURAN_PINJAMAN'])
const memberTypes = new Set(['SIMPANAN_MASUK', 'PENARIKAN_SIMPANAN', 'PENCAIRAN_PINJAMAN', 'ANGSURAN_PINJAMAN'])

export const createTransactionSchema = baseSchema.superRefine((value, context) => {
  if (destinationTypes.has(value.txType)) {
    if (!value.destinationAccount) context.addIssue({ code: 'custom', path: ['destinationAccount'], message: 'Rekening tujuan wajib diisi' })
    if (value.sourceAccount) context.addIssue({ code: 'custom', path: ['sourceAccount'], message: 'Rekening sumber tidak berlaku untuk tipe ini' })
  } else {
    if (!value.sourceAccount) context.addIssue({ code: 'custom', path: ['sourceAccount'], message: 'Rekening sumber wajib diisi' })
    if (value.destinationAccount) context.addIssue({ code: 'custom', path: ['destinationAccount'], message: 'Rekening tujuan tidak berlaku untuk tipe ini' })
  }

  if (memberTypes.has(value.txType) && !value.memberId) context.addIssue({ code: 'custom', path: ['memberId'], message: 'Anggota wajib dipilih' })
  if (!memberTypes.has(value.txType) && value.memberId) context.addIssue({ code: 'custom', path: ['memberId'], message: 'Anggota tidak berlaku untuk tipe ini' })
  if (value.txType === 'HIBAH_MASUK' && !value.fundPurpose) context.addIssue({ code: 'custom', path: ['fundPurpose'], message: 'Tujuan hibah wajib dipilih' })
  if (value.txType !== 'HIBAH_MASUK' && value.fundPurpose) context.addIssue({ code: 'custom', path: ['fundPurpose'], message: 'Tujuan hibah hanya berlaku untuk hibah masuk' })
})

export function normalizeTransactionInput(input: unknown): CreateTransactionInput {
  const result = createTransactionSchema.safeParse(input)
  if (!result.success) {
    const error: ZodError = result.error
    const issue = error.issues[0]
    throw createError({ statusCode: 400, statusMessage: `${issue?.path.join('.') || 'data'}: ${issue?.message ?? 'Data transaksi tidak valid'}` })
  }
  return result.data
}
