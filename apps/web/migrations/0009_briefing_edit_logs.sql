-- 0009_briefing_edit_logs.sql
-- Records structured Before -> After diffs whenever the operator edits a briefing inline,
-- feeding real-time writing style preferences into the AI draft pipeline via /api/ingest/state.

CREATE TABLE IF NOT EXISTS briefing_edit_logs (
  id TEXT PRIMARY KEY,
  briefing_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  changed_fields_json TEXT NOT NULL DEFAULT '[]',
  diffs_json TEXT NOT NULL DEFAULT '[]',
  edit_reason TEXT NOT NULL DEFAULT '',
  learn_style INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (briefing_id) REFERENCES briefings(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_briefing_edit_logs_learn_created
  ON briefing_edit_logs(learn_style, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_briefing_edit_logs_briefing
  ON briefing_edit_logs(briefing_id, created_at DESC);
