import { useCallback, useState } from 'react'

/** A yes / no setting remembered in the browser, e.g. "menu open". */
export function useStoredFlag(key: string, initial: boolean): [boolean, () => void] {
  const [on, setOn] = useState(() => {
    const saved = localStorage.getItem(key)
    return saved === null ? initial : saved === '1'
  })
  const toggle = useCallback(
    () =>
      setOn((o) => {
        localStorage.setItem(key, o ? '0' : '1')
        return !o
      }),
    [key],
  )
  return [on, toggle]
}
