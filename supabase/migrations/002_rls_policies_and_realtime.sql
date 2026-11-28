-- =============================================================================
-- GRAND HORIZON LUXURY HOTEL MANAGEMENT SYSTEM
-- Migration 002: Double-Booking Protection, Triggers, RLS & Realtime
-- =============================================================================

-- 1. Exclusion constraint (when btree_gist is available in Supabase PostgreSQL)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS btree_gist;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'excl_reservation_rooms_no_overlap'
  ) THEN
    ALTER TABLE reservation_rooms
      ADD CONSTRAINT excl_reservation_rooms_no_overlap
      EXCLUDE USING gist (
        room_id WITH =,
        daterange(check_in_date, check_out_date, '[)') WITH &&
      )
      WHERE (status IN ('pending', 'confirmed', 'checked_in') AND room_id IS NOT NULL);
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'btree_gist not enabled in this runtime; transactional trigger guard remains active';
END $$;

-- 2. Database-level transactional trigger guard against overlapping room bookings
CREATE OR REPLACE FUNCTION prevent_overlapping_reservation_rooms()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.room_id IS NOT NULL AND NEW.status IN ('pending', 'confirmed', 'checked_in') THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW.room_id::text));
    IF EXISTS (
      SELECT 1
      FROM reservation_rooms rr
      WHERE rr.room_id = NEW.room_id
        AND rr.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
        AND rr.status IN ('pending', 'confirmed', 'checked_in')
        AND rr.check_in_date < NEW.check_out_date
        AND rr.check_out_date > NEW.check_in_date
    ) THEN
      RAISE EXCEPTION 'Double-booking conflict: room % is already booked between % and %',
        NEW.room_id, NEW.check_in_date, NEW.check_out_date
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_overlapping_reservation_rooms ON reservation_rooms;
CREATE TRIGGER trg_prevent_overlapping_reservation_rooms
  BEFORE INSERT OR UPDATE ON reservation_rooms
  FOR EACH ROW
  EXECUTE FUNCTION prevent_overlapping_reservation_rooms();

-- 3. Generic updated_at trigger helper
CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'hotels', 'hotel_settings', 'profiles', 'room_types', 'rooms',
    'guests', 'reservations', 'guest_folios', 'employees', 'suppliers',
    'inventory_items', 'purchase_orders', 'expenses', 'restaurants',
    'restaurant_tables', 'food_items', 'recipes', 'orders', 'kitchen_orders',
    'service_requests', 'room_service_requests', 'laundry_requests',
    'spa_services', 'spa_appointments', 'event_bookings', 'transfer_bookings',
    'invoices', 'housekeeping_tasks', 'maintenance_requests'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();', tbl, tbl);
  END LOOP;
END $$;

-- 4. Helper function for RLS role checking
CREATE OR REPLACE FUNCTION current_user_has_any_role(role_slugs TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id
    JOIN profiles p ON p.id = ur.user_id
    WHERE (p.id = auth.uid() OR p.auth_user_id = auth.uid())
      AND r.slug = ANY(role_slugs)
  );
$$;

-- 5. Enable Row Level Security on sensitive operational & PII tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE guest_folios ENABLE ROW LEVEL SECURITY;
ALTER TABLE folio_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Policies for profiles
DROP POLICY IF EXISTS profiles_self_or_admin ON profiles;
CREATE POLICY profiles_self_or_admin ON profiles
  FOR ALL
  USING (
    id = auth.uid()
    OR auth_user_id = auth.uid()
    OR current_user_has_any_role(ARRAY['super_admin', 'hotel_owner', 'hotel_manager', 'hr_manager'])
  );

-- Policies for guests (restrict PII & encrypted ID access to authorized staff or own guest profile)
DROP POLICY IF EXISTS guests_authorized_access ON guests;
CREATE POLICY guests_authorized_access ON guests
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = guests.profile_id
        AND (p.id = auth.uid() OR p.auth_user_id = auth.uid())
    )
    OR current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager',
      'receptionist', 'front_desk_supervisor', 'accountant',
      'restaurant_manager', 'spa_manager'
    ])
  );

-- Policies for reservations & folios
DROP POLICY IF EXISTS reservations_access ON reservations;
CREATE POLICY reservations_access ON reservations
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM guests g
      JOIN profiles p ON p.id = g.profile_id
      WHERE g.id = reservations.guest_id
        AND (p.id = auth.uid() OR p.auth_user_id = auth.uid())
    )
    OR current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager',
      'receptionist', 'front_desk_supervisor', 'accountant',
      'housekeeping_manager', 'restaurant_manager'
    ])
  );

DROP POLICY IF EXISTS folios_access ON guest_folios;
CREATE POLICY folios_access ON guest_folios
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM guests g
      JOIN profiles p ON p.id = g.profile_id
      WHERE g.id = guest_folios.guest_id
        AND (p.id = auth.uid() OR p.auth_user_id = auth.uid())
    )
    OR current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager',
      'receptionist', 'front_desk_supervisor', 'accountant', 'cashier'
    ])
  );

DROP POLICY IF EXISTS folio_items_access ON folio_items;
CREATE POLICY folio_items_access ON folio_items
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM guest_folios gf
      JOIN guests g ON g.id = gf.guest_id
      JOIN profiles p ON p.id = g.profile_id
      WHERE gf.id = folio_items.folio_id
        AND (p.id = auth.uid() OR p.auth_user_id = auth.uid())
    )
    OR current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager',
      'receptionist', 'front_desk_supervisor', 'accountant', 'cashier'
    ])
  );

DROP POLICY IF EXISTS invoices_access ON invoices;
CREATE POLICY invoices_access ON invoices
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM guests g
      JOIN profiles p ON p.id = g.profile_id
      WHERE g.id = invoices.guest_id
        AND (p.id = auth.uid() OR p.auth_user_id = auth.uid())
    )
    OR current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager',
      'receptionist', 'front_desk_supervisor', 'accountant', 'cashier'
    ])
  );

DROP POLICY IF EXISTS payments_access ON payments;
CREATE POLICY payments_access ON payments
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM guests g
      JOIN profiles p ON p.id = g.profile_id
      WHERE g.id = payments.guest_id
        AND (p.id = auth.uid() OR p.auth_user_id = auth.uid())
    )
    OR current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager',
      'receptionist', 'front_desk_supervisor', 'accountant', 'cashier'
    ])
  );

DROP POLICY IF EXISTS expenses_finance_only ON expenses;
CREATE POLICY expenses_finance_only ON expenses
  FOR ALL
  USING (
    current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager', 'accountant'
    ])
  );

DROP POLICY IF EXISTS employees_hr_access ON employees;
CREATE POLICY employees_hr_access ON employees
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = employees.profile_id
        AND (p.id = auth.uid() OR p.auth_user_id = auth.uid())
    )
    OR current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager', 'hr_manager',
      'front_desk_supervisor', 'restaurant_manager', 'housekeeping_manager',
      'kitchen_manager', 'spa_manager'
    ])
  );

DROP POLICY IF EXISTS payroll_hr_finance_only ON payroll_records;
CREATE POLICY payroll_hr_finance_only ON payroll_records
  FOR ALL
  USING (
    current_user_has_any_role(ARRAY[
      'super_admin', 'hotel_owner', 'hotel_manager', 'hr_manager', 'accountant'
    ])
  );

DROP POLICY IF EXISTS audit_logs_admin_only ON audit_logs;
CREATE POLICY audit_logs_admin_only ON audit_logs
  FOR SELECT
  USING (
    current_user_has_any_role(ARRAY['super_admin', 'hotel_owner', 'hotel_manager'])
  );

DROP POLICY IF EXISTS notifications_recipient_access ON notifications;
CREATE POLICY notifications_recipient_access ON notifications
  FOR ALL
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = notifications.user_id AND p.auth_user_id = auth.uid())
    OR current_user_has_any_role(ARRAY['super_admin', 'hotel_owner', 'hotel_manager'])
  );

-- 6. Supabase Realtime Publication Setup (safe conditional registration)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE kitchen_orders; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE kitchen_order_items; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE orders; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE reservations; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE rooms; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE housekeeping_tasks; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE room_service_requests; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE notifications; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;
