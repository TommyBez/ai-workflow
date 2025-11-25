## Workflow Store and State Management

This document explains how workflow and editor state are managed with Jotai, how the React Flow graph is synchronized with atoms, and how autosave and undo/redo are implemented.

It is the primary reference if you want to:

- Add new editor state (flags, selections, UI panels).
- Change how autosave works.
- Customize how nodes/edges are added, moved, or deleted.
- Integrate new UI components with the workflow graph.

---

## Overview

Workflow state lives in `lib/workflow-store.ts`. It provides:

- **Graph atoms** for nodes and edges.
- **Selection atoms** for the currently focused node or edge.
- **Workflow metadata atoms** such as current workflow ID and name.
- **UI atoms** for tabs, dialogs, and minimap visibility.
- **Execution state atoms** for running/generating/saving flags.
- **Autosave atom** to persist graph changes to the backend.
- **Undo/redo stacks** to navigate state history.

The editor pages (notably `app/workflows/[workflowId]/page.tsx`) use these atoms with Jotai hooks (`useAtom`, `useAtomValue`, `useSetAtom`) to drive the UI.

---

## Core Graph Atoms

The graph is modeled with React Flow node and edge types, parameterized with `WorkflowNodeData`:

- `nodesAtom: WorkflowNode[]`
- `edgesAtom: WorkflowEdge[]`

Each node's `data` carries:

- **Label** and optional **description**.
- **Type**: `"trigger"`, `"action"`, or `"add"` (for the initial placeholder node).
- **Config**: a structured object containing step-specific configuration (email fields, HTTP endpoint, SQL, AI prompt, etc.).
- **Status**: `"idle"`, `"running"`, `"success"`, or `"error"` to reflect execution state.
- Optional `onClick` handler for special nodes (the `"add"` placeholder node).

Selection is tracked separately in:

- `selectedNodeAtom: string | null`
- `selectedEdgeAtom: string | null`

This allows the UI to render configuration panels and highlight selections independently of React Flow’s own internal state.

---

## Workflow Metadata and UI State

Metadata atoms include:

- `currentWorkflowIdAtom: string | null` – the ID of the workflow currently loaded in the editor.
- `currentWorkflowNameAtom: string` – used both in the canvas and to set `document.title`.

UI-related atoms include:

- `propertiesPanelActiveTabAtom` – which tab is active in the right-hand panel.
- `showMinimapAtom` – whether to show the React Flow minimap.
- Dialog flags: `showClearDialogAtom`, `showDeleteDialogAtom`.
- Status flags: `isExecutingAtom`, `isLoadingAtom`, `isGeneratingAtom`, `isSavingAtom`, `workflowNotFoundAtom`.
- `hasUnsavedChangesAtom` – drives indicators for unsaved edits and is cleared after successful autosaves.

These atoms are pure state; the rendering logic lives in components under `components/workflow/*`.

---

## Autosave Design

Autosave is implemented via `autosaveAtom`, a write-only atom that:

1. Reads the current workflow ID, nodes, and edges.
2. If there is an ID, calls `api.workflow.update(workflowId, { nodes, edges })`.
3. Clears `hasUnsavedChangesAtom` on success.

Callers pass an optional `{ immediate?: boolean }` option:

- **Immediate**: used for structural operations such as adding/removing nodes or edges. Saves are executed right away.
- **Debounced**: used for high-frequency updates such as typing in node config fields or moving nodes. A short timeout groups multiple changes.

The editor invokes `autosaveAtom` indirectly via higher-level atoms when relevant changes occur.

### When autosave is triggered

- `onNodesChangeAtom` and `onEdgesChangeAtom` call `autosaveAtom` when nodes or edges change.
- Structural operations like `addNodeAtom`, `deleteNodeAtom`, `deleteEdgeAtom`, `deleteSelectedItemsAtom`, and `clearWorkflowAtom` call `autosaveAtom` with `immediate: true`.
- Typing and label changes generally trigger a debounced autosave through `updateNodeDataAtom`.

If you introduce new ways to mutate the graph, you should:

- Mark `hasUnsavedChangesAtom` as `true` when appropriate.
- Call `autosaveAtom` either immediate or debounced depending on the operation.

---

## React Flow Integration

React Flow change events (node/edge moves, selection changes, deletions) are routed through derived atoms:

- `onNodesChangeAtom` wraps `applyNodeChanges`.
- `onEdgesChangeAtom` wraps `applyEdgeChanges`.

Key behaviors:

- **Preventing trigger deletion**: node removal changes are filtered so that trigger nodes cannot be deleted. This ensures there is always at least one entry point.
- **Selection synchronization**: after applying changes, the atoms recompute which node/edge is selected and update `selectedNodeAtom` / `selectedEdgeAtom`, clearing the opposite selection to avoid conflicts.
- **Autosave hooks**:
  - If a change includes `remove`, it triggers an immediate autosave.
  - If a change is of type `position` with `dragging === false` (user finished dragging), it triggers a debounced autosave.

When wiring React Flow in the UI, you typically pass these atoms as handlers (via `useAtom`/`useSetAtom`) for `onNodesChange` and `onEdgesChange`.

---

## Template-aware Node Renames

Node labels are embedded in template expressions used by downstream nodes, such as:

- `{{@nodeId:OldLabel}}`
- `{{@nodeId:OldLabel.field}}`

To keep templates consistent when a node is renamed, `updateNodeDataAtom`:

1. Detects when a label change occurs for a given node.
2. Scans all other nodes' `config` objects.
3. Rewrites template strings that reference `nodeId` and the old label to use the new label.

This avoids subtle bugs where templates become out of sync with the visual labels a user sees on the canvas.

When introducing new template formats or nested config structures, ensure `updateTemplatesInConfig` continues to catch and rewrite all relevant locations.

---

## Undo and Redo

Undo/redo is implemented entirely in the store:

- `historyAtom: HistoryState[]` – stack of past `{nodes, edges}` snapshots.
- `futureAtom: HistoryState[]` – stack of redo snapshots.
- `undoAtom` and `redoAtom` – write-only atoms that manipulate the stacks and restore snapshots.
- `canUndoAtom` and `canRedoAtom` – derived atoms indicating availability.

Patterns:

- Mutating atoms that represent discrete user actions (`addNodeAtom`, `deleteNodeAtom`, `deleteEdgeAtom`, `deleteSelectedItemsAtom`, `clearWorkflowAtom`) **push the current state** into `historyAtom` before making changes and clear `futureAtom`.
- `undoAtom` pops from `historyAtom`, pushes current state into `futureAtom`, and restores the popped state.
- `redoAtom` does the opposite.

If you add new multi-step operations (for example, "duplicate with children"), ensure you:

- Capture a single snapshot before making changes.
- Apply all changes in one atom write so that undo/redo treats the operation as atomic.

---

## Extending the Store

When adding new behavior around workflows:

1. **Decide where state should live**:
   - Global, cross-page/editor state generally belongs in `lib/workflow-store.ts`.
   - Local component-only UI state can stay inside React components.

2. **Model your state as atoms**:
   - Use simple `atom(value)` for scalars.
   - Use write-only or read-write derived atoms for mutating logic.

3. **Stick to existing patterns**:
   - For new graph operations, follow the undo/redo and autosave patterns already used by `addNodeAtom` and friends.
   - For new configuration-dependent UI, store data in node `config` and handle it in your node configuration components.

4. **Keep side effects at the edges**:
   - Atoms that call APIs (like `autosaveAtom` or `saveWorkflowAsAtom`) are the bridge to the backend.
   - Most atoms should remain pure functions of existing state.

By following these patterns, you can safely evolve the editor while maintaining consistent behavior for autosave, undo/redo, and execution status tracking.
