package dev.aiw.studio.sessionlog;

import static dev.aiw.studio.sessionlog.LogLines.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jdbc.test.autoconfigure.JdbcTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Log lines about hooks to rows of hook_catalog on a real PostgreSQL. Each test rolls back. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PostgresTestConfig.class, EventStore.class, LineParser.class, SessionLogLoader.class})
class HookCatalogTest {

    @Autowired SessionLogLoader loader;
    @Autowired JdbcClient jdbc;
    @TempDir Path root;

    /** The error line does not name the hook; the call id leads to the run that does. */
    @Test
    @Tag("PARSER-API-3")
    void errorIsCountedForTheHookThatRanInTheSameCall() throws IOException {
        load(run(1, "PostToolUse", "python3 filter.py", "toolu_1", 20),
                error(2, "PostToolUse", "toolu_1", "answer has a wrong shape"),
                run(3, "PostToolUse", "python3 filter.py", "toolu_3", 40),
                run(4, "PostToolUse", "python3 other.py", "toolu_4", 10));

        assertThat(catalog()).containsExactly(
                "PostToolUse python3 filter.py: runs 2, errors 1, blocks 0, 30 ms, answer has a wrong shape",
                "PostToolUse python3 other.py: runs 1, errors 0, blocks 0, 10 ms, -");
    }

    @Test
    @Tag("PARSER-API-3")
    void errorWithoutAKnownRunIsNotLost() throws IOException {
        load(error(1, "PostToolUse", "toolu_1", "broken"));

        assertThat(catalog()).containsExactly("PostToolUse unknown hook: runs 0, errors 1, blocks 0, - ms, broken");
    }

    /** A quiet PreToolUse hook leaves no run in the logs, only the call it blocked. */
    @Test
    @Tag("PARSER-API-3")
    void blockedToolCallIsABlockOfTheNamedHook() throws IOException {
        load(toolError(1, "PreToolUse:Bash hook error: [python3 guard.py]: Blocked by hook: not allowed"),
                toolError(2, "Exit code 1"));

        assertThat(catalog()).containsExactly(
                "PreToolUse python3 guard.py: runs 0, errors 0, blocks 1, - ms, Blocked by hook: not allowed");
    }

    /** The summary after a turn lists every Stop hook; the attachment of the same run must not count it again. */
    @Test
    @Tag("PARSER-INV-5")
    void stopHookIsCountedOncePerTurn() throws IOException {
        load(stopSummary(1, "python3 switch.py", 30), run(2, "Stop", "python3 switch.py", "stop-1", 30),
                stopSummary(3, "python3 switch.py", 50),
                attachment(4, """
                        {"type":"hook_blocking_error","hookEvent":"Stop","toolUseID":"stop-3",\
                        "blockingError":{"blockingError":"write a handoff","command":"python3 switch.py"}}"""));

        assertThat(catalog()).containsExactly(
                "Stop python3 switch.py: runs 2, errors 0, blocks 1, 40 ms, write a handoff");
    }

    @Test
    @Tag("PARSER-INV-5")
    void secondLoadAddsNoHooks() throws IOException {
        load(stopSummary(1, "python3 switch.py", 30), run(2, "PreToolUse", "python3 guard.py", "toolu_2", 5));
        LoadReport second = loader.load(root);

        assertThat(second.newHooks()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM hook_record").query(Integer.class).single()).isEqualTo(2);
    }

    /** Every line is still in exactly one counter. */
    @Test
    @Tag("PARSER-INV-4")
    void hookLinesHaveTheirOwnCounter() throws IOException {
        LoadReport report = load(run(1, "PreToolUse", "python3 guard.py", "toolu_1", 5),
                attachment(2, "{\"type\":\"todo_reminder\"}"),
                line(3, "user", "\"hi\""),
                "{\"type\":\"system\",\"subtype\":\"other\"}");

        assertThat(report.lines()).isEqualTo(4);
        assertThat(report.hookLines()).isEqualTo(1);
        assertThat(report.newHooks()).isEqualTo(1);
        assertThat(report.newEvents()).isEqualTo(1);
        assertThat(report.skipped()).isEqualTo(java.util.Map.of("attachment", 1, "system", 1));
    }

    @Test
    @Tag("PARSER-ERR-1")
    void hookRunWithoutACommandIsMalformed() throws IOException {
        LoadReport report = load(attachment(1, "{\"type\":\"hook_success\",\"hookEvent\":\"PreToolUse\"}"));

        assertThat(report.malformed()).hasSize(1);
        assertThat(catalog()).isEmpty();
    }

    @Test
    void longMessageIsCutAndTheZeroCharacterIsDropped() throws IOException {
        load(error(1, "PostToolUse", "toolu_1", "\\u0000" + "x".repeat(900)));

        assertThat(jdbc.sql("SELECT last_message FROM hook_catalog").query(String.class).single())
                .isEqualTo("x".repeat(500) + "…");
    }

    private LoadReport load(String... lines) throws IOException {
        Files.writeString(root.resolve("a.jsonl"), String.join("\n", lines) + "\n");
        return loader.load(root);
    }

    private List<String> catalog() {
        return jdbc.sql("""
                SELECT format('%s %s: runs %s, errors %s, blocks %s, %s ms, %s', hook_event, command, runs, errors,
                              blocks, coalesce(median_ms::text, '-'), coalesce(last_message, '-'))
                FROM hook_catalog ORDER BY hook_event, command""").query(String.class).list();
    }

    private static String run(int n, String event, String command, String callId, int ms) {
        return attachment(n, """
                {"type":"hook_success","hookEvent":"%s","command":"%s","toolUseID":"%s","durationMs":%d}"""
                .formatted(event, command, callId, ms));
    }

    private static String error(int n, String event, String callId, String message) {
        return attachment(n, """
                {"type":"hook_error_during_execution","hookEvent":"%s","toolUseID":"%s","content":"%s"}"""
                .formatted(event, callId, message));
    }

    private static String toolError(int n, String text) {
        return line(n, "user", "[{\"type\":\"tool_result\",\"tool_use_id\":\"toolu_%d\",\"is_error\":true,\"content\":\"%s\"}]"
                .formatted(n, text));
    }

    private static String stopSummary(int n, String command, int ms) {
        return service(n, "system", """
                "subtype":"stop_hook_summary","toolUseID":"stop-%d","hookInfos":[{"command":"%s","durationMs":%d}]"""
                .formatted(n, command, ms));
    }

    private static String attachment(int n, String attachment) {
        return service(n, "attachment", "\"attachment\":" + attachment);
    }

    private static String service(int n, String type, String fields) {
        return "{\"type\":\"%s\",\"uuid\":\"%s\",\"sessionId\":\"%s\",\"timestamp\":\"2026-01-02T03:04:05.678Z\",%s}"
                .formatted(type, uuid(n), SESSION, fields);
    }
}
