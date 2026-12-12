-- 0015_briefing_parent_followup.sql
-- Support standalone follow-up briefings linked to a parent briefing so follow-ups appear
-- both in the public feed / standalone URL and inside the parent's "이어지는 글" timeline.

ALTER TABLE briefings
  ADD COLUMN parent_briefing_id TEXT REFERENCES briefings(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_briefings_parent_pub
  ON briefings(parent_briefing_id, status, published_at ASC);
