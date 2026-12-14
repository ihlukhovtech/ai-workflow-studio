package dev.aiw.studio.sessionlog;

import static dev.aiw.studio.sessionlog.LogLines.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.Stream;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jdbc.test.autoconfigure.JdbcTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** A skill call and its failure are two log lines; skill_catalog joins them. Each test rolls back. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PostgresTestConfig.class, EventStore.class, LineParser.class})
class SkillFailureTest {

    @Autowired EventStore store;
    @Autowired LineParser parser;
    @Autowired JdbcClient jdbc;

    @Test
    @Tag("PARSER-API-2")
    void failedCallIsCountedSeparatelyAndStaysInCalls() {
        save(skillTool(1, "art"), result(2, "toolu_1", true),
                skillTool(3, "art"), result(4, "toolu_3", false),
                skillCommand(5, "art"));

        assertThat(catalog()).containsExactly("art: calls 3, failed 1");
        assertThat(jdbc.sql("SELECT model_calls FROM skill_catalog").query(Integer.class).single()).isEqualTo(2);
    }

    @Test
    void failureOfAnotherToolIsNotAFailedSkill() {
        save(skillTool(1, "art"), result(2, "toolu_1", false), result(3, "toolu_99", true));

        assertThat(catalog()).containsExactly("art: calls 1, failed 0");
    }

    /** Most results have no is_error at all. */
    @Test
    void resultWithoutTheErrorFlagIsNotAFailure() {
        save(skillTool(1, "art"),
                line(2, "user", "[{\"type\":\"tool_result\",\"tool_use_id\":\"toolu_1\",\"content\":\"ok\"}]"));

        assertThat(catalog()).containsExactly("art: calls 1, failed 0");
    }

    @Test
    void callWhoseResultIsNotLoadedYetIsNotAFailure() {
        save(skillTool(1, "art"));
        assertThat(catalog()).containsExactly("art: calls 1, failed 0");

        save(result(2, "toolu_1", true));
        assertThat(catalog()).containsExactly("art: calls 1, failed 1");
    }

    /** A copy of the result under another uuid must not count the failure twice. */
    @Test
    void twoResultLinesForOneCallAreOneFailure() {
        save(skillTool(1, "art"), result(2, "toolu_1", true), result(3, "toolu_1", true));

        assertThat(catalog()).containsExactly("art: calls 1, failed 1");
    }

    private static String result(int n, String callId, boolean error) {
        return line(n, "user", "[{\"type\":\"tool_result\",\"tool_use_id\":\"%s\",\"content\":\"text\",\"is_error\":%s}]"
                .formatted(callId, error));
    }

    private void save(String... lines) {
        store.save(Stream.of(lines).map(l -> ((ParsedLine.Event) parser.parse(l)).event()).toList());
    }

    private List<String> catalog() {
        return jdbc.sql("""
                SELECT format('%s: calls %s, failed %s', skill_name, calls, failed_calls)
                FROM skill_catalog ORDER BY skill_name""").query(String.class).list();
    }
}
