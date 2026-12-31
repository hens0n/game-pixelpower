import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { isSolvable, isSolvableWithFifoBench, scoreDifficulty, simulateConveyorOrder } from './solver.js';

test('single-color column board is solvable', () => {
  const layout = [
    ['red', 'yellow'],
    ['red', 'yellow'],
    ['red', 'yellow'],
  ];
  const bench = [
    { color: 'red', ammo: 3 },
    { color: 'yellow', ammo: 3 },
  ];
  assert.ok(isSolvable(layout, bench));
});

test('impossible board returns false', () => {
  const layout = [
    ['red', 'red'],
    ['red', 'red'],
  ];
  const bench = [
    { color: 'yellow', ammo: 10 },
  ];
  assert.ok(!isSolvable(layout, bench));
});

test('board requiring ordering is solvable', () => {
  const layout = [
    ['yellow', 'red'],
    ['red', 'yellow'],
  ];
  const bench = [
    { color: 'red', ammo: 2 },
    { color: 'yellow', ammo: 2 },
  ];
  assert.ok(isSolvable(layout, bench));
});

test('scoreDifficulty returns a number between 0 and 10', () => {
  const layout = [
    ['red', 'yellow'],
    ['red', 'yellow'],
  ];
  const bench = [
    { color: 'red', ammo: 2 },
    { color: 'yellow', ammo: 2 },
  ];
  const score = scoreDifficulty(layout, bench);
  assert.ok(score >= 0 && score <= 10, `score ${score} out of range`);
});

test('tight ammo scores higher than generous ammo', () => {
  const layout = [
    ['red', 'yellow', 'green'],
    ['red', 'yellow', 'green'],
    ['red', 'yellow', 'green'],
  ];
  const generousBench = [
    { color: 'red', ammo: 5 },
    { color: 'yellow', ammo: 5 },
    { color: 'green', ammo: 5 },
  ];
  const tightBench = [
    { color: 'red', ammo: 3 },
    { color: 'yellow', ammo: 3 },
    { color: 'green', ammo: 3 },
  ];
  assert.ok(scoreDifficulty(layout, tightBench) > scoreDifficulty(layout, generousBench));
});

test('scoreDifficulty ignores null cells and scales past 4 colors', () => {
  const sparse = [
    ['red', null, null, null, null],
    [null, 'yellow', null, null, null],
    [null, null, 'green', null, null],
    [null, null, null, 'blue', null],
    [null, null, null, null, 'purple'],
  ];
  const bench = ['red', 'yellow', 'green', 'blue', 'purple'].map(c => ({ color: c, ammo: 1 }));
  const score5 = scoreDifficulty(sparse, bench);

  const sparse4 = sparse.map(row => row.map(c => (c === 'purple' ? 'red' : c)));
  const bench4 = [
    { color: 'red', ammo: 2 },
    { color: 'yellow', ammo: 1 },
    { color: 'green', ammo: 1 },
    { color: 'blue', ammo: 1 },
  ];
  const score4 = scoreDifficulty(sparse4, bench4);
  assert.ok(score5 > score4, `expected 5 colors (${score5}) > 4 colors (${score4})`);
});

test('scoreDifficulty counts horizontal blockers as well as vertical', () => {
  const verticalStripes = [
    ['red', 'yellow', 'red', 'yellow'],
    ['red', 'yellow', 'red', 'yellow'],
    ['red', 'yellow', 'red', 'yellow'],
    ['red', 'yellow', 'red', 'yellow'],
  ];
  const solid = [
    ['red', 'red', 'red', 'red'],
    ['red', 'red', 'red', 'red'],
    ['yellow', 'yellow', 'yellow', 'yellow'],
    ['yellow', 'yellow', 'yellow', 'yellow'],
  ];
  const bench = [
    { color: 'red', ammo: 8 },
    { color: 'yellow', ammo: 8 },
  ];
  assert.ok(scoreDifficulty(verticalStripes, bench) > scoreDifficulty(solid, bench));
});

test('simulateConveyorOrder and isSolvableWithFifoBench handle armored cells and frozen columns', () => {
  const level = {
    layout: [
      ['red', 'blue'],
      ['blue', 'red'],
    ],
    bench: [
      { color: 'red', ammo: 3 },
      { color: 'blue', ammo: 2 },
    ],
    armoredCells: [{ row: 0, col: 0, hp: 2 }],
    frozenColumns: [{ col: 1, unlockAtCleared: 1 }],
  };
  const res = simulateConveyorOrder(level);
  assert.equal(res.solved, true);
  assert.equal(isSolvableWithFifoBench(level), true);
});

test('isSolvable is deterministic for a given seed', () => {
  const layout = [
    ['red', 'blue', 'yellow'],
    ['yellow', 'red', 'blue'],
    ['blue', 'yellow', 'red'],
  ];
  const bench = [
    { color: 'red', ammo: 3 },
    { color: 'blue', ammo: 3 },
    { color: 'yellow', ammo: 3 },
  ];
  assert.equal(isSolvable(layout, bench, 50, 12345), isSolvable(layout, bench, 50, 12345));
});
