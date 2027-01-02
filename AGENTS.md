# AGENTS.md

Rules for agents and people. `CLAUDE.md` only points here.

## Project
A graph of my own AI workflows: which steps run, what they cost, why they exist.
Status: CI, a health endpoint and the workflow view (`ui/`) exist. First module with a spec: the JSONL parser.
Stack (planned): Java 25, Spring Boot 4, Spring AI, `./mvnw`, PostgreSQL + pgvector + Flyway, React + Vite, Testcontainers.

## Commands
Verify: `./mvnw verify` (Java) and `cd ui && npm test && npm run build` (UI). CI runs both on every PR.
E2E: `cd ui && npm run e2e` (needs a local PostgreSQL; see `ui/e2e/README.md`). CI runs it on every PR.
Spec check, after verify: `python3 scripts/spec_check.py`. Its tests: `python3 -m unittest discover -s scripts`.
Once per clone: `git config core.hooksPath .githooks` (secret scan with gitleaks before each commit).

## Which source wins
Task spec → this file → `docs/adr/` → `docs/specs/` → code.

## Docs
- `docs/specs/README.md` is the map. Every spec is reachable from it by a markdown link.
- Each spec starts with `Status:` (`as-built` | `plan` | `reference`) and `Checked: <date>`. A date only, no commit sha: squash merges drop it.
- A finished plan is removed; what stays true moves into the `as-built` spec of the module.
- `docs/adr/` is append-only: context → decision → consequences.
- Bug or flow change in `ui/`: first read the `docs/scenarios/` file whose `Code:` matches, then the code. Update its scenarios, diagrams and stamp in the same PR (`docs/scenarios/README.md`).

## Module specs
Before you change a file, find its module in `docs/specs/README.md` by the path masks and read that spec.
In the same PR, update the spec if behaviour changed; follow "What goes into a spec" in `docs/specs/TEMPLATE.md`.

- A spec says what is true now; the ADR says why. Link, do not copy.
- Checkable statements have IDs with a module prefix: `PARSER-INV-1`, `JSONL-PARSER-INV-1`. Capital letters, digits and dashes; the number has no leading zero. IDs are never reused.
- A test proves a statement by carrying its ID: `@Tag("PARSER-INV-1")` in JUnit 5. Only Java modules for now, and only a literal string: `spec-check` does not see a constant or `@Tag(value = …)`.
- `spec-check` sees only files known to git: run `git add` on new files before a local check.
- Every PR description has one line: `spec: updated` or `spec: n/a <reason>`.
- CI (`spec-check`) fails when: an ID has no test or a tag has no ID; an ID is malformed; a spec has no row in the map (`plan` and `reference` need none); `target/` is committed; an ID has no passed test in `target/allure-results`; a mask matches no file; a module has no rules file; a rules file's frontmatter does not parse; a spec contains a task number (`AIW-…`); the PR has no `spec:` line. It also reports commits in the module since `Checked`.
- `.claude/rules/<module>.md` loads the spec in Claude Code only. Other agents rely on the first two lines of this section.

## Test levels
From the bottom up. Write each test at the lowest level that still shows the behaviour.

| Level | Tool | Use for |
|---|---|---|
| Unit | JUnit 5, AssertJ | Logic in one class. Mock only external systems, never own modules |
| Spring slice | `@WebMvcTest`, `@DataJpaTest` | One layer with Spring wiring |
| Integration | Testcontainers (PostgreSQL) | SQL, Flyway, transactions. No H2 |
| Contract | JSON Schema (`agent.runs`), REST shape tests | Every API or message another side reads |
| E2E | Playwright TypeScript in `ui/e2e/` (`npm run e2e`, ADR 0003) | One key user path per slice, from slice 1, on the real backend and PostgreSQL |
| Property | jqwik | Parsers with many input shapes (JSONL parser first) |
| Mutation | PIT | Do tests catch bugs? Report only until 2027-01-09, then a threshold (ADR) |

An acceptance criterion (`AC1`…) gets its test at API or integration level. Logic below it gets unit tests.

## Verification by change type
The check matches the change. `verify.sh` is `~/.claude/ticket-tools/verify.sh`; `--no-revert` skips "the new test fails without the change".

| Change | Skill | Minimum check | `verify.sh` |
|---|---|---|---|
| New feature | `/ticket-greenfield` | One test per AC (API/integration), red first. Unit tests for logic. A shape test for each new endpoint or message | full |
| Extension | `/ticket-change` | Characterization tests before the change. AC tests. Contract tests on Testcontainers for touched APIs and SQL | full |
| Bug fix | `/ticket-fix` | A test that shows the bug at the lowest level, red before the fix | full |
| DB migration | `/ticket-migration` | Flyway on Testcontainers. One scenario per data mapping rule | full |
| Library upgrade, rename | `/ticket-migration` | Whole suite green. Tests change only in syntax, assertions stay equivalent | `--no-revert` |
| Refactor, same behaviour | `/do` | Existing tests green. No new tests needed | `--no-revert` |
| Docs | — | Links work, spec map updated | — |
| CI, build | — | PR green. CI file changes show as a warning in the PR summary | — |

## Task key
Every PR belongs to a Jira task. Jira links code to the task by the key.
- PR title starts with the key: `AIW-28 Short summary`. CI (`pr-title`) fails without it.
- Branch name carries the key: `feature/AIW-28-short-name`.
- No task for the change? Ask the owner before opening the PR.

## Protected tests
- A change to an existing test asks the owner first (`.claude/hooks/protect-tests.py`). New test files are free.
- The agent cannot edit `.claude/**`, `scripts/tamper_check.py`, or merge, review or label PRs (`.claude/settings.json`).
- The agent may edit `.github/**`. `tamper-check` lists changed CI files in the PR summary; the owner reviews `git log -p -- .github/` every two weeks (ADR 0001).
- CI runs `scripts/tamper_check.py` on the PR diff. A hard signal fails the PR. Only the owner's `tests-approved` label lets it through.
- `tamper-check` sees tests in `src/test/`, `ui/**/*.test.ts(x)`, `ui/e2e/**/*.spec.ts` and `scripts/test_*.py`. In `ui/` and `scripts/` it fails on a deleted file, fewer tests or assertions, or an added skip.
- `scripts/spec_check.py` is owner-owned like `tamper_check.py`: the agent does not change it unless the owner asks. CI runs it from the base commit, so editing the script in a PR does not change that PR's check. Editing `.github/**` or the build can: `tamper-check` lists changed CI files, the owner reviews them.
- These local rules do not bind an agent outside this machine: GitHub cannot tell the agent from the owner. CI is the backstop.

## Reliability targets
Checked from CI data; flaky and time thresholds are reviewed after two weeks of runs.
- 0 merges to `main` with red CI.
- 0 hard `tamper_check` signals in `main` without `tests-approved`.
- Flaky tests under 2% of runs (Allure history).
- CI on a PR: 15 minutes at most.

## Done means
- Every acceptance criterion (`AC1`…, Given/When/Then) has a test, and the test was red first.
- The verify command is green, with its output shown.
- The `as-built` spec of each touched module is updated in the same PR (`spec: updated`), or the PR says why not (`spec: n/a <reason>`).

## Never
- Push to `main`, force push, `--no-verify`, `-DskipTests`.
- Delete, disable or weaken a test or an acceptance criterion to get green.
- Read `.env` or keys, or commit secrets.
- Put personal data in this public repo: session logs, task notes, real names, employers. Tests use synthetic fixtures only.
