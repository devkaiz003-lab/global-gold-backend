# Security notes

- Never commit `.env`, private keys, access tokens, service-role keys, database URLs, or credential exports.
- Keep `SUPABASE_SERVICE_ROLE_KEY` only in Railway Variables and trusted local `.env`.
- If a secret was ever committed or shared, rotate it at the issuing provider. Removing it from the latest commit is not sufficient.
- Elevated `OWNER` and `ADMIN` roles must be provisioned by a trusted operator in the database. Never accept role claims from browser metadata.
- Row Level Security is enabled on application tables. Review policies whenever adding tables or changing data access paths.
- Market data is restricted to XAU (gold). The database migration adds a guard for new/changed records; legacy non-XAU records are retained for deliberate review rather than silently deleted.
- Financial endpoints intentionally remain disabled. Do not enable them without audited ledger posting, idempotency, authorization, payment integrations, reconciliation, and legal/compliance review.
- Apply database migrations only after verifying the Supabase project and taking an appropriate backup. The SQL migration is committed but is not automatically applied to the live database by this repository update.
- Run CI checks on every push and pull request. Production deployment still requires verified Railway variables and a successful runtime readiness check.
