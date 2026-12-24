package dev.aiw.studio.skills;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Reads the hook_catalog view. */
@Repository
class JdbcHookCatalog implements HookCatalog {

    /** Event and command break ties, so the order is stable between reads. */
    private static final String MOST_ERRORS_FIRST = """
            SELECT hook_event, command, last_seen_at, runs, errors, blocks, median_ms, last_error_at, last_message
            FROM hook_catalog
            ORDER BY errors DESC, last_seen_at DESC, hook_event, command""";

    private final JdbcClient jdbc;

    JdbcHookCatalog(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<HookSummary> mostErrorsFirst() {
        return jdbc.sql(MOST_ERRORS_FIRST).query(JdbcHookCatalog::row).list();
    }

    private static HookSummary row(ResultSet rs, int n) throws SQLException {
        Timestamp lastError = rs.getTimestamp("last_error_at");
        return new HookSummary(rs.getString("hook_event"), rs.getString("command"),
                rs.getTimestamp("last_seen_at").toInstant(), rs.getLong("runs"), rs.getLong("errors"),
                rs.getLong("blocks"), rs.getObject("median_ms", Integer.class),
                lastError == null ? null : lastError.toInstant(), rs.getString("last_message"));
    }
}
