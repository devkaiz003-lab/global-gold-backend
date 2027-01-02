# Global Gold Market Backend

Production-oriented Express API foundation for Global Gold Market. The product scope is **XAU (gold) only**. No cryptocurrency or unrelated asset markets are supported.

## Runtime
- Node.js 22+
- Express 5 (ES modules)
- PostgreSQL via pg
- Supabase Auth token verification
- Helmet, exact-origin CORS, express-rate-limit, Zod environment validation
- Railway config-as-code with separate liveness and readiness checks

## Local setup
```powershell
Copy-Item .env.example .env
npm ci
npm run check
npm test
npm start
```

Fill .env locally. Never paste its contents into chat or commit it. Set production values in Railway Variables only.

## Required Railway Variables
- NODE_ENV=production
- DATABASE_URL — PostgreSQL connection string
- SUPABASE_URL — Supabase project URL
- SUPABASE_SERVICE_ROLE_KEY — server-only secret; never expose to browser clients
- CORS_ORIGINS — comma-separated HTTP(S) frontend URLs for the Client, Admin, and Super Admin. Paths, query strings, fragments, and trailing slashes are automatically normalized to their origins.
- DB_SSL=true
- DB_POOL_MAX=10
- API_RATE_LIMIT=100
- MARKET_TIMEZONE=Etc/GMT+8 — fixed UTC-8 local display timezone; market schedule is enforced in UTC

## XAU/USD reference-price provider

`GET /api/v1/market/quote` fetches the XAU/USD spot reference from the public XAUS API (`https://xaus.com/api/v1/spot?compact=1`). No API key is required. XAUS documents a 30-second quote cadence, free commercial use, and a 120-request/minute per-IP limit. The backend caches successful fresh responses briefly, applies a five-second request timeout, validates price bounds and provider timestamps/data-state, and exposes only XAU/USD fields to clients.

The response explicitly includes `provider`, `asOf`, `freshness`, `ageSeconds`, `usableForSimulator`, `executionEligible: false`, and a disclosure. A stale or unavailable response must never be used to open a simulated position. If the upstream fails after a valid quote was cached, the last quote is returned only as stale and `usableForSimulator: false`; with no cached quote the endpoint fails closed with HTTP 503.

**Critical limitation:** XAUS describes its rates as indicative mid-market reference prices, not tradable bid/ask quotes, and explicitly says not to use them for settlement, execution, or contractual valuation. This integration is for transparent display/reference and simulator UI only. It does not authorize or enable financial trading, generated settlement prices, deposits, withdrawals, or real-money operations. Any future settlement source requires separately approved licensed data and business rules. Public displays should include a visible credit link to [XAUS](https://xaus.com/api).

## Trading hours and closed-market notice
The XAUUSD market schedule is evaluated in UTC, independently of the Railway host timezone:
- Weekend closure: Friday 22:00 UTC through Sunday 22:00 UTC.
- Daily maintenance: 22:00–23:00 UTC.
- The configured local timezone is used to display the corresponding local day and time. Etc/GMT+8 remains UTC-8 year-round, matching the supplied reference's local-time conversion.
- Order requests are rejected server-side during weekend closure and daily maintenance. The API response includes a user-facing message, stable error code, UTC/local clock values, and schedule details so the client can show a red toast/banner like the supplied reference.
- GET /api/v1/market/status exposes the current schedule and market status. Clients should refresh it periodically and also display the message returned by a rejected POST /api/v1/orders request.

The market-status endpoint reports availability only. Even during open market hours, order execution remains disabled until the trading engine, licensed settlement-grade XAU price feed, risk checks, and owner-approved execution rules are implemented and reviewed.

## Routes
- GET / — service identity
- GET /health — process liveness (Railway health check)
- GET /ready — PostgreSQL readiness
- GET /api/v1/database-check — database connectivity
- GET /api/v1/auth/me, /users/me, /profiles/me — authenticated user/profile
- GET /api/v1/market/prices — latest published XAU prices, grouped by quote currency
- GET /api/v1/market/quote — validated, read-only XAU/USD indicative reference quote
- GET /api/v1/market/status — current UTC market schedule, local display time, and availability
- GET /api/v1/wallets/me, POST /api/v1/deposits, POST /api/v1/withdrawals, POST /api/v1/orders — financial workflows remain disabled pending implementation and review
- GET /api/v1/owner/overview, /admins, /users, /referrals, /audit — OWNER-only management views (maximum 100 rows per list in this initial API)
- GET /api/v1/admin/overview, /admin/customers, /admin/activity — ADMIN-only dashboard views; customer queries are always scoped by the authenticated admin's immutable `referred_by_admin_id`
- POST /api/v1/owner/admins and /owner/users — OWNER-only account provisioning; admin referral codes are server-generated
- PATCH /api/v1/owner/admins/:id and /owner/users/:id — OWNER-only account lifecycle actions (SUSPEND, ACTIVATE, DELETE as soft deletion)
- GET /api/v1/reports — owner/admin placeholder, intentionally returns 501

Authentication verifies the Supabase access token and reads the role and account status from public.profiles. Missing profiles and non-ACTIVE accounts fail closed. Owner management routes require the server-derived OWNER role; no request-body role or owner identity is trusted. Owner-created account provisioning uses the Supabase Admin API server-side, compensates by deleting a newly created Auth user if the database transaction fails, and records account lifecycle events in the owner audit log.

## Database migrations
Review and apply migrations in order to the intended Supabase project:
1. supabase/migrations/202701010001_initial_schema.sql
2. supabase/migrations/202701010002_profile_bootstrap.sql
3. supabase/migrations/202701020001_gold_only_market.sql
4. supabase/migrations/202701020002_owner_admin_management.sql

The profile bootstrap migration creates a CUSTOMER profile for newly created Supabase Auth users. It never accepts a role from user metadata. The owner-management migration adds account status, immutable referral attribution fields, unique GM + four-digit admin referral codes, and an append-only owner audit log. The gold-only migration prevents new non-XAU market-price rows; existing historical non-XAU rows are retained for deliberate review. Review and clean legacy rows under an approved data-retention plan before validating the constraint.

Never run migrations against an unconfirmed production project. Take a backup and verify the target Supabase project first.

## Security and operations
- .env, credentials, private keys, and provider secrets must never be committed.
- Request body limit: 100 KB.
- Helmet security headers and normalized exact-origin CORS; URL paths are stripped before allow-list matching.
- Global API rate limiting.
- Parameterized SQL queries.
- Safe client error messages and correlation request IDs.
- Missing database/profile/auth configuration fails closed.
- Database query and connection timeouts.
- Graceful shutdown.

## Not implemented / must not be assumed available
No deposit provider, withdrawal provider, audited wallet ledger posting procedure, order matching/execution, settlement-grade market-data source, KYC/AML, compliance decisioning, or reconciliation integration is implemented. Financial endpoints deliberately remain disabled. Do not accept customer funds or claim live trading is available.

## Railway
The included railway.json uses Railpack, npm start, and /health. Configure the Railway service root directory to the backend repository root. Configure production variables before deployment.
