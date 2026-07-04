-- schema.sql — illustrative audit model for the monotone-narrowing gate.
-- Clean-room, vendor-neutral. No secrets. See DEFENSIVE-PUBLICATION.md §4.
--
-- One row per restricted agent run records the toolset that ACTUALLY reached the
-- SDK boundary (queryOpts.tools) plus the decision trail, so a reviewer can prove
-- after the fact that no mutating tool was ever available on a read-only channel.

CREATE SCHEMA IF NOT EXISTS agent;

-- The immutable floor and forbidden set recorded per run for tamper-evidence.
CREATE TABLE IF NOT EXISTS agent.restricted_run (
  id               TEXT PRIMARY KEY,
  session_id       TEXT NOT NULL,
  user_id          TEXT NOT NULL,               -- session owner (data isolation)
  channel          TEXT NOT NULL,               -- e.g. 'email-terminal'
  requested_tools  JSONB NOT NULL,              -- operator/config request (pre-narrow)
  floor_tools      JSONB NOT NULL,              -- immutable READONLY floor at run time
  narrowed_tools   JSONB NOT NULL,              -- requested ∩ floor (availability gate)
  disallowed_tools JSONB NOT NULL,              -- forbidden set handed to the SDK
  permission_mode  TEXT NOT NULL,               -- coerced mode (never 'acceptEdits')
  had_can_use_tool BOOLEAN NOT NULL DEFAULT TRUE,-- programmatic hard-deny installed?
  assert_result    TEXT NOT NULL,               -- 'ok' | 'empty-toolset' | 'forbidden-tool:*'
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Invariant guard at the storage layer: the coerced mode may never be the
  -- auto-accept-mutations mode on a restricted run (defense-in-depth).
  CONSTRAINT permission_mode_not_auto CHECK (permission_mode <> 'acceptEdits')
);

CREATE INDEX IF NOT EXISTS restricted_run_session_idx ON agent.restricted_run (session_id);
CREATE INDEX IF NOT EXISTS restricted_run_user_idx    ON agent.restricted_run (user_id);

-- One row per tool-invocation DECISION taken by the hard-deny closure, so the
-- default-closed behavior is provable per call.
CREATE TABLE IF NOT EXISTS agent.tool_decision (
  id          BIGSERIAL PRIMARY KEY,
  run_id      TEXT NOT NULL REFERENCES agent.restricted_run(id),
  tool_name   TEXT NOT NULL,
  behavior    TEXT NOT NULL CHECK (behavior IN ('allow', 'deny')),
  reason      TEXT,                              -- e.g. 'read-only channel'
  decided_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tool_decision_run_idx ON agent.tool_decision (run_id);
