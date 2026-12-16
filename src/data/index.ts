import type {
  GardenBatch,
  GardenDistrict,
  GardenEra,
  GardenFilterCriteria,
  GardenRecord,
  HeritageLevel,
  SpatialArchetype,
} from '../types/garden';
import {
  FLAGSHIP_GARDEN_RECORDS,
  HERITAGE_NINE_RECORDS,
  CLASSIC_FLAGSHIP_RECORDS,
} from './gardensHeritage';
import { REGISTRY_GARDEN_RECORDS } from './gardensRegistry';
import { COMPENDIUM_DATA } from './compendium';

export { COMPENDIUM_DATA };
export { HERITAGE_NINE_RECORDS, CLASSIC_FLAGSHIP_RECORDS, FLAGSHIP_GARDEN_RECORDS, REGISTRY_GARDEN_RECORDS };

const ERA_ORDER: Record<GardenEra, number> = {
  宋: 1,
  元: 2,
  明: 3,
  清: 4,
  民国: 5,
  现代: 6,
};

/**
 * 全部108座《苏州园林名录》（第一至四批）官方正式园林完整数据集
 * 排序规则：世界文化遗产优先，其次旗舰名园，再次按批次与面积递减
 */
export const ALL_GARDENS: GardenRecord[] = [
  ...FLAGSHIP_GARDEN_RECORDS,
  ...REGISTRY_GARDEN_RECORDS,
];

/**
 * 按唯一 ID 索引全部108座苏州园林
 */
export const GARDEN_BY_ID: Record<string, GardenRecord> = Object.fromEntries(
  ALL_GARDENS.map((garden) => [garden.id, garden]),
);

/**
 * 按官方中文园名（及别名简写）快速检索园林
 */
export const GARDEN_BY_NAME: Record<string, GardenRecord> = ALL_GARDENS.reduce<
  Record<string, GardenRecord>
>((acc, garden) => {
  acc[garden.name] = garden;
  if (garden.alias) {
    for (const part of garden.alias.split(/[·、/]/)) {
      const cleaned = part.trim();
      if (cleaned && !acc[cleaned]) {
        acc[cleaned] = garden;
      }
    }
  }
  return acc;
}, {});

/**
 * 联合国教科文组织世界文化遗产九大名园
 */
export const HERITAGE_NINE: GardenRecord[] = HERITAGE_NINE_RECORDS;

/**
 * 33座深度图志旗舰名园（含世遗九园 + 24座历代经典名园）
 */
export const FLAGSHIP_GARDENS: GardenRecord[] = FLAGSHIP_GARDEN_RECORDS;

/**
 * 默认百园检索条件
 */
export const DEFAULT_GARDEN_FILTER: GardenFilterCriteria = {
  query: '',
  batch: 'all',
  district: 'all',
  era: 'all',
  heritageLevel: 'all',
  scale: 'all',
  openStatus: 'all',
  archetype: 'all',
  onlyWorldHeritage: false,
  onlyFlagship: false,
  sortBy: 'default',
};

/**
 * 根据园名或别名查找对应园林记录（用于《园冶》图谱一键跳转名园）
 */
export function getGardenByName(name: string): GardenRecord | undefined {
  const trimmed = name.trim();
  if (!trimmed) return undefined;
  if (GARDEN_BY_NAME[trimmed]) return GARDEN_BY_NAME[trimmed];
  return ALL_GARDENS.find(
    (g) =>
      g.name.includes(trimmed) ||
      trimmed.includes(g.name) ||
      (g.alias && g.alias.includes(trimmed)),
  );
}

/**
 * 多维度检索与排序百园全录
 */
export function filterGardens(
  gardens: GardenRecord[],
  criteria: Partial<GardenFilterCriteria>,
): GardenRecord[] {
  const f: GardenFilterCriteria = { ...DEFAULT_GARDEN_FILTER, ...criteria };
  const q = f.query.trim().toLowerCase();

  const filtered = gardens.filter((g) => {
    if (f.batch !== 'all' && g.batch !== f.batch) return false;
    if (f.district !== 'all' && g.district !== f.district) return false;
    if (f.era !== 'all' && g.era !== f.era) return false;
    if (f.heritageLevel !== 'all' && g.heritageLevel !== f.heritageLevel) return false;
    if (f.scale !== 'all' && g.scale !== f.scale) return false;
    if (f.openStatus !== 'all' && g.openStatus !== f.openStatus) return false;
    if (f.archetype !== 'all' && g.spatialArchetype !== f.archetype) return false;
    if (f.onlyWorldHeritage && !g.isWorldHeritage) return false;
    if (f.onlyFlagship && !g.isFlagship) return false;

    if (q) {
      const searchable = [
        g.name,
        g.pinyin,
        g.alias ?? '',
        g.district,
        g.address,
        g.era,
        g.foundedYear,
        g.tagline,
        g.summary,
        g.spatialArchetype,
        g.rockeryType,
        g.dossier.history.founders,
        ...g.dossier.architecture.keyStructures.map((s) => s.name),
        ...g.dossier.literature.plaques.map((p) => p.text),
        ...g.dossier.botany.signaturePlants.map((p) => p.name),
      ]
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(q)) return false;
    }

    return true;
  });

  if (f.sortBy === 'default') return filtered;

  return [...filtered].sort((a, b) => {
    switch (f.sortBy) {
      case 'area_desc':
        return b.areaSqm - a.areaSqm;
      case 'area_asc':
        return a.areaSqm - b.areaSqm;
      case 'batch':
        return a.batch - b.batch || b.areaSqm - a.areaSqm;
      case 'era':
        return ERA_ORDER[a.era] - ERA_ORDER[b.era] || a.batch - b.batch;
      case 'name':
        return a.pinyin.localeCompare(b.pinyin);
      default:
        return 0;
    }
  });
}

export function getGardensByBatch(batch: GardenBatch): GardenRecord[] {
  return ALL_GARDENS.filter((g) => g.batch === batch);
}

export function getGardensByDistrict(district: GardenDistrict): GardenRecord[] {
  return ALL_GARDENS.filter((g) => g.district === district);
}

/**
 * 推荐同区域、同空间范式或同时代的相关苏州园林
 */
export function getRelatedGardens(gardenId: string, limit = 4): GardenRecord[] {
  const target = GARDEN_BY_ID[gardenId];
  if (!target) return HERITAGE_NINE.slice(0, limit);

  return ALL_GARDENS.filter((g) => g.id !== gardenId)
    .map((g) => {
      let score = 0;
      if (g.spatialArchetype === target.spatialArchetype) score += 3;
      if (g.district === target.district) score += 2;
      if (g.era === target.era) score += 2;
      if (g.rockeryType === target.rockeryType) score += 1;
      if (g.isWorldHeritage) score += 1.5;
      if (g.isFlagship) score += 0.5;
      return { garden: g, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.garden);
}

export interface GardenAggregateStats {
  total: number;
  worldHeritageCount: number;
  flagshipCount: number;
  openCount: number;
  totalAreaSqm: number;
  byBatch: Record<GardenBatch, number>;
  byDistrict: Partial<Record<GardenDistrict, number>>;
  byEra: Record<GardenEra, number>;
  byHeritageLevel: Record<HeritageLevel, number>;
  byArchetype: Record<SpatialArchetype, number>;
  averageRatios: {
    water: number;
    architecture: number;
    greenery: number;
    rockery: number;
  };
}

/**
 * 统计百园全录（或任意筛选子集）的批次、区域、朝代、文保等级及空间均值指标
 */
export function getGardenStats(gardens: GardenRecord[] = ALL_GARDENS): GardenAggregateStats {
  const byBatch: Record<GardenBatch, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const byDistrict: Partial<Record<GardenDistrict, number>> = {};
  const byEra: Record<GardenEra, number> = { 宋: 0, 元: 0, 明: 0, 清: 0, 民国: 0, 现代: 0 };
  const byHeritageLevel: Record<HeritageLevel, number> = {
    世界文化遗产: 0,
    全国重点文保: 0,
    江苏省文保: 0,
    苏州市文保: 0,
    名录保护: 0,
  };
  const byArchetype: Record<SpatialArchetype, number> = {
    池山绕水: 0,
    廊院嵌套: 0,
    曲折幽深: 0,
    借景山林: 0,
    中轴宅园: 0,
    双园并置: 0,
    贴水精构: 0,
  };

  let worldHeritageCount = 0;
  let flagshipCount = 0;
  let openCount = 0;
  let totalAreaSqm = 0;
  let sumWater = 0;
  let sumArch = 0;
  let sumGreen = 0;
  let sumRock = 0;

  for (const g of gardens) {
    byBatch[g.batch] += 1;
    byDistrict[g.district] = (byDistrict[g.district] ?? 0) + 1;
    byEra[g.era] += 1;
    byHeritageLevel[g.heritageLevel] += 1;
    byArchetype[g.spatialArchetype] += 1;
    if (g.isWorldHeritage) worldHeritageCount += 1;
    if (g.isFlagship) flagshipCount += 1;
    if (g.openStatus === '对外开放' || g.openStatus === '预约开放') openCount += 1;
    totalAreaSqm += g.areaSqm;
    sumWater += g.ratios.water;
    sumArch += g.ratios.architecture;
    sumGreen += g.ratios.greenery;
    sumRock += g.ratios.rockery;
  }

  const n = Math.max(gardens.length, 1);

  return {
    total: gardens.length,
    worldHeritageCount,
    flagshipCount,
    openCount,
    totalAreaSqm,
    byBatch,
    byDistrict,
    byEra,
    byHeritageLevel,
    byArchetype,
    averageRatios: {
      water: Math.round(sumWater / n),
      architecture: Math.round(sumArch / n),
      greenery: Math.round(sumGreen / n),
      rockery: Math.round(sumRock / n),
    },
  };
}
