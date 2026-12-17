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
import type { GardenCouplet, GardenRecord, RockeryType, ScenicViewpoint } from '../types/garden';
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

// ============================================================================
// Element Classification & Spatial Collision Helpers
// ============================================================================

export const GOLD_STANDARD_VERSION = '1.1';

const BRIDGE_WATER_KINDS = new Set<ElementKind>([
  'bridge_arch',
  'bridge_zigzag',
  'corridor_water',
]);

const BUILDING_OVERLAP_KINDS = new Set<ElementKind>([
  'hall_main',
  'hall_mandarin',
  'study',
  'tower',
  'pavilion_hex',
  'pavilion_square',
  'pavilion_fan',
  'pavilion_half',
  'waterside_lounge',
  'stone_boat',
]);

const LARGE_ROCKERY_KINDS = new Set<ElementKind>([
  'rock_yellow_hill',
  'rock_taihu_peak',
  'rock_cave',
]);

const MAJOR_TERRACE_HALL_KINDS = new Set<ElementKind>([
  'hall_main',
  'hall_mandarin',
  'tower',
]);

const THRESHOLD_GATE_KINDS = new Set<ElementKind>([
  'gate_moon',
  'gate_begonia',
]);

const VP1_WALL_OR_GATE_KINDS = new Set<ElementKind>([
  'wall_white',
  'wall_lattice',
  'gate_moon',
  'gate_begonia',
]);

const BUILDING_FOOTPRINT_RADIUS: Partial<Record<ElementKind, number>> = {
  hall_main: 2.35,
  hall_mandarin: 2.55,
  study: 1.85,
  tower: 2.05,
  waterside_lounge: 2.0,
  stone_boat: 1.85,
  pavilion_hex: 1.65,
  pavilion_square: 1.55,
  pavilion_fan: 1.6,
  pavilion_half: 1.2,
};

const ROCKERY_FOOTPRINT_RADIUS: Partial<Record<ElementKind, number>> = {
  rock_yellow_hill: 1.6,
  rock_cave: 1.45,
  rock_taihu_peak: 1.0,
};

interface BridgeMetrics {
  span: number;
  halfSpan: number;
  dirX: number;
  dirZ: number;
  perpX: number;
  perpZ: number;
  centerProbe: number;
  endOffset: number;
  isSuboGeometric: boolean;
}

function getBridgeMetrics(el: GardenElement): BridgeMetrics {
  const sc = el.scale || 1;
  const rad = ((el.rotation || 0) * Math.PI) / 180;
  const dirX = Math.cos(rad);
  const dirZ = -Math.sin(rad);
  const perpX = Math.sin(rad);
  const perpZ = Math.cos(rad);
  const labelBlob = `${el.name ?? ''} ${el.label ?? ''} ${el.plaqueText ?? ''}`;
  const isSuboGeometric =
    el.visualVariant === 'subo_geometric' || /几何|苏博/.test(el.name ?? '');
  const isFlatSlab =
    el.kind === 'bridge_arch' && /飞雪|平石|石板/.test(el.name ?? '');
  const isFeihong =
    el.kind === 'corridor_water' && /飞虹|廊桥|桥/.test(labelBlob);

  const rawSpan =
    el.kind === 'bridge_arch'
      ? isFlatSlab
        ? 6.6
        : 5.8
      : el.kind === 'bridge_zigzag'
        ? isSuboGeometric
          ? 7.0
          : 6.2
        : isFeihong
          ? 7.6
          : 6.4;

  const span = rawSpan * sc;
  const halfSpan = span / 2;
  const centerProbe = Math.min(0.9, Math.max(0.45, halfSpan * 0.45));
  const endOffset = Math.max(halfSpan + 0.5, centerProbe + 1.35);

  return {
    span,
    halfSpan,
    dirX,
    dirZ,
    perpX,
    perpZ,
    centerProbe,
    endOffset,
    isSuboGeometric,
  };
}

function getBuildingFootprintRadius(el: GardenElement): number {
  const base = BUILDING_FOOTPRINT_RADIUS[el.kind] ?? 1.6;
  return base * (el.scale || 1);
}

function getRockeryFootprintRadius(el: GardenElement): number {
  const base = ROCKERY_FOOTPRINT_RADIUS[el.kind] ?? 1.25;
  return base * (el.scale || 1);
}

function countWaterCellsInTerrain(terrain: TerrainCellType[][]): number {
  let count = 0;
  for (let r = 0; r < terrain.length; r++) {
    const row = terrain[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      if (row[c] === 'water') count++;
    }
  }
  return count;
}

export const AQUATIC_OR_WATERSIDE_KINDS = new Set<ElementKind>([
  'lotus_pond',
  'waterside_lounge',
  'stone_boat',
  'corridor_water',
  'bridge_zigzag',
  'bridge_arch',
  'stepping_stones',
]);

export const FRAMING_APERTURE_KINDS = new Set<ElementKind>([
  'gate_moon',
  'gate_begonia',
  'wall_lattice',
]);

const NON_COLLIDING_KINDS = new Set<ElementKind>([
  'lotus_pond',
  'bridge_arch',
  'bridge_zigzag',
  'stepping_stones',
  'lantern_stone',
  'stone_table',
]);

const OPEN_CORRIDOR_KINDS = new Set<ElementKind>([
  'corridor_straight',
  'corridor_corner',
  'corridor_water',
]);

const TOUR_WALKABLE_PASSAGE_KINDS = new Set<ElementKind>([
  'lotus_pond',
  'bridge_arch',
  'bridge_zigzag',
  'stepping_stones',
  'lantern_stone',
  'stone_table',
  'gate_moon',
  'gate_begonia',
  'corridor_straight',
  'corridor_corner',
  'corridor_water',
]);

export function getElementCollisionBox(el: GardenElement): {
  hx: number;
  y0: number;
  y1: number;
  hz: number;
} {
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

export function isPointInsideElement(
  px: number,
  py: number,
  pz: number,
  el: GardenElement,
  pad = 0.4,
): boolean {
  if (NON_COLLIDING_KINDS.has(el.kind)) {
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

function isSightlineBlockedByElements(
  cx: number,
  cy: number,
  cz: number,
  lx: number,
  ly: number,
  lz: number,
  isFraming: boolean,
  elements: GardenElement[],
): GardenElement | null {
  const dx = lx - cx;
  const dy = ly - cy;
  const dz = lz - cz;
  const totalDist = Math.hypot(dx, dy, dz);
  if (totalDist < 0.6) return null;
  const maxRayDist = Math.min(4.5, Math.max(0, totalDist - 0.8));
  for (let d = 0.4; d <= maxRayDist; d += 0.45) {
    const t = d / totalDist;
    const px = cx + dx * t;
    const py = cy + dy * t;
    const pz = cz + dz * t;
    const conePad = 0.22 + 0.04 * d;
    for (const el of elements) {
      if (NON_COLLIDING_KINDS.has(el.kind)) continue;
      if (isFraming) {
        if (FRAMING_APERTURE_KINDS.has(el.kind)) continue;
        if (OPEN_CORRIDOR_KINDS.has(el.kind) && py <= (el.yOffset ?? 0) + 2.55) continue;
      }
      if (isPointInsideElement(px, py, pz, el, conePad)) {
        return el;
      }
    }
  }
  return null;
}

// ============================================================================
// Deterministic Seeded PRNG & Semantic Inference Helpers
// ============================================================================

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const seededRandom = mulberry32;

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function inferKindFromStructure(kindStr: string, name: string): ElementKind {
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

export function inferFloraKind(plantName: string, fallbackIdx: number): ElementKind {
  if (plantName.includes('松') || plantName.includes('柏') || plantName.includes('杉')) return 'tree_pine';
  if (plantName.includes('柳')) return 'tree_willow';
  if (plantName.includes('枫') || plantName.includes('槭') || plantName.includes('银杏')) return 'tree_maple';
  if (plantName.includes('竹')) return 'bamboo_grove';
  if (plantName.includes('梅') || plantName.includes('樱') || plantName.includes('桃') || plantName.includes('海棠')) return 'tree_plum';
  if (plantName.includes('玉兰') || plantName.includes('广玉兰') || plantName.includes('紫藤')) return 'tree_magnolia';
  if (plantName.includes('桂') || plantName.includes('木樨')) return 'tree_osmanthus';
  if (plantName.includes('蕉')) return 'plant_banana';
  if (plantName.includes('荷') || plantName.includes('莲')) return 'lotus_pond';
  const cycle: ElementKind[] = [
    'tree_pine',
    'tree_maple',
    'bamboo_grove',
    'tree_osmanthus',
    'tree_plum',
    'tree_magnolia',
    'tree_willow',
    'plant_banana',
  ];
  return cycle[fallbackIdx % cycle.length];
}

// ============================================================================
// Blueprint Builder DSL
// ============================================================================

export interface AddElementOptions {
  name?: string;
  label?: string;
  plaqueText?: string;
  coupletUpper?: string;
  coupletLower?: string;
  hasDougong?: boolean;
  rotation?: number;
  scale?: number;
  yOffset?: number;
  roofStyle?: RoofStyle;
  timberFinish?: TimberFinish;
  latticePattern?: LatticePattern;
  rockeryType?: RockeryType;
  architecturalNote?: string;
  visualVariant?: GardenElement['visualVariant'];
}

export interface AddPerimeterWallsOptions {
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
}

export class BlueprintBuilder {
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

  getTerrainAt(x: number, z: number): TerrainCellType {
    const { row, col } = worldToGrid(x, z, this.gridSize, this.cellSize);
    return this.terrain[row]?.[col] ?? 'ground';
  }

  isWaterAt(x: number, z: number): boolean {
    return this.getTerrainAt(x, z) === 'water';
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

  add(kind: ElementKind, x: number, z: number, opts: AddElementOptions = {}): GardenElement {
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
      ...(opts.coupletUpper !== undefined ? { coupletUpper: opts.coupletUpper } : {}),
      ...(opts.coupletLower !== undefined ? { coupletLower: opts.coupletLower } : {}),
      ...(opts.hasDougong !== undefined ? { hasDougong: opts.hasDougong } : {}),
      rockeryType: opts.rockeryType ?? cat.defaultRockeryType,
      architecturalNote: opts.architecturalNote ?? cat.summary,
      structuralSpec: cat.structuralSpec,
      visualVariant: opts.visualVariant ?? cat.visualVariant,
    };
    this.elements.push(el);
    return el;
  }

  /** Builds a classical whitewashed perimeter wall around the garden, leaving optional openings */
  addPerimeterWalls(opts: AddPerimeterWallsOptions = {}) {
    const half = this.halfSpan - 1.1;
    const step = 4.55;
    const gateSide = opts.moonGateOn ?? 'south';
    const hasMoonGate =
      (gateSide === 'south' && !opts.skipSouth) ||
      (gateSide === 'north' && !opts.skipNorth) ||
      (gateSide === 'west' && !opts.skipWest) ||
      (gateSide === 'east' && !opts.skipEast);
    let count = Math.max(3, Math.round((half * 2) / step));
    if (hasMoonGate && count % 2 === 0) {
      count += 1;
    }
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

  /** Places curated four-season signature plantings from a garden dossier cleanly */
  addFromDossierFlora(
    spots: Array<[number, number]>,
    garden: GardenRecord,
    rng?: () => number,
  ) {
    const sigPlants = garden.dossier?.botany?.signaturePlants ?? [];
    const rand = rng ?? seededRandom(hashString(garden.id + garden.name));
    spots.forEach(([fx, fz], idx) => {
      const plantInfo = sigPlants[idx % Math.max(1, sigPlants.length)];
      let fKind = plantInfo ? inferFloraKind(plantInfo.name, idx) : inferFloraKind('', idx);
      if (fKind === 'lotus_pond') {
        fKind = idx % 2 === 0 ? 'tree_willow' : 'bamboo_grove';
      }
      this.add(fKind, fx, fz, {
        name: plantInfo?.name || ELEMENT_CATALOG_BY_KIND[fKind].name,
        scale: 0.96 + rand() * 0.24,
        rotation: Math.round(rand() * 360),
      });
    });
  }

  /** Merges curated dossier viewpoint copy onto guaranteed collision-free 3D camera spots without duplicating names */
  mergeCuratedViewpoints(
    garden: GardenRecord,
    templates: Array<Omit<ScenicViewpoint, 'id'>>,
  ) {
    const srcVps = garden.scenicViewpoints ?? [];
    const usedSrcIdx = new Set<number>();
    const assignedSrc: Array<ScenicViewpoint | undefined> = new Array(templates.length).fill(undefined);

    const usedNames = new Set<string>(
      this.viewpoints.map((v) => (v.name ?? '').trim()).filter(Boolean),
    );

    // Pass 1: Exact name + mode match first so bespoke templates matching a dossier viewpoint bind directly
    for (let i = 0; i < templates.length; i++) {
      const tpl = templates[i];
      const tplName = (tpl.name ?? '').trim();
      if (!tplName) continue;
      const matchIdx = srcVps.findIndex(
        (sv, idx) =>
          !usedSrcIdx.has(idx) &&
          sv.mode === tpl.mode &&
          (sv.name ?? '').trim() === tplName,
      );
      if (matchIdx !== -1) {
        assignedSrc[i] = srcVps[matchIdx];
        usedSrcIdx.add(matchIdx);
      }
    }

    // Pass 2: Assign remaining unused dossier viewpoints by mode without duplicating any existing or peer template name
    for (let i = 0; i < templates.length; i++) {
      if (assignedSrc[i]) continue;
      const tpl = templates[i];
      const matchIdx = srcVps.findIndex((sv, idx) => {
        if (usedSrcIdx.has(idx)) return false;
        if (sv.mode !== tpl.mode) return false;
        const svName = (sv.name ?? '').trim();
        if (!svName || usedNames.has(svName)) return false;
        const collidesOtherTpl = templates.some(
          (other, oi) => oi !== i && (other.name ?? '').trim() === svName,
        );
        if (collidesOtherTpl) return false;
        return true;
      });
      if (matchIdx !== -1) {
        assignedSrc[i] = srcVps[matchIdx];
        usedSrcIdx.add(matchIdx);
      }
    }

    // Pass 3: Emit merged viewpoints, enforcing strictly unique viewpoint names within the garden
    for (let i = 0; i < templates.length; i++) {
      const tpl = templates[i];
      const matched = assignedSrc[i];
      let finalName = (matched?.name || tpl.name || `观景点${this.viewpoints.length + 1}`).trim();
      if (usedNames.has(finalName)) {
        const fallbackTplName = (tpl.name ?? '').trim();
        if (fallbackTplName && !usedNames.has(fallbackTplName)) {
          finalName = fallbackTplName;
        } else {
          let suffix = 2;
          while (usedNames.has(`${finalName}·${suffix}`)) suffix++;
          finalName = `${finalName}·${suffix}`;
        }
      }
      usedNames.add(finalName);

      this.addViewpoint({
        ...tpl,
        name: finalName,
        subtitle: matched?.subtitle || tpl.subtitle,
        description: matched?.description || tpl.description,
        poeticQuote: matched?.poeticQuote || tpl.poeticQuote,
      });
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

  private isTourPointBlocked(x: number, z: number): boolean {
    const bound = this.halfSpan - 0.5;
    if (Math.abs(x) > bound || Math.abs(z) > bound) return true;
    const { row, col } = worldToGrid(x, z, this.gridSize, this.cellSize);
    const onBridge = this.elements.some(
      (e) =>
        (e.kind === 'bridge_arch' ||
          e.kind === 'bridge_zigzag' ||
          e.kind === 'corridor_water' ||
          e.kind === 'stepping_stones') &&
        Math.hypot(e.x - x, e.z - z) < 2.2,
    );
    if (this.terrain[row]?.[col] === 'water' && !onBridge) return true;
    return this.elements.some((el) => {
      if (TOUR_WALKABLE_PASSAGE_KINDS.has(el.kind)) return false;
      return isPointInsideElement(x, 1.2 + (el.yOffset ?? 0), z, el, 0.28);
    });
  }

  private findClosestDryTourPoint(
    targetX: number,
    targetZ: number,
    dryCells: Array<{ row: number; col: number; x: number; z: number; cell: TerrainCellType }>,
    minDistFrom?: [number, number],
  ): [number, number] | null {
    if (dryCells.length === 0) return null;
    const bound = this.halfSpan - 0.5;
    let best: { x: number; z: number } | null = null;
    let bestScore = Infinity;
    for (const dc of dryCells) {
      if (Math.abs(dc.x) > bound || Math.abs(dc.z) > bound) continue;
      if (minDistFrom && Math.hypot(dc.x - minDistFrom[0], dc.z - minDistFrom[1]) < 2.5) continue;
      const blocked = this.elements.some(
        (el) =>
          !TOUR_WALKABLE_PASSAGE_KINDS.has(el.kind) &&
          isPointInsideElement(dc.x, 1.2 + (el.yOffset ?? 0), dc.z, el, 0.28),
      );
      if (blocked) continue;
      const d =
        Math.hypot(dc.x - targetX, dc.z - targetZ) +
        (dc.cell === 'path' || dc.cell === 'paving' ? 0 : 1.0);
      if (d < bestScore) {
        bestScore = d;
        best = dc;
      }
    }
    if (!best) {
      // Relax element check if courtyard is ultra-dense
      for (const dc of dryCells) {
        if (Math.abs(dc.x) > bound || Math.abs(dc.z) > bound) continue;
        if (minDistFrom && Math.hypot(dc.x - minDistFrom[0], dc.z - minDistFrom[1]) < 2.0) continue;
        const d = Math.hypot(dc.x - targetX, dc.z - targetZ);
        if (d < bestScore) {
          bestScore = d;
          best = dc;
        }
      }
    }
    return best ? [Math.round(best.x * 100) / 100, Math.round(best.z * 100) / 100] : null;
  }

  /**
   * Verifies every viewpoint has an unoccluded camera position and 4.5m sightline cone:
   * - Framing viewpoints (`mode === 'framing'`) allow `gate_moon`, `gate_begonia`, `wall_lattice`
   *   (and eye-level open corridors) along the framing axis.
   * - Non-framing viewpoints nudge/elevate `cameraPos` if any solid obstacle lies within 4.5m
   *   of the `cameraPos -> lookAt` sightline.
   */
  ensureViewpointsClear() {
    const maxBound = this.halfSpan + 4.5;

    const isCameraInElement = (x: number, y: number, z: number): boolean =>
      this.elements.some((el) => isPointInsideElement(x, y, z, el, 0.42));

    const isSightlineBlocked = (
      cx: number,
      cy: number,
      cz: number,
      lx: number,
      ly: number,
      lz: number,
      isFraming: boolean,
    ): boolean => {
      const dx = lx - cx;
      const dy = ly - cy;
      const dz = lz - cz;
      const totalDist = Math.hypot(dx, dy, dz);
      if (totalDist < 0.6) return false;
      const maxRayDist = Math.min(4.5, Math.max(0, totalDist - 0.8));
      for (let d = 0.4; d <= maxRayDist; d += 0.45) {
        const t = d / totalDist;
        const px = cx + dx * t;
        const py = cy + dy * t;
        const pz = cz + dz * t;
        const conePad = 0.22 + 0.04 * d;
        for (const el of this.elements) {
          if (NON_COLLIDING_KINDS.has(el.kind)) continue;
          if (isFraming) {
            if (FRAMING_APERTURE_KINDS.has(el.kind)) continue;
            if (OPEN_CORRIDOR_KINDS.has(el.kind) && py <= (el.yOffset ?? 0) + 2.55) continue;
          }
          if (isPointInsideElement(px, py, pz, el, conePad)) {
            return true;
          }
        }
      }
      return false;
    };

    const rayPassesNearFramingAperture = (
      cx: number,
      cy: number,
      cz: number,
      lx: number,
      ly: number,
      lz: number,
    ): boolean => {
      const dx = lx - cx;
      const dy = ly - cy;
      const dz = lz - cz;
      const totalDist = Math.hypot(dx, dy, dz);
      if (totalDist < 0.6) return false;
      const maxRayDist = Math.min(6.0, totalDist - 0.4);
      for (let d = 0.4; d <= maxRayDist; d += 0.45) {
        const t = d / totalDist;
        const px = cx + dx * t;
        const py = cy + dy * t;
        const pz = cz + dz * t;
        for (const el of this.elements) {
          if (!FRAMING_APERTURE_KINDS.has(el.kind)) continue;
          if (isPointInsideElement(px, py, pz, el, 0.7)) return true;
        }
      }
      return false;
    };

    for (const vp of this.viewpoints) {
      const [origX, origY, origZ] = vp.cameraPos;
      const [lx, ly, lz] = vp.lookAt;
      const isFraming = vp.mode === 'framing';

      const groundY = sampleTerrainElevation(this.terrain, this.gridSize, this.cellSize, origX, origZ);
      const needsElevFloor = origY < Math.max(0.6, groundY + 0.55);
      const startBlocked =
        needsElevFloor ||
        isCameraInElement(origX, origY, origZ) ||
        isSightlineBlocked(origX, origY, origZ, lx, ly, lz, isFraming);

      if (!startBlocked) continue;

      const dx = lx - origX;
      const dz = lz - origZ;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const fx = dx / len;
      const fz = dz / len;
      const rx = -fz;
      const rz = fx;

      const hadAperture = isFraming && rayPassesNearFramingAperture(origX, origY, origZ, lx, ly, lz);

      const candidates: Array<[number, number, number]> = [];
      if (isFraming) {
        // Keep framing viewpoints near eye-level so they still frame through gates/windows
        const yOffsets = [0, 0.35, 0.65, -0.2];
        const steps = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5];
        const rayLen = Math.hypot(lx - origX, lz - origZ);
        for (const dyOff of yOffsets) {
          const ny = Math.max(1.25, Math.max(groundY + 0.6, origY + dyOff));
          if (dyOff !== 0) candidates.push([origX, ny, origZ]);
          for (const s of steps) {
            candidates.push([origX - fx * s, ny, origZ - fz * s]);
            candidates.push([origX + rx * s, ny, origZ + rz * s]);
            candidates.push([origX - rx * s, ny, origZ - rz * s]);
            candidates.push([origX - fx * s + rx * (s * 0.6), ny, origZ - fz * s + rz * (s * 0.6)]);
            candidates.push([origX - fx * s - rx * (s * 0.6), ny, origZ - fz * s - rz * (s * 0.6)]);
            if (s < rayLen - 1.8) {
              candidates.push([origX + fx * s, ny, origZ + fz * s]);
            }
          }
        }
      } else {
        const elevOffsets = [0, 0.8, 1.6, 2.4, 3.4, 4.6];
        const steps = [0.8, 1.6, 2.4, 3.2, 4.2, 5.4];
        for (const dyOff of elevOffsets) {
          const ny = Math.max(0.8, Math.max(groundY + 0.6, origY + dyOff));
          if (dyOff > 0) candidates.push([origX, ny, origZ]);
          for (const s of steps) {
            candidates.push([origX - fx * s, ny, origZ - fz * s]);
            candidates.push([origX + rx * s, ny, origZ + rz * s]);
            candidates.push([origX - rx * s, ny, origZ - rz * s]);
            candidates.push([origX + fx * s, ny, origZ + fz * s]);
            candidates.push([origX - fx * s + rx * 1.4, ny, origZ - fz * s + rz * 1.4]);
            candidates.push([origX - fx * s - rx * 1.4, ny, origZ - fz * s - rz * 1.4]);
            candidates.push([origX + fx * s + rx * 1.6, ny, origZ + fz * s + rz * 1.6]);
            candidates.push([origX + fx * s - rx * 1.6, ny, origZ + fz * s - rz * 1.6]);
          }
        }
      }

      let chosen: [number, number, number] | null = null;
      let bestCost = Infinity;

      for (const [nx, ny, nz] of candidates) {
        if (Math.abs(nx) > maxBound || Math.abs(nz) > maxBound) continue;
        const gY = sampleTerrainElevation(this.terrain, this.gridSize, this.cellSize, nx, nz);
        if (ny < Math.max(0.6, gY + 0.5)) continue;
        if (isCameraInElement(nx, ny, nz)) continue;
        if (isSightlineBlocked(nx, ny, nz, lx, ly, lz, isFraming)) continue;
        if (hadAperture && !rayPassesNearFramingAperture(nx, ny, nz, lx, ly, lz)) continue;

        const cost =
          Math.hypot(nx - origX, nz - origZ) + Math.abs(ny - origY) * 1.15;
        if (cost < bestCost) {
          bestCost = cost;
          chosen = [nx, ny, nz];
        }
      }

      // Two-stage fallback for framing shots if strict aperture-preserving eye-level search failed
      if (!chosen && isFraming) {
        const stageACandidates: Array<[number, number, number]> = [...candidates];
        const wideElev = [0, 0.6, 1.4, 2.4, 3.6];
        const wideSteps = [0.8, 1.6, 2.4, 3.2, 4.2, 5.4];
        for (const dyOff of wideElev) {
          const ny = Math.max(1.25, Math.max(groundY + 0.6, origY + dyOff));
          if (dyOff > 0.65) stageACandidates.push([origX, ny, origZ]);
          for (const s of wideSteps) {
            stageACandidates.push([origX - fx * s, ny, origZ - fz * s]);
            stageACandidates.push([origX + rx * s, ny, origZ + rz * s]);
            stageACandidates.push([origX - rx * s, ny, origZ - rz * s]);
            stageACandidates.push([origX + fx * s, ny, origZ + fz * s]);
            stageACandidates.push([origX - fx * s + rx * 1.6, ny, origZ - fz * s + rz * 1.6]);
            stageACandidates.push([origX - fx * s - rx * 1.6, ny, origZ - fz * s - rz * 1.6]);
            stageACandidates.push([origX + fx * s + rx * 1.8, ny, origZ + fz * s + rz * 1.8]);
            stageACandidates.push([origX + fx * s - rx * 1.8, ny, origZ + fz * s - rz * 1.8]);
          }
        }

        // Stage A: clear both camera footprint and 4.5m sightline cone
        for (const [nx, ny, nz] of stageACandidates) {
          if (Math.abs(nx) > maxBound || Math.abs(nz) > maxBound) continue;
          if (Math.hypot(nx - lx, nz - lz) < 1.2) continue;
          const gY = sampleTerrainElevation(this.terrain, this.gridSize, this.cellSize, nx, nz);
          if (ny < Math.max(0.6, gY + 0.5)) continue;
          if (isCameraInElement(nx, ny, nz)) continue;
          if (isSightlineBlocked(nx, ny, nz, lx, ly, lz, true)) continue;
          const keepsAperture = rayPassesNearFramingAperture(nx, ny, nz, lx, ly, lz);
          const cost =
            Math.hypot(nx - origX, nz - origZ) +
            Math.abs(ny - origY) * 1.35 +
            (hadAperture && !keepsAperture ? 3.5 : 0);
          if (cost < bestCost) {
            bestCost = cost;
            chosen = [nx, ny, nz];
          }
        }

        // Stage B: only if Stage A finds nothing, fall back to !isCameraInElement
        if (!chosen) {
          for (const [nx, ny, nz] of stageACandidates) {
            if (Math.abs(nx) > maxBound || Math.abs(nz) > maxBound) continue;
            const gY = sampleTerrainElevation(this.terrain, this.gridSize, this.cellSize, nx, nz);
            if (ny < Math.max(0.6, gY + 0.5)) continue;
            if (isCameraInElement(nx, ny, nz)) continue;
            const cost = Math.hypot(nx - origX, nz - origZ) + Math.abs(ny - origY) * 1.4;
            if (cost < bestCost) {
              bestCost = cost;
              chosen = [nx, ny, nz];
            }
          }
        }
      }

      if (chosen) {
        vp.cameraPos = [
          Math.round(chosen[0] * 100) / 100,
          Math.round(chosen[1] * 100) / 100,
          Math.round(chosen[2] * 100) / 100,
        ];
      }
    }
  }

  /**
   * Standard v1.0 Terrain & Grounding Normalizer:
   * - S1: Ensures water bridges (`bridge_arch`, `bridge_zigzag`, `corridor_water`) span open water
   *       under their center (`±0.9m` along bridge axis) when the garden has water (`waterCells > 8`),
   *       and anchors any dangling bridgehead landing pad (`±(span/2 + 0.5m)`) onto a compact 1-cell
   *       dry `paving` pad (preserving `subo_geometric` mirror pools and already-grounded shores).
   * - S2/S4: Ensures `hall_main` / `hall_mandarin` / `tower` entrance terraces rest on clean dry
   *       `paving` / `ground` and `gate_moon` / `gate_begonia` thresholds have walkable dry approaches.
   */
  private enforceGoldStandardTerrain(): Set<string> {
    const protectedWaterKeys = new Set<string>();
    const waterCells = countWaterCellsInTerrain(this.terrain);
    const cellKey = (r: number, c: number) => `${r},${c}`;

    // Identify non-aquatic building centers so bridge water carving never undercuts a hall center
    const solidBuildingCells = new Set<string>();
    for (const el of this.elements) {
      if (el.category === 'building' && !AQUATIC_OR_WATERSIDE_KINDS.has(el.kind)) {
        const { row, col } = worldToGrid(el.x, el.z, this.gridSize, this.cellSize);
        solidBuildingCells.add(cellKey(row, col));
      }
    }

    // 1. Bridge Water-Channel & Shore-Landing Enforcer
    const bridges = this.elements.filter((el) => BRIDGE_WATER_KINDS.has(el.kind));

    // Pass 1a: Ensure clean open water directly beneath bridge centers (±centerProbe along bridge axis)
    if (waterCells > 8) {
      for (const el of bridges) {
        const m = getBridgeMetrics(el);
        for (const offset of [-m.centerProbe, 0, m.centerProbe]) {
          const wx = el.x + m.dirX * offset;
          const wz = el.z + m.dirZ * offset;
          const { row, col } = worldToGrid(wx, wz, this.gridSize, this.cellSize);
          const key = cellKey(row, col);
          if (!solidBuildingCells.has(key)) {
            if (this.terrain[row]?.[col] !== 'water') {
              this.setCell(row, col, 'water');
            }
            protectedWaterKeys.add(key);
          }
        }
      }
    }

    // Pass 1b: Anchor any dangling bridgehead landing pad onto a compact 1-cell dry `paving` shore pad
    for (const el of bridges) {
      const m = getBridgeMetrics(el);
      if (m.isSuboGeometric) continue;

      for (const sign of [-1, 1] as const) {
        const tipX = el.x + m.dirX * sign * m.halfSpan;
        const tipZ = el.z + m.dirZ * sign * m.halfSpan;
        const padX = el.x + m.dirX * sign * m.endOffset;
        const padZ = el.z + m.dirZ * sign * m.endOffset;

        const tipCell = this.getTerrainAt(tipX, tipZ);
        const padCell = this.getTerrainAt(padX, padZ);

        // Only paint when BOTH the abutment tip and landing pad are dangling in open water
        if (tipCell === 'water' && padCell === 'water') {
          let targetX = padX;
          let targetZ = padZ;
          let grid = worldToGrid(targetX, targetZ, this.gridSize, this.cellSize);
          if (protectedWaterKeys.has(cellKey(grid.row, grid.col))) {
            targetX = el.x + m.dirX * sign * (m.endOffset + 0.65);
            targetZ = el.z + m.dirZ * sign * (m.endOffset + 0.65);
            grid = worldToGrid(targetX, targetZ, this.gridSize, this.cellSize);
          }
          if (
            !protectedWaterKeys.has(cellKey(grid.row, grid.col)) &&
            Math.abs(targetX) < this.halfSpan - 0.35 &&
            Math.abs(targetZ) < this.halfSpan - 0.35
          ) {
            this.setCell(grid.row, grid.col, 'paving');
          }
        }
      }
    }

    // 2. Courtyard Paving & Grounding Polish
    // 2a. Major hall / mandarin hall / tower center & front entrance terrace
    for (const el of this.elements) {
      if (!MAJOR_TERRACE_HALL_KINDS.has(el.kind)) continue;
      if (el.visualVariant === 'subo_geometric') continue;

      const centerGrid = worldToGrid(el.x, el.z, this.gridSize, this.cellSize);
      const centerType = this.terrain[centerGrid.row]?.[centerGrid.col];
      if (
        (centerType === 'water' || centerType === 'moss') &&
        !protectedWaterKeys.has(cellKey(centerGrid.row, centerGrid.col))
      ) {
        this.setCell(centerGrid.row, centerGrid.col, 'paving');
      }

      const sc = el.scale || 1;
      const rad = ((el.rotation || 0) * Math.PI) / 180;
      const frontDist =
        (el.kind === 'hall_mandarin' ? 2.45 : el.kind === 'tower' ? 2.05 : 2.2) * sc;
      const fx = el.x + Math.sin(rad) * frontDist;
      const fz = el.z + Math.cos(rad) * frontDist;
      if (Math.abs(fx) <= this.halfSpan - 1.1 && Math.abs(fz) <= this.halfSpan - 1.1) {
        const fGrid = worldToGrid(fx, fz, this.gridSize, this.cellSize);
        const fType = this.terrain[fGrid.row]?.[fGrid.col];
        if (
          (fType === 'water' || fType === 'moss') &&
          !protectedWaterKeys.has(cellKey(fGrid.row, fGrid.col))
        ) {
          this.setCell(fGrid.row, fGrid.col, 'paving');
        }
      }
    }

    // 2b. Moon-gate & Begonia-gate threshold walkable dry approaches on both in-bounds sides
    for (const el of this.elements) {
      if (!THRESHOLD_GATE_KINDS.has(el.kind)) continue;
      const rad = ((el.rotation || 0) * Math.PI) / 180;
      const perpX = Math.sin(rad);
      const perpZ = Math.cos(rad);
      const gateBound = this.halfSpan - 1.15;

      for (const sign of [-1, 1] as const) {
        const gx = el.x + perpX * sign * 1.35;
        const gz = el.z + perpZ * sign * 1.35;
        if (Math.abs(gx) > gateBound || Math.abs(gz) > gateBound) continue;
        const gGrid = worldToGrid(gx, gz, this.gridSize, this.cellSize);
        const gType = this.terrain[gGrid.row]?.[gGrid.col];
        if (
          (gType === 'water' || gType === 'moss' || gType === 'ground') &&
          !protectedWaterKeys.has(cellKey(gGrid.row, gGrid.col))
        ) {
          this.setCell(gGrid.row, gGrid.col, 'path');
        }
      }
    }

    return protectedWaterKeys;
  }

  /**
   * Standard v1.0 Zero Building-vs-Rockery Overlap Guard (S4):
   * Smoothly separates any large rockery (`rock_yellow_hill`, `rock_taihu_peak`, `rock_cave`)
   * that penetrates a building footprint at similar elevation (`building.yOffset < rock.yOffset + 2.4`)
   * outward to a clean dry spot verified against water, perimeter bounds, all buildings, and viewpoints.
   */
  private enforceGoldStandardRockeryClearance() {
    const buildings = this.elements.filter((el) => BUILDING_OVERLAP_KINDS.has(el.kind));
    const largeRocks = this.elements.filter(
      (el) => LARGE_ROCKERY_KINDS.has(el.kind) && el.visualVariant !== 'subo_sliced_stone',
    );
    if (buildings.length === 0 || largeRocks.length === 0) return;

    const bound = this.halfSpan - 2.1;

    const dryCells: Array<{ x: number; z: number }> = [];
    for (let r = 0; r < this.gridSize; r++) {
      for (let c = 0; c < this.gridSize; c++) {
        if (this.terrain[r]?.[c] !== 'water') {
          const w = gridToWorld(r, c, this.gridSize, this.cellSize);
          if (Math.abs(w.x) <= bound && Math.abs(w.z) <= bound) {
            dryCells.push(w);
          }
        }
      }
    }

    const overlapsAnyBuilding = (
      rock: GardenElement,
      rx: number,
      rz: number,
      ry: number,
      eps = 0.02,
    ): GardenElement | null => {
      const rRad = getRockeryFootprintRadius(rock);
      for (const b of buildings) {
        const by = b.yOffset ?? 0;
        if (by >= ry + 2.4) continue;
        const bRad = getBuildingFootprintRadius(b);
        if (Math.hypot(b.x - rx, b.z - rz) < bRad + rRad - eps) {
          return b;
        }
      }
      return null;
    };

    const blocksAnyViewpoint = (
      rock: GardenElement,
      rx: number,
      rz: number,
      ry: number,
    ): boolean => {
      if (this.viewpoints.length === 0) return false;
      const probe: GardenElement = { ...rock, x: rx, z: rz, yOffset: ry };
      for (const vp of this.viewpoints) {
        const [cx, cy, cz] = vp.cameraPos;
        const [lx, ly, lz] = vp.lookAt;
        if (isPointInsideElement(cx, cy, cz, probe, 0.45)) return true;
        if (
          isSightlineBlockedByElements(cx, cy, cz, lx, ly, lz, vp.mode === 'framing', [probe])
        ) {
          return true;
        }
      }
      return false;
    };

    const sampleRockY = (rock: GardenElement, nx: number, nz: number): number => {
      const elev = sampleTerrainElevation(this.terrain, this.gridSize, this.cellSize, nx, nz);
      const groundY = elev > 0.15 ? Math.max(0, Number(elev.toFixed(2))) : 0;
      if (this.explicitYIds.has(rock.id)) {
        return Math.max(groundY, rock.yOffset ?? 0);
      }
      return groundY;
    };

    const angleOffsetsDeg = [0, 20, -20, 40, -40, 65, -65, 95, -95, 130, -130, 180];

    for (let pass = 0; pass < 2; pass++) {
      let movedAny = false;
      for (const rock of largeRocks) {
        const blocker = overlapsAnyBuilding(rock, rock.x, rock.z, rock.yOffset ?? 0, 0.02);
        if (!blocker) continue;

        const origX = rock.x;
        const origZ = rock.z;
        const rRad = getRockeryFootprintRadius(rock);
        const bRad = getBuildingFootprintRadius(blocker);
        const baseSep = bRad + rRad + 0.18;

        let dx = origX - blocker.x;
        let dz = origZ - blocker.z;
        const dLen = Math.hypot(dx, dz);
        if (dLen < 0.08) {
          // Default outward away from garden center
          dx = blocker.x || 1;
          dz = blocker.z || -1;
        }
        const baseAngle = Math.atan2(dz, dx);

        let chosen: { x: number; z: number; y: number } | null = null;
        let bestScore = Infinity;

        // Stage 1: Smooth radial search around the overlapping building
        for (const extraR of [0, 0.5, 1.1, 1.8, 2.6]) {
          const dist = baseSep + extraR;
          for (const deg of angleOffsetsDeg) {
            const ang = baseAngle + (deg * Math.PI) / 180;
            const nx = blocker.x + Math.cos(ang) * dist;
            const nz = blocker.z + Math.sin(ang) * dist;
            if (Math.abs(nx) > bound || Math.abs(nz) > bound) continue;
            if (this.isWaterAt(nx, nz)) continue;

            const ny = sampleRockY(rock, nx, nz);
            if (overlapsAnyBuilding(rock, nx, nz, ny, 0.0)) continue;

            const vpPenalty = blocksAnyViewpoint(rock, nx, nz, ny) ? 18.0 : 0;
            const rockCrowd = largeRocks.some(
              (o) => o !== rock && Math.hypot(o.x - nx, o.z - nz) < 1.8,
            )
              ? 3.2
              : 0;
            const bridgeCrowd = this.elements.some(
              (o) =>
                (BRIDGE_WATER_KINDS.has(o.kind) || THRESHOLD_GATE_KINDS.has(o.kind)) &&
                Math.hypot(o.x - nx, o.z - nz) < 2.2,
            )
              ? 5.0
              : 0;

            const score =
              Math.hypot(nx - origX, nz - origZ) + vpPenalty + rockCrowd + bridgeCrowd;
            if (score < bestScore) {
              bestScore = score;
              chosen = { x: nx, z: nz, y: ny };
            }
          }
          if (chosen && bestScore < 12.0) break;
        }

        // Stage 2: Broad dry-cell fallback across garden if local perimeter is ultra-dense
        if (!chosen) {
          for (const dc of dryCells) {
            const ny = sampleRockY(rock, dc.x, dc.z);
            if (overlapsAnyBuilding(rock, dc.x, dc.z, ny, 0.0)) continue;
            const vpPenalty = blocksAnyViewpoint(rock, dc.x, dc.z, ny) ? 18.0 : 0;
            const score = Math.hypot(dc.x - origX, dc.z - origZ) + vpPenalty;
            if (score < bestScore) {
              bestScore = score;
              chosen = { x: dc.x, z: dc.z, y: ny };
            }
          }
        }

        if (chosen) {
          rock.x = Math.round(chosen.x * 100) / 100;
          rock.z = Math.round(chosen.z * 100) / 100;
          rock.yOffset = chosen.y;
          movedAny = true;
        }
      }
      if (!movedAny) break;
    }
  }

  /**
   * Public entrypoint to apply Standard v1.0 geometric & grounding normalization.
   * Automatically invoked during `build()` alongside `finalizePlacement()` and `ensureViewpointsClear()`.
   */
  enforceGoldStandard() {
    this.enforceGoldStandardTerrain();
    this.enforceGoldStandardRockeryClearance();
  }

  private finalizePlacement() {
    // 0. Enforce Gold-Standard terrain invariants (bridge channels/landings, hall terraces, gate approaches)
    this.enforceGoldStandardTerrain();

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
    const archBridges = this.elements.filter((e) => e.kind === 'bridge_arch');
    const solidObstacles = this.elements.filter(
      (e) =>
        e.category === 'building' ||
        e.category === 'wall' ||
        e.category === 'rockery' ||
        e.category === 'corridor',
    );

    // 1. Validate lotus ponds (must sit strictly on water cells AND stay clear of arch-bridge mirror lanes)
    for (let i = this.elements.length - 1; i >= 0; i--) {
      const el = this.elements[i];
      if (el.kind !== 'lotus_pond') continue;
      if (waterCells.length === 0) {
        this.elements.splice(i, 1);
        continue;
      }
      const { row, col } = worldToGrid(el.x, el.z, this.gridSize, this.cellSize);
      const isDry = this.terrain[row]?.[col] !== 'water';
      const blocksArchMirror =
        waterCells.length > 8 &&
        archBridges.some((br) => Math.hypot(br.x - el.x, br.z - el.z) < 2.0);

      if (isDry || blocksArchMirror) {
        let best: { row: number; col: number; x: number; z: number; interior: boolean } | null = null;
        let bestScore = Infinity;
        for (const wc of waterCells) {
          if (
            waterCells.length > 8 &&
            archBridges.some((br) => Math.hypot(br.x - wc.x, br.z - wc.z) < 2.05)
          ) {
            continue;
          }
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
        if (!best) {
          this.elements.splice(i, 1);
          continue;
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
              el.category === 'building' &&
              el.kind !== 'pavilion_hex' &&
              el.kind !== 'pavilion_square' &&
              dc.cell === 'mound'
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

    // 2.5. Enforce Zero Building-vs-Rockery Overlap Guard once elements have settled onto dry ground
    this.enforceGoldStandardRockeryClearance();

    // 3. Ensure tourPath[0] sits on a dry/walkway cell inside plot bounds (never water or inside a solid wall/building)
    //    and ensure tourPath.length >= 2.
    if (dryCells.length > 0) {
      if (this.tourPath.length === 0) {
        const start = this.findClosestDryTourPoint(0, this.halfSpan - 2.4, dryCells);
        if (start) this.tourPath.push(start);
      } else {
        const [tx, tz] = this.tourPath[0];
        if (this.isTourPointBlocked(tx, tz)) {
          const snapped = this.findClosestDryTourPoint(tx, tz, dryCells);
          if (snapped) {
            this.tourPath[0] = snapped;
          }
        }
      }
      if (this.tourPath.length === 1) {
        const p0 = this.tourPath[0];
        const second = this.findClosestDryTourPoint(0, 0, dryCells, p0);
        if (second) {
          this.tourPath.push(second);
        } else {
          this.tourPath.push([
            Math.round((-p0[0] * 0.5) * 100) / 100,
            Math.round((-p0[1] * 0.5) * 100) / 100,
          ]);
        }
      }
    }

    // 4. Verify all viewpoints have clear cameraPos and unobstructed 4.5m sightlines
    this.ensureViewpointsClear();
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
// Automatic Dossier Couplets (楹联) Attachment Helper
// ============================================================================

const COUPLET_HALL_KINDS = new Set<ElementKind>([
  'hall_main',
  'hall_mandarin',
  'study',
  'waterside_lounge',
]);

function stripCoupletPunct(s: string): string {
  return s.replace(/[\s，,；;。！？!?、·「」『』《》""'']/g, '');
}

function parseConciseCoupletPair(entry: GardenCouplet | string): [string, string] | null {
  if (typeof entry === 'string') {
    const parts = entry
      .split(/[；;，]/)
      .map((p) => stripCoupletPunct(p))
      .filter(Boolean);
    if (parts.length === 2 && parts[0].length === parts[1].length && parts[0].length >= 4 && parts[0].length <= 11) {
      return [parts[0], parts[1]];
    }
    return null;
  }

  const rawUpper = (entry.upper ?? '').trim();
  const rawLower = (entry.lower ?? '').trim();

  if (rawUpper && !rawLower) {
    const parts = rawUpper
      .split(/[；;，]/)
      .map((p) => stripCoupletPunct(p))
      .filter(Boolean);
    if (parts.length === 2 && parts[0].length === parts[1].length && parts[0].length >= 4 && parts[0].length <= 11) {
      return [parts[0], parts[1]];
    }
    return null;
  }

  const cleanU = stripCoupletPunct(rawUpper);
  const cleanL = stripCoupletPunct(rawLower);
  if (
    cleanU.length >= 4 &&
    cleanU.length <= 11 &&
    cleanU.length === cleanL.length
  ) {
    return [cleanU, cleanL];
  }

  // Extract balanced 5-11 char clauses when dossier couplets contain comma-separated multi-clauses
  const uClauses = rawUpper.split(/[，,；;？?！!。]+/).map((p) => stripCoupletPunct(p)).filter(Boolean);
  const lClauses = rawLower.split(/[，,；;？?！!。]+/).map((p) => stripCoupletPunct(p)).filter(Boolean);
  if (uClauses.length === lClauses.length && uClauses.length > 1) {
    for (let i = uClauses.length - 1; i >= 0; i--) {
      const uc = uClauses[i];
      const lc = lClauses[i];
      if (uc.length >= 5 && uc.length <= 11 && uc.length === lc.length) {
        return [uc, lc];
      }
    }
  }

  return null;
}

const COUPLET_FALLBACK_BUILDING_KINDS = new Set<ElementKind>([
  'tower',
  'pavilion_hex',
  'pavilion_square',
  'pavilion_fan',
]);

/**
 * Automatically wires authentic plaques (`dossier.literature.plaques`) and carved wooden couplets
 * (`dossier.literature.couplets`) onto eligible classical halls/studies/pavilions without overwriting
 * handcrafted inscriptions. Contemporary geometric `subo_geometric` buildings are intentionally excluded.
 */
export function attachDossierCouplets(
  bp: GardenBlueprint,
  garden: GardenRecord,
): GardenBlueprint {
  if (garden.id === 'suzhou-museum-garden') return bp;

  // 1. Non-destructive plaque enrichment for classical buildings missing plaqueText
  const dossierPlaques = garden.dossier?.literature?.plaques ?? [];
  const usedPlaques = new Set<string>(
    bp.elements.map((el) => (el.plaqueText ?? '').trim()).filter(Boolean),
  );
  for (const el of bp.elements) {
    if (el.category !== 'building' || el.visualVariant === 'subo_geometric') continue;
    if (el.plaqueText && el.plaqueText.trim().length > 0) continue;

    const matchedPlaque = dossierPlaques.find((p) => {
      const pText = (p.text ?? '').trim();
      const pLoc = (p.location ?? '').trim();
      if (!pText || usedPlaques.has(pText)) return false;
      return Boolean(el.name && el.name.length >= 2 && pLoc.includes(el.name));
    });
    if (matchedPlaque) {
      el.plaqueText = matchedPlaque.text.trim();
      usedPlaques.add(el.plaqueText);
      continue;
    }

    const catName = ELEMENT_CATALOG_BY_KIND[el.kind]?.name;
    const cleanName = (el.name ?? '').trim();
    if (cleanName && cleanName !== catName && cleanName.length >= 2 && cleanName.length <= 6) {
      el.plaqueText = cleanName;
      usedPlaques.add(cleanName);
    }
  }

  // 2. Authentic vertical carved couplets from dossier.literature.couplets
  const couplets = garden.dossier?.literature?.couplets;
  if (!Array.isArray(couplets) || couplets.length === 0) {
    return bp;
  }

  const eligibleHalls = bp.elements.filter(
    (el) => COUPLET_HALL_KINDS.has(el.kind) && el.visualVariant !== 'subo_geometric',
  );
  const eligibleFallback = bp.elements.filter(
    (el) => COUPLET_FALLBACK_BUILDING_KINDS.has(el.kind) && el.visualVariant !== 'subo_geometric',
  );
  if (eligibleHalls.length === 0 && eligibleFallback.length === 0) {
    return bp;
  }

  const usedUpperSet = new Set<string>(
    bp.elements
      .map((el) => (el.coupletUpper ? stripCoupletPunct(el.coupletUpper) : ''))
      .filter(Boolean),
  );
  let attachedCount = bp.elements.filter((el) => el.coupletUpper && el.coupletLower).length;

  const parsedEntries: Array<{ upper: string; lower: string; location: string }> = [];
  for (const c of couplets) {
    const pair = parseConciseCoupletPair(c as GardenCouplet | string);
    if (!pair) continue;
    const loc = typeof c === 'string' ? '' : (c.location ?? '').trim();
    if (!usedUpperSet.has(pair[0])) {
      parsedEntries.push({ upper: pair[0], lower: pair[1], location: loc });
    }
  }

  if (parsedEntries.length === 0) {
    return bp;
  }

  // Pass 2a: Location-matched couplet assignment onto eligible halls/studies/lounges
  for (let i = parsedEntries.length - 1; i >= 0; i--) {
    const entry = parsedEntries[i];
    if (!entry.location) continue;
    const match = eligibleHalls.find(
      (el) =>
        !(el.coupletUpper && el.coupletLower) &&
        ((el.name && el.name.length >= 2 && entry.location.includes(el.name)) ||
          (el.plaqueText && el.plaqueText.length >= 2 && entry.location.includes(el.plaqueText))),
    );
    if (match) {
      match.coupletUpper = entry.upper;
      match.coupletLower = entry.lower;
      usedUpperSet.add(entry.upper);
      attachedCount++;
      parsedEntries.splice(i, 1);
    }
  }

  // Pass 2b: Ensure every classical garden gets at least 1 primary dossier couplet (and up to 2 when multiple
  // distinct dossier couplets & halls exist, keeping locked benchmark 拙政园 untouched)
  const targetMax = garden.id === 'zhuozhengyuan' ? Math.max(1, attachedCount) : Math.min(2, eligibleHalls.length || 1);
  const candidates = eligibleHalls.length > 0 ? eligibleHalls : eligibleFallback;

  for (const entry of parsedEntries) {
    if (attachedCount >= targetMax) break;
    const slot = candidates.find((el) => !(el.coupletUpper && el.coupletLower));
    if (!slot) break;
    slot.coupletUpper = entry.upper;
    slot.coupletLower = entry.lower;
    usedUpperSet.add(entry.upper);
    attachedCount++;
  }

  return bp;
}

// ============================================================================
// Suzhou Classical Garden 3D Craft Standard v1.1 Compliance Auditor
// ============================================================================

export interface StandardAuditReport {
  gardenId: string;
  gardenName: string;
  standardVersion: string;
  dryLotusCount: number;
  dryElementInWaterCount: number;
  buildingRockCollisions: number;
  bridgeWaterSpanIssues: number;
  bridgeFloatingEndIssues: number;
  occludedViewpoints: number;
  vp1WallBlockedIssues: number;
  duplicateViewpoints: number;
  badTourStart: boolean;
  viewpointCount: number;
  elementCount: number;
  buildingCount: number;
  floraCount: number;
  plaqueCoverage: number;
  coupletCount: number;
  passed: boolean;
  issues: string[];
}

/**
 * Audits any `GardenBlueprint` programmatically against all quantitative invariants of
 * 《苏州园林 3D 高保真营造工作规范与验收标准 v1.1》 (S1–S8).
 */
export function auditGardenAgainstStandard(bp: GardenBlueprint): StandardAuditReport {
  const issues: string[] = [];
  const halfSpan = (bp.gridSize * bp.cellSize) / 2;
  const waterCells = countWaterCellsInTerrain(bp.terrain);

  const getCell = (x: number, z: number): TerrainCellType => {
    const { row, col } = worldToGrid(x, z, bp.gridSize, bp.cellSize);
    return bp.terrain[row]?.[col] ?? 'ground';
  };

  let dryLotusCount = 0;
  let dryElementInWaterCount = 0;
  let buildingRockCollisions = 0;
  let bridgeWaterSpanIssues = 0;
  let bridgeFloatingEndIssues = 0;
  let occludedViewpoints = 0;
  let vp1WallBlockedIssues = 0;
  let duplicateViewpoints = 0;

  // S4: Aquatic vs Dry Medium Consistency
  for (const el of bp.elements) {
    const cell = getCell(el.x, el.z);
    if (el.kind === 'lotus_pond' && cell !== 'water') {
      dryLotusCount++;
      issues.push(`[S4] 荷花池 ${el.name}(${el.id}) 落在陆地格子(${cell})`);
    }
    if (!AQUATIC_OR_WATERSIDE_KINDS.has(el.kind) && cell === 'water') {
      dryElementInWaterCount++;
      issues.push(`[S4] 非亲水构件 ${el.name}(${el.kind}) 误入水域`);
    }
  }

  // S1: Bridge Water-Channel, Arch Mirror Reflection Lane & Dual-Shore Grounding
  const lotusList = bp.elements.filter((e) => e.kind === 'lotus_pond');
  for (const el of bp.elements) {
    if (!BRIDGE_WATER_KINDS.has(el.kind)) continue;
    const m = getBridgeMetrics(el);

    if (waterCells > 8) {
      const centerCells = [-m.centerProbe, 0, m.centerProbe].map((off) =>
        getCell(el.x + m.dirX * off, el.z + m.dirZ * off),
      );
      if (centerCells.some((c) => c !== 'water')) {
        bridgeWaterSpanIssues++;
        issues.push(`[S1] 桥梁/水廊 ${el.name}(${el.kind}) 桥心未跨清水(${centerCells.join('/')})`);
      }

      if (el.kind === 'bridge_arch') {
        const mirrorBlocker = lotusList.find(
          (l) => Math.hypot(l.x - el.x, l.z - el.z) < 2.0,
        );
        if (mirrorBlocker) {
          bridgeWaterSpanIssues++;
          issues.push(`[S1] 拱桥 ${el.name} 桥洞满月倒影区 2.0m 内存在荷花池遮挡`);
        }
      }
    }

    if (!m.isSuboGeometric) {
      for (const sign of [-1, 1] as const) {
        const tipCell = getCell(el.x + m.dirX * sign * m.halfSpan, el.z + m.dirZ * sign * m.halfSpan);
        const padCell = getCell(el.x + m.dirX * sign * m.endOffset, el.z + m.dirZ * sign * m.endOffset);
        if (tipCell === 'water' && padCell === 'water') {
          bridgeFloatingEndIssues++;
          issues.push(
            `[S1] 桥梁/水廊 ${el.name}(${el.kind}) ${sign < 0 ? '负端' : '正端'}桥台悬空落水`,
          );
        }
      }
    }
  }

  // S4: Zero Building-vs-Rockery Overlap
  const buildings = bp.elements.filter((e) => BUILDING_OVERLAP_KINDS.has(e.kind));
  const largeRocks = bp.elements.filter(
    (e) => LARGE_ROCKERY_KINDS.has(e.kind) && e.visualVariant !== 'subo_sliced_stone',
  );
  for (const b of buildings) {
    const by = b.yOffset ?? 0;
    const bRad = getBuildingFootprintRadius(b);
    for (const r of largeRocks) {
      const ry = r.yOffset ?? 0;
      if (by >= ry + 2.4) continue;
      const rRad = getRockeryFootprintRadius(r);
      const dist = Math.hypot(b.x - r.x, b.z - r.z);
      if (dist < bRad + rRad - 0.02) {
        buildingRockCollisions++;
        issues.push(
          `[S4] 建筑 ${b.name}(${b.kind}) 与假山 ${r.name}(${r.kind}) 穿模(距${dist.toFixed(2)}m < ${(bRad + rRad).toFixed(2)}m)`,
        );
      }
    }
  }

  // S5: Viewpoint Clearance & Minimum Curated Count
  for (const vp of bp.viewpoints) {
    const [cx, cy, cz] = vp.cameraPos;
    const [lx, ly, lz] = vp.lookAt;
    const gY = sampleTerrainElevation(bp.terrain, bp.gridSize, bp.cellSize, cx, cz);
    if (cy < Math.max(0.55, gY + 0.45)) {
      occludedViewpoints++;
      issues.push(`[S5] 机位「${vp.name}」相机高度低于地形面`);
      continue;
    }
    const camHit = bp.elements.find((el) => isPointInsideElement(cx, cy, cz, el, 0.35));
    if (camHit) {
      occludedViewpoints++;
      issues.push(`[S5] 机位「${vp.name}」相机嵌入构件 ${camHit.name}`);
      continue;
    }
    const rayHit = isSightlineBlockedByElements(
      cx,
      cy,
      cz,
      lx,
      ly,
      lz,
      vp.mode === 'framing',
      bp.elements,
    );
    if (rayHit) {
      occludedViewpoints++;
      issues.push(`[S5] 机位「${vp.name}」前向 4.5m 视线被 ${rayHit.name} 遮挡`);
    }
  }

  // S5 (v1.1): Default Opening Viewpoint (VP1) Anti-Wall-Block & Anti-Framing Guard
  if (bp.viewpoints.length > 0) {
    const vp1 = bp.viewpoints[0];
    if (vp1.mode === 'framing') {
      vp1WallBlockedIssues++;
      issues.push(
        `[S5] 默认首机位 VP1「${vp1.name}」禁止设为 framing 洞门框景模式（应保留为 VP2–VP4）`,
      );
    }

    const [cx, cy, cz] = vp1.cameraPos;
    const [lx, ly, lz] = vp1.lookAt;
    const dx = lx - cx;
    const dy = ly - cy;
    const dz = lz - cz;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist > 0.6) {
      const ux = dx / horizDist;
      const uz = dz / horizDist;
      const maxCheckDist = Math.min(8.5, 0.72 * horizDist);
      const wallAndGateEls = bp.elements.filter(
        (el) => VP1_WALL_OR_GATE_KINDS.has(el.kind) || el.visualVariant === 'cloud_wall',
      );
      const rayAnglesRad = [(-16 * Math.PI) / 180, 0, (16 * Math.PI) / 180];
      let blockedRays = 0;
      const blockerNames = new Set<string>();

      for (const ang of rayAnglesRad) {
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const rx = ux * cosA - uz * sinA;
        const rz = ux * sinA + uz * cosA;

        let rayHitEl: GardenElement | null = null;
        for (let d = 0.45; d <= maxCheckDist; d += 0.35) {
          const px = cx + rx * d;
          const pz = cz + rz * d;
          const py = cy + (dy / horizDist) * d;
          for (const el of wallAndGateEls) {
            if (isPointInsideElement(px, py, pz, el, 0.12)) {
              rayHitEl = el;
              break;
            }
          }
          if (rayHitEl) break;
        }
        if (rayHitEl) {
          blockedRays++;
          blockerNames.add(rayHitEl.name || rayHitEl.kind);
        }
      }

      if (blockedRays >= 2) {
        vp1WallBlockedIssues++;
        issues.push(
          `[S5] 默认首机位 VP1「${vp1.name}」前向 ${maxCheckDist.toFixed(1)}m 扇区（${blockedRays}/3 射线）被墙体/洞门 ${Array.from(blockerNames).join('、')} 遮挡`,
        );
      }
    }
  }

  const viewpointCount = bp.viewpoints.length;
  if (viewpointCount < 3) {
    issues.push(`[S5] 经典机位数量不足(${viewpointCount} < 3)`);
  }

  const seenViewpointNames = new Set<string>();
  for (const vp of bp.viewpoints) {
    const vpName = (vp.name ?? '').trim();
    if (!vpName) continue;
    if (seenViewpointNames.has(vpName)) {
      duplicateViewpoints++;
      issues.push(`[S5] 经典机位名称重复：「${vpName}」`);
    } else {
      seenViewpointNames.add(vpName);
    }
  }

  // S4: Walkable Tour Start
  let badTourStart = false;
  if (bp.tourPath.length < 2) {
    badTourStart = true;
    issues.push('[S4] 游览路径节点不足 2 个');
  } else {
    const [tx, tz] = bp.tourPath[0];
    const tourBound = halfSpan - 0.5;
    const outOfBounds = Math.abs(tx) > tourBound || Math.abs(tz) > tourBound;
    const onBridge = bp.elements.some(
      (e) =>
        (e.kind === 'bridge_arch' ||
          e.kind === 'bridge_zigzag' ||
          e.kind === 'corridor_water' ||
          e.kind === 'stepping_stones') &&
        Math.hypot(e.x - tx, e.z - tz) < 2.2,
    );
    const inWater = getCell(tx, tz) === 'water' && !onBridge;
    const inSolid = bp.elements.some(
      (el) =>
        !TOUR_WALKABLE_PASSAGE_KINDS.has(el.kind) &&
        isPointInsideElement(tx, 1.2 + (el.yOffset ?? 0), tz, el, 0.28),
    );
    if (outOfBounds || inWater || inSolid) {
      badTourStart = true;
      issues.push('[S4] 游览起点 tourPath[0] 位于水域、越界或实体构件内部');
    }
  }

  // S7: Cultural Integrity, Architecture & Flora Completeness
  const elementCount = bp.elements.length;
  const allBuildings = bp.elements.filter((e) => e.category === 'building');
  const buildingCount = allBuildings.length;
  const floraCount = bp.elements.filter((e) => e.category === 'flora').length;

  const classicalBuildings = allBuildings.filter((e) => e.visualVariant !== 'subo_geometric');
  const isContemporarySuboOnly = allBuildings.length > 0 && classicalBuildings.length === 0;
  const classicalWithPlaque = classicalBuildings.filter(
    (e) => Boolean(e.plaqueText && e.plaqueText.trim().length > 0),
  ).length;
  const plaqueCoverage = isContemporarySuboOnly
    ? 1
    : classicalBuildings.length > 0
      ? Number((classicalWithPlaque / classicalBuildings.length).toFixed(3))
      : 0;
  const coupletCount = bp.elements.filter((e) => Boolean(e.coupletUpper && e.coupletLower)).length;

  if (buildingCount < 2) {
    issues.push(`[S3] 园林主体建筑数量不足(${buildingCount} < 2)`);
  }
  if (floraCount < 4) {
    issues.push(`[S7] 花木植物配置数量不足(${floraCount} < 4)`);
  }
  if (!isContemporarySuboOnly && plaqueCoverage < 0.5) {
    issues.push(`[S7] 古建匾额覆盖率偏低(${(plaqueCoverage * 100).toFixed(1)}% < 50%)`);
  }
  if (!isContemporarySuboOnly && coupletCount < 1) {
    issues.push('[S7] 古典园林缺少楹联题刻');
  }

  return {
    gardenId: bp.gardenId ?? bp.id,
    gardenName: bp.name,
    standardVersion: GOLD_STANDARD_VERSION,
    dryLotusCount,
    dryElementInWaterCount,
    buildingRockCollisions,
    bridgeWaterSpanIssues,
    bridgeFloatingEndIssues,
    occludedViewpoints,
    vp1WallBlockedIssues,
    duplicateViewpoints,
    badTourStart,
    viewpointCount,
    elementCount,
    buildingCount,
    floraCount,
    plaqueCoverage,
    coupletCount,
    passed: issues.length === 0,
    issues,
  };
}
