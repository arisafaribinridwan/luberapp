import { z } from 'zod'
import { findMemberById, findMemberByUserId } from '../../../repositories/member-repository'
import { readMemberMutation } from '../../../services/report-service'

const querySchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) })

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 404, statusMessage: 'Anggota tidak ditemukan' })
  const memberRow = session.user.role === 'member' ? await findMemberByUserId(session.user.id) : await findMemberById(id)
  if (!memberRow || (session.user.role === 'member' && memberRow.id !== id)) throw createError({ statusCode: session.user.role === 'member' ? 403 : 404, statusMessage: 'Anggota tidak ditemukan' })
  const parsed = await getValidatedQuery(event, input => querySchema.safeParse(input))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'Query tidak valid' })
  setHeader(event, 'Cache-Control', 'private, no-store')
  return readMemberMutation({ id: memberRow.id, name: memberRow.name, status: memberRow.status }, parsed.data)
})
