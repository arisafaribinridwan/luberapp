import { z } from 'zod'
import { TRANSACTION_TYPES } from '../../../database/schema/constants'
import { readTransactionFeed } from '../../../services/report-service'

const querySchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), txType: z.enum(TRANSACTION_TYPES).optional(), memberId: z.string().trim().min(1).optional() }).refine(value => !value.from || !value.to || value.from <= value.to, { message: 'from harus lebih kecil atau sama dengan to', path: ['from'] })

export default defineEventHandler(async (event) => {
  await requireUserSession(event)
  const parsed = await getValidatedQuery(event, input => querySchema.safeParse(input))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message ?? 'Query tidak valid' })
  const today = new Date()
  if (!parsed.data.from && !parsed.data.to) {
    const from = new Date(today)
    from.setDate(today.getDate() - 29)
    parsed.data.from = from.toISOString().slice(0, 10)
    parsed.data.to = today.toISOString().slice(0, 10)
  }
  setHeader(event, 'Cache-Control', 'private, no-store')
  return readTransactionFeed(parsed.data)
})
