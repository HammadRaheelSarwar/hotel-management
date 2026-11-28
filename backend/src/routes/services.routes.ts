import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, ConflictError, NotFoundError } from '../utils/errors.js';
import { optionalAuth, requireAuth, requirePermission } from '../middleware/auth.js';
import { createNotification } from '../utils/notifications.js';
import { registerRealtimeClient } from '../utils/realtime.js';

const router = Router();

// REALTIME STREAM (SSE fallback alongside Supabase Realtime)
router.get('/realtime/stream', (req, res) => {
  void req;
  registerRealtimeClient(res);
});

// SPA SERVICES & APPOINTMENTS
router.get(
  '/spa/services',
  asyncHandler(async (_req, res) => {
    const rows = await query('SELECT * FROM spa_services WHERE is_active = true ORDER BY price ASC');
    res.json({ success: true, data: rows.rows });
  })
);

router.get(
  '/spa/slots',
  asyncHandler(async (req, res) => {
    const date = String(req.query.date || new Date().toISOString().slice(0, 10));
    const booked = await query<{ start_time: string }>(
      `SELECT start_time FROM spa_appointments WHERE appointment_date = $1::date AND status NOT IN ('cancelled', 'no_show')`,
      [date]
    );
    const bookedTimes = new Set(booked.rows.map((b) => String(b.start_time).slice(0, 5)));
    const allSlots = ['09:00', '10:30', '12:00', '14:00', '15:30', '17:00', '18:30', '20:00'];
    res.json({
      success: true,
      data: allSlots.map((slot) => ({ time: slot, available: !bookedTimes.has(slot) })),
    });
  })
);

router.get(
  '/spa/appointments',
  requireAuth,
  requirePermission('spa:manage'),
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT sa.*, ss.name AS service_name, ss.duration_minutes, e.full_name AS therapist_name
       FROM spa_appointments sa
       JOIN spa_services ss ON ss.id = sa.spa_service_id
       LEFT JOIN employees e ON e.id = sa.therapist_id
       ORDER BY sa.appointment_date DESC, sa.start_time ASC`
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/spa/appointments',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        spaServiceId: z.string().uuid(),
        customerName: z.string().min(2),
        customerEmail: z.string().email().optional(),
        customerPhone: z.string().optional(),
        reservationId: z.string().uuid().optional(),
        appointmentDate: z.string(),
        startTime: z.string(),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const appt = await withTransaction(async (tx) => {
      const svcRes = await tx.query<{ id: string; hotel_id: string; name: string; price: string; duration_minutes: number }>(
        'SELECT * FROM spa_services WHERE id = $1 AND is_active = true',
        [body.spaServiceId]
      );
      const svc = svcRes.rows[0];
      if (!svc) throw new NotFoundError('Spa treatment not found');

      const [hh, mm] = body.startTime.split(':').map(Number);
      const endMins = hh * 60 + mm + svc.duration_minutes;
      const endTime = `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}`;

      const apptNo = `SPA-${Date.now().toString().slice(-6)}`;
      const ins = await tx.query(
        `INSERT INTO spa_appointments (
          hotel_id, appointment_number, spa_service_id, guest_id, customer_name,
          customer_email, customer_phone, reservation_id, appointment_date,
          start_time, end_time, price_snapshot, posted_to_folio, notes
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10::time,$11::time,$12,$13,$14) RETURNING *`,
        [
          svc.hotel_id,
          apptNo,
          svc.id,
          req.user?.guestId || null,
          body.customerName,
          body.customerEmail || null,
          body.customerPhone || null,
          body.reservationId || null,
          body.appointmentDate,
          body.startTime,
          endTime,
          svc.price,
          Boolean(body.reservationId),
          body.notes || null,
        ]
      );

      if (body.reservationId) {
        const folio = await tx.query<{ id: string }>('SELECT id FROM guest_folios WHERE reservation_id = $1', [
          body.reservationId,
        ]);
        if (folio.rows[0]) {
          await tx.query(
            `INSERT INTO folio_items (folio_id, hotel_id, category, reference_type, reference_id, description, quantity, unit_price, total_amount)
             VALUES ($1,$2,'spa','spa_appointment',$3,$4,1,$5,$5)`,
            [folio.rows[0].id, svc.hotel_id, ins.rows[0].id, `Spa: ${svc.name}`, svc.price]
          );
          await tx.query(
            `UPDATE guest_folios SET total_charges = total_charges + $1, balance_due = balance_due + $1 WHERE id = $2`,
            [svc.price, folio.rows[0].id]
          );
        }
      }

      await createNotification({
        hotelId: svc.hotel_id,
        targetRole: 'spa_manager',
        type: 'spa',
        title: `New Spa Booking ${apptNo}`,
        message: `${body.customerName} booked ${svc.name} on ${body.appointmentDate} at ${body.startTime}.`,
        link: '/admin/spa',
        emailTo: body.customerEmail || null,
        tx,
      });

      return ins.rows[0];
    });

    res.status(201).json({ success: true, data: appt });
  })
);

router.patch(
  '/spa/appointments/:id',
  requireAuth,
  requirePermission('spa:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.enum(['booked', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show']).optional(),
        therapistId: z.string().uuid().nullable().optional(),
      })
      .parse(req.body);
    const upd = await query(
      `UPDATE spa_appointments SET status = COALESCE($1, status), therapist_id = COALESCE($2, therapist_id) WHERE id = $3 RETURNING *`,
      [body.status ?? null, body.therapistId ?? null, req.params.id]
    );
    if (!upd.rows[0]) throw new NotFoundError('Spa appointment not found');
    res.json({ success: true, data: upd.rows[0] });
  })
);

// EVENTS & BANQUETS
router.get(
  '/events',
  requireAuth,
  requirePermission('events:manage'),
  asyncHandler(async (_req, res) => {
    const [halls, bookings] = await Promise.all([
      query('SELECT * FROM event_halls WHERE is_active = true ORDER BY capacity DESC'),
      query(
        `SELECT eb.*, eh.name AS hall_name FROM event_bookings eb
         JOIN event_halls eh ON eh.id = eb.hall_id
         ORDER BY eb.event_date DESC`
      ),
    ]);
    res.json({ success: true, data: { halls: halls.rows, bookings: bookings.rows } });
  })
);

router.post(
  '/events/bookings',
  requireAuth,
  requirePermission('events:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        hallId: z.string().uuid(),
        organizerName: z.string().min(2),
        organizerEmail: z.string().email(),
        organizerPhone: z.string().min(4),
        eventType: z.enum(['wedding', 'corporate', 'gala', 'conference', 'private_dining', 'other']),
        packageName: z.string().min(2),
        eventDate: z.string(),
        startTime: z.string(),
        endTime: z.string(),
        guestCount: z.number().int().positive(),
        cateringNotes: z.string().optional(),
        equipmentRequirements: z.string().optional(),
        totalAmount: z.number().nonnegative(),
      })
      .parse(req.body);

    const overlap = await query(
      `SELECT id FROM event_bookings WHERE hall_id = $1 AND event_date = $2::date AND status IN ('confirmed', 'in_progress')`,
      [body.hallId, body.eventDate]
    );
    if (overlap.rows[0]) throw new ConflictError('Event hall already booked on this date');

    const bkNo = `EVT-${Date.now().toString().slice(-6)}`;
    const row = await query(
      `INSERT INTO event_bookings (
        hotel_id, booking_number, hall_id, organizer_name, organizer_email, organizer_phone,
        event_type, package_name, event_date, start_time, end_time, guest_count,
        catering_notes, equipment_requirements, total_amount, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10::time,$11::time,$12,$13,$14,$15,'confirmed') RETURNING *`,
      [
        req.user!.hotelId,
        bkNo,
        body.hallId,
        body.organizerName,
        body.organizerEmail,
        body.organizerPhone,
        body.eventType,
        body.packageName,
        body.eventDate,
        body.startTime,
        body.endTime,
        body.guestCount,
        body.cateringNotes || null,
        body.equipmentRequirements || null,
        body.totalAmount,
      ]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

// LAUNDRY & AIRPORT TRANSFERS
router.get(
  '/laundry',
  requireAuth,
  requirePermission('housekeeping:read', 'room_service:read'),
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT lr.*, rm.room_number, g.full_name AS guest_name
       FROM laundry_requests lr
       LEFT JOIN rooms rm ON rm.id = lr.room_id
       LEFT JOIN guests g ON g.id = lr.guest_id
       ORDER BY lr.created_at DESC`
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/laundry',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        roomId: z.string().uuid().optional(),
        reservationId: z.string().uuid().optional(),
        itemsJson: z.array(z.object({ item: z.string(), qty: z.number().int().positive(), price: z.number().nonnegative() })).min(1),
        expressService: z.boolean().default(false),
      })
      .parse(req.body);
    const totalItems = body.itemsJson.reduce((s, i) => s + i.qty, 0);
    const totalAmount =
      body.itemsJson.reduce((s, i) => s + i.qty * i.price, 0) * (body.expressService ? 1.5 : 1);
    const reqNo = `LND-${Date.now().toString().slice(-6)}`;
    const row = await query(
      `INSERT INTO laundry_requests (hotel_id, request_number, reservation_id, room_id, guest_id, items_json, total_items, total_amount, express_service)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [req.user!.hotelId, reqNo, body.reservationId || null, body.roomId || null, req.user!.guestId || null, JSON.stringify(body.itemsJson), totalItems, totalAmount, body.expressService]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.get(
  '/transfers',
  requireAuth,
  requirePermission('front_desk:manage', 'reservations:read'),
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT tb.*, g.full_name AS guest_name, r.reservation_number
       FROM transfer_bookings tb
       LEFT JOIN guests g ON g.id = tb.guest_id
       LEFT JOIN reservations r ON r.id = tb.reservation_id
       ORDER BY tb.scheduled_at DESC`
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/transfers',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        reservationId: z.string().uuid().optional(),
        transferType: z.enum(['airport_pickup', 'airport_dropoff', 'chauffeur_hourly', 'city_transfer']),
        pickupLocation: z.string().min(2),
        dropoffLocation: z.string().min(2),
        flightNumber: z.string().optional(),
        scheduledAt: z.string(),
        vehicleDetails: z.string().default('Mercedes-Maybach S680'),
        chargeAmount: z.number().nonnegative().default(180),
      })
      .parse(req.body);
    const row = await query(
      `INSERT INTO transfer_bookings (hotel_id, reservation_id, guest_id, transfer_type, pickup_location, dropoff_location, flight_number, scheduled_at, vehicle_details, charge_amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz,$9,$10) RETURNING *`,
      [req.user!.hotelId, body.reservationId || null, req.user!.guestId || null, body.transferType, body.pickupLocation, body.dropoffLocation, body.flightNumber || null, body.scheduledAt, body.vehicleDetails, body.chargeAmount]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

// REVIEWS
router.get(
  '/reviews',
  asyncHandler(async (_req, res) => {
    const rows = await query('SELECT * FROM reviews ORDER BY created_at DESC LIMIT 100');
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/reviews',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        rating: z.number().int().min(1).max(5),
        title: z.string().min(2),
        comment: z.string().min(8),
        reservationId: z.string().uuid().optional(),
      })
      .parse(req.body);

    const row = await query(
      `INSERT INTO reviews (hotel_id, guest_id, reservation_id, reviewer_name, rating, title, comment, is_published)
       VALUES ($1,$2,$3,$4,$5,$6,$7,true) RETURNING *`,
      [req.user!.hotelId, req.user!.guestId || null, body.reservationId || null, req.user!.fullName, body.rating, body.title, body.comment]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.patch(
  '/reviews/:id',
  requireAuth,
  requirePermission('reviews:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        isPublished: z.boolean().optional(),
        isFeatured: z.boolean().optional(),
        staffReply: z.string().optional(),
      })
      .parse(req.body);
    const upd = await query(
      `UPDATE reviews SET
         is_published = COALESCE($1, is_published),
         is_featured = COALESCE($2, is_featured),
         staff_reply = COALESCE($3, staff_reply),
         replied_by = CASE WHEN $3 IS NOT NULL THEN $4 ELSE replied_by END,
         replied_at = CASE WHEN $3 IS NOT NULL THEN NOW() ELSE replied_at END
       WHERE id = $5 RETURNING *`,
      [body.isPublished ?? null, body.isFeatured ?? null, body.staffReply ?? null, req.user!.id, req.params.id]
    );
    if (!upd.rows[0]) throw new NotFoundError('Review not found');
    res.json({ success: true, data: upd.rows[0] });
  })
);

// NOTIFICATIONS
router.get(
  '/notifications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const isExec = req.user!.roles.some((r) => ['super_admin', 'hotel_owner', 'hotel_manager'].includes(r));
    const rows = await query(
      `SELECT * FROM notifications
       WHERE user_id = $1 OR target_role = ANY($2::text[]) OR target_role IS NULL OR ($3::boolean = true AND target_role <> 'guest')
       ORDER BY created_at DESC LIMIT 60`,
      [req.user!.id, req.user!.roles, isExec]
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.patch(
  '/notifications/:id/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    await query('UPDATE notifications SET is_read = true, read_at = NOW() WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  })
);

router.post(
  '/notifications/read-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    const isExec = req.user!.roles.some((r) => ['super_admin', 'hotel_owner', 'hotel_manager'].includes(r));
    await query(
      `UPDATE notifications SET is_read = true, read_at = NOW()
       WHERE (user_id = $1 OR target_role = ANY($2::text[]) OR target_role IS NULL OR ($3::boolean = true AND target_role <> 'guest')) AND is_read = false`,
      [req.user!.id, req.user!.roles, isExec]
    );
    res.json({ success: true });
  })
);

export default router;
