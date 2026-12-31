import { strict as assert } from 'node:assert';
import { test, beforeEach } from 'node:test';

function installLocalStorage(initial = {}) {
  const store = { ...initial };
  globalThis.window = globalThis.window || {};
  globalThis.window.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    _store: store,
  };
  if (globalThis.window.innerWidth === undefined) {
    globalThis.window.innerWidth = 1080;
    globalThis.window.innerHeight = 1920;
  }
}

async function freshImport() {
  return import(`./gameState.js?cacheBust=${Math.random()}`);
}

beforeEach(() => installLocalStorage());

test('module imports safely when window is undefined', async () => {
  const savedWindow = globalThis.window;
  delete globalThis.window;
  try {
    const mod = await freshImport();
    assert.deepEqual(mod.gameState.viewport, { width: 0, height: 0 });
    assert.equal(mod.gameState.unlockedLevelCount, 1);
    assert.equal(mod.isSoundMuted(), false);
    mod.setSoundMuted(true);
    assert.equal(mod.isSoundMuted(), true);
  } finally {
    globalThis.window = savedWindow;
  }
});

test('fresh localStorage yields schema v2 defaults', async () => {
  installLocalStorage();
  const mod = await freshImport();
  assert.equal(mod.gameState.completedLevels.length, 0);
  assert.equal(mod.gameState.unlockedLevelCount, 1);
  assert.equal(mod.gameState.daily.streak, 0);
  assert.equal(mod.gameState.daily.bestStreak, 0);
  assert.equal(mod.gameState.daily.lastDate, null);
  assert.equal(mod.gameState.daily.lastStars, null);
  assert.equal(mod.gameState.daily.streakFreezes, 1);
  assert.equal(mod.gameState.soundMuted, false);
});

test('corrupt JSON and non-object JSON fall back to defaults', async () => {
  installLocalStorage({ 'pixelpower-progress-v2': '{not valid json' });
  let mod = await freshImport();
  assert.equal(mod.gameState.completedLevels.length, 0);
  assert.equal(mod.gameState.unlockedLevelCount, 1);

  installLocalStorage({ 'pixelpower-progress-v2': 'null' });
  mod = await freshImport();
  assert.equal(mod.gameState.unlockedLevelCount, 1);

  installLocalStorage({ 'pixelpower-progress-v2': '42' });
  mod = await freshImport();
  assert.equal(mod.gameState.daily.streakFreezes, 1);
});

test('throwing localStorage does not crash load or persist', async () => {
  globalThis.window = {
    innerWidth: 800,
    innerHeight: 600,
    localStorage: {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('quota'); },
      removeItem: () => { throw new Error('denied'); },
    },
  };
  const mod = await freshImport();
  assert.equal(mod.gameState.unlockedLevelCount, 1);
  mod.markLevelCompleted(0, 10, 3, 12345);
  assert.equal(mod.getStarsForLevel(0), 3);
  assert.equal(mod.getBestTimeForLevel(0), 12345);
  mod.syncStoredProgress();
});

test('normalizes malformed v2 entries, rejects negatives, and dedupes keeping max stars and min time', async () => {
  installLocalStorage({
    'pixelpower-progress-v2': JSON.stringify({
      completedLevels: [
        -1,
        { index: -3, stars: 3 },
        { index: 1.5, stars: 2 },
        'bad',
        null,
        { index: 2, stars: 1, bestTimeMs: 5000 },
        { index: 2, stars: 3, bestTimeMs: 3200 },
        { index: 2, stars: 2, bestTimeMs: 4100 },
        { index: 0, stars: 99, bestTimeMs: -10 },
        { index: 4, stars: 2 },
        4,
      ],
      unlockedLevelCount: -5,
      daily: {
        lastDate: '2026-02-29',
        streak: 5,
        bestStreak: 2,
        lastStars: 4,
        streakFreezes: 9,
      },
      soundMuted: 'yes',
    }),
  });
  const mod = await freshImport();
  assert.deepEqual(mod.gameState.completedLevels, [
    { index: 0, stars: null },
    { index: 2, stars: 3, bestTimeMs: 3200 },
    { index: 4, stars: 2 },
  ]);
  assert.equal(mod.gameState.unlockedLevelCount, 1);
  assert.equal(mod.gameState.daily.lastDate, null);
  assert.equal(mod.gameState.daily.streak, 5);
  assert.equal(mod.gameState.daily.bestStreak, 5);
  assert.equal(mod.gameState.daily.lastStars, null);
  assert.equal(mod.gameState.daily.streakFreezes, 2);
  assert.equal(mod.gameState.soundMuted, false);
});

test('normalizes streakFreezes=0 without resetting to default', async () => {
  installLocalStorage({
    'pixelpower-progress-v2': JSON.stringify({
      completedLevels: [],
      unlockedLevelCount: 1,
      daily: {
        lastDate: '2026-04-23',
        streak: 3,
        bestStreak: 3,
        lastStars: 2,
        streakFreezes: 0,
      },
    }),
  });
  const mod = await freshImport();
  assert.equal(mod.gameState.daily.streakFreezes, 0);
});

test('migrates v1 to v2 with stars=null on existing completions', async () => {
  installLocalStorage({
    'pixelpower-progress-v1': JSON.stringify({
      completedLevels: [0, 3, 7],
      unlockedLevelCount: 8,
    }),
  });
  const mod = await freshImport();
  assert.equal(mod.gameState.completedLevels.length, 3);
  assert.deepEqual(mod.gameState.completedLevels[0], { index: 0, stars: null });
  assert.deepEqual(mod.gameState.completedLevels[2], { index: 7, stars: null });
  assert.equal(mod.gameState.unlockedLevelCount, 8);
  assert.equal(mod.gameState.daily.streakFreezes, 1);
  assert.equal(mod.gameState.soundMuted, false);
  assert.equal(globalThis.window.localStorage._store['pixelpower-progress-v1'], undefined);
  assert.ok(globalThis.window.localStorage._store['pixelpower-progress-v2']);
});

test('markLevelCompleted stores stars and keeps the max on re-clears', async () => {
  installLocalStorage();
  const mod = await freshImport();
  mod.markLevelCompleted(0, 100, 2);
  assert.deepEqual(mod.gameState.completedLevels[0], { index: 0, stars: 2 });
  mod.markLevelCompleted(0, 100, 1);
  assert.deepEqual(mod.gameState.completedLevels[0], { index: 0, stars: 2 });
  mod.markLevelCompleted(0, 100, 3);
  assert.deepEqual(mod.gameState.completedLevels[0], { index: 0, stars: 3 });
});

test('markLevelCompleted stores bestTimeMs and keeps the minimum on re-clears', async () => {
  installLocalStorage();
  const mod = await freshImport();
  assert.equal(mod.getBestTimeForLevel(1), null);
  mod.markLevelCompleted(1, 100, 2, 15000);
  assert.equal(mod.getBestTimeForLevel(1), 15000);
  mod.markLevelCompleted(1, 100, 3, 20000);
  assert.equal(mod.getBestTimeForLevel(1), 15000);
  assert.equal(mod.getStarsForLevel(1), 3);
  mod.markLevelCompleted(1, 100, 1, 9500);
  assert.equal(mod.getBestTimeForLevel(1), 9500);
  assert.equal(mod.getStarsForLevel(1), 3);
  // invalid timeMs ignored
  mod.markLevelCompleted(1, 100, 3, -500);
  assert.equal(mod.getBestTimeForLevel(1), 9500);
});

test('getTotalStars sums stars and treats null as 0', async () => {
  installLocalStorage({
    'pixelpower-progress-v2': JSON.stringify({
      completedLevels: [
        { index: 0, stars: null },
        { index: 1, stars: 2 },
        { index: 2, stars: 3 },
      ],
      unlockedLevelCount: 4,
    }),
  });
  const mod = await freshImport();
  assert.equal(mod.getTotalStars(), 5);
  mod.markLevelCompleted(0, 10, 3);
  assert.equal(mod.getTotalStars(), 8);
});

test('soundMuted getter/setter persists to localStorage', async () => {
  installLocalStorage();
  const mod = await freshImport();
  assert.equal(mod.isSoundMuted(), false);
  mod.setSoundMuted(true);
  assert.equal(mod.isSoundMuted(), true);
  const persisted = JSON.parse(globalThis.window.localStorage._store['pixelpower-progress-v2']);
  assert.equal(persisted.soundMuted, true);
  mod.setSoundMuted(0);
  assert.equal(mod.isSoundMuted(), false);
});

test('markLevelCompleted unlocks the next level and syncStoredProgress persists edits', async () => {
  installLocalStorage();
  const mod = await freshImport();
  assert.equal(mod.isLevelUnlocked(0), true);
  assert.equal(mod.isLevelUnlocked(1), false);
  assert.equal(mod.isLevelUnlocked(-1), false);
  mod.markLevelCompleted(0, 100, 3);
  assert.equal(mod.gameState.unlockedLevelCount, 2);
  assert.equal(mod.isLevelUnlocked(1), true);
  assert.equal(mod.isLevelUnlocked(2), false);

  mod.gameState.unlockedLevelCount = 5;
  mod.syncStoredProgress();
  const persisted = JSON.parse(globalThis.window.localStorage._store['pixelpower-progress-v2']);
  assert.equal(persisted.unlockedLevelCount, 5);
});

test('getStarsForLevel returns null for uncleared, number for cleared', async () => {
  installLocalStorage();
  const mod = await freshImport();
  assert.equal(mod.getStarsForLevel(5), null);
  mod.markLevelCompleted(5, 100, 3);
  assert.equal(mod.getStarsForLevel(5), 3);
});

test('completeDaily validates stars and dateStr', async () => {
  installLocalStorage();
  const mod = await freshImport();
  assert.throws(() => mod.completeDaily(0, '2026-04-23'), /Invalid stars/i);
  assert.throws(() => mod.completeDaily(4, '2026-04-23'), /Invalid stars/i);
  assert.throws(() => mod.completeDaily(2.5, '2026-04-23'), /Invalid stars/i);
  assert.throws(() => mod.completeDaily(3, '2026-02-29'), /Invalid date string/i);
  assert.throws(() => mod.completeDaily(3, 'bad'), /Invalid date string/i);
});

test('completeDaily with no prior date sets streak=1', async () => {
  installLocalStorage();
  const mod = await freshImport();
  const result = mod.completeDaily(3, '2026-04-23');
  assert.equal(result.streak, 1);
  assert.equal(result.bestStreak, 1);
  assert.equal(result.extended, true);
  assert.equal(result.broken, false);
  assert.equal(result.usedGrace, false);
  assert.equal(result.usedFreeze, false);
  assert.equal(result.earnedFreeze, false);
  assert.equal(result.clockRollback, false);
  assert.equal(mod.gameState.daily.streak, 1);
  assert.equal(mod.gameState.daily.lastDate, '2026-04-23');
});

test('completeDaily same-day replay updates stars but not streak', async () => {
  installLocalStorage();
  const mod = await freshImport();
  mod.completeDaily(1, '2026-04-23');
  const r2 = mod.completeDaily(3, '2026-04-23');
  assert.equal(r2.streak, 1);
  assert.equal(r2.extended, false);
  assert.equal(r2.usedGrace, false);
  assert.equal(r2.clockRollback, false);
  assert.equal(mod.gameState.daily.lastStars, 3);
});

test('completeDaily clock rollback does not reset streak or move lastDate backwards', async () => {
  installLocalStorage();
  const mod = await freshImport();
  mod.completeDaily(3, '2026-04-23');
  mod.completeDaily(3, '2026-04-24');
  const r = mod.completeDaily(1, '2026-04-20');
  assert.equal(r.clockRollback, true);
  assert.equal(r.broken, false);
  assert.equal(r.extended, false);
  assert.equal(r.streak, 2);
  assert.equal(mod.gameState.daily.streak, 2);
  assert.equal(mod.gameState.daily.lastDate, '2026-04-24');
  assert.equal(mod.gameState.daily.lastStars, 3);
});

test('completeDaily next-day continues streak', async () => {
  installLocalStorage();
  const mod = await freshImport();
  mod.completeDaily(3, '2026-04-23');
  const r2 = mod.completeDaily(2, '2026-04-24');
  assert.equal(r2.streak, 2);
  assert.equal(r2.extended, true);
  assert.equal(r2.usedGrace, false);
});

test('completeDaily with one-day gap uses grace and extends', async () => {
  installLocalStorage();
  const mod = await freshImport();
  mod.completeDaily(3, '2026-04-23');
  const r2 = mod.completeDaily(2, '2026-04-25');
  assert.equal(r2.streak, 2);
  assert.equal(r2.extended, true);
  assert.equal(r2.usedGrace, true);
  assert.equal(r2.usedFreeze, true);
  assert.equal(mod.gameState.daily.streakFreezes, 0);
});

test('completeDaily with one-day gap breaks when no freezes remain', async () => {
  installLocalStorage();
  const mod = await freshImport();
  mod.completeDaily(3, '2026-04-23');
  mod.completeDaily(3, '2026-04-25'); // uses the 1 default freeze
  assert.equal(mod.gameState.daily.streakFreezes, 0);
  const r3 = mod.completeDaily(2, '2026-04-27'); // another 1-day gap with 0 freezes
  assert.equal(r3.streak, 1);
  assert.equal(r3.broken, true);
  assert.equal(r3.usedGrace, false);
  assert.equal(r3.usedFreeze, false);
  assert.equal(r3.extended, false);
});

test('completeDaily awards streak freeze every 7 days capped at 2', async () => {
  installLocalStorage();
  const mod = await freshImport();
  let last;
  for (let day = 1; day <= 7; day++) {
    last = mod.completeDaily(3, `2026-05-0${day}`);
  }
  assert.equal(last.streak, 7);
  assert.equal(last.earnedFreeze, true);
  assert.equal(mod.gameState.daily.streakFreezes, 2);

  // Day 14: already at max 2, does not exceed cap
  for (let day = 8; day <= 14; day++) {
    const d = String(day).padStart(2, '0');
    last = mod.completeDaily(3, `2026-05-${d}`);
  }
  assert.equal(last.streak, 14);
  assert.equal(last.earnedFreeze, false);
  assert.equal(mod.gameState.daily.streakFreezes, 2);
});

test('completeDaily with two-day gap breaks and resets to 1', async () => {
  installLocalStorage();
  const mod = await freshImport();
  mod.completeDaily(3, '2026-04-23');
  const r2 = mod.completeDaily(2, '2026-04-26');
  assert.equal(r2.streak, 1);
  assert.equal(r2.broken, true);
  assert.equal(r2.previousStreak, 1);
  assert.equal(r2.usedGrace, false);
});

test('completeDaily does not set broken when previousStreak is 0', async () => {
  installLocalStorage({
    'pixelpower-progress-v2': JSON.stringify({
      completedLevels: [],
      unlockedLevelCount: 1,
      daily: { lastDate: '2026-04-01', streak: 0, bestStreak: 2, lastStars: 1, streakFreezes: 0 },
    }),
  });
  const mod = await freshImport();
  const r = mod.completeDaily(3, '2026-04-23');
  assert.equal(r.broken, false);
  assert.equal(r.streak, 1);
  assert.equal(r.bestStreak, 2);
});

test('completeDaily tracks bestStreak across breaks', async () => {
  installLocalStorage();
  const mod = await freshImport();
  mod.completeDaily(3, '2026-04-23');
  mod.completeDaily(3, '2026-04-24');
  mod.completeDaily(3, '2026-04-25');
  mod.completeDaily(3, '2026-05-01');
  assert.equal(mod.gameState.daily.streak, 1);
  assert.equal(mod.gameState.daily.bestStreak, 3);
});

test('getEffectiveDailyState computes live status without mutating storage', async () => {
  installLocalStorage();
  const mod = await freshImport();

  // Never played
  const s0 = mod.getEffectiveDailyState('2026-04-23');
  assert.deepEqual(s0, {
    streak: 0,
    bestStreak: 0,
    lastDate: null,
    lastStars: null,
    playedToday: false,
    atRisk: false,
    freezes: 1,
    brokenSinceLastPlay: false,
  });

  mod.completeDaily(2, '2026-04-23');
  const snapshotBefore = globalThis.window.localStorage._store['pixelpower-progress-v2'];

  // Played today
  assert.equal(mod.getEffectiveDailyState('2026-04-23').playedToday, true);
  assert.equal(mod.getEffectiveDailyState('2026-04-23').atRisk, false);

  // Next day (at risk)
  const s1 = mod.getEffectiveDailyState('2026-04-24');
  assert.equal(s1.streak, 1);
  assert.equal(s1.playedToday, false);
  assert.equal(s1.atRisk, true);
  assert.equal(s1.brokenSinceLastPlay, false);

  // One-day gap with freeze available (still savable / at risk)
  const s2 = mod.getEffectiveDailyState('2026-04-25');
  assert.equal(s2.streak, 1);
  assert.equal(s2.atRisk, true);
  assert.equal(s2.brokenSinceLastPlay, false);

  // Broken gap
  const s3 = mod.getEffectiveDailyState('2026-04-26');
  assert.equal(s3.streak, 0);
  assert.equal(s3.bestStreak, 1);
  assert.equal(s3.atRisk, false);
  assert.equal(s3.brokenSinceLastPlay, true);

  // Storage was never mutated by reads
  assert.equal(globalThis.window.localStorage._store['pixelpower-progress-v2'], snapshotBefore);
});

test('getEffectiveDailyState marks one-day gap as broken when freezes === 0', async () => {
  installLocalStorage({
    'pixelpower-progress-v2': JSON.stringify({
      completedLevels: [],
      unlockedLevelCount: 1,
      daily: { lastDate: '2026-04-23', streak: 4, bestStreak: 4, lastStars: 3, streakFreezes: 0 },
    }),
  });
  const mod = await freshImport();
  const s = mod.getEffectiveDailyState('2026-04-25');
  assert.equal(s.streak, 0);
  assert.equal(s.brokenSinceLastPlay, true);
  assert.equal(s.atRisk, false);
  assert.equal(s.freezes, 0);
});
