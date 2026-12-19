# 0003. End-to-end tests on Playwright TypeScript, API tests on Java

Status: accepted · Date: 2026-12-19 · Task: AIW-62

## Context
- `AGENTS.md` ("Test levels") said "E2E: Playwright for Java" from the start. No e2e test existed, and `pom.xml` had no Playwright.
- The first e2e test drives the UI in `ui/` (React, Vite, TypeScript). Its screen tests already use Vitest and React Testing Library, and find elements by role and text.
- The switch to TypeScript was made by the owner on 2026-12-19, before AIW-62 started. The reasons were not written down then. This ADR records them after the fact; the owner accepted them on 2026-12-19.
- `scripts/spec_check.py` links spec IDs only to Java `@Tag`s (`AGENTS.md`, "Module specs").

## Decision
1. **E2E: Playwright TypeScript in `ui/e2e/`** (`npm run e2e`), on the real backend and PostgreSQL with made-up logs (`ui/e2e/README.md`).
2. **API, SQL and Flyway stay on Java:** Spring slice tests and Testcontainers, run by `./mvnw verify`.
3. **No Playwright for Java** for now.

Why TypeScript:
- The test lives next to the code it drives: one toolchain (`npm`), the same role and text locators as the screen tests.
- `@playwright/test`, the runner with server start-up (`webServer`), retries, traces and HTML reports, exists only for JavaScript and TypeScript. Playwright for Java is a library: the same would be built by hand on JUnit.
- Measured in AIW-62: 16 tests in 14 s from a cold local start; the `e2e` CI job takes about 1.5 min (PR #17).

## Consequences
- `spec_check.py` does not see e2e tests. They carry scenario IDs (`SKILLS-S1`…) in their names, as the screen tests do.
- The CI job `e2e` needs Java, Node, a browser and a PostgreSQL service.
- Playwright for Java comes back only if a flow has to be driven from Java code, or for practice in the Java stack: a new ADR then.
