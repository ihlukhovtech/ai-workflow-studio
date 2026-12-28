# Runs: check a hook before it is used

Status: as-built · Checked: 2026-12-28

## Purpose and flow
Tells the studio which hooks can be checked and whether a new version of each is waiting. It also guards the whole server: only this computer may call it.
In: `GET /api/runs/hooks`, no parameters. Files in the studio home (`studio.home`, by default `~/.aiw-studio`): `hooks.json`, an object of hook name → absolute path of its file, and `next/<hook name>`, the new version.
Out: a JSON array. Read only: the module runs and writes nothing yet.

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

## Decisions
- Local requests only, and a list of known hooks instead of a path in the request: see [ADR 0004](../adr/0004-studio-runs-hooks.md).
- The guard lives in this module though it covers every address, because running files is the reason for it.
- Files are read at each request, because the owner and Claude change them by hand while the studio runs.
- A missing file is not an error, because the screen says why such a hook cannot be checked and still shows the others.
- When the changed parts are huge (over 4 million line pairs), `diff` shows them as all removed, then all added, because the exact comparison would take too much memory.

## Not covered by tests
- An HTTP/1.0 request without `Host` is answered as local — browsers always send `Host`, so no foreign page can make one.
- A real browser sends `Origin` and `Sec-Fetch-Site` as the filter expects — the tests send these headers by hand; the end-to-end tests show only that the studio's own page passes.
