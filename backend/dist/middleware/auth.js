import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
export function signJwtToken(payload) {
    return jwt.sign(payload, env.jwtSecret, { expiresIn: '24h' });
}
export async function loadAuthUserByProfileId(profileId) {
    const profRes = await query(`SELECT id, email, full_name, default_hotel_id, is_active FROM profiles WHERE id = $1 LIMIT 1`, [profileId]);
    if (profRes.rows.length === 0 || !profRes.rows[0].is_active) {
        return null;
    }
    const prof = profRes.rows[0];
    let hotelId = prof.default_hotel_id;
    if (!hotelId) {
        const hRes = await query('SELECT id FROM hotels LIMIT 1');
        hotelId = hRes.rows[0]?.id ?? '';
    }
    const rolesRes = await query(`SELECT r.slug
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1`, [prof.id]);
    const roles = rolesRes.rows.map((r) => r.slug);
    const permsRes = await query(`SELECT DISTINCT p.code
     FROM user_roles ur
     JOIN role_permissions rp ON rp.role_id = ur.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = $1`, [prof.id]);
    const permissions = permsRes.rows.map((p) => p.code);
    const guestRes = await query('SELECT id FROM guests WHERE profile_id = $1 AND deleted_at IS NULL LIMIT 1', [prof.id]);
    const empRes = await query('SELECT id FROM employees WHERE profile_id = $1 LIMIT 1', [prof.id]);
    return {
        id: prof.id,
        email: prof.email,
        fullName: prof.full_name,
        hotelId: hotelId || '',
        roles,
        permissions,
        guestId: guestRes.rows[0]?.id ?? null,
        employeeId: empRes.rows[0]?.id ?? null,
    };
}
async function resolveUserFromToken(token) {
    try {
        const decoded = jwt.verify(token, env.jwtSecret);
        if (decoded?.sub) {
            return await loadAuthUserByProfileId(decoded.sub);
        }
    }
    catch {
        // Fallback to Supabase Auth verification if configured
    }
    const supa = getSupabaseAdmin();
    if (supa) {
        const { data, error } = await supa.auth.getUser(token);
        if (!error && data?.user) {
            const byAuth = await query('SELECT id FROM profiles WHERE auth_user_id = $1 OR email = $2 LIMIT 1', [data.user.id, data.user.email || '']);
            if (byAuth.rows[0]?.id) {
                return loadAuthUserByProfileId(byAuth.rows[0].id);
            }
        }
    }
    return null;
}
export async function optionalAuth(req, _res, next) {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
        const token = header.slice(7).trim();
        if (token) {
            req.user = (await resolveUserFromToken(token)) || undefined;
        }
    }
    next();
}
export async function requireAuth(req, _res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        return next(new UnauthorizedError('Missing or invalid authorization token'));
    }
    const token = header.slice(7).trim();
    const user = await resolveUserFromToken(token);
    if (!user) {
        return next(new UnauthorizedError('Invalid or expired session token'));
    }
    req.user = user;
    next();
}
export function requirePermission(...requiredPermissions) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(new UnauthorizedError());
        }
        if (req.user.roles.includes('super_admin') || req.user.roles.includes('hotel_owner')) {
            return next();
        }
        const hasAny = requiredPermissions.some((perm) => req.user.permissions.includes(perm));
        if (!hasAny) {
            return next(new ForbiddenError(`Access denied. Required permission: ${requiredPermissions.join(' or ')}`));
        }
        next();
    };
}
export function requireRole(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(new UnauthorizedError());
        }
        const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
        if (!hasRole) {
            return next(new ForbiddenError('Insufficient role privileges'));
        }
        next();
    };
}
export function requireStaff(req, _res, next) {
    if (!req.user) {
        return next(new UnauthorizedError());
    }
    const isStaff = req.user.roles.some((r) => r !== 'guest');
    if (!isStaff) {
        return next(new ForbiddenError('Staff portal access restricted to hotel personnel'));
    }
    next();
}
//# sourceMappingURL=auth.js.map