# Spec map

Status: reference · Checked: 2026-12-14

One row per module. A file belongs to the module whose mask matches it.
New module: copy [TEMPLATE.md](TEMPLATE.md), add a row, ask the owner for the rules file.

- **Code** and **Tests**: path masks (git glob), comma-separated, each in backticks. CI fails if a mask matches no file.
- **Rules**: `.claude/rules/<module>.md`, added by the owner only. CI fails if it is missing, if its frontmatter does not parse, or if its `paths:` differ from Code + Tests.
- Status and `Checked: <date>` live in the spec itself, not here. CI reports how many commits touched the module's code since that date.

| Spec | Module | Code | Tests | Rules |
|---|---|---|---|---|
| [parser.md](parser.md) | Session log parser | `src/main/java/dev/aiw/studio/sessionlog/**`, `src/main/resources/db/migration/*.sql`, `src/main/resources/application-load.properties` | `src/test/java/dev/aiw/studio/sessionlog/**` | `.claude/rules/parser.md` |
| [sessions.md](sessions.md) | Session list API | `src/main/java/dev/aiw/studio/sessions/**` | `src/test/java/dev/aiw/studio/sessions/**` | `.claude/rules/sessions.md` |
| [skills.md](skills.md) | Skill list API | `src/main/java/dev/aiw/studio/skills/**` | `src/test/java/dev/aiw/studio/skills/**` | `.claude/rules/skills.md` |
| [runs.md](runs.md) | Runs: verdict on an edit, hook check, local requests only | `src/main/java/dev/aiw/studio/runs/**` | `src/test/java/dev/aiw/studio/runs/**` | `.claude/rules/runs.md` |
