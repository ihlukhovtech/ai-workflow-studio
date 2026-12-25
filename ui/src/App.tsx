import { lazy, Suspense, useEffect, useState } from 'react'
import './app.css'
import { isBroken } from './hooks/hooks.ts'
import { HooksScreen } from './hooks/HooksScreen.tsx'
import type { Skill } from './skills/filters.ts'
import { hasFailures } from './skills/filters.ts'
import { fmtAgo } from './skills/format.ts'
import { sortSkills } from './skills/model.ts'
import { keyAction } from './skills/nav.ts'
import { SkillsScreen } from './skills/SkillsScreen.tsx'
import { useSkills } from './skills/useSkills.ts'
import { ArchifyTab } from './tabs/ArchifyTab.tsx'
import { LikeC4Tab } from './tabs/LikeC4Tab.tsx'
import { MermaidTab } from './tabs/MermaidTab.tsx'
import { Icon, type IconName } from './ui/Icon.tsx'
import { useStoredFlag } from './ui/useStoredFlag.ts'
import { doWorkflow, edgeText, stepStats } from './workflow/model.ts'

const tabs = ['Mermaid', 'LikeC4', 'Archify'] as const
type Tab = (typeof tabs)[number]

/** Loaded when opened: the map library is large. */
const WorkflowScreen = lazy(() => import('./flow/WorkflowScreen.tsx').then((m) => ({ default: m.WorkflowScreen })))

type ScreenId = 'workflow' | 'skills' | 'hooks' | 'spike'
type NavItem = { id: string; label: string; icon: IconName; screen?: ScreenId }
/** Items without a screen are planned and shown greyed out with "soon". */
const NAV: NavItem[] = [
  { id: 'workflow', label: 'Workflow', icon: 'flow', screen: 'workflow' },
  { id: 'skills', label: 'Skills', icon: 'skills', screen: 'skills' },
  { id: 'hooks', label: 'Hooks', icon: 'hooks', screen: 'hooks' },
  { id: 'spike', label: 'Workflow spike', icon: 'flow', screen: 'spike' },
  { id: 'runs', label: 'Runs and tests', icon: 'runs' },
  { id: 'sessions', label: 'Sessions', icon: 'sessions' },
  { id: 'limit', label: 'Pro limit', icon: 'gauge' },
]

/** Studio shell: the left menu (⌘B folds it to icons) and the open screen. */
export default function App() {
  const [screen, setScreen] = useState<ScreenId>('skills')
  const [menuOpen, toggleMenu] = useStoredFlag('aiw.menu.open', true)
  const { state, hooks, now } = useSkills()
  const [selected, setSelected] = useState<Skill | null>(null)
  const skills = state?.kind === 'list' ? state.skills : []
  const failingHooks = hooks?.kind === 'list' ? hooks.hooks.filter((h) => isBroken(h, now)).length : 0
  const recent = sortSkills(skills, 'lastCallAt', 'desc').slice(0, 6)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (keyAction(e) !== 'menu') return
      e.preventDefault()
      toggleMenu()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleMenu])

  const openSkill = (s: Skill) => {
    setScreen('skills')
    setSelected(s)
  }

  return (
    <div className={`st ${menuOpen ? '' : 'st-collapsed'}`}>
      <aside className="st-side" aria-label="Main menu">
        <div className="st-brand">
          <button className="st-icon" onClick={toggleMenu} aria-label={menuOpen ? 'Collapse menu (⌘B)' : 'Expand menu (⌘B)'} title="⌘B" aria-expanded={menuOpen}>
            <Icon name="panel" />
          </button>
          {menuOpen && <b>Studio</b>}
        </div>
        <nav className="st-nav" aria-label="Screens">
          {NAV.map((n) => (
            <button
              key={n.id}
              className={`${n.screen === screen ? 'active' : ''} ${n.screen ? '' : 'soon'}`}
              title={n.screen ? n.label : `${n.label} (soon)`}
              aria-current={n.screen === screen ? 'page' : undefined}
              disabled={!n.screen}
              onClick={() => n.screen && setScreen(n.screen)}
            >
              <Icon name={n.icon} size={18} />
              {menuOpen && <span>{n.label}</span>}
              {menuOpen && !n.screen && <em>soon</em>}
              {n.id === 'hooks' && failingHooks > 0 && <span className="st-led red" role="img" aria-label={`${failingHooks} failing`} title={`${failingHooks} failing`} />}
            </button>
          ))}
        </nav>
        {menuOpen && recent.length > 0 && (
          <div className="st-recent">
            <div className="st-cap">Recently called</div>
            {recent.map((s) => (
              <button key={s.skillName} onClick={() => openSkill(s)}>
                <span className={`st-led ${hasFailures(s) ? 'red' : 'green'}`} />
                <span className="st-mono" title={s.skillName}>{s.skillName}</span>
                <small>{fmtAgo(s.lastCallAt, now)}</small>
              </button>
            ))}
          </div>
        )}
      </aside>
      {screen === 'workflow' && <Suspense fallback={<p className="muted" role="status">Loading the workflow…</p>}><WorkflowScreen /></Suspense>}
      {screen === 'skills' && <SkillsScreen state={state} now={now} selected={selected} onSelect={setSelected} menuOpen={menuOpen} onToggleMenu={toggleMenu} />}
      {screen === 'hooks' && <HooksScreen state={hooks} now={now} menuOpen={menuOpen} onToggleMenu={toggleMenu} />}
      {screen === 'spike' && <WorkflowSpike />}
    </div>
  )
}

/** Spike AIW-31: the same /do workflow drawn by three renderers. */
function WorkflowSpike() {
  const [tab, setTab] = useState<Tab>('Mermaid')
  const [selected, setSelected] = useState<string | null>(null)
  const step = doWorkflow.steps.find((s) => s.id === selected)
  const out = doWorkflow.edges.filter((e) => e.from === selected)

  return (
    <main style={{ padding: 16, maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box', overflowY: 'auto' }}>
      <h1 style={{ fontSize: 20, margin: '0 0 4px' }}>{doWorkflow.title}</h1>
      <p style={{ margin: '0 0 12px', color: '#9aa3b5' }}>
        Spike AIW-31 · {doWorkflow.period} · source {doWorkflow.source}
      </p>
      <nav role="tablist" style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={t === tab}
            onClick={() => setTab(t)}
            style={{ padding: '6px 14px', fontWeight: t === tab ? 700 : 400 }}
          >
            {t}
          </button>
        ))}
      </nav>
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 260px', gap: 16 }}>
        <div style={{ height: 720, border: '1px solid #e5e7eb', background: '#fff', overflow: 'auto' }}>
          {tab === 'Mermaid' && <MermaidTab onSelect={setSelected} />}
          {tab === 'LikeC4' && <LikeC4Tab onSelect={setSelected} />}
          {tab === 'Archify' && <ArchifyTab onSelect={setSelected} />}
        </div>
        <aside data-testid="details" style={{ fontSize: 14 }}>
          <h2 style={{ fontSize: 16 }}>Clicked node</h2>
          {step ? (
            <>
              <p>
                <b>{step.label}</b>
                <br />
                {stepStats(step)}
              </p>
              <ul>{out.map((e) => <li key={e.to}>→ {e.to}: {edgeText(e)}</li>)}</ul>
            </>
          ) : (
            <p>Click a node in the diagram.</p>
          )}
        </aside>
      </section>
    </main>
  )
}
