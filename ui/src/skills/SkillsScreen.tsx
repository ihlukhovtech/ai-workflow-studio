import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { Icon } from '../ui/Icon.tsx'
import { applyFilters, isStale, type Skill } from './filters.ts'
import { clampPanelWidth, fmtAgo, fmtDate } from './format.ts'
import { daysAgo, groupByStatus, isPlugin, sortSkills, topActions, type Group, type GroupKey } from './model.ts'
import { buildItems, jumpGroup, keyAction, move, type NavItem } from './nav.ts'
import { Palette, type Command } from './Palette.tsx'
import type { ScreenState } from './screen.ts'

type Chip = 'all' | 'failed' | 'stale'
type View = 'board' | 'list'
type Folded = Partial<Record<GroupKey, boolean>>

const GROUP: Record<GroupKey, { title: string; hint: string }> = {
  attention: { title: 'Needs attention', hint: 'failed model calls' },
  stale: { title: 'No calls for 30+ days', hint: 'delete or revive' },
  healthy: { title: 'Alive', hint: 'called in the last 30 days' },
}
const CHIP_LABEL: Record<Chip, string> = { all: 'All', failed: 'With failures', stale: 'No calls 30+ days' }
const NOTES = [
  'A skill with 0 calls is not listed until some task calls it.',
  'Plugin skills (name with ":") cannot be deleted here: the plugin owns them.',
  '"Failures" counts calls by the model that ended in an error, not your refusals.',
]
const VIEW_KEY = 'aiw.skills.view'
const PANEL_KEY = 'aiw.skills.panelWidth'

type Props = {
  state: ScreenState | null
  now: Date
  selected: Skill | null
  onSelect: (s: Skill | null) => void
  menuOpen: boolean
  onToggleMenu: () => void
}

/** Skills & hooks: what needs you, then all skills by group (List) or in columns (Board), details on the right. */
export function SkillsScreen({ state, now, selected, onSelect, menuOpen, onToggleMenu }: Props) {
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'board' ? 'board' : 'list'))
  const [chip, setChip] = useState<Chip>('all')
  const [folded, setFolded] = useState<Folded>({})
  const [cursor, setCursor] = useState(1)
  const [palette, setPalette] = useState(false)

  const skills = state?.kind === 'list' ? state.skills : []
  const rows = sortSkills(applyFilters(skills, { stale: chip === 'stale', failed: chip === 'failed' }, now), 'calls', 'desc')
  const groups = groupByStatus(rows, now)
  const items = buildItems(groups, folded)
  const at = Math.min(cursor, items.length - 1)
  const newest = sortSkills(skills, 'lastCallAt', 'desc')[0]

  const changeView = (v: View) => {
    localStorage.setItem(VIEW_KEY, v)
    setView(v)
  }
  const toggleGroup = (key: GroupKey) => setFolded((f) => ({ ...f, [key]: !f[key] }))

  // Keys work anywhere on the screen, except while typing in a field or in the palette. ⌘B is handled by the shell.
  const live = useRef({ items, at, view, palette, onSelect })
  useEffect(() => {
    live.current = { items, at, view, palette, onSelect }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = live.current
      const action = keyAction(e)
      if (action === 'palette') return stop(e, () => setPalette((p) => !p))
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea')
      if (!action || action === 'menu' || k.palette || typing) return
      if (action === 'close') return stop(e, () => k.onSelect(null))
      if (k.view !== 'list') return
      if (action === 'nextGroup' || action === 'prevGroup') return stop(e, () => setCursor(jumpGroup(k.items, k.at, action === 'nextGroup' ? 1 : -1)))
      if (action === 'down' || action === 'up') return stop(e, () => setCursor(move(k.items, k.at, action === 'down' ? 1 : -1)))
      const item = k.items[k.at]
      if (item) stop(e, () => (item.kind === 'group' ? toggleGroup(item.key) : k.onSelect(item.skill)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const commands: Command[] = [
    ...(Object.keys(CHIP_LABEL) as Chip[]).map((c) => ({ id: c, label: `Show: ${CHIP_LABEL[c]}`, run: () => setChip(c) })),
    { id: 'board', label: 'Switch to Board', run: () => changeView('board') },
    { id: 'list', label: 'Switch to List', run: () => changeView('list') },
    { id: 'menu', label: menuOpen ? 'Collapse menu' : 'Expand menu', keys: '⌘B', run: onToggleMenu },
    { id: 'fold', label: 'Fold all groups', run: () => setFolded({ attention: true, stale: true, healthy: true }) },
    { id: 'unfold', label: 'Unfold all groups', run: () => setFolded({}) },
    ...skills.map((s) => ({ id: `open-${s.skillName}`, label: `Open ${s.skillName}`, run: () => onSelect(s) })),
  ]

  return (
    <div className="st-body">
      <header className="st-top">
        <h1>Skills & hooks</h1>
        {newest && (
          <span className="st-status" title="Newest call in the database">
            <span className="st-led green pulse" /> Logs loaded · newest call {fmtDate(newest.lastCallAt)}
          </span>
        )}
        <span className="st-spacer" />
        <button className="st-cmd" onClick={() => setPalette(true)}>
          <Icon name="search" size={14} /> Commands <kbd>⌘K</kbd>
        </button>
      </header>
      <div className="st-main">
        <div className="st-content">
          <StateView state={state}>
            <NeedsYou skills={skills} now={now} onOpen={onSelect} />
            <section aria-label="All skills">
              <div className="st-allhead">
                <h2 className="st-h2">All skills <span>{rows.length}</span></h2>
                <div className="st-chips" role="group" aria-label="Filters">
                  {(Object.keys(CHIP_LABEL) as Chip[]).map((c) => (
                    <button key={c} className={`${chip === c ? 'on' : ''} chip-${c}`} aria-pressed={chip === c} onClick={() => setChip(c)}>
                      {CHIP_LABEL[c]}
                    </button>
                  ))}
                </div>
                <span className="st-spacer" />
                <div className="st-seg" role="group" aria-label="View">
                  <button className={view === 'board' ? 'on' : ''} aria-pressed={view === 'board'} onClick={() => changeView('board')}><Icon name="board" size={14} /> Board</button>
                  <button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => changeView('list')}><Icon name="list" size={14} /> List</button>
                </div>
              </div>
              {view === 'list' ? (
                <>
                  <p className="st-keys">j / k or ↓ / ↑ move · Enter opens a skill or folds a group · ⌘↓ / ⌘↑ jump between groups · Esc closes</p>
                  <List items={items} cursor={at} folded={folded} selected={selected} now={now} max={Math.max(1, ...skills.map((s) => s.calls))} onCursor={setCursor} onToggle={toggleGroup} onOpen={onSelect} />
                </>
              ) : (
                <Board groups={groups} now={now} selected={selected} onOpen={onSelect} />
              )}
              <p className="st-notes">{NOTES.join(' ')}</p>
            </section>
          </StateView>
        </div>
        {selected && <Panel s={selected} now={now} onClose={() => onSelect(null)} />}
      </div>
      {palette && <Palette commands={commands} onClose={() => setPalette(false)} />}
    </div>
  )
}

function stop(e: KeyboardEvent, run: () => void) {
  e.preventDefault()
  run()
}

function StateView({ state, children }: { state: ScreenState | null; children: ReactNode }) {
  if (state === null)
    return (
      <div className="st-skeleton" aria-busy="true" aria-label="Loading">
        {Array.from({ length: 6 }, (_, i) => <div key={i} />)}
      </div>
    )
  if (state.kind === 'error')
    return <div className="st-msg" role="alert"><b>The server does not answer.</b> Start it: <code>./mvnw spring-boot:run</code></div>
  if (state.kind === 'empty')
    return <div className="st-msg" role="status"><b>The database is empty.</b> Load the logs: <code>./mvnw spring-boot:run -Dspring-boot.run.profiles=load</code></div>
  return <>{children}</>
}

function NeedsYou({ skills, now, onOpen }: { skills: Skill[]; now: Date; onOpen: (s: Skill) => void }) {
  const actions = topActions(skills, now, 6)
  if (actions.length === 0) return null
  return (
    <section aria-label="What needs you">
      <h2 className="st-h2">Needs you <span>{actions.length}</span></h2>
      <div className="st-cards">
        {actions.map(({ skill: s, reason }) => (
          <article key={s.skillName} className={`st-card ${reason}`}>
            <div className="st-card-head">
              <Icon name={reason === 'failed' ? 'alert' : 'clock'} />
              <span className="st-mono">{s.skillName}</span>
              {isPlugin(s.skillName) && <span className="st-pill">plugin</span>}
            </div>
            <p>
              {reason === 'failed'
                ? `${s.failedCalls} of ${s.modelCalls} model calls failed. Last call ${fmtAgo(s.lastCallAt, now)}.`
                : `No calls for ${daysAgo(s.lastCallAt, now)} days. Called ${s.calls} times in total.`}
            </p>
            <div className="st-card-actions">
              <button onClick={() => onOpen(s)}>Open</button>
              <button disabled title="Needs a backend: later task">{reason === 'failed' ? 'Ask agent to fix' : 'Delete'}</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

type ListProps = {
  items: NavItem[]
  cursor: number
  folded: Folded
  selected: Skill | null
  now: Date
  max: number
  onCursor: (i: number) => void
  onToggle: (key: GroupKey) => void
  onOpen: (s: Skill) => void
}

/** Group headers as in Linear, skill lines with the columns of a table. */
function List(p: ListProps) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector('[data-cursor="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [p.cursor])
  return (
    <div ref={box} className="st-list" aria-label="Skills by group">
      <div className="st-colhead" aria-hidden="true">
        <span>Skill</span><span>Calls: me / model</span><span>Last call</span><span className="num">Failures</span>
      </div>
      {p.items.map((item, i) => {
        const at = i === p.cursor
        if (item.kind === 'group')
          return (
            <button
              key={`g-${item.key}`}
              data-cursor={at}
              className={`st-ghead g-${item.key} ${at ? 'cursor' : ''}`}
              aria-expanded={!p.folded[item.key]}
              onClick={() => {
                p.onCursor(i)
                p.onToggle(item.key)
              }}
            >
              <span className={`st-caret ${p.folded[item.key] ? '' : 'down'}`}><Icon name="chevron" size={12} /></span>
              <span className="st-dot" />
              {GROUP[item.key].title} <span className="st-count">{item.size}</span>
              <small>{GROUP[item.key].hint}</small>
            </button>
          )
        const s = item.skill
        return (
          <button
            key={s.skillName}
            data-cursor={at}
            className={`st-row g-${item.key} ${at ? 'cursor' : ''} ${p.selected?.skillName === s.skillName ? 'sel' : ''}`}
            onClick={() => {
              p.onCursor(i)
              p.onOpen(s)
            }}
          >
            <span className="st-name"><span className="st-dot" /><span className="st-mono">{s.skillName}</span>{isPlugin(s.skillName) && <span className="st-pill">plugin</span>}</span>
            <CallBar s={s} max={p.max} />
            <span className={isStale(s, p.now) ? 'old' : 'muted'}>{fmtAgo(s.lastCallAt, p.now)}</span>
            <span className={`num ${s.failedCalls ? 'bad' : 'muted'}`}>{s.failedCalls || '–'}</span>
          </button>
        )
      })}
    </div>
  )
}

function CallBar({ s, max }: { s: Skill; max: number }) {
  return (
    <span className="st-bar" title={`${s.userCalls} by me, ${s.modelCalls} by model`}>
      <span className="me" style={{ width: `${(s.userCalls / max) * 100}%` }} />
      <span className="model" style={{ width: `${(s.modelCalls / max) * 100}%` }} />
      <small>{s.calls}</small>
    </span>
  )
}

function Board({ groups, now, selected, onOpen }: { groups: Group[]; now: Date; selected: Skill | null; onOpen: (s: Skill) => void }) {
  return (
    <div className="st-board">
      {groups.map((g) => (
        <section key={g.key} className={`st-col g-${g.key}`} aria-label={GROUP[g.key].title}>
          <header><span className="st-dot" /><b>{GROUP[g.key].title}</b><span className="st-count">{g.skills.length}</span></header>
          <small>{GROUP[g.key].hint}</small>
          <div className="st-colcards">
            {g.skills.map((s) => (
              <button key={s.skillName} className={`st-bcard ${selected?.skillName === s.skillName ? 'sel' : ''}`} onClick={() => onOpen(s)}>
                <span className="st-mono">{s.skillName}</span>
                <span className="st-meta">
                  <span title="by me / by model">{s.userCalls} / {s.modelCalls}</span>
                  <span className={isStale(s, now) ? 'old' : ''}>{fmtAgo(s.lastCallAt, now)}</span>
                  {s.failedCalls > 0 && <span className="bad"><Icon name="alert" size={12} /> {s.failedCalls}</span>}
                  {isPlugin(s.skillName) && <span className="st-pill">plugin</span>}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** Details on the right; drag the left edge to resize, the width is remembered in the browser. */
function Panel({ s, now, onClose }: { s: Skill; now: Date; onClose: () => void }) {
  const [width, setWidth] = useState(() => clampPanelWidth(Number(localStorage.getItem(PANEL_KEY))))
  const startDrag = (e: RPointerEvent<HTMLDivElement>) => {
    const x0 = e.clientX
    const w0 = width
    const widthAt = (ev: PointerEvent) => clampPanelWidth(w0 + x0 - ev.clientX)
    const onMove = (ev: PointerEvent) => setWidth(widthAt(ev))
    const onUp = (ev: PointerEvent) => {
      localStorage.setItem(PANEL_KEY, String(widthAt(ev)))
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }
  return (
    <aside className="st-panel" style={{ width }} aria-label={`Details of ${s.skillName}`}>
      <div className="st-grip" onPointerDown={startDrag} role="separator" aria-orientation="vertical" aria-label="Drag to resize the panel" title="Drag to resize" />
      <div className="st-panel-head">
        <span className="st-mono">{s.skillName}</span>
        <button className="st-icon" onClick={onClose} aria-label="Close details (Esc)"><Icon name="close" /></button>
      </div>
      <ol className="st-timeline">
        <li><b>Last call</b><span>{fmtDate(s.lastCallAt)} · {fmtAgo(s.lastCallAt, now)}</span></li>
        <li><b>Calls</b><span>{s.userCalls} by me, {s.modelCalls} by the model</span></li>
        <li className={s.failedCalls ? 'bad' : ''}><b>Failed model calls</b><span>{s.failedCalls}</span></li>
        <li><b>Source</b><span>{isPlugin(s.skillName) ? 'plugin: cannot be deleted here' : 'my skill'}</span></li>
      </ol>
      <div className="st-ask">
        <label htmlFor="ask">Ask the agent about this skill</label>
        <textarea id="ask" rows={3} disabled placeholder="Later: send a task to an agent from here" />
      </div>
    </aside>
  )
}
