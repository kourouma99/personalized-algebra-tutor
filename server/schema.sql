-- Research data (see js/core/researchLog.js for the log format). Two tables:
--   sessions: one row per sign-in session (who, when it started, when it last logged)
--   events:   one row per log entry, pointing at its session
-- Safe to run more than once. The old single research_log table (test data only) is dropped.

DROP TABLE IF EXISTS research_log;

CREATE TABLE IF NOT EXISTS sessions (
  session_id    TEXT PRIMARY KEY,
  class_code    TEXT,
  student_code  TEXT,
  dev           BOOLEAN NOT NULL DEFAULT FALSE,
  started_at    TIMESTAMPTZ NOT NULL,
  ended_at      TIMESTAMPTZ NOT NULL  -- the time of the latest event received for the session
);

CREATE TABLE IF NOT EXISTS events (
  id               BIGSERIAL PRIMARY KEY,
  session_id       TEXT NOT NULL REFERENCES sessions (session_id),
  seq              INTEGER,
  time             TIMESTAMPTZ NOT NULL,
  type             TEXT NOT NULL,
  scenario         INTEGER,
  concept          TEXT,
  interest         TEXT,
  variant          TEXT,
  step             TEXT,
  item             TEXT,
  answer           TEXT,
  correct          BOOLEAN,
  attempt          INTEGER,
  hints_used       INTEGER,
  time_on_item_ms  INTEGER,
  time_on_step_ms  INTEGER,
  extra            JSONB NOT NULL DEFAULT '{}'::jsonb  -- everything not in a column above
);

CREATE INDEX IF NOT EXISTS events_session_time_idx ON events (session_id, time);

-- One combined table for analysis (the old research_log shape): every event with its session's codes.
-- Run it in the Neon SQL editor, or save it as a view with
--   CREATE OR REPLACE VIEW research_log AS <the query below>;
--
--   SELECT e.*, s.class_code, s.student_code, s.dev, s.started_at, s.ended_at
--   FROM events e
--   JOIN sessions s USING (session_id)
--   ORDER BY s.started_at, e.session_id, e.seq;
