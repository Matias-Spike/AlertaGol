export type MatchStatus = 'SCHEDULED' | 'LIVE' | 'HALFTIME' | 'FINISHED' | 'POSTPONED';
export type MatchEventType = 'GOL' | 'INICIO' | 'TARJETA_ROJA' | 'MEDIO_TIEMPO' | 'FINAL';
export type LeagueRegion = 'PERU_SUDAMERICA' | 'EUROPA' | 'SELECCIONES';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: 'USER' | 'ADMIN';
  telegramLinked: boolean;
  telegramUsername: string | null;
  createdAt: string;
}

export interface AlertPreferences {
  notifyGoal: boolean;
  notifyKickoff: boolean;
  notifyRedCard: boolean;
  notifyHalftime: boolean;
  notifyFulltime: boolean;
  pushEnabled: boolean;
  telegramEnabled: boolean;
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
  me: () => request<MeResponse>('/api/auth/me'),
  updatePreferences: (prefs: Partial<AlertPreferences>) =>
    request<MeResponse>('/api/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(prefs),
    }),

  // Catalog
  getLeagues: () => request<{ leagues: League[] }>('/api/leagues'),
  getTeams: (q?: string, leagueId?: string) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (leagueId) params.set('leagueId', leagueId);
    const qs = params.toString();
    return request<{ teams: Team[] }>(`/api/teams${qs ? `?${qs}` : ''}`);
  },

  // Matches
  getMatches: (params: { tab?: string; region?: string; leagueId?: string; q?: string } = {}) => {
    const sp = new URLSearchParams();
    if (params.tab) sp.set('tab', params.tab);
    if (params.region) sp.set('region', params.region);
    if (params.leagueId) sp.set('leagueId', params.leagueId);
    if (params.q) sp.set('q', params.q);
    const qs = sp.toString();
    return request<{ matches: MatchItem[] }>(`/api/matches${qs ? `?${qs}` : ''}`);
  },
  getMatchDetail: (id: string) =>
    request<{ match: MatchItem; events: MatchEventItem[] }>(`/api/matches/${id}`),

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
  deleteSimMatch: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/simulator/matches/${id}`, { method: 'DELETE' }),
};
