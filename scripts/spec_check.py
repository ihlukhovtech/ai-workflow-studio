#!/usr/bin/env python3
"""Check that the spec map, module specs, test tags and test results agree.

Usage, from the repo root: python3 scripts/spec_check.py [allure-results dir]
PR_BODY holds the PR description. If it is not set, the 'spec:' line is not checked.
Exit code: 0 = all good, 1 = errors. The rules are in AGENTS.md, "Module specs".
"""
import json
import os
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

MAP_FILE = "docs/specs/README.md"

SPECS_DIR = "docs/specs"
NOT_SPECS = {MAP_FILE, f"{SPECS_DIR}/TEMPLATE.md"}

# A statement ID: PARSER-INV-1, S3-API-2, JSONL-PARSER-ERR-3. Never a part of a longer word.
ID = r"(?<![\w-])[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-(?:INV|API|ERR)-[1-9]\d*(?![\w-])"
ID_RE = re.compile(ID)
# Looks like an ID, maybe with a typo: PARSER-INV-1a, PARSER-INV1, parser_inv_1.
ID_LIKE_RE = re.compile(r"(?<![\w-])\w[\w-]*[-_](?:INV|API|ERR)[-_]?\d[\w-]*", re.IGNORECASE)
REMOVED_ID_RE = re.compile(rf"~~`?({ID})`?~~")  # ~~PARSER-INV-3~~, with or without backticks
TAG_RE = re.compile(r'@Tag\(\s*"([^"]*)"\s*\)')  # any tag, literal value only
COMMENT_RE = re.compile(r"<!--.*?-->", re.DOTALL)
NO_ROW_STATUS_RE = re.compile(r"^Status:\s*(?:plan|reference)\b", re.MULTILINE)
TASK_NUMBER_RE = re.compile(r"AIW-\d+")
BACKTICKED_RE = re.compile(r"`([^`]+)`")
LINK_TARGET_RE = re.compile(r"\]\(([^)]+)\)")
CHECKED_RE = re.compile(r"Checked:\s*(\d{4}-\d{2}-\d{2})")
RULES_ITEM_RE = re.compile(r"""- (["'])(.+)\1""")  # - "mask"  or  - 'mask'


@dataclass(frozen=True)
class Module:
    """One row of the spec map."""

    name: str
    spec_path: str
    code_masks: list[str]
    test_masks: list[str]
    rules_path: str

    @property
    def masks(self):
        return self.code_masks + self.test_masks


# --- reading files and git -------------------------------------------------

def read(path):
    # errors="replace": a test mask may also match a binary fixture.
    return path.read_text(encoding="utf-8", errors="replace")


def git(root, *args):
    done = subprocess.run(["git", *args], cwd=root, check=True, stdout=subprocess.PIPE, encoding="utf-8")
    return done.stdout


def files_by_mask(root, mask):
    """Tracked files under a mask. A new file is seen only after `git add`."""
    # -z: names end with \0, so git does not put non-ASCII names in quotes.
    output = git(root, "ls-files", "-z", f":(glob){mask}")
    return [name for name in output.split("\0") if name]


# --- the map ---------------------------------------------------------------

def parse_map(map_text):
    """Table | Spec | Module | Code | Tests | Rules | -> list of Module."""
    lines = [line.strip() for line in map_text.splitlines()]
    header = next((i for i, line in enumerate(lines) if line.startswith("| Spec |")), None)
    if header is None:
        # Fail loudly: otherwise nothing is checked and CI stays green.
        raise ValueError(f"map: table not found in {MAP_FILE}")

    modules, ended = [], False
    for line in lines[header + 1:]:
        if not line.startswith("|"):
            ended = True
            continue
        if ended:  # an empty line above cuts the row off the table: do not skip it silently
            raise ValueError(f"map: row outside the table: {line}")
        if set(line) <= set("|-: "):
            continue  # the |---|---| row
        modules.append(parse_row(line))
    return modules


def parse_row(line):
    cells = [cell.strip() for cell in line.split("|")]
    if len(cells) != 7:  # 5 columns and an empty piece on each side
        raise ValueError(f"map: expected 5 columns: {line}")
    _, spec, name, code, tests, rules, _ = cells

    link = LINK_TARGET_RE.search(spec)
    if not link:
        raise ValueError(f"map: no link to the spec: {line}")
    return Module(
        name=name,
        spec_path=f"{SPECS_DIR}/{link[1]}",  # the link starts from docs/specs
        code_masks=BACKTICKED_RE.findall(code),
        test_masks=BACKTICKED_RE.findall(tests),
        rules_path=rules.strip("`"),
    )


def check_specs_in_map(root, modules):
    """Every spec has a row, or nothing in it is checked. Plans and references need none."""
    in_map = {module.spec_path for module in modules}
    return [f"{name}: no row in the map"
            for name in files_by_mask(root, f"{SPECS_DIR}/**/*.md")
            if name not in in_map | NOT_SPECS and not NO_ROW_STATUS_RE.search(read(root / name))]


# --- checks 1-3: IDs, tags, passed tests -----------------------------------

def without_comments(spec_text):
    text = COMMENT_RE.sub("", spec_text)
    if "<!--" in text:  # GitHub hides everything after it
        raise ValueError("a spec has a comment without -->")
    return text


def live_ids(spec_text):
    text = without_comments(spec_text)
    return set(ID_RE.findall(text)) - set(REMOVED_ID_RE.findall(text))


def tag_ids(test_text):
    return {tag for tag in TAG_RE.findall(test_text) if ID_RE.fullmatch(tag)}


def malformed_ids(text):
    """Words that look like an ID but are not one. Link targets are file names, not IDs."""
    words = ID_LIKE_RE.findall(LINK_TARGET_RE.sub("]", text))
    return sorted({word for word in words if not ID_RE.fullmatch(word)})


def malformed_tags(test_text):
    return malformed_ids("\n".join(TAG_RE.findall(test_text)))


def check_ids_and_tags(spec_ids, test_ids):
    no_test = [f"{i}: no test with this @Tag" for i in sorted(spec_ids - test_ids)]
    no_id = [f"{i}: @Tag has no live ID in any spec" for i in sorted(test_ids - spec_ids)]
    return no_test + no_id


def passed_tags(result_json):
    """Tags of one allure *-result.json, if that test passed."""
    data = json.loads(result_json)
    if data.get("status") != "passed":
        return set()
    return {label["value"] for label in data.get("labels", []) if label.get("name") == "tag"}


def read_passed_tags(results_dir):
    tags = set()
    for file in results_dir.glob("*-result.json"):
        tags |= passed_tags(read(file))
    return tags


def check_passed(spec_ids, test_ids, passed_ids):
    # IDs without any test are already reported by check_ids_and_tags.
    return [f"{i}: no passed test in allure-results" for i in sorted((spec_ids & test_ids) - passed_ids)]


def check_no_committed_results(root):
    """Results must come from this build. A committed target/ could bring its own 'passed'."""
    files = files_by_mask(root, "target") + files_by_mask(root, "target/**")
    if files:
        return [f"target/ is committed, its test results cannot be trusted: {files[0]}"]
    return []


# --- checks 4-7: masks, rules file, task numbers, PR description -----------

def check_masks(root, module):
    errors = []
    if not module.code_masks:
        errors.append(f"{module.name}: no Code mask in the map")
    if not module.test_masks:
        errors.append(f"{module.name}: no Tests mask in the map")
    for mask in module.masks:
        if not files_by_mask(root, mask):
            errors.append(f"{module.name}: mask matches no file: {mask}")
    return errors


def parse_rules_paths(rules_text):
    """The `paths:` list of a rules file.

    Strict on purpose, not a full YAML parser. Quotes are required: an unquoted mask
    that starts with * is broken YAML, and Claude Code then loads the rule always.
    """
    lines = [line.strip() for line in rules_text.splitlines()]
    if not lines or lines[0] != "---":
        raise ValueError("frontmatter must start with ---")
    if "---" not in lines[1:]:
        raise ValueError("frontmatter has no closing ---")

    body = [line for line in lines[1:lines.index("---", 1)] if line]
    if len(body) < 2 or body[0] != "paths:":
        raise ValueError("frontmatter must be 'paths:' and a list")

    paths = []
    for line in body[1:]:
        item = RULES_ITEM_RE.fullmatch(line)
        if not item:
            raise ValueError(f"cannot parse frontmatter line: {line}")
        paths.append(item[2])
    return paths


def check_rules(root, module):
    file = root / module.rules_path
    if not file.is_file():
        return [f"{module.name}: no rules file: {module.rules_path}"]
    try:
        in_rules = set(parse_rules_paths(read(file)))
    except ValueError as error:
        return [f"{module.name}: {module.rules_path}: {error}"]

    in_map = set(module.masks)
    if in_rules != in_map:
        return [f"{module.name}: rules paths {sorted(in_rules)} differ from the map {sorted(in_map)}"]
    return []


def check_task_numbers(module, spec_text):
    numbers = sorted(set(TASK_NUMBER_RE.findall(spec_text)))
    return [f"{module.name}: task number in the spec: {number}" for number in numbers]


def check_pr_body(pr_body):
    """Exactly one line: 'spec: updated' or 'spec: n/a <reason>'."""
    spec_lines = [line.strip() for line in pr_body.splitlines() if line.strip().startswith("spec:")]
    if len(spec_lines) != 1:
        return [f"PR description: expected one 'spec:' line, found {len(spec_lines)}"]

    value = spec_lines[0].removeprefix("spec:").strip()
    reason = value.removeprefix("n/a ").strip()
    # "<reason>" is the untouched PR template, not a reason.
    if value == "updated" or (value.startswith("n/a ") and reason != "<reason>"):
        return []
    return [f"PR description: write 'spec: updated' or 'spec: n/a <real reason>', got: {spec_lines[0]}"]


# --- info, not an error ----------------------------------------------------

def commits_since_checked(root, module, spec_text):
    checked = CHECKED_RE.search(spec_text)
    if not checked:
        return f"{module.name}: no 'Checked: YYYY-MM-DD' in the spec"
    if not module.code_masks:  # without masks git would count every commit
        return f"{module.name}: no Code mask, commits not counted"

    date = checked[1]
    masks = [f":(glob){mask}" for mask in module.code_masks]
    # Explicit time: with a bare date git uses the current time of day and drops that day's commits.
    log = git(root, "log", "--oneline", f"--since={date}T00:00:00", "--", *masks)
    return f"{module.name}: {len(log.splitlines())} commit(s) in the code since {date}"


# --- all together ----------------------------------------------------------

def check_all(root, results_dir, pr_body=None):
    """Return (errors, info)."""
    errors, info = [], []
    spec_ids, test_ids = set(), set()
    modules = parse_map(read(root / MAP_FILE))
    errors += check_specs_in_map(root, modules)
    errors += check_no_committed_results(root)

    for module in modules:
        errors += check_masks(root, module)
        errors += check_rules(root, module)

        # IDs and tags are collected over all modules and compared once, after the loop.
        for mask in module.test_masks:
            for name in files_by_mask(root, mask):
                test_text = read(root / name)
                test_ids |= tag_ids(test_text)
                errors += [f"{module.name}: malformed @Tag ID in {name}: {tag}" for tag in malformed_tags(test_text)]

        spec_file = root / module.spec_path
        if not spec_file.is_file():
            errors.append(f"{module.name}: spec file not found: {module.spec_path}")
            continue
        spec_text = read(spec_file)
        spec_ids |= live_ids(spec_text)
        errors += [f"{module.name}: malformed ID in the spec: {word}"
                   for word in malformed_ids(without_comments(spec_text))]
        errors += check_task_numbers(module, spec_text)
        info.append(commits_since_checked(root, module, spec_text))

    errors += check_ids_and_tags(spec_ids, test_ids)
    errors += check_passed(spec_ids, test_ids, read_passed_tags(results_dir))

    if pr_body is None:
        info.append("PR_BODY is not set: 'spec:' line not checked")
    else:
        errors += check_pr_body(pr_body)
    return errors, info


def write_summary(summary_file, errors, info):
    """Markdown shown on the CI run page."""
    lines = ["### spec-check", ""]
    lines += [f"- ERROR {error}" for error in errors]
    lines += [f"- {line}" for line in info]
    with open(summary_file, "a", encoding="utf-8") as out:
        out.write("\n".join(lines) + "\n")


def main(args):
    results_dir = Path(args[0] if args else "target/allure-results")
    try:
        errors, info = check_all(Path("."), results_dir, os.environ.get("PR_BODY"))
    except (OSError, ValueError) as error:  # broken map or JSON: show the reason, not a stack trace
        errors, info = [str(error)], []

    for error in errors:
        print(f"  SPEC?    {error}")
    for line in info:
        print(f"  look at  {line}")
    if not errors:
        print("  specs, tests and map agree")

    if summary_file := os.environ.get("GITHUB_STEP_SUMMARY"):
        write_summary(summary_file, errors, info)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
