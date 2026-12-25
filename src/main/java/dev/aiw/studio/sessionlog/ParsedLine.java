package dev.aiw.studio.sessionlog;

import java.util.List;

/** What one log line turned into. The loader must handle every case, so nothing is dropped silently. */
public sealed interface ParsedLine {

    /**
     * {@code hooks}: hooks that blocked a tool call on this line, usually none.
     * {@code usage}: tokens of the answer this line belongs to; null for a user line.
     * {@code unknownTag}: the message starts with a tag the parser does not know; null in the usual case.
     */
    record Event(SessionEvent event, List<HookRecord> hooks, MessageUsage usage, String unknownTag)
            implements ParsedLine {
    }

    /** A service line that only tells what hooks did. */
    record Hooks(List<HookRecord> hooks) implements ParsedLine {
    }

    /** Valid JSON of a type we do not load. */
    record Skipped(String type) implements ParsedLine {
    }

    /** Not JSON, or a required field is missing or has the wrong shape. */
    record Malformed(String reason) implements ParsedLine {
    }
}
