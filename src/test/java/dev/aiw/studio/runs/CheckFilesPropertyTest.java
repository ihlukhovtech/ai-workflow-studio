package dev.aiw.studio.runs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.IntStream;

import dev.aiw.studio.runs.CheckResult.Verdict;
import net.jqwik.api.Arbitraries;
import net.jqwik.api.Arbitrary;
import net.jqwik.api.Assume;
import net.jqwik.api.Combinators;
import net.jqwik.api.ForAll;
import net.jqwik.api.Property;
import net.jqwik.api.Provide;
import net.jqwik.api.Tuple;
import net.jqwik.api.constraints.IntRange;
import net.jqwik.api.lifecycle.AfterContainer;
import net.jqwik.api.lifecycle.BeforeContainer;
import net.jqwik.api.statistics.Statistics;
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

    /** The runs of one case in the three folders, as letters. Null: the case is not in that folder. */
    record Runs(String old, String next, String extra) {
    }

    /** "Accept" only with all the data, no failure left open, and no broken ban. The rules are written here again. */
    @Property(tries = 1000)
    void acceptNeedsAllTheData(@ForAll("checks") List<Runs> cases) throws IOException {
        folder().write("old", lines(cases, Runs::old)).write("new", lines(cases, Runs::next))
                .write("new-extra", lines(cases, Runs::extra));

        CheckResult result = read();

        boolean accepted = result.verdict() == Verdict.ACCEPT;
        if (accepted) {
            assertThat(cases).allSatisfy(runs -> {
                assertThat(graded(runs.old())).hasSizeGreaterThanOrEqualTo(3);
                assertThat(graded(runs.next())).hasSizeGreaterThanOrEqualTo(3);
                String ofNew = runs.next() + Objects.requireNonNullElse(runs.extra(), "");
                assertThat(runs.old() + ofNew).doesNotContain("U");
                assertThat(ofNew).doesNotContainPattern("[a-z]");
            });
            List<Runs> outside = cases.stream().filter(runs -> graded(runs.old()).contains("F")).toList();
            assertThat(outside).hasSizeLessThanOrEqualTo(2).hasSizeLessThan(cases.size());
            assertThat(outside).noneMatch(runs -> !graded(runs.next()).contains("P")
                    && 3 * passed(graded(runs.old())) >= 2 * graded(runs.old()).length());
            assertThat(cases).filteredOn(CheckFilesPropertyTest::failedByTheNewVersion).allSatisfy(runs -> {
                String extra = graded(runs.extra());
                assertThat(passed(extra.substring(0, Math.min(5, extra.length())))).isGreaterThanOrEqualTo(4);
            });
            assertThat(cases).filteredOn(runs -> !outside.contains(runs)).allSatisfy(runs -> {
                String five = graded(runs.extra()).substring(0, Math.min(5, graded(runs.extra()).length()));
                assertThat(five.length() - passed(five)).isLessThanOrEqualTo(1);
            });
        }
        assertThat(result.reasons()).isNotEmpty();
        // without these the checks above could be skipped in every try and nobody would see it
        Statistics.label("accepted").collect(accepted)
                .coverage(coverage -> coverage.check(true).percentage(share -> share > 5));
        Statistics.label("accepted after extra runs")
                .collect(accepted && cases.stream().anyMatch(CheckFilesPropertyTest::failedByTheNewVersion))
                .coverage(coverage -> coverage.check(true).percentage(share -> share > 1));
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

    /** A wrong JSON value in a field that the verdict needs: not "accept", or an error that names the file. */
    @Property(tries = 1000)
    void wrongValueIsNeverAccepted(@ForAll("knownFields") Tuple.Tuple2<String, String> place,
            @ForAll("wrongValues") String value) throws IOException {
        String file = place.get1();
        String field = place.get2();
        // an empty list is the right value of a run that kept the ban
        Assume.that(!(field.equals("changed") && value.equals("[]")));
        CheckFolder folder = folder().write("old", "a PPP").write("new", "a PPP");
        String whole = Files.readString(home.resolve("runs/x").resolve(file));
        String broken = whole.replaceFirst("\"" + field + "\": (\\[|\\{|\"[^\"]*\"|[a-z0-9.]+)",
                "\"" + field + "\": " + value + ", \"rest\": $1");
        assertThat(broken).isNotEqualTo(whole);
        folder.raw(file, broken);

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

    /** Mostly good runs, so that "accept" is not rare; each way to be wrong still comes often enough. */
    @Provide
    Arbitrary<List<Runs>> checks() {
        Arbitrary<String> good = letters(60, 3, 4);
        Arbitrary<String> any = letters(3, 0, 6);
        Arbitrary<Runs> intact = Combinators.combine(good, good,
                Arbitraries.frequencyOf(Tuple.of(4, Arbitraries.just("")), Tuple.of(1, letters(4, 1, 6)))).as(Runs::new);
        Arbitrary<Runs> failed = Combinators.combine(good, Arbitraries.of("PPF", "FPP", "FFF"), letters(12, 3, 7))
                .as(Runs::new);
        Arbitrary<Runs> outside = Combinators.combine(Arbitraries.of("PPF", "PFF", "FFF"),
                Arbitraries.of("PPP", "PPF", "FFF")).as((old, next) -> new Runs(old, next, ""));
        Arbitrary<Runs> wild = Combinators.combine(any.injectNull(0.2), any.injectNull(0.2), any.injectNull(0.2))
                .as(Runs::new).filter(runs -> runs.old() != null || runs.next() != null || runs.extra() != null);
        return Arbitraries.frequencyOf(Tuple.of(10, intact), Tuple.of(6, failed), Tuple.of(4, outside),
                Tuple.of(1, wild)).list().ofMaxSize(5);
    }

    /** @param good how many passed runs there are for one of another kind */
    private static Arbitrary<String> letters(int good, int min, int max) {
        return Arbitraries.frequencyOf(Tuple.of(good, Arbitraries.just("P")),
                Tuple.of(1, Arbitraries.of("F", "X", "U", "p", "f", "x")))
                .list().ofMinSize(min).ofMaxSize(max).map(letters -> String.join("", letters));
    }

    @Provide
    Arbitrary<String> fileNames() {
        return Arbitraries.of("old", "new", "new-extra")
                .flatMap(version -> Arbitraries.of("aggregate-result.json", "bans.json").map(file -> version + "/" + file));
    }

    @Provide
    Arbitrary<Tuple.Tuple2<String, String>> knownFields() {
        // "passed" is the one of a grader: the verdict of the tool on the whole run is not read
        return Arbitraries.oneOf(
                Arbitraries.of("schemaVersion", "partial", "cases", "name", "arms", "with", "graders",
                        "asks-first\", \"passed").map(field -> Tuple.of("new/aggregate-result.json", field)),
                Arbitraries.of("schemaVersion", "runs", "case", "run", "changed")
                        .map(field -> Tuple.of("new/bans.json", field)));
    }

    @Provide
    Arbitrary<String> wrongValues() {
        return Arbitraries.of("null", "5", "-1", "1.5", "1e999", "\"text\"", "\"\"", "[]", "[null]", "{}", "[[]]");
    }

    @Provide
    Arbitrary<String> unknownNames() {
        return Arbitraries.strings().alpha().ofMinLength(1).ofMaxLength(8).map(name -> "x-" + name);
    }

    private static String[] lines(List<Runs> cases, Function<Runs, String> folder) {
        return IntStream.range(0, cases.size()).filter(i -> folder.apply(cases.get(i)) != null)
                .mapToObj(i -> "case" + i + " " + folder.apply(cases.get(i))).toArray(String[]::new);
    }

    /** Only P and F, in the same order. */
    private static String graded(String runs) {
        return runs == null ? "" : runs.toUpperCase().replace("X", "").replace('U', 'P');
    }

    private static long passed(String graded) {
        return graded.chars().filter(letter -> letter == 'P').count();
    }

    private static boolean failedByTheNewVersion(Runs runs) {
        return !graded(runs.old()).contains("F") && graded(runs.next()).contains("F");
    }

    private static CheckFolder folder() throws IOException {
        FileSystemUtils.deleteRecursively(home.resolve("runs"));
        return new CheckFolder(home, "x");
    }

    private CheckResult read() {
        return new CheckFiles(home, JsonMapper.builder().build()).read("x").orElseThrow();
    }
}
