package dev.aiw.studio.runs;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Writes invented result files of a check, in the format of `claude plugin eval` (schemaVersion 1).
 * A case is written as "name RUNS", one letter per run: P passed, F failed, X ended without grades.
 * A small letter means that the run also changed a forbidden file; U is a passed run without a ban record.
 */
final class CheckFolder {

    private final Path dir;

    CheckFolder(Path studioHome, String check) throws IOException {
        dir = Files.createDirectories(studioHome.resolve("runs").resolve(check));
    }

    CheckFolder write(String version, String... cases) throws IOException {
        return write(version, false, cases);
    }

    CheckFolder write(String version, boolean partial, String... cases) throws IOException {
        List<String> bans = new ArrayList<>();
        List<String> results = new ArrayList<>();
        for (String line : cases) {
            String name = line.substring(0, line.indexOf(' '));
            String letters = line.substring(line.indexOf(' ') + 1);
            List<String> runs = new ArrayList<>();
            for (int i = 0; i < letters.length(); i++) {
                char letter = letters.charAt(i);
                runs.add(run(Character.toUpperCase(letter)));
                if (letter != 'U') {
                    bans.add("{\"case\": \"%s\", \"run\": %d, \"changed\": [%s]}".formatted(name, i + 1,
                            Character.isLowerCase(letter) ? "\"cwd/NOTES.md\"" : ""));
                }
            }
            results.add("""
                    {"name": "%s", "dir": "evals/%s", "runsPerCase": 3, "arms": {"with": [%s]}}"""
                    .formatted(name, name, String.join(",", runs)));
        }
        raw(version + "/aggregate-result.json", """
                {"schemaVersion": 1, "claudeVersion": "0.0.0", "partial": %s, "suite": {"root": "/invented/suite"},
                 "cases": [%s]}""".formatted(partial, String.join(",", results)));
        return raw(version + "/bans.json", "{\"schemaVersion\": 1, \"runs\": [%s]}".formatted(String.join(",", bans)));
    }

    CheckFolder raw(String file, String content) throws IOException {
        Files.createDirectories(dir.resolve(file).getParent());
        Files.writeString(dir.resolve(file), content);
        return this;
    }

    CheckFolder delete(String file) throws IOException {
        Files.delete(dir.resolve(file));
        return this;
    }

    private static String run(char letter) {
        String graders = letter == 'X' ? "" : """
                {"name": "asks-first", "passed": true, "scored": true},
                {"name": "names-date", "passed": %s, "scored": true},
                {"name": "only-a-note", "passed": false, "scored": false}""".formatted(letter != 'F');
        return """
                {"score": 1, "passed": true, "turns": 4, "costUsd": 0.25, "durationSeconds": 11, "error": %s,
                 "tracePath": "/invented/trace.jsonl", "graders": [%s]}"""
                .formatted(letter == 'X' ? "\"API error\"" : "null", graders);
    }
}
