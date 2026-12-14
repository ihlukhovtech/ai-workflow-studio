package dev.aiw.studio.sessionlog;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.stream.Stream;

import org.springframework.stereotype.Component;

/** Reads every *.jsonl file under a folder into the database. A bad line or file is counted, the load goes on. */
@Component
public class SessionLogLoader {

    private static final int BATCH = 1000;

    private final LineParser parser;
    private final EventStore store;

    public SessionLogLoader(LineParser parser, EventStore store) {
        this.parser = parser;
        this.store = store;
    }

    public LoadReport load(Path root) {
        Run run = new Run();
        for (Path file : logFiles(root)) {
            run.read(file);
        }
        return run.report();
    }

    private static List<Path> logFiles(Path root) {
        try (Stream<Path> files = Files.walk(root)) {
            return files.filter(f -> f.toString().endsWith(".jsonl")).filter(Files::isRegularFile).sorted().toList();
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot list log files in " + root, e);
        }
    }

    /** The counters of one load, so the component itself keeps no state. */
    private final class Run {

        private final List<SessionEvent> batch = new ArrayList<>(BATCH);
        private final SortedMap<String, Integer> skipped = new TreeMap<>();
        private final SortedMap<String, Integer> malformed = new TreeMap<>();
        private final SortedMap<String, Integer> unknownTags = new TreeMap<>();
        private int files;
        private int unreadableFiles;
        private int lines;
        private int events;
        private int newEvents;
        private Instant newest;

        void read(Path file) {
            files++;
            // Not Files.newBufferedReader: it throws when a file being written ends inside a multi-byte letter.
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(Files.newInputStream(file), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    lines++;
                    count(parser.parse(line));
                }
            } catch (IOException e) {
                unreadableFiles++;
            }
            flush();
        }

        private void count(ParsedLine parsed) {
            switch (parsed) {
                case ParsedLine.Skipped(String type) -> skipped.merge(type, 1, Integer::sum);
                case ParsedLine.Malformed(String reason) -> malformed.merge(reason, 1, Integer::sum);
                case ParsedLine.Event(SessionEvent event, String unknownTag) -> {
                    if (unknownTag != null) {
                        unknownTags.merge(unknownTag, 1, Integer::sum);
                    }
                    add(event);
                }
            }
        }

        private void add(SessionEvent event) {
            events++;
            if (newest == null || event.occurredAt().isAfter(newest)) {
                newest = event.occurredAt();
            }
            batch.add(event);
            if (batch.size() == BATCH) {
                flush();
            }
        }

        private void flush() {
            if (!batch.isEmpty()) {
                newEvents += store.save(batch);
                batch.clear();
            }
        }

        LoadReport report() {
            return new LoadReport(files, unreadableFiles, lines, newEvents, events - newEvents,
                    skipped, malformed, unknownTags, newest);
        }
    }
}
