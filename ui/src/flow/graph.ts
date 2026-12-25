import type { Draft, Mark } from './edits.ts'
import { dayOf, fmtDay, fmtMinutes, fmtValue, valueOf, type Flow, type Metric } from './flow.ts'

/** What the map draws, without the drawing library. */
export type Color = 'primary' | 'muted' | 'slate' | 'amber' | 'green' | 'red' | 'gray' | 'indigo'
export type GNode = { id: string; title: string; text: string; color: Color; ghost: boolean }
export type GEdge = { from: string; to: string; label: string; color: Color; line: 'solid' | 'dashed' }
export type Graph = { nodes: GNode[]; edges: GEdge[] }
export type ArrowNumber = 'count' | 'gap'

export const MARK: Record<Mark, string> = { same: '', change: 'changes', add: 'new', remove: 'goes away', process: 'own process' }
const COLOR = { change: 'amber', add: 'green', remove: 'red', process: 'indigo' } as const

/** An arrow used once is noise on the map, unless there are no others. */
const rare = (flow: Flow) => (flow.links.some((l) => l.count > 1) ? 2 : 1)
const visible = (flow: Flow, draft: Draft) => draft.links.filter((l) => l.count >= rare(flow) || (l.mark === 'add' && l.count === 0))

/** `focus`: draw only these blocks, so a small map stays readable. */
export function graphOf(flow: Flow, draft: Draft, metric: Metric, arrows: ArrowNumber, focus: Set<string> | null): Graph {
  const by = new Map(flow.blocks.map((b) => [b.id, b]))
  const links = visible(flow, draft)
  const linked = new Set(links.flatMap((l) => [l.from, l.to]))
  const nodes = draft.nodes.filter((n) => (focus ? focus.has(n.id) : n.mark !== 'same' || linked.has(n.id)))
  const shown = new Set(nodes.map((n) => n.id))
  const top = Math.max(1, ...nodes.map((n) => by.get(n.id)).filter((b) => b !== undefined).map((b) => valueOf(b, metric)))
  return {
    nodes: nodes.map((n) => {
      const b = by.get(n.id)
      const heat = b ? valueOf(b, metric) / top : 0
      const note = n.mark === 'same' ? (b?.lastAt ? `last ${fmtDay(dayOf(b.lastAt))}` : '') : n.mark === 'remove' ? n.note : `${MARK[n.mark]}: ${n.note}`
      return {
        id: n.id, title: n.id, ghost: n.mark === 'remove',
        text: [b ? fmtValue(b, metric) : '', note].filter(Boolean).join('\n'),
        color: n.mark !== 'same' ? COLOR[n.mark] : heat > 0.6 ? 'primary' : heat > 0.2 ? 'slate' : 'muted',
      }
    }),
    edges: links.filter((l) => shown.has(l.from) && shown.has(l.to)).map((l) => ({
      from: l.from, to: l.to,
      color: l.mark === 'add' ? 'green' : l.mark === 'remove' ? 'red' : 'gray',
      line: l.mark === 'same' ? 'solid' : 'dashed',
      label: l.mark === 'add' ? 'new' : l.mark === 'remove' ? 'goes away' : arrows === 'count' ? `${l.count}×` : fmtMinutes(l.gap ?? 0),
    })),
  }
}

/** The changed blocks and their direct neighbours; null when nothing on the map changes. */
export function focusOf(flow: Flow, draft: Draft): Set<string> | null {
  const hot = new Set(draft.nodes.filter((n) => n.mark !== 'same').map((n) => n.id))
  if (!hot.size) return null
  return new Set([...hot, ...visible(flow, draft).filter((l) => hot.has(l.from) || hot.has(l.to)).flatMap((l) => [l.from, l.to])])
}

/** Skills without an arrow: they are left off the map and listed under it. */
export function offMap(flow: Flow): string[] {
  const linked = new Set(flow.links.filter((l) => l.count >= rare(flow)).flatMap((l) => [l.from, l.to]))
  return flow.blocks.filter((b) => !linked.has(b.id)).map((b) => b.id)
}
