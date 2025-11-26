// Vercel deployment configuration
export const VERCEL_DEPLOY_URL =
  'https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fvercel-labs%2Fworkflow-builder-template&project-name=workflow-builder&repository-name=workflow-builder&demo-title=Workflow%20Builder&demo-description=A%20free%2C%20open-source%20template%20for%20building%20visual%20workflow%20automation%20platforms%20with%20real%20integrations%20and%20code%20generation&demo-url=https%3A%2F%2Fworkflow-builder-template.vercel.app&demo-image=https%3A%2F%2Fraw.githubusercontent.com%2Fvercel-labs%2Fworkflow-builder-template%2Fmain%2Fscreenshot.png&env=BETTER_AUTH_SECRET,INTEGRATION_ENCRYPTION_KEY,AI_GATEWAY_API_KEY&envDescription=BETTER_AUTH_SECRET+and+INTEGRATION_ENCRYPTION_KEY+are+required+secrets.+AI_GATEWAY_API_KEY+is+optional.&stores=%5B%7B%22type%22%3A%22postgres%22%7D%5D'

// Vercel button URL for markdown
export const VERCEL_DEPLOY_BUTTON_URL = `[![Deploy with Vercel](https://vercel.com/button)](${VERCEL_DEPLOY_URL})`

// Marketing workflow constants
export const MARKETING_WORKFLOW_TYPES = {
  IMAGES: 'images',
  VIDEOS: 'videos',
  IMAGES_AND_VIDEOS: 'images_and_videos',
} as const

export type MarketingAssetType =
  (typeof MARKETING_WORKFLOW_TYPES)[keyof typeof MARKETING_WORKFLOW_TYPES]

// Step kind constants for marketing workflows
export const STEP_KINDS = {
  BRIEF: 'Brief',
  GENERATE_TEXT: 'Generate Text',
  GENERATE_IMAGE: 'Generate Image',
  GENERATE_VIDEO: 'Generate Video',
  POST_PROCESSING: 'Post-processing',
  HTTP_REQUEST: 'HTTP Request',
  DATABASE_QUERY: 'Database Query',
  CONDITION: 'Condition',
  SEND_EMAIL: 'Send Email',
  SEND_SLACK_MESSAGE: 'Send Slack Message',
  CREATE_TICKET: 'Create Ticket',
  FIND_ISSUES: 'Find Issues',
  LOG_NODE_START: 'Log Node Start',
  LOG_NODE_COMPLETE: 'Log Node Complete',
} as const

// Marketing workflow limits
export const MARKETING_LIMITS = {
  MAX_STEPS: 20,
  MAX_IMAGE_VARIANTS: 10,
  MAX_VIDEO_VARIANTS: 5,
  MAX_VARIANTS_PER_RUN: 50,
  DEFAULT_VIDEO_DURATION: 5,
  DEFAULT_IMAGE_SIZE: '1024x1024',
  DEFAULT_VIDEO_RESOLUTION: '1280x720',
} as const

// Image style presets
export const IMAGE_STYLES = {
  PHOTOGRAPHY: 'photography',
  ILLUSTRATION: 'illustration',
  DIGITAL_ART: 'digital_art',
  MINIMAL: 'minimal',
  REALISTIC: 'realistic',
} as const

export type ImageStyle = (typeof IMAGE_STYLES)[keyof typeof IMAGE_STYLES]

// Video resolution presets
export const VIDEO_RESOLUTIONS = {
  SD: '640x480',
  HD: '1280x720',
  FULL_HD: '1920x1080',
  SQUARE: '1080x1080',
  VERTICAL: '1080x1920',
} as const

export type VideoResolution =
  (typeof VIDEO_RESOLUTIONS)[keyof typeof VIDEO_RESOLUTIONS]

// Aspect ratio presets
export const ASPECT_RATIOS = {
  SQUARE: '1:1',
  LANDSCAPE: '16:9',
  PORTRAIT: '9:16',
  WIDE: '21:9',
  STORY: '9:16',
} as const

export type AspectRatio = (typeof ASPECT_RATIOS)[keyof typeof ASPECT_RATIOS]
