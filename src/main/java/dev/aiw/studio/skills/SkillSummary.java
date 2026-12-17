package dev.aiw.studio.skills;

import java.time.Instant;

/** One row of the skill_catalog view, as GET /api/skills returns it. {@code lastCallAt} is written as ISO-8601 UTC. */
public record SkillSummary(String skillName, Instant lastCallAt, long userCalls, long modelCalls, long calls,
        long failedCalls) {
}
