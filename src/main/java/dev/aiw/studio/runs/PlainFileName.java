package dev.aiw.studio.runs;

/** Names from outside that become a file name in the studio home: they must not lead out of their folder. */
final class PlainFileName {

    private PlainFileName() {
    }

    static boolean is(String name) {
        return !name.isBlank() && !name.equals(".") && !name.equals("..") && !name.contains("/")
                && !name.contains("\\") && name.indexOf('\0') < 0;
    }
}
