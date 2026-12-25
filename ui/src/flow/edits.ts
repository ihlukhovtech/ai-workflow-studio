import type { Link } from './flow.ts'

/** Edits of the workflow, pure logic: what one edit does to the blocks, and the draft with several edits on top. */

export type Op =
  | { op: 'change'; block: string; text: string }
  | { op: 'process'; block: string; text: string }
  | { op: 'remove'; block: string; into: string[]; text: string }
  | { op: 'add'; block: string; after: string | null; text: string }
  | { op: 'split'; block: string; parts: string[] }
export type Edit = {
  id: string
  title: string
  source: 'script' | 'my edit'
  /** What the logs say; the reason for the edit. */
  fact: string
  /** What would be different. */
  how: string
  ops: Op[]
}

export type Mark = 'same' | 'change' | 'add' | 'remove' | 'process'
export type DraftNode = { id: string; mark: Mark; note: string }
export type DraftLink = Link & { mark: 'same' | 'add' | 'remove' }
export type Draft = { nodes: DraftNode[]; links: DraftLink[] }

/** The workflow with the edits laid on top. A removed block stays, marked, so you see what goes. */
export function draftOf(blocks: string[], links: Link[], edits: Edit[]): Draft {
  const nodes = new Map<string, DraftNode>(blocks.map((id) => [id, { id, mark: 'same', note: '' }]))
  const out: DraftLink[] = links.map((l) => ({ ...l, mark: 'same' }))

  const mark = (id: string, next: Mark, note: string) => {
    const was = nodes.get(id)
    // A removal wins over other edits of the block, and a new block stays new when a later edit changes it.
    const kept = next !== 'remove' && (was?.mark === 'remove' || was?.mark === 'add') ? was.mark : next
    nodes.set(id, { id, mark: kept, note: [was?.note, note].filter(Boolean).join('; ') })
  }
  /** `count`: how often the arrow it replaces was used; 0 for one that replaces nothing. */
  const link = (from: string, to: string, count = 0) => {
    if (from !== to && !out.some((l) => l.from === from && l.to === to && l.mark !== 'remove')) out.push({ from, to, count, gap: null, mark: 'add' })
  }
  const cut = (id: string) => {
    const gone = out.filter((l) => l.mark !== 'remove' && (l.from === id || l.to === id))
    for (const l of gone) l.mark = 'remove'
    return gone
  }
  /** Arrows into the removed block go to `first`, arrows out of it start at `last`. */
  const rewire = (id: string, gone: DraftLink[], first: string, last: string) => {
    for (const l of gone) {
      if (l.to === id) link(l.from, first, l.count)
      else link(last, l.to, l.count)
    }
  }

  for (const op of edits.flatMap((e) => e.ops)) {
    if (op.op === 'change' || op.op === 'process') mark(op.block, op.op, op.text)
    else if (op.op === 'add') {
      mark(op.block, 'add', op.text)
      if (op.after) link(op.after, op.block)
    } else if (op.op === 'remove') {
      const gone = cut(op.block)
      mark(op.block, 'remove', op.text)
      for (const target of op.into) rewire(op.block, gone, target, target)
    } else {
      const gone = cut(op.block)
      mark(op.block, 'remove', `becomes ${op.parts.length} parts`)
      for (const id of op.parts) mark(id, nodes.has(id) ? 'change' : 'add', `part of ${op.block}`)
      op.parts.slice(1).forEach((id, i) => link(op.parts[i], id))
      rewire(op.block, gone, op.parts[0], op.parts.at(-1)!)
    }
  }
  return { nodes: [...nodes.values()], links: out }
}

export const blocksOf = (e: Edit) => [...new Set(e.ops.flatMap((o) => (o.op === 'split' ? [o.block, ...o.parts] : [o.block])))]

/** Blocks that two or more of the edits touch: their texts have to be joined by hand. */
export function overlaps(edits: Edit[]): { block: string; titles: string[] }[] {
  const by = new Map<string, string[]>()
  for (const e of edits) for (const b of blocksOf(e)) by.set(b, [...(by.get(b) ?? []), e.title])
  return [...by].filter(([, titles]) => titles.length > 1).map(([block, titles]) => ({ block, titles }))
}

export type OwnKind = Op['op']
export const listOf = (text: string) => [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))]

/** What still stops the form from being added, or null. */
export function ownProblem(kind: OwnKind, block: string, text: string, extra: string, blocks: string[]): string | null {
  const names = listOf(extra)
  if (!block.trim()) return kind === 'add' ? 'Name the new block' : 'Pick a block'
  if (kind === 'add' && blocks.includes(block.trim())) return `${block.trim()} is already in the workflow`
  if ((kind === 'add' && names.length) || kind === 'remove') {
    const unknown = names.find((n) => !blocks.includes(n))
    if (unknown) return `There is no block ${unknown}`
    if (names.includes(block.trim())) return 'A block cannot take over from itself'
  }
  if (kind === 'split') {
    if (names.length < 2) return 'Name two parts or more'
    if (names.includes(block.trim())) return 'Give the parts other names than the block'
  }
  if (['change', 'add', 'process'].includes(kind) && !text.trim()) return 'Say it in a few words'
  return null
}

const VERB: Record<OwnKind, string> = { change: 'Change', remove: 'Remove', add: 'Add', split: 'Split', process: 'Give its own process to' }
/** `extra`: the blocks that take over (remove), the block before it (add), the parts (split). */
export function ownEdit(id: string, kind: OwnKind, block: string, text: string, extra: string): Edit {
  const names = listOf(extra)
  const op: Op =
    kind === 'remove' ? { op: 'remove', block, into: names, text: names.length ? `goes into ${names.join(', ')}` : 'is not replaced' }
    : kind === 'add' ? { op: 'add', block, after: names[0] ?? null, text }
    : kind === 'split' ? { op: 'split', block, parts: names }
    : { op: kind, block, text }
  const how = text || (op.op === 'remove' ? `It ${op.text}.` : op.op === 'split' ? `Parts: ${names.join(', ')}.` : '')
  return { id, title: `${VERB[kind]} ${block}`, source: 'my edit', fact: 'Your own edit, no numbers behind it yet.', how, ops: [op] }
}
