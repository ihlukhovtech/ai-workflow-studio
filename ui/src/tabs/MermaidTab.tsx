import mermaid from 'mermaid'
import { useEffect, useRef } from 'react'
import { toMermaid } from '../workflow/toMermaid.ts'
import { doWorkflow } from '../workflow/model.ts'

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', flowchart: { htmlLabels: true } })

/** Mermaid renders SVG; clicks are wired on the SVG nodes by their ids. */
export function MermaidTab({ onSelect }: { onSelect: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    mermaid.render('do-mermaid', toMermaid(doWorkflow)).then(({ svg }) => {
      const el = ref.current
      if (cancelled || !el) return
      el.innerHTML = svg
      for (const s of doWorkflow.steps) {
        // Mermaid gives node ids like "do-mermaid-flowchart-read-3"
        const node = el.querySelector<SVGGElement>(`g.node[id*="-${s.id}-"]`)
        if (!node) continue
        node.style.cursor = 'pointer'
        node.addEventListener('click', () => onSelect(s.id))
      }
    })
    return () => {
      cancelled = true
    }
  }, [onSelect])

  return <div ref={ref} style={{ padding: 8 }} />
}
