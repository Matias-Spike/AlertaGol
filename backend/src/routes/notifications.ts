import { Router } from 'express';
import { db } from '../db/adapter';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const rows = await db.query<{
    id: string;
    match_id: string;
    event_id: string;
    event_type: string;
    title: string;
    body: string;
    read_at: string | null;
    push_sent: number;
    telegram_sent: number;
    created_at: string;
  }>(
    `SELECT id, match_id, event_id, event_type, title, body, read_at, push_sent, telegram_sent, created_at
     FROM notifications_log
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 50`,
    [req.user!.id]
  );

  const unreadRow = await db.queryOne<{ total: number | string }>(
    'SELECT COUNT(*) as total FROM notifications_log WHERE user_id = $1 AND read_at IS NULL',
    [req.user!.id]
  );

  res.json({
    notifications: rows.map((r) => ({
      id: r.id,
      matchId: r.match_id,
      eventId: r.event_id,
      eventType: r.event_type,
      title: r.title,
      body: r.body,
      readAt: r.read_at,
      pushSent: Number(r.push_sent) === 1,
      telegramSent: Number(r.telegram_sent) === 1,
      createdAt: r.created_at,
    })),
    unreadCount: Number(unreadRow?.total ?? 0),
  });
});

router.post('/read-all', async (req, res) => {
  await db.execute(
    'UPDATE notifications_log SET read_at = $1 WHERE user_id = $2 AND read_at IS NULL',
    [new Date().toISOString(), req.user!.id]
  );
  res.json({ ok: true });
});

router.post('/:id/read', async (req, res) => {
  await db.execute(
    'UPDATE notifications_log SET read_at = $1 WHERE id = $2 AND user_id = $3',
    [new Date().toISOString(), req.params.id, req.user!.id]
  );
  res.json({ ok: true });
});

export default router;
