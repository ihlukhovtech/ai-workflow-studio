"""Tests for spec_check.py. Run: python3 -m unittest discover -s scripts"""
import json
import tempfile
import unittest
from pathlib import Path

from spec_check import (Module, check_all, check_ids_and_tags, check_passed, check_pr_body,
                        check_task_numbers, git, live_ids, parse_map, parse_rules_paths,
                        passed_tags, tag_ids)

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
                     MAP_HEADER + "| parser | p | `a` | `b` | c |\n"]:  # no link
            with self.subTest(text=text), self.assertRaises(ValueError):
                parse_map(text)


class IdTest(unittest.TestCase):
    def test_removed_id_is_not_live(self):
        spec = "- `PARSER-INV-1` - ok.\n- ~~PARSER-INV-3~~ removed.\n- ~~`PARSER-INV-4`~~ removed.\n"
        self.assertEqual({"PARSER-INV-1"}, live_ids(spec))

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


if __name__ == "__main__":
    unittest.main()
