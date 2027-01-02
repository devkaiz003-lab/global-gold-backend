import { env } from '../config/env.js';

const partsFor = (date, timezone) => Object.fromEntries(
  new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date).map(part => [part.type, part.value])
);

const minuteOfDay = parts => Number(parts.hour) * 60 + Number(parts.minute);

export function getTradingStatus(now = new Date(), timezone = env.MARKET_TIMEZONE) {
  const utc = partsFor(now, 'UTC');
  const local = partsFor(now, timezone);
  const utcMinute = minuteOfDay(utc);
  const utcDay = utc.weekday;
  const weekendClosed = (
    (utcDay === 'Fri' && utcMinute >= 22 * 60) ||
    utcDay === 'Sat' ||
    (utcDay === 'Sun' && utcMinute < 22 * 60)
  );
  const maintenance = !weekendClosed && utcMinute >= 22 * 60 && utcMinute < 23 * 60;

  let reason = 'TRADING_DAY_OPEN';
  if (weekendClosed) reason = 'WEEKEND_CLOSED';
  else if (maintenance) reason = 'DAILY_MAINTENANCE';

  const isOpen = !weekendClosed && !maintenance;
  const localTime = `${local.hour}:${local.minute}`;
  const utcTime = `${utc.hour}:${utc.minute}`;

  const message = weekendClosed
    ? 'XAUUSD is currently closed. Please place orders after the market opens.'
    : maintenance
      ? 'XAUUSD is temporarily unavailable due to daily maintenance. Please try again after maintenance ends.'
      : 'XAUUSD market hours are open.';

  return {
    isOpen,
    reason,
    timezone,
    utcDay,
    utcTime,
    localDay: local.weekday,
    localTime,
    schedule: {
      weekendClosedUtc: 'Friday 22:00 - Sunday 22:00',
      weekendClosedLocal: 'Friday 14:00 - Sunday 14:00 (UTC-8 reference)',
      dailyMaintenanceUtc: '22:00 - 23:00',
      dailyMaintenanceLocal: '14:00 - 15:00 (UTC-8 reference)'
    },
    message
  };
}

export function requireTradingDay(req, res, next) {
  const status = getTradingStatus();
  if (!status.isOpen) {
    return res.status(403).json({
      error: status.message,
      code: status.reason === 'WEEKEND_CLOSED'
        ? 'WEEKEND_TRADING_DISABLED'
        : 'DAILY_MARKET_MAINTENANCE',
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
    symbol: 'XAUUSD',
    tradingDayAllowed: status.isOpen,
    tradingEnabled: false,
    status: status.reason,
    timezone: status.timezone,
    utcDay: status.utcDay,
    utcTime: status.utcTime,
    localDay: status.localDay,
    localTime: status.localTime,
    schedule: status.schedule,
    message: status.message
  });
}
