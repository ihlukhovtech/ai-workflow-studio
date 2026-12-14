-- Which skills are really used: one row per skill, counted from the session logs at each read.
-- How to read the numbers:
--   a call is counted even if the skill failed afterwards;
--   "demo" and "pack:demo" are two different skills;
--   a skill that was never called is not here, the logs do not know about it;
--   only logs that still existed at the first load are counted.
CREATE VIEW skill_catalog AS
SELECT skill_name,
       max(occurred_at) AS last_call_at,                                -- the latest call
       count(*) FILTER (WHERE skill_trigger = 'user') AS user_calls,    -- the person typed /skill
       count(*) FILTER (WHERE skill_trigger = 'model') AS model_calls,  -- the model called it with the Skill tool
       count(*) AS calls                                                -- both together
FROM session_event
WHERE skill_name IS NOT NULL                                            -- most log lines do not call a skill
GROUP BY skill_name;
