import { env } from '../config/env';
import { LEAGUES_CATALOG, TEAMS_CATALOG } from '../config/leaguesCatalog';
import { db } from './adapter';

export async function runSeed(): Promise<void> {
  for (const league of LEAGUES_CATALOG) {
    await db.execute(
      `INSERT INTO leagues (
         id, name, region, country, espn_slug, api_football_id,
         default_broadcast_pe, default_broadcast_notes, sort_order, has_standings, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         region = EXCLUDED.region,
         country = EXCLUDED.country,
         espn_slug = EXCLUDED.espn_slug,
         api_football_id = EXCLUDED.api_football_id,
         default_broadcast_pe = EXCLUDED.default_broadcast_pe,
         default_broadcast_notes = EXCLUDED.default_broadcast_notes,
         sort_order = EXCLUDED.sort_order,
         has_standings = EXCLUDED.has_standings,
         is_active = 1`,
      [
        league.id,
        league.name,
        league.region,
        league.country,
        league.espnSlug,
        league.apiFootballId,
        league.defaultBroadcastPe,
        league.defaultBroadcastNotes,
        league.sortOrder,
        league.hasStandings === false ? 0 : 1,
      ]
    );
  }

  for (const team of TEAMS_CATALOG) {
    await db.execute(
      `INSERT INTO teams (id, name, short_name, badge_color, league_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [team.id, team.name, team.shortName, team.badgeColor, team.leagueId]
    );
  }

  if (!env.seedDemoMatches) {
    console.log('[Seed] Catálogo de ligas y equipos listo (partidos demo omitidos en producción).');
    return;
  }

  const countRow = await db.queryOne<{ total: number | string }>('SELECT COUNT(*) as total FROM matches');
  const existingMatches = Number(countRow?.total ?? 0);

  if (existingMatches > 0) {
    return;
  }

  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  // 1. Partido En Vivo demo: Clásico Peruano
  const liveMatchId = 'match-demo-clasico-pe';
  await db.execute(
    `INSERT INTO matches (
      id, provider, league_id, home_team_id, away_team_id, status, minute,
      home_score, away_score, kickoff_at, venue, broadcast_pe, last_synced_at
    ) VALUES ($1, 'SIMULATOR', $2, $3, $4, 'LIVE', 58, 1, 1, $5, $6, $7, $8)`,
    [
      liveMatchId,
      'per.1',
      'team-alianza',
      'team-universitario',
      iso(-65 * 60 * 1000),
      'Estadio Alejandro Villanueva, Lima',
      'L1MAX / Liga 1 Play',
      iso(0),
    ]
  );

  const initialEvents = [
    {
      id: 'evt-demo-1',
      key: `${liveMatchId}:INICIO:1:NONE:inicio`,
      type: 'INICIO',
      teamSide: null,
      playerName: null,
      assistName: null,
      minute: 1,
      detail: 'Pitazo inicial en Matute',
      scoreSnapshot: '0-0',
      offsetMs: -65 * 60 * 1000,
    },
    {
      id: 'evt-demo-2',
      key: `${liveMatchId}:GOL:19:HOME:paolo-guerrero`,
      type: 'GOL',
      teamSide: 'HOME',
      playerName: 'Paolo Guerrero',
      assistName: 'Hernán Barcos',
      minute: 19,
      detail: 'Definición cruzada dentro del área',
      scoreSnapshot: '1-0',
      offsetMs: -46 * 60 * 1000,
    },
    {
      id: 'evt-demo-3',
      key: `${liveMatchId}:GOL:38:AWAY:alex-valera`,
      type: 'GOL',
      teamSide: 'AWAY',
      playerName: 'Álex Valera',
      assistName: 'Edison Flores',
      minute: 38,
      detail: 'Cabezazo al segundo palo',
      scoreSnapshot: '1-1',
      offsetMs: -27 * 60 * 1000,
    },
    {
      id: 'evt-demo-4',
      key: `${liveMatchId}:MEDIO_TIEMPO:45:NONE:ht`,
      type: 'MEDIO_TIEMPO',
      teamSide: null,
      playerName: null,
      assistName: null,
      minute: 45,
      detail: 'Descanso en el Clásico Peruano',
      scoreSnapshot: '1-1',
      offsetMs: -18 * 60 * 1000,
    },
  ];

  for (const evt of initialEvents) {
    await db.execute(
      `INSERT INTO match_events (
        id, match_id, event_key, type, team_side, player_name, assist_name, minute, detail, score_snapshot, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (event_key) DO NOTHING`,
      [
        evt.id,
        liveMatchId,
        evt.key,
        evt.type,
        evt.teamSide,
        evt.playerName,
        evt.assistName,
        evt.minute,
        evt.detail,
        evt.scoreSnapshot,
        iso(evt.offsetMs),
      ]
    );
  }

  // 2. Próximo (+2h): UEFA Champions League
  await db.execute(
    `INSERT INTO matches (
      id, provider, league_id, home_team_id, away_team_id, status, minute,
      home_score, away_score, kickoff_at, venue, broadcast_pe, last_synced_at
    ) VALUES ($1, 'SIMULATOR', $2, $3, $4, 'SCHEDULED', NULL, 0, 0, $5, $6, $7, $8)`,
    [
      'match-demo-ucl-rma-mci',
      'uefa.champions',
      'team-real-madrid',
      'team-man-city',
      iso(2 * 60 * 60 * 1000),
      'Estadio Santiago Bernabéu, Madrid',
      'ESPN / Disney+',
      iso(0),
    ]
  );

  // 3. Próximo (+4h): Eliminatorias Sudamericanas
  await db.execute(
    `INSERT INTO matches (
      id, provider, league_id, home_team_id, away_team_id, status, minute,
      home_score, away_score, kickoff_at, venue, broadcast_pe, last_synced_at
    ) VALUES ($1, 'SIMULATOR', $2, $3, $4, 'SCHEDULED', NULL, 0, 0, $5, $6, $7, $8)`,
    [
      'match-demo-elim-per-col',
      'fifa.worldq.conmebol',
      'team-peru',
      'team-colombia',
      iso(4 * 60 * 60 * 1000),
      'Estadio Nacional, Lima',
      'Movistar Deportes / América TV / ATV',
      iso(0),
    ]
  );

  console.log('[Seed] Catálogo de ligas, equipos y 3 partidos demo iniciales listos.');
}
