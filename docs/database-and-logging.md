## Database and Logging

This document explains the persistence model for workflows, executions, and logs, and how the UI consumes this data for observability.

It is the primary reference if you want to:

- Change how workflows and executions are stored.
- Build custom analytics or monitoring on top of the existing tables.
- Adjust logging and redaction behavior.

---

## Overview

The application uses **Postgres** with **Drizzle ORM** for persistence. Conceptually, the schema includes:

- `user`, `session` – authentication and identity (Better Auth).
- `workflows` – visual workflow definitions.
- `workflow_executions` – high-level records of workflow runs.
- `workflow_execution_logs` – per-node logs for each execution.
- Integration-related tables for storing configuration and metadata.

The server-side executor (`lib/workflow-executor.server.ts`) and API routes under `app/api/workflows/*` are responsible for reading and writing these tables.

---

## Workflows Table

The `workflows` table (conceptually) contains:

- `id` – primary key.
- `name` and `description`.
- Serialized `nodes` and `edges` (often as JSON fields) that represent the graph.
- Timestamps: `createdAt`, `updatedAt`.
- Optional ownership fields (e.g. `userId`).

The editor:

- Creates workflows via `api.workflow.create` (POST `/api/workflows/create`).
- Updates workflows via `api.workflow.update` (PATCH `/api/workflows/:id`).
- Uses autosave to keep the DB in sync with in-memory nodes and edges.

When changing the workflow schema, follow the project’s migration guidelines (update TypeScript schema and regenerate migrations via Drizzle).

---

## Workflow Executions

`workflow_executions` represent a single run of a workflow. Each record typically contains:

- `id` – execution ID used by the executor and UI.
- `workflowId` – which workflow was run.
- `userId` – who triggered the run (if known).
- `status` – `"pending"`, `"running"`, `"success"`, or `"error"`.
- `input` – trigger input payload for the run (e.g. webhook body).
- `output` – final output of the workflow (e.g. result of the last node).
- `error` – first error message encountered (if any).
- `startedAt`, `completedAt` – timestamps.
- `duration` – stored as a string or numeric duration.

API routes typically:

1. Insert a `workflow_executions` row when a run is requested.
2. Pass `executionId` to the executor.
3. Update the row when the executor completes (successfully or with error).

The UI reads these records via `api.workflow.getExecutions(workflowId)`.

---

## Per-node Logs

`workflow_execution_logs` track **per-node** information for each execution. A typical row includes:

- `id` – log ID.
- `executionId` – foreign key to `workflow_executions`.
- `nodeId` – ID of the node in the workflow graph.
- `nodeName` – human-friendly name derived from label, action type, or trigger type.
- `nodeType` – `"trigger"`, `"action"`, etc.
- `status` – `"pending"`, `"running"`, `"success"`, `"error"`.
- `input` – redacted input data for the node.
- `output` – redacted output data for the node.
- `error` – error message, if any.
- `startedAt`, `completedAt` – timestamps.
- `duration` – string or numeric duration.

The executor writes these logs via:

- `startNodeExecution` – inserts a row with `status = "running"` and redacted input.
- `completeNodeExecution` – updates the row with final status, output, error, and duration.

The UI fetches node logs using `api.workflow.getExecutionLogs(executionId)` for detailed views.

---

## Redaction Strategy

To avoid leaking secrets or sensitive user data, the system uses a `redactSensitiveData` helper before writing `input` and `output` to the database.

Typical redaction patterns include:

- Replacing known sensitive keys (e.g. `apiKey`, `token`, `password`) with placeholder values.
- Optionally truncating very large payloads.

When you add new step types or store new kinds of data, review `redactSensitiveData` to ensure new sensitive fields are covered.

---

## Status and Polling

The editor provides a real-time view of execution progress by polling `getExecutionStatus(executionId)`:

- Returns an object with:
  - Overall `status` (`"pending"`, `"running"`, `"success"`, `"error"`).
  - `nodeStatuses: { nodeId, status }[]` – individual node statuses.

The editor uses this to:

- Color nodes on the canvas according to their status.
- Drive loading spinners and error states.

Separately, `getExecutionLogs(executionId)` fetches the full execution + log payload for detailed inspection.

---

## Building Analytics and Monitoring

With executions and logs in structured tables, you can build:

- **Per-workflow dashboards**:
  - Number of runs over time.
  - Success/error rates.
  - Average duration.

- **Per-node reliability views**:
  - Nodes that frequently fail.
  - Slowest nodes in aggregate.

- **User-level activity**:
  - Which users trigger the most workflows.
  - Which workflows are most used.

You can implement these dashboards:

- Directly in SQL or via Drizzle queries.
- As additional API routes or pages in the app.

---

## Changing the Schema Safely

When evolving the schema:

1. **Update TypeScript schema** in `lib/db/schema.ts` to reflect new fields or tables.
2. **Generate migrations** with `pnpm db:generate`.
3. **Apply migrations** with `pnpm db:push`.
4. **Update code** in:
   - The executor (if log or execution structure changed).
   - API routes that create/update workflows and executions.
   - UI components that consume execution data.

Always ensure that:

- Existing data is handled correctly (add defaults or migrations for old rows).
- Redaction and logging still behave as expected.
