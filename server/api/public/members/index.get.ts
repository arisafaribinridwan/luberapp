import { z } from 'zod'
import { listMembers, findMemberByUserId } from '../../../repositories/member-repository'

const querySchema = z.object({ q: z.string().trim().max(80).optional().transform(value => value || undefined), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) })

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event)
  const parsed = await getValidatedQuery(event, input => querySchema.safeParse(input))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'Query tidak valid' })
  const role = session.user.role
  if (role === 'member') {
    const own = await findMemberByUserId(session.user.id)
    return { items: own?.status === 'ACTIVE' ? [{ id: own.id, name: own.name, status: own.status }] : [], page: 1, limit: parsed.data.limit, total: own?.status === 'ACTIVE' ? 1 : 0, totalPages: 1 }
  }
  const result = await listMembers({ ...parsed.data, status: 'ACTIVE' })
  setHeader(event, 'Cache-Control', 'private, no-store')
  return { ...result, items: result.items.map(item => ({ id: item.id, name: item.name, status: item.status })) }
})
