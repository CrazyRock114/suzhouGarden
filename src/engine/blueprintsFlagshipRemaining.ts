import type { GardenBlueprint } from '../types/blueprint';
import type { GardenRecord } from '../types/garden';
import { BlueprintBuilder } from './blueprintBuilder';

export type GardenBlueprintFactory = (garden: GardenRecord) => GardenBlueprint;

// ============================================================================
// 1. 听枫园 (tingfeng-yuan) — 22x22 金石书斋红枫名园（R7.2 金标精修）
//    听枫山馆居中分南北双庭 + 连续碑刻东西回廊 + 南院曲池青石拱桥/墨香阁/太湖石假山
//    + 北院百年古红枫/两罍轩/平斋/适然亭 + 砖雕月门博古漏窗
// ============================================================================

function buildTingfengyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tfy', 22, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Sculpted Terrain: Southern Curved Pond + Clean Arch Reflection Lane
  //    Grid 22x22 (cellSize 1.5m, world [-16.5, +16.5], perimeter walls at ±15.4)
  // -------------------------------------------------------------------------
  // Southern curved pond spanning west & east coves (r=15..18, ~11% water)
  b.paintEllipseWorld(-5.6, 8.8, 5.4, 2.9, 'water', 0.1, 2.1);
  b.paintEllipseWorld(4.6, 9.0, 4.8, 2.6, 'water', 0.1, 3.4);
  // Crystal-clear 3.0m open water reflection channel directly beneath 曲水石拱桥 (r=16..17, c=9..12 => z in [7.5,10.5])
  b.fillRect(16, 9, 17, 12, 'water');
  // Crisp dressed Qing-stone bridgehead landings North (r=14..15, z in [4.5,7.5]) & South (r=18..20, z in [10.5,15.0])
  b.fillRect(14, 9, 15, 12, 'paving');
  b.fillRect(18, 8, 20, 13, 'paving');
  // Keep West/East corridor promenades & 墨香阁/待霜亭 courts crisp dry paving
  b.fillRect(1, 1, 20, 2, 'paving');
  b.fillRect(1, 19, 20, 20, 'paving');
  b.fillRect(1, 1, 3, 20, 'paving');
  b.fillRect(18, 1, 20, 6, 'paving');
  b.fillRect(17, 16, 20, 20, 'paving');

  // North maple court moss glades & South pondside Taihu-rockery moss pocket (zero mound-paving warp!)
  b.paintEllipseWorld(-3.6, -7.8, 3.6, 2.6, 'moss', 0.08, 1.3);
  b.paintEllipseWorld(3.8, -7.8, 3.6, 2.6, 'moss', 0.08, 2.7);
  b.paintEllipseWorld(8.6, 4.8, 2.8, 2.0, 'moss', 0.1, 4.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '听枫佳境',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. Core Hub Hall, North Epigraphy Studies, South Ink Tower & Pavilions
  // -------------------------------------------------------------------------
  b.add('hall_main', 0, 0.2, {
    name: '听枫山馆',
    label: '听枫山馆（听枫仙馆）',
    plaqueText: '听枫山馆',
    coupletUpper: '三径竹声连枫韵',
    coupletLower: '一轩墨气接烟霞',
    rotation: 180,
    scale: 1.0,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '居全园中央核心，南北通透落地长窗，南望池山秀石、北赏百年古红枫。',
  });

  // North Courtyard: 两罍轩 (West) + 平斋 (East) + 适然亭 (North)
  b.add('study', -8.8, -6.6, {
    name: '两罍轩',
    label: '两罍轩',
    plaqueText: '两罍轩',
    coupletUpper: '金石千秋存古意',
    coupletLower: '松枫四壁养闲情',
    rotation: 90,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '因吴云珍藏两尊周代青铜齐侯罍而得名，晚清金石碑版雅集之所。',
  });
  b.add('study', 7.8, -6.6, {
    name: '平斋',
    label: '平斋书房',
    plaqueText: '平斋',
    rotation: -90,
    scale: 0.88,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '吴云号平斋，此处为其潜心校碑研墨、静修读画之幽斋。',
  });
  b.add('pavilion_square', 0.0, -11.4, {
    name: '适然亭',
    label: '适然亭',
    plaqueText: '适然亭',
    rotation: 0,
    scale: 0.86,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '掩映于北院百年红枫翠竹之间，雨日听蕉、霜晨赏枫。',
  });

  // South Courtyard: 墨香阁 (SE 2-story book tower) + 待霜亭 (SW court pavilion)
  b.add('tower', 10.6, 10.8, {
    name: '墨香阁',
    label: '墨香阁',
    plaqueText: '墨香阁',
    rotation: -135,
    scale: 0.88,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '倚南院湖石假山而筑之二层书楼，飞檐探出红枫梢头，旧为吴门画师挥毫佳处。',
  });
  b.add('pavilion_hex', -11.6, 12.6, {
    name: '待霜亭',
    label: '待霜亭',
    plaqueText: '待霜亭',
    rotation: 45,
    scale: 0.78,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '立于南池西南隅，霜晨静候红枫燃霞、映波成画。',
  });

  // -------------------------------------------------------------------------
  // 3. Precision-Grounded Stone Arch Bridge, Partition Gates & Connected Corridors
  // -------------------------------------------------------------------------
  // Semicircular Qing-stone arch bridge spanning clean water (r=16..17), anchored on North/South paving!
  b.add('bridge_arch', -0.2, 9.0, {
    name: '曲水石拱桥',
    plaqueText: '曲水桥',
    rotation: 90,
    scale: 0.86,
    architecturalNote: '单孔青石拱桥轻跨南院曲池，半圆桥拱倒映清波，连通门庭与听枫山馆。',
  });

  // Central Dividing Wall (z = 0.2) seamlessly linking 听枫山馆 to East & West Corridors
  b.add('gate_moon', -6.8, 0.2, {
    name: '砖雕门楼',
    plaqueText: '听秋',
    rotation: 0,
    scale: 0.9,
    architecturalNote: '细刻博古鼎彝砖雕圆洞门楼，框剪北院百年古红枫如吴门团扇画。',
  });
  b.add('wall_lattice', -10.6, 0.2, {
    name: '西庭梅竹漏窗',
    rotation: 0,
    latticePattern: 'ice_crack',
    scale: 0.72,
  });
  b.add('wall_lattice', 6.4, 0.2, {
    name: '博古冰梅漏窗',
    rotation: 0,
    latticePattern: 'begonia',
    scale: 0.92,
  });
  b.add('gate_begonia', 10.4, 0.2, {
    name: '金石海棠门',
    plaqueText: '墨韵',
    rotation: 0,
    scale: 0.84,
  });

  // Continuous Connected Perimeter Courtyard Corridors (NW -> West -> SW & NE -> East)
  b.add('corridor_corner', -13.0, -13.0, { name: '西北碑刻转廊', rotation: 0, scale: 0.94 });
  b.add('corridor_straight', -8.0, -13.0, { name: '北院西画廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', 8.0, -13.0, { name: '北院东画廊', rotation: 0, scale: 0.98 });
  b.add('corridor_corner', 13.0, -13.0, { name: '东北金石转廊', rotation: -90, scale: 0.94 });

  b.add('corridor_straight', -13.0, -8.0, { name: '吴昌硕碑刻西廊·北段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', -13.0, -3.4, { name: '吴昌硕碑刻西廊·中段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', -13.0, 1.2, { name: '吴昌硕碑刻西廊·南段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', -13.0, 5.8, { name: '西池听雨廊', rotation: 90, scale: 0.98 });

  b.add('corridor_straight', 13.0, -8.0, { name: '金石碑帖东廊·北段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 13.0, -3.4, { name: '金石碑帖东廊·中段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 13.0, 1.2, { name: '金石碑帖东廊·南段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 13.0, 5.8, { name: '墨香东廊', rotation: 90, scale: 0.96 });

  // -------------------------------------------------------------------------
  // 4. Sculptural Taihu Rockeries (Shifted Clear of Central Moon Gate & Crimson Maples!)
  // -------------------------------------------------------------------------
  b.add('rock_taihu_peak', 10.2, 3.0, {
    name: '南庭太湖秀峰',
    scale: 0.84,
    rotation: 34,
    rockeryType: '太湖石',
    architecturalNote: '精干瘦皱的太湖石山峰紧贴南池东北岸，让出中庭红枫与海棠月门透气画幅，与墨香阁飞檐互为映带。',
  });
  b.add('rock_taihu_peak', -3.8, -6.2, {
    name: '两罍轩太湖供石',
    scale: 1.06,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 4.8, -8.2, {
    name: '平斋瘦石奇峰',
    scale: 0.98,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -9.4, 4.8, {
    name: '曲池西岸驳石',
    scale: 0.84,
  });
  b.add('rock_scatter', 7.4, 5.4, {
    name: '曲池东岸湖石',
    rotation: -36,
    scale: 0.78,
  });

  // -------------------------------------------------------------------------
  // 5. Four-Season Maple-Soul Flora & Courtyard Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_maple', -0.4, -8.8, { name: '百年古红枫', scale: 1.32 });
  b.add('tree_maple', -6.2, -9.8, { name: '鸡爪槭', scale: 1.22 });
  b.add('tree_maple', 5.6, -10.8, { name: '北庭丹枫', scale: 1.1 });
  b.add('tree_maple', -9.6, 3.0, { name: '南庭红枫', scale: 1.08 });
  b.add('tree_maple', 5.8, 3.2, { name: '听枫霜叶', scale: 1.06 });
  b.add('tree_osmanthus', 9.6, -2.8, { name: '百年古金桂', scale: 1.08 });
  b.add('tree_magnolia', -12.4, 14.0, { name: '百年白玉兰', scale: 1.02 });
  b.add('tree_plum', -4.8, -4.2, { name: '听秋红梅', scale: 1.04 });
  b.add('tree_plum', 5.6, 13.0, { name: '古腊梅', scale: 1.02 });
  b.add('tree_pine', 10.6, -10.4, { name: '庭院古松', scale: 1.08 });
  b.add('tree_pine', -10.6, -10.4, { name: '两罍古柏', scale: 1.06 });
  b.add('tree_willow', -10.8, 7.6, { name: '曲池垂柳', scale: 1.05 });
  b.add('bamboo_grove', -14.2, 13.6, { scale: 1.12 });
  b.add('bamboo_grove', 14.0, 13.8, { scale: 1.1 });
  b.add('bamboo_grove', -3.6, -13.6, { scale: 1.1 });
  b.add('bamboo_grove', 3.6, -13.6, { scale: 1.1 });
  b.add('plant_banana', -4.2, 3.4, { name: '听雨芭蕉', scale: 1.0 });
  b.add('plant_banana', 4.4, 11.8, { name: '墨香芭蕉', scale: 0.98 });
  // Lotus clusters strictly in west & east coves (preserving mirror channel under 曲水石拱桥!)
  b.add('lotus_pond', -5.4, 8.8, { scale: 0.96 });
  b.add('lotus_pond', 4.8, 9.0, { scale: 0.92 });

  b.add('lantern_stone', -2.6, 5.4, { scale: 0.88 });
  b.add('lantern_stone', 2.4, 5.4, { scale: 0.88 });
  b.add('lantern_stone', -2.4, 12.2, { scale: 0.88 });
  b.add('lantern_stone', 2.4, 12.2, { scale: 0.88 });
  b.add('lantern_stone', -2.6, -9.2, { scale: 0.86 });
  b.add('stone_table', -4.6, -9.2, { scale: 0.86 });
  b.add('stone_table', 5.4, 11.4, { scale: 0.86 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0, 13.6],
    [-0.2, 9.0],
    [-0.2, 5.6],
    [-6.8, 3.2],
    [-6.8, 0.2],
    [-3.6, -3.4],
    [0.0, -8.8],
    [4.4, -6.2],
    [10.4, 0.2],
    [10.2, 6.2],
  ];
  b.paintPath(
    [
      [0, 13.8],
      [-0.2, 11.5],
      [-6.8, 5.8],
      [-6.8, 0.2],
      [-6.8, -3.4],
      [0.0, -9.2],
      [6.4, -3.4],
      [10.4, 0.2],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '山馆穿堂南北透景',
    '对景',
    [0, 2.0, -3.2],
    [0, 2.2, 9.0],
    '立于听枫山馆北庭穿堂南望，曲水石拱桥与墨香阁黛瓦尽收眼底。',
  );
  b.addSightline(
    '砖雕门楼框古枫',
    '框景',
    [-6.8, 1.54, 3.05],
    [-6.8, 1.98, -7.2],
    '透过西侧砖雕门楼圆洞，框见北庭百年古红枫、听秋红梅、两罍轩供石与适然亭飞檐。',
  );
  b.addSightline(
    '博古漏窗透南池',
    '漏景',
    [6.4, 1.6, -3.2],
    [-0.2, 1.8, 9.0],
    '隔博古冰梅漏窗隐约窥见南庭弯池荷影与青石拱桥。',
  );
  b.addSightline(
    '墨香阁俯览双庭',
    '借景',
    [10.6, 5.0, 10.8],
    [-3.8, 2.4, -6.2],
    '登墨香阁远眺听枫山馆瓦脊、北庭红枫与东西碑刻连廊。',
  );

  b.addViewpoint({
    name: '南庭池石映墨香',
    subtitle: '曲水石拱桥与墨香阁全景',
    description: '立于南院西南池畔开阔处东眺，清波倒映单孔曲水石拱桥与丹枫云影，听枫山馆、海棠月门、瘦漏太湖秀峰与二层墨香阁疏朗舒展。',
    poeticQuote: '三径竹声连枫韵，一轩墨气接烟霞。',
    cameraPos: [-8.0, 2.35, 13.4],
    lookAt: [1.6, 2.3, 4.6],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '砖雕门楼框丹枫',
    subtitle: '听枫园经典圆洞框景视角',
    description: '自南院透过砖雕门楼圆洞北望，百年古红枫与听秋红梅映照素墙，两罍轩太湖供石与适然亭飞檐尽入画框。',
    poeticQuote: '古枫飒飒听秋声，两罍轩前月色明。',
    cameraPos: [-6.8, 1.54, 3.05],
    lookAt: [-6.8, 1.98, -7.2],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '北院古枫与两罍轩',
    subtitle: '金石书斋核心庭院近观',
    description: '步入听枫山馆北庭，百年古红枫华盖如霞，两罍轩与平斋东西对峙、太湖供石清奇瘦漏，满庭金石书卷清气。',
    poeticQuote: '金石千秋存古意，松枫四壁养闲情。',
    cameraPos: [5.2, 2.0, -4.4],
    lookAt: [-4.2, 2.1, -7.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '墨香阁俯览双庭',
    subtitle: '高视点纵观南北双院连廊',
    description: '自高处俯视听枫园，听枫山馆居中横卧，东西碑刻回廊环抱南北双庭，丹枫碧池各具吴门小品画意。',
    cameraPos: [12.2, 10.6, -12.0],
    lookAt: [-0.4, 1.6, 1.2],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 2. 鹤园 (he-yuan) — 26x26 瘦鹤清池疏朗名园（R7.2 金标精修）
//    中心明朗鹤形池 + 携鹤草堂(桂花厅) + 枕流漱石四面厅(前柱架水) + 梯形馆 + 听秋山馆
//    + 鹤池石拱桥(跨西湾双端落岸) + 岩扉松径门洞 + 连续环池东西回廊
// ============================================================================

function buildHeyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('hy', 26, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Sculpted Crane-Shaped Mirror Pond & Dressed Lakeside Terraces
  //    Grid 26x26 (cellSize 1.5m, world [-19.5, +19.5], perimeter walls at ±18.4)
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(-0.2, 0.2, 10.2, 6.6, 'water', 0.11, 2.4);
  b.paintEllipseWorld(7.2, -2.2, 4.2, 3.0, 'water', 0.1, 3.9);
  // SW lotus creek cove spanned cleanly by 鹤池石拱桥
  b.paintEllipseWorld(-8.4, 4.8, 3.4, 2.4, 'water', 0.08, 1.4);

  // Clean north shore quay in front of 携鹤草堂 (r=3..6 => z in [-15.0,-9.0])
  b.fillRect(2, 3, 6, 22, 'paving');
  // Clean open water immediately under 枕流漱石 front piers (r=16..18, c=11..15 => z in [4.5,9.0])
  b.fillRect(16, 11, 17, 15, 'water');
  // Solid dressed Qing-stone south shore anchoring 枕流漱石 rear (r=19..23 => z in [9.0,16.5])
  b.fillRect(19, 3, 23, 22, 'paving');
  // West & East bank paved corridors (c=1..3 & c=22..24)
  b.fillRect(2, 1, 23, 3, 'paving');
  b.fillRect(2, 22, 23, 24, 'paving');

  // Clean water channel under 鹤池石拱桥 (-8.4, 4.8 => r=15..16, c=6..8, z in [3.0,6.0])
  b.fillRect(15, 6, 16, 8, 'water');
  // Solid dry paved bridge abutments North (r=13..14, c=5..8, z in [0.0,3.0]) & South (r=17..19, c=5..9, z in [6.0,10.5])
  b.fillRect(13, 4, 14, 8, 'paving');
  b.fillRect(17, 4, 19, 9, 'paving');

  // West 听秋山 mound & mossy glades
  b.paintEllipseWorld(-12.6, -2.4, 3.2, 3.6, 'mound', 0.12, 1.7);
  b.paintEllipseWorld(-11.4, -12.6, 3.4, 2.4, 'moss', 0.08, 2.2);
  b.paintEllipseWorld(10.8, 13.2, 3.6, 2.8, 'moss', 0.08, 3.1);

  b.addPerimeterWalls({
    moonGateOn: 'east',
    moonGatePlaque: '岩扉松径',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. Signature Halls, Four-Sided Waterside Lounge, Trapezoid Pavilion & Studies
  // -------------------------------------------------------------------------
  b.add('hall_main', 0.2, -13.2, {
    name: '携鹤草堂',
    label: '携鹤草堂（桂花厅）',
    plaqueText: '携鹤草堂',
    coupletUpper: '携鹤归来松径静',
    coupletLower: '枕流坐久水云闲',
    rotation: 0,
    scale: 1.08,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '俞樾题额「携鹤草堂」，前廊东西壁嵌「岩扉」「松径」细刻砖额，疏朗明净。',
  });

  // South shore: 枕流漱石（四面厅）— rear anchored on r=19 paving (z=9.8), front piers cantilevered over water (z=6.6)!
  b.add('waterside_lounge', 0.4, 8.2, {
    name: '枕流漱石',
    label: '枕流漱石（四面厅）',
    plaqueText: '枕流漱石',
    coupletUpper: '一池清影涵孤月',
    coupletLower: '四面虚窗纳晚风',
    rotation: 180,
    scale: 1.04,
    roofStyle: 'xieshan',
    latticePattern: 'ice_crack',
    architecturalNote: '沙曼翁题额「枕流漱石」，四面落地长窗贴水通透如浮澄波之上。',
  });

  // East corner: 梯形馆 + NW 听秋山馆 + SW 静寄亭 + SE 松鹤轩 + West 岩扉半亭
  b.add('pavilion_fan', 12.6, -3.8, {
    name: '梯形馆',
    label: '梯形馆',
    plaqueText: '梯形馆',
    rotation: -72,
    scale: 0.96,
    roofStyle: 'juanpeng',
    architecturalNote: '因借东界斜墙异形构架，苏州园林极为罕见之梯形水轩。',
  });
  b.add('study', -11.4, -9.8, {
    name: '听秋山馆',
    label: '听秋山馆（鹤巢）',
    plaqueText: '听秋山馆',
    rotation: 18,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '依西北松石假山而立，秋风穿竹桂香满室，故又名「鹤巢」。',
  });
  b.add('pavilion_hex', -12.6, 10.6, {
    name: '静寄亭',
    label: '静寄亭',
    plaqueText: '静寄亭',
    rotation: 35,
    scale: 0.92,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '隐于池西南苍松修竹之间，坐亭静观瘦鹤清池与石拱桥影。',
  });
  b.add('study', 10.6, 13.4, {
    name: '松鹤轩',
    label: '东宅花厅（松鹤轩）',
    plaqueText: '松鹤轩',
    rotation: 180,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '衔接东路清式住宅与西园瘦鹤池境的雅致过渡花厅。',
  });
  b.add('pavilion_half', -15.8, 3.2, {
    name: '岩扉半亭',
    plaqueText: '岩扉亭',
    rotation: 90,
    scale: 0.88,
    roofStyle: 'xieshan',
  });

  // -------------------------------------------------------------------------
  // 3. Semicircular Arch Bridge, Brick-Carved 岩扉松径 Gates & Connected Corridors
  // -------------------------------------------------------------------------
  b.add('bridge_arch', -8.4, 4.6, {
    name: '鹤池石拱桥',
    plaqueText: '鹤池桥',
    rotation: 90,
    scale: 0.88,
    architecturalNote: '青石单孔拱桥飞跨西湾碧水，南北双端稳落青石水埠，桥影映水成圆。',
  });

  // Brick-carved 「岩扉」「松径」 courtyard gates flanking 携鹤草堂
  b.add('gate_moon', 7.8, -11.4, {
    name: '岩扉门楼',
    plaqueText: '岩扉',
    rotation: 128,
    scale: 0.94,
    architecturalNote: '典出孟浩然「忽到庞公栖隐处，岩扉松径长寂寥」，框收古松太湖石峰。',
  });
  b.add('wall_lattice', 10.4, -8.05, {
    name: '东北冰裂花窗',
    rotation: 128,
    latticePattern: 'ice_crack',
    scale: 0.9,
  });
  b.add('gate_begonia', -6.4, -12.6, {
    name: '松径花门',
    plaqueText: '松径',
    rotation: 18,
    scale: 0.9,
  });

  // Continuous Connected Perimeter Corridors (East Wall + South Wall + West Wall)
  b.add('corridor_corner', 16.0, -15.6, { name: '东北转角游廊', rotation: -90, scale: 0.96 });
  b.add('corridor_straight', 11.2, -15.6, { name: '北廊东段', rotation: 0, scale: 0.96 });
  b.add('corridor_straight', 16.0, -10.6, { name: '东岸清风廊·北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 16.0, -5.8, { name: '东岸清风廊·中北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 16.0, -1.0, { name: '东岸清风廊·中南段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 16.0, 3.8, { name: '东岸清风廊·南段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 16.0, 8.6, { name: '东宅通园廊', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', 16.0, 14.0, { name: '东南转角廊', rotation: 180, scale: 0.98 });

  b.add('corridor_corner', -16.0, -14.8, { name: '西北松风转廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', -16.0, 8.8, { name: '西坡南空廊', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', -16.0, 14.4, { name: '西南静寄转廊', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', -11.0, 14.4, { name: '南岸西游廊', rotation: 0, scale: 1.0 });
  b.add('corridor_straight', -6.2, 14.4, { name: '南岸中游廊', rotation: 0, scale: 1.0 });

  // -------------------------------------------------------------------------
  // 4. Sculptural Lake-Stone Rockeries (Strictly Clear of All Buildings!)
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -12.6, -2.6, {
    name: '听秋山假山',
    scale: 1.12,
    rockeryType: '太湖石',
    architecturalNote: '瘦润清奇的太湖石峭壁假山倚西坡而起，与苍松共同烘托瘦鹤池景。',
  });
  b.add('rock_taihu_peak', -7.2, -5.4, {
    name: '鹤骨湖石峰',
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 11.4, 3.6, {
    name: '东岸立峰',
    scale: 1.04,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 7.8, 8.6, {
    name: '南岸驳石',
    scale: 0.94,
  });
  b.add('rock_scatter', -5.8, -8.2, {
    name: '桂厅庭石',
    scale: 0.86,
  });

  // -------------------------------------------------------------------------
  // 5. Four-Season 松鹤清隐 Flora & Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_osmanthus', -5.6, -9.8, { name: '携鹤古金桂', scale: 1.2 });
  b.add('tree_osmanthus', 5.8, -14.8, { name: '银桂古木', scale: 1.15 });
  b.add('tree_pine', -10.8, 12.8, { name: '松径百年白皮松', scale: 1.22 });
  b.add('tree_pine', -14.8, -7.8, { name: '听秋黑松', scale: 1.2 });
  b.add('tree_maple', -14.2, -13.2, { name: '听秋红枫', scale: 1.14 });
  b.add('tree_maple', 13.6, 8.2, { name: '东廊丹枫', scale: 1.12 });
  b.add('tree_magnolia', 13.4, -12.6, { name: '广玉兰', scale: 1.12 });
  b.add('tree_plum', 6.4, 15.6, { name: '古腊梅', scale: 1.08 });
  b.add('tree_willow', 11.6, 6.4, { name: '东岸垂柳', scale: 1.18 });
  b.add('tree_willow', -4.2, 8.6, { name: '鹤池垂柳', scale: 1.16 });
  b.add('bamboo_grove', -17.0, 16.4, { scale: 1.18 });
  b.add('bamboo_grove', 17.0, 16.4, { scale: 1.16 });
  b.add('bamboo_grove', -6.8, -16.8, { scale: 1.15 });
  b.add('bamboo_grove', 6.8, -16.8, { scale: 1.15 });
  b.add('plant_banana', 4.8, 13.6, { name: '厅前芭蕉', scale: 1.04 });
  b.add('plant_banana', -13.6, 6.2, { scale: 1.0 });
  // Lotus clusters well clear of 鹤池石拱桥 (-8.4, 4.6) mirror lane!
  b.add('lotus_pond', -1.8, -0.8, { name: '清池睡莲', scale: 1.16 });
  b.add('lotus_pond', 4.6, 1.4, { scale: 1.1 });
  b.add('lotus_pond', 7.2, -2.4, { scale: 1.04 });

  b.add('lantern_stone', -3.4, -9.2, { scale: 0.92 });
  b.add('lantern_stone', 3.8, -9.2, { scale: 0.92 });
  b.add('lantern_stone', -4.8, 9.6, { scale: 0.92 });
  b.add('lantern_stone', 5.2, 9.6, { scale: 0.92 });
  b.add('lantern_stone', -10.8, 2.2, { scale: 0.9 });
  b.add('stone_table', 12.2, 8.4, { scale: 0.92 });
  b.add('stone_table', -10.2, 13.2, { scale: 0.9 });

  // -------------------------------------------------------------------------
  // 6. Tour Path, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [15.0, 0.2],
    [12.6, -3.8],
    [7.8, -11.4],
    [0.2, -9.6],
    [-6.4, -12.6],
    [-11.2, -6.2],
    [-8.4, 4.6],
    [-4.2, 10.6],
    [0.4, 11.4],
    [10.6, 10.8],
  ];
  b.paintPath(
    [
      [15.4, 0.2],
      [7.8, -11.4],
      [0.2, -9.6],
      [-6.4, -12.6],
      [-8.4, 1.8],
      [-8.4, 8.2],
      [0.4, 11.8],
      [10.6, 11.2],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '携鹤草堂望四面厅',
    '对景',
    [0.2, 2.2, -9.6],
    [0.4, 2.0, 8.2],
    '自携鹤草堂前廊跨越明净瘦鹤池直望枕流漱石四面厅，疏朗开阔。',
  );
  b.addSightline(
    '岩扉门框松石池影',
    '框景',
    [10.55, 1.45, -13.54],
    [-4.2, 2.05, -2.0],
    '透过「岩扉」门洞框见苍松太湖石峰与瘦鹤清池。',
  );
  b.addSightline(
    '梯形馆斜眺听秋山',
    '夹景',
    [12.6, 2.0, -3.8],
    [-12.6, 2.8, -2.6],
    '自东侧异形梯形馆斜穿碧水指向听秋山太湖石峭壁与西湾拱桥。',
  );
  b.addSightline(
    '松径花门透北院',
    '漏景',
    [-6.4, 1.65, -12.6],
    [0.4, 2.0, 8.2],
    '穿过「松径」海棠门洞望见一泓瘦鹤明池与南岸四面厅。',
  );

  b.addViewpoint({
    name: '携鹤草堂望四面厅',
    subtitle: '清朗开阔的南北主轴全景',
    description: '立于携鹤草堂前廊青石水埠，平望一池澄碧与南岸前柱架水的枕流漱石四面厅，疏朗简净、毫无尘俗气。',
    poeticQuote: '携鹤归来松径静，枕流坐久水云闲。',
    cameraPos: [0.2, 2.4, -8.8],
    lookAt: [0.4, 1.9, 7.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '岩扉砖额框松石',
    subtitle: '携鹤草堂东侧门洞框景',
    description: '从镌刻「岩扉」的砖雕圆洞门望向庭院，苍劲黑松、鹤骨湖石峰与瘦鹤明池恰好构成孟浩然鹿门栖隐诗画。',
    poeticQuote: '忽到庞公栖隐处，岩扉松径长寂寥。',
    cameraPos: [10.55, 1.45, -13.54],
    lookAt: [-4.2, 2.05, -2.0],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '鹤池石拱桥与听秋山',
    subtitle: '西湾单孔石拱与湖石峭壁近观',
    description: '自南岸东侧斜望鹤池石拱桥稳跨清溪，半圆石拱倒映澄波，背后听秋山太湖石峭壁、岩扉半亭与听秋山馆层叠生姿。',
    poeticQuote: '一池清影涵孤月，四面虚窗纳晚风。',
    cameraPos: [6.2, 2.15, 3.2],
    lookAt: [-8.6, 2.0, 2.6],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '听秋山高瞰瘦鹤池',
    subtitle: '高视点俯览清池与梯形水轩',
    description: '自西南高处斜瞰全园，瘦鹤形池水明镜般铺展，四面厅、梯形馆、携鹤草堂与东岸长廊错落围合。',
    cameraPos: [-14.2, 11.2, 12.2],
    lookAt: [0.8, 1.8, -1.2],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 3. 北半园 (beiban-yuan) — 22x22 东方留白哲学名园（R7.2 金标精修）
//    二层半重檐藏书楼「且住为佳楼」 + 知足轩(半园草堂) + 怀云半亭 + 连续五曲半廊
//    + 半波舫(船尾泊岸、船首探波) + 贴水半桥(跨镜池双端落岸) + 双半亭呼应
// ============================================================================

function buildBeibanyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('bby', 22, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. North-South Mirror Pond + Crisp Bridge Channel & Half-Boat Berth
  //    Grid 22x22 (cellSize 1.5m, world [-16.5, +16.5], perimeter walls at ±15.4)
  // -------------------------------------------------------------------------
  // Clean north-south mirror pond east of center (r=5..15, c=8..14 => x in [-4.5,+6.0], z in [-9.0,+7.5])
  b.paintEllipseWorld(1.2, -0.6, 5.4, 7.6, 'water', 0.08, 1.7);
  // Crisp open mirror water under 半波舫 prow (r=12..14, c=9..12 => x in [-3.0,+3.0], z in [1.5,6.0])
  b.fillRect(12, 9, 14, 12, 'water');
  // Solid dry west shore anchoring 半波舫 stern (r=12..14, c=4..7 => x in [-10.5,-4.5])
  b.fillRect(12, 4, 14, 7, 'paving');
  // Clean 3.0m water channel directly beneath 贴水半桥 (0.2, 7.6 => r=15..16, c=10..11 => x in [-1.5,+1.5], z in [6.0,9.0])
  b.fillRect(15, 10, 16, 11, 'water');
  // Level dressed Qing-stone bridgehead landings West (c=8..9) & East (c=12..13) on r=15..17!
  b.fillRect(15, 8, 17, 9, 'paving');
  b.fillRect(15, 12, 17, 13, 'paving');
  // South entry quay (r=18..20) & North tower terrace (r=1..4)
  b.fillRect(18, 2, 20, 19, 'paving');
  b.fillRect(1, 2, 4, 19, 'paving');
  // East & West corridor paving strips
  b.fillRect(2, 18, 19, 20, 'paving');
  b.fillRect(2, 1, 19, 3, 'paving');

  // SW rockery mound & NW moss court
  b.paintEllipseWorld(-7.6, 11.4, 2.8, 2.2, 'mound', 0.1, 2.3);
  b.paintEllipseWorld(-8.8, -9.8, 3.2, 2.4, 'moss', 0.08, 1.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '北半园',
    latticePattern: 'begonia',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. Signature "Half" Architecture: 二层半楼 + 知足轩 + 双半亭 + 半波舫 + 知止轩
  // -------------------------------------------------------------------------
  b.add('tower', 1.2, -11.6, {
    name: '且住为佳楼',
    label: '二层半重檐藏书楼（且住为佳楼）',
    plaqueText: '且住为佳',
    rotation: 0,
    scale: 1.02,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '国内古建孤例「二层半」重檐楼阁，取苏轼诗意额「且住为佳」，踞园北统领镜池天际线。',
  });

  b.add('hall_main', -8.8, -3.2, {
    name: '知足轩（半园草堂）',
    label: '知足轩（半园草堂）',
    plaqueText: '半园草堂',
    coupletUpper: '园虽得半天空海阔',
    coupletLower: '事不求全气静神怡',
    rotation: 90,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '悬俞樾手书「半园草堂」匾与千古哲理名联「园虽得半、事不求全」。',
  });

  b.add('pavilion_half', 12.6, -1.2, {
    name: '怀云亭（半亭）',
    label: '怀云亭（半亭）',
    plaqueText: '怀云亭',
    rotation: -90,
    scale: 0.98,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '依东墙仅建半座之四角半亭，水影补半恰成圆满，柱悬「奇石尽含千古秀」。',
  });

  b.add('pavilion_half', -12.8, 8.8, {
    name: '得半亭（西半亭）',
    label: '得半半亭',
    plaqueText: '得半亭',
    rotation: 90,
    scale: 0.86,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '与东壁怀云半亭隔池遥相呼应，成北半园东西双半亭绝妙对景。',
  });

  // Half-Boat 半波舫: stern anchored solidly on West paving (-7.2, 3.8), prow jutting cleanly over mirror water (-1.6, 2.8)!
  b.add('stone_boat', -4.4, 3.3, {
    name: '半波舫',
    label: '半波舫',
    plaqueText: '半波舫',
    rotation: 10,
    scale: 0.88,
    timberFinish: 'nanmu',
    architecturalNote: '贴水探波之半截画舫，船尾泊岸、船首浮波，借镜池倒影补全船身。',
  });

  b.add('study', 10.2, 11.8, {
    name: '知止轩',
    label: '知止书斋',
    plaqueText: '知止轩',
    coupletUpper: '奇石尽含千古秀',
    coupletLower: '春光欲上万年枝',
    rotation: -135,
    scale: 0.86,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '东南隅幽雅书斋，与知足轩、且住为佳楼共筑「知足知止」东方留白空间。',
  });

  // -------------------------------------------------------------------------
  // 3. Precision-Grounded 贴水半桥, Framing Apertures & Continuous 五曲半廊
  // -------------------------------------------------------------------------
  // Low arched Qing-stone bridge spanning clean water (c=10..11), both ends anchored on paved landings!
  b.add('bridge_arch', 0.0, 7.6, {
    name: '贴水半桥',
    label: '贴水半桥',
    plaqueText: '贴水半桥',
    rotation: 0,
    scale: 0.84,
    architecturalNote: '青石单拱贴水半桥稳跨南池窄口，半实半虚倒影合成一轮圆满桥影。',
  });

  // Continuous Connected 五曲半廊 (NE corner -> North-East -> East north -> 怀云亭 -> East south -> SE corner)
  b.add('corridor_corner', 12.6, -12.4, { name: '五曲半廊·东北折角', rotation: -90, scale: 0.92 });
  b.add('corridor_straight', 7.8, -12.4, { name: '且住楼东连廊', rotation: 0, scale: 0.96 });
  b.add('corridor_straight', 12.6, -7.6, { name: '五曲半廊·北段', rotation: 90, scale: 0.96 });
  b.add('corridor_straight', 12.6, 3.8, { name: '五曲半廊·南段', rotation: 90, scale: 0.96 });
  b.add('corridor_corner', 12.6, 8.6, { name: '五曲半廊·东南折角', rotation: 180, scale: 0.92 });

  // NW connected corridor balancing northern skyline around 且住为佳楼 & 知足轩
  b.add('corridor_corner', -12.6, -12.4, { name: '西北留白转廊', rotation: 0, scale: 0.92 });
  b.add('corridor_straight', -7.8, -12.4, { name: '且住楼西连廊', rotation: 0, scale: 0.96 });
  b.add('corridor_straight', -12.6, -7.6, { name: '知足轩北连廊', rotation: 90, scale: 0.96 });

  // Framing Half-Moon Gate & Begonia Lattice Window
  b.add('gate_moon', -4.8, -8.0, {
    name: '半月洞门',
    plaqueText: '知足',
    rotation: 45,
    scale: 0.88,
  });
  b.add('wall_lattice', 8.0, -7.2, {
    name: '半廊海棠花窗',
    rotation: 45,
    latticePattern: 'begonia',
    scale: 0.88,
  });

  // -------------------------------------------------------------------------
  // 4. Sculptural Taihu & Yellow-Stone Rockeries (Zero Building Overlaps!)
  // -------------------------------------------------------------------------
  b.add('rock_taihu_peak', 9.2, 2.8, {
    name: '怀云奇石',
    scale: 1.08,
    rockeryType: '太湖石',
    architecturalNote: '呼应怀云半亭「奇石尽含千古秀」名联之瘦漏太湖孤峰。',
  });
  b.add('rock_yellow_hill', -7.2, 11.4, {
    name: '南庭假山',
    scale: 0.92,
    rockeryType: '湖石黄石并用',
  });
  b.add('rock_scatter', -3.6, -6.4, {
    name: '北岸驳石',
    scale: 0.84,
  });
  b.add('rock_scatter', 8.2, -3.4, {
    name: '半亭矶石',
    scale: 0.84,
  });

  // -------------------------------------------------------------------------
  // 5. Four-Season Flora & Courtyard Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_plum', 10.6, -10.4, { name: '春光腊梅', scale: 1.04 });
  b.add('tree_osmanthus', -5.4, -10.6, { name: '百年古桂', scale: 1.08 });
  b.add('tree_magnolia', -10.8, 3.6, { name: '古紫藤玉兰', scale: 1.04 });
  b.add('tree_maple', 8.6, 6.8, { name: '半池红枫', scale: 1.04 });
  b.add('tree_pine', -9.8, -8.8, { name: '知足苍松', scale: 1.06 });
  b.add('tree_willow', 6.6, 8.8, { name: '镜池垂柳', scale: 1.08 });
  b.add('bamboo_grove', 13.8, 13.4, { scale: 1.1 });
  b.add('bamboo_grove', -13.8, 13.4, { scale: 1.1 });
  b.add('bamboo_grove', 13.8, -13.8, { scale: 1.08 });
  b.add('bamboo_grove', -13.8, -13.8, { scale: 1.08 });
  b.add('plant_banana', -13.2, -3.2, { name: '听雨芭蕉', scale: 1.0 });
  b.add('plant_banana', 4.8, 12.6, { scale: 0.98 });
  // Lotus strictly in north-central pond (leaving 贴水半桥 reflection lane at z=7.6 crystal clear!)
  b.add('lotus_pond', 2.4, -3.6, { name: '半池睡莲', scale: 0.96 });
  b.add('lotus_pond', 3.4, 0.8, { scale: 0.92 });

  b.add('lantern_stone', -2.8, 8.6, { scale: 0.86 });
  b.add('lantern_stone', 2.8, 8.6, { scale: 0.86 });
  b.add('lantern_stone', 6.8, -1.2, { scale: 0.86 });
  b.add('lantern_stone', -4.2, -10.4, { scale: 0.86 });
  b.add('stone_table', -3.4, 12.2, { scale: 0.86 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0.0, 13.2],
    [-3.2, 8.2],
    [0.0, 7.6],
    [4.4, 7.6],
    [9.4, 5.4],
    [9.4, -1.2],
    [5.2, -8.8],
    [1.2, -8.8],
    [-4.8, -8.0],
    [-5.2, -2.6],
  ];
  b.paintPath(
    [
      [0.0, 13.4],
      [-3.4, 8.4],
      [4.2, 8.4],
      [9.4, 5.4],
      [10.2, -1.2],
      [5.4, -9.2],
      [-4.8, -8.0],
      [-5.6, -2.4],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '半桥北望二层半楼',
    '对景',
    [0.0, 2.0, 10.6],
    [1.2, 4.4, -11.6],
    '自贴水半桥南岸北望且住为佳楼、怀云半亭与半波舫在水面双倍成影。',
  );
  b.addSightline(
    '五曲半廊花窗框半亭',
    '框景',
    [5.9, 1.45, -9.3],
    [12.6, 1.75, -2.6],
    '透过东侧半廊海棠花窗望向怀云半亭飞檐与粉墙倒影。',
  );
  b.addSightline(
    '半月洞门透半园草堂',
    '漏景',
    [-2.4, 1.65, -10.4],
    [-8.8, 2.0, -3.2],
    '经北庭半月洞门隐约望见知足轩檐角与太湖奇石。',
  );
  b.addSightline(
    '半波舫沿池望楼',
    '夹景',
    [-4.4, 1.8, 3.3],
    [1.2, 4.0, -11.6],
    '坐于半波舫船舱，半亭与草堂夹水引导视线直指二层半藏书楼。',
  );

  b.addViewpoint({
    name: '半桥北望二层半楼',
    subtitle: '实半虚全的镜池经典全景',
    description: '立于贴水半桥南岸北望，国内孤例「二层半」重檐且住为佳楼、半波舫与怀云半亭在如镜池水中双倍成影，以半见全。',
    poeticQuote: '园虽得半身有余闲便觉天空海阔，事不求全心常知足自然气静神怡。',
    cameraPos: [0.0, 2.15, 11.4],
    lookAt: [0.8, 2.6, -6.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '五曲半廊框半亭',
    subtitle: '依墙半廊与怀云半亭框景',
    description: '从五曲半廊海棠花窗斜望依东墙而立的怀云半亭，半边飞檐与奇石腊梅如水墨剪纸般印于白墙之上。',
    poeticQuote: '奇石尽含千古秀，春光欲上万年枝。',
    cameraPos: [5.9, 1.45, -9.3],
    lookAt: [12.6, 1.75, -2.6],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '镜池近观半波舫',
    subtitle: '水影补半的旱船与知足轩视角',
    description: '自东岸怀云奇石畔西望，半波舫船尾泊岸、船首探波，知足轩横卧西岸，满池澄波倒映半实半虚禅意。',
    poeticQuote: '亭廊桥舫总留半，二层半楼映碧漪。',
    cameraPos: [5.6, 2.0, 4.2],
    lookAt: [-5.4, 2.0, 1.6],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '且住为佳楼俯瞰半园',
    subtitle: '高视点总览半园水墨留白',
    description: '自二层半藏书楼高处俯视，南北明池居于连续半廊与粉墙黛瓦怀抱之中，寸土留白尽得东方知足哲思。',
    cameraPos: [-11.2, 10.6, -11.0],
    lookAt: [0.8, 1.8, 1.0],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 4. 南半园 (nanban-yuan) — 28x28 清初大黄石绝壁名园（R7.2 金标精修）
//    2021复建史氏半园：北东雄峻半园黄石山崖 + 重檐双亭(风亭/高亭) + 澄碧大池
//    + 半园草堂/四宜楼/还读书斋/不系舟/双荫轩/月榭 + 双桥跨湾落岸 + 东西连续爬山廊
// ============================================================================

function buildNanbanyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('nby', 28, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Grand Yellow-Stone Cliff Mounds + Organic Mossy Waterfront + Mirror Pool
  //    Grid 28x28 (cellSize 1.5m, world [-21.0, +21.0], perimeter walls at ±19.9)
  //    Natural 'moss' wraps the entire northern cliff base right into the pond edge,
  //    eliminating flat courtyard tiles & rigid curbs under the 黄石绝壁 rockery!
  // -------------------------------------------------------------------------
  // Soft organic mossy embankment wrapping the entire northern cliff & mountain range (r=2..11, c=3..24)
  b.fillRect(2, 3, 11, 24, 'moss');
  // Grand northern yellow-stone ridge mounds (supporting 高亭 & 风亭 cleanly behind cliffs)
  b.paintEllipseWorld(7.6, -13.6, 6.8, 4.2, 'mound', 0.14, 2.2);
  b.paintEllipseWorld(-5.0, -14.0, 5.4, 3.8, 'mound', 0.13, 3.1);
  // Central-south grand mirror pool lapping organically right up to the mossy yellow-stone cliffs (~24% water)
  b.paintEllipseWorld(0.4, 0.4, 11.8, 6.4, 'water', 0.12, 1.9);
  b.paintEllipseWorld(-7.8, 4.2, 4.2, 3.4, 'water', 0.1, 3.4);
  b.paintEllipseWorld(8.4, 4.4, 4.2, 3.2, 'water', 0.1, 2.7);

  // Dressed Qing-stone south central quay in front of 半园草堂 (r=18..22, c=10..17 => x in [-6.0,+6.0], z in [6.0,13.5])
  b.fillRect(18, 10, 22, 17, 'paving');
  // West Bank pier anchoring 不系舟 stern (r=14..16, c=4..6 => x in [-15.0,-10.5]) & open water under prow (c=7..11)
  b.fillRect(14, 4, 16, 6, 'paving');
  b.fillRect(13, 7, 16, 11, 'water');
  // East Bank shore anchoring 双荫轩 rear (r=13..16, c=22..25 => x in [12.0,18.0]) & open water under front piers (c=19..21)
  b.fillRect(13, 22, 16, 25, 'paving');
  b.fillRect(13, 19, 16, 21, 'water');

  // West Arch Bridge (半园石拱桥 at -7.8, 6.2, rot=0): clean water channel (c=8..9, r=16..19) + dry abutments (c=6..7 & c=10..11)
  b.fillRect(16, 8, 19, 9, 'water');
  b.fillRect(17, 5, 19, 7, 'paving');
  b.fillRect(17, 10, 19, 11, 'paving');

  // East Zigzag Bridge (碧池曲桥 at 8.2, 6.2, rot=0): clean water channel (c=18..20, r=16..19) + dry abutments (c=16..17 & c=21..23)
  b.fillRect(16, 18, 19, 20, 'water');
  b.fillRect(17, 16, 19, 17, 'paving');
  b.fillRect(17, 21, 19, 24, 'paving');

  // Perimeter corridor promenades & 还读书斋 court paving
  b.fillRect(2, 24, 24, 26, 'paving');
  b.fillRect(2, 1, 24, 3, 'paving');
  b.fillRect(20, 2, 25, 25, 'paving');
  // Quiet moss pockets
  b.paintEllipseWorld(-14.6, 15.2, 3.8, 3.2, 'moss', 0.08, 1.6);
  b.paintEllipseWorld(14.8, -14.8, 3.4, 2.8, 'moss', 0.08, 2.5);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '史氏半园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. South Main Halls, Secluded Study, Twin Cliff Pavilions & Waterside Gems
  // -------------------------------------------------------------------------
  b.add('hall_main', 0.6, 13.8, {
    name: '半园草堂',
    label: '半园草堂',
    plaqueText: '半园草堂',
    coupletUpper: '园虽得半天空海阔',
    coupletLower: '事不求全气静神怡',
    rotation: 180,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '2021年依陈从周测绘档案原貌复建之临池主厅，正对雄峻清初黄石绝壁。',
  });
  b.add('tower', 13.8, 14.2, {
    name: '四宜楼',
    label: '四宜楼',
    plaqueText: '四宜楼',
    rotation: -145,
    scale: 1.0,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '春夏秋冬四时皆宜之观景重楼，俯瞰大池黄石与城南灰瓦。',
  });
  b.add('study', -14.6, 15.6, {
    name: '还读书斋',
    label: '还读书斋',
    plaqueText: '还读书斋',
    coupletUpper: '虽无管弦丝竹',
    coupletLower: '论文把酒足叙幽情',
    rotation: 145,
    scale: 0.96,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '史氏藏书攻读幽院，由喧入静、与宏阔山水主景动静相分。',
  });

  // Iconic Double-Eaved Twin Cliff Pavilions (重檐双亭：高亭 / 风亭 — crowning the yellow-stone cliff skyline!)
  b.add('pavilion_square', 7.6, -13.6, {
    name: '高亭（重檐亭）',
    label: '重檐双亭 · 高亭',
    plaqueText: '高亭',
    yOffset: 1.92,
    rotation: 12,
    scale: 1.04,
    roofStyle: 'xieshan',
    timberFinish: 'vermilion',
    architecturalNote: '雄峙半园黄石山绝顶之重檐高亭，飞檐双叠如鹰隼临风。',
  });
  b.add('pavilion_hex', -4.8, -14.2, {
    name: '风亭（重檐亭）',
    label: '重檐双亭 · 风亭',
    plaqueText: '风亭',
    yOffset: 1.48,
    rotation: -18,
    scale: 0.96,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '与高亭并峙北岭山巅，共塑南半园标志性「重檐双亭」剪影。',
  });

  // Waterside 不系舟 (stern on West pier, prow over water!), 双荫轩 (rear on East bank, front piers over water!), 月榭
  b.add('stone_boat', -9.2, 1.8, {
    name: '不系舟',
    label: '不系舟',
    plaqueText: '不系舟',
    rotation: 10,
    scale: 1.0,
    timberFinish: 'nanmu',
    architecturalNote: '典出庄子「泛若不系之舟」，船尾泊西埠、船首探入清波湾畔。',
  });
  b.add('waterside_lounge', 12.2, 1.8, {
    name: '双荫轩',
    label: '双荫轩（挹爽轩）',
    plaqueText: '双荫轩',
    rotation: -90,
    scale: 0.98,
    roofStyle: 'xieshan',
    architecturalNote: '后坐东岸、前架水柱之清幽水榭，与西侧不系舟隔池遥望。',
  });
  b.add('pavilion_fan', -13.6, -3.2, {
    name: '月榭',
    label: '月榭',
    plaqueText: '月榭',
    rotation: 72,
    scale: 0.9,
    roofStyle: 'juanpeng',
    architecturalNote: '依黄石西坡而立之扇面水轩，最宜月夜听泉观崖影。',
  });

  // -------------------------------------------------------------------------
  // 3. Precision-Grounded Dual Bridges, Enclosed Study Gate & Continuous Corridors
  // -------------------------------------------------------------------------
  b.add('bridge_arch', -7.8, 6.2, {
    name: '半园石拱桥',
    plaqueText: '半园桥',
    rotation: 0,
    scale: 0.9,
    architecturalNote: '单孔青石拱桥跨池西湾，满月桥影映波，连接草堂月台与不系舟水埠。',
  });
  b.add('bridge_zigzag', 8.2, 6.2, {
    name: '碧池曲桥',
    plaqueText: '碧池曲桥',
    rotation: 0,
    scale: 0.96,
    architecturalNote: '低平青石九曲桥凌波跨东湾，两端稳落南北青石步台。',
  });

  // Enclosed 还读书斋 Courtyard Partition with Framing Moon Gate & Lattice Walls
  b.add('gate_moon', -8.4, 11.4, {
    name: '还读幽院门',
    plaqueText: '还读',
    rotation: -38,
    scale: 0.96,
    architecturalNote: '还读书斋圆洞门，框剪碧池波光、不系舟与北岸雄峻黄石峭崖。',
  });
  b.add('wall_lattice', -11.8, 8.75, {
    name: '书斋西冰裂花窗',
    rotation: -38,
    latticePattern: 'ice_crack',
    scale: 0.94,
  });
  b.add('wall_lattice', -5.0, 14.05, {
    name: '书斋东海棠花窗',
    rotation: -38,
    latticePattern: 'begonia',
    scale: 0.94,
  });

  // Continuous Connected East Climbing Corridor (爬山游廊: NE corner -> East bank -> SE corner)
  b.add('corridor_corner', 17.4, -15.4, { name: '东北山顶转廊', rotation: -90, scale: 0.98 });
  b.add('corridor_straight', 12.6, -15.4, { name: '高亭北联廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', 17.4, -10.4, { name: '爬山游廊·北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 17.4, -5.6, { name: '爬山游廊·中北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 17.4, -0.8, { name: '爬山游廊·中段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 17.4, 4.0, { name: '爬山游廊·南段', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', 17.4, 9.0, { name: '东南四宜转廊', rotation: 180, scale: 0.98 });

  // Continuous Connected West Corridor (NW corner -> West cliff -> SW corner)
  b.add('corridor_corner', -17.4, -15.4, { name: '西北风亭转廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', -12.4, -15.4, { name: '风亭北联廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', -17.4, -10.4, { name: '西崖北游廊', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -17.4, 1.8, { name: '西岸临波廊', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -17.4, 6.6, { name: '西岸南游廊', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', -17.4, 11.6, { name: '西南还读转廊', rotation: 90, scale: 0.98 });

  // -------------------------------------------------------------------------
  // 4. Grand Early-Qing Yellow-Stone Cliff Range Seated Organically at Water's Edge
  //    (Varied scale & rotation so cliffs never look like cloned boxy blocks, keeping vermilion 高亭 peeking cleanly above!)
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -0.4, -7.2, {
    name: '半园黄石山主崖',
    label: '半园黄石山',
    rotation: 138,
    yOffset: 0.12,
    scale: 1.18,
    rockeryType: '黄石',
    architecturalNote: '清初顺治间叠山大师遗作，大型黄石壁立千仞、绝壁悬崖如北宋范宽山水。',
  });
  b.add('rock_yellow_hill', 11.8, -7.6, {
    name: '黄石东崖峭壁',
    rotation: -118,
    yOffset: 0.15,
    scale: 1.12,
    rockeryType: '黄石',
  });
  b.add('rock_yellow_hill', -10.8, -9.6, {
    name: '黄石西峰',
    rotation: -135,
    yOffset: 0.28,
    scale: 1.08,
    rockeryType: '黄石',
  });
  b.add('rock_cave', 5.0, -6.8, {
    name: '黄石山腹幽洞',
    rotation: -26,
    yOffset: 0.0,
    scale: 0.86,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', -14.6, 5.4, {
    name: '西湾湖石立峰',
    scale: 1.06,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 14.0, -3.6, {
    name: '东崖山脚驳石',
    rockeryType: '黄石',
    rotation: 34,
    scale: 0.94,
  });
  b.add('rock_scatter', -4.8, -6.0, {
    name: '北岸临池矶石',
    rockeryType: '黄石',
    rotation: 42,
    scale: 0.9,
  });
  b.add('rock_scatter', 2.8, -6.2, {
    name: '黄石临水矶石',
    rockeryType: '黄石',
    rotation: -58,
    scale: 0.86,
  });

  // -------------------------------------------------------------------------
  // 5. Ancient Mountain Trees, Cliff-Framing Greenery, Four-Season Flora & Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_pine', 1.4, -13.6, { name: '崖顶古松', yOffset: 1.0, scale: 1.24 });
  b.add('tree_pine', 2.6, -10.4, { name: '崖畔古松', yOffset: 0.55, scale: 1.08 });
  b.add('tree_pine', -9.8, -13.2, { name: '风亭古朴树', yOffset: 0.75, scale: 1.22 });
  b.add('tree_maple', 13.6, -11.8, { name: '绝壁丹枫', yOffset: 0.65, scale: 1.22 });
  b.add('tree_maple', -7.4, -9.6, { name: '崖壁红枫', yOffset: 0.35, scale: 1.06 });
  b.add('tree_maple', -14.8, -12.6, { name: '西峰红枫银杏', scale: 1.18 });
  b.add('tree_osmanthus', -10.8, 17.6, { name: '百年古桂', scale: 1.18 });
  b.add('tree_magnolia', 8.2, 17.4, { name: '白玉兰', scale: 1.14 });
  b.add('tree_plum', -5.4, 17.4, { name: '寒梅', scale: 1.1 });
  b.add('tree_willow', -12.6, 7.6, { name: '西湾垂柳', scale: 1.18 });
  b.add('tree_willow', 13.4, 6.2, { name: '东岸垂柳', scale: 1.16 });
  b.add('bamboo_grove', 10.6, -10.8, { name: '绝壁翠竹', yOffset: 0.45, scale: 1.08 });
  b.add('bamboo_grove', -18.2, 17.6, { scale: 1.22 });
  b.add('bamboo_grove', 18.2, 17.6, { scale: 1.2 });
  b.add('bamboo_grove', 18.4, -17.6, { scale: 1.18 });
  b.add('bamboo_grove', -18.4, -17.6, { scale: 1.18 });
  b.add('plant_banana', -3.4, -8.2, { name: '临崖芭蕉', scale: 0.96 });
  b.add('plant_banana', 6.4, 14.4, { scale: 1.06 });
  b.add('plant_banana', -15.6, 10.6, { scale: 1.04 });
  // Lotus beds cleanly in open central water (keeping 西拱桥 -7.8,6.2 mirror lane clear!)
  b.add('lotus_pond', -2.6, 0.8, { scale: 1.2 });
  b.add('lotus_pond', 3.4, 2.2, { scale: 1.18 });
  b.add('lotus_pond', 7.2, -0.4, { scale: 1.12 });

  b.add('lantern_stone', -2.8, 9.6, { scale: 0.94 });
  b.add('lantern_stone', 4.0, 9.6, { scale: 0.94 });
  b.add('lantern_stone', -11.4, 6.2, { scale: 0.92 });
  b.add('lantern_stone', 12.2, 7.8, { scale: 0.92 });
  b.add('lantern_stone', 4.6, -11.2, { yOffset: 0.85, scale: 0.92 });
  b.add('stone_table', -14.4, 10.6, { scale: 0.94 });
  b.add('stone_table', 10.4, 16.2, { scale: 0.94 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0.6, 18.2],
    [0.6, 9.6],
    [-4.8, 6.4],
    [-7.8, 6.2],
    [-11.8, 6.2],
    [-11.8, 1.8],
    [8.2, 6.2],
    [13.8, 6.2],
    [15.4, -4.8],
    [7.4, -12.4],
  ];
  b.paintPath(
    [
      [0.6, 18.2],
      [0.6, 9.6],
      [-5.2, 6.4],
      [-8.4, 11.4],
      [-11.8, 6.2],
      [5.4, 6.4],
      [13.4, 6.4],
      [15.6, -6.2],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '草堂正望黄石绝壁',
    '对景',
    [0.6, 2.3, 9.6],
    [6.8, 4.4, -14.2],
    '跨澄池仰观壁立千仞的清初半园黄石山与峰巅重檐双亭。',
  );
  b.addSightline(
    '还读门框不系舟与峭崖',
    '框景',
    [-10.6, 1.45, 14.2],
    [2.8, 2.15, -2.9],
    '自还读幽院月洞门斜望，碧池波光、石拱桥与半园黄石绝壁框入门景之中。',
  );
  b.addSightline(
    '爬山廊引向重檐高亭',
    '夹景',
    [17.4, 2.0, -5.6],
    [7.4, 4.4, -14.2],
    '沿东壁爬山游廊拾级而上，视线顺崖壁直抵重檐高亭。',
  );
  b.addSightline(
    '东湾斜望不系舟',
    '对景',
    [5.2, 2.0, 7.6],
    [-9.2, 2.0, 1.8],
    '自中南水埠西望半园石拱桥与船首探波的不系舟。',
  );

  b.addViewpoint({
    name: '草堂正望黄石绝壁',
    subtitle: '清初大黄石假山与重檐双亭主景',
    description: '立于半园草堂月台，跨澄池直面壁立如削的清初半园黄石大假山与山巅重檐高亭、风亭，气韵如北宋范宽山水巨幛。',
    poeticQuote: '石峰雄峙，池水澄碧，取止足不盈之义也。',
    cameraPos: [0.6, 2.4, 9.4],
    lookAt: [2.2, 3.1, -8.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '还读幽院月门框峭崖',
    subtitle: '书斋圆洞门框景碧池黄崖',
    description: '自还读书斋圆洞门内斜望，碧池、半园石拱桥与赭黄绝壁及重檐亭角跃然画框之中。',
    poeticQuote: '园虽得半，身有余闲便觉天空海阔。',
    cameraPos: [-10.6, 1.45, 14.2],
    lookAt: [2.8, 2.15, -2.9],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '半园石拱桥与不系舟',
    subtitle: '西湾单拱映月与旱船近观',
    description: '立于草堂前青石矶岸西望，半园石拱桥单孔圆拱倒映清波，不系舟探水泊岸，月榭与黄石西峰层层相映。',
    poeticQuote: '虽无管弦丝竹，论文把酒足叙幽情。',
    cameraPos: [3.8, 2.0, 7.8],
    lookAt: [-8.6, 1.9, 2.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '重檐高亭俯瞰全园',
    subtitle: '黄石主峰之巅全景俯瞰',
    description: '登临东北高处俯览史氏半园全境，清初黄石峰峦、双桥明池、半园草堂、四宜楼与东西爬山连廊尽收眼底。',
    cameraPos: [15.8, 12.6, -15.6],
    lookAt: [-0.6, 1.8, 2.0],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 5. 朴园 (pu-yuan) — 28x28 民国中西合璧名园（R7.2 金标精修）
//    宽广中心水池 + 沧浪汀矶双桥分水(九曲石板桥 + 朴园石拱桥) + 临池四面厅
//    + 民国中西合璧主楼 + 湖畔水榭(前柱架水) + 清芬室花厅 + 抱朴斋 + 连续东西游廊
// ============================================================================

function buildPuyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('py', 28, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Central Pool Divided by Twin Bridges + Clean Waterfront & Quay Landings
  //    Grid 28x28 (cellSize 1.5m, world [-21.0, +21.0], perimeter walls at ±19.9)
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(-0.4, 0.2, 10.6, 7.6, 'water', 0.11, 2.5);

  // Central dressed granite islet (沧浪汀矶: r=13..15, c=13..15 => x in [-1.5,+3.0], z in [-1.5,+3.0])
  b.fillRect(13, 13, 15, 15, 'paving');
  // Open emerald water channel under 朴园石拱桥 (r=10..12, c=12..16 => z in [-6.0,-1.5])
  b.fillRect(10, 12, 12, 16, 'water');
  // Open emerald water channel under 九曲石板桥 & broad open SW reflection bay (r=16..18, c=9..16 => z in [3.0,7.5])
  b.fillRect(16, 9, 18, 16, 'water');
  // North quay (r=6..9) & South quay (r=19..24) solid dry paving
  b.fillRect(5, 5, 9, 23, 'paving');
  b.fillRect(19, 3, 25, 25, 'paving');
  // East bank anchoring 湖畔水榭 rear (c=22..26) & open water beneath front piers (c=19..21, r=11..15)
  b.fillRect(11, 19, 15, 21, 'water');
  b.fillRect(2, 22, 25, 26, 'paving');
  // West bank corridor paving
  b.fillRect(2, 1, 25, 3, 'paving');

  // NW 石包土大假山 mound + soft moss skirt (preventing mound-paving warp!) & moss glades
  b.paintEllipseWorld(-12.6, -12.8, 6.4, 5.4, 'moss', 0.1, 1.9);
  b.paintEllipseWorld(-12.2, -5.8, 4.8, 4.0, 'moss', 0.1, 2.8);
  b.paintEllipseWorld(-12.6, -12.8, 4.8, 4.0, 'mound', 0.12, 1.9);
  b.paintEllipseWorld(-12.2, -5.8, 3.2, 2.6, 'mound', 0.12, 2.8);
  b.paintEllipseWorld(12.8, 11.4, 4.4, 3.6, 'moss', 0.08, 2.7);
  b.paintEllipseWorld(13.2, -12.6, 4.2, 3.4, 'moss', 0.08, 1.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '朴园',
    latticePattern: 'rhombus',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. East-Meets-West Signature Halls, Tower, Waterside Lounge & Hill Pavilion
  // -------------------------------------------------------------------------
  b.add('hall_main', 0.6, -13.2, {
    name: '临池四面厅',
    label: '临池四面厅',
    plaqueText: '临池四面厅',
    coupletUpper: '半城烟水归画本',
    coupletLower: '一池松石守素心',
    rotation: 0,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    architecturalNote: '苏式四面落地长窗巧镶民国彩色压花玻璃，古典木作与海派光影奇妙共振。',
  });

  b.add('tower', 3.4, 14.4, {
    name: '民国中西合璧主楼',
    label: '民国中西合璧主楼',
    plaqueText: '朴园主楼',
    rotation: 180,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '兼采中式歇山瓦顶与西式拱券窗廊、宽大阳台，1932年海派实业家宅园典范。',
  });

  // East Waterside Lounge: rear anchored on East bank (12.2, -0.4), front piers over water (9.0, -0.4)!
  b.add('waterside_lounge', 10.6, -0.4, {
    name: '湖畔水榭',
    label: '湖畔水榭',
    plaqueText: '清芬水榭',
    rotation: -90,
    scale: 1.02,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '后半坐岸、前半石柱架于明池东波，与南岸民国主楼遥成古今对景。',
  });

  b.add('hall_mandarin', -12.0, 12.6, {
    name: '花厅（清芬室）',
    label: '清芬室花厅',
    plaqueText: '清芬室',
    coupletUpper: '海派风华入旧吴',
    coupletLower: '彩窗花影映清渠',
    rotation: 145,
    scale: 0.96,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    architecturalNote: '西南雅集花厅，空间轩朗大方，兼具苏式雕格与民国沙龙气度。',
  });

  b.add('pavilion_hex', -13.4, -13.2, {
    name: '朴山亭',
    label: '石山山亭',
    plaqueText: '朴山亭',
    yOffset: 1.18,
    rotation: 35,
    scale: 0.94,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '耸立西北石包土大假山巅，登亭俯瞰碧池双桥与桃花坞粉墙黛瓦。',
  });

  b.add('study', 13.4, -13.2, {
    name: '抱朴斋',
    label: '抱朴书斋',
    plaqueText: '抱朴斋',
    rotation: -45,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '东北隅清幽书斋，取老子「见素抱朴」之旨收束东北背景。',
  });

  // -------------------------------------------------------------------------
  // 3. Precision-Grounded Twin Bridges, Framing Gates & Connected Corridors
  // -------------------------------------------------------------------------
  // South Zigzag Bridge: South quay (0.1, 8.7) <-> Central Islet (1.1, 2.1), center (0.6, 5.4) over open water!
  b.add('bridge_zigzag', 0.6, 5.4, {
    name: '九曲石板桥',
    label: '九曲石板桥',
    plaqueText: '九曲桥',
    rotation: 90,
    scale: 1.06,
    architecturalNote: '贴水青石九曲桥连通南岸与池心沧浪汀矶，划分水面聚散层次。',
  });
  // North Semicircular Arch Bridge: Central Islet (0.6, -1.2) <-> North Quay (0.6, -6.4), center (0.6, -3.8) over open water!
  b.add('bridge_arch', 0.6, -3.8, {
    name: '朴池石拱桥',
    plaqueText: '朴池桥',
    rotation: 90,
    scale: 0.9,
    architecturalNote: '单孔青石拱桥稳跨北池明波，圆拱水影与临池四面厅南北呼应。',
  });

  // Framing Begonia Gate & Colored-Glass Lattice Wall (set cleanly back on SW court clear of south shore VP1)
  b.add('gate_begonia', -8.0, 11.8, {
    name: '清芬海棠门',
    plaqueText: '抱朴',
    rotation: 38,
    scale: 0.94,
  });
  b.add('wall_lattice', -11.4, 9.2, {
    name: '清芬花窗壁',
    rotation: 38,
    latticePattern: 'begonia',
    scale: 0.86,
  });
  b.add('wall_lattice', 8.2, -9.8, {
    name: '菱格彩窗廊壁',
    rotation: -75,
    latticePattern: 'rhombus',
    scale: 0.94,
  });

  // Continuous Connected East Gallery (NE corner -> East bank -> SE corner -> South-East)
  b.add('corridor_corner', 17.4, -15.4, { name: '东北抱朴转廊', rotation: -90, scale: 0.98 });
  b.add('corridor_straight', 17.4, -10.4, { name: '东岸游廊·北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 17.4, -5.6, { name: '东岸游廊·中北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 17.4, -0.8, { name: '东岸游廊·中段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 17.4, 4.0, { name: '东岸游廊·中南段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 17.4, 8.8, { name: '东岸游廊·南段', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', 17.4, 13.8, { name: '东南洋楼转廊', rotation: 180, scale: 0.98 });
  b.add('corridor_straight', 12.4, 13.8, { name: '南庭东连廊', rotation: 0, scale: 1.0 });

  // Continuous Connected West Gallery (NW corner -> West mountain bank -> SW corner)
  b.add('corridor_corner', -17.4, -15.4, { name: '西北朴山转廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', -17.4, -10.4, { name: '西岸松风廊·北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -17.4, -5.6, { name: '西岸松风廊·中段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -17.4, -0.8, { name: '西岸松风廊·南段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -17.4, 4.0, { name: '西岸花影廊', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', -17.4, 9.0, { name: '西南清芬转廊', rotation: 90, scale: 0.98 });

  // -------------------------------------------------------------------------
  // 4. 石包土大假山 & Lake Rocks (Strictly Clear of All Buildings!)
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -12.2, -5.8, {
    name: '石包土大假山',
    yOffset: 0.55,
    scale: 1.22,
    rockeryType: '湖石黄石并用',
    architecturalNote: '内实黄土以养百年雪松香樟，外缀太湖石与黄石营造峻峰洞壑。',
  });
  b.add('rock_yellow_hill', -7.2, -13.8, {
    name: '北坡叠石',
    yOffset: 0.45,
    scale: 1.02,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 11.2, -6.8, {
    name: '东池太湖峰',
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -7.8, 7.6, {
    name: '西南岸湖石',
    scale: 0.94,
  });
  b.add('rock_scatter', 11.8, 5.4, {
    name: '东岸驳石',
    scale: 0.92,
  });

  // -------------------------------------------------------------------------
  // 5. Republican Cedar/Magnolia & Four-Season Flora + Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_pine', -15.2, -9.8, { name: '百年雪松', yOffset: 0.7, scale: 1.28 });
  b.add('tree_pine', -9.4, -10.4, { name: '古香樟松', yOffset: 0.55, scale: 1.22 });
  b.add('tree_magnolia', 9.6, 12.6, { name: '百年广玉兰', scale: 1.22 });
  b.add('tree_magnolia', -4.2, -14.8, { name: '玉兰花树', scale: 1.12 });
  b.add('tree_osmanthus', -4.2, 15.6, { name: '老桂花', scale: 1.16 });
  b.add('tree_maple', 14.4, 5.2, { name: '秋色红枫', scale: 1.16 });
  b.add('tree_maple', -14.8, 4.6, { name: '西岸红枫', scale: 1.12 });
  b.add('tree_willow', -11.4, 2.2, { name: '西池垂柳', scale: 1.18 });
  b.add('tree_willow', 8.8, 6.2, { name: '东湾垂柳', scale: 1.16 });
  b.add('tree_plum', 15.2, -16.2, { name: '抱朴腊梅', scale: 1.1 });
  b.add('bamboo_grove', -18.4, 15.6, { scale: 1.2 });
  b.add('bamboo_grove', 18.4, 16.4, { scale: 1.18 });
  b.add('bamboo_grove', 18.4, -17.4, { scale: 1.18 });
  b.add('bamboo_grove', -18.4, -17.4, { scale: 1.18 });
  b.add('plant_banana', 7.4, 16.2, { scale: 1.06 });
  b.add('plant_banana', -14.4, 8.8, { scale: 1.04 });
  // Lotus beds in west & east bays (leaving central dual-bridge reflection lanes 100% open!)
  b.add('lotus_pond', -6.4, -1.6, { scale: 1.2 });
  b.add('lotus_pond', -5.8, 3.4, { scale: 1.14 });
  b.add('lotus_pond', 6.2, 2.2, { scale: 1.16 });
  b.add('lotus_pond', 6.0, -3.4, { scale: 1.12 });

  b.add('lantern_stone', -1.8, -7.8, { scale: 0.94 });
  b.add('lantern_stone', 3.0, -7.8, { scale: 0.94 });
  b.add('lantern_stone', -1.8, 9.2, { scale: 0.94 });
  b.add('lantern_stone', 3.0, 9.2, { scale: 0.94 });
  b.add('lantern_stone', -0.4, 0.8, { scale: 0.9 });
  b.add('stone_table', 14.2, 10.6, { scale: 0.94 });
  b.add('stone_table', -14.2, 16.4, { scale: 0.92 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0.6, 18.0],
    [0.6, 9.4],
    [0.6, 5.4],
    [0.6, 0.8],
    [0.6, -3.8],
    [0.6, -8.8],
    [13.4, -8.8],
    [14.4, -0.4],
    [12.4, 10.6],
    [-6.8, 10.6],
  ];
  b.paintPath(
    [
      [0.6, 18.0],
      [0.6, 9.2],
      [-6.8, 10.6],
      [-12.6, 4.6],
      [0.6, -8.8],
      [13.6, -8.8],
      [14.4, 9.4],
    ],
    'path',
    1.0,
  );

  b.addSightline(
    '洋楼北望双桥四面厅',
    '对景',
    [3.4, 3.2, 10.4],
    [0.6, 2.2, -13.2],
    '自民国中西合璧主楼越过九曲石板桥与朴池石拱桥，直望北岸苏式临池四面厅。',
  );
  b.addSightline(
    '彩玻花窗透石包土山',
    '框景',
    [10.9, 1.52, -10.52],
    [-8.0, 1.85, -5.45],
    '透过东侧菱格彩玻花窗望见石包土大假山、百年雪松与朴山亭。',
  );
  b.addSightline(
    '清芬门框湖畔水榭',
    '漏景',
    [-9.2, 1.65, 12.4],
    [10.6, 2.0, -0.4],
    '自清芬海棠门洞斜望碧池曲桥与东岸清芬水榭。',
  );
  b.addSightline(
    '朴山亭俯瞰桃花坞',
    '借景',
    [-13.4, 4.2, -13.2],
    [3.4, 3.6, 14.4],
    '立于西北石山亭俯览碧波双桥与海派主楼天际线。',
  );

  b.addViewpoint({
    name: '曲桥回望四面厅',
    subtitle: '双桥碧池与苏式四面厅全景',
    description: '立于南岸临水石埠北望，开阔明池倒映天光云影，九曲石板桥、沧浪汀矶与单孔朴池石拱桥纵贯碧波，临池四面厅、清芬水榭与石包土大假山尽收眼底。',
    poeticQuote: '海派风华入旧吴，彩窗花影映清渠。',
    cameraPos: [-3.8, 2.25, 8.2],
    lookAt: [0.8, 2.15, -8.4],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '彩玻花窗透山水',
    subtitle: '民国菱格花窗框景石包土大山',
    description: '透过东侧民国菱格花窗眺望池外石包土大假山、百年雪松与山巅朴山亭，古典山水与海派光影和谐交融。',
    poeticQuote: '见素抱朴，一池松石守素心。',
    cameraPos: [10.9, 1.52, -10.52],
    lookAt: [-8.0, 1.85, -5.45],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '水榭斜望中西主楼',
    subtitle: '民国海派洋楼与古典水榭对话视角',
    description: '自池西北岸东南斜望，东岸清芬水榭石柱架波，九曲桥引向南岸民国中西合璧主楼与百年广玉兰，尽展1932年姑苏跨界风尚。',
    poeticQuote: '地近桃花坞里，一池松石守素心。',
    cameraPos: [-6.8, 2.2, -7.2],
    lookAt: [4.2, 2.6, 9.6],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '石山亭巅瞰桃花坞',
    subtitle: '石包土假山制高点全景鸟瞰',
    description: '自西北石包土大假山山亭俯瞰朴园全境，明池双桥、东西连续游廊与中西厅楼铺陈眼前。',
    cameraPos: [-15.2, 12.2, -14.8],
    lookAt: [0.8, 1.8, 1.5],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 6. 柴园 (chai-yuan) — 26x26 东宅西园豪门典范（R7.2 金标精修）
//    东路礼制四进仁至堂/轿厅/堂楼 + 连续「嘉门善祥」宅园界墙
//    + 西园留余堂(全楠木厅)/超大鸳鸯厅/三面环水船舫(船尾泊岸、三面临波)/池心石拱桥 + 东西连廊
// ============================================================================

function buildChaiyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('chy', 26, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. West Garden Rectangular Mirror Pond + 3-Sides-Water Stone Boat Peninsula
  //    Grid 26x26 (cellSize 1.5m, world [-19.5, +19.5], perimeter walls at ±18.4)
  // -------------------------------------------------------------------------
  // Rectangular west garden pond (r=7..18, c=4..12 => x in [-13.5, 0.0], z in [-9.0, +9.0])
  b.fillRect(7, 4, 18, 12, 'water');
  // West dock peninsula anchoring 西池船舫 stern (r=11..14, c=2..5 => x in [-16.5,-10.5], z in [-3.0,+3.0])
  // Water cleanly rings North (r=7..10), East (c=6..12), and South (r=15..18) of the boat!
  b.fillRect(11, 2, 14, 5, 'paving');
  // South-Central stone wharf landing for 池心石拱桥 West abutment (r=16..19, c=8..10 => x in [-7.5,-3.0], z in [4.5,10.5])
  b.fillRect(16, 8, 19, 10, 'paving');
  // Clean 3.0m water channel directly under 池心石拱桥 (-1.5, 5.6 => c=11..12, r=15..18, x in [-3.0, 0.0])
  b.fillRect(15, 11, 18, 12, 'water');
  // Solid dry East Bank corridor & East Mansion paving (c=13..24)
  b.fillRect(2, 13, 23, 24, 'paving');
  // North & South West-Garden hall terraces (r=1..6 & r=19..24)
  b.fillRect(1, 1, 6, 15, 'paving');
  b.fillRect(19, 1, 24, 15, 'paving');

  // NW rockery mound & courtyard moss accents
  b.paintEllipseWorld(-14.8, -5.8, 2.4, 2.2, 'mound', 0.1, 2.2);
  b.paintEllipseWorld(12.2, -4.6, 3.2, 2.6, 'moss', 0.08, 2.8);
  b.paintEllipseWorld(12.2, 6.2, 3.2, 2.4, 'moss', 0.08, 1.5);

  b.addPerimeterWalls({
    moonGateOn: 'east',
    moonGatePlaque: '嘉门善祥',
    latticePattern: 'begonia',
    useCloudWalls: false,
  });

  // -------------------------------------------------------------------------
  // 2. East Mansion Four-Courtyard Axis & West Garden Nanmu/Mandarin Masterworks
  // -------------------------------------------------------------------------
  // East Mansion Axis (x = 11.2): 仁至堂 + 轿厅 + 堂楼
  b.add('hall_main', 11.2, 12.2, {
    name: '仁至堂',
    label: '仁至堂（东宅主厅）',
    plaqueText: '仁至堂',
    coupletUpper: '东宅礼仪存古训',
    coupletLower: '西园山水助清吟',
    rotation: 180,
    scale: 1.04,
    roofStyle: 'yingshan',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '东宅四进礼宾正厅，梁雕「李白荣归图」，规制严整厚重。',
  });
  b.add('study', 11.2, 1.0, {
    name: '东宅轿厅',
    label: '东路礼制轿厅',
    plaqueText: '礼门义路',
    rotation: 180,
    scale: 0.92,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '串联仁至堂与后院堂楼的清式大宅中轴仪厅。',
  });
  b.add('tower', 11.2, -11.4, {
    name: '东宅堂楼',
    label: '嘉门善祥堂楼',
    plaqueText: '嘉门善祥',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '堂前砖雕门楼镌怡园主人顾文彬题「嘉门善祥」，见证顾柴两家雅谊。',
  });

  // West Garden Core Buildings: 留余堂(楠木厅) + 超大鸳鸯厅 + 三面环水船舫 + 藏书楼 + 絸园半亭
  b.add('hall_main', -6.0, -13.2, {
    name: '留余堂',
    label: '留余堂（全楠木厅）',
    plaqueText: '留余堂',
    coupletUpper: '留有余地步待后人',
    coupletLower: '存一片仁心开文运',
    rotation: 0,
    scale: 1.08,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '通体金丝楠木筑就，大梁透雕「孔子读书图」「竹林七贤图」「状元游街图」。',
  });
  b.add('hall_mandarin', -6.0, 13.4, {
    name: '鸳鸯厅',
    label: '超大双作鸳鸯厅',
    plaqueText: '鸳鸯厅',
    coupletUpper: '楠木雕梁刻七贤',
    coupletLower: '鸳鸯大殿映清涟',
    rotation: 180,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '建筑面积近四百平米，南扁北圆双梁架结构为苏园罕见孤例。',
  });
  // Stone Boat: stern (-11.5, 0) on West dock paving, prow (-5.3, 0) floating over open rectangular pond!
  b.add('stone_boat', -8.4, 0.0, {
    name: '西池船舫',
    label: '船舫（三面环水旱船）',
    plaqueText: '西园船舫',
    rotation: 0,
    scale: 0.96,
    timberFinish: 'nanmu',
    architecturalNote: '泊于西池西岸半岛，北东南三面环抱清波，长窗细雕山水鱼鸟。',
  });
  b.add('tower', -14.8, -12.6, {
    name: '藏书楼',
    label: '柴园藏书楼',
    plaqueText: '藏书楼',
    rotation: 18,
    scale: 0.92,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '紧邻全楠木留余堂西侧，上下两层沉静雅洁，今融教育博物馆展陈。',
  });
  b.add('pavilion_half', -15.8, 9.6, {
    name: '絸园半亭',
    plaqueText: '絸园亭',
    rotation: 90,
    scale: 0.88,
    roofStyle: 'xieshan',
    architecturalNote: '倚西墙而立之半亭，与西池船舫、鸳鸯厅围合精雅水庭。',
  });

  // -------------------------------------------------------------------------
  // 3. Continuous Dividing Mansion-Garden Wall, Stone Arch Bridge & Connected Corridors
  // -------------------------------------------------------------------------
  // Continuous Dividing Axis Wall at x = 4.2 (seamless 4.55m bays!)
  b.add('wall_lattice', 4.2, -11.4, { name: '东宅北花墙', rotation: 90, latticePattern: 'begonia', scale: 1.0 });
  b.add('wall_lattice', 4.2, -6.8, { name: '宅园花格界墙', rotation: 90, latticePattern: 'ice_crack', scale: 1.0 });
  b.add('gate_moon', 4.2, -2.2, { name: '嘉门善祥门楼', plaqueText: '嘉门善祥', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', 4.2, 2.4, { name: '西园海棠漏窗', rotation: 90, latticePattern: 'begonia', scale: 1.0 });
  b.add('gate_begonia', 4.2, 7.0, { name: '教泽海棠门', plaqueText: '弦歌不绝', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', 4.2, 11.6, { name: '东宅南花墙', rotation: 90, latticePattern: 'ice_crack', scale: 1.0 });

  // Semicircular Qing-stone Arch Bridge spanning East channel (c=11..12), West end on South-Central Wharf, East end on East Bank!
  b.add('bridge_arch', -1.5, 5.6, {
    name: '池心石拱桥',
    plaqueText: '池心桥',
    rotation: 0,
    scale: 0.86,
    architecturalNote: '单孔青石拱桥跨西园矩形碧池东湾，连接东廊与鸳鸯厅前青石水埠。',
  });

  // Continuous West-Garden East Corridor along x = +1.8 (opening cleanly at 嘉门善祥门楼 z = -2.2!)
  b.add('corridor_corner', 1.8, -11.4, { name: '西园东北转廊', rotation: -90, scale: 0.92 });
  b.add('corridor_straight', 1.8, -6.8, { name: '西园东廊·北段', rotation: 90, scale: 0.96 });
  b.add('corridor_straight', 1.8, 2.4, { name: '西园东廊·南段', rotation: 90, scale: 0.96 });
  b.add('corridor_straight', 1.8, 7.0, { name: '鸳鸯东连廊', rotation: 90, scale: 0.96 });
  b.add('corridor_corner', 1.8, 11.8, { name: '西园东南转廊', rotation: 180, scale: 0.92 });

  // Continuous East-Mansion Perimeter Gallery along x = +16.4
  b.add('corridor_corner', 16.4, -10.8, { name: '东宅东北转廊', rotation: -90, scale: 0.92 });
  b.add('corridor_straight', 16.4, -6.0, { name: '东宅东廊·北段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 16.4, -1.2, { name: '东宅东廊·中段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 16.4, 3.6, { name: '东宅东廊·南段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 16.4, 8.4, { name: '仁至东连廊', rotation: 90, scale: 0.98 });
  b.add('corridor_corner', 16.4, 13.2, { name: '东宅东南转廊', rotation: 180, scale: 0.92 });

  // -------------------------------------------------------------------------
  // 4. Sculptural Taihu Rockeries (Zero Building Overlaps!)
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -14.8, -5.8, {
    name: '船舫北假山',
    yOffset: 0.35,
    scale: 0.96,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -0.2, -9.6, {
    name: '留余堂峰石',
    scale: 0.94,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -14.2, 4.8, {
    name: '船舫南峰石',
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 7.4, -5.6, {
    name: '东宅庭院湖石',
    scale: 1.0,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -14.2, 14.8, {
    name: '鸳鸯厅庭石',
    scale: 0.86,
  });

  // -------------------------------------------------------------------------
  // 5. Four-Season Scholar Flora & Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_osmanthus', 7.4, 6.2, { name: '东宅百年金桂', scale: 1.18 });
  b.add('tree_osmanthus', -10.8, -14.8, { name: '留余古桂', scale: 1.14 });
  b.add('tree_magnolia', 14.2, -5.4, { name: '白玉兰', scale: 1.14 });
  b.add('tree_maple', 0.6, -4.2, { name: '船舫东岸丹枫', scale: 1.06 });
  b.add('tree_maple', -15.4, -1.8, { name: '西池红枫', scale: 1.12 });
  b.add('tree_maple', -1.6, -15.2, { name: '楠木厅丹枫', scale: 1.1 });
  b.add('tree_plum', 0.6, 0.2, { name: '嘉门红梅', scale: 1.04 });
  b.add('tree_plum', 6.8, -8.6, { name: '古腊梅', scale: 1.08 });
  b.add('tree_pine', 14.6, -15.2, { name: '东宅古松', scale: 1.16 });
  b.add('tree_willow', -12.6, -8.6, { name: '北湾垂柳', scale: 1.12 });
  b.add('bamboo_grove', -16.8, 14.8, { scale: 1.18 });
  b.add('bamboo_grove', 16.8, -15.4, { scale: 1.15 });
  b.add('bamboo_grove', -16.8, -16.2, { scale: 1.14 });
  b.add('plant_banana', -1.4, 14.8, { name: '鸳鸯芭蕉', scale: 1.06 });
  b.add('plant_banana', 14.0, 6.6, { scale: 1.04 });
  // Lotus strictly in north & south-west basins (leaving 池心石拱桥 -1.5,5.6 mirror lane clean!)
  b.add('lotus_pond', -6.8, -5.4, { scale: 1.14 });
  b.add('lotus_pond', -2.6, -2.4, { scale: 1.06 });
  b.add('lotus_pond', -2.4, 1.4, { scale: 1.08 });
  b.add('lotus_pond', -9.4, 5.8, { scale: 1.1 });

  b.add('lantern_stone', -3.6, 8.8, { scale: 0.92 });
  b.add('lantern_stone', -8.6, 8.8, { scale: 0.92 });
  b.add('lantern_stone', -3.6, -9.8, { scale: 0.92 });
  b.add('lantern_stone', 7.6, 9.6, { scale: 0.92 });
  b.add('stone_table', 12.6, -5.6, { scale: 0.92 });
  b.add('stone_table', -12.6, 12.4, { scale: 0.9 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [11.2, 16.2],
    [7.4, 7.0],
    [4.2, 7.0],
    [1.4, 5.6],
    [-1.5, 5.6],
    [-5.6, 8.4],
    [-5.6, -9.6],
    [-12.2, 0.0],
    [4.2, -2.2],
    [11.2, -5.4],
  ];
  b.paintPath(
    [
      [11.2, 16.2],
      [7.4, 7.0],
      [4.2, 7.0],
      [1.4, 5.6],
      [-5.6, 8.8],
      [-12.2, 0.0],
      [-5.6, -9.8],
      [1.4, -2.2],
      [11.2, -5.4],
    ],
    'path',
    0.95,
  );

  b.addSightline(
    '留余堂南望鸳鸯厅',
    '对景',
    [-6.0, 2.2, -9.6],
    [-6.0, 2.2, 13.4],
    '全楠木留余堂隔矩形碧池正对南侧超大双作鸳鸯厅与三面环水船舫。',
  );
  b.addSightline(
    '嘉门善祥月门框船舫',
    '框景',
    [7.4, 1.62, -2.17],
    [-8.4, 2.1, -1.5],
    '穿过东宅「嘉门善祥」圆洞门，骤见西园三面环水船舫、四季丹枫红梅与碧波荷影。',
  );
  b.addSightline(
    '池心拱桥望楠木厅',
    '对景',
    [-1.2, 2.0, 9.6],
    [-6.4, 2.2, -13.2],
    '自池南水埠北望池心石拱桥圆影、船舫与全楠木留余堂。',
  );
  b.addSightline(
    '藏书楼俯瞰双轴宅园',
    '借景',
    [-14.8, 4.8, -12.6],
    [11.2, 2.4, 12.2],
    '登藏书楼远眺东宅四进仁至堂与西园清池全景。',
  );

  b.addViewpoint({
    name: '留余堂南望船舫池',
    subtitle: '全楠木厅前揽三面水舫与鸳鸯厅',
    description: '立于全楠木留余堂前廊南望，规整碧池环抱三面环水西池船舫，池心石拱桥飞跨东湾，对岸超大双作鸳鸯厅黛瓦恢弘。',
    poeticQuote: '东宅礼仪存古训，西园山水助清吟。',
    cameraPos: [-4.4, 2.3, -9.4],
    lookAt: [-6.8, 2.0, 3.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '嘉门善祥门楼框船舫',
    subtitle: '东宅西园界墙圆洞框景',
    description: '自东宅庭院透过顾文彬题「嘉门善祥」圆洞门望入西园，三面环水船舫、东岸丹枫红梅与碧波荷影恰好镶嵌于画框之内。',
    poeticQuote: '嘉门善祥留鸿迹，百年老宅续弦篇。',
    cameraPos: [7.4, 1.62, -2.17],
    lookAt: [-8.4, 2.1, -1.5],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '池心石拱桥与三面水舫',
    subtitle: '单孔石拱满月映波近景视角',
    description: '立于鸳鸯厅北阶东南望池心石拱桥，半圆券石与池波倒影合成满月，西侧船舫探波、北岸留余堂楠木檐影相映。',
    poeticQuote: '楠木雕梁刻七贤，鸳鸯大殿映清涟。',
    cameraPos: [-4.8, 2.0, 9.6],
    lookAt: [-3.4, 1.9, 1.4],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '藏书楼高瞰东宅西园',
    subtitle: '双轴豪门宅园全景俯瞰',
    description: '自西园藏书楼高处俯瞰，东路四进仁至堂、轿厅与堂楼端庄规整，西园矩形碧池、船舫与连廊错落玲珑。',
    cameraPos: [-16.2, 11.4, -14.8],
    lookAt: [1.8, 1.8, 1.2],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 7. 织造署旧址 (zhizaoshu-jiuzhi) — 22x22 皇家行宫遗园与瑞云峰（R7.2 金标精修）
//    东路清代官署头门/仪门/振华堂(courtyard_hall) + 连续行宫界墙
//    + 西侧规整青石雕栏玉盘方池托举北宋花石纲奇峰「瑞云峰」(6窍瘦漏孤峰) + 多祉轩 + 连续西园碑廊
// ============================================================================

function buildZhizaoshuJiuzhi(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zzs', 22, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Regular Bluestone-Railing Jade-Basin Square Pool Cradling 瑞云峰
  //    Grid 22x22 (cellSize 1.5m, world [-16.5, +16.5], perimeter walls at ±15.4)
  // -------------------------------------------------------------------------
  // Regular square reflection pool (r=6..15, c=3..11 => x in [-12.0,+1.5], z in [-7.5,+7.5])
  b.fillRect(6, 3, 15, 11, 'water');
  // Central octagonal carved stone Sumeru plinth island cradling 瑞云峰 dry at (-6.0, 0.0)
  b.fillRect(10, 6, 11, 7, 'paving');
  // Clean bluestone perimeter walkways all around the pool & east official court
  b.fillRect(1, 1, 5, 20, 'paving');
  b.fillRect(16, 1, 20, 20, 'paving');
  b.fillRect(1, 12, 20, 20, 'paving');
  b.fillRect(1, 1, 20, 2, 'paving');

  // East courtyard moss beds
  b.paintEllipseWorld(11.6, -4.6, 2.4, 2.2, 'moss', 0.06, 1.4);
  b.paintEllipseWorld(6.2, -5.8, 2.0, 2.0, 'moss', 0.06, 2.6);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '织造署旧址',
    latticePattern: 'rhombus',
    useCloudWalls: false,
  });

  // -------------------------------------------------------------------------
  // 2. East Qing Official Axis & West Imperial Ruiyun Pool Garden
  // -------------------------------------------------------------------------
  b.add('hall_main', 9.4, 11.4, {
    name: '织造署头门',
    label: '织造署头门',
    plaqueText: '织造署',
    coupletUpper: '织就江南千匹锦',
    coupletLower: '留来宋代一朵云',
    rotation: 180,
    scale: 0.96,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '清同治十年依内务府规制重建之头门，面阔三间硬山造，端肃典雅。',
  });
  b.add('gate_moon', 9.4, 3.6, {
    name: '织造署仪门',
    label: '织造署仪门与龙井',
    plaqueText: '仪门',
    rotation: 0,
    scale: 1.0,
    architecturalNote: '清代官署仪门，东侧犹存镌刻龙纹残迹之康乾皇家龙井。',
  });
  b.add('wall_lattice', 5.4, 3.6, {
    name: '仪门西花墙',
    rotation: 0,
    latticePattern: 'rhombus',
    scale: 0.72,
  });
  b.add('wall_lattice', 13.2, 3.6, {
    name: '仪门东花墙',
    rotation: 0,
    latticePattern: 'rhombus',
    scale: 0.72,
  });
  b.add('tower', 9.4, -10.8, {
    name: '振华堂',
    label: '振华堂及历史校园建筑',
    plaqueText: '振华堂',
    rotation: 0,
    scale: 0.96,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '百年名校苏州十中历史建筑，朗朗书声绕北宋奇石回荡。',
  });

  // Continuous Dividing Axis Wall (x = 3.2) separating East Official Axis & West Ruiyun Pool
  b.add('wall_lattice', 3.2, -9.0, { name: '行宫北花墙', rotation: 90, latticePattern: 'rhombus', scale: 1.0 });
  b.add('wall_lattice', 3.2, -4.4, { name: '行宫官署花墙', rotation: 90, latticePattern: 'ice_crack', scale: 1.0 });
  b.add('gate_begonia', 3.2, 0.0, { name: '瑞云行宫花门', plaqueText: '瑞云祥气', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', 3.2, 4.4, { name: '清代御碑漏窗', rotation: 90, latticePattern: 'ice_crack', scale: 1.0 });
  b.add('wall_lattice', 3.2, 9.0, { name: '行宫南花墙', rotation: 90, latticePattern: 'rhombus', scale: 1.0 });

  // HERO LANDMARK: 北宋花石纲绝品「瑞云峰」 (exact name '瑞云峰' triggers ultra-slender 6-hole sculptural spire!)
  b.add('rock_taihu_peak', -6.0, 0.0, {
    name: '瑞云峰',
    label: '瑞云峰 · 江南第一花石纲奇峰',
    scale: 1.24,
    rockeryType: '太湖石',
    architecturalNote: '北宋徽宗花石纲绝品，高5.12米、百窍透风、妍巧甲于江南，青石须弥座托立玉盘明池正中。',
  });

  // West Imperial Garden Structures: 多祉轩 + 御碑亭 + Continuous 西园碑廊 & 南观廊
  b.add('hall_mandarin', -5.8, -11.8, {
    name: '多祉轩',
    label: '多祉轩（清代行宫厅轩）',
    plaqueText: '多祉轩',
    coupletUpper: '一峰瑞气凝花石',
    coupletLower: '半亩清池照红楼',
    rotation: 0,
    scale: 0.96,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '毗邻瑞云峰石池，康乾南巡行宫余绪厅轩，正南直瞻北宋奇峰。',
  });
  b.add('pavilion_square', -11.4, 11.4, {
    name: '御碑亭',
    plaqueText: '御碑亭',
    rotation: 45,
    scale: 0.88,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '覆护康乾南巡御碑与清代官署重修石刻。',
  });

  // Continuous Connected West Stele Corridor (西园碑廊: NW corner -> West wall -> South-West)
  b.add('corridor_corner', -13.4, -12.6, { name: '西园碑廊·北折角', rotation: 0, scale: 0.9 });
  b.add('corridor_straight', -13.4, -7.8, { name: '西园碑廊·北段', rotation: 90, scale: 0.96 });
  b.add('corridor_straight', -13.4, -3.2, {
    name: '西园碑廊（织造经制记）',
    label: '西园碑廊（《织造经制记》）',
    plaqueText: '织造经制',
    rotation: 90,
    scale: 0.96,
    architecturalNote: '壁嵌顺治《织造经制记》及乾隆、同治重修碑记多方。',
  });
  b.add('corridor_straight', -13.4, 1.4, { name: '西园碑廊·南段', rotation: 90, scale: 0.96 });
  b.add('corridor_straight', -13.4, 6.0, { name: '康乾御碑长廊', rotation: 90, scale: 0.96 });

  // Connected South Viewing Gallery & East Official Gallery
  b.add('corridor_straight', -5.4, 12.8, { name: '瑞云南观廊', rotation: 0, scale: 0.96 });
  b.add('corridor_straight', -0.8, 12.8, { name: '行宫南连廊', rotation: 0, scale: 0.94 });
  b.add('corridor_straight', 13.8, -6.2, { name: '东署北廊', rotation: 90, scale: 0.94 });
  b.add('corridor_straight', 13.8, -1.6, { name: '东署南廊', rotation: 90, scale: 0.94 });

  // Supporting rocks (strictly clear of all buildings & Ruiyun mirror pool!)
  b.add('rock_taihu_peak', 5.8, -5.6, {
    name: '东署伴峰湖石',
    scale: 0.94,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -11.8, -8.4, {
    name: '西北石屏驳石',
    scale: 0.8,
  });
  b.add('rock_scatter', 12.6, 6.4, {
    name: '皇家龙井石台',
    scale: 0.9,
  });
  b.add('rock_scatter', -1.2, 8.6, {
    name: '池角湖石',
    scale: 0.86,
  });

  // -------------------------------------------------------------------------
  // 3. Ancient Campus & Imperial Garden Flora + Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_maple', -10.8, -4.6, { name: '百年古银杏', scale: 1.18 });
  b.add('tree_osmanthus', 6.8, -3.4, { name: '校园古金桂', scale: 1.12 });
  b.add('tree_magnolia', 12.8, -11.6, { name: '广玉兰', scale: 1.1 });
  b.add('tree_pine', -1.4, -12.6, { name: '行宫古柏', scale: 1.16 });
  b.add('tree_pine', 5.4, 13.2, { name: '官署苍松', scale: 1.12 });
  b.add('tree_plum', 12.8, 10.6, { name: '古腊梅', scale: 1.05 });
  b.add('tree_magnolia', -12.8, 14.0, { name: '百年紫藤玉兰', scale: 1.04 });
  b.add('bamboo_grove', -14.4, 11.8, { scale: 1.14 });
  b.add('bamboo_grove', 14.2, -13.8, { scale: 1.12 });
  b.add('bamboo_grove', -14.4, -14.2, { scale: 1.12 });
  b.add('plant_banana', 5.8, 7.6, { scale: 1.0 });
  b.add('plant_banana', -10.6, 8.6, { scale: 0.98 });
  // Corner lotus beds only — leaving the entire central mirror water around 瑞云峰 crystal-clear!
  b.add('lotus_pond', -9.8, -5.4, { scale: 0.88 });
  b.add('lotus_pond', -1.2, -5.4, { scale: 0.88 });
  b.add('lotus_pond', -9.8, 5.4, { scale: 0.88 });
  b.add('lotus_pond', -1.2, 5.4, { scale: 0.88 });

  b.add('lantern_stone', -3.2, 8.4, { scale: 0.9 });
  b.add('lantern_stone', -8.8, 8.4, { scale: 0.9 });
  b.add('lantern_stone', -3.2, -8.4, { scale: 0.9 });
  b.add('lantern_stone', -8.8, -8.4, { scale: 0.9 });
  b.add('lantern_stone', 7.2, 7.2, { scale: 0.88 });
  b.add('stone_table', 11.4, -4.6, { scale: 0.88 });

  // -------------------------------------------------------------------------
  // 4. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [9.4, 14.0],
    [9.4, 6.8],
    [9.4, 3.6],
    [6.4, 0.0],
    [3.2, 0.0],
    [1.8, 6.4],
    [-6.0, 9.2],
    [-12.2, 6.4],
    [-12.2, -6.4],
    [-5.8, -8.8],
  ];
  b.paintPath(
    [
      [9.4, 14.0],
      [9.4, 3.6],
      [3.2, 0.0],
      [-6.0, 9.2],
      [-12.4, 0.0],
      [-5.8, -8.8],
    ],
    'path',
    0.9,
  );

  b.addSightline(
    '明池仰瞻瑞云峰',
    '对景',
    [-6.0, 2.0, 9.2],
    [-6.0, 3.4, 0.0],
    '自青石雕栏玉盘池南岸低角仰望，北宋瑞云峰破池凌空、百窍透云。',
  );
  b.addSightline(
    '多祉轩廊望奇石',
    '对景',
    [-5.8, 2.1, -8.8],
    [-6.0, 3.2, 0.0],
    '自多祉轩南廊跨越清池直望瑞云峰云姿倒影。',
  );
  b.addSightline(
    '瑞云花门框奇峰',
    '框景',
    [7.2, 1.45, 0.0],
    [-6.0, 2.05, 0.0],
    '穿过行宫海棠花洞门，北宋瑞云峰巍然立于方形玉盘明池之中。',
  );
  b.addSightline(
    '西园碑廊侧望奇峰',
    '漏景',
    [-13.4, 1.65, 0.0],
    [-6.0, 2.8, 0.0],
    '沿西园碑廊品读顺治《织造经制记》石碑，侧望明池瑞云峰影。',
  );

  b.addViewpoint({
    name: '明池仰瞻瑞云峰',
    subtitle: '江南第一花石纲奇峰正面近观',
    description: '立于西花园青石雕栏玉盘池南岸低角仰望，高逾五米的北宋花石纲绝品瑞云峰矗立明池正中，瘦皱漏透、六窍贯天，与多祉轩相映成双峰。',
    poeticQuote: '织就江南千匹锦，留来宋代一朵云。',
    cameraPos: [-6.0, 2.05, 9.0],
    lookAt: [-6.0, 2.95, 0.0],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '瑞云花门框宋峰',
    subtitle: '行宫海棠花洞门框景视角',
    description: '自东路织造署庭院透过「瑞云祥气」海棠花洞门望向西花园玉盘明池，北宋瑞云峰玲珑峰身恰好框入花瓣门洞之间。',
    poeticQuote: '峰名瑞云本宋遗，玲珑透漏态多姿。',
    cameraPos: [7.2, 1.45, 0.0],
    lookAt: [-6.0, 2.05, 0.0],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '多祉轩廊回望碑廊',
    subtitle: '康乾行宫旧轩南眺玉盘池全景',
    description: '立于多祉轩前阶南望玉盘方池，瑞云峰云影映波，西园碑廊蜿蜒如带，西南御碑亭飞檐隐现于翠竹古树之间。',
    poeticQuote: '一峰瑞气凝花石纲遗梦，半亩清池照红楼旧家声。',
    cameraPos: [0.4, 2.05, -8.4],
    lookAt: [-6.8, 3.1, 1.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '高阁俯瞰行宫遗池',
    subtitle: '东署西园全境高空俯瞰',
    description: '从高处俯瞰苏州织造署旧址，东侧头门、仪门与振华堂端方肃穆，西侧玉盘明池托举北宋瑞云峰，连续碑廊围合成境。',
    cameraPos: [-12.4, 10.8, 11.6],
    lookAt: [1.0, 2.0, -0.6],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 8. 拥翠山庄 (yongcui-shanzhuang) — 22x22 姑苏唯一无水山地台地名园（R7.2 金标精修）
//    严格 0 水面、0 lotus_pond！自南向北五叠抬升虎丘山坡：
//    抱瓮轩(0m) -> 石阶 -> 问泉亭(0.55m) -> 月驾舟(1.05m) -> 灵澜精舍(1.55m) -> 送青簃(2.05m)
//    + 东西连续爬山游廊 + 拥翠半亭 + 龙虎豹熊拟态奇峰 + 借景虎丘斜塔
// ============================================================================

function buildYongcuishanzhuang(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('ycsz', 22, 1.5, 'moss');

  // -------------------------------------------------------------------------
  // 1. ZERO Water! Five-Tier Dry Tiger Hill Mountain Terrace Climbing South -> North
  //    Grid 22x22 (cellSize 1.5m, world [-16.5, +16.5], perimeter walls at ±15.4)
  //    CRITICAL TERRAIN HYGIENE: Never place 'paving'/'path' adjacent to 'mound'!
  //    Smooth 3-row 'moss' hillside skirt (r=9..11) buffers flat Tier-1 court (r=12..20)
  //    from elevated mountain terrace (r=2..8), eliminating 100% of tile-stretch tearing!
  // -------------------------------------------------------------------------
  // Upper Tiger Hill elevated natural terrace (r=2..8, c=2..19 => z in [-13.5,-3.0])
  b.fillRect(2, 2, 8, 19, 'mound');
  // Flat Tier-1 dressed Suzhou stone forecourt around 抱瓮轩 (r=14..20, c=3..18 => z in [4.5,15.0])
  b.fillRect(14, 3, 20, 18, 'paving');
  // Crisp flat central axial Qing-stone staircase approach (r=11..19, c=9..12 => x in [-3.0,+3.0], z in [0.0,13.5])
  b.fillRect(11, 9, 19, 12, 'path');

  // Complete perimeter walls with undulating cloud walls sealing the northern Tiger Hill ridge!
  b.addPerimeterWalls({
    skipNorth: false,
    moonGateOn: 'south',
    moonGatePlaque: '拥翠山庄',
    latticeOnNorth: true,
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. Five-Tier Ascending Tiger Hill Structures (Strictly Clear of All Rockeries!)
  // -------------------------------------------------------------------------
  // Tier 1 (South entry, yOffset = 0): 抱瓮轩
  b.add('study', 0.0, 11.4, {
    name: '抱瓮轩',
    label: '抱瓮轩（第一层入境主轩）',
    plaqueText: '抱瓮轩',
    coupletUpper: '竹外山影',
    coupletLower: '花间水香',
    rotation: 180,
    scale: 0.94,
    yOffset: 0,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '借墙外南朝憨憨泉典故命名，虽无一滴池水而满轩泉意潺潺。',
  });

  // Tier 2 (yOffset = 0.72): 问泉亭 — pulled slightly back so full pavilion silhouette reads cleanly in VP1
  b.add('pavilion_hex', -6.4, -1.6, {
    name: '问泉亭',
    label: '问泉亭（第二层半敞亭）',
    plaqueText: '问泉亭',
    rotation: 28,
    scale: 0.86,
    yOffset: 0.72,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '三面开敞遥指憨憨古泉，西侧堆叠「龙虎豹熊」拟态太湖石。',
  });

  // Tier 3 (yOffset = 1.12): 月驾舟 / 月驾轩 (authentic dry mountain stone-boat!)
  b.add('stone_boat', 7.0, -3.0, {
    name: '月驾舟（月驾轩）',
    label: '月驾舟（陆地旱船山轩）',
    plaqueText: '月驾轩',
    rotation: -16,
    scale: 0.84,
    yOffset: 1.12,
    timberFinish: 'nanmu',
    architecturalNote: '陆地舟形山轩，壁嵌钱大昕隶书「海涌峰」碑，悬陆润庠「陆居非屋、水居非舟」名联。',
  });

  // Tier 4 (yOffset = 1.55): 灵澜精舍 — crowning axial core hall on Tiger Hill terrace
  b.add('hall_main', -1.0, -8.4, {
    name: '灵澜精舍',
    label: '灵澜精舍（第四层核心主厅）',
    plaqueText: '灵澜精舍',
    coupletUpper: '问狮峰底事回头',
    coupletLower: '为虎阜别开生面',
    rotation: 0,
    scale: 0.98,
    yOffset: 1.55,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '全园核心高台主厅，悬状元洪钧手书名联，外挑石平台远借狮子山与虎丘斜塔。',
  });

  // Tier 5 (yOffset = 1.92): 送青簃
  b.add('study', 8.4, -11.8, {
    name: '送青簃',
    label: '送青簃（第五层制高点幽斋）',
    plaqueText: '送青簃',
    coupletUpper: '在山泉清出山泉浊',
    coupletLower: '陆居非屋水居非舟',
    rotation: -24,
    scale: 0.88,
    yOffset: 1.92,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '典出王安石「两山排闼送青来」，四面虎丘松竹苍翠扑窗。',
  });

  // West Slope Half-Pavilion
  b.add('pavilion_half', -13.2, -5.0, {
    name: '拥翠半亭',
    plaqueText: '拥翠亭',
    rotation: 90,
    scale: 0.86,
    yOffset: 1.05,
    roofStyle: 'xieshan',
  });

  // -------------------------------------------------------------------------
  // 3. Terraced Flanking Framing Walls, 海涌峰 Gate & Continuous Climbing Corridors
  // -------------------------------------------------------------------------
  // Tier-1 / Tier-2 terraced retaining & framing walls flanking the wide open central ascent axis
  b.add('wall_lattice', -7.6, 4.8, {
    name: '龙虎豹熊花窗',
    rotation: 0,
    latticePattern: 'ice_crack',
    scale: 0.92,
    yOffset: 0,
  });
  b.add('gate_moon', 7.4, 5.0, {
    name: '海涌峰门洞',
    plaqueText: '海涌峰',
    rotation: -16,
    scale: 0.92,
    yOffset: 0,
  });
  b.add('wall_lattice', 11.4, 6.2, {
    name: '憨泉听风漏窗',
    rotation: -16,
    latticePattern: 'begonia',
    scale: 0.72,
    yOffset: 0,
  });

  // Continuous Stepped East Climbing Corridor (爬山石阶东廊)
  b.add('corridor_corner', 12.8, 12.2, { name: '东南入境转廊', rotation: 180, scale: 0.92, yOffset: 0 });
  b.add('corridor_straight', 12.8, 7.4, { name: '爬山石阶游廊·下段', rotation: 90, scale: 0.96, yOffset: 0.18 });
  b.add('corridor_straight', 12.8, 2.8, { name: '爬山石阶游廊·中段', rotation: 90, scale: 0.96, yOffset: 0.6 });
  b.add('corridor_straight', 12.8, -1.8, { name: '爬山石阶游廊·上段', rotation: 90, scale: 0.96, yOffset: 1.05 });
  b.add('corridor_straight', 12.8, -6.4, { name: '送青登山廊', rotation: 90, scale: 0.96, yOffset: 1.45 });

  // Continuous Stepped West Climbing Corridor
  b.add('corridor_corner', -12.8, 12.2, { name: '西南抱瓮转廊', rotation: 90, scale: 0.92, yOffset: 0 });
  b.add('corridor_straight', -12.8, 7.4, { name: '西坡叠石廊·下段', rotation: 90, scale: 0.96, yOffset: 0.18 });
  b.add('corridor_straight', -12.8, 2.8, { name: '西坡叠石廊·上段', rotation: 90, scale: 0.96, yOffset: 0.58 });

  // -------------------------------------------------------------------------
  // 4. Tiger Hill Natural Rockery & 龙虎豹熊 Four-Beast Peaks (Zero Overlaps!)
  // -------------------------------------------------------------------------
  b.add('rock_taihu_peak', -10.6, -1.6, {
    name: '龙虎豹熊拟态奇峰',
    yOffset: 0.72,
    scale: 1.08,
    rockeryType: '太湖石',
    architecturalNote: '拟态龙盘、虎踞、豹伏、熊立之太湖奇石，与外墙陶茂森四大字石刻内外唱和。',
  });
  b.add('rock_yellow_hill', 9.6, -6.6, {
    name: '虎丘天然岩坡',
    rotation: -42,
    yOffset: 1.15,
    scale: 0.94,
    rockeryType: '黄石',
  });
  b.add('rock_cave', -8.8, -9.6, {
    name: '山崖石洞',
    rotation: 24,
    yOffset: 1.25,
    scale: 0.96,
    rockeryType: '太湖石',
  });
  // Grounded mossy yellow-stone terrace boulders flanking the axial stone pathway cleanly
  b.add('rock_scatter', -4.8, 2.2, {
    name: '西阶驳石',
    rockeryType: '黄石',
    rotation: 28,
    yOffset: 0.04,
    scale: 0.84,
  });
  b.add('rock_scatter', 4.8, 2.2, {
    name: '东阶驳石',
    rockeryType: '黄石',
    rotation: -44,
    yOffset: 0.04,
    scale: 0.84,
  });
  b.add('rock_scatter', 8.2, 10.6, {
    name: '憨泉意象石',
    yOffset: 0.0,
    scale: 0.86,
  });

  // -------------------------------------------------------------------------
  // 5. Lush Four-Season Tiger Hill Mountain Flora (Dense Northern Pine/Cypress Screen, ZERO lotus_pond!)
  // -------------------------------------------------------------------------
  b.add('tree_pine', -7.2, -13.4, { name: '虎丘百年古松', yOffset: 1.35, scale: 1.28 });
  b.add('tree_pine', -3.0, -14.0, { name: '灵澜后柏', yOffset: 1.38, scale: 1.26 });
  b.add('tree_pine', 3.4, -13.6, { name: '山巅古柏', yOffset: 1.42, scale: 1.34 });
  b.add('tree_pine', 6.4, -14.2, { name: '虎阜苍松', yOffset: 1.4, scale: 1.32 });
  b.add('tree_pine', 11.4, -14.0, { name: '送青古柏', yOffset: 1.35, scale: 1.28 });
  b.add('tree_pine', -13.6, -12.4, { name: '海涌苍松', yOffset: 1.3, scale: 1.2 });
  b.add('bamboo_grove', -14.2, 5.2, { name: '拥翠修竹', yOffset: 0.35, scale: 1.18 });
  b.add('bamboo_grove', 14.2, -10.8, { name: '送青翠竹', yOffset: 1.25, scale: 1.22 });
  b.add('bamboo_grove', 4.6, -11.4, { name: '精舍翠竹', yOffset: 1.25, scale: 1.16 });
  b.add('bamboo_grove', -14.2, 14.0, { scale: 1.14 });
  b.add('bamboo_grove', 14.2, 14.0, { scale: 1.14 });
  b.add('tree_maple', -11.4, -5.2, { name: '秋山红枫', yOffset: 1.05, scale: 1.16 });
  b.add('tree_maple', 13.0, -13.2, { name: '山庄古银杏红枫', yOffset: 1.35, scale: 1.22 });
  b.add('tree_osmanthus', 8.4, 13.4, { name: '憨泉古桂', yOffset: 0.0, scale: 1.12 });
  b.add('tree_plum', -6.4, 10.2, { name: '岩扉寒梅', scale: 1.06 });
  b.add('tree_magnolia', 5.2, 13.6, { name: '白玉兰', scale: 1.08 });
  b.add('plant_banana', -8.8, 13.4, { name: '庭前芭蕉', scale: 1.05 });
  b.add('plant_banana', -6.6, -4.6, { name: '问泉芭蕉', yOffset: 0.9, scale: 1.0 });

  b.add('lantern_stone', -2.4, 4.8, { scale: 0.88 });
  b.add('lantern_stone', 2.4, 4.8, { scale: 0.88 });
  b.add('lantern_stone', -2.8, 8.8, { scale: 0.88 });
  b.add('lantern_stone', 2.8, 8.8, { scale: 0.88 });
  b.add('lantern_stone', 4.2, -6.2, { yOffset: 1.25, scale: 0.88 });
  // Seated cleanly on flat Tier-1 court (never tilted on hillside crease!)
  b.add('stone_table', -5.6, 7.8, { yOffset: 0, scale: 0.88 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0.0, 13.6],
    [0.0, 8.2],
    [0.0, 4.6],
    [-4.2, 1.4],
    [1.6, -2.4],
    [-1.0, -5.0],
    [6.2, -9.4],
  ];
  // Paint dry stone path STRICTLY on flat Tier-1 south courtyard (z >= 2.0, ZERO mound carving!)
  b.paintPath(
    [
      [0.0, 13.6],
      [0.0, 8.2],
      [0.0, 2.2],
      [7.4, 5.0],
    ],
    'path',
    0.85,
  );

  b.addSightline(
    '抱瓮轩沿坡仰望灵澜精舍',
    '对景',
    [0.0, 2.05, 8.2],
    [-1.0, 4.6, -8.4],
    '自一层抱瓮轩沿中轴青石径仰望问泉亭、月驾舟与四层灵澜精舍层叠拔起。',
  );
  b.addSightline(
    '海涌门洞框山阶',
    '框景',
    [6.45, 1.45, 8.3],
    [9.5, 2.0, -2.3],
    '透过海涌峰门洞框取虎丘山阶、月驾旱船与天然岩坡。',
  );
  b.addSightline(
    '灵澜精舍挑台借远山',
    '借景',
    [-1.0, 4.4, -8.4],
    [0.0, 2.4, 11.4],
    '立于灵澜精舍高台俯览五叠无水院落，远借姑苏狮山与云岩林海。',
  );
  b.addSightline(
    '花窗漏见月驾旱船',
    '漏景',
    [-7.6, 1.85, 8.2],
    [6.8, 2.8, -2.2],
    '透过南院冰裂花窗隐约仰望半山月驾舟轩檐。',
  );

  b.addViewpoint({
    name: '抱瓮阶前仰望五叠翠',
    subtitle: '无水山地台地层叠拔起全景',
    description: '立于一层抱瓮轩北阶青石中轴平视仰望，青石阶道与苔坡稳托问泉亭、陆地旱船月驾舟、高台灵澜精舍与苍松掩映之送青簃，滴水未凿却满园虎丘山韵。',
    poeticQuote: '不见一池春水碧，满轩泉韵自天来。',
    cameraPos: [0.0, 2.45, 8.6],
    lookAt: [0.0, 2.65, -7.6],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '海涌门洞框四兽石',
    subtitle: '海涌峰门洞框景山地亭石',
    description: '自东南院透过「海涌峰」圆洞门正望半山月驾舟、虎丘天然岩坡与苍松送青簃，尽显「在山泉清、陆居非屋」的无水造园妙境。',
    poeticQuote: '在山泉清，出山泉浊；陆居非屋，水居非舟。',
    cameraPos: [6.45, 1.45, 8.3],
    lookAt: [9.5, 2.0, -2.3],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '灵澜精舍挑台望远',
    subtitle: '无水山园最高潮的登高借景视点',
    description: '立于四层灵澜精舍高台俯瞰层层跌落的无水台地、月驾舟与东西爬山连廊，远借虎丘苍翠山岚入画。',
    poeticQuote: '为虎阜别开生面，看远山如画，翻凭劫火洗尘嚣。',
    cameraPos: [3.8, 4.7, -5.8],
    lookAt: [-1.4, 2.2, 4.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '送青簃俯览五叠台地',
    subtitle: '制高点纵观虎丘无水名园全貌',
    description: '自最高处送青簃向下俯瞰，五重台地院落沿虎丘坡势层层跌落，黛瓦飞檐与苍松翠竹彼此相拥。',
    cameraPos: [-11.4, 11.4, -12.6],
    lookAt: [0.8, 2.2, 2.2],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 9. 燕园 (yan-yuan) — 26x26 戈裕良黄石绝唱“燕谷”名园（R8 精修）
//    西中幽谷黄石假山「燕谷」双壁劈谷引有机溪流 + 燕谷溪拱桥(跨自然溪谷落苔岸) + 天际归舟
//    + 三婵娟室 + 五芝堂 + 赏诗阁 + 童初仙馆 + 梦青莲花庵 + 连续东壁曲廊与赏诗北西联廊
// ============================================================================

function buildYanyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('yy_cs', 26, 1.5, 'moss');

  // -------------------------------------------------------------------------
  // 1. 燕谷 Organic Canyon Mounds + Winding Gorge Stream + Central-East Mirror Pond
  //    Grid 26x26 (cellSize 1.5m, world [-19.5, +19.5], perimeter walls at ±18.4)
  //    Base 'moss' ensures 100% organic bouldered/reedy gorge stream banks & zero hillslope tile warp!
  // -------------------------------------------------------------------------
  // Western/Central 燕谷 twin yellow-stone cliff mounds (surrounded strictly by soft 'moss'!)
  b.paintEllipseWorld(-11.2, -5.8, 4.2, 3.0, 'mound', 0.12, 2.7);
  b.paintEllipseWorld(-11.6, 5.2, 4.0, 2.8, 'mound', 0.12, 1.4);

  // Broad central/east mirror pond flowing organically out of 燕谷 winding gorge stream (~18% water)
  b.paintEllipseWorld(3.0, 0.8, 9.4, 6.6, 'water', 0.11, 1.9);
  // Organic winding mountain stream emerging from 燕谷 gorge cleanly beneath 燕谷溪拱桥 (-2.6, 0.0)
  b.paintEllipseWorld(-5.6, -0.2, 4.4, 2.3, 'water', 0.12, 3.1);
  b.fillRect(12, 9, 13, 12, 'water');
  // Keep bridge abutments North (r=10..11, c=10..12) & South (r=14..15, c=10..12) organic dry 'moss'
  // so the gorge stream renders natural lakeside boulders & reeds instead of a tiny rectangular brick box!
  b.fillRect(10, 10, 11, 12, 'moss');
  b.fillRect(14, 10, 15, 12, 'moss');

  // Open water under 天际归舟 prow (r=11..15, c=16..20 => x in [4.5,12.0]) & dry East shore anchoring stern (c=21..24)
  b.fillRect(11, 16, 15, 20, 'water');
  b.fillRect(2, 21, 23, 24, 'paving');
  // Flat dressed-stone courtyard terraces well away from the western canyon mounds (ZERO mound-paving overlap!)
  b.fillRect(19, 10, 24, 23, 'paving');
  b.fillRect(2, 11, 6, 23, 'paving');

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '燕园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. Authentic Changshu Yanyuan Halls, Tower, Stone Boat & Canyon Pavilions
  // -------------------------------------------------------------------------
  b.add('hall_main', 1.6, 13.8, {
    name: '五芝堂',
    label: '五芝堂（前厅正堂）',
    plaqueText: '五芝堂',
    coupletUpper: '山色借虞峰开燕谷',
    coupletLower: '诗情留画阁照婵娟',
    rotation: 180,
    scale: 1.06,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '蒋氏与张氏待客正堂，步入戈裕良奇峭燕谷前之沉静序章。',
  });

  b.add('hall_mandarin', 1.8, -11.2, {
    name: '三婵娟室',
    label: '三婵娟室（鸳鸯四面厅）',
    plaqueText: '三婵娟室',
    coupletUpper: '云生幽谷藏钩带',
    coupletLower: '舟泊清池忆海天',
    rotation: 0,
    scale: 1.06,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    architecturalNote: '取新竹、娇柳、新月三婵娟清影交辉，南瞰石猴清池、西望燕谷黄崖。',
  });

  b.add('tower', -11.6, -12.8, {
    name: '赏诗阁',
    label: '赏诗阁（二层山阁）',
    plaqueText: '赏诗阁',
    rotation: 24,
    scale: 1.0,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '矗立山林高处，登楼吟咏可俯览燕谷黄崖并远眺常熟虞山苍翠。',
  });

  // Stone Boat 天际归舟: stern anchored on East bank paving (13.6, 2.2), prow jutting West over open pond (7.6, 1.4)!
  b.add('stone_boat', 10.6, 1.8, {
    name: '天际归舟',
    label: '天际归舟（临水旱船）',
    plaqueText: '天际归舟',
    rotation: 172,
    scale: 0.96,
    timberFinish: 'nanmu',
    architecturalNote: '贴池旱船，船尾泊东岸、船首西指燕谷清波，遥寄首任园主蒋元枢台湾渡海平安归乡情怀。',
  });

  b.add('study', 12.6, -12.2, {
    name: '童初仙馆',
    label: '童初仙馆',
    plaqueText: '天后仁风',
    rotation: -38,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '幽深书馆，保留「天后仁风」古匾印记海峡妈祖文化记忆。',
  });
  b.add('study', -12.8, 13.2, {
    name: '梦青莲花庵',
    label: '梦青莲花庵',
    plaqueText: '梦青莲庵',
    rotation: 145,
    scale: 0.88,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '西南静谧花庵，原为蒋氏女眷礼佛及奉祀海神天妃妈祖之雅院。',
  });
  b.add('pavilion_hex', 13.2, 12.2, {
    name: '燕谷山亭',
    plaqueText: '燕谷亭',
    rotation: -135,
    scale: 0.9,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
  });

  // -------------------------------------------------------------------------
  // 3. Precision-Grounded Canyon Arch Bridge, Relocated SW Courtyard Gate & Continuous Corridors
  // -------------------------------------------------------------------------
  // Semicircular Arch Bridge spanning organic winding gorge creek (r=12..13), anchored solidly on North & South banks!
  b.add('bridge_arch', -2.6, 0.0, {
    name: '燕谷溪拱桥',
    plaqueText: '燕谷桥',
    rotation: 90,
    scale: 0.86,
    architecturalNote: '单孔青石拱桥跨燕谷幽涧，桥洞倒映清波，衔接三婵娟室与峡谷溪口。',
  });

  // Relocated Framing Courtyard Gate & Lattice Wall framing SW 梦青莲花庵 court (100% clear of VP1!)
  b.add('gate_begonia', -5.4, 12.0, {
    name: '燕谷石门',
    plaqueText: '燕谷',
    rotation: 24,
    scale: 0.94,
    architecturalNote: '步入戈裕良黄石峡谷之海棠石门，一步穿门即现绝壁幽洞。',
  });
  b.add('wall_lattice', -9.4, 13.8, {
    name: '南庭冰裂花窗',
    rotation: 24,
    latticePattern: 'ice_crack',
    scale: 0.88,
  });

  // Continuous Connected East Corridor (NE corner -> East bank -> SE corner)
  b.add('corridor_corner', 16.0, -14.8, { name: '东北童初转廊', rotation: -90, scale: 0.96 });
  b.add('corridor_straight', 16.0, -10.0, { name: '东壁曲廊·北段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 16.0, -5.2, { name: '东壁曲廊·中北段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 16.0, -0.4, { name: '东壁曲廊·中段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 16.0, 4.4, { name: '东壁曲廊·南段', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', 16.0, 9.2, { name: '燕谷东连廊', rotation: 90, scale: 0.98 });
  b.add('corridor_corner', 16.0, 14.2, { name: '东南归舟转廊', rotation: 180, scale: 0.96 });

  // Connected North & Canyon-Side Viewing Galleries framing 赏诗阁 & 三婵娟室 cleanly in VP1!
  b.add('corridor_straight', -5.4, -12.6, { name: '赏诗北联廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', -15.6, -9.2, { name: '燕谷西观廊', rotation: 90, scale: 0.92 });
  b.add('corridor_straight', 8.2, -15.0, { name: '婵娟东联廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', 8.6, 15.0, { name: '五芝东联廊', rotation: 0, scale: 0.96 });

  // -------------------------------------------------------------------------
  // 4. Ge Yuliang's Masterpiece: 燕谷 Yellow-Stone Canyon (Varied Scale/Rotation) + 七十二石猴
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -10.8, -5.6, {
    name: '燕谷北壁悬崖',
    label: '燕谷 · 戈裕良黄石假山',
    rotation: 26,
    yOffset: 0.42,
    scale: 1.18,
    rockeryType: '黄石',
    architecturalNote: '叠石宗师戈裕良晚年采虞山黄石以「钩带法」叠筑，劈出真山大壑。',
  });
  b.add('rock_yellow_hill', -11.6, 4.8, {
    name: '燕谷南壁绝崖',
    rotation: -124,
    yOffset: 0.38,
    scale: 1.08,
    rockeryType: '黄石',
  });
  b.add('rock_cave', -14.6, -0.4, {
    name: '燕谷钩带邃洞',
    rotation: 16,
    yOffset: 0.3,
    scale: 0.98,
    rockeryType: '黄石',
    architecturalNote: '戈裕良钩带法石拱洞顶，无一梁柱而稳如泰山。',
  });
  b.add('rock_taihu_peak', 7.8, -6.2, {
    name: '七十二石猴主峰',
    label: '七十二石猴 · 太湖石',
    scale: 1.12,
    rockeryType: '太湖石',
    architecturalNote: '东池太湖石玲珑灵动，与西侧黄石燕谷刚柔并济。',
  });
  b.add('rock_scatter', 11.4, 7.6, {
    name: '石猴群石',
    scale: 0.92,
  });
  b.add('rock_scatter', -6.8, -3.2, {
    name: '峡谷北溪石',
    rotation: 36,
    rockeryType: '黄石',
    scale: 0.92,
  });
  b.add('rock_scatter', -7.0, 3.0, {
    name: '峡谷南溪石',
    rotation: -52,
    rockeryType: '黄石',
    scale: 0.9,
  });

  // -------------------------------------------------------------------------
  // 5. Three-Chanjuan Bamboo/Willow & Lush Yushan Gorge Flora + Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_willow', 10.2, 8.2, { name: '池畔娇柳', scale: 1.16 });
  b.add('tree_willow', 11.6, -4.8, { name: '东岸垂柳', scale: 1.16 });
  b.add('bamboo_grove', -2.4, -14.4, { name: '三婵娟新竹', scale: 1.22 });
  b.add('bamboo_grove', -8.8, -4.6, { name: '燕谷北翠竹', scale: 0.92 });
  b.add('bamboo_grove', -12.2, 7.8, { name: '燕谷南修竹', scale: 0.96 });
  b.add('bamboo_grove', -16.8, 15.8, { scale: 1.18 });
  b.add('bamboo_grove', 16.8, -16.4, { scale: 1.16 });
  b.add('bamboo_grove', -16.8, -16.2, { scale: 1.16 });
  b.add('tree_maple', -14.8, 8.2, { name: '崖顶丹枫', scale: 1.2 });
  b.add('tree_maple', -15.4, -7.2, { name: '赏诗红枫', scale: 1.16 });
  b.add('tree_osmanthus', 8.4, -12.6, { name: '百年金桂', scale: 1.18 });
  b.add('tree_pine', -7.6, -9.0, { name: '燕谷崖松', yOffset: 0.45, scale: 1.18 });
  b.add('tree_pine', -15.6, 3.6, { name: '南崖罗汉松', scale: 1.16 });
  b.add('tree_plum', 14.2, -7.8, { name: '古腊梅', scale: 1.1 });
  b.add('tree_magnolia', 6.8, 15.2, { name: '白玉兰', scale: 1.12 });
  b.add('plant_banana', -6.8, 15.4, { name: '花庵芭蕉', scale: 1.06 });
  b.add('plant_banana', 13.8, 7.6, { scale: 1.02 });
  // Lotus beds flanking East/North pond (leaving mirror reflection lane from SE shore to 燕谷溪拱桥 & 燕谷 clear!)
  b.add('lotus_pond', 3.6, -2.4, { scale: 1.14 });
  b.add('lotus_pond', 6.4, -1.0, { scale: 1.1 });
  b.add('lotus_pond', 6.8, 3.2, { scale: 1.06 });

  b.add('lantern_stone', -1.2, 9.6, { scale: 0.92 });
  b.add('lantern_stone', 4.6, 9.6, { scale: 0.92 });
  b.add('lantern_stone', -1.4, -7.8, { scale: 0.92 });
  b.add('lantern_stone', 4.8, -7.8, { scale: 0.92 });
  b.add('stone_table', 12.6, -7.2, { scale: 0.92 });
  b.add('stone_table', -8.8, 15.4, { scale: 0.9 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [1.6, 16.6],
    [1.6, 9.8],
    [-1.4, 9.6],
    [-5.4, 12.0],
    [-5.2, 4.6],
    [-2.6, 0.0],
    [-2.6, -3.4],
    [1.8, -7.8],
    [13.4, -4.6],
    [13.6, 2.0],
  ];
  // Paint dry paths ONLY on flat dry East/South/North walkways (never touching western canyon mounds!)
  b.paintPath(
    [
      [1.6, 16.6],
      [1.6, 9.8],
      [6.2, 8.2],
      [13.6, 7.2],
      [13.6, -7.8],
      [1.8, -7.8],
    ],
    'path',
    0.9,
  );

  b.addSightline(
    '燕谷绝壁探钩带',
    '对景',
    [6.2, 2.25, 7.6],
    [-5.6, 2.35, -3.4],
    '自东南清池岸畔西北远望，澄波拱桥牵引出戈裕良黄石燕谷双壁、翠竹红枫与三婵娟室、赏诗阁画廊。',
  );
  b.addSightline(
    '三婵娟室望天际归舟',
    '对景',
    [1.8, 2.2, -8.2],
    [10.6, 2.0, 1.8],
    '自三婵娟室南望七十二石猴湖石与船首探波之天际归舟旱船。',
  );
  b.addSightline(
    '燕谷石门框黄崖',
    '框景',
    [-3.9, 1.42, 15.35],
    [-9.5, 2.0, 2.8],
    '立于燕谷海棠石门南侧，框见峡谷翠荫与戈裕良黄石峭壁。',
  );
  b.addSightline(
    '赏诗阁借虞山云影',
    '借景',
    [-11.6, 5.0, -12.8],
    [10.6, 2.2, 1.8],
    '登赏诗阁高轩俯瞰燕谷黄石与清池石猴，远借虞山苍翠。',
  );

  b.addViewpoint({
    name: '燕谷绝壁探钩带',
    subtitle: '清池拱桥与戈裕良黄石峡谷全景',
    description: '立于东南池岸开阔处西北眺望，澄碧池水与蜿蜒山涧流过单孔燕谷溪拱桥，背后虞山黄石双壁夹峙成谷、翠竹丹枫掩映，三婵娟室、北联画廊与赏诗阁错落入画。',
    poeticQuote: '山色借虞峰，百尺黄崖开燕谷。',
    cameraPos: [6.2, 2.25, 7.6],
    lookAt: [-5.6, 2.35, -3.4],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '燕谷石门框黄崖',
    subtitle: '海棠石门框景戈氏峭崖视角',
    description: '立于燕谷海棠花洞门南侧北望，虞山黄石绝壁、崖顶丹枫与苍翠罗汉松恰好框于花瓣门洞之内。',
    poeticQuote: '云生幽谷藏钩带，舟泊清池忆海天。',
    cameraPos: [-3.9, 1.42, 15.35],
    lookAt: [-9.5, 2.0, 2.8],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '三婵娟室望天际归舟',
    subtitle: '鸳鸯厅前揽湖石石猴与临水旱船',
    description: '立于三婵娟室前廊东南眺望，七十二石猴太湖峰玲珑清奇，天际归舟船尾泊岸、船首探波，东壁曲廊倒映碧池。',
    poeticQuote: '诗情留画阁，一池清月照婵娟。',
    cameraPos: [0.4, 2.25, -7.8],
    lookAt: [9.4, 2.0, 2.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '赏诗阁高瞰双山一池',
    subtitle: '制高点远借虞山并俯览燕园',
    description: '登赏诗阁高轩俯瞰，西侧黄石燕谷雄沉险峻、东侧湖石明池与天际归舟清雅灵秀，一园兼工刚柔二境。',
    cameraPos: [-14.8, 11.8, -14.8],
    lookAt: [1.8, 2.0, 1.2],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 10. 曾园 (zeng-yuan) — 30x30 常熟虞山南麓曾赵园东半壁（R7.2 金标精修）
//     南区归耕课读庐/虚廓草堂/虚廓斋/君子长生室 + 明代古樟红豆双宝
//     + 北区广池荷塘/虚廓临池水榭(前柱架水)/荷池九曲桥+虞溪石拱桥/连续东廊课读归耕图碑廊
// ============================================================================

function buildZengyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zy_cs', 30, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Northern Grand Lotus Pond + Central Lotus Islet + Clean Dual Bridge Channels
  //    Grid 30x30 (cellSize 1.5m, world [-22.5, +22.5], perimeter walls at ±21.4, skipNorth!)
  // -------------------------------------------------------------------------
  // Grand northern lotus pond (虚廓池) fed by Yushan mountain stream (~24% water)
  b.paintEllipseWorld(-0.4, -6.8, 14.8, 8.2, 'water', 0.11, 2.2);
  b.paintEllipseWorld(-12.4, -12.6, 5.2, 3.8, 'water', 0.1, 3.6);
  // Open water right up to 虚廓临池水榭 front piers on the North shore (r=5..7, c=13..18 => z in [-15.0,-10.5])
  b.fillRect(5, 13, 7, 18, 'water');

  // Natural mossy northern foothill embankment (skipNorth opens smoothly to borrowed Mount Yu!)
  b.fillRect(0, 0, 3, 29, 'moss');
  // Dressed Qing-stone north terrace pad anchoring 虚廓临池水榭 rear (r=2..4, c=14..17 => x in [-1.5,+4.5], z in [-19.5,-15.0])
  b.fillRect(2, 14, 4, 17, 'paving');
  // Dressed stone terrace pad for 莲池荷亭 on NE shore (r=4..6, c=21..23 => x in [9.0,13.5], z in [-16.5,-12.0])
  b.fillRect(4, 21, 6, 23, 'paving');

  // Clean open South shore viewing quay (r=16..26 => z in [1.5, 18.0]) overlooking wide 虚廓池
  b.fillRect(16, 4, 26, 26, 'paving');
  // Ensure wide open foreground mirror water just north of South viewing quay (r=12..15, c=13..20)
  b.fillRect(12, 13, 15, 20, 'water');

  // Central dressed granite Lotus Islet (虚廓汀洲: r=9..11, c=10..13 => x in [-7.5,-1.5], z in [-9.0,-4.5])
  b.fillRect(9, 10, 11, 13, 'paving');
  // Open water channel beneath 荷池九曲桥 (-4.8, -1.4 => r=12..15, c=9..13 => z in [-4.5,+1.5])
  b.fillRect(12, 9, 15, 13, 'water');
  // Open water channel beneath 虞溪石拱桥 (-9.8, -7.2 => r=9..11, c=7..9 => x in [-12.0,-7.5])
  b.fillRect(9, 7, 11, 9, 'water');
  // Solid West shore landing for 虞溪石拱桥 West abutment (r=9..11, c=4..6 => x in [-16.5,-12.0])
  b.fillRect(9, 4, 11, 6, 'paving');
  // East Stele Corridor paved promenade (c=25..28) + lattice screen quay (r=7..10, c=24..28) & West boundary terrace (c=1..3)
  b.fillRect(5, 25, 26, 28, 'paving');
  b.fillRect(7, 24, 10, 28, 'paving');
  b.fillRect(5, 1, 26, 3, 'paving');

  // NE Yushan foothill mound wrapped cleanly in moss (ZERO paving-on-mound warp!) & southern ancient-tree moss courts
  b.paintEllipseWorld(15.2, -17.4, 5.2, 4.0, 'moss', 0.1, 1.9);
  b.paintEllipseWorld(15.2, -17.4, 3.4, 2.4, 'mound', 0.12, 1.9);
  b.paintEllipseWorld(-6.8, 10.6, 5.2, 4.0, 'moss', 0.08, 1.4);
  b.paintEllipseWorld(7.8, 10.4, 5.0, 3.8, 'moss', 0.08, 2.8);

  b.addPerimeterWalls({
    skipNorth: true,
    moonGateOn: 'south',
    moonGatePlaque: '虚廓园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. South Scholarly Courtyard Halls & North Grand Lotus Waterfront Structures
  // -------------------------------------------------------------------------
  b.add('hall_main', 0.0, 13.4, {
    name: '归耕课读庐',
    label: '归耕课读庐',
    plaqueText: '归耕课读庐',
    coupletUpper: '虚怀若谷涵虞岫',
    coupletLower: '廓宇如云照荷风',
    rotation: 180,
    scale: 1.14,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '曾之撰辞官归里奉母教子主堂，曾朴少年攻读经史之处，儒雅深厚。',
  });
  b.add('hall_mandarin', -12.6, 13.2, {
    name: '虚廓草堂',
    label: '虚廓草堂（娱晖草堂）',
    plaqueText: '虚廓草堂',
    coupletUpper: '古木犹传小辋川',
    coupletLower: '名碑长留课读庐',
    rotation: 152,
    scale: 1.0,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '南区奉亲课读草堂，外抱四百年明代香樟红豆古林。',
  });
  b.add('study', 12.6, 13.4, {
    name: '虚廓斋（曾朴纪念馆）',
    label: '曾朴纪念馆（虚廓斋）',
    plaqueText: '虚廓斋',
    rotation: -145,
    scale: 0.98,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '展陈《孽海花》作者曾朴生平与常熟近代文学史珍贵文献。',
  });
  b.add('study', -14.8, 4.8, {
    name: '君子长生室',
    label: '君子长生室',
    plaqueText: '君子长生室',
    rotation: 90,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '曾氏孝亲事母之西厢书斋，衔接南庭古木与通赵园月洞门。',
  });

  // North Grand Lotus Pond Structures (framing borrowed Mount Yu across wide open 虚廓池!):
  // 虚廓临池水榭: rear (1.4, -15.8) anchored on North bank terrace, front piers (1.4, -12.6) cantilevered over open water facing South!
  b.add('waterside_lounge', 1.4, -14.2, {
    name: '虚廓临池水榭',
    label: '临池水榭',
    plaqueText: '荷风榭',
    coupletUpper: '虚怀若谷涵虞岫',
    coupletLower: '廓宇如云照荷风',
    rotation: 0,
    scale: 1.04,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '坐落北区万顷荷池北岸，前柱架波、背倚虞山苍翠画屏，隔池南望归耕课读庐。',
  });
  b.add('pavilion_hex', 9.2, -14.8, {
    name: '莲池荷亭',
    label: '莲池荷亭',
    plaqueText: '荷风亭',
    rotation: -28,
    scale: 0.94,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '立于荷池东北堤岸，盛夏碧荷环绕、远借虞山辛峰塔影。',
  });

  // -------------------------------------------------------------------------
  // 3. Precision-Grounded Dual Bridges, West Zhao-Yuan Gate & East Stele Corridor
  // -------------------------------------------------------------------------
  // Nine-bend zigzag bridge: South quay (-5.8, 1.8) <-> Central Lotus Islet (-3.8, -4.6), center (-4.8, -1.4) over water!
  b.add('bridge_zigzag', -4.8, -1.4, {
    name: '荷池九曲桥',
    plaqueText: '荷池曲桥',
    rotation: 82,
    scale: 1.06,
    architecturalNote: '低平青石曲桥凌波穿荷，连通南岸水榭与池心虚廓汀洲。',
  });
  // Semicircular Qing-stone arch bridge: West shore (-12.5, -7.2) <-> Central Lotus Islet (-7.1, -7.2), center (-9.8, -7.2) over water!
  b.add('bridge_arch', -9.8, -7.2, {
    name: '虞溪石拱桥',
    plaqueText: '虞溪桥',
    rotation: 0,
    scale: 0.92,
    architecturalNote: '单孔石拱桥跨虞山引溪西湾，半圆石拱倒映碧池，通往西侧赵园洞门。',
  });

  // Continuous Connected East Stone-Tablet Corridor (课读归耕图碑廊 along x = 19.2)
  b.add('corridor_corner', 19.2, -15.6, { name: '东北碑廊转角', rotation: -90, scale: 0.98 });
  b.add('corridor_straight', 19.2, -10.6, { name: '课读归耕图碑廊·北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 19.2, -5.8, {
    name: '课读归耕图碑廊',
    label: '石刻碑廊（课读归耕图廊）',
    plaqueText: '课读归耕图廊',
    rotation: 90,
    scale: 1.0,
    architecturalNote: '壁嵌李鸿章、翁同龢、杨沂孙、俞樾等三十余方名家石刻真迹。',
  });
  b.add('corridor_straight', 19.2, -1.0, { name: '课读归耕图碑廊·南段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 19.2, 3.8, { name: '名家题刻长廊', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', 19.2, 8.8, { name: '东廊南转角', rotation: 180, scale: 0.98 });

  // Framing lattice screen beside East Stele Corridor
  b.add('wall_lattice', 14.5, -9.6, {
    name: '碑廊冰裂漏窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 1.0,
  });

  // West Double-Garden Transition Wall & Moon Gate leading to Zhao Yuan (赵园) + SW connected corridor
  b.add('wall_lattice', -18.2, -9.8, { name: '曾赵双园北花墙', rotation: 90, latticePattern: 'ice_crack', scale: 0.98 });
  b.add('gate_moon', -18.2, -5.2, { name: '通赵园月洞门', plaqueText: '水吾胜境', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', -18.2, -0.6, { name: '曾赵双园南花墙', rotation: 90, latticePattern: 'begonia', scale: 0.98 });
  b.add('corridor_straight', -18.4, 11.4, { name: '西庭书香廊', rotation: 90, scale: 0.98 });
  b.add('corridor_corner', -18.4, 16.4, { name: '西南虚廓转廊', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', -13.4, 16.4, { name: '南院西联廊', rotation: 0, scale: 0.98 });

  // -------------------------------------------------------------------------
  // 4. Restrained Yushan Rockeries (Zero Building Overlaps!)
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', 15.6, -17.6, {
    name: '东北虞山石矶',
    yOffset: 0.45,
    rotation: -32,
    scale: 1.05,
    rockeryType: '黄石',
    architecturalNote: '低矮含蓄之虞山黄石坡矶，不夺园外真虞山之视觉主权。',
  });
  b.add('rock_taihu_peak', -14.6, -2.2, {
    name: '池西太湖峰',
    scale: 1.14,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 11.8, 4.2, {
    name: '虚廓太湖立峰',
    scale: 1.08,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -10.8, 4.8, {
    name: '荷岸驳石',
    scale: 0.96,
  });
  b.add('rock_scatter', 11.6, -2.8, {
    name: '碑廊岸石',
    scale: 0.92,
  });

  // -------------------------------------------------------------------------
  // 5. Four-Hundred-Year "曾园双宝" Ming Ancient Trees + Grand Lotus Pond
  // -------------------------------------------------------------------------
  b.add('tree_pine', -7.2, 8.8, { name: '明代古香樟（曾园双宝）', scale: 1.38 });
  b.add('tree_maple', 7.4, 8.8, { name: '明代红豆树（曾园双宝）', scale: 1.35 });
  b.add('tree_osmanthus', -16.2, 16.8, { name: '百年金桂', scale: 1.22 });
  b.add('tree_magnolia', 15.8, 16.8, { name: '白玉兰', scale: 1.2 });
  b.add('tree_willow', -13.2, -10.4, { name: '虞溪垂柳', scale: 1.24 });
  b.add('tree_willow', 13.2, -13.6, { name: '东岸垂柳', scale: 1.18 });
  b.add('tree_plum', -4.2, -16.6, { name: '北堤寒梅', scale: 1.15 });
  b.add('tree_maple', -9.2, -16.4, { name: '北岸秋枫', scale: 1.18 });
  b.add('tree_pine', -13.8, -17.8, { name: '虞麓西松', scale: 1.26 });
  b.add('tree_pine', 5.8, -18.2, { name: '虞麓中松', scale: 1.28 });
  b.add('tree_maple', 12.6, -18.2, { name: '东北秋枫', scale: 1.24 });
  b.add('tree_pine', 16.4, -19.2, { name: '虞麓古松', scale: 1.2 });
  b.add('bamboo_grove', 19.6, 12.6, { scale: 1.24 });
  b.add('bamboo_grove', -19.6, 17.8, { scale: 1.2 });
  b.add('bamboo_grove', 19.6, -18.4, { scale: 1.18 });
  b.add('plant_banana', -6.6, 16.4, { scale: 1.08 });
  b.add('plant_banana', 6.6, 16.4, { scale: 1.08 });
  // Lush lotus clusters flanking East & NW pond (leaving central mirror reflection lane to 虚廓临池水榭 & 虞溪石拱桥 crystal clear!)
  b.add('lotus_pond', 7.4, -6.2, { scale: 1.24 });
  b.add('lotus_pond', 8.8, -10.2, { scale: 1.18 });
  b.add('lotus_pond', -4.2, -12.2, { scale: 1.2 });
  b.add('lotus_pond', 6.8, -1.8, { scale: 1.14 });

  b.add('lantern_stone', -2.6, 3.6, { scale: 0.92 });
  b.add('lantern_stone', 6.2, 3.6, { scale: 0.92 });
  b.add('lantern_stone', -4.6, -6.8, { scale: 0.92 });
  b.add('lantern_stone', -3.6, 17.6, { scale: 0.95 });
  b.add('lantern_stone', 3.6, 17.6, { scale: 0.95 });
  b.add('stone_table', -8.2, 12.6, { scale: 0.95 });
  b.add('stone_table', 12.4, 8.8, { scale: 0.94 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0.0, 19.2],
    [0.0, 9.2],
    [0.4, 4.6],
    [-4.8, 1.8],
    [-4.8, -1.4],
    [-4.8, -6.8],
    [-9.8, -7.2],
    [-14.6, -7.2],
    [-18.2, -5.2],
    [13.6, 4.2],
  ];
  b.paintPath(
    [
      [0.0, 19.2],
      [0.0, 8.8],
      [-12.4, 8.8],
      [13.8, 8.8],
      [13.8, -9.8],
      [-5.2, 2.6],
      [-14.6, -7.2],
      [-18.2, -5.2],
    ],
    'path',
    1.05,
  );

  b.addSightline(
    '虚廓池畔借虞山',
    '借景',
    [2.6, 2.35, 3.2],
    [1.4, 2.8, -14.2],
    '立于虚廓池南岸石埠越过万顷明波北望，荷风临池水榭、莲池荷亭与九曲桥映照澄波，远借虞山苍翠画屏。',
  );
  b.addSightline(
    '石刻碑廊框碧荷',
    '框景',
    [17.15, 1.52, -9.98],
    [-4.8, 1.75, -6.5],
    '透过东廊冰裂漏窗望向莲池水影、虚廓汀洲与虞溪石拱桥。',
  );
  b.addSightline(
    '归耕庐对望水榭',
    '对景',
    [0.0, 2.2, 10.6],
    [1.4, 2.2, -14.2],
    '自归耕课读庐穿越四百年香樟红豆庭院与万顷碧池直望北岸临池水榭。',
  );
  b.addSightline(
    '通赵园门洞透景',
    '漏景',
    [-19.2, 1.65, -5.2],
    [-4.8, 2.0, -6.8],
    '自通往赵园的月洞门回望虞溪石拱桥与浩阔荷塘。',
  );

  b.addViewpoint({
    name: '虚廓池畔借虞山',
    subtitle: '广池莲影与远山大景经典构图',
    description: '立于虚廓池南岸观荷水埠北望，开阔澄澈池水倒映九曲桥、虞溪石拱桥、北岸荷风临池水榭与朱柱莲池荷亭，园外虞山苍翠绵延入画，旷达清远。',
    poeticQuote: '虞山青到读书堂，红豆香樟岁月长。',
    cameraPos: [3.4, 2.3, 4.6],
    lookAt: [0.6, 3.15, -13.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '石刻碑廊框碧荷',
    subtitle: '东廊名家碑刻与冰裂漏窗框景',
    description: '沿镶嵌李鸿章、翁同龢题字的课读归耕图东廊缓行，透过冰裂漏窗望向莲池水影、虚廓汀洲与虞溪石拱桥。',
    poeticQuote: '虚怀若谷涵虞岫，廓宇如云照荷风。',
    cameraPos: [17.15, 1.52, -9.98],
    lookAt: [-4.8, 1.75, -6.5],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '虞溪石拱桥与荷池曲桥',
    subtitle: '西湾单孔石拱映波近景视角',
    description: '立于西岸溪畔东北望，虞溪石拱桥半圆石拱倒映清波，连接池心虚廓汀洲与荷池九曲桥，远接东岸石刻长廊。',
    poeticQuote: '三百载古木犹传小辋川风雅，数十方名碑长留课读庐书声。',
    cameraPos: [-13.8, 2.1, -1.8],
    lookAt: [-5.8, 2.0, -7.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '明樟高瞰曾赵双园',
    subtitle: '高视点鸟瞰南院古树与北池烟水',
    description: '自东南高处俯瞰全园，南区归耕课读庐与四百年香樟红豆古意深浓，北区碧池双桥连天并与赵园相接。',
    cameraPos: [16.8, 13.2, 14.6],
    lookAt: [-1.2, 2.0, -3.2],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 11. 赵园 (zhao-yuan) — 32x32 水面近半的常熟“水吾园”（R7.2 金标精修）
//     浩渺明镜大池直开向虞山 + 三段连贯池心长桥(南洲曲桥->池心长曲桥->北洲石拱桥，全端落矶!)
//     + 能静居 + 天放楼 + 连续西岸殿春廊/殿春水廊(跨湾落岸)/先春榭(前柱架水) + 不碍云山亭
// ============================================================================

function buildZhaoyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zhy', 32, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Vast Natural Mirror Lake (~40%+) + Continuous Cross-Lake Stone Islet Chain
  //    Grid 32x32 (cellSize 1.5m, world [-24.0, +24.0], perimeter walls at ±22.9, skipNorth!)
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(0.4, 0.2, 17.6, 13.8, 'water', 0.11, 2.1);

  // North shore (r=2..6 => z in [-21.0,-13.5]) & South shore (r=25..29 => z in [13.5,21.0])
  b.fillRect(2, 3, 6, 28, 'paving');
  b.fillRect(25, 3, 29, 28, 'paving');
  // East & West promenade banks (c=1..3 & c=28..30)
  b.fillRect(2, 1, 29, 3, 'paving');
  b.fillRect(2, 28, 29, 30, 'paving');

  // Three crisp dressed Qing-stone islets anchoring the unbroken North-South cross-lake bridge axis (x=0.0):
  // 1) South Islet (水吾南矶: r=20..21, c=15..16 => x in [-1.5,+1.5], z in [6.0,9.0])
  b.fillRect(20, 15, 21, 16, 'paving');
  // 2) Central Islet (濠梁中矶: r=14..15, c=15..16 => x in [-1.5,+1.5], z in [-3.0,0.0])
  b.fillRect(14, 15, 15, 16, 'paving');
  // 3) North Pier (能静北矶: r=7..9, c=15..16 => x in [-1.5,+1.5], z in [-13.5,-9.0])
  b.fillRect(7, 15, 9, 16, 'paving');
  // Guarantee pure open mirror water under all 3 bridges along the central axis:
  b.fillRect(22, 14, 24, 17, 'water'); // under 南洲曲桥 (0.0, 10.6)
  b.fillRect(16, 14, 19, 17, 'water'); // under 池心长曲桥 (0.0, 3.0)
  b.fillRect(10, 13, 13, 18, 'water'); // under 北洲石拱桥 (0.0, -6.0)

  // West water cove under 殿春水廊 (-16.2, -4.6, rot=90): open water (r=11..14, c=4..6) + dry N/S abutments!
  b.fillRect(11, 4, 14, 6, 'water');
  b.fillRect(8, 3, 10, 6, 'paving');
  b.fillRect(15, 3, 21, 5, 'paving');

  // SW shore anchoring 先春榭 rear (-15.5, 11.9 => r=23, c=5) & open water beneath NE front piers (-13.3, 9.7 => r=22, c=7)
  b.fillRect(23, 3, 27, 6, 'paving');
  b.fillRect(20, 7, 23, 10, 'water');

  // Subtle NE Yushan-facing mound & mossy garden pockets
  b.paintEllipseWorld(14.8, -17.6, 4.8, 3.2, 'mound', 0.12, 1.7);
  b.paintEllipseWorld(-14.6, 17.8, 4.4, 3.4, 'moss', 0.08, 2.4);
  b.paintEllipseWorld(15.2, 17.6, 4.4, 3.4, 'moss', 0.08, 3.2);

  b.addPerimeterWalls({
    skipNorth: true,
    moonGateOn: 'south',
    moonGatePlaque: '水吾园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. North Scholarly Anchor, West Waterside Pavilions & East Cloud-Hill Pavilion
  // -------------------------------------------------------------------------
  b.add('hall_main', 1.8, -17.4, {
    name: '能静居',
    label: '能静居（北岸核心主厅）',
    plaqueText: '能静居',
    coupletUpper: '一水涵虚收虞岭',
    coupletLower: '双桥破碧听夜雨',
    rotation: 0,
    scale: 1.15,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '赵烈文著《能静居日记》之正厅，南面落地长窗尽揽半园烟水与双桥倒影。',
  });
  b.add('tower', -15.6, -16.8, {
    name: '天放楼',
    label: '天放楼（西北藏书楼）',
    plaqueText: '天放楼',
    rotation: 28,
    scale: 1.06,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '巍立水池西北隅，登楼可俯瞰全池长桥并平视近在咫尺的虞山叠翠。',
  });

  // SW Waterside Lounge 先春榭: rear anchored on SW shore paving, front piers cantilevered NE over open water!
  b.add('waterside_lounge', -14.4, 10.8, {
    name: '先春榭',
    label: '先春榭',
    plaqueText: '先春榭',
    rotation: 135,
    scale: 0.98,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '迎岁首之春的滨水花榭，前柱架于西南清波，与东岸不碍云山亭隔水遥对。',
  });

  b.add('study', -13.6, 18.2, {
    name: '殿春榭',
    label: '殿春榭',
    plaqueText: '殿春榭',
    rotation: 180,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '外植暮春芍药（殿春花），与先春榭一迎春至、一送春归。',
  });

  b.add('study', 13.6, 18.0, {
    name: '水吾轩',
    label: '水吾南轩',
    plaqueText: '水吾轩',
    coupletUpper: '不碍云山常入座',
    coupletLower: '最宜风月自临池',
    rotation: 180,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '南岸雅轩，临池纳风，收束东南水岸天际线。',
  });

  b.add('pavilion_hex', 18.6, -5.0, {
    name: '不碍云山亭',
    label: '不碍云山亭',
    plaqueText: '不碍云山',
    rotation: -62,
    scale: 0.94,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '低矮玲珑绝不遮挡虞山山脊线，「不碍云山」体现常熟造园最高美学自觉。',
  });

  // -------------------------------------------------------------------------
  // 3. Unbroken 3-Bridge Cross-Lake Causeway, Water Corridor & Continuous Galleries
  // -------------------------------------------------------------------------
  // Bridge 1 (South): 南洲曲桥 (South quay 13.8 <-> South Islet 7.4, center 10.6 over water!)
  b.add('bridge_zigzag', 0.0, 10.6, {
    name: '南洲曲桥',
    plaqueText: '南洲桥',
    rotation: 90,
    scale: 1.04,
  });
  // Bridge 2 (Center): 池心长曲桥 (South Islet 6.3 <-> Central Islet -0.3, center 3.0 over water!)
  b.add('bridge_zigzag', 0.0, 3.0, {
    name: '池心长曲桥',
    label: '池心多折曲桥',
    plaqueText: '水吾曲桥',
    rotation: 90,
    scale: 1.06,
    architecturalNote: '低平石板曲桥破波贯通南北，置身水中360度环观虞山云影。',
  });
  // Bridge 3 (North): 北洲石拱桥 (Central Islet -2.9 <-> North Pier -9.1, center -6.0 over pure open water!)
  b.add('bridge_arch', 0.0, -6.0, {
    name: '北洲石拱桥',
    plaqueText: '北洲拱桥',
    rotation: 90,
    scale: 1.06,
    architecturalNote: '单孔青石拱桥跨北池浩波，半圆桥影如满月浮镜，直引游人抵达能静居。',
  });

  // West Water-Crossing Corridor 殿春水廊 (both ends on dry west coves, center over open water!)
  b.add('corridor_water', -16.2, -4.6, {
    name: '殿春水廊',
    plaqueText: '殿春水廊',
    rotation: 90,
    scale: 1.0,
    timberFinish: 'vermilion',
    architecturalNote: '凌波西岸之亲水画廊，朱栏黛瓦倒映万顷澄波。',
  });

  // Continuous Connected West 殿春廊 (NW corner -> West wall -> SW corner)
  b.add('corridor_corner', -20.4, -16.4, { name: '西北天放转廊', rotation: 0, scale: 1.0 });
  b.add('corridor_straight', -20.4, -11.4, { name: '殿春廊·北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -20.4, -6.6, { name: '殿春廊·中北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -20.4, -1.8, { name: '殿春廊·中段', label: '殿春廊（滨水曲廊）', plaqueText: '殿春廊', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -20.4, 3.0, { name: '殿春廊·中南段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -20.4, 7.8, { name: '殿春廊·南段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -20.4, 12.6, { name: '先春西连廊', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', -20.4, 17.6, { name: '西南先春转廊', rotation: 90, scale: 1.0 });

  // Continuous Connected East Corridor + Gate to Zeng Yuan (通曾园月洞门)
  b.add('corridor_corner', 20.4, -15.4, { name: '东北虞山转廊', rotation: -90, scale: 0.98 });
  b.add('corridor_straight', 20.4, -10.4, { name: '东堤北游廊', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 20.4, 1.0, { name: '东堤中游廊', rotation: 90, scale: 1.0 });
  b.add('gate_moon', 20.4, 6.0, { name: '通曾园月洞门', plaqueText: '通虚廓', rotation: -90, scale: 1.0 });
  b.add('corridor_straight', 20.4, 11.2, { name: '东堤南游廊', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', 20.4, 16.2, { name: '东南水吾转廊', rotation: 180, scale: 0.98 });

  // Connected North Bank Gallery flanking 能静居
  b.add('corridor_straight', -7.2, -18.2, { name: '北岸西游廊', rotation: 0, scale: 1.02 });
  b.add('corridor_straight', 10.2, -18.2, { name: '北岸东游廊', rotation: 0, scale: 1.02 });

  // West framing cloud-hill lattice window (positioned cleanly east of West Corridor!)
  b.add('wall_lattice', -15.9, -9.4, {
    name: '西岸云山漏窗',
    rotation: 90,
    latticePattern: 'ice_crack',
    scale: 0.96,
  });

  // -------------------------------------------------------------------------
  // 4. Restrained Yushan Rockeries (Preserving Vast Mirror Water & Zero Overlaps!)
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', 14.8, -17.4, {
    name: '东隅山石',
    yOffset: 0.5,
    scale: 1.1,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 10.6, -14.2, {
    name: '能静居湖石峰',
    scale: 1.1,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -9.4, -14.4, {
    name: '天放湖石立峰',
    scale: 1.06,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 17.8, 2.6, {
    name: '东堤驳石',
    scale: 0.98,
  });
  b.add('rock_scatter', -16.8, 3.2, {
    name: '西堤驳石',
    scale: 0.96,
  });

  // -------------------------------------------------------------------------
  // 5. Four-Season Waterside Willow, Lotus & Yushan Flora + Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_willow', -15.6, 5.2, { name: '西堤烟柳', scale: 1.28 });
  b.add('tree_willow', 16.8, 8.8, { name: '东岸垂柳', scale: 1.24 });
  b.add('tree_willow', -10.8, -13.6, { name: '北岸垂柳', scale: 1.22 });
  b.add('tree_willow', 12.6, -11.6, { name: '云山垂柳', scale: 1.2 });
  b.add('tree_maple', -19.2, -14.6, { name: '天放楼红枫', scale: 1.24 });
  b.add('tree_maple', 18.2, 13.8, { name: '东南霜枫', scale: 1.18 });
  b.add('tree_osmanthus', 7.8, 18.4, { name: '南岸古桂', scale: 1.2 });
  b.add('tree_magnolia', -7.8, 18.4, { name: '先春玉兰', scale: 1.2 });
  b.add('tree_pine', 18.4, -12.6, { name: '虞麓古松', scale: 1.26 });
  b.add('tree_pine', -7.2, -19.8, { name: '能静古樟松', scale: 1.22 });
  b.add('tree_plum', -3.6, -18.8, { name: '北岸寒梅', scale: 1.15 });
  b.add('bamboo_grove', 21.4, 14.6, { scale: 1.22 });
  b.add('bamboo_grove', -21.4, 15.6, { scale: 1.2 });
  b.add('bamboo_grove', 21.4, -17.6, { scale: 1.18 });
  b.add('plant_banana', 6.4, 15.8, { scale: 1.06 });
  b.add('plant_banana', -6.8, 15.8, { scale: 1.06 });
  // Vast lotus beds flanking the central causeway (keeping 北洲石拱桥 0,-6.0 mirror channel spotless!)
  b.add('lotus_pond', -7.4, -2.6, { scale: 1.32 });
  b.add('lotus_pond', 7.4, 1.8, { scale: 1.32 });
  b.add('lotus_pond', -6.6, 6.2, { scale: 1.24 });
  b.add('lotus_pond', 8.2, -5.8, { scale: 1.24 });
  b.add('lotus_pond', 6.4, 8.8, { scale: 1.18 });

  b.add('lantern_stone', -2.4, 15.2, { scale: 0.96 });
  b.add('lantern_stone', 2.4, 15.2, { scale: 0.96 });
  b.add('lantern_stone', -2.2, -13.6, { scale: 0.96 });
  b.add('lantern_stone', 4.6, -13.6, { scale: 0.96 });
  b.add('lantern_stone', 0.0, 7.5, { scale: 0.9 });
  b.add('lantern_stone', 0.0, -1.5, { scale: 0.9 });
  b.add('stone_table', 16.4, 14.6, { scale: 0.95 });
  b.add('stone_table', -16.8, 15.6, { scale: 0.94 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0.0, 20.6],
    [0.0, 15.2],
    [0.0, 10.6],
    [0.0, 7.5],
    [0.0, 3.0],
    [0.0, -1.5],
    [0.0, -6.0],
    [1.8, -14.2],
    [-14.6, -13.6],
    [-16.2, -4.6],
    [-17.4, 4.2],
    [-15.4, 12.6],
  ];
  b.paintPath(
    [
      [0.0, 20.6],
      [0.0, 15.2],
      [-15.4, 15.2],
      [-17.8, -12.6],
      [1.8, -15.2],
      [18.6, -5.0],
      [18.6, 15.2],
      [0.0, 15.2],
    ],
    'path',
    1.1,
  );

  b.addSightline(
    '曲桥凌波望能静居',
    '借景',
    [0.0, 2.3, 16.4],
    [1.8, 2.8, -17.4],
    '自南岸步上三桥连贯池心长堤北望，浩渺碧波倒映能静居、天放楼与虞山苍翠。',
  );
  b.addSightline(
    '殿春花窗框云山亭',
    '框景',
    [-18.3, 1.52, -9.72],
    [14.5, 1.85, -5.0],
    '透过西岸殿春廊冰裂花窗隔水框见东岸不碍云山亭与万顷荷池。',
  );
  b.addSightline(
    '先春榭斜对不碍云山',
    '对景',
    [-14.4, 2.1, 10.8],
    [18.6, 2.4, -5.0],
    '东西双亭榭隔半园烟波遥相对景，不碍虞山云影。',
  );
  b.addSightline(
    '东堤斜望北洲拱桥',
    '对景',
    [9.4, 2.1, -2.0],
    [-15.6, 3.6, -16.8],
    '自东波斜望北洲石拱桥满月映水、殿春水廊与西北天放楼。',
  );

  b.addViewpoint({
    name: '曲桥凌波望能静居',
    subtitle: '半园碧波三桥贯水与虞山全景',
    description: '立于南岸花街北望，南洲曲桥、池心长曲桥与北洲石拱桥一气贯通浩渺明镜大池，直指北岸能静居、天放楼与远方虞山真峰。',
    poeticQuote: '半园春水照烟霞，一曲长桥通荷花。',
    cameraPos: [0.6, 2.35, 16.6],
    lookAt: [-0.6, 2.25, -8.5],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '殿春廊窗框云山',
    subtitle: '西岸亲水长廊花窗框景',
    description: '透过西岸殿春廊冰裂花窗隔水东望，不碍云山亭、北洲石拱桥与万顷荷塘如横幅画卷展开。',
    poeticQuote: '不碍云山常入座，最宜风月自临池。',
    cameraPos: [-18.3, 1.52, -9.72],
    lookAt: [14.5, 1.85, -5.0],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '北洲石拱桥与天放楼',
    subtitle: '单孔石拱满月映波与殿春水廊近观',
    description: '自池心偏东低角度斜望北洲石拱桥，半圆券石与浩渺明镜合成满月，西岸殿春水廊与二层天放楼倒映澄波。',
    poeticQuote: '一水涵虚收虞岭，双桥破碧听夜雨。',
    cameraPos: [10.6, 2.0, -3.2],
    lookAt: [-6.8, 2.3, -9.6],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '天放楼高瞰水吾园',
    subtitle: '藏书楼俯瞰半园烟水长桥',
    description: '登西北隅天放楼极目俯瞰，近半水面如巨大明镜平铺虞山脚下，三桥凌波贯通南北，东西连廊尽收眼底。',
    cameraPos: [-18.2, 13.6, -15.6],
    lookAt: [0.8, 1.8, 1.8],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

// ============================================================================
// 12. 太仓南园 (taicang-nanyuan) — 34x34 明首辅王锡爵与张南垣画理名园（R7.2 金标精修）
//     太湖式辽阔水面 + 香雪洲岛堤 + 月波石拱桥(跨南口满月映波) + 梅洲曲桥(跨东口双端落岸)
//     + 绣雪堂 + 大还阁 + 香涛阁 + 鹤梅仙馆 + 寒碧舫(船尾泊岸) + 潭影轩(前柱架水) + 四周连续游廊
// ============================================================================

function buildTaicangNanyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tcny', 34, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Taihu-Style Broad Lake + Central Island + Precision Bridge & Boat Landings
  //    Grid 34x34 (cellSize 1.5m, world [-25.5, +25.5], perimeter walls at ±24.4)
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(0, -1.0, 16.8, 10.6, 'water', 0.12, 2.6);

  // Central dressed-stone Island Embankment (香雪洲: r=13..17, c=15..18 => x in [-3.0,+3.0], z in [-6.0,+1.5])
  b.fillRect(13, 15, 17, 18, 'paving');
  // Crystal-clear 6.0m open water channel directly under 月波拱桥 (0.0, 4.4, rot=90 => r=18..21, c=14..19, z in [1.5,7.5])
  b.fillRect(18, 14, 21, 19, 'water');
  // Solid South Quay anchoring 月波拱桥 South abutment & 绣雪堂 front (r=22..29, c=11..22 => z in [7.5,19.5])
  b.fillRect(22, 11, 29, 22, 'paving');

  // Open water channel under 梅洲曲桥 (6.2, -2.2, rot=0 => r=13..17, c=19..22, x in [3.0,9.0])
  b.fillRect(13, 19, 17, 22, 'water');
  // Solid East Plum Peninsula anchoring 梅洲曲桥 East abutment & 鹤梅仙馆 (r=14..18, c=23..29 => x in [9.0,19.5])
  b.fillRect(14, 23, 18, 29, 'paving');

  // West Bank pier anchoring 寒碧舫 stern (r=17..21, c=3..6 => x in [-21.0,-15.0]) & open water under prow (c=7..12)
  b.fillRect(17, 3, 21, 6, 'paving');
  b.fillRect(16, 7, 20, 12, 'water');

  // SE shore anchoring 潭影轩 rear (r=22..27, c=25..29) & open water beneath NW front piers (r=19..21, c=21..25)
  b.fillRect(22, 25, 27, 29, 'paving');
  b.fillRect(19, 21, 21, 25, 'water');

  // Perimeter corridor promenades
  b.fillRect(4, 1, 29, 3, 'paving');
  b.fillRect(4, 30, 29, 32, 'paving');
  b.fillRect(2, 4, 4, 29, 'paving');
  b.fillRect(29, 4, 31, 29, 'paving');

  // Zhang Nanyuan style gentle painterly earthen flat-hills (平冈土山) on NW & NE
  b.paintEllipseWorld(-14.6, -15.8, 6.2, 4.4, 'mound', 0.14, 2.9);
  b.paintEllipseWorld(14.6, -15.8, 6.4, 4.4, 'mound', 0.14, 1.8);
  b.paintEllipseWorld(-7.4, -13.6, 3.8, 2.8, 'mound', 0.12, 2.1);
  b.paintEllipseWorld(7.4, -13.6, 3.8, 2.8, 'mound', 0.12, 3.5);
  // Mossy plum-grove & chrysanthemum glades
  b.paintEllipseWorld(15.6, 15.6, 4.8, 4.0, 'moss', 0.08, 2.2);
  b.paintEllipseWorld(-15.6, 15.6, 4.8, 4.0, 'moss', 0.08, 3.1);

  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '南园',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2. Ming Grand-Secretary Halls, Twin Towers, Stone Boat, Lounge & Plum Studies
  // -------------------------------------------------------------------------
  b.add('hall_mandarin', 0.0, 15.2, {
    name: '绣雪堂',
    label: '绣雪堂（明式鸳鸯主厅）',
    plaqueText: '绣雪堂',
    coupletUpper: '绣雪梅开相国韵',
    coupletLower: '大还琴响娄东山',
    rotation: 180,
    scale: 1.18,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    visualVariant: 'courtyard_hall',
    architecturalNote: '王世贞题额「绣雪堂」，明式鸳鸯厅前赏古梅如锦绣铺雪，满堂娄东画派清雅宗风。',
  });
  b.add('wall_white', -9.2, 16.8, {
    name: '素芬自远照壁',
    plaqueText: '素芬自远',
    rotation: 0,
    scale: 1.02,
    visualVariant: 'cloud_wall',
    architecturalNote: '嵌明代文徵明手书「素芬自远」石刻照壁，与董其昌「南园」匾同耀一园。',
  });

  b.add('tower', -15.6, -16.0, {
    name: '大还阁',
    label: '大还阁（天下第一琴楼）',
    plaqueText: '大还阁',
    rotation: 30,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '明代二层古琴楼，典出《大还阁琴谱》，登阁抚琴与水面松涛相和。',
  });
  b.add('tower', 15.4, -16.0, {
    name: '香涛阁（台光阁）',
    label: '香涛阁（台光阁）',
    plaqueText: '香涛阁',
    rotation: -32,
    scale: 1.06,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '踞东北梅林平冈，登阁俯瞰百株古梅香浪如涛。',
  });
  b.add('study', 17.2, -1.8, {
    name: '鹤梅仙馆',
    label: '鹤梅仙馆',
    plaqueText: '鹤梅仙馆',
    coupletUpper: '胸有丘壑留画意',
    coupletLower: '池涵云月听松涛',
    rotation: -90,
    scale: 1.0,
    roofStyle: 'juanpeng',
    timberFinish: 'nanmu',
    architecturalNote: '环植百株古梅，寄宋代林逋梅妻鹤子之高逸清韵。',
  });
  b.add('study', -15.6, 15.8, {
    name: '娄东书屋',
    label: '娄东画派书屋',
    plaqueText: '娄东书屋',
    rotation: 145,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '王时敏品画论艺之书屋，收束西南梅竹院落。',
  });
  b.add('study', 15.6, 15.8, {
    name: '东篱轩',
    label: '东篱赏菊轩',
    plaqueText: '东篱轩',
    rotation: -145,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '呼应明首辅王锡爵退隐种菊自娱之高洁志趣。',
  });

  // Lakeside Stone Boat 寒碧舫 (stern on West bank, prow over lake!), Waterside Lounge 潭影轩 (rear on SE bank, front over lake!), Island Pavilion
  b.add('stone_boat', -13.2, 2.8, {
    name: '寒碧舫',
    label: '寒碧舫',
    plaqueText: '寒碧舫',
    rotation: 16,
    scale: 1.08,
    timberFinish: 'nanmu',
    architecturalNote: '停泊西湖清波之畔，船尾泊岸、船首探水，卧看月波桥满月倒影。',
  });
  b.add('waterside_lounge', 13.2, 8.2, {
    name: '潭影轩',
    label: '潭影轩',
    plaqueText: '潭影轩',
    rotation: -135,
    scale: 1.0,
    roofStyle: 'xieshan',
    architecturalNote: '后坐东南梅岸、前柱架于澄潭之上，低悬水际映照云影天光。',
  });
  b.add('pavilion_hex', 0.0, -2.2, {
    name: '香雪亭（岛堤亭）',
    plaqueText: '香雪亭',
    rotation: 15,
    scale: 0.96,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '巍立湖心香雪洲，统领月波拱桥与梅洲曲桥双水路。',
  });

  // -------------------------------------------------------------------------
  // 3. Iconic 月波拱桥, 梅洲曲桥, Framing Gates & Full-Perimeter Connected Corridors
  // -------------------------------------------------------------------------
  // Iconic Semicircular Stone Arch Bridge 月波拱桥: South Quay (0, 7.65) <-> 香雪洲 (0, 1.15), center (0, 4.4) over pure water!
  b.add('bridge_arch', 0.0, 4.4, {
    name: '月波拱桥',
    label: '月波拱桥',
    plaqueText: '月波桥',
    rotation: 90,
    scale: 1.12,
    architecturalNote: '单孔花岗岩拱桥飞跨太仓南园大池，半圆桥拱与水影合成一轮满月。',
  });
  // East Zigzag Bridge 梅洲曲桥: 香雪洲 (2.85, -2.74) <-> East Plum Peninsula (9.55, -1.66), center (6.2, -2.2) over water!
  b.add('bridge_zigzag', 6.2, -2.2, {
    name: '梅洲曲桥',
    plaqueText: '梅洲曲桥',
    rotation: 0,
    scale: 1.08,
    architecturalNote: '低平青石曲桥凌波东渡，连接香雪洲与鹤梅仙馆梅林平冈。',
  });

  // Framing Begonia Gate & Ice-Plum Lattice Walls
  b.add('gate_begonia', -9.2, 8.8, {
    name: '素芬海棠门',
    plaqueText: '绣雪',
    rotation: 35,
    scale: 1.0,
  });
  b.add('wall_lattice', -12.8, 11.4, {
    name: '素芬西花窗墙',
    rotation: 35,
    latticePattern: 'begonia',
    scale: 0.94,
  });
  b.add('wall_lattice', 9.2, 13.8, {
    name: '冰梅纹长窗墙',
    rotation: 0,
    latticePattern: 'ice_crack',
    scale: 1.0,
  });

  // Continuous Connected West Pine-Wind Corridor (西岸松风廊 along x = -20.8)
  b.add('corridor_corner', -20.8, -16.2, { name: '西北大还转廊', rotation: 0, scale: 1.02 });
  b.add('corridor_straight', -20.8, -11.0, { name: '西岸松风廊·北段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', -20.8, -6.0, { name: '西岸松风廊·中北段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', -20.8, -1.0, { name: '西岸松风廊·中段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', -20.8, 4.0, { name: '西岸松风廊·中南段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', -20.8, 9.0, { name: '西岸松风廊·南段', rotation: 90, scale: 1.02 });
  b.add('corridor_corner', -20.8, 14.2, { name: '西南娄东转廊', rotation: 90, scale: 1.02 });

  // Continuous Connected East Plum-Wave Corridor (东岸梅影廊 along x = 20.8)
  b.add('corridor_corner', 20.8, -16.2, { name: '东北香涛转廊', rotation: -90, scale: 1.02 });
  b.add('corridor_straight', 20.8, -11.0, { name: '东岸梅影廊·北段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', 20.8, -6.0, { name: '东岸梅影廊·中北段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', 20.8, -1.0, { name: '东岸梅影廊·中段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', 20.8, 4.0, { name: '东岸梅影廊·中南段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', 20.8, 9.0, { name: '东岸梅影廊·南段', rotation: 90, scale: 1.02 });
  b.add('corridor_corner', 20.8, 14.2, { name: '东南东篱转廊', rotation: 180, scale: 1.02 });

  // Connected North Flat-Ridge Gallery & South Entrance Gallery (zero bare background walls!)
  b.add('corridor_straight', -5.4, -19.2, { name: '北冈西梅廊', rotation: 0, scale: 1.02 });
  b.add('corridor_straight', 0.0, -19.2, { name: '北冈中画廊', rotation: 0, scale: 1.02 });
  b.add('corridor_straight', 5.4, -19.2, { name: '北冈东梅廊', rotation: 0, scale: 1.02 });
  b.add('corridor_straight', -5.4, 20.8, { name: '南园西前廊', rotation: 0, scale: 1.02 });
  b.add('corridor_straight', 5.4, 20.8, { name: '南园东前廊', rotation: 0, scale: 1.02 });

  // -------------------------------------------------------------------------
  // 4. Zhang Nanyuan Painterly Flat-Hill Rockeries (Zero Building Overlaps!)
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', 7.4, -13.6, {
    name: '平冈黄石骨',
    yOffset: 0.55,
    scale: 1.18,
    rockeryType: '黄石',
    architecturalNote: '张南垣画理叠山遗韵：平缓土冈为肉、水际黄石为骨，如黄公望平远山水。',
  });
  b.add('rock_yellow_hill', -7.4, -13.6, {
    name: '西冈石骨',
    yOffset: 0.55,
    scale: 1.18,
    rockeryType: '黄石',
  });
  b.add('rock_taihu_peak', 12.6, 2.2, {
    name: '鹤梅太湖峰',
    scale: 1.12,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -14.2, -7.8, {
    name: '大还太湖孤峰',
    scale: 1.1,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', -15.6, -2.6, {
    name: '西岸驳岸石',
    scale: 0.94,
  });
  b.add('rock_scatter', 13.0, -4.6, {
    name: '梅洲北矶石',
    scale: 0.92,
  });

  // -------------------------------------------------------------------------
  // 5. 百株古梅平冈 & Four-Season Loudong Flora + Ornaments
  // -------------------------------------------------------------------------
  b.add('tree_plum', 11.4, -3.8, { name: '梅洲古红梅', scale: 1.24 });
  b.add('tree_plum', 15.6, -8.2, { name: '鹤梅仙馆古梅', scale: 1.28 });
  b.add('tree_plum', 18.2, -9.8, { name: '绿萼老梅', yOffset: 0.4, scale: 1.24 });
  b.add('tree_plum', -5.4, -16.8, { name: '绣雪梅林', yOffset: 0.4, scale: 1.22 });
  b.add('tree_plum', 5.4, -16.8, { name: '香涛红梅', yOffset: 0.4, scale: 1.22 });
  b.add('tree_pine', -18.0, -11.4, { name: '大还阁古松', yOffset: 0.5, scale: 1.3 });
  b.add('tree_pine', 18.4, -12.6, { name: '香涛苍松', yOffset: 0.5, scale: 1.24 });
  b.add('tree_maple', 11.2, -11.4, { name: '梅冈丹枫', scale: 1.28 });
  b.add('tree_maple', 14.4, -3.6, { name: '香雪红枫', scale: 1.22 });
  b.add('tree_maple', 18.2, -19.2, { name: '香涛红枫银杏', scale: 1.24 });
  b.add('tree_maple', -18.2, -19.2, { name: '西冈霜枫', scale: 1.22 });
  b.add('tree_osmanthus', -11.4, 15.2, { name: '百年金桂', scale: 1.22 });
  b.add('tree_osmanthus', 11.4, 18.4, { name: '东篱丹桂', scale: 1.18 });
  b.add('tree_willow', -15.2, 8.4, { name: '寒碧垂柳', scale: 1.24 });
  b.add('tree_willow', 10.6, 5.2, { name: '潭影垂柳', scale: 1.22 });
  b.add('tree_willow', -6.4, -10.4, { name: '北岸烟柳', scale: 1.2 });
  b.add('tree_magnolia', 11.4, 15.6, { name: '白玉兰', scale: 1.2 });
  b.add('bamboo_grove', 22.4, 16.6, { scale: 1.26 });
  b.add('bamboo_grove', -22.4, 16.6, { scale: 1.24 });
  b.add('bamboo_grove', 22.4, -18.6, { scale: 1.22 });
  b.add('bamboo_grove', -22.4, -18.6, { scale: 1.22 });
  b.add('plant_banana', -6.8, 17.6, { scale: 1.08 });
  b.add('plant_banana', 6.8, 17.6, { scale: 1.08 });
  // Lush lotus clusters across west, east & north lake (keeping 月波拱桥 0,4.4 mirror lane completely clear!)
  b.add('lotus_pond', -7.6, -2.2, { scale: 1.32 });
  b.add('lotus_pond', -8.4, 4.2, { scale: 1.26 });
  b.add('lotus_pond', 5.4, 0.6, { scale: 1.22 });
  b.add('lotus_pond', 6.6, -5.8, { scale: 1.26 });
  b.add('lotus_pond', 9.8, -6.2, { scale: 1.26 });
  b.add('lotus_pond', 7.4, 3.6, { scale: 1.28 });
  b.add('lotus_pond', 3.4, -8.4, { scale: 1.24 });
  b.add('lotus_pond', -3.6, -8.4, { scale: 1.2 });

  b.add('lantern_stone', -3.4, 10.6, { scale: 0.96 });
  b.add('lantern_stone', 3.4, 10.6, { scale: 0.96 });
  b.add('lantern_stone', -2.6, 0.8, { scale: 0.94 });
  b.add('lantern_stone', 2.4, -0.4, { scale: 0.94 });
  b.add('lantern_stone', -3.2, 22.0, { scale: 0.96 });
  b.add('lantern_stone', 3.2, 22.0, { scale: 0.96 });
  b.add('stone_table', 15.4, 12.6, { scale: 0.96 });
  b.add('stone_table', -15.4, 12.6, { scale: 0.96 });

  // -------------------------------------------------------------------------
  // 6. Tour Circuit, Sightlines & 4 Gold-Standard Curated Viewpoints
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0.0, 22.4],
    [0.0, 11.4],
    [0.0, 4.4],
    [0.0, 0.4],
    [2.6, -2.2],
    [6.2, -2.2],
    [13.6, -1.8],
    [14.8, 9.8],
    [11.4, 12.4],
    [-9.2, 8.8],
    [-15.8, 3.4],
  ];
  b.paintPath(
    [
      [0.0, 22.4],
      [0.0, 10.6],
      [-9.2, 8.8],
      [-16.2, 3.4],
      [-18.8, -14.2],
      [0.0, -17.6],
      [18.8, -14.2],
      [14.8, -1.8],
      [15.4, 11.4],
      [0.0, 11.4],
    ],
    'path',
    1.15,
  );

  b.addSightline(
    '月波桥望大还琴楼',
    '对景',
    [2.4, 2.3, 10.6],
    [-15.6, 4.8, -16.0],
    '立于南岸平眺月波石拱桥满月倒影，背后香雪亭与大还阁掩映于张南垣平冈松梅之间。',
  );
  b.addSightline(
    '素芬门框寒碧舫',
    '框景',
    [-6.85, 1.45, 12.15],
    [-13.4, 1.9, 2.8],
    '透过素芬海棠门洞框见寒碧舫、烟柳与浩阔太湖式清波。',
  );
  b.addSightline(
    '梅洲曲桥望香涛阁',
    '对景',
    [2.6, 2.25, 1.2],
    [13.2, 2.55, -8.2],
    '立于香雪洲东南临水石岸东望梅洲曲桥、碧波荷塘、古梅红枫平冈与香涛阁。',
  );
  b.addSightline(
    '香涛阁瞰五十亩湖山',
    '借景',
    [15.4, 5.2, -16.0],
    [0.0, 2.2, -2.2],
    '登香涛阁纵览香雪洲、月波桥与娄东平远山水画卷。',
  );

  b.addViewpoint({
    name: '月波拱桥望大还琴楼',
    subtitle: '娄东平远山水与满月石拱全景',
    description: '立于绣雪堂北阶水埠平眺，月波单孔石拱桥圆拱映波成月，湖心香雪亭、寒碧舫与北冈大还阁掩映于苍松梅林之间。',
    poeticQuote: '相国名园曲水通，平冈石骨画图中。',
    cameraPos: [3.2, 2.35, 10.8],
    lookAt: [-3.8, 2.35, -5.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '素芬花门框寒碧舫',
    subtitle: '明式海棠花门赏舫框景',
    description: '透过素芬海棠花门洞西北望去，寒碧舫探水泊岸、垂柳拂波，远接大还琴楼与西岸松风长廊。',
    poeticQuote: '梅花绣雪春如海，一曲瑶琴落晚风。',
    cameraPos: [-6.85, 1.45, 12.15],
    lookAt: [-13.4, 1.9, 2.8],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '香雪洲望梅洲曲桥与香涛阁',
    subtitle: '湖心洲岛近观曲桥与张南垣梅冈',
    description: '踏过月波拱桥步入湖心香雪洲东南水岸开阔处东望，梅洲曲桥凌波映荷直指鹤梅仙馆，平冈黄石骨、百株古梅与霜红丹枫烘托香涛重楼。',
    poeticQuote: '胸有丘壑，南垣叠石留画意；池涵云月，寒碧泊舟听松涛。',
    cameraPos: [2.6, 2.25, 1.2],
    lookAt: [13.2, 2.55, -8.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '香涛阁巅瞰五十亩名园',
    subtitle: '平冈高阁俯览张南垣式湖山全景',
    description: '登临东北香涛阁高轩纵览，五十亩水面堤岛舒朗展开，月波桥、寒碧舫、大还阁与四周连绵游廊尽收娄东长卷。',
    cameraPos: [17.8, 13.8, -16.8],
    lookAt: [-0.8, 2.0, 1.4],
    mode: 'viewpoint',
  });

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
