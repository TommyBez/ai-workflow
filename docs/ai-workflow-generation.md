## AI Workflow Generation

This document explains how natural language prompts are turned into workflow graphs and how the editor consumes AI-generated updates.

It is the primary reference if you want to:

- Change how prompts are interpreted.
- Add new AI-backed operations (e.g. refactor, extend workflow, suggest tests).
- Debug issues with AI-generated workflows.

---

## Overview

AI workflow generation is centered around a single endpoint:

- `POST /api/ai/generate`

The endpoint accepts:

- A free-form text `prompt`.
- An optional `existingWorkflow` (nodes, edges, name) for refinement.

The AI backend (e.g. via AI Gateway + OpenAI) maps this description into **operations** that mutate a workflow graph. The frontend can consume:

- A **final workflow object** via `api.ai.generate(...)`.
- A **stream of operations** via `api.ai.generateStream(...)`.

---

## Operation Model

The communication format between backend and frontend is a JSON Lines (JSONL) stream where each line is a `StreamMessage`:

- `type: "operation" | "complete" | "error"`.
- For `type: "operation"`, an `operation` field describes what to change:
  - `op: "setName" | "setDescription" | "addNode" | "addEdge" | "removeNode" | "removeEdge" | "updateNode"`.
  - Optional fields depending on `op`, such as `node`, `edge`, `nodeId`, `edgeId`, `updates`.

Examples of operations:

- `setName` – set `workflow.name`.
- `setDescription` – set `workflow.description`.
- `addNode` – append a new node to `workflow.nodes`.
- `addEdge` – append a new edge to `workflow.edges`.
- `removeNode` – remove a node by ID and any connected edges.
- `updateNode` – change a node's `position` and/or `data`.

`api-client` defines handler functions such as `handleSetName`, `handleAddNode`, and `handleUpdateNode` that apply these changes to a `WorkflowData` object.

---

## Streaming Client (`generateStream`)

`api.ai.generateStream(prompt, onUpdate, existingWorkflow?)`:

1. Sends a `POST` request to `/api/ai/generate` with JSON body `{ prompt, existingWorkflow }`.
2. Reads the response body as a stream (`ReadableStream<Uint8Array>`).
3. Maintains a `StreamState` with:
   - `buffer: string` – partial JSONL data awaiting a newline.
   - `currentData: WorkflowData` – current snapshot of nodes, edges, and name.
4. As chunks arrive:
   - Decodes bytes into text and appends to `buffer`.
   - Splits `buffer` by `\n` to extract complete lines.
   - For each line, parses it as `StreamMessage` and applies its `operation` to `currentData`.
   - Calls `onUpdate({ ...currentData })` after each operation for React to re-render.

When the stream ends, `generateStream` resolves with the final `WorkflowData`.

This design allows the UI to **animate** the workflow as the AI builds it, instead of waiting for a single final response.

---

## Non-streaming Client (`generate`)

`api.ai.generate(prompt, existingWorkflow?)` is a simpler wrapper:

- Sends the same request as `generateStream`.
- Expects a full `WorkflowData` object as JSON response.
- Does not provide intermediate updates.

Use this when you do not need progressive visualization (for example, when generating workflows in the background or from other services).

---

## Editor Integration

The main editor (`app/workflows/[workflowId]/page.tsx`) uses AI generation in a few steps:

1. Stores the AI prompt and a temporary workflow ID in `sessionStorage` when redirecting to the new workflow page.
2. On page load, checks query params and `sessionStorage` to see whether it should generate from AI.
3. If so, calls a helper (e.g. `generateWorkflowFromAI`) that:
   - Marks `isGeneratingAtom` as `true`.
   - Sets `currentWorkflowIdAtom` and workflow name to an AI-generated placeholder.
   - Invokes `api.ai.generate(...)` or `generateStream(...)`.
   - Updates `nodesAtom`, `edgesAtom`, and `currentWorkflowNameAtom` based on AI output.
   - Optionally auto-selects a node indicated as `selected` by the AI.
   - Persists the workflow via `api.workflow.update(workflowId, { name, description, nodes, edges })`.
   - Clears `isGeneratingAtom`.

The UI can show loading states or special callouts while `isGenerating` is true.

---

## Prompt Design

Although prompt design is primarily a backend concern, there are some front-end considerations:

- Prompts should be **self-contained** and include:
  - The trigger type (Webhook, Schedule, Manual, Database Event).
  - Desired actions and integrations (HTTP calls, email, Slack, DB, AI).
  - High-level branching logic (conditions, error handling).

- The AI endpoint should return:
  - Explicit node IDs (unique strings).
  - Well-structured `data.config` objects that align with the configuration UI.
  - Edge relationships that create a DAG (avoid cycles unless explicitly supported).

- For refinement flows (editing existing workflows), prompts may reference:
  - Existing node labels.
  - New requirements, such as "add a Slack notification after the email".

---

## Error Handling and Robustness

When implementing or extending AI generation, consider:

- **Partial failures**:
  - The stream may end abruptly; client code should handle truncated streams gracefully.
  - JSON parsing may fail on individual lines; handlers should log and skip malformed lines.

- **Validation**:
  - Backend should validate that generated nodes and edges conform to the expected schema.
  - Avoid creating cycles or non-existent node references.

- **User experience**:
  - Show clear error toasts or messages when generation fails.
  - Offer a way to manually edit or discard partially generated workflows.

---

## Extending AI Capabilities

To extend AI-driven features beyond initial creation, you can:

- Add new operations (e.g. `renameNode`, `addCondition`, `wrapWithRetry`) and handle them in the client.
- Provide additional endpoints for specific tasks, such as:
  - Suggesting condition expressions given available outputs.
  - Generating test cases for workflows.
  - Refactoring a workflow to reuse shared subflows.

Each new feature should:

- Define a clear schema for operations.
- Update the client-side operation handlers in `api-client` accordingly.
- Be wired into the editor via UI controls (buttons, context menus, etc.).
