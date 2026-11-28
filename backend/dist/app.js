import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import hotelsRoutes from './routes/hotels.routes.js';
import roomsRoutes from './routes/rooms.routes.js';
import reservationsRoutes from './routes/reservations.routes.js';
import restaurantRoutes from './routes/restaurant.routes.js';
import operationsRoutes from './routes/operations.routes.js';
import hrRoutes from './routes/hr.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import financeRoutes from './routes/finance.routes.js';
import servicesRoutes from './routes/services.routes.js';
export function createApp() {
    const app = express();
    app.set('trust proxy', 1);
    const allowedOrigins = new Set(env.corsOrigin === '*'
        ? []
        : env.corsOrigin
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean));
    if (process.env.VERCEL_URL) {
        allowedOrigins.add(`https://${process.env.VERCEL_URL}`);
    }
    if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
        allowedOrigins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
    }
    app.use(helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    }));
    app.use(cors({
        origin: env.corsOrigin === '*' ? true : Array.from(allowedOrigins),
        credentials: true,
    }));
    app.use(compression());
    app.use(express.json({ limit: '5mb' }));
    app.use(express.urlencoded({ extended: true }));
    if (env.nodeEnv !== 'test') {
        app.use(morgan('dev'));
    }
    app.use('/api', rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 1200,
        standardHeaders: true,
        legacyHeaders: false,
    }));
    app.get('/api/health', (_req, res) => {
        res.json({ status: 'ok', service: 'Grand Horizon Luxury Hotel API', timestamp: new Date().toISOString() });
    });
    app.use('/api/auth', authRoutes);
    app.use('/api', usersRoutes);
    app.use('/api', hotelsRoutes);
    app.use('/api', roomsRoutes);
    app.use('/api', reservationsRoutes);
    app.use('/api', restaurantRoutes);
    app.use('/api', operationsRoutes);
    app.use('/api', hrRoutes);
    app.use('/api', inventoryRoutes);
    app.use('/api', financeRoutes);
    app.use('/api', servicesRoutes);
    app.use((_req, res) => {
        res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'API route not found' } });
    });
    app.use(errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map