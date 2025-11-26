/**
 * Executable step function for Video Generation
 * Uses Vercel AI SDK configured for Vercel AI Gateway
 *
 * SECURITY PATTERN - External Secret Store:
 * Step fetches credentials using workflow ID reference
 */
import 'server-only'

import type { VideoResolution } from '../constants'
import { fetchCredentials } from '../credential-fetcher'
import { uploadToBlob } from '../integrations/blob'

export type VideoAsset = {
  url: string
  width?: number
  height?: number
  format?: string
  duration?: number
  prompt: string
  thumbnailUrl?: string
}

export type GenerateVideoInput = {
  integrationId?: string
  model?: string
  script: string
  // Marketing-specific fields
  duration?: number
  resolution?: VideoResolution
  variantCount?: number
  // Context from execution
  workflowId?: string
  executionId?: string
  stepId?: string
}

export type GenerateVideoOutput = {
  assets: VideoAsset[]
  variantCount: number
  script: string
}

/**
 * Parse resolution string into width and height
 */
const RESOLUTION_PATTERN = /^(\d+)x(\d+)$/

function parseResolution(resolution?: VideoResolution): {
  width?: number
  height?: number
} {
  if (!resolution) {
    return {}
  }

  const match = resolution.match(RESOLUTION_PATTERN)
  if (match) {
    return {
      width: Number.parseInt(match[1], 10),
      height: Number.parseInt(match[2], 10),
    }
  }

  return {}
}

/**
 * Generate video using AI provider
 * This is a placeholder implementation - actual video generation
 * would depend on the specific AI provider (e.g., Runway, Pika, etc.)
 */
function generateVideoWithProvider(
  _apiKey: string,
  _script: string,
  _options: {
    model?: string
    duration?: number
    resolution?: string
  },
): Promise<{
  videoData: Buffer
  thumbnailData?: Buffer
}> {
  // For now, this is a placeholder that would be replaced with actual
  // AI SDK video generation once Vercel AI SDK supports it

  // Example structure for when video generation is available:
  // const { video } = await generateVideo({
  //   model: 'provider/model-name',
  //   prompt: script,
  //   duration: options.duration,
  //   resolution: options.resolution,
  //   headers: {
  //     Authorization: `Bearer ${apiKey}`,
  //   },
  // })

  // For now, throw a descriptive error
  throw new Error(
    'Video generation is not yet implemented. This step will be available when video generation APIs are integrated with the Vercel AI SDK.',
  )
}

export async function generateVideoStep(
  input: GenerateVideoInput,
): Promise<GenerateVideoOutput> {
  'use step'

  const credentials = input.integrationId
    ? await fetchCredentials(input.integrationId)
    : {}

  const apiKey = credentials.AI_GATEWAY_API_KEY || credentials.OPENAI_API_KEY

  if (!apiKey) {
    throw new Error(
      'AI_GATEWAY_API_KEY or OPENAI_API_KEY is not configured. Please add it in Project Integrations.',
    )
  }

  if (!input.script || input.script.trim() === '') {
    throw new Error('Script is required for video generation')
  }

  // Parse resolution
  const { width, height } = parseResolution(input.resolution)

  // Default to 1 variant if not specified, max 5
  const variantCount = Math.min(input.variantCount || 1, 5)

  // Generate videos
  const assets: VideoAsset[] = []

  // Generate each variant
  for (let i = 0; i < variantCount; i++) {
    try {
      const { videoData, thumbnailData } = await generateVideoWithProvider(
        apiKey,
        input.script,
        {
          model: input.model,
          duration: input.duration,
          resolution: input.resolution,
        },
      )

      // Upload video to Blob storage
      const videoFilename = `video-${input.executionId || 'preview'}-${i + 1}.mp4`
      const videoBlobResult = await uploadToBlob(videoData, videoFilename, {
        workflowId: input.workflowId,
        executionId: input.executionId,
        stepId: input.stepId,
        prompt: input.script,
        width,
        height,
        format: 'mp4',
        duration: input.duration,
        resolution: input.resolution,
        createdAt: new Date().toISOString(),
      })

      // Upload thumbnail if available
      let thumbnailUrl: string | undefined
      if (thumbnailData) {
        const thumbnailFilename = `video-${input.executionId || 'preview'}-${i + 1}-thumb.jpg`
        const thumbnailBlobResult = await uploadToBlob(
          thumbnailData,
          thumbnailFilename,
          {
            workflowId: input.workflowId,
            executionId: input.executionId,
            stepId: input.stepId,
            prompt: input.script,
            width,
            height,
            format: 'jpg',
            createdAt: new Date().toISOString(),
          },
        )
        thumbnailUrl = thumbnailBlobResult.url
      }

      assets.push({
        url: videoBlobResult.url,
        width,
        height,
        format: 'mp4',
        duration: input.duration,
        prompt: input.script,
        thumbnailUrl,
      })
    } catch (error) {
      console.error(`Failed to generate video variant ${i + 1}:`, error)
      // Re-throw the error since video generation is not yet implemented
      throw error
    }
  }

  if (assets.length === 0) {
    throw new Error('Failed to generate any videos')
  }

  return {
    assets,
    variantCount: assets.length,
    script: input.script,
  }
}
