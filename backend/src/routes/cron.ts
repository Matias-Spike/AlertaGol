import { Router } from 'express';
import { env } from '../config/env';
import { db } from '../db/adapter';
import { getLastTick, runTick } from '../services/matchMonitor';
import { sseHub } from '../services/sseHub';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'gol-al-toque-api',
    environment: env.nodeEnv,
    database: db.isPostgres ? 'postgresql' : 'sqlite',
    sseClients: sseHub.getStats(),
    lastTick: getLastTick(),
    timestamp: new Date().toISOString(),
  });
});

router.post('/cron/tick', async (req, res) => {
  const headerSecret = req.headers['x-cron-secret'];
  const authHeader = req.headers.authorization;
  const bearer =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
  const provided = typeof headerSecret === 'string' ? headerSecret.trim() : bearer;

  if (!env.cronSecret || provided !== env.cronSecret) {
    res.status(401).json({ error: 'Cron secret inválido.' });
    return;
  }

  const forceFullAgenda = req.query.full === '1' || req.query.full === 'true';
  const result = await runTick('cron', { forceFullAgenda });
  res.json(result);
});

export default router;
