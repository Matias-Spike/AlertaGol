import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { db } from '../db/adapter';
import { requireAuth, signToken } from '../middleware/auth';
import {
  createPasswordResetCode,
  verifyAndConsumeResetCode,
} from '../services/passwordResetService';
import { isTelegramConfigured, sendTelegramMessage } from '../services/telegramService';
import { isWebPushConfigured } from '../services/webPushService';

const router = Router();

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const registerSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
  displayName: z.string().trim().min(2, 'Ingresa tu nombre').max(60),
});

const loginSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido'),
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido'),
  code: z.string().trim().min(6, 'Ingresa el código de 6 dígitos').max(10),
  newPassword: z.string().min(6, 'La nueva contraseña debe tener al menos 6 caracteres'),
});

const prefsSchema = z.object({
  notifyGoal: z.boolean().optional(),
  notifyKickoff: z.boolean().optional(),
  notifyRedCard: z.boolean().optional(),
  notifyHalftime: z.boolean().optional(),
  notifyFulltime: z.boolean().optional(),
  notifyPrematch: z.boolean().optional(),
  notifyVar: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
  telegramEnabled: z.boolean().optional(),
  quietHoursStart: z
    .string()
    .trim()
    .regex(hhmmRegex, 'Formato inválido (usa HH:MM)')
    .nullable()
    .optional(),
  quietHoursEnd: z
    .string()
    .trim()
    .regex(hhmmRegex, 'Formato inválido (usa HH:MM)')
    .nullable()
    .optional(),
  mutedUntil: z.string().datetime().nullable().optional(),
});

const profileSchema = z.object({
  displayName: z.string().trim().min(2, 'Ingresa tu nombre').max(60).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, 'La nueva contraseña debe tener al menos 6 caracteres').optional(),
});

async function buildMePayload(userId: string) {
  const user = await db.queryOne<{
    id: string;
    email: string;
    display_name: string;
    role: 'USER' | 'ADMIN';
    telegram_chat_id: string | null;
    telegram_username: string | null;
    onboarding_completed: number | null;
    created_at: string;
  }>(
    `SELECT id, email, display_name, role, telegram_chat_id, telegram_username, onboarding_completed, created_at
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
    notify_prematch: number | null;
    notify_var: number | null;
    push_enabled: number;
    telegram_enabled: number;
    quiet_hours_start: string | null;
    quiet_hours_end: string | null;
    muted_until: string | null;
  }>(
    `SELECT
       notify_goal, notify_kickoff, notify_red_card, notify_halftime, notify_fulltime,
       notify_prematch, notify_var, push_enabled, telegram_enabled,
       quiet_hours_start, quiet_hours_end, muted_until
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
      onboardingCompleted: Number(user.onboarding_completed ?? 0) === 1,
      createdAt: user.created_at,
    },
    preferences: {
      notifyGoal: Number(prefs?.notify_goal ?? 1) === 1,
      notifyKickoff: Number(prefs?.notify_kickoff ?? 1) === 1,
      notifyRedCard: Number(prefs?.notify_red_card ?? 1) === 1,
      notifyHalftime: Number(prefs?.notify_halftime ?? 1) === 1,
      notifyFulltime: Number(prefs?.notify_fulltime ?? 1) === 1,
      notifyPrematch: Number(prefs?.notify_prematch ?? 1) === 1,
      notifyVar: Number(prefs?.notify_var ?? 1) === 1,
      pushEnabled: Number(prefs?.push_enabled ?? 1) === 1,
      telegramEnabled: Number(prefs?.telegram_enabled ?? 1) === 1,
      quietHoursStart: prefs?.quiet_hours_start ?? null,
      quietHoursEnd: prefs?.quiet_hours_end ?? null,
      mutedUntil: prefs?.muted_until ?? null,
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
    `INSERT INTO users (id, email, password_hash, display_name, role, onboarding_completed, created_at)
     VALUES ($1, $2, $3, $4, $5, 0, $6)`,
    [id, email, passwordHash, parsed.data.displayName, role, nowIso]
  );

  await db.execute('INSERT INTO user_alert_preferences (user_id) VALUES ($1)', [id]);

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

router.post('/forgot-password', async (req, res) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ingresa un correo válido' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await db.queryOne<{
    id: string;
    telegram_chat_id: string | null;
  }>('SELECT id, telegram_chat_id FROM users WHERE email = $1', [email]);

  if (user?.telegram_chat_id && isTelegramConfigured()) {
    const { code } = await createPasswordResetCode(user.id, 'TELEGRAM');
    const sent = await sendTelegramMessage(
      user.telegram_chat_id,
      `🔐 <b>Código de recuperación — AlertaGol</b>\n\nTu código de 6 dígitos es:\n<code>${code}</code>\n\nVálido por 15 minutos. Escríbelo en la app para crear tu nueva contraseña.\n<i>Si no solicitaste este código, ignora este mensaje.</i>`
    );

    if (sent) {
      res.json({
        ok: true,
        sentViaTelegram: true,
        message:
          '¡Listo! Te enviamos un código de 6 dígitos a tu Telegram (@AlertaGolAppBot). Revisa tu chat y escríbelo abajo.',
      });
      return;
    }
  }

  res.json({
    ok: true,
    sentViaTelegram: false,
    message:
      'Si tu cuenta tiene Telegram vinculado, revisa @AlertaGolAppBot. Si no usas Telegram, pídele un código temporal al administrador y escríbelo abajo.',
  });
});

router.post('/reset-password', async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await db.queryOne<{
    id: string;
    email: string;
    display_name: string;
    role: 'USER' | 'ADMIN';
  }>('SELECT id, email, display_name, role FROM users WHERE email = $1', [email]);

  if (!user) {
    res.status(400).json({ error: 'Código incorrecto o vencido. Solicita uno nuevo.' });
    return;
  }

  const check = await verifyAndConsumeResetCode(user.id, parsed.data.code);
  if (!check.ok) {
    res.status(400).json({ error: check.error || 'Código incorrecto o vencido.' });
    return;
  }

  const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await db.execute('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, user.id]);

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

router.post('/onboarding-complete', requireAuth, async (req, res) => {
  await db.execute('UPDATE users SET onboarding_completed = 1 WHERE id = $1', [req.user!.id]);
  const me = await buildMePayload(req.user!.id);
  res.json(me);
});

router.patch('/profile', requireAuth, async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos' });
    return;
  }

  const { displayName, currentPassword, newPassword } = parsed.data;

  if (newPassword) {
    if (!currentPassword) {
      res.status(400).json({ error: 'Ingresa tu contraseña actual para cambiarla.' });
      return;
    }
    const userRow = await db.queryOne<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [req.user!.id]
    );
    if (!userRow) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const ok = await bcrypt.compare(currentPassword, userRow.password_hash);
    if (!ok) {
      res.status(401).json({ error: 'La contraseña actual no es correcta.' });
      return;
    }
    const newHash = await bcrypt.hash(newPassword, 10);
    await db.execute('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, req.user!.id]);
  }

  if (displayName) {
    await db.execute('UPDATE users SET display_name = $1 WHERE id = $2', [displayName, req.user!.id]);
  }

  const me = await buildMePayload(req.user!.id);
  res.json(me);
});

router.patch('/preferences', requireAuth, async (req, res) => {
  const parsed = prefsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Preferencias inválidas.' });
    return;
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  const boolMap: Array<[keyof z.infer<typeof prefsSchema>, string]> = [
    ['notifyGoal', 'notify_goal'],
    ['notifyKickoff', 'notify_kickoff'],
    ['notifyRedCard', 'notify_red_card'],
    ['notifyHalftime', 'notify_halftime'],
    ['notifyFulltime', 'notify_fulltime'],
    ['notifyPrematch', 'notify_prematch'],
    ['notifyVar', 'notify_var'],
    ['pushEnabled', 'push_enabled'],
    ['telegramEnabled', 'telegram_enabled'],
  ];

  for (const [key, col] of boolMap) {
    const val = parsed.data[key];
    if (val !== undefined) {
      params.push(val ? 1 : 0);
      updates.push(`${col} = $${params.length}`);
    }
  }

  const nullableMap: Array<[keyof z.infer<typeof prefsSchema>, string]> = [
    ['quietHoursStart', 'quiet_hours_start'],
    ['quietHoursEnd', 'quiet_hours_end'],
    ['mutedUntil', 'muted_until'],
  ];

  for (const [key, col] of nullableMap) {
    if (Object.prototype.hasOwnProperty.call(parsed.data, key)) {
      params.push(parsed.data[key] ?? null);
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
