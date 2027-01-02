# Backend Architecture Audit — 2027-01-02

## Scope and method

This audit reviewed the current `main` branch source tree, Express app/server, environment validation, database and Supabase clients, authentication middleware, error handling, market-hours middleware, API routes, all checked-in SQL migrations, existing automated tests, CI workflow, and the SuperAdmin's published owner API contract.

This document records verified repository state and release blockers. It is not a claim that the platform is production-ready, that a database migration has been applied, or that a Railway deployment has been changed.

## Verified current state

- Runtime: Node.js ESM, Express 5, PostgreSQL via `pg`, Supabase Auth, Zod environment validation.
- Security foundations: Helmet, exact-origin CORS normalization, request IDs, JSON body size limit, global rate limit, server-side Supabase token verification, role lookup from `public.profiles`, and fail-closed behavior for missing profiles.
- Data model: profiles, wallets, wallet ledger, deposit/withdrawal requests, market prices, tasks, notifications, and general audit logs. RLS is enabled on exposed tables. No client-side balance mutation policies are created.
- Product boundary: market-price reads filter to published `XAU` rows; a database check constraint rejects new or changed non-XAU market-price rows (the existing constraint is `NOT VALID`, so legacy rows remain to be reviewed).
- Financial operations: order, wallet, deposit, and withdrawal handlers deliberately return HTTP 501. This is a safe disabled state, not an operational trading engine.
- Owner management: no `/api/v1/owner/*` routes or owner-management schema are present in the backend branch reviewed.
- Price feed: no server-to-server XAU/USD provider integration is present. The public client TradingView embed is a display widget and is not an execution quote source.
- CI: GitHub Actions runs syntax checks and Node test suite on Node 22 and 24.

## Findings requiring correction or explicit approval

### P0 — Do not enable order execution

1. **No verified quote provider.** Select a licensed XAU/USD provider, approve redistribution/execution rights, quote-side convention (bid/ask/mid), freshness thresholds, outage behavior, and source credentials before implementing executable orders.
2. **No approved price outcome rule.** Buy/Sell win conditions and exact open/close price comparison are not defined in the backend contract.
3. **Tie/void policy is unresolved.** Equal prices, stale or missing settlement quotes, provider outage, interrupted settlement, and delayed settlement must void/refund under a specifically approved policy. Never infer an outcome.
4. **Wallet ledger is not yet an execution-grade settlement engine.** Before activation, implement atomic reservation and settlement, idempotency, immutable double-entry postings, concurrency controls, reconciliation, and recovery tests. Existing wallet tables alone do not satisfy these requirements.
5. **Deposit/withdrawal provider and compliance decisions are missing.** Keep these endpoints disabled until payment integration, webhook verification, fraud controls, KYC/AML, jurisdictional review, and reconciliation are approved.
6. **Risk limits are unspecified.** Define maximum stake, per-account exposure, concurrent orders, and platform liability limits.

### P0 — Owner and account management

1. The SuperAdmin UI expects owner overview, admin/user list and create, referral list, audit list, and account PATCH routes. These routes do not exist in this backend.
2. The SuperAdmin API contract specifies immutable referral attribution, GM plus four-digit codes, account lifecycle state, owner-only actions, audit history, and compensating cleanup if Supabase Auth provisioning succeeds but the database transaction fails. None of this schema or behavior is implemented in the backend.
3. The existing auth bootstrap trigger creates CUSTOMER profiles and intentionally ignores user metadata for role elevation. Preserve this fail-closed property. Do not create owner/admin accounts through untrusted public signup metadata.
4. Admin access must be scoped by immutable `referred_by_admin_id`; role checks alone are insufficient for customer data access.
5. Account suspension/deletion policy must cover active tokens, refresh/session behavior, and all privileged endpoints, not just UI hiding.
6. Owner API operations need reasoned, append-only audit records and strict pagination/search bounds. Sensitive operations should require recent authentication/MFA policy.

### P1 — Market-hours and timezone correctness

The current implementation enforces a fixed UTC weekend window (Friday 22:00 to Sunday 22:00) plus daily 22:00–23:00 UTC maintenance. The default `MARKET_TIMEZONE=Etc/GMT+8` is a fixed UTC-8 display timezone, not Asia/Yangon. Existing tests explicitly encode the UTC-8 schedule. Do not silently change the schedule: confirm the intended XAU market calendar, maintenance window, and display timezone, then update environment defaults, schedule serialization, and tests together. Persist all event timestamps in UTC.

### P1 — Operational hardening

- Add structured, redacted logs and metrics for provider health, API latency, authentication failures, settlement queue age, database pool saturation, and reconciliation discrepancies.
- Add explicit database migration deployment procedure, schema-version checks, backup/restore drills, and a rollback/forward-fix policy.
- Add integration tests against disposable PostgreSQL/Supabase-compatible fixtures; current tests primarily cover HTTP health behavior, CORS, and market-hours calculations.
- Add authorization tests for OWNER/ADMIN/CUSTOMER, cross-admin isolation, account suspension, referral attribution, and audit immutability before exposing owner endpoints.
- Add idempotency, transaction rollback, concurrent wallet reservation, exactly-once settlement, and failure-recovery tests before implementing orders.
- Review database pool settings, TLS configuration, timeouts, and provider retry/circuit-breaker behavior under realistic load.
- Keep service-role credentials and all provider secrets server-side. Never place them in client config or logs.

## Recommended implementation sequence

1. Confirm business decisions listed below and the production environment/database target.
2. Implement owner/referral schema as additive migrations, with constraints, indexes, RLS review, immutable audit storage, and migration tests.
3. Implement owner API routes with strict schemas, OWNER authorization, safe Supabase Auth provisioning/compensation, immutable admin attribution, pagination, rate limits, and append-only audit events.
4. Add admin-scoped customer APIs only after verifying immutable attribution and authorization tests.
5. Select and integrate the licensed XAU/USD quote provider; store quote provenance, timestamps, bid/ask, and freshness.
6. Implement the versioned duration policy and quote/market-status APIs.
7. Implement the wallet reservation/settlement engine with exact decimal arithmetic, database transactions, idempotency, reconciliation, and worker-only settlement.
8. Complete failure, concurrency, security, and end-to-end tests in staging.
9. Enable production features only after owner approval and observed successful deployment/health checks.

## Decisions still required

- Market-data provider, license, API access, and bid/ask/mid convention.
- Buy/Sell win condition and opening/settlement price-side comparison.
- Tie, void, quote outage, and delayed settlement behavior.
- Maximum order and exposure limits.
- Confirmed market calendar, daily maintenance window, and display timezone.
- Deposit/withdrawal provider, supported jurisdictions, and compliance approval.
- Whether the platform is strictly a simulated-balance product or will ever accept real funds; these must have distinct product, legal, and technical controls.
- Production database/environment to which reviewed migrations may be applied.

## Release gate

Until the P0 items are implemented, tested, reviewed, and approved, keep financial execution and payment routes disabled. A successful source-code push or CI run does not mean database migrations are applied, services are deployed, or trading is safe to enable.
