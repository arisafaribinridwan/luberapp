import { z } from 'zod'
import { MANUAL_ACCOUNT_STATUSES } from '../../../database/schema/constants'
import { listManualAccounts } from '../../../repositories/manual-account-repository'

const querySchema = z.object({
  q: z.string().trim().max(100).optional().transform(value => value || undefined),
  status: z.enum(MANUAL_ACCOUNT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
})

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const parsed = await getValidatedQuery(event, input => querySchema.safeParse(input))
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw createError({ statusCode: 400, statusMessage: `${issue?.path.join('.') || 'query'}: ${issue?.message ?? 'tidak valid'}` })
  }
  setHeader(event, 'Cache-Control', 'private, no-store')
  const result = await listManualAccounts(parsed.data)
  return { ...result, items: result.items.map(({ id, name, provider, accountNumber, holderName, status, createdAt, updatedAt }) => ({ id, name, provider, accountNumber, holderName, status, createdAt, updatedAt })) }
})
