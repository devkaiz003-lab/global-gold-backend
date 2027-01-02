# Global Gold Market Backend

Production-oriented Express API foundation for Global Gold Market. The product scope is **XAU (gold) only**. No cryptocurrency or unrelated asset markets are supported.

## Runtime
- Node.js 22+
- Express 5 (ES modules)
- PostgreSQL via `pg`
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

Fill `.env` locally. Never paste its contents into chat or commit it. Set production values in Railway Variables only.

## Required Railway Variables
- `NODE_ENV=production`
- `DATABASE_URL` — PostgreSQL connection string
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — server-only secret; never expose to browser clients
- `CORS_ORIGINS` — comma-separated exact origins for the Client, Admin, and Super Admin frontends
- `DB_SSL=true`
- `DB_POOL_MAX=10`
- `API_RATE_LIMIT=100`
- `MARKET_TIMEZONE=Asia/Yangon` — timezone used to enforce the weekend restriction

## Trading day policy
Saturday and Sunday are always closed according to `MARKET_TIMEZONE` (default `Asia/Yangon`). The order route applies this server-side guard after authentication, and `GET /api/v1/market/status` exposes the current status to clients. Do not rely on a frontend-only disabled button for enforcement.

The market-status endpoint reports the calendar-day gate only. Even on Monday-Friday, order execution remains disabled until the trading engine, verified XAU price feed, risk checks, and owner-approved execution rules are implemented and reviewed.

## Routes
- `GET /` service identity
- `GET /health` process liveness (Railway health check)
- `GET /ready` PostgreSQL readiness
- `GET /api/v1/database-check` database connectivity
- `GET /api/v1/auth/me`, `/users/me`, `/profiles/me` authenticated user/profile
- `GET /api/v1/market/prices` latest published XAU prices, grouped by quote currency
- `GET /api/v1/market/status` current calendar-day trading gate and timezone
- `GET /api/v1/wallets/me`, `POST /api/v1/deposits`, `POST /api/v1/withdrawals`, `POST /api/v1/orders` financial workflows remain disabled pending implementation and review
- `GET /api/v1/reports` owner/admin placeholder, intentionally returns 501

Authentication verifies the Supabase access token and reads the role from `public.profiles`. A missing profile fails closed. Users cannot self-assign elevated roles through user metadata.

## Database migrations
Review and apply migrations in order to the intended Supabase project:
1. `202701010001_initial_schema.sql`
2. `202701010002_profile_bootstrap.sql`
3. `202701020001_gold_only_market.sql`

The profile bootstrap migration creates a CUSTOMER profile for newly created Supabase Auth users. It never accepts a role from user metadata. The gold-only migration prevents new non-XAU market-price rows; existing historical non-XAU rows are retained for deliberate review. Review and clean legacy rows under an approved data-retention plan before validating the constraint.

Never run migrations against an unconfirmed production project. Take a backup and verify the target Supabase project first.

## Security and operations
- `.env`, credentials, private keys, and local secrets must never be committed.
- Request body limit: 100 KB.
- Helmet security headers and exact-origin CORS.
- Global API rate limiting.
- Parameterized SQL queries.
- Safe client error messages and correlation request IDs.
- Missing database/profile/auth configuration fails closed.
- Database query and connection timeouts.
- Graceful shutdown.

## Not implemented / must not be assumed available
No deposit provider, withdrawal provider, audited wallet ledger posting procedure, order matching/execution, verified market-data provider, KYC/AML, compliance decisioning, or reconciliation integration is implemented. Financial endpoints deliberately remain disabled. Do not accept customer funds or claim live trading is available.

## Railway
The included `railway.json` uses Railpack, `npm start`, and `/health`. Configure the Railway service root directory to the backend repository root. Configure production variables before deployment.
