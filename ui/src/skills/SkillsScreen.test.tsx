// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { allCount, allSkills, cursorLine, listedSkills, openStudio, panel, press } from '../testing/studio.tsx'

/** Screen tests of "Skills & hooks": one describe per scenario of docs/scenarios/skills-screen.md. */

describe('SKILLS-S1 see all skills grouped by status', () => {
  it('SKILLS-S1 shows three groups in order, a failing old skill under "Needs attention", most calls first', async () => {
    await openStudio()
    const headers = within(allSkills()).getAllByRole('button', { expanded: true }).map((h) => h.textContent)
    const titles = ['Needs attention', 'No calls for 30+ days', 'Alive']
    expect(headers.map((h, i) => h?.startsWith(titles[i]))).toEqual([true, true, true])
    expect(listedSkills()).toEqual(['fix-bug', 'acme:lint', 'old-notes', 'daily', 'review'])
  })

  it('SKILLS-S1 each line shows calls, last call and failures', async () => {
    await openStudio()
    const row = within(allSkills()).getByRole('button', { name: /^fix-bug/ })
    expect(within(row).getByTitle('4 by me, 5 by model')).toBeTruthy()
    expect(row.textContent).toContain('2 days ago')
    expect(row.textContent?.endsWith('2')).toBe(true)
  })
})

describe('SKILLS-S2 see what needs me first', () => {
  it('SKILLS-S2 cards: failures first (most first), then old skills (oldest first), with greyed-out actions', async () => {
    await openStudio()
    const cards = within(screen.getByRole('region', { name: 'What needs you' })).getAllByRole('article')
    expect(cards.map((c) => c.querySelector('.st-mono')?.textContent)).toEqual(['fix-bug', 'acme:lint', 'old-notes'])
    const first = within(cards[0])
    expect(first.getByRole('button', { name: 'Open' })).toBeTruthy()
    expect((first.getByRole('button', { name: 'Ask agent to fix' }) as HTMLButtonElement).disabled).toBe(true)
    const old = within(cards.at(-1)!)
    expect((old.getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('SKILLS-S3 filter: with failures / no calls for 30+ days', () => {
  it('SKILLS-S3 a chip keeps only matching skills and changes the count', async () => {
    const { user } = await openStudio()
    expect(allCount()).toBe('5')
    await user.click(screen.getByRole('button', { name: 'With failures' }))
    expect(allCount()).toBe('2')
    expect(listedSkills()).toEqual(['fix-bug', 'acme:lint'])
    await user.click(screen.getByRole('button', { name: 'No calls 30+ days' }))
    expect(allCount()).toBe('2')
    expect(listedSkills()).toEqual(['acme:lint', 'old-notes'])
    await user.click(screen.getByRole('button', { name: 'All' }))
    expect(allCount()).toBe('5')
  })
})

describe('SKILLS-S4 move through the list with the keyboard', () => {
  it('SKILLS-S4 j / k and arrows move one line and stop at both ends', async () => {
    await openStudio()
    expect(cursorLine()).toBe('fix-bug')
    press('KeyJ', 'j')
    expect(cursorLine()).toBe('acme:lint')
    press('ArrowDown', 'ArrowDown')
    expect(cursorLine()).toMatch(/^No calls for 30\+ days/)
    press('KeyK', 'k')
    press('ArrowUp', 'ArrowUp')
    press('KeyK', 'k')
    press('KeyK', 'k')
    expect(cursorLine()).toMatch(/^Needs attention/)
  })

  it('SKILLS-S4 j / k work with the Russian layout: the physical key counts, not the letter', async () => {
    await openStudio()
    press('KeyJ', 'о') // the J key types "о" in the Russian layout
    expect(cursorLine()).toBe('acme:lint')
    press('KeyK', 'л') // the K key types "л"
    expect(cursorLine()).toBe('fix-bug')
  })

  it('SKILLS-S4 ⌘↓ / ⌘↑ jump between group headers', async () => {
    await openStudio()
    press('ArrowDown', 'ArrowDown', { meta: true })
    expect(cursorLine()).toMatch(/^No calls for 30\+ days/)
    press('KeyJ', 'j', { meta: true })
    expect(cursorLine()).toMatch(/^Alive/)
    press('ArrowUp', 'ArrowUp', { meta: true })
    expect(cursorLine()).toMatch(/^No calls for 30\+ days/)
  })

  it('SKILLS-S4 Enter on a header folds the group and keeps the header', async () => {
    await openStudio()
    press('KeyK', 'k')
    press('Enter', 'Enter')
    expect(listedSkills()).toEqual(['old-notes', 'daily', 'review'])
    expect(cursorLine()).toMatch(/^Needs attention/)
    press('Enter', 'Enter')
    expect(listedSkills()).toHaveLength(5)
  })

  it('SKILLS-S4 Enter on a skill opens its details, Esc closes them', async () => {
    await openStudio()
    press('Enter', 'Enter')
    expect(panel()?.getAttribute('aria-label')).toBe('Details of fix-bug')
    press('Escape', 'Escape')
    expect(panel()).toBeNull()
  })

  it('SKILLS-S4 keys do nothing while I type in a field', async () => {
    const { user } = await openStudio()
    await user.click(screen.getByRole('button', { name: /Commands/ }))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Command' }), { code: 'KeyJ', key: 'j' })
    press('Escape', 'Escape')
    expect(cursorLine()).toBe('fix-bug')
  })
})

describe('SKILLS-S5 board view', () => {
  it('SKILLS-S5 Board shows the three groups as columns with counters, and the choice is remembered', async () => {
    const { user, unmount } = await openStudio()
    await user.click(screen.getByRole('button', { name: /Board/ }))
    const columns = () => ['Needs attention', 'No calls for 30+ days', 'Alive'].map((name) => screen.getByRole('region', { name }))
    expect(columns().map((c) => within(c).getAllByRole('button').length)).toEqual([2, 1, 2])
    expect(columns()[0].querySelector('header')?.textContent).toBe('Needs attention2')
    unmount()
    await openStudio()
    expect(screen.getByRole('button', { name: /Board/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('region', { name: 'Alive' })).toBeTruthy()
  })
})

describe('SKILLS-S6 details panel', () => {
  it('SKILLS-S6 a click on a line opens last call, calls, failures and source', async () => {
    const { user } = await openStudio()
    await user.click(within(allSkills()).getByRole('button', { name: /^acme:lint/ }))
    const text = panel()?.textContent ?? ''
    expect(text).toContain('0 by me, 4 by the model')
    expect(text).toContain('Failed model calls1')
    expect(text).toContain('plugin: cannot be deleted here')
  })

  it('SKILLS-S6 Open on a "Needs you" card opens the same panel', async () => {
    const { user } = await openStudio()
    const card = within(screen.getByRole('region', { name: 'What needs you' })).getAllByRole('article')[0]
    await user.click(within(card).getByRole('button', { name: 'Open' }))
    expect(panel()?.getAttribute('aria-label')).toBe('Details of fix-bug')
    expect(panel()?.textContent).toContain('my skill')
  })

  it('SKILLS-S6 dragging the left edge resizes the panel between 280 and 720 px and remembers it', async () => {
    const { user } = await openStudio()
    await user.click(within(allSkills()).getByRole('button', { name: /^daily/ }))
    const grip = screen.getByRole('separator', { name: 'Drag to resize the panel' })
    fireEvent.pointerDown(grip, { clientX: 1000 })
    fireEvent.pointerMove(window, { clientX: 100 })
    fireEvent.pointerUp(window, { clientX: 100 })
    expect(panel()?.style.width).toBe('720px')
    expect(localStorage.getItem('aiw.skills.panelWidth')).toBe('720')
    fireEvent.pointerDown(grip, { clientX: 100 })
    fireEvent.pointerMove(window, { clientX: 2000 })
    fireEvent.pointerUp(window, { clientX: 2000 })
    expect(panel()?.style.width).toBe('280px')
  })
})

describe('SKILLS-S7 menu and commands', () => {
  it('SKILLS-S7 ⌘B folds and opens the menu, and the state is remembered', async () => {
    const { unmount } = await openStudio()
    press('KeyB', 'b', { meta: true })
    expect(screen.getByRole('button', { name: /Expand menu/ }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Recently called')).toBeNull()
    unmount()
    await openStudio()
    expect(screen.getByRole('button', { name: /Expand menu/ })).toBeTruthy()
    press('KeyB', 'и', { meta: true }) // Russian layout: the B key types "и"
    expect(screen.getByText('Recently called')).toBeTruthy()
  })

  it('SKILLS-S7 ⌘K opens the palette; typing a command and Enter runs it', async () => {
    const { user } = await openStudio()
    press('KeyK', 'k', { meta: true })
    expect(screen.getByRole('dialog', { name: 'Commands' })).toBeTruthy()
    await user.keyboard('board{Enter}')
    expect(screen.queryByRole('dialog', { name: 'Commands' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Alive' })).toBeTruthy()
  })

  it('SKILLS-S7 the palette opens any skill by name', async () => {
    const { user } = await openStudio()
    press('KeyK', 'л', { meta: true }) // Russian layout: the K key types "л"
    await user.keyboard('open old{Enter}')
    expect(panel()?.getAttribute('aria-label')).toBe('Details of old-notes')
  })
})

describe('SKILLS-S8 empty database or server down', () => {
  it('SKILLS-S8 server down: "The server does not answer" and the command to start it', async () => {
    await openStudio('down')
    expect(screen.getByRole('alert').textContent).toBe('The server does not answer. Start it: ./mvnw spring-boot:run')
  })

  it('SKILLS-S8 server answers 5xx: the same message', async () => {
    await openStudio({ status: 502 })
    expect(screen.getByRole('alert').textContent).toContain('The server does not answer.')
  })

  it('SKILLS-S8 empty list: "The database is empty" and the command to load the logs', async () => {
    await openStudio({ body: [] })
    expect(screen.getByRole('status').textContent).toBe(
      'The database is empty. Load the logs: ./mvnw spring-boot:run -Dspring-boot.run.profiles=load',
    )
  })
})
