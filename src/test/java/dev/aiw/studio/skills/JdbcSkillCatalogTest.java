package dev.aiw.studio.skills;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jdbc.test.autoconfigure.JdbcTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** JdbcSkillCatalog reads the skill_catalog view on a real PostgreSQL. Each test rolls back. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PostgresTestConfig.class, JdbcSkillCatalog.class})
class JdbcSkillCatalogTest {

    @Autowired SkillCatalog catalog;
    @Autowired JdbcClient jdbc;

    @Test
    @Tag("SKILLS-API-1")
    @Tag("SKILLS-API-2")
    void lastCalledSkillComesFirstWithAllCounts() {
        call(1, "old", "user", "2026-01-01T10:00:00Z", null);
        call(2, "new", "model", "2026-01-03T10:00:00Z", "toolu_2");
        call(3, "new", "user", "2026-01-02T10:00:00Z", null);
        call(4, "mid", "model", "2026-01-02T12:00:00Z", "toolu_4");
        failure(5, "toolu_2");

        assertThat(catalog.lastCalledFirst()).containsExactly(
                new SkillSummary("new", Instant.parse("2026-01-03T10:00:00Z"), 1, 1, 2, 1),
                new SkillSummary("mid", Instant.parse("2026-01-02T12:00:00Z"), 0, 1, 1, 0),
                new SkillSummary("old", Instant.parse("2026-01-01T10:00:00Z"), 1, 0, 1, 0));
    }

    @Test
    @Tag("SKILLS-API-1")
    void sameLastCallIsOrderedByName() {
        call(1, "b", "user", "2026-01-01T10:00:00Z", null);
        call(2, "a", "user", "2026-01-01T10:00:00Z", null);

        assertThat(catalog.lastCalledFirst()).extracting(SkillSummary::skillName).containsExactly("a", "b");
    }

    @Test
    @Tag("SKILLS-API-3")
    void emptyDatabaseGivesAnEmptyList() {
        assertThat(catalog.lastCalledFirst()).isEmpty();
    }

    private void call(int n, String skill, String trigger, String at, String callId) {
        jdbc.sql("""
                INSERT INTO session_event (uuid, session_id, type, occurred_at, sidechain, skill_name, skill_trigger,
                                           skill_call_id)
                VALUES (?::uuid, '00000000-0000-0000-0000-0000000000aa', ?, ?::timestamptz, false, ?, ?, ?)""")
                .params(uuid(n), trigger.equals("user") ? "user" : "assistant", at, skill, trigger, callId)
                .update();
    }

    private void failure(int n, String callId) {
        jdbc.sql("""
                INSERT INTO session_event (uuid, session_id, type, occurred_at, sidechain, failed_call_id)
                VALUES (?::uuid, '00000000-0000-0000-0000-0000000000aa', 'user', now(), false, ?)""")
                .params(uuid(n), callId)
                .update();
    }

    private static String uuid(int n) {
        return "00000000-0000-0000-0000-%012d".formatted(n);
    }
}
