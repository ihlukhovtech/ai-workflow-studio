# 0004. The studio runs hook files, and later changes them

Status: accepted · Date: 2026-12-28 · Task: AIW-71

## Context
- Until now the studio only read: session logs into PostgreSQL, PostgreSQL to the screen.
- The Runs screen checks a new version of a hook against the old one on real inputs from the logs. For that the studio starts both files as programs. After "Keep" it replaces the hook file, which Claude Code then runs by itself.
- So whoever can call the studio's API can start a program on the owner's computer. The server listened on all network addresses and answered any page open in the owner's browser.
- The API has no login: one owner, one computer.

## Decision
1. **The server listens only on `127.0.0.1`** (`server.address`).
2. **One filter before every address** refuses with 403 a request for a foreign host name (`Host`), from a foreign page (`Origin`) or marked by the browser as another site's (`Sec-Fetch-Site`). Any port of this computer is allowed in `Origin`, because `scripts/dev.sh` takes the first free one.
   The Vite dev server passes the caller's `Host` on unchanged (`changeOrigin: false`), so the filter also covers requests that come through it.
3. **Only hooks from the owner's list** (`~/.aiw-studio/hooks.json`) are run or changed. A request carries the hook's name, never a path.
4. **The new version comes from a file** in `~/.aiw-studio/next/`, never from a request.
5. **"Keep" is a separate step by the owner,** with a copy of the old file, an undo and a one-time token.

Why not a login: it adds a secret to keep and a sign-in step for one owner on one computer. The checks above stop a foreign page without either.

## Consequences
- The studio's API cannot be used from another device or from a container's published port, even when Vite is started with `--host`. That would need a login first: a new ADR.
- A link to the studio's API on another site gives 403; the address typed by hand works.
- Another program on this computer can still call the API, "Keep" included: neither the filter nor the token stops it. Fallback if this becomes a problem: the studio shows the command, the owner runs it.
- Personal paths stay in `~/.aiw-studio/`, outside this public repository.
