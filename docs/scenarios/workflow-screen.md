# Workflow screen: user scenarios

Status: reference · Checked: 2026-12-27
Code: `ui/src/flow/**`
Diagrams are actual after PR #23 on 2026-12-25 23:39:31

What the owner does on the "Workflow" screen (`ui/src/flow/`) and what the screen shows: the skills as they are used now, and a draft with the edits the owner picks.
Data: `GET /api/skill-calls` and `GET /api/hooks` (see [skills spec](../specs/skills.md)).
The draft lives only in the browser: the studio changes no skill, hook or file. "Check the draft" is greyed out until the Runs screen exists.

Each scenario has an ID (`WORKFLOW-S1`…). A screen test carries the ID in its name, and `ui/src/scenarios.test.ts` fails when an ID has no test. All flows of the studio: [README](README.md).

## Flow

```mermaid
flowchart TD
    A[Press Workflow in the menu] --> K{GET /api/skill-calls and /api/hooks}
    K -- one of them fails --> E[Message: did not load, start the studio again]
    K -- no skill calls --> F[Message: no skill calls yet]
    K -- calls --> M[Two maps: Now and Draft, suggestions on the right]
    M -- period, number on blocks or arrows --> M
    M -- click a block --> B[Numbers of the block and its edits]
    B -- All suggestions --> M
    M -- pick a suggestion --> D[Draft and the list of changes are updated]
    B -- pick an edit --> D
    D --> M
    M -- Make my own edit --> O[Form: change, remove, add, split, own process]
    B -- Make my own edit of this block --> O
    O -- something is missing --> O
    O -- Add to the draft --> D
    M -- Check the draft --> X[Greyed out with soon: nothing happens]
```

## Scenarios

### WORKFLOW-S1. See the workflow as it is used
- **Given** the logs hold skill calls
- **When** I open the Workflow screen
- **Then** I see two maps, "Now" and "Draft"; a block is a skill, an arrow says that one skill was called after another in the same session
- **And** the period is the last 14 days up to the last day with a call; I can pick 7 days or all
- **And** I choose the number on the blocks (calls, tokens, context, time) and on the arrows (how often, time between)
- **And** "Not on the map" lists skills without a drawn arrow, and hooks; an arrow used once is not drawn when others are used more often
- **Given** the logs hold no skill calls
- **Then** the screen says so and what to do
- **Given** the server does not answer
- **Then** the screen says "The workflow did not load" and shows the command to start the studio

Tests: `flow/WorkflowScreen.test.tsx` (screen), `flow/flow.test.ts` (logic). The drawn maps need a real browser: `ui/e2e/workflow.spec.ts`.

### WORKFLOW-S2. See the numbers of one block
- **When** I click a block on a map or in "Not on the map"
- **Then** the panel on the right opens, even when it was closed
- **And** a skill shows its calls per day, its four numbers with their rank, who called it, and what comes before and after it
- **And** a hook shows its runs and errors, counted over all logs and not over the period
- **And** below are the edits about this block
- **When** I press "All suggestions"
- **Then** the list of suggestions is back

Tests: `flow/WorkflowScreen.test.tsx` (screen), `ui/e2e/workflow.spec.ts` (a click on the drawn map).

### WORKFLOW-S3. Pick suggestions
- **Given** a script, not an AI, found numbers that stand out: a failing hook or skill, two skills used as one habit, a skill that fills the context or writes many tokens
- **When** I press a suggestion
- **Then** the draft changes and "Now" stays; "What changes in the draft" lists the touched blocks
- **And** the maps show only the changed blocks and their neighbours, until I tick "Show the whole workflow"
- **And** when two edits touch one block, a warning says that their texts have to be joined
- **And** pressing it again takes it out of the draft
- **When** I switch to "One edit"
- **Then** only the last pick stays, so I know what caused a difference
- **And** the picks are remembered in the browser

Tests: `flow/WorkflowScreen.test.tsx` (screen), `flow/flow.test.ts` (logic), `ui/e2e/workflow.spec.ts` (the drawn maps).

### WORKFLOW-S4. Make my own edit
- **When** I press "Make my own edit"
- **Then** a form opens: change, remove, add, split a block, or give it its own process
- **When** something is missing and I press "Add to the draft"
- **Then** the form says what
- **When** the form is complete
- **Then** the edit is in the draft and in the list, marked "my edit"; I can delete it
- **And** "Check the draft" is greyed out until the Runs screen exists

Tests: `flow/WorkflowScreen.test.tsx` (screen), `flow/flow.test.ts` (logic).

## Diagrams

The flowchart is at the top ("Flow"). Each diagram below answers one question about the same screen. They need Mermaid 12 or newer (`ui/` has 12.4.1).

### Sequence: who calls whom

```mermaid
sequenceDiagram
    actor Owner
    participant Shell as Shell (App.tsx)
    participant UI as Workflow screen (React)
    participant API as Backend
    participant DB as PostgreSQL
    participant Store as Browser storage
    Owner->>Shell: Workflow
    Shell->>UI: load its code, show
    par
        UI->>API: GET /api/skill-calls
        API->>DB: skill_call_usage
        API-->>UI: calls, oldest first
    and
        UI->>API: GET /api/hooks
        API->>DB: hook_catalog
        API-->>UI: hooks
    end
    alt calls came
        UI->>Store: read aiw.workflow.draft
        UI->>UI: count blocks, arrows, suggestions
        UI-->>Owner: Now, Draft, Suggestions
    else no calls
        UI-->>Owner: No skill calls in the logs yet
    else error or no answer
        UI-->>Owner: The workflow did not load
    end
    Owner->>UI: pick a suggestion or add an own edit
    UI->>Store: write aiw.workflow.draft
    UI-->>Owner: new Draft, Now stays
    Note over UI: period, numbers and edits work in the browser, no new request
```

### Event modeling: what the owner does, what it changes, what the screen reads

```mermaid
eventmodeling
tf 01 ui Studio.WorkflowScreen
tf 02 cmd Workflow.LoadCalls
tf 03 evt Workflow.CallsLoaded
tf 04 rmo Workflow.MapNow ->> 01
tf 05 cmd Workflow.OpenBlock
tf 06 evt Workflow.BlockSelected
tf 07 rmo Workflow.BlockNumbers
tf 08 cmd Workflow.PickEdit
tf 09 evt Workflow.DraftChanged
tf 10 rmo Workflow.MapDraft
```

### Agentflow: from a number to a tried edit

The check of a draft is a later step: today the path ends at the draft.

```mermaid
agentflow-beta TB
    open["Owner opens Workflow"]@{ shape: action }
    rules["Script finds numbers that stand out"]@{ shape: task }
    stands["Is there a suggestion the owner wants?"]@{ shape: decision }
    pick["Owner picks it"]@{ shape: action }
    own["Owner makes an own edit"]@{ shape: action }
    draft["Draft map shows what changes"]@{ shape: task }
    check["Check the draft (later: Runs screen)"]@{ shape: task }
    scen["docs/scenarios/workflow-screen.md"]@{ shape: refdoc }
    open --> rules
    rules -.- scen
    rules --> stands
    stands -- yes --> pick
    stands -- no --> own
    pick --> draft
    own --> draft
    draft --> check
```

### C4: the parts behind the screen

```mermaid
C4Container
    title Workflow screen
    Person(owner, "Owner", "Looks for what to change in the workflow")
    System_Boundary(studio, "AI workflow studio") {
        Container(ui, "Workflow screen", "React, LikeC4", "ui/src/flow/")
        ContainerDb(store, "Browser storage", "localStorage", "picked and own edits")
        Container(api, "Skill and hook list API", "Java, Spring Boot", "GET /api/skill-calls, /api/hooks")
        ContainerDb(db, "Database", "PostgreSQL", "views skill_call_usage, hook_catalog")
        Container(loader, "Log loader", "Spring", "reads changed logs every minute")
    }
    System_Ext(logs, "Claude Code session logs", "~/.claude/projects")
    Rel(owner, ui, "opens, picks edits")
    Rel(ui, store, "the draft")
    Rel(ui, api, "GET", "JSON via the Vite proxy")
    Rel(api, db, "SQL")
    Rel(loader, logs, "reads JSONL")
    Rel(loader, db, "writes calls, tokens, hooks")
```

### Requirement: each scenario and the test that verifies it

```mermaid
requirementDiagram
    requirement WORKFLOW_S1 {
        id: "WORKFLOW-S1"
        text: "map of the skills in use, the rest listed below"
        risk: high
        verifymethod: test
    }
    requirement WORKFLOW_S2 {
        id: "WORKFLOW-S2"
        text: "a click on a block opens its numbers and edits"
        risk: medium
        verifymethod: test
    }
    requirement WORKFLOW_S3 {
        id: "WORKFLOW-S3"
        text: "a picked edit changes the draft, not Now, remembered"
        risk: high
        verifymethod: test
    }
    requirement WORKFLOW_S4 {
        id: "WORKFLOW-S4"
        text: "own edit, with a message when something is missing"
        risk: medium
        verifymethod: test
    }
    element screen_test {
        type: "screen test"
        docref: "ui/src/flow/WorkflowScreen.test.tsx"
    }
    element logic_test {
        type: "unit test"
        docref: "ui/src/flow/flow.test.ts"
    }
    screen_test - verifies -> WORKFLOW_S1
    screen_test - verifies -> WORKFLOW_S2
    screen_test - verifies -> WORKFLOW_S3
    screen_test - verifies -> WORKFLOW_S4
    logic_test - verifies -> WORKFLOW_S1
    logic_test - verifies -> WORKFLOW_S3
    logic_test - verifies -> WORKFLOW_S4
```

### Use case: what the owner can do here

```mermaid
usecase-beta
direction LR
actor Owner("Owner")
systemBoundary "Workflow screen"
  See("See the workflow as it is used")
  Numbers("See the numbers of a block")
  Pick("Pick suggestions")
  Own("Make an own edit")
  Draft("See what changes in the draft")
  Check("Check the draft (later)")
end
Owner --> See
Owner --> Numbers
Owner --> Pick
Owner --> Own
Pick ..> : include Draft
Own ..> : include Draft
Check ..> : extend Draft
```
