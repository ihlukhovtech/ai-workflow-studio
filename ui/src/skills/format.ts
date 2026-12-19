import { daysAgo } from './model.ts'

export function fmtAgo(iso: string, now: Date): string {
  const d = daysAgo(iso, now)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export const PANEL_MIN = 280
export const PANEL_MAX = 720
const PANEL_DEFAULT = 340

/** The right panel stays between 280 and 720 px; a missing saved width (NaN or 0) means the default. */
export function clampPanelWidth(w: number): number {
  if (!w) return PANEL_DEFAULT
  return Math.max(PANEL_MIN, Math.min(PANEL_MAX, w))
}
