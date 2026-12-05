import { createError } from 'h3'
import { z, type ZodError } from 'zod'
import type { RecoveryReversalInput } from '../../shared/types/recovery'

const schema = z.object({
  originalTransactionId: z.string().trim().min(1).max(100),
  reversalReason: z.string().trim().min(1, 'Alasan koreksi wajib diisi').max(200),
  txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berformat YYYY-MM-DD').refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Tanggal tidak valid').refine(value => value <= new Date().toISOString().slice(0, 10), 'Tanggal tidak boleh di masa depan'),
  description: z.string().trim().min(1, 'Keterangan wajib diisi').max(100),
  meetingReference: z.string().trim().min(1).max(200).optional(),
  attachment: z.object({
    fileBase64: z.string().min(1, 'Bukti transaksi wajib diunggah'),
    fileName: z.string().trim().min(1, 'Nama file bukti wajib diisi').max(255),
    mimeType: z.string().trim().max(100).optional()
  }).strict().optional()
}).strict()

export function normalizeRecoveryReversalInput(input: unknown): RecoveryReversalInput {
  const result = schema.safeParse(input)
  if (!result.success) {
    const error: ZodError = result.error
    const issue = error.issues[0]
    throw createError({ statusCode: 400, statusMessage: `${issue?.path.join('.') || 'data'}: ${issue?.message ?? 'Data reversal tidak valid'}` })
  }
  return result.data
}
