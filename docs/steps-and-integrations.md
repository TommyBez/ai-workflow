## Steps and Integrations

This document explains how action steps are implemented, how they are registered and invoked by the executor, and how to add new integrations.

It is the primary reference if you want to:

- Add a new action type to the workflow builder.
- Integrate with an external service (API, SaaS, internal backend).
- Understand how credentials are used and protected.

---

## Overview

Steps encapsulate **side effects** like HTTP requests, database operations, sending emails, posting to Slack, creating Linear tickets, or calling AI models.

The high-level flow is:

1. A workflow node has `data.type === "action"` and an `actionType` in its config.
2. The server-side executor sees this `actionType` and delegates to a step function via the step registry in `lib/steps/index.ts`.
3. The step performs the IO and returns a result object.
4. The executor stores that result in `nodeOutputs` so downstream nodes can reference it via templates or conditions.

---

## Step Registry

`lib/steps/index.ts` defines a **registry of lazy-loaded step functions**:

- `stepRegistry: Record<string, StepFunction>` maps string action types to async functions.
- Each registry entry looks roughly like:

  - `"HTTP Request"` → imports `http-request` and calls `httpRequestStep`.
  - `"Database Query"` → imports `database-query` and calls `databaseQueryStep`.
  - `"Send Email"` → imports `send-email` and calls `sendEmailStep`.
  - `"Send Slack Message"` → imports `send-slack-message` and calls `sendSlackMessageStep`.
  - `"Create Ticket"` / `"Find Issues"` → share `createTicketStep` (today).
  - `"Generate Text"` → imports `generate-text` and calls `generateTextStep`.
  - `"Generate Image"` → imports `generate-image` and calls `generateImageStep`.
  - `"Condition"` → imports `condition` and calls `conditionStep` (used mainly as a wrapper).

Two helpers make working with the registry easier:

- `hasStep(actionType: string): boolean` – indicates whether a step exists.
- `getStep(actionType: string): StepFunction | undefined` – returns the registered function.

The server-side executor uses these helpers so that adding a new action type does not require changing the executor itself.

---

## Step Function Contracts

A step function has the signature:

```ts
(input: Record<string, unknown>) => Promise<unknown>
```

In practice, each step module defines a more specific type and casts the input accordingly. The executor passes in the processed configuration object (after template expansion), which typically includes:

- Static configuration fields (e.g. endpoint URL, HTTP method, email subject).
- Values that came from previous node outputs wired via templates.
- Integration identifiers (e.g. integrationId) that the step uses to look up credentials.

Steps are expected to:

- Perform their work (call APIs, DBs, or other services).
- Throw on unrecoverable errors, or return an error-like result that the executor turns into an `ExecutionResult` with `success: false`.
- Return structured JSON-serializable data on success.

---

## Credential Handling and Security

The design keeps **secrets out of logs and workflow definitions**:

- Nodes store high-level configuration and references (such as `integrationId`), not raw credentials.
- Steps are responsible for resolving credentials, typically from:
  - Environment variables.
  - Integration configuration records in the database (via integration IDs).
- The executor logs only **redacted** inputs/outputs using `redactSensitiveData`.

Guidelines when adding a new step:

- Do not include secrets directly in node configuration.
- If you need API keys, resolve them inside the step from a secure store.
- Avoid logging full request/response bodies when they may contain sensitive data.

---

## Built-in Steps (Conceptual)

While each step module has its own implementation, they follow similar patterns:

### HTTP Request

- Takes an endpoint URL, method, headers, and optional body.
- Uses `fetch` to perform the request.
- Returns parsed JSON (or throws on non-2xx responses, depending on configuration).
- Common use cases: calling internal APIs, webhooks, or third-party REST endpoints.

### Database Query

- Accepts a SQL query string or table name and connection details (indirectly via environment or integrations).
- Often uses a Postgres client (e.g. `postgres` library) to run arbitrary queries.
- Returns rows or an aggregate result.

### Send Email (Resend)

- Uses the Resend API, configured via environment variables.
- Accepts `emailTo`, `emailSubject`, and `emailBody` (often using templates referencing prior node outputs).
- Returns the response from Resend (message ID, status).

### Slack Message

- Uses Slack Web API (`@slack/web-api`).
- Accepts `slackChannel` and `slackMessage` (templates supported).
- Posts to a channel and returns the API response.

### Linear Ticket

- Uses the Linear SDK (`@linear/sdk`).
- Accepts a title, description, and optional team IDs.
- Creates an issue and returns the created ticket.

### AI Text and Image

- Text: uses AI Gateway + OpenAI or Anthropic via the `ai` package.
- Image: uses OpenAI's image API (e.g. DALL·E models).
- Accept prompts that can include references to previous node outputs.

---

## Adding a New Action Type

To add a new action type and make it available in the editor:

1. **Define the node configuration**
   - Extend the workflow configuration UI (under `components/workflow/config/*`) to allow configuring new fields for your action type.
   - Ensure node configs include an `actionType` string that will be used in the registry.

2. **Implement the step module**
   - Create a new file under `lib/steps`, e.g. `my-integration.ts`.
   - Export a function `myIntegrationStep(input: MyIntegrationInput): Promise<MyIntegrationOutput>`.
   - Inside, resolve credentials and perform the IO.

3. **Register the step**
   - In `lib/steps/index.ts`, add an entry to `stepRegistry`:

     ```ts
     "My Integration": async (input) =>
       (await import("./my-integration")).myIntegrationStep(
         input as Parameters<typeof myIntegrationStep>[0]
       ),
     ```

   - Optionally, update any UI that lists available action types.

4. **Update templates and codegen (if needed)**
   - If your action type should be supported in generated code, update `workflow-codegen.ts` and/or `workflow-codegen-sdk.ts` to emit appropriate calls and imports for the new action.

---

## Testing Steps

Steps can be tested in isolation or within workflows:

- **Unit/integration tests**:
  - Call the step function directly with representative inputs.
  - Mock external services or use sandbox/test credentials.

- **Workflow-level tests**:
  - Create a small workflow that uses the new action.
  - Execute it via `/api/workflow/:id/execute`.
  - Inspect logs via `/api/workflows/executions/:executionId/logs` to verify behavior and data propagation to downstream nodes.

When debugging, pay attention to:

- The processed config that the executor passes to the step (including template-expanded values).
- Redaction behavior in logs if something appears missing.

---

## When to Add a Step vs Inline Logic

Prefer steps over inlined logic inside the executor when:

- The behavior involves external IO (APIs, databases, queues).
- You want to reuse it across multiple workflows.
- You expect it to evolve independently (e.g. new parameters, retries, error handling).

Inline logic in the executor is typically reserved for:

- Workflow orchestration (graph traversal, condition evaluation).
- Housekeeping, logging, and state management.
