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

## Done means
- Every acceptance criterion (`AC1`…, Given/When/Then) has a test, and the test was red first.
- The verify command is green, with its output shown.
- The `as-built` spec of each touched module is updated in the same PR.

## Never
- Push to `main`, force push, `--no-verify`, `-DskipTests`.
- Delete, disable or weaken a test or an acceptance criterion to get green.
- Read `.env` or keys, or commit secrets.
- Put personal data in this public repo: session logs, task notes, real names, employers. Tests use synthetic fixtures only.
