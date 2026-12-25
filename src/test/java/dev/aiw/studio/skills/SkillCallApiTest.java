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

/** GET /api/skill-calls from HTTP to a real PostgreSQL. Each test rolls back. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@Import(PostgresTestConfig.class)
class SkillCallApiTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;

    @Test
    @Tag("SKILLS-API-6")
    void callsComeOldestFirstWithWhatEachOneTook() throws Exception {
        // Written newest first, so the order cannot come from the insert.
        line(4, "2026-01-01T10:02:00Z", "review", "model", "toolu_1", null);
        line(5, "2026-01-01T10:02:30Z", null, null, null, "toolu_1");
        line(1, "2026-01-01T10:00:00Z", "plan", "user", null, null);
        line(2, "2026-01-01T10:00:20Z", null, null, null, null);
        answer(2, 1000, 70);
        line(3, "2026-01-01T10:01:00Z", null, null, null, null);
        answer(3, 1500, 30);

        mvc.perform(get("/api/skill-calls")).andExpect(status().isOk()).andExpect(content().json("""
                [{"sessionId":"00000000-0000-0000-0000-0000000000aa","skillName":"plan","trigger":"user",
                  "calledAt":"2026-01-01T10:00:00Z","failed":false,"outputTokens":100,"subagentOutputTokens":0,
                  "contextGrowth":500,"activeSeconds":60},
                 {"sessionId":"00000000-0000-0000-0000-0000000000aa","skillName":"review","trigger":"model",
                  "calledAt":"2026-01-01T10:02:00Z","failed":true,"outputTokens":0,"subagentOutputTokens":0,
                  "contextGrowth":0,"activeSeconds":30}]""", true));
    }

    @Test
    @Tag("SKILLS-API-7")
    void emptyDatabaseGivesAnEmptyArray() throws Exception {
        mvc.perform(get("/api/skill-calls")).andExpect(status().isOk()).andExpect(content().json("[]", true));
    }

    private void line(int n, String at, String skill, String trigger, String callId, String failedCallId) {
        jdbc.sql("""
                INSERT INTO session_event (uuid, session_id, occurred_at, type, sidechain, skill_name,
                                           skill_trigger, skill_call_id, failed_call_id)
                VALUES (?::uuid, '00000000-0000-0000-0000-0000000000aa', ?::timestamptz, 'assistant', false, ?, ?, ?, ?)""")
                .params(id(n), at, skill, trigger, callId, failedCallId)
                .update();
    }

    private void answer(int n, int input, int output) {
        jdbc.sql("""
                INSERT INTO message_usage (message_id, line_id, model, input_tokens, output_tokens, cache_write_tokens,
                                           cache_write_1h_tokens, cache_read_tokens)
                VALUES (?, ?::uuid, 'demo-model', ?, ?, 0, 0, 0)""")
                .params("msg_" + n, id(n), input, output)
                .update();
    }

    private static String id(int n) {
        return "00000000-0000-0000-0000-%012d".formatted(n);
    }
}
