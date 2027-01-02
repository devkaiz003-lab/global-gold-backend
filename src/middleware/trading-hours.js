import { env } from '../config/env.js';

const weekdayFormatter = timezone => new Intl.DateTimeFormat('en-US', {
  timeZone: timezone,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

export function getTradingStatus(now = new Date(), timezone = env.MARKET_TIMEZONE) {
  const parts = Object.fromEntries(
    weekdayFormatter(timezone).formatToParts(now).map(part => [part.type, part.value])
  );
  const weekend = parts.weekday === 'Sat' || parts.weekday === 'Sun';

  return {
    isOpen: !weekend,
    reason: weekend ? 'WEEKEND_CLOSED' : 'TRADING_FEATURE_NOT_ENABLED',
    timezone,
    localDay: parts.weekday,
    localTime: `${parts.hour}:${parts.minute}`
  };
}

export function requireTradingDay(req, res, next) {
  const status = getTradingStatus();
  if (!status.isOpen) {
    return res.status(403).json({
      error: 'Trading is unavailable on Saturdays and Sundays.',
      code: 'WEEKEND_TRADING_DISABLED',
      market: status
    });
  }
  return next();
}

export function marketStatus(req, res) {
  const status = getTradingStatus();
  res.set('Cache-Control', 'no-store');
  res.json({
    asset: 'XAU',
    tradingDayAllowed: status.isOpen,
    tradingEnabled: false,
    status: status.isOpen ? 'TRADING_ENGINE_NOT_ENABLED' : 'WEEKEND_CLOSED',
    timezone: status.timezone,
    localDay: status.localDay,
    localTime: status.localTime,
    message: status.isOpen
      ? 'The trading day is open, but order execution is not enabled yet.'
      : 'Trading is always restricted on Saturdays and Sundays.'
  });
}
