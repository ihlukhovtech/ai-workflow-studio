import { describe, expect, it } from 'vitest'
import type { Hook } from '../hooks/hooks.ts'
import { draftOf, overlaps, ownEdit, ownProblem, type Edit, type Op } from './edits.ts'
import { flowOf, loadFlow, type Link, type SkillCall } from './flow.ts'
import { focusOf, graphOf, offMap } from './graph.ts'
import { suggest } from './suggest.ts'

const call = (sessionId: string, skillName: string, calledAt: string, over: Partial<SkillCall> = {}): SkillCall =>
  ({ sessionId, skillName, calledAt, trigger: 'user', failed: false, outputTokens: 0, subagentOutputTokens: 0, contextGrowth: 0, activeSeconds: 0, ...over })
const hook = (command: string, runs: number, errors: number, over: Partial<Hook> = {}): Hook =>
  ({ hookEvent: 'Stop', command, lastSeenAt: '2026-01-10T10:00:00Z', runs, errors, blocks: 0, medianMs: null, lastErrorAt: null, lastMessage: null, ...over })
const link = (from: string, to: string, count = 3): Link => ({ from, to, count, gap: 5 })
const edit = (id: string, ...ops: Op[]): Edit => ({ id, title: id, source: 'script', fact: '', how: '', ops })
const arrows = (d: ReturnType<typeof draftOf>) => d.links.map((l) => `${l.from}-${l.to} ${l.mark}`)
/** n sessions on one day, each: plan, then review 10 minutes later. */
const pairs = (n: number) => Array.from({ length: n }, (_, i) => [
  call(`s${i}`, 'plan', '2026-01-10T10:00:00Z', { contextGrowth: 900, outputTokens: 10 }),
  call(`s${i}`, 'review', '2026-01-10T10:10:00Z', { contextGrowth: 100, outputTokens: 1 }),
]).flat()

describe('flowOf', () => {
  it('counts a block: tokens with subagents in total, context and time as medians', () => {
    const f = flowOf([
      call('s', 'plan', '2026-01-10T10:00:00Z', { outputTokens: 100, subagentOutputTokens: 40, contextGrowth: 10, activeSeconds: 60 }),
      call('s', 'plan', '2026-01-10T10:02:00Z', { trigger: 'model', failed: true, outputTokens: 50, contextGrowth: 30, activeSeconds: 180 }),
      call('s', 'review', '2026-01-10T10:12:00Z'),
    ], [], 14)
    expect(f.blocks[0]).toMatchObject({ id: 'plan', calls: 2, byUser: 1, byModel: 1, failed: 1, tokens: 190, context: 20, time: 2, share: 1 })
    expect(f.blocks[0].daily).toHaveLength(14)
    expect(f.blocks[0].daily.at(-1)).toBe(2)
  })
  it('an arrow is a step to another skill in one session; a repeat is not an arrow', () => {
    const f = flowOf([call('s', 'plan', '2026-01-10T10:00:00Z'), call('s', 'plan', '2026-01-10T10:02:00Z'), call('s', 'review', '2026-01-10T10:12:00Z'), call('t', 'plan', '2026-01-10T10:13:00Z')], [], 14)
    expect(f.links).toEqual([{ from: 'plan', to: 'review', count: 1, gap: 10 }])
  })
  it('the period ends on the last day with a call; 0 days takes all logs', () => {
    const calls = [call('old', 'plan', '2025-12-01T12:00:00Z'), call('new', 'review', '2026-01-10T12:00:00Z')]
    expect(flowOf(calls, [], 7).blocks.map((b) => b.id)).toEqual(['review'])
    expect(flowOf(calls, [], 0)).toMatchObject({ sessions: 2 })
    expect(flowOf(calls, [], 0).blocks[0].daily).toHaveLength(41)
  })
  it('a session that crosses midnight stays whole and every call is on a bar', () => {
    const f = flowOf([call('s', 'plan', new Date(2026, 0, 10, 23, 50).toISOString()), call('s', 'plan', new Date(2026, 0, 11, 0, 10).toISOString())], [], 7)
    expect(f.blocks[0].daily.reduce((a, b) => a + b)).toBe(2)
  })
  it('one script on two events is one hook block', () => {
    const f = flowOf(pairs(1), [hook('python3 ~/h/a.py', 10, 1), hook('python3 ~/h/a.py', 5, 2, { hookEvent: 'PreToolUse' })], 7)
    expect(f.hooks).toHaveLength(1)
    expect(f.hooks[0]).toMatchObject({ id: 'a.py', kind: 'hook', calls: 15, failed: 3 })
  })
})

describe('loadFlow', () => {
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  it('tells data, empty logs and a silent server apart', async () => {
    expect((await loadFlow(async (u) => answer(u === '/api/hooks' ? [] : pairs(1)))).kind).toBe('data')
    expect((await loadFlow(async () => answer([]))).kind).toBe('empty')
    expect((await loadFlow(async (u) => answer([], u === '/api/hooks' ? 502 : 200))).kind).toBe('error')
    expect((await loadFlow(async () => { throw new TypeError('down') })).kind).toBe('error')
  })
})

describe('draftOf', () => {
  it('removes a block and gives its arrows to the block that takes over', () => {
    const d = draftOf(['a', 'b', 'c'], [link('a', 'b'), link('b', 'c')], [edit('1', { op: 'remove', block: 'b', into: ['a'], text: 'goes into a' })])
    expect(d.nodes[1]).toEqual({ id: 'b', mark: 'remove', note: 'goes into a' })
    expect(arrows(d)).toEqual(['a-b remove', 'b-c remove', 'a-c add'])
    expect(d.links.at(-1)!.count).toBe(3)
  })
  it('splits a block into a chain and keeps a part that already exists', () => {
    const d = draftOf(['x', 'do', 'ask', 'y'], [link('x', 'do'), link('do', 'y')], [edit('1', { op: 'split', block: 'do', parts: ['ask', 'plan'] })])
    expect(d.nodes.map((n) => `${n.id} ${n.mark}`)).toEqual(['x same', 'do remove', 'ask change', 'y same', 'plan add'])
    expect(arrows(d).filter((l) => l.endsWith('add'))).toEqual(['ask-plan add', 'x-ask add', 'plan-y add'])
  })
  it('a removal wins over another edit of the same block, in any order', () => {
    const ops: Op[] = [{ op: 'remove', block: 'a', into: [], text: 'gone' }, { op: 'change', block: 'a', text: 'x' }]
    for (const order of [ops, [...ops].reverse()]) expect(draftOf(['a'], [], [edit('1', ...order)]).nodes[0].mark).toBe('remove')
  })
  it('names the blocks that two edits touch', () => {
    const change = (id: string) => edit(id, { op: 'change', block: 'a', text: '' })
    expect(overlaps([change('1'), change('2')])).toEqual([{ block: 'a', titles: ['1', '2'] }])
    expect(overlaps([change('1')])).toEqual([])
  })
})

describe('own edit', () => {
  it('says what is missing', () => {
    const blocks = ['plan', 'review']
    expect(ownProblem('change', 'plan', '', '', blocks)).toBe('Say it in a few words')
    expect(ownProblem('add', 'plan', 'x', '', blocks)).toBe('plan is already in the workflow')
    expect(ownProblem('remove', 'plan', '', 'nope', blocks)).toBe('There is no block nope')
    expect(ownProblem('remove', 'plan', '', 'plan', blocks)).toBe('A block cannot take over from itself')
    expect(ownProblem('split', 'plan', '', 'one', blocks)).toBe('Name two parts or more')
    expect(ownProblem('split', 'plan', '', 'plan, two', blocks)).toBe('Give the parts other names than the block')
    expect(ownProblem('remove', 'plan', '', '', blocks)).toBeNull()
  })
  it('turns the form into an edit', () => {
    expect(ownEdit('o', 'remove', 'plan', '', 'review')).toMatchObject({ title: 'Remove plan', source: 'my edit', ops: [{ op: 'remove', into: ['review'], text: 'goes into review' }] })
    expect(ownEdit('o', 'split', 'plan', '', 'a, b,a').ops).toEqual([{ op: 'split', block: 'plan', parts: ['a', 'b'] }])
  })
})

describe('suggest', () => {
  const titles = (f: Parameters<typeof suggest>[0]) => suggest(f).map((e) => e.title)
  it('joins two skills that go together, and moves out the one that fills the context', () => {
    expect(titles(flowOf(pairs(5), [], 7))).toEqual(['Join review into plan', 'Give plan its own process'])
    expect(suggest(flowOf(pairs(5), [], 7))[0].fact).toBe('5 of the 5 times you came to review, it was right after plan, 10 min later (median).')
  })
  it('says nothing about a few calls', () => expect(titles(flowOf(pairs(4), [], 7))).toEqual([]))
  it('does not join a skill that is mostly called on its own', () => {
    const alone = Array.from({ length: 6 }, (_, i) => call(`x${i}`, 'review', '2026-01-10T11:00:00Z'))
    expect(titles(flowOf([...pairs(5), ...alone], [], 7))).not.toContain('Join review into plan')
  })
  it('repeats in a row do not hide a pair', () => {
    const repeats = pairs(5).filter((c) => c.skillName === 'review').flatMap((c) => [1, 2].map((m) => ({ ...c, calledAt: `2026-01-10T10:1${m}:00Z` })))
    const f = flowOf([...pairs(5), ...repeats], [], 7)
    expect(f.blocks.find((b) => b.id === 'review')).toMatchObject({ calls: 15, visits: 5 })
    expect(titles(f)).toContain('Join review into plan')
  })
  it('puts what fails first; one failed call can be chance', () => {
    const failed = (s: string) => call(s, 'plan', '2026-01-10T10:00:00Z', { trigger: 'model', failed: true })
    expect(titles(flowOf([failed('s')], [], 7))).toEqual([])
    const calls = [failed('s'), failed('t')]
    expect(titles(flowOf(calls, [hook('~/h/a.py', 10, 2), hook('~/h/b.py', 10, 0)], 7))).toEqual(['Fix the hook a.py', 'Fix plan'])
  })
})

describe('graph', () => {
  const blocks = (n: number) => flowOf([...pairs(n), call('z', 'lonely', '2026-01-10T10:00:00Z')], [], 7)
  const none = (f: ReturnType<typeof blocks>) => draftOf(f.blocks.map((b) => b.id), f.links, [])
  it('draws blocks with arrows and lists the others', () => {
    const f = blocks(2)
    expect(graphOf(f, none(f), 'calls', 'count', null)).toMatchObject({ nodes: [{ id: 'plan', text: '2 calls\nlast 10 Jan' }, { id: 'review' }], edges: [{ label: '2×' }] })
    expect(graphOf(f, none(f), 'calls', 'gap', null).edges[0].label).toBe('10 min')
    expect(offMap(f)).toEqual(['lonely'])
  })
  it('keeps arrows used once when there are no others', () => expect(graphOf(blocks(1), none(blocks(1)), 'calls', 'count', null).edges).toHaveLength(1))
  it('focus is what changes and its neighbours', () => {
    const f = blocks(2)
    expect(focusOf(f, none(f))).toBeNull()
    const d = draftOf(f.blocks.map((b) => b.id), f.links, [edit('1', { op: 'change', block: 'review', text: 'x' })])
    expect([...focusOf(f, d)!].sort()).toEqual(['plan', 'review'])
  })
})
