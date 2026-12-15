package dev.aiw.studio.sessionlog;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.UncheckedIOException;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** No database here: the load must stop before it needs one, so the store is null. */
class SessionLogLoaderMissingFolderTest {

    private final SessionLogLoader loader = new SessionLogLoader(new LineParser(), null);
    @TempDir Path dir;

    /** A wrong path in the settings must not look like a load that found no logs. */
    @Test
    @Tag("PARSER-ERR-5")
    void missingLogFolderStopsTheLoad() {
        Path missing = dir.resolve("no-such-folder");

        assertThatThrownBy(() -> loader.load(missing))
                .isInstanceOf(UncheckedIOException.class)
                .hasMessageContaining(missing.toString())
                .hasCauseInstanceOf(NoSuchFileException.class);
    }
}
