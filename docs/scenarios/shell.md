# Studio shell: user scenarios

Status: reference · Checked: 2026-12-26
Code: `ui/src/App.tsx`, `ui/src/ui/**`
Diagrams are actual after PR #23 on 2026-12-25 23:39:31

The shell is what stays on every screen: the left menu, its "Recently called" feed and the switch between screens (`ui/src/App.tsx`).
Screens behind it: [Workflow](workflow-screen.md), [Skills](skills-screen.md), [Hooks](hooks-screen.md). The Workflow spike is listed in the [README](README.md) only: what to do with it is open.

Each scenario has an ID (`SHELL-F1`…). A screen test carries the ID in its name, and `ui/src/scenarios.test.ts` fails when an ID has no test.

## Flow

```mermaid
flowchart TD
    A[Open the studio] --> S[Skills, marked current]
    S -- ⌘B or corner button --> M[Menu folds to icons / opens with labels]
    M --> S
    S -- Hooks --> H[Hooks, a red dot in the menu when one fails]
    H -- Skills --> S
    H -- Recently called --> P
    S -- Workflow --> F[Workflow: the map now and a draft, loaded when opened]
    F -- Skills --> S
    F -- Recently called --> P
    S -- Workflow spike --> W[Workflow spike: /do drawn three ways]
    W -- Skills --> S
    S -- planned item --> X[Greyed out with soon: nothing happens]
    S -- Recently called --> P[Skills with the skill details open]
    W -- Recently called --> P
```

## Scenarios

### SHELL-F1. Open the studio
- **When** I open the studio
- **Then** "Skills" opens, and its menu item is marked as the current screen

Tests: `App.test.tsx`.

### SHELL-F2. Fold the menu
- **When** I press the button in the menu corner (or ⌘B, see [SKILLS-S7](skills-screen.md))
- **Then** the menu folds to icons, without labels and "Recently called"; pressing again opens it
- **And** the state is remembered in the browser

Tests: `App.test.tsx`, `skills/SkillsScreen.test.tsx` (⌘B).

### SHELL-F3. Go to the Workflow spike and back
- **When** I press "Workflow spike" in the menu
- **Then** the spike opens: the `/do` workflow with the tabs Mermaid, LikeC4, Archify
- **When** I press "Skills"
- **Then** the skills screen is back

Tests: `App.test.tsx` (the way there and back; the diagrams on the spike are not tested).

### SHELL-F4. Planned screens
- **Given** the menu items Runs and tests, Sessions, Pro limit
- **Then** they are greyed out with "soon", and a click does nothing

Tests: `App.test.tsx`.

### SHELL-F5. Open a recently called skill
- **Given** the menu is open
- **Then** "Recently called" shows up to 6 skills, newest call first, red when the skill has failures
- **When** I press one, on any screen
- **Then** "Skills" opens with the details of that skill

Tests: `App.test.tsx`.

## Diagrams

The flowchart is at the top ("Flow"). They need Mermaid 12 or newer (`ui/` has 12.4.1).

### Sequence: switching screens

```mermaid
sequenceDiagram
    actor Owner
    participant Shell as Shell (App.tsx)
    participant Store as Browser storage
    participant Skills as Skills screen
    participant Hooks as Hooks screen
    participant Flow as Workflow screen
    participant Spike as Workflow spike
    Owner->>Shell: open the studio
    Shell->>Store: read aiw.menu.open
    Shell->>Skills: show, load /api/skills and /api/hooks once
    Owner->>Shell: ⌘B or corner button
    Shell->>Store: write aiw.menu.open
    Owner->>Shell: Hooks
    Shell->>Hooks: show
    Owner->>Shell: Workflow
    Shell->>Flow: load its code, show
    Note over Flow: loads its own data
    Owner->>Shell: Workflow spike
    Shell->>Spike: show
    Owner->>Shell: a skill in Recently called
    Shell->>Skills: show with the skill selected
```

### Event modeling: shell events

```mermaid
eventmodeling
tf 01 ui Shell.Menu
tf 02 cmd Shell.ToggleMenu
tf 03 evt Shell.MenuToggled { open: boolean }
tf 04 rmo Shell.MenuState ->> 01
tf 05 cmd Shell.OpenScreen { screen: workflow | skills | hooks | spike }
tf 06 evt Shell.ScreenOpened
tf 07 cmd Shell.OpenRecentSkill { skillName }
tf 08 evt Shell.SkillSelected
tf 09 rmo Shell.CurrentScreen
```

### Agentflow: a bug report about the shell

```mermaid
agentflow-beta TB
    bug["Owner reports: the menu does something wrong"]@{ shape: action }
    read["Agent reads this file first"]@{ shape: task }
    scen["docs/scenarios/shell.md"]@{ shape: refdoc }
    known["Does a scenario describe it?"]@{ shape: decision }
    test["Write a failing screen test with the ID"]@{ shape: task }
    add["Add a scenario, ask the owner"]@{ shape: task }
    fix["Fix App.tsx, update diagrams and stamp"]@{ shape: action }
    bug --> read
    read -.- scen
    read --> known
    known -- yes --> test
    known -- no --> add
    add --> test
    test --> fix
```

### C4: where the shell sits

```mermaid
C4Container
    title Studio shell
    Person(owner, "Owner")
    System_Boundary(studio, "AI workflow studio, browser part") {
        Container(shell, "Shell", "React", "App.tsx: menu, Recently called, screen switch")
        Container(flow, "Workflow screen", "React, LikeC4", "ui/src/flow/")
        Container(skills, "Skills screen", "React", "ui/src/skills/")
        Container(hooks, "Hooks screen", "React", "ui/src/hooks/")
        Container(spike, "Workflow spike", "React, Mermaid, LikeC4", "kept from the prototype")
        ContainerDb(store, "Browser storage", "localStorage", "menu, view, panel width")
    }
    Container_Ext(api, "Backend", "Spring Boot", "GET /api/skills, /api/hooks, /api/skill-calls")
    Rel(owner, shell, "clicks, ⌘B")
    Rel(shell, flow, "shows")
    Rel(shell, skills, "shows")
    Rel(shell, hooks, "shows")
    Rel(shell, spike, "shows")
    Rel(shell, store, "menu state")
    Rel(shell, api, "skills and hooks, once")
    Rel(flow, api, "skill calls and hooks, when opened")
```

### Requirement: shell scenarios and their tests

```mermaid
requirementDiagram
    requirement SHELL_F1 {
        id: "SHELL-F1"
        text: "opens on Skills and hooks, marked current"
        risk: low
        verifymethod: test
    }
    requirement SHELL_F2 {
        id: "SHELL-F2"
        text: "menu folds to icons, state remembered"
        risk: low
        verifymethod: test
    }
    requirement SHELL_F3 {
        id: "SHELL-F3"
        text: "to the Workflow spike and back"
        risk: low
        verifymethod: test
    }
    requirement SHELL_F4 {
        id: "SHELL-F4"
        text: "planned screens greyed out"
        risk: low
        verifymethod: test
    }
    requirement SHELL_F5 {
        id: "SHELL-F5"
        text: "Recently called opens the skill from any screen"
        risk: medium
        verifymethod: test
    }
    element app_test {
        type: "screen test"
        docref: "ui/src/App.test.tsx"
    }
    app_test - verifies -> SHELL_F1
    app_test - verifies -> SHELL_F2
    app_test - verifies -> SHELL_F3
    app_test - verifies -> SHELL_F4
    app_test - verifies -> SHELL_F5
```

### Use case: what the owner does with the shell

```mermaid
usecase-beta
direction LR
actor Owner("Owner")
systemBoundary "Studio shell"
  Open("Open the studio")
  Fold("Fold or open the menu")
  Switch("Switch screens")
  Recent("Open a recently called skill")
  Planned("See planned screens")
end
Owner --> Open
Owner --> Fold
Owner --> Switch
Owner --> Recent
Owner --> Planned
Recent ..> : include Switch
```
