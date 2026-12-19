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

let pollingActive = false;
let pollingOffset = 0;
let pollingAbort: AbortController | null = null;

export function isTelegramConfigured(): boolean {
  return Boolean(env.telegramBotToken);
}

export function getTelegramBotUsername(): string {
  return env.telegramBotUsername;
}

export async function sendTelegramMessage(chatId: string | number, htmlText: string): Promise<boolean> {
  if (!isTelegramConfigured()) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: htmlText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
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
  const token = crypto.randomBytes(5).toString('hex'); // 10 chars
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

export async function handleIncomingUpdate(update: TelegramUpdate): Promise<void> {
  const msg = update.message;
  if (!msg || !msg.text) return;

  const text = msg.text.trim();
  const chatId = String(msg.chat.id);
  const username = msg.from?.username || msg.from?.first_name || null;

  if (text.startsWith('/start')) {
    const parts = text.split(/\s+/);
    const token = parts[1];

    if (!token) {
      await sendTelegramMessage(
        chatId,
        '⚽ <b>¡Bienvenido a AlertaGol!</b>\n\nPara vincular tu cuenta, abre la app → <b>Perfil</b> → <b>Vincular Telegram</b> y toca el botón para enviar tu código único.'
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
      `✅ <b>¡Cuenta vinculada con éxito!</b>\n\nHola <b>${escapeHtml(user.display_name)}</b>, desde ahora recibirás alertas instantáneas de goles, tarjetas rojas e inicios de partido directamente aquí.`
    );
    return;
  }

  if (text.startsWith('/status')) {
    const linked = await db.queryOne<{ display_name: string; email: string }>(
      'SELECT display_name, email FROM users WHERE telegram_chat_id = $1',
      [chatId]
    );
    if (linked) {
      await sendTelegramMessage(
        chatId,
        `🟢 Conectado a <b>AlertaGol</b> como <b>${escapeHtml(linked.display_name)}</b> (${escapeHtml(linked.email)}).`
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
    '🤖 Comandos disponibles:\n/status — Ver cuenta vinculada\n/start &lt;codigo&gt; — Vincular tu cuenta de AlertaGol'
  );
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
