import data from './do.json' with { type: 'json' }

export type StepKind = 'step' | 'gate' | 'check' | 'external'
export type EdgeRole = 'main' | 'branch' | 'return' | 'error'

export interface Step {
  id: string
  label: string
  kind: StepKind
  runs: number
  avgMin: number
}

export interface Edge {
  from: string
  to: string
  label: string
  count: number
  role: EdgeRole
}

export interface Workflow {
  id: string
  title: string
  source: string
  period: string
  steps: Step[]
  edges: Edge[]
}

export const doWorkflow = data as Workflow

/** Text shown under a step label: the same in all three renderers. */
export function stepStats(step: Step): string {
  if (step.kind === 'external') return `${step.runs} tasks`
  return `${step.runs} runs · ${step.avgMin} min avg`
}

/** Text on an arrow: the same in all three renderers. */
export function edgeText(edge: Edge): string {
  return edge.label ? `${edge.label} (${edge.count})` : `${edge.count}`
}
