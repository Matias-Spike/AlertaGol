import { Router } from 'express';
import { db } from '../db/adapter';
import { optionalAuth } from '../middleware/auth';
import { getMatchSummary } from '../services/espnDetailsService';
import { normalizeSearchText } from '../services/teamResolver';

const router = Router();

interface MatchRow {
  id: string;
  provider: string;
  league_id: string;
  league_name: string;
  league_region: string;
  league_has_standings: number | null;
  default_broadcast_pe: string;
  default_broadcast_notes: string | null;
  home_team_id: string;
  home_team_name: string;
  home_team_short: string;
  home_team_color: string | null;
  home_team_logo: string | null;
  away_team_id: string;
  away_team_name: string;
  away_team_short: string;
  away_team_color: string | null;
  away_team_logo: string | null;
  status: string;
  minute: number | null;
  display_clock: string | null;
  home_score: number;
  away_score: number;
  kickoff_at: string;
  venue: string | null;
  broadcast_pe: string | null;
  official_stream_url: string | null;
  official_stream_label: string | null;
  last_synced_at: string;
}

function mapMatchRow(
  r: MatchRow,
  userSets?: { leagueIds: Set<string>; teamIds: Set<string>; matchIds: Set<string> }
) {
  const isFollowed = userSets ? userSets.matchIds.has(r.id) : false;
  const isFavoriteMatch = userSets
    ? isFollowed ||
      userSets.leagueIds.has(r.league_id) ||
      userSets.teamIds.has(r.home_team_id) ||
      userSets.teamIds.has(r.away_team_id)
    : false;

  const channelPe = r.broadcast_pe || r.default_broadcast_pe;

  return {
    id: r.id,
    provider: r.provider,
    league: {
      id: r.league_id,
      name: r.league_name,
      region: r.league_region,
      hasStandings: Number(r.league_has_standings ?? 1) === 1,
    },
    homeTeam: {
      id: r.home_team_id,
      name: r.home_team_name,
      shortName: r.home_team_short,
      badgeColor: r.home_team_color || '#334155',
      logoUrl: r.home_team_logo,
    },
    awayTeam: {
      id: r.away_team_id,
      name: r.away_team_name,
      shortName: r.away_team_short,
      badgeColor: r.away_team_color || '#334155',
      logoUrl: r.away_team_logo,
    },
    status: r.status,
    minute: r.minute,
    displayClock: r.display_clock,
    homeScore: Number(r.home_score),
    awayScore: Number(r.away_score),
    kickoffAt: r.kickoff_at,
    venue: r.venue,
    broadcast: {
      channelPe,
      notes: r.default_broadcast_notes,
      isLeagueDefault: !r.broadcast_pe,
      officialStreamUrl: r.official_stream_url,
      officialStreamLabel: r.official_stream_label,
    },
    isFollowed,
    isFavoriteMatch,
    lastSyncedAt: r.last_synced_at,
  };
}

const MATCH_SELECT = `
  SELECT
    m.id, m.provider, m.league_id,
    l.name AS league_name, l.region AS league_region, l.has_standings AS league_has_standings,
    l.default_broadcast_pe, l.default_broadcast_notes,
    m.home_team_id, ht.name AS home_team_name, ht.short_name AS home_team_short,
    ht.badge_color AS home_team_color, ht.logo_url AS home_team_logo,
    m.away_team_id, at.name AS away_team_name, at.short_name AS away_team_short,
    at.badge_color AS away_team_color, at.logo_url AS away_team_logo,
    m.status, m.minute, m.display_clock, m.home_score, m.away_score,
    m.kickoff_at, m.venue, m.broadcast_pe,
    m.official_stream_url, m.official_stream_label, m.last_synced_at
  FROM matches m
  JOIN leagues l ON l.id = m.league_id
  JOIN teams ht ON ht.id = m.home_team_id
  JOIN teams at ON at.id = m.away_team_id
`;

async function loadUserSets(userId?: string) {
  if (!userId) return undefined;
  const [leagues, teams, matches] = await Promise.all([
    db.query<{ league_id: string }>('SELECT league_id FROM user_favorite_leagues WHERE user_id = $1', [userId]),
    db.query<{ team_id: string }>('SELECT team_id FROM user_favorite_teams WHERE user_id = $1', [userId]),
    db.query<{ match_id: string }>('SELECT match_id FROM user_followed_matches WHERE user_id = $1', [userId]),
  ]);
  return {
    leagueIds: new Set(leagues.map((r) => r.league_id)),
    teamIds: new Set(teams.map((r) => r.team_id)),
    matchIds: new Set(matches.map((r) => r.match_id)),
  };
}

router.get('/', optionalAuth, async (req, res) => {
  const tab = typeof req.query.tab === 'string' ? req.query.tab : 'all';
  const region = typeof req.query.region === 'string' ? req.query.region : '';
  const leagueId = typeof req.query.leagueId === 'string' ? req.query.leagueId : '';
  const teamId = typeof req.query.teamId === 'string' ? req.query.teamId.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (tab === 'live') {
    conditions.push(`m.status IN ('LIVE', 'HALFTIME')`);
  } else if (tab === 'upcoming') {
    conditions.push(`m.status IN ('SCHEDULED', 'FINISHED', 'POSTPONED')`);
  } else if (tab === 'scheduled') {
    conditions.push(`m.status = 'SCHEDULED'`);
  } else if (tab === 'finished') {
    conditions.push(`m.status IN ('FINISHED', 'POSTPONED')`);
  }

  if (region && region !== 'ALL') {
    params.push(region);
    conditions.push(`l.region = $${params.length}`);
  }
  if (leagueId) {
    params.push(leagueId);
    conditions.push(`m.league_id = $${params.length}`);
  }
  if (teamId) {
    params.push(teamId);
    const p1 = params.length;
    params.push(teamId);
    const p2 = params.length;
    conditions.push(`(m.home_team_id = $${p1} OR m.away_team_id = $${p2})`);
  }

  const orderClause =
    tab === 'finished'
      ? `ORDER BY m.kickoff_at DESC, COALESCE(l.sort_order, 100) ASC`
      : `ORDER BY
       CASE m.status
         WHEN 'LIVE' THEN 1
         WHEN 'HALFTIME' THEN 2
         WHEN 'SCHEDULED' THEN 3
         ELSE 4
       END,
       COALESCE(l.sort_order, 100) ASC,
       CASE WHEN m.status = 'FINISHED' THEN m.kickoff_at ELSE '' END DESC,
       m.kickoff_at ASC`;

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.query<MatchRow>(
    `${MATCH_SELECT} ${where} ${orderClause}`,
    params
  );

  const needle = normalizeSearchText(q);
  const needleCompact = needle.replace(/\s+/g, '');
  const filteredRows = needle
    ? rows.filter((r) => {
        const haystack = normalizeSearchText(
          `${r.home_team_name} ${r.away_team_name} ${r.league_name}`
        );
        return (
          haystack.includes(needle) ||
          haystack.replace(/\s+/g, '').includes(needleCompact)
        );
      })
    : rows;

  const userSets = await loadUserSets(req.user?.id);
  let mapped = filteredRows.map((r) => mapMatchRow(r, userSets));

  if (tab === 'favorites') {
    mapped = mapped.filter((m) => m.isFavoriteMatch);
  }

  res.json({ matches: mapped });
});

router.get('/:id/summary', async (req, res) => {
  const row = await db.queryOne<{
    id: string;
    status: string;
    espn_slug: string;
  }>(
    `SELECT m.id, m.status, l.espn_slug
     FROM matches m
     JOIN leagues l ON l.id = m.league_id
     WHERE m.id = $1`,
    [req.params.id]
  );
  if (!row) {
    res.status(404).json({ error: 'Partido no encontrado.' });
    return;
  }

  const isLive = row.status === 'LIVE' || row.status === 'HALFTIME';
  const summary = await getMatchSummary(row.id, row.espn_slug, isLive);
  res.json(summary);
});

router.get('/:id', optionalAuth, async (req, res) => {
  const row = await db.queryOne<MatchRow>(`${MATCH_SELECT} WHERE m.id = $1`, [req.params.id]);
  if (!row) {
    res.status(404).json({ error: 'Partido no encontrado.' });
    return;
  }

  const events = await db.query<{
    id: string;
    match_id: string;
    type: string;
    team_side: string | null;
    player_name: string | null;
    assist_name: string | null;
    minute: number | null;
    detail: string | null;
    score_snapshot: string | null;
    created_at: string;
  }>(
    `SELECT id, match_id, type, team_side, player_name, assist_name, minute, detail, score_snapshot, created_at
     FROM match_events
     WHERE match_id = $1
     ORDER BY COALESCE(minute, 0) DESC, created_at DESC`,
    [row.id]
  );

  const userSets = await loadUserSets(req.user?.id);

  res.json({
    match: mapMatchRow(row, userSets),
    events: events.map((e) => ({
      id: e.id,
      matchId: e.match_id,
      type: e.type,
      teamSide: e.team_side,
      playerName: e.player_name,
      assistName: e.assist_name,
      minute: e.minute,
      detail: e.detail,
      scoreSnapshot: e.score_snapshot,
      createdAt: e.created_at,
    })),
  });
});

export default router;
