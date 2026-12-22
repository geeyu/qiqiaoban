import { BUILTIN_LEVELS } from '../js/levels.js';
import {
  PIECE_DEFS,
  TOTAL_AREA,
  getWorldVertices,
  polygonArea,
  polygonIntersectionArea,
  polygonsTouch,
  getBoundingBox,
} from '../js/geometry.js';

let allPassed = true;
const expectedIds = new Set(PIECE_DEFS.map((p) => p.id));
const seenIds = new Set();

console.log(`Verifying ${BUILTIN_LEVELS.length} Tangram levels...\n`);

for (const level of BUILTIN_LEVELS) {
  const errors = [];
  if (seenIds.has(level.id)) errors.push(`Duplicate id: ${level.id}`);
  seenIds.add(level.id);
  if (level.solution.length !== 7) {
    errors.push(`Expected 7 pieces, got ${level.solution.length}`);
  }
  const ids = new Set(level.solution.map((p) => p.id));
  for (const id of expectedIds) {
    if (!ids.has(id)) errors.push(`Missing piece: ${id}`);
  }

  const polys = level.solution.map((p) => ({
    id: p.id,
    verts: getWorldVertices(p.id, p.x, p.y, p.rot, p.flip),
  }));

  // Total area check
  const totalArea = polys.reduce((acc, p) => acc + polygonArea(p.verts), 0);
  if (Math.abs(totalArea - TOTAL_AREA) > 1e-4) {
    errors.push(`Total area ${totalArea.toFixed(6)} != ${TOTAL_AREA}`);
  }

  // Pairwise non-overlap check
  for (let i = 0; i < polys.length; i++) {
    for (let j = i + 1; j < polys.length; j++) {
      const overlap = polygonIntersectionArea(polys[i].verts, polys[j].verts);
      if (overlap > 1e-5) {
        errors.push(
          `Overlap between ${polys[i].id} and ${polys[j].id}: area = ${overlap.toFixed(6)}`
        );
      }
    }
  }

  // Connectivity check (BFS)
  const visited = new Set([0]);
  const queue = [0];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (let next = 0; next < polys.length; next++) {
      if (!visited.has(next) && polygonsTouch(polys[cur].verts, polys[next].verts, 1e-3)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  if (visited.size !== polys.length) {
    errors.push(`Disconnected figure! Only ${visited.size}/7 pieces connected.`);
  }

  const bbox = getBoundingBox(polys.map((p) => p.verts));
  if (errors.length === 0) {
    if (BUILTIN_LEVELS.length <= 20 || level.stageNum <= 10 || level.stageNum > 95) {
      console.log(
        `[PASS] #${String(level.stageNum).padStart(3, '0')} ${level.id.padEnd(14)} (${level.name}) — ${bbox.width.toFixed(2)}×${bbox.height.toFixed(2)}`
      );
    }
  } else {
    allPassed = false;
    console.error(`[FAIL] #${level.stageNum} ${level.id} (${level.name}):`);
    for (const err of errors) console.error(`       - ${err}`);
  }
}

if (!allPassed) {
  process.exit(1);
}
console.log(`\nAll ${BUILTIN_LEVELS.length} levels passed strict mathematical verification!`);
