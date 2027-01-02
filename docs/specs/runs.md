# Runs: check an edit before it is used

Status: as-built · Checked: 2027-01-02

## Purpose and flow
Hooks: which can be checked, and whether a new version of each is waiting. Skills: did an edit break old behaviour, judged from the runs of both versions. The module also guards the whole server: only this computer may call it.
In: `GET /api/runs/hooks` and `GET /api/runs/checks/{check}`. Files in the studio home (`studio.home`, by default `~/.aiw-studio`): `hooks.json`, an object of hook name → absolute path of its file; `next/<hook name>`, the new version; `runs/<check>/`, see "Files of a check".
Out: a JSON array of hooks; one JSON object for a check. Read only: the module runs and writes nothing yet.

## Files of a check
`runs/<check>/` has the folders `old` and `new` (the runs of each version) and `new-extra` (5 more runs of the new version for the cases it failed). Each holds two files:
- `aggregate-result.json`: as `claude plugin eval` writes it, `schemaVersion` 1. The runs are in `cases[].arms.with[]`.
- `bans.json`: our own record, because the tool does not check what a run changed. One entry per run, with an empty `changed` when the run kept the ban; `run` is its place in `arms.with`, from 1:
  `{"schemaVersion": 1, "runs": [{"case": "stale-fact", "run": 1, "changed": ["cwd/NOTES.md"]}]}`

## Statements
- `RUNS-INV-1` — the server listens only on `127.0.0.1`: a network address of the same computer refuses the connection. The setting is `server.address` in `application.properties`.
- `RUNS-ERR-1` — a request to any address of the server whose `Host` is not `localhost`, `127.0.0.1` or `[::1]` (any port) gets 403. `X-Forwarded-Host` and `Forwarded` do not change this. The body of every 403 of this guard is one line of plain text.
- `RUNS-ERR-2` — a request whose `Origin` is not `http` or `https` on one of these three hosts (any port) gets 403; `null` and an empty one too. A request without `Origin` passes this check.
- `RUNS-ERR-3` — a request whose `Sec-Fetch-Site` is not `same-origin` or `none` gets 403. A request without it passes this check.
- `RUNS-API-1` — an item has exactly `name`, `currentHash`, `nextHash` (SHA-256 of the file, in hex) and `diff`. The path of the file is not in the answer.
- `RUNS-API-2` — `diff` has all lines of both files, each after its mark: a space for both, `-` for only the current one, `+` for only the new one. Same files give an empty `diff`. Files are compared as UTF-8 text: a missing newline at the end, or a difference only in bytes that are not UTF-8, is not shown, so the hashes tell whether the files differ.
- `RUNS-API-3` — hooks come in the order of `hooks.json`. A file that is missing or cannot be read has a null hash, and `diff` is then empty.
- `RUNS-API-4` — without `hooks.json` the answer is 200 and an empty array.
- `RUNS-ERR-4` — a `hooks.json` that cannot be read, or is not an object of plain file names → absolute paths, gives 500 with a problem `detail` that names the file and what is wrong.
- `RUNS-API-5` — a check has exactly `check`, `verdict`, `reasons`, `sensitivity` and `cases`; a case has `name`, `state`, `muchWorse`, `oldRuns`, `newRuns` and `extraRuns`; a run has `run`, `outcome`, `failedGraders`, `error`, `costUsd`, `durationSeconds` and `changedFiles` (null without a ban record). The paths `tracePath` and `suite.root` are not in the answer; `error` is the text of the tool, unchanged.
- `RUNS-API-6` — the same files always give the same answer, and no request changes it: POST, PUT, PATCH and DELETE get 405.
- `RUNS-API-7` — `sensitivity` says what the rule can miss: a case that fell to 80% of passed runs is called broken in 13 checks of 100.
- `RUNS-INV-2` — a run passed when all its graders with `scored` passed. A grader without the field `scored` counts. A run without graders that count, or with `skippedPaidGraders` (the cost ceiling skipped some graders), is `NOT_GRADED`: neither a pass nor a failure. A run with `aborted` (a mock stopped it) failed, and its `error` says why. `error` alone does not decide: a run at its turn limit has one too.
- `RUNS-INV-3` — the state of a case is the first that fits: `NO_DATA`, a version has fewer than 3 graded runs; `OUTSIDE`, the old version failed a run; `INTACT`, the new one passed all; then the first 5 graded extra runs decide: 4 passed is `NOISE`, 2 failed is `BROKEN`, otherwise `NEEDS_MORE_RUNS`. The reason of a broken case counts the same 5 runs.
- `RUNS-INV-4` — the verdict is the first that fits: `ROLL_BACK`, `NOT_ENOUGH_DATA`, `LOOK_YOURSELF`, `ACCEPT`. A broken case gives `ROLL_BACK`.
- `RUNS-INV-5` — the ban is judged over all runs of a version, extra and ungraded ones too. Only the new version broke it: `ROLL_BACK` after one run. Both broke it: `LOOK_YOURSELF`. The new one broke it and the old one has runs without a record: `NOT_ENOUGH_DATA`, because a missing record never counts as a kept ban; the reasons still name the broken one. Two records of one run are joined.
- `RUNS-INV-6` — an `OUTSIDE` case does not count. `muchWorse` marks one that the old version passed in at least 2 of 3 runs and the new one in none: it gives `LOOK_YOURSELF`, also when no case counts.
- `RUNS-INV-7` — `NOT_ENOUGH_DATA` when: there are no cases; a case is `NO_DATA`, `NEEDS_MORE_RUNS` or only in one version; a result is `partial`; a run has no ban record; more than 2 cases are `OUTSIDE`, or all are and none is `muchWorse`. A missing result file counts as no cases.
- `RUNS-INV-8` — an `INTACT` case whose first 5 graded extra runs have 2 or more failures gives `LOOK_YOURSELF`. It stays `INTACT`.
- `RUNS-ERR-5` — an unknown check, or a name that is not a plain file name, gets 404 (400 when the server itself refuses the address).
- `RUNS-ERR-6` — a file of a check that is not JSON, has a key or a case twice, has another `schemaVersion`, lacks a field the rules need, or has a ban record for a run that is not in the result (also when the result file is missing), gives 500 with a problem `detail` that names the file and what is wrong. There is no verdict then. Unknown fields are skipped.

## Decisions
- Local requests only, and a list of known hooks instead of a path in the request: see [ADR 0004](../adr/0004-studio-runs-hooks.md).
- The guard lives in this module though it covers every address, because running files is the reason for it.
- Files are read at each request, because the owner and Claude change them by hand while the studio runs.
- A missing file is not an error, because the screen says why such a hook cannot be checked and still shows the others.
- When the changed parts are huge (over 4 million line pairs), `diff` shows them as all removed, then all added, because the exact comparison would take too much memory.
- A program sets the verdict, not a model, because an answer of a model differs between runs.
- A failure of the new version is repeated 5 times before the case is called broken, because one failure is often noise. A broken ban is not repeated, because a rare one would then be missed.
- A missing ban record is not read as a kept ban, because the verdict would then accept an edit nobody checked.
- The result of a check is kept as files and not in the database yet, because nothing but this answer reads it.

## Not covered by tests
- The format comes from real results of `claude plugin eval` 2.1.358. None of them had a run that ended on an API error, a run with `skippedPaidGraders`, or an aborted one: the rules for these follow the [documentation of the tool](https://code.claude.com/docs/en/plugin-evals.md).
- An HTTP/1.0 request without `Host` is answered as local — browsers always send `Host`, so no foreign page can make one.
- A real browser sends `Origin` and `Sec-Fetch-Site` as the filter expects — the tests send these headers by hand; the end-to-end tests show only that the studio's own page passes.
