export type MatchStatus = 'SCHEDULED' | 'LIVE' | 'HALFTIME' | 'FINISHED' | 'POSTPONED';
export type MatchEventType =
  | 'GOL'
  | 'GOL_ANULADO'
  | 'INICIO'
  | 'TARJETA_ROJA'
  | 'MEDIO_TIEMPO'
  | 'FINAL'
  | 'RECORDATORIO';
export type TeamSide = 'HOME' | 'AWAY' | null;

export interface NormalizedTeam {
  externalId: string;
  name: string;
  shortName: string;
  badgeColor?: string | null;
  logoUrl?: string | null;
}

export interface NormalizedEvent {
  eventKey: string;
  type: MatchEventType;
  teamSide: TeamSide;
  playerName?: string | null;
  assistName?: string | null;
  minute?: number | null;
  detail?: string | null;
  scoreSnapshot?: string | null;
}

export interface NormalizedMatch {
  id: string;
  provider: string;
  leagueId: string;
  homeTeam: NormalizedTeam;
  awayTeam: NormalizedTeam;
  status: MatchStatus;
  minute: number | null;
  displayClock?: string | null;
  homeScore: number;
  awayScore: number;
  kickoffAt: string;
  venue?: string | null;
  broadcastPe?: string | null;
  events: NormalizedEvent[];
}

export interface SportsDataProvider {
  readonly name: string;
  isEnabled(): boolean;
  fetchAgenda(leagueIds: string[]): Promise<NormalizedMatch[]>;
  fetchLiveUpdates(leagueIds: string[]): Promise<NormalizedMatch[]>;
}
