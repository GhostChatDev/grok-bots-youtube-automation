-- SQLite extension for UGC pipeline: avatar identity, trend queue, video render job, publish job.
-- Keeps existing tables intact; adds only new ones.
CREATE TABLE IF NOT EXISTS avatar_identity (
  user_id TEXT PRIMARY KEY,
  persona_name TEXT NOT NULL DEFAULT 'Jordan',
  hair_style TEXT,
  age_description TEXT,
  outfit_tags TEXT, -- stored as JSON array
  motion_expressiveness TEXT DEFAULT 'medium',
  voice_notes TEXT,
  reference_photo_url TEXT,
  safe_zone_preference TEXT DEFAULT '9:16 with top hook zone and bottom subtitle-safe zone',
  disclosure_note TEXT DEFAULT 'AI-generated avatar. Human-edited script. Verified product claims only.',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_avatar_user ON avatar_identity(user_id);

CREATE TABLE IF NOT EXISTS trend_research_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  query TEXT NOT NULL,
  ranked_topics_json TEXT,
  source_verification_json TEXT,
  status TEXT DEFAULT 'pending', -- pending / fetched / used / stale
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS video_render_job (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL,
  adapter_name TEXT,
  provider_model TEXT,
  status TEXT DEFAULT 'pending', -- pending / completed / failed / blocked
  request_payload_json TEXT,
  response_video_url TEXT,
  duration_sec INTEGER,
  cost_ticks INTEGER DEFAULT 0,
  disclosure_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_video_project ON video_render_job(project_id);

CREATE TABLE IF NOT EXISTS publish_job (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL,
  platform TEXT NOT NULL, -- youtube / instagram / tiktok / all
  destination_json TEXT,
  scheduled_at TEXT,
  posted_at TEXT,
  platform_video_id TEXT,
  platform_post_url TEXT,
  status TEXT DEFAULT 'not_started', -- not_started / posted / failed / blocked
  approval_reference_text TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_publish_project ON publish_job(project_id);
