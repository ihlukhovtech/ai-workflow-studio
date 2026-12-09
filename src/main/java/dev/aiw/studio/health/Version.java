package dev.aiw.studio.health;

/** Placeholder domain logic so CI has a real unit test to run. Remove with the first real module. */
public final class Version {

    private Version() {
    }

    /** Returns true when {@code actual} is at least {@code required}, comparing "major.minor" strings. */
    public static boolean atLeast(String actual, String required) {
        int[] a = parse(actual);
        int[] r = parse(required);
        return a[0] != r[0] ? a[0] > r[0] : a[1] >= r[1];
    }

    private static int[] parse(String v) {
        String[] parts = v.split("\\.");
        return new int[] {Integer.parseInt(parts[0]), parts.length > 1 ? Integer.parseInt(parts[1]) : 0};
    }
}
