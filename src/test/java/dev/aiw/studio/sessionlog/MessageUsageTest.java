package dev.aiw.studio.sessionlog;

import static dev.aiw.studio.sessionlog.LogLines.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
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

/** Tokens of the model's answers, and what one skill call cost. Each test rolls back. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PostgresTestConfig.class, EventStore.class, LineParser.class, SessionLogLoader.class})
class MessageUsageTest {

    @Autowired SessionLogLoader loader;
    @Autowired JdbcClient jdbc;
    @TempDir Path root;

    /** Claude Code writes one line per block of an answer and repeats the same usage on each. */
    @Test
    @Tag("PARSER-INV-6")
    void anAnswerWrittenInSeveralLinesIsCountedOnce() throws IOException {
        LoadReport report = load(answer(1, "03:00:00", "msg_1", 100, 7), answer(2, "03:00:01", "msg_1", 100, 7),
                answer(3, "03:00:02", "msg_2", 200, 5));

        assertThat(report.newEvents()).isEqualTo(3);
        assertThat(report.newAnswers()).isEqualTo(2);
        assertThat(jdbc.sql("SELECT sum(output_tokens) FROM message_usage").query(Integer.class).single()).isEqualTo(12);
    }

    @Test
    void everyKindOfTokensIsStored() throws IOException {
        load(line(1, "assistant", "[]").replace("\"content\":[]", """
                "id":"msg_1","model":"demo-model","content":[],"usage":{"input_tokens":1,"output_tokens":2,\
                "cache_creation_input_tokens":30,"cache_read_input_tokens":4,\
                "cache_creation":{"ephemeral_5m_input_tokens":10,"ephemeral_1h_input_tokens":20}}"""));

        assertThat(jdbc.sql("""
                SELECT concat_ws(' ', model, input_tokens, output_tokens, cache_write_tokens, cache_write_1h_tokens,
                                 cache_read_tokens)
                FROM message_usage""").query(String.class).single()).isEqualTo("demo-model 1 2 30 20 4");
    }

    /** Events loaded before the table existed get their tokens from the next load. */
    @Test
    @Tag("PARSER-INV-6")
    void aRepeatedLoadFillsTokensOfOldEventsAndThenAddsNothing() throws IOException {
        load(answer(1, "03:00:00", "msg_1", 100, 7));
        jdbc.sql("DELETE FROM message_usage").update();

        LoadReport second = loader.load(root);
        LoadReport third = loader.load(root);

        assertThat(second.newEvents()).isZero();
        assertThat(second.newAnswers()).isEqualTo(1);
        assertThat(third.newAnswers()).isZero();
    }

    /** Such a line is written by Claude Code itself, for example after an API error. */
    @Test
    void aLineNotWrittenByAModelIsAnEventWithoutTokens() throws IOException {
        LoadReport report = load(answer(1, "03:00:00", "msg_1", 0, 0).replace("demo-model", "<synthetic>"));

        assertThat(report.newEvents()).isEqualTo(1);
        assertThat(report.newAnswers()).isZero();
    }

    @Test
    @Tag("PARSER-ERR-7")
    void tokensInAnUnknownShapeAreReported() throws IOException {
        String good = answer(1, "03:00:00", "msg_1", 100, 7);
        LoadReport report = load(good.replace("\"id\":\"msg_1\",", ""),
                good.replace("\"output_tokens\":7", "\"output_tokens\":\"7\""),
                good.replace("\"output_tokens\"", "\"tokens_out\""));

        assertThat(report.malformed()).isEqualTo(Map.of("bad or missing field in a line of type assistant", 3));
        assertThat(report.newAnswers()).isZero();
    }

    @Test
    @Tag("PARSER-API-4")
    void aCallOwnsTheTokensUntilTheNextCall() throws IOException {
        load(answer(1, "03:00:00", "msg_0", 100, 1000),
                at("03:01:00", skillCommand(2, "plan")),
                answer(3, "03:02:00", "msg_1", 200, 10),
                answer(4, "03:03:00", "msg_2", 900, 20),
                answer(5, "03:03:30", "msg_3", 500, 1),
                at("03:04:00", skillCommand(6, "build")),
                answer(7, "03:05:00", "msg_4", 300, 5));

        assertThat(usage()).isEqualTo("""
                plan: output 31, subagents 0, context +700, active 150s
                build: output 5, subagents 0, context +0, active 60s""");
    }

    @Test
    @Tag("PARSER-API-4")
    void tokensOfSubagentsAreCountedApart() throws IOException {
        load(at("03:00:00", skillCommand(1, "plan")),
                answer(2, "03:01:00", "msg_1", 100, 10),
                answer(3, "03:02:00", "msg_2", 5000, 400).replace("\"isSidechain\":false",
                        "\"isSidechain\":true,\"agentId\":\"a1\""),
                answer(4, "03:03:00", "msg_3", 150, 1));

        assertThat(usage()).isEqualTo("plan: output 11, subagents 400, context +50, active 180s");
    }

    /** The person went for lunch: a long pause counts as five minutes. */
    @Test
    @Tag("PARSER-API-4")
    void aLongPauseIsNotWorkingTime() throws IOException {
        load(at("03:00:00", skillCommand(1, "plan")),
                answer(2, "03:01:00", "msg_1", 100, 10),
                answer(3, "09:01:00", "msg_2", 100, 10));

        assertThat(usage()).isEqualTo("plan: output 20, subagents 0, context +0, active 360s");
    }

    /** The answer that calls the skill starts before the call: its context is the starting point. */
    @Test
    @Tag("PARSER-API-4")
    void contextGrowsFromTheAnswerThatMadeTheCall() throws IOException {
        load(answer(1, "03:00:00", "msg_1", 100, 10),
                at("03:00:01", skillTool(2, "plan")),
                answer(3, "03:01:00", "msg_2", 700, 5),
                answer(4, "03:02:00", "msg_3", 900, 5));

        assertThat(usage()).isEqualTo("plan: output 10, subagents 0, context +800, active 119s");
    }

    /** Claude Code writes a typed command as several lines with one time. The pause before them is not work. */
    @Test
    @Tag("PARSER-API-4")
    void linesOfTheSameMomentBelongToTheNextCall() throws IOException {
        load(at("03:00:00", skillCommand(1, "plan")),
                answer(2, "03:01:00", "msg_1", 100, 10),
                at("03:05:00", line(3, "user", "\"text of the skill\"")),
                at("03:05:00", skillCommand(4, "build")));

        assertThat(usage()).isEqualTo("""
                plan: output 10, subagents 0, context +0, active 60s
                build: output 0, subagents 0, context +0, active 0s""");
    }

    @Test
    @Tag("PARSER-API-4")
    void aCallWithNoAnswerYetHasZeros() throws IOException {
        load(at("03:00:00", skillCommand(1, "plan")));

        assertThat(usage()).isEqualTo("plan: output 0, subagents 0, context +0, active 0s");
    }

    private String usage() {
        return String.join("\n", jdbc.sql("""
                SELECT format('%s: output %s, subagents %s, context +%s, active %ss', skill_name, output_tokens,
                              subagent_output_tokens, context_growth, active_seconds)
                FROM skill_call_usage ORDER BY occurred_at""").query(String.class).list());
    }

    private LoadReport load(String... lines) throws IOException {
        Files.writeString(root.resolve("a.jsonl"), String.join("\n", lines) + "\n");
        return loader.load(root);
    }

    private static String at(String time, String line) {
        return line.replace("03:04:05.678", time);
    }

    /** {@code context}: all tokens the model read for this answer. */
    private static String answer(int n, String time, String messageId, int context, int output) {
        return at(time, line(n, "assistant", "[]")).replace("\"content\":[]", """
                "id":"%s","model":"demo-model","content":[],"usage":{"input_tokens":1,"output_tokens":%d,\
                "cache_creation_input_tokens":0,"cache_read_input_tokens":%d}""".formatted(messageId, output, context - 1));
    }
}
