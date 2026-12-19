#!/usr/bin/env python3
"""A PR that changes a screen's code sets its own number in that screen's scenario file.

Each screen file in docs/scenarios/ starts with two lines (docs/scenarios/README.md, "Rules"):
    Code: `ui/src/skills/**`
    Diagrams are actual after PR #N on YYYY-MM-DD HH:MM:SS
If the PR changes a file under a Code mask and N is not this PR, the check fails.

Usage, from the repo root: BASE=<base sha> PR=<number> python3 scripts/scenario_check.py
Without PR (a push to main) only the stamps are checked. Exit code: 0 = all good, 1 = errors.
"""
import os
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path

SCENARIOS_DIR = "docs/scenarios"
CODE_RE = re.compile(r"^Code: (.+)$", re.MULTILINE)
STAMP_RE = re.compile(r"^Diagrams are actual after PR #(\d+) on (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})$", re.MULTILINE)
STAMP_HINT = "Diagrams are actual after PR #{pr} on YYYY-MM-DD HH:MM:SS"


def code_masks(text):
    found = CODE_RE.search(text)
    return re.findall(r"`([^`]+)`", found.group(1)) if found else []


def stamp_pr(text):
    found = STAMP_RE.search(text)
    return int(found.group(1)) if found else None


def matches(path, mask):
    """git-style glob: ** crosses folders, * does not."""
    pattern = "".join(".*" if part == "**" else "[^/]*" if part == "*" else re.escape(part) for part in re.split(r"(\*\*|\*)", mask))
    return re.fullmatch(pattern, path) is not None


def check(files, changed, pr):
    """files: {path: text} of docs/scenarios/*.md; changed: paths changed by the PR; pr: its number or None."""
    errors = []
    for path, text in sorted(files.items()):
        masks = code_masks(text)
        if not masks:
            continue  # not a screen file, e.g. README.md
        found = STAMP_RE.search(text)
        if not found:
            errors.append(f"{path}: no stamp line, add: {STAMP_HINT.format(pr=pr or 'N')}")
            continue
        try:
            datetime.strptime(found.group(2), "%Y-%m-%d %H:%M:%S")
        except ValueError:
            errors.append(f"{path}: the stamp has no valid date: {found.group(2)}")
            continue
        touched = [c for c in changed if any(matches(c, m) for m in masks)]
        if pr is not None and touched and int(found.group(1)) != pr:
            errors.append(
                f"{path}: this PR changes {', '.join(touched)}. Check the scenarios and diagrams, "
                f"then set: {STAMP_HINT.format(pr=pr)} (UTC)"
            )
    return errors


def main():
    root = Path.cwd()
    files = {str(p.relative_to(root)): p.read_text(encoding="utf-8") for p in sorted((root / SCENARIOS_DIR).glob("*.md"))}
    pr = int(os.environ["PR"]) if os.environ.get("PR") else None
    changed = []
    if pr is not None:
        base = os.environ["BASE"]
        out = subprocess.run(["git", "diff", "--name-only", f"{base}...HEAD"], check=True, stdout=subprocess.PIPE, encoding="utf-8")
        changed = out.stdout.split()
    errors = check(files, changed, pr)
    for e in errors:
        print(f"::error::{e}")
    print(f"scenario-check: {len(files)} files, {len(changed)} changed paths, {len(errors)} errors")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
