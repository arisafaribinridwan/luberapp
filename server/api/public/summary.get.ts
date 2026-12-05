import { getRecoverySummary } from '../../repositories/recovery-repository'

export default defineEventHandler(async (event) => {
  await requireUserSession(event)
  return getRecoverySummary()
})
