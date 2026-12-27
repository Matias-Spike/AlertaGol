import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AlertPreferences,
  api,
  getStoredToken,
  MeResponse,
  setStoredToken,
  UserProfile,
} from '../api/client';

interface AuthContextValue {
  user: UserProfile | null;
  preferences: AlertPreferences | null;
  favoriteLeagueIds: Set<string>;
  favoriteTeamIds: Set<string>;
  followedMatchIds: Set<string>;
  channels: MeResponse['channels'];
  unreadCount: number;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  updateProfile: (payload: { displayName?: string; currentPassword?: string; newPassword?: string }) => Promise<void>;
  updatePreferences: (patch: Partial<AlertPreferences>) => Promise<void>;
  toggleFavoriteLeague: (leagueId: string) => Promise<void>;
  toggleFavoriteTeam: (teamId: string) => Promise<void>;
  toggleFollowMatch: (matchId: string) => Promise<boolean>;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEFAULT_CHANNELS: MeResponse['channels'] = {
  pushConfigured: false,
  pushDevicesCount: 0,
  telegramConfigured: false,
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<AlertPreferences | null>(null);
  const [favoriteLeagueIds, setFavoriteLeagueIds] = useState<Set<string>>(new Set());
  const [favoriteTeamIds, setFavoriteTeamIds] = useState<Set<string>>(new Set());
  const [followedMatchIds, setFollowedMatchIds] = useState<Set<string>>(new Set());
  const [channels, setChannels] = useState<MeResponse['channels']>(DEFAULT_CHANNELS);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const applyMe = useCallback((me: MeResponse) => {
    setUser(me.user);
    setPreferences(me.preferences);
    setFavoriteLeagueIds(new Set(me.favorites.leagueIds));
    setFavoriteTeamIds(new Set(me.favorites.teamIds));
    setFollowedMatchIds(new Set(me.favorites.matchIds));
    setChannels(me.channels);
    setUnreadCount(me.unreadCount);
  }, []);

  const refreshMe = useCallback(async () => {
    if (!getStoredToken()) {
      setUser(null);
      setPreferences(null);
      setFavoriteLeagueIds(new Set());
      setFavoriteTeamIds(new Set());
      setFollowedMatchIds(new Set());
      setUnreadCount(0);
      setLoading(false);
      return;
    }
    try {
      const me = await api.me();
      applyMe(me);
    } catch {
      setStoredToken(null);
      setUser(null);
      setPreferences(null);
    } finally {
      setLoading(false);
    }
  }, [applyMe]);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      setStoredToken(res.token);
      applyMe(res);
    },
    [applyMe]
  );

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      const res = await api.register({ email, password, displayName });
      setStoredToken(res.token);
      applyMe(res);
    },
    [applyMe]
  );

  const resetPassword = useCallback(
    async (email: string, code: string, newPassword: string) => {
      const res = await api.resetPassword({ email, code, newPassword });
      setStoredToken(res.token);
      applyMe(res);
    },
    [applyMe]
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setPreferences(null);
    setFavoriteLeagueIds(new Set());
    setFavoriteTeamIds(new Set());
    setFollowedMatchIds(new Set());
    setUnreadCount(0);
  }, []);

  const completeOnboarding = useCallback(async () => {
    const res = await api.completeOnboarding();
    applyMe(res);
  }, [applyMe]);

  const updateProfile = useCallback(
    async (payload: { displayName?: string; currentPassword?: string; newPassword?: string }) => {
      const res = await api.updateProfile(payload);
      applyMe(res);
    },
    [applyMe]
  );

  const updatePreferences = useCallback(
    async (patch: Partial<AlertPreferences>) => {
      const res = await api.updatePreferences(patch);
      applyMe(res);
    },
    [applyMe]
  );

  const toggleFavoriteLeague = useCallback(
    async (leagueId: string) => {
      const isFav = favoriteLeagueIds.has(leagueId);
      setFavoriteLeagueIds((prev) => {
        const next = new Set(prev);
        if (isFav) next.delete(leagueId);
        else next.add(leagueId);
        return next;
      });
      try {
        if (isFav) await api.removeFavoriteLeague(leagueId);
        else await api.addFavoriteLeague(leagueId);
      } catch {
        void refreshMe();
      }
    },
    [favoriteLeagueIds, refreshMe]
  );

  const toggleFavoriteTeam = useCallback(
    async (teamId: string) => {
      const isFav = favoriteTeamIds.has(teamId);
      setFavoriteTeamIds((prev) => {
        const next = new Set(prev);
        if (isFav) next.delete(teamId);
        else next.add(teamId);
        return next;
      });
      try {
        if (isFav) await api.removeFavoriteTeam(teamId);
        else await api.addFavoriteTeam(teamId);
      } catch {
        void refreshMe();
      }
    },
    [favoriteTeamIds, refreshMe]
  );

  const toggleFollowMatch = useCallback(
    async (matchId: string) => {
      const isFollowed = followedMatchIds.has(matchId);
      setFollowedMatchIds((prev) => {
        const next = new Set(prev);
        if (isFollowed) next.delete(matchId);
        else next.add(matchId);
        return next;
      });
      try {
        if (isFollowed) await api.unfollowMatch(matchId);
        else await api.followMatch(matchId);
        return !isFollowed;
      } catch {
        void refreshMe();
        return isFollowed;
      }
    },
    [followedMatchIds, refreshMe]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        preferences,
        favoriteLeagueIds,
        favoriteTeamIds,
        followedMatchIds,
        channels,
        unreadCount,
        loading,
        login,
        register,
        resetPassword,
        logout,
        refreshMe,
        completeOnboarding,
        updateProfile,
        updatePreferences,
        toggleFavoriteLeague,
        toggleFavoriteTeam,
        toggleFollowMatch,
        setUnreadCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
