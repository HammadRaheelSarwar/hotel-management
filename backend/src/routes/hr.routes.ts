import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, ConflictError, NotFoundError } from '../utils/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

const router = Router();

// Departments & Positions
router.get(
  '/departments',
  requireAuth,
  requirePermission('employees:read'),
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT d.*, COUNT(e.id)::int AS employee_count
       FROM departments d
       LEFT JOIN employees e ON e.department_id = d.id AND e.employment_status = 'active'
       GROUP BY d.id
       ORDER BY d.name ASC`
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/departments',
  requireAuth,
  requirePermission('employees:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({ name: z.string().min(2), code: z.string().min(2), description: z.string().optional() })
      .parse(req.body);
    const row = await query(
      `INSERT INTO departments (hotel_id, name, code, description) VALUES ($1,$2,$3,$4) RETURNING *`,
      [req.user!.hotelId, body.name, body.code.toUpperCase(), body.description || null]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

// Employees
router.get(
  '/employees',
  requireAuth,
  requirePermission('employees:read', 'housekeeping:write', 'maintenance:write', 'restaurant:write'),
  asyncHandler(async (req, res) => {
    const departmentId = req.query.departmentId ? String(req.query.departmentId) : null;
    const rows = await query(
      `SELECT e.*, d.name AS department_name, d.code AS department_code, p.title AS position_title
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       LEFT JOIN positions p ON p.id = e.position_id
       WHERE ($1::uuid IS NULL OR e.department_id = $1::uuid)
       ORDER BY e.employee_code ASC`,
      [departmentId]
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/employees',
  requireAuth,
  requirePermission('employees:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        fullName: z.string().min(2),
        email: z.string().email(),
        phone: z.string().min(4),
        address: z.string().optional(),
        departmentId: z.string().uuid(),
        salary: z.number().nonnegative(),
        joiningDate: z.string().optional(),
      })
      .parse(req.body);

    const code = `EMP-${Date.now().toString().slice(-4)}`;
    const row = await query(
      `INSERT INTO employees (hotel_id, employee_code, full_name, email, phone, address, department_id, salary, joining_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9::date, CURRENT_DATE)) RETURNING *`,
      [
        req.user!.hotelId,
        code,
        body.fullName,
        body.email.toLowerCase(),
        body.phone,
        body.address || 'Geneva',
        body.departmentId,
        body.salary,
        body.joiningDate || null,
      ]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.put(
  '/employees/:id',
  requireAuth,
  requirePermission('employees:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        fullName: z.string().min(2).optional(),
        phone: z.string().optional(),
        departmentId: z.string().uuid().optional(),
        salary: z.number().nonnegative().optional(),
        employmentStatus: z.enum(['active', 'on_leave', 'suspended', 'terminated']).optional(),
      })
      .parse(req.body);
    const upd = await query(
      `UPDATE employees SET
         full_name = COALESCE($1, full_name),
         phone = COALESCE($2, phone),
         department_id = COALESCE($3, department_id),
         salary = COALESCE($4, salary),
         employment_status = COALESCE($5, employment_status)
       WHERE id = $6 RETURNING *`,
      [
        body.fullName ?? null,
        body.phone ?? null,
        body.departmentId ?? null,
        body.salary ?? null,
        body.employmentStatus ?? null,
        req.params.id,
      ]
    );
    if (!upd.rows[0]) throw new NotFoundError('Employee not found');
    res.json({ success: true, data: upd.rows[0] });
  })
);

// Shifts, Attendance & Leave
router.get(
  '/attendance',
  requireAuth,
  requirePermission('employees:read'),
  asyncHandler(async (req, res) => {
    const date = String(req.query.date || new Date().toISOString().slice(0, 10));
    const [attendance, shifts, leaves] = await Promise.all([
      query(
        `SELECT a.*, e.full_name, e.employee_code, d.name AS department_name, s.name AS shift_name
         FROM attendance a
         JOIN employees e ON e.id = a.employee_id
         JOIN departments d ON d.id = e.department_id
         LEFT JOIN shifts s ON s.id = a.shift_id
         WHERE a.attendance_date = $1::date
         ORDER BY e.employee_code`,
        [date]
      ),
      query('SELECT * FROM shifts ORDER BY start_time'),
      query(
        `SELECT lr.*, e.full_name, e.employee_code
         FROM leave_requests lr JOIN employees e ON e.id = lr.employee_id
         ORDER BY lr.created_at DESC LIMIT 50`
      ),
    ]);
    res.json({ success: true, data: { date, attendance: attendance.rows, shifts: shifts.rows, leaves: leaves.rows } });
  })
);

router.post(
  '/attendance',
  requireAuth,
  requirePermission('employees:write'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        employeeId: z.string().uuid(),
        attendanceDate: z.string(),
        status: z.enum(['present', 'late', 'absent', 'half_day', 'on_leave']),
        hoursWorked: z.number().min(0).max(24).default(8),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const row = await query(
      `INSERT INTO attendance (hotel_id, employee_id, attendance_date, clock_in, status, hours_worked, notes)
       VALUES ($1,$2,$3::date,NOW(),$4,$5,$6)
       ON CONFLICT (employee_id, attendance_date) DO UPDATE SET status = $4, hours_worked = $5, notes = $6
       RETURNING *`,
      [req.user!.hotelId, body.employeeId, body.attendanceDate, body.status, body.hoursWorked, body.notes || null]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.post(
  '/attendance/leaves',
  requireAuth,
  requirePermission('employees:read'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        employeeId: z.string().uuid(),
        leaveType: z.enum(['annual', 'sick', 'emergency', 'unpaid', 'maternity', 'paternity']),
        startDate: z.string(),
        endDate: z.string(),
        daysCount: z.number().int().positive(),
        reason: z.string().min(3),
      })
      .parse(req.body);

    const row = await query(
      `INSERT INTO leave_requests (hotel_id, employee_id, leave_type, start_date, end_date, days_count, reason)
       VALUES ($1,$2,$3,$4::date,$5::date,$6,$7) RETURNING *`,
      [req.user!.hotelId, body.employeeId, body.leaveType, body.startDate, body.endDate, body.daysCount, body.reason]
    );
    res.status(201).json({ success: true, data: row.rows[0] });
  })
);

router.patch(
  '/attendance/leaves/:id',
  requireAuth,
  requirePermission('employees:write'),
  asyncHandler(async (req, res) => {
    const { status } = z.object({ status: z.enum(['approved', 'rejected']) }).parse(req.body);
    const upd = await query(
      `UPDATE leave_requests SET status = $1, approved_by = $2, approved_at = NOW() WHERE id = $3 RETURNING *`,
      [status, req.user!.id, req.params.id]
    );
    if (!upd.rows[0]) throw new NotFoundError('Leave request not found');
    res.json({ success: true, data: upd.rows[0] });
  })
);

// Payroll
router.get(
  '/payroll',
  requireAuth,
  requirePermission('payroll:manage'),
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT pr.*, e.full_name, e.employee_code, d.name AS department_name
       FROM payroll_records pr
       JOIN employees e ON e.id = pr.employee_id
       JOIN departments d ON d.id = e.department_id
       ORDER BY pr.pay_period_end DESC, e.employee_code`
    );
    res.json({ success: true, data: rows.rows });
  })
);

router.post(
  '/payroll/generate',
  requireAuth,
  requirePermission('payroll:manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        payPeriodStart: z.string(),
        payPeriodEnd: z.string(),
        allowances: z.number().min(0).default(200),
        taxPercent: z.number().min(0).max(50).default(12),
      })
      .parse(req.body);

    const created = await withTransaction(async (tx) => {
      const emps = await tx.query<{ id: string; salary: string }>(
        `SELECT id, salary FROM employees WHERE hotel_id = $1 AND employment_status = 'active'`,
        [req.user!.hotelId]
      );
      const records = [];
      for (const emp of emps.rows) {
        const exists = await tx.query(
          `SELECT id FROM payroll_records WHERE employee_id = $1 AND pay_period_start = $2::date AND pay_period_end = $3::date`,
          [emp.id, body.payPeriodStart, body.payPeriodEnd]
        );
        if (exists.rows[0]) continue;
        const base = Number(emp.salary);
        const tax = Math.round(((base + body.allowances) * body.taxPercent) / 100 * 100) / 100;
        const net = Math.round((base + body.allowances - tax) * 100) / 100;
        const ins = await tx.query(
          `INSERT INTO payroll_records (hotel_id, employee_id, pay_period_start, pay_period_end, base_salary, allowances, tax_withheld, net_salary, status, created_by)
           VALUES ($1,$2,$3::date,$4::date,$5,$6,$7,$8,'draft',$9) RETURNING *`,
          [req.user!.hotelId, emp.id, body.payPeriodStart, body.payPeriodEnd, base, body.allowances, tax, net, req.user!.id]
        );
        records.push(ins.rows[0]);
      }
      if (records.length === 0) {
        throw new ConflictError('Payroll already generated for this pay period');
      }
      return records;
    });

    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/payroll/:id/pay',
  requireAuth,
  requirePermission('payroll:manage'),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const prRes = await tx.query<{ id: string; hotel_id: string; net_salary: string; status: string; employee_id: string }>(
        'SELECT * FROM payroll_records WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );
      const pr = prRes.rows[0];
      if (!pr) throw new NotFoundError('Payroll record not found');
      if (pr.status === 'paid') return pr;

      const catRes = await tx.query<{ id: string }>(
        `SELECT id FROM expense_categories WHERE hotel_id = $1 AND code = 'PAYROLL' LIMIT 1`,
        [pr.hotel_id]
      );
      let expId: string | null = null;
      if (catRes.rows[0]) {
        const expNo = `EXP-PAY-${Date.now().toString().slice(-6)}`;
        const expRes = await tx.query<{ id: string }>(
          `INSERT INTO expenses (hotel_id, expense_number, category_id, title, amount, status, submitted_by, approved_by, approved_at, reference_type, reference_id)
           VALUES ($1,$2,$3,'Employee Salary Disbursement',$4,'paid',$5,$5,NOW(),'payroll',$6) RETURNING id`,
          [pr.hotel_id, expNo, catRes.rows[0].id, pr.net_salary, req.user!.id, pr.id]
        );
        expId = expRes.rows[0].id;
      }

      const upd = await tx.query(
        `UPDATE payroll_records SET status = 'paid', payment_date = CURRENT_DATE, expense_id = $1 WHERE id = $2 RETURNING *`,
        [expId, pr.id]
      );
      return upd.rows[0];
    });
    res.json({ success: true, data: updated });
  })
);

export default router;
