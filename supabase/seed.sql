-- =============================================================================
-- GRAND HORIZON LUXURY HOTEL MANAGEMENT SYSTEM
-- Supabase SQL Seed Script
-- =============================================================================
-- NOTE: For full 50-room, 60-menu-item, 100-guest, 150-reservation demo data
-- with encrypted guest IDs and bcrypt demo credentials, run:
--   npm --workspace=backend run db:seed
--
-- This SQL seed script ensures the primary Grand Horizon Luxury Hotel record,
-- default settings, tax rates, and core system roles exist when bootstrapping
-- a fresh Supabase instance directly from SQL Editor / `supabase db reset`.

INSERT INTO hotels (
  name, slug, tagline, description, email, phone, address, city, country,
  postal_code, latitude, longitude, star_rating, currency, timezone, hero_image_url
)
VALUES (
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
  5,
  'USD',
  'UTC',
  '/images/hero-suite.jpg'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO hotel_settings (hotel_id)
SELECT id FROM hotels WHERE slug = 'grand-horizon'
ON CONFLICT (hotel_id) DO NOTHING;

INSERT INTO roles (name, slug, description, is_system) VALUES
  ('Super Admin', 'super_admin', 'Full unrestricted administrative access', true),
  ('Hotel Owner', 'hotel_owner', 'Executive financial and strategic access', true),
  ('Hotel Manager', 'hotel_manager', 'Operational management across all hotel departments', true),
  ('Receptionist', 'receptionist', 'Reservations, check-in, check-out, and guest assistance', true),
  ('Front Desk Supervisor', 'front_desk_supervisor', 'Front office supervision and billing overrides', true),
  ('Restaurant Manager', 'restaurant_manager', 'Restaurants, menus, POS, and dining operations', true),
  ('Waiter', 'waiter', 'Table service and dining orders', true),
  ('Cashier', 'cashier', 'POS settlement and payment collection', true),
  ('Kitchen Manager', 'kitchen_manager', 'Kitchen operations, recipes, and prep queues', true),
  ('Kitchen Staff', 'kitchen_staff', 'Kitchen Display System order fulfillment', true),
  ('Housekeeping Manager', 'housekeeping_manager', 'Room cleaning dispatch and quality inspections', true),
  ('Housekeeping Staff', 'housekeeping_staff', 'Room cleaning checklists and lost-and-found', true),
  ('Accountant', 'accountant', 'Invoices, payments, expenses, payroll, and P&L reporting', true),
  ('HR Manager', 'hr_manager', 'Employees, attendance, shifts, leave, and payroll', true),
  ('Inventory Manager', 'inventory_manager', 'Stock vaults, suppliers, and purchase orders', true),
  ('Maintenance Staff', 'maintenance_staff', 'Engineering work orders and repair logs', true),
  ('Spa Manager', 'spa_manager', 'Spa therapies, therapists, and wellness bookings', true),
  ('Guest', 'guest', 'Registered guest self-service portal', true)
ON CONFLICT (slug) DO NOTHING;
