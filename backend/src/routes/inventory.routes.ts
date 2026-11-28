import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, ConflictError, NotFoundError } from '../utils/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createNotification } from '../utils/notifications.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();

// Inventory Items & Categories
router.get(
  '/inventory',
  requireAuth,
  requirePermission('inventory:read'),
  asyncHandler(async (_req, res) => {
    const [categories, items, movements] = await Promise.all([
      query('SELECT * FROM inventory_categories ORDER BY name ASC'),
      query(
        `SELECT ii.*, ic.name AS category_name, s.name AS supplier_name,
                (ii.current_stock <= ii.reorder_level) AS is_low_stock,
                ROUND(ii.current_stock * ii.unit_cost, 2) AS stock_valuation
         FROM inventory_items ii
         JOIN inventory_categories ic ON ic.id = ii.category_id
         LEFT JOIN suppliers s ON s.id = ii.supplier_id
         WHERE ii.is_active = true
         ORDER BY (ii.current_stock <= ii.reorder_level) DESC, ii.name ASC`
      ),
      query(
        `SELECT im.*, ii.name AS item_name, ii.sku, p.full_name AS performed_by_name
         FROM inventory_movements im
         JOIN inventory_items ii ON ii.id = im.inventory_item_id
         LEFT JOIN profiles p ON p.id = im.performed_by
         ORDER BY im.created_at DESC LIMIT 80`
      ),
    ]);
    res.json({
      success: true,
      data: {
        categories: categories.rows,
        items: items.rows,
        movements: movements.rows,
      },
    });
  })
);

router.post(
  '/inventory',
  requireAuth,
  requirePermission('inventory:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        categoryId: z.string().uuid(),
        supplierId: z.string().uuid().optional(),
        sku: z.string().min(2),
        name: z.string().min(2),
        unit: z.string().min(1),
        currentStock: z.number().min(0).default(0),
        reorderLevel: z.number().min(0).default(10),
        unitCost: z.number().min(0).default(0),
        expiryDate: z.string().optional(),
        storageLocation: z.string().optional(),
      })
      .parse(req.body);

    const created = await withTransaction(async (tx) => {
      const iRes = await tx.query<{ id: string }>(
        `INSERT INTO inventory_items (
          hotel_id, category_id, supplier_id, sku, name, unit, current_stock,
          reorder_level, unit_cost, expiry_date, storage_location
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [
          req.user!.hotelId,
          body.categoryId,
          body.supplierId || null,
          body.sku,
          body.name,
          body.unit,
          body.currentStock,
          body.reorderLevel,
          body.unitCost,
          body.expiryDate || null,
          body.storageLocation || 'Central Vault',
        ]
      );
      if (body.currentStock > 0) {
        await tx.query(
          `INSERT INTO inventory_movements (hotel_id, inventory_item_id, movement_type, quantity_delta, stock_before, stock_after, unit_cost, reason, performed_by)
           VALUES ($1,$2,'receipt',$3,0,$3,$4,'Opening stock entry',$5)`,
          [req.user!.hotelId, iRes.rows[0].id, body.currentStock, body.unitCost, req.user!.id]
        );
      }
      return iRes.rows[0];
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.post(
  '/inventory/:id/movement',
  requireAuth,
  requirePermission('inventory:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        movementType: z.enum(['receipt', 'issue', 'adjustment', 'waste', 'return']),
        quantity: z.number().positive(),
        direction: z.enum(['in', 'out']).optional(),
        reason: z.string().min(2),
      })
      .parse(req.body);

    const result = await withTransaction(async (tx) => {
      const iRes = await tx.query<{
        id: string;
        hotel_id: string;
        name: string;
        current_stock: string;
        reorder_level: string;
        unit_cost: string;
      }>('SELECT * FROM inventory_items WHERE id = $1 FOR UPDATE', [req.params.id]);
      const item = iRes.rows[0];
      if (!item) throw new NotFoundError('Inventory item not found');

      const before = Number(item.current_stock);
      const isOut =
        body.direction === 'out' || ['issue', 'waste'].includes(body.movementType);
      const delta = isOut ? -body.quantity : body.quantity;
      const after = Math.round((before + delta) * 1000) / 1000;

      if (after < 0) {
        throw new ConflictError(`Insufficient stock for ${item.name}: available ${before}, requested issue ${body.quantity}`);
      }

      await tx.query('UPDATE inventory_items SET current_stock = $1 WHERE id = $2', [after, item.id]);
      const mov = await tx.query(
        `INSERT INTO inventory_movements (
          hotel_id, inventory_item_id, movement_type, quantity_delta, stock_before, stock_after, unit_cost, reason, performed_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [item.hotel_id, item.id, body.movementType, delta, before, after, Number(item.unit_cost), body.reason, req.user!.id]
      );

      if (after <= Number(item.reorder_level)) {
        await createNotification({
          hotelId: item.hotel_id,
          targetRole: 'inventory_manager',
          type: 'inventory',
          title: `Low Stock Alert: ${item.name}`,
          message: `Remaining quantity (${after}) reached reorder threshold (${item.reorder_level}).`,
          link: '/admin/inventory',
          tx,
        });
      }

      await recordAuditLog({
        hotelId: item.hotel_id,
        userId: req.user!.id,
        action: 'INVENTORY_MOVEMENT',
        entityType: 'inventory_item',
        entityId: item.id,
        oldValues: { currentStock: before },
        newValues: { currentStock: after, movementType: body.movementType, delta },
        req,
        tx,
      });

      return { itemId: item.id, stockBefore: before, stockAfter: after, movement: mov.rows[0] };
    });

    res.status(201).json({ success: true, data: result });
  })
);

// Suppliers
router.get(
  '/suppliers',
  requireAuth,
  requirePermission('inventory:read'),
  asyncHandler(async (_req, res) => {
    const rows = await query('SELECT * FROM suppliers WHERE is_active = true ORDER BY name ASC');
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/suppliers',
  requireAuth,
  requirePermission('inventory:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().min(2),
        contactPerson: z.string().optional(),
        email: z.string().email().optional(),
        phone: z.string().min(4),
        address: z.string().optional(),
        paymentTerms: z.string().default('Net 30'),
      })
      .parse(req.body);
    const row = await query(
      `INSERT INTO suppliers (hotel_id, name, contact_person, email, phone, address, payment_terms)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [req.user!.hotelId, body.name, body.contactPerson || null, body.email || null, body.phone, body.address || null, body.paymentTerms]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

// Purchase Orders
router.get(
  '/purchases',
  requireAuth,
  requirePermission('inventory:read'),
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT po.*, s.name AS supplier_name,
              COALESCE(json_agg(json_build_object(
                'id', poi.id, 'inventory_item_id', poi.inventory_item_id, 'item_name', ii.name,
                'quantity_ordered', poi.quantity_ordered, 'quantity_received', poi.quantity_received,
                'unit_cost', poi.unit_cost, 'total_cost', poi.total_cost
              )) FILTER (WHERE poi.id IS NOT NULL), '[]') AS items
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
       LEFT JOIN inventory_items ii ON ii.id = poi.inventory_item_id
       GROUP BY po.id, s.name
       ORDER BY po.created_at DESC`
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/purchases',
  requireAuth,
  requirePermission('inventory:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        supplierId: z.string().uuid(),
        expectedDate: z.string().optional(),
        notes: z.string().optional(),
        items: z
          .array(
            z.object({
              inventoryItemId: z.string().uuid(),
              quantityOrdered: z.number().positive(),
              unitCost: z.number().nonnegative(),
            })
          )
          .min(1),
      })
      .parse(req.body);

    const po = await withTransaction(async (tx) => {
      const subtotal = body.items.reduce((s, i) => s + i.quantityOrdered * i.unitCost, 0);
      const poNumber = `PO-${Date.now().toString().slice(-6)}`;
      const poRes = await tx.query<{ id: string }>(
        `INSERT INTO purchase_orders (hotel_id, po_number, supplier_id, status, expected_date, subtotal, total_amount, notes, created_by)
         VALUES ($1,$2,$3,'ordered',$4::date,$5,$5,$6,$7) RETURNING *`,
        [req.user!.hotelId, poNumber, body.supplierId, body.expectedDate || null, subtotal, body.notes || null, req.user!.id]
      );
      for (const item of body.items) {
        await tx.query(
          `INSERT INTO purchase_order_items (purchase_order_id, inventory_item_id, quantity_ordered, unit_cost, total_cost)
           VALUES ($1,$2,$3,$4,$5)`,
          [poRes.rows[0].id, item.inventoryItemId, item.quantityOrdered, item.unitCost, item.quantityOrdered * item.unitCost]
        );
      }
      return poRes.rows[0];
    });
    res.status(201).json({ success: true, data: po });
  })
);

router.post(
  '/purchases/:id/receive',
  requireAuth,
  requirePermission('inventory:write'),
  asyncHandler(async (req, res) => {
    const { supplierInvoiceNo } = z.object({ supplierInvoiceNo: z.string().optional() }).parse(req.body);

    const result = await withTransaction(async (tx) => {
      const poRes = await tx.query<{ id: string; hotel_id: string; po_number: string; status: string; supplier_id: string; total_amount: string }>(
        'SELECT * FROM purchase_orders WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );
      const po = poRes.rows[0];
      if (!po) throw new NotFoundError('Purchase order not found');
      if (po.status === 'received') throw new ConflictError('Purchase order already received');

      const items = await tx.query<{ id: string; inventory_item_id: string; quantity_ordered: string; unit_cost: string }>(
        'SELECT * FROM purchase_order_items WHERE purchase_order_id = $1',
        [po.id]
      );

      for (const item of items.rows) {
        const inv = await tx.query<{ current_stock: string }>(
          'SELECT current_stock FROM inventory_items WHERE id = $1 FOR UPDATE',
          [item.inventory_item_id]
        );
        const before = Number(inv.rows[0].current_stock);
        const qty = Number(item.quantity_ordered);
        const after = Math.round((before + qty) * 1000) / 1000;
        await tx.query('UPDATE inventory_items SET current_stock = $1, unit_cost = $2 WHERE id = $3', [
          after,
          item.unit_cost,
          item.inventory_item_id,
        ]);
        await tx.query('UPDATE purchase_order_items SET quantity_received = $1 WHERE id = $2', [qty, item.id]);
        await tx.query(
          `INSERT INTO inventory_movements (hotel_id, inventory_item_id, movement_type, quantity_delta, stock_before, stock_after, unit_cost, reference_type, reference_id, reason, performed_by)
           VALUES ($1,$2,'receipt',$3,$4,$5,$6,'purchase_order',$7,$8,$9)`,
          [po.hotel_id, item.inventory_item_id, qty, before, after, item.unit_cost, po.id, `Stock receipt from ${po.po_number}`, req.user!.id]
        );
      }

      const recNo = `RCV-${Date.now().toString().slice(-6)}`;
      await tx.query(
        `INSERT INTO stock_receipts (hotel_id, purchase_order_id, receipt_number, received_by) VALUES ($1,$2,$3,$4)`,
        [po.hotel_id, po.id, recNo, req.user!.id]
      );
      await tx.query(
        `UPDATE purchase_orders SET status = 'received', received_date = CURRENT_DATE, supplier_invoice_no = COALESCE($1, supplier_invoice_no) WHERE id = $2`,
        [supplierInvoiceNo || null, po.id]
      );

      return { poNumber: po.po_number, receiptNumber: recNo };
    });

    res.json({ success: true, data: result });
  })
);

export default router;
