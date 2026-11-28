import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

async function bootstrap() {
  const { runMigrations } = await import('./db/migrate.js');
  await runMigrations();
  if (env.useEmbeddedPg) {
    const { seedDatabase } = await import('./db/seed.js');
    const res = await seedDatabase();
    if (res.seeded) {
      console.log('Seeded embedded Grand Horizon database:', res.summary);
    }
  }

  app.listen(env.port, () => {
    console.log(`Grand Horizon API server listening on http://localhost:${env.port}`);
  });
}

if (!process.env.VERCEL) {
  bootstrap().catch((err) => {
    console.error('Failed to start Grand Horizon API:', err);
    process.exit(1);
  });
}

export default app;
