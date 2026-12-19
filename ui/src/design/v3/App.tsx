// Variant 3, in the spirit of Devin: dark, medium density, "recent" feed in the menu, problem cards, table with call bars, side panel.
import { useState } from 'react'
import { applyFilters, hasFailures, isStale, type Skill } from '../../skills/filters.ts'
import { daysAgo, isPlugin, sortSkills, topActions } from '../../skills/model.ts'
import { fmtAgo, fmtDate, Icon, Mark, NAV, NOTES, StateView, useSidebar, useSkills } from '../shared.tsx'
import './v3.css'

export default function App() {
  const { state, now } = useSkills()
  const [open, toggle] = useSidebar('v3')
  const [selected, setSelected] = useState<Skill | null>(null)
  const skills = state?.kind === 'list' ? state.skills : []
  const recent = sortSkills(skills, 'lastCallAt', 'desc').slice(0, 6)
  const newest = recent[0]?.lastCallAt

  return (
    <div className={`v3 ${open ? '' : 'v3-collapsed'}`}>
      <aside className="v3-side" aria-label="Main menu">
        <div className="v3-brand">
          <button className="v3-icon" onClick={toggle} aria-label={open ? 'Collapse menu' : 'Expand menu'} aria-expanded={open}>
            <Icon name="panel" />
          </button>
          {open && <b>Studio</b>}
          <Mark n={2} />
        </div>
        <nav className="v3-nav" aria-label="Screens">
          {NAV.map((n) => (
            <a key={n.id} href="#" className={`${n.id === 'skills' ? 'active' : ''} ${n.soon ? 'soon' : ''}`} title={n.label} aria-disabled={n.soon}>
              <Icon name={n.icon} />
              {open && <span>{n.label}</span>}
              {open && n.soon && <em>soon</em>}
            </a>
          ))}
        </nav>
        {open && (
          <div className="v3-recent">
            <div className="v3-cap">Recently called</div>
            {recent.map((s) => (
              <button key={s.skillName} onClick={() => setSelected(s)}>
                <span className={`v3-led ${hasFailures(s) ? 'red' : 'green'}`} />
                <span className="v3-mono">{s.skillName}</span>
                <small>{fmtAgo(s.lastCallAt, now)}</small>
              </button>
            ))}
          </div>
        )}
      </aside>
      <div className="v3-body">
        <header className="v3-top">
          <h1>Skills & hooks</h1>
          <span className="v3-status" title="Newest call in the database">
            <span className="v3-led green pulse" /> Logs loaded · newest call {newest ? fmtDate(newest) : '–'}
          </span>
          <Mark n={3} />
          <Mark n={1} />
        </header>
        <div className="v3-main">
          <div className="v3-content">
            <StateView state={state}>{(list) => <Screen skills={list} now={now} onOpen={setSelected} selected={selected} />}</StateView>
          </div>
          {selected && <Panel s={selected} now={now} onClose={() => setSelected(null)} />}
        </div>
      </div>
    </div>
  )
}

type Chip = 'all' | 'failed' | 'stale'

function Screen({ skills, now, onOpen, selected }: { skills: Skill[]; now: Date; onOpen: (s: Skill) => void; selected: Skill | null }) {
  const [chip, setChip] = useState<Chip>('all')
  const actions = topActions(skills, now, 6)
  const rows = sortSkills(applyFilters(skills, { stale: chip === 'stale', failed: chip === 'failed' }, now), 'calls', 'desc')
  const max = Math.max(1, ...skills.map((s) => s.calls))

  return (
    <>
      <section aria-label="What needs you">
        <h2 className="v3-h2">Needs you <span>{actions.length}</span> <Mark n={4} /></h2>
        <div className="v3-cards">
          {actions.map(({ skill: s, reason }) => (
            <article key={s.skillName} className={`v3-card ${reason}`}>
              <div className="v3-card-head">
                <Icon name={reason === 'failed' ? 'alert' : 'clock'} />
                <span className="v3-mono">{s.skillName}</span>
              </div>
              <p>
                {reason === 'failed'
                  ? `${s.failedCalls} of ${s.modelCalls} model calls failed. Last call ${fmtAgo(s.lastCallAt, now)}.`
                  : `No calls for ${daysAgo(s.lastCallAt, now)} days. Called ${s.calls} times in total.`}
              </p>
              <div className="v3-card-actions">
                <button onClick={() => onOpen(s)}>Open</button>
                <button disabled title="Needs a backend: later task">{reason === 'failed' ? 'Ask agent to fix' : 'Delete'}</button>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section aria-label="All skills" className="v3-tablebox">
        <div className="v3-tablehead">
          <h2 className="v3-h2">All skills <span>{rows.length}</span> <Mark n={5} /></h2>
          <div className="v3-chips" role="group" aria-label="Filters">
            {(['all', 'failed', 'stale'] as Chip[]).map((c) => (
              <button key={c} className={chip === c ? 'on' : ''} aria-pressed={chip === c} onClick={() => setChip(c)}>
                {c === 'all' ? 'All' : c === 'failed' ? 'With failures' : 'No calls 30+ days'}
              </button>
            ))}
            <Mark n={8} />
          </div>
        </div>
        <div className="v3-scroll">
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" style={{ width: '32%' }}>Skill</th>
                <th scope="col" style={{ width: '34%' }}>Calls: me / model <Mark n={7} /></th>
                <th scope="col" style={{ width: '18%' }}>Last call</th>
                <th scope="col" className="num" style={{ width: '16%' }}>Failures</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.skillName} className={selected?.skillName === s.skillName ? 'sel' : ''} onClick={() => onOpen(s)}>
                  <th scope="row">
                    <button className="v3-mono" onClick={() => onOpen(s)}>{s.skillName}</button>
                    {isPlugin(s.skillName) && <span className="v3-pill">plugin</span>}
                  </th>
                  <td>
                    <div className="v3-bar" title={`${s.userCalls} by me, ${s.modelCalls} by model`}>
                      <span className="me" style={{ width: `${(s.userCalls / max) * 100}%` }} />
                      <span className="model" style={{ width: `${(s.modelCalls / max) * 100}%` }} />
                      <small>{s.calls}</small>
                    </div>
                  </td>
                  <td className={isStale(s, now) ? 'old' : ''}>{fmtAgo(s.lastCallAt, now)}</td>
                  <td className={`num ${s.failedCalls ? 'bad' : ''}`}>{s.failedCalls || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="v3-notes">{NOTES.join(' ')}</p>
      </section>
    </>
  )
}

function Panel({ s, now, onClose }: { s: Skill; now: Date; onClose: () => void }) {
  return (
    <aside className="v3-panel" aria-label={`Details of ${s.skillName}`}>
      <div className="v3-panel-head">
        <Mark n={6} />
        <span className="v3-mono">{s.skillName}</span>
        <button className="v3-icon" onClick={onClose} aria-label="Close details"><Icon name="close" /></button>
      </div>
      <ol className="v3-timeline">
        <li><b>Last call</b><span>{fmtDate(s.lastCallAt)} · {fmtAgo(s.lastCallAt, now)}</span></li>
        <li><b>Calls</b><span>{s.userCalls} by me, {s.modelCalls} by the model</span></li>
        <li className={s.failedCalls ? 'bad' : ''}><b>Failed model calls</b><span>{s.failedCalls}</span></li>
        <li><b>Source</b><span>{isPlugin(s.skillName) ? 'plugin: cannot be deleted here' : 'my skill'}</span></li>
      </ol>
      <div className="v3-ask">
        <label htmlFor="ask">Ask the agent about this skill</label>
        <textarea id="ask" rows={3} disabled placeholder="Later: send a task to an agent from here" />
      </div>
    </aside>
  )
}
