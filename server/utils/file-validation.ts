import { createError } from 'h3'

export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024

const MIME_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
} as const

export type AttachmentMimeType = keyof typeof MIME_TYPES

export function isAttachmentMimeType(value: string): value is AttachmentMimeType {
  return Object.hasOwn(MIME_TYPES, value)
}

export interface ValidatedFile {
  name: string
  mimeType: AttachmentMimeType
  bytes: Uint8Array
}
interface FileValidationInput {
  name: string
  mimeType?: string
  bytes: Uint8Array
}
function validationError(message: string): never {
  throw createError({
    statusCode: 400,
    statusMessage: message,
    data: { code: 'INVALID_ATTACHMENT' }
  })
}

function mimeTypeFromName(name: string): AttachmentMimeType | undefined {
  const extension = name.toLowerCase().split('.').pop()
  if (!extension) return undefined
  const entry = Object.entries(MIME_TYPES).find(([, value]) => value === extension)
  return entry?.[0] as AttachmentMimeType | undefined
}

function hasValidSignature(mimeType: AttachmentMimeType, bytes: Uint8Array): boolean {
  if (mimeType === 'application/pdf') return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'
  if (mimeType === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (mimeType === 'image/png') return bytes.slice(0, 8).every((byte, index) => byte === [137, 80, 78, 71, 13, 10, 26, 10][index])
  return new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF' && new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP'
}

export function validateAttachment(input: FileValidationInput): ValidatedFile {
  const name = input.name.trim()
  if (!name) validationError('Nama file bukti wajib diisi')
  if (name.length > 255) validationError('Nama file bukti terlalu panjang')
  if (input.bytes.byteLength === 0) validationError('File bukti tidak boleh kosong')
  if (input.bytes.byteLength > MAX_ATTACHMENT_SIZE) validationError('Ukuran file bukti maksimal 10 MiB')

  const mimeType = input.mimeType?.trim().toLowerCase() || mimeTypeFromName(name)
  if (!mimeType || !Object.hasOwn(MIME_TYPES, mimeType)) {
    validationError('Tipe file bukti hanya boleh PDF, JPG, PNG, atau WebP')
  }

  if (!hasValidSignature(mimeType as AttachmentMimeType, input.bytes)) {
    validationError('Isi file tidak sesuai dengan tipe file bukti')
  }

  return {
    name,
    mimeType: mimeType as AttachmentMimeType,
    bytes: input.bytes
  }
}
