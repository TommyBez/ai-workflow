/**
 * Executable step function for Marketing Brief
 * This step captures marketing campaign details and provides them as context
 * for downstream steps like text and media generation
 */
import 'server-only'

export type BriefConfig = {
  campaignName?: string
  product?: string
  targetAudience?: string
  keyMessage?: string
  channels?: string[]
  brandVoice?: string
  requiredFormats?: string[]
  additionalContext?: string
}

export type BriefOutput = {
  brief: BriefConfig
  timestamp: number
}

export function briefStep(input: BriefConfig): BriefOutput {
  'use step'

  // Validate required fields
  if (!(input.campaignName || input.product)) {
    throw new Error(
      'At least campaign name or product is required for a marketing brief',
    )
  }

  // Return structured brief data that can be used by other steps
  return {
    brief: {
      campaignName: input.campaignName || 'Untitled Campaign',
      product: input.product || '',
      targetAudience: input.targetAudience || '',
      keyMessage: input.keyMessage || '',
      channels: input.channels || [],
      brandVoice: input.brandVoice || '',
      requiredFormats: input.requiredFormats || [],
      additionalContext: input.additionalContext || '',
    },
    timestamp: Date.now(),
  }
}
