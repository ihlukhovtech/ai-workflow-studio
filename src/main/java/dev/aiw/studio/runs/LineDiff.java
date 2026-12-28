package dev.aiw.studio.runs;

import java.util.ArrayList;
import java.util.List;

/** Compares two texts line by line. A missing newline at the end of a text is not shown. */
final class LineDiff {

    /** Changed lines of one text times those of the other: 16 MB of table. Above it the diff is coarse. */
    private static final long MAX_CELLS = 4_000_000;

    private LineDiff() {
    }

    /** All lines of both texts, each after its mark: ' ' in both, '-' only current, '+' only next. Same texts: empty. */
    static List<String> of(String current, String next) {
        if (current.equals(next)) {
            return List.of();
        }
        List<String> a = lines(current);
        List<String> b = lines(next);
        int start = 0;
        while (start < a.size() && start < b.size() && a.get(start).equals(b.get(start))) {
            start++;
        }
        int endA = a.size();
        int endB = b.size();
        while (endA > start && endB > start && a.get(endA - 1).equals(b.get(endB - 1))) {
            endA--;
            endB--;
        }
        List<String> diff = new ArrayList<>();
        add(diff, ' ', a.subList(0, start));
        addChanged(diff, a.subList(start, endA), b.subList(start, endB));
        add(diff, ' ', a.subList(endA, a.size()));
        return diff;
    }

    /** Keeps the longest common subsequence; a removed line comes before the added one. */
    private static void addChanged(List<String> diff, List<String> a, List<String> b) {
        if ((long) a.size() * b.size() > MAX_CELLS) {
            add(diff, '-', a);
            add(diff, '+', b);
            return;
        }
        int[][] common = new int[a.size() + 1][b.size() + 1]; // common lines from a[i] and b[j] to the end
        for (int i = a.size() - 1; i >= 0; i--) {
            for (int j = b.size() - 1; j >= 0; j--) {
                common[i][j] = a.get(i).equals(b.get(j))
                        ? common[i + 1][j + 1] + 1
                        : Math.max(common[i + 1][j], common[i][j + 1]);
            }
        }
        int i = 0;
        int j = 0;
        while (i < a.size() && j < b.size()) {
            if (a.get(i).equals(b.get(j))) {
                diff.add(" " + a.get(i++));
                j++;
            } else if (common[i + 1][j] >= common[i][j + 1]) {
                diff.add("-" + a.get(i++));
            } else {
                diff.add("+" + b.get(j++));
            }
        }
        add(diff, '-', a.subList(i, a.size()));
        add(diff, '+', b.subList(j, b.size()));
    }

    private static void add(List<String> diff, char mark, List<String> lines) {
        lines.forEach(line -> diff.add(mark + line));
    }

    private static List<String> lines(String text) {
        if (text.isEmpty()) {
            return List.of();
        }
        String body = text.endsWith("\n") ? text.substring(0, text.length() - 1) : text;
        return List.of(body.split("\n", -1));
    }
}
