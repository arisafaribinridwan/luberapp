import { readSummary } from '../../services/report-service'

export default defineEventHandler(async (event) => {
  await requireUserSession(event)
  setHeader(event, 'Cache-Control', 'private, no-store')
  return readSummary()
})
