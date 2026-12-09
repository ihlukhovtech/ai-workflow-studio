#!/usr/bin/env python3
"""PreToolUse hook: a change to an EXISTING test asks the owner first.

Edit/Write/MultiEdit on an existing file under src/test/ -> "ask".
A new test file -> allowed (new tests are welcome).
Bash that writes to, moves or deletes something under src/test/ (sed -i, perl -i, >, >>, tee,
mv, rm, git rm, git checkout/restore) -> "ask".
Unreadable input -> "ask" (fail closed). This is text matching: a script that edits tests
inside is not visible here. CI runs scripts/tamper_check.py on the whole PR diff as the backstop.
"""
import json
import os
import re
import sys

TEST = re.compile(r"(^|/)src/test/")


def decide(reason):
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": "ask",
        "permissionDecisionReason": reason,
    }}))
    sys.exit(0)


try:
    data = json.load(sys.stdin)
except Exception:
    decide("protect-tests: could not read the tool input")

tool = data.get("tool_name", "")
inp = data.get("tool_input") or {}
cwd = data.get("cwd") or os.getcwd()

if tool in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
    path = inp.get("file_path") or inp.get("notebook_path") or ""
    full = path if os.path.isabs(path) else os.path.join(cwd, path)
    if TEST.search(full.replace(os.sep, "/")) and os.path.exists(full):
        decide("Existing test %s: tests are owner-owned (AGENTS.md). Approve only if the task contradicts this test." % path)
    sys.exit(0)

if tool == "Bash":
    cmd = inp.get("command", "") or ""
    if re.search(r"(^|[\s/'\"=:])src/test/", cmd):
        writes = re.search(r"sed\s+(-\S*\s+)*-i|perl\s+(-\S*\s+)*-\S*i|>>?|\btee\b|\bmv\b|\brm\b|git\s+(rm|checkout|restore|mv)\b", cmd)
        if writes:
            decide("Shell command touches src/test/: tests are owner-owned (AGENTS.md).")
    sys.exit(0)

sys.exit(0)
