import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getStoredToken } from '../api/client';
import { playGoalChime } from '../utils/goalSound';
import { useAuth } from './AuthContext';

export interface LiveToast {
  id: string;
  title: string;
  body: string;
  matchId: string;
  eventType?: string;
}

interface LiveContextValue {
  connected: boolean;
  liveVersion: number;
  lastUpdatedMatchId: string | null;
  toast: LiveToast | null;
  soundEnabled: boolean;
  toggleSound: () => void;
  dismissToast: () => void;
}

const SOUND_KEY = 'alertagol_sound';

const LiveContext = createContext<LiveContextValue>({
  connected: false,
  liveVersion: 0,
  lastUpdatedMatchId: null,
  toast: null,
  soundEnabled: false,
  toggleSound: () => {},
  dismissToast: () => {},
});

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const { user, setUnreadCount } = useAuth();
  const [connected, setConnected] = useState(false);
  const [liveVersion, setLiveVersion] = useState(0);
  const [lastUpdatedMatchId, setLastUpdatedMatchId] = useState<string | null>(null);
  const [toast, setToast] = useState<LiveToast | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SOUND_KEY) === '1';
    } catch {
      return false;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);
  const toastTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      if (next) playGoalChime();
      return next;
    });
  }, []);

  const dismissToast = () => setToast(null);

  useEffect(() => {
    const token = getStoredToken();
    const url = token ? `/api/stream?token=${encodeURIComponent(token)}` : '/api/stream';
    const es = new EventSource(url);

    es.addEventListener('connected', () => setConnected(true));
    es.onerror = () => setConnected(false);

    es.addEventListener('match_updated', () => {
      setLiveVersion((v) => v + 1);
    });

    es.addEventListener('match_event', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { matchId?: string };
        if (data.matchId) {
          setLastUpdatedMatchId(data.matchId);
          if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
          flashTimerRef.current = window.setTimeout(() => setLastUpdatedMatchId(null), 3000);
        }
      } catch {
        // ignore
      }
      setLiveVersion((v) => v + 1);
    });

    es.addEventListener('notification_created', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          id: string;
          title: string;
          body: string;
          matchId: string;
          eventType?: string;
        };
        setUnreadCount((c) => c + 1);
        setToast({
          id: data.id,
          title: data.title,
          body: data.body,
          matchId: data.matchId,
          eventType: data.eventType,
        });
        if (soundEnabledRef.current) {
          playGoalChime();
        }
        if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setToast(null), 6500);
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, [user?.id, setUnreadCount]);

  return (
    <LiveContext.Provider
      value={{ connected, liveVersion, lastUpdatedMatchId, toast, soundEnabled, toggleSound, dismissToast }}
    >
      {children}
    </LiveContext.Provider>
  );
}

export function useLive() {
  return useContext(LiveContext);
}
