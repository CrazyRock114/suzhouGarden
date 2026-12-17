/**
 * Canonical 3D Blueprint, Viewport, Architectural Deconstruction, and Studio contracts.
 */

import type { RockeryType, ScenicViewpoint } from './garden';

export type TerrainCellType =
  | 'ground'
  | 'water'
  | 'path'
  | 'paving'
  | 'moss'
  | 'mound';

export type ArchitecturalLayer =
  | 'terrain'
  | 'rockery'
  | 'walls'
  | 'corridors'
  | 'buildings'
  | 'flora';

export type ElementCategory =
  | 'building'
  | 'corridor'
  | 'wall'
  | 'bridge'
  | 'rockery'
  | 'flora'
  | 'ornament';

export type ElementKind =
  | 'hall_main'
  | 'hall_mandarin'
  | 'study'
  | 'pavilion_hex'
  | 'pavilion_square'
  | 'pavilion_fan'
  | 'pavilion_half'
  | 'tower'
  | 'waterside_lounge'
  | 'stone_boat'
  | 'corridor_straight'
  | 'corridor_corner'
  | 'corridor_water'
  | 'bridge_zigzag'
  | 'bridge_arch'
  | 'stepping_stones'
  | 'wall_white'
  | 'gate_moon'
  | 'gate_begonia'
  | 'wall_lattice'
  | 'rock_taihu_peak'
  | 'rock_yellow_hill'
  | 'rock_cave'
  | 'rock_scatter'
  | 'tree_pine'
  | 'tree_willow'
  | 'tree_maple'
  | 'bamboo_grove'
  | 'tree_plum'
  | 'tree_magnolia'
  | 'tree_osmanthus'
  | 'plant_banana'
  | 'lotus_pond'
  | 'lantern_stone'
  | 'stone_table';

export type RoofStyle = 'xieshan' | 'yingshan' | 'juanpeng' | 'zuanjian';

export type TimberFinish = 'chestnut' | 'vermilion' | 'nanmu';

export type LatticePattern =
  | 'ice_crack'
  | 'begonia'
  | 'swastika'
  | 'rhombus'
  | 'octagonal';

export interface ElementStructuralSpec {
  roof: string;
  timber: string;
  lattice: string;
  foundation: string;
}

export interface GardenElement {
  id: string;
  kind: ElementKind;
  category: ElementCategory;
  layer: ArchitecturalLayer;
  name: string;
  label?: string;
  x: number;
  z: number;
  yOffset?: number;
  rotation: number;
  scale: number;
  roofStyle?: RoofStyle;
  timberFinish?: TimberFinish;
  latticePattern?: LatticePattern;
  plaqueText?: string;
  coupletUpper?: string;
  coupletLower?: string;
  hasDougong?: boolean;
  rockeryType?: RockeryType;
  architecturalNote?: string;
  structuralSpec?: ElementStructuralSpec;
  visualVariant?:
    | 'subo_geometric'
    | 'subo_sliced_stone'
    | 'pagoda'
    | 'cloud_wall'
    | 'courtyard_hall'
    | 'blue_glass_mandarin'
    | 'floating_boat_tuisiyuan'
    | 'labyrinth_grotto'
    | 'carved_atrium_hall'
    | 'republican_villa'
    | 'stone_paifang'
    | 'wisteria_arbor'
    | 'sutra_pillar'
    | 'nanmu_grand_hall';
}

export type SightlineTechnique = '框景' | '对景' | '借景' | '漏景' | '夹景';

export interface SightlineVector {
  id: string;
  label: string;
  technique: SightlineTechnique;
  from: [number, number, number];
  to: [number, number, number];
  description: string;
}

export interface GardenBlueprint {
  id: string;
  gardenId?: string;
  name: string;
  author?: string;
  geoContext?: { lat: number; lng: number; district?: string };
  gridSize: number;
  cellSize: number;
  terrain: TerrainCellType[][];
  elements: GardenElement[];
  sightlines: SightlineVector[];
  tourPath: [number, number][];
  viewpoints: ScenicViewpoint[];
  updatedAt?: string;
}

export type CameraMode =
  | 'orbit'
  | 'first_person'
  | 'viewpoint'
  | 'framing'
  | 'plan'
  | 'isometric';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type TimeOfDay = 'morning' | 'noon' | 'sunset' | 'night';

export type Weather = 'clear' | 'mist' | 'rain' | 'snow';

export interface AtmosphereState {
  season: Season;
  timeOfDay: TimeOfDay;
  weather: Weather;
}

export interface BuildingDissection {
  roof: boolean;
  timber: boolean;
  lattice: boolean;
  foundation: boolean;
  explode: number;
}

export interface DeconstructState {
  enabled: boolean;
  layerExplosion: number;
  visibleLayers: Record<ArchitecturalLayer, boolean>;
  layerOpacity: Record<ArchitecturalLayer, number>;
  hiddenElementIds: string[];
  selectedElementId: string | null;
  buildingDissection: BuildingDissection;
  showSightlines: boolean;
  showTourPath: boolean;
}

export type StudioTool = 'select' | 'paint_terrain' | 'place_element' | 'erase';

export interface GardenMetricGrade {
  label: string;
  score: number;
  ideal: string;
  status: 'optimal' | 'good' | 'improve';
}

export interface GardenDesignMetrics {
  overallScore: number;
  waterRatio: number;
  buildingRatio: number;
  greeneryRatio: number;
  rockeryScore: number;
  framingScore: number;
  fourSeasonScore: number;
  elementCount: number;
  grades: GardenMetricGrade[];
  critique: string[];
}

export interface SavedCustomGarden {
  id: string;
  name: string;
  description: string;
  baseGardenId?: string;
  baseGardenName?: string;
  createdAt: string;
  updatedAt: string;
  blueprint: GardenBlueprint;
}

export interface ElementCatalogItem {
  kind: ElementKind;
  name: string;
  category: ElementCategory;
  layer: ArchitecturalLayer;
  summary: string;
  defaultScale: number;
  defaultRoofStyle?: RoofStyle;
  defaultTimberFinish?: TimberFinish;
  defaultLatticePattern?: LatticePattern;
  defaultRockeryType?: RockeryType;
  structuralSpec?: ElementStructuralSpec;
  visualVariant?:
    | 'subo_geometric'
    | 'subo_sliced_stone'
    | 'pagoda'
    | 'cloud_wall'
    | 'courtyard_hall'
    | 'blue_glass_mandarin'
    | 'floating_boat_tuisiyuan'
    | 'labyrinth_grotto'
    | 'carved_atrium_hall'
    | 'republican_villa'
    | 'stone_paifang'
    | 'wisteria_arbor'
    | 'sutra_pillar'
    | 'nanmu_grand_hall';
}
