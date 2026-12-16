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
import type { GardenRecord, RockeryType, ScenicViewpoint } from '../types/garden';
import { BlueprintBuilder, gridToWorld, hashString, mulberry32 } from './blueprintBuilder';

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
  rocks: RockSpec[];
  flora: FloraSpec[];
  lotus: Array<[number, number, number?]>;
  ornaments?: Array<['lantern_stone' | 'stone_table', number, number, string?]>;
  tour: Array<[number, number]>;
  pathLine?: Array<[number, number]>;
  sightlines: SightSpec[];
  viewpoints: VpSpec[];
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

  // 4. Perimeter walls & framing moon gate
  b.addPerimeterWalls({
    skipNorth: spec.openSide === 'north',
    skipSouth: spec.openSide === 'south',
    skipEast: spec.openSide === 'east',
    skipWest: spec.openSide === 'west',
    skipWaterWalls: spec.skipWaterWalls,
    moonGateOn: spec.gateSide ?? 'south',
    moonGatePlaque: spec.gatePlaque,
    latticePattern: spec.lattice,
    useCloudWalls: spec.cloudWalls,
    wallVisualVariant: spec.wallVariant,
  });

  // 5. Named architectural structures
  for (const [kind, nx, nz, rot, name, plaque, opts] of spec.structs) {
    b.add(kind, wx(nx), wx(nz), {
      name,
      plaqueText: plaque,
      rotation: rot,
      scale: opts?.scale ?? (spec.gridSize >= 28 ? 1.08 : spec.gridSize <= 20 ? 0.9 : 0.98),
      timberFinish: opts?.timber ?? spec.timber,
      latticePattern: opts?.lattice ?? spec.lattice,
      roofStyle: opts?.roof,
      visualVariant: opts?.variant,
      yOffset: opts?.yOff,
    });
  }

  // 6. Corridors, bridges, stepping stones & internal dividing walls/gates
  for (const [kind, nx, nz, rot, name, plaque, scale, timber, variant, lattice] of spec.passages) {
    b.add(kind, wx(nx), wx(nz), {
      name,
      plaqueText: plaque,
      rotation: rot,
      scale: scale ?? (spec.gridSize <= 20 ? 0.88 : 0.98),
      timberFinish: timber ?? spec.timber,
      visualVariant: variant,
      latticePattern: lattice ?? spec.lattice,
    });
  }

  // 7. Rockeries
  for (const [kind, nx, nz, scale, rot, name, variant] of spec.rocks) {
    b.add(kind, wx(nx), wx(nz), {
      name,
      rockeryType: spec.rockery,
      scale: scale ?? (spec.gridSize <= 20 ? 0.92 : 1.06),
      rotation: rot ?? Math.round(rng() * 360),
      visualVariant: variant,
    });
  }

  // 8. Flora & lotus ponds
  for (const [kind, nx, nz, scale, name] of spec.flora) {
    b.add(kind, wx(nx), wx(nz), {
      name,
      scale: scale ?? (spec.gridSize <= 20 ? 0.92 : 1.06 + rng() * 0.16),
      rotation: Math.round(rng() * 360),
    });
  }
  for (const [nx, nz, scale] of spec.lotus) {
    b.add('lotus_pond', wx(nx), wx(nz), { scale: scale ?? (spec.gridSize <= 20 ? 0.88 : 1.1) });
  }

  // 9. Ornaments
  for (const [kind, nx, nz, name] of spec.ornaments ?? [
    ['lantern_stone', -0.18, 0.36],
    ['stone_table', 0.48, 0.42],
  ]) {
    b.add(kind, wx(nx), wx(nz), { name, scale: spec.gridSize <= 20 ? 0.86 : 0.96 });
  }

  // 10. Walkable tourPath & paving
  b.tourPath = spec.tour.map(([nx, nz]) => [wx(nx), wx(nz)]);
  if (spec.pathLine && spec.pathLine.length >= 2) {
    b.paintPath(
      spec.pathLine.map(([nx, nz]) => [wx(nx), wx(nz)]),
      'path',
      spec.gridSize <= 20 ? 0.85 : 1.05,
    );
  } else if (b.tourPath.length >= 2) {
    b.paintPath(b.tourPath.slice(0, 4), 'path', spec.gridSize <= 20 ? 0.85 : 1.0);
  }

  // 11. Sightlines (>= 3)
  for (const [label, tech, from, to, desc] of spec.sightlines) {
    b.addSightline(
      label,
      tech,
      [wx(from[0]), from[1], wx(from[2])],
      [wx(to[0]), to[1], wx(to[2])],
      desc,
    );
  }

  // 12. Curated viewpoints merged with dossier copy
  const vps: Array<Omit<ScenicViewpoint, 'id'>> = spec.viewpoints.map((v) => ({
    name: v.name,
    subtitle: v.subtitle,
    description: v.description,
    poeticQuote: v.poeticQuote,
    cameraPos: [wx(v.cam[0]), v.cam[1], wx(v.cam[2])],
    lookAt: [wx(v.look[0]), v.look[1], wx(v.look[2])],
    mode: v.mode,
  }));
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

  // 1. 聚沙园 — 聚沙百灵塔 pagoda + east/south connected lakes & arch bridge
  'jusha-yuan': {
    gridSize: 32,
    baseCell: 'moss',
    timber: 'vermilion',
    lattice: 'ice_crack',
    rockery: '湖石黄石并用',
    cloudWalls: true,
    gatePlaque: '聚沙园',
    mounds: [
      [0.0, -0.58, 0.36, 0.24, 0.14],
      [0.62, -0.35, 0.28, 0.3, 0.15],
    ],
    waters: [
      ['e', 0.0, 0.22, 0.56, 0.34, 0.14],
      ['e', 0.44, 0.05, 0.32, 0.42, 0.13],
    ],
    dryPatches: [
      ['paving', -0.55, 0.42, 0.24, 0.22],
      ['paving', 0.0, -0.56, 0.22, 0.16],
    ],
    structs: [
      ['tower', 0.0, -0.58, 0, '聚沙百灵塔', '聚沙百灵', { scale: 1.24, variant: 'pagoda', yOff: 0.9 }],
      ['waterside_lounge', -0.52, 0.34, 48, '映塔水榭', '映塔水榭', { scale: 1.06 }],
      ['tower', 0.62, -0.44, -35, '聚沙阁', '聚沙阁', { scale: 1.02, timber: 'chestnut', yOff: 0.75 }],
      ['study', 0.58, 0.54, -135, '梅林草堂', '梅林草堂', { scale: 0.98, timber: 'chestnut' }],
      ['pavilion_hex', -0.62, -0.38, 35, '百灵碑亭', '百灵遗韵', { scale: 0.98 }],
    ],
    passages: [
      ['bridge_arch', 0.26, 0.12, 28, '东湖青石拱桥', undefined, 1.08],
      ['bridge_zigzag', -0.16, 0.26, -12, '南湖九曲桥', undefined, 1.06],
      ['corridor_straight', -0.74, 0.02, 90, '西湖碑廊', undefined, 1.15, 'chestnut'],
      ['corridor_corner', 0.72, -0.68, 180, '东坡曲廊', undefined, 1.05, 'chestnut'],
      ['gate_begonia', -0.38, -0.25, 45, '塔院花门', '聚沙成塔', 1.0],
    ],
    rocks: [
      ['rock_yellow_hill', 0.56, -0.18, 1.18],
      ['rock_taihu_peak', -0.34, -0.44, 1.15],
      ['rock_scatter', 0.18, -0.34, 1.05],
    ],
    flora: [
      ['tree_plum', 0.42, -0.58, 1.2, '梅李老红梅'],
      ['tree_plum', 0.74, 0.18, 1.15, '白梅林'],
      ['tree_willow', -0.32, 0.58, 1.2],
      ['tree_maple', -0.7, -0.66, 1.2, '宋塔古银杏'],
      ['tree_osmanthus', 0.28, 0.68, 1.15],
      ['tree_pine', -0.24, -0.7, 1.2],
      ['bamboo_grove', -0.76, -0.24, 1.15],
      ['bamboo_grove', 0.76, 0.42, 1.12],
    ],
    lotus: [
      [-0.08, 0.16, 1.25],
      [0.42, 0.18, 1.2],
      [0.14, 0.34, 1.1],
    ],
    ornaments: [
      ['lantern_stone', -0.14, -0.38],
      ['lantern_stone', 0.34, 0.52],
      ['stone_table', 0.66, 0.34],
    ],
    tour: [[0, 0.82], [-0.52, 0.34], [-0.16, 0.26], [0.26, 0.12], [0.58, 0.54], [0.62, -0.44], [0.0, -0.36]],
    sightlines: [
      ['水榭望聚沙宋塔', '对景', [-0.52, 2.4, 0.34], [0.0, 7.5, -0.58], '映塔水榭隔浩渺荷湖仰瞻八角七层南宋聚沙百灵塔。'],
      ['南门月洞框塔影', '框景', [0.0, 1.65, 1.12], [0.0, 5.2, -0.58], '南墙月洞门框收南湖碧波与百灵古塔全姿。'],
      ['东湖拱桥引梅坡', '夹景', [0.26, 2.2, 0.12], [0.62, 3.8, -0.44], '东湖拱桥导引视线穿梅林直抵聚沙阁。'],
    ],
    viewpoints: [
      { name: '水榭廊窗收宋塔', subtitle: '长廊框景', description: '从映塔水榭格扇花窗望去，八角七层聚沙宋塔连同碧波倒影完满入框。', cam: [0.0, 1.65, 1.14], look: [0.0, 4.6, -0.55], mode: 'framing' },
      { name: '九曲桥心赏荷塔', subtitle: '湖心旷览', description: '步至南湖九曲桥折角，满湖翠荷托起南宋砖塔与东湖拱桥。', cam: [-0.28, 2.5, 0.46], look: [0.05, 4.2, -0.4], mode: 'viewpoint' },
      { name: '聚沙阁俯水国园', subtitle: '高阁远眺', description: '登东山聚沙阁极目，东湖拱桥、南湖荷荡与聚沙塔尽收眼底。', cam: [0.74, 8.8, -0.68], look: [-0.1, 2.2, 0.15], mode: 'viewpoint' },
    ],
  },

  // 2. 读书台 — Yushan slope, stone terrace & square spring pool, 梁昭明太子读书台
  'dushu-tai': {
    gridSize: 26,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '读书台',
    mounds: [
      [0.0, -0.45, 0.78, 0.34, 0.16],
      [-0.45, -0.1, 0.28, 0.25, 0.12],
    ],
    waters: [['r', 0.56, 0.42, 0.78, 0.68]],
    dryPatches: [
      ['paving', 0.0, -0.45, 0.26, 0.16],
      ['paving', -0.2, 0.58, 0.32, 0.2],
    ],
    structs: [
      ['pavilion_square', 0.0, -0.52, 0, '梁昭明太子读书台', '读书台', { scale: 1.1, yOff: 1.15 }],
      ['hall_main', -0.24, 0.12, 12, '文选遗韵堂', '文选遗韵', { scale: 1.04, yOff: 0.35 }],
      ['study', -0.56, 0.56, 35, '石梅书斋', '文选楼', { scale: 0.94 }],
      ['pavilion_half', 0.64, -0.22, -90, '仰止半亭', '仰止亭', { scale: 0.92 }],
    ],
    passages: [
      ['corridor_corner', -0.64, -0.22, 90, '山阶碑廊', undefined, 0.98],
      ['corridor_straight', 0.68, 0.32, 90, '东侧读经廊', undefined, 1.02],
      ['bridge_arch', 0.24, 0.34, 90, '石梅泉池小桥', undefined, 0.88],
      ['gate_moon', -0.22, 0.52, 0, '石梅古坊门', '昭明遗风', 0.96],
    ],
    rocks: [
      ['rock_yellow_hill', 0.38, -0.54, 1.25],
      ['rock_yellow_hill', -0.46, -0.52, 1.18],
      ['rock_scatter', 0.44, 0.08, 1.05],
      ['rock_taihu_peak', -0.14, -0.24, 1.0],
    ],
    flora: [
      ['tree_osmanthus', -0.62, -0.56, 1.22, '虞山百年古桂'],
      ['tree_maple', 0.62, -0.56, 1.2, '石梅古枫香'],
      ['tree_plum', 0.54, 0.58, 1.12, '石梅古梅'],
      ['tree_pine', 0.0, -0.76, 1.2],
      ['bamboo_grove', -0.74, 0.22, 1.15],
      ['tree_magnolia', -0.52, 0.74, 1.08],
    ],
    lotus: [[0.24, 0.48, 0.95]],
    ornaments: [
      ['lantern_stone', -0.12, -0.26],
      ['lantern_stone', 0.14, 0.62],
      ['stone_table', -0.48, -0.12],
    ],
    tour: [[0, 0.82], [-0.22, 0.52], [-0.24, 0.28], [0.24, 0.34], [0.0, -0.36], [0.46, -0.22]],
    sightlines: [
      ['读书台巅俯览山泉', '借景', [0.0, 3.6, -0.52], [0.24, 1.6, 0.48], '立于虞山高台读书亭，俯瞰文选遗韵堂、方池泉水与琴川古城。'],
      ['南门石坊框古台', '框景', [0.0, 1.65, 1.12], [0.0, 3.6, -0.52], '南入石梅门框望虞山高台读书亭掩映古桂枫香间。'],
      ['文选堂对东坡黄石', '对景', [-0.24, 2.2, 0.12], [0.38, 2.8, -0.54], '山麓正堂与黄石岩崖互为倚重。'],
    ],
    viewpoints: [
      { name: '石梅门坊仰望高台', subtitle: '山地框景', description: '自南门石坊望向山坡高台读书亭与文选堂。', cam: [0.0, 1.65, 1.14], look: [0.0, 3.2, -0.4], mode: 'framing' },
      { name: '读书台巅眺琴川', subtitle: '登高借城', description: '立于梁昭明太子读书台高坡凭栏南望。', cam: [0.18, 6.2, -0.68], look: [0.0, 1.8, 0.45], mode: 'viewpoint' },
      { name: '石梅泉池赏古石', subtitle: '山泉清景', description: '步入东南方池石畔听虞山清泉。', cam: [0.58, 2.6, 0.64], look: [-0.15, 2.2, -0.25], mode: 'viewpoint' },
    ],
  },

  // 3. 拂水山庄 — Shanghu lakeside wharf, 耦耕堂, cliff cascade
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
      [-0.56, -0.52, 0.34, 0.28, 0.16],
      [0.54, -0.5, 0.28, 0.26, 0.14],
    ],
    waters: [
      ['r', 0.72, 0.0, 1.0, 1.0],
      ['e', -0.26, 0.1, 0.38, 0.34, 0.14],
      ['c', [[-0.54, -0.44], [-0.42, -0.2], [-0.26, 0.0]], 0.08],
    ],
    dryPatches: [
      ['paving', 0.44, 0.2, 0.34, 0.34],
      ['paving', 0.0, 0.56, 0.52, 0.12],
    ],
    dryRects: [['paving', 0.74, 0.42, 0.94, 0.58]],
    structs: [
      ['hall_main', 0.44, 0.16, 180, '耦耕堂', '耦耕堂', { scale: 1.12 }],
      ['tower', 0.54, -0.48, 0, '绛云楼', '绛云楼', { scale: 1.08, yOff: 0.7 }],
      ['tower', -0.58, 0.16, 82, '花信楼', '花信楼', { scale: 1.0 }],
      ['waterside_lounge', -0.18, 0.42, 180, '秋水阁', '秋水阁', { scale: 1.02 }],
      ['study', 0.12, -0.54, 0, '燕誉堂', '燕誉堂', { scale: 0.96 }],
      ['pavilion_square', 0.0, 0.84, 180, '尚湖柳堤水埠亭', '拂水埠', { scale: 0.98 }],
    ],
    passages: [
      ['corridor_water', -0.26, 0.08, 12, '拂水长廊', undefined, 1.08],
      ['bridge_arch', 0.0, 0.62, 90, '尚湖石堤拱桥', undefined, 1.02],
      ['corridor_straight', 0.72, -0.14, 90, '绛云长廊', undefined, 1.1],
      ['gate_begonia', 0.08, 0.1, 90, '双园花洞门', '河东佳境', 1.0],
    ],
    rocks: [
      ['rock_yellow_hill', -0.58, -0.54, 1.25],
      ['rock_cave', -0.44, -0.28, 1.1],
      ['rock_taihu_peak', 0.24, -0.22, 1.15],
      ['rock_scatter', -0.46, 0.38, 1.02],
    ],
    flora: [
      ['tree_willow', -0.34, 0.6, 1.24, '拂水柳堤垂柳'],
      ['tree_willow', 0.34, 0.6, 1.22, '河东君垂柳'],
      ['tree_magnolia', -0.66, 0.42, 1.18, '花信牡丹玉兰'],
      ['tree_maple', 0.68, -0.28, 1.2],
      ['tree_pine', -0.22, -0.72, 1.22],
      ['tree_osmanthus', 0.7, 0.38, 1.15],
      ['bamboo_grove', -0.76, -0.18, 1.18],
    ],
    lotus: [
      [-0.32, 0.22, 1.2],
      [-0.14, -0.05, 1.15],
      [0.24, 0.82, 1.25],
    ],
    ornaments: [
      ['lantern_stone', 0.12, 0.72],
      ['lantern_stone', 0.32, 0.34],
      ['stone_table', 0.34, -0.46],
    ],
    tour: [[0, -0.78], [0.12, -0.54], [0.44, 0.32], [0.08, 0.1], [-0.26, 0.08], [-0.18, 0.56], [0.0, 0.84]],
    sightlines: [
      ['秋水阁望崖瀑', '对景', [-0.18, 2.2, 0.42], [-0.58, 3.8, -0.54], '秋水阁北望拂水崖瀑与花信楼倒影。'],
      ['北门月洞框耦耕', '框景', [0.0, 1.65, -1.12], [0.22, 2.6, 0.16], '北门圆框收纳燕誉堂、绛云楼与尚湖烟波。'],
      ['绛云楼借虞山湖', '借景', [0.54, 5.2, -0.48], [0.0, 2.4, 0.84], '登绛云楼南瞰耦耕堂黛瓦与尚湖水埠长堤。'],
    ],
    viewpoints: [
      { name: '北门框景见山庄', subtitle: '湖山框景', description: '透过北墙月洞门望向内池燕誉堂与尚湖水埠。', cam: [0.0, 1.65, -1.14], look: [0.0, 2.4, 0.2], mode: 'framing' },
      { name: '柳堤水埠望庄园', subtitle: '画舫视角', description: '自尚湖柳堤水埠亭北望秋水阁、花信楼与耦耕堂。', cam: [0.36, 3.2, 0.92], look: [-0.08, 2.4, -0.05], mode: 'viewpoint' },
      { name: '绛云楼巅俯全园', subtitle: '高楼全景', description: '自绛云楼二层环廊俯瞰全园双园水域与峭壁飞瀑。', cam: [0.74, 8.8, -0.74], look: [-0.12, 2.0, 0.25], mode: 'viewpoint' },
    ],
  },

  // 4. 翁家花园 — 万绿花厅, curved lotus pool
  'wengjia-huayuan': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '书院遗芳',
    mounds: [[-0.54, 0.48, 0.28, 0.26, 0.14]],
    waters: [['e', -0.06, 0.04, 0.44, 0.34, 0.16]],
    dryPatches: [
      ['moss', 0.48, -0.52, 0.3, 0.26],
      ['moss', -0.58, -0.45, 0.26, 0.24],
    ],
    structs: [
      ['hall_main', -0.04, -0.56, 0, '万绿花厅', '万绿花厅', { scale: 1.06 }],
      ['waterside_lounge', 0.5, 0.0, -90, '瓶庐水榭', '瓶庐遗韵', { scale: 0.98 }],
      ['pavilion_hex', -0.54, 0.48, 40, '碑石六角亭', '碑石亭', { scale: 0.94, yOff: 0.8 }],
      ['study', 0.62, 0.6, -155, '书院门厅', '万绿清韵', { scale: 0.92 }],
    ],
    passages: [
      ['corridor_straight', -0.72, -0.14, 90, '松风曲廊', undefined, 1.06],
      ['corridor_corner', 0.66, -0.62, 180, '北院转廊', undefined, 0.98],
      ['bridge_zigzag', -0.08, 0.06, 18, '曲池石桥', undefined, 0.95],
      ['gate_begonia', 0.44, 0.34, 90, '帝师书院花门', '探幽', 0.96],
    ],
    rocks: [
      ['rock_taihu_peak', -0.34, 0.36, 1.15],
      ['rock_cave', -0.62, 0.28, 1.05],
      ['rock_scatter', 0.22, -0.34, 0.98],
    ],
    flora: [
      ['tree_osmanthus', 0.42, -0.52, 1.2, '百年老桂'],
      ['tree_magnolia', 0.56, 0.32, 1.16, '古白玉兰'],
      ['tree_magnolia', -0.44, -0.58, 1.14, '古紫藤'],
      ['bamboo_grove', -0.72, -0.54, 1.16],
      ['tree_plum', -0.7, 0.66, 1.1],
      ['tree_maple', 0.18, 0.66, 1.14],
    ],
    lotus: [
      [-0.22, -0.06, 1.1],
      [0.12, 0.14, 1.08],
    ],
    ornaments: [
      ['lantern_stone', 0.28, -0.44],
      ['stone_table', -0.56, -0.46],
    ],
    tour: [[0, 0.8], [0.44, 0.34], [0.42, 0.0], [-0.08, 0.06], [-0.46, 0.42], [-0.04, -0.36]],
    sightlines: [
      ['万绿花厅望曲池碑亭', '对景', [-0.04, 2.2, -0.36], [-0.54, 2.8, 0.48], '万绿花厅隔曲池远对西南太湖假山与碑石六角亭。'],
      ['南门月洞框万绿厅', '框景', [0.0, 1.65, 1.12], [-0.04, 2.4, -0.56], '南墙月洞框收曲池石桥与万绿花厅。'],
      ['松风廊窥瓶庐水榭', '漏景', [-0.72, 2.0, -0.14], [0.5, 2.2, 0.0], '西廊漏窗透望对岸瓶庐水榭。'],
    ],
    viewpoints: [
      { name: '松风廊窗框水榭', subtitle: '长廊框景', description: '由南门或西廊漏窗望见万绿花厅、曲池与瓶庐水榭。', cam: [0.0, 1.65, 1.14], look: [-0.04, 2.2, -0.35], mode: 'framing' },
      { name: '万绿花厅览全池', subtitle: '主厅视野', description: '立于万绿花厅敞窗前，曲池、瓶庐与西南太湖石亭一目了然。', cam: [0.16, 2.6, -0.34], look: [-0.15, 2.0, 0.25], mode: 'viewpoint' },
      { name: '碑石亭俯百年樟', subtitle: '山巅俯瞰', description: '登西南假山碑石亭俯览全园绿荫水镜。', cam: [-0.72, 6.2, 0.68], look: [0.1, 1.8, -0.15], mode: 'viewpoint' },
    ],
  },

  // 5. 倚晴园 — 倚晴轩, Yushan mirror pond
  'yiqing-yuan': {
    gridSize: 20,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '倚晴园',
    mounds: [[0.48, -0.48, 0.3, 0.26, 0.14]],
    waters: [['e', 0.0, -0.02, 0.44, 0.36, 0.1]],
    dryPatches: [['paving', 0.0, 0.56, 0.42, 0.2]],
    structs: [
      ['study', 0.0, 0.58, 180, '倚晴轩', '倚晴轩', { scale: 0.96 }],
      ['pavilion_half', -0.74, -0.12, 90, '听翠半亭', '听翠亭', { scale: 0.9 }],
    ],
    passages: [
      ['corridor_corner', -0.68, -0.64, 90, '映岚曲廊', undefined, 0.9],
      ['corridor_straight', 0.74, 0.14, -90, '东壁云廊', undefined, 0.92],
      ['stepping_stones', 0.0, -0.04, 15, '镜池汀步', undefined, 0.85],
    ],
    rocks: [
      ['rock_taihu_peak', 0.46, -0.46, 1.1, undefined, '虞山映岚峰'],
      ['rock_scatter', -0.44, -0.38, 0.92],
      ['rock_yellow_hill', 0.48, 0.26, 0.9],
    ],
    flora: [
      ['tree_maple', 0.56, -0.12, 1.06, '临池红枫'],
      ['tree_plum', -0.56, -0.58, 1.04, '云墙老梅'],
      ['bamboo_grove', -0.68, 0.48, 1.08, '凤尾竹'],
      ['tree_osmanthus', 0.62, 0.6, 1.04],
      ['tree_pine', -0.14, -0.68, 1.06],
    ],
    lotus: [
      [-0.16, 0.04, 0.9],
      [0.18, -0.1, 0.9],
    ],
    ornaments: [
      ['lantern_stone', -0.34, 0.36],
      ['stone_table', 0.46, 0.52],
    ],
    tour: [[0, 0.74], [-0.48, 0.42], [-0.6, -0.12], [0.0, -0.04], [0.44, 0.36], [0.0, 0.42]],
    sightlines: [
      ['倚晴轩北望镜池云山', '借景', [0.0, 2.2, 0.42], [0.46, 2.8, -0.46], '倚晴轩透过镜池北望太湖石峰、云墙与虞山晴岚。'],
      ['南门框倚晴镜池', '框景', [0.0, 1.65, 1.14], [0.0, 2.2, -0.25], '南月门框出倚晴小院水镜红枫。'],
      ['听翠半亭望湖石', '对景', [-0.62, 2.0, -0.12], [0.46, 2.4, -0.46], '西隅听翠半亭隔镜池对望东北太湖石峰。'],
    ],
    viewpoints: [
      { name: '倚晴轩窗框云墙山', subtitle: '借山框景', description: '自南门或倚晴轩北窗望向镜池湖石与云墙外虞山。', cam: [0.0, 1.65, 1.15], look: [0.1, 2.2, -0.3], mode: 'framing' },
      { name: '映岚漏窗透红枫', subtitle: '长廊移步', description: '沿西侧映岚曲廊欣赏红枫、太湖石与明镜曲池。', cam: [-0.52, 2.2, 0.35], look: [0.25, 2.0, -0.25], mode: 'viewpoint' },
      { name: '听翠半亭俯池镜', subtitle: '半亭清览', description: '倚听翠半亭高览镜池天光与倚晴轩飞檐。', cam: [-0.65, 4.8, -0.58], look: [0.1, 1.8, 0.18], mode: 'viewpoint' },
    ],
  },

  // 6. 顾炎武故居 — 致用堂 + 贻安堂 courtyard_hall, broad yellow-stone-edged lotus pool
  'guyanwu-guju': {
    gridSize: 32,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'rhombus',
    rockery: '湖石黄石并用',
    gateSide: 'south',
    gatePlaque: '天下兴亡',
    mounds: [
      [0.48, -0.52, 0.34, 0.26, 0.16],
      [0.68, 0.5, 0.24, 0.26, 0.12],
    ],
    waters: [['e', 0.34, 0.04, 0.36, 0.42, 0.14]],
    dryPatches: [
      ['moss', 0.68, 0.5, 0.24, 0.26],
      ['moss', -0.42, -0.58, 0.34, 0.22],
    ],
    structs: [
      ['hall_main', -0.48, 0.56, 180, '致用堂', '致用堂', { scale: 1.08, variant: 'courtyard_hall' }],
      ['hall_mandarin', -0.48, 0.04, 180, '贻安堂', '贻安堂', { scale: 1.06, variant: 'courtyard_hall' }],
      ['study', -0.48, -0.52, 0, '居易轩', '居易轩', { scale: 0.96, variant: 'courtyard_hall' }],
      ['pavilion_hex', 0.48, -0.54, -25, '亭林亭', '亭林亭', { scale: 1.04, timber: 'chestnut', yOff: 0.9 }],
      ['tower', 0.14, -0.58, 0, '读史楼', '读史楼', { scale: 1.0, timber: 'chestnut' }],
      ['pavilion_square', 0.64, 0.12, -90, '秋山亭', '秋山亭', { scale: 0.95, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_moon', -0.08, 0.16, 90, '顾园仪门', '顾园', 1.0],
      ['wall_lattice', -0.08, -0.34, 90, '明宅隔墙', undefined, 1.02],
      ['wall_lattice', -0.08, 0.56, 90, '故居花墙', undefined, 1.02],
      ['bridge_zigzag', 0.34, 0.06, 15, '顾园荷池曲桥', undefined, 1.06, 'chestnut'],
      ['corridor_water', 0.28, 0.48, 0, '碑廊水榭廊', undefined, 1.08, 'chestnut'],
      ['corridor_straight', -0.76, 0.28, 90, '西备弄长廊', undefined, 1.12],
    ],
    rocks: [
      ['rock_yellow_hill', 0.48, -0.34, 1.22],
      ['rock_yellow_hill', 0.62, -0.08, 1.1],
      ['rock_taihu_peak', 0.08, -0.18, 1.12],
      ['rock_scatter', 0.16, 0.26, 1.02],
    ],
    flora: [
      ['tree_pine', 0.68, 0.52, 1.28, '顾炎武墓古圆柏'],
      ['tree_pine', 0.54, 0.66, 1.22, '松柏圣林'],
      ['tree_maple', 0.72, -0.58, 1.2, '秋山古枫'],
      ['tree_osmanthus', -0.72, -0.58, 1.18, '居易古桂'],
      ['tree_magnolia', -0.24, 0.68, 1.12],
      ['bamboo_grove', -0.22, -0.68, 1.18],
      ['tree_willow', 0.08, 0.12, 1.14],
    ],
    lotus: [
      [0.24, -0.12, 1.2],
      [0.44, 0.18, 1.2],
      [0.24, 0.22, 1.12],
    ],
    ornaments: [
      ['lantern_stone', -0.48, 0.32],
      ['lantern_stone', 0.48, 0.42],
      ['stone_table', -0.3, -0.52],
    ],
    tour: [[-0.48, 0.8], [-0.48, 0.32], [-0.48, -0.24], [-0.08, 0.16], [0.34, 0.06], [0.48, -0.38], [0.64, 0.36]],
    sightlines: [
      ['居易轩隔门望亭林亭', '框景', [-0.3, 2.2, -0.12], [0.48, 3.6, -0.54], '穿顾园仪门月洞，黄石广池与亭林高亭豁然映入眼帘。'],
      ['碑廊北望顾园荷湖', '对景', [0.28, 2.2, 0.48], [0.48, 3.2, -0.54], '顾园南廊隔黄石荷湖直对北岸亭林亭与读史楼。'],
      ['亭林亭借秦峰古塔', '借景', [0.48, 4.2, -0.54], [-0.48, 3.2, 0.56], '登亭林高亭回眺五进明代致用堂黛瓦与千灯古城。'],
    ],
    viewpoints: [
      { name: '居易轩窗望荷池亭', subtitle: '书斋框景', description: '透过南门月洞望向顾园荷湖、致用堂轴线与亭林亭。', cam: [0.0, 1.65, 1.14], look: [0.1, 2.4, -0.15], mode: 'framing' },
      { name: '亭林亭远借秦峰塔', subtitle: '登高望古', description: '立于假山亭林亭凭栏俯瞰碧湖曲桥与五进明代故宅。', cam: [0.7, 7.8, -0.72], look: [-0.1, 2.0, 0.2], mode: 'viewpoint' },
      { name: '致用堂前瞻古宅轴', subtitle: '明宅仪景', description: '步入西路致用堂、贻安堂正轴，感受大儒家风。', cam: [-0.48, 2.6, 0.78], look: [-0.48, 2.8, -0.2], mode: 'viewpoint' },
    ],
  },

  // 7. 恬庄榜眼府 — 榜眼府正厅 courtyard_hall, canal-linked pond
  'tianzhuang-bangyanfu': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    openSide: 'north',
    skipWaterWalls: true,
    gatePlaque: '榜眼及第',
    mounds: [[0.5, -0.34, 0.24, 0.22, 0.14]],
    waters: [
      ['r', 0.0, 0.0, 0.14, 1.0],
      ['e', -0.02, -0.28, 0.42, 0.26, 0.12],
    ],
    dryPatches: [['moss', -0.56, -0.34, 0.24, 0.26]],
    structs: [
      ['hall_main', 0.0, 0.56, 180, '榜眼府正厅', '榜眼府', { scale: 1.06, variant: 'courtyard_hall', timber: 'nanmu' }],
      ['tower', -0.54, -0.44, 42, '恬溪读书楼', '恬溪书楼', { scale: 0.98 }],
      ['waterside_lounge', -0.54, -0.04, 90, '荷香水榭', '清白传家', { scale: 0.92 }],
      ['pavilion_hex', 0.52, -0.36, -45, '凤山望亭', '凤山亭', { scale: 0.92, yOff: 0.6 }],
    ],
    passages: [
      ['gate_begonia', 0.0, 0.22, 0, '清代砖雕仪门', '探幽', 0.96],
      ['wall_lattice', -0.42, 0.22, 0, '宅园隔墙', undefined, 0.94],
      ['wall_lattice', 0.42, 0.22, 0, '东院漏窗', undefined, 0.94],
      ['bridge_arch', -0.02, -0.26, 12, '荷池青石桥', undefined, 0.95],
      ['corridor_straight', 0.68, -0.02, 90, '东轩长廊', undefined, 0.98],
    ],
    rocks: [
      ['rock_taihu_peak', 0.34, -0.26, 1.12],
      ['rock_cave', 0.54, -0.52, 1.04],
      ['rock_scatter', -0.3, -0.14, 0.95],
    ],
    flora: [
      ['tree_osmanthus', -0.38, 0.56, 1.14, '榜眼堂双桂'],
      ['tree_osmanthus', 0.38, 0.56, 1.14, '折桂树'],
      ['tree_magnolia', -0.68, -0.26, 1.12, '白玉兰'],
      ['bamboo_grove', -0.7, -0.62, 1.14],
      ['tree_plum', 0.66, -0.64, 1.1],
      ['tree_maple', 0.64, 0.52, 1.1],
    ],
    lotus: [
      [-0.18, -0.26, 1.06],
      [0.14, -0.34, 1.04],
    ],
    ornaments: [
      ['lantern_stone', -0.2, 0.38],
      ['lantern_stone', 0.2, 0.38],
      ['stone_table', -0.62, 0.08],
    ],
    tour: [[0, 0.8], [0, 0.36], [0, 0.22], [-0.02, -0.26], [-0.46, -0.34], [0.46, -0.24]],
    sightlines: [
      ['砖雕仪门框荷池书楼', '框景', [0.0, 1.65, 0.42], [-0.26, 2.8, -0.38], '穿过榜眼府砖雕仪门，通河荷池与恬溪读书楼映入画框。'],
      ['书楼南望榜眼正厅', '对景', [-0.54, 4.2, -0.44], [0.0, 2.6, 0.56], '恬溪读书楼二层俯瞰石桥荷池与榜眼正厅。'],
      ['凤山亭望运河活水', '借景', [0.52, 3.4, -0.36], [-0.02, 1.8, -0.82], '北望后园活水池与恬庄古村河道。'],
    ],
    viewpoints: [
      { name: '读书楼窗框荷桥', subtitle: '楼窗框景', description: '透过南门与砖雕仪门轴线望入恬溪读书楼与荷池石桥。', cam: [0.0, 1.65, 1.14], look: [-0.05, 2.4, -0.25], mode: 'framing' },
      { name: '荷池曲桥望书楼', subtitle: '贴水仰景', description: '步至后园东岸回望恬溪读书楼与荷香水榭倒影。', cam: [0.44, 2.6, -0.05], look: [-0.35, 2.4, -0.35], mode: 'viewpoint' },
      { name: '砖雕仪门探幽园', subtitle: '俯览格局', description: '高处俯瞰榜眼府前三进正厅与通河后花园。', cam: [0.76, 8.2, 0.72], look: [-0.05, 2.0, -0.15], mode: 'viewpoint' },
    ],
  },

  // 8. 枫华园 — 枫华堂, maple & yellow/Taihu stone pond
  'fenghua-yuan': {
    gridSize: 26,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '湖石黄石并用',
    cloudWalls: true,
    gatePlaque: '枫华园',
    mounds: [[0.54, -0.2, 0.28, 0.36, 0.15]],
    waters: [['e', -0.04, 0.06, 0.46, 0.36, 0.14]],
    dryPatches: [['paving', 0.0, -0.58, 0.4, 0.18]],
    structs: [
      ['hall_main', 0.0, -0.58, 0, '枫华堂', '枫华堂', { scale: 1.06 }],
      ['pavilion_hex', 0.56, -0.2, -55, '望枫亭', '霜叶红于', { scale: 1.0, yOff: 0.9 }],
      ['study', -0.58, 0.05, 90, '听雨轩', '听雨轩', { scale: 0.96 }],
      ['waterside_lounge', -0.44, 0.58, 150, '红叶水榭', '秋水枫华', { scale: 0.94 }],
    ],
    passages: [
      ['bridge_zigzag', -0.04, 0.08, 12, '九曲枫桥', undefined, 1.0],
      ['corridor_straight', -0.74, -0.38, 90, '西壁赏枫廊', undefined, 1.02],
      ['corridor_corner', 0.64, 0.58, -90, '南岸曲廊', undefined, 0.96],
    ],
    rocks: [
      ['rock_yellow_hill', 0.46, -0.46, 1.15],
      ['rock_taihu_peak', 0.44, 0.18, 1.12],
      ['rock_scatter', -0.36, -0.26, 0.98],
    ],
    flora: [
      ['tree_maple', 0.66, -0.52, 1.24, '红枫树王'],
      ['tree_maple', -0.68, 0.38, 1.2, '临池鸡爪槭'],
      ['tree_maple', 0.28, 0.62, 1.18, '羽毛红枫'],
      ['tree_pine', -0.42, -0.66, 1.16],
      ['tree_osmanthus', 0.68, 0.24, 1.15],
      ['tree_plum', -0.66, -0.64, 1.1],
      ['tree_willow', 0.26, -0.18, 1.12],
      ['bamboo_grove', -0.24, 0.66, 1.12],
    ],
    lotus: [
      [-0.2, -0.04, 1.12],
      [0.14, 0.16, 1.1],
    ],
    ornaments: [
      ['lantern_stone', 0.22, -0.42],
      ['stone_table', 0.54, 0.46],
    ],
    tour: [[0, 0.8], [-0.36, 0.54], [-0.04, 0.08], [-0.52, 0.05], [0.0, -0.38], [0.48, -0.18]],
    sightlines: [
      ['枫华堂南望九曲枫桥', '对景', [0.0, 2.2, -0.4], [0.56, 3.0, -0.2], '枫华堂隔碧池九曲桥对望东山红枫与望枫亭。'],
      ['南门月洞框丹枫亭', '框景', [0.0, 1.65, 1.12], [0.1, 2.6, -0.3], '南墙月洞收纳九曲桥、满园红枫与枫华大厅。'],
      ['听雨轩东望望枫亭', '对景', [-0.58, 2.0, 0.05], [0.56, 3.0, -0.2], '听雨轩隔荷池九曲桥直望东崖红枫与望枫亭。'],
    ],
    viewpoints: [
      { name: '西廊枫叶窗框亭', subtitle: '秋叶框景', description: '由南门框取满池红枫九曲桥与枫华堂。', cam: [0.0, 1.65, 1.14], look: [0.0, 2.4, -0.35], mode: 'framing' },
      { name: '九曲桥畔赏枫华', subtitle: '池心览胜', description: '立于九曲桥西岸回望望枫亭与漫岸丹枫。', cam: [-0.38, 2.4, 0.36], look: [0.22, 2.4, -0.25], mode: 'viewpoint' },
      { name: '望枫亭巅瞰红霞', subtitle: '登亭全景', description: '登东山望枫亭俯览全园丹枫碧水。', cam: [0.72, 7.2, -0.58], look: [-0.1, 1.8, 0.15], mode: 'viewpoint' },
    ],
  },

  // 9. 先蚕祠花园 — 蚕花古戏台, SE long curved pond
  'xiancanci-huayuan': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'vermilion',
    lattice: 'swastika',
    rockery: '太湖石',
    gatePlaque: '先蚕祠',
    mounds: [[0.58, -0.44, 0.24, 0.22, 0.14]],
    waters: [['e', 0.44, 0.16, 0.3, 0.46, 0.15]],
    dryPatches: [
      ['moss', 0.52, -0.4, 0.28, 0.26],
      ['moss', 0.22, 0.56, 0.24, 0.22],
      ['moss', -0.68, -0.58, 0.22, 0.22],
    ],
    structs: [
      ['hall_main', -0.46, -0.52, 0, '嫘祖正殿', '衣被天下', { scale: 1.04, variant: 'courtyard_hall' }],
      ['pavilion_square', -0.46, 0.36, 180, '蚕花古戏台', '蚕花古戏', { scale: 1.06 }],
      ['study', 0.42, -0.54, 0, '蚕香花厅', '蚕香花厅', { scale: 0.94, timber: 'chestnut' }],
      ['pavilion_half', 0.72, 0.22, -90, '听桑半亭', '绸都遗韵', { scale: 0.88, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_moon', -0.02, 0.04, 90, '祠园月洞门', '蚕香', 0.96],
      ['wall_lattice', -0.02, -0.48, 90, '丝业碑廊墙', undefined, 0.95],
      ['wall_lattice', -0.02, 0.56, 90, '东园花墙', undefined, 0.95],
      ['corridor_straight', -0.74, -0.08, 90, '西祠看廊', undefined, 1.02],
      ['corridor_straight', 0.14, -0.22, 90, '丝业碑廊', undefined, 0.96, 'chestnut'],
      ['bridge_arch', 0.42, 0.18, 12, '东园曲池桥', undefined, 0.88, 'chestnut'],
    ],
    rocks: [
      ['rock_taihu_peak', 0.58, -0.34, 1.12],
      ['rock_cave', 0.24, 0.56, 1.0],
      ['rock_scatter', 0.62, 0.46, 0.94],
    ],
    flora: [
      ['tree_osmanthus', 0.22, -0.68, 1.14, '千年古桑桂'],
      ['tree_maple', -0.72, -0.62, 1.16, '百年古银杏'],
      ['bamboo_grove', 0.72, -0.66, 1.14],
      ['tree_plum', 0.68, 0.66, 1.08],
      ['tree_willow', 0.16, 0.32, 1.08],
      ['bamboo_grove', 0.22, 0.68, 1.12, '蚕园翠竹'],
    ],
    lotus: [
      [0.42, -0.02, 1.05],
      [0.42, 0.38, 1.05],
      [0.34, 0.18, 0.96],
    ],
    ornaments: [
      ['lantern_stone', -0.46, -0.14],
      ['stone_table', 0.24, -0.42],
    ],
    tour: [[-0.46, 0.78], [-0.46, 0.12], [-0.46, -0.28], [-0.02, 0.04], [0.42, 0.18], [0.42, -0.36]],
    sightlines: [
      ['祠园月洞框戏台东园', '框景', [0.24, 1.65, 0.04], [-0.46, 3.0, 0.36], '自东园穿月洞西望清代蚕花古戏台飞檐。'],
      ['古戏台对望嫘祖正殿', '对景', [-0.46, 2.6, 0.36], [-0.46, 2.8, -0.52], '西轴戏台广场与嫘祖正殿严整对峙。'],
      ['蚕香花厅望东南长池', '对景', [0.42, 2.2, -0.4], [0.42, 2.0, 0.38], '蚕香花厅南览东园长曲池与听桑半亭。'],
    ],
    viewpoints: [
      { name: '东园月洞框戏台', subtitle: '祠园框景', description: '透过南门月洞望向东园长池与西侧蚕花古戏台。', cam: [0.0, 1.65, 1.14], look: [-0.25, 2.6, 0.1], mode: 'framing' },
      { name: '蚕香花厅俯曲池', subtitle: '园芯静赏', description: '立于蚕香花厅前廊俯赏东南长曲池与湖石峰。', cam: [0.24, 2.6, -0.34], look: [0.48, 1.8, 0.25], mode: 'viewpoint' },
      { name: '古戏台前仰藻井', subtitle: '戏台礼景', description: '立于青石戏台广场仰观蚕花古戏台与嫘祖殿。', cam: [-0.46, 2.8, -0.12], look: [-0.46, 3.2, 0.36], mode: 'viewpoint' },
    ],
  },

  // 10. 珍珠塔园 — 陈御史第 + 侍御古坊, west embroidery-tower shore + east cascade
  'zhenzhuta-yuan': {
    gridSize: 28,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '侍御第',
    mounds: [[0.58, 0.16, 0.28, 0.36, 0.16]],
    waters: [
      ['e', 0.24, 0.04, 0.34, 0.44, 0.13],
      ['c', [[0.64, 0.1], [0.5, 0.05], [0.36, 0.02]], 0.07],
    ],
    dryPatches: [['moss', 0.56, 0.48, 0.24, 0.24]],
    structs: [
      ['hall_mandarin', -0.48, 0.5, 180, '陈御史第', '陈御史第', { scale: 1.04, variant: 'courtyard_hall', timber: 'nanmu' }],
      ['hall_main', -0.48, -0.02, 180, '陈氏宗祠', '侍御古风', { scale: 0.98, variant: 'courtyard_hall' }],
      ['tower', -0.14, -0.04, 90, '翠娥绣楼', '翠娥绣楼', { scale: 0.98 }],
      ['tower', 0.26, -0.58, 0, '浮翠阁', '浮翠阁', { scale: 1.06 }],
      ['pavilion_hex', 0.6, 0.2, -65, '待月亭', '待月亭', { scale: 0.96, yOff: 0.8 }],
      ['pavilion_square', 0.22, 0.56, 180, '赠塔亭', '赠塔佳话', { scale: 0.92 }],
    ],
    passages: [
      ['gate_moon', -0.48, 0.26, 0, '侍御古坊', '侍御第', 0.98],
      ['bridge_zigzag', 0.2, 0.08, 12, '赠塔曲桥', undefined, 0.98],
      ['stepping_stones', 0.44, -0.14, 45, '飞瀑汀步', undefined, 0.88],
      ['corridor_straight', 0.72, -0.34, 90, '浮翠长廊', undefined, 1.04],
      ['gate_begonia', -0.06, 0.44, 90, '绣楼花门', '珍珠塔', 0.94],
    ],
    rocks: [
      ['rock_cave', 0.62, 0.04, 1.15],
      ['rock_taihu_peak', 0.48, 0.36, 1.14],
      ['rock_yellow_hill', 0.56, -0.24, 1.06],
    ],
    flora: [
      ['tree_magnolia', -0.16, 0.28, 1.16, '绣楼古紫藤'],
      ['tree_osmanthus', -0.74, -0.54, 1.18, '御史百年桂'],
      ['tree_maple', 0.68, -0.62, 1.16, '浮翠红枫'],
      ['tree_plum', 0.66, 0.64, 1.12],
      ['tree_pine', -0.72, 0.58, 1.18],
      ['bamboo_grove', -0.24, -0.64, 1.16],
    ],
    lotus: [
      [0.14, -0.18, 1.12],
      [0.32, 0.28, 1.12],
    ],
    ornaments: [
      ['lantern_stone', -0.48, 0.7],
      ['lantern_stone', 0.04, 0.52],
      ['stone_table', 0.54, 0.56],
    ],
    tour: [[-0.48, 0.8], [-0.48, 0.26], [-0.48, -0.24], [-0.06, 0.44], [0.2, 0.08], [0.26, -0.38], [0.58, 0.28]],
    sightlines: [
      ['浮翠阁南望待月亭', '对景', [0.26, 4.2, -0.58], [0.22, 2.2, 0.56], '浮翠高阁隔荷池曲桥南望赠塔亭与东岸飞瀑。'],
      ['绣楼西岸对东山飞瀑', '对景', [-0.14, 3.2, -0.04], [0.62, 2.6, 0.04], '翠娥绣楼东望荷湖与东假山跌瀑漱玉。'],
      ['南门框陈御史第古坊', '框景', [0.0, 1.65, 1.12], [0.16, 2.8, -0.1], '南月门框出绣楼、赠塔曲桥与浮翠阁。'],
    ],
    viewpoints: [
      { name: '浮翠阁窗框待月亭', subtitle: '高阁框景', description: '自南门月洞望入赠塔亭、曲桥与浮翠阁。', cam: [0.0, 1.65, 1.14], look: [0.15, 2.4, -0.25], mode: 'framing' },
      { name: '赠塔曲桥赏飞瀑', subtitle: '池心奇观', description: '立于赠塔曲桥西畔望向东山飞瀑与待月亭。', cam: [0.04, 2.5, 0.36], look: [0.48, 2.6, 0.05], mode: 'viewpoint' },
      { name: '侍御古坊瞻明构', subtitle: '高阁全景', description: '高处俯瞰西路陈御史第与东路珍珠塔水园。', cam: [0.74, 8.6, -0.7], look: [-0.15, 2.2, 0.12], mode: 'viewpoint' },
    ],
  },

  // 11. 环翠山庄 — 环翠堂, waterside low Taihu terrace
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
    mounds: [[-0.54, -0.18, 0.24, 0.28, 0.14]],
    waters: [
      ['r', 0.78, 0.0, 1.0, 1.0],
      ['e', 0.02, 0.12, 0.46, 0.34, 0.12],
    ],
    dryPatches: [['moss', -0.58, -0.45, 0.26, 0.24]],
    dryRects: [['paving', 0.76, 0.42, 0.9, 0.66]],
    structs: [
      ['hall_main', 0.0, -0.54, 0, '环翠堂', '环翠堂', { scale: 1.04 }],
      ['study', -0.56, 0.22, 85, '听水轩', '听水轩', { scale: 0.94 }],
      ['waterside_lounge', 0.12, 0.68, 180, '枕港水榭', '枕港水榭', { scale: 0.98 }],
      ['pavilion_half', 0.72, -0.08, -90, '翠微半亭', '翠微亭', { scale: 0.88 }],
    ],
    passages: [
      ['bridge_zigzag', 0.02, 0.12, 15, '贴水九曲桥', undefined, 0.94],
      ['corridor_straight', 0.66, 0.28, -90, '东岸贴水廊', undefined, 0.98],
      ['corridor_corner', -0.66, -0.64, 90, '北竹折廊', undefined, 0.94],
    ],
    rocks: [
      ['rock_taihu_peak', -0.5, -0.18, 1.12],
      ['rock_scatter', -0.34, 0.34, 0.96, undefined, '贴水太湖石矶'],
      ['rock_scatter', 0.36, -0.14, 0.96, undefined, '北岸低石矶'],
    ],
    flora: [
      ['tree_pine', -0.54, -0.5, 1.16, '百年罗汉松'],
      ['tree_willow', -0.46, 0.68, 1.16, '大叶港垂柳'],
      ['tree_willow', 0.56, 0.68, 1.16],
      ['bamboo_grove', -0.72, 0.52, 1.12],
      ['plant_banana', 0.46, -0.52, 1.05],
      ['tree_maple', 0.68, -0.58, 1.12],
      ['tree_plum', -0.26, -0.68, 1.08],
    ],
    lotus: [
      [-0.18, 0.04, 1.05],
      [0.24, 0.2, 1.05],
    ],
    ornaments: [
      ['lantern_stone', -0.26, -0.32],
      ['stone_table', 0.52, -0.34],
    ],
    tour: [[0, -0.78], [0.0, -0.36], [-0.4, 0.2], [0.02, 0.12], [0.5, 0.28], [0.12, 0.68]],
    sightlines: [
      ['环翠堂南望大叶港', '借景', [0.0, 2.2, -0.36], [0.12, 2.2, 0.68], '环翠堂南窗直越贴水曲池，望见枕港水榭与大叶港烟波。'],
      ['北门月洞框贴水池', '框景', [0.0, 1.65, -1.12], [0.0, 2.0, 0.28], '北月门框出环翠堂檐角与贴水碧波。'],
      ['听水轩东望翠微亭', '对景', [-0.42, 2.0, 0.22], [0.72, 2.2, -0.08], '贴水听水轩低栏隔池对望东侧翠微半亭。'],
    ],
    viewpoints: [
      { name: '环翠窗框贴水榭', subtitle: '贴水框景', description: '由北月门窥入环翠堂与大叶港贴水风光。', cam: [0.0, 1.65, -1.14], look: [0.0, 2.2, 0.18], mode: 'framing' },
      { name: '听水轩栏观湖峰', subtitle: '低栏临波', description: '立于枕港水榭回望贴水曲桥与西侧太湖石矶。', cam: [0.34, 2.6, 0.72], look: [-0.15, 2.0, -0.15], mode: 'viewpoint' },
      { name: '枕港水榭望游船', subtitle: '水乡全景', description: '高视角俯览环翠堂、曲池与大叶港水面。', cam: [-0.74, 7.2, 0.72], look: [0.1, 1.8, -0.1], mode: 'viewpoint' },
    ],
  },

  // 12. 明轩实样 — Met Astor Court exact layout: 明轩主厅 + 冷泉 square pocket pool + Taihu peaks + bamboo courtyard + moon_gate
  'mingxuan-shiyang': {
    gridSize: 20,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'ice_crack',
    rockery: '太湖石',
    gateSide: 'south',
    gatePlaque: '探幽',
    mounds: [[0.54, -0.16, 0.22, 0.24, 0.1]],
    waters: [['r', 0.16, 0.52, 0.56, 0.84]],
    dryPatches: [
      ['moss', -0.44, -0.06, 0.32, 0.42],
      ['moss', 0.52, -0.48, 0.26, 0.22],
      ['moss', 0.54, 0.52, 0.24, 0.22],
    ],
    structs: [
      ['hall_main', -0.06, -0.58, 0, '明轩主厅', '明轩', { scale: 0.96, roof: 'juanpeng' }],
      ['pavilion_half', 0.72, -0.12, -90, '冷泉亭', '冷泉', { scale: 0.88 }],
    ],
    passages: [
      ['corridor_straight', -0.74, 0.08, 90, '西壁漏窗曲廊', undefined, 0.94, 'nanmu'],
      ['corridor_corner', -0.68, -0.58, 90, '明轩转折廊', undefined, 0.88, 'nanmu'],
      ['stepping_stones', 0.36, 0.08, 0, '冷泉汀步', undefined, 0.84],
    ],
    rocks: [
      ['rock_taihu_peak', 0.48, -0.26, 1.08, undefined, '冷泉太湖主峰'],
      ['rock_taihu_peak', 0.44, 0.32, 0.92, undefined, '东庭石笋'],
      ['rock_scatter', -0.34, 0.24, 0.88, undefined, '蕉竹庭湖石'],
    ],
    flora: [
      ['bamboo_grove', -0.48, -0.16, 1.08, '明轩竹院修竹'],
      ['bamboo_grove', -0.44, 0.48, 1.04, '凤尾竹丛'],
      ['plant_banana', -0.28, -0.34, 0.98, '听雨芭蕉'],
      ['tree_maple', 0.62, -0.58, 1.04, '墙隅红枫'],
      ['tree_plum', 0.64, 0.58, 1.02, '老桩古梅'],
      ['tree_osmanthus', -0.64, -0.62, 1.02],
    ],
    lotus: [
      [0.42, -0.08, 0.9],
      [0.36, 0.14, 0.88],
    ],
    ornaments: [
      ['lantern_stone', -0.22, 0.44],
      ['stone_table', 0.0, 0.14, '明式石几'],
    ],
    tour: [[0, 0.74], [-0.48, 0.46], [-0.54, -0.22], [-0.06, -0.36], [0.22, 0.08], [0.54, 0.46]],
    sightlines: [
      ['探幽月门框冷泉太湖峰', '框景', [0.0, 1.65, 1.14], [0.36, 2.2, -0.34], '透过南墙探幽月洞门，冷泉池、太湖峰与明轩楠木檐角恰好成画。'],
      ['明轩南望冷泉花街庭', '对景', [-0.06, 2.0, -0.42], [0.42, 2.0, 0.16], '明轩楠木长窗平览鹅卵石中庭与东侧冷泉半亭。'],
      ['西廊漏窗透修竹芭蕉', '漏景', [-0.74, 1.9, 0.08], [0.48, 2.2, -0.26], '西廊四扇明式漏窗借竹影望向冷泉主峰。'],
    ],
    viewpoints: [
      { name: '探幽月洞框冷泉', subtitle: '国礼框景', description: '自探幽月洞门框望冷泉方池、太湖孤峰与楠木明轩。', cam: [0.0, 1.65, 1.15], look: [0.1, 2.1, -0.35], mode: 'framing' },
      { name: '明轩楠木窗览全庭', subtitle: '明斋雅望', description: '步入明轩前庭俯览冷泉方池、竹院与曲廊。', cam: [-0.22, 2.4, -0.34], look: [0.22, 1.8, 0.25], mode: 'viewpoint' },
      { name: '西廊漏窗观瘦石', subtitle: '庭院全景', description: '高角俯览明轩460平米殿春簃实样完整规制。', cam: [-0.72, 5.4, 0.72], look: [0.1, 1.8, -0.1], mode: 'viewpoint' },
    ],
  },

  // 13. 万景山庄 — Tiger Hill penjing terraces, 盆景精品展厅 + 清赏轩, winding creek & stone bridge
  'wanjing-shanzhuang': {
    gridSize: 30,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'octagonal',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '万景山庄',
    mounds: [
      [-0.45, -0.52, 0.38, 0.26, 0.14],
      [0.45, -0.5, 0.34, 0.24, 0.14],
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
      ['study', -0.48, 0.38, 90, '清赏轩', '清赏轩', { scale: 0.96 }],
      ['pavilion_hex', -0.24, -0.58, 0, '望塔水亭', '望塔亭', { scale: 0.98, yOff: 0.65 }],
      ['tower', 0.52, -0.52, -35, '云片楼', '古桩云片', { scale: 0.98, yOff: 0.6 }],
    ],
    passages: [
      ['corridor_straight', 0.0, 0.68, 0, '百景粉墙长廊', undefined, 1.15],
      ['corridor_corner', -0.74, -0.12, 90, '西院云墙曲廊', undefined, 1.0],
      ['corridor_straight', 0.76, -0.02, 90, '东展院花廊', undefined, 1.04],
      ['bridge_arch', -0.02, -0.26, 32, '虎丘溪涧石桥', undefined, 0.96],
      ['stepping_stones', 0.24, -0.04, 15, '水旱盆景汀步', undefined, 0.88],
      ['gate_begonia', 0.04, 0.26, 90, '瓶形门洞', '一盆一画', 0.98],
      ['wall_lattice', 0.04, -0.06, 90, '云墙展院隔墙', undefined, 0.96],
    ],
    rocks: [
      ['rock_taihu_peak', -0.48, -0.52, 1.16, undefined, '镇庄太湖峰'],
      ['rock_taihu_peak', 0.26, 0.42, 1.04, undefined, '展院英石峰'],
      ['rock_scatter', -0.24, 0.14, 1.0, undefined, '水旱石几座'],
      ['rock_yellow_hill', 0.42, -0.24, 1.06],
    ],
    flora: [
      ['tree_pine', -0.66, -0.58, 1.24, '六百年古真柏'],
      ['tree_pine', 0.68, -0.58, 1.2, '苏派古黑松'],
      ['tree_maple', -0.66, 0.12, 1.16, '三角枫古桩'],
      ['tree_maple', 0.68, 0.18, 1.16, '红枫古桩'],
      ['tree_plum', -0.34, 0.66, 1.12, '古雀梅梅桩'],
      ['bamboo_grove', 0.34, -0.68, 1.16],
      ['tree_osmanthus', -0.74, 0.62, 1.14],
    ],
    lotus: [
      [-0.24, -0.32, 1.06],
      [0.14, -0.2, 0.96],
    ],
    ornaments: [
      ['stone_table', -0.18, 0.42, '盆景石几座'],
      ['stone_table', 0.28, 0.16, '古桩石座'],
      ['lantern_stone', -0.12, 0.56],
    ],
    tour: [[0, 0.82], [-0.4, 0.52], [-0.48, 0.12], [0.04, 0.26], [0.46, 0.24], [0.24, -0.04], [-0.02, -0.26], [-0.24, -0.48]],
    sightlines: [
      ['瓶门框松望虎丘塔', '框景', [0.04, 1.7, 0.52], [-0.24, 3.2, -0.58], '穿瓶形花门框见水旱盆景石桥与北坡望塔亭。'],
      ['百景长廊望盆景展厅', '对景', [-0.48, 2.2, 0.38], [0.46, 2.4, 0.38], '清赏轩与盆景精品展厅隔瓶门花墙呼应。'],
      ['望塔亭北借虎丘斜塔', '借景', [-0.24, 3.4, -0.58], [0.52, 4.2, -0.52], '北麓高亭俯瞰虎丘山麓溪桥与云片古松。'],
    ],
    viewpoints: [
      { name: '瓶门框松借虎丘塔', subtitle: '大小框景', description: '由南门与院墙瓶门框出苏派盆景与北麓望塔亭。', cam: [0.0, 1.65, 1.14], look: [-0.08, 2.2, -0.28], mode: 'framing' },
      { name: '百景粉墙斜阳画壁', subtitle: '水墨长廊', description: '漫步盆景庭院赏白墙古桩松枫剪影。', cam: [0.52, 2.5, 0.16], look: [-0.25, 2.1, -0.15], mode: 'viewpoint' },
      { name: '望塔水亭俯溪池', subtitle: '山麓静赏', description: '自北山亭高览万景山庄溪涧石桥与百景展院。', cam: [-0.72, 8.0, -0.72], look: [0.1, 1.8, 0.2], mode: 'viewpoint' },
    ],
  },

  // 14. 西溪环翠 — 环翠阁, ecological Tiger Hill creek & yellow-stone banks
  'xixi-huancui': {
    gridSize: 32,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '西溪环翠',
    mounds: [
      [0.54, -0.2, 0.32, 0.56, 0.18],
      [-0.56, -0.48, 0.24, 0.24, 0.14],
    ],
    waters: [
      ['c', [[-0.08, -0.84], [-0.14, -0.35], [0.08, 0.08], [-0.04, 0.54], [0.04, 0.84]], 0.13],
      ['e', -0.02, 0.04, 0.24, 0.28, 0.14],
    ],
    dryPatches: [['paving', -0.52, 0.12, 0.24, 0.3]],
    structs: [
      ['tower', -0.56, -0.46, 55, '环翠阁', '环翠阁', { scale: 1.06, yOff: 0.75 }],
      ['study', -0.48, 0.22, 85, '西溪草堂', '西溪草堂', { scale: 0.98 }],
      ['pavilion_square', 0.56, -0.34, -65, '采香亭', '采香亭', { scale: 0.98, yOff: 0.95 }],
      ['waterside_lounge', 0.44, 0.48, -135, '竹溪水榭', '竹溪清韵', { scale: 0.98 }],
    ],
    passages: [
      ['bridge_arch', 0.04, 0.06, 15, '石梁平桥', undefined, 1.04],
      ['stepping_stones', -0.06, 0.56, 10, '西溪野渡汀步', undefined, 0.96],
      ['corridor_straight', -0.76, -0.1, 90, '竹海长廊', undefined, 1.08],
      ['corridor_corner', 0.68, 0.66, -90, '南林折廊', undefined, 1.0],
    ],
    rocks: [
      ['rock_yellow_hill', 0.44, -0.04, 1.24],
      ['rock_yellow_hill', 0.28, -0.56, 1.18],
      ['rock_scatter', -0.26, -0.26, 1.08],
      ['rock_scatter', -0.24, 0.42, 1.02],
    ],
    flora: [
      ['bamboo_grove', 0.68, -0.02, 1.28, '虎丘西溪毛竹海'],
      ['bamboo_grove', 0.68, -0.6, 1.24, '东麓早园竹'],
      ['bamboo_grove', -0.74, 0.54, 1.22, '修竹坡'],
      ['tree_willow', -0.26, 0.12, 1.22, '西溪垂柳'],
      ['tree_maple', 0.28, 0.68, 1.2, '枫香树'],
      ['tree_plum', 0.42, 0.24, 1.14, '溪畔古梅'],
      ['tree_pine', -0.32, -0.68, 1.24],
      ['tree_osmanthus', -0.66, -0.68, 1.16],
    ],
    lotus: [
      [0.02, -0.14, 1.16],
      [-0.02, 0.28, 1.14],
    ],
    ornaments: [
      ['lantern_stone', -0.32, 0.28],
      ['stone_table', 0.44, -0.48],
    ],
    tour: [[0, 0.8], [-0.4, 0.46], [-0.36, 0.18], [0.04, 0.06], [0.44, 0.48], [0.56, -0.34], [-0.48, -0.38]],
    sightlines: [
      ['西溪草堂隔溪望采香亭', '对景', [-0.48, 2.2, 0.22], [0.56, 3.2, -0.34], '西溪草堂东望石梁平桥、竹海与虎丘山坡采香亭。'],
      ['南门框西溪溪谷竹影', '框景', [0.0, 1.65, 1.14], [-0.04, 2.6, -0.25], '南月门框出蜿蜒西溪、石梁平桥与两侧翠竹黄石。'],
      ['环翠阁俯溪山斜塔', '借景', [-0.56, 4.8, -0.46], [0.56, 3.2, -0.34], '登环翠二层高阁纵览西溪清流与漫山竹海。'],
    ],
    viewpoints: [
      { name: '西溪草堂窗框斜塔', subtitle: '溪山框景', description: '自南月门望向西溪溪涧、石梁平桥与竹坡采香亭。', cam: [0.0, 1.65, 1.15], look: [0.02, 2.4, -0.2], mode: 'framing' },
      { name: '石梁平桥听溪韵', subtitle: '贴水野趣', description: '步至石梁平桥畔，垂柳竹海映照清溪黄石。', cam: [0.22, 2.4, 0.34], look: [-0.3, 2.2, -0.2], mode: 'viewpoint' },
      { name: '环翠阁俯三万翠波', subtitle: '登高远眺', description: '自环翠阁高处俯瞰三万平米西溪竹海与溪流。', cam: [-0.74, 8.6, -0.72], look: [0.12, 2.0, 0.16], mode: 'viewpoint' },
    ],
  },

  // 15. 一榭园 — 清风长榭 spanning wetland lake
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
    waters: [['e', 0.0, 0.16, 0.72, 0.48, 0.12]],
    dryPatches: [
      ['paving', 0.0, 0.14, 0.16, 0.15],
      ['paving', 0.0, -0.52, 0.56, 0.14],
    ],
    structs: [
      ['waterside_lounge', 0.0, -0.4, 0, '清风长榭', '清风长榭', { scale: 1.16 }],
      ['pavilion_square', 0.0, 0.14, 0, '荷洲水阁', '荷洲水阁', { scale: 0.98 }],
      ['study', 0.62, -0.44, -45, '北麓听涛轩', '听涛轩', { scale: 0.96 }],
      ['pavilion_hex', -0.62, 0.44, 45, '虎丘观塔亭', '塔影卧波', { scale: 0.96, yOff: 0.7 }],
    ],
    passages: [
      ['corridor_water', -0.4, -0.36, 12, '清风长榭·西翼水廊', undefined, 1.06],
      ['corridor_water', 0.4, -0.36, -12, '清风长榭·东翼水廊', undefined, 1.06],
      ['bridge_zigzag', 0.0, 0.48, 8, '荷洲九曲木桥', undefined, 1.08],
      ['bridge_arch', -0.34, 0.14, 15, '湿地青石桥', undefined, 0.98],
    ],
    rocks: [
      ['rock_yellow_hill', -0.64, 0.2, 1.16],
      ['rock_yellow_hill', 0.64, 0.34, 1.14],
      ['rock_scatter', -0.42, 0.64, 1.06],
      ['rock_scatter', 0.44, 0.62, 1.04],
    ],
    flora: [
      ['tree_willow', -0.68, -0.24, 1.24, '北岸垂柳'],
      ['tree_willow', 0.7, -0.14, 1.22, '湿地枫杨'],
      ['tree_maple', -0.7, -0.62, 1.2, '湿地水杉'],
      ['tree_maple', 0.72, 0.6, 1.2, '秋色乌桕'],
      ['tree_pine', -0.34, -0.68, 1.18],
      ['bamboo_grove', 0.36, -0.68, 1.18],
      ['tree_plum', 0.72, -0.66, 1.1],
    ],
    lotus: [
      [-0.26, 0.32, 1.25],
      [0.28, 0.28, 1.25],
      [0.24, -0.06, 1.2],
    ],
    ornaments: [
      ['lantern_stone', -0.22, -0.52],
      ['lantern_stone', 0.22, -0.52],
      ['stone_table', 0.58, -0.22],
    ],
    tour: [[0, -0.78], [0.0, -0.4], [-0.4, -0.36], [-0.34, 0.14], [0.0, 0.14], [0.0, 0.48], [0.62, -0.44]],
    sightlines: [
      ['清风长榭南眺荷洲', '借景', [0.0, 2.4, -0.4], [0.0, 2.8, 0.48], '跨湖清风长榭正对湖心荷洲水阁、九曲桥与南侧虎丘真山。'],
      ['北门框清风长榭', '框景', [0.0, 1.65, -1.14], [0.0, 2.4, 0.14], '北月门框出清风长榭背脊与湖心碧波荷洲。'],
      ['听涛轩西望水杉湿地', '对景', [0.62, 2.2, -0.44], [-0.62, 3.0, 0.44], '听涛轩隔广阔湿地湖面望向西南黄石岸线与观塔亭。'],
    ],
    viewpoints: [
      { name: '清风长榭柱框虎丘', subtitle: '长榭框景', description: '自北墙月门透过清风长榭望向湿地大湖与荷洲水阁。', cam: [0.0, 1.65, -1.15], look: [0.0, 2.2, 0.12], mode: 'framing' },
      { name: '荷洲曲桥行画中', subtitle: '水上漫步', description: '立于南岸荷洲畔回望跨水清风长榭与双翼水廊。', cam: [0.28, 2.6, 0.78], look: [0.0, 2.2, -0.25], mode: 'viewpoint' },
      { name: '听涛轩畔观水杉', subtitle: '湿地全景', description: '自东岸高处俯瞰2.8万平米湿地湖面与清风长榭。', cam: [0.76, 8.0, -0.7], look: [-0.08, 1.8, 0.12], mode: 'viewpoint' },
    ],
  },

  // 16. 一枝园 — 听钟轩, clear pond reflecting autumn maples
  'yizhi-yuan': {
    gridSize: 24,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '一枝园',
    mounds: [[0.48, 0.46, 0.24, 0.22, 0.14]],
    waters: [['e', -0.02, 0.04, 0.44, 0.36, 0.12]],
    dryPatches: [['paving', 0.0, -0.58, 0.4, 0.18]],
    structs: [
      ['study', 0.0, -0.56, 0, '听钟轩', '听钟轩', { scale: 1.0 }],
      ['pavilion_square', 0.48, 0.46, -135, '江枫水亭', '江枫亭', { scale: 0.94, yOff: 0.65 }],
      ['pavilion_half', -0.72, -0.08, 90, '客船半亭', '夜泊', { scale: 0.88 }],
    ],
    passages: [
      ['corridor_straight', -0.72, 0.34, 90, '运河漏窗花廊', undefined, 1.02],
      ['corridor_corner', 0.68, -0.56, 180, '东竹折廊', undefined, 0.96],
      ['bridge_zigzag', -0.04, 0.06, 22, '江枫折桥', undefined, 0.94],
    ],
    rocks: [
      ['rock_taihu_peak', 0.44, 0.22, 1.1],
      ['rock_scatter', -0.44, -0.34, 0.96],
      ['rock_yellow_hill', 0.52, -0.22, 1.0],
    ],
    flora: [
      ['tree_maple', -0.56, -0.56, 1.2, '江枫古红枫'],
      ['tree_maple', 0.62, 0.06, 1.18, '鸡爪槭红枫'],
      ['tree_maple', -0.48, 0.6, 1.18, '映波丹枫'],
      ['tree_willow', 0.22, 0.62, 1.14, '运河垂柳'],
      ['bamboo_grove', 0.72, -0.28, 1.14],
      ['tree_plum', -0.72, -0.32, 1.08],
      ['tree_pine', 0.28, -0.68, 1.12],
    ],
    lotus: [
      [-0.2, -0.06, 1.04],
      [0.18, 0.16, 1.02],
    ],
    ornaments: [
      ['lantern_stone', -0.22, -0.4],
      ['stone_table', 0.26, -0.42],
    ],
    tour: [[0, 0.78], [-0.46, 0.42], [-0.04, 0.06], [0.4, 0.42], [0.0, -0.38]],
    sightlines: [
      ['听钟轩望江枫水亭', '对景', [0.0, 2.2, -0.4], [0.48, 2.8, 0.46], '听钟轩隔清晰镜池望向丹枫环抱的江枫水亭与寒山塔影。'],
      ['南门框枫池听钟轩', '框景', [0.0, 1.65, 1.14], [0.0, 2.2, -0.4], '南墙圆门框收明镜荷池、折桥与听钟轩。'],
      ['运河花廊漏望丹枫', '漏景', [-0.72, 2.0, 0.34], [0.44, 2.4, 0.22], '西廊漏窗透望秋枫太湖石峰。'],
    ],
    viewpoints: [
      { name: '听钟窗框寒山塔', subtitle: '声画框景', description: '透过南门圆框望向映枫明池与听钟轩。', cam: [0.0, 1.65, 1.15], look: [0.0, 2.2, -0.3], mode: 'framing' },
      { name: '江枫亭畔赏红波', subtitle: '池心览秋', description: '立于南坡江枫亭畔欣赏满池秋枫倒影与听钟轩。', cam: [0.28, 2.8, 0.64], look: [-0.15, 2.0, -0.25], mode: 'viewpoint' },
      { name: '运河花廊观客舟', subtitle: '水洲俯瞰', description: '高角俯览江枫洲一枝园清晰水镜与红枫环绕。', cam: [-0.74, 7.2, -0.68], look: [0.1, 1.8, 0.12], mode: 'viewpoint' },
    ],
  },

  // 17. 师俭园 — 师俭正厅 courtyard_hall + austere flower hall + square bluestone pool
  'shijian-yuan': {
    gridSize: 22,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    gatePlaque: '师俭园',
    mounds: [[0.0, -0.58, 0.36, 0.18, 0.1]],
    waters: [['r', 0.24, 0.44, 0.48, 0.74]],
    dryPatches: [['moss', -0.48, -0.44, 0.26, 0.26]],
    structs: [
      ['hall_main', 0.0, 0.56, 180, '师俭正厅', '师俭正厅', { scale: 1.0, variant: 'courtyard_hall' }],
      ['study', -0.48, -0.14, 90, '俭德轩', '俭德轩', { scale: 0.94 }],
      ['pavilion_half', -0.74, -0.5, 90, '澄心半亭', '澄心亭', { scale: 0.88 }],
    ],
    passages: [
      ['gate_moon', 0.0, 0.2, 0, '素面仪门', '师俭园', 0.94],
      ['wall_lattice', -0.42, 0.2, 0, '素壁漏窗', undefined, 0.92],
      ['wall_lattice', 0.42, 0.2, 0, '东壁直棂窗', undefined, 0.92],
      ['corridor_straight', 0.72, -0.24, -90, '东庭素廊', undefined, 0.96],
      ['stepping_stones', 0.22, -0.14, 0, '青石池步', undefined, 0.86],
    ],
    rocks: [
      ['rock_taihu_peak', 0.04, -0.56, 1.12, undefined, '三峰主峰'],
      ['rock_taihu_peak', -0.28, -0.58, 0.96, undefined, '西配峰'],
      ['rock_scatter', 0.44, -0.52, 0.92, undefined, '壁脚湖石'],
    ],
    flora: [
      ['bamboo_grove', -0.68, 0.08, 1.1, '马巷翠竹'],
      ['bamboo_grove', 0.66, -0.64, 1.08],
      ['tree_plum', -0.26, -0.7, 1.06, '老蜡梅'],
      ['tree_osmanthus', 0.54, 0.58, 1.12, '百年古桂'],
      ['plant_banana', -0.56, 0.58, 1.02],
      ['tree_maple', 0.24, -0.68, 1.06],
    ],
    lotus: [
      [0.14, -0.26, 0.92],
      [0.34, -0.14, 0.9],
    ],
    ornaments: [
      ['lantern_stone', -0.22, -0.34],
      ['stone_table', 0.52, 0.04],
    ],
    tour: [[0, 0.78], [0, 0.34], [0, 0.2], [-0.32, -0.14], [0.22, -0.14], [0.46, -0.34]],
    sightlines: [
      ['仪门月洞框北壁三峰', '框景', [0.0, 1.65, 0.42], [0.04, 2.4, -0.56], '穿过素面月门，青石方池与北壁太湖三峰恰入素雅框景。'],
      ['俭德轩东望青石方池', '对景', [-0.48, 2.0, -0.14], [0.72, 2.0, -0.24], '素雅俭德轩直望青石方池与东廊竹石。'],
      ['澄心半亭望北壁瘦石', '漏景', [-0.66, 2.0, -0.5], [0.04, 2.4, -0.56], '澄心半亭斜眺北壁三峰太湖石剪影。'],
    ],
    viewpoints: [
      { name: '短廊冰窗窥瘦峰', subtitle: '简素框景', description: '透过正门与内月门望见青石方池与北壁太湖三峰。', cam: [0.0, 1.65, 1.15], look: [0.02, 2.2, -0.35], mode: 'framing' },
      { name: '俭德轩廊俯静池', subtitle: '主轩雅望', description: '立于俭德轩廊前俯赏青石方池与北壁三峰。', cam: [-0.34, 2.5, 0.06], look: [0.16, 2.0, -0.36], mode: 'viewpoint' },
      { name: '澄心半亭观素瓦', subtitle: '幽角回眸', description: '高视角俯瞰马大箓巷师俭园素雅宅园格局。', cam: [0.72, 6.4, -0.68], look: [-0.1, 1.8, 0.1], mode: 'viewpoint' },
    ],
  },

  // 18. 南石皮记 — contemporary Zen black-stone mirror pool + 镜水主茶厅
  'nanshipiji': {
    gridSize: 20,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'octagonal',
    rockery: '太湖石',
    gateSide: 'south',
    gatePlaque: '南石皮记',
    wallVariant: 'subo_geometric',
    mounds: [[0.46, -0.08, 0.22, 0.22, 0.08]],
    waters: [['r', 0.26, 0.28, 0.62, 0.72]],
    dryPatches: [
      ['moss', -0.56, 0.04, 0.22, 0.36],
      ['moss', 0.56, 0.48, 0.24, 0.22],
    ],
    structs: [
      ['hall_main', 0.0, -0.56, 0, '镜水主茶厅', '镜水茶厅', { scale: 0.98, variant: 'subo_geometric' }],
      ['tower', 0.62, -0.44, -90, '平江观瓦露台阁', '观瓦台', { scale: 0.88, variant: 'subo_geometric' }],
    ],
    passages: [
      ['gate_moon', 0.0, 0.34, 0, '重圆内月洞门', '映月', 0.94, 'nanmu', 'subo_geometric'],
      ['wall_white', -0.42, 0.34, 0, '极简白墙左', undefined, 0.94, 'nanmu', 'subo_geometric'],
      ['wall_white', 0.42, 0.34, 0, '极简白墙右', undefined, 0.94, 'nanmu', 'subo_geometric'],
      ['corridor_straight', -0.72, -0.14, 90, '光影艺廊', undefined, 0.94, 'nanmu', 'subo_geometric'],
      ['stepping_stones', -0.22, -0.04, 0, '黑石水镜汀步', undefined, 0.86],
    ],
    rocks: [
      ['rock_taihu_peak', 0.28, -0.06, 1.18, undefined, '水镜孤峰'],
      ['rock_yellow_hill', -0.48, -0.28, 0.92, undefined, '禅石片岩', 'subo_sliced_stone'],
      ['rock_scatter', 0.5, 0.14, 0.88],
    ],
    flora: [
      ['tree_maple', 0.44, -0.22, 1.06, '镜池羽毛红枫'],
      ['bamboo_grove', -0.58, 0.08, 1.08, '极简孝顺竹'],
      ['tree_plum', 0.6, 0.56, 1.02, '老桩白梅'],
      ['tree_pine', -0.58, -0.62, 1.06],
    ],
    lotus: [[0.04, 0.04, 0.85]],
    ornaments: [
      ['lantern_stone', -0.34, 0.56],
      ['stone_table', 0.54, 0.46, '禅石茶座'],
    ],
    tour: [[0, 0.74], [0, 0.34], [-0.22, -0.04], [-0.48, -0.18], [0.0, -0.38]],
    sightlines: [
      ['重圆月洞框水镜孤峰', '框景', [0.0, 1.65, 1.14], [0.2, 2.2, -0.12], '前后两道极简圆洞门嵌套，正框黑石水镜中的太湖孤峰与红枫。'],
      ['镜水茶厅南望双月洞', '对景', [0.0, 2.0, -0.4], [0.0, 2.0, 0.34], '通透玻璃茶厅直望黑石镜水与南壁双月洞。'],
      ['观瓦露台俯平江青瓦', '借景', [0.62, 4.6, -0.44], [-0.48, 2.0, -0.18], '登二层露台俯瞰水镜孤峰与平江连绵青瓦。'],
    ],
    viewpoints: [
      { name: '重圆月洞框孤峰', subtitle: '极简框景', description: '低角透过前后重圆月洞望向黑石镜池与太湖孤峰红枫。', cam: [0.0, 1.65, 1.15], look: [0.12, 2.0, -0.15], mode: 'framing' },
      { name: '镜水茶厅无界望庭', subtitle: '通透静景', description: '自镜水主茶厅前望黑石镜池与孤峰红枫倒影。', cam: [-0.26, 2.2, -0.36], look: [0.18, 1.8, 0.14], mode: 'viewpoint' },
      { name: '屋顶露台揽平江瓦', subtitle: '瓦海借景', description: '高处俯瞰极简白墙几何水镜庭院。', cam: [0.72, 6.2, -0.66], look: [-0.08, 1.8, 0.08], mode: 'viewpoint' },
    ],
  },

  // 19. 玉涵堂 — 玉涵堂 nanmu courtyard_hall + west square pool & private river wharf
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
    mounds: [[-0.36, -0.56, 0.24, 0.22, 0.14]],
    waters: [
      ['r', 0.0, 0.0, 1.0, 0.14],
      ['r', 0.3, 0.22, 0.62, 0.42],
    ],
    dryPatches: [['moss', -0.44, 0.46, 0.26, 0.22]],
    dryRects: [['paving', 0.48, 0.06, 0.64, 0.22]],
    structs: [
      ['hall_mandarin', 0.44, 0.04, 180, '玉涵堂楠木大厅', '玉涵堂', { scale: 1.08, variant: 'courtyard_hall' }],
      ['hall_main', 0.44, -0.54, 0, '纱帽厅', '阁老第', { scale: 1.02, variant: 'courtyard_hall' }],
      ['hall_main', 0.44, 0.58, 180, '阁老轿厅', '山塘世第', { scale: 0.96, variant: 'courtyard_hall', timber: 'chestnut' }],
      ['waterside_lounge', -0.62, 0.28, 90, '阁老水阁', '山塘水阁', { scale: 0.98, timber: 'chestnut' }],
      ['pavilion_square', -0.34, -0.56, 0, '涵玉亭', '涵玉', { scale: 0.92, timber: 'chestnut', yOff: 0.65 }],
    ],
    passages: [
      ['gate_moon', 0.44, 0.34, 0, '明清砖雕门楼', '明代阁老', 0.98],
      ['gate_begonia', 0.02, 0.04, 90, '宅园花门', '玉润山塘', 0.96],
      ['wall_lattice', 0.02, -0.44, 90, '西园隔墙', undefined, 0.98],
      ['bridge_arch', -0.36, -0.04, 90, '山塘水埠石桥', undefined, 0.96, 'chestnut'],
      ['corridor_straight', 0.74, -0.24, -90, '东备弄长廊', undefined, 1.06],
    ],
    rocks: [
      ['rock_taihu_peak', -0.18, -0.44, 1.15],
      ['rock_yellow_hill', -0.54, -0.42, 1.1],
      ['rock_scatter', -0.2, 0.24, 0.96],
    ],
    flora: [
      ['tree_maple', 0.18, -0.62, 1.2, '明代古银杏'],
      ['tree_pine', -0.22, 0.56, 1.18, '古罗汉松'],
      ['tree_willow', -0.7, 0.58, 1.18, '山塘河垂柳'],
      ['tree_osmanthus', 0.68, 0.42, 1.14, '百年金桂'],
      ['tree_magnolia', 0.16, 0.66, 1.12, '广玉兰'],
      ['bamboo_grove', -0.66, -0.66, 1.15],
    ],
    lotus: [
      [-0.36, 0.1, 1.08],
      [-0.36, -0.18, 1.04],
    ],
    ornaments: [
      ['lantern_stone', 0.22, 0.22],
      ['lantern_stone', -0.52, 0.44],
      ['stone_table', -0.18, 0.42],
    ],
    tour: [[0.44, 0.8], [0.44, 0.34], [0.44, -0.22], [0.02, 0.04], [-0.36, -0.04], [-0.62, 0.28], [-0.34, -0.36]],
    sightlines: [
      ['花门西望方池水阁', '框景', [0.22, 1.65, 0.04], [-0.52, 2.4, 0.18], '自玉涵堂侧花门西望，方池石桥与山塘河私家水阁并入画框。'],
      ['南门月洞框明构轴线', '框景', [0.0, 1.65, 1.14], [0.28, 2.8, 0.04], '南入望见阁老正厅轴线与明代楠木屋宇。'],
      ['阁老水阁眺七里山塘', '借景', [-0.62, 2.4, 0.28], [-0.36, 2.4, -0.36], '山塘河畔水阁北望涵玉亭与太湖石峰。'],
    ],
    viewpoints: [
      { name: '水阁窗框山塘画舫', subtitle: '河园框景', description: '由南门月洞望入方池水阁与阁老厅群。', cam: [0.0, 1.65, 1.15], look: [0.06, 2.4, -0.15], mode: 'framing' },
      { name: '玉涵堂前仰明代楠', subtitle: '大木仪景', description: '立于东轴青石天井仰观玉涵堂楠木大厅与纱帽厅。', cam: [0.44, 2.6, 0.36], look: [0.44, 3.0, -0.2], mode: 'viewpoint' },
      { name: '西园假山眺纱帽顶', subtitle: '宅园交映', description: '自西北假山高处俯瞰明代宰相府与山塘水埠。', cam: [-0.72, 8.2, -0.72], look: [0.2, 2.2, 0.15], mode: 'viewpoint' },
    ],
  },

  // 20. 铜观音寺花园 — 光福寺古塔 pagoda + hillside yellow-stone spring cascading to release pool
  'tongguanyinsi-huayuan': {
    gridSize: 30,
    baseCell: 'moss',
    timber: 'vermilion',
    lattice: 'swastika',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '铜观音寺',
    mounds: [
      [0.0, -0.58, 0.56, 0.28, 0.16],
      [-0.48, -0.24, 0.28, 0.24, 0.14],
    ],
    waters: [
      ['e', 0.16, 0.02, 0.36, 0.26, 0.12],
      ['r', 0.72, 0.32, 0.9, 0.68],
      ['c', [[-0.22, -0.42], [-0.02, -0.22], [0.12, -0.06]], 0.07],
    ],
    dryPatches: [['paving', 0.0, 0.42, 0.38, 0.22]],
    structs: [
      ['tower', 0.0, -0.62, 0, '光福寺古塔', '光福古塔', { scale: 1.22, variant: 'pagoda', yOff: 1.05 }],
      ['hall_main', 0.0, 0.44, 180, '铜观音宝殿', '铜观音寺', { scale: 1.08 }],
      ['pavilion_hex', -0.52, -0.22, 45, '禅梅观音亭', '香雪禅林', { scale: 0.96, yOff: 0.75 }],
      ['study', 0.62, -0.14, -90, '丹桂禅轩', '光福香雪', { scale: 0.94, timber: 'chestnut' }],
    ],
    passages: [
      ['bridge_arch', 0.0, 0.76, 90, '宋代香花桥', '香花桥', 1.04],
      ['corridor_straight', -0.72, 0.24, 90, '西山禅廊', undefined, 1.04],
      ['corridor_corner', 0.68, 0.46, -90, '东院碑廊', undefined, 0.98],
      ['stepping_stones', 0.16, 0.02, 12, '放生池汀步', undefined, 0.9],
    ],
    rocks: [
      ['rock_yellow_hill', -0.24, -0.44, 1.24, undefined, '龟山黄石叠泉'],
      ['rock_yellow_hill', 0.46, -0.48, 1.15],
      ['rock_scatter', -0.16, -0.08, 1.04],
      ['rock_taihu_peak', 0.48, 0.18, 1.04],
    ],
    flora: [
      ['tree_osmanthus', -0.62, -0.58, 1.24, '光福百年丹桂'],
      ['tree_osmanthus', 0.64, -0.56, 1.24, '金桂林'],
      ['tree_plum', -0.68, -0.02, 1.16, '光福香雪白梅'],
      ['tree_plum', 0.56, 0.62, 1.14, '绿萼古梅'],
      ['tree_pine', 0.28, -0.7, 1.24, '龟山古松'],
      ['tree_maple', -0.58, 0.58, 1.2, '古刹百年银杏'],
      ['bamboo_grove', -0.32, 0.56, 1.14],
    ],
    lotus: [
      [0.08, 0.06, 1.1],
      [0.3, -0.04, 1.08],
    ],
    ornaments: [
      ['lantern_stone', -0.18, 0.26],
      ['lantern_stone', 0.18, 0.26],
      ['stone_table', 0.58, 0.28],
    ],
    tour: [[0, 0.84], [0, 0.6], [0, 0.24], [0.16, 0.02], [-0.46, -0.18], [0.0, -0.42]],
    sightlines: [
      ['宝殿北瞻龟山宋塔', '对景', [0.0, 2.4, 0.24], [0.0, 7.2, -0.62], '铜观音宝殿北望黄石叠泉、放生池与龟山巅国保光福寺古塔。'],
      ['禅梅亭框七层古塔', '框景', [-0.52, 2.8, -0.22], [0.0, 6.8, -0.62], '自半山禅梅亭飞檐间仰望七级四面光福宋塔。'],
      ['龟山塔坪俯太湖禅林', '借景', [0.0, 8.2, -0.62], [0.0, 2.2, 0.76], '登临国保古塔俯瞰漫山梅桂、放生池与宋代香花桥。'],
    ],
    viewpoints: [
      { name: '禅梅亭框七层古塔', subtitle: '仰塔框景', description: '由南香花桥门框望向铜观音宝殿与龟山古塔。', cam: [0.0, 1.65, 1.14], look: [0.0, 4.6, -0.45], mode: 'framing' },
      { name: '龟山塔坪俯太湖烟', subtitle: '登巅旷览', description: '自龟山巅光福寺古塔俯望漫山桂梅、放生池与宝殿。', cam: [-0.48, 8.4, -0.72], look: [0.08, 2.2, 0.18], mode: 'viewpoint' },
      { name: '放生池畔听叠泉', subtitle: '山泉禅境', description: '立于放生池畔静听龟山黄石叠泉注入莲池。', cam: [0.44, 2.6, 0.2], look: [-0.15, 2.6, -0.35], mode: 'viewpoint' },
    ],
  },

  // 21. 司徒庙后花园 — "清奇古怪" four ancient Han cypresses centerpiece + winding pond
  'situmiao-houhuayuan': {
    gridSize: 30,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    openSide: 'north',
    gatePlaque: '清奇古怪',
    mounds: [[0.56, -0.46, 0.28, 0.26, 0.14]],
    waters: [['e', -0.04, -0.36, 0.58, 0.26, 0.18]],
    dryPatches: [['paving', 0.0, 0.08, 0.34, 0.24]],
    structs: [
      ['hall_main', 0.0, 0.58, 180, '司徒正庙殿', '邓禹遗庙', { scale: 1.06, timber: 'vermilion' }],
      ['pavilion_square', 0.0, 0.08, 0, '乾隆御碑亭', '清奇古怪', { scale: 0.98, timber: 'vermilion' }],
      ['study', -0.58, -0.46, 45, '古柏轩', '古柏轩', { scale: 0.98 }],
      ['pavilion_hex', 0.58, -0.46, -45, '香雪赏梅亭', '香雪海', { scale: 0.96, yOff: 0.75 }],
      ['pavilion_half', -0.74, 0.28, 90, '西园听松半亭', '听松', { scale: 0.9 }],
    ],
    passages: [
      ['corridor_straight', -0.68, 0.08, 90, '西赏柏曲廊', undefined, 1.12],
      ['corridor_straight', 0.68, 0.08, -90, '东赏柏曲廊', undefined, 1.12],
      ['corridor_corner', -0.68, 0.56, 0, '庙园转折廊', undefined, 1.02],
      ['corridor_corner', 0.68, 0.56, -90, '司徒东碑廊', undefined, 1.02],
      ['bridge_arch', -0.04, -0.36, 8, '映柏曲池石桥', undefined, 1.04],
    ],
    rocks: [
      ['rock_taihu_peak', 0.42, -0.36, 1.15],
      ['rock_cave', 0.54, -0.18, 1.06],
      ['rock_scatter', -0.36, -0.22, 0.98],
    ],
    flora: [
      ['tree_pine', -0.24, 0.24, 1.38, '东汉古柏·清'],
      ['tree_pine', 0.24, 0.24, 1.38, '东汉古柏·奇'],
      ['tree_pine', -0.24, -0.06, 1.38, '东汉古柏·古'],
      ['tree_pine', 0.24, -0.06, 1.38, '东汉古柏·怪'],
      ['tree_plum', 0.68, -0.64, 1.2, '邓尉香雪白梅'],
      ['tree_plum', 0.34, -0.68, 1.16, '绿萼古梅'],
      ['tree_osmanthus', -0.68, -0.66, 1.2, '光福金桂'],
      ['tree_maple', 0.66, 0.56, 1.16],
      ['bamboo_grove', -0.38, -0.68, 1.14],
    ],
    lotus: [
      [-0.24, -0.36, 1.12],
      [0.18, -0.36, 1.12],
    ],
    ornaments: [
      ['lantern_stone', -0.16, 0.34],
      ['lantern_stone', 0.16, 0.34],
      ['stone_table', -0.46, -0.44],
    ],
    tour: [[0, 0.8], [0, 0.38], [0, 0.08], [-0.46, 0.08], [-0.04, -0.36], [-0.52, -0.42], [0.5, -0.38]],
    sightlines: [
      ['御碑亭四面观汉柏', '对景', [0.0, 2.4, 0.08], [-0.24, 3.8, -0.06], '乾隆御碑亭居中，四周“清奇古怪”四株两千年汉柏合抱成林。'],
      ['南门框清奇古怪圣院', '框景', [0.0, 1.65, 1.14], [0.0, 3.2, 0.08], '南月门框出汉柏群冠与乾隆御碑亭。'],
      ['古柏轩俯映柏曲池', '对景', [-0.58, 2.4, -0.46], [0.58, 3.2, -0.46], '古柏轩东越映柏蜿蜒曲池望向香雪梅坡。'],
    ],
    viewpoints: [
      { name: '赏柏廊窗框汉柏奇', subtitle: '奇树框景', description: '由南门框望乾隆御碑亭与“清奇古怪”四汉柏苍翠树冠。', cam: [0.0, 1.65, 1.15], look: [0.0, 3.0, 0.0], mode: 'framing' },
      { name: '古柏轩前瞻四神木', subtitle: '核心仰景', description: '立于古柏轩前池畔仰瞻四株东汉古柏与香雪梅亭。', cam: [-0.42, 2.8, -0.46], look: [0.04, 3.2, 0.05], mode: 'viewpoint' },
      { name: '香雪梅坡俯御碑池', subtitle: '梅坡揽胜', description: '登东北香雪梅坡俯览映柏池与两千年汉柏圣院。', cam: [0.74, 7.6, -0.7], look: [-0.08, 2.4, 0.1], mode: 'viewpoint' },
    ],
  },

  // 22. 榜眼府第 — 校邠庐正厅, Mudu Xiangxi canal-linked pond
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
    mounds: [[0.54, 0.34, 0.26, 0.28, 0.14]],
    waters: [
      ['r', 0.0, 0.0, 0.12, 1.0],
      ['e', 0.04, 0.28, 0.44, 0.3, 0.13],
    ],
    dryPatches: [['moss', -0.58, 0.56, 0.24, 0.22]],
    structs: [
      ['hall_main', 0.0, -0.52, 0, '校邠庐正厅', '校邠庐', { scale: 1.06, variant: 'courtyard_hall', timber: 'nanmu' }],
      ['waterside_lounge', -0.54, 0.22, 90, '荷池水榭', '荷池水榭', { scale: 0.96 }],
      ['stone_boat', -0.06, 0.62, 180, '临水船厅', '冯氏画舫', { scale: 0.98, timber: 'nanmu' }],
      ['pavilion_hex', 0.56, 0.34, -55, '听雨六角亭', '听雨亭', { scale: 0.96, yOff: 0.8 }],
    ],
    passages: [
      ['gate_moon', 0.0, -0.22, 0, '砖雕仪门', '平升三级', 0.96],
      ['wall_lattice', -0.44, -0.22, 0, '宅园隔墙', undefined, 0.94],
      ['wall_lattice', 0.44, -0.22, 0, '东壁漏窗', undefined, 0.94],
      ['bridge_zigzag', 0.04, 0.28, 12, '荷塘曲桥', undefined, 0.98],
      ['corridor_straight', 0.72, -0.02, -90, '东廊长卷', undefined, 1.02],
    ],
    rocks: [
      ['rock_yellow_hill', 0.48, 0.12, 1.18],
      ['rock_yellow_hill', 0.48, 0.54, 1.1],
      ['rock_scatter', -0.34, 0.44, 0.96],
    ],
    flora: [
      ['tree_magnolia', -0.42, -0.52, 1.16, '百年白玉兰'],
      ['tree_osmanthus', 0.44, -0.52, 1.16, '榜眼金桂'],
      ['tree_willow', -0.32, 0.66, 1.16],
      ['tree_maple', 0.68, -0.58, 1.16, '秋枫'],
      ['tree_plum', -0.66, 0.6, 1.1],
      ['bamboo_grove', 0.7, 0.64, 1.14],
    ],
    lotus: [
      [-0.14, 0.22, 1.12],
      [0.2, 0.34, 1.1],
    ],
    ornaments: [
      ['lantern_stone', -0.2, -0.36],
      ['stone_table', -0.56, 0.56],
    ],
    tour: [[0, -0.78], [0, -0.36], [0, -0.22], [-0.42, 0.22], [0.04, 0.28], [0.46, 0.34], [-0.06, 0.62]],
    sightlines: [
      ['船厅北望校邠庐与黄石亭', '对景', [-0.06, 2.2, 0.62], [0.56, 3.0, 0.34], '临水船厅隔香溪荷池仰望东北黄石峭壁与听雨六角亭。'],
      ['南门框船厅荷塘', '框景', [0.0, 1.65, 1.14], [0.04, 2.4, 0.18], '南墙圆门框收荷池曲桥、临水船厅与听雨亭。'],
      ['水榭东望黄石峭壁', '对景', [-0.54, 2.2, 0.22], [0.56, 3.0, 0.34], '荷池水榭隔曲桥望向黄石六角亭。'],
    ],
    viewpoints: [
      { name: '船厅冰窗框黄石亭', subtitle: '舟窗框景', description: '透过南月门框见临水船厅、曲桥与听雨六角亭。', cam: [0.0, 1.65, 1.15], look: [0.08, 2.4, 0.1], mode: 'framing' },
      { name: '听雨六角亭俯全园', subtitle: '山亭全景', description: '登东北黄石假山六角亭俯瞰曲池船榭与校邠庐。', cam: [0.72, 6.8, 0.56], look: [-0.15, 2.0, -0.15], mode: 'viewpoint' },
      { name: '西廊水榭赏荷影', subtitle: '贴水清景', description: '立于荷池水榭东眺黄石峭壁与百年玉兰桂树。', cam: [-0.42, 2.5, 0.22], look: [0.25, 2.2, 0.15], mode: 'viewpoint' },
    ],
  },

  // 23. 虹饮山房 — front Mudu Xiangxi imperial wharf + east garden pond & low stone bridge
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
    mounds: [[0.56, 0.18, 0.24, 0.28, 0.14]],
    waters: [
      ['r', 0.78, 0.0, 1.0, 1.0],
      ['e', 0.34, 0.08, 0.28, 0.4, 0.13],
    ],
    dryPatches: [['moss', 0.56, -0.44, 0.24, 0.24]],
    dryRects: [['paving', 0.76, 0.14, 0.92, 0.34]],
    structs: [
      ['hall_mandarin', -0.42, -0.44, 0, '溪山风月大厅', '溪山风月', { scale: 1.08, variant: 'courtyard_hall', timber: 'nanmu' }],
      ['pavilion_square', -0.42, 0.22, 180, '虹饮中轴古戏台', '虹饮山房', { scale: 1.06, timber: 'vermilion' }],
      ['pavilion_square', -0.52, 0.8, 180, '香溪乾隆御码头', '御码头', { scale: 0.96, timber: 'vermilion' }],
      ['study', 0.42, -0.52, 0, '秀野堂', '秀野园', { scale: 0.98 }],
      ['pavilion_hex', 0.6, 0.22, -60, '秀野双峰亭', '秀野亭', { scale: 0.94, yOff: 0.7 }],
    ],
    passages: [
      ['gate_moon', -0.02, -0.08, 90, '圣旨馆花门', '秀野', 0.96],
      ['wall_lattice', -0.02, -0.5, 90, '双园花墙', undefined, 0.98],
      ['wall_lattice', -0.02, 0.44, 90, '东园漏窗墙', undefined, 0.98],
      ['bridge_arch', 0.34, 0.12, 12, '秀野低拱石桥', undefined, 0.94],
      ['corridor_straight', 0.72, -0.22, -90, '秀野东廊', undefined, 1.04],
      ['corridor_straight', -0.74, -0.1, 90, '戏台西看廊', undefined, 1.06],
    ],
    rocks: [
      ['rock_cave', 0.56, 0.04, 1.15],
      ['rock_taihu_peak', 0.48, 0.44, 1.12],
      ['rock_scatter', 0.16, -0.22, 0.98],
    ],
    flora: [
      ['tree_magnolia', -0.7, 0.22, 1.22, '乾隆古广玉兰'],
      ['tree_magnolia', -0.14, 0.22, 1.18, '戏台古紫藤'],
      ['tree_osmanthus', -0.72, -0.58, 1.2, '行宫百年桂'],
      ['tree_maple', 0.68, -0.58, 1.18, '秀野银杏'],
      ['tree_plum', 0.66, 0.6, 1.14],
      ['tree_willow', -0.22, 0.68, 1.16, '香溪御堤柳'],
      ['bamboo_grove', 0.2, -0.68, 1.16],
    ],
    lotus: [
      [0.34, -0.12, 1.1],
      [0.32, 0.32, 1.1],
    ],
    ornaments: [
      ['lantern_stone', -0.42, -0.12],
      ['lantern_stone', -0.42, 0.54],
      ['stone_table', 0.22, -0.5],
    ],
    tour: [[-0.52, 0.8], [-0.42, 0.5], [-0.42, -0.18], [-0.02, -0.08], [0.34, 0.12], [0.42, -0.36], [0.56, 0.34]],
    sightlines: [
      ['溪山风月厅望古戏台', '对景', [-0.42, 2.6, -0.26], [-0.42, 2.8, 0.22], '行宫大厅正对中轴露天古戏台与香溪乾隆御码头。'],
      ['北门月洞框双园戏韵', '框景', [0.0, 1.65, -1.14], [0.0, 2.6, -0.08], '北墙月洞门框出秀野堂、古戏台与荷池石桥。'],
      ['秀野石桥望东坡假山', '对景', [0.34, 2.0, 0.12], [0.56, 2.8, 0.04], '秀野园低石桥仰望洞壑假山与秀野高亭。'],
    ],
    viewpoints: [
      { name: '正厅雕窗框古戏台', subtitle: '御览框景', description: '由北月门望入秀野园池桥与溪山风月大厅。', cam: [0.0, 1.65, -1.15], look: [0.0, 2.4, -0.05], mode: 'framing' },
      { name: '秀野园桥赏湖山', subtitle: '东园雅景', description: '步入秀野园低石拱桥欣赏湖石洞壑与秀野堂。', cam: [0.2, 2.5, 0.42], look: [0.42, 2.4, -0.25], mode: 'viewpoint' },
      { name: '戏台侧廊俯御庭', subtitle: '双园全景', description: '高视角俯览香溪御码头、古戏台与东侧秀野园。', cam: [-0.74, 8.2, 0.72], look: [0.1, 2.2, -0.1], mode: 'viewpoint' },
    ],
  },

  // 24. 瑞园 — 瑞云大厅, Taihu Xiangshan winding pool
  'rui-yuan': {
    gridSize: 30,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'rhombus',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '瑞园',
    mounds: [[0.56, -0.06, 0.26, 0.38, 0.15]],
    waters: [
      ['e', -0.06, 0.02, 0.5, 0.36, 0.18],
      ['e', 0.24, 0.24, 0.26, 0.24, 0.14],
    ],
    dryPatches: [['moss', -0.58, -0.52, 0.26, 0.22]],
    structs: [
      ['hall_mandarin', -0.1, -0.58, 0, '瑞云大厅', '瑞云堂', { scale: 1.12 }],
      ['stone_boat', -0.34, -0.18, 12, '太湖双层画舫', '瑞舫', { scale: 1.06 }],
      ['pavilion_hex', 0.58, -0.08, -75, '八角瑞亭', '祥云瑞亭', { scale: 1.02, yOff: 0.9 }],
      ['waterside_lounge', -0.58, 0.32, 65, '香山戏楼水榭', '核雕水阁', { scale: 0.98, timber: 'chestnut' }],
    ],
    passages: [
      ['corridor_straight', -0.14, 0.68, 0, '百米曲廊南段', undefined, 1.15, 'chestnut'],
      ['corridor_corner', 0.68, 0.58, -90, '东隅曲廊', undefined, 1.04, 'chestnut'],
      ['corridor_straight', -0.74, -0.16, 90, '西岸花廊', undefined, 1.08, 'chestnut'],
      ['bridge_arch', 0.22, 0.22, 32, '瑞池青石拱桥', undefined, 0.98],
      ['bridge_zigzag', -0.12, 0.16, -15, '太湖九曲石桥', undefined, 1.02],
    ],
    rocks: [
      ['rock_cave', 0.56, -0.36, 1.2],
      ['rock_taihu_peak', 0.5, 0.24, 1.18],
      ['rock_scatter', -0.36, -0.44, 1.02],
    ],
    flora: [
      ['tree_pine', 0.34, -0.64, 1.22, '古桩罗汉松'],
      ['tree_pine', -0.68, -0.6, 1.2, '香山黑松'],
      ['tree_maple', 0.7, -0.62, 1.18, '老红枫'],
      ['tree_osmanthus', -0.68, 0.64, 1.18, '光福百年桂'],
      ['tree_magnolia', 0.34, 0.66, 1.14, '玉兰银杏'],
      ['tree_plum', 0.72, 0.28, 1.12],
      ['bamboo_grove', -0.42, 0.68, 1.14],
    ],
    lotus: [
      [-0.22, 0.04, 1.18],
      [0.14, -0.08, 1.18],
    ],
    ornaments: [
      ['lantern_stone', 0.14, -0.44],
      ['stone_table', -0.56, -0.48],
    ],
    tour: [[0, 0.82], [-0.14, 0.52], [-0.12, 0.16], [-0.34, -0.18], [-0.1, -0.42], [0.22, 0.22], [0.5, 0.08]],
    sightlines: [
      ['瑞云大厅望太湖双舫', '对景', [-0.1, 2.4, -0.42], [0.58, 3.2, -0.08], '瑞云大厅隔曲折碧池与画舫远眺东山八角瑞亭。'],
      ['百米廊月洞框画舫', '框景', [0.0, 1.65, 1.14], [-0.22, 2.6, -0.22], '南月门框出九曲石桥、双层画舫与瑞云大厅。'],
      ['八角瑞亭俯香山碧池', '借景', [0.58, 3.8, -0.08], [-0.34, 2.4, -0.18], '东山高亭俯瞰双层画舫、曲池与百米长廊。'],
    ],
    viewpoints: [
      { name: '百米曲廊窗框画舫', subtitle: '长廊框景', description: '由南月门望向中心碧湖、双层画舫与瑞云大厅。', cam: [0.0, 1.65, 1.15], look: [-0.1, 2.4, -0.2], mode: 'framing' },
      { name: '画舫二层揽碧湖', subtitle: '水上俯仰', description: '自画舫畔望向东山太湖石洞壑与八角瑞亭。', cam: [-0.24, 3.0, 0.38], look: [0.45, 2.6, -0.08], mode: 'viewpoint' },
      { name: '八角瑞亭瞰全景', subtitle: '高亭揽胜', description: '登八角瑞亭高览舟山瑞园1.9万平米湖山画卷。', cam: [0.76, 8.2, -0.66], look: [-0.14, 2.0, 0.15], mode: 'viewpoint' },
    ],
  },

  // 25. 小筑春深 — 春深堂, open Taihu-linked lake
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
    mounds: [[-0.56, 0.04, 0.28, 0.36, 0.16]],
    waters: [
      ['r', 0.82, 0.0, 1.0, 1.0],
      ['e', 0.0, 0.24, 0.62, 0.42, 0.13],
    ],
    dryPatches: [
      ['paving', 0.56, -0.52, 0.26, 0.24],
      ['paving', -0.06, -0.54, 0.34, 0.18],
    ],
    structs: [
      ['hall_main', -0.08, -0.54, 0, '春深堂', '春深堂', { scale: 1.1 }],
      ['tower', -0.58, 0.02, 75, '浮翠阁', '浮翠阁', { scale: 1.06, yOff: 0.85 }],
      ['study', 0.58, -0.54, 0, '春深小院书斋', '园中精院', { scale: 0.94 }],
      ['waterside_lounge', 0.56, 0.18, -90, '听泉水榭', '听泉水榭', { scale: 0.98 }],
    ],
    passages: [
      ['corridor_water', 0.58, 0.5, -90, '枕水长廊', undefined, 1.06],
      ['bridge_zigzag', 0.0, 0.26, 15, '春深九曲桥', undefined, 1.04],
      ['gate_moon', 0.34, -0.34, 90, '春深小院月门', '春深', 0.96],
      ['wall_lattice', 0.34, -0.64, 90, '精院隔墙', undefined, 0.94],
      ['corridor_corner', -0.68, -0.62, 90, '西北赏梅廊', undefined, 1.0],
    ],
    rocks: [
      ['rock_cave', -0.54, -0.26, 1.2, undefined, '西山叠瀑太湖石'],
      ['rock_taihu_peak', 0.48, -0.26, 1.08, undefined, '春深小院孤峰'],
      ['rock_scatter', -0.36, 0.38, 1.02],
    ],
    flora: [
      ['tree_plum', 0.68, -0.32, 1.16, '垂丝海棠'],
      ['tree_plum', -0.68, 0.54, 1.16, '碧桃古梅'],
      ['tree_maple', -0.7, -0.38, 1.2, '西山红枫'],
      ['tree_pine', -0.34, -0.68, 1.2, '古桩罗汉松'],
      ['tree_willow', 0.34, 0.62, 1.18],
      ['tree_osmanthus', 0.72, -0.66, 1.14],
      ['bamboo_grove', 0.18, -0.68, 1.14],
    ],
    lotus: [
      [-0.22, 0.12, 1.2],
      [0.24, 0.14, 1.2],
      [0.02, 0.54, 1.18],
    ],
    ornaments: [
      ['lantern_stone', -0.26, -0.38],
      ['stone_table', 0.58, -0.4],
    ],
    tour: [[0, -0.78], [-0.08, -0.38], [0.34, -0.34], [0.56, 0.18], [0.0, 0.26], [-0.42, 0.02]],
    sightlines: [
      ['春深堂南眺太湖湖面', '借景', [-0.08, 2.4, -0.38], [0.0, 2.2, 0.66], '春深主堂南越曲桥明湖直收园外浩渺太湖烟波。'],
      ['北门月洞框春深湖山', '框景', [0.0, 1.65, -1.14], [-0.08, 2.4, 0.18], '北月门框出春深堂与碧湖浮翠阁。'],
      ['枕水长廊西望浮翠阁', '对景', [0.56, 2.2, 0.18], [-0.58, 4.2, 0.02], '东岸听泉水榭隔湖望向西山叠瀑与浮翠重阁。'],
    ],
    viewpoints: [
      { name: '春深小院月洞框瀑', subtitle: '园中框景', description: '透过北月门望入春深堂、曲桥与浮翠阁叠石。', cam: [0.0, 1.65, -1.15], look: [-0.06, 2.4, 0.1], mode: 'framing' },
      { name: '枕水长廊望浮翠阁', subtitle: '湖镜主景', description: '立于东岸听泉水榭西眺浮翠阁与西山叠瀑。', cam: [0.46, 2.6, 0.36], look: [-0.45, 3.0, 0.0], mode: 'viewpoint' },
      { name: '浮翠阁巅览太湖春', subtitle: '登高借湖', description: '登浮翠阁高览1.8万平米太湖苏州园与浩渺湖面。', cam: [-0.74, 8.2, -0.66], look: [0.1, 2.0, 0.2], mode: 'viewpoint' },
    ],
  },

  // 26. 灵岩山寺花园 — hilltop 多宝佛塔 pagoda + granite basin 玩花池
  'lingyanshansi-huayuan': {
    gridSize: 28,
    baseCell: 'moss',
    timber: 'vermilion',
    lattice: 'swastika',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '灵岩山寺',
    mounds: [
      [0.0, -0.48, 0.64, 0.32, 0.16],
      [0.54, 0.24, 0.28, 0.28, 0.14],
    ],
    waters: [['r', 0.36, 0.56, 0.62, 0.82]],
    dryPatches: [
      ['paving', -0.44, 0.2, 0.34, 0.34],
      ['paving', 0.0, -0.48, 0.28, 0.18],
    ],
    structs: [
      ['tower', -0.14, -0.54, 0, '多宝佛塔', '多宝佛塔', { scale: 1.22, variant: 'pagoda', yOff: 1.0 }],
      ['hall_main', -0.48, 0.24, 90, '大雄宝殿', '灵岩山寺', { scale: 1.08 }],
      ['pavilion_hex', 0.6, 0.44, -125, '望湖禅亭', '望湖亭', { scale: 0.98, yOff: 0.85 }],
      ['study', 0.54, -0.46, -35, '馆娃古迹轩', '玩花遗韵', { scale: 0.94, timber: 'chestnut', yOff: 0.65 }],
    ],
    passages: [
      ['corridor_straight', 0.16, 0.66, 0, '东园禅花廊', undefined, 1.08, 'chestnut'],
      ['corridor_corner', -0.7, -0.54, 90, '塔院北廊', undefined, 0.98],
      ['stepping_stones', 0.34, 0.04, 15, '玩花池石步', undefined, 0.9],
      ['gate_moon', -0.06, 0.24, 90, '禅园月洞门', '玩花池', 0.96],
    ],
    rocks: [
      ['rock_yellow_hill', 0.32, -0.26, 1.24, undefined, '灵芝献花岩'],
      ['rock_yellow_hill', 0.66, 0.02, 1.18],
      ['rock_scatter', 0.18, 0.24, 1.06, undefined, '玩花池奇岩'],
    ],
    flora: [
      ['tree_pine', -0.44, -0.62, 1.26, '悬崖古黑松'],
      ['tree_pine', 0.26, -0.66, 1.24, '罗汉古松'],
      ['tree_magnolia', 0.56, -0.2, 1.14, '玩花池古紫藤'],
      ['tree_maple', -0.7, 0.6, 1.2, '大殿百年银杏'],
      ['tree_osmanthus', -0.24, 0.64, 1.16],
      ['tree_plum', 0.68, 0.66, 1.12],
      ['bamboo_grove', -0.72, -0.14, 1.14],
    ],
    lotus: [
      [0.34, 0.14, 1.0],
      [0.44, -0.06, 0.98],
    ],
    ornaments: [
      ['lantern_stone', -0.22, 0.24],
      ['stone_table', 0.52, 0.24, '吴王井古石'],
    ],
    tour: [[-0.48, 0.78], [-0.48, 0.44], [-0.06, 0.24], [0.34, 0.04], [0.58, 0.36], [-0.14, -0.34]],
    sightlines: [
      ['玩花池北仰多宝宋塔', '对景', [0.34, 2.2, 0.04], [-0.14, 7.2, -0.54], '春秋玩花岩池倒映灵岩绝顶南宋七级多宝佛塔。'],
      ['禅园月洞框玩花池', '框景', [-0.24, 1.65, 0.24], [0.42, 2.6, 0.04], '穿月洞莲门框入玩花岩池、古紫藤与献花奇岩。'],
      ['望湖禅亭俯太湖木渎', '借景', [0.6, 4.4, 0.44], [-0.48, 2.8, 0.24], '山巅东崖望湖亭俯瞰黄墙宝殿与山外太湖烟波。'],
    ],
    viewpoints: [
      { name: '禅廊莲窗框宋塔', subtitle: '古塔框景', description: '自南门框望大雄宝殿、玩花岩池与山巅多宝佛塔。', cam: [0.0, 1.65, 1.14], look: [-0.05, 4.2, -0.35], mode: 'framing' },
      { name: '玩花池畔寻吴越', subtitle: '古迹岩景', description: '立于玩花岩池畔回望多宝佛塔与崖松奇岩。', cam: [0.52, 2.6, -0.16], look: [-0.15, 4.2, -0.35], mode: 'viewpoint' },
      { name: '绝顶望湖亭瞰吴中', subtitle: '绝顶大观', description: '高处俯瞰灵岩绝顶玩花池、佛塔与山麓禅园。', cam: [0.74, 8.6, 0.68], look: [-0.12, 2.4, -0.15], mode: 'viewpoint' },
    ],
  },

  // 27. 乡畦小筑 — 乡畦书屋, mountain spring creek into small lotus pond
  'xiangqi-xiaozhu': {
    gridSize: 22,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '乡畦小筑',
    mounds: [[-0.52, 0.42, 0.28, 0.26, 0.14]],
    waters: [
      ['c', [[-0.64, -0.24], [-0.22, -0.02], [0.24, 0.16]], 0.1],
      ['e', 0.36, 0.22, 0.32, 0.28, 0.12],
    ],
    dryPatches: [['ground', 0.5, -0.44, 0.26, 0.24]],
    structs: [
      ['study', -0.08, -0.54, 0, '乡畦书屋', '乡畦书屋', { scale: 1.0 }],
      ['pavilion_square', -0.52, 0.42, 40, '见山野亭', '悠然见山', { scale: 0.94, yOff: 0.7 }],
      ['pavilion_half', 0.72, -0.44, -90, '东篱半亭', '东篱', { scale: 0.88 }],
    ],
    passages: [
      ['corridor_straight', 0.66, -0.18, -90, '紫藤瓜架廊', undefined, 0.94],
      ['corridor_corner', -0.68, -0.56, 90, '柴扉竹篱廊', undefined, 0.9],
      ['stepping_stones', -0.1, 0.04, 20, '黄石清溪步石', undefined, 0.86],
      ['bridge_arch', 0.26, 0.18, 18, '莲池小石桥', undefined, 0.86],
    ],
    rocks: [
      ['rock_yellow_hill', -0.54, 0.12, 1.08],
      ['rock_scatter', -0.24, -0.18, 0.92, undefined, '溪畔黄石'],
      ['rock_taihu_peak', 0.46, 0.56, 0.94],
    ],
    flora: [
      ['tree_maple', -0.62, -0.58, 1.12, '天平红枫'],
      ['tree_osmanthus', 0.48, -0.48, 1.1, '吴中金桂'],
      ['tree_plum', 0.64, 0.56, 1.08, '老梅'],
      ['tree_magnolia', 0.56, -0.04, 1.06, '紫藤花架'],
      ['bamboo_grove', -0.7, 0.64, 1.1],
      ['tree_pine', 0.18, -0.68, 1.1],
    ],
    lotus: [
      [0.36, 0.22, 0.95],
      [0.44, 0.34, 0.88],
    ],
    ornaments: [
      ['lantern_stone', 0.12, -0.34],
      ['stone_table', 0.5, -0.38, '乡畦石桌'],
    ],
    tour: [[0, 0.76], [0.26, 0.18], [-0.1, 0.04], [-0.46, 0.36], [-0.08, -0.36], [0.48, -0.28]],
    sightlines: [
      ['乡畦书屋望见山野亭', '对景', [-0.08, 2.0, -0.38], [-0.52, 2.8, 0.42], '乡畦书屋隔黄石清溪斜望西南见山野亭。'],
      ['南门框田园溪石', '框景', [0.0, 1.65, 1.14], [0.0, 2.0, -0.3], '南门月洞框出乡畦花圃、黄石小溪与乡畦书屋。'],
      ['见山野亭眺灵岩方向', '借景', [-0.52, 3.0, 0.42], [0.48, 2.2, -0.48], '登见山野亭东望紫藤花畦与乡畦书屋。'],
    ],
    viewpoints: [
      { name: '书屋素窗框灵岩塔', subtitle: '山野框景', description: '由南月门框览黄石清溪、莲池与乡畦书屋。', cam: [0.0, 1.65, 1.15], look: [-0.05, 2.0, -0.25], mode: 'framing' },
      { name: '见山野亭俯黄石溪', subtitle: '郊野闲眺', description: '自见山野亭东望黄石清溪、莲池与紫藤花架。', cam: [-0.38, 3.0, 0.52], look: [0.22, 1.8, -0.18], mode: 'viewpoint' },
      { name: '紫藤花廊看田园', subtitle: '全园田韵', description: '高角俯瞰天平灵岩麓乡畦小筑田园水石。', cam: [0.7, 6.2, -0.66], look: [-0.1, 1.8, 0.12], mode: 'viewpoint' },
    ],
  },

  // 28. 道勤小筑 — 道勤堂, Biluo tea-house & curved pond
  'daoqin-xiaozhu': {
    gridSize: 22,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    openSide: 'north',
    gatePlaque: '道勤小筑',
    mounds: [[0.0, -0.58, 0.56, 0.22, 0.14]],
    waters: [['e', 0.12, -0.02, 0.36, 0.28, 0.14]],
    dryPatches: [['moss', -0.48, -0.46, 0.28, 0.24]],
    structs: [
      ['hall_main', 0.0, 0.56, 180, '道勤堂', '道勤小筑', { scale: 0.98, variant: 'courtyard_hall' }],
      ['study', -0.52, -0.04, 90, '碧螺茶轩', '碧螺茶轩', { scale: 0.94 }],
      ['pavilion_hex', 0.44, -0.56, -35, '莫厘六角亭', '勤园', { scale: 0.92, yOff: 0.78 }],
    ],
    passages: [
      ['corridor_straight', -0.7, -0.34, 90, '杨湾花廊', undefined, 0.94],
      ['corridor_corner', 0.68, 0.34, -90, '东壁曲廊', undefined, 0.92],
      ['bridge_arch', 0.14, -0.02, 18, '勤园曲池石桥', undefined, 0.88],
      ['gate_moon', -0.26, 0.28, 0, '勤园内月门', '勤园', 0.9],
    ],
    rocks: [
      ['rock_taihu_peak', 0.54, -0.18, 1.1],
      ['rock_cave', -0.22, -0.56, 1.02],
      ['rock_scatter', 0.22, 0.26, 0.9],
    ],
    flora: [
      ['tree_osmanthus', -0.52, -0.56, 1.14, '洞庭白沙枇杷桂'],
      ['tree_osmanthus', 0.62, 0.56, 1.12, '东山红橘'],
      ['tree_maple', -0.56, 0.56, 1.12, '古银杏'],
      ['tree_plum', 0.66, -0.58, 1.08, '杨湾红梅'],
      ['bamboo_grove', -0.68, 0.26, 1.1, '碧螺茶竹'],
      ['tree_pine', 0.04, -0.72, 1.1],
    ],
    lotus: [
      [-0.04, -0.04, 0.95],
      [0.26, 0.04, 0.92],
    ],
    ornaments: [
      ['lantern_stone', -0.2, 0.44],
      ['stone_table', -0.38, -0.44, '碧螺茶石桌'],
    ],
    tour: [[0, 0.76], [-0.26, 0.28], [-0.46, -0.04], [0.14, -0.02], [0.44, -0.38], [0.56, 0.2]],
    sightlines: [
      ['碧螺茶轩东望曲池石峰', '对景', [-0.4, 2.0, -0.04], [0.54, 2.4, -0.18], '碧螺茶轩品茗东望曲池石桥与莫厘山麓太湖石峰。'],
      ['南门月洞框勤园茶坡', '框景', [0.0, 1.65, 1.14], [0.1, 2.4, -0.4], '南入月洞框出碧螺茶轩、曲池与莫厘六角亭。'],
      ['莫厘亭南望道勤全宅', '借景', [0.44, 3.4, -0.56], [0.0, 2.2, 0.56], '莫厘山坡六角亭俯瞰东山果坡与道勤正堂。'],
    ],
    viewpoints: [
      { name: '茶轩花窗框莫厘峰', subtitle: '山居框景', description: '透过南门月洞望入碧螺茶轩、曲池与莫厘六角亭。', cam: [0.0, 1.65, 1.15], look: [0.0, 2.2, -0.3], mode: 'framing' },
      { name: '莫厘六角亭俯勤园', subtitle: '坡亭雅览', description: '立于北坡莫厘六角亭俯瞰曲池、茶轩与东山果木。', cam: [0.64, 5.2, -0.66], look: [-0.15, 2.0, 0.18], mode: 'viewpoint' },
      { name: '曲廊月洞赏池石', subtitle: '幽廊移步', description: '自道勤堂前北眺碧池石桥与太湖峰峦。', cam: [-0.24, 2.4, 0.34], look: [0.22, 2.2, -0.25], mode: 'viewpoint' },
    ],
  },

  // 29. 醉石山庄 — 醉石堂, natural mountain spring 潭 with yellow-stone banks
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
      [-0.54, -0.52, 0.34, 0.28, 0.16],
      [0.52, -0.36, 0.26, 0.28, 0.14],
    ],
    waters: [
      ['e', 0.08, 0.34, 0.44, 0.28, 0.16],
      ['c', [[-0.42, -0.36], [-0.14, 0.04], [0.08, 0.28]], 0.08],
    ],
    dryPatches: [['paving', 0.0, -0.24, 0.28, 0.2]],
    structs: [
      ['hall_main', 0.04, -0.34, 0, '醉石堂', '太湖云根', { scale: 1.06 }],
      ['tower', -0.58, -0.52, 38, '望湖阁', '望湖阁', { scale: 1.04, yOff: 0.9 }],
      ['pavilion_hex', 0.56, 0.12, -65, '卧云亭', '卧云亭', { scale: 0.96, yOff: 0.55 }],
      ['study', -0.56, 0.38, 85, '云根赏石轩', '赏石清供', { scale: 0.94 }],
    ],
    passages: [
      ['corridor_straight', -0.44, -0.42, 42, '望湖爬山廊', undefined, 1.04],
      ['corridor_corner', 0.68, -0.58, 180, '东谷折廊', undefined, 0.98],
      ['bridge_arch', 0.08, 0.34, 15, '听泉石桥', undefined, 0.96],
      ['stepping_stones', -0.14, 0.04, 30, '山涧汀步', undefined, 0.88],
    ],
    rocks: [
      ['rock_taihu_peak', -0.24, 0.24, 1.32, undefined, '醉石云根巨峰'],
      ['rock_taihu_peak', 0.36, -0.02, 1.24, undefined, '太湖峰林·东'],
      ['rock_yellow_hill', 0.54, 0.42, 1.2, undefined, '山潭黄石崖'],
      ['rock_cave', -0.52, -0.14, 1.15],
    ],
    flora: [
      ['tree_pine', -0.68, -0.68, 1.26, '崖顶黑松'],
      ['tree_maple', 0.68, -0.48, 1.2, '谷坡红枫'],
      ['tree_osmanthus', 0.58, -0.68, 1.18, '东山丹桂'],
      ['tree_plum', -0.68, 0.66, 1.14, '野谷红梅'],
      ['bamboo_grove', -0.34, -0.68, 1.16],
      ['tree_willow', 0.34, 0.62, 1.14],
    ],
    lotus: [
      [-0.08, 0.36, 1.06],
      [0.24, 0.36, 1.04],
    ],
    ornaments: [
      ['lantern_stone', -0.14, -0.16],
      ['stone_table', 0.32, -0.46],
    ],
    tour: [[0.04, -0.74], [0.04, -0.24], [-0.14, 0.04], [0.08, 0.34], [0.56, 0.12], [-0.52, 0.32], [-0.54, -0.44]],
    sightlines: [
      ['醉石堂南望峰林碧潭', '对景', [0.04, 2.2, -0.22], [-0.24, 3.2, 0.24], '醉石堂前敞月台直对谷中太湖峰林与黄石山潭。'],
      ['北门框醉石峰林', '框景', [0.0, 1.65, -1.14], [0.04, 2.6, 0.18], '北月门框出醉石堂、太湖峰林与山涧碧潭。'],
      ['望湖高阁吞太湖万顷', '借景', [-0.58, 5.2, -0.52], [0.56, 2.6, 0.12], '西北高阁俯瞰山谷奇石峰林与远方太湖烟波。'],
    ],
    viewpoints: [
      { name: '醉石堂窗框峰林潭', subtitle: '赏石框景', description: '自北墙月洞望入醉石堂与谷中太湖峰林碧潭。', cam: [0.0, 1.65, -1.15], look: [0.02, 2.4, 0.15], mode: 'framing' },
      { name: '望湖高阁吞太湖', subtitle: '登巅旷览', description: '登西北望湖阁高处俯瞰峰林、山潭与东山谷地。', cam: [-0.74, 8.2, -0.72], look: [0.12, 2.0, 0.2], mode: 'viewpoint' },
      { name: '卧云亭畔听涧泉', subtitle: '峡谷清赏', description: '立于东岸卧云亭西眺峰林与山涧清流。', cam: [0.56, 3.0, 0.28], look: [-0.2, 2.4, 0.05], mode: 'viewpoint' },
    ],
  },

  // 30. 后乐园 — 后乐堂, Yangchenghu-linked lake & bluestone wharf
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
    mounds: [[-0.56, -0.14, 0.28, 0.36, 0.15]],
    waters: [
      ['r', 0.0, 0.84, 1.0, 1.0],
      ['e', 0.06, 0.02, 0.56, 0.38, 0.13],
    ],
    dryPatches: [['moss', 0.52, -0.52, 0.26, 0.22]],
    dryRects: [['paving', 0.44, 0.72, 0.58, 0.9]],
    structs: [
      ['hall_mandarin', -0.06, -0.56, 0, '后乐堂', '后乐园', { scale: 1.12, timber: 'nanmu' }],
      ['tower', -0.58, -0.14, 75, '清风高阁', '清风阁', { scale: 1.06, yOff: 0.9 }],
      ['stone_boat', 0.44, 0.04, -90, '阳澄画舫水阁', '阳澄画舫', { scale: 1.04, timber: 'nanmu' }],
      ['waterside_lounge', 0.64, -0.06, -90, '青石水埠榭', '凤阳水埠', { scale: 0.96 }],
      ['pavilion_hex', 0.52, -0.54, -35, '范公怀贤亭', '先忧后乐', { scale: 0.94 }],
    ],
    passages: [
      ['bridge_zigzag', 0.02, 0.04, 10, '九曲石桥', undefined, 1.08],
      ['corridor_straight', 0.0, 0.68, 0, '南岸漏窗百米廊', undefined, 1.16],
      ['corridor_corner', -0.7, 0.58, 0, '西南转廊', undefined, 1.0],
      ['corridor_straight', -0.72, -0.54, 90, '北院廊', undefined, 1.0],
    ],
    rocks: [
      ['rock_cave', -0.52, 0.18, 1.18],
      ['rock_taihu_peak', -0.48, -0.44, 1.16],
      ['rock_scatter', 0.24, -0.34, 1.02],
    ],
    flora: [
      ['tree_willow', 0.34, 0.56, 1.2, '阳澄堤垂柳'],
      ['tree_maple', -0.68, -0.66, 1.2, '西坡红枫'],
      ['tree_pine', -0.38, -0.68, 1.22, '古黑松'],
      ['tree_osmanthus', 0.66, -0.64, 1.18, '百年丹桂'],
      ['tree_magnolia', -0.34, 0.66, 1.14, '古银杏'],
      ['bamboo_grove', -0.74, 0.28, 1.14],
    ],
    lotus: [
      [-0.22, -0.14, 1.2],
      [0.24, 0.18, 1.2],
      [-0.14, 0.24, 1.12],
    ],
    ornaments: [
      ['lantern_stone', 0.14, -0.4],
      ['lantern_stone', -0.22, -0.4],
      ['stone_table', 0.42, -0.48],
    ],
    tour: [[0, 0.82], [-0.08, 0.54], [0.02, 0.04], [0.44, 0.04], [0.64, -0.06], [-0.06, -0.4], [-0.52, -0.14]],
    sightlines: [
      ['后乐堂南望九曲碧湖', '对景', [-0.06, 2.4, -0.4], [0.02, 2.2, 0.04], '后乐大厅隔七千平米明镜大湖直对九曲石桥与南廊。'],
      ['南门月洞框九曲后乐', '框景', [0.0, 1.65, 1.14], [-0.04, 2.6, -0.45], '南墙月洞框收九曲荷湖与后乐堂重檐。'],
      ['清风高阁东借阳澄湖', '借景', [-0.58, 4.8, -0.14], [0.64, 2.4, -0.06], '登清风高阁东望画舫、青石水埠与阳澄湖烟波。'],
    ],
    viewpoints: [
      { name: '南廊海棠窗框九曲', subtitle: '长廊框景', description: '自南门框望九曲荷湖与后乐正堂。', cam: [0.0, 1.65, 1.15], look: [-0.04, 2.4, -0.35], mode: 'framing' },
      { name: '清风高阁俯阳澄园', subtitle: '高阁全景', description: '登西山清风高阁俯览大湖九曲桥、画舫与水埠。', cam: [-0.74, 8.2, -0.68], look: [0.12, 2.0, 0.15], mode: 'viewpoint' },
      { name: '临水画舫赏西山峰', subtitle: '水上对景', description: '立于东岸画舫畔西眺太湖假山与清风高阁。', cam: [0.48, 2.6, 0.32], look: [-0.45, 2.8, -0.15], mode: 'viewpoint' },
    ],
  },

  // --------------------------------------------------------------------------
  // BATCH 4 (17 Gardens)
  // --------------------------------------------------------------------------

  // 31. 端本园 — 端本花厅, Lili micro square-curved pond
  'duanben-yuan': {
    gridSize: 18,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    gatePlaque: '端本园',
    mounds: [[0.56, -0.06, 0.2, 0.24, 0.08]],
    waters: [
      ['r', 0.32, 0.34, 0.62, 0.66],
      ['e', 0.02, 0.0, 0.26, 0.22, 0.1],
    ],
    dryPatches: [['moss', -0.48, 0.44, 0.22, 0.2]],
    structs: [
      ['study', -0.04, -0.56, 0, '端本花厅', '端本园', { scale: 0.92 }],
      ['pavilion_half', 0.72, 0.02, -90, '映石半亭', '清源轩', { scale: 0.86 }],
    ],
    passages: [
      ['corridor_straight', -0.72, -0.06, 90, '大观漏窗短廊', undefined, 0.9],
      ['stepping_stones', 0.02, 0.02, 12, '清源小池步石', undefined, 0.82],
    ],
    rocks: [
      ['rock_taihu_peak', 0.48, -0.26, 1.02, undefined, '壁山主峰'],
      ['rock_scatter', 0.46, 0.3, 0.88, undefined, '贴壁湖石'],
      ['rock_yellow_hill', -0.48, -0.48, 0.86],
    ],
    flora: [
      ['bamboo_grove', -0.5, 0.44, 1.02, '凤尾竹'],
      ['tree_plum', 0.56, -0.58, 1.0, '百年老蜡梅'],
      ['tree_osmanthus', -0.56, -0.6, 1.02, '古桂花'],
      ['tree_maple', 0.54, 0.56, 1.0],
      ['tree_pine', -0.68, 0.58, 0.98],
    ],
    lotus: [[0.02, -0.04, 0.84]],
    ornaments: [
      ['lantern_stone', -0.24, 0.42],
      ['stone_table', -0.44, -0.34],
    ],
    tour: [[0, 0.72], [-0.46, 0.32], [-0.52, -0.14], [0.02, 0.02], [0.46, 0.04], [-0.04, -0.36]],
    sightlines: [
      ['端本花厅南望壁山半亭', '对景', [-0.04, 2.0, -0.4], [0.72, 2.2, 0.02], '端本花厅南瞰方曲清池与东壁映石半亭。'],
      ['暗弄月洞初启框清池', '框景', [0.0, 1.65, 1.14], [0.0, 2.1, -0.35], '穿过黎里大观弄推门而入，方曲清池与端本花厅豁然框现。'],
      ['短廊漏窗窥东壁湖峰', '漏景', [-0.72, 1.9, -0.06], [0.48, 2.2, -0.26], '西侧漏窗短廊透望东壁太湖贴壁峰峦。'],
    ],
    viewpoints: [
      { name: '园门初启框清池', subtitle: '抑扬框景', description: '穿大观弄入月洞，框出方曲清池、贴壁湖石与端本花厅。', cam: [0.0, 1.65, 1.15], look: [0.02, 2.0, -0.3], mode: 'framing' },
      { name: '花厅长窗俯袖珍园', subtitle: '微园全览', description: '自端本花厅前廊俯赏390平米水石半亭精绝布局。', cam: [-0.22, 2.3, -0.34], look: [0.15, 1.8, 0.16], mode: 'viewpoint' },
      { name: '映石半亭贴波赏峰', subtitle: '幽隅清趣', description: '高视角俯瞰黎里袖珍端本园玲珑天地。', cam: [-0.72, 5.2, 0.7], look: [0.1, 1.8, -0.1], mode: 'viewpoint' },
    ],
  },

  // 32. 南社通讯处旧址 — 赐福堂正厅 courtyard_hall + brick gate + rear lotus pool
  'nanshe-jiuzhi': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'rhombus',
    rockery: '太湖石',
    gatePlaque: '赐福堂',
    mounds: [[0.54, -0.52, 0.24, 0.2, 0.12]],
    waters: [['e', 0.04, -0.36, 0.38, 0.22, 0.12]],
    dryPatches: [['moss', -0.56, -0.52, 0.24, 0.22]],
    structs: [
      ['hall_main', 0.0, 0.56, 180, '赐福堂正厅', '赐福堂', { scale: 1.02, variant: 'courtyard_hall', timber: 'nanmu' }],
      ['tower', 0.0, 0.08, 180, '磨剑室', '磨剑室', { scale: 0.96, variant: 'courtyard_hall' }],
      ['pavilion_square', -0.54, -0.46, 35, '黎川赏梅亭', '南社诗亭', { scale: 0.9 }],
    ],
    passages: [
      ['gate_moon', 0.0, 0.34, 0, '乾隆砖雕仪门', '南社旧址', 0.94],
      ['gate_begonia', 0.0, -0.14, 0, '磨剑后园花门', '柳亚子故居', 0.92],
      ['corridor_straight', 0.72, -0.26, -90, '东壁诗碑廊', undefined, 0.98],
      ['corridor_straight', -0.72, -0.26, 90, '西院短廊', undefined, 0.96],
      ['bridge_arch', 0.04, -0.36, 10, '荷池青石小桥', undefined, 0.88],
    ],
    rocks: [
      ['rock_taihu_peak', 0.5, -0.48, 1.14, undefined, '磨剑太湖石峰'],
      ['rock_scatter', -0.34, -0.3, 0.92],
      ['rock_yellow_hill', 0.52, -0.2, 0.96],
    ],
    flora: [
      ['tree_maple', -0.58, -0.6, 1.16, '百年古银杏'],
      ['tree_plum', 0.64, -0.62, 1.12, '南社红梅'],
      ['tree_osmanthus', -0.54, 0.56, 1.12, '赐福古桂'],
      ['bamboo_grove', 0.68, 0.14, 1.1],
      ['tree_magnolia', 0.52, 0.56, 1.1, '西府海棠'],
      ['tree_pine', -0.26, -0.68, 1.1],
    ],
    lotus: [
      [-0.12, -0.36, 0.98],
      [0.2, -0.36, 0.96],
    ],
    ornaments: [
      ['lantern_stone', -0.22, 0.42],
      ['lantern_stone', 0.22, 0.42],
      ['stone_table', -0.46, -0.54],
    ],
    tour: [[0, 0.8], [0, 0.34], [0, -0.14], [0.04, -0.36], [-0.46, -0.46], [0.46, -0.42]],
    sightlines: [
      ['磨剑花门框后园荷池', '框景', [0.0, 1.65, -0.02], [0.24, 2.4, -0.48], '穿过磨剑室后园花门，荷池小桥与磨剑石峰静雅呈露。'],
      ['赐福堂轴线贯磨剑室', '对景', [0.0, 2.2, 0.4], [0.0, 3.2, 0.08], '中轴仰望砖雕仪门与磨剑室重檐。'],
      ['赏梅亭东望磨剑石峰', '对景', [-0.54, 2.4, -0.46], [0.5, 2.6, -0.48], '后园赏梅亭隔荷池望向如剑耸立的太湖石峰。'],
    ],
    viewpoints: [
      { name: '磨剑书窗框后园石', subtitle: '书斋框景', description: '透过南门与砖雕仪门轴线望见赐福堂、磨剑室与后园。', cam: [0.0, 1.65, 1.14], look: [0.0, 2.4, -0.2], mode: 'framing' },
      { name: '赐福堂前瞻砖门楼', subtitle: '明清仪景', description: '自后园东畔回望磨剑室、荷池与赏梅亭。', cam: [0.48, 2.6, -0.26], look: [-0.15, 2.4, -0.25], mode: 'viewpoint' },
      { name: '后园荷亭仰书楼', subtitle: '全宅全景', description: '高处俯瞰赐福堂、磨剑室与后园荷池完整轴线。', cam: [-0.74, 7.2, -0.7], look: [0.05, 2.0, 0.1], mode: 'viewpoint' },
    ],
  },

  // 33. 尚志堂吴宅 — 尚志堂主厅 courtyard_hall + rear viewing pool
  'shangzhitang-wuzhai': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'begonia',
    rockery: '太湖石',
    gatePlaque: '尚志堂',
    mounds: [[0.56, -0.48, 0.24, 0.22, 0.14]],
    waters: [['e', 0.36, -0.02, 0.3, 0.36, 0.13]],
    dryPatches: [['moss', 0.44, -0.52, 0.26, 0.22]],
    structs: [
      ['hall_mandarin', -0.44, 0.04, 180, '尚志堂主厅', '尚志堂', { scale: 1.06, variant: 'courtyard_hall' }],
      ['hall_main', -0.44, 0.56, 180, '吴宅仪门厅', '乾隆砖雕', { scale: 0.98, variant: 'courtyard_hall', timber: 'chestnut' }],
      ['study', 0.38, -0.56, 0, '巧艺鸳鸯花厅', '巧夺天工', { scale: 0.96, timber: 'chestnut' }],
      ['pavilion_half', 0.72, 0.02, -90, '映池半亭', '苏工遗韵', { scale: 0.88, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_begonia', -0.02, 0.08, 90, '宅园海棠门', '巧夺天工', 0.96],
      ['wall_lattice', -0.02, -0.42, 90, '东园漏窗墙', undefined, 0.96],
      ['wall_lattice', -0.02, 0.56, 90, '南院隔墙', undefined, 0.96],
      ['corridor_corner', 0.68, 0.58, -90, '后园观石廊', undefined, 0.96, 'chestnut'],
      ['bridge_arch', 0.36, 0.0, 12, '后园石桥', undefined, 0.9, 'chestnut'],
    ],
    rocks: [
      ['rock_taihu_peak', 0.56, -0.36, 1.14],
      ['rock_yellow_hill', 0.18, 0.44, 1.04],
      ['rock_scatter', 0.58, 0.32, 0.96],
    ],
    flora: [
      ['tree_maple', -0.7, -0.56, 1.18, '吴宅古银杏'],
      ['tree_magnolia', 0.14, -0.64, 1.14, '白玉兰'],
      ['tree_osmanthus', -0.7, 0.36, 1.16, '百年丹桂'],
      ['tree_plum', 0.68, -0.64, 1.1],
      ['bamboo_grove', 0.2, 0.68, 1.12],
      ['tree_pine', -0.22, -0.66, 1.14],
    ],
    lotus: [
      [0.32, -0.14, 1.02],
      [0.42, 0.16, 1.02],
    ],
    ornaments: [
      ['lantern_stone', -0.44, 0.3],
      ['stone_table', 0.24, -0.44],
    ],
    tour: [[-0.44, 0.8], [-0.44, 0.3], [-0.02, 0.08], [0.36, 0.0], [0.38, -0.38], [0.58, 0.42]],
    sightlines: [
      ['花门框后园池石半亭', '框景', [-0.22, 1.65, 0.08], [0.58, 2.2, 0.02], '穿过宅园海棠门框，观池石桥与映池半亭幽然呈现。'],
      ['鸳鸯花厅南望观水池', '对景', [0.38, 2.2, -0.42], [0.36, 1.8, 0.3], '后园鸳鸯花厅南临清池，远对观石半廊。'],
      ['尚志堂轴线礼序', '对景', [-0.44, 2.4, 0.42], [-0.44, 2.8, -0.36], '五进乾隆官宅轴线庄重森严。'],
    ],
    viewpoints: [
      { name: '鸳鸯厅窗框后园峰', subtitle: '厅窗框景', description: '透过南门月洞望向尚志堂大宅与东后园清池。', cam: [0.0, 1.65, 1.14], look: [0.0, 2.4, -0.2], mode: 'framing' },
      { name: '砖雕门楼仰盛清', subtitle: '工艺仰景', description: '立于尚志堂天井仰赏乾隆门楼与大木构。', cam: [-0.44, 2.6, 0.34], look: [-0.44, 2.8, -0.2], mode: 'viewpoint' },
      { name: '半亭游廊观瓦海', subtitle: '园廊俯仰', description: '自东北高处俯瞰吴宅西主宅与东侧观赏池园。', cam: [0.74, 7.6, -0.68], look: [-0.15, 2.0, 0.1], mode: 'viewpoint' },
    ],
  },

  // 34. 全晋会馆 — 全晋清代古戏台 ornate guild stage courtyard_hall + east curved pool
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
      ['hall_mandarin', -0.44, -0.5, 0, '关帝大殿·昆曲厅', '水磨调韵', { scale: 1.06, variant: 'courtyard_hall' }],
      ['waterside_lounge', 0.44, -0.48, 0, '听曲水榭', '听曲水榭', { scale: 0.94, timber: 'chestnut' }],
      ['pavilion_half', 0.72, 0.24, -90, '惊梦半亭', '惊梦', { scale: 0.88, timber: 'chestnut' }],
    ],
    passages: [
      ['corridor_straight', -0.74, -0.02, 90, '西二层看楼回廊', undefined, 1.08],
      ['corridor_straight', 0.08, -0.06, 90, '东看楼廊', undefined, 1.02],
      ['gate_moon', 0.08, 0.28, 90, '惊梦月洞门', '游园惊梦', 0.96],
      ['bridge_arch', 0.42, 0.08, 12, '东园曲池石桥', undefined, 0.88, 'chestnut'],
    ],
    rocks: [
      ['rock_taihu_peak', 0.58, -0.26, 1.14, undefined, '牡丹亭太湖峰'],
      ['rock_cave', 0.34, 0.56, 1.0],
      ['rock_scatter', 0.62, 0.46, 0.94],
    ],
    flora: [
      ['tree_plum', 0.24, -0.62, 1.14, '牡丹红梅'],
      ['tree_osmanthus', -0.7, -0.62, 1.16, '会馆百年桂'],
      ['bamboo_grove', 0.72, -0.62, 1.14, '惊梦翠竹'],
      ['plant_banana', 0.2, 0.64, 1.06],
      ['tree_maple', -0.7, 0.58, 1.14],
      ['tree_pine', -0.2, -0.68, 1.14],
      ['bamboo_grove', 0.68, 0.6, 1.14, '东隅修竹'],
    ],
    lotus: [
      [0.42, -0.1, 1.05],
      [0.42, 0.26, 1.05],
      [0.34, 0.08, 0.96],
    ],
    ornaments: [
      ['lantern_stone', -0.44, 0.06],
      ['stone_table', 0.24, -0.34],
    ],
    tour: [[-0.44, 0.78], [-0.44, 0.06], [-0.44, -0.28], [0.08, 0.28], [0.42, 0.08], [0.44, -0.34]],
    sightlines: [
      ['惊梦月洞框东池水榭', '框景', [-0.14, 1.65, 0.28], [0.5, 2.4, -0.22], '穿过东墙惊梦月洞，牡丹亭曲池与太湖石峰尽入眼帘。'],
      ['昆曲厅南瞻古戏台藻井', '对景', [-0.44, 2.4, -0.32], [-0.44, 3.6, 0.44], '北面正殿广场正对金漆螺旋藻井清代古戏台。'],
      ['听曲水榭望东池半亭', '对景', [0.44, 2.2, -0.34], [0.72, 2.2, 0.24], '东园听曲水榭隔曲池望向惊梦半亭与红梅。'],
    ],
    viewpoints: [
      { name: '东园月洞框水榭石', subtitle: '惊梦框景', description: '透过南门月洞望入全晋古戏台与东园水石小筑。', cam: [0.0, 1.65, 1.14], look: [0.05, 2.4, -0.2], mode: 'framing' },
      { name: '戏台广场仰观藻井', subtitle: '国宝戏台', description: '立于露天戏场仰观金碧全晋清代古戏台。', cam: [-0.44, 2.6, -0.12], look: [-0.44, 3.4, 0.44], mode: 'viewpoint' },
      { name: '二层看廊俯听昆韵', subtitle: '看楼视角', description: '高视角俯览全晋会馆戏场与东侧水石小园。', cam: [0.74, 7.6, -0.66], look: [-0.15, 2.0, 0.12], mode: 'viewpoint' },
    ],
  },

  // 35. 忠王府 — 3-axis Taiping palace 忠王府大殿 + 彩画古戏台 courtyard_hall + west tranquil pond & wisteria
  'zhongwang-fu': {
    gridSize: 30,
    baseCell: 'paving',
    timber: 'vermilion',
    lattice: 'rhombus',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '忠王府',
    mounds: [[-0.58, -0.48, 0.26, 0.24, 0.14]],
    waters: [['e', -0.46, 0.12, 0.34, 0.42, 0.13]],
    dryPatches: [
      ['moss', -0.48, -0.5, 0.32, 0.28],
      ['moss', -0.28, 0.58, 0.28, 0.24],
      ['moss', 0.56, -0.56, 0.24, 0.22],
      ['moss', 0.56, 0.56, 0.24, 0.22],
    ],
    structs: [
      ['hall_mandarin', 0.26, -0.48, 0, '忠王府大殿', '忠王府', { scale: 1.14, variant: 'courtyard_hall' }],
      ['hall_main', 0.26, 0.18, 180, '彩画古戏台', '古戏台', { scale: 1.04, variant: 'courtyard_hall' }],
      ['hall_main', 0.26, 0.62, 180, '王府仪门殿', '太平遗迹', { scale: 0.98, variant: 'courtyard_hall' }],
      ['waterside_lounge', -0.48, -0.26, 0, '西园水榭', '文藤遗韵', { scale: 0.98, timber: 'chestnut' }],
      ['pavilion_hex', -0.6, 0.56, 45, '紫藤亭', '衡山古藤', { scale: 0.94, timber: 'chestnut' }],
    ],
    passages: [
      ['corridor_straight', 0.68, -0.14, -90, '东路彩画长廊', undefined, 1.12],
      ['corridor_straight', -0.06, -0.2, 90, '王府穿堂花廊', undefined, 1.06],
      ['gate_moon', -0.06, 0.24, 90, '西园月洞门', '文藤院', 0.98],
      ['corridor_straight', -0.74, -0.14, 90, '文徵明古紫藤花架廊', '五百古藤', 1.06, 'chestnut'],
      ['bridge_arch', -0.46, 0.12, 12, '西园青石拱桥', undefined, 0.92, 'chestnut'],
    ],
    rocks: [
      ['rock_taihu_peak', -0.58, -0.48, 1.18],
      ['rock_cave', -0.24, 0.44, 1.06],
      ['rock_scatter', -0.66, 0.24, 0.98],
    ],
    flora: [
      ['tree_magnolia', -0.62, 0.04, 1.24, '文徵明手植古紫藤'],
      ['tree_magnolia', -0.34, 0.54, 1.18, '百年古紫藤'],
      ['tree_maple', 0.68, -0.64, 1.2, '王府古银杏'],
      ['tree_pine', -0.26, -0.66, 1.2, '西园古樟'],
      ['tree_osmanthus', 0.66, 0.58, 1.16, '老丹桂'],
      ['tree_plum', -0.72, -0.64, 1.12],
      ['bamboo_grove', 0.04, -0.68, 1.14],
      ['bamboo_grove', -0.72, 0.32, 1.14, '西院修竹'],
    ],
    lotus: [
      [-0.46, -0.04, 1.1],
      [-0.46, 0.28, 1.1],
      [-0.36, 0.12, 1.02],
    ],
    ornaments: [
      ['lantern_stone', 0.26, -0.14],
      ['lantern_stone', 0.08, 0.42],
      ['stone_table', -0.34, -0.5],
    ],
    tour: [[0.26, 0.82], [0.26, 0.36], [0.26, -0.2], [-0.06, 0.24], [-0.46, 0.12], [-0.48, -0.36]],
    sightlines: [
      ['西园月洞框文氏古紫藤', '框景', [0.14, 1.65, 0.24], [-0.62, 2.8, 0.04], '穿过西园月洞门框，五百年文徵明手植紫藤与西池水榭如诗呈现。'],
      ['忠王府大殿对彩画戏台', '对景', [0.26, 2.6, -0.32], [0.26, 2.8, 0.18], '太平王府三轴中路大殿与彩画古戏台威严对峙。'],
      ['西园水榭望古石紫藤', '对景', [-0.48, 2.2, -0.26], [-0.6, 2.8, 0.56], '西花园水榭南越清池望向紫藤亭与湖石。'],
    ],
    viewpoints: [
      { name: '紫藤廊洞框五百藤', subtitle: '古藤框景', description: '由南月洞框望文藤小院与忠王府彩画殿堂。', cam: [0.0, 1.65, 1.14], look: [-0.15, 2.4, -0.1], mode: 'framing' },
      { name: '古戏台前览苏彩画', subtitle: '王府殿景', description: '立于王府中轴庭院仰瞻忠王府大殿与彩画戏台。', cam: [0.26, 2.6, 0.42], look: [0.26, 3.0, -0.32], mode: 'viewpoint' },
      { name: '西园清池赏湖石亭', subtitle: '池山幽境', description: '高角度俯览西花园池石紫藤与东路王府大殿群。', cam: [-0.74, 8.2, -0.7], look: [0.12, 2.2, 0.12], mode: 'viewpoint' },
    ],
  },

  // 36. 墨客园 — 墨客堂, koi curved pond
  'moke-yuan': {
    gridSize: 22,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '墨客园',
    mounds: [[-0.52, -0.18, 0.22, 0.26, 0.14]],
    waters: [['e', 0.02, 0.04, 0.38, 0.34, 0.16]],
    dryPatches: [['moss', -0.52, 0.5, 0.24, 0.22]],
    structs: [
      ['hall_main', 0.0, -0.56, 0, '墨客堂', '墨客园', { scale: 1.0 }],
      ['waterside_lounge', 0.58, 0.04, -90, '听雨轩', '听雨轩', { scale: 0.94 }],
      ['pavilion_half', -0.74, 0.36, 90, '品石半亭', '品石', { scale: 0.86 }],
    ],
    passages: [
      ['corridor_corner', -0.68, -0.58, 90, '品石曲廊', undefined, 0.94],
      ['corridor_straight', 0.68, -0.46, -90, '东壁书画廊', undefined, 0.94],
      ['bridge_arch', 0.02, 0.04, 15, '锦鲤曲池石桥', undefined, 0.88],
    ],
    rocks: [
      ['rock_taihu_peak', -0.5, -0.18, 1.1, undefined, '品石主峰'],
      ['rock_scatter', -0.34, 0.34, 0.92],
      ['rock_yellow_hill', 0.44, 0.52, 0.94],
    ],
    flora: [
      ['tree_maple', -0.58, -0.42, 1.12, '羽毛红枫'],
      ['bamboo_grove', -0.7, 0.08, 1.12, '壁影翠竹'],
      ['plant_banana', 0.66, 0.38, 1.06, '听雨芭蕉'],
      ['tree_plum', 0.56, -0.62, 1.08, '古梅'],
      ['tree_osmanthus', -0.46, 0.64, 1.1, '百年桂'],
      ['tree_pine', 0.34, -0.66, 1.1],
    ],
    lotus: [
      [-0.14, -0.06, 1.0],
      [0.18, 0.14, 0.98],
    ],
    ornaments: [
      ['lantern_stone', 0.24, -0.4],
      ['stone_table', -0.44, 0.52, '古琴石桌'],
    ],
    tour: [[0, 0.76], [0.4, 0.4], [0.02, 0.04], [-0.4, 0.36], [0.0, -0.38]],
    sightlines: [
      ['墨客堂南望锦鲤曲池', '对景', [0.0, 2.0, -0.4], [0.02, 1.8, 0.04], '墨客堂南窗平览锦鲤曲池、石桥与西壁太湖石峰。'],
      ['南门月洞框听雨墨客', '框景', [0.0, 1.65, 1.14], [0.0, 2.2, -0.42], '南月门框收曲池锦鲤与墨客正堂。'],
      ['听雨轩西望品石主峰', '对景', [0.58, 2.0, 0.04], [-0.5, 2.4, -0.18], '东岸听雨轩西眺太湖峭峰与红枫翠竹。'],
    ],
    viewpoints: [
      { name: '品石漏窗框听雨轩', subtitle: '长廊框景', description: '自南门月洞望入锦鲤曲池、听雨轩与墨客堂。', cam: [0.0, 1.65, 1.15], look: [0.02, 2.1, -0.35], mode: 'framing' },
      { name: '墨客堂前揽碧池', subtitle: '主厅平眺', description: '立于墨客堂前廊俯览曲池、石桥与品石半亭。', cam: [-0.2, 2.4, -0.34], look: [0.15, 1.8, 0.2], mode: 'viewpoint' },
      { name: '听雨轩栏赏红枫石', subtitle: '贴水清韵', description: '高角俯瞰平江墨客园幽静水石格局。', cam: [0.7, 6.2, -0.66], look: [-0.1, 1.8, 0.12], mode: 'viewpoint' },
    ],
  },

  // 37. 揖秀园 — 揖秀厅, stepped-stone waterside pond
  'yixiu-yuan': {
    gridSize: 24,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '湖石黄石并用',
    cloudWalls: true,
    gatePlaque: '揖秀园',
    mounds: [[0.5, -0.5, 0.24, 0.22, 0.14]],
    waters: [['e', 0.02, -0.02, 0.4, 0.32, 0.13]],
    dryPatches: [['moss', -0.5, -0.48, 0.24, 0.22]],
    structs: [
      ['study', -0.04, -0.56, 0, '揖秀厅', '揖秀园', { scale: 0.98 }],
      ['hall_main', 0.04, 0.56, 180, '吴趋古井老厅', '吴趋清韵', { scale: 0.96, variant: 'courtyard_hall' }],
      ['waterside_lounge', -0.56, -0.04, 90, '映秀水阁', '映秀水阁', { scale: 0.94 }],
      ['pavilion_square', 0.52, -0.5, -35, '秀峰四角亭', '秀峰亭', { scale: 0.9, yOff: 0.65 }],
    ],
    passages: [
      ['gate_moon', 0.0, 0.26, 0, '古井院月洞门', '揖秀', 0.94],
      ['corridor_corner', -0.68, -0.58, 90, '西北折廊', undefined, 0.94],
      ['corridor_straight', 0.7, 0.02, -90, '东廊长卷', undefined, 0.96],
      ['stepping_stones', 0.02, 0.0, 12, '叠石水际汀步', undefined, 0.9],
    ],
    rocks: [
      ['rock_yellow_hill', 0.46, -0.36, 1.12],
      ['rock_taihu_peak', 0.44, 0.14, 1.08],
      ['rock_scatter', -0.26, -0.26, 0.98, undefined, '阶石水岸'],
      ['rock_scatter', 0.22, 0.16, 0.94, undefined, '亲水阶石'],
    ],
    flora: [
      ['tree_osmanthus', -0.6, -0.56, 1.16, '百年老香樟桂'],
      ['tree_maple', 0.66, -0.62, 1.14, '秋枫'],
      ['plant_banana', -0.66, 0.44, 1.06, '墙角芭蕉'],
      ['bamboo_grove', 0.68, 0.52, 1.12, '修竹'],
      ['tree_magnolia', -0.44, 0.62, 1.1],
      ['tree_plum', 0.18, -0.68, 1.08],
    ],
    lotus: [
      [-0.14, -0.1, 1.02],
      [0.18, 0.08, 1.0],
    ],
    ornaments: [
      ['stone_table', -0.32, 0.42, '吴趋百年青石古井'],
      ['lantern_stone', 0.26, 0.42],
    ],
    tour: [[0, 0.78], [-0.26, 0.44], [0.0, 0.26], [0.02, 0.0], [-0.42, -0.04], [-0.04, -0.38], [0.46, -0.36]],
    sightlines: [
      ['月洞框叠石碧池揖秀厅', '框景', [0.0, 1.65, 0.44], [-0.04, 2.2, -0.56], '穿古井院月洞门，阶石清池与揖秀厅完整入画。'],
      ['揖秀厅南望古井老宅', '对景', [-0.04, 2.2, -0.4], [0.04, 2.4, 0.56], '揖秀厅隔叠石池岸与映秀水阁南北对景。'],
      ['水阁东望秀峰四角亭', '对景', [-0.56, 2.0, -0.04], [0.52, 2.8, -0.5], '映秀水阁隔水眺望东北假山四角亭。'],
    ],
    viewpoints: [
      { name: '折廊海棠窗框秀亭', subtitle: '长廊框景', description: '自南门与月洞望向吴趋古井院与叠石揖秀池。', cam: [0.0, 1.65, 1.14], look: [0.0, 2.2, -0.25], mode: 'framing' },
      { name: '揖秀厅廊俯明池', subtitle: '厅轩雅赏', description: '立于揖秀厅前廊俯瞰叠石岸线与映秀水阁。', cam: [0.16, 2.5, -0.36], look: [-0.2, 1.8, 0.18], mode: 'viewpoint' },
      { name: '古井前庭望砖门楼', subtitle: '老城追韵', description: '高角俯瞰吴趋坊揖秀园古井前院与后园山水。', cam: [-0.72, 7.2, -0.68], look: [0.1, 1.8, 0.14], mode: 'viewpoint' },
    ],
  },

  // 38. 延林园 — 延林书斋, shallow pebble creek
  'yanlin-yuan': {
    gridSize: 20,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    cloudWalls: true,
    gatePlaque: '延林园',
    mounds: [[0.52, 0.44, 0.22, 0.22, 0.1]],
    waters: [
      ['c', [[-0.56, 0.18], [-0.14, -0.06], [0.22, 0.22], [0.46, 0.12]], 0.1],
      ['e', 0.18, 0.18, 0.24, 0.2, 0.12],
    ],
    dryPatches: [['moss', -0.48, -0.38, 0.24, 0.24]],
    structs: [
      ['study', -0.06, -0.56, 0, '延林书斋', '延林园', { scale: 0.94 }],
      ['pavilion_half', 0.72, 0.42, -90, '清音小半亭', '清音亭', { scale: 0.86 }],
    ],
    passages: [
      ['corridor_straight', -0.72, 0.04, 90, '竹韵漏窗短廊', undefined, 0.92],
      ['stepping_stones', -0.14, -0.04, 25, '卵石浅溪汀步', undefined, 0.84],
      ['bridge_arch', 0.22, 0.22, -15, '锦溪小石桥', undefined, 0.84],
    ],
    rocks: [
      ['rock_taihu_peak', 0.5, 0.36, 1.06, undefined, '东南太湖主峰'],
      ['rock_scatter', -0.36, 0.04, 0.88, undefined, '溪畔苔石'],
      ['rock_yellow_hill', 0.46, -0.36, 0.9],
    ],
    flora: [
      ['bamboo_grove', -0.62, -0.44, 1.08, '紫竹凤尾竹'],
      ['tree_maple', 0.54, -0.18, 1.06, '鸡爪槭红枫'],
      ['tree_plum', 0.62, -0.6, 1.02, '茶梅腊梅'],
      ['tree_pine', -0.42, 0.58, 1.04, '造型罗汉松'],
      ['tree_osmanthus', -0.66, 0.56, 1.04],
    ],
    lotus: [[0.18, 0.14, 0.88]],
    ornaments: [
      ['lantern_stone', -0.22, -0.34],
      ['stone_table', -0.5, -0.34],
    ],
    tour: [[0, 0.74], [-0.46, 0.34], [-0.14, -0.04], [0.22, 0.22], [0.5, 0.36], [-0.06, -0.38]],
    sightlines: [
      ['延林书斋望清音半亭', '对景', [-0.06, 2.0, -0.4], [0.72, 2.2, 0.42], '延林书斋南越卵石浅溪直望东南太湖石峰与清音半亭。'],
      ['南门月洞框曲溪书斋', '框景', [0.0, 1.65, 1.14], [-0.06, 2.1, -0.56], '南月门框出蜿蜒浅溪、汀步与延林书斋。'],
      ['竹韵短廊漏望红枫溪', '漏景', [-0.72, 1.9, 0.04], [0.54, 2.0, -0.18], '西壁短廊漏窗透望红枫太湖峰。'],
    ],
    viewpoints: [
      { name: '书斋花窗框曲溪亭', subtitle: '居家框景', description: '由南门月洞望入浅溪汀步与延林书斋。', cam: [0.0, 1.65, 1.15], look: [-0.04, 2.0, -0.35], mode: 'framing' },
      { name: '竹韵漏窗筛红枫', subtitle: '微廊移步', description: '立于延林书斋前望卵石浅溪、石桥与清音半亭。', cam: [-0.24, 2.3, -0.34], look: [0.24, 1.8, 0.22], mode: 'viewpoint' },
      { name: '清音半亭俯锦溪', subtitle: '墙角清赏', description: '高视角俯瞰西北街延林园585平米精微溪庭。', cam: [-0.7, 5.4, -0.66], look: [0.1, 1.8, 0.14], mode: 'viewpoint' },
    ],
  },

  // 39. 芥舟园 — 芥舟书斋, pocket square-curved pool
  'jiezhou-yuan': {
    gridSize: 18,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    gatePlaque: '芥舟园',
    mounds: [[0.54, 0.04, 0.2, 0.22, 0.08]],
    waters: [
      ['r', 0.36, 0.28, 0.64, 0.62],
      ['e', -0.04, 0.02, 0.26, 0.2, 0.1],
    ],
    dryPatches: [['moss', -0.46, 0.44, 0.22, 0.2]],
    structs: [
      ['study', -0.04, -0.56, 0, '芥舟书斋', '芥舟园', { scale: 0.9 }],
      ['pavilion_half', -0.74, -0.02, 90, '逍遥半亭', '逍遥斋', { scale: 0.84 }],
    ],
    passages: [
      ['corridor_straight', -0.72, 0.36, 90, '冰裂漏窗窄廊', undefined, 0.88],
      ['bridge_arch', -0.04, 0.02, 10, '一叶芥舟步桥', undefined, 0.82],
    ],
    rocks: [
      ['rock_taihu_peak', 0.54, -0.02, 1.12, undefined, '西山云根奇峰'],
      ['rock_scatter', 0.46, 0.36, 0.88, undefined, '贴壁湖石'],
      ['rock_yellow_hill', -0.46, -0.46, 0.86],
    ],
    flora: [
      ['tree_plum', 0.56, -0.56, 1.04, '老干蜡梅'],
      ['bamboo_grove', -0.52, 0.46, 1.02, '壁影修竹'],
      ['tree_osmanthus', -0.56, -0.6, 1.02, '东蔡老桂'],
      ['tree_maple', 0.56, 0.58, 1.0],
      ['tree_pine', 0.24, -0.68, 0.98],
    ],
    lotus: [[-0.08, -0.02, 0.82]],
    ornaments: [
      ['lantern_stone', 0.26, 0.44],
      ['stone_table', -0.42, -0.34, '道家石几'],
    ],
    tour: [[0, 0.72], [-0.46, 0.34], [-0.52, -0.04], [-0.04, 0.02], [-0.04, -0.36]],
    sightlines: [
      ['芥舟书斋悟覆杯微池', '对景', [-0.04, 2.0, -0.4], [0.54, 2.2, -0.02], '芥舟书斋南俯“覆杯”袖珍水池与东壁西山原产太湖奇峰。'],
      ['南门月洞框芥舟清池', '框景', [0.0, 1.65, 1.14], [0.0, 2.0, -0.36], '南月门框收覆杯微池、一步石桥与芥舟书斋。'],
      ['冰裂窄廊窥西山云根', '漏景', [-0.72, 1.9, 0.36], [0.54, 2.2, -0.02], '西侧冰裂漏窗窄廊透望太湖西山奇石壁峰。'],
    ],
    viewpoints: [
      { name: '书斋花窗悟芥舟', subtitle: '哲思框景', description: '自南门月洞窥见覆杯清池、一叶步桥与芥舟书斋。', cam: [0.0, 1.65, 1.15], look: [0.04, 2.0, -0.3], mode: 'framing' },
      { name: '冰裂半廊窥云根', subtitle: '微廊移步', description: '立于西壁逍遥半亭望向东壁西山太湖奇峰与覆杯池。', cam: [-0.52, 2.2, 0.16], look: [0.35, 2.0, -0.05], mode: 'viewpoint' },
      { name: '覆杯池畔观古村瓦', subtitle: '全园俯览', description: '高视角俯瞰西山东蔡200平米庄子芥舟微园。', cam: [0.72, 5.2, -0.68], look: [-0.1, 1.8, 0.1], mode: 'viewpoint' },
    ],
  },

  // 40. 石湖梅圃 — 范村梅亭, mountain stream across stone bridge into 映雪池 + plum orchard
  'shihu-meipu': {
    gridSize: 30,
    baseCell: 'moss',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '黄石',
    openSide: 'north',
    gatePlaque: '石湖梅圃',
    mounds: [
      [0.0, -0.56, 0.62, 0.28, 0.16],
      [-0.56, -0.14, 0.28, 0.28, 0.14],
    ],
    waters: [
      ['c', [[-0.52, -0.36], [-0.12, -0.02], [0.32, 0.28]], 0.09],
      ['e', 0.36, 0.34, 0.36, 0.28, 0.13],
    ],
    dryPatches: [['paving', -0.44, 0.44, 0.26, 0.22]],
    structs: [
      ['pavilion_hex', 0.0, -0.58, 0, '范村梅亭', '范村遗韵', { scale: 1.04, yOff: 1.0 }],
      ['study', -0.48, 0.44, 48, '暗香轩', '暗香轩', { scale: 0.98 }],
      ['pavilion_square', 0.58, -0.42, -45, '楞伽望塔亭', '石湖赏梅', { scale: 0.94, yOff: 0.65 }],
    ],
    passages: [
      ['corridor_straight', -0.74, 0.04, 90, '咏梅碑廊', undefined, 1.08],
      ['corridor_corner', 0.7, 0.56, -90, '映雪曲廊', undefined, 1.0],
      ['bridge_arch', -0.08, -0.02, 32, '溪梅石桥', undefined, 0.96],
      ['stepping_stones', 0.24, 0.22, 20, '映雪池汀步', undefined, 0.88],
    ],
    rocks: [
      ['rock_yellow_hill', -0.34, -0.44, 1.18],
      ['rock_yellow_hill', 0.38, -0.42, 1.14],
      ['rock_scatter', 0.12, 0.42, 1.02, undefined, '映雪黄石岸'],
    ],
    flora: [
      ['tree_plum', -0.6, -0.58, 1.24, '绿萼古梅'],
      ['tree_plum', -0.34, -0.14, 1.22, '朱砂红梅'],
      ['tree_plum', 0.28, -0.16, 1.22, '龙游古梅'],
      ['tree_plum', 0.64, 0.08, 1.2, '照水垂枝梅'],
      ['tree_pine', 0.34, -0.7, 1.22, '上方山古松'],
      ['bamboo_grove', -0.72, 0.56, 1.18, '早园竹'],
      ['tree_maple', 0.68, -0.68, 1.16],
    ],
    lotus: [
      [0.38, 0.34, 1.12],
      [0.48, 0.46, 1.04],
    ],
    ornaments: [
      ['lantern_stone', -0.24, 0.38],
      ['stone_table', -0.56, -0.14],
    ],
    tour: [[0, 0.8], [-0.42, 0.44], [-0.08, -0.02], [0.24, 0.22], [0.0, -0.38], [0.52, -0.34]],
    sightlines: [
      ['暗香轩北望范村梅亭', '对景', [-0.48, 2.2, 0.44], [0.0, 3.8, -0.58], '暗香轩越溪梅石桥仰望漫坡香雪梅林与山顶范村梅亭。'],
      ['南门框映雪溪桥梅海', '框景', [0.0, 1.65, 1.14], [0.0, 3.0, -0.45], '南月门框收映雪池、溪梅石桥与范村梅亭。'],
      ['范村梅亭俯香雪石湖', '借景', [0.0, 4.4, -0.58], [0.36, 1.8, 0.34], '登范村梅亭南瞰千株梅海与映雪碧池。'],
    ],
    viewpoints: [
      { name: '暗香梅窗框宋塔', subtitle: '花窗框景', description: '由南月门框览千株梅海、溪桥与范村梅亭。', cam: [0.0, 1.65, 1.15], look: [0.0, 2.8, -0.35], mode: 'framing' },
      { name: '映雪池畔照水梅', subtitle: '水梅倒影', description: '步至映雪池东南岸看照水垂枝梅映溪桥石坡。', cam: [0.62, 2.4, 0.58], look: [-0.15, 2.2, -0.15], mode: 'viewpoint' },
      { name: '范村梅亭俯香雪海', subtitle: '登坡揽胜', description: '立于上方山麓范村梅亭俯瞰万平米香雪梅圃。', cam: [-0.25, 7.6, -0.72], look: [0.15, 2.0, 0.25], mode: 'viewpoint' },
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
    mounds: [[0.54, -0.48, 0.22, 0.2, 0.12]],
    waters: [['r', 0.18, 0.5, 0.44, 0.78]],
    dryPatches: [['moss', -0.5, -0.48, 0.26, 0.22]],
    structs: [
      ['hall_main', 0.0, 0.56, 180, '嘉树堂正厅', '嘉树堂', { scale: 1.0, variant: 'courtyard_hall' }],
      ['study', -0.48, -0.16, 90, '橘颂花厅', '橘颂轩', { scale: 0.92 }],
      ['pavilion_half', 0.74, -0.42, -90, '赏橘半亭', '后皇嘉树', { scale: 0.86 }],
    ],
    passages: [
      ['gate_begonia', 0.0, 0.2, 0, '乾隆水磨砖雕门楼', '鸿禧', 0.94],
      ['wall_lattice', -0.42, 0.2, 0, '东山花砖隔墙', undefined, 0.92],
      ['wall_lattice', 0.42, 0.2, 0, '东壁花窗墙', undefined, 0.92],
      ['corridor_straight', -0.72, -0.42, 90, '金嘉短廊', undefined, 0.92],
      ['stepping_stones', 0.26, -0.24, 15, '青石池步', undefined, 0.84],
    ],
    rocks: [
      ['rock_taihu_peak', 0.44, -0.56, 1.08, undefined, '橘圃太湖峰'],
      ['rock_scatter', 0.02, -0.48, 0.92, undefined, '花台湖石'],
      ['rock_yellow_hill', -0.48, -0.58, 0.94],
    ],
    flora: [
      ['tree_osmanthus', -0.56, -0.54, 1.14, '洞庭红橘古树'],
      ['tree_osmanthus', 0.58, 0.56, 1.12, '百年老丹桂'],
      ['tree_pine', -0.56, 0.56, 1.14, '东山古罗汉松'],
      ['tree_plum', 0.66, -0.02, 1.08, '老蜡梅'],
      ['bamboo_grove', 0.14, -0.68, 1.08],
      ['tree_maple', -0.26, -0.68, 1.08],
    ],
    lotus: [[0.26, -0.34, 0.88]],
    ornaments: [
      ['stone_table', 0.06, -0.1, '东山百年青石古井'],
      ['lantern_stone', -0.22, 0.36],
    ],
    tour: [[0, 0.78], [0, 0.36], [0, 0.2], [0.06, -0.1], [-0.36, -0.16], [0.26, -0.24], [0.56, -0.36]],
    sightlines: [
      ['砖雕门楼框橘颂小园', '框景', [0.0, 1.65, 0.38], [0.26, 2.2, -0.42], '穿过乾隆精雕砖门楼，青石方池、古井与洞庭红橘太湖石峰尽入眼中。'],
      ['橘颂花厅望青石方池', '对景', [-0.48, 2.0, -0.16], [0.74, 2.2, -0.42], '橘颂花厅东越青石方池望向赏橘半亭与洞庭红橘。'],
      ['嘉树正厅轴线礼序', '对景', [0.0, 2.2, 0.42], [0.0, 2.8, 0.2], '正厅天井仰赏乾隆水磨砖雕门楼。'],
    ],
    viewpoints: [
      { name: '橘颂轩窗框红橘石', subtitle: '庭院框景', description: '由南门与砖雕门楼望向青石方池、古井与洞庭红橘。', cam: [0.0, 1.65, 1.15], look: [0.05, 2.2, -0.2], mode: 'framing' },
      { name: '天井仰观乾隆砖雕', subtitle: '工艺仰景', description: '立于嘉树堂天井与古井畔仰观乾隆门楼。', cam: [-0.26, 2.4, 0.04], look: [0.22, 2.4, -0.3], mode: 'viewpoint' },
      { name: '赏橘半亭窥古瓦', subtitle: '幽隅静赏', description: '高视角俯瞰金嘉巷嘉树堂古井小池与红橘庭院。', cam: [0.7, 6.2, -0.68], look: [-0.1, 1.8, 0.14], mode: 'viewpoint' },
    ],
  },

  // 42. 维摩精舍 — 维摩禅茶厅, bamboo-flume spring dripping into black-stone square mirror pool
  'weimo-jingshe': {
    gridSize: 18,
    baseCell: 'paving',
    timber: 'nanmu',
    lattice: 'octagonal',
    rockery: '太湖石',
    gatePlaque: '维摩精舍',
    wallVariant: 'subo_geometric',
    mounds: [[0.48, -0.04, 0.2, 0.22, 0.08]],
    waters: [['r', 0.38, 0.26, 0.64, 0.58]],
    dryPatches: [
      ['moss', 0.48, -0.02, 0.22, 0.24],
      ['moss', -0.46, 0.42, 0.22, 0.2],
    ],
    structs: [
      ['study', -0.04, -0.56, 0, '维摩禅茶厅', '维摩精舍', { scale: 0.92, variant: 'subo_geometric' }],
      ['pavilion_half', -0.74, -0.02, 90, '听松禅半亭', '明月松间', { scale: 0.84, variant: 'subo_geometric' }],
    ],
    passages: [
      ['corridor_straight', -0.72, 0.38, 90, '竹篱禅意格廊', undefined, 0.88, 'nanmu', 'subo_geometric'],
      ['stepping_stones', -0.14, 0.28, 12, '白砂枯山水汀步', undefined, 0.82],
    ],
    rocks: [
      ['rock_taihu_peak', 0.46, -0.04, 1.14, undefined, '西山禅石孤峰'],
      ['rock_yellow_hill', 0.5, 0.38, 0.88, undefined, '三尊卧石', 'subo_sliced_stone'],
      ['rock_scatter', -0.34, -0.34, 0.86, undefined, '竹笕滴泉苔石'],
    ],
    flora: [
      ['tree_pine', 0.56, -0.52, 1.08, '明月古黑松'],
      ['bamboo_grove', -0.56, -0.52, 1.06, '纤细紫竹'],
      ['tree_plum', -0.54, 0.56, 1.02, '壁影孤梅'],
      ['tree_maple', 0.56, 0.58, 1.0],
    ],
    lotus: [[-0.08, 0.0, 0.8]],
    ornaments: [
      ['lantern_stone', 0.28, 0.46],
      ['stone_table', -0.46, 0.34, '茶禅石几'],
    ],
    tour: [[0, 0.72], [-0.14, 0.28], [-0.52, -0.02], [-0.04, -0.36], [0.36, -0.34]],
    sightlines: [
      ['维摩禅茶厅框松石砂', '对景', [-0.04, 2.0, -0.4], [0.46, 2.2, -0.04], '维摩禅茶厅方窗定格古黑松、西山孤峰与黑石镜池。'],
      ['南门月洞框极简方丈', '框景', [0.0, 1.65, 1.14], [-0.04, 2.0, -0.4], '南月门框收枯山水汀步、黑石镜池与维摩精舍。'],
      ['听松半亭观竹笕黑池', '对景', [-0.66, 2.0, -0.02], [0.46, 2.2, -0.04], '听松半亭东望竹笕滴水落入黑石方镜池。'],
    ],
    viewpoints: [
      { name: '禅厅方窗框松石砂', subtitle: '极简框景', description: '透过南门月洞望向白砂汀步、黑石方池与维摩精舍。', cam: [0.0, 1.65, 1.15], look: [0.05, 2.0, -0.25], mode: 'framing' },
      { name: '听松半亭观黑镜池', subtitle: '禅意静水', description: '自听松半亭东眺黑石方池、西山孤峰与古黑松。', cam: [-0.5, 2.2, 0.12], look: [0.32, 2.0, -0.08], mode: 'viewpoint' },
      { name: '竹扉汀步入精舍', subtitle: '全庭寂景', description: '高角俯瞰320平米方丈禅庭维摩精舍。', cam: [0.7, 5.2, -0.68], look: [-0.08, 1.8, 0.1], mode: 'viewpoint' },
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
    mounds: [[0.56, 0.0, 0.28, 0.62, 0.16]],
    waters: [['e', 0.42, 0.02, 0.3, 0.42, 0.13]],
    dryPatches: [
      ['moss', 0.62, -0.46, 0.3, 0.28],
      ['moss', 0.56, 0.52, 0.28, 0.26],
      ['moss', -0.58, -0.56, 0.26, 0.22],
      ['moss', -0.58, 0.56, 0.26, 0.22],
    ],
    structs: [
      ['hall_mandarin', -0.18, 0.0, 90, '惠和堂楠木大厅', '惠和堂', { scale: 1.08, variant: 'courtyard_hall' }],
      ['hall_main', -0.58, 0.0, 90, '王鏊轿厅门楼', '海内文章第一', { scale: 1.0, variant: 'courtyard_hall', timber: 'chestnut' }],
      ['hall_main', 0.12, -0.52, 0, '藏书女厅', '山中宰相', { scale: 0.94, variant: 'courtyard_hall' }],
      ['pavilion_square', 0.64, -0.42, -55, '寒谷读书亭', '读书亭', { scale: 0.94, timber: 'chestnut', yOff: 0.95 }],
    ],
    passages: [
      ['gate_moon', 0.12, 0.0, 90, '陆巷后园月门', '山中宰相', 0.96],
      ['corridor_straight', -0.34, 0.68, 0, '南青石防火备弄', undefined, 1.12, 'chestnut'],
      ['corridor_straight', -0.34, -0.68, 0, '北侧备弄长廊', undefined, 1.08, 'chestnut'],
      ['bridge_arch', 0.42, 0.02, 85, '山泉荷池小桥', undefined, 0.9, 'chestnut'],
    ],
    rocks: [
      ['rock_taihu_peak', 0.62, 0.28, 1.16, undefined, '寒谷太湖主峰'],
      ['rock_yellow_hill', 0.62, -0.18, 1.12],
      ['rock_scatter', 0.24, 0.38, 0.98],
    ],
    flora: [
      ['tree_maple', 0.42, -0.64, 1.22, '三百年古银杏'],
      ['tree_osmanthus', 0.68, 0.58, 1.18, '陆巷百年桂'],
      ['tree_osmanthus', 0.24, 0.62, 1.16, '东山白沙枇杷'],
      ['tree_pine', 0.72, -0.68, 1.18, '老罗汉松'],
      ['tree_plum', -0.68, -0.64, 1.14, '寒谷老梅'],
      ['bamboo_grove', -0.68, 0.64, 1.14],
      ['bamboo_grove', 0.14, 0.36, 1.12, '后园翠竹'],
    ],
    lotus: [
      [0.42, -0.16, 1.1],
      [0.42, 0.2, 1.1],
      [0.34, 0.02, 1.02],
    ],
    ornaments: [
      ['lantern_stone', -0.38, 0.2],
      ['lantern_stone', -0.38, -0.2],
      ['stone_table', 0.56, -0.32],
    ],
    tour: [[-0.8, 0], [-0.58, 0], [-0.18, 0], [0.12, 0], [0.42, 0.02], [0.64, -0.36]],
    sightlines: [
      ['读书亭西望五进明瓦海', '借景', [0.64, 3.6, -0.42], [-0.58, 3.0, 0.0], '自寒谷山麓读书亭西望，五进惠和堂明代青瓦马头墙层叠壮观。'],
      ['西门框入惠和堂楠木轴', '框景', [-1.14, 1.65, 0.0], [0.12, 2.8, 0.0], '西门月洞直贯轿厅、惠和堂楠木大厅直至东坡寒谷后园。'],
      ['后园荷池仰寒谷读书亭', '对景', [0.42, 2.0, 0.02], [0.64, 3.2, -0.42], '山泉荷池石桥仰望寒谷青峰与读书亭。'],
    ],
    viewpoints: [
      { name: '后园书亭框瓦海', subtitle: '回望框景', description: '自西门望入惠和堂五进楠木正厅与寒谷山坡后园。', cam: [-1.15, 1.65, 0.0], look: [0.1, 2.4, 0.0], mode: 'framing' },
      { name: '惠和堂天井仰楠木', subtitle: '明构庄严', description: '立于中轴青石天井仰望正德楠木惠和堂。', cam: [-0.38, 2.6, 0.22], look: [0.05, 2.8, -0.05], mode: 'viewpoint' },
      { name: '荷池太湖峰望寒谷', subtitle: '山园全景', description: '自寒谷山麓高处俯瞰五进明宅瓦海与后山荷池。', cam: [0.76, 8.2, -0.68], look: [-0.15, 2.0, 0.1], mode: 'viewpoint' },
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
    mounds: [[0.56, -0.34, 0.24, 0.28, 0.14]],
    waters: [['e', 0.44, 0.08, 0.28, 0.36, 0.11]],
    dryPatches: [
      ['moss', 0.48, -0.46, 0.28, 0.26],
      ['moss', 0.46, 0.52, 0.26, 0.24],
      ['moss', -0.58, -0.56, 0.24, 0.2],
      ['moss', -0.58, 0.56, 0.24, 0.2],
    ],
    structs: [
      ['hall_main', -0.26, 0.0, 90, '怀古堂明代正大厅', '怀古堂', { scale: 1.04, variant: 'courtyard_hall' }],
      ['hall_main', -0.64, 0.0, 90, '嘉靖砖雕门楼厅', '明砖古风', { scale: 0.94, variant: 'courtyard_hall' }],
      ['study', 0.46, -0.52, 0, '清风室书斋', '清风室', { scale: 0.92 }],
      ['pavilion_half', 0.72, 0.48, -90, '寒谷半亭', '守拙清心', { scale: 0.86 }],
    ],
    passages: [
      ['gate_moon', 0.1, 0.0, 90, '明宅后园月洞', '怀古', 0.94],
      ['corridor_straight', -0.38, -0.66, 0, '北青石防火备弄', undefined, 1.02],
      ['corridor_straight', -0.38, 0.66, 0, '南备弄短廊', undefined, 0.98],
      ['bridge_arch', 0.44, 0.08, 85, '清泉方池小桥', undefined, 0.84],
    ],
    rocks: [
      ['rock_taihu_peak', 0.62, -0.24, 1.12, undefined, '怀古太湖三峰'],
      ['rock_scatter', 0.22, 0.42, 0.94],
      ['rock_yellow_hill', 0.58, 0.34, 0.96],
    ],
    flora: [
      ['tree_pine', 0.66, -0.62, 1.18, '两百年古罗汉松'],
      ['tree_osmanthus', 0.22, -0.64, 1.16, '百年老桂'],
      ['tree_plum', -0.68, -0.62, 1.12, '老山茶红梅'],
      ['tree_maple', 0.66, 0.66, 1.12],
      ['bamboo_grove', -0.68, 0.62, 1.12],
      ['bamboo_grove', 0.22, 0.58, 1.1, '后庭翠竹'],
    ],
    lotus: [
      [0.44, -0.06, 0.98],
      [0.44, 0.22, 0.96],
    ],
    ornaments: [
      ['lantern_stone', -0.44, 0.2],
      ['stone_table', 0.28, -0.46],
    ],
    tour: [[-0.8, 0], [-0.46, 0], [-0.26, 0], [0.1, 0], [0.44, 0.08], [0.46, -0.36]],
    sightlines: [
      ['清风室直棂窗框太湖峰', '对景', [0.46, 2.0, -0.38], [0.58, 2.4, 0.34], '清风书斋直棂窗南望方池太湖峰与寒谷半亭。'],
      ['西门月洞贯明代月梁', '框景', [-1.14, 1.65, 0.0], [0.1, 2.4, 0.0], '西门望穿门楼与怀古堂嘉靖月梁，直达东侧后花园。'],
      ['后园半亭西望明代瓦脊', '借景', [0.72, 2.4, 0.48], [-0.26, 3.0, 0.0], '后园半亭回望明嘉靖正厅古朴屋脊。'],
    ],
    viewpoints: [
      { name: '书斋直棂框太湖峰', subtitle: '明窗框景', description: '自西门轴线望入怀古堂嘉靖大厅与后园。', cam: [-1.15, 1.65, 0.0], look: [0.05, 2.2, 0.0], mode: 'framing' },
      { name: '正厅天井仰明月梁', subtitle: '明构探微', description: '立于明代天井仰观怀古堂微弧月梁与挺拔古柱。', cam: [-0.44, 2.4, 0.2], look: [-0.15, 2.6, -0.05], mode: 'viewpoint' },
      { name: '后园半亭眺寒谷麓', subtitle: '古村山景', description: '高角俯瞰怀古堂明代宅第与东坡方池小园。', cam: [0.74, 7.2, -0.68], look: [-0.15, 2.0, 0.1], mode: 'viewpoint' },
    ],
  },

  // 45. 宝俭堂 — 宝俭堂正厅 + rear hillside lotus pool
  'baojian-tang': {
    gridSize: 26,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'ice_crack',
    rockery: '太湖石',
    openSide: 'east',
    gateSide: 'west',
    gatePlaque: '宝俭堂',
    mounds: [[0.58, -0.32, 0.26, 0.36, 0.15]],
    waters: [['e', 0.38, 0.14, 0.32, 0.4, 0.13]],
    dryPatches: [
      ['moss', 0.56, -0.44, 0.28, 0.26],
      ['moss', 0.26, 0.56, 0.26, 0.24],
      ['moss', -0.58, -0.56, 0.24, 0.22],
      ['moss', -0.58, 0.56, 0.24, 0.22],
    ],
    structs: [
      ['hall_main', -0.48, 0.0, 90, '宝俭堂正厅', '宝俭堂', { scale: 1.04, variant: 'courtyard_hall' }],
      ['hall_main', -0.48, 0.54, 180, '陆巷门厅', '以俭为宝', { scale: 0.94, variant: 'courtyard_hall' }],
      ['study', 0.36, -0.54, 0, '荷风轩', '竹影轩', { scale: 0.94 }],
      ['pavilion_hex', 0.62, -0.34, -55, '竹径山亭', '橘竹清风', { scale: 0.92, yOff: 0.85 }],
    ],
    passages: [
      ['gate_moon', -0.04, 0.06, 90, '侧园月洞门', '竹影清风', 0.94],
      ['wall_lattice', -0.04, -0.44, 90, '竹影漏窗墙', undefined, 0.94],
      ['corridor_straight', -0.74, -0.44, 90, '青石防火备弄', undefined, 1.02],
      ['bridge_arch', 0.38, 0.14, 15, '东园荷池石桥', undefined, 0.9],
      ['corridor_corner', 0.68, 0.58, -90, '橘林短廊', undefined, 0.94],
    ],
    rocks: [
      ['rock_taihu_peak', 0.58, 0.08, 1.12],
      ['rock_yellow_hill', 0.42, -0.22, 1.04],
      ['rock_scatter', 0.18, 0.44, 0.94],
    ],
    flora: [
      ['bamboo_grove', 0.68, -0.62, 1.18, '宝俭翠竹林'],
      ['bamboo_grove', 0.14, -0.66, 1.14, '竹影轩修竹'],
      ['tree_osmanthus', 0.66, 0.42, 1.14, '洞庭红橘枇杷'],
      ['tree_plum', -0.72, -0.66, 1.12, '百年老梅'],
      ['tree_maple', -0.22, 0.66, 1.14, '百年古桂枫'],
      ['tree_pine', -0.72, 0.6, 1.12],
    ],
    lotus: [
      [0.34, 0.0, 1.04],
      [0.42, 0.28, 1.02],
    ],
    ornaments: [
      ['lantern_stone', -0.24, 0.16],
      ['stone_table', 0.2, -0.44],
    ],
    tour: [[-0.8, 0], [-0.48, 0.36], [-0.48, 0], [-0.04, 0.06], [0.38, 0.14], [0.36, -0.38], [0.58, -0.26]],
    sightlines: [
      ['月洞门框荷池竹影', '框景', [-0.24, 1.65, 0.06], [0.56, 2.4, -0.02], '穿过侧园月洞，碧荷清池、太湖峰与竹径山亭完整框现。'],
      ['荷风轩南眺荷池橘林', '对景', [0.36, 2.2, -0.4], [0.38, 2.0, 0.42], '荷风轩南越清荷石桥望向橘林短廊。'],
      ['竹径山亭回眺明清瓦', '借景', [0.62, 3.4, -0.34], [-0.48, 2.8, 0.0], '登后坡竹径山亭西眺宝俭堂素朴明清瓦海。'],
    ],
    viewpoints: [
      { name: '月洞门框荷池竹影', subtitle: '侧园框景', description: '由西门轴线望入宝俭堂与东侧荷池竹石花园。', cam: [-1.15, 1.65, 0.0], look: [0.05, 2.2, 0.05], mode: 'framing' },
      { name: '竹径山亭俯古瓦', subtitle: '登坡远眺', description: '自东坡竹径山亭俯瞰荷池与宝俭堂正宅。', cam: [0.74, 6.8, -0.58], look: [-0.15, 2.0, 0.1], mode: 'viewpoint' },
      { name: '荷风轩窗赏瘦峰', subtitle: '静轩清景', description: '立于荷风轩前廊平望荷池石桥与太湖峰峦。', cam: [0.22, 2.4, -0.38], look: [0.45, 2.0, 0.2], mode: 'viewpoint' },
    ],
  },

  // 46. 东山雕花楼 — iconic 春在楼 carved multi-jin courtyard_hall + rear miniature curved pool
  'dongshan-diaohualou': {
    gridSize: 22,
    baseCell: 'paving',
    timber: 'vermilion',
    lattice: 'begonia',
    rockery: '太湖石',
    gatePlaque: '春在楼',
    mounds: [[0.48, -0.54, 0.22, 0.18, 0.12]],
    waters: [['e', -0.04, -0.46, 0.42, 0.22, 0.14]],
    dryPatches: [
      ['moss', -0.52, -0.52, 0.28, 0.24],
      ['moss', 0.5, -0.5, 0.26, 0.22],
      ['moss', -0.54, 0.52, 0.24, 0.22],
      ['moss', 0.54, 0.52, 0.24, 0.22],
    ],
    structs: [
      ['tower', 0.0, 0.04, 180, '春在楼（雕花主楼）', '春在楼', { scale: 1.02, variant: 'courtyard_hall' }],
      ['hall_main', 0.0, 0.62, 180, '紫金门厅', '江南第一楼', { scale: 0.94, variant: 'courtyard_hall', timber: 'chestnut' }],
      ['pavilion_half', 0.72, -0.46, -90, '赏春半亭', '花落春仍在', { scale: 0.86, timber: 'chestnut' }],
    ],
    passages: [
      ['gate_begonia', 0.0, 0.34, 0, '鸿禧双面砖雕门楼', '鸿禧', 0.94],
      ['corridor_straight', -0.72, 0.04, 90, '西彩玻厢房廊', undefined, 0.98],
      ['corridor_straight', 0.72, 0.04, -90, '东厢房雕花廊', undefined, 0.98],
      ['bridge_arch', -0.04, -0.44, 12, '春在后园小石桥', undefined, 0.84, 'chestnut'],
    ],
    rocks: [
      ['rock_taihu_peak', 0.46, -0.52, 1.08, undefined, '春在太湖峰'],
      ['rock_scatter', -0.44, -0.44, 0.9],
      ['rock_yellow_hill', 0.56, -0.34, 0.9],
    ],
    flora: [
      ['tree_plum', -0.58, -0.58, 1.12, '西府海棠古梅'],
      ['tree_osmanthus', 0.56, 0.54, 1.12, '百年老丹桂'],
      ['tree_pine', -0.56, 0.54, 1.12, '古罗汉松'],
      ['bamboo_grove', -0.68, -0.3, 1.08],
      ['tree_maple', 0.22, -0.68, 1.08],
      ['bamboo_grove', 0.68, 0.36, 1.08, '庭隅修竹'],
    ],
    lotus: [
      [-0.16, -0.46, 0.94],
      [0.1, -0.46, 0.92],
    ],
    ornaments: [
      ['lantern_stone', -0.2, 0.46],
      ['lantern_stone', 0.2, 0.46],
      ['stone_table', -0.46, -0.52],
    ],
    tour: [[0, 0.8], [0, 0.46], [0, 0.34], [0, 0.22], [-0.46, -0.24], [-0.04, -0.44], [0.56, -0.42]],
    sightlines: [
      ['鸿禧门楼框春在雕花楼', '框景', [0.0, 1.65, 0.52], [0.0, 3.4, 0.04], '穿过双面镂空鸿禧砖雕门楼，金碧春在楼巍然入框。'],
      ['春在楼北望后园曲池', '对景', [0.0, 2.6, -0.14], [-0.04, 2.0, -0.44], '春在楼北檐俯瞰精雅微缩曲池、太湖峰与赏春半亭。'],
      ['赏春半亭回瞻雕花北檐', '对景', [0.72, 2.2, -0.46], [0.0, 3.2, 0.04], '后花园赏春半亭西眺春在楼繁华檐角。'],
    ],
    viewpoints: [
      { name: '二层雕廊框鸿禧门', subtitle: '国宝框景', description: '透过南门与鸿禧砖雕门楼望向金雕春在楼。', cam: [0.0, 1.65, 1.15], look: [0.0, 2.8, 0.05], mode: 'framing' },
      { name: '天井仰瞻倒挂花篮', subtitle: '四雕震撼', description: '立于中轴天井仰观春在楼四雕绝艺与门楼。', cam: [-0.22, 2.4, 0.28], look: [0.02, 3.2, 0.0], mode: 'viewpoint' },
      { name: '后园半亭回眸春在', subtitle: '园楼清景', description: '高角俯瞰东山雕花楼多进雕刻楼院与北侧后花园。', cam: [0.72, 6.8, -0.68], look: [-0.05, 2.2, 0.05], mode: 'viewpoint' },
    ],
  },

  // 47. 雕花楼（任本堂） — 仁本堂 multi-jin carved tower courtyard_hall + Tangli village wharf & lakeside Taihu shoreline
  'renbentang-diaohualou': {
    gridSize: 32,
    baseCell: 'paving',
    timber: 'chestnut',
    lattice: 'begonia',
    rockery: '太湖石',
    openSide: 'south',
    skipWaterWalls: true,
    gateSide: 'north',
    gatePlaque: '锦绣前程',
    mounds: [[0.46, -0.54, 0.34, 0.24, 0.16]],
    waters: [
      ['r', 0.78, 0.0, 1.0, 1.0],
      ['e', 0.36, 0.12, 0.38, 0.42, 0.14],
    ],
    dryPatches: [['moss', 0.56, -0.56, 0.26, 0.22]],
    dryRects: [['paving', 0.76, 0.14, 0.92, 0.32]],
    structs: [
      ['hall_mandarin', -0.48, 0.1, 180, '仁本堂雕花正楼', '仁本堂', { scale: 1.12, variant: 'courtyard_hall', timber: 'nanmu' }],
      ['tower', -0.48, -0.44, 0, '百鸟朝凤后楼', '百鸟朝凤', { scale: 1.04, variant: 'courtyard_hall' }],
      ['pavilion_square', -0.48, 0.54, 180, '徐氏宗族古戏台', '古戏楼', { scale: 0.98, timber: 'vermilion' }],
      ['pavilion_square', -0.54, 0.82, 180, '堂里古村太湖水埠', '堂里古埠', { scale: 0.94 }],
      ['tower', 0.52, -0.56, -25, '望湖高阁', '望湖阁', { scale: 1.08, yOff: 0.95 }],
      ['waterside_lounge', 0.64, 0.22, -90, '堂里临水轩', '西山雕花', { scale: 0.96 }],
    ],
    passages: [
      ['gate_begonia', -0.48, 0.34, 0, '锦绣前程砖雕门楼', '锦绣前程', 0.98],
      ['gate_moon', -0.04, 0.04, 90, '大花园月洞门', '仁孝为本', 0.98],
      ['wall_lattice', -0.04, -0.44, 90, '雕楼花园隔墙', undefined, 0.98],
      ['bridge_zigzag', 0.36, 0.14, 14, '西山大湖九曲桥', undefined, 1.06],
      ['corridor_straight', 0.74, -0.16, -90, '百米雕花水廊', undefined, 1.12],
      ['corridor_straight', -0.76, -0.12, 90, '西备弄长廊', undefined, 1.12],
    ],
    rocks: [
      ['rock_taihu_peak', 0.3, -0.44, 1.24, undefined, '西山巨石峰林·主'],
      ['rock_cave', 0.62, -0.34, 1.18, undefined, '堂里石洞峰林'],
      ['rock_taihu_peak', 0.16, 0.44, 1.12],
    ],
    flora: [
      ['tree_maple', -0.72, -0.66, 1.24, '三百年古银杏'],
      ['tree_pine', 0.72, -0.68, 1.24, '西山古樟松'],
      ['tree_osmanthus', 0.16, -0.68, 1.2, '百年老丹桂'],
      ['tree_magnolia', -0.22, 0.56, 1.16, '大龄古紫藤'],
      ['tree_willow', 0.12, 0.66, 1.18, '堂里湖岸垂柳'],
      ['tree_plum', 0.7, 0.54, 1.14, '青种枇杷古梅'],
      ['bamboo_grove', -0.24, -0.68, 1.18],
    ],
    lotus: [
      [0.24, -0.06, 1.2],
      [0.46, 0.28, 1.18],
      [0.22, 0.46, 1.16],
    ],
    ornaments: [
      ['lantern_stone', -0.48, -0.18],
      ['lantern_stone', 0.08, 0.24],
      ['stone_table', 0.52, -0.4],
    ],
    tour: [[-0.54, 0.82], [-0.48, 0.54], [-0.48, 0.34], [-0.48, -0.16], [-0.04, 0.04], [0.36, 0.14], [0.52, -0.38]],
    sightlines: [
      ['百米长廊望仁本雕楼', '框景', [0.64, 2.4, 0.22], [-0.48, 3.6, 0.1], '东园百米长廊隔碧湖九曲桥西望康乾仁本堂重檐雕楼群。'],
      ['北门月洞框雕楼大园', '框景', [0.0, 1.65, -1.14], [0.0, 2.8, 0.1], '北月门框出大花园曲桥、望湖石峰与仁本堂古楼。'],
      ['望湖高阁南吞太湖烟', '借景', [0.52, 5.2, -0.56], [-0.54, 2.4, 0.82], '北坡望湖阁高览1.7万平雕花古楼瓦海与堂里太湖水埠。'],
    ],
    viewpoints: [
      { name: '长廊海棠窗框雕楼', subtitle: '大园框景', description: '自北月门望入西山雕花楼大花园湖桥与仁本堂。', cam: [0.0, 1.65, -1.15], look: [0.0, 2.6, 0.15], mode: 'framing' },
      { name: '锦绣门楼瞻三雕艺', subtitle: '清构震撼', description: '立于西路锦绣前程门楼天井仰望康乾仁本堂与百鸟朝凤楼。', cam: [-0.48, 2.6, 0.44], look: [-0.48, 3.2, -0.2], mode: 'viewpoint' },
      { name: '望湖高阁吞太湖烟', subtitle: '压轴全景', description: '登望湖高阁俯瞰1.7万平米仁本堂大园与太湖水埠。', cam: [0.74, 8.6, -0.72], look: [-0.15, 2.0, 0.18], mode: 'viewpoint' },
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
