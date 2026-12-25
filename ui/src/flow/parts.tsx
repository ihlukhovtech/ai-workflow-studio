import { useState } from 'react'
import { blocksOf, listOf, ownEdit, ownProblem, type Edit, type OwnKind } from './edits.ts'
import { dayOf, fmtDay, fmtMinutes, fmtValue, METRICS, plural, valueOf, type Block, type Flow, type Metric } from './flow.ts'
import type { Edits } from './useEdits.ts'

export function Seg<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string; hint?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="st-seg" role="group" aria-label={label}>
      {options.map((o) => <button type="button" key={o.id} title={o.hint} className={o.id === value ? 'on' : ''} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  )
}

/** A suggestion or an own edit. Pressing it puts the edit into the draft or takes it out. */
export function EditCard({ e, edits }: { e: Edit; edits: Edits }) {
  const on = edits.picked.includes(e)
  return (
    <article className={`wf-card ${on ? 'on' : ''}`}>
      <button className="wf-pick" aria-pressed={on} onClick={() => edits.toggle(e.id)}>
        <i className={edits.mode} aria-hidden="true">{on ? '✓' : ''}</i>
        <span><b>{e.title}</b><span className="muted">{e.fact}</span></span>
      </button>
      {on && <p>{e.how}</p>}
      <footer>
        <span className="st-pill">{e.source}</span>
        {e.source === 'my edit' && <button className="wf-quiet" onClick={() => edits.drop(e.id)} aria-label={`Delete my edit ${e.title}`}>Delete</button>}
      </footer>
    </article>
  )
}

function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values)
  const height = (v: number) => Math.max(v ? 3 : 1, (v / max) * 24)
  return (
    <svg className="wf-spark" viewBox={`0 0 ${values.length * 6} 24`} preserveAspectRatio="none" role="img" aria-label={`Calls per day: ${values.join(', ')}`}>
      {values.map((v, i) => <rect key={i} x={i * 6} width={4} y={24 - height(v)} height={height(v)} className={v ? '' : 'zero'} />)}
    </svg>
  )
}

/** The numbers of one block, what comes before and after it, and the edits about it. */
export function BlockCard({ b, flow, edits, onEdit }: { b: Block; flow: Flow; edits: Edits; onEdit: () => void }) {
  const about = edits.all.filter((e) => blocksOf(e).includes(b.id))
  const rank = (m: Metric) => 1 + flow.blocks.filter((x) => valueOf(x, m) > valueOf(b, m)).length
  const steps = (label: string, side: 'from' | 'to') => {
    const links = flow.links.filter((l) => l[side === 'from' ? 'to' : 'from'] === b.id).slice(0, 4)
    return links.length > 0 && <p>{label}: {links.map((l) => `${l[side]} (${l.count}×, ${fmtMinutes(l.gap ?? 0)})`).join(', ')}</p>
  }
  return (
    <div className="wf-block">
      {b.kind === 'hook' ? (
        <p>A hook. {plural(b.calls, 'run')}, {b.failed ? <span className="bad">{plural(b.failed, 'error')}</span> : 'no errors'}, counted over all logs.{b.lastAt && ` Last seen ${fmtDay(dayOf(b.lastAt))}.`}</p>
      ) : (
        <>
          <Spark values={b.daily} />
          <dl>{METRICS.map((m) => <div key={m.id}><dt title={m.hint}>{m.label}</dt><dd>{fmtValue(b, m.id)}</dd><dd className="muted">#{rank(m.id)} of {flow.blocks.length}</dd></div>)}</dl>
          <p className="muted">In {Math.round(b.share * 100)}% of the sessions. You called it {b.byUser}×, Claude {b.byModel}×{b.failed > 0 && <>, <span className="bad">{b.failed} failed</span></>}.</p>
          {steps('Before it', 'from')}
          {steps('After it', 'to')}
          <p className="muted">Work after the call, up to the next call, counts for this block: the logs do not say when a skill ends.</p>
        </>
      )}
      {about.length > 0 && <><h3>Edits of this block</h3>{about.map((e) => <EditCard key={e.id} e={e} edits={edits} />)}</>}
      <button className="wf-quiet" onClick={onEdit}>Make my own edit of this block</button>
    </div>
  )
}

const KINDS: { id: OwnKind; label: string; extra?: string; text?: string }[] = [
  { id: 'change', label: 'Change', text: 'What should be different' },
  { id: 'remove', label: 'Remove', extra: 'Blocks that take over its work (comma between, may be empty)' },
  { id: 'add', label: 'Add', extra: 'After which block (may be empty)', text: 'What the new block does' },
  { id: 'split', label: 'Split', extra: 'Names of the parts (comma between)' },
  { id: 'process', label: 'Own process', text: 'What runs apart' },
]
export function OwnForm({ blocks, start, onAdd, onCancel }: { blocks: string[]; start: string | null; onAdd: (e: Edit) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<OwnKind>('change')
  const [block, setBlock] = useState(start ?? blocks[0] ?? '')
  const [text, setText] = useState('')
  const [extra, setExtra] = useState('')
  const [tried, setTried] = useState(false)
  const k = KINDS.find((x) => x.id === kind)!
  const problem = ownProblem(kind, block, text, extra, blocks)
  const choose = (next: OwnKind) => {
    setKind(next)
    setExtra('')
    setTried(false)
    if (next === 'add') setBlock('')
    else if (kind === 'add') setBlock(start ?? blocks[0] ?? '')
  }
  return (
    <form className="wf-form" onSubmit={(ev) => {
      ev.preventDefault()
      if (problem) return setTried(true)
      onAdd(ownEdit(`own:${Date.now()}`, kind, block.trim(), k.text ? text.trim() : '', k.extra ? listOf(extra).join(',') : ''))
    }}>
      <Seg label="Kind of edit" value={kind} options={KINDS} onChange={choose} />
      {kind === 'add'
        ? <label>Name of the new block<input value={block} onChange={(e) => setBlock(e.target.value)} /></label>
        : <label>Block<select value={block} onChange={(e) => setBlock(e.target.value)}>{blocks.map((b) => <option key={b}>{b}</option>)}</select></label>}
      {k.extra && <label>{k.extra}<input value={extra} onChange={(e) => setExtra(e.target.value)} list="wf-blocks" /></label>}
      {k.text && <label>{k.text}<textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></label>}
      <datalist id="wf-blocks">{blocks.map((b) => <option key={b} value={b} />)}</datalist>
      {tried && problem && <p className="bad" role="alert">{problem}</p>}
      <div className="wf-row"><button className="wf-primary">Add to the draft</button><button type="button" className="wf-quiet" onClick={onCancel}>Cancel</button></div>
    </form>
  )
}
