# <Module name>

Status: as-built · Checked: YYYY-MM-DD

<!--
How to use: copy to docs/specs/<module>.md, add a row to docs/specs/README.md, ask the owner for .claude/rules/<module>.md.
A spec says what is true now. Why it is so lives in docs/adr/. Do not copy ADR text here: link it.
Delete these comments in the copy.
-->

## Purpose and flow
<!-- At most 5 lines: what the module is for, what comes in, what goes out, who calls it. -->

## Statements
<!--
One line per checkable statement. ID = <MODULE>-<KIND>-<n>, never reused, never renumbered.
KIND: INV (invariant), API (contract other code reads), ERR (error behaviour).
Each ID has at least one test tagged with it: @Tag("PARSER-INV-1"). CI fails otherwise.
A removed statement keeps its line as "~~PARSER-INV-3~~ removed: <reason>" so the ID is not reused.
-->
- `PARSER-INV-1` — <what is always true>.
- `PARSER-API-1` — <shape or behaviour another side relies on>.

## Decisions
<!-- What we chose, each with "because ..." or a link to an ADR. No decision without a reason. -->
- <Decision>, because <reason>. / <Decision>: see [ADR NNNN](../adr/NNNN-slug.md).

## Not covered by tests
<!-- True statements no test checks yet, and why. The reviewer looks here for statements that went wrong. -->
- <Statement> — <why no test: e.g. needs a real model, timing>.

## What goes into a spec, what stays out
Keep:
- behaviour, invariants, contracts, error behaviour;
- decisions with their reason or ADR link;
- limits and known gaps.

Leave out:
- task numbers (`AIW-…`): CI fails on them;
- lists of files and classes: the map has path masks;
- history ("first we tried …"), plans, open questions: they go to the ADR or the task notes;
- copies of ADR text.
