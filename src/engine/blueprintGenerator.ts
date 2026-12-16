import type {
  DeconstructState,
  ElementKind,
  GardenBlueprint,
  GardenElement,
  LatticePattern,
  RoofStyle,
  SightlineVector,
  TerrainCellType,
  TimberFinish,
} from '../types/blueprint';
import type { GardenRecord, RockeryType, ScenicViewpoint } from '../types/garden';
import { ELEMENT_CATALOG_BY_KIND } from './elementCatalog';

// ============================================================================
// Canonical Default Deconstruction State
// ============================================================================

export const DEFAULT_DECONSTRUCT_STATE: DeconstructState = {
  enabled: false,
  layerExplosion: 0,
  visibleLayers: {
    terrain: true,
    rockery: true,
    walls: true,
    corridors: true,
    buildings: true,
    flora: true,
  },
  layerOpacity: {
    terrain: 1,
    rockery: 1,
    walls: 1,
    corridors: 1,
    buildings: 1,
    flora: 1,
  },
  hiddenElementIds: [],
  selectedElementId: null,
  buildingDissection: {
    roof: true,
    timber: true,
    lattice: true,
    foundation: true,
    explode: 0,
  },
  showSightlines: false,
  showTourPath: false,
};

// ============================================================================
// Grid <-> World Coordinate Helpers (Shared by Scene Engine & Studio)
// ============================================================================

export function gridToWorld(
  row: number,
  col: number,
  gridSize: number,
  cellSize: number,
): { x: number; z: number } {
  const half = (gridSize * cellSize) / 2;
  return {
    x: (col + 0.5) * cellSize - half,
    z: (row + 0.5) * cellSize - half,
  };
}

export function worldToGrid(
  x: number,
  z: number,
  gridSize: number,
  cellSize: number,
): { row: number; col: number } {
  const half = (gridSize * cellSize) / 2;
  const col = Math.max(0, Math.min(gridSize - 1, Math.floor((x + half) / cellSize)));
  const row = Math.max(0, Math.min(gridSize - 1, Math.floor((z + half) / cellSize)));
  return { row, col };
}

function getCellElevationRaw(terrain: TerrainCellType[][], r: number, c: number): number {
  const n = terrain.length;
  if (n === 0) return 0;
  const rr = Math.max(0, Math.min(n - 1, r));
  const row = terrain[rr];
  if (!row || row.length === 0) return 0;
  const cc = Math.max(0, Math.min(row.length - 1, c));
  const cell = row[cc];
  if (cell === 'water') return -0.52;
  if (cell === 'mound') return 1.15;
  if (cell === 'path') return 0.03;
  if (cell === 'paving') return 0.02;
  return 0.0;
}

/**
 * Shared bilinear heightmap + mound dome sampler matching GardenSceneEngine.rebuildTerrain.
 * Returns -0.52 in water, ~0 on flat land (0..0.03), and 1.15 + dome on mound peaks.
 */
export function sampleTerrainElevation(
  terrain: TerrainCellType[][],
  gridSize: number,
  cellSize: number,
  x: number,
  z: number,
): number {
  if (!terrain.length || gridSize <= 0 || cellSize <= 0) return 0;
  const half = (gridSize * cellSize) / 2;
  const fc = (x + half) / cellSize - 0.5;
  const fr = (z + half) / cellSize - 0.5;
  const c0 = Math.floor(fc);
  const r0 = Math.floor(fr);
  const tx = Math.max(0, Math.min(1, fc - c0));
  const tz = Math.max(0, Math.min(1, fr - r0));

  const h00 = getCellElevationRaw(terrain, r0, c0);
  const h10 = getCellElevationRaw(terrain, r0, c0 + 1);
  const h01 = getCellElevationRaw(terrain, r0 + 1, c0);
  const h11 = getCellElevationRaw(terrain, r0 + 1, c0 + 1);
  const hTop = h00 + (h10 - h00) * tx;
  const hBot = h01 + (h11 - h01) * tx;
  let h = hTop + (hBot - hTop) * tz;

  if (h > 0.25) {
    h += Math.sin(x * 0.55) * Math.cos(z * 0.55) * 0.14;
  }
  return h;
}

const AQUATIC_OR_WATERSIDE_KINDS = new Set<ElementKind>([
  'lotus_pond',
  'waterside_lounge',
  'stone_boat',
  'corridor_water',
  'bridge_zigzag',
  'bridge_arch',
  'stepping_stones',
]);

function getElementCollisionBox(el: GardenElement): { hx: number; y0: number; y1: number; hz: number } {
  const s = el.scale || 1;
  if (el.visualVariant === 'pagoda') {
    return { hx: 2.9 * s, y0: 0, y1: 13.0 * s, hz: 2.9 * s };
  }
  switch (el.kind) {
    case 'hall_main':
      return { hx: 4.1 * s, y0: 0, y1: 5.6 * s, hz: 2.9 * s };
    case 'hall_mandarin':
      return { hx: 4.5 * s, y0: 0, y1: 5.9 * s, hz: 3.2 * s };
    case 'study':
      return { hx: 3.1 * s, y0: 0, y1: 4.6 * s, hz: 2.4 * s };
    case 'tower':
      return { hx: 3.6 * s, y0: 0, y1: 7.8 * s, hz: 2.8 * s };
    case 'waterside_lounge':
      return { hx: 3.2 * s, y0: 0, y1: 4.9 * s, hz: 2.5 * s };
    case 'stone_boat':
      return { hx: 4.2 * s, y0: 0, y1: 4.8 * s, hz: 1.9 * s };
    case 'pavilion_hex':
    case 'pavilion_square':
      return { hx: 2.7 * s, y0: 0, y1: 4.9 * s, hz: 2.7 * s };
    case 'pavilion_fan':
      return { hx: 3.1 * s, y0: 0, y1: 4.3 * s, hz: 2.5 * s };
    case 'pavilion_half':
      return { hx: 2.1 * s, y0: 0, y1: 4.2 * s, hz: 1.5 * s };
    case 'corridor_straight':
      return { hx: 2.7 * s, y0: 0, y1: 3.7 * s, hz: 1.55 * s };
    case 'corridor_water':
      return { hx: 3.4 * s, y0: 0, y1: 3.9 * s, hz: 1.55 * s };
    case 'corridor_corner':
      return { hx: 2.9 * s, y0: 0, y1: 3.7 * s, hz: 2.9 * s };
    case 'wall_white':
    case 'wall_lattice':
    case 'gate_moon':
    case 'gate_begonia':
      return { hx: 2.45 * s, y0: 0, y1: 3.0 * s, hz: 0.55 * s };
    case 'rock_taihu_peak':
      return { hx: 1.4 * s, y0: 0, y1: 3.8 * s, hz: 1.4 * s };
    case 'rock_yellow_hill':
      return { hx: 2.7 * s, y0: 0, y1: 3.6 * s, hz: 2.3 * s };
    case 'rock_cave':
      return { hx: 2.3 * s, y0: 0, y1: 3.3 * s, hz: 2.1 * s };
    case 'rock_scatter':
      return { hx: 1.7 * s, y0: 0, y1: 1.6 * s, hz: 1.6 * s };
    case 'tree_pine':
    case 'tree_willow':
    case 'tree_maple':
    case 'tree_plum':
    case 'tree_magnolia':
    case 'tree_osmanthus':
      return { hx: 1.65 * s, y0: 0.9 * s, y1: 4.8 * s, hz: 1.65 * s };
    case 'bamboo_grove':
      return { hx: 1.45 * s, y0: 0, y1: 4.3 * s, hz: 1.45 * s };
    case 'plant_banana':
      return { hx: 1.25 * s, y0: 0, y1: 2.6 * s, hz: 1.25 * s };
    default:
      return { hx: 0.55 * s, y0: 0, y1: 1.6 * s, hz: 0.55 * s };
  }
}

function isPointInsideElement(
  px: number,
  py: number,
  pz: number,
  el: GardenElement,
  pad = 0.4,
): boolean {
  if (
    el.kind === 'lotus_pond' ||
    el.kind === 'bridge_arch' ||
    el.kind === 'bridge_zigzag' ||
    el.kind === 'stepping_stones' ||
    el.kind === 'lantern_stone' ||
    el.kind === 'stone_table'
  ) {
    return false;
  }
  const box = getElementCollisionBox(el);
  const baseY = el.yOffset ?? 0;
  if (py < baseY + box.y0 - pad || py > baseY + box.y1 + pad) return false;
  const dx = px - el.x;
  const dz = pz - el.z;
  const rad = -(el.rotation * Math.PI) / 180;
  const lx = dx * Math.cos(rad) - dz * Math.sin(rad);
  const lz = dx * Math.sin(rad) + dz * Math.cos(rad);
  return Math.abs(lx) <= box.hx + pad && Math.abs(lz) <= box.hz + pad;
}

// ============================================================================
// Deterministic Seeded PRNG & Blueprint Builder DSL
// ============================================================================

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

class BlueprintBuilder {
  readonly gridSize: number;
  readonly cellSize: number;
  readonly terrain: TerrainCellType[][];
  readonly elements: GardenElement[] = [];
  readonly sightlines: SightlineVector[] = [];
  tourPath: [number, number][] = [];
  viewpoints: ScenicViewpoint[] = [];
  private idSeq = 1;
  private prefix: string;
  private explicitYIds = new Set<string>();

  constructor(prefix: string, gridSize: number, cellSize = 1.5, baseCell: TerrainCellType = 'ground') {
    this.prefix = prefix;
    this.gridSize = gridSize;
    this.cellSize = cellSize;
    this.terrain = Array.from({ length: gridSize }, () =>
      Array.from({ length: gridSize }, () => baseCell),
    );
  }

  get halfSpan(): number {
    return (this.gridSize * this.cellSize) / 2;
  }

  setCell(row: number, col: number, type: TerrainCellType) {
    if (row >= 0 && row < this.gridSize && col >= 0 && col < this.gridSize) {
      this.terrain[row][col] = type;
    }
  }

  fillRect(r0: number, c0: number, r1: number, c1: number, type: TerrainCellType) {
    for (let r = Math.max(0, r0); r <= Math.min(this.gridSize - 1, r1); r++) {
      for (let c = Math.max(0, c0); c <= Math.min(this.gridSize - 1, c1); c++) {
        this.terrain[r][c] = type;
      }
    }
  }

  /** Paint organic ellipse in world coordinates (x, z) with semi-axes (rx, rz) */
  paintEllipseWorld(
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    type: TerrainCellType,
    wobble = 0.12,
    seed = 1,
  ) {
    for (let r = 0; r < this.gridSize; r++) {
      for (let c = 0; c < this.gridSize; c++) {
        const { x, z } = gridToWorld(r, c, this.gridSize, this.cellSize);
        const dx = (x - cx) / Math.max(0.1, rx);
        const dz = (z - cz) / Math.max(0.1, rz);
        const ang = Math.atan2(dz, dx);
        const organic =
          1 +
          wobble * Math.sin(ang * 3 + seed) +
          wobble * 0.6 * Math.cos(ang * 5 - seed * 1.3);
        if (dx * dx + dz * dz <= organic * organic) {
          this.terrain[r][c] = type;
        }
      }
    }
  }

  /** Paint winding garden path through a sequence of world points */
  paintPath(points: [number, number][], type: TerrainCellType = 'path', halfWidth = 1.0) {
    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i];
      const [x2, z2] = points[i + 1];
      const steps = Math.max(4, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (this.cellSize * 0.45)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        for (let r = 0; r < this.gridSize; r++) {
          for (let c = 0; c < this.gridSize; c++) {
            const w = gridToWorld(r, c, this.gridSize, this.cellSize);
            if (Math.hypot(w.x - px, w.z - pz) <= halfWidth && this.terrain[r][c] !== 'water') {
              this.terrain[r][c] = type;
            }
          }
        }
      }
    }
  }

  add(
    kind: ElementKind,
    x: number,
    z: number,
    opts: {
      name?: string;
      label?: string;
      plaqueText?: string;
      rotation?: number;
      scale?: number;
      yOffset?: number;
      roofStyle?: RoofStyle;
      timberFinish?: TimberFinish;
      latticePattern?: LatticePattern;
      rockeryType?: RockeryType;
      architecturalNote?: string;
      visualVariant?: GardenElement['visualVariant'];
    } = {},
  ): GardenElement {
    const cat = ELEMENT_CATALOG_BY_KIND[kind];
    const id = `${this.prefix}_el_${this.idSeq++}`;
    let yOff = opts.yOffset;
    if (yOff !== undefined) {
      this.explicitYIds.add(id);
    } else {
      const elev = sampleTerrainElevation(this.terrain, this.gridSize, this.cellSize, x, z);
      yOff = elev > 0.15 ? Math.max(0, Number(elev.toFixed(2))) : 0;
    }
    const el: GardenElement = {
      id,
      kind,
      category: cat.category,
      layer: cat.layer,
      name: opts.name ?? cat.name,
      label: opts.label ?? opts.name ?? cat.name,
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
      yOffset: yOff,
      rotation: opts.rotation ?? 0,
      scale: opts.scale ?? cat.defaultScale,
      roofStyle: opts.roofStyle ?? cat.defaultRoofStyle,
      timberFinish: opts.timberFinish ?? cat.defaultTimberFinish,
      latticePattern: opts.latticePattern ?? cat.defaultLatticePattern,
      plaqueText: opts.plaqueText,
      rockeryType: opts.rockeryType ?? cat.defaultRockeryType,
      architecturalNote: opts.architecturalNote ?? cat.summary,
      structuralSpec: cat.structuralSpec,
      visualVariant: opts.visualVariant ?? cat.visualVariant,
    };
    this.elements.push(el);
    return el;
  }

  /** Builds a classical whitewashed perimeter wall around the garden, leaving optional openings */
  addPerimeterWalls(opts: {
    skipNorth?: boolean;
    skipSouth?: boolean;
    skipEast?: boolean;
    skipWest?: boolean;
    skipWaterWalls?: boolean;
    minZ?: number;
    maxZ?: number;
    moonGateOn?: 'south' | 'east' | 'west' | 'north' | 'none';
    moonGatePlaque?: string;
    latticeOnNorth?: boolean;
    latticePattern?: LatticePattern;
    wallVisualVariant?: GardenElement['visualVariant'];
    useCloudWalls?: boolean;
  } = {}) {
    const half = this.halfSpan - 1.1;
    const step = 4.55;
    const count = Math.max(3, Math.round((half * 2) / step));
    const actualStep = (half * 2) / count;
    const midIdx = Math.floor(count / 2);

    const shouldPlace = (wx: number, wz: number): boolean => {
      if (opts.minZ !== undefined && wz < opts.minZ) return false;
      if (opts.maxZ !== undefined && wz > opts.maxZ) return false;
      if (opts.skipWaterWalls) {
        const { row, col } = worldToGrid(wx, wz, this.gridSize, this.cellSize);
        if (this.terrain[row]?.[col] === 'water') return false;
      }
      return true;
    };

    for (let i = 0; i < count; i++) {
      const pos = -half + (i + 0.5) * actualStep;
      const wallScale = actualStep / 4.55;

      // North wall (-Z)
      if (!opts.skipNorth && shouldPlace(pos, -half)) {
        const isGate = opts.moonGateOn === 'north' && i === midIdx;
        const kind: ElementKind = isGate
          ? 'gate_moon'
          : opts.latticeOnNorth || i % 2 === 1
            ? 'wall_lattice'
            : 'wall_white';
        const variant =
          opts.wallVisualVariant ??
          (opts.useCloudWalls && kind === 'wall_white' && i % 2 === 0 ? 'cloud_wall' : undefined);
        this.add(kind, pos, -half, {
          rotation: 0,
          scale: wallScale,
          plaqueText: isGate ? opts.moonGatePlaque : undefined,
          latticePattern: opts.latticePattern ?? 'ice_crack',
          visualVariant: variant,
        });
      }

      // South wall (+Z)
      if (!opts.skipSouth && shouldPlace(pos, half)) {
        const isGate = (opts.moonGateOn ?? 'south') === 'south' && i === midIdx;
        const kind: ElementKind = isGate
          ? 'gate_moon'
          : i === midIdx - 1 || i === midIdx + 1
            ? 'wall_lattice'
            : 'wall_white';
        const variant =
          opts.wallVisualVariant ??
          (opts.useCloudWalls && kind === 'wall_white' && i % 2 === 0 ? 'cloud_wall' : undefined);
        this.add(kind, pos, half, {
          rotation: 180,
          scale: wallScale,
          plaqueText: isGate ? opts.moonGatePlaque ?? '探幽入胜' : undefined,
          latticePattern: opts.latticePattern ?? 'begonia',
          visualVariant: variant,
        });
      }

      // West wall (-X)
      if (!opts.skipWest && shouldPlace(-half, pos)) {
        const isGate = opts.moonGateOn === 'west' && i === midIdx;
        const kind: ElementKind = isGate
          ? 'gate_begonia'
          : i % 3 === 1
            ? 'wall_lattice'
            : 'wall_white';
        const variant =
          opts.wallVisualVariant ??
          (opts.useCloudWalls && kind === 'wall_white' && i % 2 === 0 ? 'cloud_wall' : undefined);
        this.add(kind, -half, pos, {
          rotation: 90,
          scale: wallScale,
          plaqueText: isGate ? opts.moonGatePlaque : undefined,
          latticePattern: opts.latticePattern ?? 'octagonal',
          visualVariant: variant,
        });
      }

      // East wall (+X)
      if (!opts.skipEast && shouldPlace(half, pos)) {
        const isGate = opts.moonGateOn === 'east' && i === midIdx;
        const kind: ElementKind = isGate
          ? 'gate_moon'
          : i % 3 === 1
            ? 'wall_lattice'
            : 'wall_white';
        const variant =
          opts.wallVisualVariant ??
          (opts.useCloudWalls && kind === 'wall_white' && i % 2 === 0 ? 'cloud_wall' : undefined);
        this.add(kind, half, pos, {
          rotation: -90,
          scale: wallScale,
          plaqueText: isGate ? opts.moonGatePlaque : undefined,
          latticePattern: opts.latticePattern ?? 'swastika',
          visualVariant: variant,
        });
      }
    }
  }

  addSightline(
    label: string,
    technique: SightlineVector['technique'],
    from: [number, number, number],
    to: [number, number, number],
    description: string,
  ) {
    this.sightlines.push({
      id: `${this.prefix}_sl_${this.sightlines.length + 1}`,
      label,
      technique,
      from,
      to,
      description,
    });
  }

  addViewpoint(vp: Omit<ScenicViewpoint, 'id'>) {
    this.viewpoints.push({
      id: `${this.prefix}_vp_${this.viewpoints.length + 1}`,
      ...vp,
    });
  }

  private finalizePlacement() {
    const waterCells: Array<{ row: number; col: number; x: number; z: number; interior: boolean }> = [];
    const dryCells: Array<{ row: number; col: number; x: number; z: number; cell: TerrainCellType }> = [];

    for (let r = 0; r < this.gridSize; r++) {
      for (let c = 0; c < this.gridSize; c++) {
        const cell = this.terrain[r]?.[c] ?? 'ground';
        const { x, z } = gridToWorld(r, c, this.gridSize, this.cellSize);
        if (cell === 'water') {
          const interior =
            this.terrain[r - 1]?.[c] === 'water' &&
            this.terrain[r + 1]?.[c] === 'water' &&
            this.terrain[r]?.[c - 1] === 'water' &&
            this.terrain[r]?.[c + 1] === 'water';
          waterCells.push({ row: r, col: c, x, z, interior });
        } else {
          dryCells.push({ row: r, col: c, x, z, cell });
        }
      }
    }

    const placedLotus: Array<{ x: number; z: number }> = [];
    const solidObstacles = this.elements.filter(
      (e) =>
        e.category === 'building' ||
        e.category === 'wall' ||
        e.category === 'rockery' ||
        e.category === 'corridor',
    );

    // 1. Validate lotus ponds (must sit strictly on water cells; drop if garden has no water)
    for (let i = this.elements.length - 1; i >= 0; i--) {
      const el = this.elements[i];
      if (el.kind !== 'lotus_pond') continue;
      if (waterCells.length === 0) {
        this.elements.splice(i, 1);
        continue;
      }
      const { row, col } = worldToGrid(el.x, el.z, this.gridSize, this.cellSize);
      if (this.terrain[row]?.[col] !== 'water') {
        let best = waterCells[0];
        let bestScore = Infinity;
        for (const wc of waterCells) {
          const dist = Math.hypot(wc.x - el.x, wc.z - el.z);
          const lotusCrowding = placedLotus.some((p) => Math.hypot(p.x - wc.x, p.z - wc.z) < 2.1)
            ? 8.0
            : 0;
          const structOverlap = this.elements.some(
            (o) =>
              o !== el &&
              (o.kind === 'bridge_arch' ||
                o.kind === 'bridge_zigzag' ||
                o.kind === 'stepping_stones' ||
                o.kind === 'stone_boat' ||
                o.kind === 'corridor_water') &&
              Math.hypot(o.x - wc.x, o.z - wc.z) < 2.4,
          )
            ? 10.0
            : 0;
          const edgePenalty = wc.interior ? 0 : 1.5;
          const score = dist + lotusCrowding + structOverlap + edgePenalty;
          if (score < bestScore) {
            bestScore = score;
            best = wc;
          }
        }
        el.x = Math.round(best.x * 100) / 100;
        el.z = Math.round(best.z * 100) / 100;
      }
      el.yOffset = 0;
      placedLotus.push({ x: el.x, z: el.z });
    }

    // 2. Snap any non-aquatic/non-waterside elements out of water onto nearest dry cell & sync mound yOffset
    if (dryCells.length > 0) {
      for (const el of this.elements) {
        if (AQUATIC_OR_WATERSIDE_KINDS.has(el.kind)) continue;
        const { row, col } = worldToGrid(el.x, el.z, this.gridSize, this.cellSize);
        if (this.terrain[row]?.[col] === 'water') {
          let best = dryCells[0];
          let bestScore = Infinity;
          for (const dc of dryCells) {
            const dist = Math.hypot(dc.x - el.x, dc.z - el.z);
            const crowd = solidObstacles.some(
              (o) => o !== el && Math.hypot(o.x - dc.x, o.z - dc.z) < 1.7,
            )
              ? 4.5
              : 0;
            const moundPref =
              el.category === 'building' && el.kind !== 'pavilion_hex' && el.kind !== 'pavilion_square' && dc.cell === 'mound'
                ? 2.0
                : 0;
            const score = dist + crowd + moundPref;
            if (score < bestScore) {
              bestScore = score;
              best = dc;
            }
          }
          el.x = Math.round(best.x * 100) / 100;
          el.z = Math.round(best.z * 100) / 100;
          const elev = sampleTerrainElevation(this.terrain, this.gridSize, this.cellSize, el.x, el.z);
          el.yOffset = elev > 0.15 ? Math.max(0, Number(elev.toFixed(2))) : 0;
        } else if (!this.explicitYIds.has(el.id)) {
          const elev = sampleTerrainElevation(this.terrain, this.gridSize, this.cellSize, el.x, el.z);
          el.yOffset = elev > 0.15 ? Math.max(0, Number(elev.toFixed(2))) : 0;
        }
      }
    }

    // 3. Ensure first-person starting point tourPath[0] sits on dry land (or bridge) inside garden
    if (this.tourPath.length > 0 && dryCells.length > 0) {
      const [tx, tz] = this.tourPath[0];
      const { row, col } = worldToGrid(tx, tz, this.gridSize, this.cellSize);
      const onBridge = this.elements.some(
        (e) =>
          (e.kind === 'bridge_arch' ||
            e.kind === 'bridge_zigzag' ||
            e.kind === 'corridor_water' ||
            e.kind === 'stepping_stones') &&
          Math.hypot(e.x - tx, e.z - tz) < 2.2,
      );
      if (this.terrain[row]?.[col] === 'water' && !onBridge) {
        let best = dryCells[0];
        let bestDist = Infinity;
        for (const dc of dryCells) {
          const d = Math.hypot(dc.x - tx, dc.z - tz) + (dc.cell === 'path' || dc.cell === 'paving' ? 0 : 1.0);
          if (d < bestDist) {
            bestDist = d;
            best = dc;
          }
        }
        this.tourPath[0] = [Math.round(best.x * 100) / 100, Math.round(best.z * 100) / 100];
      }
    }

    // 4. Ensure no viewpoint cameraPos collides with any solid element
    const maxBound = this.halfSpan + 3.5;
    for (const vp of this.viewpoints) {
      let [cx, cy, cz] = vp.cameraPos;
      const [lx, ly, lz] = vp.lookAt;
      const collides = (x: number, y: number, z: number) =>
        this.elements.some((el) => isPointInsideElement(x, y, z, el, 0.42));

      if (collides(cx, cy, cz)) {
        const dx = lx - cx;
        const dz = lz - cz;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        const fx = dx / len;
        const fz = dz / len;
        const rx = -fz;
        const rz = fx;

        const candidates: Array<[number, number, number]> = [];
        for (let step = 0.8; step <= 5.6; step += 0.8) {
          candidates.push([cx + fx * step, cy, cz + fz * step]);
          candidates.push([cx - fx * step, cy, cz - fz * step]);
          candidates.push([cx + rx * step, cy, cz + rz * step]);
          candidates.push([cx - rx * step, cy, cz - rz * step]);
          candidates.push([cx + fx * step + rx * 1.4, cy, cz + fz * step + rz * 1.4]);
          candidates.push([cx + fx * step - rx * 1.4, cy, cz + fz * step - rz * 1.4]);
        }
        for (const [nx, ny, nz] of candidates) {
          if (
            Math.abs(nx) <= maxBound &&
            Math.abs(nz) <= maxBound &&
            !collides(nx, ny, nz)
          ) {
            cx = Math.round(nx * 100) / 100;
            cy = Math.round(ny * 100) / 100;
            cz = Math.round(nz * 100) / 100;
            break;
          }
        }
        vp.cameraPos = [cx, cy, cz];
      }
    }
  }

  build(id: string, name: string, gardenId?: string): GardenBlueprint {
    this.finalizePlacement();
    return {
      id,
      gardenId,
      name,
      author: '苏州园林博览馆 · 营造档案',
      gridSize: this.gridSize,
      cellSize: this.cellSize,
      terrain: this.terrain,
      elements: this.elements,
      sightlines: this.sightlines,
      tourPath: this.tourPath,
      viewpoints: this.viewpoints,
      updatedAt: new Date().toISOString(),
    };
  }
}

// ============================================================================
// Hand-Crafted UNESCO World Heritage & Masterpiece Garden Blueprints
// ============================================================================

/** 1. 拙政园 (Humble Administrator's Garden) — 广水双岛 + 小飞虹 + 远香堂 + 香洲 + 见山楼 */
function buildZhuozhengyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zzy', 34, 1.5, 'moss');

  // Expansive central water lake (~55% water, signature of 拙政园中园)
  b.paintEllipseWorld(0, -1, 17.5, 13.5, 'water', 0.14, 1.2);
  b.paintEllipseWorld(-11, 6, 7.5, 7.0, 'water', 0.15, 2.4);
  b.paintEllipseWorld(12, 5, 6.5, 5.5, 'water', 0.12, 3.8);

  // Southern shore platform for 远香堂 & 倚玉轩
  b.paintEllipseWorld(0, 14.5, 13.5, 6.2, 'paving', 0.08, 0.5);
  // Iconic Twin Islands (西岛雪香云蔚亭 & 东岛待霜亭) rising inside the broad lake!
  b.paintEllipseWorld(-6.2, -3.5, 4.8, 3.9, 'mound', 0.14, 4.1);
  b.paintEllipseWorld(6.5, -2.8, 4.5, 3.6, 'mound', 0.14, 5.2);
  // Northern bank for 见山楼 & 荷风四面亭 peninsula
  b.paintEllipseWorld(-13, -15, 7.5, 4.8, 'ground', 0.1, 1.8);
  b.paintEllipseWorld(13, -15, 7.5, 4.8, 'ground', 0.1, 2.7);
  b.paintEllipseWorld(-17.5, 13, 5.5, 5.5, 'paving', 0.1, 3.1);
  // East shore peninsula for 梧竹幽居亭 & 波形水廊
  b.paintEllipseWorld(16.2, 10.5, 3.4, 3.4, 'paving', 0.08, 2.1);
  b.paintEllipseWorld(19.8, -1.5, 2.4, 7.2, 'paving', 0.06, 1.4);

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '拙政佳境', latticePattern: 'ice_crack', useCloudWalls: true });

  // Core signature halls & pavilions
  b.add('hall_main', 0, 12.2, {
    name: '远香堂',
    plaqueText: '远香堂',
    rotation: 180,
    scale: 1.18,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    architecturalNote: '中园核心四面厅，面北临池赏十里荷风，取周敦颐「香远益清」之意。',
  });

  // Twin islands pavilions
  b.add('pavilion_square', -6.2, -3.5, {
    name: '雪香云蔚亭',
    plaqueText: '雪香云蔚',
    yOffset: 0.95,
    rotation: 15,
    scale: 1.05,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '立于西岛之巅，遍植老梅，冬雪暗香，统领中园山水构图。',
  });
  b.add('pavilion_hex', 6.5, -2.8, {
    name: '待霜亭',
    plaqueText: '待霜亭',
    yOffset: 0.9,
    rotation: -20,
    scale: 1.02,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '东岛制高点，周边广植桔树红枫，呼应秋霜丹霞之景。',
  });

  // Iconic vermilion water-crossing corridor 小飞虹!
  b.add('corridor_water', -7.8, 7.4, {
    name: '小飞虹',
    plaqueText: '小飞虹',
    rotation: 12,
    scale: 1.15,
    roofStyle: 'juanpeng',
    timberFinish: 'vermilion',
    architecturalNote: '苏州园林中独一无二的朱栏水廊桥，红影落波如长虹卧水。',
  });

  // Iconic Stone Boat 香洲 & Northwest Tower 见山楼
  b.add('stone_boat', -15.2, 2.2, {
    name: '香洲',
    plaqueText: '香洲',
    rotation: 18,
    scale: 1.12,
    timberFinish: 'nanmu',
    architecturalNote: '两层石舫造型优美，前敞亭、中花厅、后澄观楼，停泊碧波湾畔。',
  });
  b.add('tower', -14.2, -14.2, {
    name: '见山楼',
    plaqueText: '见山楼',
    rotation: 28,
    scale: 1.08,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '三面临水之双层楼阁，登楼遥望北寺塔与江南山色，取陶潜「悠然见南山」。',
  });

  // West Garden Mandarin Hall 卅六鸳鸯馆 & Fan Pavilion 与谁同坐轩
  b.add('hall_mandarin', -16.8, 13.4, {
    name: '卅六鸳鸯馆',
    plaqueText: '卅六鸳鸯馆',
    rotation: 55,
    scale: 0.98,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    architecturalNote: '西园主体鸳鸯厅，南为十八曼陀罗花馆，北为卅六鸳鸯馆，彩窗绚丽。',
  });
  b.add('pavilion_fan', -14.5, -5.8, {
    name: '与谁同坐轩',
    plaqueText: '与谁同坐',
    rotation: 112,
    scale: 1.0,
    roofStyle: 'juanpeng',
    architecturalNote: '经典折扇造型水轩，取苏轼「与谁同坐？明月清风我」。',
  });

  // East waterside pavilion 梧竹幽居 & 荷风四面亭
  b.add('pavilion_hex', 15.2, 9.8, {
    name: '梧竹幽居亭',
    plaqueText: '梧竹幽居',
    rotation: -45,
    scale: 1.05,
    architecturalNote: '四面白墙开满月洞门，背倚翠竹梧桐，框景四方佳色。',
  });
  b.add('waterside_lounge', 14.5, -13.5, {
    name: '芙蓉榭',
    plaqueText: '芙蓉榭',
    rotation: -25,
    scale: 1.05,
    architecturalNote: '一半架于东池水面之上，凭栏赏荷听雨之绝佳水榭。',
  });

  // Connecting bridges & internal framing moon gate
  b.add('bridge_arch', 0.2, -3.2, { name: '双岛青石桥', rotation: 6, scale: 1.0 });
  b.add('bridge_zigzag', 8.5, 4.8, { name: '荷塘曲桥', rotation: 38, scale: 1.05 });
  b.add('bridge_arch', -11.5, -8.5, { name: '柳荫石桥', rotation: 62, scale: 0.92 });
  b.add('gate_moon', 10.6, 14.2, {
    name: '海棠春坞月门',
    plaqueText: '海棠春坞',
    rotation: -35,
    scale: 1.05,
    architecturalNote: '枇杷园圆洞门，步入即框见远香堂飞檐与双岛山水。',
  });
  b.add('corridor_straight', 19.2, -1.5, { name: '波形水廊', rotation: 90, scale: 1.15 });
  b.add('corridor_corner', 18.2, -9.5, { name: '折角游廊', rotation: 180, scale: 1.05 });

  // Rockeries (黄石与太湖石相间)
  b.add('rock_yellow_hill', -5.2, -6.2, { name: '西岛黄石山', yOffset: 0.55, scale: 1.05 });
  b.add('rock_taihu_peak', 5.2, 13.8, { name: '远香堂太湖石峰', scale: 1.1 });
  b.add('rock_scatter', 10.2, -5.2, { name: '东岛驳岸湖石', scale: 1.1 });
  b.add('rock_scatter', -2.5, 9.2, { name: '池岸叠石', scale: 0.95 });

  // Signature Four-Season Flora & Rich Lotus Ponds (夏荷满池!)
  b.add('lotus_pond', -1.2, 3.8, { scale: 1.35 });
  b.add('lotus_pond', 4.5, 2.2, { scale: 1.25 });
  b.add('lotus_pond', -4.5, 1.8, { scale: 1.18 });
  b.add('lotus_pond', 11.2, -6.5, { scale: 1.2 });
  b.add('tree_willow', -11.8, 1.5, { scale: 1.25 });
  b.add('tree_willow', 11.5, 3.5, { scale: 1.2 });
  b.add('tree_plum', -8.8, -2.5, { yOffset: 0.55, scale: 1.12 });
  b.add('tree_plum', -4.2, -1.4, { yOffset: 0.65, scale: 1.05 });
  b.add('tree_maple', 8.8, -3.5, { yOffset: 0.55, scale: 1.22 });
  b.add('tree_maple', 17.5, 5.2, { scale: 1.15 });
  b.add('tree_pine', -15.8, -10.5, { scale: 1.25 });
  b.add('tree_magnolia', -5.8, 16.5, { scale: 1.15 });
  b.add('tree_osmanthus', 6.8, 16.2, { scale: 1.15 });
  b.add('bamboo_grove', 16.5, 14.5, { scale: 1.2 });
  b.add('bamboo_grove', -20.0, 6.2, { scale: 1.18 });
  b.add('plant_banana', 3.6, 15.2, { scale: 1.1 });

  // Stone lanterns & table
  b.add('lantern_stone', -3.4, 9.6, { scale: 1.0 });
  b.add('lantern_stone', 3.4, 9.6, { scale: 1.0 });
  b.add('lantern_stone', -11.4, -12.0, { scale: 1.0 });
  b.add('stone_table', 13.5, 14.8, { scale: 1.0 });

  b.tourPath = [
    [0, 22], [0, 15.5], [-6.5, 11.5], [-7.8, 7.4], [-13.5, 4.5],
    [-11.5, -8.5], [-6.2, -3.5], [0.2, -3.2], [6.5, -2.8],
    [8.5, 4.8], [13.5, 10.5], [10.6, 14.2], [0, 15.5],
  ];
  b.paintPath([[0, 22], [0, 15.5], [-7.5, 13.5], [10.6, 14.2], [15.2, 9.8]], 'path', 1.1);

  b.addSightline('远香堂望双岛', '对景', [0, 2.2, 10.8], [-6.2, 3.0, -3.5], '远香堂北窗直对西岛雪香云蔚亭，中间荷池烟波万顷。');
  b.addSightline('海棠春坞框景', '框景', [12.8, 1.7, 16.5], [0, 2.5, 11.5], '透过月洞门圆框裁剪远香堂飞檐与池岸苍松。');
  b.addSightline('小飞虹水廊借景', '夹景', [-7.8, 2.0, 9.2], [-14.2, 4.8, -14.2], '跨水朱栏引视线直抵北岸见山楼，水天一色。');
  b.addSightline('见山楼借远山', '借景', [-14.2, 5.2, -13.5], [6.5, 3.2, -2.8], '登临见山楼俯瞰双岛亭影，远借姑苏城北塔影山光。');

  b.addViewpoint({
    name: '远香堂临池赏荷',
    subtitle: '中园南北主轴 · 对景佳位',
    description: '立于远香堂北阶，眼前碧波荷影，双岛雪香云蔚亭与待霜亭遥相呼应。',
    poeticQuote: '香远益清，亭亭净植',
    cameraPos: [0.4, 2.4, 8.1],
    lookAt: [-1.5, 1.8, -3.5],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '小飞虹朱廊凌波',
    subtitle: '水廊观景 · 倒影成虹',
    description: '斜望朱红小飞虹水廊横跨碧波，背后香洲画舫与见山楼层叠入画。',
    poeticQuote: '一水横陈朱栏影，双亭对峙碧波心',
    cameraPos: [-6.8, 2.8, 12.6],
    lookAt: [-10.5, 2.0, 2.5],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '海棠春坞月门框景',
    subtitle: '经典圆洞框景视角',
    description: '立于枇杷园月洞门外，借满月石框收摄园中厅堂与翠荷山影。',
    poeticQuote: '门掩春光一轮月，窗含秋水半池云',
    cameraPos: [13.2, 1.65, 17.6],
    lookAt: [4.2, 1.8, 6.2],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '见山楼鸟瞰全园',
    subtitle: '西北高处俯览广水双岛',
    description: '自见山楼高阁斜瞰拙政园水阔山明、曲桥亭榭交错之大格局。',
    poeticQuote: '采菊东篱下，悠然见南山',
    cameraPos: [-19.5, 13.5, -18.5],
    lookAt: [1.0, 1.2, 2.0],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 2. 留园 (Lingering Garden) — 涵碧山房 + 冠云峰 + 五峰仙馆 + 曲溪楼 + 闻木樨香轩 */
function buildLiuyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('ly', 32, 1.5, 'paving');

  // Central pond + East Guanyun reflection pool (浣云沼)
  b.paintEllipseWorld(-3.8, -0.5, 9.2, 8.4, 'water', 0.14, 2.1);
  b.paintEllipseWorld(12.2, -0.6, 3.8, 2.8, 'water', 0.12, 4.4);
  // Western hills for 闻木樨香轩 + dry courtyard stone plinth for 冠云峰
  b.paintEllipseWorld(-14.5, -4.5, 5.2, 7.2, 'mound', 0.14, 1.7);
  b.paintEllipseWorld(-3.5, -13.5, 9.5, 4.8, 'moss', 0.1, 3.2);
  b.paintEllipseWorld(11.5, 10.5, 8.5, 7.2, 'paving', 0.08, 0.9);
  b.paintEllipseWorld(12.2, -5.6, 2.8, 2.2, 'paving', 0.04, 0.5);

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '吴下名园', latticePattern: 'begonia', useCloudWalls: true });

  // Central Pool Halls
  b.add('hall_main', -3.8, 10.8, {
    name: '涵碧山房',
    plaqueText: '涵碧山房',
    rotation: 180,
    scale: 1.15,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '中园核心主厅，面池荷风清雅，与明瑟楼连成一体，尽收全池山光水色。',
  });
  b.add('tower', -11.2, 10.2, {
    name: '明瑟楼',
    plaqueText: '明瑟楼',
    rotation: 155,
    scale: 0.98,
    architecturalNote: '紧邻涵碧山房，二层明窗如画舫，取郦道元《水经注》「目对鱼鸟，水木明瑟」。',
  });
  b.add('study', -14.2, -4.5, {
    name: '闻木樨香轩',
    plaqueText: '闻木樨香',
    yOffset: 0.9,
    rotation: 85,
    scale: 1.0,
    roofStyle: 'juanpeng',
    architecturalNote: '立于西山高阜，轩前满植丹桂，仲秋清风送香满池。',
  });
  b.add('pavilion_hex', -3.5, -11.5, {
    name: '可亭',
    plaqueText: '可亭',
    yOffset: 0.65,
    rotation: 0,
    scale: 1.02,
    architecturalNote: '六角攒尖小亭踞北岸山石，亭影落水，为留园中池北端高潮。',
  });
  b.add('waterside_lounge', 5.2, -4.2, {
    name: '清风池馆',
    plaqueText: '清风池馆',
    rotation: -90,
    scale: 1.0,
    architecturalNote: '东岸临水花榭，西向纳涵碧池清风与落日余晖。',
  });

  // East Courtyard — 冠云峰 (Supreme Taihu Peak!) & 五峰仙馆
  b.add('rock_taihu_peak', 12.2, -5.4, {
    name: '冠云峰',
    label: '冠云峰 · 江南四大名石',
    scale: 1.55,
    rockeryType: '太湖石',
    architecturalNote: '高6.5米宋代花石纲遗物，江南园林太湖石孤峰之冠，尽显瘦皱漏透四绝。',
  });
  b.add('tower', 12.4, -14.2, {
    name: '冠云楼',
    plaqueText: '冠云楼',
    rotation: 0,
    scale: 1.06,
    architecturalNote: '正对冠云峰而建，上下两层皆可仰观俯赏孤峰云影。',
  });
  b.add('pavilion_square', 17.8, -3.8, {
    name: '冠云亭',
    plaqueText: '冠云亭',
    rotation: -90,
    scale: 0.92,
  });
  b.add('hall_mandarin', 12.2, 11.4, {
    name: '五峰仙馆',
    plaqueText: '五峰仙馆',
    rotation: 180,
    scale: 1.06,
    timberFinish: 'nanmu',
    architecturalNote: '江南名园最大楠木厅堂，梁柱尽用金丝楠木，气度雍容。',
  });

  // Winding signature entrance corridor (曲溪楼 & 长廊漏窗) + dividing wall with Begonia gate
  b.add('wall_lattice', 7.2, 5.2, { rotation: 90, latticePattern: 'ice_crack' });
  b.add('gate_begonia', 7.2, 0.4, {
    name: '留园海棠门',
    plaqueText: '探幽',
    rotation: 90,
    scale: 1.05,
    architecturalNote: '分隔中园水景与东园冠云峰庭院，一步穿门即现冠云孤峰奇观。',
  });
  b.add('wall_lattice', 7.2, -9.8, { rotation: 90, latticePattern: 'begonia' });
  b.add('corridor_straight', 1.5, 16.5, { name: '古木交柯长廊', rotation: 0, scale: 1.12 });
  b.add('corridor_corner', -9.5, 16.5, { name: '曲溪转廊', rotation: 0, scale: 1.05 });
  b.add('bridge_zigzag', -4.2, 2.2, { name: '涵碧曲桥', rotation: 15, scale: 1.02 });
  b.add('stepping_stones', 12.2, 0.2, { name: '浣云汀步', rotation: 0, scale: 0.85 });

  // Rockeries & Signature Plants (百年银杏/桂花/玉兰/松竹)
  b.add('rock_yellow_hill', -9.8, -10.5, { name: '中园叠山', scale: 1.08 });
  b.add('rock_scatter', 15.8, -1.2, { name: '瑞云岫云配石', scale: 1.0 });
  b.add('rock_scatter', 7.5, 12.2, { name: '五峰仙馆湖石', scale: 0.95 });
  b.add('lotus_pond', -5.8, -1.5, { scale: 1.25 });
  b.add('lotus_pond', 0.8, -2.8, { scale: 1.1 });
  b.add('tree_osmanthus', -12.8, -0.5, { scale: 1.25 });
  b.add('tree_osmanthus', -15.8, -8.5, { scale: 1.18 });
  b.add('tree_maple', -14.8, 4.2, { scale: 1.2 });
  b.add('tree_magnolia', 17.5, 8.2, { scale: 1.15 });
  b.add('tree_pine', -0.5, -14.5, { scale: 1.22 });
  b.add('tree_willow', 3.2, 2.5, { scale: 1.12 });
  b.add('bamboo_grove', 18.2, -11.5, { scale: 1.22 });
  b.add('plant_banana', 16.2, 13.5, { scale: 1.05 });
  b.add('lantern_stone', 0.2, 8.2, { scale: 1.0 });
  b.add('lantern_stone', 9.2, -3.5, { scale: 1.0 });
  b.add('stone_table', 16.5, 4.5, { scale: 1.0 });

  b.tourPath = [
    [0, 20.5], [1.5, 16.5], [-3.8, 13.5], [-4.2, 2.2], [-12.5, -4.2],
    [-3.5, -11.5], [5.2, -4.2], [7.2, 0.4], [12.2, 0.2], [12.4, -10.5], [12.2, 11.4],
  ];
  b.paintPath([[0, 20.5], [-3.8, 13.5], [7.2, 0.4], [12.2, 6.5], [12.2, 11.4]], 'path', 1.1);

  b.addSightline('涵碧山房对可亭', '对景', [-3.8, 2.2, 8.8], [-3.5, 2.6, -11.5], '中园南北对景主轴，隔池仰望山石与可亭倒影。');
  b.addSightline('海棠洞门框冠云峰', '框景', [4.5, 1.7, 0.4], [12.2, 3.2, -3.8], '穿越海棠门洞，太湖石冠云峰巍然耸立于花瓣框中。');
  b.addSightline('冠云楼俯仰孤峰', '对景', [12.4, 4.2, -12.0], [12.2, 2.6, -3.8], '冠云峰、浣云沼与冠云楼三者成严格轴线构图。');

  b.addViewpoint({
    name: '涵碧山房全景',
    subtitle: '中园理水精华 · 步移景异',
    description: '从涵碧山房池畔北望，可亭、曲桥、清风池馆与闻木樨香轩层次分明。',
    poeticQuote: '涵碧清风留客驻，半池秋水映山房',
    cameraPos: [-2.8, 2.4, 6.8],
    lookAt: [-4.0, 2.0, -7.5],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '海棠门框冠云峰',
    subtitle: '留园东院标志框景',
    description: '透过中东隔墙海棠花洞门，将6.5米太湖石绝品冠云峰尽收画框。',
    poeticQuote: '云根千尺立清秋，瘦皱漏透冠江南',
    cameraPos: [3.6, 1.65, 0.4],
    lookAt: [12.2, 2.8, -5.4],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '冠云峰仰观',
    subtitle: '浣云沼畔太湖名峰',
    description: '立于浣云沼南岸仰赏冠云峰凌云孤姿，背衬冠云楼黛瓦重檐。',
    cameraPos: [12.2, 1.9, 3.8],
    lookAt: [12.2, 3.0, -5.5],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 3. 网师园 (Master of the Nets Garden) — 彩霞池 + 月到风来亭 + 濯缨水阁 + 殿春簃 + 引静桥 */
function buildWangshiyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('wsy', 24, 1.5, 'paving');

  // Intimate luminous central pool 彩霞池
  b.paintEllipseWorld(0.5, 0.5, 7.6, 6.2, 'water', 0.11, 1.5);
  b.paintEllipseWorld(-5.5, 5.2, 3.2, 2.4, 'water', 0.1, 2.8);
  b.paintEllipseWorld(-11.5, -10.5, 5.5, 5.5, 'paving', 0.08, 0.4); // 殿春簃小院!

  b.addPerimeterWalls({ moonGateOn: 'west', moonGatePlaque: '竹外一枝', latticePattern: 'ice_crack' });

  // Classic ring of intimate waterside structures around 彩霞池 ("以小见大"典范!)
  b.add('hall_main', 0.8, 10.5, {
    name: '小山丛桂轩',
    plaqueText: '小山丛桂',
    rotation: 180,
    scale: 1.0,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '彩霞池南主厅，前有桂林奇石，紧贴水面而不觉局促。',
  });
  b.add('pavilion_hex', -8.2, 1.5, {
    name: '月到风来亭',
    plaqueText: '月到风来',
    rotation: 90,
    scale: 0.98,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '网师园点睛六角亭，凭池西岸，中秋之夜天上、水中、镜中三轮明月共辉。',
  });
  b.add('waterside_lounge', 8.8, 2.2, {
    name: '濯缨水阁',
    plaqueText: '濯缨水阁',
    rotation: -90,
    scale: 0.96,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '池东架水花榭，与西岸月到风来亭隔池对景，夜游昆曲绝胜处。',
  });
  b.add('study', 2.2, -9.8, {
    name: '看松读画轩',
    plaqueText: '看松读画',
    rotation: 0,
    scale: 1.02,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '北岸文人画斋，窗前百年罗汉松苍劲入画。',
  });
  b.add('waterside_lounge', -5.2, -7.8, {
    name: '竹外一枝轩',
    plaqueText: '竹外一枝',
    rotation: 18,
    scale: 0.9,
    roofStyle: 'juanpeng',
  });
  // Iconic Northwest courtyard 殿春簃 (prototype of NY Met Astor Court!)
  b.add('study', -11.8, -11.8, {
    name: '殿春簃',
    plaqueText: '殿春簃',
    rotation: 42,
    scale: 0.94,
    roofStyle: 'yingshan',
    latticePattern: 'ice_crack',
    architecturalNote: '网师园西北庭院书斋，以明代冷泉亭与芍药花台著称，纽约大都会「明轩」即以此为蓝本。',
  });

  // Internal courtyard wall with Moon Gate framing 殿春簃 -> 彩霞池
  b.add('gate_moon', -9.2, -5.6, {
    name: '殿春簃月洞门',
    plaqueText: '涵碧',
    rotation: 35,
    scale: 0.96,
  });
  b.add('wall_lattice', -13.2, -5.6, { rotation: 0, latticePattern: 'begonia', scale: 0.95 });

  // Famous miniature stone arch bridge 引静桥 (smallest stone arch bridge in Suzhou!)
  b.add('bridge_arch', -5.6, 5.8, {
    name: '引静桥',
    rotation: 28,
    scale: 0.72,
    architecturalNote: '苏州园林最小巧玲珑的青石拱桥，全长仅两米余，三步可越。',
  });
  b.add('corridor_straight', 10.6, -5.5, { name: '射鸭廊', rotation: 90, scale: 0.98 });
  b.add('corridor_corner', 10.6, -11.2, { name: '东北转廊', rotation: 180, scale: 0.92 });

  // Rockeries & Iconic Plants (古柏/竹/梅/桂/荷)
  b.add('rock_yellow_hill', 8.5, 9.2, { name: '云岗黄石山', scale: 0.88 });
  b.add('rock_taihu_peak', -13.2, -8.6, { name: '殿春簃峰石', scale: 0.92 });
  b.add('rock_scatter', 5.2, -6.8, { scale: 0.88 });
  b.add('lotus_pond', 1.8, -0.8, { scale: 1.08 });
  b.add('lotus_pond', -2.5, 2.2, { scale: 0.95 });
  b.add('tree_pine', -1.8, -8.5, { name: '看松轩百年古柏', scale: 1.2 });
  b.add('tree_osmanthus', -2.8, 12.2, { scale: 1.05 });
  b.add('tree_plum', -7.2, -10.5, { scale: 1.02 });
  b.add('tree_maple', 11.2, 6.2, { scale: 1.05 });
  b.add('tree_willow', -7.6, 5.2, { scale: 1.05 });
  b.add('bamboo_grove', -13.6, -1.5, { scale: 1.08 });
  b.add('plant_banana', 6.8, 11.8, { scale: 1.0 });

  // Warm lanterns for iconic 网师园夜游!
  b.add('lantern_stone', -6.8, 3.6, { scale: 0.92 });
  b.add('lantern_stone', 6.8, -1.5, { scale: 0.92 });
  b.add('lantern_stone', -1.8, 7.6, { scale: 0.92 });
  b.add('stone_table', -12.6, -8.8, { scale: 0.9 });

  b.tourPath = [
    [0.8, 14.5], [0.8, 8.2], [-5.6, 5.8], [-8.2, 1.5], [-9.2, -5.6],
    [-11.8, -9.8], [-5.2, -7.8], [2.2, -8.2], [10.6, -5.5], [8.8, 2.2], [5.8, 9.2],
  ];
  b.paintPath([[0.8, 14.5], [-5.6, 5.8], [-8.5, 1.5], [-9.2, -5.6], [2.2, -8.5], [10.6, -5.5]], 'path', 0.95);

  b.addSightline('月到风来对濯缨水阁', '对景', [-7.2, 2.0, 1.5], [8.8, 2.2, 2.2], '东西两岸低筑水亭与水阁隔池相望，尺幅千里。');
  b.addSightline('殿春簃月门框水', '框景', [-11.0, 1.65, -8.2], [0.5, 1.8, 1.5], '从明轩雅院透过圆门遥望彩霞池碧波与小山丛桂轩。');
  b.addSightline('引静桥小中见大', '漏景', [-5.6, 1.8, 7.5], [2.2, 2.5, -9.8], '三步小桥拉长水池纵深，直望北岸古柏与看松读画轩。');

  b.addViewpoint({
    name: '月到风来亭赏彩霞池',
    subtitle: '以小见大 · 亭台倒影',
    description: '坐于月到风来亭美人靠，东望濯缨水阁，北观古柏轩斋，满池月色如银。',
    poeticQuote: '月到天心处，风来水面时',
    cameraPos: [-5.1, 2.0, 1.8],
    lookAt: [5.5, 1.8, 1.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '殿春簃月洞门框景',
    subtitle: '纽约明轩蓝本 · 门中画境',
    description: '立于殿春簃庭院透过满月洞门，裁剪出彩霞池波光与南岸轩檐。',
    cameraPos: [-11.2, 1.65, -7.8],
    lookAt: [-1.2, 1.6, 2.5],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '彩霞池夜游全景',
    subtitle: '东南岸俯赏网师园精华',
    description: '纵览网师园紧凑严密之环池布局，小桥、水阁、亭轩一步一景。',
    cameraPos: [12.5, 8.8, 13.5],
    lookAt: [-1.0, 1.2, -0.5],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 4. 环秀山庄 (Mountain Villa with Embracing Beauty) — 戈裕良假山绝唱 + 飞雪泉 */
function buildHuanxiushanzhuang(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('hxsz', 22, 1.5, 'paving');

  // Deep dramatic canyon pool 飞雪泉 wrapping the towering central mountain
  b.paintEllipseWorld(0, 2.5, 7.8, 5.2, 'water', 0.16, 3.3);
  b.paintEllipseWorld(1.5, -4.5, 7.5, 5.5, 'mound', 0.14, 1.1); // High mountain core!

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '环秀山庄', latticePattern: 'octagonal' });

  // Ge Yuliang's Supreme Monumental Rockery Range (环秀假山 — 苏州第一假山!)
  b.add('rock_yellow_hill', 0.5, -4.2, {
    name: '戈裕良主峰大假山',
    label: '戈裕良主峰',
    yOffset: 0.75,
    scale: 1.55,
    rockeryType: '太湖石',
    architecturalNote: '清代叠山宗师戈裕良杰作，占地仅半亩而呈现「独步江南」的千米崇山绝壁气势。',
  });
  b.add('rock_cave', -4.2, -3.2, {
    name: '盘谷石洞',
    yOffset: 0.4,
    rotation: 25,
    scale: 1.22,
    architecturalNote: '山腹天然石室曲折通幽，石隙泄天光，步出即见飞雪清泉。',
  });
  b.add('rock_yellow_hill', 6.2, -2.5, {
    name: '东侧绝壁险峰',
    yOffset: 0.5,
    rotation: -40,
    scale: 1.18,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -5.8, 4.5, { name: '池西立峰', scale: 1.15 });
  b.add('rock_scatter', 5.8, 4.2, { name: '飞雪泉驳岸石', scale: 1.05 });

  // Buildings framing the monumental mountain
  b.add('hall_main', 0, -12.4, {
    name: '有谷堂',
    plaqueText: '环秀山庄',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'xieshan',
    architecturalNote: '正厅面南直对戈裕良假山奇峰，坐堂即成宋代山水巨轴。',
  });
  b.add('pavilion_square', 0.8, -5.2, {
    name: '问泉亭',
    plaqueText: '问泉亭',
    yOffset: 2.35,
    rotation: 12,
    scale: 0.82,
    roofStyle: 'zuanjian',
    architecturalNote: '高踞主峰之巅的半山凉亭，俯听飞雪泉声，极显山高谷深。',
  });
  b.add('waterside_lounge', -8.8, 2.2, {
    name: '补秋舫',
    plaqueText: '补秋舫',
    rotation: 85,
    scale: 0.94,
    roofStyle: 'juanpeng',
    architecturalNote: '临池观山书舫，与对面绝壁山泉成绝妙近距离仰观视角。',
  });
  b.add('hall_main', 0, 11.4, {
    name: '半潭秋水一房山亭厅',
    plaqueText: '半潭秋水',
    rotation: 180,
    scale: 0.96,
    roofStyle: 'juanpeng',
  });
  b.add('bridge_arch', 0.2, 4.6, { name: '飞雪石桥', rotation: 0, scale: 0.85 });
  b.add('corridor_straight', 11.2, 2.5, { name: '东壁游廊', rotation: 90, scale: 1.02 });

  // Mountain pines, maples & bamboo accentuating cliff scale
  b.add('tree_pine', 4.5, -5.8, { yOffset: 1.2, scale: 1.15 });
  b.add('tree_maple', -7.2, -5.5, { scale: 1.15 });
  b.add('tree_maple', 7.8, 6.2, { scale: 1.08 });
  b.add('bamboo_grove', -10.8, -8.5, { scale: 1.1 });
  b.add('tree_plum', 9.2, -8.8, { scale: 1.05 });
  b.add('lotus_pond', -1.8, 2.2, { scale: 0.95 });
  b.add('lantern_stone', -2.8, 7.2, { scale: 0.95 });
  b.add('lantern_stone', 3.2, 7.2, { scale: 0.95 });

  b.tourPath = [
    [0, 14.2], [0, 8.2], [0.2, 4.6], [-8.2, 2.2], [-4.2, -3.2], [0.5, -8.8], [10.5, 2.5],
  ];
  b.paintPath([[0, 14.2], [0, 8.2], [-8.2, 2.2], [10.5, 2.5]], 'path', 0.95);

  b.addSightline('半潭秋水仰观主峰', '对景', [0, 2.0, 9.5], [0.8, 4.5, -4.8], '隔飞雪泉仰望耸立山峦与峰顶问泉亭，咫尺山林气吞万里。');
  b.addSightline('门洞框见奇峰', '框景', [0, 1.65, 17.0], [0.5, 3.6, -4.2], '入园月门直框飞雪石桥与戈裕良奇峰。');

  b.addViewpoint({
    name: '飞雪泉仰观戈裕良假山',
    subtitle: '咫尺山林 · 苏州假山绝唱',
    description: '临飞雪泉南岸仰望主峰绝壁、深洞与峰顶问泉亭，雄奇宛若真山。',
    poeticQuote: '造园者多，能叠山如此真境者唯戈氏一人',
    cameraPos: [-1.5, 2.1, 7.6],
    lookAt: [0.5, 3.2, -4.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '月洞门框奇峰',
    subtitle: '入园第一画幅',
    description: '自南墙月洞门望入，青石拱桥、秋水寒潭与雄峻假山尽在圆框之中。',
    cameraPos: [0, 1.65, 17.4],
    lookAt: [0.4, 2.8, -3.5],
    mode: 'framing',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 5. 沧浪亭 (Canglang Pavilion) — 园外池水 + 复廊漏窗 + 山顶沧浪亭 + 翠玲珑 */
function buildCanglangting(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('clt', 28, 1.5, 'moss');

  // SIGNATURE FEATURE: River water OUTSIDE the north edge of the garden! (园外一池碧水)
  b.fillRect(0, 0, 5, 27, 'water');
  // Central lush wooded hill (土山假山)
  b.paintEllipseWorld(0, -1.5, 9.5, 7.2, 'mound', 0.15, 2.5);
  b.paintEllipseWorld(0, 12.2, 12.5, 5.2, 'paving', 0.08, 0.8);

  // Skip North solid wall & river-side walls -> iconic 复廊漏窗 faces external river!
  b.addPerimeterWalls({ skipNorth: true, minZ: -11.2, moonGateOn: 'east', moonGatePlaque: '沧浪胜迹', latticePattern: 'swastika', useCloudWalls: true });

  // Iconic North Double Corridor with Lattice Windows (沧浪亭复廊 — 苏州园林复廊之冠!)
  for (let i = -3; i <= 3; i++) {
    const x = i * 4.55;
    if (i === -1) {
      // Entry stone arch bridge crossing external river into garden!
      b.add('bridge_arch', x, -14.8, { name: '沧浪石桥', rotation: 90, scale: 1.05 });
    }
    b.add('wall_lattice', x, -10.8, {
      name: '沧浪复廊花窗',
      rotation: 0,
      scale: 1.0,
      latticePattern: (['ice_crack', 'begonia', 'swastika', 'rhombus', 'octagonal'] as LatticePattern[])[(i + 4) % 5],
      architecturalNote: '一墙百余式不重样漏窗，将园外沧浪绿水巧妙「借」入园内山林。',
    });
    if (i !== -1) {
      b.add('corridor_straight', x, -9.2, { name: '临水复廊', rotation: 0, scale: 0.95 });
    }
  }

  // Historic Hilltop 沧浪亭 (Song Dynasty 1044!)
  b.add('pavilion_square', 0, -1.5, {
    name: '沧浪亭',
    plaqueText: '沧浪亭',
    yOffset: 1.35,
    rotation: 0,
    scale: 1.15,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '北宋苏舜钦始建，石柱飞檐踞翠山之巅，名联「清风明月本无价，近水远山皆有情」。',
  });
  b.add('hall_main', 0, 11.2, {
    name: '明道堂',
    plaqueText: '明道堂',
    rotation: 180,
    scale: 1.15,
    roofStyle: 'xieshan',
    architecturalNote: '沧浪亭主厅堂，古朴典雅，取「明道悟理」之意。',
  });
  b.add('study', -12.5, 8.8, {
    name: '翠玲珑',
    plaqueText: '翠玲珑',
    rotation: 38,
    scale: 0.98,
    roofStyle: 'juanpeng',
    architecturalNote: '三间串联竹屋书轩，四周修竹千竿，绿影映壁如翠玉玲珑。',
  });
  b.add('tower', -13.5, 14.8, {
    name: '看山楼',
    plaqueText: '看山楼',
    rotation: 125,
    scale: 0.98,
    architecturalNote: '高耸两层山楼，登楼远眺园内外山色溪光。',
  });
  b.add('waterside_lounge', 11.8, -11.6, {
    name: '面水轩',
    plaqueText: '面水轩',
    rotation: 180,
    scale: 0.96,
    architecturalNote: '探出复廊之外紧临沧浪河，临水听桨声清流。',
  });

  // Rockeries & Dense Ancient Forest + Bamboo surrounding 翠玲珑
  b.add('rock_yellow_hill', -4.2, -3.2, { name: '沧浪黄石山坡', yOffset: 0.65, scale: 1.15 });
  b.add('rock_yellow_hill', 4.8, -2.5, { name: '东坡叠山', yOffset: 0.6, scale: 1.08 });
  b.add('rock_cave', 0.2, 3.2, { name: '山前石洞', scale: 1.0 });
  b.add('lotus_pond', -10.5, -16.2, { scale: 1.2 });
  b.add('lotus_pond', 6.5, -16.0, { scale: 1.25 });
  b.add('tree_pine', -2.8, 0.5, { yOffset: 0.95, scale: 1.25 });
  b.add('tree_pine', 3.4, -4.5, { yOffset: 0.95, scale: 1.22 });
  b.add('tree_willow', -14.2, -13.2, { scale: 1.25 });
  b.add('tree_willow', 14.5, -13.5, { scale: 1.2 });
  b.add('bamboo_grove', -15.2, 6.2, { scale: 1.3 });
  b.add('bamboo_grove', -15.8, 2.2, { scale: 1.25 });
  b.add('bamboo_grove', -15.5, 11.2, { scale: 1.25 });
  b.add('tree_maple', 11.2, 3.5, { scale: 1.2 });
  b.add('tree_osmanthus', 8.2, 12.8, { scale: 1.15 });
  b.add('tree_plum', 12.5, -3.5, { scale: 1.1 });
  b.add('lantern_stone', -4.5, -8.2, { scale: 0.95 });
  b.add('lantern_stone', 4.5, 7.8, { scale: 0.95 });
  b.add('stone_table', -8.8, 4.2, { scale: 1.0 });

  b.tourPath = [
    [-4.5, -7.2], [-4.5, -10.5], [11.5, -10.2], [8.5, -2.5], [0, -1.5],
    [0, 8.8], [-11.5, 8.8], [-12.5, 13.8], [0, 12.5],
  ];
  b.paintPath([[-4.5, -9.5], [0, -1.5], [0, 10.5], [-11.5, 8.8], [10.5, -9.5]], 'path', 1.1);

  b.addSightline('复廊漏窗借水', '借景', [0, 1.75, -8.2], [0, 1.2, -17.5], '漫步复廊透过什锦漏窗，园外一池碧波自然融入园景。');
  b.addSightline('明道堂仰望沧浪亭', '对景', [0, 2.2, 9.2], [0, 3.6, -1.5], '自明道堂北望翠峦叠石，宋代古亭隐现松柏之间。');
  b.addSightline('东月门框竹山', '框景', [20.5, 1.65, 0], [0, 3.4, -1.5], '东门洞框住苍翠假山与亭檐翘角。');

  b.addViewpoint({
    name: '沧浪古亭揽胜',
    subtitle: '北宋遗韵 · 园外碧波与山林',
    description: '由沧浪石桥望向临水复廊、百式漏窗与翠山之巅的沧浪亭。',
    poeticQuote: '清风明月本无价，近水远山皆有情',
    cameraPos: [-6.5, 4.5, -18.8],
    lookAt: [0.5, 2.6, -2.5],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '复廊花窗漏水景',
    subtitle: '苏州第一复廊 · 借景框景',
    description: '立于复廊之内透过冰裂海棠花窗，捕捉园外沧浪绿波与垂柳。',
    cameraPos: [4.55, 1.65, -7.2],
    lookAt: [4.55, 1.4, -16.5],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '翠玲珑竹林清幽',
    subtitle: '万竿修竹映粉墙',
    description: '穿梭翠玲珑竹坞，感受青竹摇曳与古山苍松交织的文人逸气。',
    cameraPos: [-6.5, 2.4, 13.2],
    lookAt: [-12.5, 2.2, 8.2],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 6. 狮子林 (Lion Grove Garden) — 假山王国迷宫湖石群 + 真趣亭 + 燕誉堂 + 石舫 */
function buildShizilin(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('szl', 28, 1.5, 'paving');

  // Central pond wrapped by the world's grandest Taihu stone rockery labyrinth!
  b.paintEllipseWorld(-2.5, -1.5, 9.2, 7.6, 'water', 0.15, 2.9);
  b.paintEllipseWorld(7.8, 3.2, 7.8, 8.5, 'moss', 0.16, 4.7); // Labyrinth rockery base!
  b.paintEllipseWorld(-2.8, 5.2, 2.8, 2.4, 'paving', 0.05, 1.1); // South bank peninsula for 真趣亭

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '假山王国', latticePattern: 'octagonal', useCloudWalls: true });

  // WORLD-FAMOUS TAIHU ROCKERY LABYRINTH (九狮峰 & 迷宫洞壑!)
  const labyrinthRocks: [ElementKind, number, number, number, number, string][] = [
    ['rock_cave', 6.8, 1.2, 18, 1.25, '狮子林主洞壑'],
    ['rock_cave', 11.2, 4.8, -32, 1.18, '盘曲石洞'],
    ['rock_cave', 6.2, 7.2, 65, 1.15, '穿云洞'],
    ['rock_taihu_peak', 9.2, -1.8, 0, 1.38, '九狮峰'],
    ['rock_taihu_peak', 13.2, 0.5, 40, 1.22, '狮子峰'],
    ['rock_taihu_peak', 6.5, 9.8, -25, 1.15, '含晖峰'],
    ['rock_taihu_peak', 13.5, 9.2, 15, 1.12, '吐月峰'],
    ['rock_scatter', 2.2, 3.5, 10, 1.15, '湖石迷阵'],
    ['rock_scatter', 10.5, 7.8, 55, 1.2, '叠石迷径'],
  ];
  for (const [k, x, z, rot, sc, nm] of labyrinthRocks) {
    b.add(k, x, z, { name: nm, rotation: rot, scale: sc, rockeryType: '太湖石' });
  }

  // Historic Halls & Imperial Pavilion 真趣亭
  b.add('hall_mandarin', -1.5, 14.2, {
    name: '燕誉堂',
    plaqueText: '燕誉堂',
    rotation: 180,
    scale: 1.08,
    timberFinish: 'nanmu',
    architecturalNote: '狮子林主厅鸳鸯厅，礼仪典雅，轩顶雕刻精绝。',
  });
  b.add('pavilion_square', -2.8, 4.6, {
    name: '真趣亭',
    plaqueText: '真趣',
    rotation: 180,
    scale: 1.02,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '清乾隆帝游园御赐「真趣」匾额之临水华亭，飞檐流彩。',
  });
  b.add('stone_boat', -9.8, -2.5, {
    name: '狮子林石舫',
    plaqueText: '石舫',
    rotation: 78,
    scale: 1.02,
    architecturalNote: '泊于西池的精致西洋彩窗石舫，与东岸太湖假山迷宫隔水相望。',
  });
  b.add('tower', -12.8, -11.5, {
    name: '问梅阁',
    plaqueText: '问梅阁',
    rotation: 32,
    scale: 1.0,
    architecturalNote: '西北部高阁，门窗桌椅皆刻梅花，庭前满植古梅。',
  });
  b.add('pavilion_hex', 9.2, 3.8, {
    name: '卧云室',
    plaqueText: '卧云室',
    yOffset: 2.1,
    rotation: -15,
    scale: 0.84,
    architecturalNote: '高耸于湖石迷宫之巅的禅意小亭，昔为高僧禅坐之处。',
  });
  b.add('hall_main', 4.5, -14.2, {
    name: '指柏轩',
    plaqueText: '指柏轩',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'xieshan',
    architecturalNote: '高架假山北畔，取禅宗「庭前柏树子」公案命名。',
  });
  b.add('bridge_zigzag', -3.2, -1.2, { name: '九曲石桥', rotation: -12, scale: 1.05 });
  b.add('corridor_straight', -15.8, 5.2, { name: '碑廊', rotation: 90, scale: 1.15 });

  // Flora: 古柏, 梅林 (问梅阁!), 莲池
  b.add('lotus_pond', -5.5, -4.5, { scale: 1.15 });
  b.add('lotus_pond', 1.2, -5.2, { scale: 1.05 });
  b.add('tree_pine', 1.2, -11.2, { scale: 1.25 });
  b.add('tree_plum', -10.2, -14.2, { scale: 1.18 });
  b.add('tree_plum', -15.2, -7.8, { scale: 1.15 });
  b.add('tree_maple', 14.5, -7.5, { scale: 1.18 });
  b.add('tree_willow', -6.8, 3.2, { scale: 1.12 });
  b.add('bamboo_grove', 16.5, 13.5, { scale: 1.18 });
  b.add('lantern_stone', -0.2, 7.2, { scale: 0.95 });
  b.add('lantern_stone', 3.5, -8.5, { scale: 0.95 });

  b.tourPath = [
    [-1.5, 18.5], [-1.5, 11.2], [-2.8, 4.6], [-3.2, -1.2], [6.8, 1.2],
    [11.2, 4.8], [4.5, -10.5], [-11.5, -10.5], [-9.8, 2.5],
  ];
  b.paintPath([[-1.5, 18.5], [-2.8, 6.2], [4.5, 6.8], [4.5, -11.5]], 'path', 1.0);

  b.addSightline('真趣亭望九狮迷宫', '对景', [-2.8, 2.1, 4.6], [9.2, 3.5, -1.8], '跨池直望层叠如狮群起舞的太湖石迷宫与卧云室。');
  b.addSightline('入园月门框燕誉真趣', '框景', [0, 1.65, 22.8], [-2.8, 2.6, 4.6], '圆门收纳朱栏真趣亭与背后太湖石群峰。');

  b.addViewpoint({
    name: '真趣亭览湖石迷宫',
    subtitle: '天下假山王国 · 九狮奇峰',
    description: '由真趣亭越过九曲石桥，望见东岸太湖石迷宫峰峦叠嶂、卧云室高悬峰顶。',
    poeticQuote: '人道我居城市里，我疑身在万山中',
    cameraPos: [-0.2, 2.2, 5.4],
    lookAt: [7.8, 2.4, 1.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '南门月洞框景',
    subtitle: '圆洞探禅林石趣',
    description: '由园门圆洞望向燕誉堂与池畔真趣亭。',
    cameraPos: [0, 1.65, 22.5],
    lookAt: [-1.5, 2.2, 8.5],
    mode: 'framing',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 7. 艺圃 (Garden of Cultivation) — 浴鸥池 + 延光阁水榭 + 乳鱼亭 + 芹庐月门 */
function buildYipu(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('yp', 24, 1.5, 'paving');

  // Broad uncluttered Ming-dynasty square mirror pool 浴鸥池
  b.paintEllipseWorld(0, 0.5, 9.2, 6.8, 'water', 0.08, 1.1);
  b.paintEllipseWorld(0, 10.5, 11.5, 4.2, 'mound', 0.12, 2.2); // South cliff bank

  b.addPerimeterWalls({ moonGateOn: 'east', moonGatePlaque: '艺圃清风', latticePattern: 'ice_crack' });

  // Signature Ming-dynasty long waterside pavilion 延光阁 spanning the entire north shore!
  b.add('waterside_lounge', -2.5, -7.2, {
    name: '延光阁',
    plaqueText: '延光阁',
    rotation: 0,
    scale: 1.28,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '苏州园林最负盛名的明代大水阁，临池设长排美人靠，品茗赏池风致独绝。',
  });
  b.add('hall_main', -1.8, -13.2, {
    name: '博雅堂',
    plaqueText: '博雅堂',
    rotation: 0,
    scale: 1.05,
    roofStyle: 'yingshan',
    architecturalNote: '明代文震孟故居主厅，简淡清雅，留存纯正明式木构神韵。',
  });
  // Iconic Ming pavilion 乳鱼亭 on eastern peninsula
  b.add('pavilion_square', 9.8, -2.5, {
    name: '乳鱼亭',
    plaqueText: '乳鱼亭',
    rotation: -90,
    scale: 0.96,
    roofStyle: 'zuanjian',
    architecturalNote: '明代原构临水方亭，斗拱简朴清朗，三面环水观鱼。',
  });
  b.add('pavilion_hex', 0.5, 10.8, {
    name: '朝爽亭',
    plaqueText: '朝爽亭',
    yOffset: 0.9,
    rotation: 180,
    scale: 0.98,
    architecturalNote: '立于南岸假山高处，北瞰浴鸥池与延光阁，晨光最爽。',
  });
  b.add('study', 11.5, 10.8, {
    name: '芹庐',
    plaqueText: '芹庐',
    rotation: -140,
    scale: 0.92,
    roofStyle: 'juanpeng',
  });
  b.add('gate_moon', 8.8, 7.2, { name: '芹庐月门', plaqueText: '芹庐', rotation: 35, scale: 0.95 });
  b.add('corridor_straight', -12.2, 0.5, { name: '响月廊', rotation: 90, scale: 1.15 });
  b.add('bridge_arch', -7.2, 3.8, { name: '渡鱼桥', rotation: 15, scale: 0.85 });

  // South-bank cliff rockeries & Ming botanical elegance
  b.add('rock_yellow_hill', -4.8, 9.8, { name: '南岸土石山', yOffset: 0.45, scale: 1.1 });
  b.add('rock_taihu_peak', 5.2, 9.5, { name: '池南太湖峰', yOffset: 0.4, scale: 1.05 });
  b.add('rock_scatter', 8.2, 3.5, { scale: 0.95 });
  b.add('lotus_pond', -1.8, 0.5, { scale: 1.2 });
  b.add('lotus_pond', 4.2, 1.8, { scale: 1.05 });
  b.add('tree_pine', -8.8, 10.5, { scale: 1.2 });
  b.add('tree_maple', 5.2, -9.2, { scale: 1.15 });
  b.add('tree_willow', -9.2, -3.5, { scale: 1.12 });
  b.add('bamboo_grove', 13.2, 4.2, { scale: 1.15 });
  b.add('tree_osmanthus', -8.8, -12.5, { scale: 1.08 });
  b.add('lantern_stone', 4.2, -6.2, { scale: 0.95 });
  b.add('stone_table', 11.8, 6.2, { scale: 0.9 });

  b.tourPath = [
    [13.5, 0], [9.8, -2.5], [2.5, -7.2], [-11.5, -5.5], [-11.5, 4.5],
    [-7.2, 3.8], [0.5, 10.8], [8.8, 7.2], [11.5, 10.8],
  ];
  b.paintPath([[13.5, 0], [9.8, -2.5], [-11.5, -7.2], [-11.5, 4.5], [0.5, 10.8], [11.5, 10.8]], 'path', 0.95);

  b.addSightline('延光阁南望朝爽山林', '对景', [-2.5, 2.0, -5.8], [0.5, 2.8, 10.8], '明代开朗水池空间典范，北阁对南山，毫无琐碎堆砌。');
  b.addSightline('芹庐月门框浴鸥池', '框景', [11.2, 1.65, 9.8], [-2.5, 2.2, -7.2], '透过芹庐圆洞门遥望满池碧波与延光阁修长檐线。');

  b.addViewpoint({
    name: '延光阁明代水韵',
    subtitle: '明式雅致 · 开朗澄明',
    description: '自南岸高亭北望浴鸥池与修长的延光阁，感受明代文人园林的疏朗简净。',
    poeticQuote: '一池澄碧延天光，百载明风映古亭',
    cameraPos: [3.6, 2.6, 7.2],
    lookAt: [-2.2, 1.8, -6.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '芹庐月门框景',
    subtitle: '院中藏院 · 门框池影',
    description: '立于芹庐小院望穿月洞门，池水、乳鱼亭与延光阁浑然成画。',
    cameraPos: [10.8, 1.65, 8.6],
    lookAt: [-1.5, 1.8, -4.5],
    mode: 'framing',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 8. 耦园 (Couple's Garden Retreat) — 东西双园并置 + 城曲草堂 + 苏州第一黄石假山 */
function buildOuyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('oy', 28, 1.5, 'paving');

  // East Garden narrow gorge pond (受月池) & West Garden serene basin
  b.paintEllipseWorld(10.5, 1.5, 5.2, 8.2, 'water', 0.14, 2.2);
  b.paintEllipseWorld(-11.8, 3.5, 4.2, 4.5, 'water', 0.12, 3.5);
  b.paintEllipseWorld(12.2, -7.5, 5.8, 5.2, 'mound', 0.15, 1.4); // East yellow-stone cliff base

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '耦园住佳偶', latticePattern: 'begonia' });

  // Central Residential Axis separating East & West Gardens!
  b.add('hall_main', 0, -2.5, {
    name: '城曲草堂',
    plaqueText: '城曲草堂',
    rotation: 0,
    scale: 1.12,
    roofStyle: 'xieshan',
    architecturalNote: '中轴主厅堂，东揽黄石高山瀑布、西通书斋竹院，取「耦」字双园佳偶之意。',
  });
  b.add('hall_main', 0, 10.2, {
    name: '载酒堂',
    plaqueText: '载酒堂',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'yingshan',
  });
  b.add('wall_white', -5.2, -8.5, { rotation: 90, scale: 1.05 });
  b.add('gate_moon', -5.2, -1.5, { name: '西园月门', plaqueText: '织帘', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', 5.2, -8.5, { rotation: 90, latticePattern: 'ice_crack', scale: 1.05 });
  b.add('gate_begonia', 5.2, 4.5, { name: '东园花门', plaqueText: '山水间', rotation: 90, scale: 1.0 });

  // EAST GARDEN: Suzhou's Greatest Yellow-Stone Rockery Mountain (耦园黄石假山!)
  b.add('rock_yellow_hill', 12.2, -7.2, {
    name: '耦园黄石大假山',
    label: '黄石绝壁主峰',
    yOffset: 0.65,
    scale: 1.52,
    rockeryType: '黄石',
    architecturalNote: '苏州园林黄石假山第一精品，绝壁千仞、石蹬蜿蜒，直插受月池碧波。',
  });
  b.add('rock_yellow_hill', 16.5, -1.2, { name: '东崖配峰', scale: 1.12, rockeryType: '黄石' });
  b.add('pavilion_square', 12.5, -7.8, {
    name: '望月亭',
    plaqueText: '望月亭',
    yOffset: 2.15,
    scale: 0.8,
  });
  b.add('waterside_lounge', 11.2, 11.5, {
    name: '山水间',
    plaqueText: '山水间',
    rotation: 180,
    scale: 1.02,
    architecturalNote: '东园南水阁，隔受月池直面雄伟黄石假山绝壁，画意天成。',
  });
  b.add('tower', 16.2, 9.8, { name: '魁星阁', plaqueText: '魁星阁', rotation: -120, scale: 0.92 });
  b.add('bridge_arch', 10.5, 2.8, { name: '受月石桥', rotation: 0, scale: 0.88 });

  // WEST GARDEN: Scholar's Quiet Retreat (织帘老屋 & 藏书楼)
  b.add('study', -12.5, -6.5, {
    name: '织帘老屋',
    plaqueText: '织帘老屋',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'juanpeng',
    architecturalNote: '沈秉成与严永华伉俪读书吟诗之西园书斋。',
  });
  b.add('tower', -13.2, -14.2, { name: '藏书楼', plaqueText: '藏书楼', rotation: 0, scale: 0.98 });
  b.add('pavilion_hex', -12.5, 11.2, { name: '吾爱亭', plaqueText: '吾爱亭', rotation: 180, scale: 0.95 });
  b.add('rock_taihu_peak', -12.2, 3.2, { name: '西园太湖峰', scale: 1.12 });

  // Flora
  b.add('lotus_pond', 9.8, -0.5, { scale: 1.05 });
  b.add('tree_pine', 9.2, -10.5, { yOffset: 0.85, scale: 1.2 });
  b.add('tree_maple', 15.8, 3.8, { scale: 1.18 });
  b.add('tree_plum', -15.5, -1.2, { scale: 1.12 });
  b.add('tree_magnolia', -8.2, -11.5, { scale: 1.12 });
  b.add('tree_osmanthus', -9.2, 8.8, { scale: 1.1 });
  b.add('bamboo_grove', -16.5, 8.2, { scale: 1.2 });
  b.add('plant_banana', 6.8, 12.2, { scale: 1.05 });
  b.add('lantern_stone', 7.8, 8.2, { scale: 0.95 });
  b.add('lantern_stone', -8.8, -2.5, { scale: 0.95 });

  b.tourPath = [
    [0, 17.5], [0, 6.5], [5.2, 4.5], [10.5, 2.8], [11.2, 9.2],
    [0, -0.5], [-5.2, -1.5], [-12.5, -4.5], [-12.5, 9.2],
  ];
  b.paintPath([[0, 17.5], [0, -2.5], [10.5, 8.5], [-12.5, -4.5], [-12.5, 9.5]], 'path', 1.0);

  b.addSightline('山水间仰望黄石绝壁', '对景', [11.2, 2.1, 9.5], [12.2, 4.2, -7.2], '隔受月池仰赏苏州第一黄石假山与望月亭。');
  b.addSightline('海棠花门入东园', '框景', [2.2, 1.65, 4.5], [12.2, 3.6, -5.5], '穿过中东隔墙海棠门，绝壁黄石山景豁然入框。');

  b.addViewpoint({
    name: '受月池仰观黄石假山',
    subtitle: '苏州第一黄石绝壁 · 东园奇观',
    description: '由山水间北望受月池与雄浑峭拔的耦园黄石假山。',
    poeticQuote: '耦园住佳偶，城曲筑诗城',
    cameraPos: [8.8, 2.3, 8.2],
    lookAt: [12.4, 3.2, -6.5],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '东园海棠门框景',
    subtitle: '双园转换之诗意门框',
    description: '立于中轴花门西侧，透过海棠门洞窥见东园石桥与苍劲黄石峰。',
    cameraPos: [1.8, 1.65, 4.8],
    lookAt: [12.2, 2.8, -3.5],
    mode: 'framing',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 9. 退思园 (Retreat & Reflection Garden, 吴江同里) — 贴水横向布局 + 闹红一舸 */
function buildTuisiyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tsy', 28, 1.5, 'paving');

  // SIGNATURE: Broad elongated East-West water pond with buildings hugging right at water level (贴水精构!)
  b.paintEllipseWorld(0, 0.5, 13.8, 6.4, 'water', 0.1, 1.9);
  b.paintEllipseWorld(12.5, -5.2, 4.8, 4.2, 'mound', 0.14, 3.3);

  b.addPerimeterWalls({ moonGateOn: 'west', moonGatePlaque: '退思补过', latticePattern: 'rhombus' });

  // Water-hugging ensemble (贴水建筑群!)
  b.add('hall_main', -1.5, -8.5, {
    name: '退思草堂',
    plaqueText: '退思草堂',
    rotation: 0,
    scale: 1.15,
    roofStyle: 'xieshan',
    architecturalNote: '全园核心主厅，紧贴水面平卧北岸，如浮水上，尽得「贴水园」之神髓。',
  });
  b.add('stone_boat', -9.2, 5.2, {
    name: '闹红一舸',
    plaqueText: '闹红一舸',
    rotation: 22,
    scale: 1.08,
    timberFinish: 'nanmu',
    architecturalNote: '石舫船首直探碧波荷花深处，取姜夔「闹红一舸，记来时尝与鸳鸯为侣」。',
  });
  b.add('tower', -12.8, -7.8, {
    name: '揽胜阁',
    plaqueText: '揽胜阁',
    rotation: 25,
    scale: 1.0,
    architecturalNote: '五边形意象之高阁，凭栏尽收退思池东西全幅画卷。',
  });
  b.add('waterside_lounge', 7.8, -7.2, {
    name: '菰雨生凉轩',
    plaqueText: '菰雨生凉',
    rotation: -12,
    scale: 0.98,
    roofStyle: 'juanpeng',
  });
  b.add('pavilion_hex', 13.5, -4.8, {
    name: '眠云亭',
    plaqueText: '眠云亭',
    yOffset: 0.95,
    rotation: -45,
    scale: 0.96,
  });
  b.add('study', 8.5, 9.8, {
    name: '岁寒居',
    plaqueText: '岁寒居',
    rotation: 180,
    scale: 1.0,
    roofStyle: 'juanpeng',
    architecturalNote: '池南书轩，周边广植松竹梅「岁寒三友」。',
  });
  b.add('pavilion_half', -1.5, 9.8, {
    name: '辛台',
    plaqueText: '琴房',
    rotation: 180,
    scale: 1.02,
  });
  b.add('corridor_water', 11.2, 2.2, {
    name: '天桥水廊',
    plaqueText: '天桥',
    rotation: 82,
    scale: 1.0,
    timberFinish: 'chestnut',
  });
  b.add('bridge_zigzag', -1.2, 1.2, { name: '贴水曲桥', rotation: 8, scale: 1.08 });
  b.add('corridor_straight', 1.2, 14.5, { name: '南岸曲廊', rotation: 0, scale: 1.25 });

  // Rockeries & 岁寒三友 + 满池红莲
  b.add('rock_yellow_hill', 12.2, -7.5, { name: '东隅云山', yOffset: 0.45, scale: 1.12 });
  b.add('rock_taihu_peak', -6.8, -9.2, { name: '揽胜湖石峰', scale: 1.05 });
  b.add('rock_scatter', 3.5, 7.2, { scale: 0.95 });
  b.add('lotus_pond', -4.2, 1.5, { scale: 1.28 });
  b.add('lotus_pond', 4.5, -0.8, { scale: 1.25 });
  b.add('tree_pine', 11.8, 11.2, { scale: 1.18 });
  b.add('bamboo_grove', 5.2, 11.5, { scale: 1.2 });
  b.add('tree_plum', 12.8, 7.5, { scale: 1.12 });
  b.add('tree_willow', -12.5, 1.2, { scale: 1.15 });
  b.add('tree_maple', 15.5, -1.8, { scale: 1.15 });
  b.add('tree_osmanthus', -6.5, 11.2, { scale: 1.1 });
  b.add('lantern_stone', -4.5, -6.5, { scale: 0.95 });
  b.add('lantern_stone', 3.5, -6.5, { scale: 0.95 });

  b.tourPath = [
    [-18.5, 0], [-12.5, -6.5], [-1.5, -6.8], [7.8, -6.2], [11.2, 2.2],
    [8.5, 9.2], [-1.2, 1.2], [-9.2, 5.2],
  ];
  b.paintPath([[-18.5, 0], [-12.5, -7.5], [7.8, -7.2], [8.5, 10.5], [-9.2, 6.2]], 'path', 1.0);

  b.addSightline('退思草堂望闹红一舸', '对景', [-1.5, 2.0, -6.5], [-9.2, 2.0, 5.2], '跨池斜望闹红一舸画舫与满池红莲倒影。');
  b.addSightline('西月门框贴水横轴', '框景', [-22.5, 1.65, 0], [11.2, 2.5, 0.5], '一门纵贯退思园东西贴水横向长卷。');

  b.addViewpoint({
    name: '退思池横向贴水画卷',
    subtitle: '贴水精构 · 闹红一舸',
    description: '东望碧波平镜，退思草堂、闹红一舸石舫与眠云亭尽数贴水浮映。',
    poeticQuote: '闹红一舸春水阔，退思草堂竹风清',
    cameraPos: [-14.2, 3.8, 8.5],
    lookAt: [2.5, 1.8, -2.5],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '西墙月门框景',
    subtitle: '横向理水构图之眼',
    description: '由退思补过月洞门望入，水廊、曲桥与荷塘铺展如江南手卷。',
    cameraPos: [-22.6, 1.65, 0.2],
    lookAt: [4.0, 1.8, -0.5],
    mode: 'framing',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** Major Classic Specialty Builders (怡园 / 静思园 / 天平山庄 / 西园 / 五峰园) */
function buildSpecialClassic(garden: GardenRecord): GardenBlueprint | null {
  const n = garden.name;

  if (n.includes('怡园')) {
    const b = new BlueprintBuilder('yy', 26, 1.5, 'paving');
    b.paintEllipseWorld(4.5, 0, 7.8, 8.8, 'water', 0.14, 1.6);
    b.paintEllipseWorld(-10.5, 0, 5.5, 12.5, 'paving', 0.08, 0.7);
    b.paintEllipseWorld(12.0, -5.0, 2.8, 2.6, 'mound', 0.08, 1.2); // East rockery hill for 螺髻亭
    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '怡园集锦', latticePattern: 'begonia', useCloudWalls: true });
    // Iconic dividing double-sided corridor (怡园复廊) separating west halls & east pond!
    b.add('wall_lattice', -4.2, -8.5, { rotation: 90, latticePattern: 'ice_crack' });
    b.add('gate_moon', -4.2, -3.5, { name: '复廊月门', plaqueText: '寻胜', rotation: 90 });
    b.add('wall_lattice', -4.2, 2.2, { rotation: 90, latticePattern: 'begonia' });
    b.add('corridor_straight', -2.8, -3.2, { name: '集锦复廊', rotation: 90, scale: 1.45 });
    b.add('hall_main', -11.5, -7.5, { name: '玉延亭·拜石轩', plaqueText: '拜石轩', rotation: 90 });
    b.add('hall_mandarin', -11.5, 6.2, { name: '碧梧栖凤馆', plaqueText: '碧梧栖凤', rotation: 90 });
    b.add('waterside_lounge', 5.2, -10.5, { name: '藕香榭', plaqueText: '藕香榭', rotation: 0, scale: 1.05 });
    b.add('stone_boat', 11.2, 6.5, { name: '画舫斋', plaqueText: '画舫斋', rotation: -120 });
    b.add('pavilion_hex', 11.8, -4.8, { name: '螺髻亭', plaqueText: '螺髻亭' });
    b.add('bridge_zigzag', 4.2, 0.8, { name: '荷塘曲桥', rotation: 20 });
    b.add('rock_yellow_hill', 12.6, -5.6, { scale: 1.1 });
    b.add('rock_taihu_peak', -9.2, -1.2, { name: '拜石太湖峰', scale: 1.12 });
    b.add('lotus_pond', 3.5, -2.5, { scale: 1.25 });
    b.add('tree_willow', -2.2, 5.8, { scale: 1.15 });
    b.add('tree_maple', 13.5, 0.8, { scale: 1.15 });
    b.add('tree_magnolia', -13.2, -12.5, { scale: 1.12 });
    b.add('bamboo_grove', -14.5, 11.5, { scale: 1.15 });
    b.add('lantern_stone', 1.2, -9.8);
    b.tourPath = [[-11.5, 13], [-11.5, 5], [-4.2, -3.5], [4.2, 0.8], [5.2, -9.2], [11.5, -4.5], [11.2, 6.5]];
    b.addSightline('复廊月门框东池', '框景', [-7.5, 1.65, -3.5], [11.5, 2.8, -4.5], '汇集苏园各家之长，穿复廊即见东池荷风螺髻。');
    b.addSightline('藕香榭望画舫', '对景', [5.2, 2.1, -9.2], [11.2, 2.2, 6.5], '博采众园之长的水景对景。');
    b.addViewpoint({ name: '藕香榭览东池', subtitle: '博采众长 · 怡园水韵', description: '由藕香榭临水南望曲桥、螺髻亭与画舫斋。', cameraPos: [3.6, 2.4, -7.2], lookAt: [8.5, 2.0, 2.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '复廊月洞门框景', subtitle: '东西双境之眼', description: '立于西院望穿复廊月洞门，东池假山碧水浑然入框。', cameraPos: [-7.8, 1.65, -3.5], lookAt: [9.5, 2.2, -3.5], mode: 'framing' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  if (n.includes('静思园')) {
    const b = new BlueprintBuilder('jsy', 34, 1.5, 'moss');
    b.paintEllipseWorld(0, 1.2, 13.5, 10.5, 'water', 0.14, 2.3);
    b.paintEllipseWorld(0, 1.2, 3.0, 3.0, 'paving', 0.05, 0.8); // Central island for 鹤亭
    b.paintEllipseWorld(12.5, -10.5, 6.8, 5.8, 'paving', 0.08, 1.1);
    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '静思清远', latticePattern: 'rhombus', useCloudWalls: true });
    // World-record massive Taihu peak 庆云峰!
    b.add('rock_taihu_peak', 12.2, -10.2, { name: '庆云峰', label: '庆云峰 · 灵璧太湖奇石', scale: 1.75, rockeryType: '太湖石', architecturalNote: '高9.1米、重136吨，被誉为当代奇石第一峰。' });
    b.add('hall_main', 0, -14.2, { name: '庞山草堂', plaqueText: '庞山草堂', rotation: 0, scale: 1.22 });
    b.add('pavilion_hex', 0, 1.2, { name: '鹤亭', plaqueText: '鹤亭', yOffset: 0.05, scale: 1.15 });
    b.add('corridor_water', -7.2, 1.2, { name: '鹤亭廊桥', plaqueText: '鹤亭桥', rotation: 0, scale: 1.25 });
    b.add('bridge_arch', 7.2, 1.2, { name: '虹饮石桥', rotation: 0, scale: 1.12 });
    b.add('tower', -14.2, -9.8, { name: '天香书屋', plaqueText: '天香书屋', rotation: 35, scale: 1.05 });
    b.add('waterside_lounge', -12.5, 11.2, { name: '小垂虹', plaqueText: '小垂虹', rotation: 145, scale: 1.05 });
    b.add('study', 13.5, 11.5, { name: '历代奇石馆', plaqueText: '奇石馆', rotation: -145, scale: 1.02 });
    b.add('rock_yellow_hill', -14.5, 2.5, { scale: 1.2 });
    b.add('lotus_pond', -3.5, -4.5, { scale: 1.3 });
    b.add('lotus_pond', 4.5, 6.2, { scale: 1.25 });
    b.add('tree_willow', -11.2, 6.2, { scale: 1.25 });
    b.add('tree_pine', 16.5, -13.5, { scale: 1.3 });
    b.add('tree_maple', 16.2, 4.2, { scale: 1.22 });
    b.add('tree_osmanthus', -6.8, -14.8, { scale: 1.18 });
    b.add('bamboo_grove', 18.2, -3.5, { scale: 1.25 });
    b.tourPath = [[0, 21], [-7.2, 1.2], [0, 1.2], [7.2, 1.2], [12.2, -6.5], [0, -12.5]];
    b.addSightline('庞山草堂贯鹤亭', '对景', [0, 2.4, -12.5], [0, 2.8, 1.2], '开阔水轴直贯湖心鹤亭与廊桥。');
    b.addSightline('月门框湖心长桥', '框景', [0, 1.65, 27.5], [0, 2.5, 1.2], '园门圆框收纳碧池、曲桥与巍峨草堂。');
    b.addViewpoint({ name: '鹤亭桥览广水', subtitle: '吴江现代苏园巨构', description: '俯览静思园广水廊桥、湖心鹤亭与九米庆云峰。', cameraPos: [-12.5, 6.5, 15.5], lookAt: [2.5, 2.0, -3.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '南门框湖心鹤亭', subtitle: '圆门画轴', description: '由南门月洞望向湖心鹤亭。', cameraPos: [0, 1.65, 27.2], lookAt: [0, 2.2, 1.2], mode: 'framing' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  if (n.includes('天平山') || n.includes('高义园') || (garden.alias?.includes('天平山') ?? false)) {
    const b = new BlueprintBuilder('tps', 30, 1.5, 'moss');
    b.paintEllipseWorld(0, -12.5, 18, 8.5, 'mound', 0.18, 4.2); // Dramatic Tianping mountain backdrop!
    b.paintEllipseWorld(0, 4.5, 9.5, 5.2, 'water', 0.14, 2.1);
    b.addPerimeterWalls({ skipNorth: true, moonGateOn: 'south', moonGatePlaque: '先忧后乐', latticePattern: 'octagonal' });
    // Towering craggy cliff peaks & blazing autumn maple grove!
    b.add('rock_yellow_hill', -9.5, -13.5, { name: '万笏朝天奇岩', yOffset: 0.9, scale: 1.65, rockeryType: '黄石' });
    b.add('rock_yellow_hill', 1.2, -15.2, { name: '天平山主崖', yOffset: 1.1, scale: 1.75, rockeryType: '黄石' });
    b.add('rock_yellow_hill', 11.2, -12.8, { name: '莲花洞崖壁', yOffset: 0.85, scale: 1.55, rockeryType: '黄石' });
    b.add('hall_main', 0, -2.5, { name: '范文正公忠烈庙·高义园', plaqueText: '高义园', rotation: 0, scale: 1.15 });
    b.add('pavilion_square', -10.5, -3.5, { name: '御碑亭', plaqueText: '御碑亭', yOffset: 0.45, scale: 1.05 });
    b.add('waterside_lounge', 10.5, 4.2, { name: '来燕榭', plaqueText: '来燕榭', rotation: -90, scale: 1.05 });
    b.add('pavilion_hex', 0.5, -12.5, { name: '望枫台亭', plaqueText: '望枫亭', yOffset: 2.35, scale: 0.95 });
    b.add('bridge_arch', 0, 4.5, { name: '十景塘石桥', rotation: 0, scale: 1.05 });
    // Iconic Tianping Ancient Red Maple Forest (中国四大赏枫胜地!)
    const mapleCoords: [number, number, number][] = [
      [-13.5, 2.5, 1.35], [-8.8, 9.5, 1.3], [-4.5, -6.5, 1.28], [5.8, -6.2, 1.32],
      [13.5, -3.5, 1.35], [12.8, 10.8, 1.25], [-14.2, -6.5, 1.25], [6.5, 11.5, 1.22],
    ];
    for (const [mx, mz, sc] of mapleCoords) {
      b.add('tree_maple', mx, mz, { name: '四百年古红枫', scale: sc });
    }
    b.add('tree_pine', -5.5, -13.2, { yOffset: 1.1, scale: 1.3 });
    b.add('tree_pine', 7.2, -13.5, { yOffset: 1.1, scale: 1.28 });
    b.add('lotus_pond', -4.2, 4.5, { scale: 1.15 });
    b.tourPath = [[0, 19.5], [0, 4.5], [0, -2.5], [-10.5, -3.5], [10.5, 4.2]];
    b.addSightline('高义园借万笏朝天山色', '借景', [0, 2.2, 9.5], [1.2, 6.2, -15.2], '园山相接，层林尽染的古枫与雄奇天平山峰融为一体。');
    b.addViewpoint({ name: '天平霜枫万笏景', subtitle: '借景山林 · 中国赏枫胜地', description: '隔十景塘北望满坡古枫与高义园飞檐，背衬万笏朝天山岩。', poeticQuote: '霜叶红于二月花，万笏朝天映古园', cameraPos: [-3.5, 4.2, 14.5], lookAt: [0.5, 3.2, -8.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '先忧后乐月门框枫', subtitle: '秋枫入框', description: '自先忧后乐门洞框取古枫红叶与天平山影。', cameraPos: [0, 1.65, 24.5], lookAt: [0, 2.8, -4.5], mode: 'framing' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  if (n.includes('西园') || n.includes('戒幢')) {
    const b = new BlueprintBuilder('xy', 30, 1.5, 'paving');
    // Vast iconic 放生池 with central island!
    b.paintEllipseWorld(0, 0, 14.5, 12.2, 'water', 0.08, 1.4);
    b.paintEllipseWorld(0, 0, 4.2, 4.2, 'paving', 0.05, 0.5); // Central island!
    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '西园禅境', latticePattern: 'swastika' });
    b.add('pavilion_hex', 0, 0, { name: '湖心亭', plaqueText: '湖心亭', scale: 1.25, timberFinish: 'vermilion' });
    b.add('bridge_arch', -8.8, 0, { name: '西曲桥', rotation: 0, scale: 1.15 });
    b.add('bridge_arch', 8.8, 0, { name: '东拱桥', rotation: 0, scale: 1.15 });
    b.add('bridge_zigzag', 0, 8.2, { name: '放生池九曲桥', rotation: 90, scale: 1.15 });
    b.add('hall_main', 0, -15.5, { name: '大雄宝殿·后花园厅', plaqueText: '戒幢律寺', rotation: 0, scale: 1.2, timberFinish: 'vermilion' });
    b.add('waterside_lounge', -14.8, -11.5, { name: '拂尘水榭', plaqueText: '拂尘水榭', rotation: 40 });
    b.add('waterside_lounge', 14.8, 11.5, { name: '清风亭榭', plaqueText: '清风阁', rotation: -135 });
    b.add('lotus_pond', -5.8, 5.2, { scale: 1.35 });
    b.add('lotus_pond', 5.8, -5.2, { scale: 1.35 });
    b.add('lotus_pond', 5.5, 5.5, { scale: 1.25 });
    b.add('tree_willow', -15.5, 4.5, { scale: 1.25 });
    b.add('tree_willow', 15.5, -4.5, { scale: 1.25 });
    b.add('tree_pine', -11.2, -16.5, { scale: 1.25 });
    b.add('tree_osmanthus', 11.2, -16.5, { scale: 1.2 });
    b.tourPath = [[0, 18.5], [0, 8.2], [0, 0], [8.8, 0], [14.8, 11.5]];
    b.addSightline('放生池中轴湖心亭', '对景', [0, 2.2, 16.5], [0, 3.0, 0], '九曲桥直引湖心六角朱亭，锦鲤麤龟悠游碧水。');
    b.addViewpoint({ name: '放生池湖心亭全景', subtitle: '寺观园林 · 碧波禅影', description: '双桥贯通湖心朱亭，碧水连天，锦鲤荷香满池。', cameraPos: [-11.5, 5.5, 15.2], lookAt: [0, 2.0, 0], mode: 'viewpoint' });
    b.addViewpoint({ name: '禅园月门框湖心亭', subtitle: '中轴框景', description: '自山门月洞直望九曲桥与湖心亭。', cameraPos: [0, 1.65, 24.5], lookAt: [0, 2.2, 0], mode: 'framing' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  if (n.includes('五峰园')) {
    const b = new BlueprintBuilder('wfy', 22, 1.5, 'paving');
    b.paintEllipseWorld(0, 1.8, 7.2, 4.8, 'water', 0.14, 1.8);
    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '五峰清胜', latticePattern: 'ice_crack' });
    // Five iconic towering Taihu scholar peaks (五老峰!)
    const peaks: [number, number, number, string][] = [
      [-6.8, -5.8, 1.38, '携云峰'],
      [-3.4, -7.2, 1.48, '飞雪峰'],
      [0.2, -6.5, 1.58, '丈人峰'],
      [3.8, -7.0, 1.44, '观音峰'],
      [7.2, -5.6, 1.35, '三老峰'],
    ];
    for (const [px, pz, sc, nm] of peaks) {
      b.add('rock_taihu_peak', px, pz, { name: nm, label: nm, scale: sc, rockeryType: '太湖石' });
    }
    b.add('hall_main', 0, 9.8, { name: '五峰山房', plaqueText: '五峰山房', rotation: 180, scale: 1.05 });
    b.add('pavilion_hex', -8.8, 3.2, { name: '旱船亭', plaqueText: '旱船亭', rotation: 75, scale: 0.92 });
    b.add('study', 8.8, 2.5, { name: '漱石山房', plaqueText: '漱石山房', rotation: -85, scale: 0.92 });
    b.add('bridge_arch', 0, 2.2, { name: '五峰石桥', scale: 0.88 });
    b.add('lotus_pond', -2.8, 1.5, { scale: 1.0 });
    b.add('tree_pine', -9.8, -8.5, { scale: 1.18 });
    b.add('tree_maple', 9.8, -8.2, { scale: 1.15 });
    b.add('bamboo_grove', 0.2, -11.5, { scale: 1.2 });
    b.tourPath = [[0, 14.5], [0, 7.5], [0, 2.2], [-8.2, 3.2], [8.2, 2.5]];
    b.addSightline('五峰山房对五老奇峰', '对景', [0, 2.1, 8.2], [0.2, 3.6, -6.5], '明代五座太湖孤峰一字排开如五老临风。');
    b.addViewpoint({ name: '五峰山房赏五老峰', subtitle: '明代石峰绝响', description: '隔池仰赏丈人、携云等五座高耸太湖石峰并峙。', cameraPos: [0, 2.3, 6.3], lookAt: [0, 3.0, -6.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '月洞门框五峰', subtitle: '峰林框景', description: '由南墙圆门框取碧水与五老石峰。', cameraPos: [0, 1.65, 18.2], lookAt: [0, 2.8, -5.5], mode: 'framing' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  // 苏州博物馆花园 (I.M. Pei Geometric Water Court & 片石假山)
  if (garden.id === 'suzhou-museum-garden' || n.includes('苏州博物馆')) {
    const b = new BlueprintBuilder('sbm', 30, 1.5, 'paving');
    // Geometric pebble-bed shallow pool at garden heart (leaving north wall & 片石假山 terrace dry)
    b.fillRect(12, 9, 18, 20, 'water');
    b.fillRect(13, 13, 15, 16, 'paving'); // Central geometric island for octagonal pavilion
    b.paintEllipseWorld(-14.5, -2.0, 4.2, 6.5, 'moss', 0.05, 1.0); // West bamboo court
    b.paintEllipseWorld(14.5, -2.0, 4.2, 6.5, 'moss', 0.05, 2.0); // East wisteria/bamboo court

    b.addPerimeterWalls({
      moonGateOn: 'south',
      moonGatePlaque: '苏州博物馆',
      latticePattern: 'octagonal',
      wallVisualVariant: 'subo_geometric',
    });

    // North white-wall canvas for 片石假山 ("以壁为纸、以石为绘")
    for (const wx of [-9.0, -4.5, 0, 4.5, 9.0]) {
      b.add('wall_white', wx, -8.5, {
        name: '片石假山北粉墙',
        rotation: 0,
        scale: 1.0,
        visualVariant: 'subo_geometric',
        architecturalNote: '以素白粉墙为巨幅宣纸，衬托泰山片石如宋代米芾水墨云山。',
      });
    }

    // 片石假山 Array (Sliced-stone mountain silhouette along north pool wall)
    const slicedStones: [number, number, number, number, string][] = [
      [-6.8, -6.4, 0, 1.15, '片石主峰·左峦'],
      [-3.4, -6.0, 6, 1.38, '片石主峰·中岳'],
      [0.2, -6.5, -4, 1.55, '片石假山主峰'],
      [3.6, -5.9, 8, 1.32, '片石云山·东峰'],
      [6.8, -6.3, -8, 1.12, '片石余脉·远岫'],
    ];
    for (const [sx, sz, srot, ssc, sname] of slicedStones) {
      b.add('rock_yellow_hill', sx, sz, {
        name: sname,
        label: '片石假山',
        rotation: srot,
        scale: ssc,
        rockeryType: '黄石',
        visualVariant: 'subo_sliced_stone',
        architecturalNote: '贝聿铭精选泰山石剖片立于池北白墙前，以壁为纸、以石为绘。',
      });
    }

    // I.M. Pei Geometric Pavilions, Main Glass Hall & Wings
    b.add('hall_main', 0, 13.8, {
      name: '中轴观园大厅',
      plaqueText: '苏州博物馆',
      rotation: 180,
      scale: 1.2,
      visualVariant: 'subo_geometric',
      architecturalNote: '钢构玻璃与木纹百叶天窗构成现代主义观园序厅，直框北侧片石云山。',
    });
    b.add('pavilion_hex', 0, -0.8, {
      name: '几何八角凉亭',
      plaqueText: '八角水亭',
      scale: 1.05,
      visualVariant: 'subo_geometric',
      architecturalNote: '极简抽象苏州飞檐之几何八角亭，倒映鹅卵石碧池如水墨线条。',
    });
    b.add('study', -14.2, -1.5, {
      name: '竹林禅院·西馆',
      plaqueText: '竹石禅院',
      rotation: 90,
      scale: 1.05,
      visualVariant: 'subo_geometric',
    });
    b.add('study', 14.2, -1.5, {
      name: '紫藤园·东轩',
      plaqueText: '文藤新枝',
      rotation: -90,
      scale: 1.05,
      visualVariant: 'subo_geometric',
    });
    b.add('waterside_lounge', -8.8, 7.2, {
      name: '西廊临水展厅',
      plaqueText: '水庭花廊',
      rotation: 90,
      scale: 0.96,
      visualVariant: 'subo_geometric',
    });
    b.add('corridor_straight', 10.5, 7.2, {
      name: '几何连廊',
      rotation: 90,
      scale: 1.15,
      visualVariant: 'subo_geometric',
    });
    b.add('bridge_zigzag', -4.2, 2.8, { name: '水面几何曲桥', rotation: 0, scale: 1.02 });
    b.add('wall_lattice', -10.5, 2.5, {
      name: '六角几何洞窗墙',
      rotation: 90,
      latticePattern: 'octagonal',
      visualVariant: 'subo_geometric',
    });

    // Borrowed trees from neighboring Humble Administrator's Garden behind north wall + bamboo/maple/wisteria
    b.add('tree_pine', -11.5, -13.5, { name: '借景拙政园古松', scale: 1.35 });
    b.add('tree_pine', 11.2, -13.2, { name: '借景古柏', scale: 1.3 });
    b.add('tree_maple', -14.8, -12.5, { name: '墙隅红枫', scale: 1.2 });
    b.add('tree_maple', 14.5, -11.8, { name: '紫藤园红枫', scale: 1.18 });
    b.add('tree_magnolia', 14.2, 6.2, { name: '文徵明古紫藤新株', scale: 1.15 });
    b.add('bamboo_grove', -15.5, 4.5, { name: '翠竹微庭院', scale: 1.25 });
    b.add('bamboo_grove', -14.2, -6.5, { name: '孝顺竹丛', scale: 1.2 });
    b.add('bamboo_grove', 15.2, 2.8, { name: '东院修竹', scale: 1.18 });
    b.add('lantern_stone', -3.2, 9.2, { scale: 0.9 });
    b.add('lantern_stone', 3.2, 9.2, { scale: 0.9 });

    b.tourPath = [[0, 18.5], [0, 9.5], [-4.2, 2.8], [0, -0.8], [11.5, 4.5], [-11.5, 4.5]];
    b.paintPath([[0, 18.5], [0, 9.5], [-11.5, 8.5], [11.5, 8.5]], 'paving', 1.2);
    b.addSightline('大厅北望片石云山', '对景', [0, 2.3, 9.6], [0, 2.4, -6.2], '自大厅落地窗北望，鹅卵石池、八角凉亭与泰山片石假山如米芾画卷。');
    b.addSightline('六角几何洞窗框翠竹', '框景', [-7.2, 1.65, 2.5], [-15.2, 2.0, 2.5], '极简六角几何洞窗将西庭翠竹剪裁成水墨画框。');
    b.addViewpoint({
      name: '北望片石水墨云山',
      subtitle: '贝聿铭“以壁为纸以石为绘”经典全景',
      description: '立于主庭院南畔平望，鹅卵石澄池托起几何曲桥与八角水亭，北壁泰山片石如水墨云山晕染。',
      poeticQuote: '以壁为纸，片石绘出米家山水；借光作画，新馆延续吴门文藤。',
      cameraPos: [0, 2.4, 9.4],
      lookAt: [0, 2.2, -5.8],
      mode: 'viewpoint',
    });
    b.addViewpoint({
      name: '六角几何洞窗框翠竹',
      subtitle: '现代抽象几何漏窗光影框景',
      description: '透过展廊极简六角几何洞窗凝望西院翠竹微庭院与素白光影粉墙。',
      poeticQuote: '中而新，苏而新，不高不大不突出。',
      cameraPos: [-6.8, 1.65, 2.5],
      lookAt: [-15.2, 2.0, 2.5],
      mode: 'framing',
    });
    b.addViewpoint({
      name: '紫藤园畔望几何黛瓦',
      subtitle: '文徵明古藤新枝与现代坡顶对话',
      description: '自东轩紫藤庭院回望几何花岗岩坡顶、八角亭与池水倒影。',
      cameraPos: [7.8, 2.6, 8.2],
      lookAt: [-1.5, 2.0, -1.5],
      mode: 'viewpoint',
    });
    b.addViewpoint({
      name: '俯瞰新苏式几何山水',
      subtitle: '高视点鸟瞰化整为零的建筑群',
      description: '俯瞰苏州博物馆花园深灰花岗岩切面屋顶环抱中心澄池与片石假山。',
      cameraPos: [-16.2, 13.5, 15.8],
      lookAt: [0, 1.8, -1.0],
      mode: 'viewpoint',
    });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  // 可园 (Ke Yuan — 书院园林, 与沧浪亭一水相望)
  if (garden.id === 'ke-yuan' || n === '可园') {
    const b = new BlueprintBuilder('ky', 26, 1.5, 'paving');
    b.paintEllipseWorld(-1.2, -0.5, 8.2, 6.2, 'water', 0.13, 1.9); // 挹清池
    b.paintEllipseWorld(-11.2, 9.2, 4.8, 4.4, 'mound', 0.14, 2.6); // 西南土石山 for 浩歌亭
    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '可园', latticePattern: 'ice_crack', useCloudWalls: true });
    b.add('hall_main', 11.2, 0.5, { name: '挹清堂', plaqueText: '挹清堂', rotation: -90, scale: 1.08, architecturalNote: '东岸书院主厅，临水高台开敞，名联「检诗书百卷通今博古，赏池水一泓正本清源」。' });
    b.add('tower', -1.2, -11.5, { name: '博约楼', plaqueText: '博约楼', rotation: 0, scale: 1.05, architecturalNote: '二层藏书重楼，昔藏古籍八万余卷，登楼可南眺沧浪亭苍翠山林。' });
    b.add('hall_mandarin', 11.5, 11.8, { name: '学古堂', plaqueText: '学古堂', rotation: 180, scale: 0.98, visualVariant: 'courtyard_hall' });
    b.add('stone_boat', -9.8, -6.5, { name: '坐春舻', plaqueText: '坐春舻', rotation: 28, scale: 1.0 });
    b.add('pavilion_hex', -11.2, 9.2, { name: '浩歌亭', plaqueText: '浩歌亭', rotation: 45, scale: 0.98, architecturalNote: '立于西南山巅，与隔水沧浪亭遥遥相对，成「一水双亭」奇观。' });
    b.add('waterside_lounge', -3.2, 9.2, { name: '濯缨处', plaqueText: '濯缨处', rotation: 180, scale: 0.95 });
    b.add('bridge_arch', -1.2, 0.2, { name: '挹清石桥', rotation: 0, scale: 0.92 });
    b.add('corridor_straight', 5.2, -11.5, { name: '北岸书院廊', rotation: 0, scale: 1.0 });
    b.add('rock_yellow_hill', -12.8, 6.2, { name: '西南土石山', scale: 1.1 });
    b.add('rock_taihu_peak', -12.2, 0.8, { name: '池西孤峰', scale: 1.08 });
    b.add('lotus_pond', -4.2, -1.8, { scale: 1.15 });
    b.add('lotus_pond', 2.4, 1.8, { scale: 1.1 });
    b.add('tree_osmanthus', 12.8, -6.5, { name: '百年金桂', scale: 1.2 });
    b.add('tree_magnolia', 7.2, 13.5, { name: '古广玉兰', scale: 1.15 });
    b.add('tree_willow', -7.8, 3.2, { scale: 1.15 });
    b.add('tree_maple', -14.2, 12.5, { scale: 1.15 });
    b.add('bamboo_grove', -14.5, -11.8, { scale: 1.2 });
    b.add('lantern_stone', 7.2, 2.8);
    b.add('lantern_stone', -5.5, 7.2);
    b.tourPath = [[0, 15.8], [11.2, 5.5], [7.2, 0.5], [-1.2, 0.2], [-1.2, -8.2], [-9.8, -5.2], [-10.5, 8.8]];
    b.addSightline('挹清堂西望坐春舻', '对景', [8.2, 2.2, 0.5], [-9.8, 2.2, -6.5], '书院主厅隔澄池望西北旱船与博约楼。');
    b.addSightline('南墙漏窗借沧浪', '借景', [2.5, 1.7, 15.5], [2.5, 2.2, 20.5], '南侧花墙漏窗隔河互借沧浪亭古林。');
    b.addViewpoint({ name: '挹清堂临池望楼', subtitle: '书院主厅平望碧池与博约楼', description: '自挹清堂前轩平眺挹清池，倒映北岸博约楼与坐春舻。', poeticQuote: '检诗书百卷通今博古，赏池水一泓正本清源。', cameraPos: [7.5, 2.4, 1.2], lookAt: [-2.2, 2.2, -4.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '花墙漏窗借沧浪', subtitle: '跨水互借双园框景', description: '由南门框取园内挹清池与博约楼书香清境。', poeticQuote: '沧浪一水隔尘嚣，旧筑山林未寂寥。', cameraPos: [0, 1.65, 20.6], lookAt: [-1.0, 2.0, -2.0], mode: 'framing' });
    b.addViewpoint({ name: '浩歌亭高览池山', subtitle: '西南山巅全景俯瞰', description: '高览可园三分水面、书院厅楼与山林古树。', cameraPos: [-14.2, 10.2, 13.5], lookAt: [0.5, 1.8, -0.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  // 畅园 (Chang Yuan — 螺蛳壳里做道场, 清代袖珍精园典范)
  if (garden.id === 'chang-yuan' || n === '畅园') {
    const b = new BlueprintBuilder('cy', 22, 1.5, 'paving');
    b.paintEllipseWorld(0, 0.2, 5.2, 6.4, 'water', 0.12, 1.5);
    b.paintEllipseWorld(-9.5, 7.8, 3.8, 3.4, 'mound', 0.14, 3.1); // 西南土石山 for 待月亭
    b.addPerimeterWalls({ moonGateOn: 'east', moonGatePlaque: '畅园', latticePattern: 'begonia', useCloudWalls: true });
    b.add('hall_main', 0, -10.2, { name: '桐华书屋', plaqueText: '桐华书屋', rotation: 0, scale: 1.0, roofStyle: 'juanpeng', architecturalNote: '北岸核心主厅，南出临水月台，将小池全幅收于眼底。' });
    b.add('study', -9.8, -1.8, { name: '留云山房', plaqueText: '留云山房', rotation: 85, scale: 0.92, architecturalNote: '西岸倚山书轩，门悬名联「满园春色堪入画，一池秋水总宜诗」。' });
    b.add('waterside_lounge', 8.8, 0.8, { name: '涤我尘襟', plaqueText: '涤我尘襟', rotation: -90, scale: 0.92, architecturalNote: '东岸临水小榭，三面环水，微风清波洗却尘嚣。' });
    b.add('study', 8.5, 9.8, { name: '延晖成趣轩', plaqueText: '延晖成趣', rotation: -145, scale: 0.88 });
    b.add('pavilion_hex', -9.5, 7.8, { name: '待月亭', plaqueText: '待月亭', rotation: 40, scale: 0.86, architecturalNote: '踞西南假山之巅，与东北桐华书屋成黄金对角线。' });
    b.add('bridge_zigzag', 0, 1.5, { name: '平石小曲桥', rotation: 12, scale: 0.85 });
    b.add('corridor_corner', -10.2, -10.2, { name: '西北环池曲廊', rotation: 0, scale: 0.92 });
    b.add('rock_yellow_hill', -11.5, 5.2, { name: '西南山洞假山', scale: 1.0 });
    b.add('rock_taihu_peak', -5.8, -5.8, { name: '太湖石峰', scale: 0.95 });
    b.add('lotus_pond', -1.8, -1.8, { scale: 0.95 });
    b.add('tree_maple', -7.2, 3.8, { name: '临水鸡爪槭', scale: 1.05 });
    b.add('tree_osmanthus', 5.8, -9.2, { name: '百年古桂', scale: 1.05 });
    b.add('tree_magnolia', 11.2, -7.8, { name: '白玉兰', scale: 1.02 });
    b.add('tree_plum', -12.2, 11.2, { name: '百年腊梅', scale: 1.0 });
    b.add('bamboo_grove', 11.8, 5.8, { scale: 1.05 });
    b.add('lantern_stone', 2.6, -7.5, { scale: 0.88 });
    b.tourPath = [[12.5, 0], [8.8, 0.8], [0, 1.5], [-8.2, 6.8], [-8.8, -1.8], [0, -7.5]];
    b.addSightline('桐华书屋对角望待月亭', '对景', [0, 2.0, -7.8], [-9.5, 3.0, 7.8], '斜向对角拉深小园纵深，石桥碧波尽入画幅。');
    b.addViewpoint({ name: '桐华书屋对角望亭', subtitle: '小中见大 · 黄金对角线', description: '自桐华书屋前庭斜望碧池曲桥、涤我尘襟水榭与山巅待月亭。', poeticQuote: '满园春色堪入画，一池秋水总宜诗。', cameraPos: [1.5, 2.2, -7.0], lookAt: [-3.5, 2.0, 4.2], mode: 'viewpoint' });
    b.addViewpoint({ name: '东月门框畅园池影', subtitle: '一门收尽袖珍山水', description: '立于东墙月洞门外，一池清波、平桥与桐华书屋豁然入框。', cameraPos: [17.8, 1.65, 0], lookAt: [-1.5, 1.8, -1.5], mode: 'framing' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  // 曲园 (Qu Yuan — 俞樾故居, 前宅后园 L形曲尺布局)
  if (garden.id === 'qu-yuan' || n === '曲园') {
    const b = new BlueprintBuilder('qy', 22, 1.5, 'paving');
    // Winding narrow crescent creek on west side
    b.paintEllipseWorld(-6.8, 1.2, 3.2, 6.2, 'water', 0.14, 2.7);
    b.paintEllipseWorld(6.5, -9.2, 4.5, 3.2, 'moss', 0.08, 1.4); // 小竹里馆 courtyard
    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '曲园', latticePattern: 'ice_crack', useCloudWalls: true });
    // Southeast residential halls (前宅五进)
    b.add('hall_main', 6.2, 4.2, { name: '春在堂', plaqueText: '春在堂', rotation: 180, scale: 0.96, visualVariant: 'courtyard_hall', architecturalNote: '悬曾国藩手书「春在堂」匾，为晚清经学大师俞樾著书立说主厅。' });
    b.add('hall_main', 6.2, 11.5, { name: '乐知堂', plaqueText: '乐知堂', rotation: 180, scale: 0.92, visualVariant: 'courtyard_hall' });
    // Dividing wall with moon gate between house & L-shaped garden
    b.add('gate_moon', 1.8, -2.5, { name: '曲园内月门', plaqueText: '曲则全', rotation: 0, scale: 0.95 });
    b.add('wall_lattice', 6.4, -2.5, { rotation: 0, latticePattern: 'ice_crack', scale: 0.95 });
    // North & West L-shaped garden (回峰阁, 曲水亭, 达斋, 小竹里馆)
    b.add('tower', -11.5, -2.5, { name: '回峰阁', plaqueText: '回峰阁', rotation: 90, scale: 0.92 });
    b.add('pavilion_hex', -8.2, 9.2, { name: '曲水亭', plaqueText: '曲水亭', rotation: 35, scale: 0.88 });
    b.add('study', -3.2, -9.8, { name: '达斋', plaqueText: '达斋', rotation: 0, scale: 0.9 });
    b.add('study', 6.8, -9.8, { name: '小竹里馆', plaqueText: '小竹里馆', rotation: 0, scale: 0.88 });
    b.add('bridge_arch', -6.8, 1.8, { name: '曲水小桥', rotation: 90, scale: 0.78 });
    b.add('corridor_corner', -10.5, -9.8, { name: '诗碑曲廊', rotation: 90, scale: 0.92 });
    b.add('rock_taihu_peak', -3.2, -3.5, { name: '回峰太湖石', scale: 1.05 });
    b.add('rock_scatter', -10.5, 4.5, { scale: 0.92 });
    b.add('lotus_pond', -6.8, -1.5, { scale: 0.9 });
    b.add('bamboo_grove', 10.8, -8.5, { name: '小竹里修竹', scale: 1.15 });
    b.add('bamboo_grove', 3.2, -10.8, { scale: 1.1 });
    b.add('tree_plum', -11.8, 9.8, { name: '古腊梅', scale: 1.05 });
    b.add('plant_banana', 10.5, -4.5, { scale: 1.0 });
    b.add('tree_maple', -1.8, 9.8, { scale: 1.05 });
    b.tourPath = [[6.2, 14.5], [1.8, -2.5], [6.8, -6.5], [-3.2, -6.5], [-6.8, 1.8], [-8.2, 7.2]];
    b.addSightline('曲水亭望回峰阁', '对景', [-8.2, 1.8, 7.2], [-11.5, 3.0, -2.5], '曲尺西园以弯月细池串联曲水亭与回峰阁。');
    b.addViewpoint({ name: '曲水亭畔望回峰', subtitle: '曲尺西园核心山水视角', description: '立于曲水亭前，弯月细池绕石而流，湖石峰掩映回峰阁。', poeticQuote: '小小园林曲尺形，回峰阁外竹青青。', cameraPos: [-4.8, 2.2, 5.8], lookAt: [-8.8, 2.2, -2.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '小竹里馆洞门框影', subtitle: '粉墙修竹经典文人画框', description: '由曲园内月门窥望小竹里馆翠竹与湖石疏影。', poeticQuote: '曲则全，枉则直。', cameraPos: [1.8, 1.65, 0.6], lookAt: [5.2, 1.8, -8.5], mode: 'framing' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  // 寒山寺 (Han Shan Si — 古运河照壁 + 大雄宝殿 + 六角钟楼 + 唐风普明宝塔)
  if (garden.id === 'hanshan-si' || n.includes('寒山寺')) {
    const b = new BlueprintBuilder('hss', 28, 1.5, 'paving');
    // Western Grand Canal river outside the west entrance + inner pagoda courtyard lotus pond
    b.fillRect(0, 0, 27, 4, 'water');
    b.paintEllipseWorld(10.5, -7.8, 4.5, 3.6, 'water', 0.12, 2.2);
    b.paintEllipseWorld(12.2, 0.5, 4.8, 5.2, 'mound', 0.12, 3.5); // Pagoda courtyard terrace mound

    b.addPerimeterWalls({ skipWest: true, minZ: -19.5, moonGateOn: 'south', moonGatePlaque: '妙利宗风', latticePattern: 'swastika', useCloudWalls: true });
    // Grand Canal front screen wall & stone bridge 解脱桥
    b.add('bridge_arch', -14.8, 0, { name: '解脱桥', rotation: 0, scale: 1.08 });
    b.add('wall_white', -10.8, 0, { name: '寒山寺照壁', plaqueText: '寒山寺', rotation: 90, scale: 1.15, visualVariant: 'cloud_wall' });
    // Central temple axis (facing west toward Grand Canal)
    b.add('hall_main', -2.5, 0, { name: '大雄宝殿', plaqueText: '妙利宗风', rotation: -90, scale: 1.18, timberFinish: 'vermilion', visualVariant: 'courtyard_hall' });
    // South courtyard: 钟楼 + 花篮厅
    b.add('pavilion_hex', -2.5, 11.2, { name: '寒山寺钟楼', plaqueText: '钟楼', scale: 1.15, timberFinish: 'vermilion', architecturalNote: '双层六角钟楼，除夕夜半钟声传遍姑苏。' });
    b.add('hall_mandarin', 7.2, 11.8, { name: '花篮厅·枫江第一楼', plaqueText: '枫江第一楼', rotation: 180, scale: 1.02 });
    // North courtyard: 诗碑长廊
    b.add('corridor_straight', -2.5, -11.2, { name: '诗碑长廊', plaqueText: '枫桥夜泊碑', rotation: 0, scale: 1.25 });
    b.add('wall_lattice', 3.5, -11.2, { name: '碑廊万字漏窗', rotation: 0, latticePattern: 'swastika' });
    // East courtyard: 唐风五层普明宝塔!
    b.add('tower', 12.2, 0.5, { name: '普明宝塔', plaqueText: '普明宝塔', rotation: -90, scale: 1.22, timberFinish: 'vermilion', visualVariant: 'pagoda', architecturalNote: '仿唐五层四面楼阁式方塔，领起寒山寺天际线。' });
    b.add('rock_yellow_hill', 7.5, -2.5, { name: '塔院须弥山石', scale: 1.08 });
    b.add('lotus_pond', 10.5, -7.8, { scale: 1.12 });
    // Iconic 江枫 red maples, willows, pines & ginkgo along the canal and courtyard
    b.add('tree_maple', -11.5, 6.8, { name: '江枫古红枫', scale: 1.28 });
    b.add('tree_maple', -11.5, -6.8, { name: '枫桥红枫', scale: 1.25 });
    b.add('tree_maple', 15.8, -8.5, { name: '塔院银杏红枫', scale: 1.22 });
    b.add('tree_pine', 4.5, 4.5, { name: '大殿古柏', scale: 1.25 });
    b.add('tree_pine', 4.5, -4.5, { name: '禅院罗汉松', scale: 1.22 });
    b.add('tree_willow', -11.8, 12.5, { name: '运河垂柳', scale: 1.2 });
    b.add('bamboo_grove', 16.5, 9.8, { scale: 1.2 });
    b.add('lantern_stone', -6.8, 3.2);
    b.add('lantern_stone', -6.8, -3.2);
    b.tourPath = [[-9.5, 3.5], [-6.5, 0], [-2.5, 7.2], [7.2, 7.5], [7.5, 0.5], [-2.5, -8.5]];
    b.addSightline('运河照壁望唐塔', '对景', [-9.2, 2.4, 4.2], [12.2, 6.5, 0.5], '西望大雄宝殿飞檐与普明宝塔叠影，重现千年夜泊诗境。');
    b.addViewpoint({ name: '运河照壁望唐塔', subtitle: '古运河江枫与普明宝塔构图', description: '立于解脱桥东岸望向明黄照壁、大雄宝殿与巍峨普明宝塔。', poeticQuote: '姑苏城外寒山寺，夜半钟声到客船。', cameraPos: [-7.5, 4.2, 7.8], lookAt: [5.5, 4.5, 0.2], mode: 'viewpoint' });
    b.addViewpoint({ name: '碑廊花窗窥钟楼', subtitle: '诗碑长廊框景视角', description: '自碑廊万字漏窗望向南院六角钟楼与江枫。', poeticQuote: '月落乌啼霜满天，江枫渔火对愁眠。', cameraPos: [3.5, 1.65, -13.8], lookAt: [-1.5, 2.2, 9.5], mode: 'framing' });
    b.addViewpoint({ name: '塔院高瞰禅林秋色', subtitle: '普明宝塔俯瞰古寺全貌', description: '高览寒山寺粉墙黛瓦、红枫古柏与普明宝塔。', cameraPos: [15.5, 14.2, -13.5], lookAt: [-1.0, 2.5, 0.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  // 严家花园 (Yanjia Garden — 前宅五进明式楠木尚贤堂 + 春夏秋冬四季小园)
  if (garden.id === 'yanjia-huayuan' || n.includes('严家花园')) {
    const b = new BlueprintBuilder('yjy', 28, 1.5, 'paving');
    b.paintEllipseWorld(-9.2, 0.2, 5.8, 4.8, 'water', 0.13, 1.8); // 夏景区荷池
    b.paintEllipseWorld(-4.8, -1.8, 3.2, 2.8, 'mound', 0.14, 2.4); // 洞天假山
    b.paintEllipseWorld(-11.5, 11.2, 4.5, 4.2, 'moss', 0.08, 1.1); // 春景区
    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '羡园', latticePattern: 'begonia', useCloudWalls: true });
    // Central-East 5-jin mansion axis
    b.add('hall_main', 8.8, 12.2, { name: '怡宾厅·门厅', plaqueText: '羡园', rotation: 180, scale: 1.0, visualVariant: 'courtyard_hall' });
    b.add('hall_mandarin', 8.8, 2.2, { name: '尚贤堂（明代全楠木大厅）', plaqueText: '尚贤堂', rotation: 180, scale: 1.12, timberFinish: 'nanmu', visualVariant: 'courtyard_hall' });
    b.add('tower', 8.8, -10.8, { name: '明是楼·眺农楼', plaqueText: '眺农楼', rotation: 0, scale: 1.04, visualVariant: 'courtyard_hall' });
    // Dividing lattice wall + flower gate between mansion & 4-season gardens
    b.add('wall_lattice', 2.2, 6.2, { rotation: 90, latticePattern: 'begonia' });
    b.add('gate_begonia', 2.2, 1.2, { name: '四季园花洞门', plaqueText: '四季幽芳', rotation: 90 });
    b.add('wall_lattice', 2.2, -5.2, { rotation: 90, latticePattern: 'ice_crack' });
    // Spring / Summer / Autumn / Winter Season Gardens on the West!
    b.add('study', -10.8, 11.5, { name: '友于书屋（春景区）', plaqueText: '友于书屋', rotation: 145, scale: 0.94 });
    b.add('waterside_lounge', -14.8, 0.2, { name: '夏园水榭', plaqueText: '洞天碧鲜', rotation: 90, scale: 0.96 });
    b.add('bridge_zigzag', -9.2, 0.5, { name: '夏园曲桥', rotation: 15, scale: 0.9 });
    b.add('hall_main', -9.5, -10.5, { name: '闻木樨香堂（秋景区）', plaqueText: '闻木樨香', rotation: 0, scale: 0.98 });
    b.add('pavilion_square', -1.8, -13.2, { name: '冬梅赏雪亭（冬景区）', plaqueText: '冬梅亭', rotation: 0, scale: 0.88 });
    b.add('rock_yellow_hill', -4.8, -1.8, { name: '夏园洞天假山', scale: 1.15 });
    b.add('rock_taihu_peak', -5.2, -8.8, { name: '秋园奇石', scale: 1.1 });
    b.add('lotus_pond', -9.2, -1.8, { scale: 1.15 });
    b.add('tree_magnolia', -14.5, 13.5, { name: '春园百年玉兰', scale: 1.2 });
    b.add('plant_banana', -6.8, 13.8, { scale: 1.08 });
    b.add('tree_osmanthus', -14.2, -8.5, { name: '秋园百年金桂', scale: 1.25 });
    b.add('tree_maple', -14.5, -13.5, { name: '秋园红枫', scale: 1.18 });
    b.add('tree_plum', 1.8, -14.2, { name: '冬园红梅腊梅', scale: 1.15 });
    b.add('tree_pine', -4.2, -15.2, { name: '冬园古罗汉松', scale: 1.18 });
    b.add('lantern_stone', 4.8, 6.8);
    b.add('lantern_stone', -11.8, 4.8);
    b.tourPath = [[8.8, 16.5], [8.8, 7.2], [2.2, 1.2], [-10.8, 8.2], [-9.2, 0.5], [-9.5, -7.2], [-1.8, -10.5]];
    b.addSightline('夏园水榭望洞天假山', '对景', [-12.5, 2.0, 0.2], [-4.8, 3.0, -1.8], '夏景区荷池曲桥对望黄石洞天假山。');
    b.addViewpoint({ name: '夏园荷池望洞天假山', subtitle: '姚承祖夏景区池山曲桥全景', description: '立于夏园西南岸望向荷池曲桥、洞天假山与闻木樨香堂。', poeticQuote: '胜地四时浓荫里，洞天一派碧鲜中。', cameraPos: [-11.5, 2.4, 5.8], lookAt: [-5.5, 2.2, -2.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '四季园花门框景', subtitle: '花洞门隔宅入园', description: '自尚贤堂西侧透过海棠花门窥见夏园池桥与洞天峰石。', poeticQuote: '奇石尽含千古秀，桂花香动万山秋。', cameraPos: [5.2, 1.65, 1.2], lookAt: [-8.5, 2.0, -1.5], mode: 'framing' });
    b.addViewpoint({ name: '眺农楼俯瞰四季小园', subtitle: '高楼纵览五进大宅与四季园', description: '自眺农楼高层俯瞰严家花园春夏秋冬四园与中轴楠木厅。', poeticQuote: '阁邻佛寺经盈耳，窗对灵岩翠满晴。', cameraPos: [13.5, 12.2, -13.5], lookAt: [-2.5, 1.8, 1.0], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  // 启园 (Qi Yuan — 依山傍太湖, 跳过南墙直面太湖烟波 + 康熙御码头长堤)
  if (garden.id === 'qi-yuan' || n === '启园') {
    const b = new BlueprintBuilder('qy_taihu', 32, 1.5, 'paving');
    // Vast open Lake Taihu on South edge (rows 25..31) + Inner Mirror Lake (镜湖)
    b.fillRect(25, 0, 31, 31, 'water');
    b.paintEllipseWorld(0, -1.5, 11.2, 7.2, 'water', 0.13, 2.4);
    // North foothill of Moli Peak (莫厘余脉)
    b.paintEllipseWorld(0, -16.5, 16.5, 5.2, 'mound', 0.16, 1.7);
    // Stone causeway & Imperial Pier extending into Lake Taihu (康熙御码头)!
    b.fillRect(24, 14, 30, 17, 'paving');
    b.paintEllipseWorld(0, 11.5, 16.5, 2.2, 'paving', 0.04, 0.5);

    // Open lakeside view: skipSouth & skip water-bound walls
    b.addPerimeterWalls({
      skipSouth: true,
      skipWaterWalls: true,
      moonGateOn: 'north',
      moonGatePlaque: '启园',
      latticePattern: 'begonia',
      useCloudWalls: true,
    });

    // Imperial Pier & Stele Pavilion in Lake Taihu!
    b.add('pavilion_square', 0, 20.8, { name: '康熙御碑亭·御码头', plaqueText: '御码头', rotation: 180, scale: 1.05, timberFinish: 'vermilion', architecturalNote: '百米石堤探入太湖烟波，镌乾隆、刘墉、于右任碑刻。' });
    b.add('bridge_arch', 0, 14.5, { name: '御堤石桥', rotation: 90, scale: 0.95 });
    // Lakeside corridor separating inner Mirror Lake & outer Lake Taihu
    b.add('corridor_straight', -8.5, 11.2, { name: '复古湖滨长廊·西', rotation: 0, scale: 1.25 });
    b.add('corridor_straight', 8.5, 11.2, { name: '复古湖滨长廊·东', rotation: 0, scale: 1.25 });
    b.add('wall_lattice', -4.2, 11.2, { name: '太湖观浪漏窗', rotation: 0, latticePattern: 'ice_crack' });
    b.add('wall_lattice', 4.2, 11.2, { name: '水波纹漏窗', rotation: 0, latticePattern: 'begonia' });
    // Inner Mirror Lake Halls & Pavilions
    b.add('hall_main', 0, -10.8, { name: '镜湖厅（四面厅）', plaqueText: '镜湖厅', rotation: 0, scale: 1.15 });
    b.add('hall_mandarin', -12.5, -14.8, { name: '融春堂', plaqueText: '融春堂', rotation: 25, scale: 1.0 });
    b.add('pavilion_hex', 11.8, -14.2, { name: '柳毅井·桔香亭', plaqueText: '柳毅井', rotation: -20, scale: 1.0 });
    b.add('waterside_lounge', -13.5, -0.5, { name: '湖滨水榭', plaqueText: '涵波榭', rotation: 90, scale: 0.98 });
    b.add('bridge_zigzag', 0, -1.5, { name: '镜湖九曲桥', rotation: 10, scale: 1.08 });
    b.add('rock_taihu_peak', 12.2, -2.5, { name: '洞庭太湖奇峰', scale: 1.25 });
    b.add('rock_yellow_hill', -7.2, -16.2, { name: '莫厘山石', scale: 1.15 });
    b.add('lotus_pond', -4.5, -2.5, { scale: 1.22 });
    b.add('lotus_pond', 4.8, 0.5, { scale: 1.18 });
    b.add('tree_maple', -15.5, -9.2, { name: '百年古银杏', scale: 1.28 });
    b.add('tree_osmanthus', 14.5, -9.5, { name: '三百年古杨梅', scale: 1.25 });
    b.add('tree_willow', -15.2, 8.2, { name: '太湖烟柳', scale: 1.22 });
    b.add('tree_willow', 15.2, 8.2, { name: '湖堤垂柳', scale: 1.22 });
    b.add('tree_pine', 4.5, -17.5, { scale: 1.25 });
    b.add('lantern_stone', -2.2, 16.5);
    b.add('lantern_stone', 2.2, 16.5);
    b.tourPath = [[0, -18.5], [0, -8.5], [0, -1.5], [0, 11.2], [0, 18.2]];
    b.addSightline('镜湖厅南望御码头', '借景', [0, 2.3, -8.5], [0, 2.5, 20.8], '穿镜湖、湖滨长廊直达伸入太湖烟波的康熙御码头。');
    b.addViewpoint({ name: '康熙御码头极目太湖', subtitle: '百米石堤直入三万六千顷烟波', description: '自康熙御码头回望复古湖滨长廊、镜湖厅与莫厘余脉青峰。', poeticQuote: '脉接莫厘七十二峰，波联五湖三万六千顷。', cameraPos: [4.8, 3.2, 18.2], lookAt: [0, 2.2, -2.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '滨湖长廊花窗剪碧浪', subtitle: '复古长廊分隔内外双湖框景', description: '穿行于内湖镜湖与外太湖之间的长廊，透过漏窗框取太湖御码头。', poeticQuote: '御堤烟浪接天远，古井泉声带梦长。', cameraPos: [-4.2, 1.65, 8.2], lookAt: [-4.2, 1.5, 19.5], mode: 'framing' });
    b.addViewpoint({ name: '镜湖厅四面揽湖山', subtitle: '四面厅高览内湖假山与外湖云水', description: '自镜湖厅高处俯览内镜湖假山、复古长廊与浩瀚太湖御码头。', cameraPos: [14.5, 12.2, -13.5], lookAt: [0, 1.8, 3.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

  return null;
}

// ============================================================================
// Rich Deterministic Architectural Generator for ALL Remaining 108 Gardens!
// ============================================================================

function inferKindFromStructure(kindStr: string, name: string): ElementKind {
  const s = `${kindStr} ${name}`;
  if (s.includes('鸳鸯')) return 'hall_mandarin';
  if (s.includes('楼') || s.includes('阁') || s.includes('塔')) return 'tower';
  if (s.includes('舫') || s.includes('船') || s.includes('舟') || s.includes('舸')) return 'stone_boat';
  if (s.includes('榭') || s.includes('水阁')) return 'waterside_lounge';
  if (s.includes('扇')) return 'pavilion_fan';
  if (s.includes('半亭')) return 'pavilion_half';
  if (s.includes('六角') || s.includes('八角') || s.includes('亭')) return 'pavilion_hex';
  if (s.includes('斋') || s.includes('轩') || s.includes('书') || s.includes('馆') || s.includes('庐') || s.includes('簃')) return 'study';
  if (s.includes('水廊') || s.includes('虹')) return 'corridor_water';
  if (s.includes('廊')) return 'corridor_straight';
  if (s.includes('桥')) return 'bridge_arch';
  return 'hall_main';
}

function inferFloraKind(plantName: string, fallbackIdx: number): ElementKind {
  if (plantName.includes('松') || plantName.includes('柏') || plantName.includes('杉')) return 'tree_pine';
  if (plantName.includes('柳')) return 'tree_willow';
  if (plantName.includes('枫') || plantName.includes('槭') || plantName.includes('银杏')) return 'tree_maple';
  if (plantName.includes('竹')) return 'bamboo_grove';
  if (plantName.includes('梅') || plantName.includes('樱') || plantName.includes('桃') || plantName.includes('海棠')) return 'tree_plum';
  if (plantName.includes('玉兰') || plantName.includes('广玉兰') || plantName.includes('紫藤')) return 'tree_magnolia';
  if (plantName.includes('桂') || plantName.includes('木樨')) return 'tree_osmanthus';
  if (plantName.includes('蕉')) return 'plant_banana';
  if (plantName.includes('荷') || plantName.includes('莲')) return 'lotus_pond';
  const cycle: ElementKind[] = ['tree_pine', 'tree_maple', 'bamboo_grove', 'tree_osmanthus', 'tree_plum', 'tree_magnolia', 'tree_willow', 'plant_banana'];
  return cycle[fallbackIdx % cycle.length];
}

const PAGODA_GARDEN_IDS = new Set([
  'beisi-ta',
  'fangta-yuan',
  'shuangtaying-yuan',
  'jusha-yuan',
  'tongguanyinsi-huayuan',
  'lingyanshansi-huayuan',
]);

const COURTYARD_MANSION_IDS = new Set([
  'zhongwang-fu',
  'dongshan-diaohualou',
  'quanjin-huiguan',
  'guyanwu-guju',
  'renbentang-diaohualou',
  'chai-yuan',
  'wanshi-huayuan',
  'tianzhuang-bangyanfu',
  'bangyan-fudi',
  'shijian-yuan',
  'yuhan-tang',
  'nanshe-jiuzhi',
  'shangzhitang-wuzhai',
  'jiashu-tang',
  'huihe-tang',
  'huaigu-tang',
  'baojian-tang',
  'zhenzhuta-yuan',
]);

function buildProceduralGardenFromRecord(garden: GardenRecord): GardenBlueprint {
  const seed = (garden.blueprintSeed || hashString(garden.id + garden.name)) >>> 0;
  const rng = mulberry32(seed);

  // Pick authentic plot size from real areaSqm
  const gridSize =
    garden.areaSqm >= 18000 ? 32 : garden.areaSqm >= 4500 ? 26 : 22;
  const cellSize = 1.5;
  const b = new BlueprintBuilder(garden.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'g', gridSize, cellSize, 'paving');
  const half = b.halfSpan;

  const waterFrac = Math.max(0.12, Math.min(0.62, (garden.ratios?.water ?? 30) / 100));
  const rockFrac = Math.max(0.08, Math.min(0.45, (garden.ratios?.rockery ?? 18) / 100));
  const archetype = garden.spatialArchetype;
  const isPagodaGarden =
    PAGODA_GARDEN_IDS.has(garden.id) ||
    (garden.scale === '寺观山林' && garden.name.includes('塔'));
  const isCourtyardMansion =
    COURTYARD_MANSION_IDS.has(garden.id) || archetype === '中轴宅园';

  // Choose lattice & timber styling from garden era
  const latticeCycle: LatticePattern[] = ['ice_crack', 'begonia', 'swastika', 'rhombus', 'octagonal'];
  const primaryLattice = latticeCycle[seed % latticeCycle.length];
  const timberFinish: TimberFinish =
    isPagodaGarden
      ? 'vermilion'
      : garden.era === '宋' || garden.era === '元'
        ? 'chestnut'
        : garden.era === '清' && rng() > 0.65
          ? 'nanmu'
          : rng() > 0.8
            ? 'vermilion'
            : 'chestnut';

  // --- 1. CARVE TERRAIN ACCORDING TO SPATIAL ARCHETYPE ---
  const pondRX = half * (0.32 + waterFrac * 0.45);
  const pondRZ = half * (0.26 + waterFrac * 0.36);

  if (archetype === '双园并置') {
    b.paintEllipseWorld(half * 0.44, 0, half * 0.28, half * 0.46, 'water', 0.14, seed * 0.1);
    b.paintEllipseWorld(-half * 0.46, half * 0.15, half * 0.22, half * 0.28, 'water', 0.12, seed * 0.2);
    b.paintEllipseWorld(half * 0.48, -half * 0.42, half * 0.24, half * 0.22, 'mound', 0.14, seed * 0.3);
  } else if (archetype === '借景山林') {
    b.paintEllipseWorld(0, -half * 0.56, half * 0.78, half * 0.3, 'mound', 0.18, seed * 0.1);
    b.paintEllipseWorld(0, half * 0.16, pondRX * 0.95, pondRZ * 0.72, 'water', 0.14, seed * 0.2);
  } else if (archetype === '贴水精构') {
    b.paintEllipseWorld(0, 0, half * 0.62, half * 0.34, 'water', 0.1, seed * 0.15);
    b.paintEllipseWorld(half * 0.52, -half * 0.38, half * 0.24, half * 0.22, 'mound', 0.12, seed * 0.25);
  } else if (archetype === '中轴宅园') {
    b.paintEllipseWorld(0, -half * 0.28, pondRX * 0.85, pondRZ * 0.72, 'water', 0.1, seed * 0.17);
    b.paintEllipseWorld(0, -half * 0.62, half * 0.42, half * 0.2, 'mound', 0.12, seed * 0.22);
  } else if (archetype === '廊院嵌套') {
    b.paintEllipseWorld(half * 0.18, -half * 0.06, pondRX * 0.86, pondRZ * 0.86, 'water', 0.13, seed * 0.13);
    b.paintEllipseWorld(-half * 0.45, -half * 0.42, half * 0.26, half * 0.28, 'moss', 0.1, seed * 0.27);
  } else {
    // 池山绕水 / 曲折幽深
    const pondShiftX = (rng() - 0.5) * half * 0.2;
    const pondShiftZ = (rng() - 0.5) * half * 0.15;
    b.paintEllipseWorld(pondShiftX, pondShiftZ, pondRX, pondRZ, 'water', 0.14, seed * 0.11);
    b.paintEllipseWorld(-pondShiftX + half * 0.34, -half * 0.42, half * 0.28, half * 0.24, 'mound', 0.15, seed * 0.21);
  }

  // --- 2. PERIMETER WALLS & FRAMING MOON GATE ---
  const gatePlaque =
    garden.dossier?.literature?.plaques?.[0]?.text ||
    `${garden.name.slice(0, 4)}胜景`;
  b.addPerimeterWalls({
    skipNorth: archetype === '借景山林' && !isPagodaGarden,
    moonGateOn: 'south',
    moonGatePlaque: gatePlaque,
    latticePattern: primaryLattice,
    useCloudWalls: !isCourtyardMansion,
  });

  // --- 3. PLACE REAL NAMED STRUCTURES FROM THE GARDEN'S DOSSIER ---
  const keyStructures = garden.dossier?.architecture?.keyStructures ?? [];
  const plaques = garden.dossier?.literature?.plaques ?? [];
  const getPlaque = (idx: number, fallback: string) =>
    plaques[idx]?.text || keyStructures[idx]?.name || fallback;

  // Main Hall (正厅) on south or north axis
  const mainName = keyStructures[0]?.name || `${garden.name}主厅`;
  const mainZ = archetype === '中轴宅园' ? half * 0.44 : half * 0.52;
  b.add(isCourtyardMansion && rng() > 0.4 ? 'hall_mandarin' : 'hall_main', 0, mainZ, {
    name: mainName,
    plaqueText: getPlaque(0, mainName),
    rotation: 180,
    scale: gridSize >= 30 ? 1.12 : 1.0,
    roofStyle: 'xieshan',
    timberFinish,
    latticePattern: primaryLattice,
    visualVariant: isCourtyardMansion ? 'courtyard_hall' : undefined,
    architecturalNote: keyStructures[0]?.description,
  });

  // Second structure: Pagoda focal tower OR North waterside lounge / pavilion across water
  const s1 = keyStructures[1];
  const s1Kind: ElementKind = isPagodaGarden
    ? 'tower'
    : s1
      ? inferKindFromStructure(s1.kind, s1.name)
      : 'waterside_lounge';
  const northX = isPagodaGarden ? 0 : (rng() - 0.5) * half * 0.35;
  const northZ = -half * 0.54;
  const pagodaStruct = keyStructures.find((s) => s.name.includes('塔') || s.kind.includes('塔'));
  b.add(s1Kind, northX, northZ, {
    name: isPagodaGarden ? (pagodaStruct?.name || `${garden.name}古塔`) : s1?.name || '临水花榭',
    plaqueText: isPagodaGarden
      ? (pagodaStruct?.name?.slice(0, 6) || garden.name.slice(0, 4))
      : getPlaque(1, s1?.name || '水木清华'),
    rotation: 0,
    scale: isPagodaGarden ? 1.18 : 1.0,
    timberFinish,
    latticePattern: primaryLattice,
    visualVariant: isPagodaGarden
      ? 'pagoda'
      : isCourtyardMansion && (s1Kind === 'hall_main' || s1Kind === 'hall_mandarin' || s1Kind === 'tower')
        ? 'courtyard_hall'
        : undefined,
    architecturalNote: isPagodaGarden ? (pagodaStruct?.description ?? s1?.description) : s1?.description,
  });

  // Twin Pagodas for 双塔影园!
  if (garden.id === 'shuangtaying-yuan') {
    b.add('tower', -half * 0.42, -half * 0.58, {
      name: '罗汉院双塔·西塔',
      plaqueText: '定慧西塔',
      rotation: 0,
      scale: 1.08,
      timberFinish: 'vermilion',
      visualVariant: 'pagoda',
    });
    b.add('tower', half * 0.42, -half * 0.58, {
      name: '罗汉院双塔·东塔',
      plaqueText: '定慧东塔',
      rotation: 0,
      scale: 1.08,
      timberFinish: 'vermilion',
      visualVariant: 'pagoda',
    });
  }

  // Third structure: East hilltop or lakeside pavilion
  const s2 = keyStructures[2];
  const s2Kind: ElementKind = s2 ? inferKindFromStructure(s2.kind, s2.name) : 'pavilion_hex';
  const eastX = half * 0.52;
  const eastZ = -half * 0.36;
  b.add(s2Kind, eastX, eastZ, {
    name: s2?.name || '揽翠亭',
    plaqueText: getPlaque(2, s2?.name || '揽翠亭'),
    rotation: -55,
    scale: 0.96,
    timberFinish,
    visualVariant:
      isCourtyardMansion && (s2Kind === 'hall_main' || s2Kind === 'hall_mandarin' || s2Kind === 'tower')
        ? 'courtyard_hall'
        : undefined,
    architecturalNote: s2?.description,
  });

  // Fourth structure: West study, stone boat, or tower
  const s3 = keyStructures[3];
  const westDefault: ElementKind =
    archetype === '贴水精构'
      ? 'stone_boat'
      : archetype === '廊院嵌套'
        ? 'study'
        : rng() > 0.5
          ? 'tower'
          : 'study';
  const s3Kind: ElementKind = s3 ? inferKindFromStructure(s3.kind, s3.name) : westDefault;
  const westX = -half * 0.56;
  const westZ = (rng() - 0.5) * half * 0.3;
  b.add(s3Kind, westX, westZ, {
    name: s3?.name || (s3Kind === 'stone_boat' ? '画舫' : '听雨轩'),
    plaqueText: getPlaque(3, s3?.name || '清风轩'),
    rotation: 85,
    scale: 0.95,
    timberFinish,
    latticePattern: primaryLattice,
    visualVariant:
      isCourtyardMansion && (s3Kind === 'hall_main' || s3Kind === 'hall_mandarin' || s3Kind === 'tower' || s3Kind === 'study')
        ? 'courtyard_hall'
        : undefined,
    architecturalNote: s3?.description,
  });

  // Fifth optional structure for larger gardens or courtyard mansions
  if (gridSize >= 26 || keyStructures.length >= 5) {
    const s4 = keyStructures[4];
    const s4Kind: ElementKind = s4
      ? inferKindFromStructure(s4.kind, s4.name)
      : rng() > 0.5
        ? 'pavilion_fan'
        : 'pavilion_square';
    b.add(s4Kind, half * 0.54, half * 0.38, {
      name: s4?.name || '赏荷亭',
      plaqueText: getPlaque(4, s4?.name || '静观'),
      rotation: -135,
      scale: 0.92,
      timberFinish,
      visualVariant:
        isCourtyardMansion && (s4Kind === 'hall_main' || s4Kind === 'hall_mandarin' || s4Kind === 'tower')
          ? 'courtyard_hall'
          : undefined,
      architecturalNote: s4?.description,
    });
  }

  // Courtyard mansion axial dividing gate & inner screen between front hall and rear garden
  if (isCourtyardMansion) {
    b.add('gate_moon', half * 0.32, mainZ - 3.6, {
      name: '仪门砖雕门楼',
      plaqueText: plaques[1]?.text || '入画',
      rotation: 0,
      scale: 0.92,
    });
  }

  // --- 4. BRIDGES, CORRIDORS & INTERNAL FRAMING GATE ---
  const bridgeKind: ElementKind =
    waterFrac > 0.35 ? 'bridge_zigzag' : rng() > 0.4 ? 'bridge_arch' : 'stepping_stones';
  b.add(bridgeKind, 0, 0, {
    name: bridgeKind === 'bridge_zigzag' ? '九曲石桥' : '青石拱桥',
    rotation: Math.round((rng() - 0.5) * 40),
    scale: 1.0,
  });

  b.add('corridor_straight', -half * 0.72, half * 0.32, {
    name: '西壁游廊',
    rotation: 90,
    scale: 1.02,
    timberFinish,
  });
  if (archetype === '廊院嵌套' || archetype === '曲折幽深' || archetype === '双园并置') {
    b.add('gate_begonia', -half * 0.28, half * 0.22, {
      name: '曲院花洞门',
      plaqueText: '寻幽',
      rotation: 42,
      scale: 0.95,
    });
  }
  if (archetype === '贴水精构' || waterFrac > 0.38) {
    b.add('corridor_water', half * 0.34, half * 0.12, {
      name: '临水水廊',
      rotation: 75,
      scale: 0.95,
      timberFinish,
    });
  } else {
    b.add('corridor_corner', half * 0.7, -half * 0.62, {
      name: '转折曲廊',
      rotation: 180,
      scale: 0.95,
      timberFinish,
    });
  }

  // --- 5. ROCKERIES MATCHING garden.rockeryType ---
  const rType = garden.rockeryType || '太湖石';
  const rockCount = rockFrac > 0.22 ? 4 : 3;
  const rockSpots: [number, number, ElementKind][] = [
    [half * 0.36, -half * 0.48, rType === '黄石' ? 'rock_yellow_hill' : 'rock_taihu_peak'],
    [-half * 0.42, -half * 0.48, rType === '太湖石' ? 'rock_cave' : 'rock_yellow_hill'],
    [half * 0.45, half * 0.12, 'rock_scatter'],
    [-half * 0.36, half * 0.52, 'rock_taihu_peak'],
  ];
  for (let i = 0; i < rockCount; i++) {
    const [rx, rz, rKind] = rockSpots[i];
    b.add(rKind, rx, rz, {
      rockeryType: rType,
      rotation: Math.round(rng() * 360),
      scale: i === 0 ? 1.15 : 0.96,
    });
  }

  // --- 6. SIGNATURE FOUR-SEASON BOTANY FROM DOSSIER ---
  const sigPlants = garden.dossier?.botany?.signaturePlants ?? [];
  const floraSpots: [number, number][] = [
    [-half * 0.58, -half * 0.62],
    [half * 0.64, -half * 0.58],
    [-half * 0.66, half * 0.55],
    [half * 0.64, half * 0.58],
    [-half * 0.24, -half * 0.68],
    [half * 0.28, half * 0.62],
    [-half * 0.68, -half * 0.08],
    [half * 0.68, -half * 0.05],
  ];
  floraSpots.forEach(([fx, fz], idx) => {
    const plantInfo = sigPlants[idx % Math.max(1, sigPlants.length)];
    const fKind = plantInfo ? inferFloraKind(plantInfo.name, idx) : inferFloraKind('', idx);
    if (fKind !== 'lotus_pond') {
      b.add(fKind, fx, fz, {
        name: plantInfo?.name || ELEMENT_CATALOG_BY_KIND[fKind].name,
        scale: 0.98 + rng() * 0.25,
        rotation: Math.round(rng() * 360),
      });
    }
  });

  // Always add lotus pond & koi on water + stone lanterns + stone table
  b.add('lotus_pond', -pondRX * 0.35, -pondRZ * 0.2, { scale: 1.08 });
  b.add('lotus_pond', pondRX * 0.32, pondRZ * 0.22, { scale: 1.02 });
  b.add('lantern_stone', -3.2, mainZ - 3.6, { scale: 0.94 });
  b.add('lantern_stone', 3.2, mainZ - 3.6, { scale: 0.94 });
  b.add('stone_table', -half * 0.56, half * 0.64, { scale: 0.95 });

  // --- 7. WALKABLE TOUR PATH, SIGHTLINES & CURATED VIEWPOINTS ---
  b.tourPath = [
    [0, half - 2.2],
    [0, mainZ - 3.6],
    [0, 0],
    [northX, northZ + 2.8],
    [eastX - 2.2, eastZ + 1.5],
    [westX + 2.5, westZ],
  ];
  b.paintPath([[0, half - 1.5], [0, mainZ], [-half * 0.55, half * 0.35], [northX, northZ + 2.6]], 'path', 1.0);

  b.addSightline(
    `${mainName}南北对景`,
    '对景',
    [0, 2.2, mainZ - 3.5],
    [northX, isPagodaGarden ? 4.8 : 2.4, northZ],
    `自${mainName}隔水北望，园中亭台、石峰与倒影构成古典山水画轴。`,
  );
  b.addSightline(
    `${garden.name}月洞门框景`,
    '框景',
    [0, 1.65, half + 2.2],
    [0, 2.4, 0],
    '透过南墙满月洞门裁剪池水曲桥与厅堂飞檐。',
  );
  b.addSightline(
    '叠山理水借景',
    archetype === '借景山林' ? '借景' : '漏景',
    [westX + 1.2, 2.2, westZ],
    [eastX, 2.8, eastZ],
    '东西构筑隔波呼应，花木疏影隐现山亭。',
  );

  // Merge rich text from garden.scenicViewpoints onto guaranteed collision-free 3D camera coordinates!
  const srcVps = garden.scenicViewpoints ?? [];
  b.addViewpoint({
    name: srcVps[0]?.name || `${mainName}临水揽胜`,
    subtitle: srcVps[0]?.subtitle || `${garden.spatialArchetype} · 主景对望`,
    description: srcVps[0]?.description || garden.tagline || garden.summary,
    poeticQuote: srcVps[0]?.poeticQuote,
    cameraPos: [1.4, 2.4, mainZ - 3.8],
    lookAt: [northX * 0.5, isPagodaGarden ? 3.8 : 1.8, -half * 0.28],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: srcVps.find((v) => v.mode === 'framing')?.name || `${garden.name}月洞门框景`,
    subtitle: srcVps.find((v) => v.mode === 'framing')?.subtitle || '粉墙圆洞 · 画中赏园',
    description:
      srcVps.find((v) => v.mode === 'framing')?.description ||
      '立于南墙月洞门前，借满月圆框收纳园内飞檐、池波与苍翠叠石。',
    poeticQuote: srcVps.find((v) => v.mode === 'framing')?.poeticQuote,
    cameraPos: [0, 1.65, half + 2.4],
    lookAt: [0, 2.1, -2.0],
    mode: 'framing',
  });
  b.addViewpoint({
    name: srcVps[1]?.name || `${garden.name}全景鸟瞰`,
    subtitle: srcVps[1]?.subtitle || `${garden.era}代营造格局`,
    description:
      srcVps[1]?.description ||
      `高处俯瞰${garden.name}山水相依、建筑错落之古典格局。`,
    poeticQuote: srcVps[1]?.poeticQuote,
    cameraPos: [-half * 0.85, half * 0.65, half * 0.85],
    lookAt: [0, 1.2, 0],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// Public API: generateBlueprintForGarden & createStarterBlueprint
// ============================================================================

export function generateBlueprintForGarden(garden: GardenRecord): GardenBlueprint {
  const n = garden.name;

  // All 9 UNESCO World Heritage Suzhou Gardens — Hand-Crafted Spatial Signatures!
  if (n.includes('拙政园')) return buildZhuozhengyuan(garden);
  if (n.includes('留园')) return buildLiuyuan(garden);
  if (n.includes('网师园')) return buildWangshiyuan(garden);
  if (n.includes('环秀山庄')) return buildHuanxiushanzhuang(garden);
  if (n.includes('沧浪亭')) return buildCanglangting(garden);
  if (n.includes('狮子林')) return buildShizilin(garden);
  if (n.includes('艺圃')) return buildYipu(garden);
  if (n.includes('耦园')) return buildOuyuan(garden);
  if (n.includes('退思园')) return buildTuisiyuan(garden);

  // Hand-Crafted Major Classics
  const special = buildSpecialClassic(garden);
  if (special) return special;

  // Deterministic bespoke architectural generator for ALL remaining 108 gardens!
  return buildProceduralGardenFromRecord(garden);
}

export function createStarterBlueprint(
  template: 'blank_courtyard' | 'water_basin' | 'mountain_lake',
  gridSize: 18 | 28 | 40,
  name?: string,
): GardenBlueprint {
  const cellSize = 1.5;
  const defaultTitle =
    template === 'blank_courtyard'
      ? '素墙雅院'
      : template === 'water_basin'
        ? '碧水兰亭园'
        : '山水清音园';
  const b = new BlueprintBuilder(
    `diy_${template}`,
    gridSize,
    cellSize,
    template === 'mountain_lake' ? 'moss' : 'ground',
  );
  const half = b.halfSpan;

  // Add perimeter white walls + entrance moon gate so the starter feels like a real Suzhou plot right away!
  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: name?.slice(0, 6) || defaultTitle.slice(0, 4),
    latticePattern: 'ice_crack',
  });

  if (template === 'blank_courtyard') {
    // Clean courtyard paving path leading in from moon gate + corner bamboo
    b.paintPath([[0, half - 1.5], [0, 0]], 'paving', 1.4);
    b.add('bamboo_grove', -half + 3.2, -half + 3.2, { scale: 1.05 });
    b.add('rock_scatter', half - 3.5, -half + 3.5, { scale: 0.95 });
    b.add('lantern_stone', -2.0, half - 4.2, { scale: 0.95 });
  } else if (template === 'water_basin') {
    // Central mirror lake ready for pavilions, corridors, and bridges!
    b.paintEllipseWorld(0, -0.5, half * 0.48, half * 0.38, 'water', 0.12, 1.8);
    b.paintPath([[0, half - 1.5], [0, half * 0.45]], 'paving', 1.3);
    b.add('lotus_pond', -half * 0.15, -half * 0.08, { scale: 1.1 });
    b.add('tree_willow', -half * 0.52, half * 0.15, { scale: 1.1 });
    b.add('rock_scatter', half * 0.48, -half * 0.32, { scale: 1.05 });
    b.add('lantern_stone', 2.2, half * 0.48, { scale: 0.95 });
  } else {
    // Mountain & Lake starter (山水依傍): North-west hill, broad lake, ancient pine & bridge
    b.paintEllipseWorld(half * 0.08, half * 0.06, half * 0.52, half * 0.36, 'water', 0.14, 2.4);
    b.paintEllipseWorld(-half * 0.42, -half * 0.45, half * 0.34, half * 0.28, 'mound', 0.16, 1.3);
    b.paintPath([[0, half - 1.5], [0, half * 0.46]], 'path', 1.2);
    b.add('rock_yellow_hill', -half * 0.44, -half * 0.46, { yOffset: 0.65, scale: 1.25 });
    b.add('tree_pine', -half * 0.28, -half * 0.56, { yOffset: 0.7, scale: 1.2 });
    b.add('tree_maple', half * 0.55, -half * 0.42, { scale: 1.15 });
    b.add('lotus_pond', half * 0.12, 0.2, { scale: 1.18 });
    b.add('bridge_arch', 0, half * 0.08, { scale: 1.0 });
  }

  b.tourPath = [[0, half - 2], [0, half * 0.4], [-half * 0.35, 0], [half * 0.35, 0]];
  b.addViewpoint({
    name: '营建全景视角',
    subtitle: '造园基地鸟瞰',
    description: '自南偏西俯瞰造园基址，便于理水叠山、营建厅堂廊桥。',
    cameraPos: [-half * 0.78, half * 0.65, half * 0.95],
    lookAt: [0, 1.0, 0],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '月洞门入园框景',
    subtitle: '步入自建园林第一眼',
    description: '从南墙月洞门向内窥望自建山水画境。',
    cameraPos: [0, 1.65, half + 2.4],
    lookAt: [0, 1.8, -2.0],
    mode: 'framing',
  });

  return b.build(`custom_${Date.now()}`, name || defaultTitle);
}
