import { Router } from 'express';
import { db } from '../db/adapter';
import { getLeagueLeaders, getLeagueStandings } from '../services/espnDetailsService';
import { normalizeSearchText } from '../services/teamResolver';

const router = Router();

router.get('/leagues', async (_req, res) => {
  const rows = await db.query<{
    id: string;
    name: string;
    region: string;
    country: string;
    logo_url: string | null;
    default_broadcast_pe: string;
    default_broadcast_notes: string | null;
    sort_order: number | null;
    has_standings: number | null;
  }>(
    `SELECT id, name, region, country, logo_url, default_broadcast_pe, default_broadcast_notes, sort_order, has_standings
     FROM leagues
     WHERE is_active = 1
     ORDER BY COALESCE(sort_order, 100) ASC, name ASC`
  );

  res.json({
    leagues: rows.map((r) => ({
      id: r.id,
      name: r.name,
      region: r.region,
      country: r.country,
      logoUrl: r.logo_url,
      defaultBroadcastPe: r.default_broadcast_pe,
      defaultBroadcastNotes: r.default_broadcast_notes,
      sortOrder: Number(r.sort_order ?? 100),
      hasStandings: Number(r.has_standings ?? 1) === 1,
    })),
  });
});

router.get('/leagues/:leagueId/standings', async (req, res) => {
  const data = await getLeagueStandings(req.params.leagueId);
  res.json(data);
});

router.get('/leagues/:leagueId/leaders', async (req, res) => {
  const data = await getLeagueLeaders(req.params.leagueId);
  res.json(data);
});

router.get('/teams/:teamId', async (req, res) => {
  const row = await db.queryOne<{
    id: string;
    name: string;
    short_name: string;
    badge_color: string | null;
    logo_url: string | null;
    league_id: string | null;
    league_name: string | null;
    region: string | null;
  }>(
    `SELECT t.id, t.name, t.short_name, t.badge_color, t.logo_url, t.league_id, l.name AS league_name, l.region
     FROM teams t
     LEFT JOIN leagues l ON l.id = t.league_id
     WHERE t.id = $1`,
    [req.params.teamId]
  );

  if (!row) {
    res.status(404).json({ error: 'Equipo no encontrado.' });
    return;
  }

  res.json({
    team: {
      id: row.id,
      name: row.name,
      shortName: row.short_name,
      badgeColor: row.badge_color || '#10b981',
      logoUrl: row.logo_url,
      leagueId: row.league_id,
      leagueName: row.league_name,
      region: row.region,
    },
  });
});

router.get('/teams', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const leagueId = typeof req.query.leagueId === 'string' ? req.query.leagueId.trim() : '';

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (leagueId) {
    params.push(leagueId);
    conditions.push(`t.league_id = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.query<{
    id: string;
    name: string;
    short_name: string;
    badge_color: string | null;
    logo_url: string | null;
    league_id: string | null;
    league_name: string | null;
    region: string | null;
  }>(
    `SELECT t.id, t.name, t.short_name, t.badge_color, t.logo_url, t.league_id, l.name AS league_name, l.region
     FROM teams t
     LEFT JOIN leagues l ON l.id = t.league_id
     ${where}
     ORDER BY t.name ASC`,
    params
  );

  const needle = normalizeSearchText(q);
  const needleCompact = needle.replace(/\s+/g, '');
  const filtered = needle
    ? rows.filter((r) => {
        const haystack = normalizeSearchText(
          `${r.name} ${r.short_name} ${r.league_name || ''}`
        );
        return (
          haystack.includes(needle) ||
          haystack.replace(/\s+/g, '').includes(needleCompact)
        );
      })
    : rows;

  res.json({
    teams: filtered.map((r) => ({
      id: r.id,
      name: r.name,
      shortName: r.short_name,
      badgeColor: r.badge_color || '#10b981',
      logoUrl: r.logo_url,
      leagueId: r.league_id,
      leagueName: r.league_name,
      region: r.region,
    })),
  });
});

export default router;
