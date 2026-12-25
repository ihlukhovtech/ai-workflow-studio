import { hookName, type Hook } from '../hooks/hooks.ts'

/** The Workflow screen, pure logic: skill calls and hooks → blocks and arrows of one period. */

/** One item of GET /api/skill-calls (SKILLS-API-6 in docs/specs/skills.md). */
export type SkillCall = {
  sessionId: string
  skillName: string
  trigger: 'user' | 'model'
  calledAt: string
  failed: boolean
  outputTokens: number
  subagentOutputTokens: number
  contextGrowth: number
  activeSeconds: number
}

export type Metric = 'calls' | 'tokens' | 'context' | 'time'
export type Block = {
  id: string
  kind: 'skill' | 'hook'
  /** Calls of a skill, runs of a hook. */
  calls: number
  /** Calls without repeats in a row: how many times you came to this block. */
  visits: number
  byUser: number
  byModel: number
  failed: number
  /** Share of sessions of the period with this skill, 0…1. */
  share: number
  /** Output tokens in the whole period, subagents included. */
  tokens: number
  /** Medians per call: context growth in tokens, active time in minutes. */
  context: number
  time: number
  /** Calls on each day of the period. */
  daily: number[]
  lastAt: string | null
}
/** `gap`: median minutes from one call to the next; null for an arrow that is only planned. */
export type Link = { from: string; to: string; count: number; gap: number | null }
/** Whole local days, both ends included. */
export type Period = { from: number; to: number }
export type Flow = { sessions: number; period: Period; blocks: Block[]; hooks: Block[]; links: Link[] }
/** 0 days: everything the logs hold. */
export type Days = 7 | 14 | 0

export type FlowState = { kind: 'data'; calls: SkillCall[]; hooks: Hook[] } | { kind: 'empty' } | { kind: 'error' }

const get = (url: string) => fetch(url)

/** Any answer that is not 2xx counts as "does not answer": the Vite proxy gives 5xx when the backend is down. */
export async function loadFlow(fetchFn: (url: string) => Promise<Response> = get): Promise<FlowState> {
  try {
    const answers = await Promise.all(['/api/skill-calls', '/api/hooks'].map(fetchFn))
    if (answers.some((a) => !a.ok)) return { kind: 'error' }
    const [calls, hooks] = (await Promise.all(answers.map((a) => a.json()))) as [SkillCall[], Hook[]]
    return calls.length === 0 ? { kind: 'empty' } : { kind: 'data', calls, hooks }
  } catch {
    return { kind: 'error' }
  }
}

const DAY = 86_400_000
/** Number of the local day, so days can be subtracted. */
export const dayOf = (iso: string) => {
  const d = new Date(iso)
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY)
}
export const fmtDay = (day: number) => new Date(day * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

type Session = { day: number; calls: SkillCall[] }
/** A session belongs to the day of its first call, so the border of a period never cuts it in two. */
function toSessions(calls: SkillCall[]): Session[] {
  const byId = new Map<string, SkillCall[]>()
  for (const c of [...calls].sort((a, b) => Date.parse(a.calledAt) - Date.parse(b.calledAt))) {
    const own = byId.get(c.sessionId)
    if (own) own.push(c)
    else byId.set(c.sessionId, [c])
  }
  return [...byId.values()].map((own) => ({ day: dayOf(own[0].calledAt), calls: own }))
}

/** The period ends on the last day with a call, not today: old logs still give a map. */
export function flowOf(calls: SkillCall[], hooks: Hook[], days: Days): Flow {
  const all = toSessions(calls)
  const to = all.length ? Math.max(...all.map((s) => s.day)) : 0
  const from = days ? to - days + 1 : all.length ? Math.min(...all.map((s) => s.day)) : 0
  const sessions = all.filter((s) => s.day >= from)

  const bySkill = new Map<string, SkillCall[]>()
  const usedIn = new Map<string, number>()
  const visits = new Map<string, number>()
  const gaps = new Map<string, { from: string; to: string; minutes: number[] }>()
  for (const s of sessions) {
    s.calls.forEach((c, i) => {
      bySkill.set(c.skillName, [...(bySkill.get(c.skillName) ?? []), c])
      if (s.calls[i - 1]?.skillName !== c.skillName) visits.set(c.skillName, (visits.get(c.skillName) ?? 0) + 1)
    })
    for (const name of new Set(s.calls.map((c) => c.skillName))) usedIn.set(name, (usedIn.get(name) ?? 0) + 1)
    s.calls.slice(1).forEach((c, i) => {
      const before = s.calls[i]
      // The same skill twice in a row is a repeat, not a step to another block.
      if (before.skillName === c.skillName) return
      const key = JSON.stringify([before.skillName, c.skillName])
      const gap = gaps.get(key) ?? { from: before.skillName, to: c.skillName, minutes: [] }
      gap.minutes.push((Date.parse(c.calledAt) - Date.parse(before.calledAt)) / 60_000)
      gaps.set(key, gap)
    })
  }

  const blocks = [...bySkill].map(([id, own]): Block => {
    const daily = Array.from({ length: to - from + 1 }, () => 0)
    // A session that runs past midnight has calls after its own day; the last bar takes them.
    for (const c of own) daily[Math.min(dayOf(c.calledAt), to) - from]++
    return {
      id, kind: 'skill', calls: own.length, visits: visits.get(id)!,
      byUser: own.filter((c) => c.trigger === 'user').length,
      byModel: own.filter((c) => c.trigger === 'model').length,
      failed: own.filter((c) => c.failed).length,
      share: usedIn.get(id)! / sessions.length,
      tokens: own.reduce((sum, c) => sum + c.outputTokens + c.subagentOutputTokens, 0),
      context: median(own.map((c) => c.contextGrowth)),
      time: median(own.map((c) => c.activeSeconds)) / 60,
      daily, lastAt: own.at(-1)!.calledAt,
    }
  })
  return {
    sessions: sessions.length,
    period: { from, to },
    blocks: blocks.sort((a, b) => b.calls - a.calls || a.id.localeCompare(b.id)),
    hooks: hookBlocks(hooks),
    links: [...gaps.values()]
      .map((g) => ({ from: g.from, to: g.to, count: g.minutes.length, gap: median(g.minutes) }))
      .sort((a, b) => b.count - a.count || a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
  }
}

/** One block per script: the same script on two events is one thing to change. /api/hooks has no periods, so these are all logs. */
function hookBlocks(hooks: Hook[]): Block[] {
  const byName = new Map<string, Block>()
  for (const h of hooks) {
    const id = hookName(h.command)
    const b = byName.get(id) ?? { id, kind: 'hook', calls: 0, visits: 0, byUser: 0, byModel: 0, failed: 0, share: 0, tokens: 0, context: 0, time: 0, daily: [], lastAt: null }
    b.calls += h.runs
    b.failed += h.errors
    if (!b.lastAt || h.lastSeenAt > b.lastAt) b.lastAt = h.lastSeenAt
    byName.set(id, b)
  }
  return [...byName.values()].sort((a, b) => b.failed - a.failed || b.calls - a.calls || a.id.localeCompare(b.id))
}

export const METRICS: { id: Metric; label: string; hint: string }[] = [
  { id: 'calls', label: 'Calls', hint: 'How often it is called' },
  { id: 'tokens', label: 'Tokens', hint: 'Output tokens in the whole period, subagents included' },
  { id: 'context', label: 'Context', hint: 'How much the context grows per call (median)' },
  { id: 'time', label: 'Time', hint: 'Active time per call (median)' },
]
export const valueOf = (b: Block, m: Metric) => (m === 'calls' ? b.calls : m === 'tokens' ? b.tokens : m === 'context' ? b.context : b.time)

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
export const fmtTokens = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)))
export const fmtMinutes = (m: number) => (m >= 90 ? `${(m / 60).toFixed(1)} h` : m > 0 && m < 1 ? '<1 min' : `${Math.round(m)} min`)
export const fmtValue = (b: Block, m: Metric) =>
  m === 'calls' ? plural(b.calls, 'call') : m === 'tokens' ? `${fmtTokens(b.tokens)} tokens` : m === 'context' ? `+${fmtTokens(b.context)} context` : `${fmtMinutes(b.time)} active`
