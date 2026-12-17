package dev.aiw.studio.sessions;

import java.util.List;

/** One page of sessions. {@code total} counts all sessions, not only this page. */
public record SessionPage(List<SessionSummary> items, int page, int size, long total) {
}
