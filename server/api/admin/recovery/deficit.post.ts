import { createError, getHeader, setResponseStatus } from 'h3'
import { createRecovery } from '../../../services/recovery-service'
import { readMutationInput } from '../../../utils/request-input'

export default defineEventHandler(async (event) => {
  const session = await requireRole(event, 'admin')
  const key = getHeader(event, 'idempotency-key')
  if (!key) throw createError({ statusCode: 400, statusMessage: 'Header Idempotency-Key wajib diisi' })
  const result = await createRecovery(await readMutationInput(event), session.user.id, key)
  setResponseStatus(event, 201)
  return result
})
