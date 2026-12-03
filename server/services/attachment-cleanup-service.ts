import { cleanupAttachment } from './attachment-service'
import { claimAttachmentCleanupJobs, completeAttachmentCleanup, failAttachmentCleanup, type AttachmentCleanupJob } from '../repositories/attachment-cleanup-repository'

const DEFAULT_MAX_RETRIES = 8
const MAX_BACKOFF_MS = 60 * 60_000

export async function reconcileAttachmentCleanup(options: { limit?: number, maxRetries?: number, now?: Date } = {}): Promise<{ completed: number, retried: number, failed: number }> {
  const now = options.now ?? new Date()
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
  const jobs = await claimAttachmentCleanupJobs(options.limit ?? 20, now)
  const result = { completed: 0, retried: 0, failed: 0 }
  for (const job of jobs) {
    try {
      await cleanupAttachment(job.driveFileId)
      await completeAttachmentCleanup(job.id, now)
      result.completed++
    } catch (error) {
      const retryCount = job.retryCount + 1
      const terminal = retryCount >= maxRetries
      const delay = Math.min(1_000 * (2 ** Math.min(retryCount, 16)), MAX_BACKOFF_MS)
      await failAttachmentCleanup(job.id, error instanceof Error ? error.message : 'cleanup failed', retryCount, new Date(now.getTime() + delay), terminal ? 'failed' : 'pending', now)
      result[terminal ? 'failed' : 'retried']++
    }
  }
  return result
}

export type { AttachmentCleanupJob }
