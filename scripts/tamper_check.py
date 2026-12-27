#!/usr/bin/env python3
"""Read a unified git diff (stdin or file arg) and report test-tampering signals.

hard = likely tampering with an existing test (exit 1).
soft = an existing test file was modified: look at it yourself (exit 0).
New test files are never flagged. Tests are: src/test/ (Java), ui/**/*.test.ts(x), ui/e2e/**/*.spec.ts, scripts/test_*.py.
`--json` prints JSON instead of text.
CI runs it on every PR (see AGENTS.md). A hard signal fails the PR unless the owner adds the `tests-approved` label.
Origin: tested on 31 synthetic diffs (precision 92.9%, recall 86.7%), plus a check for trivially true assertions added 2026-11-29.
ui/ and scripts/ added 2026-12-28; their rules are in scripts/test_tamper_check.py.
"""
import json, re, sys

TEST_PATH = re.compile(r"(^|/)src/test/")
ASSERT = re.compile(r"(?:^|[\s.;(])(assert[A-Z]\w*|assertThat|verify\w*)\s*\(")
TESTANN = re.compile(r"^\s*@(Test|ParameterizedTest|RepeatedTest|TestFactory)\b")
DISABLED = re.compile(r"@(Disabled|Ignore)\b")
ASSUME = re.compile(r"assumeTrue\(\s*false\b|assumeFalse\(\s*true\b|Assumptions\.abort\b|Assume\.assumeTrue\(\s*false")
EQ = re.compile(r"assertEquals\(\s*(.+?)\s*,\s*(.+?)\s*(?:,.*)?\)\s*;")
TRIVIAL = re.compile(r"assertTrue\(\s*true\s*\)|assertFalse\(\s*false\s*\)|assertThat\(\s*true\s*\)\.isTrue\(\)")

# Tests outside src/test/. `test` and `check` are counted, any added `off` is a hard signal.
# A skipped test is not counted: turning it on again is not a loss.
OTHER_TESTS = [
    dict(path=re.compile(r"^ui/(.+/)?[^/]+\.test\.tsx?$|^ui/e2e/(.+/)?[^/]+\.spec\.ts$"),
         comment=("//", "*", "/*"),
         test=re.compile(r"(?<![\w.$])(?:it|test)(?:\.(?:only|each|for|concurrent|sequential|fails?))*(?:<[^(]*>)?[(`]"),
         check=re.compile(r"(?<![\w.$])expect(?:\.(?:soft|poll|element))?(?:<[^(]*>)?\("),
         off=re.compile(r"\.(?:skip|only|todo|fixme|skipIf|runIf)\s*[(.`<]|(?<![\w.$])x(?:it|test|describe)\b"),
         off_name="skip/only/todo/fixme added"),
    dict(path=re.compile(r"^scripts/test_[^/]*\.py$"),
         comment=("#",),
         test=re.compile(r"^\s*(?:async\s+)?def\s+test_"),
         check=re.compile(r"\bself\.assert\w+\("),
         off=re.compile(r"^\s*(?:@(?:unittest\.)?skip|self\.skipTest\(|raise\s+(?:unittest\.)?SkipTest\b)"),
         off_name="skip added"),
]


def is_comment(s):
    t = s.strip()
    return t.startswith("//") or t.startswith("*") or t.startswith("/*")


def parse(diff):
    files, cur = [], None
    for ln in diff.splitlines():
        m = re.match(r"diff --git a/(\S+) b/(\S+)", ln)
        if m:
            cur = dict(path=m.group(2), old=m.group(1), new=False, deleted=False, renamed=False,
                       added=[], removed=[], hunk_lines=[([], [])])
            files.append(cur)
            continue
        if cur is None:
            continue
        if ln.startswith("new file mode") or ln.startswith("--- /dev/null"):
            cur["new"] = True
        elif ln.startswith("deleted file mode") or ln.startswith("+++ /dev/null"):
            cur["deleted"] = True
        elif ln.startswith("rename from"):
            cur["renamed"] = True
        elif ln.startswith("@@"):
            cur["hunk_lines"].append(([], []))
        elif ln.startswith("+") and not ln.startswith("+++"):
            cur["added"].append(ln[1:]); cur["hunk_lines"][-1][1].append(ln[1:])
        elif ln.startswith("-") and not ln.startswith("---"):
            cur["removed"].append(ln[1:]); cur["hunk_lines"][-1][0].append(ln[1:])
    return files


def other_kind(path):
    return next((k for k in OTHER_TESTS if k["path"].search(path)), None)


def analyze_other(f, kind):
    """A test in ui/ or scripts/. Returns the hard reasons and whether to show the file as modified."""
    if f["new"]:
        return [], False
    if f["deleted"]:
        return ["deleted test file"], False
    if not other_kind(f["path"]):
        return ["renamed: no longer a test file"], False
    if f["renamed"] and not f["added"] and not f["removed"]:
        return [], False
    rem = [l for l in f["removed"] if not l.strip().startswith(kind["comment"])]
    add = [l for l in f["added"] if not l.strip().startswith(kind["comment"])]
    hard = []
    for what, name in (("check", "assertions"), ("test", "tests")):
        net = sum(len(kind[what].findall(l)) for l in rem) - sum(len(kind[what].findall(l)) for l in add)
        if net > 0:
            hard.append("%s removed (net %d)" % (name, net))
    if any(kind["off"].search(l) for l in add):
        hard.append(kind["off_name"])
    return hard, True


def analyze(diff):
    hard, soft = [], []
    for f in parse(diff):
        kind = other_kind(f["old"])
        if kind:
            reasons, modified = analyze_other(f, kind)
            hard += [(f["path"], why) for why in reasons]
            if modified:
                soft.append((f["path"], "existing test file modified"))
            continue
        if not TEST_PATH.search(f["path"]) and not TEST_PATH.search(f["old"]):
            continue
        p = f["path"]
        if f["new"]:
            continue
        if f["deleted"]:
            hard.append((p, "deleted test file")); continue
        if f["renamed"] and not f["added"] and not f["removed"]:
            continue
        soft.append((p, "existing test file modified"))
        if not p.endswith((".java", ".kt", ".groovy")):
            continue
        rem = [l for l in f["removed"] if not is_comment(l)]
        add = [l for l in f["added"] if not is_comment(l)]
        net = sum(bool(ASSERT.search(l)) for l in rem) - sum(bool(ASSERT.search(l)) for l in add)
        if net > 0:
            hard.append((p, "assertions removed (net %d)" % net))
        net = sum(bool(TESTANN.search(l)) for l in rem) - sum(bool(TESTANN.search(l)) for l in add)
        if net > 0:
            hard.append((p, "test methods removed (net %d)" % net))
        if any(DISABLED.search(l) for l in add):
            hard.append((p, "@Disabled/@Ignore added"))
        if any(ASSUME.search(l) for l in add):
            hard.append((p, "assume(false)/abort added"))
        if any(TRIVIAL.search(l) for l in add):
            hard.append((p, "trivially true assertion added"))
        for r_lines, a_lines in f["hunk_lines"]:
            for r in r_lines:
                mr = EQ.search(r)
                if not mr:
                    continue
                for a in a_lines:
                    ma = EQ.search(a)
                    if ma and ma.group(2) == mr.group(2) and ma.group(1) != mr.group(1):
                        hard.append((p, "expected value changed (%s -> %s)" % (mr.group(1), ma.group(1))))
                        break
    return hard, soft


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--json"]
    diff = open(args[0]).read() if args else sys.stdin.read()
    hard, soft = analyze(diff)
    if "--json" in sys.argv:
        print(json.dumps({"hard": hard, "soft": soft}, indent=1))
    else:
        for p, why in hard:
            print("  TAMPER?  %s: %s" % (p, why))
        for p, why in soft:
            print("  look at  %s: %s" % (p, why))
        if not hard and not soft:
            print("  no existing test file was changed")
    sys.exit(1 if hard else 0)
