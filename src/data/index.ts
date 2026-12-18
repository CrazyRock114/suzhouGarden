import type {
  GardenBatch,
  GardenDistrict,
  GardenEra,
  GardenFilterCriteria,
  GardenRecord,
  HeritageLevel,
  SpatialArchetype,
} from '../types/garden';
import { HERITAGE_NINE_RECORDS, loadClassicFlagshipRecords } from './gardensHeritage';
import { loadRegistryGardens } from './gardensRegistry';
import {
  OFFICIAL_UNESCO9_LANDMARKS,
  VERIFIED_PHOTO_REFS,
  type OfficialGardenLandmarks,
  type OfficialLandmarkItem,
  type VerifiedPhotoRef,
} from './officialLandmarks';

export {
  HERITAGE_NINE_RECORDS,
  loadClassicFlagshipRecords,
  loadRegistryGardens,
  OFFICIAL_UNESCO9_LANDMARKS,
  VERIFIED_PHOTO_REFS,
};
export type { OfficialGardenLandmarks, OfficialLandmarkItem, VerifiedPhotoRef };

const ERA_ORDER: Record<GardenEra, number> = {
  三国: 1,
  南北朝: 2,
  宋: 3,
  元: 4,
  明: 5,
  清: 6,
  民国: 7,
  现代: 8,
};

/**
 * 《苏州园林名录》（第一至四批）官方园林总计108座与各批次法定数量
 */
export const TOTAL_OFFICIAL_GARDENS = 108;
export const OFFICIAL_BATCH_COUNTS: Record<GardenBatch, number> = {
  1: 33,
  2: 26,
  3: 31,
  4: 18,
};

/**
 * 全部108座《苏州园林名录》（第一至四批）官方正式园林实时数据集
 * 首屏同步初始化为9座世界文化遗产名园，完整名录按需异步注入（UNESCO 9 + Classic Flagship 24 + Batch 1-2 28 + Batch 3-4 47 = 108）
 */
export const ALL_GARDENS: GardenRecord[] = [...HERITAGE_NINE_RECORDS];

/**
 * 按唯一 ID 索引已加载的苏州园林（随全量名录水合动态充实）
 */
export const GARDEN_BY_ID: Record<string, GardenRecord> = {};

/**
 * 按官方中文园名（及别名简写）快速检索园林（随全量名录水合动态充实）
 */
export const GARDEN_BY_NAME: Record<string, GardenRecord> = {};

function indexGardenRecord(garden: GardenRecord): void {
  GARDEN_BY_ID[garden.id] = garden;
  GARDEN_BY_NAME[garden.name] = garden;
  if (garden.alias) {
    for (const part of garden.alias.split(/[·、/]/)) {
      const cleaned = part.trim();
      if (cleaned && !GARDEN_BY_NAME[cleaned]) {
        GARDEN_BY_NAME[cleaned] = garden;
      }
    }
  }
}

for (const garden of ALL_GARDENS) {
  indexGardenRecord(garden);
}

/**
 * 联合国教科文组织世界文化遗产九大名园（首屏同步可用）
 */
export const HERITAGE_NINE: GardenRecord[] = HERITAGE_NINE_RECORDS;

/**
 * 33座深度图志旗舰名园（初始包含世遗9园，水合完成后原地扩充至全部33座）
 */
export const FLAGSHIP_GARDENS: GardenRecord[] = [...HERITAGE_NINE_RECORDS];

let catalogHydrated = false;
let catalogLoading = false;
let catalogHydrationPromise: Promise<GardenRecord[]> | null = null;
const hydrationListeners = new Set<() => void>();

function notifyCatalogHydration(): void {
  for (const listener of Array.from(hydrationListeners)) {
    try {
      listener();
    } catch {
      // Keep notifying remaining listeners if one subscriber fails
    }
  }
}

export function isCatalogHydrated(): boolean {
  return catalogHydrated;
}

export function isCatalogLoading(): boolean {
  return catalogLoading;
}

export function subscribeCatalogHydration(listener: () => void): () => void {
  hydrationListeners.add(listener);
  return () => {
    hydrationListeners.delete(listener);
  };
}

export function getAllGardensSync(): GardenRecord[] {
  return ALL_GARDENS;
}

export function getGardenByIdSync(id: string): GardenRecord | undefined {
  return GARDEN_BY_ID[id];
}

/**
 * 异步加载完整108座《苏州园林名录》（24座历代经典名园 + 75座名录园林）
 * 单例幂等；加载完成后按规范顺序（世遗9 + 经典旗舰24 + 批次1-2 28 + 批次3-4 47）原地更新缓存并通知订阅者。
 */
export function loadFullGardensCatalog(): Promise<GardenRecord[]> {
  if (catalogHydrated) {
    return Promise.resolve(ALL_GARDENS);
  }
  if (!catalogHydrationPromise) {
    catalogLoading = true;
    notifyCatalogHydration();
    catalogHydrationPromise = Promise.all([
      loadClassicFlagshipRecords(),
      loadRegistryGardens(),
    ])
      .then(([classicFlagships, registryGardens]) => {
        const seen = new Set<string>();
        const canonical: GardenRecord[] = [];
        const flagshipCanonical: GardenRecord[] = [];

        for (const garden of [...HERITAGE_NINE_RECORDS, ...classicFlagships]) {
          if (!seen.has(garden.id)) {
            seen.add(garden.id);
            canonical.push(garden);
            flagshipCanonical.push(garden);
          }
        }
        for (const garden of registryGardens) {
          if (!seen.has(garden.id)) {
            seen.add(garden.id);
            canonical.push(garden);
          }
        }

        ALL_GARDENS.splice(0, ALL_GARDENS.length, ...canonical);
        FLAGSHIP_GARDENS.splice(0, FLAGSHIP_GARDENS.length, ...flagshipCanonical);

        for (const key of Object.keys(GARDEN_BY_ID)) {
          delete GARDEN_BY_ID[key];
        }
        for (const key of Object.keys(GARDEN_BY_NAME)) {
          delete GARDEN_BY_NAME[key];
        }
        for (const garden of ALL_GARDENS) {
          indexGardenRecord(garden);
        }

        catalogHydrated = true;
        catalogLoading = false;
        notifyCatalogHydration();
        return ALL_GARDENS;
      })
      .catch((err) => {
        catalogLoading = false;
        catalogHydrationPromise = null;
        notifyCatalogHydration();
        throw err;
      });
  }
  return catalogHydrationPromise;
}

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
 * 异步按园名或别名查找园林记录（若尚未水合则自动拉取完整108园名录后再检索）
 */
export async function getGardenByNameAsync(name: string): Promise<GardenRecord | undefined> {
  const immediate = getGardenByName(name);
  if (immediate || catalogHydrated) {
    return immediate;
  }
  await loadFullGardensCatalog();
  return getGardenByName(name);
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
  const byEra: Record<GardenEra, number> = {
    三国: 0,
    南北朝: 0,
    宋: 0,
    元: 0,
    明: 0,
    清: 0,
    民国: 0,
    现代: 0,
  };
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
