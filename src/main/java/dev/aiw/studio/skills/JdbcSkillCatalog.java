package dev.aiw.studio.skills;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Reads the skill_catalog view. Only names, times and counts: no message text, arguments or paths. */
@Repository
class JdbcSkillCatalog implements SkillCatalog {

    /** Name breaks ties, so the order is stable between reads. */
    private static final String LAST_CALLED_FIRST = """
            SELECT skill_name, last_call_at, user_calls, model_calls, calls, failed_calls
            FROM skill_catalog
            ORDER BY last_call_at DESC, skill_name""";

    private final JdbcClient jdbc;

    JdbcSkillCatalog(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<SkillSummary> lastCalledFirst() {
        return jdbc.sql(LAST_CALLED_FIRST).query(JdbcSkillCatalog::row).list();
    }

    private static SkillSummary row(ResultSet rs, int n) throws SQLException {
        return new SkillSummary(rs.getString("skill_name"), rs.getTimestamp("last_call_at").toInstant(),
                rs.getLong("user_calls"), rs.getLong("model_calls"), rs.getLong("calls"), rs.getLong("failed_calls"));
    }
}
