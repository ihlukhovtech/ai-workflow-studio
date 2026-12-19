// Variant 5, "focus": dark, large type, icon menu, three things to do first, short table with row expand, ⌘K commands.
import { useEffect, useRef, useState } from 'react'
import { applyFilters, hasFailures, isStale, type Skill } from '../../skills/filters.ts'
import { daysAgo, isPlugin, sortSkills, summarize, topActions, type SortKey } from '../../skills/model.ts'
import { fmtAgo, fmtDate, Icon, Mark, NAV, NOTES, StateView, useSidebar, useSkills } from '../shared.tsx'
import './v5.css'

type View = { failed: boolean; stale: boolean; sort: SortKey }
type Command = { id: string; label: string; run: () => void }

export default function App() {
  const { state, now } = useSkills()
  const [open, toggle] = useSidebar('v5')
  const [palette, setPalette] = useState(false)
  const [view, setView] = useState<View>({ failed: false, stale: false, sort: 'calls' })
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const skills = state?.kind === 'list' ? state.skills : []
  const commands: Command[] = [
    { id: 'f', label: 'Show skills with failures', run: () => setView({ ...view, failed: true, stale: false }) },
    { id: 's', label: 'Show skills with no calls for 30+ days', run: () => setView({ ...view, stale: true, failed: false }) },
    { id: 'a', label: 'Show all skills', run: () => setView({ ...view, stale: false, failed: false }) },
    { id: 'c', label: 'Sort by calls', run: () => setView({ ...view, sort: 'calls' }) },
    { id: 'l', label: 'Sort by last call', run: () => setView({ ...view, sort: 'lastCallAt' }) },
    { id: 'm', label: open ? 'Collapse menu' : 'Expand menu', run: toggle },
    ...skills.map((s) => ({ id: `o-${s.skillName}`, label: `Open ${s.skillName}`, run: () => setExpanded(s.skillName) })),
  ]

  return (
    <div className={`v5 ${open ? '' : 'v5-collapsed'}`}>
      <aside className="v5-side" aria-label="Main menu">
        <button className="v5-icon" onClick={toggle} aria-label={open ? 'Collapse menu' : 'Expand menu'} aria-expanded={open}><Icon name="panel" size={18} /></button>
        <nav aria-label="Screens">
          {NAV.map((n) => (
            <a key={n.id} href="#" className={`${n.id === 'skills' ? 'active' : ''} ${n.soon ? 'soon' : ''}`} title={n.soon ? `${n.label} (soon)` : n.label} aria-disabled={n.soon}>
              <Icon name={n.icon} size={20} />
              {open && <span>{n.label}</span>}
            </a>
          ))}
        </nav>
        <Mark n={2} />
      </aside>
      <div className="v5-body">
        <header className="v5-top">
          <button className="v5-cmd" onClick={() => setPalette(true)}>
            <Icon name="search" /> <span>Type a command or a skill name</span> <kbd>⌘K</kbd>
          </button>
          <Mark n={3} />
          <Mark n={8} />
        </header>
        <main className="v5-main">
          <StateView state={state}>
            {(list) => <Screen skills={list} now={now} view={view} setView={setView} expanded={expanded} setExpanded={setExpanded} />}
          </StateView>
        </main>
      </div>
      {palette && <Palette commands={commands} onClose={() => setPalette(false)} />}
    </div>
  )
}

function Screen(props: { skills: Skill[]; now: Date; view: View; setView: (v: View) => void; expanded: string | null; setExpanded: (n: string | null) => void }) {
  const { skills, now, view, setView, expanded, setExpanded } = props
  const [all, setAll] = useState(false)
  const sum = summarize(skills, now)
  const todo = topActions(skills, now, 3)
  const rows = sortSkills(applyFilters(skills, view, now), view.sort, 'desc')
  const shown = all ? rows : rows.slice(0, 10)
  const max = Math.max(1, ...skills.map((s) => s.calls))

  return (
    <>
      <section aria-label="Three things to do first">
        <h1>Three things to look at <Mark n={4} /> <Mark n={1} /></h1>
        <p className="v5-sub">{sum.failing} skills fail, {sum.stale} have no calls for 30+ days, {sum.skills} skills in total.</p>
        <ol className="v5-todo">
          {todo.map(({ skill: s, reason }, i) => (
            <li key={s.skillName} className={reason}>
              <span className="v5-n">{i + 1}</span>
              <div>
                <b className="v5-mono">{s.skillName}</b>
                <span>{reason === 'failed' ? `${s.failedCalls} failed model calls of ${s.modelCalls}` : `no calls for ${daysAgo(s.lastCallAt, now)} days`}</span>
              </div>
              <button onClick={() => setExpanded(s.skillName)}>Open</button>
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="Skills">
        <div className="v5-tablehead">
          <h2>Skills <span>{rows.length}</span> <Mark n={5} /></h2>
          <div className="v5-toggles">
            <label><input type="checkbox" checked={view.failed} onChange={(e) => setView({ ...view, failed: e.target.checked })} /> With failures</label>
            <label><input type="checkbox" checked={view.stale} onChange={(e) => setView({ ...view, stale: e.target.checked })} /> No calls 30+ days</label>
          </div>
        </div>
        <div className="v5-rows">
          {shown.map((s) => {
            const isOpen = expanded === s.skillName
            return (
              <div key={s.skillName} className={`v5-item ${isOpen ? 'open' : ''}`}>
                <button className="v5-row" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : s.skillName)}>
                  <span className={`v5-chev ${isOpen ? 'down' : ''}`}><Icon name="chevron" size={14} /></span>
                  <span className="v5-mono">{s.skillName}</span>
                  <span className="v5-bar" title={`${s.userCalls} by me, ${s.modelCalls} by model`}>
                    <span className="me" style={{ width: `${(s.userCalls / max) * 100}%` }} />
                    <span className="model" style={{ width: `${(s.modelCalls / max) * 100}%` }} />
                  </span>
                  <span className="v5-calls">{s.calls}</span>
                  <span className={isStale(s, now) ? 'old' : 'v5-muted'}>{fmtAgo(s.lastCallAt, now)}</span>
                  <span className={hasFailures(s) ? 'bad' : 'v5-muted'}>{s.failedCalls ? `${s.failedCalls} failed` : '–'}</span>
                </button>
                {isOpen && (
                  <div className="v5-detail">
                    <Mark n={6} />
                    <span>Last call <b>{fmtDate(s.lastCallAt)}</b></span>
                    <span>By me <b>{s.userCalls}</b></span>
                    <span>By model <b>{s.modelCalls}</b> <Mark n={7} /></span>
                    <span>Source <b>{isPlugin(s.skillName) ? 'plugin' : 'my skill'}</b></span>
                    <button disabled title="Needs a backend: later task"><Icon name="wrench" size={14} /> Fix</button>
                    <button disabled title={isPlugin(s.skillName) ? 'The plugin owns this skill' : 'Needs a backend: later task'}><Icon name="trash" size={14} /> Delete</button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {rows.length > 10 && (
          <button className="v5-more" onClick={() => setAll(!all)}>{all ? 'Show top 10' : `Show all ${rows.length}`}</button>
        )}
        <p className="v5-notes">{NOTES.join(' ')}</p>
      </section>
    </>
  )
}

function Palette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const found = commands.filter((c) => c.label.toLowerCase().includes(q.toLowerCase())).slice(0, 8)
  const run = (c: Command | undefined) => {
    if (!c) return
    c.run()
    onClose()
  }
  return (
    <div className="v5-overlay" onClick={onClose}>
      <div className="v5-palette" role="dialog" aria-label="Commands" onClick={(e) => e.stopPropagation()}>
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setI(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setI(Math.min(i + 1, found.length - 1))
            else if (e.key === 'ArrowUp') setI(Math.max(i - 1, 0))
            else if (e.key === 'Enter') run(found[i])
            else if (e.key === 'Escape') onClose()
            else return
            e.preventDefault()
          }}
          placeholder="Filter, sort or open a skill"
          aria-label="Command"
        />
        <ul>
          {found.map((c, n) => (
            <li key={c.id}>
              <button className={n === i ? 'on' : ''} onMouseEnter={() => setI(n)} onClick={() => run(c)}>{c.label}</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
