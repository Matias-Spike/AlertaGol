import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/adapter';
import { requireAuth } from '../middleware/auth';
import { getVapidPublicKey, isWebPushConfigured, sendPushToUser } from '../services/webPushService';

const router = Router();

const subSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

router.get('/vapid-public-key', (_req, res) => {
  res.json({
    configured: isWebPushConfigured(),
    publicKey: getVapidPublicKey(),
  });
});

router.post('/subscribe', requireAuth, async (req, res) => {
  const parsed = subSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Suscripción Push inválida.' });
    return;
  }

  const { endpoint, keys } = parsed.data;
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 200);
  const nowIso = new Date().toISOString();

  await db.execute(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (endpoint) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth,
           user_agent = EXCLUDED.user_agent`,
    [crypto.randomUUID(), req.user!.id, endpoint, keys.p256dh, keys.auth, userAgent, nowIso]
  );

  await db.execute('UPDATE user_alert_preferences SET push_enabled = 1 WHERE user_id = $1', [req.user!.id]);

  res.status(201).json({ ok: true });
});

router.post('/unsubscribe', requireAuth, async (req, res) => {
  const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
  if (endpoint) {
    await db.execute('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [
      endpoint,
      req.user!.id,
    ]);
  }
  res.json({ ok: true });
});

router.post('/test', requireAuth, async (req, res) => {
  if (!isWebPushConfigured()) {
    res.status(503).json({ error: 'Las claves VAPID no están configuradas en el servidor.' });
    return;
  }
  const result = await sendPushToUser(req.user!.id, {
    title: '⚽ ¡Prueba de AlertaGol!',
    body: 'Tus alertas Web Push están funcionando en este dispositivo.',
    url: '/',
    tag: 'golaltoque-test',
  });
  res.json({ ok: result.sent > 0, ...result });
});

export default router;
