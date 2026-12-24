package dev.aiw.studio.sessionlog;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import dev.aiw.studio.sessionlog.HookRecord.Kind;
import tools.jackson.databind.JsonNode;

/**
 * Finds hooks in a log line. Claude Code writes them in three places:
 * an "attachment" line (a run that printed something, an error, a blocked Stop),
 * a "system" line after each turn (every Stop hook with its time),
 * and the result of a tool call that a PreToolUse hook blocked.
 */
final class HookLines {

    private static final int MESSAGE_LIMIT = 500;
    private static final String STOP = "Stop";
    private static final Pattern BLOCKED_CALL =
            Pattern.compile("^(\\w+):\\S+ hook error: \\[(.+?)]: (.*)", Pattern.DOTALL);

    private HookLines() {
    }

    /** Null when the line does not say what a hook did; an empty list when it lists no hooks. */
    static List<HookRecord> ofServiceLine(String type, JsonNode node) {
        if (type.equals("system")) {
            return "stop_hook_summary".equals(LineParser.text(node, "subtype")) ? stopRuns(node) : null;
        }
        if (!type.equals("attachment")) {
            return null;
        }
        JsonNode a = node.path("attachment");
        return switch (String.valueOf(LineParser.text(a, "type"))) {
            // The system line after the turn already lists every Stop hook, so this one would count it twice.
            case "hook_success" -> STOP.equals(LineParser.text(a, "hookEvent")) ? List.of()
                    : List.of(record(node, 0, LineParser.required(a, "hookEvent"), LineParser.required(a, "command"),
                            Kind.RUN, millis(a), LineParser.text(a, "toolUseID"), null));
            case "hook_error_during_execution" -> List.of(record(node, 0, LineParser.required(a, "hookEvent"), null,
                    Kind.ERROR, null, LineParser.text(a, "toolUseID"), LineParser.text(a, "content")));
            case "hook_blocking_error" -> List.of(record(node, 0, LineParser.required(a, "hookEvent"),
                    LineParser.text(a.path("blockingError"), "command"), Kind.BLOCK, null,
                    LineParser.text(a, "toolUseID"), LineParser.text(a.path("blockingError"), "blockingError")));
            default -> null;
        };
    }

    /** A tool call stopped by a hook: its result is an error that starts with the hook's event and command. */
    static List<HookRecord> ofToolResults(String type, JsonNode node, JsonNode content) {
        if (!type.equals("user") || !content.isArray()) {
            return List.of();
        }
        List<HookRecord> found = new ArrayList<>();
        for (JsonNode block : content) {
            if ("tool_result".equals(LineParser.text(block, "type")) && block.path("is_error").asBoolean(false)) {
                Matcher m = BLOCKED_CALL.matcher(resultText(block));
                if (m.find()) {
                    found.add(record(node, found.size(), m.group(1), m.group(2), Kind.BLOCK, null,
                            LineParser.text(block, "tool_use_id"), m.group(3)));
                }
            }
        }
        return List.copyOf(found);
    }

    private static List<HookRecord> stopRuns(JsonNode node) {
        List<HookRecord> runs = new ArrayList<>();
        for (JsonNode hook : node.path("hookInfos")) {
            runs.add(record(node, runs.size(), STOP, LineParser.required(hook, "command"), Kind.RUN, millis(hook),
                    LineParser.text(node, "toolUseID"), null));
        }
        return List.copyOf(runs);
    }

    private static HookRecord record(JsonNode line, int position, String event, String command, Kind kind,
            Integer durationMs, String callId, String message) {
        return new HookRecord(UUID.fromString(LineParser.required(line, "uuid")), position,
                UUID.fromString(LineParser.required(line, "sessionId")),
                Instant.parse(LineParser.required(line, "timestamp")),
                clean(event), clean(command), kind, durationMs, clean(callId), cut(clean(message)));
    }

    private static Integer millis(JsonNode node) {
        JsonNode ms = node.path("durationMs");
        return ms.isNumber() ? (Integer) (int) Math.round(ms.doubleValue()) : null;
    }

    private static String resultText(JsonNode block) {
        JsonNode content = block.path("content");
        String text = content.isString() ? content.stringValue() : LineParser.text(content.path(0), "text");
        return text == null ? "" : text;
    }

    /** PostgreSQL text cannot hold the zero character. */
    private static String clean(String s) {
        return s == null ? null : s.replace("\u0000", "");
    }

    private static String cut(String s) {
        return s == null || s.length() <= MESSAGE_LIMIT ? s : s.substring(0, MESSAGE_LIMIT) + "…";
    }
}
