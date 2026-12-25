package dev.aiw.studio.skills;

import java.time.Instant;
import java.util.UUID;

/**
 * One skill call and what it took until the next call in its session, as GET /api/skill-calls returns it.
 * {@code trigger} is "user" or "model". How the numbers are counted: view skill_call_usage.
 */
public record SkillCall(UUID sessionId, String skillName, String trigger, Instant calledAt, boolean failed,
        long outputTokens, long subagentOutputTokens, long contextGrowth, long activeSeconds) {
}
