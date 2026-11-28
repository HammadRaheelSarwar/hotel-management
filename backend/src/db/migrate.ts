import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from './pool.js';

const __dirname =
  typeof import.meta !== 'undefined' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();
const migrationsDir = path.resolve(__dirname, '../../../supabase/migrations');

export async function runMigrations(): Promise<string[]> {
  const db = await getDb();

  await db.exec(`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const applied: string[] = [];
  for (const file of files) {
    const existing = await db.query<{ filename: string }>(
      'SELECT filename FROM _schema_migrations WHERE filename = $1',
      [file]
    );
    if (existing.rows.length > 0) continue;

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    await db.exec(sql);
    await db.query('INSERT INTO _schema_migrations (filename) VALUES ($1)', [file]);
    applied.push(file);
  }

  return applied;
}

if (typeof import.meta !== 'undefined' && import.meta.url && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then((applied) => {
      console.log('Migrations complete:', applied.length ? applied.join(', ') : 'up to date');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
