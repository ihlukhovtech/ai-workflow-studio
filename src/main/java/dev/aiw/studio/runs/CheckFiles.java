package dev.aiw.studio.runs;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeSet;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The checks in the studio home: runs/CHECK/ with the folders old, new and new-extra. Each holds
 * aggregate-result.json, written by `claude plugin eval`, and bans.json, our own record of the files each run changed
 * against the ban. Files are read at each call, and their unknown fields are skipped.
 */
@Component
class CheckFiles {

    private static final int SCHEMA_VERSION = 1;

    private final Path checks;
    private final JsonMapper json;

    CheckFiles(@Value("${studio.home}") Path home, JsonMapper json) {
        this.checks = home.resolve("runs");
        this.json = json;
    }

    /** Empty when there is no such check. */
    Optional<CheckResult> read(String check) {
        if (!PlainFileName.is(check) || !Files.isDirectory(checks.resolve(check))) {
            return Optional.empty();
        }
        return Optional.of(VerdictRules.of(check, version(check, "old"), version(check, "new"),
                version(check, "new-extra")));
    }

    /** A missing result has no cases: the check still runs, or needed no extra runs. */
    private VersionRuns version(String check, String folder) {
        Map<String, Map<Integer, List<String>>> bans = new LinkedHashMap<>();
        new JsonFile(check, folder, "bans.json").read(root -> {
            for (JsonNode ban : array(root.path("runs"), "runs")) {
                bans.computeIfAbsent(text(ban.path("case"), "case"), _ -> new LinkedHashMap<>())
                        .merge(positive(ban.path("run"), "run"), texts(ban.path("changed"), "changed"),
                                CheckFiles::union);
            }
            return null;
        });
        VersionRuns version = new JsonFile(check, folder, "aggregate-result.json").read(root -> {
            Map<String, List<EvalRun>> cases = new LinkedHashMap<>();
            for (JsonNode node : array(root.path("cases"), "cases")) {
                String name = text(node.path("name"), "name of a case");
                Map<Integer, List<String>> bansOfCase = bans.getOrDefault(name, Map.of());
                List<EvalRun> runs = new ArrayList<>();
                for (JsonNode run : array(node.path("arms").path("with"), "arms.with")) {
                    runs.add(run(run, runs.size() + 1, bansOfCase));
                }
                if (cases.put(name, List.copyOf(runs)) != null) {
                    throw new WrongContent("case \"" + name + "\" is there twice");
                }
            }
            return new VersionRuns(bool(root.path("partial"), "partial"), cases);
        });
        VersionRuns found = version == null ? new VersionRuns(false, Map.of()) : version;
        // a broken ban must not get lost because its record points to the wrong run
        bans.forEach((name, runs) -> runs.keySet().stream().filter(run -> run > found.of(name).size()).findFirst()
                .ifPresent(run -> {
                    throw new BrokenCheckFile(path(check, folder, "bans.json"),
                            "run %d of case \"%s\" is not in the result".formatted(run, name), null);
                }));
        return found;
    }

    private static EvalRun run(JsonNode run, int number, Map<Integer, List<String>> bans) {
        JsonNode graders = run.path("graders");
        boolean graded = false;
        List<String> failed = new ArrayList<>();
        // a run that ended with an API error has no graders
        for (JsonNode grader : absent(graders) ? List.<JsonNode>of() : array(graders, "graders")) {
            boolean passed = bool(grader.path("passed"), "passed of a grader");
            JsonNode scored = grader.path("scored");
            if (absent(scored) || bool(scored, "scored of a grader")) {
                graded = true;
                if (!passed) {
                    failed.add(text(grader.path("name"), "name of a grader"));
                }
            }
        }
        JsonNode aborted = run.path("aborted");
        return new EvalRun(number, outcome(run, graded, !failed.isEmpty()), List.copyOf(failed),
                absent(aborted) ? optionalText(run.path("error"), "error of a run")
                        : "aborted by a mock: " + optionalText(aborted.path("reason"), "reason of aborted"),
                number(run.path("costUsd"), "costUsd"), number(run.path("durationSeconds"), "durationSeconds"),
                bans.get(number));
    }

    private static EvalRun.Outcome outcome(JsonNode run, boolean graded, boolean failed) {
        if (!absent(run.path("aborted"))) {
            return EvalRun.Outcome.FAILED; // the tool gives it score 0, whatever its graders say
        }
        JsonNode skipped = run.path("skippedPaidGraders");
        if (!graded || !absent(skipped) && bool(skipped, "skippedPaidGraders")) {
            return EvalRun.Outcome.NOT_GRADED;
        }
        return failed ? EvalRun.Outcome.FAILED : EvalRun.Outcome.PASSED;
    }

    private static boolean absent(JsonNode node) {
        return node.isMissingNode() || node.isNull();
    }

    private static JsonNode array(JsonNode node, String field) {
        return require(node.isArray(), node, field, "a list");
    }

    private static String text(JsonNode node, String field) {
        return require(node.isString() && !node.stringValue().isBlank(), node, field, "a text").stringValue();
    }

    private static String optionalText(JsonNode node, String field) {
        return absent(node) ? null : text(node, field);
    }

    private static boolean bool(JsonNode node, String field) {
        return require(node.isBoolean(), node, field, "true or false").booleanValue();
    }

    private static int positive(JsonNode node, String field) {
        return require(node.isInt() && node.intValue() > 0, node, field, "a number from 1").intValue();
    }

    private static Double number(JsonNode node, String field) {
        return absent(node) ? null : require(node.isNumber(), node, field, "a number").doubleValue();
    }

    private static List<String> texts(JsonNode node, String field) {
        List<String> texts = new ArrayList<>();
        for (JsonNode item : array(node, field)) {
            texts.add(text(item, field));
        }
        return List.copyOf(texts);
    }

    private static List<String> union(List<String> one, List<String> other) {
        TreeSet<String> all = new TreeSet<>(one);
        all.addAll(other);
        return List.copyOf(all);
    }

    private static JsonNode require(boolean fits, JsonNode node, String field, String expected) {
        if (!fits) {
            throw new WrongContent(field + " must be " + expected);
        }
        return node;
    }

    private static String path(String check, String folder, String name) {
        return "runs/" + check + "/" + folder + "/" + name;
    }

    private interface Content<T> {

        T of(JsonNode root);
    }

    private final class JsonFile {

        private final Path file;
        private final String shownPath;

        JsonFile(String check, String folder, String name) {
            this.file = checks.resolve(check).resolve(folder).resolve(name);
            this.shownPath = path(check, folder, name);
        }

        /** Null when there is no such file. */
        <T> T read(Content<T> content) {
            if (Files.notExists(file)) {
                return null;
            }
            JsonNode root;
            try {
                // of two equal keys one would be lost, and it can be the one with the broken ban
                root = json.reader().with(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
                        .readTree(Files.readAllBytes(file));
            } catch (IOException | JacksonException e) {
                throw new BrokenCheckFile(shownPath, "it cannot be read as JSON", e);
            }
            try {
                JsonNode version = root.path("schemaVersion");
                require(version.isInt() && version.intValue() == SCHEMA_VERSION, version, "schemaVersion",
                        String.valueOf(SCHEMA_VERSION));
                return content.of(root);
            } catch (WrongContent | JacksonException e) {
                throw new BrokenCheckFile(shownPath, e.getMessage(), e);
            }
        }
    }

    private static class WrongContent extends RuntimeException {

        WrongContent(String problem) {
            super(problem);
        }
    }

    /** The message names the file as runs/CHECK/FOLDER/NAME, without the path of this computer. */
    static class BrokenCheckFile extends RuntimeException {

        BrokenCheckFile(String file, String problem, Throwable cause) {
            super(file + ": " + problem, cause);
        }
    }
}
