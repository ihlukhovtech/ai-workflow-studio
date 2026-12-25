import { useEffect, useRef, useState } from 'react'
import { layoutLikeC4Model } from 'likec4/layouts'
import type { LikeC4Model } from 'likec4/model'
import { Builder } from 'likec4/model/builder'
import { LikeC4ModelProvider, ReactLikeC4 } from 'likec4/react'
import type { Graph } from './graph.ts'

type Direction = 'TB' | 'LR'
type Built = { model: LikeC4Model.Layouted<any>; names: Map<string, string> }
/** Tight, so the blocks are larger. The arrows still have room for their numbers. */
const GAPS = { rank: 70, node: 30 }

/** Skill names hold ":", which LikeC4 ids do not allow, so the model gets n0, n1, … */
async function build(g: Graph, direction: Direction): Promise<Built> {
  const ids = new Map(g.nodes.map((n, i) => [n.id, `n${i}`]))
  // Ids are known only at run time, so the typed builder is used untyped here (ADR 0002).
  const spec = Builder.specification({ elements: { skill: { style: { shape: 'rectangle' } } } }) as any
  const model = spec
    .model(({ skill, rel }: any, _: any) =>
      _(
        ...g.nodes.map((n) => skill(ids.get(n.id), { title: n.title, description: n.text, style: { color: n.color, opacity: n.ghost ? 15 : 100, border: n.ghost ? 'dashed' : 'solid', size: 'sm', textSize: 'xl' } })),
        ...g.edges.map((e) => rel(ids.get(e.from), ids.get(e.to), { title: e.label, color: e.color, line: e.line })),
      ),
    )
    .views(({ view, $include, $autoLayout }: any, _: any) => _(view('live', _($include('*'), $autoLayout(direction, GAPS)))))
    .toLikeC4Model()
  return { model: await layoutLikeC4Model(model), names: new Map([...ids].map(([name, id]) => [id, name])) }
}

const scaleIn = (b: Built, box: { width: number; height: number }) => {
  const { width, height } = (b.model as any).view('live').$view.bounds
  return Math.min(box.width / width, box.height / height)
}

/** One direction for all the maps, so they can be compared: the one that draws the smaller map larger. */
async function buildAll(graphs: Graph[], box: { width: number; height: number }): Promise<Built[]> {
  const [tb, lr] = await Promise.all((['TB', 'LR'] as const).map((d) => Promise.all(graphs.map((g) => build(g, d)))))
  const worst = (all: Built[]) => Math.min(...all.map((b) => scaleIn(b, box)))
  return worst(tb) >= worst(lr) ? tb : lr
}

/** Two maps of one size, one under the other. */
export function MapPair({ maps, onSelect }: { maps: { title: string; note?: string; graph: Graph }[]; onSelect: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [built, setBuilt] = useState<{ key: string; all: Built[] } | null>(null)
  const [error, setError] = useState(false)
  const key = JSON.stringify(maps.map((m) => m.graph))

  // The map fits itself only when it is drawn, so a new width draws it again; steps of 40 px keep a drag cheap.
  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width / 40) * 40))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!width || !box.current) return
    let stale = false
    buildAll(JSON.parse(key) as Graph[], { width, height: box.current.clientHeight }).then(
      (all) => { if (!stale) { setBuilt({ key, all }); setError(false) } },
      (e: unknown) => { console.error(e); if (!stale) setError(true) },
    )
    return () => { stale = true }
  }, [key, width])

  return (
    <div className="wf-maps">
      {maps.map((m, i) => (
        <section key={m.title} aria-label={m.title}>
          <h2>{m.title}{m.note && <span>{m.note}</span>}</h2>
          <div className="wf-map" ref={i === 0 ? box : undefined}>
            {error ? <p className="st-msg bad">The map could not be drawn. The numbers are in Suggestions and in the list below.</p>
              : built?.all[i] ? (
                <LikeC4ModelProvider key={`${built.key}${width}`} likec4model={built.all[i].model}>
                  <ReactLikeC4
                    viewId={'live' as any}
                    pannable
                    zoomable
                    fitView
                    fitViewPadding="14px"
                    controls={false}
                    background="transparent"
                    colorScheme="dark"
                    onNodeClick={(node) => onSelect(built.all[i].names.get(String(node.id)) ?? '')}
                    style={{ width: '100%', height: '100%' }}
                  />
                </LikeC4ModelProvider>
              ) : <p className="muted wf-wait">Drawing the map…</p>}
          </div>
        </section>
      ))}
    </div>
  )
}
