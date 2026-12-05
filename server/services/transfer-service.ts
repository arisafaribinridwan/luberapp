import { createError } from 'h3'
import { cleanupAttachment, persistWithAttachment } from './attachment-service'
import { createTransferAtomic } from '../repositories/transfer-repository'
import { enforceTransactionRateLimit, executeIdempotentTransaction, transactionFingerprint } from './transaction-redis-service'
import { normalizeTransferInput } from '../validation/transfer'
import type { CreateTransferInput } from '../../shared/types/transfer'

export async function createTransfer(input: unknown, actorId: string, idempotencyKey: string) {
  const normalizedKey = idempotencyKey.trim()
  if (!normalizedKey || normalizedKey.length > 200 || !/^[\x21-\x7E]+$/.test(normalizedKey)) throw createError({ statusCode: 400, statusMessage: 'Header Idempotency-Key wajib diisi' })
  const normalized = normalizeTransferInput(input)
  await enforceTransactionRateLimit(actorId)
  const fingerprint = transactionFingerprint(normalized)

  return executeIdempotentTransaction(actorId, normalizedKey, fingerprint, async () => persistWithAttachment(normalized.attachment, async (attachment) => {
    const result = await createTransferAtomic(normalized as CreateTransferInput, actorId, normalizedKey, fingerprint, attachment)
    if (result.attachmentUrl !== attachment.attachmentUrl) await cleanupAttachment(attachment.attachmentDriveId)
    return result
  }))
}
