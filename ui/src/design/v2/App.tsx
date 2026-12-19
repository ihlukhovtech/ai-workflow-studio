// Variant 2, in the spirit of Langfuse dashboards: light, airy, number tiles, bar chart, sortable table, detail page.
import { useState } from 'react'
import { applyFilters, hasFailures, isStale, type Skill } from '../../skills/filters.ts'
import { isPlugin, sortSkills, summarize, type SortDir, type SortKey } from '../../skills/model.ts'
import { fmtAgo, fmtDate, Icon, Mark, NAV, NOTES, StateView, useSidebar, useSkills } from '../shared.tsx'
import './v2.css'

export default function App() {
  const { state, now } = useSkills()
  const [open, toggle] = useSidebar('v2')
  const [detail, setDetail] = useState<Skill | null>(null)
  return (
    <div className={`v2 ${open ? '' : 'v2-collapsed'}`}>
      <aside className="v2-side" aria-label="Main menu">
        <div className="v2-brand">
          <button className="v2-icon" onClick={toggle} aria-label={open ? 'Collapse menu' : 'Expand menu'} aria-expanded={open}>
            <Icon name="panel" />
          </button>
          {open && <b>AI Workflow Studio</b>}
        </div>
        <Mark n={2} />
        <nav className="v2-nav">
          {NAV.map((n) => (
            <a key={n.id} href="#" className={`${n.id === 'skills' ? 'active' : ''} ${n.soon ? 'soon' : ''}`} title={n.label} aria-disabled={n.soon} onClick={() => setDetail(null)}>
              <Icon name={n.icon} size={18} />
              {open && <span>{n.label}</span>}
              {open && n.soon && <em>soon</em>}
            </a>
          ))}
        </nav>
      </aside>
      <main className="v2-main">
        <StateView state={state}>
          {(skills) => (detail ? <DetailPage s={detail} now={now} onBack={() => setDetail(null)} /> : <Dashboard skills={skills} now={now} onOpen={setDetail} />)}
        </StateView>
      </main>
    </div>
  )
}

type Tile = 'none' | 'failed' | 'stale'

function Dashboard({ skills, now, onOpen }: { skills: Skill[]; now: Date; onOpen: (s: Skill) => void }) {
  const [tile, setTile] = useState<Tile>('none')
  const [key, setKey] = useState<SortKey>('calls')
  const [dir, setDir] = useState<SortDir>('desc')
  const sum = summarize(skills, now)
  const rows = sortSkills(applyFilters(skills, { stale: tile === 'stale', failed: tile === 'failed' }, now), key, dir)
  const top = sortSkills(skills, 'calls', 'desc').slice(0, 10)
  const max = Math.max(1, ...top.map((s) => s.calls))
  const sortBy = (k: SortKey) => {
    if (k === key) setDir(dir === 'asc' ? 'desc' : 'asc')
    else {
      setKey(k)
      setDir(k === 'skillName' ? 'asc' : 'desc')
    }
  }
  const th = (k: SortKey, label: string, num = false) => (
    <th scope="col" className={num ? 'num' : ''} aria-sort={key === k ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button onClick={() => sortBy(k)}>
        {label} {key === k ? (dir === 'asc' ? '↑' : '↓') : ''}
      </button>
    </th>
  )

  return (
    <>
      <header className="v2-head">
        <div>
          <h1>Skills & hooks <Mark n={1} /></h1>
          <p>How your skills are used, from the session logs.</p>
        </div>
        <span className="v2-period">All time · data up to {fmtDate(skills.map((s) => s.lastCallAt).sort().at(-1)!)}</span>
        <Mark n={3} />
      </header>
      <section className="v2-tiles" aria-label="What to look at">
        <Mark n={4} />
        <button className={`v2-tile red ${tile === 'failed' ? 'on' : ''}`} aria-pressed={tile === 'failed'} onClick={() => setTile(tile === 'failed' ? 'none' : 'failed')}>
          <span>Skills with failures</span>
          <b>{sum.failing}</b>
          <small>{sum.failedCalls} failed model calls · click to filter</small>
        </button>
        <button className={`v2-tile amber ${tile === 'stale' ? 'on' : ''}`} aria-pressed={tile === 'stale'} onClick={() => setTile(tile === 'stale' ? 'none' : 'stale')}>
          <span>No calls for 30+ days</span>
          <b>{sum.stale}</b>
          <small>candidates to delete · click to filter</small>
        </button>
        <div className="v2-tile">
          <span>Skills</span>
          <b>{sum.skills}</b>
          <small>with at least one call</small>
        </div>
        <div className="v2-tile">
          <span>Calls</span>
          <b>{sum.calls}</b>
          <small>by you and by the model</small>
        </div>
        <Mark n={8} />
      </section>
      <section className="v2-card" aria-label="Top 10 skills by calls">
        <h2>Top 10 by calls <Mark n={7} /></h2>
        <div className="v2-legend"><i className="me" /> by me <i className="model" /> by model</div>
        <div className="v2-bars">
          {top.map((s) => (
            <button key={s.skillName} className="v2-bar" onClick={() => onOpen(s)} title={`${s.skillName}: ${s.userCalls} by me, ${s.modelCalls} by model`}>
              <span className="label">{s.skillName}</span>
              <span className="track">
                <span className="me" style={{ width: `${(s.userCalls / max) * 100}%` }} />
                <span className="model" style={{ width: `${(s.modelCalls / max) * 100}%` }} />
              </span>
              <span className="n">{s.calls}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="v2-card" aria-label="All skills">
        <h2>
          All skills <span className="v2-muted">{rows.length} of {skills.length}</span> <Mark n={5} />
        </h2>
        <div className="v2-scroll">
          <table className="v2-table">
            <thead>
              <tr>
                {th('skillName', 'Skill')}
                <th scope="col" className="num">By me</th>
                <th scope="col" className="num">By model</th>
                {th('calls', 'Total', true)}
                {th('lastCallAt', 'Last call')}
                {th('failedCalls', 'Failures', true)}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.skillName} onClick={() => onOpen(s)} className={hasFailures(s) ? 'bad' : ''}>
                  <th scope="row">
                    <button onClick={() => onOpen(s)}>{s.skillName}</button>
                    {isPlugin(s.skillName) && <span className="v2-pill">plugin</span>}
                  </th>
                  <td className="num">{s.userCalls}</td>
                  <td className="num">{s.modelCalls}</td>
                  <td className="num">{s.calls}</td>
                  <td className={isStale(s, now) ? 'old' : ''}>{fmtAgo(s.lastCallAt, now)}</td>
                  <td className="num fail">{s.failedCalls || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="v2-notes">{NOTES.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>
    </>
  )
}

function DetailPage({ s, now, onBack }: { s: Skill; now: Date; onBack: () => void }) {
  const share = s.calls ? Math.round((s.userCalls / s.calls) * 100) : 0
  return (
    <>
      <header className="v2-head">
        <div>
          <button className="v2-back" onClick={onBack}><Icon name="back" size={14} /> All skills</button>
          <h1>{s.skillName} <Mark n={6} /></h1>
          <p>{isPlugin(s.skillName) ? 'Plugin skill: the plugin owns it.' : 'Your skill.'}</p>
        </div>
      </header>
      <section className="v2-tiles">
        <div className="v2-tile"><span>Calls</span><b>{s.calls}</b><small>{share}% by you</small></div>
        <div className={`v2-tile ${s.failedCalls ? 'red on' : ''}`}><span>Failed model calls</span><b>{s.failedCalls}</b><small>{s.modelCalls} model calls</small></div>
        <div className={`v2-tile ${isStale(s, now) ? 'amber on' : ''}`}><span>Last call</span><b className="small">{fmtAgo(s.lastCallAt, now)}</b><small>{fmtDate(s.lastCallAt)}</small></div>
      </section>
      <section className="v2-card">
        <h2>Who calls it</h2>
        <div className="v2-split"><span className="me" style={{ flex: s.userCalls || 0.0001 }}>me {s.userCalls}</span><span className="model" style={{ flex: s.modelCalls || 0.0001 }}>model {s.modelCalls}</span></div>
        <div className="v2-actions">
          <button disabled title="Needs a backend: later task"><Icon name="wrench" size={14} /> Fix</button>
          <button disabled title={isPlugin(s.skillName) ? 'The plugin owns this skill' : 'Needs a backend: later task'}><Icon name="trash" size={14} /> Delete</button>
        </div>
      </section>
    </>
  )
}
