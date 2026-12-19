import { describe, expect, it } from 'vitest'
import type { Skill } from './filters.ts'
import type { Group } from './model.ts'
import { buildItems, jumpGroup, keyAction, move } from './nav.ts'

// Synthetic data only.
const skill = (skillName: string): Skill => ({
  skillName,
  lastCallAt: '2026-12-18T12:00:00Z',
  userCalls: 1,
  modelCalls: 0,
  calls: 1,
  failedCalls: 0,
})
const groups: Group[] = [
  { key: 'attention', skills: [skill('a1'), skill('a2')] },
  { key: 'stale', skills: [skill('s1')] },
  { key: 'healthy', skills: [skill('h1'), skill('h2')] },
]
const names = (items: ReturnType<typeof buildItems>) => items.map((i) => (i.kind === 'group' ? `#${i.key}` : i.skill.skillName))

describe('items the cursor walks through in the list', () => {
  it('given 3 open groups, when built, then each header comes before its skills', () => {
    expect(names(buildItems(groups, {}))).toEqual(['#attention', 'a1', 'a2', '#stale', 's1', '#healthy', 'h1', 'h2'])
  })

  it('given a folded group, when built, then only its header stays', () => {
    expect(names(buildItems(groups, { stale: true }))).toEqual(['#attention', 'a1', 'a2', '#stale', '#healthy', 'h1', 'h2'])
  })

  it('given an empty group, when built, then its header still shows', () => {
    const withEmpty: Group[] = [{ key: 'attention', skills: [] }, ...groups.slice(1)]
    expect(names(buildItems(withEmpty, {}))).toEqual(['#attention', '#stale', 's1', '#healthy', 'h1', 'h2'])
  })
})

describe('j / k: one step down or up', () => {
  const items = buildItems(groups, {})

  it('given the cursor on a row, when j, then it moves to the next item, a header included', () => {
    expect(move(items, 2, 1)).toBe(3)
  })

  it('given the cursor on the last item, when j, then it stays', () => {
    expect(move(items, 7, 1)).toBe(7)
  })

  it('given the cursor on the first item, when k, then it stays', () => {
    expect(move(items, 0, -1)).toBe(0)
  })
})

describe('⌘ + j / k: jump between group headers', () => {
  const items = buildItems(groups, {})

  it('given the cursor inside the first group, when ⌘j, then it lands on the next header', () => {
    expect(jumpGroup(items, 1, 1)).toBe(3)
  })

  it('given the cursor inside the last group, when ⌘k, then it lands on that group header', () => {
    expect(jumpGroup(items, 6, -1)).toBe(5)
  })

  it('given the cursor on a header, when ⌘k, then it lands on the previous header', () => {
    expect(jumpGroup(items, 3, -1)).toBe(0)
  })

  it('given the cursor in the last group, when ⌘j, then it stays', () => {
    expect(jumpGroup(items, 6, 1)).toBe(6)
  })
})

describe('which key does what, on any keyboard layout', () => {
  const press = (code: string, key: string, meta = false) => keyAction({ code, key, metaKey: meta, ctrlKey: false, altKey: false })

  it('given the English layout, when j, then the cursor goes down', () => {
    expect(press('KeyJ', 'j')).toBe('down')
  })

  it('given the Russian layout (the J key types "о"), when j, then the cursor still goes down', () => {
    expect(press('KeyJ', 'о')).toBe('down')
  })

  it('given the Russian layout, when ⌘ and the K key ("л"), then the palette opens', () => {
    expect(press('KeyK', 'л', true)).toBe('palette')
  })

  it('given ⌘ and J, when pressed, then the cursor jumps to the next group', () => {
    expect(press('KeyJ', 'j', true)).toBe('nextGroup')
  })

  it('given arrows, Enter, Esc and ⌘B, when pressed, then each has its action', () => {
    expect([press('ArrowDown', 'ArrowDown'), press('ArrowUp', 'ArrowUp'), press('Enter', 'Enter'), press('Escape', 'Escape'), press('KeyB', 'и', true)]).toEqual([
      'down', 'up', 'enter', 'close', 'menu',
    ])
  })

  it('given any other key, when pressed, then nothing happens', () => {
    expect(press('KeyX', 'x')).toBeNull()
  })
})

describe('⌘ + arrows: jump between groups, since ⌘K opens the palette', () => {
  const press = (code: string) => keyAction({ code, key: code, metaKey: true, ctrlKey: false, altKey: false })

  it('given ⌘↓ and ⌘↑, when pressed, then the cursor jumps to the next and the previous group', () => {
    expect([press('ArrowDown'), press('ArrowUp')]).toEqual(['nextGroup', 'prevGroup'])
  })
})
