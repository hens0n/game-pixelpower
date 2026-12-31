import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { LEVELS } from './levels.js';
import { validateLevel } from './level-validation.js';
import { dailyPool } from '../game/daily.js';
import { isSolvable } from '../../tools/generator/solver.js';

test('daily pool contains a sensible mix of campaign and pixel-art levels', () => {
  const pool = dailyPool(LEVELS);
  assert.ok(pool.length >= 50, `expected >= 50 daily levels, got ${pool.length}`);
  assert.ok(pool.length <= 70, `expected <= 70 daily levels, got ${pool.length}`);
  assert.ok(pool.some(i => i < 50), 'expected campaign levels in daily pool');
  assert.ok(pool.some(i => i >= 50), 'expected pixel-art levels in daily pool');
});

test('all 100 levels are deterministically solvable', () => {
  assert.equal(LEVELS.length, 100);
  LEVELS.forEach((level, i) => {
    assert.ok(
      isSolvable(level.layout, level.bench, 2000, 1000 + i, level.armoredCells || null),
      `level ${i + 1} (${level.id}) is not solvable`,
    );
  });
});

test('every LEVELS entry passes structural validation', () => {
  LEVELS.forEach((level, index) => {
    assert.doesNotThrow(() => validateLevel(level, index));
  });
});

test('campaign uses teal and includes all special mechanics', () => {
  const tealLevels = LEVELS.filter(l => l.layout.flat().includes('teal'));
  assert.ok(tealLevels.length >= 4, `expected >= 4 levels using teal, got ${tealLevels.length}`);
  assert.ok(LEVELS.some(l => l.armoredCells?.length > 0), 'expected armoredCells levels');
  assert.ok(LEVELS.some(l => l.mysteryCells?.length > 0), 'expected mysteryCells levels');
  assert.ok(LEVELS.some(l => l.powerCells?.length > 0), 'expected powerCells levels');
  assert.ok(LEVELS.some(l => l.frozenColumns?.length > 0), 'expected frozenColumns levels');
});

test('LEVELS contains no duplicate layouts', () => {
  const seen = new Map();

  LEVELS.forEach((level, index) => {
    const key = JSON.stringify(level.layout);
    const existing = seen.get(key);
    assert.equal(
      existing,
      undefined,
      `duplicate layout at level ${index + 1} (${level.id}), already used by level ${existing?.level} (${existing?.id})`,
    );
    seen.set(key, { level: index + 1, id: level.id });
  });
});

test('LEVELS ammo exactly matches total cell HP per color', () => {
  LEVELS.forEach((level, index) => {
    const hpMap = new Map();
    for (const armored of level.armoredCells || []) {
      hpMap.set(`${armored.row},${armored.col}`, armored.hp);
    }

    const expectedHpCounts = {};
    for (let r = 0; r < level.layout.length; r++) {
      for (let c = 0; c < level.layout[r].length; c++) {
        const cell = level.layout[r][c];
        if (cell !== null) {
          const hp = hpMap.get(`${r},${c}`) || 1;
          expectedHpCounts[cell] = (expectedHpCounts[cell] || 0) + hp;
        }
      }
    }

    const ammoCounts = {};
    for (const pig of level.bench) {
      ammoCounts[pig.color] = (ammoCounts[pig.color] || 0) + pig.ammo;
    }

    const allColors = new Set([...Object.keys(expectedHpCounts), ...Object.keys(ammoCounts)]);
    for (const color of allColors) {
      const expectedHp = expectedHpCounts[color] || 0;
      const ammo = ammoCounts[color] || 0;
      assert.equal(
        ammo,
        expectedHp,
        `level ${index + 1} (${level.id}): ${color} has ${ammo} ammo but ${expectedHp} total HP`,
      );
    }
  });
});

test('LEVELS contains no duplicate names', () => {
  const seen = new Map();

  LEVELS.forEach((level, index) => {
    const existing = seen.get(level.name);
    assert.equal(
      existing,
      undefined,
      `duplicate name at level ${index + 1} (${level.id}), already used by level ${existing?.level} (${existing?.id})`,
    );
    seen.set(level.name, { level: index + 1, id: level.id });
  });
});
