export type CashTransactionType = 'HIBAH_MASUK' | 'SIMPANAN_MASUK' | 'PENARIKAN_SIMPANAN' | 'PENCAIRAN_PINJAMAN' | 'ANGSURAN_PINJAMAN' | 'BEBAN_OPERASIONAL'
export type RecoveryTransactionType = 'SALDO_AWAL_DEFISIT' | 'ALOKASI_HIBAH_PENUTUP_DEFISIT'
export type TransactionType = CashTransactionType | RecoveryTransactionType | 'TRANSFER_ANTAR_REKENING'
export type FundPurpose = 'PENUTUPAN_DEFISIT' | 'MODAL_PUTAR' | 'OPERASIONAL'

export interface TransactionAttachmentInput {
  fileBase64: string
  fileName: string
  mimeType?: string
}

export interface CreateTransactionInput {
  txType: CashTransactionType
  amount: number
  txDate: string
  description: string
  memberId?: string
  destinationAccount?: string
  sourceAccount?: string
  fundPurpose?: FundPurpose
  attachment: TransactionAttachmentInput
}

export interface TransactionResult {
  id: string
  txType: TransactionType
  amount: number
  txDate: string
  description: string
  createdById: string
  attachmentUrl: string | null
}
