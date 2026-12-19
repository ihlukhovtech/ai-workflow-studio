// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { openStudio, panel } from './testing/studio.tsx'

/** Screen tests of the studio shell: one describe per scenario of docs/scenarios/shell.md. */

// The Workflow spike draws with Mermaid, LikeC4 and Archify, which need a real browser. Here only the way there counts.
vi.mock('./tabs/MermaidTab.tsx', () => ({ MermaidTab: () => <p>Mermaid diagram</p> }))
vi.mock('./tabs/LikeC4Tab.tsx', () => ({ LikeC4Tab: () => <p>LikeC4 diagram</p> }))
vi.mock('./tabs/ArchifyTab.tsx', () => ({ ArchifyTab: () => <p>Archify diagram</p> }))

const menu = () => within(screen.getByRole('navigation', { name: 'Screens' }))

describe('SHELL-F1 open the studio', () => {
  it('SHELL-F1 opens on "Skills & hooks", marked as the current screen', async () => {
    await openStudio()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Skills & hooks')
    expect(menu().getByRole('button', { current: 'page' }).textContent).toBe('Skills & hooks')
  })
})

describe('SHELL-F2 fold the menu', () => {
  it('SHELL-F2 the corner button folds the menu to icons and back, and the state is remembered', async () => {
    const { user, unmount } = await openStudio()
    await user.click(screen.getByRole('button', { name: 'Collapse menu (⌘B)' }))
    expect(menu().queryByText('Skills & hooks')).toBeNull()
    expect(screen.queryByText('Recently called')).toBeNull()
    unmount()
    const again = await openStudio()
    expect(menu().queryByText('Skills & hooks')).toBeNull()
    await again.user.click(screen.getByRole('button', { name: 'Expand menu (⌘B)' }))
    expect(menu().getByText('Skills & hooks')).toBeTruthy()
    expect(screen.getByText('Recently called')).toBeTruthy()
  })
})

describe('SHELL-F3 go to the Workflow spike and back', () => {
  it('SHELL-F3 the menu item opens the spike and "Skills & hooks" brings the skills back', async () => {
    const { user } = await openStudio()
    await user.click(menu().getByRole('button', { name: /Workflow spike/ }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('/do')
    expect(screen.getByRole('tab', { name: 'Mermaid', selected: true })).toBeTruthy()
    await user.click(menu().getByRole('button', { name: /Skills & hooks/ }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Skills & hooks')
  })
})

describe('SHELL-F4 planned screens', () => {
  it('SHELL-F4 four planned screens are greyed out with "soon" and do nothing', async () => {
    const { user } = await openStudio()
    const soon = menu().getAllByRole('button').filter((b) => (b as HTMLButtonElement).disabled)
    expect(soon.map((b) => b.textContent)).toEqual(['Workflow editorsoon', 'Runs and testssoon', 'Sessionssoon', 'Pro limitsoon'])
    await user.click(soon[0])
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Skills & hooks')
  })
})

describe('SHELL-F5 open a recently called skill', () => {
  it('SHELL-F5 "Recently called" lists the newest calls first, and a click opens the skill even from another screen', async () => {
    const { user } = await openStudio()
    const recent = () => within(screen.getByText('Recently called').parentElement!).getAllByRole('button')
    expect(recent().map((b) => b.querySelector('.st-mono')?.textContent)).toEqual(['daily', 'fix-bug', 'review', 'old-notes', 'acme:lint'])
    await user.click(menu().getByRole('button', { name: /Workflow spike/ }))
    await user.click(recent()[1])
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Skills & hooks')
    expect(panel()?.getAttribute('aria-label')).toBe('Details of fix-bug')
  })
})
