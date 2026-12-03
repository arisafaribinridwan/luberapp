import { afterAll, describe, expect, it } from 'vitest'
import { cleanupAttachment, uploadAttachment } from '../server/services/attachment-service'

const shouldRun = process.env.RUN_GOOGLE_DRIVE_TEST === '1'
const createdDriveIds: string[] = []

if (shouldRun) {
  const privateKey = process.env.NUXT_GOOGLE_DRIVE_PRIVATE_KEY || process.env.GOOGLE_PRIVATE_KEY || ''
  const serviceAccountEmail = process.env.NUXT_GOOGLE_DRIVE_SERVICE_ACCOUNT_EMAIL || process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || ''
  const folderId = process.env.NUXT_GOOGLE_DRIVE_FOLDER_ID || process.env.GOOGLE_DRIVE_FOLDER_ID || ''

  globalThis.useRuntimeConfig = () => ({
    googleDrive: { serviceAccountEmail, privateKey, folderId }
  })
}

describe.skipIf(!shouldRun)('Google Drive connection', () => {
  afterAll(async () => {
    for (const driveId of createdDriveIds) await cleanupAttachment(driveId)
  })

  it('mengunggah fixture dan menghapusnya kembali', async () => {
    const result = await uploadAttachment({
      fileName: `luber-connection-test-${Date.now()}.pdf`,
      mimeType: 'application/pdf',
      fileBase64: btoa('%PDF-1.4\nLuber connection test\n%%EOF')
    })
    createdDriveIds.push(result.attachmentDriveId)

    expect(result.attachmentDriveId).toBeTruthy()
    expect(result.attachmentUrl).toBe(`/api/attachments/${result.attachmentDriveId}`)
  })
})
