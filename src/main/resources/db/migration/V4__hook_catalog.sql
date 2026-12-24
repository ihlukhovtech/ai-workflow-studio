-- What the session logs say about hooks. One log line can report several hooks, so the key is the line and a position.
-- Its own table: the next load fills it from old logs too, session_event does not have to be emptied.
CREATE TABLE hook_record (
    line_id     uuid        NOT NULL,   -- id of the log line; with position it makes a repeated load safe
    position    int         NOT NULL,
    session_id  uuid        NOT NULL,
    occurred_at timestamptz NOT NULL,
    hook_event  text        NOT NULL,   -- when the hook starts: PreToolUse, PostToolUse, Stop, ...
    command     text,                   -- the hook's command from settings; an error line does not name it
    kind        text        NOT NULL CHECK (kind IN ('run', 'error', 'block')),
    duration_ms int,
    call_id     text,                   -- joins an error to the run that caused it
    message     text,                   -- why it failed or blocked, cut to 500 characters; null for a run
    PRIMARY KEY (line_id, position)
);

-- One row per hook: the same command on two events is two rows.
-- How to read the numbers:
--   runs: only runs that Claude Code writes down. A Stop hook always; another hook only when it printed something,
--     so a quiet PreToolUse hook can have blocks and no runs;
--   errors: the hook ran, but Claude Code could not use its answer;
--   blocks: the hook stopped a tool call or the end of a turn. That can be its job, it is not a fault;
--   a hook that never left a trace in the logs is not here.
CREATE VIEW hook_catalog AS
WITH named AS (
    SELECT r.*,
           coalesce(r.command,
                    (SELECT min(run.command)
                     FROM hook_record run
                     WHERE run.kind = 'run' AND run.call_id = r.call_id AND run.hook_event = r.hook_event),
                    'unknown hook') AS hook
    FROM hook_record r
)
SELECT hook_event,
       hook AS command,
       max(occurred_at) AS last_seen_at,
       count(*) FILTER (WHERE kind = 'run') AS runs,
       count(*) FILTER (WHERE kind = 'error') AS errors,
       count(*) FILTER (WHERE kind = 'block') AS blocks,
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms))::int AS median_ms,
       max(occurred_at) FILTER (WHERE kind = 'error') AS last_error_at,
       -- an error explains more than a block, so it wins even when a block is newer
       (array_agg(message ORDER BY kind = 'error' DESC, occurred_at DESC) FILTER (WHERE kind <> 'run'))[1] AS last_message
FROM named
GROUP BY hook_event, hook;
