-- How many tokens each answer of the model took: one row per answer. An answer is several log lines, and each repeats
-- the same numbers, so the key is the id of the answer.
-- Its own table: the next load fills it from old logs too, session_event does not have to be emptied.
CREATE TABLE message_usage (
    message_id            text PRIMARY KEY,   -- id of the answer; makes a repeated load safe
    line_id               uuid NOT NULL,      -- first line of the answer: session, time and subagent are in session_event
    model                 text NOT NULL,
    input_tokens          int  NOT NULL,      -- read at the full price, without the cache
    output_tokens         int  NOT NULL,
    cache_write_tokens    int  NOT NULL,      -- all tokens put into the cache
    cache_write_1h_tokens int  NOT NULL,      -- the part of them kept for an hour: it has another price
    cache_read_tokens     int  NOT NULL
);

-- What one skill call took: everything from the call until the next skill call in the session.
-- How to read the numbers:
--   the logs do not say when a skill ends, so work done after it, before the next call, is counted too;
--   subagent_output_tokens: written by subagents in that time;
--   context_growth: the fullest context after the call minus the context at the call, subagents left out. "At the call"
--     is the answer that called the skill, or the first answer after a command typed by the person;
--   active_seconds: time between log lines; a pause longer than 5 minutes counts as 5 minutes.
CREATE VIEW skill_call_usage AS
WITH line AS (
    SELECT e.uuid, e.session_id, e.occurred_at, e.skill_name, e.skill_trigger,
           u.output_tokens,
           CASE WHEN e.sidechain THEN u.output_tokens END AS subagent_tokens,
           CASE WHEN NOT e.sidechain THEN u.input_tokens + u.cache_write_tokens + u.cache_read_tokens END AS context,
           -- a typed command is several lines with one time: the call goes first, the others belong to it
           row_number() OVER (PARTITION BY e.session_id
                              ORDER BY e.occurred_at, e.skill_name IS NULL, e.uuid) AS n
    FROM session_event e
    LEFT JOIN message_usage u ON u.line_id = e.uuid
), numbered AS (
    SELECT line.*,
           -- a call and all lines after it, up to the next call, share one call_no
           count(skill_name) OVER w AS call_no,
           -- an answer and all lines after it, up to the next answer, share one answer_no
           count(context) OVER w AS answer_no
    FROM line
    WINDOW w AS (PARTITION BY session_id ORDER BY n)
), step AS (
    SELECT numbered.*,
           first_value(context) OVER (PARTITION BY session_id, answer_no ORDER BY n) AS last_context,
           -- the call itself has no line before it: 0 seconds. A null would not do, least() ignores it and gives 300
           least(extract(epoch FROM occurred_at - lag(occurred_at, 1, occurred_at)
                                                  OVER (PARTITION BY session_id, call_no ORDER BY n)), 300) AS seconds
    FROM numbered
), total AS (
    SELECT session_id,
           call_no,
           coalesce(sum(output_tokens), 0) - coalesce(sum(subagent_tokens), 0) AS output_tokens,
           coalesce(sum(subagent_tokens), 0) AS subagent_output_tokens,
           max(context) AS max_context,
           (array_agg(context ORDER BY n) FILTER (WHERE context IS NOT NULL))[1] AS first_context,
           round(sum(seconds))::int AS active_seconds
    FROM step
    WHERE call_no > 0
    GROUP BY session_id, call_no
)
SELECT c.uuid AS call_line_id,
       c.session_id,
       c.skill_name,
       c.skill_trigger,
       c.occurred_at,
       t.output_tokens,
       t.subagent_output_tokens,
       coalesce(greatest(t.max_context - CASE WHEN c.skill_trigger = 'model'
                                              THEN coalesce(c.last_context, t.first_context)
                                              ELSE t.first_context END, 0), 0) AS context_growth,
       t.active_seconds
FROM step c
JOIN total t USING (session_id, call_no)
WHERE c.skill_name IS NOT NULL;
