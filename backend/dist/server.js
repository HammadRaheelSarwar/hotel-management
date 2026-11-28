import { createApp } from './app.js';
import { env } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';
const app = createApp();
async function bootstrap() {
    await runMigrations();
    if (env.useEmbeddedPg) {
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
//# sourceMappingURL=server.js.map