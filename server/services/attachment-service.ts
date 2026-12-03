import { createError } from 'h3'
import { isAttachmentMimeType, MAX_ATTACHMENT_SIZE, validateAttachment, type ValidatedFile } from '../utils/file-validation'
import { TransactionSaveAndCleanupError } from '../utils/attachment-errors'

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive'
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const DRIVE_API_URL = 'https://www.googleapis.com/drive/v3/files'
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files'

interface DriveConfig {
  serviceAccountEmail: string
  privateKey: string
  folderId: string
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
    // The original failure remains the source of truth. Keep a safe operational record
    // when the primary database is unavailable; never log credentials or file content.
    console.error('[attachment] cleanup job could not be persisted', { driveFileId, error: (error instanceof Error) ? error.message : 'unknown error' })
  }
}

export function setCleanupFailureRecorder(recorder: CleanupFailureRecorder): void {
  cleanupFailureRecorder = recorder
}

interface DriveFileResponse {
  id?: string
}

interface DriveMetadataResponse {
  name?: string
  mimeType?: string
  size?: string
}

interface GoogleTokenResponse {
  access_token?: string
}

function serviceError(statusCode: number, code: string, message: string): never {
  throw createError({ statusCode, statusMessage: message, data: { code } })
}

function base64UrlEncode(value: string | Uint8Array): string {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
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

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

function getDriveConfig(): DriveConfig {
  const config = useRuntimeConfig().googleDrive
  const serviceAccountEmail = String(config.serviceAccountEmail || '').trim()
  const privateKey = String(config.privateKey || '').trim()
  const folderId = String(config.folderId || '').trim()

  if (!serviceAccountEmail || !privateKey || !folderId) {
    serviceError(503, 'DRIVE_NOT_CONFIGURED', 'Penyimpanan bukti transaksi belum dikonfigurasi')
  }

  return { serviceAccountEmail, privateKey, folderId }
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

function pemToBytes(privateKey: string): Uint8Array {
  const normalized = privateKey.replace(/\\n/g, '\n').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '')
  return base64Decode(normalized)
}

async function createAccessToken(config: DriveConfig): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = base64UrlEncode(JSON.stringify({
    iss: config.serviceAccountEmail,
    scope: DRIVE_SCOPE,
    aud: GOOGLE_TOKEN_URL,
    iat: now,
    exp: now + 3600
  }))
  const unsignedToken = `${header}.${claim}`

  let key: CryptoKey
  try {
    key = await crypto.subtle.importKey(
      'pkcs8',
      toArrayBuffer(pemToBytes(config.privateKey)),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    )
  } catch {
    serviceError(503, 'DRIVE_AUTH_FAILED', 'Kredensial Google Drive tidak valid')
  }

  let signature: ArrayBuffer
  try {
    signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsignedToken))
  } catch {
    serviceError(503, 'DRIVE_AUTH_FAILED', 'Kredensial Google Drive tidak valid')
  }

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsignedToken}.${base64UrlEncode(new Uint8Array(signature))}`
    })
  }).catch(() => undefined)

  if (!response?.ok) serviceError(503, 'DRIVE_AUTH_FAILED', 'Autentikasi Google Drive gagal')
  const payload = await response.json().catch(() => undefined) as GoogleTokenResponse | undefined
  if (!payload?.access_token) serviceError(503, 'DRIVE_AUTH_FAILED', 'Autentikasi Google Drive gagal')
  return payload.access_token
}

async function uploadToDrive(token: string, config: DriveConfig, file: ValidatedFile): Promise<string> {
  const metadata = new Blob([JSON.stringify({ name: file.name, parents: [config.folderId] })], { type: 'application/json' })
  const form = new FormData()
  form.append('metadata', metadata)
  form.append('file', new Blob([toArrayBuffer(file.bytes)], { type: file.mimeType }), file.name)

  const response = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form
  }).catch(() => undefined)

  if (!response?.ok) serviceError(502, 'DRIVE_UPLOAD_FAILED', 'Upload bukti transaksi ke Google Drive gagal')
  const payload = await response.json().catch(() => undefined) as DriveFileResponse | undefined
  if (!payload?.id) serviceError(502, 'DRIVE_UPLOAD_FAILED', 'Google Drive tidak mengembalikan ID file')
  return payload.id
}

async function deleteFromDrive(token: string, driveId: string): Promise<void> {
  const response = await fetch(`${DRIVE_API_URL}/${encodeURIComponent(driveId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  }).catch(() => undefined)

  if (!response?.ok && response?.status !== 404) {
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
  const config = getDriveConfig()
  const token = await createAccessToken(config)
  const encodedId = encodeURIComponent(driveId)
  const metadataResponse = await fetch(`${DRIVE_API_URL}/${encodedId}?fields=name,mimeType,size`, {
    headers: { Authorization: `Bearer ${token}` }
  }).catch(() => undefined)

  if (!metadataResponse?.ok) {
    if (metadataResponse?.status === 404) serviceError(404, 'ATTACHMENT_NOT_FOUND', 'Bukti transaksi tidak ditemukan')
    serviceError(502, 'DRIVE_READ_FAILED', 'Bukti transaksi tidak dapat dibaca')
  }

  const metadata = await metadataResponse.json().catch(() => undefined) as DriveMetadataResponse | undefined
  const mimeType = metadata?.mimeType || ''
  const size = metadata?.size ? Number(metadata.size) : undefined
  if (!metadata?.name || !isAttachmentMimeType(mimeType) || size === undefined || !Number.isSafeInteger(size) || size < 0 || size > MAX_ATTACHMENT_SIZE) {
    serviceError(502, 'DRIVE_READ_FAILED', 'Metadata bukti transaksi tidak valid')
  }

  const mediaResponse = await fetch(`${DRIVE_API_URL}/${encodedId}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` }
  }).catch(() => undefined)
  if (!mediaResponse?.ok || !mediaResponse.body) {
    if (mediaResponse?.status === 404) serviceError(404, 'ATTACHMENT_NOT_FOUND', 'Bukti transaksi tidak ditemukan')
    serviceError(502, 'DRIVE_READ_FAILED', 'Bukti transaksi tidak dapat diunduh')
  }

  return { body: mediaResponse.body, fileName: metadata.name, mimeType, size }
}

export async function uploadAttachment(input: AttachmentInput): Promise<AttachmentUploadResult> {
  const file = await normalizeAttachment(input)
  const config = getDriveConfig()
  const token = await createAccessToken(config)
  let driveId: string | undefined

  try {
    driveId = await uploadToDrive(token, config, file)
    return {
      attachmentDriveId: driveId,
      attachmentUrl: `/api/attachments/${encodeURIComponent(driveId)}`
    }
  } catch (error) {
    if (driveId) await deleteFromDrive(token, driveId)
    throw error
  }
}
export async function cleanupAttachment(driveId: string): Promise<void> {
  if (!driveId.trim()) return
  const config = getDriveConfig()
  const token = await createAccessToken(config)
  await deleteFromDrive(token, driveId)
}
