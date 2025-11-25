## Execution Engine

This document describes how the server-side workflow executor works, how it traverses the node graph, evaluates conditions, and records execution logs.

It is the primary reference if you want to:

- Understand how workflows run at runtime.
- Add new node types or change execution order.
- Modify condition handling or template evaluation.
- Integrate different logging or monitoring behavior.

---

## Overview

The main server-side executor lives in `lib/workflow-executor.server.ts` and exposes:

- `executeWorkflowServer(nodes, edges, context)` – top-level function used by API routes to run a workflow.

Internally, it uses a `ServerWorkflowExecutor` class that:

- Holds a map of nodes and a list of edges.
- Tracks per-node results and outputs.
- Interacts with the database to insert and update execution logs.
- Delegates side effects to step functions from `lib/steps`.

The executor is designed to be **graph-aware**, **template-aware**, and **side-effect-light** (delegating IO to steps).

---

## Execution Context

`WorkflowExecutionContext` carries metadata about the run:

- `executionId` – identifier used to tie logs together for a single run.
- `userId` – who triggered the run (optional but useful for auditing).
- `workflowId` – which workflow is being executed.
- `input` – trigger payload (for example webhook request body).

The API route that starts an execution is responsible for creating the `workflow_executions` row and passing its ID into the executor as `executionId`.

---

## Graph Traversal

### Trigger Discovery

The executor identifies *entry points* as nodes that:

- Have `node.data.type === "trigger"`.
- Do **not** have any incoming edges.

These nodes are the starting points for execution. Multiple trigger nodes are supported; the executor will run from each in sequence.

### Sequential Execution

Execution proceeds via `executeSequentially(nodeId, visited)`:

1. Guards against cycles by checking `visited` and returning early if the node ID is already present.
2. Finds the node in the internal `nodes` map.
3. Calls `executeNode(node)` to perform the work for that node.
4. If the node succeeds, finds downstream nodes (`getNextNodes(nodeId)`) and recursively executes them.
5. For condition nodes, only follows downstream edges when the evaluated condition is `true`.

This model is **depth-first** and straightforward to reason about. It does not yet perform parallelism; if you introduce parallel execution, you will need to revisit how logs and shared `nodeOutputs` are handled.

---

## Node Execution Lifecycle

For any given node, `executeNode(node)`:

1. Extracts `nodeConfig = node.data.config || {}`.
2. Prepares a sanitized, template-processed config via `prepareProcessedConfig(nodeConfig)`:
   - Copies config.
   - Temporarily strips control fields (`actionType`, AI model IDs, `condition`).
   - Applies `processConfigTemplates` using accumulated `nodeOutputs` to resolve template expressions like `{{@nodeId:Label.field}}`.
   - Re-attaches control fields to the processed config.
3. Calls `startNodeExecution(node, processedConfig)` to write a `workflow_execution_logs` row if `executionId` is present.
4. Branches based on node type:
   - `"trigger"`: delegates to `executeTriggerNode(nodeConfig)`.
   - `"action"`: if `actionType === "Condition"`, delegates to `executeConditionNode(processedConfig)`; otherwise calls `executeActionNode`.
   - Fallback: returns a failure result for unknown types.
5. Stores the result in an internal `results` map.
6. Updates `nodeOutputs` with `{ label: node.data.label, data: result.data }` keyed by node ID.
7. Calls `completeNodeExecution(node, status, output, error)` to update the DB log row with redacted output, error, and duration.

All errors are caught and converted into `ExecutionResult` objects with `success: false`, so downstream behavior is predictable.

---

## Trigger Nodes

Trigger nodes are responsible for initializing the data that flows through the workflow.

`executeTriggerNode(nodeConfig)` builds a base payload:

- `triggered: true` – indicates the trigger fired.
- `timestamp: Date.now()` – a millisecond timestamp for when the trigger executed.

Then it merges in additional data:

- If `triggerType === "Webhook"` and a `webhookMockRequest` string is present and **no real context input is provided**, it parses that JSON and merges it into the payload. This is particularly useful for test runs from the UI.
- Otherwise, if `context.input` is present, it merges that instead.

The result becomes the output of the trigger node and is available to downstream nodes via templates and conditions.

---

## Action Nodes and Steps

Action nodes are the workhorses; they typically correspond to a step implementation (HTTP request, email, Slack, DB, AI, etc.).

`executeActionNode(node, actionType, nodeConfig, processedConfig)`:

1. Checks whether a step function exists for `actionType` by calling `hasStep(actionType)`.
2. If so, obtains it with `getStep(actionType)` and calls it with `processedConfig`.
3. If not, returns a fallback success object (status/message) so the workflow can continue.

`processedConfig` is what the step sees; it may include:

- Static configuration (endpoints, email subjects, Slack channels).
- Values from previous node outputs that were wired in via templates.
- Integration identifiers that the step uses to resolve credentials.

Steps are responsible for:

- Fetching credentials from environment variables or integration records.
- Handling retries and transient errors.
- Returning structured results that downstream nodes can reference.

---

## Condition Nodes

Conditions are modeled as action nodes with `actionType === "Condition"`.

`executeConditionNode(processedConfig)`:

1. Reads the `condition` string from the config.
2. Builds a mapping from node IDs to safe variable names using `buildConditionVariables()` based on `nodeOutputs`.
3. Calls `transformConditionExpression(condition, labelToVarName, idToVarName)` to convert template syntax (such as `{{@nodeId:Label.field}}`) into JavaScript expressions that reference variables.
4. Constructs an evaluation context where each variable name is bound to the corresponding node's output data.
5. Uses `safeEvaluateExpression(expression, context)` to evaluate the condition and coerce it to a boolean.
6. Returns an `ExecutionResult` with `data: { condition, result }`.

During traversal, if a node is a condition action, `executeSequentially` will only visit downstream nodes when `result === true`. This is what enables branching workflows.

When modifying the condition language, you will primarily touch:

- Template parsing in `transformConditionExpression`.
- Context building in `buildEvalContext`.
- Evaluation strategy in `safeEvaluateExpression`.

---

## Logging and Redaction

The executor writes logs into `workflow_execution_logs` and updates `workflow_executions`:

- **Node start (`startNodeExecution`)**:
  - Derives a human-readable `nodeName` from label, action type, or trigger type.
  - Redacts sensitive data from the input using `redactSensitiveData`.
  - Inserts a new log row with `status = "running"` and `startedAt = now`.

- **Node completion (`completeNodeExecution`)**:
  - Looks up the corresponding log row using the in-memory `executionLogs` map.
  - Calculates duration from `Date.now() - startTime`.
  - Redacts sensitive data from output.
  - Updates the row with final `status`, `output`, `error`, `completedAt`, and `duration`.

- **Overall completion** (handled in the API route or a higher-level orchestrator):
  - Updates `workflow_executions` with final status, last output, first error, and total duration for the run.

Redaction is applied uniformly so that secrets and credentials are never persisted verbatim in logs.

---

## Extending the Executor

Common extension scenarios include:

- **Adding a new node type**:
  - Introduce a new `data.type` literal and update `executeNode` to handle it.
  - Decide how it appears in the graph (UI) and whether it behaves like a trigger, action, or something else.

- **Changing execution order**:
  - Replace or augment `executeSequentially` with breadth-first or parallel strategies.
  - Carefully consider shared `nodeOutputs` and logging ordering.

- **Custom logging or observability**:
  - Wrap `startNodeExecution` and `completeNodeExecution` with calls to external monitoring systems.
  - Ensure performance and failure modes of external logging do not compromise workflow execution.

- **New condition language features**:
  - Expand `transformConditionExpression` to support additional syntax.
  - Extend `safeEvaluateExpression` with validation or sandboxing.

When changing the executor, keep in mind the contract expected by:

- API routes that call `executeWorkflowServer`.
- The UI, which polls for execution status and node-level logs.
