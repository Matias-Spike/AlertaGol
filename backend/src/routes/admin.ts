import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/adapter';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { getActiveProviderNames, getLastTick, recordEventAndNotify, runTick } from '../services/matchMonitor';
import { createPasswordResetCode } from '../services/passwordResetService';
import { sseHub } from '../services/sseHub';

const router = Router();
router.use(requireAuth, requireAdmin);

const optionalHttpsUrl = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'El enlace oficial debe comenzar con https://' }
  );

const createMatchSchema = z.object({
  leagueId: z.string().min(1),
  homeTeamId: z.string().min(1),
  awayTeamId: z.string().min(1),
  status: z.enum(['SCHEDULED', 'LIVE', 'HALFTIME', 'FINISHED']).default('LIVE'),
  minute: z.number().int().min(1).max(130).nullable().optional(),
  venue: z.string().trim().max(120).optional().nullable(),
  broadcastPe: z.string().trim().max(120).optional().nullable(),
  officialStreamUrl: optionalHttpsUrl,
  officialStreamLabel: z.string().trim().max(80).optional().nullable(),
});

const patchMatchSchema = z.object({
  status: z.enum(['SCHEDULED', 'LIVE', 'HALFTIME', 'FINISHED', 'POSTPONED']).optional(),
  minute: z.number().int().min(0).max(130).nullable().optional(),
  broadcastPe: z.string().trim().max(120).optional().nullable(),
  officialStreamUrl: optionalHttpsUrl,
  officialStreamLabel: z.string().trim().max(80).optional().nullable(),
  venue: z.string().trim().max(120).optional().nullable(),
});

const eventSchema = z.object({
  type: z.enum([
    'GOL',
    'GOL_ANULADO',
    'INICIO',
    'TARJETA_ROJA',
    'MEDIO_TIEMPO',
    'FINAL',
    'RECORDATORIO',
  ]),
  teamSide: z.enum(['HOME', 'AWAY']).nullable().optional(),
  playerName: z.string().trim().max(80).optional().nullable(),
  assistName: z.string().trim().max(80).optional().nullable(),
  minute: z.number().int().min(1).max(130).nullable().optional(),
  detail: z.string().trim().max(160).optional().nullable(),
});

router.get('/monitor-status', async (_req, res) => {
  const counts = await db.queryOne<{
    total: number | string;
    real_count: number | string;
    sim_count: number | string;
    live_count: number | string;
  }>(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN provider != 'SIMULATOR' THEN 1 ELSE 0 END) AS real_count,
       SUM(CASE WHEN provider = 'SIMULATOR' THEN 1 ELSE 0 END) AS sim_count,
       SUM(CASE WHEN status IN ('LIVE', 'HALFTIME') THEN 1 ELSE 0 END) AS live_count
     FROM matches`
  );

  res.json({
    activeProviders: getActiveProviderNames(),
    lastTick: getLastTick(),
    counts: {
      total: Number(counts?.total ?? 0),
      real: Number(counts?.real_count ?? 0),
      simulator: Number(counts?.sim_count ?? 0),
      live: Number(counts?.live_count ?? 0),
    },
  });
});

router.post('/sync', async (_req, res) => {
  const result = await runTick('manual', { forceFullAgenda: true });
  res.json(result);
});

router.post('/simulator/quick-demo', async (req, res) => {
  const preset = req.body?.preset === 'champions' ? 'champions' : 'peru';
  const matchId = `match-sim-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();

  if (preset === 'champions') {
    await db.execute(
      `INSERT INTO matches (
        id, provider, league_id, home_team_id, away_team_id, status, minute,
        home_score, away_score, kickoff_at, venue, broadcast_pe, last_synced_at
      ) VALUES ($1, 'SIMULATOR', 'uefa.champions', 'team-real-madrid', 'team-barcelona', 'LIVE', 12, 0, 0, $2, $3, $4, $2)`,
      [matchId, nowIso, 'Estadio Santiago Bernabéu (Demo)', 'ESPN / Disney+']
    );
  } else {
    await db.execute(
      `INSERT INTO matches (
        id, provider, league_id, home_team_id, away_team_id, status, minute,
        home_score, away_score, kickoff_at, venue, broadcast_pe, last_synced_at
      ) VALUES ($1, 'SIMULATOR', 'per.1', 'team-alianza', 'team-cristal', 'LIVE', 10, 0, 0, $2, $3, $4, $2)`,
      [matchId, nowIso, 'Estadio Alejandro Villanueva (Demo)', 'L1MAX / Liga 1 Play']
    );
  }

  sseHub.broadcast('match_updated', { matchId, created: true });
  res.status(201).json({ ok: true, matchId, preset });
});

router.post('/simulator/matches', async (req, res) => {
  const parsed = createMatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos' });
    return;
  }

  const d = parsed.data;
  if (d.homeTeamId === d.awayTeamId) {
    res.status(400).json({ error: 'El equipo local y visitante deben ser distintos.' });
    return;
  }

  const [league, home, away] = await Promise.all([
    db.queryOne('SELECT id FROM leagues WHERE id = $1', [d.leagueId]),
    db.queryOne('SELECT id FROM teams WHERE id = $1', [d.homeTeamId]),
    db.queryOne('SELECT id FROM teams WHERE id = $1', [d.awayTeamId]),
  ]);

  if (!league || !home || !away) {
    res.status(400).json({ error: 'Liga o equipos no encontrados en el catálogo.' });
    return;
  }

  const matchId = `match-sim-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();
  const minute = d.status === 'LIVE' ? d.minute ?? 1 : d.minute ?? null;

  await db.execute(
    `INSERT INTO matches (
      id, provider, league_id, home_team_id, away_team_id, status, minute,
      home_score, away_score, kickoff_at, venue, broadcast_pe,
      official_stream_url, official_stream_label, last_synced_at
    ) VALUES ($1, 'SIMULATOR', $2, $3, $4, $5, $6, 0, 0, $7, $8, $9, $10, $11, $7)`,
    [
      matchId,
      d.leagueId,
      d.homeTeamId,
      d.awayTeamId,
      d.status,
      minute,
      nowIso,
      d.venue || null,
      d.broadcastPe || null,
      d.officialStreamUrl || null,
      d.officialStreamLabel || null,
    ]
  );

  sseHub.broadcast('match_updated', { matchId, created: true });
  res.status(201).json({ ok: true, matchId });
});

router.patch('/simulator/matches/:id', async (req, res) => {
  const parsed = patchMatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos' });
    return;
  }

  const existing = await db.queryOne<{ id: string }>('SELECT id FROM matches WHERE id = $1', [req.params.id]);
  if (!existing) {
    res.status(404).json({ error: 'Partido no encontrado.' });
    return;
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  const setField = (col: string, val: unknown) => {
    params.push(val);
    updates.push(`${col} = $${params.length}`);
  };

  if (parsed.data.status !== undefined) setField('status', parsed.data.status);
  if (parsed.data.minute !== undefined) setField('minute', parsed.data.minute);
  if (parsed.data.venue !== undefined) setField('venue', parsed.data.venue || null);
  if (parsed.data.broadcastPe !== undefined) setField('broadcast_pe', parsed.data.broadcastPe || null);
  if (parsed.data.officialStreamUrl !== undefined) {
    setField('official_stream_url', parsed.data.officialStreamUrl || null);
  }
  if (parsed.data.officialStreamLabel !== undefined) {
    setField('official_stream_label', parsed.data.officialStreamLabel || null);
  }

  setField('last_synced_at', new Date().toISOString());
  params.push(req.params.id);

  await db.execute(`UPDATE matches SET ${updates.join(', ')} WHERE id = $${params.length}`, params);
  sseHub.broadcast('match_updated', { matchId: req.params.id });
  res.json({ ok: true, matchId: req.params.id });
});

router.post('/simulator/matches/:id/events', async (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Evento inválido' });
    return;
  }

  try {
    const result = await recordEventAndNotify({
      matchId: req.params.id,
      type: parsed.data.type,
      teamSide: parsed.data.teamSide ?? null,
      playerName: parsed.data.playerName,
      assistName: parsed.data.assistName,
      minute: parsed.data.minute,
      detail: parsed.data.detail,
    });
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'MATCH_NOT_FOUND') {
      res.status(404).json({ error: 'Partido no encontrado.' });
      return;
    }
    throw err;
  }
});

router.delete('/simulator/matches', async (_req, res) => {
  const del = await db.execute(`DELETE FROM matches WHERE provider = 'SIMULATOR'`);
  sseHub.broadcast('match_updated', { purgedSimulators: true, deleted: del.changes });
  res.json({ ok: true, deleted: del.changes });
});

router.delete('/simulator/matches/:id', async (req, res) => {
  const del = await db.execute('DELETE FROM matches WHERE id = $1', [req.params.id]);
  if (del.changes === 0) {
    res.status(404).json({ error: 'Partido no encontrado.' });
    return;
  }
  sseHub.broadcast('match_updated', { matchId: req.params.id, deleted: true });
  res.json({ ok: true });
});

const resetCodeSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido'),
});

router.post('/users/reset-code', async (req, res) => {
  const parsed = resetCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Correo inválido' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await db.queryOne<{ id: string; email: string; display_name: string }>(
    'SELECT id, email, display_name FROM users WHERE email = $1',
    [email]
  );

  if (!user) {
    res.status(404).json({ error: 'No existe una cuenta registrada con ese correo.' });
    return;
  }

  const { code, expiresAt } = await createPasswordResetCode(user.id, 'ADMIN');
  res.json({
    ok: true,
    email: user.email,
    displayName: user.display_name,
    code,
    expiresAt,
  });
});

export default router;
