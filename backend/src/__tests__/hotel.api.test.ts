import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { closeDatabase, query, resetEmbeddedDatabaseForTest } from '../db/pool.js';
import { seedDatabase } from '../db/seed.js';

const app = createApp();

let adminToken = '';
let receptionistToken = '';
let kitchenToken = '';
let waiterToken = '';
let housekeepingToken = '';
let accountantToken = '';
let guestToken = '';
let standardRoomTypeId = '';
let specificRoomId = '';
let testReservationId = '';
let testInvoiceId = '';

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  await resetEmbeddedDatabaseForTest();
  await seedDatabase();

  const loginRole = async (roleSlug: string) => {
    const res = await request(app).post('/api/auth/demo-login').send({ roleSlug });
    expect(res.status).toBe(200);
    return res.body.data.token as string;
  };

  adminToken = await loginRole('super_admin');
  receptionistToken = await loginRole('receptionist');
  kitchenToken = await loginRole('kitchen_staff');
  waiterToken = await loginRole('waiter');
  housekeepingToken = await loginRole('housekeeping_staff');
  accountantToken = await loginRole('accountant');
  guestToken = await loginRole('guest');

  const rtRes = await query<{ id: string }>(`SELECT id FROM room_types WHERE slug = 'standard' LIMIT 1`);
  standardRoomTypeId = rtRes.rows[0].id;

  const rmRes = await query<{ id: string }>(
    `SELECT id FROM rooms WHERE status = 'available' AND room_type_id = $1 LIMIT 1`,
    [standardRoomTypeId]
  );
  specificRoomId = rmRes.rows[0].id;
});

afterAll(async () => {
  await closeDatabase();
});

describe('Grand Horizon Hotel Management System — Full-Stack API Integration Tests', () => {
  it('1. Registers and authenticates a new guest account', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Evelyn Vance',
      email: 'evelyn.test@example.com',
      password: 'LuxuryPassword123!',
      phone: '+41 22 555 0199',
      country: 'Switzerland',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.token).toBeTruthy();
    expect(reg.body.data.user.roles).toContain('guest');

    const login = await request(app).post('/api/auth/login').send({
      email: 'evelyn.test@example.com',
      password: 'LuxuryPassword123!',
    });
    expect(login.status).toBe(200);
    expect(login.body.data.user.email).toBe('evelyn.test@example.com');
  });

  it('2. Strictly enforces RBAC permissions on backend endpoints', async () => {
    // Kitchen staff CANNOT view financial P&L reports or manage roles
    const kFin = await request(app)
      .get('/api/reports/financial')
      .set('Authorization', `Bearer ${kitchenToken}`);
    expect(kFin.status).toBe(403);

    const kRoles = await request(app)
      .get('/api/roles')
      .set('Authorization', `Bearer ${kitchenToken}`);
    expect(kRoles.status).toBe(403);

    // Waiter CANNOT approve expenses
    const wExp = await request(app)
      .get('/api/expenses')
      .set('Authorization', `Bearer ${waiterToken}`);
    expect(wExp.status).toBe(403);

    // Guest CANNOT access admin rooms grid
    const gRooms = await request(app)
      .get('/api/rooms')
      .set('Authorization', `Bearer ${guestToken}`);
    expect(gRooms.status).toBe(403);

    // Accountant CAN access financial P&L
    const aFin = await request(app)
      .get('/api/reports/financial')
      .set('Authorization', `Bearer ${accountantToken}`);
    expect(aFin.status).toBe(200);
  });

  it('3. Checks availability and rejects invalid date ranges', async () => {
    const bad = await request(app).get('/api/availability?checkIn=2027-06-10&checkOut=2027-06-08');
    expect(bad.status).toBe(400);

    const good = await request(app).get('/api/availability?checkIn=2027-06-10&checkOut=2027-06-13&adults=2');
    expect(good.status).toBe(200);
    expect(good.body.data.nights).toBe(3);
    expect(good.body.data.categories.length).toBeGreaterThanOrEqual(5);
  });

  it('4. Creates reservation with server-calculated historical snapshot and prevents double booking', async () => {
    const createRes = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        roomTypeId: standardRoomTypeId,
        roomId: specificRoomId,
        checkInDate: '2027-08-01',
        checkOutDate: '2027-08-04',
        adults: 2,
        children: 0,
        source: 'reception',
        advancePaymentAmount: 150,
        advancePaymentMethod: 'credit_card',
        guest: {
          fullName: 'Lord Arthur Pendelton',
          email: 'arthur@example.com',
          phone: '+44 20 7946 0011',
        },
      });
    expect(createRes.status).toBe(201);
    testReservationId = createRes.body.data.reservation.id;
    // Server calculates 3 * 280 = 840 + 12% tax (100.80) = 940.80
    expect(Number(createRes.body.data.reservation.total_amount)).toBeCloseTo(940.8, 2);

    // Attempt overlapping double-booking on the exact same roomId & overlapping dates
    const overlap = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        roomTypeId: standardRoomTypeId,
        roomId: specificRoomId,
        checkInDate: '2027-08-02',
        checkOutDate: '2027-08-05',
        adults: 2,
        children: 0,
        source: 'reception',
        guest: {
          fullName: 'Duplicate Guest',
          email: 'dup@example.com',
          phone: '+44 20 7946 0022',
        },
      });
    expect(overlap.status).toBe(409);
  });

  it('5. Processes Check-In, Room Service charge, Check-Out, PDF Invoice & Housekeeping turnover', async () => {
    // Check in
    const ci = await request(app)
      .post('/api/check-in')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        reservationId: testReservationId,
        idTypeVerified: 'passport',
        idNumber: 'CH99887766',
        earlyCheckIn: true,
        depositCollected: 100,
      });
    expect(ci.status).toBe(201);

    // Post room service request during stay
    const rs = await request(app)
      .post('/api/room-service')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        roomId: specificRoomId,
        reservationId: testReservationId,
        category: 'laundry',
        itemsSummary: 'Express Suit Pressing',
        chargeAmount: 45,
      });
    expect(rs.status).toBe(201);

    // Check out with late check-out fee and partial settlement
    const co = await request(app)
      .post('/api/check-out')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        reservationId: testReservationId,
        lateCheckOut: true,
        paymentAmount: 200,
        paymentMethod: 'credit_card',
      });
    expect(co.status).toBe(200);
    testInvoiceId = co.body.data.invoiceId;
    expect(co.body.data.invoiceNumber).toMatch(/^INV-/);

    // Download generated PDF invoice
    const pdfRes = await request(app)
      .get(`/api/invoices/${testInvoiceId}/pdf`)
      .set('Authorization', `Bearer ${receptionistToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // Verify room is marked cleaning/dirty and CANNOT be forced available until housekeeping completes
    const forceAvail = await request(app)
      .patch(`/api/rooms/${specificRoomId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'available' });
    expect(forceAvail.status).toBe(409);

    // Complete housekeeping workflow
    const hkTask = await query<{ id: string }>(
      `SELECT id FROM housekeeping_tasks WHERE room_id = $1 AND status = 'dirty' LIMIT 1`,
      [specificRoomId]
    );
    expect(hkTask.rows[0]).toBeTruthy();
    const hkDone = await request(app)
      .patch(`/api/housekeeping/${hkTask.rows[0].id}`)
      .set('Authorization', `Bearer ${housekeepingToken}`)
      .send({ status: 'ready' });
    expect(hkDone.status).toBe(200);

    const rmReady = await query<{ status: string }>('SELECT status FROM rooms WHERE id = $1', [specificRoomId]);
    expect(rmReady.rows[0].status).toBe('available');
  });

  it('6. Enforces idempotent partial payments on invoices', async () => {
    const key = 'test-idemp-payment-001';
    const p1 = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        invoiceId: testInvoiceId,
        amount: 50,
        paymentMethod: 'bank_transfer',
        idempotencyKey: key,
      });
    expect(p1.status).toBe(201);
    expect(p1.body.data.duplicate).toBe(false);

    const p2 = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        invoiceId: testInvoiceId,
        amount: 50,
        paymentMethod: 'bank_transfer',
        idempotencyKey: key,
      });
    expect(p2.status).toBe(200);
    expect(p2.body.data.duplicate).toBe(true);
  });

  it('7. Runs POS order -> KDS workflow -> recipe inventory deduction', async () => {
    const dishRes = await query<{ id: string }>(
      `SELECT id FROM food_items WHERE name ILIKE '%Wagyu Tenderloin%' LIMIT 1`
    );
    const dishId = dishRes.rows[0].id;

    const wagyuBefore = await query<{ current_stock: string }>(
      `SELECT current_stock FROM inventory_items WHERE sku = 'SKU-F01'`
    );

    const posOrder = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({
        orderType: 'takeaway',
        priority: 'rush',
        items: [{ foodItemId: dishId, quantity: 2 }],
      });
    expect(posOrder.status).toBe(201);

    const wagyuAfter = await query<{ current_stock: string }>(
      `SELECT current_stock FROM inventory_items WHERE sku = 'SKU-F01'`
    );
    expect(Number(wagyuAfter.rows[0].current_stock)).toBeLessThan(Number(wagyuBefore.rows[0].current_stock));

    const koId = posOrder.body.data.kitchenOrder.id;
    for (const nextStatus of ['accepted', 'preparing', 'ready', 'served']) {
      const kUpd = await request(app)
        .patch(`/api/kitchen/orders/${koId}/status`)
        .set('Authorization', `Bearer ${kitchenToken}`)
        .send({ status: nextStatus });
      expect(kUpd.status).toBe(200);
      expect(kUpd.body.data.status).toBe(nextStatus);
    }
  });

  it('8. Rejects inventory over-issuance and records valid movements', async () => {
    const inv = await query<{ id: string; current_stock: string }>(
      `SELECT id, current_stock FROM inventory_items WHERE sku = 'SKU-B03'`
    );
    const itemId = inv.rows[0].id;
    const stock = Number(inv.rows[0].current_stock);

    const overIssue = await request(app)
      .post(`/api/inventory/${itemId}/movement`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ movementType: 'issue', quantity: stock + 999, reason: 'Invalid over-draw' });
    expect(overIssue.status).toBe(409);

    const validIssue = await request(app)
      .post(`/api/inventory/${itemId}/movement`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ movementType: 'issue', quantity: 5, reason: 'Minibar restock' });
    expect(validIssue.status).toBe(201);
    expect(validIssue.body.data.stockAfter).toBeCloseTo(stock - 5, 2);
  });

  it('9. Computes accurate dashboard KPIs, P&L financial separation, and exports CSV/XLSX', async () => {
    const dash = await request(app)
      .get('/api/reports/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.totalRooms).toBe(50);

    const fin = await request(app)
      .get('/api/reports/financial')
      .set('Authorization', `Bearer ${accountantToken}`);
    expect(fin.status).toBe(200);
    expect(fin.body.data.profitAndLoss.billedRevenue).toBeGreaterThan(0);
    expect(fin.body.data.profitAndLoss.collectedPayments).toBeGreaterThan(0);
    expect(fin.body.data.profitAndLoss.approvedExpenses).toBeGreaterThan(0);

    const csv = await request(app)
      .get('/api/reports/export?type=reservations&format=csv')
      .set('Authorization', `Bearer ${accountantToken}`);
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('Reservation,Guest');

    const xlsx = await request(app)
      .get('/api/reports/export?type=payments&format=xlsx')
      .set('Authorization', `Bearer ${accountantToken}`);
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
  });

  it('10. Authenticates all 18 demo roles and enforces staff vs guest boundaries', async () => {
    const demoRes = await request(app).get('/api/auth/demo-accounts');
    expect(demoRes.status).toBe(200);
    const accounts: Array<{ email: string; role_slug: string }> = demoRes.body.data;
    expect(accounts.length).toBe(18);

    for (const acc of accounts) {
      const loginRes = await request(app).post('/api/auth/login').send({
        email: acc.email,
        password: 'HorizonDemo2026!',
      });
      expect(loginRes.status).toBe(200);
      const token = loginRes.body.data.token as string;
      expect(token).toBeTruthy();

      const dashRes = await request(app)
        .get('/api/reports/dashboard')
        .set('Authorization', `Bearer ${token}`);
      if (acc.role_slug === 'guest') {
        expect(dashRes.status).toBe(403);
      } else {
        expect(dashRes.status).toBe(200);
      }
    }
  });

  it('11. Verifies >= 5 realistic records across all operational modules', async () => {
    const endpointsToCheck: Array<[string, (data: any) => number]> = [
      ['/api/room-types', (d) => d.length],
      ['/api/rooms', (d) => d.length],
      ['/api/guests', (d) => d.length],
      ['/api/reservations', (d) => d.length],
      ['/api/restaurants', (d) => d.length],
      ['/api/menu', (d) => d.items.length],
      ['/api/tables', (d) => d.length],
      ['/api/orders', (d) => d.length],
      ['/api/kitchen/orders', (d) => d.length],
      ['/api/housekeeping', (d) => d.length],
      ['/api/maintenance', (d) => d.length],
      ['/api/employees', (d) => d.length],
      ['/api/departments', (d) => d.length],
      ['/api/attendance', (d) => d.shifts.length],
      ['/api/inventory', (d) => d.items.length],
      ['/api/suppliers', (d) => d.length],
      ['/api/invoices', (d) => d.length],
      ['/api/payments', (d) => d.length],
      ['/api/expenses', (d) => d.expenses.length],
      ['/api/spa/services', (d) => d.length],
      ['/api/spa/appointments', (d) => d.length],
      ['/api/events', (d) => d.bookings.length],
      ['/api/reviews', (d) => d.length],
      ['/api/notifications', (d) => d.length],
    ];

    for (const [ep, countFn] of endpointsToCheck) {
      const res = await request(app).get(ep).set('Authorization', `Bearer ${adminToken}`);
      expect(res.status, `${ep} failed`).toBe(200);
      expect(countFn(res.body.data), `${ep} has < 5 records`).toBeGreaterThanOrEqual(5);
    }
  });

  it('12. Supports room update, manual invoice creation, tech assignment, and moderation CRUD', async () => {
    const updRoom = await request(app)
      .put(`/api/rooms/${specificRoomId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ wing: 'Royal Garden Wing', notes: 'Audited suite setup' });
    expect(updRoom.status).toBe(200);
    expect(updRoom.body.data.wing).toBe('Royal Garden Wing');

    const guestsRes = await request(app).get('/api/guests').set('Authorization', `Bearer ${adminToken}`);
    const firstGuestId = guestsRes.body.data[0].id;
    const invRes = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        guestId: firstGuestId,
        items: [{ description: 'Private Limo Charter', category: 'service', quantity: 1, unitPrice: 250 }],
      });
    expect(invRes.status).toBe(201);
    expect(Number(invRes.body.data.total_amount)).toBeCloseTo(280, 2);

    const maintRes = await request(app).get('/api/maintenance').set('Authorization', `Bearer ${adminToken}`);
    const empRes = await request(app).get('/api/employees').set('Authorization', `Bearer ${adminToken}`);
    const mAssign = await request(app)
      .patch(`/api/maintenance/${maintRes.body.data[0].id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTechnicianId: empRes.body.data[0].id, status: 'assigned' });
    expect(mAssign.status).toBe(200);

    const revRes = await request(app).get('/api/reviews').set('Authorization', `Bearer ${adminToken}`);
    const revPatch = await request(app)
      .patch(`/api/reviews/${revRes.body.data[0].id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isFeatured: true });
    expect(revPatch.status).toBe(200);
    expect(revPatch.body.data.is_featured).toBe(true);
  });
});
