package dev.aiw.studio.sessionlog;

/** Made-up log lines in the shape Claude Code writes. No real session data. */
final class LogLines {

    static final String SESSION = "00000000-0000-0000-0000-0000000000aa";

    private LogLines() {
    }

    static String uuid(int n) {
        return "00000000-0000-0000-0000-%012d".formatted(n);
    }

    /** {@code content} is raw JSON: a quoted string or an array of blocks. */
    static String line(int n, String type, String content) {
        return """
                {"type":"%s","uuid":"%s","sessionId":"%s","timestamp":"2026-01-02T03:04:05.678Z",\
                "isSidechain":false,"version":"2.1.0","message":{"role":"%s","content":%s}}"""
                .formatted(type, uuid(n), SESSION, type, content);
    }

    static String skillCommand(int n, String name) {
        return line(n, "user", "\"<command-message>%s</command-message>\\n<command-name>/%s</command-name>\""
                .formatted(name, name));
    }

    static String builtInCommand(int n, String name) {
        return line(n, "user", "\"<command-name>/%s</command-name>\\n<command-message>%s</command-message>\""
                .formatted(name, name));
    }

    static String skillTool(int n, String name) {
        return line(n, "assistant", """
                [{"type":"tool_use","id":"toolu_%d","name":"Skill","input":{"skill":"%s","args":"secret"}}]"""
                .formatted(n, name));
    }
}
