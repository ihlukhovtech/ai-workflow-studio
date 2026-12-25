import { useEffect, useMemo, useState } from 'react'
import type { Hook } from '../hooks/hooks.ts'
import { Icon } from '../ui/Icon.tsx'
import { useStoredFlag } from '../ui/useStoredFlag.ts'
import { draftOf, overlaps } from './edits.ts'
import './flow.css'
import { flowOf, fmtDay, loadFlow, METRICS, plural, type Days, type FlowState, type Metric, type SkillCall } from './flow.ts'
import { focusOf, graphOf, MARK, offMap, type ArrowNumber } from './graph.ts'
import { MapPair } from './LiveGraph.tsx'
import { BlockCard, EditCard, OwnForm, Seg } from './parts.tsx'
import { suggest } from './suggest.ts'
import { useEdits } from './useEdits.ts'

/** Workflow: the skills as they are used now, and a draft with the edits you pick. */
export function WorkflowScreen() {
  const [state, setState] = useState<FlowState | null>(null)
  useEffect(() => {
    let stale = false
    loadFlow().then((s) => { if (!stale) setState(s) })
    return () => { stale = true }
  }, [])
  if (state?.kind === 'data') return <Workflow calls={state.calls} hooks={state.hooks} />
  return (
    <div className="st-body wf">
      <header className="st-top"><h1>Workflow</h1></header>
      <div className="st-content">
        {!state && <p className="muted" role="status">Loading the workflow…</p>}
        {state?.kind === 'empty' && <p>No skill calls in the logs yet. The studio reads the logs every minute: call a skill in Claude Code, then open this screen again.</p>}
        {state?.kind === 'error' && <p className="bad" role="alert">The workflow did not load. Start the studio again: <code>scripts/dev.sh</code></p>}
      </div>
    </div>
  )
}

/** What the panel on the right shows. */
type Side = { show: 'list' } | { show: 'block'; id: string } | { show: 'form'; block: string | null }
const LIST: Side = { show: 'list' }

function Workflow({ calls, hooks }: { calls: SkillCall[]; hooks: Hook[] }) {
  const [days, setDays] = useState<Days>(14)
  const [metric, setMetric] = useState<Metric>('calls')
  const [arrows, setArrows] = useState<ArrowNumber>('count')
  const [whole, setWhole] = useState(false)
  const [open, toggleOpen] = useStoredFlag('aiw.workflow.suggestions', true)
  const [side, setSide] = useState<Side>(LIST)

  const flow = useMemo(() => flowOf(calls, hooks, days), [calls, hooks, days])
  const edits = useEdits(useMemo(() => suggest(flow), [flow]))
  const { picked } = edits
  const blocks = [...flow.blocks, ...flow.hooks]
  const names = blocks.map((b) => b.id)

  // Hooks have no arrows, so an edit of a hook is listed below the maps and not drawn on them.
  const isHook = (id: string) => flow.hooks.some((h) => h.id === id)
  const onMap = picked.map((e) => ({ ...e, ops: e.ops.filter((o) => !isHook(o.block)) }))
  const now = draftOf(flow.blocks.map((b) => b.id), flow.links, [])
  const draft = draftOf(flow.blocks.map((b) => b.id), flow.links, onMap)
  const changed = draftOf(names, [], picked).nodes.filter((n) => n.mark !== 'same')
  const near = focusOf(flow, draft)
  const focus = whole ? null : near
  const clash = overlaps(picked)

  const show = (next: Side) => {
    setSide(next)
    if (!open) toggleOpen()
  }
  const block = side.show === 'block' ? blocks.find((b) => b.id === side.id) : undefined
  const rest = [...offMap(flow), ...flow.hooks.map((h) => h.id)]
  const title = side.show === 'form' ? 'My own edit' : block ? block.id : 'Suggestions'

  return (
    <div className="st-body wf">
      <header className="st-top">
        <h1>Workflow</h1>
        <span className="st-status" title={`${plural(flow.sessions, 'session')} with skill calls, from ${fmtDay(flow.period.from)}`}><Icon name="clock" size={14} /> Logs up to {fmtDay(flow.period.to)}</span>
        <Seg label="Period" value={days} options={[{ id: 7, label: '7 days' }, { id: 14, label: '14 days' }, { id: 0, label: 'All' }]} onChange={setDays} />
        <Seg label="Number on the blocks" value={metric} options={METRICS} onChange={setMetric} />
        <Seg label="Number on the arrows" value={arrows} options={[{ id: 'count', label: 'How often' }, { id: 'gap', label: 'Time between', hint: 'From one call to the next (median)' }]} onChange={setArrows} />
        <button className={`wf-quiet wf-toggle ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => { setSide(LIST); toggleOpen() }}>Suggestions <b>{edits.all.length}</b></button>
      </header>
      <div className="st-main">
        <div className="wf-stage">
          <div className="st-content">
            <MapPair
              onSelect={(id) => names.includes(id) && show({ show: 'block', id })}
              maps={[
                { title: 'Now', graph: graphOf(flow, now, metric, arrows, focus) },
                { title: 'Draft', note: picked.length ? `${plural(picked.length, 'edit')}, ${plural(changed.length, 'block')} touched` : 'same as now', graph: graphOf(flow, draft, metric, arrows, focus) },
              ]}
            />
            {near && <label className="wf-tick"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> Show the whole workflow, not only what changes</label>}
            {rest.length > 0 && (
              <section aria-label="Not on the map">
                <h2>Not on the map <span>skills called on their own, and hooks</span></h2>
                <div className="wf-rest">{rest.map((id) => {
                  const b = blocks.find((x) => x.id === id)!
                  return <button key={id} onClick={() => show({ show: 'block', id })}><span className={`st-led ${b.failed ? 'red' : 'green'}`} />{id}<small>{b.failed ? plural(b.failed, 'error') : plural(b.calls, b.kind === 'hook' ? 'run' : 'call')}</small></button>
                })}</div>
              </section>
            )}
            <section aria-label="What changes in the draft">
              <h2>What changes in the draft</h2>
              {changed.length
                ? <ul className="wf-changed">{changed.map((n) => <li key={n.id} className={n.mark}><b className="st-mono">{n.id}</b><span>{MARK[n.mark]}: {n.note}</span></li>)}</ul>
                : <p className="muted">Nothing yet. Pick a suggestion or make your own edit. Click a block to see its numbers.</p>}
              {clash.map((c) => <p key={c.block} className="wf-warn">{c.titles.length} edits touch <b>{c.block}</b>. Their texts have to be joined.</p>)}
            </section>
          </div>
          <footer className="wf-bar">
            <button className="wf-primary" disabled title="Needs the Runs screen, which does not exist yet"><Icon name="runs" size={14} /> Check the draft <em>soon</em></button>
            <button className="wf-quiet" onClick={() => show({ show: 'form', block: null })}>Make my own edit</button>
          </footer>
        </div>
        {open && (
          <aside className="wf-side" aria-label={title}>
            <div className="wf-row">
              <h2 className={block ? 'st-mono' : ''}>{title}</h2>
              <span className="st-spacer" />
              {side.show === 'list'
                ? <Seg label="How many edits at once" value={edits.mode} options={[{ id: 'one', label: 'One edit', hint: 'You know exactly what caused the difference' }, { id: 'set', label: 'Set of edits' }]} onChange={edits.setMode} />
                : <button className="wf-quiet" onClick={() => setSide(LIST)}>All suggestions</button>}
            </div>
            {side.show === 'form' ? <OwnForm key={side.block ?? ''} blocks={names} start={side.block} onAdd={(e) => { edits.add(e); setSide(LIST) }} onCancel={() => setSide(LIST)} />
              : block ? <BlockCard b={block} flow={flow} edits={edits} onEdit={() => show({ show: 'form', block: block.id })} />
              : side.show === 'block' ? <p className="muted">{side.id} was not called in this period.</p>
              : edits.all.length ? edits.all.map((e) => <EditCard key={e.id} e={e} edits={edits} />)
              : <p className="muted">The numbers of this period ask for no edit.</p>}
          </aside>
        )}
      </div>
    </div>
  )
}
