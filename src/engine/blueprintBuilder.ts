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

  /** Merges curated dossier viewpoint copy onto guaranteed collision-free 3D camera spots */
  mergeCuratedViewpoints(
    garden: GardenRecord,
    templates: Array<Omit<ScenicViewpoint, 'id'>>,
  ) {
    const srcVps = garden.scenicViewpoints ?? [];
    const srcFraming = srcVps.find((v) => v.mode === 'framing');
    const srcNonFraming = srcVps.filter((v) => v.mode !== 'framing');
    let nonFramingIdx = 0;
    for (const tpl of templates) {
      const matched =
        tpl.mode === 'framing' ? srcFraming : srcNonFraming[nonFramingIdx++];
      this.addViewpoint({
        ...tpl,
        name: matched?.name || tpl.name,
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

/**
 * Automatically wires `garden.dossier.literature.couplets[0]` (or the first balanced 4–11 char pair)
 * onto the blueprint's first major hall if it does not already carry explicit couplets.
 * Contemporary geometric `subo_geometric` halls are intentionally excluded.
 */
export function attachDossierCouplets(
  bp: GardenBlueprint,
  garden: GardenRecord,
): GardenBlueprint {
  if (garden.id === 'suzhou-museum-garden') return bp;

  const firstHall = bp.elements.find(
    (el) => COUPLET_HALL_KINDS.has(el.kind) && el.visualVariant !== 'subo_geometric',
  );
  if (!firstHall || (firstHall.coupletUpper && firstHall.coupletLower)) {
    return bp;
  }

  const couplets = garden.dossier?.literature?.couplets;
  if (!Array.isArray(couplets) || couplets.length === 0) {
    return bp;
  }

  for (const c of couplets) {
    const pair = parseConciseCoupletPair(c as GardenCouplet | string);
    if (pair) {
      firstHall.coupletUpper = pair[0];
      firstHall.coupletLower = pair[1];
      break;
    }
  }

  return bp;
}
