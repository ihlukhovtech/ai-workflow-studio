import { useEffect, useRef, useState } from 'react'
import { fmtAgo, fmtDate } from '../skills/format.ts'
import { keyAction } from '../skills/nav.ts'
import { Palette, type Command } from '../skills/Palette.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Panel } from '../ui/Panel.tsx'
import { errorShare, hookId, hookName, isBroken, type Hook, type HooksState } from './hooks.ts'

type Open = (h: Hook) => void

type Props = { state: HooksState | null; now: Date; menuOpen: boolean; onToggleMenu: () => void }

/** Hooks: the failing ones as cards, then every hook seen in the logs, details on the right. */
export function HooksScreen({ state, now, menuOpen, onToggleMenu }: Props) {
  const [hook, setHook] = useState<Hook | null>(null)
  const [palette, setPalette] = useState(false)
  const list = useRef<HTMLElement>(null)
  const hooks = state?.kind === 'list' ? state.hooks : []
  const broken = hooks.filter((h) => isBroken(h, now))

  // j / k move the focus between the lines, so Enter on a line is a plain button press. ⌘B is handled by the shell.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = keyAction(e)
      if (action === 'palette') {
        e.preventDefault()
        return setPalette((p) => !p)
      }
      if (palette) return
      if (action === 'close') setHook(null)
      if (action !== 'down' && action !== 'up') return
      e.preventDefault()
      const rows = [...(list.current?.querySelectorAll<HTMLElement>('.st-row') ?? [])]
      const next = rows.indexOf(document.activeElement as HTMLElement) + (action === 'down' ? 1 : -1)
      rows[Math.max(0, Math.min(rows.length - 1, next))]?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [palette])

  const commands: Command[] = [
    ...hooks.map((h) => ({ id: hookId(h), label: `Open ${hookName(h.command)} (${h.hookEvent})`, run: () => setHook(h) })),
    { id: 'menu', label: menuOpen ? 'Collapse menu' : 'Expand menu', keys: '⌘B', run: onToggleMenu },
  ]

  return (
    <div className="st-body">
      <header className="st-top">
        <h1>Hooks</h1>
        <span className="st-spacer" />
        <button className="st-cmd" onClick={() => setPalette(true)}>
          <Icon name="search" size={14} /> Commands <kbd>⌘K</kbd>
        </button>
      </header>
      <div className="st-main">
        <div className="st-content">
          {broken.length > 0 && (
            <section aria-label="What needs you">
              <h2 className="st-h2">Needs you <span>{broken.length}</span></h2>
              <div className="st-cards"><HookCards hooks={broken} now={now} onOpen={setHook} /></div>
            </section>
          )}
          <section ref={list} aria-label="All hooks">
            <h2 className="st-h2">All hooks {hooks.length > 0 && <span>{hooks.length}</span>}</h2>
            <HookList state={state} now={now} selected={hook} onOpen={setHook} />
          </section>
        </div>
        {hook && <Panel title={hookName(hook.command)} onClose={() => setHook(null)}><HookDetails h={hook} now={now} /></Panel>}
      </div>
      {palette && <Palette commands={commands} onClose={() => setPalette(false)} hint="Open a hook by name" />}
    </div>
  )
}

/** Cards for hooks that failed lately. */
function HookCards({ hooks, now, onOpen }: { hooks: Hook[]; now: Date; onOpen: Open }) {
  return hooks.map((h) => (
    <article key={hookId(h)} className="st-card failed">
      <div className="st-card-head">
        <Icon name="alert" />
        <span className="st-mono" title={h.command}>{hookName(h.command)}</span>
      </div>
      <p>
        {h.runs > 0 ? `${h.errors} of ${h.runs} runs failed` : `${h.errors} runs failed`}. Last error {fmtAgo(h.lastErrorAt!, now)}.
      </p>
      <div className="st-card-actions">
        <button onClick={() => onOpen(h)}>Open</button>
        <button disabled title="Needs the Workflow editor: next step of the MVP">Fix</button>
      </div>
    </article>
  ))
}

/** All hooks seen in the logs, the failing ones on top. */
function HookList({ state, now, selected, onOpen }: { state: HooksState | null; now: Date; selected: Hook | null; onOpen: Open }) {
  if (state === null) return <p className="muted">Loading hooks…</p>
  if (state.kind === 'error') return <div className="st-msg" role="alert"><b>Hooks did not load.</b> Restart the server: <code>./mvnw spring-boot:run</code></div>
  if (state.hooks.length === 0)
    return <div className="st-msg" role="status"><b>No hooks in the logs yet.</b> Load the logs: <code>./mvnw spring-boot:run -Dspring-boot.run.profiles=load</code></div>
  return (
    <>
      <p className="st-keys">j / k or ↓ / ↑ move · Enter opens a hook · Esc closes</p>
      <div className="st-list st-hooks" aria-label="Hooks">
        <div className="st-colhead" aria-hidden="true">
          <span>Hook</span><span>Starts on</span><span className="num">Runs</span><span className="num">Errors</span><span className="num">Blocks</span><span className="num">Median</span><span>Last seen</span>
        </div>
        {state.hooks.map((h) => (
          <button key={hookId(h)} className={`st-row ${isBroken(h, now) ? 'g-attention' : ''} ${selected && hookId(selected) === hookId(h) ? 'sel' : ''}`} onClick={() => onOpen(h)}>
            <span className="st-name"><span className="st-dot" /><span className="st-mono" title={h.command}>{hookName(h.command)}</span></span>
            <span className="muted">{h.hookEvent}</span>
            <span className="num" title={h.runs === 0 ? 'The logs hold no runs of a quiet hook' : undefined}>{h.runs || '–'}</span>
            <span className={`num ${h.errors ? 'bad' : 'muted'}`}>{h.errors || '–'}</span>
            <span className={`num ${h.blocks ? '' : 'muted'}`}>{h.blocks || '–'}</span>
            <span className="num muted">{h.medianMs === null ? '–' : `${h.medianMs} ms`}</span>
            <span className="muted">{fmtAgo(h.lastSeenAt, now)}</span>
          </button>
        ))}
      </div>
      <p className="st-notes">
        A block is not an error: stopping a call can be the hook's job. Runs are only those Claude Code writes down: a Stop hook always, another hook when it printed something. A hook that left no trace in the logs is not listed.
      </p>
    </>
  )
}

function HookDetails({ h, now }: { h: Hook; now: Date }) {
  const share = errorShare(h)
  return (
    <>
      <ol className="st-timeline">
        <li><b>Starts on</b><span>{h.hookEvent}</span></li>
        <li><b>Last seen</b><span>{fmtDate(h.lastSeenAt)} · {fmtAgo(h.lastSeenAt, now)}</span></li>
        <li><b>Runs in the logs</b><span>{h.runs === 0 ? 'none: a quiet hook leaves no run' : h.runs}{h.medianMs !== null && `, median ${h.medianMs} ms`}</span></li>
        <li className={h.errors ? 'bad' : ''}><b>Errors</b><span>{h.errors}{h.errors > 0 && share !== null && ` (${share}% of runs)`}{h.lastErrorAt && `, last ${fmtDate(h.lastErrorAt)}`}</span></li>
        <li><b>Blocks</b><span>{h.blocks}</span></li>
      </ol>
      {h.lastMessage && (
        <div className="st-why">
          <b>{h.errors ? 'Why it failed last time' : 'What it said when it blocked'}</b>
          <pre>{h.lastMessage}</pre>
        </div>
      )}
      <div className="st-why">
        <b>Command</b>
        <pre>{h.command}</pre>
      </div>
    </>
  )
}
