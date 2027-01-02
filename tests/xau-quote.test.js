import test from 'node:test';
import assert from 'node:assert/strict';
import { createXauQuoteProvider, normalizeXausSpot, QuoteUnavailableError } from '../src/services/xau-quote.js';

const now = Date.parse('2027-01-05T12:00:00.000Z');
const payload = (overrides = {}) => ({
  spot_usd_oz: 2650.1234,
  price_as_of: '2027-01-05T11:59:50.000Z',
  updated_at: '2027-01-05T11:59:55.000Z',
  data_state: { status: 'fresh', as_of: '2027-01-05T11:59:50.000Z', source: 'upstream', age_seconds: 10 },
  ...overrides
});

test('normalizes only XAU/USD and marks quote as indicative, not executable', () => {
  const quote = normalizeXausSpot(payload(), now);
  assert.equal(quote.asset, 'XAU');
  assert.equal(quote.symbol, 'XAUUSD');
  assert.equal(quote.price, 2650.1234);
  assert.equal(quote.freshness, 'fresh');
  assert.equal(quote.usableForSimulator, true);
  assert.equal(quote.executionEligible, false);
  assert.match(quote.disclosure, /not valid for financial settlement/i);
});

test('stale provider data is returned but cannot be used for simulator entry', () => {
  const quote = normalizeXausSpot(payload({
    data_state: { status: 'stale', as_of: '2027-01-05T11:59:50.000Z', source: 'cache', age_seconds: 10 }
  }), now);
  assert.equal(quote.freshness, 'stale');
  assert.equal(quote.usableForSimulator, false);
});

test('rejects invalid, non-positive, out-of-range and missing-quality prices', () => {
  assert.throws(() => normalizeXausSpot(null, now), QuoteUnavailableError);
  assert.throws(() => normalizeXausSpot(payload({ spot_usd_oz: 0 }), now), QuoteUnavailableError);
  assert.throws(() => normalizeXausSpot(payload({ spot_usd_oz: 99_999 }), now), QuoteUnavailableError);
  assert.throws(() => normalizeXausSpot(payload({ data_state: undefined }), now), QuoteUnavailableError);
});

test('rejects stale timestamps beyond the configured maximum age', () => {
  const old = payload({
    price_as_of: '2027-01-05T11:55:00.000Z',
    updated_at: '2027-01-05T11:55:00.000Z',
    data_state: { status: 'fresh', as_of: '2027-01-05T11:55:00.000Z', source: 'upstream', age_seconds: 300 }
  });
  const quote = normalizeXausSpot(old, now, 120_000);
  assert.equal(quote.freshness, 'stale');
  assert.equal(quote.usableForSimulator, false);
});

test('provider caches fresh quote and does not poll more often than cache TTL', async () => {
  let calls = 0;
  const provider = createXauQuoteProvider({
    fetchImpl: async () => {
      calls += 1;
      return { ok: true, json: async () => payload() };
    },
    now: () => now,
    cacheTtlMs: 20_000
  });
  const first = await provider.getQuote();
  const second = await provider.getQuote();
  assert.equal(calls, 1);
  assert.equal(first.cache, 'miss');
  assert.equal(second.cache, 'hit');
});

test('provider fails closed when no quote is available', async () => {
  const provider = createXauQuoteProvider({
    fetchImpl: async () => { throw new Error('network down'); },
    now: () => now
  });
  await assert.rejects(provider.getQuote(), QuoteUnavailableError);
});

test('provider returns last verified quote as stale during upstream outage', async () => {
  let calls = 0;
  const provider = createXauQuoteProvider({
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return { ok: true, json: async () => payload() };
      throw new Error('network down');
    },
    now: () => now,
    cacheTtlMs: 0
  });
  await provider.getQuote();
  const fallback = await provider.getQuote();
  assert.equal(fallback.freshness, 'stale');
  assert.equal(fallback.usableForSimulator, false);
  assert.equal(fallback.cache, 'stale-fallback');
});
