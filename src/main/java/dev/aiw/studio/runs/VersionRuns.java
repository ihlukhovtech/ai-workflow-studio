package dev.aiw.studio.runs;

import java.util.List;
import java.util.Map;

/**
 * What one folder of a check holds: the runs of one version, by case.
 *
 * @param partial the eval tool stopped before all the runs were done
 */
record VersionRuns(boolean partial, Map<String, List<EvalRun>> cases) {

    List<EvalRun> of(String caseName) {
        return cases.getOrDefault(caseName, List.of());
    }
}
