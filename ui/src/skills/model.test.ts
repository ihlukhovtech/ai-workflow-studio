import { describe, expect, it } from 'vitest'
import type { Skill } from './filters.ts'
import { daysAgo, groupByStatus, isPlugin, sortSkills, summarize, topActions } from './model.ts'

// Synthetic data only.
const DAY = 24 * 60 * 60 * 1000
const now = new Date('2026-12-18T12:00:00Z')
const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString()
const skill = (skillName: string, days: number, calls: number, failedCalls: number): Skill => ({
  skillName,
  lastCallAt: ago(days),
  userCalls: calls,
  modelCalls: 0,
  calls,
  failedCalls,
})

const fresh = skill('fresh', 1, 10, 0)
const broken = skill('broken', 2, 5, 2)
const old = skill('old', 40, 3, 0)
const oldBroken = skill('old-broken', 50, 1, 1)
const all = [fresh, broken, old, oldBroken]

describe('numbers in the "what to look at" tiles', () => {
  it('given 4 skills, when summarized, then it counts skills, calls, skills with failures and stale skills', () => {
    expect(summarize(all, now)).toEqual({ skills: 4, calls: 19, failing: 2, stale: 2, failedCalls: 3 })
  })

  it('given no skills, when summarized, then every number is 0', () => {
    expect(summarize([], now)).toEqual({ skills: 0, calls: 0, failing: 0, stale: 0, failedCalls: 0 })
  })
})

describe('groups of the list', () => {
  it('given a skill that fails and is stale, when grouped, then it goes to "needs attention" only', () => {
    const groups = groupByStatus(all, now)
    expect(groups.map((g) => [g.key, g.skills.map((s) => s.skillName)])).toEqual([
      ['attention', ['broken', 'old-broken']],
      ['stale', ['old']],
      ['healthy', ['fresh']],
    ])
  })
})

describe('sorting', () => {
  it('given sort by calls descending, when sorted, then the most called comes first', () => {
    expect(sortSkills(all, 'calls', 'desc').map((s) => s.skillName)).toEqual(['fresh', 'broken', 'old', 'old-broken'])
  })

  it('given equal values, when sorted, then skills are ordered by name so the order holds between renders', () => {
    const a = skill('a', 1, 5, 0)
    const b = skill('b', 1, 5, 0)
    expect(sortSkills([b, a], 'calls', 'desc').map((s) => s.skillName)).toEqual(['a', 'b'])
  })

  it('given sort by last call ascending, when sorted, then the oldest call comes first', () => {
    expect(sortSkills(all, 'lastCallAt', 'asc').map((s) => s.skillName)).toEqual(['old-broken', 'old', 'broken', 'fresh'])
  })

  it('given a list, when sorted, then the input list is not changed', () => {
    const input = [...all]
    sortSkills(input, 'calls', 'asc')
    expect(input).toEqual(all)
  })
})

describe('three things to do first', () => {
  it('given failing and stale skills, when picked, then the most failing come first, then the oldest stale', () => {
    expect(topActions(all, now, 3).map((a) => [a.skill.skillName, a.reason])).toEqual([
      ['broken', 'failed'],
      ['old-broken', 'failed'],
      ['old', 'stale'],
    ])
  })

  it('given only healthy skills, when picked, then there is nothing to do', () => {
    expect(topActions([fresh], now, 3)).toEqual([])
  })
})

describe('small helpers', () => {
  it('given a name with a colon, when checked, then it is a plugin skill', () => {
    expect(isPlugin('anthropic-skills:pdf')).toBe(true)
    expect(isPlugin('open-questions')).toBe(false)
  })

  it('given a call 40 days and 5 hours ago, when counted, then it is 40 days ago', () => {
    expect(daysAgo(new Date(now.getTime() - 40 * DAY - 5 * 3600 * 1000).toISOString(), now)).toBe(40)
  })
})
