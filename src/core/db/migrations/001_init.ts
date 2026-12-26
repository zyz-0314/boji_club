import type { Migration } from './types';

const RACE_TYPES = [
  ['running', 'track_800m', '800 米', '800 m', 10],
  ['running', 'track_1500m', '1500 米', '1500 m', 20],
  ['running', 'track_3000m', '3000 米', '3000 m', 30],
  ['running', 'road_5k', '5 公里', '5 km', 40],
  ['running', 'road_10k', '10 公里', '10 km', 50],
  ['running', 'half_marathon', '半程马拉松', 'Half Marathon', 60],
  ['running', 'marathon', '全程马拉松', 'Marathon', 70],
  ['running', 'ultra', '超级马拉松', 'Ultra Marathon', 80],
  ['running', 'cross_country', '越野跑', 'Trail / Cross Country', 90],
  ['running', 'other', '其他', 'Other', 999],
  ['football', 'football_5v5', '五人制', '5-a-side', 10],
  ['football', 'football_9v9', '九人制', '9-a-side', 20],
  ['football', 'football_8v8', '八人制', '8-a-side', 30],
  ['football', 'football_11v11', '十一人制', '11-a-side', 40],
  ['football', 'futsal', '室内五人制', 'Futsal', 50],
  ['football', 'other', '其他', 'Other', 999],
] as const;

function seedRaceTypes(): string {
  const values = RACE_TYPES.map(
    ([sport, key, zh, en, order]) =>
      `('${sport}', '${key}', '${zh}', '${en}', ${order}, 1, 0, NULL, NULL, 0, '1970-01-01T00:00:00.000Z', 'seed', 0)`,
  ).join(',\n    ');
  return `INSERT OR IGNORE INTO race_type_options
    (sport, key, label_zh, label_en, default_order, builtin, use_count, last_used_at, manual_order, hidden, updated_at, device_id, sync_dirty)
  VALUES
    ${values}`;
}

export const initMigration: Migration = {
  version: 1,
  name: 'init',
  statements: [
    `CREATE TABLE activities (
      id                    TEXT PRIMARY KEY,
      kind                  TEXT NOT NULL CHECK (kind IN ('training','race')),
      sport                 TEXT NOT NULL,
      race_type             TEXT,
      race_type_label       TEXT,
      title                 TEXT,
      start_at              TEXT NOT NULL,
      end_at                TEXT,
      duration_sec          INTEGER NOT NULL,
      moving_sec            INTEGER,
      timezone              TEXT NOT NULL,
      source                TEXT NOT NULL,
      source_id             TEXT,
      source_meta_json      TEXT,
      indoor                INTEGER,
      location_name         TEXT,
      distance_m            REAL,
      metrics_json          TEXT NOT NULL,
      perceived_exertion    INTEGER,
      performance_rating    INTEGER,
      fatigue_level         INTEGER,
      feeling               TEXT,
      notes                 TEXT,
      tags_json             TEXT NOT NULL DEFAULT '[]',
      improvement_areas_json TEXT NOT NULL DEFAULT '[]',
      gear_ids_json         TEXT NOT NULL DEFAULT '[]',
      sport_data_json       TEXT NOT NULL,
      race_json             TEXT,
      plan_session_id       TEXT,
      plan_snapshot_json    TEXT,
      created_at            TEXT NOT NULL,
      updated_at            TEXT NOT NULL,
      deleted_at            TEXT,
      device_id             TEXT NOT NULL,
      sync_dirty            INTEGER NOT NULL DEFAULT 1,
      schema_version        INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE INDEX idx_activities_start ON activities(start_at DESC)`,
    `CREATE INDEX idx_activities_sport_start ON activities(sport, start_at DESC)`,
    `CREATE INDEX idx_activities_kind_start ON activities(kind, start_at DESC)`,
    `CREATE INDEX idx_activities_race_type ON activities(race_type) WHERE race_type IS NOT NULL`,
    `CREATE INDEX idx_activities_plan_session ON activities(plan_session_id)`,
    `CREATE UNIQUE INDEX idx_activities_source ON activities(source, source_id)
      WHERE source_id IS NOT NULL AND deleted_at IS NULL`,
    `CREATE TABLE activity_samples (
      activity_id   TEXT PRIMARY KEY REFERENCES activities(id) ON DELETE CASCADE,
      sample_sec    INTEGER NOT NULL DEFAULT 5,
      data_json     TEXT NOT NULL
    )`,
    `CREATE TABLE plans (
      id                      TEXT PRIMARY KEY,
      title                   TEXT NOT NULL,
      goal_type               TEXT NOT NULL,
      goal_description        TEXT,
      target_race_activity_id TEXT,
      start_date              TEXT NOT NULL,
      end_date                TEXT NOT NULL,
      style                   TEXT NOT NULL,
      source                  TEXT NOT NULL,
      status                  TEXT NOT NULL,
      notes                   TEXT,
      created_at              TEXT NOT NULL,
      updated_at              TEXT NOT NULL,
      deleted_at              TEXT,
      device_id               TEXT NOT NULL,
      sync_dirty              INTEGER NOT NULL DEFAULT 1,
      schema_version          INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE INDEX idx_plans_status_start ON plans(status, start_date DESC)`,
    `CREATE TABLE plan_sessions (
      id                TEXT PRIMARY KEY,
      plan_id           TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
      date              TEXT NOT NULL,
      sort_order        INTEGER NOT NULL DEFAULT 0,
      sport             TEXT NOT NULL,
      session_type      TEXT NOT NULL,
      title             TEXT NOT NULL,
      description       TEXT,
      target_json       TEXT,
      items_json        TEXT,
      ai_rationale      TEXT,
      status            TEXT NOT NULL DEFAULT 'planned',
      activity_id       TEXT,
      rescheduled_from  TEXT,
      created_at        TEXT NOT NULL,
      updated_at        TEXT NOT NULL
    )`,
    `CREATE INDEX idx_sessions_plan_date ON plan_sessions(plan_id, date)`,
    `CREATE INDEX idx_sessions_date ON plan_sessions(date)`,
    `CREATE INDEX idx_sessions_activity ON plan_sessions(activity_id)`,
    `CREATE TABLE race_type_options (
      sport         TEXT NOT NULL,
      key           TEXT NOT NULL,
      label_zh      TEXT,
      label_en      TEXT,
      default_order INTEGER NOT NULL,
      builtin       INTEGER NOT NULL DEFAULT 1,
      use_count     INTEGER NOT NULL DEFAULT 0,
      last_used_at  TEXT,
      manual_order  INTEGER,
      hidden        INTEGER NOT NULL DEFAULT 0,
      updated_at    TEXT NOT NULL,
      device_id     TEXT NOT NULL,
      sync_dirty    INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (sport, key)
    )`,
    seedRaceTypes(),
    `CREATE TABLE gear_items (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      sport       TEXT NOT NULL,
      distance_m  REAL NOT NULL DEFAULT 0,
      retired_at  TEXT,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      device_id   TEXT NOT NULL,
      sync_dirty  INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE athlete_profile (
      id            TEXT PRIMARY KEY,
      profile_json  TEXT NOT NULL,
      coach_json    TEXT NOT NULL,
      updated_at    TEXT NOT NULL,
      device_id     TEXT NOT NULL,
      sync_dirty    INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE chat_threads (
      id          TEXT PRIMARY KEY,
      title       TEXT NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL
    )`,
    `CREATE TABLE chat_messages (
      id          TEXT PRIMARY KEY,
      thread_id   TEXT NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
      role        TEXT NOT NULL CHECK (role IN ('user','assistant','tool')),
      content     TEXT NOT NULL,
      created_at  TEXT NOT NULL
    )`,
    `CREATE INDEX idx_chat_messages_thread ON chat_messages(thread_id, created_at)`,
    `CREATE TABLE sync_state (
      key   TEXT PRIMARY KEY,
      value TEXT
    )`,
  ],
};
