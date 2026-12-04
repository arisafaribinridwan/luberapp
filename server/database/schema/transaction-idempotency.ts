import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { transaction } from './transaction'
import { user } from './auth'

export const transactionIdempotency = sqliteTable('transaction_idempotency', {
  id: text('id').primaryKey(),
  actorId: text('actor_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  idempotencyKey: text('idempotency_key').notNull(),
  fingerprint: text('fingerprint').notNull(),
  transactionId: text('transaction_id').notNull().references(() => transaction.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`).notNull()
}, table => [
  uniqueIndex('transaction_idempotency_actor_key_unique').on(table.actorId, table.idempotencyKey),
  index('transaction_idempotency_expiry_idx').on(table.expiresAt),
  index('transaction_idempotency_transaction_idx').on(table.transactionId)
])

export type TransactionIdempotency = typeof transactionIdempotency.$inferSelect
