import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  isValidDateString,
  utcDateString,
  msUntilNextUtcMidnight,
  dayDelta,
  dailyPool,
  dailyLevelIndex,
} from './daily.js';
import { LEVELS } from '../data/levels.js';

test('isValidDateString accepts valid YYYY-MM-DD dates including leap day', () => {
  assert.equal(isValidDateString('2026-04-23'), true);
  assert.equal(isValidDateString('2028-02-29'), true);
  assert.equal(isValidDateString('2000-02-29'), true);
  assert.equal(isValidDateString('2026-12-31'), true);
});

test('isValidDateString rejects malformed and non-existent calendar dates', () => {
  assert.equal(isValidDateString(''), false);
  assert.equal(isValidDateString(null), false);
  assert.equal(isValidDateString(undefined), false);
  assert.equal(isValidDateString(20260423), false);
  assert.equal(isValidDateString('2026-4-23'), false);
  assert.equal(isValidDateString('2026/04/23'), false);
  assert.equal(isValidDateString('2026-04-23T00:00:00Z'), false);
  assert.equal(isValidDateString('2026-02-29'), false);
  assert.equal(isValidDateString('1900-02-29'), false);
  assert.equal(isValidDateString('2026-04-31'), false);
  assert.equal(isValidDateString('2026-13-01'), false);
  assert.equal(isValidDateString('2026-00-10'), false);
  assert.equal(isValidDateString('2026-01-00'), false);
});

test('utcDateString returns YYYY-MM-DD in UTC', () => {
  const ms = Date.UTC(2026, 3, 23, 12, 30);
  assert.equal(utcDateString(ms), '2026-04-23');
});

test('utcDateString pads month and day', () => {
  const ms = Date.UTC(2026, 0, 5, 0, 0);
  assert.equal(utcDateString(ms), '2026-01-05');
});

test('utcDateString respects UTC midnight boundaries', () => {
  assert.equal(utcDateString(Date.UTC(2026, 3, 23, 23, 59, 59, 999)), '2026-04-23');
  assert.equal(utcDateString(Date.UTC(2026, 3, 24, 0, 0, 0, 0)), '2026-04-24');
});

test('msUntilNextUtcMidnight computes exact ms until 00:00:00.000Z next day', () => {
  assert.equal(msUntilNextUtcMidnight(new Date(Date.UTC(2026, 3, 23, 0, 0, 0, 0))), 86400000);
  assert.equal(msUntilNextUtcMidnight(new Date(Date.UTC(2026, 3, 23, 12, 0, 0, 0))), 43200000);
  assert.equal(msUntilNextUtcMidnight(new Date(Date.UTC(2026, 3, 23, 23, 59, 59, 999))), 1);
  assert.equal(msUntilNextUtcMidnight(new Date(Date.UTC(2028, 1, 28, 23, 0, 0, 0))), 3600000);
  assert.equal(msUntilNextUtcMidnight(new Date(Date.UTC(2026, 11, 31, 23, 30, 0, 0))), 1800000);
  assert.equal(msUntilNextUtcMidnight(Date.UTC(2026, 3, 23, 23, 59, 0, 0)), 60000);
});

test('msUntilNextUtcMidnight throws on invalid timestamp', () => {
  assert.throws(() => msUntilNextUtcMidnight(new Date('invalid')), /invalid timestamp/i);
  assert.throws(() => msUntilNextUtcMidnight(NaN), /invalid timestamp/i);
});

test('dayDelta returns 0 for same date', () => {
  assert.equal(dayDelta('2026-04-23', '2026-04-23'), 0);
});

test('dayDelta returns 1 for consecutive days', () => {
  assert.equal(dayDelta('2026-04-23', '2026-04-24'), 1);
});

test('dayDelta handles month rollover', () => {
  assert.equal(dayDelta('2026-04-30', '2026-05-01'), 1);
});

test('dayDelta handles year rollover', () => {
  assert.equal(dayDelta('2026-12-31', '2027-01-01'), 1);
});

test('dayDelta handles leap years correctly', () => {
  assert.equal(dayDelta('2028-02-28', '2028-02-29'), 1);
  assert.equal(dayDelta('2028-02-29', '2028-03-01'), 1);
  assert.equal(dayDelta('2028-02-28', '2028-03-01'), 2);
  assert.equal(dayDelta('2026-02-28', '2026-03-01'), 1);
});

test('dayDelta is immune to DST transitions', () => {
  // US spring forward (2026-03-08) and fall back (2026-11-01)
  assert.equal(dayDelta('2026-03-07', '2026-03-08'), 1);
  assert.equal(dayDelta('2026-03-08', '2026-03-09'), 1);
  assert.equal(dayDelta('2026-03-07', '2026-03-09'), 2);
  assert.equal(dayDelta('2026-10-31', '2026-11-01'), 1);
  assert.equal(dayDelta('2026-11-01', '2026-11-02'), 1);
  assert.equal(dayDelta('2026-10-31', '2026-11-02'), 2);
  // EU spring forward (2026-03-29) and fall back (2026-10-25)
  assert.equal(dayDelta('2026-03-28', '2026-03-30'), 2);
  assert.equal(dayDelta('2026-10-24', '2026-10-26'), 2);
});

test('dayDelta returns negative when first date is after second', () => {
  assert.equal(dayDelta('2026-04-24', '2026-04-23'), -1);
});

test('dayDelta throws clear error on invalid date strings', () => {
  assert.throws(() => dayDelta('not-a-date', '2026-04-23'), /Invalid date string/i);
  assert.throws(() => dayDelta('2026-04-23', '2026-02-29'), /Invalid date string/i);
  assert.throws(() => dayDelta('2026-4-1', '2026-04-02'), /Invalid date string/i);
  assert.throws(() => dayDelta(null, '2026-04-02'), /Invalid date string/i);
});

test('dailyPool returns indexes of levels with dailyEligible === true', () => {
  const levels = [
    { id: 'a', dailyEligible: false },
    { id: 'b', dailyEligible: true },
    { id: 'c' },
    { id: 'd', dailyEligible: true },
  ];
  assert.deepEqual(dailyPool(levels), [1, 3]);
});

test('dailyPool throws when no levels are flagged', () => {
  const levels = [{ id: 'a' }, { id: 'b', dailyEligible: false }];
  assert.throws(() => dailyPool(levels), /no daily-eligible levels/i);
});

test('dailyPool integrates with real LEVELS dataset', () => {
  const pool = dailyPool(LEVELS);
  assert.ok(pool.length > 0, 'expected at least one daily-eligible level in LEVELS');
  for (const idx of pool) {
    assert.equal(LEVELS[idx].dailyEligible, true);
  }
  const picked = dailyLevelIndex('2026-04-23', pool);
  assert.ok(pool.includes(picked));
  assert.equal(LEVELS[picked].dailyEligible, true);
});

test('dailyLevelIndex is deterministic for the same date', () => {
  const pool = [5, 10, 15, 20];
  const a = dailyLevelIndex('2026-04-23', pool);
  const b = dailyLevelIndex('2026-04-23', pool);
  assert.equal(a, b);
  assert.ok(pool.includes(a));
});

test('dailyLevelIndex varies across dates', () => {
  const pool = Array.from({ length: 30 }, (_, i) => i);
  const seen = new Set();
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.UTC(2026, 3, i + 1));
    seen.add(dailyLevelIndex(utcDateString(d.getTime()), pool));
  }
  assert.ok(seen.size >= 5, `expected at least 5 distinct picks, got ${seen.size}`);
});

test('dailyLevelIndex throws on empty pool', () => {
  assert.throws(() => dailyLevelIndex('2026-04-23', []), /empty/i);
});
