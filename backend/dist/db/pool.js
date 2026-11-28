import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { env } from '../config/env.js';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
class PgPoolExecutor {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    async query(sql, params = []) {
        const res = await this.pool.query(sql, params);
        return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
    }
    async exec(sql) {
        await this.pool.query(sql);
    }
}
class PgClientExecutor {
    client;
    constructor(client) {
        this.client = client;
    }
    async query(sql, params = []) {
        const res = await this.client.query(sql, params);
        return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
    }
    async exec(sql) {
        await this.client.query(sql);
    }
}
class PGliteExecutor {
    pglite;
    constructor(pglite) {
        this.pglite = pglite;
    }
    async query(sql, params = []) {
        const res = await this.pglite.query(sql, params);
        return {
            rows: res.rows,
            rowCount: res.affectedRows ?? res.rows.length,
        };
    }
    async exec(sql) {
        await this.pglite.exec(sql);
    }
}
let poolInstance = null;
let pgliteInstance = null;
let initialized = false;
let initPromise = null;
async function ensureInitialized() {
    if (initialized)
        return;
    if (initPromise)
        return initPromise;
    initPromise = (async () => {
        if (env.useEmbeddedPg) {
            if (!pgliteInstance) {
                if (env.nodeEnv === 'test') {
                    pgliteInstance = new PGlite();
                }
                else {
                    const dataDir = path.resolve(__dirname, '../../.pglite-data');
                    fs.mkdirSync(dataDir, { recursive: true });
                    pgliteInstance = new PGlite(dataDir);
                }
                await pgliteInstance.waitReady;
            }
        }
        else if (!poolInstance) {
            if (!env.databaseUrl) {
                throw new Error('DATABASE_URL environment variable is required when USE_EMBEDDED_PG is false');
            }
            poolInstance = new Pool({
                connectionString: env.databaseUrl,
                ssl: env.databaseUrl.includes('supabase') || env.databaseUrl.includes('sslmode=require')
                    ? { rejectUnauthorized: false }
                    : undefined,
                max: process.env.VERCEL ? 5 : 20,
            });
        }
        initialized = true;
    })();
    return initPromise;
}
export async function getDb() {
    await ensureInitialized();
    if (pgliteInstance)
        return new PGliteExecutor(pgliteInstance);
    if (poolInstance)
        return new PgPoolExecutor(poolInstance);
    throw new Error('Database not configured');
}
export async function query(sql, params = []) {
    const db = await getDb();
    return db.query(sql, params);
}
export async function withTransaction(fn) {
    await ensureInitialized();
    if (pgliteInstance) {
        return pgliteInstance.transaction(async (pgTx) => {
            const exec = {
                async query(sql, params = []) {
                    const res = await pgTx.query(sql, params);
                    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
                },
                async exec(sql) {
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
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }
    throw new Error('Database pool unavailable');
}
export async function resetEmbeddedDatabaseForTest() {
    if (pgliteInstance) {
        await pgliteInstance.close();
    }
    pgliteInstance = new PGlite();
    await pgliteInstance.waitReady;
    initialized = true;
    initPromise = null;
}
export async function closeDatabase() {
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
//# sourceMappingURL=pool.js.map