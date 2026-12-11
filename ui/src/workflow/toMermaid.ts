import { type Workflow, edgeText, stepStats } from './model.ts'

const shape: Record<string, [string, string]> = {
  step: ['[', ']'],
  check: ['[[', ']]'],
  gate: ['{', '}'],
  external: ['([', '])'],
}

const quote = (s: string) => `"${s.replaceAll('"', '#quot;')}"`

/** Mermaid flowchart text with numbers on nodes and arrows. */
export function toMermaid(wf: Workflow): string {
  const lines = ['flowchart TD']
  for (const s of wf.steps) {
    const [open, close] = shape[s.kind]
    lines.push(`  ${s.id}${open}${quote(`${s.label}<br/><small>${stepStats(s)}</small>`)}${close}`)
  }
  for (const e of wf.edges) {
    const arrow = e.role === 'return' || e.role === 'error' ? '-.->' : '-->'
    lines.push(`  ${e.from} ${arrow}|${quote(edgeText(e))}| ${e.to}`)
  }
  for (const s of wf.steps) lines.push(`  class ${s.id} ${s.kind}`)
  lines.push(
    '  classDef gate fill:#fff4d6,stroke:#b7791f',
    '  classDef check fill:#e6f4ea,stroke:#2f855a',
    '  classDef external fill:#eef2f7,stroke:#64748b',
  )
  return lines.join('\n')
}
