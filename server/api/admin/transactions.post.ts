import { createError, getHeader, setResponseStatus } from 'h3'
import { createTransaction } from '../../services/transaction-service'
import { readMutationInput } from '../../utils/request-input'

export default defineEventHandler(async (event) => {
  const session = await requireRole(event, 'pengurus', 'admin')
  const key = getHeader(event, 'idempotency-key')
  if (!key) throw createError({ statusCode: 400, statusMessage: 'Header Idempotency-Key wajib diisi' })
  const result = await createTransaction(await readMutationInput(event), session.user.id, key)
  setResponseStatus(event, 201)
  return result
})
