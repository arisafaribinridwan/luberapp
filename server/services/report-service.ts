import type { SummaryResponse, TransactionFeedItem } from '../../shared/types/report'
import type { TransactionType } from '../../shared/types/transaction'
import { getMemberBalances, getSummary, listTransactionFeed, type FeedFilters } from '../repositories/report-repository'

export async function readSummary(): Promise<SummaryResponse> {
  const row = await getSummary()
  const defisitAwal = Math.max(0, Number(row?.defisitAwal ?? 0))
  const defisitTertutup = Math.max(0, Number(row?.defisitTertutup ?? 0))
  const sisaDefisit = Math.max(0, defisitAwal - defisitTertutup)
  return { kasUtama: Number(row?.kasUtama ?? 0), totalPiutang: Number(row?.totalPiutang ?? 0), totalModalHibah: Number(row?.totalModalHibah ?? 0), defisitAwal, defisitTertutup, sisaDefisit, sisaHibah: Math.max(0, Number(row?.sisaHibah ?? 0)), recoveryStatus: defisitAwal === 0 ? 'BELUM_DIATUR' : sisaDefisit > 0 ? 'AKTIF' : 'TERTUTUP' }
}

export async function readTransactionFeed(filters: FeedFilters) {
  const result = await listTransactionFeed(filters)
  const items: TransactionFeedItem[] = result.rows.map(row => ({ id: row.id, txDate: row.txDate, txType: row.txType as TransactionType, amount: row.amount, description: row.description, member: row.memberId ? { id: row.memberId, name: row.memberName ?? '' } : null, sourceAccount: row.sourceId ? { id: row.sourceId, name: row.sourceName ?? '' } : null, destinationAccount: row.destinationId ? { id: row.destinationId, name: row.destinationName ?? '' } : null, actor: row.actorId ? { id: row.actorId, name: row.actorName ?? '' } : null, createdAt: new Date(row.createdAt).toISOString(), attachmentUrl: row.attachmentUrl ? `/api/attachments/${row.attachmentUrl.split('/').pop()}` : null }))
  return { items, page: filters.page, limit: filters.limit, total: result.total, totalPages: Math.max(1, Math.ceil(result.total / filters.limit)) }
}

export async function readMemberMutation(memberRow: { id: string, name: string, status: 'ACTIVE' | 'INACTIVE' }, filters: FeedFilters) {
  const [balances, feed] = await Promise.all([getMemberBalances(memberRow.id), readTransactionFeed({ ...filters, memberId: memberRow.id })])
  return { member: memberRow, netSavings: balances.totalSimpananBersih, remainingReceivable: balances.sisaPiutang, transactions: feed.items, page: feed.page, limit: feed.limit, total: feed.total, totalPages: feed.totalPages }
}
