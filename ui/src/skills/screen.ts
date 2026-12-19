import type { Skill } from './filters.ts'

/** What the skills screen shows: the table, "database is empty" or "server does not answer". */
export type ScreenState = { kind: 'list'; skills: Skill[] } | { kind: 'empty' } | { kind: 'error' }

export const fetchSkills = () => fetch('/api/skills')

/**
 * The Vite proxy answers 5xx when the backend is down, so any non-2xx counts as "does not answer",
 * like a network error.
 */
export async function loadSkills(fetchFn: () => Promise<Response> = fetchSkills): Promise<ScreenState> {
  try {
    const res = await fetchFn()
    if (!res.ok) return { kind: 'error' }
    const skills = (await res.json()) as Skill[]
    return skills.length === 0 ? { kind: 'empty' } : { kind: 'list', skills }
  } catch {
    return { kind: 'error' }
  }
}
