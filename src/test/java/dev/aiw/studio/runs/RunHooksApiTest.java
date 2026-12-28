package dev.aiw.studio.runs;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.util.FileSystemUtils;

/** GET /api/runs/hooks from HTTP to files in a temporary studio home. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfig.class)
class RunHooksApiTest {

    /** SHA-256 of "a\nb\n" and "a\nc\n", counted with shasum. */
    private static final String HASH_AB = "911169ddaaf146aff539f58c26c489af3b892dff0fe283c1c264c65ae5aa59a2";
    private static final String HASH_AC = "b72cf6d7918130f75347ff0f8b6e9fde004ee6d7fc26af90a349707207f72750";

    @TempDir static Path dir;

    @Autowired MockMvc mvc;

    @DynamicPropertySource
    static void studioHome(DynamicPropertyRegistry registry) {
        registry.add("studio.home", () -> dir.resolve("home").toString());
    }

    @BeforeEach
    void emptyHome() throws IOException {
        FileSystemUtils.deleteRecursively(dir.resolve("home"));
        Files.createDirectories(dir.resolve("home/next"));
    }

    @Test
    @Tag("RUNS-API-1")
    @Tag("RUNS-API-2")
    void hookWithANewVersionHasBothHashesAndTheDiff() throws Exception {
        Path hook = Files.writeString(dir.resolve("filter.py"), "a\nb\n");
        Files.writeString(dir.resolve("home/next/filter.py"), "a\nc\n");
        hooksJson("{\"filter.py\": \"%s\"}".formatted(hook));

        mvc.perform(get("/api/runs/hooks")).andExpect(status().isOk()).andExpect(content().json("""
                [{"name":"filter.py","currentHash":"%s","nextHash":"%s","diff":[" a","-b","+c"]}]"""
                .formatted(HASH_AB, HASH_AC), true));
    }

    @Test
    @Tag("RUNS-API-3")
    void missingFilesGiveNullHashesAndNoDiffInTheOrderOfHooksJson() throws Exception {
        Path hook = Files.writeString(dir.resolve("only-current.py"), "a\nb\n");
        Files.writeString(dir.resolve("home/next/gone.py"), "a\nb\n");
        hooksJson("{\"only-current.py\": \"%s\", \"gone.py\": \"%s\"}".formatted(hook, dir.resolve("gone.py")));

        mvc.perform(get("/api/runs/hooks")).andExpect(status().isOk()).andExpect(content().json("""
                [{"name":"only-current.py","currentHash":"%1$s","nextHash":null,"diff":[]},
                 {"name":"gone.py","currentHash":null,"nextHash":"%1$s","diff":[]}]""".formatted(HASH_AB), true));
    }

    @Test
    @Tag("RUNS-API-4")
    void withoutHooksJsonTheListIsEmpty() throws Exception {
        mvc.perform(get("/api/runs/hooks")).andExpect(status().isOk()).andExpect(content().json("[]", true));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '\'', textBlock = """
            not json                    | cannot be read as JSON
            []                          | must be an object
            {"a.py": null}              | "a.py" must be an absolute path
            {"a.py": 5}                 | "a.py" must be an absolute path
            {"a.py": "relative/a.py"}   | "a.py" must be an absolute path
            {"../a.py": "/tmp/a.py"}    | "../a.py" is not a plain file name
            {"..": "/tmp/a.py"}         | ".." is not a plain file name
            {"": "/tmp/a.py"}           | "" is not a plain file name""")
    @Tag("RUNS-ERR-4")
    void brokenHooksJsonIsAnErrorThatSaysWhatIsWrong(String json, String problem) throws Exception {
        hooksJson(json);

        mvc.perform(get("/api/runs/hooks")).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.detail").value(containsString("hooks.json")))
                .andExpect(jsonPath("$.detail").value(containsString(problem)));
    }

    @Test
    @Tag("RUNS-API-3")
    void folderInPlaceOfAFileCountsAsUnreadable() throws Exception {
        Path hook = Files.createDirectories(dir.resolve("folder.py"));
        Files.createDirectory(dir.resolve("home/next/folder.py"));
        hooksJson("{\"folder.py\": \"%s\"}".formatted(hook));

        mvc.perform(get("/api/runs/hooks")).andExpect(status().isOk()).andExpect(content().json("""
                [{"name":"folder.py","currentHash":null,"nextHash":null,"diff":[]}]""", true));
    }

    @Test
    @Tag("RUNS-ERR-4")
    void unreadableHooksJsonIsTheSameError() throws Exception {
        Files.createDirectory(dir.resolve("home/hooks.json"));

        mvc.perform(get("/api/runs/hooks")).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.detail").value(containsString("hooks.json")));
    }

    private static void hooksJson(String json) throws IOException {
        Files.writeString(dir.resolve("home/hooks.json"), json);
    }
}
