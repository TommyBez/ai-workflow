## Database Schema Reference

This document describes the concrete database schema defined in `lib/db/schema.ts`.
It is intended as a low-level reference for table structures, column types, and relationships.

Postgres is accessed through **Drizzle ORM**, and the TypeScript schema in `lib/db/schema.ts` is the single source of truth.
For a higher-level explanation of how executions and logs are used in the app, see `database-and-logging.md`.

---

## Tables Overview

At a high level, the schema includes:

- **Auth and identity**:
  - `users`
  - `sessions`
  - `accounts`
  - `verifications`
- **Workflows and executions**:
  - `workflows`
  - `workflow_executions`
  - `workflow_execution_logs`
- **Integrations**:
  - `integrations`

---

## Auth and Identity

These tables come from Better Auth and are used for authentication, sessions, and linked accounts.

### `users`

Represents an end user of the application.

- **id** (`text`, primary key): Stable user identifier.
- **name** (`text`, nullable): Display name.
- **email** (`text`, unique, nullable): User email address.
- **emailVerified** (`boolean`, not null, default `false`): Whether the email has been verified.
- **image** (`text`, nullable): URL to the user avatar image.
- **createdAt** (`timestamp`, not null): When the user row was created.
- **updatedAt** (`timestamp`, not null): Last update time.
- **isAnonymous** (`boolean`, default `false`): Flags users created for anonymous sessions.

### `sessions`

Tracks authenticated sessions for users.

- **id** (`text`, primary key): Session ID.
- **expiresAt** (`timestamp`, not null): When the session becomes invalid.
- **token** (`text`, not null, unique): Session token; used to identify the session.
- **createdAt** (`timestamp`, not null): When the session was created.
- **updatedAt** (`timestamp`, not null): Last update time.
- **ipAddress** (`text`, nullable): Last known IP address for the session.
- **userAgent** (`text`, nullable): Last known user agent string.
- **userId** (`text`, not null, foreign key → `users.id`): Owner of the session.

### `accounts`

Stores external provider accounts linked to a user (for example OAuth providers).

- **id** (`text`, primary key): Account row ID.
- **accountId** (`text`, not null): Provider-specific account identifier (for example provider user ID).
- **providerId** (`text`, not null): Identifier for the auth provider.
- **userId** (`text`, not null, foreign key → `users.id`): Linked user.
- **accessToken** (`text`, nullable): Provider access token.
- **refreshToken** (`text`, nullable): Provider refresh token.
- **idToken** (`text`, nullable): Provider ID token.
- **accessTokenExpiresAt** (`timestamp`, nullable): Expiration for the access token.
- **refreshTokenExpiresAt** (`timestamp`, nullable): Expiration for the refresh token.
- **scope** (`text`, nullable): Granted scopes.
- **password** (`text`, nullable): Password field (used when applicable).
- **createdAt** (`timestamp`, not null): When the account row was created.
- **updatedAt** (`timestamp`, not null): Last update time.

### `verifications`

Used for verification flows (for example email or magic links).

- **id** (`text`, primary key): Verification row ID.
- **identifier** (`text`, not null): What is being verified (for example email address).
- **value** (`text`, not null): Verification value (for example token or code).
- **expiresAt** (`timestamp`, not null): When the verification becomes invalid.
- **createdAt** (`timestamp`, nullable): When the row was created.
- **updatedAt** (`timestamp`, nullable): Last update time.

---

## Workflows

These tables store workflow definitions and track runs of those workflows.

### `workflows`

Represents a saved workflow in the visual editor.

- **id** (`text`, primary key, default `generateId()`): Workflow identifier.
- **name** (`text`, not null): Human-readable name.
- **description** (`text`, nullable): Optional description.
- **userId** (`text`, not null, foreign key → `users.id`): Owner of the workflow.
- **nodes** (`jsonb`, not null): Array of node objects representing the workflow graph.
- **edges** (`jsonb`, not null): Array of edge objects connecting nodes.
- **createdAt** (`timestamp`, not null, default `now()`): When the workflow was created.
- **updatedAt** (`timestamp`, not null, default `now()`): Last update time.

The `nodes` and `edges` JSON shapes are enforced at the application level rather than via the database.

### `workflow_executions`

High-level records of workflow runs.

- **id** (`text`, primary key, default `generateId()`): Execution ID used throughout the system.
- **workflowId** (`text`, not null, foreign key → `workflows.id`): Which workflow was executed.
- **userId** (`text`, not null, foreign key → `users.id`): User who triggered the run (or who owns it).
- **status** (`text`, not null): Enum-like status of the run. Allowed values:
  - `"pending"`
  - `"running"`
  - `"success"`
  - `"error"`
  - `"cancelled"`
- **input** (`jsonb`, nullable): Trigger input payload as a JSON object.
- **output** (`jsonb`, nullable): Final output of the workflow.
- **error** (`text`, nullable): Error message if the run failed.
- **startedAt** (`timestamp`, not null, default `now()`): When execution started.
- **completedAt** (`timestamp`, nullable): When execution finished.
- **duration** (`text`, nullable): Duration of the run (stored as a string, typically milliseconds).

There is an explicit Drizzle `relations` definition linking `workflow_executions.workflowId` → `workflows.id`.

### `workflow_execution_logs`

Per-node logs for each execution.

- **id** (`text`, primary key, default `generateId()`): Log row ID.
- **executionId** (`text`, not null, foreign key → `workflow_executions.id`): Associated execution.
- **nodeId** (`text`, not null): Node ID in the workflow graph.
- **nodeName** (`text`, not null): Human-readable node name.
- **nodeType** (`text`, not null): Node type (for example trigger, action, condition).
- **status** (`text`, not null): Enum-like node status. Allowed values:
  - `"pending"`
  - `"running"`
  - `"success"`
  - `"error"`
- **input** (`jsonb`, nullable): Redacted input data for the node.
- **output** (`jsonb`, nullable): Redacted output data for the node.
- **error** (`text`, nullable): Error message if the node failed.
- **startedAt** (`timestamp`, not null, default `now()`): When the node started executing.
- **completedAt** (`timestamp`, nullable): When the node finished.
- **duration** (`text`, nullable): Duration for this node (stored as a string, typically milliseconds).
- **timestamp** (`timestamp`, not null, default `now()`): Log timestamp for ordering.

The executor writes and updates these rows as each node runs.

---

## Integrations

### `integrations`

Stores user-configured integrations (for example Resend, Linear, Slack, Postgres, AI gateway).
Sensitive configuration is encrypted before being written to the database.

- **id** (`text`, primary key, default `generateId()`): Integration ID.
- **userId** (`text`, not null, foreign key → `users.id`): Owner of the integration.
- **name** (`text`, not null): Human-readable name chosen by the user.
- **type** (`text`, not null): Integration type. Allowed values:
  - `"resend"`
  - `"linear"`
  - `"slack"`
  - `"database"`
  - `"ai-gateway"`
- **config** (`jsonb`, not null): Encrypted configuration blob.
- **createdAt** (`timestamp`, not null, default `now()`): When the integration was created.
- **updatedAt** (`timestamp`, not null, default `now()`): Last update time.

At the application layer, `lib/db/integrations.ts` handles encryption and decryption of `config` using AES-GCM.

---

## TypeScript Types

`lib/db/schema.ts` exports inferred types for working with rows in a type-safe way:

- **User**: `typeof users.$inferSelect`
- **Session**: `typeof sessions.$inferSelect`
- **Workflow**: `typeof workflows.$inferSelect`
- **NewWorkflow**: `typeof workflows.$inferInsert`
- **Integration**: `typeof integrations.$inferSelect`
- **NewIntegration**: `typeof integrations.$inferInsert`
- **WorkflowExecution**: `typeof workflow_executions.$inferSelect`
- **NewWorkflowExecution**: `typeof workflow_executions.$inferInsert`
- **WorkflowExecutionLog**: `typeof workflow_execution_logs.$inferSelect`
- **NewWorkflowExecutionLog**: `typeof workflow_execution_logs.$inferInsert`

These types should be used in server-side code to avoid mismatches between queries and the underlying schema.

---

## Evolving the Schema

When adding or changing tables or columns:

1. **Update** `lib/db/schema.ts` to reflect the desired structure.
2. **Generate migrations** with `pnpm db:generate`.
3. **Apply migrations** with `pnpm db:push`.
4. **Update application code** that reads or writes the affected tables.

Keep this document in sync with `schema.ts` so it remains a reliable reference for contributors.
