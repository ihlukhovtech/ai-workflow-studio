package dev.aiw.studio.skills;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Reads the skill_call_usage view. */
@Repository
class JdbcSkillCallLog implements SkillCallLog {

    /** The line id breaks ties, so the order is stable between reads. "failed" is counted as in skill_catalog. */
    private static final String OLDEST_FIRST = """
            SELECT u.session_id, u.skill_name, u.skill_trigger, u.occurred_at, u.output_tokens,
                   u.subagent_output_tokens, u.context_growth, u.active_seconds,
                   EXISTS (SELECT 1 FROM session_event f WHERE f.failed_call_id = e.skill_call_id) AS failed
            FROM skill_call_usage u
            JOIN session_event e ON e.uuid = u.call_line_id
            ORDER BY u.occurred_at, u.call_line_id""";

    private final JdbcClient jdbc;

    JdbcSkillCallLog(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<SkillCall> oldestFirst() {
        return jdbc.sql(OLDEST_FIRST).query(JdbcSkillCallLog::row).list();
    }

    private static SkillCall row(ResultSet rs, int n) throws SQLException {
        return new SkillCall(rs.getObject("session_id", UUID.class), rs.getString("skill_name"),
                rs.getString("skill_trigger"), rs.getTimestamp("occurred_at").toInstant(), rs.getBoolean("failed"),
                rs.getLong("output_tokens"), rs.getLong("subagent_output_tokens"), rs.getLong("context_growth"),
                rs.getLong("active_seconds"));
    }
}
