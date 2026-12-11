import { type Workflow, edgeText, stepStats } from './model.ts'

/** Lane and column for each step: Archify places nodes on a lane × column grid, columns 0–5 only. */
const place: Record<string, { lane: string; col: number }> = {
  task: { lane: 'input', col: 0 },
  read: { lane: 'agent', col: 0 },
  ticket: { lane: 'input', col: 1 },
  waitOk: { lane: 'owner', col: 1 },
  test: { lane: 'agent', col: 1 },
  change: { lane: 'agent', col: 2 },
  verify: { lane: 'agent', col: 3 },
  review: { lane: 'agent', col: 4 },
  report: { lane: 'agent', col: 5 },
  log: { lane: 'input', col: 5 },
}

const nodeType: Record<string, string> = {
  step: 'backend',
  check: 'security',
  gate: 'security',
  external: 'external',
}

/** Archify workflow JSON IR (schema_version 2) with numbers in sublabels and edge labels. */
export function toArchify(wf: Workflow, output: string) {
  return {
    schema_version: 2,
    diagram_type: 'workflow',
    meta: {
      title: wf.title,
      subtitle: wf.period,
      animation: 'none',
      visual_preset: 'classic',
      quality_profile: 'standard',
      output,
    },
    lanes: [
      { id: 'input', label: 'In and out' },
      { id: 'agent', label: 'Agent' },
      { id: 'owner', label: 'Owner gate', variant: 'exception' },
    ],
    mainPath: ['task', 'read', 'test', 'change', 'verify', 'review', 'report', 'log'],
    nodes: wf.steps.map((s) => ({
      id: s.id,
      lane: place[s.id].lane,
      col: place[s.id].col,
      type: nodeType[s.kind],
      label: s.label,
      sublabel: stepStats(s),
      width: 200,
    })),
    edges: wf.edges.map((e) => ({
      id: `${e.from}-${e.to}`,
      from: e.from,
      to: e.to,
      label: edgeText(e),
      role: e.role,
    })),
  }
}
