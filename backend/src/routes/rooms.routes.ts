import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { recordAuditLog } from '../utils/audit.js';
import { broadcastRealtimeEvent } from '../utils/realtime.js';

const router = Router();

// Public & Admin: Room Types with amenities and gallery images
router.get(
  '/room-types',
  asyncHandler(async (req, res) => {
    const checkIn = req.query.checkIn ? String(req.query.checkIn) : null;
    const checkOut = req.query.checkOut ? String(req.query.checkOut) : null;
    const guests = Number(req.query.guests || 1);
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;

    const typesRes = await query<{
      id: string;
      name: string;
      slug: string;
      short_description: string;
      description: string;
      base_price: string;
      extra_adult_price: string;
      extra_child_price: string;
      max_adults: number;
      max_children: number;
      bed_configuration: string;
      size_sqm: number;
      cancellation_policy: string;
      featured: boolean;
      image_url: string;
    }>(
      `SELECT rt.*,
              COALESCE((
                SELECT json_agg(json_build_object('id', a.id, 'name', a.name, 'slug', a.slug, 'icon', a.icon))
                FROM room_amenities ra JOIN amenities a ON a.id = ra.amenity_id
                WHERE ra.room_type_id = rt.id
              ), '[]') AS amenities,
              COALESCE((
                SELECT json_agg(json_build_object('id', ri.id, 'image_url', ri.image_url, 'caption', ri.caption, 'is_primary', ri.is_primary) ORDER BY ri.sort_order)
                FROM room_images ri WHERE ri.room_type_id = rt.id
              ), '[]') AS images,
              (SELECT COUNT(*)::int FROM rooms r WHERE r.room_type_id = rt.id AND r.deleted_at IS NULL AND r.is_active = true) AS total_rooms
       FROM room_types rt
       WHERE rt.is_active = true
         AND (rt.max_adults + rt.max_children) >= $1
         AND ($2::numeric IS NULL OR rt.base_price >= $2)
         AND ($3::numeric IS NULL OR rt.base_price <= $3)
       ORDER BY rt.sort_order ASC, rt.base_price ASC`,
      [guests, minPrice, maxPrice]
    );

    const rows = typesRes.rows;
    if (checkIn && checkOut) {
      if (new Date(checkOut) <= new Date(checkIn)) {
        throw new BadRequestError('Check-out date must be after check-in date');
      }
      const availRes = await query<{ room_type_id: string; available_count: number }>(
        `SELECT r.room_type_id, COUNT(*)::int AS available_count
         FROM rooms r
         WHERE r.deleted_at IS NULL
           AND r.is_active = true
           AND r.status NOT IN ('maintenance', 'out_of_order')
           AND NOT EXISTS (
             SELECT 1 FROM reservation_rooms rr
             WHERE rr.room_id = r.id
               AND rr.status IN ('pending', 'confirmed', 'checked_in')
               AND rr.check_in_date < $2::date
               AND rr.check_out_date > $1::date
           )
         GROUP BY r.room_type_id`,
        [checkIn, checkOut]
      );
      const availMap = new Map(availRes.rows.map((a) => [a.room_type_id, a.available_count]));
      res.json({
        success: true,
        data: rows.map((rt) => ({
          ...rt,
          available_rooms_count: availMap.get(rt.id) || 0,
        })),
      });
      return;
    }

    res.json({ success: true, data: rows });
  })
);

router.get(
  '/room-types/:slug',
  asyncHandler(async (req, res) => {
    const rtRes = await query(
      `SELECT rt.*,
              COALESCE((
                SELECT json_agg(json_build_object('id', a.id, 'name', a.name, 'slug', a.slug, 'icon', a.icon))
                FROM room_amenities ra JOIN amenities a ON a.id = ra.amenity_id
                WHERE ra.room_type_id = rt.id
              ), '[]') AS amenities,
              COALESCE((
                SELECT json_agg(json_build_object('id', ri.id, 'image_url', ri.image_url, 'caption', ri.caption, 'is_primary', ri.is_primary) ORDER BY ri.sort_order)
                FROM room_images ri WHERE ri.room_type_id = rt.id
              ), '[]') AS images
       FROM room_types rt
       WHERE rt.slug = $1 OR rt.id::text = $1
       LIMIT 1`,
      [req.params.slug]
    );
    if (!rtRes.rows[0]) throw new NotFoundError('Room category not found');
    res.json({ success: true, data: rtRes.rows[0] });
  })
);

router.post(
  '/room-types',
  requireAuth,
  requirePermission('rooms:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().min(2),
        slug: z.string().min(2),
        shortDescription: z.string().optional(),
        description: z.string().min(10),
        basePrice: z.number().nonnegative(),
        extraAdultPrice: z.number().nonnegative().default(60),
        extraChildPrice: z.number().nonnegative().default(30),
        maxAdults: z.number().int().positive().default(2),
        maxChildren: z.number().int().nonnegative().default(1),
        bedConfiguration: z.string().min(2),
        sizeSqm: z.number().int().positive(),
        imageUrl: z.string().optional(),
        featured: z.boolean().default(false),
      })
      .parse(req.body);

    const created = await query(
      `INSERT INTO room_types (
        hotel_id, name, slug, short_description, description, base_price,
        extra_adult_price, extra_child_price, max_adults, max_children,
        bed_configuration, size_sqm, image_url, featured
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [
        req.user!.hotelId,
        body.name,
        body.slug,
        body.shortDescription || '',
        body.description,
        body.basePrice,
        body.extraAdultPrice,
        body.extraChildPrice,
        body.maxAdults,
        body.maxChildren,
        body.bedConfiguration,
        body.sizeSqm,
        body.imageUrl || '/images/room-deluxe.jpg',
        body.featured,
      ]
    );
    res.status(201).json({ success: true, data: created.rows[0] });
  })
);

router.put(
  '/room-types/:id',
  requireAuth,
  requirePermission('rooms:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().min(2).optional(),
        shortDescription: z.string().optional(),
        description: z.string().optional(),
        basePrice: z.number().nonnegative().optional(),
        extraAdultPrice: z.number().nonnegative().optional(),
        extraChildPrice: z.number().nonnegative().optional(),
        maxAdults: z.number().int().positive().optional(),
        maxChildren: z.number().int().nonnegative().optional(),
        bedConfiguration: z.string().optional(),
        sizeSqm: z.number().int().positive().optional(),
        featured: z.boolean().optional(),
      })
      .parse(req.body);

    const updated = await query(
      `UPDATE room_types SET
         name = COALESCE($1, name),
         short_description = COALESCE($2, short_description),
         description = COALESCE($3, description),
         base_price = COALESCE($4, base_price),
         extra_adult_price = COALESCE($5, extra_adult_price),
         extra_child_price = COALESCE($6, extra_child_price),
         max_adults = COALESCE($7, max_adults),
         max_children = COALESCE($8, max_children),
         bed_configuration = COALESCE($9, bed_configuration),
         size_sqm = COALESCE($10, size_sqm),
         featured = COALESCE($11, featured)
       WHERE id = $12 RETURNING *`,
      [
        body.name ?? null,
        body.shortDescription ?? null,
        body.description ?? null,
        body.basePrice ?? null,
        body.extraAdultPrice ?? null,
        body.extraChildPrice ?? null,
        body.maxAdults ?? null,
        body.maxChildren ?? null,
        body.bedConfiguration ?? null,
        body.sizeSqm ?? null,
        body.featured ?? null,
        req.params.id,
      ]
    );
    if (!updated.rows[0]) throw new NotFoundError('Room category not found');
    res.json({ success: true, data: updated.rows[0] });
  })
);

// Availability Check Endpoint
router.get(
  '/availability',
  asyncHandler(async (req, res) => {
    const checkIn = String(req.query.checkIn || '');
    const checkOut = String(req.query.checkOut || '');
    const adults = Number(req.query.adults || 2);
    const children = Number(req.query.children || 0);
    const roomsRequested = Number(req.query.rooms || 1);
    const categorySlug = req.query.category ? String(req.query.category) : null;
    const bedType = req.query.bedType ? String(req.query.bedType) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;

    if (!checkIn || !checkOut) {
      throw new BadRequestError('checkIn and checkOut dates are required (YYYY-MM-DD)');
    }
    const dIn = new Date(checkIn);
    const dOut = new Date(checkOut);
    if (Number.isNaN(dIn.getTime()) || Number.isNaN(dOut.getTime()) || dOut <= dIn) {
      throw new BadRequestError('Invalid date range: checkOut must be after checkIn');
    }
    const nights = Math.round((dOut.getTime() - dIn.getTime()) / (1000 * 60 * 60 * 24));

    const seasonRes = await query<{ multiplier: string; name: string }>(
      `SELECT multiplier, name FROM room_rate_seasons
       WHERE is_active = true AND start_date <= $1::date AND end_date >= $1::date
       ORDER BY multiplier DESC LIMIT 1`,
      [checkIn]
    );
    const seasonMultiplier = Number(seasonRes.rows[0]?.multiplier || 1);

    const availableCategories = await query<{
      id: string;
      name: string;
      slug: string;
      short_description: string;
      description: string;
      base_price: string;
      extra_adult_price: string;
      extra_child_price: string;
      max_adults: number;
      max_children: number;
      bed_configuration: string;
      size_sqm: number;
      image_url: string;
      available_rooms_count: number;
      available_room_ids: string[];
    }>(
      `SELECT rt.*,
              COUNT(r.id)::int AS available_rooms_count,
              ARRAY_AGG(r.id ORDER BY r.room_number) AS available_room_ids,
              COALESCE((
                SELECT json_agg(json_build_object('id', a.id, 'name', a.name, 'slug', a.slug, 'icon', a.icon))
                FROM room_amenities ra JOIN amenities a ON a.id = ra.amenity_id
                WHERE ra.room_type_id = rt.id
              ), '[]') AS amenities
       FROM room_types rt
       JOIN rooms r ON r.room_type_id = rt.id
       WHERE rt.is_active = true
         AND r.deleted_at IS NULL
         AND r.is_active = true
         AND r.status NOT IN ('maintenance', 'out_of_order')
         AND ($5::text IS NULL OR rt.slug = $5)
         AND ($6::text IS NULL OR rt.bed_configuration ILIKE '%' || $6 || '%')
         AND ($7::numeric IS NULL OR rt.base_price <= $7)
         AND (rt.max_adults + rt.max_children) >= $3
         AND NOT EXISTS (
           SELECT 1 FROM reservation_rooms rr
           WHERE rr.room_id = r.id
             AND rr.status IN ('pending', 'confirmed', 'checked_in')
             AND rr.check_in_date < $2::date
             AND rr.check_out_date > $1::date
         )
       GROUP BY rt.id
       HAVING COUNT(r.id) >= $4
       ORDER BY rt.base_price ASC`,
      [checkIn, checkOut, Math.ceil((adults + children) / Math.max(roomsRequested, 1)), roomsRequested, categorySlug, bedType, maxPrice]
    );

    const enriched = availableCategories.rows.map((cat) => {
      const nightlyRate = Math.round(Number(cat.base_price) * seasonMultiplier * 100) / 100;
      const estimatedSubtotal = Math.round(nightlyRate * nights * roomsRequested * 100) / 100;
      return {
        ...cat,
        nights,
        season_name: seasonRes.rows[0]?.name || null,
        season_multiplier: seasonMultiplier,
        effective_nightly_rate: nightlyRate,
        estimated_subtotal: estimatedSubtotal,
      };
    });

    res.json({ success: true, data: { checkIn, checkOut, nights, roomsRequested, categories: enriched } });
  })
);

// Rooms Management
router.get(
  '/rooms',
  requireAuth,
  requirePermission('rooms:read', 'reservations:read', 'housekeeping:read', 'maintenance:read'),
  asyncHandler(async (req, res) => {
    const status = req.query.status ? String(req.query.status) : null;
    const categoryId = req.query.roomTypeId ? String(req.query.roomTypeId) : null;
    const rows = await query(
      `SELECT r.*, rt.name AS category_name, rt.slug AS category_slug, rt.base_price, rt.bed_configuration, rt.size_sqm,
              (SELECT res.reservation_number FROM reservation_rooms rr
               JOIN reservations res ON res.id = rr.reservation_id
               WHERE rr.room_id = r.id AND rr.status = 'checked_in' LIMIT 1) AS active_reservation_number
       FROM rooms r
       JOIN room_types rt ON rt.id = r.room_type_id
       WHERE r.deleted_at IS NULL
         AND ($1::text IS NULL OR r.status = $1)
         AND ($2::uuid IS NULL OR r.room_type_id = $2::uuid)
       ORDER BY r.room_number ASC`,
      [status, categoryId]
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.get(
  '/rooms/calendar',
  requireAuth,
  requirePermission('rooms:read', 'reservations:read'),
  asyncHandler(async (req, res) => {
    const from = String(req.query.from || new Date().toISOString().slice(0, 10));
    const to = String(
      req.query.to ||
        new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    );
    const [rooms, bookings] = await Promise.all([
      query(
        `SELECT r.id, r.room_number, r.floor, r.status, r.housekeeping_status, rt.name AS category_name
         FROM rooms r JOIN room_types rt ON rt.id = r.room_type_id
         WHERE r.deleted_at IS NULL ORDER BY r.room_number`
      ),
      query(
        `SELECT rr.id, rr.room_id, rr.reservation_id, rr.check_in_date, rr.check_out_date, rr.status,
                res.reservation_number, g.full_name AS guest_name
         FROM reservation_rooms rr
         JOIN reservations res ON res.id = rr.reservation_id
         JOIN guests g ON g.id = res.guest_id
         WHERE rr.room_id IS NOT NULL
           AND rr.status IN ('pending', 'confirmed', 'checked_in')
           AND rr.check_in_date < $2::date AND rr.check_out_date > $1::date`,
        [from, to]
      ),
    ]);
    res.json({ success: true, data: { from, to, rooms: rooms.rows, bookings: bookings.rows } });
  })
);

router.post(
  '/rooms',
  requireAuth,
  requirePermission('rooms:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        roomNumber: z.string().min(1),
        roomTypeId: z.string().uuid(),
        floor: z.number().int().min(0),
        wing: z.string().default('Main Wing'),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const created = await query(
      `INSERT INTO rooms (hotel_id, room_type_id, room_number, floor, wing, notes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.user!.hotelId, body.roomTypeId, body.roomNumber, body.floor, body.wing, body.notes || null]
    );
    await recordAuditLog({
      hotelId: req.user!.hotelId,
      userId: req.user!.id,
      action: 'CREATE_ROOM',
      entityType: 'room',
      entityId: String(created.rows[0].id),
      newValues: body,
      req,
    });
    res.status(201).json({ success: true, data: created.rows[0] });
  })
);

router.put(
  '/rooms/:id',
  requireAuth,
  requirePermission('rooms:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        roomNumber: z.string().min(1).optional(),
        roomTypeId: z.string().uuid().optional(),
        floor: z.number().int().min(0).optional(),
        wing: z.string().min(1).optional(),
        notes: z.string().nullable().optional(),
      })
      .parse(req.body);

    const updated = await query(
      `UPDATE rooms SET
         room_number = COALESCE($1, room_number),
         room_type_id = COALESCE($2, room_type_id),
         floor = COALESCE($3, floor),
         wing = COALESCE($4, wing),
         notes = CASE WHEN $5::boolean THEN $6 ELSE notes END
       WHERE id = $7 AND deleted_at IS NULL
       RETURNING *`,
      [
        body.roomNumber ?? null,
        body.roomTypeId ?? null,
        body.floor ?? null,
        body.wing ?? null,
        body.notes !== undefined,
        body.notes ?? null,
        req.params.id,
      ]
    );
    if (updated.rows.length === 0) throw new NotFoundError('Room not found');
    await recordAuditLog({
      hotelId: req.user!.hotelId,
      userId: req.user!.id,
      action: 'UPDATE_ROOM',
      entityType: 'room',
      entityId: String(updated.rows[0].id),
      newValues: body,
      req,
    });
    res.json({ success: true, data: updated.rows[0] });
  })
);

router.patch(
  '/rooms/:id/status',
  requireAuth,
  requirePermission('rooms:write', 'housekeeping:write', 'front_desk:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z
          .enum(['available', 'occupied', 'reserved', 'cleaning', 'inspected', 'maintenance', 'out_of_order'])
          .optional(),
        housekeepingStatus: z
          .enum(['dirty', 'cleaning_assigned', 'in_progress', 'inspection', 'clean', 'ready'])
          .optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const updated = await withTransaction(async (tx) => {
      const currRes = await tx.query<{ id: string; status: string; housekeeping_status: string }>(
        'SELECT id, status, housekeeping_status FROM rooms WHERE id = $1 AND deleted_at IS NULL FOR UPDATE',
        [req.params.id]
      );
      const curr = currRes.rows[0];
      if (!curr) throw new NotFoundError('Room not found');

      const nextHk = body.housekeepingStatus ?? curr.housekeeping_status;
      if (body.status === 'available' && !['clean', 'ready', 'inspection'].includes(nextHk)) {
        throw new ConflictError(
          'Room cannot be marked available until housekeeping status is clean or ready.'
        );
      }
      if (body.status === 'available') {
        const pendingHk = await tx.query<{ count: string }>(
          `SELECT COUNT(*) AS count FROM housekeeping_tasks
           WHERE room_id = $1 AND status IN ('dirty', 'assigned', 'in_progress')`,
          [req.params.id]
        );
        if (Number(pendingHk.rows[0]?.count || 0) > 0) {
          throw new ConflictError(
            'Active housekeeping task must be completed before marking room available.'
          );
        }
      }

      const upd = await tx.query(
        `UPDATE rooms SET
           status = COALESCE($1, status),
           housekeeping_status = COALESCE($2, housekeeping_status),
           notes = COALESCE($3, notes)
         WHERE id = $4 RETURNING *`,
        [body.status ?? null, body.housekeepingStatus ?? null, body.notes ?? null, req.params.id]
      );
      broadcastRealtimeEvent('rooms', 'UPDATE', upd.rows[0]);
      return upd.rows[0];
    });

    res.json({ success: true, data: updated });
  })
);

router.delete(
  '/rooms/:id',
  requireAuth,
  requirePermission('rooms:write'),
  asyncHandler(async (req, res) => {
    const active = await query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM reservation_rooms
       WHERE room_id = $1 AND status IN ('confirmed', 'checked_in')`,
      [req.params.id]
    );
    if (Number(active.rows[0]?.count || 0) > 0) {
      throw new ConflictError('Cannot archive room with confirmed or active reservations');
    }
    await query('UPDATE rooms SET deleted_at = NOW(), is_active = false WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Room archived' });
  })
);

// Seasonal Pricing Management
router.get(
  '/room-rates/seasons',
  requireAuth,
  requirePermission('rooms:read'),
  asyncHandler(async (_req, res) => {
    const rows = await query('SELECT * FROM room_rate_seasons ORDER BY start_date ASC');
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/room-rates/seasons',
  requireAuth,
  requirePermission('rooms:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().min(2),
        startDate: z.string(),
        endDate: z.string(),
        multiplier: z.number().positive(),
        fixedAdjustment: z.number().default(0),
      })
      .parse(req.body);
    const row = await query(
      `INSERT INTO room_rate_seasons (hotel_id, name, start_date, end_date, multiplier, fixed_adjustment)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.user!.hotelId, body.name, body.startDate, body.endDate, body.multiplier, body.fixedAdjustment]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

export default router;
