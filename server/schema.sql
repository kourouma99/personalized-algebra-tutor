-- research_log — one row per log entry (see js/core/researchLog.js for the log format).
-- The common fields get their own typed column; everything else goes in "extra" (jsonb).
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS research_log (
  id               BIGSERIAL PRIMARY KEY,
  seq              INTEGER,
  time             TIMESTAMPTZ NOT NULL,
  session_id       TEXT NOT NULL,
  class_code       TEXT,
  student_code     TEXT,
  dev              BOOLEAN NOT NULL DEFAULT FALSE,
  scenario         INTEGER,
  concept          TEXT,
  interest         TEXT,
  variant          TEXT,
  step             TEXT,
  type             TEXT NOT NULL,
  item             TEXT,
  answer           TEXT,
  correct          BOOLEAN,
  attempt          INTEGER,
  hints_used       INTEGER,
  time_on_item_ms  INTEGER,
  time_on_step_ms  INTEGER,
  extra            JSONB NOT NULL DEFAULT '{}'::jsonb,
  received_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS research_log_session_id_idx ON research_log (session_id);
CREATE INDEX IF NOT EXISTS research_log_time_idx ON research_log (time);
