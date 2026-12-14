package dev.aiw.studio.sessionlog;

import static dev.aiw.studio.sessionlog.LogLines.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.JdbcTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Real PostgreSQL and the real Flyway scripts. Each test rolls back. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PostgresTestConfig.class, EventStore.class, LineParser.class})
class EventStoreTest {

    @Autowired EventStore store;
    @Autowired LineParser parser;
    @Autowired JdbcClient jdbc;

    @Test
    void aLogLineReachesSql() {
        store.save(List.of(event(skillCommand(1, "demo")), event(skillTool(2, "demo")), event(line(3, "user", "\"hi\""))));

        assertThat(jdbc.sql("SELECT count(*) FROM session_event").query(Integer.class).single()).isEqualTo(3);
        assertThat(jdbc.sql("""
                SELECT skill_name || ' ' || skill_trigger || ' ' || (occurred_at AT TIME ZONE 'UTC')
                FROM session_event WHERE skill_name IS NOT NULL ORDER BY uuid""").query(String.class).list())
                .containsExactly("demo user 2026-01-02 03:04:05.678", "demo model 2026-01-02 03:04:05.678");
    }

    @Test
    void savingTheSameLineTwiceKeepsOneRow() {
        assertThat(store.save(List.of(event(skillCommand(1, "demo"))))).isEqualTo(1);

        assertThat(store.save(List.of(event(skillCommand(1, "demo")), event(skillTool(2, "demo"))))).isEqualTo(1);

        assertThat(jdbc.sql("SELECT count(*) FROM session_event").query(Integer.class).single()).isEqualTo(2);
    }

    private SessionEvent event(String line) {
        return ((ParsedLine.Event) parser.parse(line)).event();
    }
}
