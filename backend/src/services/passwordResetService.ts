import crypto from 'node:crypto';
import { db } from '../db/adapter';

const RESET_TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashResetCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export async function createPasswordResetCode(
  userId: string,
  channel: 'TELEGRAM' | 'ADMIN'
): Promise<{ code: string; expiresAt: string }> {
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashResetCode(code);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + RESET_TTL_MS).toISOString();

  await db.execute('DELETE FROM password_reset_codes WHERE user_id = $1 AND used_at IS NULL', [
    userId,
  ]);

  await db.execute(
    `INSERT INTO password_reset_codes (id, user_id, code_hash, channel, attempts, expires_at, used_at, created_at)
     VALUES ($1, $2, $3, $4, 0, $5, NULL, $6)`,
    [crypto.randomUUID(), userId, codeHash, channel, expiresAt, nowIso]
  );

  return { code, expiresAt };
}

export async function verifyAndConsumeResetCode(
  userId: string,
  rawCode: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanCode = rawCode.replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'Ingresa el código de 6 dígitos.' };
  }

  const row = await db.queryOne<{
    id: string;
    code_hash: string;
    attempts: number;
    expires_at: string;
  }>(
    `SELECT id, code_hash, attempts, expires_at
     FROM password_reset_codes
     WHERE user_id = $1 AND used_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId]
  );

  if (!row) {
    return { ok: false, error: 'Código incorrecto o vencido. Solicita uno nuevo.' };
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.execute('UPDATE password_reset_codes SET used_at = $1 WHERE id = $2', [
      new Date().toISOString(),
      row.id,
    ]);
    return { ok: false, error: 'El código ya venció (15 min). Solicita uno nuevo.' };
  }

  if (Number(row.attempts) >= MAX_ATTEMPTS) {
    await db.execute('UPDATE password_reset_codes SET used_at = $1 WHERE id = $2', [
      new Date().toISOString(),
      row.id,
    ]);
    return {
      ok: false,
      error: 'Demasiados intentos fallidos. Solicita un código nuevo.',
    };
  }

  const expectedBuf = Buffer.from(row.code_hash, 'hex');
  const incomingBuf = Buffer.from(hashResetCode(cleanCode), 'hex');
  const match =
    expectedBuf.length === incomingBuf.length &&
    crypto.timingSafeEqual(expectedBuf, incomingBuf);

  if (!match) {
    await db.execute('UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = $1', [
      row.id,
    ]);
    return {
      ok: false,
      error: 'El código es incorrecto. Verifica los 6 dígitos o pide uno nuevo.',
    };
  }

  await db.execute('UPDATE password_reset_codes SET used_at = $1 WHERE id = $2', [
    new Date().toISOString(),
    row.id,
  ]);
  return { ok: true };
}
