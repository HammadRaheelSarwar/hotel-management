import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, NotFoundError } from '../utils/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { broadcastRealtimeEvent } from '../utils/realtime.js';

const router = Router();

// HOUSEKEEPING
router.get(
  '/housekeeping',
  requireAuth,
  requirePermission('housekeeping:read'),
  asyncHandler(async (req, res) => {
    const status = req.query.status ? String(req.query.status) : null;
    const rows = await query(
      `SELECT ht.*, rm.room_number, rm.floor, rm.status AS room_status, rm.housekeeping_status,
              rt.name AS category_name, e.full_name AS assigned_name,
              COALESCE(json_agg(json_build_object(
                'id', hc.id, 'item_label', hc.item_label, 'is_completed', hc.is_completed
              )) FILTER (WHERE hc.id IS NOT NULL), '[]') AS checklist
       FROM housekeeping_tasks ht
       JOIN rooms rm ON rm.id = ht.room_id
       JOIN room_types rt ON rt.id = rm.room_type_id
       LEFT JOIN employees e ON e.id = ht.assigned_to
       LEFT JOIN housekeeping_checklists hc ON hc.task_id = ht.id
       WHERE ($1::text IS NULL OR ht.status = $1)
       GROUP BY ht.id, rm.id, rt.name, e.full_name
       ORDER BY CASE ht.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END, ht.created_at DESC`,
      [status]
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/housekeeping',
  requireAuth,
  requirePermission('housekeeping:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        roomId: z.string().uuid(),
        taskType: z.enum(['turnover', 'daily_refresh', 'deep_clean', 'inspection', 'turndown']).default('daily_refresh'),
        priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
        assignedTo: z.string().uuid().optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const task = await withTransaction(async (tx) => {
      const tRes = await tx.query<{ id: string }>(
        `INSERT INTO housekeeping_tasks (hotel_id, room_id, task_type, priority, status, assigned_to, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [
          req.user!.hotelId,
          body.roomId,
          body.taskType,
          body.priority,
          body.assignedTo ? 'assigned' : 'dirty',
          body.assignedTo || null,
          body.notes || null,
        ]
      );
      await tx.query(
        `INSERT INTO housekeeping_checklists (task_id, item_label) VALUES
         ($1, 'Fresh linens & bed styling'),
         ($1, 'Sanitize stone bath & brass fixtures'),
         ($1, 'Replenish amenities & minibar')`,
        [tRes.rows[0].id]
      );
      await tx.query(
        `UPDATE rooms SET housekeeping_status = $1 WHERE id = $2`,
        [body.assignedTo ? 'cleaning_assigned' : 'dirty', body.roomId]
      );
      broadcastRealtimeEvent('housekeeping_tasks', 'INSERT', tRes.rows[0]);
      return tRes.rows[0];
    });
    res.status(201).json({ success: true, data: task });
  })
);

router.patch(
  '/housekeeping/:id',
  requireAuth,
  requirePermission('housekeeping:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.enum(['dirty', 'assigned', 'in_progress', 'inspection', 'clean', 'ready']).optional(),
        assignedTo: z.string().uuid().nullable().optional(),
        lostAndFoundNotes: z.string().optional(),
        notes: z.string().optional(),
        checklistUpdates: z.array(z.object({ id: z.string().uuid(), isCompleted: z.boolean() })).optional(),
      })
      .parse(req.body);

    const updated = await withTransaction(async (tx) => {
      if (body.checklistUpdates) {
        for (const item of body.checklistUpdates) {
          await tx.query(
            `UPDATE housekeeping_checklists SET is_completed = $1, completed_by = $2, completed_at = CASE WHEN $1 THEN NOW() ELSE NULL END WHERE id = $3`,
            [item.isCompleted, req.user!.id, item.id]
          );
        }
      }

      const upd = await tx.query<{ id: string; room_id: string; status: string }>(
        `UPDATE housekeeping_tasks SET
           status = COALESCE($1, status),
           assigned_to = COALESCE($2, assigned_to),
           lost_and_found_notes = COALESCE($3, lost_and_found_notes),
           notes = COALESCE($4, notes),
           started_at = CASE WHEN $1 = 'in_progress' THEN COALESCE(started_at, NOW()) ELSE started_at END,
           completed_at = CASE WHEN $1 IN ('inspection', 'clean', 'ready') THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
           inspected_by = CASE WHEN $1 = 'ready' THEN $5 ELSE inspected_by END,
           inspected_at = CASE WHEN $1 = 'ready' THEN NOW() ELSE inspected_at END
         WHERE id = $6 RETURNING *`,
        [
          body.status ?? null,
          body.assignedTo ?? null,
          body.lostAndFoundNotes ?? null,
          body.notes ?? null,
          req.user!.id,
          req.params.id,
        ]
      );
      const task = upd.rows[0];
      if (!task) throw new NotFoundError('Housekeeping task not found');

      if (body.status) {
        const rmHk =
          body.status === 'assigned'
            ? 'cleaning_assigned'
            : body.status === 'ready'
            ? 'ready'
            : body.status;
        await tx.query(
          `UPDATE rooms SET
             housekeeping_status = $1,
             status = CASE WHEN $2 IN ('clean', 'ready') AND status = 'cleaning' THEN 'available' ELSE status END
           WHERE id = $3`,
          [rmHk, body.status, task.room_id]
        );
        broadcastRealtimeEvent('rooms', 'UPDATE', { id: task.room_id, housekeeping_status: rmHk });
      }

      broadcastRealtimeEvent('housekeeping_tasks', 'UPDATE', task);
      return task;
    });

    res.json({ success: true, data: updated });
  })
);

// MAINTENANCE
router.get(
  '/maintenance',
  requireAuth,
  requirePermission('maintenance:read'),
  asyncHandler(async (req, res) => {
    const status = req.query.status ? String(req.query.status) : null;
    const rows = await query(
      `SELECT mr.*, rm.room_number, e.full_name AS technician_name,
              COALESCE(json_agg(json_build_object('id', rec.id, 'action_taken', rec.action_taken, 'cost', rec.cost, 'parts_used', rec.parts_used, 'created_at', rec.created_at))
                FILTER (WHERE rec.id IS NOT NULL), '[]') AS records
       FROM maintenance_requests mr
       LEFT JOIN rooms rm ON rm.id = mr.room_id
       LEFT JOIN employees e ON e.id = mr.assigned_technician_id
       LEFT JOIN maintenance_records rec ON rec.maintenance_request_id = mr.id
       WHERE ($1::text IS NULL OR mr.status = $1)
       GROUP BY mr.id, rm.room_number, e.full_name
       ORDER BY CASE mr.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END, mr.created_at DESC`,
      [status]
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/maintenance',
  requireAuth,
  requirePermission('maintenance:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        roomId: z.string().uuid().optional(),
        equipmentName: z.string().optional(),
        location: z.string().min(2),
        issueDescription: z.string().min(5),
        priority: z.enum(['low', 'normal', 'high', 'critical']).default('normal'),
        assignedTechnicianId: z.string().uuid().optional(),
        estimatedCost: z.number().min(0).default(0),
        blockRoom: z.boolean().default(false),
      })
      .parse(req.body);

    const created = await withTransaction(async (tx) => {
      const reqNo = `MNT-${Date.now().toString().slice(-6)}`;
      const mRes = await tx.query(
        `INSERT INTO maintenance_requests (
          hotel_id, request_number, room_id, equipment_name, location, issue_description,
          priority, status, reported_by, assigned_technician_id, estimated_cost
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [
          req.user!.hotelId,
          reqNo,
          body.roomId || null,
          body.equipmentName || null,
          body.location,
          body.issueDescription,
          body.priority,
          body.assignedTechnicianId ? 'assigned' : 'reported',
          req.user!.id,
          body.assignedTechnicianId || null,
          body.estimatedCost,
        ]
      );
      if (body.roomId && (body.blockRoom || body.priority === 'critical')) {
        await tx.query(`UPDATE rooms SET status = 'maintenance' WHERE id = $1`, [body.roomId]);
      }
      return mRes.rows[0];
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/maintenance/:id',
  requireAuth,
  requirePermission('maintenance:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.enum(['reported', 'assigned', 'in_progress', 'waiting_for_parts', 'completed', 'cancelled']).optional(),
        assignedTechnicianId: z.string().uuid().nullable().optional(),
        actualCost: z.number().min(0).optional(),
        actionTaken: z.string().optional(),
        partsUsed: z.string().optional(),
      })
      .parse(req.body);

    const updated = await withTransaction(async (tx) => {
      const upd = await tx.query<{ id: string; room_id: string | null }>(
        `UPDATE maintenance_requests SET
           status = COALESCE($1, status),
           assigned_technician_id = COALESCE($2, assigned_technician_id),
           actual_cost = COALESCE($3, actual_cost),
           started_at = CASE WHEN $1 = 'in_progress' THEN COALESCE(started_at, NOW()) ELSE started_at END,
           completed_at = CASE WHEN $1 = 'completed' THEN NOW() ELSE completed_at END
         WHERE id = $4 RETURNING *`,
        [body.status ?? null, body.assignedTechnicianId ?? null, body.actualCost ?? null, req.params.id]
      );
      if (!upd.rows[0]) throw new NotFoundError('Maintenance request not found');

      if (body.actionTaken) {
        await tx.query(
          `INSERT INTO maintenance_records (maintenance_request_id, action_taken, cost, parts_used, recorded_by)
           VALUES ($1,$2,$3,$4,$5)`,
          [req.params.id, body.actionTaken, body.actualCost || 0, body.partsUsed || null, req.user!.id]
        );
      }

      if (body.status === 'completed' && upd.rows[0].room_id) {
        await tx.query(
          `UPDATE rooms SET status = CASE WHEN status = 'maintenance' THEN 'cleaning' ELSE status END, housekeeping_status = 'dirty' WHERE id = $1`,
          [upd.rows[0].room_id]
        );
      }
      return upd.rows[0];
    });

    res.json({ success: true, data: updated });
  })
);

export default router;
