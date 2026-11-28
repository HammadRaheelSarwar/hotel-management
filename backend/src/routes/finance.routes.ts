import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { generateInvoicePdfBuffer, generateReportPdfBuffer } from '../utils/pdf.js';
import { generateCsvString, generateExcelBuffer } from '../utils/excel.js';
import { createNotification } from '../utils/notifications.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();

// INVOICES & FOLIOS
router.get(
  '/invoices',
  requireAuth,
  asyncHandler(async (req, res) => {
    const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
    if (!isGuestOnly && !req.user!.roles.includes('super_admin') && !req.user!.roles.includes('hotel_owner') && !req.user!.permissions.includes('billing:read')) {
      throw new ForbiddenError('Invoice read access denied');
    }

    const rows = await query(
      `SELECT inv.*, g.full_name AS guest_name, g.email AS guest_email, r.reservation_number
       FROM invoices inv
       LEFT JOIN guests g ON g.id = inv.guest_id
       LEFT JOIN reservations r ON r.id = inv.reservation_id
       WHERE ($1::boolean = false OR inv.guest_id = $2)
       ORDER BY inv.created_at DESC
       LIMIT 200`,
      [isGuestOnly, req.user!.guestId || '00000000-0000-0000-0000-000000000000']
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/invoices',
  requireAuth,
  requirePermission('billing:write', 'front_desk:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        guestId: z.string().uuid(),
        reservationId: z.string().uuid().optional(),
        taxPercent: z.number().min(0).max(50).default(12),
        notes: z.string().optional(),
        items: z
          .array(
            z.object({
              description: z.string().min(2),
              category: z.string().default('service'),
              quantity: z.number().positive(),
              unitPrice: z.number().nonnegative(),
            })
          )
          .min(1),
      })
      .parse(req.body);

    const created = await withTransaction(async (tx) => {
      const subtotal = Math.round(
        body.items.reduce((acc, i) => acc + i.quantity * i.unitPrice, 0) * 100
      ) / 100;
      const taxAmount = Math.round(subtotal * (body.taxPercent / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;
      const invNumber = `INV-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;

      const invRes = await tx.query<{ id: string; invoice_number: string; total_amount: string }>(
        `INSERT INTO invoices (
          hotel_id, invoice_number, reservation_id, guest_id, status,
          subtotal, discount_amount, tax_amount, total_amount, paid_amount, balance_due, notes, created_by
        ) VALUES ($1,$2,$3,$4,'issued',$5,0,$6,$7,0,$7,$8,$9) RETURNING *`,
        [
          req.user!.hotelId,
          invNumber,
          body.reservationId || null,
          body.guestId,
          subtotal,
          taxAmount,
          totalAmount,
          body.notes || null,
          req.user!.id,
        ]
      );
      const invoice = invRes.rows[0];

      for (const item of body.items) {
        const lineSub = Math.round(item.quantity * item.unitPrice * 100) / 100;
        const lineTax = Math.round(lineSub * (body.taxPercent / 100) * 100) / 100;
        const lineTot = Math.round((lineSub + lineTax) * 100) / 100;
        await tx.query(
          `INSERT INTO invoice_items (invoice_id, description, category, quantity, unit_price, discount_amount, tax_amount, total_amount)
           VALUES ($1,$2,$3,$4,$5,0,$6,$7)`,
          [invoice.id, item.description, item.category, item.quantity, item.unitPrice, lineTax, lineTot]
        );
      }

      return invoice;
    });

    await recordAuditLog({
      hotelId: req.user!.hotelId,
      userId: req.user!.id,
      action: 'CREATE_INVOICE',
      entityType: 'invoice',
      entityId: String(created.id),
      newValues: { invoiceNumber: created.invoice_number, totalAmount: created.total_amount },
      req,
    });

    res.status(201).json({ success: true, data: created });
  })
);

router.get(
  '/invoices/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const invRes = await query(
      `SELECT inv.*, g.full_name AS guest_name, g.email AS guest_email, g.profile_id, r.reservation_number
       FROM invoices inv
       LEFT JOIN guests g ON g.id = inv.guest_id
       LEFT JOIN reservations r ON r.id = inv.reservation_id
       WHERE inv.id = $1 LIMIT 1`,
      [req.params.id]
    );
    const inv = invRes.rows[0];
    if (!inv) throw new NotFoundError('Invoice not found');

    const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
    if (isGuestOnly && inv.profile_id !== req.user!.id) {
      throw new ForbiddenError('Cannot access another guest invoice');
    }

    const items = await query('SELECT * FROM invoice_items WHERE invoice_id = $1', [inv.id]);
    const payments = await query('SELECT * FROM payments WHERE invoice_id = $1 ORDER BY paid_at DESC', [inv.id]);
    res.json({ success: true, data: { ...inv, items: items.rows, payments: payments.rows } });
  })
);

router.get(
  '/invoices/:id/pdf',
  requireAuth,
  asyncHandler(async (req, res) => {
    const invRes = await query<{
      id: string;
      invoice_number: string;
      issue_date: string;
      due_date: string;
      status: string;
      subtotal: string;
      discount_amount: string;
      tax_amount: string;
      total_amount: string;
      paid_amount: string;
      balance_due: string;
      guest_name: string;
      guest_email: string;
      profile_id: string | null;
      reservation_number: string | null;
      hotel_id: string;
    }>(
      `SELECT inv.*, g.full_name AS guest_name, g.email AS guest_email, g.profile_id, r.reservation_number
       FROM invoices inv
       LEFT JOIN guests g ON g.id = inv.guest_id
       LEFT JOIN reservations r ON r.id = inv.reservation_id
       WHERE inv.id = $1 LIMIT 1`,
      [req.params.id]
    );
    const inv = invRes.rows[0];
    if (!inv) throw new NotFoundError('Invoice not found');

    const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
    if (isGuestOnly && inv.profile_id !== req.user!.id) {
      throw new ForbiddenError('Cannot download another guest invoice');
    }

    const [hotelRes, itemsRes] = await Promise.all([
      query<{ name: string; address: string; city: string; country: string; phone: string; email: string }>(
        'SELECT name, address, city, country, phone, email FROM hotels WHERE id = $1',
        [inv.hotel_id]
      ),
      query<{ description: string; quantity: string; unit_price: string; tax_amount: string; total_amount: string }>(
        'SELECT description, quantity, unit_price, tax_amount, total_amount FROM invoice_items WHERE invoice_id = $1',
        [inv.id]
      ),
    ]);

    const hotel = hotelRes.rows[0];
    const pdfBuffer = await generateInvoicePdfBuffer({
      hotelName: hotel?.name || 'Grand Horizon Luxury Hotel',
      hotelAddress: `${hotel?.address || ''}, ${hotel?.city || ''}, ${hotel?.country || ''}`,
      hotelPhone: hotel?.phone || '',
      hotelEmail: hotel?.email || '',
      invoiceNumber: inv.invoice_number,
      issueDate: String(inv.issue_date).slice(0, 10),
      dueDate: String(inv.due_date).slice(0, 10),
      status: inv.status,
      guestName: inv.guest_name || 'Valued Guest',
      guestEmail: inv.guest_email || '',
      reservationNumber: inv.reservation_number || undefined,
      items: itemsRes.rows.map((i) => ({
        description: i.description,
        quantity: Number(i.quantity),
        unitPrice: Number(i.unit_price),
        taxAmount: Number(i.tax_amount),
        totalAmount: Number(i.total_amount),
      })),
      subtotal: Number(inv.subtotal),
      discountAmount: Number(inv.discount_amount),
      taxAmount: Number(inv.tax_amount),
      totalAmount: Number(inv.total_amount),
      paidAmount: Number(inv.paid_amount),
      balanceDue: Number(inv.balance_due),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${inv.invoice_number}.pdf"`);
    res.send(pdfBuffer);
  })
);

router.post(
  '/folios/:folioId/items',
  requireAuth,
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        category: z.enum(['room_charge', 'restaurant', 'room_service', 'spa', 'laundry', 'transfer', 'early_check_in', 'late_check_out', 'discount', 'other']),
        description: z.string().min(2),
        quantity: z.number().positive().default(1),
        unitPrice: z.number(),
        taxPercentage: z.number().min(0).max(100).default(12),
      })
      .parse(req.body);

    const item = await withTransaction(async (tx) => {
      const fRes = await tx.query<{ id: string; hotel_id: string; reservation_id: string }>(
        'SELECT id, hotel_id, reservation_id FROM guest_folios WHERE id = $1 FOR UPDATE',
        [req.params.folioId]
      );
      const folio = fRes.rows[0];
      if (!folio) throw new NotFoundError('Guest folio not found');

      const isDiscount = body.category === 'discount';
      const sub = body.quantity * body.unitPrice;
      const tax = isDiscount ? 0 : Math.round(sub * (body.taxPercentage / 100) * 100) / 100;
      const total = isDiscount ? -Math.abs(sub) : Math.round((sub + tax) * 100) / 100;

      const fiRes = await tx.query(
        `INSERT INTO folio_items (folio_id, hotel_id, category, description, quantity, unit_price, discount_amount, tax_amount, total_amount, posted_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [
          folio.id,
          folio.hotel_id,
          body.category,
          body.description,
          body.quantity,
          isDiscount ? 0 : body.unitPrice,
          isDiscount ? Math.abs(sub) : 0,
          tax,
          total,
          req.user!.id,
        ]
      );

      await tx.query(
        `UPDATE guest_folios SET
           total_charges = total_charges + $1,
           total_discounts = total_discounts + $2,
           total_taxes = total_taxes + $3,
           balance_due = balance_due + $4
         WHERE id = $5`,
        [isDiscount ? 0 : sub, isDiscount ? Math.abs(sub) : 0, tax, total, folio.id]
      );
      await tx.query(
        `UPDATE reservations SET total_amount = total_amount + $1, balance_due = balance_due + $1 WHERE id = $2`,
        [total, folio.reservation_id]
      );

      return fiRes.rows[0];
    });

    res.status(201).json({ success: true, data: item });
  })
);

// PAYMENTS & REFUNDS (with idempotency + atomic balance updates)
router.get(
  '/payments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
    if (!isGuestOnly && !req.user!.roles.includes('super_admin') && !req.user!.roles.includes('hotel_owner') && !req.user!.permissions.includes('billing:read')) {
      throw new ForbiddenError('Payment read access denied');
    }

    const rows = await query(
      `SELECT p.*, g.full_name AS guest_name, inv.invoice_number, res.reservation_number
       FROM payments p
       LEFT JOIN guests g ON g.id = p.guest_id
       LEFT JOIN invoices inv ON inv.id = p.invoice_id
       LEFT JOIN reservations res ON res.id = p.reservation_id
       WHERE ($1::boolean = false OR p.guest_id = $2)
       ORDER BY p.paid_at DESC
       LIMIT 200`,
      [isGuestOnly, req.user!.guestId || '00000000-0000-0000-0000-000000000000']
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/payments',
  requireAuth,
  requirePermission('billing:write', 'front_desk:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        invoiceId: z.string().uuid().optional(),
        reservationId: z.string().uuid().optional(),
        folioId: z.string().uuid().optional(),
        guestId: z.string().uuid().optional(),
        amount: z.number().positive(),
        paymentMethod: z.enum(['cash', 'debit_card', 'credit_card', 'bank_transfer', 'online_payment']),
        idempotencyKey: z.string().min(4).optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const result = await withTransaction(async (tx) => {
      if (body.idempotencyKey) {
        const dup = await tx.query('SELECT * FROM payments WHERE idempotency_key = $1', [
          body.idempotencyKey,
        ]);
        if (dup.rows[0]) return { duplicate: true, payment: dup.rows[0] };
      }

      let invoiceId = body.invoiceId || null;
      let reservationId = body.reservationId || null;
      let folioId = body.folioId || null;
      let guestId = body.guestId || null;

      if (invoiceId) {
        const invRes = await tx.query<{
          id: string;
          reservation_id: string | null;
          folio_id: string | null;
          guest_id: string | null;
          total_amount: string;
          paid_amount: string;
        }>('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [invoiceId]);
        const inv = invRes.rows[0];
        if (!inv) throw new NotFoundError('Invoice not found');

        reservationId = reservationId || inv.reservation_id;
        folioId = folioId || inv.folio_id;
        guestId = guestId || inv.guest_id;

        const newPaid = Math.round((Number(inv.paid_amount) + body.amount) * 100) / 100;
        const newBal = Math.max(0, Math.round((Number(inv.total_amount) - newPaid) * 100) / 100);
        const newStatus = newBal <= 0.01 ? 'paid' : 'partially_paid';

        await tx.query(
          `UPDATE invoices SET paid_amount = $1, balance_due = $2, status = $3 WHERE id = $4`,
          [newPaid, newBal, newStatus, inv.id]
        );
      }

      if (folioId) {
        await tx.query(
          `UPDATE guest_folios SET
             total_paid = total_paid + $1,
             balance_due = GREATEST(0, balance_due - $1),
             status = CASE WHEN balance_due - $1 <= 0.01 THEN 'settled' ELSE status END
           WHERE id = $2`,
          [body.amount, folioId]
        );
      }

      if (reservationId) {
        await tx.query(
          `UPDATE reservations SET
             paid_amount = paid_amount + $1,
             balance_due = GREATEST(0, balance_due - $1)
           WHERE id = $2`,
          [body.amount, reservationId]
        );
      }

      const payRef = `PAY-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
      const pRes = await tx.query<{ id: string }>(
        `INSERT INTO payments (
          hotel_id, payment_reference, idempotency_key, invoice_id, folio_id,
          reservation_id, guest_id, amount, payment_method, provider, status, received_by, notes
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'internal','succeeded',$10,$11) RETURNING *`,
        [
          req.user!.hotelId,
          payRef,
          body.idempotencyKey || `pay-${Date.now()}-${Math.random()}`,
          invoiceId,
          folioId,
          reservationId,
          guestId,
          body.amount,
          body.paymentMethod,
          req.user!.id,
          body.notes || null,
        ]
      );

      if (invoiceId) {
        await tx.query(
          `INSERT INTO payment_allocations (payment_id, invoice_id, allocated_amount) VALUES ($1,$2,$3)`,
          [pRes.rows[0].id, invoiceId, body.amount]
        );
      }

      await createNotification({
        hotelId: req.user!.hotelId,
        targetRole: 'accountant',
        type: 'payment',
        title: `Payment Received (${payRef})`,
        message: `$${body.amount.toFixed(2)} collected via ${body.paymentMethod.replace('_', ' ')}.`,
        link: '/admin/payments',
        tx,
      });

      await recordAuditLog({
        hotelId: req.user!.hotelId,
        userId: req.user!.id,
        action: 'RECORD_PAYMENT',
        entityType: 'payment',
        entityId: pRes.rows[0].id,
        newValues: { amount: body.amount, paymentMethod: body.paymentMethod, invoiceId },
        req,
        tx,
      });

      return { duplicate: false, payment: pRes.rows[0] };
    });

    res.status(result.duplicate ? 200 : 201).json({ success: true, data: result });
  })
);

router.post(
  '/payments/:id/refund',
  requireAuth,
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const body = z.object({ amount: z.number().positive(), reason: z.string().min(3) }).parse(req.body);
    const refund = await withTransaction(async (tx) => {
      const pRes = await tx.query<{ id: string; hotel_id: string; invoice_id: string | null; amount: string }>(
        'SELECT * FROM payments WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );
      const payment = pRes.rows[0];
      if (!payment) throw new NotFoundError('Payment not found');
      if (body.amount > Number(payment.amount)) {
        throw new BadRequestError('Refund amount exceeds original payment');
      }

      const refNo = `REF-${Date.now().toString().slice(-6)}`;
      const rRes = await tx.query(
        `INSERT INTO refunds (hotel_id, payment_id, invoice_id, refund_reference, amount, reason, approved_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [payment.hotel_id, payment.id, payment.invoice_id, refNo, body.amount, body.reason, req.user!.id]
      );
      await tx.query(
        `UPDATE payments SET status = CASE WHEN $1 >= amount THEN 'refunded' ELSE 'partially_refunded' END WHERE id = $2`,
        [body.amount, payment.id]
      );
      return rRes.rows[0];
    });
    res.status(201).json({ success: true, data: refund });
  })
);

// EXPENSES
router.get(
  '/expenses',
  requireAuth,
  requirePermission('expenses:manage', 'reports:financial'),
  asyncHandler(async (_req, res) => {
    const [categories, expenses] = await Promise.all([
      query('SELECT * FROM expense_categories ORDER BY name ASC'),
      query(
        `SELECT ex.*, ec.name AS category_name, s.name AS supplier_name, p.full_name AS submitted_by_name
         FROM expenses ex
         JOIN expense_categories ec ON ec.id = ex.category_id
         LEFT JOIN suppliers s ON s.id = ex.supplier_id
         LEFT JOIN profiles p ON p.id = ex.submitted_by
         ORDER BY ex.expense_date DESC, ex.created_at DESC`
      ),
    ]);
    res.json({ success: true, data: { categories: categories.rows, expenses: expenses.rows } });
  })
);

router.post(
  '/expenses',
  requireAuth,
  requirePermission('expenses:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        categoryId: z.string().uuid(),
        supplierId: z.string().uuid().optional(),
        title: z.string().min(2),
        description: z.string().optional(),
        amount: z.number().positive(),
        expenseDate: z.string().optional(),
        receiptUrl: z.string().optional(),
      })
      .parse(req.body);

    const expNo = `EXP-${Date.now().toString().slice(-6)}`;
    const row = await query(
      `INSERT INTO expenses (hotel_id, expense_number, category_id, supplier_id, title, description, amount, expense_date, receipt_url, submitted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8::date, CURRENT_DATE),$9,$10) RETURNING *`,
      [
        req.user!.hotelId,
        expNo,
        body.categoryId,
        body.supplierId || null,
        body.title,
        body.description || null,
        body.amount,
        body.expenseDate || null,
        body.receiptUrl || null,
        req.user!.id,
      ]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.patch(
  '/expenses/:id/status',
  requireAuth,
  requirePermission('expenses:manage'),
  asyncHandler(async (req, res) => {
    const { status } = z.object({ status: z.enum(['approved', 'paid', 'rejected']) }).parse(req.body);
    const upd = await query(
      `UPDATE expenses SET status = $1, approved_by = $2, approved_at = NOW() WHERE id = $3 RETURNING *`,
      [status, req.user!.id, req.params.id]
    );
    if (!upd.rows[0]) throw new NotFoundError('Expense not found');
    res.json({ success: true, data: upd.rows[0] });
  })
);

// REPORTS & DASHBOARD ANALYTICS
router.get(
  '/reports/dashboard',
  requireAuth,
  requirePermission('dashboard:view'),
  asyncHandler(async (_req, res) => {
    const [
      roomStats,
      todayFlow,
      totals,
      revStats,
      restStats,
      revenueTrend,
      deptRevenue,
      payMethods,
      recentBookings,
      upcomingArrivals,
      upcomingDepartures,
      recentTransactions,
      pendingRoomService,
      pendingHousekeeping,
      lowStock,
      maintenanceAlerts,
    ] = await Promise.all([
      query<{
        total_rooms: number;
        available_rooms: number;
        occupied_rooms: number;
        reserved_rooms: number;
        maintenance_rooms: number;
      }>(`
        SELECT
          COUNT(*)::int AS total_rooms,
          COUNT(*) FILTER (WHERE status = 'available')::int AS available_rooms,
          COUNT(*) FILTER (WHERE status = 'occupied')::int AS occupied_rooms,
          COUNT(*) FILTER (WHERE status = 'reserved')::int AS reserved_rooms,
          COUNT(*) FILTER (WHERE status IN ('maintenance', 'out_of_order'))::int AS maintenance_rooms
        FROM rooms WHERE deleted_at IS NULL AND is_active = true
      `),
      query<{ todays_check_ins: number; todays_check_outs: number }>(`
        SELECT
          COUNT(*) FILTER (WHERE check_in_date = CURRENT_DATE AND status IN ('confirmed', 'checked_in'))::int AS todays_check_ins,
          COUNT(*) FILTER (WHERE check_out_date = CURRENT_DATE AND status IN ('checked_in', 'checked_out'))::int AS todays_check_outs
        FROM reservations
      `),
      query<{ total_guests: number; total_reservations: number }>(`
        SELECT
          (SELECT COUNT(*)::int FROM guests WHERE deleted_at IS NULL) AS total_guests,
          (SELECT COUNT(*)::int FROM reservations WHERE status <> 'cancelled') AS total_reservations
      `),
      query<{
        todays_revenue: string;
        monthly_revenue: string;
        outstanding_payments: string;
      }>(`
        SELECT
          COALESCE((SELECT SUM(amount) FROM payments WHERE status = 'succeeded' AND paid_at::date = CURRENT_DATE), 0) AS todays_revenue,
          COALESCE((SELECT SUM(amount) FROM payments WHERE status = 'succeeded' AND date_trunc('month', paid_at) = date_trunc('month', CURRENT_DATE)), 0) AS monthly_revenue,
          COALESCE((SELECT SUM(balance_due) FROM reservations WHERE status IN ('confirmed', 'checked_in', 'checked_out') AND balance_due > 0), 0) AS outstanding_payments
      `),
      query<{ restaurant_orders: number; restaurant_revenue: string }>(`
        SELECT
          COUNT(*)::int AS restaurant_orders,
          COALESCE(SUM(total_amount) FILTER (WHERE payment_status IN ('paid', 'charged_to_folio')), 0) AS restaurant_revenue
        FROM orders WHERE status <> 'cancelled'
      `),
      query(`
        SELECT TO_CHAR(paid_at::date, 'YYYY-MM-DD') AS date,
               SUM(amount)::numeric(12,2) AS collected_revenue,
               COUNT(*)::int AS transactions
        FROM payments
        WHERE status = 'succeeded' AND paid_at >= CURRENT_DATE - INTERVAL '30 days'
        GROUP BY paid_at::date
        ORDER BY paid_at::date ASC
      `),
      query(`
        SELECT
          CASE
            WHEN reservation_id IS NOT NULL THEN 'Rooms & Suites'
            WHEN order_id IS NOT NULL THEN 'Restaurant & Dining'
            ELSE 'Spa & Events'
          END AS department,
          SUM(amount)::numeric(12,2) AS revenue
        FROM payments WHERE status = 'succeeded'
        GROUP BY 1
      `),
      query(`
        SELECT payment_method AS method, SUM(amount)::numeric(12,2) AS amount, COUNT(*)::int AS count
        FROM payments WHERE status = 'succeeded'
        GROUP BY payment_method
      `),
      query(`
        SELECT res.id, res.reservation_number, res.status, res.check_in_date, res.check_out_date, res.total_amount, g.full_name AS guest_name
        FROM reservations res JOIN guests g ON g.id = res.guest_id
        ORDER BY res.created_at DESC LIMIT 6
      `),
      query(`
        SELECT res.id, res.reservation_number, res.check_in_date, res.adults, g.full_name AS guest_name, rm.room_number
        FROM reservations res
        JOIN guests g ON g.id = res.guest_id
        LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
        LEFT JOIN rooms rm ON rm.id = rr.room_id
        WHERE res.status IN ('confirmed', 'pending') AND res.check_in_date >= CURRENT_DATE
        ORDER BY res.check_in_date ASC LIMIT 6
      `),
      query(`
        SELECT res.id, res.reservation_number, res.check_out_date, res.balance_due, g.full_name AS guest_name, rm.room_number
        FROM reservations res
        JOIN guests g ON g.id = res.guest_id
        LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
        LEFT JOIN rooms rm ON rm.id = rr.room_id
        WHERE res.status = 'checked_in'
        ORDER BY res.check_out_date ASC LIMIT 6
      `),
      query(`
        SELECT p.id, p.payment_reference, p.amount, p.payment_method, p.paid_at, g.full_name AS guest_name
        FROM payments p LEFT JOIN guests g ON g.id = p.guest_id
        ORDER BY p.paid_at DESC LIMIT 6
      `),
      query(`
        SELECT rsr.*, rm.room_number FROM room_service_requests rsr
        JOIN rooms rm ON rm.id = rsr.room_id
        WHERE rsr.status IN ('pending', 'assigned', 'in_progress')
        ORDER BY rsr.requested_at DESC LIMIT 6
      `),
      query(`
        SELECT ht.*, rm.room_number FROM housekeeping_tasks ht
        JOIN rooms rm ON rm.id = ht.room_id
        WHERE ht.status IN ('dirty', 'assigned', 'in_progress', 'inspection')
        ORDER BY ht.created_at DESC LIMIT 6
      `),
      query(`
        SELECT id, sku, name, current_stock, reorder_level, unit
        FROM inventory_items WHERE is_active = true AND current_stock <= reorder_level
        ORDER BY current_stock ASC LIMIT 8
      `),
      query(`
        SELECT mr.*, rm.room_number FROM maintenance_requests mr
        LEFT JOIN rooms rm ON rm.id = mr.room_id
        WHERE mr.status NOT IN ('completed', 'cancelled')
        ORDER BY mr.created_at DESC LIMIT 6
      `),
    ]);

    const rs = roomStats.rows[0];
    const occPct = rs.total_rooms > 0 ? Math.round((rs.occupied_rooms / rs.total_rooms) * 1000) / 10 : 0;

    res.json({
      success: true,
      data: {
        kpis: {
          totalRooms: rs.total_rooms,
          availableRooms: rs.available_rooms,
          occupiedRooms: rs.occupied_rooms,
          reservedRooms: rs.reserved_rooms,
          maintenanceRooms: rs.maintenance_rooms,
          todaysCheckIns: todayFlow.rows[0].todays_check_ins,
          todaysCheckOuts: todayFlow.rows[0].todays_check_outs,
          totalGuests: totals.rows[0].total_guests,
          totalReservations: totals.rows[0].total_reservations,
          todaysRevenue: Number(revStats.rows[0].todays_revenue),
          monthlyRevenue: Number(revStats.rows[0].monthly_revenue),
          outstandingPayments: Number(revStats.rows[0].outstanding_payments),
          restaurantOrders: restStats.rows[0].restaurant_orders,
          restaurantRevenue: Number(restStats.rows[0].restaurant_revenue),
          occupancyPercentage: occPct,
        },
        charts: {
          revenueTrend: revenueTrend.rows,
          departmentRevenue: deptRevenue.rows,
          paymentMethods: payMethods.rows,
        },
        widgets: {
          recentBookings: recentBookings.rows,
          upcomingArrivals: upcomingArrivals.rows,
          upcomingDepartures: upcomingDepartures.rows,
          recentTransactions: recentTransactions.rows,
          pendingRoomService: pendingRoomService.rows,
          pendingHousekeeping: pendingHousekeeping.rows,
          lowStockAlerts: lowStock.rows,
          maintenanceAlerts: maintenanceAlerts.rows,
        },
      },
    });
  })
);

router.get(
  '/reports/financial',
  requireAuth,
  requirePermission('reports:financial'),
  asyncHandler(async (req, res) => {
    const from = String(req.query.from || new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10));
    const to = String(req.query.to || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));

    const [billedRes, collectedRes, refundsRes, outstandingRes, expensesRes, expByCat, popularDishes, occupancyByCat] =
      await Promise.all([
        query<{ billed_revenue: string; billed_tax: string }>(
          `SELECT COALESCE(SUM(total_amount), 0) AS billed_revenue, COALESCE(SUM(tax_amount), 0) AS billed_tax
           FROM reservations WHERE status IN ('confirmed', 'checked_in', 'checked_out')
             AND check_in_date BETWEEN $1::date AND $2::date`,
          [from, to]
        ),
        query<{ collected_payments: string }>(
          `SELECT COALESCE(SUM(amount), 0) AS collected_payments
           FROM payments WHERE status IN ('succeeded', 'partially_refunded')
             AND paid_at::date BETWEEN $1::date AND $2::date`,
          [from, to]
        ),
        query<{ total_refunds: string }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_refunds
           FROM refunds WHERE status = 'processed' AND processed_at::date BETWEEN $1::date AND $2::date`,
          [from, to]
        ),
        query<{ outstanding_balances: string }>(
          `SELECT COALESCE(SUM(balance_due), 0) AS outstanding_balances
           FROM reservations WHERE status IN ('confirmed', 'checked_in', 'checked_out') AND balance_due > 0`
        ),
        query<{ total_expenses: string }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_expenses
           FROM expenses WHERE status IN ('approved', 'paid') AND expense_date BETWEEN $1::date AND $2::date`,
          [from, to]
        ),
        query(
          `SELECT ec.name AS category, SUM(ex.amount)::numeric(14,2) AS amount
           FROM expenses ex JOIN expense_categories ec ON ec.id = ex.category_id
           WHERE ex.status IN ('approved', 'paid') AND ex.expense_date BETWEEN $1::date AND $2::date
           GROUP BY ec.name ORDER BY amount DESC`,
          [from, to]
        ),
        query(
          `SELECT oi.item_name_snapshot AS name, SUM(oi.quantity)::int AS qty_sold, SUM(oi.total_price)::numeric(12,2) AS sales
           FROM order_items oi JOIN orders o ON o.id = oi.order_id
           WHERE o.status <> 'cancelled'
           GROUP BY oi.item_name_snapshot ORDER BY qty_sold DESC LIMIT 10`
        ),
        query(
          `SELECT rt.name AS category,
                  COUNT(DISTINCT rm.id)::int AS rooms_count,
                  COUNT(DISTINCT rr.id) FILTER (WHERE rr.status IN ('checked_in', 'checked_out'))::int AS stays_count,
                  COALESCE(SUM(rr.subtotal_snapshot) FILTER (WHERE rr.status IN ('checked_in', 'checked_out')), 0)::numeric(14,2) AS room_revenue
           FROM room_types rt
           LEFT JOIN rooms rm ON rm.room_type_id = rt.id AND rm.deleted_at IS NULL
           LEFT JOIN reservation_rooms rr ON rr.room_type_id = rt.id
           GROUP BY rt.id ORDER BY room_revenue DESC`
        ),
      ]);

    const billedRevenue = Number(billedRes.rows[0].billed_revenue);
    const taxCollected = Number(billedRes.rows[0].billed_tax);
    const collectedPayments = Number(collectedRes.rows[0].collected_payments);
    const totalRefunds = Number(refundsRes.rows[0].total_refunds);
    const outstandingBalances = Number(outstandingRes.rows[0].outstanding_balances);
    const approvedExpenses = Number(expensesRes.rows[0].total_expenses);
    const netCollectedRevenue = Math.round((collectedPayments - totalRefunds) * 100) / 100;
    const netCashProfit = Math.round((netCollectedRevenue - approvedExpenses) * 100) / 100;

    res.json({
      success: true,
      data: {
        period: { from, to },
        profitAndLoss: {
          billedRevenue,
          collectedPayments,
          totalRefunds,
          netCollectedRevenue,
          outstandingBalances,
          taxLiabilityEstimate: taxCollected,
          approvedExpenses,
          netCashProfit,
        },
        expensesByCategory: expByCat.rows,
        popularDishes: popularDishes.rows,
        occupancyByCategory: occupancyByCat.rows,
      },
    });
  })
);

router.get(
  '/reports/export',
  requireAuth,
  requirePermission('reports:view', 'reports:financial'),
  asyncHandler(async (req, res) => {
    const format = String(req.query.format || 'csv').toLowerCase();
    const type = String(req.query.type || 'reservations');

    let columns: Array<{ header: string; key: string; width?: number }> = [];
    let rows: Array<Record<string, unknown>> = [];

    if (type === 'payments') {
      columns = [
        { header: 'Reference', key: 'payment_reference', width: 18 },
        { header: 'Guest', key: 'guest_name', width: 24 },
        { header: 'Method', key: 'payment_method', width: 16 },
        { header: 'Amount', key: 'amount', width: 14 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Paid At', key: 'paid_at', width: 22 },
      ];
      const q = await query(
        `SELECT p.payment_reference, COALESCE(g.full_name, 'Walk-in') AS guest_name, p.payment_method, p.amount, p.status, p.paid_at
         FROM payments p LEFT JOIN guests g ON g.id = p.guest_id ORDER BY p.paid_at DESC LIMIT 250`
      );
      rows = q.rows;
    } else if (type === 'expenses') {
      columns = [
        { header: 'Expense No', key: 'expense_number', width: 18 },
        { header: 'Title', key: 'title', width: 32 },
        { header: 'Category', key: 'category_name', width: 22 },
        { header: 'Amount', key: 'amount', width: 14 },
        { header: 'Date', key: 'expense_date', width: 16 },
        { header: 'Status', key: 'status', width: 14 },
      ];
      const q = await query(
        `SELECT ex.expense_number, ex.title, ec.name AS category_name, ex.amount, ex.expense_date, ex.status
         FROM expenses ex JOIN expense_categories ec ON ec.id = ex.category_id ORDER BY ex.expense_date DESC`
      );
      rows = q.rows;
    } else {
      columns = [
        { header: 'Reservation', key: 'reservation_number', width: 18 },
        { header: 'Guest', key: 'guest_name', width: 24 },
        { header: 'Check-In', key: 'check_in_date', width: 14 },
        { header: 'Check-Out', key: 'check_out_date', width: 14 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Total', key: 'total_amount', width: 14 },
        { header: 'Paid', key: 'paid_amount', width: 14 },
        { header: 'Balance', key: 'balance_due', width: 14 },
      ];
      const q = await query(
        `SELECT r.reservation_number, g.full_name AS guest_name, r.check_in_date, r.check_out_date, r.status, r.total_amount, r.paid_amount, r.balance_due
         FROM reservations r JOIN guests g ON g.id = r.guest_id ORDER BY r.check_in_date DESC LIMIT 250`
      );
      rows = q.rows;
    }

    if (format === 'xlsx') {
      const buf = await generateExcelBuffer(`GrandHorizon_${type}`, columns, rows);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="grand-horizon-${type}.xlsx"`);
      res.send(buf);
      return;
    }

    if (format === 'pdf') {
      const pdfBuf = await generateReportPdfBuffer(
        `Operational Report: ${type.toUpperCase()}`,
        `Generated ${new Date().toISOString().slice(0, 10)}`,
        columns.map((c) => c.header),
        rows.slice(0, 80).map((r) => columns.map((c) => String(r[c.key] ?? '')))
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="grand-horizon-${type}.pdf"`);
      res.send(pdfBuf);
      return;
    }

    const csv = generateCsvString(columns, rows);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="grand-horizon-${type}.csv"`);
    res.send(csv);
  })
);

export default router;
