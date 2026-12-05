import { and, count, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import { db } from '../database'
import { COA_ACCOUNTS, manualAccount, member, transaction, user } from '../database/schema'
import type { TransactionType } from '../../shared/types/transaction'

export type FeedFilters = { page: number, limit: number, from?: string, to?: string, txType?: TransactionType, memberId?: string }

export async function getSummary() {
  const [row] = await db.select({
    kasUtama: sql<number>`coalesce(sum(case when ${transaction.debitAccount} = ${COA_ACCOUNTS.CASH_AND_BANK} then ${transaction.amount} when ${transaction.creditAccount} = ${COA_ACCOUNTS.CASH_AND_BANK} then -${transaction.amount} else 0 end), 0)`,
    totalPiutang: sql<number>`coalesce(sum(case when ${transaction.debitAccount} = ${COA_ACCOUNTS.LOAN_RECEIVABLE} then ${transaction.amount} when ${transaction.creditAccount} = ${COA_ACCOUNTS.LOAN_RECEIVABLE} then -${transaction.amount} else 0 end), 0)`,
    totalModalHibah: sql<number>`coalesce(sum(case when ${transaction.creditAccount} = ${COA_ACCOUNTS.GRANT_CAPITAL} then ${transaction.amount} when ${transaction.debitAccount} = ${COA_ACCOUNTS.GRANT_CAPITAL} then -${transaction.amount} else 0 end), 0)`,
    defisitAwal: sql<number>`coalesce(sum(case when ${transaction.txType} = 'SALDO_AWAL_DEFISIT' and ${transaction.debitAccount} = ${COA_ACCOUNTS.CASH_DEFICIT} then ${transaction.amount} when ${transaction.txType} = 'SALDO_AWAL_DEFISIT' and ${transaction.creditAccount} = ${COA_ACCOUNTS.CASH_DEFICIT} then -${transaction.amount} else 0 end), 0)`,
    defisitTertutup: sql<number>`coalesce(sum(case when ${transaction.txType} = 'ALOKASI_HIBAH_PENUTUP_DEFISIT' and ${transaction.creditAccount} = ${COA_ACCOUNTS.CASH_DEFICIT} then ${transaction.amount} when ${transaction.txType} = 'ALOKASI_HIBAH_PENUTUP_DEFISIT' and ${transaction.debitAccount} = ${COA_ACCOUNTS.CASH_DEFICIT} then -${transaction.amount} else 0 end), 0)`,
    sisaHibah: sql<number>`coalesce(sum(case when ${transaction.creditAccount} = ${COA_ACCOUNTS.GRANT_CAPITAL} then ${transaction.amount} when ${transaction.debitAccount} = ${COA_ACCOUNTS.GRANT_CAPITAL} then -${transaction.amount} else 0 end), 0)`
  }).from(transaction)
  return row
}

export async function listTransactionFeed(filters: FeedFilters) {
  const conditions = []
  if (filters.from) conditions.push(gte(transaction.txDate, filters.from))
  if (filters.to) conditions.push(lte(transaction.txDate, filters.to))
  if (filters.txType) conditions.push(eq(transaction.txType, filters.txType))
  if (filters.memberId) conditions.push(eq(transaction.memberId, filters.memberId))
  const where = conditions.length ? and(...conditions) : undefined
  const [rows, totals] = await Promise.all([
    db.select({ id: transaction.id, txDate: transaction.txDate, txType: transaction.txType, amount: transaction.amount, description: transaction.description, createdAt: transaction.createdAt, attachmentUrl: transaction.attachmentUrl, memberId: member.id, memberName: member.name, sourceId: transaction.sourceAccount, destinationId: transaction.destinationAccount, actorId: user.id, actorName: user.name })
      .from(transaction).leftJoin(member, eq(transaction.memberId, member.id)).leftJoin(user, eq(transaction.createdById, user.id)).where(where)
      .orderBy(desc(transaction.txDate), desc(transaction.createdAt), desc(transaction.id)).limit(filters.limit).offset((filters.page - 1) * filters.limit),
    db.select({ total: count() }).from(transaction).where(where)
  ])
  const accountIds = [...new Set(rows.flatMap(row => [row.sourceId, row.destinationId]).filter((id): id is string => Boolean(id)))]
  const accounts = accountIds.length ? await db.select({ id: manualAccount.id, name: manualAccount.name }).from(manualAccount).where(inArray(manualAccount.id, accountIds)) : []
  const names = new Map(accounts.map(account => [account.id, account.name]))
  return { rows: rows.map(row => ({ ...row, sourceName: row.sourceId ? names.get(row.sourceId) ?? null : null, destinationName: row.destinationId ? names.get(row.destinationId) ?? null : null })), total: Number(totals[0]?.total ?? 0) }
}

export async function getMemberBalances(memberId: string) {
  const [row] = await db.select({
    savings: sql<number>`coalesce(sum(case when ${transaction.txType} = 'SIMPANAN_MASUK' then ${transaction.amount} when ${transaction.txType} = 'PENARIKAN_SIMPANAN' then -${transaction.amount} else 0 end), 0)`,
    loan: sql<number>`coalesce(sum(case when ${transaction.txType} = 'PENCAIRAN_PINJAMAN' then ${transaction.amount} when ${transaction.txType} = 'ANGSURAN_PINJAMAN' then -${transaction.amount} else 0 end), 0)`
  }).from(transaction).where(eq(transaction.memberId, memberId))
  return { totalSimpananBersih: Number(row?.savings ?? 0), sisaPiutang: Number(row?.loan ?? 0) }
}
