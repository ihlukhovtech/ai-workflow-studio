import { useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { clampPanelWidth } from '../skills/format.ts'
import { Icon } from './Icon.tsx'

const PANEL_KEY = 'aiw.skills.panelWidth'

/** Details on the right; drag the left edge to resize, the width is remembered in the browser. */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const [width, setWidth] = useState(() => clampPanelWidth(Number(localStorage.getItem(PANEL_KEY))))
  const startDrag = (e: RPointerEvent<HTMLDivElement>) => {
    const x0 = e.clientX
    const w0 = width
    const widthAt = (ev: PointerEvent) => clampPanelWidth(w0 + x0 - ev.clientX)
    const onMove = (ev: PointerEvent) => setWidth(widthAt(ev))
    const onUp = (ev: PointerEvent) => {
      localStorage.setItem(PANEL_KEY, String(widthAt(ev)))
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }
  return (
    <aside className="st-panel" style={{ width }} aria-label={`Details of ${title}`}>
      <div className="st-grip" onPointerDown={startDrag} role="separator" aria-orientation="vertical" aria-label="Drag to resize the panel" title="Drag to resize" />
      <div className="st-panel-head">
        <span className="st-mono">{title}</span>
        <button className="st-icon" onClick={onClose} aria-label="Close details (Esc)"><Icon name="close" /></button>
      </div>
      {children}
    </aside>
  )
}
