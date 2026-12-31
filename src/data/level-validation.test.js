import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { SUPPORTED_COLORS, validateLevel } from './level-validation.js';

const VALID_LEVEL = {
  id: 'valid',
  name: 'Valid Level',
  description: 'test',
  layout: [
    ['red', null],
    [null, 'blue'],
  ],
  bench: [
    { color: 'red', ammo: 1 },
    { color: 'blue', ammo: 1 },
  ],
};

test('SUPPORTED_COLORS is a non-empty set', () => {
  assert.ok(SUPPORTED_COLORS instanceof Set);
  assert.ok(SUPPORTED_COLORS.size > 0);
});

test('validateLevel accepts a level with all supported colors', () => {
  assert.doesNotThrow(() => validateLevel(VALID_LEVEL, 0));
});

test('validateLevel rejects an unknown color in the layout', () => {
  const bad = { ...VALID_LEVEL, layout: [['red'], ['grey']] };
  assert.throws(
    () => validateLevel(bad, 0),
    /level 1.*grey/,
  );
});

test('validateLevel rejects an unknown color in the bench', () => {
  const bad = { ...VALID_LEVEL, bench: [{ color: 'magenta', ammo: 1 }] };
  assert.throws(
    () => validateLevel(bad, 4),
    /level 5.*magenta/,
  );
});

test('validateLevel rejects a non-rectangular layout', () => {
  const bad = { ...VALID_LEVEL, layout: [['red'], ['red', 'blue']] };
  assert.throws(
    () => validateLevel(bad, 0),
    /rectangular/i,
  );
});

test('validateLevel rejects an empty bench', () => {
  const bad = { ...VALID_LEVEL, bench: [] };
  assert.throws(
    () => validateLevel(bad, 0),
    /bench/i,
  );
});

test('validateLevel rejects a missing layout', () => {
  const bad = { ...VALID_LEVEL, layout: undefined };
  assert.throws(
    () => validateLevel(bad, 0),
    /layout/i,
  );
});

test('validateLevel rejects a bench pig with non-positive ammo', () => {
  const bad = { ...VALID_LEVEL, bench: [{ color: 'red', ammo: 0 }] };
  assert.throws(
    () => validateLevel(bad, 0),
    /ammo/i,
  );
});

test('validateLevel rejects an all-null layout', () => {
  const bad = { ...VALID_LEVEL, layout: [[null, null], [null, null]] };
  assert.throws(
    () => validateLevel(bad, 0),
    /empty/i,
  );
});

test('validateLevel rejects missing id, name, or description', () => {
  for (const field of ['id', 'name', 'description']) {
    const bad = { ...VALID_LEVEL, [field]: '' };
    assert.throws(() => validateLevel(bad, 0), new RegExp(field, 'i'));
    const missing = { ...VALID_LEVEL, [field]: undefined };
    assert.throws(() => validateLevel(missing, 0), new RegExp(field, 'i'));
  }
});

test('validateLevel accepts valid special mechanics fields', () => {
  const rich = {
    id: 'rich',
    name: 'Rich Mechanics',
    description: 'Has all optional special mechanics.',
    layout: [
      ['red', 'blue', 'teal'],
      ['yellow', 'green', 'purple'],
    ],
    bench: [
      { color: 'red', ammo: 2 },
      { color: 'blue', ammo: 1 },
      { color: 'teal', ammo: 1 },
      { color: 'yellow', ammo: 1 },
      { color: 'green', ammo: 1 },
      { color: 'purple', ammo: 1 },
    ],
    armoredCells: [{ row: 0, col: 0, hp: 2 }],
    mysteryCells: [{ row: 0, col: 1 }],
    powerCells: [{ row: 1, col: 2, kind: 'burst' }],
    frozenColumns: [{ col: 3, unlockAtCleared: 2 }],
  };
  assert.doesNotThrow(() => validateLevel(rich, 0));
});

test('validateLevel rejects invalid armoredCells', () => {
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, armoredCells: [{ row: 0, col: 0, hp: 1 }] }, 0),
    /hp >= 2/i,
  );
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, armoredCells: [{ row: 0, col: 1, hp: 2 }] }, 0),
    /empty cell/i,
  );
  assert.throws(
    () => validateLevel({
      ...VALID_LEVEL,
      armoredCells: [{ row: 0, col: 0, hp: 2 }, { row: 0, col: 0, hp: 2 }],
    }, 0),
    /duplicate/i,
  );
});

test('validateLevel rejects invalid mysteryCells', () => {
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, mysteryCells: [{ row: 0, col: 1 }] }, 0),
    /empty cell/i,
  );
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, mysteryCells: [{ row: 5, col: 0 }] }, 0),
    /invalid row/i,
  );
});

test('validateLevel rejects invalid powerCells', () => {
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, powerCells: [{ row: 0, col: 0, kind: 'laser' }] }, 0),
    /invalid kind/i,
  );
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, powerCells: [{ row: 1, col: 0, kind: 'row' }] }, 0),
    /empty cell/i,
  );
});

test('validateLevel rejects invalid frozenColumns', () => {
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, frozenColumns: [{ col: 5, unlockAtCleared: 1 }] }, 0),
    /invalid col/i,
  );
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, frozenColumns: [{ col: 0, unlockAtCleared: 0 }] }, 0),
    /unlockAtCleared/i,
  );
  assert.throws(
    () => validateLevel({ ...VALID_LEVEL, frozenColumns: [{ col: 0, unlockAtCleared: 2 }] }, 0),
    /totalCubes/i,
  );
  assert.throws(
    () => validateLevel({
      ...VALID_LEVEL,
      frozenColumns: [{ col: 0, unlockAtCleared: 1 }, { col: 0, unlockAtCleared: 1 }],
    }, 0),
    /duplicate/i,
  );
});
