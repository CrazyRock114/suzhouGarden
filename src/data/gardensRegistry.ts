import type {
  GardenBatch,
  GardenDistrict,
  GardenEra,
  GardenRecord,
  GardenScale,
  HeritageLevel,
  OpenStatus,
  RockeryType,
  ScenicViewpoint,
  SpatialArchetype,
} from '../types/garden';

/**
 * Compact, strictly typed specification for each of the 75 registry gardens
 * completing the 108 officially listed gardens across Batches 1–4 of 《苏州园林名录》.
 * Every field carries bespoke historical, architectural, botanical, and literary content.
 */
export interface RegistryGardenSpec {
  id: string;
  name: string;
  pinyin: string;
  alias?: string;
  batch: GardenBatch;
  district: GardenDistrict;
  address: string;
  coordinates: [number, number];
  era: GardenEra;
  foundedYear: string;
  areaSqm: number;
  heritageLevel: HeritageLevel;
  scale: GardenScale;
  openStatus: OpenStatus;
  spatialArchetype: SpatialArchetype;
  rockeryType: RockeryType;
  ratios: [number, number, number, number]; // [water, architecture, greenery, rockery] summing to 100
  tagline: string;
  summary: string;
  blueprintSeed: number;
  colorAccent: string;

  // 1. 历史沿革
  founders: string;
  historyOverview: string;
  timeline: [string, string][];
  culturalSignificance: string;

  // 2. 建筑形制
  archOverview: string;
  roofStyles: string[];
  structures: [string, string, string, string?][];
  craftHighlights: string[];

  // 3. 花木配置
  botanyOverview: string;
  plants: [string, string, string][];
  ancientTrees: string[];
  seasons: [string, string, string, string];

  // 4. 造景艺术
  sceneryOverview: string;
  techniques: [string, string][];
  pavingPatterns: string[];
  latticeMotifs: string[];
  spatialRhythm: string;

  // 5. 匾额楹联与诗词
  plaques: [string, string, string][];
  couplets: [string, string, string][];
  poems: [string, string, string][];

  // 6. 空间格局与游线
  layoutOverview: string;
  zones: [string, string][];
  touringRoute: string[];
  sightlineNotes: string;

  // 7. 叠山理水
  hydroOverview: string;
  waterSystem: string;
  rockeryMasterwork: string;
  stoneCraft: string;

  // 8. 保护与游览
  protectionNotes: string;
  craftsmanLineage: string;
  visitingTips: string;

  // 3D 视点与框景
  viewpoints: [
    string, // name
    string, // subtitle
    string, // description
    string, // poeticQuote
    [number, number, number], // cameraPos
    [number, number, number], // lookAt
    'viewpoint' | 'framing', // mode
  ][];
}

export function buildRegistryGarden(spec: RegistryGardenSpec): GardenRecord {
  const [lat, lng] = spec.coordinates;
  const [water, architecture, greenery, rockery] = spec.ratios;
  const [spring, summer, autumn, winter] = spec.seasons;

  const scenicViewpoints: ScenicViewpoint[] = spec.viewpoints.map(
    ([name, subtitle, description, poeticQuote, cameraPos, lookAt, mode], idx) => ({
      id: `${spec.id}-vp-${idx + 1}`,
      name,
      subtitle,
      description,
      poeticQuote,
      cameraPos,
      lookAt,
      mode,
    }),
  );

  return {
    id: spec.id,
    name: spec.name,
    pinyin: spec.pinyin,
    ...(spec.alias ? { alias: spec.alias } : {}),
    batch: spec.batch,
    district: spec.district,
    address: spec.address,
    coordinates: { lat, lng },
    era: spec.era,
    foundedYear: spec.foundedYear,
    areaSqm: spec.areaSqm,
    heritageLevel: spec.heritageLevel,
    isWorldHeritage: false,
    isFlagship: false,
    scale: spec.scale,
    openStatus: spec.openStatus,
    spatialArchetype: spec.spatialArchetype,
    rockeryType: spec.rockeryType,
    ratios: { water, architecture, greenery, rockery },
    tagline: spec.tagline,
    summary: spec.summary,
    blueprintSeed: spec.blueprintSeed,
    colorAccent: spec.colorAccent,
    dossier: {
      history: {
        overview: spec.historyOverview,
        founders: spec.founders,
        timeline: spec.timeline.map(([year, event]) => ({ year, event })),
        culturalSignificance: spec.culturalSignificance,
      },
      architecture: {
        overview: spec.archOverview,
        roofStyles: spec.roofStyles,
        keyStructures: spec.structures.map(([name, kind, description, highlight]) => ({
          name,
          kind,
          description,
          ...(highlight ? { highlight } : {}),
        })),
        craftHighlights: spec.craftHighlights,
      },
      botany: {
        overview: spec.botanyOverview,
        signaturePlants: spec.plants.map(([name, season, symbolism]) => ({
          name,
          season,
          symbolism,
        })),
        ancientTrees: spec.ancientTrees,
        fourSeasonPalette: { spring, summer, autumn, winter },
      },
      scenery: {
        overview: spec.sceneryOverview,
        techniques: spec.techniques.map(([name, example]) => ({ name, example })),
        pavingPatterns: spec.pavingPatterns,
        latticeMotifs: spec.latticeMotifs,
        spatialRhythm: spec.spatialRhythm,
      },
      literature: {
        plaques: spec.plaques.map(([text, location, meaning]) => ({ text, location, meaning })),
        couplets: spec.couplets.map(([upper, lower, location]) => ({ upper, lower, location })),
        poems: spec.poems.map(([title, author, excerpt]) => ({ title, author, excerpt })),
      },
      layout: {
        overview: spec.layoutOverview,
        zones: spec.zones.map(([name, character]) => ({ name, character })),
        touringRoute: spec.touringRoute,
        sightlineNotes: spec.sightlineNotes,
      },
      hydroRockery: {
        overview: spec.hydroOverview,
        waterSystem: spec.waterSystem,
        rockeryMasterwork: spec.rockeryMasterwork,
        stoneCraft: spec.stoneCraft,
      },
      conservation: {
        protectionNotes: spec.protectionNotes,
        craftsmanLineage: spec.craftsmanLineage,
        visitingTips: spec.visitingTips,
      },
    },
    scenicViewpoints,
  };
}

let registryPromise: Promise<GardenRecord[]> | null = null;
let cachedRegistryRecords: GardenRecord[] | null = null;

/**
 * 异步分包加载第1–4批共75座《苏州园林名录》名录园林（Batch 1–2 28座 + Batch 3–4 47座）。
 * 单例幂等缓存；若网络加载失败则自动清空缓存以便重试。
 */
export function loadRegistryGardens(): Promise<GardenRecord[]> {
  if (cachedRegistryRecords) {
    return Promise.resolve(cachedRegistryRecords);
  }
  if (!registryPromise) {
    registryPromise = Promise.all([
      import('./gardensRegistryBatch12'),
      import('./gardensRegistryBatch34'),
    ])
      .then(([b12, b34]) => {
        const merged = [...b12.REGISTRY_BATCH12_RECORDS, ...b34.REGISTRY_BATCH34_RECORDS];
        cachedRegistryRecords = merged;
        return merged;
      })
      .catch((err) => {
        registryPromise = null;
        throw err;
      });
  }
  return registryPromise;
}
