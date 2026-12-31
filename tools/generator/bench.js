function countColors(layout) {
  const counts = {};
  for (const row of layout) {
    for (const color of row) {
      if (color !== null) counts[color] = (counts[color] || 0) + 1;
    }
  }
  return counts;
}

export function buildBench(layout, { benchRange, rng = Math.random }) {
  const colorCounts = countColors(layout);
  const colors = Object.keys(colorCounts);
  const totalAmmo = Object.values(colorCounts).reduce((a, b) => a + b, 0);
  const [minPigs, maxPigs] = benchRange;
  const effectiveMin = Math.min(minPigs, totalAmmo);
  const effectiveMax = Math.max(effectiveMin, Math.min(maxPigs, totalAmmo));
  const pigCount = effectiveMin + Math.floor(rng() * (effectiveMax - effectiveMin + 1));

  const colorAmmo = { ...colorCounts };

  const pigs = [];
  for (const color of colors) {
    let remaining = colorAmmo[color];
    const pigsForColor = Math.max(1, Math.round((colorAmmo[color] / totalAmmo) * pigCount));
    for (let i = 0; i < pigsForColor && remaining > 0; i++) {
      const isLast = i === pigsForColor - 1;
      const ammo = isLast ? remaining : Math.max(1, Math.floor(remaining / (pigsForColor - i)) + Math.floor(rng() * 2));
      const clamped = Math.min(ammo, remaining);
      pigs.push({ color, ammo: clamped });
      remaining -= clamped;
    }
    if (remaining > 0 && pigs.length > 0) pigs[pigs.length - 1].ammo += remaining;
  }

  // Enforce maxPigs by merging the two smallest pigs sharing a color.
  while (pigs.length > effectiveMax) {
    const byColor = new Map();
    pigs.forEach((pig, idx) => {
      if (!byColor.has(pig.color)) byColor.set(pig.color, []);
      byColor.get(pig.color).push(idx);
    });
    let mergePair = null;
    let bestSum = Infinity;
    for (const indices of byColor.values()) {
      if (indices.length < 2) continue;
      indices.sort((a, b) => pigs[a].ammo - pigs[b].ammo);
      const sum = pigs[indices[0]].ammo + pigs[indices[1]].ammo;
      if (sum < bestSum) {
        bestSum = sum;
        mergePair = [indices[0], indices[1]];
      }
    }
    if (!mergePair) break; // Every color has only 1 pig; cannot merge without breaking exactness.
    const [keepIdx, dropIdx] = mergePair;
    pigs[keepIdx].ammo += pigs[dropIdx].ammo;
    pigs.splice(dropIdx, 1);
  }

  // Enforce minPigs by splitting the largest pig with ammo >= 2.
  while (pigs.length < effectiveMin) {
    let bestIdx = -1;
    let bestAmmo = 1;
    for (let i = 0; i < pigs.length; i++) {
      if (pigs[i].ammo > bestAmmo) {
        bestAmmo = pigs[i].ammo;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    const target = pigs[bestIdx];
    const first = Math.floor(target.ammo / 2);
    const second = target.ammo - first;
    target.ammo = first;
    pigs.push({ color: target.color, ammo: second });
  }

  for (let i = pigs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pigs[i], pigs[j]] = [pigs[j], pigs[i]];
  }
  return pigs;
}
