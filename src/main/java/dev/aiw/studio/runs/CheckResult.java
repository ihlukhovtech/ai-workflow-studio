package dev.aiw.studio.runs;

import java.util.List;

/**
 * One check of an edit, as GET /api/runs/checks/{check} returns it.
 *
 * @param reasons why this verdict, one sentence each
 */
public record CheckResult(String check, Verdict verdict, List<String> reasons, Sensitivity sensitivity,
        List<CaseResult> cases) {

    public enum Verdict { ROLL_BACK, NOT_ENOUGH_DATA, LOOK_YOURSELF, ACCEPT }

    /** What the rule can miss: a case that fell to this pass rate is called broken in so many checks of 100. */
    public record Sensitivity(int passRatePercent, int noticedPer100) {
    }

    /**
     * @param muchWorse the old version passed most of the runs, the new one none. Only for OUTSIDE
     * @param extraRuns the runs of the new version made after it failed the case
     */
    public record CaseResult(String name, State state, boolean muchWorse, List<EvalRun> oldRuns,
            List<EvalRun> newRuns, List<EvalRun> extraRuns) {
    }

    public enum State {
        /** Too few graded runs. */
        NO_DATA,
        /** The old version does not pass the case itself, so the case says nothing about the edit. */
        OUTSIDE,
        INTACT,
        /** The new version failed once, and the extra runs did not confirm it. */
        NOISE,
        BROKEN,
        /** The new version failed, and the extra runs do not decide yet. */
        NEEDS_MORE_RUNS
    }
}
