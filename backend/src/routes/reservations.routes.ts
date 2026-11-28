import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import {
  asyncHandler,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';
import { optionalAuth, requireAuth, requirePermission } from '../middleware/auth.js';
import { encryptSensitive, maskIdNumber } from '../utils/crypto.js';
import { recordAuditLog } from '../utils/audit.js';
import { createNotification } from '../utils/notifications.js';
import { broadcastRealtimeEvent } from '../utils/realtime.js';

const router = Router();

const createReservationSchema = z.object({
  roomTypeId: z.string().uuid(),
  roomId: z.string().uuid().optional(),
  roomsCount: z.number().int().min(1).max(10).default(1),
  checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adults: z.number().int().min(1).max(20).default(2),
  children: z.number().int().min(0).max(20).default(0),
  source: z.enum(['website', 'reception', 'walk_in', 'corporate', 'group', 'ota']).default('website'),
  bookingType: z.enum(['individual', 'group', 'corporate', 'walk_in']).default('individual'),
  promoCode: z.string().optional(),
  discountPercentOverride: z.number().min(0).max(100).optional(),
  specialRequests: z.string().max(1000).optional(),
  advancePaymentAmount: z.number().min(0).optional(),
  advancePaymentMethod: z
    .enum(['cash', 'debit_card', 'credit_card', 'bank_transfer', 'online_payment'])
    .optional(),
  guest: z.object({
    id: z.string().uuid().optional(),
    fullName: z.string().min(2),
    email: z.string().email(),
    phone: z.string().min(4),
    address: z.string().optional(),
    country: z.string().optional(),
    idType: z.enum(['passport', 'national_id', 'drivers_license', 'other']).optional(),
    idNumber: z.string().optional(),
  }),
});

// Create Reservation (Public Website OR Staff Reception) with trusted server-side pricing & transactional lock
router.post(
  '/reservations',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const body = createReservationSchema.parse(req.body);

    const dIn = new Date(body.checkInDate);
    const dOut = new Date(body.checkOutDate);
    if (Number.isNaN(dIn.getTime()) || Number.isNaN(dOut.getTime()) || dOut <= dIn) {
      throw new BadRequestError('Check-out date must be strictly after check-in date');
    }
    const nights = Math.round((dOut.getTime() - dIn.getTime()) / (1000 * 60 * 60 * 24));

    const isStaff = Boolean(req.user && req.user.roles.some((r) => r !== 'guest'));
    if (body.discountPercentOverride && !isStaff) {
      throw new ForbiddenError('Only authorized hotel staff can apply manual discounts');
    }

    const result = await withTransaction(async (tx) => {
      const hotelRes = await tx.query<{ id: string }>('SELECT id FROM hotels LIMIT 1');
      const hotelId = req.user?.hotelId || hotelRes.rows[0]?.id;
      if (!hotelId) throw new BadRequestError('Hotel not initialized');

      const settingsRes = await tx.query<{ tax_rate: string; deposit_percentage: string }>(
        'SELECT tax_rate, deposit_percentage FROM hotel_settings WHERE hotel_id = $1 LIMIT 1',
        [hotelId]
      );
      const taxRate = Number(settingsRes.rows[0]?.tax_rate || 12);
      const depositPct = Number(settingsRes.rows[0]?.deposit_percentage || 25);

      const rtRes = await tx.query<{
        id: string;
        name: string;
        base_price: string;
        extra_adult_price: string;
        extra_child_price: string;
        max_adults: number;
        max_children: number;
      }>('SELECT * FROM room_types WHERE id = $1 AND is_active = true', [body.roomTypeId]);
      const roomType = rtRes.rows[0];
      if (!roomType) throw new NotFoundError('Selected room category not found');

      // Check seasonal multiplier on DB
      const seasonRes = await tx.query<{ multiplier: string; fixed_adjustment: string }>(
        `SELECT multiplier, fixed_adjustment FROM room_rate_seasons
         WHERE hotel_id = $1 AND is_active = true AND start_date <= $2::date AND end_date >= $2::date
         ORDER BY multiplier DESC LIMIT 1`,
        [hotelId, body.checkInDate]
      );
      const multiplier = Number(seasonRes.rows[0]?.multiplier || 1);
      const fixedAdj = Number(seasonRes.rows[0]?.fixed_adjustment || 0);
      const nightlyRate = Math.round((Number(roomType.base_price) * multiplier + fixedAdj) * 100) / 100;

      // Lock & assign specific available rooms atomically to prevent double bookings
      let selectedRoomIds: string[] = [];
      if (body.roomId) {
        const specificRes = await tx.query<{ id: string; status: string }>(
          `SELECT r.id, r.status FROM rooms r
           WHERE r.id = $1 AND r.deleted_at IS NULL AND r.is_active = true
             AND r.status NOT IN ('maintenance', 'out_of_order')
           FOR UPDATE`,
          [body.roomId]
        );
        if (!specificRes.rows[0]) {
          throw new ConflictError('Requested room is unavailable or out of service');
        }
        const conflictCheck = await tx.query<{ id: string }>(
          `SELECT id FROM reservation_rooms
           WHERE room_id = $1 AND status IN ('pending', 'confirmed', 'checked_in')
             AND check_in_date < $3::date AND check_out_date > $2::date
           LIMIT 1`,
          [body.roomId, body.checkInDate, body.checkOutDate]
        );
        if (conflictCheck.rows[0]) {
          throw new ConflictError('Selected room is already booked for those dates');
        }
        selectedRoomIds = [body.roomId];
      } else {
        const availRooms = await tx.query<{ id: string }>(
          `SELECT r.id FROM rooms r
           WHERE r.room_type_id = $1 AND r.deleted_at IS NULL AND r.is_active = true
             AND r.status NOT IN ('maintenance', 'out_of_order')
             AND NOT EXISTS (
               SELECT 1 FROM reservation_rooms rr
               WHERE rr.room_id = r.id
                 AND rr.status IN ('pending', 'confirmed', 'checked_in')
                 AND rr.check_in_date < $3::date
                 AND rr.check_out_date > $2::date
             )
           ORDER BY r.room_number ASC
           LIMIT $4
           FOR UPDATE`,
          [body.roomTypeId, body.checkInDate, body.checkOutDate, body.roomsCount]
        );
        if (availRooms.rows.length < body.roomsCount) {
          throw new ConflictError(
            `Only ${availRooms.rows.length} ${roomType.name} room(s) available for ${body.checkInDate} to ${body.checkOutDate}`
          );
        }
        selectedRoomIds = availRooms.rows.map((r) => r.id);
      }

      // Trusted Pricing Calculation (server-side only!)
      const roomSubtotal = Math.round(nightlyRate * nights * selectedRoomIds.length * 100) / 100;
      const includedAdults = roomType.max_adults * selectedRoomIds.length;
      const extraAdults = Math.max(0, body.adults - includedAdults);
      const extraGuestAmount =
        Math.round(
          (extraAdults * Number(roomType.extra_adult_price) +
            body.children * Number(roomType.extra_child_price)) *
            nights *
            100
        ) / 100;

      let discountPct = body.discountPercentOverride ?? 0;
      if (body.promoCode) {
        const offerRes = await tx.query<{ discount_percentage: string }>(
          `SELECT discount_percentage FROM offers
           WHERE hotel_id = $1 AND UPPER(promo_code) = $2 AND is_active = true
             AND valid_from <= CURRENT_DATE AND valid_to >= CURRENT_DATE
           LIMIT 1`,
          [hotelId, body.promoCode.trim().toUpperCase()]
        );
        if (offerRes.rows[0]) {
          discountPct = Math.max(discountPct, Number(offerRes.rows[0].discount_percentage));
        }
      }

      const discountAmount = Math.round((roomSubtotal * discountPct) / 100 * 100) / 100;
      const taxableBase = Math.max(0, roomSubtotal + extraGuestAmount - discountAmount);
      const taxAmount = Math.round((taxableBase * taxRate) / 100 * 100) / 100;
      const totalAmount = Math.round((taxableBase + taxAmount) * 100) / 100;
      const depositRequired = Math.round((totalAmount * depositPct) / 100 * 100) / 100;

      // Resolve or create guest record
      let guestId = body.guest.id || req.user?.guestId || null;
      if (!guestId) {
        const byEmail = await tx.query<{ id: string }>(
          'SELECT id FROM guests WHERE hotel_id = $1 AND LOWER(email) = $2 AND deleted_at IS NULL LIMIT 1',
          [hotelId, body.guest.email.toLowerCase()]
        );
        guestId = byEmail.rows[0]?.id || null;
      }

      const encryptedId = body.guest.idNumber ? encryptSensitive(body.guest.idNumber) : null;
      const idLast4 = body.guest.idNumber ? body.guest.idNumber.slice(-4) : null;

      if (guestId) {
        await tx.query(
          `UPDATE guests SET
             full_name = $1, phone = $2,
             address = COALESCE($3, address),
             country = COALESCE($4, country),
             id_type = COALESCE($5, id_type),
             id_number_encrypted = COALESCE($6, id_number_encrypted),
             id_last4 = COALESCE($7, id_last4)
           WHERE id = $8`,
          [
            body.guest.fullName,
            body.guest.phone,
            body.guest.address || null,
            body.guest.country || null,
            body.guest.idType || null,
            encryptedId,
            idLast4,
            guestId,
          ]
        );
      } else {
        const gRes = await tx.query<{ id: string }>(
          `INSERT INTO guests (hotel_id, profile_id, full_name, email, phone, address, country, id_type, id_number_encrypted, id_last4)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
          [
            hotelId,
            req.user?.roles.includes('guest') ? req.user.id : null,
            body.guest.fullName,
            body.guest.email.toLowerCase(),
            body.guest.phone,
            body.guest.address || null,
            body.guest.country || 'Switzerland',
            body.guest.idType || null,
            encryptedId,
            idLast4,
          ]
        );
        guestId = gRes.rows[0].id;
      }

      const resNumber = `GH-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
      const paidAmount =
        body.advancePaymentAmount && body.advancePaymentAmount > 0
          ? Math.min(body.advancePaymentAmount, totalAmount)
          : 0;
      const balanceDue = Math.round((totalAmount - paidAmount) * 100) / 100;
      const initialStatus = paidAmount > 0 || isStaff ? 'confirmed' : 'pending';

      const rRes = await tx.query<{ id: string }>(
        `INSERT INTO reservations (
          hotel_id, reservation_number, guest_id, source, booking_type, status,
          check_in_date, check_out_date, nights, adults, children, promo_code,
          subtotal_amount, extra_guest_amount, discount_amount, tax_amount,
          total_amount, deposit_required, paid_amount, balance_due, special_requests, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING *`,
        [
          hotelId,
          resNumber,
          guestId,
          body.source,
          body.bookingType,
          initialStatus,
          body.checkInDate,
          body.checkOutDate,
          nights,
          body.adults,
          body.children,
          body.promoCode || null,
          roomSubtotal,
          extraGuestAmount,
          discountAmount,
          taxAmount,
          totalAmount,
          depositRequired,
          paidAmount,
          balanceDue,
          body.specialRequests || null,
          req.user?.id || null,
        ]
      );
      const reservation = rRes.rows[0];

      // Insert room snapshots (trigger & exclusion constraint guarantee zero double booking!)
      const perRoomSub = Math.round((roomSubtotal / selectedRoomIds.length) * 100) / 100;
      for (const roomId of selectedRoomIds) {
        await tx.query(
          `INSERT INTO reservation_rooms (
            reservation_id, room_id, room_type_id, check_in_date, check_out_date,
            nightly_rate_snapshot, extra_guest_rate_snapshot, tax_rate_snapshot, subtotal_snapshot, status, assigned_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())`,
          [
            reservation.id,
            roomId,
            roomType.id,
            body.checkInDate,
            body.checkOutDate,
            nightlyRate,
            extraGuestAmount,
            taxRate,
            perRoomSub,
            initialStatus,
          ]
        );
      }

      await tx.query(
        `INSERT INTO reservation_guests (reservation_id, guest_id, is_primary, full_name) VALUES ($1,$2,true,$3)`,
        [reservation.id, guestId, body.guest.fullName]
      );

      // Create unified Guest Folio
      const folioRes = await tx.query<{ id: string }>(
        `INSERT INTO guest_folios (
          hotel_id, folio_number, reservation_id, guest_id, status,
          total_charges, total_discounts, total_taxes, total_paid, balance_due
        ) VALUES ($1,$2,$3,$4,'open',$5,$6,$7,$8,$9) RETURNING id`,
        [
          hotelId,
          `FOL-${resNumber}`,
          reservation.id,
          guestId,
          roomSubtotal + extraGuestAmount,
          discountAmount,
          taxAmount,
          paidAmount,
          balanceDue,
        ]
      );
      const folioId = folioRes.rows[0].id;

      await tx.query(
        `INSERT INTO folio_items (
          folio_id, hotel_id, category, reference_type, reference_id, description,
          quantity, unit_price, discount_amount, tax_amount, total_amount, posted_by
        ) VALUES ($1,$2,'room_charge','reservation',$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          folioId,
          hotelId,
          reservation.id,
          `${roomType.name} (${selectedRoomIds.length} room x ${nights} nights)`,
          nights * selectedRoomIds.length,
          nightlyRate,
          discountAmount,
          taxAmount,
          totalAmount,
          req.user?.id || null,
        ]
      );

      if (paidAmount > 0) {
        const payRef = `PAY-${Date.now().toString().slice(-6)}`;
        const pRes = await tx.query<{ id: string }>(
          `INSERT INTO payments (
            hotel_id, payment_reference, idempotency_key, folio_id, reservation_id, guest_id,
            amount, payment_method, provider, status, received_by
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'internal','succeeded',$9) RETURNING id`,
          [
            hotelId,
            payRef,
            `res-dep-${reservation.id}`,
            folioId,
            reservation.id,
            guestId,
            paidAmount,
            body.advancePaymentMethod || 'online_payment',
            req.user?.id || null,
          ]
        );
        await tx.query(
          `INSERT INTO reservation_payments (reservation_id, payment_id, amount, is_deposit) VALUES ($1,$2,$3,true)`,
          [reservation.id, pRes.rows[0].id, paidAmount]
        );
      }

      await createNotification({
        hotelId,
        targetRole: 'receptionist',
        type: 'reservation',
        title: `New Reservation ${resNumber}`,
        message: `${body.guest.fullName} booked ${selectedRoomIds.length}x ${roomType.name} (${body.checkInDate} to ${body.checkOutDate}).`,
        link: '/admin/reservations',
        emailTo: body.guest.email,
        tx,
      });

      await recordAuditLog({
        hotelId,
        userId: req.user?.id || null,
        action: 'CREATE_RESERVATION',
        entityType: 'reservation',
        entityId: String(reservation.id),
        newValues: { reservationNumber: resNumber, totalAmount, rooms: selectedRoomIds.length },
        req,
        tx,
      });

      broadcastRealtimeEvent('reservations', 'INSERT', reservation);
      return { reservation, folioId, roomTypeName: roomType.name };
    });

    res.status(201).json({ success: true, data: result });
  })
);

// List Reservations (staff gets all; guest gets own)
router.get(
  '/reservations',
  requireAuth,
  asyncHandler(async (req, res) => {
    const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
    if (!isGuestOnly && !req.user!.roles.includes('super_admin') && !req.user!.roles.includes('hotel_owner') && !req.user!.permissions.includes('reservations:read')) {
      throw new ForbiddenError('Reservation read access denied');
    }

    const status = req.query.status ? String(req.query.status) : null;
    const search = req.query.search ? String(req.query.search).trim() : null;
    const checkIn = req.query.checkIn ? String(req.query.checkIn) : null;

    const rows = await query(
      `SELECT res.*, g.full_name AS guest_name, g.email AS guest_email, g.phone AS guest_phone, g.vip_status,
              COALESCE(json_agg(json_build_object(
                'id', rr.id, 'room_id', rr.room_id, 'room_number', rm.room_number,
                'room_type_id', rr.room_type_id, 'category_name', rt.name,
                'nightly_rate_snapshot', rr.nightly_rate_snapshot, 'status', rr.status
              )) FILTER (WHERE rr.id IS NOT NULL), '[]') AS rooms
       FROM reservations res
       JOIN guests g ON g.id = res.guest_id
       LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
       LEFT JOIN rooms rm ON rm.id = rr.room_id
       LEFT JOIN room_types rt ON rt.id = rr.room_type_id
       WHERE ($1::boolean = false OR g.profile_id = $2)
         AND ($3::text IS NULL OR res.status = $3)
         AND ($4::date IS NULL OR res.check_in_date = $4::date)
         AND ($5::text IS NULL OR res.reservation_number ILIKE '%' || $5 || '%' OR g.full_name ILIKE '%' || $5 || '%' OR g.email ILIKE '%' || $5 || '%')
       GROUP BY res.id, g.id
       ORDER BY res.created_at DESC
       LIMIT 200`,
      [isGuestOnly, req.user!.id, status, checkIn, search]
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.get(
  '/reservations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const resRow = await query(
      `SELECT res.*, g.full_name AS guest_name, g.email AS guest_email, g.phone AS guest_phone, g.profile_id,
              gf.id AS folio_id, gf.folio_number, gf.balance_due AS folio_balance
       FROM reservations res
       JOIN guests g ON g.id = res.guest_id
       LEFT JOIN guest_folios gf ON gf.reservation_id = res.id
       WHERE res.id::text = $1 OR res.reservation_number = $1
       LIMIT 1`,
      [req.params.id]
    );
    const reservation = resRow.rows[0];
    if (!reservation) throw new NotFoundError('Reservation not found');

    const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
    if (isGuestOnly && reservation.profile_id !== req.user!.id) {
      throw new ForbiddenError('Cannot access another guest reservation');
    }

    const [rooms, folioItems, payments] = await Promise.all([
      query(
        `SELECT rr.*, rm.room_number, rt.name AS category_name
         FROM reservation_rooms rr
         LEFT JOIN rooms rm ON rm.id = rr.room_id
         JOIN room_types rt ON rt.id = rr.room_type_id
         WHERE rr.reservation_id = $1`,
        [reservation.id]
      ),
      reservation.folio_id
        ? query('SELECT * FROM folio_items WHERE folio_id = $1 ORDER BY posted_at ASC', [reservation.folio_id])
        : Promise.resolve({ rows: [] }),
      query('SELECT * FROM payments WHERE reservation_id = $1 ORDER BY paid_at DESC', [reservation.id]),
    ]);

    res.json({
      success: true,
      data: {
        ...reservation,
        rooms: rooms.rows,
        folioItems: folioItems.rows,
        payments: payments.rows,
      },
    });
  })
);

router.patch(
  '/reservations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.enum(['pending', 'confirmed', 'cancelled', 'no_show']).optional(),
        specialRequests: z.string().optional(),
        internalNotes: z.string().optional(),
        cancellationReason: z.string().optional(),
        roomId: z.string().uuid().optional(),
      })
      .parse(req.body);

    const updated = await withTransaction(async (tx) => {
      const currRes = await tx.query<{ id: string; hotel_id: string; status: string; guest_id: string }>(
        `SELECT r.id, r.hotel_id, r.status, r.guest_id FROM reservations r WHERE r.id = $1 FOR UPDATE`,
        [req.params.id]
      );
      const curr = currRes.rows[0];
      if (!curr) throw new NotFoundError('Reservation not found');

      const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
      if (isGuestOnly) {
        if (curr.guest_id !== req.user!.guestId) throw new ForbiddenError('Unauthorized reservation update');
        if (body.status && body.status !== 'cancelled') {
          throw new ForbiddenError('Guests can only cancel eligible pending or confirmed bookings');
        }
        if (['checked_in', 'checked_out'].includes(curr.status)) {
          throw new BadRequestError('Active or completed stays cannot be cancelled online');
        }
      }

      if (body.roomId) {
        await tx.query('UPDATE reservation_rooms SET room_id = $1 WHERE reservation_id = $2', [
          body.roomId,
          curr.id,
        ]);
      }

      const upd = await tx.query(
        `UPDATE reservations SET
           status = COALESCE($1, status),
           special_requests = COALESCE($2, special_requests),
           internal_notes = COALESCE($3, internal_notes),
           cancellation_reason = COALESCE($4, cancellation_reason),
           cancelled_at = CASE WHEN $1 = 'cancelled' THEN NOW() ELSE cancelled_at END
         WHERE id = $5 RETURNING *`,
        [
          body.status || null,
          body.specialRequests ?? null,
          body.internalNotes ?? null,
          body.cancellationReason ?? null,
          curr.id,
        ]
      );

      if (body.status && ['confirmed', 'cancelled', 'no_show'].includes(body.status)) {
        await tx.query('UPDATE reservation_rooms SET status = $1 WHERE reservation_id = $2', [
          body.status,
          curr.id,
        ]);
      }

      await recordAuditLog({
        hotelId: curr.hotel_id,
        userId: req.user!.id,
        action: 'UPDATE_RESERVATION',
        entityType: 'reservation',
        entityId: curr.id,
        oldValues: { status: curr.status },
        newValues: body,
        req,
        tx,
      });

      broadcastRealtimeEvent('reservations', 'UPDATE', upd.rows[0]);
      return upd.rows[0];
    });

    res.json({ success: true, data: updated });
  })
);

// Front Desk Check-In
router.post(
  '/check-in',
  requireAuth,
  requirePermission('front_desk:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        reservationId: z.string().uuid(),
        roomId: z.string().uuid().optional(),
        idTypeVerified: z.string().min(2),
        idNumber: z.string().min(4),
        earlyCheckIn: z.boolean().default(false),
        depositCollected: z.number().min(0).default(0),
        paymentMethod: z
          .enum(['cash', 'debit_card', 'credit_card', 'bank_transfer', 'online_payment'])
          .default('credit_card'),
        signatureDataUrl: z.string().optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const checkInRecord = await withTransaction(async (tx) => {
      const resQuery = await tx.query<{
        id: string;
        hotel_id: string;
        guest_id: string;
        status: string;
        reservation_number: string;
        total_amount: string;
        paid_amount: string;
      }>('SELECT * FROM reservations WHERE id = $1 FOR UPDATE', [body.reservationId]);
      const reservation = resQuery.rows[0];
      if (!reservation) throw new NotFoundError('Reservation not found');
      if (!['pending', 'confirmed'].includes(reservation.status)) {
        throw new ConflictError(`Cannot check in reservation in status: ${reservation.status}`);
      }

      const rrRes = await tx.query<{ id: string; room_id: string | null }>(
        'SELECT id, room_id FROM reservation_rooms WHERE reservation_id = $1 LIMIT 1',
        [reservation.id]
      );
      const targetRoomId = body.roomId || rrRes.rows[0]?.room_id;
      if (!targetRoomId) throw new BadRequestError('Room assignment is required for check-in');

      const roomRes = await tx.query<{ id: string; status: string; housekeeping_status: string; room_number: string }>(
        'SELECT id, status, housekeeping_status, room_number FROM rooms WHERE id = $1 FOR UPDATE',
        [targetRoomId]
      );
      const room = roomRes.rows[0];
      if (!room) throw new NotFoundError('Assigned room not found');
      if (room.status === 'occupied' || room.status === 'maintenance' || room.status === 'out_of_order') {
        throw new ConflictError(`Room ${room.room_number} is currently ${room.status}`);
      }

      if (body.roomId && rrRes.rows[0]) {
        await tx.query('UPDATE reservation_rooms SET room_id = $1, assigned_at = NOW() WHERE id = $2', [
          targetRoomId,
          rrRes.rows[0].id,
        ]);
      }

      // Update verified guest ID securely
      await tx.query(
        `UPDATE guests SET id_type = $1, id_number_encrypted = $2, id_last4 = $3 WHERE id = $4`,
        [
          body.idTypeVerified,
          encryptSensitive(body.idNumber),
          body.idNumber.slice(-4),
          reservation.guest_id,
        ]
      );

      let earlyFee = 0;
      const folioRes = await tx.query<{ id: string }>(
        'SELECT id FROM guest_folios WHERE reservation_id = $1',
        [reservation.id]
      );
      const folioId = folioRes.rows[0]?.id;

      if (body.earlyCheckIn && folioId) {
        const sRes = await tx.query<{ early_check_in_fee: string }>(
          'SELECT early_check_in_fee FROM hotel_settings WHERE hotel_id = $1',
          [reservation.hotel_id]
        );
        earlyFee = Number(sRes.rows[0]?.early_check_in_fee || 75);
        await tx.query(
          `INSERT INTO folio_items (folio_id, hotel_id, category, reference_type, reference_id, description, quantity, unit_price, total_amount, posted_by)
           VALUES ($1,$2,'early_check_in','reservation',$3,'Early Check-In Authorization Fee',1,$4,$4,$5)`,
          [folioId, reservation.hotel_id, reservation.id, earlyFee, req.user!.id]
        );
        await tx.query(
          `UPDATE guest_folios SET total_charges = total_charges + $1, balance_due = balance_due + $1 WHERE id = $2`,
          [earlyFee, folioId]
        );
      }

      if (body.depositCollected > 0 && folioId) {
        const payRef = `PAY-${Date.now().toString().slice(-6)}`;
        const pRes = await tx.query<{ id: string }>(
          `INSERT INTO payments (hotel_id, payment_reference, idempotency_key, folio_id, reservation_id, guest_id, amount, payment_method, status, received_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'succeeded',$9) RETURNING id`,
          [
            reservation.hotel_id,
            payRef,
            `ci-${reservation.id}-${Date.now()}`,
            folioId,
            reservation.id,
            reservation.guest_id,
            body.depositCollected,
            body.paymentMethod,
            req.user!.id,
          ]
        );
        await tx.query(
          `INSERT INTO reservation_payments (reservation_id, payment_id, amount, is_deposit) VALUES ($1,$2,$3,true)`,
          [reservation.id, pRes.rows[0].id, body.depositCollected]
        );
        await tx.query(
          `UPDATE guest_folios SET total_paid = total_paid + $1, balance_due = balance_due - $1 WHERE id = $2`,
          [body.depositCollected, folioId]
        );
      }

      await tx.query(
        `UPDATE reservations SET
           status = 'checked_in',
           total_amount = total_amount + $1,
           paid_amount = paid_amount + $2,
           balance_due = (total_amount + $1) - (paid_amount + $2)
         WHERE id = $3`,
        [earlyFee, body.depositCollected, reservation.id]
      );
      await tx.query(`UPDATE reservation_rooms SET status = 'checked_in' WHERE reservation_id = $1`, [
        reservation.id,
      ]);
      await tx.query(`UPDATE rooms SET status = 'occupied', housekeeping_status = 'clean' WHERE id = $1`, [
        targetRoomId,
      ]);

      const regNo = `REG-${reservation.reservation_number}`;
      const ciRes = await tx.query(
        `INSERT INTO check_ins (
          hotel_id, reservation_id, guest_id, room_id, checked_in_by,
          id_type_verified, id_last4_verified, registration_card_no, signature_data_url,
          early_check_in, early_check_in_fee, deposit_collected, notes
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [
          reservation.hotel_id,
          reservation.id,
          reservation.guest_id,
          targetRoomId,
          req.user!.id,
          body.idTypeVerified,
          body.idNumber.slice(-4),
          regNo,
          body.signatureDataUrl || null,
          body.earlyCheckIn,
          earlyFee,
          body.depositCollected,
          body.notes || null,
        ]
      );

      await recordAuditLog({
        hotelId: reservation.hotel_id,
        userId: req.user!.id,
        action: 'CHECK_IN',
        entityType: 'reservation',
        entityId: reservation.id,
        newValues: { roomId: targetRoomId, registrationCardNo: regNo, earlyFee, depositCollected: body.depositCollected },
        req,
        tx,
      });

      broadcastRealtimeEvent('rooms', 'UPDATE', { id: targetRoomId, status: 'occupied' });
      broadcastRealtimeEvent('reservations', 'UPDATE', { id: reservation.id, status: 'checked_in' });
      return ciRes.rows[0];
    });

    res.status(201).json({ success: true, data: checkInRecord });
  })
);

// Front Desk Check-Out (Settles folio, creates final invoice, marks room dirty, creates housekeeping task)
router.post(
  '/check-out',
  requireAuth,
  requirePermission('front_desk:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        reservationId: z.string().uuid(),
        lateCheckOut: z.boolean().default(false),
        discountAmount: z.number().min(0).default(0),
        paymentAmount: z.number().min(0).default(0),
        paymentMethod: z
          .enum(['cash', 'debit_card', 'credit_card', 'bank_transfer', 'online_payment'])
          .default('credit_card'),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const result = await withTransaction(async (tx) => {
      const resQuery = await tx.query<{
        id: string;
        hotel_id: string;
        guest_id: string;
        status: string;
        reservation_number: string;
      }>('SELECT * FROM reservations WHERE id = $1 FOR UPDATE', [body.reservationId]);
      const reservation = resQuery.rows[0];
      if (!reservation) throw new NotFoundError('Reservation not found');
      if (reservation.status !== 'checked_in') {
        throw new ConflictError(`Cannot check out reservation in status: ${reservation.status}`);
      }

      const folioRes = await tx.query<{
        id: string;
        total_charges: string;
        total_discounts: string;
        total_taxes: string;
        total_paid: string;
        balance_due: string;
      }>('SELECT * FROM guest_folios WHERE reservation_id = $1 FOR UPDATE', [reservation.id]);
      const folio = folioRes.rows[0];
      if (!folio) throw new NotFoundError('Guest folio not found');

      let lateFee = 0;
      if (body.lateCheckOut) {
        const sRes = await tx.query<{ late_check_out_fee: string }>(
          'SELECT late_check_out_fee FROM hotel_settings WHERE hotel_id = $1',
          [reservation.hotel_id]
        );
        lateFee = Number(sRes.rows[0]?.late_check_out_fee || 95);
        await tx.query(
          `INSERT INTO folio_items (folio_id, hotel_id, category, reference_type, reference_id, description, quantity, unit_price, total_amount, posted_by)
           VALUES ($1,$2,'late_check_out','reservation',$3,'Late Check-Out Authorization Fee',1,$4,$4,$5)`,
          [folio.id, reservation.hotel_id, reservation.id, lateFee, req.user!.id]
        );
      }

      if (body.discountAmount > 0) {
        await tx.query(
          `INSERT INTO folio_items (folio_id, hotel_id, category, reference_type, reference_id, description, quantity, unit_price, discount_amount, total_amount, posted_by)
           VALUES ($1,$2,'discount','reservation',$3,'Authorized Front Desk Discount',1,0,$4,$5,$6)`,
          [folio.id, reservation.hotel_id, reservation.id, body.discountAmount, -body.discountAmount, req.user!.id]
        );
      }

      // Recalculate folio totals from trusted folio_items
      const sumRes = await tx.query<{ charges: string; discounts: string; taxes: string; net_total: string }>(
        `SELECT
           COALESCE(SUM(CASE WHEN total_amount > 0 THEN unit_price * quantity ELSE 0 END), 0) AS charges,
           COALESCE(SUM(discount_amount), 0) AS discounts,
           COALESCE(SUM(tax_amount), 0) AS taxes,
           COALESCE(SUM(total_amount), 0) AS net_total
         FROM folio_items WHERE folio_id = $1 AND is_voided = false`,
        [folio.id]
      );
      const netTotal = Math.max(0, Number(sumRes.rows[0].net_total));
      const alreadyPaid = Number(folio.total_paid);
      const newPaidTotal = alreadyPaid + body.paymentAmount;
      const finalBalance = Math.max(0, Math.round((netTotal - newPaidTotal) * 100) / 100);

      // Generate Final Invoice
      const invNumber = `INV-${reservation.reservation_number}-${Date.now().toString().slice(-4)}`;
      const invStatus = finalBalance <= 0.01 ? 'paid' : newPaidTotal > 0 ? 'partially_paid' : 'issued';
      const invRes = await tx.query<{ id: string }>(
        `INSERT INTO invoices (
          hotel_id, invoice_number, folio_id, reservation_id, guest_id, status,
          subtotal, discount_amount, tax_amount, total_amount, paid_amount, balance_due, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [
          reservation.hotel_id,
          invNumber,
          folio.id,
          reservation.id,
          reservation.guest_id,
          invStatus,
          Number(sumRes.rows[0].charges),
          Number(sumRes.rows[0].discounts),
          Number(sumRes.rows[0].taxes),
          netTotal,
          newPaidTotal,
          finalBalance,
          req.user!.id,
        ]
      );
      const invoiceId = invRes.rows[0].id;

      await tx.query(
        `INSERT INTO invoice_items (invoice_id, description, category, quantity, unit_price, discount_amount, tax_amount, total_amount)
         SELECT $1, description, category, quantity, unit_price, discount_amount, tax_amount, total_amount
         FROM folio_items WHERE folio_id = $2 AND is_voided = false`,
        [invoiceId, folio.id]
      );

      if (body.paymentAmount > 0) {
        const payRef = `PAY-${Date.now().toString().slice(-6)}`;
        await tx.query(
          `INSERT INTO payments (hotel_id, payment_reference, idempotency_key, invoice_id, folio_id, reservation_id, guest_id, amount, payment_method, status, received_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'succeeded',$10)`,
          [
            reservation.hotel_id,
            payRef,
            `co-${reservation.id}-${Date.now()}`,
            invoiceId,
            folio.id,
            reservation.id,
            reservation.guest_id,
            body.paymentAmount,
            body.paymentMethod,
            req.user!.id,
          ]
        );
      }

      await tx.query(
        `UPDATE guest_folios SET
           status = $1, total_charges = $2, total_discounts = $3, total_taxes = $4,
           total_paid = $5, balance_due = $6, closed_at = NOW()
         WHERE id = $7`,
        [
          finalBalance <= 0.01 ? 'settled' : 'open',
          Number(sumRes.rows[0].charges),
          Number(sumRes.rows[0].discounts),
          Number(sumRes.rows[0].taxes),
          newPaidTotal,
          finalBalance,
          folio.id,
        ]
      );

      await tx.query(
        `UPDATE reservations SET status = 'checked_out', total_amount = $1, paid_amount = $2, balance_due = $3 WHERE id = $4`,
        [netTotal, newPaidTotal, finalBalance, reservation.id]
      );
      await tx.query(`UPDATE reservation_rooms SET status = 'checked_out' WHERE reservation_id = $1`, [
        reservation.id,
      ]);

      await tx.query(
        `UPDATE guests SET total_spending = total_spending + $1, total_stays = total_stays + 1 WHERE id = $2`,
        [newPaidTotal, reservation.guest_id]
      );

      const rrRooms = await tx.query<{ room_id: string }>(
        'SELECT room_id FROM reservation_rooms WHERE reservation_id = $1 AND room_id IS NOT NULL',
        [reservation.id]
      );

      let primaryRoomId = rrRooms.rows[0]?.room_id;
      for (const rr of rrRooms.rows) {
        await tx.query(`UPDATE rooms SET status = 'cleaning', housekeeping_status = 'dirty' WHERE id = $1`, [
          rr.room_id,
        ]);
        const hkRes = await tx.query<{ id: string }>(
          `INSERT INTO housekeeping_tasks (hotel_id, room_id, reservation_id, task_type, priority, status, notes)
           VALUES ($1,$2,$3,'turnover','high','dirty','Post check-out full room turnover') RETURNING id`,
          [reservation.hotel_id, rr.room_id, reservation.id]
        );
        await tx.query(
          `INSERT INTO housekeeping_checklists (task_id, item_label) VALUES
           ($1, 'Replace all bed linens and pillowcases'),
           ($1, 'Sanitize bathroom, glass, and brass fixtures'),
           ($1, 'Restock minibar and Acqua Botanica toiletries'),
           ($1, 'Inspect electronics, lighting, and HVAC')`,
          [hkRes.rows[0].id]
        );
        broadcastRealtimeEvent('rooms', 'UPDATE', { id: rr.room_id, status: 'cleaning', housekeeping_status: 'dirty' });
        broadcastRealtimeEvent('housekeeping_tasks', 'INSERT', { id: hkRes.rows[0].id, room_id: rr.room_id, status: 'dirty' });
      }

      if (primaryRoomId) {
        await tx.query(
          `INSERT INTO check_outs (hotel_id, reservation_id, guest_id, room_id, checked_out_by, late_check_out, late_check_out_fee, final_invoice_id, settled_amount, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            reservation.hotel_id,
            reservation.id,
            reservation.guest_id,
            primaryRoomId,
            req.user!.id,
            body.lateCheckOut,
            lateFee,
            invoiceId,
            body.paymentAmount,
            body.notes || null,
          ]
        );
      }

      await recordAuditLog({
        hotelId: reservation.hotel_id,
        userId: req.user!.id,
        action: 'CHECK_OUT',
        entityType: 'reservation',
        entityId: reservation.id,
        newValues: { invoiceId, invoiceNumber: invNumber, netTotal, finalBalance },
        req,
        tx,
      });

      broadcastRealtimeEvent('reservations', 'UPDATE', { id: reservation.id, status: 'checked_out' });
      return { invoiceId, invoiceNumber: invNumber, netTotal, paidAmount: newPaidTotal, balanceDue: finalBalance };
    });

    res.json({ success: true, data: result });
  })
);

// Guest Management CRUD
router.get(
  '/guests',
  requireAuth,
  requirePermission('guests:read'),
  asyncHandler(async (req, res) => {
    const search = req.query.search ? String(req.query.search).trim() : null;
    const vip = req.query.vip ? String(req.query.vip) : null;
    const canSeeSensitive =
      req.user!.roles.includes('super_admin') ||
      req.user!.roles.includes('hotel_owner') ||
      req.user!.permissions.includes('guests:read_sensitive');

    const rows = await query<{
      id: string;
      full_name: string;
      email: string;
      phone: string;
      country: string;
      id_type: string | null;
      id_last4: string | null;
      vip_status: string;
      total_spending: string;
      total_stays: number;
      special_requirements: string | null;
      internal_notes: string | null;
      created_at: string;
    }>(
      `SELECT id, full_name, email, phone, address, country, id_type, id_last4,
              vip_status, total_spending, total_stays, special_requirements, internal_notes, created_at
       FROM guests
       WHERE deleted_at IS NULL
         AND ($1::text IS NULL OR vip_status = $1)
         AND ($2::text IS NULL OR full_name ILIKE '%' || $2 || '%' OR email ILIKE '%' || $2 || '%' OR phone ILIKE '%' || $2 || '%')
       ORDER BY total_spending DESC, created_at DESC
       LIMIT 200`,
      [vip, search]
    );

    const data = rows.rows.map((g) => ({
      ...g,
      id_masked: canSeeSensitive && g.id_last4 ? maskIdNumber(`******${g.id_last4}`) : 'RESTRICTED',
    }));
    res.json({ success: true, data });
  })
);

router.get(
  '/guests/:id',
  requireAuth,
  requirePermission('guests:read'),
  asyncHandler(async (req, res) => {
    const gRes = await query('SELECT * FROM guests WHERE id = $1 AND deleted_at IS NULL', [req.params.id]);
    if (!gRes.rows[0]) throw new NotFoundError('Guest not found');
    const stays = await query(
      `SELECT id, reservation_number, status, check_in_date, check_out_date, total_amount, paid_amount
       FROM reservations WHERE guest_id = $1 ORDER BY check_in_date DESC`,
      [req.params.id]
    );
    const { id_number_encrypted: _omit, ...safeGuest } = gRes.rows[0] as Record<string, unknown>;
    res.json({ success: true, data: { ...safeGuest, reservations: stays.rows } });
  })
);

router.post(
  '/guests',
  requireAuth,
  requirePermission('guests:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        fullName: z.string().min(2),
        email: z.string().email(),
        phone: z.string().min(4),
        address: z.string().optional(),
        country: z.string().optional(),
        idType: z.enum(['passport', 'national_id', 'drivers_license', 'other']).optional(),
        idNumber: z.string().optional(),
        vipStatus: z.enum(['standard', 'silver', 'gold', 'platinum', 'vip']).default('standard'),
        specialRequirements: z.string().optional(),
        internalNotes: z.string().optional(),
      })
      .parse(req.body);

    const row = await query(
      `INSERT INTO guests (
        hotel_id, full_name, email, phone, address, country, id_type,
        id_number_encrypted, id_last4, vip_status, special_requirements, internal_notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id, full_name, email, phone, country, vip_status, id_last4`,
      [
        req.user!.hotelId,
        body.fullName,
        body.email.toLowerCase(),
        body.phone,
        body.address || null,
        body.country || 'Switzerland',
        body.idType || null,
        body.idNumber ? encryptSensitive(body.idNumber) : null,
        body.idNumber ? body.idNumber.slice(-4) : null,
        body.vipStatus,
        body.specialRequirements || null,
        body.internalNotes || null,
      ]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.put(
  '/guests/:id',
  requireAuth,
  requirePermission('guests:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        fullName: z.string().min(2).optional(),
        phone: z.string().optional(),
        address: z.string().optional(),
        country: z.string().optional(),
        vipStatus: z.enum(['standard', 'silver', 'gold', 'platinum', 'vip']).optional(),
        specialRequirements: z.string().optional(),
        internalNotes: z.string().optional(),
      })
      .parse(req.body);

    const upd = await query(
      `UPDATE guests SET
         full_name = COALESCE($1, full_name),
         phone = COALESCE($2, phone),
         address = COALESCE($3, address),
         country = COALESCE($4, country),
         vip_status = COALESCE($5, vip_status),
         special_requirements = COALESCE($6, special_requirements),
         internal_notes = COALESCE($7, internal_notes)
       WHERE id = $8 RETURNING id, full_name, email, phone, country, vip_status, special_requirements, internal_notes`,
      [
        body.fullName ?? null,
        body.phone ?? null,
        body.address ?? null,
        body.country ?? null,
        body.vipStatus ?? null,
        body.specialRequirements ?? null,
        body.internalNotes ?? null,
        req.params.id,
      ]
    );
    if (!upd.rows[0]) throw new NotFoundError('Guest not found');
    res.json({ success: true, data: upd.rows[0] });
  })
);

export default router;
