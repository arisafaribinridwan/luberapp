import { and, asc, eq, lte, or } from 'drizzle-orm'
import { db } from '../database'
import { attachmentCleanup, type AttachmentCleanupJob, type AttachmentCleanupStatus } from '../database/schema'

export type { AttachmentCleanupJob }

export async function enqueueAttachmentCleanup(driveFileId: string, now = new Date()): Promise<AttachmentCleanupJob> {
  const id = crypto.randomUUID()
  const [job] = await db.insert(attachmentCleanup).values({ id, driveFileId, nextRetryAt: now }).onConflictDoNothing({ target: attachmentCleanup.driveFileId }).returning()
  if (job) return job
  const [existing] = await db.select().from(attachmentCleanup).where(eq(attachmentCleanup.driveFileId, driveFileId)).limit(1)
  if (!existing) throw new Error('cleanup job could not be persisted')
  return existing
}

export async function claimAttachmentCleanupJobs(limit: number, now = new Date(), leaseMs = 5 * 60_000): Promise<AttachmentCleanupJob[]> {
  const due = await db.select().from(attachmentCleanup)
    .where(and(
      or(eq(attachmentCleanup.status, 'pending'), and(eq(attachmentCleanup.status, 'processing'), lte(attachmentCleanup.leaseExpiresAt, now))),
      lte(attachmentCleanup.nextRetryAt, now)
    ))
    .orderBy(asc(attachmentCleanup.nextRetryAt)).limit(limit)
  const leaseExpiresAt = new Date(now.getTime() + leaseMs)
  const claimed: AttachmentCleanupJob[] = []
  for (const job of due) {
    const [updated] = await db.update(attachmentCleanup).set({ status: 'processing', leaseExpiresAt, updatedAt: now })
      .where(and(
        eq(attachmentCleanup.id, job.id),
        lte(attachmentCleanup.nextRetryAt, now),
        or(
          eq(attachmentCleanup.status, 'pending'),
          and(eq(attachmentCleanup.status, 'processing'), lte(attachmentCleanup.leaseExpiresAt, now))
        )
      )).returning()
    if (updated) claimed.push(updated)
  }
  return claimed
}

export async function completeAttachmentCleanup(id: string, now = new Date()): Promise<void> {
  await db.update(attachmentCleanup).set({ status: 'completed', leaseExpiresAt: null, updatedAt: now }).where(eq(attachmentCleanup.id, id))
}

export async function failAttachmentCleanup(id: string, error: string, retryCount: number, nextRetryAt: Date, status: AttachmentCleanupStatus = 'pending', now = new Date()): Promise<void> {
  await db.update(attachmentCleanup).set({ status, retryCount, lastError: error.slice(0, 1000), nextRetryAt, leaseExpiresAt: null, updatedAt: now }).where(eq(attachmentCleanup.id, id))
}
