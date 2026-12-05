import type { TransactionAttachmentInput } from './transaction'

export interface CreateTransferInput {
  sourceAccount: string
  destinationAccount: string
  amount: number
  txDate: string
  description: string
  attachment: TransactionAttachmentInput
}

export interface TransferResult {
  transactionId: string
  sourceAccount: string
  destinationAccount: string
  amount: number
  txDate: string
  description: string
  attachmentUrl: string
  createdById: string
  createdAt: string
}
