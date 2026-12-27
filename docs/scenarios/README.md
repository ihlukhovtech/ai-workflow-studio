# User flows of the studio

Status: reference · Checked: 2026-12-28

All user flows of the studio, screen by screen. One row is one flow: what the owner does and what the studio shows.
Each screen file has its scenarios in Given / When / Then and 7 Mermaid diagrams: flowchart, sequence, event modeling, agentflow, C4, requirement, use case. Write agentflow as `agentflow-beta` and use case as `usecase-beta`: GitHub draws them only with these keywords.

## Rules
- A scenario has an ID: `SHELL-F1`, `SKILLS-S1`. A screen test carries the ID in its name. `ui/src/scenarios.test.ts` fails when an ID in a screen file has no test, when a row here has no scenario, or when a screen file lacks one of the 7 diagram types.
- Each screen file starts with `Code:` (the files it describes) and `Diagrams are actual after PR #N on YYYY-MM-DD HH:MM:SS` (UTC). A PR that changes those files sets its own number there: `scripts/scenario_check.py` fails the PR otherwise. Setting the stamp means "I checked the scenarios and diagrams, they are true after this PR".
- A bug or a flow change in `ui/`: read the screen file first, then the code (`AGENTS.md`, "Docs").

## Flows

| ID | Screen | The owner does | The studio shows | Test |
|---|---|---|---|---|
| SHELL-F1 | [Shell](shell.md) | Opens the studio | Skills, marked current | `App.test.tsx` |
| SHELL-F2 | [Shell](shell.md) | Presses the menu corner button or ⌘B | Menu folds to icons and back, remembered | `App.test.tsx` |
| SHELL-F3 | [Shell](shell.md) | Opens Workflow spike and goes back | The spike, then the skills again | `App.test.tsx` |
| SHELL-F4 | [Shell](shell.md) | Presses a planned item | Nothing: greyed out with "soon" | `App.test.tsx` |
| SHELL-F5 | [Shell](shell.md) | Presses a skill in Recently called | Skills with its details | `App.test.tsx` |
| SKILLS-S1 | [Skills](skills-screen.md) | Opens the List | Three groups in order, most calls first | `skills/SkillsScreen.test.tsx` |
| SKILLS-S2 | [Skills](skills-screen.md) | Looks at Needs you | Up to 6 cards, failures first | `skills/SkillsScreen.test.tsx` |
| SKILLS-S3 | [Skills](skills-screen.md) | Presses a filter chip | Only matching skills, new count | `skills/SkillsScreen.test.tsx` |
| SKILLS-S4 | [Skills](skills-screen.md) | j / k, ⌘↓ / ⌘↑, Enter, Esc, any layout | Cursor moves, groups fold, details open | `skills/SkillsScreen.test.tsx` |
| SKILLS-S5 | [Skills](skills-screen.md) | Switches to Board | Three columns, choice remembered | `skills/SkillsScreen.test.tsx` |
| SKILLS-S6 | [Skills](skills-screen.md) | Opens a skill, drags the panel edge | Details, width 280–720 px remembered | `skills/SkillsScreen.test.tsx` |
| SKILLS-S7 | [Skills](skills-screen.md) | ⌘B, ⌘K and a command | Menu folds; palette runs the command | `skills/SkillsScreen.test.tsx` |
| SKILLS-S8 | [Skills](skills-screen.md) | Opens with the server down or an empty database | A message and the command to fix it | `skills/SkillsScreen.test.tsx` |
| HOOKS-S1 | [Hooks](hooks-screen.md) | Presses Hooks in the menu | Every hook with runs, errors, blocks and time; full names | `hooks/HooksScreen.test.tsx`, `ui/e2e/hooks.spec.ts` |
| HOOKS-S2 | [Hooks](hooks-screen.md) | Sees a red dot in the menu, opens the broken hook | Why it failed and its command | `hooks/HooksScreen.test.tsx`, `ui/e2e/hooks.spec.ts` |
| HOOKS-S3 | [Hooks](hooks-screen.md) | j / k, Enter, Esc, ⌘K | Focus moves, details open and close | `hooks/HooksScreen.test.tsx` |
| WORKFLOW-S1 | [Workflow](workflow-screen.md) | Opens Workflow, picks a period and a number | The map of skills in use; what is not on the map is listed below | `flow/WorkflowScreen.test.tsx`, `ui/e2e/workflow.spec.ts` |
| WORKFLOW-S2 | [Workflow](workflow-screen.md) | Clicks a block | Its numbers, what comes before and after it, its edits | `flow/WorkflowScreen.test.tsx`, `ui/e2e/workflow.spec.ts` |
| WORKFLOW-S3 | [Workflow](workflow-screen.md) | Picks suggestions, one or a set | The draft changes, "Now" does not; remembered | `flow/WorkflowScreen.test.tsx`, `ui/e2e/workflow.spec.ts` |
| WORKFLOW-S4 | [Workflow](workflow-screen.md) | Makes an own edit | The form says what is missing, then the edit is in the draft | `flow/WorkflowScreen.test.tsx` |
| W1 | Workflow spike | Switches the tabs Mermaid / LikeC4 / Archify | The `/do` graph drawn three ways | not covered: the spike's future is open |
| W2 | Workflow spike | Clicks a node | Step details on the right | not covered: the spike's future is open |

Outside the screens: loading the logs (`./mvnw spring-boot:run -Dspring-boot.run.profiles=load`) is covered by the parser's Java tests ([parser spec](../specs/parser.md)).

"Find a problem, fix it" ends at "find" for now: Fix and Delete are greyed out until a backend exists (SKILLS-S2). Problems the studio finds are fixed through the studio.
