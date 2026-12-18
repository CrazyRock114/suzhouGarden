import type {
  ElementKind,
  GardenBlueprint,
  LatticePattern,
  TimberFinish,
} from '../types/blueprint';
import type { GardenRecord, ScenicViewpoint } from '../types/garden';
import { BlueprintBuilder, hashString, seededRandom } from './blueprintBuilder';
import type { GardenBlueprintFactory } from './blueprintsFlagshipRemaining';

// ============================================================================
// Shared Dossier, Waterfront Grounding & Corridor Helpers (Registry Batch 1–2)
// ============================================================================

interface DossierHelper {
  structName: (idx: number, fallback: string) => string;
  structDesc: (idx: number, fallback?: string) => string | undefined;
  plaque: (idx: number, fallback: string) => string;
  gatePlaque: (fallback: string) => string;
  couplet: (
    idx: number,
    fallbackUpper: string,
    fallbackLower: string,
  ) => { coupletUpper: string; coupletLower: string };
  mergeViewpoints: (
    b: BlueprintBuilder,
    templates: Array<Omit<ScenicViewpoint, 'id'>>,
  ) => void;
}

function cleanCoupletClause(raw?: string): string {
  return (raw ?? '').replace(/[\s，,；;。！？!?、·「」『』《》""'']/g, '');
}

function makeDossierHelper(garden: GardenRecord): DossierHelper {
  const structures = garden.dossier?.architecture?.keyStructures ?? [];
  const plaques = garden.dossier?.literature?.plaques ?? [];
  const couplets = garden.dossier?.literature?.couplets ?? [];
  return {
    structName: (idx, fallback) => structures[idx]?.name || fallback,
    structDesc: (idx, fallback) => structures[idx]?.description || fallback,
    plaque: (idx, fallback) => plaques[idx]?.text || structures[idx]?.name || fallback,
    gatePlaque: (fallback) => plaques[0]?.text || fallback,
    couplet: (idx, fallbackUpper, fallbackLower) => {
      const c = couplets[idx];
      const u = cleanCoupletClause(c?.upper);
      const l = cleanCoupletClause(c?.lower);
      if (u.length >= 4 && u.length <= 11 && u.length === l.length) {
        return { coupletUpper: u, coupletLower: l };
      }
      return { coupletUpper: fallbackUpper, coupletLower: fallbackLower };
    },
    mergeViewpoints: (b, templates) => b.mergeCuratedViewpoints(garden, templates),
  };
}

function addSeasonalComplements(
  b: BlueprintBuilder,
  spots: Array<[ElementKind, number, number, string?, number?]>,
) {
  for (const [kind, x, z, name, scale] of spots) {
    b.add(kind, x, z, {
      ...(name ? { name } : {}),
      scale: scale ?? 1.05,
    });
  }
}

/** Paints a compact axis-oriented patch in world coordinates around (cx, cz) */
function paintWorldPatch(
  b: BlueprintBuilder,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  type: 'water' | 'paving' | 'path' | 'ground' | 'moss' | 'mound',
) {
  const half = b.halfSpan;
  const cs = b.cellSize;
  const r0 = Math.max(0, Math.floor((cz - rz + half) / cs));
  const r1 = Math.min(b.gridSize - 1, Math.floor((cz + rz + half) / cs));
  const c0 = Math.max(0, Math.floor((cx - rx + half) / cs));
  const c1 = Math.min(b.gridSize - 1, Math.floor((cx + rx + half) / cs));
  b.fillRect(r0, c0, r1, c1, type);
}

/**
 * Places a bridge (`bridge_arch`, `bridge_zigzag`, `corridor_water`) with precision:
 * - Ensures clean open `water` directly beneath the central arch/span
 * - Grounds BOTH bridgeheads onto solid dressed Qing-stone `paving` shore landings
 */
function placeGroundedBridge(
  b: BlueprintBuilder,
  kind: 'bridge_arch' | 'bridge_zigzag' | 'corridor_water',
  x: number,
  z: number,
  opts: {
    name: string;
    plaqueText?: string;
    rotation?: number;
    scale?: number;
    timberFinish?: TimberFinish;
    architecturalNote?: string;
  },
) {
  const rot = opts.rotation ?? 0;
  const scale = opts.scale ?? 0.96;
  const rad = (rot * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uz = -Math.sin(rad);
  const isFeihong = kind === 'corridor_water' && /飞虹|廊桥|桥/.test(`${opts.name} ${opts.plaqueText ?? ''}`);
  const hs =
    kind === 'bridge_arch'
      ? 2.9 * scale
      : kind === 'bridge_zigzag'
        ? 3.1 * scale
        : (isFeihong ? 3.8 : 3.2) * scale;

  // 1. Clean open water directly under center span (for crisp full-moon arch reflection)
  for (const t of [-0.42, 0, 0.42]) {
    paintWorldPatch(b, x + ux * hs * t, z + uz * hs * t, 0.95, 0.95, 'water');
  }
  // 2. Solid dressed Qing-stone bridgehead landings at BOTH abutments
  const endDist = hs + 0.55;
  paintWorldPatch(b, x - ux * endDist, z - uz * endDist, 1.05, 1.05, 'paving');
  paintWorldPatch(b, x + ux * endDist, z + uz * endDist, 1.05, 1.05, 'paving');

  return b.add(kind, x, z, { ...opts, rotation: rot, scale });
}

/**
 * Places a classical Suzhou `stone_boat` with stern anchored firmly on dry paving
 * and mid-hull/prow cantilevered over open emerald water.
 */
function placeGroundedStoneBoat(
  b: BlueprintBuilder,
  x: number,
  z: number,
  opts: {
    name: string;
    plaqueText?: string;
    rotation?: number;
    scale?: number;
    timberFinish?: TimberFinish;
    latticePattern?: LatticePattern;
    architecturalNote?: string;
  },
) {
  const rot = opts.rotation ?? 0;
  const scale = opts.scale ?? 1.0;
  const rad = (rot * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uz = -Math.sin(rad);

  // Prow (+X local) floats over open water; stern (-X local) anchors on solid dry paving
  paintWorldPatch(b, x + ux * 2.4 * scale, z + uz * 2.4 * scale, 1.3, 1.3, 'water');
  paintWorldPatch(b, x + ux * 3.4 * scale, z + uz * 3.4 * scale, 1.15, 1.15, 'water');
  paintWorldPatch(b, x - ux * 3.3 * scale, z - uz * 3.3 * scale, 1.25, 1.25, 'paving');

  return b.add('stone_boat', x, z, { ...opts, rotation: rot, scale });
}

/**
 * Places a classical `waterside_lounge` with rear stone plinth anchored on dry bank
 * and front stone piers cantilevered over open water (`+Z` local = front).
 */
function placeGroundedWatersideLounge(
  b: BlueprintBuilder,
  x: number,
  z: number,
  opts: {
    name: string;
    plaqueText?: string;
    coupletUpper?: string;
    coupletLower?: string;
    rotation?: number;
    scale?: number;
    timberFinish?: TimberFinish;
    latticePattern?: LatticePattern;
    architecturalNote?: string;
  },
) {
  const rot = opts.rotation ?? 0;
  const scale = opts.scale ?? 0.98;
  const rad = (rot * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = Math.cos(rad);

  // Front piers (+Z local) over open water; rear terrace (-Z local) firmly on dry paving
  paintWorldPatch(b, x + fx * 2.0 * scale, z + fz * 2.0 * scale, 1.3, 1.3, 'water');
  paintWorldPatch(b, x - fx * 1.7 * scale, z - fz * 1.7 * scale, 1.35, 1.35, 'paving');

  return b.add('waterside_lounge', x, z, { ...opts, rotation: rot, scale });
}

/** Places a straight corridor segment while ensuring dry Qing-stone paving beneath it */
function placeGroundedCorridor(
  b: BlueprintBuilder,
  kind: 'corridor_straight' | 'corridor_corner',
  x: number,
  z: number,
  opts: {
    name?: string;
    plaqueText?: string;
    rotation?: number;
    scale?: number;
    yOffset?: number;
    timberFinish?: TimberFinish;
    latticePattern?: LatticePattern;
    architecturalNote?: string;
  } = {},
) {
  const rot = opts.rotation ?? 0;
  const scale = opts.scale ?? 0.96;
  if (opts.yOffset === undefined || opts.yOffset < 1.5) {
    if (kind === 'corridor_corner') {
      paintWorldPatch(b, x, z, 1.8 * scale, 1.8 * scale, 'paving');
    } else {
      const isNS = Math.abs(Math.sin((rot * Math.PI) / 180)) > 0.7;
      paintWorldPatch(
        b,
        x,
        z,
        (isNS ? 1.0 : 2.3) * scale,
        (isNS ? 2.3 : 1.0) * scale,
        'paving',
      );
    }
  }
  return b.add(kind, x, z, { ...opts, rotation: rot, scale });
}

function placeBoundaryWallsWithLowNorth(
  b: BlueprintBuilder,
  opts: {
    moonGateOn: 'south' | 'east' | 'west' | 'none';
    moonGatePlaque: string;
    latticePattern: LatticePattern;
    useCloudWalls?: boolean;
  },
) {
  b.addPerimeterWalls({
    skipNorth: true,
    moonGateOn: opts.moonGateOn,
    moonGatePlaque: opts.moonGatePlaque,
    latticePattern: opts.latticePattern,
    useCloudWalls: opts.useCloudWalls ?? true,
  });
  // Continuous low pierced lattice screen across north boundary so borrowed pagoda/mountain scenery remains open with ZERO gaps
  const half = b.halfSpan - 1.1;
  const step = 4.55;
  const count = Math.max(3, Math.round((half * 2) / step));
  const actualStep = (half * 2) / count;
  const wallScale = actualStep / 4.55;
  for (let i = 0; i < count; i++) {
    const wx = -half + (i + 0.5) * actualStep;
    b.add('wall_lattice', wx, -half, {
      name: '低矮借景花窗垣',
      rotation: 0,
      scale: wallScale,
      yOffset: -0.22,
      latticePattern: opts.latticePattern,
    });
  }
}

// ============================================================================
// 第一批名录（10座 · 姑苏区）
// ============================================================================

/**
 * 1. 天香小筑 (Tianxiang Xiaozhu)
 * 严格遵循“西宅东园”真实测绘格局：
 * - 西宅：三开间传统前厅 + 清水青砖绿釉瓦“品”字形民国西洋券廊洋楼（含鸳鸯厅）+ 书香西廊
 * - 东园：南北向矩形荷池、北端石舫（船尾泊北岸、船首探碧池）、青石拱桥、百兽园太湖石假山与六角亭、紫藤曲廊与古籍阅览轩
 */
function buildTianxiangXiaozhu(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('txxz', 26, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // East Garden rectangular lotus pond (x: 2.25..12.75, z: -11.25..6.75)
  b.fillRect(5, 14, 17, 21, 'water');
  // Rockery mound "百兽园" on SE side of pond
  b.paintEllipseWorld(14.2, 6.2, 3.5, 3.3, 'mound', 0.12, 2.2);
  // Moss & planting belts along west villa court and east garden borders
  b.paintEllipseWorld(-11.5, 11.5, 4.2, 3.0, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(12.2, -12.0, 3.6, 2.6, 'moss', 0.08, 1.9);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('天香小筑'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // Continuous brick-carved dividing wall + moon gate separating 西宅 & 东园 (zero gaps!)
  b.add('wall_white', -1.8, -15.2, { rotation: 90, scale: 1.0, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -1.8, -10.7, { rotation: 90, latticePattern: 'begonia', scale: 1.0 });
  b.add('wall_white', -1.8, -6.2, { rotation: 90, scale: 1.0, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -1.8, -1.7, { rotation: 90, latticePattern: 'ice_crack', scale: 1.0 });
  b.add('gate_moon', -1.8, 2.4, {
    name: '天香月洞门',
    plaqueText: '清芬',
    rotation: 90,
    scale: 1.02,
  });
  b.add('wall_lattice', -1.8, 6.9, { rotation: 90, latticePattern: 'begonia', scale: 1.0 });
  b.add('wall_white', -1.8, 11.4, { rotation: 90, scale: 1.0, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -1.8, 15.6, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });

  // 西宅 (West Residence): Qing-brick Republican main villa + 3-bay Mandarin hall + front gate hall
  b.add('tower', -10.2, -7.2, {
    name: d.structName(0, '天香主楼'),
    plaqueText: '天香小筑',
    rotation: 90,
    scale: 1.06,
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    visualVariant: 'republican_villa',
    architecturalNote: d.structDesc(0, '西宅核心二层清水青砖绿釉瓦民国洋楼，兼具西洋券廊与中式飞檐。'),
  });
  b.add('hall_mandarin', -10.2, 4.4, {
    name: '西宅鸳鸯厅·清芬厅',
    plaqueText: d.plaque(1, '清芬阁'),
    ...d.couplet(0, '万卷诗书藏旧筑', '满庭桂影拂清池'),
    rotation: 90,
    scale: 1.0,
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    visualVariant: 'courtyard_hall',
    architecturalNote: '西路三开间清代至民国传统厅堂与鸳鸯厅格局，衔接人民路门庭与东园。',
  });
  b.add('hall_main', -10.2, 13.8, {
    name: '西路三开间门厅',
    plaqueText: '书香门第',
    coupletUpper: '古籍千秋承墨韵',
    coupletLower: '清芬一院护书香',
    rotation: 180,
    scale: 0.92,
    visualVariant: 'courtyard_hall',
  });

  // West Residence continuous connected gallery (书香西廊)
  placeGroundedCorridor(b, 'corridor_corner', -15.6, -13.6, { name: '西院北转廊', rotation: 0, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -10.9, -13.6, { name: '天香北游廊', rotation: 0, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, -8.9, { name: '书香西廊北段', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, -4.6, { name: '书香西廊中段', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, -0.3, { name: '书香西廊南段', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, 4.0, { name: '清芬西廊', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_corner', -15.6, 8.7, { name: '西院南转廊', rotation: 90, scale: 0.92 });

  // 东园 (East Garden): Stone Boat (stern on north shore, prow south over pond!), Arch Bridge, Hex Pavilion & SE Study
  placeGroundedStoneBoat(b, 6.8, -9.8, {
    name: d.structName(1, '荷池石舫'),
    plaqueText: '荷池石舫',
    rotation: -90,
    scale: 0.96,
    timberFinish: 'nanmu',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(1, '泊于东园矩形荷池北端，船尾稳 anchored 北岸青石埠、船首探入碧池。'),
  });
  placeGroundedBridge(b, 'bridge_arch', 6.8, 1.5, {
    name: '东园青石桥',
    rotation: 0,
    scale: 0.94,
    architecturalNote: '单孔青石拱桥稳跨东园碧池，东西桥头齐接青石曲径与百兽园。',
  });
  b.add('pavilion_hex', 14.2, 6.2, {
    name: d.structName(2, '六角攒尖亭'),
    plaqueText: '天香亭',
    yOffset: 1.05,
    rotation: -45,
    scale: 0.95,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '立于东园太湖石假山“百兽园”高处，俯瞰东园矩形池水与西宅洋楼。'),
  });
  b.add('study', 5.8, 13.4, {
    name: '古籍阅览轩',
    plaqueText: '天香书屋',
    coupletUpper: '闹市穿廊隔俗韵',
    coupletLower: '半池桂影照书筠',
    rotation: 180,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '东园南端清雅书斋，隔荷池与北端石舫南北对景，收束东南角建筑天际线。',
  });

  // East Garden continuous L-shaped Wisteria Corridor (紫藤曲廊)
  placeGroundedCorridor(b, 'corridor_corner', 15.4, -14.2, { name: '紫藤北转廊', rotation: -90, scale: 0.95, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 10.5, -14.2, { name: '荷池北连廊', rotation: 0, scale: 0.95, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, -9.3, { name: '东园紫藤曲廊·北', rotation: 90, scale: 0.95, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, -4.8, { name: '东园紫藤曲廊·中', rotation: 90, scale: 0.95, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, -0.3, { name: '东园紫藤曲廊·南', rotation: 90, scale: 0.95, timberFinish: 'chestnut' });

  // Taihu rockery "百兽园" + scholar stones (100% clear of all pavilions & corridors!)
  b.add('rock_cave', 11.8, 10.8, {
    name: '百兽园太湖石假山',
    scale: 1.0,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 11.6, -5.2, {
    name: '百兽园兽态立峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 1.8, -7.8, { name: '池岸湖石', scale: 0.94 });
  b.add('rock_scatter', -4.8, -12.6, { name: '西庭点石', scale: 0.92 });

  // Four-season signature flora (金桂、广玉兰、紫藤 + 荷花、垂柳、芭蕉、红枫、老梅、翠竹)
  b.addFromDossierFlora(
    [
      [15.4, 12.2],
      [-5.6, -11.8],
      [14.2, -16.4],
      [-5.4, 13.2],
      [1.8, 12.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 6.2, -3.6, '东园红莲', 1.15],
    ['lotus_pond', 8.4, 5.2, '桂影荷池', 1.08],
    ['tree_osmanthus', 10.2, 14.8, '百年金桂', 1.18],
    ['tree_magnolia', -14.8, -1.5, '古广玉兰', 1.15],
    ['tree_maple', -5.4, -3.2, '西庭红枫', 1.16],
    ['tree_plum', -5.6, 5.4, '西院红梅', 1.12],
    ['tree_plum', -8.2, 0.8, '月门红梅', 1.14],
    ['tree_willow', 13.2, -11.5, '池北垂柳', 1.12],
    ['tree_maple', 2.4, -14.6, '池北红枫', 1.12],
    ['tree_plum', 15.8, 15.2, '东园蜡梅', 1.06],
    ['tree_pine', -15.2, 14.8, '西院古松', 1.14],
    ['bamboo_grove', -16.8, 11.2, '西院修竹', 1.14],
    ['bamboo_grove', 16.8, -11.5, '东廊翠竹', 1.12],
    ['plant_banana', 1.2, 10.2, '听雨芭蕉', 1.04],
  ]);

  b.add('lantern_stone', 1.5, 4.8, { scale: 0.92 });
  b.add('lantern_stone', -5.4, 0.5, { scale: 0.92 });
  b.add('lantern_stone', 3.4, -11.8, { scale: 0.9 });
  b.add('lantern_stone', 10.6, 3.8, { scale: 0.9 });
  b.add('lantern_stone', 1.4, 14.8, { scale: 0.92 });
  b.add('stone_table', -5.6, -11.0, { scale: 0.92 });
  b.add('stone_table', 11.8, 15.4, { scale: 0.92 });

  b.tourPath = [
    [-10.2, 16.5],
    [-5.8, 10.5],
    [-5.4, 2.4],
    [-1.8, 2.4],
    [3.2, 1.5],
    [6.8, 1.5],
    [10.2, 1.5],
    [14.2, 6.2],
    [15.4, -4.8],
    [6.8, -13.0],
  ];
  b.paintPath(
    [
      [-10.2, 16.5],
      [-5.4, 2.4],
      [3.2, 1.5],
      [10.4, 1.5],
      [15.4, -4.8],
      [15.4, -14.2],
      [6.8, -13.6],
    ],
    'path',
    1.0,
  );
  b.paintPath([[3.2, 1.5], [3.2, 10.6], [5.8, 10.6]], 'path', 0.95);

  b.addSightline(
    '天香月门中西框景',
    '框景',
    [3.4, 1.65, 2.4],
    [-10.2, 3.6, -4.5],
    '透过东园月洞门西望西宅民国青砖绿釉瓦洋楼与鸳鸯厅，中西时空层叠成画。',
  );
  b.addSightline(
    '石舫南望百兽园亭',
    '对景',
    [6.8, 2.1, -6.8],
    [14.2, 3.2, 6.2],
    '立于荷池石舫南望东园矩形碧池、青石拱桥、百兽园太湖石假山与山顶六角亭。',
  );
  b.addSightline(
    '六角亭高览西宅东园',
    '借景',
    [14.2, 4.5, 6.2],
    [-10.2, 3.8, -6.5],
    '登东园假山六角亭纵览东园池舫与西宅书香洋楼全景。',
  );

  d.mergeViewpoints(b, [
    {
      name: '青石拱桥映舫',
      subtitle: '东园荷池全景主视点',
      description: '立于清芬月洞门内荷池南岸，东园碧池、单孔青石拱桥、北端荷池石舫、百兽园湖石立峰与紫藤曲廊一览无余。',
      poeticQuote: '石桥横碧镜，画舫泊书香。',
      cameraPos: [3.6, 2.05, 8.6],
      lookAt: [7.8, 2.2, -6.2],
      mode: 'viewpoint',
    },
    {
      name: '月洞望舫',
      subtitle: '中西框景 · 西宅东园交融',
      description: '自东园月洞门望入或回望，荷池石舫、百兽园山亭与西宅青砖洋楼层叠入画。',
      poeticQuote: '一门隔尘嚣，桂影落石船。',
      cameraPos: [0.55, 1.48, 3.1],
      lookAt: [-10.2, 2.3, -0.6],
      mode: 'framing',
    },
    {
      name: '六角亭俯池',
      subtitle: '东园假山俯瞰',
      description: '登东园百兽园六角亭，俯瞰南北向矩形荷池、青石拱桥、石舫与西宅建筑群。',
      poeticQuote: '登亭俯清涟，书香满小筑。',
      cameraPos: [11.6, 6.2, 9.2],
      lookAt: [3.2, 1.8, -3.5],
      mode: 'viewpoint',
    },
    {
      name: '紫藤廊窥楼',
      subtitle: '东园池舫对景',
      description: '立于东园紫藤曲廊与荷池石舫畔南眺青石拱桥、百兽园湖石与古籍书轩。',
      poeticQuote: '闹市穿廊隔市尘，半池桂影照书筠。',
      cameraPos: [4.2, 2.35, -7.2],
      lookAt: [8.8, 2.2, 5.2],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 2. 北寺塔 (Beisi Ta / 报恩寺塔花园)
 * 八面九层76米报恩寺塔 + 明代楠木不染尘观音殿 + 东西配殿连绵长廊 + 北侧梅圃水池、塔影亭、梅圃水榭与青石拱桥
 */
function buildBeisiTa(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('bst', 30, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // North 梅圃水池 (Plum Garden Reflection Pool in North & NE)
  b.paintEllipseWorld(3.5, -13.0, 10.6, 4.8, 'water', 0.11, 1.8);
  // West & NW rockery mound for Meipu garden
  b.paintEllipseWorld(-12.2, -14.4, 4.6, 4.0, 'mound', 0.14, 2.6);
  // Moss courts flanking temple axis
  b.paintEllipseWorld(-12.5, 4.0, 3.8, 5.5, 'moss', 0.08, 1.2);
  b.paintEllipseWorld(12.5, 4.0, 3.8, 5.5, 'moss', 0.08, 2.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('知恩报恩'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // Central South-North Temple & Pagoda Axis
  b.add('hall_main', 0, 15.8, {
    name: d.structName(3, '七佛宝殿·山门'),
    plaqueText: '知恩报恩',
    ...d.couplet(0, '宝塔九层凌碧汉', '禅林千载镇姑苏'),
    rotation: 180,
    scale: 1.1,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });
  b.add('tower', 0, 4.8, {
    name: d.structName(0, '报恩寺塔'),
    plaqueText: '报恩寺塔',
    rotation: 0,
    scale: 1.45,
    timberFinish: 'vermilion',
    visualVariant: 'pagoda',
    architecturalNote: d.structDesc(0, '南宋绍兴年间建成八面九层楼阁式砖木古塔，吴中第一古刹塔。'),
  });
  b.add('hall_mandarin', 0, -4.8, {
    name: d.structName(1, '不染尘观音殿'),
    plaqueText: d.plaque(1, '不染尘'),
    coupletUpper: '慈云法雨润吴会',
    coupletLower: '古木名花护法坛',
    rotation: 0,
    scale: 1.12,
    timberFinish: 'nanmu',
    latticePattern: 'rhombus',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(1, '明万历年间全金丝楠木构筑单檐歇山古殿。'),
  });

  // Flanking forecourt temple halls (铜佛殿 & 禅茶清韵轩)
  b.add('study', -11.2, 10.6, {
    name: '铜佛殿·西禅堂',
    plaqueText: '铜佛古殿',
    rotation: 90,
    scale: 0.96,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });
  b.add('study', 11.2, 10.6, {
    name: '禅茶清韵轩',
    plaqueText: '禅茶一味',
    rotation: -90,
    scale: 0.96,
    timberFinish: 'chestnut',
    latticePattern: 'swastika',
  });

  // Inner partition lattice walls + moon gates framing entry into North 梅圃 Water Garden
  b.add('wall_lattice', -13.8, -8.6, { rotation: 0, latticePattern: 'swastika', scale: 0.96 });
  b.add('gate_moon', -9.2, -8.6, { name: '梅圃西月门', plaqueText: '梅圃', rotation: 0, scale: 0.96 });
  b.add('gate_moon', 9.2, -8.6, { name: '塔影东月门', plaqueText: '塔影', rotation: 0, scale: 0.96 });
  b.add('wall_lattice', 13.8, -8.6, { rotation: 0, latticePattern: 'rhombus', scale: 0.96 });

  // North Meipu Water Garden: 塔影亭 + 梅圃水榭 (north bank facing south over pool!) + 梅圃石拱桥
  b.add('pavilion_hex', 14.4, -13.8, {
    name: d.structName(2, '塔影亭'),
    plaqueText: '塔影亭',
    rotation: -45,
    scale: 1.02,
    timberFinish: 'vermilion',
    architecturalNote: d.structDesc(2, '立于塔后梅圃水池东北岸，专赏九层古塔倒影。'),
  });
  placeGroundedWatersideLounge(b, -1.8, -17.4, {
    name: '梅圃水榭',
    plaqueText: '梅影涵碧',
    ...d.couplet(1, '塔影倒悬清水镜', '梅香暗度古禅房'),
    rotation: 0,
    scale: 0.98,
    timberFinish: 'chestnut',
    architecturalNote: '坐北朝南跨立梅圃水池北岸，前轩石柱探入碧波，正迎九层古塔全幅倒影。',
  });
  placeGroundedBridge(b, 'bridge_arch', 5.5, -13.2, {
    name: '梅圃石拱桥',
    rotation: 0,
    scale: 1.0,
    architecturalNote: '单孔青石拱桥跨梅圃碧水，东接塔影亭、西连观音殿北坡。',
  });

  // Continuous East 古碑长廊 & West 禅院西廊 (seamless corner-to-straight chains!)
  placeGroundedCorridor(b, 'corridor_corner', 17.6, 12.6, { name: '古碑南转廊', rotation: 180, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 17.6, 7.45, { name: '古碑长廊南段', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 17.6, 2.75, { name: '古碑长廊中南段', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 17.6, -1.95, { name: '古碑长廊中北段', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 17.6, -6.65, { name: '古碑长廊北段', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_corner', 17.6, -11.8, { name: '古碑北转廊', rotation: -90, scale: 1.0, timberFinish: 'chestnut' });

  placeGroundedCorridor(b, 'corridor_corner', -17.6, 12.6, { name: '禅院西南转廊', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -17.6, 7.45, { name: '禅院西廊南段', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -17.6, 2.75, { name: '禅院西廊中南段', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -17.6, -1.95, { name: '禅院西廊中北段', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -17.6, -6.65, { name: '禅院西廊北段', rotation: 90, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_corner', -17.6, -11.8, { name: '禅院西北转廊', rotation: 0, scale: 1.0, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 11.8, -19.2, { name: '梅圃北赏梅廊', rotation: 0, scale: 0.96, timberFinish: 'chestnut' });

  // Rockeries (yellow stone & Taihu stone, zero building clipping!)
  b.add('rock_yellow_hill', -12.2, -14.4, { name: '梅圃黄石岗', yOffset: 0.7, scale: 1.22, rockeryType: '黄石' });
  b.add('rock_taihu_peak', 11.8, -5.2, { name: '池畔太湖石峰', scale: 1.1, rockeryType: '太湖石' });
  b.add('rock_scatter', -7.4, 5.4, { name: '塔院古石', scale: 0.95 });
  b.add('rock_scatter', 7.4, 5.4, { name: '东庭禅石', scale: 0.95 });

  // Signature Plum Grove, Ancient Ginkgos, Pines, Willows & Lotus (clear of bridge arch lane!)
  b.addFromDossierFlora(
    [
      [-15.6, -18.2],
      [14.4, 15.8],
      [-14.4, 15.8],
      [8.8, 15.6],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['tree_plum', -13.2, -11.4, '梅圃老红梅', 1.22],
    ['tree_plum', -7.4, -2.8, '梅圃丹红梅', 1.18],
    ['tree_maple', -5.4, 2.2, '塔前古秋枫', 1.22],
    ['tree_plum', -7.8, -18.8, '梅圃绿萼梅', 1.16],
    ['tree_plum', 14.8, -18.6, '塔影老蜡梅', 1.12],
    ['tree_plum', 10.6, -11.2, '梅圃探春红梅', 1.08],
    ['tree_maple', -10.6, -1.2, '明代古银杏·西', 1.35],
    ['tree_maple', 10.6, -1.2, '观音殿古银杏·东', 1.32],
    ['tree_pine', -7.6, 15.2, '古塔罗汉松', 1.25],
    ['tree_pine', 14.2, 4.6, '禅林古柏', 1.22],
    ['tree_willow', -5.8, -12.2, '梅圃垂柳', 1.2],
    ['tree_osmanthus', 14.6, -10.4, '梅圃老桂', 1.15],
    ['tree_magnolia', -13.8, 4.2, '古刹白玉兰', 1.14],
    ['bamboo_grove', -19.2, -16.4, '禅林翠竹', 1.18],
    ['bamboo_grove', 19.2, -16.8, '碑廊修竹', 1.18],
    ['lotus_pond', -1.8, -12.8, '塔影荷塘', 1.18],
    ['lotus_pond', 10.2, -14.8, '梅圃睡莲', 1.12],
  ]);

  b.add('lantern_stone', -6.8, -5.0, { scale: 0.98 });
  b.add('lantern_stone', -4.2, 9.8, { scale: 1.05 });
  b.add('lantern_stone', 4.2, 9.8, { scale: 1.05 });
  b.add('lantern_stone', -4.5, -1.2, { scale: 1.0 });
  b.add('lantern_stone', 4.5, -1.2, { scale: 1.0 });
  b.add('lantern_stone', 1.8, -15.8, { scale: 0.96 });
  b.add('lantern_stone', 11.4, -12.6, { scale: 0.96 });
  b.add('stone_table', -14.2, 2.5, { scale: 1.0 });
  b.add('stone_table', 14.2, -17.6, { scale: 0.96 });

  b.tourPath = [
    [0, 19.8],
    [0, 10.5],
    [-6.2, 4.8],
    [-6.2, -4.8],
    [-9.2, -8.6],
    [-1.8, -19.2],
    [2.0, -13.2],
    [5.5, -13.2],
    [14.4, -13.8],
    [17.6, -1.95],
  ];
  b.paintPath(
    [
      [0, 19.8],
      [-6.2, 4.8],
      [-9.2, -8.6],
      [-7.2, -19.0],
      [14.4, -18.2],
      [14.4, -13.8],
      [9.2, -8.6],
      [15.8, 5.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '梅圃水池仰观九层古塔',
    '对景',
    [3.8, 2.2, -19.2],
    [0, 9.2, 4.8],
    '从梅圃水池北岸梅圃水榭仰望南宋九层报恩寺塔，宝塔倒影与古梅飞檐同入碧波。',
  );
  b.addSightline(
    '山门月洞仰瞻古塔',
    '框景',
    [0, 1.65, 24.5],
    [0, 7.5, 4.8],
    '透过山门中轴仰望七十六米千年古塔矗立蓝天。',
  );
  b.addSightline(
    '楠木殿侧望梅圃',
    '借景',
    [9.2, 2.4, -6.5],
    [-12.2, 3.2, -14.4],
    '自明代楠木殿檐下远眺梅圃黄石假山与老梅疏影。',
  );

  d.mergeViewpoints(b, [
    {
      name: '碧池仰瞻九层',
      subtitle: '梅圃池畔仰望报恩寺塔',
      description: '立于塔后梅圃水池北岸，跨过碧波荷影、梅圃石拱桥与明代楠木殿飞檐，仰望巍峨九层报恩寺塔直插云霄。',
      poeticQuote: '云梯凌九重，清池鉴古今。',
      cameraPos: [4.6, 2.15, -18.4],
      lookAt: [0, 7.8, 4.8],
      mode: 'viewpoint',
    },
    {
      name: '梅圃漏窗借塔',
      subtitle: '梅圃月门借景千年古塔与红梅',
      description: '立于北侧梅圃月洞门前南望，丹红老梅、金黄古银杏与九层报恩寺塔凌空入框，夜灯温润映照禅庭。',
      poeticQuote: '一窗收千载，塔影落梅梢。',
      cameraPos: [-10.0, 1.5, -10.75],
      lookAt: [-2.8, 3.6, 4.8],
      mode: 'framing',
    },
    {
      name: '楠木殿檐下望园',
      subtitle: '明代楠木殿与宋塔全景',
      description: '自东南高处俯览报恩寺塔、楠木观音殿、连绵古碑长廊与北侧梅圃水园全貌。',
      poeticQuote: '楠香千载静，松影伴禅钟。',
      cameraPos: [16.8, 12.5, 16.5],
      lookAt: [0, 4.2, -2.5],
      mode: 'viewpoint',
    },
    {
      name: '梅圃拱桥映古梅',
      subtitle: '单孔青石拱桥近观',
      description: '立于塔影亭畔西望梅圃青石拱桥、碧池荷影与梅圃水榭飞檐。',
      poeticQuote: '一桥横碧水，疏梅映古塔。',
      cameraPos: [11.8, 2.2, -15.4],
      lookAt: [2.2, 1.8, -13.2],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 3. 惠荫园 (Huiyin Yuan)
 * 南侧徽商古戏台与新安会馆议事正厅 + 连续花墙月门 + 北侧深池陡壁“水假山”、小林屋水阁旱船（船尾泊东岸、船首西探碧池）、听雨花厅与连续曲廊
 */
function buildHuiyinYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('hyy', 26, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // North deep pool cradling the steep Taihu 水假山 (generous southern mirror bay in front of bridge!)
  b.paintEllipseWorld(0.4, -2.6, 9.4, 6.8, 'water', 0.12, 2.1);
  // Steep rockery cliff rising at west pool edge
  b.paintEllipseWorld(-10.8, -5.2, 3.8, 4.8, 'mound', 0.13, 3.4);
  b.paintEllipseWorld(12.2, -12.0, 3.6, 3.0, 'moss', 0.08, 1.5);
  b.paintEllipseWorld(-12.2, 13.0, 3.5, 3.0, 'moss', 0.08, 2.2);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('惠荫园'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // South Huizhou Guildhall ritual zone (徽商古戏台 + 新安会馆议事正厅)
  b.add('pavilion_square', -8.6, 12.2, {
    name: d.structName(1, '徽商古戏台'),
    plaqueText: '徽商古戏台',
    rotation: 180,
    scale: 1.02,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(1, '昔日徽州木商酬神演徽剧昆曲之古戏台。'),
  });
  b.add('hall_main', 6.8, 12.6, {
    name: '新安会馆议事正厅',
    plaqueText: '新安公所',
    coupletUpper: '徽韵流芳承古邑',
    coupletLower: '商风聚秀满姑苏',
    rotation: 180,
    scale: 1.06,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
  });

  // Continuous dividing flower wall & moon gate between guildhall & water-mountain garden
  b.add('wall_white', -14.2, 8.2, { rotation: 0, scale: 0.98, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -9.6, 8.2, { rotation: 0, latticePattern: 'swastika', scale: 0.98 });
  b.add('wall_lattice', -5.0, 8.2, { rotation: 0, latticePattern: 'begonia', scale: 0.98 });
  b.add('gate_moon', 0, 8.2, { name: '会馆入园月门', plaqueText: '洞天', rotation: 0, scale: 1.02 });
  b.add('wall_lattice', 5.0, 8.2, { rotation: 0, latticePattern: 'begonia', scale: 0.98 });
  b.add('wall_lattice', 9.6, 8.2, { rotation: 0, latticePattern: 'ice_crack', scale: 0.98 });
  b.add('wall_white', 14.2, 8.2, { rotation: 0, scale: 0.98, visualVariant: 'cloud_wall' });

  // North Water-Mountain Garden: 小林屋水阁 (stern east on shore, prow west facing 水假山!) + 听雨花厅 + 涵翠亭 + 水山平拱桥
  placeGroundedStoneBoat(b, 8.2, -4.4, {
    name: d.structName(0, '小林屋水阁'),
    plaqueText: d.plaque(1, '小林屋'),
    rotation: 180,
    scale: 1.0,
    timberFinish: 'nanmu',
    architecturalNote: d.structDesc(0, '船尾稳泊清池东岸、船首西探碧潭，直面奇绝清代太湖石水假山。'),
  });
  b.add('hall_mandarin', -0.4, -13.6, {
    name: d.structName(2, '听雨花厅'),
    plaqueText: '听雨花厅',
    ...d.couplet(0, '石窍通泉清可掬', '船窗纳月静无尘'),
    rotation: 0,
    scale: 1.05,
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
  });
  b.add('pavilion_hex', -11.8, -12.6, {
    name: '涵翠观山亭',
    plaqueText: '涵翠亭',
    rotation: 35,
    scale: 0.9,
    timberFinish: 'chestnut',
    architecturalNote: '西北高隅六角赏石亭，俯瞰水假山峭壁与小林屋画舫倒影。',
  });
  placeGroundedBridge(b, 'bridge_arch', -1.4, 0.6, {
    name: '水山平拱桥',
    rotation: -12,
    scale: 0.86,
    architecturalNote: '单孔青石拱桥跨水假山南湾，东西两头齐落青石岸坪。',
  });

  // Continuous East 新安东曲廊 & West Guildhall/Garden Gallery
  placeGroundedCorridor(b, 'corridor_corner', 15.4, 2.2, { name: '新安东南转廊', rotation: 180, scale: 0.95 });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, -2.7, { name: '东壁曲廊南段', rotation: 90, scale: 0.95 });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, -7.15, { name: '东壁曲廊北段', rotation: 90, scale: 0.95 });
  placeGroundedCorridor(b, 'corridor_corner', 15.4, -12.05, { name: '新安东北转廊', rotation: -90, scale: 0.95 });
  placeGroundedCorridor(b, 'corridor_straight', 10.5, -12.05, { name: '听雨东连廊', rotation: 0, scale: 0.95 });

  placeGroundedCorridor(b, 'corridor_corner', -15.6, 14.2, { name: '戏台西转廊', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, 9.4, { name: '会馆西游廊', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, 1.4, { name: '观山西曲廊', rotation: 90, scale: 0.92 });

  // Dramatic 水假山 (Taihu cave & peaks emerging steeply from deep pool edge — 100% clear of buildings!)
  b.add('rock_cave', -8.4, -4.8, {
    name: '清代水假山主崖',
    yOffset: 0.4,
    scale: 1.24,
    rockeryType: '太湖石',
    architecturalNote: '自池畔陡立而起之清代太湖石“水假山”，洞壑透漏与倒影相连。',
  });
  b.add('rock_taihu_peak', -6.2, -8.4, {
    name: '林屋悬峰',
    yOffset: 0.35,
    scale: 1.22,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.2, -9.5, { name: '北岸护石', scale: 1.0 });
  b.add('rock_scatter', 7.4, 4.0, { name: '东岸点石', scale: 0.92 });

  // Signature flora (芭蕉、南天竹、古桂、红枫、玉兰、老梅、垂柳、翠竹、荷莲)
  b.addFromDossierFlora(
    [
      [-14.2, 11.2],
      [14.2, 11.8],
      [-15.2, -15.2],
      [13.8, -15.4],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -2.8, -3.4, '水山碧莲', 1.16],
    ['lotus_pond', 2.8, -5.2, '东岸锦鲤', 1.1],
    ['plant_banana', -6.8, -13.6, '听雨芭蕉', 1.15],
    ['plant_banana', 13.4, 9.8, '会馆芭蕉', 1.05],
    ['tree_osmanthus', 14.2, 4.2, '会馆老桂', 1.15],
    ['tree_magnolia', -13.2, 3.8, '古玉兰', 1.12],
    ['tree_willow', 4.6, -8.8, '池北垂柳', 1.16],
    ['tree_maple', 7.2, -15.2, '池北红枫', 1.15],
    ['tree_plum', -14.8, -8.8, '石隙老梅', 1.1],
    ['tree_pine', -15.4, -12.6, '涵翠古松', 1.15],
    ['bamboo_grove', 16.8, -14.8, '东隅翠竹', 1.18],
    ['bamboo_grove', -16.8, -15.6, '西隅修篁', 1.16],
  ]);

  b.add('lantern_stone', -3.6, 5.4);
  b.add('lantern_stone', 5.4, 4.8);
  b.add('lantern_stone', -3.6, -10.6);
  b.add('lantern_stone', 3.6, -10.6);
  b.add('lantern_stone', -2.4, 12.8);
  b.add('stone_table', 6.8, -10.2);
  b.add('stone_table', -2.2, 15.2);

  b.tourPath = [
    [0, 16.8],
    [0, 11.2],
    [0, 8.2],
    [1.8, 1.2],
    [-1.4, 0.6],
    [-4.6, 0.0],
    [12.4, -4.4],
    [-0.4, -10.6],
    [-11.8, -12.6],
  ];
  b.paintPath(
    [
      [0, 16.8],
      [0, 8.2],
      [2.6, 5.8],
      [13.6, 2.2],
      [13.6, -11.2],
      [-0.4, -11.2],
      [-11.8, -12.6],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '小林屋西望水假山',
    '对景',
    [7.2, 2.2, -2.8],
    [-10.6, 3.0, -3.2],
    '倚小林屋水阁西窗，隔池直面奇崛陡峭的清代太湖石水假山。',
  );
  b.addSightline(
    '月洞门框水假山池',
    '框景',
    [0, 1.65, 9.2],
    [-6.5, 2.5, -3.2],
    '穿会馆月洞门，清池、拱桥与水假山峭壁顿入圆框画幅。',
  );
  b.addSightline(
    '听雨花厅望戏台重檐',
    '借景',
    [-0.4, 2.4, -10.8],
    [-8.6, 3.6, 12.2],
    '自听雨花厅南望，水波桥影之后隐现徽商古戏台飞檐。',
  );

  d.mergeViewpoints(b, [
    {
      name: '曲桥仰观奇峰',
      subtitle: '洞天池畔平望水假山与小林屋',
      description: '步入洞天月门立于清池东南岸，开阔碧波映照水山平拱桥圆拱倒影，左侧清代太湖石水假山峭壁与右侧小林屋水阁隔水辉映。',
      poeticQuote: '谁移林屋入城隅，石洞穿波画不如。',
      cameraPos: [2.2, 2.15, 6.8],
      lookAt: [-0.8, 2.35, -5.8],
      mode: 'viewpoint',
    },
    {
      name: '小林屋窗框水山',
      subtitle: '会馆入园月门框景',
      description: '立于南侧会馆月洞门前，清代水假山洞壑、青石拱桥与小林屋倒影映入框中。',
      poeticQuote: '石窍通泉清可掬，船窗纳月静无尘。',
      cameraPos: [0, 1.65, 11.2],
      lookAt: [-4.5, 2.4, -3.5],
      mode: 'framing',
    },
    {
      name: '古戏台望园廊',
      subtitle: '宅园双区鸟瞰',
      description: '自东南高处俯瞰南侧徽商古戏台议事厅与北侧水假山清池全貌。',
      poeticQuote: '丝竹传深巷，林泉隐会馆。',
      cameraPos: [14.8, 10.5, 15.2],
      lookAt: [-1.2, 2.0, -1.5],
      mode: 'viewpoint',
    },
    {
      name: '听雨花厅望桥舫',
      subtitle: '北岸主厅南眺',
      description: '立于听雨花厅阶前南望水山平拱桥、小林屋画舫与涵翠亭。',
      poeticQuote: '芭蕉听雨歇，水阁映奇峰。',
      cameraPos: [-0.4, 2.45, -10.2],
      lookAt: [1.5, 2.0, 2.4],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 4. 残粒园 (Canli Yuan)
 * 超袖珍 gridSize: 18 画家微园（核心园芯约140㎡）：
 * 砚石方池、北侧括苍山馆、东北峭壁与括苍亭、西侧贴水半亭与L形贴墙曲廊、东南画意角廊
 */
function buildCanliYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('cly', 18, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Ink-stone square pocket pool (x: -6.0..3.0, z: -1.5..7.5)
  b.fillRect(8, 5, 13, 10, 'water');
  // Steep NE hill mound for 括苍亭
  b.fillRect(2, 11, 5, 15, 'mound');
  b.paintEllipseWorld(-8.5, -8.5, 2.6, 2.6, 'moss', 0.08, 1.4);
  b.paintEllipseWorld(8.6, 8.2, 2.4, 2.4, 'moss', 0.08, 2.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('残粒园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // Miniature scaled modules respecting 140 sqm micro-courtyard proportions
  b.add('study', -2.8, -8.4, {
    name: d.structName(0, '括苍山馆'),
    plaqueText: d.plaque(1, '括苍山馆'),
    ...d.couplet(0, '一勺清泉涵月影', '半壁奇石卧云根'),
    rotation: 0,
    scale: 0.85,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '吴待秋昔日挥毫作画之三间北轩，南窗即成一幅咫尺山水立轴。'),
  });
  b.add('pavilion_square', 7.2, -7.2, {
    name: d.structName(1, '括苍亭'),
    plaqueText: '括苍亭',
    yOffset: 1.05,
    rotation: -35,
    scale: 0.78,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '苏州最秀珍的山顶小亭，危立东北部石壁之巅。'),
  });
  b.add('pavilion_half', -9.2, 1.5, {
    name: d.structName(2, '贴水半亭'),
    plaqueText: '残粒半亭',
    rotation: 90,
    scale: 0.82,
    architecturalNote: '紧贴西墙婉转临池，半亭借壁省地。',
  });

  // Continuous West L-corridor + SE framing corner gallery (all 4 quadrants framed!)
  placeGroundedCorridor(b, 'corridor_corner', -9.6, -8.6, { name: '山馆西转廊', rotation: 0, scale: 0.82, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -9.6, -4.4, { name: '贴墙西曲廊', rotation: 90, scale: 0.82, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_corner', -9.6, 7.8, { name: '西南画意角廊', rotation: 90, scale: 0.82, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -5.4, 7.8, { name: '南岸小游廊', rotation: 0, scale: 0.82, timberFinish: 'chestnut' });

  placeGroundedCorridor(b, 'corridor_corner', 9.6, 8.2, { name: '东南题款角廊', rotation: 180, scale: 0.82, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 9.6, 4.0, { name: '东壁微廊', rotation: 90, scale: 0.82, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 5.4, 8.2, { name: '南壁漏窗廊', rotation: 0, scale: 0.82, timberFinish: 'chestnut' });

  b.add('stepping_stones', -0.5, 4.2, {
    name: '砚池汀步',
    rotation: 12,
    scale: 0.78,
  });

  // Painter's Three-Distances rockery (黄石斧劈皴脚 + 太湖石高远主峰 — cleanly separated from 括苍亭!)
  b.add('rock_yellow_hill', 5.4, -1.8, {
    name: '括苍黄石崖基',
    yOffset: 0.35,
    scale: 0.86,
    rockeryType: '黄石',
  });
  b.add('rock_cave', 6.8, 1.8, {
    name: '藏水石洞',
    scale: 0.82,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 3.8, 5.2, {
    name: '吴氏点石立峰',
    scale: 0.86,
    rockeryType: '太湖石',
  });

  // Restrained painter's flora (凤尾竹、鸡爪槭、古蜡梅、古松、芭蕉、老桂、残荷)
  addSeasonalComplements(b, [
    ['lotus_pond', -2.2, 1.4, '砚池残荷', 0.76],
    ['lotus_pond', 0.8, 2.8, '锦鲤微池', 0.72],
    ['bamboo_grove', -10.8, -10.6, '凤尾修竹', 0.9],
    ['bamboo_grove', 10.6, 10.4, '东南翠竹', 0.88],
    ['tree_maple', 2.8, -9.2, '池畔鸡爪槭', 0.92],
    ['tree_maple', -3.6, 4.6, '砚池丹枫', 0.96],
    ['tree_plum', -5.4, 10.4, '岁寒老蜡梅', 0.88],
    ['tree_plum', 3.4, 8.2, '门内红梅', 0.9],
    ['tree_pine', 10.2, -9.8, '崖上古松', 0.88],
    ['tree_osmanthus', -10.4, 10.2, '庭隅老桂', 0.86],
    ['plant_banana', 2.4, -6.2, '山馆芭蕉', 0.84],
    ['tree_magnolia', 10.4, -1.2, '东墙玉兰', 0.86],
  ]);

  b.add('lantern_stone', 2.2, 7.6, { scale: 0.76 });
  b.add('lantern_stone', -2.8, -5.6, { scale: 0.76 });
  b.add('lantern_stone', 6.2, 6.2, { scale: 0.74 });
  b.add('stone_table', -5.6, -4.6, { scale: 0.78 });

  b.tourPath = [
    [0, 10.2],
    [-5.4, 7.8],
    [-7.6, 1.5],
    [-5.8, -4.5],
    [-2.8, -5.8],
    [3.2, -4.5],
    [7.2, -7.2],
  ];
  b.paintPath(
    [
      [0, 10.5],
      [-7.2, 6.2],
      [-7.2, -5.5],
      [-2.8, -6.2],
      [6.2, 7.8],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '山馆长窗画轴对景',
    '对景',
    [-2.8, 2.0, -6.0],
    [5.4, 2.6, 2.2],
    '坐于括苍山馆长窗前，砚池、湖石立峰与崖壁恰成国画立轴构图。',
  );
  b.addSightline(
    '月洞门框括苍微景',
    '框景',
    [0, 1.6, 14.5],
    [2.5, 2.5, -4.5],
    '立于南墙月洞门外，百余平米园芯竟现千岩万壑之高远气象。',
  );
  b.addSightline(
    '贴水半亭透山亭',
    '夹景',
    [-7.5, 1.9, 1.5],
    [7.2, 3.6, -7.2],
    '由西壁半亭跨越方寸砚池斜仰东北崖巅括苍亭。',
  );

  d.mergeViewpoints(b, [
    {
      name: '贴水半亭仰括苍',
      subtitle: '砚池南岸平览微园山水',
      description: '步入残粒园月洞门立于南庭池畔，砚石微池、青石汀步、太湖立峰、崖巅括苍亭与北轩括苍山馆一览无遗。',
      poeticQuote: '尺幅千里势，方寸涵烟霞。',
      cameraPos: [-1.4, 2.0, 9.6],
      lookAt: [1.6, 2.35, -4.8],
      mode: 'viewpoint',
    },
    {
      name: '山馆长窗画轴',
      subtitle: '画家山水立轴框景',
      description: '立于南门洞视轴，砚石微池、太湖峰石与崖巅括苍亭三层递进成画。',
      poeticQuote: '一窗收残粒，咫尺见括苍。',
      cameraPos: [0, 1.48, 14.65],
      lookAt: [1.2, 2.1, -3.5],
      mode: 'framing',
    },
    {
      name: '括苍亭俯瞰砚池',
      subtitle: '微园高远俯览',
      description: '自东北崖顶括苍亭俯视砚石方池、括苍山馆与贴水半亭曲廊。',
      poeticQuote: '亭小凌石壁，池清鉴画心。',
      cameraPos: [8.8, 6.4, -8.8],
      lookAt: [-2.0, 1.6, 1.5],
      mode: 'viewpoint',
    },
    {
      name: '曲廊半亭转角',
      subtitle: '吴待秋挥毫视角',
      description: '自括苍山馆廊前南望方寸砚池、东南角廊与老梅翠竹，寸土生奇。',
      poeticQuote: '一勺清泉涵月影，半壁奇石卧云根。',
      cameraPos: [-3.2, 2.2, -5.5],
      lookAt: [3.2, 2.0, 3.2],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 5. 遂园 (Sui Yuan / 慕家花园·荫庐)
 * 中央碧池 + 北侧荫庐花厅 + 南岸临池水榭（探水石柱）+ 东山遂初六角亭 + 西北至西南连续漏窗曲廊 + 东南遂初书屋
 */
function buildSuiYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('sy', 24, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Central irregular pond (~28% water)
  b.paintEllipseWorld(-0.4, 0.2, 7.6, 5.8, 'water', 0.14, 2.5);
  // East Taihu hill mound
  b.paintEllipseWorld(10.6, -1.8, 3.6, 4.2, 'mound', 0.13, 1.7);
  b.paintEllipseWorld(-11.0, -10.5, 3.6, 3.2, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(11.4, 11.4, 3.6, 3.2, 'moss', 0.08, 2.3);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('遂园'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  b.add('hall_mandarin', 0, -11.6, {
    name: d.structName(0, '荫庐花厅'),
    plaqueText: d.plaque(1, '荫庐'),
    ...d.couplet(0, '绿树浓荫藏旧庐', '清池明月照初心'),
    rotation: 0,
    scale: 1.05,
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(0, '坐北朝南鸳鸯花厅，前出月台临水赏荷，冬暖夏凉。'),
  });
  placeGroundedWatersideLounge(b, 0.4, 8.2, {
    name: d.structName(1, '临池水榭'),
    plaqueText: '临池水榭',
    coupletUpper: '半潭烟水涵秋月',
    coupletLower: '一枕清风听竹涛',
    rotation: 180,
    scale: 0.98,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '后半稳坐南岸青石台、前半石柱悬探清池碧波，三面花窗洞开。'),
  });
  b.add('pavilion_hex', 10.6, -1.8, {
    name: d.structName(2, '遂初六角亭'),
    plaqueText: '遂初亭',
    yOffset: 0.95,
    rotation: -65,
    scale: 0.95,
    architecturalNote: d.structDesc(2, '踞东侧太湖石主峰之巅，俯瞰全池锦鲤与古樟浓荫。'),
  });
  b.add('study', 11.6, 10.8, {
    name: '遂初书屋',
    plaqueText: '遂初斋',
    rotation: -140,
    scale: 0.88,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '东南隅幽静书斋，隔香樟丹桂呼应临池水榭，收束东南角景深。',
  });

  // Continuous West-to-South & North-East Connected Corridors
  placeGroundedCorridor(b, 'corridor_corner', -13.8, -11.4, { name: '荫庐西转廊', rotation: 0, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -13.8, -6.55, { name: '西侧漏窗曲廊·北', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -13.8, -2.13, { name: '西侧漏窗曲廊·中', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -13.8, 2.29, { name: '西侧漏窗曲廊·南', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_corner', -13.8, 7.14, { name: '西园南转廊', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -8.95, 7.14, { name: '花木南游廊', rotation: 0, scale: 0.94 });

  placeGroundedCorridor(b, 'corridor_corner', 13.8, -11.4, { name: '荫庐东转廊', rotation: -90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 8.95, -11.4, { name: '北岸东连廊', rotation: 0, scale: 0.94 });

  b.add('gate_begonia', -6.2, 10.6, {
    name: '花木小院门',
    plaqueText: '荫深',
    rotation: 28,
    scale: 0.94,
  });
  b.add('wall_lattice', -10.2, 12.6, {
    name: '西南海棠花窗墙',
    rotation: 28,
    scale: 0.9,
    latticePattern: 'begonia',
  });

  placeGroundedBridge(b, 'bridge_zigzag', -0.6, 0.4, {
    name: '遂池九曲桥',
    rotation: 12,
    scale: 0.96,
    architecturalNote: '青石九曲桥凌波横渡遂池，两端稳踏东西青石驳岸。',
  });

  // East Taihu rockery cluster (cleanly separated from 遂初六角亭)
  b.add('rock_cave', 9.2, -6.6, {
    name: '东隅太湖石洞壑',
    yOffset: 0.35,
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 8.2, 2.4, {
    name: '水际瘦石峰',
    scale: 1.06,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -7.4, -5.2, { name: '池西湖石', scale: 0.95 });

  // Ancient Camphor, Ginkgo, Magnolia, Willows & Lotus
  b.addFromDossierFlora(
    [
      [-11.8, -14.2],
      [14.2, 14.2],
      [-14.2, 13.8],
      [14.4, -14.4],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -3.6, -2.4, '池心红莲', 1.12],
    ['lotus_pond', 3.4, 2.2, '荫庐荷影', 1.08],
    ['tree_maple', -7.8, -13.8, '两百年古银杏', 1.25],
    ['tree_maple', -3.0, 11.4, '南庭红枫', 1.16],
    ['tree_plum', 3.2, 11.8, '月门红梅', 1.14],
    ['tree_pine', 14.2, 4.6, '古香樟', 1.24],
    ['tree_willow', -9.2, -5.8, '西岸垂柳', 1.14],
    ['tree_magnolia', 6.4, -14.2, '报春白玉兰', 1.12],
    ['tree_osmanthus', -8.2, 13.6, '庭院金桂', 1.12],
    ['tree_plum', 13.6, -7.8, '假山红梅', 1.08],
    ['bamboo_grove', -15.4, -4.8, '西壁幽篁', 1.15],
    ['bamboo_grove', 15.2, -4.2, '东墙修竹', 1.14],
    ['plant_banana', 6.4, 12.6, '书屋芭蕉', 1.04],
  ]);

  b.add('lantern_stone', -3.5, -7.8);
  b.add('lantern_stone', 3.5, -7.8);
  b.add('lantern_stone', -4.2, 6.8);
  b.add('lantern_stone', 4.6, 6.8);
  b.add('lantern_stone', 8.4, 8.8);
  b.add('stone_table', -9.8, -7.5);
  b.add('stone_table', 7.8, 12.6);

  b.tourPath = [
    [0, 14.8],
    [-6.2, 10.6],
    [-11.8, 2.2],
    [-4.2, 1.2],
    [-0.6, 0.4],
    [3.0, -0.4],
    [10.6, -1.8],
    [0, -8.5],
  ];
  b.paintPath(
    [
      [0, 14.8],
      [-6.2, 10.6],
      [-11.8, 7.14],
      [-11.8, -8.5],
      [0, -8.5],
      [8.5, 10.8],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '荫庐花厅南望水榭',
    '对景',
    [0, 2.2, -8.5],
    [0.4, 2.2, 8.2],
    '荫庐花厅隔碧池九曲桥直对南岸临池水榭，构成南北四面对景主轴。',
  );
  b.addSightline(
    '南门月洞框曲桥',
    '框景',
    [0, 1.65, 20.2],
    [0, 2.2, -2.5],
    '透过南墙满月门框取水榭飞檐、九曲桥与荫庐花厅。',
  );
  b.addSightline(
    '西廊漏窗映六角亭',
    '漏景',
    [-11.8, 1.8, 2.2],
    [10.6, 3.2, -1.8],
    '透过西侧漏窗游廊，东山遂初六角亭隐现于古樟荷影之上。',
  );

  d.mergeViewpoints(b, [
    {
      name: '九曲桥映荫庐',
      subtitle: '东南池岸平眺荫庐花厅',
      description: '立于遂园东南池岸太湖石畔，越过碧波荷池与九曲石桥望向北岸荫庐花厅全景及东山遂初六角亭。',
      poeticQuote: '绿树浓荫藏旧庐，清池明月照初心。',
      cameraPos: [6.4, 2.15, 6.4],
      lookAt: [-0.6, 2.4, -7.8],
      mode: 'viewpoint',
    },
    {
      name: '西廊漏窗映亭',
      subtitle: '南墙月洞框遂园山水',
      description: '自南门月洞门望向临池水榭、九曲桥与北岸荫庐花厅。',
      poeticQuote: '曲桥凌碧镜，疏影入荫庐。',
      cameraPos: [0, 1.48, 19.25],
      lookAt: [0, 2.0, -3.5],
      mode: 'framing',
    },
    {
      name: '荫庐月台临池',
      subtitle: '四面对景主视点',
      description: '立于北侧荫庐花厅月台，临池水榭、九曲桥与遂初六角亭左右拱卫，浓荫蔽日。',
      poeticQuote: '荷风拂旧庐，清影动兰苕。',
      cameraPos: [-1.8, 2.55, -7.8],
      lookAt: [2.8, 1.8, 3.8],
      mode: 'viewpoint',
    },
    {
      name: '六角亭瞰翠荫',
      subtitle: '东山俯览全园',
      description: '登东侧湖石山顶遂初六角亭，古银杏华盖、西侧曲廊与一池碧波尽收眼底。',
      poeticQuote: '登峰临碧镜，浓荫隐尘寰。',
      cameraPos: [12.5, 6.4, -4.5],
      lookAt: [-2.0, 1.8, 1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 6. 塔影园 (Taying Yuan)
 * 核心为宽阔平静的北/中镜池，专为倒映西北虎丘云岩寺塔影：
 * 连续低矮借景北垣、南岸塔影亭、东岸探水山塘水榭与山塘画舫轩、西岸清影四面厅、东南曲桥跨湾与东西连续游廊
 */
function buildTayingYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tyy', 28, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Broad mirror pond occupying center & north-center (~36% water) + SE cove for 东南曲桥
  b.paintEllipseWorld(0.8, -3.2, 10.6, 8.2, 'water', 0.08, 1.4);
  b.paintEllipseWorld(8.2, 5.2, 3.8, 3.0, 'water', 0.08, 2.1);
  // West rockery mound backing 清影四面厅
  b.paintEllipseWorld(-14.0, -9.2, 4.0, 3.6, 'mound', 0.12, 2.3);
  // Low moss borders along north shore & garden edges
  b.paintEllipseWorld(-2.5, -16.8, 11.2, 2.4, 'moss', 0.06, 0.9);
  b.paintEllipseWorld(-14.2, 11.5, 4.2, 4.0, 'moss', 0.08, 1.2);
  b.paintEllipseWorld(13.5, 13.0, 4.0, 3.6, 'moss', 0.08, 1.5);

  placeBoundaryWallsWithLowNorth(b, {
    moonGateOn: 'east',
    moonGatePlaque: d.gatePlaque('塔影园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South 塔影亭 (aligned to look NW across the mirror pond toward Tiger Hill!)
  b.add('pavilion_hex', 1.8, 10.6, {
    name: d.structName(0, '塔影亭'),
    plaqueText: d.plaque(1, '浮屠涵碧'),
    rotation: -35,
    scale: 1.05,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(0, '立于南岸微高石埠，视线直指西北虎丘斜塔与池中倒影。'),
  });
  // East 山塘水榭 cantilevered west over open mirror pond!
  placeGroundedWatersideLounge(b, 12.6, -1.2, {
    name: d.structName(1, '山塘水榭'),
    plaqueText: '山塘船埠',
    coupletUpper: '画舫春风山塘渡',
    coupletLower: '碧波秋月虎丘影',
    rotation: -90,
    scale: 1.02,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '东临清池、前半石柱悬架碧波，外通七里山塘河，再现画舫入园水埠雅事。'),
  });
  // West 清影四面厅
  b.add('hall_main', -13.4, -0.5, {
    name: d.structName(2, '清影四面厅'),
    plaqueText: '清影厅',
    ...d.couplet(0, '一池清镜悬山塔', '七里画船泊柳汀'),
    rotation: 90,
    scale: 1.1,
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(2, '四面落地花窗通透，坐揽满池波光塔色。'),
  });
  // Secondary SE wharf study & NW corner half-pavilion for 4-quadrant parity
  b.add('study', 12.8, 12.8, {
    name: '山塘画舫轩',
    plaqueText: '画船听雨',
    rotation: -140,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '东南水埠清轩，连接山塘东门与塔影亭游线。',
  });
  b.add('pavilion_half', -15.6, -13.6, {
    name: '望塔半亭',
    plaqueText: '望塔',
    rotation: 45,
    scale: 0.9,
    timberFinish: 'chestnut',
  });

  // Continuous SW & NE Connected Galleries (keeping central-NW borrowed pagoda sightline 100% open!)
  placeGroundedCorridor(b, 'corridor_corner', -15.8, 14.2, { name: '西南转角廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -10.75, 14.2, { name: '南岸游廊西段', rotation: 0, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -6.15, 14.2, { name: '南岸游廊东段', rotation: 0, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -15.8, 9.15, { name: '西岸南游廊', rotation: 90, scale: 0.98 });

  placeGroundedCorridor(b, 'corridor_corner', 16.4, -12.6, { name: '观塔转角廊', rotation: -90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.4, -7.55, { name: '东岸观塔廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 11.35, -12.6, { name: '北岸东游廊', rotation: 0, scale: 0.98 });

  // Nine-bend bridge grounded across SE cove (preserving wide central reflection mirror!)
  placeGroundedBridge(b, 'bridge_zigzag', 8.2, 5.2, {
    name: '东南曲桥',
    rotation: 28,
    scale: 0.96,
    architecturalNote: '青石九曲桥凌跨东南荷湾，两端稳接塔影亭岸与山塘东岸。',
  });

  // Low yellow-stone shore & west Taihu rockery framing (cleanly separated from buildings)
  b.add('rock_yellow_hill', -14.0, -9.0, {
    name: '西岸黄石主冈',
    yOffset: 0.5,
    scale: 1.12,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', -11.2, 8.2, {
    name: '西南太湖石矶',
    scale: 1.06,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 7.4, -13.2, { name: '北岸卧石', scale: 0.95 });
  b.add('rock_scatter', -6.2, -13.4, { name: '西北岸石', scale: 0.92 });

  // Low water lilies (never blocking central reflection!) + flanking weeping willows & red maples
  b.addFromDossierFlora(
    [
      [-16.4, 11.2],
      [16.2, 13.2],
      [-16.6, -16.8],
      [16.2, -16.6],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 6.8, 0.8, '东南睡莲', 1.12],
    ['lotus_pond', -4.8, 1.8, '西岸浮莲', 1.08],
    ['tree_willow', -8.8, 11.2, '山塘垂柳', 1.2],
    ['tree_willow', 15.2, -7.8, '船埠柳丝', 1.14],
    ['tree_willow', -10.8, -16.6, '北岸烟柳', 1.12],
    ['tree_maple', -14.6, -4.6, '西坡红枫', 1.16],
    ['tree_maple', 14.2, 3.0, '东埠红枫', 1.16],
    ['tree_plum', 14.4, -3.2, '塔影红梅', 1.14],
    ['tree_plum', 3.4, -16.6, '北岸矮梅', 1.02],
    ['tree_osmanthus', 8.2, 15.2, '南庭古桂', 1.15],
    ['tree_magnolia', 15.8, 8.2, '水埠白玉兰', 1.12],
    ['tree_pine', -16.2, -4.8, '西园古松', 1.18],
    ['bamboo_grove', -17.4, 5.2, '西垣翠竹', 1.16],
    ['bamboo_grove', 17.6, -15.2, '东隅修竹', 1.15],
    ['plant_banana', 15.4, 15.4, '画舫轩芭蕉', 1.05],
  ]);

  b.add('lantern_stone', 12.2, 8.5);
  b.add('lantern_stone', -2.5, 11.8);
  b.add('lantern_stone', 5.2, 10.6);
  b.add('lantern_stone', -9.8, -5.8);
  b.add('lantern_stone', 13.8, -9.8);
  b.add('stone_table', -8.5, 16.4);
  b.add('stone_table', 14.6, 5.6);

  b.tourPath = [
    [16.5, 0],
    [14.2, 2.2],
    [11.4, 3.6],
    [8.2, 5.2],
    [5.0, 6.8],
    [1.8, 10.6],
    [-8.4, 14.2],
    [-10.5, -0.5],
    [-11.5, -12.5],
  ];
  b.paintPath(
    [
      [16.5, 0],
      [14.2, 3.2],
      [11.4, 3.6],
      [5.0, 6.8],
      [1.8, 10.6],
      [-10.8, 14.2],
      [-11.2, 6.2],
      [-10.5, -5.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '塔影亭北借虎丘斜塔',
    '借景',
    [1.8, 2.5, 10.6],
    [-4.5, 6.2, -24.0],
    '自塔影亭越过广阔平镜北望，虎丘云岩寺塔实影与池心倒影上下成双。',
  );
  b.addSightline(
    '东月门框山塘碧镜',
    '框景',
    [22.5, 1.65, 0],
    [-12.5, 2.2, -1.5],
    '立于山塘东门月洞之外，碧波、山塘水榭与清影四面厅尽入圆框。',
  );
  b.addSightline(
    '清影四面厅东望船埠',
    '对景',
    [-10.6, 2.2, -0.5],
    [12.6, 2.3, -1.2],
    '自西岸清影四面厅隔平镜东望山塘水榭与青石船埠。',
  );

  d.mergeViewpoints(b, [
    {
      name: '镜池双映虎丘塔',
      subtitle: '东南池岸借景虎丘斜塔',
      description: '立于塔影园东南滨水台畔西北远眺，开阔镜池、东南曲桥、西岸清影四面厅与天际借景虎丘云岩寺塔全幅入画。',
      poeticQuote: '天光涵古塔，波静双影明。',
      cameraPos: [9.4, 2.15, 9.2],
      lookAt: [-6.8, 4.2, -6.4],
      mode: 'viewpoint',
    },
    {
      name: '塔影亭双塔框景',
      subtitle: '东月门框取塔影明镜池',
      description: '自山塘东门月洞外西望，山塘水榭、开阔明镜池与清影四面厅尽入圆框，北侧低垣远迎虎丘塔影。',
      poeticQuote: '七里山塘棹，归舟入画园。',
      cameraPos: [22.25, 1.48, 0],
      lookAt: [-12.0, 2.2, -1.2],
      mode: 'framing',
    },
    {
      name: '四面厅观水镜',
      subtitle: '西岸轩厅平望池波',
      description: '自清影四面厅东檐俯鉴镜池睡莲、九曲桥与东岸山塘水榭。',
      poeticQuote: '四窗纳水月，一轩满荷风。',
      cameraPos: [-10.0, 2.45, 1.6],
      lookAt: [5.5, 1.8, 1.5],
      mode: 'viewpoint',
    },
    {
      name: '山塘水埠回眸',
      subtitle: '塔影亭北眺虎丘倒影',
      description: '立于南岸塔影亭北阶前，越过平静镜池直望西北虎丘山塔方位与清影四面厅。',
      poeticQuote: '曲桥通柳岸，画舫映清波。',
      cameraPos: [1.8, 2.45, 6.8],
      lookAt: [-2.8, 3.6, -14.0],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 7. 万氏花园 (Wanshi Huayuan)
 * 王洗马巷前宅后园：南/西侧水磨青砖雕花门楼正厅与桂影鸳鸯厅（courtyard_hall）+ 连续隔墙月门 + 东北口袋池拱桥、东隅观石亭、静雅书轩与连续游廊
 */
function buildWanshiHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('wshy', 24, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // NE rectangular open pond matching Wanshi Garden's signature pool & winding corridor
  b.fillRect(5, 14, 10, 19, 'water');
  b.paintEllipseWorld(6.6, -5.6, 5.2, 4.4, 'water', 0.08, 2.8);
  b.paintEllipseWorld(11.6, -11.6, 3.2, 3.0, 'mound', 0.12, 1.4);
  b.paintEllipseWorld(-11.2, -9.8, 4.6, 4.2, 'moss', 0.08, 1.9);
  b.paintEllipseWorld(11.8, 10.2, 4.2, 3.8, 'moss', 0.08, 2.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('耕读传家'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South & West formal courtyard_hall mansion axis (砖雕门楼 + 桂影鸳鸯厅)
  b.add('hall_main', -3.8, 12.2, {
    name: d.structName(0, '万氏砖雕门楼正厅'),
    plaqueText: '耕读传家',
    ...d.couplet(0, '门迎洗马千年巷', '庭蓄吴中一脉香'),
    rotation: 180,
    scale: 1.04,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '水磨青砖雕刻戏文人物门楼衔接南轴礼制大厅。'),
  });
  b.add('hall_mandarin', -7.4, 0.8, {
    name: d.structName(1, '桂影鸳鸯厅'),
    plaqueText: d.plaque(1, '静雅轩'),
    coupletUpper: '静听秋桂落清池',
    coupletLower: '雅对湖峰读古书',
    rotation: 90,
    scale: 1.0,
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(1, '一厅两分，西观内庭丹桂、东揽后园湖石清池。'),
  });

  // Continuous inner brick-carved dividing wall + moon gate separating mansion & east garden
  b.add('wall_white', -0.2, -13.6, { rotation: 90, scale: 0.96, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -0.2, -9.2, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('wall_lattice', -0.2, -4.8, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('wall_lattice', -0.2, -0.4, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('gate_moon', -0.2, 4.2, {
    name: '砖雕仪门',
    plaqueText: '桂影',
    rotation: 90,
    scale: 0.98,
  });
  b.add('wall_lattice', -0.2, 8.8, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('wall_white', -0.2, 13.4, { rotation: 90, scale: 0.96, visualVariant: 'cloud_wall' });

  // East & North Garden: 贴墙半亭 + 东隅观石亭 + SE 静雅书轩 + 洗马青石拱桥
  b.add('pavilion_half', 4.4, -13.8, {
    name: d.structName(2, '贴墙半亭'),
    plaqueText: '静听风',
    rotation: 0,
    scale: 0.9,
    architecturalNote: '紧贴北墙临池而筑，半亭借粉墙虚构完整亭韵。',
  });
  b.add('pavilion_hex', 11.6, -11.6, {
    name: '东隅观石亭',
    plaqueText: '涵秀',
    yOffset: 0.72,
    rotation: -45,
    scale: 0.9,
  });
  b.add('study', 9.6, 10.8, {
    name: '静雅书轩',
    plaqueText: '静雅书轩',
    rotation: -145,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '东南静院书斋，掩映丹桂芭蕉之间，收束东南角建筑构图。',
  });
  placeGroundedBridge(b, 'bridge_arch', 6.2, -5.6, {
    name: '洗马小拱桥',
    rotation: 12,
    scale: 0.86,
    architecturalNote: '青石单孔小拱桥跨东北口袋池，两端稳踏青石汀岸。',
  });

  // Continuous NW & East Connected Corridors (all 4 quadrants architecturally framed!)
  placeGroundedCorridor(b, 'corridor_corner', -13.8, -12.6, { name: '北垣西转廊', rotation: 0, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -9.06, -12.6, { name: '北垣曲廊西段', rotation: 0, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -4.74, -12.6, { name: '北垣曲廊东段', rotation: 0, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -13.8, -7.86, { name: '西庭北游廊', rotation: 90, scale: 0.92 });

  placeGroundedCorridor(b, 'corridor_corner', 14.2, 5.2, { name: '东园南转廊', rotation: 180, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 9.46, 5.2, { name: '静雅北连廊', rotation: 0, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 14.2, 0.46, { name: '洗马东曲廊南段', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 14.2, -3.86, { name: '洗马东曲廊北段', rotation: 90, scale: 0.92 });

  // NE Taihu peak outcrop & scatter stones (zero clipping!)
  b.add('rock_taihu_peak', 10.8, -4.6, {
    name: '太湖石立峰',
    scale: 1.18,
    rockeryType: '太湖石',
  });
  b.add('rock_cave', 3.0, -9.8, {
    name: '北岸叠石洞',
    scale: 0.94,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 2.2, -3.4, { name: '池畔湖石', scale: 0.9 });

  // Flora: Osmanthus, Crape Myrtle, Wax Plum, Banana, Bamboo, Lotus (clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-12.6, 11.4],
      [4.2, 13.8],
      [-13.6, 5.2],
      [14.2, 13.6],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 3.4, -6.2, '东北荷影', 1.02],
    ['lotus_pond', 9.0, -5.2, '池鱼映石', 0.98],
    ['tree_osmanthus', -11.4, -5.2, '百年丹桂', 1.2],
    ['tree_plum', 14.6, -8.2, '深院老蜡梅', 1.1],
    ['plant_banana', 3.6, 10.4, '粉墙芭蕉', 1.08],
    ['tree_maple', 7.8, -14.2, '东北红枫', 1.12],
    ['tree_magnolia', -12.8, 14.2, '前庭白玉兰', 1.12],
    ['tree_willow', 2.4, -8.8, '口袋池垂柳', 1.14],
    ['bamboo_grove', -15.0, -14.4, '西隅修竹', 1.15],
    ['bamboo_grove', 15.2, 9.6, '书轩翠竹', 1.14],
  ]);

  b.add('lantern_stone', 3.2, 5.8);
  b.add('lantern_stone', -3.5, -6.2);
  b.add('lantern_stone', 2.4, -1.6);
  b.add('lantern_stone', 9.2, -7.8);
  b.add('lantern_stone', 5.8, 12.2);
  b.add('stone_table', 6.4, 8.2);
  b.add('stone_table', -8.8, -8.6);

  b.tourPath = [
    [-3.8, 15.5],
    [-3.5, 8.2],
    [-0.2, 4.2],
    [3.2, 2.2],
    [3.2, -4.8],
    [6.2, -5.6],
    [9.2, -6.4],
    [11.6, -11.6],
    [9.6, 7.6],
  ];
  b.paintPath(
    [
      [-3.8, 15.5],
      [-0.2, 4.2],
      [3.2, 2.2],
      [3.2, -4.8],
      [9.2, -6.4],
      [11.6, -10.2],
      [9.6, 8.2],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '桂影鸳鸯厅对湖峰',
    '对景',
    [-4.2, 2.2, 0.8],
    [10.6, 2.8, -1.4],
    '自桂影鸳鸯厅东窗透过仪门斜望东北太湖石立峰与池水。',
  );
  b.addSightline(
    '仪门月洞框口袋池',
    '框景',
    [-3.4, 1.65, 4.2],
    [8.2, 2.4, -7.2],
    '透过内院砖雕月洞门框取东北口袋池拱桥与观石亭角。',
  );
  b.addSightline(
    '半亭曲廊望湖石',
    '夹景',
    [4.4, 2.1, -12.0],
    [10.6, 2.6, -1.4],
    '自北垣贴墙半亭南望洗马小拱桥、太湖立峰与静雅书轩。',
  );

  d.mergeViewpoints(b, [
    {
      name: '洗马拱桥映半亭',
      subtitle: '方池南岸平望湖峰曲廊',
      description: '立于万氏后园方形碧池南岸，洗马小拱桥、太湖石立峰、洗马东曲廊、北岸古木与观石亭全景洞开。',
      poeticQuote: '小桥浮碧水，半亭倚粉墙。',
      cameraPos: [5.4, 2.1, 2.6],
      lookAt: [7.6, 2.2, -9.8],
      mode: 'viewpoint',
    },
    {
      name: '花厅窗对湖峰',
      subtitle: '砖雕门洞框东园池石',
      description: '立于西宅仪门月洞前，透过圆洞框取东北口袋池拱桥、太湖石立峰与丹桂疏影。',
      poeticQuote: '一窗收瘦石，满院挹丹桂。',
      cameraPos: [-3.5, 1.65, 4.2],
      lookAt: [8.0, 2.2, -6.2],
      mode: 'framing',
    },
    {
      name: '砖雕门楼仪庭',
      subtitle: '南轴宅第仰瞻',
      description: '立于南院青砖天井仰望水磨砖雕门楼与桂影鸳鸯厅层叠屋脊。',
      poeticQuote: '青砖镌岁月，深巷守书香。',
      cameraPos: [4.8, 2.8, 13.5],
      lookAt: [-5.5, 3.0, 2.5],
      mode: 'viewpoint',
    },
    {
      name: '半亭曲廊望池',
      subtitle: '东北高隅俯览全园',
      description: '自东北观石亭俯瞰洗马拱桥、桂影鸳鸯厅、静雅书轩与王洗马巷深宅格局。',
      poeticQuote: '廊回花影细，石静水波平。',
      cameraPos: [14.2, 7.6, -13.2],
      lookAt: [-2.5, 2.0, 3.0],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 8. 慕园 (Mu Yuan)
 * 富仁坊巷民国中西合璧小园：北立慕园主洋楼（courtyard_hall）+ 西岸探水映石水榭 + 锦鲤池青石小拱桥 + 东南小筑观亭 + 东北清音半亭与连续曲廊
 */
function buildMuYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('my', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Central-south ecological koi pond
  b.paintEllipseWorld(0.6, 1.8, 5.6, 4.4, 'water', 0.12, 1.9);
  // SE Taihu rockery mound
  b.paintEllipseWorld(8.8, 7.6, 3.0, 2.8, 'mound', 0.12, 2.5);
  b.paintEllipseWorld(-9.5, -8.5, 3.0, 2.6, 'moss', 0.08, 1.2);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('慕园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // North Republican Villa 慕园主洋楼
  b.add('tower', 0, -9.8, {
    name: d.structName(0, '慕园主洋楼'),
    plaqueText: '慕园',
    rotation: 0,
    scale: 1.0,
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '二层民国青砖红瓦小洋楼，设弧形门廊与彩色压花玻璃门窗。'),
  });
  // West 映石水榭 cantilevered east over koi pond!
  placeGroundedWatersideLounge(b, -6.8, 1.6, {
    name: d.structName(1, '映石水榭'),
    plaqueText: '清音',
    ...d.couplet(0, '巷深不觉市声沸', '园小能容云影栖'),
    rotation: 90,
    scale: 0.9,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '后基稳坐西岸、前柱探入锦鲤碧池，三面支摘窗轻巧灵透。'),
  });
  // SE 小筑观亭 on Taihu rockery
  b.add('pavilion_square', 8.8, 7.6, {
    name: d.structName(2, '小筑观亭'),
    plaqueText: '小筑亭',
    yOffset: 0.8,
    rotation: -45,
    scale: 0.88,
    timberFinish: 'vermilion',
  });
  // NE 清音半亭 framing east-north courtyard
  b.add('pavilion_half', 10.8, -5.8, {
    name: '清音半亭',
    plaqueText: d.plaque(1, '清音阁'),
    rotation: -90,
    scale: 0.86,
    timberFinish: 'chestnut',
  });

  // Grounded Qing-stone arch bridge spanning koi pond
  placeGroundedBridge(b, 'bridge_arch', 0.6, 1.8, {
    name: '锦鲤小石桥',
    rotation: 0,
    scale: 0.84,
    architecturalNote: '袖珍单孔青石拱桥跨锦鲤清池，西连映石水榭、东通东南太湖石崖。',
  });

  // Continuous West NW-SW & East galleries (zero isolated corridor stubs!)
  placeGroundedCorridor(b, 'corridor_corner', -11.2, -9.8, { name: '西北转角廊', rotation: 0, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -6.77, -9.8, { name: '洋楼西连廊', rotation: 0, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -11.2, -5.37, { name: '西垣曲尺廊·北', rotation: 90, scale: 0.86 });

  placeGroundedCorridor(b, 'corridor_corner', -11.2, 10.2, { name: '西南转角廊', rotation: 90, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -11.2, 5.77, { name: '西垣曲尺廊·南', rotation: 90, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -6.77, 10.2, { name: '南庭短廊', rotation: 0, scale: 0.86 });

  placeGroundedCorridor(b, 'corridor_straight', 11.2, -1.2, { name: '东垣红枫廊', rotation: 90, scale: 0.86 });

  // SE Taihu rockery (cleanly separated from 小筑观亭)
  b.add('rock_cave', 7.6, 2.4, {
    name: '东南太湖石洞壑',
    scale: 0.94,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 4.6, 9.6, {
    name: '观亭太湖立峰',
    scale: 0.98,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.2, -3.5, { name: '池北置石', scale: 0.88 });

  // Flora: Red Maple, Plum, Magnolia, Osmanthus, Willow, Bamboo, Lotus (clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [10.2, -10.8],
      [-11.8, 12.0],
      [11.6, 11.2],
      [-11.4, -12.0],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -1.8, -0.4, '锦鲤生态莲', 0.9],
    ['lotus_pond', 3.0, 4.2, '池东睡莲', 0.86],
    ['tree_maple', 7.8, -8.8, '红砖映丹枫', 1.08],
    ['tree_plum', 4.2, -5.6, '洋楼老梅', 1.02],
    ['tree_magnolia', -6.2, -6.2, '老白玉兰', 1.04],
    ['tree_osmanthus', 11.2, 4.8, '八十年金桂', 1.08],
    ['tree_willow', -9.2, 6.2, '池岸垂柳', 1.06],
    ['tree_pine', -5.8, -11.6, '慕园古柏', 1.14],
    ['bamboo_grove', -12.2, 2.2, '西墙修竹', 1.05],
    ['bamboo_grove', 12.2, -9.8, '清音翠竹', 1.06],
    ['plant_banana', -3.4, 10.6, '南庭芭蕉', 0.98],
  ]);

  b.add('lantern_stone', -2.8, 7.2, { scale: 0.86 });
  b.add('lantern_stone', 3.2, -6.2, { scale: 0.86 });
  b.add('lantern_stone', 4.2, 5.8, { scale: 0.84 });
  b.add('lantern_stone', -3.4, -6.2, { scale: 0.84 });
  b.add('stone_table', -7.2, 7.6, { scale: 0.86 });
  b.add('stone_table', 7.6, -5.6, { scale: 0.84 });

  b.tourPath = [
    [0, 12.2],
    [-4.2, 8.6],
    [-6.2, 5.4],
    [-2.6, 1.8],
    [0.6, 1.8],
    [3.8, 1.8],
    [8.8, 7.6],
    [7.8, -3.5],
    [0, -6.2],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [-5.6, 7.8],
      [-3.0, 1.8],
      [4.2, 1.8],
      [7.8, -4.5],
      [0, -6.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '洋楼南望锦鲤池亭',
    '对景',
    [0, 3.2, -7.2],
    [8.8, 2.8, 7.6],
    '自慕园主洋楼二层彩窗俯瞰生态锦鲤池、青石小桥与东南太湖石观亭。',
  );
  b.addSightline(
    '南门月洞框民国小楼',
    '框景',
    [0, 1.65, 16.8],
    [0, 3.4, -9.8],
    '透过南墙月洞门，池水拱桥、红枫与北侧民国青砖洋楼尽收画框。',
  );
  b.addSightline(
    '映石水榭东望石洞',
    '漏景',
    [-4.8, 2.1, 1.6],
    [7.6, 2.4, 2.4],
    '自西侧映石水榭跨池东望锦鲤石桥、太湖石假山洞壑与丹桂。',
  );

  d.mergeViewpoints(b, [
    {
      name: '慕园池桥望洋楼',
      subtitle: '西南池畔望洋楼石山',
      description: '立于慕园西南碧池岸畔斜望锦鲤青石小拱桥、茂林太湖石假山、清音半亭与北侧民国主洋楼。',
      poeticQuote: '巷深不觉市声沸，园小能容云影栖。',
      cameraPos: [-4.8, 2.1, 7.6],
      lookAt: [3.2, 2.6, -4.2],
      mode: 'viewpoint',
    },
    {
      name: '彩窗框赏石池',
      subtitle: '南门圆洞框小楼与石池',
      description: '立于南墙月洞门外向内凝望，锦鲤池拱桥、太湖石峰与民国主洋楼层叠入画。',
      poeticQuote: '花窗滤旧梦，枫影照清池。',
      cameraPos: [0, 1.48, 16.25],
      lookAt: [0.5, 2.2, -4.5],
      mode: 'framing',
    },
    {
      name: '角亭望红瓦洋楼',
      subtitle: '中西对望视角',
      description: '自东南假山小筑观亭北望，苏式亭檐与民国青砖洋楼形成典雅对话。',
      poeticQuote: '黛瓦衔红楼，小园藏风华。',
      cameraPos: [10.4, 5.4, 9.2],
      lookAt: [-1.5, 3.2, -5.5],
      mode: 'viewpoint',
    },
    {
      name: '水榭廊下观锦鲤',
      subtitle: '西榭临波静赏',
      description: '立于西侧映石水榭南岸，一池锦鲤拱桥与东南石峰红枫映入水镜。',
      poeticQuote: '一廊幽翠色，半池锦鳞游。',
      cameraPos: [-5.8, 2.3, 5.8],
      lookAt: [4.8, 2.0, 0.8],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 9. 吴家花园 (Wujia Huayuan)
 * 东宅西园中西双栖：东侧吴氏青砖洋楼与前厅（courtyard_hall）+ 连续隔墙月门 + 西侧枕石花厅、古樟石亭、西池拱桥与连续西廊
 */
function buildWujiaHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('wjhy', 22, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // West classical garden pond
  b.paintEllipseWorld(-5.8, 1.5, 5.8, 4.8, 'water', 0.13, 2.4);
  // NW hill mound for 古樟石亭
  b.paintEllipseWorld(-9.8, -9.4, 3.5, 3.2, 'mound', 0.12, 1.6);
  // East villa lawn court
  b.paintEllipseWorld(8.5, 6.2, 4.6, 4.4, 'moss', 0.06, 0.8);
  b.paintEllipseWorld(-10.5, 11.2, 3.8, 3.4, 'moss', 0.08, 1.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('吴氏旧庐'),
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // Continuous dividing lattice wall + moon gate separating East Villa & West Garden
  b.add('wall_white', 1.8, -12.6, { rotation: 90, scale: 0.96, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', 1.8, -8.2, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('wall_lattice', 1.8, -3.8, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('gate_moon', 1.8, 1.0, { name: '中西隔院月门', plaqueText: '清樾', rotation: 90, scale: 0.98 });
  b.add('wall_lattice', 1.8, 5.6, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('wall_lattice', 1.8, 10.0, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('wall_white', 1.8, 13.8, { rotation: 90, scale: 0.92, visualVariant: 'cloud_wall' });

  // East Republican Blue-Brick Villa 吴氏青砖洋楼 + East Front Hall
  b.add('tower', 8.8, -4.6, {
    name: d.structName(0, '吴氏青砖洋楼'),
    plaqueText: '吴氏旧庐',
    rotation: -90,
    scale: 1.02,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '清水青砖外墙饰红砖线脚与铸铁花饰阳台，民初中西融合典范。'),
  });
  b.add('hall_main', 8.8, 10.4, {
    name: '东路前厅门堂',
    plaqueText: '敦伦',
    coupletUpper: '东巷旧庐传礼乐',
    coupletLower: '西园青石伴烟霞',
    rotation: 180,
    scale: 0.9,
    visualVariant: 'courtyard_hall',
  });

  // West Classical Garden: 枕石花厅 + 古樟石亭 + 西池青石拱桥 + Continuous West & NE Galleries
  b.add('hall_mandarin', -8.6, 10.4, {
    name: d.structName(1, '枕石花厅'),
    plaqueText: d.plaque(1, '清樾轩'),
    ...d.couplet(0, '古樟深荫藏洋馆', '瘦石清池隐画廊'),
    rotation: 148,
    scale: 0.94,
    timberFinish: 'nanmu',
    architecturalNote: d.structDesc(1, '四面落地格扇长窗，临水赏石听荷。'),
  });
  b.add('pavilion_hex', -9.8, -9.4, {
    name: d.structName(2, '古樟石亭'),
    plaqueText: '古樟亭',
    yOffset: 0.85,
    rotation: 45,
    scale: 0.92,
    architecturalNote: d.structDesc(2, '隐于百年古香樟树荫与太湖石假山之间。'),
  });
  placeGroundedBridge(b, 'bridge_arch', -5.8, 1.5, {
    name: '西池青石拱桥',
    rotation: 0,
    scale: 0.88,
    architecturalNote: '单孔青石拱桥稳跨西园清池，东连隔院月门、西接曲廊花荫。',
  });

  // Continuous West Wall Gallery & East North Gallery
  placeGroundedCorridor(b, 'corridor_corner', -13.4, -11.4, { name: '西园北转廊', rotation: 0, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', -13.4, -6.87, { name: '西墙游廊北段', rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', -13.4, -2.73, { name: '西墙游廊中段', rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', -13.4, 1.41, { name: '西墙游廊南段', rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_corner', -13.4, 5.94, { name: '西园南转廊', rotation: 90, scale: 0.88 });

  placeGroundedCorridor(b, 'corridor_corner', 13.4, -12.4, { name: '洋楼北转廊', rotation: -90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 8.87, -12.4, { name: '东宅北连廊', rotation: 0, scale: 0.88 });

  // West & East courtyard focal Taihu/Huangshi rockery clusters (cleanly separated from buildings!)
  b.add('rock_cave', -5.6, -5.6, {
    name: '北端太湖石假山',
    yOffset: 0.3,
    scale: 1.0,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -2.0, 5.4, {
    name: '枕石立峰',
    scale: 1.04,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 4.4, -1.6, {
    name: '旧庐太湖奇峰',
    scale: 1.16,
    rockeryType: '太湖石',
  });
  b.add('rock_yellow_hill', 11.4, 2.4, {
    name: '东庭黄石叠崖',
    scale: 1.08,
    rockeryType: '黄石',
  });
  b.add('rock_cave', 9.8, 1.4, {
    name: '旧庐湖石叠群',
    scale: 0.94,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', -9.4, -2.6, { name: '西岸湖石', scale: 0.9 });

  // Ancient Camphor + Four-Season Flora (lotus clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [12.2, 4.5],
      [-12.2, -14.2],
      [12.6, -14.0],
      [-2.5, -13.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -7.8, -0.8, '西池夏荷', 1.0],
    ['lotus_pond', -3.6, 3.8, '曲池荷影', 0.96],
    ['tree_pine', -11.4, -5.8, '百年古香樟', 1.3],
    ['tree_willow', -9.6, 4.2, '西岸垂柳', 1.12],
    ['tree_osmanthus', 4.8, -11.4, '洋楼老金桂', 1.15],
    ['tree_magnolia', 13.2, -1.8, '庭前白玉兰', 1.12],
    ['tree_maple', 6.2, -3.4, '东庭丹枫', 1.14],
    ['tree_plum', 6.4, 3.4, '旧庐红梅', 1.1],
    ['tree_maple', -1.8, -11.2, '西园红枫', 1.1],
    ['tree_plum', -13.6, 12.2, '茶梅红梅', 1.05],
    ['plant_banana', -3.2, 11.4, '花厅芭蕉', 1.02],
    ['bamboo_grove', 13.4, 11.8, '东庭翠竹', 1.1],
    ['bamboo_grove', -14.4, -14.0, '西院修竹', 1.12],
  ]);

  b.add('lantern_stone', 7.4, 2.2);
  b.add('lantern_stone', -4.2, -9.6);
  b.add('lantern_stone', -8.8, 5.8);
  b.add('lantern_stone', 5.2, -8.2);
  b.add('lantern_stone', 5.2, 12.6);
  b.add('stone_table', 8.5, 4.8);
  b.add('stone_table', -5.2, -10.8);

  b.tourPath = [
    [8.8, 14.0],
    [8.5, 4.8],
    [1.8, 1.0],
    [-2.4, 1.5],
    [-5.8, 1.5],
    [-9.2, 1.5],
    [-8.6, 7.2],
    [-9.8, -9.4],
  ];
  b.paintPath(
    [
      [8.8, 14.0],
      [5.5, 1.0],
      [1.8, 1.0],
      [-2.4, 1.5],
      [-9.4, 1.5],
      [-9.8, -6.5],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '月洞门中西互借',
    '框景',
    [-2.4, 1.65, 1.0],
    [8.8, 3.2, -4.6],
    '透过西园花墙月洞门东望，吴氏青砖洋楼拱券在竹石掩映下入画。',
  );
  b.addSightline(
    '枕石花厅望古樟石亭',
    '对景',
    [-8.2, 2.2, 7.2],
    [-9.8, 3.2, -9.4],
    '自枕石花厅隔青石拱桥北望百年古香樟与山巅石亭。',
  );
  b.addSightline(
    '洋楼西望西园山水',
    '借景',
    [6.2, 4.2, -4.6],
    [-8.6, 2.4, 2.5],
    '自洋楼二层阳台西眺西侧拱桥池沼与枕石花厅飞檐。',
  );

  d.mergeViewpoints(b, [
    {
      name: '旧庐庭石赏洋楼',
      subtitle: '东庭平眺吴氏旧庐与黄石叠峰',
      description: '步过花墙月门立于东庭院内，吴氏旧庐青砖洋楼完整立面与苍峻黄石太湖石叠峰群尽展眼前。',
      poeticQuote: '东巷旧庐传礼乐，西园青石伴烟霞。',
      cameraPos: [3.6, 2.1, 6.2],
      lookAt: [8.6, 3.0, -3.6],
      mode: 'viewpoint',
    },
    {
      name: '月洞门中西互借',
      subtitle: '跨界月洞框景',
      description: '立于西园清池东畔望穿花墙月洞门，东侧吴氏青砖洋楼与玉兰古木恰入画框。',
      poeticQuote: '一门分今古，石影伴红砖。',
      cameraPos: [-0.55, 1.48, 1.0],
      lookAt: [9.2, 2.3, 0.2],
      mode: 'framing',
    },
    {
      name: '枕石花厅临波',
      subtitle: '西园池石拱桥平眺',
      description: '立于枕石花厅阶前北望西池青石拱桥、太湖石假山与百年古樟石亭。',
      poeticQuote: '古樟摇水影，清风入枕石。',
      cameraPos: [-8.0, 2.35, 6.8],
      lookAt: [-6.8, 2.2, -5.5],
      mode: 'viewpoint',
    },
    {
      name: '洋楼阳台俯全园',
      subtitle: '东楼西园高览',
      description: '自东南高处俯瞰吴氏青砖洋楼与西侧拱桥山水雅园全貌。',
      poeticQuote: '登楼收翠色，弄底自林泉。',
      cameraPos: [13.5, 8.8, 12.8],
      lookAt: [-2.5, 2.0, -1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 10. 绣园 (Xiu Yuan)
 * 840㎡ 精致巷陌袖珍私园（gridSize: 18）：
 * 北侧补绣轩、东壁绣云半亭与湖石、西壁连续L形穿花小廊、东南角廊、中心锦水曲桥稳落两岸
 */
function buildXiuYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('xy_lane', 18, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Lush organic rock-rimmed central-west & south-center pond (distinct from #048!)
  b.paintEllipseWorld(-1.2, 1.6, 5.6, 4.6, 'water', 0.17, 3.1);
  b.paintEllipseWorld(2.8, -1.0, 3.8, 3.2, 'water', 0.15, 1.7);
  b.paintEllipseWorld(-7.0, -4.8, 2.6, 2.6, 'mound', 0.12, 1.9);
  // Crisp courtyard paving strictly around north hall, SE entry terrace & west gallery
  b.paintEllipseWorld(2.4, -8.4, 4.4, 2.8, 'paving', 0.05, 0.8);
  b.paintEllipseWorld(5.8, 7.8, 4.2, 3.0, 'paving', 0.06, 1.2);
  b.paintEllipseWorld(0, 10.6, 3.6, 2.0, 'paving', 0.04, 1.5);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('绣园'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // North-East 补绣轩 angled gracefully to embrace the organic rock-rimmed pond
  b.add('study', 2.4, -8.4, {
    name: d.structName(0, '补绣轩'),
    plaqueText: d.plaque(1, '补绣轩'),
    ...d.couplet(0, '针引春光描翠竹', '池收花影入清轩'),
    rotation: -18,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(0, '北窗纳柔光，前临有机湖石锦水池，最宜苏绣辨色劈丝与凭窗赏景。'),
  });
  // East 绣云半亭 overlooking the pond & Taihu peak
  b.add('pavilion_half', 9.2, 1.6, {
    name: d.structName(1, '绣云半亭'),
    plaqueText: '绣云',
    rotation: -90,
    scale: 0.86,
    architecturalNote: d.structDesc(1, '紧倚东侧花墙，飞檐如蝶翼轻扬，与池西耸立湖石峰隔水相望。'),
  });

  // Curved waterside West & NW 穿花小廊 embracing the pond (distinct silhouette from #048!)
  placeGroundedCorridor(b, 'corridor_corner', -9.4, -8.6, { name: '穿花北转廊', rotation: 0, scale: 0.84, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_straight', -5.08, -8.6, { name: '补绣西连廊', rotation: 0, scale: 0.84, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_straight', -9.4, -4.28, { name: d.structName(2, '穿花小廊·北'), rotation: 90, scale: 0.84, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_straight', -9.4, -0.33, { name: '穿花水廊·中', rotation: 90, scale: 0.84, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_straight', -9.4, 3.62, { name: '穿花小廊·南', rotation: 90, scale: 0.84, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_corner', -9.4, 7.94, { name: '穿花南转廊', rotation: 90, scale: 0.84, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_straight', -5.08, 7.94, { name: '南庭海棠廊', rotation: 0, scale: 0.84, latticePattern: 'begonia' });

  // Stepping stones skimming the south-east cove (keeping the main pond mirror open!)
  b.add('stepping_stones', 2.4, 2.8, {
    name: '锦水青石汀步',
    rotation: -22,
    scale: 0.84,
  });

  // Prominent vertical Taihu peak centerpiece + organic lakeside rock rim (zero building clipping!)
  b.add('rock_taihu_peak', -4.8, -2.6, {
    name: '绣园云峰立石',
    scale: 1.24,
    rockeryType: '太湖石',
  });
  b.add('rock_cave', -6.8, -5.2, {
    name: '穿花湖石洞崖',
    yOffset: 0.35,
    scale: 0.92,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -5.6, 1.4, { name: '西岸叠湖石', scale: 0.96, rockeryType: '太湖石' });
  b.add('rock_scatter', 6.4, -3.6, { name: '东岸护池石', scale: 0.92, rockeryType: '太湖石' });
  b.add('rock_scatter', -1.8, 5.8, { name: '南岸湖石驳岸', scale: 0.88, rockeryType: '太湖石' });

  // Lush Botanical Embroidery Palette (西府海棠、芭蕉、老桂、竹、枫、梅、莲)
  addSeasonalComplements(b, [
    ['lotus_pond', -0.8, 1.0, '锦水红莲', 0.88],
    ['lotus_pond', 2.6, -1.6, '碧池睡莲', 0.84],
    ['tree_plum', 7.4, -6.2, '西府海棠', 1.02],
    ['plant_banana', -6.2, 9.8, '粉墙芭蕉', 0.98],
    ['tree_osmanthus', 8.8, 6.2, '庭隅百年桂', 1.02],
    ['tree_maple', -7.2, -10.4, '穿花红枫', 0.98],
    ['bamboo_grove', -10.8, -10.2, '穿花翠竹', 1.04],
    ['bamboo_grove', 10.6, -2.4, '绣云修篁', 1.02],
    ['tree_pine', 10.2, -10.2, '东北古柏', 0.98],
    ['tree_magnolia', -1.8, -10.4, '轩畔白玉兰', 0.96],
  ]);

  b.add('lantern_stone', 4.6, 4.8, { scale: 0.78 });
  b.add('lantern_stone', -1.8, -5.6, { scale: 0.78 });
  b.add('lantern_stone', 6.2, 0.2, { scale: 0.76 });
  b.add('stone_table', 6.6, 9.2, { scale: 0.8 });

  b.tourPath = [
    [0, 10.5],
    [5.8, 7.6],
    [2.4, 2.8],
    [-6.6, 4.2],
    [-7.4, 0.2],
    [2.4, -5.6],
  ];
  b.paintPath(
    [
      [0, 10.5],
      [5.8, 7.6],
      [6.4, 1.6],
      [2.4, -5.6],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '补绣轩南望云峰池水',
    '对景',
    [2.4, 2.0, -5.8],
    [-4.8, 2.6, -2.6],
    '坐于补绣轩中透过海棠长窗俯瞰有机湖石碧池、耸立云峰与穿花水廊。',
  );
  b.addSightline(
    '南岸望云峰曲廊',
    '借景',
    [6.4, 2.0, 7.2],
    [-4.8, 2.6, -2.6],
    '立于东南池畔越过荷池汀步，奇峭太湖石立峰、西岸穿花水廊与补绣轩浑成苏绣画幅。',
  );
  b.addSightline(
    '南门月洞窥绣园',
    '框景',
    [0, 1.65, 14.5],
    [0, 2.1, -6.5],
    '立于南墙月洞门外，一池锦水、云峰立石与补绣轩纤毫入画。',
  );

  d.mergeViewpoints(b, [
    {
      name: '锦水池畔望云峰',
      subtitle: '东南池岸全景主视点',
      description: '立于绣园东南池畔，有机湖石碧池铺展眼前，左岸太湖云峰高耸伴穿花曲廊，北侧补绣轩掩映海棠翠竹。',
      poeticQuote: '针引春光描翠竹，池收花影入清轩。',
      cameraPos: [6.4, 1.95, 7.2],
      lookAt: [-1.8, 2.35, -3.8],
      mode: 'viewpoint',
    },
    {
      name: '穿花漏窗团扇景',
      subtitle: '南门圆洞框取锦水微景',
      description: '立于马医科南墙月洞门前，绣云半亭、云峰立石与补绣轩宛如一帧双面苏绣团扇。',
      poeticQuote: '一窗如绣绷，花石自成图。',
      cameraPos: [0, 1.65, 14.8],
      lookAt: [-0.5, 2.1, -3.5],
      mode: 'framing',
    },
    {
      name: '补绣轩窗揽全园',
      subtitle: '花厅雅赏全园池石',
      description: '自补绣轩前檐南望，有机湖石清池、西府海棠与西岸穿花曲廊细工毕现。',
      poeticQuote: '轩明纳春色，锦绣满庭芳。',
      cameraPos: [1.6, 2.25, -5.8],
      lookAt: [-2.4, 1.8, 3.2],
      mode: 'viewpoint',
    },
    {
      name: '绣云半亭俯池花',
      subtitle: '东壁半亭贴水精览',
      description: '自东南高处斜瞰绣云半亭、穿花水廊与太湖云峰全景。',
      poeticQuote: '半亭浮锦水，细雨润幽篁。',
      cameraPos: [10.4, 5.6, 9.2],
      lookAt: [-2.2, 1.8, -1.8],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 第二批名录（18座 · 常熟/昆山/吴江/姑苏/吴中/虎丘）
// ============================================================================

/**
 * 11. 兴福禅寺 (Xingfu Chansi)
 * 常熟虞山北麓破龙涧山地禅寺园林：
 * 阶梯式山势、西翼礼佛大殿与禅房花木斋、中隔花墙曲径月门、东翼空心潭与空心亭、米碑亭、救虎阁、破龙涧石拱桥与东西连绵长廊
 */
function buildXingfuChansi(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('xfcs', 28, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Mountain terrain rising north into 虞山破龙涧
  b.paintEllipseWorld(0, -14.8, 17.5, 5.8, 'mound', 0.16, 3.1);
  // East valley 空心潭 + stream channel fed from north gorge
  b.paintEllipseWorld(7.8, 2.4, 6.0, 6.4, 'water', 0.14, 2.2);
  b.paintEllipseWorld(7.2, -5.2, 2.6, 3.8, 'water', 0.12, 1.4);
  // West temple courtyard paving
  b.paintEllipseWorld(-8.8, 3.5, 6.4, 11.2, 'paving', 0.06, 0.7);

  placeBoundaryWallsWithLowNorth(b, {
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('破山兴福禅寺'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // West Temple Axis (山门天王殿 + 大雄宝殿 + 后坡禅房花木斋)
  b.add('hall_main', -8.8, 11.8, {
    name: '山门天王殿',
    plaqueText: '破山禅寺',
    coupletUpper: '山光悦鸟性',
    coupletLower: '潭影空人心',
    rotation: 180,
    scale: 1.0,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });
  b.add('hall_mandarin', -8.8, -2.5, {
    name: '大雄宝殿',
    plaqueText: '兴福禅寺',
    ...d.couplet(0, '曲径通幽处', '禅房花木深'),
    rotation: 0,
    scale: 1.1,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });
  b.add('study', -13.6, -13.2, {
    name: '禅房花木斋',
    plaqueText: '花木深处',
    coupletUpper: '法雨清禅院',
    coupletLower: '枫林映古碑',
    yOffset: 0.85,
    rotation: 25,
    scale: 0.94,
    timberFinish: 'chestnut',
    latticePattern: 'swastika',
    visualVariant: 'courtyard_hall',
    architecturalNote: '隐于虞山北坡古枫翠竹间，呼应常建“曲径通幽处，禅房花木深”。',
  });

  // Inner dividing lattice wall & moon gate separating monastery forecourt & eastern Zen valley
  b.add('wall_lattice', -1.6, 13.0, { rotation: 90, latticePattern: 'swastika', scale: 0.96 });
  b.add('gate_moon', -1.6, 8.4, { name: '曲径通幽门', plaqueText: '曲径通幽', rotation: 90, scale: 0.98 });
  b.add('wall_lattice', -1.6, 3.8, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });

  // East Valley Garden: 空心亭 + 米碑亭 + 救虎阁 + 破龙涧石拱桥 (spanning E-W cleanly across stream!)
  b.add('pavilion_hex', 13.6, 4.4, {
    name: d.structName(0, '空心亭'),
    plaqueText: d.plaque(1, '潭影空心'),
    rotation: -75,
    scale: 1.0,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(0, '建于寺东幽谷山泉汇流处，正合常建“潭影空人心”诗意。'),
  });
  b.add('pavilion_square', 1.2, -6.5, {
    name: d.structName(1, '米碑亭'),
    plaqueText: '米碑亭',
    yOffset: 0.25,
    rotation: 0,
    scale: 0.94,
    timberFinish: 'vermilion',
    architecturalNote: d.structDesc(1, '珍藏北宋大书家米芾行书《题破山寺后禅院》诗碑。'),
  });
  b.add('tower', 12.2, -13.4, {
    name: d.structName(2, '救虎阁·后禅院'),
    plaqueText: '救虎阁',
    yOffset: 0.95,
    rotation: -20,
    scale: 1.02,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '依虞山山坡而建，翠竹古枫环合之幽静禅堂高阁。'),
  });
  placeGroundedBridge(b, 'bridge_arch', 7.2, -2.4, {
    name: '破龙涧石桥',
    rotation: 0,
    scale: 0.96,
    architecturalNote: '单孔青石拱桥横跨破龙涧清溪，西连米碑亭、东接空心亭与东廊。',
  });
  b.add('stepping_stones', 7.2, 6.2, {
    name: '空心潭汀步',
    rotation: 12,
    scale: 0.95,
  });

  // Continuous East 破龙涧东廊 & West Temple Gallery
  placeGroundedCorridor(b, 'corridor_corner', 16.8, 12.2, { name: '破龙涧南转廊', rotation: 180, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.8, 7.15, { name: '破龙涧东廊南段', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.8, 2.55, { name: '破龙涧东廊中段', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.8, -2.05, { name: '破龙涧东廊北段', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.8, -6.65, { name: '救虎东连廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_corner', 16.8, -11.7, { name: '后禅院东北转廊', rotation: -90, scale: 0.98 });

  placeGroundedCorridor(b, 'corridor_corner', -16.8, 12.2, { name: '寺西西南转廊', rotation: 90, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, 7.25, { name: '禅院西廊南段', rotation: 90, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, 2.75, { name: '禅院西廊中段', rotation: 90, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, -1.75, { name: '禅院西廊北段', rotation: 90, scale: 0.96 });

  // Yushan yellow-stone gorge cliffs (cleanly separated from buildings!)
  b.add('rock_yellow_hill', 2.8, -14.8, {
    name: '破龙涧黄石崖',
    yOffset: 0.85,
    scale: 1.32,
    rockeryType: '黄石',
  });
  b.add('rock_yellow_hill', -6.8, -14.2, {
    name: '虞山北坡石壁',
    yOffset: 0.85,
    scale: 1.18,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', 12.4, -6.4, { name: '涧畔溪石', scale: 1.0 });

  // Ancient Maples, Bamboo ("曲径通幽处，禅房花木深"), Magnolia, Ginkgo, Pine, Lotus (clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-14.2, 6.2],
      [14.2, 14.8],
      [-14.8, -7.8],
      [15.6, -16.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 7.4, 3.6, '空心白莲池', 1.16],
    ['lotus_pond', 10.2, 0.8, '潭心清涟', 1.06],
    ['tree_maple', -0.2, -1.6, '破龙涧古枫香', 1.24],
    ['tree_maple', -4.2, 15.6, '山门丹枫', 1.14],
    ['tree_plum', 3.8, 15.2, '曲径红梅', 1.12],
    ['tree_maple', -14.0, -3.5, '大殿古银杏', 1.3],
    ['tree_willow', 12.2, 0.4, '空心潭垂柳', 1.16],
    ['bamboo_grove', 14.8, 9.8, '后禅院幽篁', 1.24],
    ['bamboo_grove', -3.6, -10.5, '米碑亭翠竹', 1.2],
    ['bamboo_grove', -18.2, -14.2, '禅房深竹', 1.18],
    ['tree_magnolia', -3.4, 4.2, '明代古白玉兰', 1.18],
    ['tree_pine', -2.2, -17.2, '虞山马尾松', 1.25],
    ['tree_plum', 11.4, 14.6, '寺隅老梅', 1.1],
    ['tree_osmanthus', -13.8, 14.8, '山门丹桂', 1.14],
  ]);

  b.add('lantern_stone', -4.2, 5.2);
  b.add('lantern_stone', 1.2, 10.5);
  b.add('lantern_stone', -12.6, 5.2);
  b.add('lantern_stone', 3.4, -2.4);
  b.add('lantern_stone', 10.8, -2.4);
  b.add('lantern_stone', 6.8, -10.2);
  b.add('stone_table', 11.4, 9.8);
  b.add('stone_table', -4.8, -8.8);

  b.tourPath = [
    [0, 18.2],
    [-4.2, 11.8],
    [-1.6, 8.4],
    [3.8, 6.2],
    [7.2, 6.2],
    [13.6, 4.4],
    [10.8, -2.4],
    [7.2, -2.4],
    [1.2, -6.5],
    [12.2, -10.5],
  ];
  b.paintPath(
    [
      [0, 18.2],
      [-4.2, 8.4],
      [-1.6, 8.4],
      [7.2, 6.2],
      [12.6, 4.4],
      [10.8, -2.4],
      [3.6, -2.4],
      [1.2, -6.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '空心潭望米碑救虎阁',
    '对景',
    [11.5, 2.2, 4.4],
    [1.2, 2.8, -6.5],
    '立于空心潭东岸跨波西望米碑亭、破龙涧石桥与背后苍莽虞山。',
  );
  b.addSightline(
    '南门曲径框古刹',
    '框景',
    [0, 1.65, 22.8],
    [-6.5, 2.8, -2.5],
    '自山门月洞顺破龙涧古径望入，红枫翠竹掩映大雄宝殿飞檐。',
  );
  b.addSightline(
    '救虎阁俯听山谷钟磬',
    '借景',
    [12.2, 4.8, -12.5],
    [-8.8, 3.0, -2.5],
    '登临后禅院救虎阁，禅林瓦海、空心潭影与破龙涧枫林尽收眼底。',
  );

  d.mergeViewpoints(b, [
    {
      name: '破龙涧古径仰刹',
      subtitle: '空心潭畔望古殿拱桥',
      description: '步入山门立于空心潭东南碧波之畔，前览荷池清涟与破龙涧石拱桥，中景朱柱大雄宝殿、米碑亭与明代古白玉兰尽展眼前。',
      poeticQuote: '曲径通幽处，初日照高林。',
      cameraPos: [9.8, 2.25, 11.4],
      lookAt: [-2.4, 2.8, -4.2],
      mode: 'viewpoint',
    },
    {
      name: '禅院竹窗框潭影',
      subtitle: '曲径通幽框景',
      description: '立于南门月洞望向破龙涧古径、枫竹山谷与大雄宝殿，还原常建唐诗原境。',
      poeticQuote: '潭影空人心，花木深禅院。',
      cameraPos: [0, 1.48, 22.25],
      lookAt: [-1.5, 2.2, -2.5],
      mode: 'framing',
    },
    {
      name: '救虎阁俯听松钟',
      subtitle: '虞山高阁全景',
      description: '自东北山坡救虎阁高处俯瞰禅院殿宇、空心潭、连绵长廊与虞山枫竹林海。',
      poeticQuote: '万籁此都寂，但余钟磬音。',
      cameraPos: [14.8, 10.5, -15.5],
      lookAt: [-2.5, 2.2, 2.5],
      mode: 'viewpoint',
    },
    {
      name: '破龙石桥映古枫',
      subtitle: '涧桥低角度近赏',
      description: '自空心潭南岸北望破龙涧单孔青石拱桥、米碑亭与虞山黄石悬崖。',
      poeticQuote: '石桥涵翠涧，枫叶落禅潭。',
      cameraPos: [7.2, 2.0, 5.2],
      lookAt: [7.2, 2.2, -6.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 12. 松梅小圃 (Songmei Xiaopu)
 * 常熟唐市王家山乡野庄园：中部王家山土丘植古松老梅与岁寒亭 + 东南塘水环绕 + 探水映梅水榭、唐市乡桥、东南野趣观塘亭 + 西北连续草廊
 */
function buildSongmeiXiaopu(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('smxp', 28, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Central-NW earthen mound 王家山
  b.paintEllipseWorld(-3.8, -2.8, 8.6, 7.2, 'mound', 0.15, 2.4);
  // Countryside water pond wrapping South & East of 王家山
  b.paintEllipseWorld(10.8, 2.5, 6.2, 10.5, 'water', 0.13, 1.8);
  b.paintEllipseWorld(1.5, 12.8, 9.5, 4.2, 'water', 0.12, 2.9);
  // Dry SE peninsula for 野趣观塘亭 (anchoring SE bridgehead & quadrant!)
  b.paintEllipseWorld(14.6, 14.6, 4.2, 3.8, 'ground', 0.08, 1.3);
  b.paintEllipseWorld(14.6, 14.6, 2.4, 2.2, 'paving', 0.05, 1.1);
  // Courtyard paving around 松梅书屋, northern entrance path & south lakeside viewing bank
  b.paintEllipseWorld(-12.2, 9.2, 4.8, 4.2, 'paving', 0.06, 0.8);
  b.paintEllipseWorld(2.5, -15.6, 8.5, 3.0, 'paving', 0.06, 1.2);
  paintWorldPatch(b, -3.2, 17.8, 2.2, 1.6, 'paving');

  // Rural open perimeter: skip east & south water boundaries so farmland/waterways blend in
  b.addPerimeterWalls({
    skipEast: true,
    skipSouth: true,
    skipWaterWalls: true,
    moonGateOn: 'west',
    moonGatePlaque: d.gatePlaque('松梅小圃'),
    latticePattern: 'ice_crack',
    useCloudWalls: false,
  });

  // SW rural study 松梅书屋
  b.add('study', -12.2, 8.8, {
    name: d.structName(0, '松梅书屋'),
    plaqueText: '松梅书屋',
    ...d.couplet(0, '松涛入耳清尘梦', '梅影横窗伴读声'),
    rotation: 35,
    scale: 0.98,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '面南背阜，粉墙黑瓦不施繁彩，窗外即虬松疏梅。'),
  });
  // Hilltop pavilion 岁寒亭 on 王家山 crest (hexagonal rural pavilion matching real photo)
  b.add('pavilion_hex', -3.8, -3.2, {
    name: d.structName(1, '岁寒亭'),
    plaqueText: d.plaque(1, '岁寒知己'),
    yOffset: 1.2,
    rotation: -25,
    scale: 1.0,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '筑于王家山高坡松林间，六角攒尖飞檐通透迎田野清风。'),
  });
  // East pondside lounge 映梅水榭 cantilevered SW over east pond!
  placeGroundedWatersideLounge(b, 14.0, -4.4, {
    name: d.structName(2, '映梅水榭'),
    plaqueText: '映梅水榭',
    coupletUpper: '一塘水镜浮梅影',
    coupletLower: '十里稻风入松声',
    rotation: -115,
    scale: 0.98,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '后基坐东坡、前柱悬探东侧水塘，凭栏可观池水映松影与田园稻浪。'),
  });
  // SE Peninsula Pavilion 野趣观塘亭 (eliminates empty SE quadrant & anchors bridge east landing!)
  b.add('pavilion_hex', 14.6, 14.6, {
    name: '野趣观塘亭',
    plaqueText: '水乡清风',
    rotation: -135,
    scale: 0.92,
    timberFinish: 'chestnut',
    architecturalNote: '筑于东南水塘半岛，接唐市乡桥而眺王家山满坡松梅。',
  });
  b.add('pavilion_half', -14.6, 15.2, {
    name: '南岸柴扉半亭',
    plaqueText: '柴扉听松',
    rotation: 35,
    scale: 0.9,
  });

  // Continuous North & West Rural Galleries (seamless connected chain!)
  placeGroundedCorridor(b, 'corridor_corner', -16.0, -15.6, { name: '西北柴扉转廊', rotation: 0, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -11.05, -15.6, { name: '北麓草廊西段', rotation: 0, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -6.54, -15.6, { name: '北麓草廊中段', rotation: 0, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -2.03, -15.6, { name: '北麓草廊东段', rotation: 0, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', 2.48, -15.6, { name: '映梅北连廊', rotation: 0, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_corner', 7.43, -15.6, { name: '北麓东转廊', rotation: -90, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -16.0, -10.65, { name: '竹篱游廊北段', rotation: 90, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -16.0, -6.14, { name: '竹篱游廊中段', rotation: 90, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', -16.0, -1.63, { name: '竹篱游廊南段', rotation: 90, scale: 0.96 });

  // Grounded Rural Arch Bridge 唐市乡桥 spanning cleanly between 王家山 SE foot & SE Peninsula!
  placeGroundedBridge(b, 'bridge_arch', 7.2, 9.4, {
    name: '唐市乡桥',
    rotation: 38,
    scale: 1.0,
    architecturalNote: '单孔乡野青石拱桥跨南东水塘，两岸稳踏石阶连通王家山与野趣观塘亭。',
  });

  // Rustic yellow-stone bank anchors (土山带石, cleanly separated from buildings!)
  b.add('rock_yellow_hill', 2.8, 3.2, {
    name: '王家山麓黄石坡',
    yOffset: 0.35,
    scale: 1.15,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', 11.4, 15.2, { name: '塘岸卧石', scale: 1.0 });
  b.add('rock_taihu_peak', -9.2, 13.5, { name: '书屋前石峰', scale: 0.95 });

  // Dense Pine & Plum Grove ("岁寒三友" > 50% greenery feel; lotus clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-7.8, -8.5],
      [1.2, -8.2],
      [-8.5, 1.5],
      [4.5, -11.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 10.6, 2.0, '东塘夏莲', 1.15],
    ['lotus_pond', 1.4, 12.6, '南塘清涟', 1.12],
    ['tree_pine', -6.8, -5.8, '百年黑松', 1.32],
    ['tree_pine', -0.8, -1.2, '王家山古松', 1.28],
    ['tree_pine', -10.5, -11.2, '北坡老松', 1.22],
    ['tree_plum', 1.8, -5.2, '东坡红梅', 1.18],
    ['tree_plum', -5.8, 2.8, '绿萼老梅', 1.15],
    ['tree_plum', -11.6, -2.8, '柴扉红梅', 1.14],
    ['tree_maple', -12.0, 2.6, '西坡秋枫', 1.12],
    ['tree_plum', 5.2, -1.5, '临水探梅', 1.12],
    ['tree_willow', 16.4, 10.8, '乡桥垂柳', 1.18],
    ['bamboo_grove', -17.6, 12.8, '慈竹丛', 1.2],
    ['bamboo_grove', 16.2, -12.2, '水岸修竹', 1.18],
    ['tree_osmanthus', -11.0, 4.2, '书屋丹桂', 1.12],
    ['tree_maple', -1.8, -11.8, '山北红枫', 1.15],
  ]);

  b.add('lantern_stone', -10.2, 11.2);
  b.add('lantern_stone', 11.2, -7.2);
  b.add('lantern_stone', 5.2, 6.4);
  b.add('lantern_stone', 11.4, 12.6);
  b.add('stone_table', -3.8, -6.2, { yOffset: 0.95 });
  b.add('stone_table', 15.8, 17.2);

  b.tourPath = [
    [-16.5, 0],
    [-12.2, 6.2],
    [-8.5, 11.5],
    [-3.8, -0.5],
    [-3.8, -3.2],
    [4.2, -4.5],
    [13.4, -7.2],
    [5.6, 6.8],
    [8.4, 9.6],
    [14.6, 14.6],
  ];
  b.paintPath(
    [
      [-16.5, 0],
      [-11.5, 7.2],
      [-3.8, -1.8],
      [6.2, -4.5],
      [5.8, 7.0],
      [11.0, 12.2],
      [14.6, 14.6],
    ],
    'path',
    1.05,
  );

  b.addSightline(
    '松梅书屋望岁寒松坡',
    '对景',
    [-10.2, 2.1, 7.2],
    [-3.8, 4.2, -3.2],
    '自松梅书屋冰梅窗东北望王家山苍松老梅坡与山顶岁寒亭。',
  );
  b.addSightline(
    '西月门框古松丘阜',
    '框景',
    [-22.5, 1.65, 0],
    [-3.8, 3.6, -3.2],
    '自西墙柴扉月洞门框取王家山松梅林阜与岁寒亭。',
  );
  b.addSightline(
    '映梅水榭西望梅塘',
    '借景',
    [12.2, 2.2, -4.4],
    [-3.8, 3.8, -3.2],
    '倚东塘映梅水榭西望满坡红白梅云与苍松如盖。',
  );

  d.mergeViewpoints(b, [
    {
      name: '唐市乡桥映松坡',
      subtitle: '南塘岸畔平望乡桥松梅亭',
      description: '立于南塘临水青石岸畔北望，碧波塘影、唐市青石拱桥、王家山苍松红梅与山巅六角岁寒亭、东塘映梅水榭舒展入画。',
      poeticQuote: '一桥连野趣，松梅映碧塘。',
      cameraPos: [-3.2, 2.15, 17.8],
      lookAt: [3.6, 2.4, 2.0],
      mode: 'viewpoint',
    },
    {
      name: '书屋冰窗框松梅',
      subtitle: '西门框景 · 岁寒三友',
      description: '立于西墙月洞门前望入，王家山苍劲黑松与老梅坡及岁寒亭入画。',
      poeticQuote: '一窗收岁寒，松老梅先春。',
      cameraPos: [-22.2, 1.48, 0],
      lookAt: [-3.8, 2.3, -2.2],
      mode: 'framing',
    },
    {
      name: '岁寒亭俯水乡',
      subtitle: '登阜旷览',
      description: '立于王家山顶岁寒亭俯瞰东塘映梅水榭、唐市乡桥、野趣观塘亭与满坡松梅。',
      poeticQuote: '风动松涛起，塘平映远村。',
      cameraPos: [-5.5, 7.5, -6.2],
      lookAt: [5.5, 1.8, 4.5],
      mode: 'viewpoint',
    },
    {
      name: '映梅水榭观倒影',
      subtitle: '东塘静赏',
      description: '自东塘映梅水榭跨水西望王家山黄石坡脚与松梅书屋。',
      poeticQuote: '水镜涵梅影，柴扉远俗尘。',
      cameraPos: [14.5, 3.0, 2.2],
      lookAt: [-3.5, 2.4, -1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 13. 方塔园 (Fangta Yuan)
 * 常熟古城三宝：南宋崇教兴福寺方塔（pagoda）、明代巨型古银杏、南宋古井 + 探水映塔水榭、中轴南池九曲桥、文昌阁、宋韵藏书斋与东西连绵碑廊
 */
function buildFangtaYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('fty', 30, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Broad Southern canal-fed mirror pool reflecting the square Song pagoda
  b.paintEllipseWorld(0, 8.2, 12.6, 5.4, 'water', 0.11, 1.7);
  // Crisp Song-style dressed stone plaza strictly around Fangta, ancient well & entry terraces (no vast sterile paving!)
  b.paintEllipseWorld(0, -6.8, 6.2, 5.2, 'paving', 0.04, 0.7);
  b.paintEllipseWorld(0, 17.2, 8.2, 3.0, 'paving', 0.05, 1.1);
  b.paintEllipseWorld(-10.4, 12.4, 3.4, 2.8, 'paving', 0.05, 1.3);
  b.paintEllipseWorld(11.8, 14.6, 3.6, 2.8, 'paving', 0.05, 1.5);
  b.paintEllipseWorld(-9.8, -7.2, 3.4, 3.0, 'paving', 0.05, 1.9);
  b.paintEllipseWorld(13.0, -12.6, 3.4, 3.0, 'paving', 0.05, 2.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('方塔园'),
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // North-Central Core: Authentic 4-Sided SQUARE Song Pagoda 崇教兴福寺方塔 (pavilion_square + pagoda!)
  b.add('pavilion_square', 0, -6.8, {
    name: d.structName(0, '崇教兴福寺方塔'),
    plaqueText: '方塔',
    rotation: 0,
    scale: 1.42,
    timberFinish: 'vermilion',
    visualVariant: 'pagoda',
    architecturalNote: d.structDesc(0, '南宋建炎四年始建四面九层砖木古方塔，常熟古城三宝之首。'),
  });
  b.add('pavilion_square', -9.8, -7.2, {
    name: d.structName(1, '南宋古井与碑亭'),
    plaqueText: '宋井碑亭',
    rotation: 15,
    scale: 0.96,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '青石井圈历经八百年绳痕，旁立古碑亭。'),
  });
  b.add('tower', 13.0, -12.6, {
    name: d.structName(3, '文昌阁'),
    plaqueText: '文昌阁',
    rotation: -35,
    scale: 1.02,
    timberFinish: 'chestnut',
  });
  b.add('study', -6.8, -16.4, {
    name: '宋韵藏书斋',
    plaqueText: '虞山古韵',
    rotation: 0,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    architecturalNote: '塔北仿宋轩斋，收束北岸园林天际线。',
  });

  // South Pool & Viewing Ensemble: 探水映塔水榭 + 塔影堂 + 中轴南池九曲桥
  placeGroundedWatersideLounge(b, -10.4, 12.4, {
    name: d.structName(2, '映塔水榭'),
    plaqueText: '映塔水榭',
    coupletUpper: '一水浮屠悬宋月',
    coupletLower: '百年银杏映秋风',
    rotation: 145,
    scale: 1.04,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '后基坐南池西南岸、前柱悬探碧水，平视九层方塔与古银杏倒影之绝佳水榭。'),
  });
  b.add('hall_main', 11.8, 14.6, {
    name: '塔影堂',
    plaqueText: '古刹留芳',
    ...d.couplet(0, '九层宋塔凌霄汉', '一井清泉鉴古今'),
    rotation: -145,
    scale: 0.98,
    timberFinish: 'chestnut',
  });
  placeGroundedBridge(b, 'bridge_zigzag', 0.4, 8.2, {
    name: '南池九曲桥',
    rotation: 90,
    scale: 1.12,
    architecturalNote: '九曲石桥南北贯通南门与方塔广场，凌波俯鉴宋塔全幅倒影。',
  });

  // Continuous East 常熟名人碑廊 & West 宋风西长廊
  placeGroundedCorridor(b, 'corridor_corner', 17.6, 11.4, { name: '碑廊东南转廊', rotation: 180, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', 17.6, 6.25, { name: '常熟名人碑廊·南', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', 17.6, 1.55, { name: '常熟名人碑廊·中', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', 17.6, -3.15, { name: '常熟名人碑廊·北', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', 17.6, -7.85, { name: '文昌东连廊', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_corner', 17.6, -13.0, { name: '碑廊东北转廊', rotation: -90, scale: 1.0 });

  placeGroundedCorridor(b, 'corridor_corner', -17.6, 11.4, { name: '宋风西南转廊', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', -17.6, 6.25, { name: '宋风西长廊·南', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', -17.6, 1.55, { name: '宋风西长廊·中', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', -17.6, -3.15, { name: '宋风西长廊·北', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', -17.6, -7.85, { name: '宋井西连廊', rotation: 90, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_corner', -17.6, -13.0, { name: '宋风西北转廊', rotation: 0, scale: 1.0 });
  placeGroundedCorridor(b, 'corridor_straight', -12.45, -13.0, { name: '北翼接轩廊', rotation: 0, scale: 1.0 });

  // Sculpted Taihu rockeries flanking pool (refined craggy peaks, zero blobby yellow lumps!)
  b.add('rock_taihu_peak', -14.0, 3.8, {
    name: '西岸太湖奇峰',
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -12.4, 5.8, { name: '西池护岸湖石', scale: 0.94, rockeryType: '太湖石' });
  b.add('rock_taihu_peak', 12.0, 3.6, {
    name: '东岸太湖石峰',
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.2, -0.5, { name: '塔前护石', scale: 0.95 });
  b.add('rock_scatter', 4.4, -0.5, { name: '方塔东石', scale: 0.95 });

  // Ancient Ming Ginkgo ("古城三宝"), Willows, Maples, Lotus
  b.addFromDossierFlora(
    [
      [6.8, -16.8],
      [-15.2, -17.6],
      [-15.2, 16.4],
      [15.6, 16.4],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -5.6, 7.6, '南池夏荷', 1.2],
    ['lotus_pond', 6.2, 8.2, '塔影荷湾', 1.18],
    ['tree_maple', 7.8, -6.4, '古城三宝·明代古银杏', 1.4],
    ['tree_maple', -3.2, 15.6, '南池红枫', 1.2],
    ['tree_plum', 3.4, 15.4, '塔影红梅', 1.16],
    ['tree_maple', -1.8, -17.6, '塔北霜枫', 1.18],
    ['tree_willow', -11.4, 8.8, '池西垂柳', 1.2],
    ['tree_willow', 11.4, 8.8, '池东垂柳', 1.2],
    ['tree_pine', 16.8, -17.2, '文昌古柏', 1.22],
    ['tree_plum', -13.2, -2.5, '西廊红梅', 1.1],
    ['tree_osmanthus', 14.2, -6.5, '塔院丹桂', 1.14],
    ['tree_magnolia', -14.2, 14.8, '水榭白玉兰', 1.14],
    ['bamboo_grove', 19.2, -6.2, '碑廊修竹', 1.2],
    ['bamboo_grove', -19.2, -16.8, '北轩翠竹', 1.18],
  ]);

  b.add('lantern_stone', -3.5, 16.5);
  b.add('lantern_stone', 3.5, 16.5);
  b.add('lantern_stone', -3.8, 2.8);
  b.add('lantern_stone', 3.8, 2.8);
  b.add('lantern_stone', -5.4, -10.8);
  b.add('lantern_stone', 5.4, -10.8);
  b.add('stone_table', -10.2, -11.8);
  b.add('stone_table', 12.4, -4.2);

  b.tourPath = [
    [0, 19.2],
    [0.4, 12.6],
    [0.4, 8.2],
    [0.4, 3.8],
    [0, -1.2],
    [-9.8, -7.2],
    [7.8, -6.4],
    [13.0, -9.5],
  ];
  b.paintPath(
    [
      [0, 19.2],
      [0.4, 12.6],
      [-8.2, 14.8],
      [0.4, 3.8],
      [0, -1.2],
      [-9.8, -7.2],
      [13.0, -8.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '映塔水榭望宋塔古杏',
    '对景',
    [-7.2, 2.3, 10.8],
    [0, 8.2, -6.8],
    '自南池西南岸映塔水榭隔碧池北望九层方塔与金色古银杏。',
  );
  b.addSightline(
    '南门月洞框曲桥方塔',
    '框景',
    [0, 1.65, 24.8],
    [0, 6.8, -6.8],
    '立于南墙正门月洞，南池九曲桥与崇教兴福寺方塔共入圆框。',
  );
  b.addSightline(
    '文昌阁眺三宝全景',
    '借景',
    [13.0, 4.8, -12.6],
    [-9.8, 2.6, -7.2],
    '自东北文昌阁俯瞰方塔、古银杏、宋井碑亭与南池水镜。',
  );

  d.mergeViewpoints(b, [
    {
      name: '南池曲桥览三宝',
      subtitle: '南池岸畔平仰四面宋方塔',
      description: '立于南池东南碧波岸畔，越过荷池九曲石桥与映塔水榭仰望四面宋代方塔高耸蓝天，明代古银杏与宋井碑亭分侍左右。',
      poeticQuote: '九层悬碧镜，古杏映飞檐。',
      cameraPos: [5.8, 2.2, 16.2],
      lookAt: [-0.4, 7.6, -6.8],
      mode: 'viewpoint',
    },
    {
      name: '水榭花窗收宋塔',
      subtitle: '南门圆框宋塔九曲桥',
      description: '自南门月洞望入，九曲石桥横卧碧池，崇教兴福寺方塔与古银杏昂然矗立。',
      poeticQuote: '一窗涵宋韵，塔影照千年。',
      cameraPos: [0, 1.48, 23.75],
      lookAt: [0, 2.9, -5.5],
      mode: 'framing',
    },
    {
      name: '碑廊侧望古井杏',
      subtitle: '方塔园全局鸟瞰',
      description: '自东北高处俯瞰方塔、宋井碑亭、古银杏、东西碑廊与南池全貌。',
      poeticQuote: '井洌千年水，碑留百代诗。',
      cameraPos: [16.5, 11.8, -14.5],
      lookAt: [-1.5, 3.2, 2.5],
      mode: 'viewpoint',
    },
    {
      name: '塔影堂望宋塔倒影',
      subtitle: '西南岸斜眺九曲桥与方塔',
      description: '立于映塔水榭东南阶畔，平赏九曲石桥、池荷与崇教兴福寺方塔倒影。',
      poeticQuote: '九层宋塔凌霄汉，一井清泉鉴古今。',
      cameraPos: [-6.4, 2.3, 15.6],
      lookAt: [0.8, 7.2, -6.2],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 14. 张厅 (Zhang Ting)
 * 周庄明代官宦大宅“轿从门前进，船自家中过”：
 * 西中路箸泾河穿屋南北贯通 + 穿宅石拱桥 + 东泊西探画舫船埠 + 探水私家水埠水阁 + 东侧明代玉燕堂与走马楼廊 + 西岸河埠长廊与望舟半亭 + 北端后花园瓜棚水亭
 */
function buildZhangTing(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zt', 24, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Canal-through-house 箸泾河 crossing North-South along west-center (cols 3..6 => x in [-13.5, -7.5])
  b.fillRect(0, 3, 23, 6, 'water');
  // Rear garden square pond at north connected to 箸泾河
  b.paintEllipseWorld(1.5, -10.5, 5.2, 3.6, 'water', 0.1, 1.6);
  b.paintEllipseWorld(12.2, -13.5, 3.0, 2.8, 'mound', 0.11, 1.4);
  b.paintEllipseWorld(12.2, -9.5, 3.4, 3.0, 'moss', 0.08, 1.2);

  b.addPerimeterWalls({
    skipWaterWalls: true,
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('玉燕堂'),
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // East 7-jin Ming Mansion Axis (前轿厅门楼 + 明代玉燕堂)
  b.add('hall_main', 7.5, 12.6, {
    name: '前轿厅门楼',
    plaqueText: '轿从门前进',
    ...d.couplet(0, '轿从前门进', '船自家中过'),
    rotation: 180,
    scale: 0.96,
    visualVariant: 'courtyard_hall',
  });
  b.add('hall_mandarin', 7.5, 2.4, {
    name: d.structName(0, '玉燕堂'),
    plaqueText: d.plaque(0, '玉燕堂'),
    coupletUpper: '明柱承恩延世泽',
    coupletLower: '玉燕衔春入华堂',
    rotation: 180,
    scale: 1.06,
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '明正统年间大木楠木大厅，粗壮青石鼓墩历近六百年沧桑。'),
  });

  // 箸泾内河船埠 ("船自家中过"): stern docked firmly on east stone wharf, prow floating west in canal!
  placeGroundedStoneBoat(b, -6.6, -1.6, {
    name: d.structName(1, '箸泾内河船埠·画舫'),
    plaqueText: '船自家中过',
    rotation: 180,
    scale: 0.94,
    timberFinish: 'nanmu',
    architecturalNote: d.structDesc(1, '箸泾河穿墙流入宅院，船尾泊于私家石阶码头、船首轻浮清波。'),
  });
  // Canal-crossing Qing-stone arch bridge spanning cleanly bank-to-bank across 箸泾河!
  placeGroundedBridge(b, 'bridge_arch', -10.5, 8.2, {
    name: '箸泾穿宅石拱桥',
    rotation: 0,
    scale: 0.96,
    architecturalNote: '单孔水乡青石拱桥稳跨箸泾穿宅河道，东西桥头齐接青石驳岸。',
  });
  // Private canal-side waterside lounge cantilevered west over 箸泾河!
  placeGroundedWatersideLounge(b, -5.2, -7.8, {
    name: '私家水埠水阁',
    plaqueText: '水埠码头',
    coupletUpper: '碧水穿深院',
    coupletLower: '轻舟过画墙',
    rotation: -90,
    scale: 0.88,
    timberFinish: 'chestnut',
    architecturalNote: '后半坐岸、前半石柱跨箸泾河水，临栏即可登画舟游周庄。',
  });

  // North Rear Garden & Melon-Trellis Pavilion 后花园与瓜棚水亭 + SW 河埠望舟半亭
  b.add('pavilion_hex', 9.2, -10.6, {
    name: d.structName(2, '后花园与瓜棚水亭'),
    plaqueText: '瓜棚水亭',
    rotation: -45,
    scale: 0.95,
    architecturalNote: d.structDesc(2, '七进之末后花园，小方塘、太湖石与竹棚瓜架富水乡野趣。'),
  });
  b.add('pavilion_half', -15.0, 12.6, {
    name: '河埠望舟半亭',
    plaqueText: '望舟',
    rotation: 90,
    scale: 0.86,
    timberFinish: 'chestnut',
    architecturalNote: '紧贴西岸河墙，俯瞰穿宅画舟与箸泾石拱桥。',
  });

  // Continuous East 走马楼廊 & West Canal Bank Gallery (all 4 quadrants architecturally framed!)
  placeGroundedCorridor(b, 'corridor_corner', 14.2, 11.4, { name: '走马楼南转廊', rotation: 180, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 14.2, 6.66, { name: '水乡走马楼廊·南', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 14.2, 2.34, { name: '水乡走马楼廊·中', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 14.2, -1.98, { name: '水乡走马楼廊·北', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 14.2, -6.3, { name: '后园东廊', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_corner', 14.2, -11.04, { name: '后园东北转廊', rotation: -90, scale: 0.92 });

  placeGroundedCorridor(b, 'corridor_straight', -15.2, 2.4, { name: '箸泾西河廊·南', rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', -15.2, -1.74, { name: '箸泾西河廊·北', rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_corner', -15.2, -6.27, { name: '西岸北转廊', rotation: 0, scale: 0.88 });

  // Inner partition lattice wall + moon gate framing transition from 玉燕堂 court to canal wharf
  b.add('wall_lattice', 0.4, 8.6, { rotation: 90, latticePattern: 'rhombus', scale: 0.9 });
  b.add('gate_moon', 0.4, 3.8, { name: '水埠拱门', plaqueText: '听橹', rotation: 90, scale: 0.92 });

  // Rear garden & canal-bank Taihu & yellow-stone rockery (zero clipping!)
  b.add('rock_taihu_peak', 12.4, -14.2, {
    name: '后园太湖石峰',
    yOffset: 0.55,
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -4.4, 3.8, {
    name: '箸泾湖石峰',
    scale: 1.06,
    rockeryType: '太湖石',
  });
  b.add('rock_cave', -14.4, 1.2, {
    name: '河埠太湖石群',
    scale: 0.96,
    rockeryType: '太湖石',
  });
  b.add('rock_yellow_hill', 3.5, -14.6, { name: '方塘叠石', scale: 0.98, rockeryType: '黄石' });
  b.add('rock_scatter', -4.0, 6.2, { name: '河埠护石', scale: 0.92, rockeryType: '太湖石' });

  // Water-town Flora (翠竹、紫藤瓜架、石榴、桂花、垂柳、荷莲 — lotus clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-15.2, -12.8],
      [14.6, 14.2],
      [-15.0, 15.2],
      [14.6, -15.0],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -10.2, -11.2, '箸泾水花', 1.02],
    ['lotus_pond', 2.2, -10.4, '后园方塘莲', 1.08],
    ['bamboo_grove', -15.6, -10.2, '夹岸青竹', 1.16],
    ['bamboo_grove', 15.4, -13.8, '后园修竹', 1.14],
    ['tree_magnolia', 7.5, -5.4, '瓜棚老紫藤', 1.14],
    ['tree_willow', -14.8, 5.8, '河埠垂柳', 1.16],
    ['tree_willow', -4.4, 12.6, '南埠烟柳', 1.12],
    ['tree_osmanthus', 12.4, 4.5, '玉燕老桂', 1.12],
    ['tree_plum', 12.2, 14.8, '院角红梅', 1.05],
    ['tree_maple', -1.8, -14.8, '北塘红枫', 1.1],
    ['plant_banana', 2.4, 12.4, '前庭芭蕉', 1.02],
  ]);

  b.add('lantern_stone', 3.2, 8.2);
  b.add('lantern_stone', -2.6, -5.2);
  b.add('lantern_stone', -6.8, 8.2);
  b.add('lantern_stone', -14.0, 8.2);
  b.add('lantern_stone', 5.8, -8.2);
  b.add('stone_table', 11.4, -7.8);
  b.add('stone_table', -2.8, 12.2);

  b.tourPath = [
    [7.5, 16.0],
    [7.5, 7.5],
    [0.4, 3.8],
    [-3.2, 3.8],
    [-6.8, 8.2],
    [-10.5, 8.2],
    [-14.2, 8.2],
    [-2.4, -7.8],
    [9.2, -10.6],
  ];
  b.paintPath(
    [
      [7.5, 16.0],
      [2.4, 6.2],
      [0.4, 3.8],
      [-3.2, 3.8],
      [-6.8, 8.2],
      [-2.8, -6.5],
      [9.2, -10.6],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '水埠廊望箸泾穿宅',
    '对景',
    [-3.2, 2.2, -7.8],
    [-10.5, 2.2, 8.2],
    '立于私家水埠水阁南望箸泾河穿宅而过，画舫、翠竹与单孔石拱桥倒映其中。',
  );
  b.addSightline(
    '玉燕堂门洞透水院',
    '框景',
    [3.6, 1.65, 3.8],
    [-9.5, 2.2, -1.6],
    '自玉燕堂西侧穿过“听橹”月洞门窥见箸泾内河画舫与河埠石拱桥。',
  );
  b.addSightline(
    '瓜棚水亭南望玉燕堂',
    '借景',
    [9.2, 2.4, -10.6],
    [7.5, 3.0, 2.4],
    '自后花园瓜棚水亭南望，方塘水影连缀明代玉燕堂重檐屋脊。',
  );

  d.mergeViewpoints(b, [
    {
      name: '箸泾拱桥映画舫',
      subtitle: '船自家中过 · 穿宅水巷全景',
      description: '立于周庄张厅箸泾穿宅河道南岸，单孔青石拱桥、停泊船埠的彩绘石舫、临水私家水阁与夹岸太湖石群尽入画卷。',
      poeticQuote: '轿从前门进，船自家中过。',
      cameraPos: [-10.2, 2.2, 14.6],
      lookAt: [-8.6, 2.2, -3.2],
      mode: 'viewpoint',
    },
    {
      name: '水洞拱门望画舟',
      subtitle: '船自家中过框景',
      description: '立于玉燕堂西侧“听橹”月洞门前，箸泾内河穿屋水道、画舫翠竹与石拱桥相映成诗。',
      poeticQuote: '碧水穿深院，轻舟过画墙。',
      cameraPos: [3.6, 1.65, 3.8],
      lookAt: [-9.8, 2.2, -1.2],
      mode: 'framing',
    },
    {
      name: '玉燕堂古柱仪景',
      subtitle: '明代官宅与内河对望',
      description: '自东侧廊前望向玉燕堂明构大厅与西侧箸泾私家船埠水院。',
      poeticQuote: '明柱历沧桑，玉燕绕画梁。',
      cameraPos: [12.4, 3.2, 8.2],
      lookAt: [-2.5, 2.4, -1.5],
      mode: 'viewpoint',
    },
    {
      name: '后园瓜棚俯清塘',
      subtitle: '后花园水乡雅境',
      description: '自东北瓜棚水亭高处俯瞰后园方塘、箸泾穿宅河道与七进老宅。',
      poeticQuote: '竹影浮方镜，水村藏小园。',
      cameraPos: [13.5, 7.8, -13.5],
      lookAt: [-2.5, 1.8, 2.0],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 15. 师俭堂锄经园 (Shijiantang Chujingyuan)
 * 震泽240㎡极微袖珍私园（gridSize: 18）：
 * 北端锄经花厅、东壁迎月半亭与湖石小峰、南侧锄经砖雕门楼、稳落两岸微型石曲桥与四隅连贯微廊
 */
function buildShijiantangChujingyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('sjtcjy', 18, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Narrow eastern spring pool tucked beside towering rockery canyon (100% distinct from #043!)
  b.paintEllipseWorld(6.8, -3.2, 2.8, 4.4, 'water', 0.14, 2.7);
  b.paintEllipseWorld(2.8, 0.2, 2.8, 5.2, 'mound', 0.12, 2.1);
  // Crisp narrow stone canyon walk along the west winding gallery leading straight to 锄经花厅
  b.paintEllipseWorld(-1.6, -8.8, 4.2, 2.4, 'paving', 0.04, 0.9);
  b.paintEllipseWorld(-2.4, 9.6, 3.6, 2.2, 'paving', 0.04, 1.3);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('锄经园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // North 锄经花厅 closing the intimate corridor-and-rockery canyon vista
  b.add('study', -1.6, -8.8, {
    name: d.structName(0, '锄经花厅'),
    plaqueText: '锄经园',
    ...d.couplet(0, '带经耕读传家久', '师俭清风入画幽'),
    rotation: 0,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '园北核心赏景花厅，与深曲西廊、峭拔假山壁共同围合震泽240㎡微缩幽境。'),
  });
  // East wall 迎月半亭 tucked behind the rockery overlooking the narrow eastern pool
  b.add('pavilion_half', 9.4, 2.4, {
    name: d.structName(1, '迎月半亭'),
    plaqueText: '迎月',
    rotation: -90,
    scale: 0.84,
    architecturalNote: d.structDesc(1, '巧嵌东墙拐角，以半体建筑借粉墙虚构完整亭韵。'),
  });

  // Signature intimate continuous West Winding Corridor flanking the narrow mossy canyon path
  placeGroundedCorridor(b, 'corridor_corner', -7.8, -8.6, { name: '锄经西北转廊', rotation: 0, scale: 0.84, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -7.8, -4.3, { name: '贴壁曲廊·北', rotation: 90, scale: 0.84, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -7.8, -0.35, { name: '贴壁曲廊·中', rotation: 90, scale: 0.84, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', -7.8, 3.6, { name: '贴壁曲廊·南', rotation: 90, scale: 0.84, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_corner', -7.8, 7.9, { name: '师俭西南角廊', rotation: 90, scale: 0.84, timberFinish: 'chestnut' });

  // East NE framing corner gallery behind the eastern pool
  placeGroundedCorridor(b, 'corridor_corner', 9.4, -8.8, { name: '锄经东北角廊', rotation: -90, scale: 0.82 });
  placeGroundedCorridor(b, 'corridor_straight', 5.18, -8.8, { name: '北轩东短廊', rotation: 0, scale: 0.82 });

  // Subtle stepping stones across the tucked-in eastern spring pool
  b.add('stepping_stones', 6.8, -2.8, {
    name: d.structName(2, '东池石汀步'),
    rotation: 12,
    scale: 0.82,
  });

  // Dramatic Towering Vertical Rockery Spine hugging the right flank of the corridor canyon (faithful to real photo!)
  b.add('rock_yellow_hill', 2.6, 3.4, {
    name: '锄经峭壁·南',
    yOffset: 0.25,
    scale: 1.08,
    rockeryType: '黄石',
  });
  b.add('rock_cave', 3.0, -1.2, {
    name: '锄经峭壁·中洞',
    yOffset: 0.35,
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 4.0, -5.6, {
    name: '东壁湖石峭峰',
    yOffset: 0.4,
    scale: 1.2,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 0.8, 6.2, { name: '幽径卧石', scale: 0.84, rockeryType: '黄石' });

  // Lush overhanging micro-garden canopy crowning the rockery spine
  addSeasonalComplements(b, [
    ['lotus_pond', 6.8, -5.2, '微池荷叶', 0.72],
    ['lotus_pond', 7.2, -0.4, '池心游鱼', 0.7],
    ['tree_maple', 6.8, 4.6, '峭壁红枫', 1.04],
    ['tree_maple', -3.2, 7.6, '门内秋枫', 0.98],
    ['tree_plum', 3.2, 8.2, '锄经红梅', 0.96],
    ['tree_plum', 9.2, -5.8, '临池老蜡梅', 0.96],
    ['bamboo_grove', -10.6, -3.5, '凤尾竹', 1.02],
    ['bamboo_grove', 10.6, 6.2, '迎月修竹', 0.98],
    ['tree_osmanthus', -5.4, 9.8, '庭隅老桂', 0.96],
    ['plant_banana', 2.4, -8.8, '轩侧芭蕉', 0.92],
    ['tree_pine', 9.6, 8.8, '角隅罗汉松', 0.96],
    ['tree_magnolia', -5.8, -10.2, '轩西玉兰', 0.96],
  ]);

  b.add('lantern_stone', -4.2, 5.4, { scale: 0.78 });
  b.add('lantern_stone', -4.2, -2.4, { scale: 0.78 });
  b.add('lantern_stone', 6.8, 7.6, { scale: 0.76 });
  b.add('stone_table', -4.6, -5.8, { scale: 0.76 });

  b.tourPath = [
    [0, 10.2],
    [-2.8, 7.6],
    [-2.8, 2.2],
    [-2.8, -3.2],
    [-1.6, -6.2],
    [6.8, -2.8],
    [6.8, 2.4],
  ];
  b.paintPath(
    [
      [0, 10.2],
      [-2.8, 7.6],
      [-2.8, -5.6],
      [-1.6, -6.2],
    ],
    'path',
    1.15,
  );

  b.addSightline(
    '曲廊幽径望锄经花厅',
    '夹景',
    [-2.6, 1.95, 8.8],
    [-1.2, 2.25, -8.4],
    '沿贴壁深曲游廊北望，左侧朱栏花窗与右侧峭拔假山岩壁夹成幽深峡径，尽端收束于锄经花厅。',
  );
  b.addSightline(
    '砖雕门楼窥锄经全园',
    '框景',
    [0, 1.65, 14.5],
    [-1.2, 2.2, -6.5],
    '自南门“锄经园”砖雕门洞北望，曲廊幽径、峭壁叠石与锄经花厅尽收一框。',
  );
  b.addSightline(
    '锄经花厅南望峭壁曲廊',
    '对景',
    [-1.6, 2.1, -6.2],
    [2.6, 2.4, 3.4],
    '自锄经花厅长窗南眺峭壁叠石、贴壁曲廊与古枫修篁，寸土生奇。',
  );

  d.mergeViewpoints(b, [
    {
      name: '曲廊幽径望锄经',
      subtitle: '西廊峡径夹景主视点',
      description: '立于师俭堂锄经园幽径南口，左倚蜿蜒贴壁长廊、右临高耸暗峻叠石峭壁，古木交荫间远迎北端锄经花厅。',
      poeticQuote: '带经耕读传家久，师俭清风入画幽。',
      cameraPos: [-2.6, 1.95, 8.8],
      lookAt: [-0.8, 2.25, -7.5],
      mode: 'viewpoint',
    },
    {
      name: '砖雕门楼窥全园',
      subtitle: '门洞框景 · 袖珍七要素',
      description: '站在“锄经园”精雕门洞前向内望去，曲廊幽径、峻峭石壁与花厅尽收一框。',
      poeticQuote: '一门藏世界，寸土见江南。',
      cameraPos: [0, 1.48, 14.65],
      lookAt: [-0.8, 2.0, -4.5],
      mode: 'framing',
    },
    {
      name: '锄经花厅俯微景',
      subtitle: '厅轩南望全景',
      description: '自锄经花厅敞轩前南望峭壁叠石、贴壁曲廊与东池微景。',
      poeticQuote: '带经锄月色，方寸涵烟霞。',
      cameraPos: [-1.6, 2.3, -5.8],
      lookAt: [0.8, 1.9, 4.2],
      mode: 'viewpoint',
    },
    {
      name: '迎月半亭贴石望',
      subtitle: '高隅俯览微园',
      description: '自东南高处斜瞰迎月半亭、东池峭壁与锄经花厅。',
      poeticQuote: '半亭依粉壁，瘦石拂寒梅。',
      cameraPos: [10.2, 5.8, 8.8],
      lookAt: [-1.6, 1.8, -1.8],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 16. 耕乐堂 (Gengle Tang)
 * 同里明代处士朱祥故居：东侧耕乐堂正厅与内轩（courtyard_hall）+ 连续隔墙月门 + 西侧后园荷池拱桥、鸳鸯厅、环秀阁、墨香阁、古松轩与东西连绵游廊
 */
function buildGengleTang(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('glt', 26, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Rear garden lotus pond on west-center
  b.paintEllipseWorld(-4.6, 0.2, 8.2, 6.6, 'water', 0.13, 2.3);
  // Taihu hill mound on south-east bank of lotus pond
  b.paintEllipseWorld(1.8, 6.8, 3.4, 3.2, 'mound', 0.12, 1.5);
  b.paintEllipseWorld(-13.2, -13.0, 4.4, 3.8, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(13.5, 13.0, 4.2, 3.8, 'moss', 0.08, 1.9);

  b.addPerimeterWalls({
    moonGateOn: 'east',
    moonGatePlaque: d.gatePlaque('耕乐堂'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // East Front Mansion Axis: 耕乐堂正厅 + 前宅内轩
  b.add('hall_main', 10.8, 5.8, {
    name: d.structName(0, '耕乐堂正厅'),
    plaqueText: '耕乐堂',
    ...d.couplet(0, '耕田读史明先志', '乐水仁山养道心'),
    rotation: -90,
    scale: 1.06,
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '明代三进古朴厅堂，木柱沉厚，与西侧后园相通。'),
  });
  b.add('hall_main', 10.8, -7.8, {
    name: '前宅内轩',
    plaqueText: '耕读传家',
    rotation: -90,
    scale: 0.94,
    visualVariant: 'courtyard_hall',
  });

  // Continuous dividing wall + moon gate separating East Mansion & West Garden
  b.add('wall_white', 5.2, -14.2, { rotation: 90, scale: 0.96, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', 5.2, -9.6, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('wall_lattice', 5.2, -5.0, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('gate_moon', 5.2, -0.4, { name: '耕乐后园门', plaqueText: '耕乐', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', 5.2, 4.2, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('wall_lattice', 5.2, 8.8, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('wall_white', 5.2, 13.8, { rotation: 90, scale: 0.98, visualVariant: 'cloud_wall' });

  // West Rear Garden: 鸳鸯厅 (north) + 环秀阁 (SW) + 墨香阁 (NW) + 古松轩 (south) + 荷池青石拱桥
  b.add('hall_mandarin', -4.6, -12.6, {
    name: d.structName(1, '鸳鸯厅'),
    plaqueText: '鸳鸯厅',
    ...d.couplet(1, '一池荷气浮书阁', '半壁松风入画轩'),
    rotation: 0,
    scale: 1.04,
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(1, '南北两背脊双面花厅，南赏荷池假山、北览幽篁静院。'),
  });
  b.add('tower', -12.8, 9.6, {
    name: d.structName(2, '环秀阁'),
    plaqueText: '环秀阁',
    rotation: 45,
    scale: 1.0,
    architecturalNote: d.structDesc(2, '池畔二层木阁，登阁尽收同里黛瓦水乡天际线。'),
  });
  b.add('tower', -12.8, -8.8, {
    name: '墨香阁',
    plaqueText: d.plaque(1, '墨香阁'),
    rotation: 125,
    scale: 0.94,
  });
  b.add('study', -2.4, 12.6, {
    name: d.structName(3, '古松轩'),
    plaqueText: '古松轩',
    coupletUpper: '古松垂碧水',
    coupletLower: '明月照书斋',
    rotation: 180,
    scale: 0.96,
    architecturalNote: d.structDesc(3, '临水贴石书斋，轩前老松苍翠如墨。'),
  });
  placeGroundedBridge(b, 'bridge_arch', -4.8, 0.2, {
    name: '荷池青石桥',
    rotation: 0,
    scale: 0.94,
    architecturalNote: '单孔青石拱桥稳跨后园荷池，东接耕乐月门、西连环秀墨香双阁。',
  });

  // Continuous Ming-style Rear Garden & Front Mansion Corridors
  placeGroundedCorridor(b, 'corridor_corner', -15.6, -14.2, { name: '墨香北转廊', rotation: 0, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -10.86, -14.2, { name: '北园接轩廊', rotation: 0, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, 2.2, { name: '西园荷池廊·南', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, -2.12, { name: '西园荷池廊·北', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_corner', -15.6, 14.4, { name: '环秀南转廊', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', -10.86, 14.4, { name: '古松西连廊', rotation: 0, scale: 0.92 });

  placeGroundedCorridor(b, 'corridor_corner', 15.6, -13.2, { name: '前宅东北转廊', rotation: -90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 15.6, -8.46, { name: '耕乐东廊北段', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 15.6, -4.14, { name: '耕乐东廊中段', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 15.6, 0.18, { name: '耕乐东廊中南段', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_straight', 15.6, 4.5, { name: '耕乐东廊南段', rotation: 90, scale: 0.92 });
  placeGroundedCorridor(b, 'corridor_corner', 15.6, 9.24, { name: '前宅东南转廊', rotation: 180, scale: 0.92 });

  // Taihu cliff & peaks (zero building clipping!)
  b.add('rock_cave', 1.8, 6.8, {
    name: '耕乐太湖石崖',
    yOffset: 0.4,
    scale: 1.1,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -11.6, 1.4, {
    name: '池西孤峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 1.6, -5.6, { name: '东岸护石', scale: 0.92 });

  // Signature Flora: Ancient Pine, Lotus (clear of arch bridge!), Wax Plum, Wisteria, Osmanthus, Maple, Willow
  b.addFromDossierFlora(
    [
      [-7.8, 15.0],
      [-14.6, -16.6],
      [14.2, 14.2],
      [14.2, -15.6],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -5.2, -3.8, '北池红莲', 1.16],
    ['lotus_pond', -4.8, 4.4, '南湾芙蕖', 1.12],
    ['lotus_pond', -1.2, 2.0, '月门前池莲', 1.15],
    ['tree_pine', -6.8, 10.6, '古松轩百年老松', 1.3],
    ['tree_willow', -10.8, -4.4, '墨香池柳', 1.16],
    ['tree_plum', 1.6, -11.6, '池北老蜡梅', 1.12],
    ['tree_osmanthus', -9.2, -16.2, '后园老桂', 1.15],
    ['tree_maple', -13.6, 4.8, '环秀阁霜枫', 1.15],
    ['tree_maple', 3.4, 3.2, '临池丹枫', 1.14],
    ['tree_magnolia', 3.4, -3.8, '古紫藤', 1.12],
    ['bamboo_grove', -16.8, -5.6, '墨香修竹', 1.18],
    ['bamboo_grove', 16.8, 13.6, '东宅翠竹', 1.14],
    ['plant_banana', 1.8, 12.6, '古松芭蕉', 1.04],
  ]);

  b.add('lantern_stone', 2.4, -2.6);
  b.add('lantern_stone', -8.6, -4.2);
  b.add('lantern_stone', -4.6, -8.8);
  b.add('lantern_stone', -4.6, 8.8);
  b.add('lantern_stone', 12.2, -1.8);
  b.add('stone_table', 1.6, 14.8);
  b.add('stone_table', 12.6, -1.2);

  b.tourPath = [
    [16.8, 0],
    [11.2, 0.5],
    [5.2, -0.4],
    [-1.4, 0.2],
    [-4.8, 0.2],
    [-8.2, 0.2],
    [-4.6, -9.2],
    [-11.2, -6.5],
    [-11.2, 7.5],
    [-2.4, 9.8],
  ];
  b.paintPath(
    [
      [16.8, 0],
      [5.2, -0.4],
      [-1.4, 0.2],
      [-4.6, -8.8],
      [-10.8, 7.2],
      [-2.4, 9.8],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '鸳鸯厅南窗望荷池松轩',
    '对景',
    [-4.6, 2.2, -9.8],
    [-2.4, 2.4, 12.6],
    '自鸳鸯厅南向长窗隔荷池青石拱桥望向古松轩与百年苍松。',
  );
  b.addSightline(
    '后园月门框荷池双阁',
    '框景',
    [8.2, 1.65, -0.4],
    [-12.8, 3.6, 4.2],
    '透过正厅西侧月洞门框取西园荷池拱桥、墨香阁与环秀阁。',
  );
  b.addSightline(
    '环秀阁俯览全园池阁',
    '借景',
    [-12.8, 4.8, 9.6],
    [-4.6, 2.6, -12.6],
    '登二层环秀阁凭栏俯瞰荷池碧波、鸳鸯厅飞檐与耕乐堂屋宇。',
  );

  d.mergeViewpoints(b, [
    {
      name: '荷池拱桥映鸳鸯厅',
      subtitle: '荷池南岸平眺鸳鸯厅与墨香阁',
      description: '穿过耕乐月门立于后园荷池南岸，满池芙蕖、单孔青石拱桥、北岸鸳鸯厅与西北墨香阁飞檐清雅入画。',
      poeticQuote: '一池荷气浮书阁，半壁松风入画轩。',
      cameraPos: [-3.4, 2.05, 8.2],
      lookAt: [-6.4, 2.4, -8.8],
      mode: 'viewpoint',
    },
    {
      name: '鸳鸯厅窗观荷池',
      subtitle: '月洞门框双阁荷影',
      description: '自耕乐堂西侧月洞门框取西园荷池青石桥、环秀阁与丹枫池莲。',
      poeticQuote: '一轩分两界，满窗荷气清。',
      cameraPos: [7.55, 1.48, -0.4],
      lookAt: [-7.8, 2.1, 1.2],
      mode: 'framing',
    },
    {
      name: '环秀阁俯古镇园',
      subtitle: '登阁揽胜',
      description: '自西南环秀阁高处俯瞰全园荷池拱桥、鸳鸯厅、墨香阁与古松轩。',
      poeticQuote: '登阁收环秀，烟波满同里。',
      cameraPos: [-15.2, 9.5, 12.2],
      lookAt: [-1.5, 2.0, -2.5],
      mode: 'viewpoint',
    },
    {
      name: '古松轩畔赏湖崖',
      subtitle: '贴水松石雅境',
      description: '自古松轩前跨池北望，苍松探石、石桥连阁，尽显明代文人风骨。',
      poeticQuote: '古松垂碧水，耕乐自千秋。',
      cameraPos: [-3.2, 2.5, 9.4],
      lookAt: [-5.5, 2.4, -7.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 17. 陶氏花园 (Taoshi Huayuan)
 * 阊门内盛家浜免费文旅雅园：南宅正厅 + 连续花墙月门 + 北园曲池拱桥、陶氏花厅、探水滨池水榭、云石半亭与东西连续曲廊
 */
function buildTaoshiHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tshy', 22, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Curved pool in North Garden
  b.paintEllipseWorld(0.4, -1.8, 6.8, 5.2, 'water', 0.14, 2.1);
  b.paintEllipseWorld(9.6, 3.0, 3.2, 3.0, 'mound', 0.12, 1.5);
  b.paintEllipseWorld(-10.5, -9.8, 4.0, 3.8, 'moss', 0.08, 1.2);
  b.paintEllipseWorld(10.5, -10.5, 3.8, 3.6, 'moss', 0.08, 1.7);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('陶然居'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South Mansion Hall + Continuous Dividing Wall with Moon Gate
  b.add('hall_main', 0, 11.2, {
    name: '盛家浜前宅正厅',
    plaqueText: '盛浜旧庐',
    coupletUpper: '阊门古巷留清韵',
    coupletLower: '盛浜名园续雅风',
    rotation: 180,
    scale: 0.98,
    visualVariant: 'courtyard_hall',
  });
  b.add('wall_white', -12.6, 5.8, { rotation: 0, scale: 0.94, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -8.4, 5.8, { rotation: 0, latticePattern: 'begonia', scale: 0.94 });
  b.add('wall_lattice', -4.2, 5.8, { rotation: 0, latticePattern: 'ice_crack', scale: 0.94 });
  b.add('gate_moon', 0, 5.8, { name: '陶园入园月门', plaqueText: '陶然', rotation: 0, scale: 0.98 });
  b.add('wall_lattice', 4.2, 5.8, { rotation: 0, latticePattern: 'ice_crack', scale: 0.94 });
  b.add('wall_lattice', 8.4, 5.8, { rotation: 0, latticePattern: 'begonia', scale: 0.94 });
  b.add('wall_white', 12.6, 5.8, { rotation: 0, scale: 0.94, visualVariant: 'cloud_wall' });

  // North Garden: 陶氏花厅 + 探水滨池水榭 + 云石半亭 + 曲池青石桥
  b.add('hall_main', 0, -11.4, {
    name: d.structName(0, '陶氏花厅'),
    plaqueText: d.plaque(0, '陶然居'),
    ...d.couplet(0, '盛水浜边藏静院', '陶然轩里读青山'),
    rotation: 0,
    scale: 1.02,
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '面南临曲池，落地冰纹格扇木窗。'),
  });
  placeGroundedWatersideLounge(b, 7.6, -2.2, {
    name: d.structName(1, '滨池水榭'),
    plaqueText: '滨池水榭',
    coupletUpper: '水榭清风浮碧影',
    coupletLower: '曲池明月照陶然',
    rotation: -90,
    scale: 0.92,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '后基坐东岸、前柱探出曲池碧波，三面环水美人靠。'),
  });
  b.add('pavilion_half', 11.8, -8.4, {
    name: d.structName(2, '云石半亭'),
    plaqueText: '云石亭',
    rotation: -90,
    scale: 0.86,
  });
  placeGroundedBridge(b, 'bridge_arch', 0.2, -1.8, {
    name: '曲池青石桥',
    rotation: 0,
    scale: 0.84,
    architecturalNote: '袖珍单孔石拱桥跨曲池东西，连接清音曲廊与滨池水榭。',
  });

  // Continuous West 清音曲廊 & East-North / South Galleries
  placeGroundedCorridor(b, 'corridor_corner', -12.4, -11.4, { name: '清音北转廊', rotation: 0, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', -7.87, -11.4, { name: '花厅西连廊', rotation: 0, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', -12.4, -6.87, { name: '清音曲廊北段', rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', -12.4, -2.73, { name: '清音曲廊中段', plaqueText: d.plaque(1, '清音廊'), rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', -12.4, 1.41, { name: '清音曲廊南段', rotation: 90, scale: 0.88 });

  placeGroundedCorridor(b, 'corridor_corner', 12.4, -11.8, { name: '云石北转廊', rotation: -90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 7.87, -11.8, { name: '花厅东连廊', rotation: 0, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_corner', 12.4, 11.4, { name: '前宅东转廊', rotation: 180, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 7.87, 11.4, { name: '盛浜南连廊', rotation: 0, scale: 0.88 });

  // SE Taihu Rockery (cleanly separated from buildings!)
  b.add('rock_cave', 9.6, 3.0, {
    name: '东南太湖石假山',
    yOffset: 0.4,
    scale: 1.0,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -5.4, -6.4, {
    name: '花厅湖石峰',
    scale: 1.0,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -6.8, 2.6, { name: '曲廊点石', scale: 0.88 });

  // Flora: Osmanthus, Magnolia, Bamboo, Maple, Willow, Plum, Lotus (clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [13.4, -13.6],
      [-12.2, 11.8],
      [13.4, 13.6],
      [-13.6, -13.6],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -2.6, -4.2, '曲池睡莲', 0.98],
    ['lotus_pond', 3.4, 0.8, '池心锦鲤', 0.96],
    ['tree_osmanthus', 6.4, -13.8, '百年金桂', 1.15],
    ['tree_magnolia', -6.4, -13.8, '古白玉兰', 1.12],
    ['tree_willow', -8.4, 1.2, '清音垂柳', 1.12],
    ['bamboo_grove', -13.8, -8.5, '清音翠竹', 1.15],
    ['bamboo_grove', 13.8, -5.2, '云石修竹', 1.12],
    ['tree_maple', 12.2, -2.4, '池北红枫', 1.1],
    ['tree_plum', 6.2, 3.6, '石畔红梅', 1.05],
    ['plant_banana', -5.6, 3.4, '芭蕉', 1.0],
  ]);

  b.add('lantern_stone', -3.2, -7.8);
  b.add('lantern_stone', 3.2, -7.8);
  b.add('lantern_stone', -3.2, 3.6);
  b.add('lantern_stone', 3.2, 3.6);
  b.add('lantern_stone', -3.8, 12.6);
  b.add('stone_table', -8.4, -7.8);
  b.add('stone_table', -8.2, 11.4);

  b.tourPath = [
    [0, 14.5],
    [0, 5.8],
    [-8.5, 2.2],
    [-3.2, -1.8],
    [0.2, -1.8],
    [3.8, -1.8],
    [0, -8.2],
  ];
  b.paintPath(
    [
      [0, 14.5],
      [0, 5.8],
      [-8.5, 1.4],
      [-3.4, -1.8],
      [3.8, -1.8],
      [0, -8.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '月洞门框陶氏花厅',
    '框景',
    [0, 1.65, 8.8],
    [0, 2.4, -11.4],
    '穿过内院月洞门，曲池石桥与陶氏花厅飞檐顺中轴入画。',
  );
  b.addSightline(
    '陶氏花厅望东南石峰',
    '对景',
    [0, 2.2, -8.8],
    [9.6, 2.8, 3.0],
    '自陶氏花厅前廊南望曲池拱桥、滨池水榭与东南太湖石山。',
  );
  b.addSightline(
    '清音曲廊望滨池水榭',
    '漏景',
    [-10.2, 1.9, -2.2],
    [7.6, 2.2, -2.2],
    '自西墙清音曲廊跨池拱桥东望滨池水榭。',
  );

  d.mergeViewpoints(b, [
    {
      name: '曲池石桥映陶然',
      subtitle: '陶然月门内池畔主视点',
      description: '步入陶然月洞门立于西南曲池岸畔，单孔石拱桥、东岸探水滨池水榭与北侧陶然居花厅倒映碧波。',
      poeticQuote: '盛水浜边藏静院，陶然轩里读青山。',
      cameraPos: [-2.6, 2.0, 4.2],
      lookAt: [2.2, 2.2, -7.4],
      mode: 'viewpoint',
    },
    {
      name: '清音漏窗窥水榭',
      subtitle: '入园月门框取曲池花厅',
      description: '立于内院月洞门前北望，曲池拱桥、滨池水榭与陶氏花厅凝为水墨画幅。',
      poeticQuote: '窗透清风处，亭涵碧水深。',
      cameraPos: [0, 1.65, 9.2],
      lookAt: [0.5, 2.2, -6.5],
      mode: 'framing',
    },
    {
      name: '花厅月台俯曲池',
      subtitle: '主花厅平眺水榭假山',
      description: '自陶氏花厅前廊俯览曲池拱桥、东南太湖石假山与云石半亭。',
      poeticQuote: '陶然忘俗累，池畔老梅香。',
      cameraPos: [-0.8, 2.45, -8.2],
      lookAt: [3.2, 2.0, 1.5],
      mode: 'viewpoint',
    },
    {
      name: '水榭栏畔观竹石',
      subtitle: '东北高处俯瞰全园',
      description: '自东北高处俯瞰滨池水榭、清音曲廊与陶氏花厅格局。',
      poeticQuote: '水榭清风起，竹影入廊深。',
      cameraPos: [12.5, 8.2, -10.5],
      lookAt: [-2.0, 1.8, 1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 18. 雷氏别墅花园 (Leishi Bieshu Huayuan)
 * 庙堂巷百年国药“雷允上”后裔花园：
 * 西立雷氏青砖洋楼（republican_villa）、南侧本草花厅与北侧百草半亭、东北太湖石假山沁芳亭、药圃九曲桥与拱券长廊
 */
function buildLeishiBieshu(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('lsbs', 22, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Formal Republican-era geometric reflection basin (100% distinct from #041's organic oval pond!)
  b.fillRect(7, 9, 14, 15, 'water'); // x: -3.0..7.5, z: -6.0..6.0
  // NE yellow-stone & Taihu garden hill for 沁芳亭
  b.paintEllipseWorld(10.2, -9.8, 3.4, 3.2, 'mound', 0.12, 1.8);
  // Symmetrical medicinal-herb parterre lawns framing the Western-Chinese villa court
  b.paintEllipseWorld(-10.5, 9.6, 4.0, 3.6, 'moss', 0.06, 1.1);
  b.paintEllipseWorld(11.6, 8.8, 3.6, 3.4, 'moss', 0.06, 1.9);
  b.paintEllipseWorld(-10.5, -10.8, 3.6, 3.0, 'moss', 0.06, 2.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('诵芬堂'),
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // West Republican-Era Grand Villa 雷氏青砖洋楼 facing EAST across the formal reflection basin
  b.add('tower', -9.8, -1.6, {
    name: d.structName(0, '雷氏青砖洋楼'),
    plaqueText: d.plaque(0, '诵芬堂'),
    rotation: 90,
    scale: 1.08,
    timberFinish: 'vermilion',
    latticePattern: 'rhombus',
    visualVariant: 'republican_villa',
    architecturalNote: d.structDesc(0, '二层清水青砖西洋拱券柱廊别墅，双翼券廊舒展面向苏式方池，庙堂巷民国风华代表。'),
  });
  // South classical 本草花厅 facing north across the medicinal herb garden
  b.add('study', 4.6, 10.6, {
    name: d.structName(1, '本草花厅'),
    plaqueText: d.plaque(1, '沁芳轩'),
    ...d.couplet(0, '济世药香传百代', '清幽花木护重楼'),
    rotation: 180,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: d.structDesc(1, '位处方池南畔，木构轻巧面水，赏芍药本草与西侧洋楼柱廊相映。'),
  });
  // NE 沁芳亭 crowning the Suzhou rockery corner opposite the Republican villa
  b.add('pavilion_hex', 10.2, -9.8, {
    name: d.structName(2, '沁芳亭'),
    plaqueText: '沁芳亭',
    yOffset: 0.85,
    rotation: -45,
    scale: 0.94,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '耸立东北假山之巅，与西侧民国洋楼柱廊隔方池形成中西对景。'),
  });
  // North-Center 百草半亭 anchoring the colonnade gallery
  b.add('pavilion_half', 1.8, -11.4, {
    name: '百草药香半亭',
    plaqueText: '百草芳',
    rotation: 0,
    scale: 0.86,
    timberFinish: 'vermilion',
  });

  // Formal nine-bend stone walkway crossing the rectangular reflection basin N-S
  placeGroundedBridge(b, 'bridge_zigzag', 2.2, 0.0, {
    name: '药圃九曲桥',
    rotation: 90,
    scale: 0.94,
    architecturalNote: '青石曲桥南北横跨民国方池，串联南侧本草花厅、北侧柱廊与西侧洋楼。',
  });

  // Symmetrical Republican Arched Veranda Colonnades flanking the West Villa (拱券长廊)
  placeGroundedCorridor(b, 'corridor_corner', -12.6, -11.2, { name: '拱券北转廊', rotation: 0, scale: 0.88, timberFinish: 'vermilion', latticePattern: 'rhombus' });
  placeGroundedCorridor(b, 'corridor_straight', -8.07, -11.2, { name: '洋楼北拱券廊·西', rotation: 0, scale: 0.88, timberFinish: 'vermilion', latticePattern: 'rhombus' });
  placeGroundedCorridor(b, 'corridor_straight', -3.93, -11.2, { name: '洋楼北拱券廊·东', rotation: 0, scale: 0.88, timberFinish: 'vermilion', latticePattern: 'rhombus' });

  placeGroundedCorridor(b, 'corridor_corner', -12.6, 8.2, { name: '拱券南转廊', rotation: 90, scale: 0.88, timberFinish: 'vermilion', latticePattern: 'rhombus' });
  placeGroundedCorridor(b, 'corridor_straight', -8.07, 8.2, { name: '洋楼南拱券廊·西', rotation: 0, scale: 0.88, timberFinish: 'vermilion', latticePattern: 'rhombus' });
  placeGroundedCorridor(b, 'corridor_straight', -3.93, 8.2, { name: '洋楼南拱券廊·东', rotation: 0, scale: 0.88, timberFinish: 'vermilion', latticePattern: 'rhombus' });

  placeGroundedCorridor(b, 'corridor_corner', 12.6, 11.0, { name: '东庭南转廊', rotation: 180, scale: 0.88, timberFinish: 'chestnut' });
  placeGroundedCorridor(b, 'corridor_straight', 12.6, 6.47, { name: '本草东连廊', rotation: 90, scale: 0.88, timberFinish: 'chestnut' });

  // NE Classical Suzhou Rockery flanking 沁芳亭 (cleanly separated from buildings!)
  b.add('rock_yellow_hill', 11.4, -3.6, {
    name: '东岸黄石假山',
    yOffset: 0.3,
    scale: 1.0,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 5.8, -8.4, {
    name: '沁芳太湖立峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.8, 4.8, { name: '洋楼庭石', scale: 0.92, rockeryType: '太湖石' });

  // Medicinal-herb garden flora (广玉兰、金桂、芍药芭蕉、蜡梅、红枫、翠竹 — zero lens-blocking willow!)
  b.addFromDossierFlora(
    [
      [-13.4, -13.4],
      [13.4, -13.4],
      [-13.6, 13.6],
      [13.4, 13.4],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -0.4, -2.4, '方池清莲', 0.96],
    ['lotus_pond', 5.0, 2.8, '本草浮莲', 0.94],
    ['tree_magnolia', -5.4, -7.8, '百年广玉兰', 1.16],
    ['tree_osmanthus', -5.2, 11.6, '门前老金桂', 1.15],
    ['tree_plum', 12.2, 2.2, '寒芳蜡梅', 1.08],
    ['tree_maple', 7.2, -12.6, '沁芳红枫', 1.12],
    ['bamboo_grove', -14.2, -6.5, '西壁修竹', 1.12],
    ['bamboo_grove', 14.2, -7.2, '东墙翠竹', 1.12],
    ['plant_banana', -1.8, 11.4, '芍药芭蕉圃', 1.05],
    ['tree_pine', 13.2, -12.8, '东隅古松', 1.14],
  ]);

  b.add('lantern_stone', -5.2, -4.4);
  b.add('lantern_stone', -5.2, 1.4);
  b.add('lantern_stone', 6.8, -5.8);
  b.add('lantern_stone', 6.8, 5.8);
  b.add('lantern_stone', -1.2, 7.2);
  b.add('stone_table', -8.4, 11.6);
  b.add('stone_table', 9.8, 7.6);

  b.tourPath = [
    [0, 14.2],
    [-1.2, 8.2],
    [2.2, 5.4],
    [2.2, 0.0],
    [2.2, -5.6],
    [-4.8, -2.2],
    [10.2, -9.8],
    [4.6, 8.2],
  ];
  b.paintPath(
    [
      [0, 14.2],
      [-1.2, 8.2],
      [2.2, 5.4],
      [2.2, -7.2],
      [-5.2, -1.6],
      [8.6, 5.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '方池东望雷氏拱券洋楼',
    '对景',
    [9.4, 2.2, 4.6],
    [-9.8, 3.6, -1.6],
    '立于东岸方池畔西望，九曲桥与方池倒影直引雷氏青砖洋楼及双翼朱栏拱券长廊，中西并美。',
  );
  b.addSightline(
    '南门月洞框药圃洋楼',
    '框景',
    [0, 1.65, 18.8],
    [-6.5, 3.4, -1.6],
    '自南门月洞望入，药圃方池与西侧雷氏青砖拱券洋楼端严入框。',
  );
  b.addSightline(
    '沁芳亭仰观柱廊',
    '借景',
    [10.2, 3.2, -9.8],
    [-9.8, 3.8, -1.6],
    '自东北太湖石山沁芳亭西望雷氏洋楼双翼柱廊与百年广玉兰。',
  );

  d.mergeViewpoints(b, [
    {
      name: '方池东赏拱券洋楼',
      subtitle: '中西合璧柱廊别墅主视点',
      description: '立于雷氏别墅花园东岸方池畔西望，几何明镜池、九曲石桥、西侧民国雷氏青砖洋楼与南北双翼拱券长廊、东北沁芳亭层叠入画。',
      poeticQuote: '西廊收画影，药香满苏园。',
      cameraPos: [9.4, 2.2, 4.6],
      lookAt: [-7.8, 3.2, -2.2],
      mode: 'viewpoint',
    },
    {
      name: '拱券长廊框苏园',
      subtitle: '南门圆洞框别墅池亭',
      description: '立于庙堂巷南墙月洞门外，药圃方池与西侧雷氏青砖洋楼层叠入框。',
      poeticQuote: '济世药香传百代，清幽花木护重楼。',
      cameraPos: [0, 1.48, 17.75],
      lookAt: [-5.2, 2.4, -2.0],
      mode: 'framing',
    },
    {
      name: '沁芳亭仰观柱廊',
      subtitle: '东北山亭中西对景',
      description: '自东北假山沁芳亭西南俯望雷氏青砖拱券洋楼双翼柱廊与广玉兰古木。',
      poeticQuote: '红瓦映玉兰，亭角拂清风。',
      cameraPos: [11.6, 5.5, -10.4],
      lookAt: [-6.5, 3.0, -1.2],
      mode: 'viewpoint',
    },
    {
      name: '本草花厅观池影',
      subtitle: '南轩平眺方池曲桥',
      description: '自南侧本草花厅廊下北望方池九曲桥与东北沁芳亭倒影。',
      poeticQuote: '一池映花木，百草自芳馨。',
      cameraPos: [3.6, 2.25, 7.6],
      lookAt: [-1.5, 2.3, -5.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 19. 墨园 (Mo Yuan)
 * 姑苏城北文房水墨微园（gridSize: 20）：
 * 方形墨砚池 + 北侧润墨轩 + 西岸探水洗砚水阁 + 东南太湖石笔架三峰与笔山亭 + 东墙宣纸墨竹壁 + 西北西南连续墨竹廊
 */
function buildMoYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('moy', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Square inkstone pond in center (x: -6.0..4.5, z: -6.0..6.0)
  b.fillRect(6, 6, 13, 12, 'water');
  // SE mound for 笔架三峰 & 笔山亭
  b.paintEllipseWorld(8.6, 7.8, 2.8, 2.6, 'mound', 0.1, 1.7);
  b.paintEllipseWorld(10.5, -3.5, 2.2, 5.2, 'moss', 0.06, 1.2);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('墨园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // North 润墨轩
  b.add('study', 0, -9.8, {
    name: d.structName(0, '润墨轩'),
    plaqueText: d.plaque(1, '润墨轩'),
    ...d.couplet(0, '一池碧水堪磨墨', '三叠湖峰可架毫'),
    rotation: 0,
    scale: 0.98,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '坐北朝南三间书画轩，南望端溪砚池与太湖石笔架三峰。'),
  });
  // SE 笔山亭
  b.add('pavilion_square', 8.6, 7.8, {
    name: d.structName(1, '笔山亭'),
    plaqueText: '笔山亭',
    yOffset: 0.72,
    rotation: -45,
    scale: 0.88,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '倚太湖石笔架主峰而立，如朱印落款于水墨画角。'),
  });
  // West 洗砚水阁 cantilevered east directly over square inkstone pond!
  placeGroundedWatersideLounge(b, -6.8, 1.0, {
    name: d.structName(2, '洗砚水阁'),
    plaqueText: '洗砚水阁',
    coupletUpper: '墨池洗砚浮花影',
    coupletLower: '粉壁题诗映竹痕',
    rotation: 90,
    scale: 0.9,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '后基坐西岸、前柱探身方砚池，东望粉墙墨竹宣纸画壁。'),
  });

  // Continuous West & North-East Connected Corridors (keeping East white bamboo canvas pristine!)
  placeGroundedCorridor(b, 'corridor_corner', -11.2, -9.8, { name: '润墨西转廊', rotation: 0, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -6.77, -9.8, { name: '北轩西连廊', rotation: 0, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -11.2, -5.37, { name: '墨竹西廊·北', rotation: 90, scale: 0.86 });

  placeGroundedCorridor(b, 'corridor_corner', -11.2, 10.2, { name: '墨池西南转廊', rotation: 90, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -11.2, 5.77, { name: '墨竹西廊·南', rotation: 90, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -6.77, 10.2, { name: '砚池南短廊', rotation: 0, scale: 0.86 });

  placeGroundedCorridor(b, 'corridor_corner', 10.6, -9.8, { name: '宣纸东北转廊', rotation: -90, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', 6.17, -9.8, { name: '北轩东连廊', rotation: 0, scale: 0.86 });

  // Low 洗砚石 steps at edge of inkstone pond
  b.add('stepping_stones', -2.0, -1.5, {
    name: '洗砚石汀步',
    rotation: 15,
    scale: 0.88,
  });

  // Prominent Three-peak Taihu Brush-Rest centerpiece (笔架三峰) rimming the east edge of the inkstone pool!
  b.add('rock_taihu_peak', 4.8, -2.2, {
    name: '笔架山·中峰',
    scale: 1.32,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 7.2, -4.2, {
    name: '笔架山·东峰',
    scale: 1.04,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 5.4, 1.6, {
    name: '笔架山·西峰',
    scale: 1.0,
    rockeryType: '太湖石',
  });

  // Ink-wash botany: Purple/Slender Bamboo on east white wall, Green Plum, Pine, Banana, Maple
  b.addFromDossierFlora(
    [
      [11.6, -1.5],
      [-11.8, -11.8],
      [11.8, -11.6],
      [-11.8, 11.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 0.4, 0.8, '砚池清涟', 0.92],
    ['lotus_pond', -2.0, 3.2, '墨池游鱼', 0.88],
    ['bamboo_grove', 11.8, -4.8, '宣纸粉墙墨竹', 1.18],
    ['bamboo_grove', 11.8, 3.2, '东墙修竹', 1.12],
    ['plant_banana', 9.2, -6.2, '怀素芭蕉', 1.02],
    ['tree_plum', -5.4, -7.2, '绿萼老梅', 1.04],
    ['tree_pine', 5.6, -11.8, '古罗汉松', 1.12],
    ['tree_maple', -5.6, 11.8, '南庭鸡爪槭', 1.04],
    ['tree_osmanthus', 4.2, 10.6, '园角老桂', 1.02],
    ['tree_willow', -8.4, 7.2, '南岸烟柳', 1.06],
  ]);

  b.add('lantern_stone', -3.2, -6.4, { scale: 0.85 });
  b.add('lantern_stone', 3.2, -6.4, { scale: 0.85 });
  b.add('lantern_stone', -3.4, 7.6, { scale: 0.84 });
  b.add('lantern_stone', 4.4, 8.2, { scale: 0.84 });
  b.add('stone_table', -7.2, 7.8, { scale: 0.86 });
  b.add('stone_table', 6.8, -6.2, { scale: 0.84 });

  b.tourPath = [
    [0, 12.2],
    [-4.8, 8.2],
    [-8.4, 5.2],
    [-2.0, -1.5],
    [0, -6.8],
    [6.5, -6.2],
    [8.6, 7.8],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [-7.2, 7.8],
      [-8.4, -6.5],
      [0, -6.8],
      [6.5, -6.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '润墨窗收笔架三峰',
    '对景',
    [0, 2.2, -7.2],
    [5.8, 2.6, 1.8],
    '自润墨轩长窗南望端溪方砚池与太湖石笔架三峰，浑似文人水墨轴画。',
  );
  b.addSightline(
    '南门月洞框墨池轩影',
    '框景',
    [0, 1.65, 16.8],
    [0, 2.2, -9.8],
    '透过南墙满月门洞框取方砚池、笔架三峰与润墨轩素雅檐角。',
  );
  b.addSightline(
    '洗砚水阁观竹壁',
    '漏景',
    [-4.8, 2.1, 1.0],
    [11.8, 2.6, -1.5],
    '自洗砚水阁东望粉墙上的芭蕉墨竹剪影与池面倒影。',
  );

  d.mergeViewpoints(b, [
    {
      name: '砚池南畔望润墨轩',
      subtitle: '庭心仰瞻笔架峰与润墨轩',
      description: '立于南岸端溪方砚池畔北望，奇峭太湖石笔架三峰立于石台池际，洗砚水阁、宣纸墨竹粉壁与北侧润墨轩相映成画。',
      poeticQuote: '一池碧水堪磨墨，三叠湖峰可架毫。',
      cameraPos: [-1.8, 2.05, 8.6],
      lookAt: [1.8, 2.55, -5.8],
      mode: 'viewpoint',
    },
    {
      name: '润墨窗收笔架峰',
      subtitle: '南门框水墨方砚',
      description: '立于南墙月洞门外向北望去，端溪砚池、太湖石笔架三峰与润墨轩入画。',
      poeticQuote: '池作端溪砚，石为太湖毫。',
      cameraPos: [0, 1.48, 16.25],
      lookAt: [0.8, 2.1, -3.5],
      mode: 'framing',
    },
    {
      name: '洗砚水阁观竹壁',
      subtitle: '水墨剪影对望',
      description: '自洗砚水阁东望粉墙墨竹、芭蕉与东南笔架三峰倒影。',
      poeticQuote: '粉墙宣纸白，竹影墨痕新。',
      cameraPos: [-5.2, 2.3, 1.2],
      lookAt: [6.8, 2.2, -1.0],
      mode: 'viewpoint',
    },
    {
      name: '笔山亭角揽全园',
      subtitle: '印章角俯览',
      description: '自东南笔山亭高处俯瞰全园水墨色调、方砚池与润墨轩。',
      poeticQuote: '亭小如朱印，款落墨池隅。',
      cameraPos: [10.6, 5.8, 9.4],
      lookAt: [-1.5, 1.8, -2.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 20. 顾氏花园 (Gushi Huayuan)
 * 申庄前4号清代巷陌宅园（gridSize: 20）：
 * 南侧顾氏正厅与双翼南廊 + 连续花墙砖雕门楼 + 北园L形小曲池拱桥、清音小筑、申庄清韵亭与连续西墙曲廊
 */
function buildGushiHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('gshy', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // L-shaped small pond in East/NE & Center-East of rear garden
  b.fillRect(5, 10, 10, 15, 'water');
  b.fillRect(8, 7, 11, 13, 'water');
  b.paintEllipseWorld(9.4, -9.2, 2.6, 2.6, 'mound', 0.1, 1.8);
  b.paintEllipseWorld(-9.5, -8.5, 3.0, 2.8, 'moss', 0.08, 1.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('传经堂'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South 顾氏正厅 + Continuous dividing lattice wall & moon gate
  b.add('hall_main', 0, 10.2, {
    name: d.structName(0, '顾氏正厅·花厅'),
    plaqueText: '传经堂',
    coupletUpper: '传经世泽垂青史',
    coupletLower: '申巷清风拂画堂',
    rotation: 180,
    scale: 0.9,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
  });
  b.add('wall_white', -11.4, 5.2, { rotation: 0, scale: 0.92, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -7.2, 5.2, { rotation: 0, latticePattern: 'swastika', scale: 0.92 });
  b.add('wall_lattice', -3.6, 5.2, { rotation: 0, latticePattern: 'begonia', scale: 0.85 });
  b.add('gate_moon', 0, 5.2, { name: '申庄砖雕门楼', plaqueText: '清音', rotation: 0, scale: 0.94 });
  b.add('wall_lattice', 3.8, 5.2, { rotation: 0, latticePattern: 'ice_crack', scale: 0.88 });
  b.add('wall_lattice', 7.8, 5.2, { rotation: 0, latticePattern: 'swastika', scale: 0.92 });
  b.add('wall_white', 11.6, 5.2, { rotation: 0, scale: 0.9, visualVariant: 'cloud_wall' });

  // North Garden: 清音小筑 (study), NE 申庄清韵亭, Grounded L-pond arch bridge
  b.add('study', -2.8, -10.2, {
    name: '清音小筑花厅',
    plaqueText: d.plaque(1, '清音小筑'),
    ...d.couplet(0, '书香绕巷承先泽', '竹影摇窗入静园'),
    rotation: 0,
    scale: 0.92,
    timberFinish: 'chestnut',
  });
  b.add('pavilion_hex', 9.4, -9.2, {
    name: d.structName(1, '申庄清韵亭'),
    plaqueText: '清韵亭',
    yOffset: 0.72,
    rotation: -45,
    scale: 0.88,
    architecturalNote: d.structDesc(1, '立于东北湖石小丘之上，轻巧飞檐伸出花木丛间。'),
  });
  placeGroundedBridge(b, 'bridge_arch', 4.2, -1.2, {
    name: 'L池青石拱桥',
    rotation: 90,
    scale: 0.8,
    architecturalNote: '小巧单孔青石桥跨L形曲池南湾，连缀申庄门楼与东北清韵亭。',
  });

  // Continuous West Wall Gallery & South Forecourt Flanking Corridors
  placeGroundedCorridor(b, 'corridor_corner', -11.0, -10.2, { name: '清音西北转廊', rotation: 0, scale: 0.86, latticePattern: 'ice_crack' });
  placeGroundedCorridor(b, 'corridor_straight', -11.0, -5.77, { name: d.structName(2, '贴墙曲廊·北'), rotation: 90, scale: 0.86, latticePattern: 'ice_crack' });
  placeGroundedCorridor(b, 'corridor_straight', -11.0, -1.73, { name: '贴墙曲廊·中', rotation: 90, scale: 0.86, latticePattern: 'ice_crack' });
  placeGroundedCorridor(b, 'corridor_straight', -11.0, 2.31, { name: '贴墙曲廊·南', rotation: 90, scale: 0.86, latticePattern: 'ice_crack' });

  placeGroundedCorridor(b, 'corridor_corner', -11.0, 10.2, { name: '前庭西南转廊', rotation: 90, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', -6.57, 10.2, { name: '传经西连廊', rotation: 0, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_corner', 11.0, 10.2, { name: '前庭东南转廊', rotation: 180, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', 6.57, 10.2, { name: '传经东连廊', rotation: 0, scale: 0.86 });

  // NE Taihu rockery & garden path boulders (cleanly separated from buildings!)
  b.add('rock_taihu_peak', 9.0, -3.4, {
    name: '东北太湖石立峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -1.8, -3.8, { name: '庭前湖石', scale: 0.9 });
  b.add('rock_scatter', 8.0, 1.4, { name: '曲径叠石', scale: 0.9, rockeryType: '太湖石' });
  b.add('rock_cave', 3.4, -9.8, { name: '北壁石洞', scale: 0.92, rockeryType: '太湖石' });

  // Flora: Osmanthus, Begonia/Plum, Bamboo, Maple, Banana, Willow, Lotus (clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-11.8, -12.0],
      [11.8, 12.0],
      [-11.8, 12.0],
      [4.2, -12.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 0.4, -0.4, '曲池锦鲤', 0.88],
    ['lotus_pond', 7.2, -5.2, 'L池夏莲', 0.9],
    ['tree_osmanthus', -6.8, -5.8, '百年丹桂', 1.12],
    ['tree_plum', 11.0, 2.2, '庭院海棠蜡梅', 1.04],
    ['tree_willow', -7.2, -3.4, '清池垂柳', 1.06],
    ['bamboo_grove', -12.2, -6.8, '西廊翠竹', 1.12],
    ['bamboo_grove', 12.2, -4.5, '东墙修竹', 1.1],
    ['tree_maple', 11.8, -11.8, '东北鸡爪槭', 1.05],
    ['tree_maple', -3.2, 1.4, '清池红枫', 1.04],
    ['tree_plum', 3.4, -7.2, '曲池红梅', 1.02],
    ['plant_banana', -6.2, 7.6, '正厅芭蕉', 0.98],
    ['tree_pine', 6.5, 7.6, '前院罗汉松', 1.05],
  ]);

  b.add('lantern_stone', -3.5, 2.2, { scale: 0.85 });
  b.add('lantern_stone', 2.2, -5.5, { scale: 0.85 });
  b.add('lantern_stone', -3.2, -6.6, { scale: 0.84 });
  b.add('lantern_stone', 4.2, 2.6, { scale: 0.84 });
  b.add('stone_table', -6.6, -9.2, { scale: 0.85 });
  b.add('stone_table', 6.2, 7.8, { scale: 0.84 });

  b.tourPath = [
    [0, 12.2],
    [0, 5.2],
    [4.2, 2.0],
    [4.2, -1.2],
    [4.2, -4.4],
    [-2.8, -7.2],
    [-8.5, -2.5],
    [9.4, -9.2],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [0, 5.2],
      [4.2, 2.0],
      [-8.5, 2.0],
      [-8.5, -6.5],
      [-2.8, -7.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '门楼月洞框清韵亭',
    '框景',
    [0, 1.65, 8.2],
    [9.4, 2.8, -9.2],
    '透过申庄砖雕月洞门北望，L形小池拱桥与东北申庄清韵亭尽入圆框。',
  );
  b.addSightline(
    '西廊跨池望湖峰',
    '漏景',
    [-8.5, 2.0, -2.5],
    [9.0, 2.6, -3.4],
    '沿西墙曲廊东望，老桂、石拱桥与太湖石立峰映入L池清波。',
  );
  b.addSightline(
    '清音小筑望正厅飞檐',
    '对景',
    [-2.8, 2.2, -7.8],
    [0, 2.8, 10.2],
    '自清音小筑前檐南望L池水面与顾氏正厅重檐。',
  );

  d.mergeViewpoints(b, [
    {
      name: '花厅檐下赏庭池',
      subtitle: '园径平眺叠石与六角亭',
      description: '步过申庄砖雕门楼沿园径北望，L形曲池拱桥、层叠太湖峰石、茂林修竹与东北申庄清韵六角亭一览无遗。',
      poeticQuote: '静院桂香远，清池石影寒。',
      cameraPos: [-5.6, 2.05, 3.2],
      lookAt: [5.4, 2.4, -6.4],
      mode: 'viewpoint',
    },
    {
      name: '半廊冰窗映六角亭',
      subtitle: '内院月洞门框景',
      description: '自申庄砖雕门洞望入，L形清池拱桥、太湖立峰与申庄清韵亭入框成画。',
      poeticQuote: '半廊收瘦石，一窗锁幽芳。',
      cameraPos: [0, 1.48, 7.05],
      lookAt: [3.2, 2.1, -6.8],
      mode: 'framing',
    },
    {
      name: '六角亭俯青瓦庭',
      subtitle: '东北高隅俯览',
      description: '自东北申庄清韵亭俯瞰L形池沼、西墙曲廊与顾氏正厅。',
      poeticQuote: '亭小藏春色，巷深隔俗音。',
      cameraPos: [11.2, 6.2, -10.5],
      lookAt: [-2.0, 1.8, 3.0],
      mode: 'viewpoint',
    },
    {
      name: '清音小筑望拱桥',
      subtitle: '北轩南眺池桥全景',
      description: '立于清音小筑阶前南眺L池青石拱桥倒影与顾氏正厅飞檐。',
      poeticQuote: '书香绕巷承先泽，竹影摇窗入静园。',
      cameraPos: [-2.8, 2.15, -7.2],
      lookAt: [3.2, 1.9, 1.8],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 21. 双塔影园 (Shuangtaying Yuan)
 * 借景罗汉院北宋双塔之绝妙微园（gridSize: 20）：
 * 连续低矮北垣引双塔倒影入园、规整低岸中心镜池、南岸面北映双轩（rotation: 180!）、东岸凌波小亭、西壁连续定慧听风廊与东南角廊
 */
function buildShuangtayingYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('styy', 20, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Broad lush organic Taihu-rock-rimmed mirror pond reflecting the Twin Pagodas cleanly!
  b.paintEllipseWorld(0.4, -1.6, 7.6, 6.2, 'water', 0.14, 2.3);
  b.paintEllipseWorld(9.6, -4.8, 2.6, 2.6, 'mound', 0.1, 1.6);
  // Crisp courtyard paving strictly around south 映双轩 & lakeside viewing terrace
  b.paintEllipseWorld(0, 9.8, 6.8, 3.0, 'paving', 0.05, 0.8);
  b.paintEllipseWorld(-4.6, 6.6, 3.2, 2.0, 'paving', 0.05, 1.2);

  // Perimeter walls with EXTRA-LOW northern parapet lattice so Twin Pagodas & lush greenery dominate instead of blank white wall!
  b.addPerimeterWalls({
    skipNorth: true,
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('双塔影园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });
  {
    const half = b.halfSpan - 1.1;
    const step = 4.55;
    const count = Math.max(3, Math.round((half * 2) / step));
    const actualStep = (half * 2) / count;
    const wallScale = actualStep / 4.55;
    for (let i = 0; i < count; i++) {
      const wx = -half + (i + 0.5) * actualStep;
      b.add('wall_lattice', wx, -half, {
        name: '低矮借景双塔花窗垣',
        rotation: 0,
        scale: wallScale,
        yOffset: -0.68,
        latticePattern: 'ice_crack',
      });
    }
  }

  // South 映双轩 facing NORTH (rotation: 180) directly across mirror pond toward Twin Pagodas!
  b.add('hall_main', 0, 9.8, {
    name: d.structName(0, '映双轩'),
    plaqueText: d.plaque(1, '双笔涵青'),
    ...d.couplet(0, '千载双峰浮碧水', '一轩明月照清波'),
    rotation: 180,
    scale: 1.0,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '坐南朝北，北面落地长窗洞开，坐轩同时仰望实塔、俯鉴池底双塔倒影。'),
  });
  // East 凌波小亭 on NE Taihu stone spit (cleanly framed in VP1 right third!)
  b.add('pavilion_hex', 9.6, -4.8, {
    name: d.structName(1, '凌波小亭'),
    plaqueText: '凌波亭',
    yOffset: 0.65,
    rotation: -90,
    scale: 0.9,
    architecturalNote: d.structDesc(1, '立于池东湖石矶头，侧角收摄双塔与水廊全景。'),
  });
  // NW 听钟半亭 uncropped inside left third of Twin Pagoda vista!
  b.add('pavilion_half', -6.2, -9.8, {
    name: '听钟半亭',
    plaqueText: '听钟',
    rotation: 0,
    scale: 0.84,
    timberFinish: 'chestnut',
  });

  // Continuous curved West-to-NW 定慧听风廊 & SE Corner Gallery (preserving wide open NNE Twin Pagoda corridor!)
  placeGroundedCorridor(b, 'corridor_corner', -10.8, -9.6, { name: '听风北转廊', rotation: 0, scale: 0.86, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_straight', -10.8, -5.17, { name: d.structName(2, '定慧听风廊·北'), rotation: 90, scale: 0.86, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_straight', -10.8, -1.13, { name: '定慧听风廊·中', plaqueText: '听风廊', rotation: 90, scale: 0.86, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_straight', -10.8, 2.91, { name: '定慧听风廊·南', rotation: 90, scale: 0.86, latticePattern: 'begonia' });
  placeGroundedCorridor(b, 'corridor_corner', -10.8, 7.34, { name: '映双西南转廊', rotation: 90, scale: 0.86, latticePattern: 'begonia' });

  placeGroundedCorridor(b, 'corridor_corner', 10.8, 8.8, { name: '凌波东南转廊', rotation: 180, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', 10.8, 4.37, { name: '东岸短廊', rotation: 90, scale: 0.86 });
  placeGroundedCorridor(b, 'corridor_straight', 6.37, 8.8, { name: '映双东连廊', rotation: 0, scale: 0.86 });

  b.add('stepping_stones', 0.4, 3.2, {
    name: '池南低岸汀步',
    rotation: 8,
    scale: 0.86,
  });

  // Organic Taihu stone rim hugging the mirror pond (ZERO blobby right-edge clip, ZERO sky obstruction!)
  b.add('rock_taihu_peak', 8.2, 1.8, {
    name: '东矶太湖石峰',
    scale: 0.96,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -6.8, -3.6, { name: '西岸湖石驳岸', scale: 0.94, rockeryType: '太湖石' });
  b.add('rock_scatter', 5.8, -6.8, { name: '北岸湖石矶', scale: 0.9, rockeryType: '太湖石' });
  b.add('rock_scatter', -2.6, -7.8, { name: '西北叠石岸', scale: 0.88, rockeryType: '太湖石' });

  // Flanking Bamboo & Low Shore Flora — NNE Twin Pagodas sky lane (x: -1..+10, z < -8) kept 100% OPEN!
  addSeasonalComplements(b, [
    ['lotus_pond', -2.4, -1.6, '东池睡莲', 0.94],
    ['lotus_pond', 3.4, -2.6, '塔影浮莲', 0.92],
    ['bamboo_grove', -12.2, -7.4, '西垣夹景竹', 1.15],
    ['bamboo_grove', 12.2, 6.2, '东垣修竹', 1.12],
    ['tree_plum', -7.2, -11.4, '低干红梅', 0.94],
    ['tree_osmanthus', -8.8, 11.2, '南庭老金桂', 1.1],
    ['tree_magnolia', 8.6, 11.4, '南庭白玉兰', 1.08],
    ['tree_maple', -12.0, 4.5, '西廊红枫', 1.05],
    ['tree_pine', -11.4, -11.4, '西北苍松', 1.04],
    ['tree_willow', -7.4, 2.2, '西岸烟柳', 1.02],
    ['plant_banana', -5.8, 10.6, '映双芭蕉', 0.96],
  ]);

  b.add('lantern_stone', -3.2, 5.4, { scale: 0.85 });
  b.add('lantern_stone', 3.6, 5.4, { scale: 0.85 });
  b.add('lantern_stone', -6.8, -1.5, { scale: 0.84 });
  b.add('lantern_stone', 6.8, -6.8, { scale: 0.84 });
  b.add('stone_table', -7.2, 7.2, { scale: 0.85 });
  b.add('stone_table', 7.2, -10.4, { scale: 0.84 });

  b.tourPath = [
    [0, 12.4],
    [-5.8, 8.8],
    [-8.4, 2.2],
    [-8.4, -4.5],
    [0.4, 3.2],
    [7.4, -4.8],
    [0, 6.6],
  ];
  b.paintPath(
    [
      [0, 12.4],
      [-7.8, 7.2],
      [-7.8, -6.5],
      [7.4, -6.5],
      [7.4, 6.5],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '映双轩北窗借宋代双塔',
    '借景',
    [-4.6, 2.05, 6.2],
    [3.5, 6.8, -24.0],
    '自映双轩西南池畔越过开阔湖石镜池与低矮北垣，直收园外罗汉院北宋双塔凌空双影与清波倒影。',
  );
  b.addSightline(
    '听风廊跨池望凌波亭',
    '对景',
    [-8.4, 2.0, -1.5],
    [9.6, 2.4, -4.8],
    '自西侧定慧听风廊东望池面倒影与东岸凌波小亭。',
  );
  b.addSightline(
    '南门月洞框映双池影',
    '框景',
    [2.32, 1.65, 16.8],
    [1.2, 3.4, -10.5],
    '透过南墙满月门洞收摄映双轩、镜池与北向双塔天际线。',
  );

  d.mergeViewpoints(b, [
    {
      name: '映双池畔揽双塔',
      subtitle: '宽阔湖石镜池借景双塔主视点',
      description: '立于映双轩西南临池岸畔东北远眺，有机太湖石镜池倒映清波，定慧听风廊、听钟半亭与凌波亭拱卫左右，罗汉院双塔凌空并峙。',
      poeticQuote: '双峰插云碧，双影落清池。',
      cameraPos: [-4.6, 2.05, 6.2],
      lookAt: [2.4, 4.6, -12.0],
      mode: 'viewpoint',
    },
    {
      name: '映双轩窗框双塔',
      subtitle: '南门圆洞框取镜池双塔',
      description: '立于南墙月洞门外越过庭院与低矮北垣花窗望向罗汉院双塔方位。',
      poeticQuote: '千载双峰浮碧水，一轩明月照清波。',
      cameraPos: [4.2, 1.56, 16.15],
      lookAt: [4.2, 2.8, -10.0],
      mode: 'framing',
    },
    {
      name: '凌波亭侧赏池廊',
      subtitle: '东岸水亭西望',
      description: '立于东岸凌波小亭前，西侧定慧听风廊翠竹与水面波光柔美相融。',
      poeticQuote: '水定塔影静，竹深廊韵幽。',
      cameraPos: [7.4, 2.55, -4.2],
      lookAt: [-5.5, 2.0, 2.5],
      mode: 'viewpoint',
    },
    {
      name: '听风廊漏窗透石',
      subtitle: '西南高处俯瞰全园',
      description: '自西南高处俯瞰映双轩、有机湖石镜池、低矮北垣与凌波小亭。',
      poeticQuote: '廊回花影动，池净双塔明。',
      cameraPos: [-11.5, 6.8, 11.2],
      lookAt: [1.5, 1.8, -2.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 22. 詹氏花园 (Zhanshi Huayuan)
 * 闾邱坊徽苏融合高墙深巷宅园（gridSize: 20）：
 * 南侧詹氏明德厅与双翼南廊 + 连续隔墙备弄圆洞门 + 北园藏春花厅、西壁怡心半亭曲廊、东北赏春角廊、东池黄石崖与青石小桥
 */
function buildZhanshiHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zshy', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // East clear pond edged with yellow stone
  b.paintEllipseWorld(5.4, -1.6, 5.0, 4.8, 'water', 0.12, 2.3);
  b.paintEllipseWorld(8.6, -7.2, 2.6, 2.6, 'mound', 0.11, 1.5);
  b.paintEllipseWorld(-7.4, -8.5, 4.0, 4.0, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(-7.4, 1.5, 3.8, 3.6, 'moss', 0.08, 1.8);
  b.paintEllipseWorld(9.5, 9.5, 3.6, 3.2, 'moss', 0.08, 2.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('明德堂'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // South 詹氏明德厅 + Continuous dividing wall & moon gate
  b.add('hall_main', 0, 10.2, {
    name: d.structName(0, '詹氏明德厅'),
    plaqueText: '明德厅',
    coupletUpper: '明德传家承徽韵',
    coupletLower: '闾邱深巷挹姑苏',
    rotation: 180,
    scale: 0.9,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '木构端庄厚实，体现徽苏商儒世家持重之风。'),
  });
  b.add('wall_white', -11.4, 5.2, { rotation: 0, scale: 0.92, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -7.2, 5.2, { rotation: 0, latticePattern: 'begonia', scale: 0.92 });
  b.add('wall_lattice', -3.6, 5.2, { rotation: 0, latticePattern: 'swastika', scale: 0.85 });
  b.add('gate_moon', 0, 5.2, { name: '备弄圆洞园门', plaqueText: '藏春', rotation: 0, scale: 0.94 });
  b.add('wall_lattice', 3.8, 5.2, { rotation: 0, latticePattern: 'ice_crack', scale: 0.88 });
  b.add('wall_lattice', 7.8, 5.2, { rotation: 0, latticePattern: 'begonia', scale: 0.92 });
  b.add('wall_white', 11.6, 5.2, { rotation: 0, scale: 0.9, visualVariant: 'cloud_wall' });

  // North Garden: 藏春花厅 + 西壁怡心半亭 + 藏春青石小桥
  b.add('study', -3.2, -10.2, {
    name: d.structName(1, '藏春花厅'),
    plaqueText: d.plaque(0, '藏春轩'),
    ...d.couplet(0, '高墙隔断红尘事', '小院留存碧水春'),
    rotation: 0,
    scale: 0.94,
    architecturalNote: d.structDesc(1, '推窗即见黄石镶边清池与太湖奇峰。'),
  });
  b.add('pavilion_half', -9.8, -1.8, {
    name: d.structName(2, '怡心半亭'),
    plaqueText: d.plaque(1, '怡心亭'),
    rotation: 90,
    scale: 0.86,
  });
  placeGroundedBridge(b, 'bridge_arch', 5.4, -1.6, {
    name: '藏春青石小桥',
    rotation: 90,
    scale: 0.8,
    architecturalNote: '单孔青石小桥横跨东池南北，连缀备弄圆门与东北黄石松崖。',
  });

  // Continuous NW, NE, SW & SE Corridors (all 4 quadrants architecturally framed!)
  placeGroundedCorridor(b, 'corridor_corner', -10.8, -10.4, { name: '藏春西转廊', rotation: 0, scale: 0.84 });
  placeGroundedCorridor(b, 'corridor_straight', -10.8, -6.07, { name: '西墙漏窗曲廊·北', rotation: 90, scale: 0.84 });
  placeGroundedCorridor(b, 'corridor_straight', -10.8, 2.2, { name: '西墙漏窗曲廊·南', rotation: 90, scale: 0.84 });

  placeGroundedCorridor(b, 'corridor_corner', 10.8, -10.4, { name: '赏春东北角廊', rotation: -90, scale: 0.84 });
  placeGroundedCorridor(b, 'corridor_straight', 6.47, -10.4, { name: '藏春东连廊', rotation: 0, scale: 0.84 });
  placeGroundedCorridor(b, 'corridor_straight', 10.8, -6.07, { name: '东垣观石廊', rotation: 90, scale: 0.84 });

  placeGroundedCorridor(b, 'corridor_corner', -10.8, 10.2, { name: '明德西南转廊', rotation: 90, scale: 0.84 });
  placeGroundedCorridor(b, 'corridor_straight', -6.47, 10.2, { name: '前庭西廊', rotation: 0, scale: 0.84 });
  placeGroundedCorridor(b, 'corridor_corner', 10.8, 10.2, { name: '明德东南转廊', rotation: 180, scale: 0.84 });
  placeGroundedCorridor(b, 'corridor_straight', 6.47, 10.2, { name: '前庭东廊', rotation: 0, scale: 0.84 });

  // Multi-layered courtyard Taihu & yellow-stone hybrid rockery (cleanly separated from buildings & corridors!)
  b.add('rock_yellow_hill', 7.4, -6.8, {
    name: '东北黄石崖基',
    yOffset: 0.35,
    scale: 0.98,
    rockeryType: '黄石',
  });
  b.add('rock_cave', -0.4, -3.2, {
    name: '藏春湖石洞峰',
    scale: 0.98,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -5.2, -4.6, {
    name: '庭心太湖奇峰',
    scale: 1.04,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 9.2, 2.2, {
    name: '池南太湖立峰',
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 1.2, -5.8, { name: '黄石驳岸石', scale: 0.92, rockeryType: '黄石' });

  // Moss & Calamus courtyard flora (罗汉松、玉簪、芭蕉、金桂、翠竹、红枫、梅、莲 — lotus clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-11.8, 11.8],
      [11.8, 11.8],
      [-7.4, -12.0],
      [4.2, -12.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 2.4, -1.8, '清池菖蒲莲', 0.88],
    ['lotus_pond', 8.2, -1.4, '锦鲤微潭', 0.86],
    ['tree_pine', 3.4, -11.4, '百年罗汉松', 1.14],
    ['plant_banana', -6.8, 1.5, '深院芭蕉', 1.02],
    ['tree_osmanthus', -8.4, -7.8, '庭中老桂花', 1.1],
    ['tree_willow', 9.8, -2.4, '东池垂柳', 1.06],
    ['bamboo_grove', -12.0, 2.2, '西壁修竹', 1.12],
    ['bamboo_grove', 12.2, -2.5, '东墙翠竹', 1.1],
    ['tree_maple', 12.0, -11.8, '东北红枫', 1.06],
    ['tree_maple', -3.0, 1.4, '藏春丹枫', 1.04],
    ['tree_plum', 9.8, 4.2, '塘畔蜡梅', 1.02],
  ]);

  b.add('lantern_stone', -3.5, -5.5, { scale: 0.85 });
  b.add('lantern_stone', 2.4, 2.8, { scale: 0.84 });
  b.add('lantern_stone', 5.4, -5.2, { scale: 0.84 });
  b.add('lantern_stone', -3.6, 7.6, { scale: 0.84 });
  b.add('stone_table', -3.4, -2.4, { scale: 0.86 });
  b.add('stone_table', 6.2, 7.6, { scale: 0.84 });

  b.tourPath = [
    [0, 12.2],
    [0, 5.2],
    [5.4, 1.8],
    [5.4, -1.6],
    [5.4, -5.0],
    [-3.2, -7.2],
    [-7.6, -1.8],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [0, 5.2],
      [5.4, 1.8],
      [-7.5, 2.2],
      [-7.5, -5.5],
      [-3.2, -7.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '圆洞门透藏春池石',
    '框景',
    [0, 1.65, 8.2],
    [7.4, 2.4, -6.8],
    '穿过深宅备弄圆洞门，黄石崖基、青石小桥与清池老松顿入框中。',
  );
  b.addSightline(
    '藏春花厅望黄石湖峰',
    '对景',
    [-2.5, 2.2, -7.8],
    [9.2, 2.5, 2.2],
    '自藏春花厅南眺黄石镶边清池、拱桥与东南太湖立峰。',
  );
  b.addSightline(
    '怡心半亭观竹池',
    '漏景',
    [-7.8, 2.1, -1.8],
    [7.4, 2.8, -6.8],
    '倚西壁怡心半亭东望清池石桥、黄石假山与百年罗汉松。',
  );

  d.mergeViewpoints(b, [
    {
      name: '藏春庭石望花厅',
      subtitle: '内院叠石望藏春轩主视点',
      description: '步入备弄圆洞门立于藏春庭东南池畔，层叠太湖峰石与黄石清池铺展前景，深木藏春轩花厅与怡心半亭清雅入画。',
      poeticQuote: '高墙隔断红尘事，小院留存碧水春。',
      cameraPos: [3.8, 2.05, 3.9],
      lookAt: [-2.4, 2.4, -8.8],
      mode: 'viewpoint',
    },
    {
      name: '圆洞门透藏春景',
      subtitle: '备弄圆洞框藏春池',
      description: '立于备弄圆洞园门前北望，青石小桥、黄石湖峰与百年罗汉松入框成画。',
      poeticQuote: '一洞穿深巷，满园藏好春。',
      cameraPos: [0, 1.48, 7.05],
      lookAt: [3.2, 2.0, -5.2],
      mode: 'framing',
    },
    {
      name: '藏春花厅望叠石',
      subtitle: '花厅平眺黄石湖峰',
      description: '自藏春花厅前檐望向黄石崖基、清池小桥与太湖立峰。',
      poeticQuote: '黄石稳山脚，湖峰出云端。',
      cameraPos: [-3.2, 2.35, -7.5],
      lookAt: [6.5, 2.2, -1.5],
      mode: 'viewpoint',
    },
    {
      name: '怡心半亭观竹池',
      subtitle: '高隅俯览全庭',
      description: '自东北高处俯瞰黄石清池、怡心半亭、藏春花厅与明德正厅。',
      poeticQuote: '半亭收静气，一水照幽篁。',
      cameraPos: [11.5, 6.8, -10.5],
      lookAt: [-2.0, 1.8, 2.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 23. 唐寅故居遗址 (Tangyin Guju Yizhi / 桃花坞唐寅故居)
 * 双荷花池明式遗址园林：
 * 东西双荷花池中通碧渠并架南北向单孔石拱桥、北侧梦墨堂与学圃堂、南岸探水桃花仙馆、西侧绯红桃林与六如亭、东西连绵诗画碑廊
 */
function buildTangyinGuju(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tygj', 26, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Twin Ming-stone-edged Lotus Ponds (双荷花池) linked by central water channel under bridge!
  b.paintEllipseWorld(-6.2, 0.2, 4.6, 5.2, 'water', 0.11, 1.8);
  b.paintEllipseWorld(6.2, 0.2, 4.6, 5.2, 'water', 0.11, 2.9);
  b.fillRect(11, 10, 14, 15, 'water'); // Central connecting channel x: -4.5..4.5, z: -3.0..3.0
  // SW hill mound for 六如亭 in the Peach Blossom Grove
  b.paintEllipseWorld(-12.8, 9.2, 3.6, 3.6, 'mound', 0.13, 2.1);
  b.paintEllipseWorld(-13.2, -3.5, 3.2, 5.2, 'moss', 0.08, 1.3);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('桃花仙馆'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // North Scholar Halls: 梦墨堂 + 学圃堂·蛱蝶斋
  b.add('hall_main', -4.6, -11.8, {
    name: d.structName(0, '梦墨堂'),
    plaqueText: d.plaque(0, '梦墨堂'),
    ...d.couplet(1, '半醒半醉日复日', '花落花开年复年'),
    rotation: 0,
    scale: 1.06,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    architecturalNote: d.structDesc(0, '唐寅生前泼墨挥毫接待吴门好友之核心厅堂。'),
  });
  b.add('study', 7.8, -11.8, {
    name: d.structName(1, '学圃堂·蛱蝶斋'),
    plaqueText: '学圃堂',
    coupletUpper: '桃花坞里桃花庵',
    coupletLower: '桃花庵下桃花仙',
    rotation: 0,
    scale: 0.98,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '重现唐寅旧斋名号，素雅格扇窗外即桃花翠竹。'),
  });

  // South 桃花仙馆 cantilevered north over East Lotus Pond + SW 六如亭 + Center N-S Dual-Pond Arch Bridge!
  placeGroundedWatersideLounge(b, 6.2, 8.0, {
    name: d.structName(2, '桃花仙馆'),
    plaqueText: d.plaque(1, '桃花仙馆'),
    ...d.couplet(0, '别人笑我太疯癫', '我笑他人看不穿'),
    rotation: 180,
    scale: 1.0,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '后基坐南岸、前柱悬探东荷花池，重现“酒醒只在花前坐”遗韵。'),
  });
  b.add('pavilion_hex', -12.8, 9.2, {
    name: '六如亭',
    plaqueText: '六如亭',
    yOffset: 0.9,
    rotation: 45,
    scale: 0.94,
  });
  placeGroundedBridge(b, 'bridge_arch', 0, 0.2, {
    name: '双荷花池石桥',
    rotation: 90,
    scale: 0.96,
    architecturalNote: '单孔青石拱桥南北跨越双荷连通碧渠，桥下东、西双荷花池水脉贯通。',
  });

  // Continuous East 吴门诗画碑廊 & West 桃蹊曲廊
  placeGroundedCorridor(b, 'corridor_corner', 15.4, 12.6, { name: '碑廊东南转廊', rotation: 180, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, 7.76, { name: '吴门诗画碑廊·南', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, 3.34, { name: '吴门诗画碑廊·中', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, -1.08, { name: '吴门诗画碑廊·北', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 15.4, -5.5, { name: '学圃东连廊', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_corner', 15.4, -10.34, { name: '碑廊东北转廊', rotation: -90, scale: 0.94 });

  placeGroundedCorridor(b, 'corridor_corner', -15.4, -12.6, { name: '梦墨西北转廊', rotation: 0, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -10.56, -12.6, { name: '北轩西连廊', rotation: 0, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -15.4, -7.76, { name: '桃蹊曲廊·北', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -15.4, -3.34, { name: '桃蹊曲廊·中', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -15.4, 1.08, { name: '桃蹊曲廊·南', rotation: 90, scale: 0.94 });

  // Ming-style clean rockeries (zero clipping!)
  b.add('rock_yellow_hill', -12.6, 3.8, {
    name: '桃坞黄石坡',
    yOffset: 0.3,
    scale: 1.04,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 11.8, -5.8, {
    name: '学圃太湖立峰',
    scale: 1.1,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -7.2, 6.8, { name: '池岸湖石', scale: 0.94 });

  // Peach Blossom Grove (tree_plum), Twin-Pond Lotus (clear of arch bridge!), Willows, Bamboo, Ginkgo
  b.addFromDossierFlora(
    [
      [-14.6, -15.4],
      [14.2, 15.2],
      [-5.2, 13.8],
      [14.8, -14.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -6.6, 0.2, '西荷花池', 1.2],
    ['lotus_pond', 6.6, 0.2, '东荷花池', 1.2],
    ['tree_plum', -12.4, -1.8, '桃花坞碧桃林', 1.22],
    ['tree_plum', -8.8, 13.2, '六如亭绯桃', 1.18],
    ['tree_plum', -1.8, -7.2, '梦墨堂红桃', 1.14],
    ['tree_plum', -9.8, -5.8, '桃池春色·西', 1.18],
    ['tree_plum', 10.6, -5.6, '桃池春色·东', 1.16],
    ['tree_plum', 12.2, 6.2, '仙馆碧桃', 1.15],
    ['tree_plum', 11.8, 12.6, '南岸红桃', 1.12],
    ['tree_plum', -4.2, 12.8, '月门红桃', 1.16],
    ['tree_maple', 3.6, 13.4, '桃坞丹枫', 1.14],
    ['tree_magnolia', 2.2, -10.4, '梦墨春兰', 1.12],
    ['tree_willow', -11.4, -6.2, '池西垂柳', 1.16],
    ['tree_willow', 11.8, 1.2, '池东垂柳', 1.14],
    ['bamboo_grove', 16.8, -8.5, '蛱蝶斋翠竹', 1.18],
    ['bamboo_grove', -16.8, 13.8, '六如修竹', 1.16],
    ['tree_plum', 2.0, -14.6, '桃花坞古桃', 1.22],
    ['tree_pine', -15.2, 15.2, '桃坞苍松', 1.16],
    ['tree_osmanthus', 11.2, 15.2, '仙馆丹桂', 1.12],
  ]);

  b.add('lantern_stone', -2.5, -7.8);
  b.add('lantern_stone', 2.5, -7.8);
  b.add('lantern_stone', -2.4, 4.6);
  b.add('lantern_stone', 2.4, 4.6);
  b.add('lantern_stone', -2.8, 13.8);
  b.add('stone_table', -8.4, 9.6);
  b.add('stone_table', 11.2, -9.2);

  b.tourPath = [
    [0, 16.2],
    [0, 9.6],
    [0, 3.8],
    [0, 0.2],
    [0, -3.6],
    [-4.6, -8.5],
    [7.8, -8.5],
    [13.8, -1.5],
    [-10.5, 7.2],
  ];
  b.paintPath(
    [
      [0, 16.2],
      [0, 3.8],
      [0, -3.6],
      [-4.6, -8.5],
      [7.8, -8.5],
      [6.2, 11.2],
    ],
    'path',
    1.05,
  );

  b.addSightline(
    '梦墨堂南望双荷池',
    '对景',
    [-4.6, 2.2, -8.8],
    [6.2, 2.2, 8.0],
    '自梦墨堂明式长窗南眺双荷花池、单孔石拱桥与桃花仙馆，风流尽现。',
  );
  b.addSightline(
    '南门月洞框双池石桥',
    '框景',
    [0, 1.65, 21.2],
    [0, 2.2, -11.8],
    '透过南墙满月洞门北望，双荷石拱桥与梦墨堂直入画框。',
  );
  b.addSightline(
    '六如亭东眺桃花坞',
    '借景',
    [-12.8, 3.2, 9.2],
    [11.8, 2.6, -5.8],
    '登西侧六如亭东望双荷花池、绯红桃林与吴门诗画碑廊。',
  );

  d.mergeViewpoints(b, [
    {
      name: '双荷桥畔醉花烟',
      subtitle: '桃池春色 · 双荷拱桥望梦墨堂',
      description: '立于双荷花池南畔碧波前北望，单孔青石拱桥横跨双池，绯红灼灼的桃花林环抱梦墨堂与学圃堂。',
      poeticQuote: '酒醒只在花前坐，波明双荷开。',
      cameraPos: [-4.2, 2.1, 9.2],
      lookAt: [0.4, 2.35, -6.8],
      mode: 'viewpoint',
    },
    {
      name: '梦墨窗框桃池春',
      subtitle: '南门月洞框双荷梦墨堂',
      description: '立于南墙月洞门外向北望去，双荷花池石拱桥、绯红桃林与梦墨堂层叠入框。',
      poeticQuote: '窗外桃花坞，池边梦墨人。',
      cameraPos: [0, 1.48, 20.75],
      lookAt: [-0.6, 2.1, -4.5],
      mode: 'framing',
    },
    {
      name: '六如亭俯桃花坞',
      subtitle: '西南山亭高览',
      description: '自西南六如亭高处俯瞰双荷花池、桃花仙馆与诗画碑廊。',
      poeticQuote: '不见五陵豪杰墓，无花无酒锄作田。',
      cameraPos: [-15.2, 8.2, 12.2],
      lookAt: [2.0, 2.0, -1.5],
      mode: 'viewpoint',
    },
    {
      name: '梦墨堂望桃花仙馆',
      subtitle: '北堂南眺双池拱桥',
      description: '立于梦墨堂阶前南望双荷青石拱桥、桃花仙馆与十里绯桃。',
      poeticQuote: '半醒半醉日复日，花落花开年复年。',
      cameraPos: [-3.8, 2.3, -8.2],
      lookAt: [3.2, 1.9, 6.2],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 24. 渔庄 (Yu Zhuang / 余庄)
 * 石湖东岸民国文人湖畔别墅：
 * 西侧敞开直面石湖万顷烟波（skipWest）+ 觉庵主厅、探水临湖水榭、石湖赏月亭 + 东侧内院曲池拱桥、余氏金石斋与连绵名流诗碑廊
 */
function buildYuZhuang(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('yz', 22, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // West open Shihu Lake borrowed water edge (cols 0..3 => x in [-16.5, -10.5])
  b.fillRect(0, 0, 21, 3, 'water');
  // East curved small inner pond
  b.paintEllipseWorld(5.8, 1.5, 4.2, 4.6, 'water', 0.14, 2.2);
  // NE rockery mound & open Shihu lakeside green lawn
  b.paintEllipseWorld(10.2, -8.4, 2.8, 2.8, 'mound', 0.12, 1.5);
  b.paintEllipseWorld(11.4, 11.4, 3.0, 2.8, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(-6.8, 10.6, 3.4, 3.8, 'moss', 0.08, 1.9);

  // Skip West wall & water walls so Shihu Lake panoramic view is completely open!
  b.addPerimeterWalls({
    skipWest: true,
    skipWaterWalls: true,
    moonGateOn: 'east',
    moonGatePlaque: d.gatePlaque('渔庄'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // West-facing Shihu Lakefront Buildings: 觉庵主厅 + 探水临湖水榭 + 石湖赏月亭
  b.add('hall_main', -3.8, -5.8, {
    name: d.structName(0, '觉庵主厅'),
    plaqueText: d.plaque(1, '觉庵'),
    ...d.couplet(0, '一水石湖涵塔影', '半村渔火照觉庵'),
    rotation: -90,
    scale: 1.02,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '面湖三间敞厅，推西窗即收上方山楞伽塔与石湖万顷烟波。'),
  });
  placeGroundedWatersideLounge(b, -8.8, 5.4, {
    name: d.structName(2, '临湖水榭'),
    plaqueText: '水榭串月',
    coupletUpper: '石湖烟波浮画槛',
    coupletLower: '串月清辉照渔庄',
    rotation: -90,
    scale: 0.96,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '后基坐岸、前柱探向石湖万顷碧波，农历八月十八石湖串月最佳赏月雅座。'),
  });
  b.add('pavilion_square', -6.8, -12.5, {
    name: '石湖赏月亭',
    plaqueText: '楞伽烟波',
    rotation: -65,
    scale: 0.9,
    timberFinish: 'chestnut',
  });
  // Secondary SE 金石书斋 anchoring SE quadrant!
  b.add('study', 8.0, 11.6, {
    name: '余氏金石斋',
    plaqueText: '金石雅集',
    rotation: -155,
    scale: 0.88,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '民国金石书画家余觉夫妇藏印读画静斋，收束东南角建筑天际线。',
  });

  // Grounded Inner Pond Arch Bridge
  placeGroundedBridge(b, 'bridge_arch', 5.8, 1.5, {
    name: '内池石桥',
    rotation: 0,
    scale: 0.86,
    architecturalNote: '单孔青石拱桥稳跨东院内池，西连觉庵、东通渔庄石门。',
  });

  // Continuous North & East Monument Corridor (民国名流诗碑廊)
  placeGroundedCorridor(b, 'corridor_corner', 12.8, -12.6, { name: '碑廊东北转廊', rotation: -90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 8.27, -12.6, { name: '北院游廊东段', rotation: 0, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 4.13, -12.6, { name: '北院游廊中段', rotation: 0, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 0.0, -12.6, { name: '北院游廊西段', rotation: 0, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 12.8, -8.07, { name: d.structName(1, '民国名流诗碑廊·北'), rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 12.8, -3.93, { name: '民国名流诗碑廊·中', rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_straight', 12.8, 3.8, { name: '民国名流诗碑廊·南', rotation: 90, scale: 0.88 });
  placeGroundedCorridor(b, 'corridor_corner', 12.8, 8.33, { name: '碑廊东南转廊', rotation: 180, scale: 0.88 });

  // Inner Courtyard Yellow & Taihu Rockery (cleanly separated from buildings & corridors!)
  b.add('rock_yellow_hill', 9.2, -7.8, {
    name: '东隅黄石假山',
    yOffset: 0.4,
    scale: 0.98,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 10.6, 5.8, {
    name: '内院太湖石峰',
    scale: 1.0,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 1.4, -3.8, { name: '池西点石', scale: 0.9 });

  // Lakeside Willows, Red Plum, Osmanthus, Maple, Lotus (clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-7.6, 12.8],
      [13.4, 13.4],
      [2.2, -10.2],
      [13.8, -14.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -13.2, -2.5, '石湖外莲', 1.15],
    ['lotus_pond', 4.6, -1.8, '内池碧莲', 0.96],
    ['lotus_pond', 7.2, 4.4, '东湾锦鲤', 0.92],
    ['tree_willow', -8.4, -2.6, '石湖垂柳', 1.18],
    ['tree_willow', -8.0, -8.2, '湖堤烟柳', 1.15],
    ['tree_plum', 1.2, 11.6, '范村遗梅', 1.08],
    ['tree_osmanthus', -0.4, -9.6, '觉庵丹桂', 1.12],
    ['tree_maple', 8.4, -14.4, '碑廊红枫', 1.1],
    ['tree_maple', 9.2, 3.6, '东庭丹枫', 1.12],
    ['tree_plum', 9.6, -4.6, '池畔红梅', 1.08],
    ['tree_pine', 11.4, -2.2, '内院古松', 1.12],
    ['bamboo_grove', 14.2, -11.4, '碑廊修竹', 1.12],
    ['plant_banana', 3.4, 12.2, '金石斋芭蕉', 1.0],
  ]);

  b.add('lantern_stone', -3.8, 0.5, { scale: 0.88 });
  b.add('lantern_stone', 1.2, 5.2, { scale: 0.88 });
  b.add('lantern_stone', 2.4, 1.5, { scale: 0.86 });
  b.add('lantern_stone', 9.2, 1.5, { scale: 0.86 });
  b.add('lantern_stone', -3.4, -11.0, { scale: 0.86 });
  b.add('stone_table', -3.4, 10.4, { scale: 0.88 });
  b.add('stone_table', 4.6, -9.2, { scale: 0.86 });

  b.tourPath = [
    [13.5, 0],
    [9.2, 1.5],
    [5.8, 1.5],
    [2.4, 1.5],
    [-3.8, -2.8],
    [-6.6, 5.4],
    [-6.8, -10.5],
  ];
  b.paintPath(
    [
      [13.5, 0],
      [9.2, 1.5],
      [2.4, 1.5],
      [-2.5, -5.5],
      [-6.6, 5.4],
      [6.2, 9.6],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '觉庵西窗借石湖楞伽',
    '借景',
    [-2.5, 2.2, -5.8],
    [-20.0, 4.5, -8.5],
    '透过觉庵主厅西向长窗，石湖烟波与上方山楞伽塔影尽收眼底。',
  );
  b.addSightline(
    '东门月洞框内池觉庵',
    '框景',
    [18.2, 1.65, 0],
    [-6.8, 2.5, -5.8],
    '立于渔庄东门月洞外西望，内院曲池石桥、觉庵主厅与远方石湖连为一线。',
  );
  b.addSightline(
    '临湖水榭北望赏月亭',
    '对景',
    [-6.8, 2.2, 5.4],
    [-6.8, 2.6, -12.5],
    '立于西岸临湖水榭北望湖堤垂柳、觉庵主厅与赏月亭。',
  );

  d.mergeViewpoints(b, [
    {
      name: '临湖水榭听渔歌',
      subtitle: '石湖柳岸远借上方楞伽塔',
      description: '立于渔庄湖畔青草垂柳间西望，临湖水榭悬挑石湖碧波，觉庵主厅映衬湖堤烟柳，远方上方山楞伽塔影耸立云端。',
      poeticQuote: '渔舟唱晚处，余庄月满楼。',
      cameraPos: [1.2, 2.1, 5.2],
      lookAt: [-11.0, 2.7, -2.0],
      mode: 'viewpoint',
    },
    {
      name: '觉庵西窗借楞伽',
      subtitle: '东门穿园借石湖框景',
      description: '自东墙渔庄月洞门西望，内池青石拱桥与觉庵主厅之后即是浩渺石湖烟波。',
      poeticQuote: '窗纳千顷碧，塔浮一湖烟。',
      cameraPos: [17.75, 1.48, 0],
      lookAt: [-6.5, 2.2, -1.8],
      mode: 'framing',
    },
    {
      name: '碑廊内池赏瘦石',
      subtitle: '高隅俯览双水格局',
      description: '自东北高处俯瞰内院曲池拱桥、碑廊、金石斋与西侧石湖大水面。',
      poeticQuote: '石刻留鸿爪，小池养静心。',
      cameraPos: [12.5, 7.8, -12.5],
      lookAt: [-3.5, 1.8, 1.5],
      mode: 'viewpoint',
    },
    {
      name: '内池拱桥映觉庵',
      subtitle: '东院南岸观拱桥',
      description: '立于余氏金石斋前北望内池青石拱桥与觉庵主厅黛瓦。',
      poeticQuote: '一水石湖涵塔影，半村渔火照觉庵。',
      cameraPos: [5.8, 1.95, 7.8],
      lookAt: [4.2, 2.0, -3.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 25. 古松园 (Gusong Yuan)
 * 木渎万平米大园：
 * 东侧前宅精雕凤楼与正厅（courtyard_hall）+ 连续隔墙月门 + 西侧后园五百年明代古罗汉松半岛、太湖石曲池、江南罕见连续双层复廊、探水古松水榭、松风亭与九曲桥
 */
function buildGusongYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('gsy', 28, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Curved Taihu-edged pond in west rear garden wrapping south & west around the ancient pine peninsula
  b.paintEllipseWorld(-7.8, 2.5, 6.8, 8.6, 'water', 0.14, 2.4);
  b.paintEllipseWorld(-2.4, 7.6, 5.2, 4.6, 'water', 0.13, 1.8);
  // Central peninsula / mound for 500-year Ming Luohan Pine!
  b.paintEllipseWorld(-2.8, -1.5, 3.8, 3.4, 'moss', 0.1, 1.2);
  // NW Taihu rockery hill for 松风亭
  b.paintEllipseWorld(-12.6, -10.8, 3.6, 3.4, 'mound', 0.13, 3.1);
  b.paintEllipseWorld(13.5, -13.5, 4.2, 3.8, 'moss', 0.08, 1.7);
  b.paintEllipseWorld(13.5, 13.5, 4.2, 3.8, 'moss', 0.08, 2.5);

  b.addPerimeterWalls({
    moonGateOn: 'east',
    moonGatePlaque: d.gatePlaque('古松园'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // East Front Mansion: 雕花凤楼 + 前宅正厅 (courtyard_hall)
  b.add('tower', 11.8, -3.5, {
    name: d.structName(0, '雕花凤楼'),
    plaqueText: d.plaque(1, '凤楼'),
    rotation: -90,
    scale: 1.06,
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '前宅二层雕花大楼，梁枋挂落遍雕百鸟朝凤戏文人物。'),
  });
  b.add('hall_mandarin', 11.8, 9.8, {
    name: '前宅正厅',
    plaqueText: '山塘巨宅',
    coupletUpper: '百鸟朝凤雕画栋',
    coupletLower: '千年古镇隐名园',
    rotation: -90,
    scale: 1.0,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
  });

  // Continuous dividing wall & moon gate separating Front Mansion & Rear Pine Garden
  b.add('wall_white', 5.2, -16.2, { rotation: 90, scale: 0.96, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', 5.2, -11.6, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('wall_lattice', 5.2, -7.0, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('gate_moon', 5.2, -2.4, { name: '古松园月门', plaqueText: '古松园', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', 5.2, 2.2, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('wall_lattice', 5.2, 6.8, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('wall_lattice', 5.2, 11.4, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });
  b.add('wall_white', 5.2, 16.0, { rotation: 90, scale: 0.98, visualVariant: 'cloud_wall' });

  // West Rear Garden: Continuous 绕池双层复廊 (lower U-gallery + authentic elevated 2nd-story viewing gallery!)
  placeGroundedCorridor(b, 'corridor_corner', -16.8, -14.8, { name: '复廊西北转廊', rotation: 0, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -11.75, -14.8, { name: '北翼复廊西段', rotation: 0, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -7.15, -14.8, { name: '北翼复廊中段', rotation: 0, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -2.55, -14.8, { name: '北翼复廊东段', rotation: 0, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, -9.75, { name: '绕池双层复廊·北下廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, -5.15, { name: d.structName(1, '绕池双层复廊·下廊北'), rotation: 90, scale: 0.98, architecturalNote: d.structDesc(1, '江南罕见上下双层长廊，下层亲水赏鱼、上层平视五百年古罗汉松。') });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, -0.55, { name: '绕池双层复廊·下廊中', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, 4.05, { name: '绕池双层复廊·下廊南', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, 8.65, { name: '西园南下廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_corner', -16.8, 13.7, { name: '复廊西南转廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -11.75, 13.7, { name: '古松南连廊', rotation: 0, scale: 0.98 });

  // Elevated 2nd-story viewing gallery overlooking the 500-year Ming Luohan Pine!
  placeGroundedCorridor(b, 'corridor_straight', -16.8, -5.15, { name: '绕池双层复廊·上廊北', yOffset: 2.75, rotation: 90, scale: 0.96, timberFinish: 'vermilion' });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, -0.55, { name: '绕池双层复廊·上廊中', yOffset: 2.75, rotation: 90, scale: 0.96, timberFinish: 'vermilion', architecturalNote: '二层凌空赏松游廊，与五百年古罗汉松枝冠齐平对话。' });
  placeGroundedCorridor(b, 'corridor_straight', -16.8, 4.05, { name: '绕池双层复廊·上廊南', yOffset: 2.75, rotation: 90, scale: 0.96, timberFinish: 'vermilion' });

  // East Mansion Wing Galleries
  placeGroundedCorridor(b, 'corridor_corner', 16.8, -14.4, { name: '凤楼东北转廊', rotation: -90, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', 16.8, -9.45, { name: '东宅北廊', rotation: 90, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_corner', 16.8, 14.4, { name: '前宅东南转廊', rotation: 180, scale: 0.96 });
  placeGroundedCorridor(b, 'corridor_straight', 16.8, 9.45, { name: '东宅南廊', rotation: 90, scale: 0.96 });

  // Cantilevered 古松水榭 facing north across pond toward the 500-year pine!
  placeGroundedWatersideLounge(b, -3.2, 13.0, {
    name: d.structName(2, '古松水榭'),
    plaqueText: '松风水榭',
    ...d.couplet(0, '五百岁苍松迎客醉', '一千年古镇入画来'),
    rotation: 180,
    scale: 1.02,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '后基坐南岸、前柱悬探碧池，与五百年古罗汉松形成绝佳对景。'),
  });
  b.add('pavilion_square', -12.6, -10.8, {
    name: '松风亭',
    plaqueText: '松风亭',
    yOffset: 0.92,
    rotation: 45,
    scale: 0.96,
  });
  placeGroundedBridge(b, 'bridge_zigzag', -7.2, 3.6, {
    name: '碧池九曲桥',
    rotation: 22,
    scale: 1.02,
    architecturalNote: '青石九曲桥跨碧池西湾，稳接双层复廊与五百年古松半岛。',
  });

  // Hero 500-Year Ming Ancient Luohan Pine Centerpiece!
  b.add('tree_pine', -2.8, -1.5, {
    name: '五百年明代古罗汉松',
    plaqueText: '古松镇园',
    scale: 1.48,
    architecturalNote: '树龄逾五百载，高十余米、树冠如云盖，为全园空间绝对主角。',
  });

  // Taihu rockeries cradling the pool & 松风亭 (cleanly separated from buildings!)
  b.add('rock_cave', -7.4, -9.6, {
    name: '太湖石洞壑',
    yOffset: 0.35,
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 1.4, -8.5, {
    name: '池东太湖立峰',
    scale: 1.15,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -12.2, 9.8, { name: '池岸湖石群', scale: 1.0 });

  // Supporting Four-Season Flora
  b.addFromDossierFlora(
    [
      [15.4, -17.2],
      [15.4, 17.2],
      [-15.2, 17.2],
      [1.8, -16.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -9.4, -2.5, '松池夏荷', 1.2],
    ['lotus_pond', -2.8, 7.6, '曲桥莲影', 1.15],
    ['tree_maple', -13.8, 4.5, '池西霜枫', 1.18],
    ['tree_maple', -5.6, -6.2, '古松霜枫', 1.16],
    ['tree_willow', -12.6, 5.8, '曲池垂柳', 1.16],
    ['tree_osmanthus', 2.2, 14.2, '水榭金桂', 1.15],
    ['tree_plum', -0.5, -12.2, '北院红梅', 1.12],
    ['tree_magnolia', 8.8, 15.8, '凤楼玉兰', 1.14],
    ['bamboo_grove', -18.8, 11.2, '复廊翠竹', 1.18],
    ['bamboo_grove', 18.6, -16.2, '东宅修竹', 1.16],
    ['plant_banana', 1.8, 11.4, '水榭芭蕉', 1.05],
  ]);

  b.add('lantern_stone', 1.8, -4.8);
  b.add('lantern_stone', -5.8, 10.6);
  b.add('lantern_stone', -10.8, 5.2);
  b.add('lantern_stone', -3.4, 2.2);
  b.add('lantern_stone', 13.4, 4.6);
  b.add('lantern_stone', -8.8, -11.8);
  b.add('stone_table', 1.5, -1.5);
  b.add('stone_table', 12.2, 3.2);

  b.tourPath = [
    [16.8, 0],
    [12.2, 4.2],
    [5.2, -2.4],
    [1.2, -1.5],
    [-3.6, 2.2],
    [-7.2, 3.6],
    [-11.2, 5.2],
    [-3.2, 14.8],
    [-12.6, -10.8],
  ];
  b.paintPath(
    [
      [16.8, 0],
      [5.2, -2.4],
      [0.8, -1.5],
      [-3.6, 2.2],
      [-11.2, 5.2],
      [-14.5, 13.7],
      [-3.2, 15.2],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '月洞门框五百年古松',
    '框景',
    [8.2, 1.65, -2.4],
    [-2.8, 3.5, -1.5],
    '透过前宅西侧“古松园”月洞门，五百年明代古罗汉松苍劲华盖迎面入框。',
  );
  b.addSightline(
    '古松水榭仰松望凤楼',
    '对景',
    [-3.2, 2.2, 11.2],
    [-2.8, 4.2, -1.5],
    '立于池南古松水榭北望，古罗汉松独干擎天，背景双层复廊连绵如画。',
  );
  b.addSightline(
    '双层复廊上廊平视松冠',
    '借景',
    [-14.5, 4.6, -0.5],
    [11.8, 4.2, -3.5],
    '漫步二层复廊上廊平视古罗汉松苍髯枝冠，东眺雕花凤楼重檐。',
  );

  d.mergeViewpoints(b, [
    {
      name: '古松水榭仰苍髯',
      subtitle: '古松月门内池畔主视点',
      description: '步入古松园月洞门立于东南碧波岸畔，五百年明代古罗汉松自苍干至云盖全幅矗立，背后江南罕见双层复廊与九曲桥清晰映入碧水。',
      poeticQuote: '虬枝映碧镜，清风满木渎。',
      cameraPos: [3.2, 2.1, 6.4],
      lookAt: [-7.2, 3.2, -2.6],
      mode: 'viewpoint',
    },
    {
      name: '上层复廊平框古松',
      subtitle: '古松园月门框古松',
      description: '自前宅隔墙“古松园”月洞门望去，五百年古罗汉松虬枝与碧池双层复廊入画。',
      poeticQuote: '登廊平松盖，一窗涵五百春。',
      cameraPos: [7.55, 1.48, -2.4],
      lookAt: [-5.5, 2.35, -1.5],
      mode: 'framing',
    },
    {
      name: '松风亭俯全园碧波',
      subtitle: '西北假山俯览',
      description: '自西北松风亭高处俯瞰五百年古罗汉松、双层复廊、九曲桥荷池与雕花凤楼。',
      poeticQuote: '亭高收烟翠，古园气韵长。',
      cameraPos: [-16.2, 10.5, -14.8],
      lookAt: [1.5, 2.2, 2.5],
      mode: 'viewpoint',
    },
    {
      name: '九曲桥望五百古松',
      subtitle: '池西复廊前仰松',
      description: '自双层复廊南阶东北望碧池九曲桥与五百年明代古罗汉松苍盖。',
      poeticQuote: '五百岁苍松迎客醉，一千年古镇入画来。',
      cameraPos: [-12.2, 2.3, 8.8],
      lookAt: [-2.8, 3.2, -1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 26. 保圣寺 (Baosheng Si)
 * 甪直千年古刹寺园双脉：
 * 东路千年古刹轴线（天王殿、唐代经幢、保圣寺古物馆罗汉堂、千年古银杏群、禅院东廊）+ 连续隔墙甫里门 + 西路陆龟蒙斗鸭池、单孔石拱桥、清风亭、天随子诗斋与甫里诗碑西廊
 */
function buildBaoshengSi(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('bss', 28, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // West Garden 斗鸭池 (Duck-Fighting Pond of Tang poet Lu Guimeng) extending into serene forecourt bay
  b.paintEllipseWorld(-8.2, 0.4, 6.2, 7.2, 'water', 0.12, 2.1);
  b.paintEllipseWorld(-3.2, 1.4, 4.4, 4.2, 'water', 0.11, 1.7);
  // Subtle moss & ancient tree gardens
  b.paintEllipseWorld(-11.8, -12.5, 3.8, 3.4, 'moss', 0.08, 1.3);
  b.paintEllipseWorld(12.2, -2.5, 3.6, 7.0, 'moss', 0.08, 1.8);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('保圣教寺'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // East Temple Axis: 天王殿 (south) + 保圣寺古物馆·罗汉堂 (north)
  b.add('hall_main', 8.6, 11.6, {
    name: '天王殿·古刹山门',
    plaqueText: '保圣教寺',
    coupletUpper: '梁朝古刹钟声远',
    coupletLower: '甫里清池柳影深',
    rotation: 180,
    scale: 1.06,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });
  b.add('hall_mandarin', 8.6, -9.6, {
    name: d.structName(0, '保圣寺古物馆（罗汉堂）'),
    plaqueText: '罗汉古物馆',
    ...d.couplet(0, '半堂泥塑传千古', '一水清风吊甫里'),
    rotation: 0,
    scale: 1.14,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '民国名师范文照设计建成，珍护首批国保宋代壁塑泥塑罗汉群像。'),
  });
  // Prominent Tang Stone Sutra Pillar 唐代尊胜陀罗尼经幢 centered cleanly in forecourt facing 斗鸭池
  b.add('lantern_stone', 6.4, -1.2, {
    name: d.structName(1, '唐代尊胜陀罗尼经幢'),
    scale: 1.25,
    visualVariant: 'sutra_pillar',
    architecturalNote: d.structDesc(
      1,
      '唐大中八年镌造八角石雕佛经幢，莲瓣须弥座、八面经文幢身与重檐宝盖，峙立罗汉古物馆前庭遥映斗鸭池。',
    ),
  });

  // Southern dividing wall & 甫里园门 moon gate (leaving central 斗鸭池-to-罗汉古物馆 sightline completely open!)
  b.add('gate_moon', 1.2, 11.4, { name: '甫里园门', plaqueText: '清风', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', 1.2, 15.8, { rotation: 90, latticePattern: 'swastika', scale: 0.96 });
  b.add('wall_white', 1.2, -15.6, { rotation: 90, scale: 0.96, visualVariant: 'cloud_wall' });

  // West 斗鸭池 Garden: 清风亭 + 天随子诗斋 (SW quadrant!) + 斗鸭池石拱桥
  b.add('pavilion_square', -8.6, -11.6, {
    name: d.structName(2, '清风亭'),
    plaqueText: d.plaque(1, '清风亭'),
    rotation: 15,
    scale: 0.98,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '立于斗鸭池北畔，毗邻晚唐诗人陆龟蒙（天随子）墓祠。'),
  });
  b.add('study', -8.6, 12.8, {
    name: '天随子诗斋',
    plaqueText: '甫里诗社',
    coupletUpper: '甫里扁舟浮笠泽',
    coupletLower: '清风一水伴幽篁',
    rotation: 180,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '斗鸭池南岸晚唐诗人陆龟蒙纪念诗斋，隔石拱桥与清风亭南北对景。',
  });
  placeGroundedBridge(b, 'bridge_arch', -8.2, 0.4, {
    name: '斗鸭池石拱桥',
    rotation: 0,
    scale: 1.0,
    architecturalNote: '单孔青石拱桥横跨斗鸭池，东通甫里园门、西连甫里诗碑西廊。',
  });

  // Continuous West 甫里诗碑西廊 & East 禅院东碑廊
  placeGroundedCorridor(b, 'corridor_corner', -16.6, -13.6, { name: '甫里西北转廊', rotation: 0, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.6, -8.55, { name: '甫里诗碑西廊·北', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.6, -3.95, { name: '甫里诗碑西廊·中北', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.6, 0.65, { name: '甫里诗碑西廊·中南', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.6, 5.25, { name: '甫里诗碑西廊·南', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -16.6, 9.85, { name: '天随西连廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_corner', -16.6, 14.9, { name: '甫里西南转廊', rotation: 90, scale: 0.98 });

  placeGroundedCorridor(b, 'corridor_corner', 16.6, -13.6, { name: '禅院东北转廊', rotation: -90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.6, -8.55, { name: '禅院东碑廊·北', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.6, -3.95, { name: '禅院东碑廊·中北', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.6, 0.65, { name: '禅院东碑廊·中南', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.6, 5.25, { name: '禅院东碑廊·南', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 16.6, 9.85, { name: '山门东连廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_corner', 16.6, 14.9, { name: '禅院东南转廊', rotation: 180, scale: 0.98 });

  b.add('stone_table', -12.6, -13.4, {
    name: '陆龟蒙墓石案碑座',
    scale: 1.05,
  });
  b.add('stone_table', -3.6, 12.2, { scale: 0.95 });

  // Simple archaic yellow-stone & Taihu bank rocks (zero clipping!)
  b.add('rock_yellow_hill', -12.8, -7.2, {
    name: '天随坡黄石',
    scale: 1.04,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', -2.8, 9.8, {
    name: '池南太湖石峰',
    scale: 1.06,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -2.4, -5.8, { name: '池畔护石', scale: 0.96 });

  // Iconic Millennial Ancient Ginkgos (千年古银杏) + Weeping Willows + Lotus (clear of arch bridge!) + Magnolia + Plum
  b.addFromDossierFlora(
    [
      [14.2, 16.8],
      [14.2, -16.8],
      [-14.2, 16.8],
      [-4.2, -16.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -9.8, -4.4, '斗鸭池荷莲', 1.2],
    ['lotus_pond', -6.8, 5.2, '天随夏荷', 1.16],
    ['tree_maple', 1.8, -6.2, '唐宋千年古银杏·西', 1.42],
    ['tree_maple', 13.6, 1.8, '唐宋千年古银杏·东', 1.42],
    ['tree_maple', 13.8, -5.4, '古物馆千年银杏', 1.38],
    ['tree_willow', -12.8, 4.8, '斗鸭池垂柳', 1.2],
    ['tree_willow', -11.8, -4.6, '拱桥垂柳', 1.14],
    ['tree_pine', -14.2, -16.8, '甫里墓古柏', 1.22],
    ['tree_magnolia', 14.2, -9.2, '罗汉堂白玉兰', 1.15],
    ['tree_plum', -13.2, 10.6, '西园老梅', 1.1],
    ['tree_osmanthus', 4.2, 15.8, '山门丹桂', 1.14],
    ['bamboo_grove', -18.4, 7.5, '诗廊修竹', 1.18],
    ['bamboo_grove', 18.4, -7.2, '禅院翠竹', 1.16],
  ]);

  b.add('lantern_stone', 5.2, 6.2);
  b.add('lantern_stone', 11.8, 6.2);
  b.add('lantern_stone', -4.2, -1.6);
  b.add('lantern_stone', -11.8, 0.4);
  b.add('lantern_stone', -5.4, 9.6);
  b.add('lantern_stone', 5.2, -5.8);

  b.tourPath = [
    [8.6, 16.5],
    [8.6, 6.2],
    [8.6, -4.5],
    [1.2, -1.6],
    [-4.6, 0.4],
    [-8.2, 0.4],
    [-11.8, 0.4],
    [-8.6, -9.2],
    [-8.6, 9.8],
  ];
  b.paintPath(
    [
      [8.6, 16.5],
      [8.6, -5.5],
      [1.2, -1.6],
      [-4.6, 0.4],
      [-11.8, 0.4],
      [-12.2, -9.2],
      [-8.6, -9.2],
      [-8.6, 9.8],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '甫里门框千年银杏罗汉堂',
    '框景',
    [-2.4, 1.65, -1.6],
    [8.6, 4.2, -5.5],
    '透过西园月洞门东望，唐宋千年古银杏金冠与保圣寺古物馆重檐入框。',
  );
  b.addSightline(
    '清风亭南望斗鸭石桥',
    '对景',
    [-8.6, 2.3, -9.5],
    [-8.2, 2.0, 0.4],
    '自清风亭南望斗鸭池荷影、单孔青石拱桥与天随子诗斋。',
  );
  b.addSightline(
    '经幢广场仰观罗汉堂',
    '借景',
    [8.6, 2.4, 6.2],
    [8.6, 4.2, -9.6],
    '立于唐代经幢南侧，穿古银杏参天枝干仰望保圣寺古物馆大屋顶。',
  );

  d.mergeViewpoints(b, [
    {
      name: '清风亭望斗鸭池',
      subtitle: '斗鸭池畔仰瞻罗汉堂与唐经幢',
      description: '立于斗鸭池南岸碧水前东北望，清波映照唐代尊胜陀罗尼经幢、千年古银杏与完整庄严的保圣寺罗汉古物馆。',
      poeticQuote: '半堂泥塑传千古，一水清风吊甫里。',
      cameraPos: [0.2, 2.25, 8.6],
      lookAt: [5.8, 3.3, -7.2],
      mode: 'viewpoint',
    },
    {
      name: '斗鸭池畔廊窗框杏',
      subtitle: '甫里月门框千年银杏',
      description: '立于斗鸭池东南岸望穿“清风”月洞门，东路千年古银杏与古物馆飞檐凝为秋画。',
      poeticQuote: '一窗收千载，金杏映清风。',
      cameraPos: [-2.4, 1.65, 11.4],
      lookAt: [8.6, 3.6, -5.5],
      mode: 'framing',
    },
    {
      name: '古物馆前仰千年杏',
      subtitle: '东路古刹全景',
      description: '自东南高处俯瞰保圣寺古物馆、唐经幢、千年银杏群与西路斗鸭池。',
      poeticQuote: '梁朝古刹在，铁干傲霜秋。',
      cameraPos: [15.5, 11.2, 14.5],
      lookAt: [-1.0, 2.4, -2.5],
      mode: 'viewpoint',
    },
    {
      name: '斗鸭拱桥映清风',
      subtitle: '天随子诗斋北望拱桥',
      description: '立于天随子诗斋北阶低角度北望斗鸭池青石拱桥满月倒影与清风亭。',
      poeticQuote: '清风拂甫里，斗鸭戏寒塘。',
      cameraPos: [-8.2, 1.95, 8.6],
      lookAt: [-8.4, 1.95, -5.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 27. 寒山别业遗址 (Hanshan Bieye Yizhi / 千尺雪)
 * 明代赵宦光天平山西北麓写意真山水大园遗址：
 * NW->SE多级“千尺雪”花岗岩瀑崖 + 跌水深潭与飞鱼峡汀步 + 探水听雪阁、乾隆御碑亭、云中庐遗址、寒山观瀑石桥与东西连绵碑刻山廊
 */
function buildHanshanBieye(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('hsby', 30, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Multi-tier mountain cliff terrain rising steeply toward NW / North (千尺雪山崖)
  b.paintEllipseWorld(-4.5, -14.8, 16.5, 6.8, 'mound', 0.16, 3.3);
  b.paintEllipseWorld(-13.8, -4.5, 5.8, 7.2, 'mound', 0.15, 2.1);
  // Multi-tier waterfall spring pools & snowy mountain cascade channel descending from cliff (-2,-11) to lower main潭 (2.2, 9.2)
  b.paintEllipseWorld(-1.6, -9.8, 2.4, 2.4, 'water', 0.1, 1.1);
  b.paintEllipseWorld(-1.2, -5.2, 4.0, 3.2, 'water', 0.12, 1.4);
  b.paintEllipseWorld(1.5, 0.8, 5.4, 3.8, 'water', 0.12, 2.2);
  b.paintEllipseWorld(2.2, 9.2, 9.8, 5.6, 'water', 0.13, 2.8);
  // Mountain stone terrace paving around 听雪阁 & 御碑亭
  b.paintEllipseWorld(-8.8, 8.2, 4.0, 3.6, 'paving', 0.08, 0.7);
  b.paintEllipseWorld(11.8, -5.2, 3.8, 3.6, 'paving', 0.08, 1.2);
  b.paintEllipseWorld(0, 17.5, 8.5, 3.4, 'paving', 0.06, 1.6);

  // Open mountain ridge horizon on north (no artificial wall blocking mountain cliff)
  b.addPerimeterWalls({
    skipNorth: true,
    skipWaterWalls: true,
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('千尺雪'),
    latticePattern: 'ice_crack',
    useCloudWalls: false,
  });

  // Dramatic Multi-tier 千尺雪 Mountain Waterfall Cliffs + Gleaming White Cascade & Inscribed Stele Pavilion!
  b.add('rock_yellow_hill', -7.2, -13.8, {
    name: d.structName(0, '千尺雪摩崖主峰'),
    plaqueText: '千尺雪',
    yOffset: 1.15,
    scale: 1.5,
    rockeryType: '黄石',
    architecturalNote: d.structDesc(0, '赵宦光截山涧叠天然巨岩而成的叠瀑奇观，崖壁大书篆书“千尺雪”。'),
  });
  b.add('rock_yellow_hill', 3.4, -13.6, {
    name: '飞鱼峡东崖',
    plaqueText: '飞鱼峡',
    yOffset: 1.1,
    scale: 1.38,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', -2.6, -12.2, {
    name: '千尺雪飞瀑白岩',
    yOffset: 0.95,
    scale: 1.36,
    rockeryType: '太湖石',
    architecturalNote: '层叠白润叠瀑岩壁如素练垂空，与两侧暗褐花岗岩悬崖形成“千尺雪”飞瀑意象。',
  });
  b.add('rock_taihu_peak', 1.8, -7.8, {
    name: '飞瀑跌水白石',
    yOffset: 0.45,
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('pavilion_half', -7.4, -7.2, {
    name: '千尺雪摩崖石刻亭',
    plaqueText: '千尺雪',
    yOffset: 0.45,
    rotation: 22,
    scale: 0.88,
    timberFinish: 'chestnut',
    architecturalNote: '临瀑摩崖石刻铭匾亭，遥呼赵凡夫篆书“千尺雪”绝壁题刻。',
  });
  b.add('rock_yellow_hill', -12.4, -2.5, {
    name: '寒山岭绝壁',
    yOffset: 0.9,
    scale: 1.24,
    rockeryType: '黄石',
  });
  b.add('rock_cave', 6.4, -5.8, {
    name: '听雪叠水石窟',
    yOffset: 0.4,
    scale: 1.06,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', -4.2, 3.2, { name: '瀑潭卧磐石', scale: 1.06, rockeryType: '黄石' });

  // Architectures nestled humbly against cliffs & spring pools (zero rock clipping!)
  placeGroundedWatersideLounge(b, -6.6, 8.2, {
    name: '听雪阁',
    plaqueText: d.plaque(1, '听雪阁'),
    ...d.couplet(0, '凿石引泉飞白雪', '结庐隐谷伴寒松'),
    rotation: 65,
    scale: 1.0,
    timberFinish: 'chestnut',
    architecturalNote: '后基坐西南磐石、前柱悬探千尺雪碧潭，坐听飞瀑松涛如听大雪落林。',
  });
  b.add('pavilion_square', 11.8, -5.2, {
    name: d.structName(1, '乾隆御碑亭'),
    plaqueText: '御碑亭',
    yOffset: 0.72,
    rotation: -45,
    scale: 0.96,
    timberFinish: 'vermilion',
    architecturalNote: d.structDesc(1, '立于飞瀑旁磐石之上，内竖乾隆南巡咏千尺雪御制诗碑。'),
  });
  b.add('study', -12.8, -15.4, {
    name: d.structName(2, '云中庐与法螺庵遗址'),
    plaqueText: '云中庐',
    coupletUpper: '三十载隐寒山谷',
    coupletLower: '千尺飞泉落玉龙',
    yOffset: 1.05,
    rotation: 25,
    scale: 0.96,
    roofStyle: 'yingshan',
  });
  placeGroundedBridge(b, 'bridge_arch', 3.2, 9.4, {
    name: '寒山观瀑石桥',
    rotation: 0,
    scale: 1.0,
    architecturalNote: '单孔青石拱桥跨寒泉大潭，东西两头稳踏山石岸坪，正对千尺雪悬崖。',
  });
  b.add('stepping_stones', 1.2, 1.2, {
    name: '飞鱼峡汀步',
    rotation: 15,
    scale: 0.95,
  });
  b.add('pavilion_hex', -13.0, 11.2, {
    name: '寒山望瀑亭',
    plaqueText: '寒山听雪',
    rotation: 45,
    scale: 0.94,
  });

  // Continuous East 东麓碑刻廊 & West Mountain Gallery
  placeGroundedCorridor(b, 'corridor_corner', 17.2, 13.8, { name: '东麓南转廊', rotation: 180, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 17.2, 8.75, { name: '东麓碑刻廊·南', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 17.2, 4.15, { name: '东麓碑刻廊·中', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 17.2, -0.45, { name: '东麓碑刻廊·北', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', 17.2, -5.05, { name: '御碑东连廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_corner', 17.2, -10.1, { name: '东麓北转廊', rotation: -90, scale: 0.98 });

  placeGroundedCorridor(b, 'corridor_corner', -17.2, 13.8, { name: '寒山西转廊', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -17.2, 8.75, { name: '西麓听瀑廊·南', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -17.2, 4.15, { name: '西麓听瀑廊·北', rotation: 90, scale: 0.98 });
  placeGroundedCorridor(b, 'corridor_straight', -12.15, 13.8, { name: '望瀑南连廊', rotation: 0, scale: 0.98 });

  // Wild Mountain Ecology: Pines, Maples, Bamboo, Plum, Spring Pool Lotus (clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-15.6, 17.6],
      [15.4, 17.6],
      [14.2, -14.8],
      [-16.6, 1.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -0.4, 11.4, '千尺雪潭莲', 1.1],
    ['lotus_pond', 7.4, 7.6, '寒泉浮莲', 1.06],
    ['tree_pine', -10.8, -9.2, '寒山苍松', 1.32],
    ['tree_pine', 7.8, -14.8, '峭壁古松', 1.28],
    ['tree_pine', -16.8, -15.2, '法螺古松', 1.24],
    ['tree_maple', -4.2, -6.2, '瀑畔古枫香', 1.26],
    ['tree_maple', 12.2, 2.2, '天平麓红枫', 1.22],
    ['tree_maple', -3.4, 15.6, '潭畔红枫', 1.2],
    ['tree_plum', 3.4, 15.6, '寒山红梅', 1.16],
    ['tree_willow', -12.6, 4.6, '寒泉垂柳', 1.12],
    ['bamboo_grove', -15.8, -9.5, '峡谷野竹', 1.24],
    ['bamboo_grove', 18.8, -7.8, '东崖翠竹', 1.2],
    ['tree_plum', -8.8, 14.8, '潭南老梅', 1.12],
    ['tree_osmanthus', 11.5, 15.2, '山麓金桂', 1.12],
  ]);

  b.add('lantern_stone', -2.2, 14.2);
  b.add('lantern_stone', 7.5, 13.8);
  b.add('lantern_stone', -0.4, 9.4);
  b.add('lantern_stone', 6.8, 9.4);
  b.add('lantern_stone', 9.2, -2.8);
  b.add('lantern_stone', -6.2, 11.6);
  b.add('stone_table', -8.2, 13.2);
  b.add('stone_table', 12.4, 8.6);

  b.tourPath = [
    [0, 19.2],
    [-4.5, 14.5],
    [-8.2, 10.6],
    [-0.4, 9.4],
    [3.2, 9.4],
    [6.8, 9.4],
    [1.2, 1.2],
    [11.8, -5.2],
    [-1.5, -8.5],
  ];
  b.paintPath(
    [
      [0, 19.2],
      [-7.8, 12.2],
      [-0.4, 9.4],
      [6.8, 9.4],
      [11.8, -2.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '听雪阁仰望千尺雪瀑崖',
    '对景',
    [-5.4, 2.4, 7.8],
    [-5.5, 5.2, -12.8],
    '自听雪阁穿过碧潭飞鱼峡仰望千尺雪三叠飞瀑与篆书摩崖。',
  );
  b.addSightline(
    '南门月洞框千尺雪潭',
    '框景',
    [0, 1.65, 24.8],
    [-2.5, 4.2, -11.5],
    '立于南墙月洞门外北望，碧潭石拱桥、听雪阁与千尺雪山崖叠入框中。',
  );
  b.addSightline(
    '御碑亭俯视飞鱼峡潭',
    '借景',
    [11.8, 3.6, -5.2],
    [-6.6, 2.2, 8.2],
    '登乾隆御碑亭俯视飞鱼峡阶梯跌水、碧潭与古松红枫林海。',
  );

  d.mergeViewpoints(b, [
    {
      name: '观瀑石桥望千尺雪',
      subtitle: '寒泉潭畔仰瞻千尺雪飞瀑与听雪阁',
      description: '立于寒山别业南潭青石畔北望，单孔观瀑拱桥横跨寒泉，左侧听雪阁与红梅相映，远景千尺雪白瀑悬崖与摩崖石刻雄浑展开。',
      poeticQuote: '凿石引泉飞白雪，结庐隐谷伴寒松。',
      cameraPos: [2.2, 2.25, 16.4],
      lookAt: [-2.6, 3.6, -8.8],
      mode: 'viewpoint',
    },
    {
      name: '听雪阁廊框飞瀑',
      subtitle: '南门月洞框千尺雪瀑',
      description: '自南门月洞门北望，寒泉碧潭、石拱桥听雪阁与千尺雪黄石悬崖宏阔入画。',
      poeticQuote: '一阁听飞雪，寒山万古清。',
      cameraPos: [0, 1.48, 23.75],
      lookAt: [-2.2, 2.6, -9.5],
      mode: 'framing',
    },
    {
      name: '飞鱼峡仰瞻摩崖',
      subtitle: '听雪阁畔仰瞻崖瀑',
      description: '立于听雪阁东北潭畔仰望多级跌水潭池、篆书千尺雪摩崖与苍松红枫。',
      poeticQuote: '奇石开峡谷，篆影留寒山。',
      cameraPos: [-3.2, 2.3, 12.2],
      lookAt: [-3.2, 4.0, -9.5],
      mode: 'viewpoint',
    },
    {
      name: '御碑亭俯碧潭松海',
      subtitle: '高处全景俯瞰',
      description: '自东北御碑亭高坡俯瞰千尺雪瀑潭、飞鱼峡汀步、寒山石桥与听雪阁全局。',
      poeticQuote: '三十载孤隐，千秋千尺雪。',
      cameraPos: [14.8, 10.8, -8.8],
      lookAt: [-3.5, 2.2, 3.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 28. 石佛寺 (Shifo Si)
 * 石湖茶磨山南麓宋代古刹：
 * 北背茶磨山坡黄石崖壁 + 石佛大殿 + 后坡茶磨望湖亭 + 东西禅房禅茶轩与连绵山麓游廊 + 南侧半月形镜湖放生池与中轴石拱桥
 */
function buildShifoSi(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('sfs', 26, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // North 茶磨山 rocky mountain slope
  b.paintEllipseWorld(0, -11.6, 16.5, 5.8, 'mound', 0.15, 2.5);
  // South semicircular release pond fed by mountain spring channel (N-S span ~7.6m cleanly bridged at rot:90!)
  b.paintEllipseWorld(0, 8.2, 8.4, 3.8, 'water', 0.1, 1.8);
  b.paintEllipseWorld(6.6, -1.2, 1.8, 4.8, 'water', 0.09, 1.2);
  // Central temple terrace paving & south gate court
  b.paintEllipseWorld(0, -2.5, 7.6, 4.4, 'paving', 0.06, 0.7);
  b.paintEllipseWorld(0, 14.5, 7.2, 3.0, 'paving', 0.05, 1.1);

  placeBoundaryWallsWithLowNorth(b, {
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('石佛古寺'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // Cliffside 石佛大殿
  b.add('hall_main', -0.4, -4.6, {
    name: d.structName(0, '石佛大殿'),
    plaqueText: '石佛古寺',
    ...d.couplet(0, '茶磨山深藏古佛', '石湖水阔鉴禅心'),
    yOffset: 0.52,
    rotation: 0,
    scale: 1.1,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '重檐歇山黄墙黛瓦，背倚茶磨山天然崖壁。'),
  });
  // Upper Slope 茶磨望湖亭
  b.add('pavilion_square', 8.6, -12.6, {
    name: d.structName(2, '茶磨望湖亭'),
    plaqueText: '望湖亭',
    yOffset: 1.15,
    rotation: -25,
    scale: 0.96,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '立于寺院后山高坡，越过古刹飞檐远眺石湖、行春桥与古城。'),
  });
  // West Bamboo Zen Hall & East Lake-View Tea Hall
  b.add('study', -11.4, 1.2, {
    name: '黄墙竹影禅房',
    plaqueText: d.plaque(1, '清净法界'),
    coupletUpper: '黄墙竹影参清境',
    coupletLower: '碧水松风入禅房',
    rotation: 90,
    scale: 0.94,
    timberFinish: 'chestnut',
  });
  b.add('study', 11.6, -1.0, {
    name: '观湖禅茶轩',
    plaqueText: '茶磨清韵',
    rotation: -90,
    scale: 0.92,
    timberFinish: 'chestnut',
    latticePattern: 'swastika',
    architecturalNote: '东麓禅茶雅室，凭窗听山泉落镜湖、遥瞻石湖行春烟波。',
  });

  // Axial N-S Qing-Stone Arch Bridge spanning cleanly across the semicircular Release Pond!
  placeGroundedBridge(b, 'bridge_arch', 0, 8.2, {
    name: d.structName(1, '镜湖放生池石桥'),
    rotation: 90,
    scale: 1.0,
    architecturalNote: d.structDesc(1, '单孔青石拱桥南北中轴横跨半月放生池，南接山门、北通石佛大殿月台。'),
  });

  // Continuous East 山麓东廊 & West 禅林西廊
  placeGroundedCorridor(b, 'corridor_corner', 15.6, 12.6, { name: '山麓东南转廊', rotation: 180, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 15.6, 7.76, { name: '山麓东廊南段', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 15.6, 3.34, { name: '山麓东廊中段', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 15.6, -1.08, { name: '山麓东廊北段', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', 15.6, -5.5, { name: '望湖东连廊', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_corner', 15.6, -10.34, { name: '山麓东北转廊', rotation: -90, scale: 0.94 });

  placeGroundedCorridor(b, 'corridor_corner', -15.6, 12.6, { name: '禅林西南转廊', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, 7.76, { name: '禅林西廊南段', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, 3.34, { name: '禅林西廊中段', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, -1.08, { name: '禅林西廊北段', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_straight', -15.6, -5.5, { name: '竹影北连廊', rotation: 90, scale: 0.94 });
  placeGroundedCorridor(b, 'corridor_corner', -15.6, -10.34, { name: '禅林西北转廊', rotation: 0, scale: 0.94 });

  // Natural 茶磨山 Yellow-Stone Cliff Outcrops (cleanly clear of 石佛大殿 & 茶磨望湖亭!)
  b.add('rock_yellow_hill', -9.2, -11.8, {
    name: '茶磨山崖壁·西',
    yOffset: 0.85,
    scale: 1.28,
    rockeryType: '黄石',
  });
  b.add('rock_yellow_hill', 1.2, -13.4, {
    name: '茶磨山崖石佛壁',
    yOffset: 0.95,
    scale: 1.32,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', 9.2, 4.2, { name: '溪泉护石', scale: 0.96, rockeryType: '黄石' });

  // Mountain Temple Flora: Ancient Pines, Bamboo, Ginkgo, Camellia/Osmanthus, Lotus (clear of arch bridge!)
  b.addFromDossierFlora(
    [
      [-14.6, -15.2],
      [14.6, -15.2],
      [-14.6, 15.2],
      [14.6, 15.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -5.0, 8.2, '放生池睡莲', 1.1],
    ['lotus_pond', 5.0, 8.2, '镜湖红莲', 1.08],
    ['tree_pine', -5.4, -14.2, '茶磨古松', 1.28],
    ['tree_pine', 12.6, -9.8, '山寺古柏', 1.24],
    ['bamboo_grove', -16.8, -5.5, '禅院修竹', 1.2],
    ['bamboo_grove', -16.8, 6.8, '黄墙竹影', 1.18],
    ['bamboo_grove', 16.8, -5.8, '茶磨翠竹', 1.16],
    ['tree_maple', 8.4, -5.8, '寺前古银杏', 1.28],
    ['tree_maple', -4.2, 13.8, '放生池红枫', 1.16],
    ['tree_plum', 4.4, 13.8, '禅门红梅', 1.14],
    ['tree_willow', -9.2, 8.6, '镜湖垂柳', 1.16],
    ['tree_osmanthus', -9.2, 13.4, '山门丹桂', 1.14],
    ['tree_plum', 10.4, 12.6, '冬红山茶梅', 1.1],
  ]);

  b.add('lantern_stone', -3.2, 2.2);
  b.add('lantern_stone', 3.2, 2.2);
  b.add('lantern_stone', -2.8, 12.8);
  b.add('lantern_stone', 2.8, 12.8);
  b.add('lantern_stone', -6.8, -2.2);
  b.add('lantern_stone', 6.8, -2.2);
  b.add('stone_table', -8.8, 5.4);
  b.add('stone_table', 11.2, 7.6);

  b.tourPath = [
    [0, 16.2],
    [0, 12.0],
    [0, 8.2],
    [0, 4.4],
    [-4.2, 2.2],
    [-0.4, -1.2],
    [-9.2, 1.2],
    [4.5, -6.8],
    [8.6, -12.6],
  ];
  b.paintPath(
    [
      [0, 16.2],
      [0, 12.0],
      [0, 4.4],
      [-4.2, 1.5],
      [0, -1.2],
      [8.6, -10.5],
    ],
    'path',
    1.05,
  );

  b.addSightline(
    '放生池桥仰石佛大殿',
    '对景',
    [0, 2.2, 13.4],
    [-0.4, 4.2, -4.6],
    '立于镜湖放生池南岸跨石拱桥北仰，石佛大殿与茶磨山崖壁庄严层升。',
  );
  b.addSightline(
    '山门月洞框池桥古刹',
    '框景',
    [0, 1.65, 21.2],
    [-0.4, 3.8, -4.6],
    '透过南墙山门月洞框取镜湖放生池、中轴石拱桥与背依茶磨山的石佛大殿。',
  );
  b.addSightline(
    '茶磨望湖亭南瞰石湖',
    '借景',
    [8.6, 4.2, -12.6],
    [0, 1.8, 16.5],
    '自茶磨望湖亭高坡越过石佛大殿黛瓦南眺放生池与石湖烟波。',
  );

  d.mergeViewpoints(b, [
    {
      name: '放生池桥仰古刹',
      subtitle: '镜湖放生池中轴仰瞻石佛古寺',
      description: '步入山门立于半月放生池南岸青石阶，无遮览尽单孔石拱桥满月倒影、朱柱石佛大殿与茶磨山崖松柏。',
      poeticQuote: '池澄映山寺，松古听秋风。',
      cameraPos: [0, 2.05, 15.2],
      lookAt: [-0.4, 3.4, -4.6],
      mode: 'viewpoint',
    },
    {
      name: '禅房万字窗映竹岩',
      subtitle: '山门月洞框石佛山寺',
      description: '立于南门月洞前北望，半月放生池中轴石拱桥与依茶磨山崖而起之石佛大殿尽收一框。',
      poeticQuote: '黄墙竹影静，山石鉴禅心。',
      cameraPos: [0, 1.48, 20.75],
      lookAt: [-0.4, 2.4, -4.6],
      mode: 'framing',
    },
    {
      name: '茶磨亭瞰寺瓦石湖',
      subtitle: '后坡望湖亭俯览',
      description: '自北坡茶磨望湖亭南望古刹层叠黛瓦、镜湖放生池与古银杏。',
      poeticQuote: '登亭收一湖，梵钟落苍波。',
      cameraPos: [10.8, 8.5, -15.2],
      lookAt: [-0.4, 2.2, 4.5],
      mode: 'viewpoint',
    },
    {
      name: '镜湖拱桥映石佛殿',
      subtitle: '放生池东岸低位赏桥',
      description: '立于观湖东岸低角度斜望镜湖放生池单孔石拱桥满月倒影与禅林翠竹。',
      poeticQuote: '茶磨山深藏古佛，石湖水阔鉴禅心。',
      cameraPos: [7.6, 1.95, 11.4],
      lookAt: [-1.2, 2.4, 3.8],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// Registry Dispatch Table (All 28 Batch 1–2 Official Gardens)
// ============================================================================

const REGISTRY_BATCH12_BUILDERS: Record<string, GardenBlueprintFactory> = {
  // Batch 1 (10)
  'tianxiang-xiaozhu': buildTianxiangXiaozhu,
  'beisi-ta': buildBeisiTa,
  'huiyin-yuan': buildHuiyinYuan,
  'canli-yuan': buildCanliYuan,
  'sui-yuan': buildSuiYuan,
  'taying-yuan': buildTayingYuan,
  'wanshi-huayuan': buildWanshiHuayuan,
  'mu-yuan': buildMuYuan,
  'wujia-huayuan': buildWujiaHuayuan,
  'xiu-yuan': buildXiuYuan,

  // Batch 2 (18)
  'xingfu-chansi': buildXingfuChansi,
  'songmei-xiaopu': buildSongmeiXiaopu,
  'fangta-yuan': buildFangtaYuan,
  'zhang-ting': buildZhangTing,
  'shijiantang-chujingyuan': buildShijiantangChujingyuan,
  'gengle-tang': buildGengleTang,
  'taoshi-huayuan': buildTaoshiHuayuan,
  'leishi-bieshu': buildLeishiBieshu,
  'mo-yuan': buildMoYuan,
  'gushi-huayuan': buildGushiHuayuan,
  'shuangtaying-yuan': buildShuangtayingYuan,
  'zhanshi-huayuan': buildZhanshiHuayuan,
  'tangyin-guju': buildTangyinGuju,
  'yu-zhuang': buildYuZhuang,
  'gusong-yuan': buildGusongYuan,
  'baosheng-si': buildBaoshengSi,
  'hanshan-bieye': buildHanshanBieye,
  'shifo-si': buildShifoSi,
};

export function hasRegistryBatch12Blueprint(gardenId: string): boolean {
  return Object.prototype.hasOwnProperty.call(REGISTRY_BATCH12_BUILDERS, gardenId);
}

/**
 * Survey-grade bespoke blueprints for all 28 Registry Batch 1–2 gardens.
 */
export function buildRegistryBatch12Blueprint(garden: GardenRecord): GardenBlueprint | null {
  const builder = Object.prototype.hasOwnProperty.call(REGISTRY_BATCH12_BUILDERS, garden.id)
    ? REGISTRY_BATCH12_BUILDERS[garden.id]
    : undefined;
  return builder ? builder(garden) : null;
}
