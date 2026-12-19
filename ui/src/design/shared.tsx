// Design exploration for the skills screen (5 variants). Removed once the final screen is built.
import { useEffect, useState, type ReactNode } from 'react'
import type { Skill } from '../skills/filters.ts'
import { daysAgo } from '../skills/model.ts'
import { loadSkills, type ScreenState } from '../skills/screen.ts'
import './shared.css'

/** Loads /api/skills once; `now` is fixed when the screen opens so the 30-day border does not move. */
export function useSkills() {
  const [state, setState] = useState<ScreenState | null>(null)
  const [now] = useState(() => new Date())
  useEffect(() => {
    loadSkills().then(setState)
  }, [])
  return { state, now }
}

/** Sidebar open or collapsed, remembered in the browser per variant. */
export function useSidebar(id: string): [boolean, () => void] {
  const key = `aiw.sidebar.${id}`
  const [open, setOpen] = useState(() => localStorage.getItem(key) !== 'closed')
  const toggle = () =>
    setOpen((o) => {
      localStorage.setItem(key, o ? 'closed' : 'open')
      return !o
    })
  return [open, toggle]
}

/** Row number of the choice table, so Ihor can answer "row 4 from variant 2". */
export function Mark({ n }: { n: number }) {
  const rows = ['', 'theme and density', 'side menu', 'top bar', 'what to look at', 'skills list', 'skill details', 'charts', 'filters and sorting', 'empty, error, loading']
  return (
    <span className="mark" title={`Row ${n}: ${rows[n]}`} aria-label={`Row ${n}: ${rows[n]}`}>
      {n}
    </span>
  )
}

export type NavItem = { id: string; label: string; icon: IconName; group: string; soon?: boolean }
export const NAV: NavItem[] = [
  { id: 'skills', label: 'Skills & hooks', icon: 'skills', group: 'Workflows' },
  { id: 'editor', label: 'Workflow editor', icon: 'flow', group: 'Workflows', soon: true },
  { id: 'runs', label: 'Runs and tests', icon: 'runs', group: 'Workflows', soon: true },
  { id: 'sessions', label: 'Sessions', icon: 'sessions', group: 'Data', soon: true },
  { id: 'limit', label: 'Pro limit', icon: 'gauge', group: 'Data', soon: true },
]

export function fmtAgo(iso: string, now: Date) {
  const d = daysAgo(iso, now)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Row 9: the same in every variant. */
export function StateView({ state, children }: { state: ScreenState | null; children: (skills: Skill[]) => ReactNode }) {
  if (state === null)
    return (
      <div className="skeleton" aria-busy="true" aria-label="Loading">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton-row" />
        ))}
      </div>
    )
  if (state.kind === 'error')
    return (
      <div className="state-msg" role="alert">
        <Mark n={9} /> <b>The server does not answer.</b> Start it: <code>./mvnw spring-boot:run</code>
      </div>
    )
  if (state.kind === 'empty')
    return (
      <div className="state-msg" role="status">
        <Mark n={9} /> <b>The database is empty.</b> Load the logs: <code>./mvnw spring-boot:run -Dspring-boot.run.profiles=load</code>
      </div>
    )
  return <>{children(state.skills)}</>
}

export const NOTES = [
  'A skill with 0 calls is not listed until some task calls it.',
  'Plugin skills (name with ":") cannot be deleted here: the plugin owns them.',
  '"Failures" counts calls by the model that ended in an error, not your refusals.',
]

export type IconName =
  | 'panel' | 'skills' | 'flow' | 'runs' | 'sessions' | 'gauge' | 'search' | 'close' | 'alert' | 'clock'
  | 'check' | 'trash' | 'wrench' | 'chevron' | 'list' | 'board' | 'back' | 'command' | 'plug'

const PATHS: Record<IconName, string> = {
  panel: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 3v18',
  skills: 'M12 2l3 6 6 1-4.5 4.5L18 20l-6-3-6 3 1.5-6.5L3 9l6-1z',
  flow: 'M5 3h4v4H5zM15 17h4v4h-4zM7 7v5h10v5',
  runs: 'M5 3l14 9-14 9z',
  sessions: 'M4 6h16M4 12h16M4 18h10',
  gauge: 'M12 14l4-4M3 14a9 9 0 0 1 18 0',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M21 21l-5-5',
  close: 'M6 6l12 12M18 6L6 18',
  alert: 'M12 3l9 16H3zM12 10v4M12 17v.5',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 7v5l3 2',
  check: 'M5 12l5 5 9-10',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  wrench: 'M14 6a4 4 0 0 0 5 5L11 19a2 2 0 0 1-3-3z',
  chevron: 'M9 6l6 6-6 6',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5',
  board: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',
  back: 'M15 6l-6 6 6 6',
  command: 'M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z',
  plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4',
}

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
