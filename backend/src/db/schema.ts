import { db } from './adapter';

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER',
  telegram_chat_id TEXT,
  telegram_username TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_alert_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  notify_goal INTEGER NOT NULL DEFAULT 1,
  notify_kickoff INTEGER NOT NULL DEFAULT 1,
  notify_red_card INTEGER NOT NULL DEFAULT 1,
  notify_halftime INTEGER NOT NULL DEFAULT 1,
  notify_fulltime INTEGER NOT NULL DEFAULT 1,
  push_enabled INTEGER NOT NULL DEFAULT 1,
  telegram_enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS telegram_link_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leagues (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  country TEXT NOT NULL,
  logo_url TEXT,
  espn_slug TEXT NOT NULL,
  api_football_id INTEGER,
  default_broadcast_pe TEXT NOT NULL,
  default_broadcast_notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  badge_color TEXT,
  logo_url TEXT,
  league_id TEXT REFERENCES leagues(id),
  external_espn_id TEXT,
  external_api_football_id INTEGER
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  league_id TEXT NOT NULL REFERENCES leagues(id),
  home_team_id TEXT NOT NULL REFERENCES teams(id),
  away_team_id TEXT NOT NULL REFERENCES teams(id),
  status TEXT NOT NULL,
  minute INTEGER,
  home_score INTEGER NOT NULL DEFAULT 0,
  away_score INTEGER NOT NULL DEFAULT 0,
  kickoff_at TEXT NOT NULL,
  venue TEXT,
  broadcast_pe TEXT,
  official_stream_url TEXT,
  official_stream_label TEXT,
  last_synced_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS match_events (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  event_key TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL,
  team_side TEXT,
  player_name TEXT,
  assist_name TEXT,
  minute INTEGER,
  detail TEXT,
  score_snapshot TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_favorite_leagues (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  league_id TEXT NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, league_id)
);

CREATE TABLE IF NOT EXISTS user_favorite_teams (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, team_id)
);

CREATE TABLE IF NOT EXISTS user_followed_matches (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, match_id)
);

CREATE TABLE IF NOT EXISTS notifications_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES match_events(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TEXT,
  push_sent INTEGER NOT NULL DEFAULT 0,
  telegram_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, event_id)
);

CREATE TABLE IF NOT EXISTS app_migrations (
  key TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_reset_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  channel TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);
CREATE INDEX IF NOT EXISTS idx_matches_league ON matches(league_id);
CREATE INDEX IF NOT EXISTS idx_matches_kickoff ON matches(kickoff_at);
CREATE INDEX IF NOT EXISTS idx_match_events_match ON match_events(match_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications_log(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_codes(user_id);
`;

async function ensureColumn(table: string, column: string, definition: string): Promise<void> {
  if (db.isPostgres) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${definition}`);
    return;
  }
  try {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.toLowerCase().includes('duplicate column')) {
      throw err;
    }
  }
}

export async function initSchema(): Promise<void> {
  await db.exec(SCHEMA_SQL);

  // Migraciones idempotentes Fase 4 (SQLite + PostgreSQL)
  await ensureColumn('matches', 'display_clock', 'TEXT');
  await ensureColumn('user_alert_preferences', 'notify_prematch', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('user_alert_preferences', 'notify_var', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('user_alert_preferences', 'quiet_hours_start', 'TEXT');
  await ensureColumn('user_alert_preferences', 'quiet_hours_end', 'TEXT');
  await ensureColumn('user_alert_preferences', 'muted_until', 'TEXT');
  await ensureColumn('users', 'onboarding_completed', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('leagues', 'sort_order', 'INTEGER NOT NULL DEFAULT 100');
  await ensureColumn('leagues', 'has_standings', 'INTEGER NOT NULL DEFAULT 1');

  // Migración única para limpiar simulaciones anteriores en producción y local
  const purgeKey = 'purge_simulator_matches_2026_12';
  const alreadyPurged = await db.queryOne<{ key: string }>(
    'SELECT key FROM app_migrations WHERE key = $1',
    [purgeKey]
  );
  if (!alreadyPurged) {
    const res = await db.execute(`DELETE FROM matches WHERE provider = 'SIMULATOR'`);
    await db.execute(
      'INSERT INTO app_migrations (key, applied_at) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
      [purgeKey, new Date().toISOString()]
    );
    console.log(`[Migration] ${purgeKey}: ${res.changes} simulación(es) eliminada(s).`);
  }

  // Migración única para limpiar goles duplicados por corrección de minuto/goleador en ESPN
  const dedupeGoalsKey = 'dedupe_goal_events_2026_12';
  const alreadyDeduped = await db.queryOne<{ key: string }>(
    'SELECT key FROM app_migrations WHERE key = $1',
    [dedupeGoalsKey]
  );
  if (!alreadyDeduped) {
    const goals = await db.query<{
      id: string;
      match_id: string;
      team_side: string | null;
      score_snapshot: string | null;
      created_at: string;
    }>(
      `SELECT id, match_id, team_side, score_snapshot, created_at
       FROM match_events
       WHERE type = 'GOL' AND team_side IS NOT NULL AND score_snapshot IS NOT NULL`
    );

    const byKey = new Map<string, typeof goals>();
    for (const g of goals) {
      const k = `${g.match_id}|${g.team_side}|${g.score_snapshot}`;
      const list = byKey.get(k);
      if (list) list.push(g);
      else byKey.set(k, [g]);
    }

    let removed = 0;
    for (const list of byKey.values()) {
      if (list.length <= 1) continue;
      list.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      // Conservar la fila más reciente (corrección oficial de ESPN) y borrar las sobrantes
      for (let i = 1; i < list.length; i += 1) {
        await db.execute('DELETE FROM match_events WHERE id = $1', [list[i].id]);
        removed += 1;
      }
    }

    await db.execute(
      'INSERT INTO app_migrations (key, applied_at) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
      [dedupeGoalsKey, new Date().toISOString()]
    );
    console.log(`[Migration] ${dedupeGoalsKey}: ${removed} gol(es) duplicado(s) eliminado(s).`);
  }
}
