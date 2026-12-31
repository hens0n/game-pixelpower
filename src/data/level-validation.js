// Whitelist of cube/pig colors the renderer supports.
// Must stay in sync with COLOR_THEMES in src/scenes/GameScene.js
// and PREVIEW_COLORS in src/scenes/MenuScene.js.
export const SUPPORTED_COLORS = new Set([
  'red',
  'yellow',
  'green',
  'blue',
  'brown',
  'pink',
  'white',
  'black',
  'gray',
  'tan',
  'orange',
  'purple',
  'teal',
]);

export const POWER_CELL_KINDS = new Set(['row', 'col', 'burst']);
export const BENCH_COLUMN_COUNT = 5;

function validateCellRef(entry, listName, entryIndex, level, label, seen) {
  if (!entry || typeof entry !== 'object') {
    throw new Error(`${label}: ${listName}[${entryIndex}] is not an object`);
  }
  const rows = level.layout.length;
  const cols = level.layout[0].length;
  if (!Number.isInteger(entry.row) || entry.row < 0 || entry.row >= rows) {
    throw new Error(`${label}: ${listName}[${entryIndex}] has invalid row ${entry.row}`);
  }
  if (!Number.isInteger(entry.col) || entry.col < 0 || entry.col >= cols) {
    throw new Error(`${label}: ${listName}[${entryIndex}] has invalid col ${entry.col}`);
  }
  if (level.layout[entry.row][entry.col] === null) {
    throw new Error(
      `${label}: ${listName}[${entryIndex}] targets empty cell [${entry.row}][${entry.col}]`,
    );
  }
  const key = `${entry.row},${entry.col}`;
  if (seen.has(key)) {
    throw new Error(
      `${label}: ${listName}[${entryIndex}] duplicates cell [${entry.row}][${entry.col}]`,
    );
  }
  seen.add(key);
}

export function validateLevel(level, index) {
  const label = `level ${index + 1}${level?.id ? ` (${level.id})` : ''}`;

  if (!level || typeof level !== 'object') {
    throw new Error(`${label}: level entry is not an object`);
  }
  for (const field of ['id', 'name', 'description']) {
    if (typeof level[field] !== 'string' || level[field].trim().length === 0) {
      throw new Error(`${label}: missing or empty ${field}`);
    }
  }
  if (!Array.isArray(level.layout)) {
    throw new Error(`${label}: missing or invalid layout`);
  }
  if (level.layout.length === 0) {
    throw new Error(`${label}: layout has no rows`);
  }
  if (!Array.isArray(level.layout[0])) {
    throw new Error(`${label}: layout row 0 is not an array`);
  }

  const width = level.layout[0].length;
  if (width === 0) {
    throw new Error(`${label}: layout rows are empty`);
  }

  let totalCubes = 0;
  level.layout.forEach((row, rowIndex) => {
    if (!Array.isArray(row) || row.length !== width) {
      throw new Error(`${label}: layout is not rectangular (row ${rowIndex} has width ${row?.length})`);
    }
    row.forEach((cell, colIndex) => {
      if (cell === null) return;
      if (typeof cell !== 'string' || !SUPPORTED_COLORS.has(cell)) {
        throw new Error(
          `${label}: unknown color "${cell}" at layout[${rowIndex}][${colIndex}]`,
        );
      }
      totalCubes += 1;
    });
  });

  if (totalCubes === 0) {
    throw new Error(`${label}: layout is empty (all cells are null)`);
  }

  if (!Array.isArray(level.bench) || level.bench.length === 0) {
    throw new Error(`${label}: bench must be a non-empty array`);
  }

  level.bench.forEach((pig, pigIndex) => {
    if (!pig || typeof pig !== 'object') {
      throw new Error(`${label}: bench[${pigIndex}] is not an object`);
    }
    if (!SUPPORTED_COLORS.has(pig.color)) {
      throw new Error(`${label}: bench[${pigIndex}] has unknown color "${pig.color}"`);
    }
    if (!Number.isInteger(pig.ammo) || pig.ammo <= 0) {
      throw new Error(`${label}: bench[${pigIndex}] has non-positive ammo ${pig.ammo}`);
    }
  });

  if (level.armoredCells !== undefined) {
    if (!Array.isArray(level.armoredCells)) {
      throw new Error(`${label}: armoredCells must be an array`);
    }
    const seen = new Set();
    level.armoredCells.forEach((entry, entryIndex) => {
      validateCellRef(entry, 'armoredCells', entryIndex, level, label, seen);
      if (!Number.isInteger(entry.hp) || entry.hp < 2) {
        throw new Error(`${label}: armoredCells[${entryIndex}] must have integer hp >= 2 (got ${entry.hp})`);
      }
    });
  }

  if (level.mysteryCells !== undefined) {
    if (!Array.isArray(level.mysteryCells)) {
      throw new Error(`${label}: mysteryCells must be an array`);
    }
    const seen = new Set();
    level.mysteryCells.forEach((entry, entryIndex) => {
      validateCellRef(entry, 'mysteryCells', entryIndex, level, label, seen);
    });
  }

  if (level.powerCells !== undefined) {
    if (!Array.isArray(level.powerCells)) {
      throw new Error(`${label}: powerCells must be an array`);
    }
    const seen = new Set();
    level.powerCells.forEach((entry, entryIndex) => {
      validateCellRef(entry, 'powerCells', entryIndex, level, label, seen);
      if (typeof entry.kind !== 'string' || !POWER_CELL_KINDS.has(entry.kind)) {
        throw new Error(
          `${label}: powerCells[${entryIndex}] has invalid kind "${entry.kind}" (expected row, col, or burst)`,
        );
      }
    });
  }

  if (level.frozenColumns !== undefined) {
    if (!Array.isArray(level.frozenColumns)) {
      throw new Error(`${label}: frozenColumns must be an array`);
    }
    const seenCols = new Set();
    level.frozenColumns.forEach((entry, entryIndex) => {
      if (!entry || typeof entry !== 'object') {
        throw new Error(`${label}: frozenColumns[${entryIndex}] is not an object`);
      }
      if (!Number.isInteger(entry.col) || entry.col < 0 || entry.col >= BENCH_COLUMN_COUNT) {
        throw new Error(`${label}: frozenColumns[${entryIndex}] has invalid col ${entry.col} (expected 0..${BENCH_COLUMN_COUNT - 1})`);
      }
      if (seenCols.has(entry.col)) {
        throw new Error(`${label}: frozenColumns[${entryIndex}] duplicates col ${entry.col}`);
      }
      seenCols.add(entry.col);
      if (!Number.isInteger(entry.unlockAtCleared) || entry.unlockAtCleared < 1) {
        throw new Error(
          `${label}: frozenColumns[${entryIndex}] must have integer unlockAtCleared >= 1 (got ${entry.unlockAtCleared})`,
        );
      }
      if (entry.unlockAtCleared >= totalCubes) {
        throw new Error(
          `${label}: frozenColumns[${entryIndex}] unlockAtCleared (${entry.unlockAtCleared}) must be < totalCubes (${totalCubes})`,
        );
      }
    });
  }
}

export function validateLevels(levels) {
  if (!Array.isArray(levels)) {
    throw new Error('validateLevels: expected an array');
  }
  levels.forEach((level, index) => validateLevel(level, index));
}
