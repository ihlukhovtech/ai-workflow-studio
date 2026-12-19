import { useState } from 'react'
import { SkillsScreen } from './skills/SkillsScreen.tsx'
import { ArchifyTab } from './tabs/ArchifyTab.tsx'
import { LikeC4Tab } from './tabs/LikeC4Tab.tsx'
import { MermaidTab } from './tabs/MermaidTab.tsx'
import { doWorkflow, edgeText, stepStats } from './workflow/model.ts'

const tabs = ['Mermaid', 'LikeC4', 'Archify'] as const
type Tab = (typeof tabs)[number]

const screens = ['Skills & hooks', 'Workflow spike'] as const
type Screen = (typeof screens)[number]

/** Top menu: the skills screen first, the renderer spike after it. */
export default function App() {
  const [screen, setScreen] = useState<Screen>('Skills & hooks')

  return (
    <>
      <nav aria-label="Screens" style={{ display: 'flex', gap: 8, padding: '8px 16px', borderBottom: '1px solid #e5e7eb', background: '#fff' }}>
        {screens.map((s) => (
          <button
            key={s}
            aria-current={s === screen ? 'page' : undefined}
            onClick={() => setScreen(s)}
            style={{ padding: '6px 14px', fontWeight: s === screen ? 700 : 400 }}
          >
            {s}
          </button>
        ))}
      </nav>
      {screen === 'Skills & hooks' ? (
        <main style={{ padding: 16, maxWidth: 1200, margin: '0 auto' }}>
          <h1 style={{ fontSize: 20, margin: '0 0 12px' }}>Skills & hooks</h1>
          <SkillsScreen />
        </main>
      ) : (
        <WorkflowSpike />
      )}
    </>
  )
}

/** Spike AIW-31: the same /do workflow drawn by three renderers. */
function WorkflowSpike() {
  const [tab, setTab] = useState<Tab>('Mermaid')
  const [selected, setSelected] = useState<string | null>(null)
  const step = doWorkflow.steps.find((s) => s.id === selected)
  const out = doWorkflow.edges.filter((e) => e.from === selected)

  return (
    <main style={{ padding: 16, maxWidth: 1200, margin: '0 auto' }}>
      <h1 style={{ fontSize: 20, margin: '0 0 4px' }}>{doWorkflow.title}</h1>
      <p style={{ margin: '0 0 12px', color: '#6b7280' }}>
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
