import webPush from 'web-push';
import { env } from '../config/env';
import { db } from '../db/adapter';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  data?: Record<string, unknown>;
}

let vapidConfigured = false;

if (env.vapidPublicKey && env.vapidPrivateKey) {
  try {
    webPush.setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey);
    vapidConfigured = true;
    console.log('[WebPush] VAPID configurado correctamente.');
  } catch (err) {
    console.error('[WebPush] Error configurando claves VAPID:', err);
  }
} else {
  console.warn('[WebPush] Sin claves VAPID en .env. Ejecuta `npm run generate:vapid`.');
}

export function isWebPushConfigured(): boolean {
  return vapidConfigured;
}

export function getVapidPublicKey(): string {
  return vapidConfigured ? env.vapidPublicKey : '';
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number; removed: number }> {
  if (!vapidConfigured) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const subs = await db.query<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }>('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1', [userId]);

  if (subs.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const message = JSON.stringify({
    title: payload.title,
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    tag: payload.tag || `golaltoque-${Date.now()}`,
    url: payload.url || '/',
    data: payload.data || {},
  });

  let sent = 0;
  let failed = 0;
  let removed = 0;

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          message
        );
        sent++;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await db.execute('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
          removed++;
        } else {
          failed++;
          console.error(`[WebPush] Fallo enviando a sub ${sub.id}:`, statusCode || err);
        }
      }
    })
  );

  return { sent, failed, removed };
}
