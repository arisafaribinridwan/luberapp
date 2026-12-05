import { and, eq, sql } from 'drizzle-orm'
import { createError } from 'h3'
import { db } from '../database'
import { auditLog, COA_ACCOUNTS, manualAccount, transaction, transactionIdempotency } from '../database/schema'
import type { CreateTransferInput, TransferResult } from '../../shared/types/transfer'

function isUniqueViolation(error: unknown): boolean {
  const source = error as { message?: string, cause?: unknown } | undefined
  return /UNIQUE constraint failed/i.test(source?.message ?? '') || Boolean(source?.cause && isUniqueViolation(source.cause))
}

function toResult(row: typeof transaction.$inferSelect): TransferResult {
  if (!row.attachmentUrl || !row.createdAt) throw new Error('Transfer tersimpan tanpa bukti atau waktu')
  return {
    transactionId: row.id,
    sourceAccount: row.sourceAccount!,
    destinationAccount: row.destinationAccount!,
    amount: row.amount,
    txDate: row.txDate,
    description: row.description,
    attachmentUrl: row.attachmentUrl,
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString()
  }
}

export async function createTransferAtomic(input: CreateTransferInput, actorId: string, idempotencyKey: string, fingerprint: string, attachment: { attachmentUrl: string, attachmentDriveId: string }): Promise<TransferResult> {
  try {
    return await db.transaction(async (tx) => {
      const now = new Date()
      const [reserved] = await tx.select().from(transactionIdempotency).where(and(eq(transactionIdempotency.actorId, actorId), eq(transactionIdempotency.idempotencyKey, idempotencyKey))).limit(1)
      if (reserved && reserved.expiresAt > now) {
        if (reserved.fingerprint !== fingerprint) throw createError({ statusCode: 409, statusMessage: 'Idempotency-Key sudah digunakan untuk payload berbeda', data: { code: 'IDEMPOTENCY_KEY_REUSED' } })
        const [existing] = await tx.select().from(transaction).where(eq(transaction.id, reserved.transactionId)).limit(1)
        if (existing) return toResult(existing)
      }
      if (reserved) await tx.delete(transactionIdempotency).where(eq(transactionIdempotency.id, reserved.id))

      const accounts = await tx.select({ id: manualAccount.id, status: manualAccount.status }).from(manualAccount).where(sql`${manualAccount.id} in (${input.sourceAccount}, ${input.destinationAccount})`)
      const source = accounts.find(account => account.id === input.sourceAccount)
      const destination = accounts.find(account => account.id === input.destinationAccount)
      if (!source || !destination) throw createError({ statusCode: 404, statusMessage: 'Rekening transfer tidak ditemukan' })
      if (source.status !== 'ACTIVE' || destination.status !== 'ACTIVE') throw createError({ statusCode: 409, statusMessage: 'Rekening transfer harus berstatus ACTIVE' })

      const [balance] = await tx.select({
        incoming: sql<number>`coalesce(sum(case when ${transaction.destinationAccount} = ${input.sourceAccount} then ${transaction.amount} else 0 end), 0)`,
        outgoing: sql<number>`coalesce(sum(case when ${transaction.sourceAccount} = ${input.sourceAccount} then ${transaction.amount} else 0 end), 0)`
      }).from(transaction)
      if (Number(balance?.incoming ?? 0) - Number(balance?.outgoing ?? 0) < input.amount) throw createError({ statusCode: 409, statusMessage: 'Saldo rekening sumber tidak mencukupi' })

      const id = crypto.randomUUID()
      const [created] = await tx.insert(transaction).values({
        id,
        txType: 'TRANSFER_ANTAR_REKENING',
        txDate: input.txDate,
        debitAccount: COA_ACCOUNTS.CASH_AND_BANK,
        creditAccount: COA_ACCOUNTS.CASH_AND_BANK,
        amount: input.amount,
        description: input.description,
        sourceAccount: input.sourceAccount,
        destinationAccount: input.destinationAccount,
        attachmentUrl: attachment.attachmentUrl,
        attachmentDriveId: attachment.attachmentDriveId,
        createdById: actorId
      }).returning()
      if (!created) throw new Error('Transfer tidak dapat disimpan')

      await tx.insert(transactionIdempotency).values({ id: crypto.randomUUID(), actorId, idempotencyKey, fingerprint, transactionId: id, expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000) })
      await tx.insert(auditLog).values({
        id: crypto.randomUUID(),
        eventType: 'TRANSFER_CREATED',
        summary: 'Transfer antar rekening dibuat',
        actorId,
        targetType: 'transaction',
        targetId: id,
        metadataJson: JSON.stringify({ txType: 'TRANSFER_ANTAR_REKENING', sourceAccount: input.sourceAccount, destinationAccount: input.destinationAccount, amount: input.amount, txDate: input.txDate })
      })
      return toResult(created)
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      const [reserved] = await db.select().from(transactionIdempotency).where(and(eq(transactionIdempotency.actorId, actorId), eq(transactionIdempotency.idempotencyKey, idempotencyKey))).limit(1)
      if (reserved && reserved.fingerprint === fingerprint && reserved.expiresAt > new Date()) {
        const [existing] = await db.select().from(transaction).where(eq(transaction.id, reserved.transactionId)).limit(1)
        if (existing) return toResult(existing)
      }
      throw createError({ statusCode: 409, statusMessage: 'Transfer tidak dapat diproses karena konflik data' })
    }
    throw error
  }
}
