# Session log parser

Status: as-built · Checked: 2027-01-02

## Purpose and flow
Puts Claude Code session logs into PostgreSQL, so that SQL can answer which skills are used, how often and by whom, what a skill call, an answer of the model and a session took, and how the hooks work.
In: every `*.jsonl` under `studio.session-logs` (default `~/.claude/projects`), subagent files included. Each line becomes an event, a hook line, a skipped line or a malformed line.
Out, in the local database `studio`: table `session_event` (one row per `user` or `assistant` line) and view `skill_catalog` (one row per skill); table `hook_record` (one row per hook a line reports) and view `hook_catalog` (one row per hook and hook event); table `message_usage` (one row per answer of the model) with the views `skill_call_usage` (one row per skill call), `model_response` (one row per answer, with its session and time) and `session_usage` (one row per session and model).
Runs by itself while the studio runs: all logs at the start, then every minute the files that changed (`studio.auto-load`, `studio.auto-load-every`). By hand: `./mvnw spring-boot:run -Dspring-boot.run.profiles=load` prints a report and exits.

## Statements
- `PARSER-INV-1` — one log line is one row, however many times and from however many files it is loaded. The key is the `uuid` of the line.
- `PARSER-INV-2` — a command tag quoted in a tool result or inside a message is not a skill call.
- `PARSER-INV-3` — a built-in command (`/model`, `/clear`) is not a skill call.
- `PARSER-INV-4` — every line read is in exactly one counter of the report: new, repeated, hook line, skipped or malformed.
- `PARSER-INV-5` — one run of a hook is one record, however many times it is loaded. A Stop hook is written in two places of the log; only the summary after the turn is counted as a run.
- `PARSER-INV-6` — the tokens of one answer are counted once, however many lines the answer has and however many times it is loaded. A new load also fills them for events loaded before.
- `PARSER-INV-7` — a refresh reads only the files that are new or changed since the last one.
- `PARSER-API-1` — `skill_catalog` has one row per called skill: `last_call_at`, `user_calls` (typed as `/skill`), `model_calls` (the Skill tool), `calls` (both).
- `PARSER-API-2` — `failed_calls` in `skill_catalog` is the part of `model_calls` whose result was an error. Failed calls stay in `model_calls` and `calls`.
- `PARSER-API-3` — `hook_catalog` has one row per hook event and command: `runs` written in the logs, `errors` (Claude Code could not use the answer), `blocks` (the hook stopped a call or the end of a turn), `median_ms`, `last_seen_at`, `last_error_at` and `last_message`. An error is counted for the hook that ran in the same call, or for `unknown hook` when no run is found.
- `PARSER-API-4` — `skill_call_usage` has one row per skill call, for the time until the next call in the session: `output_tokens`, `subagent_output_tokens`, `context_growth` (the fullest context minus the context at the call), `active_seconds` (a pause longer than 5 minutes counts as 5 minutes). Zeros when there is no answer yet.
- `PARSER-API-5` — the studio loads the logs by itself only when `studio.auto-load` is true.
- `PARSER-API-6` — `model_response` has one row per answer of the model: `session_id`, `model`, `responded_at` (time of the first loaded line of the answer), `input_tokens` (without the cache), `output_tokens`, `cache_write_tokens`, `cache_read_tokens`. A line that Claude Code wrote itself in place of the model is not an answer.
- `PARSER-API-7` — `session_usage` has one row per session and model with the sums of the same four numbers. Tokens of a subagent belong to the session that started it. An answer that is in the logs of two sessions is counted once, for the session loaded first.
- `PARSER-ERR-1` — a line that is not JSON, or has a required field missing or invalid, is reported as malformed and never throws. For a call of the Skill tool the skill name and the call id are required too; for a hook run, the hook event and the command.
- `PARSER-ERR-2` — the reason of a malformed line does not quote the line: logs hold private text.
- `PARSER-ERR-3` — a user message stored as plain text that starts with a tag the parser does not know, or with a skill command it cannot read, is loaded and its tag is in the report.
- `PARSER-ERR-4` — a last line cut in the middle is malformed in this load and is loaded by the next one.
- `PARSER-ERR-5` — a missing log folder stops the load with an error that names the folder; it is not reported as an empty load.
- `PARSER-ERR-6` — a log file that cannot be opened is counted as unreadable in the report, and the load goes on with the next file.
- `PARSER-ERR-7` — an answer whose tokens cannot be read (no answer id, no model, or input or output tokens are not a number) is malformed. A line that Claude Code wrote itself in place of the model is an event without tokens.
- `PARSER-ERR-8` — a file that could not be read or saved is read again by the next refresh.

## Decisions
- Only the needed fields are stored, because logs hold private text and PostgreSQL `text` cannot hold `\u0000`. The price: a new field means emptying `session_event` and loading the logs again, and events whose log files are gone are then lost.
- Duplicates are stopped by the primary key and `ON CONFLICT DO NOTHING`, because it also holds for two loads at once.
- A skill call is read only from its own place: the start of a user message or a `tool_use` block. A text search over the line would also count quoted copies of the tags.
- Unknown line types and tags are counted, not ignored, because a new log format would otherwise lose calls silently.
- Only the first Skill call and the first failed result of a line are read, because Claude Code writes one block per line.
- Failures of every tool are stored, not only of skills, because the result line does not name the tool. The view matches them to skill calls by the tool call id.
- `skill_catalog` is a view, not a table, because it is then never older than the events.
- Hooks have a table of their own, because one line can report several hooks, and a new load then fills it without emptying `session_event`.
- Tokens have a table of their own for the same reason as hooks. It holds no session or time, because `line_id` leads to them in `session_event`.
- `model_response` and `session_usage` are views, because all their numbers are already stored: answers loaded before are in them at once, and nothing is kept twice.
- Time is not stored: `skill_call_usage` counts it from the times of the events.
- Tokens written to the cache for an hour are stored apart, because they have another price and the logs are deleted later.
- A changed file is read again from its start, because it is simple and repeated lines are stopped by the key. The state of the files is kept in memory, so each start reads all logs once.
- The text of a hook error or block is stored, cut to 500 characters, because without it the screen shows that a hook failed but not why. The database is local only.

## Not covered by tests
- `LoadCommand` prints the report and the program exits — checked by running it.
- A read error in the middle of a file: the file is counted as unreadable, the lines read before the error are kept — no test, such an error is hard to cause on a real disk.
- An unknown tag inside a message stored as a list of blocks is not reported.
- Message text and skill arguments are not stored — the tables have no column for them; no test guards it. Paths are stored only inside a hook command or a hook message.
- The log format is not documented by Claude Code. Tests use made-up lines in the same shape, so a format change shows only in the report of a real load.
- Limits of the numbers: a skill that was never called is not in the catalog; logs deleted before the first load are not counted; `demo` and `pack:demo` are two skills; a failed skill typed by the person is not seen, because its line has no result.
- Limits of `skill_call_usage`: the logs do not say when a skill ends, so work after it, before the next call, is counted too; work of a background subagent goes to the call that was the latest at that moment.
- Limits of `model_response` and `session_usage`: a full load goes by file path, not by time, so of two sessions with the same answer the later one can get its tokens; an answer without a `usage` block is not in the views and not in the report, and a cache number that is missing or not a number is stored as 0; the part of the cache kept for an hour has another price and is only in `message_usage`; the numbers come from the first loaded line of an answer, so if Claude Code starts to write partial numbers there, the sums are too low and no report shows it; an answer whose line is gone from `session_event` is in neither view.
- Limits of the hook numbers: a quiet hook other than Stop leaves no run in the logs, so it can have blocks and no runs; a hook that left no trace is not listed; when two hooks run in one call, an error is given to the first command by name.
