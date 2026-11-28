# GRAND HORIZON LUXURY HOTEL MANAGEMENT SYSTEM

A full-stack Luxury Boutique Hotel Public Website, Guest Self-Service Portal, and 33-module Hotel Management ERP built with **React, TypeScript, Tailwind CSS, Node.js/Express, and Supabase PostgreSQL**.

## Architecture & Key Capabilities
- **Public Luxury Editorial Website** (`/`): Full-screen suite hero, live date/guest availability search bar, 6 room categories (`/rooms`, `/rooms/:slug`), online booking checkout (`/booking`), 60-item multi-venue culinary menu & online ordering (`/restaurant`), thermal spa slot booking (`/spa`), lightbox gallery (`/gallery`), news & seasonal offers (`/offers`, `/news`), contact & map (`/contact`).
- **Guest Portal** (`/my-account/*`): Upcoming/past stays, request modifications, eligible cancellations, binary PDF invoice downloads, payment history, live in-suite room service requests, and review submissions.
- **Complete Hotel ERP (`/admin/*`)**:
  - **Front Office**: Live Dashboard KPIs & Recharts analytics, Room Grid (50 rooms), Categories & Seasonal Pricing, Reservations & Calendar, Check-In/Check-Out with registration cards & folio settlement, Guest CRM (AES-256-GCM encrypted ID storage).
  - **Dining & Culinary**: Fast Restaurant POS Terminal (Dine-in, Takeaway, Delivery, Room Service, Split/Merge bills, Partial Payments, Charge-to-Folio), Real-time 5-column Kitchen Display System (KDS), Table Floor Plan (20 tables), Menu Manager (60 items), Room Service queue.
  - **Operations & HR**: Housekeeping workflow (`Dirty → Assigned → In Progress → Inspection → Clean/Ready`), Maintenance Work Orders, 25+ Employees, Departments, Attendance, Leaves, and Payroll (auto-posted to Expenses).
  - **Supply Chain & Finance**: Inventory Vault (atomic stock movements & recipe ingredient deduction), Suppliers, Purchase Orders, Invoices + PDFKit binary downloads, Idempotent Payments & Refunds, Expenses & Approvals, and Financial P&L Reports (`.xlsx`, `.csv`, `.pdf` exports).
  - **Security**: 18 configurable RBAC roles, granular permissions enforced on both API routes and UI navigation, Row Level Security (RLS) SQL policies, and immutable Audit Logs.

## Project Structure
```text
├── frontend/          # React + Vite + TypeScript + Tailwind + shadcn/ui
├── backend/           # Express + TypeScript REST API + PDF/Excel + PostgreSQL adapter
├── supabase/
│   ├── migrations/    # 001_initial_schema.sql (75 tables), 002_rls_policies_and_realtime.sql
│   ├── seed.sql       # Base SQL bootstrap
│   └── functions/     # Supabase Edge Function examples
└── docs/              # Architecture & API documentation
```

## Quick Start (Local Development)
1. **Configure Environment**:
   ```bash
   cp .env.example .env
   ```
   By default, `USE_EMBEDDED_PG=true` allows running real PostgreSQL locally without Docker/external services (`backend/.pglite-data/`). To use your live Supabase project, set `USE_EMBEDDED_PG=false` and fill `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL`.

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Run Migrations & Seed Demo Data**:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

4. **Start Backend & Frontend**:
   ```bash
   npm run dev
   ```
   - Public Website: `http://localhost:5173`
   - Backend API: `http://localhost:5000/api/health`

## Testing & Verification
```bash
npm run typecheck
npm run build
npm test
```

## Production Deployment Guide
- **Database (Supabase)**: Execute `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_rls_policies_and_realtime.sql` in Supabase SQL Editor, then run `npm --workspace=backend run db:seed` (against `DATABASE_URL` with `USE_EMBEDDED_PG=false`) or `supabase/seed.sql`.
- **Backend (Render)**: Use the provided `render.yaml` blueprint (`buildCommand: npm install && npm run build`, `startCommand: npm start`). Set `NODE_ENV=production`, `USE_EMBEDDED_PG=false`, `DEMO_LOGIN_ENABLED=false`, and production `JWT_SECRET` / `ENCRYPTION_KEY` / Supabase keys.
- **Frontend (Vercel)**: Deploy `frontend/` using `frontend/vercel.json` SPA rewrites. Set `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_DEMO_LOGIN_ENABLED=false`.
