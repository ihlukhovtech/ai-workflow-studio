package dev.aiw.studio.runs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.IntStream;

import dev.aiw.studio.runs.CheckResult.Verdict;
import net.jqwik.api.Arbitraries;
import net.jqwik.api.Arbitrary;
import net.jqwik.api.ForAll;
import net.jqwik.api.Property;
import net.jqwik.api.Provide;
import net.jqwik.api.Tuple;
import net.jqwik.api.constraints.IntRange;
import net.jqwik.api.lifecycle.AfterContainer;
import net.jqwik.api.lifecycle.BeforeContainer;
import org.springframework.util.FileSystemUtils;
import tools.jackson.databind.json.JsonMapper;

/** Many shapes of result files: the answer is a verdict or an error that names the file, and never a wrong "accept". */
class CheckFilesPropertyTest {

    static Path home;

    @BeforeContainer
    static void createHome() throws IOException {
        home = Files.createTempDirectory("check-files");
    }

    @AfterContainer
    static void deleteHome() throws IOException {
        FileSystemUtils.deleteRecursively(home);
    }

    /** "Accept" only when each case has enough graded runs, each run a ban record, and no failure is left open. */
    @Property(tries = 500)
    void acceptNeedsAllTheData(@ForAll("versions") List<String> old, @ForAll("versions") List<String> next,
            @ForAll("versions") List<String> extra) throws IOException {
        folder().write("old", cases(old)).write("new", cases(next)).write("new-extra", cases(extra));

        CheckResult result = read();

        if (result.verdict() == Verdict.ACCEPT) {
            assertThat(old).hasSameSizeAs(next).isNotEmpty();
            assertThat(extra.size()).isLessThanOrEqualTo(old.size());
            assertThat(old).allMatch(runs -> graded(runs) >= 3);
            assertThat(next).allMatch(runs -> graded(runs) >= 3);
            assertThat(String.join("", old) + String.join("", next) + String.join("", extra)).doesNotContain("U");
            assertThat(IntStream.range(0, old.size()).filter(i -> !old.get(i).toUpperCase().contains("F"))
                    .filter(i -> next.get(i).toUpperCase().contains("F"))
                    .allMatch(i -> i < extra.size() && passed(extra.get(i)) >= 4)).isTrue();
        }
        assertThat(result.reasons()).isNotEmpty();
    }

    @Property(tries = 300)
    void cutFileIsAnErrorThatNamesIt(@ForAll("fileNames") String file, @ForAll @IntRange(min = 0, max = 99) int percent)
            throws IOException {
        CheckFolder folder = folder().write("old", "a PPP").write("new", "a PPF").write("new-extra", "a PPPPP");
        String whole = Files.readString(home.resolve("runs/x").resolve(file)).strip();
        folder.raw(file, whole.substring(0, whole.length() * percent / 100));

        assertThat(catchThrowable(this::read)).isInstanceOf(CheckFiles.BrokenCheckFile.class)
                .hasMessageContaining(file);
    }

    /** Any JSON value in any known place: a verdict other than "accept", or an error that names the file. */
    @Property(tries = 500)
    void wrongValueIsNeverAccepted(@ForAll("knownFields") String field, @ForAll("wrongValues") String value)
            throws IOException {
        CheckFolder folder = folder().write("old", "a PPP").write("new", "a PPP");
        String whole = Files.readString(home.resolve("runs/x/new/aggregate-result.json"));
        String broken = whole.replaceFirst("\"" + field + "\": (\\[|\\{|\"[^\"]*\"|[a-z0-9.]+)",
                "\"" + field + "\": " + value + ", \"rest\": $1");
        assertThat(broken).isNotEqualTo(whole);
        folder.raw("new/aggregate-result.json", broken);

        Throwable error = catchThrowable(() -> assertThat(read().verdict()).isNotEqualTo(Verdict.ACCEPT));

        if (error != null) {
            // a case with another name makes bans.json the file that does not fit
            assertThat(error).isInstanceOf(CheckFiles.BrokenCheckFile.class).hasMessageContaining("runs/x/new/");
        }
    }

    @Property(tries = 200)
    void unknownFieldsChangeNothing(@ForAll("unknownNames") String name, @ForAll("wrongValues") String value)
            throws IOException {
        CheckFolder folder = folder().write("old", "a PPP").write("new", "a PPF").write("new-extra", "a PPPPP");
        CheckResult before = read();
        String whole = Files.readString(home.resolve("runs/x/new/aggregate-result.json"));
        folder.raw("new/aggregate-result.json", whole.replace("{", "{\"" + name + "\": " + value + ", ")
                .replace(", }", "}"));

        assertThat(read()).isEqualTo(before);
    }

    @Provide
    Arbitrary<List<String>> versions() {
        // mostly good runs, so that "accept" is not rare
        Arbitrary<Character> letter = Arbitraries.frequencyOf(Tuple.of(20, Arbitraries.just('P')),
                Tuple.of(1, Arbitraries.of('F', 'X', 'U', 'p', 'f', 'x')));
        return letter.list().ofMinSize(0).ofMaxSize(6)
                .map(letters -> letters.stream().map(String::valueOf).reduce("", String::concat))
                .list().ofMaxSize(4);
    }

    @Provide
    Arbitrary<String> fileNames() {
        return Arbitraries.of("old", "new", "new-extra")
                .flatMap(version -> Arbitraries.of("aggregate-result.json", "bans.json").map(file -> version + "/" + file));
    }

    @Provide
    Arbitrary<String> knownFields() {
        // the last one is "passed" of a grader: the verdict of the tool on the whole run is not read
        return Arbitraries.of("schemaVersion", "partial", "cases", "name", "arms", "with", "graders",
                "asks-first\", \"passed");
    }

    @Provide
    Arbitrary<String> wrongValues() {
        return Arbitraries.of("null", "5", "-1", "1.5", "1e999", "\"text\"", "\"\"", "[]", "[null]", "{}", "[[]]");
    }

    @Provide
    Arbitrary<String> unknownNames() {
        return Arbitraries.strings().alpha().ofMinLength(1).ofMaxLength(8).map(name -> "x-" + name);
    }

    private static String[] cases(List<String> runs) {
        return IntStream.range(0, runs.size()).mapToObj(i -> "case" + i + " " + runs.get(i)).toArray(String[]::new);
    }

    private static long graded(String runs) {
        return runs.toUpperCase().chars().filter(letter -> letter != 'X').count();
    }

    private static long passed(String runs) {
        return runs.toUpperCase().chars().filter(letter -> letter == 'P' || letter == 'U').count();
    }

    private static CheckFolder folder() throws IOException {
        FileSystemUtils.deleteRecursively(home.resolve("runs"));
        return new CheckFolder(home, "x");
    }

    private CheckResult read() {
        return new CheckFiles(home, JsonMapper.builder().build()).read("x").orElseThrow();
    }
}
