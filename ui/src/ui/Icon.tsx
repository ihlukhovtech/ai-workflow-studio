export type IconName =
  | 'panel' | 'skills' | 'hooks' | 'flow' | 'runs' | 'sessions' | 'gauge' | 'search' | 'close' | 'alert' | 'clock' | 'chevron' | 'list' | 'board'

const PATHS: Record<IconName, string> = {
  panel: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 3v18',
  skills: 'M12 2l3 6 6 1-4.5 4.5L18 20l-6-3-6 3 1.5-6.5L3 9l6-1z',
  hooks: 'M12 2a2 2 0 1 0 0 4a2 2 0 0 0 0-4M12 6v10a4 4 0 0 1-8 0v-2l3 3M4 14l-2 3',
  flow: 'M5 3h4v4H5zM15 17h4v4h-4zM7 7v5h10v5',
  runs: 'M5 3l14 9-14 9z',
  sessions: 'M4 6h16M4 12h16M4 18h10',
  gauge: 'M12 14l4-4M3 14a9 9 0 0 1 18 0',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M21 21l-5-5',
  close: 'M6 6l12 12M18 6L6 18',
  alert: 'M12 3l9 16H3zM12 10v4M12 17v.5',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 7v5l3 2',
  chevron: 'M9 6l6 6-6 6',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5',
  board: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',
}

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
