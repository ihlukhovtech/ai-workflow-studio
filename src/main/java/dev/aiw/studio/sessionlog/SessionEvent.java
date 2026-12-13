package dev.aiw.studio.sessionlog;

import java.time.Instant;
import java.util.UUID;

/** One log line we keep. {@code skill} is null when the line does not call a skill. */
public record SessionEvent(
        UUID uuid,
        UUID sessionId,
        String type,
        Instant occurredAt,
        boolean sidechain,
        String agentId,
        String claudeVersion,
        SkillCall skill) {

    public record SkillCall(String name, Trigger trigger) {
    }

    /** Who called the skill: the person with a slash command, or the model with the Skill tool. */
    public enum Trigger { USER, MODEL }
}
