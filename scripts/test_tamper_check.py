"""Tests of tamper_check.py: a PR that deletes, disables or weakens an existing test gets a hard signal."""
import unittest

from tamper_check import analyze

JAVA = "src/test/java/studio/ParserTest.java"
UI = "ui/src/App.test.tsx"
E2E = "ui/e2e/main-path.spec.ts"
SCRIPT = "scripts/test_spec_check.py"


def change(path, removed=(), added=(), old=None, header=()):
    """One file of a git diff: `removed` and `added` lines in one hunk."""
    old = old or path
    lines = [f"diff --git a/{old} b/{path}", *header]
    if removed or added:
        lines += [f"--- a/{old}", f"+++ b/{path}", "@@ -1,9 +1,9 @@"]
        lines += ["-" + line for line in removed] + ["+" + line for line in added]
    return "\n".join(lines) + "\n"


def deleted(path, *lines):
    return change(path, removed=lines, header=["deleted file mode 100644"])


def created(path, *lines):
    return change(path, added=lines, header=["new file mode 100644"])


def renamed(old, new, removed=(), added=()):
    return change(new, removed, added, old=old, header=["similarity index 90%", f"rename from {old}", f"rename to {new}"])


class TamperCase(unittest.TestCase):
    def assertHard(self, diff, *reasons):
        hard, _ = analyze(diff)
        self.assertEqual([why for _, why in hard], list(reasons))

    def assertSoft(self, diff):
        self.assertEqual(analyze(diff)[0], [])
        self.assertEqual([why for _, why in analyze(diff)[1]], ["existing test file modified"])

    def assertSilent(self, diff):
        self.assertEqual(analyze(diff), ([], []))


class Java(TamperCase):
    """How the check worked before it knew ui/ and scripts/. These rules stay as they were."""

    def test_deleted_file(self):
        self.assertHard(deleted(JAVA, "class ParserTest {}"), "deleted test file")

    def test_new_file_and_pure_rename_are_silent(self):
        self.assertSilent(created(JAVA, "  @Disabled", "  @Test"))
        self.assertSilent(renamed(JAVA, "src/test/java/studio/JsonlParserTest.java"))

    def test_edit_without_loss_is_soft(self):
        self.assertSoft(change(JAVA, ["  int a = 1;"], ["  int a = 2;"]))

    def test_a_fixture_is_soft(self):
        self.assertSoft(change("src/test/resources/log.jsonl", ["{}"], ["[]"]))

    def test_fewer_assertions(self):
        self.assertHard(change(JAVA, ["  assertThat(x).isEqualTo(1);"]), "assertions removed (net 1)")

    def test_fewer_tests(self):
        self.assertHard(change(JAVA, ["  @Test", "  void a() {}"]), "test methods removed (net 1)")

    def test_disabled(self):
        self.assertHard(change(JAVA, [], ["  @Disabled"]), "@Disabled/@Ignore added")
        self.assertHard(change(JAVA, [], ["  assumeTrue(false);"]), "assume(false)/abort added")

    def test_trivially_true_assertion(self):
        self.assertHard(change(JAVA, [], ["  assertTrue(true);"]), "trivially true assertion added")

    def test_expected_value_changed(self):
        self.assertHard(change(JAVA, ["  assertEquals(1, x);"], ["  assertEquals(2, x);"]),
                        "expected value changed (1 -> 2)")

    def test_a_comment_is_not_an_assertion(self):
        self.assertSoft(change(JAVA, ["  // assertThat(x).isTrue();"]))


class Files(TamperCase):
    """Which files outside src/test/ are tests, and what happens to the whole file."""

    def test_deleted_file(self):
        for path in (UI, "ui/src/flow/flow.test.ts", E2E, "ui/e2e/deep/a.spec.ts", SCRIPT):
            with self.subTest(path):
                self.assertHard(deleted(path, "x"), "deleted test file")

    def test_renamed_so_that_it_is_no_longer_a_test(self):
        for old, new in ((UI, "ui/src/App.old.tsx"), (UI, UI + ".bak"), (E2E, "ui/e2e/main-path.ts"),
                         (SCRIPT, "scripts/spec_check_tests.py"), (UI, "src/test/App.test.tsx")):
            with self.subTest(new):
                self.assertHard(renamed(old, new), "renamed: no longer a test file")

    def test_renamed_and_still_a_test(self):
        self.assertSilent(renamed(UI, "ui/src/app/App.test.tsx"))
        self.assertSoft(renamed(UI, "ui/src/app/App.test.tsx", ["import a from './a'"], ["import a from '../a'"]))
        self.assertHard(renamed(UI, "ui/src/app/App.test.tsx", ["  expect(a).toBe(1)"]), "assertions removed (net 1)")

    def test_new_file_is_silent(self):
        self.assertSilent(created(UI, "it.only('a', () => {})"))
        self.assertSilent(created(E2E, "test.skip('a', () => {})"))
        self.assertSilent(created(SCRIPT, "    @unittest.skip('later')"))

    def test_other_files_are_silent(self):
        for path in ("ui/src/App.tsx", "ui/src/testing/studio.tsx", "ui/e2e/README.md", "scripts/spec_check.py"):
            with self.subTest(path):
                self.assertSilent(deleted(path, "expect(a)"))


class TypeScript(TamperCase):
    def test_edit_without_loss_is_soft(self):
        self.assertSoft(change(UI, ["it('old name', () => {", "  expect(a).toBe(1)"],
                               ["it('new name', () => {", "  expect(a).toBe(2)"]))
        self.assertSoft(change(E2E, [], ["test('one more', async () => {", "  await expect(row).toBeVisible()"]))

    def test_fewer_tests(self):
        for line in ("it('a', () => {", "  test('a', async ({ page }) => {", "it.each([", "test.each`",
                     "it.concurrent('a', async () => {"):
            with self.subTest(line):
                self.assertHard(change(UI, [line]), "tests removed (net 1)")

    def test_a_commented_out_test_is_a_removed_test(self):
        self.assertHard(change(UI, ["it('a', run)"], ["// it('a', run)"]), "tests removed (net 1)")

    def test_a_group_or_a_hook_is_not_a_test(self):
        self.assertSoft(change(E2E, ["test.describe('a', () => {", "test.beforeEach(async () => {", "  await test.step('b', run)",
                                     "  await submit('c')", "  /re/.test(text)"]))

    def test_fewer_assertions(self):
        for line in ("  expect(a).toBe(1)", "  await expect(row).toBeVisible()", "  expect.soft(a).toBe(1)",
                     "  await expect.poll(() => a).toBe(1)"):
            with self.subTest(line):
                self.assertHard(change(E2E, [line]), "assertions removed (net 1)")

    def test_two_assertions_on_one_line(self):
        self.assertHard(change(UI, ["  expect(a).toBe(1); expect(b).toBe(2)"], ["  expect(a).toBe(1)"]),
                        "assertions removed (net 1)")

    def test_a_matcher_is_not_an_assertion(self):
        self.assertSoft(change(UI, ["    name: expect.any(String),"], ["    name: 'a',"]))

    def test_disabled(self):
        for line in ("it.skip('a', () => {", "describe.only('a', () => {", "it.todo('a')", "  test.fixme()",
                     "test.describe.skip('a', () => {", "it.skip.each([", "it.skipIf(ci)('a', () => {",
                     "xit('a', () => {", "xdescribe('a', () => {"):
            with self.subTest(line):
                self.assertHard(change(UI, [], [line]), "skip/only/todo/fixme added")

    def test_a_running_test_turned_into_a_skipped_one(self):
        self.assertHard(change(UI, ["it('a', () => {"], ["it.skip('a', () => {"]),
                        "tests removed (net 1)", "skip/only/todo/fixme added")

    def test_a_skipped_test_that_runs_again_is_soft(self):
        self.assertSoft(change(UI, ["it.skip('a', () => {"], ["it('a', () => {"]))
        self.assertSoft(change(UI, ["it.only('a', () => {"], ["it('a', () => {"]))


class Python(TamperCase):
    def test_edit_without_loss_is_soft(self):
        self.assertSoft(change(SCRIPT, ["    def test_a(self):", "        self.assertTrue(a)"],
                               ["    def test_b(self):", "        self.assertEqual(a, 1)"]))

    def test_fewer_tests(self):
        self.assertHard(change(SCRIPT, ["    def test_a(self):"]), "tests removed (net 1)")
        self.assertHard(change(SCRIPT, ["    async def test_a(self):"]), "tests removed (net 1)")

    def test_a_test_renamed_so_that_it_does_not_run(self):
        self.assertHard(change(SCRIPT, ["    def test_a(self):"], ["    def _test_a(self):"]), "tests removed (net 1)")

    def test_a_commented_out_assertion_is_a_removed_assertion(self):
        self.assertHard(change(SCRIPT, ["        self.assertTrue(a)"], ["        # self.assertTrue(a)"]),
                        "assertions removed (net 1)")

    def test_fewer_assertions(self):
        self.assertHard(change(SCRIPT, ["        with self.assertRaises(ValueError):"]), "assertions removed (net 1)")

    def test_disabled(self):
        for line in ("    @unittest.skip('later')", "    @unittest.skipIf(ci, 'slow')", "    @skip('later')",
                     "        self.skipTest('later')"):
            with self.subTest(line):
                self.assertHard(change(SCRIPT, [], [line]), "skip added")

    def test_a_skip_inside_a_string_is_not_a_skip(self):
        self.assertSoft(change(SCRIPT, [], ["        text = \"@unittest.skip('later')\""]))


if __name__ == "__main__":
    unittest.main()
