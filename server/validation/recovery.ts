import { createError } from 'h3'
import { z, type ZodError } from 'zod'
import { FUND_PURPOSES } from '../database/schema/constants'
import type { RecoveryInput } from '../../shared/types/recovery'

const amount = z.preprocess((value) => {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value)
  return value
}, z.number().int('Nominal harus berupa bilangan bulat').min(1).max(100_000_000))

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berformat YYYY-MM-DD').refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}, 'Tanggal tidak valid').refine(value => value <= new Date().toISOString().slice(0, 10), 'Tanggal tidak boleh di masa depan')

const description = z.string().trim().min(1, 'Keterangan wajib diisi').max(100, 'Keterangan maksimal 100 karakter')
const meetingReference = z.string().trim().min(1, 'Referensi rapat wajib diisi').max(200, 'Referensi rapat maksimal 200 karakter')
const attachment = z.object({
  fileBase64: z.string().min(1, 'Bukti transaksi wajib diunggah'),
  fileName: z.string().trim().min(1, 'Nama file bukti wajib diisi').max(255),
  mimeType: z.string().trim().max(100).optional()
}).strict()

const openingSchema = z.object({
  txType: z.literal('SALDO_AWAL_DEFISIT'), amount, txDate: date, description, meetingReference
}).strict()

const grantSchema = z.object({
  txType: z.literal('HIBAH_MASUK'), amount, txDate: date, description,
  destinationAccount: z.string().trim().min(1, 'Rekening tujuan wajib diisi').max(100),
  fundPurpose: z.enum(FUND_PURPOSES), attachment
}).strict()

const allocationSchema = z.object({
  txType: z.literal('ALOKASI_HIBAH_PENUTUP_DEFISIT'), amount, txDate: date, description,
  meetingReference,
  relatedTransactionId: z.string().trim().min(1).max(100).optional()
}).strict()

export const recoverySchema = z.discriminatedUnion('txType', [openingSchema, grantSchema, allocationSchema])

export function normalizeRecoveryInput(input: unknown): RecoveryInput {
  const result = recoverySchema.safeParse(input)
  if (!result.success) {
    const error: ZodError = result.error
    const issue = error.issues[0]
    throw createError({ statusCode: 400, statusMessage: `${issue?.path.join('.') || 'data'}: ${issue?.message ?? 'Data recovery tidak valid'}` })
  }
  return result.data
}
