// Variant 1, in the spirit of Linear: dark, dense, grouped list, side panel, j/k keys.
import { useState, type KeyboardEvent } from 'react'
import { hasFailures, isStale, type Skill } from '../../skills/filters.ts'
import { groupByStatus, isPlugin, type GroupKey } from '../../skills/model.ts'
import { fmtAgo, fmtDate, Icon, Mark, NAV, NOTES, StateView, useSidebar, useSkills } from '../shared.tsx'
import './v1.css'

type Chip = 'all' | 'failed' | 'stale' | 'plugins'
const GROUP_LABEL: Record<GroupKey, string> = { attention: 'Needs attention', stale: 'No calls for 30+ days', healthy: 'Alive' }

export default function App() {
  const { state, now } = useSkills()
  const [open, toggle] = useSidebar('v1')
  return (
    <div className={`v1 ${open ? '' : 'v1-collapsed'}`}>
      <aside className="v1-side" aria-label="Main menu">
        <div className="v1-brand">
          <span className="v1-logo">A</span>
          {open && <span>AI Workflow Studio</span>}
          <Mark n={2} />
        </div>
        {['Workflows', 'Data'].map((g) => (
          <nav key={g} className="v1-navgroup" aria-label={g}>
            {open && <div className="v1-navtitle">{g}</div>}
            {NAV.filter((n) => n.group === g).map((n) => (
              <a key={n.id} href="#" className={`v1-nav ${n.id === 'skills' ? 'active' : ''} ${n.soon ? 'soon' : ''}`} title={n.soon ? `${n.label} (soon)` : n.label} aria-disabled={n.soon}>
                <Icon name={n.icon} />
                {open && <span>{n.label}</span>}
                {open && n.soon && <em>soon</em>}
              </a>
            ))}
          </nav>
        ))}
      </aside>
      <div className="v1-body">
        <header className="v1-top">
          <button className="v1-icon" onClick={toggle} aria-label={open ? 'Collapse menu' : 'Expand menu'} aria-expanded={open}>
            <Icon name="panel" />
          </button>
          <span className="v1-crumb">Workflows <Icon name="chevron" size={12} /> <b>Skills & hooks</b></span>
          <Mark n={3} />
          <span className="v1-spacer" />
          <span className="v1-hint">j / k to move · Enter to open <Mark n={1} /></span>
        </header>
        <StateView state={state}>{(skills) => <Screen skills={skills} now={now} />}</StateView>
      </div>
    </div>
  )
}

function Screen({ skills, now }: { skills: Skill[]; now: Date }) {
  const [chip, setChip] = useState<Chip>('all')
  const [q, setQ] = useState('')
  const [cursor, setCursor] = useState(0)
  const [selected, setSelected] = useState<Skill | null>(null)
  const [folded, setFolded] = useState<Record<string, boolean>>({})

  const visible = skills.filter(
    (s) =>
      s.skillName.toLowerCase().includes(q.toLowerCase()) &&
      (chip === 'all' || (chip === 'failed' && hasFailures(s)) || (chip === 'stale' && isStale(s, now)) || (chip === 'plugins' && isPlugin(s.skillName))),
  )
  const groups = groupByStatus(visible, now)
  const flat = groups.flatMap((g) => (folded[g.key] ? [] : g.skills))
  const chips: [Chip, string, number][] = [
    ['all', 'All', skills.length],
    ['failed', 'With failures', skills.filter(hasFailures).length],
    ['stale', 'No calls 30+ days', skills.filter((s) => isStale(s, now)).length],
    ['plugins', 'Plugins', skills.filter((s) => isPlugin(s.skillName)).length],
  ]

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'j' || e.key === 'ArrowDown') setCursor((c) => Math.min(c + 1, flat.length - 1))
    else if (e.key === 'k' || e.key === 'ArrowUp') setCursor((c) => Math.max(c - 1, 0))
    else if (e.key === 'Enter' && flat[cursor]) setSelected(flat[cursor])
    else if (e.key === 'Escape') setSelected(null)
    else return
    e.preventDefault()
  }

  return (
    <div className="v1-main">
      <section className="v1-list" tabIndex={0} onKeyDown={onKey} aria-label="Skills list, use j and k to move">
        <div className="v1-toolbar">
          <div className="v1-chips" role="group" aria-label="Filters">
            {chips.map(([id, label, n]) => (
              <button key={id} className={`v1-chip ${chip === id ? 'on' : ''} chip-${id}`} aria-pressed={chip === id} onClick={() => setChip(id)}>
                {label} <span>{n}</span>
              </button>
            ))}
            <Mark n={8} />
          </div>
          <label className="v1-search">
            <Icon name="search" size={14} />
            <span className="sr-only">Search skills</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name" />
          </label>
        </div>
        {groups.map((g) => (
          <div key={g.key} className={`v1-group g-${g.key}`}>
            <button className="v1-ghead" onClick={() => setFolded((f) => ({ ...f, [g.key]: !f[g.key] }))} aria-expanded={!folded[g.key]}>
              <span className={`v1-caret ${folded[g.key] ? '' : 'down'}`}><Icon name="chevron" size={12} /></span>
              <span className="v1-dot" />
              {GROUP_LABEL[g.key]} <span className="v1-count">{g.skills.length}</span>
              {g.key === 'attention' && <Mark n={4} />}
            </button>
            {!folded[g.key] &&
              g.skills.map((s) => {
                const i = flat.indexOf(s)
                return (
                  <button
                    key={s.skillName}
                    className={`v1-row ${i === cursor ? 'cursor' : ''} ${selected?.skillName === s.skillName ? 'sel' : ''}`}
                    onClick={() => {
                      setCursor(i)
                      setSelected(s)
                    }}
                  >
                    <span className="v1-dot" />
                    <span className="v1-name">{s.skillName}</span>
                    {isPlugin(s.skillName) && <span className="v1-tag">plugin</span>}
                    <span className="v1-spacer" />
                    {s.failedCalls > 0 && <span className="v1-fail"><Icon name="alert" size={12} /> {s.failedCalls}</span>}
                    <span className="v1-num" title="by me / by model">{s.userCalls} / {s.modelCalls}</span>
                    <span className={`v1-ago ${isStale(s, now) ? 'old' : ''}`}>{fmtAgo(s.lastCallAt, now)}</span>
                  </button>
                )
              })}
          </div>
        ))}
        <div className="v1-legend"><Mark n={5} /> {NOTES.join(' ')}</div>
      </section>
      {selected && <Details s={selected} now={now} onClose={() => setSelected(null)} />}
    </div>
  )
}

function Details({ s, now, onClose }: { s: Skill; now: Date; onClose: () => void }) {
  const plugin = isPlugin(s.skillName)
  return (
    <aside className="v1-panel" aria-label={`Details of ${s.skillName}`}>
      <div className="v1-panel-head">
        <Mark n={6} />
        <b>{s.skillName}</b>
        <button className="v1-icon" onClick={onClose} aria-label="Close details"><Icon name="close" /></button>
      </div>
      <dl className="v1-props">
        <dt>Status</dt>
        <dd>{hasFailures(s) ? 'Needs attention' : isStale(s, now) ? 'No calls for 30+ days' : 'Alive'}</dd>
        <dt>Last call</dt>
        <dd>{fmtDate(s.lastCallAt)} · {fmtAgo(s.lastCallAt, now)}</dd>
        <dt>Calls by me</dt>
        <dd>{s.userCalls}</dd>
        <dt>Calls by model</dt>
        <dd>{s.modelCalls}</dd>
        <dt>Failed model calls</dt>
        <dd className={s.failedCalls ? 'bad' : ''}>{s.failedCalls}</dd>
        <dt>Source</dt>
        <dd>{plugin ? 'plugin' : 'my skill'}</dd>
      </dl>
      <div className="v1-actions">
        <button disabled title="Needs a backend: later task"><Icon name="wrench" size={14} /> Fix</button>
        <button disabled title={plugin ? 'The plugin owns this skill' : 'Needs a backend: later task'}><Icon name="trash" size={14} /> Delete</button>
      </div>
    </aside>
  )
}
