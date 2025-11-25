## Architecture Overview

This document describes the high-level architecture of the workflow builder template: a visual workflow automation platform built on Next.js 16, React 19, and Workflow DevKit.

The app lets users design workflows with a node-based editor, execute them with real integrations (HTTP, email, Slack, Linear, Postgres, AI), inspect runs and logs, and export workflows as TypeScript code.

### Core Building Blocks

- **Frontend UI**: Next.js App Router pages, React Flow-based canvas, shadcn/ui components, Jotai state.
- **Workflow Store**: Central Jotai atoms that hold the graph (nodes/edges), selection, autosave, and UX state.
- **API Layer**: Type-safe `api` client in `lib/api-client.ts` calling Next.js API routes under `app/api`.
- **Execution Engine**: Server-side executor that traverses the workflow graph and calls step functions, with logging to the database.
- **Steps & Integrations**: Modular step functions for HTTP requests, database queries, email, Slack, Linear, AI, and conditions.
- **Code Generation**: Functions that convert workflows into TypeScript modules with `"use workflow"` / `"use step"` directives.
- **AI Workflow Generation**: API endpoints and client helpers that generate or refine workflows from natural language prompts.
- **Auth & Users**: Better Auth based authentication (including anonymous sessions) and user profile endpoints.
- **Database & Logging**: Drizzle + Postgres schemas for workflows, executions, and per-node logs.

### High-level Flow

```text
User (Browser)
  │
  │ 1. Build or open a workflow in the visual editor
  ▼
Next.js App (UI)
  - React Flow canvas renders nodes and edges
  - Jotai atoms store workflow graph and UI state
  - Toolbar and panels call the `api` client
  │
  │ 2. CRUD operations on workflows, integrations, users
  │ 3. Start workflow execution and query status/logs
  │ 4. Request AI-generated workflows from prompts
  ▼
API Routes (`/api/...`)
  - Validate input and load data from the database
  - For executions, call the server-side executor
  ▼
Server-side Core
  - `executeWorkflowServer` walks trigger → actions → conditions
  - Uses `stepRegistry` to dynamically import step implementations
  - Applies templates that reference previous node outputs
  - Writes execution and per-node logs to the database
  ▼
Database & External Services
  - Postgres (via Drizzle) stores workflows, executions, logs, integrations, users
  - External APIs: HTTP endpoints, Resend, Slack, Linear, OpenAI / AI Gateway, database drivers
  ▼
Back to UI
  │
  │ 5. UI polls execution status and logs APIs
  │ 6. Node status and run views update in the editor
  └── Users see per-node success/error state and log details
```

### Sections

This overview is complemented by a deeper dive document that explains each major part of the system in detail:

- **Frontend UI and Routing**
- **Workflow Store and State Management**
- **API Client and Backend Routes**
- **Execution Engine**
- **Steps and Integrations**
- **Code Generation**
- **AI Workflow Generation**
- **Authentication and Users**
- **Database and Logging**
