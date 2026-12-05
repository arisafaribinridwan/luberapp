import { createError } from 'h3'
import { z, type ZodError } from 'zod'
import type { CreateTransferInput } from '../../shared/types/transfer'

const transferSchema = z.object({
  sourceAccount: z.string().trim().min(1, 'Rekening sumber wajib diisi').max(100),
  destinationAccount: z.string().trim().min(1, 'Rekening tujuan wajib diisi').max(100),
  amount: z.preprocess(value => typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value, z.number().int('Nominal harus berupa bilangan bulat').min(1).max(100_000_000)),
  txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berformat YYYY-MM-DD').refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Tanggal tidak valid').refine(value => value <= new Date().toISOString().slice(0, 10), 'Tanggal tidak boleh di masa depan'),
  description: z.string().trim().min(1, 'Keterangan wajib diisi').max(100, 'Keterangan maksimal 100 karakter'),
  attachment: z.object({
    fileBase64: z.string().min(1, 'Bukti transfer wajib diunggah'),
    fileName: z.string().trim().min(1, 'Nama file bukti wajib diisi').max(255),
    mimeType: z.string().trim().max(100).optional()
  })
}).strict().superRefine((value, context) => {
  if (value.sourceAccount === value.destinationAccount) {
    context.addIssue({ code: 'custom', path: ['destinationAccount'], message: 'Rekening asal dan tujuan harus berbeda' })
  }
})

export function normalizeTransferInput(input: unknown): CreateTransferInput {
  const result = transferSchema.safeParse(input)
  if (!result.success) {
    const error: ZodError = result.error
    const issue = error.issues[0]
    throw createError({ statusCode: 400, statusMessage: `${issue?.path.join('.') || 'data'}: ${issue?.message ?? 'Data transfer tidak valid'}` })
  }
  return result.data
}
