import { Pool, type PoolClient } from 'pg';
import type { PGlite } from '@electric-sql/pglite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { env } from '../config/env.js';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbExecutor {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
}

const getBaseDir = () =>
  typeof import.meta !== 'undefined' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

class PgPoolExecutor implements DbExecutor {
  constructor(private pool: Pool) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const res = await this.pool.query(sql, params);
    return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }
}

class PgClientExecutor implements DbExecutor {
  constructor(private client: PoolClient) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const res = await this.client.query(sql, params);
    return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
  }

  async exec(sql: string): Promise<void> {
    await this.client.query(sql);
  }
}

class PGliteExecutor implements DbExecutor {
  constructor(private pglite: PGlite) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const res = await this.pglite.query<T>(sql, params);
    return {
      rows: res.rows,
      rowCount: res.affectedRows ?? res.rows.length,
    };
  }

  async exec(sql: string): Promise<void> {
    await this.pglite.exec(sql);
  }
}

let poolInstance: Pool | null = null;
let pgliteInstance: PGlite | null = null;
let initialized = false;
let initPromise: Promise<void> | null = null;

async function ensureInitialized(): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (env.useEmbeddedPg) {
      if (!pgliteInstance) {
        const { PGlite } = await import('@electric-sql/pglite');
        if (env.nodeEnv === 'test') {
          pgliteInstance = new PGlite();
        } else {
          const dataDir = path.resolve(getBaseDir(), '../../.pglite-data');
          fs.mkdirSync(dataDir, { recursive: true });
          pgliteInstance = new PGlite(dataDir);
        }
        await pgliteInstance.waitReady;
      }
    } else if (!poolInstance) {
      if (!env.databaseUrl) {
        throw new Error('DATABASE_URL environment variable is required when USE_EMBEDDED_PG is false');
      }
      poolInstance = new Pool({
        connectionString: env.databaseUrl,
        ssl:
          env.databaseUrl.includes('supabase') || env.databaseUrl.includes('sslmode=require')
            ? { rejectUnauthorized: false }
            : undefined,
        max: process.env.VERCEL ? 5 : 20,
      });
    }
    initialized = true;
  })();

  return initPromise;
}

export async function getDb(): Promise<DbExecutor> {
  await ensureInitialized();
  if (pgliteInstance) return new PGliteExecutor(pgliteInstance);
  if (poolInstance) return new PgPoolExecutor(poolInstance);
  throw new Error('Database not configured');
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  const db = await getDb();
  return db.query<T>(sql, params);
}

export async function withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
  await ensureInitialized();

  if (pgliteInstance) {
    return pgliteInstance.transaction(async (pgTx) => {
      const exec: DbExecutor = {
        async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<R>> {
          const res = await pgTx.query<R>(sql, params);
          return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
        },
        async exec(sql: string): Promise<void> {
          await pgTx.exec(sql);
        },
      };
      return fn(exec);
    });
  }

  if (poolInstance) {
    const client = await poolInstance.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(new PgClientExecutor(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  throw new Error('Database pool unavailable');
}

export async function resetEmbeddedDatabaseForTest(): Promise<void> {
  if (pgliteInstance) {
    await pgliteInstance.close();
  }
  const { PGlite } = await import('@electric-sql/pglite');
  pgliteInstance = new PGlite();
  await pgliteInstance.waitReady;
  initialized = true;
  initPromise = null;
}

export async function closeDatabase(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
  }
  initialized = false;
  initPromise = null;
}
