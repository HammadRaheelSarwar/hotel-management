import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { env } from '../config/env.js';
import {
  asyncHandler,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from '../utils/errors.js';
import { loadAuthUserByProfileId, requireAuth, signJwtToken } from '../middleware/auth.js';
import { recordAuditLog } from '../utils/audit.js';
import { sendEmailNotification } from '../utils/notifications.js';

const router = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  phone: z.string().min(5).max(40),
  country: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body);
    const email = body.email.toLowerCase().trim();

    const existing = await query<{ id: string }>('SELECT id FROM profiles WHERE LOWER(email) = $1', [email]);
    if (existing.rows.length > 0) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const verificationToken = crypto.randomBytes(24).toString('hex');
    const verificationHash = crypto.createHash('sha256').update(verificationToken).digest('hex');

    const profileId = await withTransaction(async (tx) => {
      const hRes = await tx.query<{ id: string }>('SELECT id FROM hotels LIMIT 1');
      const hotelId = hRes.rows[0]?.id;
      if (!hotelId) throw new BadRequestError('Hotel configuration not initialized');

      const pRes = await tx.query<{ id: string }>(
        `INSERT INTO profiles (full_name, email, password_hash, phone, default_hotel_id, email_verified, verification_token_hash)
         VALUES ($1, $2, $3, $4, $5, false, $6) RETURNING id`,
        [body.fullName, email, passwordHash, body.phone, hotelId, verificationHash]
      );
      const pid = pRes.rows[0].id;

      const roleRes = await tx.query<{ id: string }>(`SELECT id FROM roles WHERE slug = 'guest' LIMIT 1`);
      if (roleRes.rows[0]) {
        await tx.query(
          `INSERT INTO user_roles (user_id, role_id, hotel_id) VALUES ($1, $2, $3)`,
          [pid, roleRes.rows[0].id, hotelId]
        );
      }

      const existingGuest = await tx.query<{ id: string }>(
        `SELECT id FROM guests WHERE hotel_id = $1 AND LOWER(email) = $2 AND profile_id IS NULL LIMIT 1`,
        [hotelId, email]
      );
      if (existingGuest.rows[0]) {
        await tx.query(`UPDATE guests SET profile_id = $1, full_name = $2, phone = $3 WHERE id = $4`, [
          pid,
          body.fullName,
          body.phone,
          existingGuest.rows[0].id,
        ]);
      } else {
        await tx.query(
          `INSERT INTO guests (hotel_id, profile_id, full_name, email, phone, country)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [hotelId, pid, body.fullName, email, body.phone, body.country || 'Switzerland']
        );
      }

      await recordAuditLog({
        hotelId,
        userId: pid,
        action: 'GUEST_REGISTER',
        entityType: 'profile',
        entityId: pid,
        req,
        tx,
      });

      return pid;
    });

    await sendEmailNotification(
      email,
      'Welcome to Grand Horizon Luxury Hotel — Verify Email',
      `<p>Dear ${body.fullName},</p><p>Your verification token is <strong>${verificationToken}</strong>.</p>`
    );

    const user = await loadAuthUserByProfileId(profileId);
    const token = signJwtToken({ sub: profileId, email });
    res.status(201).json({ success: true, data: { token, user, verificationToken: env.nodeEnv !== 'production' ? verificationToken : undefined } });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);
    const email = body.email.toLowerCase().trim();

    const profRes = await query<{ id: string; email: string; password_hash: string | null; is_active: boolean }>(
      `SELECT id, email, password_hash, is_active FROM profiles WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    const prof = profRes.rows[0];
    if (!prof || !prof.password_hash) {
      throw new UnauthorizedError('Invalid email or password');
    }
    if (!prof.is_active) {
      throw new ForbiddenError('This account has been deactivated');
    }

    const valid = await bcrypt.compare(body.password, prof.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    await query('UPDATE profiles SET last_login_at = NOW() WHERE id = $1', [prof.id]);
    const user = await loadAuthUserByProfileId(prof.id);
    if (!user) throw new UnauthorizedError('User profile unavailable');

    await recordAuditLog({
      hotelId: user.hotelId,
      userId: user.id,
      action: 'LOGIN',
      entityType: 'profile',
      entityId: user.id,
      req,
    });

    const token = signJwtToken({ sub: user.id, email: user.email });
    res.json({ success: true, data: { token, user } });
  })
);

router.get(
  '/demo-accounts',
  asyncHandler(async (_req, res) => {
    if (!env.demoLoginEnabled) {
      throw new ForbiddenError('Demo accounts are disabled in production');
    }
    const rows = await query<{ email: string; full_name: string; role_name: string; role_slug: string }>(
      `SELECT p.email, p.full_name, r.name AS role_name, r.slug AS role_slug
       FROM profiles p
       JOIN user_roles ur ON ur.user_id = p.id
       JOIN roles r ON r.id = ur.role_id
       WHERE p.email LIKE '%@grandhorizonhotel.com'
       ORDER BY r.name`
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/demo-login',
  asyncHandler(async (req, res) => {
    if (!env.demoLoginEnabled) {
      throw new ForbiddenError('Development demo login is disabled in production');
    }
    const { roleSlug } = z.object({ roleSlug: z.string().min(1) }).parse(req.body);

    const profRes = await query<{ id: string; email: string }>(
      `SELECT p.id, p.email
       FROM profiles p
       JOIN user_roles ur ON ur.user_id = p.id
       JOIN roles r ON r.id = ur.role_id
       WHERE r.slug = $1 AND p.is_active = true
       LIMIT 1`,
      [roleSlug]
    );
    if (!profRes.rows[0]) {
      throw new BadRequestError(`No demo account found for role: ${roleSlug}`);
    }

    const user = await loadAuthUserByProfileId(profRes.rows[0].id);
    if (!user) throw new UnauthorizedError('Demo user unavailable');
    const token = signJwtToken({ sub: user.id, email: user.email });

    await recordAuditLog({
      hotelId: user.hotelId,
      userId: user.id,
      action: 'DEMO_LOGIN',
      entityType: 'profile',
      entityId: user.id,
      newValues: { roleSlug },
      req,
    });

    res.json({ success: true, data: { token, user } });
  })
);

router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const cleanEmail = email.toLowerCase().trim();
    const profRes = await query<{ id: string; full_name: string }>(
      'SELECT id, full_name FROM profiles WHERE LOWER(email) = $1 LIMIT 1',
      [cleanEmail]
    );

    let devToken: string | undefined;
    if (profRes.rows[0]) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      await query(
        `UPDATE profiles SET reset_token_hash = $1, reset_token_expires_at = NOW() + INTERVAL '1 hour' WHERE id = $2`,
        [tokenHash, profRes.rows[0].id]
      );
      await sendEmailNotification(
        cleanEmail,
        'Grand Horizon Password Reset',
        `<p>Dear ${profRes.rows[0].full_name},</p><p>Use reset token: <strong>${rawToken}</strong></p>`
      );
      if (env.nodeEnv !== 'production') devToken = rawToken;
    }

    res.json({
      success: true,
      message: 'If an account matches that email, password reset instructions have been issued.',
      data: { resetToken: devToken },
    });
  })
);

router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const { token, password } = z
      .object({ token: z.string().min(10), password: z.string().min(8).max(100) })
      .parse(req.body);

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const profRes = await query<{ id: string }>(
      `SELECT id FROM profiles WHERE reset_token_hash = $1 AND reset_token_expires_at > NOW() LIMIT 1`,
      [tokenHash]
    );
    if (!profRes.rows[0]) {
      throw new BadRequestError('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await query(
      `UPDATE profiles SET password_hash = $1, reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = $2`,
      [passwordHash, profRes.rows[0].id]
    );

    res.json({ success: true, message: 'Password updated successfully' });
  })
);

router.post(
  '/verify-email',
  asyncHandler(async (req, res) => {
    const { token } = z.object({ token: z.string().min(8) }).parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const updated = await query<{ id: string }>(
      `UPDATE profiles SET email_verified = true, verification_token_hash = NULL WHERE verification_token_hash = $1 RETURNING id`,
      [tokenHash]
    );
    if (!updated.rows[0]) {
      throw new BadRequestError('Invalid email verification token');
    }
    res.json({ success: true, message: 'Email verified successfully' });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const profileRes = await query(
      `SELECT p.id, p.full_name, p.email, p.phone, p.avatar_url, p.email_verified, p.created_at,
              g.id AS guest_id, g.address, g.country, g.vip_status, g.special_requirements
       FROM profiles p
       LEFT JOIN guests g ON g.profile_id = p.id AND g.deleted_at IS NULL
       WHERE p.id = $1 LIMIT 1`,
      [req.user!.id]
    );
    res.json({ success: true, data: { ...req.user, profile: profileRes.rows[0] } });
  })
);

router.put(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        fullName: z.string().min(2).max(120),
        phone: z.string().min(4).max(40).optional(),
        address: z.string().max(255).optional(),
        country: z.string().max(100).optional(),
        specialRequirements: z.string().max(500).optional(),
      })
      .parse(req.body);

    await withTransaction(async (tx) => {
      await tx.query(
        `UPDATE profiles SET full_name = $1, phone = COALESCE($2, phone) WHERE id = $3`,
        [body.fullName, body.phone || null, req.user!.id]
      );
      if (req.user!.guestId) {
        await tx.query(
          `UPDATE guests SET full_name = $1, phone = COALESCE($2, phone), address = COALESCE($3, address),
           country = COALESCE($4, country), special_requirements = COALESCE($5, special_requirements)
           WHERE id = $6`,
          [
            body.fullName,
            body.phone || null,
            body.address || null,
            body.country || null,
            body.specialRequirements || null,
            req.user!.guestId,
          ]
        );
      }
    });

    const user = await loadAuthUserByProfileId(req.user!.id);
    res.json({ success: true, data: user });
  })
);

export default router;
