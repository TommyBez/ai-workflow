/**
 * Vercel Blob integration for asset storage
 * Provides helper functions to upload and manage media assets
 */
import 'server-only'

export type BlobAssetMetadata = {
  workflowId?: string
  executionId?: string
  stepId?: string
  prompt?: string
  width?: number
  height?: number
  format?: string
  duration?: number
  resolution?: string
  createdAt: string
}

export type BlobUploadResult = {
  url: string
  pathname: string
  downloadUrl: string
  contentType?: string
  contentDisposition?: string
}

/**
 * Upload a file to Vercel Blob storage
 * Uses the @vercel/blob package (to be installed)
 */
export async function uploadToBlob(
  file: Buffer | Uint8Array | Blob,
  filename: string,
  _metadata: BlobAssetMetadata,
): Promise<BlobUploadResult> {
  // Check if Vercel Blob token is available
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN

  if (!blobToken) {
    throw new Error(
      'BLOB_READ_WRITE_TOKEN is not configured. Please add it as an environment variable.',
    )
  }

  // Import @vercel/blob dynamically
  const { put } = await import('@vercel/blob')

  // Convert to Buffer if needed for compatibility
  let fileBuffer: Buffer
  if (file instanceof Uint8Array && !(file instanceof Buffer)) {
    fileBuffer = Buffer.from(file)
  } else if (file instanceof Blob) {
    fileBuffer = Buffer.from(await file.arrayBuffer())
  } else {
    fileBuffer = file as Buffer
  }

  // Upload the file
  const blob = await put(filename, fileBuffer, {
    access: 'public',
    token: blobToken,
    addRandomSuffix: true,
  })

  return {
    url: blob.url,
    pathname: blob.pathname,
    downloadUrl: blob.downloadUrl,
    contentType: blob.contentType,
    contentDisposition: blob.contentDisposition,
  }
}

/**
 * Upload base64 image data to Blob
 */
export function uploadBase64Image(
  base64Data: string,
  filename: string,
  metadata: BlobAssetMetadata,
): Promise<BlobUploadResult> {
  // Convert base64 to buffer
  const buffer = Buffer.from(base64Data, 'base64')

  return uploadToBlob(buffer, filename, metadata)
}

/**
 * Upload image from URL to Blob
 */
export async function uploadImageFromUrl(
  imageUrl: string,
  filename: string,
  metadata: BlobAssetMetadata,
): Promise<BlobUploadResult> {
  // Fetch the image
  const response = await fetch(imageUrl)
  if (!response.ok) {
    throw new Error(`Failed to fetch image from URL: ${response.statusText}`)
  }

  const buffer = Buffer.from(await response.arrayBuffer())

  return uploadToBlob(buffer, filename, metadata)
}

/**
 * Delete a file from Vercel Blob
 */
export async function deleteFromBlob(url: string): Promise<void> {
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN

  if (!blobToken) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured')
  }

  const { del } = await import('@vercel/blob')
  await del(url, { token: blobToken })
}

/**
 * List all blobs with a specific prefix
 */
export async function listBlobs(prefix?: string): Promise<
  Array<{
    url: string
    pathname: string
    size: number
    uploadedAt: Date
  }>
> {
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN

  if (!blobToken) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured')
  }

  const { list } = await import('@vercel/blob')
  const result = await list({
    token: blobToken,
    prefix,
  })

  return result.blobs
}
