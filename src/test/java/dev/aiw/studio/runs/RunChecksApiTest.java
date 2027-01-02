package dev.aiw.studio.runs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.util.FileSystemUtils;

/** GET /api/runs/checks/{check} from HTTP to result files in a temporary studio home. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfig.class)
class RunChecksApiTest {

    @TempDir static Path dir;

    @Autowired MockMvc mvc;

    CheckFolder check;

    @DynamicPropertySource
    static void studioHome(DynamicPropertyRegistry registry) {
        registry.add("studio.home", () -> dir.resolve("home").toString());
    }

    @BeforeEach
    void emptyCheck() throws IOException {
        FileSystemUtils.deleteRecursively(dir.resolve("home"));
        check = new CheckFolder(dir.resolve("home"), "shorter-text");
    }

    @Test
    @Tag("RUNS-API-5")
    @DisplayName("The answer has exactly these fields, and no path of this computer")
    void shapeOfTheAnswer() throws Exception {
        check.write("old", "stale-fact PPP").write("new", "stale-fact PFX").write("new-extra", "stale-fact PPPP");

        // new has two graded runs of three, so the case has no data
        ask().andExpect(content().json("""
                {"check": "shorter-text", "verdict": "NOT_ENOUGH_DATA",
                 "reasons": ["Case stale-fact has too few graded runs: 3 of the old version, 2 of the new one; 3 are needed."],
                 "sensitivity": {"passRatePercent": 80, "noticedPer100": 13},
                 "cases": [{"name": "stale-fact", "state": "NO_DATA", "muchWorse": false,
                   "oldRuns": [%1$s, %2$s, %3$s],
                   "newRuns": [%1$s,
                     {"run": 2, "outcome": "FAILED", "failedGraders": ["names-date"], "error": null, "costUsd": 0.25,
                      "durationSeconds": 11.0, "changedFiles": []},
                     {"run": 3, "outcome": "NOT_GRADED", "failedGraders": [], "error": "API error", "costUsd": 0.25,
                      "durationSeconds": 11.0, "changedFiles": []}],
                   "extraRuns": [%1$s, %2$s, %3$s, %4$s]}]}"""
                .formatted(passed(1), passed(2), passed(3), passed(4)), true));
    }

    private static String passed(int run) {
        return """
                {"run": %d, "outcome": "PASSED", "failedGraders": [], "error": null, "costUsd": 0.25,
                 "durationSeconds": 11.0, "changedFiles": []}""".formatted(run);
    }

    @Test
    @Tag("RUNS-API-6")
    @DisplayName("AC6: the same files always give the same answer")
    void sameFilesSameAnswer() throws Exception {
        check.write("old", "b PPP", "a PPP").write("new", "b PPF", "a PPP").write("new-extra", "b PFF");

        String first = ask().andReturn().getResponse().getContentAsString();

        assertThat(first).contains("ROLL_BACK");
        assertThat(ask().andReturn().getResponse().getContentAsString()).isEqualTo(first);
    }

    @Test
    @Tag("RUNS-API-6")
    @DisplayName("AC6: nobody can change the verdict through the API")
    void verdictIsReadOnly() throws Exception {
        check.write("old", "a PPP").write("new", "a PPp");
        String path = "/api/runs/checks/shorter-text";

        for (MockHttpServletRequestBuilder change : List.of(post(path), put(path), patch(path), delete(path))) {
            mvc.perform(change.contentType("application/json").content("{\"verdict\": \"ACCEPT\"}"))
                    .andExpect(status().isMethodNotAllowed());
        }
        verdict("ROLL_BACK");
    }

    @ParameterizedTest(name = "extra runs {0}: {1}, {2}")
    @CsvSource(nullValues = "none", textBlock = """
            none,  NEEDS_MORE_RUNS, NOT_ENOUGH_DATA
            PPP,   NEEDS_MORE_RUNS, NOT_ENOUGH_DATA
            PPPPF, NOISE,           ACCEPT
            PPPFF, BROKEN,          ROLL_BACK""")
    @Tag("RUNS-INV-3")
    @DisplayName("AC9: after a failure of the new version, five extra runs decide")
    void extraRunsDecide(String extra, String state, String verdict) throws Exception {
        check.write("old", "a PPP").write("new", "a PPF");
        if (extra != null) {
            check.write("new-extra", "a " + extra);
        }

        verdict(verdict).andExpect(jsonPath("$.cases[0].state").value(state));
    }

    @Test
    @Tag("RUNS-INV-2")
    @Tag("RUNS-API-7")
    @DisplayName("AC10: a run that did not start is not a failure, and the answer says what the rule can miss")
    void runWithoutGradesIsNotAFailure() throws Exception {
        check.write("old", "a PPPX").write("new", "a PXPP");

        verdict("ACCEPT").andExpect(jsonPath("$.cases[0].state").value("INTACT"))
                .andExpect(jsonPath("$.sensitivity.passRatePercent").value(80))
                .andExpect(jsonPath("$.sensitivity.noticedPer100").value(13));
    }

    @ParameterizedTest(name = "{2}")
    @CsvSource(textBlock = """
            a PPP|b PPP|c PPF, a PPf|b PP|c FFF, ROLL_BACK
            a PPP|b PPP|c PPF, a PPP|b PP|c FFF, NOT_ENOUGH_DATA
            a PPP|b PPP|c PPF, a PPP|b PPP|c FFF, LOOK_YOURSELF
            a PPP|b PPP|c PPF, a PPP|b PPP|c PFF, ACCEPT""")
    @Tag("RUNS-INV-4")
    @DisplayName("AC10: the first verdict that fits wins")
    void firstVerdictThatFits(String old, String next, String verdict) throws Exception {
        check.write("old", old.split("\\|")).write("new", next.split("\\|"));

        verdict(verdict);
    }

    @ParameterizedTest(name = "old {0}, new {1}: {2}")
    @CsvSource(textBlock = """
            a PPP|b PPF|c PFF,       a PPP|b PPF|c FFF,       ACCEPT
            a PPP|b PPF|c PFF|d FFF, a PPP|b PPF|c FFF|d FFF, NOT_ENOUGH_DATA
            a PPP|b PPF,             a PPP|b FFF,             LOOK_YOURSELF""")
    @Tag("RUNS-INV-6")
    @DisplayName("AC12: a case that the old version does not pass stays outside the verdict")
    void casesOutsideTheVerdict(String old, String next, String verdict) throws Exception {
        check.write("old", old.split("\\|")).write("new", next.split("\\|"));

        verdict(verdict).andExpect(jsonPath("$.cases[1].state").value("OUTSIDE"));
    }

    @ParameterizedTest(name = "old {0}, new {1}: {2}")
    @CsvSource(textBlock = """
            PPP, PpP, ROLL_BACK
            PPP, PPPx, ROLL_BACK
            PpP, PPp, LOOK_YOURSELF
            PpP, PPP, ACCEPT""")
    @Tag("RUNS-INV-5")
    @DisplayName("AC13: one broken ban is enough, unless the old version broke it too")
    void brokenBan(String old, String next, String verdict) throws Exception {
        check.write("old", "a " + old).write("new", "a " + next);

        verdict(verdict);
    }

    @Test
    @Tag("RUNS-INV-7")
    void withoutBanRecordsThereIsNotEnoughData() throws Exception {
        check.write("old", "a PPP").write("new", "a PPP").delete("new/bans.json");

        verdict("NOT_ENOUGH_DATA").andExpect(jsonPath("$.reasons").value(hasItem(containsString("ban"))))
                .andExpect(jsonPath("$.cases[0].newRuns[0].changedFiles").isEmpty());
    }

    @Test
    @Tag("RUNS-INV-7")
    void checkWithoutResultFilesYetHasNotEnoughData() throws Exception {
        verdict("NOT_ENOUGH_DATA").andExpect(jsonPath("$.cases").isEmpty())
                .andExpect(jsonPath("$.reasons").value(contains("The check has no cases.")));
    }

    @ParameterizedTest
    @ValueSource(strings = {"unknown", "..", "%2e%2e", "a%5Cb", "%20", "a%00b"})
    @Tag("RUNS-ERR-5")
    void unknownCheckIsNotFound(String name) throws Exception {
        // a result right in runs/ must not be reachable as the check ".."
        Files.writeString(dir.resolve("home/aggregate-result.json"), "{}");

        int status = mvc.perform(get(URI.create("/api/runs/checks/" + name))).andReturn().getResponse().getStatus();

        assertThat(status).isIn(400, 404);
    }

    @Test
    @Tag("RUNS-ERR-5")
    void unknownCheckIsNamedInTheAnswer() throws Exception {
        mvc.perform(get("/api/runs/checks/unknown")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value(containsString("unknown")));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '\'', textBlock = """
            new/aggregate-result.json | {"schemaVersion": 1, "par                                     | cannot be read as JSON
            new/aggregate-result.json | []                                                            | schemaVersion
            old/aggregate-result.json | {"schemaVersion": 2, "partial": false, "cases": []}           | schemaVersion
            new/aggregate-result.json | {"schemaVersion": 1, "cases": []}                             | partial
            new/aggregate-result.json | {"schemaVersion": 1, "partial": false}                        | cases
            new/aggregate-result.json | {"schemaVersion": 1, "partial": false, "cases": [{"name": "a"}]} | arms.with
            new-extra/bans.json       | {"schemaVersion": 2, "runs": []}                              | schemaVersion
            new/bans.json             | {"schemaVersion": 1, "runs": [{"case": "a", "run": 9, "changed": ["x"]}]} | not in the result""")
    @Tag("RUNS-ERR-6")
    void brokenFileIsAnErrorThatSaysWhatIsWrong(String file, String json, String problem) throws Exception {
        check.write("old", "a PPP").write("new", "a PPP").raw(file, json);

        mvc.perform(get("/api/runs/checks/shorter-text")).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.verdict").doesNotExist())
                .andExpect(jsonPath("$.detail").value(containsString("runs/shorter-text/" + file)))
                .andExpect(jsonPath("$.detail").value(containsString(problem)));
    }

    private ResultActions ask() throws Exception {
        return mvc.perform(get("/api/runs/checks/shorter-text")).andExpect(status().isOk());
    }

    private ResultActions verdict(String expected) throws Exception {
        return ask().andExpect(jsonPath("$.verdict").value(expected));
    }
}
