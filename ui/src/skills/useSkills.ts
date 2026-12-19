import { useEffect, useState } from 'react'
import { loadSkills, type ScreenState } from './screen.ts'

/** Loads /api/skills once; `now` is fixed when the app opens, so the 30-day border does not move. */
export function useSkills() {
  const [state, setState] = useState<ScreenState | null>(null)
  const [now] = useState(() => new Date())
  useEffect(() => {
    loadSkills().then(setState)
  }, [])
  return { state, now }
}
