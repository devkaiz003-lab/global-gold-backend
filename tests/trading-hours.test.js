import test from 'node:test';
import assert from 'node:assert/strict';
import { getTradingStatus } from '../src/middleware/trading-hours.js';

const timezone = 'America/Los_Angeles';

test('Friday at 22:00 UTC starts the weekend closure', () => {
  const status = getTradingStatus(new Date('2027-01-01T22:00:00.000Z'), timezone);
  assert.equal(status.isOpen, false);
  assert.equal(status.reason, 'WEEKEND_CLOSED');
  assert.equal(status.localTime, '14:00');
});

test('Saturday remains closed', () => {
  const status = getTradingStatus(new Date('2027-01-02T12:00:00.000Z'), timezone);
  assert.equal(status.isOpen, false);
  assert.equal(status.reason, 'WEEKEND_CLOSED');
});

test('Sunday remains closed until 22:00 UTC', () => {
  const status = getTradingStatus(new Date('2027-01-03T21:59:00.000Z'), timezone);
  assert.equal(status.isOpen, false);
  assert.equal(status.reason, 'WEEKEND_CLOSED');
});

test('Sunday at 22:00 UTC is in the daily maintenance window', () => {
  const status = getTradingStatus(new Date('2027-01-03T22:00:00.000Z'), timezone);
  assert.equal(status.isOpen, false);
  assert.equal(status.reason, 'DAILY_MAINTENANCE');
  assert.equal(status.localTime, '14:00');
});

test('daily maintenance is enforced Monday through Friday', () => {
  const status = getTradingStatus(new Date('2027-01-04T22:30:00.000Z'), timezone);
  assert.equal(status.isOpen, false);
  assert.equal(status.reason, 'DAILY_MAINTENANCE');
});

test('Monday outside maintenance is an allowed market period', () => {
  const status = getTradingStatus(new Date('2027-01-04T18:00:00.000Z'), timezone);
  assert.equal(status.isOpen, true);
  assert.equal(status.reason, 'TRADING_DAY_OPEN');
});

test('Friday before 22:00 UTC is open outside maintenance', () => {
  const status = getTradingStatus(new Date('2027-01-01T21:00:00.000Z'), timezone);
  assert.equal(status.isOpen, true);
});

test('schedule is based on UTC and local display follows the configured IANA timezone', () => {
  const status = getTradingStatus(new Date('2027-01-02T12:00:00.000Z'), timezone);
  assert.equal(status.utcDay, 'Sat');
  assert.equal(status.localDay, 'Sat');
  assert.equal(status.schedule.weekendClosedUtc, 'Friday 22:00 - Sunday 22:00');
});
