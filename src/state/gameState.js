import { dayDelta, isValidDateString } from '../game/daily.js';

const V1_KEY = 'pixelpower-progress-v1';
const V2_KEY = 'pixelpower-progress-v2';
const DEFAULT_FREEZES = 1;
const MAX_FREEZES = 2;
const FREEZE_EARN_INTERVAL = 7;

const EMPTY_DAILY = {
  lastDate: null,
  streak: 0,
  bestStreak: 0,
  lastStars: null,
  streakFreezes: DEFAULT_FREEZES,
};

function getStorage() {
  return typeof window !== 'undefined' && window.localStorage
    ? window.localStorage
    : null;
}

function getViewport() {
  if (typeof window !== 'undefined') {
    return { width: window.innerWidth, height: window.innerHeight };
  }
  return { width: 0, height: 0 };
}

function emptyProgress() {
  return {
    schemaVersion: 2,
    completedLevels: [],
    unlockedLevelCount: 1,
    daily: { ...EMPTY_DAILY },
    soundMuted: false,
  };
}

function normalizeBestTime(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function normalizeNonNegInt(value, fallback = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function normalizeCompleted(entry) {
  if (typeof entry === 'number') {
    return Number.isInteger(entry) && entry >= 0
      ? { index: entry, stars: null }
      : null;
  }
  if (entry && typeof entry === 'object' && Number.isInteger(entry.index) && entry.index >= 0) {
    const stars = Number.isInteger(entry.stars) && entry.stars >= 1 && entry.stars <= 3
      ? entry.stars
      : null;
    const normalized = { index: entry.index, stars };
    const bestTimeMs = normalizeBestTime(entry.bestTimeMs);
    if (bestTimeMs !== null) {
      normalized.bestTimeMs = bestTimeMs;
    }
    return normalized;
  }
  return null;
}

function dedupeCompleted(entries) {
  if (!Array.isArray(entries)) return [];
  const byIndex = new Map();
  for (const raw of entries) {
    const norm = normalizeCompleted(raw);
    if (!norm) continue;
    const existing = byIndex.get(norm.index);
    if (!existing) {
      byIndex.set(norm.index, norm);
    } else {
      const bestStars = Math.max(existing.stars ?? 0, norm.stars ?? 0);
      existing.stars = bestStars > 0 ? bestStars : null;
      if (norm.bestTimeMs !== undefined) {
        existing.bestTimeMs = existing.bestTimeMs !== undefined
          ? Math.min(existing.bestTimeMs, norm.bestTimeMs)
          : norm.bestTimeMs;
      }
    }
  }
  return Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
}

function normalizeDaily(raw) {
  const lastDate = typeof raw?.lastDate === 'string' && isValidDateString(raw.lastDate)
    ? raw.lastDate
    : null;
  const streak = normalizeNonNegInt(raw?.streak, 0);
  const bestStreak = Math.max(streak, normalizeNonNegInt(raw?.bestStreak, 0));
  const lastStars = Number.isInteger(raw?.lastStars) && raw.lastStars >= 1 && raw.lastStars <= 3
    ? raw.lastStars
    : null;
  const rawFreezes = raw?.streakFreezes;
  const streakFreezes = typeof rawFreezes === 'number' && Number.isFinite(rawFreezes)
    ? Math.min(MAX_FREEZES, Math.max(0, Math.floor(rawFreezes)))
    : DEFAULT_FREEZES;
  return {
    lastDate,
    streak,
    bestStreak,
    lastStars,
    streakFreezes,
  };
}

function loadStoredProgress() {
  const storage = getStorage();
  if (!storage) return emptyProgress();

  try {
    const rawV2 = storage.getItem(V2_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (!parsed || typeof parsed !== 'object') {
        return emptyProgress();
      }
      return {
        schemaVersion: 2,
        completedLevels: dedupeCompleted(parsed.completedLevels),
        unlockedLevelCount: Math.max(1, normalizeNonNegInt(parsed.unlockedLevelCount, 1)),
        daily: normalizeDaily(parsed.daily),
        soundMuted: parsed.soundMuted === true,
      };
    }

    const rawV1 = storage.getItem(V1_KEY);
    if (rawV1) {
      const parsed = JSON.parse(rawV1);
      if (!parsed || typeof parsed !== 'object') {
        return emptyProgress();
      }
      const migrated = {
        schemaVersion: 2,
        completedLevels: dedupeCompleted(
          Array.isArray(parsed.completedLevels)
            ? parsed.completedLevels
                .filter((v) => Number.isInteger(v) && v >= 0)
                .map((v) => ({ index: v, stars: null }))
            : [],
        ),
        unlockedLevelCount: Math.max(1, normalizeNonNegInt(parsed.unlockedLevelCount, 1)),
        daily: { ...EMPTY_DAILY },
        soundMuted: false,
      };
      storage.setItem(V2_KEY, JSON.stringify(migrated));
      JSON.parse(storage.getItem(V2_KEY));
      storage.removeItem(V1_KEY);
      return migrated;
    }
  } catch {
    // Fall through to empty default on any parse / storage failure.
  }
  return emptyProgress();
}

function persistProgress() {
  const storage = getStorage();
  if (!storage) return;

  try {
    storage.setItem(
      V2_KEY,
      JSON.stringify({
        schemaVersion: 2,
        completedLevels: gameState.completedLevels,
        unlockedLevelCount: gameState.unlockedLevelCount,
        daily: gameState.daily,
        soundMuted: Boolean(gameState.soundMuted),
      }),
    );
  } catch {
    // Ignore storage failures so gameplay still works in restricted contexts.
  }
}

const stored = loadStoredProgress();

export const gameState = {
  currentScene: 'boot',
  viewport: getViewport(),
  phase: 'initializing',
  progress: 'Milestone 3 level progression',
  notes: [
    'Responsive Phaser project scaffold is active.',
    'Milestone 3 adds level progression, scalable boards, and selectable levels.',
  ],
  selectedLevelIndex: 0,
  completedLevels: stored.completedLevels,
  unlockedLevelCount: stored.unlockedLevelCount,
  daily: stored.daily,
  soundMuted: stored.soundMuted,
  gameplay: null,
};

export function isLevelUnlocked(index) {
  return index >= 0 && index < gameState.unlockedLevelCount;
}

export function getHighestUnlockedLevelIndex(totalLevels) {
  return Math.max(0, Math.min(gameState.unlockedLevelCount - 1, totalLevels - 1));
}

export function getStarsForLevel(index) {
  const entry = gameState.completedLevels.find((e) => e.index === index);
  return entry ? entry.stars : null;
}

export function getBestTimeForLevel(index) {
  const entry = gameState.completedLevels.find((e) => e.index === index);
  return entry && typeof entry.bestTimeMs === 'number' ? entry.bestTimeMs : null;
}

export function getTotalStars() {
  return gameState.completedLevels.reduce((sum, entry) => sum + (entry.stars ?? 0), 0);
}

export function isLevelCompleted(index) {
  return gameState.completedLevels.some((e) => e.index === index);
}

export function isSoundMuted() {
  return Boolean(gameState.soundMuted);
}

export function setSoundMuted(muted) {
  gameState.soundMuted = Boolean(muted);
  persistProgress();
}

export function markLevelCompleted(index, totalLevels, stars, timeMs = null) {
  const existing = gameState.completedLevels.find((e) => e.index === index);
  const incoming = Number.isInteger(stars) && stars >= 1 && stars <= 3 ? stars : null;
  const incomingTime = normalizeBestTime(timeMs);

  if (existing) {
    const best = Math.max(existing.stars ?? 0, incoming ?? 0);
    existing.stars = best > 0 ? best : null;
    if (incomingTime !== null) {
      existing.bestTimeMs = existing.bestTimeMs !== undefined
        ? Math.min(existing.bestTimeMs, incomingTime)
        : incomingTime;
    }
  } else {
    const entry = { index, stars: incoming };
    if (incomingTime !== null) {
      entry.bestTimeMs = incomingTime;
    }
    gameState.completedLevels = [...gameState.completedLevels, entry]
      .sort((a, b) => a.index - b.index);
  }

  gameState.unlockedLevelCount = Math.max(
    gameState.unlockedLevelCount,
    Math.min(totalLevels, index + 2),
  );
  persistProgress();
}

export function setSelectedLevelIndex(index, totalLevels) {
  gameState.selectedLevelIndex = Math.max(0, Math.min(index, getHighestUnlockedLevelIndex(totalLevels)));
}

export function syncStoredProgress() {
  persistProgress();
}

export function getEffectiveDailyState(todayStr) {
  if (!isValidDateString(todayStr)) {
    throw new Error(`Invalid date string "${todayStr}": expected YYYY-MM-DD`);
  }

  const { lastDate, streak, bestStreak, lastStars, streakFreezes: freezes } = gameState.daily;

  if (!lastDate || streak === 0) {
    return {
      streak: 0,
      bestStreak,
      lastDate,
      lastStars,
      playedToday: lastDate === todayStr,
      atRisk: false,
      freezes,
      brokenSinceLastPlay: false,
    };
  }

  const delta = dayDelta(lastDate, todayStr);

  if (delta <= 0) {
    return {
      streak,
      bestStreak,
      lastDate,
      lastStars,
      playedToday: delta === 0,
      atRisk: false,
      freezes,
      brokenSinceLastPlay: false,
    };
  }

  if (delta === 1) {
    return {
      streak,
      bestStreak,
      lastDate,
      lastStars,
      playedToday: false,
      atRisk: true,
      freezes,
      brokenSinceLastPlay: false,
    };
  }

  if (delta === 2 && freezes > 0) {
    return {
      streak,
      bestStreak,
      lastDate,
      lastStars,
      playedToday: false,
      atRisk: true,
      freezes,
      brokenSinceLastPlay: false,
    };
  }

  return {
    streak: 0,
    bestStreak,
    lastDate,
    lastStars,
    playedToday: false,
    atRisk: false,
    freezes,
    brokenSinceLastPlay: true,
  };
}

export function completeDaily(stars, dateStr) {
  if (!Number.isInteger(stars) || stars < 1 || stars > 3) {
    throw new Error(`Invalid stars value "${stars}": expected integer 1..3`);
  }
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid date string "${dateStr}": expected YYYY-MM-DD`);
  }

  const previousStreak = gameState.daily.streak;

  if (gameState.daily.lastDate === dateStr) {
    const prevStars = gameState.daily.lastStars ?? 0;
    gameState.daily.lastStars = Math.max(prevStars, stars);
    persistProgress();
    return {
      streak: gameState.daily.streak,
      bestStreak: gameState.daily.bestStreak,
      previousStreak,
      extended: false,
      broken: false,
      usedGrace: false,
      usedFreeze: false,
      earnedFreeze: false,
      clockRollback: false,
    };
  }

  const delta = gameState.daily.lastDate
    ? dayDelta(gameState.daily.lastDate, dateStr)
    : null;

  if (delta !== null && delta < 0) {
    return {
      streak: gameState.daily.streak,
      bestStreak: gameState.daily.bestStreak,
      previousStreak,
      extended: false,
      broken: false,
      usedGrace: false,
      usedFreeze: false,
      earnedFreeze: false,
      clockRollback: true,
    };
  }

  let broken = false;
  let extended = false;
  let usedGrace = false;
  let usedFreeze = false;
  let earnedFreeze = false;

  if (delta === null) {
    gameState.daily.streak = 1;
    extended = true;
  } else if (delta === 1) {
    gameState.daily.streak = previousStreak + 1;
    extended = true;
  } else if (delta === 2) {
    if (previousStreak > 0 && gameState.daily.streakFreezes > 0) {
      gameState.daily.streakFreezes -= 1;
      gameState.daily.streak = previousStreak + 1;
      extended = true;
      usedGrace = true;
      usedFreeze = true;
    } else if (previousStreak === 0) {
      gameState.daily.streak = 1;
      extended = true;
    } else {
      broken = true;
      gameState.daily.streak = 1;
    }
  } else {
    broken = previousStreak > 0;
    extended = !broken;
    gameState.daily.streak = 1;
  }

  if (
    extended &&
    gameState.daily.streak > 0 &&
    gameState.daily.streak % FREEZE_EARN_INTERVAL === 0 &&
    gameState.daily.streakFreezes < MAX_FREEZES
  ) {
    gameState.daily.streakFreezes += 1;
    earnedFreeze = true;
  }

  gameState.daily.lastDate = dateStr;
  gameState.daily.lastStars = stars;
  gameState.daily.bestStreak = Math.max(gameState.daily.bestStreak, gameState.daily.streak);
  persistProgress();

  return {
    streak: gameState.daily.streak,
    bestStreak: gameState.daily.bestStreak,
    previousStreak,
    extended,
    broken,
    usedGrace,
    usedFreeze,
    earnedFreeze,
    clockRollback: false,
  };
}
