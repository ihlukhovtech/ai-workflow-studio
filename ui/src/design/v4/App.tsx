// Variant 4, Linear in light: dense, board or list view, counters over columns, side panel.
import { useState } from 'react'
import { hasFailures, isStale, type Skill } from '../../skills/filters.ts'
import { groupByStatus, isPlugin, sortSkills, type GroupKey } from '../../skills/model.ts'
import { fmtAgo, fmtDate, Icon, Mark, NAV, NOTES, StateView, useSidebar, useSkills } from '../shared.tsx'
import './v4.css'

const COL: Record<GroupKey, { title: string; hint: string }> = {
  attention: { title: 'Needs attention', hint: 'failed model calls' },
  stale: { title: 'No calls 30+ days', hint: 'delete or revive' },
  healthy: { title: 'Alive', hint: 'called in the last 30 days' },
}

export default function App() {
  const { state, now } = useSkills()
  const [open, toggle] = useSidebar('v4')
  const [view, setView] = useState<'board' | 'list'>('board')
  const [selected, setSelected] = useState<Skill | null>(null)
  return (
    <div className={`v4 ${open ? '' : 'v4-collapsed'}`}>
      <aside className="v4-side" aria-label="Main menu">
        <div className="v4-brand"><span className="v4-logo">A</span>{open && 'AI Workflow Studio'}</div>
        {['Workflows', 'Data'].map((g) => (
          <nav key={g} aria-label={g} className="v4-group">
            {open && <div className="v4-cap">{g}</div>}
            {NAV.filter((n) => n.group === g).map((n) => (
              <a key={n.id} href="#" className={`${n.id === 'skills' ? 'active' : ''} ${n.soon ? 'soon' : ''}`} title={n.label} aria-disabled={n.soon}>
                <Icon name={n.icon} size={15} />
                {open && <span>{n.label}</span>}
                {open && n.soon && <em>soon</em>}
              </a>
            ))}
          </nav>
        ))}
        <Mark n={2} />
      </aside>
      <div className="v4-body">
        <header className="v4-top">
          <button className="v4-icon" onClick={toggle} aria-label={open ? 'Collapse menu' : 'Expand menu'} aria-expanded={open}><Icon name="panel" /></button>
          <span className="v4-crumb">Workflows / <b>Skills & hooks</b></span><Mark n={1} />
          <span className="v4-spacer" />
          <div className="v4-seg" role="group" aria-label="View">
            <button className={view === 'board' ? 'on' : ''} aria-pressed={view === 'board'} onClick={() => setView('board')}><Icon name="board" size={14} /> Board</button>
            <button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="list" size={14} /> List</button>
          </div>
          <Mark n={3} />
          <Mark n={8} />
        </header>
        <div className="v4-main">
          <div className="v4-content">
            <StateView state={state}>
              {(skills) => {
                const groups = groupByStatus(sortSkills(skills, 'calls', 'desc'), now)
                return view === 'board' ? (
                  <div className="v4-board">
                    {groups.map((g) => (
                      <section key={g.key} className={`v4-col c-${g.key}`} aria-label={COL[g.key].title}>
                        <header>
                          <span className="v4-dot" />
                          <b>{COL[g.key].title}</b>
                          <span className="v4-count">{g.skills.length}</span>
                          {g.key === 'attention' && <Mark n={4} />}
                        </header>
                        <small>{COL[g.key].hint}</small>
                        <div className="v4-cards">
                          {g.skills.map((s) => (
                            <button key={s.skillName} className={`v4-card ${selected?.skillName === s.skillName ? 'sel' : ''}`} onClick={() => setSelected(s)}>
                              <span className="v4-name">{s.skillName}</span>
                              <span className="v4-meta">
                                <span title="by me / by model">{s.userCalls} / {s.modelCalls}</span>
                                <span className={isStale(s, now) ? 'old' : ''}>{fmtAgo(s.lastCallAt, now)}</span>
                                {s.failedCalls > 0 && <span className="bad"><Icon name="alert" size={12} /> {s.failedCalls}</span>}
                                {isPlugin(s.skillName) && <span className="v4-tag">plugin</span>}
                              </span>
                            </button>
                          ))}
                        </div>
                      </section>
                    ))}
                    <Mark n={5} />
                  </div>
                ) : (
                  <div className="v4-list">
                    {groups.map((g) => (
                      <section key={g.key} className={`c-${g.key}`}>
                        <h2><span className="v4-dot" /> {COL[g.key].title} <span className="v4-count">{g.skills.length}</span></h2>
                        {g.skills.map((s) => (
                          <button key={s.skillName} className={`v4-row ${selected?.skillName === s.skillName ? 'sel' : ''}`} onClick={() => setSelected(s)}>
                            <span className="v4-name">{s.skillName}</span>
                            <span className="v4-spacer" />
                            {s.failedCalls > 0 && <span className="bad">{s.failedCalls} failed</span>}
                            <span className="v4-muted">{s.userCalls} / {s.modelCalls}</span>
                            <span className={`v4-muted w ${isStale(s, now) ? 'old' : ''}`}>{fmtAgo(s.lastCallAt, now)}</span>
                          </button>
                        ))}
                      </section>
                    ))}
                  </div>
                )
              }}
            </StateView>
            <p className="v4-notes">{NOTES.join(' ')}</p>
          </div>
          {selected && (
            <aside className="v4-panel" aria-label={`Details of ${selected.skillName}`}>
              <div className="v4-phead"><Mark n={6} /><b>{selected.skillName}</b><button className="v4-icon" onClick={() => setSelected(null)} aria-label="Close details"><Icon name="close" /></button></div>
              <dl>
                <dt>Status</dt><dd>{hasFailures(selected) ? 'Needs attention' : isStale(selected, now) ? 'No calls 30+ days' : 'Alive'}</dd>
                <dt>Last call</dt><dd>{fmtDate(selected.lastCallAt)}</dd>
                <dt>By me</dt><dd>{selected.userCalls}</dd>
                <dt>By model</dt><dd>{selected.modelCalls}</dd>
                <dt>Failed model calls</dt><dd className={selected.failedCalls ? 'bad' : ''}>{selected.failedCalls}</dd>
              </dl>
              <div className="v4-actions">
                <button disabled title="Needs a backend: later task"><Icon name="wrench" size={14} /> Fix</button>
                <button disabled title={isPlugin(selected.skillName) ? 'The plugin owns this skill' : 'Needs a backend: later task'}><Icon name="trash" size={14} /> Delete</button>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}
