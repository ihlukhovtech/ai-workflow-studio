package dev.aiw.studio.skills;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** GET /api/hooks from HTTP to a real PostgreSQL. Each test rolls back. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@Import(PostgresTestConfig.class)
class HookListApiTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;

    @Test
    @Tag("SKILLS-API-4")
    void hookWithMostErrorsComesFirstWithAllFields() throws Exception {
        hook(1, "2026-01-03T10:00:00Z", "guard.py", "block", null, "not allowed");
        hook(2, "2026-01-01T10:00:00Z", "filter.py", "run", 24, null);
        hook(3, "2026-01-02T10:00:00Z", "filter.py", "error", null, "wrong shape");

        mvc.perform(get("/api/hooks")).andExpect(status().isOk()).andExpect(content().json("""
                [{"hookEvent":"PreToolUse","command":"filter.py","lastSeenAt":"2026-01-02T10:00:00Z","runs":1,
                  "errors":1,"blocks":0,"medianMs":24,"lastErrorAt":"2026-01-02T10:00:00Z","lastMessage":"wrong shape"},
                 {"hookEvent":"PreToolUse","command":"guard.py","lastSeenAt":"2026-01-03T10:00:00Z","runs":0,
                  "errors":0,"blocks":1,"medianMs":null,"lastErrorAt":null,"lastMessage":"not allowed"}]""", true));
    }

    @Test
    @Tag("SKILLS-API-5")
    void emptyDatabaseGivesAnEmptyArray() throws Exception {
        mvc.perform(get("/api/hooks")).andExpect(status().isOk()).andExpect(content().json("[]", true));
    }

    private void hook(int n, String at, String command, String kind, Integer ms, String message) {
        jdbc.sql("""
                INSERT INTO hook_record (line_id, position, session_id, occurred_at, hook_event, command, kind,
                                         duration_ms, message)
                VALUES (?::uuid, 0, '00000000-0000-0000-0000-0000000000aa', ?::timestamptz, 'PreToolUse', ?, ?, ?, ?)""")
                .params("00000000-0000-0000-0000-%012d".formatted(n), at, command, kind, ms, message)
                .update();
    }
}
