import { eq } from 'drizzle-orm'
import { getRequestPath, createError } from 'h3'
import { db } from '../database'
import { member, user } from '../database/schema'

export default defineEventHandler(async (event) => {
  if (!getRequestPath(event).startsWith('/api/') || getRequestPath(event).startsWith('/api/auth/')) return

  const session = await getUserSession(event)
  if (!session?.user?.id) return

  const [linked] = await db.select({ status: member.status })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(user.id, session.user.id))
    .limit(1)

  if (linked?.status === 'INACTIVE') {
    throw createError({ statusCode: 403, statusMessage: 'Akun tidak aktif' })
  }
})
