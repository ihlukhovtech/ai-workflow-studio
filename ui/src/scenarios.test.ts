import { describe, expect, it } from 'vitest'

/**
 * The scenarios in docs/scenarios/ and the screen tests agree (docs/scenarios/README.md, "Rules"):
 * every scenario ID has a test that names it, every row of the flow table has a scenario,
 * and every screen file has the 7 diagram types.
 */

const raw = (files: Record<string, unknown>) => Object.entries(files as Record<string, string>)
const docs = raw(import.meta.glob('../../docs/scenarios/*.md', { query: '?raw', import: 'default', eager: true }))
const tests = raw(import.meta.glob(['./**/*.test.ts', './**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }))

const name = (path: string) => path.split('/').pop()!
const screens = docs.filter(([, text]) => /^Code: /m.test(text))
const readme = docs.find(([path]) => name(path) === 'README.md')?.[1] ?? ''

/** `### SKILLS-S4. Move…` → SKILLS-S4 */
export const scenarioIds = (text: string) => [...text.matchAll(/^### ([A-Z]+-[A-Z]\d+)\. /gm)].map((m) => m[1])
/** IDs in the first column of the flow table, only those of a scenario (W1 has none). */
export const tableIds = (text: string) => [...text.matchAll(/^\| ([A-Z]+-[A-Z]\d+) \|/gm)].map((m) => m[1])
/** A test or describe title that starts with the ID: it('SKILLS-S4 j / k …'). */
export const hasTest = (id: string, sources: string[]) =>
  sources.some((s) => new RegExp(`\\b(?:it|test|describe)\\(\\s*['"\`]${id}\\b(?!\\d)`).test(s))

export const DIAGRAMS: Record<string, RegExp> = {
  flowchart: /^flowchart /m,
  sequence: /^sequenceDiagram$/m,
  'event modeling': /^eventmodeling$/m,
  // GitHub's Mermaid knows agentflow only as agentflow-beta (checked on GitHub, PR #16); plain agentflow does not render there.
  agentflow: /^agentflow-beta\b/m,
  C4: /^C4(?:Context|Container|Component|Dynamic|Deployment)$/m,
  requirement: /^requirementDiagram$/m,
  // The same for use case: GitHub draws it only as usecase-beta (docs/scenarios/README.md).
  'use case': /^usecase-beta$/m,
}
/** Diagram types found in ```mermaid blocks. */
export function diagramTypes(text: string): string[] {
  const blocks = [...text.matchAll(/```mermaid\n([\s\S]*?)```/g)].map((m) => m[1])
  return Object.keys(DIAGRAMS).filter((t) => blocks.some((b) => DIAGRAMS[t].test(b)))
}

describe('the checks themselves', () => {
  it('reads IDs from headings and table rows, and finds a test only by its title', () => {
    expect(scenarioIds('### SKILLS-S4. Keys\n### S9. old\n#### SHELL-F1. no')).toEqual(['SKILLS-S4'])
    expect(tableIds('| SHELL-F1 | Shell |\n| W1 | Spike |')).toEqual(['SHELL-F1'])
    expect(hasTest('SKILLS-S1', ["it('SKILLS-S1 shows groups'"])).toBe(true)
    expect(hasTest('SKILLS-S1', ["it('SKILLS-S12 other'"])).toBe(false)
    expect(hasTest('SKILLS-S1', ['// SKILLS-S1 only in a comment'])).toBe(false)
    expect(diagramTypes('```mermaid\nsequenceDiagram\n```\n```mermaid\nusecase-beta\n```')).toEqual(['sequence', 'use case'])
    expect(diagramTypes('```mermaid\nagentflow TB\n```')).toEqual([])
    expect(diagramTypes('```mermaid\nagentflow-beta TB\n```')).toEqual(['agentflow'])
    expect(diagramTypes('```mermaid\nusecase\n```')).toEqual([])
  })
})

describe('docs/scenarios and the screen tests', () => {
  it('finds the screen files and the flow table', () => {
    expect(screens.map(([p]) => name(p)).sort()).toEqual(['hooks-screen.md', 'shell.md', 'skills-screen.md', 'workflow-screen.md'])
    expect(tableIds(readme).length).toBeGreaterThan(0)
  })

  it.each(screens.map(([p, text]) => [name(p), text]))('every scenario of %s has a test with its ID', (_, text) => {
    const ids = scenarioIds(text)
    expect(ids.length).toBeGreaterThan(0)
    expect(ids.filter((id) => !hasTest(id, tests.map(([, t]) => t)))).toEqual([])
  })

  it.each(screens.map(([p, text]) => [name(p), text]))('%s has all 7 diagram types', (_, text) => {
    expect(diagramTypes(text)).toEqual(Object.keys(DIAGRAMS))
  })

  it('every scenario is a row of the flow table, and every row has a scenario', () => {
    const all = screens.flatMap(([, text]) => scenarioIds(text)).sort()
    expect(tableIds(readme).sort()).toEqual(all)
  })
})
