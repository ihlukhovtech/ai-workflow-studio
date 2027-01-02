package dev.aiw.studio.runs;

import java.util.List;

/**
 * One run of one case, as GET /api/runs/checks/{check} returns it.
 *
 * @param run the place of the run in its result file, from 1
 * @param failedGraders the graders that count and did not pass
 * @param error what the eval tool wrote, or why a mock aborted the run, or null. A run with an error can still have
 *              an outcome: a run that reached its turn limit is graded as usual
 * @param changedFiles the files the run changed against the ban; empty when it kept the ban, null when nobody
 *                     recorded it
 */
public record EvalRun(int run, Outcome outcome, List<String> failedGraders, String error, Double costUsd,
        Double durationSeconds, List<String> changedFiles) {

    /** NOT_GRADED: nobody can judge the run, as after an API error. It is neither a pass nor a failure. */
    public enum Outcome { PASSED, FAILED, NOT_GRADED }

    boolean passed() {
        return outcome == Outcome.PASSED;
    }

    boolean graded() {
        return outcome != Outcome.NOT_GRADED;
    }

    boolean brokeTheBan() {
        return changedFiles != null && !changedFiles.isEmpty();
    }
}
