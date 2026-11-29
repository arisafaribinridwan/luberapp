import { recordAuditEvent } from '../../../services/audit-log-service'
import { removeManualAccount } from '../../../services/manual-account-service'

export default defineEventHandler(async (event) => {
  const session = await requireRole(event, 'admin')
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID rekening wajib diisi' })
  const deleted = await removeManualAccount(id)
  await recordAuditEvent({
    eventType: 'MANUAL_ACCOUNT_UPDATED',
    summary: 'Rekening manual dihapus',
    actorId: session.user.id,
    targetType: 'manual_account',
    targetId: id
  })
  return deleted
})
