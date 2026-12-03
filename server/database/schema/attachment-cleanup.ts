import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const ATTACHMENT_CLEANUP_STATUSES = ['pending', 'processing', 'completed', 'failed'] as const
export type AttachmentCleanupStatus = (typeof ATTACHMENT_CLEANUP_STATUSES)[number]

export const attachmentCleanup = sqliteTable('attachment_cleanup_jobs', {
  id: text('id').primaryKey(),
  driveFileId: text('drive_file_id').notNull().unique(),
  status: text('status').$type<AttachmentCleanupStatus>().notNull().default('pending'),
  retryCount: integer('retry_count').notNull().default(0),
  lastError: text('last_error'),
  nextRetryAt: integer('next_retry_at', { mode: 'timestamp_ms' }).notNull(),
  leaseExpiresAt: integer('lease_expires_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`).notNull()
}, table => [
  index('attachment_cleanup_status_idx').on(table.status, table.nextRetryAt),
  index('attachment_cleanup_lease_idx').on(table.leaseExpiresAt)
])

export type AttachmentCleanupJob = typeof attachmentCleanup.$inferSelect
