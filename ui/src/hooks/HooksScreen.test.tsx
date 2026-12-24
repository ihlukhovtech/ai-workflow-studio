// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HOOKS, openStudio, panel, press, SKILLS } from '../testing/studio.tsx'

/** Screen tests of the Hooks screen: one describe per scenario of docs/scenarios/hooks-screen.md. */

const menuItem = () => within(screen.getByRole('navigation', { name: 'Screens' })).getByRole('button', { name: /^Hooks/ })
const openHooks = async (hooks: Parameters<typeof openStudio>[1] = { body: HOOKS }) => {
  const studio = await openStudio({ body: SKILLS }, hooks)
  await studio.user.click(menuItem())
  return studio
}
const lines = () => within(screen.getByLabelText('Hooks')).getAllByRole('button')
const cards = () => within(screen.getByRole('region', { name: 'What needs you' })).getAllByRole('article')
const names = (els: HTMLElement[]) => els.map((el) => el.querySelector('.st-mono')?.textContent)

describe('HOOKS-S1 see how the hooks work', () => {
  it('HOOKS-S1 the Hooks screen lists every hook with runs, errors, blocks and time', async () => {
    await openHooks()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hooks')
    expect(lines().map((r) => [...r.children].map((c) => c.textContent))).toEqual([
      ['filter.py', 'PostToolUse', '80', '20', '–', '24 ms', '2 days ago'],
      ['guard.py', 'PreToolUse', '–', '–', '30', '–', 'today'],
      ['switch.py', 'Stop', '700', '–', '–', '44 ms', 'yesterday'],
    ])
  })

  it('HOOKS-S1 hovering a name shows the full command', async () => {
    await openHooks()
    expect(within(lines()[0]).getByText('filter.py').title).toBe('python3 ~/hooks/filter.py')
    expect(within(cards()[0]).getByText('filter.py').title).toBe('python3 ~/hooks/filter.py')
  })

  it('HOOKS-S1 hooks that did not load give a message', async () => {
    await openHooks({ status: 500 })
    expect(screen.getByRole('alert').textContent).toContain('Hooks did not load.')
  })

  it('HOOKS-S1 no hooks in the logs: the command to load them', async () => {
    await openHooks({ body: [] })
    expect(screen.getByRole('status').textContent).toContain('No hooks in the logs yet.')
  })
})

describe('HOOKS-S2 find a broken hook and see why', () => {
  it('HOOKS-S2 only the failing hook is in "Needs you"; its card opens the reason', async () => {
    const { user } = await openHooks()
    expect(names(cards())).toEqual(['filter.py'])
    expect(cards()[0].textContent).toContain('20 of 80 runs failed. Last error 2 days ago.')
    await user.click(within(cards()[0]).getByRole('button', { name: 'Open' }))
    expect(panel()?.textContent).toContain('the answer has a wrong shape')
    expect(panel()?.textContent).toContain('25% of runs')
  })

  it('HOOKS-S2 the skills screen has no hooks; a red dot in the menu says that one fails', async () => {
    await openStudio({ body: SKILLS }, { body: HOOKS })
    expect(names(cards())).toEqual(['fix-bug', 'acme:lint', 'old-notes'])
    expect(within(menuItem()).getByRole('img', { name: '1 failing' })).toBeTruthy()
  })

  it('HOOKS-S2 no red dot when no hook fails', async () => {
    await openStudio({ body: SKILLS }, { body: HOOKS.slice(1) })
    expect(within(menuItem()).queryByRole('img')).toBeNull()
  })
})

describe('HOOKS-S3 move with the keyboard', () => {
  it('HOOKS-S3 j / k move between the lines in any layout, Enter opens, Esc closes', async () => {
    const { user } = await openHooks()
    press('KeyJ', 'j')
    press('KeyJ', 'о')
    expect(document.activeElement).toBe(lines()[1])
    press('KeyK', 'k')
    press('KeyK', 'k')
    expect(document.activeElement).toBe(lines()[0])
    press('ArrowDown', 'ArrowDown')
    await user.keyboard('{Enter}')
    expect(panel()?.getAttribute('aria-label')).toBe('Details of guard.py')
    expect(panel()?.textContent).toContain('What it said when it blocked')
    press('Escape', 'Escape')
    expect(panel()).toBeNull()
  })

  it('HOOKS-S3 ⌘K opens a hook by name', async () => {
    const { user } = await openHooks()
    press('KeyK', 'k', { meta: true })
    await user.type(screen.getByRole('textbox', { name: 'Command' }), 'switch')
    await user.keyboard('{Enter}')
    expect(panel()?.getAttribute('aria-label')).toBe('Details of switch.py')
  })
})
