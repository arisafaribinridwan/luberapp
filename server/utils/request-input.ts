import { getHeader, readBody, readMultipartFormData, createError } from 'h3'
import type { H3Event } from 'h3'

function textPart(value: Uint8Array | undefined): string | undefined {
  return value ? new TextDecoder().decode(value) : undefined
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export async function readMutationInput(event: H3Event): Promise<unknown> {
  const contentType = getHeader(event, 'content-type') || ''
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    const body = await readBody(event)
    if (body && typeof body === 'object' && !('attachment' in body) && 'fileBase64' in body && 'fileName' in body) {
      const source = body as Record<string, unknown>
      const { fileBase64, fileName, mimeType, ...fields } = source
      return { ...fields, attachment: { fileBase64, fileName, mimeType } }
    }
    return body
  }

  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, statusMessage: 'Payload transaksi tidak valid' })
  const input: Record<string, unknown> = {}
  let file: (typeof parts)[number] | undefined
  for (const part of parts) {
    if (part.filename) {
      if (file) throw createError({ statusCode: 400, statusMessage: 'Transaksi harus memiliki tepat satu bukti' })
      file = part
    } else if (part.name) input[part.name] = textPart(part.data)
  }
  if (file) {
    input.attachment = { fileBase64: bytesToBase64(file.data), fileName: file.filename, mimeType: file.type }
  }
  return input
}
