import type { FundPurpose, RecoveryTransactionType, TransactionAttachmentInput, TransactionResult } from './transaction'

export type RecoveryTransactionResult = TransactionResult & { txType: RecoveryTransactionType | 'HIBAH_MASUK' }

export interface OpeningDeficitInput {
  txType: 'SALDO_AWAL_DEFISIT'
  amount: number
  txDate: string
  description: string
  meetingReference: string
}

export interface GrantInput {
  txType: 'HIBAH_MASUK'
  amount: number
  txDate: string
  description: string
  destinationAccount: string
  fundPurpose: FundPurpose
  attachment: TransactionAttachmentInput
}

export interface GrantAllocationInput {
  txType: 'ALOKASI_HIBAH_PENUTUP_DEFISIT'
  amount: number
  txDate: string
  description: string
  meetingReference: string
  relatedTransactionId?: string
}

export interface RecoveryReversalInput {
  originalTransactionId: string
  reversalReason: string
  txDate: string
  description: string
  meetingReference?: string
  attachment?: TransactionAttachmentInput
}

export type RecoveryInput = OpeningDeficitInput | GrantInput | GrantAllocationInput

export interface RecoverySummary {
  initialDeficit: number
  coveredDeficit: number
  remainingDeficit: number
  remainingGrant: number
  deficitStatus: 'Defisit Tertutup' | 'Pemulihan Berjalan' | 'Belum Diatur'
}
