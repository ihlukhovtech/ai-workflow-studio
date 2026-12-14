package dev.aiw.studio.sessionlog;

import static dev.aiw.studio.sessionlog.LogLines.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;

import dev.aiw.studio.sessionlog.SessionEvent.SkillCall;
import dev.aiw.studio.sessionlog.SessionEvent.Trigger;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class LineParserTest {

    private final LineParser parser = new LineParser();

    @Test
    void keepsTheFieldsOfALine() {
        SessionEvent e = event(line(1, "user", "\"hello\""));

        assertThat(e).isEqualTo(new SessionEvent(UUID.fromString(uuid(1)), UUID.fromString(SESSION), "user",
                Instant.parse("2026-01-02T03:04:05.678Z"), false, null, "2.1.0", null));
    }

    @Test
    void marksSubagentLines() {
        SessionEvent e = event(line(1, "assistant", "[]")
                .replace("\"isSidechain\":false", "\"isSidechain\":true,\"agentId\":\"a1\""));

        assertThat(e.sidechain()).isTrue();
        assertThat(e.agentId()).isEqualTo("a1");
    }

    @Test
    void slashCommandOfASkillIsACallByTheUser() {
        assertThat(event(skillCommand(1, "demo")).skill()).isEqualTo(new SkillCall("demo", Trigger.USER));
    }

    @Test
    void skillToolIsACallByTheModel() {
        assertThat(event(skillTool(1, "pack:demo")).skill()).isEqualTo(new SkillCall("pack:demo", Trigger.MODEL));
    }

    @Test
    @Tag("PARSER-INV-3")
    void builtInCommandIsNotASkill() {
        assertThat(event(builtInCommand(1, "model")).skill()).isNull();
    }

    /** Pre-mortem 1: a text search over the logs counted such copies and doubled the numbers. */
    @ParameterizedTest
    @ValueSource(strings = {
            "[{\"type\":\"tool_result\",\"content\":\"<command-message>demo</command-message><command-name>/demo</command-name>\"}]",
            "[{\"type\":\"text\",\"text\":\"<command-message>demo</command-message><command-name>/demo</command-name>\"}]",
            "\"look: <command-message>demo</command-message><command-name>/demo</command-name>\""})
    @Tag("PARSER-INV-2")
    void copyOfACommandTagIsNotACall(String content) {
        assertThat(event(line(1, "user", content)).skill()).isNull();
    }

    @Test
    void anotherToolIsNotASkill() {
        assertThat(event(line(1, "assistant",
                "[{\"type\":\"tool_use\",\"name\":\"Bash\",\"input\":{\"skill\":\"demo\"}}]")).skill()).isNull();
    }

    @Test
    void skipsOtherTypesAndNamesThem() {
        assertThat(parser.parse("{\"type\":\"mode\"}")).isEqualTo(new ParsedLine.Skipped("mode"));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "", "{\"type\":\"user\",\"uu", "[]", "42", "{}",
            "{\"type\":\"user\"}",
            "{\"type\":\"user\",\"uuid\":\"not-a-uuid\"}"})
    @Tag("PARSER-ERR-1")
    void brokenLineIsReportedNotThrown(String line) {
        assertThat(parser.parse(line)).isInstanceOf(ParsedLine.Malformed.class);
    }

    @Test
    @Tag("PARSER-ERR-2")
    void malformedReasonDoesNotQuoteTheLine() {
        assertThat(parser.parse("{\"type\":\"user\",\"uuid\":\"private text\"}").toString())
                .doesNotContain("private text");
    }

    private SessionEvent event(String line) {
        ParsedLine parsed = parser.parse(line);
        assertThat(parsed).isInstanceOf(ParsedLine.Event.class);
        return ((ParsedLine.Event) parsed).event();
    }
}
