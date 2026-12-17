# Session list API

Status: as-built · Checked: 2026-12-18

## Purpose and flow
Gives the studio screen the list of sessions, page by page.
In: `GET /api/sessions?page=&size=`. `page` starts at 0, default 0. `size` is from 1 to 100, default 20.
Out: JSON `{"items": [...], "page": 0, "size": 20, "total": 0}`, read from table `session_event` that the [session log parser](parser.md) fills.
Read only: the module writes nothing.

## Statements
- `SESSIONS-API-1` — sessions come newest first, by `startedAt`; sessions that start at the same moment are ordered by `sessionId`, so the order holds across pages.
- `SESSIONS-API-2` — the response has exactly `items`, `page`, `size`, `total`; `total` counts all sessions. An item has exactly `sessionId`, `startedAt`, `endedAt` (ISO-8601, UTC: the first and the last stored line of the session, that is a `user` or `assistant` line) and `skillCalls` (skill calls typed by the person or made by the model, failed calls included). Subagent lines belong to the session they ran in. A session with no stored line is not in the list and not in `total`.
- `SESSIONS-API-3` — a page after the last is 200 with empty `items` and the same `total`.
- `SESSIONS-ERR-1` — a `page` below 0, a `size` outside 1..100, or a value that is not a whole number or is too large for a Java `int` gives 400.

## Decisions
- A session is computed from `session_event` at each request, with no table of its own, because the list is then never older than the events, as with `skill_catalog`.
- The page and `total` are read in one repeatable-read transaction, because a load running at the same time could otherwise make them disagree.

## Not covered by tests
- A load that runs while someone pages through the list can shift sessions between pages: the order is stable only while no new lines arrive.
- The repeatable-read snapshot of page and `total` — no test, it needs two transactions at once.
- An empty `page=` or `size=` takes the default: Spring treats an empty parameter as a missing one. No test, the task does not say whether an empty value is wrong.
