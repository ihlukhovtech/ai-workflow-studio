import type { Edit } from './edits.ts'
import { fmtMinutes, fmtTokens, plural, type Flow } from './flow.ts'

/**
 * Suggestions counted from the logs. No AI here: a rule finds a number that stands out and names the edit it asks for.
 * The thresholds are a first guess, to be moved once the owner has accepted or rejected some.
 */
export const RULES = {
  /** One failed call can be chance. */
  failedCalls: 2,
  /** An arrow used this often, and in this share of the visits to its second block, is one habit in two steps. */
  joinCount: 5,
  joinShare: 0.5,
  /** Fewer calls than this say nothing about a median. */
  enoughCalls: 5,
  /** One block that writes this share of all output tokens. */
  heavyShare: 0.25,
}

export function suggest(flow: Flow): Edit[] {
  const out: Edit[] = []
  for (const h of flow.hooks.filter((x) => x.failed > 0)) {
    out.push({
      id: `hook:${h.id}`, source: 'script', title: `Fix the hook ${h.id}`,
      fact: `${plural(h.failed, 'error')} in ${plural(h.calls, 'run')}, counted over all logs.`,
      how: 'A hook that fails does not do its job. The Hooks screen shows its last error.',
      ops: [{ op: 'change', block: h.id, text: 'stops failing' }],
    })
  }
  for (const b of flow.blocks.filter((x) => x.failed >= RULES.failedCalls)) {
    out.push({
      id: `failed:${b.id}`, source: 'script', title: `Fix ${b.id}`,
      fact: `${b.failed} of ${plural(b.byModel, 'call')} by Claude failed.`,
      how: 'Either the skill has a mistake, or only you may start it and Claude should not try.',
      ops: [{ op: 'change', block: b.id, text: 'stops failing' }],
    })
  }

  const joined = new Set<string>()
  for (const l of flow.links) {
    const second = flow.blocks.find((b) => b.id === l.to)!
    if (l.count < RULES.joinCount || l.count < second.visits * RULES.joinShare || joined.has(l.from) || joined.has(l.to)) continue
    joined.add(l.from).add(l.to)
    out.push({
      id: `join:${l.from}>${l.to}`, source: 'script', title: `Join ${l.to} into ${l.from}`,
      fact: `${l.count} of the ${plural(second.visits, 'time')} you came to ${l.to}, it was right after ${l.from}, ${fmtMinutes(l.gap ?? 0)} later (median).`,
      how: 'One command does both steps.',
      ops: [{ op: 'remove', block: l.to, into: [l.from], text: `goes into ${l.from}` }, { op: 'change', block: l.from, text: `also does ${l.to}` }],
    })
  }

  const usual = flow.blocks.filter((b) => b.calls >= RULES.enoughCalls)
  const total = flow.blocks.reduce((sum, b) => sum + b.tokens, 0)
  const deepest = [...usual].sort((a, b) => b.context - a.context)[0]
  for (const b of usual) {
    const facts = [
      b === deepest && usual.length > 1 && b.context > 0 && `The context grows by ${fmtTokens(b.context)} tokens per call (median), the most of all skills called ${RULES.enoughCalls} times or more.`,
      total > 0 && b.tokens >= total * RULES.heavyShare && `It wrote ${Math.round((b.tokens / total) * 100)}% of all output tokens.`,
    ].filter(Boolean)
    if (facts.length) out.push({
      id: `process:${b.id}`, source: 'script', title: `Give ${b.id} its own process`, fact: facts.join(' '),
      how: 'A subagent does the work and returns only the result, so the main session stays small.',
      ops: [{ op: 'process', block: b.id, text: 'runs in a subagent' }],
    })
  }
  return out
}
