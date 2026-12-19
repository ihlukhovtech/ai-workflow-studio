"""Tests of scenario_check.py: a PR that changes a screen's code must set its own number in the screen file's stamp."""
import unittest

from scenario_check import check, code_masks, matches, stamp_pr

SKILLS = """# Skills
Status: reference · Checked: 2026-12-19
Code: `ui/src/skills/**`
Diagrams are actual after PR #15 on 2026-12-19 17:59:36
"""


def file_with_stamp(pr, when="2026-12-20 10:00:00"):
    return SKILLS.replace("PR #15 on 2026-12-19 17:59:36", f"PR #{pr} on {when}")


class Parsing(unittest.TestCase):
    def test_reads_masks_and_stamp(self):
        self.assertEqual(code_masks("Code: `ui/src/App.tsx`, `ui/src/ui/**`\n"), ["ui/src/App.tsx", "ui/src/ui/**"])
        self.assertEqual(stamp_pr(SKILLS), 15)

    def test_a_stamp_without_seconds_or_number_is_not_a_stamp(self):
        self.assertIsNone(stamp_pr("Diagrams are actual after PR #15 on 2026-12-19 17:59\n"))
        self.assertIsNone(stamp_pr("Diagrams are actual after PR # on 2026-12-19 17:59:36\n"))

    def test_masks(self):
        self.assertTrue(matches("ui/src/skills/nav.ts", "ui/src/skills/**"))
        self.assertTrue(matches("ui/src/skills/deep/x.tsx", "ui/src/skills/**"))
        self.assertTrue(matches("ui/src/App.tsx", "ui/src/App.tsx"))
        self.assertFalse(matches("ui/src/App.test.tsx", "ui/src/App.tsx"))
        self.assertFalse(matches("ui/src/skillsX/a.ts", "ui/src/skills/**"))
        self.assertFalse(matches("ui/src/ui/a/b.ts", "ui/src/ui/*"))


class Check(unittest.TestCase):
    def test_code_changed_and_stamp_of_another_pr_fails(self):
        errors = check({"docs/scenarios/skills-screen.md": SKILLS}, ["ui/src/skills/nav.ts"], pr=20)
        self.assertEqual(len(errors), 1)
        self.assertIn("docs/scenarios/skills-screen.md", errors[0])
        self.assertIn("ui/src/skills/nav.ts", errors[0])
        self.assertIn("#20", errors[0])

    def test_code_changed_and_stamp_of_this_pr_passes(self):
        self.assertEqual(check({"docs/scenarios/skills-screen.md": file_with_stamp(20)}, ["ui/src/skills/nav.ts"], pr=20), [])

    def test_other_code_changed_needs_no_stamp(self):
        self.assertEqual(check({"docs/scenarios/skills-screen.md": SKILLS}, ["src/main/java/A.java", "ui/src/main.tsx"], pr=20), [])

    def test_a_screen_file_without_a_stamp_fails_even_without_code_changes(self):
        errors = check({"docs/scenarios/x.md": "Code: `ui/src/x/**`\n"}, [], pr=20)
        self.assertEqual(len(errors), 1)
        self.assertIn("no stamp", errors[0])

    def test_a_bad_date_fails(self):
        errors = check({"docs/scenarios/skills-screen.md": file_with_stamp(20, "2026-13-40 10:00:00")}, ["ui/src/skills/a.ts"], pr=20)
        self.assertEqual(len(errors), 1)
        self.assertIn("date", errors[0])

    def test_files_without_code_line_are_not_screen_files(self):
        self.assertEqual(check({"docs/scenarios/README.md": "# Flows\n"}, ["ui/src/skills/a.ts"], pr=20), [])

    def test_without_a_pr_only_the_stamps_are_read(self):
        self.assertEqual(check({"docs/scenarios/skills-screen.md": SKILLS}, ["ui/src/skills/a.ts"], pr=None), [])


if __name__ == "__main__":
    unittest.main()
