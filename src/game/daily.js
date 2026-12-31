const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86400000;

export function isValidDateString(str) {
  if (typeof str !== 'string') return false;
  const match = DATE_RE.exec(str);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export function utcDateString(ms = Date.now()) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function msUntilNextUtcMidnight(now = new Date()) {
  const ms = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(ms)) {
    throw new Error(`msUntilNextUtcMidnight: invalid timestamp "${now}"`);
  }
  const d = new Date(ms);
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return nextMidnight - ms;
}

function parseUtcDate(str) {
  if (!isValidDateString(str)) {
    throw new Error(`Invalid date string "${str}": expected YYYY-MM-DD`);
  }
  const [y, m, d] = str.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function dayDelta(fromStr, toStr) {
  return Math.round((parseUtcDate(toStr) - parseUtcDate(fromStr)) / MS_PER_DAY);
}

export function dailyPool(levels) {
  const indexes = [];
  levels.forEach((level, i) => {
    if (level.dailyEligible === true) indexes.push(i);
  });
  if (indexes.length === 0) {
    throw new Error('dailyPool: no daily-eligible levels found');
  }
  return indexes;
}

function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function dailyLevelIndex(dateStr, pool) {
  if (pool.length === 0) {
    throw new Error('dailyLevelIndex: pool is empty');
  }
  const h = hashString(dateStr);
  return pool[h % pool.length];
}
