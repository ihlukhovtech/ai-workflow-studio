# AGENTS.md

Rules for agents and people. `CLAUDE.md` only points here.

## Project
A graph of my own AI workflows: which steps run, what they cost, why they exist.
Status: no code yet. First task: AIW-11 (CI on every PR, protected `main`, Docker image).
Stack (planned): Java 25, Spring Boot 4, Spring AI, `./mvnw`, PostgreSQL + pgvector + Flyway, React + Vite, Testcontainers.

## Commands
Build, test and verify commands: TBD in AIW-11. Until then nothing is "done".
Once per clone: `git config core.hooksPath .githooks` (secret scan with gitleaks before each commit).

## Which source wins
Task spec → this file → `docs/adr/` → `docs/specs/` → code.

## Docs
- `docs/specs/README.md` is the map. Every spec is reachable from it by a markdown link.
- Each spec starts with `Status:` (`as-built` | `plan` | `reference`) and `Checked: <date>`.
- A finished plan is removed; what stays true moves into the `as-built` spec of the module.
- `docs/adr/` is append-only: context → decision → consequences.

## Test levels
From the bottom up. Write each test at the lowest level that still shows the behaviour.

| Level | Tool | Use for |
|---|---|---|
| Unit | JUnit 5, AssertJ | Logic in one class. Mock only external systems, never own modules |
| Spring slice | `@WebMvcTest`, `@DataJpaTest` | One layer with Spring wiring |
| Integration | Testcontainers (PostgreSQL) | SQL, Flyway, transactions. No H2 |
| Contract | JSON Schema (`agent.runs`), REST shape tests | Every API or message another side reads |
| E2E | Playwright for Java | One key user path per slice, from slice 1 |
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
- The `as-built` spec of each touched module is updated in the same PR.

## Never
- Push to `main`, force push, `--no-verify`, `-DskipTests`.
- Delete, disable or weaken a test or an acceptance criterion to get green.
- Read `.env` or keys, or commit secrets.
- Put personal data in this public repo: session logs, task notes, real names, employers. Tests use synthetic fixtures only.
