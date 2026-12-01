import { readBody, createError } from 'h3'
import { editMember, normalizeMemberEmail, normalizeMemberImage } from '../../../services/member-service'
import { findMemberById } from '../../../repositories/member-repository'
import { USER_ROLES } from '../../../database/schema/constants'
import { db } from '../../../database'
import { user } from '../../../database/schema/auth'
import { eq, and, ne } from 'drizzle-orm'
import { recordAuditEvent } from '../../../services/audit-log-service'

export default defineEventHandler(async (event) => {
  const session = await requireRole(event, 'admin')
  const headers = new Headers(getHeaders(event) as Record<string, string>)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID anggota wajib diisi' })
  const body = await readBody(event)
  const role = body?.role
  const image = normalizeMemberImage(body?.image)
  const email = normalizeMemberEmail(body?.email)
  if (role !== undefined && (typeof role !== 'string' || !USER_ROLES.includes(role as typeof USER_ROLES[number]))) {
    throw createError({ statusCode: 400, statusMessage: 'Role pengguna tidak valid' })
  }
  const validRole = typeof role === 'string' ? role as typeof USER_ROLES[number] : undefined

  const existing = await findMemberById(id)
  if (!existing) throw createError({ statusCode: 404, statusMessage: 'Anggota tidak ditemukan' })
  if (email !== undefined && !existing.userId) {
    throw createError({ statusCode: 400, statusMessage: 'Anggota belum memiliki akun, email tidak dapat diubah' })
  }

  const [authUser] = existing.userId
    ? await db.select({ name: user.name, role: user.role, image: user.image, email: user.email }).from(user).where(eq(user.id, existing.userId)).limit(1)
    : []
  const nameChanged = typeof body?.name === 'string' && body.name !== authUser?.name
  const roleChanged = validRole !== undefined && validRole !== authUser?.role
  const imageChanged = image !== undefined && image !== authUser?.image
  const emailChanged = email !== undefined && email !== authUser?.email

  if (emailChanged) {
    const [taken] = await db.select({ id: user.id }).from(user)
      .where(and(eq(user.email, email!), ne(user.id, existing.userId!)))
      .limit(1)
    if (taken) throw createError({ statusCode: 409, statusMessage: 'Email sudah digunakan pengguna lain' })
  }

  // Auth dulu: email duplikat paling mungkin gagal di sini, sebelum tabel member berubah.
  if (existing.userId && (nameChanged || roleChanged || imageChanged || emailChanged)) {
    const auth = serverAuth(event)
    const authData: { name?: string, role?: typeof USER_ROLES[number], image?: string | null, email?: string } = {}
    if (nameChanged) authData.name = body.name
    if (roleChanged) authData.role = validRole
    if (imageChanged) authData.image = image
    if (emailChanged) authData.email = email
    try {
      await auth.api.adminUpdateUser({ body: { userId: existing.userId, data: authData }, headers })
    } catch (error) {
      const e = error as { message?: string, cause?: { message?: string } }
      if (/unique|already/i.test(`${e?.message ?? ''} ${e?.cause?.message ?? ''}`)) {
        throw createError({ statusCode: 409, statusMessage: 'Email sudah digunakan pengguna lain' })
      }
      throw error
    }
  }

  const updated = await editMember(id, body)
  if (!updated) throw createError({ statusCode: 500, statusMessage: 'Anggota gagal diperbarui' })
  await recordAuditEvent({ eventType: 'USER_UPDATED', summary: 'Anggota diperbarui', actorId: session.user.id, targetType: 'member', targetId: id, metadata: { status: updated?.status } })
  return updated
})
