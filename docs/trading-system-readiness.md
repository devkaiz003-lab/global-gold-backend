# XAU/USD Trading System — Readiness and Implementation Specification

## Purpose

This document is the implementation baseline for the Global Gold Market XAU/USD (gold only) trading workflow. It is not authorization to accept customer funds or enable live order execution. Production execution must remain disabled until every launch gate below is implemented, tested, and approved.

## Product scope

- Supported instrument: XAU/USD only (asset code `XAU`, symbol `XAUUSD`).
- No cryptocurrency, FX pairs, equities, or other instruments.
- Customer actions: select Buy or Sell, select an approved duration, enter an amount, review the quote and terms, and submit an order.
- Server is authoritative for eligibility, price snapshots, timestamps, settlement, wallet movements, and order state. The browser must never determine a win/loss or final payout.

## Owner-specified duration rules

| Duration | Minimum order amount | Profit rate |
|---:|---:|---:|
| 30 seconds | USD 300 | 15% |
| 60 seconds | USD 1,000 | 25% |
| 120 seconds | USD 10,000 | 30% |
| 180 seconds | USD 20,000 | 35% |
| 300 seconds | USD 30,000 | 45% |

These values must be stored in a versioned server-side configuration and validated by the backend. Frontend values are display-only. Define whether a maximum amount, account-level limits, and a maximum concurrent exposure are required before enabling execution.

## Required execution lifecycle

1. Authenticate the customer and load the authoritative profile, account status, assigned admin, and wallet state.
2. Check global trading availability, market schedule, maintenance state, risk controls, and account restrictions.
3. Validate instrument is exactly XAUUSD, direction is Buy or Sell, duration is one of the five approved values, and amount meets the duration minimum.
4. Obtain a fresh, verified provider quote on the server. Reject missing, stale, crossed, invalid, or out-of-tolerance data. Record provider, symbol, bid, ask, event timestamp, receive timestamp, and quote identifier.
5. In one database transaction, lock the wallet row, verify available funds, reserve/debit the stake exactly once, persist the immutable order terms and opening quote, and write an idempotency key. Roll back all changes on any failure.
6. Schedule expiry from the server-accepted opening timestamp. Never trust client clocks or client countdown completion.
7. At expiry, obtain a fresh verified settlement quote using the approved price-side convention. Persist the quote and settle exactly once using a database transaction and unique settlement constraint.
8. Credit the winning return and profit according to the approved payout convention. Losing orders follow the approved loss convention. Equal-price/tie behavior must be explicitly approved; do not infer it.
9. Append immutable ledger entries and an audit event. Update the order state and publish a customer-visible result only after commit.
10. Reconcile orders, wallet ledger, and balances continuously. Retry transient jobs safely using idempotency; alert on delayed settlement, quote gaps, negative balances, or reconciliation mismatches.

## Price integrity

The TradingView OANDA embed currently used on the public home page is a display widget and must not be treated as the execution feed. Select a licensed, server-to-server XAU/USD market-data provider with documented redistribution and execution rights, service-level expectations, timestamps, outage behavior, and a supported API/WebSocket. Validate source quality, quote freshness, market sessions, spread, and abnormal jumps. Store raw quote observations for audit and replay. Never fabricate, interpolate, or silently substitute a price.

## Time and market availability

- Keep the backend as the sole authority for market availability.
- Preserve the configured XAU market schedule and maintenance gate until its source, timezone, and daylight-saving behavior are verified and owner-approved.
- Use UTC for persisted timestamps and expiry calculations; use an explicitly configured IANA timezone only for display.
- Reject orders server-side when closed, including requests submitted from a stale open client screen.
- Countdown UI is informational and must reconcile to server order status.

## Wallet and ledger requirements

- Use integer minor units or a rigorously defined decimal type; never JavaScript floating-point arithmetic for money.
- Use append-only double-entry ledger postings with unique references, transaction boundaries, and balance reconciliation.
- Distinguish available, reserved, pending, and settled funds.
- Deposit/withdrawal workflows require approved providers, webhook signature verification, idempotency, fraud controls, and reconciliation.
- Never allow client-supplied balances, payout amounts, opening/closing prices, or win/loss flags.

## Security, reliability, and operations

- Enforce role and ownership checks on every API route; customers can access only their own orders and wallet.
- Keep provider credentials and database/service-role secrets server-side.
- Add request validation, rate limits, idempotency, replay protection, audit trails, structured logs, correlation IDs, and alerting.
- Use database constraints and transactions to prevent duplicate settlement and concurrent overspending.
- Add automated unit, integration, concurrency, failure-recovery, and end-to-end tests.
- Back up the database, test restore procedures, and define retention and incident-response policies.
- Use a staged rollout: local tests, staging with a sandbox provider, shadow quotes, internal test accounts, limited pilot, then owner-approved production launch.

## Admin and SuperAdmin responsibilities

- SuperAdmin: manage global trading enable/disable, market schedule, duration/payout policy versions, provider configuration status, risk limits, admin accounts, and immutable audit history.
- Admin: view only assigned customers and their orders, support customers, and perform only explicitly permissioned operational actions.
- Customer support routing and Telegram destinations must be resolved server-side from the authenticated customer's assigned admin. Never hardcode an admin's Telegram link in the public client.
- Changes to trading policy, provider configuration, or privileged roles require re-authentication, audit logging, and appropriate approval controls.

## API surface to implement (proposed)

- `GET /api/v1/market/status`: authoritative market and trading status.
- `GET /api/v1/market/quote?symbol=XAUUSD`: validated latest quote plus freshness metadata.
- `GET /api/v1/trading/policies`: active versioned duration/minimum/profit policy.
- `POST /api/v1/orders`: authenticated, validated, idempotent order creation.
- `GET /api/v1/orders/:id` and `GET /api/v1/orders`: owner-scoped order status/history.
- Internal worker-only settlement operation: never exposed as a customer-callable endpoint.
- Wallet endpoints remain unavailable until the ledger and payment integrations are production-ready.

All API contracts must be versioned, schema-validated, documented, and covered by integration tests.

## Explicit launch blockers requiring owner approval

1. Market-data provider, license, API credentials, and quote-side convention (bid/ask/mid).
2. Buy/Sell win condition and exact opening/closing price comparison rules.
3. Tie/equal-price outcome, quote outage at expiry, and delayed settlement policy.
4. Whether profit rate means net profit on stake, and whether the winning customer receives stake plus profit.
5. Maximum order size, per-user exposure, concurrent order limits, and risk/liability limits.
6. Market schedule, timezone, maintenance window, and holiday handling.
7. Deposit/withdrawal providers, supported jurisdictions, KYC/AML, sanctions, fraud, tax, and applicable licensing/legal review.
8. Production monitoring, incident response, customer dispute process, and reconciliation ownership.


## Owner-confirmed payout and loss convention (2027-01-02)

The owner confirmed that the configured percentage applies symmetrically to the stake as net profit when winning and net loss when losing. The original stake is included in the winning return; on a loss, only the configured percentage of the stake is deducted from the customer's balance.

| Duration | Stake example | Rate | Winning balance change | Losing balance change |
|---:|---:|---:|---:|---:|
| 30 seconds | USD 1,000 | 15% | +USD 150 net; USD 1,150 returned/credited in total | -USD 150 net; USD 850 of the stake remains |
| 60 seconds | USD 1,000* | 25% | +USD 250 net; USD 1,250 returned/credited in total | -USD 250 net; USD 750 of the stake remains |
| 120 seconds | USD 10,000 | 30% | +USD 3,000 net; USD 13,000 returned/credited in total | -USD 3,000 net; USD 7,000 of the stake remains |
| 180 seconds | USD 20,000 | 35% | +USD 7,000 net; USD 27,000 returned/credited in total | -USD 7,000 net; USD 13,000 of the stake remains |
| 300 seconds | USD 30,000 | 45% | +USD 13,500 net; USD 43,500 returned/credited in total | -USD 13,500 net; USD 16,500 of the stake remains |

*USD 1,000 at 60 seconds is below the owner-specified USD 1,000 minimum? It equals the minimum and is valid. The example is illustrative only.*

Implementation must reserve the full stake at order acceptance so it cannot be spent twice. At settlement:
- WIN: release/return the reserved stake and credit net profit equal to stake × rate.
- LOSS: return the non-lost portion equal to stake × (1 - rate); the lost portion equals stake × rate.
- TIE, stale/missing settlement quote, provider outage, rejected/void order, or interrupted settlement: do not guess an outcome. Apply a separately owner-approved refund/void policy and record the reason.
- Use exact decimal arithmetic/minor units and a single atomic, idempotent ledger transaction. The UI must distinguish reserved stake from spendable available balance while the order is active.

This confirms the payout arithmetic only; it does not approve the market-price comparison rules, tie/void policy, regulatory permissions, provider, or live execution launch.

## Current verified baseline

- The client repository describes itself as a static front-end; authentication and financial workflows are not connected.
- `trade.html` is currently an empty trade screen.
- The backend has Supabase token/profile authentication, XAU-only published-price listing, and market-status middleware.
- `POST /api/v1/orders`, wallet, deposit, and withdrawal endpoints deliberately return HTTP 501. Order execution is not implemented.
- The home page TradingView OANDA widget is a display component, not an authenticated backend execution feed.
- Admin and SuperAdmin repositories currently contain only one-byte placeholder HTML files and are not operational applications.

## Release rule

Do not enable live trading, accept deposits for trading, show simulated outcomes as real results, or describe the platform as live until all launch blockers are resolved, migrations are reviewed and applied to the confirmed target database, security and compliance reviews are complete, and staging/production verification passes.
