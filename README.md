# Global Gold Market Backend

Production-oriented Express API foundation for Global Gold Market. This service is intentionally conservative: real-money deposits, withdrawals, wallet posting, and trade execution remain disabled until owner-approved business rules, compliant payment/pricing integrations, reconciliation, and independent security review are completed.

## Runtime
- Node.js 22+
- Express 5 (ES modules)
- PostgreSQL via `pg`
- Supabase Auth token verification
- Helmet, exact-origin CORS, express-rate-limit, Zod environment validation
- Railway config-as-code with `/health` liveness check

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
- `DATABASE_URL` — Supabase PostgreSQL connection string (prefer the Supabase pooler connection details appropriate for your deployment)
- `SUPABASE_URL=https://yhiygwwdjquyfzzwbtwn.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` — server-only secret; never expose to browser clients
- `CORS_ORIGINS` — comma-separated exact origins for the Client, Admin, and Super Admin frontends
- `DB_SSL=true`
- `DB_POOL_MAX=10`
- `API_RATE_LIMIT=100`

`SUPABASE_ANON_KEY` is optional for this API server. Do not put `SUPABASE_SERVICE_ROLE_KEY` in any frontend project.

Production startup validates the database URL, Supabase URL, and service-role key. `/health` reports process liveness; `/ready` reports whether PostgreSQL is reachable. A green Railway deployment does not prove database readiness.

## Routes
- `GET /` service identity
- `GET /health` process liveness (Railway health check)
- `GET /ready` PostgreSQL readiness
- `GET /api/v1/database-check` database connectivity
- `GET /api/v1/auth/me`, `/users/me`, `/profiles/me` authenticated user/profile
- `GET /api/v1/market/prices` published database prices only
- `GET /api/v1/wallets/me`, `POST /api/v1/deposits`, `POST /api/v1/withdrawals`, `POST /api/v1/orders` intentionally return 501 after authentication until financial workflows are implemented
- `GET /api/v1/reports` owner/admin placeholder, intentionally returns 501

Authentication verifies the Supabase access token and reads the role from `public.profiles`. A missing profile fails closed. Users cannot self-assign elevated roles through user metadata.

## Database migrations
Review and apply migrations in order to the intended Supabase project:
1. `202701010001_initial_schema.sql`
2. `202701010002_profile_bootstrap.sql`

The second migration creates a CUSTOMER profile for newly created Supabase Auth users. It never accepts a role from user metadata. Existing users without profiles need trusted, manual provisioning. Never run migrations against an unconfirmed production project.

## Security controls
- `.env`, `.env.*`, credentials, private keys, and local secrets are ignored by Git.
- Request body limit: 100 KB.
- Helmet security headers.
- Exact allowlist CORS.
- Global API rate limiting.
- Parameterized SQL queries.
- No secret values in API errors or normal logs.
- Missing database/profile/auth configuration fails closed.
- Database query and connection timeouts.
- Graceful shutdown.

## Not implemented / must not be assumed available
This is not yet a complete financial platform. No deposit provider, withdrawal provider, wallet ledger posting procedure, order matching/execution, market-data provider, KYC/AML, compliance decisioning, or reconciliation integration is implemented. Financial endpoints deliberately remain disabled. Do not accept customer funds or claim live trading is available.

## Railway
The included `railway.json` uses Railpack, `npm start`, and `/health`. Railway documents configuration-as-code and deployment settings at https://docs.railway.com/guides/config-as-code. Configure the Railway service root directory to the backend repository root.
