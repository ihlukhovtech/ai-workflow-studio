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

/** The skill_catalog view on a real PostgreSQL. Each test rolls back. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PostgresTestConfig.class, EventStore.class, LineParser.class})
class SkillCatalogTest {

    @Autowired EventStore store;
    @Autowired LineParser parser;
    @Autowired JdbcClient jdbc;

    @Test
    @Tag("PARSER-API-1")
    void oneRowPerSkillWithCallsByCallerAndTheLastCall() {
        save(skillCommand(1, "art"),
                skillTool(2, "art").replace("2026-01-02", "2026-01-05"),
                skillTool(3, "art"),
                skillCommand(4, "do"),
                builtInCommand(5, "model"),
                line(6, "user", "\"hi\""));

        assertThat(catalog()).containsExactly(
                "art: user 1, model 2, all 3, last 2026-01-05",
                "do: user 1, model 0, all 1, last 2026-01-02");
    }

    @Test
    void noSkillCallsGiveAnEmptyCatalog() {
        save(line(1, "user", "\"hi\""));

        assertThat(catalog()).isEmpty();
    }

    private void save(String... lines) {
        store.save(Stream.of(lines).map(l -> ((ParsedLine.Event) parser.parse(l)).event()).toList());
    }

    private List<String> catalog() {
        return jdbc.sql("""
                SELECT format('%s: user %s, model %s, all %s, last %s', skill_name, user_calls, model_calls, calls,
                              (last_call_at AT TIME ZONE 'UTC')::date)
                FROM skill_catalog ORDER BY skill_name""").query(String.class).list();
    }
}
