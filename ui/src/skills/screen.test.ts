import { describe, expect, it } from 'vitest'
import type { Skill } from './filters.ts'
import { loadSkills } from './screen.ts'

// Synthetic data only.
const one: Skill = {
  skillName: 'demo-skill',
  lastCallAt: '2026-12-17T10:00:00Z',
  userCalls: 1,
  modelCalls: 2,
  calls: 3,
  failedCalls: 0,
}

const answer = (status: number, body: unknown) => async () =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('what the skills screen shows', () => {
  it('given the server returns skills, when loaded, then the screen shows the list', async () => {
    expect(await loadSkills(answer(200, [one]))).toEqual({ kind: 'list', skills: [one] })
  })

  it('given the server returns an empty array, when loaded, then the screen says the database is empty', async () => {
    expect(await loadSkills(answer(200, []))).toEqual({ kind: 'empty' })
  })

  it('given the server is down, when loaded, then the screen says the server does not answer', async () => {
    const down = async (): Promise<Response> => {
      throw new TypeError('fetch failed')
    }
    expect(await loadSkills(down)).toEqual({ kind: 'error' })
  })

  it('given the server answers 500, when loaded, then the screen says the server does not answer', async () => {
    expect(await loadSkills(answer(500, { error: 'boom' }))).toEqual({ kind: 'error' })
  })
})
