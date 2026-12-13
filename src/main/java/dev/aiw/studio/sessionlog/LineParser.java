package dev.aiw.studio.sessionlog;

import java.time.DateTimeException;
import java.time.Instant;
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
        if (!type.equals("user") && !type.equals("assistant")) {
            return new ParsedLine.Skipped(type);
        }
        try {
            return new ParsedLine.Event(new SessionEvent(
                    UUID.fromString(required(node, "uuid")),
                    UUID.fromString(required(node, "sessionId")),
                    type,
                    Instant.parse(required(node, "timestamp")),
                    node.path("isSidechain").asBoolean(false),
                    text(node, "agentId"),
                    text(node, "version"),
                    skill(type, node.path("message").path("content"))));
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
        for (JsonNode block : content) {
            if ("tool_use".equals(text(block, "type")) && "Skill".equals(text(block, "name"))) {
                return new SkillCall(required(block.path("input"), "skill"), Trigger.MODEL);
            }
        }
        return null;
    }

    private static String required(JsonNode node, String field) {
        String value = text(node, field);
        if (value == null) {
            throw new IllegalArgumentException("missing " + field);
        }
        return value;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isString() ? value.stringValue() : null;
    }
}
