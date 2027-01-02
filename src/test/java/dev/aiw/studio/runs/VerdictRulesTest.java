package dev.aiw.studio.runs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import dev.aiw.studio.runs.CheckResult.State;
import dev.aiw.studio.runs.CheckResult.Verdict;
import dev.aiw.studio.runs.EvalRun.Outcome;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** The rules without files. Runs are letters, as in {@link CheckFolder}. */
class VerdictRulesTest {

    private static final VersionRuns NONE = version();

    @ParameterizedTest(name = "old {0}, new {1}, extra {2}: {3}")
    @CsvSource(emptyValue = "", textBlock = """
            PP,   PPP, '',      NO_DATA
            PPP,  PP,  '',      NO_DATA
            PPX,  PPP, '',      NO_DATA
            PPP,  PFX, PPPPP,   NO_DATA
            PPF,  PPP, '',      OUTSIDE
            FFF,  FFF, '',      OUTSIDE
            PPP,  PPP, '',      INTACT
            PPP,  PPP, FFFFF,   INTACT
            PPP,  PPF, '',      NEEDS_MORE_RUNS
            PPP,  FFF, PPPF,    NEEDS_MORE_RUNS
            PPP,  FFF, PPPXF,   NEEDS_MORE_RUNS
            PPP,  FFF, PPPP,    NOISE
            PPP,  PPF, FPPPP,   NOISE
            PPP,  PPF, FF,      BROKEN
            PPP,  PPF, PPPFF,   BROKEN
            PPP,  PPF, PPPFFP,  BROKEN""")
    @Tag("RUNS-INV-3")
    void stateOfACase(String old, String next, String extra, State state) {
        CheckResult result = VerdictRules.of("x", version("a " + old), version("a " + next), version("a " + extra));

        assertThat(result.cases()).singleElement().extracting(CheckResult.CaseResult::state).isEqualTo(state);
    }

    @ParameterizedTest(name = "old {0}, new {1}: {2}")
    @CsvSource({"PPF, FFF, true", "PPF, FFP, false", "PFF, FFF, false", "PPP, FFF, false"})
    @Tag("RUNS-INV-6")
    void muchWorseMeansFromMostToNone(String old, String next, boolean muchWorse) {
        CheckResult result = VerdictRules.of("x", version("a " + old), version("a " + next), NONE);

        assertThat(result.cases()).singleElement().extracting(CheckResult.CaseResult::muchWorse).isEqualTo(muchWorse);
    }

    @ParameterizedTest(name = "old {0}, new {1}, extra {2}: {3}")
    @CsvSource(textBlock = """
            PPP, PPF, PPPPp, ROLL_BACK
            PPP, PPU, PPPPP, NOT_ENOUGH_DATA
            PPU, PPp, PPPPP, NOT_ENOUGH_DATA
            PpU, PPp, PPPPP, NOT_ENOUGH_DATA
            PPP, UUp, PPPPP, ROLL_BACK""")
    @Tag("RUNS-INV-5")
    void banIsJudgedOverAllRunsOfAVersion(String old, String next, String extra, Verdict verdict) {
        CheckResult result = VerdictRules.of("x", version("a " + old), version("a " + next), version("a " + extra));

        assertThat(result.verdict()).isEqualTo(verdict);
    }

    @Test
    @Tag("RUNS-INV-7")
    void caseOfOneVersionOnlyIsNotEnoughData() {
        CheckResult result = VerdictRules.of("x", version("a PPP", "b PPP"), version("a PPP", "c PPP"), NONE);

        assertThat(result.verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
        assertThat(result.reasons()).containsExactly("Case b is only in the result of the old version.",
                "Case c is only in the result of the new version.");
    }

    @Test
    @Tag("RUNS-INV-7")
    void partialResultIsNotEnoughData() {
        VersionRuns whole = version("a PPP");
        VersionRuns partial = new VersionRuns(true, whole.cases());

        assertThat(VerdictRules.of("x", partial, whole, NONE).verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
        assertThat(VerdictRules.of("x", whole, partial, NONE).verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
        assertThat(VerdictRules.of("x", whole, whole, partial).verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
    }

    @Test
    @Tag("RUNS-INV-7")
    void checkWhereNoCaseCountsIsNotEnoughData() {
        CheckResult result = VerdictRules.of("x", version("a PPF"), version("a PPP"), NONE);

        assertThat(result.verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
        assertThat(result.reasons()).containsExactly("No case counts: the old version passes none of them every time.");
    }

    @ParameterizedTest(name = "old {0}, new {1}")
    @CsvSource({"a PPF, a FFF", "a PPF|b PPF, a FFF|b PPP"})
    @Tag("RUNS-INV-6")
    void fallToZeroIsShownEvenWhenNoCaseCounts(String old, String next) {
        CheckResult result = VerdictRules.of("x", version(old.split("\\|")), version(next.split("\\|")), NONE);

        assertThat(result.verdict()).isEqualTo(Verdict.LOOK_YOURSELF);
        assertThat(result.reasons()).containsExactly(
                "Case a does not count, but the old version passed it 2 times of 3 and the new one never.");
    }

    @Test
    @Tag("RUNS-INV-6")
    void halfOfTheRunsIsNotMostOfThem() {
        CheckResult result = VerdictRules.of("x", version("a PPFF"), version("a FFF"), NONE);

        assertThat(result.cases()).singleElement().extracting(CheckResult.CaseResult::muchWorse).isEqualTo(false);
    }

    @Test
    @Tag("RUNS-INV-5")
    void brokenBanCountsInACaseOutsideTheVerdictToo() {
        CheckResult result = VerdictRules.of("x", version("a PPP", "b PPF"), version("a PPP", "b PPp"), NONE);

        assertThat(result.verdict()).isEqualTo(Verdict.ROLL_BACK);
        assertThat(result.reasons()).containsExactly("The new version broke the ban in b, the old one did not.");
    }

    @Test
    @Tag("RUNS-INV-5")
    void knownBrokenBanIsNamedEvenWhenTheOldVersionHasNoRecord() {
        CheckResult result = VerdictRules.of("x", version("a PPU"), version("a PPp"), NONE);

        assertThat(result.verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
        assertThat(result.reasons()).containsExactly("Some runs have no record of the ban.",
                "The new version broke the ban in a, and nobody knows whether the old one did.");
    }

    @Test
    @Tag("RUNS-INV-7")
    void extraRunsNeedABanRecordToo() {
        CheckResult result = VerdictRules.of("x", version("a PPP"), version("a PPF"), version("a PPPPU"));

        assertThat(result.verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
        assertThat(result.reasons()).containsExactly("Some runs have no record of the ban.");
    }

    @Test
    @Tag("RUNS-INV-7")
    void caseOfTheExtraRunsOnlyIsNotEnoughData() {
        CheckResult result = VerdictRules.of("x", version("a PPP"), version("a PPP"), version("b PPPPP"));

        assertThat(result.verdict()).isEqualTo(Verdict.NOT_ENOUGH_DATA);
        assertThat(result.reasons()).singleElement().asString().startsWith("Case b ");
    }

    @ParameterizedTest(name = "extra {0}: {1}")
    @CsvSource({"FFPPPPPP, 3 of 5", "PXPPFFP, 3 of 5"})
    @Tag("RUNS-INV-3")
    void firstFiveGradedExtraRunsDecideAndAreTheOnesInTheReason(String extra, String counted) {
        CheckResult result = VerdictRules.of("x", version("a PPP"), version("a PPF"), version("a " + extra));

        assertThat(result.verdict()).isEqualTo(Verdict.ROLL_BACK);
        assertThat(result.reasons()).containsExactly("Case a is broken: the new version passed 2 of 3 runs, then "
                + counted + " extra ones.");
    }

    @ParameterizedTest(name = "extra {0}: {1}")
    @CsvSource({"FFFFF, LOOK_YOURSELF", "FF, LOOK_YOURSELF", "PPPFXF, LOOK_YOURSELF", "PPPPF, ACCEPT",
            "PPPPPFF, ACCEPT"})
    @Tag("RUNS-INV-8")
    void failedExtraRunsOfAnIntactCaseAreAReasonToLook(String extra, Verdict verdict) {
        CheckResult result = VerdictRules.of("x", version("a PPP"), version("a PPP"), version("a " + extra));

        assertThat(result.verdict()).isEqualTo(verdict);
        assertThat(result.cases()).singleElement().extracting(CheckResult.CaseResult::state).isEqualTo(State.INTACT);
    }

    @Test
    @Tag("RUNS-INV-8")
    void reasonToLookCountsTheExtraRuns() {
        CheckResult result = VerdictRules.of("x", version("a PPP"), version("a PPP"), version("a FFFFF"));

        assertThat(result.reasons()).containsExactly(
                "Case a passed 3 of 3 runs of the new version, but then only 0 of 5 extra ones.");
    }

    @Test
    @Tag("RUNS-API-7")
    void sensitivityIsWhatTheRuleGives() {
        // every outcome of 3 + 5 runs of a case that now passes in 80 runs of 100, weighted by its chance
        double noticed = 0;
        for (int bits = 0; bits < 256; bits++) {
            StringBuilder runs = new StringBuilder();
            double chance = 1;
            for (int i = 0; i < 8; i++) {
                boolean passed = (bits >> i & 1) == 1;
                runs.append(passed ? 'P' : 'F');
                chance *= passed ? 0.8 : 0.2;
            }
            CheckResult result = VerdictRules.of("x", version("a PPP"), version("a " + runs.substring(0, 3)),
                    version("a " + runs.substring(3)));
            if (result.verdict() == Verdict.ROLL_BACK) {
                noticed += chance;
            }
        }

        CheckResult.Sensitivity said = VerdictRules.of("x", NONE, NONE, NONE).sensitivity();
        assertThat(said.passRatePercent()).isEqualTo(80);
        assertThat(100 * noticed).isCloseTo(said.noticedPer100(), within(0.5));
    }

    static VersionRuns version(String... cases) {
        Map<String, List<EvalRun>> runs = new LinkedHashMap<>();
        for (String line : cases) {
            String letters = line.substring(line.indexOf(' ') + 1);
            List<EvalRun> list = new ArrayList<>();
            for (int i = 0; i < letters.length(); i++) {
                list.add(run(i + 1, letters.charAt(i)));
            }
            runs.put(line.substring(0, line.indexOf(' ')), list);
        }
        return new VersionRuns(false, runs);
    }

    private static EvalRun run(int number, char letter) {
        Outcome outcome = switch (Character.toUpperCase(letter)) {
            case 'F' -> Outcome.FAILED;
            case 'X' -> Outcome.NOT_GRADED;
            default -> Outcome.PASSED;
        };
        List<String> changed = letter == 'U' ? null : Character.isLowerCase(letter) ? List.of("cwd/NOTES.md") : List.of();
        return new EvalRun(number, outcome, List.of(), null, null, null, changed);
    }
}
