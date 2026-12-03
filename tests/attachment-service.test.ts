import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanupAttachment, downloadAttachment, persistWithAttachment, uploadAttachment } from '../server/services/attachment-service'
import { TransactionSaveAndCleanupError } from '../server/utils/attachment-errors'

const runtimeConfig = {
  googleDrive: {
    serviceAccountEmail: 'luber-uploader@example.iam.gserviceaccount.com',
    privateKey: '',
    folderId: 'folder-123'
  }
}

function response(body: unknown, ok = true, status = ok ? 200 : 500): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

async function createPrivateKey(): Promise<string> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  )
  const key = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey)
  const encoded = bytesToBase64(new Uint8Array(key)).match(/.{1,64}/g)?.join('\n') ?? ''
  return `-----BEGIN PRIVATE KEY-----\n${encoded}\n-----END PRIVATE KEY-----`
}

describe('attachment service', () => {
  beforeAll(async () => {
    runtimeConfig.googleDrive.privateKey = await createPrivateKey()
    vi.stubGlobal('useRuntimeConfig', () => runtimeConfig)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('mengambil token, mengunggah file, dan mengembalikan link Drive', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response({ access_token: 'token-123' }))
      .mockResolvedValueOnce(response({ id: 'drive-file-123' }))

    const result = await uploadAttachment({
      fileName: 'bukti.pdf',
      mimeType: 'application/pdf',
      fileBase64: btoa('%PDF-1.4\nbukti transaksi')
    })

    expect(result).toEqual({
      attachmentDriveId: 'drive-file-123',
      attachmentUrl: '/api/attachments/drive-file-123'
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1]?.[0]).toContain('upload/drive/v3/files?uploadType=multipart')
  })

  it('menolak file kosong sebelum menghubungi Google Drive', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const persist = vi.fn()

    await expect(persistWithAttachment({
      fileName: 'kosong.pdf',
      mimeType: 'application/pdf',
      fileBase64: ''
    }, persist)).rejects.toMatchObject({
      statusCode: 400,
      data: { code: 'INVALID_ATTACHMENT' }
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(persist).not.toHaveBeenCalled()
  })

  it('mengembalikan error jika file private tidak dapat dibaca', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response({ access_token: 'token-123' }))
      .mockResolvedValueOnce(response({ error: 'unexpected read failure' }, false, 502))

    await expect(downloadAttachment('drive-file-456')).rejects.toMatchObject({
      statusCode: 502,
      data: { code: 'DRIVE_READ_FAILED' }
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1]?.[0]).toBe('https://www.googleapis.com/drive/v3/files/drive-file-456?fields=name,mimeType,size')
  })

  it('menghapus attachment secara eksplisit', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response({ access_token: 'token-123' }))
      .mockResolvedValueOnce(response({}, true, 204))

    await cleanupAttachment('drive-file-789')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ method: 'DELETE' })
  })

  it('membersihkan file jika penyimpanan data transaksi gagal', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response({ access_token: 'token-upload' }))
      .mockResolvedValueOnce(response({ id: 'drive-file-rollback' }))
      .mockResolvedValueOnce(response({ access_token: 'token-cleanup' }))
      .mockResolvedValueOnce(response({}, true, 204))

    await expect(persistWithAttachment({
      fileName: 'bukti.pdf',
      mimeType: 'application/pdf',
      fileBase64: btoa('%PDF-1.4\nbukti transaksi')
    }, async () => {
      throw new Error('database insert failed')
    })).rejects.toThrow('database insert failed')

    expect(fetchMock.mock.calls[3]?.[0]).toBe('https://www.googleapis.com/drive/v3/files/drive-file-rollback')
    expect(fetchMock.mock.calls[3]?.[1]).toMatchObject({ method: 'DELETE' })
  })

  it('mengembalikan error cleanup jika file tidak dapat dihapus', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response({ access_token: 'token-upload' }))
      .mockResolvedValueOnce(response({ id: 'drive-file-cleanup-failed' }))
      .mockResolvedValueOnce(response({ access_token: 'token-cleanup' }))
      .mockResolvedValueOnce(response({ error: 'cleanup failed' }, false, 500))

    await expect(persistWithAttachment({
      fileName: 'bukti.pdf',
      mimeType: 'application/pdf',
      fileBase64: btoa('%PDF-1.4\nbukti transaksi')
    }, async () => {
      throw new Error('database insert failed')
    })).rejects.toBeInstanceOf(TransactionSaveAndCleanupError)

    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('mengambil file private melalui metadata lalu media endpoint', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response({ access_token: 'token-123' }))
      .mockResolvedValueOnce(response({ name: 'bukti.pdf', mimeType: 'application/pdf', size: '15' }))
      .mockResolvedValueOnce(new Response('bukti transaksi', { status: 200 }))

    const result = await downloadAttachment('drive-file-999')

    expect(result.mimeType).toBe('application/pdf')
    expect(result.size).toBe(15)
    expect(await new Response(result.body).text()).toBe('bukti transaksi')
    expect(fetchMock.mock.calls[1]?.[0]).toContain('?fields=name,mimeType,size')
    expect(fetchMock.mock.calls[2]?.[0]).toContain('?alt=media')
  })
})
