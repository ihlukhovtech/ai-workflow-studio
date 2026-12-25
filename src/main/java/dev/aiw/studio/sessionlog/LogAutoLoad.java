package dev.aiw.studio.sessionlog;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Keeps the database up to date while the studio runs: all logs at the start, then only the files that changed.
 * An error is logged by the scheduler, and the next refresh tries again.
 */
@Component
@EnableScheduling
@ConditionalOnBooleanProperty("studio.auto-load")
class LogAutoLoad {

    private static final Logger log = LoggerFactory.getLogger(LogAutoLoad.class);

    private final SessionLogLoader loader;
    private final Path root;
    /** How each file looked when it was last loaded. Used only by the scheduler, one refresh at a time. */
    private final Map<Path, Stamp> loaded = new HashMap<>();

    private record Stamp(long size, FileTime changedAt) {
    }

    LogAutoLoad(SessionLogLoader loader, @Value("${studio.session-logs}") Path root) {
        this.loader = loader;
        this.root = root;
    }

    /** Returns how many files were read. */
    @Scheduled(fixedDelayString = "${studio.auto-load-every:1m}")
    int refresh() {
        int read = 0;
        int newEvents = 0;
        for (Path file : SessionLogLoader.logFiles(root)) {
            // Taken before reading: lines written during the read change it, so the next refresh sees them.
            Stamp now = stamp(file);
            if (now == null || now.equals(loaded.get(file))) {
                continue;
            }
            LoadReport report = loader.load(List.of(file));
            if (report.unreadableFiles() == 0) {
                loaded.put(file, now);
            }
            read++;
            newEvents += report.newEvents();
        }
        if (newEvents > 0) {
            log.info("Session logs: {} files read, {} new events", read, newEvents);
        }
        return read;
    }

    /** Null when the file is gone: Claude Code deletes old logs. */
    private static Stamp stamp(Path file) {
        try {
            return new Stamp(Files.size(file), Files.getLastModifiedTime(file));
        } catch (IOException e) {
            return null;
        }
    }
}
