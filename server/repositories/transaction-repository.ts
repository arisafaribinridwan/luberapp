import { and, eq, sql } from 'drizzle-orm'
import { createError } from 'h3'
import { db } from '../database'
import { auditLog, COA_ACCOUNTS, manualAccount, member, transaction, transactionIdempotency } from '../database/schema'
import type { CreateTransactionInput, TransactionResult } from '../../shared/types/transaction'

const journal = {
  HIBAH_MASUK: [COA_ACCOUNTS.CASH_AND_BANK, COA_ACCOUNTS.GRANT_CAPITAL],
  SIMPANAN_MASUK: [COA_ACCOUNTS.CASH_AND_BANK, COA_ACCOUNTS.SAVINGS_LIABILITY],
  PENARIKAN_SIMPANAN: [COA_ACCOUNTS.SAVINGS_LIABILITY, COA_ACCOUNTS.CASH_AND_BANK],
  PENCAIRAN_PINJAMAN: [COA_ACCOUNTS.LOAN_RECEIVABLE, COA_ACCOUNTS.CASH_AND_BANK],
  ANGSURAN_PINJAMAN: [COA_ACCOUNTS.CASH_AND_BANK, COA_ACCOUNTS.LOAN_RECEIVABLE],
  BEBAN_OPERASIONAL: [COA_ACCOUNTS.OPERATING_EXPENSE, COA_ACCOUNTS.CASH_AND_BANK]
} as const

function isUniqueViolation(error: unknown): boolean {
  const source = error as { message?: string, cause?: unknown } | undefined
  return /UNIQUE constraint failed/i.test(source?.message ?? '') || Boolean(source?.cause && isUniqueViolation(source.cause))
}

function transactionResult(row: typeof transaction.$inferSelect): TransactionResult {
  return { id: row.id, txType: row.txType as TransactionResult['txType'], amount: row.amount, txDate: row.txDate, description: row.description, createdById: row.createdById, attachmentUrl: row.attachmentUrl }
}

export async function createTransactionAtomic(input: CreateTransactionInput, actorId: string, idempotencyKey: string, fingerprint: string, attachment: { attachmentUrl: string, attachmentDriveId: string }): Promise<TransactionResult> {
  try {
    return await db.transaction(async (tx) => {
      const now = new Date()
      const [reserved] = await tx.select().from(transactionIdempotency).where(and(eq(transactionIdempotency.actorId, actorId), eq(transactionIdempotency.idempotencyKey, idempotencyKey))).limit(1)
      if (reserved && reserved.expiresAt > now) {
        if (reserved.fingerprint !== fingerprint) throw createError({ statusCode: 409, statusMessage: 'Idempotency-Key sudah digunakan untuk payload berbeda', data: { code: 'IDEMPOTENCY_KEY_REUSED' } })
        const [existing] = await tx.select().from(transaction).where(eq(transaction.id, reserved.transactionId)).limit(1)
        if (existing) return transactionResult(existing)
      }
      if (reserved) await tx.delete(transactionIdempotency).where(eq(transactionIdempotency.id, reserved.id))

      const accountId = input.destinationAccount ?? input.sourceAccount
      const [account] = await tx.select().from(manualAccount).where(eq(manualAccount.id, accountId!)).limit(1)
      if (!account) throw createError({ statusCode: 400, statusMessage: 'Rekening tidak ditemukan' })
      if (account.status !== 'ACTIVE') throw createError({ statusCode: 400, statusMessage: 'Rekening harus berstatus ACTIVE' })

      if (input.memberId) {
        const [memberRow] = await tx.select({ id: member.id, status: member.status }).from(member).where(eq(member.id, input.memberId)).limit(1)
        if (!memberRow) throw createError({ statusCode: 400, statusMessage: 'Anggota tidak ditemukan' })
        if (memberRow.status !== 'ACTIVE') throw createError({ statusCode: 400, statusMessage: 'Anggota harus berstatus ACTIVE' })
      }

      if (input.sourceAccount) {
        const [balance] = await tx.select({
          incoming: sql<number>`coalesce(sum(case when ${transaction.destinationAccount} = ${input.sourceAccount} then ${transaction.amount} else 0 end), 0)`,
          outgoing: sql<number>`coalesce(sum(case when ${transaction.sourceAccount} = ${input.sourceAccount} then ${transaction.amount} else 0 end), 0)`
        }).from(transaction)
        if (Number(balance?.incoming ?? 0) - Number(balance?.outgoing ?? 0) < input.amount) throw createError({ statusCode: 409, statusMessage: 'Saldo rekening sumber tidak mencukupi' })
      }

      const [debitAccount, creditAccount] = journal[input.txType]
      const id = crypto.randomUUID()
      const [created] = await tx.insert(transaction).values({
        id,
        txType: input.txType,
        fundPurpose: input.fundPurpose,
        txDate: input.txDate,
        debitAccount,
        creditAccount,
        amount: input.amount,
        description: input.description,
        memberId: input.memberId ?? null,
        destinationAccount: input.destinationAccount ?? null,
        sourceAccount: input.sourceAccount ?? null,
        attachmentUrl: attachment.attachmentUrl,
        attachmentDriveId: attachment.attachmentDriveId,
        createdById: actorId
      }).returning()
      if (!created) throw new Error('Transaksi tidak dapat disimpan')

      await tx.insert(transactionIdempotency).values({
        id: crypto.randomUUID(),
        actorId,
        idempotencyKey,
        fingerprint,
        transactionId: id,
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000)
      })

      await tx.insert(auditLog).values({
        id: crypto.randomUUID(),
        eventType: 'TRANSACTION_CREATED',
        summary: 'Transaksi dibuat',
        actorId,
        targetType: 'transaction',
        targetId: id,
        metadataJson: JSON.stringify({ txType: input.txType, amount: input.amount, txDate: input.txDate })
      })

      return transactionResult(created)
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      const [reserved] = await db.select().from(transactionIdempotency).where(and(eq(transactionIdempotency.actorId, actorId), eq(transactionIdempotency.idempotencyKey, idempotencyKey))).limit(1)
      if (reserved && reserved.fingerprint === fingerprint && reserved.expiresAt > new Date()) {
        const [existing] = await db.select().from(transaction).where(eq(transaction.id, reserved.transactionId)).limit(1)
        if (existing) return transactionResult(existing)
      }
      throw createError({ statusCode: 409, statusMessage: 'Transaksi tidak dapat diproses karena konflik data' })
    }
    throw error
  }
}

export async function validateTransactionBusiness(input: CreateTransactionInput): Promise<void> {
  const accountId = input.destinationAccount ?? input.sourceAccount
  const [account] = await db.select({ id: manualAccount.id, status: manualAccount.status }).from(manualAccount).where(eq(manualAccount.id, accountId!)).limit(1)
  if (!account) throw createError({ statusCode: 400, statusMessage: 'Rekening tidak ditemukan' })
  if (account.status !== 'ACTIVE') throw createError({ statusCode: 400, statusMessage: 'Rekening harus berstatus ACTIVE' })

  if (input.memberId) {
    const [memberRow] = await db.select({ id: member.id, status: member.status }).from(member).where(eq(member.id, input.memberId)).limit(1)
    if (!memberRow) throw createError({ statusCode: 400, statusMessage: 'Anggota tidak ditemukan' })
    if (memberRow.status !== 'ACTIVE') throw createError({ statusCode: 400, statusMessage: 'Anggota harus berstatus ACTIVE' })
  }

  if (input.sourceAccount) {
    const [balance] = await db.select({
      incoming: sql<number>`coalesce(sum(case when ${transaction.destinationAccount} = ${input.sourceAccount} then ${transaction.amount} else 0 end), 0)`,
      outgoing: sql<number>`coalesce(sum(case when ${transaction.sourceAccount} = ${input.sourceAccount} then ${transaction.amount} else 0 end), 0)`
    }).from(transaction)
    if (Number(balance?.incoming ?? 0) - Number(balance?.outgoing ?? 0) < input.amount) throw createError({ statusCode: 409, statusMessage: 'Saldo rekening sumber tidak mencukupi' })
  }
}
