package dev.aiw.studio.sessionlog;

import static dev.aiw.studio.sessionlog.LogLines.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Arrays;
import java.util.Map;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jdbc.test.autoconfigure.JdbcTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Files on disk to rows in a real PostgreSQL. Each test rolls back. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PostgresTestConfig.class, EventStore.class, LineParser.class, SessionLogLoader.class})
class SessionLogLoaderTest {

    @Autowired SessionLogLoader loader;
    @Autowired JdbcClient jdbc;
    @TempDir Path root;

    @Test
    void readsSessionAndSubagentFilesAndNothingElse() throws IOException {
        write("project/session.jsonl", line(1, "user", "\"hi\""));
        write("project/session/subagents/agent-a.jsonl", line(2, "assistant", "[]"));
        write("project/notes.txt", line(3, "user", "\"hi\""));

        LoadReport report = loader.load(root);

        assertThat(report.files()).isEqualTo(2);
        assertThat(report.newEvents()).isEqualTo(2);
        assertThat(rows()).isEqualTo(2);
    }

    @Test
    @Tag("PARSER-INV-1")
    void secondLoadAddsNoRows() throws IOException {
        write("p/a.jsonl", skillCommand(1, "demo"), skillTool(2, "demo"));
        loader.load(root);

        LoadReport second = loader.load(root);

        assertThat(second.newEvents()).isZero();
        assertThat(second.repeated()).isEqualTo(2);
        assertThat(rows()).isEqualTo(2);
    }

    /** A resumed session may copy old lines into a new file. */
    @Test
    @Tag("PARSER-INV-1")
    void sameLineInTwoFilesIsOneRow() throws IOException {
        write("p/a.jsonl", skillCommand(1, "demo"));
        write("p/b.jsonl", skillCommand(1, "demo"));

        LoadReport report = loader.load(root);

        assertThat(report.newEvents()).isEqualTo(1);
        assertThat(report.repeated()).isEqualTo(1);
        assertThat(rows()).isEqualTo(1);
    }

    /** Pre-mortem 3: Claude Code may be writing the file right now. The cut is inside a two-byte letter. */
    @Test
    @Tag("PARSER-ERR-4")
    void lineCutInTheMiddleIsLoadedByTheNextRun() throws IOException {
        String last = line(2, "user", "\"é\"");
        byte[] whole = (line(1, "user", "\"hi\"") + "\n" + last + "\n").getBytes(StandardCharsets.UTF_8);
        int cut = new String(whole, StandardCharsets.UTF_8).indexOf('é') + 1;
        Path file = write("p/a.jsonl");
        Files.write(file, Arrays.copyOf(whole, cut));

        LoadReport first = loader.load(root);
        assertThat(first.newEvents()).isEqualTo(1);
        assertThat(first.malformed()).isEqualTo(Map.of("not JSON", 1));

        Files.write(file, whole);
        LoadReport second = loader.load(root);
        assertThat(second.newEvents()).isEqualTo(1);
        assertThat(second.malformed()).isEmpty();
        assertThat(rows()).isEqualTo(2);
    }

    @Test
    @Tag("PARSER-INV-4")
    void everyLineIsCountedOnce() throws IOException {
        write("p/a.jsonl", line(1, "user", "\"hi\""), "broken", "{\"type\":\"mode\"}", "{\"type\":\"mode\"}",
                "{\"type\":\"new-type\"}", line(1, "user", "\"hi\""));

        LoadReport report = loader.load(root);

        assertThat(report.lines()).isEqualTo(6);
        assertThat(report.newEvents()).isEqualTo(1);
        assertThat(report.repeated()).isEqualTo(1);
        assertThat(report.skipped()).isEqualTo(Map.of("mode", 2, "new-type", 1));
        assertThat(report.malformed()).isEqualTo(Map.of("not JSON", 1));
    }

    /** Pre-mortem 2: if Claude Code renames the command tag, the report must show it. */
    @Test
    @Tag("PARSER-ERR-3")
    void reportsMessagesThatStartWithAnUnknownTag() throws IOException {
        write("p/a.jsonl",
                line(1, "user", "\"<skill-call>demo</skill-call>\""),
                line(2, "user", "\"<command-message>demo</command-message> no name tag\""),
                skillCommand(3, "demo"),
                builtInCommand(4, "model"),
                line(5, "user", "\"plain <skill-call> text\""));

        LoadReport report = loader.load(root);

        assertThat(report.newEvents()).isEqualTo(5);
        assertThat(report.unknownTags()).isEqualTo(Map.of("skill-call", 1, "command-message", 1));
    }

    @Test
    void tellsTheTimeOfTheNewestEvent() throws IOException {
        write("p/a.jsonl", line(1, "user", "\"hi\"").replace("2026-01-02", "2026-03-04"));
        write("p/b.jsonl", line(2, "user", "\"hi\""));

        assertThat(loader.load(root).newest()).isEqualTo(Instant.parse("2026-03-04T03:04:05.678Z"));
    }

    private Path write(String name, String... lines) throws IOException {
        Path file = root.resolve(name);
        Files.createDirectories(file.getParent());
        return Files.writeString(file, lines.length == 0 ? "" : String.join("\n", lines) + "\n");
    }

    private int rows() {
        return jdbc.sql("SELECT count(*) FROM session_event").query(Integer.class).single();
    }
}
