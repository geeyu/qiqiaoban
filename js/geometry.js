// Core Tangram (七巧板) geometry, transforms, polygon math, snapping, and solution evaluator.
// Coordinate system: standard Tangram square has side length 4 (total area = 16).
// Screen / SVG convention: +x right, +y down, clockwise positive rotation.

export const SQRT2 = Math.SQRT2;
export const TOTAL_AREA = 16;

function centerPolygon(verts) {
  let cx = 0;
  let cy = 0;
  for (const [x, y] of verts) {
    cx += x;
    cy += y;
  }
  cx /= verts.length;
  cy /= verts.length;
  return verts.map(([x, y]) => [x - cx, y - cy]);
}

const RAW_SHAPES = {
  // Large right isosceles triangle: legs = 2*sqrt(2), hypotenuse = 4, area = 4
  large: [
    [0, 0],
    [2 * SQRT2, 0],
    [0, 2 * SQRT2],
  ],
  // Medium right isosceles triangle: legs = 2, hypotenuse = 2*sqrt(2), area = 2
  medium: [
    [0, 0],
    [2, 0],
    [0, 2],
  ],
  // Small right isosceles triangle: legs = sqrt(2), hypotenuse = 2, area = 1
  small: [
    [0, 0],
    [SQRT2, 0],
    [0, SQRT2],
  ],
  // Square: side = sqrt(2), diagonal = 2, area = 2
  square: [
    [0, 0],
    [SQRT2, 0],
    [SQRT2, SQRT2],
    [0, SQRT2],
  ],
  // Parallelogram: base = 2, slant side = sqrt(2), height = 1, area = 2
  parallelogram: [
    [0, 0],
    [2, 0],
    [1, 1],
    [-1, 1],
  ],
};

export const PIECE_DEFS = [
  {
    id: 'large1',
    type: 'large',
    name: '大三角·甲',
    area: 4,
    chiral: false,
    localVerts: centerPolygon(RAW_SHAPES.large),
  },
  {
    id: 'large2',
    type: 'large',
    name: '大三角·乙',
    area: 4,
    chiral: false,
    localVerts: centerPolygon(RAW_SHAPES.large),
  },
  {
    id: 'medium',
    type: 'medium',
    name: '中三角',
    area: 2,
    chiral: false,
    localVerts: centerPolygon(RAW_SHAPES.medium),
  },
  {
    id: 'small1',
    type: 'small',
    name: '小三角·甲',
    area: 1,
    chiral: false,
    localVerts: centerPolygon(RAW_SHAPES.small),
  },
  {
    id: 'small2',
    type: 'small',
    name: '小三角·乙',
    area: 1,
    chiral: false,
    localVerts: centerPolygon(RAW_SHAPES.small),
  },
  {
    id: 'square',
    type: 'square',
    name: '正方形',
    area: 2,
    chiral: false,
    localVerts: centerPolygon(RAW_SHAPES.square),
  },
  {
    id: 'parallelogram',
    type: 'parallelogram',
    name: '平行四边形',
    area: 2,
    chiral: true,
    localVerts: centerPolygon(RAW_SHAPES.parallelogram),
  },
];

export const PIECE_MAP = Object.fromEntries(PIECE_DEFS.map((p) => [p.id, p]));

export function normalizeAngle(deg) {
  let a = deg % 360;
  if (a < 0) a += 360;
  return Math.abs(a - 360) < 1e-9 ? 0 : a;
}

/**
 * Transform a piece's local vertices into world coordinates (grid units).
 */
export function getWorldVertices(pieceId, x, y, rotDeg, flipped = false) {
  const def = PIECE_MAP[pieceId];
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  let verts = def.localVerts;
  if (flipped) {
    // Reflect horizontally across local y-axis, reverse order to preserve CW winding
    verts = [...verts].reverse().map(([vx, vy]) => [-vx, vy]);
  }

  return verts.map(([vx, vy]) => [
    x + vx * cos - vy * sin,
    y + vx * sin + vy * cos,
  ]);
}

/**
 * Shoelace area (positive for CW in y-down coordinates).
 */
export function polygonArea(verts) {
  let sum = 0;
  for (let i = 0; i < verts.length; i++) {
    const [x1, y1] = verts[i];
    const [x2, y2] = verts[(i + 1) % verts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

export function polygonCentroid(verts) {
  let cx = 0;
  let cy = 0;
  for (const [x, y] of verts) {
    cx += x;
    cy += y;
  }
  return [cx / verts.length, cy / verts.length];
}

export function getBoundingBox(polygons) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polygons) {
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
  };
}

/**
 * Ensure polygon vertices are in clockwise order (y-down screen coordinates: signed area > 0).
 */
function ensureCW(verts) {
  let sum = 0;
  for (let i = 0; i < verts.length; i++) {
    const [x1, y1] = verts[i];
    const [x2, y2] = verts[(i + 1) % verts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum >= 0 ? verts : [...verts].reverse();
}

/**
 * Exact convex polygon intersection via Sutherland-Hodgman clipping.
 * Both polygons must be convex (all 7 Tangram pieces are convex).
 */
export function clipConvexPolygon(subjectPoly, clipPoly) {
  let output = ensureCW(subjectPoly);
  const clip = ensureCW(clipPoly);

  for (let i = 0; i < clip.length; i++) {
    if (output.length === 0) return [];
    const [ax, ay] = clip[i];
    const [bx, by] = clip[(i + 1) % clip.length];
    const ex = bx - ax;
    const ey = by - ay;

    // For CW polygon in y-down, inside is to the right of directed edge A->B: cross(AB, AP) >= 0
    const isInside = ([px, py]) => ex * (py - ay) - ey * (px - ax) >= -1e-9;

    const intersect = ([p1x, p1y], [p2x, p2y]) => {
      const dx = p2x - p1x;
      const dy = p2y - p1y;
      const denom = ex * dy - ey * dx;
      if (Math.abs(denom) < 1e-12) return [p2x, p2y];
      const t = (ex * (ay - p1y) - ey * (ax - p1x)) / denom;
      return [p1x + t * dx, p1y + t * dy];
    };

    const input = output;
    output = [];
    let prev = input[input.length - 1];
    let prevInside = isInside(prev);

    for (const curr of input) {
      const currInside = isInside(curr);
      if (currInside) {
        if (!prevInside) output.push(intersect(prev, curr));
        output.push(curr);
      } else if (prevInside) {
        output.push(intersect(prev, curr));
      }
      prev = curr;
      prevInside = currInside;
    }
  }
  return output;
}

export function polygonIntersectionArea(polyA, polyB) {
  const clipped = clipConvexPolygon(polyA, polyB);
  if (clipped.length < 3) return 0;
  return polygonArea(clipped);
}

/**
 * Point-in-convex-polygon test (inclusive of boundary).
 */
export function pointInPolygon(px, py, poly) {
  const cw = ensureCW(poly);
  for (let i = 0; i < cw.length; i++) {
    const [ax, ay] = cw[i];
    const [bx, by] = cw[(i + 1) % cw.length];
    const cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    if (cross < -1e-9) return false;
  }
  return true;
}

function pointSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) {
    return (px - ax) ** 2 + (py - ay) ** 2;
  }
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

/**
 * Returns true if two convex polygons touch at a vertex or along an edge (or overlap).
 */
export function polygonsTouch(polyA, polyB, eps = 1e-3) {
  const epsSq = eps * eps;
  for (const [px, py] of polyA) {
    if (pointInPolygon(px, py, polyB)) return true;
    for (let j = 0; j < polyB.length; j++) {
      const [ax, ay] = polyB[j];
      const [bx, by] = polyB[(j + 1) % polyB.length];
      if (pointSegmentDistSq(px, py, ax, ay, bx, by) <= epsSq) return true;
    }
  }
  for (const [px, py] of polyB) {
    if (pointInPolygon(px, py, polyA)) return true;
    for (let j = 0; j < polyA.length; j++) {
      const [ax, ay] = polyA[j];
      const [bx, by] = polyA[(j + 1) % polyA.length];
      if (pointSegmentDistSq(px, py, ax, ay, bx, by) <= epsSq) return true;
    }
  }
  return false;
}

/**
 * Fit a Tangram piece to an exact list of world vertices.
 * Verifies that the vertices are a rigid transformation (rot in 15° or 45° multiples + optional flip)
 * of the piece, returning { id, x, y, rot, flip }.
 */
export function fitPieceToVertices(pieceId, targetVerts, eps = 1e-4) {
  const def = PIECE_MAP[pieceId];
  if (!def || targetVerts.length !== def.localVerts.length) {
    throw new Error(`Vertex count mismatch for ${pieceId}`);
  }
  const [cx, cy] = polygonCentroid(targetVerts);
  const flipOptions = def.chiral ? [false, true] : [false];

  for (const flip of flipOptions) {
    for (let rot = 0; rot < 360; rot += 15) {
      const cand = getWorldVertices(pieceId, cx, cy, rot, flip);
      // Check if cand matches targetVerts as a set of points
      let allMatch = true;
      for (const [tx, ty] of targetVerts) {
        let found = false;
        for (const [vx, vy] of cand) {
          if (Math.hypot(tx - vx, ty - vy) < eps) {
            found = true;
            break;
          }
        }
        if (!found) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        return { id: pieceId, x: cx, y: cy, rot, flip };
      }
    }
  }
  throw new Error(
    `Vertices do not match rigid transform of Tangram piece "${pieceId}": ${JSON.stringify(targetVerts)}`
  );
}

/**
 * Extract unique snap points (vertices + edge midpoints) from a list of polygons.
 */
export function extractSnapPoints(polygons, includeMidpoints = true) {
  const pts = [];
  const addPoint = (x, y, weight) => {
    for (const p of pts) {
      if (Math.hypot(p.x - x, p.y - y) < 1e-3) {
        p.weight = Math.max(p.weight, weight);
        return;
      }
    }
    pts.push({ x, y, weight });
  };

  for (const poly of polygons) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      addPoint(x1, y1, 1.0);
      if (includeMidpoints) {
        addPoint((x1 + x2) * 0.5, (y1 + y2) * 0.5, 0.75);
      }
    }
  }
  return pts;
}

/**
 * Extract outer boundary vertices, midpoints, and outer boundary edges of a puzzle silhouette.
 * Only exposes visibly external silhouette geometry so magnetic snapping feels crisp & natural.
 */
export function extractSilhouetteSnapFeatures(solutionPolys) {
  const boundaryPoints = [];
  const boundaryEdges = [];

  const addUniquePt = (x, y, weight = 1.0) => {
    for (const p of boundaryPoints) {
      if (Math.hypot(p.x - x, p.y - y) < 1e-3) {
        p.weight = Math.max(p.weight, weight);
        return;
      }
    }
    boundaryPoints.push({ x, y, weight });
  };

  // A point is on the outer boundary if a small ring around it isn't 100% covered by the 7 polygons.
  const isBoundaryPoint = (px, py) => {
    const r = 0.04;
    const samples = 12;
    for (let k = 0; k < samples; k++) {
      const ang = (k * Math.PI * 2) / samples;
      const sx = px + Math.cos(ang) * r;
      const sy = py + Math.sin(ang) * r;
      let covered = false;
      for (const poly of solutionPolys) {
        if (pointInPolygon(sx, sy, poly)) {
          covered = true;
          break;
        }
      }
      if (!covered) return true;
    }
    return false;
  };

  for (const poly of solutionPolys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const [x1, y1] = a;
      const [x2, y2] = b;
      if (isBoundaryPoint(x1, y1)) addUniquePt(x1, y1, 1.0);
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      if (isBoundaryPoint(mx, my)) {
        addUniquePt(mx, my, 0.85);
        boundaryEdges.push([a, b]);
      }
    }
  }

  return { points: boundaryPoints, edges: boundaryEdges };
}

/**
 * Helper: check if piece at (0,0,rot,flip) matches slot at (0,0,slot.rot,slot.flip) geometrically.
 */
export function pieceMatchesSlotOrientation(pieceId, rot, flip, slot) {
  const def = PIECE_MAP[pieceId];
  if (!def || PIECE_MAP[slot.id]?.type !== def.type) return false;
  const pv = getWorldVertices(pieceId, 0, 0, rot, flip);
  const sv = getWorldVertices(slot.id, 0, 0, slot.rot, slot.flip);
  return polygonIntersectionArea(pv, sv) >= def.area * 0.96;
}

/**
 * Precompute stationary neighbor geometry ONCE on drag start so pointermove does zero redundant math!
 */
export function buildSnapNeighborsCache(otherPieces, silhouetteFeatures = null) {
  const otherPolys = otherPieces.map((p) =>
    getWorldVertices(p.id, p.x, p.y, p.rot, p.flip)
  );
  const otherBoxes = otherPolys.map((poly) => getBoundingBox([poly]));
  const otherSnapPts = extractSnapPoints(otherPolys, true);
  const silEdges = Array.isArray(silhouetteFeatures)
    ? []
    : silhouetteFeatures?.edges || [];
  const allTargetEdges = [...silEdges];
  for (const poly of otherPolys) {
    for (let j = 0; j < poly.length; j++) {
      allTargetEdges.push([poly[j], poly[(j + 1) % poly.length]]);
    }
  }
  return { otherPolys, otherBoxes, otherSnapPts, allTargetEdges };
}

/**
 * 3-Tier Magnetic Snapping Engine:
 *   Tier 1: Dynamic solution slot lock (highest pull when piece orientation matches an open slot)
 *   Tier 2: Vertex-to-vertex & midpoint-to-vertex snap against neighbors + silhouette outer boundary
 *   Tier 3: Flush edge-to-edge alignment against parallel neighbor or silhouette walls
 * Strictly rejects any snap candidate that causes noticeable overlap with other placed pieces.
 */
export function computeMagneticSnap(
  activePiece,
  otherPieces,
  silhouetteFeatures = null,
  threshold = 0.48,
  dynamicSlots = null,
  slotThreshold = 0.66,
  cachedNeighbors = null
) {
  const activeVerts = getWorldVertices(
    activePiece.id,
    activePiece.x,
    activePiece.y,
    activePiece.rot,
    activePiece.flip
  );

  // Support both legacy array and new { points, edges } shape
  const silPoints = Array.isArray(silhouetteFeatures)
    ? silhouetteFeatures
    : silhouetteFeatures?.points || [];

  const cache = cachedNeighbors || buildSnapNeighborsCache(otherPieces, silhouetteFeatures);
  const { otherPolys, otherBoxes, otherSnapPts, allTargetEdges } = cache;

  // Build active snap anchors (vertices + edge midpoints)
  const activeAnchors = [];
  for (let i = 0; i < activeVerts.length; i++) {
    const [x1, y1] = activeVerts[i];
    const [x2, y2] = activeVerts[(i + 1) % activeVerts.length];
    activeAnchors.push({ x: x1, y: y1, isVertex: true });
    activeAnchors.push({ x: (x1 + x2) * 0.5, y: (y1 + y2) * 0.5, isVertex: false });
  }

  const candidates = [];

  // ---- Tier 1: Dynamic solution slot magnetic lock ----
  if (dynamicSlots && dynamicSlots.length > 0) {
    const activeType = PIECE_MAP[activePiece.id].type;
    for (const slot of dynamicSlots) {
      if (PIECE_MAP[slot.id]?.type !== activeType) continue;
      if (!pieceMatchesSlotOrientation(activePiece.id, activePiece.rot, activePiece.flip, slot)) {
        continue;
      }
      const dx = slot.x - activePiece.x;
      const dy = slot.y - activePiece.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= slotThreshold) {
        candidates.push({
          dx,
          dy,
          dist,
          score: dist * 0.68 - 0.22,
          tier: 1,
          anchors: [[slot.x, slot.y]],
        });
      }
    }
  }

  // ---- Tier 2A: Vertex/midpoint snap to other placed pieces ----
  for (const a of activeAnchors) {
    for (const t of otherSnapPts) {
      if (!a.isVertex && t.weight < 1.0) continue;
      const dx = t.x - a.x;
      const dy = t.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= threshold) {
        const prio = a.isVertex && t.weight >= 1 ? 0 : 0.06;
        candidates.push({
          dx,
          dy,
          dist,
          score: dist + prio,
          tier: 2,
          anchors: [[t.x, t.y]],
        });
      }
    }
  }

  // ---- Tier 2B: Vertex snap to visible silhouette outer boundary ----
  for (const a of activeAnchors) {
    if (!a.isVertex) continue;
    for (const t of silPoints) {
      const dx = t.x - a.x;
      const dy = t.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= threshold) {
        candidates.push({
          dx,
          dy,
          dist,
          score: dist + (t.weight >= 1 ? 0.01 : 0.05),
          tier: 2,
          anchors: [[t.x, t.y]],
        });
      }
    }
  }

  // ---- Tier 3: Flush edge-to-edge magnetic slide against neighbor & silhouette edges ----
  const edgeThreshold = threshold * 0.72;

  for (let i = 0; i < activeVerts.length; i++) {
    const a1 = activeVerts[i];
    const a2 = activeVerts[(i + 1) % activeVerts.length];
    const ux = a2[0] - a1[0];
    const uy = a2[1] - a1[1];
    const uLen = Math.hypot(ux, uy);
    if (uLen < 1e-6) continue;
    const tx = ux / uLen;
    const ty = uy / uLen;
    const nx = -ty;
    const ny = tx;

    for (const [b1, b2] of allTargetEdges) {
      const vx = b2[0] - b1[0];
      const vy = b2[1] - b1[1];
      const vLen = Math.hypot(vx, vy);
      if (vLen < 1e-6) continue;
      // Parallel / anti-parallel test
      const cross = Math.abs((ux * vy - uy * vx) / (uLen * vLen));
      if (cross > 0.02) continue;

      // Signed perpendicular distance from a1 to line(b1, b2)
      const perp = (b1[0] - a1[0]) * nx + (b1[1] - a1[1]) * ny;
      const absPerp = Math.abs(perp);
      if (absPerp > edgeThreshold) continue;

      // Check tangential overlap of the two segments along (tx, ty)
      const aMin = 0;
      const aMax = uLen;
      const pB1 = (b1[0] - a1[0]) * tx + (b1[1] - a1[1]) * ty;
      const pB2 = (b2[0] - a1[0]) * tx + (b2[1] - a1[1]) * ty;
      const bMin = Math.min(pB1, pB2);
      const bMax = Math.max(pB1, pB2);
      const overlapLen = Math.min(aMax, bMax) - Math.max(aMin, bMin);
      if (overlapLen < 0.35) continue;

      const dx = nx * perp;
      const dy = ny * perp;
      const midT = (Math.max(aMin, bMin) + Math.min(aMax, bMax)) * 0.5;
      const anchor = [a1[0] + dx + tx * midT, a1[1] + dy + ty * midT];

      candidates.push({
        dx,
        dy,
        dist: absPerp,
        score: absPerp + 0.08,
        tier: 3,
        anchors: [anchor],
      });
    }
  }

  if (candidates.length === 0) {
    return { snapped: false, dx: 0, dy: 0, tier: 0, anchors: [] };
  }

  candidates.sort((a, b) => a.score - b.score);

  const activeBox = getBoundingBox([activeVerts]);
  const maxChecks = Math.min(candidates.length, 14);
  for (let ci = 0; ci < maxChecks; ci++) {
    const c = candidates[ci];
    const sMinX = activeBox.minX + c.dx;
    const sMaxX = activeBox.maxX + c.dx;
    const sMinY = activeBox.minY + c.dy;
    const sMaxY = activeBox.maxY + c.dy;
    let shifted = null;
    let overlaps = false;
    for (let oi = 0; oi < otherPolys.length; oi++) {
      const ob = otherBoxes[oi];
      if (sMaxX <= ob.minX || sMinX >= ob.maxX || sMaxY <= ob.minY || sMinY >= ob.maxY) {
        continue;
      }
      if (!shifted) shifted = activeVerts.map(([vx, vy]) => [vx + c.dx, vy + c.dy]);
      if (polygonIntersectionArea(shifted, otherPolys[oi]) > 0.055) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) {
      return {
        snapped: true,
        dx: c.dx,
        dy: c.dy,
        tier: c.tier,
        anchors: c.anchors || [],
      };
    }
  }

  return { snapped: false, dx: 0, dy: 0, tier: 0, anchors: [] };
}

/**
 * Exact Euclidean puzzle progress evaluator (zero canvas rasterization lag, zero false victories!).
 * Because the 7 solution pieces partition the target silhouette with zero overlap, the exact area
 * of any player piece inside the target silhouette is the exact sum of its convex intersections
 * with the 7 solution polygons. Works identically for ANY valid solution (rotated, mirrored,
 * swapped triangles, or alternative internal dissections!).
 */
export function evaluatePuzzleProgress(playerPieces, solutionPieces) {
  if (!solutionPieces || solutionPieces.length === 0) {
    return {
      iou: 0,
      coverage: 0,
      overlapArea: 0,
      maxPairOverlap: 0,
      minPieceInsideRatio: 0,
      pieceInsideRatios: {},
      solved: false,
      overlappingIds: new Set(),
    };
  }

  const playerPolys = playerPieces.map((p) => ({
    id: p.id,
    area: PIECE_MAP[p.id].area,
    verts: getWorldVertices(p.id, p.x, p.y, p.rot, p.flip),
  }));

  const solPolys = solutionPieces.map((s) =>
    getWorldVertices(s.id, s.x, s.y, s.rot, s.flip)
  );

  // 1. Exact pairwise overlap among player pieces
  let totalPairOverlap = 0;
  let maxPairOverlap = 0;
  const overlappingIds = new Set();
  for (let i = 0; i < playerPolys.length; i++) {
    for (let j = i + 1; j < playerPolys.length; j++) {
      const area = polygonIntersectionArea(playerPolys[i].verts, playerPolys[j].verts);
      if (area > 1e-4) {
        totalPairOverlap += area;
        if (area > maxPairOverlap) maxPairOverlap = area;
      }
      if (area > 0.05) {
        overlappingIds.add(playerPolys[i].id);
        overlappingIds.add(playerPolys[j].id);
      }
    }
  }

  // 2. Exact per-piece inside-silhouette coverage
  let sumInside = 0;
  let minPieceInsideRatio = 1;
  const pieceInsideRatios = {};

  for (const pp of playerPolys) {
    let inside = 0;
    for (const sp of solPolys) {
      inside += polygonIntersectionArea(pp.verts, sp);
    }
    inside = Math.min(pp.area, inside);
    const ratio = inside / pp.area;
    pieceInsideRatios[pp.id] = ratio;
    if (ratio < minPieceInsideRatio) minPieceInsideRatio = ratio;
    sumInside += inside;
  }

  // Effective non-overlapping covered area inside silhouette
  const effectiveCovered = Math.max(0, Math.min(TOTAL_AREA, sumInside - totalPairOverlap));
  const outsideArea = Math.max(0, TOTAL_AREA - sumInside);
  const unionArea = TOTAL_AREA + outsideArea;
  const iou = unionArea > 0 ? effectiveCovered / unionArea : 0;
  const coverage = effectiveCovered / TOTAL_AREA;

  // Strict win criteria: EVERY single piece (including area-1 small triangles!) must sit >= 94.5%
  // inside the silhouette, with near-zero overlap and >= 96.5% overall IoU.
  const solved =
    minPieceInsideRatio >= 0.945 &&
    maxPairOverlap <= 0.055 &&
    totalPairOverlap <= 0.14 &&
    iou >= 0.965 &&
    coverage >= 0.965;

  return {
    iou,
    coverage,
    overlapArea: totalPairOverlap,
    maxPairOverlap,
    minPieceInsideRatio,
    pieceInsideRatios,
    solved,
    overlappingIds,
  };
}

// ======================== Dynamic Symmetry & Exact-Cover Solver ========================

/**
 * Generate all distinct silhouette-preserving dihedral variants (rotations + horizontal reflection)
 * of a puzzle's canonical solution. E.g. a square yields all 8 symmetric tilings; a symmetric
 * house/heart/pine-tree/butterfly yields both original & left-right mirrored solutions!
 */
export function generateSymmetricSolutions(canonicalSolution) {
  const basePolys = canonicalSolution.map((s) =>
    getWorldVertices(s.id, s.x, s.y, s.rot, s.flip)
  );
  const bbox = getBoundingBox(basePolys);
  const cx = bbox.cx;
  const cy = bbox.cy;

  const variants = [canonicalSolution];
  const seenKeys = new Set();

  const solKey = (sol) =>
    sol
      .map((s) => `${PIECE_MAP[s.id].type}:${s.x.toFixed(2)},${s.y.toFixed(2)},${Math.round(normalizeAngle(s.rot))},${s.flip ? 1 : 0}`)
      .sort()
      .join('|');

  seenKeys.add(solKey(canonicalSolution));

  for (const mirror of [false, true]) {
    for (let deg = 0; deg < 360; deg += 45) {
      if (!mirror && deg === 0) continue;
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const transformed = [];
      let fitFailed = false;

      for (const s of canonicalSolution) {
        const verts = getWorldVertices(s.id, s.x, s.y, s.rot, s.flip);
        let mapped = verts.map(([vx, vy]) => {
          let lx = vx - cx;
          let ly = vy - cy;
          if (mirror) lx = -lx;
          return [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];
        });
        if (mirror) mapped = mapped.reverse();
        try {
          transformed.push(fitPieceToVertices(s.id, mapped, 0.03));
        } catch {
          fitFailed = true;
          break;
        }
      }
      if (fitFailed || transformed.length !== 7) continue;

      // Verify transformed solution covers >= 98.5% of the exact same silhouette
      let inter = 0;
      for (const tp of transformed) {
        const tv = getWorldVertices(tp.id, tp.x, tp.y, tp.rot, tp.flip);
        for (const bp of basePolys) {
          inter += polygonIntersectionArea(tv, bp);
        }
      }
      if (inter >= TOTAL_AREA * 0.985) {
        const k = solKey(transformed);
        if (!seenKeys.has(k)) {
          seenKeys.add(k);
          variants.push(transformed);
        }
      }
    }
  }

  return variants;
}

/**
 * Match player pieces against a candidate 7-piece solution, pairing identical piece types
 * (large1/large2, small1/small2) optimally so swaps are always recognized cleanly.
 */
export function matchPiecesToSolution(playerPieces, solution) {
  const typeOrder = ['large', 'medium', 'square', 'parallelogram', 'small'];
  const allPairs = [];
  let totalScore = 0;
  let matchedCount = 0;

  for (const type of typeOrder) {
    const pList = playerPieces.filter((p) => PIECE_MAP[p.id].type === type);
    const sList = solution.filter((s) => PIECE_MAP[s.id].type === type);
    if (pList.length === 0 || sList.length === 0) continue;
    const area = PIECE_MAP[pList[0].id].area;

    const overlapRatio = (p, s) => {
      const pv = getWorldVertices(p.id, p.x, p.y, p.rot, p.flip);
      const sv = getWorldVertices(s.id, s.x, s.y, s.rot, s.flip);
      return polygonIntersectionArea(pv, sv) / area;
    };

    let pairs;
    if (pList.length === 2 && sList.length === 2) {
      const r00 = overlapRatio(pList[0], sList[0]);
      const r11 = overlapRatio(pList[1], sList[1]);
      const r01 = overlapRatio(pList[0], sList[1]);
      const r10 = overlapRatio(pList[1], sList[0]);
      if (r01 + r10 > r00 + r11 + 1e-4) {
        pairs = [
          { pieceId: pList[0].id, targetSlot: sList[1], ratio: r01 },
          { pieceId: pList[1].id, targetSlot: sList[0], ratio: r10 },
        ];
      } else {
        pairs = [
          { pieceId: pList[0].id, targetSlot: sList[0], ratio: r00 },
          { pieceId: pList[1].id, targetSlot: sList[1], ratio: r11 },
        ];
      }
    } else {
      pairs = pList.map((p, i) => ({
        pieceId: p.id,
        targetSlot: sList[i],
        ratio: overlapRatio(p, sList[i]),
      }));
    }

    for (const pair of pairs) {
      allPairs.push(pair);
      totalScore += pair.ratio * area;
      if (pair.ratio >= 0.88) matchedCount++;
    }
  }

  return { pairs: allPairs, totalScore, matchedCount };
}

/**
 * Dynamic exact-cover completion solver:
 * When the player places valid non-overlapping pieces inside the silhouette in a creative
 * arrangement that differs from every canonical dihedral symmetry (e.g. swapping square &
 * parallelogram, or splitting medium into two small triangles), searches for a valid completion
 * of the remaining unplaced pieces around the player's already-placed pieces!
 */
export function solveDynamicCompletion(playerPieces, canonicalSolution, symmetricSolutions = null) {
  const variants = symmetricSolutions || generateSymmetricSolutions(canonicalSolution);
  const solPolys = canonicalSolution.map((s) =>
    getWorldVertices(s.id, s.x, s.y, s.rot, s.flip)
  );

  // 1. Evaluate all silhouette-preserving dihedral symmetries first (instant!)
  let bestVariant = variants[0];
  let bestMatch = matchPiecesToSolution(playerPieces, variants[0]);
  for (let i = 1; i < variants.length; i++) {
    const m = matchPiecesToSolution(playerPieces, variants[i]);
    if (m.matchedCount > bestMatch.matchedCount || (m.matchedCount === bestMatch.matchedCount && m.totalScore > bestMatch.totalScore + 1e-3)) {
      bestVariant = variants[i];
      bestMatch = m;
    }
  }

  // 2. Check which player pieces are validly seated inside the silhouette without overlapping each other
  const validInside = [];
  const insidePolys = [];
  for (const p of playerPieces) {
    const def = PIECE_MAP[p.id];
    const verts = getWorldVertices(p.id, p.x, p.y, p.rot, p.flip);
    let inside = 0;
    for (const sp of solPolys) inside += polygonIntersectionArea(verts, sp);
    if (inside / def.area < 0.92) continue;

    let ov = false;
    for (const existing of insidePolys) {
      if (polygonIntersectionArea(verts, existing) > 0.06) {
        ov = true;
        break;
      }
    }
    if (!ov) {
      validInside.push(p);
      insidePolys.push(verts);
    }
  }

  // If the best dihedral symmetry already accounts for all validly seated player pieces, we're done!
  if (validInside.length === 0 || bestMatch.matchedCount >= validInside.length) {
    return {
      solution: bestVariant,
      pairs: bestMatch.pairs,
      unplaced: bestMatch.pairs.filter((p) => p.ratio < 0.88),
      validInsideIds: new Set(validInside.map((p) => p.id)),
      isAlternate: false,
      deadEnd: false,
    };
  }

  // 3. Player built a valid partial placement outside canonical symmetries -> run fast exact-cover search!
  const fixedIds = new Set(validInside.map((p) => p.id));
  const remaining = playerPieces
    .filter((p) => !fixedIds.has(p.id))
    .sort((a, b) => PIECE_MAP[b.id].area - PIECE_MAP[a.id].area);

  // Collect candidate anchor points from all solution vertices & midpoints + valid placed vertices
  const anchorPts = extractSnapPoints([...solPolys, ...insidePolys], true);

  const generatePlacements = (pieceId, occupiedPolys) => {
    const def = PIECE_MAP[pieceId];
    const flips = def.chiral ? [false, true] : [false];
    const seen = new Set();
    const out = [];

    for (const flip of flips) {
      for (let rot = 0; rot < 360; rot += 45) {
        const localAtRot = getWorldVertices(pieceId, 0, 0, rot, flip);
        for (const [lvx, lvy] of localAtRot) {
          for (const ap of anchorPts) {
            const cx = ap.x - lvx;
            const cy = ap.y - lvy;
            const key = `${Math.round(cx * 25)},${Math.round(cy * 25)},${rot},${flip ? 1 : 0}`;
            if (seen.has(key)) continue;
            seen.add(key);

            const verts = getWorldVertices(pieceId, cx, cy, rot, flip);
            let inside = 0;
            for (const sp of solPolys) inside += polygonIntersectionArea(verts, sp);
            if (inside < def.area * 0.955) continue;

            let ov = false;
            for (const occ of occupiedPolys) {
              if (polygonIntersectionArea(verts, occ) > 0.05) {
                ov = true;
                break;
              }
            }
            if (!ov) {
              out.push({ id: pieceId, x: cx, y: cy, rot, flip, verts });
            }
          }
        }
      }
    }
    return out;
  };

  let nodesVisited = 0;
  const MAX_NODES = 320;
  let solvedPlacements = null;

  const backtrack = (idx, chosen, occupiedPolys) => {
    if (solvedPlacements || nodesVisited >= MAX_NODES) return;
    if (idx === remaining.length) {
      solvedPlacements = chosen;
      return;
    }
    nodesVisited++;
    const piece = remaining[idx];
    const cands = generatePlacements(piece.id, occupiedPolys);
    // Prefer candidates already close to the player's current piece
    cands.sort((a, b) => Math.hypot(a.x - piece.x, a.y - piece.y) - Math.hypot(b.x - piece.x, b.y - piece.y));
    const limit = Math.min(cands.length, 16);
    for (let i = 0; i < limit; i++) {
      const c = cands[i];
      backtrack(
        idx + 1,
        [...chosen, { id: c.id, x: c.x, y: c.y, rot: c.rot, flip: c.flip }],
        [...occupiedPolys, c.verts]
      );
      if (solvedPlacements) return;
    }
  };

  backtrack(0, [], insidePolys);

  if (solvedPlacements) {
    const dynamicSol = [
      ...validInside.map((p) => ({ id: p.id, x: p.x, y: p.y, rot: p.rot, flip: p.flip })),
      ...solvedPlacements,
    ];
    const m = matchPiecesToSolution(playerPieces, dynamicSol);
    return {
      solution: dynamicSol,
      pairs: m.pairs,
      unplaced: m.pairs.filter((p) => p.ratio < 0.88),
      validInsideIds: fixedIds,
      isAlternate: true,
      deadEnd: false,
    };
  }

  // No completion exists with all currently placed inside pieces -> gently fall back to closest symmetry
  return {
    solution: bestVariant,
    pairs: bestMatch.pairs,
    unplaced: bestMatch.pairs.filter((p) => p.ratio < 0.88),
    validInsideIds: fixedIds,
    isAlternate: false,
    deadEnd: validInside.length >= 2,
  };
}

// ======================== 3D Extruded Block Geometry ========================

const LIGHT_LEN = Math.hypot(-0.62, -0.78);
const LIGHT_X = -0.62 / LIGHT_LEN;
const LIGHT_Y = -0.78 / LIGHT_LEN;

/**
 * Shift a hex color's brightness by delta (-1..+1).
 */
export function shadeHexColor(hex, delta) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;
  if (delta < 0) {
    const f = 1 + delta;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  } else {
    r = Math.round(r + (255 - r) * delta);
    g = Math.round(g + (255 - g) * delta);
    b = Math.round(b + (255 - b) * delta);
  }
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Get visual world vertices supporting smooth 3D flip scaleX (flipScale in [-1, 1]) and elevation lift.
 */
export function getVisualVertices(pieceId, x, y, rotDeg, flipped = false, scaleX = 1, scale = 1, liftY = 0) {
  const def = PIECE_MAP[pieceId];
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const effScaleX = (flipped ? -1 : 1) * scaleX;
  const raw = def.localVerts.map(([vx, vy]) => {
    const sx = vx * effScaleX * scale;
    const sy = vy * scale;
    return [
      x + sx * cos - sy * sin,
      y - liftY + sx * sin + sy * cos,
    ];
  });
  return ensureCW(raw);
}

/**
 * Compute 3D extruded block faces (bottom shadow footprint, visible lit side walls,
 * top beveled face, and sunlit/shadowed rim edges) for an oblique tabletop 3D view.
 */
export function compute3DBlockFaces(topVerts, extrudeX = 0.06, extrudeY = 0.30) {
  const cw = ensureCW(topVerts);
  const bottomVerts = cw.map(([x, y]) => [x + extrudeX, y + extrudeY]);

  const sideWalls = [];
  const rimHighlights = [];
  const rimShadows = [];

  for (let i = 0; i < cw.length; i++) {
    const a = cw[i];
    const b = cw[(i + 1) % cw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;

    // Outward normal for CW polygon in y-down screen coordinates
    const nx = dy / len;
    const ny = -dx / len;

    const lightDot = nx * LIGHT_X + ny * LIGHT_Y; // +1 = facing sun, -1 = opposite sun
    const visDot = nx * extrudeX + ny * extrudeY;

    if (visDot > 1e-4) {
      // Side wall visible to camera; shade smoothly based on angle to sunlight
      const shadeDelta = -0.28 + lightDot * 0.14; // range ~ [-0.42, -0.14]
      sideWalls.push({
        quad: [a, b, bottomVerts[(i + 1) % cw.length], bottomVerts[i]],
        shadeDelta,
        sortY: (a[1] + b[1]) * 0.5,
      });
    }

    if (lightDot > 0.12) {
      rimHighlights.push({ a, b, intensity: 0.32 + lightDot * 0.38 });
    } else if (lightDot < -0.15) {
      rimShadows.push({ a, b, intensity: 0.18 + Math.abs(lightDot) * 0.24 });
    }
  }

  return {
    topVerts: cw,
    bottomVerts,
    sideWalls,
    rimHighlights,
    rimShadows,
  };
}

/**
 * Uniformly inset a CW convex polygon by `amount` (physical puzzle tolerance seam).
 */
export function insetConvexPolygon(verts, amount = 0.026) {
  if (!amount || amount <= 0) return ensureCW(verts);
  const cw = ensureCW(verts);
  const n = cw.length;

  // Build inward-shifted infinite lines for each edge
  const lines = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = cw[i];
    const [bx, by] = cw[(i + 1) % n];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1e-8) continue;
    // Inward normal for CW in y-down: (-dy/len, dx/len)
    const inx = -dy / len;
    const iny = dx / len;
    lines.push({
      px: ax + inx * amount,
      py: ay + iny * amount,
      dx,
      dy,
    });
  }

  const out = [];
  const m = lines.length;
  for (let i = 0; i < m; i++) {
    const l1 = lines[(i - 1 + m) % m];
    const l2 = lines[i];
    const denom = l1.dx * l2.dy - l1.dy * l2.dx;
    if (Math.abs(denom) < 1e-9) {
      out.push([l2.px, l2.py]);
    } else {
      const t = ((l2.px - l1.px) * l2.dy - (l2.py - l1.py) * l2.dx) / denom;
      out.push([l1.px + t * l1.dx, l1.py + t * l1.dy]);
    }
  }
  return out;
}

/**
 * Compute continuous-curvature (Apple-style squircle-filleted) corner control segments
 * for a convex polygon so edges feel hand-sanded, smooth, and soft to the touch.
 */
function computeRoundedCorners(verts, radius = 0.115) {
  const cw = ensureCW(verts);
  const n = cw.length;
  const corners = [];

  for (let i = 0; i < n; i++) {
    const prev = cw[(i - 1 + n) % n];
    const curr = cw[i];
    const next = cw[(i + 1) % n];

    const udx = prev[0] - curr[0];
    const udy = prev[1] - curr[1];
    const uLen = Math.hypot(udx, udy);

    const vdx = next[0] - curr[0];
    const vdy = next[1] - curr[1];
    const vLen = Math.hypot(vdx, vdy);

    if (uLen < 1e-6 || vLen < 1e-6) continue;

    const ux = udx / uLen;
    const uy = udy / uLen;
    const vx = vdx / vLen;
    const vy = vdy / vLen;

    const dot = Math.max(-0.999, Math.min(0.999, ux * vx + uy * vy));
    const halfAngle = Math.acos(dot) * 0.5;
    const tanHalf = Math.tan(halfAngle);
    // Tangent distance needed for desired fillet radius, clamped gently on acute tips
    let d = tanHalf > 1e-4 ? radius / tanHalf : radius;
    const maxD = Math.min(uLen * 0.30, vLen * 0.30, 0.25);
    d = Math.min(d, maxD);

    const p1 = [curr[0] + ux * d, curr[1] + uy * d];
    const p2 = [curr[0] + vx * d, curr[1] + vy * d];
    // Continuous-curvature cubic Bezier handles (soft Apple squircle transition)
    const k = 0.34;
    const c1 = [curr[0] + ux * (d * k), curr[1] + uy * (d * k)];
    const c2 = [curr[0] + vx * (d * k), curr[1] + vy * (d * k)];

    corners.push({ p1, c1, c2, p2 });
  }
  return corners;
}

/**
 * Generate an SVG path `d` string with smooth hand-sanded continuous rounded corners.
 */
export function buildRoundedPolygonPath(verts, radius = 0.115, inset = 0.024) {
  const poly = inset > 0 ? insetConvexPolygon(verts, inset) : ensureCW(verts);
  const corners = computeRoundedCorners(poly, radius);
  if (corners.length === 0) return '';

  const parts = [`M ${corners[0].p1[0].toFixed(4)} ${corners[0].p1[1].toFixed(4)}`];
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i];
    if (i > 0) {
      parts.push(`L ${c.p1[0].toFixed(4)} ${c.p1[1].toFixed(4)}`);
    }
    parts.push(
      `C ${c.c1[0].toFixed(4)} ${c.c1[1].toFixed(4)} ${c.c2[0].toFixed(4)} ${c.c2[1].toFixed(4)} ${c.p2[0].toFixed(4)} ${c.p2[1].toFixed(4)}`
    );
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Trace the same smooth rounded polygon onto a 2D Canvas context (for PNG export).
 */
export function traceRoundedPolygon(ctx, verts, radius = 0.115, inset = 0.024, mapPt = (p) => p) {
  const poly = inset > 0 ? insetConvexPolygon(verts, inset) : ensureCW(verts);
  const corners = computeRoundedCorners(poly, radius);
  if (corners.length === 0) return;

  ctx.beginPath();
  corners.forEach((c, i) => {
    const p1 = mapPt(c.p1);
    const c1 = mapPt(c.c1);
    const c2 = mapPt(c.c2);
    const p2 = mapPt(c.p2);
    if (i === 0) ctx.moveTo(p1[0], p1[1]);
    else ctx.lineTo(p1[0], p1[1]);
    ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]);
  });
  ctx.closePath();
}


