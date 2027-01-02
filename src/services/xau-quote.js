const XAUS_SPOT_URL = 'https://xaus.com/api/v1/spot?compact=1';
const MIN_GOLD_USD_PER_OUNCE = 500;
const MAX_GOLD_USD_PER_OUNCE = 50_000;

export class QuoteUnavailableError extends Error {
  constructor(message = 'XAU/USD market data is temporarily unavailable') {
    super(message);
    this.name = 'QuoteUnavailableError';
    this.statusCode = 503;
  }
}

export function normalizeXausSpot(payload, now = Date.now(), maxAgeMs = 120_000) {
  if (!payload || typeof payload !== 'object') {
    throw new QuoteUnavailableError('Market data provider returned an invalid response');
  }

  const price = Number(payload.spot_usd_oz);
  const state = payload.data_state;
  const asOf = Date.parse(payload.price_as_of || state?.as_of || '');
  const updatedAt = Date.parse(payload.updated_at || '');
  const nowMs = Number(now);

  if (!Number.isFinite(price) || price < MIN_GOLD_USD_PER_OUNCE || price > MAX_GOLD_USD_PER_OUNCE) {
    throw new QuoteUnavailableError('Market data provider returned an invalid XAU/USD price');
  }
  if (!state || !['fresh', 'stale', 'unavailable'].includes(state.status)) {
    throw new QuoteUnavailableError('Market data provider omitted its data quality status');
  }
  if (!Number.isFinite(asOf) || !Number.isFinite(updatedAt) || updatedAt > nowMs + 30_000) {
    throw new QuoteUnavailableError('Market data provider returned invalid timestamps');
  }
  if (state.status === 'unavailable') {
    throw new QuoteUnavailableError();
  }

  const ageMs = Math.max(0, nowMs - asOf);
  const responseAgeMs = Math.max(0, nowMs - updatedAt);
  const fresh = state.status === 'fresh' && ageMs <= maxAgeMs && responseAgeMs <= maxAgeMs;

  return {
    asset: 'XAU',
    symbol: 'XAUUSD',
    currency: 'USD',
    unit: 'troy_oz',
    price,
    provider: 'XAUS',
    providerUrl: 'https://xaus.com/api',
    providerStatus: state.status,
    freshness: fresh ? 'fresh' : 'stale',
    usableForSimulator: fresh,
    asOf: new Date(asOf).toISOString(),
    receivedAt: new Date(nowMs).toISOString(),
    ageSeconds: Math.floor(ageMs / 1000),
    quoteType: 'indicative_mid_market_reference',
    executionEligible: false,
    disclosure: 'Indicative XAU/USD reference price. Not a tradable bid/ask quote and not valid for financial settlement or execution.'
  };
}

export function createXauQuoteProvider({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  cacheTtlMs = 20_000,
  maxAgeMs = 120_000,
  timeoutMs = 5_000
} = {}) {
  let cached = null;
  let cacheExpiresAt = 0;

  return {
    async getQuote() {
      const currentTime = Number(now());
      if (cached && currentTime < cacheExpiresAt && cached.freshness === 'fresh') {
        return { ...cached, cache: 'hit' };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(XAUS_SPOT_URL, {
          method: 'GET',
          headers: { accept: 'application/json' },
          signal: controller.signal
        });
        if (!response.ok) {
          throw new QuoteUnavailableError(`Market data provider returned HTTP ${response.status}`);
        }

        const payload = await response.json();
        const quote = normalizeXausSpot(payload, Number(now()), maxAgeMs);
        if (quote.freshness === 'fresh') {
          cached = quote;
          cacheExpiresAt = Number(now()) + cacheTtlMs;
        }
        return { ...quote, cache: 'miss' };
      } catch (error) {
        if (cached) {
          const ageSeconds = Math.max(0, Math.floor((Number(now()) - Date.parse(cached.asOf)) / 1000));
          return {
            ...cached,
            freshness: 'stale',
            usableForSimulator: false,
            ageSeconds,
            cache: 'stale-fallback',
            warning: 'Provider request failed; showing the last verified reference quote as stale.'
          };
        }
        if (error instanceof QuoteUnavailableError) throw error;
        throw new QuoteUnavailableError();
      } finally {
        clearTimeout(timeout);
      }
    }
  };
}

const provider = createXauQuoteProvider();

export async function getXauQuote(req, res, next) {
  try {
    const quote = await provider.getQuote();
    res.set('Cache-Control', 'no-store');
    res.json({ data: quote });
  } catch (error) {
    next(error);
  }
}
