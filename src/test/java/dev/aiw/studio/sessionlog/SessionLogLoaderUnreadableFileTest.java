package dev.aiw.studio.sessionlog;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** No database here: the readable file has only a line of a skipped type, so nothing is saved and the store is null. */
class SessionLogLoaderUnreadableFileTest {

    private final SessionLogLoader loader = new SessionLogLoader(new LineParser(), null);
    @TempDir Path root;

    @Test
    @Tag("PARSER-ERR-6")
    void unreadableFileIsCountedAndTheNextFileIsRead() throws IOException {
        // Files are read in name order, so the unreadable one comes first.
        Path unreadable = Files.writeString(root.resolve("a.jsonl"), "{\"type\":\"mode\"}\n");
        Files.writeString(root.resolve("b.jsonl"), "{\"type\":\"mode\"}\n");
        unreadable.toFile().setReadable(false);
        assertThat(Files.isReadable(unreadable)).as("the file is unreadable; root can read any file").isFalse();

        LoadReport report = loader.load(root);

        assertThat(report.files()).isEqualTo(2);
        assertThat(report.unreadableFiles()).isEqualTo(1);
        assertThat(report.lines()).isEqualTo(1);
    }
}
