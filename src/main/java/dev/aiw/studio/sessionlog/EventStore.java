package dev.aiw.studio.sessionlog;

import java.sql.Timestamp;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class EventStore {

    /** The primary key decides what is a duplicate, so a repeated or parallel load is safe. */
    private static final String INSERT = """
            INSERT INTO session_event
                (uuid, session_id, type, occurred_at, sidechain, agent_id, claude_version, skill_name, skill_trigger,
                 skill_call_id, failed_call_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (uuid) DO NOTHING""";

    private final JdbcTemplate jdbc;

    public EventStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Returns how many events were new. */
    public int save(List<SessionEvent> events) {
        int[] inserted = jdbc.batchUpdate(INSERT, events.stream().map(EventStore::row).toList());
        return Arrays.stream(inserted).sum();
    }

    private static Object[] row(SessionEvent e) {
        return new Object[] {e.uuid(), e.sessionId(), e.type(), Timestamp.from(e.occurredAt()), e.sidechain(),
                e.agentId(), e.claudeVersion(),
                e.skill() == null ? null : e.skill().name(),
                e.skill() == null ? null : e.skill().trigger().name().toLowerCase(Locale.ROOT),
                e.skillCallId(), e.failedCallId()};
    }
}
