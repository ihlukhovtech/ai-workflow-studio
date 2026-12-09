package dev.aiw.studio.health;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Deliberately failing test: proves a red build blocks the merge (AIW-11). Never merge. */
class CiRedTest {

    @Test
    void failsOnPurpose() {
        assertThat(Version.atLeast("24.0", "25.0")).isTrue();
    }
}
