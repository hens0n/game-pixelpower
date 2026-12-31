const SIDES = ['bottom', 'right', 'top', 'left'];
const BENCH_COLUMNS = 5;
const DEFAULT_SEED = 0x51a7c0de;

export function mulberry32(seed = DEFAULT_SEED) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithRng(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cloneBoard(layout) {
  return layout.map(row => [...row]);
}

function countCubes(board) {
  let count = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell !== null) count++;
    }
  }
  return count;
}

function buildHpMap(layout, armoredCells = []) {
  const rows = layout.length;
  const cols = layout[0].length;
  const hp = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (layout[r][c] === null ? 0 : 1)),
  );
  for (const cell of armoredCells) {
    if (cell.row >= 0 && cell.row < rows && cell.col >= 0 && cell.col < cols && layout[cell.row][cell.col] !== null) {
      hp[cell.row][cell.col] = cell.hp;
    }
  }
  return hp;
}

function simulatePig(board, pig, hpGrid = null) {
  const rows = board.length;
  const cols = board[0].length;
  let ammo = pig.ammo;
  let cleared = 0;

  const hit = (r, c) => {
    if (hpGrid) {
      hpGrid[r][c] -= 1;
      ammo -= 1;
      if (hpGrid[r][c] <= 0) {
        board[r][c] = null;
        cleared += 1;
      }
    } else {
      board[r][c] = null;
      ammo -= 1;
      cleared += 1;
    }
  };

  for (const side of SIDES) {
    if (ammo <= 0) break;
    if (side === 'bottom') {
      for (let c = 0; c < cols && ammo > 0; c++) {
        for (let r = rows - 1; r >= 0; r--) {
          if (board[r][c] === null) continue;
          if (board[r][c] === pig.color) hit(r, c);
          break;
        }
      }
    } else if (side === 'right') {
      for (let r = 0; r < rows && ammo > 0; r++) {
        for (let c = cols - 1; c >= 0; c--) {
          if (board[r][c] === null) continue;
          if (board[r][c] === pig.color) hit(r, c);
          break;
        }
      }
    } else if (side === 'top') {
      for (let c = 0; c < cols && ammo > 0; c++) {
        for (let r = 0; r < rows; r++) {
          if (board[r][c] === null) continue;
          if (board[r][c] === pig.color) hit(r, c);
          break;
        }
      }
    } else if (side === 'left') {
      for (let r = 0; r < rows && ammo > 0; r++) {
        for (let c = 0; c < cols; c++) {
          if (board[r][c] === null) continue;
          if (board[r][c] === pig.color) hit(r, c);
          break;
        }
      }
    }
  }
  return { remaining: ammo, cleared };
}

function tryOrdering(layout, ordering, armoredCells = null) {
  const board = cloneBoard(layout);
  const hpGrid = armoredCells && armoredCells.length > 0 ? buildHpMap(layout, armoredCells) : null;
  let queue = ordering.map(pig => ({ color: pig.color, ammo: pig.ammo }));
  const maxPasses = 4;

  for (let pass = 0; pass < maxPasses && queue.length > 0; pass++) {
    const nextQueue = [];
    let progress = false;
    for (const pig of queue) {
      const { remaining, cleared } = simulatePig(board, pig, hpGrid);
      if (cleared > 0) progress = true;
      if (remaining > 0) nextQueue.push({ color: pig.color, ammo: remaining });
    }
    if (countCubes(board) === 0) return true;
    if (!progress) return false;
    queue = nextQueue;
  }
  return countCubes(board) === 0;
}

export function isSolvable(layout, bench, maxAttempts = 2000, seed = DEFAULT_SEED, armoredCells = null) {
  if (tryOrdering(layout, bench, armoredCells)) return true;
  if (tryOrdering(layout, [...bench].reverse(), armoredCells)) return true;
  const rng = mulberry32(seed);
  for (let i = 0; i < maxAttempts; i++) {
    const shuffled = shuffleWithRng(bench, rng);
    if (tryOrdering(layout, shuffled, armoredCells)) return true;
  }
  return false;
}

/**
 * Models the real 5-column FIFO bench (`index % 5`) and multi-pass return queue.
 * Respects optional `armoredCells` and `frozenColumns`.
 * Returns `{ solved, passes, remainingCubes, order }` for inspection or tests.
 */
export function simulateConveyorOrder(level, { colPickOrder = null, maxPasses = 6, maxSlots = 5 } = {}) {
  const layout = level.layout;
  const board = cloneBoard(layout);
  const hpGrid = level.armoredCells?.length ? buildHpMap(layout, level.armoredCells) : null;
  const frozenMap = new Map();
  for (const fc of level.frozenColumns || []) {
    frozenMap.set(fc.col, fc.unlockAtCleared);
  }

  // Distribute bench into 5 FIFO columns (index % 5).
  const columns = Array.from({ length: BENCH_COLUMNS }, () => []);
  level.bench.forEach((pig, idx) => {
    columns[idx % BENCH_COLUMNS].push({ color: pig.color, ammo: pig.ammo });
  });

  const totalCubes = countCubes(board);
  const slots = [];
  const sentOrder = [];
  let clearedTotal = 0;
  let passes = 0;

  const isColUnlocked = (colIdx) => {
    const threshold = frozenMap.get(colIdx);
    return threshold === undefined || clearedTotal >= threshold;
  };

  let pickCursor = 0;
  const maxSteps = level.bench.length * (maxPasses + 2) + 20;

  for (let step = 0; step < maxSteps; step++) {
    if (countCubes(board) === 0) {
      return { solved: true, passes, remainingCubes: 0, order: sentOrder };
    }

    // Prefer launching from a non-empty unlocked column.
    let chosenCol = -1;
    const candidates = [];
    for (let c = 0; c < BENCH_COLUMNS; c++) {
      if (columns[c].length > 0 && isColUnlocked(c)) candidates.push(c);
    }

    if (candidates.length > 0) {
      if (colPickOrder && pickCursor < colPickOrder.length) {
        const preferred = colPickOrder[pickCursor++];
        chosenCol = candidates.includes(preferred) ? preferred : candidates[0];
      } else {
        // Greedy: pick a column whose front pig can clear the most cubes right now.
        let bestHits = -1;
        for (const c of candidates) {
          const testBoard = cloneBoard(board);
          const testHp = hpGrid ? hpGrid.map(row => [...row]) : null;
          const res = simulatePig(testBoard, columns[c][0], testHp);
          const hits = columns[c][0].ammo - res.remaining;
          if (hits > bestHits) {
            bestHits = hits;
            chosenCol = c;
          }
        }
      }
    }

    let pig = null;
    if (chosenCol !== -1) {
      pig = columns[chosenCol].shift();
    } else if (slots.length > 0) {
      pig = slots.shift();
      passes += 1;
      if (passes > maxPasses) {
        return { solved: false, passes, remainingCubes: countCubes(board), order: sentOrder };
      }
    } else {
      break;
    }

    sentOrder.push(pig.color);
    const { remaining, cleared } = simulatePig(board, pig, hpGrid);
    clearedTotal += cleared;
    if (remaining > 0) {
      slots.push({ color: pig.color, ammo: remaining });
      if (slots.length > maxSlots && candidates.length === 0) {
        // Wait slots full and no unlocked columns left — drain front slot on next tick.
      }
    }

    // Immediately retry waiting slots that can now make progress when board changed.
    if (cleared > 0 && slots.length > 0) {
      const stillWaiting = [];
      for (const waiting of slots) {
        const res = simulatePig(board, waiting, hpGrid);
        clearedTotal += res.cleared;
        if (res.remaining > 0) {
          stillWaiting.push({ color: waiting.color, ammo: res.remaining });
        }
      }
      slots.length = 0;
      slots.push(...stillWaiting);
    }
  }

  const remainingCubes = countCubes(board);
  return { solved: remainingCubes === 0, passes, remainingCubes, order: sentOrder };
}

export function isSolvableWithFifoBench(level, attempts = 250, seed = DEFAULT_SEED) {
  const greedy = simulateConveyorOrder(level);
  if (greedy.solved) return true;

  const rng = mulberry32(seed);
  const pickLen = level.bench.length * 2;
  for (let i = 0; i < attempts; i++) {
    const colPickOrder = Array.from({ length: pickLen }, () => Math.floor(rng() * BENCH_COLUMNS));
    if (simulateConveyorOrder(level, { colPickOrder }).solved) return true;
  }
  return false;
}

export function scoreDifficulty(layout, bench) {
  const rows = layout.length;
  const cols = layout[0].length;
  const totalCubes = layout.flat().filter(c => c !== null).length;
  if (totalCubes === 0) return 0;

  const uniqueColors = new Set(layout.flat().filter(c => c !== null)).size;
  const totalAmmo = bench.reduce((sum, pig) => sum + pig.ammo, 0);
  const ammoRatio = totalAmmo / totalCubes;
  const sizeFactor = Math.min(3, Math.max(0, (totalCubes - 25) / 20));
  const colorFactor = Math.min(3, Math.max(0, (uniqueColors - 2) * 0.5));
  const ammoFactor = Math.min(3, Math.max(0, (1.3 - ammoRatio) * 6));

  let blockerCount = 0;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = layout[r][c];
      if (cell === null) continue;
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const neighbor = layout[nr][nc];
        if (neighbor !== null && neighbor !== cell) blockerCount++;
      }
    }
  }
  const blockerFactor = Math.min(2, (blockerCount / Math.max(1, totalCubes * 4)) * 6);
  return Math.min(10, Math.max(0, sizeFactor + colorFactor + ammoFactor + blockerFactor));
}
