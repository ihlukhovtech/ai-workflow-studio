package dev.aiw.studio.runs;

import java.util.List;

/**
 * One hook of hooks.json, as GET /api/runs/hooks returns it. Hashes are SHA-256 in hex.
 *
 * @param currentHash null when the hook file cannot be read
 * @param nextHash null when there is no new version, or it cannot be read
 * @param diff the lines of both files, each after its mark: ' ' in both, '-' only current, '+' only next.
 *             Empty when one of the files is missing or both are the same
 */
public record HookVersions(String name, String currentHash, String nextHash, List<String> diff) {
}
