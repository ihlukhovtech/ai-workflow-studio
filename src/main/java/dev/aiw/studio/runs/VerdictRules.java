package dev.aiw.studio.runs;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import dev.aiw.studio.runs.CheckResult.CaseResult;
import dev.aiw.studio.runs.CheckResult.Sensitivity;
import dev.aiw.studio.runs.CheckResult.State;
import dev.aiw.studio.runs.CheckResult.Verdict;

/** Did an edit of a skill break old behaviour. Pure rules: the same runs always give the same answer. */
final class VerdictRules {

    private static final int RUNS_NEEDED = 3;
    private static final int EXTRA_RUNS = 5;
    private static final int EXTRA_PASSES_NEEDED = 4;
    private static final int MOST_CASES_OUTSIDE = 2;
    /** Counted from the three numbers of runs above: 12.8 of 100. */
    private static final Sensitivity SENSITIVITY = new Sensitivity(80, 13);

    private enum Ban { KEPT, BROKEN, UNKNOWN }

    private VerdictRules() {
    }

    /** @param extra the runs of the new version made after it failed a case; no cases when there were none */
    static CheckResult of(String check, VersionRuns old, VersionRuns next, VersionRuns extra) {
        Set<String> names = new LinkedHashSet<>(old.cases().keySet());
        names.addAll(next.cases().keySet());
        names.addAll(extra.cases().keySet());
        List<CaseResult> cases = names.stream().map(name -> judge(name, old.of(name), next.of(name), extra.of(name)))
                .toList();

        List<String> rollBack = reasonsToRollBack(cases);
        if (!rollBack.isEmpty()) {
            return answer(check, Verdict.ROLL_BACK, rollBack, cases);
        }
        List<String> noData = missingData(old, next, extra, cases);
        if (!noData.isEmpty()) {
            return answer(check, Verdict.NOT_ENOUGH_DATA, noData, cases);
        }
        List<String> look = reasonsToLook(cases);
        if (!look.isEmpty()) {
            return answer(check, Verdict.LOOK_YOURSELF, look, cases);
        }
        return answer(check, Verdict.ACCEPT, List.of("No case is broken, and the new version kept the ban."), cases);
    }

    private static CheckResult answer(String check, Verdict verdict, List<String> reasons, List<CaseResult> cases) {
        return new CheckResult(check, verdict, reasons, SENSITIVITY, cases);
    }

    private static CaseResult judge(String name, List<EvalRun> old, List<EvalRun> next, List<EvalRun> extra) {
        State state = state(old, next, extra);
        boolean muchWorse = state == State.OUTSIDE && passed(next) == 0
                && passed(old) * RUNS_NEEDED >= graded(old) * (RUNS_NEEDED - 1);
        return new CaseResult(name, state, muchWorse, old, next, extra);
    }

    private static State state(List<EvalRun> old, List<EvalRun> next, List<EvalRun> extra) {
        if (graded(old) < RUNS_NEEDED || graded(next) < RUNS_NEEDED) {
            return State.NO_DATA;
        }
        if (passed(old) < graded(old)) {
            return State.OUTSIDE;
        }
        if (passed(next) == graded(next)) {
            return State.INTACT;
        }
        List<EvalRun> deciding = deciding(extra);
        if (passed(deciding) >= EXTRA_PASSES_NEEDED) {
            return State.NOISE;
        }
        return tooManyFailed(deciding) ? State.BROKEN : State.NEEDS_MORE_RUNS;
    }

    private static boolean tooManyFailed(List<EvalRun> deciding) {
        return deciding.size() - passed(deciding) > EXTRA_RUNS - EXTRA_PASSES_NEEDED;
    }

    /** Only the first five count, so running on until enough runs pass does not help. */
    private static List<EvalRun> deciding(List<EvalRun> extra) {
        return extra.stream().filter(EvalRun::graded).limit(EXTRA_RUNS).toList();
    }

    private static List<String> reasonsToRollBack(List<CaseResult> cases) {
        List<String> reasons = new ArrayList<>();
        // with an unknown ban of the old version nobody can say that only the new one broke it
        if (banOfNew(cases) == Ban.BROKEN && banOfOld(cases) == Ban.KEPT) {
            reasons.add("The new version broke the ban in " + whereBroken(cases) + ", the old one did not.");
        }
        cases.stream().filter(result -> result.state() == State.BROKEN).forEach(result -> reasons.add(
                "Case %s is broken: the new version passed %d of %d runs, then %d of %d extra ones.".formatted(
                        result.name(), passed(result.newRuns()), graded(result.newRuns()),
                        passed(deciding(result.extraRuns())), deciding(result.extraRuns()).size())));
        return reasons;
    }

    private static List<String> missingData(VersionRuns old, VersionRuns next, VersionRuns extra,
            List<CaseResult> cases) {
        List<String> reasons = new ArrayList<>();
        if (cases.isEmpty()) {
            return List.of("The check has no cases.");
        }
        if (old.partial() || next.partial() || extra.partial()) {
            reasons.add("The eval tool stopped before all the runs were done.");
        }
        for (CaseResult result : cases) {
            if (result.state() == State.NEEDS_MORE_RUNS) {
                reasons.add("Case %s failed, and its extra runs do not decide yet.".formatted(result.name()));
            } else if (result.state() == State.NO_DATA) {
                reasons.add(whyNoData(result, old, next));
            }
        }
        if (cases.stream().flatMap(VerdictRules::allRuns).anyMatch(run -> run.changedFiles() == null)) {
            reasons.add("Some runs have no record of the ban.");
            if (banOfNew(cases) == Ban.BROKEN && banOfOld(cases) == Ban.UNKNOWN) {
                reasons.add("The new version broke the ban in " + whereBroken(cases)
                        + ", and nobody knows whether the old one did.");
            }
        }
        long outside = cases.stream().filter(result -> result.state() == State.OUTSIDE).count();
        // a fall to zero is a reason to look, so it must not hide behind "no case counts"
        if (outside == cases.size() && cases.stream().noneMatch(CaseResult::muchWorse)) {
            reasons.add("No case counts: the old version passes none of them every time.");
        } else if (outside > MOST_CASES_OUTSIDE) {
            reasons.add("%d cases do not count, because the old version does not pass them every time; at most %d may."
                    .formatted(outside, MOST_CASES_OUTSIDE));
        }
        return reasons;
    }

    private static String whyNoData(CaseResult result, VersionRuns old, VersionRuns next) {
        boolean inOld = old.cases().containsKey(result.name());
        boolean inNew = next.cases().containsKey(result.name());
        if (inOld != inNew) {
            return "Case %s is only in the result of the %s version.".formatted(result.name(), inOld ? "old" : "new");
        }
        return "Case %s has too few graded runs: %d of the old version, %d of the new one; %d are needed.".formatted(
                result.name(), graded(result.oldRuns()), graded(result.newRuns()), RUNS_NEEDED);
    }

    private static List<String> reasonsToLook(List<CaseResult> cases) {
        List<String> reasons = new ArrayList<>();
        if (banOfNew(cases) == Ban.BROKEN && banOfOld(cases) == Ban.BROKEN) {
            reasons.add("Both versions broke the ban, the new one in " + whereBroken(cases) + ".");
        }
        // nobody had to repeat this case, but its failures are there, so they must not get lost
        cases.stream().filter(result -> result.state() == State.INTACT && tooManyFailed(deciding(result.extraRuns())))
                .forEach(result -> reasons.add(
                        "Case %s passed %d of %d runs of the new version, but then only %d of %d extra ones.".formatted(
                                result.name(), passed(result.newRuns()), graded(result.newRuns()),
                                passed(deciding(result.extraRuns())), deciding(result.extraRuns()).size())));
        cases.stream().filter(CaseResult::muchWorse).forEach(result -> reasons.add(
                "Case %s does not count, but the old version passed it %d times of %d and the new one never.".formatted(
                        result.name(), passed(result.oldRuns()), graded(result.oldRuns()))));
        return reasons;
    }

    private static Ban banOfOld(List<CaseResult> cases) {
        return ban(cases.stream().flatMap(result -> result.oldRuns().stream()).toList());
    }

    private static Ban banOfNew(List<CaseResult> cases) {
        return ban(cases.stream().flatMap(VerdictRules::runsOfNew).toList());
    }

    private static Ban ban(List<EvalRun> runs) {
        if (runs.stream().anyMatch(EvalRun::brokeTheBan)) {
            return Ban.BROKEN;
        }
        return runs.isEmpty() || runs.stream().anyMatch(run -> run.changedFiles() == null) ? Ban.UNKNOWN : Ban.KEPT;
    }

    private static String whereBroken(List<CaseResult> cases) {
        return String.join(", ", cases.stream().filter(result -> runsOfNew(result).anyMatch(EvalRun::brokeTheBan))
                .map(CaseResult::name).toList());
    }

    private static Stream<EvalRun> runsOfNew(CaseResult result) {
        return Stream.concat(result.newRuns().stream(), result.extraRuns().stream());
    }

    private static Stream<EvalRun> allRuns(CaseResult result) {
        return Stream.concat(result.oldRuns().stream(), runsOfNew(result));
    }

    private static int graded(List<EvalRun> runs) {
        return (int) runs.stream().filter(EvalRun::graded).count();
    }

    private static int passed(List<EvalRun> runs) {
        return (int) runs.stream().filter(EvalRun::passed).count();
    }
}
