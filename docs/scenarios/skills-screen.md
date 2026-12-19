# Skills & hooks screen: user scenarios

Status: reference · Checked: 2026-12-19

What the owner does on the "Skills & hooks" screen (`ui/src/skills/`) and what the screen shows.
Data: `GET /api/skills` (see [skills spec](../specs/skills.md)). Hooks are not on the screen yet.
The studio does not change skills. Fix and Delete are shown greyed out until a backend exists; problems the screen finds are fixed through the studio once it can.

Each scenario names the test that proves it today. "Not covered" means no automated test yet: there are no render or end-to-end tests in `ui/`.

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

### S1. See all skills grouped by status
- **Given** the server returns skills
- **When** I open the screen in List view
- **Then** I see three groups in this order: "Needs attention" (failed model calls), "No calls for 30+ days", "Alive"
- **And** a skill with failures is in "Needs attention" even when it is also old
- **And** inside a group skills go by calls, most first; each line shows calls by me / by the model, last call and failures

Tests: `skills/model.test.ts` (groups, order). Lines on screen: not covered.

### S2. See what needs me first
- **Given** some skills have failures and some have no calls for 30+ days
- **When** I open the screen
- **Then** "Needs you" shows up to 6 cards: skills with failures first (most failures first), then old skills (oldest first)
- **And** each card has Open; a failing one also has "Ask agent to fix", an old one "Delete" (both greyed out for now)

Tests: `skills/model.test.ts` (`topActions`). Cards on screen: not covered.

### S3. Filter: with failures / no calls for 30+ days
- **Given** the List or Board view
- **When** I press the chip "With failures" or "No calls 30+ days"
- **Then** only matching skills stay, and the count next to "All skills" changes right above the list
- **And** "30+ days" is counted from the moment the screen opened

Tests: `skills/filters.test.ts`. Chips on screen: not covered.

### S4. Move through the list with the keyboard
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

Tests: `skills/nav.test.ts`. Key handling on screen: not covered.

### S5. Board view
- **Given** the "All skills" section
- **When** I switch to Board
- **Then** I see the same three groups as columns with counters and cards
- **And** the choice of List or Board is remembered in the browser

Tests: not covered.

### S6. Details panel
- **When** I open a skill (Enter, a click, Open on a card, or "Recently called" in the menu)
- **Then** the panel shows last call, calls by me and by the model, failed model calls and the source (my skill or a plugin; plugin skills cannot be deleted here)
- **When** I drag the panel's left edge
- **Then** the width follows between 280 and 720 px and is remembered in the browser

Tests: `skills/format.test.ts` (width limits, "last call" words), `skills/model.test.ts` (`isPlugin`). Panel on screen: not covered.

### S7. Menu and commands
- **When** I press ⌘B or the button in the menu corner
- **Then** the left menu folds to icons or opens with labels and "Recently called"; the state is remembered
- **When** I press ⌘K
- **Then** the command palette opens: filters, Board / List, fold groups, fold the menu, open any skill by name

Tests: `skills/nav.test.ts` (which key is which action). Menu and palette on screen: not covered.

### S8. Empty database or server down
- **Given** the server does not answer, or answers with an error
- **When** I open the screen
- **Then** I see "The server does not answer" and the command to start it
- **Given** the server returns an empty list
- **Then** I see "The database is empty" and the command to load the logs

Tests: `skills/screen.test.ts`.
