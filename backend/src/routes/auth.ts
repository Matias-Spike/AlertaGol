import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { db } from '../db/adapter';
import { requireAuth, signToken } from '../middleware/auth';
import { isTelegramConfigured } from '../services/telegramService';
import { isWebPushConfigured } from '../services/webPushService';

const router = Router();

const registerSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
  displayName: z.string().trim().min(2, 'Ingresa tu nombre').max(60),
});

const loginSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});

const prefsSchema = z.object({
  notifyGoal: z.boolean().optional(),
  notifyKickoff: z.boolean().optional(),
  notifyRedCard: z.boolean().optional(),
  notifyHalftime: z.boolean().optional(),
  notifyFulltime: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
  telegramEnabled: z.boolean().optional(),
});

async function buildMePayload(userId: string) {
  const user = await db.queryOne<{
    id: string;
    email: string;
    display_name: string;
    role: 'USER' | 'ADMIN';
    telegram_chat_id: string | null;
    telegram_username: string | null;
    created_at: string;
  }>(
    `SELECT id, email, display_name, role, telegram_chat_id, telegram_username, created_at
     FROM users WHERE id = $1`,
    [userId]
  );

  if (!user) return null;

  const prefs = await db.queryOne<{
    notify_goal: number;
    notify_kickoff: number;
    notify_red_card: number;
    notify_halftime: number;
    notify_fulltime: number;
    push_enabled: number;
    telegram_enabled: number;
  }>(
    `SELECT notify_goal, notify_kickoff, notify_red_card, notify_halftime, notify_fulltime, push_enabled, telegram_enabled
     FROM user_alert_preferences WHERE user_id = $1`,
    [userId]
  );

  const favLeagues = await db.query<{ league_id: string }>(
    'SELECT league_id FROM user_favorite_leagues WHERE user_id = $1',
    [userId]
  );
  const favTeams = await db.query<{ team_id: string }>(
    'SELECT team_id FROM user_favorite_teams WHERE user_id = $1',
    [userId]
  );
  const followedMatches = await db.query<{ match_id: string }>(
    'SELECT match_id FROM user_followed_matches WHERE user_id = $1',
    [userId]
  );
  const unreadRow = await db.queryOne<{ total: number | string }>(
    'SELECT COUNT(*) as total FROM notifications_log WHERE user_id = $1 AND read_at IS NULL',
    [userId]
  );
  const pushCountRow = await db.queryOne<{ total: number | string }>(
    'SELECT COUNT(*) as total FROM push_subscriptions WHERE user_id = $1',
    [userId]
  );

  return {
    user: {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
      telegramLinked: Boolean(user.telegram_chat_id),
      telegramUsername: user.telegram_username,
      createdAt: user.created_at,
    },
    preferences: {
      notifyGoal: Number(prefs?.notify_goal ?? 1) === 1,
      notifyKickoff: Number(prefs?.notify_kickoff ?? 1) === 1,
      notifyRedCard: Number(prefs?.notify_red_card ?? 1) === 1,
      notifyHalftime: Number(prefs?.notify_halftime ?? 1) === 1,
      notifyFulltime: Number(prefs?.notify_fulltime ?? 1) === 1,
      pushEnabled: Number(prefs?.push_enabled ?? 1) === 1,
      telegramEnabled: Number(prefs?.telegram_enabled ?? 1) === 1,
    },
    favorites: {
      leagueIds: favLeagues.map((r) => r.league_id),
      teamIds: favTeams.map((r) => r.team_id),
      matchIds: followedMatches.map((r) => r.match_id),
    },
    channels: {
      pushConfigured: isWebPushConfigured(),
      pushDevicesCount: Number(pushCountRow?.total ?? 0),
      telegramConfigured: isTelegramConfigured(),
    },
    unreadCount: Number(unreadRow?.total ?? 0),
  };
}

router.get('/status', async (_req, res) => {
  const countRow = await db.queryOne<{ total: number | string }>('SELECT COUNT(*) as total FROM users');
  res.json({ hasUsers: Number(countRow?.total ?? 0) > 0 });
});

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await db.queryOne<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  if (existing) {
    res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' });
    return;
  }

  const countRow = await db.queryOne<{ total: number | string }>('SELECT COUNT(*) as total FROM users');
  const isFirstUser = Number(countRow?.total ?? 0) === 0;
  const role: 'USER' | 'ADMIN' =
    isFirstUser || (env.adminEmail && email === env.adminEmail) ? 'ADMIN' : 'USER';

  const id = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const nowIso = new Date().toISOString();

  await db.execute(
    `INSERT INTO users (id, email, password_hash, display_name, role, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, email, passwordHash, parsed.data.displayName, role, nowIso]
  );

  await db.execute(
    `INSERT INTO user_alert_preferences (user_id) VALUES ($1)`,
    [id]
  );

  const token = signToken({ id, email, displayName: parsed.data.displayName, role });
  const me = await buildMePayload(id);
  res.status(201).json({ token, ...me });
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await db.queryOne<{
    id: string;
    email: string;
    password_hash: string;
    display_name: string;
    role: 'USER' | 'ADMIN';
  }>('SELECT id, email, password_hash, display_name, role FROM users WHERE email = $1', [email]);

  if (!user) {
    res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    return;
  }

  const token = signToken({
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    role: user.role,
  });
  const me = await buildMePayload(user.id);
  res.json({ token, ...me });
});

router.get('/me', requireAuth, async (req, res) => {
  const me = await buildMePayload(req.user!.id);
  if (!me) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  res.json(me);
});

router.patch('/preferences', requireAuth, async (req, res) => {
  const parsed = prefsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Preferencias inválidas.' });
    return;
  }

  const updates: string[] = [];
  const params: unknown[] = [];
  const map: Array<[keyof z.infer<typeof prefsSchema>, string]> = [
    ['notifyGoal', 'notify_goal'],
    ['notifyKickoff', 'notify_kickoff'],
    ['notifyRedCard', 'notify_red_card'],
    ['notifyHalftime', 'notify_halftime'],
    ['notifyFulltime', 'notify_fulltime'],
    ['pushEnabled', 'push_enabled'],
    ['telegramEnabled', 'telegram_enabled'],
  ];

  for (const [key, col] of map) {
    const val = parsed.data[key];
    if (val !== undefined) {
      params.push(val ? 1 : 0);
      updates.push(`${col} = $${params.length}`);
    }
  }

  if (updates.length > 0) {
    params.push(req.user!.id);
    await db.execute(
      `UPDATE user_alert_preferences SET ${updates.join(', ')} WHERE user_id = $${params.length}`,
      params
    );
  }

  const me = await buildMePayload(req.user!.id);
  res.json(me);
});

export default router;
