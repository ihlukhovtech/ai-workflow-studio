import { describe, expect, it } from 'vitest'
import { applyFilters, hasFailures, isStale, type Skill } from './filters.ts'

// Item shape follows SKILLS-API-2 in docs/specs/skills.md. Synthetic data only.
const DAY = 24 * 60 * 60 * 1000
const now = new Date('2026-12-18T12:00:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

const skill = (skillName: string, lastCallAt: string, failedCalls: number): Skill => ({
  skillName,
  lastCallAt,
  userCalls: 1,
  modelCalls: 1,
  calls: 2,
  failedCalls,
})

const a = skill('a', ago(30 * DAY), 0) // exactly 30 days ago, no failures
const b = skill('b', ago(31 * DAY), 2) // 31 days ago, failures
const c = skill('c', ago(1 * DAY), 1) // yesterday, failures

describe('filter "no calls for a long time"', () => {
  it('given a last call exactly 30 days ago, when filtered, then the skill is not stale', () => {
    expect(isStale(a, now)).toBe(false)
  })

  it('given a last call 30 days and 1 ms ago, when filtered, then the skill is stale', () => {
    expect(isStale(skill('x', ago(30 * DAY + 1), 0), now)).toBe(true)
  })
})

describe('filter "with failures"', () => {
  it('given failedCalls 0, 2 and 1, when filtered, then only skills with failedCalls > 0 pass', () => {
    expect([a, b, c].filter(hasFailures).map((s) => s.skillName)).toEqual(['b', 'c'])
  })
})

describe('both filters', () => {
  it('given both filters on, when applied, then only skills matching both stay, in input order', () => {
    expect(applyFilters([a, b, c], { stale: true, failed: true }, now).map((s) => s.skillName)).toEqual(['b'])
  })

  it('given both filters off, when applied, then the list is unchanged', () => {
    expect(applyFilters([a, b, c], { stale: false, failed: false }, now)).toEqual([a, b, c])
  })

  it('given an empty list, when filtered, then the result is an empty list', () => {
    expect(applyFilters([], { stale: true, failed: true }, now)).toEqual([])
  })
})
