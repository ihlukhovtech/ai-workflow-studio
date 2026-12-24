import { STALE_DAYS } from '../skills/filters.ts'
import { daysAgo } from '../skills/model.ts'

/** One item of GET /api/hooks (SKILLS-API-4 in docs/specs/skills.md). */
export type Hook = {
  hookEvent: string
  command: string
  lastSeenAt: string
  runs: number
  errors: number
  blocks: number
  medianMs: number | null
  lastErrorAt: string | null
  lastMessage: string | null
}

export type HooksState = { kind: 'list'; hooks: Hook[] } | { kind: 'error' }

export const fetchHooks = () => fetch('/api/hooks')

export async function loadHooks(fetchFn: () => Promise<Response> = fetchHooks): Promise<HooksState> {
  try {
    const res = await fetchFn()
    return res.ok ? { kind: 'list', hooks: (await res.json()) as Hook[] } : { kind: 'error' }
  } catch {
    return { kind: 'error' }
  }
}

export const hookId = (h: Hook) => `${h.hookEvent} ${h.command}`

/** The script's file name; a command without a path is shown as it is. */
export function hookName(command: string): string {
  const path = command.replace(/["']/g, '').split(/\s+/).find((word) => word.includes('/'))
  return path?.split('/').pop() || command
}

/** Failed in the last 30 days. Blocks do not count: stopping a call can be the hook's job. */
export const isBroken = (h: Hook, now: Date) => h.lastErrorAt !== null && daysAgo(h.lastErrorAt, now) <= STALE_DAYS

/** Share of runs that failed, in whole percent; null when the logs hold no runs. */
export const errorShare = (h: Hook) => (h.runs === 0 ? null : Math.min(100, Math.round((h.errors / h.runs) * 100)))
