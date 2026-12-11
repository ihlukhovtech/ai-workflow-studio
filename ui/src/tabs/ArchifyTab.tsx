import { useEffect, useState } from 'react'

const url = `${import.meta.env.BASE_URL}archify/do.html`

/**
 * Archify gives a standalone HTML page, so it is embedded with an iframe.
 * The page posts no messages. It is served from the same origin, so React listens
 * for clicks inside it and reads the node id from the `data-node-id` attribute.
 */
export function ArchifyTab({ onSelect }: { onSelect: (id: string) => void }) {
  const [exists, setExists] = useState<boolean | null>(null)

  useEffect(() => {
    // The dev server answers unknown paths with the studio page itself, so check the content.
    fetch(url)
      .then((r) => r.text())
      .then((html) => setExists(html.includes('data-node-id')))
      .catch(() => setExists(false))
  }, [])

  const wireClicks = (frame: HTMLIFrameElement) => {
    frame.contentDocument?.addEventListener('click', (e) => {
      const node = (e.target as Element).closest('[data-node-id]')
      const id = node?.getAttribute('data-node-id')
      if (id) onSelect(id)
    })
  }

  if (exists === null) return null
  if (!exists) {
    return <p style={{ padding: 16 }}>No public/archify/do.html yet. Run scripts/generate.ts with ARCHIFY_BIN set.</p>
  }
  return (
    <iframe
      title="Archify /do"
      src={url}
      onLoad={(e) => wireClicks(e.currentTarget)}
      style={{ width: '100%', height: '100%', border: 0 }}
    />
  )
}
