# Grand Horizon API Reference

Base URL: `/api` (Authorization: `Bearer <JWT_OR_SUPABASE_TOKEN>`)

## Authentication & Users
- `POST /auth/register` — Register new guest account + linked guest profile
- `POST /auth/login` — Authenticate with email/password
- `GET /auth/demo-accounts` — List development demo personas (when `DEMO_LOGIN_ENABLED=true`)
- `POST /auth/demo-login` — Development demo sign-in by `roleSlug`
- `POST /auth/forgot-password` / `POST /auth/reset-password` / `POST /auth/verify-email`
- `GET /auth/me` / `PUT /auth/profile`
- `GET/POST /users`, `PATCH /users/:id/roles`
- `GET /roles`, `PUT /roles/:id/permissions`
- `GET /audit-logs`, `GET /search?q=`

## Hotel Public & Settings
- `GET /hotels/public` — Hotel metadata, offers, reviews, news, spa services, restaurants
- `POST /public/newsletter`, `POST /public/contact`
- `GET/PUT /settings`

## Rooms & Availability
- `GET /room-types`, `GET /room-types/:slug`, `POST /room-types`, `PUT /room-types/:id`
- `GET /availability?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&adults=2&children=0&rooms=1`
- `GET /rooms`, `GET /rooms/calendar`, `POST /rooms`, `PATCH /rooms/:id/status`, `DELETE /rooms/:id`
- `GET/POST /room-rates/seasons`

## Reservations, Front Desk & Guests
- `POST /reservations` — Create single/multi-room booking with server pricing & overlap lock
- `GET /reservations`, `GET /reservations/:id`, `PATCH /reservations/:id`
- `POST /check-in` — Verify & encrypt ID, early check-in fee, deposit, registration card
- `POST /check-out` — Settle folio, late check-out fee, generate final invoice, dispatch housekeeping
- `GET/POST/PUT /guests` (sensitive IDs masked unless `guests:read_sensitive`)

## Restaurant, POS, KDS & Room Service
- `GET /restaurants`, `GET/POST/PUT/DELETE /menu`
- `GET/POST/PATCH /tables`, `POST /tables/reserve`
- `GET/POST /orders`, `POST /orders/:id/pay`, `POST /orders/:id/split`, `POST /orders/merge`
- `GET /kitchen/orders`, `PATCH /kitchen/orders/:id/status`
- `GET/POST/PATCH /room-service`

## Housekeeping, Maintenance & HR
- `GET/POST/PATCH /housekeeping`
- `GET/POST/PATCH /maintenance`
- `GET/POST /departments`, `GET/POST/PUT /employees`, `GET/POST /attendance`, `POST/PATCH /attendance/leaves`
- `GET /payroll`, `POST /payroll/generate`, `PATCH /payroll/:id/pay`

## Inventory, Suppliers & Procurement
- `GET/POST /inventory`, `POST /inventory/:id/movement`
- `GET/POST /suppliers`, `GET/POST /purchases`, `POST /purchases/:id/receive`

## Finance, Reports & Services
- `GET /invoices`, `GET /invoices/:id`, `GET /invoices/:id/pdf`, `POST /folios/:folioId/items`
- `GET/POST /payments`, `POST /payments/:id/refund`
- `GET/POST /expenses`, `PATCH /expenses/:id/status`
- `GET /reports/dashboard`, `GET /reports/financial`, `GET /reports/export?type=...&format=csv|xlsx|pdf`
- `GET /spa/services`, `GET /spa/slots`, `GET/POST/PATCH /spa/appointments`
- `GET/POST /events`, `POST /events/bookings`, `GET/POST /laundry`, `GET/POST /transfers`
- `GET/POST/PATCH /reviews`, `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`
- `GET /realtime/stream` — SSE stream for real-time Kitchen, Room, Housekeeping & Notification updates
