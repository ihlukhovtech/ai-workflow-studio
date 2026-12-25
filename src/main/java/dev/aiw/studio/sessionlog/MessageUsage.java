package dev.aiw.studio.sessionlog;

import java.util.UUID;

/**
 * Tokens of one answer of the model. Every line of the answer repeats them.
 *
 * @param messageId    id of the answer, the same on all its lines
 * @param lineId       the log line these numbers were read from
 * @param input        read at the full price, without the cache
 * @param cacheWrite   all tokens put into the cache
 * @param cacheWrite1h the part of {@code cacheWrite} kept for an hour: it has another price
 */
public record MessageUsage(
        String messageId,
        UUID lineId,
        String model,
        int input,
        int output,
        int cacheWrite,
        int cacheWrite1h,
        int cacheRead) {
}
