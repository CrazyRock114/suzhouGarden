import type { GardenBlueprint } from '../types/blueprint';
import type { GardenRecord } from '../types/garden';
import { BlueprintBuilder } from './blueprintBuilder';

export type GardenBlueprintFactory = (garden: GardenRecord) => GardenBlueprint;

// ============================================================================
// 1. 听枫园 (tingfeng-yuan) — 20x20 紧凑金石书斋名园
//    南院窄曲池 + 墨香阁 + 听枫山馆居中分南北双庭 + 北院两罍轩/适然亭 + 古枫桂花
// ============================================================================

function buildTingfengyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tfy', 20, 1.5, 'paving');

  // Southern narrow curved pond spanning across the south courtyard
  b.paintEllipseWorld(-1.6, 8.2, 6.8, 2.4, 'water', 0.14, 2.1);
  b.paintEllipseWorld(3.8, 8.6, 3.0, 1.9, 'water', 0.12, 3.4);
  // North maple court moss beds + South rockery mound
  b.paintEllipseWorld(-5.2, -7.8, 4.4, 3.0, 'moss', 0.1, 1.3);
  b.paintEllipseWorld(5.2, -7.8, 4.2, 3.0, 'moss', 0.1, 2.7);
  b.paintEllipseWorld(6.6, 4.4, 2.4, 1.9, 'mound', 0.12, 4.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '听枫佳境',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // Central hub: 听枫山馆 dividing south pond court & north maple court
  b.add('hall_main', 0, -0.4, {
    name: '听枫山馆',
    label: '听枫山馆（听枫仙馆）',
    plaqueText: '听枫山馆',
    rotation: 180,
    scale: 1.0,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '居全园中央核心，南北通透落地长窗，南望池山秀石、北赏百年古红枫。',
  });

  // North Courtyard: 两罍轩 & 平斋 + 适然亭
  b.add('study', -8.6, -8.0, {
    name: '两罍轩',
    label: '两罍轩与平斋',
    plaqueText: '两罍轩',
    rotation: 90,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '因吴云珍藏两尊周代青铜齐侯罍而得名，金石碑版雅集之所。',
  });
  b.add('study', 8.6, -7.6, {
    name: '平斋',
    label: '平斋书房',
    plaqueText: '平斋',
    rotation: -90,
    scale: 0.86,
    roofStyle: 'juanpeng',
  });
  b.add('pavilion_square', -0.4, -10.2, {
    name: '适然亭',
    label: '适然亭与待霜亭',
    plaqueText: '适然亭',
    rotation: 0,
    scale: 0.84,
    roofStyle: 'zuanjian',
    architecturalNote: '掩映于北院百年红枫翠竹之间，雨日听蕉、霜晨赏枫。',
  });

  // South Courtyard: 墨香阁 overlooking the curved pond + 待霜半亭 + 石桥
  b.add('tower', 9.8, 9.2, {
    name: '墨香阁',
    label: '墨香阁',
    plaqueText: '墨香阁',
    rotation: -135,
    scale: 0.88,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '倚南院湖石假山而筑之二层书楼，飞檐探出红枫梢头。',
  });
  b.add('pavilion_half', -11.4, 2.2, {
    name: '待霜亭',
    label: '待霜半亭',
    plaqueText: '待霜亭',
    rotation: 90,
    scale: 0.85,
  });
  b.add('bridge_arch', -1.2, 8.2, {
    name: '曲水小石桥',
    rotation: 6,
    scale: 0.82,
  });

  // Corridors, lattice walls & framing moon gate
  b.add('corridor_straight', -11.2, -3.4, {
    name: '吴昌硕碑刻西廊',
    rotation: 90,
    scale: 0.95,
  });
  b.add('corridor_straight', 11.2, -1.8, {
    name: '金石碑帖东廊',
    rotation: 90,
    scale: 0.95,
  });
  b.add('gate_moon', -6.8, 0.2, {
    name: '砖雕门楼',
    plaqueText: '听秋',
    rotation: 0,
    scale: 0.88,
  });
  b.add('wall_lattice', 6.8, 0.2, {
    name: '博古冰梅漏窗',
    rotation: 0,
    latticePattern: 'begonia',
    scale: 0.88,
  });

  // Rockeries (太湖石供峰 & 南庭假山)
  b.add('rock_yellow_hill', 6.4, 4.5, {
    name: '南庭假山',
    scale: 0.96,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -4.2, -6.2, {
    name: '两罍轩太湖供石',
    scale: 1.05,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -7.8, 5.4, {
    name: '曲池驳岸湖石',
    scale: 0.88,
  });

  // Dossier flora + maple/osmanthus accents covering all 4 seasons
  b.addFromDossierFlora(
    [
      [-3.8, -9.2],
      [3.8, -9.0],
      [-9.8, 8.8],
      [5.5, -3.6],
    ],
    garden,
  );
  b.add('tree_maple', -0.2, -6.6, { name: '百年古红枫', scale: 1.15 });
  b.add('tree_maple', -9.4, -3.2, { name: '鸡爪槭', scale: 1.05 });
  b.add('tree_osmanthus', 4.6, -5.8, { name: '百年古金桂', scale: 1.1 });
  b.add('tree_magnolia', -6.2, 10.6, { name: '百年白玉兰', scale: 1.02 });
  b.add('tree_plum', 10.4, 2.8, { name: '古腊梅', scale: 0.98 });
  b.add('tree_pine', 10.6, -11.4, { name: '庭院古松', scale: 1.06 });
  b.add('bamboo_grove', -11.6, -11.5, { scale: 1.08 });
  b.add('plant_banana', 4.2, 11.4, { name: '听雨芭蕉', scale: 1.0 });
  b.add('lotus_pond', -3.8, 8.2, { scale: 0.94 });
  b.add('lotus_pond', 2.6, 8.6, { scale: 0.88 });

  b.add('lantern_stone', -3.2, 3.6, { scale: 0.88 });
  b.add('lantern_stone', 3.2, 3.6, { scale: 0.88 });
  b.add('stone_table', -4.2, -10.8, { scale: 0.88 });

  b.tourPath = [
    [0, 12.4],
    [-1.2, 8.2],
    [-6.8, 3.5],
    [-6.8, 0.2],
    [-0.4, -5.2],
    [-0.4, -9.2],
    [6.8, -5.5],
    [7.2, 5.2],
  ];
  b.paintPath(
    [
      [0, 12.4],
      [-6.8, 3.5],
      [-6.8, 0.2],
      [-0.4, -6.2],
      [7.2, 5.2],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '山馆穿堂南北透景',
    '对景',
    [0, 2.0, -3.2],
    [0, 2.2, 8.2],
    '立于听枫山馆北庭穿堂南望，南池石桥与墨香阁黛瓦尽收眼底。',
  );
  b.addSightline(
    '砖雕门楼框古枫',
    '框景',
    [-6.8, 1.65, 4.5],
    [-0.2, 2.6, -6.6],
    '透过西侧砖雕门楼圆洞，框见北庭百年古红枫与适然亭飞檐。',
  );
  b.addSightline(
    '博古漏窗透南池',
    '漏景',
    [6.8, 1.6, -3.2],
    [-1.8, 1.6, 8.2],
    '隔博古冰梅漏窗隐约窥见南庭弯池荷影与曲石桥。',
  );
  b.addSightline(
    '墨香阁俯览双庭',
    '借景',
    [9.8, 4.8, 9.2],
    [-4.2, 2.4, -6.2],
    '登墨香阁远眺听枫山馆瓦脊与两罍轩青砖雅院。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '山馆北窗听丹枫',
      subtitle: '听枫山馆核心红枫视景',
      description: '自南院透过砖雕门楼北望，百年古红枫火红枝叶映照素墙，如闻金石秋声。',
      poeticQuote: '古枫飒飒听秋声，两罍轩前月色明。',
      cameraPos: [-6.8, 1.7, 5.4],
      lookAt: [-1.2, 2.2, -5.8],
      mode: 'framing',
    },
    {
      name: '南庭池石映墨香',
      subtitle: '湖石曲池与墨香阁全景',
      description: '立于南院池畔仰观太湖石假山与飞檐墨香阁，瘦石幽波与朱枫青竹相依。',
      poeticQuote: '三径竹声连枫韵，一轩墨气接烟霞。',
      cameraPos: [-8.2, 2.5, 11.4],
      lookAt: [3.2, 2.2, 3.2],
      mode: 'viewpoint',
    },
    {
      name: '墨香阁俯览双庭',
      subtitle: '书楼高视点纵观南北院落',
      description: '自墨香阁高处俯视，听枫山馆居中横卧，南北双庭红枫碧池各具风姿。',
      cameraPos: [10.4, 9.2, -10.2],
      lookAt: [-0.5, 1.6, 0.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 2. 鹤园 (he-yuan) — 24x24 瘦鹤清池疏朗名园
//    中心约1/4水面 + 携鹤草堂(桂花厅) + 枕流漱石四面厅 + 梯形馆 + 听秋山假山
// ============================================================================

function buildHeyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('hy', 24, 1.5, 'paving');

  // Central crane-shaped pond (~1/4 plot: ~135 cells out of 576)
  b.paintEllipseWorld(-0.4, 0.3, 10.2, 6.8, 'water', 0.13, 2.4);
  b.paintEllipseWorld(6.8, -2.2, 4.2, 3.0, 'water', 0.11, 3.9);
  // West 听秋山 mound & mossy glades
  b.paintEllipseWorld(-13.2, 1.2, 3.8, 5.2, 'mound', 0.14, 1.7);
  b.paintEllipseWorld(-10.5, -12.5, 4.4, 3.4, 'moss', 0.08, 2.2);
  b.paintEllipseWorld(10.8, 12.2, 4.4, 3.4, 'moss', 0.08, 3.1);

  b.addPerimeterWalls({
    moonGateOn: 'east',
    moonGatePlaque: '岩扉松径',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // North shore: 携鹤草堂（桂花厅）
  b.add('hall_main', 0.2, -12.6, {
    name: '携鹤草堂',
    label: '携鹤草堂（桂花厅）',
    plaqueText: '携鹤草堂',
    rotation: 0,
    scale: 1.08,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '俞樾题额「携鹤草堂」，前廊东西壁嵌「岩扉」「松径」砖额。',
  });

  // South shore: 枕流漱石（四面厅）
  b.add('waterside_lounge', 0.4, 9.8, {
    name: '枕流漱石',
    label: '枕流漱石（四面厅）',
    plaqueText: '枕流漱石',
    rotation: 180,
    scale: 1.02,
    roofStyle: 'xieshan',
    latticePattern: 'ice_crack',
    architecturalNote: '沙曼翁题额「枕流漱石」，四面落地长窗贴水通透如浮波上。',
  });

  // East corner: 梯形馆 + West 听秋山馆 & 静寄亭
  b.add('pavilion_fan', 12.6, -4.4, {
    name: '梯形馆',
    label: '梯形馆',
    plaqueText: '梯形馆',
    rotation: -68,
    scale: 0.94,
    roofStyle: 'juanpeng',
    architecturalNote: '因借东界斜墙异形构架，苏州园林极为罕见之梯形水轩。',
  });
  b.add('study', -12.6, -8.8, {
    name: '听秋山馆',
    label: '听秋山馆（鹤巢）',
    plaqueText: '听秋山馆',
    rotation: 72,
    scale: 0.96,
    roofStyle: 'juanpeng',
  });
  b.add('pavilion_hex', -13.2, 5.8, {
    name: '静寄亭',
    label: '静寄亭',
    plaqueText: '静寄亭',
    yOffset: 0.85,
    rotation: 35,
    scale: 0.9,
    roofStyle: 'zuanjian',
  });

  // Corridors, bridges & brick-carved gate
  b.add('corridor_straight', -15.2, -1.2, {
    name: '西坡空廊',
    rotation: 90,
    scale: 1.02,
  });
  b.add('corridor_corner', 13.4, 12.2, {
    name: '东南转廊',
    rotation: -90,
    scale: 0.95,
  });
  b.add('bridge_arch', -5.4, 4.2, {
    name: '鹤池石桥',
    rotation: 28,
    scale: 0.88,
  });
  b.add('gate_moon', 9.6, -9.8, {
    name: '岩扉松径门',
    plaqueText: '岩扉松径',
    rotation: -25,
    scale: 0.94,
  });
  b.add('wall_lattice', 14.2, 4.4, {
    name: '东廊冰裂漏窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 0.95,
  });

  // 听秋山 & pondside lake rocks
  b.add('rock_yellow_hill', -12.8, 0.8, {
    name: '听秋山假山',
    yOffset: 0.65,
    scale: 1.15,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -9.8, -4.2, {
    name: '鹤骨湖石峰',
    scale: 1.1,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 8.8, 4.2, {
    name: '东岸驳石',
    scale: 0.94,
  });

  // Flora: osmanthus, pines, bamboo, autumn maple, winter plum, spring magnolia, lotus
  b.addFromDossierFlora(
    [
      [-6.2, -13.2],
      [6.4, -13.0],
      [-14.2, 11.2],
      [8.2, 10.6],
    ],
    garden,
  );
  b.add('tree_osmanthus', -5.4, -9.6, { name: '携鹤古金桂', scale: 1.18 });
  b.add('tree_pine', -10.8, 10.2, { name: '松径百年白皮松', scale: 1.2 });
  b.add('tree_maple', -14.6, -13.6, { name: '听秋红枫', scale: 1.12 });
  b.add('tree_magnolia', 14.2, -12.6, { name: '广玉兰', scale: 1.08 });
  b.add('tree_plum', 11.8, 14.4, { name: '古腊梅', scale: 1.05 });
  b.add('bamboo_grove', -15.4, 13.8, { scale: 1.15 });
  b.add('plant_banana', 6.4, 14.2, { scale: 1.02 });
  b.add('lotus_pond', -1.8, -0.6, { name: '清池睡莲', scale: 1.15 });
  b.add('lotus_pond', 4.6, 1.4, { scale: 1.08 });

  b.add('lantern_stone', -3.6, -8.8, { scale: 0.92 });
  b.add('lantern_stone', 5.2, 8.6, { scale: 0.92 });
  b.add('stone_table', 11.8, 7.6, { scale: 0.92 });

  b.tourPath = [
    [14.6, 0],
    [12.6, -4.4],
    [9.6, -9.8],
    [0.2, -9.8],
    [-12.6, -8.8],
    [-5.4, 4.2],
    [0.4, 9.8],
    [8.8, 9.6],
  ];
  b.paintPath(
    [
      [14.6, 0],
      [9.6, -9.8],
      [0.2, -9.8],
      [-9.8, -8.8],
      [0.4, 12.8],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '携鹤草堂望四面厅',
    '对景',
    [0.2, 2.2, -10.2],
    [0.4, 2.0, 9.8],
    '自携鹤草堂前廊跨越明净瘦鹤池直望枕流漱石四面厅，空间异常清朗。',
  );
  b.addSightline(
    '岩扉门框松石池影',
    '框景',
    [12.2, 1.65, -11.4],
    [-9.8, 2.2, -4.2],
    '透过「岩扉松径」门洞框见苍松太湖石峰与瘦鹤清池。',
  );
  b.addSightline(
    '梯形馆斜眺听秋山',
    '夹景',
    [12.6, 2.0, -4.4],
    [-13.2, 2.8, 5.8],
    '自东侧异形梯形馆斜穿碧水指向听秋山巅静寄亭。',
  );
  b.addSightline(
    '冰裂漏窗透鹤池',
    '漏景',
    [14.8, 1.6, 4.4],
    [-0.4, 1.6, 0.3],
    '东廊冰裂漏窗隐透澄碧池面与睡莲游鱼。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '携鹤草堂望四面厅',
      subtitle: '清朗开阔的南北主轴视角',
      description: '立于携鹤草堂前廊，平望一池澄碧与南岸轻盈浮水的枕流漱石四面厅。',
      poeticQuote: '携鹤归来松径静，枕流坐久水云闲。',
      cameraPos: [0.2, 2.5, -9.4],
      lookAt: [0.4, 1.9, 7.5],
      mode: 'viewpoint',
    },
    {
      name: '岩扉砖额框松石',
      subtitle: '携鹤草堂前廊门洞框景',
      description: '从「岩扉松径」门洞望向庭院，苍劲黑松与太湖石峭壁恰好构成鹿门栖隐诗画。',
      poeticQuote: '忽到庞公栖隐处，岩扉松径长寂寥。',
      cameraPos: [12.8, 1.65, -11.8],
      lookAt: [-7.5, 2.0, -2.5],
      mode: 'framing',
    },
    {
      name: '听秋山馆斜瞰瘦鹤池',
      subtitle: '高视点俯览清池与梯形水轩',
      description: '自西侧听秋山高处斜瞰，瘦鹤形池水明镜般铺展，四面厅与梯形馆错落生姿。',
      cameraPos: [-13.8, 9.8, 9.6],
      lookAt: [0.5, 1.8, -0.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 3. 北半园 (beiban-yuan) — 20x20 东方留白哲学名园
//    标志性“半”意象：怀云半亭 + 五曲半廊 + 贴水半桥 + 2.5层且住为佳楼 + 知足轩 + 半波舫
// ============================================================================

function buildBeibanyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('bby', 20, 1.5, 'paving');

  // Narrow north-south mirror pond east of center
  b.paintEllipseWorld(1.8, 0.4, 5.2, 7.4, 'water', 0.1, 1.7);
  // Moss pockets & SW rockery mound
  b.paintEllipseWorld(-8.2, 8.2, 3.2, 2.8, 'mound', 0.12, 2.3);
  b.paintEllipseWorld(-8.8, -8.8, 3.4, 3.0, 'moss', 0.08, 1.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '北半园',
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // North 2.5-story tower: 且住为佳楼（二层半重檐藏书楼）
  b.add('tower', 1.6, -10.4, {
    name: '且住为佳楼',
    label: '二层半重檐藏书楼（且住为佳楼）',
    plaqueText: '且住为佳',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '国内古建孤例「二层半」重檐楼阁，取苏轼诗意额「且住为佳」。',
  });

  // West main hall: 知足轩（半园草堂）
  b.add('hall_main', -8.6, -1.2, {
    name: '知足轩（半园草堂）',
    label: '知足轩（半园草堂）',
    plaqueText: '半园草堂',
    rotation: 90,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '悬俞樾「半园草堂」匾与「园虽得半、事不求全」名联。',
  });

  // East wall half-pavilion: 怀云亭（半亭）
  b.add('pavilion_half', 11.2, -1.2, {
    name: '怀云亭（半亭）',
    label: '怀云亭（半亭）',
    plaqueText: '怀云亭',
    rotation: -90,
    scale: 0.98,
    roofStyle: 'xieshan',
    architecturalNote: '依东墙仅建半座之四角半亭，水影补半恰成圆满。',
  });

  // East five-bend half-corridor (五曲半廊) & Half-boat (半波舫) & Half-bridge (贴水半桥)
  b.add('corridor_straight', 11.2, -6.6, {
    name: '五曲半廊·北段',
    label: '五曲半廊',
    rotation: 90,
    scale: 0.85,
  });
  b.add('corridor_straight', 11.2, 4.2, {
    name: '五曲半廊·南段',
    rotation: 90,
    scale: 0.88,
  });
  b.add('corridor_corner', 10.6, 9.8, {
    name: '五曲半廊折角',
    rotation: -90,
    scale: 0.86,
  });
  b.add('stone_boat', -4.6, 5.2, {
    name: '半波舫',
    label: '半波舫',
    plaqueText: '半波舫',
    rotation: 52,
    scale: 0.82,
    timberFinish: 'nanmu',
    architecturalNote: '贴水探波之半截画舫，借镜池倒影补全船身。',
  });
  b.add('bridge_arch', 1.8, 8.2, {
    name: '贴水半桥',
    label: '贴水半桥',
    rotation: 0,
    scale: 0.78,
    architecturalNote: '低伏水面之青石半桥，半实半虚成圆满桥影。',
  });

  // Internal half-moon gate & lattice wall
  b.add('gate_moon', -4.8, -7.2, {
    name: '半月洞门',
    plaqueText: '知足',
    rotation: 45,
    scale: 0.86,
  });
  b.add('wall_lattice', 7.4, -7.4, {
    name: '半廊海棠花窗',
    rotation: 45,
    latticePattern: 'begonia',
    scale: 0.88,
  });

  // Rockeries & flora (kept clear of framing sightline from 7.4,-7.4 -> 11.2,-1.2)
  b.add('rock_taihu_peak', 8.4, 3.6, {
    name: '怀云奇石',
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_yellow_hill', -8.2, 8.4, {
    name: '南庭假山',
    yOffset: 0.45,
    scale: 0.96,
    rockeryType: '湖石黄石并用',
  });
  b.add('rock_scatter', -4.8, -4.4, {
    name: '北岸驳石',
    scale: 0.86,
  });

  b.addFromDossierFlora(
    [
      [-10.6, -9.8],
      [9.5, -10.8],
      [-11.2, 11.0],
      [7.6, 11.2],
    ],
    garden,
  );
  b.add('tree_plum', 9.2, -10.6, { name: '春光腊梅', scale: 1.02 });
  b.add('tree_osmanthus', -5.6, -11.0, { name: '百年古桂', scale: 1.05 });
  b.add('tree_magnolia', -11.2, 4.4, { name: '古紫藤玉兰', scale: 1.02 });
  b.add('tree_maple', 8.6, 7.6, { name: '红枫', scale: 1.0 });
  b.add('tree_pine', -7.8, -5.8, { scale: 1.04 });
  b.add('bamboo_grove', 11.4, 11.4, { scale: 1.06 });
  b.add('plant_banana', -11.4, -5.8, { scale: 0.98 });
  b.add('lotus_pond', 1.8, -0.4, { name: '半池睡莲', scale: 0.96 });
  b.add('lotus_pond', 2.4, 3.6, { scale: 0.9 });

  b.add('lantern_stone', -1.8, 7.8, { scale: 0.86 });
  b.add('lantern_stone', 7.4, -2.4, { scale: 0.86 });
  b.add('stone_table', -3.8, -10.8, { scale: 0.86 });

  b.tourPath = [
    [0, 12.2],
    [1.8, 8.2],
    [-4.6, 5.2],
    [-5.6, -1.2],
    [-4.8, -7.2],
    [1.6, -7.2],
    [8.2, -1.2],
    [8.4, 7.2],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [-5.6, 2.5],
      [-4.8, -7.2],
      [8.2, -1.2],
      [8.2, 9.8],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '半桥北望二层半楼',
    '对景',
    [1.8, 2.0, 8.2],
    [1.6, 4.2, -10.4],
    '自贴水半桥北望且住为佳楼、怀云半亭与半波舫在水面双倍成影。',
  );
  b.addSightline(
    '五曲半廊花窗框半亭',
    '框景',
    [5.6, 1.65, -9.2],
    [11.2, 2.2, -1.2],
    '透过东侧半廊花窗望向怀云半亭飞檐与粉墙倒影。',
  );
  b.addSightline(
    '半月洞门透半园草堂',
    '漏景',
    [-2.4, 1.65, -9.2],
    [-8.6, 2.0, -1.2],
    '经北庭半月洞门隐约望见知足轩檐角与太湖奇石。',
  );
  b.addSightline(
    '半波舫沿池望楼',
    '夹景',
    [-4.6, 1.8, 5.2],
    [1.6, 3.8, -10.4],
    '坐于半波舫船舱，半亭与草堂夹水引导视线直指二层半高楼。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '半桥北望二层半楼',
      subtitle: '实半虚全的镜池经典全景',
      description: '立于贴水半桥之上北望，二层半重檐楼阁、半波舫与怀云半亭在如镜池水中双倍成影。',
      poeticQuote: '园虽得半身有余闲便觉天空海阔，事不求全心常知足自然气静神怡。',
      cameraPos: [1.6, 2.2, 10.4],
      lookAt: [0.5, 2.4, -3.5],
      mode: 'viewpoint',
    },
    {
      name: '五曲半廊框半亭',
      subtitle: '依墙半廊与怀云半亭框景',
      description: '从半廊花窗斜望依粉墙而立的怀云半亭，半边飞檐与粉墙如剪纸般印在白墙之上。',
      poeticQuote: '奇石尽含千古秀，春光欲上万年枝。',
      cameraPos: [5.6, 1.65, -9.2],
      lookAt: [11.2, 2.1, -1.2],
      mode: 'framing',
    },
    {
      name: '且住为佳楼俯瞰半园',
      subtitle: '高视点总览半园水墨留白',
      description: '自二层半藏书楼高处俯视，半池澄碧居于粉墙黛瓦怀抱之中，寸土留白尽得东方禅意。',
      cameraPos: [-9.2, 9.4, -9.6],
      lookAt: [0.6, 1.8, 0.8],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 4. 南半园 (nanban-yuan) — 28x28 清初大黄石绝壁名园
//    北东雄伟半园黄石山崖 + 南弯碧池 + 半园草堂/四宜楼 + 不系舟 + 还读书斋 + 重檐双亭(风亭/高亭)
// ============================================================================

function buildNanbanyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('nby', 28, 1.5, 'paving');

  // Grand north-east yellow-stone cliff mound (半园黄石山)
  b.paintEllipseWorld(6.8, -10.8, 9.4, 6.2, 'mound', 0.16, 2.2);
  b.paintEllipseWorld(-3.6, -12.0, 5.0, 3.8, 'mound', 0.14, 3.1);
  // South winding pond (~18% water)
  b.paintEllipseWorld(0.6, 2.2, 11.8, 6.6, 'water', 0.14, 1.9);
  b.paintEllipseWorld(-8.2, -1.0, 4.8, 3.8, 'water', 0.13, 3.4);
  // Quiet moss gardens
  b.paintEllipseWorld(-13.8, 12.6, 5.2, 4.8, 'moss', 0.1, 1.6);
  b.paintEllipseWorld(15.2, 6.8, 3.8, 3.6, 'moss', 0.08, 2.5);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '史氏半园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South halls: 半园草堂 & 四宜楼 + secluded 还读书斋 courtyard
  b.add('hall_main', 2.4, 14.2, {
    name: '半园草堂',
    label: '半园草堂',
    plaqueText: '半园草堂',
    rotation: 180,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '临池面山主厅，悬俞樾名联，正对雄伟清初黄石绝壁。',
  });
  b.add('tower', 13.6, 13.2, {
    name: '四宜楼',
    label: '四宜楼',
    plaqueText: '四宜楼',
    rotation: -145,
    scale: 1.0,
    roofStyle: 'xieshan',
    architecturalNote: '春夏秋冬四时皆宜之观景重楼。',
  });
  b.add('study', -13.8, 13.0, {
    name: '还读书斋',
    label: '还读书斋',
    plaqueText: '还读书斋',
    rotation: 145,
    scale: 0.96,
    roofStyle: 'juanpeng',
    architecturalNote: '史氏藏书攻读幽院，与山水主景区动静相分。',
  });

  // Iconic Double-Eaved Twin Cliff Pavilions (重檐双亭：风亭 / 高亭)
  b.add('pavilion_square', 6.8, -11.4, {
    name: '高亭（重檐亭）',
    label: '重檐双亭 · 高亭',
    plaqueText: '高亭',
    yOffset: 2.05,
    rotation: 12,
    scale: 1.0,
    roofStyle: 'xieshan',
    timberFinish: 'vermilion',
    architecturalNote: '雄峙黄石假山绝顶之重檐高亭，飞檐双叠如鹰隼临风。',
  });
  b.add('pavilion_hex', -3.4, -12.4, {
    name: '风亭（重檐亭）',
    label: '重檐双亭 · 风亭',
    plaqueText: '风亭',
    yOffset: 1.45,
    rotation: -18,
    scale: 0.92,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '与高亭并峙山崖，成南半园标志性「重檐双亭」天际线。',
  });

  // Waterside 不系舟 & 双荫轩 + zigzag bridge + mountain-climbing corridor
  b.add('stone_boat', -11.2, 2.0, {
    name: '不系舟',
    label: '不系舟',
    plaqueText: '不系舟',
    rotation: 26,
    scale: 1.02,
    timberFinish: 'nanmu',
    architecturalNote: '典出庄子「泛若不系之舟」，贴水泊于池西湾畔。',
  });
  b.add('waterside_lounge', 13.6, 2.2, {
    name: '双荫轩',
    label: '双荫轩（挹爽轩）',
    plaqueText: '双荫轩',
    rotation: -90,
    scale: 0.96,
  });
  b.add('bridge_zigzag', -0.4, 2.4, {
    name: '碧池曲桥',
    rotation: 10,
    scale: 1.06,
  });
  b.add('corridor_straight', 16.4, -4.6, {
    name: '爬山游廊',
    rotation: 90,
    scale: 1.12,
  });
  b.add('gate_moon', -7.8, 10.2, {
    name: '还读幽院门',
    plaqueText: '还读',
    rotation: 42,
    scale: 0.92,
  });
  b.add('wall_lattice', -8.4, 15.6, {
    name: '书斋冰裂花窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 0.92,
  });

  // Grand Yellow-Stone Cliff Range (半园黄石山) cleanly separated from pavilions
  b.add('rock_yellow_hill', 2.4, -7.2, {
    name: '半园黄石山主崖',
    label: '半园黄石山',
    yOffset: 0.75,
    scale: 1.44,
    rockeryType: '黄石',
    architecturalNote: '清初顺治间叠山大师遗作，大型黄石壁立千仞、绝壁悬崖。',
  });
  b.add('rock_yellow_hill', 11.4, -7.8, {
    name: '黄石东崖峭壁',
    yOffset: 0.7,
    scale: 1.32,
    rockeryType: '黄石',
  });
  b.add('rock_yellow_hill', -7.4, -9.2, {
    name: '黄石西峰',
    yOffset: 0.55,
    scale: 1.2,
    rockeryType: '黄石',
  });
  b.add('rock_cave', 6.8, -5.2, {
    name: '黄石山腹幽洞',
    yOffset: 0.35,
    scale: 1.12,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', -12.6, -5.8, {
    name: '西北孤峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 12.0, -2.4, {
    name: '山脚驳石',
    scale: 1.0,
  });

  // Ancient mountain trees & four-season flora
  b.addFromDossierFlora(
    [
      [-5.6, 15.8],
      [9.4, 15.6],
      [-15.8, -9.6],
      [14.8, -13.2],
    ],
    garden,
  );
  b.add('tree_pine', 1.6, -12.4, { name: '崖顶古松', yOffset: 1.25, scale: 1.25 });
  b.add('tree_maple', 13.6, -10.8, { name: '绝壁丹枫', yOffset: 0.8, scale: 1.22 });
  b.add('tree_maple', -14.6, -4.8, { name: '池西红枫', scale: 1.15 });
  b.add('tree_osmanthus', -11.6, 16.8, { name: '百年古桂', scale: 1.16 });
  b.add('tree_magnolia', 8.2, 16.8, { name: '白玉兰', scale: 1.12 });
  b.add('tree_plum', -7.2, -13.6, { name: '寒梅', scale: 1.1 });
  b.add('tree_willow', -13.6, 6.4, { scale: 1.18 });
  b.add('bamboo_grove', -16.8, 16.2, { scale: 1.22 });
  b.add('lotus_pond', -3.2, 1.2, { scale: 1.2 });
  b.add('lotus_pond', 4.8, 3.2, { scale: 1.18 });

  b.add('lantern_stone', -1.8, 10.6, { scale: 0.95 });
  b.add('lantern_stone', 6.8, 10.2, { scale: 0.95 });
  b.add('stone_table', -14.8, 8.8, { scale: 0.95 });

  b.tourPath = [
    [0, 17.8],
    [2.4, 11.4],
    [-7.8, 10.2],
    [-11.8, 8.8],
    [-11.2, 2.0],
    [-0.4, 2.4],
    [13.6, 2.2],
    [14.4, -4.6],
    [6.8, -11.4],
  ];
  b.paintPath(
    [
      [0, 17.8],
      [2.4, 11.4],
      [-7.8, 10.2],
      [-11.8, 6.2],
      [13.6, 2.2],
      [14.4, -4.6],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '草堂正望黄石绝壁',
    '对景',
    [2.4, 2.2, 11.8],
    [6.8, 4.5, -11.4],
    '跨澄池仰观壁立千仞的清初半园黄石山与峰巅重檐高亭。',
  );
  b.addSightline(
    '还读门框不系舟与峭崖',
    '框景',
    [-10.4, 1.65, 12.2],
    [2.4, 2.6, -7.2],
    '自还读幽院门洞斜望，池面波光与半园黄石峭崖框入门景之中。',
  );
  b.addSightline(
    '爬山廊引向重檐双亭',
    '夹景',
    [16.4, 1.8, -4.6],
    [6.8, 4.2, -11.4],
    '沿东壁爬山游廊拾级而上，视线顺崖壁直抵重檐高亭。',
  );
  b.addSightline(
    '还读幽院门透景',
    '漏景',
    [-7.8, 1.65, 10.2],
    [2.4, 2.2, 14.2],
    '穿过还读书斋圆门，透望南岸半园草堂与碧池。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '草堂正望黄石绝壁',
      subtitle: '清初大黄石假山与重檐高亭主景',
      description: '立于半园草堂月台，跨澄池直面壁立如削的清初黄石假山与峰巅重檐双亭。',
      poeticQuote: '石峰雄峙，池水澄碧，取止足不盈之义也。',
      cameraPos: [1.5, 2.5, 10.2],
      lookAt: [3.2, 3.2, -7.5],
      mode: 'viewpoint',
    },
    {
      name: '不系舟长窗框峭崖',
      subtitle: '幽院圆门框景碧池峭崖',
      description: '自还读幽院月洞门内斜望，碧池、不系舟与赭黄石壁及重檐亭角跃然眼前。',
      poeticQuote: '园虽得半，身有余闲便觉天空海阔。',
      cameraPos: [-10.2, 1.65, 12.2],
      lookAt: [2.4, 2.4, -5.5],
      mode: 'framing',
    },
    {
      name: '重檐高亭俯瞰城南',
      subtitle: '黄石主峰之巅高视点',
      description: '登临黄石假山绝顶重檐亭，俯视一泓明池、半园草堂与还读书斋。',
      cameraPos: [13.5, 11.8, -13.5],
      lookAt: [-0.5, 1.8, 1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 5. 朴园 (pu-yuan) — 28x28 民国中西合璧名园
//    宽广中心水池 + 临池四面厅 + 民国中西合璧主楼 + 湖畔水榭花厅 + 石包土大假山 + 九曲石板桥
// ============================================================================

function buildPuyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('py', 28, 1.5, 'paving');

  // Spacious central pool
  b.paintEllipseWorld(-0.4, 0.4, 10.6, 7.6, 'water', 0.13, 2.5);
  // NW 石包土大假山 mound + moss glades
  b.paintEllipseWorld(-12.4, -10.2, 5.8, 5.0, 'mound', 0.15, 1.9);
  b.paintEllipseWorld(12.2, 10.8, 5.2, 4.2, 'moss', 0.08, 2.7);
  b.paintEllipseWorld(12.2, -11.8, 4.6, 3.8, 'moss', 0.08, 1.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '朴园',
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // North shore: 临池四面厅
  b.add('hall_main', 1.2, -12.2, {
    name: '临池四面厅',
    label: '临池四面厅',
    plaqueText: '临池四面厅',
    rotation: 0,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    architecturalNote: '苏式四面落地长窗巧镶民国彩色压花玻璃，古典与海派共振。',
  });

  // South border: 民国中西合璧主楼
  b.add('tower', 3.4, 14.4, {
    name: '民国中西合璧主楼',
    label: '民国中西合璧主楼',
    plaqueText: '朴园主楼',
    rotation: 180,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '兼采中式歇山瓦顶与西式拱券窗廊、宽大阳台，海派实业家宅园典范。',
  });

  // East & SW: 湖畔水榭 & 清芬室花厅
  b.add('waterside_lounge', 12.2, -0.4, {
    name: '湖畔水榭',
    label: '湖畔水榭',
    plaqueText: '清芬水榭',
    rotation: -90,
    scale: 1.0,
    roofStyle: 'juanpeng',
  });
  b.add('hall_mandarin', -12.4, 11.8, {
    name: '花厅（清芬室）',
    label: '清芬室花厅',
    plaqueText: '清芬室',
    rotation: 145,
    scale: 0.98,
    timberFinish: 'nanmu',
  });

  // NW Rockery hill pavilion + Zigzag stone bridge
  b.add('pavilion_hex', -12.2, -10.4, {
    name: '朴山亭',
    label: '石山山亭',
    plaqueText: '朴山亭',
    yOffset: 1.25,
    rotation: 35,
    scale: 0.94,
    roofStyle: 'zuanjian',
  });
  b.add('bridge_zigzag', -0.4, 0.8, {
    name: '九曲石板桥',
    label: '九曲石板桥',
    rotation: 10,
    scale: 1.06,
  });

  // Corridors & gates
  b.add('corridor_straight', 15.8, -6.2, {
    name: '东岸游廊',
    rotation: 90,
    scale: 1.12,
  });
  b.add('corridor_corner', -15.6, 2.2, {
    name: '西岸折廊',
    rotation: 90,
    scale: 0.98,
  });
  b.add('gate_begonia', -6.8, 10.6, {
    name: '清芬海棠门',
    plaqueText: '抱朴',
    rotation: 42,
    scale: 0.96,
  });
  b.add('wall_lattice', 8.8, -8.2, {
    name: '菱格彩窗廊壁',
    rotation: -35,
    latticePattern: 'rhombus',
    scale: 0.94,
  });

  // 石包土大假山 & lake rocks
  b.add('rock_yellow_hill', -11.4, -5.6, {
    name: '石包土大假山',
    yOffset: 0.65,
    scale: 1.32,
    rockeryType: '湖石黄石并用',
    architecturalNote: '内实黄土以养百年雪松香樟，外缀太湖石与黄石营造峻峰洞壑。',
  });
  b.add('rock_yellow_hill', -7.2, -13.4, {
    name: '北坡叠石',
    yOffset: 0.55,
    scale: 1.12,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 8.2, -8.4, {
    name: '东池太湖峰',
    scale: 1.15,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -6.8, 7.2, {
    name: '西南岸湖石',
    scale: 0.96,
  });

  // Dossier flora
  b.addFromDossierFlora(
    [
      [-4.8, -14.4],
      [8.6, -14.0],
      [15.2, 12.6],
      [-15.8, 15.6],
    ],
    garden,
  );
  b.add('tree_pine', -15.6, -12.6, { name: '百年雪松', yOffset: 0.9, scale: 1.28 });
  b.add('tree_magnolia', 9.6, 13.8, { name: '百年广玉兰', scale: 1.22 });
  b.add('tree_osmanthus', -4.2, 15.4, { name: '老桂花', scale: 1.15 });
  b.add('tree_maple', 14.8, 5.2, { name: '秋色红枫', scale: 1.16 });
  b.add('tree_willow', -12.4, 3.6, { scale: 1.18 });
  b.add('tree_plum', 15.8, -13.2, { scale: 1.1 });
  b.add('bamboo_grove', -16.8, -3.2, { scale: 1.2 });
  b.add('lotus_pond', -4.2, -1.6, { scale: 1.2 });
  b.add('lotus_pond', 4.6, 1.8, { scale: 1.18 });

  b.add('lantern_stone', 1.4, -7.8, { scale: 0.95 });
  b.add('lantern_stone', 2.4, 9.0, { scale: 0.95 });
  b.add('stone_table', 14.2, 11.8, { scale: 0.95 });

  b.tourPath = [
    [0, 17.6],
    [-6.8, 10.6],
    [-10.2, 8.2],
    [-0.4, 0.8],
    [12.2, -0.4],
    [1.2, -8.8],
    [-8.5, -9.8],
  ];
  b.paintPath(
    [
      [0, 17.6],
      [-6.8, 10.6],
      [-10.2, 4.5],
      [12.2, -0.4],
      [1.2, -9.2],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '洋楼北望四面厅与曲桥',
    '对景',
    [3.4, 3.2, 11.5],
    [1.2, 2.2, -12.2],
    '自民国中西合璧主楼阳台越过碧池九曲桥，直望北岸苏式临池四面厅。',
  );
  b.addSightline(
    '花门框见湖畔水榭',
    '框景',
    [-9.2, 1.65, 11.8],
    [12.2, 2.0, -0.4],
    '透过海棠花门将九曲石桥与东岸湖畔水榭框于画中。',
  );
  b.addSightline(
    '菱格彩窗透石包土山',
    '漏景',
    [8.8, 1.65, -8.2],
    [-12.2, 3.2, -10.4],
    '透过彩玻菱格花窗眺望池外石包土大假山与山亭。',
  );
  b.addSightline(
    '朴山亭俯瞰桃花坞',
    '借景',
    [-12.2, 3.6, -10.4],
    [3.4, 3.6, 14.4],
    '立于西北假山山亭俯览碧波曲桥与海派洋楼天际线。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '曲桥回望四面厅',
      subtitle: '碧池曲桥与中西建筑全景',
      description: '立于池南岸回望，苏式飞檐四面厅与掩映在雪松玉兰间的民国建筑倒映碧波。',
      poeticQuote: '海派风华入旧吴，彩窗花影映清渠。',
      cameraPos: [-6.2, 2.5, 8.8],
      lookAt: [1.2, 2.2, -4.5],
      mode: 'viewpoint',
    },
    {
      name: '彩玻花窗透山水',
      subtitle: '四面厅民国彩色玻璃框景',
      description: '透过东侧花窗眺望池外石包土假山与绿树，光斑斑斓如流动油画。',
      poeticQuote: '见素抱朴，一池松石守素心。',
      cameraPos: [10.4, 1.75, -9.2],
      lookAt: [-9.5, 2.4, -7.5],
      mode: 'framing',
    },
    {
      name: '石山亭巅瞰桃花坞',
      subtitle: '石包土假山制高点鸟瞰',
      description: '自西北石包土大假山山亭俯瞰全园，池水曲桥、中西厅楼铺陈眼前。',
      cameraPos: [-13.6, 11.2, -12.6],
      lookAt: [0.5, 1.8, 0.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 6. 柴园 (chai-yuan) — 26x26 东宅西园豪门典范
//    东路 courtyard_hall 仁至堂/堂楼 + 西园留余堂(楠木厅)/超大鸳鸯厅/矩形碧池/西池三面环水船舫
// ============================================================================

function buildChaiyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('chy', 26, 1.5, 'paving');

  // West Garden central rectangular pond (leaving west dock peninsula so water rings 3 sides of 船舫)
  b.fillRect(7, 3, 18, 12, 'water');
  b.fillRect(11, 2, 14, 4, 'paving');
  // NW rockery mound & mossy courtyard pockets
  b.paintEllipseWorld(-13.8, -6.2, 2.8, 2.6, 'mound', 0.12, 2.2);
  b.paintEllipseWorld(-13.5, 9.2, 3.6, 3.4, 'moss', 0.08, 1.5);
  b.paintEllipseWorld(12.8, 2.2, 3.8, 3.6, 'moss', 0.08, 2.8);

  b.addPerimeterWalls({
    moonGateOn: 'east',
    moonGatePlaque: '嘉门善祥',
    latticePattern: 'begonia',
    useCloudWalls: false,
  });

  // East Mansion Axis (东宅礼制四进): 仁至堂 & 堂楼
  b.add('hall_main', 11.2, 10.8, {
    name: '仁至堂',
    label: '仁至堂（东宅主厅）',
    plaqueText: '仁至堂',
    rotation: 180,
    scale: 1.04,
    roofStyle: 'yingshan',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '东宅四进礼宾正厅，梁雕「李白荣归图」，规制严整厚重。',
  });
  b.add('tower', 11.2, -10.5, {
    name: '东宅堂楼',
    label: '嘉门善祥堂楼',
    plaqueText: '嘉门善祥',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '堂前砖雕门楼镌顾文彬题「嘉门善祥」，见证顾柴两家雅谊。',
  });

  // Dividing axis wall between East Mansion & West Garden
  b.add('wall_lattice', 3.4, -7.2, {
    name: '宅园花格界墙',
    rotation: 90,
    latticePattern: 'begonia',
    scale: 1.0,
  });
  b.add('gate_moon', 3.4, 0.2, {
    name: '嘉门善祥门楼',
    plaqueText: '嘉门善祥',
    rotation: 90,
    scale: 0.98,
  });
  b.add('wall_lattice', 3.4, 7.6, {
    name: '西园海棠漏窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 1.0,
  });

  // West Garden: 留余堂 (全楠木厅) + 超大鸳鸯厅 + 三面环水船舫 + 藏书楼
  b.add('hall_main', -5.4, -12.6, {
    name: '留余堂',
    label: '留余堂（全楠木厅）',
    plaqueText: '留余堂',
    rotation: 0,
    scale: 1.08,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '通体金丝楠木筑就，大梁透雕「孔子读书图」「竹林七贤图」「状元游街图」。',
  });
  b.add('hall_mandarin', -5.4, 13.0, {
    name: '鸳鸯厅',
    label: '超大双作鸳鸯厅',
    plaqueText: '鸳鸯厅',
    rotation: 180,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '建筑面积近四百平米，南扁北圆双梁架结构为苏园罕见孤例。',
  });
  b.add('stone_boat', -11.4, 0.2, {
    name: '西池船舫',
    label: '船舫（三面环水旱船）',
    plaqueText: '西园船舫',
    rotation: 90,
    scale: 0.98,
    timberFinish: 'nanmu',
    architecturalNote: '泊于西池西岸，北东三面环抱清波，前舱敞朗、后舱二层登高。',
  });
  b.add('tower', -14.2, -12.0, {
    name: '藏书楼',
    label: '柴园藏书楼',
    plaqueText: '藏书楼',
    rotation: 22,
    scale: 0.92,
    roofStyle: 'yingshan',
    visualVariant: 'courtyard_hall',
  });

  b.add('corridor_straight', 1.4, -1.6, {
    name: '西园东廊',
    rotation: 90,
    scale: 1.02,
  });
  b.add('bridge_arch', -3.4, 0.2, {
    name: '池心小石桥',
    rotation: 90,
    scale: 0.85,
  });

  // Rockeries & flora
  b.add('rock_yellow_hill', -14.2, -6.2, {
    name: '船舫北假山',
    yOffset: 0.45,
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -2.4, -7.8, {
    name: '留余堂峰石',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -13.8, 6.2, {
    name: '船舫南驳石',
    scale: 0.94,
  });

  b.addFromDossierFlora(
    [
      [-10.2, -14.2],
      [-0.6, -14.0],
      [-14.8, 12.6],
      [7.2, 1.8],
    ],
    garden,
  );
  b.add('tree_osmanthus', 7.4, -4.6, { name: '东宅百年金桂', scale: 1.18 });
  b.add('tree_magnolia', 14.8, 4.2, { name: '白玉兰', scale: 1.15 });
  b.add('tree_maple', -14.8, -3.2, { name: '红枫', scale: 1.14 });
  b.add('tree_plum', 7.6, 5.2, { name: '古腊梅', scale: 1.1 });
  b.add('tree_pine', 14.6, -14.8, { scale: 1.18 });
  b.add('bamboo_grove', -15.6, 8.8, { scale: 1.2 });
  b.add('bamboo_grove', 15.6, -3.2, { scale: 1.15 });
  b.add('plant_banana', 1.2, 14.2, { scale: 1.08 });
  b.add('lotus_pond', -5.4, -4.2, { scale: 1.14 });
  b.add('lotus_pond', -5.2, 4.6, { scale: 1.1 });

  b.add('lantern_stone', -2.2, 8.2, { scale: 0.92 });
  b.add('lantern_stone', 7.2, 7.4, { scale: 0.92 });
  b.add('stone_table', 11.2, 1.8, { scale: 0.92 });

  b.tourPath = [
    [11.2, 15.2],
    [11.2, 1.8],
    [3.4, 0.2],
    [-3.4, 0.2],
    [-11.4, 0.2],
    [-5.4, -8.8],
    [-5.4, 9.2],
  ];
  b.paintPath(
    [
      [11.2, 15.2],
      [11.2, -5.5],
      [3.4, 0.2],
      [-5.4, -8.8],
      [-5.4, 9.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '留余堂南望鸳鸯厅',
    '对景',
    [-5.4, 2.2, -10.2],
    [-5.4, 2.2, 13.0],
    '全楠木留余堂隔矩形碧池正对南侧超大双作鸳鸯厅。',
  );
  b.addSightline(
    '船舫雕窗框西园湖石',
    '框景',
    [-11.4, 1.9, 0.2],
    [-2.4, 2.2, -7.8],
    '自三面环水船舫花格长窗望出，清池微波与太湖峰石恰好入框。',
  );
  b.addSightline(
    '嘉门善祥透入西园',
    '漏景',
    [6.2, 1.65, 0.2],
    [-11.4, 2.0, 0.2],
    '穿过宅园界墙门洞，东宅礼制骤然转为西园水舫清波。',
  );
  b.addSightline(
    '藏书楼俯瞰双轴宅园',
    '借景',
    [-14.2, 4.6, -12.0],
    [11.2, 2.4, 10.8],
    '登藏书楼远眺东宅四进仁至堂与西园清池全景。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '留余堂南望船舫池',
      subtitle: '楠木厅前揽西园水景与鸳鸯厅',
      description: '立于全楠木留余堂前廊南望，碧池环绕三面环水船舫，对岸超大鸳鸯厅黛瓦恢弘。',
      poeticQuote: '东宅礼仪存古训，西园山水助清吟。',
      cameraPos: [-3.8, 2.4, -8.8],
      lookAt: [-6.8, 2.0, 4.5],
      mode: 'viewpoint',
    },
    {
      name: '船舫雕窗框假山',
      subtitle: '山水鱼鸟长窗透景画框',
      description: '从嘉门善祥界墙侧望入西园，船舫、碧池与留余堂太湖石峰恰好镶嵌于画框之内。',
      poeticQuote: '嘉门善祥留鸿迹，百年老宅续弦篇。',
      cameraPos: [6.4, 1.65, 0.2],
      lookAt: [-8.5, 2.0, 0.2],
      mode: 'framing',
    },
    {
      name: '藏书楼高瞰东宅西园',
      subtitle: '楼阁视点总览双轴宅园',
      description: '自藏书楼二层凭栏俯瞰，东路深宅端庄规整，西园碧池船舫错落玲珑。',
      cameraPos: [-15.8, 10.6, -14.2],
      lookAt: [1.5, 1.8, 0.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 7. 织造署旧址 (zhizaoshu-jiuzhi) — 22x22 皇家行宫遗园与瑞云峰
//    东路清代官署头门/仪门/多祉轩(courtyard_hall) + 西侧规整青石栏杆方池托举5米北宋瑞云峰
// ============================================================================

function buildZhizaoshuJiuzhi(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zzs', 22, 1.5, 'paving');

  // West regular bluestone-railing square pool cradling towering 5m 瑞云峰
  b.fillRect(6, 3, 15, 11, 'water');
  // Central stone Sumeru pedestal island inside the square pool so 瑞云峰 sits dry on its plinth
  b.fillRect(10, 6, 11, 7, 'paving');
  // East courtyard moss beds
  b.paintEllipseWorld(11.8, -4.2, 2.8, 2.6, 'moss', 0.06, 1.4);
  b.paintEllipseWorld(-12.5, -10.8, 2.6, 2.2, 'mound', 0.08, 2.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '织造署旧址',
    latticePattern: 'rhombus',
    useCloudWalls: false,
  });

  // East Qing Official Gates & Halls (courtyard_hall variant)
  b.add('hall_main', 9.2, 10.8, {
    name: '织造署头门',
    label: '织造署头门',
    plaqueText: '织造署',
    rotation: 180,
    scale: 0.96,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '清同治十年依内务府规制重建之头门，面阔三间硬山造。',
  });
  b.add('gate_moon', 9.2, 3.2, {
    name: '织造署仪门',
    label: '织造署仪门与龙井',
    plaqueText: '仪门',
    rotation: 0,
    scale: 1.0,
    architecturalNote: '仪门东侧犹存镌刻龙纹残迹的清代皇家龙井。',
  });
  b.add('tower', 9.2, -10.4, {
    name: '振华堂',
    label: '振华堂及历史校园建筑',
    plaqueText: '振华堂',
    rotation: 0,
    scale: 0.96,
    roofStyle: 'yingshan',
    visualVariant: 'courtyard_hall',
    architecturalNote: '百年名校苏州十中历史建筑，与皇家行宫遗迹共生。',
  });

  // Dividing corridor/lattice wall between East official axis & West Ruiyun Pool
  b.add('wall_lattice', 3.4, -5.2, {
    name: '行宫官署花墙',
    rotation: 90,
    latticePattern: 'rhombus',
    scale: 0.95,
  });
  b.add('gate_begonia', 3.4, 0.2, {
    name: '瑞云行宫花门',
    plaqueText: '瑞云祥气',
    rotation: 90,
    scale: 0.95,
  });
  b.add('wall_lattice', 3.4, 5.6, {
    name: '清代御碑漏窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 0.95,
  });

  // West Square Mirror Pool & Towering 5.12m North Song 瑞云峰 + 多祉轩 + 西园碑廊
  b.add('rock_taihu_peak', -6.0, 0.0, {
    name: '瑞云峰',
    label: '瑞云峰 · 江南第一花石纲奇峰',
    scale: 1.62,
    rockeryType: '太湖石',
    architecturalNote: '北宋徽宗花石纲绝品，高5.12米、孔窍千百，青石须弥座托立明池正中。',
  });
  b.add('hall_mandarin', -6.0, -11.4, {
    name: '多祉轩',
    label: '多祉轩（清代行宫厅轩）',
    plaqueText: '多祉轩',
    rotation: 0,
    scale: 0.98,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '毗邻瑞云峰石池，康乾南巡行宫余绪厅轩。',
  });
  b.add('corridor_straight', -13.2, 0.0, {
    name: '西园碑廊',
    label: '西园碑廊（《织造经制记》）',
    plaqueText: '织造经制',
    rotation: 90,
    scale: 1.15,
    architecturalNote: '嵌顺治《织造经制记》及乾隆同治重修碑记。',
  });
  b.add('pavilion_square', -11.8, 10.6, {
    name: '御碑亭',
    plaqueText: '御碑亭',
    rotation: 45,
    scale: 0.88,
    roofStyle: 'zuanjian',
  });
  b.add('stepping_stones', -6.0, 4.6, {
    name: '青石栏池步汀',
    rotation: 90,
    scale: 0.82,
  });

  // Supporting rocks & ancient campus trees
  b.add('rock_yellow_hill', -12.4, -10.8, {
    name: '西北石屏',
    yOffset: 0.35,
    scale: 1.0,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -1.8, 6.2, {
    name: '石池角石',
    scale: 0.9,
  });

  b.addFromDossierFlora(
    [
      [-1.4, -10.8],
      [-10.6, -7.8],
      [12.8, 6.8],
      [5.4, 12.6],
    ],
    garden,
  );
  b.add('tree_maple', -13.4, -5.8, { name: '百年古银杏', scale: 1.18 });
  b.add('tree_osmanthus', 5.6, -6.4, { name: '校园古金桂', scale: 1.12 });
  b.add('tree_magnolia', 12.8, -8.2, { name: '广玉兰', scale: 1.1 });
  b.add('tree_pine', -1.2, 12.6, { name: '行宫古柏', scale: 1.16 });
  b.add('tree_plum', 12.6, -1.6, { name: '古腊梅', scale: 1.05 });
  b.add('bamboo_grove', -14.2, 6.2, { scale: 1.12 });
  b.add('lotus_pond', -3.2, -3.2, { scale: 0.92 });
  b.add('lotus_pond', -8.8, 3.2, { scale: 0.92 });

  b.add('lantern_stone', -2.8, 7.2, { scale: 0.9 });
  b.add('lantern_stone', -9.2, -6.8, { scale: 0.9 });
  b.add('stone_table', 12.2, 1.8, { scale: 0.88 });

  b.tourPath = [
    [9.2, 13.8],
    [9.2, 3.2],
    [3.4, 0.2],
    [-1.4, 4.6],
    [-6.0, 7.2],
    [-11.8, 6.5],
    [-11.2, -5.5],
    [-6.0, -8.5],
  ];
  b.paintPath(
    [
      [9.2, 13.8],
      [9.2, 3.2],
      [3.4, 0.2],
      [-6.0, 7.5],
      [-11.6, 0.2],
      [-6.0, -8.5],
    ],
    'path',
    0.9,
  );

  b.addSightline(
    '明池仰瞻瑞云峰',
    '对景',
    [-6.0, 2.0, 7.8],
    [-6.0, 3.8, 0.0],
    '自青石雕栏南岸低角仰望，五米高北宋瑞云峰破池凌空。',
  );
  b.addSightline(
    '多祉轩廊望奇石',
    '对景',
    [-6.0, 2.1, -9.2],
    [-6.0, 3.5, 0.0],
    '自多祉轩南廊透过古银杏与池波直望瑞云峰百窍玲珑。',
  );
  b.addSightline(
    '瑞云花门框奇峰',
    '框景',
    [6.2, 1.65, 0.2],
    [-6.0, 2.8, 0.0],
    '穿过行宫花洞门，北宋瑞云峰巍然立于方形明池之中。',
  );
  b.addSightline(
    '西园碑廊漏景',
    '漏景',
    [-13.2, 1.65, 0.0],
    [-6.0, 2.8, 0.0],
    '沿西园碑廊品读清代织造石碑，侧望明池瑞云峰影。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '明池仰瞻瑞云峰',
      subtitle: '江南第一花石纲奇峰正面全景',
      description: '立于西花园青石雕栏南岸低角仰望，高逾五米的北宋瑞云峰矗立明池正中。',
      poeticQuote: '织就江南千匹锦，留来宋代一朵云。',
      cameraPos: [-6.0, 2.1, 8.6],
      lookAt: [-6.0, 3.0, 0.0],
      mode: 'viewpoint',
    },
    {
      name: '多祉轩廊框奇石',
      subtitle: '行宫花门与古树框景视角',
      description: '自东路行宫花洞门望向西花园石池，瑞云峰玲珑峰身框入花瓣门洞之间。',
      poeticQuote: '峰名瑞云本宋遗，玲珑透漏态多姿。',
      cameraPos: [6.4, 1.65, 0.2],
      lookAt: [-6.0, 2.6, 0.0],
      mode: 'framing',
    },
    {
      name: '高阁俯瞰行宫遗池',
      subtitle: '校园古木掩映下的石池官署全景',
      description: '从高处俯瞰苏州织造署旧址，东侧头门仪门端方肃穆，西侧清池明镜托举瑞云峰。',
      cameraPos: [-12.2, 10.2, 11.4],
      lookAt: [0.5, 2.0, -0.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 8. 拥翠山庄 (yongcui-shanzhuang) — 20x20 姑苏唯一无水山地台地名园
//    严格 0 水面、0 lotus_pond！自南向北逐层抬升虎丘山坡：抱瓮轩 -> 石阶 -> 问泉亭 -> 月驾舟 -> 灵澜精舍 -> 送青簃
// ============================================================================

function buildYongcuishanzhuang(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('ycsz', 20, 1.5, 'paving');

  // ZERO water! Stepped dry Tiger Hill mountain terrace climbing from south (+Z) to north (-Z)
  b.fillRect(3, 2, 6, 17, 'mound');
  b.fillRect(7, 4, 8, 15, 'mound');
  b.fillRect(0, 0, 2, 19, 'moss');
  b.fillRect(10, 0, 14, 2, 'moss');
  b.fillRect(10, 17, 14, 19, 'moss');

  b.addPerimeterWalls({
    skipNorth: true,
    moonGateOn: 'south',
    moonGatePlaque: '拥翠山庄',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // Tier 1 (South entry, z = +9.6, yOffset = 0): 抱瓮轩
  b.add('study', 0, 9.6, {
    name: '抱瓮轩',
    label: '抱瓮轩（第一层入境主轩）',
    plaqueText: '抱瓮轩',
    rotation: 180,
    scale: 0.92,
    yOffset: 0,
    roofStyle: 'juanpeng',
    architecturalNote: '借墙外南朝憨憨泉典故命名，虽无池水而满轩泉意。',
  });

  // Dry stone stairways (石阶) stepping up the slope
  b.add('stepping_stones', -2.6, 5.4, {
    name: '虎丘石阶',
    label: '登山石阶',
    rotation: 90,
    scale: 0.88,
    yOffset: 0.25,
    architecturalNote: '依虎丘天然岩坡砌筑之花岗岩登山石阶。',
  });
  b.add('stepping_stones', 2.4, -2.8, {
    name: '灵澜石阶',
    rotation: 90,
    scale: 0.85,
    yOffset: 1.05,
  });

  // Tier 2 (z = +1.8, yOffset = 0.55): 问泉亭
  b.add('pavilion_hex', -5.4, 1.8, {
    name: '问泉亭',
    label: '问泉亭（第二层半敞亭）',
    plaqueText: '问泉亭',
    rotation: 32,
    scale: 0.88,
    yOffset: 0.55,
    roofStyle: 'zuanjian',
    architecturalNote: '三面开敞遥指憨憨泉，背后堆叠「龙虎豹熊」拟态湖石。',
  });

  // Tier 3 (z = -1.8, yOffset = 1.05): 月驾舟 / 月驾轩 (dry stone-boat terrace)
  b.add('stone_boat', 4.4, -1.8, {
    name: '月驾舟（月驾轩）',
    label: '月驾舟（陆地旱船露台）',
    plaqueText: '月驾轩',
    rotation: -14,
    scale: 0.86,
    yOffset: 1.05,
    timberFinish: 'nanmu',
    architecturalNote: '陆地舟形山轩，壁嵌钱大昕「海涌峰」碑，悬陆润庠「陆居非屋，水居非舟」联。',
  });

  // Tier 4 (z = -7.8, yOffset = 1.55): 灵澜精舍
  b.add('hall_main', -1.2, -7.8, {
    name: '灵澜精舍',
    label: '灵澜精舍（第四层核心主厅）',
    plaqueText: '灵澜精舍',
    rotation: 0,
    scale: 0.96,
    yOffset: 1.55,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '全园核心高台主厅，外挑石平台远借狮子山与虎丘云岩斜塔。',
  });

  // Tier 5 (z = -10.8, yOffset = 1.95): 送青簃
  b.add('study', 8.4, -10.8, {
    name: '送青簃',
    label: '送青簃（制高点幽斋）',
    plaqueText: '送青簃',
    rotation: -28,
    scale: 0.85,
    yOffset: 1.95,
    roofStyle: 'juanpeng',
    architecturalNote: '典出王安石「两山排闼送青来」，四面虎丘松竹青翠扑窗。',
  });

  // Mountain-climbing corridor & framing gates/lattice walls
  b.add('corridor_straight', 9.2, 3.8, {
    name: '爬山石阶游廊',
    rotation: 90,
    scale: 0.96,
    yOffset: 0.35,
  });
  b.add('gate_moon', 3.6, 6.2, {
    name: '海涌峰门洞',
    plaqueText: '海涌峰',
    rotation: 0,
    scale: 0.9,
    yOffset: 0.15,
  });
  b.add('wall_lattice', -6.8, 6.2, {
    name: '龙虎豹熊花窗',
    rotation: 0,
    latticePattern: 'ice_crack',
    scale: 0.9,
    yOffset: 0.15,
  });
  b.add('wall_lattice', -9.8, -3.5, {
    name: '山壁观翠漏窗',
    rotation: 90,
    latticePattern: 'begonia',
    scale: 0.9,
    yOffset: 0.95,
  });

  // Tiger Hill Rockeries
  b.add('rock_taihu_peak', -8.4, -0.8, {
    name: '龙虎豹熊拟态奇峰',
    yOffset: 0.85,
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_yellow_hill', 7.6, -5.8, {
    name: '虎丘天然岩坡',
    yOffset: 1.25,
    scale: 1.15,
    rockeryType: '太湖石',
  });
  b.add('rock_cave', -8.6, -7.2, {
    name: '山崖石洞',
    yOffset: 1.25,
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 3.2, 2.2, {
    name: '台阶驳石',
    yOffset: 0.55,
    scale: 0.9,
  });

  // Four-season Tiger Hill slope flora (ZERO lotus_pond!)
  b.addFromDossierFlora(
    [
      [-10.4, 9.8],
      [10.8, 9.8],
      [-11.2, -11.6],
      [11.4, -12.2],
    ],
    garden,
  );
  b.add('tree_pine', -5.4, -12.2, { name: '虎丘百年古松', yOffset: 1.4, scale: 1.22 });
  b.add('tree_pine', 3.8, -12.4, { name: '山巅古柏', yOffset: 1.4, scale: 1.18 });
  b.add('bamboo_grove', -11.8, 4.2, { name: '拥翠修竹', yOffset: 0.45, scale: 1.18 });
  b.add('bamboo_grove', 11.8, -2.5, { name: '岩隙翠竹', yOffset: 0.85, scale: 1.15 });
  b.add('tree_maple', -10.8, -4.8, { name: '秋山红枫', yOffset: 1.05, scale: 1.15 });
  b.add('tree_osmanthus', 8.8, 8.6, { name: '憨泉古桂', yOffset: 0.1, scale: 1.1 });
  b.add('tree_plum', -5.6, 8.8, { name: '岩扉寒梅', scale: 1.06 });
  b.add('tree_magnolia', 4.6, 11.2, { name: '白玉兰', scale: 1.06 });
  b.add('plant_banana', -8.8, 11.4, { name: '庭前芭蕉', scale: 1.05 });

  b.add('lantern_stone', -1.8, 7.6, { scale: 0.88 });
  b.add('lantern_stone', 4.8, -6.2, { yOffset: 1.35, scale: 0.88 });
  b.add('stone_table', -3.4, -3.2, { yOffset: 1.05, scale: 0.88 });

  b.tourPath = [
    [0, 12.2],
    [0, 7.2],
    [-2.6, 5.4],
    [-5.4, 1.8],
    [4.4, -1.8],
    [-1.2, -5.6],
    [8.4, -9.2],
  ];
  b.paintPath(
    [
      [0, 12.2],
      [-2.6, 5.4],
      [-5.4, 1.8],
      [4.4, -1.8],
      [-1.2, -6.2],
      [8.4, -9.5],
    ],
    'path',
    0.9,
  );

  b.addSightline(
    '抱瓮轩沿坡仰望灵澜精舍',
    '对景',
    [0, 2.0, 7.8],
    [-1.2, 4.6, -7.8],
    '自一层抱瓮轩沿阶仰望问泉亭、月驾舟与四层灵澜精舍层叠拔起。',
  );
  b.addSightline(
    '海涌门洞框山阶',
    '框景',
    [3.6, 1.9, 8.8],
    [-5.4, 3.0, 1.8],
    '透过海涌峰门洞框取石阶、问泉亭与虎丘四兽湖石。',
  );
  b.addSightline(
    '灵澜精舍挑台借远山',
    '借景',
    [-1.2, 4.2, -7.8],
    [0, 2.6, 11.2],
    '立于灵澜精舍高台俯览四叠院落，远借姑苏狮山与云岩林海。',
  );
  b.addSightline(
    '花窗漏见月驾旱船',
    '漏景',
    [-6.8, 1.8, 8.4],
    [4.4, 2.8, -1.8],
    '透过南院冰裂花窗隐约仰望半山月驾舟轩檐。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '灵澜精舍挑台望远',
      subtitle: '无水山园最高潮的借景视点',
      description: '立于四层灵澜精舍高台，俯瞰层层跌落的无水台地与虎丘古木翠谷。',
      poeticQuote: '为虎阜别开生面，看远山如画，翻凭劫火洗尘嚣。',
      cameraPos: [4.6, 4.8, -6.2],
      lookAt: [-1.5, 2.2, 4.5],
      mode: 'viewpoint',
    },
    {
      name: '月驾轩窗窥四兽石',
      subtitle: '海涌门洞框景山地亭石',
      description: '自南院海涌门洞仰望石阶、问泉亭与太湖石拟态四兽奇峰，无水胜有水。',
      poeticQuote: '在山泉清，出山泉浊；陆居非屋，水居非舟。',
      cameraPos: [3.6, 1.8, 9.2],
      lookAt: [-3.8, 2.6, 0.2],
      mode: 'framing',
    },
    {
      name: '送青簃俯览四叠台地',
      subtitle: '制高点纵观无水台地建筑序列',
      description: '自最高处送青簃向下俯瞰，四重台地院落沿虎丘坡势层层跌落。',
      poeticQuote: '不见一池春水碧，满轩泉韵自天来。',
      cameraPos: [-10.2, 10.6, -11.4],
      lookAt: [0.5, 2.2, 1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 9. 燕园 (yan-yuan) — 26x26 戈裕良黄石绝唱“燕谷”名园
//    西中幽谷黄石假山“燕谷”劈谷引溪 + 东/中碧池(七十二石猴) + 天际归舟 + 三婵娟室 + 五芝堂 + 赏诗阁
// ============================================================================

function buildYanyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('yy_cs', 26, 1.5, 'paving');

  // Western/Central 燕谷 yellow-stone hill cut with a winding gorge creek!
  b.paintEllipseWorld(-10.4, -1.8, 5.2, 7.6, 'mound', 0.16, 2.7);
  // Winding creek flowing from 燕谷 gorge into central/east pond (~16% water)
  b.paintEllipseWorld(3.2, 1.2, 8.6, 5.8, 'water', 0.14, 1.9);
  b.paintEllipseWorld(-5.4, 0.2, 4.2, 2.0, 'water', 0.1, 3.3);
  // Moss beds near 赏诗阁 & 五芝堂
  b.paintEllipseWorld(12.2, -11.8, 4.4, 3.6, 'moss', 0.08, 1.5);
  b.paintEllipseWorld(-13.8, 11.4, 3.8, 3.4, 'moss', 0.08, 2.4);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '燕园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South front hall: 五芝堂
  b.add('hall_main', 1.8, 13.8, {
    name: '五芝堂',
    label: '五芝堂（前厅正堂）',
    plaqueText: '五芝堂',
    rotation: 180,
    scale: 1.04,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '蒋氏与张氏待客正堂，步入奇峭燕谷前之沉静序章。',
  });

  // North core Mandarin hall: 三婵娟室
  b.add('hall_mandarin', 1.8, -10.4, {
    name: '三婵娟室',
    label: '三婵娟室（鸳鸯四面厅）',
    plaqueText: '三婵娟室',
    rotation: 0,
    scale: 1.04,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    architecturalNote: '取新竹、娇柳、新月三婵娟清影交辉，南瞰石猴清池、西望燕谷黄崖。',
  });

  // NW High Tower: 赏诗阁 + Boat 天际归舟
  b.add('tower', -13.2, -12.8, {
    name: '赏诗阁',
    label: '赏诗阁（二层山阁）',
    plaqueText: '赏诗阁',
    rotation: 36,
    scale: 0.98,
    roofStyle: 'xieshan',
    architecturalNote: '矗立山林高处，登楼吟咏可远眺常熟虞山苍翠。',
  });
  b.add('stone_boat', 12.2, 2.2, {
    name: '天际归舟',
    label: '天际归舟（临水旱船）',
    plaqueText: '天际归舟',
    rotation: -28,
    scale: 0.98,
    timberFinish: 'nanmu',
    architecturalNote: '贴池旱船，遥寄首任园主蒋元枢台湾渡海平安归乡之情怀。',
  });

  // SE & NE secondary structures: 梦青莲花庵 & 童初仙馆
  b.add('study', 13.0, -12.0, {
    name: '童初仙馆',
    label: '童初仙馆（梦青莲花庵）',
    plaqueText: '天后仁风',
    rotation: -42,
    scale: 0.9,
    roofStyle: 'juanpeng',
  });
  b.add('pavilion_hex', 13.6, 11.4, {
    name: '燕谷山亭',
    plaqueText: '燕谷亭',
    rotation: -135,
    scale: 0.88,
  });

  // Gorge stream bridge, east corridor & canyon gate
  b.add('bridge_arch', -2.6, 0.4, {
    name: '燕谷溪桥',
    rotation: 90,
    scale: 0.88,
  });
  b.add('corridor_straight', 16.0, -3.2, {
    name: '东壁曲廊',
    rotation: 90,
    scale: 1.08,
  });
  b.add('gate_begonia', -4.2, 6.8, {
    name: '燕谷石门',
    plaqueText: '燕谷',
    rotation: 90,
    scale: 0.92,
  });
  b.add('wall_lattice', -4.2, -5.8, {
    name: '谷口冰裂花窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 0.92,
  });

  // Ge Yuliang's Masterpiece: 燕谷 Yellow-Stone Canyon + 七十二石猴
  b.add('rock_yellow_hill', -9.8, -5.8, {
    name: '燕谷北壁悬崖',
    label: '燕谷 · 戈裕良黄石假山',
    yOffset: 0.8,
    scale: 1.38,
    rockeryType: '黄石',
    architecturalNote: '叠石宗师戈裕良采虞山黄石以「钩带法」叠筑，劈出真山大壑。',
  });
  b.add('rock_yellow_hill', -10.2, 4.8, {
    name: '燕谷南壁绝崖',
    yOffset: 0.72,
    scale: 1.32,
    rockeryType: '黄石',
  });
  b.add('rock_cave', -13.8, -0.8, {
    name: '燕谷钩带邃洞',
    yOffset: 0.65,
    scale: 1.18,
    rockeryType: '黄石',
    architecturalNote: '戈裕良钩带法石拱洞顶，无一梁柱而稳如泰山。',
  });
  b.add('rock_taihu_peak', 7.4, -5.2, {
    name: '七十二石猴主峰',
    label: '七十二石猴 · 太湖石',
    scale: 1.18,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 8.6, 6.6, {
    name: '石猴群石',
    scale: 0.98,
  });

  // Dossier flora
  b.addFromDossierFlora(
    [
      [-6.8, 15.0],
      [9.2, 15.0],
      [-15.4, -7.8],
      [15.6, 5.8],
    ],
    garden,
  );
  b.add('tree_willow', -0.4, 7.2, { name: '池畔娇柳', scale: 1.18 });
  b.add('bamboo_grove', -2.2, -13.2, { name: '三婵娟新竹', scale: 1.22 });
  b.add('tree_maple', -14.8, 8.8, { name: '崖顶丹枫', scale: 1.2 });
  b.add('tree_osmanthus', 8.2, -13.4, { name: '百年金桂', scale: 1.18 });
  b.add('tree_pine', -7.4, -9.4, { name: '崖松', yOffset: 0.9, scale: 1.22 });
  b.add('tree_plum', 15.6, -8.8, { name: '腊梅', scale: 1.1 });
  b.add('tree_magnolia', 6.8, 14.8, { scale: 1.1 });
  b.add('lotus_pond', 2.2, 0.8, { scale: 1.14 });
  b.add('lotus_pond', 6.2, -0.8, { scale: 1.08 });

  b.add('lantern_stone', -1.2, 9.4, { scale: 0.92 });
  b.add('lantern_stone', 4.8, -7.6, { scale: 0.92 });
  b.add('stone_table', 12.8, -7.2, { scale: 0.9 });

  b.tourPath = [
    [1.8, 16.6],
    [1.8, 9.8],
    [-4.2, 6.8],
    [-8.2, 0.6],
    [-2.6, 0.4],
    [1.8, -7.2],
    [12.2, 2.2],
  ];
  b.paintPath(
    [
      [1.8, 16.6],
      [1.8, 9.8],
      [-4.2, 6.8],
      [-8.2, 0.8],
      [1.8, -7.2],
      [12.2, 2.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '燕谷绝壁探钩带',
    '对景',
    [3.8, 2.2, 1.2],
    [-10.2, 3.2, -0.8],
    '自中池溪畔西望燕谷黄石双壁夹峙，深洞钩带石工宛若真山峡谷。',
  );
  b.addSightline(
    '三婵娟室透望天际归舟',
    '对景',
    [1.8, 2.2, -8.2],
    [12.2, 2.0, 2.2],
    '自三婵娟室南望七十二石猴湖石与天际归舟旱船，刚柔并济。',
  );
  b.addSightline(
    '燕谷石门框双崖',
    '框景',
    [0.2, 1.65, 6.8],
    [-10.2, 2.8, 0.2],
    '立于燕谷花洞门东侧，框见峡谷溪涧与戈裕良黄石峭壁。',
  );
  b.addSightline(
    '赏诗阁借虞山云影',
    '借景',
    [-13.2, 4.8, -12.8],
    [12.2, 2.2, 2.2],
    '登赏诗阁高轩俯瞰燕谷黄石与清池石猴，远借虞山苍翠。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '燕谷绝壁探钩带',
      subtitle: '戈裕良黄石大峡谷震撼视角',
      description: '自溪谷东口西望燕谷，虞山黄石壁立千仞，钩带法邃洞宛若深入真山大壑。',
      poeticQuote: '戈老当年叠石奇，虞山黄石劈幽崖。',
      cameraPos: [0.6, 2.4, 4.2],
      lookAt: [-10.2, 2.6, -1.2],
      mode: 'viewpoint',
    },
    {
      name: '三婵娟室透窗赏石猴',
      subtitle: '花洞门框景燕谷与清池',
      description: '自燕谷石门东侧透过海棠花门框望向黄石峡谷与溪流。',
      poeticQuote: '诗情留画阁，一池清月照婵娟。',
      cameraPos: [0.6, 1.65, 6.8],
      lookAt: [-10.2, 2.4, 1.2],
      mode: 'framing',
    },
    {
      name: '赏诗阁高瞰双山一池',
      subtitle: '制高点远借虞山并俯览燕园',
      description: '登赏诗阁高轩俯瞰，西侧黄石燕谷雄沉、东侧湖石水池与天际归舟灵秀。',
      cameraPos: [-13.8, 11.2, -13.8],
      lookAt: [1.5, 2.0, 0.8],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 10. 曾园 (zeng-yuan) — 30x30 常熟虞山南麓曾赵园东半壁
//     南区归耕课读庐/虚廓草堂/明代古樟红豆 + 北区广池莲塘引虞山溪涧 + 东廊课读归耕图碑廊
// ============================================================================

function buildZengyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zy_cs', 30, 1.5, 'paving');

  // Northern grand lotus pond fed by Yushan mountain stream (~19% water)
  b.paintEllipseWorld(0, -5.8, 14.2, 7.2, 'water', 0.13, 2.2);
  b.paintEllipseWorld(-12.4, -12.2, 5.2, 3.4, 'water', 0.12, 3.6);
  // Yushan foothill rockery mound at NE corner + south ancient tree moss courts
  b.paintEllipseWorld(13.2, -14.8, 4.8, 3.6, 'mound', 0.14, 1.9);
  b.paintEllipseWorld(-6.8, 11.8, 6.6, 5.2, 'moss', 0.09, 1.4);
  b.paintEllipseWorld(8.6, 11.4, 5.8, 4.6, 'moss', 0.09, 2.8);
  b.paintEllipseWorld(-15.2, 2.8, 3.6, 4.4, 'moss', 0.08, 3.3);

  b.addPerimeterWalls({
    skipNorth: true,
    moonGateOn: 'south',
    moonGatePlaque: '虚廓园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South Scholarly Zone
  b.add('hall_main', 0, 12.8, {
    name: '归耕课读庐',
    label: '归耕课读庐',
    plaqueText: '归耕课读庐',
    rotation: 180,
    scale: 1.14,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '曾之撰辞官归里奉母教子主堂，洋溢儒门耕读传家家风。',
  });
  b.add('hall_mandarin', -12.4, 12.4, {
    name: '虚廓草堂',
    label: '虚廓草堂（娱晖草堂）',
    plaqueText: '虚廓草堂',
    rotation: 152,
    scale: 1.0,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
  });
  b.add('study', 12.4, 12.6, {
    name: '虚廓斋（曾朴纪念馆）',
    label: '曾朴纪念馆（虚廓斋）',
    plaqueText: '虚廓斋',
    rotation: -145,
    scale: 0.98,
    roofStyle: 'juanpeng',
  });

  // North Grand Lotus Pond Zone
  b.add('waterside_lounge', 0.4, 3.8, {
    name: '虚廓临池水榭',
    label: '临池水榭',
    plaqueText: '荷风榭',
    rotation: 180,
    scale: 1.04,
    roofStyle: 'xieshan',
    architecturalNote: '跨池南岸而立，北望万顷荷叶与远方虞山苍翠。',
  });
  b.add('pavilion_hex', 8.4, -14.6, {
    name: '莲池荷亭',
    label: '莲池荷亭',
    plaqueText: '荷风亭',
    rotation: -22,
    scale: 0.98,
    roofStyle: 'zuanjian',
  });
  b.add('bridge_zigzag', -2.6, -5.2, {
    name: '荷池九曲桥',
    rotation: 12,
    scale: 1.08,
  });

  // East Stone Tablet Corridor (课读归耕图廊) & West Moon Gate to Zhao Yuan
  b.add('corridor_straight', 16.6, -3.4, {
    name: '课读归耕图碑廊',
    label: '石刻碑廊（课读归耕图廊）',
    plaqueText: '课读归耕图廊',
    rotation: 90,
    scale: 1.24,
    architecturalNote: '壁嵌李鸿章、翁同龢、杨沂孙、俞樾等三十余方名家石刻。',
  });
  b.add('wall_lattice', 16.6, -9.8, {
    name: '碑廊冰裂漏窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 1.0,
  });
  b.add('corridor_corner', 16.6, 4.4, {
    name: '东廊转角',
    rotation: -90,
    scale: 1.0,
  });
  b.add('gate_moon', -17.6, -4.6, {
    name: '通赵园月洞门',
    plaqueText: '水吾胜境',
    rotation: 90,
    scale: 1.0,
  });

  // Subtle Yushan rockeries
  b.add('rock_yellow_hill', 13.6, -14.8, {
    name: '东北虞山石矶',
    yOffset: 0.65,
    scale: 1.15,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', -14.6, -1.6, {
    name: '池西太湖峰',
    scale: 1.14,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -10.8, 4.6, {
    name: '荷岸驳石',
    scale: 0.96,
  });

  // Ming Dynasty Ancient Trees ("曾园双宝" 香樟 & 红豆树) + Grand Lotus
  b.addFromDossierFlora(
    [
      [-6.8, 16.4],
      [6.8, 16.4],
      [-16.4, 6.2],
      [14.2, -17.4],
    ],
    garden,
  );
  b.add('tree_pine', -7.2, 8.8, { name: '明代古香樟（曾园双宝）', scale: 1.35 });
  b.add('tree_maple', 7.4, 8.8, { name: '明代红豆树（曾园双宝）', scale: 1.32 });
  b.add('tree_osmanthus', -15.8, 16.4, { name: '百年金桂', scale: 1.22 });
  b.add('tree_magnolia', 15.8, 16.6, { name: '白玉兰', scale: 1.2 });
  b.add('tree_willow', -12.6, -7.2, { name: '溪柳', scale: 1.22 });
  b.add('tree_plum', 3.4, -15.6, { name: '北堤寒梅', scale: 1.15 });
  b.add('bamboo_grove', 18.4, 9.6, { scale: 1.24 });
  b.add('bamboo_grove', -18.2, 11.2, { scale: 1.2 });
  b.add('lotus_pond', -6.8, -5.8, { scale: 1.26 });
  b.add('lotus_pond', 2.4, -4.6, { scale: 1.26 });
  b.add('lotus_pond', 8.2, -7.2, { scale: 1.2 });

  b.add('lantern_stone', -3.6, 8.6, { scale: 0.95 });
  b.add('lantern_stone', 4.2, 8.6, { scale: 0.95 });
  b.add('stone_table', -8.2, 12.6, { scale: 0.95 });

  b.tourPath = [
    [0, 18.8],
    [0, 9.2],
    [0.4, 3.8],
    [-2.6, -5.2],
    [8.4, -11.5],
    [13.6, -3.4],
    [-12.4, 8.6],
  ];
  b.paintPath(
    [
      [0, 18.8],
      [0, 8.8],
      [-12.4, 8.8],
      [13.6, 8.8],
      [13.6, -9.8],
    ],
    'path',
    1.05,
  );

  b.addSightline(
    '虚廓池畔借虞山',
    '借景',
    [0.4, 2.2, 3.8],
    [8.4, 3.2, -14.6],
    '立于临池水榭北望万顷碧荷与莲池荷亭，远借虞山苍翠入画。',
  );
  b.addSightline(
    '石刻碑廊框碧荷',
    '框景',
    [16.6, 1.65, -9.8],
    [-2.6, 2.0, -5.2],
    '透过东廊冰裂漏窗望向莲池水影、曲桥与西岸古木。',
  );
  b.addSightline(
    '归耕庐对望水榭',
    '对景',
    [0, 2.2, 10.6],
    [0.4, 2.2, 3.8],
    '自归耕课读庐穿越明代古木庭院直望临池水榭。',
  );
  b.addSightline(
    '通赵园门洞透景',
    '漏景',
    [-17.6, 1.65, -4.6],
    [0, 2.0, -5.8],
    '自通往赵园的月洞门回望曾园浩阔荷塘。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '虚廓池畔借虞山',
      subtitle: '广池莲影与远山大景经典构图',
      description: '立于北区荷池南岸水榭北望，万顷荷叶托起精雅水亭，园外虞山苍翠绵延入画。',
      poeticQuote: '虞山青到读书堂，红豆香樟岁月长。',
      cameraPos: [0.4, 2.5, 6.4],
      lookAt: [1.5, 2.2, -8.5],
      mode: 'viewpoint',
    },
    {
      name: '石刻碑廊框碧荷',
      subtitle: '东廊名家碑刻与漏窗框景',
      description: '沿镶嵌名家题字的东廊缓行，透过冰裂漏窗望向莲池水影与曲桥。',
      poeticQuote: '虚怀若谷涵虞岫，廓宇如云照荷风。',
      cameraPos: [18.8, 1.65, -9.8],
      lookAt: [-1.5, 2.0, -5.2],
      mode: 'framing',
    },
    {
      name: '明樟高瞰曾赵双园',
      subtitle: '高视点鸟瞰南院古树与北池烟水',
      description: '自东南高处俯瞰全园，南区归耕课读庐古意深浓，北区碧池连天。',
      cameraPos: [16.2, 12.6, 13.8],
      lookAt: [-1.0, 2.0, -2.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 11. 赵园 (zhao-yuan) — 32x32 水面约45%的常熟“水吾园”
//     浩渺镜池直开向虞山 + 能静居 + 天放楼 + 殿春廊 + 先春榭 + 不碍云山亭 + 池心多折曲桥
// ============================================================================

function buildZhaoyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zhy', 32, 1.5, 'paving');

  // Vast natural mirror pool (~42-45% area!) opening toward Yushan hills
  b.paintEllipseWorld(0.4, 0.4, 17.6, 13.8, 'water', 0.12, 2.1);
  // Subtle Yushan-facing mound at NE corner + mossy banks
  b.paintEllipseWorld(14.6, -17.4, 5.2, 3.4, 'mound', 0.14, 1.7);
  b.paintEllipseWorld(-15.5, 16.4, 5.4, 4.2, 'moss', 0.08, 2.4);
  b.paintEllipseWorld(15.5, 16.4, 5.4, 4.2, 'moss', 0.08, 3.2);

  b.addPerimeterWalls({
    skipNorth: true,
    moonGateOn: 'south',
    moonGatePlaque: '水吾园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // North shore: 能静居 & 天放楼
  b.add('hall_main', 2.4, -17.4, {
    name: '能静居',
    label: '能静居（北岸核心主厅）',
    plaqueText: '能静居',
    rotation: 0,
    scale: 1.15,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '赵烈文著《能静居日记》之正厅，南面落地长窗尽揽半园烟水。',
  });
  b.add('tower', -15.6, -16.8, {
    name: '天放楼',
    label: '天放楼（西北藏书楼）',
    plaqueText: '天放楼',
    rotation: 28,
    scale: 1.06,
    roofStyle: 'xieshan',
    architecturalNote: '巍立水池西北隅，登楼可俯瞰全池曲桥并平视虞山叠翠。',
  });

  // West shore: 殿春廊 + 殿春水廊 + 先春榭
  b.add('corridor_straight', -19.2, 2.8, {
    name: '殿春廊',
    label: '殿春廊（滨水曲廊）',
    plaqueText: '殿春廊',
    rotation: 90,
    scale: 1.26,
    architecturalNote: '沿西岸蜿蜒铺展的亲水长廊，朱栏黛瓦倒映万顷澄波。',
  });
  b.add('corridor_water', -16.4, -4.8, {
    name: '殿春水廊',
    rotation: 86,
    scale: 0.98,
  });
  b.add('waterside_lounge', -15.2, 12.6, {
    name: '先春榭',
    label: '先春榭',
    plaqueText: '先春榭',
    rotation: 55,
    scale: 0.98,
    roofStyle: 'juanpeng',
  });

  // East shore: 不碍云山亭 + 池心多折曲桥
  b.add('pavilion_hex', 18.8, -5.2, {
    name: '不碍云山亭',
    label: '不碍云山亭',
    plaqueText: '不碍云山',
    rotation: -62,
    scale: 0.94,
    roofStyle: 'zuanjian',
    architecturalNote: '低矮玲珑绝不遮挡虞山山脊线，「不碍云山」体现常熟造园最高自觉。',
  });
  b.add('bridge_zigzag', 0.2, 2.2, {
    name: '池心长曲桥',
    label: '池心多折曲桥',
    rotation: 85,
    scale: 1.22,
    architecturalNote: '低平石板曲桥破波贯通南北，置身水中360度环观虞山云影。',
  });
  b.add('bridge_arch', 0.6, -7.2, {
    name: '北洲石拱桥',
    rotation: 90,
    scale: 0.96,
  });

  // East gate connecting 曾园 & lattice window along west gallery
  b.add('gate_moon', 20.6, 5.8, {
    name: '通曾园月洞门',
    plaqueText: '通虚廓',
    rotation: -90,
    scale: 0.98,
  });
  b.add('wall_lattice', -18.8, -9.8, {
    name: '西岸云山漏窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 1.0,
  });

  // Restrained rockeries
  b.add('rock_yellow_hill', 14.8, -17.2, {
    name: '东隅山石',
    yOffset: 0.6,
    scale: 1.12,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 10.6, -14.8, {
    name: '能静居湖石峰',
    scale: 1.1,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 18.8, 2.6, {
    name: '东堤驳石',
    scale: 0.98,
  });

  // Dossier flora
  b.addFromDossierFlora(
    [
      [-7.2, -18.2],
      [11.4, -18.2],
      [-18.4, 18.2],
      [17.6, 18.2],
    ],
    garden,
  );
  b.add('tree_willow', -15.4, 5.8, { name: '西堤烟柳', scale: 1.28 });
  b.add('tree_willow', 16.8, 8.8, { name: '东岸垂柳', scale: 1.24 });
  b.add('tree_maple', -19.2, -14.6, { name: '天放楼红枫', scale: 1.24 });
  b.add('tree_osmanthus', 8.2, 18.2, { name: '南岸古桂', scale: 1.2 });
  b.add('tree_magnolia', -8.2, 18.2, { name: '先春玉兰', scale: 1.2 });
  b.add('tree_pine', 18.6, -12.6, { name: '虞麓古松', scale: 1.26 });
  b.add('tree_plum', -3.6, -18.2, { name: '北岸寒梅', scale: 1.15 });
  b.add('bamboo_grove', 19.6, 13.6, { scale: 1.24 });
  b.add('bamboo_grove', -19.6, 13.6, { scale: 1.2 });
  b.add('lotus_pond', -5.6, -2.4, { scale: 1.28 });
  b.add('lotus_pond', 6.4, 1.8, { scale: 1.28 });
  b.add('lotus_pond', -3.2, 6.2, { scale: 1.22 });

  b.add('lantern_stone', -1.8, 16.8, { scale: 0.96 });
  b.add('lantern_stone', 4.6, -13.8, { scale: 0.96 });
  b.add('stone_table', 16.2, 14.2, { scale: 0.95 });

  b.tourPath = [
    [0, 20.2],
    [0.2, 15.2],
    [0.2, 2.2],
    [0.6, -7.2],
    [2.4, -14.4],
    [-14.2, -13.8],
    [-16.4, 2.8],
    [-15.2, 12.6],
  ];
  b.paintPath(
    [
      [0, 20.2],
      [-15.2, 15.2],
      [-17.8, -12.5],
      [2.4, -15.2],
      [18.8, -5.2],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '曲桥凌波望能静居',
    '借景',
    [0.2, 2.2, 15.4],
    [2.4, 2.8, -17.4],
    '自池心多折曲桥南端北望，碧波倒映能静居、天放楼与虞山苍翠。',
  );
  b.addSightline(
    '殿春花窗框云山亭',
    '框景',
    [-18.8, 1.65, -9.8],
    [18.8, 2.4, -5.2],
    '透过西岸殿春廊冰裂花窗隔水框见东岸不碍云山亭与荷池。',
  );
  b.addSightline(
    '先春榭斜对不碍云山',
    '对景',
    [-15.2, 2.1, 12.6],
    [18.8, 2.4, -5.2],
    '东西双亭榭隔半园烟波遥相对景。',
  );
  b.addSightline(
    '曲桥长望引向北居',
    '夹景',
    [0.2, 2.0, 2.2],
    [2.4, 2.6, -17.4],
    '水面低平长曲桥直引视线抵达能静居。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '曲桥凌波望能静居',
      subtitle: '半园碧波与虞山远景皇冠全景',
      description: '立于池心曲桥南端北望，浩渺碧池倒映着北岸能静居、天放楼与背后虞山真峰。',
      poeticQuote: '半园春水照烟霞，一曲长桥通荷花。',
      cameraPos: [0.2, 2.3, 16.2],
      lookAt: [-1.2, 2.3, -7.5],
      mode: 'viewpoint',
    },
    {
      name: '殿春廊窗框云山',
      subtitle: '西岸亲水长廊框景水亭与虞山',
      description: '透过西岸花窗望向东岸不碍云山亭与万顷莲池，廊影水光上下交融。',
      poeticQuote: '不碍云山常入座，最宜风月自临池。',
      cameraPos: [-21.2, 1.65, -9.8],
      lookAt: [14.5, 2.1, -5.2],
      mode: 'framing',
    },
    {
      name: '天放楼高瞰水吾园',
      subtitle: '藏书楼俯瞰半园烟水长桥',
      description: '登西北隅天放楼极目俯瞰，近半水面如巨大明镜平铺于虞山脚下。',
      cameraPos: [-17.4, 12.8, -14.8],
      lookAt: [0.5, 1.8, 1.5],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 12. 太仓南园 (taicang-nanyuan) — 34x34 明首辅王锡爵与张南垣画理名园
//     太湖式辽阔水面以月波拱桥及岛堤分隔 + 绣雪堂 + 大还阁 + 香涛阁 + 鹤梅仙馆 + 寒碧舫 + 百株古梅平冈
// ============================================================================

function buildTaicangNanyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tcny', 34, 1.5, 'paving');

  // Expansive Taihu-style lake divided by island embankment & arched bridge (月波拱桥)
  b.paintEllipseWorld(0, -1.2, 16.8, 10.8, 'water', 0.14, 2.6);
  // Central island embankment dividing the broad lake into west & east basins
  b.paintEllipseWorld(-0.4, -2.6, 3.6, 4.8, 'paving', 0.08, 1.2);
  // Zhang Nanyuan style gentle earthen mounds (平冈土山) on North-West & North-East
  b.paintEllipseWorld(-13.8, -16.0, 6.8, 4.8, 'mound', 0.15, 2.9);
  b.paintEllipseWorld(12.8, -15.4, 7.6, 5.2, 'mound', 0.16, 1.8);
  // Mossy plum-grove glades
  b.paintEllipseWorld(15.2, 14.2, 5.6, 4.8, 'moss', 0.08, 2.2);
  b.paintEllipseWorld(-15.2, 14.2, 5.6, 4.8, 'moss', 0.08, 3.1);
  b.paintEllipseWorld(18.2, -7.8, 4.2, 4.2, 'moss', 0.08, 1.6);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '南园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // South Main Hall: 绣雪堂 & 素芬自远照壁
  b.add('hall_mandarin', 0, 15.2, {
    name: '绣雪堂',
    label: '绣雪堂（明式鸳鸯主厅）',
    plaqueText: '绣雪堂',
    rotation: 180,
    scale: 1.18,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '王世贞题额「绣雪堂」，明式鸳鸯厅前赏古梅如锦绣铺雪。',
  });
  b.add('wall_white', -9.2, 16.6, {
    name: '素芬自远照壁',
    plaqueText: '素芬自远',
    rotation: 0,
    scale: 1.02,
    visualVariant: 'cloud_wall',
    architecturalNote: '嵌明代文徵明手书「素芬自远」石刻照壁。',
  });

  // NW: 大还阁 & NE: 香涛阁 & East: 鹤梅仙馆
  b.add('tower', -14.2, -14.4, {
    name: '大还阁',
    label: '大还阁（天下第一琴楼）',
    plaqueText: '大还阁',
    rotation: 32,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '明代二层古琴楼，典出《大还阁琴谱》，琴声松风相和。',
  });
  b.add('tower', 13.8, -14.4, {
    name: '香涛阁（台光阁）',
    label: '香涛阁（台光阁）',
    plaqueText: '香涛阁',
    rotation: -34,
    scale: 1.05,
    roofStyle: 'xieshan',
    architecturalNote: '踞东北梅林平冈，登阁俯瞰百株古梅香浪如涛。',
  });
  b.add('study', 17.2, -1.6, {
    name: '鹤梅仙馆',
    label: '鹤梅仙馆',
    plaqueText: '鹤梅仙馆',
    rotation: -90,
    scale: 1.0,
    roofStyle: 'juanpeng',
    architecturalNote: '环植百株古梅，寄林逋梅妻鹤子之高逸清韵。',
  });

  // Lakeside Boat 寒碧舫, Lounge 潭影轩, Island Pavilion & 月波拱桥
  b.add('stone_boat', -15.8, 3.6, {
    name: '寒碧舫',
    label: '寒碧舫',
    plaqueText: '寒碧舫',
    rotation: 36,
    scale: 1.08,
    timberFinish: 'nanmu',
  });
  b.add('waterside_lounge', 14.8, 10.2, {
    name: '潭影轩',
    label: '潭影轩',
    plaqueText: '潭影轩',
    rotation: -135,
    scale: 1.0,
  });
  b.add('pavilion_hex', -0.4, -2.6, {
    name: '香雪亭（岛堤亭）',
    plaqueText: '香雪亭',
    yOffset: 0.04,
    rotation: 15,
    scale: 0.96,
    roofStyle: 'zuanjian',
  });
  b.add('bridge_arch', -0.2, 4.4, {
    name: '月波拱桥',
    label: '月波拱桥',
    rotation: 8,
    scale: 1.12,
    architecturalNote: '单孔石拱桥飞跨长池，桥洞与水影合成一轮满月。',
  });
  b.add('bridge_zigzag', 5.6, -3.6, {
    name: '梅洲曲桥',
    rotation: 35,
    scale: 1.04,
  });

  // Corridors & framing gates
  b.add('corridor_straight', 0, 20.4, {
    name: '南园前廊',
    rotation: 0,
    scale: 1.24,
  });
  b.add('corridor_straight', -19.4, -4.8, {
    name: '西岸松风廊',
    rotation: 90,
    scale: 1.16,
  });
  b.add('gate_begonia', -9.2, 8.8, {
    name: '素芬海棠门',
    plaqueText: '绣雪',
    rotation: 35,
    scale: 1.0,
  });
  b.add('wall_lattice', 9.2, 13.8, {
    name: '冰梅纹长窗墙',
    rotation: 0,
    latticePattern: 'ice_crack',
    scale: 1.0,
  });

  // Zhang Nanyuan flat earthen hills with grounded boulders
  b.add('rock_yellow_hill', 8.8, -14.6, {
    name: '平冈黄石骨',
    yOffset: 0.72,
    scale: 1.24,
    rockeryType: '黄石',
    architecturalNote: '张南垣画理叠山遗韵：平缓土冈为肉、水际黄石为骨。',
  });
  b.add('rock_yellow_hill', -8.8, -15.0, {
    name: '西冈石骨',
    yOffset: 0.68,
    scale: 1.18,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 12.6, 5.2, {
    name: '鹤梅太湖峰',
    scale: 1.16,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -2.8, -6.2, {
    name: '岛堤驳岸石',
    scale: 1.02,
  });

  // Rich plum grove + four-season flora
  b.addFromDossierFlora(
    [
      [-5.8, 17.8],
      [6.2, 17.8],
      [-17.8, 12.8],
      [18.2, 5.2],
    ],
    garden,
  );
  b.add('tree_plum', 15.6, -6.8, { name: '鹤梅仙馆古梅', scale: 1.26 });
  b.add('tree_plum', 18.2, -9.8, { name: '绿萼老梅', yOffset: 0.45, scale: 1.24 });
  b.add('tree_plum', -5.4, -17.4, { name: '绣雪梅林', yOffset: 0.55, scale: 1.22 });
  b.add('tree_pine', -17.8, -11.4, { name: '大还阁古松', yOffset: 0.6, scale: 1.3 });
  b.add('tree_maple', 18.4, -16.4, { name: '香涛红枫银杏', yOffset: 0.7, scale: 1.26 });
  b.add('tree_osmanthus', -11.4, 15.4, { name: '百年金桂', scale: 1.22 });
  b.add('tree_willow', -12.6, 7.2, { name: '寒碧垂柳', scale: 1.24 });
  b.add('tree_magnolia', 11.4, 16.6, { name: '白玉兰', scale: 1.2 });
  b.add('bamboo_grove', 19.8, 14.6, { scale: 1.26 });
  b.add('bamboo_grove', -19.8, 15.2, { scale: 1.22 });
  b.add('lotus_pond', -7.2, -1.6, { scale: 1.3 });
  b.add('lotus_pond', 7.4, 2.2, { scale: 1.28 });
  b.add('lotus_pond', 3.2, -8.4, { scale: 1.2 });

  b.add('lantern_stone', -3.6, 10.6, { scale: 0.96 });
  b.add('lantern_stone', 3.6, 10.6, { scale: 0.96 });
  b.add('stone_table', 15.4, 14.8, { scale: 0.96 });

  b.tourPath = [
    [0, 21.8],
    [0, 12.2],
    [-9.2, 8.8],
    [-15.8, 3.6],
    [-0.2, 4.4],
    [-0.4, -2.6],
    [5.6, -3.6],
    [14.8, 10.2],
    [17.2, -1.6],
  ];
  b.paintPath(
    [
      [0, 21.8],
      [0, 11.8],
      [-9.2, 8.8],
      [-15.8, 3.6],
      [14.8, 10.2],
      [17.2, -1.6],
    ],
    'path',
    1.15,
  );

  b.addSightline(
    '月波桥望大还琴楼',
    '对景',
    [-0.2, 2.2, 8.6],
    [-14.2, 4.8, -14.4],
    '立于南岸平眺月波石拱桥倒影成圆，背后大还阁掩映于平冈松梅之间。',
  );
  b.addSightline(
    '素芬门框寒碧舫',
    '框景',
    [-6.2, 1.65, 11.2],
    [-15.8, 2.2, 3.6],
    '透过素芬海棠门洞框见寒碧舫、烟柳与浩阔湖波。',
  );
  b.addSightline(
    '冰梅长窗透鹤梅仙馆',
    '漏景',
    [9.2, 1.65, 13.8],
    [17.2, 2.2, -1.6],
    '透过冰梅纹漏窗隐约望见潭影轩与鹤梅仙馆百梅平冈。',
  );
  b.addSightline(
    '香涛阁瞰五十亩湖山',
    '借景',
    [13.8, 5.2, -14.4],
    [-0.4, 2.2, -2.6],
    '登香涛阁纵览岛堤香雪亭、月波桥与娄东平远山水画卷。',
  );

  b.mergeCuratedViewpoints(garden, [
    {
      name: '月波桥望大还琴楼',
      subtitle: '娄东平远山水经典全景',
      description: '立于南岸平眺月波石拱桥倒影成圆，背后大还阁掩映于平冈苍松梅林之间。',
      poeticQuote: '相国名园曲水通，平冈石骨画图中。',
      cameraPos: [2.8, 2.8, 10.2],
      lookAt: [-4.5, 2.4, -5.5],
      mode: 'viewpoint',
    },
    {
      name: '绣雪堂窗框梅影',
      subtitle: '明式花门赏梅与湖波框景',
      description: '透过素芬海棠花门望向北湖，鹤梅古梅、寒碧舫与月波倒影如画轴铺陈。',
      poeticQuote: '梅花绣雪春如海，一曲瑶琴落晚风。',
      cameraPos: [-6.2, 1.65, 11.2],
      lookAt: [-12.5, 2.2, -1.5],
      mode: 'framing',
    },
    {
      name: '香涛阁巅瞰五十亩名园',
      subtitle: '平冈高阁俯览张南垣式湖山',
      description: '登临香涛阁高轩纵览，五十亩水面堤岛舒朗展开，寒碧舫与大还阁尽收一卷。',
      cameraPos: [16.5, 12.8, -14.8],
      lookAt: [-0.5, 2.0, 1.0],
      mode: 'viewpoint',
    },
  ]);

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// Dispatcher for 12 Remaining Flagship Classic Gardens
// ============================================================================

const FLAGSHIP_REMAINING_BUILDERS: Record<string, GardenBlueprintFactory> = {
  'tingfeng-yuan': buildTingfengyuan,
  'he-yuan': buildHeyuan,
  'beiban-yuan': buildBeibanyuan,
  'nanban-yuan': buildNanbanyuan,
  'pu-yuan': buildPuyuan,
  'chai-yuan': buildChaiyuan,
  'zhizaoshu-jiuzhi': buildZhizaoshuJiuzhi,
  'yongcui-shanzhuang': buildYongcuishanzhuang,
  'yan-yuan': buildYanyuan,
  'zeng-yuan': buildZengyuan,
  'zhao-yuan': buildZhaoyuan,
  'taicang-nanyuan': buildTaicangNanyuan,
};

export function hasFlagshipRemainingBlueprint(gardenId: string): boolean {
  return Object.prototype.hasOwnProperty.call(FLAGSHIP_REMAINING_BUILDERS, gardenId);
}

/**
 * Survey-grade bespoke blueprints for the 12 remaining Flagship Classic gardens (W2-M2).
 */
export function buildFlagshipRemainingBlueprint(garden: GardenRecord): GardenBlueprint | null {
  const builder = Object.prototype.hasOwnProperty.call(FLAGSHIP_REMAINING_BUILDERS, garden.id)
    ? FLAGSHIP_REMAINING_BUILDERS[garden.id]
    : undefined;
  return builder ? builder(garden) : null;
}
