import { and, asc, count, desc, eq, or, sql } from 'drizzle-orm'
import { db } from '../database'
import { manualAccount, transaction, type ManualAccountStatus } from '../database/schema'

export type ManualAccountFilters = {
  q?: string
  status?: ManualAccountStatus
  page: number
  limit: number
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&')

export async function listManualAccounts({ q, status, page, limit }: ManualAccountFilters) {
  const conditions = []
  if (q) {
    const pattern = `%${escapeLike(q)}%`
    conditions.push(sql`(${manualAccount.id} LIKE ${pattern} ESCAPE '\\' OR ${manualAccount.name} LIKE ${pattern} ESCAPE '\\' OR ${manualAccount.provider} LIKE ${pattern} ESCAPE '\\' OR ${manualAccount.holderName} LIKE ${pattern} ESCAPE '\\')`)
  }
  if (status) conditions.push(eq(manualAccount.status, status))
  const where = conditions.length ? and(...conditions) : undefined

  const [items, totals] = await Promise.all([
    db.select().from(manualAccount)
      .where(where)
      .orderBy(asc(manualAccount.name), desc(manualAccount.createdAt), asc(manualAccount.id))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(manualAccount).where(where)
  ])

  const total = Number(totals[0]?.total ?? 0)
  return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
}

export async function findManualAccountById(id: string) {
  const [row] = await db.select().from(manualAccount).where(eq(manualAccount.id, id)).limit(1)
  return row
}

export async function findManualAccountIdsByPrefix(prefix: string) {
  return db.select({ id: manualAccount.id })
    .from(manualAccount)
    .where(sql`${manualAccount.id} LIKE ${`${prefix}%`}`)
}

export async function insertManualAccount(input: {
  id: string
  name: string
  provider: string
  accountNumber: string
  holderName: string
  createdById: string
}) {
  const [row] = await db.insert(manualAccount).values({ ...input, status: 'ACTIVE' }).returning()
  return row
}

export async function updateManualAccount(id: string, input: {
  name?: string
  provider?: string
  accountNumber?: string
  holderName?: string
  status?: ManualAccountStatus
  updatedById: string
}) {
  const [row] = await db.update(manualAccount)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(manualAccount.id, id))
    .returning()
  return row
}

export async function countManualAccountTransactions(id: string) {
  const [result] = await db.select({ total: count() })
    .from(transaction)
    .where(or(eq(transaction.destinationAccount, id), eq(transaction.sourceAccount, id)))
  return Number(result?.total ?? 0)
}

export async function deleteManualAccount(id: string) {
  const [row] = await db.delete(manualAccount).where(eq(manualAccount.id, id)).returning({ id: manualAccount.id })
  return row
}
