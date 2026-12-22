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
 * Extract outer boundary vertices of a puzzle silhouette (points on edges that are NOT
 * completely covered by an opposite shared edge of another solution piece).
 * Also returns outer edges so magnetic snapping only uses visibly exposed silhouette geometry.
 */
export function extractSilhouetteSnapFeatures(solutionPolys) {
  // Collect all unique vertices and sample boundary segments.
  // For magnetic feel without giving away hidden interior seams, prioritize vertices that sit on the outer hull/boundary.
  const boundaryPoints = [];
  const addUnique = (x, y) => {
    for (const p of boundaryPoints) {
      if (Math.hypot(p.x - x, p.y - y) < 1e-3) return;
    }
    boundaryPoints.push({ x, y, weight: 1.0 });
  };

  // A point is on the outer boundary if a small circle around it isn't 100% covered by the 7 polygons.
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
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      if (isBoundaryPoint(x1, y1)) addUnique(x1, y1);
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      if (isBoundaryPoint(mx, my)) addUnique(mx, my);
    }
  }

  return boundaryPoints;
}

/**
 * Compute magnetic snap offset (dx, dy) for an active piece against neighbor pieces and silhouette boundary.
 * Rejects snaps that would cause deep overlap with another placed piece.
 */
export function computeMagneticSnap(
  activePiece,
  otherPieces,
  silhouetteSnapPts = [],
  threshold = 0.28
) {
  const activeVerts = getWorldVertices(
    activePiece.id,
    activePiece.x,
    activePiece.y,
    activePiece.rot,
    activePiece.flip
  );

  // Build active snap anchors (vertices + edge midpoints)
  const activeAnchors = [];
  for (let i = 0; i < activeVerts.length; i++) {
    const [x1, y1] = activeVerts[i];
    const [x2, y2] = activeVerts[(i + 1) % activeVerts.length];
    activeAnchors.push({ x: x1, y: y1, isVertex: true });
    activeAnchors.push({ x: (x1 + x2) * 0.5, y: (y1 + y2) * 0.5, isVertex: false });
  }

  const otherPolys = otherPieces.map((p) =>
    getWorldVertices(p.id, p.x, p.y, p.rot, p.flip)
  );
  const otherSnapPts = extractSnapPoints(otherPolys, true);

  const candidates = [];

  // 1. Snap to other pieces' vertices/midpoints
  for (const a of activeAnchors) {
    for (const t of otherSnapPts) {
      if (!a.isVertex && t.weight < 1.0) continue; // avoid midpoint-to-midpoint jitter
      const dx = t.x - a.x;
      const dy = t.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= threshold) {
        candidates.push({ dx, dy, dist, priority: a.isVertex && t.weight >= 1 ? 0 : 0.05 });
      }
    }
  }

  // 2. Snap to visible silhouette outer boundary vertices/midpoints
  for (const a of activeAnchors) {
    if (!a.isVertex) continue;
    for (const t of silhouetteSnapPts) {
      const dx = t.x - a.x;
      const dy = t.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= threshold) {
        candidates.push({ dx, dy, dist, priority: 0.02 });
      }
    }
  }

  if (candidates.length === 0) {
    return { snapped: false, dx: 0, dy: 0 };
  }

  // Sort by combined score (prefer closest and vertex-to-vertex)
  candidates.sort((a, b) => a.dist + a.priority - (b.dist + b.priority));

  // Pick the first candidate that doesn't create significant overlap with other pieces
  for (const c of candidates) {
    const shifted = activeVerts.map(([vx, vy]) => [vx + c.dx, vy + c.dy]);
    let overlaps = false;
    for (const other of otherPolys) {
      if (polygonIntersectionArea(shifted, other) > 0.12) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) {
      return { snapped: true, dx: c.dx, dy: c.dy };
    }
  }

  return { snapped: false, dx: 0, dy: 0 };
}

/**
 * Evaluate how closely the player's 7 pieces match the target silhouette.
 * Works for ANY valid arrangement (swapped triangles, alternative dissections, etc.).
 * Uses an offscreen 256x256 canvas for exact pixel IoU + exact polygon pairwise overlap check.
 */
let evalTargetCanvas = null;
let evalPlayerCanvas = null;

export function evaluatePuzzleProgress(playerPieces, solutionPieces) {
  if (!solutionPieces || solutionPieces.length === 0) {
    return { iou: 0, coverage: 0, overlapArea: 0, solved: false, overlappingIds: new Set() };
  }

  const playerPolys = playerPieces.map((p) => ({
    id: p.id,
    verts: getWorldVertices(p.id, p.x, p.y, p.rot, p.flip),
  }));

  // 1. Check exact pairwise overlaps among player pieces
  let totalPairOverlap = 0;
  const overlappingIds = new Set();
  for (let i = 0; i < playerPolys.length; i++) {
    for (let j = i + 1; j < playerPolys.length; j++) {
      const area = polygonIntersectionArea(playerPolys[i].verts, playerPolys[j].verts);
      if (area > 0.08) {
        totalPairOverlap += area;
        overlappingIds.add(playerPolys[i].id);
        overlappingIds.add(playerPolys[j].id);
      }
    }
  }

  // 2. Rasterize silhouette & player union onto 256x256 offscreen canvases
  const size = 256;
  if (typeof document === 'undefined') {
    return { iou: 0, coverage: 0, overlapArea: totalPairOverlap, solved: false, overlappingIds };
  }

  if (!evalTargetCanvas) {
    evalTargetCanvas = document.createElement('canvas');
    evalTargetCanvas.width = size;
    evalTargetCanvas.height = size;
    evalPlayerCanvas = document.createElement('canvas');
    evalPlayerCanvas.width = size;
    evalPlayerCanvas.height = size;
  }

  const solPolys = solutionPieces.map((p) =>
    getWorldVertices(p.id, p.x, p.y, p.rot, p.flip)
  );
  const bbox = getBoundingBox(solPolys);
  const pad = 1.5; // Extra margin around silhouette so protruding pieces are counted!
  const span = Math.max(bbox.width, bbox.height) + pad * 2;
  const scale = size / span;
  const ox = size * 0.5 - bbox.cx * scale;
  const oy = size * 0.5 - bbox.cy * scale;

  const drawPolys = (ctx, polys) => {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.8;
    for (const poly of polys) {
      ctx.beginPath();
      poly.forEach(([x, y], idx) => {
        const sx = x * scale + ox;
        const sy = y * scale + oy;
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  };

  const tCtx = evalTargetCanvas.getContext('2d', { willReadFrequently: true });
  const pCtx = evalPlayerCanvas.getContext('2d', { willReadFrequently: true });

  drawPolys(tCtx, solPolys);
  drawPolys(
    pCtx,
    playerPolys.map((p) => p.verts)
  );

  const tData = tCtx.getImageData(0, 0, size, size).data;
  const pData = pCtx.getImageData(0, 0, size, size).data;

  let targetPx = 0;
  let playerPx = 0;
  let interPx = 0;

  for (let i = 3; i < tData.length; i += 4) {
    const tOn = tData[i] > 127;
    const pOn = pData[i] > 127;
    if (tOn) targetPx++;
    if (pOn) playerPx++;
    if (tOn && pOn) interPx++;
  }

  const unionPx = targetPx + playerPx - interPx;
  const iou = unionPx > 0 ? interPx / unionPx : 0;
  const coverage = targetPx > 0 ? interPx / targetPx : 0;
  // Also account for any pieces dragged completely outside the evaluation canvas
  // by checking union area ratio: if all 7 pieces are inside the canvas without overlap,
  // playerPx should be close to targetPx.
  const areaRatio = targetPx > 0 ? playerPx / targetPx : 0;

  const solved =
    iou >= 0.945 &&
    coverage >= 0.955 &&
    areaRatio >= 0.94 &&
    totalPairOverlap < 0.35;

  return {
    iou,
    coverage,
    overlapArea: totalPairOverlap,
    solved,
    overlappingIds,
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


