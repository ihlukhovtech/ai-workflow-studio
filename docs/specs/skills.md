# Skill list API

Status: as-built · Checked: 2026-12-18

## Purpose and flow
Gives the studio screen the skill catalog.
In: `GET /api/skills`, no parameters.
Out: a JSON array read from view `skill_catalog`, which the [session log parser](parser.md) fills.
Read only: the module writes nothing.

## Statements
- `SKILLS-API-1` — skills come last called first, by `lastCallAt`; skills with the same last call are ordered by `skillName`, so the order holds between reads.
- `SKILLS-API-2` — an item has exactly `skillName`, `lastCallAt` (ISO-8601, UTC), `userCalls`, `modelCalls`, `calls` and `failedCalls`, with the values of `skill_catalog`.
- `SKILLS-API-3` — an empty database gives 200 and an empty array.

## Decisions
- The list is read from `skill_catalog` at each request, with no table of its own, because the view already holds the counts and is never older than the events.

## Not covered by tests
- None known.
