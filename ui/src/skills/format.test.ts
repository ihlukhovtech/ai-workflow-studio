import { describe, expect, it } from 'vitest'
import { clampPanelWidth, fmtAgo, PANEL_MAX, PANEL_MIN } from './format.ts'

const now = new Date('2026-12-18T12:00:00Z')
const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000).toISOString()

describe('"last call" in words', () => {
  it('given a call 3 hours ago, when shown, then it says today', () => {
    expect(fmtAgo(hoursAgo(3), now)).toBe('today')
  })

  it('given a call 30 hours ago, when shown, then it says yesterday', () => {
    expect(fmtAgo(hoursAgo(30), now)).toBe('yesterday')
  })

  it('given a call 40 days ago, when shown, then it says the number of days', () => {
    expect(fmtAgo(hoursAgo(40 * 24), now)).toBe('40 days ago')
  })
})

describe('right panel width while dragging its edge', () => {
  it('given a width inside the limits, when clamped, then it stays', () => {
    expect(clampPanelWidth(400)).toBe(400)
  })

  it('given a width below or above the limits, when clamped, then it stops at the limit', () => {
    expect([clampPanelWidth(100), clampPanelWidth(2000)]).toEqual([PANEL_MIN, PANEL_MAX])
  })

  it('given no saved width (NaN or 0), when clamped, then it falls back to the default 340', () => {
    expect([clampPanelWidth(Number.NaN), clampPanelWidth(0)]).toEqual([340, 340])
  })
})
