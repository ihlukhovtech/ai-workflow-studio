import { type Workflow, edgeText, stepStats } from './model.ts'

const esc = (s: string) => s.replaceAll("'", "\\'")

const style: Record<string, string> = {
  step: 'color primary',
  check: 'color green',
  gate: 'color amber\n      shape storage',
  external: 'color gray\n      shape person',
}

/** LikeC4 DSL with numbers in descriptions and relation titles. */
export function toLikec4(wf: Workflow): string {
  const out: string[] = [
    '// Generated from src/workflow/do.json by scripts/generate.ts. Do not edit.',
    'specification {',
    '  element step',
    '  element check',
    '  element gate',
    '  element external',
    '}',
    '',
    'model {',
  ]
  for (const s of wf.steps) {
    out.push(
      `  ${s.id} = ${s.kind} '${esc(s.label)}' {`,
      `    description '${esc(stepStats(s))}'`,
      `    style {`,
      `      ${style[s.kind]}`,
      `    }`,
      `  }`,
    )
  }
  for (const e of wf.edges) {
    const line = e.role === 'return' || e.role === 'error' ? ' {\n    style {\n      line dashed\n    }\n  }' : ''
    out.push(`  ${e.from} -> ${e.to} '${esc(edgeText(e))}'${line}`)
  }
  out.push('}', '', 'views {', `  view ${wf.id} {`, `    title '${esc(wf.title)}'`, '    include *', '    autoLayout TopBottom', '  }', '}', '')
  return out.join('\n')
}
