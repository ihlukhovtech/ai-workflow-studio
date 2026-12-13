-- One row per "user" or "assistant" line of a Claude Code session log.
-- Only the fields we need: message text, skill arguments and paths stay in the log files.
CREATE TABLE session_event (
    uuid           uuid        PRIMARY KEY,   -- id of the log line; makes a repeated load safe
    session_id     uuid        NOT NULL,
    type           text        NOT NULL CHECK (type IN ('user', 'assistant')),
    occurred_at    timestamptz NOT NULL,
    sidechain      boolean     NOT NULL,      -- true: the line belongs to a subagent
    agent_id       text,
    claude_version text,
    skill_name     text,                      -- set only when this line calls a skill
    skill_trigger  text        CHECK (skill_trigger IN ('user', 'model')),
    CHECK ((skill_name IS NULL) = (skill_trigger IS NULL))
);
