package dev.aiw.studio.runs;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("RUNS-API-2")
class LineDiffTest {

    @Test
    void sameTextHasNoDiff() {
        assertThat(LineDiff.of("a\nb\n", "a\nb\n")).isEmpty();
    }

    @Test
    void changedLineIsRemovedThenAddedBetweenTheSameLines() {
        assertThat(LineDiff.of("a\nb\nc\n", "a\nx\nc\n")).containsExactly(" a", "-b", "+x", " c");
    }

    @Test
    void linesMovedApartKeepTheirCommonLines() {
        assertThat(LineDiff.of("a\nb\nc\nd\n", "b\nx\nd\ne\n"))
                .containsExactly("-a", " b", "-c", "+x", " d", "+e");
    }

    @Test
    void emptyTextGivesOnlyAddedOrOnlyRemovedLines() {
        assertThat(LineDiff.of("", "a\n")).containsExactly("+a");
        assertThat(LineDiff.of("a\n", "")).containsExactly("-a");
    }

    @Test
    void windowsLineEndingIsADifferenceAndAMissingLastNewlineIsNotShown() {
        assertThat(LineDiff.of("a\r\n", "a\n")).containsExactly("-a\r", "+a");
        assertThat(LineDiff.of("a", "a\n")).containsExactly(" a");
    }

    /** Above the size limit the diff is coarse, but it still holds every line and takes no gigabytes. */
    @Test
    void hugeTextsAreShownAsRemovedAndAdded() {
        String current = lines("old", 5_000);
        String next = lines("new", 5_000);

        List<String> diff = LineDiff.of("same\n" + current, "same\n" + next);

        assertThat(diff).hasSize(10_001).startsWith(" same", "-old 0").endsWith("+new 4999");
    }

    private static String lines(String word, int count) {
        return IntStream.range(0, count).mapToObj(n -> word + " " + n + "\n").collect(Collectors.joining());
    }
}
