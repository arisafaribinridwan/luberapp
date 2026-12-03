import { and, eq } from 'drizzle-orm'
import { db } from '../database'
import { member, transaction } from '../database/schema'

export async function findTransactionByAttachmentDriveId(driveId: string, actor: { id: string, role?: string | null }) {
  const ownerCondition = actor.role === 'member' ? eq(member.userId, actor.id) : undefined
  const [row] = await db.select({ id: transaction.id })
    .from(transaction)
    .leftJoin(member, eq(transaction.memberId, member.id))
    .where(ownerCondition ? and(eq(transaction.attachmentDriveId, driveId), ownerCondition) : eq(transaction.attachmentDriveId, driveId))
    .limit(1)

  return row
}
