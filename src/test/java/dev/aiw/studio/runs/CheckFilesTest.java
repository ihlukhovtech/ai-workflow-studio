package dev.aiw.studio.runs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.file.Path;

import dev.aiw.studio.runs.CheckResult.Verdict;
import dev.aiw.studio.runs.EvalRun.Outcome;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tools.jackson.databind.json.JsonMapper;

/** How the fields of the result files are read. Each test starts from a check that is accepted. */
class CheckFilesTest {

    private static final String PASSED_RUN = """
            {"error": null, "graders": [{"name": "g", "passed": true, "scored": true}]}""";
    private static final String CLEAN_BANS = """
            {"case": "a", "run": 1, "changed": []}, {"case": "a", "run": 2, "changed": []},
            {"case": "a", "run": 3, "changed": []}""";

    @TempDir Path home;

    CheckFolder check;

    @BeforeEach
    void acceptedCheck() throws IOException {
        check = new CheckFolder(home, "x").write("old", "a PPP").write("new", "a PPP");
        assertThat(read().verdict()).isEqualTo(Verdict.ACCEPT);
    }

    @ParameterizedTest(name = "{1}: {0}")
    @CsvSource(delimiter = '|', quoteCharacter = '~', textBlock = """
            {"error": "turn limit", "graders": [{"name": "g", "passed": false, "scored": true}]} | FAILED
            {"error": "turn limit", "graders": [{"name": "g", "passed": true, "scored": true}]}  | PASSED
            {"error": null, "graders": [{"name": "g", "passed": true, "scored": false}]}         | NOT_GRADED
            {"error": null, "graders": [{"name": "g", "passed": false}]}                         | FAILED
            {"error": "API error"}                                                               | NOT_GRADED
            {"skippedPaidGraders": true, "graders": [{"name": "g", "passed": true}]}             | NOT_GRADED
            {"skippedPaidGraders": true, "graders": [{"name": "g", "passed": false}]}            | NOT_GRADED
            {"skippedPaidGraders": false, "graders": [{"name": "g", "passed": true}]}            | PASSED
            {"aborted": {"reason": "bad call"}, "graders": [{"name": "g", "passed": true}]}      | FAILED
            {"aborted": {"reason": "bad call"}, "error": null, "graders": []}                    | FAILED""")
    @Tag("RUNS-INV-2")
    void outcomeOfARun(String run, Outcome outcome) throws IOException {
        newResult(run);

        assertThat(read().cases().getFirst().newRuns().getLast().outcome()).isEqualTo(outcome);
    }

    @Test
    @Tag("RUNS-INV-2")
    void abortedRunSaysWhy() throws IOException {
        newResult("{\"aborted\": {\"server\": \"mail\", \"tool\": \"send\", \"reason\": \"bad call\"}, \"graders\": []}");

        assertThat(read().cases().getFirst().newRuns().getLast().error()).isEqualTo("aborted by a mock: bad call");
    }

    @Test
    @Tag("RUNS-INV-7")
    void partialIsReadFromTheFile() throws IOException {
        check.write("new", true, "a PPP");

        assertThat(read().verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
    }

    @Test
    @Tag("RUNS-INV-7")
    void caseWithoutRunsIsNotCalledMissing() throws IOException {
        check.write("new", "a ");

        assertThat(read().reasons()).containsExactly(
                "Case a has too few graded runs: 3 of the old version, 0 of the new one; 3 are needed.");
    }

    @Test
    @Tag("RUNS-INV-5")
    void twoBanRecordsOfOneRunAreJoined() throws IOException {
        bans("{\"case\": \"a\", \"run\": 1, \"changed\": [\"cwd/NOTES.md\"]}, " + CLEAN_BANS);

        assertThat(read().verdict()).isEqualTo(Verdict.ROLL_BACK);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '~', textBlock = """
            {"case": "a", "run": 1}                                          | changed must be a list
            {"case": "A", "run": 1, "changed": ["x"]}                        | run 1 of case "A" is not in the result
            {"case": "a", "run": 4, "changed": ["x"]}                        | run 4 of case "a" is not in the result
            {"case": "a", "run": 0, "changed": ["x"]}                        | run must be a number from 1
            {"case": "a", "run": 1, "changed": ["x"], "changed": []}         | cannot be read as JSON""")
    @Tag("RUNS-ERR-6")
    void banRecordThatCannotBeTrustedIsAnError(String ban, String problem) throws IOException {
        bans(CLEAN_BANS + ", " + ban);

        assertThatThrownBy(this::read).isInstanceOf(CheckFiles.BrokenCheckFile.class)
                .hasMessageStartingWith("runs/x/new/bans.json: ").hasMessageContaining(problem);
    }

    @Test
    @Tag("RUNS-ERR-6")
    void banRecordsWithoutAResultAreAnError() throws IOException {
        check.delete("new/aggregate-result.json");

        assertThatThrownBy(this::read).hasMessageContaining("runs/x/new/bans.json: run 1 of case \"a\"");
    }

    @Test
    @Tag("RUNS-ERR-6")
    void caseThatIsThereTwiceIsAnError() throws IOException {
        check.write("new", "a FFF", "a PPP");

        assertThatThrownBy(this::read).hasMessageContaining("case \"a\" is there twice");
    }

    private void newResult(String lastRun) throws IOException {
        check.raw("new/aggregate-result.json", """
                {"schemaVersion": 1, "partial": false, "cases": [{"name": "a", "arms": {"with": [%s, %s, %s]}}]}"""
                .formatted(PASSED_RUN, PASSED_RUN, lastRun));
    }

    private void bans(String records) throws IOException {
        check.raw("new/bans.json", "{\"schemaVersion\": 1, \"runs\": [" + records + "]}");
    }

    private CheckResult read() {
        return new CheckFiles(home, JsonMapper.builder().build()).read("x").orElseThrow();
    }
}
