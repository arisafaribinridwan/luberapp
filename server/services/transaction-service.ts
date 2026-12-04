import { createError } from 'h3'
import { cleanupAttachment, persistWithAttachment } from './attachment-service'
import { toPublicAttachmentError } from '../utils/attachment-errors'
import { createTransactionAtomic, validateTransactionBusiness } from '../repositories/transaction-repository'
import { normalizeTransactionInput } from '../validation/transaction'
import { enforceTransactionRateLimit, executeIdempotentTransaction, transactionFingerprint } from './transaction-redis-service'
import type { CreateTransactionInput } from '../../shared/types/transaction'

export async function createTransaction(input: unknown, actorId: string, idempotencyKey: string) {
  const normalizedKey = idempotencyKey.trim()
  if (!normalizedKey || normalizedKey.length > 200 || !/^[\x21-\x7E]+$/.test(normalizedKey)) throw createError({ statusCode: 400, statusMessage: 'Header Idempotency-Key wajib diisi' })
  const normalized = normalizeTransactionInput(input)
  await enforceTransactionRateLimit(actorId)
  const fingerprint = transactionFingerprint(normalized)

  return executeIdempotentTransaction(actorId, normalizedKey, fingerprint, async () => {
    try {
      await validateTransactionBusiness(normalized)
      return await persistWithAttachment(normalized.attachment, async (attachment) => {
        const result = await createTransactionAtomic(normalized as CreateTransactionInput, actorId, normalizedKey, fingerprint, attachment)
        if (result.attachmentUrl !== attachment.attachmentUrl) await cleanupAttachment(attachment.attachmentDriveId)
        return result
      })
    } catch (error) {
      if (error instanceof Error && 'code' in error && (error as { code?: unknown }).code === 'TRANSACTION_SAVE_AND_CLEANUP_FAILED') toPublicAttachmentError(error)
      throw error
    }
  })
}
