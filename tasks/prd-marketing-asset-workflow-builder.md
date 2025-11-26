## 1. Introduction / Overview

This PRD describes a **specialized marketing workflow builder** that sits on top of the existing AI workflow application boilerplate.
It enables **in-house marketing teams and agencies** to design and run repeatable workflows that generate **marketing assets (images and videos)** from structured inputs (e.g. campaign brief, target audience, channels).

The goal is to provide a **production-ready, opinionated workflow experience for marketing use cases**: users can define linear workflows composed of AI steps (prompting, image generation, video generation, post-processing), execute them reliably, and retrieve generated media assets stored in **Vercel Blob** with appropriate metadata and logs.

### 1.1 Existing Platform Capabilities to Reuse

- **Visual workflow editor and store**: Reuse the existing React Flow–based canvas and Jotai workflow store (nodes, edges, selection, autosave, undo/redo, execution status) rather than introducing a new graph editor.
- **Execution engine and logging**: Reuse the server-side workflow executor and existing `workflows`, `workflow_executions`, and `workflow_execution_logs` tables to run marketing workflows and capture per-step logs.
- **Steps and integrations**: Reuse existing action steps for generating text and images, HTTP requests, database queries, email, Slack, and ticketing. New marketing-specific behavior (video generation, Vercel Blob storage) must be implemented as additional step modules registered in the same step registry.
- **API client and routes**: Reuse the type-safe API client and workflow/AI API routes for CRUD operations, executions, status polling, and AI workflow generation, rather than creating parallel endpoints.
- **Auth and users**: Reuse the current authentication and user model (including anonymous sessions and per-user workflow ownership) without introducing a separate identity or permission system for marketing workflows.

## 2. Goals

1. **Enable non-technical marketing users to define reusable workflows** for generating image and video assets, using a visual/structured builder on top of the existing workflow engine.
2. **Support both images and videos as first-class outputs** in v1, with consistent handling (storage, URLs, metadata, logs) for both media types.
3. **Provide reliable, production-ready workflow execution** with clear step-by-step status, error handling, and persisted execution logs suitable for debugging and auditing.
4. **Store all generated media assets in Vercel Blob**, exposing stable URLs that can be accessed via the UI and API.
5. **Support core personas (in‑house teams and agencies)** by allowing workflows to be organized and reused across campaigns/clients without deep technical knowledge.
6. **Design the workflow model and builder UI so that future extensions (branches, conditions, subflows) are possible** without major breaking changes, while keeping v1 limited to simple linear flows.
7. **Minimize net-new infrastructure** by reusing the existing visual editor, execution engine, steps, integrations, API client, and database schema, adding only marketing-specific configuration, new steps where necessary (for example, video generation and Vercel Blob storage), and targeted UI.


## 3. User Stories

1. **Marketing Manager (in‑house)**
   - As a marketing manager, I want to define a reusable "social campaign" workflow that takes a campaign brief and generates a set of images and short promo videos, so that I can produce consistent assets for each new campaign without starting from scratch.

2. **Agency Account Manager**
   - As an agency account manager, I want to create a workflow per client that encodes their brand guidelines and preferred formats, so that junior team members can run the workflow and generate on‑brand assets without having to remember all the details.

3. **Growth Marketer / Product Marketer**
   - As a growth marketer, I want to run a workflow multiple times with slightly different inputs (e.g. different audiences, messages), so that I can quickly generate variant images and videos for A/B testing.

4. **Designer Collaborator**
   - As a designer, I want to see the prompts, parameters, and assets produced by each workflow run, so that I can tweak inputs, choose the best variants, and export final assets to my design tools.

5. **Team Lead / Admin**
   - As a team lead, I want to see a history of workflow executions and generated assets per campaign or client, so that I can track how often workflows are used and what assets have been produced.


## 4. Functional Requirements

### 4.1 Workflow Definition & Management

1. **FR-1: Create workflows**
   - The system must allow users to **create a new marketing workflow** with:
     - Name (required)
     - Description (optional)
     - Asset types: `images`, `videos`, or `images + videos`
     - Optional tags/labels (e.g. campaign name, client name, channel: "Paid social", "Organic", etc.).

2. **FR-2: Edit workflows**
   - The system must allow users to **edit an existing workflow** (metadata and steps) via the builder UI.
   - Edits must be version-safe (e.g. existing past executions remain tied to the workflow definition at the time of run; implementation detail can be versioning or immutable logs).

3. **FR-3: Duplicate workflows**
   - The system must allow users to **duplicate an existing workflow** as a starting point for a new one, copying steps and metadata.

4. **FR-4: Archive / deactivate workflows**
   - The system must allow users to **archive or deactivate** workflows so they no longer appear as primary options for running, while preserving execution history.


### 4.2 Workflow Structure (v1: Linear Only)

5. **FR-5: Linear step sequence**
   - Workflows in v1 must be **linear sequences of steps** without branches, loops, or parallelism.
   - Steps are executed strictly in order (Step 1 → Step 2 → ...).

6. **FR-6: Step types (marketing-focused)**
   - The builder must support at least the following **step types**:
     1. **Input / Brief step**: structured form to capture campaign details (e.g. campaign name, product, target audience, key message, channels, brand voice, required formats).
     2. **Text generation step**: uses AI to generate copy (e.g. headlines, descriptions, script text) based on previous inputs/steps.
     3. **Image generation step**: uses AI to generate one or more images given prompts and parameters (size, style, number of variants, etc.).
     4. **Video generation step**: uses AI to generate videos (e.g. short promo clips) based on script/brief, including parameters like duration and resolution where supported.
     5. **Post-processing / formatting step** (optional for v1, but at least conceptually supported): resizing/cropping, overlaying simple text or logos, or exporting in specific aspect ratios.
   - Implementation notes (reuse): Text and image steps must reuse the existing generic AI text/image action steps; the video step must be implemented as a new step module registered in the existing step registry; the input/brief step should be modeled using the existing trigger configuration or a thin wrapper action; post-processing should reuse generic HTTP or automation steps where possible (for example, calling external image/video tooling APIs).

7. **FR-7: Step configuration UI**
   - Each step must have a **configuration panel** where users can:
     - Set step name/label (e.g. "Generate product hero images").
     - Configure prompts and parameters (with defaults and helper text).
     - Reference outputs from previous steps (e.g. use generated copy as video script).

8. **FR-8: Validation**
   - The builder must validate that required fields for each step type are filled in before the workflow can be saved or executed.


### 4.3 Execution Experience

9. **FR-9: Run workflow from UI**
   - Users must be able to **run a workflow from a dedicated "Run" view** or button.
   - Before starting, the system must present a **run form** with any required inputs not yet fixed in the definition (e.g. campaign name, target audience, specific product details).

10. **FR-10: Execution progress & status**
    - The system must display **real-time or near real-time status** for each step:
      - Pending
      - In progress
      - Succeeded
      - Failed (with error message)
    - Users must be able to see which step is currently running and which have completed.

11. **FR-11: Execution logs**
    - For each run, the system must store and display:
      - Start and end time
      - Status of each step
      - Key inputs/parameters used per step (excluding sensitive secrets)
      - Links to generated assets (images/videos)
    - Logs must be accessible from the workflow detail and from an "executions" list.

12. **FR-12: Rerun / retry**
    - Users must be able to **rerun a full workflow** using the same or modified inputs.
    - (Optional v1, nice-to-have) Users can retry from a failed step, reusing prior outputs.


### 4.4 Media Asset Generation & Storage (Vercel Blob)

13. **FR-13: Image generation outputs**
    - When an image generation step runs, the system must:
      - Generate the requested images via the configured AI provider(s).
      - Store each generated image in **Vercel Blob**.
      - Associate each stored image with:
        - Workflow ID and version (or equivalent)
        - Execution ID
        - Step ID
        - Metadata such as prompts, dimensions, format, created timestamp.

14. **FR-14: Video generation outputs**
    - When a video generation step runs, the system must:
      - Generate the requested videos via the configured AI provider(s).
      - Store each generated video in **Vercel Blob**.
      - Associate each video with the same metadata pattern as images (workflow, execution, step, parameters).

15. **FR-15: Asset URLs**
    - The system must expose **stable, access-controlled URLs** for each asset stored in Vercel Blob.
    - These URLs must be visible in the UI for preview/download and accessible via API as part of execution results.

16. **FR-16: Asset preview in UI**
    - For images: the UI must render thumbnails and allow clicking to view full-size assets.
    - For videos: the UI must render a playable preview (where browser-supported), or at least show a thumbnail and download link.


### 4.5 Organization for Teams and Agencies

17. **FR-17: Campaign / client association**
    - Each workflow may optionally be associated with a **campaign** and/or **client** label/field.
    - Execution history and generated assets must be filterable by these labels.

18. **FR-18: Permissions / access model**
    - The new builder must respect the **existing authentication and authorization model** (e.g. per-user or per-organization access) from the current application boilerplate.
    - Users must only see workflows and executions they are permitted to access.


### 4.6 Templates & Onboarding

19. **FR-19: Built-in workflow templates**
    - The system should ship with **a small set of pre-configured templates**, such as:
      - "Paid social ads pack" (image + short video variants)
      - "Product launch social kit" (multiple image formats)
      - "Announcement teaser video" (short video script + visuals)

20. **FR-20: Create from template**
    - Users must be able to **create a new workflow from a template**, then customize it.


## 5. Non-Goals (Out of Scope for v1)

1. **Full BPMN-style builder**: No support for branches, conditional routing, loops, or parallel steps in v1.
2. **Advanced approval workflows**: No multi-step human approval chains, role-based approvals, or complex review states beyond basic viewing and rerunning.
3. **Full digital asset management (DAM)**: No advanced asset library features like complex taxonomy, advanced search, permissions per asset, or lifecycle policies beyond what is minimally required for retrieval.
4. **In-app rich video editing**: No timeline editor or complex editing; the system only generates video files that can be further edited elsewhere.
5. **Direct publishing to external ad platforms or CMS**: v1 will not push assets directly to Meta Ads, Google Ads, or CMSs; users will download or manually upload assets.
6. **Billing and cost management**: Detailed per-asset billing and budget controls are not part of this feature, beyond whatever global usage controls the platform already has.


## 6. Design Considerations (Optional)

1. **Builder layout**
   - Use a **clean, guided layout** where users see:
     - A list/flow of steps (left or center).
     - Step configuration panel (side panel).
     - Summary of workflow metadata (top or side).

2. **Guided marketing language**
   - Use marketing-friendly labels and helper text ("Campaign brief", "Target audience", "Hero image", "Teaser video") instead of technical terms.

3. **Consistency with existing app**
   - Reuse existing styling, components, and layout patterns from the current application boilerplate to ensure a cohesive experience.

4. **Empty states & onboarding**
   - Provide clear empty states for "no workflows yet", "no executions yet", and highlight starting from templates.

5. **Accessibility & responsiveness**
   - The builder and run views should work well on common desktop resolutions and be usable on larger tablets; full mobile editing can be considered later.


## 7. Technical Considerations (Optional)

1. **Reuse existing workflow engine**
   - Represent marketing workflows using the **existing workflow model and execution engine** in the application, adding marketing-specific metadata and step types as needed.
   - Ensure the model is flexible enough to support future branching/conditions without major refactor.
   - Reuse the existing database schema for workflows, executions, and execution logs rather than introducing separate tables for marketing-specific workflows.

2. **Media generation providers**
   - Integrate with existing or planned AI providers for images and videos (e.g. image and video generation APIs).
   - Keep step configurations provider-agnostic where possible (e.g. use generic fields like "style", "duration", "resolution").

3. **Vercel Blob integration**
   - Use existing patterns (if any) for interacting with **Vercel Blob**.
   - Define a consistent storage key scheme and metadata structure for all generated assets.
   - Ensure access controls respect environment (dev/stage/prod) and any auth requirements for serving assets.

4. **API design**
   - Expose or reuse API routes/endpoints for:
     - Creating/updating workflows
     - Listing workflows
     - Executing workflows
     - Fetching execution results and associated asset URLs

5. **Logging and observability**
   - Ensure step-level logs and errors are captured in a way that can be surfaced in both the UI and any existing logging infrastructure.

6. **Performance and limits**
   - Define reasonable limits for:
     - Max number of steps per workflow in v1
     - Max number of assets per step/run (e.g. number of image/video variants)
   - Guard against accidentally triggering excessively large generations that could degrade performance or drive unexpected costs.

7. **UI and editor reuse**
   - Implement the marketing workflow builder by extending the existing workflow editor components (canvas, toolbar, node configuration panels) with marketing-oriented labels and configuration, instead of creating a separate editor.

8. **AI workflow generation reuse**
   - When seeding workflows from natural-language briefs, reuse the existing AI workflow generation endpoints and client helpers, constraining prompts and templates to marketing-specific patterns.

## 8. Success Metrics

1. **Adoption**
   - At least **X** (to be defined) workflows created and used by internal teams or pilot customers within the first N weeks of launch.

2. **Usage**
   - At least **Y** workflow executions per week generating image and/or video assets.

3. **Efficiency**
   - Qualitative feedback from marketing teams/agencies that the builder reduces manual work/time to first asset compared to previous ad-hoc processes.

4. **Reliability**
   - >95% of workflow executions complete without system errors (excluding upstream provider failures) over a rolling 30-day window.

5. **User satisfaction**
   - Positive feedback (e.g. via survey or interviews) that the workflow builder is understandable by non-technical users.


## 9. Open Questions

1. **Brand assets and guidelines**
   - Should the system provide a shared library of brand assets (logos, colors, fonts) and automatically apply them in relevant steps, or should these remain purely input fields in v1?

2. **Variant management**
   - How many variants per image/video should be supported by default, and should there be UI for selecting "favorite" variants to tag or export?

3. **Access controls granularity**
   - Do we need more granular controls for agencies (e.g. per-client sharing and access) beyond the existing auth model?

4. **Cost visibility**
   - Do users need visibility into the approximate cost (credit/usage) of running a workflow before execution?

5. **Extensibility for future branching**
   - Are there specific branching/conditional use cases (e.g. "if video fails, fall back to image only") that we should model explicitly in the data layer now, even if the UI remains linear in v1?