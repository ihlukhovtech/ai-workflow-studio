package dev.aiw.studio.sessionlog;

import static dev.aiw.studio.sessionlog.LogLines.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/** Which files a refresh reads. The store only remembers what it got: the database has its own tests. */
class LogAutoLoadTest {

    @TempDir Path root;
    private final List<SessionEvent> saved = new ArrayList<>();
    private boolean databaseIsDown;
    private final EventStore store = new EventStore(null) {
        @Override
        public int save(List<SessionEvent> events) {
            if (databaseIsDown) {
                throw new IllegalStateException("database is down");
            }
            saved.addAll(events);
            return events.size();
        }
    };

    @Test
    @Tag("PARSER-INV-7")
    void readsAgainOnlyTheFilesThatChanged() throws IOException {
        Files.writeString(root.resolve("a.jsonl"), line(1, "user", "\"hi\"") + "\n");
        Path open = Files.writeString(root.resolve("b.jsonl"), line(2, "user", "\"hi\"") + "\n");
        LogAutoLoad autoLoad = autoLoad(root);

        assertThat(autoLoad.refresh()).isEqualTo(2);
        assertThat(autoLoad.refresh()).isZero();

        Files.writeString(open, line(3, "user", "\"hi\"") + "\n", StandardOpenOption.APPEND);
        Files.writeString(root.resolve("c.jsonl"), line(4, "user", "\"hi\"") + "\n");
        saved.clear();

        assertThat(autoLoad.refresh()).isEqualTo(2);
        assertThat(saved).extracting(e -> e.uuid().toString()).containsExactly(uuid(2), uuid(3), uuid(4));
    }

    @Test
    @Tag("PARSER-ERR-8")
    void aFileThatWasNotSavedIsReadAgain() throws IOException {
        Files.writeString(root.resolve("a.jsonl"), line(1, "user", "\"hi\"") + "\n");
        LogAutoLoad autoLoad = autoLoad(root);
        databaseIsDown = true;
        assertThatThrownBy(autoLoad::refresh).hasMessage("database is down");

        databaseIsDown = false;

        assertThat(autoLoad.refresh()).isEqualTo(1);
        assertThat(saved).hasSize(1);
    }

    @Test
    @Tag("PARSER-API-5")
    void runsByItselfOnlyWhenSwitchedOn() throws IOException {
        Files.writeString(root.resolve("a.jsonl"), line(1, "user", "\"hi\"") + "\n");
        ApplicationContextRunner app = new ApplicationContextRunner()
                .withBean(SessionLogLoader.class, () -> new SessionLogLoader(new LineParser(), store))
                .withUserConfiguration(LogAutoLoad.class)
                .withPropertyValues("studio.session-logs=" + root);

        app.run(context -> assertThat(context).doesNotHaveBean(LogAutoLoad.class));
        app.withPropertyValues("studio.auto-load=true").run(context -> {
            for (int i = 0; i < 100 && saved.isEmpty(); i++) {
                Thread.sleep(50);
            }
            assertThat(saved).hasSize(1);
        });
    }

    private LogAutoLoad autoLoad(Path folder) {
        return new LogAutoLoad(new SessionLogLoader(new LineParser(), store), folder);
    }
}
