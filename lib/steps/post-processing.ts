/**
 * Executable step function for Post-processing / Formatting
 * Handles image and video transformations like resize, crop, aspect ratio changes
 */
import 'server-only'

export type TransformationType =
  | 'resize'
  | 'crop'
  | 'aspectRatio'
  | 'overlay'
  | 'filter'

export type TransformationConfig = {
  type: TransformationType
  width?: number
  height?: number
  aspectRatio?: string
  cropX?: number
  cropY?: number
  cropWidth?: number
  cropHeight?: number
  overlayUrl?: string
  filter?: string
}

export type PostProcessingInput = {
  assetUrls: string[]
  transformations: TransformationConfig[]
  outputFormat?: string
  // Context from execution
  workflowId?: string
  executionId?: string
  stepId?: string
}

export type ProcessedAsset = {
  originalUrl: string
  processedUrl: string
  width?: number
  height?: number
  format?: string
  transformations: string[]
}

export type PostProcessingOutput = {
  assets: ProcessedAsset[]
  processedCount: number
}

/**
 * Apply transformations to an asset using external image/video processing API
 * This is a placeholder that would integrate with services like:
 * - Cloudinary
 * - imgix
 * - Sharp (for server-side processing)
 * - FFmpeg (for video processing)
 */
function applyTransformations(
  _assetUrl: string,
  _transformations: TransformationConfig[],
  _outputFormat?: string,
): Promise<{
  processedUrl: string
  width?: number
  height?: number
  format?: string
}> {
  // For now, this is a placeholder implementation
  // In a real implementation, this would:
  // 1. Download the asset from the URL
  // 2. Apply each transformation in sequence
  // 3. Upload the processed asset back to blob storage
  // 4. Return the new URL

  // Example implementation using Sharp for images:
  // const response = await fetch(assetUrl)
  // const buffer = Buffer.from(await response.arrayBuffer())
  // let image = sharp(buffer)
  //
  // for (const transform of transformations) {
  //   switch (transform.type) {
  //     case 'resize':
  //       image = image.resize(transform.width, transform.height)
  //       break
  //     case 'crop':
  //       image = image.extract({
  //         left: transform.cropX || 0,
  //         top: transform.cropY || 0,
  //         width: transform.cropWidth || 100,
  //         height: transform.cropHeight || 100,
  //       })
  //       break
  //     // ... other transformations
  //   }
  // }
  //
  // const processedBuffer = await image.toBuffer()
  // Upload to blob storage and return URL

  throw new Error(
    'Post-processing is not yet implemented. This step will be available in a future version.',
  )
}

export async function postProcessingStep(
  input: PostProcessingInput,
): Promise<PostProcessingOutput> {
  'use step'

  if (!input.assetUrls || input.assetUrls.length === 0) {
    throw new Error('At least one asset URL is required for post-processing')
  }

  if (!input.transformations || input.transformations.length === 0) {
    throw new Error(
      'At least one transformation is required for post-processing',
    )
  }

  const processedAssets: ProcessedAsset[] = []

  // Process each asset
  for (const assetUrl of input.assetUrls) {
    try {
      const result = await applyTransformations(
        assetUrl,
        input.transformations,
        input.outputFormat,
      )

      processedAssets.push({
        originalUrl: assetUrl,
        processedUrl: result.processedUrl,
        width: result.width,
        height: result.height,
        format: result.format,
        transformations: input.transformations.map((t) => t.type),
      })
    } catch (error) {
      console.error(`Failed to process asset ${assetUrl}:`, error)
      // Continue with other assets even if one fails
    }
  }

  if (processedAssets.length === 0) {
    throw new Error('Failed to process any assets')
  }

  return {
    assets: processedAssets,
    processedCount: processedAssets.length,
  }
}
