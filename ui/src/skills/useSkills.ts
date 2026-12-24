import { useEffect, useState } from 'react'
import { loadHooks, type HooksState } from '../hooks/hooks.ts'
import { loadSkills, type ScreenState } from './screen.ts'

/** Loads /api/skills and /api/hooks once; `now` is fixed when the app opens, so the 30-day border does not move. */
export function useSkills() {
  const [state, setState] = useState<ScreenState | null>(null)
  const [hooks, setHooks] = useState<HooksState | null>(null)
  const [now] = useState(() => new Date())
  useEffect(() => {
    loadSkills().then(setState)
    loadHooks().then(setHooks)
  }, [])
  return { state, hooks, now }
}
