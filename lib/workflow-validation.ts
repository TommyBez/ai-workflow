/**
 * Workflow validation utilities
 * Validates workflow structure and enforces constraints
 */
import type { WorkflowEdge, WorkflowNode } from './workflow-store'

export type ValidationError = {
  type: 'error' | 'warning'
  message: string
  nodeId?: string
}

export type ValidationResult = {
  valid: boolean
  errors: ValidationError[]
  warnings: ValidationError[]
}

/**
 * Check if a workflow has a linear structure (no branches or loops)
 */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Validation requires checking multiple conditions
export function validateLinearWorkflow(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
): ValidationResult {
  const errors: ValidationError[] = []
  const warnings: ValidationError[] = []

  // Build adjacency map
  const outgoingEdges = new Map<string, string[]>()
  const incomingEdges = new Map<string, string[]>()

  for (const edge of edges) {
    if (!outgoingEdges.has(edge.source)) {
      outgoingEdges.set(edge.source, [])
    }
    const sourceEdges = outgoingEdges.get(edge.source)
    if (sourceEdges) {
      sourceEdges.push(edge.target)
    }

    if (!incomingEdges.has(edge.target)) {
      incomingEdges.set(edge.target, [])
    }
    const targetEdges = incomingEdges.get(edge.target)
    if (targetEdges) {
      targetEdges.push(edge.source)
    }
  }

  // Find start nodes (nodes with no incoming edges, typically triggers)
  const startNodes = nodes.filter((node) => {
    const hasIncoming = incomingEdges.has(node.id)
    return !hasIncoming
  })

  if (startNodes.length === 0) {
    errors.push({
      type: 'error',
      message: 'No start node (trigger) found in the workflow',
    })
    return { valid: false, errors, warnings }
  }

  if (startNodes.length > 1) {
    errors.push({
      type: 'error',
      message: 'Marketing workflows must have exactly one start node (trigger)',
    })
    return { valid: false, errors, warnings }
  }

  // Check for branching (nodes with multiple outgoing edges)
  for (const [nodeId, targets] of outgoingEdges.entries()) {
    if (targets.length > 1) {
      const node = nodes.find((n) => n.id === nodeId)
      errors.push({
        type: 'error',
        message: `Node "${node?.data.label || nodeId}" has multiple outgoing connections. Marketing workflows must be linear (no branches).`,
        nodeId,
      })
    }
  }

  // Check for nodes with multiple incoming edges (merge points)
  for (const [nodeId, sources] of incomingEdges.entries()) {
    if (sources.length > 1) {
      const node = nodes.find((n) => n.id === nodeId)
      errors.push({
        type: 'error',
        message: `Node "${node?.data.label || nodeId}" has multiple incoming connections. Marketing workflows must be linear (no merges).`,
        nodeId,
      })
    }
  }

  // Check for cycles
  const visited = new Set<string>()
  const recursionStack = new Set<string>()

  function hasCycle(nodeId: string): boolean {
    visited.add(nodeId)
    recursionStack.add(nodeId)

    const neighbors = outgoingEdges.get(nodeId) || []
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (hasCycle(neighbor)) {
          return true
        }
      } else if (recursionStack.has(neighbor)) {
        return true
      }
    }

    recursionStack.delete(nodeId)
    return false
  }

  for (const startNode of startNodes) {
    if (hasCycle(startNode.id)) {
      errors.push({
        type: 'error',
        message:
          'Workflow contains a cycle. Marketing workflows must be linear.',
      })
      break
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  }
}

/**
 * Validate marketing workflow constraints
 */
export function validateMarketingWorkflow(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  maxSteps = 20,
): ValidationResult {
  const errors: ValidationError[] = []
  const warnings: ValidationError[] = []

  // Check if workflow is linear
  const linearValidation = validateLinearWorkflow(nodes, edges)
  errors.push(...linearValidation.errors)
  warnings.push(...linearValidation.warnings)

  // Check max steps
  if (nodes.length > maxSteps) {
    errors.push({
      type: 'error',
      message: `Workflow has ${nodes.length} steps, but marketing workflows are limited to ${maxSteps} steps.`,
    })
  }

  // Warn if no Brief step is found
  const hasBrief = nodes.some(
    (node) =>
      node.data.type === 'action' && node.data.config?.actionType === 'Brief',
  )

  if (!hasBrief) {
    warnings.push({
      type: 'warning',
      message:
        'Marketing workflows typically start with a Brief step to capture campaign details.',
    })
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  }
}

/**
 * Check if a workflow is a marketing workflow
 * (heuristic based on step types)
 */
export function isMarketingWorkflow(nodes: WorkflowNode[]): boolean {
  const marketingStepTypes = [
    'Brief',
    'Generate Image',
    'Generate Video',
    'Post-processing',
  ]

  return nodes.some(
    (node) =>
      node.data.type === 'action' &&
      marketingStepTypes.includes(node.data.config?.actionType as string),
  )
}
