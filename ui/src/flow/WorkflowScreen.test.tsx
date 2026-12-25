// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SkillCall } from './flow.ts'
import type { Graph } from './graph.ts'
import { WorkflowScreen } from './WorkflowScreen.tsx'

/** Screen tests of "Workflow". LikeC4 needs a real browser, so here a map is a list of its blocks. */
vi.mock('./LiveGraph.tsx', () => ({
  MapPair: ({ maps, onSelect }: { maps: { title: string; graph: Graph }[]; onSelect: (id: string) => void }) => maps.map((m) => (
    <section key={m.title} aria-label={m.title}>
      {m.graph.nodes.map((n) => <button key={n.id} onClick={() => onSelect(n.id)}>{n.id}: {n.text}</button>)}
    </section>
  )),
}))

/** Five made-up sessions, plan and then review 10 minutes later, and one skill on its own. */
const call = (sessionId: string, skillName: string, calledAt: string, over: Partial<SkillCall> = {}): SkillCall =>
  ({ sessionId, skillName, calledAt, trigger: 'user', failed: false, outputTokens: 0, subagentOutputTokens: 0, contextGrowth: 0, activeSeconds: 0, ...over })
const CALLS = [
  ...[1, 2, 3, 4, 5].flatMap((n) => [
    call(`s${n}`, 'plan', '2026-01-10T10:00:00Z', { outputTokens: 2000, contextGrowth: 9000, activeSeconds: 300 }),
    call(`s${n}`, 'review', '2026-01-10T10:10:00Z', { outputTokens: 10 }),
  ]),
  call('z', 'lonely', '2026-01-10T12:00:00Z'),
]
const HOOKS = [{ hookEvent: 'Stop', command: 'python3 ~/hooks/filter.py', lastSeenAt: '2026-01-10T10:00:00Z', runs: 80, errors: 20, blocks: 0, medianMs: 1, lastErrorAt: null, lastMessage: null }]

async function open(calls: unknown = CALLS, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url === '/api/hooks' ? HOOKS : calls), { status })))
  const user = userEvent.setup()
  const view = render(<WorkflowScreen />)
  await vi.waitFor(() => { if (screen.queryByRole('status')) throw new Error('still loading') })
  return { user, ...view }
}
const map = (name: string) => within(screen.getByRole('region', { name })).queryAllByRole('button').map((b) => b.textContent)
const side = (name: string) => within(screen.getByRole('complementary', { name }))
const changes = () => screen.getByRole('region', { name: 'What changes in the draft' }).textContent

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('WORKFLOW-S1 see the workflow', () => {
  it('WORKFLOW-S1 blocks with their number, what is not on the map below, and no answer from the server', async () => {
    const { user, unmount } = await open()
    expect(map('Now')).toEqual(['plan: 5 calls\nlast 10 Jan', 'review: 5 calls\nlast 10 Jan'])
    expect(map('Draft')).toEqual(map('Now'))
    await user.click(screen.getByRole('button', { name: 'Tokens' }))
    expect(map('Now')[0]).toBe('plan: 10k tokens\nlast 10 Jan')
    expect(map('Not on the map')).toEqual(['lonely1 call', 'filter.py20 errors'])
    unmount()
    await open([], 502)
    expect(screen.getByRole('alert').textContent).toContain('scripts/dev.sh')
  })
  it('WORKFLOW-S1 says so when the logs hold no skill calls', async () => {
    await open([])
    expect(screen.getByText(/No skill calls in the logs yet/)).toBeTruthy()
  })
})

describe('WORKFLOW-S2 numbers of one block', () => {
  it('WORKFLOW-S2 a click on a block opens its numbers and its edits, even with the panel closed', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: /^Suggestions/ }))
    expect(screen.queryByRole('complementary')).toBeNull()
    await user.click(within(screen.getByRole('region', { name: 'Now' })).getByRole('button', { name: /^plan/ }))
    const card = side('plan')
    expect(card.getByText('+9k context')).toBeTruthy()
    expect(card.getByText('5 min active')).toBeTruthy()
    expect(card.getByText('After it: review (5×, 10 min)')).toBeTruthy()
    expect(card.getByRole('button', { name: /Join review into plan/ })).toBeTruthy()
    await user.click(card.getByRole('button', { name: 'All suggestions' }))
    expect(side('Suggestions').getByRole('button', { name: /Fix the hook filter.py/ })).toBeTruthy()
  })
})

describe('WORKFLOW-S3 pick suggestions', () => {
  it('WORKFLOW-S3 a picked edit changes the draft, not "Now", and stays after a reload', async () => {
    const { user, unmount } = await open()
    await user.click(side('Suggestions').getByRole('button', { name: /Join review into plan/ }))
    expect(map('Now')[1]).toBe('review: 5 calls\nlast 10 Jan')
    expect(map('Draft')[1]).toBe('review: 5 calls\ngoes into plan')
    await user.click(side('Suggestions').getByRole('button', { name: /Give plan its own process/ }))
    expect(changes()).toContain('2 edits touch plan')
    unmount()
    await open()
    expect(side('Suggestions').getAllByRole('button', { pressed: true }).map((b) => b.textContent).join()).toMatch(/Join review.*Give plan/)
  })
  it('WORKFLOW-S3 "One edit" keeps only the last pick', async () => {
    const { user } = await open()
    await user.click(side('Suggestions').getByRole('button', { name: 'One edit' }))
    await user.click(side('Suggestions').getByRole('button', { name: /Join review into plan/ }))
    await user.click(side('Suggestions').getByRole('button', { name: /Fix the hook/ }))
    expect(changes()).toContain('filter.py')
    expect(changes()).not.toContain('review')
  })
})

describe('WORKFLOW-S4 make my own edit', () => {
  it('WORKFLOW-S4 the form says what is missing, then the edit is in the draft and can be deleted', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Make my own edit' }))
    const form = side('My own edit')
    await user.click(form.getByRole('button', { name: 'Split' }))
    await user.click(form.getByRole('button', { name: 'Add to the draft' }))
    expect(form.getByRole('alert').textContent).toBe('Name two parts or more')
    await user.type(form.getByLabelText(/Names of the parts/), 'ask, decide')
    await user.click(form.getByRole('button', { name: 'Add to the draft' }))
    expect(map('Draft').map((t) => t?.split(':')[0])).toEqual(['plan', 'review', 'ask', 'decide'])
    await user.click(side('Suggestions').getByRole('button', { name: 'Delete my edit Split plan' }))
    expect(changes()).toContain('Nothing yet')
  })
  it('WORKFLOW-S4 the check of a draft is greyed out until Runs exists', async () => {
    await open()
    expect((screen.getByRole('button', { name: /Check the draft/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})
