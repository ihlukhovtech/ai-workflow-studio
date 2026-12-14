package dev.aiw.studio.sessionlog;

/** What one log line turned into. The loader must handle every case, so nothing is dropped silently. */
public sealed interface ParsedLine {

    /** {@code unknownTag}: the message starts with a tag the parser does not know; null in the usual case. */
    record Event(SessionEvent event, String unknownTag) implements ParsedLine {
    }

    /** Valid JSON of a type we do not load. */
    record Skipped(String type) implements ParsedLine {
    }

    /** Not JSON, or a required field is missing or has the wrong shape. */
    record Malformed(String reason) implements ParsedLine {
    }
}
