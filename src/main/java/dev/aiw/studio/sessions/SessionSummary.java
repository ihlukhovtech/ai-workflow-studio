package dev.aiw.studio.sessions;

import java.time.Instant;
import java.util.UUID;

/**
 * One session in the list. Subagent lines belong to the session they ran in.
 *
 * @param startedAt  time of the first line of the session
 * @param endedAt    time of the last line of the session
 * @param skillCalls skill calls of the session, typed by the person or made by the model
 */
public record SessionSummary(UUID sessionId, Instant startedAt, Instant endedAt, long skillCalls) {
}
