import { createError } from 'h3'
import { z, type ZodError } from 'zod'
import { MANUAL_ACCOUNT_STATUSES, type ManualAccountStatus } from '../database/schema/constants'
import {
  countManualAccountTransactions,
  deleteManualAccount,
  insertManualAccount,
  updateManualAccount
} from '../repositories/manual-account-repository'

const baseSchema = z.object({
  id: z.string().trim().min(2, 'Kode rekening wajib diisi').max(80),
  name: z.string().trim().min(2, 'Nama rekening wajib diisi').max(120),
  accountNumber: z.string().trim().max(80).optional().nullable().transform(value => value || null),
  holderName: z.string().trim().min(2, 'Pemilik rekening wajib diisi').max(120),
  status: z.enum(MANUAL_ACCOUNT_STATUSES).optional()
})

const updateSchema = baseSchema.omit({ id: true }).partial()

type ManualAccountInput = z.infer<typeof baseSchema>
type ManualAccountUpdate = z.infer<typeof updateSchema>

function validationError(error: ZodError) {
  const issue = error.issues[0]
  throw createError({ statusCode: 400, statusMessage: `${issue?.path.join('.') || 'data'}: ${issue?.message ?? 'tidak valid'}` })
}

function uniqueError(error: unknown): never | undefined {
  const source = error as { message?: string, cause?: unknown } | undefined
  if (/UNIQUE constraint failed/i.test(source?.message ?? '')) {
    throw createError({ statusCode: 409, statusMessage: 'Nama rekening sudah digunakan' })
  }
  if (source?.cause) return uniqueError(source.cause)
}

export function normalizeManualAccount(input: unknown): ManualAccountInput {
  const result = baseSchema.safeParse(input)
  if (!result.success) validationError(result.error)
  return result.data
}

export function normalizeManualAccountUpdate(input: unknown): ManualAccountUpdate {
  const result = updateSchema.safeParse(input)
  if (!result.success) validationError(result.error)
  return result.data
}

export async function createManualAccount(input: unknown, actorId: string) {
  const normalized = normalizeManualAccount(input)
  try {
    return await insertManualAccount({ ...normalized, createdById: actorId })
  } catch (error) {
    uniqueError(error)
    throw error
  }
}

export async function editManualAccount(id: string, input: unknown, actorId: string) {
  const normalized = normalizeManualAccountUpdate(input)
  try {
    const row = await updateManualAccount(id, { ...normalized, updatedById: actorId })
    if (!row) throw createError({ statusCode: 404, statusMessage: 'Rekening tidak ditemukan' })
    return row
  } catch (error) {
    uniqueError(error)
    throw error
  }
}

export async function removeManualAccount(id: string) {
  const historyCount = await countManualAccountTransactions(id)
  if (historyCount > 0) throw createError({ statusCode: 409, statusMessage: 'Rekening yang memiliki riwayat transaksi tidak dapat dihapus' })
  const row = await deleteManualAccount(id)
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Rekening tidak ditemukan' })
  return row
}

export type { ManualAccountStatus }
