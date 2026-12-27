import { env } from '../config/env';
import { LEAGUES_CATALOG } from '../config/leaguesCatalog';
import { MatchStatus, NormalizedEvent, NormalizedMatch, SportsDataProvider, TeamSide } from './types';

interface EspnTeamRef {
  id?: string;
  displayName?: string;
  name?: string;
  abbreviation?: string;
  color?: string;
  logo?: string;
}

interface EspnCompetitor {
  homeAway?: 'home' | 'away';
  score?: string;
  team?: EspnTeamRef;
}

interface EspnDetail {
  type?: { id?: string; text?: string };
  clock?: { value?: number; displayValue?: string };
  team?: { id?: string };
  scoreValue?: number;
  scoringPlay?: boolean;
  redCard?: boolean;
  penaltyKick?: boolean;
  ownGoal?: boolean;
  shootout?: boolean;
  athletesInvolved?: Array<{ displayName?: string; shortName?: string; fullName?: string }>;
}

interface EspnCompetition {
  venue?: { fullName?: string };
  competitors?: EspnCompetitor[];
  details?: EspnDetail[];
  status?: {
    displayClock?: string;
    clock?: number;
    type?: {
      name?: string;
      state?: string;
      completed?: boolean;
      detail?: string;
      shortDetail?: string;
    };
  };
}

interface EspnEvent {
  id: string;
  date?: string;
  competitions?: EspnCompetition[];
}

interface EspnScoreboardResponse {
  events?: EspnEvent[];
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

function parseMinute(displayClock?: string | null): number | null {
  if (!displayClock) return null;
  const match = displayClock.match(/(\d+)/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function mapStatus(comp: EspnCompetition): MatchStatus {
  const t = comp.status?.type;
  const name = (t?.name || '').toUpperCase();
  const state = (t?.state || '').toLowerCase();
  const detail = (t?.shortDetail || t?.detail || '').toUpperCase();

  if (name.includes('POSTPONED') || name.includes('CANCELED') || name.includes('CANCELLED') || name.includes('SUSPENDED')) {
    return 'POSTPONED';
  }
  if (name === 'STATUS_HALFTIME' || detail === 'HT') {
    return 'HALFTIME';
  }
  if (state === 'pre') {
    return 'SCHEDULED';
  }
  if (state === 'in') {
    return 'LIVE';
  }
  if (state === 'post' || t?.completed) {
    return 'FINISHED';
  }
  return 'SCHEDULED';
}

function translateGoalDetail(d: EspnDetail): string {
  if (d.ownGoal) return 'Autogol';
  if (d.penaltyKick) return 'Gol de penal';
  const txt = (d.type?.text || '').toLowerCase();
  if (txt.includes('free-kick') || txt.includes('free kick')) return 'Gol de tiro libre';
  if (txt.includes('header')) return 'Gol de cabeza';
  if (txt.includes('penalty')) return 'Gol de penal';
  if (txt.includes('own goal')) return 'Autogol';
  return 'Gol';
}

async function fetchJson(url: string): Promise<EspnScoreboardResponse | null> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.warn(`[ESPN] HTTP ${res.status} en ${url}`);
      return null;
    }
    return (await res.json()) as EspnScoreboardResponse;
  } catch (err) {
    console.warn(`[ESPN] Error consultando ${url}:`, (err as Error).message);
    return null;
  }
}

const DAILY_AGENDA_LEAGUES = new Set([
  'per.1',
  'arg.1',
  'bra.1',
  'eng.1',
  'esp.1',
  'ita.1',
  'ger.1',
  'fra.1',
  'usa.1',
  'mex.1',
  'uefa.champions',
]);

function formatSingleDayCompact(offsetDays: number): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function normalizeEvent(leagueId: string, ev: EspnEvent): NormalizedMatch | null {
  const comp = ev.competitions?.[0];
  if (!comp || !Array.isArray(comp.competitors) || comp.competitors.length < 2) {
    return null;
  }

  const home = comp.competitors.find((c) => c.homeAway === 'home');
  const away = comp.competitors.find((c) => c.homeAway === 'away');
  if (!home?.team?.id || !away?.team?.id) return null;

  const status = mapStatus(comp);
  const rawClock = comp.status?.displayClock?.trim() || null;
  const displayClock =
    status === 'SCHEDULED' || status === 'POSTPONED'
      ? null
      : status === 'HALFTIME'
      ? 'MT'
      : status === 'FINISHED'
      ? 'FIN'
      : rawClock;
  const minute = status === 'SCHEDULED' || status === 'POSTPONED' ? null : parseMinute(rawClock);
  const homeScore = Number.parseInt(home.score || '0', 10) || 0;
  const awayScore = Number.parseInt(away.score || '0', 10) || 0;

  // Normalizar goles y tarjetas rojas (ignorando tanda de penales shootout)
  const rawDetails = (comp.details || [])
    .filter((d) => !d.shootout && (d.scoringPlay || d.redCard))
    .sort((a, b) => (a.clock?.value ?? 0) - (b.clock?.value ?? 0));

  let runHome = 0;
  let runAway = 0;
  const events: NormalizedEvent[] = [];

  for (const d of rawDetails) {
    const teamId = d.team?.id;
    const teamSide: TeamSide =
      teamId === home.team.id ? 'HOME' : teamId === away.team.id ? 'AWAY' : null;
    const playerName =
      d.athletesInvolved?.[0]?.displayName ||
      d.athletesInvolved?.[0]?.fullName ||
      d.athletesInvolved?.[0]?.shortName ||
      null;
    const evtMinute = parseMinute(d.clock?.displayValue);

    if (d.scoringPlay) {
      if (teamSide === 'HOME') runHome += 1;
      else if (teamSide === 'AWAY') runAway += 1;

      events.push({
        eventKey: `espn:${ev.id}:GOL:${evtMinute ?? 0}:${teamSide ?? 'NONE'}:${slugPart(playerName)}`,
        type: 'GOL',
        teamSide,
        playerName,
        minute: evtMinute,
        detail: translateGoalDetail(d),
        scoreSnapshot: `${runHome}-${runAway}`,
      });
    } else if (d.redCard) {
      events.push({
        eventKey: `espn:${ev.id}:RED:${evtMinute ?? 0}:${teamSide ?? 'NONE'}:${slugPart(playerName)}`,
        type: 'TARJETA_ROJA',
        teamSide,
        playerName,
        minute: evtMinute,
        detail: 'Tarjeta roja',
        scoreSnapshot: `${runHome}-${runAway}`,
      });
    }
  }

  return {
    id: `espn:${ev.id}`,
    provider: 'ESPN',
    leagueId,
    homeTeam: {
      externalId: String(home.team.id),
      name: home.team.displayName || home.team.name || 'Local',
      shortName: home.team.abbreviation || (home.team.displayName || 'LOC').slice(0, 3).toUpperCase(),
      badgeColor: home.team.color || null,
      logoUrl: home.team.logo || null,
    },
    awayTeam: {
      externalId: String(away.team.id),
      name: away.team.displayName || away.team.name || 'Visita',
      shortName: away.team.abbreviation || (away.team.displayName || 'VIS').slice(0, 3).toUpperCase(),
      badgeColor: away.team.color || null,
      logoUrl: away.team.logo || null,
    },
    status,
    minute,
    displayClock,
    homeScore,
    awayScore,
    kickoffAt: ev.date ? new Date(ev.date).toISOString() : new Date().toISOString(),
    venue: comp.venue?.fullName || null,
    // Dejamos null para usar el catálogo legal oficial de Perú definido en `leagues`
    broadcastPe: null,
    events,
  };
}

async function runInBatches<T, R>(items: T[], batchSize: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const settled = await Promise.all(chunk.map(fn));
    results.push(...settled);
  }
  return results;
}

/**
 * Adaptador para endpoints JSON públicos de marcadores de ESPN (sin API key).
 */
export class EspnProvider implements SportsDataProvider {
  readonly name = 'ESPN';
  static readonly BASE_URL = 'https://site.api.espn.com/apis/site/v2/sports/soccer';

  isEnabled(): boolean {
    if (!env.enableLiveProviders) return false;
    if (env.liveProvider === 'espn') return true;
    return env.liveProvider === 'auto' && !env.apiFootballKey;
  }

  async fetchAgenda(leagueIds: string[]): Promise<NormalizedMatch[]> {
    if (!this.isEnabled() || leagueIds.length === 0) return [];
    const targetLeagues = LEAGUES_CATALOG.filter((l) => leagueIds.includes(l.id));
    const yesterday = formatSingleDayCompact(-1);
    const tomorrow = formatSingleDayCompact(1);

    const batches = await runInBatches(targetLeagues, 5, async (league) => {
      const base = `${EspnProvider.BASE_URL}/${league.espnSlug}/scoreboard`;
      const requests: Array<Promise<EspnScoreboardResponse | null>> = [fetchJson(base)];
      if (DAILY_AGENDA_LEAGUES.has(league.id)) {
        requests.push(fetchJson(`${base}?dates=${yesterday}`));
        requests.push(fetchJson(`${base}?dates=${tomorrow}`));
      }

      const responses = await Promise.all(requests);
      const byId = new Map<string, NormalizedMatch>();
      for (const data of responses) {
        for (const ev of data?.events || []) {
          const norm = normalizeEvent(league.id, ev);
          if (norm) byId.set(norm.id, norm);
        }
      }
      return Array.from(byId.values());
    });

    return batches.flat();
  }

  async fetchLiveUpdates(leagueIds: string[]): Promise<NormalizedMatch[]> {
    if (!this.isEnabled() || leagueIds.length === 0) return [];
    const targetLeagues = LEAGUES_CATALOG.filter((l) => leagueIds.includes(l.id));

    const batches = await runInBatches(targetLeagues, 4, async (league) => {
      const data = await fetchJson(`${EspnProvider.BASE_URL}/${league.espnSlug}/scoreboard`);
      const out: NormalizedMatch[] = [];
      for (const ev of data?.events || []) {
        const norm = normalizeEvent(league.id, ev);
        if (norm) out.push(norm);
      }
      return out;
    });

    return batches.flat();
  }
}
