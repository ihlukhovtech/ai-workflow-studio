import { describe, expect, it } from 'vitest'
import { errorShare, hookName, isBroken, loadHooks, type Hook } from './hooks.ts'

const NOW = new Date('2026-03-01T12:00:00Z')
const hook = (h: Partial<Hook>): Hook => ({
  hookEvent: 'PreToolUse', command: 'x', lastSeenAt: '2026-02-28T12:00:00Z', runs: 0, errors: 0, blocks: 0,
  medianMs: null, lastErrorAt: null, lastMessage: null, ...h,
})

describe('hookName', () => {
  it.each([
    ['python3 ~/.claude/hooks/guard.py', 'guard.py'],
    ['python3 "${CLAUDE_PROJECT_DIR}/.claude/hooks/filter.py"', 'filter.py'],
    ['"/opt/tools/notify" handle-hook', 'notify'],
    ['echo done', 'echo done'],
    ['unknown hook', 'unknown hook'],
  ])('%s → %s', (command, name) => expect(hookName(command)).toBe(name))
})

describe('isBroken', () => {
  it('an error in the last 30 days', () => expect(isBroken(hook({ lastErrorAt: '2026-02-20T12:00:00Z' }), NOW)).toBe(true))
  it('not an old error', () => expect(isBroken(hook({ lastErrorAt: '2026-01-01T12:00:00Z' }), NOW)).toBe(false))
  it('not a block', () => expect(isBroken(hook({ blocks: 30 }), NOW)).toBe(false))
})

describe('errorShare', () => {
  it('whole percent of the runs', () => expect(errorShare(hook({ runs: 814, errors: 142 }))).toBe(17))
  it('nothing to share without runs', () => expect(errorShare(hook({ errors: 1 }))).toBeNull())
})

describe('loadHooks', () => {
  it('gives the list', async () => expect(await loadHooks(async () => new Response('[]'))).toEqual({ kind: 'list', hooks: [] }))
  it('5xx is an error', async () => expect(await loadHooks(async () => new Response('', { status: 502 }))).toEqual({ kind: 'error' }))
  it('no answer is an error', async () => expect(await loadHooks(() => Promise.reject(new TypeError()))).toEqual({ kind: 'error' }))
})
