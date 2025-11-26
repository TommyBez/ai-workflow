/**
 * Executable step function for Generate Image action
 * Enhanced for marketing workflows with Blob storage
 *
 * SECURITY PATTERN - External Secret Store:
 * Step fetches credentials using workflow ID reference
 */
import 'server-only'

import OpenAI from 'openai'
import type { ImageStyle } from '../constants'
import { fetchCredentials } from '../credential-fetcher'
import { uploadBase64Image } from '../integrations/blob'

export type ImageAsset = {
  url: string
  width?: number
  height?: number
  format?: string
  prompt: string
}

export type GenerateImageInput = {
  integrationId?: string
  model?: string
  prompt: string
  // Marketing-specific fields
  style?: ImageStyle
  size?: string
  variantCount?: number
  aspectRatio?: string
  // Context from execution
  workflowId?: string
  executionId?: string
  stepId?: string
}

export type GenerateImageOutput = {
  assets: ImageAsset[]
  variantCount: number
  prompt: string
}

/**
 * Parse size string into width and height
 */
const SIZE_PATTERN = /^(\d+)x(\d+)$/

function parseSize(size?: string): { width?: number; height?: number } {
  if (!size) {
    return {}
  }

  const match = size.match(SIZE_PATTERN)
  if (match) {
    return {
      width: Number.parseInt(match[1], 10),
      height: Number.parseInt(match[2], 10),
    }
  }

  return {}
}

/**
 * Build enhanced prompt with style and context
 */
function buildEnhancedPrompt(basePrompt: string, style?: string): string {
  if (!style || style === 'realistic') {
    return basePrompt
  }

  const styleDescriptions: Record<string, string> = {
    photography: 'professional photography style, high quality, realistic',
    illustration: 'illustration style, artistic, hand-drawn aesthetic',
    digital_art: 'digital art style, modern, stylized',
    minimal: 'minimal style, clean, simple composition',
  }

  const styleDesc = styleDescriptions[style]
  if (styleDesc) {
    return `${basePrompt}, ${styleDesc}`
  }

  return basePrompt
}

export async function generateImageStep(
  input: GenerateImageInput,
): Promise<GenerateImageOutput> {
  'use step'

  const credentials = input.integrationId
    ? await fetchCredentials(input.integrationId)
    : {}

  const apiKey = credentials.OPENAI_API_KEY || credentials.AI_GATEWAY_API_KEY

  if (!apiKey) {
    throw new Error(
      'OPENAI_API_KEY or AI_GATEWAY_API_KEY is not configured. Please add it in Project Integrations.',
    )
  }

  if (!input.prompt || input.prompt.trim() === '') {
    throw new Error('Prompt is required for image generation')
  }

  // Build enhanced prompt with style
  const enhancedPrompt = buildEnhancedPrompt(input.prompt, input.style)

  // Parse size
  const { width, height } = parseSize(input.size)

  // Default to 1 variant if not specified
  const variantCount = Math.min(input.variantCount || 1, 10)

  const openai = new OpenAI({ apiKey })

  // Generate images
  const assets: ImageAsset[] = []

  // DALL-E 3 can only generate 1 image per call
  const modelName = input.model || 'dall-e-3'

  // Generate each variant
  for (let i = 0; i < variantCount; i++) {
    try {
      const response = await openai.images.generate({
        model: modelName,
        prompt: enhancedPrompt,
        n: 1,
        size: (input.size || '1024x1024') as
          | '256x256'
          | '512x512'
          | '1024x1024'
          | '1792x1024'
          | '1024x1792',
        response_format: 'b64_json',
        quality: 'standard',
      })

      if (!response.data?.[0]?.b64_json) {
        throw new Error('No image data returned from API')
      }

      const base64Data = response.data[0].b64_json

      // Upload to Blob storage
      const filename = `image-${input.executionId || 'preview'}-${i + 1}.png`
      const blobResult = await uploadBase64Image(base64Data, filename, {
        workflowId: input.workflowId,
        executionId: input.executionId,
        stepId: input.stepId,
        prompt: enhancedPrompt,
        width,
        height,
        format: 'png',
        createdAt: new Date().toISOString(),
      })

      assets.push({
        url: blobResult.url,
        width,
        height,
        format: 'png',
        prompt: enhancedPrompt,
      })
    } catch (error) {
      console.error(`Failed to generate image variant ${i + 1}:`, error)
      // Continue with other variants even if one fails
    }
  }

  if (assets.length === 0) {
    throw new Error('Failed to generate any images')
  }

  return {
    assets,
    variantCount: assets.length,
    prompt: enhancedPrompt,
  }
}
