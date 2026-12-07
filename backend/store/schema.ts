/**
 * Applied at startup by PostgresStore.init(). Every statement is safe to run again.
 * Lives in a .ts file so the compiler ships it; a .sql file would need a copy step in the build.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS calls (
  call_id        text PRIMARY KEY,
  pbx            text NOT NULL,
  native_id      text NOT NULL,
  started_at     timestamptz NOT NULL,
  ended_at       timestamptz NOT NULL,
  outcome        text NOT NULL,
  ai_sec         integer NOT NULL,
  queue_wait_sec integer NOT NULL,
  human_talk_sec integer NOT NULL,
  agent_id       text,
  raw            jsonb NOT NULL DEFAULT '{}',
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS calls_started_at_idx ON calls (started_at);

-- No foreign key to calls: the transcript can arrive before the call record.
CREATE TABLE IF NOT EXISTS transcripts (
  call_id     text PRIMARY KEY,
  pbx         text NOT NULL,
  native_id   text NOT NULL,
  language    text NOT NULL,
  agent_id    text NOT NULL,
  agent_model text NOT NULL,
  bot_version text NOT NULL,
  turns       jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

-- One insight per call: the primary key is what makes a second analysis a no-op.
CREATE TABLE IF NOT EXISTS insights (
  call_id        text PRIMARY KEY REFERENCES calls (call_id) ON DELETE CASCADE,
  language       text NOT NULL,
  category       text NOT NULL,
  topic          text NOT NULL,
  handoff_type   text NOT NULL,
  failure_turn   integer NOT NULL,
  evidence_quote text NOT NULL,
  detail         text NOT NULL DEFAULT '',
  root_cause     text NOT NULL,
  suggested_fix  text NOT NULL,
  confidence     real NOT NULL,
  provider       text NOT NULL,
  model          text NOT NULL,
  analyzed_at    timestamptz NOT NULL
);

-- Added after the first release; existing databases get the column here.
ALTER TABLE insights ADD COLUMN IF NOT EXISTS detail text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS summaries (
  key          text PRIMARY KEY,
  body         jsonb NOT NULL,
  generated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
`;
