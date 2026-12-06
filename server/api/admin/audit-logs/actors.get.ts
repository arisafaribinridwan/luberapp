import { asc, eq, isNotNull } from 'drizzle-orm'
import { db } from '../../../database'
import { auditLog, user } from '../../../database/schema'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  return db.selectDistinct({ id: user.id, name: user.name, email: user.email })
    .from(auditLog)
    .innerJoin(user, eq(auditLog.actorId, user.id))
    .where(isNotNull(auditLog.actorId))
    .orderBy(asc(user.name), asc(user.email))
})
