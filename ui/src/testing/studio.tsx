import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, vi } from 'vitest'
import App from '../App.tsx'
import type { Skill } from '../skills/filters.ts'
import type { Hook } from '../hooks/hooks.ts'

/** Shared setup of the screen tests: a fake /api/skills, a clean browser store, the whole app rendered. */

const DAY = 24 * 60 * 60 * 1000
const daysBefore = (d: number) => new Date(Date.now() - d * DAY).toISOString()

/**
 * Five made-up skills, one of each kind the screen tells apart:
 * - Needs attention: fix-bug (2 failures, recent), acme:lint (plugin, 1 failure, also old)
 * - No calls for 30+ days: old-notes
 * - Alive: daily (20 calls), review (5 calls)
 */
export const SKILLS: Skill[] = [
  { skillName: 'review', lastCallAt: daysBefore(3), userCalls: 4, modelCalls: 1, calls: 5, failedCalls: 0 },
  { skillName: 'fix-bug', lastCallAt: daysBefore(2), userCalls: 4, modelCalls: 5, calls: 9, failedCalls: 2 },
  { skillName: 'old-notes', lastCallAt: daysBefore(40), userCalls: 3, modelCalls: 0, calls: 3, failedCalls: 0 },
  { skillName: 'daily', lastCallAt: daysBefore(0), userCalls: 18, modelCalls: 2, calls: 20, failedCalls: 0 },
  { skillName: 'acme:lint', lastCallAt: daysBefore(50), userCalls: 0, modelCalls: 4, calls: 4, failedCalls: 1 },
]

/** Made-up hooks: a filter that fails, a guard that only blocks, a quick Stop hook. */
export const HOOKS: Hook[] = [
  { hookEvent: 'PostToolUse', command: 'python3 ~/hooks/filter.py', lastSeenAt: daysBefore(2), runs: 80, errors: 20, blocks: 0, medianMs: 24, lastErrorAt: daysBefore(2), lastMessage: 'the answer has a wrong shape' },
  { hookEvent: 'PreToolUse', command: 'python3 ~/hooks/guard.py', lastSeenAt: daysBefore(0), runs: 0, errors: 0, blocks: 30, medianMs: null, lastErrorAt: null, lastMessage: 'Blocked by hook: not allowed' },
  { hookEvent: 'Stop', command: 'python3 ~/hooks/switch.py', lastSeenAt: daysBefore(1), runs: 700, errors: 0, blocks: 0, medianMs: 44, lastErrorAt: null, lastMessage: null },
]

type Api = { status?: number; body?: unknown } | 'down'

/** Renders the studio with /api/skills answering `api` and /api/hooks answering `hooks`; waits until the first screen has settled. */
export async function openStudio(api: Api = { body: SKILLS }, hooks: Api = { body: [] }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const answer = url === '/api/hooks' ? hooks : api
      if (answer === 'down') throw new TypeError('Failed to fetch')
      return new Response(JSON.stringify(answer.body ?? []), { status: answer.status ?? 200 })
    }),
  )
  // jsdom has no layout, so no scrollIntoView; the list calls it to keep the cursor in view.
  Element.prototype.scrollIntoView ??= () => {}
  const user = userEvent.setup()
  const view = render(<App />)
  // The skeleton ("Loading") goes away once /api/skills has answered.
  await waitFor(() => {
    if (screen.queryByLabelText('Loading')) throw new Error('still loading')
  })
  return { user, ...view }
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

/** The "All skills" section. */
export const allSkills = () => screen.getByRole('region', { name: 'All skills' })

/** Number next to the "All skills" heading. */
export const allCount = () => within(allSkills()).getByRole('heading', { name: /All skills/ }).textContent?.replace('All skills', '').trim()

/** Text of the line the keyboard cursor stands on: a group title or a skill name. */
export function cursorLine(): string {
  const at = allSkills().querySelector('[data-cursor="true"]')
  if (!at) throw new Error('no cursor in the list')
  return (at.querySelector('.st-mono') ?? at).textContent ?? ''
}

/** Skill names in the List, top to bottom. */
export const listedSkills = () =>
  within(screen.getByLabelText('Skills by group'))
    .queryAllByRole('button')
    .filter((b) => !b.hasAttribute('aria-expanded'))
    .map((b) => b.querySelector('.st-mono')?.textContent)

/** A key press as the browser sends it: `code` is the physical key, `key` the typed letter. */
export function press(code: string, key: string, mods: { meta?: boolean } = {}) {
  fireEvent.keyDown(window, { code, key, metaKey: mods.meta ?? false })
}

/** The details panel of a skill, if open. */
export const panel = () => screen.queryByRole('complementary', { name: /^Details of / })
