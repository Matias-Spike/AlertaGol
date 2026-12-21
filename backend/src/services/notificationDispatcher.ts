import crypto from 'node:crypto';
import { env } from '../config/env';
import { db } from '../db/adapter';
import { MatchEventType, TeamSide } from '../providers/types';
import { sseHub } from './sseHub';
import { escapeHtml, isTelegramConfigured, sendTelegramMessage } from './telegramService';
import { sendPushToUser } from './webPushService';

export interface StoredMatchEvent {
  id: string;
  matchId: string;
  type: MatchEventType;
  teamSide: TeamSide;
  playerName: string | null;
  assistName: string | null;
  minute: number | null;
  detail: string | null;
  scoreSnapshot: string | null;
  createdAt: string;
}

interface MatchContextRow {
  id: string;
  league_id: string;
  league_name: string;
  default_broadcast_pe: string;
  broadcast_pe: string | null;
  home_team_id: string;
  home_team_name: string;
  away_team_id: string;
  away_team_name: string;
  home_score: number;
  away_score: number;
}

interface SubscriberRow {
  id: string;
  telegram_chat_id: string | null;
  push_enabled: number;
  telegram_enabled: number;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  muted_until: string | null;
}

const PREF_COLUMN_BY_TYPE: Record<MatchEventType, string> = {
  GOL: 'notify_goal',
  GOL_ANULADO: 'notify_var',
  INICIO: 'notify_kickoff',
  TARJETA_ROJA: 'notify_red_card',
  MEDIO_TIEMPO: 'notify_halftime',
  FINAL: 'notify_fulltime',
  RECORDATORIO: 'notify_prematch',
};

function currentLimaMinutes(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Lima',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return hh * 60 + mm;
}

function parseHhmmToMinutes(hhmm: string | null): number | null {
  if (!hhmm) return null;
  const m = hhmm.match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function isInQuietHours(startStr: string | null, endStr: string | null, nowMin: number): boolean {
  const start = parseHhmmToMinutes(startStr);
  const end = parseHhmmToMinutes(endStr);
  if (start === null || end === null || start === end) return false;
  if (start < end) {
    return nowMin >= start && nowMin < end;
  }
  // Cruza medianoche (ej. 23:00 → 07:00)
  return nowMin >= start || nowMin < end;
}

function formatNotificationText(
  match: MatchContextRow,
  event: StoredMatchEvent
): { title: string; body: string; telegramHtml: string } {
  const score = event.scoreSnapshot || `${match.home_score}-${match.away_score}`;
  const minLabel = event.minute ? `${event.minute}'` : '';
  const channelPe = match.broadcast_pe || match.default_broadcast_pe;
  const eventTeamName =
    event.teamSide === 'HOME'
      ? match.home_team_name
      : event.teamSide === 'AWAY'
      ? match.away_team_name
      : null;

  let title = '';
  let body = '';

  switch (event.type) {
    case 'GOL': {
      title = `⚽ ¡GOL de ${eventTeamName || 'un equipo'}! (${score})`;
      const scorer = event.playerName ? `${event.playerName} ` : '';
      const assist = event.assistName ? ` (asist. ${event.assistName})` : '';
      body = `${match.home_team_name} ${score} ${match.away_team_name}${minLabel ? ` • ${minLabel}` : ''}${
        scorer ? ` — ${scorer.trim()}${assist}` : ''
      }`;
      break;
    }
    case 'GOL_ANULADO':
      title = `📺 VAR: ¡Gol anulado! (${score})`;
      body = `${match.home_team_name} ${score} ${match.away_team_name}${minLabel ? ` • ${minLabel}` : ''}${
        event.detail ? ` — ${event.detail}` : ''
      }`;
      break;
    case 'INICIO':
      title = `🟢 ¡Inició el partido!`;
      body = `${match.home_team_name} vs ${match.away_team_name} • 📺 ${channelPe}`;
      break;
    case 'RECORDATORIO':
      title = `⏰ ¡En breve juega ${match.home_team_name} vs ${match.away_team_name}!`;
      body = `${match.league_name} • 📺 Dónde ver: ${channelPe}`;
      break;
    case 'TARJETA_ROJA':
      title = `🟥 ¡Tarjeta Roja para ${eventTeamName || match.league_name}!`;
      body = `${event.playerName ? `${event.playerName} expulsado • ` : ''}${match.home_team_name} ${score} ${match.away_team_name}${
        minLabel ? ` (${minLabel})` : ''
      }`;
      break;
    case 'MEDIO_TIEMPO':
      title = `⏸️ Medio Tiempo (${score})`;
      body = `${match.home_team_name} ${score} ${match.away_team_name} • ${match.league_name}`;
      break;
    case 'FINAL':
      title = `🏁 Final del Partido (${score})`;
      body = `${match.home_team_name} ${score} ${match.away_team_name} • ${match.league_name}`;
      break;
  }

  if (event.detail && event.type !== 'GOL' && event.type !== 'GOL_ANULADO' && event.type !== 'RECORDATORIO') {
    body = `${body} — ${event.detail}`;
  }

  const telegramHtml = `<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}\n<i>${escapeHtml(match.league_name)}</i>`;
  return { title, body, telegramHtml };
}

export async function dispatchMatchEvent(
  matchId: string,
  event: StoredMatchEvent
): Promise<{ notifiedUsers: number; pushSent: number; telegramSent: number }> {
  const match = await db.queryOne<MatchContextRow>(
    `SELECT
       m.id, m.league_id, l.name AS league_name,
       l.default_broadcast_pe, m.broadcast_pe,
       m.home_team_id, ht.name AS home_team_name,
       m.away_team_id, at.name AS away_team_name,
       m.home_score, m.away_score
     FROM matches m
     JOIN leagues l ON l.id = m.league_id
     JOIN teams ht ON ht.id = m.home_team_id
     JOIN teams at ON at.id = m.away_team_id
     WHERE m.id = $1`,
    [matchId]
  );

  if (!match) {
    return { notifiedUsers: 0, pushSent: 0, telegramSent: 0 };
  }

  const prefColumn = PREF_COLUMN_BY_TYPE[event.type];

  const subscribers = await db.query<SubscriberRow>(
    `SELECT DISTINCT
       u.id,
       u.telegram_chat_id,
       p.push_enabled,
       p.telegram_enabled,
       p.quiet_hours_start,
       p.quiet_hours_end,
       p.muted_until
     FROM users u
     JOIN user_alert_preferences p ON p.user_id = u.id
     LEFT JOIN user_followed_matches fm ON fm.user_id = u.id AND fm.match_id = $1
     LEFT JOIN user_favorite_teams ft ON ft.user_id = u.id AND ft.team_id IN ($2, $3)
     LEFT JOIN user_favorite_leagues fl ON fl.user_id = u.id AND fl.league_id = $4
     WHERE (fm.match_id IS NOT NULL OR ft.team_id IS NOT NULL OR fl.league_id IS NOT NULL)
       AND p.${prefColumn} = 1`,
    [match.id, match.home_team_id, match.away_team_id, match.league_id]
  );

  if (subscribers.length === 0) {
    return { notifiedUsers: 0, pushSent: 0, telegramSent: 0 };
  }

  const { title, body, telegramHtml } = formatNotificationText(match, event);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const nowLimaMin = currentLimaMinutes();
  const appBaseUrl = env.publicUrl || 'https://alertagol.onrender.com';
  const matchButtonUrl = `${appBaseUrl}/match/${match.id}`;

  let notifiedUsers = 0;
  let pushSent = 0;
  let telegramSent = 0;

  await Promise.allSettled(
    subscribers.map(async (sub) => {
      const notifId = crypto.randomUUID();
      const inserted = await db.execute(
        `INSERT INTO notifications_log (
          id, user_id, match_id, event_id, event_type, title, body, read_at, push_sent, telegram_sent, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, 0, 0, $8)
         ON CONFLICT (user_id, event_id) DO NOTHING`,
        [notifId, sub.id, match.id, event.id, event.type, title, body, nowIso]
      );

      if (inserted.changes === 0) return;
      notifiedUsers++;

      // Respetar silencio temporal (/silenciar) y horario No Molestar
      const isMuted = Boolean(sub.muted_until && new Date(sub.muted_until).getTime() > nowMs);
      const isQuiet = isInQuietHours(sub.quiet_hours_start, sub.quiet_hours_end, nowLimaMin);
      const suppressExternal = isMuted || isQuiet;

      let didPush = 0;
      let didTelegram = 0;

      if (!suppressExternal) {
        const jobs: Promise<void>[] = [];

        if (Number(sub.push_enabled) === 1) {
          jobs.push(
            sendPushToUser(sub.id, {
              title,
              body,
              url: `/match/${match.id}`,
              tag: `match-${match.id}-${event.type}-${event.minute ?? 'x'}`,
              data: { matchId: match.id, eventId: event.id, eventType: event.type },
            }).then((res) => {
              if (res.sent > 0) {
                didPush = 1;
                pushSent += res.sent;
              }
            })
          );
        }

        if (Number(sub.telegram_enabled) === 1 && sub.telegram_chat_id && isTelegramConfigured()) {
          jobs.push(
            sendTelegramMessage(sub.telegram_chat_id, telegramHtml, {
              buttonText: '📊 Ver minuto a minuto',
              buttonUrl: matchButtonUrl,
            }).then((ok) => {
              if (ok) {
                didTelegram = 1;
                telegramSent++;
              }
            })
          );
        }

        await Promise.allSettled(jobs);

        if (didPush || didTelegram) {
          await db.execute(
            'UPDATE notifications_log SET push_sent = $1, telegram_sent = $2 WHERE id = $3',
            [didPush, didTelegram, notifId]
          );
        }
      }

      sseHub.sendToUser(sub.id, 'notification_created', {
        id: notifId,
        matchId: match.id,
        eventId: event.id,
        eventType: event.type,
        title,
        body,
        createdAt: nowIso,
      });
    })
  );

  return { notifiedUsers, pushSent, telegramSent };
}
