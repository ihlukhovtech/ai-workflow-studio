import { useEffect, useRef, useState } from 'react'

export type Command = { id: string; label: string; keys?: string; run: () => void }

/** ⌘K: type to find a command or a skill; ↓ / ↑ pick, Enter runs, Esc closes. */
export function Palette({ commands, onClose, hint = 'Filter, switch view or open a skill' }: { commands: Command[]; onClose: () => void; hint?: string }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const found = commands.filter((c) => c.label.toLowerCase().includes(q.toLowerCase())).slice(0, 8)
  const run = (c: Command | undefined) => {
    if (!c) return
    c.run()
    onClose()
  }
  return (
    <div className="st-overlay" onClick={onClose}>
      <div className="st-palette" role="dialog" aria-label="Commands" onClick={(e) => e.stopPropagation()}>
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setI(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setI(Math.min(i + 1, found.length - 1))
            else if (e.key === 'ArrowUp') setI(Math.max(i - 1, 0))
            else if (e.key === 'Enter') run(found[i])
            else if (e.key === 'Escape') onClose()
            else return
            e.preventDefault()
          }}
          placeholder={hint}
          aria-label="Command"
        />
        <ul>
          {found.map((c, n) => (
            <li key={c.id}>
              <button className={n === i ? 'on' : ''} onMouseEnter={() => setI(n)} onClick={() => run(c)}>
                {c.label} {c.keys && <kbd>{c.keys}</kbd>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
