# System Architecture — Grand Horizon Luxury Hotel Management System

## 1. Architectural Layers
- **Public Hotel Website & Guest Portal (`/`, `/rooms`, `/restaurant`, `/spa`, `/my-account/*`)**: React 19, Vite, TypeScript, Tailwind CSS, Framer Motion, React Router, TanStack Query.
- **Hotel Management ERP Dashboard (`/admin/*`)**: Modular operational suite covering 33 navigation endpoints across Reservations, Front Desk, Rooms, POS, KDS, Room Service, Housekeeping, Maintenance, HR/Payroll, Inventory/Suppliers/Purchases, Billing/Payments/Expenses, P&L Financial Reports, Spa, Events, Reviews, Roles/Permissions, Audit Logs, and Settings.
- **REST API Backend (`backend/`)**: Express 4 + TypeScript, Zod schema validation, JWT + Supabase Auth verification, granular RBAC (`requirePermission`), AES-256-GCM encryption for guest IDs, PDFKit invoice/report binary generation, ExcelJS `.xlsx` / `.csv` exports, and Server-Sent Events (`/api/realtime/stream`).
- **Database & Infrastructure (`supabase/`)**: Normalized 75-table PostgreSQL schema (`001_initial_schema.sql`), `btree_gist` exclusion constraint + `pg_advisory_xact_lock` trigger preventing double bookings (`002_rls_policies_and_realtime.sql`), Row Level Security policies, Supabase Realtime table publications, and SQL/TS seed pipelines.

## 2. Transactional & Financial Integrity Guarantees
1. **No Client-Trusted Pricing**: Reservation nights, seasonal multipliers, promo discounts, extra guest fees, POS dish totals, and taxes are computed exclusively on the backend from database rates.
2. **Historical Rate Snapshots**: `reservation_rooms` stores `nightly_rate_snapshot`, `extra_guest_rate_snapshot`, and `tax_rate_snapshot` at booking time so future tariff changes never alter existing reservations.
3. **Double-Booking Prevention**: Combined `SELECT ... FOR UPDATE` row locking + `BEFORE INSERT OR UPDATE` advisory-locked trigger (`23P01`) + PostgreSQL `EXCLUDE USING gist` overlap constraint on `[check_in_date, check_out_date)`.
4. **Idempotent Payments & Separated P&L**: Payments enforce unique `idempotency_key` deduplication. Financial reports explicitly separate **Billed Revenue**, **Collected Payments**, **Refunds**, **Outstanding Receivables**, **Approved/Paid Expenses**, and **Net Cash Profit**.
5. **Housekeeping Gate**: Rooms checked out automatically transition to `cleaning`/`dirty` with a linked `housekeeping_tasks` checklist and cannot be returned to `available` until housekeeping completion.
