export type LeagueRegion = 'PERU_SUDAMERICA' | 'EUROPA' | 'SELECCIONES';

export interface LeagueSeed {
  id: string;
  name: string;
  region: LeagueRegion;
  country: string;
  espnSlug: string;
  apiFootballId: number | null;
  defaultBroadcastPe: string;
  defaultBroadcastNotes: string;
}

export interface TeamSeed {
  id: string;
  name: string;
  shortName: string;
  badgeColor: string;
  leagueId: string;
}

export const LEAGUES_CATALOG: LeagueSeed[] = [
  {
    id: 'per.1',
    name: 'Liga 1 Perú',
    region: 'PERU_SUDAMERICA',
    country: 'Perú',
    espnSlug: 'per.1',
    apiFootballId: 281,
    defaultBroadcastPe: 'L1MAX / Liga 1 Play',
    defaultBroadcastNotes: 'Señal oficial del torneo peruano (sujeto a operador y localía).',
  },
  {
    id: 'conmebol.libertadores',
    name: 'Copa Libertadores',
    region: 'PERU_SUDAMERICA',
    country: 'Sudamérica',
    espnSlug: 'conmebol.libertadores',
    apiFootballId: 13,
    defaultBroadcastPe: 'ESPN / Disney+',
    defaultBroadcastNotes: 'Transmisión oficial CONMEBOL para Perú y Sudamérica.',
  },
  {
    id: 'conmebol.sudamericana',
    name: 'Copa Sudamericana',
    region: 'PERU_SUDAMERICA',
    country: 'Sudamérica',
    espnSlug: 'conmebol.sudamericana',
    apiFootballId: 11,
    defaultBroadcastPe: 'ESPN / Disney+ / DSports',
    defaultBroadcastNotes: 'Según partido, disponible en ESPN/Disney+ o DSports/DGO.',
  },
  {
    id: 'uefa.champions',
    name: 'UEFA Champions League',
    region: 'EUROPA',
    country: 'Europa',
    espnSlug: 'uefa.champions',
    apiFootballId: 2,
    defaultBroadcastPe: 'ESPN / Disney+',
    defaultBroadcastNotes: 'Cobertura oficial UEFA Champions League para Latinoamérica.',
  },
  {
    id: 'eng.1',
    name: 'Premier League',
    region: 'EUROPA',
    country: 'Inglaterra',
    espnSlug: 'eng.1',
    apiFootballId: 39,
    defaultBroadcastPe: 'ESPN / Disney+',
    defaultBroadcastNotes: 'Todos los partidos oficiales vía ESPN y streaming en Disney+.',
  },
  {
    id: 'esp.1',
    name: 'LaLiga',
    region: 'EUROPA',
    country: 'España',
    espnSlug: 'esp.1',
    apiFootballId: 140,
    defaultBroadcastPe: 'DSports / DGO',
    defaultBroadcastNotes: 'Señal principal en DSports y DGO (fechas seleccionadas por ESPN).',
  },
  {
    id: 'fifa.worldq.conmebol',
    name: 'Eliminatorias Sudamericanas',
    region: 'SELECCIONES',
    country: 'Sudamérica',
    espnSlug: 'fifa.worldq.conmebol',
    apiFootballId: 34,
    defaultBroadcastPe: 'Movistar Deportes / América TV / ATV',
    defaultBroadcastNotes: 'Partidos de Perú en señal abierta (América TV / ATV) y Movistar Deportes.',
  },
  {
    id: 'conmebol.america',
    name: 'Copa América',
    region: 'SELECCIONES',
    country: 'Sudamérica',
    espnSlug: 'conmebol.america',
    apiFootballId: 9,
    defaultBroadcastPe: 'América TV / DSports / DGO',
    defaultBroadcastNotes: 'Cobertura oficial del torneo continental de selecciones.',
  },
  {
    id: 'fifa.friendly',
    name: 'Amistosos Internacionales',
    region: 'SELECCIONES',
    country: 'Internacional',
    espnSlug: 'fifa.friendly',
    apiFootballId: 10,
    defaultBroadcastPe: 'Movistar Deportes / América TV',
    defaultBroadcastNotes: 'Sujeto a derechos de cada encuentro amistoso de selecciones.',
  },
  {
    id: 'fifa.world',
    name: 'Copa del Mundo FIFA',
    region: 'SELECCIONES',
    country: 'Internacional',
    espnSlug: 'fifa.world',
    apiFootballId: 1,
    defaultBroadcastPe: 'Latina / DSports / DGO',
    defaultBroadcastNotes: 'Transmisión oficial del Mundial en TV abierta y cable autorizado.',
  },
];

export const TEAMS_CATALOG: TeamSeed[] = [
  // Perú
  { id: 'team-alianza', name: 'Alianza Lima', shortName: 'ALI', badgeColor: '#1e3a8a', leagueId: 'per.1' },
  { id: 'team-universitario', name: 'Universitario', shortName: 'UNI', badgeColor: '#b91c1c', leagueId: 'per.1' },
  { id: 'team-cristal', name: 'Sporting Cristal', shortName: 'CRI', badgeColor: '#0284c7', leagueId: 'per.1' },
  { id: 'team-melgar', name: 'FBC Melgar', shortName: 'MEL', badgeColor: '#dc2626', leagueId: 'per.1' },
  { id: 'team-cienciano', name: 'Cienciano', shortName: 'CIE', badgeColor: '#991b1b', leagueId: 'per.1' },
  { id: 'team-cusco', name: 'Cusco FC', shortName: 'CUS', badgeColor: '#d97706', leagueId: 'per.1' },
  { id: 'team-boys', name: 'Sport Boys', shortName: 'SBA', badgeColor: '#db2777', leagueId: 'per.1' },
  { id: 'team-adt', name: 'ADT Tarma', shortName: 'ADT', badgeColor: '#0284c7', leagueId: 'per.1' },

  // Sudamérica
  { id: 'team-river', name: 'River Plate', shortName: 'RIV', badgeColor: '#dc2626', leagueId: 'conmebol.libertadores' },
  { id: 'team-boca', name: 'Boca Juniors', shortName: 'BOC', badgeColor: '#1d4ed8', leagueId: 'conmebol.libertadores' },
  { id: 'team-flamengo', name: 'Flamengo', shortName: 'FLA', badgeColor: '#b91c1c', leagueId: 'conmebol.libertadores' },
  { id: 'team-palmeiras', name: 'Palmeiras', shortName: 'PAL', badgeColor: '#15803d', leagueId: 'conmebol.libertadores' },
  { id: 'team-ldu', name: 'LDU Quito', shortName: 'LDU', badgeColor: '#475569', leagueId: 'conmebol.libertadores' },
  { id: 'team-nacional', name: 'Nacional', shortName: 'NAC', badgeColor: '#1e40af', leagueId: 'conmebol.libertadores' },

  // Europa
  { id: 'team-real-madrid', name: 'Real Madrid', shortName: 'RMA', badgeColor: '#334155', leagueId: 'esp.1' },
  { id: 'team-barcelona', name: 'FC Barcelona', shortName: 'BAR', badgeColor: '#1d4ed8', leagueId: 'esp.1' },
  { id: 'team-atletico', name: 'Atlético de Madrid', shortName: 'ATM', badgeColor: '#dc2626', leagueId: 'esp.1' },
  { id: 'team-man-city', name: 'Manchester City', shortName: 'MCI', badgeColor: '#0ea5e9', leagueId: 'eng.1' },
  { id: 'team-liverpool', name: 'Liverpool', shortName: 'LIV', badgeColor: '#dc2626', leagueId: 'eng.1' },
  { id: 'team-arsenal', name: 'Arsenal', shortName: 'ARS', badgeColor: '#ef4444', leagueId: 'eng.1' },
  { id: 'team-chelsea', name: 'Chelsea', shortName: 'CHE', badgeColor: '#2563eb', leagueId: 'eng.1' },
  { id: 'team-bayern', name: 'Bayern Múnich', shortName: 'BAY', badgeColor: '#dc2626', leagueId: 'uefa.champions' },
  { id: 'team-psg', name: 'PSG', shortName: 'PSG', badgeColor: '#1e3a8a', leagueId: 'uefa.champions' },
  { id: 'team-inter', name: 'Inter de Milán', shortName: 'INT', badgeColor: '#1d4ed8', leagueId: 'uefa.champions' },

  // Selecciones
  { id: 'team-peru', name: 'Perú', shortName: 'PER', badgeColor: '#dc2626', leagueId: 'fifa.worldq.conmebol' },
  { id: 'team-argentina', name: 'Argentina', shortName: 'ARG', badgeColor: '#38bdf8', leagueId: 'fifa.worldq.conmebol' },
  { id: 'team-brasil', name: 'Brasil', shortName: 'BRA', badgeColor: '#eab308', leagueId: 'fifa.worldq.conmebol' },
  { id: 'team-colombia', name: 'Colombia', shortName: 'COL', badgeColor: '#facc15', leagueId: 'fifa.worldq.conmebol' },
  { id: 'team-uruguay', name: 'Uruguay', shortName: 'URU', badgeColor: '#0ea5e9', leagueId: 'fifa.worldq.conmebol' },
  { id: 'team-chile', name: 'Chile', shortName: 'CHI', badgeColor: '#dc2626', leagueId: 'fifa.worldq.conmebol' },
  { id: 'team-espana', name: 'España', shortName: 'ESP', badgeColor: '#b91c1c', leagueId: 'fifa.world' },
  { id: 'team-francia', name: 'Francia', shortName: 'FRA', badgeColor: '#1e3a8a', leagueId: 'fifa.world' },
];
