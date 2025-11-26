/**
 * Helper utilities for marketing workflows
 * Provides template building and prompt enhancement for marketing steps
 */
import type { BriefConfig } from '../steps/brief'
import { type NodeOutputs, processTemplate } from './template'

/**
 * Build a marketing-friendly prompt template that incorporates brief fields
 */
export function buildMarketingPrompt(
  baseTemplate: string,
  briefData?: BriefConfig,
  nodeOutputs?: NodeOutputs,
): string {
  let prompt = baseTemplate

  // If we have node outputs, process templates first
  if (nodeOutputs) {
    prompt = processTemplate(prompt, nodeOutputs)
  }

  // Enhance with brief data if available
  if (briefData) {
    // Replace common placeholders with brief data
    const replacements: Record<string, string> = {
      '{{campaign}}': briefData.campaignName || '',
      '{{product}}': briefData.product || '',
      '{{audience}}': briefData.targetAudience || '',
      '{{message}}': briefData.keyMessage || '',
      '{{voice}}': briefData.brandVoice || '',
      '{{channels}}': briefData.channels?.join(', ') || '',
    }

    for (const [placeholder, value] of Object.entries(replacements)) {
      prompt = prompt.replace(new RegExp(placeholder, 'g'), value)
    }
  }

  return prompt
}

/**
 * Extract brief data from node outputs
 */
export function getBriefFromOutputs(
  nodeOutputs: NodeOutputs,
): BriefConfig | undefined {
  // Look for a Brief step in the outputs
  for (const output of Object.values(nodeOutputs)) {
    if (
      output.data &&
      typeof output.data === 'object' &&
      'brief' in output.data
    ) {
      return (output.data as { brief: BriefConfig }).brief
    }
  }

  return
}

/**
 * Validate marketing workflow step order
 * Ensures Brief comes before content generation steps
 */
export function validateMarketingStepOrder(
  steps: Array<{ type: string; label: string }>,
): { valid: boolean; message?: string } {
  const briefIndex = steps.findIndex((step) => step.type === 'Brief')
  const contentSteps = [
    'Generate Text',
    'Generate Image',
    'Generate Video',
    'Post-processing',
  ]

  const firstContentIndex = steps.findIndex((step) =>
    contentSteps.includes(step.type),
  )

  // If there are content steps but no brief, warn (but don't fail)
  if (firstContentIndex !== -1 && briefIndex === -1) {
    return {
      valid: true,
      message:
        'Consider adding a Brief step at the beginning to capture campaign details',
    }
  }

  // If there's a brief, make sure it comes before content steps
  if (
    briefIndex !== -1 &&
    firstContentIndex !== -1 &&
    briefIndex > firstContentIndex
  ) {
    return {
      valid: false,
      message: 'Brief step should come before content generation steps',
    }
  }

  return { valid: true }
}
