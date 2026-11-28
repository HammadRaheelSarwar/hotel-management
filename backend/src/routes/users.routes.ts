import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, BadRequestError, NotFoundError } from '../utils/errors.js';
import { requireAuth, requirePermission, requireStaff } from '../middleware/auth.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();

// Users management
router.get(
  '/users',
  requireAuth,
  requirePermission('roles:manage', 'employees:read'),
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT p.id, p.full_name, p.email, p.phone, p.is_active, p.email_verified, p.last_login_at, p.created_at,
              COALESCE(json_agg(json_build_object('id', r.id, 'name', r.name, 'slug', r.slug))
                FILTER (WHERE r.id IS NOT NULL), '[]') AS roles
       FROM profiles p
       LEFT JOIN user_roles ur ON ur.user_id = p.id
       LEFT JOIN roles r ON r.id = ur.role_id
       GROUP BY p.id
       ORDER BY p.created_at DESC`
    );
    res.json({ success: true, data: result.rows });
  })
);

router.post(
  '/users',
  requireAuth,
  requirePermission('roles:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        fullName: z.string().min(2),
        email: z.string().email(),
        password: z.string().min(8),
        phone: z.string().optional(),
        roleId: z.string().uuid(),
      })
      .parse(req.body);

    const hash = await bcrypt.hash(body.password, 10);
    const created = await withTransaction(async (tx) => {
      const pRes = await tx.query<{ id: string }>(
        `INSERT INTO profiles (full_name, email, password_hash, phone, default_hotel_id, email_verified, is_active)
         VALUES ($1, $2, $3, $4, $5, true, true) RETURNING id`,
        [body.fullName, body.email.toLowerCase(), hash, body.phone || null, req.user!.hotelId]
      );
      await tx.query(
        `INSERT INTO user_roles (user_id, role_id, hotel_id, assigned_by) VALUES ($1, $2, $3, $4)`,
        [pRes.rows[0].id, body.roleId, req.user!.hotelId, req.user!.id]
      );
      await recordAuditLog({
        hotelId: req.user!.hotelId,
        userId: req.user!.id,
        action: 'CREATE_USER',
        entityType: 'profile',
        entityId: pRes.rows[0].id,
        newValues: { email: body.email, roleId: body.roleId },
        req,
        tx,
      });
      return pRes.rows[0];
    });

    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/users/:id/roles',
  requireAuth,
  requirePermission('roles:manage'),
  asyncHandler(async (req, res) => {
    const { roleIds, isActive } = z
      .object({
        roleIds: z.array(z.string().uuid()).min(1).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);

    await withTransaction(async (tx) => {
      if (typeof isActive === 'boolean') {
        await tx.query('UPDATE profiles SET is_active = $1 WHERE id = $2', [isActive, req.params.id]);
      }
      if (roleIds) {
        await tx.query('DELETE FROM user_roles WHERE user_id = $1', [req.params.id]);
        for (const roleId of roleIds) {
          await tx.query(
            `INSERT INTO user_roles (user_id, role_id, hotel_id, assigned_by) VALUES ($1, $2, $3, $4)`,
            [req.params.id, roleId, req.user!.hotelId, req.user!.id]
          );
        }
      }
      await recordAuditLog({
        hotelId: req.user!.hotelId,
        userId: req.user!.id,
        action: 'UPDATE_USER_ROLES',
        entityType: 'profile',
        entityId: String(req.params.id),
        newValues: { roleIds, isActive },
        req,
        tx,
      });
    });

    res.json({ success: true, message: 'User access updated' });
  })
);

// Roles & Permissions
router.get(
  '/roles',
  requireAuth,
  requirePermission('roles:manage', 'employees:read'),
  asyncHandler(async (_req, res) => {
    const rolesRes = await query(
      `SELECT r.id, r.name, r.slug, r.description, r.is_system,
              COALESCE(json_agg(json_build_object('id', p.id, 'code', p.code, 'module', p.module, 'name', p.name))
                FILTER (WHERE p.id IS NOT NULL), '[]') AS permissions
       FROM roles r
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
       GROUP BY r.id
       ORDER BY r.name`
    );
    const permsRes = await query('SELECT * FROM permissions ORDER BY module, code');
    res.json({ success: true, data: { roles: rolesRes.rows, allPermissions: permsRes.rows } });
  })
);

router.put(
  '/roles/:id/permissions',
  requireAuth,
  requirePermission('roles:manage'),
  asyncHandler(async (req, res) => {
    const { permissionIds } = z.object({ permissionIds: z.array(z.string().uuid()) }).parse(req.body);
    const roleCheck = await query('SELECT id, slug FROM roles WHERE id = $1', [req.params.id]);
    if (!roleCheck.rows[0]) throw new NotFoundError('Role not found');
    if (roleCheck.rows[0].slug === 'super_admin') {
      throw new BadRequestError('Super Admin permissions cannot be restricted');
    }

    await withTransaction(async (tx) => {
      await tx.query('DELETE FROM role_permissions WHERE role_id = $1', [req.params.id]);
      for (const pid of permissionIds) {
        await tx.query('INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2)', [
          req.params.id,
          pid,
        ]);
      }
      await recordAuditLog({
        hotelId: req.user!.hotelId,
        userId: req.user!.id,
        action: 'UPDATE_ROLE_PERMISSIONS',
        entityType: 'role',
        entityId: String(req.params.id),
        newValues: { permissionCount: permissionIds.length },
        req,
        tx,
      });
    });

    res.json({ success: true, message: 'Role permissions updated' });
  })
);

// Audit Logs
router.get(
  '/audit-logs',
  requireAuth,
  requirePermission('audit_logs:read'),
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit || 100), 500);
    const entityType = req.query.entityType ? String(req.query.entityType) : null;
    const rows = await query(
      `SELECT al.*, p.full_name AS actor_name, p.email AS actor_email
       FROM audit_logs al
       LEFT JOIN profiles p ON p.id = al.user_id
       WHERE ($1::text IS NULL OR al.entity_type = $1)
       ORDER BY al.created_at DESC
       LIMIT $2`,
      [entityType, limit]
    );
    res.json({ success: true, data: rows.rows });
  })
);

// Global Admin Search
router.get(
  '/search',
  requireAuth,
  requireStaff,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      res.json({ success: true, data: { reservations: [], guests: [], rooms: [], menuItems: [] } });
      return;
    }
    const pattern = `%${q}%`;
    const [reservations, guests, rooms, menuItems] = await Promise.all([
      query(
        `SELECT r.id, r.reservation_number, r.status, r.check_in_date, r.check_out_date, g.full_name AS guest_name
         FROM reservations r JOIN guests g ON g.id = r.guest_id
         WHERE r.reservation_number ILIKE $1 OR g.full_name ILIKE $1 LIMIT 6`,
        [pattern]
      ),
      query(
        `SELECT id, full_name, email, phone, vip_status FROM guests
         WHERE deleted_at IS NULL AND (full_name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1) LIMIT 6`,
        [pattern]
      ),
      query(
        `SELECT r.id, r.room_number, r.status, rt.name AS category_name
         FROM rooms r JOIN room_types rt ON rt.id = r.room_type_id
         WHERE r.deleted_at IS NULL AND (r.room_number ILIKE $1 OR rt.name ILIKE $1) LIMIT 6`,
        [pattern]
      ),
      query(
        `SELECT id, name, price, is_available FROM food_items
         WHERE deleted_at IS NULL AND name ILIKE $1 LIMIT 6`,
        [pattern]
      ),
    ]);

    res.json({
      success: true,
      data: {
        reservations: reservations.rows,
        guests: guests.rows,
        rooms: rooms.rows,
        menuItems: menuItems.rows,
      },
    });
  })
);

export default router;
