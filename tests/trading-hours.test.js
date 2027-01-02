import test from 'node:test';
import assert from 'node:assert/strict';
import { getTradingStatus } from '../src/middleware/trading-hours.js';

test('Saturday is closed in the configured Myanmar timezone', () => {
  const status = getTradingStatus(new Date('2027-01-02T04:00:00.000Z'), 'Asia/Yangon');
  assert.equal(status.localDay, 'Sat');
  assert.equal(status.isOpen, false);
  assert.equal(status.reason, 'WEEKEND_CLOSED');
});

test('Sunday is closed in the configured Myanmar timezone', () => {
  const status = getTradingStatus(new Date('2027-01-03T04:00:00.000Z'), 'Asia/Yangon');
  assert.equal(status.localDay, 'Sun');
  assert.equal(status.isOpen, false);
  assert.equal(status.reason, 'WEEKEND_CLOSED');
});

test('Monday is an allowed trading day in the configured timezone', () => {
  const status = getTradingStatus(new Date('2027-01-03T18:00:00.000Z'), 'Asia/Yangon');
  assert.equal(status.localDay, 'Mon');
  assert.equal(status.isOpen, true);
});

test('timezone conversion is independent of server host timezone', () => {
  const instant = new Date('2027-01-02T17:30:00.000Z');
  const myanmar = getTradingStatus(instant, 'Asia/Yangon');
  const losAngeles = getTradingStatus(instant, 'America/Los_Angeles');
  assert.equal(myanmar.localDay, 'Sun');
  assert.equal(myanmar.isOpen, false);
  assert.equal(losAngeles.localDay, 'Sat');
  assert.equal(losAngeles.isOpen, false);
});
