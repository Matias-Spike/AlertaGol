import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { env } from '../config/env';

export interface DbClient {
  readonly isPostgres: boolean;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

type SqliteParam = null | number | bigint | string | Uint8Array;

function normalizeSqliteValue(value: unknown): SqliteParam {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number' || typeof value === 'string' || typeof value === 'bigint') {
    return value;
  }
  if (value instanceof Uint8Array) return value;
  return String(value);
}

/**
 * Convierte placeholders estilo PostgreSQL ($1, $2, ...) a '?' de SQLite,
 * duplicando/reordenando parámetros si un $n aparece varias veces.
 */
function convertPgPlaceholdersToSqlite(sql: string, params: unknown[]): { sql: string; params: SqliteParam[] } {
  const expanded: SqliteParam[] = [];
  const convertedSql = sql.replace(/\$(\d+)/g, (_, numStr: string) => {
    const idx = Number(numStr) - 1;
    expanded.push(normalizeSqliteValue(params[idx]));
    return '?';
  });
  return { sql: convertedSql, params: expanded };
}

function createSqliteClient(): DbClient {
  // Import dinámico compatible con Node 22.5+ / Node 26 nativo sin addons C++
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');

  const dataDir = path.resolve(__dirname, '../../data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'golaltoque.db');
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec('PRAGMA journal_mode = WAL;');
  raw.exec('PRAGMA busy_timeout = 5000;');

  console.log(`[DB] Usando SQLite local en ${dbPath}`);

  return {
    isPostgres: false,
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const { sql: sqliteSql, params: sqliteParams } = convertPgPlaceholdersToSqlite(sql, params);
      const stmt = raw.prepare(sqliteSql);
      const rows = stmt.all(...sqliteParams) as T[];
      return rows.map((row) => (row && typeof row === 'object' ? { ...row } : row));
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const { sql: sqliteSql, params: sqliteParams } = convertPgPlaceholdersToSqlite(sql, params);
      const stmt = raw.prepare(sqliteSql);
      const row = stmt.get(...sqliteParams) as T | undefined;
      return row ? (typeof row === 'object' ? { ...row } : row) : null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const { sql: sqliteSql, params: sqliteParams } = convertPgPlaceholdersToSqlite(sql, params);
      const stmt = raw.prepare(sqliteSql);
      const res = stmt.run(...sqliteParams);
      return { changes: Number(res.changes || 0) };
    },
    async exec(sql: string): Promise<void> {
      raw.exec(sql);
    },
    async close(): Promise<void> {
      raw.close();
    },
  };
}

function createPostgresClient(connectionString: string): DbClient {
  const needsSsl =
    !connectionString.includes('localhost') &&
    !connectionString.includes('127.0.0.1') &&
    !connectionString.includes('sslmode=disable') &&
    process.env.PGSSLMODE !== 'disable';

  const pool = new Pool({
    connectionString,
    // SSL automático para DATABASE_URL remota (Render, Railway, Neon, Supabase)
    ssl: needsSsl ? { rejectUnauthorized: false } : false,
    max: 10,
  });

  console.log(`[DB] Usando PostgreSQL (DATABASE_URL, ssl=${needsSsl ? 'on' : 'off'})`);

  return {
    isPostgres: true,
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const normalized = params.map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : p));
      const res = await pool.query(sql, normalized);
      return res.rows as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const normalized = params.map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : p));
      const res = await pool.query(sql, normalized);
      return (res.rows[0] as T) ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const normalized = params.map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : p));
      const res = await pool.query(sql, normalized);
      return { changes: res.rowCount ?? 0 };
    },
    async exec(sql: string): Promise<void> {
      await pool.query(sql);
    },
    async close(): Promise<void> {
      await pool.end();
    },
  };
}

export const db: DbClient = env.databaseUrl
  ? createPostgresClient(env.databaseUrl)
  : createSqliteClient();
