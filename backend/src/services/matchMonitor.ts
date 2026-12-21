import crypto from 'node:crypto';
import { LEAGUES_CATALOG } from '../config/leaguesCatalog';
import { db } from '../db/adapter';
import { ApiFootballProvider } from '../providers/ApiFootballProvider';
import { EspnProvider } from '../providers/EspnProvider';
import { SimulatorProvider } from '../providers/SimulatorProvider';
import {
  MatchEventType,
  MatchStatus,
  NormalizedMatch,
  SportsDataProvider,
  TeamSide,
} from '../providers/types';
import { dispatchMatchEvent, StoredMatchEvent } from './notificationDispatcher';
import { sseHub } from './sseHub';
import { ExternalProviderName, resolveOrUpsertTeam } from './teamResolver';

const ACTIVE_INTERVAL_MS = 25 * 1000;
const IDLE_INTERVAL_MS = 10 * 60 * 1000;
const AGENDA_REFRESH_MS = 10 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

const providers: SportsDataProvider[] = [
  new SimulatorProvider(),
  new EspnProvider(),
  new ApiFootballProvider(),
];

let timer: NodeJS.Timeout | null = null;
let bootTimer: NodeJS.Timeout | null = null;
let isTickRunning = false;
let lastAgendaSyncAt = 0;
let lastCleanupAt = 0;
let lastTickResult: TickResult | null = null;

export interface TickResult {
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

export interface RecordEventInput {
  matchId: string;
  type: MatchEventType;
  teamSide?: TeamSide;
  playerName?: string | null;
  assistName?: string | null;
  minute?: number | null;
  detail?: string | null;
  eventKeyOverride?: string;
  scoreSnapshotOverride?: string | null;
  skipScoreIncrement?: boolean;
  silent?: boolean;
}

export interface RecordEventResult {
  created: boolean;
  duplicate: boolean;
  event: StoredMatchEvent;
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

export function getActiveProviderNames(): string[] {
  return providers.filter((p) => p.isEnabled()).map((p) => p.name);
}

export async function recordEventAndNotify(input: RecordEventInput): Promise<RecordEventResult> {
  const match = await db.queryOne<{
    id: string;
    status: MatchStatus;
    minute: number | null;
    display_clock: string | null;
    home_score: number;
    away_score: number;
  }>('SELECT id, status, minute, display_clock, home_score, away_score FROM matches WHERE id = $1', [
    input.matchId,
  ]);

  if (!match) {
    throw new Error('MATCH_NOT_FOUND');
  }

  let nextStatus: MatchStatus = match.status;
  let nextHome = Number(match.home_score);
  let nextAway = Number(match.away_score);
  const resolvedMinute = input.minute ?? match.minute ?? (input.type === 'INICIO' ? 1 : null);
  const teamSide: TeamSide = input.teamSide ?? null;

  if (!input.skipScoreIncrement) {
    if (input.type === 'GOL') {
      if (teamSide === 'HOME') nextHome += 1;
      else if (teamSide === 'AWAY') nextAway += 1;
      if (nextStatus === 'SCHEDULED' || nextStatus === 'HALFTIME') nextStatus = 'LIVE';
    } else if (input.type === 'GOL_ANULADO') {
      if (teamSide === 'HOME') nextHome = Math.max(0, nextHome - 1);
      else if (teamSide === 'AWAY') nextAway = Math.max(0, nextAway - 1);
    } else if (input.type === 'INICIO') {
      nextStatus = 'LIVE';
    } else if (input.type === 'MEDIO_TIEMPO') {
      nextStatus = 'HALFTIME';
    } else if (input.type === 'FINAL') {
      nextStatus = 'FINISHED';
    } else if (input.type === 'TARJETA_ROJA' && nextStatus === 'SCHEDULED') {
      nextStatus = 'LIVE';
    }
  }

  const scoreSnapshot = input.scoreSnapshotOverride ?? `${nextHome}-${nextAway}`;
  const eventKey =
    input.eventKeyOverride ||
    `${match.id}:${input.type}:${resolvedMinute ?? 0}:${teamSide ?? 'NONE'}:${slugPart(input.playerName)}`;

  const existing = await db.queryOne<{
    id: string;
    match_id: string;
    type: MatchEventType;
    team_side: TeamSide;
    player_name: string | null;
    assist_name: string | null;
    minute: number | null;
    detail: string | null;
    score_snapshot: string | null;
    created_at: string;
  }>(
    `SELECT id, match_id, type, team_side, player_name, assist_name, minute, detail, score_snapshot, created_at
     FROM match_events WHERE event_key = $1`,
    [eventKey]
  );

  if (existing) {
    return {
      created: false,
      duplicate: true,
      event: {
        id: existing.id,
        matchId: existing.match_id,
        type: existing.type,
        teamSide: existing.team_side,
        playerName: existing.player_name,
        assistName: existing.assist_name,
        minute: existing.minute,
        detail: existing.detail,
        scoreSnapshot: existing.score_snapshot,
        createdAt: existing.created_at,
      },
      match: {
        id: match.id,
        status: match.status,
        minute: match.minute,
        homeScore: Number(match.home_score),
        awayScore: Number(match.away_score),
      },
      dispatch: { notifiedUsers: 0, pushSent: 0, telegramSent: 0 },
    };
  }

  const eventId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const insertRes = await db.execute(
    `INSERT INTO match_events (
      id, match_id, event_key, type, team_side, player_name, assist_name, minute, detail, score_snapshot, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (event_key) DO NOTHING`,
    [
      eventId,
      match.id,
      eventKey,
      input.type,
      teamSide,
      input.playerName?.trim() || null,
      input.assistName?.trim() || null,
      resolvedMinute,
      input.detail?.trim() || null,
      scoreSnapshot,
      nowIso,
    ]
  );

  if (insertRes.changes === 0) {
    return {
      created: false,
      duplicate: true,
      event: {
        id: eventId,
        matchId: match.id,
        type: input.type,
        teamSide,
        playerName: input.playerName?.trim() || null,
        assistName: input.assistName?.trim() || null,
        minute: resolvedMinute,
        detail: input.detail?.trim() || null,
        scoreSnapshot,
        createdAt: nowIso,
      },
      match: {
        id: match.id,
        status: match.status,
        minute: match.minute,
        homeScore: Number(match.home_score),
        awayScore: Number(match.away_score),
      },
      dispatch: { notifiedUsers: 0, pushSent: 0, telegramSent: 0 },
    };
  }

  if (!input.skipScoreIncrement && input.type !== 'RECORDATORIO') {
    const nextDisplayClock =
      nextStatus === 'HALFTIME'
        ? 'MT'
        : nextStatus === 'FINISHED'
        ? 'FIN'
        : resolvedMinute
        ? `${resolvedMinute}'`
        : match.display_clock;

    await db.execute(
      `UPDATE matches
       SET status = $1, minute = $2, display_clock = $3, home_score = $4, away_score = $5, last_synced_at = $6
       WHERE id = $7`,
      [nextStatus, resolvedMinute, nextDisplayClock, nextHome, nextAway, nowIso, match.id]
    );
  }

  const storedEvent: StoredMatchEvent = {
    id: eventId,
    matchId: match.id,
    type: input.type,
    teamSide,
    playerName: input.playerName?.trim() || null,
    assistName: input.assistName?.trim() || null,
    minute: resolvedMinute,
    detail: input.detail?.trim() || null,
    scoreSnapshot,
    createdAt: nowIso,
  };

  let dispatch = { notifiedUsers: 0, pushSent: 0, telegramSent: 0 };

  if (!input.silent) {
    sseHub.broadcast('match_event', { matchId: match.id, event: storedEvent });
    sseHub.broadcast('match_updated', {
      matchId: match.id,
      status: nextStatus,
      minute: resolvedMinute,
      homeScore: nextHome,
      awayScore: nextAway,
      lastSyncedAt: nowIso,
    });
    dispatch = await dispatchMatchEvent(match.id, storedEvent);
  }

  return {
    created: true,
    duplicate: false,
    event: storedEvent,
    match: {
      id: match.id,
      status: nextStatus,
      minute: resolvedMinute,
      homeScore: nextHome,
      awayScore: nextAway,
    },
    dispatch,
  };
}

async function syncExternalMatch(norm: NormalizedMatch): Promise<{
  createdMatch: boolean;
  newEvents: number;
  notificationsSent: number;
}> {
  const providerName = norm.provider as ExternalProviderName;
  const [homeTeamId, awayTeamId] = await Promise.all([
    resolveOrUpsertTeam(providerName, norm.leagueId, norm.homeTeam),
    resolveOrUpsertTeam(providerName, norm.leagueId, norm.awayTeam),
  ]);

  const existing = await db.queryOne<{
    id: string;
    status: MatchStatus;
    minute: number | null;
    display_clock: string | null;
    home_score: number;
    away_score: number;
  }>('SELECT id, status, minute, display_clock, home_score, away_score FROM matches WHERE id = $1', [
    norm.id,
  ]);

  const nowIso = new Date().toISOString();
  const displayClock = norm.displayClock ?? (norm.minute ? `${norm.minute}'` : null);
  let newEvents = 0;
  let notificationsSent = 0;

  if (!existing) {
    await db.execute(
      `INSERT INTO matches (
        id, provider, league_id, home_team_id, away_team_id, status, minute, display_clock,
        home_score, away_score, kickoff_at, venue, broadcast_pe, last_synced_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (id) DO NOTHING`,
      [
        norm.id,
        norm.provider,
        norm.leagueId,
        homeTeamId,
        awayTeamId,
        norm.status,
        norm.minute,
        displayClock,
        norm.homeScore,
        norm.awayScore,
        norm.kickoffAt,
        norm.venue || null,
        norm.broadcastPe || null,
        nowIso,
      ]
    );

    for (const evt of norm.events) {
      const res = await recordEventAndNotify({
        matchId: norm.id,
        type: evt.type,
        teamSide: evt.teamSide,
        playerName: evt.playerName,
        assistName: evt.assistName,
        minute: evt.minute,
        detail: evt.detail,
        eventKeyOverride: evt.eventKey,
        scoreSnapshotOverride: evt.scoreSnapshot,
        skipScoreIncrement: true,
        silent: true,
      });
      if (res.created) newEvents++;
    }

    sseHub.broadcast('match_updated', { matchId: norm.id, created: true });
    return { createdMatch: true, newEvents, notificationsSent: 0 };
  }

  const prevHome = Number(existing.home_score);
  const prevAway = Number(existing.away_score);
  const wasFinished = existing.status === 'FINISHED';
  const wasLiveOrHt = existing.status === 'LIVE' || existing.status === 'HALFTIME';

  const changed =
    existing.status !== norm.status ||
    existing.minute !== norm.minute ||
    existing.display_clock !== displayClock ||
    prevHome !== norm.homeScore ||
    prevAway !== norm.awayScore;

  await db.execute(
    `UPDATE matches
     SET status = $1, minute = $2, display_clock = $3, home_score = $4, away_score = $5,
         venue = COALESCE($6, venue), last_synced_at = $7
     WHERE id = $8`,
    [
      norm.status,
      norm.minute,
      displayClock,
      norm.homeScore,
      norm.awayScore,
      norm.venue || null,
      nowIso,
      norm.id,
    ]
  );

  // Detección automática de VAR / Gol anulado cuando baja el marcador en juego
  if (wasLiveOrHt && (norm.homeScore < prevHome || norm.awayScore < prevAway)) {
    const varSide: TeamSide = norm.homeScore < prevHome ? 'HOME' : 'AWAY';
    const res = await recordEventAndNotify({
      matchId: norm.id,
      type: 'GOL_ANULADO',
      teamSide: varSide,
      minute: norm.minute,
      detail: 'El marcador fue revertido por revisión VAR',
      eventKeyOverride: `${norm.id}:VAR:${norm.homeScore}-${norm.awayScore}:from-${prevHome}-${prevAway}`,
      scoreSnapshotOverride: `${norm.homeScore}-${norm.awayScore}`,
      skipScoreIncrement: true,
      silent: false,
    });
    if (res.created) {
      newEvents++;
      notificationsSent += res.dispatch.notifiedUsers;
    }
  }

  // Transiciones automáticas de estado
  if (existing.status === 'SCHEDULED' && norm.status === 'LIVE') {
    const res = await recordEventAndNotify({
      matchId: norm.id,
      type: 'INICIO',
      minute: norm.minute ?? 1,
      detail: 'Pitazo inicial',
      eventKeyOverride: `${norm.id}:STATUS:INICIO`,
      scoreSnapshotOverride: `${norm.homeScore}-${norm.awayScore}`,
      skipScoreIncrement: true,
      silent: false,
    });
    if (res.created) {
      newEvents++;
      notificationsSent += res.dispatch.notifiedUsers;
    }
  } else if (existing.status === 'LIVE' && norm.status === 'HALFTIME') {
    const res = await recordEventAndNotify({
      matchId: norm.id,
      type: 'MEDIO_TIEMPO',
      minute: 45,
      detail: 'Descanso',
      eventKeyOverride: `${norm.id}:STATUS:HALFTIME`,
      scoreSnapshotOverride: `${norm.homeScore}-${norm.awayScore}`,
      skipScoreIncrement: true,
      silent: false,
    });
    if (res.created) {
      newEvents++;
      notificationsSent += res.dispatch.notifiedUsers;
    }
  } else if (wasLiveOrHt && norm.status === 'FINISHED') {
    const res = await recordEventAndNotify({
      matchId: norm.id,
      type: 'FINAL',
      minute: norm.minute ?? 90,
      detail: 'Final del partido',
      eventKeyOverride: `${norm.id}:STATUS:FINAL`,
      scoreSnapshotOverride: `${norm.homeScore}-${norm.awayScore}`,
      skipScoreIncrement: true,
      silent: false,
    });
    if (res.created) {
      newEvents++;
      notificationsSent += res.dispatch.notifiedUsers;
    }
  }

  for (const evt of norm.events) {
    const res = await recordEventAndNotify({
      matchId: norm.id,
      type: evt.type,
      teamSide: evt.teamSide,
      playerName: evt.playerName,
      assistName: evt.assistName,
      minute: evt.minute,
      detail: evt.detail,
      eventKeyOverride: evt.eventKey,
      scoreSnapshotOverride: evt.scoreSnapshot,
      skipScoreIncrement: true,
      silent: wasFinished,
    });
    if (res.created) {
      newEvents++;
      notificationsSent += res.dispatch.notifiedUsers;
    }
  }

  if (changed) {
    sseHub.broadcast('match_updated', {
      matchId: norm.id,
      status: norm.status,
      minute: norm.minute,
      displayClock,
      homeScore: norm.homeScore,
      awayScore: norm.awayScore,
      lastSyncedAt: nowIso,
    });
  }

  return { createdMatch: false, newEvents, notificationsSent };
}

async function sendPrematchReminders(): Promise<{ eventsDetected: number; notificationsSent: number }> {
  const nowIso = new Date().toISOString();
  const in30mIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  const soonMatches = await db.query<{ id: string }>(
    `SELECT id FROM matches
     WHERE status = 'SCHEDULED' AND kickoff_at > $1 AND kickoff_at <= $2`,
    [nowIso, in30mIso]
  );

  let eventsDetected = 0;
  let notificationsSent = 0;

  for (const m of soonMatches) {
    const res = await recordEventAndNotify({
      matchId: m.id,
      type: 'RECORDATORIO',
      minute: null,
      detail: 'Faltan menos de 30 minutos para el inicio',
      eventKeyOverride: `${m.id}:PREMATCH:30M`,
      scoreSnapshotOverride: '0-0',
      skipScoreIncrement: true,
      silent: false,
    });
    if (res.created) {
      eventsDetected++;
      notificationsSent += res.dispatch.notifiedUsers;
    }
  }

  return { eventsDetected, notificationsSent };
}

async function runMaintenanceCleanupIfNeeded(): Promise<void> {
  if (Date.now() - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = Date.now();
  const cutoffIso = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  try {
    await db.execute('DELETE FROM notifications_log WHERE created_at < $1', [cutoffIso]);
    await db.execute('DELETE FROM telegram_link_tokens WHERE expires_at < $1', [nowIso]);
    await db.execute(
      `DELETE FROM matches WHERE provider != 'SIMULATOR' AND status = 'FINISHED' AND kickoff_at < $1`,
      [cutoffIso]
    );
  } catch (err) {
    console.warn('[Cleanup] Error en mantenimiento diario:', (err as Error).message);
  }
}

function scheduleNext(mode: 'ACTIVE' | 'IDLE'): void {
  if (timer) clearTimeout(timer);
  const delay = mode === 'ACTIVE' ? ACTIVE_INTERVAL_MS : IDLE_INTERVAL_MS;
  timer = setTimeout(() => {
    void runTick('timer');
  }, delay);
  timer.unref?.();
}

export async function runTick(
  source: 'timer' | 'cron' | 'manual',
  options?: { forceFullAgenda?: boolean }
): Promise<TickResult> {
  if (isTickRunning && lastTickResult) {
    return lastTickResult;
  }

  isTickRunning = true;
  const started = Date.now();
  let matchesSynced = 0;
  let matchesCreated = 0;
  let eventsDetected = 0;
  let notificationsSent = 0;

  try {
    await runMaintenanceCleanupIfNeeded();

    const soonIso = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const activeLeagueRows = await db.query<{ league_id: string }>(
      `SELECT DISTINCT league_id FROM matches
       WHERE provider != 'SIMULATOR'
         AND (status IN ('LIVE', 'HALFTIME') OR (status = 'SCHEDULED' AND kickoff_at <= $1))`,
      [soonIso]
    );

    const enabledProviders = providers.filter((p) => p.isEnabled());
    const externalProviders = enabledProviders.filter((p) => p.name !== 'SIMULATOR');
    const shouldSyncAgenda =
      Boolean(options?.forceFullAgenda) ||
      lastAgendaSyncAt === 0 ||
      Date.now() - lastAgendaSyncAt >= AGENDA_REFRESH_MS;

    let syncType: 'AGENDA' | 'LIVE' | 'IDLE' = 'IDLE';

    if (externalProviders.length > 0) {
      if (shouldSyncAgenda) {
        syncType = 'AGENDA';
        const allLeagueIds = LEAGUES_CATALOG.map((l) => l.id);
        for (const provider of externalProviders) {
          const agenda = await provider.fetchAgenda(allLeagueIds);
          for (const norm of agenda) {
            const out = await syncExternalMatch(norm);
            matchesSynced++;
            if (out.createdMatch) matchesCreated++;
            eventsDetected += out.newEvents;
            notificationsSent += out.notificationsSent;
          }
        }
        lastAgendaSyncAt = Date.now();
      } else if (activeLeagueRows.length > 0) {
        syncType = 'LIVE';
        const targetLeagueIds = activeLeagueRows.map((r) => r.league_id);
        for (const provider of externalProviders) {
          const liveUpdates = await provider.fetchLiveUpdates(targetLeagueIds);
          for (const norm of liveUpdates) {
            const out = await syncExternalMatch(norm);
            matchesSynced++;
            if (out.createdMatch) matchesCreated++;
            eventsDetected += out.newEvents;
            notificationsSent += out.notificationsSent;
          }
        }
      }
    }

    // Recordatorios 30 min antes de iniciar
    const prematch = await sendPrematchReminders();
    eventsDetected += prematch.eventsDetected;
    notificationsSent += prematch.notificationsSent;

    const liveRow = await db.queryOne<{ total: number | string }>(
      `SELECT COUNT(*) as total FROM matches WHERE status IN ('LIVE', 'HALFTIME')`
    );
    const liveMatches = Number(liveRow?.total ?? 0);

    const soonCountRow = await db.queryOne<{ total: number | string }>(
      `SELECT COUNT(*) as total FROM matches WHERE status = 'SCHEDULED' AND kickoff_at <= $1`,
      [soonIso]
    );
    const upcomingSoonMatches = Number(soonCountRow?.total ?? 0);

    const mode: 'ACTIVE' | 'IDLE' = liveMatches > 0 || upcomingSoonMatches > 0 ? 'ACTIVE' : 'IDLE';

    const result: TickResult = {
      ok: true,
      source,
      syncType,
      mode,
      liveMatches,
      upcomingSoonMatches,
      activeProviders: enabledProviders.map((p) => p.name),
      matchesSynced,
      matchesCreated,
      eventsDetected,
      notificationsSent,
      durationMs: Date.now() - started,
      timestamp: new Date().toISOString(),
    };

    lastTickResult = result;
    scheduleNext(mode);
    return result;
  } finally {
    isTickRunning = false;
  }
}

export function startMonitor(): void {
  const activeNames = getActiveProviderNames();
  console.log(
    `[Monitor] Worker adaptativo iniciado (25s activo / 10m reposo). Proveedores: ${activeNames.join(', ')}`
  );
  bootTimer = setTimeout(() => {
    void runTick('timer', { forceFullAgenda: true });
  }, 1500);
  bootTimer.unref?.();
}

export function stopMonitor(): void {
  if (bootTimer) {
    clearTimeout(bootTimer);
    bootTimer = null;
  }
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}

export function getLastTick(): TickResult | null {
  return lastTickResult;
}
