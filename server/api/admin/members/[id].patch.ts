import { readBody, createError } from 'h3'
import { editMember, normalizeMemberImage } from '../../../services/member-service'
import { USER_ROLES } from '../../../database/schema/constants'
import { db } from '../../../database'
import { user } from '../../../database/schema/auth'
import { eq } from 'drizzle-orm'
import { recordAuditEvent } from '../../../services/audit-log-service'

export default defineEventHandler(async (event) => {
  const session = await requireRole(event, 'admin')
  const headers = new Headers(getHeaders(event) as Record<string, string>)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID anggota wajib diisi' })
  const body = await readBody(event)
  const role = body?.role
  const image = normalizeMemberImage(body?.image)
  if (role !== undefined && (typeof role !== 'string' || !USER_ROLES.includes(role as typeof USER_ROLES[number]))) {
    throw createError({ statusCode: 400, statusMessage: 'Role pengguna tidak valid' })
  }
  const validRole = typeof role === 'string' ? role as typeof USER_ROLES[number] : undefined
  const updated = await editMember(id, body)
  if (!updated) throw createError({ statusCode: 500, statusMessage: 'Anggota gagal diperbarui' })
  const [authUser] = updated.userId
    ? await db.select({ name: user.name, email: user.email, role: user.role, image: user.image }).from(user).where(eq(user.id, updated.userId)).limit(1)
    : []
  const nameChanged = typeof body?.name === 'string' && body.name !== authUser?.name
  const emailChanged = typeof body?.email === 'string' && body.email.trim().toLowerCase() !== authUser?.email
  const roleChanged = validRole !== undefined && validRole !== authUser?.role
  const imageChanged = image !== undefined && image !== authUser?.image
  if (updated.userId && (nameChanged || emailChanged || roleChanged || imageChanged)) {
    const auth = serverAuth(event)
    const authData: { name?: string, email?: string, role?: typeof USER_ROLES[number], image?: string | null } = {}
    if (nameChanged) authData.name = body.name
    if (emailChanged) authData.email = body.email.trim().toLowerCase()
    if (roleChanged) authData.role = validRole
    if (imageChanged) authData.image = image
    await auth.api.adminUpdateUser({ body: { userId: updated.userId, data: authData }, headers })
  }
  await recordAuditEvent({ eventType: 'USER_UPDATED', summary: 'Anggota diperbarui', actorId: session.user.id, targetType: 'member', targetId: id, metadata: { status: updated?.status } })
  return updated
})
