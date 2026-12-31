/**
 * Counts wasted pigs for a finished run.
 *
 * Legacy mode (entries without `pigId`):
 *   Counts every entry in `launchedHistory` with `finalAmmo > 0` plus `remaining`.
 *
 * Per-pig-entity mode (entries carrying `pigId != null`):
 *   Deduplicates `launchedHistory` by `pigId`, keeping the latest entry per pig.
 *   Any `pigId` present in `remainingPigIds` / `activePigIds` (still in bench,
 *   queue, or conveyor) is excluded from the history leftover count so a pig
 *   that returned to queue is counted only once (via `remaining`).
 *
 * Expected fields from GameScene:
 *   `{ launchedHistory, remaining, activePigIds }` where each entry in
 *   `launchedHistory` includes `{ pigId, initialAmmo, finalAmmo }`.
 *
 * @param {object} params
 * @param {Array<{ pigId?: string|number, initialAmmo?: number, finalAmmo: number }>} [params.launchedHistory=[]]
 * @param {number} [params.remaining=0] Count of pigs still in bench, queue, or conveyor.
 * @param {Iterable<string|number>} [params.remainingPigIds] IDs of pigs still in bench, queue, or conveyor.
 * @param {Iterable<string|number>} [params.activePigIds] Alias for `remainingPigIds`.
 * @returns {number}
 */
export function countWastedPigs({
  launchedHistory = [],
  remaining = 0,
  remainingPigIds,
  activePigIds,
} = {}) {
  const excludedIds = new Set();
  const idSource = remainingPigIds ?? activePigIds;
  if (idSource) {
    for (const id of idSource) {
      if (id !== undefined && id !== null) excludedIds.add(id);
    }
  }

  const latestByPigId = new Map();
  let legacyLeftover = 0;

  for (const pig of launchedHistory) {
    if (pig && pig.pigId !== undefined && pig.pigId !== null) {
      latestByPigId.set(pig.pigId, pig);
    } else if (pig && pig.finalAmmo > 0) {
      legacyLeftover += 1;
    }
  }

  let entityLeftover = 0;
  for (const [pigId, pig] of latestByPigId) {
    if (excludedIds.has(pigId)) continue;
    if (pig.finalAmmo > 0) entityLeftover += 1;
  }

  const remainingCount = idSource
    ? Math.max(remaining, excludedIds.size)
    : remaining;

  return legacyLeftover + entityLeftover + Math.max(0, remainingCount);
}

/**
 * Computes 1–3 stars for a run using the same inputs as `countWastedPigs`.
 *
 * @param {Parameters<typeof countWastedPigs>[0]} params
 * @returns {1 | 2 | 3}
 */
export function computeStars(params) {
  const wasted = countWastedPigs(params);
  if (wasted === 0) return 3;
  if (wasted === 1) return 2;
  return 1;
}
