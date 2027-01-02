import { checkDatabase, pool } from '../config/database.js';

export function root(req, res) {
  res.json({ service: 'Global Gold Market API', version: '1.0.0', status: 'running' });
}

export function health(req, res) {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
}

export async function ready(req, res) {
  try {
    const database = await checkDatabase();
    const isReady = database.configured && database.connected;
    res.status(isReady ? 200 : 503).json({
      status: isReady ? 'ready' : 'not_ready',
      database
    });
  } catch {
    res.status(503).json({
      status: 'not_ready',
      database: { configured: Boolean(pool), connected: false }
    });
  }
}

export async function databaseCheck(req, res) {
  try {
    const database = await checkDatabase();
    res.status(database.connected ? 200 : 503).json({ database });
  } catch {
    res.status(503).json({
      database: { configured: Boolean(pool), connected: false }
    });
  }
}

export async function me(req, res) {
  const result = await pool.query(
    'select id, display_name, role, created_at, updated_at from public.profiles where id = $1',
    [req.user.id]
  );
  const profile = result.rows[0] ?? null;
  res.json({
    user: { id: req.user.id, email: req.user.email },
    profile,
    role: profile?.role ?? req.role
  });
}

export async function listMarketPrices(req, res) {
  if (!pool) return res.status(503).json({ error: 'Database is not configured' });

  const result = await pool.query(
    `select asset_code, currency_code, price, source, observed_at
       from public.market_prices
      where is_published = true
      order by observed_at desc
      limit 100`
  );

  res.json({
    data: result.rows,
    note: 'Prices are only shown when supplied by a configured, verified source.'
  });
}

export function disabledFinancialFeature(req, res) {
  res.status(501).json({
    error: 'Financial transaction and trade execution are disabled pending owner-approved business rules, compliance review, and verified payment and pricing integrations.'
  });
}
