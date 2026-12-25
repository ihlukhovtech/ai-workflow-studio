import { useState } from 'react'
import type { Edit } from './edits.ts'

/** The draft, kept in the browser: which suggestions are picked and the owner's own edits. */
type Saved = { mode: 'one' | 'set'; picked: string[]; own: Edit[] }
const KEY = 'aiw.workflow.draft'
const EMPTY: Saved = { mode: 'set', picked: [], own: [] }

function read(): Saved {
  try {
    return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>) }
  } catch {
    return EMPTY
  }
}

export function useEdits(suggested: Edit[]) {
  const [saved, setSaved] = useState(read)
  const save = (patch: Partial<Saved>) => {
    const next = { ...saved, ...patch }
    localStorage.setItem(KEY, JSON.stringify(next))
    setSaved(next)
  }
  const all = [...saved.own, ...suggested]
  const only = (id: string) => (saved.mode === 'one' ? [id] : [...saved.picked, id])
  return {
    mode: saved.mode,
    all,
    // A suggestion can go away with a new period; its id stays saved and comes back with it.
    picked: all.filter((e) => saved.picked.includes(e.id)),
    setMode: (mode: Saved['mode']) => save({ mode, picked: mode === 'one' ? saved.picked.slice(-1) : saved.picked }),
    toggle: (id: string) => save({ picked: saved.picked.includes(id) ? saved.picked.filter((p) => p !== id) : only(id) }),
    add: (e: Edit) => save({ own: [...saved.own, e], picked: only(e.id) }),
    drop: (id: string) => save({ own: saved.own.filter((e) => e.id !== id), picked: saved.picked.filter((p) => p !== id) }),
  }
}
export type Edits = ReturnType<typeof useEdits>
