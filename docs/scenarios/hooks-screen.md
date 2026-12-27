# Hooks screen: user scenarios

Status: reference · Checked: 2026-12-28
Code: `ui/src/hooks/**`
Diagrams are actual after PR #23 on 2026-12-25 23:39:31

What the owner does on the "Hooks" screen (`ui/src/hooks/`) and what the screen shows.
Data: `GET /api/hooks` (see [skills spec](../specs/skills.md)).
The studio does not change hooks. Fix is shown greyed out until the studio can change files; problems the screen finds are fixed through the studio once it can.

Each scenario has an ID (`HOOKS-S1`…). A screen test carries the ID in its name, and `ui/src/scenarios.test.ts` fails when an ID has no test. All flows of the studio: [README](README.md).

## Flow

```mermaid
flowchart TD
    A[Open the studio] --> K{GET /api/hooks}
    K -- a hook failed in the last 30 days --> R[Red dot at Hooks in the menu]
    K -- none failed --> M[No dot]
    R --> H[Press Hooks]
    M --> H
    H -- error --> E[Message: hooks did not load]
    H -- empty list --> F[Message: no hooks in the logs, load them]
    H -- hooks --> C[Needs you: a card for each failing hook]
    C --> L[All hooks: runs, errors, blocks, median, last seen]
    L -- j / k --> L
    C -- Open --> P[Details panel on the right]
    L -- click or Enter --> P
    P -- Esc --> L
```

## Scenarios

### HOOKS-S1. See how the hooks work
- **Given** the logs hold hooks
- **When** I press "Hooks" in the menu
- **Then** I see one line per hook and hook event: runs, errors, blocks, median time and last seen, most errors first
- **And** the name is shown whole, a long one wraps; hovering it shows the full command
- **And** a dash in "Runs" means that the logs hold no runs of this hook: a quiet hook leaves only its blocks
- **And** with the panel open in a narrow window, median and last seen are only in the panel
- **Given** `/api/hooks` answers with an error
- **Then** the screen says "Hooks did not load" and how to restart the server
- **Given** the logs hold no hooks
- **Then** the screen shows the command to load the logs

Tests: `hooks/HooksScreen.test.tsx` (screen), `hooks/hooks.test.ts` (names, share of errors, loading), `ui/e2e/hooks.spec.ts` (the numbers, from the logs to the screen). The wrapping and the narrow window are checked by eye.

### HOOKS-S2. Find a broken hook and see why
- **Given** a hook had an error in the last 30 days
- **When** I open the studio
- **Then** "Hooks" in the menu has a red dot, on every screen; the Skills screen itself shows no hooks
- **When** I open the Hooks screen
- **Then** the hook has a card in "Needs you", with failed runs out of all runs
- **And** a hook that only blocks has no card and no dot: stopping a call can be its job
- **When** I open the hook (the card or its line)
- **Then** the panel shows the text of the last error, or of the last block when there are no errors, and the full command
- **And** Fix is greyed out until the studio can change files

Tests: `hooks/HooksScreen.test.tsx` (screen), `hooks/hooks.test.ts` (`isBroken`), `ui/e2e/hooks.spec.ts` (a click on the line; the card and the red dot depend on the date of the run and are not in it).

### HOOKS-S3. Move with the keyboard
- **When** I press j / ↓ or k / ↑
- **Then** the focus moves one line and stops at both ends, with any keyboard layout
- **When** I press Enter on a line
- **Then** its details open on the right; Esc closes them
- **When** I press ⌘K
- **Then** the command palette opens: open any hook by name, fold the menu

Tests: `hooks/HooksScreen.test.tsx` (screen, Russian layout included).

## Diagrams

The flowchart is at the top ("Flow"). Each diagram below answers one question about the same screen. They need Mermaid 12 or newer (`ui/` has 12.4.1).

### Sequence: who calls whom

```mermaid
sequenceDiagram
    actor Owner
    participant Shell as Shell (App.tsx)
    participant UI as Hooks screen (React)
    participant API as Backend :8080
    participant DB as PostgreSQL
    Owner->>Shell: open the studio
    Shell->>API: GET /api/hooks (via the Vite proxy)
    API->>DB: hook_catalog
    DB-->>API: rows
    API-->>Shell: JSON list, most errors first
    Shell-->>Owner: red dot at Hooks when one fails
    Owner->>Shell: Hooks
    Shell->>UI: show the loaded list
    alt list has hooks
        UI-->>Owner: Needs you + All hooks
    else empty list
        UI-->>Owner: No hooks in the logs, load them
    else error or no answer
        UI-->>Owner: Hooks did not load, restart the server
    end
    Owner->>UI: j / k, Enter, ⌘K
    Note over UI: works in the browser, no new request
```

### Event modeling: what the owner does, what it changes, what the screen reads

```mermaid
eventmodeling
tf 01 ui Studio.OpenStudio
tf 02 cmd Hooks.LoadHooks
tf 03 evt Hooks.HooksLoaded
tf 04 rmo Hooks.FailingHooks
tf 05 ui Studio.HooksScreen
tf 06 rmo Hooks.HookList ->> 05
tf 07 cmd Hooks.OpenHook
tf 08 evt Hooks.HookSelected
tf 09 rmo Hooks.HookDetails
```

### Agentflow: a broken hook, and how it gets fixed

The fix goes through the studio. The Fix button is greyed out until the studio can change files.

```mermaid
agentflow-beta TB
    open["Owner sees the red dot, opens Hooks"]@{ shape: action }
    problem["An error in the last 30 days?"]@{ shape: decision }
    card["Card in Needs you"]@{ shape: action }
    why["Panel: last error and command"]@{ shape: action }
    fix["Fix (later: when the studio can change files)"]@{ shape: task }
    agent["Agent reads this file, then the hook"]@{ shape: task }
    scen["docs/scenarios/hooks-screen.md"]@{ shape: refdoc }
    done["Nothing to do"]@{ shape: action }
    open --> problem
    problem -- yes --> card
    problem -- no --> done
    card --> why
    why --> fix
    fix --> agent
    agent -.- scen
```

### C4: the parts behind the screen

```mermaid
C4Container
    title Hooks screen
    Person(owner, "Owner", "Looks at hooks in the browser")
    System_Boundary(studio, "AI workflow studio") {
        Container(ui, "Hooks screen", "React, Vite", "ui/src/hooks/")
        Container(api, "Skill and hook list API", "Java, Spring Boot", "GET /api/hooks")
        ContainerDb(db, "Database", "PostgreSQL", "hook_record, view hook_catalog")
        Container(loader, "Log loader", "Spring profile load", "reads session logs")
    }
    System_Ext(logs, "Claude Code session logs", "~/.claude/projects")
    Rel(owner, ui, "opens, moves with keys")
    Rel(ui, api, "GET /api/hooks", "JSON via the Vite proxy")
    Rel(api, db, "SQL")
    Rel(loader, logs, "reads JSONL")
    Rel(loader, db, "writes hook records")
```

### Requirement: each scenario and the test that verifies it

```mermaid
requirementDiagram
    requirement HOOKS_S1 {
        id: "HOOKS-S1"
        text: "hooks with runs, errors, blocks and time, full names"
        risk: medium
        verifymethod: test
    }
    requirement HOOKS_S2 {
        id: "HOOKS-S2"
        text: "red dot and card for a broken hook, with the reason"
        risk: high
        verifymethod: test
    }
    requirement HOOKS_S3 {
        id: "HOOKS-S3"
        text: "keys move by the physical key, any layout"
        risk: medium
        verifymethod: test
    }
    element screen_test {
        type: "screen test"
        docref: "ui/src/hooks/HooksScreen.test.tsx"
    }
    screen_test - verifies -> HOOKS_S1
    screen_test - verifies -> HOOKS_S2
    screen_test - verifies -> HOOKS_S3
```

### Use case: what the owner can do here

```mermaid
usecase-beta
direction LR
actor Owner("Owner")
systemBoundary "Hooks screen"
  See("See how the hooks work")
  Needs("See which hook is broken")
  Why("See why a hook failed")
  Keys("Move with the keyboard")
  Palette("Open a hook by name")
  Fix("Fix a hook (later)")
end
Owner --> See
Owner --> Needs
Owner --> Keys
Owner --> Palette
See ..> : include Why
Needs ..> : include Why
Fix ..> : extend Needs
```
