/** One item of GET /api/skills (SKILLS-API-2 in docs/specs/skills.md). */
export type Skill = {
  skillName: string
  lastCallAt: string
  userCalls: number
  modelCalls: number
  calls: number
  failedCalls: number
}

export type Filters = { stale: boolean; failed: boolean }

/** "No calls for a long time": the last call is more than 30 days before now. */
export const STALE_DAYS = 30
const STALE_MS = STALE_DAYS * 24 * 60 * 60 * 1000

export function isStale(skill: Skill, now: Date): boolean {
  return now.getTime() - Date.parse(skill.lastCallAt) > STALE_MS
}

/** "With failures": the model called the skill and the call failed at least once. */
export function hasFailures(skill: Skill): boolean {
  return skill.failedCalls > 0
}

/** Keeps the input order; each switched-on filter must hold. */
export function applyFilters(skills: Skill[], filters: Filters, now: Date): Skill[] {
  return skills.filter(
    (s) => (!filters.stale || isStale(s, now)) && (!filters.failed || hasFailures(s)),
  )
}
