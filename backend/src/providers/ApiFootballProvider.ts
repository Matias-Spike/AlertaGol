import { env } from '../config/env';
import { LEAGUES_CATALOG } from '../config/leaguesCatalog';
import { MatchStatus, NormalizedEvent, NormalizedMatch, SportsDataProvider, TeamSide } from './types';

interface ApiFootballFixture {
  fixture: {
    id: number;
    date: string;
    venue?: { name?: string | null; city?: string | null };
    status?: { short?: string; elapsed?: number | null };
  };
  league: { id: number; name?: string };
  teams: {
    home: { id: number; name: string; logo?: string | null };
    away: { id: number; name: string; logo?: string | null };
  };
  goals: { home: number | null; away: number | null };
  events?: Array<{
    time?: { elapsed?: number | null; extra?: number | null };
    team?: { id?: number };
    player?: { name?: string | null };
    assist?: { name?: string | null };
    type?: string;
    detail?: string;
  }>;
}

const LEAGUE_BY_API_ID = new Map<number, string>();
for (const league of LEAGUES_CATALOG) {
  if (league.apiFootballId) {
    LEAGUE_BY_API_ID.set(league.apiFootballId, league.id);
  }
}

function slugPart(val: string | null | undefined): string {
  if (!val) return 'none';
  return (
    val
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'none'
  );
}

function mapStatus(shortCode?: string): MatchStatus {
  const s = (shortCode || '').toUpperCase();
  if (s === 'HT' || s === 'BT') return 'HALFTIME';
  if (s === '1H' || s === '2H' || s === 'ET' || s === 'P' || s === 'LIVE') return 'LIVE';
  if (s === 'FT' || s === 'AET' || s === 'PEN') return 'FINISHED';
  if (s === 'PST' || s === 'CANC' || s === 'ABD' || s === 'SUSP' || s === 'INT') return 'POSTPONED';
  return 'SCHEDULED';
}

function normalizeFixture(f: ApiFootballFixture, allowedLeagueIds: Set<string>): NormalizedMatch | null {
  const leagueId = LEAGUE_BY_API_ID.get(f.league.id);
  if (!leagueId || !allowedLeagueIds.has(leagueId)) return null;

  const status = mapStatus(f.fixture.status?.short);
  const homeScore = f.goals.home ?? 0;
  const awayScore = f.goals.away ?? 0;

  let runHome = 0;
  let runAway = 0;
  const events: NormalizedEvent[] = [];

  for (const e of f.events || []) {
    const teamSide: TeamSide =
      e.team?.id === f.teams.home.id ? 'HOME' : e.team?.id === f.teams.away.id ? 'AWAY' : null;
    const minute = e.time?.elapsed ?? null;
    const playerName = e.player?.name || null;
    const assistName = e.assist?.name || null;
    const typeUpper = (e.type || '').toUpperCase();
    const detailLower = (e.detail || '').toLowerCase();

    if (typeUpper === 'GOAL' && !detailLower.includes('missed penalty')) {
      if (teamSide === 'HOME') runHome += 1;
      else if (teamSide === 'AWAY') runAway += 1;

      events.push({
        eventKey: `apif:${f.fixture.id}:GOL:${minute ?? 0}:${teamSide ?? 'NONE'}:${slugPart(playerName)}`,
        type: 'GOL',
        teamSide,
        playerName,
        assistName,
        minute,
        detail: e.detail || 'Gol',
        scoreSnapshot: `${runHome}-${runAway}`,
      });
    } else if (typeUpper === 'CARD' && detailLower.includes('red')) {
      events.push({
        eventKey: `apif:${f.fixture.id}:RED:${minute ?? 0}:${teamSide ?? 'NONE'}:${slugPart(playerName)}`,
        type: 'TARJETA_ROJA',
        teamSide,
        playerName,
        minute,
        detail: 'Tarjeta roja',
        scoreSnapshot: `${runHome}-${runAway}`,
      });
    }
  }

  return {
    id: `apif:${f.fixture.id}`,
    provider: 'API_FOOTBALL',
    leagueId,
    homeTeam: {
      externalId: String(f.teams.home.id),
      name: f.teams.home.name,
      shortName: f.teams.home.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'LOC',
      logoUrl: f.teams.home.logo || null,
    },
    awayTeam: {
      externalId: String(f.teams.away.id),
      name: f.teams.away.name,
      shortName: f.teams.away.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'VIS',
      logoUrl: f.teams.away.logo || null,
    },
    status,
    minute: f.fixture.status?.elapsed ?? null,
    homeScore,
    awayScore,
    kickoffAt: new Date(f.fixture.date).toISOString(),
    venue: f.fixture.venue?.name || null,
    broadcastPe: null,
    events,
  };
}

/**
 * Adaptador preparado para API-Football v3 (api-sports.io).
 * Se activa automáticamente al definir API_FOOTBALL_KEY en .env.
 */
export class ApiFootballProvider implements SportsDataProvider {
  readonly name = 'API_FOOTBALL';
  static readonly BASE_URL = 'https://v3.football.api-sports.io';

  isEnabled(): boolean {
    if (!env.enableLiveProviders || !env.apiFootballKey) return false;
    return env.liveProvider === 'api_football' || env.liveProvider === 'auto';
  }

  private async request(path: string): Promise<ApiFootballFixture[]> {
    try {
      const res = await fetch(`${ApiFootballProvider.BASE_URL}${path}`, {
        headers: {
          'x-apisports-key': env.apiFootballKey,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        console.warn(`[API-Football] HTTP ${res.status} en ${path}`);
        return [];
      }
      const data = (await res.json()) as { response?: ApiFootballFixture[] };
      return Array.isArray(data.response) ? data.response : [];
    } catch (err) {
      console.warn(`[API-Football] Error consultando ${path}:`, (err as Error).message);
      return [];
    }
  }

  async fetchAgenda(leagueIds: string[]): Promise<NormalizedMatch[]> {
    if (!this.isEnabled() || leagueIds.length === 0) return [];
    const allowed = new Set(leagueIds);
    const today = new Date().toISOString().slice(0, 10);
    const fixtures = await this.request(`/fixtures?date=${today}`);
    return fixtures
      .map((f) => normalizeFixture(f, allowed))
      .filter((m): m is NormalizedMatch => Boolean(m));
  }

  async fetchLiveUpdates(leagueIds: string[]): Promise<NormalizedMatch[]> {
    if (!this.isEnabled() || leagueIds.length === 0) return [];
    const allowed = new Set(leagueIds);
    const fixtures = await this.request('/fixtures?live=all');
    return fixtures
      .map((f) => normalizeFixture(f, allowed))
      .filter((m): m is NormalizedMatch => Boolean(m));
  }
}
