package dev.aiw.studio.sessionlog;

import java.time.Instant;
import java.util.UUID;

/**
 * One log line we keep.
 *
 * @param skill        null when the line does not call a skill
 * @param skillCallId  id of the Skill tool call; null when the person typed the command, such a call has no id
 * @param failedCallId id of the tool call that this line reports as failed, of any tool; null in the usual case
 */
public record SessionEvent(
        UUID uuid,
        UUID sessionId,
        String type,
        Instant occurredAt,
        boolean sidechain,
        String agentId,
        String claudeVersion,
        SkillCall skill,
        String skillCallId,
        String failedCallId) {

    /** A line without tool call ids. */
    public SessionEvent(UUID uuid, UUID sessionId, String type, Instant occurredAt, boolean sidechain,
            String agentId, String claudeVersion, SkillCall skill) {
        this(uuid, sessionId, type, occurredAt, sidechain, agentId, claudeVersion, skill, null, null);
    }

    public record SkillCall(String name, Trigger trigger) {
    }

    /** Who called the skill: the person with a slash command, or the model with the Skill tool. */
    public enum Trigger { USER, MODEL }
}
