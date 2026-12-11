# 0002. Workflow visualization in the studio

Status: proposed · Date: 2026-12-11 · Task: AIW-31 (spike)

## Context
- The studio must show a workflow as a graph with live numbers: runs and time on steps, counts on arrows. Data will come from PostgreSQL (AIW-33).
- Candidates: Mermaid, LikeC4, Archify. The spike draws the `/do` skill (`~/.claude/skills/do/SKILL.md`: 7 steps, 2 branches, 2 loops back to step 3) in all three inside one React page (`ui/`).
- All three text models are generated from one file, `ui/src/workflow/do.json` (test data), by `ui/src/workflow/to*.ts`. 9 unit tests check that every number reaches every model.

## Comparison (facts from the spike; "not checked" = not seen running yet)

| | Mermaid 12.4.1 | LikeC4 1.61.1 | Archify 3.3.5 |
|---|---|---|---|
| Embed in React | npm `mermaid`; `mermaid.render()` → SVG string put in a `div` | npm `likec4`; Vite plugin + `ReactLikeC4` from `likec4:react` (React Flow) | Not on npm (npm `archify` is another project). CLI from a git clone (commit `528adc4`) → standalone HTML, 945 KB → `iframe` |
| Click on node | No React callback with `securityLevel: strict`; listeners on SVG `g.node` found by Mermaid's internal id format (fragile). Works in the browser (checked by the owner 2026-12-11) | `onNodeClick` / `onEdgeClick` on `ReactLikeC4` (`LikeC4View` has none: type error). Works in the browser (owner, 2026-12-11) | No `postMessage`. Nodes carry `data-node-id` = our ids; the same-origin iframe lets React listen for clicks inside it |
| Numbers on nodes and arrows | In text, rendered at runtime: new data → new render, no build | In the `.c4` DSL, compiled by the Vite plugin: new data → regenerate `.c4`. Runtime model building: not checked | In JSON IR, compiled by the CLI (3 s with its browser check): new data → rerun the CLI. Strict layout: at most 6 columns (0–5) in a workflow; a label wider than its node fails validation, so longer live labels can break a build |
| Text model | Mermaid text | LikeC4 DSL; `likec4 validate` → valid | Typed JSON IR with JSON Schema; `finalize` passed validate, deliver, check, browser-check |
| Diagram types | flowchart, sequence, state, class, ER, gantt, and more | C4 static views, dynamic views, deployment | architecture, workflow, sequence, dataflow, lifecycle, ERD, class, tree, timeline, waterfall |

Build: `vite build` with Mermaid and LikeC4 gives a 3.46 MB main chunk (0.98 MB gzip).

## Decision (proposed, pending the checks below)
1. **LikeC4** for the interactive graph in the studio: native React component, click API, validated text model. The owner preferred its look in the spike.
2. **Mermaid** for static diagrams in docs, Obsidian and GitHub; fallback in the studio if LikeC4 fails the browser check.
3. **Archify** not in the studio: no npm package, iframe only, a CLI run per data change, strict layout limits. Keep it as an agent skill for one-off pages.

## Checks before "accepted"
- Archify click through the iframe in the browser.
- LikeC4 with live data: regenerate `.c4` per request, or build the model at runtime.

## Consequences
- The studio needs Node 26 in CI for `ui/` (a `ui` job; `.github/**` is edited by the owner).
- The main chunk is large; split by tab later (dynamic `import()`).
