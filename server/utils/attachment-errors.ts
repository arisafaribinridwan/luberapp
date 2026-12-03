import { createError } from 'h3'

export const ATTACHMENT_ERROR_CODES = {
  transactionSaveAndCleanupFailed: 'TRANSACTION_SAVE_AND_CLEANUP_FAILED'
} as const

export type AttachmentErrorCode = typeof ATTACHMENT_ERROR_CODES[keyof typeof ATTACHMENT_ERROR_CODES]

export class TransactionSaveAndCleanupError extends Error {
  readonly code = ATTACHMENT_ERROR_CODES.transactionSaveAndCleanupFailed
  readonly cleanupRequired = true

  constructor(
    readonly originalError: unknown,
    readonly cleanupError: unknown,
    readonly attachmentDriveId: string
  ) {
    super('Transaksi gagal dan file bukti tidak dapat dibersihkan')
    this.name = 'TransactionSaveAndCleanupError'
  }
}

export function toPublicAttachmentError(error: unknown): never {
  if (error instanceof TransactionSaveAndCleanupError) {
    throw createError({
      statusCode: 502,
      statusMessage: error.message,
      data: { code: error.code, cleanupRequired: true }
    })
  }

  throw error
}
