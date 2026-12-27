# End-to-end tests

Playwright TypeScript (`AGENTS.md`, "Test levels"). The real UI, API and PostgreSQL together.

| File | What it shows |
|---|---|
| `main-path.spec.ts` | The key path of slice 1: open the studio → "With failures" → a skill's details (SKILLS-S1, S3, S6) |
| `workflow.spec.ts` | The Workflow screen: the maps are drawn, a click on a block opens its numbers, an edit changes the draft and not "Now" (WORKFLOW-S1, S2, S3) |
| `hooks.spec.ts` | The Hooks screen: a hook from the logs has its runs, errors, blocks and median; a click shows why it failed and its command (HOOKS-S1, S2) |
| `diagrams.spec.ts` | Every Mermaid block in `docs/scenarios/` is drawn by the Mermaid of `ui/` in a browser |
| `fixtures/logs/` | Made-up session logs in the shape of `LogLines.java`; hook lines in the shape of `HookCatalogTest.java`. No real session data |
| `backend.sh` | Loads the logs (profile `load`) into `studio_e2e`, then serves the API on :8081 |
| `mermaid.html` | A blank page with Mermaid, for `diagrams.spec.ts`. Not in the production build |

## Run locally

```sh
cd ui
npx playwright install chromium   # once
npm run e2e
```

It needs PostgreSQL on `localhost:5432`; `backend.sh` creates the database `studio_e2e` if it is missing.
Ports 8081 (API) and 5174 (Vite), so a studio already running on :8080 / :5173 with real logs is not touched.
A server already on 8081 or 5174 is reused: stop it if it is not this one.

All calls in the logs are in January 2026: every skill without failures is "No calls for 30+ days" on any run date.
