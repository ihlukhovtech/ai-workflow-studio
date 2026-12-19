import { hasFailures, isStale, type Skill } from './filters.ts'

const DAY_MS = 24 * 60 * 60 * 1000

export type Summary = { skills: number; calls: number; failing: number; stale: number; failedCalls: number }

/** Numbers for the "what to look at" tiles. */
export function summarize(skills: Skill[], now: Date): Summary {
  return {
    skills: skills.length,
    calls: skills.reduce((n, s) => n + s.calls, 0),
    failing: skills.filter(hasFailures).length,
    stale: skills.filter((s) => isStale(s, now)).length,
    failedCalls: skills.reduce((n, s) => n + s.failedCalls, 0),
  }
}

export type GroupKey = 'attention' | 'stale' | 'healthy'
export type Group = { key: GroupKey; skills: Skill[] }

/** Each skill goes to one group; a failing skill is "needs attention" even when it is also stale. */
export function groupByStatus(skills: Skill[], now: Date): Group[] {
  const status = (s: Skill): GroupKey => (hasFailures(s) ? 'attention' : isStale(s, now) ? 'stale' : 'healthy')
  return (['attention', 'stale', 'healthy'] as const).map((key) => ({
    key,
    skills: skills.filter((s) => status(s) === key),
  }))
}

export type SortKey = 'skillName' | 'calls' | 'lastCallAt' | 'failedCalls'
export type SortDir = 'asc' | 'desc'

/** Returns a new list; equal values are ordered by name, so the order holds between renders. */
export function sortSkills(skills: Skill[], key: SortKey, dir: SortDir): Skill[] {
  const value = (s: Skill) => (key === 'lastCallAt' ? Date.parse(s.lastCallAt) : s[key])
  const sign = dir === 'asc' ? 1 : -1
  return [...skills].sort((a, b) => {
    const va = value(a)
    const vb = value(b)
    const byKey = va < vb ? -1 : va > vb ? 1 : 0
    return byKey !== 0 ? byKey * sign : a.skillName.localeCompare(b.skillName)
  })
}

export type Action = { skill: Skill; reason: 'failed' | 'stale' }

/** "Three things to do first": the most failing skills, then the stale ones, oldest first. */
export function topActions(skills: Skill[], now: Date, count: number): Action[] {
  const failed = sortSkills(skills.filter(hasFailures), 'failedCalls', 'desc').map((skill) => ({ skill, reason: 'failed' as const }))
  const stale = sortSkills(
    skills.filter((s) => !hasFailures(s) && isStale(s, now)),
    'lastCallAt',
    'asc',
  ).map((skill) => ({ skill, reason: 'stale' as const }))
  return [...failed, ...stale].slice(0, count)
}

/** Plugin skills are named `plugin:skill`; the plugin owns them, so they cannot be deleted here. */
export const isPlugin = (skillName: string) => skillName.includes(':')

export const daysAgo = (iso: string, now: Date) => Math.floor((now.getTime() - Date.parse(iso)) / DAY_MS)
