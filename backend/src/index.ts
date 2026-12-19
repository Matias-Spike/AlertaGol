import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env';
import { db } from './db/adapter';
import { initSchema } from './db/schema';
import { runSeed } from './db/seed';
import { optionalAuth } from './middleware/auth';
import adminRoutes from './routes/admin';
import authRoutes from './routes/auth';
import catalogRoutes from './routes/catalog';
import cronRoutes from './routes/cron';
import favoritesRoutes from './routes/favorites';
import matchesRoutes from './routes/matches';
import notificationsRoutes from './routes/notifications';
import pushRoutes from './routes/push';
import telegramRoutes from './routes/telegram';
import { startMonitor, stopMonitor } from './services/matchMonitor';
import { sseHub } from './services/sseHub';
import { startPollingIfNeeded, stopPolling } from './services/telegramService';

async function bootstrap() {
  await initSchema();
  await runSeed();

  const app = express();
  app.set('trust proxy', 1);
  app.use(
    cors({
      origin: env.isProduction ? true : env.clientOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Endpoint SSE en tiempo real para marcadores y alertas en pantalla
  app.get('/api/stream', optionalAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const clientId = sseHub.register(res, req.user?.id ?? null);
    req.on('close', () => {
      sseHub.remove(clientId);
    });
  });

  app.use('/api', cronRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api', catalogRoutes);
  app.use('/api/matches', matchesRoutes);
  app.use('/api/favorites', favoritesRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/push', pushRoutes);
  app.use('/api/telegram', telegramRoutes);
  app.use('/api/admin', adminRoutes);

  // En producción, servir la PWA estática compilada desde frontend/dist
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.use(
      express.static(frontendDist, {
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (normalized.endsWith('/manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (normalized.endsWith('/index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
    console.log(`[Static] Sirviendo PWA desde ${frontendDist}`);
  }

  // Manejador global de errores
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Error]', err);
    res.status(500).json({ error: 'Error interno del servidor.' });
  });

  const server = app.listen(env.port, () => {
    console.log(`[API] AlertaGol escuchando en http://localhost:${env.port} (${env.nodeEnv})`);
  });

  startMonitor();
  startPollingIfNeeded();

  const shutdown = async () => {
    console.log('[Shutdown] Cerrando servidor...');
    stopMonitor();
    stopPolling();
    sseHub.stopHeartbeat();
    server.close();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[Bootstrap Error]', err);
  process.exit(1);
});
