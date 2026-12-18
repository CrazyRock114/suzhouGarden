import type {
  ElementKind,
  GardenBlueprint,
  GardenElement,
  LatticePattern,
  RoofStyle,
  SightlineVector,
  TerrainCellType,
  TimberFinish,
} from '../types/blueprint';
import type { GardenCouplet, GardenRecord, RockeryType, ScenicViewpoint } from '../types/garden';
import {
  BlueprintBuilder,
  getElementCollisionBox,
  gridToWorld,
  hashString,
  mulberry32,
  worldToGrid,
} from './blueprintBuilder';

type GardenBlueprintFactory = (garden: GardenRecord) => GardenBlueprint;

type WaterShape =
  | ['e', number, number, number, number, number?]
  | ['r', number, number, number, number]
  | ['c', Array<[number, number]>, number?];

type DryPatch = ['paving' | 'moss' | 'ground', number, number, number, number];
type DryRect = ['paving' | 'moss' | 'ground', number, number, number, number];
type MoundSpec = [number, number, number, number, number?];

interface StructOpts {
  scale?: number;
  variant?: GardenElement['visualVariant'];
  timber?: TimberFinish;
  roof?: RoofStyle;
  yOff?: number;
  lattice?: LatticePattern;
  coupletUpper?: string;
  coupletLower?: string;
  hasDougong?: boolean;
  note?: string;
}

type StructSpec = [
  kind: ElementKind,
  nx: number,
  nz: number,
  rot: number,
  name: string,
  plaque?: string,
  opts?: StructOpts,
];

type PassageSpec = [
  kind: ElementKind,
  nx: number,
  nz: number,
  rot: number,
  name?: string,
  plaque?: string,
  scale?: number,
  timber?: TimberFinish,
  variant?: GardenElement['visualVariant'],
  lattice?: LatticePattern,
];

interface CorridorChainSpec {
  /** Corner anchor ('nw'|'ne'|'sw'|'se') or straight edge gallery ('edge_n'|'edge_s'|'edge_w'|'edge_e') */
  anchor: 'nw' | 'ne' | 'sw' | 'se' | 'edge_n' | 'edge_s' | 'edge_w' | 'edge_e';
  /** Optional normalized center/anchor coordinate override in [-1, 1] */
  nx?: number;
  nz?: number;
  /** Number of straight segments extending along X arm (or total segments for edge_n/edge_s) */
  runX?: number;
  /** Number of straight segments extending along Z arm (or total segments for edge_w/edge_e) */
  runZ?: number;
  name: string;
  scale?: number;
  timber?: TimberFinish;
  variant?: GardenElement['visualVariant'];
  lattice?: LatticePattern;
}

type RockSpec = [
  kind: ElementKind,
  nx: number,
  nz: number,
  scale?: number,
  rot?: number,
  name?: string,
  variant?: GardenElement['visualVariant'],
];

type FloraSpec = [
  kind: ElementKind,
  nx: number,
  nz: number,
  scale?: number,
  name?: string,
];

type SightSpec = [
  label: string,
  tech: SightlineVector['technique'],
  from: [number, number, number],
  to: [number, number, number],
  desc: string,
];

interface VpSpec {
  name: string;
  subtitle: string;
  description: string;
  poeticQuote?: string;
  cam: [number, number, number];
  look: [number, number, number];
  mode: 'viewpoint' | 'framing';
}

interface Batch34Spec {
  gridSize: number;
  baseCell: 'paving' | 'moss' | 'ground';
  timber: TimberFinish;
  lattice: LatticePattern;
  rockery: RockeryType;
  cloudWalls?: boolean;
  openSide?: 'north' | 'south' | 'west' | 'east';
  skipWaterWalls?: boolean;
  gateSide?: 'south' | 'east' | 'west' | 'north' | 'none';
  gatePlaque: string;
  wallVariant?: GardenElement['visualVariant'];
  waters: WaterShape[];
  mounds?: MoundSpec[];
  dryPatches?: DryPatch[];
  dryRects?: DryRect[];
  structs: StructSpec[];
  passages: PassageSpec[];
  corridorChains?: CorridorChainSpec[];
  rocks: RockSpec[];
  flora: FloraSpec[];
  lotus: Array<[number, number, number?]>;
  ornaments?: Array<['lantern_stone' | 'stone_table', number, number, string?]>;
  tour: Array<[number, number]>;
  pathLine?: Array<[number, number]>;
  sightlines: SightSpec[];
  viewpoints: VpSpec[];
}

// ============================================================================
// Gold-Standard Spatial, Hydro-Embankment, Corridor & Literature Helpers
// ============================================================================

function toWorldLocal(
  cx: number,
  cz: number,
  rotDeg: number,
  lx: number,
  lz: number,
): { x: number; z: number } {
  const rad = (rotDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: cx + lx * c + lz * s,
    z: cz - lx * s + lz * c,
  };
}

function paintWaterCreek(
  b: BlueprintBuilder,
  pts: Array<[number, number]>,
  halfWidth: number,
) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const steps = Math.max(5, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (b.cellSize * 0.45)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x1 + (x2 - x1) * t;
      const pz = z1 + (z2 - z1) * t;
      for (let r = 0; r < b.gridSize; r++) {
        for (let c = 0; c < b.gridSize; c++) {
          const w = gridToWorld(r, c, b.gridSize, b.cellSize);
          if (Math.hypot(w.x - px, w.z - pz) <= halfWidth) {
            b.setCell(r, c, 'water');
          }
        }
      }
    }
  }
}

function paintOrientedBox(
  b: BlueprintBuilder,
  cx: number,
  cz: number,
  rotDeg: number,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  type: TerrainCellType,
  predicate?: (current: TerrainCellType) => boolean,
) {
  const rad = -(rotDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  for (let r = 0; r < b.gridSize; r++) {
    for (let c = 0; c < b.gridSize; c++) {
      const { x, z } = gridToWorld(r, c, b.gridSize, b.cellSize);
      const dx = x - cx;
      const dz = z - cz;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1) {
        const cur = b.terrain[r][c];
        if (!predicate || predicate(cur)) {
          b.setCell(r, c, type);
        }
      }
    }
  }
}

function setCellAtWorld(
  b: BlueprintBuilder,
  x: number,
  z: number,
  type: TerrainCellType,
  radius = 0,
) {
  const { row, col } = worldToGrid(x, z, b.gridSize, b.cellSize);
  b.setCell(row, col, type);
  if (radius > 0) {
    for (let r = Math.max(0, row - 2); r <= Math.min(b.gridSize - 1, row + 2); r++) {
      for (let c = Math.max(0, col - 2); c <= Math.min(b.gridSize - 1, col + 2); c++) {
        const w = gridToWorld(r, c, b.gridSize, b.cellSize);
        if (Math.hypot(w.x - x, w.z - z) <= radius) {
          b.setCell(r, c, type);
        }
      }
    }
  }
}

function paintDryPathPreserveMounds(
  b: BlueprintBuilder,
  points: Array<[number, number]>,
  halfWidth = 0.95,
) {
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[i + 1];
    const steps = Math.max(4, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (b.cellSize * 0.42)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x1 + (x2 - x1) * t;
      const pz = z1 + (z2 - z1) * t;
      for (let r = 0; r < b.gridSize; r++) {
        for (let c = 0; c < b.gridSize; c++) {
          const cur = b.terrain[r][c];
          if (cur === 'water' || cur === 'mound' || cur === 'paving') continue;
          const w = gridToWorld(r, c, b.gridSize, b.cellSize);
          if (Math.hypot(w.x - px, w.z - pz) <= halfWidth) {
            b.setCell(r, c, 'path');
          }
        }
      }
    }
  }
}

function getBridgeEndpoints(
  kind: ElementKind,
  bx: number,
  bz: number,
  rot: number,
  s: number,
  name?: string,
  plaque?: string,
): {
  w1: { x: number; z: number };
  w2: { x: number; z: number };
  halfSpan: number;
  clearWaterHalfX: number;
  mirrorHalfZ: number;
} {
  let end1: [number, number] = [-2.9 * s, 0];
  let end2: [number, number] = [2.9 * s, 0];
  let halfSpan = 2.9 * s;
  let clearWaterHalfX = 1.85 * s;
  let mirrorHalfZ = 1.85 * s;

  if (kind === 'bridge_zigzag') {
    end1 = [-3.1 * s, -0.5 * s];
    end2 = [3.1 * s, 0.5 * s];
    halfSpan = 3.1 * s;
    clearWaterHalfX = 1.95 * s;
    mirrorHalfZ = 1.35 * s;
  } else if (kind === 'corridor_water') {
    const isFeihong = /飞虹|廊桥|桥/.test(`${name ?? ''} ${plaque ?? ''}`);
    halfSpan = (isFeihong ? 3.8 : 3.2) * s;
    end1 = [-halfSpan, 0];
    end2 = [halfSpan, 0];
    clearWaterHalfX = halfSpan * 0.62;
    mirrorHalfZ = 1.45 * s;
  }

  return {
    w1: toWorldLocal(bx, bz, rot, end1[0], end1[1]),
    w2: toWorldLocal(bx, bz, rot, end2[0], end2[1]),
    halfSpan,
    clearWaterHalfX,
    mirrorHalfZ,
  };
}

/**
 * Precision hydro-embankment sculptor modeled on buildZhuozhengyuan:
 * - Every bridge_arch, bridge_zigzag, corridor_water spans clean open water at center
 *   (plus a clean reflection mirror lane for arch bridges) with BOTH ends anchored on dry paving
 * - Every stone_boat & waterside_lounge anchors its rear/stern on dry paving with front piers/prow over water
 * - Every non-waterside building sits cleanly on dry ground/paving (preserving mounds)
 */
function sculptBridgeAndWatersideTerrain(
  b: BlueprintBuilder,
  spec: Batch34Spec,
  wx: (n: number) => number,
) {
  const defaultStructScale = spec.gridSize >= 28 ? 1.08 : spec.gridSize <= 20 ? 0.9 : 0.98;
  const defaultPassScale = spec.gridSize <= 20 ? 0.88 : 0.98;

  const protectedWaterPoints: Array<{ x: number; z: number }> = [];
  const protectedDryPoints: Array<{ x: number; z: number; kind: TerrainCellType }> = [];

  // 1. Sculpt bridges & water corridors: open water channel under center, dressed Qing-stone paving abutments at BOTH ends
  for (const [kind, nx, nz, rot, name, plaque, scale] of spec.passages) {
    if (kind !== 'bridge_arch' && kind !== 'bridge_zigzag' && kind !== 'corridor_water') continue;
    const bx = wx(nx);
    const bz = wx(nz);
    const s = scale ?? defaultPassScale;
    const info = getBridgeEndpoints(kind, bx, bz, rot, s, name, plaque);

    // Carve clean open water channel beneath central span (and full mirror lane for arch bridges)
    paintOrientedBox(
      b,
      bx,
      bz,
      rot,
      -info.clearWaterHalfX,
      info.clearWaterHalfX,
      -info.mirrorHalfZ,
      info.mirrorHalfZ,
      'water',
    );
    protectedWaterPoints.push({ x: bx, z: bz });

    // Anchor BOTH ends onto level dressed-stone 'paving' landings extending outward from bridge abutments
    const abutInner = info.halfSpan - 0.35 * s;
    const abutOuter = info.halfSpan + 1.45 * s;
    const abutHalfZ = kind === 'bridge_zigzag' ? 1.25 * s : 1.15 * s;
    paintOrientedBox(b, bx, bz, rot, -abutOuter, -abutInner, -abutHalfZ, abutHalfZ, 'paving');
    paintOrientedBox(b, bx, bz, rot, abutInner, abutOuter, -abutHalfZ, abutHalfZ, 'paving');

    // Ensure exact endpoint grid cells are strictly paved (immune to 1.5m grid quantization!)
    setCellAtWorld(b, info.w1.x, info.w1.z, 'paving', 0.85);
    setCellAtWorld(b, info.w2.x, info.w2.z, 'paving', 0.85);
    protectedDryPoints.push(
      { x: info.w1.x, z: info.w1.z, kind: 'paving' },
      { x: info.w2.x, z: info.w2.z, kind: 'paving' },
    );

    // Connect abutment jetty smoothly toward nearest dry bank if separated by a narrow strip of water
    for (const endPt of [info.w1, info.w2]) {
      const dirX = endPt.x - bx;
      const dirZ = endPt.z - bz;
      const len = Math.max(0.01, Math.hypot(dirX, dirZ));
      const ux = dirX / len;
      const uz = dirZ / len;
      let hitDry: [number, number] | null = null;
      for (let dist = 1.2; dist <= 5.5; dist += 0.9) {
        const tx = endPt.x + ux * dist;
        const tz = endPt.z + uz * dist;
        if (Math.abs(tx) > b.halfSpan - 1.5 || Math.abs(tz) > b.halfSpan - 1.5) break;
        if (!b.isWaterAt(tx, tz)) {
          hitDry = [tx, tz];
          break;
        }
      }
      if (hitDry) {
        const steps = Math.max(2, Math.ceil(Math.hypot(hitDry[0] - endPt.x, hitDry[1] - endPt.z) / 0.8));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const jx = endPt.x + (hitDry[0] - endPt.x) * t;
          const jz = endPt.z + (hitDry[1] - endPt.z) * t;
          if (Math.hypot(jx - bx, jz - bz) > info.clearWaterHalfX + 0.55) {
            setCellAtWorld(b, jx, jz, 'paving', 0.72);
          }
        }
      }
    }
  }

  // 2. Sculpt waterside_lounge & stone_boat (rear/stern solidly on dry paving, front/prow over open water!)
  for (const [kind, nx, nz, rot, , , opts] of spec.structs) {
    const sx = wx(nx);
    const sz = wx(nz);
    const s = opts?.scale ?? defaultStructScale;
    if (kind === 'waterside_lounge') {
      // Local rear z < 0 on solid paved bank; front piers z > 0 over open water
      paintOrientedBox(b, sx, sz, rot, -2.5 * s, 2.5 * s, -2.35 * s, -0.65 * s, 'paving');
      paintOrientedBox(b, sx, sz, rot, -2.3 * s, 2.3 * s, 0.72 * s, 2.55 * s, 'water');
      const rearPt = toWorldLocal(sx, sz, rot, 0, -1.55 * s);
      const frontPt = toWorldLocal(sx, sz, rot, 0, 1.55 * s);
      setCellAtWorld(b, rearPt.x, rearPt.z, 'paving', 0.85);
      setCellAtWorld(b, frontPt.x, frontPt.z, 'water', 0.85);
      protectedDryPoints.push({ x: rearPt.x, z: rearPt.z, kind: 'paving' });
      protectedWaterPoints.push(frontPt);
    } else if (kind === 'stone_boat') {
      // Local stern x < 0 on paved wharf; mid-hull & prow x > 0 over open emerald water
      paintOrientedBox(b, sx, sz, rot, -4.35 * s, -2.05 * s, -1.45 * s, 1.45 * s, 'paving');
      paintOrientedBox(b, sx, sz, rot, 0.35 * s, 4.45 * s, -1.65 * s, 1.65 * s, 'water');
      const sternPt = toWorldLocal(sx, sz, rot, -3.3 * s, 0);
      const prowPt = toWorldLocal(sx, sz, rot, 3.0 * s, 0);
      setCellAtWorld(b, sternPt.x, sternPt.z, 'paving', 0.85);
      setCellAtWorld(b, prowPt.x, prowPt.z, 'water', 0.95);
      protectedDryPoints.push({ x: sternPt.x, z: sternPt.z, kind: 'paving' });
      protectedWaterPoints.push(prowPt);
    } else {
      // Non-waterside building: ensure dry terrace beneath center (never overwriting mound or protected water)
      if (b.isWaterAt(sx, sz)) {
        const rFoot = kind === 'pavilion_half' ? 1.4 : 2.1;
        paintOrientedBox(b, sx, sz, rot, -rFoot, rFoot, -rFoot, rFoot, 'paving', (c) => c === 'water');
        setCellAtWorld(b, sx, sz, 'paving', 0.8);
      }
    }
  }

  // 3. Final pass enforcing exact protected dry abutments & protected open-water centers
  for (const dp of protectedDryPoints) {
    setCellAtWorld(b, dp.x, dp.z, dp.kind, 0);
  }
  for (const wp of protectedWaterPoints) {
    setCellAtWorld(b, wp.x, wp.z, 'water', 0);
  }
}

// 2D Oriented Bounding Box Separating Axis Theorem (exact collision test at any rotation)
interface Obb2D {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  ux: number;
  uz: number;
  vx: number;
  vz: number;
}

function makeElementObb(el: GardenElement, shrink = 1.0): Obb2D {
  const box = getElementCollisionBox(el);
  const rad = (el.rotation * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  // Three.js rotation.y: local +X -> (cos, -sin), local +Z -> (sin, cos)
  if (el.kind === 'corridor_corner') {
    // True geometric center of corridor_corner is offset by (+1.05, +1.05) * scale in local frame
    const sc = el.scale || 1;
    const off = 1.05 * sc;
    return {
      cx: el.x + off * c + off * s,
      cz: el.z - off * s + off * c,
      hx: 1.85 * sc * shrink,
      hz: 1.85 * sc * shrink,
      ux: c,
      uz: -s,
      vx: s,
      vz: c,
    };
  }
  return {
    cx: el.x,
    cz: el.z,
    hx: box.hx * shrink,
    hz: box.hz * shrink,
    ux: c,
    uz: -s,
    vx: s,
    vz: c,
  };
}

function obbOverlap(a: Obb2D, b: Obb2D, pad = 0): boolean {
  const tx = b.cx - a.cx;
  const tz = b.cz - a.cz;
  const axes: Array<[number, number]> = [
    [a.ux, a.uz],
    [a.vx, a.vz],
    [b.ux, b.uz],
    [b.vx, b.vz],
  ];
  for (const [ax, az] of axes) {
    const dist = Math.abs(tx * ax + tz * az);
    const rA =
      (a.hx + pad) * Math.abs(a.ux * ax + a.uz * az) +
      (a.hz + pad) * Math.abs(a.vx * ax + a.vz * az);
    const rB =
      b.hx * Math.abs(b.ux * ax + b.uz * az) +
      b.hz * Math.abs(b.vx * ax + b.vz * az);
    if (dist > rA + rB) return false;
  }
  return true;
}

function makeTempObb(kind: ElementKind, x: number, z: number, rot: number, scale: number, variant?: GardenElement['visualVariant']): Obb2D {
  return makeElementObb(
    {
      id: '_tmp',
      kind,
      category: 'building',
      layer: 'buildings',
      name: '',
      x,
      z,
      rotation: rot,
      scale,
      visualVariant: variant,
    },
    1.0,
  );
}

function isCorridorCornerInBounds(cx: number, cz: number, rot: number, sc: number, wallEdge: number): boolean {
  const pts: Array<[number, number]> = [
    [-0.9 * sc, -0.9 * sc],
    [2.85 * sc, 0.7 * sc],
    [2.85 * sc, -0.7 * sc],
    [0.7 * sc, 2.85 * sc],
    [-0.7 * sc, 2.85 * sc],
  ];
  const limit = wallEdge - 0.55;
  for (const [lx, lz] of pts) {
    const w = toWorldLocal(cx, cz, rot, lx, lz);
    if (Math.abs(w.x) > limit || Math.abs(w.z) > limit) return false;
  }
  return true;
}

function isCorridorStraightInBounds(cx: number, cz: number, rot: number, ss: number, wallEdge: number): boolean {
  const limit = wallEdge - 0.55;
  for (const lx of [-2.4 * ss, 2.4 * ss]) {
    for (const lz of [-0.95 * ss, 0.95 * ss]) {
      const w = toWorldLocal(cx, cz, rot, lx, lz);
      if (Math.abs(w.x) > limit || Math.abs(w.z) > limit) return false;
    }
  }
  return true;
}

/**
 * Generates seamless connected corridor chains (corner + straight runs) strictly inside walls,
 * never colliding with buildings, moon gates, or water, and laying dressed stone paving beneath!
 */
function buildCorridorChains(
  b: BlueprintBuilder,
  spec: Batch34Spec,
  wx: (n: number) => number,
  perimeterGate: GardenElement | undefined,
) {
  if (!spec.corridorChains || spec.corridorChains.length === 0) return;

  const half = b.halfSpan;
  const wallEdge = half - 1.1;
  const defaultSc = spec.gridSize <= 20 ? 0.84 : spec.gridSize <= 24 ? 0.92 : 0.98;
  const edgeInset = spec.gridSize <= 20 ? wallEdge - 1.75 : spec.gridSize <= 24 ? wallEdge - 2.0 : wallEdge - 2.25;

  const solidObstacles = () =>
    b.elements.filter(
      (e) =>
        e.category === 'building' ||
        e.kind === 'gate_moon' ||
        e.kind === 'gate_begonia' ||
        e.kind === 'bridge_arch' ||
        e.kind === 'bridge_zigzag' ||
        e.kind === 'corridor_water',
    );

  const canPlaceCorridor = (
    kind: 'corridor_straight' | 'corridor_corner',
    cx: number,
    cz: number,
    rot: number,
    sc: number,
  ): boolean => {
    const inBounds =
      kind === 'corridor_corner'
        ? isCorridorCornerInBounds(cx, cz, rot, sc, wallEdge)
        : isCorridorStraightInBounds(cx, cz, rot, sc, wallEdge);
    if (!inBounds) return false;

    // Must sit on dry terrain (check center & arm midpoints)
    if (b.isWaterAt(cx, cz)) return false;
    if (kind === 'corridor_straight') {
      const p1 = toWorldLocal(cx, cz, rot, -1.9 * sc, 0);
      const p2 = toWorldLocal(cx, cz, rot, 1.9 * sc, 0);
      if (b.isWaterAt(p1.x, p1.z) || b.isWaterAt(p2.x, p2.z)) return false;
    } else {
      const p1 = toWorldLocal(cx, cz, rot, 2.0 * sc, 0);
      const p2 = toWorldLocal(cx, cz, rot, 0, 2.0 * sc);
      if (b.isWaterAt(p1.x, p1.z) || b.isWaterAt(p2.x, p2.z)) return false;
    }

    // Never block the perimeter moon/begonia gate doorway
    if (perimeterGate && Math.hypot(cx - perimeterGate.x, cz - perimeterGate.z) < 3.6) {
      return false;
    }

    const candObb = makeTempObb(kind, cx, cz, rot, sc);
    // Avoid overlapping buildings, bridges, gates, or non-connected corridors
    for (const obs of solidObstacles()) {
      const pad = obs.category === 'building' ? 0.22 : 0.15;
      if (obbOverlap(candObb, makeElementObb(obs, 0.92), pad)) return false;
    }
    return true;
  };

  const paintCorridorPaving = (kind: 'corridor_straight' | 'corridor_corner', cx: number, cz: number, rot: number, sc: number) => {
    if (kind === 'corridor_straight') {
      paintOrientedBox(b, cx, cz, rot, -2.4 * sc, 2.4 * sc, -1.05 * sc, 1.05 * sc, 'paving', (c) => c !== 'water' && c !== 'mound');
    } else {
      paintOrientedBox(b, cx, cz, rot, -0.75 * sc, 2.85 * sc, -1.05 * sc, 1.05 * sc, 'paving', (c) => c !== 'water' && c !== 'mound');
      paintOrientedBox(b, cx, cz, rot, -1.05 * sc, 1.05 * sc, -0.75 * sc, 2.85 * sc, 'paving', (c) => c !== 'water' && c !== 'mound');
    }
  };

  for (const chain of spec.corridorChains) {
    const sc = chain.scale ?? defaultSc;
    const timber = chain.timber ?? spec.timber;
    const lattice = chain.lattice ?? spec.lattice;
    const variant = chain.variant ?? (spec.wallVariant === 'subo_geometric' ? 'subo_geometric' : undefined);
    const stepStraight = 4.8 * sc - 0.12;
    const cornerToFirst = (2.85 + 2.4) * sc - 0.16;

    if (
      chain.anchor === 'nw' ||
      chain.anchor === 'ne' ||
      chain.anchor === 'sw' ||
      chain.anchor === 'se'
    ) {
      const signX = chain.anchor === 'nw' || chain.anchor === 'sw' ? -1 : 1;
      const signZ = chain.anchor === 'nw' || chain.anchor === 'ne' ? -1 : 1;
      const rotCorner =
        chain.anchor === 'nw'
          ? 0
          : chain.anchor === 'ne'
            ? -90
            : chain.anchor === 'sw'
              ? 90
              : 180;
      const dirX = -signX; // arm points inward along X
      const dirZ = -signZ; // arm points inward along Z

      const cx = chain.nx !== undefined ? wx(chain.nx) : signX * edgeInset;
      const cz = chain.nz !== undefined ? wx(chain.nz) : signZ * edgeInset;

      let cornerPlaced = false;
      if (canPlaceCorridor('corridor_corner', cx, cz, rotCorner, sc)) {
        b.add('corridor_corner', cx, cz, {
          name: `${chain.name}折角`,
          rotation: rotCorner,
          scale: sc,
          timberFinish: timber,
          latticePattern: lattice,
          visualVariant: variant,
        });
        paintCorridorPaving('corridor_corner', cx, cz, rotCorner, sc);
        cornerPlaced = true;
      }

      // Extend straight segments along X arm (rot = 0)
      const countX = chain.runX ?? 0;
      for (let k = 0; k < countX; k++) {
        const sx = cx + dirX * (cornerToFirst + k * stepStraight);
        if (!canPlaceCorridor('corridor_straight', sx, cz, 0, sc)) break;
        b.add('corridor_straight', sx, cz, {
          name: countX > 1 ? `${chain.name}${k + 1}段` : chain.name,
          rotation: 0,
          scale: sc,
          timberFinish: timber,
          latticePattern: lattice,
          visualVariant: variant,
        });
        paintCorridorPaving('corridor_straight', sx, cz, 0, sc);
      }

      // Extend straight segments along Z arm (rot = 90)
      const countZ = chain.runZ ?? 0;
      for (let k = 0; k < countZ; k++) {
        const sz = cz + dirZ * (cornerToFirst + k * stepStraight);
        if (!canPlaceCorridor('corridor_straight', cx, sz, 90, sc)) break;
        b.add('corridor_straight', cx, sz, {
          name: countZ > 1 ? `${chain.name}纵${k + 1}段` : `${chain.name}纵廊`,
          rotation: 90,
          scale: sc,
          timberFinish: timber,
          latticePattern: lattice,
          visualVariant: variant,
        });
        paintCorridorPaving('corridor_straight', cx, sz, 90, sc);
      }

      // If corner couldn't be placed directly, skip orphan arm check handled naturally
      void cornerPlaced;
    } else {
      // Straight edge gallery: edge_n / edge_s (rot = 0) or edge_w / edge_e (rot = 90)
      const isHoriz = chain.anchor === 'edge_n' || chain.anchor === 'edge_s';
      const count = Math.max(1, isHoriz ? chain.runX ?? 2 : chain.runZ ?? 2);
      const baseX =
        chain.nx !== undefined
          ? wx(chain.nx)
          : chain.anchor === 'edge_w'
            ? -edgeInset
            : chain.anchor === 'edge_e'
              ? edgeInset
              : 0;
      const baseZ =
        chain.nz !== undefined
          ? wx(chain.nz)
          : chain.anchor === 'edge_n'
            ? -edgeInset
            : chain.anchor === 'edge_s'
              ? edgeInset
              : 0;
      const rot = isHoriz ? 0 : 90;
      const startOff = -((count - 1) * stepStraight) / 2;

      for (let k = 0; k < count; k++) {
        const off = startOff + k * stepStraight;
        const sx = isHoriz ? baseX + off : baseX;
        const sz = isHoriz ? baseZ : baseZ + off;
        if (!canPlaceCorridor('corridor_straight', sx, sz, rot, sc)) continue;
        b.add('corridor_straight', sx, sz, {
          name: count > 1 ? `${chain.name}${k + 1}段` : chain.name,
          rotation: rot,
          scale: sc,
          timberFinish: timber,
          latticePattern: lattice,
          visualVariant: variant,
        });
        paintCorridorPaving('corridor_straight', sx, sz, rot, sc);
      }
    }
  }
}

/**
 * Deterministic spiral clearance finder: guarantees ZERO clipping between rockeries/flora/ornaments
 * and any building, corridor, wall, gate, bridge, or water body.
 */
function findClearDrySpot(
  b: BlueprintBuilder,
  kind: ElementKind,
  origX: number,
  origZ: number,
  rot: number,
  scale: number,
  blockers: GardenElement[],
  minPad: number,
  avoidGate?: GardenElement,
  variant?: GardenElement['visualVariant'],
  maxRadius = 7.5,
  wallMargin = 1.95,
  existingPts?: Array<{ x: number; z: number }>,
  minPtSpacing = 0,
): { x: number; z: number } | null {
  const limit = b.halfSpan - wallMargin;

  const isClean = (cx: number, cz: number): boolean => {
    if (Math.abs(cx) > limit || Math.abs(cz) > limit) return false;
    if (b.isWaterAt(cx, cz)) return false;
    // Keep perimeter gate entrance clear
    if (avoidGate && Math.hypot(cx - avoidGate.x, cz - avoidGate.z) < 2.8) return false;
    if (existingPts && minPtSpacing > 0) {
      for (const pt of existingPts) {
        if (Math.hypot(cx - pt.x, cz - pt.z) < minPtSpacing) return false;
      }
    }
    const cand = makeTempObb(kind, cx, cz, rot, scale, variant);
    for (const blk of blockers) {
      if (obbOverlap(cand, makeElementObb(blk, 1.0), minPad)) return false;
    }
    return true;
  };

  if (isClean(origX, origZ)) {
    return { x: origX, z: origZ };
  }

  for (let radius = 0.7; radius <= maxRadius; radius += 0.7) {
    const steps = radius < 2.5 ? 12 : 16;
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const nx = origX + Math.cos(ang) * radius;
      const nz = origZ + Math.sin(ang) * radius;
      if (isClean(nx, nz)) {
        return { x: Math.round(nx * 100) / 100, z: Math.round(nz * 100) / 100 };
      }
    }
  }
  return null;
}

/**
 * Places a lotus_pond strictly on an open water cell well clear of arch bridge mirror lanes,
 * zigzag bridges, water corridors, stone boats, and waterside lounges.
 */
function findClearLotusSpot(
  b: BlueprintBuilder,
  origX: number,
  origZ: number,
  placedLotus: Array<{ x: number; z: number }>,
): { x: number; z: number } | null {
  const archBridges = b.elements.filter((e) => e.kind === 'bridge_arch');
  const otherCrossings = b.elements.filter(
    (e) =>
      e.kind === 'bridge_zigzag' ||
      e.kind === 'corridor_water' ||
      e.kind === 'stepping_stones' ||
      e.kind === 'stone_boat' ||
      e.kind === 'waterside_lounge',
  );

  const isSpotGood = (x: number, z: number): boolean => {
    if (!b.isWaterAt(x, z)) return false;
    if (archBridges.some((br) => Math.hypot(br.x - x, br.z - z) < 3.15)) return false;
    if (otherCrossings.some((br) => Math.hypot(br.x - x, br.z - z) < 2.35)) return false;
    if (placedLotus.some((p) => Math.hypot(p.x - x, p.z - z) < 2.15)) return false;
    return true;
  };

  if (isSpotGood(origX, origZ)) {
    return { x: origX, z: origZ };
  }

  let best: { x: number; z: number } | null = null;
  let bestScore = Infinity;
  for (let r = 0; r < b.gridSize; r++) {
    for (let c = 0; c < b.gridSize; c++) {
      if (b.terrain[r][c] !== 'water') continue;
      const { x, z } = gridToWorld(r, c, b.gridSize, b.cellSize);
      if (!isSpotGood(x, z)) continue;
      const interior =
        b.terrain[r - 1]?.[c] === 'water' &&
        b.terrain[r + 1]?.[c] === 'water' &&
        b.terrain[r]?.[c - 1] === 'water' &&
        b.terrain[r]?.[c + 1] === 'water';
      const score = Math.hypot(x - origX, z - origZ) + (interior ? 0 : 1.4);
      if (score < bestScore) {
        bestScore = score;
        best = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 };
      }
    }
  }
  return best;
}

const COUPLET_ELIGIBLE_KINDS = new Set<ElementKind>([
  'hall_main',
  'hall_mandarin',
  'study',
  'waterside_lounge',
]);

function stripCoupletPunct(s: string): string {
  return s.replace(/[\s，,；;。！？!?、·「」『』《》""'']/g, '');
}

function parseDossierCouplet(entry: GardenCouplet | string): [string, string] | null {
  if (typeof entry === 'string') {
    const parts = entry
      .split(/[；;，]/)
      .map(stripCoupletPunct)
      .filter(Boolean);
    if (parts.length === 2 && parts[0].length === parts[1].length && parts[0].length >= 4 && parts[0].length <= 12) {
      return [parts[0], parts[1]];
    }
    return null;
  }
  const rawU = (entry.upper ?? '').trim();
  const rawL = (entry.lower ?? '').trim();
  const cleanU = stripCoupletPunct(rawU);
  const cleanL = stripCoupletPunct(rawL);
  if (cleanU.length >= 4 && cleanU.length <= 12 && cleanU.length === cleanL.length) {
    return [cleanU, cleanL];
  }
  // Balanced clause pair extraction for multi-clause couplets
  const uClauses = rawU.split(/[，,；;？?！!。]+/).map(stripCoupletPunct).filter(Boolean);
  const lClauses = rawL.split(/[，,；;？?！!。]+/).map(stripCoupletPunct).filter(Boolean);
  if (uClauses.length === lClauses.length && uClauses.length > 1) {
    for (let i = uClauses.length - 1; i >= 0; i--) {
      if (uClauses[i].length >= 4 && uClauses[i].length <= 11 && uClauses[i].length === lClauses[i].length) {
        return [uClauses[i], lClauses[i]];
      }
    }
  }
  // Balanced trim fallback for asymmetric historical sayings (e.g. 校邠庐 11/8 -> keep verbatim if <= 12)
  if (cleanU.length >= 4 && cleanU.length <= 12 && cleanL.length >= 4 && cleanL.length <= 12) {
    return [cleanU, cleanL];
  }
  return null;
}

/**
 * Wires ALL authentic couplets from garden.dossier.literature.couplets onto matching
 * primary & secondary halls, studies, and waterside lounges!
 */
function wireAllDossierCouplets(b: BlueprintBuilder, garden: GardenRecord) {
  const couplets = garden.dossier?.literature?.couplets;
  if (!Array.isArray(couplets) || couplets.length === 0) return;

  const eligible = b.elements.filter((el) => COUPLET_ELIGIBLE_KINDS.has(el.kind));
  if (eligible.length === 0) return;

  for (const entry of couplets) {
    const pair = parseDossierCouplet(entry as GardenCouplet | string);
    if (!pair) continue;

    // Skip if this exact couplet was already explicitly wired onto a structure in the spec
    const alreadyWired = eligible.some(
      (el) => el.coupletUpper === pair[0] && el.coupletLower === pair[1],
    );
    if (alreadyWired) continue;

    const loc = typeof entry === 'string' ? '' : (entry.location ?? '');
    // 1. Prefer an eligible structure whose name/plaque matches the dossier couplet location
    let target = eligible.find(
      (el) =>
        !(el.coupletUpper && el.coupletLower) &&
        loc &&
        ((el.name && loc.includes(el.name.slice(0, 3))) ||
          (el.plaqueText && loc.includes(el.plaqueText.slice(0, 2)))),
    );
    // 2. Otherwise pick the next available eligible hall/study/lounge
    if (!target) {
      target = eligible.find((el) => !(el.coupletUpper && el.coupletLower));
    }
    if (target) {
      target.coupletUpper = pair[0];
      target.coupletLower = pair[1];
    }
  }
}

function buildFromSpec(garden: GardenRecord, spec: Batch34Spec): GardenBlueprint {
  const prefix = garden.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'b34';
  const b = new BlueprintBuilder(prefix, spec.gridSize, 1.5, spec.baseCell);
  const half = b.halfSpan;
  const seed = (garden.blueprintSeed || hashString(garden.id)) >>> 0;
  const rng = mulberry32(seed);
  const nIdx = (f: number) => Math.max(0, Math.min(spec.gridSize - 1, Math.round(f * (spec.gridSize - 1))));
  const wx = (n: number) => Math.round(n * half * 100) / 100;

  // 1. Mounds (terrain relief)
  for (const [nx, nz, rx, rz, wob] of spec.mounds ?? []) {
    b.paintEllipseWorld(wx(nx), wx(nz), rx * half, rz * half, 'mound', wob ?? 0.14, (seed % 9) + 1.2);
  }

  // 2. Water bodies (lakes, ponds, canals, creeks, square spring pools)
  for (let i = 0; i < spec.waters.length; i++) {
    const w = spec.waters[i];
    if (w[0] === 'e') {
      b.paintEllipseWorld(wx(w[1]), wx(w[2]), w[3] * half, w[4] * half, 'water', w[5] ?? 0.12, (seed % 7) + i + 1);
    } else if (w[0] === 'r') {
      b.fillRect(nIdx(w[1]), nIdx(w[2]), nIdx(w[3]), nIdx(w[4]), 'water');
    } else {
      paintWaterCreek(
        b,
        w[1].map(([px, pz]) => [wx(px), wx(pz)]),
        (w[2] ?? 0.14) * half,
      );
    }
  }

  // 3. Dry terraces, islands, wharves, moss beds
  for (const [cell, nx, nz, rx, rz] of spec.dryPatches ?? []) {
    b.paintEllipseWorld(wx(nx), wx(nz), rx * half, rz * half, cell as TerrainCellType, 0.08, 1.5);
  }
  for (const [cell, r0, c0, r1, c1] of spec.dryRects ?? []) {
    b.fillRect(nIdx(r0), nIdx(c0), nIdx(r1), nIdx(c1), cell as TerrainCellType);
  }

  // 3.5 Precision hydro-embankment sculpting for ALL bridges, water corridors, stone boats & waterside lounges
  sculptBridgeAndWatersideTerrain(b, spec, wx);

  // 4. Perimeter walls & framing moon gate
  const gateSide = spec.gateSide ?? 'south';
  b.addPerimeterWalls({
    skipNorth: spec.openSide === 'north',
    skipSouth: spec.openSide === 'south',
    skipEast: spec.openSide === 'east',
    skipWest: spec.openSide === 'west',
    skipWaterWalls: spec.skipWaterWalls,
    moonGateOn: gateSide,
    moonGatePlaque: spec.gatePlaque,
    latticePattern: spec.lattice,
    useCloudWalls: spec.cloudWalls,
    wallVisualVariant: spec.wallVariant,
  });

  // Locate the exact placed perimeter moon/begonia gate (important on even-segment grids 20/26/32!)
  const perimeterGate = b.elements.find(
    (e) =>
      (e.kind === 'gate_moon' || e.kind === 'gate_begonia') &&
      (Math.abs(e.x) > half - 2.2 || Math.abs(e.z) > half - 2.2),
  );

  // 5. Named architectural structures
  for (const [kind, nx, nz, rot, name, plaque, opts] of spec.structs) {
    const sx = wx(nx);
    const sz = wx(nz);
    const sc = opts?.scale ?? (spec.gridSize >= 28 ? 1.08 : spec.gridSize <= 20 ? 0.9 : 0.98);
    // Paint subtle dressed stone terrace under formal dry halls (preserving mounds & water)
    if (
      (kind === 'hall_main' || kind === 'hall_mandarin' || kind === 'study' || kind === 'tower') &&
      b.getTerrainAt(sx, sz) !== 'mound'
    ) {
      paintOrientedBox(
        b,
        sx,
        sz,
        rot,
        -2.6 * sc,
        2.6 * sc,
        -1.9 * sc,
        1.9 * sc,
        'paving',
        (c) => c !== 'water' && c !== 'mound',
      );
    }
    b.add(kind, sx, sz, {
      name,
      plaqueText: plaque,
      coupletUpper: opts?.coupletUpper,
      coupletLower: opts?.coupletLower,
      hasDougong: opts?.hasDougong,
      architecturalNote: opts?.note,
      rotation: rot,
      scale: sc,
      timberFinish: opts?.timber ?? spec.timber,
      latticePattern: opts?.lattice ?? spec.lattice,
      roofStyle: opts?.roof,
      visualVariant: opts?.variant,
      yOffset: opts?.yOff,
    });
  }

  // Wire all authentic dossier literature couplets onto matching halls/studies/lounges
  wireAllDossierCouplets(b, garden);

  // 6. Bridges, stepping stones, interior gates/lattice walls & legacy passages
  const wallEdge = half - 1.1;
  for (const [kind, nx, nz, rot, name, plaque, scale, timber, variant, lattice] of spec.passages) {
    const px = wx(nx);
    const pz = wx(nz);
    const sc = scale ?? (spec.gridSize <= 20 ? 0.88 : 0.98);
    // Auto-correct any legacy corridor_corner rotation if its arms would poke outside perimeter walls!
    let finalRot = rot;
    if (kind === 'corridor_corner' && !isCorridorCornerInBounds(px, pz, finalRot, sc, wallEdge)) {
      const autoRot =
        px < 0 && pz < 0 ? 0 : px >= 0 && pz < 0 ? -90 : px < 0 && pz >= 0 ? 90 : 180;
      if (isCorridorCornerInBounds(px, pz, autoRot, sc, wallEdge)) {
        finalRot = autoRot;
      }
    }
    if (kind === 'corridor_straight' || kind === 'corridor_corner') {
      paintOrientedBox(
        b,
        px,
        pz,
        finalRot,
        -2.3 * sc,
        2.3 * sc,
        -1.0 * sc,
        1.0 * sc,
        'paving',
        (c) => c !== 'water' && c !== 'mound',
      );
    }
    b.add(kind, px, pz, {
      name,
      plaqueText: plaque,
      rotation: finalRot,
      scale: sc,
      timberFinish: timber ?? spec.timber,
      visualVariant: variant,
      latticePattern: lattice ?? spec.lattice,
    });
  }

  // 6.5 Connected continuous corridor chains (zero floating stubs, zero wall/building overlaps!)
  buildCorridorChains(b, spec, wx, perimeterGate);

  // 7. Layered Rockeries (guaranteed 0 building/corridor/wall/bridge clipping!)
  const rockBlockers = () =>
    b.elements.filter(
      (e) =>
        e.category === 'building' ||
        e.category === 'corridor' ||
        e.category === 'wall' ||
        e.category === 'bridge' ||
        e.category === 'rockery',
    );
  for (const [kind, nx, nz, scale, rot, name, variant] of spec.rocks) {
    const sc = scale ?? (spec.gridSize <= 20 ? 0.9 : 1.04);
    const finalRot = rot ?? Math.round(rng() * 360);
    const spot = findClearDrySpot(
      b,
      kind,
      wx(nx),
      wx(nz),
      finalRot,
      sc,
      rockBlockers(),
      0.24,
      perimeterGate,
      variant,
    );
    if (!spot) continue;
    b.add(kind, spot.x, spot.z, {
      name,
      rockeryType: spec.rockery,
      scale: sc,
      rotation: finalRot,
      visualVariant: variant,
    });
  }

  // 8. Lush Multi-Season Flora (guaranteed dry ground & clear of roofs, corridors & gates!)
  const floraBlockers = () =>
    b.elements.filter(
      (e) =>
        e.category === 'building' ||
        e.category === 'corridor' ||
        e.category === 'wall' ||
        e.category === 'bridge',
    );
  const placedFloraPts: Array<{ x: number; z: number }> = [];
  for (const [kind, nx, nz, scale, name] of spec.flora) {
    const sc = scale ?? (spec.gridSize <= 20 ? 0.92 : 1.06 + rng() * 0.14);
    const rot = Math.round(rng() * 360);
    const spot =
      findClearDrySpot(
        b,
        kind,
        wx(nx),
        wx(nz),
        rot,
        sc,
        floraBlockers(),
        0.08,
        perimeterGate,
        undefined,
        12.5,
        1.45,
        placedFloraPts,
        1.5,
      ) ??
      findClearDrySpot(
        b,
        kind,
        wx(nx),
        wx(nz),
        rot,
        sc * 0.9,
        floraBlockers(),
        0.04,
        perimeterGate,
        undefined,
        15.0,
        1.35,
        placedFloraPts,
        1.2,
      );
    if (!spot) continue;
    // Prevent trees and bamboo from sprouting bare out of geometric floor tiles:
    // ground them in a natural moss/soil planter cell whenever clear of bridges/gates/halls.
    if (b.getTerrainAt(spot.x, spot.z) === 'paving') {
      const nearHardSurface = b.elements.some((e) => {
        const minClear =
          e.category === 'bridge' ? 3.8 : e.category === 'building' || e.category === 'corridor' ? 2.4 : 2.2;
        return (
          (e.category === 'bridge' ||
            e.category === 'building' ||
            e.category === 'corridor' ||
            e.kind === 'gate_moon' ||
            e.kind === 'gate_begonia') &&
          Math.hypot(e.x - spot.x, e.z - spot.z) < minClear
        );
      });
      if (!nearHardSurface) {
        setCellAtWorld(b, spot.x, spot.z, 'moss', 0);
      }
    }
    b.add(kind, spot.x, spot.z, {
      name,
      scale: sc,
      rotation: rot,
    });
    placedFloraPts.push(spot);
  }

  // 8.5 Lotus Ponds (strictly on open water cells, 100% clear of arch bridge reflection lanes!)
  const placedLotus: Array<{ x: number; z: number }> = [];
  for (const [nx, nz, scale] of spec.lotus) {
    const spot = findClearLotusSpot(b, wx(nx), wx(nz), placedLotus);
    if (!spot) continue;
    b.add('lotus_pond', spot.x, spot.z, { scale: scale ?? (spec.gridSize <= 20 ? 0.88 : 1.1) });
    placedLotus.push(spot);
  }

  // 9. Courtyard Stone Lanterns & Scholar Stone Tables (clear of buildings, rocks & water)
  const ornBlockers = () =>
    b.elements.filter(
      (e) =>
        e.category === 'building' ||
        e.category === 'wall' ||
        e.category === 'bridge' ||
        e.category === 'rockery' ||
        e.category === 'ornament',
    );
  for (const [kind, nx, nz, name] of spec.ornaments ?? [
    ['lantern_stone', -0.18, 0.36],
    ['stone_table', 0.48, 0.42],
  ]) {
    const sc = spec.gridSize <= 20 ? 0.86 : 0.96;
    const spot = findClearDrySpot(b, kind, wx(nx), wx(nz), 0, sc, ornBlockers(), 0.18, perimeterGate);
    if (!spot) continue;
    b.add(kind, spot.x, spot.z, { name, scale: sc });
  }

  // 10. Walkable tourPath & Continuous Garden Paths (preserving mounds & water!)
  b.tourPath = spec.tour.map(([nx, nz]) => [wx(nx), wx(nz)]);
  if (perimeterGate && b.tourPath.length > 0) {
    // Align entrance waypoint gently with the true perimeter moon gate center
    const inDist = Math.min(2.6, half * 0.16);
    const gateEntry: [number, number] =
      gateSide === 'south'
        ? [perimeterGate.x, perimeterGate.z - inDist]
        : gateSide === 'north'
          ? [perimeterGate.x, perimeterGate.z + inDist]
          : gateSide === 'west'
            ? [perimeterGate.x + inDist, perimeterGate.z]
            : gateSide === 'east'
              ? [perimeterGate.x - inDist, perimeterGate.z]
              : b.tourPath[0];
    if (!b.isWaterAt(gateEntry[0], gateEntry[1])) {
      paintDryPathPreserveMounds(b, [[perimeterGate.x, perimeterGate.z], gateEntry, b.tourPath[0]], 0.95);
    }
  }
  const pathPts =
    spec.pathLine && spec.pathLine.length >= 2
      ? spec.pathLine.map(([nx, nz]): [number, number] => [wx(nx), wx(nz)])
      : b.tourPath;
  if (pathPts.length >= 2) {
    paintDryPathPreserveMounds(b, pathPts, spec.gridSize <= 20 ? 0.85 : 1.0);
  }

  // 11. Classical Landscape Sightlines (>= 3)
  for (const [label, tech, from, to, desc] of spec.sightlines) {
    b.addSightline(
      label,
      tech,
      [wx(from[0]), from[1], wx(from[2])],
      [wx(to[0]), to[1], wx(to[2])],
      desc,
    );
  }

  // 12. Curated Viewpoints (auto-aligning perimeter moon-gate framing shots to exact gate center!)
  const vps: Array<Omit<ScenicViewpoint, 'id'>> = spec.viewpoints.map((v) => {
    let cam: [number, number, number] = [wx(v.cam[0]), v.cam[1], wx(v.cam[2])];
    const look: [number, number, number] = [wx(v.look[0]), v.look[1], wx(v.look[2])];
    if (
      v.mode === 'framing' &&
      perimeterGate &&
      (Math.abs(cam[0]) > half - 0.5 || Math.abs(cam[2]) > half - 0.5)
    ) {
      // Position camera outside exact perimeter moon/begonia-gate center at aperture eye height (~1.46m)
      // so the full arch & brick surround frame cleanly while the living seasonal garden fills ~48–60% of the view.
      // Minimalist white subo_geometric octagonal portals sit closer (1.02m) so stark white plaster never dominates.
      const frameDist = spec.wallVariant === 'subo_geometric' ? 1.02 : 2.35;
      const frameEyeY = Math.min(1.5, Math.max(1.42, v.cam[1]));
      if (gateSide === 'south' && cam[2] > half - 0.5) {
        cam = [perimeterGate.x, frameEyeY, Math.round((perimeterGate.z + frameDist) * 100) / 100];
      } else if (gateSide === 'north' && cam[2] < -(half - 0.5)) {
        cam = [perimeterGate.x, frameEyeY, Math.round((perimeterGate.z - frameDist) * 100) / 100];
      } else if (gateSide === 'west' && cam[0] < -(half - 0.5)) {
        cam = [Math.round((perimeterGate.x - frameDist) * 100) / 100, frameEyeY, perimeterGate.z];
      } else if (gateSide === 'east' && cam[0] > half - 0.5) {
        cam = [Math.round((perimeterGate.x + frameDist) * 100) / 100, frameEyeY, perimeterGate.z];
      }
      // Keep look.y gentle so camera gazes through the aperture into the seasonal garden rather than pitching over coping
      look[1] = Math.min(look[1], 2.1);
    }
    return {
      name: v.name,
      subtitle: v.subtitle,
      description: v.description,
      poeticQuote: v.poeticQuote,
      cameraPos: cam,
      lookAt: look,
      mode: v.mode,
    };
  });

  // 12.5 Framing-Vista Seasonal Deciduous Flora & Warm Courtyard Readability Guard:
  // Ensures every framing aperture showcases >= 2 vibrant seasonal deciduous elements (maple/plum/willow/magnolia/lotus)
  // plus subtle interior courtyard lantern warmth (>= 2.6m inside the wall so outer plaster is never overexposed),
  // strictly clear of all buildings, water, gates, and every viewpoint's forward clearance cone (including VP1!).
  const SEASONAL_FRAMING_KINDS = new Set<ElementKind>([
    'tree_maple',
    'tree_plum',
    'tree_willow',
    'tree_magnolia',
    'lotus_pond',
  ]);
  const interferesWithAnyVp = (tx: number, tz: number, padRad: number): boolean => {
    for (const ov of vps) {
      const [ocx, , ocz] = ov.cameraPos;
      const [olx, , olz] = ov.lookAt;
      if (Math.hypot(tx - ocx, tz - ocz) < padRad + 1.6) return true;
      const odx = olx - ocx;
      const odz = olz - ocz;
      const olen = Math.hypot(odx, odz);
      if (olen < 0.5) continue;
      const oux = odx / olen;
      const ouz = odz / olen;
      const along = (tx - ocx) * oux + (tz - ocz) * ouz;
      const perp = Math.abs((tx - ocx) * -ouz + (tz - ocz) * oux);
      // Keep strictly clear of the 4.5m S5 sightline check (+ generous cone margin) on EVERY viewpoint
      if (along > -0.6 && along < 5.8 && perp < padRad + 1.05) return true;
    }
    return false;
  };
  for (const fvp of vps) {
    if (fvp.mode !== 'framing') continue;
    const [fcx, , fcz] = fvp.cameraPos;
    const [flx, , flz] = fvp.lookAt;
    const fdx = flx - fcx;
    const fdz = flz - fcz;
    const flen = Math.hypot(fdx, fdz);
    if (flen < 2.0) continue;
    const fux = fdx / flen;
    const fuz = fdz / flen;
    const frx = -fuz;
    const frz = fux;

    let visibleSeasonalCount = b.elements.filter((el) => {
      if (!SEASONAL_FRAMING_KINDS.has(el.kind)) return false;
      const along = (el.x - fcx) * fux + (el.z - fcz) * fuz;
      const perp = Math.abs((el.x - fcx) * frx + (el.z - fcz) * frz);
      return along > 4.5 && along < 19.5 && perp / along < 0.44;
    }).length;

    const accentSpecs: Array<[ElementKind, number, number, string]> = [
      ['tree_maple', 8.4, -2.7, '框景丹枫'],
      ['tree_plum', 9.2, 2.7, '框景红梅'],
      ['tree_maple', 11.4, 3.2, '庭院秋枫'],
      ['tree_plum', 11.8, -3.2, '庭院早梅'],
    ];
    const fScale = spec.gridSize <= 20 ? 0.94 : 1.08;
    for (const [fKind, distA, sideP, fName] of accentSpecs) {
      if (visibleSeasonalCount >= 2) break;
      const targetX = fcx + fux * distA + frx * sideP;
      const targetZ = fcz + fuz * distA + frz * sideP;
      const spot = findClearDrySpot(
        b,
        fKind,
        targetX,
        targetZ,
        Math.round(rng() * 360),
        fScale,
        floraBlockers(),
        0.16,
        perimeterGate,
        undefined,
        2.8,
        1.85,
        placedFloraPts,
        1.6,
      );
      if (!spot) continue;
      if (interferesWithAnyVp(spot.x, spot.z, 1.85 * fScale)) continue;
      const sAlong = (spot.x - fcx) * fux + (spot.z - fcz) * fuz;
      const sPerp = Math.abs((spot.x - fcx) * frx + (spot.z - fcz) * frz);
      if (sAlong < 5.8 || sAlong > 19.0 || sPerp / sAlong > 0.48) continue;
      b.add(fKind, spot.x, spot.z, {
        name: fName,
        scale: fScale,
        rotation: Math.round(rng() * 360),
      });
      placedFloraPts.push(spot);
      visibleSeasonalCount++;
    }

    // Ensure subtle warm interior courtyard illumination visible through framing aperture at night
    // (>= 2.6m inside the garden wall so outer plaster is never blasted!)
    const hasWarmInteriorLantern = b.elements.some((el) => {
      if (el.kind !== 'lantern_stone') return false;
      const along = (el.x - fcx) * fux + (el.z - fcz) * fuz;
      const perp = Math.abs((el.x - fcx) * frx + (el.z - fcz) * frz);
      return along >= 5.2 && along <= 13.8 && perp <= 4.6;
    });
    if (!hasWarmInteriorLantern) {
      const lScale = spec.gridSize <= 20 ? 0.84 : 0.94;
      for (const [lDist, lSide] of [
        [7.6, -2.5],
        [7.6, 2.5],
        [9.8, -2.8],
        [9.8, 2.8],
      ] as Array<[number, number]>) {
        const lx = fcx + fux * lDist + frx * lSide;
        const lz = fcz + fuz * lDist + frz * lSide;
        const lSpot = findClearDrySpot(
          b,
          'lantern_stone',
          lx,
          lz,
          0,
          lScale,
          ornBlockers(),
          0.22,
          perimeterGate,
          undefined,
          2.2,
          2.6,
        );
        if (!lSpot) continue;
        if (Math.hypot(lSpot.x - fcx, lSpot.z - fcz) < 5.2) continue;
        b.add('lantern_stone', lSpot.x, lSpot.z, { scale: lScale });
        break;
      }
    }
  }

  b.mergeCuratedViewpoints(garden, vps);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 47 Registry Batch 3-4 Bespoke Garden Specifications
// ============================================================================

const GARDEN_SPECS: Record<string, Batch34Spec> = {
  // --------------------------------------------------------------------------
  // BATCH 3 (30 Gardens)
  // --------------------------------------------------------------------------

  // 1. 聚沙园 — 聚沙百灵塔 pagoda + east/south connected lakes, dual continuous L-corridors & plum groves
  'jusha-yuan': {
    gridSize: 32,
    baseCell: 'moss',
    timber: 'vermilion',
    lattice: 'ice_crack',
    rockery: '湖石黄石并用',
    cloudWalls: true,
    gatePlaque: '聚沙园',
    mounds: [
      [0.0, -0.58, 0.34, 0.22, 0.14],
      [0.62, -0.35, 0.26, 0.28, 0.14],
    ],
    waters: [
      ['e', 0.0, 0.22, 0.52, 0.32, 0.13],
      ['e', 0.42, 0.05, 0.28, 0.38, 0.12],
    ],
    dryPatches: [
      ['paving', -0.58, 0.44, 0.26, 0.24],
      ['paving', 0.0, -0.56, 0.22, 0.16],
      ['paving', 0.62, 0.56, 0.22, 0.2],
    ],
    structs: [
      ['tower', 0.0, -0.58, 0, '聚沙百灵塔', '聚沙百灵', { scale: 1.24, variant: 'pagoda', yOff: 0.9 }],
      ['waterside_lounge', -0.48, 0.32, 48, '映塔水榭', '映塔水榭', { scale: 1.06 }],
      ['tower', 0.6, -0.44, -35, '聚沙阁', '聚沙阁', { scale: 1.02, timber: 'chestnut', yOff: 0.72 }],
      ['study', 0.58, 0.56, -135, '梅林草堂', '梅林草堂', { scale: 0.98, timber: 'chestnut' }],
      ['pavilion_hex', -0.58, -0.4, 35, '百灵碑亭', '百灵遗韵', { scale: 0.98 }],
      ['study', -0.54, 0.62, 165, '聚沙花厅', '聚沙成塔', { scale: 0.94, timber: 'chestnut' }],
      ['pavilion_half', 0.78, 0.12, -90, '赏荷半亭', '荷风塔影', { scale: 0.9, timber: 'chestnut' }],
    ],
    passages: [
      ['bridge_arch', 0.26, 0.12, 24, '东湖青石拱桥', undefined, 1.08],
      ['bridge_zigzag', -0.14, 0.26, -12, '南湖九曲桥', undefined, 1.06],
      ['gate_begonia', -0.34, -0.26, 45, '塔院花门', '百灵遗韵', 1.0],
      ['wall_lattice', -0.18, -0.36, 45, '塔院漏窗墙', undefined, 0.96],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 2, runZ: 3, name: '西湖碑廊', timber: 'chestnut', scale: 0.98 },
      { anchor: 'ne', runX: 2, runZ: 2, name: '东坡梅林长廊', timber: 'chestnut', scale: 0.96 },
      { anchor: 'se', runX: 2, runZ: 1, name: '南苑曲廊', timber: 'chestnut', scale: 0.96 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.44, -0.22, 1.12, undefined, '聚沙黄石崖'],
      ['rock_taihu_peak', -0.34, -0.48, 1.14, undefined, '塔院太湖主峰'],
      ['rock_scatter', 0.22, -0.36, 1.02, undefined, '北岸驳岸石'],
      ['rock_cave', -0.68, 0.14, 1.04, undefined, '西岸湖石洞'],
      ['rock_taihu_peak', 0.34, 0.62, 1.0, undefined, '南堤孤峰'],
      ['rock_scatter', -0.46, 0.56, 0.96, undefined, '南岸置石'],
    ],
    flora: [
      ['tree_plum', 0.38, -0.62, 1.22, '梅李老红梅'],
      ['tree_plum', 0.72, -0.16, 1.18, '白梅林'],
      ['tree_plum', 0.74, 0.34, 1.15, '绿萼古梅'],
      ['tree_plum', 0.24, -0.68, 1.14, '宫粉老梅'],
      ['tree_willow', -0.56, 0.50, 1.14, '南湖垂柳'],
      ['tree_willow', 0.52, 0.48, 1.14, '东岸垂柳'],
      ['tree_maple', -0.7, -0.68, 1.22, '宋塔古银杏'],
      ['tree_maple', -0.74, 0.38, 1.16, '西岸秋枫'],
      ['tree_osmanthus', 0.28, 0.7, 1.16, '梅李金桂'],
      ['tree_osmanthus', -0.26, -0.7, 1.14],
      ['tree_pine', -0.18, -0.74, 1.22, '宋塔古松'],
      ['tree_pine', 0.72, -0.66, 1.18],
      ['tree_magnolia', -0.34, 0.72, 1.14],
      ['bamboo_grove', -0.78, -0.24, 1.18],
      ['bamboo_grove', 0.78, 0.56, 1.16],
      ['bamboo_grove', -0.78, 0.68, 1.14],
      ['plant_banana', -0.44, 0.68, 1.06],
      ['plant_banana', 0.46, 0.68, 1.04],
    ],
    lotus: [
      [-0.08, 0.1, 1.25],
      [0.44, 0.22, 1.2],
      [0.08, 0.38, 1.18],
      [-0.3, 0.2, 1.15],
      [0.46, -0.08, 1.15],
    ],
    ornaments: [
      ['lantern_stone', -0.14, -0.4],
      ['lantern_stone', 0.14, -0.4],
      ['lantern_stone', 0.34, 0.52],
      ['lantern_stone', -0.38, 0.48],
      ['lantern_stone', -0.14, 0.72],
      ['lantern_stone', 0.14, 0.72],
      ['stone_table', 0.64, 0.32, '梅林棋桌'],
      ['stone_table', -0.66, -0.14, '碑廊石几'],
    ],
    tour: [[0, 0.8], [-0.48, 0.32], [-0.14, 0.26], [0.26, 0.12], [0.58, 0.56], [0.6, -0.44], [0.0, -0.36]],
    sightlines: [
      ['水榭望聚沙宋塔', '对景', [-0.48, 2.4, 0.32], [0.0, 7.5, -0.58], '映塔水榭隔浩渺荷湖仰瞻八角七层南宋聚沙百灵塔。'],
      ['南门月洞框塔影', '框景', [0.0, 1.65, 1.12], [0.0, 5.2, -0.58], '南墙月洞门框收南湖碧波与百灵古塔全姿。'],
      ['东湖拱桥引梅坡', '夹景', [0.26, 2.2, 0.12], [0.6, 3.8, -0.44], '东湖拱桥导引视线穿梅林直抵聚沙阁。'],
      ['碑亭望东湖拱桥', '对景', [-0.58, 2.6, -0.4], [0.26, 2.0, 0.12], '百灵碑亭东南俯瞰东湖青石拱桥圆拱映波与南湖九曲桥。'],
    ],
    viewpoints: [
      { name: '九曲桥心赏荷塔', subtitle: '湖心旷览', description: '立于南湖荷岸平望满湖翠荷、九曲石桥、海棠花门与八角七层南宋聚沙百灵塔全姿。', poeticQuote: '聚沙成塔千秋业，映水生莲万里风', cam: [-0.22, 2.55, 0.62], look: [0.04, 5.4, -0.45], mode: 'viewpoint' },
      { name: '东湖青石拱桥映塔', subtitle: '单拱近景 · 满月映波', description: '立于南岸花街低角北望东湖青石单孔拱桥，圆拱与碧波合成明月，聚沙阁与梅坡环拱其后。', poeticQuote: '聚沙成塔千秋业，映水生莲万里风', cam: [0.22, 1.85, 0.48], look: [0.26, 2.2, -0.18], mode: 'viewpoint' },
      { name: '水榭廊窗收宋塔', subtitle: '长廊框景', description: '从南月洞门框望去，八角七层聚沙宋塔连同碧波倒影完满入框。', cam: [0.0, 1.65, 1.14], look: [0.0, 4.6, -0.55], mode: 'framing' },
      { name: '聚沙阁俯水国园', subtitle: '高阁远眺', description: '登东山聚沙阁极目，东湖拱桥、南湖荷荡、东西连廊与聚沙塔尽收眼底。', cam: [0.76, 9.2, -0.7], look: [-0.08, 2.2, 0.15], mode: 'viewpoint' },
    ],
  },

  // 2. 读书台 — Yushan slope, stone terrace, Shimei spring pool & continuous hillside stele galleries
  'dushu-tai': {
    gridSize: 26,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '读书台',
    mounds: [
      [0.0, -0.48, 0.72, 0.3, 0.15],
      [-0.48, -0.1, 0.26, 0.24, 0.12],
    ],
    waters: [['r', 0.56, 0.44, 0.78, 0.72]],
    dryPatches: [
      ['paving', 0.0, -0.48, 0.26, 0.16],
      ['paving', -0.22, 0.58, 0.34, 0.22],
      ['paving', 0.56, 0.58, 0.22, 0.2],
    ],
    structs: [
      ['pavilion_square', 0.0, -0.54, 0, '梁昭明太子读书台', '读书台', { scale: 1.1, yOff: 1.15 }],
      ['hall_main', -0.26, 0.1, 10, '文选遗韵堂', '文选遗韵', { scale: 1.04, yOff: 0.32 }],
      ['study', -0.54, 0.58, 28, '石梅书斋', '文选楼', { scale: 0.94 }],
      ['pavilion_half', 0.72, -0.22, -90, '仰止半亭', '仰止亭', { scale: 0.92 }],
      ['waterside_lounge', 0.56, 0.42, -90, '石梅清泉榭', '石梅清泉', { scale: 0.92 }],
    ],
    passages: [
      ['bridge_arch', 0.22, 0.36, 90, '石梅泉池小桥', undefined, 0.9],
      ['gate_moon', -0.2, 0.54, 0, '石梅古坊门', '昭明遗风', 0.96],
      ['wall_lattice', -0.5, 0.36, 0, '石梅花窗墙', undefined, 0.92],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 1, runZ: 3, name: '山阶碑廊', scale: 0.94 },
      { anchor: 'se', runX: 1, runZ: 2, name: '东侧读经廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.38, -0.54, 1.2, undefined, '虞山黄石主崖'],
      ['rock_yellow_hill', -0.46, -0.52, 1.15, undefined, '石梅西坡岩'],
      ['rock_scatter', 0.44, 0.04, 1.02, undefined, '泉畔黄石'],
      ['rock_taihu_peak', -0.06, -0.24, 1.02, undefined, '文选孤峰'],
      ['rock_scatter', -0.44, 0.24, 0.94],
      ['rock_yellow_hill', 0.64, -0.52, 1.04],
    ],
    flora: [
      ['tree_osmanthus', -0.62, -0.58, 1.22, '虞山百年古桂'],
      ['tree_osmanthus', 0.24, -0.7, 1.16, '山台丹桂'],
      ['tree_maple', 0.64, -0.58, 1.2, '石梅古枫香'],
      ['tree_maple', -0.68, -0.28, 1.16, '山阶红枫'],
      ['tree_plum', 0.54, 0.64, 1.14, '石梅古梅'],
      ['tree_plum', 0.36, -0.28, 1.12, '古腊梅'],
      ['tree_pine', 0.0, -0.78, 1.22, '昭明古松'],
      ['tree_pine', -0.32, -0.74, 1.18],
      ['bamboo_grove', -0.76, 0.18, 1.16],
      ['bamboo_grove', 0.76, -0.02, 1.14],
      ['bamboo_grove', 0.76, -0.42, 1.12],
      ['tree_magnolia', -0.5, 0.76, 1.1],
      ['plant_banana', -0.14, 0.34, 1.02],
      ['tree_willow', 0.58, 0.64, 1.08],
    ],
    lotus: [
      [0.24, 0.58, 0.94],
      [0.34, 0.18, 0.92],
    ],
    ornaments: [
      ['lantern_stone', -0.12, -0.28],
      ['lantern_stone', 0.14, -0.28],
      ['lantern_stone', 0.14, 0.66],
      ['lantern_stone', -0.34, 0.66],
      ['stone_table', -0.48, -0.14, '文选石几'],
      ['stone_table', 0.56, -0.06, '读经石桌'],
    ],
    tour: [[0.1, 0.8], [-0.2, 0.54], [-0.26, 0.28], [0.22, 0.36], [0.0, -0.34], [0.5, -0.22]],
    sightlines: [
      ['读书台巅俯览山泉', '借景', [0.0, 3.6, -0.54], [0.22, 1.6, 0.48], '立于虞山高台读书亭，俯瞰文选遗韵堂、方池泉水与琴川古城。'],
      ['南门石坊框古台', '框景', [0.0, 1.65, 1.12], [0.0, 3.6, -0.54], '南入石梅门框望虞山高台读书亭掩映古桂枫香间。'],
      ['文选堂对东坡黄石', '对景', [-0.26, 2.2, 0.1], [0.38, 2.8, -0.54], '山麓正堂与黄石岩崖互为倚重。'],
      ['泉池小桥望清泉榭', '对景', [0.02, 1.85, 0.36], [0.56, 2.2, 0.42], '石梅泉池青石小桥横跨清泓，直对临水清泉榭。'],
    ],
    viewpoints: [
      { name: '泉桥近影望文选堂', subtitle: '山林仰景 · 昭明古台', description: '立于园内石梅泉池南岸平眺青石单拱桥、文选遗韵堂与虞山绿坡高台读书亭完整天际线。', poeticQuote: '千秋文选留高台，一代清风满虞山', cam: [0.16, 2.35, 0.66], look: [-0.04, 3.1, -0.36], mode: 'viewpoint' },
      { name: '读书台巅眺琴川', subtitle: '登高借城', description: '立于梁昭明太子读书台高坡凭栏南望全园山麓殿宇。', cam: [0.18, 6.6, -0.68], look: [0.0, 1.8, 0.45], mode: 'viewpoint' },
      { name: '石梅门坊仰望高台', subtitle: '山地框景', description: '自南门石坊框望山坡高台读书亭与文选堂。', cam: [0.0, 1.65, 1.14], look: [0.0, 3.2, -0.42], mode: 'framing' },
      { name: '石梅泉池赏古石', subtitle: '山泉清景', description: '步入东南方池石畔近赏青石小桥与虞山清泉。', cam: [0.64, 2.5, 0.68], look: [-0.12, 2.2, -0.22], mode: 'viewpoint' },
    ],
  },

  // 3. 拂水山庄 — Shanghu lakeside wharf, 耦耕堂, 绛云楼, cliff cascade & dual continuous corridors
  'fushui-shanzhuang': {
    gridSize: 32,
    baseCell: 'moss',
    timber: 'nanmu',
    lattice: 'begonia',
    rockery: '太湖石',
    openSide: 'south',
    skipWaterWalls: true,
    gateSide: 'north',
    gatePlaque: '拂水山庄',
    mounds: [
      [-0.56, -0.52, 0.32, 0.26, 0.15],
      [0.54, -0.5, 0.26, 0.24, 0.14],
    ],
    waters: [
      ['r', 0.72, 0.0, 1.0, 1.0],
      ['e', -0.26, 0.1, 0.38, 0.34, 0.14],
      ['c', [[-0.54, -0.44], [-0.42, -0.2], [-0.26, 0.0]], 0.08],
      ['c', [[-0.08, 0.46], [0.0, 0.64], [0.04, 0.82]], 0.11],
    ],
    dryPatches: [
      ['paving', 0.44, 0.2, 0.34, 0.34],
      ['paving', -0.28, 0.56, 0.24, 0.12],
      ['paving', 0.34, 0.56, 0.26, 0.12],
    ],
    dryRects: [['paving', 0.76, 0.42, 0.94, 0.58]],
    structs: [
      ['hall_main', 0.46, 0.16, 180, '耦耕堂', '耦耕堂', { scale: 1.12 }],
      ['tower', 0.54, -0.48, 0, '绛云楼', '绛云楼', { scale: 1.08, yOff: 0.68 }],
      ['tower', -0.58, 0.16, 82, '花信楼', '花信楼', { scale: 1.0 }],
      ['waterside_lounge', -0.22, 0.44, 180, '秋水阁', '秋水阁', { scale: 1.02 }],
      ['study', 0.1, -0.56, 0, '燕誉堂', '燕誉堂', { scale: 0.96 }],
      ['pavilion_square', 0.0, 0.84, 180, '尚湖柳堤水埠亭', '拂水埠', { scale: 0.98 }],
      ['study', -0.56, -0.18, 90, '河东书轩', '河东君轩', { scale: 0.92, timber: 'chestnut' }],
    ],
    passages: [
      ['corridor_water', -0.26, 0.08, 12, '拂水长廊', '拂水长廊', 1.06],
      ['bridge_arch', 0.0, 0.6, 0, '尚湖石堤拱桥', undefined, 1.02],
      ['gate_begonia', 0.1, 0.12, 90, '双园花洞门', '河东佳境', 1.0],
      ['wall_lattice', 0.1, -0.22, 90, '双园海棠隔墙', undefined, 0.98],
    ],
    corridorChains: [
      { anchor: 'ne', runX: 2, runZ: 3, name: '绛云长廊', scale: 0.98 },
      { anchor: 'nw', runX: 2, runZ: 2, name: '拂水崖廊', scale: 0.96, timber: 'chestnut' },
      { anchor: 'edge_e', nx: 0.78, nz: 0.42, runZ: 2, name: '耦耕东廊', scale: 0.96 },
    ],
    rocks: [
      ['rock_yellow_hill', -0.58, -0.54, 1.22, undefined, '拂水峭崖'],
      ['rock_cave', -0.44, -0.34, 1.08, undefined, '悬瀑石洞'],
      ['rock_taihu_peak', 0.24, -0.22, 1.14, undefined, '燕誉太湖峰'],
      ['rock_scatter', -0.48, 0.42, 1.02],
      ['rock_taihu_peak', 0.66, 0.44, 1.04, undefined, '耦耕庭峰'],
      ['rock_scatter', -0.12, -0.38, 0.98],
    ],
    flora: [
      ['tree_willow', -0.64, 0.58, 1.18, '拂水柳堤垂柳'],
      ['tree_willow', 0.66, 0.56, 1.16, '河东君垂柳'],
      ['tree_willow', -0.74, 0.44, 1.14, '尚湖西柳'],
      ['tree_willow', 0.74, 0.44, 1.14, '尚湖东柳'],
      ['tree_magnolia', -0.68, 0.4, 1.18, '花信牡丹玉兰'],
      ['tree_magnolia', 0.24, 0.36, 1.14, '耦耕芍药玉兰'],
      ['tree_magnolia', -0.22, -0.68, 1.14],
      ['tree_maple', 0.68, -0.28, 1.2],
      ['tree_maple', -0.74, -0.42, 1.18],
      ['tree_pine', -0.28, -0.74, 1.22],
      ['tree_pine', 0.32, -0.72, 1.18],
      ['tree_osmanthus', 0.7, 0.36, 1.16],
      ['tree_osmanthus', 0.32, -0.48, 1.14],
      ['tree_plum', 0.72, -0.66, 1.14],
      ['tree_plum', -0.74, 0.02, 1.12],
      ['bamboo_grove', -0.78, -0.16, 1.18],
      ['bamboo_grove', 0.78, -0.02, 1.16],
      ['plant_banana', 0.24, 0.02, 1.06],
      ['plant_banana', -0.44, -0.02, 1.04],
    ],
    lotus: [
      [-0.32, 0.22, 1.2],
      [-0.14, -0.06, 1.15],
      [0.26, 0.82, 1.24],
      [-0.3, 0.82, 1.22],
      [-0.44, 0.14, 1.12],
    ],
    ornaments: [
      ['lantern_stone', 0.18, 0.68],
      ['lantern_stone', -0.18, 0.68],
      ['lantern_stone', 0.32, 0.34],
      ['lantern_stone', 0.18, -0.42],
      ['lantern_stone', -0.12, -0.66],
      ['lantern_stone', 0.12, -0.66],
      ['stone_table', 0.34, -0.44, '绛云石几'],
      ['stone_table', -0.46, 0.56, '柳堤茶座'],
    ],
    tour: [[0, -0.78], [0.1, -0.56], [0.46, 0.34], [0.1, 0.12], [-0.26, 0.08], [-0.22, 0.56], [0.0, 0.84]],
    sightlines: [
      ['秋水阁望崖瀑', '对景', [-0.22, 2.2, 0.44], [-0.58, 3.8, -0.54], '秋水阁北望拂水崖瀑与花信楼倒影。'],
      ['北门月洞框耦耕', '框景', [0.0, 1.65, -1.12], [0.2, 2.6, 0.16], '北门圆框收纳燕誉堂、绛云楼与尚湖烟波。'],
      ['绛云楼借虞山湖', '借景', [0.54, 5.2, -0.48], [0.0, 2.4, 0.84], '登绛云楼南瞰耦耕堂黛瓦与尚湖水埠长堤。'],
      ['水埠亭北望拱桥拂水', '对景', [0.0, 2.2, 0.84], [0.0, 2.6, 0.2], '立于尚湖水埠亭北眺石堤拱桥、秋水阁与绛云楼。'],
    ],
    viewpoints: [
      { name: '柳堤水埠望庄园', subtitle: '临湖旷览 · 虞山倒影', description: '自尚湖柳堤南岸临水北望阔湖倒影、石堤拱桥、秋水阁、耦耕堂与绛云高楼。', poeticQuote: '山色湖光归画舫，书声花影满绛云', cam: [0.36, 2.45, 0.88], look: [-0.04, 2.75, -0.06], mode: 'viewpoint' },
      { name: '拂水柳堤望花信楼', subtitle: '石桥近景 · 临湖画舫', description: '自南堤低角斜望尚湖青石拱桥、拂水长廊与花信楼映波画卷。', poeticQuote: '山色湖光归画舫，书声花影满绛云', cam: [-0.36, 2.0, 0.72], look: [0.05, 2.2, 0.24], mode: 'viewpoint' },
      { name: '北门框景见山庄', subtitle: '湖山框景', description: '透过北墙月洞门框望内池燕誉堂、耦耕堂与尚湖水埠。', cam: [0.0, 1.65, -1.14], look: [0.0, 2.4, 0.2], mode: 'framing' },
      { name: '绛云楼巅俯庄园', subtitle: '高楼全景', description: '自绛云楼二层环廊俯瞰全园双园水域、连绵回廊与峭壁飞瀑。', cam: [0.34, 7.8, -0.26], look: [-0.14, 2.2, 0.28], mode: 'viewpoint' },
    ],
  },

  // 4. 翁家花园 — 万绿花厅, curved lotus pool, dual L-corridors & Imperial Tutor academy courts
  'wengjia-huayuan': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '书院遗芳',
    mounds: [[-0.54, 0.48, 0.26, 0.24, 0.14]],
    waters: [['e', -0.06, 0.04, 0.42, 0.32, 0.15]],
    dryPatches: [
      ['moss', 0.48, -0.52, 0.3, 0.26],
      ['moss', -0.58, -0.45, 0.26, 0.24],
      ['moss', -0.42, 0.34, 0.22, 0.2],
      ['moss', 0.34, 0.44, 0.22, 0.2],
    ],
    structs: [
      ['hall_main', -0.04, -0.56, 0, '万绿花厅', '万绿花厅', { scale: 1.06 }],
      ['waterside_lounge', 0.48, 0.0, -90, '瓶庐水榭', '瓶庐遗韵', { scale: 0.98 }],
      ['pavilion_hex', -0.54, 0.48, 40, '碑石六角亭', '碑石亭', { scale: 0.94, yOff: 0.76 }],
      ['study', 0.6, 0.6, -155, '书院门厅', '万绿清韵', { scale: 0.92 }],
      ['study', -0.58, -0.5, 42, '彩衣书轩', '帝师书院', { scale: 0.9 }],
    ],
    passages: [
      ['bridge_arch', -0.08, 0.06, 18, '曲池石拱桥', undefined, 0.96],
      ['gate_begonia', 0.44, 0.36, 90, '帝师书院花门', '探幽', 0.96],
      ['wall_lattice', 0.44, 0.66, 90, '书院冰纹花墙', undefined, 0.92],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 3, name: '松风曲廊', scale: 0.94 },
      { anchor: 'ne', runX: 2, runZ: 2, name: '北院转廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_taihu_peak', -0.44, 0.28, 1.12, undefined, '碑亭太湖峰'],
      ['rock_cave', -0.62, 0.22, 1.04, undefined, '松风洞壑'],
      ['rock_scatter', 0.22, -0.34, 0.98],
      ['rock_taihu_peak', 0.54, -0.38, 1.06, undefined, '万绿北峰'],
      ['rock_scatter', -0.36, -0.34, 0.96],
      ['rock_yellow_hill', 0.26, 0.56, 0.98],
    ],
    flora: [
      ['tree_osmanthus', 0.42, -0.56, 1.2, '百年老桂'],
      ['tree_osmanthus', -0.36, -0.68, 1.14],
      ['tree_magnolia', 0.56, 0.34, 1.16, '古白玉兰'],
      ['tree_magnolia', -0.4, -0.62, 1.14, '古紫藤'],
      ['bamboo_grove', -0.74, -0.56, 1.16, '松风翠竹'],
      ['bamboo_grove', 0.74, -0.56, 1.14],
      ['bamboo_grove', -0.74, 0.24, 1.14],
      ['tree_plum', -0.7, 0.68, 1.12, '碑亭古梅'],
      ['tree_plum', 0.68, -0.32, 1.1],
      ['tree_maple', 0.18, 0.68, 1.16, '秋院红枫'],
      ['tree_pine', -0.26, 0.68, 1.16, '书院苍松'],
      ['tree_willow', -0.44, -0.24, 1.08],
      ['plant_banana', 0.22, -0.56, 1.04],
      ['plant_banana', -0.52, -0.26, 1.02],
    ],
    lotus: [
      [-0.28, -0.1, 1.08],
      [0.18, 0.16, 1.08],
      [0.14, -0.18, 1.02],
    ],
    ornaments: [
      ['lantern_stone', 0.28, -0.44],
      ['lantern_stone', -0.28, -0.44],
      ['lantern_stone', 0.34, 0.22],
      ['lantern_stone', -0.18, 0.68],
      ['stone_table', -0.56, -0.32, '彩衣石几'],
      ['stone_table', 0.56, -0.52, '桂荫石桌'],
    ],
    tour: [[0.1, 0.8], [0.44, 0.36], [0.4, 0.0], [-0.08, 0.06], [-0.46, 0.42], [-0.04, -0.36]],
    sightlines: [
      ['万绿花厅望曲池碑亭', '对景', [-0.04, 2.2, -0.36], [-0.54, 2.8, 0.48], '万绿花厅隔曲池远对西南太湖假山与碑石六角亭。'],
      ['南门月洞框万绿厅', '框景', [0.0, 1.65, 1.12], [-0.04, 2.4, -0.56], '南墙月洞框收曲池石桥与万绿花厅。'],
      ['松风廊窥瓶庐水榭', '漏景', [-0.72, 2.0, -0.14], [0.48, 2.2, 0.0], '西廊漏窗透望对岸瓶庐水榭。'],
      ['海棠花门框曲桥水榭', '框景', [0.58, 1.68, 0.36], [-0.08, 2.0, 0.06], '帝师书院海棠门框现曲池九曲石桥与碑石六角亭。'],
    ],
    viewpoints: [
      { name: '曲桥临波赏瓶庐', subtitle: '水榭拱桥 · 绿荫倒影', description: '立于曲池南岸开阔水畔斜望青石单孔拱桥、叠石池岸、瓶庐水榭与万绿花厅。', poeticQuote: '文章道德传千古，池石花林隐一园', cam: [-0.14, 2.2, 0.56], look: [0.06, 2.35, -0.24], mode: 'viewpoint' },
      { name: '万绿花厅览全池', subtitle: '主厅视野', description: '立于万绿花厅敞窗前，曲池、瓶庐与西南太湖石亭一目了然。', cam: [0.16, 2.6, -0.34], look: [-0.15, 2.0, 0.25], mode: 'viewpoint' },
      { name: '松风廊窗框水榭', subtitle: '长廊框景', description: '由南门月洞框望万绿花厅、曲池与瓶庐水榭。', cam: [0.0, 1.65, 1.14], look: [-0.04, 2.2, -0.35], mode: 'framing' },
      { name: '六角亭俯百年樟', subtitle: '山巅俯瞰', description: '登西南假山碑石亭俯览全园绿荫水镜与环绕曲廊。', cam: [-0.74, 6.8, 0.68], look: [0.1, 1.8, -0.15], mode: 'viewpoint' },
    ],
  },

  // 5. 倚晴园 — 倚晴轩, Yushan mirror pond, connected NW & SE galleries & four-quadrant parity
  'yiqing-yuan': {
    gridSize: 20,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '倚晴园',
    mounds: [[0.48, -0.48, 0.28, 0.24, 0.14]],
    waters: [['e', 0.0, -0.02, 0.4, 0.34, 0.1]],
    dryPatches: [
      ['paving', 0.0, 0.56, 0.42, 0.2],
      ['paving', -0.42, -0.58, 0.28, 0.18],
    ],
    structs: [
      ['pavilion_hex', 0.44, -0.46, -35, '倚晴六角山亭', '倚晴亭', { scale: 0.94, yOff: 0.85 }],
      ['study', -0.44, -0.54, 18, '倚晴轩', '倚晴轩', { scale: 0.92 }],
      ['pavilion_half', -0.74, 0.14, 90, '听翠半亭', '听翠亭', { scale: 0.86 }],
      ['pavilion_half', 0.74, 0.26, -90, '晴岚半亭', '映岚', { scale: 0.86 }],
    ],
    passages: [
      ['stepping_stones', 0.0, -0.04, 15, '镜池汀步', undefined, 0.85],
      ['gate_begonia', 0.48, 0.56, 45, '晴苑花门', '倚晴', 0.88],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 1, name: '映岚曲廊', scale: 0.84 },
      { anchor: 'se', runX: 1, runZ: 1, name: '东壁云廊', scale: 0.84 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.48, -0.16, 1.12, undefined, '虞山映岚峰'],
      ['rock_yellow_hill', 0.14, -0.52, 1.02, undefined, '倚晴山岩'],
      ['rock_scatter', -0.46, -0.26, 0.92],
      ['rock_yellow_hill', 0.54, 0.30, 0.92],
    ],
    flora: [
      ['tree_maple', 0.60, -0.10, 1.06, '临池红枫'],
      ['tree_maple', -0.60, 0.46, 1.04, '晴轩秋枫'],
      ['tree_plum', -0.62, -0.58, 1.04, '云墙老梅'],
      ['tree_plum', 0.64, -0.58, 1.02],
      ['bamboo_grove', -0.72, 0.5, 1.08, '凤尾竹'],
      ['bamboo_grove', 0.72, -0.28, 1.06],
      ['tree_osmanthus', 0.64, 0.62, 1.04],
      ['tree_pine', -0.08, -0.72, 1.08, '借山苍松'],
      ['tree_willow', -0.60, -0.18, 1.02],
      ['plant_banana', -0.36, 0.58, 0.98],
    ],
    lotus: [
      [-0.16, 0.04, 0.9],
      [0.18, -0.1, 0.9],
    ],
    ornaments: [
      ['lantern_stone', -0.34, 0.36],
      ['lantern_stone', 0.28, -0.44],
      ['lantern_stone', -0.14, -0.46],
      ['stone_table', 0.48, 0.56, '倚晴石几'],
    ],
    tour: [[0.14, 0.74], [-0.46, 0.42], [-0.58, -0.1], [0.0, -0.04], [0.44, 0.36], [-0.08, 0.4]],
    sightlines: [
      ['倚晴轩北望镜池云山', '借景', [-0.08, 2.2, 0.4], [0.46, 2.8, -0.46], '倚晴轩透过镜池北望太湖石峰、云墙与虞山晴岚。'],
      ['南门框倚晴镜池', '框景', [0.0, 1.65, 1.14], [0.0, 2.2, -0.25], '南月门框出倚晴小院水镜红枫。'],
      ['听翠半亭望湖石', '对景', [-0.62, 2.0, -0.1], [0.46, 2.4, -0.46], '西隅听翠半亭隔镜池对望东北太湖石峰。'],
      ['借岚轩南望倚晴轩', '对景', [-0.36, 2.1, -0.44], [-0.08, 2.2, 0.56], '北隅借岚小轩隔明镜池南望倚晴轩粉墙黛瓦。'],
    ],
    viewpoints: [
      { name: '镜池汀步赏映岚峰', subtitle: '临水仰亭 · 假山六角亭', description: '立于园内南岸开阔花街平眺镜池汀步、嵯峨太湖叠石与矗立山巅的倚晴六角亭。', poeticQuote: '云墙低处收虞麓，晴轩静时鉴碧池', cam: [-0.30, 2.2, 0.54], look: [0.22, 2.45, -0.32], mode: 'viewpoint' },
      { name: '映岚漏窗透红枫', subtitle: '长廊移步', description: '沿西侧映岚曲廊欣赏红枫、太湖石与明镜曲池。', cam: [-0.52, 2.2, 0.34], look: [0.25, 2.0, -0.25], mode: 'viewpoint' },
      { name: '倚晴轩窗框云墙山', subtitle: '借山框景', description: '自南门月洞框望镜池湖石、倚晴六角亭与云墙外虞山。', cam: [0.0, 1.65, 1.15], look: [0.05, 2.2, -0.32], mode: 'framing' },
      { name: '听翠半亭俯池镜', subtitle: '半亭清览', description: '倚西北高角俯览镜池天光、倚晴轩与六角山亭飞檐。', cam: [-0.68, 5.2, -0.62], look: [0.1, 1.8, 0.16], mode: 'viewpoint' },
    ],
  },

  // 6. 顾炎武故居 — 致用堂 + 贻安堂 courtyard_hall, broad yellow-stone-edged lotus pool & dual couplets
  'guyanwu-guju': {
    gridSize: 32,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'rhombus',
    rockery: '湖石黄石并用',
    gateSide: 'south',
    gatePlaque: '天下兴亡',
    mounds: [
      [0.48, -0.52, 0.32, 0.24, 0.15],
      [0.68, 0.5, 0.22, 0.24, 0.12],
    ],
    waters: [
      ['e', 0.34, 0.08, 0.36, 0.44, 0.13],
      ['e', 0.28, 0.46, 0.22, 0.16, 0.1],
    ],
    dryPatches: [
      ['moss', 0.68, 0.52, 0.22, 0.24],
      ['moss', -0.44, -0.58, 0.34, 0.22],
    ],
    structs: [
      ['hall_main', -0.48, 0.56, 180, '致用堂', '致用堂', { scale: 1.08, variant: 'courtyard_hall', coupletUpper: '风声雨声读书声声声入耳', coupletLower: '家事国事天下事事事关心' }],
      ['hall_mandarin', -0.48, 0.04, 180, '贻安堂', '贻安堂', { scale: 1.06, variant: 'courtyard_hall' }],
      ['study', -0.48, -0.52, 0, '居易轩', '居易轩', { scale: 0.96, variant: 'courtyard_hall', coupletUpper: '读万卷书行万里路', coupletLower: '明千古道救天下心' }],
      ['pavilion_hex', 0.48, -0.54, -25, '亭林亭', '亭林亭', { scale: 1.04, timber: 'chestnut', yOff: 0.88 }],
      ['tower', 0.12, -0.58, 0, '读史楼', '读史楼', { scale: 1.0, timber: 'chestnut' }],
      ['pavilion_square', 0.66, 0.12, -90, '秋山亭', '秋山亭', { scale: 0.94, timber: 'chestnut' }],
      ['waterside_lounge', 0.14, 0.62, 180, '亭林水榭', '匹夫有责', { scale: 0.94, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_moon', -0.08, 0.16, 90, '顾园仪门', '顾园', 1.0],
      ['wall_lattice', -0.08, -0.34, 90, '明宅隔墙', undefined, 1.02],
      ['wall_lattice', -0.08, 0.56, 90, '故居花墙', undefined, 1.02],
      ['bridge_zigzag', 0.34, 0.06, 15, '顾园荷池曲桥', undefined, 1.04, 'chestnut'],
      ['corridor_water', 0.32, 0.50, 0, '碑廊水榭廊', '亭林碑廊', 1.02, 'chestnut'],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 1, runZ: 4, name: '西备弄长廊', scale: 0.98 },
      { anchor: 'nw', runX: 1, runZ: 2, name: '居易北廊', scale: 0.96 },
      { anchor: 'ne', runX: 2, runZ: 2, name: '顾园东山廊', timber: 'chestnut', scale: 0.96 },
      { anchor: 'se', runX: 1, runZ: 1, name: '松柏碑廊', timber: 'chestnut', scale: 0.94 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.34, -0.34, 1.15, undefined, '亭林黄石山'],
      ['rock_yellow_hill', 0.64, -0.14, 1.08],
      ['rock_taihu_peak', 0.08, -0.18, 1.12, undefined, '读史孤峰'],
      ['rock_scatter', 0.12, 0.28, 1.0],
      ['rock_cave', 0.68, 0.42, 1.04],
      ['rock_scatter', -0.26, -0.58, 0.96],
    ],
    flora: [
      ['tree_pine', 0.68, 0.54, 1.28, '顾炎武墓古圆柏'],
      ['tree_pine', 0.54, 0.68, 1.22, '松柏圣林'],
      ['tree_pine', 0.72, 0.32, 1.2, '苍松翠柏'],
      ['tree_pine', 0.26, -0.72, 1.2],
      ['tree_maple', 0.72, -0.62, 1.2, '秋山古枫'],
      ['tree_maple', -0.72, -0.32, 1.16],
      ['tree_osmanthus', -0.72, -0.6, 1.18, '居易古桂'],
      ['tree_osmanthus', -0.24, 0.34, 1.14],
      ['tree_magnolia', -0.24, 0.68, 1.14],
      ['tree_plum', 0.64, -0.38, 1.14],
      ['tree_plum', -0.22, -0.38, 1.12],
      ['bamboo_grove', -0.22, -0.72, 1.18],
      ['bamboo_grove', 0.78, -0.36, 1.16],
      ['bamboo_grove', -0.78, 0.66, 1.14],
      ['tree_willow', 0.04, -0.18, 1.14],
      ['tree_willow', 0.68, -0.04, 1.12],
      ['plant_banana', -0.26, -0.02, 1.06],
      ['plant_banana', 0.04, -0.44, 1.04],
    ],
    lotus: [
      [0.24, -0.14, 1.2],
      [0.44, 0.2, 1.2],
      [0.2, 0.24, 1.14],
      [0.44, -0.04, 1.12],
      [0.34, 0.52, 1.1],
    ],
    ornaments: [
      ['lantern_stone', -0.48, 0.32],
      ['lantern_stone', -0.48, -0.24],
      ['lantern_stone', 0.48, 0.44],
      ['lantern_stone', 0.06, 0.48],
      ['lantern_stone', 0.26, -0.46],
      ['lantern_stone', -0.34, 0.72],
      ['stone_table', -0.3, -0.52, '居易石几'],
      ['stone_table', 0.56, -0.34, '亭林棋桌'],
    ],
    tour: [[-0.48, 0.8], [-0.48, 0.32], [-0.48, -0.24], [-0.08, 0.16], [0.34, 0.06], [0.48, -0.36], [0.64, 0.36]],
    sightlines: [
      ['居易轩隔门望亭林亭', '框景', [-0.3, 2.2, -0.12], [0.48, 3.6, -0.54], '穿顾园仪门月洞，黄石广池与亭林高亭豁然映入眼帘。'],
      ['碑廊北望顾园荷湖', '对景', [0.32, 2.2, 0.44], [0.48, 3.2, -0.54], '顾园南廊隔黄石荷湖直对北岸亭林亭与读史楼。'],
      ['亭林亭借秦峰古塔', '借景', [0.48, 4.2, -0.54], [-0.48, 3.2, 0.56], '登亭林高亭回眺五进明代致用堂黛瓦与千灯古城。'],
      ['荷池曲桥望读史楼', '对景', [0.34, 2.0, 0.22], [0.12, 3.8, -0.58], '立于顾园荷池曲桥仰望读史楼重檐与亭林亭苍松。'],
    ],
    viewpoints: [
      { name: '碑廊水榭赏荷曲桥', subtitle: '临池旷览 · 亭林倒影', description: '立于顾园东南开阔水畔北望荷池碧波、垂柳曲桥、读史楼与亭林高亭完整倒影。', poeticQuote: '读万卷书行万里路，明千古道救天下心', cam: [0.54, 2.35, 0.34], look: [0.24, 2.65, -0.38], mode: 'viewpoint' },
      { name: '致用堂前瞻古宅轴', subtitle: '明宅仪景', description: '步入西路致用堂、贻安堂正轴，细瞻大儒家风与楠木巨构。', cam: [-0.36, 2.8, 0.84], look: [-0.48, 2.65, 0.16], mode: 'viewpoint' },
      { name: '居易轩窗望荷池亭', subtitle: '书斋框景', description: '透过南门月洞框望顾园荷湖、致用堂轴线与亭林亭。', cam: [0.0, 1.65, 1.14], look: [0.1, 2.4, -0.15], mode: 'framing' },
      { name: '亭林亭远借秦峰塔', subtitle: '登高望古', description: '立于假山亭林亭凭栏俯瞰碧湖曲桥、水榭长廊与五进明代故宅。', cam: [0.74, 8.2, -0.72], look: [-0.1, 2.0, 0.2], mode: 'viewpoint' },
    ],
  },

  // 7. 恬庄榜眼府 — 榜眼府正厅 courtyard_hall, canal-linked pond & dual connected corridors
  'tianzhuang-bangyanfu': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    openSide: 'north',
    skipWaterWalls: true,
    gatePlaque: '榜眼及第',
    mounds: [[0.54, -0.34, 0.22, 0.2, 0.14]],
    waters: [
      ['r', 0.0, 0.0, 0.14, 1.0],
      ['e', -0.02, -0.28, 0.4, 0.26, 0.12],
    ],
    dryPatches: [
      ['moss', -0.58, -0.36, 0.24, 0.26],
      ['paving', -0.54, 0.56, 0.24, 0.22],
    ],
    structs: [
      ['hall_main', 0.0, 0.62, 180, '榜眼府正厅', '榜眼府', { scale: 0.94, variant: 'courtyard_hall', timber: 'nanmu' }],
      ['tower', -0.56, -0.46, 42, '恬溪读书楼', '恬溪书楼', { scale: 0.96 }],
      ['waterside_lounge', -0.48, -0.04, 90, '荷香水榭', '清白传家', { scale: 0.92 }],
      ['pavilion_hex', 0.56, -0.36, -45, '凤山望亭', '凤山亭', { scale: 0.92, yOff: 0.58 }],
      ['study', -0.56, 0.54, 145, '传家书轩', '清白书斋', { scale: 0.88 }],
    ],
    passages: [
      ['gate_begonia', 0.0, 0.22, 0, '清代砖雕仪门', '探幽', 0.96],
      ['wall_lattice', -0.42, 0.22, 0, '宅园隔墙', undefined, 0.94],
      ['wall_lattice', 0.42, 0.22, 0, '东院漏窗', undefined, 0.94],
      ['bridge_arch', -0.02, -0.26, 8, '荷池青石桥', undefined, 0.94],
    ],
    corridorChains: [
      { anchor: 'se', runX: 1, runZ: 2, name: '东轩长廊', scale: 0.92 },
      { anchor: 'sw', runX: 1, runZ: 2, name: '西院花廊', scale: 0.92 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.48, -0.14, 1.06, undefined, '东岸湖石峰'],
      ['rock_cave', 0.48, -0.62, 1.02, undefined, '凤山洞壑'],
      ['rock_scatter', -0.28, 0.08, 0.92],
      ['rock_taihu_peak', -0.34, -0.58, 1.02],
      ['rock_scatter', 0.36, 0.42, 0.92],
    ],
    flora: [
      ['tree_osmanthus', -0.36, 0.56, 1.14, '榜眼堂双桂'],
      ['tree_osmanthus', 0.38, 0.56, 1.14, '折桂树'],
      ['tree_magnolia', -0.68, -0.22, 1.12, '白玉兰'],
      ['tree_magnolia', 0.52, 0.42, 1.1],
      ['bamboo_grove', -0.72, -0.62, 1.14],
      ['bamboo_grove', 0.72, -0.62, 1.12],
      ['bamboo_grove', -0.74, 0.14, 1.12],
      ['tree_plum', 0.66, -0.64, 1.1],
      ['tree_plum', -0.24, -0.64, 1.08],
      ['tree_plum', -0.26, -0.06, 1.08, '仪门红梅'],
      ['tree_maple', 0.64, 0.52, 1.12],
      ['tree_maple', 0.28, -0.44, 1.12, '恬溪丹枫'],
      ['tree_pine', 0.26, -0.66, 1.14],
      ['tree_willow', -0.36, -0.62, 1.08],
      ['plant_banana', 0.28, 0.32, 1.02],
    ],
    lotus: [
      [-0.22, -0.3, 1.04],
      [0.2, -0.34, 1.02],
      [-0.02, -0.54, 1.04],
    ],
    ornaments: [
      ['lantern_stone', -0.2, 0.38],
      ['lantern_stone', 0.2, 0.38],
      ['lantern_stone', -0.22, -0.14],
      ['lantern_stone', 0.22, -0.14],
      ['stone_table', -0.6, 0.08, '恬溪石几'],
      ['stone_table', 0.54, 0.02, '东廊棋桌'],
    ],
    tour: [[0, 0.8], [0, 0.36], [0, 0.22], [-0.02, -0.26], [-0.46, -0.34], [0.46, -0.24]],
    sightlines: [
      ['砖雕仪门框荷池书楼', '框景', [0.0, 1.65, 0.42], [-0.26, 2.8, -0.38], '穿过榜眼府砖雕仪门，通河荷池与恬溪读书楼映入画框。'],
      ['书楼南望榜眼正厅', '对景', [-0.56, 4.2, -0.46], [0.0, 2.6, 0.56], '恬溪读书楼二层俯瞰石桥荷池与榜眼正厅。'],
      ['凤山亭望运河活水', '借景', [0.56, 3.4, -0.36], [-0.02, 1.8, -0.82], '北望后园活水池与恬庄古村河道。'],
      ['荷池拱桥望读书楼', '对景', [0.22, 1.85, -0.1], [-0.56, 3.4, -0.46], '立于东岸斜望青石拱桥圆拱倒影与恬溪读书楼。'],
    ],
    viewpoints: [
      { name: '荷池曲桥望书楼', subtitle: '后园水景 · 书楼全姿', description: '步入仪门后园东岸开阔水畔，隔荷池青石单拱桥回望恬溪读书楼重檐全姿与荷香水榭。', poeticQuote: '一第榜眼耀沙洲，半园清池养书香', cam: [0.46, 2.35, 0.08], look: [-0.28, 2.85, -0.38], mode: 'viewpoint' },
      { name: '青石拱桥映恬溪', subtitle: '石桥近景', description: '立于仪门北阶低角平视荷池青石单拱桥满月倒影与凤山望亭。', poeticQuote: '一第榜眼耀沙洲，半园清池养书香', cam: [0.18, 1.8, 0.04], look: [-0.14, 2.1, -0.34], mode: 'viewpoint' },
      { name: '读书楼窗框荷桥', subtitle: '楼窗框景', description: '透过清代砖雕仪门框望恬溪读书楼、满池红莲、青石拱桥与丹枫垂柳。', cam: [0.0, 1.48, 0.35], look: [-0.08, 2.2, -0.32], mode: 'framing' },
      { name: '砖雕仪门探幽园', subtitle: '俯览格局', description: '高处俯瞰榜眼府前三进正厅、东西连廊与通河后花园。', cam: [0.76, 8.2, 0.72], look: [-0.05, 2.0, -0.15], mode: 'viewpoint' },
    ],
  },

  // 8. 枫华园 — 枫华堂, maple & yellow/Taihu stone pond, dual L-corridors & crimson maple groves
  'fenghua-yuan': {
    gridSize: 26,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '湖石黄石并用',
    cloudWalls: true,
    gatePlaque: '枫华园',
    mounds: [[0.54, -0.2, 0.26, 0.34, 0.14]],
    waters: [['e', -0.04, 0.08, 0.44, 0.34, 0.14]],
    dryPatches: [
      ['paving', 0.0, -0.58, 0.4, 0.18],
      ['paving', -0.5, 0.58, 0.24, 0.2],
    ],
    structs: [
      ['hall_main', 0.0, -0.58, 0, '枫华堂', '枫华堂', { scale: 1.06 }],
      ['pavilion_hex', 0.56, -0.2, -55, '望枫亭', '霜叶红于', { scale: 1.0, yOff: 0.88 }],
      ['study', -0.58, 0.04, 90, '听雨轩', '听雨轩', { scale: 0.96 }],
      ['waterside_lounge', -0.4, 0.5, 145, '红叶水榭', '秋水枫华', { scale: 0.94 }],
      ['pavilion_half', 0.74, 0.34, -90, '霜红半亭', '醉枫', { scale: 0.88 }],
    ],
    passages: [
      ['bridge_zigzag', -0.04, 0.08, 12, '九曲枫桥', undefined, 1.0],
      ['gate_begonia', 0.38, -0.44, 45, '枫林海棠门', '枫华', 0.94],
      ['wall_lattice', 0.56, -0.56, 45, '赏枫漏窗墙', undefined, 0.92],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 3, name: '西壁赏枫廊', scale: 0.94 },
      { anchor: 'se', runX: 2, runZ: 1, name: '南岸曲廊', scale: 0.94 },
      { anchor: 'ne', runX: 1, runZ: 1, name: '北坡丹枫廊', scale: 0.92 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.38, -0.48, 1.12, undefined, '望枫黄石崖'],
      ['rock_taihu_peak', 0.44, 0.2, 1.12, undefined, '临池太湖峰'],
      ['rock_scatter', -0.36, -0.26, 0.98],
      ['rock_cave', 0.58, 0.08, 1.02],
      ['rock_scatter', 0.16, 0.56, 0.96],
    ],
    flora: [
      ['tree_maple', 0.66, -0.52, 1.24, '红枫树王'],
      ['tree_maple', -0.68, 0.38, 1.2, '临池鸡爪槭'],
      ['tree_maple', 0.28, 0.62, 1.18, '羽毛红枫'],
      ['tree_maple', -0.36, -0.62, 1.18, '北苑丹枫'],
      ['tree_maple', 0.64, -0.02, 1.16, '山腰霜枫'],
      ['tree_maple', -0.32, -0.34, 1.14, '池北红枫'],
      ['tree_pine', -0.44, -0.7, 1.18, '苍劲黑松'],
      ['tree_pine', 0.44, -0.7, 1.16],
      ['tree_osmanthus', 0.68, 0.24, 1.15, '秋院金桂'],
      ['tree_osmanthus', -0.66, 0.66, 1.14],
      ['tree_plum', -0.68, -0.64, 1.12],
      ['tree_willow', 0.44, 0.06, 1.08],
      ['tree_willow', -0.48, 0.28, 1.08],
      ['bamboo_grove', -0.24, 0.68, 1.14],
      ['bamboo_grove', -0.76, -0.24, 1.14],
      ['plant_banana', -0.52, -0.22, 1.04],
    ],
    lotus: [
      [-0.22, -0.04, 1.12],
      [0.14, 0.18, 1.1],
      [0.18, -0.06, 1.06],
    ],
    ornaments: [
      ['lantern_stone', 0.22, -0.42],
      ['lantern_stone', -0.22, -0.42],
      ['lantern_stone', 0.24, 0.44],
      ['lantern_stone', -0.24, 0.52],
      ['stone_table', 0.54, 0.48, '赏枫石桌'],
      ['stone_table', -0.46, -0.46, '听雨石几'],
    ],
    tour: [[0.1, 0.8], [-0.36, 0.54], [-0.04, 0.08], [-0.52, 0.04], [0.0, -0.38], [0.48, -0.18]],
    sightlines: [
      ['枫华堂南望九曲枫桥', '对景', [0.0, 2.2, -0.4], [0.56, 3.0, -0.2], '枫华堂隔碧池九曲桥对望东山红枫与望枫亭。'],
      ['南门月洞框丹枫亭', '框景', [0.0, 1.65, 1.12], [0.1, 2.6, -0.3], '南墙月洞收纳九曲桥、满园红枫与枫华大厅。'],
      ['听雨轩东望望枫亭', '对景', [-0.58, 2.0, 0.04], [0.56, 3.0, -0.2], '听雨轩隔荷池九曲桥直望东崖红枫与望枫亭。'],
      ['红叶水榭望枫华堂', '对景', [-0.4, 2.1, 0.5], [0.0, 2.6, -0.58], '红叶水榭临波北眺九曲枫桥与枫华正堂。'],
    ],
    viewpoints: [
      { name: '九曲桥畔赏枫华', subtitle: '池畔览胜 · 丹枫映榭', description: '立于南岸荷池畔北望九曲枫桥、水波倒影、枫华正堂与东坡黄石望枫六角亭。', poeticQuote: '一池碧水映丹枫，九曲画桥通翠廊', cam: [-0.14, 2.2, 0.56], look: [0.16, 2.55, -0.28], mode: 'viewpoint' },
      { name: '枫华堂阶瞰九曲桥', subtitle: '主厅近景 · 丹枫映波', description: '立于枫华堂南阶俯视九曲枫桥穿荷破波与红叶水榭倒影。', poeticQuote: '一池碧水映丹枫，九曲画桥通翠廊', cam: [0.16, 2.2, -0.36], look: [-0.1, 1.8, 0.24], mode: 'viewpoint' },
      { name: '西廊枫叶窗框亭', subtitle: '秋叶框景', description: '由南门月洞框取满池红枫九曲桥与枫华堂。', cam: [0.0, 1.65, 1.14], look: [0.0, 2.4, -0.35], mode: 'framing' },
      { name: '望枫亭巅瞰红霞', subtitle: '登亭全景', description: '登东山望枫亭俯览全园丹枫碧水与东西连绵回廊。', cam: [0.74, 7.4, -0.6], look: [-0.1, 1.8, 0.15], mode: 'viewpoint' },
    ],
  },

  // 9. 先蚕祠花园 — 蚕花古戏台 courtyard_hall, SE long curved pond & silk stele galleries
  'xiancanci-huayuan': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'vermilion',
    lattice: 'swastika',
    rockery: '太湖石',
    gatePlaque: '先蚕祠',
    mounds: [[0.58, -0.44, 0.24, 0.22, 0.14]],
    waters: [['e', 0.42, 0.16, 0.3, 0.44, 0.14]],
    dryPatches: [
      ['moss', 0.52, -0.4, 0.28, 0.26],
      ['moss', 0.22, 0.56, 0.24, 0.22],
      ['moss', -0.68, -0.58, 0.22, 0.22],
    ],
    structs: [
      ['hall_main', -0.46, -0.58, 0, '嫘祖正殿', '衣被天下', { scale: 1.02, variant: 'courtyard_hall' }],
      ['pavilion_square', -0.46, 0.42, 180, '蚕花古戏台', '蚕花古戏', { scale: 1.06 }],
      ['study', 0.42, -0.54, 0, '蚕香花厅', '蚕香花厅', { scale: 0.94, timber: 'chestnut' }],
      ['pavilion_half', 0.74, 0.22, -90, '听桑半亭', '绸都遗韵', { scale: 0.88, timber: 'chestnut' }],
      ['waterside_lounge', 0.22, 0.54, 155, '织锦水轩', '机杼春深', { scale: 0.88, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_moon', -0.02, 0.04, 90, '祠园月洞门', '蚕香', 0.96],
      ['wall_lattice', -0.02, -0.48, 90, '丝业碑廊墙', undefined, 0.95],
      ['wall_lattice', -0.02, 0.56, 90, '东园花墙', undefined, 0.95],
      ['bridge_arch', 0.42, 0.18, 12, '东园曲池桥', undefined, 0.88, 'chestnut'],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 3, name: '西祠看廊', scale: 0.92 },
      { anchor: 'ne', runX: 1, runZ: 2, name: '丝业碑廊', timber: 'chestnut', scale: 0.92 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.58, -0.34, 1.12, undefined, '东园太湖峰'],
      ['rock_cave', 0.56, 0.58, 1.0, undefined, '蚕园石洞'],
      ['rock_scatter', 0.62, 0.42, 0.94],
      ['rock_taihu_peak', 0.18, -0.34, 0.98],
      ['rock_scatter', -0.22, 0.08, 0.9],
    ],
    flora: [
      ['tree_osmanthus', 0.2, -0.68, 1.14, '千年古桑桂'],
      ['tree_osmanthus', -0.24, -0.66, 1.12, '正殿金桂'],
      ['tree_maple', -0.72, -0.62, 1.16, '百年古银杏'],
      ['tree_maple', -0.7, 0.62, 1.14],
      ['bamboo_grove', 0.74, -0.66, 1.14],
      ['bamboo_grove', 0.24, 0.72, 1.12, '蚕园翠竹'],
      ['bamboo_grove', 0.74, 0.58, 1.12],
      ['tree_plum', 0.68, 0.68, 1.1, '紫薇古梅'],
      ['tree_plum', 0.58, -0.68, 1.08],
      ['tree_willow', 0.16, 0.3, 1.1],
      ['tree_pine', -0.22, 0.68, 1.12],
      ['tree_magnolia', -0.68, 0.22, 1.1],
      ['plant_banana', 0.14, -0.2, 1.02],
    ],
    lotus: [
      [0.42, -0.1, 1.04],
      [0.44, 0.44, 1.04],
    ],
    ornaments: [
      ['lantern_stone', -0.46, -0.14],
      ['lantern_stone', -0.46, 0.62],
      ['lantern_stone', 0.24, 0.02],
      ['lantern_stone', 0.54, -0.14],
      ['stone_table', 0.22, -0.42, '蚕香石桌'],
      ['stone_table', -0.22, 0.36, '戏场石凳'],
    ],
    tour: [[-0.46, 0.78], [-0.46, 0.12], [-0.46, -0.28], [-0.02, 0.04], [0.42, 0.18], [0.42, -0.36]],
    sightlines: [
      ['祠园月洞框戏台东园', '框景', [0.24, 1.65, 0.04], [-0.46, 3.0, 0.36], '自东园穿月洞西望清代蚕花古戏台飞檐。'],
      ['古戏台对望嫘祖正殿', '对景', [-0.46, 2.6, 0.36], [-0.46, 2.8, -0.52], '西轴戏台广场与嫘祖正殿严整对峙。'],
      ['蚕香花厅望东南长池', '对景', [0.42, 2.2, -0.4], [0.42, 2.0, 0.38], '蚕香花厅南览东园长曲池与听桑半亭。'],
      ['东园石桥映蚕香花厅', '对景', [0.22, 1.9, 0.46], [0.42, 2.2, -0.54], '自东南曲池望青石拱桥映波与北岸蚕香花厅。'],
    ],
    viewpoints: [
      { name: '古戏台前仰藻井', subtitle: '戏台礼景 · 砖雕院落', description: '立于先蚕祠开阔青石庭院南望朱漆蚕花古戏台完整飞檐、砖雕月门与西侧看廊。', poeticQuote: '机杼声中千家锦，池亭影里一园春', cam: [-0.28, 2.35, -0.32], look: [-0.46, 2.8, 0.42], mode: 'viewpoint' },
      { name: '蚕香花厅俯曲池', subtitle: '园芯静赏', description: '立于蚕香花厅前廊俯赏东南长曲池、拱桥与湖石峰。', cam: [0.24, 2.6, -0.34], look: [0.48, 1.8, 0.25], mode: 'viewpoint' },
      { name: '东园月洞框戏台', subtitle: '祠园框景', description: '透过南门月洞框望东园长池与西侧蚕花古戏台。', cam: [0.0, 1.65, 1.14], look: [-0.25, 2.6, 0.1], mode: 'framing' },
      { name: '曲池石桥赏蚕香', subtitle: '石桥近景 · 东园全景', description: '自东北高角俯览东园曲池拱桥、织锦水轩与西路先蚕祠戏场。', poeticQuote: '机杼声中千家锦，池亭影里一园春', cam: [0.74, 7.2, -0.68], look: [-0.12, 2.2, 0.12], mode: 'viewpoint' },
    ],
  },

  // 10. 珍珠塔园 — 陈御史第 + 侍御古坊 courtyard_hall, west embroidery tower + east waterfall & dual couplets
  'zhenzhuta-yuan': {
    gridSize: 28,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '侍御第',
    mounds: [[0.58, 0.18, 0.26, 0.34, 0.15]],
    waters: [
      ['e', 0.24, 0.04, 0.34, 0.44, 0.13],
      ['c', [[0.64, 0.1], [0.5, 0.05], [0.36, 0.02]], 0.07],
    ],
    dryPatches: [['moss', 0.56, 0.48, 0.24, 0.24]],
    structs: [
      ['hall_mandarin', -0.48, 0.5, 180, '陈御史第', '陈御史第', { scale: 1.04, variant: 'courtyard_hall', timber: 'nanmu', coupletUpper: '风宪千秋留御史', coupletLower: '佳话百代唱珍珠' }],
      ['hall_main', -0.48, -0.04, 180, '陈氏宗祠', '侍御古风', { scale: 0.98, variant: 'courtyard_hall' }],
      ['tower', -0.14, -0.04, 90, '翠娥绣楼', '翠娥绣楼', { scale: 0.98 }],
      ['tower', 0.26, -0.58, 0, '浮翠阁', '浮翠阁', { scale: 1.06 }],
      ['pavilion_hex', 0.6, 0.2, -65, '待月亭', '待月亭', { scale: 0.96, yOff: 0.78 }],
      ['pavilion_square', 0.36, 0.62, 180, '赠塔亭', '赠塔佳话', { scale: 0.92 }],
      ['study', -0.48, -0.56, 0, '方卿读书轩', '浮翠清风', { scale: 0.92, coupletUpper: '待月亭前池水静', coupletLower: '浮翠阁畔竹风清' }],
    ],
    passages: [
      ['gate_moon', -0.48, 0.26, 0, '侍御古坊', '侍御第', 0.98],
      ['bridge_zigzag', 0.2, 0.08, 12, '赠塔朱栏曲桥', undefined, 0.98, 'vermilion'],
      ['stepping_stones', 0.44, -0.14, 45, '飞瀑汀步', undefined, 0.88],
      ['gate_begonia', -0.06, 0.46, 90, '绣楼花门', '珍珠塔', 0.94],
      ['wall_lattice', -0.06, -0.44, 90, '宅园花窗墙', undefined, 0.96],
    ],
    corridorChains: [
      { anchor: 'ne', runX: 2, runZ: 3, name: '浮翠长廊', scale: 0.96 },
      { anchor: 'sw', runX: 1, runZ: 3, name: '御史西备廊', scale: 0.96 },
      { anchor: 'se', runX: 2, runZ: 1, name: '赠塔南廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_cave', 0.6, -0.06, 1.12, undefined, '飞瀑石洞'],
      ['rock_taihu_peak', 0.44, 0.4, 1.14, undefined, '待月太湖峰'],
      ['rock_yellow_hill', 0.56, -0.3, 1.06],
      ['rock_scatter', 0.04, -0.34, 0.98],
      ['rock_taihu_peak', -0.24, 0.58, 0.98],
      ['rock_scatter', -0.24, -0.58, 0.94],
    ],
    flora: [
      ['tree_magnolia', -0.26, 0.34, 1.12, '绣楼古紫藤'],
      ['tree_magnolia', -0.22, 0.68, 1.12, '御史玉兰'],
      ['tree_osmanthus', -0.74, -0.56, 1.18, '御史百年桂'],
      ['tree_osmanthus', 0.44, -0.66, 1.16, '浮翠金桂'],
      ['tree_maple', 0.68, -0.64, 1.18, '浮翠红枫'],
      ['tree_maple', -0.74, 0.28, 1.14],
      ['tree_plum', 0.66, 0.64, 1.14],
      ['tree_plum', 0.02, -0.66, 1.12],
      ['tree_pine', -0.74, 0.6, 1.18],
      ['tree_pine', 0.68, -0.44, 1.16],
      ['tree_willow', -0.06, -0.44, 0.98],
      ['tree_willow', 0.54, 0.48, 1.1],
      ['bamboo_grove', -0.24, -0.68, 1.16],
      ['bamboo_grove', 0.76, 0.38, 1.14],
      ['bamboo_grove', -0.76, -0.22, 1.14],
      ['plant_banana', -0.22, 0.24, 1.04],
      ['plant_banana', 0.38, 0.62, 1.02],
    ],
    lotus: [
      [0.14, -0.18, 1.14],
      [0.32, 0.28, 1.12],
      [0.14, 0.28, 1.08],
      [0.34, -0.16, 1.08],
    ],
    ornaments: [
      ['lantern_stone', -0.48, 0.72],
      ['lantern_stone', 0.04, 0.54],
      ['lantern_stone', 0.1, -0.42],
      ['lantern_stone', 0.42, -0.42],
      ['lantern_stone', -0.48, -0.3],
      ['stone_table', 0.54, 0.56, '待月石桌'],
      ['stone_table', -0.26, -0.32, '绣楼石几'],
    ],
    tour: [[-0.48, 0.8], [-0.48, 0.26], [-0.48, -0.26], [-0.06, 0.46], [0.2, 0.08], [0.26, -0.38], [0.58, 0.28]],
    sightlines: [
      ['浮翠阁南望待月亭', '对景', [0.26, 4.2, -0.58], [0.22, 2.2, 0.58], '浮翠高阁隔荷池曲桥南望赠塔亭与东岸飞瀑。'],
      ['绣楼西岸对东山飞瀑', '对景', [-0.14, 3.2, -0.04], [0.6, 2.6, -0.06], '翠娥绣楼东望荷湖与东假山跌瀑漱玉。'],
      ['南门框陈御史第古坊', '框景', [0.0, 1.65, 1.12], [0.16, 2.8, -0.1], '南月门框出绣楼、赠塔曲桥与浮翠阁。'],
      ['侍御古坊纵览御史轴', '对景', [-0.48, 2.2, 0.72], [-0.48, 2.8, -0.56], '自陈御史第正轴北望侍御古坊、宗祠与方卿书轩。'],
    ],
    viewpoints: [
      { name: '赠塔曲桥赏飞瀑', subtitle: '临池旷览 · 朱桥浮翠', description: '立于东园南岸开阔水畔北望碧波荷湖、朱栏赠塔曲桥、东崖待月亭与浮翠高阁全姿。', poeticQuote: '待月亭前池水静，浮翠阁畔竹风清', cam: [0.16, 2.35, 0.48], look: [0.36, 2.95, -0.32], mode: 'viewpoint' },
      { name: '御史正轴仰明代坊', subtitle: '古宅仪景', description: '立于西路陈御史第天井仰观侍御古坊、楠木大厅与翠娥绣楼。', poeticQuote: '风宪千秋留御史，佳话百代唱珍珠', cam: [-0.48, 2.4, 0.74], look: [-0.42, 2.8, -0.18], mode: 'viewpoint' },
      { name: '浮翠阁窗框待月亭', subtitle: '高阁框景', description: '自南门月洞框望赠塔亭、曲桥与浮翠阁。', cam: [0.0, 1.65, 1.14], look: [0.15, 2.4, -0.25], mode: 'framing' },
      { name: '侍御古坊瞻明构', subtitle: '高阁全景', description: '高处俯瞰西路陈御史第、连绵廊院与东路珍珠塔水园。', cam: [0.74, 8.8, -0.7], look: [-0.15, 2.2, 0.12], mode: 'viewpoint' },
    ],
  },

  // 11. 环翠山庄 — 环翠堂, waterside low Taihu terrace, Dayegang waterfront & dual connected galleries
  'huancui-shanzhuang': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    openSide: 'south',
    skipWaterWalls: true,
    gateSide: 'north',
    gatePlaque: '环翠山庄',
    mounds: [[-0.54, -0.18, 0.24, 0.26, 0.14]],
    waters: [
      ['r', 0.78, 0.0, 1.0, 1.0],
      ['e', 0.02, 0.12, 0.44, 0.34, 0.12],
    ],
    dryPatches: [
      ['moss', -0.58, -0.46, 0.26, 0.24],
      ['paving', 0.54, -0.5, 0.24, 0.22],
    ],
    dryRects: [['paving', 0.76, 0.42, 0.9, 0.66]],
    structs: [
      ['tower', 0.0, -0.56, 0, '环翠水阁楼', '环翠堂', { scale: 0.98 }],
      ['pavilion_hex', -0.56, -0.18, 45, '翠微六角亭', '翠微亭', { scale: 0.92, yOff: 0.62 }],
      ['waterside_lounge', 0.24, 0.66, 180, '枕港水榭', '枕港水榭', { scale: 0.96 }],
      ['pavilion_half', 0.74, -0.06, -90, '听水半亭', '听水轩', { scale: 0.88 }],
      ['study', 0.56, -0.52, -35, '松竹书轩', '枕港清韵', { scale: 0.88 }],
    ],
    passages: [
      ['bridge_zigzag', 0.02, 0.12, 15, '贴水九曲桥', undefined, 0.94],
      ['gate_begonia', -0.30, -0.38, 0, '环翠花门', '环翠', 0.92],
      ['wall_lattice', 0.34, -0.46, 90, '东庭冰纹墙', undefined, 0.9],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '北竹折廊', scale: 0.92 },
      { anchor: 'ne', runX: 1, runZ: 3, name: '东岸贴水廊', scale: 0.92 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.46, -0.14, 1.12, undefined, '东岸黄石叠崖'],
      ['rock_taihu_peak', -0.46, 0.26, 1.06, undefined, '西岸太湖峰'],
      ['rock_scatter', -0.34, 0.38, 0.94, undefined, '贴水太湖石矶'],
      ['rock_yellow_hill', 0.48, 0.34, 1.02, undefined, '枕港黄石矶'],
      ['rock_scatter', -0.46, -0.62, 0.92],
    ],
    flora: [
      ['tree_pine', -0.54, -0.52, 1.16, '百年罗汉松'],
      ['tree_pine', 0.32, -0.68, 1.14],
      ['tree_willow', -0.68, 0.62, 1.12, '大叶港垂柳'],
      ['tree_willow', 0.58, 0.66, 1.12, '东堤垂柳'],
      ['tree_willow', 0.64, 0.48, 1.08],
      ['bamboo_grove', -0.74, 0.52, 1.14, '听水修竹'],
      ['bamboo_grove', 0.74, -0.64, 1.14],
      ['bamboo_grove', -0.74, -0.64, 1.12],
      ['plant_banana', 0.4, -0.48, 1.05],
      ['plant_banana', -0.44, 0.42, 1.02],
      ['tree_maple', 0.68, -0.36, 1.14],
      ['tree_maple', -0.44, 0.04, 1.12, '环翠霜枫'],
      ['tree_plum', -0.58, -0.68, 1.1],
      ['tree_plum', 0.42, 0.44, 1.08, '水榭红梅'],
      ['tree_osmanthus', 0.66, 0.44, 1.12],
    ],
    lotus: [
      [-0.18, 0.04, 1.06],
      [0.24, 0.2, 1.06],
      [-0.14, 0.84, 1.08],
    ],
    ornaments: [
      ['lantern_stone', -0.26, -0.20],
      ['lantern_stone', 0.26, -0.34],
      ['lantern_stone', -0.16, 0.56],
      ['lantern_stone', 0.36, 0.56],
      ['stone_table', 0.52, -0.26, '东轩石桌'],
      ['stone_table', -0.56, 0.46, '听水石几'],
    ],
    tour: [[0, -0.78], [0.0, -0.36], [-0.4, 0.2], [0.02, 0.12], [0.5, 0.28], [0.12, 0.66]],
    sightlines: [
      ['环翠堂南望大叶港', '借景', [0.0, 2.2, -0.36], [0.12, 2.2, 0.66], '环翠堂南窗直越贴水曲池，望见枕港水榭与大叶港烟波。'],
      ['北门月洞框贴水池', '框景', [0.0, 1.65, -1.12], [0.0, 2.0, 0.28], '北月门框出环翠堂檐角与贴水碧波。'],
      ['听水轩东望翠微亭', '对景', [-0.42, 2.0, 0.22], [0.74, 2.2, -0.06], '贴水听水轩低栏隔池对望东侧翠微半亭。'],
      ['贴水曲桥望环翠堂', '对景', [0.22, 1.85, 0.34], [0.0, 2.4, -0.56], '贴水低角北眺九曲桥、低石矶与环翠主堂。'],
    ],
    viewpoints: [
      { name: '九曲贴水桥近览', subtitle: '贴水全景 · 黄石双亭', description: '立于南岸开阔池畔越贴水九曲桥北望清池黄石叠崖、二层环翠水阁楼与翠微六角亭。', poeticQuote: '一港清流环翠色，半园明月映花窗', cam: [-0.34, 2.25, 0.56], look: [0.06, 2.65, -0.28], mode: 'viewpoint' },
      { name: '听水轩栏观湖峰', subtitle: '低栏临波', description: '立于枕港水榭回望贴水曲桥与西侧翠微六角亭。', cam: [0.34, 2.6, 0.72], look: [-0.15, 2.0, -0.15], mode: 'viewpoint' },
      { name: '环翠窗框贴水榭', subtitle: '贴水框景', description: '自环翠花门南望荷池九曲桥、霜枫红梅与大叶港枕港水榭。', cam: [-0.30, 1.48, -0.51], look: [-0.08, 2.0, 0.56], mode: 'framing' },
      { name: '枕港水榭望游船', subtitle: '水乡全景', description: '高视角俯览环翠堂、东西连廊、曲池与大叶港水面。', cam: [-0.74, 7.4, 0.72], look: [0.1, 1.8, -0.1], mode: 'viewpoint' },
    ],
  },

  // 12. 明轩实样 — Met Astor Court (仿网师园殿春簃) exact nanmu court + continuous corridors & four-quadrant parity
  'mingxuan-shiyang': {
    gridSize: 20,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'ice_crack',
    rockery: '太湖石',
    gateSide: 'south',
    gatePlaque: '探幽',
    mounds: [[0.54, -0.16, 0.2, 0.22, 0.1]],
    waters: [['r', 0.18, 0.52, 0.56, 0.82]],
    dryPatches: [
      ['moss', -0.44, -0.06, 0.3, 0.4],
      ['moss', 0.52, -0.48, 0.26, 0.22],
      ['moss', 0.54, 0.54, 0.24, 0.2],
    ],
    structs: [
      ['hall_main', -0.08, -0.58, 0, '明轩主厅', '明轩', { scale: 0.96, roof: 'juanpeng' }],
      ['pavilion_half', 0.74, -0.12, -90, '冷泉亭', '冷泉', { scale: 0.88 }],
      ['pavilion_half', -0.58, 0.66, 180, '竹影半亭', '殿春遗韵', { scale: 0.84 }],
      ['pavilion_half', 0.58, 0.66, 180, '听蕉半亭', '明韵清风', { scale: 0.84 }],
    ],
    passages: [
      ['stepping_stones', 0.36, 0.08, 0, '冷泉汀步', undefined, 0.84],
      ['wall_lattice', -0.58, 0.28, 90, '明式冰裂花墙', undefined, 0.86, 'nanmu'],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '西壁漏窗曲廊', timber: 'nanmu', scale: 0.84 },
      { anchor: 'ne', runX: 1, runZ: 1, name: '冷泉转折廊', timber: 'nanmu', scale: 0.82 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.48, -0.26, 1.08, undefined, '冷泉太湖主峰'],
      ['rock_taihu_peak', 0.44, 0.34, 0.94, undefined, '东庭石笋'],
      ['rock_scatter', -0.34, 0.18, 0.88, undefined, '蕉竹庭湖石'],
      ['rock_scatter', 0.24, -0.48, 0.86, undefined, '北隅苔石'],
    ],
    flora: [
      ['bamboo_grove', -0.48, -0.16, 1.08, '明轩竹院修竹'],
      ['bamboo_grove', -0.44, 0.48, 1.04, '凤尾竹丛'],
      ['bamboo_grove', 0.72, 0.44, 1.04],
      ['plant_banana', -0.28, -0.34, 1.08, '听雨芭蕉'],
      ['plant_banana', 0.44, 0.36, 1.12, '冷泉广叶芭蕉'],
      ['plant_banana', 0.52, 0.46, 1.04, '南庭芭蕉'],
      ['tree_maple', 0.62, -0.58, 1.04, '墙隅红枫'],
      ['tree_maple', -0.56, 0.22, 1.02],
      ['tree_plum', 0.64, 0.48, 1.02, '老桩古梅'],
      ['tree_osmanthus', -0.64, -0.62, 1.04],
      ['tree_pine', 0.26, -0.7, 1.04, '殿春苍松'],
    ],
    lotus: [
      [0.42, -0.08, 0.9],
      [0.36, 0.16, 0.88],
    ],
    ornaments: [
      ['lantern_stone', -0.22, 0.46],
      ['lantern_stone', 0.22, 0.46],
      ['lantern_stone', -0.24, -0.42],
      ['stone_table', 0.0, 0.14, '明式石几'],
      ['stone_table', -0.46, -0.38, '竹院棋几'],
    ],
    tour: [[0.14, 0.74], [-0.46, 0.46], [-0.54, -0.22], [-0.08, -0.36], [0.22, 0.08], [0.54, 0.44]],
    sightlines: [
      ['探幽月门框冷泉太湖峰', '框景', [0.0, 1.65, 1.14], [0.36, 2.2, -0.34], '透过南墙探幽月洞门，冷泉池、太湖峰与明轩楠木檐角恰好成画。'],
      ['明轩南望冷泉花街庭', '对景', [-0.08, 2.0, -0.42], [0.42, 2.0, 0.16], '明轩楠木长窗平览鹅卵石中庭与东侧冷泉半亭。'],
      ['西廊漏窗透修竹芭蕉', '漏景', [-0.74, 1.9, 0.08], [0.48, 2.2, -0.26], '西廊明式漏窗借竹影望向冷泉主峰。'],
      ['冷泉半亭西瞻明轩楠木', '对景', [0.62, 2.0, -0.12], [-0.08, 2.2, -0.58], '冷泉半亭隔方池斜观明轩卷棚楠木檐口与修竹。'],
    ],
    viewpoints: [
      { name: '冷泉方池太湖峰近观', subtitle: '明庭全景 · 殿春遗韵', description: '立于园内南庭开阔鹅卵石花街平望楠木明轩卷棚、冷泉半亭、翠叶芭蕉与冷泉太湖主峰。', poeticQuote: '一庭明韵通寰宇，半壁清泉续殿春', cam: [-0.14, 2.05, 0.46], look: [0.22, 2.25, -0.26], mode: 'viewpoint' },
      { name: '明轩楠木窗览全庭', subtitle: '明斋雅望', description: '步入明轩前庭俯览冷泉方池、花街铺地、竹院与曲廊。', cam: [-0.22, 2.4, -0.34], look: [0.22, 1.8, 0.25], mode: 'viewpoint' },
      { name: '探幽月洞框冷泉', subtitle: '国礼框景', description: '自探幽月洞门框望冷泉方池、太湖孤峰与楠木明轩。', cam: [0.0, 1.65, 1.15], look: [0.1, 2.1, -0.35], mode: 'framing' },
      { name: '西廊漏窗观瘦石', subtitle: '庭院全景', description: '高角俯览明轩460平米殿春簃实样完整规制。', cam: [-0.72, 5.6, 0.72], look: [0.1, 1.8, -0.1], mode: 'viewpoint' },
    ],
  },

  // 13. 万景山庄 — Tiger Hill penjing terraces, 盆景精品展厅 + 清赏轩, 3 continuous penjing galleries
  'wanjing-shanzhuang': {
    gridSize: 30,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'octagonal',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '万景山庄',
    mounds: [
      [-0.45, -0.52, 0.36, 0.24, 0.14],
      [0.45, -0.5, 0.32, 0.22, 0.14],
    ],
    waters: [
      ['e', -0.22, -0.34, 0.28, 0.24, 0.13],
      ['c', [[-0.58, -0.28], [-0.22, -0.32], [0.18, -0.18], [0.32, 0.12]], 0.08],
    ],
    dryPatches: [
      ['moss', -0.56, 0.36, 0.26, 0.28],
      ['moss', 0.56, 0.38, 0.26, 0.28],
    ],
    structs: [
      ['hall_mandarin', 0.46, 0.38, 180, '盆景精品展厅', '缩地成寸', { scale: 1.04 }],
      ['study', -0.54, 0.48, 90, '清赏轩', '清赏轩', { scale: 0.94 }],
      ['pavilion_hex', -0.24, -0.58, 0, '望塔水亭', '望塔亭', { scale: 0.98, yOff: 0.64 }],
      ['tower', 0.52, -0.52, -35, '云片楼', '古桩云片', { scale: 0.98, yOff: 0.58 }],
      ['study', -0.56, -0.02, 90, '松梅雅室', '苏派盆艺', { scale: 0.9 }],
    ],
    passages: [
      ['bridge_arch', -0.02, -0.26, 32, '虎丘溪涧石桥', undefined, 0.96],
      ['stepping_stones', 0.24, -0.04, 15, '水旱盆景汀步', undefined, 0.88],
      ['gate_begonia', 0.44, -0.02, 0, '瓶形门洞', '一盆一画', 0.96],
      ['wall_lattice', 0.58, 0.16, 0, '云墙展院隔墙', undefined, 0.94],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 2, runZ: 2, name: '百景粉墙西廊', scale: 0.96 },
      { anchor: 'se', runX: 2, runZ: 2, name: '东展院花廊', scale: 0.96 },
      { anchor: 'nw', runX: 1, runZ: 2, name: '西院云墙曲廊', scale: 0.94 },
      { anchor: 'ne', runX: 1, runZ: 2, name: '北坡盆景廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_taihu_peak', -0.52, -0.54, 0.94, undefined, '镇庄太湖峰'],
      ['rock_taihu_peak', 0.24, 0.66, 0.86, undefined, '展院英石峰'],
      ['rock_scatter', -0.24, 0.14, 0.96, undefined, '水旱石几座'],
      ['rock_yellow_hill', 0.44, -0.24, 1.02, undefined, '溪畔假山'],
      ['rock_taihu_peak', -0.26, 0.54, 0.88, undefined, '清赏奇石'],
      ['rock_scatter', 0.18, -0.54, 0.94],
    ],
    flora: [
      ['tree_pine', -0.72, -0.32, 1.14, '六百年古真柏'],
      ['tree_pine', 0.68, -0.6, 1.16, '苏派古黑松'],
      ['tree_pine', -0.26, 0.68, 0.86, '迎客松盆桩'],
      ['tree_pine', 0.22, -0.7, 1.12],
      ['tree_pine', -0.14, 0.48, 0.82, '庭院松桩盆景'],
      ['tree_maple', -0.66, 0.14, 1.12, '三角枫古桩'],
      ['tree_maple', 0.68, 0.18, 1.12, '红枫古桩'],
      ['tree_maple', -0.62, -0.32, 1.1],
      ['tree_plum', -0.34, 0.68, 1.08, '古雀梅梅桩'],
      ['tree_plum', 0.66, 0.64, 1.08, '朱砂梅桩'],
      ['tree_plum', 0.34, 0.68, 1.06],
      ['bamboo_grove', 0.36, -0.7, 1.12],
      ['bamboo_grove', -0.76, -0.44, 1.1],
      ['bamboo_grove', 0.76, -0.14, 1.1],
      ['tree_osmanthus', -0.74, 0.62, 1.1],
      ['tree_osmanthus', 0.68, -0.36, 1.1],
      ['tree_willow', 0.24, -0.44, 1.04],
      ['plant_banana', -0.28, 0.32, 1.02],
      ['plant_banana', 0.32, 0.14, 1.0],
    ],
    lotus: [
      [-0.28, -0.34, 1.06],
      [0.24, 0.08, 0.98],
      [-0.4, -0.3, 1.02],
    ],
    ornaments: [
      ['stone_table', -0.18, 0.42, '盆景石几座'],
      ['stone_table', 0.24, 0.14, '古桩石座'],
      ['stone_table', -0.32, -0.14, '水旱盆台'],
      ['stone_table', 0.44, 0.08, '展院石座'],
      ['lantern_stone', -0.14, 0.6],
      ['lantern_stone', 0.14, 0.6],
      ['lantern_stone', -0.14, -0.46],
      ['lantern_stone', 0.28, -0.38],
    ],
    tour: [[0, 0.82], [-0.4, 0.52], [-0.46, 0.14], [0.04, 0.26], [0.46, 0.24], [0.24, -0.04], [-0.02, -0.26], [-0.24, -0.48]],
    sightlines: [
      ['瓶门框松望虎丘塔', '框景', [0.04, 1.7, 0.52], [-0.24, 3.2, -0.58], '穿瓶形花门框见水旱盆景石桥与北坡望塔亭。'],
      ['百景长廊望盆景展厅', '对景', [-0.48, 2.2, 0.38], [0.46, 2.4, 0.38], '清赏轩与盆景精品展厅隔瓶门花墙呼应。'],
      ['望塔亭北借虎丘斜塔', '借景', [-0.24, 3.4, -0.58], [0.52, 4.2, -0.52], '北麓高亭俯瞰虎丘山麓溪桥与云片古松。'],
      ['溪涧石桥望云片楼', '对景', [-0.24, 1.95, -0.06], [0.52, 3.6, -0.52], '自虎丘溪涧石桥斜仰云片高楼与镇庄古松。'],
    ],
    viewpoints: [
      { name: '百景粉墙斜阳画壁', subtitle: '盆景借塔 · 虎丘斜塔', description: '立于东南盆景庭台西北望松桩盆景、溪涧拱桥、望塔水亭与天际云岩虎丘斜塔。', poeticQuote: '盆中缩尽三江景，庄外借来千载塔', cam: [0.16, 2.3, 0.50], look: [-0.48, 3.05, 0.02], mode: 'viewpoint' },
      { name: '虎丘溪桥赏云片楼', subtitle: '石桥近景 · 缩地成寸', description: '立于溪涧南畔平视青石单孔拱桥、水旱盆景与望塔水亭。', poeticQuote: '盆中缩尽三江景，庄外借来千载塔', cam: [-0.24, 2.0, -0.02], look: [0.16, 2.4, -0.44], mode: 'viewpoint' },
      { name: '瓶门框松借虎丘塔', subtitle: '大小框景', description: '由南门与院墙瓶门框出苏派盆景与北麓望塔亭。', cam: [0.0, 1.65, 1.14], look: [-0.08, 2.2, -0.28], mode: 'framing' },
      { name: '望塔水亭俯溪池', subtitle: '山麓静赏', description: '自北山高角俯览万景山庄溪涧石桥、百景展院与环廊。', cam: [-0.74, 8.4, -0.72], look: [0.1, 1.8, 0.2], mode: 'viewpoint' },
    ],
  },

  // 14. 西溪环翠 — 环翠阁, ecological Tiger Hill creek, bamboo sea & dual bank galleries
  'xixi-huancui': {
    gridSize: 32,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '西溪环翠',
    mounds: [
      [0.54, -0.2, 0.3, 0.52, 0.17],
      [-0.56, -0.48, 0.24, 0.24, 0.14],
    ],
    waters: [
      ['c', [[-0.08, -0.84], [-0.14, -0.35], [0.08, 0.08], [-0.04, 0.54], [0.04, 0.84]], 0.13],
      ['e', -0.02, 0.04, 0.22, 0.26, 0.14],
    ],
    dryPatches: [
      ['paving', -0.52, 0.16, 0.24, 0.28],
      ['paving', 0.46, -0.62, 0.22, 0.18],
    ],
    structs: [
      ['tower', -0.56, -0.46, 55, '环翠阁', '环翠阁', { scale: 1.06, yOff: 0.72 }],
      ['study', -0.58, 0.12, 85, '西溪草堂', '西溪草堂', { scale: 0.96 }],
      ['pavilion_square', 0.56, -0.34, -65, '采香亭', '采香亭', { scale: 0.98, yOff: 0.92 }],
      ['waterside_lounge', 0.4, 0.46, -135, '竹溪水榭', '竹溪清韵', { scale: 0.98 }],
      ['study', 0.48, -0.64, -20, '听篁书轩', '竹海清风', { scale: 0.92 }],
      ['pavilion_half', -0.78, 0.56, 90, '清溪半亭', '西溪野韵', { scale: 0.9 }],
    ],
    passages: [
      ['bridge_arch', 0.04, 0.06, 12, '石梁平桥', undefined, 1.04],
      ['stepping_stones', -0.06, 0.56, 10, '西溪野渡汀步', undefined, 0.96],
      ['gate_moon', -0.36, 0.58, 0, '竹溪月洞门', '环翠', 0.96],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 2, runZ: 3, name: '竹海长廊', scale: 0.98 },
      { anchor: 'se', runX: 2, runZ: 2, name: '南林折廊', scale: 0.96 },
      { anchor: 'ne', runX: 1, runZ: 2, name: '采香山廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.42, -0.02, 1.2, undefined, '东溪黄石崖'],
      ['rock_yellow_hill', 0.24, -0.56, 1.14],
      ['rock_scatter', -0.28, -0.26, 1.06],
      ['rock_scatter', -0.24, 0.42, 1.02],
      ['rock_yellow_hill', -0.32, -0.66, 1.06],
      ['rock_taihu_peak', 0.34, 0.22, 1.04],
    ],
    flora: [
      ['bamboo_grove', 0.72, 0.14, 1.24, '虎丘西溪毛竹海'],
      ['bamboo_grove', 0.72, -0.62, 1.22, '东麓早园竹'],
      ['bamboo_grove', -0.74, 0.36, 1.2, '修竹坡'],
      ['bamboo_grove', 0.74, 0.38, 1.2, '溪东竹林'],
      ['bamboo_grove', -0.76, -0.2, 1.18],
      ['tree_willow', -0.36, -0.26, 0.98, '西溪垂柳'],
      ['tree_willow', 0.24, 0.64, 0.98, '溪畔垂柳'],
      ['tree_willow', -0.22, -0.54, 1.04],
      ['tree_maple', 0.28, 0.68, 1.2, '枫香树'],
      ['tree_maple', -0.58, -0.7, 1.18, '北麓红枫'],
      ['tree_maple', 0.68, 0.64, 1.16],
      ['tree_plum', 0.42, 0.16, 1.14, '溪畔古梅'],
      ['tree_plum', -0.44, 0.68, 1.12],
      ['tree_pine', -0.34, -0.74, 1.24, '西溪苍松'],
      ['tree_pine', 0.28, -0.74, 1.2],
      ['tree_osmanthus', -0.68, -0.68, 1.16],
      ['tree_osmanthus', 0.68, -0.46, 1.14],
      ['plant_banana', -0.64, 0.44, 1.04],
      ['plant_banana', 0.56, 0.58, 1.04],
    ],
    lotus: [
      [-0.08, -0.26, 1.16],
      [-0.04, 0.34, 1.14],
      [-0.1, -0.56, 1.12],
      [0.02, 0.7, 1.1],
    ],
    ornaments: [
      ['lantern_stone', -0.32, 0.28],
      ['lantern_stone', -0.2, 0.66],
      ['lantern_stone', 0.24, 0.54],
      ['lantern_stone', -0.28, -0.12],
      ['lantern_stone', 0.3, -0.42],
      ['lantern_stone', 0.24, 0.04],
      ['stone_table', 0.44, -0.48, '竹海棋桌'],
      ['stone_table', -0.56, 0.44, '草堂石几'],
    ],
    tour: [[0.14, 0.8], [-0.36, 0.58], [-0.36, 0.18], [0.04, 0.06], [0.4, 0.46], [0.56, -0.34], [-0.48, -0.38]],
    sightlines: [
      ['西溪草堂隔溪望采香亭', '对景', [-0.48, 2.2, 0.22], [0.56, 3.2, -0.34], '西溪草堂东望石梁平桥、竹海与虎丘山坡采香亭。'],
      ['南门框西溪溪谷竹影', '框景', [0.0, 1.65, 1.14], [-0.04, 2.6, -0.25], '南月门框出蜿蜒西溪、石梁平桥与两侧翠竹黄石。'],
      ['环翠阁俯溪山斜塔', '借景', [-0.56, 4.8, -0.46], [0.56, 3.2, -0.34], '登环翠二层高阁纵览西溪清流与漫山竹海。'],
      ['竹溪水榭北瞻石梁桥', '对景', [0.4, 2.1, 0.46], [0.04, 2.0, 0.06], '竹溪水榭临溪北望石梁拱桥映波与环翠阁重檐。'],
    ],
    viewpoints: [
      { name: '石梁拱桥映竹海', subtitle: '溪谷借塔 · 虎丘斜塔', description: '立于西溪西南开阔水畔东北望石梁青石拱桥、黄石翠竹山坡、采香亭与天际云岩虎丘斜塔。', poeticQuote: '一溪碧水绕修竹，半塔斜阳入草堂', cam: [-0.44, 2.35, 0.42], look: [0.34, 3.15, -0.01], mode: 'viewpoint' },
      { name: '石梁平桥听溪韵', subtitle: '贴水野趣', description: '步至石梁平桥畔，垂柳竹海映照清溪黄石。', cam: [0.22, 2.4, 0.34], look: [-0.3, 2.2, -0.2], mode: 'viewpoint' },
      { name: '西溪草堂窗框斜塔', subtitle: '溪山框景', description: '自南月门框望西溪溪涧、石梁平桥与竹坡采香亭。', cam: [0.0, 1.65, 1.15], look: [0.02, 2.4, -0.2], mode: 'framing' },
      { name: '环翠阁俯三万翠波', subtitle: '登高远眺', description: '自环翠阁高处俯瞰三万平米西溪竹海、连绵游廊与蜿蜒溪流。', cam: [-0.36, 7.6, -0.22], look: [0.14, 2.2, 0.20], mode: 'viewpoint' },
    ],
  },

  // 15. 一榭园 — 清风长榭 spanning wetland lake, dual water corridors + continuous land galleries
  'yixie-yuan': {
    gridSize: 30,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '黄石',
    openSide: 'south',
    skipWaterWalls: true,
    gateSide: 'north',
    gatePlaque: '一榭园',
    mounds: [
      [-0.6, 0.44, 0.24, 0.26, 0.14],
      [0.62, 0.4, 0.24, 0.24, 0.14],
    ],
    waters: [['e', 0.0, 0.12, 0.72, 0.52, 0.12]],
    dryPatches: [
      ['paving', -0.34, 0.28, 0.18, 0.16],
      ['paving', 0.0, -0.62, 0.54, 0.14],
      ['paving', -0.64, -0.58, 0.22, 0.18],
      ['paving', 0.64, -0.56, 0.22, 0.18],
    ],
    structs: [
      ['waterside_lounge', 0.0, -0.44, 0, '清风长榭', '清风长榭', { scale: 1.16, timber: 'vermilion' }],
      ['tower', -0.34, 0.28, 28, '荷洲水阁楼', '荷洲水阁', { scale: 0.94 }],
      ['study', 0.62, -0.56, -35, '北麓听涛轩', '听涛轩', { scale: 0.96 }],
      ['pavilion_hex', -0.62, 0.44, 45, '虎丘观塔亭', '塔影卧波', { scale: 0.96, yOff: 0.68 }],
      ['study', -0.62, -0.56, 35, '芦风书轩', '湿地清风', { scale: 0.94 }],
      ['pavilion_half', 0.76, 0.08, -90, '映荷半亭', '十里荷风', { scale: 0.9, timber: 'vermilion' }],
    ],
    passages: [
      ['corridor_water', -0.36, -0.32, 14, '清风长榭·西翼水廊', '清风西翼', 1.04, 'vermilion'],
      ['corridor_water', 0.36, -0.32, -14, '清风长榭·东翼水廊', '清风东翼', 1.04, 'vermilion'],
      ['bridge_zigzag', 0.14, 0.36, 8, '荷洲九曲木桥', undefined, 1.04],
      ['bridge_arch', -0.26, -0.02, 10, '湿地青石桥', undefined, 0.96],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 2, runZ: 2, name: '北岸曲廊', scale: 0.96 },
      { anchor: 'ne', runX: 2, runZ: 2, name: '东坡赏荷廊', scale: 0.96 },
    ],
    rocks: [
      ['rock_yellow_hill', -0.66, 0.16, 1.14, undefined, '西湿地黄石岸'],
      ['rock_yellow_hill', 0.66, 0.34, 1.14, undefined, '东岸黄石坡'],
      ['rock_scatter', -0.42, 0.64, 1.06],
      ['rock_scatter', 0.44, 0.64, 1.04],
      ['rock_taihu_peak', 0.34, -0.62, 1.02],
      ['rock_scatter', -0.34, -0.62, 1.0],
    ],
    flora: [
      ['tree_willow', -0.7, -0.22, 1.24, '北岸垂柳'],
      ['tree_willow', 0.72, -0.14, 1.22, '湿地枫杨'],
      ['tree_willow', -0.44, 0.74, 1.22, '南堤垂柳'],
      ['tree_willow', 0.46, 0.74, 1.2, '东堤垂柳'],
      ['tree_maple', -0.72, -0.68, 1.22, '湿地水杉'],
      ['tree_maple', 0.72, 0.62, 1.2, '秋色乌桕'],
      ['tree_maple', 0.74, -0.66, 1.18, '北坡水杉'],
      ['tree_pine', -0.32, -0.72, 1.18],
      ['tree_pine', 0.32, -0.72, 1.18],
      ['bamboo_grove', -0.76, -0.02, 1.18],
      ['bamboo_grove', 0.76, -0.38, 1.16],
      ['bamboo_grove', -0.76, 0.68, 1.14],
      ['tree_plum', 0.72, -0.48, 1.12],
      ['tree_plum', -0.72, -0.44, 1.12],
      ['tree_osmanthus', -0.5, -0.7, 1.14],
      ['tree_osmanthus', 0.5, -0.7, 1.14],
      ['plant_banana', 0.46, -0.52, 1.04],
      ['plant_banana', -0.46, -0.52, 1.04],
    ],
    lotus: [
      [-0.26, 0.34, 1.26],
      [0.28, 0.28, 1.26],
      [0.24, -0.06, 1.22],
      [-0.22, -0.08, 1.2],
      [0.36, 0.52, 1.2],
      [-0.32, 0.56, 1.18],
    ],
    ornaments: [
      ['lantern_stone', -0.22, -0.58],
      ['lantern_stone', 0.22, -0.58],
      ['lantern_stone', -0.14, -0.72],
      ['lantern_stone', 0.14, -0.72],
      ['lantern_stone', -0.44, 0.42],
      ['lantern_stone', 0.48, 0.42],
      ['stone_table', 0.58, -0.34, '听涛石桌'],
      ['stone_table', -0.56, -0.36, '芦风石几'],
    ],
    tour: [[0, -0.78], [0.0, -0.44], [-0.36, -0.32], [-0.32, 0.14], [0.0, 0.14], [0.0, 0.48], [0.62, -0.56]],
    sightlines: [
      ['清风长榭南眺荷洲', '借景', [0.0, 2.4, -0.44], [0.0, 2.8, 0.48], '跨湖清风长榭正对湖心荷洲水阁、九曲桥与南侧虎丘真山。'],
      ['北门框清风长榭', '框景', [0.0, 1.65, -1.14], [0.0, 2.4, 0.14], '北月门框出清风长榭背脊与湖心碧波荷洲。'],
      ['听涛轩西望水杉湿地', '对景', [0.62, 2.2, -0.56], [-0.62, 3.0, 0.44], '听涛轩隔广阔湿地湖面望向西南黄石岸线与观塔亭。'],
      ['湿地石桥望清风双翼', '对景', [-0.32, 2.0, 0.38], [0.0, 2.4, -0.44], '自荷洲南畔仰望湿地青石拱桥与跨湖清风长榭双翼。'],
    ],
    viewpoints: [
      { name: '荷洲曲桥行画中', subtitle: '临湖借塔 · 朱榭荷荡', description: '立于清风长榭临湖水阶南望满湖翠荷、黄石驳岸、荷洲二层水阁、朱栏水廊与天际虎丘斜塔。', poeticQuote: '一榭清风涵塔影，半湖碧水送荷香', cam: [0.16, 2.35, -0.24], look: [0.03, 2.75, 0.68], mode: 'viewpoint' },
      { name: '湿地青石桥映荷洲', subtitle: '石桥近景 · 碧波荷香', description: '立于西南观塔亭下平视湿地青石单孔拱桥、荷洲水阁与清风长榭。', poeticQuote: '一榭清风涵塔影，半湖碧水送荷香', cam: [-0.46, 2.1, 0.54], look: [-0.08, 2.0, -0.12], mode: 'viewpoint' },
      { name: '清风长榭柱框虎丘', subtitle: '长榭框景', description: '自北墙月门框望清风长榭、湿地大湖与荷洲水阁。', cam: [0.0, 1.65, -1.15], look: [0.0, 2.2, 0.12], mode: 'framing' },
      { name: '听涛轩畔观水杉', subtitle: '湿地全景', description: '自东岸高处俯瞰2.8万平米湿地湖面、北岸连廊与清风长榭。', cam: [0.76, 8.4, -0.7], look: [-0.08, 1.8, 0.12], mode: 'viewpoint' },
    ],
  },

  // 16. 一枝园 — 听钟轩, Jiangfengzhou autumn-maple mirror pond & continuous canal-view galleries
  'yizhi-yuan': {
    gridSize: 24,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '一枝园',
    mounds: [[0.5, 0.48, 0.22, 0.2, 0.13]],
    waters: [['e', -0.02, 0.04, 0.42, 0.34, 0.12]],
    dryPatches: [
      ['paving', 0.0, -0.58, 0.4, 0.18],
      ['paving', -0.54, 0.56, 0.24, 0.2],
    ],
    structs: [
      ['study', 0.0, -0.56, 0, '听钟轩', '听钟轩', { scale: 1.0 }],
      ['pavilion_square', 0.5, 0.48, -135, '江枫水亭', '江枫亭', { scale: 0.94, yOff: 0.64 }],
      ['pavilion_half', -0.74, -0.08, 90, '客船半亭', '夜泊', { scale: 0.88 }],
      ['study', -0.54, 0.54, 145, '枫桥书轩', '霜天枫韵', { scale: 0.88 }],
      ['waterside_lounge', 0.54, -0.08, -90, '渔火水榭', '江枫渔火', { scale: 0.9 }],
    ],
    passages: [
      ['bridge_zigzag', -0.04, 0.06, 20, '江枫折桥', undefined, 0.94],
      ['gate_begonia', -0.44, -0.52, 45, '枫洲花门', '寒山清音', 0.92],
      ['wall_lattice', 0.38, -0.44, -45, '霜枫漏窗墙', undefined, 0.9],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '运河漏窗花廊', scale: 0.92 },
      { anchor: 'ne', runX: 1, runZ: 2, name: '东竹折廊', scale: 0.92 },
      { anchor: 'sw', runX: 1, runZ: 1, name: '客船南廊', scale: 0.9 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.44, 0.22, 1.08, undefined, '江枫太湖峰'],
      ['rock_scatter', -0.44, -0.34, 0.96],
      ['rock_yellow_hill', 0.48, -0.32, 0.98],
      ['rock_taihu_peak', -0.32, 0.48, 0.98],
      ['rock_scatter', 0.16, 0.56, 0.92],
    ],
    flora: [
      ['tree_maple', -0.56, -0.56, 1.2, '江枫古红枫'],
      ['tree_maple', 0.62, 0.14, 1.18, '鸡爪槭红枫'],
      ['tree_maple', -0.46, 0.64, 1.18, '映波丹枫'],
      ['tree_maple', 0.36, -0.64, 1.16, '霜叶枫香'],
      ['tree_maple', -0.68, 0.22, 1.14, '西洲红枫'],
      ['tree_willow', -0.24, 0.64, 1.06, '运河垂柳'],
      ['tree_willow', -0.58, 0.22, 1.06],
      ['bamboo_grove', 0.72, -0.32, 1.14],
      ['bamboo_grove', -0.74, -0.36, 1.12],
      ['tree_plum', -0.66, -0.34, 1.08],
      ['tree_pine', 0.24, -0.7, 1.14],
      ['tree_osmanthus', 0.32, 0.72, 1.1],
      ['plant_banana', -0.22, -0.56, 1.02],
    ],
    lotus: [
      [-0.22, -0.06, 1.04],
      [0.18, 0.16, 1.04],
      [-0.14, 0.2, 0.98],
    ],
    ornaments: [
      ['lantern_stone', -0.22, -0.4],
      ['lantern_stone', 0.22, -0.4],
      ['lantern_stone', -0.2, 0.56],
      ['lantern_stone', 0.26, 0.44],
      ['stone_table', 0.34, -0.48, '听钟石几'],
      ['stone_table', -0.46, 0.36, '江枫棋桌'],
    ],
    tour: [[0, 0.78], [-0.42, 0.42], [-0.04, 0.06], [0.4, 0.42], [0.0, -0.38]],
    sightlines: [
      ['听钟轩望江枫水亭', '对景', [0.0, 2.2, -0.4], [0.5, 2.8, 0.48], '听钟轩隔清晰镜池望向丹枫环抱的江枫水亭与寒山塔影。'],
      ['南门框枫池听钟轩', '框景', [0.0, 1.65, 1.14], [0.0, 2.2, -0.4], '南墙圆门框收明镜荷池、折桥与听钟轩。'],
      ['运河花廊漏望丹枫', '漏景', [-0.72, 2.0, 0.34], [0.44, 2.4, 0.22], '西廊漏窗透望秋枫太湖石峰。'],
      ['渔火水榭望折桥秋波', '对景', [0.46, 2.0, -0.08], [-0.54, 2.2, 0.54], '渔火水榭临池斜望江枫折桥与西南枫桥书轩。'],
    ],
    viewpoints: [
      { name: '江枫亭畔赏红波', subtitle: '借塔全景 · 寒山钟影', description: '立于听钟轩东南开阔水岸俯望荷池江枫折桥、渔火水榭、江枫水亭与东南天际寒山寺普明宝塔。', poeticQuote: '半洲枫影浮秋水，一枕钟声度客船', cam: [-0.36, 2.35, -0.32], look: [0.36, 2.8, 0.37], mode: 'viewpoint' },
      { name: '江枫折桥近观渔火榭', subtitle: '折桥近景 · 秋水丹枫', description: '立于西南岸低角平望江枫折桥穿荷凌波、渔火水榭与霜红枫林。', poeticQuote: '半洲枫影浮秋水，一枕钟声度客船', cam: [-0.34, 1.95, 0.36], look: [0.24, 2.0, -0.14], mode: 'viewpoint' },
      { name: '听钟窗框寒山塔', subtitle: '声画框景', description: '透过南门圆框望向映枫明池、折桥与听钟轩。', cam: [0.0, 1.65, 1.15], look: [0.0, 2.2, -0.3], mode: 'framing' },
      { name: '运河花廊观客舟', subtitle: '水洲俯瞰', description: '高角俯览江枫洲一枝园清晰水镜、连廊与红枫环绕。', cam: [-0.74, 7.4, -0.68], look: [0.1, 1.8, 0.12], mode: 'viewpoint' },
    ],
  },

  // 17. 师俭园 — 师俭正厅 courtyard_hall + austere flower hall, bluestone square pool & dual connected galleries
  'shijian-yuan': {
    gridSize: 22,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    gatePlaque: '师俭园',
    mounds: [[0.0, -0.58, 0.34, 0.18, 0.1]],
    waters: [['e', 0.14, -0.18, 0.38, 0.24, 0.1]],
    dryPatches: [
      ['moss', -0.48, -0.44, 0.26, 0.26],
      ['paving', 0.52, 0.54, 0.24, 0.2],
    ],
    structs: [
      ['hall_main', 0.0, 0.60, 180, '师俭正厅', '师俭正厅', { scale: 0.92, variant: 'courtyard_hall' }],
      ['study', -0.48, -0.18, 90, '俭德轩', '俭德轩', { scale: 0.94 }],
      ['pavilion_hex', 0.44, -0.48, -35, '澄心水亭', '澄心亭', { scale: 0.88 }],
      ['pavilion_half', -0.74, -0.5, 90, '听竹半亭', '素心', { scale: 0.86 }],
      ['study', 0.52, 0.54, -150, '崇俭书斋', '师古崇俭', { scale: 0.88, variant: 'courtyard_hall' }],
    ],
    passages: [
      ['gate_moon', 0.0, 0.2, 0, '素面仪门', '师俭园', 0.94],
      ['wall_lattice', -0.42, 0.2, 0, '素壁漏窗', undefined, 0.92],
      ['wall_lattice', 0.42, 0.2, 0, '东壁直棂窗', undefined, 0.92],
      ['stepping_stones', 0.22, -0.14, 0, '青石池步', undefined, 0.86],
    ],
    corridorChains: [
      { anchor: 'ne', runX: 1, runZ: 2, name: '东庭素廊', scale: 0.88 },
      { anchor: 'nw', runX: 1, runZ: 1, name: '北壁幽廊', scale: 0.86 },
      { anchor: 'sw', runX: 1, runZ: 1, name: '马巷备弄廊', scale: 0.88 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.04, -0.56, 1.12, undefined, '三峰主峰'],
      ['rock_taihu_peak', -0.28, -0.58, 0.96, undefined, '西配峰'],
      ['rock_scatter', 0.44, -0.52, 0.92, undefined, '壁脚湖石'],
      ['rock_taihu_peak', -0.34, 0.48, 0.92, undefined, '前庭湖石'],
    ],
    flora: [
      ['bamboo_grove', -0.68, 0.1, 1.12, '马巷翠竹'],
      ['bamboo_grove', 0.66, -0.64, 1.1, '东隅修竹'],
      ['bamboo_grove', -0.66, 0.64, 1.08, '前院凤尾竹'],
      ['tree_plum', -0.26, -0.7, 1.08, '老蜡梅'],
      ['tree_plum', 0.56, -0.36, 1.06, '白梅'],
      ['tree_plum', 0.34, -0.36, 1.08, '素门红梅'],
      ['tree_osmanthus', 0.56, 0.66, 1.12, '百年古桂'],
      ['tree_osmanthus', -0.56, -0.34, 1.1, '后园丹桂'],
      ['plant_banana', -0.56, 0.54, 1.04],
      ['plant_banana', 0.34, 0.36, 1.0],
      ['tree_maple', 0.24, -0.68, 1.08],
      ['tree_maple', -0.22, -0.36, 1.08, '静池红枫'],
      ['tree_pine', -0.44, -0.68, 1.1],
      ['tree_magnolia', 0.34, 0.66, 1.06],
    ],
    lotus: [
      [0.14, -0.26, 0.92],
      [0.36, -0.1, 0.9],
    ],
    ornaments: [
      ['lantern_stone', -0.22, -0.34],
      ['lantern_stone', -0.18, -0.14],
      ['lantern_stone', 0.22, 0.34],
      ['lantern_stone', -0.22, 0.34],
      ['stone_table', 0.52, 0.04, '俭德石桌'],
      ['stone_table', -0.36, -0.44, '澄心石几'],
    ],
    tour: [[0, 0.78], [0, 0.34], [0, 0.2], [-0.32, -0.14], [0.22, -0.14], [0.46, -0.34]],
    sightlines: [
      ['仪门月洞框北壁三峰', '框景', [0.0, 1.65, 0.42], [0.04, 2.4, -0.56], '穿过素面月门，青石方池与北壁太湖三峰恰入素雅框景。'],
      ['俭德轩东望青石方池', '对景', [-0.48, 2.0, -0.14], [0.72, 2.0, -0.24], '素雅俭德轩直望青石方池与东廊竹石。'],
      ['澄心半亭望北壁瘦石', '漏景', [-0.66, 2.0, -0.5], [0.04, 2.4, -0.56], '澄心半亭斜眺北壁三峰太湖石剪影。'],
      ['东廊透望俭德轩正檐', '对景', [0.58, 2.0, -0.14], [-0.48, 2.2, -0.14], '自东庭素廊隔方池西赏俭德轩粉墙直棂窗。'],
    ],
    viewpoints: [
      { name: '素面仪门框望三峰', subtitle: '水庭全景 · 俭德清雅', description: '立于内园水庭西南岸越静水方池汀步斜望北壁太湖瘦峰、澄心六角水亭与东庭素廊。', poeticQuote: '师古崇俭传家远，对石听竹养性真', cam: [-0.26, 2.05, 0.06], look: [0.18, 2.35, -0.46], mode: 'viewpoint' },
      { name: '俭德轩廊俯静池', subtitle: '主轩雅望', description: '立于俭德轩廊前俯赏青石方池与北壁三峰。', cam: [-0.34, 2.5, 0.06], look: [0.16, 2.0, -0.36], mode: 'viewpoint' },
      { name: '短廊冰窗窥瘦峰', subtitle: '简素框景', description: '透过素面仪门框望清池莲影、红枫老梅、温润石灯与北壁太湖三峰。', cam: [0.0, 1.48, 0.34], look: [0.04, 2.05, -0.45], mode: 'framing' },
      { name: '澄心半亭观素瓦', subtitle: '幽角回眸', description: '高视角俯瞰马大箓巷师俭园素雅宅园格局与回廊。', cam: [0.72, 6.6, -0.68], look: [-0.1, 1.8, 0.1], mode: 'viewpoint' },
    ],
  },

  // 18. 南石皮记 — contemporary Zen black-stone mirror pool + 镜水主茶厅, geometric gallery & four-quadrant parity
  'nanshipiji': {
    gridSize: 20,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'octagonal',
    rockery: '太湖石',
    gateSide: 'south',
    gatePlaque: '南石皮记',
    wallVariant: 'subo_geometric',
    mounds: [[0.46, -0.08, 0.2, 0.2, 0.08]],
    waters: [['r', 0.28, 0.28, 0.62, 0.7]],
    dryPatches: [
      ['moss', -0.58, -0.18, 0.24, 0.34],
      ['moss', 0.44, -0.14, 0.26, 0.32],
      ['moss', 0.56, 0.52, 0.22, 0.2],
    ],
    structs: [
      ['hall_main', -0.04, -0.58, 0, '镜水主茶厅', '镜水茶厅', { scale: 0.96, variant: 'subo_geometric' }],
      ['tower', 0.64, -0.44, -90, '平江观瓦露台阁', '观瓦台', { scale: 0.88, variant: 'subo_geometric' }],
      ['study', 0.52, 0.58, -145, '映月茶轩', '映月', { scale: 0.84, variant: 'subo_geometric' }],
      ['pavilion_half', -0.62, 0.64, 180, '素墙禅半亭', '石皮清韵', { scale: 0.84, variant: 'subo_geometric' }],
    ],
    passages: [
      ['gate_moon', 0.0, 0.32, 0, '重圆内月洞门', '映月', 0.94, 'nanmu', 'subo_geometric'],
      ['wall_white', -0.42, 0.32, 0, '极简白墙左', undefined, 0.94, 'nanmu', 'subo_geometric'],
      ['wall_white', 0.42, 0.32, 0, '极简白墙右', undefined, 0.94, 'nanmu', 'subo_geometric'],
      ['stepping_stones', -0.2, -0.04, 0, '黑石水镜汀步', undefined, 0.86],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '光影艺廊', timber: 'nanmu', variant: 'subo_geometric', scale: 0.84 },
      { anchor: 'sw', runX: 1, runZ: 1, name: '石皮南廊', timber: 'nanmu', variant: 'subo_geometric', scale: 0.82 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.34, -0.14, 1.18, undefined, '水镜叠石主峰'],
      ['rock_cave', 0.50, 0.10, 1.04, undefined, '层叠湖石洞壑'],
      ['rock_scatter', 0.20, 0.14, 0.90, undefined, '池畔湖石'],
      ['rock_yellow_hill', -0.48, -0.28, 0.9, undefined, '禅石片岩', 'subo_sliced_stone'],
    ],
    flora: [
      ['tree_maple', 0.48, -0.26, 1.06, '镜池羽毛红枫'],
      ['tree_maple', -0.56, 0.52, 1.02, '南隅鸡爪槭'],
      ['bamboo_grove', -0.66, -0.22, 1.08, '极简孝顺竹'],
      ['bamboo_grove', 0.7, 0.18, 1.06, '东壁细竹'],
      ['bamboo_grove', -0.68, -0.62, 1.04],
      ['tree_plum', 0.64, 0.48, 1.02, '老桩白梅'],
      ['tree_plum', -0.36, -0.66, 1.0],
      ['tree_pine', -0.58, -0.56, 1.06, '几何庭黑松'],
      ['tree_osmanthus', 0.34, 0.66, 1.02],
      ['plant_banana', -0.44, 0.54, 0.96],
    ],
    lotus: [
      [0.04, 0.04, 0.85],
      [0.2, -0.18, 0.84],
    ],
    ornaments: [
      ['lantern_stone', -0.28, 0.52],
      ['lantern_stone', 0.24, 0.52],
      ['lantern_stone', -0.22, -0.38],
      ['stone_table', 0.44, 0.44, '禅石茶座'],
      ['stone_table', -0.46, 0.16, '光影石几'],
    ],
    tour: [[0.14, 0.74], [0, 0.32], [-0.2, -0.04], [-0.46, -0.18], [-0.04, -0.38]],
    sightlines: [
      ['重圆月洞框水镜孤峰', '框景', [0.0, 1.65, 1.14], [0.2, 2.2, -0.12], '前后两道极简圆洞门嵌套，正框黑石水镜中的太湖孤峰与红枫。'],
      ['镜水茶厅南望双月洞', '对景', [-0.04, 2.0, -0.4], [0.0, 2.0, 0.32], '通透玻璃茶厅直望黑石镜水与南壁双月洞。'],
      ['观瓦露台俯平江青瓦', '借景', [0.64, 4.6, -0.44], [-0.48, 2.0, -0.18], '登二层露台俯瞰水镜孤峰与平江连绵青瓦。'],
      ['光影艺廊东观孤峰枫', '漏景', [-0.66, 1.9, -0.14], [0.28, 2.2, -0.06], '光影艺廊格栅透望黑石镜池孤峰与羽毛红枫。'],
    ],
    viewpoints: [
      { name: '黑石水镜孤峰近观', subtitle: '叠石池影 · 古巷新园', description: '步入内庭越黑石镜水与汀步斜赏层叠太湖假山、红枫倒影与镜水茶厅。', poeticQuote: '一镜清波涵古巷，半墙枫影入新园', cam: [-0.42, 2.0, 0.16], look: [0.22, 2.2, -0.22], mode: 'viewpoint' },
      { name: '镜水茶厅无界望庭', subtitle: '通透静景', description: '自镜水主茶厅前望黑石镜池与孤峰红枫倒影。', cam: [-0.26, 2.2, -0.36], look: [0.18, 1.8, 0.14], mode: 'viewpoint' },
      { name: '重圆月洞框孤峰', subtitle: '极简框景', description: '低角透过前后重圆月洞望向黑石镜池与太湖孤峰红枫。', cam: [0.0, 1.65, 1.15], look: [0.03, 1.92, -0.18], mode: 'framing' },
      { name: '屋顶露台揽平江瓦', subtitle: '瓦海借景', description: '高处俯瞰极简白墙几何水镜庭院与光影艺廊。', cam: [0.72, 6.4, -0.66], look: [-0.08, 1.8, 0.08], mode: 'viewpoint' },
    ],
  },

  // 19. 玉涵堂 — 玉涵堂 nanmu courtyard_hall + west square pool, private Shantang wharf & continuous galleries
  'yuhan-tang': {
    gridSize: 28,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'rhombus',
    rockery: '太湖石',
    openSide: 'west',
    skipWaterWalls: true,
    gateSide: 'south',
    gatePlaque: '玉涵堂',
    mounds: [[-0.36, -0.56, 0.24, 0.2, 0.14]],
    waters: [
      ['r', 0.0, 0.0, 1.0, 0.14],
      ['r', 0.3, 0.22, 0.62, 0.42],
    ],
    dryPatches: [['moss', -0.44, 0.48, 0.26, 0.22]],
    dryRects: [['paving', 0.48, 0.06, 0.64, 0.22]],
    structs: [
      ['hall_mandarin', 0.44, 0.04, 180, '玉涵堂楠木大厅', '玉涵堂', { scale: 1.08, variant: 'courtyard_hall' }],
      ['hall_main', 0.44, -0.54, 0, '纱帽厅', '阁老第', { scale: 1.02, variant: 'courtyard_hall' }],
      ['hall_main', 0.44, 0.58, 180, '阁老轿厅', '山塘世第', { scale: 0.96, variant: 'courtyard_hall', timber: 'chestnut' }],
      ['waterside_lounge', -0.6, 0.28, 90, '阁老水阁', '山塘水阁', { scale: 0.98, timber: 'chestnut' }],
      ['stone_boat', -0.68, -0.24, 180, '山塘画舫', '山塘画舫', { scale: 0.88, timber: 'chestnut' }],
      ['pavilion_square', -0.34, -0.56, 0, '涵玉亭', '涵玉', { scale: 0.92, timber: 'chestnut', yOff: 0.62 }],
      ['study', -0.38, 0.58, 155, '山塘书轩', '玉润山塘', { scale: 0.9, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_moon', 0.44, 0.34, 0, '明清砖雕门楼', '明代阁老', 0.98],
      ['gate_begonia', 0.02, 0.04, 90, '宅园花门', '玉润山塘', 0.96],
      ['wall_lattice', 0.02, -0.44, 90, '西园隔墙', undefined, 0.98],
      ['wall_lattice', 0.02, 0.5, 90, '南院隔墙', undefined, 0.94],
      ['bridge_arch', -0.36, -0.04, 90, '山塘水埠石桥', undefined, 0.96, 'chestnut'],
    ],
    corridorChains: [
      { anchor: 'ne', runX: 1, runZ: 3, name: '东备弄长廊', scale: 0.96 },
      { anchor: 'se', runX: 1, runZ: 2, name: '阁老南备廊', scale: 0.94 },
      { anchor: 'edge_n', nx: -0.08, nz: -0.78, runX: 2, name: '北园贯通廊', timber: 'chestnut', scale: 0.92 },
    ],
    rocks: [
      ['rock_taihu_peak', -0.14, -0.38, 1.12, undefined, '涵玉太湖峰'],
      ['rock_yellow_hill', -0.58, -0.36, 1.06, undefined, '西园黄石崖'],
      ['rock_scatter', -0.14, 0.14, 0.94],
      ['rock_taihu_peak', 0.16, 0.34, 0.98],
      ['rock_scatter', -0.18, 0.58, 0.94],
    ],
    flora: [
      ['tree_maple', 0.18, -0.62, 1.2, '明代古银杏'],
      ['tree_maple', -0.56, -0.62, 1.16],
      ['tree_pine', -0.18, 0.72, 1.14, '古罗汉松'],
      ['tree_pine', -0.14, -0.68, 1.16],
      ['tree_willow', -0.66, 0.58, 1.14, '山塘河垂柳'],
      ['tree_willow', -0.64, -0.44, 1.12, '河畔垂柳'],
      ['tree_osmanthus', 0.68, 0.42, 1.16, '百年金桂'],
      ['tree_osmanthus', 0.68, -0.32, 1.14],
      ['tree_magnolia', 0.16, 0.66, 1.14, '广玉兰'],
      ['tree_magnolia', 0.16, -0.34, 1.12],
      ['tree_plum', 0.72, -0.64, 1.12],
      ['tree_plum', -0.56, 0.54, 1.08],
      ['bamboo_grove', -0.66, -0.66, 1.16],
      ['bamboo_grove', 0.74, 0.64, 1.14],
      ['plant_banana', 0.14, 0.16, 1.04],
      ['plant_banana', -0.2, -0.24, 1.02],
    ],
    lotus: [
      [-0.36, 0.2, 1.06],
      [-0.36, -0.26, 1.04],
      [-0.84, 0.1, 1.08],
    ],
    ornaments: [
      ['lantern_stone', 0.22, 0.22],
      ['lantern_stone', 0.22, -0.22],
      ['lantern_stone', -0.52, 0.44],
      ['lantern_stone', 0.44, 0.72],
      ['lantern_stone', -0.18, -0.04],
      ['stone_table', -0.18, 0.42, '山塘棋桌'],
      ['stone_table', 0.16, -0.48, '纱帽石几'],
    ],
    tour: [[0.44, 0.8], [0.44, 0.34], [0.44, -0.22], [0.02, 0.04], [-0.36, -0.04], [-0.6, 0.28], [-0.34, -0.36]],
    sightlines: [
      ['花门西望方池水阁', '框景', [0.22, 1.65, 0.04], [-0.52, 2.4, 0.18], '自玉涵堂侧花门西望，方池石桥与山塘河私家水阁并入画框。'],
      ['南门月洞框明构轴线', '框景', [0.0, 1.65, 1.14], [0.28, 2.8, 0.04], '南入望见阁老正厅轴线与明代楠木屋宇。'],
      ['阁老水阁眺七里山塘', '借景', [-0.6, 2.4, 0.28], [-0.36, 2.4, -0.36], '山塘河畔水阁北望涵玉亭与太湖石峰。'],
      ['水埠石桥望涵玉亭', '对景', [-0.14, 1.9, 0.12], [-0.34, 2.6, -0.56], '自西园东岸斜赏山塘石拱桥、水阁与北坡涵玉亭。'],
    ],
    viewpoints: [
      { name: '山塘石桥映水阁', subtitle: '河园全景 · 阁老私园', description: '立于西园东南岸开阔水畔西北望方池青石拱桥、悬挑阁老水阁、山塘画舫与涵玉亭。', poeticQuote: '玉润山塘四百载，涵清吴郡一儒臣', cam: [-0.14, 2.25, 0.48], look: [-0.46, 2.55, -0.18], mode: 'viewpoint' },
      { name: '玉涵堂前仰明代楠', subtitle: '大木仪景', description: '立于东轴青石天井仰观玉涵堂楠木大厅与纱帽厅。', cam: [0.44, 2.6, 0.36], look: [0.44, 3.0, -0.2], mode: 'viewpoint' },
      { name: '水阁窗框山塘画舫', subtitle: '河园框景', description: '由南门月洞框望方池水阁与阁老厅群。', cam: [0.0, 1.65, 1.15], look: [0.06, 2.4, -0.15], mode: 'framing' },
      { name: '西园假山眺纱帽顶', subtitle: '宅园交映', description: '自西北假山高处俯瞰明代宰相府、东备弄连廊与山塘水埠。', cam: [-0.72, 8.4, -0.72], look: [0.2, 2.2, 0.15], mode: 'viewpoint' },
    ],
  },

  // 20. 铜观音寺花园 — 光福寺古塔 pagoda + hillside yellow-stone spring, Song Xianghua bridge & monastery corridors
  'tongguanyinsi-huayuan': {
    gridSize: 30,
    baseCell: 'moss',
    timber: 'vermilion',
    lattice: 'swastika',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '铜观音寺',
    mounds: [
      [0.0, -0.58, 0.54, 0.26, 0.15],
      [-0.48, -0.24, 0.26, 0.22, 0.14],
    ],
    waters: [
      ['e', 0.16, 0.02, 0.34, 0.26, 0.12],
      ['r', 0.72, 0.34, 0.86, 0.66],
      ['c', [[-0.22, -0.42], [-0.02, -0.22], [0.12, -0.06]], 0.07],
    ],
    dryPatches: [
      ['paving', -0.16, 0.34, 0.38, 0.24],
      ['paving', 0.0, 0.86, 0.34, 0.12],
    ],
    structs: [
      ['tower', 0.16, -0.58, 0, '光福寺古塔', '光福古塔', { scale: 1.16, variant: 'pagoda', yOff: 1.0 }],
      ['hall_main', -0.22, 0.28, 0, '铜观音宝殿', '铜观音寺', { scale: 1.06 }],
      ['pavilion_hex', -0.52, -0.22, 45, '禅梅观音亭', '香雪禅林', { scale: 0.96, yOff: 0.72 }],
      ['study', 0.62, -0.14, -90, '丹桂禅轩', '光福香雪', { scale: 0.94, timber: 'chestnut' }],
      ['study', -0.58, 0.56, 135, '香花禅斋', '佛国清音', { scale: 0.9, timber: 'chestnut' }],
      ['waterside_lounge', 0.44, 0.2, -125, '听泉水榭', '龟山叠泉', { scale: 0.9, timber: 'chestnut' }],
    ],
    passages: [
      ['bridge_arch', 0.0, 0.72, 90, '宋代香花桥', '香花桥', 1.0],
      ['stepping_stones', 0.14, 0.02, 12, '放生池汀步', undefined, 0.9],
      ['gate_moon', -0.56, 0.08, 0, '禅园月洞门', '香雪', 0.94],
      ['wall_lattice', -0.56, -0.36, 90, '古刹花窗墙', undefined, 0.92],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 2, runZ: 3, name: '西山禅廊', scale: 0.96 },
      { anchor: 'se', runX: 2, runZ: 2, name: '东院碑廊', scale: 0.96 },
      { anchor: 'nw', runX: 1, runZ: 2, name: '龟山北禅廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_yellow_hill', -0.28, -0.4, 1.18, undefined, '龟山黄石叠泉'],
      ['rock_yellow_hill', 0.44, -0.48, 1.14, undefined, '东崖黄石'],
      ['rock_scatter', -0.16, -0.06, 1.02],
      ['rock_taihu_peak', 0.48, -0.32, 1.04],
      ['rock_yellow_hill', -0.48, 0.24, 1.02],
      ['rock_scatter', 0.34, 0.54, 0.98],
    ],
    flora: [
      ['tree_osmanthus', -0.62, -0.6, 1.24, '光福百年丹桂'],
      ['tree_osmanthus', 0.64, -0.58, 1.24, '金桂林'],
      ['tree_osmanthus', 0.34, -0.64, 1.18, '龟山银桂'],
      ['tree_osmanthus', 0.58, 0.46, 1.16],
      ['tree_plum', -0.68, -0.02, 1.18, '光福香雪白梅'],
      ['tree_plum', 0.56, 0.64, 1.16, '绿萼古梅'],
      ['tree_plum', -0.28, -0.64, 1.16, '红梅古桩'],
      ['tree_plum', 0.68, -0.36, 1.14],
      ['tree_pine', 0.26, -0.74, 1.24, '龟山古松'],
      ['tree_pine', -0.34, -0.74, 1.22, '塔畔古松'],
      ['tree_pine', -0.68, 0.26, 1.18],
      ['tree_maple', -0.58, 0.68, 1.2, '古刹百年银杏'],
      ['tree_maple', 0.7, 0.08, 1.16],
      ['bamboo_grove', -0.34, 0.58, 1.16],
      ['bamboo_grove', 0.74, -0.66, 1.16],
      ['bamboo_grove', -0.74, -0.42, 1.14],
      ['tree_willow', -0.68, 0.72, 0.96],
      ['tree_willow', 0.68, 0.72, 0.96],
    ],
    lotus: [
      [0.06, 0.06, 1.1],
      [0.28, -0.04, 1.08],
      [0.24, 0.78, 1.06],
      [-0.22, 0.78, 1.04],
    ],
    ornaments: [
      ['lantern_stone', -0.18, 0.26],
      ['lantern_stone', 0.18, 0.26],
      ['lantern_stone', -0.2, 0.6],
      ['lantern_stone', 0.2, 0.6],
      ['lantern_stone', -0.16, -0.44],
      ['lantern_stone', 0.16, -0.44],
      ['stone_table', 0.56, 0.34, '禅茶石桌'],
      ['stone_table', -0.44, 0.38, '香花石几'],
    ],
    tour: [[-0.24, 0.86], [0, 0.72], [0, 0.24], [0.14, 0.02], [-0.46, -0.18], [0.0, -0.42]],
    sightlines: [
      ['宝殿北瞻龟山宋塔', '对景', [0.0, 2.4, 0.24], [0.0, 7.2, -0.62], '铜观音宝殿北望黄石叠泉、放生池与龟山巅国保光福寺古塔。'],
      ['禅梅亭框七层古塔', '框景', [-0.52, 2.8, -0.22], [0.0, 6.8, -0.62], '自半山禅梅亭飞檐间仰望七级四面光福宋塔。'],
      ['龟山塔坪俯太湖禅林', '借景', [0.0, 8.2, -0.62], [0.0, 2.2, 0.72], '登临国保古塔俯瞰漫山梅桂、放生池与宋代香花桥。'],
      ['香花古桥仰宝殿古塔', '对景', [0.0, 1.9, 0.88], [0.0, 5.6, -0.62], '立于宋代香花石拱桥南首，沿中轴仰望铜观音宝殿与七级宋塔。'],
    ],
    viewpoints: [
      { name: '宋代香花拱桥近赏', subtitle: '古刹全景 · 宝殿宋塔', description: '步入南香花桥北侧开阔古刹石庭，朱漆铜观音宝殿、梅林阶石与龟山七级光福宋塔全姿完整入画。', poeticQuote: '古塔七层收太湖烟月，禅园万树溢光福梅香', cam: [0.06, 2.45, 0.84], look: [0.0, 5.2, -0.32], mode: 'viewpoint' },
      { name: '放生池畔听叠泉', subtitle: '山泉禅境', description: '立于放生池畔静听龟山黄石叠泉注入莲池，仰瞻七级宋塔。', cam: [0.44, 2.6, 0.2], look: [-0.15, 2.8, -0.35], mode: 'viewpoint' },
      { name: '禅梅亭框七层古塔', subtitle: '仰塔框景', description: '由南香花桥门框望向铜观音宝殿与龟山古塔。', cam: [0.0, 1.65, 1.14], look: [0.0, 4.6, -0.45], mode: 'framing' },
      { name: '龟山塔坪俯太湖烟', subtitle: '登巅旷览', description: '自龟山巅光福寺古塔俯望漫山桂梅、连绵禅廊、放生池与宝殿。', cam: [-0.48, 8.6, -0.72], look: [0.08, 2.2, 0.18], mode: 'viewpoint' },
    ],
  },

  // 21. 司徒庙后花园 — "清·奇·古·怪" 4 ancient Han cypresses centerpiece + winding pond, continuous galleries & Dengwei plums
  'situmiao-houhuayuan': {
    gridSize: 30,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    openSide: 'north',
    gatePlaque: '清奇古怪',
    mounds: [[0.58, -0.46, 0.26, 0.24, 0.14]],
    waters: [['e', -0.04, -0.36, 0.54, 0.24, 0.16]],
    dryPatches: [
      ['paving', 0.0, 0.08, 0.36, 0.24],
      ['paving', 0.0, 0.58, 0.34, 0.16],
    ],
    structs: [
      ['hall_main', 0.0, 0.58, 180, '司徒正庙殿', '邓禹遗庙', { scale: 1.06, timber: 'vermilion' }],
      ['pavilion_square', 0.0, 0.08, 0, '乾隆御碑亭', '清奇古怪', { scale: 0.98, timber: 'vermilion' }],
      ['study', -0.58, -0.46, 45, '古柏轩', '古柏轩', { scale: 0.98 }],
      ['pavilion_hex', 0.58, -0.46, -45, '香雪赏梅亭', '香雪海', { scale: 0.96, yOff: 0.72 }],
      ['pavilion_half', -0.76, 0.26, 90, '西园听松半亭', '听松', { scale: 0.9 }],
      ['study', 0.56, 0.22, -90, '邓尉花轩', '香雪第一村', { scale: 0.92 }],
    ],
    passages: [
      ['bridge_arch', -0.04, -0.36, 8, '映柏曲池石桥', undefined, 1.02],
      ['gate_moon', -0.44, 0.08, 90, '柏院月洞门', '汉柏遗韵', 1.02],
      ['wall_lattice', -0.44, 0.28, 90, '汉柏花窗墙', undefined, 0.94],
      ['wall_lattice', 0.38, 0.36, 90, '御碑花窗墙', undefined, 0.94],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 2, runZ: 3, name: '西赏柏曲廊', scale: 0.96 },
      { anchor: 'se', runX: 2, runZ: 3, name: '东赏柏曲廊', scale: 0.96 },
      { anchor: 'nw', runX: 1, runZ: 1, name: '古柏北廊', scale: 0.92 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.36, -0.34, 1.12, undefined, '香雪太湖峰'],
      ['rock_cave', 0.54, -0.14, 1.04, undefined, '梅坡洞壑'],
      ['rock_scatter', -0.64, -0.24, 0.96],
      ['rock_taihu_peak', -0.46, 0.48, 1.02],
      ['rock_scatter', 0.42, 0.52, 0.96],
      ['rock_yellow_hill', 0.22, -0.62, 1.02],
    ],
    flora: [
      ['tree_pine', -0.24, 0.24, 1.4, '东汉古柏·清'],
      ['tree_pine', 0.24, 0.24, 1.4, '东汉古柏·奇'],
      ['tree_pine', -0.24, -0.08, 1.4, '东汉古柏·古'],
      ['tree_pine', 0.24, -0.08, 1.4, '东汉古柏·怪'],
      ['tree_plum', 0.68, -0.66, 1.22, '邓尉香雪白梅'],
      ['tree_plum', 0.36, -0.7, 1.18, '绿萼古梅'],
      ['tree_plum', 0.72, -0.26, 1.16, '朱砂红梅'],
      ['tree_plum', -0.22, -0.68, 1.16, '宫粉老梅'],
      ['tree_osmanthus', -0.68, -0.66, 1.2, '光福金桂'],
      ['tree_osmanthus', 0.68, 0.58, 1.18, '邓尉丹桂'],
      ['tree_osmanthus', -0.44, 0.66, 1.14],
      ['tree_maple', 0.46, 0.66, 1.16],
      ['tree_maple', -0.7, -0.18, 1.14],
      ['bamboo_grove', -0.42, -0.7, 1.16],
      ['bamboo_grove', 0.74, 0.02, 1.14],
      ['bamboo_grove', -0.74, 0.52, 1.14],
      ['tree_willow', -0.56, -0.72, 1.12],
      ['tree_willow', 0.44, -0.6, 1.12],
    ],
    lotus: [
      [-0.28, -0.36, 1.12],
      [0.24, -0.36, 1.12],
      [-0.36, -0.28, 1.04],
      [0.32, -0.28, 1.04],
    ],
    ornaments: [
      ['lantern_stone', -0.16, 0.34],
      ['lantern_stone', 0.16, 0.34],
      ['lantern_stone', -0.14, -0.16],
      ['lantern_stone', 0.14, -0.16],
      ['lantern_stone', -0.22, 0.72],
      ['lantern_stone', 0.22, 0.72],
      ['stone_table', -0.62, -0.14, '古柏石桌'],
      ['stone_table', 0.42, 0.06, '香雪石几'],
    ],
    tour: [[0, 0.8], [0, 0.38], [0, 0.08], [-0.46, 0.08], [-0.04, -0.36], [-0.52, -0.42], [0.5, -0.38]],
    sightlines: [
      ['御碑亭四面观汉柏', '对景', [0.0, 2.4, 0.08], [-0.24, 3.8, -0.08], '乾隆御碑亭居中，四周“清奇古怪”四株两千年汉柏合抱成林。'],
      ['柏院月门框清奇古怪', '框景', [-0.61, 1.46, 0.08], [0.0, 1.85, 0.08], '透过柏院满月洞门圆框定格乾隆御碑亭与四株两千年汉柏。'],
      ['古柏轩俯映柏曲池', '对景', [-0.58, 2.4, -0.46], [0.58, 3.2, -0.46], '古柏轩东越映柏蜿蜒曲池望向香雪梅坡。'],
      ['映柏石桥望四株汉柏', '对景', [-0.04, 2.0, -0.56], [0.0, 3.4, 0.08], '自映柏曲池北岸透过青石单拱桥南望清奇古怪四汉柏与御碑亭。'],
    ],
    viewpoints: [
      { name: '映柏拱桥望清奇古怪', subtitle: '四汉柏全景 · 御碑司徒殿', description: '立于映柏曲池北岸开阔池畔，隔青石拱桥南望“清奇古怪”四株两千年东汉古柏、乾隆御碑亭与朱漆司徒正殿。', poeticQuote: '清奇古怪两千岁，香雪梅花第一村', cam: [-0.20, 2.45, -0.58], look: [0.02, 2.75, 0.22], mode: 'viewpoint' },
      { name: '古柏轩前瞻四神木', subtitle: '核心仰景', description: '立于古柏轩前开阔石庭仰瞻“清奇古怪”四株东汉古柏、乾隆御碑亭与连绵赏柏曲廊。', cam: [-0.46, 2.65, -0.26], look: [0.02, 2.8, 0.1], mode: 'viewpoint' },
      { name: '赏柏廊窗框汉柏奇', subtitle: '奇树框景', description: '透过柏院满月洞门框望乾隆御碑亭与“清奇古怪”四株东汉古柏苍翠树冠。', cam: [-0.545, 1.48, 0.08], look: [0.0, 1.95, 0.08], mode: 'framing' },
      { name: '香雪梅坡俯御碑池', subtitle: '梅坡揽胜', description: '登东北香雪梅坡俯览映柏池、东西赏柏长廊与两千年汉柏圣院。', cam: [0.74, 8.0, -0.7], look: [-0.08, 2.4, 0.1], mode: 'viewpoint' },
    ],
  },

  // 22. 榜眼府第 — 校邠庐正厅 courtyard_hall, Mudu Xiangxi canal-linked pond, stone boat & dual couplets
  'bangyan-fudi': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '黄石',
    openSide: 'north',
    skipWaterWalls: true,
    gateSide: 'south',
    gatePlaque: '榜眼府第',
    mounds: [[0.56, 0.34, 0.24, 0.26, 0.14]],
    waters: [
      ['r', 0.0, 0.0, 0.12, 1.0],
      ['e', 0.04, 0.28, 0.42, 0.32, 0.13],
    ],
    dryPatches: [
      ['moss', -0.58, 0.56, 0.24, 0.22],
      ['paving', -0.54, -0.52, 0.24, 0.2],
    ],
    structs: [
      ['hall_main', 0.0, -0.52, 0, '校邠庐正厅', '校邠庐', { scale: 1.06, variant: 'courtyard_hall', timber: 'nanmu', coupletUpper: '以中国之伦常名教为原本', coupletLower: '辅以诸国富强之术' }],
      ['waterside_lounge', -0.46, 0.22, 90, '荷池水榭', '荷池水榭', { scale: 0.96, coupletUpper: '一池碧水映船榭', coupletLower: '半壁黄石伴读书' }],
      ['stone_boat', -0.06, 0.56, 90, '临水船厅', '冯氏画舫', { scale: 0.96, timber: 'nanmu' }],
      ['pavilion_hex', 0.58, 0.34, -55, '听雨六角亭', '听雨亭', { scale: 0.94, yOff: 0.76 }],
      ['study', -0.56, -0.5, 25, '冯氏书斋', '经世致用', { scale: 0.9, variant: 'courtyard_hall' }],
    ],
    passages: [
      ['gate_moon', 0.0, -0.22, 0, '砖雕仪门', '平升三级', 0.96],
      ['wall_lattice', -0.44, -0.22, 0, '宅园隔墙', undefined, 0.94],
      ['wall_lattice', 0.44, -0.22, 0, '东壁漏窗', undefined, 0.94],
      ['bridge_zigzag', 0.06, 0.24, 12, '荷塘曲桥', undefined, 0.96],
    ],
    corridorChains: [
      { anchor: 'se', runX: 1, runZ: 2, name: '东廊长卷', scale: 0.94 },
      { anchor: 'sw', runX: 1, runZ: 2, name: '西岸船厅廊', scale: 0.94 },
      { anchor: 'ne', runX: 1, runZ: 1, name: '校邠东廊', scale: 0.92 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.46, 0.04, 1.12, undefined, '东崖黄石山'],
      ['rock_yellow_hill', 0.38, 0.56, 1.06, undefined, '南坡黄石'],
      ['rock_scatter', -0.32, 0.46, 0.94],
      ['rock_taihu_peak', -0.34, -0.38, 0.98],
      ['rock_scatter', 0.36, -0.44, 0.94],
    ],
    flora: [
      ['tree_magnolia', -0.36, -0.56, 1.16, '百年白玉兰'],
      ['tree_osmanthus', 0.42, -0.52, 1.16, '榜眼金桂'],
      ['tree_osmanthus', 0.64, -0.36, 1.14],
      ['tree_willow', -0.54, 0.66, 0.98, '香溪垂柳'],
      ['tree_willow', 0.58, 0.72, 0.98],
      ['tree_maple', 0.68, -0.62, 1.16, '秋枫'],
      ['tree_maple', -0.68, 0.44, 1.14],
      ['tree_plum', -0.66, 0.64, 1.12],
      ['tree_plum', -0.7, -0.64, 1.1],
      ['bamboo_grove', 0.74, 0.66, 1.14],
      ['bamboo_grove', -0.74, -0.02, 1.14],
      ['tree_pine', 0.24, -0.68, 1.14],
      ['plant_banana', -0.24, -0.36, 1.04],
      ['plant_banana', 0.54, 0.02, 1.02],
    ],
    lotus: [
      [-0.14, 0.16, 1.1],
      [0.24, 0.32, 1.08],
      [0.14, 0.06, 1.04],
    ],
    ornaments: [
      ['lantern_stone', -0.2, -0.36],
      ['lantern_stone', 0.2, -0.36],
      ['lantern_stone', -0.24, 0.02],
      ['lantern_stone', 0.24, 0.02],
      ['stone_table', -0.56, 0.54, '船厅石几'],
      ['stone_table', 0.48, -0.34, '校邠石桌'],
    ],
    tour: [[0.12, 0.8], [-0.36, 0.56], [-0.42, 0.22], [0.06, 0.24], [0.0, -0.22], [0.0, -0.38], [0.46, 0.34]],
    sightlines: [
      ['船厅北望校邠庐与黄石亭', '对景', [-0.06, 2.2, 0.56], [0.58, 3.0, 0.34], '临水船厅隔香溪荷池仰望东岸黄石峭壁与听雨六角亭。'],
      ['南门框船厅荷塘', '框景', [0.0, 1.65, 1.14], [0.04, 2.4, 0.18], '南墙圆门框收荷池曲桥、临水船厅与听雨亭。'],
      ['水榭东望黄石峭壁', '对景', [-0.46, 2.2, 0.22], [0.58, 3.0, 0.34], '荷池水榭隔曲桥望向黄石六角亭。'],
      ['仪门南望画舫曲桥', '框景', [0.0, 1.7, -0.32], [-0.04, 2.2, 0.52], '自校邠庐穿过砖雕仪门南眺九曲荷桥与临水船厅。'],
    ],
    viewpoints: [
      { name: '临水画舫与曲桥近观', subtitle: '画舫全景 · 校邠清韵', description: '立于砖雕仪门南岸水畔斜望荷池曲桥、临水船厅画舫与东岸黄石听雨六角亭全姿。', poeticQuote: '一池碧水映船榭，半壁黄石伴读书', cam: [-0.26, 2.25, -0.06], look: [0.22, 2.5, 0.42], mode: 'viewpoint' },
      { name: '西廊水榭赏荷影', subtitle: '贴水清景', description: '立于荷池水榭东眺黄石峭壁与百年玉兰桂树。', cam: [-0.36, 2.5, 0.22], look: [0.25, 2.2, 0.15], mode: 'viewpoint' },
      { name: '船厅冰窗框黄石亭', subtitle: '舟窗框景', description: '透过南月门框见临水船厅、曲桥与听雨六角亭。', cam: [0.0, 1.65, 1.15], look: [0.08, 2.4, 0.1], mode: 'framing' },
      { name: '听雨六角亭俯全园', subtitle: '山亭全景', description: '登东岸黄石假山六角亭俯瞰曲池船榭、连廊与校邠庐。', cam: [0.74, 7.2, 0.58], look: [-0.15, 2.0, -0.15], mode: 'viewpoint' },
    ],
  },

  // 23. 虹饮山房 — Mudu Qianlong Xiangxi imperial wharf, ancient opera stage, East Xiuye garden & dual couplets
  'hongyin-shanfang': {
    gridSize: 30,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    openSide: 'south',
    skipWaterWalls: true,
    gateSide: 'north',
    gatePlaque: '溪山风月',
    mounds: [[0.58, 0.2, 0.22, 0.26, 0.14]],
    waters: [
      ['r', 0.78, 0.0, 1.0, 1.0],
      ['e', 0.34, 0.08, 0.28, 0.4, 0.13],
    ],
    dryPatches: [['moss', 0.56, -0.44, 0.24, 0.24]],
    dryRects: [['paving', 0.76, 0.14, 0.92, 0.34]],
    structs: [
      ['hall_mandarin', -0.42, -0.54, 0, '溪山风月大厅', '溪山风月', { scale: 1.06, variant: 'courtyard_hall', timber: 'nanmu', coupletUpper: '溪山风月千秋胜', coupletLower: '池亭花木一园春' }],
      ['pavilion_square', -0.42, 0.30, 180, '虹饮中轴古戏台', '虹饮山房', { scale: 1.06, timber: 'vermilion' }],
      ['pavilion_square', -0.52, 0.8, 180, '香溪乾隆御码头', '御码头', { scale: 0.96, timber: 'vermilion' }],
      ['study', 0.42, -0.54, 0, '秀野堂', '秀野园', { scale: 0.98, coupletUpper: '乾隆六度停龙舫', coupletLower: '秀野万年传戏声' }],
      ['pavilion_hex', 0.6, 0.22, -60, '秀野双峰亭', '秀野亭', { scale: 0.94, yOff: 0.68 }],
      ['waterside_lounge', 0.22, 0.52, 165, '御舫水榭', '香溪龙舫', { scale: 0.92 }],
    ],
    passages: [
      ['gate_moon', -0.02, -0.08, 90, '圣旨馆花门', '秀野', 0.96],
      ['wall_lattice', -0.02, -0.5, 90, '双园花墙', undefined, 0.98],
      ['wall_lattice', -0.02, 0.44, 90, '东园漏窗墙', undefined, 0.98],
      ['bridge_arch', 0.34, 0.12, 12, '秀野低拱石桥', undefined, 0.94],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 4, name: '戏台西看廊', scale: 0.96 },
      { anchor: 'ne', runX: 1, runZ: 3, name: '秀野东廊', scale: 0.96 },
      { anchor: 'se', runX: 1, runZ: 1, name: '香溪南廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_taihu_peak', -0.18, 0.12, 1.22, undefined, '虹饮太湖巨峰'],
      ['rock_cave', 0.56, -0.06, 1.12, undefined, '秀野洞壑'],
      ['rock_taihu_peak', 0.48, 0.46, 1.12, undefined, '秀野双峰·南'],
      ['rock_scatter', 0.16, -0.22, 0.98],
      ['rock_taihu_peak', 0.16, 0.28, 1.02],
      ['rock_yellow_hill', 0.64, -0.34, 1.02],
    ],
    flora: [
      ['tree_magnolia', -0.7, 0.22, 1.22, '乾隆古广玉兰'],
      ['tree_magnolia', -0.18, 0.46, 1.14, '戏台古紫藤'],
      ['tree_magnolia', -0.18, -0.58, 1.14],
      ['tree_osmanthus', -0.72, -0.58, 1.2, '行宫百年桂'],
      ['tree_osmanthus', 0.24, -0.68, 1.16, '秀野丹桂'],
      ['tree_maple', 0.68, -0.62, 1.18, '秀野银杏'],
      ['tree_maple', -0.7, 0.56, 1.16],
      ['tree_plum', 0.66, 0.6, 1.14, '红梅古树'],
      ['tree_plum', 0.66, -0.44, 1.12],
      ['tree_willow', -0.22, 0.68, 1.18, '香溪御堤柳'],
      ['tree_willow', 0.48, 0.68, 1.16, '东岸垂柳'],
      ['tree_willow', -0.68, 0.72, 1.16],
      ['bamboo_grove', 0.18, -0.68, 1.16],
      ['bamboo_grove', 0.76, 0.44, 1.14],
      ['bamboo_grove', -0.76, -0.36, 1.14],
      ['tree_pine', 0.54, -0.7, 1.18],
      ['plant_banana', -0.14, -0.32, 1.04],
      ['plant_banana', 0.14, 0.04, 1.02],
    ],
    lotus: [
      [0.34, -0.14, 1.1],
      [0.34, 0.34, 1.1],
      [0.08, 0.84, 1.14],
      [0.54, 0.84, 1.12],
    ],
    ornaments: [
      ['lantern_stone', -0.42, -0.12],
      ['lantern_stone', -0.42, 0.54],
      ['lantern_stone', -0.22, -0.12],
      ['lantern_stone', 0.16, 0.42],
      ['lantern_stone', 0.22, -0.36],
      ['lantern_stone', 0.52, -0.36],
      ['stone_table', 0.22, -0.5, '秀野棋桌'],
      ['stone_table', -0.62, 0.46, '御堤石几'],
    ],
    tour: [[-0.52, 0.8], [-0.42, 0.5], [-0.42, -0.18], [-0.02, -0.08], [0.34, 0.12], [0.42, -0.36], [0.56, 0.34]],
    sightlines: [
      ['溪山风月厅望古戏台', '对景', [-0.42, 2.6, -0.26], [-0.42, 2.8, 0.22], '行宫大厅正对中轴露天古戏台与香溪乾隆御码头。'],
      ['北门月洞框双园戏韵', '框景', [0.0, 1.65, -1.14], [0.0, 2.6, -0.08], '北墙月洞门框出秀野堂、古戏台与荷池石桥。'],
      ['秀野石桥望东坡假山', '对景', [0.34, 2.0, 0.12], [0.56, 2.8, -0.06], '秀野园低石桥仰望洞壑假山与秀野高亭。'],
      ['古戏台瞻香溪御码头', '借景', [-0.42, 2.4, 0.04], [-0.52, 2.2, 0.8], '中轴戏场南眺香溪乾隆御码头与江南画舫水面。'],
    ],
    viewpoints: [
      { name: '行宫中轴仰古戏台', subtitle: '御庭全景 · 戏台巨峰', description: '立于溪山风月大厅南庭开阔石场南望朱漆古戏台、镇园太湖巨峰与香溪御码头。', poeticQuote: '溪山风月千秋胜，池亭花木一园春', cam: [-0.46, 2.4, -0.30], look: [-0.32, 2.75, 0.36], mode: 'viewpoint' },
      { name: '秀野园桥赏湖山', subtitle: '东园雅景', description: '步入秀野园低石拱桥畔欣赏湖石洞壑、圆拱倒影与秀野堂。', cam: [0.18, 2.2, 0.42], look: [0.42, 2.4, -0.22], mode: 'viewpoint' },
      { name: '正厅雕窗框古戏台', subtitle: '御览框景', description: '由北月门框望秀野园池桥与溪山风月大厅。', cam: [0.0, 1.65, -1.15], look: [0.0, 2.4, -0.05], mode: 'framing' },
      { name: '戏台侧廊俯御庭', subtitle: '双园全景', description: '高视角俯览香溪御码头、古戏台、东西连廊与东侧秀野园。', cam: [-0.74, 8.6, 0.72], look: [0.1, 2.2, -0.1], mode: 'viewpoint' },
    ],
  },

  // 24. 瑞园 — 瑞云大厅, Taihu Xiangshan winding pool, 2-story stone boat & continuous 100m corridors
  'rui-yuan': {
    gridSize: 30,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'rhombus',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '瑞园',
    mounds: [[0.56, -0.06, 0.26, 0.36, 0.15]],
    waters: [
      ['e', -0.06, 0.02, 0.48, 0.34, 0.16],
      ['e', 0.24, 0.24, 0.26, 0.24, 0.13],
    ],
    dryPatches: [
      ['moss', -0.58, -0.52, 0.26, 0.22],
      ['paving', -0.54, -0.18, 0.18, 0.18],
    ],
    structs: [
      ['hall_mandarin', -0.1, -0.58, 0, '瑞云大厅', '瑞云堂', { scale: 1.12 }],
      ['stone_boat', -0.34, -0.16, 12, '太湖双层画舫', '瑞舫', { scale: 1.04 }],
      ['pavilion_hex', 0.58, -0.08, -75, '八角瑞亭', '祥云瑞亭', { scale: 1.02, yOff: 0.88 }],
      ['waterside_lounge', -0.52, 0.32, 65, '香山戏楼水榭', '核雕水阁', { scale: 0.98, timber: 'chestnut' }],
      ['study', 0.56, 0.56, -135, '核雕雅轩', '香山巧艺', { scale: 0.94, timber: 'chestnut' }],
    ],
    passages: [
      ['bridge_arch', 0.24, 0.24, 30, '瑞池青石拱桥', undefined, 0.98],
      ['bridge_zigzag', -0.12, 0.16, -15, '太湖九曲石桥', undefined, 1.02],
      ['gate_begonia', 0.34, -0.44, 45, '瑞云花门', '太湖瑞气', 0.96],
      ['wall_lattice', 0.52, -0.56, 45, '祥云漏窗墙', undefined, 0.94],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 2, runZ: 3, name: '百米曲廊南段', timber: 'chestnut', scale: 0.96 },
      { anchor: 'se', runX: 2, runZ: 2, name: '东隅曲廊', timber: 'chestnut', scale: 0.96 },
      { anchor: 'nw', runX: 2, runZ: 2, name: '西岸花廊', timber: 'chestnut', scale: 0.96 },
    ],
    rocks: [
      ['rock_cave', 0.54, -0.34, 1.18, undefined, '祥云石洞'],
      ['rock_taihu_peak', 0.5, 0.24, 1.16, undefined, '太湖瑞峰'],
      ['rock_scatter', -0.42, -0.44, 1.0],
      ['rock_taihu_peak', 0.24, -0.58, 1.04],
      ['rock_scatter', 0.04, 0.54, 0.98],
      ['rock_yellow_hill', -0.62, 0.56, 1.02],
    ],
    flora: [
      ['tree_pine', 0.34, -0.66, 1.22, '古桩罗汉松'],
      ['tree_pine', -0.68, -0.62, 1.2, '香山黑松'],
      ['tree_pine', 0.68, -0.44, 1.18],
      ['tree_maple', 0.7, -0.64, 1.2, '老红枫'],
      ['tree_maple', -0.7, 0.14, 1.16],
      ['tree_osmanthus', -0.68, 0.66, 1.18, '光福百年桂'],
      ['tree_osmanthus', 0.44, -0.68, 1.16],
      ['tree_magnolia', 0.34, 0.68, 1.14, '玉兰银杏'],
      ['tree_magnolia', -0.36, -0.66, 1.14],
      ['tree_plum', 0.72, 0.28, 1.14],
      ['tree_plum', -0.68, -0.34, 1.12],
      ['tree_willow', -0.56, 0.54, 1.1, '戏楼垂柳'],
      ['tree_willow', 0.54, 0.44, 1.1],
      ['bamboo_grove', -0.44, 0.7, 1.16],
      ['bamboo_grove', 0.76, 0.44, 1.14],
      ['bamboo_grove', -0.76, -0.02, 1.14],
      ['plant_banana', 0.18, -0.46, 1.04],
      ['plant_banana', -0.34, 0.62, 1.02],
    ],
    lotus: [
      [-0.24, 0.04, 1.18],
      [0.14, -0.08, 1.18],
      [-0.02, 0.34, 1.12],
      [0.36, 0.08, 1.1],
    ],
    ornaments: [
      ['lantern_stone', 0.14, -0.42],
      ['lantern_stone', -0.32, -0.42],
      ['lantern_stone', -0.2, 0.56],
      ['lantern_stone', 0.2, 0.56],
      ['lantern_stone', 0.42, 0.36],
      ['lantern_stone', -0.44, 0.12],
      ['stone_table', -0.56, -0.48, '瑞云棋桌'],
      ['stone_table', 0.42, 0.62, '核雕石几'],
    ],
    tour: [[0, 0.82], [-0.14, 0.52], [-0.12, 0.16], [-0.34, -0.16], [-0.1, -0.42], [0.24, 0.24], [0.5, 0.08]],
    sightlines: [
      ['瑞云大厅望太湖双舫', '对景', [-0.1, 2.4, -0.42], [0.58, 3.2, -0.08], '瑞云大厅隔曲折碧池与画舫远眺东山八角瑞亭。'],
      ['百米廊月洞框画舫', '框景', [0.0, 1.65, 1.14], [-0.22, 2.6, -0.22], '南月门框出九曲石桥、双层画舫与瑞云大厅。'],
      ['八角瑞亭俯香山碧池', '借景', [0.58, 3.8, -0.08], [-0.34, 2.4, -0.16], '东山高亭俯瞰双层画舫、曲池与百米长廊。'],
      ['瑞池拱桥望双层画舫', '对景', [0.36, 2.0, 0.44], [-0.34, 2.6, -0.16], '立于东南堤畔透过瑞池青石拱桥远望太湖双层画舫与瑞云大厅。'],
    ],
    viewpoints: [
      { name: '瑞池石拱桥与双层画舫', subtitle: '临湖全景 · 拱桥画舫', description: '立于瑞池东南滨湖石畔西北望青石拱桥、九曲桥、太湖双层画舫与白墙瑞云大厅全貌。', poeticQuote: '香山巧艺传千古，太湖瑞气满一园', cam: [0.32, 2.4, 0.56], look: [-0.16, 2.65, -0.18], mode: 'viewpoint' },
      { name: '画舫二层揽碧湖', subtitle: '水上俯仰', description: '自画舫畔望向东山太湖石洞壑与八角瑞亭。', cam: [-0.24, 3.0, 0.38], look: [0.45, 2.6, -0.08], mode: 'viewpoint' },
      { name: '百米曲廊窗框画舫', subtitle: '长廊框景', description: '由南月门框望中心碧湖、双层画舫与瑞云大厅。', cam: [0.0, 1.65, 1.15], look: [-0.1, 2.4, -0.2], mode: 'framing' },
      { name: '八角瑞亭瞰全景', subtitle: '高亭揽胜', description: '登八角瑞亭高览舟山瑞园1.9万平米湖山画卷与百米曲廊。', cam: [0.76, 8.6, -0.66], look: [-0.14, 2.0, 0.15], mode: 'viewpoint' },
    ],
  },

  // 25. 小筑春深 — 春深堂, open Taihu-linked lake, grounded water corridor & continuous courtyard galleries
  'xiaozhu-chunshen': {
    gridSize: 30,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    openSide: 'south',
    skipWaterWalls: true,
    gateSide: 'north',
    gatePlaque: '小筑春深',
    mounds: [[-0.56, 0.04, 0.26, 0.34, 0.15]],
    waters: [
      ['r', 0.82, 0.0, 1.0, 1.0],
      ['e', 0.0, 0.24, 0.62, 0.42, 0.13],
    ],
    dryPatches: [
      ['paving', 0.56, -0.54, 0.26, 0.22],
      ['paving', -0.08, -0.56, 0.34, 0.18],
      ['paving', -0.64, 0.58, 0.2, 0.18],
    ],
    structs: [
      ['hall_main', -0.08, -0.56, 0, '春深堂', '春深堂', { scale: 1.1 }],
      ['tower', -0.58, 0.02, 75, '浮翠阁', '浮翠阁', { scale: 1.06, yOff: 0.82 }],
      ['study', 0.58, -0.56, 0, '春深小院书斋', '园中精院', { scale: 0.94 }],
      ['waterside_lounge', 0.56, 0.16, -90, '听泉水榭', '听泉水榭', { scale: 0.98 }],
      ['pavilion_hex', -0.64, 0.58, 35, '太湖观澜亭', '波光春色', { scale: 0.92 }],
    ],
    passages: [
      ['corridor_water', 0.46, 0.48, -90, '枕水长廊', '枕水廊', 1.02],
      ['bridge_zigzag', 0.0, 0.26, 15, '春深九曲桥', undefined, 1.04],
      ['gate_moon', 0.34, -0.34, 90, '春深小院月门', '春深', 0.96],
      ['wall_lattice', 0.34, -0.64, 90, '精院隔墙', undefined, 0.94],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 2, runZ: 3, name: '西北赏梅廊', scale: 0.96 },
      { anchor: 'ne', runX: 1, runZ: 2, name: '春深精院廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_cave', -0.54, -0.28, 1.18, undefined, '西山叠瀑太湖石'],
      ['rock_taihu_peak', 0.48, -0.16, 1.08, undefined, '春深小院孤峰'],
      ['rock_scatter', -0.36, 0.4, 1.02],
      ['rock_taihu_peak', -0.34, -0.56, 1.02],
      ['rock_yellow_hill', -0.66, 0.32, 1.06],
      ['rock_scatter', 0.66, -0.14, 0.96],
    ],
    flora: [
      ['tree_plum', 0.68, -0.32, 1.18, '垂丝海棠'],
      ['tree_plum', -0.68, 0.38, 1.18, '碧桃古梅'],
      ['tree_plum', 0.24, -0.7, 1.14, '红梅老桩'],
      ['tree_plum', 0.12, -0.20, 1.14, '小院红梅'],
      ['tree_plum', -0.44, 0.66, 1.14, '早春玉蝶梅'],
      ['tree_maple', -0.7, -0.4, 1.2, '西山红枫'],
      ['tree_maple', -0.22, -0.24, 1.16, '春深丹枫'],
      ['tree_maple', 0.72, -0.02, 1.16, '秋色银杏'],
      ['tree_pine', -0.34, -0.7, 1.2, '古桩罗汉松'],
      ['tree_pine', -0.78, -0.78, 1.18],
      ['tree_willow', 0.64, 0.66, 1.12, '太湖垂柳'],
      ['tree_willow', -0.56, 0.68, 1.12],
      ['tree_willow', 0.68, 0.44, 1.1],
      ['tree_osmanthus', 0.72, -0.68, 1.16],
      ['tree_osmanthus', -0.72, 0.72, 1.14],
      ['tree_magnolia', 0.44, -0.68, 1.14],
      ['bamboo_grove', 0.16, -0.7, 1.16],
      ['bamboo_grove', -0.76, -0.14, 1.16],
      ['plant_banana', 0.66, -0.22, 1.04],
      ['plant_banana', -0.32, -0.42, 1.04],
    ],
    lotus: [
      [-0.24, 0.12, 1.2],
      [0.24, 0.14, 1.2],
      [0.02, 0.56, 1.18],
      [-0.24, 0.56, 1.16],
      [0.2, 0.86, 1.18],
    ],
    ornaments: [
      ['lantern_stone', -0.26, -0.4],
      ['lantern_stone', 0.14, -0.4],
      ['lantern_stone', -0.46, 0.54],
      ['lantern_stone', 0.62, 0.34],
      ['lantern_stone', -0.14, -0.74],
      ['lantern_stone', 0.14, -0.74],
      ['stone_table', 0.58, -0.38, '春深石几'],
      ['stone_table', -0.46, -0.48, '赏梅石桌'],
    ],
    tour: [[0, -0.78], [-0.08, -0.38], [0.34, -0.34], [0.56, 0.16], [0.0, 0.26], [-0.42, 0.02]],
    sightlines: [
      ['春深堂南眺太湖湖面', '借景', [-0.08, 2.4, -0.38], [0.0, 2.2, 0.66], '春深主堂南越曲桥明湖直收园外浩渺太湖烟波。'],
      ['北门月洞框春深湖山', '框景', [0.0, 1.65, -1.14], [-0.08, 2.4, 0.18], '北月门框出春深堂与碧湖浮翠阁。'],
      ['枕水长廊西望浮翠阁', '对景', [0.56, 2.2, 0.16], [-0.58, 4.2, 0.02], '东岸听泉水榭隔湖望向西山叠瀑与浮翠重阁。'],
      ['观澜亭东望枕水长廊', '对景', [-0.64, 2.4, 0.58], [0.46, 2.2, 0.48], '太湖观澜亭东眺九曲桥、听泉水榭与凌波枕水长廊。'],
    ],
    viewpoints: [
      { name: '九曲桥与枕水廊近览', subtitle: '临湖全景 · 叠瀑春深', description: '立于南湖开阔水岸西北望九曲春深桥、西山叠瀑假山、浮翠高阁与北岸春深堂。', poeticQuote: '小筑春深花满径，太湖风起浪涵天', cam: [0.24, 2.4, 0.64], look: [-0.28, 2.85, -0.18], mode: 'viewpoint' },
      { name: '枕水长廊望浮翠阁', subtitle: '湖镜主景', description: '立于东岸听泉水榭西眺浮翠阁与西山叠瀑。', cam: [0.46, 2.6, 0.36], look: [-0.45, 3.0, 0.0], mode: 'viewpoint' },
      { name: '春深小院月洞框瀑', subtitle: '园中框景', description: '透过春深小院月洞门西望九曲荷池、丹枫红梅与西山叠瀑浮翠阁。', cam: [0.445, 1.48, -0.34], look: [-0.54, 2.2, -0.22], mode: 'framing' },
      { name: '浮翠阁巅览太湖春', subtitle: '登高借湖', description: '登浮翠阁高览1.8万平米太湖苏州园、连绵游廊与浩渺湖面。', cam: [-0.66, 9.2, -0.58], look: [0.14, 2.2, 0.22], mode: 'viewpoint' },
    ],
  },

  // 26. 灵岩山寺花园 — hilltop 多宝佛塔 pagoda + Spring-Autumn 玩花池 granite basin, bridge & continuous zen corridors
  'lingyanshansi-huayuan': {
    gridSize: 28,
    baseCell: 'moss',
    timber: 'vermilion',
    lattice: 'swastika',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '灵岩山寺',
    mounds: [
      [0.0, -0.48, 0.6, 0.3, 0.15],
      [0.54, 0.26, 0.26, 0.26, 0.14],
    ],
    waters: [['r', 0.34, 0.52, 0.64, 0.82]],
    dryPatches: [
      ['paving', -0.44, 0.22, 0.34, 0.32],
      ['paving', 0.0, -0.48, 0.28, 0.18],
    ],
    structs: [
      ['tower', -0.14, -0.54, 0, '多宝佛塔', '多宝佛塔', { scale: 1.14, variant: 'pagoda', yOff: 0.92 }],
      ['hall_main', -0.48, 0.22, 90, '大雄宝殿', '灵岩山寺', { scale: 1.08 }],
      ['pavilion_hex', 0.6, 0.44, -125, '望湖禅亭', '望湖亭', { scale: 0.98, yOff: 0.82 }],
      ['study', 0.54, -0.46, -35, '馆娃古迹轩', '玩花遗韵', { scale: 0.94, timber: 'chestnut', yOff: 0.62 }],
      ['study', -0.44, 0.62, 165, '松风禅轩', '吴越遗风', { scale: 0.92, timber: 'chestnut' }],
    ],
    passages: [
      ['bridge_arch', 0.32, 0.0, 22, '玩花池小石桥', undefined, 0.92, 'chestnut'],
      ['stepping_stones', 0.38, 0.18, 15, '玩花池石步', undefined, 0.88],
      ['gate_moon', -0.16, 0.24, 90, '禅园月洞门', '玩花池', 0.94],
      ['wall_lattice', -0.16, -0.14, 90, '宝塔莲窗墙', undefined, 0.92],
    ],
    corridorChains: [
      { anchor: 'se', runX: 2, runZ: 2, name: '东园禅花廊', timber: 'chestnut', scale: 0.94 },
      { anchor: 'sw', runX: 1, runZ: 3, name: '西山禅廊', scale: 0.94 },
      { anchor: 'nw', runX: 1, runZ: 2, name: '塔院北廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.28, -0.32, 1.08, undefined, '灵芝献花岩'],
      ['rock_yellow_hill', 0.66, 0.02, 1.08, undefined, '馆娃奇岩'],
      ['rock_scatter', 0.14, 0.3, 1.0, undefined, '玩花池奇岩'],
      ['rock_yellow_hill', -0.48, -0.26, 1.04],
      ['rock_taihu_peak', 0.58, 0.36, 0.88],
      ['rock_scatter', -0.26, -0.24, 0.94],
    ],
    flora: [
      ['tree_pine', -0.44, -0.62, 1.26, '悬崖古黑松'],
      ['tree_pine', 0.26, -0.66, 1.24, '罗汉古松'],
      ['tree_pine', 0.66, -0.62, 1.2, '绝顶苍松'],
      ['tree_magnolia', 0.56, -0.22, 1.16, '玩花池古紫藤'],
      ['tree_magnolia', -0.22, 0.52, 1.14],
      ['tree_maple', -0.7, 0.62, 1.2, '大殿百年银杏'],
      ['tree_maple', 0.7, -0.32, 1.16, '山寺秋枫'],
      ['tree_osmanthus', -0.22, 0.68, 1.16],
      ['tree_osmanthus', 0.44, -0.66, 1.16],
      ['tree_plum', 0.68, 0.24, 1.14, '崖坡古梅'],
      ['tree_plum', -0.64, -0.46, 1.12],
      ['bamboo_grove', -0.74, -0.14, 1.16],
      ['bamboo_grove', 0.74, 0.28, 1.14],
      ['bamboo_grove', -0.74, 0.36, 1.14],
      ['tree_willow', 0.58, -0.12, 1.06],
      ['plant_banana', -0.24, 0.38, 1.04],
    ],
    lotus: [
      [0.44, 0.22, 1.0],
      [0.46, -0.14, 0.98],
      [0.2, -0.12, 0.96],
    ],
    ornaments: [
      ['lantern_stone', -0.22, 0.22],
      ['lantern_stone', -0.22, -0.02],
      ['lantern_stone', 0.08, 0.42],
      ['lantern_stone', -0.14, -0.34],
      ['lantern_stone', 0.18, -0.42],
      ['stone_table', 0.48, 0.28, '吴王井古石'],
      ['stone_table', -0.32, 0.56, '禅茶石几'],
    ],
    tour: [[-0.24, 0.8], [-0.44, 0.46], [-0.06, 0.24], [0.32, 0.0], [0.58, 0.36], [-0.14, -0.34]],
    sightlines: [
      ['玩花池北仰多宝宋塔', '对景', [0.32, 2.2, 0.0], [-0.14, 7.2, -0.54], '春秋玩花岩池倒映灵岩绝顶南宋七级多宝佛塔。'],
      ['禅园月洞框玩花池', '框景', [-0.24, 1.65, 0.24], [0.42, 2.6, 0.0], '穿月洞莲门框入玩花岩池、古紫藤与献花奇岩。'],
      ['望湖禅亭俯太湖木渎', '借景', [0.6, 4.4, 0.44], [-0.48, 2.8, 0.22], '山巅东崖望湖亭俯瞰黄墙宝殿与山外太湖烟波。'],
      ['玩花石桥仰多宝塔影', '对景', [0.46, 2.0, 0.34], [-0.14, 6.2, -0.54], '立于玩花池畔经青石拱桥仰望南宋多宝佛塔凌云起势。'],
    ],
    viewpoints: [
      { name: '玩花石桥映宋塔', subtitle: '古刹全景 · 玩花宋塔', description: '立于玩花池东南开阔禅庭越青石拱桥、献花黄石岩与大雄宝殿仰瞻南宋七级多宝佛塔全姿。', poeticQuote: '山巅古塔凌云起，吴越沧桑入梦来', cam: [0.22, 2.4, 0.64], look: [-0.08, 5.5, -0.44], mode: 'viewpoint' },
      { name: '玩花池畔寻吴越', subtitle: '古迹岩景', description: '立于玩花岩池畔回望多宝佛塔、玩花小桥与崖松奇岩。', cam: [0.52, 2.6, -0.16], look: [-0.15, 4.2, -0.35], mode: 'viewpoint' },
      { name: '禅廊莲窗框宋塔', subtitle: '古塔框景', description: '自南门框望大雄宝殿、玩花岩池与山巅多宝佛塔。', cam: [0.0, 1.65, 1.14], look: [-0.05, 4.2, -0.35], mode: 'framing' },
      { name: '绝顶望湖亭瞰吴中', subtitle: '绝顶大观', description: '高处俯瞰灵岩绝顶玩花池、佛塔、连绵禅廊与山麓禅园。', cam: [0.74, 8.8, 0.68], look: [-0.12, 2.4, -0.15], mode: 'viewpoint' },
    ],
  },

  // 27. 乡畦小筑 — 乡畦书屋, mountain spring creek into small lotus pond & pastoral trellis corridors
  'xiangqi-xiaozhu': {
    gridSize: 22,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '黄石',
    openSide: 'west',
    gatePlaque: '乡畦小筑',
    mounds: [[-0.54, 0.46, 0.24, 0.22, 0.14]],
    waters: [
      ['c', [[-0.66, -0.14], [-0.26, 0.04]], 0.10],
      ['e', 0.06, 0.08, 0.44, 0.34, 0.12],
    ],
    dryPatches: [
      ['ground', 0.54, -0.46, 0.24, 0.22],
      ['paving', -0.08, -0.60, 0.34, 0.18],
    ],
    structs: [
      ['waterside_lounge', -0.08, -0.46, 0, '乡畦朱柱水厅', '乡畦书屋', { scale: 1.0, timber: 'vermilion' }],
      ['pavilion_square', -0.56, 0.46, 40, '见山野亭', '悠然见山', { scale: 0.92, yOff: 0.64 }],
      ['pavilion_half', 0.74, -0.44, -90, '东篱半亭', '东篱', { scale: 0.88 }],
      ['study', 0.48, 0.62, -145, '秋菊花轩', '田园清韵', { scale: 0.86 }],
    ],
    passages: [
      ['stepping_stones', -0.34, -0.02, 20, '黄石清溪步石', undefined, 0.86],
      ['bridge_arch', -0.06, 0.14, 22, '莲池青石拱桥', undefined, 0.92],
      ['gate_moon', -0.42, -0.48, 45, '柴扉竹篱门', '乡畦', 0.9],
    ],
    corridorChains: [
      { anchor: 'ne', runX: 1, runZ: 2, name: '紫藤瓜架廊', scale: 0.88 },
      { anchor: 'nw', runX: 1, runZ: 1, name: '柴扉竹篱廊', scale: 0.86 },
      { anchor: 'sw', runX: 1, runZ: 1, name: '见山南廊', scale: 0.86 },
    ],
    rocks: [
      ['rock_yellow_hill', -0.58, 0.14, 1.02, undefined, '溪畔黄石坡'],
      ['rock_scatter', -0.24, 0.34, 0.92, undefined, '池矶黄石'],
      ['rock_taihu_peak', 0.16, -0.24, 0.94, undefined, '碧池石矶'],
      ['rock_scatter', 0.16, 0.50, 0.9],
      ['rock_yellow_hill', 0.34, -0.52, 0.96],
    ],
    flora: [
      ['tree_maple', -0.62, -0.58, 1.12, '天平红枫'],
      ['tree_maple', 0.62, -0.62, 1.12, '霜红鸡爪槭'],
      ['tree_osmanthus', 0.48, -0.48, 1.12, '吴中金桂'],
      ['tree_osmanthus', -0.36, 0.64, 1.1, '田园琵琶桂'],
      ['tree_plum', 0.68, 0.56, 1.1, '老梅'],
      ['tree_plum', -0.64, -0.62, 1.08],
      ['tree_magnolia', 0.6, -0.06, 1.08, '紫藤花架'],
      ['tree_magnolia', 0.24, 0.66, 1.06],
      ['bamboo_grove', -0.72, 0.66, 1.12, '柴扉翠竹'],
      ['bamboo_grove', 0.72, 0.18, 1.1],
      ['tree_pine', 0.18, -0.7, 1.12],
      ['tree_willow', 0.42, 0.56, 1.06],
      ['plant_banana', -0.28, -0.46, 1.0],
    ],
    lotus: [
      [0.24, 0.22, 0.98],
      [0.26, -0.06, 0.96],
      [-0.22, 0.08, 0.92],
    ],
    ornaments: [
      ['lantern_stone', 0.12, -0.34],
      ['lantern_stone', -0.26, 0.42],
      ['lantern_stone', 0.16, 0.56],
      ['stone_table', 0.5, -0.36, '乡畦石桌'],
      ['stone_table', -0.48, -0.32, '竹篱石几'],
    ],
    tour: [[0, 0.76], [0.28, 0.18], [-0.1, 0.04], [-0.46, 0.36], [-0.08, -0.36], [0.48, -0.28]],
    sightlines: [
      ['乡畦书屋望见山野亭', '对景', [-0.08, 2.0, -0.38], [-0.52, 2.8, 0.42], '乡畦书屋隔黄石清溪斜望西南见山野亭。'],
      ['南门框田园溪石', '框景', [0.0, 1.65, 1.14], [0.0, 2.0, -0.3], '南门月洞框出乡畦花圃、黄石小溪与乡畦书屋。'],
      ['见山野亭眺灵岩方向', '借景', [-0.52, 3.0, 0.42], [0.48, 2.2, -0.48], '登见山野亭东望紫藤花畦与乡畦书屋。'],
      ['莲池小桥望乡畦书屋', '对景', [0.28, 1.9, 0.44], [-0.08, 2.2, -0.56], '自莲池南畔低角经青石小拱桥北望乡畦书屋与天平红枫。'],
    ],
    viewpoints: [
      { name: '莲池石桥映清溪', subtitle: '借塔水景 · 朱亭灵岩', description: '立于东南池畔西望碧绿荷池、青石单孔拱桥、朱柱临水乡畦书屋与西北远天灵岩山古塔。', poeticQuote: '半亩乡畦栽花竹，双峰晴色入书窗', cam: [0.52, 2.2, 0.32], look: [-0.36, 2.6, -0.02], mode: 'viewpoint' },
      { name: '见山野亭俯黄石溪', subtitle: '郊野闲眺', description: '自见山野亭东望黄石清溪、莲池与紫藤花架。', cam: [-0.38, 3.0, 0.52], look: [0.22, 1.8, -0.18], mode: 'viewpoint' },
      { name: '书屋素窗框灵岩塔', subtitle: '山野框景', description: '由南月门框览黄石清溪、莲池与乡畦书屋。', cam: [0.0, 1.65, 1.15], look: [-0.05, 2.0, -0.25], mode: 'framing' },
      { name: '紫藤花廊看田园', subtitle: '全园田韵', description: '高角俯瞰天平灵岩麓乡畦小筑田园水石与环廊。', cam: [0.7, 6.4, -0.66], look: [-0.1, 1.8, 0.12], mode: 'viewpoint' },
    ],
  },

  // 28. 道勤小筑 — 道勤堂 courtyard_hall, Biluo tea-house, Dongshan fruit slope & dual connected galleries
  'daoqin-xiaozhu': {
    gridSize: 22,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    openSide: 'north',
    gatePlaque: '道勤小筑',
    mounds: [[0.0, -0.58, 0.54, 0.2, 0.14]],
    waters: [['e', 0.12, -0.02, 0.36, 0.28, 0.13]],
    dryPatches: [['moss', -0.48, -0.46, 0.28, 0.24]],
    structs: [
      ['hall_main', 0.0, 0.62, 180, '道勤堂', '道勤小筑', { scale: 0.9, variant: 'courtyard_hall' }],
      ['study', -0.56, -0.10, 90, '碧螺茶轩', '碧螺茶轩', { scale: 0.92 }],
      ['pavilion_hex', 0.44, -0.56, -35, '莫厘六角亭', '勤园', { scale: 0.94, yOff: 0.90 }],
      ['pavilion_half', 0.74, 0.36, -90, '品茗半亭', '洞庭茶韵', { scale: 0.86 }],
    ],
    passages: [
      ['bridge_arch', 0.14, -0.02, 16, '勤园曲池石桥', undefined, 0.88],
      ['gate_moon', -0.26, 0.28, 0, '勤园内月门', '勤园', 0.9],
      ['wall_lattice', 0.26, 0.28, 0, '东庭冰纹墙', undefined, 0.88],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '杨湾花廊', scale: 0.88 },
      { anchor: 'se', runX: 1, runZ: 2, name: '东壁曲廊', scale: 0.88 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.54, -0.22, 1.12, undefined, '莫厘太湖峰'],
      ['rock_yellow_hill', 0.22, -0.52, 1.06, undefined, '莫厘叠石山'],
      ['rock_cave', -0.22, -0.56, 1.02, undefined, '茶坡石洞'],
      ['rock_scatter', 0.26, 0.16, 0.9],
      ['rock_taihu_peak', -0.44, 0.52, 0.94],
      ['rock_scatter', 0.46, 0.54, 0.9],
    ],
    flora: [
      ['tree_osmanthus', -0.52, -0.58, 1.14, '洞庭白沙枇杷桂'],
      ['tree_osmanthus', 0.62, 0.58, 1.14, '东山红橘'],
      ['tree_osmanthus', 0.04, -0.68, 1.12, '杨梅古桂'],
      ['tree_maple', -0.56, 0.58, 1.12, '古银杏'],
      ['tree_maple', 0.64, -0.34, 1.1],
      ['tree_maple', 0.30, -0.34, 1.1, '莫厘丹枫'],
      ['tree_plum', 0.68, -0.6, 1.1, '杨湾红梅'],
      ['tree_plum', -0.24, -0.42, 1.08, '茶轩红梅'],
      ['tree_plum', -0.34, -0.68, 1.08],
      ['bamboo_grove', -0.7, 0.28, 1.12, '碧螺茶竹'],
      ['bamboo_grove', 0.72, 0.04, 1.1],
      ['tree_pine', -0.08, -0.74, 1.12],
      ['tree_magnolia', -0.36, 0.66, 1.08],
      ['tree_willow', -0.26, -0.34, 1.04],
      ['plant_banana', -0.44, 0.22, 1.0],
    ],
    lotus: [
      [-0.1, -0.06, 0.94],
      [0.34, 0.06, 0.92],
    ],
    ornaments: [
      ['lantern_stone', 0.32, 0.36],
      ['lantern_stone', 0.2, 0.44],
      ['lantern_stone', -0.22, -0.22],
      ['stone_table', -0.38, -0.44, '碧螺茶石桌'],
      ['stone_table', 0.48, 0.42, '品茗石几'],
    ],
    tour: [[0, 0.76], [-0.26, 0.28], [-0.46, -0.04], [0.14, -0.02], [0.44, -0.38], [0.56, 0.2]],
    sightlines: [
      ['碧螺茶轩东望曲池石峰', '对景', [-0.4, 2.0, -0.04], [0.54, 2.4, -0.2], '碧螺茶轩品茗东望曲池石桥与莫厘山麓太湖石峰。'],
      ['南门月洞框勤园茶坡', '框景', [0.0, 1.65, 1.14], [0.1, 2.4, -0.4], '南入月洞框出碧螺茶轩、曲池与莫厘六角亭。'],
      ['莫厘亭南望道勤全宅', '借景', [0.44, 3.4, -0.56], [0.0, 2.2, 0.56], '莫厘山坡六角亭俯瞰东山果坡与道勤正堂。'],
      ['勤园内门望石桥茶轩', '框景', [-0.26, 1.7, 0.4], [0.14, 2.0, -0.02], '穿勤园内月洞门正赏青石曲池拱桥与莫厘峰亭。'],
    ],
    viewpoints: [
      { name: '勤园曲池石桥近观', subtitle: '假山池亭 · 莫厘翠麓', description: '步入内园水庭西南岸东北望碧水拱桥、嵯峨假山峰峦与矗立岩巅的莫厘六角亭。', poeticQuote: '天道酬勤承古训，湖山清韵入茶香', cam: [-0.30, 2.15, 0.14], look: [0.34, 2.65, -0.44], mode: 'viewpoint' },
      { name: '曲廊月洞赏池石', subtitle: '幽廊移步', description: '自道勤堂前北眺碧池石桥与太湖峰峦。', cam: [-0.24, 2.4, 0.34], look: [0.22, 2.2, -0.25], mode: 'viewpoint' },
      { name: '茶轩花窗框莫厘峰', subtitle: '山居框景', description: '透过勤园内月洞门框望碧水曲池、青石拱桥、丹枫红梅与莫厘六角亭。', cam: [-0.26, 1.48, 0.415], look: [-0.06, 2.1, -0.44], mode: 'framing' },
      { name: '莫厘六角亭俯勤园', subtitle: '坡亭雅览', description: '立于北坡莫厘六角亭俯瞰曲池、连廊、茶轩与东山果木。', cam: [0.64, 5.6, -0.66], look: [-0.15, 2.0, 0.18], mode: 'viewpoint' },
    ],
  },

  // 29. 醉石山庄 — 醉石堂, natural mountain spring pool, Taihu boulder forest & climbing valley corridors
  'zuishi-shanzhuang': {
    gridSize: 28,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '湖石黄石并用',
    openSide: 'south',
    gateSide: 'north',
    gatePlaque: '醉石山庄',
    mounds: [
      [-0.54, -0.52, 0.32, 0.26, 0.15],
      [0.54, -0.36, 0.24, 0.26, 0.14],
    ],
    waters: [
      ['e', 0.08, 0.34, 0.42, 0.28, 0.15],
      ['c', [[-0.42, -0.36], [-0.14, 0.04], [0.08, 0.28]], 0.08],
    ],
    dryPatches: [
      ['paving', 0.04, -0.26, 0.28, 0.2],
      ['paving', 0.56, -0.52, 0.24, 0.18],
    ],
    structs: [
      ['hall_main', 0.04, -0.34, 0, '醉石堂', '太湖云根', { scale: 1.06 }],
      ['tower', -0.58, -0.52, 38, '望湖阁', '望湖阁', { scale: 1.04, yOff: 0.88 }],
      ['pavilion_hex', 0.56, 0.12, -65, '卧云亭', '卧云亭', { scale: 0.96, yOff: 0.54 }],
      ['study', -0.56, 0.38, 85, '云根赏石轩', '赏石清供', { scale: 0.94 }],
      ['study', 0.54, -0.54, -25, '听泉小轩', '枕石听泉', { scale: 0.92 }],
    ],
    passages: [
      ['bridge_arch', 0.08, 0.34, 15, '听泉石桥', undefined, 0.96],
      ['stepping_stones', -0.14, 0.04, 30, '山涧汀步', undefined, 0.88],
      ['gate_moon', -0.3, -0.44, 45, '云根月洞门', '醉石', 0.94],
      ['wall_lattice', 0.34, -0.42, -45, '谷坡漏窗墙', undefined, 0.92],
    ],
    corridorChains: [
      { anchor: 'ne', runX: 1, runZ: 3, name: '东谷折廊', scale: 0.94 },
      { anchor: 'nw', runX: 1, runZ: 3, name: '望湖爬山廊', scale: 0.94 },
      { anchor: 'sw', runX: 2, runZ: 1, name: '南谷赏石廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_taihu_peak', -0.24, 0.24, 1.3, undefined, '醉石云根巨峰'],
      ['rock_taihu_peak', 0.36, -0.02, 1.22, undefined, '太湖峰林·东'],
      ['rock_yellow_hill', 0.54, 0.44, 1.18, undefined, '山潭黄石崖'],
      ['rock_cave', -0.52, -0.14, 1.14, undefined, '峡谷石洞'],
      ['rock_taihu_peak', -0.26, 0.56, 1.1, undefined, '南谷奇峰'],
      ['rock_scatter', 0.28, -0.26, 1.0],
    ],
    flora: [
      ['tree_pine', -0.68, -0.68, 1.26, '崖顶黑松'],
      ['tree_pine', -0.34, -0.68, 1.22, '云根苍松'],
      ['tree_pine', 0.72, -0.34, 1.2],
      ['tree_maple', 0.68, -0.48, 1.2, '谷坡红枫'],
      ['tree_maple', -0.68, 0.14, 1.18, '西崖红枫'],
      ['tree_osmanthus', 0.58, -0.68, 1.18, '东山丹桂'],
      ['tree_osmanthus', 0.28, -0.66, 1.16, '白沙枇杷桂'],
      ['tree_plum', -0.68, 0.66, 1.14, '野谷红梅'],
      ['tree_plum', 0.66, 0.64, 1.14],
      ['bamboo_grove', -0.34, -0.68, 1.18, '野生毛竹'],
      ['bamboo_grove', 0.74, 0.24, 1.16],
      ['bamboo_grove', -0.74, -0.28, 1.14],
      ['tree_willow', 0.52, 0.68, 1.1],
      ['tree_willow', -0.44, 0.62, 1.1],
      ['tree_magnolia', -0.16, -0.58, 1.12],
      ['plant_banana', 0.32, -0.42, 1.04],
    ],
    lotus: [
      [-0.1, 0.36, 1.06],
      [0.26, 0.36, 1.04],
      [0.06, 0.52, 1.02],
    ],
    ornaments: [
      ['lantern_stone', -0.14, -0.16],
      ['lantern_stone', 0.22, -0.16],
      ['lantern_stone', -0.14, 0.52],
      ['lantern_stone', 0.26, 0.52],
      ['lantern_stone', -0.34, 0.38],
      ['stone_table', 0.32, -0.48, '听泉石桌'],
      ['stone_table', -0.42, 0.24, '赏石棋几'],
    ],
    tour: [[0.04, -0.74], [0.04, -0.24], [-0.14, 0.04], [0.08, 0.34], [0.56, 0.12], [-0.52, 0.32], [-0.54, -0.44]],
    sightlines: [
      ['醉石堂南望峰林碧潭', '对景', [0.04, 2.2, -0.22], [-0.24, 3.2, 0.24], '醉石堂前敞月台直对谷中太湖峰林与黄石山潭。'],
      ['北门框醉石峰林', '框景', [0.0, 1.65, -1.14], [0.04, 2.6, 0.18], '北月门框出醉石堂、太湖峰林与山涧碧潭。'],
      ['望湖高阁吞太湖万顷', '借景', [-0.58, 5.2, -0.52], [0.56, 2.6, 0.12], '西北高阁俯瞰山谷奇石峰林与远方太湖烟波。'],
      ['听泉石桥仰望湖阁', '对景', [0.08, 2.0, 0.54], [-0.58, 4.4, -0.52], '自山潭南岸透过听泉石拱桥北仰太湖峰林与望湖高阁。'],
    ],
    viewpoints: [
      { name: '听泉拱桥与云根峰', subtitle: '溪潭全景 · 枕石听泉', description: '立于山涧南岸开阔平台北望听泉青石拱桥、太湖峰林巨石、醉石堂与望湖高阁。', poeticQuote: '枕石听泉忘岁月，登楼看水醉湖山', cam: [0.24, 2.25, 0.66], look: [-0.08, 2.7, -0.16], mode: 'viewpoint' },
      { name: '卧云亭畔听涧泉', subtitle: '峡谷清赏', description: '立于东岸卧云亭西眺峰林与山涧清流。', cam: [0.56, 3.0, 0.28], look: [-0.2, 2.4, 0.05], mode: 'viewpoint' },
      { name: '醉石堂窗框峰林潭', subtitle: '赏石框景', description: '自北墙月洞框望醉石堂与谷中太湖峰林碧潭。', cam: [0.0, 1.65, -1.15], look: [0.02, 2.4, 0.15], mode: 'framing' },
      { name: '望湖高阁吞太湖', subtitle: '登巅旷览', description: '登西北望湖阁高处俯瞰峰林、连廊、山潭与东山谷地。', cam: [-0.40, 7.6, -0.24], look: [0.10, 2.2, 0.24], mode: 'viewpoint' },
    ],
  },

  // 30. 后乐园 — 后乐堂, Yangchenghu-linked lake, grounded stone boat & wharf, continuous 100m begonia galleries
  'houle-yuan': {
    gridSize: 30,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    openSide: 'east',
    skipWaterWalls: true,
    gateSide: 'south',
    gatePlaque: '后乐园',
    mounds: [[-0.56, -0.14, 0.26, 0.34, 0.15]],
    waters: [
      ['r', 0.0, 0.84, 1.0, 1.0],
      ['e', 0.06, 0.02, 0.54, 0.36, 0.13],
    ],
    dryPatches: [
      ['moss', 0.52, -0.52, 0.26, 0.22],
      ['paving', -0.56, 0.56, 0.24, 0.2],
    ],
    dryRects: [['paving', 0.44, 0.72, 0.58, 0.9]],
    structs: [
      ['hall_mandarin', -0.06, -0.58, 0, '后乐堂', '后乐园', { scale: 1.12, timber: 'nanmu' }],
      ['tower', -0.58, -0.14, 75, '清风高阁', '清风阁', { scale: 1.06, yOff: 0.88 }],
      ['stone_boat', 0.42, 0.14, 90, '阳澄画舫水阁', '阳澄画舫', { scale: 1.02, timber: 'nanmu' }],
      ['waterside_lounge', 0.66, -0.08, -90, '青石水埠榭', '凤阳水埠', { scale: 0.96 }],
      ['pavilion_hex', 0.52, -0.56, -35, '范公怀贤亭', '先忧后乐', { scale: 0.94 }],
      ['study', -0.54, 0.54, 135, '忧乐书轩', '范公遗风', { scale: 0.92 }],
    ],
    passages: [
      ['bridge_zigzag', 0.02, 0.04, 10, '九曲石桥', undefined, 1.06],
      ['gate_begonia', -0.34, -0.44, 45, '后乐海棠门', '先忧后乐', 0.96],
      ['wall_lattice', 0.28, -0.46, -45, '怀贤花窗墙', undefined, 0.94],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 2, runZ: 3, name: '南岸漏窗百米廊', scale: 0.96 },
      { anchor: 'nw', runX: 2, runZ: 2, name: '西北赏峰廊', scale: 0.96 },
      { anchor: 'se', runX: 2, runZ: 1, name: '阳澄南廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_cave', -0.52, 0.18, 1.16, undefined, '清风石洞'],
      ['rock_taihu_peak', -0.46, -0.44, 1.14, undefined, '西山太湖峰'],
      ['rock_scatter', 0.24, -0.36, 1.0],
      ['rock_taihu_peak', 0.36, 0.52, 1.04],
      ['rock_scatter', -0.26, 0.56, 0.98],
      ['rock_yellow_hill', 0.62, -0.36, 1.02],
    ],
    flora: [
      ['tree_willow', 0.56, 0.58, 1.14, '阳澄堤垂柳'],
      ['tree_willow', -0.48, 0.44, 1.12, '西岸垂柳'],
      ['tree_willow', 0.66, 0.42, 1.12, '湖畔垂柳'],
      ['tree_maple', -0.68, -0.66, 1.2, '西坡红枫'],
      ['tree_maple', 0.68, -0.66, 1.18, '东苑秋枫'],
      ['tree_pine', -0.38, -0.7, 1.22, '古黑松'],
      ['tree_pine', 0.32, -0.7, 1.2],
      ['tree_osmanthus', 0.66, -0.52, 1.18, '百年丹桂'],
      ['tree_osmanthus', -0.68, 0.68, 1.16],
      ['tree_magnolia', -0.34, 0.68, 1.14, '古银杏'],
      ['tree_magnolia', 0.16, -0.7, 1.14],
      ['tree_plum', 0.68, 0.66, 1.14],
      ['tree_plum', -0.68, -0.42, 1.12],
      ['bamboo_grove', -0.76, 0.28, 1.16],
      ['bamboo_grove', -0.76, -0.34, 1.16],
      ['bamboo_grove', 0.22, 0.68, 1.14],
      ['plant_banana', -0.26, -0.46, 1.04],
      ['plant_banana', 0.38, -0.48, 1.02],
    ],
    lotus: [
      [-0.22, -0.14, 1.2],
      [0.24, 0.2, 1.2],
      [-0.14, 0.24, 1.14],
      [0.22, -0.16, 1.14],
      [0.86, 0.22, 1.18],
    ],
    ornaments: [
      ['lantern_stone', 0.14, -0.4],
      ['lantern_stone', -0.22, -0.4],
      ['lantern_stone', -0.22, 0.6],
      ['lantern_stone', 0.22, 0.6],
      ['lantern_stone', 0.44, -0.34],
      ['lantern_stone', -0.42, 0.36],
      ['stone_table', 0.42, -0.48, '怀贤石桌'],
      ['stone_table', -0.44, 0.64, '忧乐石几'],
    ],
    tour: [[0, 0.82], [-0.08, 0.54], [0.02, 0.04], [0.42, 0.14], [0.66, -0.08], [-0.06, -0.4], [-0.52, -0.14]],
    sightlines: [
      ['后乐堂南望九曲碧湖', '对景', [-0.06, 2.4, -0.4], [0.02, 2.2, 0.04], '后乐大厅隔七千平米明镜大湖直对九曲石桥与南廊。'],
      ['南门月洞框九曲后乐', '框景', [0.0, 1.65, 1.14], [-0.04, 2.6, -0.45], '南墙月洞框收九曲荷湖与后乐堂重檐。'],
      ['清风高阁东借阳澄湖', '借景', [-0.58, 4.8, -0.14], [0.66, 2.4, -0.08], '登清风高阁东望画舫、青石水埠与阳澄湖烟波。'],
      ['九曲桥心赏画舫水埠', '对景', [-0.18, 2.0, 0.28], [0.48, 2.4, 0.06], '立于九曲桥西畔斜赏阳澄画舫、青石水埠与开阔湖面。'],
    ],
    viewpoints: [
      { name: '九曲石桥映后乐堂', subtitle: '雪湖全景 · 先忧后乐', description: '立于南湖开阔石畔北望静水倒影、石灯笼、九曲石桥、清风高阁与后乐正堂全貌。', poeticQuote: '先忧后乐怀千古，水色山光满一园', cam: [0.20, 2.35, 0.54], look: [-0.18, 2.8, -0.26], mode: 'viewpoint' },
      { name: '临水画舫赏西山峰', subtitle: '水上对景', description: '立于东岸画舫畔西眺太湖假山与清风高阁。', cam: [0.48, 2.6, 0.34], look: [-0.45, 2.8, -0.15], mode: 'viewpoint' },
      { name: '南廊海棠窗框九曲', subtitle: '长廊框景', description: '自南门框望九曲荷湖与后乐正堂。', cam: [0.0, 1.65, 1.15], look: [-0.04, 2.4, -0.35], mode: 'framing' },
      { name: '清风高阁俯阳澄园', subtitle: '高阁全景', description: '登西山清风高阁俯览大湖九曲桥、连绵百米廊、画舫与水埠。', cam: [-0.74, 8.6, -0.68], look: [0.12, 2.0, 0.15], mode: 'viewpoint' },
    ],
  },

  // --------------------------------------------------------------------------
  // BATCH 4 (17 Gardens)
  // --------------------------------------------------------------------------

  // 31. 端本园 — 端本花厅, Lili micro square-curved pond, continuous gallery & four-quadrant parity
  'duanben-yuan': {
    gridSize: 18,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    gatePlaque: '端本园',
    mounds: [[0.56, -0.06, 0.18, 0.22, 0.08]],
    waters: [
      ['r', 0.34, 0.34, 0.62, 0.66],
      ['e', 0.02, 0.0, 0.24, 0.2, 0.1],
    ],
    dryPatches: [['moss', -0.48, 0.44, 0.22, 0.2]],
    structs: [
      ['study', -0.04, -0.58, 0, '端本花厅', '端本园', { scale: 0.9 }],
      ['pavilion_half', 0.74, 0.02, -90, '映石半亭', '清源轩', { scale: 0.84 }],
      ['pavilion_half', -0.58, 0.66, 180, '清源半亭', '万卷春', { scale: 0.82 }],
      ['pavilion_half', 0.58, 0.66, 180, '暗弄半亭', '大观遗韵', { scale: 0.82 }],
    ],
    passages: [
      ['stepping_stones', 0.02, 0.02, 12, '清源小池步石', undefined, 0.82],
      ['wall_lattice', -0.58, 0.36, 90, '冰裂花窗隔墙', undefined, 0.84],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '大观漏窗短廊', scale: 0.8 },
      { anchor: 'ne', runX: 1, runZ: 1, name: '北隅花廊', scale: 0.8 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.48, -0.26, 1.12, undefined, '壁山主峰'],
      ['rock_scatter', 0.46, 0.3, 0.86, undefined, '贴壁湖石'],
      ['rock_yellow_hill', -0.46, -0.46, 0.84],
      ['rock_taihu_peak', -0.34, 0.42, 0.86, undefined, '南庭湖石'],
    ],
    flora: [
      ['bamboo_grove', -0.52, 0.44, 1.04, '凤尾竹'],
      ['bamboo_grove', 0.7, -0.48, 1.02, '东墙修竹'],
      ['bamboo_grove', -0.7, 0.24, 1.02],
      ['tree_plum', 0.56, -0.58, 1.02, '百年老蜡梅'],
      ['tree_plum', -0.34, -0.68, 1.0],
      ['tree_osmanthus', -0.56, -0.6, 1.04, '古桂花'],
      ['tree_osmanthus', 0.44, 0.52, 1.02],
      ['tree_maple', 0.58, 0.42, 1.0],
      ['tree_pine', -0.68, 0.54, 0.98],
      ['plant_banana', 0.28, -0.54, 0.94],
    ],
    lotus: [
      [0.02, -0.04, 0.84],
      [0.14, 0.08, 0.82],
    ],
    ornaments: [
      ['lantern_stone', -0.24, 0.44],
      ['lantern_stone', 0.24, 0.44],
      ['lantern_stone', -0.22, -0.4],
      ['stone_table', -0.44, -0.3, '清源石几'],
    ],
    tour: [[0, 0.72], [-0.42, 0.34], [-0.5, -0.14], [0.02, 0.02], [0.44, 0.04], [-0.04, -0.38]],
    sightlines: [
      ['端本花厅南望壁山半亭', '对景', [-0.04, 2.0, -0.4], [0.74, 2.2, 0.02], '端本花厅南瞰方曲清池与东壁映石半亭。'],
      ['暗弄月洞初启框清池', '框景', [0.0, 1.65, 1.14], [0.0, 2.1, -0.35], '穿过黎里大观弄推门而入，方曲清池与端本花厅豁然框现。'],
      ['短廊漏窗窥东壁湖峰', '漏景', [-0.72, 1.9, -0.06], [0.48, 2.2, -0.26], '西侧漏窗短廊透望东壁太湖贴壁峰峦。'],
      ['映石半亭西赏花厅竹影', '对景', [0.62, 2.0, 0.02], [-0.04, 2.2, -0.58], '映石半亭隔方曲微池斜赏端本花厅与西墙修竹。'],
    ],
    viewpoints: [
      { name: '方曲清池壁山近赏', subtitle: '庭院全景 · 黎里雅筑', description: '步入内庭清池南岸平望方曲清池汀步、石灯笼、峭拔太湖壁山主峰、映石半亭与端本花厅。', poeticQuote: '弄深忽见一池水，园小能藏万卷春', cam: [-0.18, 1.95, 0.44], look: [0.18, 2.2, -0.32], mode: 'viewpoint' },
      { name: '花厅长窗俯袖珍园', subtitle: '微园全览', description: '自端本花厅前廊俯赏390平米水石半亭精绝布局。', cam: [-0.22, 2.3, -0.34], look: [0.15, 1.8, 0.16], mode: 'viewpoint' },
      { name: '园门初启框清池', subtitle: '抑扬框景', description: '穿大观弄入月洞，框出方曲清池、贴壁湖石与端本花厅。', cam: [0.0, 1.65, 1.15], look: [0.02, 2.0, -0.3], mode: 'framing' },
      { name: '映石半亭贴波赏峰', subtitle: '幽隅清趣', description: '高视角俯瞰黎里袖珍端本园玲珑天地与连廊格局。', cam: [-0.72, 5.4, 0.7], look: [0.1, 1.8, -0.1], mode: 'viewpoint' },
    ],
  },

  // 32. 南社通讯处旧址 — 赐福堂正厅 courtyard_hall + 磨剑室 + rear lotus pool & poetry stele galleries
  'nanshe-jiuzhi': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '太湖石',
    gatePlaque: '赐福堂',
    mounds: [[0.54, -0.52, 0.22, 0.2, 0.12]],
    waters: [['e', 0.04, -0.34, 0.4, 0.24, 0.12]],
    dryPatches: [['moss', -0.56, -0.52, 0.24, 0.22]],
    structs: [
      ['hall_main', 0.0, 0.62, 180, '赐福堂正厅', '赐福堂', { scale: 1.0, variant: 'courtyard_hall', timber: 'nanmu' }],
      ['tower', 0.0, 0.14, 180, '磨剑室', '磨剑室', { scale: 0.94, variant: 'courtyard_hall' }],
      ['pavilion_square', -0.54, -0.46, 35, '黎川赏梅亭', '南社诗亭', { scale: 0.9 }],
      ['study', 0.54, -0.54, -35, '南社诗轩', '南社雅集', { scale: 0.88 }],
      ['pavilion_half', 0.74, 0.12, -90, '听荷半亭', '黎里清风', { scale: 0.86 }],
    ],
    passages: [
      ['gate_moon', 0.0, 0.36, 0, '乾隆砖雕仪门', '南社旧址', 0.94],
      ['gate_begonia', -0.26, -0.06, 0, '磨剑后园花门', '磨剑', 0.92],
      ['wall_lattice', -0.4, 0.36, 0, '后园隔墙西', undefined, 0.9],
      ['wall_lattice', 0.4, 0.36, 0, '后园隔墙东', undefined, 0.9],
      ['bridge_arch', 0.04, -0.34, 10, '荷池青石小桥', undefined, 0.88],
    ],
    corridorChains: [
      { anchor: 'ne', runX: 1, runZ: 2, name: '东壁诗碑廊', scale: 0.9 },
      { anchor: 'nw', runX: 1, runZ: 2, name: '西院短廊', scale: 0.9 },
      { anchor: 'sw', runX: 1, runZ: 2, name: '赐福西廊', scale: 0.9 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.44, -0.28, 1.12, undefined, '磨剑太湖石峰'],
      ['rock_scatter', -0.34, -0.32, 0.92],
      ['rock_yellow_hill', 0.46, 0.28, 0.96],
      ['rock_taihu_peak', -0.46, 0.26, 0.94],
      ['rock_scatter', -0.24, -0.58, 0.9],
    ],
    flora: [
      ['tree_maple', -0.58, -0.62, 1.16, '百年古银杏'],
      ['tree_maple', 0.62, 0.56, 1.14],
      ['tree_plum', 0.66, -0.64, 1.12, '南社红梅'],
      ['tree_plum', -0.62, -0.68, 1.1, '赏梅亭古梅'],
      ['tree_osmanthus', -0.54, 0.56, 1.12, '赐福古桂'],
      ['tree_osmanthus', 0.34, -0.66, 1.12],
      ['bamboo_grove', 0.72, 0.36, 1.12],
      ['bamboo_grove', -0.72, -0.02, 1.12],
      ['bamboo_grove', 0.72, -0.36, 1.1],
      ['tree_magnolia', 0.52, 0.56, 1.1, '西府海棠'],
      ['tree_pine', 0.28, -0.7, 1.12],
      ['tree_willow', -0.48, -0.24, 1.06],
      ['plant_banana', 0.34, 0.44, 1.02],
    ],
    lotus: [
      [-0.16, -0.38, 0.98],
      [0.24, -0.38, 0.96],
      [-0.14, -0.48, 0.92],
    ],
    ornaments: [
      ['lantern_stone', -0.22, 0.42],
      ['lantern_stone', 0.22, 0.42],
      ['lantern_stone', -0.22, -0.22],
      ['lantern_stone', 0.22, -0.22],
      ['stone_table', -0.46, -0.56, '南社诗桌'],
      ['stone_table', 0.44, 0.44, '赐福石几'],
    ],
    tour: [[0, 0.8], [0, 0.34], [0, -0.14], [0.04, -0.38], [-0.46, -0.46], [0.46, -0.42]],
    sightlines: [
      ['磨剑花门框后园荷池', '框景', [0.0, 1.65, -0.02], [0.24, 2.4, -0.48], '穿过磨剑室后园花门，荷池小桥与磨剑石峰静雅呈露。'],
      ['赐福堂轴线贯磨剑室', '对景', [0.0, 2.2, 0.4], [0.0, 3.2, 0.08], '中轴仰望砖雕仪门与磨剑室重檐。'],
      ['赏梅亭东望磨剑石峰', '对景', [-0.54, 2.4, -0.46], [0.44, 2.6, -0.34], '后园赏梅亭隔荷池望向如剑耸立的太湖石峰。'],
      ['后园石桥仰磨剑书楼', '对景', [0.04, 1.9, -0.6], [0.0, 3.4, 0.08], '自后园北岸透过荷池青石小拱桥南仰磨剑室重檐。'],
    ],
    viewpoints: [
      { name: '荷池青石桥映磨剑室', subtitle: '后园全景 · 南社故居', description: '立于后园北岸开阔池畔越荷池青石拱桥与磨剑太湖峰南仰磨剑室重檐全姿与东壁诗碑廊。', poeticQuote: '铁马金戈磨剑室，清风明月赐福堂', cam: [-0.22, 2.35, -0.66], look: [0.06, 3.3, 0.10], mode: 'viewpoint' },
      { name: '赐福堂前瞻砖门楼', subtitle: '明清仪景', description: '自后园东畔回望磨剑室、荷池与赏梅亭。', cam: [0.48, 2.6, -0.26], look: [-0.15, 2.4, -0.25], mode: 'viewpoint' },
      { name: '磨剑书窗框后园石', subtitle: '书斋框景', description: '透过磨剑后园花门框望荷池青石桥、磨剑太湖峰与南社古梅银杏。', cam: [-0.26, 1.48, 0.07], look: [-0.14, 2.1, -0.48], mode: 'framing' },
      { name: '后园荷亭仰书楼', subtitle: '全宅全景', description: '高处俯瞰赐福堂、磨剑室、东西诗廊与后园荷池完整轴线。', cam: [-0.74, 7.4, -0.7], look: [0.05, 2.0, 0.1], mode: 'viewpoint' },
    ],
  },

  // 33. 尚志堂吴宅 — 尚志堂主厅 courtyard_hall + East viewing pool & craft museum galleries
  'shangzhitang-wuzhai': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'begonia',
    rockery: '太湖石',
    gatePlaque: '尚志堂',
    mounds: [[0.56, -0.48, 0.24, 0.22, 0.14]],
    waters: [['e', 0.36, -0.02, 0.3, 0.36, 0.13]],
    dryPatches: [
      ['moss', 0.54, -0.44, 0.28, 0.28],
      ['moss', 0.18, 0.64, 0.22, 0.2],
      ['paving', -0.48, -0.56, 0.26, 0.2],
    ],
    structs: [
      ['hall_mandarin', -0.44, 0.04, 180, '尚志堂主厅', '尚志堂', { scale: 1.06, variant: 'courtyard_hall' }],
      ['hall_main', -0.44, 0.56, 180, '吴宅仪门厅', '乾隆砖雕', { scale: 0.98, variant: 'courtyard_hall', timber: 'chestnut' }],
      ['hall_mandarin', 0.38, -0.54, 0, '巧艺鸳鸯花厅', '巧夺天工', { scale: 0.94, timber: 'chestnut' }],
      ['pavilion_half', 0.74, 0.02, -90, '映池半亭', '苏工遗韵', { scale: 0.88, timber: 'chestnut' }],
      ['study', -0.46, -0.54, 0, '苏工书斋', '工艺遗珍', { scale: 0.92, variant: 'courtyard_hall', timber: 'chestnut' }],
      ['waterside_lounge', 0.42, 0.56, 180, '雅石水榭', '吴门百工', { scale: 0.88, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_begonia', -0.02, 0.08, 90, '宅园海棠门', '巧夺天工', 0.96],
      ['wall_lattice', -0.02, -0.42, 90, '东园漏窗墙', undefined, 0.96],
      ['wall_lattice', -0.02, 0.56, 90, '南院隔墙', undefined, 0.96],
      ['bridge_arch', 0.36, 0.0, 12, '后园石桥', undefined, 0.9, 'chestnut'],
    ],
    corridorChains: [
      { anchor: 'se', runX: 1, runZ: 2, name: '后园观石廊', timber: 'chestnut', scale: 0.94 },
      { anchor: 'sw', runX: 1, runZ: 3, name: '吴宅西备廊', timber: 'chestnut', scale: 0.94 },
      { anchor: 'ne', runX: 1, runZ: 1, name: '巧艺北廊', timber: 'chestnut', scale: 0.92 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.56, -0.34, 1.12, undefined, '巧艺太湖峰'],
      ['rock_yellow_hill', 0.66, 0.32, 0.98],
      ['rock_scatter', 0.58, 0.32, 0.96],
      ['rock_taihu_peak', -0.2, -0.42, 0.98],
      ['rock_scatter', 0.16, -0.38, 0.94],
    ],
    flora: [
      ['tree_maple', -0.7, -0.58, 1.18, '吴宅古银杏'],
      ['tree_maple', 0.68, -0.38, 1.14],
      ['tree_magnolia', 0.14, -0.66, 1.16, '白玉兰'],
      ['tree_magnolia', -0.22, 0.36, 1.14, '天井玉兰'],
      ['tree_osmanthus', -0.7, 0.36, 1.16, '百年丹桂'],
      ['tree_osmanthus', 0.66, 0.58, 1.14],
      ['tree_plum', 0.68, -0.66, 1.12],
      ['tree_plum', -0.68, 0.64, 1.1],
      ['bamboo_grove', 0.18, 0.68, 1.14],
      ['bamboo_grove', 0.74, -0.22, 1.14],
      ['bamboo_grove', -0.74, -0.22, 1.12],
      ['tree_pine', -0.22, -0.68, 1.16, '古罗汉松'],
      ['tree_willow', 0.14, -0.36, 1.06],
      ['plant_banana', -0.18, -0.24, 1.04],
    ],
    lotus: [
      [0.32, -0.2, 1.02],
      [0.42, 0.22, 1.02],
      [0.24, 0.14, 0.96],
    ],
    ornaments: [
      ['lantern_stone', -0.44, 0.3],
      ['lantern_stone', -0.44, -0.26],
      ['lantern_stone', 0.16, 0.14],
      ['lantern_stone', 0.54, 0.18],
      ['stone_table', 0.22, -0.44, '巧艺石桌'],
      ['stone_table', -0.24, 0.56, '尚志石几'],
    ],
    tour: [[-0.44, 0.8], [-0.44, 0.3], [-0.02, 0.08], [0.36, 0.0], [0.38, -0.38], [0.58, 0.42]],
    sightlines: [
      ['花门框后园池石半亭', '框景', [-0.22, 1.65, 0.08], [0.58, 2.2, 0.02], '穿过宅园海棠门框，观池石桥与映池半亭幽然呈现。'],
      ['鸳鸯花厅南望观水池', '对景', [0.38, 2.2, -0.42], [0.36, 1.8, 0.3], '后园鸳鸯花厅南临清池，远对雅石水榭与观石廊。'],
      ['尚志堂轴线礼序', '对景', [-0.44, 2.4, 0.42], [-0.44, 2.8, -0.36], '五进乾隆官宅轴线庄重森严。'],
      ['后园石桥望巧艺花厅', '对景', [0.34, 1.95, 0.32], [0.38, 2.4, -0.56], '自雅石水榭平视后园青石拱桥圆拱倒影与巧艺鸳鸯花厅。'],
    ],
    viewpoints: [
      { name: '东园石拱桥映巧艺厅', subtitle: '后园全景 · 巧夺天工', description: '步入东后园西南池畔北望后园青石拱桥、巧艺太湖峰、翠竹池坡与巧艺鸳鸯花厅全姿。', poeticQuote: '尚志传家承盛世，巧工夺造耀姑苏', cam: [0.16, 2.2, 0.36], look: [0.42, 2.45, -0.38], mode: 'viewpoint' },
      { name: '砖雕门楼仰盛清', subtitle: '工艺仰景', description: '立于尚志堂天井仰赏乾隆门楼与大木构。', cam: [-0.44, 2.6, 0.34], look: [-0.44, 2.8, -0.2], mode: 'viewpoint' },
      { name: '鸳鸯厅窗框后园峰', subtitle: '厅窗框景', description: '透过南门月洞框望尚志堂大宅与东后园清池。', cam: [0.0, 1.65, 1.14], look: [0.0, 2.4, -0.2], mode: 'framing' },
      { name: '半亭游廊观瓦海', subtitle: '园廊俯仰', description: '自东北高处俯瞰吴宅西主宅、连廊与东侧观赏池园。', cam: [0.74, 7.8, -0.68], look: [-0.15, 2.0, 0.1], mode: 'viewpoint' },
    ],
  },

  // 34. 全晋会馆 — 全晋清代古戏台 ornate guild stage courtyard_hall, East Peony Pavilion garden & dual couplets
  'quanjin-huiguan': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'vermilion',
    lattice: 'begonia',
    rockery: '太湖石',
    gatePlaque: '全晋会馆',
    mounds: [[0.56, -0.48, 0.24, 0.22, 0.14]],
    waters: [['e', 0.42, 0.08, 0.32, 0.42, 0.15]],
    dryPatches: [
      ['moss', 0.48, -0.48, 0.28, 0.26],
      ['moss', 0.22, 0.56, 0.24, 0.22],
      ['moss', -0.68, -0.58, 0.24, 0.22],
    ],
    structs: [
      ['tower', -0.44, 0.44, 180, '全晋清代古戏台', '全晋古戏台', { scale: 1.04, variant: 'courtyard_hall' }],
      ['hall_mandarin', -0.44, -0.5, 0, '关帝大殿·昆曲厅', '水磨调韵', { scale: 1.06, variant: 'courtyard_hall', coupletUpper: '晋韵吴风汇古台', coupletLower: '昆腔笛影绕苏园' }],
      ['waterside_lounge', 0.44, -0.46, 0, '听曲水榭', '听曲水榭', { scale: 0.96, timber: 'vermilion', coupletUpper: '原来姹紫嫣红开遍', coupletLower: '似这般都付与断井颓垣' }],
      ['pavilion_half', 0.74, 0.24, -90, '惊梦半亭', '惊梦', { scale: 0.88, timber: 'vermilion' }],
      ['study', 0.46, 0.58, -145, '牡丹亭花轩', '游园惊梦', { scale: 0.9, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_moon', 0.06, 0.28, 90, '惊梦月洞门', '游园惊梦', 0.96],
      ['wall_lattice', 0.06, -0.24, 90, '会馆昆韵花墙', undefined, 0.96],
      ['bridge_arch', 0.42, 0.08, 12, '东园曲池石桥', undefined, 0.88, 'chestnut'],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 3, name: '西二层看楼回廊', scale: 0.94 },
      { anchor: 'sw', runX: 1, runZ: 2, name: '晋商南看廊', scale: 0.94 },
      { anchor: 'ne', runX: 1, runZ: 2, name: '东园惊梦廊', timber: 'chestnut', scale: 0.92 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.58, -0.24, 1.2, undefined, '牡丹亭太湖峰'],
      ['rock_cave', 0.62, 0.42, 1.12, undefined, '惊梦石洞'],
      ['rock_scatter', 0.22, 0.52, 0.94],
      ['rock_taihu_peak', 0.2, -0.34, 1.02],
      ['rock_scatter', -0.2, -0.14, 0.92],
    ],
    flora: [
      ['tree_plum', 0.22, -0.62, 1.16, '牡丹红梅'],
      ['tree_plum', 0.68, -0.44, 1.12, '惊梦红梅'],
      ['tree_plum', 0.24, 0.64, 1.12],
      ['tree_osmanthus', -0.7, -0.62, 1.16, '会馆百年桂'],
      ['tree_osmanthus', 0.66, -0.64, 1.14],
      ['bamboo_grove', 0.74, -0.62, 1.14, '惊梦翠竹'],
      ['bamboo_grove', 0.7, 0.6, 1.14, '东隅修竹'],
      ['bamboo_grove', -0.74, 0.62, 1.12],
      ['plant_banana', 0.18, 0.56, 1.06, '听曲芭蕉'],
      ['plant_banana', 0.18, -0.18, 1.04],
      ['tree_maple', -0.7, 0.52, 1.14],
      ['tree_pine', -0.2, -0.68, 1.16],
      ['tree_willow', 0.66, -0.02, 1.04],
      ['tree_magnolia', -0.2, 0.64, 1.1],
    ],
    lotus: [
      [0.42, -0.16, 1.05],
      [0.44, 0.3, 1.05],
      [0.32, 0.26, 0.96],
    ],
    ornaments: [
      ['lantern_stone', -0.44, 0.06],
      ['lantern_stone', -0.44, -0.2],
      ['lantern_stone', -0.2, 0.28],
      ['lantern_stone', 0.22, 0.34],
      ['stone_table', 0.24, -0.34, '品曲石桌'],
      ['stone_table', -0.22, -0.02, '听戏石几'],
    ],
    tour: [[-0.44, 0.78], [-0.44, 0.06], [-0.44, -0.28], [0.06, 0.28], [0.42, 0.08], [0.44, -0.34]],
    sightlines: [
      ['惊梦月洞框东池水榭', '框景', [-0.14, 1.65, 0.28], [0.5, 2.4, -0.22], '穿过东墙惊梦月洞，牡丹亭曲池与太湖石峰尽入眼帘。'],
      ['昆曲厅南瞻古戏台藻井', '对景', [-0.44, 2.4, -0.32], [-0.44, 3.6, 0.44], '北面正殿广场正对金漆螺旋藻井清代古戏台。'],
      ['听曲水榭望东池半亭', '对景', [0.44, 2.2, -0.34], [0.74, 2.2, 0.24], '东园听曲水榭隔曲池望向惊梦半亭与红梅。'],
      ['东园拱桥赏听曲水榭', '对景', [0.22, 1.95, 0.32], [0.44, 2.2, -0.46], '立于牡丹亭花轩北阶透过东园青石拱桥望向听曲水榭。'],
    ],
    viewpoints: [
      { name: '东园曲池拱桥映听曲', subtitle: '曲池全景 · 游园惊梦', description: '步入东园月洞内侧池畔北望青石拱桥、巍峨牡丹亭太湖石洞、红梅与朱漆听曲水榭全貌。', poeticQuote: '晋韵吴风汇古台，昆腔笛影绕苏园', cam: [0.22, 2.25, 0.42], look: [0.46, 2.55, -0.34], mode: 'viewpoint' },
      { name: '戏台广场仰观藻井', subtitle: '国宝戏台', description: '立于露天戏场仰观金碧全晋清代古戏台与东西看廊。', cam: [-0.44, 2.6, -0.12], look: [-0.44, 3.4, 0.44], mode: 'viewpoint' },
      { name: '东园月洞框水榭石', subtitle: '惊梦框景', description: '透过南门月洞框望全晋古戏台与东园水石小筑。', cam: [0.0, 1.65, 1.14], look: [0.05, 2.4, -0.2], mode: 'framing' },
      { name: '二层看廊俯听昆韵', subtitle: '看楼视角', description: '高视角俯览全晋会馆戏场、连绵看廊与东侧水石小园。', cam: [0.74, 7.8, -0.66], look: [-0.15, 2.0, 0.12], mode: 'viewpoint' },
    ],
  },

  // 35. 忠王府 — 3-axis Taiping palace courtyard_hall + 文徵明手植五百年古紫藤 West Garden & continuous galleries
  'zhongwang-fu': {
    gridSize: 30,
    baseCell: 'paving',
    timber: 'vermilion',
    lattice: 'rhombus',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '忠王府',
    mounds: [[-0.58, -0.48, 0.24, 0.22, 0.14]],
    waters: [['e', -0.46, 0.12, 0.34, 0.42, 0.13]],
    dryPatches: [
      ['moss', -0.48, -0.5, 0.34, 0.3],
      ['moss', -0.66, 0.16, 0.22, 0.28],
      ['moss', -0.28, 0.58, 0.28, 0.24],
      ['moss', 0.56, -0.56, 0.24, 0.22],
      ['moss', 0.56, 0.56, 0.24, 0.22],
    ],
    structs: [
      ['hall_mandarin', 0.26, -0.48, 0, '忠王府大殿', '忠王府', { scale: 1.14, variant: 'courtyard_hall' }],
      ['hall_main', 0.26, 0.18, 180, '彩画古戏台', '古戏台', { scale: 1.04, variant: 'courtyard_hall' }],
      ['hall_main', 0.26, 0.62, 180, '王府仪门殿', '太平遗迹', { scale: 0.98, variant: 'courtyard_hall' }],
      ['waterside_lounge', -0.48, -0.24, 0, '西园水榭', '文藤遗韵', { scale: 0.98, timber: 'chestnut' }],
      ['pavilion_hex', -0.6, 0.56, 45, '紫藤亭', '衡山古藤', { scale: 0.94, timber: 'chestnut' }],
      ['study', -0.48, -0.62, 0, '衡山书轩', '五百古藤', { scale: 0.92, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_moon', -0.06, 0.36, 90, '西园月洞门', '文藤院', 0.98],
      ['wall_lattice', -0.06, -0.24, 90, '王府西园花墙', undefined, 0.98],
      ['wall_lattice', -0.06, 0.62, 90, '南庭隔墙', undefined, 0.96],
      ['bridge_arch', -0.46, 0.12, 12, '西园青石拱桥', undefined, 0.92, 'chestnut'],
      ['corridor_straight', -0.20, -0.16, 90, '文徵明手植明代古紫藤架', '五百古藤', 0.92, 'chestnut', 'wisteria_arbor'],
    ],
    corridorChains: [
      { anchor: 'ne', runX: 1, runZ: 4, name: '东路彩画长廊', scale: 0.96 },
      { anchor: 'se', runX: 1, runZ: 2, name: '王府南彩廊', scale: 0.94 },
      { anchor: 'nw', runX: 1, runZ: 3, name: '文徵明古紫藤花架廊', timber: 'chestnut', scale: 0.96 },
      { anchor: 'sw', runX: 2, runZ: 2, name: '西园文藤南廊', timber: 'chestnut', scale: 0.94 },
    ],
    rocks: [
      ['rock_taihu_peak', -0.62, -0.44, 1.16, undefined, '文藤太湖主峰'],
      ['rock_cave', -0.20, 0.62, 1.04, undefined, '西园石洞'],
      ['rock_scatter', -0.66, 0.28, 0.98],
      ['rock_taihu_peak', -0.22, -0.44, 1.02],
      ['rock_scatter', 0.54, 0.34, 0.96],
      ['rock_yellow_hill', 0.56, -0.18, 1.0],
    ],
    flora: [
      ['tree_plum', -0.22, -0.38, 1.24, '文徵明手植五百古紫藤'],
      ['tree_plum', -0.68, 0.04, 1.22, '百年紫藤花瀑'],
      ['tree_magnolia', -0.34, 0.56, 1.18, '衡山古紫藤花冠'],
      ['tree_magnolia', -0.28, -0.58, 1.18, '北庭古紫藤'],
      ['tree_maple', 0.68, -0.64, 1.22, '王府古银杏'],
      ['tree_maple', 0.46, 0.24, 1.18, '戏台丹枫'],
      ['tree_maple', 0.08, -0.02, 1.16, '中庭霜枫'],
      ['tree_maple', -0.24, 0.18, 1.14, '西池丹枫'],
      ['tree_maple', -0.7, -0.64, 1.18, '西院古银杏'],
      ['tree_pine', -0.22, -0.7, 1.2, '西园古樟'],
      ['tree_pine', 0.62, -0.36, 1.18],
      ['tree_osmanthus', 0.66, 0.58, 1.18, '老丹桂'],
      ['tree_osmanthus', 0.54, -0.64, 1.16],
      ['tree_plum', -0.72, -0.48, 1.16, '西院红梅'],
      ['tree_plum', 0.46, -0.14, 1.16, '忠王府红梅'],
      ['tree_plum', 0.58, 0.42, 1.12],
      ['tree_magnolia', 0.10, 0.28, 1.14, '王府古紫藤玉兰'],
      ['bamboo_grove', 0.04, -0.7, 1.16],
      ['bamboo_grove', -0.74, 0.34, 1.16, '西院修竹'],
      ['bamboo_grove', 0.74, 0.14, 1.14],
      ['bamboo_grove', -0.22, 0.68, 1.14],
      ['tree_willow', -0.68, 0.24, 1.06],
      ['plant_banana', -0.24, -0.28, 1.04],
      ['plant_banana', 0.52, -0.02, 1.02],
    ],
    lotus: [
      [-0.46, -0.06, 1.08],
      [-0.48, 0.32, 1.1],
      [-0.32, 0.28, 1.02],
      [-0.58, 0.08, 1.0],
    ],
    ornaments: [
      ['lantern_stone', 0.26, -0.14],
      ['lantern_stone', 0.26, 0.44],
      ['lantern_stone', 0.44, 0.42],
      ['lantern_stone', -0.26, 0.32],
      ['lantern_stone', -0.34, -0.36],
      ['lantern_stone', 0.08, -0.14],
      ['stone_table', -0.34, -0.5, '文藤棋桌'],
      ['stone_table', 0.54, 0.52, '王府石几'],
    ],
    tour: [[0.26, 0.82], [0.26, 0.36], [0.26, -0.2], [-0.06, 0.24], [-0.46, 0.12], [-0.48, -0.36]],
    sightlines: [
      ['西园月洞框文氏古紫藤', '框景', [0.14, 1.65, 0.24], [-0.64, 2.8, 0.04], '穿过西园月洞门框，五百年文徵明手植紫藤与西池水榭如诗呈现。'],
      ['忠王府大殿对彩画戏台', '对景', [0.26, 2.6, -0.32], [0.26, 2.8, 0.18], '太平王府三轴中路大殿与彩画古戏台威严对峙。'],
      ['西园水榭望古石紫藤', '对景', [-0.48, 2.2, -0.24], [-0.6, 2.8, 0.56], '西花园水榭南越清池望向紫藤亭与湖石。'],
      ['西园石桥映五百古藤', '对景', [-0.28, 1.95, 0.38], [-0.48, 2.4, -0.24], '立于紫藤亭畔透过西园青石拱桥北望文徵明古紫藤与西园水榭。'],
    ],
    viewpoints: [
      { name: '西园石拱桥与文氏古藤', subtitle: '紫藤花架 · 朱殿映园', description: '步入西花园紫藤池畔东北望青石单孔拱桥、盛放五百古紫藤花架、太湖石峰与东路朱漆忠王府大殿重檐。', poeticQuote: '五百年紫藤犹绽明代春，一万里风雨长留忠王殿', cam: [-0.40, 2.35, 0.48], look: [-0.06, 2.9, -0.34], mode: 'viewpoint' },
      { name: '古戏台前览苏彩画', subtitle: '王府殿景', description: '立于王府中轴庭院丹枫红梅与紫藤荫下，仰瞻彩画古戏台与朱漆忠王府大殿。', cam: [0.44, 2.55, 0.36], look: [0.22, 2.8, -0.32], mode: 'viewpoint' },
      { name: '紫藤廊洞框五百藤', subtitle: '古藤框景', description: '由西园月洞门框望五百年文徵明古紫藤花架、荷池拱桥与霜枫红梅。', cam: [0.045, 1.48, 0.36], look: [-0.48, 2.15, 0.28], mode: 'framing' },
      { name: '西园清池赏湖石亭', subtitle: '池山幽境', description: '高角度俯览西花园池石紫藤、连绵花廊与东路王府大殿群。', cam: [-0.74, 8.6, -0.7], look: [0.12, 2.2, 0.12], mode: 'viewpoint' },
    ],
  },

  // 36. 墨客园 — 墨客堂, koi curved pond, continuous galleries & Pingjiang literati ambiance
  'moke-yuan': {
    gridSize: 22,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '墨客园',
    mounds: [[-0.52, -0.18, 0.22, 0.24, 0.13]],
    waters: [['e', 0.02, 0.04, 0.38, 0.34, 0.15]],
    dryPatches: [
      ['moss', -0.52, 0.5, 0.24, 0.22],
      ['paving', 0.52, 0.54, 0.24, 0.2],
    ],
    structs: [
      ['hall_main', 0.0, -0.56, 0, '墨客堂', '墨客园', { scale: 1.0 }],
      ['waterside_lounge', 0.52, 0.04, -90, '听雨轩', '听雨轩', { scale: 0.96, timber: 'vermilion' }],
      ['pavilion_half', -0.74, 0.36, 90, '品石半亭', '品石', { scale: 0.86 }],
      ['study', 0.5, 0.56, -145, '平江雅斋', '墨香清韵', { scale: 0.86 }],
    ],
    passages: [
      ['bridge_arch', 0.02, 0.04, 15, '锦鲤曲池石桥', undefined, 0.88],
      ['gate_begonia', -0.36, -0.42, 45, '墨香花门', '清轩', 0.9],
      ['wall_lattice', 0.38, -0.44, -45, '书画漏窗墙', undefined, 0.88],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '品石曲廊', scale: 0.88 },
      { anchor: 'ne', runX: 1, runZ: 2, name: '东壁书画廊', scale: 0.88 },
      { anchor: 'sw', runX: 1, runZ: 1, name: '平江南廊', scale: 0.86 },
    ],
    rocks: [
      ['rock_taihu_peak', -0.5, -0.18, 1.16, undefined, '品石主峰'],
      ['rock_scatter', -0.48, 0.38, 0.92],
      ['rock_yellow_hill', 0.38, 0.36, 1.04, undefined, '听雨假山崖'],
      ['rock_taihu_peak', 0.38, -0.32, 1.06, undefined, '听雨峭峰'],
      ['rock_scatter', -0.34, -0.38, 0.88],
    ],
    flora: [
      ['tree_maple', -0.58, -0.42, 1.12, '羽毛红枫'],
      ['tree_maple', 0.64, -0.44, 1.1, '庭院丹枫'],
      ['bamboo_grove', -0.72, 0.08, 1.12, '壁影翠竹'],
      ['bamboo_grove', 0.72, -0.62, 1.1],
      ['bamboo_grove', -0.68, 0.66, 1.1],
      ['plant_banana', 0.66, 0.34, 1.06, '听雨芭蕉'],
      ['plant_banana', -0.32, -0.56, 1.02],
      ['tree_plum', 0.56, -0.64, 1.08, '古梅'],
      ['tree_plum', -0.56, -0.64, 1.06],
      ['tree_osmanthus', -0.46, 0.64, 1.1, '百年桂'],
      ['tree_pine', 0.32, -0.68, 1.1],
      ['tree_willow', -0.56, 0.24, 0.96],
    ],
    lotus: [
      [-0.18, -0.08, 1.0],
      [0.2, 0.18, 0.98],
    ],
    ornaments: [
      ['lantern_stone', 0.24, -0.4],
      ['lantern_stone', -0.24, -0.4],
      ['lantern_stone', -0.22, 0.54],
      ['stone_table', -0.44, 0.52, '古琴石桌'],
      ['stone_table', 0.44, -0.38, '书画石几'],
    ],
    tour: [[0, 0.76], [0.36, 0.42], [0.02, 0.04], [-0.4, 0.36], [0.0, -0.38]],
    sightlines: [
      ['墨客堂南望锦鲤曲池', '对景', [0.0, 2.0, -0.4], [0.02, 1.8, 0.04], '墨客堂南窗平览锦鲤曲池、石桥与西壁太湖石峰。'],
      ['南门月洞框听雨墨客', '框景', [0.0, 1.65, 1.14], [0.0, 2.2, -0.42], '南月门框收曲池锦鲤与墨客正堂。'],
      ['听雨轩西望品石主峰', '对景', [0.52, 2.0, 0.04], [-0.5, 2.4, -0.18], '东岸听雨轩西眺太湖峭峰与红枫翠竹。'],
      ['锦鲤石桥映听雨轩', '对景', [-0.26, 1.9, 0.34], [0.52, 2.2, 0.04], '立于品石半亭畔透过曲池青石拱桥东望听雨轩与芭蕉竹影。'],
    ],
    viewpoints: [
      { name: '锦鲤拱桥近赏墨客堂', subtitle: '水庭全景 · 听雨轩崖', description: '步入南岸开阔池畔越锦鲤青石拱桥东北望朱檐飞翘听雨轩、嵯峨太湖叠石与墨客正堂。', poeticQuote: '平江深巷藏新绿，墨客清轩满古香', cam: [-0.30, 2.15, 0.48], look: [0.22, 2.35, -0.22], mode: 'viewpoint' },
      { name: '墨客堂前揽碧池', subtitle: '主厅平眺', description: '立于墨客堂前廊俯览曲池、石桥与品石半亭。', cam: [-0.2, 2.4, -0.34], look: [0.15, 1.8, 0.2], mode: 'viewpoint' },
      { name: '品石漏窗框听雨轩', subtitle: '长廊框景', description: '自南门月洞框望锦鲤曲池、听雨轩与墨客堂。', cam: [0.0, 1.65, 1.15], look: [0.02, 2.1, -0.35], mode: 'framing' },
      { name: '听雨轩栏赏红枫石', subtitle: '贴水清韵', description: '高角俯瞰平江墨客园幽静水石格局与连绵廊院。', cam: [0.7, 6.4, -0.66], look: [-0.1, 1.8, 0.12], mode: 'viewpoint' },
    ],
  },

  // 37. 揖秀园 — 揖秀厅, Wuqufang ancient-well mansion, stepped-stone waterside pond & connected galleries
  'yixiu-yuan': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '湖石黄石并用',
    cloudWalls: true,
    gatePlaque: '揖秀园',
    mounds: [[0.52, -0.5, 0.22, 0.2, 0.13]],
    waters: [['e', 0.02, -0.02, 0.38, 0.32, 0.13]],
    dryPatches: [
      ['moss', -0.5, -0.48, 0.24, 0.22],
      ['paving', 0.54, 0.56, 0.22, 0.2],
    ],
    structs: [
      ['study', -0.04, -0.56, 0, '揖秀厅', '揖秀园', { scale: 0.98 }],
      ['hall_main', 0.04, 0.62, 180, '吴趋古井老厅', '吴趋清韵', { scale: 0.9, variant: 'courtyard_hall' }],
      ['waterside_lounge', -0.48, -0.04, 90, '映秀水阁', '映秀水阁', { scale: 0.94 }],
      ['pavilion_square', 0.54, -0.52, -35, '秀峰四角亭', '秀峰亭', { scale: 0.9, yOff: 0.62 }],
      ['study', 0.54, 0.56, -145, '吴趋书轩', '姑苏一庭春', { scale: 0.88 }],
    ],
    passages: [
      ['gate_moon', 0.0, 0.26, 0, '古井院月洞门', '揖秀', 0.94],
      ['wall_lattice', -0.42, 0.26, 0, '古井海棠花墙', undefined, 0.92],
      ['wall_lattice', 0.42, 0.26, 0, '东庭漏窗墙', undefined, 0.92],
      ['stepping_stones', 0.02, 0.0, 12, '叠石水际汀步', undefined, 0.9],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '西北折廊', scale: 0.9 },
      { anchor: 'ne', runX: 1, runZ: 2, name: '东廊长卷', scale: 0.9 },
      { anchor: 'sw', runX: 1, runZ: 1, name: '吴趋前廊', scale: 0.9 },
    ],
    rocks: [
      ['rock_yellow_hill', 0.48, -0.24, 1.06, undefined, '秀峰黄石崖'],
      ['rock_taihu_peak', 0.44, 0.14, 1.06, undefined, '东岸湖石峰'],
      ['rock_scatter', -0.26, -0.28, 0.96, undefined, '阶石水岸'],
      ['rock_scatter', 0.44, 0.14, 0.92, undefined, '亲水阶石'],
      ['rock_taihu_peak', -0.34, -0.54, 0.96],
    ],
    flora: [
      ['tree_pine', -0.30, -0.34, 1.18, '揖秀迎客古松'],
      ['tree_osmanthus', -0.6, -0.58, 1.16, '百年老香樟桂'],
      ['tree_osmanthus', 0.54, 0.36, 1.12, '庭院金桂'],
      ['tree_maple', 0.68, -0.64, 1.14, '秋枫'],
      ['tree_maple', -0.22, -0.32, 1.12, '揖秀红枫'],
      ['tree_maple', -0.68, 0.18, 1.12],
      ['plant_banana', -0.66, 0.44, 1.06, '墙角芭蕉'],
      ['plant_banana', 0.28, -0.48, 1.02],
      ['bamboo_grove', 0.72, 0.46, 1.14, '修竹'],
      ['bamboo_grove', -0.72, -0.28, 1.12],
      ['bamboo_grove', 0.72, -0.22, 1.12],
      ['tree_magnolia', -0.44, 0.64, 1.12],
      ['tree_plum', 0.18, -0.68, 1.1],
      ['tree_plum', 0.30, -0.34, 1.1, '池畔红梅'],
      ['tree_willow', 0.42, -0.30, 1.06],
    ],
    lotus: [
      [-0.14, -0.1, 1.02],
      [0.18, 0.08, 1.0],
      [0.06, -0.18, 0.96],
    ],
    ornaments: [
      ['stone_table', -0.32, 0.42, '吴趋百年青石古井'],
      ['stone_table', 0.34, -0.44, '揖秀石桌'],
      ['lantern_stone', 0.26, 0.42],
      ['lantern_stone', -0.22, -0.38],
      ['lantern_stone', 0.22, -0.38],
      ['lantern_stone', -0.26, 0.14],
    ],
    tour: [[0, 0.78], [-0.26, 0.44], [0.0, 0.26], [0.02, 0.0], [-0.42, -0.04], [-0.04, -0.38], [0.46, -0.36]],
    sightlines: [
      ['月洞框叠石碧池揖秀厅', '框景', [0.0, 1.65, 0.44], [-0.04, 2.2, -0.56], '穿古井院月洞门，阶石清池与揖秀厅完整入画。'],
      ['揖秀厅南望古井老宅', '对景', [-0.04, 2.2, -0.4], [0.04, 2.4, 0.56], '揖秀厅隔叠石池岸与映秀水阁南北对景。'],
      ['水阁东望秀峰四角亭', '对景', [-0.48, 2.0, -0.04], [0.54, 2.8, -0.52], '映秀水阁隔水眺望东北假山四角亭。'],
      ['古井前庭望月洞幽园', '框景', [-0.22, 1.7, 0.44], [0.02, 2.2, -0.36], '自吴趋古井旁透过中墙月洞望入碧池汀步与揖秀厅。'],
    ],
    viewpoints: [
      { name: '叠石汀步映秀水阁', subtitle: '水庭全景 · 古松秀亭', description: '步入古井月洞北侧水庭东南畔西北望叠石汀步、临水苍劲古松、映秀水阁飞檐与揖秀厅。', poeticQuote: '门接吴趋千载市，园收姑苏一庭春', cam: [0.34, 2.15, 0.14], look: [-0.26, 2.35, -0.32], mode: 'viewpoint' },
      { name: '揖秀厅廊俯明池', subtitle: '厅轩雅赏', description: '立于揖秀厅前廊俯瞰叠石岸线与映秀水阁。', cam: [0.16, 2.5, -0.36], look: [-0.2, 1.8, 0.18], mode: 'viewpoint' },
      { name: '折廊海棠窗框秀亭', subtitle: '长廊框景', description: '透过古井院月洞门框望碧池红莲、叠石汀步、秋枫红梅与秀峰四角亭。', cam: [0.04, 1.48, 0.34], look: [0.04, 2.05, -0.35], mode: 'framing' },
      { name: '古井前庭望砖门楼', subtitle: '老城追韵', description: '高角俯瞰吴趋坊揖秀园古井前院、连绵曲廊与后园山水。', cam: [-0.72, 7.4, -0.68], look: [0.1, 1.8, 0.14], mode: 'viewpoint' },
    ],
  },

  // 38. 延林园 — 延林书斋, shallow pebble creek, lakeside 湖石秀亭, flat curb & connected bamboo galleries
  'yanlin-yuan': {
    gridSize: 20,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '延林园',
    mounds: [[-0.60, -0.58, 0.18, 0.18, 0.08]],
    waters: [
      ['c', [[-0.56, 0.18], [-0.14, -0.06], [0.22, 0.22], [0.46, 0.12]], 0.1],
      ['e', 0.18, 0.18, 0.24, 0.2, 0.12],
    ],
    dryPatches: [
      ['paving', -0.06, -0.58, 0.3, 0.16],
      ['paving', -0.58, 0.56, 0.2, 0.18],
      ['moss', 0.52, 0.44, 0.26, 0.24],
    ],
    structs: [
      ['study', -0.06, -0.58, 0, '延林书斋', '延林园', { scale: 0.94 }],
      ['pavilion_hex', 0.48, -0.44, -40, '湖石秀亭', '湖石秀亭', { scale: 0.9 }],
      ['study', -0.58, 0.54, 145, '延翠小轩', '翠竹清流', { scale: 0.84 }],
      ['pavilion_half', 0.74, 0.42, -90, '清音小半亭', '清音亭', { scale: 0.84 }],
    ],
    passages: [
      ['stepping_stones', -0.14, -0.04, 25, '卵石浅溪汀步', undefined, 0.84],
      ['bridge_arch', 0.24, 0.2, -15, '锦溪小石桥', undefined, 0.84],
      ['gate_begonia', -0.36, -0.42, 45, '延林花门', '延翠', 0.88],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 1, runZ: 2, name: '竹韵漏窗短廊', scale: 0.84 },
      { anchor: 'ne', runX: 1, runZ: 1, name: '北隅花廊', scale: 0.82 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.54, -0.10, 1.06, undefined, '湖石秀亭主峰'],
      ['rock_taihu_peak', 0.52, 0.42, 1.0, undefined, '东南太湖峰'],
      ['rock_scatter', -0.36, 0.04, 0.88, undefined, '溪畔苔石'],
      ['rock_taihu_peak', 0.22, -0.50, 0.94, undefined, '延林配峰'],
    ],
    flora: [
      ['bamboo_grove', -0.62, -0.44, 1.08, '紫竹凤尾竹'],
      ['bamboo_grove', 0.68, -0.64, 1.06, '东壁翠竹'],
      ['bamboo_grove', -0.7, 0.34, 1.06],
      ['tree_maple', 0.54, -0.14, 1.06, '鸡爪槭红枫'],
      ['tree_maple', -0.62, 0.16, 1.04],
      ['tree_plum', 0.54, -0.64, 1.04, '茶梅腊梅'],
      ['tree_plum', -0.36, -0.68, 1.02],
      ['tree_pine', -0.34, 0.66, 1.06, '造型罗汉松'],
      ['tree_osmanthus', 0.42, 0.64, 1.04],
      ['plant_banana', 0.24, -0.52, 0.98],
    ],
    lotus: [
      [-0.24, -0.02, 0.86],
      [0.44, 0.12, 0.84],
    ],
    ornaments: [
      ['lantern_stone', -0.22, -0.36],
      ['lantern_stone', 0.22, -0.36],
      ['lantern_stone', 0.16, 0.54],
      ['stone_table', -0.5, -0.28, '延林石桌'],
    ],
    tour: [[0.14, 0.74], [-0.42, 0.36], [-0.14, -0.04], [0.24, 0.2], [0.5, 0.36], [-0.06, -0.38]],
    sightlines: [
      ['延林书斋望清音半亭', '对景', [-0.06, 2.0, -0.4], [0.74, 2.2, 0.42], '延林书斋南越卵石浅溪直望东南太湖石峰与清音半亭。'],
      ['南门月洞框曲溪书斋', '框景', [0.0, 1.65, 1.14], [-0.06, 2.1, -0.58], '南月门框出蜿蜒浅溪、汀步与延林书斋。'],
      ['竹韵短廊漏望红枫溪', '漏景', [-0.72, 1.9, 0.04], [0.54, 2.0, -0.14], '西壁短廊漏窗透望红枫太湖峰。'],
      ['锦溪小桥望延林书斋', '对景', [0.36, 1.85, 0.44], [-0.06, 2.2, -0.58], '立于东南清音半亭畔透过锦溪青石小拱桥北望延林书斋。'],
    ],
    viewpoints: [
      { name: '锦溪石拱桥映红枫', subtitle: '曲溪全景 · 湖石秀亭', description: '步入西南平阔池岸越曲溪汀步与锦溪石拱桥东北望玲珑湖石秀亭、嵯峨太湖峰与延林书斋。', poeticQuote: '半亩方庭延翠竹，一湾清流绕湖峰', cam: [-0.26, 2.05, 0.50], look: [0.24, 2.35, -0.26], mode: 'viewpoint' },
      { name: '竹韵漏窗筛红枫', subtitle: '微廊移步', description: '立于延林书斋前望卵石浅溪、石桥与清音半亭。', cam: [-0.24, 2.3, -0.34], look: [0.24, 1.8, 0.22], mode: 'viewpoint' },
      { name: '书斋花窗框曲溪亭', subtitle: '居家框景', description: '由南门月洞框望浅溪汀步与延林书斋。', cam: [0.0, 1.65, 1.15], look: [-0.04, 2.0, -0.35], mode: 'framing' },
      { name: '清音半亭俯锦溪', subtitle: '墙角清赏', description: '高视角俯瞰西北街延林园585平米精微溪庭与连廊。', cam: [-0.7, 5.6, -0.66], look: [0.1, 1.8, 0.14], mode: 'viewpoint' },
    ],
  },

  // 39. 芥舟园 — 芥舟书斋, Xishan Dongcai pocket square-curved pool, continuous lattice gallery & four-quadrant parity
  'jiezhou-yuan': {
    gridSize: 18,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    gatePlaque: '芥舟园',
    mounds: [[0.54, 0.04, 0.18, 0.2, 0.08]],
    waters: [
      ['r', 0.36, 0.28, 0.64, 0.64],
      ['e', -0.04, 0.02, 0.26, 0.2, 0.1],
    ],
    dryPatches: [
      ['moss', -0.46, 0.44, 0.22, 0.2],
      ['moss', 0.50, -0.26, 0.24, 0.28],
    ],
    structs: [
      ['study', -0.04, -0.58, 0, '芥舟书斋', '芥舟园', { scale: 0.9 }],
      ['pavilion_half', -0.74, -0.02, 90, '逍遥半亭', '逍遥斋', { scale: 0.84 }],
      ['pavilion_half', 0.74, -0.42, -90, '云根半亭', '西山云根', { scale: 0.82 }],
      ['pavilion_half', 0.62, 0.64, 180, '覆杯半亭', '覆杯沧海', { scale: 0.82 }],
    ],
    passages: [
      ['bridge_arch', -0.04, 0.02, 10, '一叶芥舟步桥', undefined, 0.82],
      ['wall_lattice', 0.66, 0.36, 90, '冰裂花窗短墙', undefined, 0.82],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 1, runZ: 2, name: '冰裂漏窗窄廊', scale: 0.8 },
      { anchor: 'nw', runX: 1, runZ: 1, name: '逍遥北短廊', scale: 0.8 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.54, -0.02, 1.1, undefined, '西山云根奇峰'],
      ['rock_yellow_hill', 0.46, -0.28, 0.96, undefined, '苔藓黄石崖'],
      ['rock_scatter', 0.44, 0.32, 0.86, undefined, '贴壁湖石'],
      ['rock_yellow_hill', -0.46, -0.46, 0.84],
    ],
    flora: [
      ['tree_pine', 0.56, -0.44, 1.14, '古树缠石老松'],
      ['tree_plum', 0.56, -0.62, 1.04, '老干蜡梅'],
      ['tree_plum', -0.34, -0.68, 1.0],
      ['bamboo_grove', -0.52, 0.46, 1.04, '壁影修竹'],
      ['bamboo_grove', 0.7, 0.24, 1.02],
      ['bamboo_grove', -0.7, -0.36, 1.02],
      ['tree_osmanthus', -0.56, -0.6, 1.04, '东蔡老桂'],
      ['tree_osmanthus', 0.44, 0.56, 1.02, '洞庭红橘'],
      ['tree_maple', 0.58, 0.46, 1.0],
      ['plant_banana', -0.34, 0.56, 0.94],
    ],
    lotus: [[0.22, 0.08, 0.82]],
    ornaments: [
      ['lantern_stone', 0.24, 0.44],
      ['lantern_stone', -0.24, 0.44],
      ['lantern_stone', -0.22, -0.38],
      ['stone_table', -0.42, -0.32, '道家石几'],
    ],
    tour: [[0, 0.72], [-0.42, 0.34], [-0.5, -0.04], [-0.04, 0.02], [-0.04, -0.38]],
    sightlines: [
      ['芥舟书斋悟覆杯微池', '对景', [-0.04, 2.0, -0.4], [0.54, 2.2, -0.02], '芥舟书斋南俯“覆杯”袖珍水池与东壁西山原产太湖奇峰。'],
      ['南门月洞框芥舟清池', '框景', [0.0, 1.65, 1.14], [0.0, 2.0, -0.36], '南月门框收覆杯微池、一步石桥与芥舟书斋。'],
      ['冰裂窄廊窥西山云根', '漏景', [-0.72, 1.9, 0.36], [0.54, 2.2, -0.02], '西侧冰裂漏窗窄廊透望太湖西山奇石壁峰。'],
      ['芥舟步桥映书斋孤峰', '对景', [-0.24, 1.85, 0.36], [0.22, 2.0, -0.28], '立于微池南岸低角平望一叶芥舟步桥圆拱与东壁云根奇峰。'],
    ],
    viewpoints: [
      { name: '一叶芥舟步桥近赏', subtitle: '庭院全景 · 覆杯沧海', description: '步入南岸开阔花庭平赏一叶芥舟石拱桥、苔藓黄石崖、古树云根奇峰与芥舟书斋全貌。', poeticQuote: '覆杯池小涵沧海，芥叶舟轻载白云', cam: [-0.24, 1.95, 0.50], look: [0.18, 2.2, -0.28], mode: 'viewpoint' },
      { name: '冰裂半廊窥云根', subtitle: '微廊移步', description: '立于西壁逍遥半亭望向东壁西山太湖奇峰与覆杯池。', cam: [-0.52, 2.2, 0.16], look: [0.35, 2.0, -0.05], mode: 'viewpoint' },
      { name: '书斋花窗悟芥舟', subtitle: '哲思框景', description: '自南门月洞框望覆杯清池、一叶步桥与芥舟书斋。', cam: [0.0, 1.65, 1.15], look: [0.04, 2.0, -0.3], mode: 'framing' },
      { name: '覆杯池畔观古村瓦', subtitle: '全园俯览', description: '高视角俯瞰西山东蔡200平米庄子芥舟微园与环廊。', cam: [0.72, 5.4, -0.68], look: [-0.1, 1.8, 0.1], mode: 'viewpoint' },
    ],
  },

  // 40. 石湖梅圃 — 范村梅亭, mountain stream across stone bridge into 映雪池 + ten-thousand-plum orchard
  'shihu-meipu': {
    gridSize: 30,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '黄石',
    cloudWalls: true,
    openSide: 'west',
    gatePlaque: '石湖梅圃',
    mounds: [
      [0.0, -0.56, 0.62, 0.28, 0.16],
      [-0.56, -0.14, 0.28, 0.28, 0.14],
    ],
    waters: [
      ['c', [[-0.54, -0.34], [-0.1, -0.02], [0.34, 0.34]], 0.11],
      ['e', 0.34, 0.34, 0.32, 0.26, 0.13],
    ],
    dryPatches: [
      ['paving', -0.46, 0.44, 0.28, 0.24],
      ['paving', 0.68, 0.34, 0.18, 0.24],
    ],
    structs: [
      ['pavilion_hex', 0.0, -0.58, 0, '范村梅亭', '范村遗韵', { scale: 1.06, yOff: 1.0, hasDougong: true }],
      [
        'study',
        -0.46,
        0.44,
        36,
        '暗香轩',
        '暗香轩',
        { scale: 1.0, coupletUpper: '千株香雪承范谱', coupletLower: '一塔晴云映石湖' },
      ],
      ['pavilion_square', 0.58, -0.44, -45, '楞伽望塔亭', '石湖赏梅', { scale: 0.96, yOff: 0.65 }],
      ['waterside_lounge', 0.64, 0.14, -90, '照水赏梅榭', '照水梅影', { scale: 0.94 }],
      ['pavilion_half', -0.76, -0.44, 90, '寻梅半亭', '疏影横斜', { scale: 0.88 }],
    ],
    passages: [
      ['bridge_arch', -0.1, -0.02, 32, '溪梅石桥', undefined, 0.96],
      ['stepping_stones', 0.14, 0.28, 20, '映雪池汀步', undefined, 0.88],
      ['wall_lattice', -0.34, 0.72, 0, '冰裂咏梅漏窗墙', undefined, 0.96],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 2, runZ: 3, name: '咏梅碑廊', scale: 0.98 },
      { anchor: 'se', runX: 2, runZ: 2, name: '映雪赏梅曲廊', scale: 0.98 },
      { anchor: 'nw', runX: 2, runZ: 2, name: '上方梅岭北廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_yellow_hill', -0.34, -0.46, 1.18, undefined, '上方梅岭黄石坡'],
      ['rock_yellow_hill', 0.36, -0.44, 1.14, undefined, '楞伽黄石叠坡'],
      ['rock_taihu_peak', -0.24, 0.26, 1.02, undefined, '暗香庭湖石'],
      ['rock_scatter', 0.12, 0.56, 0.98, undefined, '映雪黄石岸'],
      ['rock_scatter', 0.64, -0.1, 0.96, undefined, '溪畔梅石'],
    ],
    flora: [
      ['tree_plum', -0.6, -0.58, 1.24, '绿萼古梅'],
      ['tree_plum', -0.32, -0.14, 1.22, '朱砂红梅'],
      ['tree_plum', 0.28, -0.16, 1.22, '龙游古梅'],
      ['tree_plum', 0.54, 0.04, 1.2, '照水垂枝梅'],
      ['tree_plum', -0.18, -0.34, 1.18, '宫粉梅'],
      ['tree_plum', 0.44, -0.66, 1.18, '洒金老梅'],
      ['tree_plum', -0.52, -0.20, 1.16, '骨里红梅'],
      ['tree_plum', 0.18, 0.66, 1.16, '白玉蝶梅'],
      ['tree_pine', 0.26, -0.72, 1.22, '上方山古松'],
      ['tree_pine', -0.28, -0.72, 1.2, '范村古松'],
      ['bamboo_grove', -0.72, 0.56, 1.18, '早园竹'],
      ['bamboo_grove', 0.72, -0.18, 1.14, '梅岭翠竹'],
      ['bamboo_grove', -0.7, -0.42, 1.14],
      ['tree_maple', 0.68, -0.68, 1.16, '石湖红枫'],
      ['tree_willow', 0.56, 0.68, 1.06, '映雪垂柳'],
      ['tree_magnolia', -0.62, 0.34, 1.14, '玉兰映梅'],
      ['tree_osmanthus', 0.66, 0.66, 1.14, '上方金桂'],
    ],
    lotus: [
      [0.34, 0.34, 1.12],
      [0.44, 0.46, 1.04],
      [0.24, 0.44, 1.02],
    ],
    ornaments: [
      ['lantern_stone', -0.22, 0.38],
      ['lantern_stone', 0.12, 0.72],
      ['lantern_stone', -0.18, -0.46],
      ['lantern_stone', 0.48, -0.34],
      ['lantern_stone', 0.56, 0.56],
      ['stone_table', -0.54, -0.1, '赏梅石桌'],
      ['stone_table', 0.14, -0.52, '范村品茶石几'],
    ],
    tour: [[0, 0.82], [-0.42, 0.44], [-0.1, -0.02], [0.14, 0.28], [0.0, -0.38], [0.54, -0.36]],
    sightlines: [
      ['暗香轩北望范村梅亭', '对景', [-0.46, 2.2, 0.44], [0.0, 3.8, -0.58], '暗香轩越溪梅石桥仰望漫坡香雪梅林与山顶范村梅亭。'],
      ['南门框映雪溪桥梅海', '框景', [0.0, 1.65, 1.14], [0.0, 3.0, -0.45], '南月门框收映雪池、溪梅石桥与范村梅亭。'],
      ['照水梅榭西赏溪梅拱桥', '对景', [0.56, 2.2, 0.34], [-0.1, 2.2, -0.02], '立于东岸照水赏梅榭西眺映雪清池、照水垂枝梅与溪梅石拱桥。'],
      ['范村梅亭俯香雪石湖', '借景', [0.0, 4.4, -0.58], [0.34, 1.8, 0.34], '登范村梅亭南瞰千株梅海与映雪碧池。'],
    ],
    viewpoints: [
      { name: '映雪池畔照水梅', subtitle: '梅林借塔 · 宋塔香雪', description: '步入映雪池东南梅坡西望漫山红白古梅、映雪清池、溪梅石拱桥、暗香轩与西天远岫宋塔。', poeticQuote: '千株香雪承范谱，一塔晴云映石湖', cam: [0.54, 2.45, 0.46], look: [-0.36, 2.85, 0.16], mode: 'viewpoint' },
      { name: '溪梅石桥香雪近景', subtitle: '拱桥近赏 · 暗香浮动', description: '立于溪桥南畔低角平望溪梅单孔石拱桥倒影与漫山古梅。', poeticQuote: '千株香雪承范谱，一塔晴云映石湖', cam: [-0.34, 2.0, 0.24], look: [0.04, 2.3, -0.18], mode: 'viewpoint' },
      { name: '暗香梅窗框宋塔', subtitle: '花窗框景', description: '由南月门框览千株梅海、溪桥与范村梅亭。', cam: [0.0, 1.65, 1.15], look: [0.0, 2.8, -0.35], mode: 'framing' },
      { name: '范村梅亭俯香雪海', subtitle: '登坡揽胜', description: '立于上方山麓范村梅亭俯瞰万平米香雪梅圃与双廊。', cam: [-0.28, 7.8, -0.74], look: [0.15, 2.0, 0.25], mode: 'viewpoint' },
    ],
  },

  // 41. 嘉树堂 — 嘉树堂正厅 courtyard_hall + Dongshan bluestone pocket pool & ancient well
  'jiashu-tang': {
    gridSize: 22,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    gatePlaque: '嘉树堂',
    mounds: [[0.54, -0.52, 0.22, 0.2, 0.12]],
    waters: [['r', 0.25, 0.48, 0.41, 0.76]],
    dryPatches: [
      ['moss', -0.52, -0.52, 0.26, 0.22],
      ['paving', 0.24, -0.56, 0.28, 0.14],
    ],
    structs: [
      [
        'hall_main',
        0.0,
        0.62,
        180,
        '嘉树堂正厅',
        '嘉树堂',
        {
          scale: 0.9,
          variant: 'courtyard_hall',
          timber: 'vermilion',
          hasDougong: true,
          coupletUpper: '后皇嘉树承屈赋',
          coupletLower: '洞庭清风满吴门',
        },
      ],
      ['study', -0.48, -0.18, 90, '橘颂花厅', '橘颂轩', { scale: 0.94, timber: 'vermilion' }],
      ['pavilion_half', 0.74, -0.44, -90, '赏橘半亭', '后皇嘉树', { scale: 0.86 }],
      ['pavilion_square', -0.48, -0.62, 30, '清泉古井亭', '井泉清韵', { scale: 0.84 }],
    ],
    passages: [
      ['gate_begonia', 0.0, 0.2, 0, '乾隆水磨砖雕门楼', '鸿禧', 0.94],
      ['wall_lattice', -0.42, 0.2, 0, '东山花砖隔墙', undefined, 0.92],
      ['wall_lattice', 0.42, 0.2, 0, '东壁花窗墙', undefined, 0.92],
      ['bridge_arch', 0.24, -0.34, 90, '青石方池步桥', undefined, 0.82],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 2, runZ: 2, name: '金嘉北西曲廊', scale: 0.86 },
      { anchor: 'sw', runX: 1, runZ: 2, name: '嘉树西厢廊', scale: 0.86 },
      { anchor: 'se', runX: 1, runZ: 2, name: '嘉树东厢廊', scale: 0.86 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.56, -0.56, 1.08, undefined, '橘圃太湖峰'],
      ['rock_scatter', -0.14, -0.56, 0.9, undefined, '花台湖石'],
      ['rock_yellow_hill', -0.48, -0.44, 0.88],
      ['rock_taihu_peak', 0.62, -0.06, 0.94, undefined, '东墙湖石峰'],
    ],
    flora: [
      ['tree_osmanthus', -0.62, -0.5, 1.14, '洞庭红橘古树'],
      ['tree_osmanthus', 0.58, 0.54, 1.12, '百年老丹桂'],
      ['tree_osmanthus', 0.58, 0.12, 1.08, '东山金桂'],
      ['tree_pine', -0.56, 0.54, 1.14, '东山古罗汉松'],
      ['tree_plum', 0.66, -0.18, 1.08, '老蜡梅'],
      ['tree_plum', -0.18, -0.68, 1.08, '西府海棠梅'],
      ['bamboo_grove', 0.14, -0.68, 1.08, '北墙修竹'],
      ['bamboo_grove', -0.68, 0.02, 1.06],
      ['bamboo_grove', 0.68, 0.34, 1.06],
      ['tree_maple', -0.26, -0.66, 1.08],
      ['tree_maple', 0.24, -0.14, 1.08, '方池丹枫'],
      ['tree_plum', -0.18, -0.34, 1.06, '嘉树红梅'],
      ['tree_magnolia', -0.54, 0.34, 1.06, '天井玉兰'],
      ['plant_banana', 0.44, -0.66, 0.96],
    ],
    lotus: [[0.42, -0.34, 0.86]],
    ornaments: [
      ['stone_table', -0.06, -0.06, '东山百年青石古井'],
      ['stone_table', -0.34, -0.54, '橘颂石几'],
      ['lantern_stone', -0.22, 0.36],
      ['lantern_stone', 0.22, 0.36],
      ['lantern_stone', 0.04, -0.14],
      ['lantern_stone', 0.56, -0.24],
    ],
    tour: [[0, 0.8], [0, 0.36], [0, 0.2], [-0.06, -0.06], [-0.34, -0.18], [0.24, -0.34], [0.56, -0.4]],
    sightlines: [
      ['砖雕门楼框橘颂小园', '框景', [0.0, 1.65, 0.38], [0.24, 2.2, -0.36], '穿过乾隆精雕砖门楼，青石方池、步桥、古井与洞庭红橘太湖石峰尽入眼中。'],
      ['橘颂花厅望青石方池', '对景', [-0.48, 2.0, -0.18], [0.74, 2.2, -0.44], '橘颂花厅东越青石方池与步桥望向赏橘半亭与洞庭红橘。'],
      ['嘉树正厅轴线礼序', '对景', [0.0, 2.2, 0.42], [0.0, 2.8, 0.2], '正厅天井仰赏乾隆水磨砖雕门楼。'],
      ['青石步桥映井泉花轩', '对景', [0.24, 1.9, -0.06], [-0.48, 2.2, -0.62], '立于青石方池南岸越单孔石拱桥望向古井亭与北曲廊。'],
    ],
    viewpoints: [
      { name: '青石方池步桥近赏', subtitle: '晴庭全景 · 红橘古厅', description: '步入内庭东畔西望朱木橘颂花厅完整屋脊、东山百年古井、青石方池步桥与苍翠橘树。', poeticQuote: '后皇嘉树承屈赋，洞庭清风满吴门', cam: [0.40, 2.1, 0.08], look: [-0.36, 2.35, -0.28], mode: 'viewpoint' },
      { name: '天井仰观乾隆砖雕', subtitle: '工艺仰景', description: '立于嘉树堂天井与古井畔仰观乾隆门楼与橘颂花厅。', cam: [-0.26, 2.4, 0.04], look: [0.22, 2.4, -0.3], mode: 'viewpoint' },
      { name: '橘颂轩窗框红橘石', subtitle: '庭院框景', description: '透过乾隆水磨砖雕门楼框望青石方池、丹枫红梅、古井与洞庭红橘太湖峰。', cam: [0.0, 1.48, 0.34], look: [0.18, 2.1, -0.36], mode: 'framing' },
      { name: '赏橘半廊窥古瓦', subtitle: '幽隅静赏', description: '高视角俯瞰金嘉巷嘉树堂古井小池、三面游廊与红橘庭院。', cam: [0.72, 6.2, -0.68], look: [-0.1, 1.8, 0.14], mode: 'viewpoint' },
    ],
  },

  // 42. 维摩精舍 — 2-story waterside dark-timber Zen hall over mossy rock-lined koi pond & pine-rock court
  'weimo-jingshe': {
    gridSize: 18,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'octagonal',
    rockery: '太湖石',
    gatePlaque: '维摩精舍',
    mounds: [[0.48, -0.04, 0.2, 0.22, 0.08]],
    waters: [['r', 0.36, 0.24, 0.64, 0.62]],
    dryPatches: [
      ['moss', 0.48, -0.02, 0.22, 0.24],
      ['moss', -0.46, 0.42, 0.22, 0.2],
    ],
    structs: [
      [
        'tower',
        -0.06,
        -0.54,
        0,
        '维摩禅茶水楼',
        '维摩精舍',
        {
          scale: 0.90,
          timber: 'chestnut',
          coupletUpper: '方丈小院藏大千',
          coupletLower: '一盏清茶悟本心',
        },
      ],
      ['pavilion_half', -0.74, -0.02, 90, '听松禅半亭', '明月松间', { scale: 0.84 }],
      ['pavilion_half', 0.74, 0.34, -90, '观石茶寮半亭', '一盏清茶', { scale: 0.8 }],
    ],
    passages: [
      ['stepping_stones', -0.14, 0.16, 12, '白砂锦鲤池汀步', undefined, 0.84],
      ['wall_lattice', 0.66, -0.38, 90, '禅影方窗隔墙', undefined, 0.84, 'chestnut'],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 1, runZ: 2, name: '竹篱禅意西格廊', scale: 0.8, timber: 'chestnut' },
      { anchor: 'se', runX: 1, runZ: 1, name: '枯石禅韵东短廊', scale: 0.8, timber: 'chestnut' },
      { anchor: 'ne', runX: 1, runZ: 1, name: '松影北东短廊', scale: 0.8, timber: 'chestnut' },
    ],
    rocks: [
      ['rock_taihu_peak', 0.46, -0.04, 1.1, undefined, '西山禅石孤峰'],
      ['rock_yellow_hill', 0.48, 0.36, 0.88, undefined, '三尊卧石'],
      ['rock_scatter', -0.34, -0.34, 0.86, undefined, '竹笕滴泉苔石'],
      ['rock_scatter', 0.26, 0.52, 0.82, undefined, '禅径置石'],
    ],
    flora: [
      ['tree_pine', 0.54, -0.56, 1.08, '明月古黑松'],
      ['tree_pine', -0.34, -0.64, 1.04, '造型罗汉松'],
      ['bamboo_grove', -0.56, -0.52, 1.06, '纤细紫竹'],
      ['bamboo_grove', 0.68, -0.22, 1.02, '东墙紫竹'],
      ['bamboo_grove', -0.68, 0.44, 1.02],
      ['tree_plum', -0.54, 0.56, 1.02, '壁影孤梅'],
      ['tree_plum', 0.36, -0.64, 1.0, '禅庭老梅'],
      ['tree_maple', 0.56, 0.58, 1.0],
      ['tree_osmanthus', -0.44, 0.24, 1.0],
      ['plant_banana', 0.66, 0.08, 0.92],
    ],
    lotus: [[-0.12, 0.02, 0.8]],
    ornaments: [
      ['lantern_stone', 0.28, 0.46],
      ['lantern_stone', -0.26, 0.46],
      ['lantern_stone', -0.32, -0.24],
      ['stone_table', -0.46, 0.34, '茶禅石几'],
      ['stone_table', 0.44, -0.22, '松间石座'],
    ],
    tour: [[0, 0.72], [-0.14, 0.26], [-0.52, -0.02], [-0.04, -0.36], [0.36, -0.2]],
    sightlines: [
      ['维摩禅茶厅框松石砂', '对景', [-0.04, 2.0, -0.4], [0.46, 2.2, -0.04], '维摩禅茶厅方窗定格古黑松、西山孤峰与黑石镜池。'],
      ['南门月洞框极简方丈', '框景', [0.0, 1.65, 1.14], [-0.04, 2.0, -0.4], '南月门框收枯山水汀步、黑石镜池与维摩精舍。'],
      ['听松半亭观竹笕黑池', '对景', [-0.66, 2.0, -0.02], [0.46, 2.2, -0.04], '听松半亭东望竹笕滴水落入黑石方镜池。'],
      ['观石茶寮望三尊卧石', '对景', [0.64, 2.0, 0.34], [-0.12, 1.8, 0.02], '东隅观石茶寮西眺片石禅山、黑石镜池与听松半亭。'],
    ],
    viewpoints: [
      { name: '白砂汀步仰禅厅孤松', subtitle: '禅庭全景 · 水楼锦鲤', description: '步入南庭开阔石阶越锦鲤池汀步与西山太湖孤峰北仰二层临水维摩禅茶水楼与苍劲古松。', poeticQuote: '方丈小院藏大千，一盏清茶悟本心', cam: [0.22, 2.0, 0.50], look: [-0.04, 2.8, -0.44], mode: 'viewpoint' },
      { name: '听松半亭观黑镜池', subtitle: '禅意静水', description: '自听松半亭东眺黑石方池、西山孤峰与古黑松。', cam: [-0.5, 2.2, 0.12], look: [0.32, 2.0, -0.08], mode: 'viewpoint' },
      { name: '禅厅方窗框松石砂', subtitle: '极简框景', description: '透过南门月洞望向白砂汀步、黑石方池与维摩精舍。', cam: [0.0, 1.65, 1.15], look: [0.05, 2.0, -0.25], mode: 'framing' },
      { name: '竹扉汀步入精舍', subtitle: '全庭寂景', description: '高角俯瞰320平米方丈禅庭维摩精舍与东西几何禅廊。', cam: [0.7, 5.4, -0.68], look: [-0.08, 1.8, 0.1], mode: 'viewpoint' },
    ],
  },

  // 43. 惠和堂 — 惠和堂 nanmu courtyard_hall + rear mountain-spring lotus pool
  'huihe-tang': {
    gridSize: 28,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'rhombus',
    rockery: '太湖石',
    openSide: 'east',
    gateSide: 'west',
    gatePlaque: '惠和堂',
    mounds: [[0.62, -0.1, 0.26, 0.56, 0.16]],
    waters: [['e', 0.44, 0.02, 0.25, 0.42, 0.13]],
    dryPatches: [
      ['moss', 0.64, -0.48, 0.28, 0.26],
      ['moss', 0.58, 0.54, 0.26, 0.24],
      ['moss', -0.58, -0.56, 0.26, 0.22],
      ['moss', -0.58, 0.56, 0.26, 0.22],
    ],
    structs: [
      [
        'hall_mandarin',
        -0.18,
        0.0,
        90,
        '惠和堂楠木大厅',
        '惠和堂',
        {
          scale: 1.02,
          variant: 'courtyard_hall',
          hasDougong: true,
          coupletUpper: '海内文章第一',
          coupletLower: '山中宰相无双',
        },
      ],
      ['hall_main', -0.58, 0.0, 90, '王鏊轿厅门楼', '海内文章第一', { scale: 1.0, variant: 'courtyard_hall', timber: 'chestnut' }],
      ['hall_main', 0.1, -0.56, 0, '藏书女厅', '山中宰相', { scale: 0.94, variant: 'courtyard_hall' }],
      ['study', 0.12, 0.56, 180, '震泽书轩', '震泽集', { scale: 0.94, timber: 'chestnut' }],
      ['pavilion_square', 0.64, -0.44, -55, '寒谷读书亭', '读书亭', { scale: 0.94, timber: 'chestnut', yOff: 0.95 }],
    ],
    passages: [
      ['gate_moon', 0.16, 0.0, 90, '陆巷后园月门', '山中宰相', 0.96],
      ['wall_lattice', 0.16, -0.32, 90, '后园花窗北墙', undefined, 0.92],
      ['wall_lattice', 0.16, 0.32, 90, '后园花窗南墙', undefined, 0.92],
      ['bridge_arch', 0.44, 0.02, 0, '山泉荷池小桥', undefined, 0.94, 'chestnut'],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 3, runZ: 2, name: '北侧备弄长廊', scale: 0.98, timber: 'chestnut' },
      { anchor: 'sw', runX: 3, runZ: 2, name: '南青石防火备弄', scale: 0.98, timber: 'chestnut' },
      { anchor: 'se', runX: 2, runZ: 2, name: '寒谷东园赏荷廊', scale: 0.94, timber: 'chestnut' },
    ],
    rocks: [
      ['rock_taihu_peak', 0.68, 0.24, 1.16, undefined, '寒谷太湖主峰'],
      ['rock_yellow_hill', 0.68, -0.16, 1.1, undefined, '寒谷山麓黄石坡'],
      ['rock_taihu_peak', 0.22, -0.44, 0.98, undefined, '荷池畔湖石'],
      ['rock_scatter', 0.24, -0.32, 0.94, undefined, '藏书庭湖石'],
      ['rock_scatter', -0.38, -0.42, 0.9],
    ],
    flora: [
      ['tree_maple', 0.42, -0.66, 1.22, '三百年古银杏'],
      ['tree_maple', 0.52, -0.34, 1.16, '寒谷丹枫'],
      ['tree_maple', -0.38, -0.64, 1.16, '北庭古银杏'],
      ['tree_osmanthus', 0.68, 0.56, 1.14, '陆巷百年桂'],
      ['tree_osmanthus', 0.68, 0.68, 1.12, '东山白沙枇杷'],
      ['tree_osmanthus', -0.42, 0.64, 1.14, '洞庭红橘'],
      ['tree_pine', 0.74, -0.68, 1.18, '老罗汉松'],
      ['tree_pine', -0.7, -0.44, 1.14],
      ['tree_plum', -0.68, -0.64, 1.14, '寒谷老梅'],
      ['tree_plum', 0.56, 0.28, 1.14, '后园红梅'],
      ['tree_plum', 0.54, -0.68, 1.12],
      ['bamboo_grove', -0.68, 0.64, 1.14],
      ['bamboo_grove', 0.72, 0.38, 1.12, '后园翠竹'],
      ['bamboo_grove', 0.72, -0.02, 1.12],
      ['bamboo_grove', -0.7, 0.42, 1.12],
      ['tree_willow', 0.32, -0.22, 1.06, '荷池垂柳'],
      ['tree_willow', 0.22, -0.24, 1.04],
      ['tree_magnolia', -0.38, 0.42, 1.12, '天井白玉兰'],
    ],
    lotus: [
      [0.44, -0.22, 1.08],
      [0.44, 0.24, 1.08],
      [0.5, -0.14, 1.02],
    ],
    ornaments: [
      ['lantern_stone', -0.38, 0.2],
      ['lantern_stone', -0.38, -0.2],
      ['lantern_stone', -0.18, 0.36],
      ['lantern_stone', -0.18, -0.36],
      ['lantern_stone', 0.26, 0.12],
      ['stone_table', 0.54, -0.32, '寒谷品茗石桌'],
      ['stone_table', -0.38, 0.0, '天井青石几'],
    ],
    tour: [[-0.82, 0], [-0.58, 0], [-0.16, 0], [0.12, 0], [0.44, 0.02], [0.64, -0.36]],
    sightlines: [
      ['读书亭西望五进明瓦海', '借景', [0.64, 3.6, -0.44], [-0.58, 3.0, 0.0], '自寒谷山麓读书亭西望，五进惠和堂明代青瓦马头墙层叠壮观。'],
      ['西门框入惠和堂楠木轴', '框景', [-1.14, 1.65, 0.0], [0.12, 2.8, 0.0], '西门月洞直贯轿厅、惠和堂楠木大厅直至东坡寒谷后园。'],
      ['后园荷池仰寒谷读书亭', '对景', [0.44, 2.0, 0.02], [0.64, 3.2, -0.44], '山泉荷池石桥仰望寒谷青峰与读书亭。'],
      ['震泽书轩北瞰荷池石桥', '对景', [0.12, 2.2, 0.44], [0.44, 2.2, -0.02], '南侧震泽书轩北越荷池拱桥望向藏书女厅与寒谷读书亭。'],
    ],
    viewpoints: [
      { name: '山泉荷池拱桥近赏', subtitle: '后园水桥 · 陆巷瓦海', description: '步入后花园南岸荷池畔北望碧绿荷池、山泉青石拱桥、拂水垂柳、寒谷读书亭与明代层叠瓦海。', poeticQuote: '海内文章第一，山中宰相无双', cam: [0.46, 2.25, 0.54], look: [0.36, 2.55, -0.32], mode: 'viewpoint' },
      { name: '惠和堂天井仰楠木', subtitle: '明构庄严', description: '立于中轴青石天井仰望正德楠木惠和堂与南北备弄长廊。', cam: [-0.38, 2.6, 0.22], look: [0.05, 2.8, -0.05], mode: 'viewpoint' },
      { name: '后园书亭框瓦海', subtitle: '回望框景', description: '透过陆巷后园月洞门东望满池红莲、山泉拱桥、丹枫垂柳与寒谷读书亭。', cam: [0.05, 1.48, 0.0], look: [0.58, 2.2, -0.14], mode: 'framing' },
      { name: '荷池太湖峰望寒谷', subtitle: '山园全景', description: '自寒谷山麓高处俯瞰五进明宅瓦海、三面游廊与后山荷池。', cam: [0.76, 8.2, -0.68], look: [-0.15, 2.0, 0.1], mode: 'viewpoint' },
    ],
  },

  // 44. 怀古堂 — 怀古堂 Ming courtyard_hall + spring pocket pool
  'huaigu-tang': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '太湖石',
    openSide: 'east',
    gateSide: 'west',
    gatePlaque: '怀古堂',
    mounds: [[0.62, -0.28, 0.22, 0.28, 0.14]],
    waters: [['e', 0.44, 0.06, 0.2, 0.34, 0.11]],
    dryPatches: [
      ['moss', 0.48, -0.48, 0.28, 0.24],
      ['moss', 0.46, 0.54, 0.26, 0.22],
      ['moss', -0.58, -0.56, 0.24, 0.2],
      ['moss', -0.58, 0.56, 0.24, 0.2],
    ],
    structs: [
      [
        'hall_main',
        -0.24,
        0.0,
        90,
        '怀古堂明代正大厅',
        '怀古堂',
        {
          scale: 1.04,
          variant: 'courtyard_hall',
          hasDougong: true,
          coupletUpper: '四百年明构犹存古道',
          coupletLower: '三千平幽园长溢清风',
        },
      ],
      ['hall_main', -0.64, 0.0, 90, '嘉靖砖雕门楼厅', '明砖古风', { scale: 0.94, variant: 'courtyard_hall' }],
      ['study', 0.44, -0.54, 0, '清风室书斋', '清风室', { scale: 0.92 }],
      ['pavilion_half', 0.74, 0.46, -90, '寒谷半亭', '守拙清心', { scale: 0.86 }],
      ['pavilion_square', 0.14, 0.56, 180, '怀古茶亭', '古道清风', { scale: 0.86 }],
    ],
    passages: [
      ['gate_moon', 0.15, 0.0, 90, '明宅后园月洞', '怀古', 0.94],
      ['wall_lattice', 0.15, -0.34, 90, '明韵花窗北墙', undefined, 0.9],
      ['wall_lattice', 0.15, 0.32, 90, '明韵花窗南墙', undefined, 0.9],
      ['bridge_arch', 0.44, 0.06, 0, '清泉方池小桥', undefined, 0.86],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 2, runZ: 2, name: '北青石防火备弄', scale: 0.92 },
      { anchor: 'sw', runX: 2, runZ: 2, name: '南备弄明廊', scale: 0.92 },
      { anchor: 'se', runX: 2, runZ: 1, name: '寒谷东隅曲廊', scale: 0.88 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.68, -0.22, 1.04, undefined, '怀古太湖三峰'],
      ['rock_yellow_hill', 0.66, 0.24, 0.98, undefined, '东坡黄石'],
      ['rock_scatter', 0.58, 0.44, 0.92, undefined, '茶亭侧湖石'],
      ['rock_scatter', 0.22, -0.36, 0.9],
    ],
    flora: [
      ['tree_pine', 0.7, -0.62, 1.18, '两百年古罗汉松'],
      ['tree_pine', -0.68, 0.42, 1.12],
      ['tree_osmanthus', 0.2, -0.66, 1.16, '百年老桂'],
      ['tree_osmanthus', 0.52, 0.66, 1.12, '洞庭红橘'],
      ['tree_plum', -0.68, -0.62, 1.12, '老山茶红梅'],
      ['tree_plum', 0.66, -0.42, 1.1, '石榴红梅'],
      ['tree_plum', 0.56, -0.32, 1.12, '明窗红梅'],
      ['tree_maple', 0.66, 0.66, 1.12],
      ['tree_maple', 0.54, 0.30, 1.12, '怀古丹枫'],
      ['tree_maple', -0.44, -0.64, 1.1],
      ['bamboo_grove', -0.68, 0.62, 1.12],
      ['bamboo_grove', 0.18, -0.44, 1.06, '后庭翠竹'],
      ['bamboo_grove', -0.7, -0.42, 1.1],
      ['tree_willow', 0.74, -0.60, 0.92, '清泉垂柳'],
      ['tree_magnolia', -0.44, 0.56, 1.1],
    ],
    lotus: [
      [0.44, -0.16, 0.94],
      [0.44, 0.26, 0.94],
    ],
    ornaments: [
      ['lantern_stone', -0.44, 0.2],
      ['lantern_stone', -0.44, -0.2],
      ['lantern_stone', -0.02, 0.16],
      ['lantern_stone', 0.26, -0.12],
      ['stone_table', 0.26, -0.48, '清风品茗石桌'],
      ['stone_table', -0.44, 0.0, '明代天井石几'],
    ],
    tour: [[-0.82, 0], [-0.46, 0], [-0.24, 0], [0.1, 0], [0.44, 0.06], [0.44, -0.36]],
    sightlines: [
      ['清风室直棂窗框太湖峰', '对景', [0.44, 2.0, -0.4], [0.66, 2.4, 0.24], '清风书斋直棂窗南望方池石桥、太湖峰与寒谷半亭。'],
      ['西门月洞贯明代月梁', '框景', [-1.14, 1.65, 0.0], [0.1, 2.4, 0.0], '西门望穿门楼与怀古堂嘉靖月梁，直达东侧后花园。'],
      ['清泉拱桥映清风书斋', '对景', [0.24, 1.95, 0.22], [0.44, 2.2, -0.54], '立于方池西南岸越清泉石拱桥仰望清风室书斋与两百年古罗汉松。'],
      ['后园半亭西望明代瓦脊', '借景', [0.74, 2.4, 0.46], [-0.24, 3.0, 0.0], '后园半亭回望明嘉靖正厅古朴屋脊。'],
    ],
    viewpoints: [
      { name: '清泉方池拱桥近赏', subtitle: '幽园全景 · 古道清风', description: '步入后园月门东畔越清泉方池石拱桥仰望飞檐清风室书斋、怀古太湖三峰与百年古罗汉松。', poeticQuote: '四百年明构犹存古道，三千平幽园长溢清风', cam: [0.32, 2.25, 0.44], look: [0.46, 2.55, -0.34], mode: 'viewpoint' },
      { name: '正厅天井仰明月梁', subtitle: '明构探微', description: '立于明代天井仰观怀古堂微弧月梁与挺拔古柱。', cam: [-0.44, 2.4, 0.2], look: [-0.15, 2.6, -0.05], mode: 'viewpoint' },
      { name: '书斋直棂框太湖峰', subtitle: '明窗框景', description: '透过明宅后园月洞门东望清泉方池红莲、青石拱桥、丹枫红梅与怀古太湖三峰。', cam: [0.02, 1.48, 0.0], look: [0.64, 2.1, -0.10], mode: 'framing' },
      { name: '后园半亭眺寒谷麓', subtitle: '古村山景', description: '高角俯瞰怀古堂明代宅第、备弄长廊与东坡方池小园。', cam: [0.74, 7.2, -0.68], look: [-0.15, 2.0, 0.1], mode: 'viewpoint' },
    ],
  },

  // 45. 宝俭堂 — 宝俭堂正厅 + rear hillside lotus pool & bamboo-citrus compound
  'baojian-tang': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    openSide: 'east',
    gateSide: 'west',
    gatePlaque: '宝俭堂',
    mounds: [[0.62, -0.34, 0.24, 0.34, 0.15]],
    waters: [['e', 0.42, 0.16, 0.26, 0.38, 0.13]],
    dryPatches: [
      ['moss', 0.58, -0.46, 0.26, 0.24],
      ['moss', 0.24, 0.58, 0.26, 0.22],
      ['moss', -0.58, -0.56, 0.24, 0.22],
      ['moss', -0.58, 0.56, 0.24, 0.22],
    ],
    structs: [
      [
        'hall_main',
        -0.48,
        -0.02,
        90,
        '宝俭堂正厅',
        '宝俭堂',
        {
          scale: 1.04,
          variant: 'courtyard_hall',
          hasDougong: true,
          coupletUpper: '俭德传家千古宝',
          coupletLower: '清风绕竹一园春',
        },
      ],
      ['hall_main', -0.48, 0.54, 180, '陆巷门厅', '以俭为宝', { scale: 0.94, variant: 'courtyard_hall' }],
      ['study', 0.34, -0.56, 0, '荷风轩', '竹影轩', { scale: 0.94, timber: 'vermilion' }],
      ['pavilion_hex', 0.64, -0.34, -55, '竹径山亭', '橘竹清风', { scale: 0.94, timber: 'vermilion', yOff: 0.85 }],
      ['waterside_lounge', 0.14, 0.36, 135, '映荷清风榭', '荷风竹影', { scale: 0.88, timber: 'vermilion' }],
    ],
    passages: [
      ['gate_moon', -0.04, 0.06, 90, '侧园月洞门', '竹影清风', 0.94],
      ['wall_lattice', -0.04, -0.44, 90, '竹影漏窗墙', undefined, 0.94],
      ['wall_lattice', -0.04, 0.48, 90, '橘韵花窗墙', undefined, 0.9],
      ['bridge_arch', 0.42, 0.16, 0, '东园荷池石桥', undefined, 0.9],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 2, runZ: 2, name: '青石防火北备弄', scale: 0.94 },
      { anchor: 'sw', runX: 1, runZ: 2, name: '陆巷西备弄廊', scale: 0.94 },
      { anchor: 'se', runX: 2, runZ: 2, name: '橘林东园曲廊', scale: 0.94 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.68, 0.08, 1.12, undefined, '东园太湖瘦峰'],
      ['rock_yellow_hill', 0.44, -0.24, 1.04, undefined, '竹径黄石坡'],
      ['rock_scatter', 0.18, -0.28, 0.94],
      ['rock_taihu_peak', 0.62, 0.42, 0.98, undefined, '橘林湖石'],
      ['rock_scatter', -0.24, -0.42, 0.9],
    ],
    flora: [
      ['bamboo_grove', 0.7, -0.62, 1.18, '宝俭翠竹林'],
      ['bamboo_grove', 0.12, -0.66, 1.14, '竹影轩修竹'],
      ['bamboo_grove', 0.68, -0.08, 1.12, '山麓修竹'],
      ['tree_osmanthus', 0.68, 0.48, 1.14, '洞庭红橘枇杷'],
      ['tree_osmanthus', 0.24, 0.66, 1.12, '陆巷丹桂'],
      ['tree_plum', -0.72, -0.66, 1.12, '百年老梅'],
      ['tree_plum', 0.46, -0.68, 1.1],
      ['tree_maple', -0.22, 0.66, 1.14, '百年古桂枫'],
      ['tree_maple', -0.24, -0.66, 1.12],
      ['tree_maple', 0.24, -0.24, 1.12, '东园丹枫'],
      ['tree_plum', 0.56, -0.18, 1.1, '荷池红梅'],
      ['tree_pine', 0.66, -0.58, 1.12, '老罗汉松'],
      ['tree_pine', -0.68, -0.58, 1.12],
      ['tree_willow', 0.64, 0.26, 1.08, '荷池垂柳'],
      ['tree_magnolia', -0.22, 0.32, 1.1],
    ],
    lotus: [
      [0.42, -0.06, 1.02],
      [0.42, 0.36, 1.0],
    ],
    ornaments: [
      ['lantern_stone', -0.36, 0.28],
      ['lantern_stone', -0.44, -0.36],
      ['lantern_stone', 0.1, -0.06],
      ['lantern_stone', 0.56, 0.26],
      ['stone_table', 0.2, -0.44, '竹影品茶石桌'],
      ['stone_table', -0.26, 0.54, '门庭石几'],
    ],
    tour: [[-0.82, 0], [-0.48, 0.34], [-0.48, -0.02], [-0.04, 0.06], [0.42, 0.16], [0.34, -0.4], [0.58, -0.26]],
    sightlines: [
      ['月洞门框荷池竹影', '框景', [-0.24, 1.65, 0.06], [0.56, 2.4, -0.02], '穿过侧园月洞，碧荷清池、拱桥、太湖峰与竹径山亭完整框现。'],
      ['荷风轩南眺荷池橘林', '对景', [0.34, 2.2, -0.42], [0.42, 2.0, 0.44], '荷风轩南越清荷石桥望向映荷清风榭与橘林曲廊。'],
      ['映荷水榭仰竹径山亭', '对景', [0.22, 2.1, 0.32], [0.64, 3.2, -0.34], '立于映荷清风榭东北眺望东园荷池拱桥与山巅竹径六角亭。'],
      ['竹径山亭回眺明清瓦', '借景', [0.64, 3.4, -0.34], [-0.48, 2.8, -0.02], '登后坡竹径山亭西眺宝俭堂素朴明清瓦海。'],
    ],
    viewpoints: [
      { name: '东园荷池石桥近景', subtitle: '荷池全景 · 红亭竹影', description: '步入东园荷池南岸北望碧荷清池、青石栏拱桥、朱漆荷风轩与翠竹青山映衬下的竹径红亭。', poeticQuote: '俭德传家千古宝，清风绕竹一园春', cam: [0.34, 2.25, 0.58], look: [0.46, 2.6, -0.34], mode: 'viewpoint' },
      { name: '荷风轩窗赏瘦峰', subtitle: '静轩清景', description: '立于荷风轩前廊平望荷池石桥、映荷清风榭与太湖峰峦。', cam: [0.22, 2.4, -0.38], look: [0.46, 2.0, 0.22], mode: 'viewpoint' },
      { name: '月洞门框荷池竹影', subtitle: '侧园框景', description: '透过侧园月洞门东望碧荷清池、青石拱桥、丹枫翠竹与竹径红亭。', cam: [-0.16, 1.48, 0.06], look: [0.56, 2.15, -0.02], mode: 'framing' },
      { name: '竹径山亭俯古瓦', subtitle: '登坡远眺', description: '自东坡竹径山亭俯瞰荷池、三面曲廊与宝俭堂正宅。', cam: [0.74, 6.8, -0.58], look: [-0.15, 2.0, 0.1], mode: 'viewpoint' },
    ],
  },

  // 46. 东山雕花楼 — iconic 春在楼 carved multi-jin carved_atrium_hall + spacious carved court & rear miniature curved pool
  'dongshan-diaohualou': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'vermilion',
    lattice: 'begonia',
    rockery: '太湖石',
    gatePlaque: '春在楼',
    mounds: [[0.52, -0.62, 0.2, 0.18, 0.12]],
    waters: [['e', 0.04, -0.58, 0.34, 0.18, 0.14]],
    dryPatches: [
      ['moss', -0.56, -0.58, 0.26, 0.22],
      ['moss', 0.52, -0.58, 0.24, 0.2],
      ['moss', -0.56, 0.58, 0.24, 0.22],
      ['moss', 0.56, 0.58, 0.24, 0.22],
    ],
    structs: [
      ['tower', 0.0, -0.22, 0, '春在楼（雕花主楼）', '春在楼', { scale: 1.02, variant: 'carved_atrium_hall', hasDougong: true }],
      [
        'hall_main',
        0.0,
        0.76,
        180,
        '紫金门厅',
        '江南第一楼',
        {
          scale: 0.86,
          variant: 'courtyard_hall',
          timber: 'chestnut',
          coupletUpper: '无处不雕香山绝技',
          coupletLower: '一楼尽收江南春华',
        },
      ],
      [
        'study',
        -0.54,
        -0.60,
        24,
        '春在花轩',
        '花落春仍在',
        {
          scale: 0.86,
          timber: 'chestnut',
          coupletUpper: '花落春仍在',
          coupletLower: '云开月更明',
        },
      ],
      ['pavilion_half', 0.74, -0.54, -90, '赏春半亭', '云开月更明', { scale: 0.86, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_begonia', 0.0, 0.44, 0, '鸿禧双面砖雕门楼', '鸿禧', 0.94],
      ['wall_lattice', -0.42, 0.44, 0, '西院海棠花墙', undefined, 0.9],
      ['wall_lattice', 0.42, 0.44, 0, '东院海棠花墙', undefined, 0.9],
      ['bridge_arch', 0.04, -0.58, 90, '春在后园小石桥', undefined, 0.84, 'chestnut'],
    ],
    corridorChains: [
      { anchor: 'sw', runX: 1, runZ: 2, name: '西彩玻厢房廊', scale: 0.88 },
      { anchor: 'se', runX: 1, runZ: 2, name: '东厢房雕花廊', scale: 0.88 },
      { anchor: 'ne', runX: 2, runZ: 1, name: '后园赏春北廊', scale: 0.86, timber: 'chestnut' },
    ],
    rocks: [
      ['rock_taihu_peak', 0.48, -0.62, 1.04, undefined, '春在太湖峰'],
      ['rock_yellow_hill', 0.56, -0.32, 0.9, undefined, '东隅叠石'],
      ['rock_scatter', -0.38, -0.38, 0.88, undefined, '西院湖石'],
      ['rock_scatter', -0.64, -0.40, 0.86],
    ],
    flora: [
      ['tree_plum', -0.64, -0.72, 1.12, '西府海棠古梅'],
      ['tree_plum', 0.32, -0.74, 1.08, '春在红梅'],
      ['tree_plum', 0.24, 0.14, 1.08, '鸿禧红梅'],
      ['tree_osmanthus', 0.52, 0.66, 0.94, '百年老丹桂'],
      ['tree_osmanthus', -0.64, -0.14, 1.04, '洞庭金桂'],
      ['tree_pine', -0.52, 0.66, 0.92, '古罗汉松'],
      ['tree_pine', 0.60, -0.14, 1.06],
      ['bamboo_grove', -0.7, -0.36, 1.08, '西墙修竹'],
      ['bamboo_grove', 0.70, 0.36, 1.08, '庭隅修竹'],
      ['bamboo_grove', -0.14, -0.74, 1.06],
      ['tree_maple', 0.16, -0.74, 1.08, '后园鸡爪枫'],
      ['tree_maple', -0.26, 0.06, 1.08, '春在庭丹枫'],
      ['tree_magnolia', 0.58, 0.08, 1.04, '石榴玉兰'],
      ['plant_banana', -0.52, -0.32, 0.94],
    ],
    lotus: [
      [-0.16, -0.58, 0.88],
      [0.24, -0.58, 0.88],
    ],
    ornaments: [
      ['lantern_stone', -0.22, 0.24],
      ['lantern_stone', 0.22, 0.24],
      ['lantern_stone', -0.22, -0.38],
      ['lantern_stone', 0.24, -0.38],
      ['stone_table', -0.32, -0.68, '春在赏花石几'],
      ['stone_table', 0.52, -0.42, '雕楼茶座'],
    ],
    tour: [[0, 0.84], [0, 0.62], [0, 0.52], [0, 0.22], [-0.36, -0.36], [0.04, -0.58], [0.54, -0.48]],
    sightlines: [
      ['鸿禧门楼框春在雕花楼', '框景', [0.0, 1.65, 0.62], [0.0, 3.6, -0.22], '穿过双面镂空鸿禧砖雕门楼，金碧春在楼巍然入框。'],
      ['春在楼北望后园曲池', '对景', [0.0, 2.6, -0.36], [0.04, 2.0, -0.58], '春在楼北檐俯瞰精雅微缩曲池、小石桥与赏春半亭。'],
      ['春在花轩东望后园石桥', '对景', [-0.46, 2.0, -0.58], [0.48, 2.2, -0.60], '春在花轩越北池单孔小石桥望向太湖峰与赏春半亭。'],
      ['赏春半亭回瞻雕花北檐', '对景', [0.74, 2.2, -0.54], [0.0, 3.2, -0.22], '后花园赏春半亭西眺春在楼繁华檐角。'],
    ],
    viewpoints: [
      { name: '天井仰瞻倒挂花篮', subtitle: '四雕震撼 · 春在全姿', description: '步入鸿禧门楼内侧开阔雕花天井，毫无遮挡仰瞻春在楼重檐朱木雕花正立面与东西彩玻厢廊。', poeticQuote: '无处不雕香山绝技，一楼尽收江南春华', cam: [-0.36, 2.5, 0.32], look: [0.02, 3.6, -0.22], mode: 'viewpoint' },
      { name: '后园曲池步桥近赏', subtitle: '北园花桥 · 花落春仍在', description: '立于北园春在花轩前平望小石拱桥水影与赏春半亭。', poeticQuote: '花落春仍在，云开月更明', cam: [-0.28, 1.95, -0.38], look: [0.22, 2.1, -0.60], mode: 'viewpoint' },
      { name: '二层雕廊框鸿禧门', subtitle: '国宝框景', description: '透过鸿禧双面砖雕门楼框望暖灯雕花天井、丹枫红梅与金雕春在楼正立面。', cam: [0.0, 1.48, 0.56], look: [0.0, 2.35, -0.28], mode: 'framing' },
      { name: '后园半亭回眸春在', subtitle: '园楼清景', description: '高角俯瞰东山雕花楼多进雕刻楼院、三面厢廊与北侧后花园。', cam: [0.72, 7.2, -0.68], look: [-0.05, 2.2, 0.05], mode: 'viewpoint' },
    ],
  },

  // 47. 雕花楼（任本堂） — 仁本堂 carved_atrium_hall + 6,000㎡ Tangli village "三山一水" garden & lakeside Taihu shoreline
  'renbentang-diaohualou': {
    gridSize: 28,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    openSide: 'south',
    skipWaterWalls: true,
    gateSide: 'north',
    gatePlaque: '锦绣前程',
    mounds: [[0.5, -0.54, 0.34, 0.24, 0.16]],
    waters: [
      ['r', 0.8, 0.0, 1.0, 1.0],
      ['e', 0.36, 0.12, 0.36, 0.38, 0.14],
      ['c', [[0.34, 0.42], [0.34, 0.84]], 0.11],
    ],
    dryPatches: [
      ['moss', 0.56, -0.56, 0.26, 0.22],
      ['paving', 0.72, 0.22, 0.16, 0.22],
    ],
    dryRects: [
      ['paving', 0.74, 0.1, 0.95, 0.36],
      ['paving', 0.74, 0.74, 0.9, 0.94],
    ],
    structs: [
      [
        'hall_main',
        -0.48,
        0.08,
        0,
        '仁本堂雕花正楼',
        '仁本堂',
        {
          scale: 1.06,
          variant: 'carved_atrium_hall',
          timber: 'vermilion',
          hasDougong: true,
          coupletUpper: '仁孝为本传百代',
          coupletLower: '雕镂夺造冠西山',
        },
      ],
      ['tower', -0.48, -0.46, 0, '百鸟朝凤后楼', '百鸟朝凤', { scale: 0.98, variant: 'courtyard_hall', hasDougong: true }],
      ['pavilion_square', -0.48, 0.54, 180, '堂里前庭花亭', '堂里遗韵', { scale: 0.9, timber: 'chestnut' }],
      ['pavilion_square', -0.56, 0.82, 180, '堂里古村太湖水埠', '堂里古埠', { scale: 0.88 }],
      ['study', 0.12, -0.62, 0, '仁孝家训书斋', '仁孝为本', { scale: 0.9, timber: 'nanmu' }],
      ['tower', 0.54, -0.58, -25, '望湖观景小楼', '望湖阁', { scale: 1.0, yOff: 0.95, hasDougong: true }],
      ['waterside_lounge', 0.64, 0.22, -90, '堂里临水轩', '西山雕花', { scale: 0.94 }],
    ],
    passages: [
      ['gate_begonia', -0.48, 0.34, 0, '锦绣前程砖雕门楼', '锦绣前程', 0.94],
      ['gate_moon', -0.04, 0.04, 90, '后园月洞门', '仁孝为本', 0.94],
      ['wall_lattice', -0.04, -0.36, 90, '雕楼花园北隔墙', undefined, 0.92],
      ['wall_lattice', -0.04, 0.42, 90, '雕楼花园南隔墙', undefined, 0.92],
      ['bridge_zigzag', 0.36, 0.14, 14, '西山清池曲桥', undefined, 0.98],
      ['bridge_arch', 0.34, 0.6, 0, '堂里南湾石拱桥', undefined, 0.9],
    ],
    corridorChains: [
      { anchor: 'nw', runX: 2, runZ: 4, name: '西备弄雕花长廊', scale: 0.94 },
      { anchor: 'ne', runX: 2, runZ: 4, name: '东园临水曲廊', scale: 0.94 },
      { anchor: 'edge_w', nx: -0.78, nz: 0.46, runZ: 2, name: '西厢雕花接廊', scale: 0.9 },
    ],
    rocks: [
      ['rock_taihu_peak', 0.34, -0.42, 0.98, undefined, '西山层叠湖石峰'],
      ['rock_yellow_hill', 0.22, -0.32, 0.96, undefined, '仁本堂自然层岩'],
      ['rock_cave', 0.58, -0.32, 1.06, undefined, '堂里石洞峰林'],
      ['rock_taihu_peak', 0.66, 0.44, 0.96, undefined, '南湾太湖峰'],
      ['rock_yellow_hill', 0.68, 0.56, 0.98, undefined, '太湖岸黄石坡'],
      ['rock_scatter', -0.22, -0.24, 0.98, undefined, '雕楼庭湖石'],
      ['rock_scatter', -0.22, 0.34, 0.96],
    ],
    flora: [
      ['tree_maple', -0.72, -0.66, 1.24, '三百年古银杏'],
      ['tree_maple', -0.24, -0.56, 1.2, '堂里古银杏'],
      ['tree_maple', 0.18, -0.26, 1.14, '池畔丹枫'],
      ['tree_maple', 0.56, -0.14, 1.16, '叠石红枫'],
      ['tree_pine', 0.74, -0.68, 1.24, '西山古樟松'],
      ['tree_pine', -0.74, 0.04, 1.18, '百年古樟'],
      ['tree_osmanthus', 0.28, -0.72, 1.2, '百年老丹桂'],
      ['tree_osmanthus', 0.68, 0.64, 1.16, '西山青种枇杷'],
      ['tree_osmanthus', -0.24, 0.64, 1.16, '洞庭杨梅树'],
      ['tree_magnolia', -0.22, 0.52, 1.16, '大龄古紫藤'],
      ['tree_magnolia', -0.22, -0.42, 1.14, '后楼古玉兰'],
      ['tree_willow', 0.66, 0.64, 1.08, '堂里湖岸垂柳'],
      ['tree_willow', 0.68, 0.44, 1.08, '南湾垂柳'],
      ['tree_willow', 0.10, -0.26, 1.02, '大湖垂柳'],
      ['tree_plum', 0.72, 0.42, 1.14, '西山老梅'],
      ['tree_plum', -0.68, 0.66, 1.14, '古埠红梅'],
      ['bamboo_grove', -0.24, -0.72, 1.18, '北墙翠竹'],
      ['bamboo_grove', 0.76, -0.1, 1.14, '水廊翠竹'],
      ['bamboo_grove', -0.76, -0.34, 1.14],
    ],
    lotus: [
      [0.22, -0.06, 1.18],
      [0.48, 0.28, 1.16],
      [0.2, 0.28, 1.14],
      [0.48, -0.02, 1.12],
    ],
    ornaments: [
      ['lantern_stone', -0.48, -0.18],
      ['lantern_stone', -0.32, 0.38],
      ['lantern_stone', -0.64, 0.38],
      ['lantern_stone', 0.08, 0.24],
      ['lantern_stone', 0.12, -0.44],
      ['lantern_stone', 0.54, 0.68],
      ['stone_table', 0.52, -0.42, '望湖品茗石桌'],
      ['stone_table', -0.24, 0.04, '仁本庭石几'],
    ],
    tour: [[-0.48, 0.72], [-0.48, 0.54], [-0.48, 0.34], [-0.48, -0.16], [-0.04, 0.04], [0.36, 0.14], [0.54, -0.38]],
    sightlines: [
      ['东园曲廊望仁本雕楼', '框景', [0.64, 2.4, 0.22], [-0.48, 3.6, 0.08], '东园临水曲廊隔清池曲桥西望康乾仁本堂雕花正楼。'],
      ['北门月洞框三山清池', '框景', [0.0, 1.65, -1.14], [0.0, 2.8, 0.1], '北月门框出后园清池曲桥、三座太湖石峰与仁本堂雕花楼。'],
      ['南湾拱桥映三山清池', '对景', [0.16, 2.0, 0.62], [0.54, 3.8, -0.58], '立于堂里南湾石拱桥西岸北望满月桥影、后园清池与观景小楼。'],
      ['观景小楼览三山一水', '借景', [0.54, 5.2, -0.58], [-0.56, 2.4, 0.82], '北坡望湖观景小楼俯览六千平米堂里仁本堂雕花宅园、三山一水与太湖水埠。'],
    ],
    viewpoints: [
      { name: '堂里南湾拱桥湖景', subtitle: '后园全景 · 三山一水', description: '步入东园南湾开阔池畔北望石拱桥、清池曲桥、自然层叠假山与红枫簇拥下的仁本堂雕花阁群。', poeticQuote: '仁孝为本传百代，雕镂夺造冠西山', cam: [0.16, 2.35, 0.66], look: [0.42, 2.8, -0.24], mode: 'viewpoint' },
      { name: '锦绣门楼瞻三雕艺', subtitle: '清构震撼', description: '立于西路锦绣前程门楼天井仰望康乾仁本堂与百鸟朝凤楼。', cam: [-0.48, 2.6, 0.44], look: [-0.48, 3.2, -0.2], mode: 'viewpoint' },
      { name: '长廊海棠窗框雕楼', subtitle: '庭园框景', description: '自北月门望入西山堂里雕花楼清池曲桥、太湖石峰与仁本堂。', cam: [0.0, 1.65, -1.15], look: [0.0, 2.6, 0.15], mode: 'framing' },
      { name: '观景小楼览三山池', subtitle: '压轴全景', description: '登望湖观景小楼俯瞰约六千平米堂里仁本堂雕花宅园、三山一水清池曲廊与太湖水埠。', cam: [0.74, 8.6, -0.72], look: [-0.15, 2.0, 0.18], mode: 'viewpoint' },
    ],
  },
};

const REGISTRY_BATCH34_BUILDERS: Record<string, GardenBlueprintFactory> = Object.keys(
  GARDEN_SPECS,
).reduce(
  (acc, id) => {
    acc[id] = (garden: GardenRecord) => buildFromSpec(garden, GARDEN_SPECS[id]);
    return acc;
  },
  {} as Record<string, GardenBlueprintFactory>,
);

export function hasRegistryBatch34Blueprint(gardenId: string): boolean {
  return Object.prototype.hasOwnProperty.call(REGISTRY_BATCH34_BUILDERS, gardenId);
}

/**
 * Survey-grade bespoke blueprints for all 47 Registry Batch 3-4 gardens.
 * Implemented in W2-M4.
 */
export function buildRegistryBatch34Blueprint(garden: GardenRecord): GardenBlueprint | null {
  const builder = hasRegistryBatch34Blueprint(garden.id)
    ? REGISTRY_BATCH34_BUILDERS[garden.id]
    : undefined;
  return builder ? builder(garden) : null;
}
