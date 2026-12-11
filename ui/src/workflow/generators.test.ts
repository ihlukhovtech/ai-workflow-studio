import { describe, expect, it } from 'vitest'
import { doWorkflow, edgeText, stepStats } from './model.ts'
import { toArchify } from './toArchify.ts'
import { toLikec4 } from './toLikec4.ts'
import { toMermaid } from './toMermaid.ts'

const ids = doWorkflow.steps.map((s) => s.id)

describe('do.json test data', () => {
  it('every edge joins two known steps', () => {
    for (const e of doWorkflow.edges) {
      expect(ids).toContain(e.from)
      expect(ids).toContain(e.to)
    }
  })

  it('runs of a step equal the arrows into it, except the start', () => {
    for (const s of doWorkflow.steps.filter((s) => s.id !== 'task')) {
      const into = doWorkflow.edges.filter((e) => e.to === s.id).reduce((n, e) => n + e.count, 0)
      expect(into, s.id).toBe(s.runs)
    }
  })
})

describe.each([
  ['Mermaid', toMermaid(doWorkflow)],
  ['LikeC4', toLikec4(doWorkflow)],
  ['Archify', JSON.stringify(toArchify(doWorkflow, 'out.html'))],
])('%s text model', (_name, text) => {
  it('shows the numbers of every step', () => {
    for (const s of doWorkflow.steps) expect(text).toContain(stepStats(s))
  })

  it('shows the count on every arrow', () => {
    for (const e of doWorkflow.edges) expect(text).toContain(edgeText(e))
  })
})

describe('Archify IR', () => {
  const ir = toArchify(doWorkflow, 'out.html')

  it('puts each node in a declared lane and no two nodes in one cell', () => {
    const lanes = ir.lanes.map((l) => l.id)
    const cells = ir.nodes.map((n) => `${n.lane}:${n.col}`)
    for (const n of ir.nodes) expect(lanes).toContain(n.lane)
    expect(new Set(cells).size).toBe(cells.length)
  })
})
