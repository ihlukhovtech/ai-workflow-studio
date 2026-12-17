package dev.aiw.studio.sessions;

import java.time.OffsetDateTime;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class SessionStore {

    /** The session id breaks ties, so a session never moves between pages while no new lines arrive. */
    private static final String PAGE = """
            SELECT session_id, min(occurred_at) AS started_at, max(occurred_at) AS ended_at,
                   count(skill_name) AS skill_calls
            FROM session_event
            GROUP BY session_id
            ORDER BY started_at DESC, session_id
            LIMIT ? OFFSET ?""";

    private final JdbcClient jdbc;

    public SessionStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** The page and the total come from one snapshot, so a load running at the same time cannot split them. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public SessionPage page(int page, int size) {
        var items = jdbc.sql(PAGE)
                .params(size, (long) page * size)
                .query((rs, n) -> new SessionSummary(
                        rs.getObject("session_id", UUID.class),
                        rs.getObject("started_at", OffsetDateTime.class).toInstant(),
                        rs.getObject("ended_at", OffsetDateTime.class).toInstant(),
                        rs.getLong("skill_calls")))
                .list();
        long total = jdbc.sql("SELECT count(DISTINCT session_id) FROM session_event").query(Long.class).single();
        return new SessionPage(items, page, size, total);
    }
}
