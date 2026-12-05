import { and, eq, sql } from 'drizzle-orm'
import { createError } from 'h3'
import { db } from '../database'
import { auditLog, COA_ACCOUNTS, manualAccount, transaction, transactionIdempotency } from '../database/schema'
import type { RecoveryInput, RecoveryReversalInput, RecoverySummary, RecoveryTransactionResult } from '../../shared/types/recovery'

type Attachment = { attachmentUrl: string, attachmentDriveId: string }

function isUniqueViolation(error: unknown): boolean {
  const source = error as { message?: string, cause?: unknown } | undefined
  return /UNIQUE constraint failed/i.test(source?.message ?? '') || Boolean(source?.cause && isUniqueViolation(source.cause))
}

function resultOf(row: typeof transaction.$inferSelect): RecoveryTransactionResult {
  return {
    id: row.id,
    txType: row.txType as RecoveryTransactionResult['txType'],
    amount: row.amount,
    txDate: row.txDate,
    description: row.description,
    createdById: row.createdById,
    attachmentUrl: row.attachmentUrl
  }
}

type RecoveryQueryExecutor = Pick<typeof db, 'select'>

async function totals(executor: RecoveryQueryExecutor): Promise<RecoverySummary> {
  const [row] = await executor.select({
    initialDeficit: sql<number>`coalesce(sum(case when ${transaction.txType} = 'SALDO_AWAL_DEFISIT' and ${transaction.debitAccount} = ${COA_ACCOUNTS.CASH_DEFICIT} then ${transaction.amount} when ${transaction.txType} = 'SALDO_AWAL_DEFISIT' and ${transaction.creditAccount} = ${COA_ACCOUNTS.CASH_DEFICIT} then -${transaction.amount} else 0 end), 0)`,
    coveredDeficit: sql<number>`coalesce(sum(case when ${transaction.txType} = 'ALOKASI_HIBAH_PENUTUP_DEFISIT' and ${transaction.creditAccount} = ${COA_ACCOUNTS.CASH_DEFICIT} then ${transaction.amount} when ${transaction.txType} = 'ALOKASI_HIBAH_PENUTUP_DEFISIT' and ${transaction.debitAccount} = ${COA_ACCOUNTS.CASH_DEFICIT} then -${transaction.amount} else 0 end), 0)`,
    remainingGrant: sql<number>`coalesce(sum(case when ${transaction.txType} = 'HIBAH_MASUK' and ${transaction.creditAccount} = ${COA_ACCOUNTS.GRANT_CAPITAL} then ${transaction.amount} when ${transaction.txType} = 'HIBAH_MASUK' and ${transaction.debitAccount} = ${COA_ACCOUNTS.GRANT_CAPITAL} then -${transaction.amount} when ${transaction.txType} = 'ALOKASI_HIBAH_PENUTUP_DEFISIT' and ${transaction.debitAccount} = ${COA_ACCOUNTS.GRANT_CAPITAL} then -${transaction.amount} when ${transaction.txType} = 'ALOKASI_HIBAH_PENUTUP_DEFISIT' and ${transaction.creditAccount} = ${COA_ACCOUNTS.GRANT_CAPITAL} then ${transaction.amount} else 0 end), 0)`
  }).from(transaction)

  const initialDeficit = Math.max(0, Number(row?.initialDeficit ?? 0))
  const coveredDeficit = Math.max(0, Number(row?.coveredDeficit ?? 0))
  const remainingDeficit = Math.max(0, initialDeficit - coveredDeficit)
  const remainingGrant = Math.max(0, Number(row?.remainingGrant ?? 0))
  return {
    initialDeficit,
    coveredDeficit,
    remainingDeficit,
    remainingGrant,
    deficitStatus: initialDeficit === 0
      ? 'Belum Diatur'
      : remainingDeficit === 0
        ? 'Defisit Tertutup'
        : 'Pemulihan Berjalan'
  }
}

export async function createRecoveryAtomic(input: RecoveryInput, actorId: string, idempotencyKey: string, fingerprint: string, attachment?: Attachment): Promise<RecoveryTransactionResult> {
  try {
    return await db.transaction(async (tx) => {
      const now = new Date()
      const [reserved] = await tx.select().from(transactionIdempotency).where(and(eq(transactionIdempotency.actorId, actorId), eq(transactionIdempotency.idempotencyKey, idempotencyKey))).limit(1)
      if (reserved && reserved.expiresAt > now) {
        if (reserved.fingerprint !== fingerprint) throw createError({ statusCode: 409, statusMessage: 'Idempotency-Key sudah digunakan untuk payload berbeda', data: { code: 'IDEMPOTENCY_KEY_REUSED' } })
        const [existing] = await tx.select().from(transaction).where(eq(transaction.id, reserved.transactionId)).limit(1)
        if (existing) return resultOf(existing)
      }
      if (reserved) await tx.delete(transactionIdempotency).where(eq(transactionIdempotency.id, reserved.id))

      if (input.txType === 'HIBAH_MASUK') {
        const [account] = await tx.select({ id: manualAccount.id, status: manualAccount.status }).from(manualAccount).where(eq(manualAccount.id, input.destinationAccount)).limit(1)
        if (!account) throw createError({ statusCode: 400, statusMessage: 'Rekening tujuan tidak ditemukan' })
        if (account.status !== 'ACTIVE') throw createError({ statusCode: 400, statusMessage: 'Rekening tujuan harus berstatus ACTIVE' })
        if (!attachment) throw createError({ statusCode: 400, statusMessage: 'Bukti transaksi wajib diunggah' })
      }

      if (input.txType === 'SALDO_AWAL_DEFISIT') {
        const summary = await totals(tx)
        if (summary.initialDeficit > 0) throw createError({ statusCode: 409, statusMessage: 'Saldo awal defisit sudah dibuat', data: { code: 'OPENING_DEFICIT_EXISTS' } })
      }

      if (input.txType === 'ALOKASI_HIBAH_PENUTUP_DEFISIT') {
        const summary = await totals(tx)
        if (input.amount > summary.remainingDeficit) throw createError({ statusCode: 409, statusMessage: 'Alokasi melebihi defisit tersisa', data: { code: 'DEFICIT_LIMIT_EXCEEDED', remaining: summary.remainingDeficit } })
        if (input.amount > summary.remainingGrant) throw createError({ statusCode: 409, statusMessage: 'Alokasi melebihi saldo hibah tersedia', data: { code: 'GRANT_LIMIT_EXCEEDED', remaining: summary.remainingGrant } })
        if (input.relatedTransactionId) {
          const [related] = await tx.select({ id: transaction.id, txType: transaction.txType }).from(transaction).where(eq(transaction.id, input.relatedTransactionId)).limit(1)
          if (!related || related.txType !== 'HIBAH_MASUK') throw createError({ statusCode: 400, statusMessage: 'Penerimaan hibah terkait tidak valid' })
        }
      }

      const journal: readonly [string, string] = input.txType === 'SALDO_AWAL_DEFISIT'
        ? [COA_ACCOUNTS.CASH_DEFICIT, COA_ACCOUNTS.CASH_AND_BANK]
        : input.txType === 'HIBAH_MASUK'
          ? [COA_ACCOUNTS.CASH_AND_BANK, COA_ACCOUNTS.GRANT_CAPITAL]
          : [COA_ACCOUNTS.GRANT_CAPITAL, COA_ACCOUNTS.CASH_DEFICIT]
      const id = crypto.randomUUID()
      const values: typeof transaction.$inferInsert = {
        id,
        txType: input.txType,
        fundPurpose: input.txType === 'HIBAH_MASUK' ? input.fundPurpose : null,
        txDate: input.txDate,
        debitAccount: journal[0],
        creditAccount: journal[1],
        amount: input.amount,
        description: input.description,
        meetingReference: 'meetingReference' in input ? input.meetingReference : null,
        relatedTransactionId: 'relatedTransactionId' in input ? input.relatedTransactionId ?? null : null,
        destinationAccount: input.txType === 'HIBAH_MASUK' ? input.destinationAccount : null,
        attachmentUrl: attachment?.attachmentUrl ?? null,
        attachmentDriveId: attachment?.attachmentDriveId ?? null,
        createdById: actorId
      }
      const [created] = await tx.insert(transaction).values(values).returning()
      if (!created) throw new Error('Transaksi recovery tidak dapat disimpan')

      await tx.insert(transactionIdempotency).values({
        id: crypto.randomUUID(), actorId, idempotencyKey, fingerprint, transactionId: id,
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000)
      })
      await tx.insert(auditLog).values({
        id: crypto.randomUUID(), eventType: 'TRANSACTION_CREATED', summary: 'Transaksi recovery dibuat', actorId,
        targetType: 'transaction', targetId: id,
        metadataJson: JSON.stringify({ txType: input.txType, amount: input.amount, txDate: input.txDate })
      })
      return resultOf(created)
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      const [reserved] = await db.select().from(transactionIdempotency).where(and(eq(transactionIdempotency.actorId, actorId), eq(transactionIdempotency.idempotencyKey, idempotencyKey))).limit(1)
      if (reserved && reserved.fingerprint === fingerprint && reserved.expiresAt > new Date()) {
        const [existing] = await db.select().from(transaction).where(eq(transaction.id, reserved.transactionId)).limit(1)
        if (existing) return resultOf(existing)
      }
      throw createError({ statusCode: 409, statusMessage: 'Transaksi recovery tidak dapat diproses karena konflik data' })
    }
    throw error
  }
}

export async function getRecoverySummary(): Promise<RecoverySummary> {
  return totals(db)
}

export async function createRecoveryReversalAtomic(input: RecoveryReversalInput, actorId: string, idempotencyKey: string, fingerprint: string, attachment?: Attachment): Promise<RecoveryTransactionResult> {
  try {
    return await db.transaction(async (tx) => {
      const [reserved] = await tx.select().from(transactionIdempotency).where(and(eq(transactionIdempotency.actorId, actorId), eq(transactionIdempotency.idempotencyKey, idempotencyKey))).limit(1)
      if (reserved && reserved.expiresAt > new Date()) {
        if (reserved.fingerprint !== fingerprint) throw createError({ statusCode: 409, statusMessage: 'Idempotency-Key sudah digunakan untuk payload berbeda', data: { code: 'IDEMPOTENCY_KEY_REUSED' } })
        const [existing] = await tx.select().from(transaction).where(eq(transaction.id, reserved.transactionId)).limit(1)
        if (existing) return resultOf(existing)
      }
      if (reserved) await tx.delete(transactionIdempotency).where(eq(transactionIdempotency.id, reserved.id))

      const [original] = await tx.select().from(transaction).where(eq(transaction.id, input.originalTransactionId)).limit(1)
      if (!original || !['SALDO_AWAL_DEFISIT', 'HIBAH_MASUK', 'ALOKASI_HIBAH_PENUTUP_DEFISIT'].includes(original.txType)) throw createError({ statusCode: 404, statusMessage: 'Transaksi recovery asli tidak ditemukan' })
      const [alreadyReversed] = await tx.select({ id: transaction.id }).from(transaction).where(eq(transaction.reversalOfTransactionId, original.id)).limit(1)
      if (alreadyReversed) throw createError({ statusCode: 409, statusMessage: 'Transaksi asli sudah memiliki reversal' })
      if (original.reversalOfTransactionId) throw createError({ statusCode: 400, statusMessage: 'Reversal berantai tidak diizinkan' })
      const summary = await totals(tx)
      if (original.txType === 'HIBAH_MASUK') {
        if (!attachment) throw createError({ statusCode: 400, statusMessage: 'Reversal hibah wajib memiliki bukti transaksi' })
        if (original.amount > summary.remainingGrant) throw createError({ statusCode: 409, statusMessage: 'Hibah sudah dialokasikan dan harus dikoreksi dari alokasi terlebih dahulu' })
      }
      if (original.txType === 'SALDO_AWAL_DEFISIT' && summary.coveredDeficit > 0) throw createError({ statusCode: 409, statusMessage: 'Saldo awal tidak dapat dibalik sebelum alokasi hibah dibalik' })

      const id = crypto.randomUUID()
      const [created] = await tx.insert(transaction).values({
        id,
        txType: original.txType,
        fundPurpose: original.fundPurpose,
        txDate: input.txDate,
        debitAccount: original.creditAccount,
        creditAccount: original.debitAccount,
        amount: original.amount,
        description: input.description,
        meetingReference: input.meetingReference ?? original.meetingReference,
        relatedTransactionId: original.relatedTransactionId,
        destinationAccount: original.sourceAccount,
        sourceAccount: original.destinationAccount,
        reversalOfTransactionId: original.id,
        reversalReason: input.reversalReason,
        attachmentUrl: attachment?.attachmentUrl ?? null,
        attachmentDriveId: attachment?.attachmentDriveId ?? null,
        createdById: actorId
      }).returning()
      if (!created) throw new Error('Reversal tidak dapat disimpan')
      await tx.insert(transactionIdempotency).values({ id: crypto.randomUUID(), actorId, idempotencyKey, fingerprint, transactionId: id, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) })
      await tx.insert(auditLog).values({
        id: crypto.randomUUID(), eventType: 'TRANSACTION_CREATED', summary: 'Reversal transaksi dibuat', actorId,
        targetType: 'transaction', targetId: id,
        metadataJson: JSON.stringify({ txType: original.txType, amount: original.amount, reversalOfTransactionId: original.id, reason: input.reversalReason })
      })
      return resultOf(created)
    })
  } catch (error) {
    if (isUniqueViolation(error)) throw createError({ statusCode: 409, statusMessage: 'Reversal tidak dapat diproses karena konflik data' })
    throw error
  }
}
