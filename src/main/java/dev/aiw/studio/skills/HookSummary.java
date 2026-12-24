package dev.aiw.studio.skills;

import java.time.Instant;

/**
 * One row of the hook_catalog view, as GET /api/hooks returns it. Times are written as ISO-8601 UTC.
 * {@code medianMs}, {@code lastErrorAt} and {@code lastMessage} are null when the logs do not tell.
 */
public record HookSummary(String hookEvent, String command, Instant lastSeenAt, long runs, long errors, long blocks,
        Integer medianMs, Instant lastErrorAt, String lastMessage) {
}
