-- A skill call and its result are two log lines. They share the id of the tool call, so we keep it on both.
-- Rows loaded before this migration have no ids and show no failures: empty session_event and load the logs again.
ALTER TABLE session_event
    ADD COLUMN skill_call_id  text,   -- set when the model calls a skill with the Skill tool
    ADD COLUMN failed_call_id text;   -- set when this line says that a tool call failed; any tool, not only Skill

-- failed_calls: how many of model_calls ended with an error, for example a skill that only the person may start.
-- They stay in model_calls and calls. A skill typed by the person has no result line, so its failure is not seen.
CREATE OR REPLACE VIEW skill_catalog AS
SELECT skill_name,
       max(occurred_at) AS last_call_at,
       count(*) FILTER (WHERE skill_trigger = 'user') AS user_calls,
       count(*) FILTER (WHERE skill_trigger = 'model') AS model_calls,
       count(*) AS calls,
       count(*) FILTER (WHERE skill_call_id IN (SELECT failed_call_id
                                                FROM session_event
                                                WHERE failed_call_id IS NOT NULL)) AS failed_calls
FROM session_event
WHERE skill_name IS NOT NULL
GROUP BY skill_name;
