import type {
  ElementKind,
  GardenBlueprint,
  LatticePattern,
  TimberFinish,
} from '../types/blueprint';
import type { GardenRecord } from '../types/garden';
import {
  attachDossierCouplets,
  BlueprintBuilder,
  DEFAULT_DECONSTRUCT_STATE,
  gridToWorld,
  hashString,
  inferFloraKind,
  inferKindFromStructure,
  mulberry32,
  sampleTerrainElevation,
  worldToGrid,
} from './blueprintBuilder';
import {
  buildFlagshipRemainingBlueprint,
  hasFlagshipRemainingBlueprint,
} from './blueprintsFlagshipRemaining';
import {
  buildRegistryBatch12Blueprint,
  hasRegistryBatch12Blueprint,
} from './blueprintsRegistryBatch1_2';
import {
  buildRegistryBatch34Blueprint,
  hasRegistryBatch34Blueprint,
} from './blueprintsRegistryBatch3_4';
import { ELEMENT_CATALOG_BY_KIND } from './elementCatalog';

export {
  attachDossierCouplets,
  BlueprintBuilder,
  DEFAULT_DECONSTRUCT_STATE,
  gridToWorld,
  sampleTerrainElevation,
  worldToGrid,
};

// ============================================================================
// Hand-Crafted UNESCO World Heritage & Masterpiece Garden Blueprints
// ============================================================================

/** 1. 拙政园 (Humble Administrator's Garden) — 东/中/西三园全景 (66m×66m) · 23/23 苏州市发改委官方景点全覆盖 */
function buildZhuozhengyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('zzy', 44, 1.5, 'moss');

  // -------------------------------------------------------------------------
  // 1. Tripartite Water System, Rolling Meadows & Dressed Embankments
  //    Grid 44x44 (cellSize 1.5m, world [-33.0, +33.0], perimeter walls at ±31.9)
  //    Central Garden (中花园): x ∈ [-16, +15]  (core coordinates preserved 1:1!)
  //    East Garden   (东花园): x ∈ [+17, +31]  (归田园居 · 兰雪堂/缀云峰/涵青亭/秫香馆/天泉亭/芙蓉榭)
  //    West Garden   (西花园): x ∈ [-31, -17]  (补园 · 卅六鸳鸯馆/留听阁/笠亭/宜两亭/倒影楼/浮翠阁/塔影亭/波形廊)
  // -------------------------------------------------------------------------

  // --- Central Garden (中花园) Expansive Lotus Lake ---
  b.paintEllipseWorld(0, -1.2, 15.6, 11.4, 'water', 0.08, 1.2);
  b.paintEllipseWorld(-10.2, 4.2, 6.2, 6.0, 'water', 0.07, 2.4);
  b.paintEllipseWorld(11.0, 1.8, 4.8, 6.4, 'water', 0.07, 3.8);
  b.paintEllipseWorld(-11.2, -9.2, 4.4, 3.4, 'water', 0.06, 1.9);
  // North-East Central bay directly under 松风水阁 cantilevered piers
  b.paintEllipseWorld(8.2, -11.4, 4.4, 3.2, 'water', 0.06, 2.7);
  // Clean reflection cove in front of 小飞虹 (c=14..18, r=24..28 => x∈[-12.0,-4.5], z∈[+3.0,+10.5])
  b.fillRect(24, 14, 28, 18, 'water');

  // --- East Garden (东花园 · 归田园居) Broad Pond & Rolling Meadow Hills ---
  b.paintEllipseWorld(22.2, -4.4, 5.2, 10.6, 'water', 0.09, 5.1);
  b.paintEllipseWorld(17.8, -12.6, 3.8, 3.2, 'water', 0.06, 2.9);
  // Spacious East Garden lawn south of East Pond (兰雪堂 + 缀云峰 courtyard)
  b.fillRect(30, 35, 41, 41, 'ground');
  b.fillRect(36, 36, 40, 41, 'paving'); // 兰雪堂 paved court
  b.fillRect(32, 37, 34, 39, 'paving'); // 缀云峰 stone plinth
  // Elevated lakeside mounds for 涵青亭 (SE bank) & 天泉亭 (NE meadow)
  b.paintEllipseWorld(26.8, 9.2, 3.0, 2.6, 'mound', 0.08, 6.2);
  b.paintEllipseWorld(25.2, -22.2, 4.0, 3.4, 'mound', 0.1, 7.3);
  // Dressed-stone East quay for 秫香馆 (x∈[25.5, 31.5], z∈[-9.0, +1.5])
  b.fillRect(16, 39, 22, 42, 'paving');
  b.fillRect(16, 35, 22, 38, 'water'); // Clear reflection bay west of 秫香馆
  // North bank rear anchor for 芙蓉榭 (17.2, -16.8) & open water beneath its south piers
  b.fillRect(8, 31, 10, 36, 'paving');
  b.fillRect(11, 31, 13, 35, 'water');

  // --- West Garden (西花园 · 补园) Serpentine Pond & Western Hillsides ---
  b.paintEllipseWorld(-23.8, 1.2, 4.0, 10.6, 'water', 0.08, 3.6);
  b.paintEllipseWorld(-24.2, -8.8, 3.6, 4.2, 'water', 0.07, 4.2);
  // Grand Southwest lakeside quay for 卅六鸳鸯馆 (x∈[-30.0, -18.0], z∈[+12.0, +22.5])
  b.fillRect(30, 2, 36, 9, 'paving');
  b.fillRect(27, 4, 29, 8, 'water'); // Clear lotus bay directly north of 卅六鸳鸯馆 blue-glass facade
  // Elevated mounds for 宜两亭 (SW corner), 笠亭 (West hill), & 浮翠阁 (NW hill)
  b.paintEllipseWorld(-27.8, 25.4, 3.4, 3.0, 'mound', 0.08, 8.1);
  b.paintEllipseWorld(-28.4, -1.6, 2.8, 3.2, 'mound', 0.08, 8.4);
  b.paintEllipseWorld(-26.8, -24.2, 3.6, 3.0, 'mound', 0.08, 8.7);
  // Northwest lakeside stone terrace for 倒影楼 & Far-North terrace for 塔影亭
  b.fillRect(10, 2, 14, 7, 'paving');
  b.fillRect(15, 3, 17, 7, 'water'); // Mirror water south of 倒影楼
  b.fillRect(3, 9, 6, 13, 'paving'); // 塔影亭 terrace

  // --- Central Southern Shore: 远香堂, 倚玉轩, 玉兰堂, 枇杷园 (海棠春坞) ---
  b.paintEllipseWorld(0, 18.2, 18.8, 7.8, 'ground', 0.05, 0.5);
  // Crisp dressed Qing-stone waterfront quay in front of 远香堂
  b.fillRect(28, 19, 34, 27, 'paving');
  // South edge facing 小飞虹 reflection cove
  b.fillRect(29, 12, 34, 19, 'paving');
  // Slender granite jetty grounding 小飞虹 east abutment at (-4.2, 6.5)
  b.fillRect(26, 19, 28, 19, 'paving');
  // Southwest central terrace for 留听阁 & 小飞虹 west landing (-12.2, 7.9)
  b.fillRect(25, 9, 34, 13, 'paving');
  b.fillRect(26, 13, 29, 13, 'paving');
  // South-Central Magnolia Courtyard for 玉兰堂 (-8.8, 22.8)
  b.fillRect(35, 13, 39, 19, 'paving');
  // Southeast 枇杷园 (海棠春坞) enclosed paved courtyard
  b.fillRect(29, 27, 36, 34, 'paving');

  // --- Central-West Dividing Embankment (波形廊 Spine & 香洲 / 与谁同坐轩) ---
  b.fillRect(10, 7, 29, 10, 'ground');
  b.fillRect(11, 8, 28, 9, 'paving');
  // Paved west shore terrace for 与谁同坐轩 & 柳荫石桥 west abutment (-14.1, -4.6)
  b.fillRect(17, 10, 20, 12, 'paving');
  // Open emerald water under 香洲 prow & mid-hull; dry paving under stern
  b.fillRect(20, 11, 23, 15, 'water');
  b.fillRect(21, 8, 23, 10, 'paving');

  // --- Central North Bank (见山楼 -> 听雨轩 -> 松风水阁) ---
  b.fillRect(7, 8, 12, 32, 'ground');
  b.fillRect(11, 10, 13, 13, 'paving'); // 见山楼 terrace
  b.fillRect(9, 15, 11, 29, 'paving'); // 听雨轩 & North gallery + 松风水阁 rear anchor
  b.fillRect(12, 16, 13, 25, 'ground');
  // Open water directly under 松风水阁 front piers (8.2, -13.2 => r=12..14, c=26..29)
  b.fillRect(12, 26, 14, 29, 'water');

  // --- Central-East Dividing Embankment (梧竹幽居亭 -> 东岸游廊 -> 芙蓉榭) ---
  b.fillRect(13, 32, 29, 33, 'paving');
  // Paved East-Central peninsula for 梧竹幽居亭 (14.4, 9.0) & 荷塘曲桥 east landing (11.4, 5.7)
  b.fillRect(25, 29, 29, 34, 'paving');
  // Keep open emerald water immediately west & east of East-Central gallery
  b.fillRect(16, 29, 24, 31, 'water');
  b.fillRect(14, 34, 24, 36, 'water');

  // --- Iconic Twin Islands (西岛 雪香云蔚亭 & 东岛 待霜亭) + 荷风四面亭 Islet ---
  b.paintEllipseWorld(-6.8, -3.6, 4.3, 3.8, 'ground', 0.08, 4.1);
  b.paintEllipseWorld(-6.8, -3.8, 2.3, 2.2, 'mound', 0.08, 4.3);
  b.paintEllipseWorld(6.8, -3.2, 4.3, 3.6, 'ground', 0.08, 5.2);
  b.paintEllipseWorld(6.8, -3.2, 2.2, 2.1, 'mound', 0.08, 5.4);

  // Crystal-clear 3.0m water channel & level landings for 双岛青石桥 (0, -3.0)
  b.fillRect(15, 21, 24, 22, 'water');
  b.fillRect(19, 19, 20, 20, 'paving');
  b.fillRect(19, 23, 20, 24, 'paving');
  // Open water channel & landings for 柳荫石桥 (-11.6, -5.0)
  b.fillRect(17, 13, 19, 15, 'water');
  b.fillRect(18, 11, 19, 12, 'paving');
  b.fillRect(17, 16, 19, 16, 'paving');
  // Square dressed-stone islet for 荷风四面亭 (5.0, 1.8) & open water beneath 荷塘曲桥 (8.55, 4.0)
  b.fillRect(22, 24, 23, 25, 'paving');
  b.fillRect(23, 26, 25, 28, 'water');
  // Mirror reflection lane in front of 双岛青石桥 + solid abutments for 小飞虹
  b.fillRect(21, 19, 24, 23, 'water');
  b.fillRect(26, 19, 28, 19, 'paving');
  b.fillRect(26, 12, 29, 13, 'paving');

  // Perimeter whitewashed Suzhou cloud walls with South Moon Gate 拙政佳境
  b.addPerimeterWalls({
    moonGateOn: 'south',
    moonGatePlaque: '拙政佳境',
    latticePattern: 'ice_crack',
    useCloudWalls: true,
  });

  // -------------------------------------------------------------------------
  // 2A. CENTRAL GARDEN (中花园) Core Signature Halls, Pavilions, Tower & Boat
  // -------------------------------------------------------------------------
  b.add('hall_main', 0.4, 13.2, {
    name: '远香堂',
    plaqueText: '远香堂',
    coupletUpper: '四壁荷花三面柳',
    coupletLower: '半潭秋水一房山',
    rotation: 180,
    scale: 1.18,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    architecturalNote: '中园核心四面厅，面北临池赏十里荷风，取周敦颐「香远益清」之意。',
  });
  b.add('study', -11.8, 15.6, {
    name: '倚玉轩',
    plaqueText: '倚玉轩',
    rotation: 165,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '背倚修竹、面临小飞虹水湾之清雅书轩，取杜甫「名园依绿水，野竹上青霄」之意。',
  });
  b.add('study', -8.8, 22.8, {
    name: '玉兰堂',
    plaqueText: '玉兰堂',
    rotation: 180,
    scale: 0.96,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    latticePattern: 'rhombus',
    architecturalNote: '中园西南幽静庭院书堂，院植百年白玉兰，花开如雪、清芬满庭，昔为文徵明作画之处。',
  });
  b.add('study', 16.4, 19.6, {
    name: '海棠春坞',
    plaqueText: '海棠春坞',
    rotation: -48,
    scale: 0.9,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'begonia',
    architecturalNote: '枇杷园清幽小院书斋，花街海棠铺地，透过圆洞月门框收中园山水。',
  });
  b.add('study', 0.2, -16.8, {
    name: '听雨轩',
    plaqueText: '听雨轩',
    rotation: 0,
    scale: 0.96,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    latticePattern: 'ice_crack',
    architecturalNote: '中园北岸轩馆，背倚云墙翠竹、前临双岛清波，收束全园南北主轴天际线。',
  });
  b.add('waterside_lounge', 8.2, -14.8, {
    name: '松风水阁',
    plaqueText: '松风水阁',
    rotation: 0,
    scale: 0.94,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '又名「听松风处」，坐北朝南半架北池碧波，古松环翠，风过松涛入耳清凉。',
  });
  b.add('pavilion_hex', 5.0, 1.8, {
    name: '荷风四面亭',
    plaqueText: '荷风四面',
    rotation: -145,
    scale: 0.96,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '四面环荷临水之朱栏六角亭，飞檐轻举、垂柳掩映，尽览盛夏十里荷风。',
  });
  b.add('pavilion_square', -6.8, -3.8, {
    name: '雪香云蔚亭',
    plaqueText: '雪香云蔚',
    rotation: 12,
    scale: 1.05,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '立于西岛之巅，遍植老梅，冬雪暗香，统领中园山水构图。',
  });
  b.add('pavilion_hex', 6.8, -3.2, {
    name: '待霜亭',
    plaqueText: '待霜亭',
    rotation: -18,
    scale: 1.02,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '东岛制高点，周边广植桔树红枫，呼应秋霜丹霞之景。',
  });
  b.add('corridor_water', -8.0, 7.5, {
    name: '小飞虹',
    plaqueText: '小飞虹',
    rotation: 8,
    scale: 1.08,
    roofStyle: 'juanpeng',
    timberFinish: 'vermilion',
    architecturalNote: '苏州园林中独一无二的朱栏水廊桥，两端锚定青石水埠，飞拱红影落波如长虹卧水。',
  });
  b.add('stone_boat', -15.6, -0.4, {
    name: '香洲',
    plaqueText: '香洲',
    rotation: 12,
    scale: 1.1,
    timberFinish: 'nanmu',
    architecturalNote: '两层石舫造型优美，前敞亭、中花厅、后澄观楼，船尾泊岸、船首探入碧波湾畔。',
  });
  b.add('tower', -15.6, -14.4, {
    name: '见山楼',
    plaqueText: '见山楼',
    rotation: 28,
    scale: 1.08,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '三面临水之双层重檐楼阁，二层平座挑廊，登楼遥望北寺塔与江南山色。',
  });
  b.add('pavilion_fan', -16.4, -7.2, {
    name: '与谁同坐轩',
    plaqueText: '与谁同坐',
    rotation: 74,
    scale: 1.0,
    roofStyle: 'juanpeng',
    architecturalNote: '经典折扇造型水轩，背面粉墙开扇形空窗，取苏轼「与谁同坐？明月清风我」。',
  });
  b.add('pavilion_hex', 14.4, 9.0, {
    name: '梧竹幽居亭',
    plaqueText: '梧竹幽居',
    rotation: -45,
    scale: 1.04,
    architecturalNote: '四面白墙开满月洞门，背倚翠竹梧桐，框景四方佳色，衔接中东二园。',
  });

  // -------------------------------------------------------------------------
  // 2B. EAST GARDEN (东花园 · 归田园居): 兰雪堂, 缀云峰, 涵青亭, 秫香馆, 天泉亭, 芙蓉榭
  // -------------------------------------------------------------------------
  b.add('hall_main', 24.2, 24.4, {
    name: '兰雪堂',
    plaqueText: '兰雪堂',
    rotation: 180,
    scale: 1.02,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '东园归田园居入口大厅，取李白「独立天地间，清风洒兰雪」诗意，北对缀云孤峰。',
  });
  b.add('rock_taihu_peak', 24.2, 16.6, {
    name: '缀云峰',
    label: '缀云峰',
    scale: 1.32,
    rockeryType: '太湖石',
    architecturalNote: '东园兰雪堂前高逾六米之太湖石奇峰，如云霓缀天，为归田园居障景门面。',
  });
  b.add('pavilion_square', 26.8, 9.2, {
    name: '涵青亭',
    plaqueText: '涵青亭',
    rotation: -115,
    scale: 0.96,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '东园池南高阜飞檐方亭，翘角高挑如凤凰展翅，尽揽绿水碧草涵青之美。',
  });
  b.add('hall_mandarin', 27.6, -4.2, {
    name: '秫香馆',
    plaqueText: '秫香馆',
    rotation: -90,
    scale: 1.02,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    architecturalNote: '东园体量最宏大的敞轩花厅，落地长窗临池面西，昔可闻墙外稻秫飘香。',
  });
  b.add('pavilion_hex', 25.2, -22.2, {
    name: '天泉亭',
    plaqueText: '天泉亭',
    rotation: -20,
    scale: 0.98,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '东园北部草坪重檐八角意象古亭，亭旁凿元代天泉古井，开朗疏阔。',
  });
  b.add('waterside_lounge', 17.2, -16.8, {
    name: '芙蓉榭',
    plaqueText: '芙蓉榭',
    coupletUpper: '爽借清风明借月',
    coupletLower: '动观流水静观山',
    rotation: -12,
    scale: 1.04,
    architecturalNote: '东园北畔临水花榭，后半坐岸、前半石柱架于碧池之上，夏赏芙蓉秋听雨。',
  });

  // -------------------------------------------------------------------------
  // 2C. WEST GARDEN (西花园 · 补园): 卅六鸳鸯馆(蓝玻璃), 留听阁, 倒影楼, 浮翠阁, 塔影亭, 笠亭, 宜两亭
  // -------------------------------------------------------------------------
  b.add('hall_mandarin', -25.6, 16.4, {
    name: '卅六鸳鸯馆',
    plaqueText: '卅六鸳鸯馆',
    rotation: 180,
    scale: 1.0,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    visualVariant: 'blue_glass_mandarin',
    architecturalNote: '西园主体鸳鸯厅，南为十八曼陀罗花馆、北为卅六鸳鸯馆，蓝玻璃花窗绚丽夺目、声学绝佳。',
  });
  b.add('study', -18.0, 7.6, {
    name: '留听阁',
    plaqueText: '留听阁',
    rotation: 78,
    scale: 0.92,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    latticePattern: 'begonia',
    architecturalNote: '西园临池书阁，推窗直望香洲画舫与残荷碧波，取李商隐「留得枯荷听雨声」。',
  });
  b.add('pavilion_hex', -28.4, -1.6, {
    name: '笠亭',
    plaqueText: '笠亭',
    rotation: 85,
    scale: 0.92,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '西园西岸山阜之上形如竹笠的六角高亭，俯瞰补园曲池与波形水廊。',
  });
  b.add('pavilion_hex', -27.8, 25.4, {
    name: '宜两亭',
    plaqueText: '宜两亭',
    rotation: 135,
    scale: 0.94,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '西园西南高台重亭，居高可兼赏中、西两园佳色，故名「宜两」。',
  });
  b.add('tower', -26.6, -14.2, {
    name: '倒影楼',
    plaqueText: '倒影楼',
    rotation: 24,
    scale: 0.98,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '西园西北临池二层名楼，下为拜文揖沈之斋，整栋飞檐清晰倒映西池碧波。',
  });
  b.add('tower', -26.8, -24.2, {
    name: '浮翠阁',
    plaqueText: '浮翠阁',
    rotation: 18,
    scale: 0.94,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '西园西北高阜八角意象重阁，苍松翠柏环绕如浮碧浪之上。',
  });
  b.add('pavilion_hex', -16.8, -25.6, {
    name: '塔影亭',
    plaqueText: '塔影亭',
    rotation: 14,
    scale: 0.94,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '西园北端八角形临水古亭，亭影与远借之北寺塔影落波相映成趣。',
  });

  // -------------------------------------------------------------------------
  // 3. Precision-Grounded Bridges, 波形廊, East/North Corridors & 枇杷园 Walls
  // -------------------------------------------------------------------------
  b.add('bridge_arch', 0.0, -3.0, { name: '双岛青石桥', rotation: 0, scale: 1.04 });
  b.add('bridge_zigzag', 8.55, 4.0, { name: '荷塘曲桥', rotation: -22, scale: 1.05 });
  b.add('bridge_arch', -11.6, -5.0, { name: '柳荫石桥', rotation: 4, scale: 0.96 });

  // Enclosed 枇杷园 Diagonal Wall + Perpendicular Framing Moon Gate 海棠春坞月门
  b.add('gate_moon', 11.2, 14.8, {
    name: '海棠春坞月门',
    plaqueText: '海棠春坞',
    rotation: 38,
    scale: 1.05,
    architecturalNote: '枇杷园满月圆洞门，步入即框见远香堂飞檐、荷风四面亭与双岛山水。',
  });
  b.add('wall_lattice', 7.54, 17.66, {
    name: '枇杷园南花窗墙',
    rotation: 38,
    scale: 1.02,
    latticePattern: 'begonia',
  });
  b.add('wall_lattice', 14.55, 12.18, {
    name: '枇杷园北花窗墙',
    rotation: 38,
    scale: 0.85,
    latticePattern: 'ice_crack',
  });

  // Central-West Dividing 波形廊 (iconic undulating water-dividing corridor between Central & West Gardens!)
  b.add('corridor_straight', -19.8, 2.2, { name: '波形廊南段', rotation: 90, scale: 1.04 });
  b.add('corridor_straight', -19.8, -2.8, { name: '波形廊中段', rotation: 90, scale: 1.04 });
  b.add('corridor_straight', -19.8, -7.8, { name: '波形廊北段', rotation: 90, scale: 1.04 });
  b.add('corridor_corner', -19.8, -13.0, { name: '波形廊北折角', rotation: 0, scale: 1.0 });

  // Central-East Dividing Promenade Corridor (梧竹幽居亭 -> 东园游廊 -> 芙蓉榭)
  b.add('corridor_straight', 16.6, 2.8, { name: '东园水廊南段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', 16.6, -2.2, { name: '东园水廊中段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', 16.6, -7.2, { name: '东园水廊北段', rotation: 90, scale: 1.02 });
  b.add('gate_moon', 18.6, 15.2, { name: '归田园居月门', plaqueText: '归田园居', rotation: 90, scale: 1.0 });

  // Connected North Bank Gallery flanking 听雨轩
  b.add('corridor_straight', -5.2, -17.6, { name: '北岸西游廊', rotation: 0, scale: 1.0 });
  b.add('corridor_straight', 5.4, -18.2, { name: '北岸东游廊', rotation: 0, scale: 0.94 });

  // -------------------------------------------------------------------------
  // 4. Layered Rockeries (黄石与太湖石相间) Across All Three Wings
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -5.8, -7.0, { name: '西岛黄石山', scale: 1.02 });
  b.add('rock_taihu_peak', 5.8, 13.8, { name: '远香堂太湖石峰', scale: 1.1 });
  b.add('rock_taihu_peak', -14.2, 13.0, { name: '倚玉轩湖石峰', scale: 0.94 });
  b.add('rock_taihu_peak', 11.4, 21.8, { name: '枇杷园湖石峰', scale: 0.98 });
  b.add('rock_taihu_peak', -8.8, -14.5, { name: '北岸太湖石峰', scale: 1.05 });
  b.add('rock_scatter', 8.2, -5.8, { name: '东岛驳岸湖石', scale: 1.05 });
  b.add('rock_scatter', -2.1, 10.2, { name: '池岸叠石', scale: 0.9 });
  b.add('rock_yellow_hill', -22.2, 22.8, { name: '西园黄石叠山', scale: 0.98 });
  b.add('rock_taihu_peak', 28.4, 18.6, { name: '东园配峰', scale: 0.96 });

  // -------------------------------------------------------------------------
  // 5. Four-Season Flora, Lotus Beds & Shorelines Across East / Central / West
  // -------------------------------------------------------------------------
  // Central, East & West Pond Lotus Clusters (clear of arch-bridge reflection lanes!)
  b.add('lotus_pond', -2.8, 5.4, { scale: 1.32 });
  b.add('lotus_pond', 2.4, 5.2, { scale: 1.32 });
  b.add('lotus_pond', -3.6, 2.2, { scale: 1.22 });
  b.add('lotus_pond', 2.8, 2.4, { scale: 1.22 });
  b.add('lotus_pond', 6.2, 6.8, { name: '海棠坞荷影', scale: 1.14 });
  b.add('lotus_pond', 11.2, -5.8, { scale: 1.2 });
  b.add('lotus_pond', -11.4, 4.4, { scale: 1.16 });
  b.add('lotus_pond', 21.6, -2.2, { scale: 1.26 });
  b.add('lotus_pond', 20.6, -9.8, { scale: 1.2 });
  b.add('lotus_pond', -23.6, 5.4, { scale: 1.2 });
  b.add('lotus_pond', -23.8, -1.6, { scale: 1.18 });

  // Shoreline weeping willows (zero sightline blocking across VP1–VP8!)
  b.add('tree_willow', -10.2, -13.0, { name: '见山东岸垂柳', scale: 1.22 });
  b.add('tree_willow', 9.6, -0.8, { name: '东岛临水垂柳', scale: 1.22 });
  b.add('tree_willow', -6.6, -12.8, { name: '北池西柳岸', scale: 1.2 });
  b.add('tree_willow', 4.6, -12.8, { name: '北池东柳岸', scale: 1.18 });
  b.add('tree_willow', 21.0, -21.2, { name: '东园池柳', scale: 1.16 });
  b.add('tree_willow', 26.2, -13.8, { name: '天泉岸柳', scale: 1.2 });
  b.add('tree_willow', -21.2, -11.8, { name: '倒影池柳', scale: 1.18 });

  // Specimen four-season trees anchored to authentic named zones
  b.add('tree_plum', -4.8, -1.6, { name: '雪香古梅', scale: 0.96 });
  b.add('tree_plum', 10.2, 9.8, { name: '海棠坞垂丝海棠', scale: 1.14 });
  b.add('tree_plum', 19.6, 22.8, { name: '海棠春坞花木', scale: 1.08 });
  b.add('tree_plum', 28.4, 24.6, { name: '兰雪古梅', scale: 1.12 });
  b.add('tree_maple', 6.0, 11.4, { name: '远香霜枫', scale: 1.12 });
  b.add('tree_maple', 10.0, -3.4, { name: '东岛霜枫', scale: 1.18 });
  b.add('tree_maple', 28.8, 3.4, { name: '秫香红枫', scale: 1.18 });
  b.add('tree_maple', -29.0, 9.6, { name: '西园红枫', scale: 1.16 });
  b.add('tree_maple', -29.2, -18.8, { name: '倒影霜枫', scale: 1.16 });
  b.add('tree_pine', -17.4, -11.2, { name: '见山古松', scale: 1.22 });
  b.add('tree_pine', 11.8, -18.8, { name: '松风古松', scale: 1.24 });
  b.add('tree_pine', 6.4, -19.2, { name: '听松古柏', scale: 1.18 });
  b.add('tree_pine', 29.2, -21.4, { name: '天泉古松', scale: 1.22 });
  b.add('tree_pine', -22.2, -26.8, { name: '浮翠苍松', scale: 1.22 });
  b.add('tree_magnolia', -5.4, 21.8, { name: '玉兰堂白玉兰', scale: 1.18 });
  b.add('tree_magnolia', -12.6, 22.6, { name: '玉堂古玉兰', scale: 1.15 });
  b.add('tree_osmanthus', 4.8, 19.8, { name: '金秋丹桂', scale: 1.16 });
  b.add('tree_osmanthus', 29.0, -10.4, { name: '秫香丹桂', scale: 1.16 });
  b.add('tree_osmanthus', -20.0, 17.6, { name: '鸳鸯馆金桂', scale: 1.14 });

  // Bamboo groves & banana accents framing perimeter walls & courts
  b.add('bamboo_grove', 15.6, 12.2, { name: '梧竹修篁', scale: 1.18 });
  b.add('bamboo_grove', 29.4, 14.8, { scale: 1.18 });
  b.add('bamboo_grove', 29.6, 28.4, { scale: 1.18 });
  b.add('bamboo_grove', 29.4, -28.2, { scale: 1.18 });
  b.add('bamboo_grove', -29.4, 29.0, { scale: 1.18 });
  b.add('bamboo_grove', -29.6, -28.6, { scale: 1.18 });
  b.add('bamboo_grove', -29.2, 4.4, { name: '笠亭修竹', scale: 1.16 });
  b.add('bamboo_grove', -10.4, -27.8, { scale: 1.18 });
  b.add('bamboo_grove', 4.6, -28.4, { scale: 1.18 });
  b.add('bamboo_grove', 15.8, -28.2, { scale: 1.18 });
  b.add('plant_banana', 4.0, 16.4, { name: '远香芭蕉', scale: 1.08 });
  b.add('plant_banana', -14.6, 15.2, { name: '倚玉芭蕉', scale: 1.04 });
  b.add('plant_banana', 20.6, 26.8, { name: '兰雪芭蕉', scale: 1.06 });

  // Stone lanterns & scholar stone tables grounding courtyards and bridge landings
  b.add('lantern_stone', -3.6, 10.4, { scale: 1.0 });
  b.add('lantern_stone', 3.8, 10.2, { scale: 1.0 });
  b.add('lantern_stone', -12.6, 9.2, { scale: 0.98 });
  b.add('lantern_stone', -12.6, -12.6, { scale: 1.0 });
  b.add('lantern_stone', -2.2, -14.8, { scale: 0.96 });
  b.add('lantern_stone', 14.4, 15.6, { scale: 0.98 });
  b.add('lantern_stone', 21.8, 18.8, { scale: 0.98 });
  b.add('lantern_stone', -21.8, 13.4, { scale: 0.98 });
  b.add('lantern_stone', -2.8, 28.4, { scale: 1.0 });
  b.add('lantern_stone', 2.8, 28.4, { scale: 1.0 });
  b.add('stone_table', 15.8, 17.6, { scale: 1.0 });
  b.add('stone_table', 24.4, 12.6, { scale: 0.98 });
  b.add('stone_table', -25.4, 20.8, { scale: 0.98 });

  // -------------------------------------------------------------------------
  // 6. Tripartite Walkable Tour Circuit & Connecting Garden Paths
  // -------------------------------------------------------------------------
  b.tourPath = [
    [0.0, 29.0], [0.4, 16.8], [-8.8, 20.0], [-6.2, 13.8], [-8.0, 7.5], [-14.0, 8.8],
    [-19.8, 2.2], [-25.6, 13.4], [-28.0, 22.0], [-28.0, -1.6], [-26.6, -11.4],
    [-26.8, -21.0], [-16.8, -23.0], [-15.6, -14.4], [-11.6, -5.0], [-6.8, -3.8],
    [0.0, -3.0], [6.8, -3.2], [5.0, 1.8], [8.55, 4.0], [14.4, 9.0],
    [18.6, 15.2], [24.2, 21.0], [26.8, 9.2], [26.6, -4.2], [25.2, -20.0],
    [17.2, -17.6], [8.2, -16.8], [0.2, -16.8], [13.4, 18.3], [11.2, 14.8],
  ];
  b.paintPath(
    [[0.0, 29.8], [0.4, 16.8], [-8.8, 20.2], [-11.8, 15.6], [-15.0, 10.0], [-13.0, 8.2]],
    'path',
    0.95,
  );
  b.paintPath([[-3.0, -3.0], [-4.2, -3.2]], 'path', 0.75);
  b.paintPath([[3.0, -3.0], [4.2, -3.0]], 'path', 0.75);
  b.paintPath(
    [[0.4, 16.8], [7.2, 17.0], [11.2, 14.8], [16.4, 18.0], [18.6, 15.2], [24.2, 20.8], [26.8, 12.2]],
    'path',
    0.95,
  );
  b.paintPath(
    [[11.8, 6.2], [14.4, 9.0], [16.6, 2.8], [16.6, -16.8], [8.2, -17.6], [0.2, -17.6], [-14.0, -14.4], [-19.8, -13.0], [-19.8, 7.6]],
    'path',
    0.95,
  );
  b.paintPath(
    [[26.8, 9.2], [27.4, -4.2], [27.4, -17.6], [25.2, -22.2], [17.2, -18.2]],
    'path',
    0.95,
  );
  b.paintPath(
    [[-19.8, 13.8], [-25.6, 13.8], [-27.8, 22.8], [-28.4, -1.6], [-26.6, -14.2], [-26.8, -24.2], [-16.8, -25.6], [-15.6, -17.0]],
    'path',
    0.95,
  );

  // -------------------------------------------------------------------------
  // 7. Classical Sightlines & 8 Curated Gold-Standard Viewpoints (Central + East + West)
  // -------------------------------------------------------------------------
  b.addSightline('远香堂望双岛', '对景', [0.2, 2.2, 10.6], [0.0, 2.4, -3.0], '远香堂北阶直对双岛青石拱桥、雪香云蔚亭与待霜亭，远接北岸听雨轩与松风水阁。');
  b.addSightline('海棠春坞框景', '框景', [13.07, 1.68, 17.62], [5.4, 2.02, 7.4], '透过满月洞门正中圆框裁剪荷风四面亭、远香堂飞檐、红枫海棠与碧池荷影。');
  b.addSightline('小飞虹水廊借景', '夹景', [-6.4, 2.05, 14.2], [-15.6, 4.8, -14.4], '跨水朱栏三间廊桥引视线直抵香洲画舫与北岸见山楼，水天一色。');
  b.addSightline('西池借北寺塔', '借景', [-7.0, 2.45, 5.3], [-16.6, 2.5, -2.4], '西池水面平远展开，香洲石舫、与谁同坐轩、柳荫石桥与见山楼递进排布，远借西侧北寺塔入画。');
  b.addSightline('东园秫香兰雪轴', '对景', [21.2, 2.35, 11.4], [25.6, 2.2, -5.8], '自东园芳草坪北望涵青亭、秫香馆与天泉亭，展现归田园居开朗疏阔气象。');
  b.addSightline('西园鸳鸯蓝窗倒影', '对景', [-22.4, 2.3, -6.2], [-25.6, 2.35, 15.8], '隔西池碧波南望卅六鸳鸯馆蓝玻璃彩窗、笠亭与宜两亭。');

  b.addViewpoint({
    name: '远香堂临池赏荷',
    subtitle: '中园南北主轴 · 对景佳位',
    description: '立于远香堂北阶青石驳岸，荷叶田田间双岛青石拱桥圆拱映波，荷风四面亭、雪香云蔚亭、待霜亭与北岸听雨轩、松风水阁层叠入画。',
    poeticQuote: '香远益清，亭亭净植',
    cameraPos: [0.2, 2.25, 8.8],
    lookAt: [0.2, 1.85, -3.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '小飞虹朱廊凌波',
    subtitle: '水廊观景 · 倒影成虹',
    description: '立于远香堂西侧花街水岸，斜望朱红小飞虹三间拱桥廊稳跨碧波两岸，朱栏花格倒映明镜池水，背后香洲画舫与见山楼相映成趣。',
    poeticQuote: '一水横陈朱栏影，双亭对峙碧波心',
    cameraPos: [-6.4, 2.05, 14.2],
    lookAt: [-8.4, 1.72, 6.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '双岛青石拱桥近观',
    subtitle: '香山帮单孔石拱 · 满月映波',
    description: '立于北岸临水低角度南望双岛青石单孔拱桥，券石龙门石与莲花望柱雕工精微，半圆石拱与翠水倒影合成满月，左右簇拥待霜亭、雪香云蔚亭，远对远香堂与荷风四面亭。',
    poeticQuote: '水心明月半圆拱，柳岸清风两翠微',
    cameraPos: [0.0, 1.68, -12.6],
    lookAt: [0.0, 1.55, -3.0],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '香洲画舫与见山楼',
    subtitle: '中园西岸长卷 · 远借北寺塔',
    description: '自西池清波斜望香洲两层石舫探水泊岸，折扇形与谁同坐轩、柳荫石桥与二层挑廊见山楼依岸错落，远借姑苏城西千年北寺塔影。',
    poeticQuote: '悠然见南山，不系江南一画舫',
    cameraPos: [-7.0, 2.45, 5.3],
    lookAt: [-16.6, 2.5, -2.4],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '海棠春坞月门框景',
    subtitle: '经典圆洞框景视角',
    description: '立于枇杷园海棠春坞石庭，正对满月洞门圆框收摄远香堂、荷风四面亭、梧竹幽居亭与四季枫梅荷影画卷。',
    poeticQuote: '门掩春光一轮月，窗含秋水半池云',
    cameraPos: [13.07, 1.68, 17.62],
    lookAt: [5.4, 2.02, 7.4],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '见山楼鸟瞰三园',
    subtitle: '西北高处俯览东中西三园全景',
    description: '自西北高空纵览拙政园东、中、西三园完整布局：中园广水双岛、东园芳草秫香、西园曲池波形廊一脉相承。',
    poeticQuote: '采菊东篱下，悠然见南山',
    cameraPos: [-25.5, 18.5, -24.5],
    lookAt: [1.5, 1.2, 2.0],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '东园秫香兰雪',
    subtitle: '归田园居 · 疏朗草坪与东池盛景',
    description: '立于东园芳草坪北望，涵青亭飞檐如翼、秫香馆敞轩临水、天泉亭高踞北阜、芙蓉榭凌波映翠，身后缀云峰与兰雪堂相依成趣。',
    poeticQuote: '独立天地间，清风洒兰雪',
    cameraPos: [21.8, 2.35, 11.4],
    lookAt: [25.6, 2.2, -5.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '西园鸳鸯倒影',
    subtitle: '补园蓝玻璃彩窗 · 波形水廊',
    description: '立于倒影楼前西池北岸南望，卅六鸳鸯馆蓝色花玻璃窗棂倒映碧波，左傍蜿蜒波形廊与留听阁，右衬笠亭山阜与宜两高亭。',
    poeticQuote: '留得枯荷听雨声，清波倒影映重楼',
    cameraPos: [-22.4, 2.3, -6.2],
    lookAt: [-25.6, 2.35, 15.8],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 2. 留园 (Lingering Garden) — 四区完整扩建 (57m×57m) · 五峰仙馆楠木厅 + 冠云峰 + 小蓬莱 + 濠濮亭 + 又一村 (16/16 官方景点) */
function buildLiuyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('ly', 38, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Expanded Four-Zone Water, Mound & Courtyard Layout (38x38, world [-28.5,+28.5])
  //    Central Pond preserved 1:1; +4.5m expansion margin unlocks 西北「又一村」田园与东区「石林小院·揖峰轩」
  // -------------------------------------------------------------------------
  // Central pond (涵碧池) + East Guanyun reflection pool (浣云沼)
  b.paintEllipseWorld(-3.8, -0.8, 8.6, 7.6, 'water', 0.1, 2.1);
  b.paintEllipseWorld(12.2, -0.4, 3.6, 2.5, 'water', 0.08, 4.4);

  // Western hills for 闻木樨香轩 & 又一村·舒啸亭 + north mossy shore for 可亭 & 又一村田园
  b.paintEllipseWorld(-15.2, -4.8, 4.4, 6.2, 'mound', 0.12, 1.7);
  b.paintEllipseWorld(-23.2, -9.8, 3.6, 4.4, 'mound', 0.1, 3.8);
  b.paintEllipseWorld(-3.5, -13.2, 8.6, 4.2, 'moss', 0.08, 3.2);
  b.paintEllipseWorld(-21.6, -21.2, 5.4, 4.8, 'ground', 0.08, 2.5);

  // Crisp dressed-stone shores grounding bridges, islets & waterside piers (exact +3 shift from 32x32)
  b.fillRect(23, 14, 27, 20, 'paving'); // South quay in front of 涵碧山房 & 明瑟楼
  b.fillRect(19, 10, 21, 13, 'paving'); // West shore terrace for 涵碧曲桥 west landing
  b.fillRect(21, 11, 22, 12, 'paving'); // Southwest waterside terrace for 濠濮亭 (-10.8, 3.6)
  b.fillRect(20, 14, 22, 16, 'water'); // Open emerald water beneath 涵碧曲桥 (-6.0, 4.4)
  // Refined compact islet for 小蓬莱 (1.4, -0.1 => c=19..20, r=18..19) inside central pond
  b.fillRect(18, 19, 19, 20, 'paving');
  // Open water under 清风池馆 front piers (4.05, -3.8 => c=21, r=16) & dry paving for rear
  b.fillRect(15, 20, 18, 21, 'water');
  b.fillRect(14, 23, 19, 24, 'paving');
  // Perimeter promenades & four-zone secondary courts
  b.fillRect(2, 2, 9, 35, 'ground');
  b.fillRect(5, 24, 10, 32, 'paving'); // 冠云楼 north court
  b.fillRect(6, 6, 10, 11, 'paving'); // 远翠阁 NW court
  b.fillRect(3, 3, 6, 7, 'paving'); // 又一村 rural terrace
  b.fillRect(10, 5, 29, 7, 'paving'); // West promenade gallery
  b.fillRect(26, 4, 34, 34, 'paving'); // South entrance, 五峰仙馆 & 揖峰轩 court
  b.fillRect(15, 31, 28, 35, 'paving'); // 石林小院 & 揖峰轩 eastern court
  b.paintEllipseWorld(12.2, -5.6, 2.6, 2.0, 'paving', 0.04, 0.5); // 冠云峰 dry plinth

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '吴下名园', latticePattern: 'begonia', useCloudWalls: true });

  // -------------------------------------------------------------------------
  // 2. Signature Halls, Towers, Pavilions & All Four Official Zones (16/16)
  // -------------------------------------------------------------------------
  b.add('hall_main', -3.2, 10.6, {
    name: '涵碧山房',
    plaqueText: '涵碧山房',
    coupletUpper: '竹色溪声澄怀观道',
    coupletLower: '松风鹤影静坐参禅',
    rotation: 180,
    scale: 1.12,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '中园核心主厅，面池荷风清雅，与明瑟楼连成一体，尽收全池山光水色。',
  });
  b.add('tower', -12.8, 10.4, {
    name: '明瑟楼',
    plaqueText: '明瑟楼',
    rotation: 165,
    scale: 0.96,
    architecturalNote: '紧邻涵碧山房，二层明窗如画舫，取郦道元《水经注》「目对鱼鸟，水木明瑟」。',
  });
  b.add('pavilion_square', -10.8, 3.6, {
    name: '濠濮亭',
    plaqueText: '濠濮亭',
    rotation: 72,
    scale: 0.88,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '中池西南畔水岸方亭，取《世说新语》「濠濮间想」，观鱼临波意境悠然。',
  });
  b.add('pavilion_hex', 1.4, -0.1, {
    name: '小蓬莱',
    plaqueText: '小蓬莱',
    rotation: -20,
    scale: 0.84,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '涵碧池中叠石小岛与临水藤亭，宛若海中蓬莱仙岛，丰富中园水面纵深层次。',
  });
  b.add('study', -15.2, -4.8, {
    name: '闻木樨香轩',
    plaqueText: '闻木樨香',
    yOffset: 0.9,
    rotation: 85,
    scale: 1.0,
    roofStyle: 'juanpeng',
    architecturalNote: '立于西山高阜，轩前满植丹桂，仲秋清风送香满池。',
  });
  b.add('pavilion_hex', -3.5, -12.0, {
    name: '可亭',
    plaqueText: '可亭',
    yOffset: 0.58,
    rotation: 0,
    scale: 1.0,
    architecturalNote: '六角攒尖小亭踞北岸山石，亭影落水，为留园中池北端高潮。',
  });
  b.add('waterside_lounge', 5.4, -3.8, {
    name: '清风池馆',
    plaqueText: '清风池馆',
    rotation: -90,
    scale: 1.0,
    architecturalNote: '东岸临水花榭，后半坐岸、前半石柱探水，西向纳涵碧池清风与落日余晖。',
  });

  // North-West Pastoral Zone (北西园区: 远翠阁, 又一村, 舒啸亭) & SW 曲溪楼
  b.add('tower', -15.6, -16.8, {
    name: '远翠阁',
    plaqueText: '远翠阁',
    rotation: 28,
    scale: 0.94,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '西北重楼，凭栏可远眺虎丘塔影与西园田园山林。',
  });
  b.add('study', -21.8, -22.2, {
    name: '又一村',
    plaqueText: '又一村',
    rotation: 36,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '留园北西田园风景区，取陆游「柳暗花明又一村」诗境，桃梅修竹间别有山林野趣。',
  });
  b.add('pavilion_hex', -23.2, -9.8, {
    name: '舒啸亭',
    plaqueText: '舒啸亭',
    yOffset: 1.05,
    rotation: 75,
    scale: 0.92,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '西山枫林高阜小亭，取陶渊明「登东皋以舒啸」，俯览西园红枫与田园佳色。',
  });
  b.add('study', -17.6, 17.6, {
    name: '曲溪楼',
    plaqueText: '曲溪楼',
    rotation: 90,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '入园长廊尽头西轩，衔接古木交柯与明瑟楼，演绎留园曲折入胜之空间序曲。',
  });

  // East Courtyard — 冠云峰, 冠云楼, 冠云亭, 林泉耆硕之馆, 五峰仙馆(楠木厅), 揖峰轩 & 石林小院
  b.add('rock_taihu_peak', 12.2, -5.6, {
    name: '冠云峰',
    label: '冠云峰',
    scale: 1.32,
    rockeryType: '太湖石',
    architecturalNote: '高6.5米宋代花石纲遗物，江南园林太湖石孤峰之冠，尽显瘦皱漏透四绝。',
  });
  b.add('tower', 12.2, -16.2, {
    name: '冠云楼',
    plaqueText: '冠云楼',
    rotation: 0,
    scale: 1.04,
    architecturalNote: '正对冠云峰而建，上下两层皆可仰观俯赏孤峰云影。',
  });
  b.add('pavilion_square', 18.2, -5.4, {
    name: '冠云亭',
    plaqueText: '冠云亭',
    rotation: -105,
    scale: 0.92,
  });
  b.add('study', 19.4, 2.4, {
    name: '林泉耆硕之馆',
    plaqueText: '林泉耆硕',
    coupletUpper: '奇石寿太古',
    coupletLower: '清风延百年',
    rotation: -90,
    scale: 0.92,
    roofStyle: 'xieshan',
    timberFinish: 'nanmu',
    architecturalNote: '东园华美鸳鸯花厅，北对冠云孤峰与浣云沼，雕梁画栋尽显吴门盛景。',
  });
  b.add('hall_mandarin', 14.4, 12.6, {
    name: '五峰仙馆',
    plaqueText: '五峰仙馆',
    coupletUpper: '奇石尽含千古秀',
    coupletLower: '桂花香动万山秋',
    rotation: 0,
    scale: 1.0,
    timberFinish: 'nanmu',
    visualVariant: 'nanmu_grand_hall',
    architecturalNote: '苏州园林体量最宏大的金丝楠木厅堂，五开间重轩雕梁，气度雍容冠绝吴中。',
  });
  b.add('study', 24.0, 13.6, {
    name: '揖峰轩',
    plaqueText: '揖峰轩',
    rotation: -90,
    scale: 0.92,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '东园静雅书轩，西面石林小院奇峰，化用米芾「拜石」典故作「揖峰」。',
  });
  b.add('gate_moon', 22.6, 7.6, {
    name: '石林小院月门',
    plaqueText: '石林小院',
    rotation: 0,
    scale: 0.96,
    architecturalNote: '留园东区精巧园中园入口，步入石林小院即见湖石群峰错落如林。',
  });
  b.add('rock_taihu_peak', 20.8, 10.2, {
    name: '石林小院峰石',
    label: '石林小院',
    scale: 0.94,
    rockeryType: '太湖石',
    architecturalNote: '石林小院庭中群峰太湖奇石，与揖峰轩花窗构成经典咫尺石林画景。',
  });

  // -------------------------------------------------------------------------
  // 3. Continuous Connected Corridors, Partition Walls & Precision Bridges
  // -------------------------------------------------------------------------
  b.add('wall_lattice', 7.2, 10.2, { name: '中东花窗南墙', rotation: 90, latticePattern: 'swastika' });
  b.add('wall_lattice', 7.2, 5.2, { name: '中东花窗中墙', rotation: 90, latticePattern: 'ice_crack' });
  b.add('gate_begonia', 7.2, 0.4, {
    name: '留园海棠门',
    plaqueText: '探幽',
    rotation: -90,
    scale: 1.05,
    architecturalNote: '分隔中园水景与东园冠云峰庭院，一步穿门即现冠云孤峰奇观。',
  });
  b.add('wall_lattice', 7.2, -9.8, { name: '中东花窗北墙', rotation: 90, latticePattern: 'begonia' });

  // Continuous South Entrance Gallery (曲溪楼 -> 古木交柯长廊 -> 五峰仙馆庭院)
  b.add('corridor_corner', -13.2, 19.6, { name: '曲溪转廊', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -8.0, 19.6, { name: '古木交柯西廊', rotation: 0, scale: 1.05 });
  b.add('corridor_straight', -3.0, 19.6, { name: '古木交柯中廊', rotation: 0, scale: 1.05 });
  b.add('corridor_straight', 2.0, 19.6, { name: '古木交柯东廊', rotation: 0, scale: 1.05 });
  b.add('corridor_corner', 7.2, 19.6, { name: '东园南转廊', rotation: 180, scale: 1.0 });

  // Continuous West Bank Climbing Gallery (明瑟楼 -> 西岸爬山廊 -> 远翠阁)
  b.add('corridor_corner', -19.2, 9.0, { name: '西岸南转廊', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', -19.2, 3.8, { name: '西岸爬山廊南段', rotation: 90, scale: 1.05 });
  b.add('corridor_straight', -19.2, -1.2, { name: '西岸爬山廊中段', rotation: 90, scale: 1.05 });
  b.add('corridor_straight', -19.2, -6.2, { name: '西岸爬山廊北段', rotation: 90, scale: 1.05 });
  b.add('corridor_corner', -19.2, -11.4, { name: '远翠西折廊', rotation: 0, scale: 1.0 });

  // Continuous East Guanyun Courtyard Corridors framing behind 冠云峰
  b.add('corridor_corner', 6.8, -15.8, { name: '冠云西折廊', rotation: 0, scale: 1.0 });
  b.add('corridor_corner', 18.4, -15.8, { name: '冠云东折廊', rotation: -90, scale: 1.0 });
  b.add('corridor_straight', 18.4, -10.6, { name: '冠云东曲廊', rotation: 90, scale: 1.02 });

  // Precision-grounded Zigzag Bridge 涵碧曲桥 & 浣云汀步
  b.add('bridge_zigzag', -6.0, 4.4, { name: '涵碧曲桥', rotation: -28, scale: 1.0 });
  b.add('stepping_stones', 12.2, 0.2, { name: '浣云汀步', rotation: 0, scale: 0.85 });

  // -------------------------------------------------------------------------
  // 4. Layered Rockeries (Zero Building Overlaps!) & Four-Season Flora
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -8.8, -10.6, { name: '中园叠山', scale: 0.96 });
  b.add('rock_scatter', 16.4, -0.8, { name: '瑞云岫云配石', scale: 0.9, rockeryType: '太湖石' });
  b.add('rock_scatter', 3.4, 13.0, { name: '涵碧东庭湖石', scale: 0.9, rockeryType: '太湖石' });
  b.add('rock_scatter', 1.8, -12.6, { name: '北岸驳岸湖石', scale: 0.92, rockeryType: '太湖石' });
  b.add('rock_taihu_peak', -8.2, 15.6, { name: '明瑟庭湖石峰', scale: 0.9, rockeryType: '太湖石' });

  // Lush lotus clusters in open water (clear of 小蓬莱 & 涵碧曲桥)
  b.add('lotus_pond', -4.2, -2.0, { scale: 1.24 });
  b.add('lotus_pond', 0.4, -4.4, { scale: 1.12 });
  b.add('lotus_pond', -0.8, 3.2, { scale: 1.1 });

  // Iconic Guanyun, 又一村 & Four-Season Botanical Framing
  b.add('tree_maple', 9.2, -4.6, { name: '冠云峰西岸红枫', scale: 1.16 });
  b.add('tree_pine', 15.2, -8.2, { name: '冠云东畔苍松', scale: 1.2 });
  b.add('bamboo_grove', 9.6, -8.2, { name: '冠云翠竹', scale: 1.16 });
  b.add('bamboo_grove', 22.8, -8.8, { name: '东亭修竹', scale: 1.2 });
  b.add('tree_osmanthus', -12.6, -0.8, { name: '闻木樨香古桂', scale: 1.18 });
  b.add('tree_osmanthus', -15.6, -9.2, { scale: 1.18 });
  b.add('tree_maple', -22.8, -3.4, { name: '西山红枫林', scale: 1.24 });
  b.add('tree_maple', -14.8, 4.4, { scale: 1.14 });
  b.add('tree_magnolia', 24.4, 19.6, { name: '五峰白玉兰', scale: 1.16 });
  b.add('tree_pine', -0.6, -16.8, { scale: 1.22 });
  b.add('tree_pine', -10.8, -21.8, { name: '远翠古松', scale: 1.2 });
  b.add('tree_willow', 1.0, 5.6, { name: '涵碧岸垂柳', scale: 1.14 });
  b.add('tree_willow', -24.2, -16.2, { name: '又一村垂柳', scale: 1.18 });
  b.add('tree_plum', -17.4, -24.2, { name: '又一村古梅', scale: 1.16 });
  b.add('tree_plum', 23.6, 23.4, { name: '东院古梅', scale: 1.12 });
  b.add('bamboo_grove', 24.8, -23.5, { scale: 1.18 });
  b.add('bamboo_grove', -25.2, -24.2, { name: '又一村修竹', scale: 1.18 });
  b.add('bamboo_grove', -24.8, 22.2, { scale: 1.16 });
  b.add('plant_banana', 18.8, 17.8, { name: '仙馆芭蕉', scale: 1.06 });
  b.add('plant_banana', -16.2, 13.8, { scale: 1.02 });

  // Courtyard stone lanterns & scholar tables
  b.add('lantern_stone', 0.2, 8.2, { scale: 1.0 });
  b.add('lantern_stone', 9.6, -3.2, { scale: 0.95 });
  b.add('lantern_stone', -8.8, 6.2, { scale: 0.95 });
  b.add('lantern_stone', -0.8, -14.8, { scale: 0.95 });
  b.add('lantern_stone', 10.2, 18.2, { scale: 0.96 });
  b.add('lantern_stone', -3.2, 24.4, { scale: 0.96 });
  b.add('lantern_stone', 3.2, 24.4, { scale: 0.96 });
  b.add('stone_table', 16.0, 7.6, { scale: 1.0 });
  b.add('stone_table', -21.0, -17.6, { scale: 0.96 });

  b.tourPath = [
    [0, 24.5], [2.0, 18.2], [-3.2, 14.0], [-3.5, 6.3], [-6.0, 4.4], [-8.5, 2.5],
    [-14.2, -4.5], [-21.6, -9.8], [-21.6, -19.2], [-15.6, -13.2], [-3.5, -12.0], [5.4, -3.8],
    [7.2, 0.4], [12.2, 0.2], [12.2, -11.5], [16.5, 4.0], [22.6, 7.6], [19.4, 13.6], [13.4, 18.5],
  ];
  b.paintPath([[0, 25.5], [0, 18.2], [-3.2, 14.0], [-3.5, 6.3]], 'path', 1.0);
  b.paintPath([[-8.5, 2.5], [-19.2, 3.8], [-19.2, -11.4], [-22.4, -10.8], [-21.8, -20.2], [-15.6, -14.2], [-3.5, -14.2], [6.8, -15.8], [18.4, -15.8], [18.4, -5.4]], 'path', 0.95);
  b.paintPath([[7.2, 0.4], [12.2, 5.5], [22.6, 7.6], [23.6, 13.6], [13.4, 18.2], [7.2, 18.2], [-13.2, 18.2]], 'path', 1.0);

  b.addSightline('涵碧山房对可亭', '对景', [-3.2, 2.2, 8.6], [-3.5, 2.6, -12.0], '中园南北对景主轴，隔池仰望小蓬莱、山石与可亭倒影。');
  b.addSightline('海棠洞门框冠云峰', '框景', [3.6, 1.46, 3.2], [12.2, 2.45, -3.8], '穿越海棠门洞，太湖石冠云峰巍然耸立于花瓣框中。');
  b.addSightline('冠云楼俯仰孤峰', '对景', [12.2, 4.2, -12.8], [12.2, 2.6, -5.6], '冠云峰、浣云沼与冠云楼三者成严格轴线构图。');
  b.addSightline('清风池馆西望木樨轩', '对景', [3.4, 2.2, -3.8], [-15.2, 3.0, -4.8], '自东岸花榭横跨涵碧清池，远眺西山古桂、闻木樨香轩与舒啸亭。');

  b.addViewpoint({
    name: '涵碧山房全景',
    subtitle: '中园理水精华 · 步移景异',
    description: '从涵碧山房池畔北望，可亭、小蓬莱、涵碧曲桥、濠濮亭、清风池馆与闻木樨香轩层次分明。',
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
    cameraPos: [3.6, 1.46, 3.2],
    lookAt: [12.2, 2.45, -3.8],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '冠云峰仰观',
    subtitle: '浣云沼畔太湖名峰 · 远借虎丘塔',
    description: '退立浣云沼东南岸全幅仰赏冠云峰自池畔至云顶的瘦皱漏透全姿，右映冠云亭与曲廊，西北远借虎丘云岩寺塔。',
    poeticQuote: '云根千尺立清秋，瘦皱漏透冠江南',
    cameraPos: [15.0, 2.15, 6.2],
    lookAt: [12.2, 3.65, -5.6],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '清风池馆望中池',
    subtitle: '东岸临水花榭 · 横览西山桂香',
    description: '立于清风池馆临水平台西望，涵碧碧波倒映小蓬莱、明瑟楼、濠濮亭、闻木樨香轩与西北远翠阁。',
    poeticQuote: '目对鱼鸟，水木明瑟',
    cameraPos: [3.2, 2.25, -3.6],
    lookAt: [-11.5, 2.1, -3.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '五峰仙馆楠木大厅',
    subtitle: '东园厅院精华 · 石林小院与揖峰轩',
    description: '立于东院南庭仰观金丝楠木巨构五峰仙馆，东接石林小院太湖群峰与揖峰轩雅室。',
    poeticQuote: '奇石尽含千古秀，桂花香动万山秋',
    cameraPos: [15.6, 2.2, 25.4],
    lookAt: [14.4, 3.35, 12.6],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 3. 网师园 (Master of the Nets Garden) — 东宅万卷堂撷秀楼 + 中园彩霞池 + 西院殿春簃冷泉亭 (13/13 官方景点) */
function buildWangshiyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('wsy', 28, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Wide Mirror Pool 彩霞池 & Precision Shorelines (28x28, world [-21,+21], exact +2 shift from 24x24)
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(0.4, 0.6, 7.6, 6.0, 'water', 0.08, 1.5);
  b.paintEllipseWorld(-5.0, 5.2, 2.2, 1.8, 'water', 0.06, 2.8);

  // Guarantee open water under 竹外一枝轩 front piers & dry paving for rear
  b.fillRect(9, 10, 10, 12, 'water');
  b.fillRect(6, 9, 8, 12, 'paving');
  // Guarantee open water under 濯缨水阁 front piers & dry paving for rear
  b.fillRect(13, 18, 15, 19, 'water');
  b.fillRect(13, 20, 16, 22, 'paving');

  // Precision-grounded channel & shore abutments for 引静桥 (-4.8, 5.8, rot: 28, scale: 0.78)
  b.fillRect(16, 10, 18, 11, 'water');
  b.fillRect(18, 7, 19, 9, 'paving');
  b.fillRect(17, 12, 19, 13, 'paving');

  // Mossy lake-stone bank for 月到风来亭 + 殿春簃 & 冷泉亭 northwest courtyard
  b.paintEllipseWorld(-9.0, 0.2, 2.2, 2.2, 'moss', 0.06, 1.9);
  b.fillRect(3, 3, 9, 9, 'paving');

  b.addPerimeterWalls({ moonGateOn: 'west', moonGatePlaque: '竹外一枝', latticePattern: 'ice_crack', useCloudWalls: true });

  // -------------------------------------------------------------------------
  // 2. Central Waterside Ring + West 殿春簃/冷泉亭 + East 东宅 万卷堂/撷秀楼 (13/13)
  // -------------------------------------------------------------------------
  b.add('hall_main', 0.4, 11.6, {
    name: '小山丛桂轩',
    plaqueText: '小山丛桂',
    coupletUpper: '清风明月本无价',
    coupletLower: '近水遥山皆有情',
    rotation: 180,
    scale: 0.98,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '彩霞池南主厅，前有桂林奇石，紧贴水面而不觉局促。',
  });
  b.add('pavilion_hex', -8.8, 0.2, {
    name: '月到风来亭',
    plaqueText: '月到风来',
    yOffset: 0.42,
    rotation: 90,
    scale: 1.0,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '网师园点睛六角亭，踞池西湖石驳岸高台，亭影全幅倒映彩霞池镜波。',
  });
  b.add('waterside_lounge', 9.2, 1.2, {
    name: '濯缨水阁',
    plaqueText: '濯缨水阁',
    rotation: -90,
    scale: 0.94,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '池东架水花榭，后半坐岸、前半石柱落水，与西岸月到风来亭隔池对景。',
  });
  b.add('study', 2.2, -10.8, {
    name: '看松读画轩',
    plaqueText: '看松读画',
    coupletUpper: '松风煮茗听流水',
    coupletLower: '竹影横窗读古书',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '北岸文人画斋，窗前百年罗汉松苍劲入画。',
  });
  b.add('waterside_lounge', -4.8, -7.8, {
    name: '竹外一枝轩',
    plaqueText: '竹外一枝',
    coupletUpper: '竹外一枝斜映水',
    coupletLower: '梅边三弄静临风',
    rotation: 18,
    scale: 0.9,
    roofStyle: 'juanpeng',
  });
  // Iconic Northwest courtyard 殿春簃 + 冷泉亭 (prototype of NY Met Astor Court!)
  b.add('study', -13.8, -14.8, {
    name: '殿春簃',
    plaqueText: '殿春簃',
    coupletUpper: '冷泉清照春深处',
    coupletLower: '芍药香留小院中',
    rotation: 42,
    scale: 0.9,
    roofStyle: 'yingshan',
    latticePattern: 'ice_crack',
    architecturalNote: '网师园西北庭院书斋，以明代冷泉亭与芍药花台著称，纽约大都会「明轩」即以此为蓝本。',
  });
  b.add('pavilion_square', -16.2, -9.0, {
    name: '冷泉亭',
    plaqueText: '冷泉亭',
    rotation: 38,
    scale: 0.82,
    roofStyle: 'zuanjian',
    timberFinish: 'chestnut',
    architecturalNote: '殿春簃小院涵碧泉畔精巧方亭，古朴清幽，系纽约大都会明轩冷泉亭原构蓝本。',
  });

  // East Residential Axis (东部住宅区: 万卷堂, 撷秀楼) & Secondary Courts (集虚斋, 梯云室, 五峰书屋)
  b.add('hall_main', 15.4, 3.6, {
    name: '万卷堂',
    plaqueText: '万卷堂',
    rotation: 180,
    scale: 0.9,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '网师园东宅中轴正厅，砖雕门楼「藻耀高翔」之后即为清代士大夫待客礼厅万卷堂。',
  });
  b.add('tower', 15.6, -7.2, {
    name: '撷秀楼',
    plaqueText: '撷秀楼',
    rotation: 0,
    scale: 0.92,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '东宅后进二层女厅重楼，坐北朝南统领住宅后院，与前厅万卷堂成严谨礼制纵轴。',
  });
  b.add('study', -12.6, 12.6, {
    name: '梯云室',
    plaqueText: '梯云室',
    rotation: 135,
    scale: 0.86,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '西南角清雅画斋，外接池西曲廊与小山丛桂轩。',
  });
  b.add('study', 14.2, 13.8, {
    name: '集虚斋',
    plaqueText: '集虚斋',
    rotation: -90,
    scale: 0.88,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '东南宅园交界书斋，虚室生白，静赏云岗奇石与彩霞清波。',
  });
  b.add('pavilion_half', 18.6, -15.4, {
    name: '五峰书屋半亭',
    plaqueText: '五峰书屋',
    rotation: -90,
    scale: 0.88,
    architecturalNote: '依东墙而建之雅致半亭，收束射鸭廊与东北花木幽庭。',
  });

  // -------------------------------------------------------------------------
  // 3. Continuous Connected Corridors, Internal Gates & 引静桥
  // -------------------------------------------------------------------------
  b.add('gate_moon', -9.2, -5.6, {
    name: '殿春簃月洞门',
    plaqueText: '涵碧',
    rotation: 35,
    scale: 0.96,
  });
  b.add('wall_lattice', -13.2, -5.6, { rotation: 0, latticePattern: 'begonia', scale: 0.95 });

  // Curved white perforated gallery corridor hugging southwest shore beside 月到风来亭
  b.add('corridor_straight', -10.2, 6.2, { name: '池西白墙曲廊', rotation: 68, scale: 0.96 });
  b.add('wall_lattice', -12.2, 5.8, { name: '西廊漏窗粉墙', rotation: 68, latticePattern: 'ice_crack', scale: 0.96 });
  b.add('corridor_straight', -6.8, 12.6, { name: '南岸桂轩曲廊', rotation: 0, scale: 0.96 });

  // Famous miniature stone arch bridge 引静桥 (BOTH ends grounded on paving, open water beneath!)
  b.add('bridge_arch', -4.8, 5.8, {
    name: '引静桥',
    rotation: 28,
    scale: 0.78,
    architecturalNote: '苏州园林最小巧玲珑的青石拱桥，全长仅两米余，三步可越。',
  });

  // Continuous East & North-East Connected Corridor Chain (集虚斋 -> 濯缨水阁 -> 射鸭廊 -> 东北转廊 -> 看松读画轩)
  b.add('corridor_straight', 10.6, 6.4, { name: '东岸南水廊', rotation: 90, scale: 0.96 });
  b.add('corridor_straight', 10.6, -5.6, { name: '射鸭廊', rotation: 90, scale: 0.98 });
  b.add('corridor_corner', 10.6, -10.8, { name: '东北转廊', rotation: -90, scale: 0.96 });
  b.add('corridor_straight', 6.8, -10.8, { name: '北岸读画廊', rotation: 0, scale: 0.88 });

  // -------------------------------------------------------------------------
  // 4. Layered Rockeries (Zero Building Overlaps) & Lush Four-Season Flora
  // -------------------------------------------------------------------------
  b.add('rock_scatter', -7.2, 4.4, { name: '月到风来亭湖石驳岸', scale: 0.82, rockeryType: '太湖石' });
  b.add('rock_scatter', -13.8, -2.0, { name: '西岸叠石', scale: 0.86, rockeryType: '太湖石' });
  b.add('rock_yellow_hill', 7.2, 13.8, { name: '云岗黄石山', scale: 0.86 });
  b.add('rock_taihu_peak', -15.6, -5.2, { name: '殿春簃峰石', scale: 0.88 });
  b.add('rock_scatter', 7.6, -6.2, { name: '北岸湖石', scale: 0.84 });

  // Keep central mirror expanse clear for crisp reflections; nestle lotus in side coves
  b.add('lotus_pond', 3.8, -2.6, {
    name: '彩霞池',
    label: '彩霞池 · 镜波荷塘',
    scale: 1.02,
    architecturalNote: '网师园核心主水景，半亩明镜倒映月到风来亭、濯缨水阁与竹外一枝轩。',
  });
  b.add('lotus_pond', -2.6, 3.2, { scale: 0.9 });
  b.add('tree_pine', -1.8, -9.2, { name: '看松轩百年古柏', scale: 1.22 });
  b.add('tree_pine', -11.0, -3.2, { name: '池西苍松', scale: 1.18 });
  b.add('tree_maple', -12.6, 2.2, { name: '亭后古枫', scale: 1.22 });
  b.add('tree_osmanthus', -3.6, 14.4, { name: '小山金桂', scale: 1.06 });
  b.add('tree_plum', -7.2, -14.2, { name: '殿春古梅', scale: 1.04 });
  b.add('tree_maple', 17.6, 8.8, { scale: 1.08 });
  b.add('tree_magnolia', 17.8, -1.8, { name: '万卷堂玉兰', scale: 1.08 });
  b.add('tree_willow', -6.8, 8.8, { scale: 1.1 });
  b.add('bamboo_grove', -16.8, 1.5, { scale: 1.12 });
  b.add('bamboo_grove', -17.8, -17.2, { scale: 1.1 });
  b.add('bamboo_grove', 17.8, -17.6, { scale: 1.12 });
  b.add('plant_banana', 4.6, 15.2, { scale: 1.0 });
  b.add('plant_banana', -16.6, 9.6, { scale: 0.98 });

  // Warm lanterns for iconic 网师园夜游 & scholar tables
  b.add('lantern_stone', -6.6, 3.0, { scale: 0.92 });
  b.add('lantern_stone', 6.8, -1.5, { scale: 0.92 });
  b.add('lantern_stone', -1.8, 7.6, { scale: 0.92 });
  b.add('lantern_stone', 4.4, -7.8, { scale: 0.9 });
  b.add('lantern_stone', -11.2, -9.2, { scale: 0.9 });
  b.add('lantern_stone', 10.6, 12.2, { scale: 0.9 });
  b.add('stone_table', -12.2, -10.8, { scale: 0.88 });
  b.add('stone_table', 12.6, -13.6, { scale: 0.88 });

  b.tourPath = [
    [0.4, 15.6], [0.4, 8.2], [-2.8, 4.7], [-4.8, 5.8], [-6.8, 6.9], [-8.8, 0.2],
    [-9.2, -5.6], [-13.0, -10.8], [-4.8, -7.8], [2.2, -8.2], [10.6, -5.6], [9.2, 1.2],
    [13.4, 8.6], [10.6, 6.4], [5.8, 9.2],
  ];
  b.paintPath([[0.4, 16.0], [-2.8, 5.0]], 'path', 0.95);
  b.paintPath([[-6.8, 6.9], [-10.2, 6.2], [-8.8, 0.2], [-9.2, -5.6], [-13.8, -12.2], [-4.8, -8.6], [2.2, -9.2], [10.6, -10.8], [15.6, -11.4], [15.4, 8.6], [10.6, 13.8], [0.4, 15.4]], 'path', 0.95);

  b.addSightline('濯缨水阁望月到风来亭', '对景', [6.2, 2.0, 4.8], [-8.8, 2.4, 0.2], '隔开朗彩霞池平望月到风来亭、湖石驳岸与粉墙曲廊倒影成双。');
  b.addSightline('殿春簃月门框水', '框景', [-11.0, 1.65, -8.2], [0.5, 1.8, 1.5], '从明轩雅院透过圆门遥望彩霞池碧波与小山丛桂轩。');
  b.addSightline('引静桥小中见大', '漏景', [-4.8, 1.8, 7.6], [2.2, 2.5, -10.8], '三步小桥拉长水池纵深，直望北岸古柏与看松读画轩。');

  b.addViewpoint({
    name: '月到风来亭赏彩霞池',
    subtitle: '以小见大 · 镜面亭台全影',
    description: '立于彩霞池东南岸隔水西望，月到风来亭踞湖石高台，左连白墙曲廊，右映竹外一枝轩与绿荫古树，满池倒影如镜。',
    poeticQuote: '月到天心处，风来水面时',
    cameraPos: [5.8, 1.9, 5.2],
    lookAt: [-6.8, 1.65, 0.4],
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
    name: '引静桥望看松读画轩',
    subtitle: '三步微拱 · 北岸松柏书轩对景',
    description: '立于小山丛桂轩西岸斜望袖珍青石引静桥跨波而卧，北对竹外一枝轩、百年古柏与看松读画轩。',
    poeticQuote: '风风雨雨暖暖寒寒处处寻寻觅觅',
    cameraPos: [-2.6, 1.9, 8.2],
    lookAt: [0.4, 2.0, -7.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '彩霞池夜游全景',
    subtitle: '东南岸俯赏网师园精华',
    description: '纵览网师园紧凑严密之环池布局，小桥、水阁、亭轩与曲廊一步一景。',
    cameraPos: [12.5, 8.8, 13.5],
    lookAt: [-1.0, 1.2, -0.5],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 4. 环秀山庄 (Mountain Villa with Embracing Beauty) — 戈裕良太湖石假山绝唱 + 飞雪潭石桥 */
function buildHuanxiushanzhuang(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('hxsz', 22, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Wide Reflective Feixue Pond 飞雪潭, Grounded Karst Mountain & Abutments (22x22, [-16.5,+16.5])
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(-0.4, 3.6, 8.2, 4.4, 'water', 0.1, 3.3);
  // Lush moss skirt around mountain base so paving tiles never stretch onto mound slopes
  b.paintEllipseWorld(0.4, -4.6, 9.2, 5.8, 'moss', 0.1, 1.1);
  b.paintEllipseWorld(0.4, -4.8, 8.2, 4.8, 'mound', 0.12, 1.1);
  // Elevated NE ridge terrace for 问泉亭
  b.paintEllipseWorld(7.6, -8.4, 3.2, 2.8, 'mound', 0.08, 2.2);

  // Guarantee open emerald water beneath 飞雪石桥 center (-0.4, 5.2 => r=14, c=10..11) & front of karst cliff!
  b.fillRect(11, 8, 15, 12, 'water');
  // Guarantee crisp dry stone abutments for 飞雪石桥 west (-4.0, 5.2 => c=8, r=14) & east (+3.2, 5.2 => c=13, r=14)!
  b.fillRect(14, 6, 15, 8, 'paving');
  b.fillRect(14, 13, 15, 15, 'paving');
  // Guarantee open water under 补秋舫 front piers (-6.9, 1.1 => c=6, r=11) & dry paving for rear (-9.5, 0.9 => c=4)
  b.fillRect(10, 6, 12, 8, 'water');
  b.fillRect(9, 3, 13, 5, 'paving');

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '环秀山庄', latticePattern: 'octagonal', useCloudWalls: true });

  // -------------------------------------------------------------------------
  // 2. Ge Yuliang's Monumental Grounded TAIHU KARST Massif (Tiered & Deeply Rooted — Zero Hover!)
  // -------------------------------------------------------------------------
  b.add('rock_cave', 0.4, -4.0, {
    name: '戈裕良太湖石假山',
    label: '戈裕良太湖石假山 · 主峰',
    yOffset: 0.35,
    rotation: 10,
    scale: 1.16,
    rockeryType: '太湖石',
    architecturalNote: '清代叠山宗师戈裕良杰作，全以太湖石叠成，占地仅半亩而呈现「独步江南」的崇山绝壁与幽邃洞壑气势。',
  });
  b.add('rock_taihu_peak', 0.8, -6.2, {
    name: '环秀主山云崖',
    label: '环秀主山云崖',
    yOffset: 0.42,
    rotation: 18,
    scale: 1.18,
    rockeryType: '太湖石',
  });
  b.add('rock_cave', -3.6, -4.8, {
    name: '盘谷石洞',
    yOffset: 0.25,
    rotation: 22,
    scale: 0.92,
    rockeryType: '太湖石',
    architecturalNote: '山腹天然太湖石洞壑曲折通幽，石隙泄天光，步出即见飞雪清泉。',
  });
  b.add('rock_cave', 4.2, -4.0, {
    name: '东侧太湖石绝壁',
    yOffset: 0.28,
    rotation: -26,
    scale: 0.94,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', -5.8, -5.8, {
    name: '西岭太湖岩',
    label: '西岭太湖岩',
    yOffset: 0.3,
    rotation: -20,
    scale: 1.02,
    rockeryType: '太湖石',
  });
  b.add('rock_taihu_peak', 4.6, -5.6, {
    name: '东岭峭壁',
    label: '东岭峭壁',
    yOffset: 0.34,
    rotation: 28,
    scale: 1.0,
    rockeryType: '太湖石',
  });
  // Shoreline Taihu boulders seated solidly into waterbank earth (negative yOffset eliminates any floating gaps)
  b.add('rock_scatter', -3.0, -0.6, {
    name: '飞雪潭西岸湖石',
    yOffset: -0.06,
    rotation: 18,
    scale: 0.96,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 3.2, -0.5, {
    name: '飞雪潭东岸湖石',
    yOffset: -0.06,
    rotation: -22,
    scale: 0.96,
    rockeryType: '太湖石',
  });
  b.add('rock_scatter', 6.8, 4.8, {
    name: '飞雪泉驳岸石',
    yOffset: -0.06,
    scale: 0.9,
    rockeryType: '太湖石',
  });

  // -------------------------------------------------------------------------
  // 3. Flat Qing-Stone Bridge 飞雪石桥, Halls, Pavilions & Connected Corridors
  // -------------------------------------------------------------------------
  b.add('bridge_arch', -0.4, 5.2, {
    name: '飞雪石桥',
    rotation: 0,
    scale: 0.96,
    architecturalNote: '低平青石平桥配素面石栏横跨飞雪潭，两端锚定两岸青石驳岸，直面戈裕良太湖石绝壁。',
  });

  b.add('hall_main', -1.2, -12.8, {
    name: '有谷堂',
    plaqueText: '环秀山庄',
    coupletUpper: '风景清嘉有山有水',
    coupletLower: '林泉幽胜亦诗亦画',
    rotation: 0,
    scale: 0.98,
    roofStyle: 'xieshan',
    architecturalNote: '正厅面南直对戈裕良假山奇峰，坐堂即成宋代山水巨轴。',
  });
  b.add('pavilion_square', 7.6, -8.4, {
    name: '问泉亭',
    plaqueText: '问泉亭',
    yOffset: 1.32,
    rotation: -18,
    scale: 0.92,
    roofStyle: 'zuanjian',
    architecturalNote: '高踞假山东北脊巅的半山凉亭，飞檐微露于苍翠树影与太湖石壁之后。',
  });
  b.add('waterside_lounge', -8.6, 1.4, {
    name: '补秋舫',
    plaqueText: '补秋舫',
    rotation: 85,
    scale: 0.94,
    roofStyle: 'juanpeng',
    architecturalNote: '临池观山书舫，后半坐岸、前半架水，与对面太湖石绝壁山泉成绝妙近距离仰观视角。',
  });
  // Recessed cleanly off the south moon-gate central axis so VP1 & VP2 sightlines stay 100% unobstructed!
  b.add('study', 7.6, 12.4, {
    name: '半潭秋水一房山亭',
    plaqueText: '半潭秋水',
    coupletUpper: '半潭秋水一房山',
    coupletLower: '十里春风满院花',
    rotation: 180,
    scale: 0.9,
    roofStyle: 'juanpeng',
    architecturalNote: '东南观山雅亭，与西院边楼夹抱南门入园主轴。',
  });
  b.add('study', -10.8, 10.6, {
    name: '边楼西轩',
    plaqueText: '边楼',
    rotation: 90,
    scale: 0.86,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '山庄西南角清幽轩馆，连廊北接补秋舫，凭窗赏红枫潭影。',
  });

  // Continuous Connected East & West Corridors (zero floating stubs!)
  b.add('corridor_corner', 11.8, -6.4, { name: '东壁北转廊', rotation: -90, scale: 0.92 });
  b.add('corridor_straight', 11.8, -1.4, { name: '东壁游廊北段', rotation: 90, scale: 1.0 });
  b.add('corridor_straight', 11.8, 3.4, { name: '东壁游廊南段', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', 11.8, 8.4, { name: '东壁南转廊', rotation: 180, scale: 0.92 });
  b.add('corridor_straight', -11.2, 5.4, { name: '西岸曲廊', rotation: 90, scale: 0.94 });
  b.add('corridor_corner', -11.2, -9.6, { name: '西北山廊', rotation: 0, scale: 0.92 });
  b.add('corridor_straight', -11.2, -4.6, { name: '西山连廊', rotation: 90, scale: 0.96 });

  // -------------------------------------------------------------------------
  // 4. Mountain Pines, Autumn Maples, Bamboo & Courtyard Lanterns
  // -------------------------------------------------------------------------
  b.add('tree_pine', -4.8, -8.2, { yOffset: 0.85, scale: 1.2 });
  b.add('tree_pine', 1.8, -8.6, { yOffset: 0.92, scale: 1.22 });
  b.add('tree_maple', -8.0, -5.6, { name: '盘谷红枫', scale: 1.14 });
  b.add('tree_maple', 8.6, -4.0, { name: '问泉丹枫', scale: 1.14 });
  b.add('tree_maple', 8.6, 7.6, { scale: 1.06 });
  b.add('tree_plum', 12.6, -12.4, { name: '东北古梅', scale: 1.06 });
  b.add('tree_osmanthus', -6.8, 12.6, { name: '边楼金桂', scale: 1.06 });
  b.add('tree_willow', -8.4, 6.8, { name: '飞雪岸柳', scale: 1.04 });
  b.add('bamboo_grove', -13.6, -12.8, { scale: 1.12 });
  b.add('bamboo_grove', -13.8, 13.2, { scale: 1.12 });
  b.add('bamboo_grove', 13.8, 12.4, { scale: 1.12 });
  b.add('plant_banana', 3.8, 12.6, { scale: 0.96 });
  b.add('lotus_pond', -2.4, 1.8, { scale: 0.9 });
  b.add('lotus_pond', 2.6, 2.0, { scale: 0.88 });
  b.add('lantern_stone', -4.8, 8.6, { scale: 0.92 });
  b.add('lantern_stone', 4.8, 8.6, { scale: 0.92 });
  b.add('lantern_stone', -3.2, -9.8, { scale: 0.9 });
  b.add('lantern_stone', -7.6, 9.2, { scale: 0.9 });
  b.add('stone_table', -8.0, 11.4, { scale: 0.88 });
  b.add('stone_table', 8.6, 8.8, { scale: 0.88 });

  b.tourPath = [
    [0, 13.6], [0, 9.2], [-3.8, 5.2], [-0.4, 5.2], [3.2, 5.2], [11.8, 3.4],
    [11.8, -6.4], [7.6, -8.4], [-1.2, -9.8], [-11.2, -4.6], [-8.2, 1.0], [-10.8, 8.2],
  ];
  b.paintPath([[0, 14.5], [0, 9.2], [-3.8, 5.2]], 'path', 0.95);
  b.paintPath([[3.2, 5.2], [11.8, 3.4], [11.8, -6.4], [7.6, -8.4], [-1.2, -10.2], [-11.2, -9.6], [-11.2, 10.6], [0, 9.4]], 'path', 0.95);

  b.addSightline('半潭秋水仰观主峰', '对景', [-1.2, 2.15, 11.2], [0.4, 2.4, -4.0], '跨飞雪潭石桥仰望耸立太湖石绝壁、补秋舫与峰顶问泉亭，咫尺山林气吞万里。');
  b.addSightline('门洞框见奇峰', '框景', [0.0, 1.42, 18.8], [0.4, 2.1, -4.0], '入园月门直框飞雪石桥与戈裕良太湖奇峰。');
  b.addSightline('补秋舫近观石壁', '对景', [-6.4, 2.0, 1.6], [2.2, 2.6, -4.0], '自补秋舫水台近赏太湖石孔窍绝壁与飞雪潭影。');

  b.addViewpoint({
    name: '飞雪泉仰观戈裕良假山',
    subtitle: '咫尺山林 · 苏州太湖石假山绝唱',
    description: '自飞雪潭南庭退望开阔碧波与低平青石栏桥，正对戈裕良太湖石叠嶂洞壑，左衬补秋舫、右映峰巅问泉亭与东壁游廊。',
    poeticQuote: '造园者多，能叠山如此真境者唯戈氏一人',
    cameraPos: [-1.2, 2.15, 11.2],
    lookAt: [0.4, 2.4, -4.0],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '月洞门框奇峰',
    subtitle: '入园第一画幅',
    description: '自南墙月洞门望入，青石平桥、秋水寒潭与雄峻太湖石假山尽在圆框之中。',
    cameraPos: [0.0, 1.42, 18.8],
    lookAt: [0.4, 2.1, -4.0],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '补秋舫侧观飞雪绝壁',
    subtitle: '临水近仰 · 瘦皱漏透',
    description: '自西岸补秋舫前临水望向飞雪石桥、太湖石主峰与高耸东北峰巅的问泉亭。',
    poeticQuote: '风景清嘉有山有水，林泉幽胜亦诗亦画',
    cameraPos: [-5.8, 2.1, 2.4],
    lookAt: [2.6, 2.5, -4.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '东壁游廊俯赏全山',
    subtitle: '曲廊回望 · 半亩藏峰壑',
    description: '立于东壁高廊斜瞰飞雪潭镜波、飞雪石桥与苍松红枫环抱的太湖奇峰。',
    cameraPos: [9.2, 5.2, 8.8],
    lookAt: [-1.2, 2.2, -2.5],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 5. 沧浪亭 (Canglang Pavilion) — 园外池水 + 通透临水复廊 + 山顶沧浪亭 + 翠玲珑 */
function buildCanglangting(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('clt', 28, 1.5, 'moss');

  // -------------------------------------------------------------------------
  // 1. Wide External Canglang Canal (封水绕园), North Bank Quay & Elevated Central Wooded Hill
  //    Grid 28x28 (world [-21, +21]): r=0..1 North Bank, r=2..6 Wide 7.5m Canal, r=7 South Quay!
  // -------------------------------------------------------------------------
  b.fillRect(0, 0, 1, 27, 'paving'); // North riverbank stone promenade (grounds 沧浪石桥 north abutment!)
  b.fillRect(2, 0, 6, 27, 'water'); // Wide 7.5m External Canglang Canal (园外一池碧水)
  b.fillRect(7, 0, 7, 27, 'paving'); // South riverbank stone quay beneath open 复廊 (grounds 沧浪石桥 south abutment!)
  // Central lush wooded hill (土山假山) elevated cleanly behind open waterfront corridor
  b.paintEllipseWorld(0.4, -1.8, 9.2, 6.2, 'mound', 0.14, 2.5);
  b.paintEllipseWorld(0, 12.2, 13.5, 5.4, 'paving', 0.08, 0.8);
  // Paved secondary courtyard pockets (SE 五百名贤祠, East 藕花水榭, SW 看山楼)
  b.fillRect(14, 21, 25, 26, 'paving');
  b.fillRect(14, 2, 25, 7, 'paving');

  // Guarantee open water under 面水轩 & 观鱼处 front piers & dry quay for rear
  b.fillRect(5, 19, 6, 21, 'water');
  b.fillRect(7, 19, 8, 22, 'paving');
  b.fillRect(5, 2, 6, 4, 'water');
  b.fillRect(7, 2, 8, 5, 'paving');

  // Skip North solid wall & river-side walls -> open waterside double corridor faces external canal!
  b.addPerimeterWalls({ skipNorth: true, minZ: -9.6, moonGateOn: 'east', moonGatePlaque: '沧浪胜迹', latticePattern: 'swastika', useCloudWalls: true });

  // -------------------------------------------------------------------------
  // 2. Iconic Open Waterfront Double Corridor (临水复廊), Flank Lattice Walls & Grounded 沧浪石桥
  // -------------------------------------------------------------------------
  b.fillRect(1, 6, 2, 8, 'paving');
  b.fillRect(3, 6, 5, 8, 'water');
  b.fillRect(6, 6, 7, 8, 'paving');
  b.add('bridge_arch', -10.5, -14.25, { name: '沧浪石桥', rotation: 90, scale: 1.06 });

  // Open transparent waterfront corridor flanking central rocky hill bank — ZERO solid wall or roof blocking 沧浪亭!
  b.add('corridor_straight', -6.8, -9.4, { name: '临水复廊西段', rotation: 0, scale: 0.94 });
  b.add('corridor_straight', 4.8, -9.4, { name: '临水复廊东段', rotation: 0, scale: 0.94 });
  // Authentic 百八漏窗 walls placed cleanly on West & East wings (preserving VP2 framing!)
  b.add('wall_lattice', -13.4, -7.8, {
    name: '西翼复廊花窗',
    rotation: 0,
    scale: 0.86,
    latticePattern: 'ice_crack',
    architecturalNote: '一墙百余式不重样漏窗，将园外沧浪绿水巧妙「借」入园内山林。',
  });
  b.add('wall_lattice', 14.2, -9.4, {
    name: '沧浪复廊花窗',
    rotation: 0,
    scale: 1.0,
    latticePattern: 'begonia',
    architecturalNote: '一墙百余式不重样漏窗，将园外沧浪绿水巧妙「借」入园内山林。',
  });
  b.add('corridor_straight', 16.8, -7.8, { name: '东翼临水复廊', rotation: 0, scale: 0.68 });
  // Shoreline boulders along open central canal embankment
  b.add('rock_scatter', -3.0, -9.8, { name: '沧浪西岸驳岸石', yOffset: -0.08, scale: 0.95, rockeryType: '黄石' });
  b.add('rock_scatter', 0.2, -9.7, { name: '沧浪中岸驳岸石', yOffset: -0.08, scale: 0.96, rockeryType: '黄石' });
  b.add('rock_scatter', 2.8, -9.9, { name: '沧浪东岸驳岸石', yOffset: -0.08, scale: 0.92, rockeryType: '黄石' });

  // Connect North Double Corridor seamlessly down BOTH West & East walls!
  b.add('corridor_corner', -16.8, -6.2, { name: '西复廊转角', rotation: 0, scale: 0.94 });
  b.add('corridor_straight', -16.8, -1.2, { name: '西岸竹影游廊北段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', -16.8, 3.6, { name: '西岸竹影游廊南段', rotation: 90, scale: 1.02 });
  b.add('corridor_corner', 17.8, -8.0, { name: '东复廊转角', rotation: -90, scale: 0.94 });
  b.add('corridor_straight', 17.8, -2.6, { name: '东岸山林游廊', rotation: 90, scale: 1.04 });
  b.add('corridor_straight', 6.8, 12.6, { name: '明道东游廊', rotation: 0, scale: 0.96 });

  // -------------------------------------------------------------------------
  // 3. Historic Elevated Hilltop 沧浪亭, 明道堂, 翠玲珑, 看山楼, 五百名贤祠, 面水轩, 观鱼处, 清香馆 & 闻妙香室 (11/11)
  // -------------------------------------------------------------------------
  b.add('pavilion_square', 0.4, -2.0, {
    name: '沧浪亭',
    plaqueText: '沧浪亭',
    yOffset: 2.35,
    rotation: 180,
    scale: 1.26,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '北宋苏舜钦始建，石柱飞檐高踞翠山之巅，名联「清风明月本无价，近水远山皆有情」。',
  });
  b.add('hall_main', 0, 11.6, {
    name: '明道堂',
    plaqueText: '明道堂',
    coupletUpper: '清风明月本无价',
    coupletLower: '近水远山皆有情',
    rotation: 180,
    scale: 1.12,
    roofStyle: 'xieshan',
    architecturalNote: '沧浪亭主厅堂，古朴典雅，取「明道悟理」之意。',
  });
  b.add('study', -12.6, 5.8, {
    name: '翠玲珑',
    plaqueText: '翠玲珑',
    rotation: 42,
    scale: 0.95,
    roofStyle: 'juanpeng',
    architecturalNote: '三间串联竹屋书轩，四周修竹千竿，绿影映壁如翠玉玲珑。',
  });
  b.add('tower', -12.8, 15.0, {
    name: '看山楼',
    plaqueText: '看山楼',
    rotation: 135,
    scale: 0.96,
    architecturalNote: '高耸两层山楼，登楼远眺园内外山色溪光。',
  });
  b.add('study', -6.4, 16.8, {
    name: '闻妙香室',
    plaqueText: '闻妙香室',
    rotation: 180,
    scale: 0.86,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '中南书斋雅院，取杜甫「灯影照无睡，心清闻妙香」诗意，前庭花木幽馥。',
  });
  b.add('waterside_lounge', 9.8, -10.2, {
    name: '面水轩',
    plaqueText: '面水轩',
    coupletUpper: '共知心似水',
    coupletLower: '安见我非鱼',
    rotation: 180,
    scale: 0.98,
    architecturalNote: '探出复廊之外紧临沧浪河，后半坐岸、前半石柱架水，临水听桨声清流。',
  });
  b.add('waterside_lounge', -16.8, -10.4, {
    name: '观鱼处',
    plaqueText: '观鱼处',
    rotation: 180,
    scale: 0.84,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '西北角跨河临水雅亭，与面水轩东西呼应，俯观园外封水游鱼乐波。',
  });
  // Secondary authentic halls grounding SE, East & SW
  b.add('hall_mandarin', 12.6, 14.4, {
    name: '五百名贤祠',
    plaqueText: '五百名贤祠',
    rotation: -148,
    scale: 0.94,
    timberFinish: 'chestnut',
    architecturalNote: '清代吴中先贤线刻碑刻祠堂，粉墙环壁、庄重清雅。',
  });
  b.add('study', 14.2, -1.6, {
    name: '清香馆',
    plaqueText: '清香馆',
    rotation: -90,
    scale: 0.86,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '东侧桂院雅斋，古木环翠、秋桂飘香，取李商隐「殷勤莫使清香透」。',
  });
  b.add('study', 14.2, 6.2, {
    name: '藕花水榭',
    plaqueText: '藕花水榭',
    rotation: -90,
    scale: 0.9,
    roofStyle: 'juanpeng',
    architecturalNote: '东院临幽清榭，毗邻东墙月门，听松赏荷俱佳。',
  });
  b.add('pavilion_half', -17.8, 10.6, {
    name: '印心石屋',
    plaqueText: '印心石屋',
    rotation: 90,
    scale: 0.88,
    architecturalNote: '依西壁翠竹而建之碑刻半亭，留存清道光御笔「印心石屋」刻石。',
  });

  // -------------------------------------------------------------------------
  // 4. Layered Hill Rockeries (Zero Building Overlaps) & Lush Ancient Forest
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -6.2, -2.6, { name: '沧浪黄石山坡', yOffset: 0.48, rotation: 135, scale: 1.04 });
  b.add('rock_yellow_hill', 6.8, -2.2, { name: '东坡叠山', yOffset: 0.48, rotation: -125, scale: 1.02 });
  b.add('rock_cave', 0.2, 4.4, { name: '山前石洞', scale: 0.96 });
  b.add('rock_scatter', 9.2, 7.2, { name: '东院湖石', scale: 0.92 });
  b.add('rock_taihu_peak', -9.0, 12.8, { name: '看山太湖峰', scale: 0.94 });

  // River lotus beds (clear of 沧浪石桥 reflection arch at x=-10.5 & open canal mirror!)
  b.add('lotus_pond', -16.2, -15.4, { scale: 1.1 });
  b.add('lotus_pond', -3.6, -13.2, { scale: 1.06 });
  b.add('lotus_pond', 13.8, -15.4, { scale: 1.12 });

  // Ancient cypress/pines flanking the wooded hill (CLEAR of north sightline to 沧浪亭!)
  b.add('tree_pine', -5.4, 1.4, { yOffset: 0.82, scale: 1.24 });
  b.add('tree_pine', 5.8, 1.2, { yOffset: 0.78, scale: 1.22 });
  b.add('tree_pine', -7.8, -5.8, { yOffset: 0.45, scale: 1.16 });
  b.add('tree_willow', -15.6, -15.8, { name: '沧浪西岸垂柳', scale: 1.16 });
  b.add('tree_willow', 16.4, -10.6, { name: '沧浪东岸垂柳', scale: 1.16 });
  b.add('tree_willow', -16.4, -19.2, { name: '北堤垂柳', scale: 1.14 });
  b.add('tree_willow', 11.8, -19.2, { scale: 1.14 });
  b.add('bamboo_grove', -17.2, 5.4, { name: '翠玲珑修竹', scale: 1.26 });
  b.add('bamboo_grove', -18.4, -0.8, { scale: 1.18 });
  b.add('bamboo_grove', -17.2, 15.4, { scale: 1.2 });
  b.add('bamboo_grove', 18.6, 2.2, { scale: 1.16 });
  b.add('bamboo_grove', 17.6, 16.8, { scale: 1.16 });
  b.add('tree_maple', 10.4, 2.2, { scale: 1.18 });
  b.add('tree_maple', 16.2, -19.2, { name: '北堤霜枫', scale: 1.18 });
  b.add('tree_osmanthus', 6.8, 16.6, { name: '明道古桂', scale: 1.15 });
  b.add('tree_plum', 11.2, -5.2, { scale: 1.1 });
  b.add('tree_magnolia', -1.6, 17.8, { scale: 1.12 });
  b.add('plant_banana', -9.4, 9.6, { scale: 1.04 });
  b.add('plant_banana', 16.4, 9.6, { scale: 1.02 });

  // Stone lanterns & scholar stone tables
  b.add('lantern_stone', -12.4, -19.0, { scale: 0.94 });
  b.add('lantern_stone', -8.4, -19.0, { scale: 0.94 });
  b.add('lantern_stone', -6.8, -7.8, { scale: 0.94 });
  b.add('lantern_stone', 4.5, 8.0, { scale: 0.95 });
  b.add('lantern_stone', -4.5, 8.0, { scale: 0.95 });
  b.add('lantern_stone', 11.4, 8.8, { scale: 0.94 });
  b.add('stone_table', -8.8, 4.2, { scale: 1.0 });
  b.add('stone_table', 11.4, 5.4, { scale: 0.96 });

  b.tourPath = [
    [-10.5, -19.0], [-10.5, -14.25], [-10.5, -9.4], [9.8, -8.8], [16.8, -3.2],
    [13.2, 3.6], [8.5, -2.0], [0.4, -2.0], [0, 8.2], [10.8, 13.0],
    [-11.5, 5.8], [-12.2, 13.8], [-16.8, -3.6],
  ];
  b.paintPath([[-16.0, -19.2], [14.0, -19.2]], 'path', 0.95);
  b.paintPath([[-10.5, -9.8], [0.4, -2.0], [0, 9.2], [11.5, 13.0]], 'path', 1.0);
  b.paintPath([[-16.8, -8.8], [-16.8, 5.8], [-12.2, 13.8], [0, 14.2]], 'path', 0.95);
  b.paintPath([[16.8, -8.4], [16.8, 3.6], [11.5, 12.6]], 'path', 0.95);

  b.addSightline('封水绕园望沧浪古亭', '借景', [4.8, 2.65, -18.8], [-0.2, 3.15, -2.2], '自园外沧浪河北堤隔宽阔碧水直望叠石驳岸、左右临水复廊与苍翠山巅之北宋沧浪亭。');
  b.addSightline('复廊花窗借水', '框景', [14.2, 1.58, -6.55], [14.2, 1.64, -16.8], '漫步东翼复廊透过海棠漏窗，园外一池碧波、荷影与北堤霜枫垂柳自然融入园景。');
  b.addSightline('明道堂仰望沧浪亭', '对景', [5.8, 2.2, 9.0], [0.4, 4.6, -2.0], '自明道堂北望翠峦叠石，宋代古亭隐现松柏之间。');

  b.addViewpoint({
    name: '沧浪古亭揽胜',
    subtitle: '北宋遗韵 · 园外碧波与山林复廊',
    description: '临园外沧浪河北岸极目南望，宽阔封水碧波倒映面水轩、两翼通透临水复廊与西岸沧浪石桥，苍翠山巅北宋沧浪亭全貌轩昂凌空。',
    poeticQuote: '清风明月本无价，近水远山皆有情',
    cameraPos: [4.8, 2.65, -18.8],
    lookAt: [-0.2, 3.15, -2.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '复廊花窗漏水景',
    subtitle: '苏州第一复廊 · 借景框景',
    description: '立于东翼复廊之内透过海棠花窗，捕捉园外沧浪绿波、荷塘与北堤垂柳霜枫。',
    cameraPos: [14.2, 1.58, -6.55],
    lookAt: [14.2, 1.64, -16.8],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '翠玲珑竹林清幽',
    subtitle: '万竿修竹映粉墙',
    description: '穿梭翠玲珑竹坞，感受青竹摇曳、西廊曲折与古山苍松交织的文人逸气。',
    cameraPos: [-6.5, 2.4, 10.6],
    lookAt: [-12.6, 2.2, 5.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '明道堂仰望沧浪亭',
    subtitle: '南北中轴 · 松柏古亭对景',
    description: '自明道堂北阶石台仰观山前石洞、苍翠土山与北宋沧浪亭飞檐翘角。',
    poeticQuote: '一径抱幽山，居然城市间',
    cameraPos: [5.8, 2.2, 9.0],
    lookAt: [0.4, 4.6, -2.0],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 6. 狮子林 (Lion Grove Garden) — 假山王国迷宫湖石群 + 九曲拱桥 + 真趣亭 + 卧云室 */
function buildShizilin(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('szl', 28, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Wide Serene Reflective Pond, Tiered Karst Labyrinth Base & Grounded Shorelines (28x28)
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(-1.8, 0.2, 10.6, 8.2, 'water', 0.1, 2.9);
  b.paintEllipseWorld(10.8, 2.2, 6.4, 8.0, 'moss', 0.12, 4.7);
  b.paintEllipseWorld(15.2, 1.2, 3.0, 2.8, 'mound', 0.08, 2.1); // Summit terrace for 卧云室
  b.paintEllipseWorld(6.2, -9.2, 3.6, 2.8, 'paving', 0.05, 1.1); // North-East shore terrace for 真趣亭

  // Guarantee open water under 石舫 mid & prow (c=7..10, r=11..14) and dry paving under stern (c=3..5)
  b.fillRect(11, 7, 14, 10, 'water');
  b.fillRect(11, 3, 15, 5, 'paving');

  // Compact paved islet in north-central lotus pond for 湖心亭 (-2.8, -4.5 => c=11..12, r=10..11)
  b.fillRect(10, 11, 11, 12, 'paving');

  // Precision-grounded abutments & open mirror channel for 九曲石桥 (2.4, -3.4, rot: -28, scale: 0.96)
  // endA (-0.06, -4.7 => c=13..14, r=10) on North jetty; center (2.4, -3.4 => c=15, r=11) over water; endB (+4.86, -2.1 => c=17, r=12) on East Labyrinth shore!
  b.fillRect(9, 12, 10, 14, 'paving');
  b.fillRect(10, 15, 13, 16, 'water');
  b.fillRect(11, 17, 13, 19, 'paving');

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '假山王国', latticePattern: 'octagonal', useCloudWalls: true });

  // -------------------------------------------------------------------------
  // 2. World-Famous Tiered Horizontal Taihu Karst Labyrinth (labyrinth_grotto bespoke variant!)
  // -------------------------------------------------------------------------
  const labyrinthRocks: [ElementKind, number, number, number, number, string, boolean?][] = [
    ['rock_scatter', 6.4, 2.4, 14, 0.96, '临水湖石迷阵'],
    ['rock_scatter', 6.8, -4.8, -18, 0.92, '桥畔湖石驳岸'],
    ['rock_cave', 10.2, 1.6, 24, 1.04, '狮子林主洞壑', true],
    ['rock_cave', 9.6, 6.8, 54, 0.94, '穿云洞', true],
    ['rock_cave', 12.6, 9.6, -22, 0.9, '盘曲石洞'],
    ['rock_taihu_peak', 10.6, -2.6, 12, 1.06, '九狮峰'],
    ['rock_taihu_peak', 14.4, -4.6, 38, 0.98, '狮子峰'],
    ['rock_taihu_peak', 8.8, 10.8, -24, 0.96, '含晖峰'],
    ['rock_taihu_peak', 16.4, 8.6, 16, 0.98, '吐月峰'],
  ];
  for (const [k, x, z, rot, sc, nm, isGrotto] of labyrinthRocks) {
    b.add(k, x, z, {
      name: nm,
      rotation: rot,
      scale: sc,
      rockeryType: '太湖石',
      ...(isGrotto ? { visualVariant: 'labyrinth_grotto' as const } : {}),
    });
  }

  // -------------------------------------------------------------------------
  // 3. Historic Halls, Pavilions, Stone Boat & Secondary Courts (13/13)
  // -------------------------------------------------------------------------
  b.add('hall_mandarin', 6.8, 15.0, {
    name: '燕誉堂',
    plaqueText: '燕誉堂',
    coupletUpper: '苍松翠竹真佳客',
    coupletLower: '明月清风是故人',
    rotation: 180,
    scale: 1.02,
    timberFinish: 'nanmu',
    architecturalNote: '狮子林主厅鸳鸯厅，礼仪典雅，轩顶雕刻精绝。',
  });
  b.add('pavilion_hex', -2.8, -4.5, {
    name: '湖心亭',
    plaqueText: '湖心亭',
    rotation: 18,
    scale: 0.88,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '耸立荷池中央青石岛台之六角朱亭，与九曲石桥、真趣亭隔波相望。',
  });
  b.add('pavilion_square', 6.2, -9.0, {
    name: '真趣亭',
    plaqueText: '真趣',
    rotation: -28,
    scale: 1.04,
    roofStyle: 'zuanjian',
    timberFinish: 'vermilion',
    architecturalNote: '清乾隆帝游园御赐「真趣」匾额之临水华亭，朱柱飞檐隔池直映碧波。',
  });
  b.add('stone_boat', -10.8, -1.6, {
    name: '狮子林石舫',
    plaqueText: '石舫',
    rotation: 12,
    scale: 1.0,
    architecturalNote: '泊于西池的精致西洋彩窗石舫，船尾泊西岸、船首直探碧波望九狮奇峰。',
  });
  b.add('tower', -12.6, -12.8, {
    name: '问梅阁',
    plaqueText: '问梅阁',
    rotation: 32,
    scale: 0.98,
    architecturalNote: '西北部高阁，门窗桌椅皆刻梅花，庭前满植古梅。',
  });
  b.add('tower', -12.2, 16.4, {
    name: '修竹阁',
    plaqueText: '修竹阁',
    rotation: 45,
    scale: 0.88,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '西部高坡翠竹掩映之雅致重阁，与西碑廊、燕誉堂相映成趣。',
  });
  b.add('pavilion_hex', 15.2, 1.2, {
    name: '卧云室',
    plaqueText: '卧云室',
    yOffset: 1.85,
    rotation: -22,
    scale: 0.96,
    architecturalNote: '高踞湖石迷宫东巅峰台的禅意六角亭，昔为高僧禅坐之处。',
  });
  b.add('hall_main', 1.2, -14.2, {
    name: '指柏轩',
    plaqueText: '指柏轩',
    coupletUpper: '人道我居城市里',
    coupletLower: '我疑身在万山中',
    rotation: 0,
    scale: 1.0,
    roofStyle: 'xieshan',
    architecturalNote: '高架假山北畔，取禅宗「庭前柏树子」公案命名。',
  });
  // Secondary authentic Lion Grove halls anchoring NE, NW & SE corners!
  b.add('study', 14.2, -13.6, {
    name: '立雪堂',
    plaqueText: '立雪堂',
    coupletUpper: '立雪参禅意',
    coupletLower: '闻松悟道心',
    rotation: -28,
    scale: 0.96,
    roofStyle: 'juanpeng',
    architecturalNote: '东北书堂，源自禅宗慧可「立雪问道」典故。',
  });
  b.add('study', -6.8, -14.2, {
    name: '暗香疏影楼',
    plaqueText: '暗香疏影',
    rotation: 0,
    scale: 0.9,
    roofStyle: 'xieshan',
    architecturalNote: '荷池北岸观梅雅楼，疏影横斜、暗香浮动。',
  });
  b.add('study', 14.2, 15.2, {
    name: '小方厅',
    plaqueText: '小方厅',
    rotation: 180,
    scale: 0.92,
    roofStyle: 'juanpeng',
    architecturalNote: '东南静雅方厅，花窗正对含晖吐月石林峰壑。',
  });

  // -------------------------------------------------------------------------
  // 4. Grounded 九曲石桥 & Continuous Connected Corridor Chains
  // -------------------------------------------------------------------------
  b.add('bridge_arch', 2.4, -3.4, { name: '九曲石桥', rotation: -28, scale: 0.96 });

  // Continuous West 碑廊 chain (问梅阁 -> 石舫 -> 西碑廊 -> 燕誉堂)
  b.add('corridor_corner', -16.2, -7.8, { name: '问梅西转廊', rotation: 0, scale: 0.98 });
  b.add('corridor_straight', -16.2, -2.6, { name: '西碑廊北段', rotation: 90, scale: 1.05 });
  b.add('corridor_straight', -16.2, 2.4, { name: '西碑廊中段', rotation: 90, scale: 1.05 });
  b.add('corridor_straight', -16.2, 7.4, { name: '西碑廊南段', rotation: 90, scale: 1.05 });
  b.add('corridor_corner', -16.2, 12.6, { name: '燕誉西转廊', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', -11.0, 12.6, { name: '燕誉西连廊', rotation: 0, scale: 1.02 });
  // North & South connecting galleries
  b.add('corridor_straight', 8.4, -14.2, { name: '指柏立雪廊', rotation: 0, scale: 0.96 });
  b.add('corridor_straight', -6.0, 14.4, { name: '燕誉西游廊', rotation: 0, scale: 1.02 });

  // -------------------------------------------------------------------------
  // 5. Four-Season Flora, Lotus Beds & Courtyard Lanterns
  // -------------------------------------------------------------------------
  b.add('lotus_pond', -6.2, -5.2, { scale: 1.08 });
  b.add('lotus_pond', -2.8, 1.4, { scale: 1.06 });
  b.add('lotus_pond', 0.8, 3.8, { scale: 1.04 });
  b.add('lotus_pond', 3.4, 5.2, { scale: 1.16 });
  b.add('tree_pine', -1.8, -10.8, { name: '指柏古柏', scale: 1.2 });
  b.add('tree_pine', 17.6, -8.2, { scale: 1.2 });
  b.add('tree_plum', -9.6, -15.6, { name: '问梅红梅', scale: 1.18 });
  b.add('tree_plum', -15.2, -10.8, { name: '问梅白梅', scale: 1.15 });
  b.add('tree_plum', -3.2, 10.4, { name: '禅林古梅', scale: 1.16 });
  b.add('tree_maple', 3.8, 10.0, { name: '燕誉前庭丹枫', scale: 1.18 });
  b.add('tree_maple', 7.2, 7.6, { name: '九曲桥畔红枫', scale: 1.22 });
  b.add('tree_maple', 16.6, 5.2, { name: '石林红枫', scale: 1.18 });
  b.add('tree_willow', -9.6, -7.8, { name: '池北垂柳', scale: 1.16 });
  b.add('tree_willow', 14.6, -7.6, { scale: 1.14 });
  b.add('tree_magnolia', -7.4, 17.2, { scale: 1.14 });
  b.add('tree_osmanthus', 11.4, 17.6, { scale: 1.14 });
  b.add('bamboo_grove', 17.4, 13.8, { scale: 1.18 });
  b.add('bamboo_grove', 17.6, -16.8, { scale: 1.16 });
  b.add('bamboo_grove', -17.6, 16.4, { scale: 1.16 });
  b.add('plant_banana', 11.6, 12.2, { scale: 1.02 });
  b.add('lantern_stone', -2.4, 8.8, { scale: 0.94 });
  b.add('lantern_stone', 3.4, -9.2, { scale: 0.94 });
  b.add('lantern_stone', -11.4, 7.8, { scale: 0.94 });
  b.add('lantern_stone', 11.6, -10.2, { scale: 0.94 });
  b.add('lantern_stone', -3.2, 17.8, { scale: 0.95 });
  b.add('lantern_stone', 3.2, 17.8, { scale: 0.95 });
  b.add('stone_table', 14.2, -8.8, { scale: 0.94 });
  b.add('stone_table', -12.4, 9.6, { scale: 0.92 });

  b.tourPath = [
    [0.0, 18.2], [0.0, 10.8], [-8.8, 8.6], [-16.2, 2.4], [-12.6, -10.2],
    [-4.8, -11.2], [0.0, -4.7], [2.4, -3.4], [4.9, -2.1], [10.2, 1.6],
    [14.2, -10.8], [12.8, 11.2],
  ];
  b.paintPath([[0.0, 18.5], [0.0, 10.8], [-8.8, 8.6], [-16.2, 7.4], [-16.2, -7.8], [-12.6, -11.2], [0.0, -5.0]], 'path', 0.95);
  b.paintPath([[5.0, -2.2], [6.2, -9.0], [14.2, -11.6], [1.2, -11.2]], 'path', 0.95);
  b.paintPath([[0.0, 14.4], [12.8, 14.4]], 'path', 0.95);

  b.addSightline('西南池畔览真趣九狮', '对景', [-8.4, 2.25, 8.6], [4.4, 2.2, -2.6], '跨开阔碧波与九曲石拱桥，直望朱栏真趣亭、错落层叠的银灰太湖石迷宫与峰巅卧云室。');
  b.addSightline('入园月门框燕誉池影', '框景', [-0.24, 1.40, 22.72], [2.0, 1.95, -2.5], '圆门收纳九曲石桥、开阔碧池、丹枫古梅与背后太湖石群峰。');
  b.addSightline('石舫东望九狮峰', '对景', [-8.8, 2.0, -1.2], [9.2, 2.6, -2.2], '自石舫船首东望九曲石桥、九狮峰与峰巅卧云室。');

  b.addViewpoint({
    name: '真趣亭览湖石迷宫',
    subtitle: '天下假山王国 · 宽池拱桥与层叠九狮峰',
    description: '自西南池畔退望开阔碧波，九曲青石拱桥卧波映月，隔池尽览朱栏真趣亭、指柏轩与东岸高低错落的太湖石迷宫、卧云室。',
    poeticQuote: '人道我居城市里，我疑身在万山中',
    cameraPos: [-8.4, 2.25, 8.6],
    lookAt: [4.4, 2.2, -2.6],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '南门月洞框景',
    subtitle: '圆洞探禅林石趣',
    description: '由园门圆洞望向开阔荷池、丹枫古梅、九曲石桥、真趣亭与九狮太湖石迷宫。',
    cameraPos: [-0.24, 1.40, 22.72],
    lookAt: [2.0, 1.95, -2.5],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '石舫东望九狮桥影',
    subtitle: '临水画舫 · 九曲拱桥倒影',
    description: '立于西岸石舫南畔东望碧池，九曲石桥飞拱映水，对岸真趣亭、银灰九狮峰与卧云室历历在目。',
    poeticQuote: '苍松翠竹真佳客，明月清风是故人',
    cameraPos: [-7.2, 2.1, 2.2],
    lookAt: [7.6, 2.2, -2.4],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '立雪堂高览石林全景',
    subtitle: '东北俯瞰假山王国全貌',
    description: '由东北角高处纵览狮子林碧波环池、太湖石峰迷宫、石舫与连绵西碑廊。',
    cameraPos: [14.8, 10.6, -15.2],
    lookAt: [-1.0, 1.8, 1.0],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 7. 艺圃 (Garden of Cultivation) — 浴鸥池 + 延光阁水榭 + 乳鱼亭 + 芹庐月门 */
function buildYipu(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('yp', 24, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Ming-Dynasty Mirror Pool 浴鸥池 & Precision Shorelines (24x24, [-18,+18])
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(0, 0.2, 8.6, 6.2, 'water', 0.07, 1.1);
  b.paintEllipseWorld(0.6, 11.4, 10.5, 3.8, 'mound', 0.1, 2.2);

  // Guarantee open water under 延光阁 front piers (-2.2, -5.15 => r=8, c=10) & dry paving for rear (-2.2, -8.57 => r=6)
  b.fillRect(8, 8, 9, 13, 'water');
  b.fillRect(5, 6, 7, 15, 'paving');

  // Precision-grounded abutments & open bay for 渡鱼桥 (-7.2, 4.4, rot: 24, scale: 0.85)
  // endA (-9.45, 5.40 => c=5, r=15) on West shore; endB (-4.95, 3.40 => c=8, r=14) on South rock jetty; center (-7.2, 4.4 => c=7, r=14) over water!
  b.fillRect(14, 6, 15, 7, 'water');
  b.fillRect(14, 4, 16, 5, 'paving');
  b.fillRect(14, 8, 16, 9, 'paving');

  b.addPerimeterWalls({ moonGateOn: 'east', moonGatePlaque: '艺圃清风', latticePattern: 'ice_crack', useCloudWalls: true });

  // -------------------------------------------------------------------------
  // 2. Signature Ming-Dynasty Halls, Pavilions & Secondary Courts
  // -------------------------------------------------------------------------
  b.add('waterside_lounge', -2.2, -6.8, {
    name: '延光阁',
    plaqueText: '延光阁',
    coupletUpper: '一池清波涵远意',
    coupletLower: '半窗修竹伴书声',
    rotation: 0,
    scale: 1.22,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '苏州园林最负盛名的明代大水阁，后半坐岸、前半石柱落水，品茗赏池风致独绝。',
  });
  b.add('hall_main', -2.2, -13.4, {
    name: '博雅堂',
    plaqueText: '博雅堂',
    coupletUpper: '水木清华明代韵',
    coupletLower: '琴书雅集高士风',
    rotation: 0,
    scale: 1.04,
    roofStyle: 'yingshan',
    architecturalNote: '明代文震孟故居主厅，简淡清雅，留存纯正明式木构神韵。',
  });
  b.add('pavilion_square', 10.0, -2.0, {
    name: '乳鱼亭',
    plaqueText: '乳鱼亭',
    rotation: -90,
    scale: 0.94,
    roofStyle: 'zuanjian',
    architecturalNote: '明代原构临水方亭，斗拱简朴清朗，三面环水观鱼。',
  });
  b.add('pavilion_hex', 0.6, 11.4, {
    name: '朝爽亭',
    plaqueText: '朝爽亭',
    yOffset: 0.9,
    rotation: 180,
    scale: 0.96,
    architecturalNote: '立于南岸假山高处，北瞰浴鸥池与延光阁，晨光最爽。',
  });
  b.add('study', 13.4, 13.4, {
    name: '芹庐',
    plaqueText: '芹庐',
    rotation: -140,
    scale: 0.9,
    roofStyle: 'juanpeng',
    architecturalNote: '园中园雅院书斋，透过圆洞月门框收浴鸥池与延光阁。',
  });
  // Secondary Ming courts grounding NE, SW & NW corners!
  b.add('study', 10.6, -12.6, {
    name: '思敬居',
    plaqueText: '思敬居',
    rotation: -32,
    scale: 0.9,
    roofStyle: 'juanpeng',
    architecturalNote: '东北书轩，与博雅堂、乳鱼亭曲廊相通，端肃清静。',
  });
  b.add('study', -12.0, 11.4, {
    name: '浴鸥小院',
    plaqueText: '浴鸥',
    rotation: 135,
    scale: 0.88,
    roofStyle: 'juanpeng',
    architecturalNote: '西南水巷隐逸小院，化用杜甫「天地一沙鸥」之意。',
  });
  b.add('study', -6.8, 15.0, {
    name: '思嗜轩',
    plaqueText: '思嗜轩',
    rotation: 180,
    scale: 0.86,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '西南静雅书轩，背倚池南土石假山、邻接浴鸥小院，古雅恬淡。',
  });
  b.add('pavilion_half', -15.0, -12.2, {
    name: '香草居',
    plaqueText: '香草居',
    rotation: 90,
    scale: 0.88,
    architecturalNote: '西北依壁半亭，翠竹掩映，收束响月廊北端。',
  });

  // -------------------------------------------------------------------------
  // 3. Continuous Connected Corridors, 芹庐 Moon Gate Wall & 渡香桥
  // -------------------------------------------------------------------------
  b.add('gate_moon', 8.8, 7.2, { name: '芹庐月门', plaqueText: '芹庐', rotation: 35, scale: 0.95 });
  b.add('wall_lattice', 5.4, 9.6, { name: '芹庐西花墙', rotation: 35, scale: 0.88, latticePattern: 'ice_crack' });
  b.add('wall_lattice', 12.2, 4.8, { name: '芹庐东花墙', rotation: 35, scale: 0.88, latticePattern: 'begonia' });

  // Continuous West 响月廊 chain (延光阁 -> 响月廊 -> 浴鸥小院)
  b.add('corridor_corner', -12.6, -7.2, { name: '响月北转廊', rotation: 0, scale: 0.96 });
  b.add('corridor_straight', -12.6, -2.0, { name: '响月廊北段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', -12.6, 3.0, { name: '响月廊南段', rotation: 90, scale: 1.02 });
  b.add('corridor_corner', -12.6, 8.2, { name: '响月南转廊', rotation: 90, scale: 0.96 });
  // North & East connecting galleries (博雅堂 <-> 思敬居 <-> 乳鱼亭)
  b.add('corridor_straight', 4.6, -12.8, { name: '博雅东廊', rotation: 0, scale: 0.94 });
  b.add('corridor_straight', 12.2, -7.2, { name: '东岸鱼乐廊', rotation: 90, scale: 0.95 });

  b.add('bridge_arch', -7.2, 4.4, {
    name: '渡香桥',
    rotation: 24,
    scale: 0.85,
    architecturalNote: '艺圃名桥，低贴浴鸥池面轻跨水湾，步过即入芹庐与南岸山林。',
  });

  // -------------------------------------------------------------------------
  // 4. South-Bank Cliff Rockeries (Zero Building Overlaps) & Ming Flora
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', -5.4, 10.6, { name: '池南土石假山', yOffset: 0.45, scale: 1.02 });
  b.add('rock_taihu_peak', 5.4, 12.6, { name: '池南太湖峰', yOffset: 0.35, scale: 0.98 });
  b.add('rock_scatter', 8.6, 2.8, { name: '乳鱼岸石', scale: 0.9 });
  b.add('rock_taihu_peak', 5.0, -8.8, { name: '北庭湖石', scale: 0.92 });

  b.add('lotus_pond', -1.8, 0.2, { scale: 1.18 });
  b.add('lotus_pond', 3.8, 1.4, { scale: 1.08 });
  b.add('lotus_pond', 2.2, -3.2, { scale: 1.02 });
  b.add('tree_pine', -10.2, 15.2, { scale: 1.18 });
  b.add('tree_maple', 5.6, -9.8, { scale: 1.15 });
  b.add('tree_willow', -9.4, -3.4, { scale: 1.14 });
  b.add('tree_willow', 11.0, 3.6, { scale: 1.12 });
  b.add('tree_osmanthus', -9.2, -13.2, { scale: 1.08 });
  b.add('tree_plum', 14.2, -14.0, { scale: 1.06 });
  b.add('tree_magnolia', -14.8, 6.2, { scale: 1.08 });
  b.add('bamboo_grove', 14.8, 3.6, { scale: 1.15 });
  b.add('bamboo_grove', 15.6, 15.2, { scale: 1.14 });
  b.add('bamboo_grove', -15.2, -6.5, { scale: 1.14 });
  b.add('plant_banana', 15.0, 9.2, { scale: 1.02 });
  b.add('plant_banana', -14.6, 14.6, { scale: 1.0 });

  b.add('lantern_stone', 4.2, -6.2, { scale: 0.95 });
  b.add('lantern_stone', -5.4, -6.2, { scale: 0.94 });
  b.add('lantern_stone', 7.4, -0.6, { scale: 0.92 });
  b.add('lantern_stone', -8.8, 7.6, { scale: 0.92 });
  b.add('lantern_stone', 12.8, 0.2, { scale: 0.94 });
  b.add('stone_table', 12.6, 8.8, { scale: 0.9 });
  b.add('stone_table', -8.8, -10.0, { scale: 0.9 });

  b.tourPath = [
    [13.8, 0], [10.0, -2.0], [12.2, -7.2], [4.6, -10.2], [-2.2, -8.5],
    [-12.6, -7.2], [-12.6, 3.0], [-9.4, 5.4], [-7.2, 4.4], [-4.9, 3.4],
    [0.6, 11.4], [8.8, 7.2], [11.4, 9.6],
  ];
  b.paintPath([[14.2, 0], [10.0, -2.0], [12.2, -12.6], [-2.2, -10.8], [-12.6, -7.2], [-12.6, 8.2], [-9.4, 5.4]], 'path', 0.95);
  b.paintPath([[-4.9, 3.4], [0.6, 9.8], [8.8, 7.2], [11.8, 10.6]], 'path', 0.95);

  b.addSightline('延光阁南望朝爽山林', '对景', [-2.2, 2.0, -5.6], [0.6, 2.8, 11.4], '明代开朗水池空间典范，北阁对南山，毫无琐碎堆砌。');
  b.addSightline('芹庐月门框浴鸥池', '框景', [11.05, 1.48, 10.4], [0.5, 1.75, -4.6], '透过芹庐圆洞门遥望满池碧波与延光阁修长檐线。');
  b.addSightline('乳鱼亭西望响月廊', '对景', [8.0, 2.0, -2.0], [-12.6, 2.2, -1.5], '明代乳鱼亭横望浴鸥池与西岸响月长廊。');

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
    cameraPos: [11.05, 1.48, 10.4],
    lookAt: [0.5, 1.75, -4.6],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '乳鱼亭明构观池',
    subtitle: '三面临水 · 渡香桥与响月廊',
    description: '自东岸乳鱼亭畔西望开阔浴鸥池，渡香石桥稳跨西南碧湾，响月廊贯通南北。',
    poeticQuote: '水木清华明代韵，琴书雅集高士风',
    cameraPos: [7.6, 2.1, -1.6],
    lookAt: [-7.2, 1.9, 1.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '博雅东廊俯赏明园',
    subtitle: '东北高览全池疏朗构图',
    description: '高览艺圃开朗澄明之明代水池格局、延光阁修长飞檐与南岸山林亭影。',
    cameraPos: [13.2, 9.6, -12.8],
    lookAt: [-1.0, 1.5, 1.5],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 8. 耦园 (Couple's Garden Retreat) — 东西双园并置 + 城曲草堂 + 苏州第一黄石假山 */
function buildOuyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('oy', 28, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Open East Gorge Pond 受月池, West Quiet Pool & Grounded Bridges/Piers (28x28)
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(11.4, 2.2, 5.4, 8.6, 'water', 0.1, 2.2);
  b.paintEllipseWorld(-11.8, 3.2, 4.0, 4.2, 'water', 0.1, 3.5);
  // Moss collar around NE yellow-stone mountain mound so paving tiles never stretch onto slopes
  b.paintEllipseWorld(13.2, -8.8, 7.6, 6.2, 'moss', 0.12, 1.4);
  b.paintEllipseWorld(13.2, -9.0, 6.4, 5.0, 'mound', 0.14, 1.4);

  // Guarantee open water under 山水间 front piers (11.6, 11.1 => r=21, c=21) & dry paving for rear (11.6, 13.8 => r=23)
  b.fillRect(20, 20, 21, 22, 'water');
  b.fillRect(22, 18, 25, 24, 'paving');

  // Precision-grounded abutments & open gorge channel for 受月石桥 (11.4, -0.4, rot: 0, scale: 0.88)
  // endA (8.85, -0.4 => c=19, r=13) on West shore; center (11.4, -0.4 => c=21, r=13) over water; endB (13.95, -0.4 => c=23, r=13) on East shore!
  b.fillRect(11, 20, 16, 22, 'water');
  b.fillRect(12, 18, 14, 19, 'paving');
  b.fillRect(12, 23, 14, 25, 'paving');

  b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '耦园住佳偶', latticePattern: 'begonia', useCloudWalls: true });

  // -------------------------------------------------------------------------
  // 2. Central Residential Axis separating East & West Gardens
  // -------------------------------------------------------------------------
  b.add('hall_main', 0, -2.2, {
    name: '城曲草堂',
    plaqueText: '城曲草堂',
    coupletUpper: '耦园住佳耦',
    coupletLower: '城曲筑诗城',
    rotation: 0,
    scale: 1.1,
    roofStyle: 'xieshan',
    architecturalNote: '中轴主厅堂，东揽黄石高山瀑布、西通书斋竹院，取「耦」字双园佳偶之意。',
  });
  b.add('hall_main', 0, 10.6, {
    name: '载酒堂',
    plaqueText: '载酒堂',
    rotation: 0,
    scale: 0.98,
    roofStyle: 'yingshan',
  });
  b.add('tower', 0, -14.2, {
    name: '双照楼',
    plaqueText: '双照楼',
    rotation: 0,
    scale: 0.94,
    architecturalNote: '中轴北端二层重楼，夫妇清夜登楼共赏城河月色。',
  });

  // Continuous Central Partition Walls framing East & West Garden entrances
  b.add('wall_white', -5.2, -13.5, { rotation: 90, scale: 1.04 });
  b.add('wall_white', -5.2, -8.5, { rotation: 90, scale: 1.04 });
  b.add('gate_moon', -5.2, -1.5, { name: '西园月门', plaqueText: '织帘', rotation: 90, scale: 1.0 });
  b.add('wall_lattice', -5.2, 4.5, { rotation: 90, latticePattern: 'begonia', scale: 1.04 });
  b.add('wall_white', -5.2, 10.5, { rotation: 90, scale: 1.04 });
  b.add('wall_lattice', 5.2, -13.5, { rotation: 90, latticePattern: 'ice_crack', scale: 1.04 });
  b.add('wall_lattice', 5.2, -8.5, { rotation: 90, latticePattern: 'ice_crack', scale: 1.04 });
  b.add('wall_lattice', 5.2, -2.5, { rotation: 90, latticePattern: 'begonia', scale: 1.04 });
  b.add('gate_begonia', 5.2, 4.5, { name: '东园花门', plaqueText: '山水间', rotation: -90, scale: 1.0 });
  b.add('wall_lattice', 5.2, 10.5, { rotation: 90, latticePattern: 'ice_crack', scale: 1.04 });

  // -------------------------------------------------------------------------
  // 3. EAST GARDEN: Suzhou's Greatest Yellow-Stone Rockery Mountain (Zero Overlap & Grounded!)
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', 10.2, -7.8, {
    name: '耦园黄石假山',
    label: '东园黄石假山 · 留云岫',
    yOffset: 0.42,
    rotation: 145,
    scale: 1.22,
    rockeryType: '黄石',
    architecturalNote: '苏州园林黄石假山第一精品，绝壁千仞、石蹬蜿蜒，直插受月池碧波。',
  });
  b.add('rock_yellow_hill', 16.8, -4.6, { name: '东崖配峰', yOffset: 0.25, rotation: -120, scale: 0.98, rockeryType: '黄石' });
  b.add('rock_scatter', 13.8, -5.0, { name: '黄石山麓驳岸', yOffset: -0.05, rotation: 22, scale: 0.92, rockeryType: '黄石' });
  b.add('pavilion_square', 15.8, -11.8, {
    name: '望月亭',
    plaqueText: '望月亭',
    yOffset: 1.35,
    rotation: -24,
    scale: 0.94,
    architecturalNote: '高踞耦园东山东北峰台之上的四角方亭，与黄石绝壁相依而零遮挡，俯瞰受月池。',
  });
  b.add('waterside_lounge', 11.6, 12.6, {
    name: '山水间',
    plaqueText: '山水间',
    coupletUpper: '卧石听涛满衫松色',
    coupletLower: '开门看雨一片蕉声',
    rotation: 180,
    scale: 1.02,
    architecturalNote: '东园南水阁，后半坐岸、前半石柱架于受月池上，直面雄伟黄石假山绝壁。',
  });
  b.add('tower', 17.6, 9.6, { name: '魁星阁', plaqueText: '魁星阁', rotation: -90, scale: 0.92 });
  b.add('study', 16.4, 16.8, {
    name: '还砚斋',
    plaqueText: '还砚斋',
    rotation: -145,
    scale: 0.88,
    roofStyle: 'juanpeng',
    timberFinish: 'chestnut',
    architecturalNote: '东园南院书斋，以清代沈秉成失而复得珍砚典故命名，与山水间、魁星阁围合成静谧雅庭。',
  });
  b.add('study', 16.8, 2.8, {
    name: '听橹楼',
    plaqueText: '听橹楼',
    rotation: -90,
    scale: 0.94,
    roofStyle: 'juanpeng',
    architecturalNote: '东园临河小轩，东听姑苏城河摇橹声、西赏受月石桥。',
  });
  b.add('bridge_arch', 11.4, -0.4, { name: '受月石桥', rotation: 0, scale: 0.88 });

  // Connected East Garden Corridor Chain (听橹楼 <-> 魁星阁 & 东园花门 <-> 山水间)
  b.add('corridor_straight', 17.4, 6.2, { name: '东岸听橹廊', rotation: 90, scale: 0.82 });
  b.add('corridor_straight', 6.6, 12.0, { name: '东园西曲廊', rotation: 90, scale: 0.92 });
  b.add('corridor_corner', 6.6, 16.4, { name: '山水间转廊', rotation: 90, scale: 0.88 });

  // -------------------------------------------------------------------------
  // 4. WEST GARDEN: Scholar's Quiet Retreat (织帘老屋, 藏书楼, 吾爱亭, 西园湖石假山 & 筠廊)
  // -------------------------------------------------------------------------
  b.add('study', -12.2, -6.5, {
    name: '织帘老屋',
    plaqueText: '织帘老屋',
    rotation: 0,
    scale: 0.98,
    roofStyle: 'juanpeng',
    architecturalNote: '沈秉成与严永华伉俪读书吟诗之西园书斋。',
  });
  b.add('tower', -12.6, -14.4, { name: '藏书楼', plaqueText: '藏书楼', rotation: 0, scale: 0.96 });
  b.add('pavilion_hex', -12.0, 11.8, { name: '吾爱亭', plaqueText: '吾爱亭', rotation: 180, scale: 0.94 });
  b.add('rock_taihu_peak', -11.8, -1.6, {
    name: '西园湖石假山',
    label: '西园湖石假山',
    scale: 1.1,
    rockeryType: '太湖石',
    architecturalNote: '西园庭院精巧太湖石叠山，与东园雄浑黄石假山形成刚柔并济之绝妙对比。',
  });
  b.add('rock_scatter', -7.6, 12.8, { name: '吾爱庭石', scale: 0.86 });

  // Continuous West Garden 筠廊 chain (藏书楼 -> 西壁筠廊 -> 吾爱亭)
  b.add('corridor_corner', -17.4, -10.8, { name: '筠廊北转角', rotation: 0, scale: 0.96 });
  b.add('corridor_straight', -17.4, -5.6, { name: '西园筠廊北段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', -17.4, -0.6, { name: '西园筠廊中段', rotation: 90, scale: 1.02 });
  b.add('corridor_straight', -17.4, 4.4, { name: '西园筠廊南段', rotation: 90, scale: 1.02 });
  b.add('corridor_corner', -17.4, 9.6, { name: '筠廊南转角', rotation: 90, scale: 0.96 });

  // -------------------------------------------------------------------------
  // 5. Four-Season Flora & Courtyard Lanterns (ZERO Willow/Tree Occlusion in VP1!)
  // -------------------------------------------------------------------------
  b.add('lotus_pond', 11.2, 4.2, {
    name: '受月池',
    label: '受月池 · 东园清波',
    scale: 1.06,
    architecturalNote: '耦园东园黄石假山前狭长池水，月色入池如承清辉，与受月石桥、山水间相映。',
  });
  b.add('lotus_pond', 10.6, 7.6, { scale: 1.0 });
  b.add('tree_pine', 9.2, -13.4, { yOffset: 0.65, scale: 1.2 });
  b.add('tree_pine', 17.6, -16.8, { scale: 1.18 });
  b.add('tree_maple', 17.6, -7.2, { scale: 1.14 });
  b.add('tree_willow', 14.8, 6.2, { name: '东岸垂柳', scale: 1.08 });
  b.add('tree_plum', -15.2, -1.2, { scale: 1.12 });
  b.add('tree_magnolia', -8.2, -11.5, { scale: 1.12 });
  b.add('tree_osmanthus', -8.8, 8.2, { scale: 1.1 });
  b.add('tree_osmanthus', 9.8, 17.4, { scale: 1.12 });
  b.add('bamboo_grove', -17.6, 15.6, { scale: 1.18 });
  b.add('bamboo_grove', -17.6, -16.6, { scale: 1.16 });
  b.add('bamboo_grove', 18.8, 12.8, { scale: 1.14 });
  b.add('plant_banana', 7.8, 15.6, { scale: 1.04 });
  b.add('plant_banana', -15.0, 14.8, { scale: 1.0 });

  b.add('lantern_stone', 7.4, 6.2, { scale: 0.92 });
  b.add('lantern_stone', -8.8, -2.5, { scale: 0.94 });
  b.add('lantern_stone', -2.8, 4.2, { scale: 0.94 });
  b.add('lantern_stone', 2.8, 6.6, { scale: 0.94 });
  b.add('lantern_stone', 14.6, 5.2, { scale: 0.92 });
  b.add('lantern_stone', -2.8, 17.4, { scale: 0.94 });
  b.add('stone_table', -8.8, -6.2, { scale: 0.92 });
  b.add('stone_table', 11.8, 16.8, { scale: 0.92 });

  b.tourPath = [
    [0, 17.5], [0, 5.8], [5.2, 4.5], [8.8, -0.4], [11.4, -0.4], [14.0, -0.4],
    [11.6, 15.2], [0, -6.5], [-5.2, -1.5], [-12.2, -3.5], [-17.4, 4.4], [-12.0, 9.2],
  ];
  b.paintPath([[0, 18.0], [0, -10.5]], 'path', 1.0);
  b.paintPath([[0, 4.5], [8.6, -0.4]], 'path', 0.95);
  b.paintPath([[14.0, -0.4], [16.8, 2.8], [17.2, 12.8], [11.6, 15.8], [6.6, 16.4], [6.6, 4.5]], 'path', 0.95);
  b.paintPath([[0, -1.5], [-5.2, -1.5], [-12.2, -3.5], [-17.4, -10.8], [-17.4, 9.6], [-12.0, 10.6]], 'path', 0.95);

  b.addSightline('山水间仰望黄石绝壁', '对景', [8.6, 2.2, 9.4], [12.4, 3.0, -7.2], '隔开阔受月池仰赏苏州第一黄石假山、听橹楼与峰巅望月亭。');
  b.addSightline('海棠花门入东园', '框景', [1.0, 1.48, 5.4], [13.2, 2.15, 2.7], '穿过中东隔墙海棠门，受月池荷影、听橹楼与黄石山景豁然入框。');
  b.addSightline('西园月门窥织帘', '框景', [-2.2, 1.65, -1.5], [-12.2, 2.2, -6.5], '西穿满月门洞，织帘老屋与藏书楼竹韵清幽。');

  b.addViewpoint({
    name: '受月池仰观黄石假山',
    subtitle: '苏州第一黄石绝壁 · 东园奇观',
    description: '由山水间池畔退望开阔受月池镜波，受月石桥卧波倒影，右映临水听橹楼，北对雄浑峭拔的耦园黄石绝壁与峰巅望月亭。',
    poeticQuote: '耦园住佳偶，城曲筑诗城',
    cameraPos: [8.8, 2.2, 9.4],
    lookAt: [12.4, 2.75, -6.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '东园海棠门框景',
    subtitle: '双园转换之诗意门框',
    description: '立于中轴花门西侧，透过海棠门洞窥见东园受月碧波、听橹楼与苍劲黄石峰。',
    cameraPos: [1.0, 1.48, 5.4],
    lookAt: [13.2, 2.15, 2.7],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '西园织帘书院清韵',
    subtitle: '伉俪藏书 · 筠廊竹石',
    description: '立于西园吾爱亭畔北望太湖石峰、织帘老屋、藏书楼与西壁筠廊。',
    poeticQuote: '卧石听涛满衫松色，开门看雨一片蕉声',
    cameraPos: [-8.6, 2.2, 7.6],
    lookAt: [-12.8, 2.4, -7.5],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '魁星阁俯瞰东西双园',
    subtitle: '高阁纵览一宅两园格局',
    description: '自东南魁星阁高处俯瞰受月池黄石绝壁、中轴城曲草堂与西园幽院。',
    cameraPos: [15.5, 11.8, 14.8],
    lookAt: [-1.0, 1.8, -2.5],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** 9. 退思园 (Retreat & Reflection Garden, 吴江同里) — 畹芗楼/坐春望月楼/清风月洞门 + 贴水园 + 闹红一舸 (12/12 官方景点) */
function buildTuisiyuan(garden: GardenRecord): GardenBlueprint {
  const b = new BlueprintBuilder('tsy', 30, 1.5, 'paving');

  // -------------------------------------------------------------------------
  // 1. Broad Elongated East-West Water Pond & Precision Grounding (30x30, world [-22.5,+22.5], +1 shift from 28x28)
  // -------------------------------------------------------------------------
  b.paintEllipseWorld(0, 0.5, 13.0, 5.8, 'water', 0.08, 1.9);
  b.paintEllipseWorld(14.8, -4.6, 4.2, 3.8, 'mound', 0.12, 3.3);

  // Guarantee open water under 闹红一舸 mid/prow & dry paving for stern
  b.fillRect(16, 8, 18, 11, 'water');
  b.fillRect(19, 5, 21, 7, 'paving');

  // Guarantee open water under 菰雨生凉轩 front piers & dry paving for rear
  b.fillRect(11, 18, 13, 21, 'water');
  b.fillRect(8, 18, 10, 21, 'paving');

  // Precision-grounded abutments & open channel for 天桥水廊 (11.4, 2.2, rot: 86, scale: 0.96)
  b.fillRect(15, 21, 17, 23, 'water');
  b.fillRect(12, 21, 14, 24, 'paving');
  b.fillRect(18, 20, 20, 24, 'paving');

  // Precision-grounded abutments & open cove for 贴水曲桥 (-2.2, 5.2, rot: 6, scale: 1.0)
  b.fillRect(17, 12, 19, 14, 'water');
  b.fillRect(18, 10, 20, 11, 'paving');
  b.fillRect(18, 15, 20, 16, 'paving');

  b.addPerimeterWalls({ moonGateOn: 'west', moonGatePlaque: '清风门', latticePattern: 'rhombus', useCloudWalls: true });

  // -------------------------------------------------------------------------
  // 2. Inner Residence Transition (畹芗楼, 坐春望月楼, 清风月洞门) & Water-Hugging Ensemble (12/12)
  // -------------------------------------------------------------------------
  b.add('hall_main', -1.5, -9.2, {
    name: '退思草堂',
    plaqueText: '退思草堂',
    coupletUpper: '进思尽忠退思补过',
    coupletLower: '仰观宇宙俯察品类',
    rotation: 0,
    scale: 1.12,
    roofStyle: 'xieshan',
    architecturalNote: '全园核心主厅，紧贴水面平卧北岸，如浮水上，尽得「贴水园」之神髓。',
  });
  b.add('stone_boat', -9.2, 4.8, {
    name: '闹红一舸',
    plaqueText: '闹红一舸',
    rotation: 26,
    scale: 1.06,
    timberFinish: 'nanmu',
    visualVariant: 'floating_boat_tuisiyuan',
    architecturalNote: '退思园招牌旱船石舫，贴水低卧，船首直探满池红莲深处，取姜夔「闹红一舸」词境。',
  });
  b.add('tower', -14.6, -8.2, {
    name: '揽胜阁',
    plaqueText: '揽胜阁',
    rotation: 25,
    scale: 0.96,
    architecturalNote: '五边形意象之高阁，凭栏尽收退思池东西全幅画卷。',
  });
  b.add('tower', -17.8, 12.2, {
    name: '畹芗楼',
    plaqueText: '畹芗楼',
    rotation: 90,
    scale: 0.92,
    roofStyle: 'yingshan',
    timberFinish: 'chestnut',
    visualVariant: 'courtyard_hall',
    architecturalNote: '退思园中部内宅二层主楼，坐镇西翼内庭，与东部贴水园借清风月洞门自然过渡。',
  });
  b.add('tower', -18.0, -15.4, {
    name: '坐春望月楼',
    plaqueText: '坐春望月楼',
    rotation: 36,
    scale: 0.92,
    roofStyle: 'xieshan',
    timberFinish: 'chestnut',
    architecturalNote: '中庭过渡区二层花楼，书画待客之余南望春庭、东览水月。',
  });
  b.add('gate_moon', -16.2, -1.8, {
    name: '清风月洞门',
    plaqueText: '清风',
    rotation: -90,
    scale: 0.96,
    architecturalNote: '退思园宅园分界名门，题额「清风」，穿门即豁然得见贴水碧池与闹红一舸。',
  });
  b.add('waterside_lounge', 7.2, -6.2, {
    name: '菰雨生凉轩',
    plaqueText: '菰雨生凉',
    coupletUpper: '一水护田将绿绕',
    coupletLower: '两山排闼送青来',
    rotation: -12,
    scale: 0.96,
    roofStyle: 'juanpeng',
    architecturalNote: '水香榭下层临水花榭，后坐北岸、前柱入水，夏雨听荷清凉绝伦。',
  });
  b.add('pavilion_hex', 15.4, -3.6, {
    name: '眠云亭',
    plaqueText: '眠云亭',
    yOffset: 0.95,
    rotation: -45,
    scale: 0.92,
    architecturalNote: '东岸山台六角亭，卧看云影落池。',
  });
  b.add('study', 8.2, 10.2, {
    name: '岁寒居',
    plaqueText: '岁寒居',
    rotation: 180,
    scale: 0.96,
    roofStyle: 'juanpeng',
    architecturalNote: '池南书轩，周边广植松竹梅「岁寒三友」。',
  });
  b.add('pavilion_half', -1.2, 10.2, {
    name: '辛台',
    plaqueText: '琴房',
    rotation: 180,
    scale: 0.98,
  });
  // Secondary courts anchoring SW & SE corners
  b.add('study', -17.8, 5.2, {
    name: '桂花厅',
    plaqueText: '桂花厅',
    rotation: 90,
    scale: 0.86,
    roofStyle: 'juanpeng',
    architecturalNote: '西院古桂花厅，承接清风月洞门与闹红一舸画舫。',
  });
  b.add('study', 15.6, 11.2, {
    name: '退思琴室',
    plaqueText: '琴室',
    rotation: -135,
    scale: 0.88,
    roofStyle: 'juanpeng',
    architecturalNote: '东南静雅琴轩，连接天桥水廊与九曲回廊。',
  });

  // -------------------------------------------------------------------------
  // 3. Precision Water Corridor 天桥, 贴水曲桥 & Continuous Nine-Turn Galleries
  // -------------------------------------------------------------------------
  b.add('corridor_water', 11.4, 2.2, {
    name: '天桥水廊',
    plaqueText: '天桥',
    rotation: 86,
    scale: 0.96,
    timberFinish: 'chestnut',
    architecturalNote: '跨东池之双坡水廊，南北两端稳锚青石岸台。',
  });
  b.add('bridge_zigzag', -2.2, 5.2, { name: '贴水曲桥', rotation: 6, scale: 1.0 });

  // Continuous South Corridor Chain (桂花厅 -> 南岸九曲回廊 -> 退思琴室)
  b.add('corridor_straight', -12.4, 9.6, { name: '西岸闹红廊', rotation: 90, scale: 1.0 });
  b.add('corridor_corner', -12.4, 14.8, { name: '西南转廊', rotation: 90, scale: 0.98 });
  b.add('corridor_straight', -7.2, 14.8, { name: '南岸曲廊西段', rotation: 0, scale: 1.04 });
  b.add('corridor_straight', -2.2, 14.8, { name: '南岸曲廊中段', rotation: 0, scale: 1.04 });
  b.add('corridor_straight', 2.8, 14.8, { name: '南岸曲廊东段', rotation: 0, scale: 1.04 });
  b.add('corridor_straight', 7.8, 14.8, { name: '岁寒南廊', rotation: 0, scale: 1.04 });
  b.add('corridor_corner', 13.0, 14.8, { name: '东南转廊', rotation: 180, scale: 0.98 });

  // Continuous North Backdrop Corridor Chain behind 退思草堂 (揽胜阁 -> 北廊 -> 东隅云山)
  b.add('corridor_corner', -13.6, -15.4, { name: '揽胜北转廊', rotation: 0, scale: 0.96 });
  b.add('corridor_straight', -8.8, -15.4, { name: '北廊西段', rotation: 0, scale: 1.04 });
  b.add('corridor_straight', -3.8, -15.4, { name: '北廊中段', rotation: 0, scale: 1.04 });
  b.add('corridor_straight', 1.2, -15.4, { name: '北廊东段', rotation: 0, scale: 1.04 });
  b.add('corridor_straight', 6.2, -15.4, { name: '水香北廊', rotation: 0, scale: 1.04 });
  b.add('corridor_corner', 11.4, -15.4, { name: '东北转廊', rotation: -90, scale: 0.96 });

  // -------------------------------------------------------------------------
  // 4. Layered Rockeries (Zero Building Overlaps) & 岁寒三友 + 满池红莲
  // -------------------------------------------------------------------------
  b.add('rock_yellow_hill', 14.2, -10.6, { name: '东隅云山', yOffset: 0.35, scale: 1.04 });
  b.add('rock_taihu_peak', -8.2, -11.6, { name: '揽胜湖石峰', scale: 1.0 });
  b.add('rock_scatter', 3.4, 7.6, { name: '辛台岸石', scale: 0.92 });
  b.add('rock_taihu_peak', 16.4, -14.8, { name: '东北孤峰', scale: 0.96 });

  b.add('lotus_pond', -4.4, 0.2, { scale: 1.24 });
  b.add('lotus_pond', 3.8, -0.4, { scale: 1.22 });
  b.add('lotus_pond', 6.4, 2.2, { scale: 1.1 });
  b.add('tree_pine', 11.8, 12.2, { name: '岁寒古松', scale: 1.18 });
  b.add('bamboo_grove', 4.2, 11.6, { name: '岁寒修竹', scale: 1.18 });
  b.add('tree_plum', 12.8, 7.8, { name: '岁寒古梅', scale: 1.12 });
  b.add('tree_willow', -13.6, 1.8, { name: '退思岸柳', scale: 1.18 });
  b.add('tree_willow', 9.2, 6.2, { scale: 1.12 });
  b.add('tree_maple', 17.6, 2.2, { scale: 1.15 });
  b.add('tree_maple', -19.2, -8.2, { scale: 1.14 });
  b.add('tree_osmanthus', -6.8, 11.4, { name: '桂花厅丹桂', scale: 1.12 });
  b.add('tree_magnolia', 17.6, -11.2, { scale: 1.12 });
  b.add('bamboo_grove', -18.8, 18.2, { scale: 1.16 });
  b.add('bamboo_grove', 18.8, 17.8, { scale: 1.16 });
  b.add('bamboo_grove', -18.8, -19.2, { scale: 1.16 });
  b.add('plant_banana', -10.8, 11.6, { scale: 1.02 });

  b.add('lantern_stone', -4.5, -6.5, { scale: 0.95 });
  b.add('lantern_stone', 3.5, -6.5, { scale: 0.95 });
  b.add('lantern_stone', -5.4, 6.8, { scale: 0.92 });
  b.add('lantern_stone', 1.2, 7.2, { scale: 0.92 });
  b.add('lantern_stone', 13.4, 6.8, { scale: 0.92 });
  b.add('lantern_stone', -15.2, 2.6, { scale: 0.94 });
  b.add('stone_table', 5.2, 12.2, { scale: 0.94 });
  b.add('stone_table', -9.8, -8.8, { scale: 0.92 });

  b.tourPath = [
    [-19.2, 0], [-16.2, -1.8], [-14.2, -5.8], [-1.5, -6.8], [7.2, -6.2], [11.6, -1.4], [11.4, 2.2],
    [11.2, 5.8], [8.2, 12.6], [1.0, 5.4], [-2.2, 5.2], [-5.3, 5.0], [-12.4, 9.6],
  ];
  b.paintPath([[-19.8, 0], [-16.2, -1.8], [-13.6, -15.4], [11.4, -15.4], [11.6, -1.4]], 'path', 0.95);
  b.paintPath([[11.2, 5.8], [13.0, 14.8], [-12.4, 14.8], [-12.4, 6.5], [-5.3, 5.2]], 'path', 0.95);
  b.paintPath([[1.0, 5.6], [3.4, 10.6], [8.2, 12.6]], 'path', 0.95);

  b.addSightline('退思草堂望闹红一舸', '对景', [-1.5, 2.0, -6.5], [-9.2, 2.0, 4.8], '跨池斜望闹红一舸画舫与满池红莲倒影。');
  b.addSightline('西月门框贴水横轴', '框景', [-19.9, 1.46, -1.8], [-2.0, 1.80, -1.8], '一门纵贯退思园东西贴水横向长卷。');
  b.addSightline('菰雨生凉望西舫', '对景', [6.2, 2.0, -4.6], [-9.2, 2.1, 4.8], '自水香榭斜望满池红莲、贴水曲桥与闹红一舸。');

  b.addViewpoint({
    name: '退思池横向贴水画卷',
    subtitle: '贴水精构 · 闹红一舸',
    description: '立于西北水畔东望退思碧波平镜，退思草堂、闹红一舸石舫船首、天桥水廊与眠云亭尽数贴水浮映。',
    poeticQuote: '闹红一舸春水阔，退思草堂竹风清',
    cameraPos: [-10.2, 2.55, -2.6],
    lookAt: [4.8, 1.85, 0.8],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '清风月洞门框景',
    subtitle: '横向理水构图之眼',
    description: '由清风月洞门望入，水廊、贴水曲桥与闹红一舸铺展如江南手卷。',
    cameraPos: [-19.9, 1.46, -1.8],
    lookAt: [-2.0, 1.80, -1.8],
    mode: 'framing',
  });
  b.addViewpoint({
    name: '退思草堂贴水赏荷',
    subtitle: '北岸主厅 · 平镜红莲与画舫',
    description: '立于退思草堂前青石水台平视碧波，满池红莲簇拥闹红一舸石舫与贴水曲桥。',
    poeticQuote: '进思尽忠退思补过，仰观宇宙俯察品类',
    cameraPos: [-1.2, 2.0, -5.0],
    lookAt: [-5.8, 1.8, 4.2],
    mode: 'viewpoint',
  });
  b.addViewpoint({
    name: '眠云亭俯瞰退思横卷',
    subtitle: '东山高亭纵览贴水全园',
    description: '自东隅高亭西望退思池东西全轴，天桥水廊、草堂与揽胜阁尽收眼底。',
    cameraPos: [14.2, 8.8, -8.2],
    lookAt: [-2.5, 1.8, 1.2],
    mode: 'viewpoint',
  });

  return b.build(`bp_${garden.id}`, garden.name, garden.id);
}

/** Major Classic Specialty Builders (strictly matched by garden.id) */
function buildSpecialClassic(garden: GardenRecord): GardenBlueprint | null {
  switch (garden.id) {
    case 'yi-yuan': {
    const b = new BlueprintBuilder('yy', 26, 1.5, 'paving');
    // East Pond + West Garden Paving + East Mound for 螺髻亭 (26x26, world [-19.5, +19.5])
    b.paintEllipseWorld(4.8, 0.2, 7.0, 8.0, 'water', 0.1, 1.6);
    b.paintEllipseWorld(-10.5, 0, 5.5, 13.5, 'paving', 0.06, 0.7);
    b.paintEllipseWorld(13.8, -5.8, 2.8, 2.6, 'mound', 0.08, 1.2);

    // Guarantee open water under 藕香榭 front piers (5.0, -7.4 => r=8, c=16) & dry paving for rear (5.0, -10.3 => r=6)
    b.fillRect(7, 14, 9, 18, 'water');
    b.fillRect(4, 13, 6, 19, 'paving');
    // Guarantee open water under 画舫斋 mid/prow (c=16..19, r=15..17) & dry paving for stern (c=20..23, r=17..20)
    b.fillRect(15, 16, 17, 19, 'water');
    b.fillRect(17, 20, 20, 23, 'paving');
    // Precision-grounded abutments & open cove for 荷塘曲桥 (1.2, 5.2, rot: -32, scale: 0.98)
    // endA (-1.1, 3.2 => c=12, r=15) on West shore; center (1.2, 5.2 => c=13, r=16) over water; endB (3.5, 7.2 => c=15, r=17) on South shore!
    b.fillRect(14, 10, 16, 12, 'paving');
    b.fillRect(15, 13, 17, 14, 'water');
    b.fillRect(17, 14, 19, 16, 'paving');

    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '怡园集锦', latticePattern: 'begonia', useCloudWalls: true });

    // Iconic continuous dividing double-sided corridor (怡园复廊) separating West Halls & East Pond!
    b.add('wall_lattice', -4.6, -12.8, { name: '复廊北花墙', rotation: 90, latticePattern: 'rhombus' });
    b.add('wall_lattice', -4.6, -8.2, { name: '复廊中北花墙', rotation: 90, latticePattern: 'ice_crack' });
    b.add('gate_moon', -4.6, -3.5, { name: '复廊月门', plaqueText: '寻胜', rotation: -90 });
    b.add('wall_lattice', -4.6, 1.4, { name: '复廊中南花墙', rotation: 90, latticePattern: 'begonia' });
    b.add('wall_lattice', -4.6, 6.2, { name: '复廊南花墙', rotation: 90, latticePattern: 'swastika' });

    b.add('corridor_corner', -2.4, -12.4, { name: '复廊北转角', rotation: 0, scale: 0.96 });
    b.add('corridor_straight', -2.4, -7.2, { name: '集锦复廊北段', rotation: 90, scale: 1.04 });
    b.add('corridor_straight', -2.4, -2.2, { name: '集锦复廊中段', rotation: 90, scale: 1.04 });
    b.add('corridor_straight', -2.4, 2.8, { name: '集锦复廊南段', rotation: 90, scale: 1.04 });
    b.add('corridor_straight', -2.4, 7.8, { name: '集锦复廊尽段', rotation: 90, scale: 1.04 });
    b.add('corridor_corner', -2.4, 13.0, { name: '复廊南转角', rotation: 90, scale: 0.96 });
    b.add('corridor_straight', 2.8, 13.0, { name: '东池南游廊', rotation: 0, scale: 1.02 });
    // West Garden perimeter gallery linking 拜石轩 -> 碧梧栖凤馆 -> 坡仙琴馆
    b.add('corridor_corner', -15.6, -13.2, { name: '西院北转廊', rotation: 0, scale: 0.94 });
    b.add('corridor_straight', -15.6, -8.2, { name: '西院花帖廊北', rotation: 90, scale: 1.0 });
    b.add('corridor_straight', -15.6, 6.4, { name: '西院花帖廊南', rotation: 90, scale: 1.0 });
    b.add('corridor_corner', -15.6, 11.4, { name: '西院南转廊', rotation: 90, scale: 0.94 });

    // West Garden Halls + East Garden Waterside Ensemble
    b.add('hall_main', -10.8, -8.4, { name: '拜石轩', plaqueText: '拜石轩', coupletUpper: '静坐参众妙', coupletLower: '法谭适我情', rotation: 90, scale: 0.98, architecturalNote: '西园核心四面观景轩，化用米芾拜石之典。' });
    b.add('hall_mandarin', -10.8, 5.4, { name: '碧梧栖凤馆', plaqueText: '碧梧栖凤', rotation: 90, scale: 0.96 });
    b.add('study', -10.8, 13.8, { name: '坡仙琴馆', plaqueText: '坡仙琴馆', coupletUpper: '月印澄潭水', coupletLower: '风吹古渡松', rotation: 180, scale: 0.9, architecturalNote: '西园西南琴斋，为晚清吴中琴社雅集圣地。' });
    b.add('pavilion_half', -16.2, -1.2, { name: '玉延亭', plaqueText: '玉延亭', rotation: 90, scale: 0.9, architecturalNote: '依西壁而建之半亭，嵌董其昌草书石刻。' });

    b.add('waterside_lounge', 5.0, -8.8, { name: '藕香榭', plaqueText: '藕香榭', coupletUpper: '尽日凭栏看竹色', coupletLower: '有时开户纳花香', rotation: 0, scale: 1.04, architecturalNote: '东园北岸临水主榭，后半坐岸、前半石柱架于荷池之上。' });
    b.add('stone_boat', 9.8, 6.2, { name: '画舫斋', plaqueText: '画舫斋', rotation: 148, scale: 0.98, architecturalNote: '东池东南石舫，船尾泊岸、船首斜探碧波赏荷。' });
    b.add('pavilion_hex', 13.8, -6.2, { name: '螺髻亭', plaqueText: '螺髻亭', yOffset: 0.95, rotation: 0, scale: 0.9, architecturalNote: '踞东山峰台之六角攒尖亭，俯瞰全园荷池。' });
    b.add('study', 14.2, -13.4, { name: '锁绿轩', plaqueText: '锁绿轩', rotation: -35, scale: 0.88, architecturalNote: '东北书轩，毗邻藕香榭与螺髻山林。' });
    b.add('bridge_zigzag', 1.2, 5.2, { name: '荷塘曲桥', rotation: -32, scale: 0.98 });

    // Rockeries (Zero Building Overlaps!) & Four-Season Botanical Framing
    b.add('rock_yellow_hill', 14.6, 0.0, { name: '东山黄石假山', scale: 0.9 });
    b.add('rock_taihu_peak', -8.8, -1.2, { name: '拜石太湖峰', scale: 1.1 });
    b.add('rock_scatter', 8.8, 12.6, { name: '南岸湖石', scale: 0.9 });
    b.add('rock_taihu_peak', 1.6, -13.6, { name: '北庭湖石峰', scale: 0.92 });

    b.add('lotus_pond', 4.6, -2.2, { scale: 1.22 });
    b.add('lotus_pond', 6.4, 1.8, { scale: 1.14 });
    b.add('lotus_pond', 1.4, -3.6, { scale: 1.05 });
    b.add('tree_willow', -0.4, 8.6, { name: '东池垂柳', scale: 1.16 });
    b.add('tree_willow', 11.4, -3.8, { name: '螺髻垂柳', scale: 1.12 });
    b.add('tree_maple', 12.2, -1.2, { name: '东池霜枫', scale: 1.18 });
    b.add('tree_maple', 15.6, 3.6, { scale: 1.16 });
    b.add('tree_maple', -7.0, -6.3, { name: '拜石丹枫', scale: 1.18 });
    b.add('tree_maple', -13.2, 0.4, { name: '西院霜枫', scale: 1.16 });
    b.add('tree_maple', -14.8, -15.4, { scale: 1.14 });
    b.add('tree_pine', 16.0, -9.8, { name: '螺髻白皮松', scale: 1.2 });
    b.add('tree_pine', -6.8, -14.2, { scale: 1.16 });
    b.add('tree_magnolia', -13.8, -11.6, { scale: 1.12 });
    b.add('tree_osmanthus', 8.8, -14.2, { scale: 1.12 });
    b.add('tree_osmanthus', -11.2, -13.0, { name: '拜石金桂', scale: 1.14 });
    b.add('tree_plum', -12.2, -3.0, { name: '拜石红梅', scale: 1.16 });
    b.add('tree_plum', 15.6, 13.4, { scale: 1.1 });
    b.add('bamboo_grove', -16.4, 15.4, { scale: 1.16 });
    b.add('bamboo_grove', 16.6, -16.0, { scale: 1.16 });
    b.add('bamboo_grove', 16.6, 9.6, { scale: 1.14 });
    b.add('plant_banana', -6.4, 11.4, { scale: 1.02 });
    b.add('plant_banana', 12.2, 14.8, { scale: 1.0 });

    b.add('lantern_stone', 1.2, -9.8, { scale: 0.94 });
    b.add('lantern_stone', 8.4, -9.6, { scale: 0.94 });
    b.add('lantern_stone', -1.0, 4.4, { scale: 0.92 });
    b.add('lantern_stone', 4.6, 8.6, { scale: 0.92 });
    b.add('lantern_stone', -6.8, 9.2, { scale: 0.92 });
    b.add('lantern_stone', -2.4, 16.2, { scale: 0.94 });
    b.add('stone_table', 6.2, 13.8, { scale: 0.92 });
    b.add('stone_table', -8.2, -13.6, { scale: 0.9 });

    b.tourPath = [
      [0, 16.2], [-2.4, 13.0], [-10.8, 10.6], [-8.8, 1.8], [-4.6, -3.5],
      [-1.1, 3.2], [1.2, 5.2], [3.5, 7.2], [9.8, 6.2], [13.8, -5.8], [5.0, -10.8],
    ];
    b.paintPath([[0, 16.8], [-2.4, 13.0], [-2.4, -12.4], [5.0, -11.4], [14.2, -11.4], [13.8, -5.8]], 'path', 0.95);
    b.paintPath([[-1.1, 3.2], [-2.4, 3.2]], 'path', 0.9);
    b.paintPath([[3.5, 7.2], [3.5, 13.0], [-2.4, 13.0], [-15.6, 11.4], [-15.6, -13.2], [-2.4, -12.4]], 'path', 0.95);

    b.addSightline('复廊月门框东池', '框景', [-7.8, 1.62, -3.5], [9.8, 2.12, -3.5], '汇集苏园各家之长，穿复廊即见东池荷风、霜枫垂柳与螺髻亭。');
    b.addSightline('藕香榭望画舫', '对景', [5.0, 2.1, -7.2], [9.8, 2.2, 6.2], '博采众园之长的水景对景。');
    b.addSightline('拜石轩赏太湖奇峰', '对景', [-10.8, 2.0, -5.6], [-8.8, 2.6, -1.2], '西园拜石轩直对瘦皱漏透太湖奇峰与丹枫红梅法帖庭院。');

    b.addViewpoint({ name: '藕香榭览东池', subtitle: '博采众长 · 怡园水韵', description: '由藕香榭临水南望荷塘曲桥、螺髻亭与画舫斋石舫。', poeticQuote: '尽日凭栏看竹色，有时开户纳花香', cameraPos: [3.6, 2.4, -6.2], lookAt: [8.5, 2.0, 2.8], mode: 'viewpoint' });
    b.addViewpoint({ name: '复廊月洞门框景', subtitle: '东西双境之眼', description: '立于西院望穿复廊月洞门，东池荷影、霜枫垂柳与螺髻亭浑然入框。', cameraPos: [-7.8, 1.62, -3.5], lookAt: [9.8, 2.12, -3.5], mode: 'framing' });
    b.addViewpoint({ name: '拜石轩松石幽庭', subtitle: '西园文人法帖庭院', description: '自西院庭中望向拜石太湖峰、丹枫红梅、拜石轩与碧梧栖凤馆，四季花木辉映。', poeticQuote: '静坐参众妙，法谭适我情', cameraPos: [-6.0, 2.15, 6.8], lookAt: [-9.0, 2.75, -5.6], mode: 'viewpoint' });
    b.addViewpoint({ name: '螺髻峰巅鸟瞰双园', subtitle: '高览一廊分东西格局', description: '自东山高处俯瞰怡园复廊中分西庭东池之集大成布局。', cameraPos: [15.4, 10.2, -11.6], lookAt: [-1.5, 1.8, 1.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    case 'jingsi-yuan': {
    const b = new BlueprintBuilder('jsy', 34, 1.5, 'moss');
    // Expansive central mirror lake 静思湖 (广水) + central island for 鹤亭 + 庆云峰 plaza (34x34, world [-25.5,+25.5])
    b.paintEllipseWorld(0, 2.2, 14.2, 12.0, 'water', 0.08, 2.3);
    b.paintEllipseWorld(14.2, -11.4, 6.2, 5.4, 'paving', 0.06, 1.1);
    b.fillRect(4, 3, 8, 29, 'paving'); // North bank promenade
    b.fillRect(28, 4, 31, 29, 'paving'); // Recessed South bank promenade -> vast unobstructed foreground mirror lake!
    b.fillRect(7, 3, 28, 6, 'paving'); // West bank promenade
    b.fillRect(7, 27, 28, 30, 'paving'); // East bank promenade

    // Central Island (c=15..19, r=16..19 => x in [-3.0,+4.5], z in [-1.5,+4.5]) + Grounded Bridge Abutments!
    // 鹤亭廊桥 (-7.2, 1.2, scale 1.2 => ends -11.76 [c=9] & -2.64 [c=15], center -7.2 [c=12])
    b.fillRect(16, 6, 19, 9, 'paving');
    b.fillRect(15, 10, 19, 14, 'water');
    b.fillRect(16, 15, 19, 19, 'paving');
    // 虹饮石桥 (6.8, 1.2, scale 1.2 => ends +3.32 [c=19] & +10.28 [c=23], center +6.8 [c=21])
    b.fillRect(15, 20, 19, 22, 'water');
    b.fillRect(16, 23, 19, 26, 'paving');
    // Guarantee open water under 小垂虹 (relocated to far West shore -14.2, 7.6, rot: 90) front piers (c=9..10, r=21..23) & dry paving for rear (c=6..8)
    b.fillRect(21, 9, 23, 11, 'water');
    b.fillRect(20, 6, 24, 8, 'paving');

    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '静思清远', latticePattern: 'rhombus', useCloudWalls: true });

    // World-record massive Lingbi/Taihu Peak 庆云峰 & Core Landmark Architecture
    b.add('rock_taihu_peak', 14.2, -11.4, { name: '庆云峰', label: '庆云峰 · 灵璧太湖奇石', scale: 1.65, rockeryType: '太湖石', architecturalNote: '高9.1米、重136吨，被誉为当代奇石第一峰。' });
    b.add('hall_main', 0, -14.8, { name: '庞山草堂', plaqueText: '庞山草堂', coupletUpper: '一峰灵璧擎云起', coupletLower: '半亩清池照鹤飞', rotation: 0, scale: 1.2, architecturalNote: '静思园临水核心大草堂，面南直贯湖心鹤亭与廊桥。' });
    b.add('pavilion_hex', 0, 1.2, { name: '鹤亭', plaqueText: '鹤亭', yOffset: 0.05, scale: 1.12, architecturalNote: '静思湖心岛六角重亭，西接鹤亭廊桥、东连虹饮石桥。' });
    b.add('corridor_water', -7.2, 1.2, { name: '鹤亭廊桥', plaqueText: '鹤亭桥', rotation: 0, scale: 1.2, timberFinish: 'vermilion', architecturalNote: '横跨西湖之朱栏长廊桥，两端稳锚西岸与湖心岛青石埠头。' });
    b.add('bridge_arch', 6.8, 1.2, { name: '虹饮石桥', rotation: 0, scale: 1.2, architecturalNote: '单孔青石拱桥，西接湖心岛、东连静远东岸。' });
    b.add('tower', -15.2, -11.8, { name: '天香书屋', plaqueText: '天香书屋', coupletUpper: '淡泊明志藏书屋', coupletLower: '宁静致远听水声', rotation: 32, scale: 1.04 });
    b.add('waterside_lounge', -14.2, 7.6, { name: '小垂虹', plaqueText: '小垂虹', rotation: 90, scale: 0.96, architecturalNote: '吴江垂虹遗韵临水花榭，后半坐西岸、前半石柱架于碧池之上。' });
    b.add('study', 14.6, 15.8, { name: '历代奇石馆', plaqueText: '奇石馆', rotation: -145, scale: 1.0 });
    // Secondary halls anchoring East & SW quadrants (keeping South -> 鹤亭桥/鹤亭/广水 vista 100% open!)
    b.add('hall_mandarin', 16.8, 3.6, { name: '静远堂', plaqueText: '静远堂', rotation: -90, scale: 1.02, timberFinish: 'nanmu', architecturalNote: '东岸礼仪大厅，宁静致远，直面虹饮石桥与湖心鹤亭。' });
    b.add('study', -16.8, 17.6, { name: '听琴水轩', plaqueText: '听琴轩', rotation: 135, scale: 0.94, roofStyle: 'juanpeng', architecturalNote: '西南幽雅琴斋，串联小垂虹与西岸曲廊。' });

    // Continuous Connected Perimeter Galleries (咏石碑廊 + 东西游廊)
    b.add('corridor_corner', -19.6, -15.6, { name: '西北转廊', rotation: 0, scale: 1.0 });
    b.add('corridor_straight', -14.4, -15.6, { name: '咏石碑廊西', rotation: 0, scale: 1.05 });
    b.add('corridor_straight', -9.4, -15.6, { name: '咏石碑廊中', rotation: 0, scale: 1.05 });
    b.add('corridor_straight', 9.4, -15.6, { name: '庆云北廊西', rotation: 0, scale: 1.05 });
    b.add('corridor_straight', 14.4, -15.6, { name: '庆云北廊东', rotation: 0, scale: 1.05 });
    b.add('corridor_corner', 19.6, -15.6, { name: '东北转廊', rotation: -90, scale: 1.0 });
    b.add('corridor_straight', 19.6, -10.4, { name: '东岸碑廊北', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', 19.6, -5.4, { name: '东岸碑廊南', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', -19.6, -10.4, { name: '西岸长廊北', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', -19.6, -5.4, { name: '西岸长廊中', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', -19.6, -0.4, { name: '西岸长廊南', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', -19.6, 4.6, { name: '西岸水廊', rotation: 90, scale: 1.05 });
    b.add('corridor_corner', -19.6, 9.8, { name: '西南转廊', rotation: 90, scale: 1.0 });

    // Layered Rockeries (Zero Overlap), Mirror-Clear Lake Lotus Beds & Four-Season Flora
    b.add('rock_yellow_hill', -14.8, -3.2, { name: '西山黄石假山', scale: 1.12 });
    b.add('rock_scatter', 8.8, -10.4, { name: '庆云配石', scale: 0.95 });
    b.add('rock_scatter', -13.2, 17.6, { name: '南岸叠石', scale: 0.96 });
    b.add('rock_taihu_peak', 8.4, 17.4, { name: '奇石馆孤峰', scale: 1.02 });

    b.add('lotus_pond', -3.6, -4.6, { scale: 1.22 });
    b.add('lotus_pond', 3.8, -4.8, { scale: 1.22 });
    b.add('lotus_pond', -3.2, 10.6, { scale: 1.28 });
    b.add('lotus_pond', 3.4, 9.8, { scale: 1.28 });
    b.add('lotus_pond', 9.2, 8.6, { scale: 1.18 });
    b.add('lotus_pond', -9.4, 8.8, { scale: 1.16 });
    b.add('tree_willow', -16.2, 4.4, { name: '西岸垂柳', scale: 1.18 });
    b.add('tree_willow', 12.6, 9.8, { name: '东岸垂柳', scale: 1.18 });
    b.add('tree_pine', 17.8, -13.6, { name: '庆云古松', scale: 1.28 });
    b.add('tree_pine', -9.2, -11.4, { scale: 1.22 });
    b.add('tree_maple', 4.2, 17.2, { name: '静思红枫', scale: 1.22 });
    b.add('tree_maple', 15.8, -4.2, { scale: 1.22 });
    b.add('tree_maple', -16.8, 12.2, { scale: 1.18 });
    b.add('tree_osmanthus', -6.6, -14.8, { name: '天香古桂', scale: 1.18 });
    b.add('tree_osmanthus', 6.6, -14.8, { name: '东岸丹桂', scale: 1.18 });
    b.add('tree_plum', -4.5, 16.8, { name: '南堤古梅', scale: 1.18 });
    b.add('tree_plum', 18.8, 12.4, { scale: 1.14 });
    b.add('tree_magnolia', -12.6, 20.4, { scale: 1.15 });
    b.add('bamboo_grove', 21.4, -3.5, { scale: 1.24 });
    b.add('bamboo_grove', 21.2, 18.2, { scale: 1.2 });
    b.add('bamboo_grove', -21.4, 18.2, { scale: 1.2 });
    b.add('bamboo_grove', -21.4, -18.2, { scale: 1.2 });
    b.add('plant_banana', 11.4, 18.6, { scale: 1.06 });

    b.add('lantern_stone', -3.8, -11.8, { scale: 1.0 });
    b.add('lantern_stone', 3.8, -11.8, { scale: 1.0 });
    b.add('lantern_stone', -12.4, 2.8, { scale: 0.96 });
    b.add('lantern_stone', 11.8, 2.8, { scale: 0.96 });
    b.add('lantern_stone', -5.4, 21.8, { scale: 0.96 });
    b.add('lantern_stone', 5.4, 21.8, { scale: 0.96 });
    b.add('lantern_stone', 11.4, -7.8, { scale: 0.96 });
    b.add('stone_table', 11.2, 13.6, { scale: 0.98 });
    b.add('stone_table', -12.8, -7.8, { scale: 0.96 });

    b.tourPath = [
      [0, 21.6], [-13.6, 17.8], [-12.2, 1.2], [-7.2, 1.2], [0, 1.2], [6.8, 1.2],
      [11.6, 1.2], [14.2, -6.5], [0, -11.8], [-15.2, -7.8], [-19.6, 4.6],
    ];
    b.paintPath([[0, 22.4], [0, 18.5], [-16.8, 18.5], [-19.6, 9.8], [-19.6, -15.6], [19.6, -15.6], [19.6, 17.6], [0, 18.5]], 'path', 1.0);
    b.paintPath([[-19.6, 1.2], [-11.8, 1.2]], 'path', 0.95);
    b.paintPath([[10.4, 1.2], [19.6, 1.2]], 'path', 0.95);

    b.addSightline('庞山草堂贯鹤亭', '对景', [0, 2.4, -11.8], [0, 2.8, 1.2], '开阔水轴直贯湖心鹤亭、鹤亭廊桥与虹饮石桥。');
    b.addSightline('月门框湖心长桥', '框景', [0.0, 1.40, 27.25], [0.0, 1.98, 1.2], '园门圆框收纳碧池荷影、红枫古梅、湖心鹤亭与巍峨庞山草堂。');
    b.addSightline('仰观吉尼斯庆云峰', '对景', [6.0, 2.0, -2.2], [14.2, 4.85, -11.4], '立于东岸广场仰望九米灵璧太湖奇石庆云峰。');

    b.addViewpoint({ name: '鹤亭桥览广水', subtitle: '吴江现代苏园巨构 · 广水桥影', description: '平立南岸广水之畔极目北望，朱栏鹤亭廊桥、湖心鹤亭与虹饮石桥全幅倒映静思镜湖，右映九米灵璧巨石庆云峰与北岸庞山草堂。', poeticQuote: '一峰灵璧擎云起，半亩清池照鹤飞', cameraPos: [-1.6, 2.35, 20.4], lookAt: [-0.2, 2.45, -1.2], mode: 'viewpoint' });
    b.addViewpoint({ name: '南门框湖心鹤亭', subtitle: '圆门画轴', description: '由南门月洞望向静思湖心鹤亭、四季荷影枫梅与北岸庞山草堂。', cameraPos: [0.0, 1.40, 27.25], lookAt: [0.0, 1.98, 1.2], mode: 'framing' });
    b.addViewpoint({ name: '仰观吉尼斯庆云峰', subtitle: '镇园灵璧奇石 · 咏石碑廊', description: '立于静思湖畔广场全幅仰赏九米灵璧巨石，背后曲廊苍松相衬。', cameraPos: [6.0, 2.0, -2.2], lookAt: [14.2, 4.85, -11.4], mode: 'viewpoint' });
    b.addViewpoint({ name: '庞山草堂南望鹤亭', subtitle: '南北水轴 · 双桥贯岛', description: '自庞山草堂北岸石台平望碧波荷影、湖心鹤亭与左右双桥。', cameraPos: [0.4, 2.3, -11.2], lookAt: [0.0, 1.9, 1.2], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    case 'gaoyi-yuan': {
    const b = new BlueprintBuilder('tps', 30, 1.5, 'moss');
    // Dramatic Tianping Mountain Backdrop (extending full width across far right!) + Spacious 十景塘 Pond (30x30, world [-22.5,+22.5])
    b.paintEllipseWorld(1.6, -13.5, 20.2, 8.2, 'mound', 0.16, 4.2);
    b.paintEllipseWorld(0, 6.2, 10.2, 4.8, 'water', 0.1, 2.1);

    // Precision-grounded abutments & open mirror channel for 十景塘石桥 shifted south (0, 6.2, rot: 90, scale: 1.02)
    // Leaves 6.8m of ceremonial breathing room between bridge north landing and 高义园 main hall!
    // endA (0, 9.16 => r=21, c=15) on South Quay; center (0, 6.2 => r=19, c=15) over water; endB (0, 3.24 => r=17, c=15) on North Quay!
    b.fillRect(14, 12, 17, 17, 'paving');
    b.fillRect(18, 13, 20, 16, 'water');
    b.fillRect(21, 12, 23, 17, 'paving');
    // Guarantee open water under 来燕榭 front piers (8.2, 6.2 => c=20, r=19) & dry paving for rear (11.1, 6.2 => c=22)
    b.fillRect(18, 19, 20, 20, 'water');
    b.fillRect(17, 22, 21, 24, 'paving');
    // Paved courts for 天平山庄, 古枫林亭 & East/West Corridors
    b.fillRect(21, 4, 26, 11, 'paving');
    b.fillRect(21, 19, 26, 26, 'paving');
    b.fillRect(10, 3, 21, 5, 'paving');
    b.fillRect(10, 24, 22, 26, 'paving');

    b.addPerimeterWalls({ skipNorth: true, moonGateOn: 'south', moonGatePlaque: '先忧后乐', latticePattern: 'octagonal', useCloudWalls: true });

    // Towering Craggy Tianping Cliff Peaks (extending east to close far-right horizon cleanly!)
    b.add('rock_yellow_hill', -10.5, -15.6, { name: '万笏朝天奇岩', yOffset: 0.9, scale: 1.6, rockeryType: '黄石' });
    b.add('rock_yellow_hill', 0.6, -16.8, { name: '天平山主崖', yOffset: 1.1, scale: 1.65, rockeryType: '黄石' });
    b.add('rock_yellow_hill', 11.4, -15.2, { name: '莲花洞崖壁', yOffset: 0.85, scale: 1.5, rockeryType: '黄石' });
    b.add('rock_yellow_hill', 17.6, -12.4, { name: '东岭万笏崖', yOffset: 0.72, rotation: -45, scale: 1.38, rockeryType: '黄石' });
    b.add('rock_scatter', -5.4, 10.6, { name: '枫林置石', scale: 0.92 });

    // Core Temple-Garden Halls, Iconic Stone Paifang, Pavilions & Secondary Courts (clean separation from 十景塘石桥!)
    b.add('gate_moon', 0, 1.4, {
      name: '高义园石牌坊',
      plaqueText: '高义园',
      rotation: 0,
      scale: 1.08,
      visualVariant: 'stone_paifang',
      architecturalNote: '清乾隆十六年南巡御赐「高义园」五龙匾额花岗岩石牌坊，四柱三间雄峙十景塘北岸石庭，庄严框景范公祠与天平万笏奇岩。',
    });
    b.add('hall_main', 0, -3.6, { name: '范文正公忠烈庙·高义园', plaqueText: '高义园', coupletUpper: '引清泉一勺注地', coupletLower: '看奇峰万笏朝天', rotation: 0, scale: 1.12, architecturalNote: '高义园中轴主堂，背倚天平山万笏朝天奇岩，前隔宽阔石庭与御赐石牌坊临十景塘。' });
    b.add('pavilion_square', -10.8, -2.0, { name: '御碑亭', plaqueText: '御碑亭', yOffset: 0.25, scale: 1.0, architecturalNote: '乾隆南巡赐建御碑亭，碑铭高义遗风。' });
    b.add('waterside_lounge', 9.8, 6.2, { name: '来燕榭', plaqueText: '来燕榭', rotation: -90, scale: 1.02, architecturalNote: '十景塘东岸临水花榭，后半坐岸、前半石柱架于镜池之上。' });
    b.add('pavilion_hex', 5.2, -9.4, { name: '望枫台亭', plaqueText: '望枫亭', yOffset: 1.25, scale: 0.92, architecturalNote: '半山高台六角亭，居高俯瞰四百年范氏古红枫林。' });
    // Secondary structures grounding SW, NW & SE corners!
    b.add('hall_mandarin', -11.8, 14.2, { name: '天平山庄大厅', plaqueText: '天平山庄', coupletUpper: '想子美高标水流云在', coupletLower: '忆尧夫旷致月到风来', rotation: 140, scale: 0.98, architecturalNote: '明代范允临旧园大厅，与古红枫林浑然相融。' });
    b.add('study', -12.4, -8.2, { name: '白云泉精舍', plaqueText: '白云泉', rotation: 18, scale: 0.88, roofStyle: 'juanpeng', architecturalNote: '天平山腰品泉名斋，白居易誉「吴中第一水」。' });
    b.add('study', 12.6, 14.6, { name: '古枫林雅轩', plaqueText: '醉枫轩', rotation: -140, scale: 0.9, roofStyle: 'juanpeng', architecturalNote: '东南赏枫书轩，霜秋红叶映窗。' });

    // Grounded Bridge & Continuous East/West Corridors
    b.add('bridge_arch', 0, 6.2, { name: '十景塘石桥', rotation: 90, scale: 1.02 });
    b.add('corridor_corner', -16.4, -7.8, { name: '西廊北转角', rotation: 0, scale: 0.96 });
    b.add('corridor_straight', -16.4, -2.6, { name: '山庄西廊北', rotation: 90, scale: 1.04 });
    b.add('corridor_straight', -16.4, 2.4, { name: '山庄西廊中', rotation: 90, scale: 1.04 });
    b.add('corridor_corner', -16.4, 7.6, { name: '西廊南转角', rotation: 90, scale: 0.96 });
    b.add('corridor_corner', 15.2, -5.0, { name: '东廊北转角', rotation: -90, scale: 0.96 });
    b.add('corridor_straight', 15.2, 0.2, { name: '山庄东廊北', rotation: 90, scale: 1.04 });
    b.add('corridor_straight', 15.2, 5.2, { name: '山庄东廊中', rotation: 90, scale: 1.04 });
    b.add('corridor_corner', 15.2, 10.4, { name: '东廊南转角', rotation: 180, scale: 0.96 });

    // Iconic Tianping Ancient Red Maple Forest (filling far-right hillside richly!) + Multi-Season Accents
    const mapleCoords: [number, number, number][] = [
      [-13.0, 4.8, 1.32], [-10.4, 13.4, 1.24], [-5.2, -7.2, 1.26], [5.2, -6.2, 1.26],
      [12.4, -2.6, 1.28], [13.4, -9.2, 1.3], [16.4, -7.8, 1.34], [17.8, 15.6, 1.24],
      [-17.8, -11.4, 1.24], [6.4, 15.2, 1.22], [3.4, 14.4, 1.24], [-3.2, 18.2, 1.12],
    ];
    for (const [mx, mz, sc] of mapleCoords) {
      b.add('tree_maple', mx, mz, { name: '四百年古红枫', scale: sc });
    }
    b.add('tree_pine', -5.4, -13.2, { yOffset: 1.0, scale: 1.28 });
    b.add('tree_pine', 6.8, -14.2, { yOffset: 1.0, scale: 1.26 });
    b.add('tree_pine', 18.6, -4.6, { name: '东岭古松', scale: 1.26 });
    b.add('tree_willow', -11.2, 7.6, { scale: 1.14 });
    b.add('tree_osmanthus', 8.4, 17.6, { scale: 1.14 });
    b.add('tree_plum', -3.8, 2.2, { name: '十景塘古梅', scale: 1.16 });
    b.add('tree_plum', -16.8, 16.8, { scale: 1.12 });
    b.add('bamboo_grove', 19.2, -1.2, { scale: 1.22 });
    b.add('bamboo_grove', -19.2, 12.2, { scale: 1.18 });
    b.add('bamboo_grove', 18.8, 6.4, { scale: 1.18 });
    b.add('lotus_pond', -5.2, 6.0, { scale: 1.14 });
    b.add('lotus_pond', 4.8, 6.2, { scale: 1.12 });

    // Ceremonial granite approach lanterns marking the 高义园 bridgehead & hall terrace axis
    b.add('lantern_stone', -2.6, 10.6, { name: '高义桥头石柱灯西', scale: 1.18 });
    b.add('lantern_stone', 2.6, 10.6, { name: '高义桥头石柱灯东', scale: 1.18 });
    b.add('lantern_stone', -3.8, 2.2, { name: '高义庭前石灯西', scale: 1.16 });
    b.add('lantern_stone', 3.8, 2.2, { name: '高义庭前石灯东', scale: 1.16 });
    b.add('lantern_stone', -2.8, 18.4, { scale: 0.96 });
    b.add('lantern_stone', 2.8, 18.4, { scale: 0.96 });
    b.add('stone_table', -8.2, 16.8, { scale: 0.96 });
    b.add('stone_table', 9.2, 11.4, { scale: 0.94 });

    b.tourPath = [
      [0, 19.2], [0, 10.2], [0, 6.2], [0, 2.6], [-10.8, 1.4], [-16.4, -7.8],
      [-11.8, -6.5], [6.2, -9.8], [15.2, 6.2], [9.8, 6.2], [11.2, 12.6], [-10.2, 12.6],
    ];
    b.paintPath([[0, 19.8], [0, 9.4]], 'path', 1.0);
    b.paintPath([[0, 2.8], [0, -0.8], [-16.4, -2.6], [-16.4, 7.6], [-11.8, 14.2], [0, 13.4], [12.6, 14.6], [15.2, 10.4], [15.2, -5.0], [6.2, -9.0]], 'path', 0.95);

    b.addSightline('高义园借万笏朝天山色', '借景', [-4.8, 2.55, 16.0], [0.4, 2.85, -4.5], '隔宽阔十景塘与青石拱桥仰望高义园正厅，层林尽染的霜枫与万笏朝天奇岩浑然一体。');
    b.addSightline('先忧后乐月门框枫', '框景', [0.0, 1.42, 24.35], [0.0, 2.20, -4.5], '南门圆洞直框十景塘石桥、夹道古枫红叶与万笏山影。');
    b.addSightline('来燕榭西望御碑枫林', '对景', [7.8, 2.1, 6.2], [-10.8, 2.6, -2.0], '跨十景塘西望层层丹枫掩映御碑亭与白云泉。');

    b.addViewpoint({ name: '天平霜枫万笏景', subtitle: '借景山林 · 中国赏枫胜地', description: '自西南池畔退望开阔十景塘镜波，青石拱桥舒展跨水与高义园石庭从容相接，背衬满坡四百年霜枫与连绵万笏朝天山崖。', poeticQuote: '霜叶红于二月花，万笏朝天映古园', cameraPos: [-4.8, 2.55, 16.0], lookAt: [0.4, 2.85, -4.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '先忧后乐月门框枫', subtitle: '秋枫入框', description: '自先忧后乐门洞框取十景塘拱桥、古枫红叶与天平山影。', cameraPos: [0.0, 1.42, 24.35], lookAt: [0.0, 2.20, -4.5], mode: 'framing' });
    b.addViewpoint({ name: '来燕榭赏十景塘枫影', subtitle: '临水观枫 · 拱桥倒影', description: '立于东岸来燕榭南畔平视十景塘镜波、单孔青石拱桥、高义园石牌坊与天平山庄丹枫。', poeticQuote: '引清泉一勺注地，看奇峰万笏朝天', cameraPos: [8.0, 2.25, 11.8], lookAt: [-2.2, 2.55, -1.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '望枫台俯瞰万丈红霞', subtitle: '半山高览天平枫海', description: '自望枫台亭高处俯瞰漫山四百年红枫、十景塘与古亭廊轩。', cameraPos: [10.4, 9.8, -9.8], lookAt: [-2.0, 2.0, 6.2], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    case 'xi-yuan': {
    const b = new BlueprintBuilder('xy', 30, 1.5, 'paving');
    // Vast iconic 放生池 with central island & 3 precision-grounded bridges (30x30, world [-22.5,+22.5])
    b.paintEllipseWorld(0, 0.5, 13.4, 11.4, 'water', 0.06, 1.4);

    // Compact Central Island (c=13..16, r=13..16 => x in [-3.0,+3.0], z in [-3.0,+3.0]) so 湖心亭 floats gracefully on water!
    b.fillRect(13, 13, 16, 16, 'paving');
    // 西曲桥 (bridge_zigzag at -6.6, 0, rot: 0, scale: 1.08 => ends -9.95 [c=8] & -3.25 [c=12..13], center -6.6 [c=10])
    b.fillRect(14, 6, 16, 8, 'paving');
    b.fillRect(13, 9, 16, 12, 'water');
    // 东拱桥 (bridge_arch at +6.6, 0, rot: 0, scale: 1.04 => ends +3.58 [c=17] & +9.62 [c=21], center +6.6 [c=19])
    b.fillRect(13, 17, 16, 20, 'water');
    b.fillRect(14, 21, 16, 23, 'paving');
    // 放生池九曲桥 moved to NORTH channel (0, -6.2, rot: 90, scale: 1.06 => ends z=-9.5 [r=8] & z=-2.9 [r=13], center z=-6.2 [r=10..11])
    b.fillRect(7, 13, 8, 16, 'paving');
    b.fillRect(9, 13, 12, 16, 'water');
    // Guarantee open water under 拂尘水榭 front (-9.95, -7.79 => c=8, r=9) & dry paving for rear (-11.71, -9.89 => c=7, r=8)
    b.fillRect(9, 8, 11, 10, 'water');
    b.fillRect(5, 5, 8, 8, 'paving');
    // Guarantee open water under 清风亭榭 front (9.95, 7.79 => c=21, r=20) & dry paving for rear (11.71, 9.89 => c=22, r=21)
    b.fillRect(18, 19, 20, 21, 'water');
    b.fillRect(21, 21, 24, 24, 'paving');

    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '西园禅境', latticePattern: 'swastika', useCloudWalls: true });

    // Core Temple-Garden Landmarks & 4-Quadrant Halls
    b.add('pavilion_hex', 0, 0, { name: '湖心亭', plaqueText: '湖心亭', coupletUpper: '佛法无边涵天影', coupletLower: '禅心不染送梵音', scale: 1.22, timberFinish: 'vermilion', architecturalNote: '放生池中心朱栏六角重亭，三桥贯通，取心如止水禅境。' });
    b.add('bridge_zigzag', -6.6, 0, { name: '西曲桥', rotation: 0, scale: 1.08 });
    b.add('bridge_arch', 6.6, 0, { name: '东拱桥', rotation: 0, scale: 1.04 });
    b.add('bridge_zigzag', 0, -6.2, { name: '放生池九曲桥', rotation: 90, scale: 1.06 });

    b.add('hall_main', 0, -16.2, { name: '大雄宝殿', plaqueText: '戒幢律寺', coupletUpper: '福德桥边通觉路', coupletLower: '智慧水畔见真如', rotation: 0, scale: 1.2, timberFinish: 'vermilion', visualVariant: 'courtyard_hall', architecturalNote: '戒幢律寺中轴庄严宝殿，朱柱飞檐倒映放生池碧波。' });
    b.add('waterside_lounge', -10.8, -8.8, { name: '拂尘水榭', plaqueText: '拂尘水榭', rotation: 40, scale: 0.98 });
    b.add('waterside_lounge', 10.8, 8.8, { name: '清风亭榭', plaqueText: '清风阁', rotation: -140, scale: 0.98 });
    // Secondary authentic temple halls anchoring SW, NE, West & East banks!
    b.add('hall_mandarin', -14.6, 14.4, { name: '罗汉堂', plaqueText: '罗汉堂', rotation: 145, scale: 0.98, timberFinish: 'vermilion', architecturalNote: '江南彩塑艺术宝库，供奉五百罗汉尊像。' });
    b.add('tower', 14.8, -14.6, { name: '三宝楼', plaqueText: '三宝楼', rotation: -35, scale: 0.98, timberFinish: 'vermilion', architecturalNote: '东北重檐藏经弘法高楼，登楼可俯瞰放生池与古银杏禅林。' });
    b.add('study', 16.4, -0.2, { name: '念佛堂', plaqueText: '念佛堂', rotation: -90, scale: 0.92, timberFinish: 'chestnut' });
    b.add('study', -16.4, -0.2, { name: '禅茶一味轩', plaqueText: '禅茶一味', rotation: 90, scale: 0.92, timberFinish: 'chestnut' });

    // Continuous Connected West & East Temple Lakeside Galleries
    b.add('corridor_corner', -16.8, -10.4, { name: '西长廊北转角', rotation: 0, scale: 0.96 });
    b.add('corridor_straight', -16.8, -5.4, { name: '西花园北廊', rotation: 90, scale: 1.02 });
    b.add('corridor_straight', -16.8, 5.2, { name: '西花园南廊', rotation: 90, scale: 1.02 });
    b.add('corridor_corner', -16.8, 10.4, { name: '西长廊南转角', rotation: 90, scale: 0.96 });
    b.add('corridor_corner', 16.8, -10.4, { name: '东长廊北转角', rotation: -90, scale: 0.96 });
    b.add('corridor_straight', 16.8, -5.4, { name: '东花园北廊', rotation: 90, scale: 1.02 });
    b.add('corridor_straight', 16.8, 5.2, { name: '东花园南廊', rotation: 90, scale: 1.02 });
    b.add('corridor_corner', 16.8, 10.4, { name: '东长廊南转角', rotation: 180, scale: 0.96 });

    // Zen Rockeries relocated clear of VP1 foreground cone, Lotus Beds & Multi-Season Flora
    b.add('rock_taihu_peak', -14.2, -14.8, { name: '罗汉湖石峰', scale: 1.0 });
    b.add('rock_taihu_peak', 8.8, -12.6, { name: '禅林太湖峰', scale: 1.02 });
    b.add('rock_scatter', -6.6, -15.0, { name: '宝殿西置石', scale: 0.94 });

    b.add('lotus_pond', -6.4, 5.6, { scale: 1.18 });
    b.add('lotus_pond', 5.6, -5.4, { scale: 1.2 });
    b.add('lotus_pond', 6.4, 5.8, { scale: 1.16 });
    b.add('lotus_pond', -5.4, -5.4, { scale: 1.16 });
    b.add('lotus_pond', -2.8, 8.2, { scale: 1.24 });
    b.add('lotus_pond', 3.0, 7.6, { scale: 1.24 });
    b.add('tree_willow', -14.4, 6.8, { name: '西岸禅柳', scale: 1.16 });
    b.add('tree_willow', 13.6, -4.8, { name: '东岸禅柳', scale: 1.18 });
    b.add('tree_pine', -11.6, -17.0, { name: '罗汉古松', scale: 1.24 });
    b.add('tree_osmanthus', 9.2, -17.2, { name: '寺前丹桂', scale: 1.2 });
    b.add('tree_maple', 3.8, 14.2, { name: '禅池丹枫', scale: 1.2 });
    b.add('tree_maple', -18.2, -15.6, { name: '西园古银杏', scale: 1.28 });
    b.add('tree_maple', 17.6, 15.8, { name: '东岸古银杏', scale: 1.26 });
    b.add('tree_magnolia', 8.8, 16.6, { scale: 1.14 });
    b.add('tree_plum', -3.7, 14.8, { name: '西园禅梅', scale: 1.16 });
    b.add('tree_plum', -7.2, 17.2, { scale: 1.12 });
    b.add('bamboo_grove', -19.2, 8.8, { scale: 1.2 });
    b.add('bamboo_grove', 19.2, -8.8, { scale: 1.2 });
    b.add('plant_banana', 13.8, 16.2, { scale: 1.04 });

    b.add('lantern_stone', -2.2, 13.8, { scale: 0.94 });
    b.add('lantern_stone', 2.4, 13.8, { scale: 0.94 });
    b.add('lantern_stone', -3.4, -12.4, { scale: 0.98 });
    b.add('lantern_stone', 3.4, -12.4, { scale: 0.98 });
    b.add('lantern_stone', -11.4, 2.4, { scale: 0.94 });
    b.add('lantern_stone', 11.4, -2.4, { scale: 0.94 });
    b.add('stone_table', -12.4, 8.2, { scale: 0.94 });
    b.add('stone_table', 12.4, -8.2, { scale: 0.94 });

    b.tourPath = [
      [0, 18.2], [-11.8, 12.8], [-11.8, 0], [-6.6, 0], [0, 0], [6.6, 0], [11.8, 0],
      [16.8, -5.4], [12.8, -11.8], [0, -11.4], [0, -6.2], [-10.8, -8.8], [-16.8, -5.4],
    ];
    b.paintPath([[0, 19.0], [0, 13.2], [-12.4, 13.2]], 'path', 1.0);
    b.paintPath([[-16.8, 10.4], [-16.8, -10.4], [0, -12.4], [16.8, -10.4], [16.8, 10.4], [0, 13.2]], 'path', 0.95);
    b.paintPath([[-16.4, 0], [-9.8, 0]], 'path', 0.95);
    b.paintPath([[9.8, 0], [16.4, 0]], 'path', 0.95);

    b.addSightline('放生池中轴湖心亭', '对景', [-5.8, 2.25, 13.4], [0.8, 2.4, -2.5], '立于放生池南岸平眺宽阔碧波，湖心六角朱亭临水倒映，西曲桥与东拱桥分翼贯通。');
    b.addSightline('双拱桥横贯湖心', '对景', [-11.8, 2.2, 0], [11.8, 2.4, 0], '西曲桥与东拱桥串联西茶轩、湖心亭与念佛堂。');

    b.addViewpoint({ name: '放生池湖心亭全景', subtitle: '寺观园林 · 碧波禅影', description: '平立放生池南岸极目宽阔碧波，湖心六角朱亭飘浮镜水之上，西曲桥与东拱桥轻盈相接，对岸大雄宝殿与古银杏禅林清朗入画。', poeticQuote: '佛法无边看一池碧水，禅心不染听两岸清风', cameraPos: [-5.8, 2.25, 13.4], lookAt: [0.8, 2.4, -2.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '禅园月门框湖心亭', subtitle: '中轴框景', description: '自山门月洞直望放生池荷影、禅梅丹枫、湖心朱亭与大雄宝殿飞檐。', cameraPos: [0.0, 1.42, 24.35], lookAt: [0.0, 1.98, 0.0], mode: 'framing' });
    b.addViewpoint({ name: '西曲桥望湖心朱亭', subtitle: '临水曲桥 · 禅池倒影', description: '自西岸石台平视西曲桥与湖心朱亭倒映放生池镜波。', cameraPos: [-12.4, 2.1, 3.6], lookAt: [1.5, 2.2, -1.2], mode: 'viewpoint' });
    b.addViewpoint({ name: '三宝楼高瞰西园禅林', subtitle: '东北高览放生池与罗汉堂', description: '自东北三宝楼高处俯瞰西园寺园合一之恢宏水景布局。', cameraPos: [15.4, 11.4, -14.8], lookAt: [-1.5, 1.8, 1.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    case 'wufeng-yuan': {
    const b = new BlueprintBuilder('wfy', 22, 1.5, 'paving');
    // Open Reflective Lotus Pond fronting an Organic Mossy Terraced Five-Peak Rockery Mound (22x22, world [-16.5,+16.5])
    b.paintEllipseWorld(-0.4, 2.2, 7.4, 4.8, 'water', 0.1, 1.8);
    // Lush moss collar + terraced mound embedding the Five Taihu Peaks naturally (eliminates marching concrete pedestals!)
    b.paintEllipseWorld(0.2, -5.8, 8.8, 3.8, 'moss', 0.12, 2.1);
    b.paintEllipseWorld(0.2, -6.2, 7.6, 2.8, 'mound', 0.12, 2.1);

    // Precision-grounded abutments for 五峰石桥 on the EAST cove (5.4, 2.6, rot: 90, scale: 0.88)
    // endA (5.4, 0.05 => r=11, c=14) on North bank; center (5.4, 2.6 => r=12..13, c=14) over water; endB (5.4, 5.15 => r=14, c=14) on South bank!
    b.fillRect(10, 13, 11, 15, 'paving');
    b.fillRect(12, 13, 13, 15, 'water');
    b.fillRect(14, 13, 15, 15, 'paving');
    // Guarantee open water under 临水旱船 prow (-4.5, -1.0 => c=8, r=10) & dry paving for stern (-10.0, 0.2 => c=4, r=11)
    b.fillRect(9, 7, 11, 9, 'water');
    b.fillRect(9, 3, 12, 5, 'paving');

    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '五峰清胜', latticePattern: 'ice_crack', useCloudWalls: true });

    // Organic, Asymmetric Five Taihu Peaks (五老峰) embedded naturally in the terraced mossy rockery mound!
    // Varied archetypes (mixing karst peaks & hero spires), heights, offsets, rotations & buried bases matching the real photo!
    b.add('rock_taihu_peak', -6.4, -5.4, {
      name: '携云老石',
      label: '携云峰',
      yOffset: 0.14,
      rotation: 48,
      scale: 0.86,
      rockeryType: '太湖石',
      architecturalNote: '五老峰西翼携云峰，嵌生于青苔山坡与叠石之间。',
    });
    b.add('rock_taihu_peak', -3.0, -6.8, {
      name: '飞雪峰',
      label: '飞雪峰',
      yOffset: 0.34,
      rotation: -32,
      scale: 1.0,
      rockeryType: '太湖石',
      architecturalNote: '五老峰次西飞雪峰，挺拔瘦削，错落退居山脊。',
    });
    b.add('rock_taihu_peak', 0.2, -6.0, {
      name: '丈人峰',
      label: '丈人峰',
      yOffset: 0.54,
      rotation: 14,
      scale: 1.18,
      rockeryType: '太湖石',
      architecturalNote: '五老峰中央主峰丈人峰，居中领起五峰高下参差之势。',
    });
    b.add('rock_taihu_peak', 3.4, -7.0, {
      name: '观音峰',
      label: '观音峰',
      yOffset: 0.32,
      rotation: 62,
      scale: 0.96,
      rockeryType: '太湖石',
      architecturalNote: '五老峰次东观音峰，侧转斜立，与丈人峰顾盼生姿。',
    });
    b.add('rock_taihu_peak', 6.2, -5.2, {
      name: '三老太湖石',
      label: '三老峰',
      yOffset: 0.16,
      rotation: -55,
      scale: 0.84,
      rockeryType: '太湖石',
      architecturalNote: '五老峰东翼三老峰，低伏收势，自然融入坡脚绿荫。',
    });
    // Tiered foreground Taihu rockery skirts & water-edge clusters anchoring the Five Peaks naturally into the mound
    b.add('rock_scatter', -4.8, -3.6, { name: '五峰西麓叠石', yOffset: 0.08, rotation: 24, scale: 1.04, rockeryType: '太湖石' });
    b.add('rock_scatter', -0.8, -3.4, { name: '五峰中麓叠石', yOffset: 0.14, rotation: -16, scale: 1.12, rockeryType: '太湖石' });
    b.add('rock_scatter', 3.6, -3.5, { name: '五峰东麓叠石', yOffset: 0.12, rotation: 38, scale: 1.04, rockeryType: '太湖石' });
    b.add('rock_scatter', 6.8, -3.2, { name: '五峰东岸湖石', yOffset: -0.04, rotation: -28, scale: 0.92, rockeryType: '太湖石' });

    // Core SW Main Hall (keeping South Moon Gate -> Lotus Pond -> 五老峰 central axis 100% open!)
    b.add('hall_main', -6.6, 11.2, { name: '五峰山房', plaqueText: '五峰山房', coupletUpper: '五峰插汉云根古', coupletLower: '一水涵空荷气清', rotation: 165, scale: 0.96, architecturalNote: '西南观峰主厅，廊前隔荷池直仰五座明代太湖奇峰。' });
    b.add('stone_boat', -7.4, -0.4, { name: '临水旱船', plaqueText: '旱船', rotation: 12, scale: 0.88, architecturalNote: '西岸贴水旱船，船尾泊西岸、船首探水仰观五老石峰。' });
    b.add('study', 9.6, 5.4, { name: '漱石山房', plaqueText: '漱石山房', rotation: -90, scale: 0.9, architecturalNote: '东岸清雅书斋，临池听水赏峰。' });
    // Authentic background courts anchoring NW & NE corners (eliminating bare north quadrants!)
    b.add('study', -9.4, -11.4, { name: '柳荫轩', plaqueText: '柳荫轩', rotation: 22, scale: 0.88, roofStyle: 'juanpeng', architecturalNote: '西北峰后幽轩，修竹垂柳映衬太湖云根。' });
    b.add('pavilion_half', 11.4, -10.8, { name: '东壁观峰半亭', plaqueText: '观峰亭', rotation: -35, scale: 0.9, architecturalNote: '东北依墙半亭，坐亭南望五老峰背与满池荷影。' });

    // Grounded Bridge on East Cove & Continuous North/East/West Perimeter Galleries
    b.add('bridge_arch', 5.4, 2.6, { name: '五峰石桥', rotation: 90, scale: 0.88 });
    b.add('corridor_straight', -3.6, -12.4, { name: '五峰北廊西', rotation: 0, scale: 0.96 });
    b.add('corridor_straight', 1.2, -12.4, { name: '五峰北廊中', rotation: 0, scale: 0.96 });
    b.add('corridor_straight', 6.0, -12.4, { name: '五峰北廊东', rotation: 0, scale: 0.96 });
    b.add('corridor_corner', 12.2, -6.4, { name: '东廊北转角', rotation: -90, scale: 0.9 });
    b.add('corridor_straight', 12.2, -1.4, { name: '东壁观荷廊', rotation: 90, scale: 0.96 });
    b.add('corridor_corner', 12.2, 10.4, { name: '东廊南转角', rotation: 180, scale: 0.9 });
    b.add('corridor_straight', 7.2, 10.4, { name: '南庭东廊', rotation: 0, scale: 0.94 });
    b.add('corridor_corner', -12.2, -6.8, { name: '西廊北转角', rotation: 0, scale: 0.9 });
    b.add('corridor_straight', -12.2, -1.8, { name: '西壁游廊北', rotation: 90, scale: 0.96 });
    b.add('corridor_straight', -12.2, 3.2, { name: '西壁游廊南', rotation: 90, scale: 0.96 });
    b.add('corridor_corner', -12.2, 8.4, { name: '西廊南转角', rotation: 90, scale: 0.9 });

    // Lush Four-Season Flora integrated into the Five-Peak Mound & Courtyard
    b.add('lotus_pond', -3.0, 0.8, { scale: 0.98 });
    b.add('lotus_pond', 1.4, 1.4, { scale: 0.98 });
    b.add('lotus_pond', -1.2, 4.6, { scale: 0.94 });
    b.add('tree_pine', -13.4, -12.8, { name: '五峰古松', scale: 1.16 });
    b.add('tree_maple', -8.4, -4.8, { name: '西峰丹枫', scale: 1.08 });
    b.add('tree_maple', 9.2, -5.8, { name: '东峰红枫', scale: 1.12 });
    b.add('tree_willow', -9.2, 6.2, { name: '柳荫垂柳', scale: 1.06 });
    b.add('tree_osmanthus', 5.2, 12.6, { name: '南庭古桂', scale: 1.1 });
    b.add('tree_plum', 13.6, 13.2, { scale: 1.08 });
    b.add('tree_magnolia', -13.6, 13.4, { scale: 1.08 });
    b.add('bamboo_grove', -1.8, -10.4, { scale: 1.14 });
    b.add('bamboo_grove', 3.2, -10.4, { scale: 1.14 });
    b.add('bamboo_grove', 13.8, -13.6, { scale: 1.14 });
    b.add('plant_banana', -4.2, -4.2, { scale: 0.86 });
    b.add('plant_banana', 7.2, 8.0, { scale: 0.98 });
    b.add('lantern_stone', -3.8, 7.6, { scale: 0.9 });
    b.add('lantern_stone', 3.8, 7.6, { scale: 0.9 });
    b.add('lantern_stone', -2.8, 13.6, { scale: 0.92 });
    b.add('lantern_stone', 2.8, 13.6, { scale: 0.92 });
    b.add('lantern_stone', 8.8, -2.6, { scale: 0.9 });
    b.add('stone_table', 6.2, 12.4, { scale: 0.9 });
    b.add('stone_table', -9.6, 5.2, { scale: 0.88 });

    b.tourPath = [
      [0, 13.8], [0, 8.2], [5.4, 5.4], [5.4, 2.6], [5.4, -0.2], [9.6, 2.5],
      [12.2, -6.4], [1.2, -12.4], [-9.4, -8.6], [-12.2, 3.2], [-6.6, 8.2],
    ];
    b.paintPath([[0, 14.5], [0, 8.0], [5.4, 5.6]], 'path', 0.95);
    b.paintPath([[5.4, -0.4], [12.2, -1.4], [12.2, -12.4], [-9.4, -12.4], [-12.2, -6.8], [-12.2, 8.4], [0, 8.4], [7.2, 10.4], [12.2, 10.4]], 'path', 0.95);

    b.addSightline('五峰山房对五老奇峰', '对景', [-1.2, 2.15, 9.6], [0.2, 2.45, -5.8], '隔宽阔荷池仰望错落嵌入青苔叠石山坡的五老太湖奇峰与北壁曲廊。');
    b.addSightline('月门框五老石峰', '框景', [0.0, 1.42, 18.8], [0.2, 2.25, -5.5], '由南墙圆门直框开阔荷池与五老石峰。');

    b.addViewpoint({ name: '五峰山房赏五老峰', subtitle: '明代石峰绝响 · 叠山理水', description: '立于荷池南岸退望明镜碧波，五座高低错落的明代太湖奇峰自然生于青苔叠石山坡之上，左临旱船、右映五峰石桥与环院曲廊。', poeticQuote: '五峰插汉云根古，一水涵空荷气清', cameraPos: [-1.2, 2.15, 9.6], lookAt: [0.2, 2.45, -5.8], mode: 'viewpoint' });
    b.addViewpoint({ name: '月洞门框五峰', subtitle: '峰林框景', description: '由南墙圆门框取碧水荷塘与五老石峰。', cameraPos: [0.0, 1.42, 18.8], lookAt: [0.2, 2.25, -5.5], mode: 'framing' });
    b.addViewpoint({ name: '旱船侧望五老奇峰', subtitle: '贴水舫亭 · 孤峰倒影', description: '自西岸旱船斜望五老孤峰、五峰石桥与东岸漱石山房。', cameraPos: [-4.6, 2.0, 2.4], lookAt: [2.4, 2.4, -6.0], mode: 'viewpoint' });
    b.addViewpoint({ name: '东壁半亭俯瞰荷池', subtitle: '东北高览峰池合璧', description: '自东北半亭南望五老峰背、荷池拱桥与五峰山房。', cameraPos: [9.8, 5.2, -9.8], lookAt: [-1.8, 1.8, 3.2], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    // 苏州博物馆花园 (I.M. Pei Geometric Water Court & 片石假山 — 严格对照实景构图)
    case 'suzhou-museum-garden': {
    const b = new BlueprintBuilder('sbm', 30, 1.5, 'paving');
    // Calm rectangular mirror pool at garden heart (r=13..17 => z in [-3.0, +4.5], c=7..22 => x in [-12.0, +12.0])
    // North shore (r<=12, z<=-3.0) stays cleanly dry for the wide black-pebble shoal, 片石假山 & pristine white canvas wall!
    b.fillRect(13, 7, 17, 22, 'water');
    // Clean west/southwest wing water-terrace platform for I.M. Pei's octagonal pavilion (never blocking the north canvas wall!)
    b.fillRect(15, 6, 17, 8, 'paving');
    // Crisp minimalist granite quay landings grounding BOTH ends of 水面几何木桥 (-3.7, 3.2 => c=12, r=17 & +4.1, 3.9 => c=17, r=17) while keeping r=13..16 & center r=17,c=13..16 pure mirror water!
    b.fillRect(17, 11, 17, 12, 'paving');
    b.fillRect(17, 17, 17, 18, 'paving');
    b.paintEllipseWorld(-15.6, -2.5, 3.8, 6.5, 'moss', 0.05, 1.0); // West bamboo court
    b.paintEllipseWorld(15.6, -2.0, 3.8, 6.5, 'moss', 0.05, 2.0); // East wisteria/bamboo court
    b.paintEllipseWorld(0, -13.2, 14.5, 4.2, 'moss', 0.06, 3.0); // Borrowed tree grove behind north wall

    b.addPerimeterWalls({
      moonGateOn: 'south',
      moonGatePlaque: '苏州博物馆',
      latticePattern: 'octagonal',
      wallVisualVariant: 'subo_geometric',
    });

    // Tall pristine unobstructed white northern canvas wall ("以壁为纸、以石为绘") + crisp stepped wing returns
    for (const wx of [-9.2, -4.6, 0, 4.6, 9.2]) {
      b.add('wall_white', wx, -7.4, {
        name: '片石假山北粉墙',
        rotation: 0,
        scale: 1.0,
        visualVariant: 'subo_geometric',
        architecturalNote: '以素白高粉墙为巨幅宣纸，无任何遮挡，衬托泰山片石如宋代米芾水墨云山。',
      });
    }
    b.add('wall_white', -12.6, -5.8, {
      name: '西折画壁',
      rotation: 28,
      scale: 0.92,
      visualVariant: 'subo_geometric',
    });
    b.add('wall_white', 12.6, -5.8, {
      name: '东折画壁',
      rotation: -28,
      scale: 0.92,
      visualVariant: 'subo_geometric',
    });

    // Wide sweeping continuous formation of Mi-Fu ink-wash sliced granite peaks on crushed black-pebble shoal
    const slicedStones: [number, number, number, number, string][] = [
      [-7.8, -4.75, 0, 1.02, '片石假山·西峦'],
      [-2.6, -4.65, 0, 1.06, '片石假山·中左峰'],
      [2.6, -4.7, 0, 1.04, '片石假山·中右峰'],
      [7.8, -4.78, 0, 1.0, '片石假山·东岫'],
    ];
    for (const [sx, sz, srot, ssc, sname] of slicedStones) {
      b.add('rock_yellow_hill', sx, sz, {
        name: sname,
        label: '片石假山',
        rotation: srot,
        scale: ssc,
        rockeryType: '黄石',
        visualVariant: 'subo_sliced_stone',
        architecturalNote: '贝聿铭精选泰山石剖片错落立于黑砾石浅滩与北白墙前，以壁为纸、以石为绘。',
      });
    }

    // Minimalist foreground water walkway grounded on BOTH granite quay landings with pure mirror water beneath!
    b.add('bridge_zigzag', 0.2, 3.6, {
      name: '水面几何木桥',
      rotation: 0,
      scale: 1.12,
      visualVariant: 'subo_geometric',
    });

    // I.M. Pei Modern Geometric Octagonal Pavilion cleanly separated from West Wing (zero building overlap!)
    b.add('pavilion_hex', -9.8, 2.4, {
      name: '几何八角凉亭',
      scale: 1.0,
      visualVariant: 'subo_geometric',
      architecturalNote: '极简抽象苏州飞檐之现代八角钢构水亭，偏置西翼水面而不遮挡北壁片石画卷。',
    });

    // Main Glass Entrance Hall & Modern Museum Wings (pure Pei minimalism, zero classical gold plaques)
    b.add('hall_main', 0, 14.2, {
      name: '中轴观园大厅',
      rotation: 180,
      scale: 1.2,
      visualVariant: 'subo_geometric',
      architecturalNote: '钢构玻璃与几何天窗构成现代主义观园序厅，北望一览无余的片石水墨长卷。',
    });
    b.add('study', -16.6, -1.8, {
      name: '竹林禅院·西馆',
      rotation: 90,
      scale: 1.02,
      visualVariant: 'subo_geometric',
    });
    b.add('study', 15.8, -1.6, {
      name: '紫藤园·东轩',
      rotation: -90,
      scale: 1.02,
      visualVariant: 'subo_geometric',
    });
    // Connected Minimalist Geometric Galleries framing East & South-West museum courts (never obstructing north vista or VP2!)
    b.add('corridor_straight', 14.8, 3.8, {
      name: '东翼几何连廊北',
      rotation: 90,
      scale: 1.04,
      visualVariant: 'subo_geometric',
    });
    b.add('corridor_straight', 14.8, 8.8, {
      name: '东翼几何连廊南',
      rotation: 90,
      scale: 1.04,
      visualVariant: 'subo_geometric',
    });
    b.add('corridor_corner', 14.8, 14.0, {
      name: '东南几何转廊',
      rotation: 180,
      scale: 1.0,
      visualVariant: 'subo_geometric',
    });
    b.add('corridor_straight', 9.6, 14.0, {
      name: '南庭东几何廊',
      rotation: 0,
      scale: 1.04,
      visualVariant: 'subo_geometric',
    });
    b.add('corridor_straight', -9.6, 14.0, {
      name: '南庭西几何廊',
      rotation: 0,
      scale: 1.04,
      visualVariant: 'subo_geometric',
    });
    b.add('corridor_corner', -14.8, 14.0, {
      name: '西南几何转廊',
      rotation: 90,
      scale: 1.0,
      visualVariant: 'subo_geometric',
    });
    b.add('wall_lattice', -11.2, 7.2, {
      name: '六角几何洞窗墙',
      rotation: 90,
      latticePattern: 'octagonal',
      visualVariant: 'subo_geometric',
    });

    // Lush towering borrowed canopy rising directly behind the unobstructed white northern canvas wall!
    b.add('tree_pine', -9.2, -11.2, { name: '借景拙政园古松', scale: 1.45 });
    b.add('tree_maple', -3.6, -11.6, { name: '借景拙政园古树', scale: 1.48 });
    b.add('tree_osmanthus', 2.4, -11.2, { name: '墙北常绿香樟', scale: 1.52 });
    b.add('tree_pine', 8.4, -11.4, { name: '借景古柏', scale: 1.42 });
    b.add('tree_willow', -0.6, -13.6, { name: '借景高柳', scale: 1.45 });
    b.add('bamboo_grove', -11.8, -10.5, { name: '北壁修竹', scale: 1.35 });
    b.add('bamboo_grove', 11.6, -10.5, { name: '东隅翠竹', scale: 1.32 });
    b.add('tree_maple', -15.6, -12.2, { name: '西庭红枫', scale: 1.2 });
    b.add('tree_maple', 15.6, -11.6, { name: '紫藤园红枫', scale: 1.2 });
    b.add('tree_magnolia', 17.8, 6.2, { name: '文徵明古紫藤新株', scale: 1.15 });
    b.add('bamboo_grove', -16.2, 7.2, { name: '翠竹微庭院', scale: 1.28 });
    b.add('bamboo_grove', -15.8, -6.5, { name: '孝顺竹丛', scale: 1.2 });
    b.add('bamboo_grove', 18.2, 2.8, { name: '东院修竹', scale: 1.18 });
    b.add('lantern_stone', -4.2, 8.8, { scale: 0.85 });
    b.add('lantern_stone', 4.2, 8.8, { scale: 0.85 });
    b.add('lantern_stone', -4.2, 18.2, { scale: 0.85 });
    b.add('lantern_stone', 4.2, 18.2, { scale: 0.85 });

    b.tourPath = [[0, 18.5], [0, 8.2], [-3.7, 3.2], [0.2, 3.6], [4.1, 3.9], [10.8, 6.2], [-8.2, 7.2]];
    b.paintPath([[0, 18.5], [0, 8.2], [-10.5, 8.2], [11.2, 8.2]], 'paving', 1.2);
    b.addSightline('大厅北望片石云山', '对景', [0.3, 2.0, 7.2], [0, 2.1, -5.0], '自南池畔无遮挡平望，镜面浅池、黑砾滩与北粉墙泰山片石如米芾水墨长卷。');
    b.addSightline('六角几何洞窗框翠竹', '框景', [-7.2, 1.65, 7.2], [-16.2, 2.0, 7.2], '极简六角几何洞窗将西庭翠竹剪裁成水墨画框。');
    b.addViewpoint({
      name: '北望片石水墨云山',
      subtitle: '贝聿铭“以壁为纸以石为绘”经典全景',
      description: '立于南畔临水桥前直望，平镜池水倒映黑砾石浅滩与连绵泰山片石假山，背后素白高墙衬出拙政园借绿古林。',
      poeticQuote: '以壁为纸，片石绘出米家山水；借光作画，新馆延续吴门文藤。',
      cameraPos: [0.3, 1.95, 7.1],
      lookAt: [0.0, 2.25, -5.2],
      mode: 'viewpoint',
    });
    b.addViewpoint({
      name: '六角几何洞窗框翠竹',
      subtitle: '现代抽象几何漏窗光影框景',
      description: '透过展廊极简六角几何洞窗凝望西院翠竹微庭院与素白光影粉墙。',
      poeticQuote: '中而新，苏而新，不高不大不突出。',
      cameraPos: [-7.0, 1.65, 7.2],
      lookAt: [-16.2, 2.0, 7.2],
      mode: 'framing',
    });
    b.addViewpoint({
      name: '紫藤园畔望几何八角亭',
      subtitle: '西翼八角水亭与片石长卷对话',
      description: '自东轩紫藤庭院斜望西翼现代几何八角水亭、曲桥与北壁片石倒影。',
      cameraPos: [8.4, 2.4, 7.8],
      lookAt: [-5.8, 1.9, 0.2],
      mode: 'viewpoint',
    });
    b.addViewpoint({
      name: '俯瞰新苏式几何山水',
      subtitle: '高视点鸟瞰化整为零的建筑群',
      description: '俯瞰苏州博物馆花园深灰花岗岩切面屋顶环抱中心澄池、西翼八角水亭与北岸片石假山。',
      cameraPos: [-16.2, 13.5, 15.8],
      lookAt: [0, 1.8, -1.0],
      mode: 'viewpoint',
    });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    // 可园 (Ke Yuan — 书院园林, 与沧浪亭一水相望)
    case 'ke-yuan': {
    const b = new BlueprintBuilder('ky', 26, 1.5, 'paving');
    // Iconic Expansive Academy Pool 挹清池 + Southwest Moss-Skirted Hill for 浩歌亭 (26x26, world [-19.5,+19.5])
    b.paintEllipseWorld(-1.2, -0.8, 8.2, 6.4, 'water', 0.1, 1.9);
    b.paintEllipseWorld(-11.2, 9.6, 4.8, 4.4, 'moss', 0.1, 2.6);
    b.paintEllipseWorld(-11.2, 9.6, 3.6, 3.2, 'mound', 0.12, 2.6);

    // Precision-grounded abutments & open mirror channel for 挹清石桥 shifted to southern cove (-1.2, 3.6, rot: 0, scale: 0.94)
    // Leaving the ENTIRE central & northern 挹清池 wide and unbroken in front of 博约楼 & 坐春舻!
    // endA (-3.93, 3.6 => c=10, r=15) on West shore pier; center (-1.2, 3.6 => c=12, r=15) over water; endB (+1.53, 3.6 => c=14, r=15) on East pier!
    b.fillRect(13, 11, 16, 13, 'water');
    b.fillRect(14, 8, 16, 10, 'paving');
    b.fillRect(14, 14, 16, 17, 'paving');
    // Guarantee open water under 坐春舻 mid/prow (c=7..10, r=9..11) & dry paving for stern (c=4..6, r=7..9)
    b.fillRect(9, 7, 11, 10, 'water');
    b.fillRect(7, 4, 9, 6, 'paving');
    // Guarantee open water under 濯缨处 front piers (-2.8, 5.5 => c=11, r=16) & dry paving for rear (-2.8, 8.2 => r=18)
    b.fillRect(16, 10, 17, 12, 'water');
    b.fillRect(18, 9, 20, 13, 'paving');

    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '可园', latticePattern: 'ice_crack', useCloudWalls: true });

    // Academy Halls, Library Tower, Stone Boat & Secondary Courts
    b.add('hall_main', 11.4, 0.5, { name: '挹清堂', plaqueText: '挹清堂', coupletUpper: '检诗书百卷通今博古', coupletLower: '赏池水一泓正本清源', rotation: -90, scale: 1.06, architecturalNote: '东岸书院主厅，临水高台开敞，名联「检诗书百卷通今博古，赏池水一泓正本清源」。' });
    b.add('tower', -1.2, -12.0, { name: '博约楼', plaqueText: '博约楼', coupletUpper: '近水楼台先得月', coupletLower: '向阳花木易为春', rotation: 0, scale: 1.04, architecturalNote: '二层藏书重楼，昔藏古籍八万余卷，登楼可南眺沧浪亭苍翠山林。' });
    b.add('hall_mandarin', 11.2, 12.6, { name: '学古堂', plaqueText: '学古堂', rotation: 180, scale: 0.96, visualVariant: 'courtyard_hall', architecturalNote: '正谊书院核心讲堂，庄重明朗。' });
    b.add('stone_boat', -8.0, -5.2, { name: '坐春舻', plaqueText: '坐春舻', rotation: -28, scale: 0.98, architecturalNote: '池西北临水旱船，船尾泊岸、船首直探碧波，取黄庭坚春风坐化雅意。' });
    b.add('pavilion_hex', -11.2, 9.6, { name: '浩歌亭', plaqueText: '浩歌亭', yOffset: 1.15, rotation: 45, scale: 0.96, architecturalNote: '立于西南山巅，与隔水沧浪亭遥遥相对，成「一水双亭」奇观。' });
    b.add('waterside_lounge', -2.8, 7.6, { name: '濯缨处', plaqueText: '濯缨处', rotation: 180, scale: 0.94, architecturalNote: '池南临水轩榭，后坐南岸、前柱架水，呼应沧浪濯缨古韵。' });
    // Secondary Academy Studies grounding NE & NW corners
    b.add('study', 11.8, -12.0, { name: '正谊书院斋', plaqueText: '正谊书院', rotation: -35, scale: 0.9, roofStyle: 'juanpeng', architecturalNote: '东北书斋，承接博约楼与东岸曲廊。' });
    b.add('study', -13.8, -11.8, { name: '墨池书轩', plaqueText: '墨池轩', rotation: 35, scale: 0.88, roofStyle: 'juanpeng', architecturalNote: '西北清静读经斋室，修竹古梅环伺。' });

    // Grounded Bridge & Continuous Connected Academy Galleries
    b.add('bridge_arch', -1.2, 3.6, { name: '挹清石桥', rotation: 0, scale: 0.94 });
    b.add('corridor_straight', 5.4, -12.0, { name: '北岸书院廊', rotation: 0, scale: 1.04 });
    b.add('corridor_corner', 15.0, -7.2, { name: '东廊北转角', rotation: -90, scale: 0.92 });
    b.add('corridor_straight', 15.0, -2.2, { name: '挹清北后廊', rotation: 90, scale: 0.96 });
    b.add('corridor_straight', 15.0, 6.2, { name: '学古东连廊', rotation: 90, scale: 1.02 });
    b.add('corridor_corner', 15.0, 11.4, { name: '东廊南转角', rotation: 180, scale: 0.92 });
    b.add('corridor_corner', -15.4, -6.2, { name: '西廊北转角', rotation: 0, scale: 0.92 });
    b.add('corridor_straight', -15.4, -1.2, { name: '西岸书院廊北', rotation: 90, scale: 1.02 });
    b.add('corridor_straight', -15.4, 3.8, { name: '西岸书院廊南', rotation: 90, scale: 1.02 });
    b.add('corridor_corner', -15.4, 9.0, { name: '西廊南转角', rotation: 90, scale: 0.92 });

    // Grounded Rockeries (Zero Overhang!) & Unobstructed Botanical Framing
    b.add('rock_yellow_hill', -12.2, 2.8, { name: '西南土石山', yOffset: -0.06, rotation: 130, scale: 0.98 });
    b.add('rock_taihu_peak', -6.8, -11.4, { name: '池西孤峰', scale: 0.98 });
    b.add('rock_scatter', 5.2, 7.6, { name: '学古前庭石', scale: 0.9 });

    b.add('lotus_pond', -4.2, -2.2, { scale: 1.12 });
    b.add('lotus_pond', 2.4, -2.6, { scale: 1.1 });
    b.add('lotus_pond', 1.2, 0.8, { scale: 1.06 });
    b.add('tree_osmanthus', 11.4, -6.4, { name: '百年金桂', scale: 1.16 });
    b.add('tree_magnolia', 6.4, 14.2, { name: '古广玉兰', scale: 1.15 });
    b.add('tree_willow', -9.4, 4.6, { name: '西岸垂柳', scale: 1.06 });
    b.add('tree_willow', 8.4, -9.6, { name: '东北岸垂柳', scale: 1.04 });
    b.add('tree_maple', 3.0, 12.2, { name: '可园丹枫', scale: 1.12 });
    b.add('tree_maple', -14.8, 13.4, { scale: 1.15 });
    b.add('tree_pine', -7.2, -15.2, { scale: 1.18 });
    b.add('tree_plum', -2.6, 12.6, { name: '挹清古梅', scale: 1.08 });
    b.add('tree_plum', 15.6, -15.2, { scale: 1.1 });
    b.add('bamboo_grove', -16.4, -15.0, { scale: 1.18 });
    b.add('bamboo_grove', 16.4, 15.6, { scale: 1.16 });
    b.add('plant_banana', -6.8, 13.8, { scale: 1.02 });

    b.add('lantern_stone', 7.4, 5.6, { scale: 0.92 });
    b.add('lantern_stone', -5.6, 7.2, { scale: 0.94 });
    b.add('lantern_stone', -3.6, -8.8, { scale: 0.94 });
    b.add('lantern_stone', 3.4, -8.8, { scale: 0.94 });
    b.add('lantern_stone', -2.6, 15.8, { scale: 0.94 });
    b.add('lantern_stone', 2.6, 15.8, { scale: 0.94 });
    b.add('stone_table', 6.2, 10.6, { scale: 0.94 });
    b.add('stone_table', -9.4, -12.6, { scale: 0.92 });

    b.tourPath = [
      [0, 15.8], [6.4, 10.2], [7.2, 3.6], [1.6, 3.6], [-1.2, 3.6], [-4.0, 3.6],
      [-15.4, -1.2], [-8.0, -5.2], [-1.2, -8.6], [11.8, -9.2], [11.2, 8.8],
    ];
    b.paintPath([[0, 16.4], [0, 10.2], [7.2, 10.2], [7.2, 3.6], [1.6, 3.6]], 'path', 0.95);
    b.paintPath([[-4.0, 3.6], [-15.4, 3.8], [-15.4, -6.2], [-13.8, -11.8], [-1.2, -9.2], [11.8, -12.0], [15.0, -7.2], [15.0, 11.4], [7.2, 10.2]], 'path', 0.95);

    b.addSightline('挹清堂西望坐春舻', '对景', [7.6, 2.25, 3.4], [-2.4, 2.2, -5.8], '书院主厅前隔开阔澄池平望坐春舻旱船与博约重楼。');
    b.addSightline('南墙月门框挹清池', '框景', [-0.17, 1.32, 21.08], [1.2, 1.95, -4.0], '南侧月门框取挹清池、丹枫古梅、挹清石桥与博约重楼。');

    b.addViewpoint({ name: '挹清堂临池望楼', subtitle: '书院主厅平望碧池与博约楼', description: '自挹清堂南轩退望开阔挹清池镜波，左映挹清石桥与坐春舻，右对朗然无遮的北岸博约楼与书院游廊。', poeticQuote: '检诗书百卷通今博古，赏池水一泓正本清源。', cameraPos: [7.6, 2.25, 3.4], lookAt: [-2.4, 2.2, -5.8], mode: 'viewpoint' });
    b.addViewpoint({ name: '花墙漏窗借沧浪', subtitle: '跨水互借双园框景', description: '由南门框取园内挹清池、丹枫古梅、濯缨处与博约楼书香清境。', poeticQuote: '沧浪一水隔尘嚣，旧筑山林未寂寥。', cameraPos: [-0.17, 1.32, 21.08], lookAt: [1.2, 1.95, -4.0], mode: 'framing' });
    b.addViewpoint({ name: '坐春舻泊影听风', subtitle: '旱船临波望挹清堂', description: '自西北坐春舻船首东南望挹清石桥、东岸挹清堂与古桂满庭。', cameraPos: [-5.4, 2.0, -3.2], lookAt: [7.5, 2.2, 0.8], mode: 'viewpoint' });
    b.addViewpoint({ name: '浩歌亭高览池山', subtitle: '西南山巅全景俯瞰', description: '高览可园三分水面、书院厅楼与环池曲廊。', cameraPos: [-14.2, 10.2, 13.5], lookAt: [0.5, 1.8, -0.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    // 畅园 (Chang Yuan — 螺蛳壳里做道场, 清代袖珍精园典范)
    case 'chang-yuan': {
    const b = new BlueprintBuilder('cy', 22, 1.5, 'paving');
    // Intimate Central Jewel-Box Pond & Lush Moss-Skirted SW Mound (22x22, world [-16.5,+16.5])
    b.paintEllipseWorld(0, 0.2, 5.2, 6.0, 'water', 0.1, 1.5);
    // Moss apron around SW mound eliminates stretched paving tiles along the mound slope!
    b.paintEllipseWorld(-9.4, 8.6, 4.6, 4.4, 'moss', 0.1, 3.1);
    b.paintEllipseWorld(-9.4, 8.6, 3.1, 2.9, 'mound', 0.12, 3.1);

    // Guarantee open water under 涤我尘襟 front piers (4.8, -3.2 => c=14, r=8) & dry paving for rear (7.2, -3.2 => c=15)
    b.fillRect(7, 13, 9, 14, 'water');
    b.fillRect(7, 15, 10, 16, 'paving');
    b.fillRect(10, 12, 11, 14, 'water');
    // Precision-grounded abutments & open cove for 平石小曲桥 (0, 3.8, rot: 8, scale: 0.92)
    // endA (-2.9, 3.7 => c=9, r=13) on West pier; center (0, 3.8 => c=11, r=13) over water; endB (+2.9, 3.9 => c=12, r=13) on East pier!
    b.fillRect(12, 10, 15, 11, 'water');
    b.fillRect(12, 7, 14, 9, 'paving');
    b.fillRect(12, 12, 14, 14, 'paving');

    b.addPerimeterWalls({ moonGateOn: 'east', moonGatePlaque: '畅园', latticePattern: 'begonia', useCloudWalls: true });

    // Core Jewel-Box Pavilions & Studios
    b.add('hall_main', 0, -10.4, { name: '桐华书屋', plaqueText: '桐华书屋', coupletUpper: '满园春色堪入画', coupletLower: '一池秋水总宜诗', rotation: 0, scale: 0.98, roofStyle: 'juanpeng', architecturalNote: '北岸核心主厅，南出临水月台，将小池全幅收于眼底。' });
    b.add('study', -10.2, -3.4, { name: '留云山房', plaqueText: '留云山房', coupletUpper: '春秋多佳日', coupletLower: '山水有清音', rotation: 85, scale: 0.9, architecturalNote: '西岸倚山书轩，静看闲云驻窗。' });
    b.add('waterside_lounge', 6.0, -3.2, { name: '涤我尘襟', plaqueText: '涤我尘襟', rotation: -90, scale: 0.92, architecturalNote: '东岸临水船厅小榭，后坐东岸、前柱入水，清波洗尘。' });
    b.add('study', 8.6, 10.4, { name: '延晖成趣轩', plaqueText: '延晖成趣', coupletUpper: '花如解语应多事', coupletLower: '石不能言最可人', rotation: -145, scale: 0.88 });
    b.add('pavilion_hex', -9.4, 8.6, { name: '待月亭', plaqueText: '待月亭', yOffset: 1.18, rotation: 40, scale: 0.92, architecturalNote: '踞西南假山之巅，与东北桐华书屋成黄金对角线，亭影朗然无遮。' });
    b.add('pavilion_half', 13.0, 5.4, { name: '惠风半亭', plaqueText: '惠风', rotation: -90, scale: 0.84, architecturalNote: '东壁依墙小亭，衔接东墙月门与延晖成趣轩。' });

    // Grounded Bridge & Continuous Ring Corridor (环池复折游廊 — zero floating stubs!)
    b.add('bridge_zigzag', 0, 3.8, { name: '平石小曲桥', rotation: 8, scale: 0.92 });
    b.add('corridor_corner', -10.4, -10.4, { name: '西北环池曲廊', rotation: 0, scale: 0.94 });
    b.add('corridor_straight', -5.6, -10.4, { name: '北廊西段', rotation: 0, scale: 0.94 });
    b.add('corridor_straight', -10.4, -6.2, { name: '西廊北段', rotation: 90, scale: 0.84 });
    b.add('corridor_straight', 4.8, -10.4, { name: '北廊东段', rotation: 0, scale: 0.94 });
    b.add('corridor_corner', 9.6, -10.4, { name: '东北环池转廊', rotation: -90, scale: 0.94 });
    b.add('corridor_straight', 9.6, -5.4, { name: '东岸复折廊', rotation: 90, scale: 0.98 });
    b.add('corridor_straight', -3.6, 10.6, { name: '南岸曲廊西', rotation: 0, scale: 0.98 });
    b.add('corridor_straight', 1.4, 10.6, { name: '南岸曲廊东', rotation: 0, scale: 0.98 });

    // Rockeries (Zero Building Overlaps!) & Unobstructed Four-Season Flora (Clear Diagonal to 待月亭!)
    b.add('rock_yellow_hill', -10.8, 2.8, { name: '西南山洞假山', rotation: 120, scale: 0.94 });
    b.add('rock_taihu_peak', -5.8, -6.6, { name: '太湖石峰', scale: 0.88 });
    b.add('rock_scatter', 3.4, 7.2, { name: '南庭置石', scale: 0.82 });

    b.add('lotus_pond', -1.8, -1.6, { scale: 0.95 });
    b.add('lotus_pond', 2.0, 0.2, { scale: 0.92 });
    b.add('tree_maple', 6.4, 3.0, { name: '畅园丹枫', scale: 1.14 });
    b.add('tree_maple', -13.0, 6.2, { name: '临水鸡爪槭', scale: 1.06 });
    b.add('tree_osmanthus', 4.6, -7.2, { name: '百年古桂', scale: 1.05 });
    b.add('tree_magnolia', 12.6, -7.8, { name: '白玉兰', scale: 1.04 });
    b.add('tree_plum', 10.8, -2.1, { name: '畅园红梅', scale: 1.06 });
    b.add('tree_plum', -13.0, 12.2, { name: '百年腊梅', scale: 1.02 });
    b.add('tree_pine', -13.4, -12.8, { scale: 1.08 });
    b.add('tree_willow', -7.4, -6.4, { name: '西北岸垂柳', scale: 0.96 });
    b.add('bamboo_grove', 13.0, 10.2, { scale: 1.06 });
    b.add('bamboo_grove', 13.0, -13.2, { scale: 1.08 });
    b.add('plant_banana', 1.8, 13.2, { scale: 0.96 });

    b.add('lantern_stone', 3.8, -7.4, { scale: 0.88 });
    b.add('lantern_stone', -2.6, -7.2, { scale: 0.88 });
    b.add('lantern_stone', -3.6, 5.4, { scale: 0.86 });
    b.add('lantern_stone', 3.6, 5.4, { scale: 0.86 });
    b.add('lantern_stone', 12.2, 2.6, { scale: 0.88 });
    b.add('stone_table', -5.2, 13.0, { scale: 0.88 });
    b.add('stone_table', 12.4, -3.8, { scale: 0.86 });

    b.tourPath = [
      [12.5, 0.8], [9.6, -5.4], [0, -7.4], [-10.2, -6.2], [-3.2, 3.8],
      [0, 3.8], [3.2, 3.8], [8.6, 7.6], [-3.6, 10.6], [-8.8, 7.2],
    ];
    b.paintPath([[13.5, 0], [9.6, -10.4], [-10.4, -10.4], [-10.4, -3.4], [-3.2, 3.8]], 'path', 0.9);
    b.paintPath([[3.2, 3.8], [8.6, 10.4], [-3.6, 10.6], [-8.8, 8.6]], 'path', 0.9);

    b.addSightline('桐华书屋对角望待月亭', '对景', [1.2, 2.2, -6.0], [-9.4, 3.0, 8.6], '斜向对角拉深小园纵深，曲桥碧波与山巅待月亭朗然入画。');
    b.addSightline('东月门框畅园池影', '框景', [18.22, 1.40, 0.01], [-2.5, 1.75, 0.4], '东门洞收纳畅园小池、丹枫红梅、平石曲桥、涤我尘襟与留云山房。');

    b.addViewpoint({ name: '桐华书屋对角望亭', subtitle: '小中见大 · 黄金对角线', description: '自桐华书屋前庭斜望碧池曲桥、南岸曲廊、西南黄石假山与山巅朗然可见的待月亭。', poeticQuote: '满园春色堪入画，一池秋水总宜诗。', cameraPos: [1.2, 2.2, -6.0], lookAt: [-5.2, 2.2, 5.2], mode: 'viewpoint' });
    b.addViewpoint({ name: '东月门框畅园池影', subtitle: '一门收尽袖珍山水', description: '立于东墙月洞门外，一池清波、丹枫红梅、平石小曲桥、涤我尘襟与留云山房豁然入框。', cameraPos: [18.22, 1.40, 0.01], lookAt: [-2.5, 1.75, 0.4], mode: 'framing' });
    b.addViewpoint({ name: '涤我尘襟平望小池', subtitle: '水榭凭栏 · 留云山房对景', description: '立于东岸涤我尘襟船厅西望碧池莲叶、西山洞壑与留云山房。', poeticQuote: '春秋多佳日，山水有清音', cameraPos: [3.2, 2.0, -2.6], lookAt: [-8.2, 2.0, -0.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '待月亭巅俯察幽池', subtitle: '西南山巅纵览清代精园', description: '自西南高亭俯瞰畅园环池复折游廊与玲珑水庭。', cameraPos: [-11.8, 8.8, 11.6], lookAt: [1.0, 1.6, -1.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    // 曲园 (Qu Yuan — 俞樾故居, 前宅后园 L形曲尺布局)
    case 'qu-yuan': {
    const b = new BlueprintBuilder('qy', 22, 1.5, 'paving');
    // Expanded Winding Crescent Pond (曲水) on West side + 竹里馆 Moss Court (22x22, world [-16.5,+16.5])
    b.paintEllipseWorld(-6.8, 1.4, 3.4, 6.4, 'water', 0.1, 2.7);
    b.paintEllipseWorld(7.2, -9.8, 4.2, 3.0, 'moss', 0.08, 1.4);

    // Precision-grounded East-West bridge abutments & creek channel for 曲水小桥 shifted north (-6.8, 0.2, rot: 0, scale: 0.84)
    // endA (-9.24, 0.2 => c=4, r=11) on West bank; center (-6.8, 0.2 => c=6, r=11) over water; endB (-4.36, 0.2 => c=8, r=11) on East bank!
    b.fillRect(9, 6, 13, 7, 'water');
    b.fillRect(10, 3, 12, 4, 'paving');
    b.fillRect(10, 8, 12, 9, 'paving');

    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '曲园', latticePattern: 'ice_crack', useCloudWalls: true });

    // Southeast Residential Halls (前宅五进)
    b.add('hall_main', 6.6, 4.2, { name: '春在堂', plaqueText: '春在堂', coupletUpper: '花落春仍在', coupletLower: '天高日自明', rotation: 180, scale: 0.96, visualVariant: 'courtyard_hall', architecturalNote: '悬曾国藩手书「春在堂」匾，为晚清经学大师俞樾著书立说主厅。' });
    b.add('hall_main', 6.6, 11.4, { name: '乐知堂', plaqueText: '乐知堂', coupletUpper: '且住为佳何必穷胜事', coupletLower: '集思广益岂惟助清谈', rotation: 180, scale: 0.92, visualVariant: 'courtyard_hall' });
    // Dividing wall with moon gate between house & L-shaped garden
    b.add('gate_moon', 1.8, -2.5, { name: '曲园内月门', plaqueText: '曲则全', rotation: 0, scale: 0.95 });
    b.add('wall_lattice', 6.4, -2.5, { rotation: 0, latticePattern: 'ice_crack', scale: 0.95 });
    b.add('wall_lattice', 11.0, -2.5, { rotation: 0, latticePattern: 'begonia', scale: 0.95 });

    // North & West L-Shaped Scholar's Garden (回峰阁, 曲水亭, 认春轩, 达斋, 小竹里馆)
    b.add('tower', -11.8, -2.5, { name: '回峰阁', plaqueText: '回峰阁', rotation: 90, scale: 0.92 });
    b.add('pavilion_hex', -9.4, 10.6, { name: '曲水亭', plaqueText: '曲水亭', rotation: 35, scale: 0.88 });
    b.add('study', -1.4, 11.6, { name: '认春轩', plaqueText: '认春轩', rotation: 180, scale: 0.86, roofStyle: 'juanpeng', architecturalNote: '西园南隅花轩，凭窗春色满径。' });
    b.add('study', -3.2, -10.2, { name: '达斋', plaqueText: '达斋', rotation: 0, scale: 0.9 });
    b.add('study', 7.4, -10.2, { name: '小竹里馆', plaqueText: '小竹里馆', rotation: 0, scale: 0.88 });

    // Grounded Bridge & Continuous Connected 诗碑曲廊 Chain (zero stubs!)
    b.add('bridge_arch', -6.8, 0.2, { name: '曲水小桥', rotation: 0, scale: 0.84 });
    b.add('corridor_corner', -11.8, -10.2, { name: '诗碑曲廊', rotation: 0, scale: 0.92 });
    b.add('corridor_straight', -7.4, -10.2, { name: '北壁诗碑廊西', rotation: 0, scale: 0.9 });
    b.add('corridor_straight', 2.0, -10.2, { name: '竹里连廊', rotation: 0, scale: 0.92 });
    b.add('corridor_straight', -11.8, 3.6, { name: '西岸曲廊', rotation: 90, scale: 0.98 });
    b.add('corridor_corner', -11.8, 8.6, { name: '曲水南转廊', rotation: 90, scale: 0.88 });

    // Rockeries (Zero Building Overlaps!) & Unobstructed Flora (Blocking Willow Relocated!)
    b.add('rock_taihu_peak', -3.2, -3.8, { name: '回峰太湖石', scale: 0.96 });
    b.add('rock_scatter', -3.0, 4.4, { name: '东岸湖石', scale: 0.82 });
    b.add('rock_taihu_peak', 12.2, -6.2, { name: '竹里峰石', scale: 0.92 });

    b.add('lotus_pond', -6.8, -2.6, { scale: 0.88 });
    b.add('lotus_pond', -6.8, 4.4, { scale: 0.9 });
    b.add('bamboo_grove', 12.4, -9.8, { name: '小竹里修竹', scale: 1.15 });
    b.add('bamboo_grove', 3.4, -12.8, { scale: 1.1 });
    b.add('bamboo_grove', -13.6, -13.2, { scale: 1.12 });
    b.add('tree_plum', -0.4, -7.4, { name: '曲园红梅', scale: 1.04 });
    b.add('tree_plum', -12.6, 12.4, { name: '古腊梅', scale: 1.05 });
    b.add('tree_pine', -8.4, -7.2, { scale: 1.06 });
    b.add('tree_willow', -10.2, -7.4, { name: '回峰垂柳', scale: 1.02 });
    b.add('tree_osmanthus', 12.8, 7.6, { scale: 1.06 });
    b.add('tree_maple', 4.4, -7.2, { name: '竹里丹枫', scale: 1.06 });
    b.add('tree_maple', 1.4, 6.2, { scale: 1.02 });
    b.add('plant_banana', 10.8, -5.2, { scale: 1.0 });
    b.add('plant_banana', 1.8, 12.6, { scale: 0.96 });

    b.add('lantern_stone', -0.2, 0.6, { scale: 0.88 });
    b.add('lantern_stone', -3.2, 2.4, { scale: 0.84 });
    b.add('lantern_stone', -9.2, 2.8, { scale: 0.84 });
    b.add('lantern_stone', 2.4, -6.8, { scale: 0.88 });
    b.add('lantern_stone', 2.4, 13.8, { scale: 0.88 });
    b.add('stone_table', 6.8, -6.4, { scale: 0.88 });
    b.add('stone_table', -5.4, 12.0, { scale: 0.86 });

    b.tourPath = [
      [6.6, 14.5], [1.8, 2.2], [1.8, -2.5], [7.4, -6.5], [-3.2, -6.5],
      [-4.2, 0.2], [-6.8, 0.2], [-9.2, 0.2], [-11.8, 3.6], [-9.4, 7.8], [-1.4, 8.6],
    ];
    b.paintPath([[6.6, 14.8], [1.8, 10.6], [1.8, -6.8], [7.4, -6.8]], 'path', 0.9);
    b.paintPath([[1.8, -6.8], [-11.8, -10.2], [-11.8, 8.6], [-9.4, 8.6], [-1.4, 8.6]], 'path', 0.9);
    b.paintPath([[-11.8, 0.2], [-9.2, 0.2]], 'path', 0.85);
    b.paintPath([[-4.2, 0.2], [1.8, 0.2]], 'path', 0.85);

    b.addSightline('曲水亭望回峰阁', '对景', [-3.4, 2.15, 8.6], [-8.4, 2.5, -2.8], '退望弯月曲水与青石拱桥，全幅展现二层回峰阁、回峰太湖石与达斋曲廊。');
    b.addSightline('小竹里馆洞门框影', '框景', [1.8, 1.56, 0.55], [1.8, 1.92, -9.8], '由曲园内月门窥望小竹里馆丹枫红梅、翠竹与湖石疏影。');

    b.addViewpoint({ name: '曲水亭畔望回峰', subtitle: '曲尺西园核心山水视角', description: '退立曲水东南池畔，弯月细池碧波倒映曲水小桥，全幅朗然收纳二层回峰阁、回峰太湖石峰与北壁诗碑曲廊。', poeticQuote: '小小园林曲尺形，回峰阁外竹青青。', cameraPos: [-3.4, 2.15, 8.6], lookAt: [-8.4, 2.5, -2.8], mode: 'viewpoint' });
    b.addViewpoint({ name: '小竹里馆洞门框影', subtitle: '粉墙修竹经典文人画框', description: '由曲园内月门窥望小竹里馆丹枫红梅、翠竹与湖石疏影。', poeticQuote: '曲则全，枉则直。', cameraPos: [1.8, 1.56, 0.55], lookAt: [1.8, 1.92, -9.8], mode: 'framing' });
    b.addViewpoint({ name: '达斋南望曲水石桥', subtitle: '经学书斋 · 溪桥柳岸', description: '自达斋前庭南望弯月细溪、青石拱桥与曲水亭飞檐。', poeticQuote: '花落春仍在，天高日自明', cameraPos: [-4.2, 2.1, -6.2], lookAt: [-6.8, 1.8, 4.2], mode: 'viewpoint' });
    b.addViewpoint({ name: '回峰阁俯瞰曲尺园', subtitle: '高览前宅后园精巧格局', description: '自西侧回峰阁高处纵览曲园L形西园北庭与春在堂大宅。', cameraPos: [-13.2, 9.2, -10.8], lookAt: [1.5, 1.8, 2.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    // 寒山寺 (Han Shan Si — 古运河照壁 + 大雄宝殿 + 六角钟楼 + 单峰唐风普明宝塔)
    case 'hanshan-si': {
    const b = new BlueprintBuilder('hss', 28, 1.5, 'paving');
    // Western Grand Canal Towpath (c=0..1), Grand Canal Water (c=2..4), Inner Pagoda Pond & Moss-Skirted Mound (28x28, world [-21,+21])
    b.fillRect(0, 0, 27, 1, 'paving'); // 枫桥古街西岸石堤 (grounds 解脱桥 west abutment!)
    b.fillRect(0, 2, 27, 4, 'water'); // 京杭古运河
    b.fillRect(0, 5, 27, 6, 'paving'); // 寒山寺山门码头 (grounds 解脱桥 east abutment!)
    b.paintEllipseWorld(10.5, -7.6, 4.0, 2.8, 'water', 0.1, 2.2);
    b.paintEllipseWorld(13.4, 3.6, 5.0, 5.0, 'moss', 0.1, 3.5);
    b.paintEllipseWorld(13.4, 3.6, 3.8, 3.8, 'mound', 0.1, 3.5);

    b.addPerimeterWalls({ skipWest: true, minZ: -19.5, moonGateOn: 'south', moonGatePlaque: '妙利宗风', latticePattern: 'swastika', useCloudWalls: true });

    // Grounded Grand Canal Stone Bridge 解脱桥 (west end -18.8 [c=1] on Towpath, center -15.7 [c=3] over Canal, east end -12.6 [c=5] on Temple Quay!)
    b.add('bridge_arch', -15.7, 0, { name: '解脱桥', rotation: 0, scale: 1.06 });
    // Temple Screen Wall flanking the north edge of the forecourt (visible beside the bridge without wall-blocking 大雄宝殿!)
    b.add('wall_white', -10.6, -6.2, { name: '寒山寺照壁', plaqueText: '寒山寺', rotation: 90, scale: 1.04, visualVariant: 'cloud_wall' });

    // Central Temple Axis (facing West toward Grand Canal, offset cleanly north so 普明宝塔 stands unobstructed beside it!)
    b.add('hall_main', -0.6, -3.4, { name: '大雄宝殿', plaqueText: '妙利宗风', coupletUpper: '夜半钟声传千载', coupletLower: '枫桥一曲动吴天', rotation: -90, scale: 1.06, timberFinish: 'vermilion', visualVariant: 'courtyard_hall' });
    // South Courtyard: 钟楼 + 钟楼连廊 + 花篮厅 + 藏经阁
    b.add('pavilion_hex', -1.2, 14.2, { name: '寒山寺钟楼', plaqueText: '钟楼', scale: 1.02, timberFinish: 'vermilion', architecturalNote: '双层六角钟楼，除夕夜半钟声传遍姑苏。' });
    b.add('corridor_straight', 3.2, 14.2, { name: '钟楼连廊', rotation: 0, scale: 0.84 });
    b.add('hall_mandarin', 7.6, 14.2, { name: '花篮厅·枫江第一楼', plaqueText: '枫江第一楼', rotation: 180, scale: 0.96 });
    b.add('study', 15.2, 14.0, { name: '藏经阁', plaqueText: '藏经阁', rotation: -135, scale: 0.88, timberFinish: 'vermilion', architecturalNote: '东南禅林书楼，与花篮厅、普明宝塔相呼应。' });
    // North Courtyard: 寒拾殿 (grounding NE quadrant!) + Connected 诗碑长廊
    b.add('hall_main', 12.2, -13.4, { name: '寒拾殿', plaqueText: '和合祖庭', coupletUpper: '寒山拾得本同心', coupletLower: '和合二仙留古迹', rotation: 0, scale: 0.98, timberFinish: 'vermilion', architecturalNote: '东北祖师殿，尊寒山、拾得为和合二仙，坐北朝南俯望塔院荷池。' });
    // Continuous Connected 诗碑长廊 & North Canal Gallery (south forecourt wide open to Grand Canal!)
    b.add('corridor_corner', -10.2, -12.4, { name: '碑廊西转角', rotation: 0, scale: 0.96 });
    b.add('corridor_straight', -5.0, -12.4, { name: '诗碑长廊西', plaqueText: '枫桥夜泊碑', rotation: 0, scale: 1.04 });
    b.add('corridor_straight', 0.0, -12.4, { name: '诗碑长廊中', rotation: 0, scale: 1.04 });
    b.add('corridor_straight', 5.0, -12.4, { name: '诗碑长廊东', rotation: 0, scale: 1.04 });
    b.add('wall_lattice', 3.8, -10.6, { name: '碑廊万字漏窗', rotation: 0, latticePattern: 'swastika' });
    b.add('corridor_straight', -10.2, -9.2, { name: '运河西廊北', rotation: 90, scale: 0.82 });

    // East Courtyard: Single Iconic Soaring Tang-Style 5-Story 普明宝塔 standing in full unobstructed silhouette beside 大雄宝殿!
    b.add('tower', 13.4, 3.6, { name: '普明宝塔', plaqueText: '普明宝塔', yOffset: 0.58, rotation: -90, scale: 1.12, timberFinish: 'vermilion', visualVariant: 'pagoda', architecturalNote: '仿唐五层四面楼阁式方塔，巍然独耸与大雄宝殿并峙寒山寺天际线。' });
    // Zero-overlap Temple Rockeries
    b.add('rock_yellow_hill', 6.4, -1.8, { name: '塔院须弥山石', scale: 0.96 });
    b.add('rock_taihu_peak', 4.6, 8.2, { name: '禅庭湖石峰', scale: 0.96 });
    b.add('lotus_pond', 10.5, -7.6, { scale: 1.08 });
    b.add('lotus_pond', -15.6, -9.2, { scale: 1.12 });
    b.add('lotus_pond', -15.6, 9.8, { scale: 1.12 });

    // Iconic 江枫 Red Maples flanking canal bank & courtyard cleanly (zero sightline blockage!), Willows & Ancient Pines
    b.add('tree_maple', -12.6, -15.4, { name: '江枫古红枫', scale: 1.18 });
    b.add('tree_maple', -12.4, -8.8, { name: '枫桥红枫', scale: 1.2 });
    b.add('tree_maple', 16.4, -7.8, { name: '塔院银杏红枫', scale: 1.22 });
    b.add('tree_maple', -19.2, -10.2, { name: '西堤江枫', scale: 1.18 });
    b.add('tree_pine', 6.8, -7.8, { name: '大殿古柏', scale: 1.18 });
    b.add('tree_pine', 17.6, -15.6, { name: '寒拾古松', scale: 1.2 });
    b.add('tree_osmanthus', 17.4, 9.2, { name: '塔院金桂', scale: 1.14 });
    b.add('tree_willow', -19.2, -12.8, { name: '运河垂柳', scale: 1.14 });
    b.add('tree_willow', -19.2, -6.2, { name: '古街垂柳', scale: 1.14 });
    b.add('tree_plum', -6.8, -16.2, { scale: 1.1 });
    b.add('bamboo_grove', 17.8, 16.8, { scale: 1.16 });
    b.add('bamboo_grove', 17.8, -1.8, { scale: 1.16 });
    b.add('plant_banana', 2.2, 16.6, { scale: 1.0 });

    b.add('lantern_stone', -19.0, 2.6, { scale: 0.94 });
    b.add('lantern_stone', -19.0, -2.6, { scale: 0.94 });
    b.add('lantern_stone', -5.2, -0.4, { scale: 0.94 });
    b.add('lantern_stone', -5.2, -6.4, { scale: 0.94 });
    b.add('lantern_stone', 7.8, 5.2, { scale: 0.94 });
    b.add('lantern_stone', 7.8, 1.8, { scale: 0.94 });
    b.add('stone_table', 10.8, 9.4, { scale: 0.94 });
    b.add('stone_table', -5.4, -8.8, { scale: 0.92 });

    b.tourPath = [
      [-19.2, 0], [-15.7, 0], [-12.2, 0], [-8.0, 3.5], [-1.2, 9.6], [7.6, 9.8],
      [7.8, 3.6], [12.2, -9.8], [0, -9.2], [-10.2, -9.2],
    ];
    b.paintPath([[-19.2, -14.0], [-19.2, 14.0]], 'path', 0.95);
    b.paintPath([[-12.4, 0], [-8.0, 0], [-8.0, 14.2], [15.2, 14.0], [7.8, 3.6], [12.2, -10.8], [-10.2, -12.4], [-10.2, -9.2]], 'path', 0.95);

    b.addSightline('运河照壁望唐塔', '对景', [-19.4, 4.0, 15.2], [0.8, 2.9, -0.2], '自京杭古运河西堤隔解脱石桥与寒山寺照壁斜望朱漆大雄宝殿，五层唐风普明宝塔于殿侧全幅凌空独立。');
    b.addSightline('碑廊花窗窥钟楼', '框景', [4.05, 1.66, -14.55], [1.6, 2.02, 14.2], '自碑廊万字漏窗框取南院六角钟楼、花篮厅与江枫。');

    b.addViewpoint({ name: '运河照壁望唐塔', subtitle: '古运河枫桥 · 大雄宝殿与普明宝塔并峙全景', description: '立于京杭古运河西南石堤东望，解脱石桥卧波映水，寒山寺照壁与朱漆大雄宝殿轩昂居中，五层唐风普明宝塔于殿右晴空全幅独立挺拔。', poeticQuote: '姑苏城外寒山寺，夜半钟声到客船。', cameraPos: [-19.4, 4.0, 15.2], lookAt: [0.8, 2.9, -0.2], mode: 'viewpoint' });
    b.addViewpoint({ name: '碑廊花窗窥钟楼', subtitle: '诗碑长廊框景视角', description: '自碑廊万字漏窗望向南院六角钟楼、禅庭湖石与江枫。', poeticQuote: '月落乌啼霜满天，江枫渔火对愁眠。', cameraPos: [4.05, 1.66, -14.55], lookAt: [1.6, 2.02, 14.2], mode: 'framing' });
    b.addViewpoint({ name: '钟楼禅庭仰望普明塔', subtitle: '千年钟声 · 唐塔冲霄', description: '立于南院钟楼北侧禅庭全幅仰望朱檐重叠的五层普明宝塔与金色塔刹。', cameraPos: [-4.0, 2.05, 10.0], lookAt: [13.4, 7.8, 3.6], mode: 'viewpoint' });
    b.addViewpoint({ name: '塔院高瞰禅林秋色', subtitle: '普明宝塔俯瞰古寺全貌', description: '高览寒山寺粉墙黛瓦、红枫古柏、寒拾殿与普明宝塔。', cameraPos: [15.5, 14.2, -13.5], lookAt: [-1.0, 2.5, 0.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    // 严家花园 (Yanjia Garden — 前宅五进明式楠木尚贤堂 + 春夏秋冬四季小园)
    case 'yanjia-huayuan': {
    const b = new BlueprintBuilder('yjy', 28, 1.5, 'paving');
    // Expanded Summer Lotus Pond, Lush Moss-Skirted Cave Mountain & Spring Moss Court (28x28, world [-21,+21])
    b.paintEllipseWorld(-9.4, 0.6, 5.8, 5.6, 'water', 0.1, 1.8);
    // Moss skirt around Cave Mountain mound prevents paving tiles from stretching onto the slope!
    b.paintEllipseWorld(-3.6, -2.0, 4.4, 4.0, 'moss', 0.12, 2.4);
    b.paintEllipseWorld(-3.6, -2.0, 2.6, 2.3, 'mound', 0.12, 2.4);
    b.paintEllipseWorld(-11.5, 12.2, 4.5, 4.2, 'moss', 0.08, 1.1);

    // Guarantee open water under 夏园水榭 front piers (-12.0, -2.6 => c=6, r=12) & dry paving for rear (-14.4, -3.8 => c=4, r=11)
    b.fillRect(11, 6, 15, 8, 'water');
    b.fillRect(10, 3, 12, 5, 'paving');
    // Precision-grounded abutments & open bay for 夏园曲桥 (-8.4, 0.6, rot: 22, scale: 0.90)
    // Leaves wide foreground reflective summer lotus pond (z=+1.5..+6.0) unobstructed in front of VP1!
    // endA (-11.0, 1.6 => c=6, r=15) on West shore; center (-8.4, 0.6 => c=8, r=14) over water; endB (-5.8, -0.4 => c=10, r=13) on East rock shore!
    b.fillRect(14, 4, 15, 6, 'paving');
    b.fillRect(13, 9, 14, 10, 'moss');

    b.addPerimeterWalls({ moonGateOn: 'south', moonGatePlaque: '羡园', latticePattern: 'begonia', useCloudWalls: true });

    // Central-East 5-Jin Mansion Axis
    b.add('hall_main', 10.0, 12.4, { name: '怡宾厅·门厅', plaqueText: '羡园', rotation: 180, scale: 1.0, visualVariant: 'courtyard_hall' });
    b.add('hall_mandarin', 11.0, 2.2, { name: '尚贤堂（明代全楠木大厅）', plaqueText: '尚贤堂', coupletUpper: '结德言而为佩', coupletLower: '援雅范以自绥', rotation: 180, scale: 0.98, timberFinish: 'nanmu', visualVariant: 'courtyard_hall' });
    b.add('tower', 10.0, -10.8, { name: '明是楼·眺农楼', plaqueText: '眺农楼', coupletUpper: '阁邻佛寺经盈耳', coupletLower: '窗对灵岩翠满晴', rotation: 0, scale: 1.02, visualVariant: 'courtyard_hall' });

    // Complete Dividing Lattice Wall + Flower Gate between Mansion & Four-Season Gardens
    b.add('wall_lattice', 2.2, 11.4, { rotation: 90, latticePattern: 'swastika' });
    b.add('wall_lattice', 2.2, 6.2, { rotation: 90, latticePattern: 'begonia' });
    b.add('gate_begonia', 2.2, 1.2, { name: '四季园花洞门', plaqueText: '四季幽芳', rotation: 90 });
    b.add('wall_lattice', 2.2, -5.2, { rotation: 90, latticePattern: 'ice_crack' });
    b.add('wall_lattice', 2.2, -10.2, { rotation: 90, latticePattern: 'rhombus' });

    // Spring / Summer / Autumn / Winter Four-Season Gardens on the West!
    b.add('study', -10.8, 12.6, { name: '友于书屋（春景区）', plaqueText: '友于书屋', rotation: 145, scale: 0.94 });
    b.add('waterside_lounge', -12.6, -3.0, { name: '夏园水榭', plaqueText: '洞天碧鲜', rotation: 62, scale: 0.96, architecturalNote: '夏景区临池花榭，后半坐岸、前半石柱架于荷池之上，直面洞天假山。' });
    b.add('bridge_zigzag', -8.4, 0.6, { name: '夏园曲桥', rotation: 22, scale: 0.9 });
    b.add('hall_main', -10.6, -11.4, { name: '闻木樨香堂（秋景区）', plaqueText: '闻木樨香', coupletUpper: '奇石尽含千古秀', coupletLower: '桂花香动万山秋', rotation: 0, scale: 0.96 });
    b.add('pavilion_square', -1.8, -13.4, { name: '冬梅赏雪亭（冬景区）', plaqueText: '冬梅亭', rotation: 0, scale: 0.88 });

    // Continuous Connected Four-Season West Gallery & Mansion East Gallery (zero stubs!)
    b.add('corridor_corner', -16.8, -11.2, { name: '秋园西转廊', rotation: 0, scale: 0.96 });
    b.add('corridor_straight', -16.8, -6.0, { name: '四季曲廊北', rotation: 90, scale: 1.02 });
    b.add('corridor_straight', -16.8, -1.0, { name: '四季曲廊中', rotation: 90, scale: 1.02 });
    b.add('corridor_straight', -16.8, 4.0, { name: '四季曲廊南', rotation: 90, scale: 1.02 });
    b.add('corridor_corner', -16.8, 9.2, { name: '春园西转廊', rotation: 90, scale: 0.96 });

    b.add('corridor_corner', 17.2, -10.8, { name: '眺农东转廊', rotation: -90, scale: 0.96 });
    b.add('corridor_straight', 17.2, -5.6, { name: '尚贤东长廊北', rotation: 90, scale: 1.04 });
    b.add('corridor_straight', 17.2, -0.6, { name: '尚贤东长廊中', rotation: 90, scale: 1.04 });
    b.add('corridor_straight', 17.2, 4.4, { name: '尚贤东长廊南', rotation: 90, scale: 1.04 });
    b.add('corridor_straight', 17.2, 9.4, { name: '怡宾东连廊', rotation: 90, scale: 1.04 });
    b.add('corridor_corner', 17.2, 14.6, { name: '怡宾东转角', rotation: 180, scale: 0.96 });

    // Grounded, Naturally Oriented Rockeries & Unobstructed Four-Season Botanical Signature Plants
    b.add('rock_yellow_hill', -3.4, -2.2, { name: '夏园洞天假山', yOffset: 0.35, rotation: 135, scale: 1.06, rockeryType: '黄石' });
    b.add('rock_scatter', -5.6, -0.4, { name: '夏园驳岸黄石', yOffset: -0.05, rotation: 24, scale: 0.86, rockeryType: '黄石' });
    b.add('rock_taihu_peak', -4.2, -8.6, { name: '秋园奇石', scale: 1.04 });
    b.add('rock_scatter', -3.6, 8.8, { name: '春园置石', scale: 0.9 });

    b.add('lotus_pond', -9.2, 3.6, { scale: 1.08 });
    b.add('lotus_pond', -9.6, -2.2, { scale: 1.06 });
    b.add('tree_magnolia', -14.8, 15.4, { name: '春园百年玉兰', scale: 1.18 });
    b.add('plant_banana', -6.4, 14.4, { scale: 1.06 });
    b.add('tree_osmanthus', -14.6, -8.2, { name: '秋园百年金桂', scale: 1.22 });
    b.add('tree_osmanthus', 14.2, 17.0, { name: '羡园丹桂', scale: 1.16 });
    b.add('tree_maple', -1.8, 3.6, { name: '四季红枫', scale: 1.12 });
    b.add('tree_maple', -14.8, -15.4, { name: '秋园红枫', scale: 1.18 });
    b.add('tree_willow', -16.2, -7.2, { name: '夏园垂柳', scale: 1.08 });
    b.add('tree_plum', -14.2, 2.4, { name: '夏池岸梅', scale: 1.16 });
    b.add('tree_plum', 1.4, -15.6, { name: '冬园红梅腊梅', scale: 1.15 });
    b.add('tree_pine', -5.2, -16.4, { name: '冬园古罗汉松', scale: 1.18 });
    b.add('bamboo_grove', -18.2, 14.8, { scale: 1.16 });
    b.add('bamboo_grove', 18.0, -15.2, { scale: 1.16 });
    b.add('bamboo_grove', 18.0, 16.4, { scale: 1.14 });

    b.add('lantern_stone', 4.8, 6.8, { scale: 0.94 });
    b.add('lantern_stone', 12.8, 6.8, { scale: 0.94 });
    b.add('lantern_stone', -13.4, 5.2, { scale: 0.92 });
    b.add('lantern_stone', -6.4, -7.2, { scale: 0.92 });
    b.add('lantern_stone', 6.4, 16.6, { scale: 0.94 });
    b.add('lantern_stone', 11.2, 16.6, { scale: 0.94 });
    b.add('stone_table', -7.6, 13.4, { scale: 0.94 });
    b.add('stone_table', 5.2, -5.8, { scale: 0.92 });

    b.tourPath = [
      [8.8, 16.8], [8.8, 7.2], [2.2, 1.2], [-5.8, -0.4], [-8.4, 0.6], [-11.0, 1.6],
      [-10.8, 8.6], [-16.8, -1.0], [-10.6, -7.6], [-1.8, -10.5], [8.8, -6.5],
    ];
    b.paintPath([[8.8, 17.4], [8.8, -7.2], [15.8, -10.8], [15.8, 14.6], [8.8, 15.2]], 'path', 0.95);
    b.paintPath([[8.8, 1.2], [2.2, 1.2], [-5.8, 0.2]], 'path', 0.95);
    b.paintPath([[-11.2, 1.8], [-16.8, 4.0], [-16.8, -11.2], [-10.6, -8.2], [-1.8, -10.5]], 'path', 0.95);

    b.addSightline('夏园水榭望洞天假山', '对景', [-10.6, 2.25, 8.2], [-7.2, 2.25, -3.5], '退立夏园荷池南岸，镜水曲桥、临水洞天碧鲜榭与青苔黄石假山浑然入画。');
    b.addSightline('四季园花门框景', '框景', [5.45, 1.65, 1.19], [-8.5, 2.55, 1.0], '自尚贤堂西侧透过海棠花门窥见夏园池桥、红枫岸梅与洞天峰石。');

    b.addViewpoint({ name: '夏园荷池望洞天假山', subtitle: '姚承祖夏景区池山曲桥全景', description: '立于夏园西南岸退望开阔荷池镜波，左映洞天碧鲜水榭，中横夏园曲桥，右倚青苔黄石洞天假山与闻木樨香堂飞檐。', poeticQuote: '胜地四时浓荫里，洞天一派碧鲜中。', cameraPos: [-10.6, 2.25, 8.2], lookAt: [-7.2, 2.25, -3.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '四季园花门框景', subtitle: '花洞门隔宅入园', description: '自尚贤堂西侧透过海棠花门窥见夏园池桥、四季枫梅与洞天峰石。', poeticQuote: '奇石尽含千古秀，桂花香动万山秋。', cameraPos: [5.45, 1.65, 1.19], lookAt: [-8.5, 2.55, 1.0], mode: 'framing' });
    b.addViewpoint({ name: '闻木樨香堂秋桂石庭', subtitle: '秋景区百年金桂与太湖奇石', description: '立于秋园桂荫池畔东望秋园奇石、冬梅亭与眺农楼飞檐。', cameraPos: [-7.8, 2.05, -1.8], lookAt: [-4.2, 3.25, -9.8], mode: 'viewpoint' });
    b.addViewpoint({ name: '眺农楼俯瞰四季小园', subtitle: '高楼纵览五进大宅与四季园', description: '自眺农楼高层俯瞰严家花园春夏秋冬四园与中轴楠木厅。', poeticQuote: '阁邻佛寺经盈耳，窗对灵岩翠满晴。', cameraPos: [13.5, 12.2, -13.5], lookAt: [-2.5, 1.8, 1.0], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    // 启园 (Qi Yuan — 依山傍太湖, 敞开湖滨走廊直面浩瀚太湖烟波 + 康熙御码头长堤廊桥)
    case 'qi-yuan': {
    const b = new BlueprintBuilder('qy_taihu', 32, 1.5, 'paving');
    // Vast Open Lake Taihu on South (r=23..31 => 13.5m of open shimmering lake!) + Inner Mirror Lake (镜湖) + Moli Foothill (32x32, world [-24,+24])
    b.fillRect(23, 0, 31, 31, 'water');
    b.paintEllipseWorld(0, -2.0, 10.6, 6.4, 'water', 0.1, 2.4);
    b.paintEllipseWorld(0, -16.8, 16.5, 4.8, 'mound', 0.14, 1.7);

    // Lakeside Stone Embankment (r=21..22 => z in [+7.5,+10.5]) + Lake Taihu Channel under 御堤廊桥 (r=23..26) + Kangxi Imperial Pier Island (r=27..29)!
    b.fillRect(21, 2, 22, 29, 'paving');
    b.fillRect(23, 0, 26, 31, 'water');
    b.fillRect(27, 13, 29, 16, 'paving'); // 康熙御码头 island (x in [-4.5,+1.5], z in [16.5,21.0] — grounds 御堤廊桥 south end at (-1.5, 18.0)!)

    // Guarantee open water under 湖滨水榭 front piers (-9.5, -2.0 => c=9, r=14..15) & dry paving for rear (-12.2, -2.0 => c=7)
    b.fillRect(13, 9, 16, 11, 'water');
    b.fillRect(12, 5, 17, 8, 'paving');
    // Precision-grounded abutments & open bay for 镜湖九曲桥 (0, 2.8, rot: 0, scale: 1.06)
    // endA (-3.3, 2.8 => c=13, r=17) on West pier; center (0, 2.8 => c=16, r=17) over water; endB (+3.3, 2.8 => c=18, r=17) on East pier!
    b.fillRect(16, 14, 19, 17, 'water');
    b.fillRect(17, 12, 19, 13, 'paving');
    b.fillRect(17, 18, 19, 19, 'paving');

    // Open lakeside view: skipSouth & skip water-bound walls
    b.addPerimeterWalls({
      skipSouth: true,
      skipWaterWalls: true,
      moonGateOn: 'north',
      moonGatePlaque: '启园',
      latticePattern: 'begonia',
      useCloudWalls: true,
    });

    // Imperial Pier & Stele Pavilion in Lake Taihu + Iconic Vermilion Covered Waterside Bridge (御堤廊桥) spanning open Taihu water!
    b.add('pavilion_square', -1.5, 18.8, { name: '康熙御碑亭·御码头', plaqueText: '御码头', coupletUpper: '御堤烟浪接天远', coupletLower: '古井泉声带梦长', rotation: 180, scale: 1.04, timberFinish: 'vermilion', architecturalNote: '百米石堤探入太湖烟波，镌乾隆、刘墉、于右任碑刻。' });
    b.add('corridor_water', -1.5, 14.2, { name: '御堤廊桥', plaqueText: '御堤廊桥', rotation: 90, scale: 1.0, timberFinish: 'vermilion', architecturalNote: '朱栏黛瓦凌波廊桥跨太湖活水，南北连接复古湖滨长廊与康熙御码头。' });

    // Open Unobstructed Lakeside Galleries (ZERO solid wall blocking the central Taihu-to-Mirror-Lake vista!)
    b.add('corridor_corner', -17.8, 9.6, { name: '湖滨西转廊', rotation: 90, scale: 1.0 });
    b.add('corridor_straight', -12.6, 9.6, { name: '复古湖滨长廊·西外', rotation: 0, scale: 1.05 });
    b.add('corridor_straight', -7.6, 9.6, { name: '复古湖滨长廊·西内', rotation: 0, scale: 1.05 });
    b.add('corridor_straight', 6.6, 9.6, { name: '复古湖滨长廊·东内', rotation: 0, scale: 1.05 });
    b.add('corridor_straight', 11.8, 9.6, { name: '复古湖滨长廊·东外', rotation: 0, scale: 1.05 });
    b.add('corridor_corner', 17.8, 9.6, { name: '湖滨东转廊', rotation: 180, scale: 1.0 });
    b.add('corridor_straight', -17.8, 4.6, { name: '西堤游廊南', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', -17.8, -0.4, { name: '西堤游廊中', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', -17.8, -5.4, { name: '西堤游廊北', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', 17.8, 4.6, { name: '东堤游廊南', rotation: 90, scale: 1.05 });
    b.add('corridor_straight', 17.8, -0.4, { name: '东堤游廊北', rotation: 90, scale: 1.05 });
    // Authentic Lakeside Lattice Walls placed cleanly on the inner East & West garden flanks (clear of VP1!)
    b.add('wall_lattice', 17.8, -8.8, { name: '太湖观浪漏窗', rotation: -90, latticePattern: 'ice_crack' });
    b.add('wall_lattice', -17.8, -9.8, { name: '水波纹漏窗', rotation: 90, latticePattern: 'begonia' });

    // Inner Mirror Lake Halls, Waterside Lounge & Secondary Pavilion
    b.add('hall_main', 0, -10.8, { name: '镜湖厅（四面厅）', plaqueText: '镜湖厅', coupletUpper: '脉接莫厘七十二峰', coupletLower: '波联五湖三万六千顷', rotation: 0, scale: 1.14 });
    b.add('hall_mandarin', -13.8, -14.8, { name: '融春堂', plaqueText: '融春堂', rotation: 24, scale: 0.98 });
    b.add('pavilion_hex', 13.0, -14.2, { name: '柳毅井·桔香亭', plaqueText: '柳毅井', rotation: -20, scale: 0.98 });
    b.add('waterside_lounge', -10.8, -2.0, { name: '湖滨水榭', plaqueText: '涵波榭', rotation: 90, scale: 0.98, architecturalNote: '镜湖西岸临水花榭，后半坐岸、前半石柱落水。' });
    b.add('study', 15.4, 3.6, { name: '桔香书屋', plaqueText: '桔香书屋', rotation: -90, scale: 0.92, roofStyle: 'juanpeng', architecturalNote: '东岸果林书屋，秋日洞庭红橘满枝。' });
    b.add('bridge_zigzag', 0, 2.8, { name: '镜湖九曲桥', rotation: 0, scale: 1.06 });

    // Zero-Overlap Rockeries & Dongshan Famous Ancient Orchard Flora
    b.add('rock_taihu_peak', 11.8, -3.6, { name: '洞庭太湖奇峰', scale: 1.2 });
    b.add('rock_yellow_hill', 6.6, -18.0, { name: '莫厘山石', scale: 1.06 });
    b.add('rock_scatter', -6.6, -8.2, { name: '镜湖北置石', scale: 0.9 });
    b.add('rock_scatter', 2.4, 10.6, { name: '太湖石堤驳岸', yOffset: -0.06, scale: 0.94, rockeryType: '黄石' });

    b.add('lotus_pond', -4.6, -2.8, { scale: 1.2 });
    b.add('lotus_pond', 4.8, -2.4, { scale: 1.18 });
    b.add('lotus_pond', -9.2, 16.5, { scale: 1.18 });
    b.add('lotus_pond', 5.2, 17.6, { scale: 1.16 });
    b.add('tree_maple', -16.2, -9.2, { name: '百年古银杏', scale: 1.28 });
    b.add('tree_osmanthus', 15.2, -12.0, { name: '三百年古杨梅', scale: 1.25 });
    b.add('tree_willow', -14.8, 7.6, { name: '太湖烟柳', scale: 1.2 });
    b.add('tree_willow', 14.8, 7.6, { name: '湖堤垂柳', scale: 1.2 });
    b.add('tree_pine', -4.6, -18.2, { name: '莫厘古松', scale: 1.24 });
    b.add('tree_plum', 18.8, -14.8, { name: '洞庭红橘梅林', scale: 1.14 });
    b.add('tree_magnolia', -19.2, -16.6, { scale: 1.14 });
    b.add('bamboo_grove', 20.6, -4.4, { scale: 1.18 });
    b.add('bamboo_grove', -19.6, -11.4, { scale: 1.16 });
    b.add('plant_banana', 11.4, 6.8, { scale: 1.02 });

    b.add('lantern_stone', -3.6, 17.6, { scale: 0.96 });
    b.add('lantern_stone', 0.6, 17.6, { scale: 0.96 });
    b.add('lantern_stone', -4.2, 10.6, { scale: 0.94 });
    b.add('lantern_stone', 3.6, 10.6, { scale: 0.94 });
    b.add('lantern_stone', -3.8, -7.2, { scale: 0.94 });
    b.add('lantern_stone', 3.8, -7.2, { scale: 0.94 });
    b.add('stone_table', 11.8, 5.2, { scale: 0.94 });
    b.add('stone_table', -12.6, 6.2, { scale: 0.94 });

    b.tourPath = [
      [0, -18.5], [0, -7.6], [-10.8, -2.0], [-17.8, 9.6], [-3.3, 2.8], [0, 2.8], [3.3, 2.8],
      [-1.5, 10.2], [-1.5, 14.2], [-1.5, 18.0],
    ];
    b.paintPath([[0, -19.5], [0, -7.6], [-13.8, -12.2], [-17.8, -5.4], [-17.8, 9.6], [17.8, 9.6], [17.8, -0.4], [13.0, -12.2], [0, -7.6]], 'path', 0.95);
    b.paintPath([[-1.5, 9.6], [-1.5, 10.6]], 'path', 0.95);
    b.paintPath([[-1.5, 17.6], [-1.5, 19.6]], 'path', 0.95);

    b.addSightline('镜湖厅南望御码头', '借景', [0, 2.3, -8.5], [-1.5, 2.5, 18.8], '穿镜湖、敞开湖滨石堤与御堤廊桥直达伸入太湖烟波的康熙御码头。');
    b.addSightline('滨湖花窗剪太湖浪', '框景', [20.8, 1.56, -9.6], [0.0, 1.75, -4.0], '东壁漏窗裁剪镜湖荷波与洞庭太湖奇峰。');

    b.addViewpoint({ name: '康熙御码头极目太湖', subtitle: '百米石堤直入三万六千顷烟波', description: '临太湖烟波之畔西北回望，浩瀚太湖镜水倒映朱栏御堤廊桥与康熙御码头，敞开复古湖滨长廊后镜湖厅、洞庭奇峰与莫厘翠峦层层入画。', poeticQuote: '脉接莫厘七十二峰，波联五湖三万六千顷。', cameraPos: [10.5, 2.35, 22.8], lookAt: [-2.2, 2.3, 7.2], mode: 'viewpoint' });
    b.addViewpoint({ name: '滨湖长廊花窗剪碧浪', subtitle: '东壁冰裂漏窗框镜湖', description: '立于东岸花窗之外，透过冰裂漏窗框取镜湖碧波、洞庭太湖峰与涵波水榭。', poeticQuote: '御堤烟浪接天远，古井泉声带梦长。', cameraPos: [20.8, 1.56, -9.6], lookAt: [0.0, 1.75, -4.0], mode: 'framing' });
    b.addViewpoint({ name: '涵波榭东望镜湖奇峰', subtitle: '镜湖西榭 · 九曲桥与洞庭太湖峰', description: '立于西岸涵波榭东望镜湖碧波、九曲曲桥、洞庭太湖奇峰与桔香书屋。', cameraPos: [-8.2, 2.1, -1.2], lookAt: [8.5, 2.2, -1.5], mode: 'viewpoint' });
    b.addViewpoint({ name: '镜湖厅四面揽湖山', subtitle: '四面厅高览内湖假山与外湖云水', description: '自镜湖厅高处俯览内镜湖假山、复古长廊与浩瀚太湖御码头。', cameraPos: [14.5, 12.2, -13.5], lookAt: [0, 1.8, 3.5], mode: 'viewpoint' });
    return b.build(`bp_${garden.id}`, garden.name, garden.id);
  }

    default:
      return null;
  }
}

// ============================================================================
// Procedural Safety Fallback Builder (for unknown / custom records only)
// ============================================================================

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
// Public API: Strict ID Dispatch, Bespoke Check & Starter Blueprints
// ============================================================================

const UNESCO_BUILDERS_BY_ID: Record<string, (garden: GardenRecord) => GardenBlueprint> = {
  zhuozhengyuan: buildZhuozhengyuan,
  liuyuan: buildLiuyuan,
  wangshiyuan: buildWangshiyuan,
  huanxiushanzhuang: buildHuanxiushanzhuang,
  canglangting: buildCanglangting,
  shizilin: buildShizilin,
  yipu: buildYipu,
  ouyuan: buildOuyuan,
  tuisiyuan: buildTuisiyuan,
};

const SPECIAL_CLASSIC_IDS = new Set<string>([
  'yi-yuan',
  'jingsi-yuan',
  'gaoyi-yuan',
  'xi-yuan',
  'wufeng-yuan',
  'suzhou-museum-garden',
  'ke-yuan',
  'chang-yuan',
  'qu-yuan',
  'hanshan-si',
  'yanjia-huayuan',
  'qi-yuan',
]);

const proceduralFallbackBlueprints = new WeakSet<GardenBlueprint>();

export function isBespokeBlueprint(gardenId: string): boolean {
  return (
    Object.prototype.hasOwnProperty.call(UNESCO_BUILDERS_BY_ID, gardenId) ||
    SPECIAL_CLASSIC_IDS.has(gardenId) ||
    hasFlagshipRemainingBlueprint(gardenId) ||
    hasRegistryBatch12Blueprint(gardenId) ||
    hasRegistryBatch34Blueprint(gardenId)
  );
}

export function isProceduralFallbackBlueprint(bp: GardenBlueprint): boolean {
  return proceduralFallbackBlueprints.has(bp);
}

export function generateBlueprintForGarden(garden: GardenRecord): GardenBlueprint {
  let bp: GardenBlueprint | null = null;

  // 1. 9 UNESCO World Heritage Suzhou Gardens — strict ID match first
  const unescoBuilder = Object.prototype.hasOwnProperty.call(UNESCO_BUILDERS_BY_ID, garden.id)
    ? UNESCO_BUILDERS_BY_ID[garden.id]
    : undefined;
  if (unescoBuilder) {
    bp = unescoBuilder(garden);
  }

  // 2. 12 Special Classics — strict ID match
  if (!bp) {
    bp = buildSpecialClassic(garden);
  }

  // 3. 12 Remaining Flagship Classics
  if (!bp) {
    bp = buildFlagshipRemainingBlueprint(garden);
  }

  // 4. 28 Registry Batch 1-2 Gardens
  if (!bp) {
    bp = buildRegistryBatch12Blueprint(garden);
  }

  // 5. 47 Registry Batch 3-4 Gardens
  if (!bp) {
    bp = buildRegistryBatch34Blueprint(garden);
  }

  // 6. Safety fallback for unknown/custom records
  if (!bp) {
    bp = buildProceduralGardenFromRecord(garden);
    proceduralFallbackBlueprints.add(bp);
  }

  // Omit borrowed-landmark geoContext for hanshan-si so Tiger Hill's distant pagoda never photobombs
  // Hanshan Temple's single iconic Puming Pagoda (普明宝塔) from any viewpoint or orbit angle.
  if (garden.id !== 'hanshan-si') {
    bp.geoContext = {
      lat: garden.coordinates.lat,
      lng: garden.coordinates.lng,
      district: garden.district,
    };
  }

  return attachDossierCouplets(bp, garden);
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
