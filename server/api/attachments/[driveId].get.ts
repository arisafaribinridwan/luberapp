import { createError, getRouterParam, setHeader, sendStream } from 'h3'
import { findTransactionByAttachmentDriveId } from '../../repositories/attachment-repository'
import { downloadAttachment } from '../../services/attachment-service'

const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{1,200}$/

export default defineEventHandler(async (event) => {
  const session = await requireRole(event, 'member', 'pengurus', 'admin')
  const driveId = getRouterParam(event, 'driveId')?.trim() || ''
  if (!DRIVE_ID_PATTERN.test(driveId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID attachment tidak valid' })
  }

  const attachment = await findTransactionByAttachmentDriveId(driveId, session.user)
  if (!attachment) {
    throw createError({ statusCode: 404, statusMessage: 'Bukti transaksi tidak ditemukan' })
  }

  const file = await downloadAttachment(driveId)
  setHeader(event, 'Content-Type', file.mimeType)
  setHeader(event, 'Content-Disposition', 'inline; filename="attachment"')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Cache-Control', 'private, no-store, max-age=0')
  setHeader(event, 'Referrer-Policy', 'no-referrer')
  setHeader(event, 'Content-Length', file.size)

  return sendStream(event, file.body)
})
