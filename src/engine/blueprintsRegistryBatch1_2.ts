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
// Shared Dossier & Viewpoint Helpers (Registry Batch 1–2)
// ============================================================================

interface DossierHelper {
  structName: (idx: number, fallback: string) => string;
  structDesc: (idx: number, fallback?: string) => string | undefined;
  plaque: (idx: number, fallback: string) => string;
  gatePlaque: (fallback: string) => string;
  mergeViewpoints: (
    b: BlueprintBuilder,
    templates: Array<Omit<ScenicViewpoint, 'id'>>,
  ) => void;
}

function makeDossierHelper(garden: GardenRecord): DossierHelper {
  const structures = garden.dossier?.architecture?.keyStructures ?? [];
  const plaques = garden.dossier?.literature?.plaques ?? [];
  return {
    structName: (idx, fallback) => structures[idx]?.name || fallback,
    structDesc: (idx, fallback) => structures[idx]?.description || fallback,
    plaque: (idx, fallback) => plaques[idx]?.text || structures[idx]?.name || fallback,
    gatePlaque: (fallback) => plaques[0]?.text || fallback,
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
  // Low pierced lattice screen on north edge so borrowed pagoda/mountain scenery remains unblocked
  const half = b.halfSpan - 1.1;
  for (const wx of [-half * 0.55, 0, half * 0.55]) {
    b.add('wall_lattice', wx, -half, {
      name: '低矮借景花窗垣',
      rotation: 0,
      scale: 0.85,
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
 * - 西宅：三开间传统前厅 + 清水青砖绿釉瓦“品”字形民国西洋券廊洋楼（含鸳鸯厅）
 * - 东园：南北向矩形荷池、北端石舫、太湖石假山“百兽园”及山顶六角亭、紫藤曲廊
 */
function buildTianxiangXiaozhu(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('txxz', 26, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // East Garden rectangular pond (x: 2..15, z: -10..8)
  b.fillRect(6, 14, 18, 22, 'water');
  // Rockery mound "百兽园" on SE/East side of pond
  b.paintEllipseWorld(13.5, 5.2, 4.2, 4.0, 'mound', 0.14, 2.2);
  // Moss & planting belts along west villa court and east garden borders
  b.paintEllipseWorld(-11.5, 11.5, 4.5, 3.2, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(12.8, -11.5, 4.5, 3.2, 'moss', 0.08, 1.9);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('天香小筑'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // Dividing brick-carved wall with moon gate & lattice separating 西宅 & 东园
  b.add('wall_white', -1.8, -11.5, { rotation: 90, scale: 1.0, visualVariant: 'cloud_wall' });
  b.add('wall_lattice', -1.8, -4.5, { rotation: 90, latticePattern: 'begonia', scale: 1.0 });
  b.add('gate_moon', -1.8, 2.2, {
    name: '天香月洞门',
    plaqueText: '清芬',
    rotation: 90,
    scale: 1.02,
  });
  b.add('wall_lattice', -1.8, 9.5, { rotation: 90, latticePattern: 'ice_crack', scale: 1.0 });

  // 西宅 (West Residence): Qing-brick Republican main villa + 3-bay Mandarin hall + front gate hall
  b.add('tower', -10.8, -7.2, {
    name: d.structName(0, '天香主楼'),
    plaqueText: '天香小筑',
    rotation: 90,
    scale: 1.08,
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '西宅核心二层清水青砖绿釉瓦民国洋楼，兼具西洋券廊与中式飞檐。'),
  });
  b.add('hall_mandarin', -10.8, 4.5, {
    name: '西宅鸳鸯厅·清芬厅',
    plaqueText: d.plaque(1, '清芬阁'),
    rotation: 90,
    scale: 1.02,
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    visualVariant: 'courtyard_hall',
    architecturalNote: '西路三开间清代至民国传统厅堂与鸳鸯厅格局，衔接人民路门庭与东园。',
  });
  b.add('hall_main', -10.8, 13.8, {
    name: '西路三开间门厅',
    plaqueText: '书香门第',
    rotation: 180,
    scale: 0.92,
    visualVariant: 'courtyard_hall',
  });

  // 东园 (East Garden): Stone Boat at north end of rectangular pond, Hexagonal Pavilion on 百兽园 rockery
  b.add('stone_boat', 6.8, -11.5, {
    name: d.structName(1, '荷池石舫'),
    plaqueText: '荷池石舫',
    rotation: 90,
    scale: 0.96,
    timberFinish: 'nanmu',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(1, '泊于东园矩形荷池北端，石砌船身与冰纹挂落相映成趣。'),
  });
  b.add('pavilion_hex', 13.5, 5.2, {
    name: d.structName(2, '六角攒尖亭'),
    plaqueText: '天香亭',
    rotation: -45,
    scale: 0.96,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '立于东园太湖石假山“百兽园”高处，俯瞰东园矩形池水与西宅洋楼。'),
  });
  b.add('corridor_straight', 15.2, -5.5, {
    name: '东园紫藤曲廊',
    rotation: 90,
    scale: 1.12,
    timberFinish: 'chestnut',
  });
  b.add('bridge_arch', 6.8, 1.5, {
    name: '东园青石桥',
    rotation: 0,
    scale: 0.92,
  });

  // Taihu rockery "百兽园" + scholar stones
  b.add('rock_cave', 12.2, 1.8, {
    name: '百兽园太湖石假山',
    scale: 1.05,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 11.2, 9.8, {
    name: '百兽园兽态立峰',
    scale: 1.1,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 2.2, -7.8, { name: '池岸湖石', scale: 0.95 });

  // Four-season signature flora (金桂、广玉兰、紫藤 + 荷花、芭蕉、红枫、老梅)
  b.addFromDossierFlora(
    [
      [14.2, 11.5],
      [-5.8, -12.5],
      [14.5, -12.2],
      [-5.5, 13.2],
      [2.2, 12.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 6.2, -3.2, '东园红莲', 1.15],
    ['lotus_pond', 8.5, 4.2, '桂影荷池', 1.08],
    ['tree_osmanthus', 10.5, 12.2, '百年金桂', 1.18],
    ['tree_magnolia', -14.8, -1.5, '古广玉兰', 1.15],
    ['tree_maple', 2.5, -13.8, '池北红枫', 1.1],
    ['tree_plum', 15.5, 13.5, '东园蜡梅', 1.05],
    ['bamboo_grove', -15.5, 11.2, '西院修竹', 1.12],
    ['plant_banana', 1.2, 10.5, '听雨芭蕉', 1.02],
  ]);

  b.add('lantern_stone', 1.5, 4.8, { scale: 0.92 });
  b.add('lantern_stone', -5.8, 0.5, { scale: 0.92 });
  b.add('stone_table', -5.8, -11.5, { scale: 0.92 });

  b.tourPath = [
    [-10.8, 16.5],
    [-6.2, 10.5],
    [-5.8, 2.2],
    [-1.8, 2.2],
    [2.5, 2.2],
    [6.8, 1.5],
    [13.5, 5.2],
    [14.8, -5.5],
    [6.8, -10.5],
  ];
  b.paintPath(
    [
      [-10.8, 16.5],
      [-5.8, 2.2],
      [2.5, 2.2],
      [14.5, -5.5],
      [6.8, -11.2],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '天香月门中西框景',
    '框景',
    [3.5, 1.7, 2.2],
    [-10.8, 3.6, -4.5],
    '透过东园月洞门西望西宅民国青砖绿釉瓦洋楼与鸳鸯厅，中西时空层叠成画。',
  );
  b.addSightline(
    '石舫南望百兽园亭',
    '对景',
    [6.8, 2.1, -9.2],
    [13.5, 3.2, 5.2],
    '立于荷池石舫南望东园矩形碧池、百兽园太湖石假山与山顶六角亭。',
  );
  b.addSightline(
    '六角亭高览西宅东园',
    '借景',
    [13.5, 4.5, 5.2],
    [-10.8, 3.8, -6.5],
    '登东园假山六角亭纵览东园池舫与西宅书香洋楼全景。',
  );

  d.mergeViewpoints(b, [
    {
      name: '月洞望舫',
      subtitle: '中西框景 · 西宅东园交融',
      description: '自东园月洞门望入或回望，荷池石舫、百兽园山亭与西宅青砖洋楼层叠入画。',
      poeticQuote: '一门隔尘嚣，桂影落石船。',
      cameraPos: [3.2, 1.65, 2.2],
      lookAt: [-10.8, 3.2, -4.2],
      mode: 'framing',
    },
    {
      name: '六角亭俯池',
      subtitle: '东园假山俯瞰',
      description: '登东园百兽园六角亭，俯瞰南北向矩形荷池、石舫与西宅建筑群。',
      poeticQuote: '登亭俯清涟，书香满小筑。',
      cameraPos: [11.2, 6.2, 8.8],
      lookAt: [3.2, 1.8, -3.5],
      mode: 'viewpoint',
    },
    {
      name: '石舫南望桂影',
      subtitle: '池舫对景',
      description: '自东园北端石舫南眺池心石桥、百兽园湖石与金桂浓荫。',
      poeticQuote: '闹市穿廊隔市尘，半池桂影照书筠。',
      cameraPos: [4.2, 2.4, -8.5],
      lookAt: [9.5, 2.2, 4.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 2. 北寺塔 (Beisi Ta / 报恩寺塔花园)
 * 八面九层76米报恩寺塔 + 明代楠木不染尘观音殿 + 梅圃水池与塔影亭
 */
function buildBeisiTa(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('bst', 30, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // North梅圃水池 (Plum Garden Reflection Pool in North-East & North)
  b.paintEllipseWorld(4.2, -13.2, 10.5, 5.8, 'water', 0.13, 1.8);
  // West & NW rockery mound for Meipu garden
  b.paintEllipseWorld(-11.5, -13.5, 5.2, 4.5, 'mound', 0.15, 2.6);
  // Moss courts flanking temple axis
  b.paintEllipseWorld(-13.5, 5.5, 4.5, 6.5, 'moss', 0.08, 1.2);
  b.paintEllipseWorld(13.5, 5.5, 4.5, 6.5, 'moss', 0.08, 2.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('知恩报恩'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // Central South-North Temple & Pagoda Axis
  b.add('hall_main', 0, 16.5, {
    name: d.structName(3, '七佛宝殿·山门'),
    plaqueText: '知恩报恩',
    rotation: 180,
    scale: 1.12,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });
  b.add('tower', 0, 5.2, {
    name: d.structName(0, '报恩寺塔'),
    plaqueText: '报恩寺塔',
    rotation: 0,
    scale: 1.45,
    timberFinish: 'vermilion',
    visualVariant: 'pagoda',
    architecturalNote: d.structDesc(0, '南宋绍兴年间建成八面九层楼阁式砖木古塔，吴中第一古刹塔。'),
  });
  b.add('hall_mandarin', 0, -4.5, {
    name: d.structName(1, '不染尘观音殿'),
    plaqueText: d.plaque(1, '不染尘'),
    rotation: 0,
    scale: 1.15,
    timberFinish: 'nanmu',
    latticePattern: 'rhombus',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(1, '明万历年间全金丝楠木构筑单檐歇山古殿。'),
  });

  // North Meipu Water Garden: 塔影亭 + 碑廊 + 曲桥
  b.add('pavilion_hex', 13.8, -14.2, {
    name: d.structName(2, '塔影亭'),
    plaqueText: '塔影亭',
    rotation: -45,
    scale: 1.02,
    timberFinish: 'vermilion',
    architecturalNote: d.structDesc(2, '立于塔后梅圃水池东北岸，专赏九层古塔倒影。'),
  });
  b.add('waterside_lounge', -4.5, -14.8, {
    name: '梅圃水榭',
    plaqueText: '梅影涵碧',
    rotation: 180,
    scale: 0.96,
  });
  b.add('corridor_straight', 16.5, -3.5, {
    name: '古碑长廊',
    rotation: 90,
    scale: 1.25,
    timberFinish: 'chestnut',
  });
  b.add('corridor_straight', -16.5, -3.5, {
    name: '禅院西廊',
    rotation: 90,
    scale: 1.2,
    timberFinish: 'chestnut',
  });
  b.add('bridge_arch', 5.2, -13.2, { name: '梅圃石拱桥', rotation: 0, scale: 0.98 });

  // Rockeries (yellow stone & Taihu stone)
  b.add('rock_yellow_hill', -11.8, -13.8, { name: '梅圃黄石岗', yOffset: 0.65, scale: 1.25, rockeryType: '黄石' });
  b.add('rock_taihu_peak', 11.2, -7.2, { name: '池畔太湖石峰', scale: 1.1, rockeryType: '太湖石' });
  b.add('rock_scatter', -7.2, 6.2, { name: '塔院古石', scale: 0.95 });

  // Signature Plum Grove, Ancient Ginkgo, Pines & Lotus
  b.addFromDossierFlora(
    [
      [-14.5, -17.5],
      [14.2, 12.5],
      [-14.5, 11.8],
      [9.5, 13.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['tree_plum', -11.5, -10.5, '梅圃老红梅', 1.2],
    ['tree_plum', -6.8, -18.5, '梅圃绿萼梅', 1.15],
    ['tree_maple', -10.5, -1.5, '明代古银杏', 1.35],
    ['tree_maple', 10.5, -1.5, '观音殿古银杏', 1.32],
    ['tree_pine', -9.2, 12.2, '古塔罗汉松', 1.25],
    ['tree_osmanthus', 14.2, -17.8, '梅圃老桂', 1.15],
    ['bamboo_grove', -17.8, -12.5, '禅林翠竹', 1.18],
    ['lotus_pond', 1.8, -12.8, '塔影荷塘', 1.18],
    ['lotus_pond', 8.8, -13.8, '梅圃睡莲', 1.12],
  ]);

  b.add('lantern_stone', -4.2, 9.8, { scale: 1.05 });
  b.add('lantern_stone', 4.2, 9.8, { scale: 1.05 });
  b.add('stone_table', -14.5, 2.5, { scale: 1.0 });

  b.tourPath = [
    [0, 20.2],
    [0, 10.5],
    [-6.5, 5.2],
    [-6.5, -4.5],
    [-4.5, -14.2],
    [5.2, -13.2],
    [13.8, -14.2],
    [15.8, -3.5],
  ];
  b.paintPath(
    [
      [0, 20.2],
      [-6.5, 5.2],
      [-6.5, -13.2],
      [13.8, -14.2],
      [15.8, 5.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '梅圃水池仰观九层古塔',
    '对景',
    [5.2, 2.1, -15.5],
    [0, 9.2, 5.2],
    '从梅圃水池北岸仰望南宋九层报恩寺塔，宝塔倒影与古梅飞檐同入碧波。',
  );
  b.addSightline(
    '山门月洞仰瞻古塔',
    '框景',
    [0, 1.65, 24.5],
    [0, 7.5, 5.2],
    '透过山门中轴仰望七十六米千年古塔矗立蓝天。',
  );
  b.addSightline(
    '楠木殿侧望梅圃',
    '借景',
    [11.5, 2.5, -4.5],
    [-11.8, 3.2, -13.8],
    '自明代楠木殿檐下远眺梅圃黄石假山与老梅疏影。',
  );

  d.mergeViewpoints(b, [
    {
      name: '碧池仰瞻九层',
      subtitle: '梅圃塔影倒悬',
      description: '立于塔后梅圃水池北岸，南宋八面九层报恩寺塔与不染尘楠木殿层叠入画。',
      poeticQuote: '云梯凌九重，清池鉴古今。',
      cameraPos: [4.8, 2.3, -18.2],
      lookAt: [0, 6.2, 4.5],
      mode: 'viewpoint',
    },
    {
      name: '梅圃漏窗借塔',
      subtitle: '万字漏窗框古塔',
      description: '透过北侧山门/廊窗望向高耸古塔与苍翠古松银杏。',
      poeticQuote: '一窗收千载，塔影落梅梢。',
      cameraPos: [0, 1.65, 24.8],
      lookAt: [0, 6.0, 5.2],
      mode: 'framing',
    },
    {
      name: '古银杏塔院全景',
      subtitle: '明代楠木殿与宋塔视野',
      description: '自东南角俯览报恩寺塔、楠木观音殿与北侧梅圃水园全貌。',
      poeticQuote: '楠香千载静，松影伴禅钟。',
      cameraPos: [16.8, 12.5, 16.5],
      lookAt: [0, 4.5, -2.0],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 3. 惠荫园 (Huiyin Yuan)
 * 南侧徽商古戏台议事大厅 + 北侧“水假山”深池陡壁 + 小林屋水阁旱船 + 听雨花厅
 */
function buildHuiyinYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('hyy', 26, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // North deep pool cradling the steep Taihu 水假山
  b.paintEllipseWorld(-0.8, -3.5, 9.8, 6.8, 'water', 0.14, 2.1);
  // Steep rockery cliff rising right at west/SW pool edge
  b.paintEllipseWorld(-11.2, -3.5, 4.2, 4.8, 'mound', 0.14, 3.4);
  b.paintEllipseWorld(12.5, -11.5, 4.0, 3.2, 'moss', 0.08, 1.5);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('惠荫园'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // South Huizhou Guildhall ritual zone (徽商古戏台 + 议事正厅)
  b.add('pavilion_square', -8.8, 11.8, {
    name: d.structName(1, '徽商古戏台'),
    plaqueText: '徽商古戏台',
    rotation: 180,
    scale: 1.02,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(1, '昔日徽州木商酬神演徽剧昆曲之古戏台。'),
  });
  b.add('hall_main', 6.8, 12.5, {
    name: '新安会馆议事正厅',
    plaqueText: '新安公所',
    rotation: 180,
    scale: 1.08,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
  });
  // Dividing flower wall & moon gate between guildhall & water-mountain garden
  b.add('wall_lattice', -8.2, 6.2, { rotation: 0, latticePattern: 'swastika' });
  b.add('gate_moon', 0, 6.2, { name: '会馆入园月门', plaqueText: '洞天', rotation: 0 });
  b.add('wall_lattice', 8.2, 6.2, { rotation: 0, latticePattern: 'begonia' });

  // North Water-Mountain Garden: 小林屋水阁 + 听雨花厅 + 水假山
  b.add('stone_boat', 10.2, -2.5, {
    name: d.structName(0, '小林屋水阁'),
    plaqueText: d.plaque(1, '小林屋'),
    rotation: -90,
    scale: 1.04,
    timberFinish: 'nanmu',
    architecturalNote: d.structDesc(0, '泊于清池东岸，形若旱船水阁，西窗直面奇绝清代水假山。'),
  });
  b.add('hall_mandarin', -0.5, -13.8, {
    name: d.structName(2, '听雨花厅'),
    plaqueText: '听雨花厅',
    rotation: 0,
    scale: 1.05,
    timberFinish: 'chestnut',
  });
  b.add('corridor_straight', 14.5, -9.8, {
    name: '东壁曲廊',
    rotation: 90,
    scale: 1.08,
  });
  b.add('bridge_arch', -0.8, 2.2, {
    name: '水山平拱桥',
    rotation: 0,
    scale: 0.92,
  });

  // Dramatic 水假山 (Taihu cave & peaks emerging steeply from deep pool edge!)
  b.add('rock_cave', -9.8, -3.5, {
    name: '清代水假山主崖',
    yOffset: 0.45,
    scale: 1.32,
    rockeryType: '太湖石',
    architecturalNote: '自池畔陡立而起之清代太湖石“水假山”，洞壑透漏与倒影相连。',
  });
  b.add('rock_taihu_peak', -11.5, -7.8, {
    name: '林屋悬峰',
    yOffset: 0.65,
    scale: 1.22,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.2, -9.5, { name: '北岸护石', scale: 1.02 });

  // Signature flora
  b.addFromDossierFlora(
    [
      [-14.5, 11.5],
      [14.2, 11.8],
      [-14.2, -12.5],
      [13.5, -13.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -2.5, -3.2, '水山碧莲', 1.18],
    ['lotus_pond', 3.5, -5.2, '东岸锦鲤', 1.1],
    ['plant_banana', -6.8, -13.5, '听雨芭蕉', 1.15],
    ['tree_osmanthus', 14.5, 2.5, '会馆老桂', 1.15],
    ['tree_magnolia', -14.8, 2.2, '古玉兰', 1.12],
    ['tree_maple', 7.5, -14.2, '池北红枫', 1.15],
    ['tree_plum', -13.8, -9.5, '石隙老梅', 1.1],
    ['bamboo_grove', 15.8, -14.5, '翠竹', 1.18],
  ]);

  b.add('lantern_stone', -3.2, 4.5);
  b.add('lantern_stone', 3.2, 4.5);
  b.add('stone_table', 6.5, -12.5);

  b.tourPath = [
    [0, 17.5],
    [0, 11.5],
    [0, 6.2],
    [-0.8, 2.2],
    [8.2, -2.5],
    [-0.5, -11.2],
    [-11.2, -8.5],
  ];
  b.paintPath(
    [
      [0, 17.5],
      [0, 6.2],
      [8.2, -2.5],
      [-0.5, -11.8],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '小林屋西望水假山',
    '对景',
    [8.2, 2.2, -2.5],
    [-9.8, 3.0, -3.5],
    '倚小林屋水阁西窗，隔池直面奇崛陡峭的清代太湖石水假山。',
  );
  b.addSightline(
    '月洞门框水假山池',
    '框景',
    [0, 1.65, 9.2],
    [-6.5, 2.5, -3.5],
    '穿会馆月洞门，清池与水假山峭壁顿入圆框画幅。',
  );
  b.addSightline(
    '听雨花厅望戏台重檐',
    '借景',
    [-0.5, 2.4, -11.5],
    [-8.8, 3.6, 11.8],
    '自听雨花厅南望，水波桥影之后隐现徽商古戏台飞檐。',
  );

  d.mergeViewpoints(b, [
    {
      name: '洞门框水假山',
      subtitle: '会馆入园框景',
      description: '立于南侧会馆月洞门前，清代水假山洞壑与小林屋倒影映入框中。',
      poeticQuote: '石窍通泉清可掬，船窗纳月静无尘。',
      cameraPos: [0, 1.65, 9.5],
      lookAt: [-6.5, 2.4, -3.2],
      mode: 'framing',
    },
    {
      name: '小林屋望水山',
      subtitle: '旱船水阁平眺',
      description: '自池东小林屋水阁西望，陡峭太湖石水假山如削玉壁立碧潭。',
      poeticQuote: '谁移林屋入城隅，石洞穿波画不如。',
      cameraPos: [7.6, 2.4, -2.5],
      lookAt: [-9.2, 2.6, -3.5],
      mode: 'viewpoint',
    },
    {
      name: '徽商戏台全景',
      subtitle: '宅园双区鸟瞰',
      description: '自东南高处俯瞰南侧徽商古戏台议事厅与北侧水假山清池全貌。',
      poeticQuote: '丝竹传深巷，林泉隐会馆。',
      cameraPos: [14.8, 10.5, 15.2],
      lookAt: [-1.5, 2.0, -1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 4. 残粒园 (Canli Yuan)
 * 超袖珍 gridSize: 18 画家微园（核心园芯约140㎡）：
 * 砚石方池、北侧括苍山馆、东北峭壁与括苍亭、西侧贴水半亭与曲廊
 */
function buildCanliYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('cly', 18, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Ink-stone square pocket pool (5x5 cells around center-south)
  b.fillRect(8, 5, 13, 10, 'water');
  // Steep NE hill mound for 括苍亭
  b.fillRect(2, 11, 6, 15, 'mound');
  b.paintEllipseWorld(-8.5, -8.5, 2.8, 2.8, 'moss', 0.08, 1.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('残粒园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // Miniature scaled modules respecting 140 sqm micro-courtyard proportions
  b.add('study', -2.8, -8.2, {
    name: d.structName(0, '括苍山馆'),
    plaqueText: d.plaque(1, '括苍山馆'),
    rotation: 0,
    scale: 0.85,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '吴待秋昔日挥毫作画之三间北轩，南窗即成一幅咫尺山水立轴。'),
  });
  b.add('pavilion_square', 6.8, -6.5, {
    name: d.structName(1, '括苍亭'),
    plaqueText: '括苍亭',
    yOffset: 0.95,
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
  b.add('corridor_straight', -9.5, -4.5, {
    name: '贴墙曲廊',
    rotation: 90,
    scale: 0.82,
    timberFinish: 'chestnut',
  });
  b.add('stepping_stones', -0.5, 4.2, {
    name: '砚池汀步',
    rotation: 12,
    scale: 0.78,
  });

  // Painter's Three-Distances rockery (黄石斧劈皴脚 + 太湖石高远主峰)
  b.add('rock_yellow_hill', 5.2, -3.2, {
    name: '括苍黄石崖基',
    yOffset: 0.45,
    scale: 0.9,
    rockeryType: '黄石',
  });
  b.add('rock_cave', 8.5, -1.2, {
    name: '藏水石洞',
    scale: 0.85,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 4.5, 4.5, {
    name: '吴氏点石立峰',
    scale: 0.88,
    rockeryType: '太湖石',
  });

  // Restrained painter's flora (凤尾竹、鸡爪槭、古蜡梅、古松、水仙莲叶)
  addSeasonalComplements(b, [
    ['lotus_pond', -1.8, 1.8, '砚池残荷', 0.76],
    ['lotus_pond', 0.8, 3.2, '锦鲤微池', 0.72],
    ['bamboo_grove', -8.8, -8.8, '凤尾修竹', 0.9],
    ['bamboo_grove', 9.2, 8.8, '东南翠竹', 0.88],
    ['tree_maple', 3.5, -8.8, '池畔鸡爪槭', 0.92],
    ['tree_plum', -5.8, 7.5, '岁寒老蜡梅', 0.88],
    ['tree_pine', 9.5, -9.2, '崖上古松', 0.88],
    ['tree_osmanthus', -9.5, 7.8, '庭隅老桂', 0.86],
  ]);

  b.add('lantern_stone', 2.2, 7.2, { scale: 0.78 });
  b.add('stone_table', -5.5, -4.5, { scale: 0.78 });

  b.tourPath = [
    [0, 10.2],
    [-5.8, 6.2],
    [-7.8, 1.5],
    [-5.8, -4.5],
    [-2.8, -5.8],
    [3.5, -4.5],
    [6.8, -6.5],
  ];
  b.paintPath(
    [
      [0, 10.5],
      [-7.2, 4.5],
      [-7.2, -5.5],
      [-2.8, -6.2],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '山馆长窗画轴对景',
    '对景',
    [-2.8, 2.0, -6.2],
    [5.8, 2.6, 2.5],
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
    [6.8, 3.6, -6.5],
    '由西壁半亭跨越方寸砚池斜仰东北崖巅括苍亭。',
  );

  d.mergeViewpoints(b, [
    {
      name: '山馆长窗画轴',
      subtitle: '画家山水立轴框景',
      description: '立于南门洞/山馆视轴，砚石微池、太湖峰石与崖巅括苍亭三层递进成画。',
      poeticQuote: '一窗收残粒，咫尺见括苍。',
      cameraPos: [0, 1.65, 14.8],
      lookAt: [1.5, 2.3, -3.5],
      mode: 'framing',
    },
    {
      name: '括苍亭俯瞰砚池',
      subtitle: '微园高远俯览',
      description: '自东北崖顶括苍亭俯视砚石方池、括苍山馆与贴水半亭曲廊。',
      poeticQuote: '亭小凌石壁，池清鉴画心。',
      cameraPos: [8.5, 6.2, -8.5],
      lookAt: [-2.0, 1.6, 1.5],
      mode: 'viewpoint',
    },
    {
      name: '山馆南窗观池石',
      subtitle: '吴待秋挥毫视角',
      description: '自括苍山馆廊前南望方寸砚池与老梅翠竹，寸土生奇。',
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
 * 中央不规则碧池 + 北侧荫庐花厅 + 南侧临池水榭 + 东山遂初六角亭 + 古樟银杏深荫
 */
function buildSuiYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('sy', 24, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Central irregular pond (~26% water)
  b.paintEllipseWorld(-0.5, 0.2, 7.6, 5.8, 'water', 0.16, 2.5);
  // East Taihu hill mound
  b.paintEllipseWorld(10.5, -1.8, 3.8, 4.6, 'mound', 0.14, 1.7);
  b.paintEllipseWorld(-11.5, -10.5, 4.0, 3.5, 'moss', 0.08, 1.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('遂园'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  b.add('hall_mandarin', 0, -11.5, {
    name: d.structName(0, '荫庐花厅'),
    plaqueText: d.plaque(1, '荫庐'),
    rotation: 0,
    scale: 1.06,
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(0, '坐北朝南鸳鸯花厅，前出月台临水赏荷，冬暖夏凉。'),
  });
  b.add('waterside_lounge', 0.5, 10.2, {
    name: d.structName(1, '临池水榭'),
    plaqueText: '临池水榭',
    rotation: 180,
    scale: 1.0,
    architecturalNote: d.structDesc(1, '半悬池水南岸，三面花窗洞开。'),
  });
  b.add('pavilion_hex', 10.5, -1.8, {
    name: d.structName(2, '遂初六角亭'),
    plaqueText: '遂初亭',
    yOffset: 0.9,
    rotation: -65,
    scale: 0.96,
    architecturalNote: d.structDesc(2, '踞东侧太湖石主峰之巅，俯瞰全池锦鲤与古樟浓荫。'),
  });
  b.add('corridor_straight', -12.8, 0.5, {
    name: '西侧漏窗曲廊',
    rotation: 90,
    scale: 1.15,
  });
  b.add('gate_begonia', -9.2, 8.8, {
    name: '花木小院门',
    plaqueText: '荫深',
    rotation: 42,
    scale: 0.95,
  });
  b.add('bridge_zigzag', -0.8, 0.2, {
    name: '遂池九曲桥',
    rotation: 14,
    scale: 0.98,
  });

  // East Taihu rockery cluster
  b.add('rock_cave', 9.2, -5.8, {
    name: '东隅太湖石洞壑',
    yOffset: 0.4,
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 8.5, 3.8, {
    name: '水际瘦石峰',
    scale: 1.05,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -6.8, -5.2, { name: '池西湖石', scale: 0.96 });

  // Ancient Camphor, Ginkgo, Magnolia, Lotus
  b.addFromDossierFlora(
    [
      [-12.5, -11.5],
      [12.5, 11.2],
      [-12.2, 11.8],
      [11.8, -11.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -3.2, -1.8, '池心红莲', 1.12],
    ['lotus_pond', 3.5, 1.5, '荫庐荷影', 1.08],
    ['tree_maple', -8.8, -12.2, '两百年古银杏', 1.25],
    ['tree_pine', 13.5, 4.8, '古香樟', 1.24],
    ['tree_magnolia', 6.8, -12.2, '报春白玉兰', 1.12],
    ['tree_osmanthus', -8.5, 12.2, '庭院金桂', 1.12],
    ['tree_plum', 12.8, -8.2, '假山红梅', 1.08],
    ['bamboo_grove', -14.2, -5.2, '西壁幽篁', 1.15],
  ]);

  b.add('lantern_stone', -3.5, -7.8);
  b.add('lantern_stone', 3.5, -7.8);
  b.add('stone_table', -10.5, -7.5);

  b.tourPath = [
    [0, 14.5],
    [-9.2, 8.8],
    [-11.5, 0.5],
    [-0.8, 0.2],
    [0.5, 8.2],
    [10.5, -1.8],
    [0, -8.5],
  ];
  b.paintPath(
    [
      [0, 14.5],
      [-9.2, 8.8],
      [-11.5, -5.5],
      [0, -8.5],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '荫庐花厅南望水榭',
    '对景',
    [0, 2.2, -8.5],
    [0.5, 2.2, 10.2],
    '荫庐花厅隔碧池直对南岸临池水榭，构成南北四面对景主轴。',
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
    [-11.5, 1.8, 2.5],
    [10.5, 3.2, -1.8],
    '透过西侧漏窗游廊，东山遂初六角亭隐现于古樟荷影之上。',
  );

  d.mergeViewpoints(b, [
    {
      name: '荫庐月台临池',
      subtitle: '四面对景主视点',
      description: '立于北侧荫庐花厅月台，水榭与遂初六角亭左右拱卫，浓荫蔽日。',
      poeticQuote: '荷风拂旧庐，清影动兰苕。',
      cameraPos: [-1.8, 2.6, -7.8],
      lookAt: [3.2, 1.8, 3.5],
      mode: 'viewpoint',
    },
    {
      name: '南墙月洞框遂园',
      subtitle: '入园框景',
      description: '自南门月洞门望向碧池九曲桥与北岸荫庐花厅。',
      poeticQuote: '绿树浓荫藏旧庐，清池明月照初心。',
      cameraPos: [0, 1.65, 20.5],
      lookAt: [0, 2.0, -3.5],
      mode: 'framing',
    },
    {
      name: '遂初六角亭俯池',
      subtitle: '东山俯览全园',
      description: '登东侧湖石山顶六角亭，古银杏华盖与一池碧波尽收眼底。',
      poeticQuote: '登峰临碧镜，浓荫隐尘寰。',
      cameraPos: [12.5, 6.2, -4.5],
      lookAt: [-2.0, 1.8, 1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 6. 塔影园 (Taying Yuan)
 * 核心为宽阔平静的北/中镜池，专为倒映西北虎丘云岩寺塔影：
 * 低矮/开敞北岸，南岸塔影亭、东岸山塘水榭与青石船埠、西岸清影四面厅
 */
function buildTayingYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tyy', 28, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Broad mirror pond occupying center & north-center (~35% water) for crisp Tiger Hill reflection
  b.paintEllipseWorld(1.2, -3.2, 11.2, 8.8, 'water', 0.08, 1.4);
  // West rockery mound backing 清影四面厅
  b.paintEllipseWorld(-14.2, -9.5, 4.5, 4.2, 'mound', 0.13, 2.3);
  // Low moss borders along north shore & garden edges
  b.paintEllipseWorld(-2.5, -16.5, 11.5, 2.8, 'moss', 0.06, 0.9);
  b.paintEllipseWorld(-14.5, 11.5, 4.5, 4.5, 'moss', 0.08, 1.2);
  b.paintEllipseWorld(13.5, 12.5, 4.5, 4.0, 'moss', 0.08, 1.5);

  placeBoundaryWallsWithLowNorth(b, {
    moonGateOn: 'east',
    moonGatePlaque: d.gatePlaque('塔影园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South 塔影亭 (aligned to look NW across the mirror pond toward Tiger Hill!)
  b.add('pavilion_hex', 2.2, 10.5, {
    name: d.structName(0, '塔影亭'),
    plaqueText: d.plaque(1, '浮屠涵碧'),
    rotation: -35,
    scale: 1.06,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(0, '立于南岸微高石埠，视线直指西北虎丘斜塔与池中倒影。'),
  });
  // East 山塘水榭 + bluestone wharf connecting Qili Shantang Canal
  b.add('waterside_lounge', 13.8, 4.2, {
    name: d.structName(1, '山塘水榭'),
    plaqueText: '山塘船埠',
    rotation: -90,
    scale: 1.04,
    architecturalNote: d.structDesc(1, '东临清池、外通七里山塘河，再现画舫入园水埠雅事。'),
  });
  // West 清影四面厅
  b.add('hall_main', -13.5, -0.5, {
    name: d.structName(2, '清影四面厅'),
    plaqueText: '清影厅',
    rotation: 90,
    scale: 1.1,
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(2, '四面落地花窗通透，坐揽满池波光塔色。'),
  });
  // Curved corridor on south-west & north-east corner without obstructing central-NW vista
  b.add('corridor_straight', -7.2, 13.8, {
    name: '南岸游廊',
    rotation: 0,
    scale: 1.15,
  });
  b.add('corridor_corner', 14.5, -10.5, {
    name: '观塔转角廊',
    rotation: 180,
    scale: 1.0,
  });
  // Nine-bend bridge placed on SE cove so the central reflection mirror stays open!
  b.add('bridge_zigzag', 8.8, 4.8, {
    name: '东南曲桥',
    rotation: 32,
    scale: 0.96,
  });

  // Low yellow-stone shore & west Taihu rockery framing
  b.add('rock_yellow_hill', -14.2, -9.5, {
    name: '西岸黄石主冈',
    yOffset: 0.55,
    scale: 1.18,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', -11.5, 8.8, {
    name: '西南太湖石矶',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 8.2, -12.5, { name: '北岸卧石', scale: 0.95 });

  // Low water lilies (never blocking reflection!) + flanking weeping willows & red maples
  b.addFromDossierFlora(
    [
      [-15.5, 11.2],
      [15.8, 12.8],
      [-16.2, -14.5],
      [15.5, -14.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 7.2, 1.5, '东南睡莲', 1.12],
    ['lotus_pond', -4.8, 2.2, '西岸浮莲', 1.08],
    ['tree_willow', -9.2, 12.2, '山塘垂柳', 1.2],
    ['tree_willow', 14.8, -2.5, '船埠柳丝', 1.18],
    ['tree_maple', -14.8, -4.8, '西坡红枫', 1.16],
    ['tree_plum', -5.2, -16.8, '北岸矮梅', 1.02],
    ['tree_osmanthus', 10.5, 14.2, '南庭古桂', 1.15],
    ['bamboo_grove', -16.8, 5.2, '西垣翠竹', 1.15],
  ]);

  b.add('lantern_stone', 12.2, 8.5);
  b.add('lantern_stone', -2.5, 11.8);
  b.add('stone_table', -8.5, 15.2);

  b.tourPath = [
    [16.5, 0],
    [12.5, 4.2],
    [8.8, 4.8],
    [2.2, 10.5],
    [-7.2, 12.2],
    [-10.5, -0.5],
    [-11.5, -12.5],
  ];
  b.paintPath(
    [
      [16.5, 0],
      [11.8, 9.2],
      [2.2, 10.5],
      [-11.5, 9.5],
      [-11.5, -6.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '塔影亭北借虎丘斜塔',
    '借景',
    [2.2, 2.5, 10.5],
    [-4.5, 6.2, -24.0],
    '自塔影亭越过广阔平镜北望，虎丘云岩寺塔实影与池心倒影上下成双。',
  );
  b.addSightline(
    '东月门框山塘碧镜',
    '框景',
    [22.5, 1.65, 0],
    [-12.5, 2.2, -1.5],
    '立于山塘东门月洞之外，碧波、曲桥与清影四面厅尽入圆框。',
  );
  b.addSightline(
    '清影四面厅东望船埠',
    '对景',
    [-10.8, 2.2, -0.5],
    [13.8, 2.3, 4.2],
    '自西岸清影四面厅隔平镜东望山塘水榭与青石船埠。',
  );

  d.mergeViewpoints(b, [
    {
      name: '塔影亭双塔框景',
      subtitle: '东月门框取塔影明镜池',
      description: '自山塘东门月洞外西望，山塘水榭、开阔明镜池与清影四面厅尽入圆框，北侧低垣远迎虎丘塔影。',
      poeticQuote: '天光涵古塔，波静双影明。',
      cameraPos: [22.8, 1.65, 0],
      lookAt: [-12.0, 2.4, -1.5],
      mode: 'framing',
    },
    {
      name: '四面厅观水镜',
      subtitle: '西岸轩厅平望池波',
      description: '自清影四面厅东檐俯鉴镜池睡莲、九曲桥与东岸山塘水榭。',
      poeticQuote: '四窗纳水月，一轩满荷风。',
      cameraPos: [-10.2, 2.5, 1.8],
      lookAt: [5.5, 1.8, 1.5],
      mode: 'viewpoint',
    },
    {
      name: '山塘水埠全景',
      subtitle: '塔影亭望虎丘全景',
      description: '立于南岸塔影亭北阶前，越过平静镜池直望西北虎丘山塔方位与清影四面厅。',
      poeticQuote: '七里山塘棹，归舟入画园。',
      cameraPos: [2.0, 2.5, 6.8],
      lookAt: [-2.8, 3.6, -14.0],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 7. 万氏花园 (Wanshi Huayuan)
 * 南/西侧水磨青砖雕花门楼与桂影鸳鸯厅（courtyard_hall）+ 东北不规则口袋池与太湖石立峰
 */
function buildWanshiHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('wshy', 24, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // NE irregular pocket pond
  b.paintEllipseWorld(7.2, -5.8, 6.4, 5.4, 'water', 0.16, 2.8);
  b.paintEllipseWorld(12.2, -10.5, 3.4, 3.2, 'mound', 0.12, 1.4);
  b.paintEllipseWorld(-11.5, -9.8, 5.2, 4.8, 'moss', 0.08, 1.9);
  b.paintEllipseWorld(12.2, 8.5, 4.8, 4.8, 'moss', 0.08, 2.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('耕读传家'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South & West formal courtyard_hall mansion axis (砖雕门楼 + 桂影鸳鸯厅)
  b.add('hall_main', -3.5, 12.2, {
    name: d.structName(0, '万氏砖雕门楼正厅'),
    plaqueText: '耕读传家',
    rotation: 180,
    scale: 1.05,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '水磨青砖雕刻戏文人物门楼衔接南轴礼制大厅。'),
  });
  b.add('hall_mandarin', -7.2, 0.8, {
    name: d.structName(1, '桂影鸳鸯厅'),
    plaqueText: d.plaque(1, '静雅轩'),
    rotation: 90,
    scale: 1.02,
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(1, '一厅两分，西观内庭丹桂、东揽后园湖石清池。'),
  });

  // Inner brick-carved moon gate separating mansion & NE pocket pond garden
  b.add('gate_moon', -0.2, 4.5, {
    name: '砖雕仪门',
    plaqueText: '桂影',
    rotation: 90,
    scale: 0.96,
  });
  b.add('wall_lattice', -0.2, -2.5, {
    rotation: 90,
    latticePattern: 'begonia',
    scale: 0.96,
  });

  // NE Garden: Half-pavilion & corridor + pocket pond crossing
  b.add('pavilion_half', -12.5, -11.5, {
    name: d.structName(2, '贴墙半亭'),
    plaqueText: '静听风',
    rotation: 45,
    scale: 0.92,
  });
  b.add('corridor_corner', -6.8, -12.8, {
    name: '北垣曲廊',
    rotation: 90,
    scale: 0.98,
  });
  b.add('pavilion_hex', 12.2, -10.5, {
    name: '东隅观石亭',
    plaqueText: '涵秀',
    yOffset: 0.65,
    rotation: -45,
    scale: 0.9,
  });
  b.add('stepping_stones', 6.8, -6.2, {
    name: '口袋池汀步',
    rotation: 20,
    scale: 0.9,
  });

  // NE Taihu peak outcrop & scatter stones
  b.add('rock_taihu_peak', 11.2, -2.2, {
    name: '太湖石立峰',
    scale: 1.18,
    rockeryType: '太湖石',
  });
  b.add('rock_cave', 3.2, -11.5, {
    name: '北岸叠石洞',
    scale: 0.98,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 1.5, -4.5, { name: '池畔湖石', scale: 0.92 });

  // Flora: Osmanthus, Crape Myrtle, Wax Plum, Banana, Bamboo
  b.addFromDossierFlora(
    [
      [-12.5, 11.5],
      [9.5, 11.2],
      [-13.5, 5.2],
      [13.5, 4.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 5.2, -7.8, '东北荷影', 1.05],
    ['lotus_pond', 8.5, -4.5, '池鱼映石', 1.0],
    ['tree_osmanthus', -11.8, -5.2, '百年丹桂', 1.2],
    ['tree_plum', 13.8, -5.8, '深院老蜡梅', 1.1],
    ['plant_banana', 2.8, 11.5, '粉墙芭蕉', 1.08],
    ['tree_maple', 8.2, -13.5, '东北红枫', 1.12],
    ['tree_magnolia', -12.8, 12.2, '前庭白玉兰', 1.12],
    ['bamboo_grove', -14.2, -13.5, '修竹', 1.15],
  ]);

  b.add('lantern_stone', 3.5, 6.2);
  b.add('lantern_stone', -3.5, -6.2);
  b.add('stone_table', 10.5, 8.8);

  b.tourPath = [
    [-3.5, 15.5],
    [-3.5, 8.2],
    [-0.2, 4.5],
    [3.8, 2.2],
    [6.8, -6.2],
    [12.2, -10.5],
    [-6.8, -10.5],
  ];
  b.paintPath(
    [
      [-3.5, 15.5],
      [-0.2, 4.5],
      [3.8, -1.5],
      [-6.8, -10.5],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '桂影鸳鸯厅对湖峰',
    '对景',
    [-4.2, 2.2, 0.8],
    [11.2, 2.8, -2.2],
    '自桂影鸳鸯厅东窗透过仪门斜望东北太湖石立峰与池水。',
  );
  b.addSightline(
    '仪门月洞框口袋池',
    '框景',
    [-3.2, 1.65, 4.5],
    [8.8, 2.4, -7.8],
    '透过内院砖雕月洞门框取东北口袋池与观石亭角。',
  );
  b.addSightline(
    '半亭曲廊望湖石',
    '夹景',
    [-11.5, 2.1, -10.5],
    [11.2, 2.6, -2.2],
    '沿西北贴墙半亭曲廊东望，池水、丹桂与太湖立峰层叠舒展。',
  );

  d.mergeViewpoints(b, [
    {
      name: '花厅窗对湖峰',
      subtitle: '砖雕门洞框东园池石',
      description: '立于西宅仪门月洞前，透过圆洞框取东北口袋池、太湖石立峰与丹桂疏影。',
      poeticQuote: '一窗收瘦石，满院挹丹桂。',
      cameraPos: [-3.5, 1.65, 4.5],
      lookAt: [8.2, 2.2, -6.2],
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
      name: '东北亭瞰深巷宅园',
      subtitle: '高隅俯览全园',
      description: '自东北假山亭俯瞰口袋清池、桂影鸳鸯厅与王洗马巷深宅格局。',
      poeticQuote: '廊回花影细，石静水波平。',
      cameraPos: [14.2, 7.5, -13.2],
      lookAt: [-3.5, 2.0, 3.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 8. 慕园 (Mu Yuan)
 * 民国砖木小洋楼（北）+ 映石水榭（西）+ 东南假山小筑观亭 + 生态锦鲤池
 */
function buildMuYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('my', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Central-south ecological koi pond
  b.paintEllipseWorld(0.6, 1.8, 5.6, 4.4, 'water', 0.14, 1.9);
  // SE Taihu rockery mound
  b.paintEllipseWorld(8.6, 7.2, 3.2, 3.0, 'mound', 0.13, 2.5);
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
    scale: 1.02,
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '二层民国青砖红瓦小洋楼，设弧形门廊与彩色压花玻璃门窗。'),
  });
  // West 映石水榭
  b.add('waterside_lounge', -9.2, 1.5, {
    name: d.structName(1, '映石水榭'),
    plaqueText: '清音',
    rotation: 90,
    scale: 0.92,
    architecturalNote: d.structDesc(1, '紧贴锦鲤池西岸，三面支摘窗轻巧灵透。'),
  });
  // SE 小筑观亭 on Taihu rockery
  b.add('pavilion_square', 8.6, 7.2, {
    name: d.structName(2, '小筑观亭'),
    plaqueText: '小筑亭',
    yOffset: 0.78,
    rotation: -45,
    scale: 0.88,
    timberFinish: 'vermilion',
  });
  b.add('corridor_straight', -9.5, -4.8, {
    name: '西垣曲尺廊',
    rotation: 90,
    scale: 0.92,
  });
  b.add('stepping_stones', 0.5, 2.2, {
    name: '锦鲤池汀步',
    rotation: 18,
    scale: 0.88,
  });

  // SE Taihu rockery
  b.add('rock_cave', 8.2, 2.2, {
    name: '东南太湖石洞壑',
    scale: 0.98,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 5.8, 8.8, {
    name: '观亭太湖立峰',
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.2, -3.5, { name: '池北置石', scale: 0.88 });

  // Flora: Red Maple, Plum, Magnolia, Osmanthus, Bamboo, Lotus
  b.addFromDossierFlora(
    [
      [10.2, -9.8],
      [-10.2, 9.5],
      [10.8, -1.8],
      [-10.2, -10.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -1.8, 1.5, '锦鲤生态莲', 0.92],
    ['lotus_pond', 3.2, 2.8, '池东睡莲', 0.88],
    ['tree_maple', 9.8, -5.5, '红砖映丹枫', 1.08],
    ['tree_plum', 3.8, -5.5, '洋楼老梅', 1.02],
    ['tree_magnolia', -5.8, -9.8, '老白玉兰', 1.05],
    ['tree_osmanthus', 10.5, 10.5, '八十年金桂', 1.08],
    ['bamboo_grove', -11.5, 5.2, '修竹', 1.05],
    ['plant_banana', -5.2, 9.5, '南庭芭蕉', 0.98],
  ]);

  b.add('lantern_stone', -3.2, 7.2, { scale: 0.88 });
  b.add('lantern_stone', 3.2, -6.2, { scale: 0.88 });
  b.add('stone_table', -6.8, 8.5, { scale: 0.88 });

  b.tourPath = [
    [0, 12.2],
    [-4.2, 8.5],
    [-7.2, 1.5],
    [0.5, 2.2],
    [8.6, 7.2],
    [7.2, -2.5],
    [0, -6.2],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [-6.8, 6.2],
      [-6.8, -4.5],
      [0, -6.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '洋楼南望锦鲤池亭',
    '对景',
    [0, 3.2, -7.2],
    [8.6, 2.8, 7.2],
    '自慕园主洋楼二层彩窗俯瞰生态锦鲤池与东南太湖石观亭。',
  );
  b.addSightline(
    '南门月洞框民国小楼',
    '框景',
    [0, 1.65, 16.8],
    [0, 3.4, -9.8],
    '透过南墙月洞门，池水、红枫与北侧民国青砖洋楼尽收画框。',
  );
  b.addSightline(
    '映石水榭东望石洞',
    '漏景',
    [-7.5, 2.1, 1.5],
    [8.2, 2.4, 2.2],
    '自西侧映石水榭跨池东望太湖石假山洞壑与丹桂。',
  );

  d.mergeViewpoints(b, [
    {
      name: '彩窗框赏石池',
      subtitle: '南门圆洞框小楼与石池',
      description: '立于南墙月洞门外向内凝望，锦鲤池、太湖石峰与民国主洋楼层叠入画。',
      poeticQuote: '花窗滤旧梦，枫影照清池。',
      cameraPos: [0, 1.65, 17.2],
      lookAt: [0, 3.0, -4.5],
      mode: 'framing',
    },
    {
      name: '角亭望红瓦洋楼',
      subtitle: '中西对望视角',
      description: '自东南假山小筑观亭北望，苏式亭檐与民国青砖洋楼形成典雅对话。',
      poeticQuote: '黛瓦衔红楼，小园藏风华。',
      cameraPos: [10.5, 5.2, 9.2],
      lookAt: [-1.5, 3.2, -5.5],
      mode: 'viewpoint',
    },
    {
      name: '水榭廊下观锦鲤',
      subtitle: '西榭临波静赏',
      description: '立于西侧映石水榭前，一池锦鲤莲影与东南石峰红枫映入水镜。',
      poeticQuote: '一廊幽翠色，半池锦鳞游。',
      cameraPos: [-6.8, 2.3, 2.8],
      lookAt: [5.5, 2.0, 2.2],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 9. 吴家花园 (Wujia Huayuan)
 * 东宅西园中西双栖：东侧吴氏青砖洋楼（courtyard_hall）+ 隔墙月门 + 西侧枕石花厅、古樟石亭、汀步曲池
 */
function buildWujiaHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('wjhy', 22, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // West classical garden stepped-stone pond
  b.paintEllipseWorld(-5.8, 1.5, 6.4, 5.4, 'water', 0.14, 2.4);
  // NW hill mound for 古樟石亭
  b.paintEllipseWorld(-9.8, -9.2, 3.8, 3.5, 'mound', 0.13, 1.6);
  // East villa lawn court
  b.paintEllipseWorld(8.5, 7.2, 5.2, 5.2, 'moss', 0.06, 0.8);
  b.paintEllipseWorld(-10.5, 10.5, 4.2, 3.8, 'moss', 0.08, 1.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('吴氏旧庐'),
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // Dividing lattice wall + moon gate separating East Villa & West Garden
  b.add('wall_lattice', 1.8, -8.5, { rotation: 90, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('gate_moon', 1.8, -1.5, { name: '中西隔院月门', plaqueText: '清樾', rotation: 90, scale: 0.96 });
  b.add('wall_lattice', 1.8, 5.8, { rotation: 90, latticePattern: 'begonia', scale: 0.96 });

  // East Republican Blue-Brick Villa 吴氏青砖洋楼
  b.add('tower', 8.8, -4.5, {
    name: d.structName(0, '吴氏青砖洋楼'),
    plaqueText: '吴氏旧庐',
    rotation: -90,
    scale: 1.04,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '清水青砖外墙饰红砖线脚与铸铁花饰阳台，民初中西融合典范。'),
  });
  b.add('hall_main', 8.8, 10.5, {
    name: '东路前厅门堂',
    plaqueText: '敦伦',
    rotation: 180,
    scale: 0.9,
    visualVariant: 'courtyard_hall',
  });

  // West Classical Garden: 枕石花厅 + 古樟石亭 + 汀步
  b.add('hall_mandarin', -9.2, 9.8, {
    name: d.structName(1, '枕石花厅'),
    plaqueText: d.plaque(1, '清樾轩'),
    rotation: 145,
    scale: 0.95,
    timberFinish: 'nanmu',
    architecturalNote: d.structDesc(1, '四面落地格扇长窗，临水赏石听荷。'),
  });
  b.add('pavilion_hex', -9.8, -9.2, {
    name: d.structName(2, '古樟石亭'),
    plaqueText: '古樟亭',
    yOffset: 0.85,
    rotation: 45,
    scale: 0.92,
    architecturalNote: d.structDesc(2, '隐于百年古香樟树荫与太湖石假山之间。'),
  });
  b.add('corridor_straight', -12.8, 1.2, {
    name: '西墙游廊',
    rotation: 90,
    scale: 1.05,
  });
  b.add('stepping_stones', -5.8, 1.5, {
    name: '西池青石汀步',
    rotation: -15,
    scale: 0.95,
  });

  // West Taihu rockeries
  b.add('rock_cave', -6.8, -6.5, {
    name: '北端太湖石假山',
    yOffset: 0.35,
    scale: 1.05,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -2.2, 4.5, {
    name: '枕石立峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });

  // Ancient Camphor + Four-Season Flora
  b.addFromDossierFlora(
    [
      [11.8, 4.5],
      [-12.5, -12.5],
      [12.2, -12.2],
      [-2.5, -12.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -7.2, 0.2, '西池夏荷', 1.02],
    ['lotus_pond', -3.8, 2.8, '汀步荷影', 0.98],
    ['tree_pine', -12.5, -5.8, '百年古香樟', 1.32],
    ['tree_osmanthus', 4.8, -11.5, '洋楼老金桂', 1.15],
    ['tree_magnolia', 4.5, 4.2, '庭前白玉兰', 1.12],
    ['tree_maple', -1.8, -11.2, '西园红枫', 1.1],
    ['tree_plum', -13.2, 6.8, '茶梅红梅', 1.05],
    ['plant_banana', -3.5, 11.2, '花厅芭蕉', 1.02],
    ['bamboo_grove', 12.8, 11.5, '东庭翠竹', 1.1],
  ]);

  b.add('lantern_stone', 4.5, -1.5);
  b.add('lantern_stone', -3.5, -2.5);
  b.add('stone_table', 8.5, 4.8);

  b.tourPath = [
    [8.8, 14.2],
    [8.5, 4.8],
    [1.8, -1.5],
    [-2.5, -1.5],
    [-5.8, 1.5],
    [-9.2, 6.8],
    [-9.8, -9.2],
  ];
  b.paintPath(
    [
      [8.8, 14.2],
      [5.5, 1.5],
      [1.8, -1.5],
      [-9.5, -5.5],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '月洞门中西互借',
    '框景',
    [-2.5, 1.65, -1.5],
    [8.8, 3.2, -4.5],
    '透过西园花墙月洞门东望，吴氏青砖洋楼拱券在竹石掩映下入画。',
  );
  b.addSightline(
    '枕石花厅望古樟石亭',
    '对景',
    [-8.5, 2.2, 6.8],
    [-9.8, 3.2, -9.2],
    '自枕石花厅隔汀步清池北望百年古香樟与山巅石亭。',
  );
  b.addSightline(
    '洋楼西望西园山水',
    '借景',
    [6.2, 4.2, -4.5],
    [-9.2, 2.4, 2.5],
    '自洋楼二层阳台西眺西侧汀步池沼与枕石花厅飞檐。',
  );

  d.mergeViewpoints(b, [
    {
      name: '月洞门中西互借',
      subtitle: '跨界月洞框景',
      description: '立于西园清池东畔望穿花墙月洞门，东侧吴氏青砖洋楼与玉兰古木恰入画框。',
      poeticQuote: '一门分今古，石影伴红砖。',
      cameraPos: [-2.8, 1.65, -1.5],
      lookAt: [8.8, 3.2, -4.5],
      mode: 'framing',
    },
    {
      name: '枕石花厅临波',
      subtitle: '西园池石平眺',
      description: '立于枕石花厅阶前北望汀步曲池、太湖石假山与百年古樟石亭。',
      poeticQuote: '古樟摇水影，清风入枕石。',
      cameraPos: [-8.5, 2.4, 6.2],
      lookAt: [-7.5, 2.4, -6.5],
      mode: 'viewpoint',
    },
    {
      name: '洋楼阳台俯全园',
      subtitle: '东楼西园高览',
      description: '自东南高处俯瞰吴氏青砖洋楼与西侧汀步山水雅园全貌。',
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
 * 北侧补绣轩、东壁绣云半亭与湖石、西壁穿花小廊、中心方寸清池
 */
function buildXiuYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('xy_lane', 18, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Delicate central pocket pool
  b.paintEllipseWorld(0.4, 0.8, 4.8, 4.0, 'water', 0.14, 2.1);
  b.paintEllipseWorld(7.8, -5.2, 2.6, 2.6, 'mound', 0.1, 1.3);
  b.paintEllipseWorld(-7.8, -7.8, 3.6, 3.4, 'moss', 0.08, 1.5);
  b.paintEllipseWorld(7.5, 7.5, 3.6, 3.4, 'moss', 0.08, 2.1);
  b.paintEllipseWorld(-7.2, 7.2, 3.4, 3.2, 'moss', 0.08, 2.6);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('绣园'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // North 补绣轩
  b.add('study', 0, -8.5, {
    name: d.structName(0, '补绣轩'),
    plaqueText: d.plaque(1, '补绣轩'),
    rotation: 0,
    scale: 0.88,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(0, '北窗纳柔光，最宜苏绣辨色劈丝与凭窗赏景。'),
  });
  // East 绣云半亭
  b.add('pavilion_half', 8.5, 1.2, {
    name: d.structName(1, '绣云半亭'),
    plaqueText: '绣云',
    rotation: -90,
    scale: 0.86,
    architecturalNote: d.structDesc(1, '紧倚东侧花墙，飞檐如蝶翼轻扬。'),
  });
  // West 穿花小廊 + lattice screen
  b.add('corridor_straight', -8.8, 0.8, {
    name: d.structName(2, '穿花小廊'),
    rotation: 90,
    scale: 0.92,
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(2, '西侧婉转短廊，嵌海棠菱花漏窗，一步一画。'),
  });
  b.add('wall_lattice', -6.8, -4.8, {
    name: '团扇海棠漏窗墙',
    rotation: 90,
    scale: 0.82,
    latticePattern: 'begonia',
  });
  b.add('bridge_zigzag', 0.4, 1.2, {
    name: '锦水小曲桥',
    rotation: 12,
    scale: 0.78,
  });

  // Delicate white-veined Taihu rockeries
  b.add('rock_taihu_peak', 7.2, -5.2, {
    name: '绣石立峰',
    yOffset: 0.45,
    scale: 0.94,
    rockeryType: '太湖石',
  });
  b.add('rock_cave', 4.8, -2.5, {
    name: '贴壁小石洞',
    scale: 0.84,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.2, 5.2, { name: '池角湖石', scale: 0.82 });

  // Botanical Embroidery Palette (西府海棠、芭蕉、老桂、竹、枫、梅、莲)
  addSeasonalComplements(b, [
    ['lotus_pond', -1.2, 0.2, '方寸绣莲', 0.8],
    ['lotus_pond', 2.2, 1.8, '锦鲤微池', 0.76],
    ['tree_plum', 5.2, 5.8, '西府海棠', 0.96],
    ['plant_banana', -6.2, 7.5, '粉墙芭蕉', 0.94],
    ['tree_osmanthus', -6.5, -8.8, '轩畔百年桂', 0.95],
    ['tree_maple', 8.8, -8.5, '池北红枫', 0.94],
    ['bamboo_grove', -9.2, -7.8, '穿花翠竹', 0.96],
    ['tree_pine', 9.2, 8.2, '东南古柏', 0.92],
  ]);

  b.add('lantern_stone', 2.4, 7.5, { scale: 0.78 });
  b.add('stone_table', -5.2, -7.5, { scale: 0.78 });

  b.tourPath = [
    [0, 10.5],
    [-4.8, 7.5],
    [-7.2, 0.8],
    [-4.8, -5.2],
    [0, -6.2],
    [4.8, -1.5],
    [0.4, 1.2],
  ];
  b.paintPath(
    [
      [0, 10.5],
      [-6.8, 6.2],
      [-6.8, -5.8],
      [0, -6.2],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '补绣轩南望半亭海棠',
    '对景',
    [0, 2.0, -6.5],
    [7.8, 2.2, 1.2],
    '坐于补绣轩中透过花格长窗望向绣云半亭、瘦石与海棠，粉墙作底如苏绣屏风。',
  );
  b.addSightline(
    '穿花漏窗团扇框景',
    '框景',
    [-4.2, 1.65, -4.8],
    [7.2, 2.2, -5.2],
    '透过西侧团扇海棠漏窗斜望，绣石立峰与池影宛若苏绣团扇。',
  );
  b.addSightline(
    '南门月洞窥绣园',
    '借景',
    [0, 1.65, 14.5],
    [0, 2.1, -6.5],
    '立于南墙月洞门外，一池锦水、小曲桥与补绣轩纤毫入画。',
  );

  d.mergeViewpoints(b, [
    {
      name: '穿花漏窗团扇景',
      subtitle: '南门圆洞框取锦水微景',
      description: '立于马医科南墙月洞门前，绣云半亭、小曲桥与补绣轩宛如一帧双面苏绣团扇。',
      poeticQuote: '一窗如绣绷，花石自成图。',
      cameraPos: [0, 1.65, 14.8],
      lookAt: [0.5, 2.0, -3.5],
      mode: 'framing',
    },
    {
      name: '补绣轩窗揽全园',
      subtitle: '花厅雅赏全园池石',
      description: '自补绣轩前檐南望，方寸清池、西府海棠与东壁半亭细工毕现。',
      poeticQuote: '轩明纳春色，锦绣满庭芳。',
      cameraPos: [0, 2.3, -6.2],
      lookAt: [1.5, 1.8, 3.2],
      mode: 'viewpoint',
    },
    {
      name: '绣云半亭俯池花',
      subtitle: '东壁半亭贴水精览',
      description: '自东南高处斜瞰绣云半亭、穿花小廊与池心曲桥全景。',
      poeticQuote: '半亭浮锦水，细雨润幽篁。',
      cameraPos: [10.5, 5.2, 9.2],
      lookAt: [-1.5, 1.8, -1.5],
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
 * 阶梯式山势、西翼礼佛大殿、东翼空心潭与空心亭、米碑亭、救虎阁、枫香竹径
 */
function buildXingfuChansi(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('xfcs', 28, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Mountain terrain rising north into 虞山破龙涧
  b.paintEllipseWorld(0, -14.5, 17.5, 6.2, 'mound', 0.17, 3.1);
  // East valley 空心潭 + stream channel fed from north gorge
  b.paintEllipseWorld(7.8, 2.2, 6.2, 6.8, 'water', 0.15, 2.2);
  b.paintEllipseWorld(7.2, -5.8, 2.6, 3.2, 'water', 0.12, 1.4);
  // West temple courtyard paving
  b.paintEllipseWorld(-8.5, 3.5, 6.5, 11.5, 'paving', 0.06, 0.7);

  placeBoundaryWallsWithLowNorth(b, {
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('破山兴福禅寺'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // West Temple Axis (天王殿 + 大雄宝殿)
  b.add('hall_main', -8.8, 11.5, {
    name: '山门天王殿',
    plaqueText: '破山禅寺',
    rotation: 180,
    scale: 1.0,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });
  b.add('hall_mandarin', -8.8, -2.5, {
    name: '大雄宝殿',
    plaqueText: '兴福禅寺',
    rotation: 0,
    scale: 1.12,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });

  // East Valley Garden: 空心亭 + 米碑亭 + 救虎阁
  b.add('pavilion_hex', 13.8, 4.2, {
    name: d.structName(0, '空心亭'),
    plaqueText: d.plaque(1, '潭影空心'),
    rotation: -75,
    scale: 1.02,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(0, '建于寺东幽谷山泉汇流处，正合常建“潭影空人心”诗意。'),
  });
  b.add('pavilion_square', 1.8, -6.5, {
    name: d.structName(1, '米碑亭'),
    plaqueText: '米碑亭',
    yOffset: 0.25,
    rotation: 0,
    scale: 0.96,
    timberFinish: 'vermilion',
    architecturalNote: d.structDesc(1, '珍藏北宋大书家米芾行书《题破山寺后禅院》诗碑。'),
  });
  b.add('tower', 12.2, -13.2, {
    name: d.structName(2, '救虎阁·后禅院'),
    plaqueText: '救虎阁',
    yOffset: 0.95,
    rotation: -20,
    scale: 1.04,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '依虞山山坡而建，翠竹古枫环合之幽静禅堂高阁。'),
  });
  b.add('corridor_straight', 16.5, -3.5, {
    name: '破龙涧东廊',
    rotation: 90,
    scale: 1.15,
  });
  b.add('bridge_arch', 6.8, -1.8, {
    name: '破龙涧石桥',
    rotation: 90,
    scale: 0.96,
  });
  b.add('stepping_stones', 6.8, 6.2, {
    name: '空心潭汀步',
    rotation: 12,
    scale: 0.95,
  });

  // Yushan yellow-stone gorge cliffs
  b.add('rock_yellow_hill', 2.5, -14.5, {
    name: '破龙涧黄石崖',
    yOffset: 0.85,
    scale: 1.38,
    rockeryType: '黄石',
  });
  b.add('rock_yellow_hill', -9.2, -13.5, {
    name: '虞山北坡石壁',
    yOffset: 0.85,
    scale: 1.22,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', 13.2, -6.2, { name: '涧畔溪石', scale: 1.02 });

  // Ancient Maples, Bamboo ("曲径通幽处，禅房花木深"), Magnolia, Ginkgo, Pine, Lotus
  b.addFromDossierFlora(
    [
      [-15.2, 6.2],
      [15.2, 12.5],
      [-15.5, -10.5],
      [15.8, -16.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 7.5, 2.2, '空心白莲池', 1.18],
    ['lotus_pond', 9.5, -2.8, '潭心清涟', 1.08],
    ['tree_maple', 2.2, 4.5, '破龙涧古枫香', 1.28],
    ['tree_maple', -14.2, -4.5, '大殿古银杏', 1.3],
    ['bamboo_grove', 15.2, 9.8, '后禅院幽篁', 1.25],
    ['bamboo_grove', -3.5, -10.5, '米碑亭翠竹', 1.2],
    ['tree_magnolia', -3.2, 4.2, '明代古白玉兰', 1.18],
    ['tree_pine', -3.5, -16.5, '虞山马尾松', 1.25],
    ['tree_plum', 11.5, 13.5, '寺隅老梅', 1.1],
  ]);

  b.add('lantern_stone', -4.2, 5.2);
  b.add('lantern_stone', 1.2, 10.5);
  b.add('stone_table', 11.2, 9.5);

  b.tourPath = [
    [0, 18.2],
    [-4.2, 11.5],
    [-8.5, 4.5],
    [-3.5, 0.5],
    [6.8, 6.2],
    [13.8, 4.2],
    [6.8, -1.8],
    [1.8, -6.5],
    [10.2, -10.5],
  ];
  b.paintPath(
    [
      [0, 18.2],
      [-4.2, 6.5],
      [6.8, 6.2],
      [12.5, 4.2],
      [1.8, -6.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '空心潭望米碑救虎阁',
    '对景',
    [11.5, 2.2, 4.2],
    [1.8, 2.8, -6.5],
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
      name: '禅院竹窗框潭影',
      subtitle: '曲径通幽框景',
      description: '立于南门月洞望向破龙涧古径、枫竹山谷与大雄宝殿，还原常建唐诗原境。',
      poeticQuote: '潭影空人心，花木深禅院。',
      cameraPos: [0, 1.65, 23.0],
      lookAt: [-2.0, 2.6, -2.5],
      mode: 'framing',
    },
    {
      name: '破龙涧古径仰刹',
      subtitle: '空心潭望米碑古殿',
      description: '立于空心亭前跨空心潭望向米碑亭、破龙涧黄石崖与古银杏。',
      poeticQuote: '曲径通幽处，初日照高林。',
      cameraPos: [11.2, 2.5, 6.8],
      lookAt: [-1.5, 2.8, -5.5],
      mode: 'viewpoint',
    },
    {
      name: '救虎阁俯听松钟',
      subtitle: '虞山高阁全景',
      description: '自东北山坡救虎阁高处俯瞰禅院殿宇、空心潭与虞山枫竹林海。',
      poeticQuote: '万籁此都寂，但余钟磬音。',
      cameraPos: [14.8, 10.5, -15.5],
      lookAt: [-2.5, 2.2, 2.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 12. 松梅小圃 (Songmei Xiaopu)
 * 常熟唐市王家山乡野庄园：中部王家山土丘植古松老梅、东南塘水环绕、松梅书屋、岁寒亭、映梅水榭
 */
function buildSongmeiXiaopu(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('smxp', 28, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Central-NW earthen mound 王家山
  b.paintEllipseWorld(-3.8, -2.8, 8.8, 7.4, 'mound', 0.16, 2.4);
  // Countryside water pond wrapping South & East of 王家山
  b.paintEllipseWorld(10.8, 3.8, 6.2, 9.5, 'water', 0.14, 1.8);
  b.paintEllipseWorld(1.5, 12.8, 9.5, 4.2, 'water', 0.12, 2.9);
  // Courtyard paving around 松梅书屋 & northern entrance path
  b.paintEllipseWorld(-12.5, 9.5, 5.2, 4.5, 'paving', 0.06, 0.8);
  b.paintEllipseWorld(2.5, -15.5, 7.5, 3.2, 'paving', 0.06, 1.2);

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
  b.add('study', -12.5, 8.8, {
    name: d.structName(0, '松梅书屋'),
    plaqueText: '松梅书屋',
    rotation: 35,
    scale: 0.98,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '面南背阜，粉墙黑瓦不施繁彩，窗外即虬松疏梅。'),
  });
  // Hilltop pavilion 岁寒亭 on 王家山 crest
  b.add('pavilion_square', -3.8, -3.2, {
    name: d.structName(1, '岁寒亭'),
    plaqueText: d.plaque(1, '岁寒知己'),
    yOffset: 1.2,
    rotation: -25,
    scale: 0.98,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '筑于王家山高坡松林间，四面通透迎田野清风。'),
  });
  // East pondside lounge 映梅水榭
  b.add('waterside_lounge', 13.8, -4.5, {
    name: d.structName(2, '映梅水榭'),
    plaqueText: '映梅水榭',
    rotation: -110,
    scale: 0.98,
    architecturalNote: d.structDesc(2, '紧贴东侧水塘，凭栏可观池水映松影与田园稻浪。'),
  });
  b.add('pavilion_half', -14.8, -9.2, {
    name: '西阜柴扉半亭',
    rotation: 90,
    scale: 0.9,
  });
  b.add('corridor_straight', -15.5, 0.5, {
    name: '竹篱游廊',
    rotation: 90,
    scale: 1.08,
  });
  b.add('corridor_corner', 4.5, -16.2, {
    name: '北麓转折草廊',
    rotation: 180,
    scale: 1.05,
  });
  b.add('bridge_arch', 8.5, 9.5, {
    name: '唐市乡桥',
    rotation: 48,
    scale: 1.0,
  });

  // Rustic yellow-stone bank anchors (土山带石)
  b.add('rock_yellow_hill', 2.8, 3.2, {
    name: '王家山麓黄石坡',
    yOffset: 0.35,
    scale: 1.15,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', 13.5, 11.5, { name: '塘岸卧石', scale: 1.0 });
  b.add('rock_taihu_peak', -9.2, 13.5, { name: '书屋前石峰', scale: 0.95 });

  // Dense Pine & Plum Grove ("岁寒三友" > 50% greenery feel)
  b.addFromDossierFlora(
    [
      [-7.8, -8.5],
      [1.2, -8.2],
      [-8.5, 1.5],
      [4.5, -12.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 10.2, 2.5, '东塘夏莲', 1.15],
    ['lotus_pond', 1.5, 12.2, '南塘清涟', 1.1],
    ['tree_pine', -6.8, -5.8, '百年黑松', 1.32],
    ['tree_pine', -0.8, -1.2, '王家山古松', 1.28],
    ['tree_pine', -10.5, -13.5, '北坡老松', 1.22],
    ['tree_plum', 1.8, -5.2, '东坡红梅', 1.18],
    ['tree_plum', -5.8, 2.8, '绿萼老梅', 1.15],
    ['tree_plum', 5.2, -1.5, '临水探梅', 1.12],
    ['bamboo_grove', -15.8, 12.8, '慈竹丛', 1.2],
    ['bamboo_grove', 15.8, -12.2, '水岸修竹', 1.18],
    ['tree_osmanthus', -11.2, 4.2, '书屋丹桂', 1.12],
    ['tree_maple', -1.8, -13.8, '山北红枫', 1.15],
  ]);

  b.add('lantern_stone', -10.2, 11.2);
  b.add('lantern_stone', 11.2, -6.5);
  b.add('stone_table', -3.8, -6.2, { yOffset: 0.95 });

  b.tourPath = [
    [-16.5, 0],
    [-12.5, 6.2],
    [-8.5, 11.5],
    [-3.8, -0.5],
    [-3.8, -3.2],
    [4.2, -4.5],
    [12.5, -4.5],
    [8.5, 9.5],
  ];
  b.paintPath(
    [
      [-16.5, 0],
      [-11.5, 7.2],
      [-3.8, -1.8],
      [12.2, -4.5],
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
    [12.2, 2.2, -4.5],
    [-3.8, 3.8, -3.2],
    '倚东塘映梅水榭西望满坡红白梅云与苍松如盖。',
  );

  d.mergeViewpoints(b, [
    {
      name: '书屋冰窗框松梅',
      subtitle: '西门框景 · 岁寒三友',
      description: '立于西墙月洞门前望入，王家山苍劲黑松与老梅坡及岁寒亭入画。',
      poeticQuote: '一窗收岁寒，松老梅先春。',
      cameraPos: [-22.6, 1.65, 0],
      lookAt: [-3.8, 3.2, -3.0],
      mode: 'framing',
    },
    {
      name: '岁寒亭俯水乡',
      subtitle: '登阜旷览',
      description: '立于王家山顶岁寒亭俯瞰东塘映梅水榭、乡桥碧水与满坡松梅。',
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
 * 常熟古城三宝：南宋崇教兴福寺方塔（pagoda）、明代巨型古银杏、南宋古井 + 南池曲桥、映塔水榭、文昌阁
 */
function buildFangtaYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('fty', 30, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Broad Southern canal-fed mirror pool reflecting the square Song pagoda
  b.paintEllipseWorld(0, 8.2, 12.8, 6.8, 'water', 0.12, 1.7);
  // Subtle west/east framing rockery mounds flanking the south pool
  b.paintEllipseWorld(-14.5, 4.5, 4.0, 4.2, 'mound', 0.12, 2.1);
  b.paintEllipseWorld(14.5, -2.5, 4.0, 4.2, 'moss', 0.08, 1.5);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('方塔园'),
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // North-Central Core: Song Square Pagoda 崇教兴福寺方塔 + Ancient Well Pavilion + Wenchang Tower
  b.add('tower', 0, -6.8, {
    name: d.structName(0, '崇教兴福寺方塔'),
    plaqueText: '方塔',
    rotation: 0,
    scale: 1.44,
    timberFinish: 'vermilion',
    visualVariant: 'pagoda',
    architecturalNote: d.structDesc(0, '南宋建炎四年始建四面九层砖木古塔，常熟古城三宝之首。'),
  });
  b.add('pavilion_square', -9.8, -7.5, {
    name: d.structName(1, '南宋古井与碑亭'),
    plaqueText: '宋井碑亭',
    rotation: 15,
    scale: 0.96,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '青石井圈历经八百年绳痕，旁立古碑亭。'),
  });
  b.add('tower', 13.5, -11.5, {
    name: d.structName(3, '文昌阁'),
    plaqueText: '文昌阁',
    rotation: -35,
    scale: 1.02,
    timberFinish: 'chestnut',
  });

  // South Pool & Viewing Ensemble: 映塔水榭 + 九曲桥 + 照壁/碑廊
  b.add('waterside_lounge', -10.5, 13.8, {
    name: d.structName(2, '映塔水榭'),
    plaqueText: '映塔水榭',
    rotation: 145,
    scale: 1.05,
    architecturalNote: d.structDesc(2, '位于南池西南岸，平视池心九层方塔与古银杏倒影之绝佳水榭。'),
  });
  b.add('hall_main', 11.2, 14.2, {
    name: '塔影堂',
    plaqueText: '古刹留芳',
    rotation: -145,
    scale: 0.98,
  });
  b.add('bridge_zigzag', 0.5, 8.2, {
    name: '南池九曲桥',
    rotation: 8,
    scale: 1.15,
  });
  b.add('corridor_straight', 17.5, 1.5, {
    name: '常熟名人碑廊',
    rotation: 90,
    scale: 1.32,
  });
  b.add('corridor_straight', -17.5, -6.5, {
    name: '宋风西长廊',
    rotation: 90,
    scale: 1.2,
  });

  // Rockeries flanking pool
  b.add('rock_yellow_hill', -14.5, 4.5, {
    name: '西岸黄石山阜',
    yOffset: 0.55,
    scale: 1.2,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 11.8, 4.2, {
    name: '东岸太湖石峰',
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.2, -0.5, { name: '塔前护石', scale: 0.95 });

  // Ancient Ming Ginkgo ("古城三宝"), Willows, Maples, Lotus
  b.addFromDossierFlora(
    [
      [7.8, -14.5],
      [-15.5, -14.8],
      [-15.8, 14.5],
      [15.8, 14.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -5.2, 7.8, '南池夏荷', 1.2],
    ['lotus_pond', 5.8, 8.5, '塔影荷湾', 1.18],
    ['tree_maple', 7.8, -6.5, '古城三宝·明代古银杏', 1.4],
    ['tree_maple', -6.8, -14.5, '塔北霜枫', 1.18],
    ['tree_willow', -11.5, 8.5, '池西垂柳', 1.2],
    ['tree_willow', 11.2, 8.8, '池东垂柳', 1.2],
    ['tree_pine', 16.5, -15.5, '文昌古柏', 1.22],
    ['tree_plum', -13.2, -2.5, '西廊红梅', 1.1],
    ['bamboo_grove', 18.2, -6.2, '碑廊修竹', 1.2],
  ]);

  b.add('lantern_stone', -3.5, 16.5);
  b.add('lantern_stone', 3.5, 16.5);
  b.add('stone_table', -9.2, -12.5);

  b.tourPath = [
    [0, 19.5],
    [-8.5, 14.5],
    [-10.5, 12.2],
    [0.5, 8.2],
    [0, -1.5],
    [-9.8, -7.5],
    [7.8, -6.5],
    [13.5, -9.5],
  ];
  b.paintPath(
    [
      [0, 19.5],
      [-10.5, 13.8],
      [0.5, 8.2],
      [0, -1.5],
      [-9.8, -7.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '映塔水榭望宋塔古杏',
    '对景',
    [-8.8, 2.3, 12.5],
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
    [13.5, 4.8, -11.5],
    [-9.8, 2.6, -7.5],
    '自东北文昌阁俯瞰方塔、古银杏、宋井碑亭与南池水镜。',
  );

  d.mergeViewpoints(b, [
    {
      name: '水榭花窗收宋塔',
      subtitle: '南门圆框宋塔九曲桥',
      description: '自南门月洞望入，九曲石桥横卧碧池，崇教兴福寺方塔与古银杏昂然矗立。',
      poeticQuote: '一窗涵宋韵，塔影照千年。',
      cameraPos: [0, 1.65, 25.0],
      lookAt: [0, 5.5, -5.5],
      mode: 'framing',
    },
    {
      name: '南池曲桥览三宝',
      subtitle: '池畔平望三宝',
      description: '立于映塔水榭前平望池心九曲桥、方塔与明代古银杏。',
      poeticQuote: '九层悬碧镜，古杏映飞檐。',
      cameraPos: [-8.5, 2.8, 15.2],
      lookAt: [1.5, 4.5, -4.5],
      mode: 'viewpoint',
    },
    {
      name: '碑廊侧望古井杏',
      subtitle: '方塔园全局鸟瞰',
      description: '自东北高处俯瞰方塔、宋井碑亭、古银杏与南池全貌。',
      poeticQuote: '井洌千年水，碑留百代诗。',
      cameraPos: [16.5, 11.8, -14.5],
      lookAt: [-1.5, 3.2, 2.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 14. 张厅 (Zhang Ting)
 * 周庄明代官宦大宅“轿从门前进，船自家中过”：
 * 西中路箸泾河穿屋南北贯通 + 私家水埠船坞 + 东侧明代玉燕堂 + 北端后花园瓜棚水亭
 */
function buildZhangTing(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zt', 24, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Canal-through-house 箸泾河 crossing North-South along west-center (cols 3..6)
  b.fillRect(0, 3, 23, 6, 'water');
  // Rear garden square pond at north connected to 箸泾河
  b.paintEllipseWorld(1.5, -10.5, 5.2, 3.6, 'water', 0.1, 1.6);
  b.paintEllipseWorld(12.2, -13.5, 3.2, 3.0, 'mound', 0.12, 1.4);
  b.paintEllipseWorld(12.2, -9.5, 3.6, 3.2, 'moss', 0.08, 1.2);

  b.addPerimeterWalls({
    skipWaterWalls: true,
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('玉燕堂'),
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // East 7-jin Ming Mansion Axis (前轿厅 + 明代玉燕堂 + 后花厅)
  b.add('hall_main', 7.5, 12.8, {
    name: '前轿厅门楼',
    plaqueText: '轿从门前进',
    rotation: 180,
    scale: 0.96,
    visualVariant: 'courtyard_hall',
  });
  b.add('hall_mandarin', 7.5, 2.5, {
    name: d.structName(0, '玉燕堂'),
    plaqueText: d.plaque(0, '玉燕堂'),
    rotation: 180,
    scale: 1.08,
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '明正统年间大木楠木大厅，粗壮青石鼓墩历近六百年沧桑。'),
  });

  // 箸泾内河船埠 ("船自家中过") + stone boat dock + arch bridge
  b.add('stone_boat', -6.8, -1.5, {
    name: d.structName(1, '箸泾内河船埠·画舫'),
    plaqueText: '船自家中过',
    rotation: 0,
    scale: 0.98,
    timberFinish: 'nanmu',
    architecturalNote: d.structDesc(1, '箸泾河穿墙流入宅院，设私家泊船石阶与画舫。'),
  });
  b.add('bridge_arch', -8.8, 8.2, {
    name: '箸泾穿宅石拱桥',
    rotation: 0,
    scale: 0.92,
  });
  b.add('waterside_lounge', -1.8, -2.5, {
    name: '私家水埠水阁',
    plaqueText: '水埠码头',
    rotation: -90,
    scale: 0.88,
  });

  // North Rear Garden & Melon-Trellis Pavilion 后花园与瓜棚水亭
  b.add('pavilion_hex', 9.2, -10.5, {
    name: d.structName(2, '后花园与瓜棚水亭'),
    plaqueText: '瓜棚水亭',
    rotation: -45,
    scale: 0.95,
    architecturalNote: d.structDesc(2, '七进之末后花园，小方塘、太湖石与竹棚瓜架富水乡野趣。'),
  });
  b.add('corridor_straight', 14.5, -4.5, {
    name: '水乡走马楼廊',
    rotation: 90,
    scale: 1.05,
  });

  // Rear garden Taihu & yellow-stone rockery
  b.add('rock_taihu_peak', 12.2, -13.5, {
    name: '后园太湖石峰',
    yOffset: 0.65,
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_yellow_hill', 3.5, -14.2, { name: '方塘叠石', scale: 1.0, rockeryType: '黄石' });

  // Water-town Flora (翠竹、紫藤瓜架、石榴、桂花、垂柳、荷莲)
  b.addFromDossierFlora(
    [
      [-14.5, -12.5],
      [14.2, 12.5],
      [-14.5, 13.5],
      [14.2, -14.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -8.5, -10.5, '箸泾水花', 1.02],
    ['lotus_pond', 2.2, -10.2, '后园方塘莲', 1.08],
    ['bamboo_grove', -14.5, -5.5, '夹岸青竹', 1.18],
    ['tree_magnolia', 7.5, -5.5, '瓜棚老紫藤', 1.14],
    ['tree_willow', -14.5, 3.5, '河埠垂柳', 1.16],
    ['tree_osmanthus', 14.2, 4.5, '玉燕老桂', 1.12],
    ['tree_plum', 12.5, 14.5, '院角红梅', 1.05],
    ['tree_maple', -1.8, -14.8, '北塘红枫', 1.1],
  ]);

  b.add('lantern_stone', 3.2, 8.2);
  b.add('lantern_stone', -3.2, -6.5);
  b.add('stone_table', 11.8, -8.2);

  b.tourPath = [
    [7.5, 16.5],
    [7.5, 7.5],
    [1.8, 5.5],
    [-1.8, -2.5],
    [-8.8, 8.2],
    [-1.8, -6.5],
    [9.2, -10.5],
  ];
  b.paintPath(
    [
      [7.5, 16.5],
      [2.2, 7.5],
      [-1.8, -2.5],
      [9.2, -10.5],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '水埠廊望箸泾穿宅',
    '对景',
    [-1.8, 2.2, -2.5],
    [-6.8, 2.2, -12.5],
    '立于私家水埠水阁俯望箸泾河穿宅北流，画舫翠竹倒映其中。',
  );
  b.addSightline(
    '玉燕堂门洞透水院',
    '框景',
    [3.8, 1.65, 2.5],
    [-6.8, 2.2, -1.5],
    '自玉燕堂西廊透过粉墙拱洞窥见箸泾内河画舫与河埠石拱桥。',
  );
  b.addSightline(
    '瓜棚水亭南望玉燕堂',
    '借景',
    [9.2, 2.4, -10.5],
    [7.5, 3.0, 2.5],
    '自后花园瓜棚水亭南望，方塘水影连缀明代玉燕堂重檐屋脊。',
  );

  d.mergeViewpoints(b, [
    {
      name: '水洞拱门望画舟',
      subtitle: '船自家中过框景',
      description: '自南门/拱桥岸畔望向箸泾内河穿屋水道，画舫翠竹与水埠相映成诗。',
      poeticQuote: '碧水穿深院，轻舟过画墙。',
      cameraPos: [0, 1.65, 20.5],
      lookAt: [-4.5, 2.2, -2.5],
      mode: 'framing',
    },
    {
      name: '玉燕堂古柱仪景',
      subtitle: '明代官宅与内河对望',
      description: '自东侧廊前望向玉燕堂明构大厅与西侧箸泾私家船埠水院。',
      poeticQuote: '明柱历沧桑，玉燕绕画梁。',
      cameraPos: [12.5, 3.2, 8.2],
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
 * 北端锄经花厅、东壁迎月半亭与湖石小峰、南侧锄经砖雕门楼、微型石曲桥
 */
function buildShijiantangChujingyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('sjtcjy', 18, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Compact pocket pool
  b.paintEllipseWorld(-0.5, 1.5, 4.6, 3.9, 'water', 0.13, 1.8);
  b.paintEllipseWorld(7.8, -3.5, 2.6, 2.6, 'mound', 0.1, 2.2);
  b.paintEllipseWorld(-7.8, -6.5, 3.8, 3.4, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(7.2, 7.2, 3.6, 3.2, 'moss', 0.08, 1.7);
  b.paintEllipseWorld(-7.2, 7.2, 3.4, 3.0, 'moss', 0.08, 2.3);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('锄经园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // North 锄经花厅
  b.add('study', -0.5, -8.2, {
    name: d.structName(0, '锄经花厅'),
    plaqueText: '锄经园',
    rotation: 0,
    scale: 0.86,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '园北核心赏景花厅，一室之内尽揽240㎡微缩山水桥亭。'),
  });
  // East wall 迎月半亭
  b.add('pavilion_half', 8.2, 1.5, {
    name: d.structName(1, '迎月半亭'),
    plaqueText: '迎月',
    rotation: -90,
    scale: 0.84,
    architecturalNote: d.structDesc(1, '巧嵌东墙拐角，以半体建筑借粉墙虚构完整亭韵。'),
  });
  // West short corridor
  b.add('corridor_straight', -8.8, -1.2, {
    name: '西壁漏窗短廊',
    rotation: 90,
    scale: 0.88,
  });
  // Miniature stone zig-zag bridge
  b.add('bridge_zigzag', -0.5, 1.5, {
    name: d.structName(2, '微缩石曲桥'),
    rotation: 18,
    scale: 0.76,
    architecturalNote: '石桥跨方寸清池仅数步之遥，曲折视线放大三倍纵深。',
  });

  // East wall Taihu micro-rockery
  b.add('rock_taihu_peak', 7.8, -3.8, {
    name: '东壁湖石峭峰',
    yOffset: 0.4,
    scale: 0.92,
    rockeryType: '太湖石',
  });
  b.add('rock_cave', 4.8, -2.8, {
    name: '袖珍石洞',
    scale: 0.82,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -4.5, 4.8, { name: '池畔点石', scale: 0.8 });

  // Restrained micro-garden botanicals (蜡梅、凤尾竹、紫薇、桂花、枫、松)
  addSeasonalComplements(b, [
    ['lotus_pond', -2.0, 0.5, '微池荷叶', 0.76],
    ['lotus_pond', 1.4, 2.5, '池心游鱼', 0.74],
    ['tree_plum', 5.2, 6.5, '临池老蜡梅', 0.92],
    ['bamboo_grove', -8.8, -7.8, '凤尾竹', 0.95],
    ['tree_osmanthus', -6.8, 7.8, '庭隅老桂', 0.92],
    ['tree_maple', 8.5, -8.5, '北墙红枫', 0.92],
    ['plant_banana', 4.5, -8.8, '轩侧芭蕉', 0.9],
    ['tree_pine', 9.2, 7.8, '角隅罗汉松', 0.9],
  ]);

  b.add('lantern_stone', 2.4, 7.2, { scale: 0.76 });
  b.add('stone_table', -5.2, -5.8, { scale: 0.76 });

  b.tourPath = [
    [0, 10.2],
    [-4.5, 7.2],
    [-6.8, -1.2],
    [-0.5, 1.5],
    [5.8, 1.5],
    [-0.5, -5.5],
  ];
  b.paintPath(
    [
      [0, 10.2],
      [-6.5, 5.2],
      [-6.5, -4.5],
      [-0.5, -5.5],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '砖雕门楼窥锄经全园',
    '框景',
    [0, 1.65, 14.5],
    [-0.5, 2.2, -6.5],
    '自南门“锄经园”砖雕门洞北望，微池曲桥、东壁半亭与锄经花厅尽收一框。',
  );
  b.addSightline(
    '锄经花厅南望曲桥',
    '对景',
    [-0.5, 2.1, -6.2],
    [6.5, 2.2, 1.5],
    '自锄经花厅长窗南眺石曲桥、湖石峰与迎月半亭，寸土生奇。',
  );
  b.addSightline(
    '西廊跨池望半亭',
    '漏景',
    [-7.2, 1.9, -1.2],
    [8.2, 2.2, 1.5],
    '穿行西壁短廊透过花窗跨池望东壁迎月半亭与白润湖石。',
  );

  d.mergeViewpoints(b, [
    {
      name: '砖雕门楼窥全园',
      subtitle: '门洞框景 · 袖珍七要素',
      description: '站在“锄经园”精雕门洞前向内望去，小池曲桥、湖石半亭与花厅尽收一框。',
      poeticQuote: '一门藏世界，寸土见江南。',
      cameraPos: [0, 1.65, 14.8],
      lookAt: [0, 2.0, -3.5],
      mode: 'framing',
    },
    {
      name: '锄经花厅俯微景',
      subtitle: '厅轩南望全景',
      description: '自锄经花厅敞轩前南望石曲桥、迎月半亭与老蜡梅。',
      poeticQuote: '带经锄月色，方寸涵烟霞。',
      cameraPos: [-1.2, 2.3, -5.5],
      lookAt: [1.5, 1.8, 3.2],
      mode: 'viewpoint',
    },
    {
      name: '迎月半亭贴石望',
      subtitle: '高隅俯览微园',
      description: '自东南高处斜瞰迎月半亭、微缩曲桥与锄经花厅。',
      poeticQuote: '半亭依粉壁，瘦石拂寒梅。',
      cameraPos: [10.2, 5.2, 8.8],
      lookAt: [-1.2, 1.8, -1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 16. 耕乐堂 (Gengle Tang)
 * 同里明代处士朱祥故居：东侧耕乐堂正厅（courtyard_hall）+ 西侧后园荷池、鸳鸯厅、环秀阁、墨香阁、古松轩
 */
function buildGengleTang(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('glt', 26, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Rear garden lotus pond on west-center
  b.paintEllipseWorld(-4.5, 0.2, 8.6, 6.8, 'water', 0.14, 2.3);
  // Taihu hill mound on south-east bank of lotus pond
  b.paintEllipseWorld(1.8, 6.2, 3.8, 3.4, 'mound', 0.13, 1.5);
  b.paintEllipseWorld(-13.5, -12.5, 5.2, 4.5, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(13.5, 12.5, 4.8, 4.5, 'moss', 0.08, 1.9);

  b.addPerimeterWalls({
    moonGateOn: 'east',
    moonGatePlaque: d.gatePlaque('耕乐堂'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // East Front Mansion Axis: 耕乐堂正厅
  b.add('hall_main', 11.2, 5.5, {
    name: d.structName(0, '耕乐堂正厅'),
    plaqueText: '耕乐堂',
    rotation: -90,
    scale: 1.08,
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '明代三进古朴厅堂，木柱沉厚，与西侧后园相通。'),
  });
  b.add('hall_main', 11.2, -7.8, {
    name: '前宅内轩',
    plaqueText: '耕读传家',
    rotation: -90,
    scale: 0.94,
    visualVariant: 'courtyard_hall',
  });
  // Dividing wall + moon gate separating East Mansion & West Garden
  b.add('wall_lattice', 5.2, -8.2, { rotation: 90, latticePattern: 'begonia' });
  b.add('gate_moon', 5.2, -0.5, { name: '耕乐后园门', plaqueText: '耕乐', rotation: 90 });
  b.add('wall_lattice', 5.2, 7.5, { rotation: 90, latticePattern: 'ice_crack' });

  // West Rear Garden: 鸳鸯厅 (north) + 环秀阁 (SW) + 墨香阁 (NW) + 古松轩 (south)
  b.add('hall_mandarin', -4.5, -12.5, {
    name: d.structName(1, '鸳鸯厅'),
    plaqueText: '鸳鸯厅',
    rotation: 0,
    scale: 1.04,
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: d.structDesc(1, '南北两背脊双面花厅，南赏荷池假山、北览幽篁静院。'),
  });
  b.add('tower', -13.2, 9.5, {
    name: d.structName(2, '环秀阁'),
    plaqueText: '环秀阁',
    rotation: 45,
    scale: 1.02,
    architecturalNote: d.structDesc(2, '池畔二层木阁，登阁尽收同里黛瓦水乡天际线。'),
  });
  b.add('tower', -13.2, -8.5, {
    name: '墨香阁',
    plaqueText: d.plaque(1, '墨香阁'),
    rotation: 125,
    scale: 0.94,
  });
  b.add('study', -2.5, 12.2, {
    name: d.structName(3, '古松轩'),
    plaqueText: '古松轩',
    rotation: 180,
    scale: 0.96,
    architecturalNote: d.structDesc(3, '临水贴石书斋，轩前老松苍翠如墨。'),
  });
  b.add('bridge_arch', -4.5, 0.5, {
    name: '荷池青石桥',
    rotation: 90,
    scale: 0.94,
  });

  // Taihu cliff & peaks
  b.add('rock_cave', 1.8, 6.2, {
    name: '耕乐太湖石崖',
    yOffset: 0.45,
    scale: 1.15,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -12.5, 1.2, {
    name: '池西孤峰',
    scale: 1.12,
    rockeryType: '太湖石',
  });

  // Signature Flora: Ancient Pine, Lotus, Wax Plum, Wisteria, Osmanthus, Maple
  b.addFromDossierFlora(
    [
      [-9.5, 13.5],
      [-14.8, -14.2],
      [14.2, 13.8],
      [14.2, -14.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -7.2, -1.5, '西池红莲', 1.16],
    ['lotus_pond', -1.2, 2.2, '东湾芙蕖', 1.12],
    ['tree_pine', -5.8, 9.8, '古松轩百年老松', 1.3],
    ['tree_plum', 1.5, -11.5, '池北老蜡梅', 1.12],
    ['tree_osmanthus', -9.2, -14.2, '后园老桂', 1.15],
    ['tree_maple', -14.8, 4.5, '环秀阁霜枫', 1.15],
    ['tree_magnolia', 1.8, -3.5, '古紫藤', 1.1],
    ['bamboo_grove', -15.5, -2.5, '墨香修竹', 1.18],
  ]);

  b.add('lantern_stone', 2.5, 1.2);
  b.add('lantern_stone', -8.2, -4.5);
  b.add('stone_table', 1.5, 11.8);

  b.tourPath = [
    [16.5, 0],
    [11.2, 2.5],
    [5.2, -0.5],
    [1.2, -1.5],
    [-4.5, 0.5],
    [-4.5, -9.2],
    [-11.5, -6.5],
    [-11.5, 7.5],
    [-2.5, 10.2],
  ];
  b.paintPath(
    [
      [16.5, 0],
      [5.2, -0.5],
      [-4.5, -8.5],
      [-11.5, 7.5],
      [-2.5, 10.2],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '鸳鸯厅南窗望荷池松轩',
    '对景',
    [-4.5, 2.2, -9.8],
    [-2.5, 2.4, 12.2],
    '自鸳鸯厅南向长窗隔荷池石桥望向古松轩与百年苍松。',
  );
  b.addSightline(
    '后园月门框荷池双阁',
    '框景',
    [8.2, 1.65, -0.5],
    [-13.2, 3.6, 4.5],
    '透过正厅西侧月洞门框取西园荷池、墨香阁与环秀阁。',
  );
  b.addSightline(
    '环秀阁俯览全园池阁',
    '借景',
    [-13.2, 4.8, 9.5],
    [-4.5, 2.6, -12.5],
    '登二层环秀阁凭栏俯瞰荷池碧波、鸳鸯厅飞檐与耕乐堂屋宇。',
  );

  d.mergeViewpoints(b, [
    {
      name: '鸳鸯厅窗观荷池',
      subtitle: '月洞门框双阁荷影',
      description: '自耕乐堂西侧月洞门框取西园荷池石桥、环秀阁与古松苍影。',
      poeticQuote: '一轩分两界，满窗荷气清。',
      cameraPos: [8.4, 1.65, -0.5],
      lookAt: [-8.5, 2.5, 2.0],
      mode: 'framing',
    },
    {
      name: '环秀阁俯古镇园',
      subtitle: '登阁揽胜',
      description: '自西南环秀阁高处俯瞰全园荷池、鸳鸯厅、墨香阁与古松轩。',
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
      cameraPos: [-3.2, 2.5, 9.5],
      lookAt: [-5.5, 2.4, -7.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 17. 陶氏花园 (Taoshi Huayuan)
 * 阊门内盛家浜免费文旅雅园：南宅正厅 + 北园曲池、陶氏花厅、东岸滨池水榭、西壁云石半亭与曲廊
 */
function buildTaoshiHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tshy', 22, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Curved pool in North Garden
  b.paintEllipseWorld(0.5, -1.8, 6.8, 5.2, 'water', 0.16, 2.1);
  b.paintEllipseWorld(9.5, 3.2, 3.4, 3.2, 'mound', 0.12, 1.5);
  b.paintEllipseWorld(-10.5, -9.8, 4.5, 4.2, 'moss', 0.08, 1.2);
  b.paintEllipseWorld(10.5, -10.5, 4.2, 4.0, 'moss', 0.08, 1.7);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('陶然居'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South Mansion Hall + Dividing Wall with Moon Gate
  b.add('hall_main', 0, 11.2, {
    name: '盛家浜前宅正厅',
    plaqueText: '盛浜旧庐',
    rotation: 180,
    scale: 0.98,
    visualVariant: 'courtyard_hall',
  });
  b.add('wall_lattice', -6.8, 5.8, { rotation: 0, latticePattern: 'begonia', scale: 0.94 });
  b.add('gate_moon', 0, 5.8, { name: '陶园入园月门', plaqueText: '陶然', rotation: 0, scale: 0.96 });
  b.add('wall_lattice', 6.8, 5.8, { rotation: 0, latticePattern: 'ice_crack', scale: 0.94 });

  // North Garden: 陶氏花厅 + 滨池水榭 + 云石半亭与曲廊
  b.add('hall_main', 0, -11.2, {
    name: d.structName(0, '陶氏花厅'),
    plaqueText: d.plaque(0, '陶然居'),
    rotation: 0,
    scale: 1.02,
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '面南临曲池，落地冰纹格扇木窗。'),
  });
  b.add('waterside_lounge', 9.2, -2.5, {
    name: d.structName(1, '滨池水榭'),
    plaqueText: '滨池水榭',
    rotation: -90,
    scale: 0.94,
    architecturalNote: d.structDesc(1, '探出曲池东岸，三面环水美人靠。'),
  });
  b.add('pavilion_half', -9.8, -4.5, {
    name: d.structName(2, '云石半亭'),
    plaqueText: '云石亭',
    rotation: 90,
    scale: 0.88,
  });
  b.add('corridor_straight', -10.5, 1.2, {
    name: '清音曲廊',
    plaqueText: d.plaque(1, '清音廊'),
    rotation: 90,
    scale: 1.02,
  });
  b.add('stepping_stones', 0.5, -1.8, {
    name: '曲池青石汀步',
    rotation: 12,
    scale: 0.9,
  });

  // SE Taihu Rockery
  b.add('rock_cave', 9.5, 3.2, {
    name: '东南太湖石假山',
    yOffset: 0.45,
    scale: 1.05,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -5.2, -5.8, {
    name: '花厅湖石峰',
    scale: 1.02,
    rockeryType: '太湖石',
  });

  // Flora: Osmanthus, Magnolia, Bamboo, Maple, Wisteria, Lotus
  b.addFromDossierFlora(
    [
      [11.8, -10.5],
      [-11.8, 11.2],
      [11.8, 11.2],
      [-11.8, -11.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -1.8, -2.2, '曲池睡莲', 1.02],
    ['lotus_pond', 3.2, -1.2, '池心锦鲤', 0.98],
    ['tree_osmanthus', 6.5, -11.5, '百年金桂', 1.15],
    ['tree_magnolia', -6.5, -11.5, '古白玉兰', 1.12],
    ['bamboo_grove', -12.5, -8.5, '清音翠竹', 1.15],
    ['tree_maple', 12.2, -6.8, '池北红枫', 1.12],
    ['tree_plum', 4.8, 2.8, '石畔红梅', 1.05],
    ['plant_banana', -5.5, 2.5, '芭蕉', 1.0],
  ]);

  b.add('lantern_stone', -3.2, -7.8);
  b.add('lantern_stone', 3.2, -7.8);
  b.add('stone_table', -7.2, -8.5);

  b.tourPath = [
    [0, 14.5],
    [0, 5.8],
    [-8.5, 1.2],
    [-8.5, -4.5],
    [-3.5, -8.2],
    [0.5, -1.8],
    [7.2, -2.5],
  ];
  b.paintPath(
    [
      [0, 14.5],
      [0, 5.8],
      [-8.5, 1.2],
      [0, -8.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '月洞门框陶氏花厅',
    '框景',
    [0, 1.65, 8.8],
    [0, 2.4, -11.2],
    '穿过内院月洞门，曲池汀步与陶氏花厅飞檐顺中轴入画。',
  );
  b.addSightline(
    '陶氏花厅望东南石峰',
    '对景',
    [0, 2.2, -8.8],
    [9.5, 2.8, 3.2],
    '自陶氏花厅前廊南望曲池、滨池水榭与东南太湖石山。',
  );
  b.addSightline(
    '清音曲廊望滨池水榭',
    '漏景',
    [-8.8, 1.9, -2.5],
    [9.2, 2.2, -2.5],
    '自西墙清音曲廊与云石半亭跨池东望滨池水榭。',
  );

  d.mergeViewpoints(b, [
    {
      name: '清音漏窗窥水榭',
      subtitle: '入园月门框取曲池花厅',
      description: '立于内院月洞门前北望，曲池、汀步、滨池水榭与陶氏花厅凝为水墨画幅。',
      poeticQuote: '窗透清风处，亭涵碧水深。',
      cameraPos: [0, 1.65, 9.2],
      lookAt: [0.5, 2.2, -6.5],
      mode: 'framing',
    },
    {
      name: '花厅月台俯曲池',
      subtitle: '主花厅平眺水榭假山',
      description: '自陶氏花厅前廊俯览曲池水波、东南太湖石假山与云石半亭。',
      poeticQuote: '陶然忘俗累，池畔老梅香。',
      cameraPos: [-0.8, 2.5, -8.2],
      lookAt: [3.5, 2.0, 1.5],
      mode: 'viewpoint',
    },
    {
      name: '水榭栏畔观竹石',
      subtitle: '东岸水榭俯瞰全园',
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
 * 北立雷氏青砖洋楼（courtyard_hall）、西侧本草花厅、东南太湖石假山沁芳亭、本草药圃曲池
 */
function buildLeishiBieshu(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('lsbs', 22, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Curved medicinal-herb garden pond in South-Center
  b.paintEllipseWorld(0.5, 2.5, 6.8, 5.2, 'water', 0.15, 2.6);
  // SE Taihu rockery mound for 沁芳亭
  b.paintEllipseWorld(9.2, 7.5, 3.6, 3.4, 'mound', 0.13, 1.8);
  // Medicinal herb moss/planting court in SW & NW
  b.paintEllipseWorld(-9.5, 8.5, 4.8, 4.5, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(-9.5, -9.5, 4.2, 3.8, 'moss', 0.08, 1.9);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('诵芬堂'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // North 雷氏青砖洋楼
  b.add('tower', 0, -10.2, {
    name: d.structName(0, '雷氏青砖洋楼'),
    plaqueText: d.plaque(0, '诵芬堂'),
    rotation: 0,
    scale: 1.06,
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '二层清水青砖西洋拱券柱廊别墅，庙堂巷民国风华代表。'),
  });
  // West 本草花厅
  b.add('study', -10.2, 0.5, {
    name: d.structName(1, '本草花厅'),
    plaqueText: d.plaque(1, '沁芳轩'),
    rotation: 90,
    scale: 0.96,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: d.structDesc(1, '位处洋楼西侧，木构轻巧面池，赏芍药本草佳所。'),
  });
  // SE 沁芳亭 on Taihu hill
  b.add('pavilion_hex', 9.2, 7.5, {
    name: d.structName(2, '沁芳亭'),
    plaqueText: '沁芳亭',
    yOffset: 0.85,
    rotation: -45,
    scale: 0.92,
    architecturalNote: d.structDesc(2, '耸立东南太湖石假山之巅，与洋楼红瓦隔水相呼应。'),
  });
  b.add('corridor_straight', 11.8, -3.5, {
    name: '东垣游廊',
    rotation: 90,
    scale: 1.02,
  });
  b.add('bridge_arch', 0.5, 2.8, {
    name: '药圃青石桥',
    rotation: 12,
    scale: 0.88,
  });

  // SE Taihu rockery
  b.add('rock_cave', 8.8, 2.2, {
    name: '东南太湖石崖',
    yOffset: 0.35,
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -5.8, -5.2, {
    name: '本草峰石',
    scale: 1.02,
    rockeryType: '太湖石',
  });

  // Medicinal-herb garden flora (芍药、白玉兰、广玉兰、蜡梅、金桂、翠竹、芭蕉、荷莲)
  b.addFromDossierFlora(
    [
      [-11.8, -10.5],
      [11.8, -11.2],
      [-11.8, 11.5],
      [12.2, 11.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -1.8, 2.2, '本草池莲', 1.02],
    ['lotus_pond', 3.2, 3.2, '清池浮叶', 0.98],
    ['tree_magnolia', -6.8, -8.5, '百年广玉兰', 1.18],
    ['tree_osmanthus', 6.8, -8.5, '门前老金桂', 1.15],
    ['tree_plum', -7.2, 8.8, '寒芳蜡梅', 1.08],
    ['tree_maple', 11.8, 2.2, '药圃红枫', 1.1],
    ['bamboo_grove', -12.8, -4.5, '西壁修竹', 1.12],
    ['plant_banana', -4.5, 9.8, '芍药芭蕉圃', 1.05],
  ]);

  b.add('lantern_stone', -3.2, -5.5);
  b.add('lantern_stone', 3.2, -5.5);
  b.add('stone_table', -8.5, 7.8);

  b.tourPath = [
    [0, 14.2],
    [-4.5, 9.2],
    [-7.8, 0.5],
    [0.5, 2.8],
    [9.2, 7.5],
    [8.8, -2.5],
    [0, -6.8],
  ];
  b.paintPath(
    [
      [0, 14.2],
      [-7.2, 7.5],
      [-7.2, -5.2],
      [0, -6.8],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '南门月洞框雷氏洋楼',
    '框景',
    [0, 1.65, 18.8],
    [0, 3.4, -10.2],
    '自南门月洞望入，药圃石桥与北侧雷氏青砖拱券洋楼端严入框。',
  );
  b.addSightline(
    '沁芳亭仰观柱廊',
    '对景',
    [9.2, 3.2, 7.5],
    [0, 3.8, -10.2],
    '自东南太湖石山沁芳亭西北望雷氏洋楼与玉兰古木，中西合璧。',
  );
  b.addSightline(
    '本草花厅望曲池假山',
    '借景',
    [-8.2, 2.2, 0.5],
    [9.2, 3.0, 7.5],
    '自西侧本草花厅东望清池石桥与沁芳假山亭。',
  );

  d.mergeViewpoints(b, [
    {
      name: '拱券长廊框苏园',
      subtitle: '南门圆洞框别墅池亭',
      description: '立于庙堂巷南墙月洞门外，药圃曲池、石桥与雷氏青砖洋楼层叠入框。',
      poeticQuote: '西廊收画影，药香满苏园。',
      cameraPos: [0, 1.65, 19.2],
      lookAt: [0, 3.2, -6.5],
      mode: 'framing',
    },
    {
      name: '沁芳亭仰观柱廊',
      subtitle: '东南山亭中西对景',
      description: '自东南假山沁芳亭仰望雷氏青砖拱券洋楼与玉兰古木。',
      poeticQuote: '红瓦映玉兰，亭角拂清风。',
      cameraPos: [11.2, 5.5, 9.8],
      lookAt: [-1.5, 3.2, -5.5],
      mode: 'viewpoint',
    },
    {
      name: '本草花厅观池影',
      subtitle: '西轩平眺药圃',
      description: '自西侧本草花厅廊下观池水石桥与沁芳亭倒影。',
      poeticQuote: '一池映花木，百草自芳馨。',
      cameraPos: [-7.5, 2.4, 2.2],
      lookAt: [5.5, 2.0, 3.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 19. 墨园 (Mo Yuan)
 * 姑苏城北文房水墨微园（gridSize: 20）：
 * 方形墨砚池（西北低洗砚石汀步）、北侧润墨轩、东南太湖石笔架三峰与笔山亭、西侧洗砚水阁、东墙竹影宣纸壁
 */
function buildMoYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('moy', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Square inkstone pond in center
  b.fillRect(7, 7, 13, 12, 'water');
  // SE mound for 笔架三峰 & 笔山亭
  b.paintEllipseWorld(8.2, 7.2, 3.0, 2.8, 'mound', 0.1, 1.7);
  b.paintEllipseWorld(10.5, -3.5, 2.4, 5.5, 'moss', 0.06, 1.2);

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
    rotation: 0,
    scale: 0.98,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '坐北朝南三间书画轩，南望端溪砚池与太湖石笔架三峰。'),
  });
  // SE 笔山亭
  b.add('pavilion_square', 8.2, 7.2, {
    name: d.structName(1, '笔山亭'),
    plaqueText: '笔山亭',
    yOffset: 0.72,
    rotation: -45,
    scale: 0.88,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '倚太湖石笔架主峰而立，如朱印落款于水墨画角。'),
  });
  // West 洗砚水阁
  b.add('waterside_lounge', -9.2, 1.2, {
    name: d.structName(2, '洗砚水阁'),
    plaqueText: '洗砚水阁',
    rotation: 90,
    scale: 0.92,
    architecturalNote: d.structDesc(2, '探身砚池西岸，东望粉墙墨竹宣纸画壁。'),
  });
  b.add('corridor_straight', -10.2, -5.8, {
    name: '墨竹西廊',
    rotation: 90,
    scale: 0.92,
  });
  // Low 洗砚石 steps at edge of inkstone pond
  b.add('stepping_stones', -2.5, -1.5, {
    name: '洗砚石汀步',
    rotation: 15,
    scale: 0.9,
  });

  // Three-peak Taihu Brush-Rest (笔架三峰) along SE/East of inkstone pond
  b.add('rock_taihu_peak', 5.2, 2.2, {
    name: '笔架山·中峰',
    scale: 1.15,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 7.8, 0.2, {
    name: '笔架山·东峰',
    scale: 0.95,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 3.5, 5.2, {
    name: '笔架山·西峰',
    scale: 0.92,
    rockeryType: '太湖石',
  });

  // Ink-wash botany: Purple/Slender Bamboo on east white wall, Green Plum, Pine, Banana, Maple
  b.addFromDossierFlora(
    [
      [10.8, -1.5],
      [-10.2, -10.5],
      [10.5, -9.8],
      [-10.5, 9.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 0.2, 0.8, '砚池清涟', 0.92],
    ['lotus_pond', -1.8, 2.8, '墨池游鱼', 0.88],
    ['bamboo_grove', 11.2, -4.5, '宣纸粉墙墨竹', 1.18],
    ['bamboo_grove', 11.2, 3.2, '东墙修竹', 1.12],
    ['plant_banana', 9.2, -7.8, '怀素芭蕉', 1.02],
    ['tree_plum', -5.8, -9.8, '绿萼老梅', 1.05],
    ['tree_pine', 5.5, -10.5, '古罗汉松', 1.12],
    ['tree_maple', -5.5, 9.5, '南庭鸡爪槭', 1.04],
    ['tree_osmanthus', 4.5, 10.2, '园角老桂', 1.02],
  ]);

  b.add('lantern_stone', -3.2, -6.2, { scale: 0.85 });
  b.add('lantern_stone', 3.2, -6.2, { scale: 0.85 });
  b.add('stone_table', -6.8, 7.8, { scale: 0.88 });

  b.tourPath = [
    [0, 12.2],
    [-4.8, 8.2],
    [-7.2, 1.2],
    [-2.5, -1.5],
    [0, -6.8],
    [6.5, -6.2],
    [8.2, 7.2],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [-6.8, 7.2],
      [-6.8, -6.5],
      [0, -6.8],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '润墨窗收笔架三峰',
    '对景',
    [0, 2.2, -7.2],
    [5.2, 2.6, 2.2],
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
    [-7.5, 2.1, 1.2],
    [11.2, 2.6, -1.5],
    '自洗砚水阁东望粉墙上的芭蕉墨竹剪影与池面倒影。',
  );

  d.mergeViewpoints(b, [
    {
      name: '润墨窗收笔架峰',
      subtitle: '南门框水墨方砚',
      description: '立于南墙月洞门外向北望去，端溪砚池、太湖石笔架三峰与润墨轩入画。',
      poeticQuote: '池作端溪砚，石为太湖毫。',
      cameraPos: [0, 1.65, 17.2],
      lookAt: [1.0, 2.2, -3.5],
      mode: 'framing',
    },
    {
      name: '洗砚水阁观竹壁',
      subtitle: '水墨剪影对望',
      description: '自洗砚水阁东望粉墙墨竹、芭蕉与东南笔架三峰倒影。',
      poeticQuote: '粉墙宣纸白，竹影墨痕新。',
      cameraPos: [-6.8, 2.3, 1.5],
      lookAt: [6.5, 2.2, -1.0],
      mode: 'viewpoint',
    },
    {
      name: '笔山亭角揽全园',
      subtitle: '印章角俯览',
      description: '自东南笔山亭高处俯瞰全园水墨色调、砚池与润墨轩。',
      poeticQuote: '亭小如朱印，款落墨池隅。',
      cameraPos: [10.5, 5.8, 9.2],
      lookAt: [-1.5, 1.8, -2.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 20. 顾氏花园 (Gushi Huayuan)
 * 申庄前4号清代巷陌宅园（gridSize: 20）：
 * 南侧顾氏正厅、北园L形小曲池、东北太湖石与申庄清韵亭、西墙贴墙曲廊
 */
function buildGushiHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('gshy', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // L-shaped small pond in East/NE & Center-East of rear garden
  b.fillRect(5, 10, 10, 15, 'water');
  b.fillRect(8, 7, 11, 12, 'water');
  b.paintEllipseWorld(9.2, -8.5, 2.8, 2.8, 'mound', 0.1, 1.8);
  b.paintEllipseWorld(-9.5, -8.5, 3.2, 3.0, 'moss', 0.08, 1.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('传经堂'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South 顾氏正厅 + dividing lattice wall & moon gate
  b.add('hall_main', 0, 10.2, {
    name: d.structName(0, '顾氏正厅·花厅'),
    plaqueText: '传经堂',
    rotation: 180,
    scale: 0.98,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
  });
  b.add('wall_lattice', -6.8, 5.2, { rotation: 0, latticePattern: 'swastika', scale: 0.92 });
  b.add('gate_moon', -0.5, 5.2, { name: '申庄砖雕门楼', plaqueText: '清音', rotation: 0, scale: 0.94 });
  b.add('wall_lattice', 6.5, 5.2, { rotation: 0, latticePattern: 'ice_crack', scale: 0.92 });

  // North Garden: 清音小筑 (study), NE 申庄清韵亭, West Wall Corridor
  b.add('study', -2.8, -10.2, {
    name: '清音小筑花厅',
    plaqueText: d.plaque(1, '清音小筑'),
    rotation: 0,
    scale: 0.92,
  });
  b.add('pavilion_hex', 9.2, -8.5, {
    name: d.structName(1, '申庄清韵亭'),
    plaqueText: '清韵亭',
    yOffset: 0.72,
    rotation: -45,
    scale: 0.88,
    architecturalNote: d.structDesc(1, '立于东北湖石小丘之上，轻巧飞檐伸出花木丛间。'),
  });
  b.add('corridor_straight', -10.2, -2.5, {
    name: d.structName(2, '贴墙曲廊'),
    rotation: 90,
    scale: 1.05,
    latticePattern: 'ice_crack',
  });
  b.add('stepping_stones', 4.5, -1.5, {
    name: 'L池青石汀步',
    rotation: 22,
    scale: 0.86,
  });

  // NE Taihu rockery
  b.add('rock_taihu_peak', 8.8, -4.2, {
    name: '东北太湖石立峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -1.5, -3.8, { name: '庭前湖石', scale: 0.9 });
  b.add('rock_cave', 3.5, -9.8, { name: '北壁石洞', scale: 0.92, rockeryType: '太湖石' });

  // Flora: Osmanthus, Begonia/Plum, Bamboo, Maple, Banana
  b.addFromDossierFlora(
    [
      [-10.5, -10.5],
      [10.8, 10.5],
      [-10.5, 10.5],
      [4.2, -11.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 3.2, -2.5, 'L池夏莲', 0.92],
    ['lotus_pond', 0.5, 0.2, '曲池锦鲤', 0.88],
    ['tree_osmanthus', -6.8, -5.8, '百年丹桂', 1.12],
    ['tree_plum', 10.8, 2.2, '庭院海棠蜡梅', 1.04],
    ['bamboo_grove', -11.5, -6.8, '西廊翠竹', 1.12],
    ['tree_maple', 11.2, -11.5, '东北鸡爪槭', 1.05],
    ['plant_banana', -6.2, 10.8, '正厅芭蕉', 0.98],
    ['tree_pine', 6.5, 11.2, '前院罗汉松', 1.05],
  ]);

  b.add('lantern_stone', -3.5, 2.2, { scale: 0.85 });
  b.add('lantern_stone', 2.2, -5.5, { scale: 0.85 });
  b.add('stone_table', -6.5, -9.2, { scale: 0.85 });

  b.tourPath = [
    [0, 12.2],
    [-0.5, 5.2],
    [-7.8, 2.2],
    [-8.5, -3.5],
    [-2.8, -7.2],
    [4.5, -1.5],
    [9.2, -8.5],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [-0.5, 5.2],
      [-8.5, -2.5],
      [-2.8, -7.5],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '门楼月洞框清韵亭',
    '框景',
    [-0.5, 1.65, 8.2],
    [9.2, 2.8, -8.5],
    '透过申庄砖雕月洞门北望，L形小池与东北申庄清韵亭尽入圆框。',
  );
  b.addSightline(
    '西廊跨池望湖峰',
    '漏景',
    [-8.5, 2.0, -2.5],
    [8.8, 2.6, -4.2],
    '沿西墙曲廊东望，老桂与太湖石立峰映入L池清波。',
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
      name: '半廊冰窗映六角亭',
      subtitle: '内院月洞门框景',
      description: '自申庄砖雕门洞望入，L形清池、太湖立峰与申庄清韵亭入框成画。',
      poeticQuote: '半廊收瘦石，一窗锁幽芳。',
      cameraPos: [-0.5, 1.65, 8.5],
      lookAt: [6.5, 2.4, -7.5],
      mode: 'framing',
    },
    {
      name: '花厅檐下赏庭池',
      subtitle: '西廊池石平眺',
      description: '自西墙曲廊前望L形小池、老桂与东北清韵亭，巷深隔喧。',
      poeticQuote: '静院桂香远，清池石影寒。',
      cameraPos: [-7.2, 2.4, 1.5],
      lookAt: [6.5, 2.2, -5.5],
      mode: 'viewpoint',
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
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 21. 双塔影园 (Shuangtaying Yuan)
 * 借景罗汉院北宋双塔之绝妙微园（gridSize: 20）：
 * 低矮/开敞北墙以完整引双塔倒影入园、规整低岸中心镜池、南岸面北映双轩、东岸凌波小亭、西壁定慧听风廊
 */
function buildShuangtayingYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('styy', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Regular calm mirror pond with low shores centered slightly north
  b.fillRect(5, 6, 12, 14, 'water');
  b.paintEllipseWorld(0, -11.5, 9.5, 1.8, 'moss', 0.05, 0.9);
  b.paintEllipseWorld(9.5, -2.5, 2.8, 2.8, 'mound', 0.1, 1.6);

  // Low northern wall framing the Twin Pagodas!
  placeBoundaryWallsWithLowNorth(b, {
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('双塔影园'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South 映双轩 facing North directly across the mirror pond toward Twin Pagodas
  b.add('hall_main', 0, 8.8, {
    name: d.structName(0, '映双轩'),
    plaqueText: d.plaque(1, '双笔涵青'),
    rotation: 0,
    scale: 1.0,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '坐南朝北，北面落地长窗洞开，坐轩同时仰望实塔、俯鉴池底双塔倒影。'),
  });
  // East 凌波小亭 on Taihu stone spit
  b.add('pavilion_hex', 9.5, -2.5, {
    name: d.structName(1, '凌波小亭'),
    plaqueText: '凌波亭',
    yOffset: 0.65,
    rotation: -90,
    scale: 0.9,
    architecturalNote: d.structDesc(1, '立于池东湖石矶头，侧角收摄双塔与水廊全景。'),
  });
  // West 定慧听风廊
  b.add('corridor_straight', -9.8, -1.5, {
    name: d.structName(2, '定慧听风廊'),
    plaqueText: '听风廊',
    rotation: 90,
    scale: 1.12,
    latticePattern: 'begonia',
  });
  b.add('stepping_stones', 0, 2.2, {
    name: '池南低岸汀步',
    rotation: 0,
    scale: 0.88,
  });

  // Low Taihu stone spits flanking east & west (never blocking central north vista)
  b.add('rock_taihu_peak', 8.5, 2.5, {
    name: '东矶太湖石峰',
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -7.2, -6.5, { name: '西岸低石', scale: 0.92 });
  b.add('rock_yellow_hill', 9.8, -7.2, { name: '东北压角石', scale: 0.94, rockeryType: '黄石' });

  // Flanking Bamboo & Low North Plum/Water Lilies (preserving clear sightline north!)
  addSeasonalComplements(b, [
    ['lotus_pond', -2.5, -1.8, '东池睡莲', 0.92],
    ['lotus_pond', 2.8, -3.2, '塔影浮莲', 0.9],
    ['bamboo_grove', -10.8, -7.8, '西垣夹景竹', 1.15],
    ['bamboo_grove', 10.8, 6.2, '东垣修竹', 1.12],
    ['tree_plum', -5.8, -10.2, '低干红梅', 0.95],
    ['tree_osmanthus', -8.8, 9.5, '南庭老金桂', 1.1],
    ['tree_magnolia', 8.8, 9.5, '南庭白玉兰', 1.08],
    ['tree_maple', -10.5, 4.5, '西廊红枫', 1.05],
    ['tree_pine', 5.8, -10.5, '东北矮松', 0.95],
  ]);

  b.add('lantern_stone', -3.2, 5.2, { scale: 0.85 });
  b.add('lantern_stone', 3.2, 5.2, { scale: 0.85 });
  b.add('stone_table', -6.8, 6.5, { scale: 0.85 });

  b.tourPath = [
    [0, 12.5],
    [-4.8, 8.8],
    [-7.8, 2.2],
    [-7.8, -4.5],
    [0, 2.2],
    [7.5, -2.5],
    [0, 5.8],
  ];
  b.paintPath(
    [
      [0, 12.5],
      [-7.2, 7.2],
      [-7.2, -5.5],
      [7.2, -5.5],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '映双轩北窗借宋代双塔',
    '借景',
    [0, 2.2, 5.8],
    [0, 5.8, -22.0],
    '自映双轩北窗越过平静镜池与低矮花墙，直收园外罗汉院双塔凌空剪影。',
  );
  b.addSightline(
    '听风廊跨池望凌波亭',
    '对景',
    [-7.8, 2.0, -1.5],
    [9.5, 2.4, -2.5],
    '自西侧定慧听风廊东望池面倒影与东岸凌波小亭。',
  );
  b.addSightline(
    '南门月洞框映双池影',
    '框景',
    [0, 1.65, 16.8],
    [0, 2.4, -4.5],
    '透过南墙满月门洞收摄映双轩、镜池与北向双塔天际线。',
  );

  d.mergeViewpoints(b, [
    {
      name: '映双轩窗框双塔',
      subtitle: '借景北向低墙双塔视轴',
      description: '立于映双轩北阶前，越过规整镜池与低矮北墙花窗望向罗汉院双塔方位。',
      poeticQuote: '双峰插云碧，双影落清池。',
      cameraPos: [0, 2.3, 5.2],
      lookAt: [0, 3.8, -14.5],
      mode: 'framing',
    },
    {
      name: '凌波亭侧赏池廊',
      subtitle: '东岸水亭西望',
      description: '立于东岸凌波小亭前，西侧定慧听风廊翠竹与水面波光柔美相融。',
      poeticQuote: '水定塔影静，竹深廊韵幽。',
      cameraPos: [7.5, 2.6, -2.5],
      lookAt: [-5.5, 2.0, 2.5],
      mode: 'viewpoint',
    },
    {
      name: '听风廊高览双塔园',
      subtitle: '西南高处俯瞰全园',
      description: '自西南高处俯瞰映双轩、规整镜池、低矮北垣与凌波小亭。',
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
 * 南侧詹氏明德厅、北园藏春花厅、西侧怡心半亭与曲廊、东隅黄石镶边清池、苔藓菖蒲庭院
 */
function buildZhanshiHuayuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zshy', 20, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // East clear pond edged with yellow stone
  b.paintEllipseWorld(5.5, -1.8, 5.2, 5.0, 'water', 0.12, 2.3);
  b.paintEllipseWorld(9.8, -7.8, 3.0, 3.0, 'mound', 0.12, 1.5);
  b.paintEllipseWorld(-7.5, -8.5, 4.5, 4.5, 'moss', 0.08, 1.1);
  b.paintEllipseWorld(-7.5, 1.5, 4.2, 4.0, 'moss', 0.08, 1.8);
  b.paintEllipseWorld(9.5, 9.5, 4.0, 3.5, 'moss', 0.08, 2.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('明德堂'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // South 詹氏明德厅 + dividing wall & moon gate
  b.add('hall_main', 0, 10.2, {
    name: d.structName(0, '詹氏明德厅'),
    plaqueText: '明德厅',
    rotation: 180,
    scale: 1.0,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '木构端庄厚实，体现徽苏商儒世家持重之风。'),
  });
  b.add('wall_lattice', -6.8, 5.2, { rotation: 0, latticePattern: 'begonia', scale: 0.92 });
  b.add('gate_moon', -0.5, 5.2, { name: '备弄圆洞园门', plaqueText: '藏春', rotation: 0, scale: 0.94 });
  b.add('wall_lattice', 6.5, 5.2, { rotation: 0, latticePattern: 'ice_crack', scale: 0.92 });

  // North Garden: 藏春花厅 + 西壁怡心半亭与曲廊
  b.add('study', -3.2, -10.2, {
    name: d.structName(1, '藏春花厅'),
    plaqueText: d.plaque(0, '藏春轩'),
    rotation: 0,
    scale: 0.94,
    architecturalNote: d.structDesc(1, '推窗即见黄石镶边清池与太湖奇峰。'),
  });
  b.add('pavilion_half', -9.8, -2.5, {
    name: d.structName(2, '怡心半亭'),
    plaqueText: d.plaque(1, '怡心亭'),
    rotation: 90,
    scale: 0.88,
  });
  b.add('corridor_straight', -10.2, -7.8, {
    name: '西墙漏窗曲廊',
    rotation: 90,
    scale: 0.92,
  });
  b.add('stepping_stones', 4.8, -1.5, {
    name: '清池青石汀步',
    rotation: -18,
    scale: 0.85,
  });

  // NE Yellow-stone base + Taihu peak hybrid rockery
  b.add('rock_yellow_hill', 9.8, -7.8, {
    name: '东北黄石崖基',
    yOffset: 0.45,
    scale: 1.05,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 8.5, 2.5, {
    name: '池南太湖立峰',
    scale: 1.04,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 1.8, -5.8, { name: '黄石驳岸石', scale: 0.94, rockeryType: '黄石' });

  // Moss & Calamus courtyard flora (罗汉松、玉簪、芭蕉、金桂、翠竹、红枫、梅)
  b.addFromDossierFlora(
    [
      [-10.5, 9.8],
      [10.5, 10.2],
      [-7.2, -10.8],
      [4.5, -10.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 3.5, -2.5, '清池菖蒲莲', 0.9],
    ['lotus_pond', 6.8, -0.5, '锦鲤微潭', 0.86],
    ['tree_pine', 6.5, -10.2, '百年罗汉松', 1.14],
    ['plant_banana', -6.8, 1.5, '深院芭蕉', 1.02],
    ['tree_osmanthus', -6.2, -5.8, '庭中老桂花', 1.1],
    ['bamboo_grove', -11.2, 2.2, '西壁修竹', 1.12],
    ['tree_maple', 11.2, -3.5, '东墙红枫', 1.06],
    ['tree_plum', 8.8, 4.5, '塘畔蜡梅', 1.02],
  ]);

  b.add('lantern_stone', -3.5, -5.5, { scale: 0.85 });
  b.add('stone_table', -3.2, -2.5, { scale: 0.86 });

  b.tourPath = [
    [0, 12.2],
    [-0.5, 5.2],
    [-6.5, 2.2],
    [-8.2, -2.5],
    [-3.2, -7.2],
    [1.8, -3.8],
    [4.8, -1.5],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [-0.5, 5.2],
      [-7.5, -2.5],
      [-3.2, -7.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '圆洞门透藏春池石',
    '框景',
    [-0.5, 1.65, 8.2],
    [7.5, 2.4, -5.8],
    '穿过深宅备弄圆洞门，黄石崖基与太湖奇峰、清池老松顿入框中。',
  );
  b.addSightline(
    '藏春花厅望黄石湖峰',
    '对景',
    [-2.5, 2.2, -7.8],
    [8.5, 2.5, 2.5],
    '自藏春花厅南眺黄石镶边清池与东南太湖立峰。',
  );
  b.addSightline(
    '怡心半亭观竹池',
    '漏景',
    [-8.2, 2.1, -2.5],
    [9.8, 2.8, -7.8],
    '倚西壁怡心半亭东望黄石假山与百年罗汉松。',
  );

  d.mergeViewpoints(b, [
    {
      name: '圆洞门透藏春景',
      subtitle: '备弄圆洞框藏春池',
      description: '立于备弄圆洞园门前北望，黄石湖峰、清池与百年罗汉松入框成画。',
      poeticQuote: '一洞穿深巷，满园藏好春。',
      cameraPos: [-0.5, 1.65, 8.5],
      lookAt: [5.5, 2.2, -4.5],
      mode: 'framing',
    },
    {
      name: '藏春花厅望叠石',
      subtitle: '花厅平眺黄石湖峰',
      description: '自藏春花厅前檐望向黄石崖基、清池汀步与太湖立峰。',
      poeticQuote: '黄石稳山脚，湖峰出云端。',
      cameraPos: [-3.2, 2.4, -7.5],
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
 * 东西双荷花池以小石拱桥相通、北侧梦墨堂与学圃堂、南侧桃花仙馆、西侧桃林与六如亭、东侧诗画碑廊
 */
function buildTangyinGuju(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tygj', 26, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Twin Ming-stone-edged Lotus Ponds (双荷花池)
  b.paintEllipseWorld(-5.8, 0.2, 4.6, 5.2, 'water', 0.12, 1.8);
  b.paintEllipseWorld(5.8, 0.2, 4.6, 5.2, 'water', 0.12, 2.9);
  // SW hill mound for 六如亭 in the Peach Blossom Grove
  b.paintEllipseWorld(-12.8, 8.5, 3.8, 3.8, 'mound', 0.14, 2.1);
  b.paintEllipseWorld(-13.2, -3.5, 3.4, 5.5, 'moss', 0.08, 1.3);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('桃花仙馆'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // North Scholar Halls: 梦墨堂 + 学圃堂
  b.add('hall_main', -4.5, -11.5, {
    name: d.structName(0, '梦墨堂'),
    plaqueText: d.plaque(0, '梦墨堂'),
    rotation: 0,
    scale: 1.06,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    architecturalNote: d.structDesc(0, '唐寅生前泼墨挥毫接待吴门好友之核心厅堂。'),
  });
  b.add('study', 7.8, -11.5, {
    name: d.structName(1, '学圃堂·蛱蝶斋'),
    plaqueText: '学圃堂',
    rotation: 0,
    scale: 0.98,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '重现唐寅旧斋名号，素雅格扇窗外即桃花翠竹。'),
  });

  // South 桃花仙馆 + SW 六如亭 + East 碑廊 + Center Dual-Pond Bridge
  b.add('waterside_lounge', 5.8, 11.2, {
    name: d.structName(2, '桃花仙馆'),
    plaqueText: d.plaque(1, '桃花仙馆'),
    rotation: 180,
    scale: 1.02,
    architecturalNote: d.structDesc(2, '滨临双荷花池南岸，重现“酒醒只在花前坐”遗韵。'),
  });
  b.add('pavilion_hex', -12.8, 8.5, {
    name: '六如亭',
    plaqueText: '六如亭',
    yOffset: 0.9,
    rotation: 45,
    scale: 0.94,
  });
  b.add('corridor_straight', 15.2, -1.5, {
    name: '吴门诗画碑廊',
    rotation: 90,
    scale: 1.2,
  });
  b.add('bridge_arch', 0, 0.2, {
    name: '双荷花池石桥',
    rotation: 0,
    scale: 0.96,
  });

  // Ming-style clean rockeries
  b.add('rock_yellow_hill', -13.2, 4.2, {
    name: '桃坞黄石坡',
    yOffset: 0.35,
    scale: 1.08,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 11.8, -5.8, {
    name: '学圃太湖立峰',
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -0.2, 6.2, { name: '池岸湖石', scale: 0.95 });

  // Peach Blossom Grove (tree_plum), Twin-Pond Lotus, Willows, Bamboo, Ginkgo/Maple
  b.addFromDossierFlora(
    [
      [-14.2, -12.5],
      [14.2, 12.2],
      [-5.2, 12.8],
      [14.5, -13.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -5.8, 0.2, '西荷花池', 1.2],
    ['lotus_pond', 5.8, 0.2, '东荷花池', 1.2],
    ['tree_plum', -13.8, -1.8, '桃花坞碧桃林', 1.22],
    ['tree_plum', -9.2, 12.2, '六如亭绯桃', 1.16],
    ['tree_plum', -1.8, -7.2, '梦墨堂红桃', 1.12],
    ['tree_willow', -11.5, 1.5, '池西垂柳', 1.15],
    ['bamboo_grove', 13.8, -8.5, '蛱蝶斋翠竹', 1.18],
    ['tree_maple', 2.2, -13.2, '唐祠古银杏', 1.2],
    ['tree_pine', -14.8, 13.5, '桃坞苍松', 1.15],
    ['tree_osmanthus', 11.2, 11.5, '仙馆丹桂', 1.1],
  ]);

  b.add('lantern_stone', -2.5, -7.8);
  b.add('lantern_stone', 3.5, 7.8);
  b.add('stone_table', -8.8, 8.8);

  b.tourPath = [
    [0, 16.5],
    [5.8, 9.2],
    [0, 0.2],
    [-4.5, -8.5],
    [7.8, -8.5],
    [13.8, -1.5],
    [-10.5, 6.5],
  ];
  b.paintPath(
    [
      [0, 16.5],
      [0, 0.2],
      [-4.5, -8.5],
      [7.8, -8.5],
    ],
    'path',
    1.05,
  );

  b.addSightline(
    '梦墨堂南望双荷池',
    '对景',
    [-4.5, 2.2, -8.8],
    [5.8, 2.2, 11.2],
    '自梦墨堂明式长窗南眺双荷花池、石桥与桃花仙馆，风流尽现。',
  );
  b.addSightline(
    '南门月洞框双池石桥',
    '框景',
    [0, 1.65, 21.2],
    [0, 2.2, -11.5],
    '透过南墙满月洞门北望，双荷石桥与梦墨堂直入画框。',
  );
  b.addSightline(
    '六如亭东眺桃花坞',
    '借景',
    [-12.8, 3.2, 8.5],
    [11.8, 2.6, -5.8],
    '登西侧六如亭东望双荷花池、绯红桃林与吴门诗画碑廊。',
  );

  d.mergeViewpoints(b, [
    {
      name: '梦墨窗框桃池春',
      subtitle: '南门月洞框双荷梦墨堂',
      description: '立于南墙月洞门外向北望去，双荷花池石桥、绯红桃林与梦墨堂层叠入框。',
      poeticQuote: '窗外桃花坞，池边梦墨人。',
      cameraPos: [0, 1.65, 21.5],
      lookAt: [-1.0, 2.2, -4.5],
      mode: 'framing',
    },
    {
      name: '双荷桥畔醉花烟',
      subtitle: '双池分界观荷赏桃',
      description: '立于双荷花池南畔石桥前望向梦墨堂、学圃堂与六如亭绯桃林。',
      poeticQuote: '酒醒只在花前坐，波明双荷开。',
      cameraPos: [1.5, 2.5, 6.2],
      lookAt: [-3.5, 2.2, -5.5],
      mode: 'viewpoint',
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
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 24. 渔庄 (Yu Zhuang / 余庄)
 * 石湖东岸民国文人湖畔别墅：
 * 东侧碑廊与内院弯曲小池 + 西侧敞开直面石湖万顷烟波（skipWest）+ 觉庵主厅、临湖水榭、赏月亭
 */
function buildYuZhuang(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('yz', 22, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // West open Shihu Lake borrowed water edge (cols 0..3)
  b.fillRect(0, 0, 21, 3, 'water');
  // East curved small inner pond
  b.paintEllipseWorld(5.8, 1.5, 4.2, 4.8, 'water', 0.16, 2.2);
  // NE rockery mound inside inner courtyard
  b.paintEllipseWorld(10.8, -8.5, 3.2, 3.2, 'mound', 0.13, 1.5);
  b.paintEllipseWorld(11.2, 10.5, 3.2, 3.0, 'moss', 0.08, 1.1);

  // Skip West wall & water walls so Shihu Lake panoramic view is completely open!
  b.addPerimeterWalls({
    skipWest: true,
    skipWaterWalls: true,
    moonGateOn: 'east',
    moonGatePlaque: d.gatePlaque('渔庄'),
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // West-facing Shihu Lakefront Buildings: 觉庵主厅 + 临湖水榭 + 赏月亭
  b.add('hall_main', -3.8, -5.8, {
    name: d.structName(0, '觉庵主厅'),
    plaqueText: d.plaque(1, '觉庵'),
    rotation: -90,
    scale: 1.02,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: d.structDesc(0, '面湖三间敞厅，推西窗即收上方山楞伽塔与石湖万顷烟波。'),
  });
  b.add('waterside_lounge', -6.8, 5.5, {
    name: d.structName(2, '临湖水榭'),
    plaqueText: '水榭串月',
    rotation: -90,
    scale: 0.96,
    architecturalNote: d.structDesc(2, '探向石湖西岸，农历八月十八石湖串月最佳赏月雅座。'),
  });
  b.add('pavilion_square', -6.8, -12.5, {
    name: '石湖赏月亭',
    plaqueText: '楞伽烟波',
    rotation: -65,
    scale: 0.9,
    timberFinish: 'chestnut',
  });

  // East Monument Corridor + Inner Pond Bridge
  b.add('corridor_straight', 12.8, -4.5, {
    name: d.structName(1, '民国名流诗碑廊'),
    rotation: 90,
    scale: 1.15,
  });
  b.add('corridor_straight', 4.8, -13.2, {
    name: '北院游廊',
    rotation: 0,
    scale: 1.08,
  });
  b.add('bridge_arch', 5.8, 1.5, {
    name: '内池石桥',
    rotation: 0,
    scale: 0.88,
  });

  // Inner Courtyard Yellow & Taihu Rockery
  b.add('rock_yellow_hill', 10.8, -8.5, {
    name: '东隅黄石假山',
    yOffset: 0.45,
    scale: 1.05,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 11.2, 6.2, {
    name: '内院太湖石峰',
    scale: 1.05,
    rockeryType: '太湖石',
  });

  // Lakeside Willows, Red Plum, Osmanthus, Maple, Lotus
  b.addFromDossierFlora(
    [
      [-7.8, 12.5],
      [12.5, 11.5],
      [2.5, -11.5],
      [12.5, -12.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -12.5, -2.5, '石湖外莲', 1.15],
    ['lotus_pond', 4.8, -1.5, '内池碧莲', 0.98],
    ['lotus_pond', 7.2, 4.2, '东湾锦鲤', 0.94],
    ['tree_willow', -7.2, 0.2, '石湖垂柳', 1.18],
    ['tree_willow', -7.5, -8.2, '湖堤烟柳', 1.15],
    ['tree_plum', 1.2, 11.5, '范村遗梅', 1.08],
    ['tree_osmanthus', -0.5, -9.8, '觉庵丹桂', 1.12],
    ['tree_maple', 8.5, -12.8, '碑廊红枫', 1.1],
    ['tree_pine', 12.5, -2.2, '内院古松', 1.12],
  ]);

  b.add('lantern_stone', -3.8, 0.5, { scale: 0.88 });
  b.add('lantern_stone', 1.2, 5.2, { scale: 0.88 });
  b.add('stone_table', -3.5, 10.2, { scale: 0.88 });

  b.tourPath = [
    [13.5, 0],
    [9.8, 1.5],
    [5.8, 1.5],
    [1.8, 1.5],
    [-3.8, -3.5],
    [-6.8, 5.5],
    [-6.8, -10.5],
  ];
  b.paintPath(
    [
      [13.5, 0],
      [9.5, -5.5],
      [-2.5, -5.5],
      [-6.5, 5.5],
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
    [-6.8, 2.2, 5.5],
    [-6.8, 2.6, -12.5],
    '立于西岸临湖水榭北望湖堤垂柳、觉庵主厅与赏月亭。',
  );

  d.mergeViewpoints(b, [
    {
      name: '觉庵西窗借楞伽',
      subtitle: '东门穿园借石湖框景',
      description: '自东墙渔庄月洞门西望，内池石桥与觉庵主厅之后即是浩渺石湖烟波。',
      poeticQuote: '窗纳千顷碧，塔浮一湖烟。',
      cameraPos: [18.5, 1.65, 0],
      lookAt: [-6.5, 2.4, -2.5],
      mode: 'framing',
    },
    {
      name: '临湖水榭听渔歌',
      subtitle: '湖畔西望石湖',
      description: '立于临湖水榭南侧岸畔望向垂柳、觉庵与辽阔石湖水面。',
      poeticQuote: '渔舟唱晚处，余庄月满楼。',
      cameraPos: [-3.5, 2.6, 11.2],
      lookAt: [-8.5, 2.2, -4.5],
      mode: 'viewpoint',
    },
    {
      name: '碑廊内池赏瘦石',
      subtitle: '高隅俯览双水格局',
      description: '自东北高处俯瞰内院曲池假山、碑廊与西侧石湖大水面。',
      poeticQuote: '石刻留鸿爪，小池养静心。',
      cameraPos: [12.5, 7.8, -12.5],
      lookAt: [-3.5, 1.8, 1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 25. 古松园 (Gusong Yuan)
 * 木渎万平米大园：
 * 东侧前宅精雕凤楼（courtyard_hall）+ 西侧后园核心五百年明代古罗汉松、太湖石驳岸曲池、绕池双层复廊、松风亭
 */
function buildGusongYuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('gsy', 28, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // Curved Taihu-edged pond in west rear garden wrapping south & west around the ancient pine peninsula
  b.paintEllipseWorld(-7.8, 2.5, 7.2, 9.0, 'water', 0.16, 2.4);
  b.paintEllipseWorld(-1.8, 7.5, 5.4, 4.8, 'water', 0.14, 1.8);
  // Central peninsula / mound for 500-year Ming Luohan Pine!
  b.paintEllipseWorld(-3.2, -1.5, 3.8, 3.4, 'moss', 0.1, 1.2);
  // NW Taihu rockery hill for 松风亭
  b.paintEllipseWorld(-14.2, -12.5, 4.2, 3.8, 'mound', 0.14, 3.1);
  b.paintEllipseWorld(13.5, -13.5, 4.8, 4.2, 'moss', 0.08, 1.7);
  b.paintEllipseWorld(13.5, 13.5, 4.8, 4.2, 'moss', 0.08, 2.5);

  b.addPerimeterWalls({
    moonGateOn: 'east',
    moonGatePlaque: d.gatePlaque('古松园'),
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // East Front Mansion: 雕花凤楼 + 前宅四进厅堂 (courtyard_hall)
  b.add('tower', 12.2, -3.5, {
    name: d.structName(0, '雕花凤楼'),
    plaqueText: d.plaque(1, '凤楼'),
    rotation: -90,
    scale: 1.08,
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '前宅二层雕花大楼，梁枋挂落遍雕百鸟朝凤戏文人物。'),
  });
  b.add('hall_mandarin', 12.2, 9.8, {
    name: '前宅正厅',
    plaqueText: '山塘巨宅',
    rotation: -90,
    scale: 1.02,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
  });
  // Dividing wall & moon gate separating Front Mansion & Rear Pine Garden
  b.add('wall_lattice', 5.2, -11.5, { rotation: 90, latticePattern: 'ice_crack' });
  b.add('gate_moon', 5.2, -2.5, { name: '古松园月门', plaqueText: '古松园', rotation: 90 });
  b.add('wall_lattice', 5.2, 6.5, { rotation: 90, latticePattern: 'begonia' });

  // West Rear Garden: 绕池双层复廊 (lower & elevated gallery overlooking the ancient pine!)
  b.add('corridor_straight', -16.8, -1.5, {
    name: d.structName(1, '绕池双层复廊·下廊'),
    rotation: 90,
    scale: 1.25,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(1, '江南罕见上下双层长廊，下层亲水赏鱼、上层平视五百年古罗汉松。'),
  });
  b.add('corridor_straight', -16.8, -1.5, {
    name: '绕池双层复廊·上廊',
    yOffset: 2.75,
    rotation: 90,
    scale: 1.22,
    timberFinish: 'vermilion',
    architecturalNote: '二层凌空赏松游廊，与五百年古罗汉松枝冠齐平对话。',
  });
  b.add('corridor_straight', -8.2, -16.2, {
    name: '北翼复廊',
    rotation: 0,
    scale: 1.15,
  });
  b.add('waterside_lounge', -3.5, 14.5, {
    name: d.structName(2, '古松水榭'),
    plaqueText: '松风水榭',
    rotation: 180,
    scale: 1.02,
    architecturalNote: d.structDesc(2, '扼守池南岸，与五百年古罗汉松形成绝佳对景。'),
  });
  b.add('pavilion_square', -14.2, -12.5, {
    name: '松风亭',
    plaqueText: '松风亭',
    yOffset: 0.9,
    rotation: 45,
    scale: 0.98,
  });
  b.add('bridge_zigzag', -7.2, 3.2, {
    name: '碧池九曲桥',
    rotation: 22,
    scale: 1.05,
  });

  // Hero 500-Year Ming Ancient Luohan Pine Centerpiece!
  b.add('tree_pine', -3.2, -1.5, {
    name: '五百年明代古罗汉松',
    plaqueText: '古松镇园',
    scale: 1.48,
    architecturalNote: '树龄逾五百载，高十余米、树冠如云盖，为全园空间绝对主角。',
  });

  // Taihu rockeries cradling the pool & 松风亭
  b.add('rock_cave', -11.5, -8.8, {
    name: '太湖石洞壑',
    yOffset: 0.45,
    scale: 1.18,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 1.2, -8.5, {
    name: '池东太湖立峰',
    scale: 1.15,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -12.2, 9.5, { name: '池岸湖石群', scale: 1.02 });

  // Supporting Four-Season Flora
  b.addFromDossierFlora(
    [
      [15.8, -14.5],
      [15.8, 15.2],
      [-15.5, 14.8],
      [1.8, -14.8],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -9.2, -2.5, '松池夏荷', 1.2],
    ['lotus_pond', -2.8, 6.8, '曲桥莲影', 1.15],
    ['tree_maple', -14.2, 4.5, '池西霜枫', 1.18],
    ['tree_osmanthus', 2.2, 14.2, '水榭金桂', 1.15],
    ['tree_plum', -0.5, -13.5, '北院红梅', 1.12],
    ['bamboo_grove', -17.2, 11.2, '复廊翠竹', 1.18],
  ]);

  b.add('lantern_stone', 2.5, -4.5);
  b.add('lantern_stone', -5.5, 11.5);
  b.add('stone_table', 1.5, -1.5);

  b.tourPath = [
    [16.8, 0],
    [12.2, 5.5],
    [5.2, -2.5],
    [1.5, -1.5],
    [-3.5, 12.2],
    [-7.2, 3.2],
    [-14.5, -1.5],
    [-14.2, -12.5],
  ];
  b.paintPath(
    [
      [16.8, 0],
      [5.2, -2.5],
      [0.5, -1.5],
      [-3.5, 12.2],
      [-14.5, -1.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '月洞门框五百年古松',
    '框景',
    [8.2, 1.65, -2.5],
    [-3.2, 3.5, -1.5],
    '透过前宅西侧“古松园”月洞门，五百年明代古罗汉松苍劲华盖迎面入框。',
  );
  b.addSightline(
    '古松水榭仰松望凤楼',
    '对景',
    [-3.5, 2.2, 12.2],
    [-3.2, 4.2, -1.5],
    '立于池南古松水榭北望，古罗汉松独干擎天，背景双层复廊连绵如画。',
  );
  b.addSightline(
    '双层复廊上廊平视松冠',
    '借景',
    [-14.5, 4.6, -1.5],
    [12.2, 4.2, -3.5],
    '漫步二层复廊上廊平视古罗汉松苍髯枝冠，东眺雕花凤楼重檐。',
  );

  d.mergeViewpoints(b, [
    {
      name: '上层复廊平框古松',
      subtitle: '古松园月门框古松',
      description: '自前宅隔墙“古松园”月洞门望去，五百年古罗汉松虬枝与碧池复廊入画。',
      poeticQuote: '登廊平松盖，一窗涵五百春。',
      cameraPos: [8.4, 1.65, -2.5],
      lookAt: [-5.5, 3.2, -1.5],
      mode: 'framing',
    },
    {
      name: '古松水榭仰苍髯',
      subtitle: '池畔主景平眺',
      description: '立于南岸古松水榭前北望，五百年古罗汉松矗立水岸，后映双层复廊与松风亭。',
      poeticQuote: '虬枝映碧镜，清风满木渎。',
      cameraPos: [-3.5, 2.6, 11.5],
      lookAt: [-5.5, 3.4, -3.5],
      mode: 'viewpoint',
    },
    {
      name: '松风亭俯全园碧波',
      subtitle: '西北假山俯览',
      description: '自西北松风亭高处俯瞰五百年古罗汉松、双层复廊、曲桥荷池与雕花凤楼。',
      poeticQuote: '亭高收烟翠，古园气韵长。',
      cameraPos: [-16.2, 10.5, -14.8],
      lookAt: [1.5, 2.2, 2.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 26. 保圣寺 (Baosheng Si)
 * 甪直千年古刹寺园双脉：
 * 东路千年古刹轴线（天王殿、唐代经幢、保圣寺古物馆罗汉堂、千年唐宋古银杏群）+ 西路晚唐陆龟蒙斗鸭池、单拱石桥、清风亭
 */
function buildBaoshengSi(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('bss', 28, 1.5, 'paving');
  const d = makeDossierHelper(garden);

  // West Garden 斗鸭池 (Duck-Fighting Pond of Tang poet Lu Guimeng)
  b.paintEllipseWorld(-8.2, 0.5, 6.8, 7.6, 'water', 0.12, 2.1);
  // Subtle moss & ancient tree gardens
  b.paintEllipseWorld(-11.5, -12.5, 4.2, 3.8, 'moss', 0.08, 1.3);
  b.paintEllipseWorld(12.5, -2.5, 4.0, 7.5, 'moss', 0.08, 1.8);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('保圣教寺'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // East Temple Axis: 天王殿 (south) + 保圣寺古物馆·罗汉堂 (north)
  b.add('hall_main', 8.5, 11.5, {
    name: '天王殿·古刹山门',
    plaqueText: '保圣教寺',
    rotation: 180,
    scale: 1.06,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
  });
  b.add('hall_mandarin', 8.5, -9.5, {
    name: d.structName(0, '保圣寺古物馆（罗汉堂）'),
    plaqueText: '罗汉古物馆',
    rotation: 0,
    scale: 1.15,
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '民国名师范文照设计建成，珍护首批国保宋代壁塑泥塑罗汉群像。'),
  });
  // Tang Stone Sutra Pillar 唐代尊胜陀罗尼经幢 represented by prominent ornate stone lantern pillar
  b.add('lantern_stone', 8.5, 1.5, {
    name: d.structName(1, '唐代尊胜陀罗尼经幢'),
    scale: 1.45,
  });

  // Dividing lattice wall & moon gate between East Temple & West 斗鸭池 Poet Garden
  b.add('wall_lattice', 1.2, -9.5, { rotation: 90, latticePattern: 'swastika' });
  b.add('gate_moon', 1.2, -1.5, { name: '甫里园门', plaqueText: '清风', rotation: 90 });
  b.add('wall_lattice', 1.2, 6.8, { rotation: 90, latticePattern: 'ice_crack' });

  // West 斗鸭池 Garden: 清风亭 + 石拱桥 + 诗碑廊
  b.add('pavilion_square', -8.5, -11.5, {
    name: d.structName(2, '清风亭'),
    plaqueText: d.plaque(1, '清风亭'),
    rotation: 15,
    scale: 0.98,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '立于斗鸭池北畔，毗邻晚唐诗人陆龟蒙（天随子）墓祠。'),
  });
  b.add('bridge_arch', -8.2, 0.5, {
    name: '斗鸭池石拱桥',
    rotation: 0,
    scale: 1.05,
  });
  b.add('corridor_straight', -16.2, -1.5, {
    name: '甫里诗碑西廊',
    rotation: 90,
    scale: 1.2,
  });
  b.add('stone_table', -12.5, -13.2, {
    name: '陆龟蒙墓石案碑座',
    scale: 1.05,
  });

  // Simple archaic yellow-stone & Taihu bank rocks
  b.add('rock_yellow_hill', -13.5, -7.8, {
    name: '天随坡黄石',
    scale: 1.08,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', -3.2, 9.8, {
    name: '池南太湖石峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -2.5, -5.8, { name: '池畔护石', scale: 0.96 });

  // Iconic Millennial Ancient Ginkgos (千年古银杏四株) + Weeping Willows + Lotus + Magnolia + Plum
  b.addFromDossierFlora(
    [
      [15.2, 14.5],
      [15.2, -14.5],
      [-15.5, 13.5],
      [-4.2, -15.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -10.8, -2.5, '斗鸭池荷莲', 1.22],
    ['lotus_pond', -5.5, 3.2, '天随夏荷', 1.18],
    ['tree_maple', 3.8, 4.5, '唐宋千年古银杏·西', 1.42],
    ['tree_maple', 13.8, 3.5, '唐宋千年古银杏·东', 1.42],
    ['tree_maple', 14.2, -4.2, '古物馆千年银杏', 1.38],
    ['tree_willow', -13.5, 4.5, '斗鸭池垂柳', 1.22],
    ['tree_willow', -2.8, 4.2, '拱桥垂柳', 1.18],
    ['tree_pine', -14.5, -14.5, '甫里墓古柏', 1.24],
    ['tree_magnolia', 3.8, -4.5, '罗汉堂白玉兰', 1.15],
    ['tree_plum', -11.5, 11.5, '西园老梅', 1.1],
    ['bamboo_grove', -16.8, 7.5, '诗廊修竹', 1.18],
  ]);

  b.add('lantern_stone', 5.2, 6.2);
  b.add('lantern_stone', 11.8, 6.2);

  b.tourPath = [
    [8.5, 16.5],
    [8.5, 6.2],
    [8.5, -4.5],
    [1.2, -1.5],
    [-3.5, -1.5],
    [-8.2, 0.5],
    [-8.5, -9.2],
    [-14.5, -1.5],
  ];
  b.paintPath(
    [
      [8.5, 16.5],
      [8.5, -5.5],
      [1.2, -1.5],
      [-8.5, -8.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '甫里门框千年银杏罗汉堂',
    '框景',
    [-2.5, 1.65, -1.5],
    [8.5, 4.2, -5.5],
    '透过西园月洞门东望，唐宋千年古银杏金冠与保圣寺古物馆重檐入框。',
  );
  b.addSightline(
    '清风亭南望斗鸭石桥',
    '对景',
    [-8.5, 2.3, -9.5],
    [-8.2, 2.0, 0.5],
    '自清风亭南望斗鸭池荷影、单孔青石拱桥与两岸垂柳。',
  );
  b.addSightline(
    '经幢广场仰观罗汉堂',
    '借景',
    [8.5, 2.4, 6.2],
    [8.5, 4.2, -9.5],
    '立于唐代经幢南侧，穿古银杏参天枝干仰望保圣寺古物馆大屋顶。',
  );

  d.mergeViewpoints(b, [
    {
      name: '斗鸭池畔廊窗框杏',
      subtitle: '甫里月门框千年银杏',
      description: '立于斗鸭池东畔望穿“清风”月洞门，东路千年古银杏与古物馆飞檐凝为秋画。',
      poeticQuote: '一窗收千载，金杏映清风。',
      cameraPos: [-2.8, 1.65, -1.5],
      lookAt: [8.5, 3.8, -5.5],
      mode: 'framing',
    },
    {
      name: '清风亭望斗鸭池',
      subtitle: '唐诗遗池平眺',
      description: '立于清风亭前南望斗鸭池石拱桥、荷花垂柳与晚唐陆龟蒙遗园。',
      poeticQuote: '清风拂甫里，斗鸭戏寒塘。',
      cameraPos: [-8.5, 2.6, -8.8],
      lookAt: [-7.5, 1.8, 4.5],
      mode: 'viewpoint',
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
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 27. 寒山别业遗址 (Hanshan Bieye Yizhi / 千尺雪)
 * 明代赵宦光天平山西北麓写意真山水大园遗址：
 * NW->SE多级“千尺雪”天然花岗岩瀑崖（mound阶梯+黄石巨崖）+ 跌水深潭与汀步 + 听雪阁、乾隆御碑亭、云中庐遗址
 */
function buildHanshanBieye(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('hsby', 30, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // Multi-tier mountain cliff terrain rising steeply toward NW / North (千尺雪山崖)
  b.paintEllipseWorld(-4.5, -14.5, 16.5, 7.2, 'mound', 0.18, 3.3);
  b.paintEllipseWorld(-13.5, -4.5, 6.2, 7.8, 'mound', 0.16, 2.1);
  // Multi-tier waterfall spring pools descending from upper cliff (-2,-7) to lower main潭 (2, 7)
  b.paintEllipseWorld(-1.5, -5.5, 4.2, 3.2, 'water', 0.12, 1.4);
  b.paintEllipseWorld(1.5, 0.8, 5.5, 4.0, 'water', 0.12, 2.2);
  b.paintEllipseWorld(2.8, 9.2, 9.5, 6.0, 'water', 0.14, 2.8);
  // Mountain stone terrace paving around 听雪阁 & 御碑亭
  b.paintEllipseWorld(-8.8, 8.5, 4.5, 4.0, 'paving', 0.08, 0.7);
  b.paintEllipseWorld(10.5, -4.8, 4.2, 3.8, 'paving', 0.08, 1.2);
  b.paintEllipseWorld(0, 17.5, 8.5, 3.5, 'paving', 0.06, 1.6);

  // Open mountain ridge horizon on north (no artificial wall blocking mountain cliff)
  b.addPerimeterWalls({
    skipNorth: true,
    skipWaterWalls: true,
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('千尺雪'),
    latticePattern: 'ice_crack',
    useCloudWalls: false,
  });

  // Dramatic Multi-tier 千尺雪 Mountain Waterfall Cliffs (Yellow-Stone Granite Gorge)
  b.add('rock_yellow_hill', -6.8, -12.8, {
    name: d.structName(0, '千尺雪摩崖主峰'),
    plaqueText: '千尺雪',
    yOffset: 1.15,
    scale: 1.55,
    rockeryType: '黄石',
    architecturalNote: d.structDesc(0, '赵宦光截山涧叠天然巨岩而成的叠瀑奇观，崖壁大书篆书“千尺雪”。'),
  });
  b.add('rock_yellow_hill', 2.5, -13.5, {
    name: '飞鱼峡东崖',
    plaqueText: '飞鱼峡',
    yOffset: 1.1,
    scale: 1.42,
    rockeryType: '黄石',
  });
  b.add('rock_yellow_hill', -11.5, -3.5, {
    name: '寒山岭绝壁',
    yOffset: 0.9,
    scale: 1.32,
    rockeryType: '黄石',
  });
  b.add('rock_cave', 6.5, -5.5, {
    name: '听雪叠水石窟',
    yOffset: 0.45,
    scale: 1.15,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', -4.2, 3.2, { name: '瀑潭卧磐石', scale: 1.08, rockeryType: '黄石' });

  // Architectures nestled humbly against cliffs & spring pools
  b.add('waterside_lounge', -8.8, 7.8, {
    name: '听雪阁',
    plaqueText: d.plaque(1, '听雪阁'),
    rotation: 55,
    scale: 1.02,
    timberFinish: 'chestnut',
    architecturalNote: '坐听千尺雪飞瀑松涛如听大雪落林之水阁。',
  });
  b.add('pavilion_square', 10.5, -4.8, {
    name: d.structName(1, '乾隆御碑亭'),
    plaqueText: '御碑亭',
    yOffset: 0.72,
    rotation: -45,
    scale: 0.98,
    timberFinish: 'vermilion',
    architecturalNote: d.structDesc(1, '立于飞瀑旁磐石之上，内竖乾隆南巡咏千尺雪御制诗碑。'),
  });
  b.add('study', -12.5, -14.2, {
    name: d.structName(2, '云中庐与法螺庵遗址'),
    plaqueText: '云中庐',
    yOffset: 1.05,
    rotation: 25,
    scale: 0.96,
    roofStyle: 'yingshan',
  });
  b.add('bridge_arch', 2.8, 9.2, {
    name: '寒山观瀑石桥',
    rotation: 0,
    scale: 1.0,
  });
  b.add('stepping_stones', 1.2, 1.2, {
    name: '飞鱼峡汀步',
    rotation: 15,
    scale: 0.95,
  });
  b.add('corridor_straight', 16.5, 4.5, {
    name: '东麓碑刻廊',
    rotation: 90,
    scale: 1.12,
  });
  b.add('pavilion_hex', -13.5, 13.5, {
    name: '寒山望瀑亭',
    plaqueText: '寒山听雪',
    rotation: 45,
    scale: 0.96,
  });

  // Wild Mountain Ecology: Pines, Maples, Bamboo, Plum, Spring Pool Lotus
  b.addFromDossierFlora(
    [
      [-15.8, 12.5],
      [15.5, 13.8],
      [14.2, -13.5],
      [-16.2, 2.5],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', 0.2, 8.8, '千尺雪潭莲', 1.12],
    ['lotus_pond', 5.8, 9.8, '寒泉浮莲', 1.08],
    ['tree_pine', -10.8, -9.2, '寒山苍松', 1.32],
    ['tree_pine', 7.2, -14.5, '峭壁古松', 1.28],
    ['tree_maple', -4.2, -6.2, '瀑畔古枫香', 1.26],
    ['tree_maple', 11.8, 2.2, '天平麓红枫', 1.22],
    ['bamboo_grove', -15.5, -9.5, '峡谷野竹', 1.24],
    ['bamboo_grove', 16.2, -7.8, '东崖翠竹', 1.2],
    ['tree_plum', -5.5, 14.2, '潭南老梅', 1.12],
    ['tree_osmanthus', 11.5, 12.8, '山麓金桂', 1.12],
  ]);

  b.add('lantern_stone', -2.2, 13.5);
  b.add('lantern_stone', 7.5, 13.5);
  b.add('stone_table', -5.5, 10.5);

  b.tourPath = [
    [0, 19.5],
    [-4.5, 13.5],
    [-8.8, 7.8],
    [2.8, 9.2],
    [1.2, 1.2],
    [10.5, -4.8],
    [-1.5, -8.5],
  ];
  b.paintPath(
    [
      [0, 19.5],
      [-7.5, 9.5],
      [2.8, 9.2],
      [8.5, -4.5],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '听雪阁仰望千尺雪瀑崖',
    '对景',
    [-7.2, 2.4, 7.8],
    [-5.5, 5.2, -12.8],
    '自听雪阁穿过碧潭飞鱼峡仰望千尺雪三叠飞瀑与篆书摩崖。',
  );
  b.addSightline(
    '南门月洞框千尺雪潭',
    '框景',
    [0, 1.65, 24.8],
    [-2.5, 4.2, -11.5],
    '立于南墙月洞门外北望，碧潭石桥、听雪阁与千尺雪山崖叠入框中。',
  );
  b.addSightline(
    '御碑亭俯视飞鱼峡潭',
    '借景',
    [10.5, 3.6, -4.8],
    [-8.8, 2.2, 7.8],
    '登乾隆御碑亭俯视飞鱼峡阶梯跌水、碧潭与古松红枫林海。',
  );

  d.mergeViewpoints(b, [
    {
      name: '听雪阁廊框飞瀑',
      subtitle: '南门月洞框千尺雪瀑',
      description: '自南门月洞门北望，寒泉碧潭、石桥听雪阁与千尺雪黄石悬崖宏阔入画。',
      poeticQuote: '一阁听飞雪，寒山万古清。',
      cameraPos: [0, 1.65, 25.0],
      lookAt: [-2.5, 3.8, -9.5],
      mode: 'framing',
    },
    {
      name: '飞鱼峡仰瞻摩崖',
      subtitle: '听雪阁仰瞻崖瀑',
      description: '立于听雪阁前仰望多级跌水潭池、篆书千尺雪摩崖与苍松红枫。',
      poeticQuote: '奇石开峡谷，篆影留寒山。',
      cameraPos: [-6.5, 2.8, 10.2],
      lookAt: [-3.5, 4.2, -9.5],
      mode: 'viewpoint',
    },
    {
      name: '御碑亭俯碧潭松海',
      subtitle: '高处全景俯瞰',
      description: '自东北御碑亭高坡俯瞰千尺雪瀑潭、飞鱼峡汀步与听雪阁全局。',
      poeticQuote: '三十载孤隐，千秋千尺雪。',
      cameraPos: [14.5, 10.8, -8.5],
      lookAt: [-3.5, 2.2, 3.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/**
 * 28. 石佛寺 (Shifo Si)
 * 石湖茶磨山南麓古刹：
 * 北背茶磨山坡石崖（mound+黄石崖）+ 崖畔石佛大殿 + 后坡茶磨望湖亭 + 南侧山泉引流半圆形放生池与石拱桥
 */
function buildShifoSi(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('sfs', 26, 1.5, 'moss');
  const d = makeDossierHelper(garden);

  // North 茶磨山 rocky mountain slope
  b.paintEllipseWorld(0, -11.5, 16.5, 6.2, 'mound', 0.16, 2.5);
  // South semicircular release pond fed by mountain spring channel
  b.paintEllipseWorld(0, 8.2, 8.2, 5.2, 'water', 0.11, 1.8);
  b.paintEllipseWorld(6.5, -1.5, 1.8, 5.2, 'water', 0.1, 1.2);
  // Central temple terrace paving
  b.paintEllipseWorld(0, -2.5, 7.5, 4.2, 'paving', 0.06, 0.7);

  placeBoundaryWallsWithLowNorth(b, {
    moonGateOn: 'south',
    moonGatePlaque: d.gatePlaque('石佛古寺'),
    latticePattern: 'swastika',
    useCloudWalls: true,
  });

  // Cliffside 石佛大殿
  b.add('hall_main', -0.5, -4.5, {
    name: d.structName(0, '石佛大殿'),
    plaqueText: '石佛古寺',
    yOffset: 0.55,
    rotation: 0,
    scale: 1.1,
    timberFinish: 'vermilion',
    visualVariant: 'courtyard_hall',
    architecturalNote: d.structDesc(0, '重檐歇山黄墙黛瓦，背倚茶磨山天然崖壁。'),
  });
  // Upper Slope 茶磨望湖亭
  b.add('pavilion_square', 8.5, -12.5, {
    name: d.structName(2, '茶磨望湖亭'),
    plaqueText: '望湖亭',
    yOffset: 1.15,
    rotation: -25,
    scale: 0.96,
    timberFinish: 'chestnut',
    architecturalNote: d.structDesc(2, '立于寺院后山高坡，越过古刹飞檐远眺石湖、行春桥与古城。'),
  });
  // West Bamboo Zen Hall
  b.add('study', -11.8, 1.2, {
    name: '黄墙竹影禅房',
    plaqueText: d.plaque(1, '清净法界'),
    rotation: 90,
    scale: 0.94,
    timberFinish: 'chestnut',
  });
  b.add('corridor_straight', 13.5, 2.5, {
    name: '山麓东廊',
    rotation: 90,
    scale: 1.05,
  });
  b.add('bridge_arch', 0, 8.2, {
    name: d.structName(1, '镜湖放生池石桥'),
    rotation: 0,
    scale: 0.98,
    architecturalNote: d.structDesc(1, '横跨半月放生池，倒映山寺黄墙黛瓦。'),
  });

  // Natural 茶磨山 Yellow-Stone Cliff Outcrops
  b.add('rock_yellow_hill', -9.2, -11.5, {
    name: '茶磨山崖壁·西',
    yOffset: 0.85,
    scale: 1.32,
    rockeryType: '黄石',
  });
  b.add('rock_yellow_hill', 1.2, -13.2, {
    name: '茶磨山崖石佛壁',
    yOffset: 0.95,
    scale: 1.38,
    rockeryType: '黄石',
  });
  b.add('rock_scatter', 9.2, 3.5, { name: '溪泉护石', scale: 0.98, rockeryType: '黄石' });

  // Mountain Temple Flora: Ancient Pines, Bamboo, Ginkgo, Camellia/Osmanthus, Lotus
  b.addFromDossierFlora(
    [
      [-14.5, -13.5],
      [14.5, -13.5],
      [-14.5, 13.2],
      [14.5, 13.2],
    ],
    garden,
    seededRandom(hashString(garden.id)),
  );
  addSeasonalComplements(b, [
    ['lotus_pond', -3.5, 8.2, '放生池睡莲', 1.1],
    ['lotus_pond', 3.8, 8.8, '镜湖红莲', 1.08],
    ['tree_pine', -5.5, -13.8, '茶磨古松', 1.28],
    ['tree_pine', 12.8, -9.8, '山寺古柏', 1.24],
    ['bamboo_grove', -14.2, -5.5, '禅院修竹', 1.22],
    ['bamboo_grove', -14.2, 6.8, '黄墙竹影', 1.18],
    ['tree_maple', 8.8, -3.5, '寺前古银杏', 1.3],
    ['tree_osmanthus', -8.8, 12.5, '山门丹桂', 1.15],
    ['tree_plum', 10.5, 11.8, '冬红山茶梅', 1.1],
  ]);

  b.add('lantern_stone', -3.2, 2.2);
  b.add('lantern_stone', 3.2, 2.2);
  b.add('stone_table', -9.2, 5.8);

  b.tourPath = [
    [0, 16.5],
    [0, 8.2],
    [-4.5, 2.5],
    [-0.5, -1.2],
    [-9.2, 1.2],
    [4.5, -6.5],
    [8.5, -12.5],
  ];
  b.paintPath(
    [
      [0, 16.5],
      [0, 8.2],
      [-4.2, 1.5],
      [8.5, -10.5],
    ],
    'path',
    1.05,
  );

  b.addSightline(
    '放生池桥仰石佛大殿',
    '对景',
    [0, 2.2, 12.5],
    [-0.5, 4.2, -4.5],
    '立于镜湖放生池南岸跨石拱桥北仰，石佛大殿与茶磨山崖壁庄严层升。',
  );
  b.addSightline(
    '山门月洞框池桥古刹',
    '框景',
    [0, 1.65, 21.2],
    [-0.5, 3.8, -4.5],
    '透过南墙山门月洞框取镜湖放生池、石桥与背依茶磨山的石佛大殿。',
  );
  b.addSightline(
    '茶磨望湖亭南瞰石湖',
    '借景',
    [8.5, 4.2, -12.5],
    [0, 1.8, 16.5],
    '自茶磨望湖亭高坡越过石佛大殿黛瓦南眺放生池与石湖烟波。',
  );

  d.mergeViewpoints(b, [
    {
      name: '禅房万字窗映竹岩',
      subtitle: '山门月洞框石佛山寺',
      description: '立于南门月洞前北望，半月放生池石桥与依茶磨山崖而起之石佛大殿尽收一框。',
      poeticQuote: '黄墙竹影静，山石鉴禅心。',
      cameraPos: [0, 1.65, 21.5],
      lookAt: [-0.5, 3.4, -4.5],
      mode: 'framing',
    },
    {
      name: '茶磨亭瞰寺瓦石湖',
      subtitle: '后坡望湖亭俯览',
      description: '自北坡茶磨望湖亭南望古刹层叠黛瓦、镜湖放生池与古银杏。',
      poeticQuote: '登亭收一湖，梵钟落苍波。',
      cameraPos: [10.8, 8.5, -15.2],
      lookAt: [-0.5, 2.2, 4.5],
      mode: 'viewpoint',
    },
    {
      name: '放生池桥仰古刹',
      subtitle: '池畔仰瞻石佛殿',
      description: '立于放生池西南岸跨池望向石拱桥、石佛大殿与茶磨山松柏。',
      poeticQuote: '池澄映山寺，松古听秋风。',
      cameraPos: [-6.8, 2.6, 12.2],
      lookAt: [1.5, 3.2, -3.5],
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
