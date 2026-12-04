import { defineRelationsPart } from 'drizzle-orm'
import { account, authRelations, session, twoFactor, user, verification } from './auth'
import { auditLog } from './audit-log'
import { attachmentCleanup } from './attachment-cleanup'
import { manualAccount } from './manual-account'
import { member } from './member'
import { transaction } from './transaction'
import { transactionIdempotency } from './transaction-idempotency'

export * from './auth'
export * from './attachment-cleanup'
export * from './audit-log'
export * from './constants'
export * from './manual-account'
export * from './member'
export * from './transaction'
export * from './transaction-idempotency'

export const databaseSchema = {
  account,
  auditLog,
  attachmentCleanup,
  manualAccount,
  member,
  session,
  transaction,
  transactionIdempotency,
  twoFactor,
  user,
  verification
}

export const relations = defineRelationsPart(databaseSchema, r => ({
  account: {
    user: r.one.user({ from: r.account.userId, to: r.user.id })
  },
  auditLog: {
    actor: r.one.user({ from: r.auditLog.actorId, to: r.user.id })
  },
  manualAccount: {
    createdBy: r.one.user({ from: r.manualAccount.createdById, to: r.user.id }),
    updatedBy: r.one.user({ from: r.manualAccount.updatedById, to: r.user.id }),
    destinationTransactions: r.many.transaction({ from: r.manualAccount.id, to: r.transaction.destinationAccount }),
    sourceTransactions: r.many.transaction({ from: r.manualAccount.id, to: r.transaction.sourceAccount })
  },
  member: {
    transactions: r.many.transaction({ from: r.member.id, to: r.transaction.memberId })
  },
  session: {
    user: r.one.user({ from: r.session.userId, to: r.user.id })
  },
  transaction: {
    createdBy: r.one.user({ from: r.transaction.createdById, to: r.user.id }),
    member: r.one.member({ from: r.transaction.memberId, to: r.member.id }),
    destinationManualAccount: r.one.manualAccount({ from: r.transaction.destinationAccount, to: r.manualAccount.id }),
    sourceManualAccount: r.one.manualAccount({ from: r.transaction.sourceAccount, to: r.manualAccount.id }),
    idempotency: r.many.transactionIdempotency({ from: r.transaction.id, to: r.transactionIdempotency.transactionId })
  },
  transactionIdempotency: {
    actor: r.one.user({ from: r.transactionIdempotency.actorId, to: r.user.id }),
    transaction: r.one.transaction({ from: r.transactionIdempotency.transactionId, to: r.transaction.id })
  },
  twoFactor: {
    user: r.one.user({ from: r.twoFactor.userId, to: r.user.id })
  },
  user: {
    sessions: r.many.session({ from: r.user.id, to: r.session.userId }),
    accounts: r.many.account({ from: r.user.id, to: r.account.userId }),
    twoFactors: r.many.twoFactor({ from: r.user.id, to: r.twoFactor.userId }),
    auditLogs: r.many.auditLog({ from: r.user.id, to: r.auditLog.actorId }),
    createdManualAccounts: r.many.manualAccount({ from: r.user.id, to: r.manualAccount.createdById }),
    updatedManualAccounts: r.many.manualAccount({ from: r.user.id, to: r.manualAccount.updatedById }),
    transactions: r.many.transaction({ from: r.user.id, to: r.transaction.createdById }),
    transactionIdempotency: r.many.transactionIdempotency({ from: r.user.id, to: r.transactionIdempotency.actorId })
  },
  verification: {}
}))

// Kept as a compatibility export for Better Auth consumers that import auth relations directly.
export { authRelations }
