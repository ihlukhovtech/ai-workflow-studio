-- What each answer of the model took, next to its session and time. Views only: answers loaded before are here at once.
-- How to read the numbers:
--   one row is one answer, although the log writes an answer in several lines;
--   responded_at is the time of the first loaded line of the answer, so its start and not its end;
--   an answer whose line is no longer in session_event is not here: its session is not known.
CREATE VIEW model_response AS
SELECT e.session_id,
       u.model,
       e.occurred_at AS responded_at,
       u.input_tokens,         -- read at the full price, without the cache
       u.output_tokens,
       u.cache_write_tokens,
       u.cache_read_tokens
FROM message_usage u
JOIN session_event e ON e.uuid = u.line_id;

-- What a session took: one row per session and model, because each model has its own price.
-- Work of subagents is in the session that started them.
CREATE VIEW session_usage AS
SELECT session_id,
       model,
       sum(input_tokens) AS input_tokens,
       sum(output_tokens) AS output_tokens,
       sum(cache_write_tokens) AS cache_write_tokens,
       sum(cache_read_tokens) AS cache_read_tokens
FROM model_response
GROUP BY session_id, model;
