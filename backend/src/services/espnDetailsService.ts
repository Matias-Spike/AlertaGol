import { LEAGUES_CATALOG } from '../config/leaguesCatalog';

export interface StatRow {
  key: string;
  label: string;
  home: string;
  away: string;
  homeNum: number;
  awayNum: number;
}

export interface LineupPlayer {
  name: string;
  jersey: string;
  position: string;
  subbedIn: boolean;
  subbedOut: boolean;
}

export interface TeamLineup {
  teamName: string;
  formation: string | null;
  starters: LineupPlayer[];
  bench: LineupPlayer[];
}

export interface KeyEventItem {
  id: string;
  type: 'GOL' | 'GOL_ANULADO' | 'AMARILLA' | 'ROJA' | 'CAMBIO' | 'INICIO' | 'FINAL' | 'OTRO';
  clock: string;
  minute: number;
  teamName: string | null;
  text: string;
}

export interface MatchSummaryResponse {
  available: boolean;
  stats: StatRow[];
  lineups: {
    home: TeamLineup | null;
    away: TeamLineup | null;
  };
  keyEvents: KeyEventItem[];
}

export interface StandingEntry {
  rank: number;
  teamName: string;
  teamLogo: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  gd: string;
  points: number;
  note: string | null;
}

export interface StandingGroup {
  name: string;
  entries: StandingEntry[];
}

export interface LeagueStandingsResponse {
  leagueId: string;
  leagueName: string;
  available: boolean;
  groups: StandingGroup[];
}

const STAT_ORDER: Array<{ name: string; label: string }> = [
  { name: 'possessionPct', label: 'Posesión' },
  { name: 'totalShots', label: 'Remates totales' },
  { name: 'shotsOnTarget', label: 'Remates al arco' },
  { name: 'wonCorners', label: 'Córners' },
  { name: 'foulsCommitted', label: 'Faltas' },
  { name: 'yellowCards', label: 'Tarjetas amarillas' },
  { name: 'redCards', label: 'Tarjetas rojas' },
  { name: 'offsides', label: 'Fueras de juego' },
  { name: 'saves', label: 'Atajadas' },
  { name: 'accuratePasses', label: 'Pases precisos' },
];

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const summaryCache = new Map<string, CacheEntry<MatchSummaryResponse>>();
const standingsCache = new Map<string, CacheEntry<LeagueStandingsResponse>>();

function parseMinuteNumber(clock: string): number {
  const m = clock.match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function classifyKeyEvent(typeText: string): KeyEventItem['type'] {
  const t = typeText.toLowerCase().trim();
  if (!t || t.includes('delay')) return 'OTRO';
  if (t.includes('disallowed') || t.includes('var')) return 'GOL_ANULADO';
  if (t.includes('goal') || t.includes('penalty - scored')) return 'GOL';
  if (t.includes('yellow')) return 'AMARILLA';
  if (t.includes('red')) return 'ROJA';
  if (t.includes('substitution')) return 'CAMBIO';
  if (t === 'kickoff' || t.startsWith('kickoff')) return 'INICIO';
  if (t === 'full time' || t === 'end regular time' || t === 'final whistle') return 'FINAL';
  return 'OTRO';
}

function translateKeyEventText(
  shortText: string,
  longText: string,
  typeText: string,
  type: KeyEventItem['type']
): string {
  if (type === 'FINAL') return 'Final del partido';
  if (type === 'INICIO') return 'Inicio del partido';

  // Cambios: extraer "X entra por Y" del texto largo si está disponible
  if (type === 'CAMBIO') {
    const subMatch = longText.match(/\.\s*(.+?)\s+replaces\s+(.+?)(?:\s+because of.*|\.)?$/i);
    if (subMatch) {
      return `${subMatch[1].trim()} entra por ${subMatch[2].trim().replace(/\.$/, '')}`;
    }
    const cleanShort = shortText.replace(/\s*Substitution\s*/gi, '').trim();
    return cleanShort ? `Ingresa ${cleanShort}` : 'Cambio';
  }

  // Goles: mostrar goleador y asistencia si viene en el texto largo
  if (type === 'GOL') {
    const scorer = shortText.replace(/\s*(Goal|Penalty - Scored|Own Goal)\s*/gi, '').trim();
    const assistMatch = longText.match(/Assisted by ([^.]+?)(?:\s+with\s+|\s+following\s+|\.)/i);
    const assist = assistMatch ? ` (asist. ${assistMatch[1].trim()})` : '';
    const extra = /own goal/i.test(typeText)
      ? ' • Autogol'
      : /penalty/i.test(typeText)
      ? ' • Penal'
      : '';
    return scorer ? `Gol de ${scorer}${assist}${extra}` : 'Gol';
  }

  if (type === 'AMARILLA') {
    const player = shortText.replace(/\s*Yellow Card\s*/gi, '').trim();
    return player ? `Amarilla: ${player}` : 'Tarjeta amarilla';
  }

  if (type === 'ROJA') {
    const player = shortText.replace(/\s*Red Card\s*/gi, '').trim();
    return player ? `Roja: ${player}` : 'Tarjeta roja';
  }

  if (type === 'GOL_ANULADO') {
    return shortText ? `VAR: ${shortText.replace(/Disallowed|VAR/gi, '').trim()}` : 'Gol anulado (VAR)';
  }

  return shortText || longText || typeText;
}

export async function getMatchSummary(
  matchId: string,
  leagueSlug: string,
  isLive: boolean
): Promise<MatchSummaryResponse> {
  const empty: MatchSummaryResponse = {
    available: false,
    stats: [],
    lineups: { home: null, away: null },
    keyEvents: [],
  };

  if (!matchId.startsWith('espn:')) return empty;
  const espnId = matchId.slice(5);

  const cached = summaryCache.get(matchId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueSlug}/summary?event=${espnId}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return empty;

    const json = (await res.json()) as {
      boxscore?: {
        teams?: Array<{
          homeAway?: 'home' | 'away';
          team?: { displayName?: string };
          statistics?: Array<{ name?: string; displayValue?: string }>;
        }>;
      };
      rosters?: Array<{
        homeAway?: 'home' | 'away';
        formation?: string;
        team?: { displayName?: string };
        roster?: Array<{
          starter?: boolean;
          jersey?: string;
          subbedIn?: boolean;
          subbedOut?: boolean;
          position?: { abbreviation?: string; name?: string };
          athlete?: { displayName?: string; shortName?: string };
        }>;
      }>;
      keyEvents?: Array<{
        id?: string;
        type?: { text?: string };
        clock?: { displayValue?: string };
        team?: { displayName?: string };
        text?: string;
        shortText?: string;
      }>;
    };

    // Estadísticas comparativas
    const boxTeams = json.boxscore?.teams || [];
    const homeBox = boxTeams.find((t) => t.homeAway === 'home') || boxTeams[0];
    const awayBox = boxTeams.find((t) => t.homeAway === 'away') || boxTeams[1];

    const homeStatMap = new Map<string, string>();
    const awayStatMap = new Map<string, string>();
    for (const s of homeBox?.statistics || []) {
      if (s.name) homeStatMap.set(s.name, s.displayValue ?? '0');
    }
    for (const s of awayBox?.statistics || []) {
      if (s.name) awayStatMap.set(s.name, s.displayValue ?? '0');
    }

    const stats: StatRow[] = [];
    if (homeStatMap.size > 0 || awayStatMap.size > 0) {
      for (const def of STAT_ORDER) {
        if (!homeStatMap.has(def.name) && !awayStatMap.has(def.name)) continue;
        const hVal = homeStatMap.get(def.name) ?? '0';
        const aVal = awayStatMap.get(def.name) ?? '0';
        stats.push({
          key: def.name,
          label: def.label,
          home: def.name === 'possessionPct' ? `${hVal}%` : hVal,
          away: def.name === 'possessionPct' ? `${aVal}%` : aVal,
          homeNum: parseFloat(hVal) || 0,
          awayNum: parseFloat(aVal) || 0,
        });
      }
    }

    // Alineaciones
    const mapRoster = (r?: NonNullable<typeof json.rosters>[number]): TeamLineup | null => {
      if (!r || !Array.isArray(r.roster) || r.roster.length === 0) return null;
      const toPlayer = (p: NonNullable<typeof r.roster>[number]): LineupPlayer => ({
        name: p.athlete?.displayName || p.athlete?.shortName || 'Jugador',
        jersey: p.jersey || '-',
        position: p.position?.abbreviation || '',
        subbedIn: Boolean(p.subbedIn),
        subbedOut: Boolean(p.subbedOut),
      });
      return {
        teamName: r.team?.displayName || 'Equipo',
        formation: r.formation || null,
        starters: r.roster.filter((p) => p.starter).map(toPlayer),
        bench: r.roster.filter((p) => !p.starter).map(toPlayer),
      };
    };

    const rosterArr = json.rosters || [];
    const homeRoster = mapRoster(rosterArr.find((r) => r.homeAway === 'home') || rosterArr[0]);
    const awayRoster = mapRoster(rosterArr.find((r) => r.homeAway === 'away') || rosterArr[1]);

    // Incidencias extendidas (amarillas, cambios, goles, VAR)
    const keyEvents: KeyEventItem[] = (json.keyEvents || [])
      .map((k, idx) => {
        const typeText = k.type?.text || '';
        const type = classifyKeyEvent(typeText);
        const clock = k.clock?.displayValue || '';
        const text = translateKeyEventText(k.shortText || '', k.text || '', typeText, type);
        return {
          id: k.id || `ke-${idx}`,
          type,
          clock,
          minute: parseMinuteNumber(clock),
          teamName: k.team?.displayName || null,
          text,
        };
      })
      .filter((k) => k.type !== 'OTRO' && k.text)
      .sort((a, b) => b.minute - a.minute);

    const result: MatchSummaryResponse = {
      available: stats.length > 0 || Boolean(homeRoster) || Boolean(awayRoster) || keyEvents.length > 0,
      stats,
      lineups: { home: homeRoster, away: awayRoster },
      keyEvents,
    };

    summaryCache.set(matchId, {
      value: result,
      expiresAt: Date.now() + (isLive ? 30 * 1000 : 10 * 60 * 1000),
    });

    return result;
  } catch (err) {
    console.warn(`[ESPN Summary] Error para ${matchId}:`, (err as Error).message);
    return empty;
  }
}

export async function getLeagueStandings(leagueId: string): Promise<LeagueStandingsResponse> {
  const league = LEAGUES_CATALOG.find((l) => l.id === leagueId);
  if (!league) {
    return { leagueId, leagueName: leagueId, available: false, groups: [] };
  }

  const cached = standingsCache.get(leagueId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const url = `https://site.api.espn.com/apis/v2/sports/soccer/${league.espnSlug}/standings`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { leagueId, leagueName: league.name, available: false, groups: [] };
    }

    const json = (await res.json()) as {
      children?: Array<{
        name?: string;
        standings?: {
          entries?: Array<{
            team?: { displayName?: string; logos?: Array<{ href?: string }> };
            note?: { description?: string };
            stats?: Array<{ abbreviation?: string; name?: string; value?: number; displayValue?: string }>;
          }>;
        };
      }>;
    };

    const groups: StandingGroup[] = (json.children || [])
      .map((child) => {
        const rawEntries = child.standings?.entries || [];
        const entries: StandingEntry[] = rawEntries.map((entry, idx) => {
          const statMap = new Map<string, { value?: number; displayValue?: string }>();
          for (const s of entry.stats || []) {
            if (s.abbreviation) statMap.set(s.abbreviation, s);
            if (s.name) statMap.set(s.name, s);
          }
          const num = (k: string) => Number(statMap.get(k)?.value ?? statMap.get(k)?.displayValue ?? 0) || 0;
          const rankVal = Number(statMap.get('rank')?.value ?? idx + 1) || idx + 1;
          const gdRaw = statMap.get('GD')?.displayValue ?? String(num('pointDifferential'));

          return {
            rank: rankVal,
            teamName: entry.team?.displayName || 'Equipo',
            teamLogo: entry.team?.logos?.[0]?.href || null,
            played: num('GP'),
            wins: num('W'),
            draws: num('D'),
            losses: num('L'),
            gf: num('F'),
            ga: num('A'),
            gd: gdRaw,
            points: num('P'),
            note: entry.note?.description || null,
          };
        });

        entries.sort((a, b) => a.rank - b.rank || b.points - a.points);

        return {
          name: child.name || league.name,
          entries,
        };
      })
      .filter((g) => g.entries.length > 0);

    const result: LeagueStandingsResponse = {
      leagueId,
      leagueName: league.name,
      available: groups.length > 0,
      groups,
    };

    standingsCache.set(leagueId, {
      value: result,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    return result;
  } catch (err) {
    console.warn(`[ESPN Standings] Error para ${leagueId}:`, (err as Error).message);
    return { leagueId, leagueName: league.name, available: false, groups: [] };
  }
}
