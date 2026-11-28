import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { optionalAuth, requireAuth, requirePermission } from '../middleware/auth.js';
import { createNotification } from '../utils/notifications.js';
import { broadcastRealtimeEvent } from '../utils/realtime.js';

const router = Router();

// Public & Staff: Restaurants & Menu
router.get(
  '/restaurants',
  asyncHandler(async (_req, res) => {
    const rows = await query('SELECT * FROM restaurants WHERE is_active = true ORDER BY name ASC');
    res.json({ success: true, data: rows.rows });
  })
);

router.get(
  '/menu',
  asyncHandler(async (req, res) => {
    const categorySlug = req.query.category ? String(req.query.category) : null;
    const restaurantId = req.query.restaurantId ? String(req.query.restaurantId) : null;
    const search = req.query.search ? String(req.query.search).trim() : null;
    const includeUnavailable = req.query.includeUnavailable === 'true';

    const [categories, items] = await Promise.all([
      query('SELECT * FROM food_categories WHERE is_active = true ORDER BY sort_order ASC'),
      query(
        `SELECT fi.*, fc.name AS category_name, fc.slug AS category_slug, r.name AS restaurant_name
         FROM food_items fi
         JOIN food_categories fc ON fc.id = fi.category_id
         JOIN restaurants r ON r.id = fi.restaurant_id
         WHERE fi.deleted_at IS NULL
           AND ($1::boolean = true OR fi.is_available = true)
           AND ($2::text IS NULL OR fc.slug = $2)
           AND ($3::uuid IS NULL OR fi.restaurant_id = $3::uuid)
           AND ($4::text IS NULL OR fi.name ILIKE '%' || $4 || '%' OR fi.description ILIKE '%' || $4 || '%')
         ORDER BY fc.sort_order ASC, fi.sort_order ASC, fi.name ASC`,
        [includeUnavailable, categorySlug, restaurantId, search]
      ),
    ]);

    res.json({ success: true, data: { categories: categories.rows, items: items.rows } });
  })
);

router.post(
  '/menu',
  requireAuth,
  requirePermission('restaurant:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        restaurantId: z.string().uuid(),
        categoryId: z.string().uuid(),
        name: z.string().min(2),
        description: z.string().optional(),
        imageUrl: z.string().optional(),
        price: z.number().nonnegative(),
        preparationMinutes: z.number().int().positive().default(20),
        ingredientsSummary: z.string().optional(),
        dietaryTags: z.array(z.string()).default([]),
        isSpecial: z.boolean().default(false),
        isAvailable: z.boolean().default(true),
      })
      .parse(req.body);

    const slug = `${body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
    const row = await query(
      `INSERT INTO food_items (
        hotel_id, restaurant_id, category_id, name, slug, description, image_url,
        price, preparation_minutes, ingredients_summary, dietary_tags, is_special, is_available
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [
        req.user!.hotelId,
        body.restaurantId,
        body.categoryId,
        body.name,
        slug,
        body.description || '',
        body.imageUrl || '/images/dish-continental.jpg',
        body.price,
        body.preparationMinutes,
        body.ingredientsSummary || '',
        body.dietaryTags,
        body.isSpecial,
        body.isAvailable,
      ]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.put(
  '/menu/:id',
  requireAuth,
  requirePermission('restaurant:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().min(2).optional(),
        description: z.string().optional(),
        price: z.number().nonnegative().optional(),
        preparationMinutes: z.number().int().positive().optional(),
        isSpecial: z.boolean().optional(),
        isAvailable: z.boolean().optional(),
        categoryId: z.string().uuid().optional(),
      })
      .parse(req.body);

    const upd = await query(
      `UPDATE food_items SET
         name = COALESCE($1, name),
         description = COALESCE($2, description),
         price = COALESCE($3, price),
         preparation_minutes = COALESCE($4, preparation_minutes),
         is_special = COALESCE($5, is_special),
         is_available = COALESCE($6, is_available),
         category_id = COALESCE($7, category_id)
       WHERE id = $8 RETURNING *`,
      [
        body.name ?? null,
        body.description ?? null,
        body.price ?? null,
        body.preparationMinutes ?? null,
        body.isSpecial ?? null,
        body.isAvailable ?? null,
        body.categoryId ?? null,
        req.params.id,
      ]
    );
    if (!upd.rows[0]) throw new NotFoundError('Menu item not found');
    res.json({ success: true, data: upd.rows[0] });
  })
);

router.delete(
  '/menu/:id',
  requireAuth,
  requirePermission('restaurant:write'),
  asyncHandler(async (req, res) => {
    await query('UPDATE food_items SET deleted_at = NOW(), is_available = false WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Menu item removed' });
  })
);

// Tables
router.get(
  '/tables',
  requireAuth,
  requirePermission('restaurant:read', 'pos:operate'),
  asyncHandler(async (req, res) => {
    const restaurantId = req.query.restaurantId ? String(req.query.restaurantId) : null;
    const rows = await query(
      `SELECT rt.*, r.name AS restaurant_name, e.full_name AS waiter_name
       FROM restaurant_tables rt
       JOIN restaurants r ON r.id = rt.restaurant_id
       LEFT JOIN employees e ON e.id = rt.assigned_waiter_id
       WHERE ($1::uuid IS NULL OR rt.restaurant_id = $1::uuid)
       ORDER BY rt.table_number ASC`,
      [restaurantId]
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/tables',
  requireAuth,
  requirePermission('restaurant:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        restaurantId: z.string().uuid(),
        tableNumber: z.string().min(1),
        capacity: z.number().int().positive(),
        location: z.string().default('Main Dining Room'),
      })
      .parse(req.body);
    const row = await query(
      `INSERT INTO restaurant_tables (hotel_id, restaurant_id, table_number, capacity, location)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user!.hotelId, body.restaurantId, body.tableNumber, body.capacity, body.location]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.patch(
  '/tables/:id',
  requireAuth,
  requirePermission('restaurant:write', 'pos:operate'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.enum(['available', 'reserved', 'occupied', 'waiting_for_payment', 'cleaning']).optional(),
        assignedWaiterId: z.string().uuid().nullable().optional(),
        reservedForName: z.string().nullable().optional(),
      })
      .parse(req.body);
    const upd = await query(
      `UPDATE restaurant_tables SET
         status = COALESCE($1, status),
         assigned_waiter_id = COALESCE($2, assigned_waiter_id),
         reserved_for_name = COALESCE($3, reserved_for_name)
       WHERE id = $4 RETURNING *`,
      [body.status ?? null, body.assignedWaiterId ?? null, body.reservedForName ?? null, req.params.id]
    );
    if (!upd.rows[0]) throw new NotFoundError('Table not found');
    res.json({ success: true, data: upd.rows[0] });
  })
);

// Public restaurant table reservation inquiry
router.post(
  '/tables/reserve',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        restaurantId: z.string().uuid(),
        guestName: z.string().min(2),
        guestEmail: z.string().email(),
        partySize: z.number().int().min(1).max(20),
        dateTime: z.string(),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const tableRes = await query<{ id: string; table_number: string; hotel_id: string }>(
      `SELECT id, table_number, hotel_id FROM restaurant_tables
       WHERE restaurant_id = $1 AND capacity >= $2 AND status = 'available'
       ORDER BY capacity ASC LIMIT 1`,
      [body.restaurantId, body.partySize]
    );
    if (tableRes.rows[0]) {
      await query(
        `UPDATE restaurant_tables SET status = 'reserved', reserved_for_name = $1, reserved_at = $2::timestamptz WHERE id = $3`,
        [body.guestName, body.dateTime, tableRes.rows[0].id]
      );
    }

    const hRes = await query<{ id: string }>('SELECT id FROM hotels LIMIT 1');
    await createNotification({
      hotelId: hRes.rows[0].id,
      targetRole: 'restaurant_manager',
      type: 'restaurant',
      title: `Table Reservation: ${body.guestName}`,
      message: `Party of ${body.partySize} requested for ${body.dateTime}. ${body.notes || ''}`,
      link: '/admin/tables',
      emailTo: body.guestEmail,
    });

    res.status(201).json({
      success: true,
      data: {
        assignedTable: tableRes.rows[0]?.table_number || 'Priority Lounge Queue',
        dateTime: body.dateTime,
      },
    });
  })
);

// POS Orders
router.get(
  '/orders',
  requireAuth,
  requirePermission('pos:operate', 'restaurant:read', 'billing:read'),
  asyncHandler(async (req, res) => {
    const status = req.query.status ? String(req.query.status) : null;
    const rows = await query(
      `SELECT o.*, r.name AS restaurant_name, rt.table_number, rm.room_number,
              COALESCE(json_agg(json_build_object(
                'id', oi.id, 'food_item_id', oi.food_item_id, 'item_name', oi.item_name_snapshot,
                'unit_price', oi.unit_price_snapshot, 'quantity', oi.quantity,
                'total_price', oi.total_price, 'notes', oi.notes, 'status', oi.status
              )) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurant_id
       LEFT JOIN restaurant_tables rt ON rt.id = o.table_id
       LEFT JOIN rooms rm ON rm.id = o.room_id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE ($1::text IS NULL OR o.status = $1)
       GROUP BY o.id, r.name, rt.table_number, rm.room_number
       ORDER BY o.created_at DESC
       LIMIT 100`,
      [status]
    );
    res.json({ success: true, data: rows.rows });
  })
);

const createOrderSchema = z.object({
  restaurantId: z.string().uuid().optional(),
  orderType: z.enum(['dine_in', 'takeaway', 'delivery', 'room_service']),
  tableId: z.string().uuid().optional(),
  roomId: z.string().uuid().optional(),
  reservationId: z.string().uuid().optional(),
  discountPercent: z.number().min(0).max(100).default(0),
  priority: z.enum(['normal', 'high', 'rush']).default('normal'),
  notes: z.string().optional(),
  chargeToFolio: z.boolean().default(false),
  items: z
    .array(
      z.object({
        foodItemId: z.string().uuid(),
        quantity: z.number().int().min(1).max(50),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

router.post(
  '/orders',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const body = createOrderSchema.parse(req.body);
    const isStaff = Boolean(req.user && req.user.roles.some((r) => r !== 'guest'));
    if (body.discountPercent > 0 && !isStaff) {
      throw new ForbiddenError('Manual POS discounts require staff authorization');
    }
    if (['dine_in', 'takeaway'].includes(body.orderType) && body.tableId && !isStaff) {
      // public online takeaway/delivery allowed; dine-in table assignment restricted to staff POS
      throw new ForbiddenError('Table POS ordering requires staff authorization');
    }

    const result = await withTransaction(async (tx) => {
      const hRes = await tx.query<{ id: string }>('SELECT id FROM hotels LIMIT 1');
      const hotelId = req.user?.hotelId || hRes.rows[0].id;

      let restaurantId = body.restaurantId;
      if (!restaurantId) {
        const restRes = await tx.query<{ id: string }>('SELECT id FROM restaurants LIMIT 1');
        restaurantId = restRes.rows[0].id;
      }

      let subtotal = 0;
      let taxTotal = 0;
      const lineItems: Array<{
        foodItemId: string;
        name: string;
        unitPrice: number;
        qty: number;
        taxAmt: number;
        total: number;
        notes: string | null;
        prepMins: number;
      }> = [];

      let maxPrep = 15;
      for (const reqItem of body.items) {
        const fiRes = await tx.query<{
          id: string;
          name: string;
          price: string;
          tax_percentage: string;
          preparation_minutes: number;
          is_available: boolean;
        }>('SELECT * FROM food_items WHERE id = $1 AND deleted_at IS NULL', [reqItem.foodItemId]);
        const fi = fiRes.rows[0];
        if (!fi || !fi.is_available) {
          throw new BadRequestError(`Menu item unavailable: ${fi?.name || reqItem.foodItemId}`);
        }
        const unitPrice = Number(fi.price);
        const lineSub = unitPrice * reqItem.quantity;
        const lineTax = Math.round(lineSub * (Number(fi.tax_percentage || 8) / 100) * 100) / 100;
        const lineTotal = Math.round((lineSub + lineTax) * 100) / 100;
        subtotal += lineSub;
        taxTotal += lineTax;
        maxPrep = Math.max(maxPrep, fi.preparation_minutes);
        lineItems.push({
          foodItemId: fi.id,
          name: fi.name,
          unitPrice,
          qty: reqItem.quantity,
          taxAmt: lineTax,
          total: lineTotal,
          notes: reqItem.notes || null,
          prepMins: fi.preparation_minutes,
        });

        // Consume recipe inventory ingredients if linked
        const recipeRows = await tx.query<{ inventory_item_id: string; quantity_required: string }>(
          `SELECT ri.inventory_item_id, ri.quantity_required
           FROM recipes r JOIN recipe_ingredients ri ON ri.recipe_id = r.id
           WHERE r.food_item_id = $1`,
          [fi.id]
        );
        for (const ing of recipeRows.rows) {
          const invRes = await tx.query<{ id: string; current_stock: string; unit_cost: string }>(
            'SELECT id, current_stock, unit_cost FROM inventory_items WHERE id = $1 FOR UPDATE',
            [ing.inventory_item_id]
          );
          if (invRes.rows[0]) {
            const before = Number(invRes.rows[0].current_stock);
            const needed = Number(ing.quantity_required) * reqItem.quantity;
            const deduct = Math.min(before, needed);
            if (deduct > 0) {
              const after = Math.round((before - deduct) * 1000) / 1000;
              await tx.query('UPDATE inventory_items SET current_stock = $1 WHERE id = $2', [
                after,
                ing.inventory_item_id,
              ]);
              await tx.query(
                `INSERT INTO inventory_movements (
                  hotel_id, inventory_item_id, movement_type, quantity_delta,
                  stock_before, stock_after, unit_cost, reference_type, reason, performed_by
                ) VALUES ($1,$2,'recipe_consumption',$3,$4,$5,$6,'order',$7,$8)`,
                [
                  hotelId,
                  ing.inventory_item_id,
                  -deduct,
                  before,
                  after,
                  Number(invRes.rows[0].unit_cost),
                  `POS Recipe deduction for ${fi.name} x${reqItem.quantity}`,
                  req.user?.id || null,
                ]
              );
            }
          }
        }
      }

      const discountAmt = Math.round((subtotal * body.discountPercent) / 100 * 100) / 100;
      const totalAmt = Math.round((subtotal - discountAmt + taxTotal) * 100) / 100;
      const orderNo = `ORD-${Date.now().toString().slice(-6)}`;

      let label = body.orderType.toUpperCase();
      if (body.tableId) {
        const tbl = await tx.query<{ table_number: string }>(
          'SELECT table_number FROM restaurant_tables WHERE id = $1',
          [body.tableId]
        );
        if (tbl.rows[0]) label = `Table ${tbl.rows[0].table_number}`;
      } else if (body.roomId) {
        const rm = await tx.query<{ room_number: string }>('SELECT room_number FROM rooms WHERE id = $1', [
          body.roomId,
        ]);
        if (rm.rows[0]) label = `Room ${rm.rows[0].room_number}`;
      }

      const ordRes = await tx.query<{ id: string }>(
        `INSERT INTO orders (
          hotel_id, restaurant_id, order_number, order_type, table_id, reservation_id,
          guest_id, room_id, waiter_id, status, payment_status, subtotal, discount_amount,
          tax_amount, total_amount, notes, posted_to_folio
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'sent_to_kitchen',$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
        [
          hotelId,
          restaurantId,
          orderNo,
          body.orderType,
          body.tableId || null,
          body.reservationId || null,
          req.user?.guestId || null,
          body.roomId || null,
          isStaff ? req.user!.id : null,
          body.chargeToFolio ? 'charged_to_folio' : 'unpaid',
          subtotal,
          discountAmt,
          taxTotal,
          totalAmt,
          body.notes || null,
          body.chargeToFolio && Boolean(body.reservationId),
        ]
      );
      const order = ordRes.rows[0];

      if (body.tableId) {
        await tx.query(
          `UPDATE restaurant_tables SET status = 'occupied', current_order_id = $1 WHERE id = $2`,
          [order.id, body.tableId]
        );
      }

      const koRes = await tx.query<{ id: string }>(
        `INSERT INTO kitchen_orders (
          hotel_id, restaurant_id, order_id, order_number, table_or_room_label,
          status, priority, estimated_minutes, notes
        ) VALUES ($1,$2,$3,$4,$5,'new',$6,$7,$8) RETURNING *`,
        [hotelId, restaurantId, order.id, orderNo, label, body.priority, maxPrep, body.notes || null]
      );
      const kitchenOrder = koRes.rows[0];

      for (const li of lineItems) {
        const oiRes = await tx.query<{ id: string }>(
          `INSERT INTO order_items (
            order_id, food_item_id, item_name_snapshot, unit_price_snapshot,
            quantity, tax_amount, total_price, notes, status
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'sent') RETURNING id`,
          [order.id, li.foodItemId, li.name, li.unitPrice, li.qty, li.taxAmt, li.total, li.notes]
        );
        await tx.query(
          `INSERT INTO kitchen_order_items (
            kitchen_order_id, order_item_id, food_item_id, item_name, quantity, notes, status
          ) VALUES ($1,$2,$3,$4,$5,$6,'new')`,
          [kitchenOrder.id, oiRes.rows[0].id, li.foodItemId, li.name, li.qty, li.notes]
        );
      }

      // Post to guest folio if requested and reservation is linked
      if (body.chargeToFolio && body.reservationId) {
        const folioRes = await tx.query<{ id: string }>(
          'SELECT id FROM guest_folios WHERE reservation_id = $1 FOR UPDATE',
          [body.reservationId]
        );
        if (folioRes.rows[0]) {
          await tx.query(
            `INSERT INTO folio_items (
              folio_id, hotel_id, category, reference_type, reference_id, description,
              quantity, unit_price, discount_amount, tax_amount, total_amount, posted_by
            ) VALUES ($1,$2,$3,'order',$4,$5,1,$6,$7,$8,$9,$10)`,
            [
              folioRes.rows[0].id,
              hotelId,
              body.orderType === 'room_service' ? 'room_service' : 'restaurant',
              order.id,
              `${body.orderType === 'room_service' ? 'Room Service' : 'Restaurant'} Order ${orderNo}`,
              subtotal,
              discountAmt,
              taxTotal,
              totalAmt,
              req.user?.id || null,
            ]
          );
          await tx.query(
            `UPDATE guest_folios SET
               total_charges = total_charges + $1, total_taxes = total_taxes + $2,
               total_discounts = total_discounts + $3, balance_due = balance_due + $4
             WHERE id = $5`,
            [subtotal, taxTotal, discountAmt, totalAmt, folioRes.rows[0].id]
          );
          await tx.query(
            `UPDATE reservations SET total_amount = total_amount + $1, balance_due = balance_due + $1 WHERE id = $2`,
            [totalAmt, body.reservationId]
          );
        }
      }

      await createNotification({
        hotelId,
        targetRole: 'kitchen_staff',
        type: 'kitchen',
        title: `New Kitchen Ticket ${orderNo}`,
        message: `${label} • ${lineItems.length} item(s)`,
        link: '/admin/kitchen',
        tx,
      });

      broadcastRealtimeEvent('orders', 'INSERT', order);
      broadcastRealtimeEvent('kitchen_orders', 'INSERT', kitchenOrder);
      return { order, kitchenOrder };
    });

    res.status(201).json({ success: true, data: result });
  })
);

// POS Payment Settlement (Supports Partial Payments & Table Release)
router.post(
  '/orders/:id/pay',
  requireAuth,
  requirePermission('pos:operate', 'billing:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        amount: z.number().positive(),
        paymentMethod: z.enum(['cash', 'debit_card', 'credit_card', 'bank_transfer', 'online_payment']),
        idempotencyKey: z.string().optional(),
      })
      .parse(req.body);

    const updated = await withTransaction(async (tx) => {
      if (body.idempotencyKey) {
        const dup = await tx.query('SELECT * FROM payments WHERE idempotency_key = $1', [
          body.idempotencyKey,
        ]);
        if (dup.rows[0]) return { duplicate: true, payment: dup.rows[0] };
      }

      const oRes = await tx.query<{
        id: string;
        hotel_id: string;
        table_id: string | null;
        guest_id: string | null;
        total_amount: string;
        paid_amount: string;
      }>('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
      const order = oRes.rows[0];
      if (!order) throw new NotFoundError('Order not found');

      const newPaid = Math.round((Number(order.paid_amount) + body.amount) * 100) / 100;
      const total = Number(order.total_amount);
      const paymentStatus = newPaid >= total - 0.01 ? 'paid' : 'partial';

      const payRef = `PAY-${Date.now().toString().slice(-6)}`;
      const pRes = await tx.query(
        `INSERT INTO payments (hotel_id, payment_reference, idempotency_key, order_id, guest_id, amount, payment_method, status, received_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'succeeded',$8) RETURNING *`,
        [
          order.hotel_id,
          payRef,
          body.idempotencyKey || `ord-${order.id}-${Date.now()}`,
          order.id,
          order.guest_id,
          body.amount,
          body.paymentMethod,
          req.user!.id,
        ]
      );

      await tx.query(
        `UPDATE orders SET paid_amount = $1, payment_status = $2, status = CASE WHEN $2 = 'paid' THEN 'completed' ELSE status END WHERE id = $3`,
        [newPaid, paymentStatus, order.id]
      );

      if (paymentStatus === 'paid' && order.table_id) {
        await tx.query(
          `UPDATE restaurant_tables SET status = 'cleaning', current_order_id = NULL WHERE id = $1`,
          [order.table_id]
        );
      }

      broadcastRealtimeEvent('orders', 'UPDATE', { id: order.id, payment_status: paymentStatus });
      return { payment: pRes.rows[0], paymentStatus, paidAmount: newPaid, remaining: Math.max(0, total - newPaid) };
    });

    res.json({ success: true, data: updated });
  })
);

// Split POS Order
router.post(
  '/orders/:id/split',
  requireAuth,
  requirePermission('pos:operate'),
  asyncHandler(async (req, res) => {
    const { itemIds } = z.object({ itemIds: z.array(z.string().uuid()).min(1) }).parse(req.body);
    const splitResult = await withTransaction(async (tx) => {
      const origRes = await tx.query<{
        id: string;
        hotel_id: string;
        restaurant_id: string;
        order_number: string;
        order_type: string;
        table_id: string | null;
      }>('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
      const orig = origRes.rows[0];
      if (!orig) throw new NotFoundError('Order not found');

      const moveItems = await tx.query<{ id: string; unit_price_snapshot: string; quantity: number; tax_amount: string; total_price: string }>(
        'SELECT * FROM order_items WHERE order_id = $1 AND id = ANY($2::uuid[])',
        [orig.id, itemIds]
      );
      if (moveItems.rows.length === 0) throw new BadRequestError('No matching items to split');

      const splitSub = moveItems.rows.reduce((s, i) => s + Number(i.unit_price_snapshot) * i.quantity, 0);
      const splitTax = moveItems.rows.reduce((s, i) => s + Number(i.tax_amount), 0);
      const splitTot = moveItems.rows.reduce((s, i) => s + Number(i.total_price), 0);

      const newOrd = await tx.query<{ id: string }>(
        `INSERT INTO orders (hotel_id, restaurant_id, order_number, order_type, table_id, status, payment_status, subtotal, tax_amount, total_amount, split_from_order_id)
         VALUES ($1,$2,$3,$4,$5,'served','unpaid',$6,$7,$8,$9) RETURNING *`,
        [orig.hotel_id, orig.restaurant_id, `${orig.order_number}-S`, orig.order_type, orig.table_id, splitSub, splitTax, splitTot, orig.id]
      );
      await tx.query('UPDATE order_items SET order_id = $1 WHERE id = ANY($2::uuid[])', [
        newOrd.rows[0].id,
        itemIds,
      ]);

      await tx.query(
        `UPDATE orders SET
           subtotal = COALESCE((SELECT SUM(unit_price_snapshot * quantity) FROM order_items WHERE order_id = $1), 0),
           tax_amount = COALESCE((SELECT SUM(tax_amount) FROM order_items WHERE order_id = $1), 0),
           total_amount = COALESCE((SELECT SUM(total_price) FROM order_items WHERE order_id = $1), 0)
         WHERE id = $1`,
        [orig.id]
      );

      return newOrd.rows[0];
    });
    res.status(201).json({ success: true, data: splitResult });
  })
);

// Merge POS Orders
router.post(
  '/orders/merge',
  requireAuth,
  requirePermission('pos:operate'),
  asyncHandler(async (req, res) => {
    const { sourceOrderId, targetOrderId } = z
      .object({ sourceOrderId: z.string().uuid(), targetOrderId: z.string().uuid() })
      .parse(req.body);
    if (sourceOrderId === targetOrderId) throw new BadRequestError('Cannot merge an order into itself');

    await withTransaction(async (tx) => {
      await tx.query('UPDATE order_items SET order_id = $1 WHERE order_id = $2', [targetOrderId, sourceOrderId]);
      await tx.query(`UPDATE orders SET status = 'merged', merged_into_order_id = $1 WHERE id = $2`, [
        targetOrderId,
        sourceOrderId,
      ]);
      await tx.query(
        `UPDATE orders SET
           subtotal = COALESCE((SELECT SUM(unit_price_snapshot * quantity) FROM order_items WHERE order_id = $1), 0),
           tax_amount = COALESCE((SELECT SUM(tax_amount) FROM order_items WHERE order_id = $1), 0),
           total_amount = COALESCE((SELECT SUM(total_price) FROM order_items WHERE order_id = $1), 0)
         WHERE id = $1`,
        [targetOrderId]
      );
    });
    res.json({ success: true, message: 'Orders merged successfully' });
  })
);

// Kitchen Display System (KDS)
router.get(
  '/kitchen/orders',
  requireAuth,
  requirePermission('kitchen:operate', 'restaurant:read'),
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT ko.*, o.order_type, o.notes AS order_notes,
              COALESCE(json_agg(json_build_object(
                'id', koi.id, 'item_name', koi.item_name, 'quantity', koi.quantity,
                'notes', koi.notes, 'status', koi.status
              )) FILTER (WHERE koi.id IS NOT NULL), '[]') AS items
       FROM kitchen_orders ko
       JOIN orders o ON o.id = ko.order_id
       LEFT JOIN kitchen_order_items koi ON koi.kitchen_order_id = ko.id
       WHERE ko.status <> 'cancelled'
       GROUP BY ko.id, o.order_type, o.notes
       ORDER BY CASE ko.priority WHEN 'rush' THEN 1 WHEN 'high' THEN 2 ELSE 3 END, ko.created_at ASC`
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.patch(
  '/kitchen/orders/:id/status',
  requireAuth,
  requirePermission('kitchen:operate'),
  asyncHandler(async (req, res) => {
    const { status } = z.object({ status: z.enum(['new', 'accepted', 'preparing', 'ready', 'served', 'cancelled']) }).parse(req.body);

    const updated = await withTransaction(async (tx) => {
      const upd = await tx.query<{ id: string; order_id: string; order_number: string; hotel_id: string; table_or_room_label: string }>(
        `UPDATE kitchen_orders SET
           status = $1,
           accepted_by = CASE WHEN $1 = 'accepted' THEN $2 ELSE accepted_by END,
           accepted_at = CASE WHEN $1 = 'accepted' THEN NOW() ELSE accepted_at END,
           started_at = CASE WHEN $1 = 'preparing' THEN NOW() ELSE started_at END,
           ready_at = CASE WHEN $1 = 'ready' THEN NOW() ELSE ready_at END,
           served_at = CASE WHEN $1 = 'served' THEN NOW() ELSE served_at END
         WHERE id = $3 RETURNING *`,
        [status, req.user!.id, req.params.id]
      );
      const ko = upd.rows[0];
      if (!ko) throw new NotFoundError('Kitchen order not found');

      await tx.query('UPDATE kitchen_order_items SET status = $1 WHERE kitchen_order_id = $2', [status, ko.id]);

      const mappedOrderStatus =
        status === 'accepted' || status === 'preparing'
          ? 'preparing'
          : status === 'ready'
          ? 'ready'
          : status === 'served'
          ? 'served'
          : status === 'cancelled'
          ? 'cancelled'
          : 'sent_to_kitchen';
      await tx.query('UPDATE orders SET status = $1 WHERE id = $2', [mappedOrderStatus, ko.order_id]);

      if (status === 'ready') {
        await createNotification({
          hotelId: ko.hotel_id,
          targetRole: 'waiter',
          type: 'kitchen',
          title: `Order ${ko.order_number} Ready`,
          message: `${ko.table_or_room_label} is plated and ready for pickup.`,
          link: '/admin/pos',
          tx,
        });
      }

      broadcastRealtimeEvent('kitchen_orders', 'UPDATE', ko);
      broadcastRealtimeEvent('orders', 'UPDATE', { id: ko.order_id, status: mappedOrderStatus });
      return ko;
    });

    res.json({ success: true, data: updated });
  })
);

// Room Service Requests
router.get(
  '/room-service',
  requireAuth,
  asyncHandler(async (req, res) => {
    const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
    if (!isGuestOnly && !req.user!.roles.includes('super_admin') && !req.user!.roles.includes('hotel_owner') && !req.user!.permissions.includes('room_service:read')) {
      throw new ForbiddenError('Room service read permission required');
    }

    const rows = await query(
      `SELECT rsr.*, rm.room_number, g.full_name AS guest_name, e.full_name AS assigned_employee_name
       FROM room_service_requests rsr
       JOIN rooms rm ON rm.id = rsr.room_id
       LEFT JOIN guests g ON g.id = rsr.guest_id
       LEFT JOIN employees e ON e.id = rsr.assigned_employee_id
       WHERE ($1::boolean = false OR rsr.guest_id = $2)
       ORDER BY rsr.requested_at DESC`,
      [isGuestOnly, req.user!.guestId || '00000000-0000-0000-0000-000000000000']
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/room-service',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        roomId: z.string().uuid().optional(),
        reservationId: z.string().uuid().optional(),
        category: z.enum(['food_beverage', 'towels_toiletries', 'cleaning', 'laundry', 'maintenance', 'other']),
        itemsSummary: z.string().min(2),
        priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
        chargeAmount: z.number().min(0).default(0),
        foodItems: z
          .array(z.object({ foodItemId: z.string().uuid(), quantity: z.number().int().positive() }))
          .optional(),
      })
      .parse(req.body);

    const isGuestOnly = req.user!.roles.length === 1 && req.user!.roles[0] === 'guest';
    if (!isGuestOnly && !req.user!.roles.includes('super_admin') && !req.user!.roles.includes('hotel_owner') && !req.user!.permissions.includes('room_service:write')) {
      throw new ForbiddenError('Room service write permission required');
    }

    const created = await withTransaction(async (tx) => {
      let roomId = body.roomId;
      let reservationId = body.reservationId || null;
      let guestId = req.user!.guestId || null;

      if (!roomId && reservationId) {
        const rr = await tx.query<{ room_id: string; guest_id: string }>(
          `SELECT rr.room_id, r.guest_id FROM reservation_rooms rr
           JOIN reservations r ON r.id = rr.reservation_id
           WHERE rr.reservation_id = $1 AND rr.room_id IS NOT NULL LIMIT 1`,
          [reservationId]
        );
        roomId = rr.rows[0]?.room_id;
        guestId = guestId || rr.rows[0]?.guest_id;
      }

      if (!roomId && guestId) {
        const activeStay = await tx.query<{ room_id: string; reservation_id: string }>(
          `SELECT rr.room_id, r.id AS reservation_id
           FROM reservations r JOIN reservation_rooms rr ON rr.reservation_id = r.id
           WHERE r.guest_id = $1 AND r.status = 'checked_in' AND rr.room_id IS NOT NULL LIMIT 1`,
          [guestId]
        );
        roomId = activeStay.rows[0]?.room_id;
        reservationId = reservationId || activeStay.rows[0]?.reservation_id || null;
      }

      if (!roomId) throw new BadRequestError('Active room is required for room service request');

      const rmRes = await tx.query<{ room_number: string }>('SELECT room_number FROM rooms WHERE id = $1', [
        roomId,
      ]);
      const roomLabel = `Room ${rmRes.rows[0]?.room_number || ''}`;

      let orderId: string | null = null;
      let computedCharge = body.chargeAmount;

      // Auto-route food & beverage items into Restaurant & Kitchen Display workflow
      if (body.category === 'food_beverage' && body.foodItems && body.foodItems.length > 0) {
        const restRes = await tx.query<{ id: string }>('SELECT id FROM restaurants LIMIT 1');
        const restaurantId = restRes.rows[0].id;
        let sub = 0;
        let tax = 0;
        const lines: Array<{ id: string; name: string; price: number; qty: number; tax: number; total: number }> = [];
        for (const item of body.foodItems) {
          const fi = await tx.query<{ id: string; name: string; price: string; tax_percentage: string }>(
            'SELECT id, name, price, tax_percentage FROM food_items WHERE id = $1',
            [item.foodItemId]
          );
          if (fi.rows[0]) {
            const p = Number(fi.rows[0].price);
            const lSub = p * item.quantity;
            const lTax = Math.round(lSub * (Number(fi.rows[0].tax_percentage || 8) / 100) * 100) / 100;
            sub += lSub;
            tax += lTax;
            lines.push({ id: fi.rows[0].id, name: fi.rows[0].name, price: p, qty: item.quantity, tax: lTax, total: lSub + lTax });
          }
        }
        computedCharge = Math.round((sub + tax) * 100) / 100;
        const orderNo = `RS-${Date.now().toString().slice(-6)}`;
        const ord = await tx.query<{ id: string }>(
          `INSERT INTO orders (hotel_id, restaurant_id, order_number, order_type, reservation_id, guest_id, room_id, status, payment_status, subtotal, tax_amount, total_amount, posted_to_folio)
           VALUES ($1,$2,$3,'room_service',$4,$5,$6,'sent_to_kitchen',$7,$8,$9,$10,$11) RETURNING id`,
          [req.user!.hotelId, restaurantId, orderNo, reservationId, guestId, roomId, reservationId ? 'charged_to_folio' : 'unpaid', sub, tax, computedCharge, Boolean(reservationId)]
        );
        orderId = ord.rows[0].id;

        const ko = await tx.query<{ id: string }>(
          `INSERT INTO kitchen_orders (hotel_id, restaurant_id, order_id, order_number, table_or_room_label, status, priority)
           VALUES ($1,$2,$3,$4,$5,'new',$6) RETURNING id`,
          [req.user!.hotelId, restaurantId, orderId, orderNo, roomLabel, body.priority === 'urgent' ? 'rush' : 'normal']
        );
        for (const l of lines) {
          const oi = await tx.query<{ id: string }>(
            `INSERT INTO order_items (order_id, food_item_id, item_name_snapshot, unit_price_snapshot, quantity, tax_amount, total_price, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'sent') RETURNING id`,
            [orderId, l.id, l.name, l.price, l.qty, l.tax, l.total]
          );
          await tx.query(
            `INSERT INTO kitchen_order_items (kitchen_order_id, order_item_id, food_item_id, item_name, quantity, status)
             VALUES ($1,$2,$3,$4,$5,'new')`,
            [ko.rows[0].id, oi.rows[0].id, l.id, l.name, l.qty]
          );
        }
        broadcastRealtimeEvent('kitchen_orders', 'INSERT', { id: ko.rows[0].id, order_number: orderNo, table_or_room_label: roomLabel });
      }

      const rsr = await tx.query(
        `INSERT INTO room_service_requests (
          hotel_id, order_id, reservation_id, room_id, guest_id, category, items_summary, priority, charge_amount
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [req.user!.hotelId, orderId, reservationId, roomId, guestId, body.category, body.itemsSummary, body.priority, computedCharge]
      );

      // Post charge to guest folio if active stay exists
      if (computedCharge > 0 && reservationId) {
        const folio = await tx.query<{ id: string }>('SELECT id FROM guest_folios WHERE reservation_id = $1', [
          reservationId,
        ]);
        if (folio.rows[0]) {
          await tx.query(
            `INSERT INTO folio_items (folio_id, hotel_id, category, reference_type, reference_id, description, quantity, unit_price, total_amount, posted_by)
             VALUES ($1,$2,'room_service','room_service',$3,$4,1,$5,$5,$6)`,
            [folio.rows[0].id, req.user!.hotelId, rsr.rows[0].id, `Room Service: ${body.itemsSummary}`, computedCharge, req.user!.id]
          );
          await tx.query(
            `UPDATE guest_folios SET total_charges = total_charges + $1, balance_due = balance_due + $1 WHERE id = $2`,
            [computedCharge, folio.rows[0].id]
          );
          await tx.query(
            `UPDATE reservations SET total_amount = total_amount + $1, balance_due = balance_due + $1 WHERE id = $2`,
            [computedCharge, reservationId]
          );
        }
      }

      broadcastRealtimeEvent('room_service_requests', 'INSERT', rsr.rows[0]);
      return rsr.rows[0];
    });

    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/room-service/:id',
  requireAuth,
  requirePermission('room_service:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.enum(['pending', 'assigned', 'in_progress', 'completed', 'cancelled']).optional(),
        assignedEmployeeId: z.string().uuid().nullable().optional(),
      })
      .parse(req.body);
    const upd = await query(
      `UPDATE room_service_requests SET
         status = COALESCE($1, status),
         assigned_employee_id = COALESCE($2, assigned_employee_id),
         completed_at = CASE WHEN $1 = 'completed' THEN NOW() ELSE completed_at END
       WHERE id = $3 RETURNING *`,
      [body.status ?? null, body.assignedEmployeeId ?? null, req.params.id]
    );
    if (!upd.rows[0]) throw new NotFoundError('Room service request not found');
    broadcastRealtimeEvent('room_service_requests', 'UPDATE', upd.rows[0]);
    res.json({ success: true, data: upd.rows[0] });
  })
);

export default router;
