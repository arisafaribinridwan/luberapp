import { createError } from 'h3'
import { cleanupAttachment, persistWithAttachment } from './attachment-service'
import { toPublicAttachmentError } from '../utils/attachment-errors'
import { createRecoveryAtomic, createRecoveryReversalAtomic } from '../repositories/recovery-repository'
import { normalizeRecoveryInput } from '../validation/recovery'
import { normalizeRecoveryReversalInput } from '../validation/reversal'
import { enforceTransactionRateLimit, executeIdempotentTransaction, transactionFingerprint } from './transaction-redis-service'
import { recordAuditEvent } from './audit-log-service'

function validateKey(value: string): string {
  const key = value.trim()
  if (!key || key.length > 200 || !/^[\x21-\x7E]+$/.test(key)) throw createError({ statusCode: 400, statusMessage: 'Header Idempotency-Key wajib diisi' })
  return key
}

export async function createRecovery(input: unknown, actorId: string, idempotencyKey: string) {
  const key = validateKey(idempotencyKey)
  const normalized = normalizeRecoveryInput(input)
  await enforceTransactionRateLimit(actorId)
  const fingerprint = transactionFingerprint(normalized)

  return executeIdempotentTransaction(actorId, key, fingerprint, async () => {
    try {
      if (normalized.txType === 'HIBAH_MASUK') {
        return await persistWithAttachment(normalized.attachment, async (attachment) => {
          const result = await createRecoveryAtomic(normalized, actorId, key, fingerprint, attachment)
          if (result.attachmentUrl !== attachment.attachmentUrl) await cleanupAttachment(attachment.attachmentDriveId)
          return result
        })
      }
      return await createRecoveryAtomic(normalized, actorId, key, fingerprint)
    } catch (error) {
      if (error instanceof Error && 'code' in error && (error as { code?: unknown }).code === 'TRANSACTION_SAVE_AND_CLEANUP_FAILED') toPublicAttachmentError(error)
      void recordAuditEvent({ eventType: 'ACTION_REJECTED', summary: 'Recovery ditolak', actorId, metadata: { txType: normalized.txType, code: error instanceof Error && 'statusCode' in error ? (error as { data?: { code?: unknown } }).data?.code : undefined } }).catch(() => {})
      throw error
    }
  })
}

export async function reverseRecovery(input: unknown, actorId: string, idempotencyKey: string) {
  const key = validateKey(idempotencyKey)
  const normalized = normalizeRecoveryReversalInput(input)
  await enforceTransactionRateLimit(actorId)
  const fingerprint = transactionFingerprint(normalized)
  return executeIdempotentTransaction(actorId, key, fingerprint, async () => {
    if (normalized.attachment) {
      return persistWithAttachment(normalized.attachment, async (attachment) => {
        const result = await createRecoveryReversalAtomic(normalized, actorId, key, fingerprint, attachment)
        if (result.attachmentUrl !== attachment.attachmentUrl) await cleanupAttachment(attachment.attachmentDriveId)
        return result
      })
    }
    return createRecoveryReversalAtomic(normalized, actorId, key, fingerprint)
  })
}
