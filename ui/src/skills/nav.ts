import type { Skill } from './filters.ts'
import type { Group, GroupKey } from './model.ts'

/** One stop of the list cursor: a group header or a skill row. */
export type NavItem = { kind: 'group'; key: GroupKey; size: number } | { kind: 'skill'; key: GroupKey; skill: Skill }

/** Headers always show, so the cursor can stand on a folded or empty group and Enter can open it. */
export function buildItems(groups: Group[], folded: Partial<Record<GroupKey, boolean>>): NavItem[] {
  return groups.flatMap((g) => [
    { kind: 'group' as const, key: g.key, size: g.skills.length },
    ...(folded[g.key] ? [] : g.skills.map((skill) => ({ kind: 'skill' as const, key: g.key, skill }))),
  ])
}

/** j / k: one step, held at both ends. */
export function move(items: NavItem[], cursor: number, delta: 1 | -1): number {
  return Math.max(0, Math.min(items.length - 1, cursor + delta))
}

/** ⌘J / ⌘↓ and ⌘↑: to the next header, or back to the header before the cursor; stays when there is none. */
export function jumpGroup(items: NavItem[], cursor: number, dir: 1 | -1): number {
  for (let i = cursor + dir; i >= 0 && i < items.length; i += dir) if (items[i].kind === 'group') return i
  return cursor
}

export type KeyAction = 'down' | 'up' | 'nextGroup' | 'prevGroup' | 'enter' | 'close' | 'palette' | 'menu'
type Key = { code: string; key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean }

/**
 * Reads the physical key (`code`), not the typed letter (`key`): with the Russian layout the J key types "о",
 * and j / k must still work. ⌘K is the palette, so the jump back to a group is ⌘↑.
 */
export function keyAction(e: Key): KeyAction | null {
  const meta = e.metaKey || e.ctrlKey
  if (e.altKey) return null
  return (meta ? WITH_META : PLAIN)[e.code] ?? null
}

const WITH_META: Record<string, KeyAction> = { KeyK: 'palette', KeyB: 'menu', KeyJ: 'nextGroup', ArrowDown: 'nextGroup', ArrowUp: 'prevGroup' }
const PLAIN: Record<string, KeyAction> = { KeyJ: 'down', ArrowDown: 'down', KeyK: 'up', ArrowUp: 'up', Enter: 'enter', Escape: 'close' }
