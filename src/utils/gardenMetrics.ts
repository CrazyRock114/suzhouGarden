/**
 * Classical Suzhou Garden Architectural & 《园冶》 Aesthetics Evaluation Engine.
 * Evaluates spatial balance, water/architecture/greenery ratios, rockery craft,
 * sightline & framing richness, four-season botanical diversity, and dynamically
 * infers 3D sightlines, tour path, and viewpoints for DIY / renovated gardens.
 */

import type {
  ElementKind,
  GardenBlueprint,
  GardenDesignMetrics,
  GardenElement,
  GardenMetricGrade,
  SightlineVector,
  TerrainCellType,
} from '../types/blueprint';
import type { ScenicViewpoint } from '../types/garden';

/** Approximate cell-area footprint weight for each classical module (at scale = 1). */
const ELEMENT_FOOTPRINT_CELLS: Record<ElementKind, number> = {
  hall_main: 12,
  hall_mandarin: 14,
  study: 8,
  pavilion_hex: 4.5,
  pavilion_square: 4.5,
  pavilion_fan: 4,
  pavilion_half: 3.5,
  tower: 10,
  waterside_lounge: 7.5,
  stone_boat: 9,
  corridor_straight: 3,
  corridor_corner: 3.2,
  corridor_water: 3.5,
  bridge_zigzag: 3.2,
  bridge_arch: 3,
  stepping_stones: 1.5,
  wall_white: 1.4,
  gate_moon: 1.8,
  gate_begonia: 1.8,
  wall_lattice: 1.6,
  rock_taihu_peak: 3.5,
  rock_yellow_hill: 7,
  rock_cave: 6.5,
  rock_scatter: 2,
  tree_pine: 5,
  tree_willow: 5.5,
  tree_maple: 5,
  bamboo_grove: 4.5,
  tree_plum: 4,
  tree_magnolia: 4.5,
  tree_osmanthus: 4.5,
  plant_banana: 2.5,
  lotus_pond: 4,
  lantern_stone: 0.6,
  stone_table: 1.2,
};

const BUILDING_KINDS = new Set<ElementKind>([
  'hall_main',
  'hall_mandarin',
  'study',
  'pavilion_hex',
  'pavilion_square',
  'pavilion_fan',
  'pavilion_half',
  'tower',
  'waterside_lounge',
  'stone_boat',
]);

const BUILT_STRUCTURE_CATEGORIES = new Set([
  'building',
  'corridor',
  'wall',
  'bridge',
]);

const FRAMING_GATE_KINDS = new Set<ElementKind>([
  'gate_moon',
  'gate_begonia',
]);

const LATTICE_KINDS = new Set<ElementKind>(['wall_lattice']);

const PASSAGE_KINDS = new Set<ElementKind>([
  'corridor_straight',
  'corridor_corner',
  'corridor_water',
  'bridge_zigzag',
  'bridge_arch',
  'stepping_stones',
]);

const FOCAL_SCENIC_KINDS = new Set<ElementKind>([
  'hall_main',
  'hall_mandarin',
  'tower',
  'pavilion_hex',
  'pavilion_square',
  'pavilion_fan',
  'waterside_lounge',
  'stone_boat',
  'rock_taihu_peak',
  'rock_yellow_hill',
  'rock_cave',
  'lotus_pond',
]);

const FLORA_SEASON_MAP: Record<
  string,
  Array<'spring' | 'summer' | 'autumn' | 'winter'>
> = {
  tree_magnolia: ['spring'],
  tree_willow: ['spring', 'summer'],
  tree_plum: ['winter', 'spring'],
  bamboo_grove: ['spring', 'summer', 'winter'],
  lotus_pond: ['summer'],
  plant_banana: ['summer'],
  tree_maple: ['autumn'],
  tree_osmanthus: ['autumn'],
  tree_pine: ['winter', 'autumn'],
};

const TALL_SILHOUETTE_KINDS = new Set<ElementKind>([
  'tower',
  'hall_main',
  'hall_mandarin',
  'pavilion_hex',
  'rock_taihu_peak',
  'rock_yellow_hill',
  'tree_pine',
]);

const LOW_SILHOUETTE_KINDS = new Set<ElementKind>([
  'waterside_lounge',
  'stone_boat',
  'corridor_water',
  'corridor_straight',
  'bridge_zigzag',
  'stepping_stones',
  'lotus_pond',
  'rock_scatter',
]);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Scores a metric relative to a classical sweet-spot band [idealMin, idealMax].
 */
function scoreBand(
  value: number,
  idealMin: number,
  idealMax: number,
  lowPenaltySpan: number,
  highPenaltySpan: number,
): number {
  if (value >= idealMin && value <= idealMax) {
    // Center of ideal band yields 96-100; edges yield 86
    const center = (idealMin + idealMax) / 2;
    const halfSpan = Math.max(1, (idealMax - idealMin) / 2);
    const distNorm = Math.abs(value - center) / halfSpan;
    return Math.round(100 - distNorm * 12);
  }
  if (value < idealMin) {
    const deficit = idealMin - value;
    return Math.round(clamp(86 - (deficit / lowPenaltySpan) * 72, 12, 85));
  }
  const excess = value - idealMax;
  return Math.round(clamp(86 - (excess / highPenaltySpan) * 70, 18, 85));
}

function statusForScore(score: number): 'optimal' | 'good' | 'improve' {
  if (score >= 80) return 'optimal';
  if (score >= 58) return 'good';
  return 'improve';
}

function gridToWorld(
  row: number,
  col: number,
  gridSize: number,
  cellSize: number,
): [number, number] {
  const half = (gridSize * cellSize) / 2;
  return [
    (col + 0.5) * cellSize - half,
    (row + 0.5) * cellSize - half,
  ];
}

function worldToGrid(
  x: number,
  z: number,
  gridSize: number,
  cellSize: number,
): { row: number; col: number } {
  const half = (gridSize * cellSize) / 2;
  const col = clamp(Math.floor((x + half) / cellSize), 0, gridSize - 1);
  const row = clamp(Math.floor((z + half) / cellSize), 0, gridSize - 1);
  return { row, col };
}

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

/** Checks whether the line segment between two world coordinates crosses water cells. */
function segmentCrossesWater(
  blueprint: GardenBlueprint,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  const steps = 10;
  let waterHits = 0;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    const { row, col } = worldToGrid(x, z, blueprint.gridSize, blueprint.cellSize);
    if (blueprint.terrain[row]?.[col] === 'water') {
      waterHits++;
    }
  }
  return waterHits >= 2;
}

/** Finds minimum world-space distance from (x, z) to any cell of a given TerrainCellType. */
function nearestTerrainCellDistance(
  blueprint: GardenBlueprint,
  x: number,
  z: number,
  target: TerrainCellType,
): number {
  const { gridSize, cellSize, terrain } = blueprint;
  let minDist = Infinity;
  for (let r = 0; r < gridSize; r++) {
    const row = terrain[r];
    if (!row) continue;
    for (let c = 0; c < gridSize; c++) {
      if (row[c] === target) {
        const [wx, wz] = gridToWorld(r, c, gridSize, cellSize);
        const d = dist2D(x, z, wx, wz);
        if (d < minDist) minDist = d;
      }
    }
  }
  return minDist;
}

/**
 * Dynamically infers classical Suzhou sightline vectors (框景/漏景/对景/夹景/借景)
 * from placed gates, lattice walls, halls, pavilions, corridors, bridges, and rockeries.
 */
export function inferDynamicSightlines(
  blueprint: GardenBlueprint,
): SightlineVector[] {
  const results: SightlineVector[] = [];
  const elements = blueprint.elements;
  if (elements.length < 2) return results;

  const gates = elements.filter((el) => FRAMING_GATE_KINDS.has(el.kind));
  const lattices = elements.filter((el) => LATTICE_KINDS.has(el.kind));
  const buildings = elements.filter((el) => BUILDING_KINDS.has(el.kind));
  const focalTargets = elements.filter((el) => FOCAL_SCENIC_KINDS.has(el.kind));
  const passages = elements.filter((el) => PASSAGE_KINDS.has(el.kind));
  const rockeries = elements.filter((el) => el.category === 'rockery');
  const floras = elements.filter((el) => el.category === 'flora');

  const usedPairKeys = new Set<string>();
  const addUnique = (vec: SightlineVector, key: string) => {
    if (usedPairKeys.has(key) || results.length >= 6) return;
    usedPairKeys.add(key);
    results.push(vec);
  };

  // 1. 框景 (Framing through Moon Gate / Begonia Gate)
  for (const gate of gates) {
    if (results.length >= 2) break;
    let bestTarget: GardenElement | null = null;
    let bestScore = -Infinity;
    const gateRad = (gate.rotation * Math.PI) / 180;
    const nx = Math.sin(gateRad);
    const nz = Math.cos(gateRad);

    for (const target of focalTargets) {
      if (target.id === gate.id) continue;
      const d = dist2D(gate.x, gate.z, target.x, target.z);
      if (d < 3.5 || d > blueprint.gridSize * blueprint.cellSize * 0.85) continue;
      const vx = (target.x - gate.x) / d;
      const vz = (target.z - gate.z) / d;
      const alignment = Math.abs(vx * nx + vz * nz);
      const priority =
        target.kind === 'rock_taihu_peak' ||
        target.kind === 'pavilion_hex' ||
        target.kind === 'hall_main'
          ? 1.25
          : 1;
      const score = alignment * 3.0 * priority - Math.abs(d - 14) * 0.04;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = target;
      }
    }

    if (bestTarget) {
      const dx = bestTarget.x - gate.x;
      const dz = bestTarget.z - gate.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const ux = dx / len;
      const uz = dz / len;
      const fromX = gate.x - ux * 3.2;
      const fromZ = gate.z - uz * 3.2;
      const gateTitle = gate.plaqueText || gate.label || gate.name;
      const targetTitle = bestTarget.plaqueText || bestTarget.label || bestTarget.name;
      addUnique(
        {
          id: `sl-frame-${gate.id}-${bestTarget.id}`,
          label: `${gateTitle}框「${targetTitle}」`,
          technique: '框景',
          from: [round1(fromX), 1.65, round1(fromZ)],
          to: [round1(bestTarget.x), 2.2 + (bestTarget.yOffset ?? 0), round1(bestTarget.z)],
          description: `透过${gateTitle}圆廓取景，将${targetTitle}纳于画框之中，步移景换。`,
        },
        `${gate.id}->${bestTarget.id}`,
      );
    }
  }

  // 2. 漏景 (Leaked View through Lattice Window)
  for (const wall of lattices) {
    if (results.length >= 3) break;
    const candidates = [...rockeries, ...floras, ...buildings].filter(
      (el) => el.id !== wall.id,
    );
    let best: GardenElement | null = null;
    let bestDist = Infinity;
    for (const c of candidates) {
      const d = dist2D(wall.x, wall.z, c.x, c.z);
      if (d >= 2.5 && d <= 16 && d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    if (best) {
      const dx = best.x - wall.x;
      const dz = best.z - wall.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const ux = dx / len;
      const uz = dz / len;
      const wallTitle = wall.label || wall.name;
      const targetTitle = best.plaqueText || best.label || best.name;
      addUnique(
        {
          id: `sl-leak-${wall.id}-${best.id}`,
          label: `${wallTitle}透「${targetTitle}」`,
          technique: '漏景',
          from: [round1(wall.x - ux * 2.5), 1.55, round1(wall.z - uz * 2.5)],
          to: [round1(best.x), 1.8 + (best.yOffset ?? 0), round1(best.z)],
          description: `隔粉墙花窗隐约窥见${targetTitle}，实中有虚，深得隔而不绝之妙。`,
        },
        `${wall.id}->${best.id}`,
      );
    }
  }

  // 3. 对景 (Opposite Architectural / Rockery View across water or courtyard)
  let bestOpposite: {
    a: GardenElement;
    b: GardenElement;
    crossesWater: boolean;
    score: number;
  } | null = null;
  const majors = [...buildings, ...rockeries];
  for (let i = 0; i < majors.length; i++) {
    for (let j = i + 1; j < majors.length; j++) {
      const a = majors[i];
      const b = majors[j];
      const d = dist2D(a.x, a.z, b.x, b.z);
      if (d < 7 || d > blueprint.gridSize * blueprint.cellSize * 0.85) continue;
      const crossesWater = segmentCrossesWater(blueprint, a.x, a.z, b.x, b.z);
      const isHallPair =
        (BUILDING_KINDS.has(a.kind) && BUILDING_KINDS.has(b.kind)) ||
        (BUILDING_KINDS.has(a.kind) && b.category === 'rockery') ||
        (BUILDING_KINDS.has(b.kind) && a.category === 'rockery');
      if (!isHallPair) continue;
      const score = (crossesWater ? 35 : 0) + Math.min(25, d);
      if (!bestOpposite || score > bestOpposite.score) {
        bestOpposite = { a, b, crossesWater, score };
      }
    }
  }
  if (bestOpposite) {
    const { a, b, crossesWater } = bestOpposite;
    const aTitle = a.plaqueText || a.label || a.name;
    const bTitle = b.plaqueText || b.label || b.name;
    addUnique(
      {
        id: `sl-opp-${a.id}-${b.id}`,
        label: `${aTitle}遥对「${bTitle}」`,
        technique: '对景',
        from: [round1(a.x), 2.1 + (a.yOffset ?? 0), round1(a.z)],
        to: [round1(b.x), 2.3 + (b.yOffset ?? 0), round1(b.z)],
        description: crossesWater
          ? `${aTitle}与${bTitle}隔池相望，倒影入水，构成全园核心主对景轴线。`
          : `${aTitle}与${bTitle}南北呼应，主客相顾，奠定庭院空间秩序。`,
      },
      `opp-${a.id}-${b.id}`,
    );
  }

  // 4. 夹景 (Corridor / Bridge guiding sightline to a pavilion or peak)
  for (const passage of passages) {
    if (results.length >= 5) break;
    let bestTarget: GardenElement | null = null;
    let bestDist = Infinity;
    for (const target of [...buildings, ...rockeries]) {
      const d = dist2D(passage.x, passage.z, target.x, target.z);
      if (d >= 5 && d <= 20 && d < bestDist) {
        bestDist = d;
        bestTarget = target;
      }
    }
    if (bestTarget) {
      const pTitle = passage.label || passage.name;
      const tTitle = bestTarget.plaqueText || bestTarget.label || bestTarget.name;
      addUnique(
        {
          id: `sl-flank-${passage.id}-${bestTarget.id}`,
          label: `${pTitle}引向「${tTitle}」`,
          technique: '夹景',
          from: [round1(passage.x), 1.65 + (passage.yOffset ?? 0), round1(passage.z)],
          to: [round1(bestTarget.x), 2.2 + (bestTarget.yOffset ?? 0), round1(bestTarget.z)],
          description: `沿${pTitle}曲折前行，两侧景物收束视线，直指前方${tTitle}。`,
        },
        `flank-${passage.id}-${bestTarget.id}`,
      );
      break;
    }
  }

  // 5. 借景 (Elevated Tower or Hilltop Pavilion commanding panoramic vista)
  const elevated = elements.find(
    (el) =>
      el.kind === 'tower' ||
      ((el.kind === 'pavilion_hex' || el.kind === 'pavilion_square') &&
        (el.yOffset ?? 0) >= 0.4),
  );
  if (elevated && results.length < 6) {
    const distant = focalTargets
      .filter((t) => t.id !== elevated.id)
      .sort(
        (a, b) =>
          dist2D(elevated.x, elevated.z, b.x, b.z) -
          dist2D(elevated.x, elevated.z, a.x, a.z),
      )[0];
    if (distant) {
      const eTitle = elevated.plaqueText || elevated.label || elevated.name;
      const dTitle = distant.plaqueText || distant.label || distant.name;
      addUnique(
        {
          id: `sl-borrow-${elevated.id}-${distant.id}`,
          label: `${eTitle}登高远眺`,
          technique: '借景',
          from: [round1(elevated.x), 4.2 + (elevated.yOffset ?? 0), round1(elevated.z)],
          to: [round1(distant.x), 2.0 + (distant.yOffset ?? 0), round1(distant.z)],
          description: `登临${eTitle}纵目远望，兼收${dTitle}与园外云影天光，拓展空间境界。`,
        },
        `borrow-${elevated.id}-${distant.id}`,
      );
    }
  }

  return results;
}

/**
 * Generates sensible scenic viewpoints (including framing vantage through moon gates/lattice)
 * for any user-created or renovated blueprint so "Walk Inside!" & "Framing" modes shine.
 */
export function inferDynamicViewpoints(
  blueprint: GardenBlueprint,
  sightlines?: SightlineVector[],
): ScenicViewpoint[] {
  const halfExtent = (blueprint.gridSize * blueprint.cellSize) / 2;
  const activeSightlines = sightlines ?? inferDynamicSightlines(blueprint);
  const viewpoints: ScenicViewpoint[] = [];

  // 1. Panoramic entrance / overview vantage
  viewpoints.push({
    id: `${blueprint.id}-vp-overview`,
    name: '入园全景',
    subtitle: '步入画境 · 全局揽胜',
    description: `立于${blueprint.name}南隅望向园心山水亭榭，纵览粉墙黛瓦与水波映影。`,
    poeticQuote: '虽由人作，宛自天开。',
    cameraPos: [round1(halfExtent * 0.48), 5.2, round1(halfExtent * 0.72)],
    lookAt: [0, 1.5, 0],
    mode: 'viewpoint',
  });

  // 2. Framing viewpoint from inferred 框景/漏景 sightline (or moon gate)
  const framingSightline = activeSightlines.find(
    (sl) => sl.technique === '框景' || sl.technique === '漏景',
  );
  if (framingSightline) {
    viewpoints.push({
      id: `${blueprint.id}-vp-framing`,
      name: framingSightline.label,
      subtitle: `${framingSightline.technique}取景`,
      description: framingSightline.description,
      poeticQuote: '一窗一世界，移步换重天。',
      cameraPos: framingSightline.from,
      lookAt: framingSightline.to,
      mode: 'framing',
    });
  }

  // 3. Opposite view across water / main hall
  const oppSightline = activeSightlines.find((sl) => sl.technique === '对景');
  if (oppSightline) {
    viewpoints.push({
      id: `${blueprint.id}-vp-opposite`,
      name: oppSightline.label,
      subtitle: '隔水对景',
      description: oppSightline.description,
      poeticQuote: '清风明月本无价，近水远山皆有情。',
      cameraPos: [
        oppSightline.from[0],
        Math.max(1.9, oppSightline.from[1]),
        oppSightline.from[2],
      ],
      lookAt: oppSightline.to,
      mode: 'viewpoint',
    });
  }

  // 4. Focal building / Taihu rockery close-up
  const hero =
    blueprint.elements.find(
      (e) =>
        e.kind === 'pavilion_hex' ||
        e.kind === 'waterside_lounge' ||
        e.kind === 'stone_boat' ||
        e.kind === 'rock_taihu_peak',
    ) ?? blueprint.elements.find((e) => BUILDING_KINDS.has(e.kind));

  if (hero) {
    const title = hero.plaqueText || hero.label || hero.name;
    viewpoints.push({
      id: `${blueprint.id}-vp-hero`,
      name: `${title}近赏`,
      subtitle: '建筑细节 · 飞檐水影',
      description: `近观${title}檐角构造与周边山石花木的尺幅映衬。`,
      cameraPos: [round1(hero.x + 6.5), 2.8 + (hero.yOffset ?? 0), round1(hero.z + 6.5)],
      lookAt: [round1(hero.x), 1.8 + (hero.yOffset ?? 0), round1(hero.z)],
      mode: 'viewpoint',
    });
  }

  return viewpoints;
}

/**
 * Generates a gentle strolling tour path connecting navigable path/paving/bridge points.
 */
export function inferDynamicTourPath(
  blueprint: GardenBlueprint,
): [number, number][] {
  const { gridSize, cellSize, terrain, elements } = blueprint;
  const half = (gridSize * cellSize) / 2;

  const waypoints: Array<[number, number]> = [];
  for (const el of elements) {
    if (
      FRAMING_GATE_KINDS.has(el.kind) ||
      PASSAGE_KINDS.has(el.kind) ||
      el.kind === 'pavilion_hex' ||
      el.kind === 'pavilion_square' ||
      el.kind === 'waterside_lounge' ||
      el.kind === 'hall_main'
    ) {
      waypoints.push([round1(el.x), round1(el.z)]);
    }
  }

  // Fallback to perimeter path cells if few elements exist yet
  if (waypoints.length < 3) {
    const sampled: Array<[number, number]> = [];
    const stride = Math.max(2, Math.floor(gridSize / 6));
    for (let r = 1; r < gridSize - 1; r += stride) {
      for (let c = 1; c < gridSize - 1; c += stride) {
        const cell = terrain[r]?.[c];
        if (cell === 'path' || cell === 'paving') {
          const [wx, wz] = gridToWorld(r, c, gridSize, cellSize);
          sampled.push([round1(wx), round1(wz)]);
        }
      }
    }
    if (sampled.length >= 3) {
      waypoints.push(...sampled.slice(0, 8));
    } else {
      const r = half * 0.52;
      return [
        [0, round1(r)],
        [round1(r), round1(r * 0.35)],
        [round1(r * 0.65), round1(-r * 0.6)],
        [round1(-r * 0.65), round1(-r * 0.55)],
        [round1(-r * 0.75), round1(r * 0.45)],
      ];
    }
  }

  // Order waypoints counter-clockwise around the garden center for a natural loop
  const ordered = [...waypoints]
    .sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]))
    .slice(0, 10);

  return ordered;
}

/**
 * Returns a blueprint with up-to-date dynamically inferred sightlines, viewpoints, and tourPath
 * (preserving curated non-empty viewpoints if desired, or refreshing dynamic framing cues).
 */
export function enrichBlueprintSpatialAnalysis(
  blueprint: GardenBlueprint,
): GardenBlueprint {
  const dynamicSightlines = inferDynamicSightlines(blueprint);
  const sightlines =
    dynamicSightlines.length > 0 ? dynamicSightlines : blueprint.sightlines;
  const dynamicViewpoints = inferDynamicViewpoints(blueprint, sightlines);
  const dynamicTourPath =
    blueprint.tourPath.length >= 4
      ? blueprint.tourPath
      : inferDynamicTourPath(blueprint);

  return {
    ...blueprint,
    sightlines,
    tourPath: dynamicTourPath,
    viewpoints:
      dynamicViewpoints.length >= 2 ? dynamicViewpoints : blueprint.viewpoints,
  };
}

/**
 * Evaluates a Suzhou GardenBlueprint against classical 《园冶》 architectural & landscape principles.
 */
export function evaluateGardenDesign(
  blueprint: GardenBlueprint,
): GardenDesignMetrics {
  const { gridSize, terrain, elements } = blueprint;
  const totalCells = Math.max(1, gridSize * gridSize);

  // 1. Terrain composition counts
  let waterCells = 0;
  let mossCells = 0;
  let moundCells = 0;
  let pathOrPavingCells = 0;

  for (let r = 0; r < terrain.length; r++) {
    const row = terrain[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      const cell = row[c];
      if (cell === 'water') waterCells++;
      else if (cell === 'moss') mossCells++;
      else if (cell === 'mound') moundCells++;
      else if (cell === 'path' || cell === 'paving') pathOrPavingCells++;
    }
  }

  // 2. Element footprints & semantic counts
  let builtCells = 0;
  let floraCanopyCells = 0;
  let lotusBonusCells = 0;
  let buildingCount = 0;
  let rockeryCount = 0;
  let framingApertureCount = 0;
  let passageCount = 0;
  let wallCount = 0;
  let plaqueCount = 0;
  let ornamentCount = 0;
  let tallCount = 0;
  let lowCount = 0;

  const rockeryKinds = new Set<ElementKind>();
  const floraKinds = new Set<ElementKind>();
  const seasonsCovered = new Set<'spring' | 'summer' | 'autumn' | 'winter'>();

  let rockeryNearWaterCount = 0;

  for (const el of elements) {
    const scaleFactor = clamp(el.scale || 1, 0.35, 3);
    const areaCells = (ELEMENT_FOOTPRINT_CELLS[el.kind] ?? 3) * scaleFactor * scaleFactor;

    if (BUILT_STRUCTURE_CATEGORIES.has(el.category)) {
      builtCells += areaCells;
    }
    if (BUILDING_KINDS.has(el.kind)) {
      buildingCount++;
    }
    if (el.category === 'flora') {
      floraCanopyCells += areaCells;
      floraKinds.add(el.kind);
      const seasons = FLORA_SEASON_MAP[el.kind];
      if (seasons) {
        seasons.forEach((s) => seasonsCovered.add(s));
      }
      if (el.kind === 'lotus_pond') {
        lotusBonusCells += 2.5 * scaleFactor;
      }
    }
    if (el.category === 'rockery') {
      rockeryCount++;
      rockeryKinds.add(el.kind);
      if (waterCells > 0) {
        const dWater = nearestTerrainCellDistance(blueprint, el.x, el.z, 'water');
        if (dWater <= blueprint.cellSize * 4.5) {
          rockeryNearWaterCount++;
        }
      }
    }
    if (FRAMING_GATE_KINDS.has(el.kind) || LATTICE_KINDS.has(el.kind)) {
      framingApertureCount++;
    }
    if (PASSAGE_KINDS.has(el.kind)) {
      passageCount++;
    }
    if (el.category === 'wall') {
      wallCount++;
    }
    if (el.plaqueText && el.plaqueText.trim().length > 0) {
      plaqueCount++;
    }
    if (el.category === 'ornament') {
      ornamentCount++;
    }
    if (TALL_SILHOUETTE_KINDS.has(el.kind)) {
      tallCount++;
    }
    if (LOW_SILHOUETTE_KINDS.has(el.kind)) {
      lowCount++;
    }
  }

  // Water Ratio (%)
  const waterRatio = round1(
    clamp(((waterCells + lotusBonusCells) / totalCells) * 100, 0, 100),
  );
  const waterScore =
    waterCells === 0 && lotusBonusCells === 0
      ? 18
      : scoreBand(waterRatio, 18, 38, 18, 32);

  // Built Density (%)
  const buildingRatio = round1(clamp((builtCells / totalCells) * 100, 0, 100));
  const buildingScore =
    elements.length === 0
      ? 15
      : scoreBand(buildingRatio, 14, 34, 14, 28);

  // Greenery Coverage (%)
  const greeneryRatio = round1(
    clamp(((mossCells * 0.8 + floraCanopyCells) / totalCells) * 100, 0, 100),
  );
  const greeneryScore =
    mossCells === 0 && floraKinds.size === 0
      ? 15
      : scoreBand(greeneryRatio, 22, 56, 22, 36);

  // Rockery & Silhouette Balance (0-100)
  const moundRatio = (moundCells / totalCells) * 100;
  let rockeryScore = 15;
  if (rockeryCount > 0 || moundCells > 0) {
    const countPts = Math.min(34, rockeryCount * 9 + (moundRatio > 1 ? 10 : 0));
    const varietyPts = Math.min(22, rockeryKinds.size * 8);
    const hydroSymbiosisPts =
      rockeryNearWaterCount > 0 ? 18 : waterCells > 0 ? 6 : 4;
    const silhouetteBalancePts =
      tallCount > 0 && lowCount > 0
        ? 22
        : tallCount > 0 || lowCount > 0
          ? 10
          : 0;
    const terrainReliefPts = moundRatio >= 2 && moundRatio <= 22 ? 8 : 3;
    rockeryScore = Math.round(
      clamp(
        countPts + varietyPts + hydroSymbiosisPts + silhouetteBalancePts + terrainReliefPts,
        20,
        100,
      ),
    );
  }

  // Sightline & Framing Richness (0-100)
  const inferredSightlines = inferDynamicSightlines(blueprint);
  const uniqueTechniques = new Set(inferredSightlines.map((s) => s.technique));
  const aperturePts = Math.min(28, framingApertureCount * 10);
  const passagePts = Math.min(22, passageCount * 7 + (pathOrPavingCells >= 8 ? 6 : 0));
  const wallSpatialPts = wallCount >= 2 ? 12 : wallCount === 1 ? 6 : 0;
  const sightlinePts = Math.min(
    32,
    inferredSightlines.length * 7 + uniqueTechniques.size * 5,
  );
  const plaquePointPts = Math.min(6, plaqueCount * 2 + (ornamentCount > 0 ? 2 : 0));
  const framingScore = Math.round(
    clamp(
      (elements.length === 0 ? 10 : 12) +
        aperturePts +
        passagePts +
        wallSpatialPts +
        sightlinePts +
        plaquePointPts,
      10,
      100,
    ),
  );

  // Four-Season Plant Diversity (0-100)
  let fourSeasonScore = 12;
  if (floraKinds.size > 0) {
    const seasonPts = seasonsCovered.size * 18; // up to 72
    const speciesPts = Math.min(28, floraKinds.size * 6);
    fourSeasonScore = Math.round(clamp(seasonPts + speciesPts, 18, 100));
  }

  const grades: GardenMetricGrade[] = [
    {
      label: '水体占比',
      score: waterScore,
      ideal: '18%–38%（三分理水）',
      status: statusForScore(waterScore),
    },
    {
      label: '建筑密度',
      score: buildingScore,
      ideal: '14%–34%（疏朗得宜）',
      status: statusForScore(buildingScore),
    },
    {
      label: '绿化覆被',
      score: greeneryScore,
      ideal: '22%–56%（花木映墙）',
      status: statusForScore(greeneryScore),
    },
    {
      label: '叠山理势',
      score: rockeryScore,
      ideal: '峰峦依水 · 高低错落',
      status: statusForScore(rockeryScore),
    },
    {
      label: '框景动线',
      score: framingScore,
      ideal: '门窗廊桥 · 步移景异',
      status: statusForScore(framingScore),
    },
    {
      label: '四时花木',
      score: fourSeasonScore,
      ideal: '春夏秋冬 · 季季含芳',
      status: statusForScore(fourSeasonScore),
    },
  ];

  const weighted =
    waterScore * 0.2 +
    buildingScore * 0.16 +
    greeneryScore * 0.16 +
    rockeryScore * 0.16 +
    framingScore * 0.18 +
    fourSeasonScore * 0.14;
  const poeticBonus = plaqueCount >= 2 ? 2 : plaqueCount === 1 ? 1 : 0;
  const overallScore = Math.round(clamp(weighted + poeticBonus, 0, 100));

  // Compose tailored, authentic 《园冶》 critiques
  const critique: string[] = [];

  if (waterRatio < 12) {
    critique.push(
      '《园冶》云“理水为园之魂”：当前池水偏少，宜以「挖池理水」笔刷在园心辟一汪曲池，再置水榭或曲桥临波倒影。',
    );
  } else if (waterRatio > 48) {
    critique.push(
      '水面略显浩阔，易失曲折幽深之趣：可在池中点缀太湖石峰、小岛或九曲桥以破水势，做到“大池宜分、小池宜聚”。',
    );
  } else if (waterScore >= 85) {
    critique.push(
      `理水占比 ${waterRatio}%，疏密恰合“三分水”古法，水波映衬粉墙黛瓦，园气顿活。`,
    );
  }

  if (buildingCount === 0) {
    critique.push(
      '园中尚无主厅亭榭：建议择高爽之处起一座「主厅」或临水设「六角亭」「水榭」，确立全园游赏主脑。',
    );
  } else if (buildingRatio < 10) {
    critique.push(
      '建筑体量略疏：可沿水岸添设「曲廊」「水榭」或「花轩」，使空间收放有致、虚实相济。',
    );
  } else if (buildingRatio > 40) {
    critique.push(
      '建筑体量略密（《说园》忌“满院皆屋”）：宜酌情拆除冗余构筑，留出花街空庭与草木呼吸之所。',
    );
  }

  if (greeneryRatio < 18) {
    critique.push(
      '林木苍苔略少（古人云“无竹令人俗”）：建议以「苔藓草地」润色庭隅，并沿粉墙假山点植「翠竹」「古松」与「垂柳」。',
    );
  }

  if (framingApertureCount === 0) {
    critique.push(
      '巧于因借，精在体宜：尚未置入「月洞门」「海棠门」或「花格漏窗」，增设粉墙洞门即可化直露为含蓄，成就苏式框景。',
    );
  } else if (passageCount === 0) {
    critique.push(
      '已具门窗框景，若再以「直廊」「水廊」或「九曲桥」串联各景，便可得“曲径通幽、步移景换”之妙。',
    );
  } else if (framingScore >= 82) {
    critique.push(
      `园内已成 ${inferredSightlines.length} 组古典视线（涵${[...uniqueTechniques].join('、') || '框景'}），廊桥门窗相扣，空间层次丰赡。`,
    );
  }

  if (rockeryCount === 0) {
    critique.push(
      '“无石不雅”：建议于池畔或粉墙转角置「太湖石主峰」或「黄石假山」，取“瘦、皱、漏、透”之韵与建筑相平衡。',
    );
  } else if (waterCells > 0 && rockeryNearWaterCount === 0) {
    critique.push(
      '假山石峰距池岸稍远：尝试将部分湖石移近水际，营造“山因水活、水随山转”的临水叠石佳构。',
    );
  }

  const missingSeasons: string[] = [];
  if (!seasonsCovered.has('spring')) missingSeasons.push('春（玉兰/垂柳）');
  if (!seasonsCovered.has('summer')) missingSeasons.push('夏（风荷/芭蕉）');
  if (!seasonsCovered.has('autumn')) missingSeasons.push('秋（红枫/金桂）');
  if (!seasonsCovered.has('winter')) missingSeasons.push('冬（红梅/古松）');

  if (missingSeasons.length >= 2) {
    critique.push(
      `四时花木尚缺${missingSeasons.slice(0, 2).join('、')}：苏园贵在四时有景，补植应季花木可令春夏秋冬气象皆美。`,
    );
  } else if (missingSeasons.length === 1) {
    critique.push(
      `四季植栽已近完备，唯缺${missingSeasons[0]}点缀，补之即可达成“四时皆入画”。`,
    );
  } else if (fourSeasonScore >= 85) {
    critique.push(
      '春兰夏荷、秋枫冬梅四时俱全，配合四季光影切换更显江南诗意。',
    );
  }

  if (plaqueCount === 0 && buildingCount > 0 && critique.length < 5) {
    critique.push(
      '“景无题不显”：选中任意厅堂亭阁，在右侧属性栏题写自定义匾额（如「听雨轩」「映月亭」），点睛全园文脉。',
    );
  }

  if (overallScore >= 84 && critique.length < 4) {
    critique.unshift(
      '整体格局山水相依、虚实相生，已颇具计成《园冶》“虽由人作，宛自天开”的姑苏造园神韵。',
    );
  }

  return {
    overallScore,
    waterRatio,
    buildingRatio,
    greeneryRatio,
    rockeryScore,
    framingScore,
    fourSeasonScore,
    elementCount: elements.length,
    grades,
    critique: critique.slice(0, 5),
  };
}
