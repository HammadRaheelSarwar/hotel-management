import bcrypt from 'bcryptjs';
import { getDb, withTransaction } from './pool.js';
import { runMigrations } from './migrate.js';
import { ALL_PERMISSIONS, ROLE_DEFINITIONS } from '../config/rbac.js';
import { encryptSensitive } from '../utils/crypto.js';

function addDays(base: Date, days: number): string {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function seedDatabase(options: { force?: boolean } = {}): Promise<{ seeded: boolean; summary: Record<string, number> }> {
  await runMigrations();
  const db = await getDb();

  const counts = await db.query<{
    hotels_count: number;
    restaurants_count: number;
    items_count: number;
    rooms_count: number;
    reservations_count: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM hotels) AS hotels_count,
       (SELECT COUNT(*)::int FROM restaurants) AS restaurants_count,
       (SELECT COUNT(*)::int FROM food_items) AS items_count,
       (SELECT COUNT(*)::int FROM rooms) AS rooms_count,
       (SELECT COUNT(*)::int FROM reservations) AS reservations_count`
  );
  const c = counts.rows[0];
  if (
    !options.force &&
    c &&
    c.hotels_count > 0 &&
    c.restaurants_count > 0 &&
    c.items_count > 0 &&
    c.rooms_count > 0 &&
    c.reservations_count > 0
  ) {
    return { seeded: false, summary: {} };
  }
  if (options.force || (c && (c.hotels_count > 0 || c.items_count > 0 || c.rooms_count > 0))) {
    await db.exec('TRUNCATE TABLE hotels, roles, permissions, amenities CASCADE');
  }

  const passwordHash = await bcrypt.hash('HorizonDemo2026!', 10);
  const today = new Date();
  const todayStr = addDays(today, 0);

  return withTransaction(async (tx) => {
    // 1. Hotel & Settings
    const hotelRes = await tx.query<{ id: string }>(
      `INSERT INTO hotels (
        name, slug, tagline, description, email, phone, address, city, country,
        postal_code, latitude, longitude, star_rating, currency, timezone,
        check_in_time, check_out_time, hero_image_url
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 5, 'USD', 'UTC',
        '15:00:00', '12:00:00', '/images/hero-suite.jpg'
      ) RETURNING id`,
      [
        'Grand Horizon Luxury Hotel',
        'grand-horizon',
        'Architectural Serenity & Timeless Hospitality',
        'Set amidst sculpted limestone terraces and warm walnut interiors, Grand Horizon Luxury Hotel pairs European discretion with bespoke residential suites, Michelin-caliber dining, and a restorative thermal sanctuary.',
        'concierge@grandhorizonhotel.com',
        '+41 22 819 4000',
        '480 Avenue des Nations, Lakeview Terrace',
        'Geneva',
        'Switzerland',
        '1202',
        46.2044,
        6.1432,
      ]
    );
    const hotelId = hotelRes.rows[0].id;

    await tx.query(
      `INSERT INTO hotel_settings (
        hotel_id, tax_rate, service_charge_rate, early_check_in_fee, late_check_out_fee,
        cancellation_window_hours, deposit_percentage, allow_online_booking, allow_room_service,
        email_notifications_enabled, payment_provider, map_embed_config
      ) VALUES ($1, 12.00, 5.00, 75.00, 95.00, 48, 25.00, true, true, true, 'mock_sandbox', $2)`,
      [
        hotelId,
        JSON.stringify({ lat: 46.2044, lng: 6.1432, zoom: 15, label: 'Grand Horizon Luxury Hotel' }),
      ]
    );

    // 2. Permissions & Roles
    const permMap = new Map<string, string>();
    for (const perm of ALL_PERMISSIONS) {
      const res = await tx.query<{ id: string }>(
        `INSERT INTO permissions (code, module, name) VALUES ($1, $2, $3) RETURNING id`,
        [perm.code, perm.module, perm.name]
      );
      permMap.set(perm.code, res.rows[0].id);
    }

    const roleMap = new Map<string, string>();
    for (const role of ROLE_DEFINITIONS) {
      const rRes = await tx.query<{ id: string }>(
        `INSERT INTO roles (name, slug, description, is_system) VALUES ($1, $2, $3, true) RETURNING id`,
        [role.name, role.slug, role.description]
      );
      const roleId = rRes.rows[0].id;
      roleMap.set(role.slug, roleId);
      for (const permCode of role.permissions) {
        const pid = permMap.get(permCode);
        if (pid) {
          await tx.query(
            `INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2)`,
            [roleId, pid]
          );
        }
      }
    }

    // 3. Seeded Demo Accounts for All 18 Roles
    const demoUsers = [
      { name: 'Alexander Sterling', email: 'admin@grandhorizonhotel.com', role: 'super_admin', phone: '+41 22 819 4001' },
      { name: 'Victoria Montclair', email: 'owner@grandhorizonhotel.com', role: 'hotel_owner', phone: '+41 22 819 4002' },
      { name: 'Julian Vance', email: 'manager@grandhorizonhotel.com', role: 'hotel_manager', phone: '+41 22 819 4003' },
      { name: 'Claire Beaumont', email: 'reception@grandhorizonhotel.com', role: 'receptionist', phone: '+41 22 819 4004' },
      { name: 'Marcus Delacroix', email: 'frontdesk@grandhorizonhotel.com', role: 'front_desk_supervisor', phone: '+41 22 819 4005' },
      { name: 'Chef Laurent Moreau', email: 'restaurant@grandhorizonhotel.com', role: 'restaurant_manager', phone: '+41 22 819 4006' },
      { name: 'Mateo Alvarez', email: 'waiter@grandhorizonhotel.com', role: 'waiter', phone: '+41 22 819 4007' },
      { name: 'Elena Rostova', email: 'cashier@grandhorizonhotel.com', role: 'cashier', phone: '+41 22 819 4008' },
      { name: 'Chef Tariq Mahmood', email: 'kitchenmgr@grandhorizonhotel.com', role: 'kitchen_manager', phone: '+41 22 819 4009' },
      { name: 'Sous Chef Lucas Weber', email: 'kitchen@grandhorizonhotel.com', role: 'kitchen_staff', phone: '+41 22 819 4010' },
      { name: 'Sofia Lindqvist', email: 'housekeepingmgr@grandhorizonhotel.com', role: 'housekeeping_manager', phone: '+41 22 819 4011' },
      { name: 'Amira Hassan', email: 'housekeeping@grandhorizonhotel.com', role: 'housekeeping_staff', phone: '+41 22 819 4012' },
      { name: 'Henrik Meyer', email: 'accountant@grandhorizonhotel.com', role: 'accountant', phone: '+41 22 819 4013' },
      { name: 'Nadia Al-Mansoor', email: 'hr@grandhorizonhotel.com', role: 'hr_manager', phone: '+41 22 819 4014' },
      { name: 'Daniel Koster', email: 'inventory@grandhorizonhotel.com', role: 'inventory_manager', phone: '+41 22 819 4015' },
      { name: 'Thomas Novak', email: 'maintenance@grandhorizonhotel.com', role: 'maintenance_staff', phone: '+41 22 819 4016' },
      { name: 'Isabelle Chen', email: 'spa@grandhorizonhotel.com', role: 'spa_manager', phone: '+41 22 819 4017' },
      { name: 'Sophia Kensington', email: 'guest@grandhorizonhotel.com', role: 'guest', phone: '+44 7700 900123' },
    ];

    const userIdByRole = new Map<string, string>();
    for (const u of demoUsers) {
      const pRes = await tx.query<{ id: string }>(
        `INSERT INTO profiles (full_name, email, password_hash, phone, default_hotel_id, email_verified, is_active)
         VALUES ($1, $2, $3, $4, $5, true, true) RETURNING id`,
        [u.name, u.email, passwordHash, u.phone, hotelId]
      );
      const pid = pRes.rows[0].id;
      userIdByRole.set(u.role, pid);
      const rid = roleMap.get(u.role)!;
      await tx.query(
        `INSERT INTO user_roles (user_id, role_id, hotel_id) VALUES ($1, $2, $3)`,
        [pid, rid, hotelId]
      );
    }

    const adminUserId = userIdByRole.get('super_admin')!;

    // 4. Tax Rates & Expense Categories
    const taxRoom = await tx.query<{ id: string }>(
      `INSERT INTO tax_rates (hotel_id, name, code, rate_percentage, applies_to, is_default)
       VALUES ($1, 'Hospitality VAT', 'HOTEL-VAT-12', 12.00, 'rooms', true) RETURNING id`,
      [hotelId]
    );
    const taxDining = await tx.query<{ id: string }>(
      `INSERT INTO tax_rates (hotel_id, name, code, rate_percentage, applies_to, is_default)
       VALUES ($1, 'Culinary Service Tax', 'DINING-TAX-8', 8.00, 'restaurant', false) RETURNING id`,
      [hotelId]
    );
    await tx.query(
      `INSERT INTO tax_rates (hotel_id, name, code, rate_percentage, applies_to, is_default)
       VALUES
       ($1, 'Thermal Spa Wellness Levy', 'SPA-TAX-75', 7.50, 'spa', false),
       ($1, 'Banquet & Events Tax', 'EVENT-TAX-10', 10.00, 'events', false),
       ($1, 'City Tourism Heritage Levy', 'CITY-LEVY-35', 3.50, 'all', false)`,
      [hotelId]
    );
    void taxRoom;
    const diningTaxId = taxDining.rows[0].id;

    const expCats = [
      ['Payroll & Salaries', 'PAYROLL'],
      ['Food & Beverage Procurement', 'FNB_PURCHASES'],
      ['Utilities & Energy', 'UTILITIES'],
      ['Building Maintenance', 'MAINTENANCE'],
      ['Marketing & Brand', 'MARKETING'],
      ['Guest & Room Supplies', 'SUPPLIES'],
      ['Operational Overheads', 'OPERATIONS'],
    ];
    const expCatMap = new Map<string, string>();
    for (const [name, code] of expCats) {
      const res = await tx.query<{ id: string }>(
        `INSERT INTO expense_categories (hotel_id, name, code) VALUES ($1, $2, $3) RETURNING id`,
        [hotelId, name, code]
      );
      expCatMap.set(code, res.rows[0].id);
    }

    // 5. Amenities, 6 Room Types & 50 Rooms
    const amenityList = [
      ['High-Speed Fiber Wi-Fi', 'wifi', 'wifi', 'technology'],
      ['Italian Marble Rain Shower', 'rain-shower', 'bath', 'bath'],
      ['Nespresso & Artisanal Tea Bar', 'espresso-bar', 'coffee', 'dining'],
      ['Private Heated Balcony', 'private-balcony', 'sun', 'view'],
      ['24/7 Butler & Concierge', 'butler-service', 'bell', 'service'],
      ['Bang & Olufsen Acoustic Suite', 'bo-audio', 'music', 'technology'],
      ['Walk-In Cedar Dressing Room', 'walk-in-closet', 'sparkles', 'comfort'],
      ['Deep Soaking Limestone Tub', 'soaking-tub', 'droplets', 'bath'],
      ['In-Suite Fireplace Salon', 'fireplace', 'flame', 'comfort'],
      ['Automated Blackout Drapery', 'smart-drapery', 'moon', 'technology'],
    ];
    const amenityMap = new Map<string, string>();
    for (const [name, slug, icon, cat] of amenityList) {
      const aRes = await tx.query<{ id: string }>(
        `INSERT INTO amenities (name, slug, icon, category) VALUES ($1, $2, $3, $4) RETURNING id`,
        [name, slug, icon, cat]
      );
      amenityMap.set(slug, aRes.rows[0].id);
    }

    const roomTypeConfigs = [
      {
        name: 'Standard',
        slug: 'standard',
        short: 'Tailored sanctuary of warm walnut, crisp Belgian linens, and courtyard calm.',
        desc: 'Designed for effortless rest, our Standard King rooms feature hand-oiled walnut millwork, sound-insulated stone walls, Egyptian cotton bedding, and an Italian travertine bathroom with rain shower.',
        price: 280,
        extraAdult: 55,
        extraChild: 25,
        adults: 2,
        children: 1,
        bed: '1 King Bed',
        sqm: 36,
        count: 12,
        floorStart: 1,
        roomPrefix: 100,
        featured: false,
        image: '/images/room-standard.jpg',
        amenities: ['wifi', 'rain-shower', 'espresso-bar', 'smart-drapery'],
      },
      {
        name: 'Deluxe',
        slug: 'deluxe',
        short: 'Generous salon seating, espresso bar, and panoramic garden terrace light.',
        desc: 'Our Deluxe rooms expand into a tranquil reading parlor dressed in cream boucle and brushed brass, overlooking manicured cypress gardens with bespoke evening turndown service.',
        price: 390,
        extraAdult: 65,
        extraChild: 30,
        adults: 2,
        children: 2,
        bed: '1 King or 2 Queen Beds',
        sqm: 48,
        count: 12,
        floorStart: 2,
        roomPrefix: 200,
        featured: true,
        image: '/images/room-deluxe.jpg',
        amenities: ['wifi', 'rain-shower', 'espresso-bar', 'private-balcony', 'smart-drapery'],
      },
      {
        name: 'Superior',
        slug: 'superior',
        short: 'Elevated corner residences bathed in golden twilight across private loggias.',
        desc: 'Commanding open terrace views, Superior rooms balance dark architectural timber with soft ivory linen, a deep soaking limestone tub, and curated acoustic ambiance.',
        price: 480,
        extraAdult: 75,
        extraChild: 35,
        adults: 3,
        children: 2,
        bed: '1 King Bed + Daybed',
        sqm: 56,
        count: 10,
        floorStart: 3,
        roomPrefix: 300,
        featured: true,
        image: '/images/room-superior.jpg',
        amenities: ['wifi', 'rain-shower', 'espresso-bar', 'private-balcony', 'soaking-tub', 'bo-audio'],
      },
      {
        name: 'Executive',
        slug: 'executive',
        short: 'Sculptural study salon, dark stone hearth, and privileged lounge access.',
        desc: 'Crafted for discerning executives and extended stays, offering a sculptural walnut writing atelier, separate lounge seating, complimentary thermal spa access, and priority chauffeur transfers.',
        price: 650,
        extraAdult: 90,
        extraChild: 45,
        adults: 3,
        children: 2,
        bed: '1 Super King Bed',
        sqm: 68,
        count: 8,
        floorStart: 4,
        roomPrefix: 400,
        featured: true,
        image: '/images/room-executive.jpg',
        amenities: ['wifi', 'rain-shower', 'espresso-bar', 'private-balcony', 'soaking-tub', 'bo-audio', 'walk-in-closet'],
      },
      {
        name: 'Junior Suite',
        slug: 'junior-suite',
        short: 'Open-plan limestone parlor, walk-in cedar dressing suite, and dedicated concierge.',
        desc: 'An architectural masterpiece combining an intimate dining parlor, oversized limestone soaking bath, walk-in dressing sanctuary, and champagne welcome on arrival.',
        price: 920,
        extraAdult: 110,
        extraChild: 55,
        adults: 3,
        children: 2,
        bed: '1 Super King Bed',
        sqm: 88,
        count: 5,
        floorStart: 5,
        roomPrefix: 500,
        featured: true,
        image: '/images/room-junior-suite.jpg',
        amenities: ['wifi', 'rain-shower', 'espresso-bar', 'private-balcony', 'soaking-tub', 'bo-audio', 'walk-in-closet', 'butler-service'],
      },
      {
        name: 'Presidential Suite',
        slug: 'presidential-suite',
        short: 'Private sky residence with hearth salon, formal dining room, and 24/7 private butler.',
        desc: 'Occupying the crown of Grand Horizon, the Presidential Suite spans a formal eight-seat dining salon, stone fireplace gallery, private terrace, spa treatment room, and dedicated personal butler.',
        price: 2400,
        extraAdult: 150,
        extraChild: 75,
        adults: 4,
        children: 3,
        bed: '2 King Bedrooms',
        sqm: 195,
        count: 3,
        floorStart: 6,
        roomPrefix: 600,
        featured: true,
        image: '/images/presidential-suite.jpg',
        amenities: ['wifi', 'rain-shower', 'espresso-bar', 'private-balcony', 'soaking-tub', 'bo-audio', 'walk-in-closet', 'butler-service', 'fireplace', 'smart-drapery'],
      },
    ];

    const roomTypeIds: Array<{ id: string; slug: string; price: number; extraAdult: number; extraChild: number }> = [];
    const allRooms: Array<{ id: string; roomTypeId: string; roomNumber: string; price: number; extraAdult: number; extraChild: number }> = [];

    for (let idx = 0; idx < roomTypeConfigs.length; idx++) {
      const cfg = roomTypeConfigs[idx];
      const rtRes = await tx.query<{ id: string }>(
        `INSERT INTO room_types (
          hotel_id, name, slug, short_description, description, base_price,
          extra_adult_price, extra_child_price, max_adults, max_children,
          bed_configuration, size_sqm, featured, image_url, sort_order
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
        [
          hotelId, cfg.name, cfg.slug, cfg.short, cfg.desc, cfg.price,
          cfg.extraAdult, cfg.extraChild, cfg.adults, cfg.children,
          cfg.bed, cfg.sqm, cfg.featured, cfg.image, idx + 1,
        ]
      );
      const rtId = rtRes.rows[0].id;
      roomTypeIds.push({ id: rtId, slug: cfg.slug, price: cfg.price, extraAdult: cfg.extraAdult, extraChild: cfg.extraChild });

      for (const aSlug of cfg.amenities) {
        const aid = amenityMap.get(aSlug);
        if (aid) {
          await tx.query(`INSERT INTO room_amenities (room_type_id, amenity_id) VALUES ($1, $2)`, [rtId, aid]);
        }
      }

      // Gallery images for each room type
      const extraImg = idx % 2 === 0 ? '/images/hero-suite.jpg' : '/images/hotel-lobby.jpg';
      await tx.query(
        `INSERT INTO room_images (hotel_id, room_type_id, image_url, caption, is_primary, sort_order) VALUES
         ($1, $2, $3, $4, true, 1),
         ($1, $2, $5, $6, false, 2),
         ($1, $2, '/images/spa-sanctuary.jpg', 'Complimentary Thermal Sanctuary Access', false, 3)`,
        [hotelId, rtId, cfg.image, `${cfg.name} Primary Interior`, extraImg, `${cfg.name} Evening Ambiance`]
      );

      for (let r = 1; r <= cfg.count; r++) {
        const roomNo = String(cfg.roomPrefix + r);
        const wing = r % 2 === 0 ? 'Lakeview Wing' : 'Courtyard Wing';
        const roomRes = await tx.query<{ id: string }>(
          `INSERT INTO rooms (hotel_id, room_type_id, room_number, floor, wing, status, housekeeping_status)
           VALUES ($1, $2, $3, $4, $5, 'available', 'ready') RETURNING id`,
          [hotelId, rtId, roomNo, cfg.floorStart, wing]
        );
        allRooms.push({
          id: roomRes.rows[0].id,
          roomTypeId: rtId,
          roomNumber: roomNo,
          price: cfg.price,
          extraAdult: cfg.extraAdult,
          extraChild: cfg.extraChild,
        });
      }
    }

    // Seasonal Rates (5 rules)
    await tx.query(
      `INSERT INTO room_rate_seasons (hotel_id, name, start_date, end_date, multiplier, is_active)
       VALUES
       ($1, 'Alpine Winter Gala Season', $2, $3, 1.200, true),
       ($1, 'Mediterranean Spring Escape', $4, $5, 1.100, true),
       ($1, 'Geneva Lakefront Summer Peak', $6, $7, 1.300, true),
       ($1, 'Autumn Diplomatic Forum Week', $8, $9, 1.250, true),
       ($1, 'Off-Peak Quiet Retreat', $10, $11, 0.900, true)`,
      [
        hotelId,
        addDays(today, 20), addDays(today, 60),
        addDays(today, 90), addDays(today, 140),
        addDays(today, 150), addDays(today, 185),
        addDays(today, 190), addDays(today, 220),
        addDays(today, 280), addDays(today, 330),
      ]
    );

    // 6. Departments, Positions, 25 Employees, Shifts & Attendance
    const deptConfigs = [
      ['Executive Management', 'EXEC'],
      ['Front Office & Concierge', 'FRONT_OFFICE'],
      ['Culinary & Kitchen', 'KITCHEN'],
      ['Food & Beverage Service', 'FNB'],
      ['Housekeeping & Laundry', 'HOUSEKEEPING'],
      ['Finance & Accounting', 'FINANCE'],
      ['Human Resources', 'HR'],
      ['Inventory & Procurement', 'INVENTORY'],
      ['Engineering & Maintenance', 'MAINTENANCE'],
      ['Spa & Wellness', 'SPA'],
    ];
    const deptMap = new Map<string, string>();
    const posMap = new Map<string, string>();
    for (const [name, code] of deptConfigs) {
      const dRes = await tx.query<{ id: string }>(
        `INSERT INTO departments (hotel_id, name, code, description) VALUES ($1, $2, $3, $4) RETURNING id`,
        [hotelId, name, code, `${name} division at Grand Horizon Luxury Hotel`]
      );
      const deptId = dRes.rows[0].id;
      deptMap.set(code, deptId);
      const pRes = await tx.query<{ id: string }>(
        `INSERT INTO positions (hotel_id, department_id, title, base_salary_min, base_salary_max)
         VALUES ($1, $2, $3, 3200, 12500) RETURNING id`,
        [hotelId, deptId, `${name.split('&')[0].trim()} Specialist`]
      );
      posMap.set(code, pRes.rows[0].id);
    }

    const employeeSeeds = [
      ['EMP-001', 'Julian Vance', 'manager@grandhorizonhotel.com', 'EXEC', 12500, userIdByRole.get('hotel_manager')],
      ['EMP-002', 'Claire Beaumont', 'reception@grandhorizonhotel.com', 'FRONT_OFFICE', 4600, userIdByRole.get('receptionist')],
      ['EMP-003', 'Marcus Delacroix', 'frontdesk@grandhorizonhotel.com', 'FRONT_OFFICE', 5800, userIdByRole.get('front_desk_supervisor')],
      ['EMP-004', 'Chef Laurent Moreau', 'restaurant@grandhorizonhotel.com', 'FNB', 8900, userIdByRole.get('restaurant_manager')],
      ['EMP-005', 'Mateo Alvarez', 'waiter@grandhorizonhotel.com', 'FNB', 3400, userIdByRole.get('waiter')],
      ['EMP-006', 'Elena Rostova', 'cashier@grandhorizonhotel.com', 'FNB', 3600, userIdByRole.get('cashier')],
      ['EMP-007', 'Chef Tariq Mahmood', 'kitchenmgr@grandhorizonhotel.com', 'KITCHEN', 8200, userIdByRole.get('kitchen_manager')],
      ['EMP-008', 'Sous Chef Lucas Weber', 'kitchen@grandhorizonhotel.com', 'KITCHEN', 5100, userIdByRole.get('kitchen_staff')],
      ['EMP-009', 'Sofia Lindqvist', 'housekeepingmgr@grandhorizonhotel.com', 'HOUSEKEEPING', 5400, userIdByRole.get('housekeeping_manager')],
      ['EMP-010', 'Amira Hassan', 'housekeeping@grandhorizonhotel.com', 'HOUSEKEEPING', 3100, userIdByRole.get('housekeeping_staff')],
      ['EMP-011', 'Henrik Meyer', 'accountant@grandhorizonhotel.com', 'FINANCE', 7400, userIdByRole.get('accountant')],
      ['EMP-012', 'Nadia Al-Mansoor', 'hr@grandhorizonhotel.com', 'HR', 6800, userIdByRole.get('hr_manager')],
      ['EMP-013', 'Daniel Koster', 'inventory@grandhorizonhotel.com', 'INVENTORY', 5200, userIdByRole.get('inventory_manager')],
      ['EMP-014', 'Thomas Novak', 'maintenance@grandhorizonhotel.com', 'MAINTENANCE', 4400, userIdByRole.get('maintenance_staff')],
      ['EMP-015', 'Isabelle Chen', 'spa@grandhorizonhotel.com', 'SPA', 6100, userIdByRole.get('spa_manager')],
      ['EMP-016', 'Camille Laurent', 'camille.laurent@grandhorizonhotel.com', 'FRONT_OFFICE', 4200, null],
      ['EMP-017', 'Rohan Kapoor', 'rohan.kapoor@grandhorizonhotel.com', 'KITCHEN', 4800, null],
      ['EMP-018', 'Amina Diallo', 'amina.diallo@grandhorizonhotel.com', 'HOUSEKEEPING', 3000, null],
      ['EMP-019', 'Leila Haddad', 'leila.haddad@grandhorizonhotel.com', 'HOUSEKEEPING', 3050, null],
      ['EMP-020', 'Sebastian Klein', 'sebastian.klein@grandhorizonhotel.com', 'FNB', 3500, null],
      ['EMP-021', 'Priya Nair', 'priya.nair@grandhorizonhotel.com', 'SPA', 4300, null],
      ['EMP-022', 'Omar Farooq', 'omar.farooq@grandhorizonhotel.com', 'MAINTENANCE', 4100, null],
      ['EMP-023', 'Hannah Fischer', 'hannah.fischer@grandhorizonhotel.com', 'FINANCE', 4900, null],
      ['EMP-024', 'Gabriel Costa', 'gabriel.costa@grandhorizonhotel.com', 'FNB', 3450, null],
      ['EMP-025', 'Zara Qureshi', 'zara.qureshi@grandhorizonhotel.com', 'SPA', 4450, null],
    ] as const;

    const employeeMap = new Map<string, string>();
    const allEmpIds: string[] = [];
    for (const [code, fullName, email, deptCode, salary, profileId] of employeeSeeds) {
      const deptId = deptMap.get(deptCode)!;
      const posId = posMap.get(deptCode)!;
      const eRes = await tx.query<{ id: string }>(
        `INSERT INTO employees (
          hotel_id, profile_id, employee_code, full_name, email, phone, address,
          department_id, position_id, joining_date, salary, employment_status
        ) VALUES ($1, $2, $3, $4, $5, '+41 22 819 4100', 'Geneva, Switzerland', $6, $7, '2024-03-15', $8, 'active')
        RETURNING id`,
        [hotelId, profileId, code, fullName, email, deptId, posId, salary]
      );
      employeeMap.set(code, eRes.rows[0].id);
      allEmpIds.push(eRes.rows[0].id);
    }

    const morningShift = await tx.query<{ id: string }>(
      `INSERT INTO shifts (hotel_id, department_id, name, start_time, end_time) VALUES ($1, $2, 'Morning Shift', '07:00', '15:00') RETURNING id`,
      [hotelId, deptMap.get('FRONT_OFFICE')!]
    );
    const eveningShift = await tx.query<{ id: string }>(
      `INSERT INTO shifts (hotel_id, department_id, name, start_time, end_time) VALUES ($1, $2, 'Evening Shift', '15:00', '23:00') RETURNING id`,
      [hotelId, deptMap.get('FNB')!]
    );
    await tx.query(
      `INSERT INTO shifts (hotel_id, department_id, name, start_time, end_time) VALUES
       ($1, $2, 'Culinary Prep Shift', '06:00', '14:00'),
       ($1, $3, 'Housekeeping Turnover Shift', '08:00', '16:00'),
       ($1, $4, 'Night Audit Shift', '23:00', '07:00')`,
      [hotelId, deptMap.get('KITCHEN')!, deptMap.get('HOUSEKEEPING')!, deptMap.get('FRONT_OFFICE')!]
    );
    for (let i = 0; i < allEmpIds.length; i++) {
      await tx.query(
        `INSERT INTO attendance (hotel_id, employee_id, shift_id, attendance_date, clock_in, status, hours_worked)
         VALUES ($1, $2, $3, $4, NOW() - INTERVAL '4 hours', $5, 8.00)`,
        [
          hotelId,
          allEmpIds[i],
          i % 2 === 0 ? morningShift.rows[0].id : eveningShift.rows[0].id,
          todayStr,
          i === 18 ? 'on_leave' : i % 9 === 0 ? 'late' : 'present',
        ]
      );
    }

    // 6 Leave Requests across pending, approved & rejected
    await tx.query(
      `INSERT INTO leave_requests (hotel_id, employee_id, leave_type, start_date, end_date, days_count, reason, status, approved_by, approved_at)
       VALUES
       ($1, $2, 'annual', $8, $9, 3, 'Family holiday in Lucerne', 'pending', NULL, NULL),
       ($1, $3, 'sick', $10, $11, 2, 'Seasonal recovery leave', 'approved', $7, NOW()),
       ($1, $4, 'annual', $12, $13, 4, 'Autumn culinary workshop travel', 'pending', NULL, NULL),
       ($1, $5, 'emergency', $10, $10, 1, 'Personal family appointment', 'approved', $7, NOW()),
       ($1, $6, 'unpaid', $14, $15, 5, 'Extended travel request during gala peak', 'rejected', $7, NOW()),
       ($1, $16, 'annual', $12, $13, 2, 'Personal wellness retreat', 'pending', NULL, NULL)`,
      [
        hotelId,
        allEmpIds[4], allEmpIds[18], allEmpIds[7], allEmpIds[9], allEmpIds[15],
        adminUserId,
        addDays(today, 5), addDays(today, 7),
        addDays(today, 0), addDays(today, 1),
        addDays(today, 12), addDays(today, 15),
        addDays(today, 22), addDays(today, 26),
        allEmpIds[20],
      ]
    );

    // Payroll records for last month
    const payStart = addDays(today, -30);
    const payEnd = addDays(today, -1);
    for (let i = 0; i < 12; i++) {
      const sal = Number(employeeSeeds[i][4]);
      const allow = 250;
      const tax = Math.round(sal * 0.14 * 100) / 100;
      const net = Math.round((sal + allow - tax) * 100) / 100;
      await tx.query(
        `INSERT INTO payroll_records (hotel_id, employee_id, pay_period_start, pay_period_end, base_salary, allowances, tax_withheld, net_salary, status, payment_date, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'paid', $9, $10)`,
        [hotelId, allEmpIds[i], payStart, payEnd, sal, allow, tax, net, todayStr, adminUserId]
      );
    }

    // 7. 10 Suppliers & 28 Inventory Items (all 7 categories)
    const supplierSeeds = [
      ['Maison Truffes & Prime Meats', 'Jean-Luc Picard', 'orders@maisontruffes.ch', '+41 22 550 1101'],
      ['Alpine Artisanal Dairy & Bakery', 'Clara Brunner', 'supply@alpinedairy.ch', '+41 22 550 1102'],
      ['Lahore Saffron & Spice House', 'Bilal Siddiqui', 'trade@lahoresaffron.com', '+92 42 357 8890'],
      ['Geneva Cellars & Botanicals', 'Olivier Mercier', 'cellars@genevabotanicals.ch', '+41 22 550 1104'],
      ['Luxe Linen & Atelier Textiles', 'Elena Conti', 'sales@luxelinen.it', '+39 02 994 3300'],
      ['Swiss Pure Eco Cleaning', 'Lukas Frei', 'b2b@swisspure.ch', '+41 22 550 1106'],
      ['Acqua Botanica Amenities', 'Sophie Moreau', 'concierge@acquabotanica.fr', '+33 1 426 8800'],
      ['Villeroy Culinary Hardware', 'Martin Richter', 'hospitality@villeroy-supply.de', '+49 89 412 0900'],
      ['Helvetia MEP Engineering Parts', 'Stefan Hofer', 'parts@helvetiamep.ch', '+41 22 550 1109'],
      ['Nordic Seafood & Coastal Co.', 'Freja Holm', 'fresh@nordiccoastal.no', '+47 21 98 4410'],
    ];
    const supplierIds: string[] = [];
    for (const [name, person, email, phone] of supplierSeeds) {
      const sRes = await tx.query<{ id: string }>(
        `INSERT INTO suppliers (hotel_id, name, contact_person, email, phone, address)
         VALUES ($1, $2, $3, $4, $5, 'Commercial Logistics Park, Geneva') RETURNING id`,
        [hotelId, name, person, email, phone]
      );
      supplierIds.push(sRes.rows[0].id);
    }

    const invCats = [
      ['Food Ingredients', 'food-ingredients'],
      ['Beverages', 'beverages'],
      ['Cleaning Products', 'cleaning-products'],
      ['Toiletries', 'toiletries'],
      ['Room Supplies', 'room-supplies'],
      ['Kitchen Equipment', 'kitchen-equipment'],
      ['Maintenance Supplies', 'maintenance-supplies'],
    ];
    const invCatMap = new Map<string, string>();
    for (const [name, slug] of invCats) {
      const cRes = await tx.query<{ id: string }>(
        `INSERT INTO inventory_categories (hotel_id, name, slug) VALUES ($1, $2, $3) RETURNING id`,
        [hotelId, name, slug]
      );
      invCatMap.set(slug, cRes.rows[0].id);
    }

    const invSeeds = [
      ['SKU-F01', 'A5 Wagyu Beef Tenderloin', 'food-ingredients', 0, 'kg', 42, 15, 118.0],
      ['SKU-F02', 'Kashmiri Saffron Strands', 'food-ingredients', 2, 'grams', 180, 60, 14.5],
      ['SKU-F03', 'Aged Basmati Reserve Rice', 'food-ingredients', 2, 'kg', 160, 40, 6.2],
      ['SKU-F04', 'Black Perigord Truffles', 'food-ingredients', 0, 'kg', 3.5, 5.0, 950.0], // low stock!
      ['SKU-F05', 'Norwegian Wild Salmon Fillet', 'food-ingredients', 9, 'kg', 34, 12, 38.0],
      ['SKU-F06', 'Prime Lamb Rack Cuts', 'food-ingredients', 0, 'kg', 28, 12, 42.0],
      ['SKU-F07', 'Valrhona 70% Dark Couverture', 'food-ingredients', 1, 'kg', 19, 8, 34.0],
      ['SKU-F08', 'Organic Brioche & Sourdough Flour', 'food-ingredients', 1, 'kg', 85, 25, 4.5],
      ['SKU-B01', 'Single Estate Arabica Espresso Beans', 'beverages', 3, 'kg', 26, 10, 32.0],
      ['SKU-B02', 'Botanical Saffron Citrus Elixir Base', 'beverages', 3, 'liters', 9, 12, 24.0], // low stock!
      ['SKU-B03', 'Sparkling Alpine Mineral Water (750ml)', 'beverages', 3, 'bottles', 320, 80, 2.8],
      ['SKU-B04', 'Artisanal Matcha & Sencha Leaves', 'beverages', 3, 'kg', 7, 4, 88.0],
      ['SKU-C01', 'Eco Stone & Marble Sanitizer', 'cleaning-products', 5, 'liters', 95, 30, 11.5],
      ['SKU-C02', 'Botanical Linen Softener Concentrate', 'cleaning-products', 5, 'liters', 64, 20, 14.0],
      ['SKU-C03', 'Brass & Wood Polish Emulsion', 'cleaning-products', 5, 'bottles', 12, 15, 16.0], // low stock!
      ['SKU-T01', 'Acqua Botanica Cedarwood Shampoo 50ml', 'toiletries', 6, 'units', 480, 150, 3.2],
      ['SKU-T02', 'Acqua Botanica Bergamot Body Wash 50ml', 'toiletries', 6, 'units', 440, 150, 3.2],
      ['SKU-T03', 'Woven Bamboo Dental & Vanity Kits', 'toiletries', 6, 'sets', 310, 100, 2.4],
      ['SKU-R01', 'Belgian 600TC Ivory King Sheet Set', 'room-supplies', 4, 'sets', 110, 30, 145.0],
      ['SKU-R02', 'Plush Waffle Spa Bathrobes', 'room-supplies', 4, 'units', 88, 25, 68.0],
      ['SKU-R03', 'Velvet Slipper Pairs', 'room-supplies', 4, 'pairs', 240, 80, 6.5],
      ['SKU-K01', 'Hammered Brass Biryani Handi Pots', 'kitchen-equipment', 7, 'units', 18, 6, 95.0],
      ['SKU-K02', 'Cast Iron Charcoal Grill Planks', 'kitchen-equipment', 7, 'units', 24, 8, 52.0],
      ['SKU-M01', 'Smart Thermostat Control Modules', 'maintenance-supplies', 8, 'units', 6, 8, 135.0], // low stock!
      ['SKU-M02', 'Warm 2700K Dimmable LED Filament Bulbs', 'maintenance-supplies', 8, 'units', 140, 40, 7.5],
    ] as const;

    const invItemMap = new Map<string, string>();
    for (const [sku, name, catSlug, supIdx, unit, stock, reorder, cost] of invSeeds) {
      const iRes = await tx.query<{ id: string }>(
        `INSERT INTO inventory_items (
          hotel_id, category_id, supplier_id, sku, name, unit, current_stock, reorder_level, unit_cost, storage_location
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Central Vault B1') RETURNING id`,
        [hotelId, invCatMap.get(catSlug)!, supplierIds[supIdx], sku, name, unit, stock, reorder, cost]
      );
      invItemMap.set(sku, iRes.rows[0].id);
      await tx.query(
        `INSERT INTO inventory_movements (hotel_id, inventory_item_id, movement_type, quantity_delta, stock_before, stock_after, unit_cost, reason, performed_by)
         VALUES ($1, $2, 'receipt', $3, 0, $3, $4, 'Initial opening vault stock', $5)`,
        [hotelId, iRes.rows[0].id, stock, cost, adminUserId]
      );
    }

    // 5 Purchase Orders & Stock Receipts
    const poSeeds = [
      ['PO-2026-001', 0, 'received', -12, -10, 'SKU-F01', 15, 118.0, 'INV-MT-8821'],
      ['PO-2026-002', 2, 'received', -9, -7, 'SKU-F03', 80, 6.2, 'INV-LS-4410'],
      ['PO-2026-003', 3, 'received', -6, -4, 'SKU-B03', 120, 2.8, 'INV-GC-9012'],
      ['PO-2026-004', 5, 'ordered', -2, null, 'SKU-C01', 40, 11.5, null],
      ['PO-2026-005', 8, 'partially_received', -4, null, 'SKU-M01', 10, 135.0, 'INV-HM-2091'],
    ] as const;
    for (let idx = 0; idx < poSeeds.length; idx++) {
      const [poNo, supIdx, poStatus, ordOff, recOff, sku, qty, cost, supInv] = poSeeds[idx];
      const sub = Math.round(qty * cost * 100) / 100;
      const poRes = await tx.query<{ id: string }>(
        `INSERT INTO purchase_orders (
          hotel_id, po_number, supplier_id, status, order_date, expected_date, received_date,
          subtotal, tax_amount, total_amount, supplier_invoice_no, notes, created_by, approved_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$8,$9,$10,$11,$11) RETURNING id`,
        [
          hotelId, poNo, supplierIds[supIdx], poStatus,
          addDays(today, ordOff), addDays(today, ordOff + 3),
          recOff !== null ? addDays(today, recOff) : null,
          sub, supInv, `Scheduled replenishment for ${sku}`, adminUserId,
        ]
      );
      const poId = poRes.rows[0].id;
      const qtyRec = poStatus === 'received' ? qty : poStatus === 'partially_received' ? Math.floor(qty / 2) : 0;
      await tx.query(
        `INSERT INTO purchase_order_items (purchase_order_id, inventory_item_id, quantity_ordered, quantity_received, unit_cost, total_cost)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [poId, invItemMap.get(sku)!, qty, qtyRec, cost, sub]
      );
      if (qtyRec > 0) {
        await tx.query(
          `INSERT INTO stock_receipts (hotel_id, purchase_order_id, receipt_number, received_by, notes)
           VALUES ($1,$2,$3,$4,$5)`,
          [hotelId, poId, `GRN-2026-00${idx + 1}`, adminUserId, `Verified delivery for ${poNo}`]
        );
      }
    }
    await tx.query(
      `INSERT INTO stock_receipts (hotel_id, purchase_order_id, receipt_number, received_by, notes)
       SELECT $1, id, 'GRN-2026-004', $2, 'Initial partial vault intake'
       FROM purchase_orders WHERE po_number = 'PO-2026-004'`,
      [hotelId, adminUserId]
    );

    // 8. 2 Restaurants, 20 Tables, 11 Food Categories, 60 Food Menu Items
    const rest1 = await tx.query<{ id: string }>(
      `INSERT INTO restaurants (hotel_id, name, slug, cuisine_type, description, opening_hours, location, capacity, image_url)
       VALUES ($1, 'L''Horizon Signature Dining', 'lhorizon-signature', 'Contemporary Continental & Royal Grill',
       'Candlelit fine dining celebrating heritage cuts, alpine botanicals, and Grand Horizon cellar vintages.',
       '07:00 – 23:30 Daily', 'Ground Level Courtyard Wing', 84, '/images/restaurant-interior.jpg') RETURNING id`,
      [hotelId]
    );
    const rest2 = await tx.query<{ id: string }>(
      `INSERT INTO restaurants (hotel_id, name, slug, cuisine_type, description, opening_hours, location, capacity, image_url)
       VALUES ($1, 'The Brass Courtyard & Hearth', 'brass-courtyard', 'Royal Pakistani, Charcoal BBQ & Artisanal Lounge',
       'Live charcoal tandoor theater, slow-cooked saffron handis, and botanical elixirs beneath limestone arches.',
       '12:00 – 01:00 Daily', 'Terrace Pavilion', 64, '/images/restaurant-lounge.jpg') RETURNING id`,
      [hotelId]
    );
    await tx.query(
      `INSERT INTO restaurants (hotel_id, name, slug, cuisine_type, description, opening_hours, location, capacity, image_url)
       VALUES
       ($1, 'Le Cellier Tasting Salon', 'le-cellier-salon', 'Chef Degustation & Artisanal Pairings', 'Intimate subterranean stone vault hosting five-course seasonal tasting journeys.', '18:00 – 23:30 Tue–Sun', 'Lower Limestone Vault', 24, '/images/restaurant-interior.jpg'),
       ($1, 'Veranda Poolside Bistro', 'veranda-poolside', 'Mediterranean Light Fare & Crudo', 'Sun-drenched lakeside terrace offering chilled seafood, crisp salads, and cold-pressed elixirs.', '10:00 – 20:00 Daily', 'Thermal Pool Deck', 42, '/images/pool-thermal.jpg'),
       ($1, 'Observatory Sky Lounge', 'observatory-sky', 'Artisanal Patisserie & Evening Mixology', 'Panoramic sixth-floor lounge presenting Valrhona pastries, single-estate espresso, and evening small plates.', '14:00 – 01:30 Daily', 'Penthouse Level 6', 48, '/images/restaurant-lounge.jpg')`,
      [hotelId]
    );
    const rest1Id = rest1.rows[0].id;
    const rest2Id = rest2.rows[0].id;

    const tableIds: string[] = [];
    for (let t = 1; t <= 12; t++) {
      const tRes = await tx.query<{ id: string }>(
        `INSERT INTO restaurant_tables (hotel_id, restaurant_id, table_number, capacity, location, status)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          hotelId,
          rest1Id,
          `T-${String(t).padStart(2, '0')}`,
          t <= 4 ? 2 : t <= 9 ? 4 : 6,
          t <= 6 ? 'Main Dining Room' : 'Window Alcove',
          t === 2 || t === 5 ? 'occupied' : t === 8 ? 'reserved' : 'available',
        ]
      );
      tableIds.push(tRes.rows[0].id);
    }
    for (let t = 1; t <= 8; t++) {
      const tRes = await tx.query<{ id: string }>(
        `INSERT INTO restaurant_tables (hotel_id, restaurant_id, table_number, capacity, location, status)
         VALUES ($1, $2, $3, $4, 'Courtyard Terrace', $5) RETURNING id`,
        [hotelId, rest2Id, `C-${String(t).padStart(2, '0')}`, t <= 4 ? 4 : 6, t === 1 ? 'occupied' : 'available']
      );
      tableIds.push(tRes.rows[0].id);
    }

    const foodCats = [
      ['Breakfast', 'breakfast', rest1Id],
      ['Starters', 'starters', rest1Id],
      ['Soups', 'soups', rest1Id],
      ['Main Course', 'main-course', rest1Id],
      ['Pakistani Cuisine', 'pakistani-cuisine', rest2Id],
      ['Continental', 'continental', rest1Id],
      ['Fast Food', 'fast-food', rest2Id],
      ['BBQ', 'bbq', rest2Id],
      ['Desserts', 'desserts', rest1Id],
      ['Beverages', 'beverages', rest2Id],
      ['Special Menu', 'special-menu', rest1Id],
    ] as const;

    const foodCatMap = new Map<string, string>();
    for (let i = 0; i < foodCats.length; i++) {
      const [name, slug, rId] = foodCats[i];
      const fcRes = await tx.query<{ id: string }>(
        `INSERT INTO food_categories (hotel_id, restaurant_id, name, slug, sort_order) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [hotelId, rId, name, slug, i + 1]
      );
      foodCatMap.set(slug, fcRes.rows[0].id);
    }

    // Exactly 60 curated menu items across all 11 categories!
    const menuItemsSeed: Array<[string, string, number, number, string, string[], boolean]> = [
      // Breakfast (6)
      ['Brioche Eggs Royale & Smoked Salmon', 'breakfast', 28, 15, '/images/dish-breakfast.jpg', ['signature'], true],
      ['Black Truffle Folded Omelette', 'breakfast', 26, 12, '/images/dish-breakfast.jpg', ['vegetarian', 'gluten_free'], false],
      ['Artisanal Viennoiserie Basket', 'breakfast', 22, 10, '/images/dish-breakfast.jpg', ['vegetarian'], false],
      ['Avocado & Poached Egg Sourdough', 'breakfast', 24, 12, '/images/dish-breakfast.jpg', ['vegetarian'], false],
      ['Lahori Halwa Puri & Chickpea Heritage Tray', 'breakfast', 29, 18, '/images/dish-breakfast.jpg', ['halal'], false],
      ['Cardamom Steel-Cut Oats & Fig Compote', 'breakfast', 19, 10, '/images/dish-breakfast.jpg', ['vegan'], false],
      // Starters (5)
      ['Hand-Cut Beef Tartare & Quail Yolk', 'starters', 34, 15, '/images/dish-continental.jpg', ['gluten_free'], false],
      ['Burrata Pugliese & Heirloom Figs', 'starters', 27, 10, '/images/dish-continental.jpg', ['vegetarian', 'gluten_free'], false],
      ['Seared Hokkaido Scallops', 'starters', 38, 16, '/images/dish-continental.jpg', ['gluten_free'], true],
      ['Crisp Prawn Kataifi & Saffron Aioli', 'starters', 31, 14, '/images/dish-continental.jpg', ['halal'], false],
      ['Truffle Brioche Bone Marrow Toast', 'starters', 29, 14, '/images/dish-steak.jpg', ['signature'], false],
      // Soups (4)
      ['Wild Mushroom & Black Truffle Veloute', 'soups', 24, 14, '/images/dish-soup.jpg', ['vegetarian'], true],
      ['Roasted Lobster & Cognac Bisque', 'soups', 29, 16, '/images/dish-soup.jpg', ['gluten_free'], false],
      ['Caramelized Shallot & Gruyere Broth', 'soups', 21, 15, '/images/dish-soup.jpg', ['vegetarian'], false],
      ['Spiced Heirloom Tomato & Basil Consomme', 'soups', 19, 12, '/images/dish-soup.jpg', ['vegan', 'gluten_free'], false],
      // Main Course (6)
      ['Charcoal-Grilled A5 Wagyu Tenderloin', 'main-course', 94, 28, '/images/dish-steak.jpg', ['gluten_free', 'signature'], true],
      ['Herb-Crusted Rack of Alpine Lamb', 'main-course', 68, 25, '/images/dish-continental.jpg', ['halal', 'gluten_free'], false],
      ['Pan-Seared Wild Norwegian Salmon', 'main-course', 54, 20, '/images/dish-continental.jpg', ['gluten_free'], false],
      ['Butter-Basted Dover Sole Meuniere', 'main-course', 72, 22, '/images/dish-continental.jpg', ['gluten_free'], false],
      ['Saffron Lobster Risotto Acquerello', 'main-course', 64, 24, '/images/dish-continental.jpg', ['gluten_free'], false],
      ['Wild Morel & Chestnut Agnolotti', 'main-course', 44, 18, '/images/dish-continental.jpg', ['vegetarian'], false],
      // Pakistani Cuisine (7)
      ['Royal Kashmiri Saffron Lamb Biryani', 'pakistani-cuisine', 42, 25, '/images/dish-biryani.jpg', ['halal', 'signature'], true],
      ['Slow-Braised Shahi Mutton Nihari', 'pakistani-cuisine', 46, 30, '/images/dish-biryani.jpg', ['halal'], false],
      ['Peshawari Copper-Wok Lamb Karahi', 'pakistani-cuisine', 48, 28, '/images/dish-biryani.jpg', ['halal', 'gluten_free'], false],
      ['Charcoal Murgh Makhani Butter Chicken', 'pakistani-cuisine', 38, 22, '/images/dish-biryani.jpg', ['halal'], false],
      ['Smoked Black Lentil Dal Bukhara', 'pakistani-cuisine', 28, 20, '/images/dish-biryani.jpg', ['halal', 'vegetarian'], false],
      ['Pistachio & Saffron Roghani Naan', 'pakistani-cuisine', 11, 10, '/images/dish-biryani.jpg', ['halal', 'vegetarian'], false],
      ['Sindhi Royal Prawn Masala Handi', 'pakistani-cuisine', 52, 24, '/images/dish-biryani.jpg', ['halal'], false],
      // Continental (5)
      ['Duck Confit & Cherry Reduction', 'continental', 56, 24, '/images/dish-continental.jpg', ['gluten_free'], false],
      ['Veal Milanese with Truffle Gremolata', 'continental', 58, 22, '/images/dish-continental.jpg', [], false],
      ['Roasted Sea Bass & Fennel Bouillabaisse', 'continental', 62, 24, '/images/dish-continental.jpg', ['gluten_free'], false],
      ['45-Day Dry-Aged Ribeye Cote de Boeuf', 'continental', 86, 28, '/images/dish-steak.jpg', ['gluten_free'], true],
      ['Provençal Vegetable & Goat Cheese Tart', 'continental', 36, 18, '/images/dish-continental.jpg', ['vegetarian'], false],
      // Fast Food (5)
      ['Wagyu Reserve Brioche Burger & Truffle Fries', 'fast-food', 36, 18, '/images/dish-steak.jpg', ['signature'], false],
      ['Grand Horizon Triple-Decker Club Sandwich', 'fast-food', 28, 14, '/images/dish-breakfast.jpg', ['halal'], false],
      ['Crispy Buttermilk Chicken Brioche Slider Trio', 'fast-food', 26, 15, '/images/dish-bbq.jpg', ['halal'], false],
      ['Wood-Fired Burrata & Prosciutto Flatbread', 'fast-food', 30, 14, '/images/dish-continental.jpg', [], false],
      ['Parmesan Rosemary Hand-Cut Pommes Frites', 'fast-food', 16, 10, '/images/dish-continental.jpg', ['vegetarian'], false],
      // BBQ (6)
      ['Charcoal Seekh Kebab & Pistachio Platter', 'bbq', 44, 22, '/images/dish-bbq.jpg', ['halal', 'signature'], true],
      ['Smoked Peshawari Chapli & Lamb Chops', 'bbq', 54, 24, '/images/dish-bbq.jpg', ['halal', 'gluten_free'], false],
      ['Saffron Malai Chicken Tikka Skewers', 'bbq', 38, 20, '/images/dish-bbq.jpg', ['halal', 'gluten_free'], false],
      ['Kastoori Reshmi Kebab & Mint Chutney', 'bbq', 36, 20, '/images/dish-bbq.jpg', ['halal'], false],
      ['Charred Giant King Prawns Tandoori', 'bbq', 58, 22, '/images/dish-bbq.jpg', ['halal', 'gluten_free'], false],
      ['Grand Horizon Mixed Charcoal Grill Feast', 'bbq', 96, 30, '/images/dish-bbq.jpg', ['halal'], true],
      // Desserts (6)
      ['Valrhona Gold-Leaf Hazelnut Mille-Feuille', 'desserts', 24, 12, '/images/dish-dessert.jpg', ['vegetarian', 'signature'], true],
      ['Warm Tahitian Vanilla Souffle', 'desserts', 22, 18, '/images/dish-dessert.jpg', ['vegetarian'], false],
      ['Royal Pistachio Kulfi & Rose Falooda', 'desserts', 19, 10, '/images/dish-dessert.jpg', ['halal', 'vegetarian'], false],
      ['Caramelized Saffron Crème Brulee', 'desserts', 20, 10, '/images/dish-dessert.jpg', ['vegetarian', 'gluten_free'], false],
      ['Single-Origin Chocolate Fondant', 'desserts', 23, 14, '/images/dish-dessert.jpg', ['vegetarian'], false],
      ['Artisanal Sorbet & Seasonal Berries', 'desserts', 18, 8, '/images/dish-dessert.jpg', ['vegan', 'gluten_free'], false],
      // Beverages (6)
      ['Saffron Citrus Botanical Elixir', 'beverages', 18, 5, '/images/dish-mocktail.jpg', ['non_alcoholic', 'signature'], true],
      ['Smoked Rosemary & Blood Orange Spritz', 'beverages', 19, 5, '/images/dish-mocktail.jpg', ['non_alcoholic'], false],
      ['Single-Estate Double Espresso Macchiato', 'beverages', 9, 4, '/images/dish-mocktail.jpg', ['vegan'], false],
      ['Peshawari Cardamom Kahwa Reserve Pot', 'beverages', 14, 6, '/images/dish-mocktail.jpg', ['vegan', 'gluten_free'], false],
      ['Velvet Salted Pistachio Cold Brew', 'beverages', 13, 5, '/images/dish-mocktail.jpg', ['vegetarian'], false],
      ['Sparkling Alpine Spring Carafe (750ml)', 'beverages', 12, 3, '/images/dish-mocktail.jpg', ['vegan', 'gluten_free'], false],
      // Special Menu (4)
      ['Chef Laurent Five-Course Tasting Journey', 'special-menu', 185, 45, '/images/dish-continental.jpg', ['signature'], true],
      ['Imperial Wagyu & Black Truffle Degustation', 'special-menu', 145, 35, '/images/dish-steak.jpg', ['gluten_free', 'signature'], true],
      ['Royal Heritage Subcontinental Banquet Tray', 'special-menu', 130, 35, '/images/dish-biryani.jpg', ['halal', 'signature'], true],
      ['Midnight In-Suite Champagne & Caviar Service', 'special-menu', 210, 20, '/images/dish-mocktail.jpg', ['signature'], true],
    ];

    const foodItemIds: Array<{ id: string; name: string; price: number; taxPct: number }> = [];
    for (let idx = 0; idx < menuItemsSeed.length; idx++) {
      const [name, catSlug, price, prepMins, img, tags, isSpecial] = menuItemsSeed[idx];
      const rId = ['pakistani-cuisine', 'fast-food', 'bbq', 'beverages'].includes(catSlug) ? rest2Id : rest1Id;
      const slug = `${catSlug}-${idx + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`;
      const fiRes = await tx.query<{ id: string }>(
        `INSERT INTO food_items (
          hotel_id, restaurant_id, category_id, name, slug, description, image_url,
          price, cost_price, ingredients_summary, preparation_minutes, tax_rate_id,
          tax_percentage, dietary_tags, is_special, is_available, sort_order
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,8.00,$13,$14,true,$15) RETURNING id`,
        [
          hotelId, rId, foodCatMap.get(catSlug)!, name, slug,
          `Prepared to order using prime seasonal ingredients at Grand Horizon (${name}).`,
          img, price, Math.round(price * 0.32 * 100) / 100,
          'Seasonal artisan produce, estate herbs, clarified butter, signature spice reduction.',
          prepMins, diningTaxId, tags, isSpecial, idx + 1,
        ]
      );
      foodItemIds.push({ id: fiRes.rows[0].id, name, price, taxPct: 8 });
    }

    // Link key recipes to inventory items for automatic recipe stock consumption
    const wagyuRecipe = await tx.query<{ id: string }>(
      `INSERT INTO recipes (hotel_id, food_item_id, yield_quantity, instructions) VALUES ($1, $2, 1, 'Sear over binchotan charcoal, rest 6 mins, finish with truffle jus') RETURNING id`,
      [hotelId, foodItemIds[15].id]
    );
    await tx.query(
      `INSERT INTO recipe_ingredients (recipe_id, inventory_item_id, quantity_required, unit) VALUES ($1, $2, 0.250, 'kg'), ($1, $3, 0.020, 'kg')`,
      [wagyuRecipe.rows[0].id, invItemMap.get('SKU-F01')!, invItemMap.get('SKU-F04')!]
    );

    const biryaniRecipe = await tx.query<{ id: string }>(
      `INSERT INTO recipes (hotel_id, food_item_id, yield_quantity, instructions) VALUES ($1, $2, 1, 'Layer lamb shoulder with saffron basmati and seal in dough') RETURNING id`,
      [hotelId, foodItemIds[21].id]
    );
    await tx.query(
      `INSERT INTO recipe_ingredients (recipe_id, inventory_item_id, quantity_required, unit) VALUES ($1, $2, 0.300, 'kg'), ($1, $3, 0.250, 'kg')`,
      [biryaniRecipe.rows[0].id, invItemMap.get('SKU-F03')!, invItemMap.get('SKU-F06')!]
    );

    const extraRecipes: Array<[number, string, number, string, string]> = [
      [17, 'SKU-F05', 0.220, 'kg', 'Crisp skin in clarified butter, finish with Champagne beurre blanc'],
      [16, 'SKU-F06', 0.320, 'kg', 'Roast alpine lamb rack with rosemary crust and jus'],
      [44, 'SKU-F07', 0.120, 'kg', 'Layer Valrhona ganache with caramelized puff pastry'],
      [11, 'SKU-F04', 0.015, 'kg', 'Simmer porcini veloute and shave fresh black truffle tableside'],
    ];
    for (const [itemIdx, sku, qtyReq, unit, instr] of extraRecipes) {
      const rRow = await tx.query<{ id: string }>(
        `INSERT INTO recipes (hotel_id, food_item_id, yield_quantity, instructions) VALUES ($1, $2, 1, $3) RETURNING id`,
        [hotelId, foodItemIds[itemIdx].id, instr]
      );
      await tx.query(
        `INSERT INTO recipe_ingredients (recipe_id, inventory_item_id, quantity_required, unit) VALUES ($1, $2, $3, $4)`,
        [rRow.rows[0].id, invItemMap.get(sku)!, qtyReq, unit]
      );
    }

    // 9. 100 Sample Guests (index 0 linked to demo guest profile)
    const firstNames = ['Sophia', 'Alexander', 'Elena', 'Marcus', 'Layla', 'Tariq', 'Charlotte', 'Henrik', 'Amina', 'Sebastian'];
    const lastNames = ['Kensington', 'Vonder', 'Al-Fayed', 'Beaumont', 'Lindqvist', 'Qureshi', 'Moretti', 'Takahashi', 'Sterling', 'Delacroix'];
    const countries = ['United Kingdom', 'Switzerland', 'United States', 'UAE', 'Pakistan', 'France', 'Japan', 'Germany', 'Italy', 'Canada'];
    const guestIds: string[] = [];

    for (let i = 0; i < 100; i++) {
      const fn = firstNames[i % 10];
      const ln = lastNames[Math.floor(i / 10) % 10];
      const fullName = i === 0 ? 'Sophia Kensington' : `${fn} ${ln} ${i > 9 ? `#${i}` : ''}`.trim();
      const email = i === 0 ? 'guest@grandhorizonhotel.com' : `guest.${i + 1}@example.com`;
      const rawId = `PP-${784200 + i}`;
      const gRes = await tx.query<{ id: string }>(
        `INSERT INTO guests (
          hotel_id, profile_id, full_name, email, phone, address, country,
          id_type, id_number_encrypted, id_last4, vip_status, preferences, special_requirements
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,'passport',$8,$9,$10,$11,$12) RETURNING id`,
        [
          hotelId,
          i === 0 ? userIdByRole.get('guest')! : null,
          fullName,
          email,
          `+44 7700 90${String(100 + i).padStart(4, '0')}`,
          `${10 + i} Kensington Crescent`,
          countries[i % countries.length],
          encryptSensitive(rawId),
          rawId.slice(-4),
          i % 10 === 0 ? 'vip' : i % 4 === 0 ? 'gold' : 'standard',
          JSON.stringify({ pillow: i % 2 === 0 ? 'feather' : 'hypoallergenic', floor: 'high' }),
          i % 5 === 0 ? 'Quiet wing away from elevator' : null,
        ]
      );
      guestIds.push(gRes.rows[0].id);
    }

    // 10. 150 Non-Overlapping Sample Reservations + Folios + Invoices + Payments
    // Assign 3 historical / active / upcoming slots per room across the 50 rooms (50 * 3 = 150 reservations)
    let resSeq = 1;
    let invSeq = 1;
    let paySeq = 1;
    const settledInvoicesForSeed: Array<{
      reservationId: string;
      guestId: string;
      roomId: string;
      invoiceId: string;
      paymentId: string;
      paidAmt: number;
      checkOut: string;
    }> = [];

    for (let rIdx = 0; rIdx < allRooms.length; rIdx++) {
      const room = allRooms[rIdx];
      // Slot A: Historical Checked-Out stay (past 90..15 days)
      // Slot B: Current / Today / Active operational status across room slices
      // Slot C: Future Confirmed or Pending stay (+10..+45 days)
      const histOffset = -85 + (rIdx % 25) * 3;
      const slots: Array<{
        offsetIn: number;
        nights: number;
        status: 'checked_out' | 'checked_in' | 'confirmed' | 'pending' | 'cancelled';
        source: 'website' | 'reception' | 'walk_in' | 'corporate' | 'group';
      }> = [
        { offsetIn: histOffset, nights: 2 + (rIdx % 3), status: 'checked_out', source: rIdx % 2 === 0 ? 'website' : 'corporate' },
        rIdx < 3 || (rIdx % 4 === 0 && rIdx < 36)
          ? { offsetIn: -2, nights: 5, status: 'checked_in', source: 'website' }
          : rIdx % 7 === 1 && rIdx < 36
          ? { offsetIn: -3, nights: 3, status: 'checked_in', source: 'reception' } // departing TODAY!
          : rIdx % 5 === 2 && rIdx < 36
          ? { offsetIn: 0, nights: 3, status: 'confirmed', source: 'website' } // arriving TODAY!
          : rIdx === 37 || rIdx === 39 || rIdx === 41 || (rIdx >= 42 && rIdx <= 46)
          ? { offsetIn: 14 + (rIdx % 5), nights: 2, status: 'cancelled', source: 'website' }
          : { offsetIn: 4 + (rIdx % 6), nights: 3, status: 'confirmed', source: 'reception' },
        { offsetIn: 22 + (rIdx % 14), nights: 3 + (rIdx % 2), status: rIdx % 4 === 0 ? 'pending' : 'confirmed', source: 'website' },
      ];

      for (const slot of slots) {
        const guestIdx = (resSeq - 1) % guestIds.length;
        const guestId = guestIds[guestIdx];
        const checkIn = addDays(today, slot.offsetIn);
        const checkOut = addDays(today, slot.offsetIn + slot.nights);
        const adults = 2;
        const children = resSeq % 5 === 0 ? 1 : 0;
        const subtotal = Math.round(room.price * slot.nights * 100) / 100;
        const extraGuestAmt = children > 0 ? Math.round(room.extraChild * slot.nights * 100) / 100 : 0;
        const discountAmt = slot.source === 'corporate' ? Math.round(subtotal * 0.1 * 100) / 100 : 0;
        const taxable = subtotal + extraGuestAmt - discountAmt;
        const taxAmt = Math.round(taxable * 0.12 * 100) / 100;
        const totalAmt = Math.round((taxable + taxAmt) * 100) / 100;
        const depositReq = Math.round(totalAmt * 0.25 * 100) / 100;

        let paidAmt = 0;
        if (slot.status === 'checked_out') paidAmt = totalAmt;
        else if (slot.status === 'checked_in' || slot.status === 'confirmed') paidAmt = depositReq;
        const balanceDue = Math.round((totalAmt - paidAmt) * 100) / 100;
        const resNo = `GH-${String(2026000 + resSeq)}`;
        resSeq++;

        const resRow = await tx.query<{ id: string }>(
          `INSERT INTO reservations (
            hotel_id, reservation_number, guest_id, source, booking_type, status,
            check_in_date, check_out_date, nights, adults, children,
            subtotal_amount, extra_guest_amount, discount_amount, tax_amount,
            total_amount, deposit_required, paid_amount, balance_due, special_requests, created_by
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) RETURNING id`,
          [
            hotelId, resNo, guestId, slot.source,
            slot.source === 'corporate' ? 'corporate' : 'individual',
            slot.status, checkIn, checkOut, slot.nights, adults, children,
            subtotal, extraGuestAmt, discountAmt, taxAmt, totalAmt, depositReq, paidAmt, balanceDue,
            resSeq % 3 === 0 ? 'Late arrival concierge welcome & hypoallergenic pillows' : null,
            adminUserId,
          ]
        );
        const reservationId = resRow.rows[0].id;

        await tx.query(
          `INSERT INTO reservation_rooms (
            reservation_id, room_id, room_type_id, check_in_date, check_out_date,
            nightly_rate_snapshot, extra_guest_rate_snapshot, tax_rate_snapshot, subtotal_snapshot, status, assigned_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,12.00,$8,$9,NOW())`,
          [reservationId, room.id, room.roomTypeId, checkIn, checkOut, room.price, extraGuestAmt, subtotal, slot.status]
        );

        await tx.query(
          `INSERT INTO reservation_guests (reservation_id, guest_id, is_primary, full_name, id_verified)
           VALUES ($1, $2, true, $3, $4)`,
          [reservationId, guestId, guestIdx === 0 ? 'Sophia Kensington' : `Guest ${guestIdx + 1}`, slot.status !== 'pending']
        );

        const folioRes = await tx.query<{ id: string }>(
          `INSERT INTO guest_folios (
            hotel_id, folio_number, reservation_id, guest_id, status,
            total_charges, total_discounts, total_taxes, total_paid, balance_due
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
          [
            hotelId, `FOL-${resNo}`, reservationId, guestId,
            slot.status === 'checked_out' ? 'settled' : 'open',
            subtotal + extraGuestAmt, discountAmt, taxAmt, paidAmt, balanceDue,
          ]
        );
        const folioId = folioRes.rows[0].id;

        await tx.query(
          `INSERT INTO folio_items (folio_id, hotel_id, category, reference_type, reference_id, description, quantity, unit_price, discount_amount, tax_amount, total_amount, posted_by)
           VALUES ($1,$2,'room_charge','reservation',$3,$4,$5,$6,$7,$8,$9,$10)`,
          [folioId, hotelId, reservationId, `Room ${room.roomNumber} Accommodation (${slot.nights} nights)`, slot.nights, room.price, discountAmt, taxAmt, totalAmt, adminUserId]
        );

        if (slot.status === 'checked_in') {
          await tx.query(
            `UPDATE rooms SET status = 'occupied', housekeeping_status = 'clean' WHERE id = $1`,
            [room.id]
          );
          await tx.query(
            `INSERT INTO check_ins (hotel_id, reservation_id, guest_id, room_id, checked_in_by, id_type_verified, id_last4_verified, registration_card_no, deposit_collected)
             VALUES ($1,$2,$3,$4,$5,'passport','4200',$6,$7)`,
            [hotelId, reservationId, guestId, room.id, userIdByRole.get('receptionist')!, `REG-${resNo}`, paidAmt]
          );
        } else if (slot.status === 'confirmed' && slot.offsetIn === 0) {
          await tx.query(`UPDATE rooms SET status = 'reserved', housekeeping_status = 'ready' WHERE id = $1`, [room.id]);
        }

        if (paidAmt > 0 && slot.status !== 'cancelled') {
          const invNo = `INV-${String(2026000 + invSeq++)}`;
          const invStatus = balanceDue <= 0 ? 'paid' : 'partially_paid';
          const invRow = await tx.query<{ id: string }>(
            `INSERT INTO invoices (
              hotel_id, invoice_number, folio_id, reservation_id, guest_id,
              issue_date, due_date, status, subtotal, discount_amount, tax_amount,
              total_amount, paid_amount, balance_due, created_by
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
            [
              hotelId, invNo, folioId, reservationId, guestId,
              checkIn, checkOut, invStatus, subtotal + extraGuestAmt, discountAmt, taxAmt,
              totalAmt, paidAmt, balanceDue, adminUserId,
            ]
          );
          const invoiceId = invRow.rows[0].id;
          await tx.query(
            `INSERT INTO invoice_items (invoice_id, description, category, quantity, unit_price, discount_amount, tax_amount, total_amount)
             VALUES ($1,$2,'room_charge',$3,$4,$5,$6,$7)`,
            [invoiceId, `Room ${room.roomNumber} (${checkIn} to ${checkOut})`, slot.nights, room.price, discountAmt, taxAmt, totalAmt]
          );

          const payRef = `PAY-${String(2026000 + paySeq++)}`;
          const methods = ['credit_card', 'online_payment', 'bank_transfer', 'debit_card', 'cash'] as const;
          const pMethod = methods[paySeq % methods.length];
          const pRow = await tx.query<{ id: string }>(
            `INSERT INTO payments (
              hotel_id, payment_reference, idempotency_key, invoice_id, folio_id,
              reservation_id, guest_id, amount, payment_method, provider, status, received_by, paid_at
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'internal','succeeded',$10,$11) RETURNING id`,
            [hotelId, payRef, `seed-${payRef}`, invoiceId, folioId, reservationId, guestId, paidAmt, pMethod, adminUserId, `${checkIn}T15:30:00Z`]
          );
          await tx.query(
            `INSERT INTO reservation_payments (reservation_id, payment_id, amount, is_deposit) VALUES ($1,$2,$3,$4)`,
            [reservationId, pRow.rows[0].id, paidAmt, balanceDue > 0]
          );
          await tx.query(
            `INSERT INTO payment_allocations (payment_id, invoice_id, allocated_amount) VALUES ($1,$2,$3)`,
            [pRow.rows[0].id, invoiceId, paidAmt]
          );

          if (slot.status === 'checked_out') {
            await tx.query(
              `UPDATE guests SET total_spending = total_spending + $1, total_stays = total_stays + 1 WHERE id = $2`,
              [paidAmt, guestId]
            );
            settledInvoicesForSeed.push({
              reservationId,
              guestId,
              roomId: room.id,
              invoiceId,
              paymentId: pRow.rows[0].id,
              paidAmt,
              checkOut,
            });
          }
        }
      }
    }

    // Seed Check-Out records (6) & Partial Courtesy Refunds (5) from settled historical stays
    for (let idx = 0; idx < Math.min(6, settledInvoicesForSeed.length); idx++) {
      const s = settledInvoicesForSeed[idx];
      await tx.query(
        `INSERT INTO check_outs (hotel_id, reservation_id, guest_id, room_id, checked_out_by, departure_time, late_check_out, late_check_out_fee, final_invoice_id, settled_amount, notes)
         VALUES ($1,$2,$3,$4,$5,$6::timestamptz,$7,$8,$9,$10,$11)`,
        [
          hotelId, s.reservationId, s.guestId, s.roomId, userIdByRole.get('receptionist')!,
          `${s.checkOut}T11:30:00Z`, idx % 2 === 1, idx % 2 === 1 ? 95 : 0, s.invoiceId, s.paidAmt,
          'Folio settled in full; room released to housekeeping.',
        ]
      );
    }
    for (let idx = 0; idx < Math.min(5, settledInvoicesForSeed.length); idx++) {
      const s = settledInvoicesForSeed[idx];
      await tx.query(
        `INSERT INTO refunds (hotel_id, payment_id, invoice_id, refund_reference, amount, reason, status, approved_by)
         VALUES ($1,$2,$3,$4,$5,$6,'processed',$7)`,
        [
          hotelId, s.paymentId, s.invoiceId, `REF-2026-00${idx + 1}`,
          25.00 + idx * 10, 'Courtesy mini-bar / spa scheduling adjustment', userIdByRole.get('accountant')!,
        ]
      );
    }

    // Set a few non-occupied rooms to cleaning/maintenance for realistic operational telemetry
    await tx.query(`UPDATE rooms SET status = 'cleaning', housekeeping_status = 'dirty' WHERE id IN ($1, $2)`, [allRooms[37].id, allRooms[39].id]);
    await tx.query(`UPDATE rooms SET status = 'maintenance', housekeeping_status = 'inspection' WHERE id = $1`, [allRooms[41].id]);

    // 11. Sample Restaurant Orders, Kitchen Orders & Room Service Requests
    const orderStatuses = ['new', 'accepted', 'preparing', 'ready', 'served'] as const;
    for (let o = 0; o < 6; o++) {
      const f1 = foodItemIds[o * 4];
      const f2 = foodItemIds[o * 4 + 1];
      const sub = f1.price + f2.price;
      const tax = Math.round(sub * 0.08 * 100) / 100;
      const tot = Math.round((sub + tax) * 100) / 100;
      const orderNo = `ORD-${202601 + o}`;
      const isRoomSvc = o === 4;
      const ordRes = await tx.query<{ id: string }>(
        `INSERT INTO orders (
          hotel_id, restaurant_id, order_number, order_type, table_id, room_id, waiter_id,
          status, payment_status, subtotal, tax_amount, total_amount, paid_amount
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [
          hotelId,
          rest1Id,
          orderNo,
          isRoomSvc ? 'room_service' : 'dine_in',
          isRoomSvc ? null : tableIds[o],
          isRoomSvc ? allRooms[0].id : null,
          userIdByRole.get('waiter')!,
          o === 4 ? 'ready' : o === 5 ? 'completed' : 'sent_to_kitchen',
          o === 5 ? 'paid' : 'unpaid',
          sub, tax, tot, o === 5 ? tot : 0,
        ]
      );
      const ordId = ordRes.rows[0].id;
      const oi1 = await tx.query<{ id: string }>(
        `INSERT INTO order_items (order_id, food_item_id, item_name_snapshot, unit_price_snapshot, quantity, tax_amount, total_price)
         VALUES ($1,$2,$3,$4,1,$5,$6) RETURNING id`,
        [ordId, f1.id, f1.name, f1.price, Math.round(f1.price * 0.08 * 100) / 100, Math.round(f1.price * 1.08 * 100) / 100]
      );
      const oi2 = await tx.query<{ id: string }>(
        `INSERT INTO order_items (order_id, food_item_id, item_name_snapshot, unit_price_snapshot, quantity, tax_amount, total_price)
         VALUES ($1,$2,$3,$4,1,$5,$6) RETURNING id`,
        [ordId, f2.id, f2.name, f2.price, Math.round(f2.price * 0.08 * 100) / 100, Math.round(f2.price * 1.08 * 100) / 100]
      );

      const kStatus = orderStatuses[o % orderStatuses.length];
      const koRes = await tx.query<{ id: string }>(
        `INSERT INTO kitchen_orders (hotel_id, restaurant_id, order_id, order_number, table_or_room_label, status, priority, estimated_minutes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,22) RETURNING id`,
        [hotelId, rest1Id, ordId, orderNo, isRoomSvc ? `Room ${allRooms[0].roomNumber}` : `Table T-0${o + 1}`, kStatus, o === 0 ? 'rush' : 'normal']
      );
      await tx.query(
        `INSERT INTO kitchen_order_items (kitchen_order_id, order_item_id, food_item_id, item_name, quantity, status) VALUES
         ($1,$2,$3,$4,1,$5), ($1,$6,$7,$8,1,$5)`,
        [koRes.rows[0].id, oi1.rows[0].id, f1.id, f1.name, kStatus, oi2.rows[0].id, f2.id, f2.name]
      );
    }

    // Room service & Guest service requests (6 each), Laundry (5), Airport Transfers (5)
    const srStatuses = ['pending', 'assigned', 'in_progress', 'completed', 'pending', 'in_progress'] as const;
    const srCategories = ['towels_toiletries', 'food_beverage', 'cleaning', 'laundry', 'concierge', 'maintenance'] as const;
    for (let i = 0; i < 6; i++) {
      const srRes = await tx.query<{ id: string }>(
        `INSERT INTO service_requests (hotel_id, request_number, guest_id, room_id, category, title, description, priority, status, assigned_to, charge_amount)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [
          hotelId,
          `SRV-2026-00${i + 1}`,
          guestIds[i],
          allRooms[i].id,
          srCategories[i],
          `Suite ${allRooms[i].roomNumber} ${srCategories[i].replace('_', ' ')} request`,
          `Bespoke guest request for Room ${allRooms[i].roomNumber}`,
          i % 2 === 0 ? 'high' : 'normal',
          srStatuses[i],
          employeeMap.get('EMP-010')!,
          i === 1 ? 112.0 : i === 3 ? 45.0 : 0,
        ]
      );
      await tx.query(
        `INSERT INTO room_service_requests (hotel_id, service_request_id, room_id, guest_id, category, items_summary, priority, assigned_employee_id, status, charge_amount)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          hotelId,
          srRes.rows[0].id,
          allRooms[i].id,
          guestIds[i],
          srCategories[i] === 'concierge' ? 'other' : srCategories[i],
          [
            'Extra warm Egyptian cotton bath sheets & Acqua Botanica kit',
            'Midnight Wagyu Tenderloin & Saffron Citrus Elixir',
            'Evening turndown refresh & lavender pillow mist',
            'Express dinner jacket steaming before 19:30 gala',
            'Private Geneva lake boat charter & champagne hamper',
            'Smart drapery calibration check',
          ][i],
          i % 2 === 0 ? 'high' : 'normal',
          i === 1 ? employeeMap.get('EMP-005')! : employeeMap.get('EMP-010')!,
          srStatuses[i],
          i === 1 ? 112.0 : i === 3 ? 45.0 : 0,
        ]
      );
    }

    const laundryStatuses = ['requested', 'collected', 'processing', 'ready', 'delivered'] as const;
    for (let i = 0; i < 5; i++) {
      await tx.query(
        `INSERT INTO laundry_requests (hotel_id, request_number, room_id, guest_id, items_json, total_items, total_amount, express_service, status, assigned_to)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10)`,
        [
          hotelId,
          `LND-2026-00${i + 1}`,
          allRooms[i].id,
          guestIds[i],
          JSON.stringify([{ item: 'Silk Dress Shirt / Suit Pressing', qty: 2 + i, price: 18 }]),
          2 + i,
          (2 + i) * 18 * (i % 2 === 0 ? 1.5 : 1),
          i % 2 === 0,
          laundryStatuses[i],
          employeeMap.get('EMP-019')!,
        ]
      );
    }

    const transferTypes = ['airport_pickup', 'airport_dropoff', 'chauffeur_hourly', 'city_transfer', 'airport_pickup'] as const;
    const transferStatuses = ['scheduled', 'dispatched', 'completed', 'scheduled', 'completed'] as const;
    for (let i = 0; i < 5; i++) {
      await tx.query(
        `INSERT INTO transfer_bookings (hotel_id, guest_id, transfer_type, pickup_location, dropoff_location, flight_number, scheduled_at, vehicle_details, driver_name, driver_phone, charge_amount, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,'Mercedes-Maybach S680','Marc-Antoine Favre','+41 22 819 4220',$8,$9)`,
        [
          hotelId,
          guestIds[i],
          transferTypes[i],
          i === 1 ? 'Grand Horizon Lobby' : 'Geneva International Airport (GVA)',
          i === 1 ? 'Geneva International Airport (GVA)' : 'Grand Horizon Private Porte-Cochere',
          `LX-${1400 + i}`,
          `${addDays(today, i - 1)}T14:00:00Z`,
          180 + i * 25,
          transferStatuses[i],
        ]
      );
    }

    // 12. Housekeeping Tasks & Checklists (7 tasks across all workflow stages)
    const hkSpecs = [
      [37, 'turnover', 'high', 'dirty', 'EMP-010', 'VIP arrival scheduled at 15:00'],
      [39, 'deep_clean', 'normal', 'in_progress', 'EMP-018', 'Refresh minibar and cedar dressing room'],
      [35, 'daily_refresh', 'normal', 'assigned', 'EMP-019', 'Daily afternoon refresh & linen press'],
      [36, 'inspection', 'high', 'inspection', 'EMP-009', 'Executive suite final supervisor inspection'],
      [38, 'turndown', 'normal', 'clean', 'EMP-010', 'Evening turndown & aromatic mist prepared'],
      [34, 'turnover', 'urgent', 'dirty', 'EMP-018', 'Same-day back-to-back turnaround'],
      [33, 'inspection', 'low', 'ready', 'EMP-009', 'Ready for next diplomatic arrival'],
    ] as const;
    for (let idx = 0; idx < hkSpecs.length; idx++) {
      const [rmIdx, tType, prio, hkStatus, empCode, note] = hkSpecs[idx];
      const hkRes = await tx.query<{ id: string }>(
        `INSERT INTO housekeeping_tasks (hotel_id, room_id, task_type, priority, status, assigned_to, scheduled_date, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [hotelId, allRooms[rmIdx].id, tType, prio, hkStatus, employeeMap.get(empCode)!, todayStr, note]
      );
      if (idx === 0) {
        await tx.query(
          `INSERT INTO housekeeping_checklists (task_id, item_label, is_completed) VALUES
           ($1, 'Strip & replace 600TC Belgian cotton linens', false),
           ($1, 'Sanitize Italian travertine bath & brass fixtures', false),
           ($1, 'Replenish Nespresso bar & Acqua Botanica amenities', false),
           ($1, 'Verify smart drapery & ambient dimming presets', false)`,
          [hkRes.rows[0].id]
        );
      }
    }

    // 13. Maintenance Requests (6) & Maintenance Records (5)
    const mntSpecs = [
      ['MNT-2026-001', 41, 'Smart Climate Thermostat', 'Room 408 Master Salon', 'Touch panel calibration drift detected during pre-arrival inspection', 'high', 'in_progress', 'EMP-014', 185.00, 0, null],
      ['MNT-2026-002', 14, 'Travertine Rain Shower Valve', 'Room 203 Bath Suite', 'Thermostatic mixer pressure fluctuation reported', 'normal', 'assigned', 'EMP-022', 140.00, 0, 'Inspected mixer cartridge and ordered seal kit'],
      ['MNT-2026-003', 28, 'Motorized Blackout Drapery Track', 'Room 305 Terrace', 'Silent curtain motor requires limit-switch reset', 'low', 'reported', 'EMP-014', 90.00, 0, 'Initial diagnostic logged'],
      ['MNT-2026-004', 47, 'Limestone Hearth Flue Damper', 'Room 601 Presidential Salon', 'Annual preventive chimney draft certification', 'high', 'completed', 'EMP-014', 320.00, 310.00, 'Cleaned flue, calibrated damper actuator, passed safety test'],
      ['MNT-2026-005', null, 'Thermal Pool Heat Exchanger', 'Subterranean Spa Wing B1', 'Secondary pump bearing vibration threshold check', 'critical', 'waiting_for_parts', 'EMP-022', 640.00, 220.00, 'Isolated secondary loop; replacement SKF bearing in transit'],
      ['MNT-2026-006', 8, 'Nespresso Brass Built-In Unit', 'Room 109 Courtyard', 'Descale cycle and pressure pump replacement', 'normal', 'completed', 'EMP-022', 110.00, 95.00, 'Replaced solenoid pump and ran calibration brew'],
    ] as const;
    for (const [reqNo, rmIdx, eq, loc, desc, prio, mStatus, empCode, est, act, actionTaken] of mntSpecs) {
      const mRes = await tx.query<{ id: string }>(
        `INSERT INTO maintenance_requests (hotel_id, request_number, room_id, equipment_name, location, issue_description, priority, status, reported_by, assigned_technician_id, estimated_cost, actual_cost)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [hotelId, reqNo, rmIdx !== null ? allRooms[rmIdx].id : null, eq, loc, desc, prio, mStatus, adminUserId, employeeMap.get(empCode)!, est, act]
      );
      if (actionTaken) {
        await tx.query(
          `INSERT INTO maintenance_records (maintenance_request_id, action_taken, cost, parts_used, recorded_by)
           VALUES ($1,$2,$3,'OEM hospitality spare kit',$4)`,
          [mRes.rows[0].id, actionTaken, act || est, adminUserId]
        );
      }
    }

    // 14. Spa Services (6), Spa Appointments (6), Event Halls (5) & Event Bookings (6)
    const spaServicesSeed = [
      ['Thermal Rituals', 'Alpine Basalt Hot Stone Ceremony', 'alpine-hot-stone', '90-minute warmed river basalt stone therapy melting muscular tension with cedarwood essential oils.', 90, 240, '/images/spa-sanctuary.jpg'],
      ['Facial Atelier', '24K Champagne Gold Cellular Lift', 'gold-cellular-lift', 'Restorative cryo-sculpting facial infused with Swiss botanical peptides and micro-gold serum.', 75, 290, '/images/spa-sanctuary.jpg'],
      ['Couples Sanctuary', 'Private Thermal Suite & Hammam', 'private-thermal-hammam', 'Two-hour private thermal steam, mineral plunge, and aromatherapy massage for two.', 120, 480, '/images/pool-thermal.jpg'],
      ['Holistic Massage', 'Deep Architectural Recovery Massage', 'deep-recovery-massage', 'Precision myofascial bodywork tailored for long-haul travelers.', 60, 195, '/images/spa-sanctuary.jpg'],
      ['Hydrotherapy', 'Swiss Glacial Hydrotherapy Circuit', 'glacial-hydrotherapy-circuit', 'Contrast vitality pool immersion, eucalyptus steam chamber, and cold alpine mist walk.', 60, 165, '/images/pool-thermal.jpg'],
      ['Body Atelier', 'Himalayan Pink Salt & Cedar Polish', 'salt-cedar-body-polish', 'Mineralizing exfoliation followed by warm shea and Swiss pine body wrap.', 75, 225, '/images/spa-sanctuary.jpg'],
    ] as const;

    const spaIds: string[] = [];
    for (const [cat, name, slug, desc, mins, price, img] of spaServicesSeed) {
      const sRes = await tx.query<{ id: string }>(
        `INSERT INTO spa_services (hotel_id, category, name, slug, description, duration_minutes, price, image_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [hotelId, cat, name, slug, desc, mins, price, img]
      );
      spaIds.push(sRes.rows[0].id);
    }

    const spaApptsSeed = [
      ['SPA-2026-001', 0, 0, 'Sophia Kensington', 'guest@grandhorizonhotel.com', 'EMP-021', 1, '16:00', '17:30', 'confirmed', 240.00],
      ['SPA-2026-002', 1, 1, 'Alexander Vonder', 'guest.2@example.com', 'EMP-025', 1, '10:30', '11:45', 'booked', 290.00],
      ['SPA-2026-003', 2, 2, 'Elena Al-Fayed', 'guest.3@example.com', 'EMP-015', 0, '14:00', '16:00', 'in_progress', 480.00],
      ['SPA-2026-004', 3, 3, 'Marcus Beaumont', 'guest.4@example.com', 'EMP-021', -1, '12:00', '13:00', 'completed', 195.00],
      ['SPA-2026-005', 4, 4, 'Layla Lindqvist', 'guest.5@example.com', 'EMP-025', 2, '18:30', '19:30', 'confirmed', 165.00],
      ['SPA-2026-006', 5, 5, 'Tariq Qureshi', 'guest.6@example.com', 'EMP-021', 3, '11:00', '12:15', 'cancelled', 225.00],
    ] as const;
    for (const [no, svcIdx, gIdx, cName, cEmail, empCode, dOff, sTime, eTime, sStatus, price] of spaApptsSeed) {
      await tx.query(
        `INSERT INTO spa_appointments (hotel_id, appointment_number, spa_service_id, guest_id, customer_name, customer_email, therapist_id, appointment_date, start_time, end_time, status, price_snapshot)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [hotelId, no, spaIds[svcIdx], guestIds[gIdx], cName, cEmail, employeeMap.get(empCode)!, addDays(today, dOff), sTime, eTime, sStatus, price]
      );
    }

    const hallRes = await tx.query<{ id: string }>(
      `INSERT INTO event_halls (hotel_id, name, slug, capacity, area_sqm, base_rate, amenities, image_url)
       VALUES
       ($1, 'The Sovereign Grand Ballroom', 'sovereign-ballroom', 320, 580, 8500.00, ARRAY['Crystal Chandeliers', 'Bespoke Acoustic Array', 'Private Bridal Salon', 'Valet Arrival'], '/images/banquet-hall.jpg'),
       ($1, 'Lakeview Diplomatic Boardroom', 'diplomatic-boardroom', 40, 120, 2800.00, ARRAY['4K Dual Laser Projection', 'Walnut Conference Table', 'Private Espresso Bar'], '/images/hotel-lobby.jpg'),
       ($1, 'Cypress Garden Glass Pavilion', 'cypress-pavilion', 150, 310, 5200.00, ARRAY['Retractable Glass Conservatory', 'Private Champagne Terrace', 'Floral Rigging'], '/images/restaurant-lounge.jpg'),
       ($1, 'Geneva Velvet Private Salon', 'geneva-velvet-salon', 24, 75, 1900.00, ARRAY['Limestone Hearth', 'Dedicated Sommelier', 'Acoustic Isolation'], '/images/restaurant-interior.jpg'),
       ($1, 'Penthouse Sky Observatory', 'penthouse-sky-observatory', 90, 220, 6400.00, ARRAY['Panoramic Lake Terrace', 'Bespoke DJ Console', 'Private Elevator'], '/images/hero-suite.jpg')
       RETURNING id`,
      [hotelId]
    );
    const hallIds = hallRes.rows.map((r) => r.id);
    const eventSeeds = [
      ['EVT-2026-001', 0, 'Helvetia Wealth Forum', 'events@helvetiaforum.ch', '+41 22 900 3311', 'corporate', 'Executive Gala & 4-Course Dining', 12, '18:00', '23:00', 180, 18500.00, 9250.00, 'confirmed'],
      ['EVT-2026-002', 2, 'Ashworth-Beaumont Wedding', 'celebrations@ashworth.co.uk', '+44 20 7946 0210', 'wedding', 'Imperial Conservatory Reception', 25, '16:00', '23:30', 140, 24000.00, 12000.00, 'confirmed'],
      ['EVT-2026-003', 1, 'Nordic Biotech Advisory Board', 'board@nordicbiotech.se', '+46 8 5012 4400', 'conference', 'Full-Day Executive Briefing', 6, '08:30', '17:30', 32, 4600.00, 4600.00, 'confirmed'],
      ['EVT-2026-004', 4, 'Maison Horlogerie Launch Soiree', 'press@horlogerie-gva.ch', '+41 22 710 8820', 'gala', 'Twilight Terrace Cocktail Showcase', 18, '19:30', '23:55', 85, 14200.00, 3550.00, 'inquiry'],
      ['EVT-2026-005', 3, 'Embassy Diplomatic Dinner', 'protocol@diplomatic-mission.org', '+41 22 749 1000', 'private_dining', 'Seven-Course Sommelier Tasting', -5, '19:00', '22:30', 20, 5800.00, 5800.00, 'completed'],
      ['EVT-2026-006', 0, 'Swiss Philanthropy Foundation Ball', 'gala@swissphilanthropy.ch', '+41 22 880 5500', 'gala', 'Black-Tie Charity Auction Dinner', 40, '18:30', '23:55', 260, 31500.00, 7875.00, 'confirmed'],
    ] as const;
    for (const [no, hIdx, org, email, phone, eType, pkg, dOff, sTime, eTime, guestsCnt, tot, paid, eStatus] of eventSeeds) {
      await tx.query(
        `INSERT INTO event_bookings (hotel_id, booking_number, hall_id, organizer_name, organizer_email, organizer_phone, event_type, package_name, event_date, start_time, end_time, guest_count, total_amount, paid_amount, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [hotelId, no, hallIds[hIdx], org, email, phone, eType, pkg, addDays(today, dOff), sTime, eTime, guestsCnt, tot, paid, eStatus]
      );
    }

    // 15. Expenses (for realistic Profit & Loss calculation!)
    const expSeed = [
      ['EXP-2026-001', 'PAYROLL', 'Monthly Executive & Hospitality Payroll', 68400.00, addDays(today, -15), 'paid'],
      ['EXP-2026-002', 'FNB_PURCHASES', 'Maison Truffes Prime Cuts & Seafood Shipment', 12450.00, addDays(today, -10), 'paid'],
      ['EXP-2026-003', 'UTILITIES', 'Thermal Pool Heating & Smart Grid Electricity', 6280.00, addDays(today, -8), 'paid'],
      ['EXP-2026-004', 'MAINTENANCE', 'HVAC Chiller Preventive Service Contract', 2950.00, addDays(today, -5), 'approved'],
      ['EXP-2026-005', 'MARKETING', 'Condé Nast & Architectural Editorial Campaign', 4500.00, addDays(today, -3), 'paid'],
    ] as const;
    for (const [no, catCode, title, amt, dateStr, status] of expSeed) {
      await tx.query(
        `INSERT INTO expenses (hotel_id, expense_number, category_id, supplier_id, title, amount, expense_date, status, submitted_by, approved_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
        [hotelId, no, expCatMap.get(catCode)!, supplierIds[0], title, amt, dateStr, status, adminUserId]
      );
    }

    // 16. Reviews (7), Offers (5), News (5), Notifications (16), Audit Logs (8), Inquiries (5), Subscribers (5)
    const reviewSeeds = [
      ['Lady Victoria Ashworth', 5, 'Unrivaled quiet luxury overlooking the lake', 'From the private chauffeur pickup to the warm stone hearth in our Executive Suite, every detail whispers effortless taste. L\'Horizon dining alone merits a return journey.', true, true],
      ['Dr. Tariq Al-Sulaiman', 5, 'Immaculate discretion and sublime culinary craft', 'The Royal Saffron Biryani and evening turndown service felt genuinely thoughtful. The staff anticipated every preference without ever intruding.', true, true],
      ['Jean-Baptiste Moreau', 5, 'Architecture that calms the spirit', 'The dark walnut and warm ivory palette creates a restorative cocoon. The thermal basalt pool at twilight is unforgettable.', true, true],
      ['Claire & Henrik Lindholm', 5, 'Private thermal hammam exceeded every expectation', 'Our couples sanctuary session followed by room service breakfast on the terrace was pure serenity.', true, false],
      ['Ambassador Mateo Silva', 4, 'Seamless diplomatic event hosting', 'The Sovereign Ballroom acoustics and private espresso service kept our entire summit running on schedule.', true, false],
      ['Nadia El-Khoury', 5, 'Exemplary front desk & butler attentiveness', 'Early check-in after an overnight flight was handled effortlessly with warm cardamom kahwa waiting in our suite.', true, false],
      ['Sebastian Weber', 5, 'Michelin-level charcoal wagyu & sommelier service', 'Best dinner in Geneva this season — the bone marrow brioche starter and A5 tenderloin were extraordinary.', false, false],
    ] as const;
    for (let idx = 0; idx < reviewSeeds.length; idx++) {
      const [rName, rating, title, comment, pub, feat] = reviewSeeds[idx];
      await tx.query(
        `INSERT INTO reviews (hotel_id, guest_id, reviewer_name, rating, title, comment, is_published, is_featured)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [hotelId, guestIds[idx % guestIds.length], rName, rating, title, comment, pub, feat]
      );
    }

    await tx.query(
      `INSERT INTO offers (hotel_id, title, slug, subtitle, description, offer_type, discount_percentage, promo_code, valid_from, valid_to, image_url, terms)
       VALUES
       ($1, 'The Winter Sanctuary Escape', 'winter-sanctuary-escape', 'Save 20% + Complimentary Thermal Ritual', 'Reserve three or more consecutive nights in any Deluxe, Superior, or Suite residence and enjoy 20% off nightly rates alongside two 60-minute Thermal Sanctuary passes.', 'seasonal', 20.00, 'HORIZON20', $2, $3, '/images/spa-sanctuary.jpg', 'Valid on direct bookings. Subject to availability.'),
       ($1, 'Gastronomic Suite & Tasting Journey', 'gastronomic-suite-journey', 'Chef Tasting Dinner for Two Included', 'Pair a Junior or Presidential Suite stay with Chef Laurent Moreau''s five-course tasting menu at L''Horizon Signature Dining and chauffeured airport arrival.', 'package', 15.00, 'GOURMET15', $2, $3, '/images/restaurant-interior.jpg', 'Includes breakfast daily and tasting dinner once per stay.'),
       ($1, 'Royal Courtyard Weekend Retreat', 'courtyard-weekend-retreat', 'Complimentary Late Check-out & Breakfast', 'Unwind across Friday to Sunday with artisanal morning breakfast service and guaranteed 15:00 late departure.', 'dining', 10.00, 'WEEKEND10', $2, $3, '/images/hotel-lobby.jpg', 'Applicable Friday through Sunday.'),
       ($1, 'Thermal Wellness & Hydrotherapy Immersion', 'thermal-wellness-immersion', '25% Off Spa Rituals on Midweek Stays', 'Book Tuesday through Thursday to receive 25% privilege across all Alpine Basalt Stone and 24K Cellular Lift therapies.', 'spa', 25.00, 'THERMAL25', $2, $3, '/images/pool-thermal.jpg', 'Valid Tuesday–Thursday with confirmed room booking.'),
       ($1, 'Executive Extended Residence Privilege', 'executive-extended-residence', 'Complimentary Airport Chauffeur & Laundry', 'Stays of five nights or longer in Executive or Junior Suites include round-trip Mercedes-Maybach airport transfers and complimentary valet pressing.', 'seasonal', 18.00, 'EXEC18', $2, $3, '/images/room-executive.jpg', 'Minimum 5-night consecutive stay.')`,
      [hotelId, addDays(today, -10), addDays(today, 120)]
    );

    await tx.query(
      `INSERT INTO news_articles (hotel_id, title, slug, excerpt, content, category, image_url, author_name)
       VALUES
       ($1, 'Grand Horizon Unveils the Refurbished Thermal Basalt Sanctuary', 'thermal-basalt-sanctuary-unveiled', 'Our subterranean spa expansion introduces mineral vitality pools, cedar saunas, and bespoke Swiss cellular rituals.', 'Designed by Milanese stone artisans, the newly expanded Thermal Sanctuary invites guests into hushed basalt chambers illuminated by floating candlelight. Featuring private couples suites, cryo-botanical facials, and herbal kahwa lounges, wellness at Grand Horizon enters a new era.', 'Wellness', '/images/spa-sanctuary.jpg', 'Isabelle Chen'),
       ($1, 'Autumn-Winter Tasting Menu Debuts at L''Horizon Signature Dining', 'autumn-winter-tasting-menu', 'Chef Laurent Moreau presents a seven-act celebration of A5 Wagyu, wild morels, and alpine saffron.', 'Celebrating provenance and charcoal precision, our new seasonal tasting journey unites European classical sauces with smoky subcontinental spice reductions crafted over aged oak embers.', 'Culinary', '/images/dish-steak.jpg', 'Chef Laurent Moreau'),
       ($1, 'Hosting Diplomatic Galas in the Sovereign Ballroom', 'sovereign-ballroom-galas', 'Inside our bespoke event architecture engineered for candlelit banquets and executive summits.', 'With hand-blown champagne glass chandeliers, concealed acoustic tuning, and dedicated valet arrival, the Sovereign Ballroom adapts seamlessly from 300-guest galas to intimate diplomatic roundtables.', 'Events', '/images/banquet-hall.jpg', 'Grand Horizon Editorial'),
       ($1, 'Lakeview Chauffeur Fleet Adds Custom Electric Maybachs', 'electric-maybach-chauffeur-fleet', 'Zero-emission private Geneva Airport transfers now operate around the clock for Suite residents.', 'Every Junior and Presidential Suite reservation includes seamless tarmac-to-portico concierge arrivals in whispered electric comfort.', 'Hospitality', '/images/hotel-exterior.jpg', 'Julian Vance'),
       ($1, 'The Brass Courtyard Introduces Late-Night Charcoal & Kahwa Service', 'brass-courtyard-late-night', 'Enjoy saffron dum biryani, copper-wok karahi, and spiced cardamom kahwa until 01:00 daily.', 'Inspired by royal heritage hospitality, the Courtyard Pavilion extends charcoal grill and artisanal elixir service into the late evening hours.', 'Culinary', '/images/dish-biryani.jpg', 'Chef Tariq Mahmood')`,
      [hotelId]
    );

    const roleNotifs: Array<[string, string, string, string, string]> = [
      ['super_admin', 'reservation', '8 Arrivals Scheduled Today', 'Front desk has 8 confirmed VIP and standard check-ins prepared for today.', '/admin/front-desk'],
      ['super_admin', 'inventory', 'Low Stock Alert: 4 Vault Items', 'Black Perigord Truffles and Saffron Elixir Base have crossed reorder thresholds.', '/admin/inventory'],
      ['hotel_owner', 'payment', 'Monthly Revenue Milestone Reached', 'Collected folio & dining revenue exceeded forecast across all 6 suite categories.', '/admin/reports?tab=financial'],
      ['hotel_manager', 'housekeeping', '2 Suites Ready for VIP Inspection', 'Rooms 402 and 403 completed deep cleaning and await final sign-off.', '/admin/housekeeping'],
      ['receptionist', 'reservation', 'VIP Early Arrival — Room 101', 'Sophia Kensington requested feather pillows and 13:00 early check-in.', '/admin/front-desk'],
      ['front_desk_supervisor', 'reservation', 'Today Arrivals & Departures Ready', 'All registration cards and key encoders verified for afternoon wave.', '/admin/reservations'],
      ['restaurant_manager', 'kitchen', 'Evening Tasting Reservations Full', 'L\'Horizon Signature Dining is at 92% capacity for the 20:00 seating.', '/admin/restaurant'],
      ['waiter', 'kitchen', 'Table T-02 Order Ready for Service', 'Kitchen marked ORD-202604 ready at the pass.', '/admin/pos'],
      ['cashier', 'payment', '5 Open POS Tickets Pending Settlement', 'Tables T-01 through T-04 await folio link or card settlement.', '/admin/pos'],
      ['kitchen_manager', 'inventory', 'Truffle Stock Below 5 kg Threshold', 'Review recipe consumption and PO-2026-001 replenishment.', '/admin/kitchen'],
      ['kitchen_staff', 'kitchen', 'Rush Order ORD-202601 Received', 'Table T-01 priority order awaits acceptance on Kitchen Display.', '/admin/kitchen'],
      ['housekeeping_manager', 'housekeeping', 'Urgent Turnover — Room 405', 'Back-to-back VIP departure requires immediate attendant dispatch.', '/admin/housekeeping'],
      ['housekeeping_staff', 'housekeeping', 'Room 402 Checklist Assigned', 'Strip linens and replenish Acqua Botanica amenities.', '/admin/housekeeping'],
      ['accountant', 'payment', 'Payroll & 5 Expenses Ready for Review', 'Monthly salary batch and utility invoices posted to the ledger.', '/admin/billing'],
      ['hr_manager', 'system', '3 Pending Leave Requests', 'Staff annual leave applications require manager approval.', '/admin/attendance'],
      ['inventory_manager', 'inventory', 'PO-2026-004 Expected Delivery', 'Swiss Pure Eco Cleaning shipment scheduled for Vault B1 intake.', '/admin/purchases'],
      ['maintenance_staff', 'maintenance', 'Critical Thermal Pump Work Order', 'MNT-2026-005 awaiting SKF bearing installation in Spa Wing B1.', '/admin/maintenance'],
      ['spa_manager', 'system', '6 Thermal Ritual Bookings Scheduled', 'Private Thermal Suite & Hammam guest arrives at 14:00.', '/admin/spa'],
    ];
    for (const [tRole, nType, title, msg, link] of roleNotifs) {
      const targetProfileId = userIdByRole.get(tRole) || adminUserId;
      await tx.query(
        `INSERT INTO notifications (hotel_id, user_id, target_role, type, title, message, link)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [hotelId, targetProfileId, tRole, nType, title, msg, link]
      );
    }

    const auditSeeds = [
      [adminUserId, 'SYSTEM_BOOTSTRAP', 'hotel', hotelId, { status: 'initialized' }],
      [userIdByRole.get('receptionist')!, 'CHECK_IN_COMPLETED', 'room', allRooms[0].id, { roomNumber: allRooms[0].roomNumber }],
      [userIdByRole.get('waiter')!, 'POS_ORDER_DISPATCHED', 'order', 'ORD-202601', { table: 'T-01' }],
      [userIdByRole.get('kitchen_staff')!, 'KDS_STATUS_UPDATED', 'kitchen_order', 'ORD-202602', { status: 'accepted' }],
      [userIdByRole.get('housekeeping_manager')!, 'HOUSEKEEPING_ASSIGNED', 'room', allRooms[37].id, { attendant: 'EMP-010' }],
      [userIdByRole.get('accountant')!, 'EXPENSE_APPROVED', 'expense', 'EXP-2026-004', { amount: 2950 }],
      [userIdByRole.get('inventory_manager')!, 'PO_ISSUED', 'purchase_order', 'PO-2026-004', { supplier: 'Swiss Pure Eco Cleaning' }],
      [userIdByRole.get('spa_manager')!, 'SPA_APPOINTMENT_CONFIRMED', 'spa_appointment', 'SPA-2026-001', { time: '16:00' }],
    ] as const;
    for (const [actorId, act, eType, eId, payload] of auditSeeds) {
      await tx.query(
        `INSERT INTO audit_logs (hotel_id, user_id, action, entity_type, entity_id, new_values)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
        [hotelId, actorId, act, eType, String(eId), JSON.stringify(payload)]
      );
    }

    await tx.query(
      `INSERT INTO contact_inquiries (hotel_id, name, email, phone, subject, message, status) VALUES
       ($1, 'Lady Eleanor Vance', 'eleanor.vance@example.com', '+44 20 7946 0101', 'Private Presidential Suite Buyout', 'Inquiring about booking all three Penthouse suites for a diplomatic delegation in June.', 'new'),
       ($1, 'Marc-Olivier Dubois', 'mo.dubois@geneva-private.ch', '+41 22 810 4422', 'Sovereign Ballroom Charity Gala', 'Requesting seasonal banquet tasting menus for 240 guests.', 'in_review'),
       ($1, 'Dr. Amina Patel', 'amina.patel@example.com', '+971 50 482 1190', 'Thermal Sanctuary Couples Retreat', 'Can we reserve the Private Thermal Suite after 19:00?', 'replied'),
       ($1, 'Kenji Takahashi', 'k.takahashi@tokyo-capital.jp', '+81 3 5550 1920', 'Airport Chauffeur & Early Arrival', 'Flight LX161 lands at 07:15; please confirm Maybach transfer.', 'replied'),
       ($1, 'Sofia Rossi', 'sofia.rossi@atelier-milano.it', '+39 02 994 8811', 'Dietary Allergen Menu Request', 'Checking gluten-free and dairy-free options for Chef Laurent tasting menu.', 'new')`,
      [hotelId]
    );

    await tx.query(
      `INSERT INTO newsletter_subscribers (hotel_id, email, full_name) VALUES
       ($1, 'concierge.circle1@example.com', 'Lady Victoria Ashworth'),
       ($1, 'concierge.circle2@example.com', 'Dr. Tariq Al-Sulaiman'),
       ($1, 'concierge.circle3@example.com', 'Jean-Baptiste Moreau'),
       ($1, 'concierge.circle4@example.com', 'Sophia Kensington'),
       ($1, 'concierge.circle5@example.com', 'Henrik Lindholm')`,
      [hotelId]
    );

    return {
      seeded: true,
      summary: {
        roomTypes: roomTypeIds.length,
        rooms: allRooms.length,
        menuItems: foodItemIds.length,
        employees: allEmpIds.length,
        suppliers: supplierIds.length,
        guests: guestIds.length,
        reservations: resSeq - 1,
      },
    };
  });
}

if (require.main === module) {
  const force = process.argv.includes('--force');
  seedDatabase({ force })
    .then((res) => {
      console.log('Seed complete:', JSON.stringify(res));
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
