/**
 * Canonical Suzhou Classical Gardens Museum data contracts.
 * Covers all 108 officially listed gardens across Batches 1–4 of 《苏州园林名录》.
 */

export type GardenBatch = 1 | 2 | 3 | 4;

export type GardenDistrict =
  | '姑苏区'
  | '吴中区'
  | '吴江区'
  | '虎丘区'
  | '相城区'
  | '工业园区'
  | '常熟市'
  | '太仓市'
  | '昆山市'
  | '张家港市';

export type GardenEra = '三国' | '南北朝' | '宋' | '元' | '明' | '清' | '民国' | '现代';

export type HeritageLevel =
  | '世界文化遗产'
  | '全国重点文保'
  | '江苏省文保'
  | '苏州市文保'
  | '名录保护';

export type GardenScale =
  | '大型名园'
  | '中型园林'
  | '小型精园'
  | '宅院园林'
  | '寺观山林';

export type OpenStatus = '对外开放' | '预约开放' | '单位保护' | '修缮维护';

export type SpatialArchetype =
  | '池山绕水'
  | '廊院嵌套'
  | '曲折幽深'
  | '借景山林'
  | '中轴宅园'
  | '双园并置'
  | '贴水精构';

export type RockeryType = '太湖石' | '黄石' | '湖石黄石并用';

/**
 * Curated 3D camera viewpoint or classical framing vantage inside a garden scene.
 */
export interface ScenicViewpoint {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  poeticQuote?: string;
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
  mode: 'viewpoint' | 'framing';
}

export interface GardenCoordinates {
  lat: number;
  lng: number;
}

/**
 * Spatial composition ratios (percentage scale 0–100 summing near 100).
 */
export interface GardenRatios {
  water: number;
  architecture: number;
  greenery: number;
  rockery: number;
}

export interface GardenTimelineEvent {
  year: string;
  event: string;
}

export interface GardenHistoryDossier {
  overview: string;
  founders: string;
  timeline: GardenTimelineEvent[];
  culturalSignificance: string;
}

export interface GardenKeyStructure {
  name: string;
  kind: string;
  description: string;
  highlight?: string;
}

export interface GardenArchitectureDossier {
  overview: string;
  roofStyles: string[];
  keyStructures: GardenKeyStructure[];
  craftHighlights: string[];
}

export interface GardenSignaturePlant {
  name: string;
  season: string;
  symbolism: string;
}

export interface FourSeasonPalette {
  spring: string;
  summer: string;
  autumn: string;
  winter: string;
}

export interface GardenBotanyDossier {
  overview: string;
  signaturePlants: GardenSignaturePlant[];
  ancientTrees: string[];
  fourSeasonPalette: FourSeasonPalette;
}

export interface GardenSceneryTechnique {
  name: string;
  example: string;
}

export interface GardenSceneryDossier {
  overview: string;
  techniques: GardenSceneryTechnique[];
  pavingPatterns: string[];
  latticeMotifs: string[];
  spatialRhythm: string;
}

export interface GardenPlaque {
  text: string;
  location: string;
  meaning: string;
}

export interface GardenCouplet {
  upper: string;
  lower: string;
  location: string;
}

export interface GardenPoem {
  title: string;
  author: string;
  excerpt: string;
}

export interface GardenLiteratureDossier {
  plaques: GardenPlaque[];
  couplets: GardenCouplet[];
  poems: GardenPoem[];
}

export interface GardenZone {
  name: string;
  character: string;
}

export interface GardenLayoutDossier {
  overview: string;
  zones: GardenZone[];
  touringRoute: string[];
  sightlineNotes: string;
}

export interface GardenHydroRockeryDossier {
  overview: string;
  waterSystem: string;
  rockeryMasterwork: string;
  stoneCraft: string;
}

export interface GardenConservationDossier {
  protectionNotes: string;
  craftsmanLineage: string;
  visitingTips: string;
}

/**
 * Eight structured museum encyclopedia dimensions for every Suzhou garden.
 */
export interface GardenDossier {
  history: GardenHistoryDossier;
  architecture: GardenArchitectureDossier;
  botany: GardenBotanyDossier;
  scenery: GardenSceneryDossier;
  literature: GardenLiteratureDossier;
  layout: GardenLayoutDossier;
  hydroRockery: GardenHydroRockeryDossier;
  conservation: GardenConservationDossier;
}

export interface GardenRecord {
  id: string;
  name: string;
  pinyin: string;
  alias?: string;
  batch: GardenBatch;
  district: GardenDistrict;
  address: string;
  coordinates: GardenCoordinates;
  era: GardenEra;
  foundedYear: string;
  areaSqm: number;
  heritageLevel: HeritageLevel;
  isWorldHeritage: boolean;
  isFlagship: boolean;
  scale: GardenScale;
  openStatus: OpenStatus;
  spatialArchetype: SpatialArchetype;
  rockeryType: RockeryType;
  ratios: GardenRatios;
  tagline: string;
  summary: string;
  dossier: GardenDossier;
  scenicViewpoints: ScenicViewpoint[];
  blueprintSeed: number;
  colorAccent: string;
}

export interface GardenFilterCriteria {
  query: string;
  batch: GardenBatch | 'all';
  district: GardenDistrict | 'all';
  era: GardenEra | 'all';
  heritageLevel: HeritageLevel | 'all';
  scale: GardenScale | 'all';
  openStatus: OpenStatus | 'all';
  archetype: SpatialArchetype | 'all';
  onlyWorldHeritage: boolean;
  onlyFlagship: boolean;
  sortBy: 'default' | 'area_desc' | 'area_asc' | 'batch' | 'era' | 'name';
}
