package dev.aiw.studio.runs;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The hooks the owner allowed the studio to check: hooks.json in the studio home, hook name to the absolute path of
 * its file. A new version waits in next/ under the hook's name. Files are read at each call: both change by hand.
 */
@Component
class KnownHooks {

    private final Path home;
    private final JsonMapper json;

    KnownHooks(@Value("${studio.home}") Path home, JsonMapper json) {
        this.home = home;
        this.json = json;
    }

    /** In the order of hooks.json; empty without that file. */
    List<HookVersions> list() {
        return paths().entrySet().stream().map(hook -> versions(hook.getKey(), hook.getValue())).toList();
    }

    private HookVersions versions(String name, Path file) {
        byte[] current = read(file);
        byte[] next = read(home.resolve("next").resolve(name));
        List<String> diff = current == null || next == null ? List.of()
                : LineDiff.of(new String(current, StandardCharsets.UTF_8), new String(next, StandardCharsets.UTF_8));
        return new HookVersions(name, hash(current), hash(next), diff);
    }

    private Map<String, Path> paths() {
        Path file = home.resolve("hooks.json");
        if (Files.notExists(file)) {
            return Map.of();
        }
        JsonNode root;
        try {
            root = json.readTree(Files.readAllBytes(file));
        } catch (IOException | JacksonException e) {
            throw new BrokenHooksJson("it cannot be read as JSON", e);
        }
        if (!root.isObject()) {
            throw new BrokenHooksJson("it must be an object: hook name to file path", null);
        }
        Map<String, Path> paths = new LinkedHashMap<>();
        root.properties().forEach(entry -> paths.put(name(entry.getKey()), path(entry.getKey(), entry.getValue())));
        return paths;
    }

    /** The name is also a file name in next/, so it must not lead out of that folder. */
    private static String name(String name) {
        if (name.isBlank() || name.equals(".") || name.equals("..") || name.contains("/") || name.contains("\\")
                || name.indexOf('\0') >= 0) {
            throw new BrokenHooksJson("\"" + name + "\" is not a plain file name", null);
        }
        return name;
    }

    private static Path path(String name, JsonNode value) {
        try {
            Path path = value.isString() ? Path.of(value.stringValue()) : null;
            if (path != null && path.isAbsolute()) {
                return path;
            }
        } catch (InvalidPathException e) {
            // the same answer as for any other bad path
        }
        throw new BrokenHooksJson("the path of \"" + name + "\" must be an absolute path", null);
    }

    /** Null when the file is missing or cannot be read. */
    private static byte[] read(Path file) {
        try {
            return Files.readAllBytes(file);
        } catch (IOException e) {
            return null;
        }
    }

    private static String hash(byte[] content) {
        if (content == null) {
            return null;
        }
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // every Java has SHA-256
        }
    }

    /** hooks.json is written by hand, so the message says what to fix. */
    static class BrokenHooksJson extends RuntimeException {

        BrokenHooksJson(String problem, Throwable cause) {
            super("hooks.json in the studio home: " + problem, cause);
        }
    }
}
