import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();

router.get(
  '/hotels/public',
  asyncHandler(async (_req, res) => {
    const [hotelRes, offersRes, reviewsRes, newsRes, spaRes, restRes, settingsRes] = await Promise.all([
      query('SELECT * FROM hotels WHERE is_active = true LIMIT 1'),
      query('SELECT * FROM offers WHERE is_active = true ORDER BY valid_from DESC'),
      query('SELECT * FROM reviews WHERE is_published = true ORDER BY is_featured DESC, created_at DESC LIMIT 12'),
      query('SELECT * FROM news_articles WHERE is_published = true ORDER BY published_at DESC'),
      query('SELECT * FROM spa_services WHERE is_active = true ORDER BY price ASC'),
      query('SELECT * FROM restaurants WHERE is_active = true ORDER BY name ASC'),
      query('SELECT tax_rate, service_charge_rate, early_check_in_fee, late_check_out_fee, cancellation_window_hours, deposit_percentage, map_embed_config FROM hotel_settings LIMIT 1'),
    ]);

    res.json({
      success: true,
      data: {
        hotel: hotelRes.rows[0] || null,
        settings: settingsRes.rows[0] || null,
        offers: offersRes.rows,
        reviews: reviewsRes.rows,
        news: newsRes.rows,
        spaServices: spaRes.rows,
        restaurants: restRes.rows,
      },
    });
  })
);

router.post(
  '/public/newsletter',
  asyncHandler(async (req, res) => {
    const body = z.object({ email: z.string().email(), fullName: z.string().optional() }).parse(req.body);
    const hRes = await query<{ id: string }>('SELECT id FROM hotels LIMIT 1');
    const hotelId = hRes.rows[0].id;
    await query(
      `INSERT INTO newsletter_subscribers (hotel_id, email, full_name, is_subscribed)
       VALUES ($1, $2, $3, true)
       ON CONFLICT (hotel_id, email) DO UPDATE SET is_subscribed = true, full_name = COALESCE($3, newsletter_subscribers.full_name)`,
      [hotelId, body.email.toLowerCase(), body.fullName || null]
    );
    res.status(201).json({ success: true, message: 'Subscribed to Grand Horizon private dispatches' });
  })
);

router.post(
  '/public/contact',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().min(2),
        email: z.string().email(),
        phone: z.string().optional(),
        subject: z.string().min(3),
        message: z.string().min(10),
      })
      .parse(req.body);
    const hRes = await query<{ id: string }>('SELECT id FROM hotels LIMIT 1');
    const row = await query(
      `INSERT INTO contact_inquiries (hotel_id, name, email, phone, subject, message)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [hRes.rows[0].id, body.name, body.email, body.phone || null, body.subject, body.message]
    );
    res.status(201).json({ success: true, data: row.rows[0], message: 'Concierge inquiry received' });
  })
);

router.get(
  '/settings',
  requireAuth,
  requirePermission('settings:manage', 'dashboard:view'),
  asyncHandler(async (_req, res) => {
    const [hotel, settings, taxRates] = await Promise.all([
      query('SELECT * FROM hotels LIMIT 1'),
      query('SELECT * FROM hotel_settings LIMIT 1'),
      query('SELECT * FROM tax_rates ORDER BY name'),
    ]);
    res.json({ success: true, data: { hotel: hotel.rows[0], settings: settings.rows[0], taxRates: taxRates.rows } });
  })
);

router.put(
  '/settings',
  requireAuth,
  requirePermission('settings:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        hotelName: z.string().min(2).optional(),
        tagline: z.string().optional(),
        email: z.string().email().optional(),
        phone: z.string().optional(),
        address: z.string().optional(),
        checkInTime: z.string().optional(),
        checkOutTime: z.string().optional(),
        taxRate: z.number().min(0).max(100).optional(),
        serviceChargeRate: z.number().min(0).max(100).optional(),
        earlyCheckInFee: z.number().min(0).optional(),
        lateCheckOutFee: z.number().min(0).optional(),
        cancellationWindowHours: z.number().int().min(0).optional(),
        depositPercentage: z.number().min(0).max(100).optional(),
        allowOnlineBooking: z.boolean().optional(),
        allowRoomService: z.boolean().optional(),
        emailNotificationsEnabled: z.boolean().optional(),
        smsNotificationsEnabled: z.boolean().optional(),
        whatsappNotificationsEnabled: z.boolean().optional(),
      })
      .parse(req.body);

    const hotelId = req.user!.hotelId;
    await query(
      `UPDATE hotels SET
         name = COALESCE($1, name),
         tagline = COALESCE($2, tagline),
         email = COALESCE($3, email),
         phone = COALESCE($4, phone),
         address = COALESCE($5, address),
         check_in_time = COALESCE($6::time, check_in_time),
         check_out_time = COALESCE($7::time, check_out_time)
       WHERE id = $8`,
      [
        body.hotelName || null,
        body.tagline || null,
        body.email || null,
        body.phone || null,
        body.address || null,
        body.checkInTime || null,
        body.checkOutTime || null,
        hotelId,
      ]
    );

    const updatedSettings = await query(
      `UPDATE hotel_settings SET
         tax_rate = COALESCE($1, tax_rate),
         service_charge_rate = COALESCE($2, service_charge_rate),
         early_check_in_fee = COALESCE($3, early_check_in_fee),
         late_check_out_fee = COALESCE($4, late_check_out_fee),
         cancellation_window_hours = COALESCE($5, cancellation_window_hours),
         deposit_percentage = COALESCE($6, deposit_percentage),
         allow_online_booking = COALESCE($7, allow_online_booking),
         allow_room_service = COALESCE($8, allow_room_service),
         email_notifications_enabled = COALESCE($9, email_notifications_enabled),
         sms_notifications_enabled = COALESCE($10, sms_notifications_enabled),
         whatsapp_notifications_enabled = COALESCE($11, whatsapp_notifications_enabled)
       WHERE hotel_id = $12 RETURNING *`,
      [
        body.taxRate ?? null,
        body.serviceChargeRate ?? null,
        body.earlyCheckInFee ?? null,
        body.lateCheckOutFee ?? null,
        body.cancellationWindowHours ?? null,
        body.depositPercentage ?? null,
        body.allowOnlineBooking ?? null,
        body.allowRoomService ?? null,
        body.emailNotificationsEnabled ?? null,
        body.smsNotificationsEnabled ?? null,
        body.whatsappNotificationsEnabled ?? null,
        hotelId,
      ]
    );

    await recordAuditLog({
      hotelId,
      userId: req.user!.id,
      action: 'UPDATE_HOTEL_SETTINGS',
      entityType: 'hotel_settings',
      entityId: hotelId,
      newValues: body,
      req,
    });

    res.json({ success: true, data: updatedSettings.rows[0] });
  })
);

export default router;
