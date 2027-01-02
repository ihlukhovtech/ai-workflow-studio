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

/** What each answer of the model took, and what a session took in total. Each test rolls back. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PostgresTestConfig.class, EventStore.class, LineParser.class, SessionLogLoader.class})
class ModelResponseTest {

    private static final String OTHER_SESSION = "00000000-0000-0000-0000-0000000000bb";

    @Autowired SessionLogLoader loader;
    @Autowired JdbcClient jdbc;
    @TempDir Path root;

    /** AC1. Four different numbers, so a mixed-up column is seen. The time is that of the first line of the answer. */
    @Test
    @Tag("PARSER-API-6")
    void anAnswerHasItsSessionModelTimeAndFourNumbers() throws IOException {
        load("a", answer(1, "03:00:01", "msg_1", "big-model", 12, 340, 2000, 15000),
                answer(2, "03:00:02", "msg_1", "big-model", 12, 340, 2000, 15000),
                answer(3, "03:00:09", "msg_2", "small-model", 7, 55, 300, 17000));

        assertThat(responses()).containsExactly(
                SESSION + " big-model 03:00:01 in 12 out 340 write 2000 read 15000",
                SESSION + " small-model 03:00:09 in 7 out 55 write 300 read 17000");
    }

    /** AC1. Claude Code writes such a line itself, for example after an API error. */
    @Test
    @Tag("PARSER-API-6")
    void linesThatNoModelWroteAreNotAnswers() throws IOException {
        load("a", line(1, "user", "\"made-up question\""),
                answer(2, "03:00:01", "made-up-id", "<synthetic>", 0, 0, 0, 0));

        assertThat(responses()).isEmpty();
        assertThat(sessions()).isEmpty();
    }

    /** AC2. One row per model; an answer of several lines is added once; another session stays apart. */
    @Test
    @Tag("PARSER-API-7")
    void aSessionHasTheSumOfItsAnswersForEachModel() throws IOException {
        load("a", answer(1, "03:00:01", "msg_1", "big-model", 12, 340, 2000, 15000),
                answer(2, "03:00:02", "msg_1", "big-model", 12, 340, 2000, 15000),
                answer(3, "03:00:03", "msg_2", "big-model", 1, 20, 300, 4000),
                answer(4, "03:00:04", "msg_3", "small-model", 7, 55, 0, 9));
        load("b", inOtherSession(answer(5, "03:00:05", "msg_4", "big-model", 5, 6, 7, 8)));

        assertThat(sessions()).containsExactly(
                SESSION + " big-model in 13 out 360 write 2300 read 19000",
                SESSION + " small-model in 7 out 55 write 0 read 9",
                OTHER_SESSION + " big-model in 5 out 6 write 7 read 8");
    }

    /** AC2. The logs of a subagent are in another file, but it was the session that paid for them. */
    @Test
    @Tag("PARSER-API-7")
    void tokensOfASubagentBelongToTheSessionThatStartedIt() throws IOException {
        load("a", answer(1, "03:00:01", "msg_1", "big-model", 1, 10, 100, 1000));
        load("agent-a1", answer(2, "03:00:02", "msg_2", "big-model", 2, 20, 200, 2000)
                .replace("\"isSidechain\":false", "\"isSidechain\":true,\"agentId\":\"a1\""));

        assertThat(sessions()).containsExactly(SESSION + " big-model in 3 out 30 write 300 read 3000");
    }

    /** AC3. The same files again, and the same lines from one more file. */
    @Test
    @Tag("PARSER-INV-6")
    void aRepeatedLoadDoesNotChangeTheSums() throws IOException {
        String[] lines = {answer(1, "03:00:01", "msg_1", "big-model", 12, 340, 2000, 15000),
                answer(2, "03:00:02", "msg_1", "big-model", 12, 340, 2000, 15000),
                answer(3, "03:00:03", "msg_2", "small-model", 1, 20, 300, 4000)};
        load("a", lines);
        List<String> responsesBefore = responses();
        List<String> sessionsBefore = sessions();

        load("a", lines);
        load("copy", lines);

        assertThat(sessionsBefore).hasSize(2);
        assertThat(sessions()).isEqualTo(sessionsBefore);
        assertThat(responses()).isEqualTo(responsesBefore);
    }

    /** AC3. A continued session can repeat an old answer under new line ids: the tokens were paid only once. */
    @Test
    @Tag("PARSER-INV-6")
    @Tag("PARSER-API-7")
    void anAnswerCopiedIntoAnotherSessionIsCountedOnce() throws IOException {
        load("a", answer(1, "03:00:01", "msg_1", "big-model", 12, 340, 2000, 15000));
        load("b", inOtherSession(answer(2, "03:00:01", "msg_1", "big-model", 12, 340, 2000, 15000)),
                inOtherSession(answer(3, "03:00:07", "msg_2", "big-model", 1, 2, 3, 4)));

        assertThat(sessions()).containsExactly(
                SESSION + " big-model in 12 out 340 write 2000 read 15000",
                OTHER_SESSION + " big-model in 1 out 2 write 3 read 4");
    }

    private List<String> responses() {
        return jdbc.sql("""
                SELECT format('%s %s %s in %s out %s write %s read %s', session_id, model,
                              to_char(responded_at AT TIME ZONE 'UTC', 'HH24:MI:SS'),
                              input_tokens, output_tokens, cache_write_tokens, cache_read_tokens)
                FROM model_response ORDER BY responded_at""").query(String.class).list();
    }

    private List<String> sessions() {
        return jdbc.sql("""
                SELECT format('%s %s in %s out %s write %s read %s', session_id, model,
                              input_tokens, output_tokens, cache_write_tokens, cache_read_tokens)
                FROM session_usage ORDER BY session_id, model""").query(String.class).list();
    }

    private void load(String file, String... lines) throws IOException {
        Files.writeString(root.resolve(file + ".jsonl"), String.join("\n", lines) + "\n");
        loader.load(root);
    }

    private static String inOtherSession(String line) {
        return line.replace(SESSION, OTHER_SESSION);
    }

    private static String answer(int n, String time, String messageId, String model, int input, int output,
            int cacheWrite, int cacheRead) {
        return line(n, "assistant", "[]").replace("03:04:05.678", time).replace("\"content\":[]", """
                "id":"%s","model":"%s","content":[],"usage":{"input_tokens":%d,"output_tokens":%d,\
                "cache_creation_input_tokens":%d,"cache_read_input_tokens":%d}"""
                .formatted(messageId, model, input, output, cacheWrite, cacheRead));
    }
}
