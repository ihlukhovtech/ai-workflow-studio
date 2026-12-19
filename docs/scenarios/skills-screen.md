# Skills & hooks screen: user scenarios

Status: reference · Checked: 2026-12-19
Code: `ui/src/skills/**`
Diagrams are actual after PR #16 on 2026-12-19 20:29:23

What the owner does on the "Skills & hooks" screen (`ui/src/skills/`) and what the screen shows.
Data: `GET /api/skills` (see [skills spec](../specs/skills.md)). Hooks are not on the screen yet.
The studio does not change skills. Fix and Delete are shown greyed out until a backend exists; problems the screen finds are fixed through the studio once it can.

Each scenario has an ID (`SKILLS-S1`…). A screen test carries the ID in its name, and `ui/src/scenarios.test.ts` fails when an ID has no test. All flows of the studio: [README](README.md).

## Flow

```mermaid
flowchart TD
    A[Open the studio] --> B{GET /api/skills}
    B -- error or 5xx --> E[Message: the server does not answer] --> A
    B -- empty list --> F[Message: the database is empty, load the logs] --> A
    B -- skills --> C[Needs you: up to 6 problem cards]
    C --> D[All skills: List or Board]
    D --> G[Filter chip: All, With failures, No calls 30+ days]
    D --> H[Move with j / k or arrows, fold groups with Enter]
    C -- Open --> P[Details panel on the right]
    H -- Enter on a skill --> P
    P -- drag the left edge --> P
    P -- Esc --> D
```

## Scenarios

### SKILLS-S1. See all skills grouped by status
- **Given** the server returns skills
- **When** I open the screen in List view
- **Then** I see three groups in this order: "Needs attention" (failed model calls), "No calls for 30+ days", "Alive"
- **And** a skill with failures is in "Needs attention" even when it is also old
- **And** inside a group skills go by calls, most first; each line shows calls by me / by the model, last call and failures

Tests: `skills/SkillsScreen.test.tsx` (screen), `skills/model.test.ts` (groups, order).

### SKILLS-S2. See what needs me first
- **Given** some skills have failures and some have no calls for 30+ days
- **When** I open the screen
- **Then** "Needs you" shows up to 6 cards: skills with failures first (most failures first), then old skills (oldest first)
- **And** each card has Open; a failing one also has "Ask agent to fix", an old one "Delete" (both greyed out for now)

Tests: `skills/SkillsScreen.test.tsx` (screen), `skills/model.test.ts` (`topActions`).

### SKILLS-S3. Filter: with failures / no calls for 30+ days
- **Given** the List or Board view
- **When** I press the chip "With failures" or "No calls 30+ days"
- **Then** only matching skills stay, and the count next to "All skills" changes right above the list
- **And** "30+ days" is counted from the moment the screen opened

Tests: `skills/SkillsScreen.test.tsx` (screen), `skills/filters.test.ts`.

### SKILLS-S4. Move through the list with the keyboard
- **Given** the List view and the cursor on a line
- **When** I press j / ↓ or k / ↑
- **Then** the cursor moves one line, group headers included, and stops at both ends
- **When** I press ⌘↓ (or ⌘J) / ⌘↑
- **Then** the cursor jumps to the next / previous group header
- **When** I press Enter on a group header
- **Then** the group folds or unfolds; its header stays, so the cursor can stand on a folded or empty group
- **When** I press Enter on a skill
- **Then** its details open on the right; Esc closes them
- **And** keys work with any keyboard layout (the physical key counts, so the Russian layout works too) and do nothing while I type in a field

Tests: `skills/SkillsScreen.test.tsx` (screen, Russian layout included), `skills/nav.test.ts`.

### SKILLS-S5. Board view
- **Given** the "All skills" section
- **When** I switch to Board
- **Then** I see the same three groups as columns with counters and cards
- **And** the choice of List or Board is remembered in the browser

Tests: `skills/SkillsScreen.test.tsx` (screen).

### SKILLS-S6. Details panel
- **When** I open a skill (Enter, a click, Open on a card, or "Recently called" in the menu)
- **Then** the panel shows last call, calls by me and by the model, failed model calls and the source (my skill or a plugin; plugin skills cannot be deleted here)
- **When** I drag the panel's left edge
- **Then** the width follows between 280 and 720 px and is remembered in the browser

Tests: `skills/SkillsScreen.test.tsx` (screen), `skills/format.test.ts` (width limits, "last call" words), `skills/model.test.ts` (`isPlugin`).

### SKILLS-S7. Menu and commands
- **When** I press ⌘B or the button in the menu corner
- **Then** the left menu folds to icons or opens with labels and "Recently called"; the state is remembered
- **When** I press ⌘K
- **Then** the command palette opens: filters, Board / List, fold groups, fold the menu, open any skill by name

Tests: `skills/SkillsScreen.test.tsx` (screen), `skills/nav.test.ts` (which key is which action).

### SKILLS-S8. Empty database or server down
- **Given** the server does not answer, or answers with an error
- **When** I open the screen
- **Then** I see "The server does not answer" and the command to start it
- **Given** the server returns an empty list
- **Then** I see "The database is empty" and the command to load the logs

Tests: `skills/SkillsScreen.test.tsx` (screen), `skills/screen.test.ts`.

## Diagrams

The flowchart is at the top ("Flow"). Each diagram below answers one question about the same screen. They need Mermaid 12 or newer (`ui/` has 12.4.1).

### Sequence: who calls whom when the screen opens

```mermaid
sequenceDiagram
    actor Owner
    participant UI as Skills screen (React)
    participant Vite as Vite dev server :5173
    participant API as Backend :8080
    participant DB as PostgreSQL
    Owner->>UI: open the studio
    UI->>Vite: GET /api/skills
    Vite->>API: proxy /api/skills
    API->>DB: skills from session_event
    DB-->>API: rows
    API-->>UI: JSON list, last call first
    alt list has skills
        UI-->>Owner: Needs you + All skills (List or Board)
    else empty list
        UI-->>Owner: The database is empty, load the logs
    else error, 5xx or no answer
        UI-->>Owner: The server does not answer, start it
    end
    Owner->>UI: chip, j / k, Enter, ⌘K
    Note over UI: filters, cursor and panel work in the browser, no new request
```

### Event modeling: what the owner does, what it changes, what the screen reads

```mermaid
eventmodeling
tf 01 ui Studio.OpenStudio
tf 02 cmd Skills.LoadSkills
tf 03 evt Skills.SkillsLoaded { skills: Skill[] }
tf 04 rmo Skills.SkillGroups { attention, stale, healthy }
tf 05 ui Studio.SkillsScreen
tf 06 cmd Skills.ApplyFilter { chip: all | failed | stale }
tf 07 evt Skills.FilterChanged
tf 08 rmo Skills.FilteredList ->> 05
tf 09 cmd Skills.OpenSkill { skillName }
tf 10 evt Skills.SkillSelected
tf 11 rmo Skills.SkillDetails
```

### Agentflow: a problem the screen finds, and how it gets fixed

The fix goes through the studio. The "Ask agent to fix" button is greyed out until a backend exists.

```mermaid
agentflow-beta TB
    open["Owner opens Skills & hooks"]@{ shape: action }
    problem["Failing or no calls for 30+ days?"]@{ shape: decision }
    card["Card in Needs you"]@{ shape: action }
    ask["Ask agent to fix (later: needs a backend)"]@{ shape: task }
    agent["Agent reads this file, then the skill"]@{ shape: task }
    scen["docs/scenarios/skills-screen.md"]@{ shape: refdoc }
    pr["PR with test, diagrams and stamp"]@{ shape: action }
    done["Nothing to do"]@{ shape: action }
    open --> problem
    problem -- yes --> card
    problem -- no --> done
    card --> ask
    ask --> agent
    agent -.- scen
    agent --> pr
```

### C4: the parts behind the screen

```mermaid
C4Container
    title Skills & hooks screen
    Person(owner, "Owner", "Looks at skills in the browser")
    System_Boundary(studio, "AI workflow studio") {
        Container(ui, "Skills screen", "React, Vite", "ui/src/skills/")
        Container(api, "Skill list API", "Java, Spring Boot", "GET /api/skills")
        ContainerDb(db, "Database", "PostgreSQL", "session_event")
        Container(loader, "Log loader", "Spring profile load", "reads session logs")
    }
    System_Ext(logs, "Claude Code session logs", "~/.claude/projects")
    Rel(owner, ui, "opens, filters, moves with keys")
    Rel(ui, api, "GET /api/skills", "JSON via the Vite proxy")
    Rel(api, db, "SQL")
    Rel(loader, logs, "reads JSONL")
    Rel(loader, db, "writes events")
```

### Requirement: each scenario and the test that verifies it

```mermaid
requirementDiagram
    requirement SKILLS_S1 {
        id: "SKILLS-S1"
        text: "three groups in order, most calls first"
        risk: low
        verifymethod: test
    }
    requirement SKILLS_S2 {
        id: "SKILLS-S2"
        text: "up to 6 cards, failures first"
        risk: low
        verifymethod: test
    }
    requirement SKILLS_S3 {
        id: "SKILLS-S3"
        text: "chips filter the list and the count"
        risk: low
        verifymethod: test
    }
    requirement SKILLS_S4 {
        id: "SKILLS-S4"
        text: "keys move by the physical key, any layout"
        risk: high
        verifymethod: test
    }
    requirement SKILLS_S5 {
        id: "SKILLS-S5"
        text: "Board columns, choice remembered"
        risk: low
        verifymethod: test
    }
    requirement SKILLS_S6 {
        id: "SKILLS-S6"
        text: "details panel, width 280 to 720 remembered"
        risk: low
        verifymethod: test
    }
    requirement SKILLS_S7 {
        id: "SKILLS-S7"
        text: "menu fold and command palette"
        risk: medium
        verifymethod: test
    }
    requirement SKILLS_S8 {
        id: "SKILLS-S8"
        text: "messages for empty database and server down"
        risk: medium
        verifymethod: test
    }
    element screen_test {
        type: "screen test"
        docref: "ui/src/skills/SkillsScreen.test.tsx"
    }
    screen_test - verifies -> SKILLS_S1
    screen_test - verifies -> SKILLS_S2
    screen_test - verifies -> SKILLS_S3
    screen_test - verifies -> SKILLS_S4
    screen_test - verifies -> SKILLS_S5
    screen_test - verifies -> SKILLS_S6
    screen_test - verifies -> SKILLS_S7
    screen_test - verifies -> SKILLS_S8
```

### Use case: what the owner can do here

```mermaid
usecase-beta
direction LR
actor Owner("Owner")
systemBoundary "Skills & hooks screen"
  See("See skills by group")
  Needs("See what needs me")
  Filter("Filter the list")
  Keys("Move with the keyboard")
  Board("Switch to Board")
  Details("Open skill details")
  Palette("Run a command")
  Fix("Fix or delete a skill (later)")
end
Owner --> See
Owner --> Needs
Owner --> Filter
Owner --> Keys
Owner --> Board
Owner --> Palette
Needs ..> : include Details
Keys ..> : extend Details
Fix ..> : extend Needs
```
