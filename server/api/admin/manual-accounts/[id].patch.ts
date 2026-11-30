import { readBody } from 'h3'
import { editManualAccount } from '../../../services/manual-account-service'
import { recordAuditEvent } from '../../../services/audit-log-service'

export default defineEventHandler(async (event) => {
  const session = await requireRole(event, 'admin')
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID rekening wajib diisi' })
  const updated = await editManualAccount(id, await readBody(event), session.user.id)
  await recordAuditEvent({
    eventType: 'MANUAL_ACCOUNT_UPDATED',
    summary: 'Rekening manual diperbarui',
    actorId: session.user.id,
    targetType: 'manual_account',
    targetId: id,
    metadata: { name: updated.name, status: updated.status }
  })
  return updated
})
