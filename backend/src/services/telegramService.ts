import crypto from 'node:crypto';
import { env } from '../config/env';
import { db } from '../db/adapter';

interface TelegramUser {
  id: number;
  username?: string;
  first_name?: string;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: { id: number; type: string };
  text?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

export interface TelegramSendOptions {
  buttonText?: string;
  buttonUrl?: string;
}

let pollingActive = false;
let pollingOffset = 0;
let pollingAbort: AbortController | null = null;

export function isTelegramConfigured(): boolean {
  return Boolean(env.telegramBotToken);
}

export function getTelegramBotUsername(): string {
  return env.telegramBotUsername;
}

export async function sendTelegramMessage(
  chatId: string | number,
  htmlText: string,
  options?: TelegramSendOptions
): Promise<boolean> {
  if (!isTelegramConfigured()) return false;
  try {
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    };

    if (options?.buttonText && options?.buttonUrl && options.buttonUrl.startsWith('https://')) {
      payload.reply_markup = {
        inline_keyboard: [[{ text: options.buttonText, url: options.buttonUrl }]],
      };
    }

    const res = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.error(`[Telegram] Error HTTP ${res.status}:`, errBody);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Telegram] Error de red al enviar mensaje:', err);
    return false;
  }
}

export async function createLinkToken(userId: string): Promise<{
  token: string;
  expiresAt: string;
  botUsername: string;
  deepLink: string | null;
  command: string;
  configured: boolean;
}> {
  const token = crypto.randomBytes(5).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await db.execute('DELETE FROM telegram_link_tokens WHERE user_id = $1 AND used_at IS NULL', [userId]);
  await db.execute(
    'INSERT INTO telegram_link_tokens (token, user_id, expires_at, used_at) VALUES ($1, $2, $3, NULL)',
    [token, userId, expiresAt]
  );

  const botUsername = env.telegramBotUsername;
  const deepLink = botUsername ? `https://t.me/${botUsername}?start=${token}` : null;

  return {
    token,
    expiresAt,
    botUsername,
    deepLink,
    command: `/start ${token}`,
    configured: isTelegramConfigured(),
  };
}

function parseMuteDurationMs(arg?: string): number | null {
  if (!arg) return 2 * 60 * 60 * 1000; // default 2h
  const cleaned = arg.trim().toLowerCase();
  if (cleaned === 'off' || cleaned === '0') return 0;
  const match = cleaned.match(/^(\d+)(m|h)$/);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const ms = match[2] === 'm' ? amount * 60 * 1000 : amount * 60 * 60 * 1000;
  return Math.min(ms, 24 * 60 * 60 * 1000);
}

function formatLimaTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Lima',
  });
}

async function handleLiveCommand(chatId: string): Promise<void> {
  const rows = await db.query<{
    id: string;
    home_name: string;
    away_name: string;
    home_score: number;
    away_score: number;
    display_clock: string | null;
    minute: number | null;
    league_name: string;
    channel_pe: string;
  }>(
    `SELECT
       m.id, ht.name AS home_name, at.name AS away_name,
       m.home_score, m.away_score, m.display_clock, m.minute,
       l.name AS league_name,
       COALESCE(m.broadcast_pe, l.default_broadcast_pe) AS channel_pe
     FROM matches m
     JOIN leagues l ON l.id = m.league_id
     JOIN teams ht ON ht.id = m.home_team_id
     JOIN teams at ON at.id = m.away_team_id
     WHERE m.status IN ('LIVE', 'HALFTIME')
     ORDER BY m.kickoff_at ASC
     LIMIT 12`
  );

  if (rows.length === 0) {
    await sendTelegramMessage(
      chatId,
      '⚽ No hay partidos en vivo en este momento.\nUsa <b>/hoy</b> para ver la agenda del día.'
    );
    return;
  }

  const lines = rows.map((r) => {
    const clk = r.display_clock || (r.minute ? `${r.minute}'` : 'EN VIVO');
    return `🔴 <b>${escapeHtml(r.home_name)} ${r.home_score}-${r.away_score} ${escapeHtml(r.away_name)}</b> (${escapeHtml(clk)})\n    <i>${escapeHtml(r.league_name)} • 📺 ${escapeHtml(r.channel_pe)}</i>`;
  });

  const appUrl = env.publicUrl || 'https://alertagol.onrender.com';
  await sendTelegramMessage(
    chatId,
    `🔥 <b>Partidos En Vivo (${rows.length})</b>\n\n${lines.join('\n\n')}`,
    { buttonText: '📲 Abrir AlertaGol', buttonUrl: appUrl }
  );
}

async function handleTodayCommand(chatId: string): Promise<void> {
  const user = await db.queryOne<{ id: string }>(
    'SELECT id FROM users WHERE telegram_chat_id = $1',
    [chatId]
  );

  const now = new Date();
  const startIso = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString();
  const endIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  const rows = await db.query<{
    id: string;
    league_id: string;
    home_team_id: string;
    away_team_id: string;
    home_name: string;
    away_name: string;
    home_score: number;
    away_score: number;
    status: string;
    kickoff_at: string;
    league_name: string;
    channel_pe: string;
  }>(
    `SELECT
       m.id, m.league_id, m.home_team_id, m.away_team_id,
       ht.name AS home_name, at.name AS away_name,
       m.home_score, m.away_score, m.status, m.kickoff_at,
       l.name AS league_name,
       COALESCE(m.broadcast_pe, l.default_broadcast_pe) AS channel_pe
     FROM matches m
     JOIN leagues l ON l.id = m.league_id
     JOIN teams ht ON ht.id = m.home_team_id
     JOIN teams at ON at.id = m.away_team_id
     WHERE m.kickoff_at BETWEEN $1 AND $2
     ORDER BY m.kickoff_at ASC
     LIMIT 15`,
    [startIso, endIso]
  );

  if (rows.length === 0) {
    await sendTelegramMessage(chatId, '📅 No hay partidos programados para las próximas 24 horas.');
    return;
  }

  let favSet = new Set<string>();
  if (user) {
    const [fl, ft] = await Promise.all([
      db.query<{ league_id: string }>('SELECT league_id FROM user_favorite_leagues WHERE user_id = $1', [user.id]),
      db.query<{ team_id: string }>('SELECT team_id FROM user_favorite_teams WHERE user_id = $1', [user.id]),
    ]);
    for (const r of fl) favSet.add(r.league_id);
    for (const r of ft) favSet.add(r.team_id);
  }

  const ordered = [...rows].sort((a, b) => {
    const aFav = favSet.has(a.league_id) || favSet.has(a.home_team_id) || favSet.has(a.away_team_id) ? 0 : 1;
    const bFav = favSet.has(b.league_id) || favSet.has(b.home_team_id) || favSet.has(b.away_team_id) ? 0 : 1;
    return aFav - bFav;
  });

  const lines = ordered.slice(0, 10).map((r) => {
    const star = favSet.has(r.league_id) || favSet.has(r.home_team_id) || favSet.has(r.away_team_id) ? '⭐ ' : '';
    const state =
      r.status === 'SCHEDULED'
        ? `🕒 ${formatLimaTime(r.kickoff_at)}`
        : r.status === 'FINISHED'
        ? `FIN (${r.home_score}-${r.away_score})`
        : `🔴 ${r.home_score}-${r.away_score}`;
    return `${star}<b>${escapeHtml(r.home_name)} vs ${escapeHtml(r.away_name)}</b> — ${state}\n    <i>${escapeHtml(r.league_name)} • 📺 ${escapeHtml(r.channel_pe)}</i>`;
  });

  const appUrl = env.publicUrl || 'https://alertagol.onrender.com';
  await sendTelegramMessage(chatId, `📅 <b>Agenda de Hoy (hora Perú)</b>\n\n${lines.join('\n\n')}`, {
    buttonText: 'Ver agenda completa',
    buttonUrl: `${appUrl}/upcoming`,
  });
}

async function handleFavoritesCommand(chatId: string): Promise<void> {
  const user = await db.queryOne<{ id: string; display_name: string }>(
    'SELECT id, display_name FROM users WHERE telegram_chat_id = $1',
    [chatId]
  );
  if (!user) {
    await sendTelegramMessage(chatId, '⚪ Vincula tu cuenta primero en <b>AlertaGol → Perfil → Telegram</b>.');
    return;
  }

  const [teams, leagues] = await Promise.all([
    db.query<{ name: string }>(
      `SELECT t.name FROM user_favorite_teams ft JOIN teams t ON t.id = ft.team_id WHERE ft.user_id = $1 ORDER BY t.name`,
      [user.id]
    ),
    db.query<{ name: string }>(
      `SELECT l.name FROM user_favorite_leagues fl JOIN leagues l ON l.id = fl.league_id WHERE fl.user_id = $1 ORDER BY l.name`,
      [user.id]
    ),
  ]);

  const teamText = teams.length ? teams.map((t) => `• ${escapeHtml(t.name)}`).join('\n') : 'Sin equipos aún';
  const leagueText = leagues.length ? leagues.map((l) => `• ${escapeHtml(l.name)}`).join('\n') : 'Sin ligas aún';

  await sendTelegramMessage(
    chatId,
    `⭐ <b>Favoritos de ${escapeHtml(user.display_name)}</b>\n\n<b>Equipos:</b>\n${teamText}\n\n<b>Ligas:</b>\n${leagueText}`
  );
}

async function handleMuteCommand(chatId: string, arg?: string): Promise<void> {
  const user = await db.queryOne<{ id: string }>(
    'SELECT id FROM users WHERE telegram_chat_id = $1',
    [chatId]
  );
  if (!user) {
    await sendTelegramMessage(chatId, '⚪ Vincula tu cuenta primero en <b>AlertaGol → Perfil → Telegram</b>.');
    return;
  }

  const ms = parseMuteDurationMs(arg);
  if (ms === null) {
    await sendTelegramMessage(
      chatId,
      'Uso: <code>/silenciar 2h</code>, <code>/silenciar 30m</code>, <code>/silenciar 8h</code> o <code>/activar</code>.'
    );
    return;
  }

  if (ms === 0) {
    await db.execute('UPDATE user_alert_preferences SET muted_until = NULL WHERE user_id = $1', [user.id]);
    await sendTelegramMessage(chatId, '🔔 <b>Alertas reactivadas.</b> Volverás a recibir goles al instante.');
    return;
  }

  const untilIso = new Date(Date.now() + ms).toISOString();
  await db.execute('UPDATE user_alert_preferences SET muted_until = $1 WHERE user_id = $2', [
    untilIso,
    user.id,
  ]);
  await sendTelegramMessage(
    chatId,
    `🔕 <b>Alertas silenciadas hasta las ${formatLimaTime(untilIso)}</b> (hora Perú).\nUsa <b>/activar</b> para reanudarlas antes.`
  );
}

export async function handleIncomingUpdate(update: TelegramUpdate): Promise<void> {
  const msg = update.message;
  if (!msg || !msg.text) return;

  const text = msg.text.trim();
  const chatId = String(msg.chat.id);
  const username = msg.from?.username || msg.from?.first_name || null;
  const parts = text.split(/\s+/);
  const cmd = parts[0].split('@')[0].toLowerCase();

  if (cmd === '/start') {
    const token = parts[1];

    if (!token) {
      await sendTelegramMessage(
        chatId,
        '⚽ <b>¡Bienvenido a AlertaGol!</b>\n\nPara vincular tu cuenta, abre la app → <b>Perfil</b> → <b>Vincular Telegram</b> y toca el botón para enviar tu código único.\n\nComandos rápidos:\n/vivo — Partidos en vivo ahora\n/hoy — Agenda de hoy\n/favoritos — Tus equipos y ligas\n/silenciar 2h — Pausar alertas\n/activar — Reanudar alertas'
      );
      return;
    }

    const row = await db.queryOne<{
      token: string;
      user_id: string;
      expires_at: string;
      used_at: string | null;
    }>('SELECT token, user_id, expires_at, used_at FROM telegram_link_tokens WHERE token = $1', [token]);

    if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      await sendTelegramMessage(
        chatId,
        '⚠️ Este código de vinculación es inválido o ya expiró.\n\nGenera uno nuevo desde <b>AlertaGol → Perfil → Telegram</b>.'
      );
      return;
    }

    const user = await db.queryOne<{ id: string; display_name: string }>(
      'SELECT id, display_name FROM users WHERE id = $1',
      [row.user_id]
    );

    if (!user) {
      await sendTelegramMessage(chatId, '⚠️ No se encontró la cuenta asociada a este código.');
      return;
    }

    await db.execute(
      'UPDATE users SET telegram_chat_id = $1, telegram_username = $2 WHERE id = $3',
      [chatId, username, user.id]
    );
    await db.execute('UPDATE user_alert_preferences SET telegram_enabled = 1 WHERE user_id = $1', [user.id]);
    await db.execute('UPDATE telegram_link_tokens SET used_at = $1 WHERE token = $2', [
      new Date().toISOString(),
      token,
    ]);

    await sendTelegramMessage(
      chatId,
      `✅ <b>¡Cuenta vinculada con éxito!</b>\n\nHola <b>${escapeHtml(user.display_name)}</b>, desde ahora recibirás alertas instantáneas de goles, tarjetas rojas, VAR y recordatorios directamente aquí.\n\nPrueba <b>/vivo</b> o <b>/hoy</b>.`
    );
    return;
  }

  if (cmd === '/vivo') {
    await handleLiveCommand(chatId);
    return;
  }

  if (cmd === '/hoy') {
    await handleTodayCommand(chatId);
    return;
  }

  if (cmd === '/favoritos') {
    await handleFavoritesCommand(chatId);
    return;
  }

  if (cmd === '/silenciar') {
    await handleMuteCommand(chatId, parts[1]);
    return;
  }

  if (cmd === '/activar') {
    await handleMuteCommand(chatId, 'off');
    return;
  }

  if (cmd === '/status') {
    const linked = await db.queryOne<{
      display_name: string;
      email: string;
      muted_until: string | null;
    }>(
      `SELECT u.display_name, u.email, p.muted_until
       FROM users u
       LEFT JOIN user_alert_preferences p ON p.user_id = u.id
       WHERE u.telegram_chat_id = $1`,
      [chatId]
    );
    if (linked) {
      const mutedActive = linked.muted_until && new Date(linked.muted_until).getTime() > Date.now();
      const muteLine = mutedActive
        ? `\n🔕 Silenciado hasta las <b>${formatLimaTime(linked.muted_until!)}</b> (usa /activar)`
        : '\n🔔 Alertas activas';
      await sendTelegramMessage(
        chatId,
        `🟢 Conectado a <b>AlertaGol</b> como <b>${escapeHtml(linked.display_name)}</b> (${escapeHtml(linked.email)}).${muteLine}`
      );
    } else {
      await sendTelegramMessage(
        chatId,
        '⚪ Este chat aún no está vinculado. Ve a <b>AlertaGol → Perfil</b> para enlazarlo en 1 clic.'
      );
    }
    return;
  }

  await sendTelegramMessage(
    chatId,
    '🤖 <b>Comandos de AlertaGol:</b>\n/vivo — Marcadores en vivo\n/hoy — Partidos de hoy\n/favoritos — Tus equipos y ligas\n/silenciar 2h — Pausar alertas\n/activar — Reanudar alertas\n/status — Ver cuenta vinculada'
  );
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function registerBotCommands(): Promise<void> {
  try {
    await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/setMyCommands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        commands: [
          { command: 'vivo', description: 'Ver partidos en vivo ahora' },
          { command: 'hoy', description: 'Agenda de partidos de hoy' },
          { command: 'favoritos', description: 'Ver tus equipos y ligas' },
          { command: 'silenciar', description: 'Pausar alertas (ej. /silenciar 2h)' },
          { command: 'activar', description: 'Reactivar alertas al instante' },
          { command: 'status', description: 'Ver estado de tu cuenta' },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // no fatal
  }
}

async function pollLoop(): Promise<void> {
  while (pollingActive && isTelegramConfigured()) {
    try {
      pollingAbort = new AbortController();
      const url = `https://api.telegram.org/bot${env.telegramBotToken}/getUpdates?timeout=25&offset=${pollingOffset}`;
      const res = await fetch(url, { signal: pollingAbort.signal });
      if (!res.ok) {
        await sleep(5000);
        continue;
      }
      const data = (await res.json()) as { ok: boolean; result?: TelegramUpdate[] };
      if (data.ok && Array.isArray(data.result)) {
        for (const update of data.result) {
          pollingOffset = update.update_id + 1;
          await handleIncomingUpdate(update);
        }
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') break;
      await sleep(5000);
    }
  }
}

async function registerWebhook(webhookUrl: string): Promise<void> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: env.telegramWebhookSecret || undefined,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.warn(`[Telegram] No se pudo registrar webhook (HTTP ${res.status}):`, errBody);
      return;
    }
    console.log(`[Telegram] Webhook HTTPS registrado automáticamente: ${webhookUrl}`);
  } catch (err) {
    console.warn('[Telegram] Error registrando webhook:', (err as Error).message);
  }
}

async function clearWebhookForPolling(): Promise<void> {
  try {
    await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/deleteWebhook`, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // no fatal
  }
}

export function startPollingIfNeeded(): void {
  if (!isTelegramConfigured()) {
    console.log('[Telegram] Sin TELEGRAM_BOT_TOKEN en .env (modo inactivo, listo para pegar token).');
    return;
  }
  void registerBotCommands();
  if (env.resolvedTelegramWebhookUrl) {
    void registerWebhook(env.resolvedTelegramWebhookUrl);
    return;
  }
  if (pollingActive) return;
  pollingActive = true;
  console.log('[Telegram] Long-polling iniciado para desarrollo local.');
  void clearWebhookForPolling().then(() => pollLoop());
}

export function stopPolling(): void {
  pollingActive = false;
  pollingAbort?.abort();
  pollingAbort = null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
