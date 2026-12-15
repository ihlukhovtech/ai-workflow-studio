# 0002. Workflow visualization in the studio

Status: accepted · Date: 2026-12-11 · Task: AIW-31 (spike)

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

## Decision (option 2 of 3, chosen by the owner 2026-12-11: one tool per place)
1. **Studio graph: LikeC4.** Native React component, click API, validated text model. The owner preferred its look.
2. **Docs, Obsidian, README, GitHub: Mermaid.** These render it without a build.
3. **`/art` pages: inline SVG by default** (22 KB for both languages, no library, works online); **Archify as an option** for complex offline diagrams (one standalone HTML, about 1 MB, a CLI run of about 3 s).
4. **Archify not in the studio:** no npm package, iframe only, a CLI run per data change, strict layout limits.

Rejected: option 1 (LikeC4 + Mermaid only: plain diagrams in `/art`); option 3 (React Flow in the studio: own node look and layout code). Option 3 comes back if the check below fails.

Also compared in an offline page (not in this repo): React Flow 13.1.0, 0.54 MB, numbers change at runtime with no build.

## Checks before "accepted"
- Archify click through the iframe in the browser.
- LikeC4 with live data against React Flow, on real numbers from PostgreSQL (AIW-38, after AIW-33). If LikeC4 needs a rebuild per data change, move to option 3.

## Consequences
- The studio needs Node 26 in CI for `ui/` (a `ui` job; `.github/**` is edited by the owner).
- The main chunk is large; split by tab later (dynamic `import()`).

## Update 2026-12-15: live data check (AIW-38)

Decision, by the owner: **the studio graph stays on LikeC4 (option 2).** It shows new numbers with no rebuild, so the condition for option 3 is not met.

How it works: the page gets JSON from an API and builds the model in the browser with `Builder` (`likec4/model/builder`), lays it out with `layoutLikeC4Model` (`likec4/layouts`) and draws it with `LikeC4ModelProvider` and `ReactLikeC4` (`likec4/react`). No `.c4` file and no Vite plugin for this graph.

Limit set before measuring: no rebuild, and a median of at most 1 s both for a changed number and for a new arrow.

Time from the API answer to the new numbers on the screen, 20 updates per case, median / max:

| Graph, change | LikeC4 1.61.1 | React Flow (`@xyflow/react`) + dagre |
|---|---|---|
| Real numbers from PostgreSQL (6 nodes), number | 25 / 68 ms | 32 / 34 ms |
| Real numbers from PostgreSQL (6 nodes), new arrow | 19 / 29 ms | 29 / 36 ms |
| `/do`, test numbers (10 nodes), number | 18 / 65 ms | 32 / 32 ms |
| `/do`, test numbers (10 nodes), new arrow | 16 / 31 ms | 32 / 33 ms |
| First draw (5 runs) | 292 / 295 ms | 70 / 73 ms |
| Code of the tab with React, gzip | 1.83 MB | 0.12 MB |

Conditions: production build (`vite build`, `vite preview`), headless Chromium, Apple M1 Pro, local PostgreSQL. The real graph is how often one skill follows another in a session: the logs had no `/do` runs yet, so `/do` was checked with test numbers only. The spike code is not in `main`.

Both kept zoom and pan in all 80 updates. React Flow with dagre drew arrows through nodes; LikeC4 routed them around.

Known limits of LikeC4, accepted:
- The docs do not say that building a model in the browser is supported. An upgrade may break it.
- An arrow from an element to itself is an error, in the builder and in `.c4`. The spike showed repeats as text on the node.
- Nodes moved in 3 of 40 updates that changed only a number (likely because the text got wider; not proven). React Flow: 0 of 40.
- It is about 15 times heavier than React Flow.

For the first real graph: pin the exact `likec4` version, add a test that builds and lays out a model from JSON, keep nodes in place when only a number changes, and load the tab with a dynamic `import()`. Option 3 comes back if an upgrade breaks building in the browser.
