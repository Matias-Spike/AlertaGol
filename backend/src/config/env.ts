import path from 'node:path';
import dotenv from 'dotenv';

// Cargar .env desde la raíz del monorepo y fallback al cwd
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const parseBool = (value: string | undefined, fallback = false): boolean => {
  if (value === undefined || value === '') return fallback;
  return value.toLowerCase() === 'true' || value === '1';
};

const normalizePublicUrl = (raw: string | undefined): string => {
  const value = (raw || '').trim().replace(/\/+$/, '');
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  return `https://${value}`;
};

const isProduction = process.env.NODE_ENV === 'production';
const publicUrl =
  normalizePublicUrl(process.env.PUBLIC_URL) ||
  normalizePublicUrl(process.env.RENDER_EXTERNAL_URL) ||
  normalizePublicUrl(process.env.RAILWAY_PUBLIC_DOMAIN);
const explicitWebhookUrl = normalizePublicUrl(process.env.TELEGRAM_WEBHOOK_URL);

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  publicUrl,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-jwt-secret-change-me',
  cronSecret: process.env.CRON_SECRET || 'dev-only-cron-secret-change-me',
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  seedDemoMatches: parseBool(process.env.SEED_DEMO_MATCHES, !isProduction),
  vapidPublicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
  vapidPrivateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
  vapidSubject: (process.env.VAPID_SUBJECT || 'mailto:admin@golaltoque.app').trim(),
  telegramBotToken: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
  telegramBotUsername: (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim(),
  telegramWebhookUrl: explicitWebhookUrl,
  resolvedTelegramWebhookUrl:
    explicitWebhookUrl || (isProduction && publicUrl ? `${publicUrl}/api/telegram/webhook` : ''),
  telegramWebhookSecret: (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim(),
  enableLiveProviders: parseBool(process.env.ENABLE_LIVE_PROVIDERS, true),
  liveProvider: ((process.env.LIVE_PROVIDER || 'auto').trim().toLowerCase() as
    | 'auto'
    | 'espn'
    | 'api_football'),
  apiFootballKey: (process.env.API_FOOTBALL_KEY || '').trim(),
};
