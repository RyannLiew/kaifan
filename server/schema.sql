-- 开饭 · 广州本地生活数据库
-- SQLite 3，零外部依赖。由 server/manage.py 初始化与更新种子数据。

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS groups (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  emoji TEXT,
  intro TEXT,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS areas (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  district TEXT,
  metro TEXT,
  lat REAL,
  lng REAL,
  price_level INTEGER NOT NULL DEFAULT 2,
  intro TEXT,
  good_for TEXT NOT NULL DEFAULT '[]',
  sources TEXT NOT NULL DEFAULT '[]',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS area_groups (
  area_slug TEXT NOT NULL REFERENCES areas(slug) ON DELETE CASCADE,
  group_key TEXT NOT NULL REFERENCES groups(key),
  PRIMARY KEY (area_slug, group_key)
);

CREATE TABLE IF NOT EXISTS venues (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  group_key TEXT NOT NULL REFERENCES groups(key),
  cuisine_label TEXT,
  area_slug TEXT NOT NULL REFERENCES areas(slug),
  district TEXT,
  address TEXT,
  metro TEXT,
  price_min INTEGER,
  price_max INTEGER,
  meals TEXT NOT NULL DEFAULT '[]',
  good_for TEXT NOT NULL DEFAULT '[]',
  must_try TEXT NOT NULL DEFAULT '[]',
  source_url TEXT,
  confidence TEXT NOT NULL DEFAULT 'medium',
  note TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  venue TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  time_note TEXT,
  description TEXT,
  source_url TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS dishes (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL,
  icon TEXT,
  kind TEXT,
  area TEXT,
  group_key TEXT NOT NULL,
  daily_score INTEGER NOT NULL DEFAULT 0,
  price_tier INTEGER NOT NULL DEFAULT 2,
  meals TEXT NOT NULL DEFAULT '[]',
  flags TEXT NOT NULL DEFAULT '[]',
  intro TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('dish','venue','area')),
  ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, ref)
);

CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dish_id INTEGER,
  dish_name TEXT,
  venue_slug TEXT,
  area_slug TEXT,
  source TEXT,
  rating INTEGER,
  rated_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS preferences (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  default_area TEXT NOT NULL DEFAULT '',
  default_meal TEXT NOT NULL DEFAULT 'dinner',
  default_party TEXT NOT NULL DEFAULT 'any',
  default_people INTEGER NOT NULL DEFAULT 1,
  default_mood TEXT NOT NULL DEFAULT 'all',
  default_budget INTEGER NOT NULL DEFAULT 9,
  default_diets TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL,
  target_ref TEXT NOT NULL,
  message TEXT NOT NULL,
  contact TEXT,
  user_id INTEGER,
  ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS decision_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dish_id INTEGER,
  area_slug TEXT,
  group_key TEXT,
  meal TEXT,
  mood TEXT,
  budget INTEGER,
  party TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bucket TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_venues_area ON venues(area_slug);
CREATE INDEX IF NOT EXISTS idx_venues_group ON venues(group_key);
CREATE INDEX IF NOT EXISTS idx_dishes_daily ON dishes(daily_score);
CREATE INDEX IF NOT EXISTS idx_history_user ON history(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_rate_bucket ON rate_events(bucket, ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_events_dates ON events(start_date, end_date);
