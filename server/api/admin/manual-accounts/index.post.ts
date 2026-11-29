import { readBody } from 'h3'
import { createManualAccount, normalizeManualAccount } from '../../../services/manual-account-service'
import { recordAuditEvent } from '../../../services/audit-log-service'

export default defineEventHandler(async (event) => {
  const session = await requireRole(event, 'admin')
  const input = normalizeManualAccount(await readBody(event))
  const created = await createManualAccount(input, session.user.id)
  await recordAuditEvent({
    eventType: 'MANUAL_ACCOUNT_CREATED',
    summary: 'Rekening manual dibuat',
    actorId: session.user.id,
    targetType: 'manual_account',
    targetId: created.id,
    metadata: { name: created.name, holderName: created.holderName }
  })
  return created
})
