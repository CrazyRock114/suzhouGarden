import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type {
  ArchitecturalLayer,
  AtmosphereState,
  BuildingDissection,
  CameraMode,
  DeconstructState,
  ElementKind,
  GardenBlueprint,
  SavedCustomGarden,
  Season,
  StudioTool,
  TerrainCellType,
  TimeOfDay,
  Weather,
} from '../types/blueprint';
import type { GardenDossier, GardenFilterCriteria, GardenRecord } from '../types/garden';
import {
  HERITAGE_NINE_RECORDS,
  getAllGardensSync,
  isCatalogHydrated,
  isCatalogLoading,
  loadFullGardensCatalog,
  subscribeCatalogHydration,
} from '../data';
import {
  loadSavedGardens,
  tryDeleteCustomGarden,
  trySaveCustomGarden,
} from '../utils/studioStorage';

export type StudioMode = 'build' | 'walk' | 'dissect';
export type StudioInspectorTab = 'inspector' | 'metrics';
export type StudioStarterTemplateId =
  | 'blank_courtyard'
  | 'water_basin'
  | 'mountain_lake';
export type StudioStarterGridSize = 18 | 28 | 40;

export interface StudioHistoryState {
  past: GardenBlueprint[];
  present: GardenBlueprint;
  future: GardenBlueprint[];
}

export interface StudioDraftState {
  initialized: boolean;
  lastHandledNonce: number;
  history: StudioHistoryState | null;
  baseGardenId: string | null;
  baseGardenName: string | null;
  savedEntryId: string | null;
  starterMeta: {
    template: StudioStarterTemplateId;
    gridSize: StudioStarterGridSize;
  } | null;
  studioMode: StudioMode;
  buildCameraMode: CameraMode;
  walkCameraMode: CameraMode;
  walkViewpointIdx: number;
  studioTool: StudioTool;
  terrainBrush: TerrainCellType;
  brushRadius: number;
  placeKind: ElementKind;
  placeRotationDeg: number;
  gridSnap: boolean;
  showGrid: boolean;
  selectedElementId: string | null;
  inspectorTab: StudioInspectorTab;
  showBuildSightlines: boolean;
  studioDeconstruct: DeconstructState;
}

export type MuseumTab =
  | 'overview'
  | 'atlas'
  | 'immerse'
  | 'studio'
  | 'compendium';

export type AtlasViewMode = 'grid' | 'map' | 'timeline' | 'table';

export type ExperienceMode = 'tour' | 'deconstruct' | 'dossier';

export type CompendiumSection =
  | 'architecture'
  | 'lattice'
  | 'paving'
  | 'rockery'
  | 'botany'
  | 'scenery'
  | 'craft';

export interface ArchitecturalLayerMeta {
  id: ArchitecturalLayer;
  label: string;
  subtitle: string;
  color: string;
}

export const ARCHITECTURAL_LAYER_META: ArchitecturalLayerMeta[] = [
  { id: 'terrain', label: '山水地形', subtitle: '水池·花街·微丘', color: '#5C7F84' },
  { id: 'rockery', label: '叠山理石', subtitle: '湖石峰峦·黄石坡岸', color: '#6E787B' },
  { id: 'walls', label: '粉墙漏窗', subtitle: '月洞门·花窗·围墙', color: '#B88B4A' },
  { id: 'corridors', label: '曲廊桥径', subtitle: '复廊·水廊·九曲桥', color: '#8C6245' },
  { id: 'buildings', label: '亭台楼阁', subtitle: '厅堂·水榭·石舫', color: '#A9382C' },
  { id: 'flora', label: '四时花木', subtitle: '松竹梅兰·荷桂枫柳', color: '#4D6E59' },
];

export const DEFAULT_FILTER_CRITERIA: GardenFilterCriteria = {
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

export const DEFAULT_ATMOSPHERE: AtmosphereState = {
  season: 'spring',
  timeOfDay: 'morning',
  weather: 'clear',
};

export const DEFAULT_BUILDING_DISSECTION: BuildingDissection = {
  roof: true,
  timber: true,
  lattice: true,
  foundation: true,
  explode: 0,
};

export const DEFAULT_DECONSTRUCT_STATE: DeconstructState = {
  enabled: false,
  layerExplosion: 0,
  visibleLayers: {
    terrain: true,
    rockery: true,
    walls: true,
    corridors: true,
    buildings: true,
    flora: true,
  },
  layerOpacity: {
    terrain: 1,
    rockery: 1,
    walls: 1,
    corridors: 1,
    buildings: 1,
    flora: 1,
  },
  hiddenElementIds: [],
  selectedElementId: null,
  buildingDissection: { ...DEFAULT_BUILDING_DISSECTION },
  showSightlines: false,
  showTourPath: false,
};

const FAVORITES_STORAGE_KEY = 'suzhou_gardens_favorites_v1';
const HIGH_QUALITY_STORAGE_KEY = 'suzhou_gardens_hq_v1';

export const DEFAULT_STUDIO_DRAFT: StudioDraftState = {
  initialized: false,
  lastHandledNonce: 0,
  history: null,
  baseGardenId: 'zhuozhengyuan',
  baseGardenName: null,
  savedEntryId: null,
  starterMeta: null,
  studioMode: 'build',
  buildCameraMode: 'orbit',
  walkCameraMode: 'first_person',
  walkViewpointIdx: 0,
  studioTool: 'select',
  terrainBrush: 'water',
  brushRadius: 2,
  placeKind: 'pavilion_hex',
  placeRotationDeg: 0,
  gridSnap: true,
  showGrid: true,
  selectedElementId: null,
  inspectorTab: 'inspector',
  showBuildSightlines: false,
  studioDeconstruct: {
    ...DEFAULT_DECONSTRUCT_STATE,
    enabled: true,
    layerExplosion: 0.42,
    showSightlines: true,
    showTourPath: true,
  },
};

function readFavoriteGardenIds(fallback: string[]): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every((item) => typeof item === 'string')
    ) {
      return parsed;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function readHighQualityPreference(): boolean {
  try {
    const raw = window.localStorage.getItem(HIGH_QUALITY_STORAGE_KEY);
    return raw === 'true' || raw === '1';
  } catch {
    return false;
  }
}

export interface MuseumStoreValue {
  // Primary navigation
  activeTab: MuseumTab;
  setActiveTab: (tab: MuseumTab) => void;

  // 108-garden catalog hydration state
  allGardens: GardenRecord[];
  gardenById: Record<string, GardenRecord>;
  catalogLoaded: boolean;
  catalogLoading: boolean;
  catalogError: string | null;
  ensureCatalogLoaded: () => Promise<GardenRecord[]>;

  // Active garden & 8-dimension dossier drawer
  selectedGardenId: string;
  setSelectedGardenId: (gardenId: string) => void;
  dossierOpen: boolean;
  dossierGardenId: string | null;
  dossierSection: keyof GardenDossier;
  openDossier: (gardenId: string, section?: keyof GardenDossier) => void;
  closeDossier: () => void;
  setDossierSection: (section: keyof GardenDossier) => void;

  // Cross-module deep navigation helpers
  experienceMode: ExperienceMode;
  setExperienceMode: (mode: ExperienceMode) => void;
  focusStructureName: string | null;
  clearFocusStructureName: () => void;
  openGardenInImmerse: (
    gardenId: string,
    enableDeconstruct?: boolean,
    structureName?: string,
  ) => void;
  openGardenMonograph: (gardenId: string, section?: keyof GardenDossier) => void;
  openGardenInStudio: (baseGardenId?: string | null) => void;
  openSavedGardenInStudio: (savedId: string) => void;
  studioBaseGardenId: string | null;
  setStudioBaseGardenId: (id: string | null) => void;
  activeSavedGardenId: string | null;
  setActiveSavedGardenId: (id: string | null) => void;
  studioRequestNonce: number;

  // Hoisted Studio Draft (survives tab switching without hiding WebGL via CSS)
  studioDraft: StudioDraftState;
  setStudioDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>;

  // 108-garden atlas filters & favorites
  filterCriteria: GardenFilterCriteria;
  updateFilterCriteria: (patch: Partial<GardenFilterCriteria>) => void;
  resetFilterCriteria: () => void;
  atlasViewMode: AtlasViewMode;
  setAtlasViewMode: (mode: AtlasViewMode) => void;
  favoriteGardenIds: string[];
  toggleFavoriteGarden: (gardenId: string) => void;
  isFavoriteGarden: (gardenId: string) => boolean;

  // 3D viewport & atmosphere
  cameraMode: CameraMode;
  setCameraMode: (mode: CameraMode) => void;
  activeViewpointIndex: number;
  setActiveViewpointIndex: React.Dispatch<React.SetStateAction<number>>;
  atmosphere: AtmosphereState;
  setSeason: (season: Season) => void;
  setTimeOfDay: (timeOfDay: TimeOfDay) => void;
  setWeather: (weather: Weather) => void;
  setAtmosphere: (patch: Partial<AtmosphereState>) => void;
  highQuality: boolean;
  setHighQuality: (enabled: boolean) => void;

  // 6-layer & building-level architectural deconstruction
  deconstruct: DeconstructState;
  setDeconstructEnabled: (enabled: boolean) => void;
  setLayerExplosion: (explosion: number) => void;
  toggleLayerVisibility: (layer: ArchitecturalLayer) => void;
  setLayerVisibility: (layer: ArchitecturalLayer, visible: boolean) => void;
  setLayerOpacity: (layer: ArchitecturalLayer, opacity: number) => void;
  toggleElementHidden: (elementId: string) => void;
  showAllElements: () => void;
  setSelectedElementId: (elementId: string | null) => void;
  updateBuildingDissection: (patch: Partial<BuildingDissection>) => void;
  setShowSightlines: (show: boolean) => void;
  setShowTourPath: (show: boolean) => void;
  resetDeconstruct: () => void;

  // Saved DIY custom gardens
  customGardens: SavedCustomGarden[];
  saveCustomGarden: (entry: SavedCustomGarden) => { ok: boolean; error?: string };
  deleteCustomGarden: (id: string) => { ok: boolean; error?: string };
  setCustomGardens: (entries: SavedCustomGarden[]) => void;

  // Compendium tab section
  compendiumSection: CompendiumSection;
  setCompendiumSection: (section: CompendiumSection) => void;
  openCompendiumSection: (section: CompendiumSection) => void;
}

const MuseumStoreContext = createContext<MuseumStoreValue | null>(null);

export const MuseumStoreProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activeTab, setActiveTab] = useState<MuseumTab>('overview');
  const [selectedGardenId, setSelectedGardenId] = useState<string>('zhuozhengyuan');

  const [dossierOpen, setDossierOpen] = useState<boolean>(false);
  const [dossierGardenId, setDossierGardenId] = useState<string | null>(null);
  const [dossierSection, setDossierSection] =
    useState<keyof GardenDossier>('history');
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>('tour');
  const [focusStructureName, setFocusStructureName] = useState<string | null>(null);

  const [studioBaseGardenId, setStudioBaseGardenId] = useState<string | null>(
    'zhuozhengyuan',
  );
  const [activeSavedGardenId, setActiveSavedGardenId] = useState<string | null>(
    null,
  );
  const [studioRequestNonce, setStudioRequestNonce] = useState<number>(0);
  const [studioDraft, setStudioDraft] = useState<StudioDraftState>(
    DEFAULT_STUDIO_DRAFT,
  );

  const [filterCriteria, setFilterCriteria] = useState<GardenFilterCriteria>(
    DEFAULT_FILTER_CRITERIA,
  );
  const [atlasViewMode, setAtlasViewMode] = useState<AtlasViewMode>('grid');

  const [favoriteGardenIds, setFavoriteGardenIds] = useState<string[]>(() =>
    typeof window !== 'undefined'
      ? readFavoriteGardenIds([
          'zhuozhengyuan',
          'liuyuan',
          'wangshiyuan',
        ])
      : [],
  );

  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [activeViewpointIndex, setActiveViewpointIndex] = useState<number>(0);
  const [atmosphere, setAtmosphereState] =
    useState<AtmosphereState>(DEFAULT_ATMOSPHERE);
  const [highQuality, setHighQualityState] = useState<boolean>(() =>
    typeof window !== 'undefined' ? readHighQualityPreference() : false,
  );
  const [deconstruct, setDeconstruct] = useState<DeconstructState>(
    DEFAULT_DECONSTRUCT_STATE,
  );

  const [customGardens, setCustomGardensState] = useState<SavedCustomGarden[]>(
    () => (typeof window !== 'undefined' ? loadSavedGardens() : []),
  );

  const [compendiumSection, setCompendiumSection] =
    useState<CompendiumSection>('architecture');

  const [allGardens, setAllGardens] = useState<GardenRecord[]>(() => {
    const initial = getAllGardensSync();
    return initial.length > 0 ? [...initial] : [...HERITAGE_NINE_RECORDS];
  });
  const [catalogLoaded, setCatalogLoaded] = useState<boolean>(() =>
    isCatalogHydrated(),
  );
  const [catalogLoading, setCatalogLoading] = useState<boolean>(() =>
    isCatalogLoading(),
  );
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const gardenById = useMemo<Record<string, GardenRecord>>(() => {
    const map: Record<string, GardenRecord> = {};
    for (const garden of allGardens) {
      map[garden.id] = garden;
    }
    return map;
  }, [allGardens]);

  const ensureCatalogLoaded = useCallback(async () => {
    setCatalogError(null);
    try {
      const records = await loadFullGardensCatalog();
      setCatalogError(null);
      return records;
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : '名录数据加载失败，请重试';
      setCatalogError(message);
      throw err;
    }
  }, []);

  useEffect(() => {
    const syncSnapshot = () => {
      const hydrated = isCatalogHydrated();
      setAllGardens([...getAllGardensSync()]);
      setCatalogLoaded(hydrated);
      setCatalogLoading(isCatalogLoading());
      if (hydrated) {
        setCatalogError(null);
      }
    };
    syncSnapshot();
    return subscribeCatalogHydration(syncSnapshot);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || isCatalogHydrated()) return;

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(
        () => {
          void ensureCatalogLoaded().catch(() => {});
        },
        { timeout: 1200 },
      );
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(() => {
      void ensureCatalogLoaded().catch(() => {});
    }, 150);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [ensureCatalogLoaded]);

  useEffect(() => {
    if (
      activeTab === 'atlas' ||
      activeTab === 'immerse' ||
      activeTab === 'studio' ||
      activeTab === 'compendium'
    ) {
      if (!isCatalogHydrated()) {
        void ensureCatalogLoaded().catch(() => {});
      }
    }
  }, [activeTab, ensureCatalogLoaded]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        FAVORITES_STORAGE_KEY,
        JSON.stringify(favoriteGardenIds),
      );
    } catch {
      // Ignore quota errors
    }
  }, [favoriteGardenIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        HIGH_QUALITY_STORAGE_KEY,
        highQuality ? 'true' : 'false',
      );
    } catch {
      // Ignore quota errors
    }
  }, [highQuality]);

  const openDossier = useCallback(
    (gardenId: string, section: keyof GardenDossier = 'history') => {
      if (gardenId && !gardenById[gardenId] && !isCatalogHydrated()) {
        void ensureCatalogLoaded().catch(() => {});
      }
      setSelectedGardenId(gardenId);
      setDossierGardenId(gardenId);
      setDossierSection(section);
      setDossierOpen(true);
    },
    [gardenById, ensureCatalogLoaded],
  );

  const closeDossier = useCallback(() => {
    setDossierOpen(false);
  }, []);

  const clearFocusStructureName = useCallback(() => {
    setFocusStructureName(null);
  }, []);

  const openGardenInImmerse = useCallback(
    (gardenId: string, enableDeconstruct = false, structureName?: string) => {
      if (gardenId && !gardenById[gardenId] && !isCatalogHydrated()) {
        void ensureCatalogLoaded().catch(() => {});
      }
      setSelectedGardenId(gardenId);
      setActiveViewpointIndex(0);
      setCameraMode(enableDeconstruct ? 'isometric' : 'orbit');
      setDossierOpen(false);
      setExperienceMode(enableDeconstruct ? 'deconstruct' : 'tour');
      setFocusStructureName(
        structureName && structureName.trim().length > 0
          ? structureName.trim()
          : null,
      );
      setDeconstruct((prev) => ({
        ...DEFAULT_DECONSTRUCT_STATE,
        enabled: enableDeconstruct,
        layerExplosion: enableDeconstruct ? 0.35 : 0,
        showSightlines: enableDeconstruct ? true : prev.showSightlines,
      }));
      setActiveTab('immerse');
    },
    [gardenById, ensureCatalogLoaded],
  );

  const openGardenMonograph = useCallback(
    (gardenId: string, section: keyof GardenDossier = 'history') => {
      if (gardenId && !gardenById[gardenId] && !isCatalogHydrated()) {
        void ensureCatalogLoaded().catch(() => {});
      }
      setSelectedGardenId(gardenId);
      setDossierGardenId(gardenId);
      setDossierSection(section);
      setDossierOpen(false);
      setExperienceMode('dossier');
      setActiveTab('immerse');
    },
    [gardenById, ensureCatalogLoaded],
  );

  const openGardenInStudio = useCallback(
    (baseGardenId?: string | null) => {
      if (baseGardenId && !gardenById[baseGardenId] && !isCatalogHydrated()) {
        void ensureCatalogLoaded().catch(() => {});
      }
      setActiveSavedGardenId(null);
      setStudioBaseGardenId(baseGardenId ?? null);
      setStudioRequestNonce((n) => n + 1);
      setDossierOpen(false);
      setActiveTab('studio');
    },
    [gardenById, ensureCatalogLoaded],
  );

  const openSavedGardenInStudio = useCallback((savedId: string) => {
    setActiveSavedGardenId(savedId);
    setStudioBaseGardenId(null);
    setStudioRequestNonce((n) => n + 1);
    setDossierOpen(false);
    setActiveTab('studio');
  }, []);

  const updateFilterCriteria = useCallback(
    (patch: Partial<GardenFilterCriteria>) => {
      setFilterCriteria((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const resetFilterCriteria = useCallback(() => {
    setFilterCriteria(DEFAULT_FILTER_CRITERIA);
  }, []);

  const toggleFavoriteGarden = useCallback((gardenId: string) => {
    setFavoriteGardenIds((prev) =>
      prev.includes(gardenId)
        ? prev.filter((id) => id !== gardenId)
        : [...prev, gardenId],
    );
  }, []);

  const isFavoriteGarden = useCallback(
    (gardenId: string) => favoriteGardenIds.includes(gardenId),
    [favoriteGardenIds],
  );

  const setSeason = useCallback((season: Season) => {
    setAtmosphereState((prev) => ({
      ...prev,
      season,
    }));
  }, []);

  const setTimeOfDay = useCallback((timeOfDay: TimeOfDay) => {
    setAtmosphereState((prev) => ({ ...prev, timeOfDay }));
  }, []);

  const setWeather = useCallback((weather: Weather) => {
    setAtmosphereState((prev) => ({
      ...prev,
      weather,
    }));
  }, []);

  const setAtmosphere = useCallback((patch: Partial<AtmosphereState>) => {
    setAtmosphereState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setHighQuality = useCallback((enabled: boolean) => {
    setHighQualityState(enabled);
  }, []);

  const setDeconstructEnabled = useCallback((enabled: boolean) => {
    setDeconstruct((prev) => ({
      ...prev,
      enabled,
      layerExplosion: enabled ? (prev.layerExplosion > 0 ? prev.layerExplosion : 0.35) : 0,
    }));
  }, []);

  const setLayerExplosion = useCallback((layerExplosion: number) => {
    setDeconstruct((prev) => ({
      ...prev,
      enabled: layerExplosion > 0 ? true : prev.enabled,
      layerExplosion: Math.max(0, Math.min(1, layerExplosion)),
    }));
  }, []);

  const toggleLayerVisibility = useCallback((layer: ArchitecturalLayer) => {
    setDeconstruct((prev) => ({
      ...prev,
      visibleLayers: {
        ...prev.visibleLayers,
        [layer]: !prev.visibleLayers[layer],
      },
    }));
  }, []);

  const setLayerVisibility = useCallback(
    (layer: ArchitecturalLayer, visible: boolean) => {
      setDeconstruct((prev) => ({
        ...prev,
        visibleLayers: {
          ...prev.visibleLayers,
          [layer]: visible,
        },
      }));
    },
    [],
  );

  const setLayerOpacity = useCallback(
    (layer: ArchitecturalLayer, opacity: number) => {
      setDeconstruct((prev) => ({
        ...prev,
        layerOpacity: {
          ...prev.layerOpacity,
          [layer]: Math.max(0.1, Math.min(1, opacity)),
        },
      }));
    },
    [],
  );

  const toggleElementHidden = useCallback((elementId: string) => {
    setDeconstruct((prev) => {
      const exists = prev.hiddenElementIds.includes(elementId);
      return {
        ...prev,
        hiddenElementIds: exists
          ? prev.hiddenElementIds.filter((id) => id !== elementId)
          : [...prev.hiddenElementIds, elementId],
      };
    });
  }, []);

  const showAllElements = useCallback(() => {
    setDeconstruct((prev) => ({
      ...prev,
      hiddenElementIds: [],
    }));
  }, []);

  const setSelectedElementId = useCallback((selectedElementId: string | null) => {
    setDeconstruct((prev) => ({
      ...prev,
      selectedElementId,
      buildingDissection:
        selectedElementId !== prev.selectedElementId
          ? { ...DEFAULT_BUILDING_DISSECTION }
          : prev.buildingDissection,
    }));
  }, []);

  const updateBuildingDissection = useCallback(
    (patch: Partial<BuildingDissection>) => {
      setDeconstruct((prev) => ({
        ...prev,
        buildingDissection: {
          ...prev.buildingDissection,
          ...patch,
        },
      }));
    },
    [],
  );

  const setShowSightlines = useCallback((showSightlines: boolean) => {
    setDeconstruct((prev) => ({ ...prev, showSightlines }));
  }, []);

  const setShowTourPath = useCallback((showTourPath: boolean) => {
    setDeconstruct((prev) => ({ ...prev, showTourPath }));
  }, []);

  const resetDeconstruct = useCallback(() => {
    setDeconstruct(DEFAULT_DECONSTRUCT_STATE);
  }, []);

  const saveCustomGarden = useCallback((entry: SavedCustomGarden) => {
    const res = trySaveCustomGarden(entry);
    if (res.ok) {
      setCustomGardensState(res.entries);
    }
    return { ok: res.ok, error: res.error };
  }, []);

  const deleteCustomGarden = useCallback((id: string) => {
    const res = tryDeleteCustomGarden(id);
    if (res.ok) {
      setCustomGardensState(res.entries);
    }
    return { ok: res.ok, error: res.error };
  }, []);

  const setCustomGardens = useCallback((entries: SavedCustomGarden[]) => {
    setCustomGardensState(entries);
  }, []);

  const openCompendiumSection = useCallback((section: CompendiumSection) => {
    setCompendiumSection(section);
    setActiveTab('compendium');
  }, []);

  const value = useMemo<MuseumStoreValue>(
    () => ({
      activeTab,
      setActiveTab,
      allGardens,
      gardenById,
      catalogLoaded,
      catalogLoading,
      catalogError,
      ensureCatalogLoaded,
      selectedGardenId,
      setSelectedGardenId,
      dossierOpen,
      dossierGardenId,
      dossierSection,
      openDossier,
      closeDossier,
      setDossierSection,
      experienceMode,
      setExperienceMode,
      focusStructureName,
      clearFocusStructureName,
      openGardenInImmerse,
      openGardenMonograph,
      openGardenInStudio,
      openSavedGardenInStudio,
      studioBaseGardenId,
      setStudioBaseGardenId,
      activeSavedGardenId,
      setActiveSavedGardenId,
      studioRequestNonce,
      studioDraft,
      setStudioDraft,
      filterCriteria,
      updateFilterCriteria,
      resetFilterCriteria,
      atlasViewMode,
      setAtlasViewMode,
      favoriteGardenIds,
      toggleFavoriteGarden,
      isFavoriteGarden,
      cameraMode,
      setCameraMode,
      activeViewpointIndex,
      setActiveViewpointIndex,
      atmosphere,
      setSeason,
      setTimeOfDay,
      setWeather,
      setAtmosphere,
      highQuality,
      setHighQuality,
      deconstruct,
      setDeconstructEnabled,
      setLayerExplosion,
      toggleLayerVisibility,
      setLayerVisibility,
      setLayerOpacity,
      toggleElementHidden,
      showAllElements,
      setSelectedElementId,
      updateBuildingDissection,
      setShowSightlines,
      setShowTourPath,
      resetDeconstruct,
      customGardens,
      saveCustomGarden,
      deleteCustomGarden,
      setCustomGardens,
      compendiumSection,
      setCompendiumSection,
      openCompendiumSection,
    }),
    [
      activeTab,
      allGardens,
      gardenById,
      catalogLoaded,
      catalogLoading,
      catalogError,
      ensureCatalogLoaded,
      selectedGardenId,
      dossierOpen,
      dossierGardenId,
      dossierSection,
      openDossier,
      closeDossier,
      experienceMode,
      focusStructureName,
      clearFocusStructureName,
      openGardenInImmerse,
      openGardenMonograph,
      openGardenInStudio,
      openSavedGardenInStudio,
      studioBaseGardenId,
      activeSavedGardenId,
      studioRequestNonce,
      studioDraft,
      filterCriteria,
      updateFilterCriteria,
      resetFilterCriteria,
      atlasViewMode,
      favoriteGardenIds,
      toggleFavoriteGarden,
      isFavoriteGarden,
      cameraMode,
      activeViewpointIndex,
      atmosphere,
      setSeason,
      setTimeOfDay,
      setWeather,
      setAtmosphere,
      highQuality,
      setHighQuality,
      deconstruct,
      setDeconstructEnabled,
      setLayerExplosion,
      toggleLayerVisibility,
      setLayerVisibility,
      setLayerOpacity,
      toggleElementHidden,
      showAllElements,
      setSelectedElementId,
      updateBuildingDissection,
      setShowSightlines,
      setShowTourPath,
      resetDeconstruct,
      customGardens,
      saveCustomGarden,
      deleteCustomGarden,
      setCustomGardens,
      compendiumSection,
      openCompendiumSection,
    ],
  );

  return (
    <MuseumStoreContext.Provider value={value}>
      {children}
    </MuseumStoreContext.Provider>
  );
};

export function useMuseumStore(): MuseumStoreValue {
  const ctx = useContext(MuseumStoreContext);
  if (!ctx) {
    throw new Error('useMuseumStore must be used inside <MuseumStoreProvider>');
  }
  return ctx;
}
