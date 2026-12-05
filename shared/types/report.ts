import type { TransactionType } from './transaction'

export type RecoveryStatus = 'BELUM_DIATUR' | 'AKTIF' | 'TERTUTUP'
export type SummaryResponse = {
  kasUtama: number
  totalPiutang: number
  totalModalHibah: number
  defisitAwal: number
  defisitTertutup: number
  sisaDefisit: number
  sisaHibah: number
  recoveryStatus: RecoveryStatus
}

export type TransactionFeedItem = {
  id: string
  txDate: string
  txType: TransactionType
  amount: number
  description: string
  member: { id: string, name: string } | null
  sourceAccount: { id: string, name: string } | null
  destinationAccount: { id: string, name: string } | null
  actor: { id: string, name: string } | null
  createdAt: string
  attachmentUrl: string | null
}

export type TransactionFeedResponse = { items: TransactionFeedItem[], page: number, limit: number, total: number, totalPages: number }
