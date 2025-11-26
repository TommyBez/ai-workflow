## Relevant Files

- `app/workflows/page.tsx` - Existing workflows list UI to review and extend for marketing-focused metadata (asset types, tags, campaign/client labels).
- `app/workflows/[workflowId]/page.tsx` - Workflow detail and builder UI; will be extended for marketing step types, configuration panels, and execution views.
- `app/api/workflows/route.ts` - API route for listing/creating workflows; may need marketing-specific fields (asset types, labels).
- `app/api/workflows/create/route.ts` - API route for workflow creation; may need to accept additional marketing metadata.
- `app/api/workflows/[workflowId]/route.ts` - API route for fetching/updating a single workflow; ensure compatibility with new step types and metadata.
- `app/api/workflows/[workflowId]/executions/route.ts` - API route for listing executions; ensure it returns marketing-relevant fields and media asset info.
- `app/api/workflows/executions/[executionId]/status/route.ts` - API route to poll execution status; will be used for real-time run status in the UI.
- `app/api/workflows/executions/[executionId]/logs/route.ts` - API route to fetch execution logs; extend to include image/video asset metadata and URLs.
- `app/api/workflow/[workflowId]/execute/route.ts` - API route to execute a workflow; ensure it can run marketing workflows and return media asset references.
- `app/api/workflow-log/route.ts` - Existing logging endpoint; verify usage and extend if needed for marketing logs.
- `lib/steps/index.ts` - Step registry; register new marketing step types (e.g., input/brief, video generation, post-processing) alongside existing steps.
- `lib/steps/generate-text.ts` - Existing text generation step; reused and possibly wrapped with marketing-friendly defaults.
- `lib/steps/generate-image.ts` - Existing image generation step; reused and extended to store outputs in Vercel Blob with marketing metadata.
- `lib/steps/database-query.ts`, `lib/steps/http-request.ts`, etc. - Generic steps that can be reused for post-processing and integrations.
- `lib/workflow-executor.server.ts` - Server-side workflow execution engine; ensure linear marketing workflows and new step types integrate cleanly.
- `lib/workflow-executor.workflow.ts` - Workflow runtime wiring; confirm marketing workflows are executed using the same engine.
- `lib/workflow-store.ts` - Workflow store (likely Jotai-based) backing the builder; extend to support marketing metadata and step types.
- `lib/db/schema.ts` - Database schema; confirm existing workflow/execution/log tables support required marketing fields (asset types, tags, campaign/client, media metadata) and adjust if needed.
- `lib/db/integrations.ts` - Database integrations; may be relevant if marketing workflows depend on integration configuration.
- `lib/integrations/vercel.ts` - Vercel integration; extend or reuse for Vercel Blob storage of image/video assets.
- `lib/api-client.ts` - Type-safe API client; extend with any new workflow/asset/media-related endpoints and types.
- `lib/constants.ts` - Central place for marketing-related enums (asset types, step kind identifiers, limits).
- `lib/utils/template.ts` - Utility for templating prompts and parameters, useful for marketing copy and asset generation.
- `components/workflow/workflow-canvas.tsx` - Visual canvas for workflows (React Flow); ensure it supports linear marketing workflows and marketing-oriented labels.
- `components/workflow/workflow-toolbar.tsx` - Toolbar above the canvas; add marketing-specific actions (e.g., create from template, run workflow).
- `components/workflow/workflow-runs.tsx` - Execution list UI for workflows; extend to show marketing-specific metadata and media asset links.
- `components/workflow/config/node-config-panel.tsx` - Side panel for configuring workflow nodes; extend to support marketing step configuration forms.
- `components/workflow/nodes/trigger-node.tsx` - Trigger/input node; adapt or wrap as the "Input / Brief" step for marketing workflows.
- `components/workflow/nodes/action-node.tsx` - Generic action node; used for text/image/video/post-processing steps.
- `components/workflow/config/action-config.tsx` - Configuration UI for action nodes; extend for marketing text/image/video/post-processing step fields.
- `components/workflow/config/trigger-config.tsx` - Configuration UI for trigger/input node; adapt to marketing brief fields (campaign, audience, channels, etc.).
- `components/workflow/config/condition-config.tsx` - For future extensibility (branching), ensure no regressions while keeping v1 linear.
- `components/workflow/config/schema-builder.tsx` - If used for structured inputs, reuse for marketing brief schemas.
- `components/ui/card.tsx`, `components/ui/button.tsx`, `components/ui/input.tsx`, `components/ui/select.tsx`, etc. - UI primitives used to build marketing-friendly forms and views.
- `example-workflow.json` - Reference/example; may inspire how to encode a marketing example workflow.

## Instructions for Completing Tasks

**IMPORTANT:** As you complete each task, you must check it off in this markdown file by changing `- [ ]` to `- [x]`. This helps track progress and ensures you don't skip any steps.

Update the file after completing each sub-task, not just after completing an entire parent task.

## Tasks

- [ ] 1.0 Implement backend support for marketing workflows (steps, execution, Vercel Blob media storage)
  - [ ] 1.1 Define or extend a workflow type/enum to distinguish marketing workflows or to support `assetTypes` (images, videos, images + videos) in the workflow model.
  - [ ] 1.2 Update workflow-related TypeScript types (in `lib/api-client.ts`, `lib/workflow-store.ts`, and any shared types) to include marketing-specific metadata: asset types, tags/labels, campaign/client fields.
  - [ ] 1.3 Ensure the workflow data model (in `lib/db/schema.ts`) can store these new fields; if required, update the schema and generate/apply migrations using the prescribed workflow for this repo.
  - [ ] 1.4 Add or extend a marketing **Input / Brief** step type in `lib/steps` (e.g., `brief.ts` or an adaptation of the trigger step) that captures campaign name, product, target audience, key message, channels, brand voice, and required formats.
  - [ ] 1.5 Wire the brief step into the step registry in `lib/steps/index.ts` so it is available to the executor and UI.
  - [ ] 1.6 Ensure existing **Text Generation** step (`generate-text.ts`) can consume fields from the brief step via the workflow context and template utilities, using marketing-friendly prompt templates.
  - [ ] 1.7 Ensure existing **Image Generation** step (`generate-image.ts`) can:
    - [ ] 1.7.1 Accept marketing-specific parameters (style, size, number of variants) and references to text outputs (e.g., headlines, scripts).
    - [ ] 1.7.2 Store each generated image in **Vercel Blob** using or extending patterns in `lib/integrations/vercel.ts`.
    - [ ] 1.7.3 Attach metadata fields required by the PRD (workflow ID/version, execution ID, step ID, prompts, dimensions, format, created timestamp).
  - [ ] 1.8 Introduce a new **Video Generation** step module in `lib/steps` (e.g., `generate-video.ts`):
    - [ ] 1.8.1 Define a step config type (provider-agnostic) with script input, duration, resolution, and variant count.
    - [ ] 1.8.2 Implement step execution logic calling the chosen video generation provider.
    - [ ] 1.8.3 Store videos in **Vercel Blob** with the same metadata pattern as images.
    - [ ] 1.8.4 Register the video step in `lib/steps/index.ts`.
  - [ ] 1.9 (Optional v1) Define a **Post-processing / formatting** step that can call external APIs (via `http-request` or similar) for resizing, cropping, overlays, or aspect ratio exports, reusing existing step infrastructure.
  - [ ] 1.10 Ensure the workflow executor in `lib/workflow-executor.server.ts` correctly enforces a **linear** step sequence for marketing workflows (no branching/loops) and that new step types behave consistently with existing ones.
  - [ ] 1.11 Verify that workflow execution logs include references to media assets (image/video URLs, basic parameters) for each step.
  - [ ] 1.12 Add or extend any shared constants (e.g., max variants, default durations) in `lib/constants.ts` and reference them from steps and the UI.

- [ ] 2.0 Extend workflow builder UI for marketing workflows (definition, editing, validation)
  - [ ] 2.1 Update workflow creation/editing UI in `app/workflows/page.tsx` and/or `app/workflows/[workflowId]/page.tsx` to include marketing workflow metadata:
    - [ ] 2.1.1 Name (required) and description (optional).
    - [ ] 2.1.2 Asset types: `images`, `videos`, or `images + videos` (e.g., via `select` or radio group).
    - [ ] 2.1.3 Tags/labels (campaign name, client name, channel).
  - [ ] 2.2 Update the workflow builder canvas (`components/workflow/workflow-canvas.tsx`) to present a linear flow layout suitable for marketing workflows (e.g., left-to-right or top-to-bottom ordered steps).
  - [ ] 2.3 Extend the node configuration panel (`components/workflow/config/node-config-panel.tsx`) to:
    - [ ] 2.3.1 Recognize and render the marketing **Input / Brief** step with fields for campaign name, product, target audience, key message, channels, brand voice, formats.
    - [ ] 2.3.2 Provide marketing-friendly labels and helper text for the **Text Generation** step (e.g., headlines, descriptions, scripts).
    - [ ] 2.3.3 Provide configuration UI for **Image Generation** (prompts, style, size, variants, references to previous step outputs).
    - [ ] 2.3.4 Provide configuration UI for **Video Generation** (script source, duration, resolution, variants).
    - [ ] 2.3.5 (Optional) Provide UI for **Post-processing** steps if implemented.
  - [ ] 2.4 Ensure the trigger/input node (`components/workflow/nodes/trigger-node.tsx` and `components/workflow/config/trigger-config.tsx`) is adapted or wrapped to represent the marketing brief step in the canvas.
  - [ ] 2.5 Add validation rules at the UI level so that required fields for each step type must be filled before the workflow can be saved or executed (FR-8), e.g., via form validation logic in the config panel.
  - [ ] 2.6 Ensure the builder enforces a **linear** sequence visually and structurally (no branching edges allowed), potentially by restricting edge creation in `workflow-canvas.tsx`.
  - [ ] 2.7 Add marketing-friendly empty states and helper copy in the builder (e.g., “Start by adding a Campaign Brief step”).
  - [ ] 2.8 Confirm all new UI components use existing design system primitives from `components/ui` and follow the app’s styling.

- [ ] 3.0 Implement workflow run experience and asset previews for images and videos
  - [ ] 3.1 Add or update a dedicated **Run** view/button for a workflow (likely in `app/workflows/[workflowId]/page.tsx` or a child component) that allows users to initiate an execution.
  - [ ] 3.2 Implement a **run form** that collects any required runtime inputs not fixed at definition time (e.g., specific campaign instance details, audiences, messages), reusing marketing brief fields where appropriate.
  - [ ] 3.3 Wire the run action to call the execution API (`app/api/workflow/[workflowId]/execute/route.ts`) via the type-safe client in `lib/api-client.ts`.
  - [ ] 3.4 Implement real-time or near real-time **execution status** UI (pending/in progress/succeeded/failed per step):
    - [ ] 3.4.1 Poll the execution status route (`app/api/workflows/executions/[executionId]/status/route.ts`) until completion.
    - [ ] 3.4.2 Display current step and completed steps with clear status indicators.
    - [ ] 3.4.3 Surface error messages from failed steps in a readable way.
  - [ ] 3.5 Extend the execution logs view (`components/workflow/workflow-runs.tsx` and `app/api/workflows/[workflowId]/executions/route.ts` / `.../logs/route.ts`) to show:
    - [ ] 3.5.1 Start and end time of each run.
    - [ ] 3.5.2 Per-step status and key parameters (excluding secrets).
    - [ ] 3.5.3 Links to generated image and video assets.
  - [ ] 3.6 Implement **image previews** for generated assets:
    - [ ] 3.6.1 Display thumbnails for images using URLs returned from Vercel Blob.
    - [ ] 3.6.2 Allow clicking a thumbnail to view a larger version in a dialog or separate panel.
  - [ ] 3.7 Implement **video previews** for generated assets:
    - [ ] 3.7.1 Use a video player component (e.g., `<video>` tag) where browser-supported, given Blob URLs.
    - [ ] 3.7.2 Fallback to a thumbnail + download link if in-browser playback is not supported.
  - [ ] 3.8 Ensure execution history and generated assets are filterable by campaign and client labels (FR-17), at least in the executions list view.
  - [ ] 3.9 Implement “Rerun workflow” functionality from the execution detail or workflow detail, reusing previous inputs by default but allowing edits (FR-12).
  - [ ] 3.10 (Optional v1) Explore “retry from failed step” behavior, reusing prior outputs where feasible, and note any technical constraints.

- [ ] 4.0 Add marketing workflow templates, organization features, and quality safeguards
  - [ ] 4.1 Define a small set of marketing workflow templates in code or configuration (FR-19), for example:
    - [ ] 4.1.1 "Paid social ads pack" (image + short video variants).
    - [ ] 4.1.2 "Product launch social kit" (multiple image formats).
    - [ ] 4.1.3 "Announcement teaser video" (short video script + visuals).
  - [ ] 4.2 Implement a way to **create workflows from templates** (FR-20):
    - [ ] 4.2.1 Add UI controls (e.g., template selector) in the workflows list or creation flow.
    - [ ] 4.2.2 Implement backend logic to clone template definitions into new workflows, allowing edits.
  - [ ] 4.3 Ensure workflows can be **duplicated** (FR-3) and **archived/deactivated** (FR-4) through both the UI and API.
  - [ ] 4.4 Add filters and/or views for organizing workflows and executions by campaign, client, and channel (FR-17).
  - [ ] 4.5 Verify that all new behavior respects the existing authentication/authorization model (FR-18), ensuring users only see permitted workflows and runs.
  - [ ] 4.6 Add guardrails and limits for performance and cost (FR-26–FR-30 equivalents from the PRD), such as:
    - [ ] 4.6.1 Max steps per workflow in v1.
    - [ ] 4.6.2 Max number of image/video variants per step/run.
    - [ ] 4.6.3 Reasonable timeouts and error messages when providers fail.
  - [ ] 4.7 Add helpful empty states for no workflows, no executions, and no assets yet, highlighting templates and common next actions.
  - [ ] 4.8 Perform an end-to-end QA pass:
    - [ ] 4.8.1 Create each template workflow and run it with sample inputs.
    - [ ] 4.8.2 Confirm images and videos are generated, stored in Vercel Blob, and visible in the UI with working previews/links.
    - [ ] 4.8.3 Validate that logs, reruns, and archival behave correctly.
  - [ ] 4.9 Run `pnpm type-check` and `pnpm fix`, resolve any issues, and rerun until all checks pass.
