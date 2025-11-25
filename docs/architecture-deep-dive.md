## Architecture Deep Dive

This document provides a deeper explanation of each major part of the workflow builder application. It is meant to be read together with `architecture.md`.

---

## Frontend UI and Routing

The frontend is built on **Next.js 16 App Router** with React 19.

- **Root Layout (`app/layout.tsx`)**
  - Wraps the app with:
    - `ThemeProvider` for dark/light mode.
    - Jotai `Provider` for global atom state.
    - `AuthProvider` for Better Auth.
    - `Toaster` from `sonner` for notifications.
  - Sets global metadata and viewport settings for a full-screen canvas experience.

- **New Workflow Entry (`app/page.tsx`)**
  - Renders an initial canvas with a single "add" placeholder node.
  - When the user adds the first real node:
    - Ensures a session exists (creates an anonymous session if needed).
    - Calls the workflow API to create a new workflow record with the current nodes and edges.
    - Redirects to `/workflows/:id` for that newly created workflow.
  - Uses `WorkflowToolbar` and `WorkflowCanvas` inside `ReactFlowProvider`.

- **Workflow Editor (`app/workflows/[workflowId]/page.tsx`)**
  - The main editor route; loads an existing workflow and binds it to Jotai atoms.
  - Responsibilities:
    - Load workflow by ID via the API client and populate `nodesAtom`, `edgesAtom`, and metadata atoms.
    - Optionally generate a workflow from a stored AI prompt and update the workflow via the API.
    - Wire up keyboard shortcuts for save (`Cmd/Ctrl+S`) and run (`Cmd/Ctrl+Enter`).
    - Orchestrate execution runs (see Execution section) and drive the visual status of nodes.
  - On larger screens, composes a split layout: canvas on the left and `NodeConfigPanel` on the right.
  - On mobile, shows a stacked layout with canvas and an overlay when a workflow cannot be found.

- **Workflows Redirect (`app/workflows/page.tsx`)**
  - On mount, loads all workflows and redirects:
    - To the most recently updated workflow (excluding `__current__`) if any exist.
    - Back to `/` to start a new workflow if none exist.

---

## Workflow Store and State Management

Workflow and editor state are centralized in **Jotai atoms** under `lib/workflow-store.ts`.

- **Core graph atoms**
  - `nodesAtom`, `edgesAtom`: hold the React Flow nodes and edges.
  - `selectedNodeAtom`, `selectedEdgeAtom`: track which node or edge is selected.
  - Node `data` includes label, description, type (`trigger`, `action`, `add`), configuration object, and status (`idle`, `running`, `success`, `error`).

- **Workflow metadata and UI state**
  - `currentWorkflowIdAtom`, `currentWorkflowNameAtom` hold the active workflow.
  - `isExecutingAtom`, `isLoadingAtom`, `isGeneratingAtom`, `isSavingAtom` reflect async operation states.
  - `propertiesPanelActiveTabAtom`, `showMinimapAtom`, dialog flags, and `workflowNotFoundAtom` drive the UI.
  - `hasUnsavedChangesAtom` tracks whether the graph differs from persisted state.

- **Autosave behavior**
  - `autosaveAtom` reads the current workflow ID, nodes, and edges and calls `api.workflow.update(...)`.
  - Supports:
    - **Immediate saves** for structural changes (add/delete/connect nodes and edges).
    - **Debounced saves** for frequent changes (typing, moving nodes).
  - Clears `hasUnsavedChangesAtom` when a save succeeds.

- **Graph operations**
  - `onNodesChangeAtom` and `onEdgesChangeAtom` wrap React Flow change handlers:
    - Filter out deletion of trigger nodes (cannot remove the only entry point).
    - Keep selection atoms in sync with React Flow selection.
    - Trigger autosave for deletions and position changes.
  - `addNodeAtom`, `deleteNodeAtom`, `deleteEdgeAtom`, `deleteSelectedItemsAtom`, `clearWorkflowAtom`:
    - Update the graph.
    - Push previous state into a history stack for undo/redo.
    - Mark unsaved changes and invoke autosave.

- **Template-aware node renames**
  - `updateNodeDataAtom` watches for label changes.
  - When a node label changes, it scans other nodes' configs and rewrites template references like `{{@nodeId:OldLabel}}` or `{{@nodeId:OldLabel.field}}` to use the new label.
  - This keeps user-facing labels and template expressions in sync.

- **Undo/Redo**
  - `historyAtom` and `futureAtom` store snapshots of `{nodes, edges}`.
  - `undoAtom` and `redoAtom` move snapshots between history and future, updating the current graph.
  - `canUndoAtom` and `canRedoAtom` expose whether each operation is available.

---

## API Client and Backend Routes

The frontend talks to the backend exclusively through a **type-safe API client** in `lib/api-client.ts`.

- **Core helper**
  - `apiCall<T>(endpoint, options?)` wraps `fetch`:
    - Always sends JSON headers.
    - Parses response JSON.
    - Throws `ApiError` with status code and error message when the response is not `ok`.

- **AI API (`api.ai`)**
  - `generate(prompt, existingWorkflow?)` → `POST /api/ai/generate`:
    - Returns a full workflow (nodes, edges, optional name and description) created from a natural language prompt.
  - `generateStream(prompt, onUpdate, existingWorkflow?)`:
    - Streams JSONL events from the same endpoint.
    - Each event represents an operation (set name/description, add/update/remove node/edge).
    - The client applies operations to an in-memory `WorkflowData` and calls `onUpdate` with the incremental state.

- **Integration API (`api.integration`)**
  - CRUD for integrations and their configs (for Resend, Slack, Linear, database, AI gateway):
    - `getAll`, `get`, `create`, `update`, `delete`, `testConnection`.

- **User API (`api.user`)**
  - `get()` returns the current user's profile and whether they are anonymous.
  - `update(...)` updates name or email.

- **Workflow API (`api.workflow`)**
  - CRUD: `getAll`, `getById`, `create`, `update`, `delete`.
  - Current draft: `getCurrent`, `saveCurrent` for auto-saved or transient workflows.
  - Execution:
    - `execute(id, input?)` → `POST /api/workflow/:id/execute`.
    - `triggerWebhook(id, input)` → `POST /api/workflows/:id/webhook`.
  - Introspection:
    - `getExecutions(id)` → list of executions for a workflow.
    - `deleteExecutions(id)` → bulk-delete.
    - `getExecutionLogs(executionId)` → execution metadata plus per-node logs.
    - `getExecutionStatus(executionId)` → status and per-node status for polling.
  - Code and export:
    - `getCode(id)` → generated TypeScript for the workflow.
    - `download(id)` → a file map for exporting the workflow as a project bundle.

- **API routes**
  - Live under `app/api/...` and correspond to the client functions above.
  - Routes handle validation, DB access, and delegate to the executor and codegen utilities.

---

## Execution Engine

The server-side executor in `lib/workflow-executor.server.ts` is responsible for running workflows stored in the database.

- **Execution context**
  - `WorkflowExecutionContext` carries:
    - `executionId` for logging.
    - `userId` and `workflowId` for auditing and credential lookup.
    - `input` for trigger data (for example webhook payloads).

- **Graph traversal**
  - Trigger discovery:
    - Finds all nodes where `data.type === "trigger"` and there are no incoming edges.
  - Sequential execution:
    - `executeSequentially(nodeId, visited)` prevents cycles by tracking visited nodes.
    - Executes a node with `executeNode(node)`.
    - On success, visits all downstream nodes according to edges.
    - For condition nodes, only follows downstream edges when the condition evaluates to `true`.

- **Node execution flow**
  - Prepares `processedConfig` by:
    - Copying the node's config.
    - Stripping control fields like `actionType`, AI model, image model, and `condition`.
    - Applying `processConfigTemplates` to expand template expressions based on previous node outputs.
    - Re-attaching original control fields to `processedConfig`.
  - Logs the node start with redacted input if `executionId` is present.
  - Executes the node:
    - Triggers: merge default trigger metadata, any webhook mock data, and incoming `input` into a single payload.
    - Actions: invoke a step function from the registry or a fallback stub.
    - Condition actions: evaluate a transformed condition expression (see below).
  - Stores an `ExecutionResult` in an internal `results` map and updates `nodeOutputs` for template and condition evaluation.
  - Logs completion with redacted output, error message, and duration.

- **Condition evaluation**
  - Template syntax in conditions uses expressions like `{{@nodeId:Label.field}}`.
  - The executor:
    - Builds an ID-to-variable-name map from `nodeOutputs`.
    - Transforms the condition string into a JavaScript expression that references variables instead of raw template syntax.
    - Builds an evaluation context with variables bound to the corresponding node outputs.
    - Safely evaluates the expression and converts the result to a boolean.
  - The outcome controls whether downstream branches are executed.

- **Execution entrypoint**
  - `executeWorkflowServer(nodes, edges, context)` creates a `ServerWorkflowExecutor` and calls `execute()`.
  - Throws an error if no trigger nodes are found.
  - Returns a map from node ID to `ExecutionResult`.

---

## Steps and Integrations

Steps implement the actual side effects and integration logic for each action type.

- **Step registry (`lib/steps/index.ts`)**
  - `stepRegistry: Record<string, StepFunction>` maps action type strings to async functions.
  - Each step function is lazily imported from its module:
    - `"HTTP Request"` → `http-request` step.
    - `"Database Query"` → `database-query` step.
    - `"Send Email"` → `send-email` step.
    - `"Send Slack Message"` → `send-slack-message` step.
    - `"Create Ticket"` and `"Find Issues"` → `create-ticket` step (currently shared).
    - `"Generate Text"` → `generate-text` step.
    - `"Generate Image"` → `generate-image` step.
    - Logging steps: `"Log Node Start"`, `"Log Node Complete"`.
  - Helpers:
    - `hasStep(actionType)` indicates whether a concrete implementation exists.
    - `getStep(actionType)` returns the corresponding step function.

- **Step modules**
  - Each step module receives a plain object of configuration and contextual fields.
  - Common patterns:
    - Fetching API keys and credentials from environment variables or integration config.
    - Calling third-party SDKs: Resend, Slack Web API, Linear SDK, OpenAI, or HTTP clients.
    - Returning structured data that downstream nodes can reference via templates.

---

## Code Generation

Code generation converts visual workflows into TypeScript modules.

- **Workflow to TypeScript function (`lib/workflow-codegen.ts`)**
  - `generateWorkflowCode(nodes, edges, options?)`:
    - Analyzes which node outputs are referenced to avoid unused variables.
    - Assigns friendly variable names to nodes based on labels and action types.
    - Emits an `export async function` with a `"use workflow"` directive.
    - For each node type:
      - Triggers: emit minimal trigger objects when outputs are actually used.
      - Actions: emit calls into integration helpers or stubs based on action type and label.
      - Conditions: generate `if` / `else` branches that mirror the graph.
    - Handles template expressions like `{{@nodeId:Label.field}}` and `$nodeId.field` by converting them into proper JavaScript expressions.
  - `generateWorkflowModule(workflowName, nodes, edges, options?)`:
    - Wraps the generated function in a full module string with documentation comments.
    - Intended to be saved as a file or downloaded via the API.

- **Workflow SDK codegen (`lib/workflow-codegen-sdk.ts`)**
  - Focused on generating code that uses Workflow DevKit's `"use workflow"` and `"use step"` directives.
  - Responsibilities:
    - Import step templates from `codegen-templates/*` and extract their function bodies.
    - Build unique step function names per node and generate `async function stepName(input) { "use step"; ... }` implementations.
    - Assemble a main workflow function that:
      - Initializes an `outputs` record for template references.
      - Executes triggers, actions, and conditions in graph order.
      - Returns the last node's result.
  - This output is well-suited for embedding workflows directly into codebases that already use Workflow DevKit.

---

## AI Workflow Generation

AI generation allows users to describe workflows in natural language and have the system construct the graph automatically.

- **Backend**
  - `/api/ai/generate` accepts a prompt and an optional existing workflow.
  - It uses an AI model (for example via AI Gateway and OpenAI) to map the description into a sequence of operations:
    - Set the workflow name and description.
    - Add trigger and action nodes with appropriate configuration.
    - Add and connect edges.
    - Optionally refine or extend existing graphs.

- **Client integration**
  - `api.ai.generate(...)` returns a final `WorkflowData` snapshot.
  - `api.ai.generateStream(...)` streams JSONL operations and incrementally updates a local `WorkflowData` object.
  - The workflow editor hooks into these APIs to:
    - Show a loading state while generation occurs.
    - Update Jotai atoms with the generated nodes and edges.
    - Persist the resulting workflow via `api.workflow.update(...)`.

---

## Authentication and Users

Authentication is handled by **Better Auth**, with optional anonymous sessions.

- **Auth client (`lib/auth-client.ts`)**
  - Uses `createAuthClient` from `better-auth/react` with the `anonymousClient` plugin.
  - Exposes `signIn`, `signOut`, `signUp`, and `useSession` hooks.
  - Uses `window.location.origin` as base URL in the browser and a fallback URL on the server.

- **Usage patterns**
  - The home page ensures a session exists by calling anonymous sign-in when the user first creates a workflow.
  - The `AuthProvider` in the root layout wires the auth client into the React tree.
  - `/api/auth/[...all]` (handled by Better Auth) backs login, logout, and session management.

- **User API**
  - `/api/user` exposes the current user's profile and allows updating display name or email.

---

## Database and Logging

Persistence and observability are driven by **Postgres** with **Drizzle ORM**.

- **Schema (conceptual)**
  - `user`, `session`: user accounts and auth sessions.
  - `workflows`: workflow definitions, including serialized nodes and edges.
  - `workflow_executions`: execution records with input, output, status, and timing.
  - `workflow_execution_logs`: per-node logs for each execution, including status, input, output, error, and timing.
  - Integrations tables: store integration metadata and configuration for services like Resend, Slack, Linear, and AI.

- **Execution logging**
  - When an execution starts (with `executionId`), the executor:
    - Inserts a `workflow_execution_logs` row when each node starts, with redacted input and `status = "running"`.
    - Updates that row when the node finishes, with redacted output, error message, final status, and duration.
  - Upon overall completion or fatal error, the executor updates the `workflow_executions` record with:
    - Final status.
    - Output from the last node (when available).
    - First error message encountered (if any).
    - Total duration for the run.

- **UI consumption**
  - The workflow editor uses:
    - `getExecutionStatus(executionId)` for frequent polling during runs, updating node statuses based on `nodeStatuses`.
    - `getExecutionLogs(executionId)` to show a detailed timeline and inputs/outputs for each node.
  - This provides a clear, per-node view of what happened in each workflow run without exposing sensitive credentials.
