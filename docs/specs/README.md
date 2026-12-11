# Spec map

Status: reference · Checked: 2026-12-11

One row per module. A file belongs to the module whose mask matches it.
New module: copy [TEMPLATE.md](TEMPLATE.md), add a row, ask the owner for the rules file.

- **Code** and **Tests**: path masks (git glob), comma-separated, each in backticks. CI fails if a mask matches no file.
- **Rules**: `.claude/rules/<module>.md`, added by the owner only. CI fails if it is missing, if its frontmatter does not parse, or if its `paths:` differ from Code + Tests.
- Status and `Checked: <date>` live in the spec itself, not here. CI reports how many commits touched the module's code since that date.

| Spec | Module | Code | Tests | Rules |
|---|---|---|---|---|

No modules yet. The first one is the JSONL parser.
