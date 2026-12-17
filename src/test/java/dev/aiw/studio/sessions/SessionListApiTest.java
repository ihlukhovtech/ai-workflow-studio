package dev.aiw.studio.sessions;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** GET /api/sessions on a real PostgreSQL. MockMvc runs in the test thread, so each test rolls back. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfig.class)
@Transactional
class SessionListApiTest {

    // Made-up ids. B and C start at the same moment, so only the id orders them.
    static final String A = "00000000-0000-0000-0000-00000000000a";
    static final String B = "00000000-0000-0000-0000-00000000000b";
    static final String C = "00000000-0000-0000-0000-00000000000c";

    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;

    int line;

    @Test
    @Tag("SESSIONS-API-1")
    void newestSessionsFirstAndTheOrderHoldsAcrossPages() throws Exception {
        event(A, "2026-01-01T10:00:00Z", false, null);
        event(C, "2026-01-03T10:00:00Z", false, null);
        event(B, "2026-01-03T10:00:00Z", false, null);

        mvc.perform(get("/api/sessions?page=0&size=2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].sessionId", contains(B, C)));
        mvc.perform(get("/api/sessions?page=1&size=2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].sessionId", contains(A)))
                .andExpect(jsonPath("$.total").value(3));
    }

    @Test
    @Tag("SESSIONS-API-2")
    void aSessionRunsFromItsFirstToItsLastLineAndCountsItsSkillCalls() throws Exception {
        event(A, "2026-01-02T03:04:05.678Z", false, "art");
        event(A, "2026-01-02T05:00:00Z", true, "do");   // a subagent line belongs to the session too
        event(A, "2026-01-02T04:00:00Z", false, null);

        mvc.perform(get("/api/sessions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sessionId").value(A))
                .andExpect(jsonPath("$.items[0].startedAt").value("2026-01-02T03:04:05.678Z"))
                .andExpect(jsonPath("$.items[0].endedAt").value("2026-01-02T05:00:00Z"))
                .andExpect(jsonPath("$.items[0].skillCalls").value(2));
    }

    @Test
    @Tag("SESSIONS-API-2")
    void theResponseHasExactlyTheAgreedFieldsAndDefaults() throws Exception {
        event(A, "2026-01-01T10:00:00Z", false, null);

        mvc.perform(get("/api/sessions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keys()", containsInAnyOrder("items", "page", "size", "total")))
                .andExpect(jsonPath("$.items[0].keys()",
                        containsInAnyOrder("sessionId", "startedAt", "endedAt", "skillCalls")))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.total").value(1));
    }

    @Test
    @Tag("SESSIONS-API-3")
    void aPageAfterTheLastIsEmptyAndKeepsTheTotal() throws Exception {
        event(A, "2026-01-01T10:00:00Z", false, null);

        mvc.perform(get("/api/sessions?page=5&size=1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", empty()))
                .andExpect(jsonPath("$.page").value(5))
                .andExpect(jsonPath("$.size").value(1))
                .andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void noSessionsGiveAnEmptyFirstPage() throws Exception {
        mvc.perform(get("/api/sessions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", empty()))
                .andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void theLargestPageSizeIsAllowed() throws Exception {
        mvc.perform(get("/api/sessions?size=100")).andExpect(status().isOk());
    }

    @ParameterizedTest
    @Tag("SESSIONS-ERR-1")
    @CsvSource({"page=-1", "page=x", "size=0", "size=101", "size=x", "page=99999999999"})
    void aWrongPageOrSizeIsABadRequest(String query) throws Exception {
        mvc.perform(get("/api/sessions?" + query)).andExpect(status().isBadRequest());
    }

    private void event(String session, String at, boolean sidechain, String skill) {
        jdbc.sql("""
                INSERT INTO session_event (uuid, session_id, type, occurred_at, sidechain, skill_name, skill_trigger)
                VALUES (?, ?, 'user', ?, ?, ?, ?)""")
                .params(UUID.fromString("00000000-0000-0000-0001-%012d".formatted(++line)), UUID.fromString(session),
                        Timestamp.from(Instant.parse(at)), sidechain, skill, skill == null ? null : "user")
                .update();
    }
}
