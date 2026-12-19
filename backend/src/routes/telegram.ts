import { Router } from 'express';
import { env } from '../config/env';
import { db } from '../db/adapter';
import { requireAuth } from '../middleware/auth';
import {
  createLinkToken,
  handleIncomingUpdate,
  isTelegramConfigured,
  sendTelegramMessage,
  TelegramUpdate,
} from '../services/telegramService';

const router = Router();

router.post('/link-token', requireAuth, async (req, res) => {
  const info = await createLinkToken(req.user!.id);
  res.json(info);
});

router.delete('/unlink', requireAuth, async (req, res) => {
  await db.execute('UPDATE users SET telegram_chat_id = NULL, telegram_username = NULL WHERE id = $1', [
    req.user!.id,
  ]);
  res.json({ ok: true });
});

router.post('/test', requireAuth, async (req, res) => {
  if (!isTelegramConfigured()) {
    res.status(503).json({ error: 'El bot de Telegram aún no está configurado en .env.' });
    return;
  }

  const user = await db.queryOne<{ telegram_chat_id: string | null }>(
    'SELECT telegram_chat_id FROM users WHERE id = $1',
    [req.user!.id]
  );

  if (!user?.telegram_chat_id) {
    res.status(400).json({ error: 'Primero vincula tu cuenta con el bot de Telegram.' });
    return;
  }

  const ok = await sendTelegramMessage(
    user.telegram_chat_id,
    '⚽ <b>¡Prueba de AlertaGol!</b>\nTus alertas instantáneas en Telegram están activas y listas para el próximo gol.'
  );

  res.json({ ok });
});

router.post('/webhook', async (req, res) => {
  if (env.telegramWebhookSecret) {
    const incoming = req.headers['x-telegram-bot-api-secret-token'];
    if (incoming !== env.telegramWebhookSecret) {
      res.status(401).json({ error: 'Unauthorized webhook' });
      return;
    }
  }
  await handleIncomingUpdate(req.body as TelegramUpdate);
  res.json({ ok: true });
});

export default router;
