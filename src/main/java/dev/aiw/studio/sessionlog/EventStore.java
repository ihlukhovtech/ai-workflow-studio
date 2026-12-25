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

    private static final String INSERT_HOOK = """
            INSERT INTO hook_record
                (line_id, position, session_id, occurred_at, hook_event, command, kind, duration_ms, call_id, message)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (line_id, position) DO NOTHING""";

    private static final String INSERT_USAGE = """
            INSERT INTO message_usage
                (message_id, line_id, model, input_tokens, output_tokens, cache_write_tokens, cache_write_1h_tokens,
                 cache_read_tokens)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (message_id) DO NOTHING""";

    private final JdbcTemplate jdbc;

    public EventStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Returns how many events were new. */
    public int save(List<SessionEvent> events) {
        int[] inserted = jdbc.batchUpdate(INSERT, events.stream().map(EventStore::row).toList());
        return Arrays.stream(inserted).sum();
    }

    /** Returns how many hook records were new. */
    public int saveHooks(List<HookRecord> hooks) {
        int[] inserted = jdbc.batchUpdate(INSERT_HOOK, hooks.stream().map(EventStore::row).toList());
        return Arrays.stream(inserted).sum();
    }

    /** Returns how many answers were new. */
    public int saveUsage(List<MessageUsage> usage) {
        int[] inserted = jdbc.batchUpdate(INSERT_USAGE, usage.stream().map(EventStore::row).toList());
        return Arrays.stream(inserted).sum();
    }

    private static Object[] row(MessageUsage u) {
        return new Object[] {u.messageId(), u.lineId(), u.model(), u.input(), u.output(), u.cacheWrite(),
                u.cacheWrite1h(), u.cacheRead()};
    }

    private static Object[] row(HookRecord h) {
        return new Object[] {h.lineId(), h.position(), h.sessionId(), Timestamp.from(h.occurredAt()), h.hookEvent(),
                h.command(), h.kind().name().toLowerCase(Locale.ROOT), h.durationMs(), h.callId(), h.message()};
    }

    private static Object[] row(SessionEvent e) {
        return new Object[] {e.uuid(), e.sessionId(), e.type(), Timestamp.from(e.occurredAt()), e.sidechain(),
                e.agentId(), e.claudeVersion(),
                e.skill() == null ? null : e.skill().name(),
                e.skill() == null ? null : e.skill().trigger().name().toLowerCase(Locale.ROOT),
                e.skillCallId(), e.failedCallId()};
    }
}
