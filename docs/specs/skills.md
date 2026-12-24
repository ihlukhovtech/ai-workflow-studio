# Skill and hook list API

Status: as-built · Checked: 2026-12-24

## Purpose and flow
Gives the studio screen "Skills" the skill catalog and the screen "Hooks" the hook catalog.
In: `GET /api/skills` and `GET /api/hooks`, no parameters.
Out: a JSON array read from view `skill_catalog` or `hook_catalog`, which the [session log parser](parser.md) fills.
Read only: the module writes nothing.

## Statements
- `SKILLS-API-1` — skills come last called first, by `lastCallAt`; skills with the same last call are ordered by `skillName`, so the order holds between reads.
- `SKILLS-API-2` — an item has exactly `skillName`, `lastCallAt` (ISO-8601, UTC), `userCalls`, `modelCalls`, `calls` and `failedCalls`, with the values of `skill_catalog`.
- `SKILLS-API-3` — an empty database gives 200 and an empty array.
- `SKILLS-API-4` — hooks come with most errors first, then last seen first. An item has exactly `hookEvent`, `command`, `lastSeenAt`, `runs`, `errors`, `blocks`, `medianMs`, `lastErrorAt` and `lastMessage`, with the values of `hook_catalog`; the last three are null when the logs do not tell.
- `SKILLS-API-5` — a database without hooks gives 200 and an empty array.

## Decisions
- The list is read from `skill_catalog` at each request, with no table of its own, because the view already holds the counts and is never older than the events. The same holds for `hook_catalog`.
- Hooks live in this module and not in one of their own, because both lists are read the same way: one view, one GET, no writes.

## Not covered by tests
- None known.
