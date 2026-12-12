"""Tests for spec_check.py. Run: python3 -m unittest discover -s scripts"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import spec_check
from spec_check import (Module, check_all, check_ids_and_tags, check_passed, check_pr_body,
                        check_task_numbers, git, live_ids, parse_map, parse_rules_paths,
                        passed_tags, tag_ids)

SCRIPT = Path(spec_check.__file__).resolve()

MAP_HEADER = """# Spec map

| Spec | Module | Code | Tests | Rules |
|---|---|---|---|---|
"""
PARSER_ROW = "| [parser](parser.md) | parser | `src/main/**` | `src/test/**` | `.claude/rules/parser.md` |\n"
PARSER = Module("parser", "docs/specs/parser.md", ["src/main/**"], ["src/test/**"], ".claude/rules/parser.md")
RULES = '---\npaths:\n  - "src/main/**"\n  - "src/test/**"\n---\nRead the spec.\n'
SPEC = "# Parser\n\nStatus: as-built · Checked: 2020-01-01\n\n- `PARSER-INV-1` - x.\n"


def result_json(status):
    return json.dumps({
        "steps": [{"status": "passed"}],  # a step status must not count
        "status": status,
        "labels": [{"name": "suite", "value": "x"}, {"name": "tag", "value": "PARSER-INV-1"}],
    })


class MapTest(unittest.TestCase):
    def test_empty_map_gives_no_modules(self):
        self.assertEqual([], parse_map(MAP_HEADER + "\nNo modules yet.\n"))

    def test_row_is_parsed(self):
        self.assertEqual([PARSER], parse_map(MAP_HEADER + PARSER_ROW))

    def test_two_masks_in_one_cell(self):
        row = "| [p](p.md) | p | `src/a/**`, `src/b/*.java` | `src/test/**` | `r.md` |\n"
        self.assertEqual(["src/a/**", "src/b/*.java"], parse_map(MAP_HEADER + row)[0].code_masks)

    def test_broken_map_fails(self):
        for text in ["# Spec map\n",                                  # no table
                     MAP_HEADER + "| [p](p.md) | p |\n",              # too few columns
                     MAP_HEADER + "| parser | p | `a` | `b` | c |\n",  # no link
                     MAP_HEADER + "\n" + PARSER_ROW]:                 # a row cut off by an empty line
            with self.subTest(text=text), self.assertRaises(ValueError):
                parse_map(text)


class IdTest(unittest.TestCase):
    def test_removed_id_is_not_live(self):
        spec = "- `PARSER-INV-1` - ok.\n- ~~PARSER-INV-3~~ removed.\n- ~~`PARSER-INV-4`~~ removed.\n"
        self.assertEqual({"PARSER-INV-1"}, live_ids(spec))

    def test_prefix_with_digits_and_dashes(self):
        ids = {"JSONL-PARSER-INV-1", "S3-INV-1"}
        self.assertEqual(ids, live_ids("- `JSONL-PARSER-INV-1` - x.\n- `S3-INV-1` - y.\n"))
        self.assertEqual(ids, tag_ids('@Tag("JSONL-PARSER-INV-1") @Tag("S3-INV-1")'))

    def test_malformed_ids_are_found(self):
        for text in ["PARSER-INV-1a", "PARSER-INV1", "PARSER_INV_1", "parser-inv-1", "PARSER-INV-01"]:
            with self.subTest(text=text):
                self.assertEqual([text], spec_check.malformed_ids(f"- `{text}` - x.\n"))
                self.assertEqual(set(), live_ids(f"- `{text}` - x.\n"))

    def test_normal_text_is_not_a_malformed_id(self):
        text = "`PARSER-INV-1`, ~~PARSER-INV-2~~, a REST-API, see [ADR](../adr/0002-rest-api-2.md)."
        self.assertEqual([], spec_check.malformed_ids(text))

    def test_comment_does_not_hide_or_add_ids(self):
        spec = "<!--\n~~PARSER-INV-3~~ removed: <reason>, PARSER-INV-8\n-->\n- `PARSER-INV-3` - x.\n"
        self.assertEqual({"PARSER-INV-3"}, live_ids(spec))

    def test_unclosed_comment_fails(self):
        with self.assertRaises(ValueError):
            live_ids("<!-- note\n- `PARSER-INV-3` - x.\n")

    def test_only_id_like_tags_are_taken(self):
        self.assertEqual({"PARSER-INV-1"}, tag_ids('@Tag("slow") @Tag("PARSER-INV-1")'))

    def test_ids_and_tags_agree(self):
        self.assertEqual([], check_ids_and_tags({"PARSER-INV-1"}, {"PARSER-INV-1"}))

    def test_id_without_test(self):
        self.assertEqual(["PARSER-INV-2: no test with this @Tag"],
                         check_ids_and_tags({"PARSER-INV-2"}, set()))

    def test_tag_without_id(self):
        self.assertEqual(["PARSER-INV-9: @Tag has no live ID in any spec"],
                         check_ids_and_tags(set(), {"PARSER-INV-9"}))


class ResultTest(unittest.TestCase):
    def test_passed_result_gives_tag(self):
        self.assertEqual({"PARSER-INV-1"}, passed_tags(result_json("passed")))

    def test_failed_result_gives_nothing(self):
        self.assertEqual(set(), passed_tags(result_json("failed")))

    def test_id_needs_a_passed_test(self):
        ids = {"PARSER-INV-1"}
        self.assertEqual([], check_passed(ids, ids, ids))
        self.assertEqual(["PARSER-INV-1: no passed test in allure-results"], check_passed(ids, ids, set()))


class TextCheckTest(unittest.TestCase):
    def test_task_number_in_spec(self):
        self.assertEqual([], check_task_numbers(PARSER, "PARSER-INV-1"))
        self.assertEqual(["parser: task number in the spec: AIW-33"],
                         check_task_numbers(PARSER, "done in AIW-33, see AIW-33"))

    def test_good_pr_body(self):
        for body in ["## What\r\n\r\nspec: updated\r\n", "spec: n/a docs only"]:  # GitHub sends \r\n
            with self.subTest(body=body):
                self.assertEqual([], check_pr_body(body))

    def test_bad_pr_body(self):
        for body in ["", "spec: n/a", "spec: n/a <reason>", "spec: updated\nspec: n/a x"]:
            with self.subTest(body=body):
                self.assertEqual(1, len(check_pr_body(body)))


class RulesTest(unittest.TestCase):
    def test_paths(self):
        self.assertEqual(["src/main/**", "src/test/**"], parse_rules_paths(RULES))

    def test_broken_frontmatter(self):
        for text in ["Read the spec.\n",                    # no frontmatter
                     "---\npaths:\n  - **/*.java\n---\n",   # no quotes
                     '---\npaths:\n  - "a"\n',              # not closed
                     "---\npaths:\n---\n"]:                 # empty list
            with self.subTest(text=text), self.assertRaises(ValueError):
                parse_rules_paths(text)


class RepoTest(unittest.TestCase):
    """A small real git repo where every check is green. Each test breaks one thing."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.write("docs/specs/README.md", MAP_HEADER + PARSER_ROW)
        self.write("docs/specs/parser.md", SPEC)
        self.write("src/main/Parser.java", "class Parser {}\n")
        self.write("src/test/ParserTest.java", '@Tag("PARSER-INV-1")\nclass ParserTest {}\n')
        self.write(".claude/rules/parser.md", RULES)
        self.write("target/allure-results/1-result.json", result_json("passed"))
        git(self.root, "init", "-q")
        git(self.root, "add", "docs", "src", ".claude")
        # -c sets options for one command: the test ignores the git settings of this machine.
        git(self.root, "-c", "user.name=test", "-c", "user.email=test@example.com",
            "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-q", "-m", "init")

    def write(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def check(self, pr_body="spec: updated"):
        return check_all(self.root, self.root / "target/allure-results", pr_body)

    def test_green_repo_and_commit_count(self):
        self.assertEqual(([], ["parser: 1 commit(s) in the code since 2020-01-01"]), self.check())

    def test_mask_without_files(self):
        git(self.root, "rm", "-q", "src/main/Parser.java")
        self.assertEqual(["parser: mask matches no file: src/main/**"], self.check()[0])

    def test_no_rules_file(self):
        (self.root / ".claude/rules/parser.md").unlink()
        self.assertEqual(["parser: no rules file: .claude/rules/parser.md"], self.check()[0])

    def test_rules_differ_from_map(self):
        self.write(".claude/rules/parser.md", '---\npaths:\n  - "src/main/**"\n---\n')
        self.assertEqual(
            ["parser: rules paths ['src/main/**'] differ from the map ['src/main/**', 'src/test/**']"],
            self.check()[0])

    def test_no_allure_results(self):
        (self.root / "target/allure-results/1-result.json").unlink()
        self.assertEqual(["PARSER-INV-1: no passed test in allure-results"], self.check()[0])

    def test_binary_and_non_ascii_test_files(self):
        self.write("src/test/дані.java", "class Data {}\n")
        (self.root / "src/test/blob.bin").write_bytes(b"\xff\xfe\x00")
        git(self.root, "add", "src")
        self.assertEqual([], self.check()[0])

    def test_no_pr_body_is_not_an_error(self):
        self.assertEqual([], self.check(pr_body=None)[0])

    # Each rule must also be wired into check_all, not only work on its own.

    def test_id_without_test_is_reported(self):
        self.write("docs/specs/parser.md", SPEC + "- `PARSER-INV-2` - y.\n")
        self.assertEqual(["PARSER-INV-2: no test with this @Tag"], self.check()[0])

    def test_tag_without_id_is_reported(self):
        self.write("src/test/ParserTest.java", '@Tag("PARSER-INV-1") @Tag("PARSER-INV-9")\n')
        self.assertEqual(["PARSER-INV-9: @Tag has no live ID in any spec"], self.check()[0])

    def test_malformed_id_and_tag_are_reported(self):
        self.write("docs/specs/parser.md", SPEC + "- `PARSER-INV-2a` - y.\n")
        self.write("src/test/ParserTest.java", '@Tag("PARSER-INV-1") @Tag("PARSER-INV3")\n')
        self.assertEqual(["parser: malformed @Tag ID in src/test/ParserTest.java: PARSER-INV3",
                          "parser: malformed ID in the spec: PARSER-INV-2a"], self.check()[0])

    def test_task_number_is_reported(self):
        self.write("docs/specs/parser.md", SPEC + "Done in AIW-33.\n")
        self.assertEqual(["parser: task number in the spec: AIW-33"], self.check()[0])

    def test_missing_spec_line_is_reported(self):
        self.assertEqual(["PR description: expected one 'spec:' line, found 0"], self.check(pr_body="")[0])

    def test_missing_spec_file_is_reported(self):
        (self.root / "docs/specs/parser.md").unlink()
        self.assertIn("parser: spec file not found: docs/specs/parser.md", self.check()[0])

    def test_spec_without_map_row(self):
        self.write("docs/specs/README.md", MAP_HEADER)
        self.assertEqual(["docs/specs/parser.md: no row in the map"], self.check()[0])

    def test_plan_reference_and_template_need_no_map_row(self):
        self.write("docs/specs/next.md", "# Next\n\nStatus: plan · Checked: 2020-01-01\n")
        self.write("docs/specs/terms.md", "# Terms\n\nStatus: reference · Checked: 2020-01-01\n")
        self.write("docs/specs/TEMPLATE.md", SPEC)
        git(self.root, "add", "docs")
        self.assertEqual([], self.check()[0])

    def test_committed_build_output(self):
        git(self.root, "add", "-f", "target")
        self.assertEqual(["target/ is committed, its test results cannot be trusted: "
                          "target/allure-results/1-result.json"], self.check()[0])

    def run_script(self, pr_body="spec: updated"):
        """Run the script as CI does: own process, isolated mode."""
        env = {key: value for key, value in os.environ.items() if key != "GITHUB_STEP_SUMMARY"}
        return subprocess.run([sys.executable, "-I", str(SCRIPT)], cwd=self.root, env=env | {"PR_BODY": pr_body},
                              stdout=subprocess.PIPE, encoding="utf-8")

    def test_exit_code_green(self):
        done = self.run_script()
        self.assertEqual(0, done.returncode, done.stdout)
        self.assertIn("specs, tests and map agree", done.stdout)

    def test_exit_code_on_error(self):
        done = self.run_script(pr_body="")
        self.assertEqual(1, done.returncode)
        self.assertIn("expected one 'spec:' line", done.stdout)

    def test_exit_code_on_broken_map(self):
        self.write("docs/specs/README.md", "# Spec map\n")
        done = self.run_script()
        self.assertEqual(1, done.returncode)
        self.assertIn("table not found", done.stdout)


if __name__ == "__main__":
    unittest.main()
