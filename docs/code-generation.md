## Code Generation

This document details how the visual workflows are converted into TypeScript code, both as plain functions and as Workflow DevKit-compatible modules.

It is the primary reference if you want to:

- Export workflows as TypeScript.
- Customize how generated code looks (imports, structure, comments).
- Understand how template expressions are handled in generated code.

---

## Overview

There are two main code generation paths:

1. **Function-oriented codegen** (`lib/workflow-codegen.ts`):
   - Produces an `export async function` with a `"use workflow"` directive.
   - Great for embedding logic into existing services without tightly coupling to Workflow DevKit.

2. **SDK-oriented codegen** (`lib/workflow-codegen-sdk.ts`):
   - Produces a full module using both `"use workflow"` and `"use step"` directives.
   - Integrates naturally with Workflow DevKit and its step model.

Both paths:

- Walk the workflow graph.
- Generate code for triggers, actions, and conditions.
- Respect template expressions that reference previous node outputs.

---

## Function-oriented Codegen (`workflow-codegen.ts`)

### `generateWorkflowCode(nodes, edges, options?)`

This function returns:

- `code: string` – the TypeScript body of the generated module.
- `functionName: string` – the exported function name.
- `imports: string[]` – a list of import statements needed by the function.

Key steps:

1. **Analyze node usage**
   - Calls `analyzeNodeUsage(nodes)` to determine which node outputs are referenced.
   - This avoids generating variables for nodes whose results are never used.

2. **Assign variable names**
   - Builds a `nodeIdToVarName` map:
     - For action nodes, uses a friendly base name from label and `actionType` via `toFriendlyVarName` and ensures uniqueness.
     - For triggers, uses a simpler name (e.g. `trigger_<id>`).

3. **Template conversion**
   - Template expressions like `{{@nodeId:Label.field}}` and `$nodeId.field` are converted into JavaScript expressions via helper functions.
   - For string contexts (e.g. email subjects), they become template literal interpolations, e.g. `` `${varName.field}` ``.
   - For condition contexts, they become raw expressions used inside `if` conditions.

4. **Code generation per action type**
   - Dedicated helpers build the lines of code for each supported action type:
     - `generateEmailActionCode`
     - `generateDatabaseActionCode`
     - `generateHTTPActionCode`
     - `generateAiTextActionCode`
     - `generateAiImageActionCode`
     - `generateSlackActionCode`
     - `generateLinearActionCode`
     - `generateFindIssuesActionCode`
   - Each helper:
     - Adds necessary imports to the `imports` set.
     - Builds a function call with arguments, some of which may be template literals.

5. **Conditions and branching**
   - Condition nodes generate `if`/`else` blocks:
     - The condition string is cleaned and converted into a JavaScript expression.
     - The true and false branches recursively generate code for downstream nodes.

6. **Triggers**
   - Trigger nodes emit setup code only when their outputs are used.
   - Otherwise, they are effectively skipped and only their downstream nodes are emitted.

7. **Final assembly**
   - The generated function is wrapped with a `"use workflow"` directive:

     ```ts
     export async function executeWorkflow() {
       "use workflow";
       // ...generated body...
     }
     ```

   - Import statements are joined at the top of the file.

### `generateWorkflowModule(workflowName, nodes, edges, options?)`

This is a thin wrapper over `generateWorkflowCode`:

- Adds a documentation header indicating that the file is generated.
- Embeds the generated code verbatim below the header.

Typical use is to:

- Call this on the server.
- Offer the module for download via `/api/workflows/:id/code`.

---

## SDK-oriented Codegen (`workflow-codegen-sdk.ts`)

This module targets the Workflow DevKit runtime and generates both:

- Step functions with `"use step"`.
- A main workflow function with `"use workflow"`.

### Step Template Extraction

- Imports templates from `codegen-templates/*` (e.g. `send-email`, `database-query`).
- Uses a regex to extract just the function body from each template.
- `loadStepImplementation(actionType)` maps action types to these templates.

This allows you to maintain step implementations separately and reuse their logic in generated code.

### Template-to-JS Conversion

`convertTemplateToJS(template: string)` converts template syntax such as:

- `{{@nodeId:Label.field}}`
- `{{$nodeId.field}}`

into expressions that read from an `outputs` map.

For example:

- `{{@123:Send Email.subject}}` → `${outputs?.['123']?.data?.subject}`

This is crucial for building prompts, SQL strings, or messages that depend on previous node results.

### Step Function Generation

The generator:

1. Builds a mapping from node IDs to unique step names using `createStepNameMapping(nodes)`.
2. For each action node, generates an `async function StepName(input) { "use step"; ... }`.
3. Inside each step:
   - Constructs an input object from config using specialized helpers:
     - `buildEmailParams`, `buildSlackParams`, `buildTicketParams`, etc.
   - Invokes the extracted step implementation body.

All step functions are concatenated into the generated module.

### Main Workflow Function

`generateWorkflowSDKCode(workflowName, nodes, edges)` builds a main workflow function:

- Imports shared helpers (e.g. `sleep`, `FatalError` from `workflow`).
- Initializes an `outputs` record to track node outputs.
- Finds trigger nodes and generates bodies using `generateWorkflowBody(nodeId, indent, visited)`.
- For each node:
  - Triggers: write input into `outputs` when outputs are used.
  - Actions: call the corresponding step function, optionally storing results into `outputs`.
  - Condition actions: emit `if`/`else` blocks based on a converted condition expression.
- Returns the final node's result variable.

The resulting module looks like a hand-written Workflow DevKit program but is derived entirely from the visual workflow.

---

## Template Semantics in Generated Code

Template expressions behave similarly in both codegen paths:

- Refer to previous node outputs via node ID and fields.
- Support array indexing via a pattern like `field[0].subField`.
- Are expanded into safe, optional-chaining expressions to prevent runtime errors when data is missing.

When designing templates in the UI, keep in mind:

- Renaming nodes updates labels in templates but keeps node IDs stable.
- If you manually edit generated code, template expressions become regular TypeScript; changes will not propagate back to the visual editor.

---

## Customizing Code Generation

To customize the codegen behavior, consider:

- **Changing imports**:
  - Update the helpers that add imports to the `imports` set.
  - For example, point email or HTTP helpers at your own libraries.

- **Adjusting function signatures**:
  - `generateWorkflowCode` can accept `functionName`, parameter lists, and return types via `options`.
  - Update the generator to accept and emit strongly typed parameters.

- **Supporting new action types**:
  - Extend the action-type routing in both `workflow-codegen.ts` and `workflow-codegen-sdk.ts`.
  - Provide step templates (for SDK codegen) or integration helpers (for function codegen).

- **Formatting**:
  - The generator currently focuses on correctness; you can run your own prettier/formatter pipeline on the resulting code if desired.

Whenever you change codegen, ensure that:

- API routes that expose generated code are updated if any signatures change.
- Existing workflows still generate valid and compilable TypeScript.
