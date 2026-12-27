export type MatchStatus = 'SCHEDULED' | 'LIVE' | 'HALFTIME' | 'FINISHED' | 'POSTPONED';
export type MatchEventType =
  | 'GOL'
  | 'GOL_ANULADO'
  | 'INICIO'
  | 'TARJETA_ROJA'
  | 'MEDIO_TIEMPO'
  | 'FINAL'
  | 'RECORDATORIO';
export type LeagueRegion = 'PERU_SUDAMERICA' | 'EUROPA' | 'RESTO_MUNDO' | 'SELECCIONES';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: 'USER' | 'ADMIN';
  telegramLinked: boolean;
  telegramUsername: string | null;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface AlertPreferences {
  notifyGoal: boolean;
  notifyKickoff: boolean;
  notifyRedCard: boolean;
  notifyHalftime: boolean;
  notifyFulltime: boolean;
  notifyPrematch: boolean;
  notifyVar: boolean;
  pushEnabled: boolean;
  telegramEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  mutedUntil: string | null;
}

export interface MeResponse {
  user: UserProfile;
  preferences: AlertPreferences;
  favorites: {
    leagueIds: string[];
    teamIds: string[];
    matchIds: string[];
  };
  channels: {
    pushConfigured: boolean;
    pushDevicesCount: number;
    telegramConfigured: boolean;
  };
  unreadCount: number;
}

export interface League {
  id: string;
  name: string;
  region: LeagueRegion;
  country: string;
  logoUrl: string | null;
  defaultBroadcastPe: string;
  defaultBroadcastNotes: string | null;
  sortOrder: number;
  hasStandings: boolean;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  badgeColor: string;
  logoUrl: string | null;
  leagueId: string | null;
  leagueName: string | null;
  region: LeagueRegion | null;
}

export interface MatchBroadcast {
  channelPe: string;
  notes: string | null;
  isLeagueDefault: boolean;
  officialStreamUrl: string | null;
  officialStreamLabel: string | null;
}

export interface MatchItem {
  id: string;
  provider: string;
  league: {
    id: string;
    name: string;
    region: LeagueRegion;
    hasStandings?: boolean;
  };
  homeTeam: {
    id: string;
    name: string;
    shortName: string;
    badgeColor: string;
    logoUrl: string | null;
  };
  awayTeam: {
    id: string;
    name: string;
    shortName: string;
    badgeColor: string;
    logoUrl: string | null;
  };
  status: MatchStatus;
  minute: number | null;
  displayClock: string | null;
  homeScore: number;
  awayScore: number;
  kickoffAt: string;
  venue: string | null;
  broadcast: MatchBroadcast;
  isFollowed: boolean;
  isFavoriteMatch: boolean;
  lastSyncedAt: string;
}

export interface MatchEventItem {
  id: string;
  matchId: string;
  type: MatchEventType;
  teamSide: 'HOME' | 'AWAY' | null;
  playerName: string | null;
  assistName: string | null;
  minute: number | null;
  detail: string | null;
  scoreSnapshot: string | null;
  createdAt: string;
}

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
  shortName: string;
  jersey: string;
  position: string;
  formationPlace: number | null;
  subbedIn: boolean;
  subbedOut: boolean;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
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

export interface RecentFormMatch {
  result: 'W' | 'D' | 'L';
  score: string;
  opponentName: string;
  opponentAbbr: string;
  isHome: boolean;
  date: string;
  leagueName: string;
}

export interface TeamRecentForm {
  teamName: string;
  matches: RecentFormMatch[];
}

export interface MatchSummaryResponse {
  available: boolean;
  attendance: number | null;
  stats: StatRow[];
  lineups: {
    home: TeamLineup | null;
    away: TeamLineup | null;
  };
  keyEvents: KeyEventItem[];
  recentForm: {
    home: TeamRecentForm | null;
    away: TeamRecentForm | null;
  };
}

export interface LeagueLeaderItem {
  rank: number;
  playerName: string;
  teamName: string;
  teamLogo: string | null;
  matchesPlayed: number | null;
  value: number;
}

export interface LeagueLeadersResponse {
  leagueId: string;
  leagueName: string;
  available: boolean;
  goals: LeagueLeaderItem[];
  assists: LeagueLeaderItem[];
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

export interface NotificationItem {
  id: string;
  matchId: string;
  eventId: string;
  eventType: MatchEventType;
  title: string;
  body: string;
  readAt: string | null;
  pushSent: boolean;
  telegramSent: boolean;
  createdAt: string;
}

export interface MonitorTickResult {
  ok: boolean;
  source: 'timer' | 'cron' | 'manual';
  syncType: 'AGENDA' | 'LIVE' | 'IDLE';
  mode: 'ACTIVE' | 'IDLE';
  liveMatches: number;
  upcomingSoonMatches: number;
  activeProviders: string[];
  matchesSynced: number;
  matchesCreated: number;
  eventsDetected: number;
  notificationsSent: number;
  durationMs: number;
  timestamp: string;
}

export interface MonitorStatusResponse {
  activeProviders: string[];
  lastTick: MonitorTickResult | null;
  counts: {
    total: number;
    real: number;
    simulator: number;
    live: number;
  };
}

export interface SimulatorEventResult {
  created: boolean;
  duplicate: boolean;
  event: MatchEventItem;
  match: {
    id: string;
    status: MatchStatus;
    minute: number | null;
    homeScore: number;
    awayScore: number;
  };
  dispatch: {
    notifiedUsers: number;
    pushSent: number;
    telegramSent: number;
  };
}

const TOKEN_KEY = 'gat_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && token && !path.includes('/auth/login')) {
      setStoredToken(null);
    }
    throw new Error(data.error || `Error ${res.status}`);
  }
  return data as T;
}

export const api = {
  // Auth
  authStatus: () => request<{ hasUsers: boolean }>('/api/auth/status'),
  register: (payload: { email: string; password: string; displayName: string }) =>
    request<{ token: string } & MeResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ token: string } & MeResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  forgotPassword: (email: string) =>
    request<{ ok: boolean; sentViaTelegram: boolean; message: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),
  resetPassword: (payload: { email: string; code: string; newPassword: string }) =>
    request<{ token: string } & MeResponse>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request<MeResponse>('/api/auth/me'),
  completeOnboarding: () => request<MeResponse>('/api/auth/onboarding-complete', { method: 'POST' }),
  updateProfile: (payload: { displayName?: string; currentPassword?: string; newPassword?: string }) =>
    request<MeResponse>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updatePreferences: (prefs: Partial<AlertPreferences>) =>
    request<MeResponse>('/api/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(prefs),
    }),

  // Catalog & Standings
  getLeagues: () => request<{ leagues: League[] }>('/api/leagues'),
  getLeagueStandings: (leagueId: string) =>
    request<LeagueStandingsResponse>(`/api/leagues/${leagueId}/standings`),
  getLeagueLeaders: (leagueId: string) =>
    request<LeagueLeadersResponse>(`/api/leagues/${leagueId}/leaders`),
  getTeam: (teamId: string) => request<{ team: Team }>(`/api/teams/${teamId}`),
  getTeams: (q?: string, leagueId?: string) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (leagueId) params.set('leagueId', leagueId);
    const qs = params.toString();
    return request<{ teams: Team[] }>(`/api/teams${qs ? `?${qs}` : ''}`);
  },

  // Matches
  getMatches: (
    params: { tab?: string; region?: string; leagueId?: string; teamId?: string; q?: string } = {}
  ) => {
    const sp = new URLSearchParams();
    if (params.tab) sp.set('tab', params.tab);
    if (params.region) sp.set('region', params.region);
    if (params.leagueId) sp.set('leagueId', params.leagueId);
    if (params.teamId) sp.set('teamId', params.teamId);
    if (params.q) sp.set('q', params.q);
    const qs = sp.toString();
    return request<{ matches: MatchItem[] }>(`/api/matches${qs ? `?${qs}` : ''}`);
  },
  getMatchDetail: (id: string) =>
    request<{ match: MatchItem; events: MatchEventItem[] }>(`/api/matches/${id}`),
  getMatchSummary: (id: string) => request<MatchSummaryResponse>(`/api/matches/${id}/summary`),

  // Favorites
  addFavoriteLeague: (leagueId: string) =>
    request(`/api/favorites/leagues/${leagueId}`, { method: 'POST' }),
  removeFavoriteLeague: (leagueId: string) =>
    request(`/api/favorites/leagues/${leagueId}`, { method: 'DELETE' }),
  addFavoriteTeam: (teamId: string) =>
    request(`/api/favorites/teams/${teamId}`, { method: 'POST' }),
  removeFavoriteTeam: (teamId: string) =>
    request(`/api/favorites/teams/${teamId}`, { method: 'DELETE' }),
  followMatch: (matchId: string) =>
    request(`/api/favorites/matches/${matchId}`, { method: 'POST' }),
  unfollowMatch: (matchId: string) =>
    request(`/api/favorites/matches/${matchId}`, { method: 'DELETE' }),

  // Notifications
  getNotifications: () =>
    request<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
  markAllRead: () => request('/api/notifications/read-all', { method: 'POST' }),
  markRead: (id: string) => request(`/api/notifications/${id}/read`, { method: 'POST' }),

  // Web Push
  getVapidPublicKey: () =>
    request<{ configured: boolean; publicKey: string }>('/api/push/vapid-public-key'),
  subscribePush: (sub: PushSubscriptionJSON) =>
    request('/api/push/subscribe', { method: 'POST', body: JSON.stringify(sub) }),
  unsubscribePush: (endpoint: string) =>
    request('/api/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint }) }),
  testPush: () =>
    request<{ ok: boolean; sent: number; failed: number }>('/api/push/test', { method: 'POST' }),

  // Telegram
  createTelegramLinkToken: () =>
    request<{
      token: string;
      expiresAt: string;
      botUsername: string;
      deepLink: string | null;
      command: string;
      configured: boolean;
    }>('/api/telegram/link-token', { method: 'POST' }),
  unlinkTelegram: () => request('/api/telegram/unlink', { method: 'DELETE' }),
  testTelegram: () => request<{ ok: boolean }>('/api/telegram/test', { method: 'POST' }),

  // Admin Monitor & Simulator
  getMonitorStatus: () => request<MonitorStatusResponse>('/api/admin/monitor-status'),
  triggerManualSync: () => request<MonitorTickResult>('/api/admin/sync', { method: 'POST' }),
  quickDemoMatch: (preset: 'peru' | 'champions') =>
    request<{ ok: boolean; matchId: string }>('/api/admin/simulator/quick-demo', {
      method: 'POST',
      body: JSON.stringify({ preset }),
    }),
  createSimMatch: (payload: {
    leagueId: string;
    homeTeamId: string;
    awayTeamId: string;
    status: 'SCHEDULED' | 'LIVE' | 'HALFTIME' | 'FINISHED';
    minute?: number | null;
    venue?: string | null;
    broadcastPe?: string | null;
    officialStreamUrl?: string | null;
    officialStreamLabel?: string | null;
  }) =>
    request<{ ok: boolean; matchId: string }>('/api/admin/simulator/matches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  patchSimMatch: (
    id: string,
    payload: {
      status?: MatchStatus;
      minute?: number | null;
      broadcastPe?: string | null;
      officialStreamUrl?: string | null;
      officialStreamLabel?: string | null;
      venue?: string | null;
    }
  ) =>
    request<{ ok: boolean; matchId: string }>(`/api/admin/simulator/matches/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  triggerSimEvent: (
    matchId: string,
    payload: {
      type: MatchEventType;
      teamSide?: 'HOME' | 'AWAY' | null;
      playerName?: string | null;
      assistName?: string | null;
      minute?: number | null;
      detail?: string | null;
    }
  ) =>
    request<SimulatorEventResult>(`/api/admin/simulator/matches/${matchId}/events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  purgeAllSimMatches: () =>
    request<{ ok: boolean; deleted: number }>('/api/admin/simulator/matches', { method: 'DELETE' }),
  deleteSimMatch: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/simulator/matches/${id}`, { method: 'DELETE' }),
  adminCreateResetCode: (email: string) =>
    request<{ ok: boolean; email: string; displayName: string; code: string; expiresAt: string }>(
      '/api/admin/users/reset-code',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),
};
