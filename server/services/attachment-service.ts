import { createError } from 'h3'
import { isAttachmentMimeType, MAX_ATTACHMENT_SIZE, validateAttachment, type ValidatedFile } from '../utils/file-validation'
import { TransactionSaveAndCleanupError } from '../utils/attachment-errors'

interface GasConfig {
  webAppUrl: string
  folderId: string
  webAppToken: string
}

interface Base64AttachmentInput {
  fileBase64: string
  fileName: string
  mimeType?: string
}

interface BlobAttachmentInput {
  file: Blob
  fileName: string
  mimeType?: string
}

export type AttachmentInput = Base64AttachmentInput | BlobAttachmentInput

export interface AttachmentUploadResult {
  attachmentUrl: string
  attachmentDriveId: string
}

type CleanupFailureRecorder = (driveFileId: string) => Promise<void>
let cleanupFailureRecorder: CleanupFailureRecorder = async (driveFileId) => {
  try {
    const { enqueueAttachmentCleanup } = await import('../repositories/attachment-cleanup-repository')
    await enqueueAttachmentCleanup(driveFileId)
  } catch (error) {
    console.error('[attachment] cleanup job could not be persisted', { driveFileId, error: (error instanceof Error) ? error.message : 'unknown error' })
  }
}

export function setCleanupFailureRecorder(recorder: CleanupFailureRecorder): void {
  cleanupFailureRecorder = recorder
}

function serviceError(statusCode: number, code: string, message: string): never {
  throw createError({ statusCode, statusMessage: message, data: { code } })
}

function base64Decode(value: string): Uint8Array {
  const normalized = value.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '')
  if (!normalized || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    serviceError(400, 'INVALID_ATTACHMENT', 'Isi file bukti tidak valid')
  }

  try {
    const binary = atob(normalized)
    return Uint8Array.from(binary, character => character.charCodeAt(0))
  } catch {
    serviceError(400, 'INVALID_ATTACHMENT', 'Isi file bukti tidak valid')
  }
}

function getGasConfig(): GasConfig {
  const config = useRuntimeConfig().googleDrive
  const webAppUrl = String(config.webAppUrl || '').trim()
  const folderId = String(config.folderId || '').trim()
  const webAppToken = String(config.webAppToken || '').trim()

  if (!webAppUrl || !folderId || !webAppToken) {
    serviceError(503, 'DRIVE_NOT_CONFIGURED', 'Penyimpanan bukti transaksi belum dikonfigurasi')
  }

  return { webAppUrl, folderId, webAppToken }
}

async function normalizeAttachment(input: AttachmentInput): Promise<ValidatedFile> {
  if ('file' in input) {
    const bytes = new Uint8Array(await input.file.arrayBuffer())
    return validateAttachment({ name: input.fileName, mimeType: input.mimeType || input.file.type, bytes })
  }

  return validateAttachment({
    name: input.fileName,
    mimeType: input.mimeType,
    bytes: base64Decode(input.fileBase64)
  })
}

async function uploadToDrive(config: GasConfig, file: ValidatedFile): Promise<string> {
  let binary = ''
  for (let i = 0; i < file.bytes.length; i++) {
    const byte = file.bytes[i]
    if (byte !== undefined) binary += String.fromCharCode(byte)
  }
  const fileBase64 = btoa(binary)

  const response = await fetch(config.webAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'upload',
      fileName: file.name,
      mimeType: file.mimeType,
      fileBase64,
      token: config.webAppToken
    }),
    redirect: 'follow'
  }).catch(() => undefined)

  if (!response?.ok) {
    serviceError(502, 'DRIVE_UPLOAD_FAILED', 'Upload bukti transaksi ke Google Apps Script gagal')
  }

  const payload = await response.json().catch(() => undefined) as { success?: boolean, id?: string, error?: string } | undefined
  if (!payload?.success || !payload?.id) {
    console.error('[attachment] GAS Upload Rejected:', payload?.error)
    serviceError(502, 'DRIVE_UPLOAD_FAILED', `Gagal menyimpan file ke Google Drive: ${payload?.error || 'Unknown Error'}`)
  }

  return payload.id
}

async function deleteFromDrive(config: GasConfig, driveId: string): Promise<void> {
  const response = await fetch(config.webAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'delete',
      driveId,
      token: config.webAppToken
    }),
    redirect: 'follow'
  }).catch(() => undefined)

  if (!response?.ok) {
    serviceError(502, 'DRIVE_CLEANUP_FAILED', 'File bukti transaksi gagal dibersihkan')
  }

  const payload = await response.json().catch(() => undefined) as { success?: boolean, error?: string } | undefined
  if (!payload?.success) {
    console.error('[attachment] GAS cleanup rejected:', payload?.error)
    serviceError(502, 'DRIVE_CLEANUP_FAILED', 'File bukti transaksi gagal dibersihkan')
  }
}

export interface DownloadedAttachment {
  body: ReadableStream<Uint8Array>
  fileName: string
  mimeType: string
  size: number
}

export async function persistWithAttachment<T>(
  input: AttachmentInput,
  persist: (attachment: AttachmentUploadResult) => Promise<T>
): Promise<T> {
  const attachment = await uploadAttachment(input)

  try {
    return await persist(attachment)
  } catch (error) {
    try {
      await cleanupAttachment(attachment.attachmentDriveId)
    } catch (cleanupError) {
      await cleanupFailureRecorder(attachment.attachmentDriveId)
      throw new TransactionSaveAndCleanupError(error, cleanupError, attachment.attachmentDriveId)
    }
    throw error
  }
}

export async function downloadAttachment(driveId: string): Promise<DownloadedAttachment> {
  const config = getGasConfig()
  const url = `${config.webAppUrl}?action=download&driveId=${encodeURIComponent(driveId)}&token=${encodeURIComponent(config.webAppToken)}`

  const response = await fetch(url, { redirect: 'follow' }).catch(() => undefined)
  if (!response?.ok) {
    serviceError(502, 'DRIVE_READ_FAILED', 'Bukti transaksi tidak dapat dibaca dari Google Drive')
  }

  const payload = await response.json().catch(() => undefined) as {
    success?: boolean
    name?: string
    mimeType?: string
    size?: number
    fileBase64?: string
    error?: string
  } | undefined

  if (!payload?.success || !payload?.fileBase64) {
    if (payload?.error?.toLowerCase().includes('not found')) serviceError(404, 'ATTACHMENT_NOT_FOUND', 'Bukti transaksi tidak ditemukan')
    serviceError(502, 'DRIVE_READ_FAILED', 'Metadata atau konten bukti transaksi tidak valid')
  }

  const mimeType = payload.mimeType || ''
  const size = Number(payload.size || 0)

  if (!payload.name || !isAttachmentMimeType(mimeType) || size <= 0 || size > MAX_ATTACHMENT_SIZE) {
    serviceError(502, 'DRIVE_READ_FAILED', 'Metadata bukti transaksi tidak valid')
  }

  const bytes = base64Decode(payload.fileBase64)
  if (bytes.byteLength !== size) {
    serviceError(502, 'DRIVE_READ_FAILED', 'Ukuran konten bukti transaksi tidak sesuai metadata')
  }
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    }
  })

  return {
    body: stream,
    fileName: payload.name,
    mimeType,
    size
  }
}

export async function uploadAttachment(input: AttachmentInput): Promise<AttachmentUploadResult> {
  const file = await normalizeAttachment(input)
  const config = getGasConfig()
  let driveId: string | undefined

  try {
    driveId = await uploadToDrive(config, file)
    return {
      attachmentDriveId: driveId,
      attachmentUrl: `/api/attachments/${encodeURIComponent(driveId)}`
    }
  } catch (error) {
    if (driveId) await deleteFromDrive(config, driveId)
    throw error
  }
}

export async function cleanupAttachment(driveId: string): Promise<void> {
  if (!driveId.trim()) return
  const config = getGasConfig()
  await deleteFromDrive(config, driveId)
}
