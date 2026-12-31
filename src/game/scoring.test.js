import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { computeStars, countWastedPigs } from './scoring.js';

test('countWastedPigs counts launched pigs with leftover ammo (legacy)', () => {
  const launchedHistory = [
    { color: 'red', initialAmmo: 4, finalAmmo: 0 },
    { color: 'blue', initialAmmo: 3, finalAmmo: 2 },
    { color: 'green', initialAmmo: 2, finalAmmo: 0 },
  ];
  assert.equal(countWastedPigs({ launchedHistory, remaining: 0 }), 1);
});

test('countWastedPigs counts remaining pigs as wasted', () => {
  const launchedHistory = [
    { color: 'red', initialAmmo: 4, finalAmmo: 0 },
  ];
  assert.equal(countWastedPigs({ launchedHistory, remaining: 2 }), 2);
});

test('countWastedPigs combines leftover-ammo and remaining pigs', () => {
  const launchedHistory = [
    { color: 'red', initialAmmo: 4, finalAmmo: 1 },
    { color: 'blue', initialAmmo: 3, finalAmmo: 0 },
  ];
  assert.equal(countWastedPigs({ launchedHistory, remaining: 1 }), 2);
});

test('per-pig entity: returning once with leftover ammo then emptying counts as 0 wasted', () => {
  const launchedHistory = [
    { pigId: 'pig-1', color: 'red', initialAmmo: 4, finalAmmo: 2 },
    { pigId: 'pig-2', color: 'blue', initialAmmo: 3, finalAmmo: 0 },
    { pigId: 'pig-1', color: 'red', initialAmmo: 2, finalAmmo: 0 },
  ];
  assert.equal(
    countWastedPigs({ launchedHistory, remaining: 0, activePigIds: [] }),
    0,
  );
  assert.equal(
    computeStars({ launchedHistory, remaining: 0, activePigIds: [] }),
    3,
  );
});

test('per-pig entity: pig currently sitting in queue with leftover ammo counts as 1 wasted, never 2', () => {
  const launchedHistory = [
    { pigId: 'pig-1', color: 'red', initialAmmo: 4, finalAmmo: 2 },
    { pigId: 'pig-2', color: 'blue', initialAmmo: 3, finalAmmo: 0 },
  ];
  assert.equal(
    countWastedPigs({ launchedHistory, remaining: 1, remainingPigIds: ['pig-1'] }),
    1,
  );
  assert.equal(
    countWastedPigs({ launchedHistory, remaining: 1, activePigIds: ['pig-1'] }),
    1,
  );
  assert.equal(
    computeStars({ launchedHistory, remaining: 1, activePigIds: ['pig-1'] }),
    2,
  );
});

test('per-pig entity: multiple returns with pig ending in queue counts only once plus unlaunched bench pigs', () => {
  const launchedHistory = [
    { pigId: 'pig-1', color: 'red', initialAmmo: 5, finalAmmo: 3 },
    { pigId: 'pig-1', color: 'red', initialAmmo: 3, finalAmmo: 1 },
    { pigId: 'pig-2', color: 'blue', initialAmmo: 2, finalAmmo: 0 },
  ];
  // remaining=2 covers pig-1 in queue + 1 unlaunched pig on bench
  assert.equal(
    countWastedPigs({ launchedHistory, remaining: 2, activePigIds: ['pig-1'] }),
    2,
  );
  assert.equal(
    computeStars({ launchedHistory, remaining: 2, activePigIds: ['pig-1'] }),
    1,
  );
});

test('per-pig entity: omitted remaining count still counts unique remainingPigIds', () => {
  const launchedHistory = [
    { pigId: 'pig-1', color: 'red', initialAmmo: 4, finalAmmo: 2 },
  ];
  assert.equal(
    countWastedPigs({ launchedHistory, remainingPigIds: ['pig-1', 'pig-1'] }),
    1,
  );
});

test('computeStars returns 3 for zero wasted pigs', () => {
  assert.equal(computeStars({ launchedHistory: [
    { color: 'red', initialAmmo: 2, finalAmmo: 0 },
  ], remaining: 0 }), 3);
});

test('computeStars returns 2 for exactly one wasted pig', () => {
  assert.equal(computeStars({ launchedHistory: [
    { color: 'red', initialAmmo: 2, finalAmmo: 1 },
  ], remaining: 0 }), 2);
});

test('computeStars returns 1 for two or more wasted pigs', () => {
  assert.equal(computeStars({ launchedHistory: [
    { color: 'red', initialAmmo: 2, finalAmmo: 1 },
    { color: 'blue', initialAmmo: 2, finalAmmo: 1 },
  ], remaining: 0 }), 1);
  assert.equal(computeStars({ launchedHistory: [], remaining: 5 }), 1);
});

test('computeStars treats a pig with finalAmmo === initialAmmo (never fired) as wasted', () => {
  assert.equal(computeStars({ launchedHistory: [
    { color: 'red', initialAmmo: 3, finalAmmo: 3 },
  ], remaining: 0 }), 2);
});
