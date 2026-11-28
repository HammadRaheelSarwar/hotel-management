import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { env } from '../config/env.js';
export function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            success: false,
            error: {
                code: err.code,
                message: err.message,
                details: err.details,
            },
        });
        return;
    }
    if (err instanceof ZodError) {
        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Validation failed',
                details: err.errors.map((e) => ({
                    path: e.path.join('.'),
                    message: e.message,
                })),
            },
        });
        return;
    }
    const pgErr = err;
    if (pgErr?.code === '23P01') {
        res.status(409).json({
            success: false,
            error: {
                code: 'DOUBLE_BOOKING_CONFLICT',
                message: 'The selected room is already reserved or occupied for these dates.',
            },
        });
        return;
    }
    if (pgErr?.code === '23505') {
        res.status(409).json({
            success: false,
            error: {
                code: 'DUPLICATE_ENTRY',
                message: 'A record with this unique identifier already exists.',
            },
        });
        return;
    }
    if (pgErr?.code === '23503') {
        res.status(400).json({
            success: false,
            error: {
                code: 'INVALID_REFERENCE',
                message: 'Referenced record does not exist or cannot be removed while referenced.',
            },
        });
        return;
    }
    if (pgErr?.code === '23514') {
        res.status(400).json({
            success: false,
            error: {
                code: 'CONSTRAINT_VIOLATION',
                message: 'Data violates a database integrity rule (e.g. negative stock or invalid date range).',
            },
        });
        return;
    }
    const message = env.nodeEnv === 'production'
        ? 'An unexpected server error occurred'
        : (err instanceof Error ? err.message : 'Internal server error');
    if (env.nodeEnv !== 'test') {
        console.error('[Error]', err);
    }
    res.status(500).json({
        success: false,
        error: {
            code: 'INTERNAL_SERVER_ERROR',
            message,
        },
    });
}
//# sourceMappingURL=errorHandler.js.map