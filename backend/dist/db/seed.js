import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb, withTransaction } from './pool.js';
import { runMigrations } from './migrate.js';
import { ALL_PERMISSIONS, ROLE_DEFINITIONS } from '../config/rbac.js';
import { encryptSensitive } from '../utils/crypto.js';
function addDays(base, days) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
export async function seedDatabase() {
    await runMigrations();
    const db = await getDb();
    const counts = await db.query(`SELECT
       (SELECT COUNT(*)::int FROM hotels) AS hotels_count,
       (SELECT COUNT(*)::int FROM restaurants) AS restaurants_count,
       (SELECT COUNT(*)::int FROM food_items) AS items_count,
       (SELECT COUNT(*)::int FROM rooms) AS rooms_count,
       (SELECT COUNT(*)::int FROM reservations) AS reservations_count`);
    const c = counts.rows[0];
    if (c &&
        c.hotels_count > 0 &&
        c.restaurants_count > 0 &&
        c.items_count > 0 &&
        c.rooms_count > 0 &&
        c.reservations_count > 0) {
        return { seeded: false, summary: {} };
    }
    if (c && (c.hotels_count > 0 || c.items_count > 0 || c.rooms_count > 0)) {
        await db.exec('TRUNCATE TABLE hotels, roles, permissions, amenities CASCADE');
    }
    const passwordHash = await bcrypt.hash('HorizonDemo2026!', 10);
    const today = new Date();
    const todayStr = addDays(today, 0);
    return withTransaction(async (tx) => {
        // 1. Hotel & Settings
        const hotelRes = await tx.query(`INSERT INTO hotels (
        name, slug, tagline, description, email, phone, address, city, country,
        postal_code, latitude, longitude, star_rating, currency, timezone,
        check_in_time, check_out_time, hero_image_url
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 5, 'USD', 'UTC',
        '15:00:00', '12:00:00', '/images/hero-suite.jpg'
      ) RETURNING id`, [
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
        ]);
        const hotelId = hotelRes.rows[0].id;
        await tx.query(`INSERT INTO hotel_settings (
        hotel_id, tax_rate, service_charge_rate, early_check_in_fee, late_check_out_fee,
        cancellation_window_hours, deposit_percentage, allow_online_booking, allow_room_service,
        email_notifications_enabled, payment_provider, map_embed_config
      ) VALUES ($1, 12.00, 5.00, 75.00, 95.00, 48, 25.00, true, true, true, 'mock_sandbox', $2)`, [
            hotelId,
            JSON.stringify({ lat: 46.2044, lng: 6.1432, zoom: 15, label: 'Grand Horizon Luxury Hotel' }),
        ]);
        // 2. Permissions & Roles
        const permMap = new Map();
        for (const perm of ALL_PERMISSIONS) {
            const res = await tx.query(`INSERT INTO permissions (code, module, name) VALUES ($1, $2, $3) RETURNING id`, [perm.code, perm.module, perm.name]);
            permMap.set(perm.code, res.rows[0].id);
        }
        const roleMap = new Map();
        for (const role of ROLE_DEFINITIONS) {
            const rRes = await tx.query(`INSERT INTO roles (name, slug, description, is_system) VALUES ($1, $2, $3, true) RETURNING id`, [role.name, role.slug, role.description]);
            const roleId = rRes.rows[0].id;
            roleMap.set(role.slug, roleId);
            for (const permCode of role.permissions) {
                const pid = permMap.get(permCode);
                if (pid) {
                    await tx.query(`INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2)`, [roleId, pid]);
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
        const userIdByRole = new Map();
        for (const u of demoUsers) {
            const pRes = await tx.query(`INSERT INTO profiles (full_name, email, password_hash, phone, default_hotel_id, email_verified, is_active)
         VALUES ($1, $2, $3, $4, $5, true, true) RETURNING id`, [u.name, u.email, passwordHash, u.phone, hotelId]);
            const pid = pRes.rows[0].id;
            userIdByRole.set(u.role, pid);
            const rid = roleMap.get(u.role);
            await tx.query(`INSERT INTO user_roles (user_id, role_id, hotel_id) VALUES ($1, $2, $3)`, [pid, rid, hotelId]);
        }
        const adminUserId = userIdByRole.get('super_admin');
        // 4. Tax Rates & Expense Categories
        const taxRoom = await tx.query(`INSERT INTO tax_rates (hotel_id, name, code, rate_percentage, applies_to, is_default)
       VALUES ($1, 'Hospitality VAT', 'HOTEL-VAT-12', 12.00, 'rooms', true) RETURNING id`, [hotelId]);
        const taxDining = await tx.query(`INSERT INTO tax_rates (hotel_id, name, code, rate_percentage, applies_to, is_default)
       VALUES ($1, 'Culinary Service Tax', 'DINING-TAX-8', 8.00, 'restaurant', false) RETURNING id`, [hotelId]);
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
        const expCatMap = new Map();
        for (const [name, code] of expCats) {
            const res = await tx.query(`INSERT INTO expense_categories (hotel_id, name, code) VALUES ($1, $2, $3) RETURNING id`, [hotelId, name, code]);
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
        const amenityMap = new Map();
        for (const [name, slug, icon, cat] of amenityList) {
            const aRes = await tx.query(`INSERT INTO amenities (name, slug, icon, category) VALUES ($1, $2, $3, $4) RETURNING id`, [name, slug, icon, cat]);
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
        const roomTypeIds = [];
        const allRooms = [];
        for (let idx = 0; idx < roomTypeConfigs.length; idx++) {
            const cfg = roomTypeConfigs[idx];
            const rtRes = await tx.query(`INSERT INTO room_types (
          hotel_id, name, slug, short_description, description, base_price,
          extra_adult_price, extra_child_price, max_adults, max_children,
          bed_configuration, size_sqm, featured, image_url, sort_order
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`, [
                hotelId, cfg.name, cfg.slug, cfg.short, cfg.desc, cfg.price,
                cfg.extraAdult, cfg.extraChild, cfg.adults, cfg.children,
                cfg.bed, cfg.sqm, cfg.featured, cfg.image, idx + 1,
            ]);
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
            await tx.query(`INSERT INTO room_images (hotel_id, room_type_id, image_url, caption, is_primary, sort_order) VALUES
         ($1, $2, $3, $4, true, 1),
         ($1, $2, $5, $6, false, 2),
         ($1, $2, '/images/spa-sanctuary.jpg', 'Complimentary Thermal Sanctuary Access', false, 3)`, [hotelId, rtId, cfg.image, `${cfg.name} Primary Interior`, extraImg, `${cfg.name} Evening Ambiance`]);
            for (let r = 1; r <= cfg.count; r++) {
                const roomNo = String(cfg.roomPrefix + r);
                const wing = r % 2 === 0 ? 'Lakeview Wing' : 'Courtyard Wing';
                const roomRes = await tx.query(`INSERT INTO rooms (hotel_id, room_type_id, room_number, floor, wing, status, housekeeping_status)
           VALUES ($1, $2, $3, $4, $5, 'available', 'ready') RETURNING id`, [hotelId, rtId, roomNo, cfg.floorStart, wing]);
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
        // Seasonal Rates
        await tx.query(`INSERT INTO room_rate_seasons (hotel_id, name, start_date, end_date, multiplier, is_active)
       VALUES
       ($1, 'Alpine Winter Gala Season', $2, $3, 1.200, true),
       ($1, 'Mediterranean Spring Escape', $4, $5, 1.100, true)`, [hotelId, addDays(today, 20), addDays(today, 60), addDays(today, 90), addDays(today, 150)]);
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
        const deptMap = new Map();
        const posMap = new Map();
        for (const [name, code] of deptConfigs) {
            const dRes = await tx.query(`INSERT INTO departments (hotel_id, name, code, description) VALUES ($1, $2, $3, $4) RETURNING id`, [hotelId, name, code, `${name} division at Grand Horizon Luxury Hotel`]);
            const deptId = dRes.rows[0].id;
            deptMap.set(code, deptId);
            const pRes = await tx.query(`INSERT INTO positions (hotel_id, department_id, title, base_salary_min, base_salary_max)
         VALUES ($1, $2, $3, 3200, 12500) RETURNING id`, [hotelId, deptId, `${name.split('&')[0].trim()} Specialist`]);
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
        ];
        const employeeMap = new Map();
        const allEmpIds = [];
        for (const [code, fullName, email, deptCode, salary, profileId] of employeeSeeds) {
            const deptId = deptMap.get(deptCode);
            const posId = posMap.get(deptCode);
            const eRes = await tx.query(`INSERT INTO employees (
          hotel_id, profile_id, employee_code, full_name, email, phone, address,
          department_id, position_id, joining_date, salary, employment_status
        ) VALUES ($1, $2, $3, $4, $5, '+41 22 819 4100', 'Geneva, Switzerland', $6, $7, '2024-03-15', $8, 'active')
        RETURNING id`, [hotelId, profileId, code, fullName, email, deptId, posId, salary]);
            employeeMap.set(code, eRes.rows[0].id);
            allEmpIds.push(eRes.rows[0].id);
        }
        const morningShift = await tx.query(`INSERT INTO shifts (hotel_id, department_id, name, start_time, end_time) VALUES ($1, $2, 'Morning Shift', '07:00', '15:00') RETURNING id`, [hotelId, deptMap.get('FRONT_OFFICE')]);
        const eveningShift = await tx.query(`INSERT INTO shifts (hotel_id, department_id, name, start_time, end_time) VALUES ($1, $2, 'Evening Shift', '15:00', '23:00') RETURNING id`, [hotelId, deptMap.get('FNB')]);
        for (let i = 0; i < allEmpIds.length; i++) {
            await tx.query(`INSERT INTO attendance (hotel_id, employee_id, shift_id, attendance_date, clock_in, status, hours_worked)
         VALUES ($1, $2, $3, $4, NOW() - INTERVAL '4 hours', $5, 8.00)`, [
                hotelId,
                allEmpIds[i],
                i % 2 === 0 ? morningShift.rows[0].id : eveningShift.rows[0].id,
                todayStr,
                i === 18 ? 'on_leave' : i % 9 === 0 ? 'late' : 'present',
            ]);
        }
        // Payroll records for last month
        const payStart = addDays(today, -30);
        const payEnd = addDays(today, -1);
        for (let i = 0; i < 12; i++) {
            const sal = Number(employeeSeeds[i][4]);
            const allow = 250;
            const tax = Math.round(sal * 0.14 * 100) / 100;
            const net = Math.round((sal + allow - tax) * 100) / 100;
            await tx.query(`INSERT INTO payroll_records (hotel_id, employee_id, pay_period_start, pay_period_end, base_salary, allowances, tax_withheld, net_salary, status, payment_date, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'paid', $9, $10)`, [hotelId, allEmpIds[i], payStart, payEnd, sal, allow, tax, net, todayStr, adminUserId]);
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
        const supplierIds = [];
        for (const [name, person, email, phone] of supplierSeeds) {
            const sRes = await tx.query(`INSERT INTO suppliers (hotel_id, name, contact_person, email, phone, address)
         VALUES ($1, $2, $3, $4, $5, 'Commercial Logistics Park, Geneva') RETURNING id`, [hotelId, name, person, email, phone]);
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
        const invCatMap = new Map();
        for (const [name, slug] of invCats) {
            const cRes = await tx.query(`INSERT INTO inventory_categories (hotel_id, name, slug) VALUES ($1, $2, $3) RETURNING id`, [hotelId, name, slug]);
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
        ];
        const invItemMap = new Map();
        for (const [sku, name, catSlug, supIdx, unit, stock, reorder, cost] of invSeeds) {
            const iRes = await tx.query(`INSERT INTO inventory_items (
          hotel_id, category_id, supplier_id, sku, name, unit, current_stock, reorder_level, unit_cost, storage_location
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Central Vault B1') RETURNING id`, [hotelId, invCatMap.get(catSlug), supplierIds[supIdx], sku, name, unit, stock, reorder, cost]);
            invItemMap.set(sku, iRes.rows[0].id);
            await tx.query(`INSERT INTO inventory_movements (hotel_id, inventory_item_id, movement_type, quantity_delta, stock_before, stock_after, unit_cost, reason, performed_by)
         VALUES ($1, $2, 'receipt', $3, 0, $3, $4, 'Initial opening vault stock', $5)`, [hotelId, iRes.rows[0].id, stock, cost, adminUserId]);
        }
        // 8. 2 Restaurants, 20 Tables, 11 Food Categories, 60 Food Menu Items
        const rest1 = await tx.query(`INSERT INTO restaurants (hotel_id, name, slug, cuisine_type, description, opening_hours, location, capacity, image_url)
       VALUES ($1, 'L''Horizon Signature Dining', 'lhorizon-signature', 'Contemporary Continental & Royal Grill',
       'Candlelit fine dining celebrating heritage cuts, alpine botanicals, and Grand Horizon cellar vintages.',
       '07:00 – 23:30 Daily', 'Ground Level Courtyard Wing', 84, '/images/restaurant-interior.jpg') RETURNING id`, [hotelId]);
        const rest2 = await tx.query(`INSERT INTO restaurants (hotel_id, name, slug, cuisine_type, description, opening_hours, location, capacity, image_url)
       VALUES ($1, 'The Brass Courtyard & Hearth', 'brass-courtyard', 'Royal Pakistani, Charcoal BBQ & Artisanal Lounge',
       'Live charcoal tandoor theater, slow-cooked saffron handis, and botanical elixirs beneath limestone arches.',
       '12:00 – 01:00 Daily', 'Terrace Pavilion', 64, '/images/restaurant-lounge.jpg') RETURNING id`, [hotelId]);
        const rest1Id = rest1.rows[0].id;
        const rest2Id = rest2.rows[0].id;
        const tableIds = [];
        for (let t = 1; t <= 12; t++) {
            const tRes = await tx.query(`INSERT INTO restaurant_tables (hotel_id, restaurant_id, table_number, capacity, location, status)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [
                hotelId,
                rest1Id,
                `T-${String(t).padStart(2, '0')}`,
                t <= 4 ? 2 : t <= 9 ? 4 : 6,
                t <= 6 ? 'Main Dining Room' : 'Window Alcove',
                t === 2 || t === 5 ? 'occupied' : t === 8 ? 'reserved' : 'available',
            ]);
            tableIds.push(tRes.rows[0].id);
        }
        for (let t = 1; t <= 8; t++) {
            const tRes = await tx.query(`INSERT INTO restaurant_tables (hotel_id, restaurant_id, table_number, capacity, location, status)
         VALUES ($1, $2, $3, $4, 'Courtyard Terrace', $5) RETURNING id`, [hotelId, rest2Id, `C-${String(t).padStart(2, '0')}`, t <= 4 ? 4 : 6, t === 1 ? 'occupied' : 'available']);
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
        ];
        const foodCatMap = new Map();
        for (let i = 0; i < foodCats.length; i++) {
            const [name, slug, rId] = foodCats[i];
            const fcRes = await tx.query(`INSERT INTO food_categories (hotel_id, restaurant_id, name, slug, sort_order) VALUES ($1, $2, $3, $4, $5) RETURNING id`, [hotelId, rId, name, slug, i + 1]);
            foodCatMap.set(slug, fcRes.rows[0].id);
        }
        // Exactly 60 curated menu items across all 11 categories!
        const menuItemsSeed = [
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
        const foodItemIds = [];
        for (let idx = 0; idx < menuItemsSeed.length; idx++) {
            const [name, catSlug, price, prepMins, img, tags, isSpecial] = menuItemsSeed[idx];
            const rId = ['pakistani-cuisine', 'fast-food', 'bbq', 'beverages'].includes(catSlug) ? rest2Id : rest1Id;
            const slug = `${catSlug}-${idx + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`;
            const fiRes = await tx.query(`INSERT INTO food_items (
          hotel_id, restaurant_id, category_id, name, slug, description, image_url,
          price, cost_price, ingredients_summary, preparation_minutes, tax_rate_id,
          tax_percentage, dietary_tags, is_special, is_available, sort_order
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,8.00,$13,$14,true,$15) RETURNING id`, [
                hotelId, rId, foodCatMap.get(catSlug), name, slug,
                `Prepared to order using prime seasonal ingredients at Grand Horizon (${name}).`,
                img, price, Math.round(price * 0.32 * 100) / 100,
                'Seasonal artisan produce, estate herbs, clarified butter, signature spice reduction.',
                prepMins, diningTaxId, tags, isSpecial, idx + 1,
            ]);
            foodItemIds.push({ id: fiRes.rows[0].id, name, price, taxPct: 8 });
        }
        // Link key recipes to inventory items for automatic recipe stock consumption
        const wagyuRecipe = await tx.query(`INSERT INTO recipes (hotel_id, food_item_id, yield_quantity, instructions) VALUES ($1, $2, 1, 'Sear over binchotan charcoal, rest 6 mins, finish with truffle jus') RETURNING id`, [hotelId, foodItemIds[15].id]);
        await tx.query(`INSERT INTO recipe_ingredients (recipe_id, inventory_item_id, quantity_required, unit) VALUES ($1, $2, 0.250, 'kg'), ($1, $3, 0.020, 'kg')`, [wagyuRecipe.rows[0].id, invItemMap.get('SKU-F01'), invItemMap.get('SKU-F04')]);
        const biryaniRecipe = await tx.query(`INSERT INTO recipes (hotel_id, food_item_id, yield_quantity, instructions) VALUES ($1, $2, 1, 'Layer lamb shoulder with saffron basmati and seal in dough') RETURNING id`, [hotelId, foodItemIds[21].id]);
        await tx.query(`INSERT INTO recipe_ingredients (recipe_id, inventory_item_id, quantity_required, unit) VALUES ($1, $2, 0.300, 'kg'), ($1, $3, 0.250, 'kg')`, [biryaniRecipe.rows[0].id, invItemMap.get('SKU-F03'), invItemMap.get('SKU-F06')]);
        // 9. 100 Sample Guests (index 0 linked to demo guest profile)
        const firstNames = ['Sophia', 'Alexander', 'Elena', 'Marcus', 'Layla', 'Tariq', 'Charlotte', 'Henrik', 'Amina', 'Sebastian'];
        const lastNames = ['Kensington', 'Vonder', 'Al-Fayed', 'Beaumont', 'Lindqvist', 'Qureshi', 'Moretti', 'Takahashi', 'Sterling', 'Delacroix'];
        const countries = ['United Kingdom', 'Switzerland', 'United States', 'UAE', 'Pakistan', 'France', 'Japan', 'Germany', 'Italy', 'Canada'];
        const guestIds = [];
        for (let i = 0; i < 100; i++) {
            const fn = firstNames[i % 10];
            const ln = lastNames[Math.floor(i / 10) % 10];
            const fullName = i === 0 ? 'Sophia Kensington' : `${fn} ${ln} ${i > 9 ? `#${i}` : ''}`.trim();
            const email = i === 0 ? 'guest@grandhorizonhotel.com' : `guest.${i + 1}@example.com`;
            const rawId = `PP-${784200 + i}`;
            const gRes = await tx.query(`INSERT INTO guests (
          hotel_id, profile_id, full_name, email, phone, address, country,
          id_type, id_number_encrypted, id_last4, vip_status, preferences, special_requirements
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,'passport',$8,$9,$10,$11,$12) RETURNING id`, [
                hotelId,
                i === 0 ? userIdByRole.get('guest') : null,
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
            ]);
            guestIds.push(gRes.rows[0].id);
        }
        // 10. 150 Non-Overlapping Sample Reservations + Folios + Invoices + Payments
        // Assign 3 historical / active / upcoming slots per room across the 50 rooms (50 * 3 = 150 reservations)
        let resSeq = 1;
        let invSeq = 1;
        let paySeq = 1;
        for (let rIdx = 0; rIdx < allRooms.length; rIdx++) {
            const room = allRooms[rIdx];
            // Slot A: Historical Checked-Out stay (past 90..15 days)
            // Slot B: Current / Today / Active operational status across room slices
            // Slot C: Future Confirmed or Pending stay (+10..+45 days)
            const histOffset = -85 + (rIdx % 25) * 3;
            const slots = [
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
                if (slot.status === 'checked_out')
                    paidAmt = totalAmt;
                else if (slot.status === 'checked_in' || slot.status === 'confirmed')
                    paidAmt = depositReq;
                const balanceDue = Math.round((totalAmt - paidAmt) * 100) / 100;
                const resNo = `GH-${String(2026000 + resSeq)}`;
                resSeq++;
                const resRow = await tx.query(`INSERT INTO reservations (
            hotel_id, reservation_number, guest_id, source, booking_type, status,
            check_in_date, check_out_date, nights, adults, children,
            subtotal_amount, extra_guest_amount, discount_amount, tax_amount,
            total_amount, deposit_required, paid_amount, balance_due, special_requests, created_by
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) RETURNING id`, [
                    hotelId, resNo, guestId, slot.source,
                    slot.source === 'corporate' ? 'corporate' : 'individual',
                    slot.status, checkIn, checkOut, slot.nights, adults, children,
                    subtotal, extraGuestAmt, discountAmt, taxAmt, totalAmt, depositReq, paidAmt, balanceDue,
                    resSeq % 3 === 0 ? 'Late arrival concierge welcome & hypoallergenic pillows' : null,
                    adminUserId,
                ]);
                const reservationId = resRow.rows[0].id;
                await tx.query(`INSERT INTO reservation_rooms (
            reservation_id, room_id, room_type_id, check_in_date, check_out_date,
            nightly_rate_snapshot, extra_guest_rate_snapshot, tax_rate_snapshot, subtotal_snapshot, status, assigned_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,12.00,$8,$9,NOW())`, [reservationId, room.id, room.roomTypeId, checkIn, checkOut, room.price, extraGuestAmt, subtotal, slot.status]);
                await tx.query(`INSERT INTO reservation_guests (reservation_id, guest_id, is_primary, full_name, id_verified)
           VALUES ($1, $2, true, $3, $4)`, [reservationId, guestId, guestIdx === 0 ? 'Sophia Kensington' : `Guest ${guestIdx + 1}`, slot.status !== 'pending']);
                const folioRes = await tx.query(`INSERT INTO guest_folios (
            hotel_id, folio_number, reservation_id, guest_id, status,
            total_charges, total_discounts, total_taxes, total_paid, balance_due
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`, [
                    hotelId, `FOL-${resNo}`, reservationId, guestId,
                    slot.status === 'checked_out' ? 'settled' : 'open',
                    subtotal + extraGuestAmt, discountAmt, taxAmt, paidAmt, balanceDue,
                ]);
                const folioId = folioRes.rows[0].id;
                await tx.query(`INSERT INTO folio_items (folio_id, hotel_id, category, reference_type, reference_id, description, quantity, unit_price, discount_amount, tax_amount, total_amount, posted_by)
           VALUES ($1,$2,'room_charge','reservation',$3,$4,$5,$6,$7,$8,$9,$10)`, [folioId, hotelId, reservationId, `Room ${room.roomNumber} Accommodation (${slot.nights} nights)`, slot.nights, room.price, discountAmt, taxAmt, totalAmt, adminUserId]);
                if (slot.status === 'checked_in') {
                    await tx.query(`UPDATE rooms SET status = 'occupied', housekeeping_status = 'clean' WHERE id = $1`, [room.id]);
                    await tx.query(`INSERT INTO check_ins (hotel_id, reservation_id, guest_id, room_id, checked_in_by, id_type_verified, id_last4_verified, registration_card_no, deposit_collected)
             VALUES ($1,$2,$3,$4,$5,'passport','4200',$6,$7)`, [hotelId, reservationId, guestId, room.id, userIdByRole.get('receptionist'), `REG-${resNo}`, paidAmt]);
                }
                else if (slot.status === 'confirmed' && slot.offsetIn === 0) {
                    await tx.query(`UPDATE rooms SET status = 'reserved', housekeeping_status = 'ready' WHERE id = $1`, [room.id]);
                }
                if (paidAmt > 0 && slot.status !== 'cancelled') {
                    const invNo = `INV-${String(2026000 + invSeq++)}`;
                    const invStatus = balanceDue <= 0 ? 'paid' : 'partially_paid';
                    const invRow = await tx.query(`INSERT INTO invoices (
              hotel_id, invoice_number, folio_id, reservation_id, guest_id,
              issue_date, due_date, status, subtotal, discount_amount, tax_amount,
              total_amount, paid_amount, balance_due, created_by
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`, [
                        hotelId, invNo, folioId, reservationId, guestId,
                        checkIn, checkOut, invStatus, subtotal + extraGuestAmt, discountAmt, taxAmt,
                        totalAmt, paidAmt, balanceDue, adminUserId,
                    ]);
                    const invoiceId = invRow.rows[0].id;
                    await tx.query(`INSERT INTO invoice_items (invoice_id, description, category, quantity, unit_price, discount_amount, tax_amount, total_amount)
             VALUES ($1,$2,'room_charge',$3,$4,$5,$6,$7)`, [invoiceId, `Room ${room.roomNumber} (${checkIn} to ${checkOut})`, slot.nights, room.price, discountAmt, taxAmt, totalAmt]);
                    const payRef = `PAY-${String(2026000 + paySeq++)}`;
                    const methods = ['credit_card', 'online_payment', 'bank_transfer', 'debit_card', 'cash'];
                    const pMethod = methods[paySeq % methods.length];
                    const pRow = await tx.query(`INSERT INTO payments (
              hotel_id, payment_reference, idempotency_key, invoice_id, folio_id,
              reservation_id, guest_id, amount, payment_method, provider, status, received_by, paid_at
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'internal','succeeded',$10,$11) RETURNING id`, [hotelId, payRef, `seed-${payRef}`, invoiceId, folioId, reservationId, guestId, paidAmt, pMethod, adminUserId, `${checkIn}T15:30:00Z`]);
                    await tx.query(`INSERT INTO reservation_payments (reservation_id, payment_id, amount, is_deposit) VALUES ($1,$2,$3,$4)`, [reservationId, pRow.rows[0].id, paidAmt, balanceDue > 0]);
                    await tx.query(`INSERT INTO payment_allocations (payment_id, invoice_id, allocated_amount) VALUES ($1,$2,$3)`, [pRow.rows[0].id, invoiceId, paidAmt]);
                    if (slot.status === 'checked_out') {
                        await tx.query(`UPDATE guests SET total_spending = total_spending + $1, total_stays = total_stays + 1 WHERE id = $2`, [paidAmt, guestId]);
                    }
                }
            }
        }
        // Set a few non-occupied rooms to cleaning/maintenance for realistic operational telemetry
        await tx.query(`UPDATE rooms SET status = 'cleaning', housekeeping_status = 'dirty' WHERE id IN ($1, $2)`, [allRooms[37].id, allRooms[39].id]);
        await tx.query(`UPDATE rooms SET status = 'maintenance', housekeeping_status = 'inspection' WHERE id = $1`, [allRooms[41].id]);
        // 11. Sample Restaurant Orders, Kitchen Orders & Room Service Requests
        const orderStatuses = ['new', 'accepted', 'preparing', 'ready', 'served'];
        for (let o = 0; o < 6; o++) {
            const f1 = foodItemIds[o * 4];
            const f2 = foodItemIds[o * 4 + 1];
            const sub = f1.price + f2.price;
            const tax = Math.round(sub * 0.08 * 100) / 100;
            const tot = Math.round((sub + tax) * 100) / 100;
            const orderNo = `ORD-${202601 + o}`;
            const isRoomSvc = o === 4;
            const ordRes = await tx.query(`INSERT INTO orders (
          hotel_id, restaurant_id, order_number, order_type, table_id, room_id, waiter_id,
          status, payment_status, subtotal, tax_amount, total_amount, paid_amount
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`, [
                hotelId,
                rest1Id,
                orderNo,
                isRoomSvc ? 'room_service' : 'dine_in',
                isRoomSvc ? null : tableIds[o],
                isRoomSvc ? allRooms[0].id : null,
                userIdByRole.get('waiter'),
                o === 4 ? 'ready' : o === 5 ? 'completed' : 'sent_to_kitchen',
                o === 5 ? 'paid' : 'unpaid',
                sub, tax, tot, o === 5 ? tot : 0,
            ]);
            const ordId = ordRes.rows[0].id;
            const oi1 = await tx.query(`INSERT INTO order_items (order_id, food_item_id, item_name_snapshot, unit_price_snapshot, quantity, tax_amount, total_price)
         VALUES ($1,$2,$3,$4,1,$5,$6) RETURNING id`, [ordId, f1.id, f1.name, f1.price, Math.round(f1.price * 0.08 * 100) / 100, Math.round(f1.price * 1.08 * 100) / 100]);
            const oi2 = await tx.query(`INSERT INTO order_items (order_id, food_item_id, item_name_snapshot, unit_price_snapshot, quantity, tax_amount, total_price)
         VALUES ($1,$2,$3,$4,1,$5,$6) RETURNING id`, [ordId, f2.id, f2.name, f2.price, Math.round(f2.price * 0.08 * 100) / 100, Math.round(f2.price * 1.08 * 100) / 100]);
            const kStatus = orderStatuses[o % orderStatuses.length];
            const koRes = await tx.query(`INSERT INTO kitchen_orders (hotel_id, restaurant_id, order_id, order_number, table_or_room_label, status, priority, estimated_minutes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,22) RETURNING id`, [hotelId, rest1Id, ordId, orderNo, isRoomSvc ? `Room ${allRooms[0].roomNumber}` : `Table T-0${o + 1}`, kStatus, o === 0 ? 'rush' : 'normal']);
            await tx.query(`INSERT INTO kitchen_order_items (kitchen_order_id, order_item_id, food_item_id, item_name, quantity, status) VALUES
         ($1,$2,$3,$4,1,$5), ($1,$6,$7,$8,1,$5)`, [koRes.rows[0].id, oi1.rows[0].id, f1.id, f1.name, kStatus, oi2.rows[0].id, f2.id, f2.name]);
        }
        // Room service requests
        await tx.query(`INSERT INTO room_service_requests (hotel_id, room_id, guest_id, category, items_summary, priority, assigned_employee_id, status, charge_amount)
       VALUES
       ($1, $2, $3, 'towels_toiletries', 'Extra warm Egyptian cotton bath sheets & Acqua Botanica kit', 'high', $4, 'in_progress', 0),
       ($1, $5, $6, 'food_beverage', 'Midnight Wagyu Tenderloin & Saffron Citrus Elixir', 'normal', $7, 'pending', 112.00)`, [hotelId, allRooms[1].id, guestIds[1], employeeMap.get('EMP-010'), allRooms[2].id, guestIds[2], employeeMap.get('EMP-005')]);
        // 12. Housekeeping Tasks & Checklists
        const hkTask = await tx.query(`INSERT INTO housekeeping_tasks (hotel_id, room_id, task_type, priority, status, assigned_to, scheduled_date, notes)
       VALUES ($1, $2, 'turnover', 'high', 'dirty', $3, $4, 'VIP arrival scheduled at 15:00') RETURNING id`, [hotelId, allRooms[37].id, employeeMap.get('EMP-010'), todayStr]);
        await tx.query(`INSERT INTO housekeeping_tasks (hotel_id, room_id, task_type, priority, status, assigned_to, scheduled_date, notes)
       VALUES ($1, $2, 'deep_clean', 'normal', 'in_progress', $3, $4, 'Refresh minibar and cedar dressing room')`, [hotelId, allRooms[39].id, employeeMap.get('EMP-018'), todayStr]);
        await tx.query(`INSERT INTO housekeeping_checklists (task_id, item_label, is_completed) VALUES
       ($1, 'Strip & replace 600TC Belgian cotton linens', false),
       ($1, 'Sanitize Italian travertine bath & brass fixtures', false),
       ($1, 'Replenish Nespresso bar & Acqua Botanica amenities', false),
       ($1, 'Verify smart drapery & ambient dimming presets', false)`, [hkTask.rows[0].id]);
        // 13. Maintenance Request
        await tx.query(`INSERT INTO maintenance_requests (hotel_id, request_number, room_id, equipment_name, location, issue_description, priority, status, reported_by, assigned_technician_id, estimated_cost)
       VALUES ($1, 'MNT-2026-001', $2, 'Smart Climate Thermostat', 'Room 407 Master Salon', 'Touch panel calibration drift detected during pre-arrival inspection', 'high', 'in_progress', $3, $4, 185.00)`, [hotelId, allRooms[41].id, adminUserId, employeeMap.get('EMP-014')]);
        // 14. Spa Services, Appointments, Event Halls & Bookings
        const spaServicesSeed = [
            ['Thermal Rituals', 'Alpine Basalt Hot Stone Ceremony', 'alpine-hot-stone', '90-minute warmed river basalt stone therapy melting muscular tension with cedarwood essential oils.', 90, 240, '/images/spa-sanctuary.jpg'],
            ['Facial Atelier', '24K Champagne Gold Cellular Lift', 'gold-cellular-lift', 'Restorative cryo-sculpting facial infused with Swiss botanical peptides and micro-gold serum.', 75, 290, '/images/spa-sanctuary.jpg'],
            ['Couples Sanctuary', 'Private Thermal Suite & Hammam', 'private-thermal-hammam', 'Two-hour private thermal steam, mineral plunge, and aromatherapy massage for two.', 120, 480, '/images/pool-thermal.jpg'],
            ['Holistic Massage', 'Deep Architectural Recovery Massage', 'deep-recovery-massage', 'Precision myofascial bodywork tailored for long-haul travelers.', 60, 195, '/images/spa-sanctuary.jpg'],
        ];
        const spaIds = [];
        for (const [cat, name, slug, desc, mins, price, img] of spaServicesSeed) {
            const sRes = await tx.query(`INSERT INTO spa_services (hotel_id, category, name, slug, description, duration_minutes, price, image_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [hotelId, cat, name, slug, desc, mins, price, img]);
            spaIds.push(sRes.rows[0].id);
        }
        await tx.query(`INSERT INTO spa_appointments (hotel_id, appointment_number, spa_service_id, guest_id, customer_name, customer_email, therapist_id, appointment_date, start_time, end_time, status, price_snapshot)
       VALUES ($1, 'SPA-2026-001', $2, $3, 'Sophia Kensington', 'guest@grandhorizonhotel.com', $4, $5, '16:00', '17:30', 'confirmed', 240.00)`, [hotelId, spaIds[0], guestIds[0], employeeMap.get('EMP-021'), addDays(today, 1)]);
        const hallRes = await tx.query(`INSERT INTO event_halls (hotel_id, name, slug, capacity, area_sqm, base_rate, amenities, image_url)
       VALUES
       ($1, 'The Sovereign Grand Ballroom', 'sovereign-ballroom', 320, 580, 8500.00, ARRAY['Crystal Chandeliers', 'Bespoke Acoustic Array', 'Private Bridal Salon', 'Valet Arrival'], '/images/banquet-hall.jpg'),
       ($1, 'Lakeview Diplomatic Boardroom', 'diplomatic-boardroom', 40, 120, 2800.00, ARRAY['4K Dual Laser Projection', 'Walnut Conference Table', 'Private Espresso Bar'], '/images/hotel-lobby.jpg')
       RETURNING id`, [hotelId]);
        await tx.query(`INSERT INTO event_bookings (hotel_id, booking_number, hall_id, organizer_name, organizer_email, organizer_phone, event_type, package_name, event_date, start_time, end_time, guest_count, total_amount, paid_amount, status)
       VALUES ($1, 'EVT-2026-001', $2, 'Helvetia Wealth Forum', 'events@helvetiaforum.ch', '+41 22 900 3311', 'corporate', 'Executive Gala & 4-Course Dining', $3, '18:00', '23:00', 180, 18500.00, 9250.00, 'confirmed')`, [hotelId, hallRes.rows[0].id, addDays(today, 12)]);
        // 15. Expenses (for realistic Profit & Loss calculation!)
        const expSeed = [
            ['EXP-2026-001', 'PAYROLL', 'Monthly Executive & Hospitality Payroll', 68400.00, addDays(today, -15), 'paid'],
            ['EXP-2026-002', 'FNB_PURCHASES', 'Maison Truffes Prime Cuts & Seafood Shipment', 12450.00, addDays(today, -10), 'paid'],
            ['EXP-2026-003', 'UTILITIES', 'Thermal Pool Heating & Smart Grid Electricity', 6280.00, addDays(today, -8), 'paid'],
            ['EXP-2026-004', 'MAINTENANCE', 'HVAC Chiller Preventive Service Contract', 2950.00, addDays(today, -5), 'approved'],
            ['EXP-2026-005', 'MARKETING', 'Condé Nast & Architectural Editorial Campaign', 4500.00, addDays(today, -3), 'paid'],
        ];
        for (const [no, catCode, title, amt, dateStr, status] of expSeed) {
            await tx.query(`INSERT INTO expenses (hotel_id, expense_number, category_id, supplier_id, title, amount, expense_date, status, submitted_by, approved_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`, [hotelId, no, expCatMap.get(catCode), supplierIds[0], title, amt, dateStr, status, adminUserId]);
        }
        // 16. Reviews, Special Offers, News Articles & Notifications
        const reviewSeeds = [
            ['Lady Victoria Ashworth', 5, 'Unrivaled quiet luxury overlooking the lake', 'From the private chauffeur pickup to the warm stone hearth in our Executive Suite, every detail whispers effortless taste. L\'Horizon dining alone merits a return journey.'],
            ['Dr. Tariq Al-Sulaiman', 5, 'Immaculate discretion and sublime culinary craft', 'The Royal Saffron Biryani and evening turndown service felt genuinely thoughtful. The staff anticipated every preference without ever intruding.'],
            ['Jean-Baptiste Moreau', 5, 'Architecture that calms the spirit', 'The dark walnut and warm ivory palette creates a restorative cocoon. The thermal basalt pool at twilight is unforgettable.'],
        ];
        for (const [rName, rating, title, comment] of reviewSeeds) {
            await tx.query(`INSERT INTO reviews (hotel_id, guest_id, reviewer_name, rating, title, comment, is_published, is_featured)
         VALUES ($1,$2,$3,$4,$5,$6,true,true)`, [hotelId, guestIds[0], rName, rating, title, comment]);
        }
        await tx.query(`INSERT INTO offers (hotel_id, title, slug, subtitle, description, offer_type, discount_percentage, promo_code, valid_from, valid_to, image_url, terms)
       VALUES
       ($1, 'The Winter Sanctuary Escape', 'winter-sanctuary-escape', 'Save 20% + Complimentary Thermal Ritual', 'Reserve three or more consecutive nights in any Deluxe, Superior, or Suite residence and enjoy 20% off nightly rates alongside two 60-minute Thermal Sanctuary passes.', 'seasonal', 20.00, 'HORIZON20', $2, $3, '/images/spa-sanctuary.jpg', 'Valid on direct bookings. Subject to availability.'),
       ($1, 'Gastronomic Suite & Tasting Journey', 'gastronomic-suite-journey', 'Chef Tasting Dinner for Two Included', 'Pair a Junior or Presidential Suite stay with Chef Laurent Moreau''s five-course tasting menu at L''Horizon Signature Dining and chauffeured airport arrival.', 'package', 15.00, 'GOURMET15', $2, $3, '/images/restaurant-interior.jpg', 'Includes breakfast daily and tasting dinner once per stay.'),
       ($1, 'Royal Courtyard Weekend Retreat', 'courtyard-weekend-retreat', 'Complimentary Late Check-out & Breakfast', 'Unwind across Friday to Sunday with artisanal morning breakfast service and guaranteed 15:00 late departure.', 'dining', 10.00, 'WEEKEND10', $2, $3, '/images/hotel-lobby.jpg', 'Applicable Friday through Sunday.')`, [hotelId, addDays(today, -10), addDays(today, 120)]);
        await tx.query(`INSERT INTO news_articles (hotel_id, title, slug, excerpt, content, category, image_url, author_name)
       VALUES
       ($1, 'Grand Horizon Unveils the Refurbished Thermal Basalt Sanctuary', 'thermal-basalt-sanctuary-unveiled', 'Our subterranean spa expansion introduces mineral vitality pools, cedar saunas, and bespoke Swiss cellular rituals.', 'Designed by Milanese stone artisans, the newly expanded Thermal Sanctuary invites guests into hushed basalt chambers illuminated by floating candlelight. Featuring private couples suites, cryo-botanical facials, and herbal kahwa lounges, wellness at Grand Horizon enters a new era.', 'Wellness', '/images/spa-sanctuary.jpg', 'Isabelle Chen'),
       ($1, 'Autumn-Winter Tasting Menu Debuts at L''Horizon Signature Dining', 'autumn-winter-tasting-menu', 'Chef Laurent Moreau presents a seven-act celebration of A5 Wagyu, wild morels, and alpine saffron.', 'Celebrating provenance and charcoal precision, our new seasonal tasting journey unites European classical sauces with smoky subcontinental spice reductions crafted over aged oak embers.', 'Culinary', '/images/dish-steak.jpg', 'Chef Laurent Moreau'),
       ($1, 'Hosting Diplomatic Galas in the Sovereign Ballroom', 'sovereign-ballroom-galas', 'Inside our bespoke event architecture engineered for candlelit banquets and executive summits.', 'With hand-blown champagne glass chandeliers, concealed acoustic tuning, and dedicated valet arrival, the Sovereign Ballroom adapts seamlessly from 300-guest galas to intimate diplomatic roundtables.', 'Events', '/images/banquet-hall.jpg', 'Grand Horizon Editorial')`, [hotelId]);
        await tx.query(`INSERT INTO notifications (hotel_id, user_id, target_role, type, title, message, link) VALUES
       ($1, $2, 'super_admin', 'reservation', '8 Arrivals Scheduled Today', 'Front desk has 8 confirmed VIP and standard check-ins prepared for today.', '/admin/front-desk'),
       ($1, $2, 'super_admin', 'inventory', 'Low Stock Alert: 4 Vault Items', 'Black Perigord Truffles and Saffron Elixir Base have crossed reorder thresholds.', '/admin/inventory'),
       ($1, $2, 'kitchen_staff', 'kitchen', 'Rush Order ORD-202601 Received', 'Table T-01 priority order awaits acceptance on Kitchen Display.', '/admin/kitchen')`, [hotelId, adminUserId]);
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
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    seedDatabase()
        .then((res) => {
        console.log('Seed complete:', JSON.stringify(res));
        process.exit(0);
    })
        .catch((err) => {
        console.error('Seed failed:', err);
        process.exit(1);
    });
}
//# sourceMappingURL=seed.js.map