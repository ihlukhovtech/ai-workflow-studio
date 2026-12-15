# Session log parser

Status: as-built · Checked: 2026-12-14

## Purpose and flow
Puts Claude Code session logs into PostgreSQL, so that SQL can answer which skills are used, how often and by whom.
In: every `*.jsonl` under `studio.session-logs` (default `~/.claude/projects`), subagent files included. Each line becomes an event, a skipped line or a malformed line.
Out, in the local database `studio`: table `session_event` (one row per `user` or `assistant` line) and view `skill_catalog` (one row per skill).
Started by hand: `./mvnw spring-boot:run -Dspring-boot.run.profiles=load`. It prints a report and exits.

## Statements
- `PARSER-INV-1` — one log line is one row, however many times and from however many files it is loaded. The key is the `uuid` of the line.
- `PARSER-INV-2` — a command tag quoted in a tool result or inside a message is not a skill call.
- `PARSER-INV-3` — a built-in command (`/model`, `/clear`) is not a skill call.
- `PARSER-INV-4` — every line read is in exactly one counter of the report: new, repeated, skipped or malformed.
- `PARSER-API-1` — `skill_catalog` has one row per called skill: `last_call_at`, `user_calls` (typed as `/skill`), `model_calls` (the Skill tool), `calls` (both).
- `PARSER-API-2` — `failed_calls` in `skill_catalog` is the part of `model_calls` whose result was an error. Failed calls stay in `model_calls` and `calls`.
- `PARSER-ERR-1` — a line that is not JSON, or has a required field missing or invalid, is reported as malformed and never throws. For a call of the Skill tool the skill name and the call id are required too.
- `PARSER-ERR-2` — the reason of a malformed line does not quote the line: logs hold private text.
- `PARSER-ERR-3` — a user message stored as plain text that starts with a tag the parser does not know, or with a skill command it cannot read, is loaded and its tag is in the report.
- `PARSER-ERR-4` — a last line cut in the middle is malformed in this load and is loaded by the next one.
- `PARSER-ERR-5` — a missing log folder stops the load with an error that names the folder; it is not reported as an empty load.
- `PARSER-ERR-6` — a log file that cannot be opened is counted as unreadable in the report, and the load goes on with the next file.

## Decisions
- Only the needed fields are stored, because logs hold private text and PostgreSQL `text` cannot hold `\u0000`. The price: a new field means emptying `session_event` and loading the logs again, and events whose log files are gone are then lost.
- Duplicates are stopped by the primary key and `ON CONFLICT DO NOTHING`, because it also holds for two loads at once.
- A skill call is read only from its own place: the start of a user message or a `tool_use` block. A text search over the line would also count quoted copies of the tags.
- Unknown line types and tags are counted, not ignored, because a new log format would otherwise lose calls silently.
- Only the first Skill call and the first failed result of a line are read, because Claude Code writes one block per line.
- Failures of every tool are stored, not only of skills, because the result line does not name the tool. The view matches them to skill calls by the tool call id.
- `skill_catalog` is a view, not a table, because it is then never older than the events.

## Not covered by tests
- `LoadCommand` prints the report and the program exits — checked by running it.
- A read error in the middle of a file: the file is counted as unreadable, the lines read before the error are kept — no test, such an error is hard to cause on a real disk.
- An unknown tag inside a message stored as a list of blocks is not reported.
- Message text, skill arguments and paths are not stored — the table has no column for them; no test guards it.
- The log format is not documented by Claude Code. Tests use made-up lines in the same shape, so a format change shows only in the report of a real load.
- Limits of the numbers: a skill that was never called is not in the catalog; logs deleted before the first load are not counted; `demo` and `pack:demo` are two skills; a failed skill typed by the person is not seen, because its line has no result.
