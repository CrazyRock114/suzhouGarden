/**
 * Canonical 《园冶》 Suzhou Classical Garden Architecture & Craft Compendium contracts.
 */

import type { ElementKind } from './blueprint';

export interface TypologyExample {
  gardenName: string;
  structureName: string;
  note: string;
}

export interface ArchitectureTypology {
  id: string;
  name: string;
  pinyin: string;
  classicalQuote: string;
  roofForms: string[];
  spatialRole: string;
  structuralFeatures: string[];
  description: string;
  representativeExamples: TypologyExample[];
  elementKind?: ElementKind;
}

export type LatticeCategory = '几何纹' | '植物纹' | '吉祥纹' | '什锦窗';

export interface LatticeMotif {
  id: string;
  name: string;
  category: LatticeCategory;
  symbolism: string;
  description: string;
  craftMaterial: string;
  /** Key used by SVG lattice renderer (e.g. 'ice_crack', 'begonia', 'swastika', 'octagonal', 'rhombus', 'ruyi', 'plum', 'fan', 'vase', 'bamboo') */
  svgPatternKey: string;
  svgPaths?: string[];
  representativeGardens: string[];
}

export interface PavingPattern {
  id: string;
  name: string;
  materials: string[];
  symbolism: string;
  description: string;
  /** Key used by SVG paving pattern renderer (e.g. 'ice_crack', 'crane_deer', 'begonia', 'bubujin', 'coins', 'mat_weave', 'herringbone') */
  svgPatternKey: string;
  drainageNote: string;
  representativeGardens: string[];
}

export type RockeryPrincipleCategory =
  | '选石品鉴'
  | '叠山理法'
  | '理水章法'
  | '叠山名家';

export interface RockeryPrinciple {
  id: string;
  title: string;
  category: RockeryPrincipleCategory;
  keywords: string[];
  classicalQuote?: string;
  description: string;
  stoneOrWaterType: string;
  masterOrCase: string;
  representativeGardens: string[];
}

export type BotanySeasonLabel = '春' | '夏' | '秋' | '冬' | '常青';

export interface SeasonalBotanyItem {
  id: string;
  name: string;
  botanicalName?: string;
  season: BotanySeasonLabel;
  bloomPeriod: string;
  symbolism: string;
  literaryReference: string;
  plantingArrangement: string;
  representativeGardens: string[];
  isAncientTreeHighlight?: boolean;
  accentColor: string;
}

export interface SceneryTechniqueExample {
  gardenName: string;
  spot: string;
  analysis: string;
}

export interface SceneryTechnique {
  id: string;
  name: string;
  pinyin: string;
  classicalPrinciple: string;
  mechanism: string;
  spatialEffect: string;
  examples: SceneryTechniqueExample[];
  /** Key used by diagrammatic visualization (e.g. 'framing', 'leaking', 'borrowing', 'opposite', 'screening', 'suppressing', 'enframing', 'adding', 'dividing', 'reflection') */
  diagramKey: string;
}

export type CraftCategory =
  | '木作'
  | '瓦作'
  | '石作'
  | '砖雕'
  | '油漆彩画'
  | '叠山作'
  | '非遗传承';

export interface CraftTradition {
  id: string;
  name: string;
  category: CraftCategory;
  eraOrigin: string;
  summary: string;
  keyTechniques: string[];
  toolsAndMaterials: string[];
  masterLineage: string;
  representativeWorks: string[];
}

export interface CompendiumData {
  title: string;
  subtitle: string;
  preface: string;
  architectureTypologies: ArchitectureTypology[];
  latticeMotifs: LatticeMotif[];
  pavingPatterns: PavingPattern[];
  rockeryPrinciples: RockeryPrinciple[];
  seasonalBotany: SeasonalBotanyItem[];
  sceneryTechniques: SceneryTechnique[];
  craftTraditions: CraftTradition[];
}
