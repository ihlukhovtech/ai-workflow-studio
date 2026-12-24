package dev.aiw.studio.sessionlog;

import java.time.Instant;
import java.util.UUID;

/**
 * One thing a log line says about a hook.
 *
 * @param position   place inside the line: one line can report several hooks
 * @param hookEvent  when the hook starts, for example PreToolUse or Stop
 * @param command    the hook's command; null for an error, such a line does not name it
 * @param durationMs null when the line does not tell
 * @param callId     the same for the run and the error of one hook call; null when the line has none
 * @param message    why the hook failed or blocked; null for a run
 */
public record HookRecord(
        UUID lineId,
        int position,
        UUID sessionId,
        Instant occurredAt,
        String hookEvent,
        String command,
        Kind kind,
        Integer durationMs,
        String callId,
        String message) {

    /** ERROR: Claude Code could not use the hook's answer. BLOCK: the hook stopped a tool call or the end of a turn. */
    public enum Kind { RUN, ERROR, BLOCK }
}
