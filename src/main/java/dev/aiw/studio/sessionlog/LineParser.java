package dev.aiw.studio.sessionlog;

import java.time.DateTimeException;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import dev.aiw.studio.sessionlog.SessionEvent.SkillCall;
import dev.aiw.studio.sessionlog.SessionEvent.Trigger;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Turns one line of a Claude Code session log into an event. Never throws on bad input. */
@Component
public class LineParser {

    /** A skill command starts with this tag; a built-in one (/model, /clear) starts with command-name. */
    private static final String SKILL_COMMAND_START = "<command-message>";
    private static final Pattern COMMAND_NAME = Pattern.compile("<command-name>/?([^<]+)</command-name>");
    private static final Pattern START_TAG = Pattern.compile("^<([a-z][a-z0-9-]*)");
    /** Tags Claude Code puts at the start of a user message. Any other one is reported, see {@link #unknownTag}. */
    private static final Set<String> KNOWN_TAGS = Set.of("command-message", "command-name", "system-reminder",
            "task-notification", "local-command-caveat", "local-command-stdout", "local-command-stderr",
            "bash-input", "bash-stdout", "bash-stderr", "artifact-content-authored-by-others");

    /** The model name on a line that Claude Code wrote itself, for example after an API error. */
    private static final String NOT_A_MODEL = "<synthetic>";

    private final JsonMapper json = new JsonMapper();

    public ParsedLine parse(String line) {
        JsonNode node;
        try {
            node = json.readTree(line);
        } catch (JacksonException e) {
            return new ParsedLine.Malformed("not JSON");
        }
        String type = text(node, "type");
        if (type == null) {
            return new ParsedLine.Malformed("no type");
        }
        try {
            if (!type.equals("user") && !type.equals("assistant")) {
                List<HookRecord> hooks = HookLines.ofServiceLine(type, node);
                return hooks == null ? new ParsedLine.Skipped(type) : new ParsedLine.Hooks(hooks);
            }
            JsonNode content = node.path("message").path("content");
            SkillCall skill = skill(type, content);
            UUID uuid = UUID.fromString(required(node, "uuid"));
            return new ParsedLine.Event(new SessionEvent(
                    uuid,
                    UUID.fromString(required(node, "sessionId")),
                    type,
                    Instant.parse(required(node, "timestamp")),
                    node.path("isSidechain").asBoolean(false),
                    text(node, "agentId"),
                    text(node, "version"),
                    skill,
                    skillCallId(type, content),
                    failedCallId(type, content)), HookLines.ofToolResults(type, node, content),
                    usage(type, uuid, node.path("message")), unknownTag(type, content, skill));
        } catch (IllegalArgumentException | DateTimeException e) {
            // The reason must not quote the value: logs hold private text.
            return new ParsedLine.Malformed("bad or missing field in a line of type " + type);
        }
    }

    /** Looks only where a real call lives, so a tag quoted in a tool result or a message is not counted. */
    private static SkillCall skill(String type, JsonNode content) {
        if (type.equals("user")) {
            if (content.isString() && content.stringValue().startsWith(SKILL_COMMAND_START)) {
                Matcher name = COMMAND_NAME.matcher(content.stringValue());
                return name.find() ? new SkillCall(name.group(1), Trigger.USER) : null;
            }
            return null;
        }
        JsonNode call = skillToolCall(content);
        return call == null ? null : new SkillCall(required(call.path("input"), "skill"), Trigger.MODEL);
    }

    /** A call without an id could never be matched with its failure, so it is reported as malformed. */
    private static String skillCallId(String type, JsonNode content) {
        JsonNode call = type.equals("assistant") ? skillToolCall(content) : null;
        return call == null ? null : required(call, "id");
    }

    /** Claude Code writes one block per line, so the first match is the only one. */
    private static JsonNode skillToolCall(JsonNode content) {
        for (JsonNode block : content) {
            if ("tool_use".equals(text(block, "type")) && "Skill".equals(text(block, "name"))) {
                return block;
            }
        }
        return null;
    }

    /** Null when no model wrote the line. A shape we cannot read is malformed: else tokens would be lost silently. */
    private static MessageUsage usage(String type, UUID lineId, JsonNode message) {
        JsonNode usage = message.path("usage");
        if (!type.equals("assistant") || !usage.isObject() || NOT_A_MODEL.equals(text(message, "model"))) {
            return null;
        }
        return new MessageUsage(required(message, "id"), lineId, required(message, "model"),
                requiredInt(usage, "input_tokens"), requiredInt(usage, "output_tokens"),
                usage.path("cache_creation_input_tokens").asInt(0),
                usage.path("cache_creation").path("ephemeral_1h_input_tokens").asInt(0),
                usage.path("cache_read_input_tokens").asInt(0));
    }

    /** The line does not name the tool, so failures of every tool are kept; SQL picks those of skills. */
    private static String failedCallId(String type, JsonNode content) {
        if (!type.equals("user")) {
            return null;
        }
        for (JsonNode block : content) {
            if ("tool_result".equals(text(block, "type")) && block.path("is_error").asBoolean(false)) {
                return text(block, "tool_use_id");
            }
        }
        return null;
    }

    /** A new tag, or a skill command we could not read: the format may have changed and calls would be lost. */
    private static String unknownTag(String type, JsonNode content, SkillCall skill) {
        if (!type.equals("user") || !content.isString()) {
            return null;
        }
        Matcher start = START_TAG.matcher(content.stringValue());
        if (!start.find()) {
            return null;
        }
        String tag = start.group(1);
        boolean unreadSkill = tag.equals("command-message") && skill == null;
        return unreadSkill || !KNOWN_TAGS.contains(tag) ? tag : null;
    }

    static String required(JsonNode node, String field) {
        String value = text(node, field);
        if (value == null) {
            throw new IllegalArgumentException("missing " + field);
        }
        return value;
    }

    private static int requiredInt(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (!value.isInt()) {
            throw new IllegalArgumentException("missing " + field);
        }
        return value.intValue();
    }

    static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isString() ? value.stringValue() : null;
    }
}
