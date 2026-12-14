package dev.aiw.studio.sessionlog;

import java.time.Instant;
import java.util.SortedMap;

/**
 * What one load did. Every line is in exactly one of: {@code newEvents}, {@code repeated}, {@code skipped},
 * {@code malformed}.
 *
 * @param skipped     lines of types we do not load, by type; a new type here may mean a new log format
 * @param malformed   broken lines, by reason
 * @param unknownTags user messages that start with a tag the parser does not know, by tag; a new tag here may mean
 *                    that skill calls are no longer counted
 * @param newest      time of the latest event in the files, null when there are none
 */
public record LoadReport(
        int files,
        int unreadableFiles,
        int lines,
        int newEvents,
        int repeated,
        SortedMap<String, Integer> skipped,
        SortedMap<String, Integer> malformed,
        SortedMap<String, Integer> unknownTags,
        Instant newest) {
}
