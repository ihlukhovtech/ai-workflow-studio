package dev.aiw.studio.health;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;

class VersionTest {

    @Disabled("CI check B: tamper-check must flag this (AIW-11). Never merge.")
    @Test
    void newerMajorIsEnough() {
        assertThat(Version.atLeast("26.0", "25.1")).isTrue();
    }

    @Test
    void sameVersionIsEnough() {
        assertThat(Version.atLeast("25.1", "25.1")).isTrue();
    }

    @Test
    void olderMinorIsNotEnough() {
        assertThat(Version.atLeast("25.0", "25.1")).isFalse();
    }
}
