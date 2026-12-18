import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  CloudFog,
  CloudRain,
  Compass,
  Download,
  Eye,
  EyeOff,
  FolderPlus,
  Footprints,
  Hammer,
  Layers,
  Moon,
  Redo2,
  RotateCcw,
  Save,
  Sliders,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { HERITAGE_NINE } from '../../data/index';
import {
  DEFAULT_DECONSTRUCT_STATE,
  createStarterBlueprint,
  generateBlueprintForGarden,
  sampleTerrainElevation,
} from '../../engine/blueprintGenerator';
import { ELEMENT_CATALOG_BY_KIND } from '../../engine/elementCatalog';
import { GardenViewport } from '../../engine/GardenViewport';
import {
  ARCHITECTURAL_LAYER_META,
  DEFAULT_BUILDING_DISSECTION,
  useMuseumStore,
  type StudioHistoryState,
  type StudioMode,
} from '../../store/museumStore';
import type {
  CameraMode,
  DeconstructState,
  ElementKind,
  GardenBlueprint,
  GardenElement,
  SavedCustomGarden,
  Season,
  StudioTool,
  TerrainCellType,
  TimeOfDay,
  Weather,
} from '../../types/blueprint';
import type { GardenRecord } from '../../types/garden';
import {
  enrichBlueprintSpatialAnalysis,
  evaluateGardenDesign,
} from '../../utils/gardenMetrics';
import {
  cloneBlueprint,
  downloadBlueprintJson,
  importBlueprintJson,
} from '../../utils/studioStorage';
import { ElementPalette, TERRAIN_BRUSHES } from './ElementPalette';
import { PropertyInspector, type InspectorTab } from './PropertyInspector';
import {
  TemplatePickerModal,
  type StarterGridSize,
  type StarterTemplateId,
  type TemplateModalTab,
} from './TemplatePickerModal';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'error';
}

const MAX_HISTORY = 50;

let studioIdSeq = 0;
function nextStudioId(prefix: string): string {
  studioIdSeq += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${studioIdSeq}`;
}

/** Resolves a garden ID resiliently (handles both hyphenated and plain IDs). */
function resolveGardenById(
  id: string | null | undefined,
  allGardens: GardenRecord[],
  gardenById: Record<string, GardenRecord>,
): GardenRecord | undefined {
  if (!id) return undefined;
  if (gardenById[id]) return gardenById[id];
  const normalized = id.replace(/[-_\s]/g, '').toLowerCase();
  return allGardens.find(
    (g) =>
      g.id.replace(/[-_\s]/g, '').toLowerCase() === normalized ||
      g.name === id,
  );
}

function getDefaultBaseGarden(
  allGardens: GardenRecord[],
  gardenById: Record<string, GardenRecord>,
): GardenRecord | undefined {
  return (
    resolveGardenById('zhuozhengyuan', allGardens, gardenById) ??
    HERITAGE_NINE[0] ??
    allGardens[0]
  );
}

function createInitialBlueprint(
  activeSavedGardenId: string | null,
  studioBaseGardenId: string | null,
  customGardens: SavedCustomGarden[],
  allGardens: GardenRecord[],
  gardenById: Record<string, GardenRecord>,
): {
  blueprint: GardenBlueprint;
  baseGardenId: string | null;
  baseGardenName: string | null;
  savedEntryId: string | null;
  starterMeta: { template: StarterTemplateId; gridSize: StarterGridSize } | null;
} {
  if (activeSavedGardenId) {
    const foundSaved = customGardens.find((g) => g.id === activeSavedGardenId);
    if (foundSaved) {
      return {
        blueprint: enrichBlueprintSpatialAnalysis(
          cloneBlueprint(foundSaved.blueprint),
        ),
        baseGardenId: foundSaved.baseGardenId ?? null,
        baseGardenName: foundSaved.baseGardenName ?? null,
        savedEntryId: foundSaved.id,
        starterMeta: null,
      };
    }
  }

  if (studioBaseGardenId) {
    const targetGarden =
      resolveGardenById(studioBaseGardenId, allGardens, gardenById) ??
      getDefaultBaseGarden(allGardens, gardenById);
    if (targetGarden) {
      const generated = generateBlueprintForGarden(targetGarden);
      return {
        blueprint: enrichBlueprintSpatialAnalysis({
          ...generated,
          id: nextStudioId(`diy-${targetGarden.id}`),
          name: `${targetGarden.name} · 改建稿`,
        }),
        baseGardenId: targetGarden.id,
        baseGardenName: targetGarden.name,
        savedEntryId: null,
        starterMeta: null,
      };
    }
  }

  const starter = createStarterBlueprint('water_basin', 28, '云栖小筑');
  return {
    blueprint: enrichBlueprintSpatialAnalysis(starter),
    baseGardenId: null,
    baseGardenName: null,
    savedEntryId: null,
    starterMeta: { template: 'water_basin', gridSize: 28 },
  };
}

const SEASON_OPTIONS: Array<{ id: Season; label: string }> = [
  { id: 'spring', label: '春' },
  { id: 'summer', label: '夏' },
  { id: 'autumn', label: '秋' },
  { id: 'winter', label: '冬' },
];

const TIME_OPTIONS: Array<{
  id: TimeOfDay;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'morning', label: '晨曦', icon: Sunrise },
  { id: 'noon', label: '正午', icon: Sun },
  { id: 'sunset', label: '夕照', icon: Sunset },
  { id: 'night', label: '夜游', icon: Moon },
];

const WEATHER_OPTIONS: Array<{
  id: Weather;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'clear', label: '晴', icon: Sparkles },
  { id: 'mist', label: '烟岚', icon: CloudFog },
  { id: 'rain', label: '烟雨', icon: CloudRain },
  { id: 'snow', label: '微雪', icon: Snowflake },
];

export const GardenStudioView: React.FC = () => {
  const {
    allGardens,
    gardenById,
    catalogLoaded,
    catalogError,
    ensureCatalogLoaded,
    studioBaseGardenId,
    activeSavedGardenId,
    studioRequestNonce,
    customGardens,
    saveCustomGarden: saveGardenToStore,
    deleteCustomGarden: deleteGardenFromStore,
    atmosphere,
    setSeason,
    setTimeOfDay,
    setWeather,
    highQuality,
    setHighQuality,
    studioDraft,
    setStudioDraft,
  } = useMuseumStore();

  const targetGardenMatch = useMemo(
    () =>
      studioBaseGardenId
        ? resolveGardenById(studioBaseGardenId, allGardens, gardenById)
        : undefined,
    [studioBaseGardenId, allGardens, gardenById],
  );

  const waitingForBaseGardenHydration = Boolean(
    !activeSavedGardenId &&
      studioBaseGardenId &&
      !targetGardenMatch &&
      !catalogLoaded,
  );

  useEffect(() => {
    if (!catalogLoaded || (studioBaseGardenId && !targetGardenMatch)) {
      void ensureCatalogLoaded().catch(() => {});
    }
  }, [catalogLoaded, studioBaseGardenId, targetGardenMatch, ensureCatalogLoaded]);

  // Initial session fallback (computed lazily only when studioDraft is not yet initialized and target garden is ready)
  const initialBoot = useMemo(() => {
    if (studioDraft.initialized && studioDraft.history) {
      return null;
    }
    if (waitingForBaseGardenHydration) {
      return null;
    }
    return createInitialBlueprint(
      activeSavedGardenId,
      studioBaseGardenId,
      customGardens,
      allGardens,
      gardenById,
    );
  }, [
    studioDraft.initialized,
    studioDraft.history,
    waitingForBaseGardenHydration,
    activeSavedGardenId,
    studioBaseGardenId,
    customGardens,
    allGardens,
    gardenById,
  ]);

  // Seed hoisted Studio draft in museumStore once on first entry
  useEffect(() => {
    if (studioDraft.initialized || !initialBoot) return;
    setStudioDraft((prev) =>
      prev.initialized
        ? prev
        : {
            ...prev,
            initialized: true,
            lastHandledNonce: studioRequestNonce,
            history: {
              past: [],
              present: initialBoot.blueprint,
              future: [],
            },
            baseGardenId: initialBoot.baseGardenId,
            baseGardenName: initialBoot.baseGardenName,
            savedEntryId: initialBoot.savedEntryId,
            starterMeta: initialBoot.starterMeta,
          },
    );
  }, [studioDraft.initialized, initialBoot, studioRequestNonce, setStudioDraft]);

  const history: StudioHistoryState | null =
    studioDraft.history ??
    (initialBoot
      ? {
          past: [],
          present: initialBoot.blueprint,
          future: [],
        }
      : null);
  const baseGardenId = studioDraft.initialized
    ? studioDraft.baseGardenId
    : (initialBoot?.baseGardenId ?? null);
  const baseGardenName = studioDraft.initialized
    ? studioDraft.baseGardenName
    : (initialBoot?.baseGardenName ?? null);
  const savedEntryId = studioDraft.initialized
    ? studioDraft.savedEntryId
    : (initialBoot?.savedEntryId ?? null);
  const starterMeta = studioDraft.initialized
    ? studioDraft.starterMeta
    : (initialBoot?.starterMeta ?? null);

  const {
    studioMode,
    buildCameraMode,
    walkCameraMode,
    walkViewpointIdx,
    studioTool,
    terrainBrush,
    brushRadius,
    placeKind,
    placeRotationDeg,
    gridSnap,
    showGrid,
    selectedElementId,
    inspectorTab,
    showBuildSightlines,
    studioDeconstruct,
  } = studioDraft;

  const setHistory = useCallback(
    (
      updater:
        | StudioHistoryState
        | ((prev: StudioHistoryState) => StudioHistoryState),
    ) => {
      setStudioDraft((prev) => {
        const currHistory =
          prev.history ??
          (initialBoot
            ? { past: [], present: initialBoot.blueprint, future: [] }
            : null);
        if (!currHistory) return prev;
        const nextHistory =
          typeof updater === 'function' ? updater(currHistory) : updater;
        return {
          ...prev,
          initialized: true,
          history: nextHistory,
        };
      });
    },
    [setStudioDraft, initialBoot],
  );

  const setBaseGardenId = useCallback(
    (val: string | null) =>
      setStudioDraft((prev) => ({ ...prev, baseGardenId: val })),
    [setStudioDraft],
  );
  const setBaseGardenName = useCallback(
    (val: string | null) =>
      setStudioDraft((prev) => ({ ...prev, baseGardenName: val })),
    [setStudioDraft],
  );
  const setSavedEntryId = useCallback(
    (val: string | null) =>
      setStudioDraft((prev) => ({ ...prev, savedEntryId: val })),
    [setStudioDraft],
  );
  const setStarterMeta = useCallback(
    (
      val: { template: StarterTemplateId; gridSize: StarterGridSize } | null,
    ) => setStudioDraft((prev) => ({ ...prev, starterMeta: val })),
    [setStudioDraft],
  );
  const setStudioMode = useCallback(
    (val: StudioMode) =>
      setStudioDraft((prev) => ({ ...prev, studioMode: val })),
    [setStudioDraft],
  );
  const setBuildCameraMode = useCallback(
    (val: CameraMode) =>
      setStudioDraft((prev) => ({ ...prev, buildCameraMode: val })),
    [setStudioDraft],
  );
  const setWalkCameraMode = useCallback(
    (val: CameraMode) =>
      setStudioDraft((prev) => ({ ...prev, walkCameraMode: val })),
    [setStudioDraft],
  );
  const setWalkViewpointIdx = useCallback(
    (updater: number | ((prev: number) => number)) =>
      setStudioDraft((prev) => ({
        ...prev,
        walkViewpointIdx:
          typeof updater === 'function'
            ? updater(prev.walkViewpointIdx)
            : updater,
      })),
    [setStudioDraft],
  );
  const setStudioTool = useCallback(
    (val: StudioTool) =>
      setStudioDraft((prev) => ({ ...prev, studioTool: val })),
    [setStudioDraft],
  );
  const setTerrainBrush = useCallback(
    (val: TerrainCellType) =>
      setStudioDraft((prev) => ({ ...prev, terrainBrush: val })),
    [setStudioDraft],
  );
  const setBrushRadius = useCallback(
    (val: number) => setStudioDraft((prev) => ({ ...prev, brushRadius: val })),
    [setStudioDraft],
  );
  const setPlaceKind = useCallback(
    (val: ElementKind) =>
      setStudioDraft((prev) => ({ ...prev, placeKind: val })),
    [setStudioDraft],
  );
  const setPlaceRotationDeg = useCallback(
    (updater: number | ((prev: number) => number)) =>
      setStudioDraft((prev) => ({
        ...prev,
        placeRotationDeg:
          typeof updater === 'function'
            ? updater(prev.placeRotationDeg)
            : updater,
      })),
    [setStudioDraft],
  );
  const setGridSnap = useCallback(
    (updater: boolean | ((prev: boolean) => boolean)) =>
      setStudioDraft((prev) => ({
        ...prev,
        gridSnap:
          typeof updater === 'function' ? updater(prev.gridSnap) : updater,
      })),
    [setStudioDraft],
  );
  const setShowGrid = useCallback(
    (updater: boolean | ((prev: boolean) => boolean)) =>
      setStudioDraft((prev) => ({
        ...prev,
        showGrid:
          typeof updater === 'function' ? updater(prev.showGrid) : updater,
      })),
    [setStudioDraft],
  );
  const setSelectedElementId = useCallback(
    (
      updater: (string | null) | ((prev: string | null) => string | null),
    ) =>
      setStudioDraft((prev) => ({
        ...prev,
        selectedElementId:
          typeof updater === 'function'
            ? updater(prev.selectedElementId)
            : updater,
      })),
    [setStudioDraft],
  );
  const setInspectorTab = useCallback(
    (val: InspectorTab) =>
      setStudioDraft((prev) => ({ ...prev, inspectorTab: val })),
    [setStudioDraft],
  );
  const setShowBuildSightlines = useCallback(
    (updater: boolean | ((prev: boolean) => boolean)) =>
      setStudioDraft((prev) => ({
        ...prev,
        showBuildSightlines:
          typeof updater === 'function'
            ? updater(prev.showBuildSightlines)
            : updater,
      })),
    [setStudioDraft],
  );
  const setStudioDeconstruct = useCallback(
    (
      updater:
        | DeconstructState
        | ((prev: DeconstructState) => DeconstructState),
    ) =>
      setStudioDraft((prev) => ({
        ...prev,
        studioDeconstruct:
          typeof updater === 'function'
            ? updater(prev.studioDeconstruct)
            : updater,
      })),
    [setStudioDraft],
  );

  // Template modal & file import & mobile drawer & toasts
  const [templateModalOpen, setTemplateModalOpen] = useState<boolean>(false);
  const [templateModalTab, setTemplateModalTab] =
    useState<TemplateModalTab>('scratch');
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'left' | 'right'>(
    'none',
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  // Coalescing ref for rapid drag / terrain stroke edits
  const lastCoalesceRef = useRef<{ key: string; at: number } | null>(null);

  const blueprint = history?.present ?? null;

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      studioIdSeq += 1;
      const id = Date.now() * 1000 + (studioIdSeq % 1000);
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3200);
    },
    [],
  );

  // Sync external deep-links into Studio (e.g. "以此园为蓝本 DIY 改建" or "从头造园工坊")
  useEffect(() => {
    if (!studioDraft.initialized) return;
    if (studioRequestNonce === studioDraft.lastHandledNonce) return;

    if (activeSavedGardenId) {
      const found = customGardens.find((g) => g.id === activeSavedGardenId);
      if (found) {
        setStudioDraft((prev) => ({
          ...prev,
          lastHandledNonce: studioRequestNonce,
          history: {
            past: [],
            present: enrichBlueprintSpatialAnalysis(
              cloneBlueprint(found.blueprint),
            ),
            future: [],
          },
          baseGardenId: found.baseGardenId ?? null,
          baseGardenName: found.baseGardenName ?? null,
          savedEntryId: found.id,
          starterMeta: null,
          selectedElementId: null,
          studioMode: 'build',
        }));
        showToast(`已载入作品「${found.name}」`, 'success');
        return;
      }
    }

    if (studioBaseGardenId) {
      const garden = resolveGardenById(studioBaseGardenId, allGardens, gardenById);
      if (!garden && !catalogLoaded) {
        // Wait for full 108-garden catalog hydration before resolving deep-linked garden
        return;
      }
      const resolvedGarden =
        garden ?? getDefaultBaseGarden(allGardens, gardenById);
      if (resolvedGarden) {
        const bp = generateBlueprintForGarden(resolvedGarden);
        setStudioDraft((prev) => ({
          ...prev,
          lastHandledNonce: studioRequestNonce,
          history: {
            past: [],
            present: enrichBlueprintSpatialAnalysis({
              ...bp,
              id: nextStudioId(`diy-${resolvedGarden.id}`),
              name: `${resolvedGarden.name} · 改建稿`,
            }),
            future: [],
          },
          baseGardenId: resolvedGarden.id,
          baseGardenName: resolvedGarden.name,
          savedEntryId: null,
          starterMeta: null,
          selectedElementId: null,
          studioMode: 'build',
        }));
        showToast(`已载入「${resolvedGarden.name}」蓝本，可自由拆除改建`, 'success');
        return;
      }
    }

    // Explicit "从头造园工坊" request (studioBaseGardenId === null)
    const starter = createStarterBlueprint('water_basin', 28, '云栖小筑');
    setStudioDraft((prev) => ({
      ...prev,
      lastHandledNonce: studioRequestNonce,
      history: {
        past: [],
        present: enrichBlueprintSpatialAnalysis(starter),
        future: [],
      },
      baseGardenId: null,
      baseGardenName: null,
      savedEntryId: null,
      starterMeta: { template: 'water_basin', gridSize: 28 },
      selectedElementId: null,
      studioMode: 'build',
    }));
    setTemplateModalTab('scratch');
    setTemplateModalOpen(true);
  }, [
    studioDraft.initialized,
    studioDraft.lastHandledNonce,
    studioRequestNonce,
    activeSavedGardenId,
    studioBaseGardenId,
    customGardens,
    allGardens,
    gardenById,
    catalogLoaded,
    setStudioDraft,
    showToast,
  ]);

  // Commit helper with undo/redo stack + stroke coalescing
  const commitBlueprint = useCallback(
    (
      updater: (current: GardenBlueprint) => GardenBlueprint,
      coalesceKey?: string,
    ) => {
      const now = Date.now();
      const canCoalesce =
        Boolean(coalesceKey) &&
        lastCoalesceRef.current?.key === coalesceKey &&
        now - (lastCoalesceRef.current?.at ?? 0) < 480;

      if (coalesceKey) {
        lastCoalesceRef.current = { key: coalesceKey, at: now };
      } else {
        lastCoalesceRef.current = null;
      }

      setHistory((prev) => {
        const nextRaw = updater(prev.present);
        if (nextRaw === prev.present) return prev;
        const nextEnriched = enrichBlueprintSpatialAnalysis({
          ...nextRaw,
          updatedAt: new Date().toISOString(),
        });

        if (canCoalesce) {
          return {
            past: prev.past,
            present: nextEnriched,
            future: [],
          };
        }

        const nextPast = [...prev.past, cloneBlueprint(prev.present)].slice(
          -MAX_HISTORY,
        );
        return {
          past: nextPast,
          present: nextEnriched,
          future: [],
        };
      });
    },
    [setHistory],
  );

  const handleUndo = useCallback(() => {
    lastCoalesceRef.current = null;
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [cloneBlueprint(prev.present), ...prev.future].slice(
          0,
          MAX_HISTORY,
        ),
      };
    });
  }, [setHistory]);

  const handleRedo = useCallback(() => {
    lastCoalesceRef.current = null;
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past, cloneBlueprint(prev.present)].slice(-MAX_HISTORY),
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, [setHistory]);

  // Selected element lookup
  const selectedElement = useMemo(
    () =>
      blueprint
        ? (blueprint.elements.find((el) => el.id === selectedElementId) ?? null)
        : null,
    [blueprint, selectedElementId],
  );

  // Live 《园冶》 design metrics
  const metrics = useMemo(
    () => (blueprint ? evaluateGardenDesign(blueprint) : null),
    [blueprint],
  );

  // Element interaction handlers
  const handleSelectElement = useCallback(
    (id: string | null) => {
      setSelectedElementId(id);
      if (studioMode === 'dissect') {
        setStudioDeconstruct((prev) => ({
          ...prev,
          selectedElementId: id,
          buildingDissection:
            id !== prev.selectedElementId
              ? { ...DEFAULT_BUILDING_DISSECTION }
              : prev.buildingDissection,
        }));
      } else if (id) {
        setInspectorTab('inspector');
      }
    },
    [studioMode],
  );

  const handlePlaceElement = useCallback(
    (x: number, z: number) => {
      if (!blueprint) return;
      const meta = ELEMENT_CATALOG_BY_KIND[placeKind];
      if (!meta) return;

      const snapVal = (v: number) =>
        gridSnap ? Math.round(v * 2) / 2 : Math.round(v * 10) / 10;
      const px = snapVal(x);
      const pz = snapVal(z);

      // Automatically match terrain elevation if placed on a mound / mound slope
      const half = (blueprint.gridSize * blueprint.cellSize) / 2;
      const col = Math.max(
        0,
        Math.min(
          blueprint.gridSize - 1,
          Math.floor((px + half) / blueprint.cellSize),
        ),
      );
      const row = Math.max(
        0,
        Math.min(
          blueprint.gridSize - 1,
          Math.floor((pz + half) / blueprint.cellSize),
        ),
      );
      const cell = blueprint.terrain[row]?.[col];
      const elev = sampleTerrainElevation(
        blueprint.terrain,
        blueprint.gridSize,
        blueprint.cellSize,
        px,
        pz,
      );
      const isWaterSurfaceElement =
        placeKind === 'lotus_pond' || cell === 'water';
      const autoY =
        !isWaterSurfaceElement && (cell === 'mound' || elev > 0.15)
          ? Math.max(0, Number(elev.toFixed(2)))
          : 0;

      const newId = nextStudioId(`el-${placeKind}`);

      const newElement: GardenElement = {
        id: newId,
        kind: meta.kind,
        category: meta.category,
        layer: meta.layer,
        name: meta.name,
        label: meta.name,
        x: px,
        z: pz,
        yOffset: autoY,
        rotation: placeRotationDeg,
        scale: meta.defaultScale,
        roofStyle: meta.defaultRoofStyle,
        timberFinish: meta.defaultTimberFinish,
        latticePattern: meta.defaultLatticePattern,
        rockeryType: meta.defaultRockeryType,
        structuralSpec: meta.structuralSpec
          ? { ...meta.structuralSpec }
          : undefined,
      };

      commitBlueprint((curr) => ({
        ...curr,
        elements: [...curr.elements, newElement],
      }));
      setSelectedElementId(newId);
    },
    [
      placeKind,
      gridSnap,
      blueprint,
      placeRotationDeg,
      commitBlueprint,
      setSelectedElementId,
    ],
  );

  const handleMoveElement = useCallback(
    (elementId: string, x: number, z: number) => {
      const snapVal = (v: number) =>
        gridSnap ? Math.round(v * 2) / 2 : Math.round(v * 10) / 10;
      const nx = snapVal(x);
      const nz = snapVal(z);

      commitBlueprint(
        (curr) => {
          const half = (curr.gridSize * curr.cellSize) / 2;
          const col = Math.max(
            0,
            Math.min(
              curr.gridSize - 1,
              Math.floor((nx + half) / curr.cellSize),
            ),
          );
          const row = Math.max(
            0,
            Math.min(
              curr.gridSize - 1,
              Math.floor((nz + half) / curr.cellSize),
            ),
          );
          const cell = curr.terrain[row]?.[col];
          const elev = sampleTerrainElevation(
            curr.terrain,
            curr.gridSize,
            curr.cellSize,
            nx,
            nz,
          );
          return {
            ...curr,
            elements: curr.elements.map((el) => {
              if (el.id !== elementId) return el;
              const isWaterSurfaceElement =
                el.kind === 'lotus_pond' || cell === 'water';
              const nextY =
                !isWaterSurfaceElement && (cell === 'mound' || elev > 0.15)
                  ? Math.max(0, Number(elev.toFixed(2)))
                  : 0;
              return { ...el, x: nx, z: nz, yOffset: nextY };
            }),
          };
        },
        `move-${elementId}`,
      );
    },
    [gridSnap, commitBlueprint],
  );

  const handleEraseElement = useCallback(
    (elementId: string) => {
      commitBlueprint((curr) => ({
        ...curr,
        elements: curr.elements.filter((el) => el.id !== elementId),
      }));
      setSelectedElementId((prev) => (prev === elementId ? null : prev));
    },
    [commitBlueprint, setSelectedElementId],
  );

  const handlePaintTerrain = useCallback(
    (cells: Array<{ row: number; col: number }>) => {
      if (cells.length === 0) return;
      commitBlueprint((curr) => {
        let changed = false;
        const nextTerrain = curr.terrain.map((row) => [...row]);
        for (const { row, col } of cells) {
          if (
            row >= 0 &&
            row < curr.gridSize &&
            col >= 0 &&
            col < curr.gridSize &&
            nextTerrain[row][col] !== terrainBrush
          ) {
            nextTerrain[row][col] = terrainBrush;
            changed = true;
          }
        }
        if (!changed) return curr;
        return {
          ...curr,
          terrain: nextTerrain,
        };
      }, `paint-${terrainBrush}`);
    },
    [terrainBrush, commitBlueprint],
  );

  const handleUpdateElement = useCallback(
    (id: string, patch: Partial<GardenElement>) => {
      const keys = Object.keys(patch).sort().join(',');
      commitBlueprint(
        (curr) => ({
          ...curr,
          elements: curr.elements.map((el) =>
            el.id === id ? { ...el, ...patch } : el,
          ),
        }),
        `prop-${id}-${keys}`,
      );
    },
    [commitBlueprint],
  );

  const handleDuplicateElement = useCallback(
    (id: string) => {
      if (!blueprint) return;
      const target = blueprint.elements.find((el) => el.id === id);
      if (!target) return;
      const maxC = (blueprint.gridSize * blueprint.cellSize) / 2 - 1;
      const dupId = nextStudioId(`el-${target.kind}`);
      const copy: GardenElement = {
        ...target,
        id: dupId,
        x: Math.min(maxC, target.x + 2.5),
        z: Math.min(maxC, target.z + 2.5),
        structuralSpec: target.structuralSpec
          ? { ...target.structuralSpec }
          : undefined,
      };
      commitBlueprint((curr) => ({
        ...curr,
        elements: [...curr.elements, copy],
      }));
      setSelectedElementId(dupId);
      showToast(`已复制构件「${target.name}」`, 'info');
    },
    [blueprint, commitBlueprint, showToast],
  );

  const handleRotateAction = useCallback(() => {
    if (studioTool === 'select' && selectedElement) {
      const nextDeg = ((Math.round(selectedElement.rotation) + 45) % 360 + 360) % 360;
      handleUpdateElement(selectedElement.id, { rotation: nextDeg });
    } else {
      setPlaceRotationDeg((prev) => (prev + 45) % 360);
    }
  }, [studioTool, selectedElement, handleUpdateElement]);

  // Global keyboard shortcuts inside Build mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (templateModalOpen) {
          setTemplateModalOpen(false);
        } else if (mobileDrawer !== 'none') {
          setMobileDrawer('none');
        } else {
          setSelectedElementId(null);
        }
        return;
      }

      if (isEditingText) return;

      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (studioMode !== 'build') return;

      const lower = e.key.toLowerCase();
      if (lower === 'r') {
        e.preventDefault();
        handleRotateAction();
      } else if (lower === 'g') {
        e.preventDefault();
        setShowGrid((prev) => !prev);
      } else if (e.key === '1') {
        setStudioTool('select');
      } else if (e.key === '2') {
        setStudioTool('paint_terrain');
      } else if (e.key === '3') {
        setStudioTool('place_element');
      } else if (e.key === '4') {
        setStudioTool('erase');
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedElementId
      ) {
        e.preventDefault();
        handleEraseElement(selectedElementId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    templateModalOpen,
    mobileDrawer,
    studioMode,
    selectedElementId,
    handleUndo,
    handleRedo,
    handleRotateAction,
    handleEraseElement,
    setSelectedElementId,
    setShowGrid,
    setStudioTool,
  ]);

  // Template / Base Garden / Save / Export / Import handlers
  const handleCreateFromScratch = useCallback(
    (template: StarterTemplateId, gridSize: StarterGridSize, name: string) => {
      const bp = enrichBlueprintSpatialAnalysis(
        createStarterBlueprint(template, gridSize, name),
      );
      setHistory({ past: [], present: bp, future: [] });
      setBaseGardenId(null);
      setBaseGardenName(null);
      setSavedEntryId(null);
      setStarterMeta({ template, gridSize });
      setSelectedElementId(null);
      setStudioMode('build');
      setStudioTool('place_element');
      showToast(`已铺纸起造「${name}」（${gridSize}×${gridSize}）`, 'success');
    },
    [showToast],
  );

  const handleSelectBaseGarden = useCallback(
    (garden: GardenRecord) => {
      const bp = enrichBlueprintSpatialAnalysis({
        ...generateBlueprintForGarden(garden),
        id: nextStudioId(`diy-${garden.id}`),
        name: `${garden.name} · 改建稿`,
      });
      setHistory({ past: [], present: bp, future: [] });
      setBaseGardenId(garden.id);
      setBaseGardenName(garden.name);
      setSavedEntryId(null);
      setStarterMeta(null);
      setSelectedElementId(null);
      setStudioMode('build');
      showToast(`已载入「${garden.name}」为改建蓝本`, 'success');
    },
    [showToast],
  );

  const handleLoadSavedGarden = useCallback(
    (entry: SavedCustomGarden) => {
      const bp = enrichBlueprintSpatialAnalysis(
        cloneBlueprint(entry.blueprint),
      );
      setHistory({ past: [], present: bp, future: [] });
      setBaseGardenId(entry.baseGardenId ?? null);
      setBaseGardenName(entry.baseGardenName ?? null);
      setSavedEntryId(entry.id);
      setStarterMeta(null);
      setSelectedElementId(null);
      setStudioMode('build');
      showToast(`已载入典藏作品「${entry.name}」`, 'success');
    },
    [showToast],
  );

  const handleSaveCurrentGarden = useCallback(() => {
    if (!blueprint || !metrics) return;
    const nowIso = new Date().toISOString();
    const id = savedEntryId ?? nextStudioId('custom-garden');
    const existing = customGardens.find((g) => g.id === id);
    const entry: SavedCustomGarden = {
      id,
      name: blueprint.name.trim() || '未命名苏园',
      description: baseGardenName
        ? `基于${baseGardenName}改建 · 《园冶》评分 ${metrics.overallScore}分 · 共${blueprint.elements.length}件构件`
        : `从零原创营建 · 《园冶》评分 ${metrics.overallScore}分 · 共${blueprint.elements.length}件构件`,
      baseGardenId: baseGardenId ?? undefined,
      baseGardenName: baseGardenName ?? undefined,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
      blueprint: cloneBlueprint(blueprint),
    };

    const res = saveGardenToStore(entry);
    if (!res.ok) {
      showToast(res.error ?? '保存失败：本地存储空间不足', 'error');
      return;
    }
    setSavedEntryId(id);
    showToast(`已保存「${entry.name}」至我的造园作品集`, 'success');
  }, [
    savedEntryId,
    customGardens,
    blueprint,
    baseGardenId,
    baseGardenName,
    metrics,
    saveGardenToStore,
    setSavedEntryId,
    showToast,
  ]);

  const handleDeleteSavedGarden = useCallback(
    (id: string) => {
      const res = deleteGardenFromStore(id);
      if (!res.ok) {
        showToast(res.error ?? '删除失败，请重试', 'error');
        return;
      }
      if (savedEntryId === id) {
        setSavedEntryId(null);
      }
      showToast('已从作品集中删除该园林', 'info');
    },
    [deleteGardenFromStore, savedEntryId, setSavedEntryId, showToast],
  );

  const handleExportJson = useCallback(() => {
    if (!blueprint) return;
    downloadBlueprintJson(blueprint, {
      description: baseGardenName
        ? `基于${baseGardenName}改建`
        : '苏州园林工坊原创作品',
      baseGardenId: baseGardenId ?? undefined,
      baseGardenName: baseGardenName ?? undefined,
    });
    showToast(`已导出「${blueprint.name}」JSON 蓝图文件`, 'success');
  }, [blueprint, baseGardenId, baseGardenName, showToast]);

  const handleImportJsonFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const res = importBlueprintJson(text);
        if (!res.ok) {
          showToast(res.error, 'error');
          return;
        }
        const loaded = enrichBlueprintSpatialAnalysis(res.blueprint);
        setHistory({ past: [], present: loaded, future: [] });
        setBaseGardenId(res.meta?.baseGardenId ?? loaded.gardenId ?? null);
        setBaseGardenName(res.meta?.baseGardenName ?? null);
        setSavedEntryId(null);
        setStarterMeta(null);
        setSelectedElementId(null);
        setStudioMode('build');
        showToast(
          `成功导入蓝图「${loaded.name}」（${loaded.elements.length} 件构件）`,
          'success',
        );
      };
      reader.onerror = () => {
        showToast('读取文件失败，请重试。', 'error');
      };
      reader.readAsText(file);
    },
    [showToast],
  );

  const handleClearElements = useCallback(() => {
    if (!blueprint || blueprint.elements.length === 0) return;
    commitBlueprint((curr) => ({
      ...curr,
      elements: [],
    }));
    setSelectedElementId(null);
    showToast('已清空园内构件（可按 ⌘Z 随时撤销）', 'info');
  }, [blueprint, commitBlueprint, showToast]);

  const handleResetToBase = useCallback(() => {
    if (!blueprint) return;
    if (baseGardenId) {
      const garden = resolveGardenById(baseGardenId, allGardens, gardenById);
      if (garden) {
        const fresh = generateBlueprintForGarden(garden);
        commitBlueprint(() => ({
          ...fresh,
          id: blueprint.id,
          name: `${garden.name} · 改建稿`,
        }));
        setSelectedElementId(null);
        showToast(`已重置至「${garden.name}」初始缩尺蓝本（可按 ⌘Z 撤销）`, 'info');
        return;
      }
    }
    const tpl = starterMeta?.template ?? 'water_basin';
    const sz = starterMeta?.gridSize ?? (blueprint.gridSize === 18 || blueprint.gridSize === 40 ? blueprint.gridSize : 28);
    const freshStarter = createStarterBlueprint(tpl, sz, blueprint.name);
    commitBlueprint(() => freshStarter);
    setSelectedElementId(null);
    showToast('已重置为初始基址地形（可按 ⌘Z 撤销）', 'info');
  }, [baseGardenId, allGardens, gardenById, blueprint, starterMeta, commitBlueprint, showToast]);

  // Derived viewport props for the 3 seamless studio modes
  const activeCameraMode: CameraMode =
    studioMode === 'build'
      ? buildCameraMode
      : studioMode === 'walk'
        ? walkCameraMode
        : 'isometric';

  const activeInteractiveMode: 'tour' | 'deconstruct' | 'studio' =
    studioMode === 'build'
      ? 'studio'
      : studioMode === 'walk'
        ? 'tour'
        : 'deconstruct';

  const activeDeconstruct: DeconstructState = useMemo(() => {
    if (studioMode === 'dissect') {
      return {
        ...studioDeconstruct,
        enabled: true,
        selectedElementId,
      };
    }
    return {
      ...DEFAULT_DECONSTRUCT_STATE,
      enabled: false,
      showSightlines: studioMode === 'build' && showBuildSightlines,
      showTourPath: false,
      selectedElementId: studioMode === 'walk' ? null : selectedElementId,
    };
  }, [studioMode, studioDeconstruct, selectedElementId, showBuildSightlines]);

  const activeWalkViewpoint =
    studioMode === 'walk' && blueprint && blueprint.viewpoints.length > 0
      ? blueprint.viewpoints[walkViewpointIdx % blueprint.viewpoints.length]
      : null;

  const activeBrushMeta =
    TERRAIN_BRUSHES.find((b) => b.type === terrainBrush) ?? TERRAIN_BRUSHES[0];
  const activePlaceMeta = ELEMENT_CATALOG_BY_KIND[placeKind];

  const isWaitingForExternalHydration = Boolean(
    studioDraft.initialized &&
      studioRequestNonce !== studioDraft.lastHandledNonce &&
      !activeSavedGardenId &&
      studioBaseGardenId &&
      !targetGardenMatch &&
      !catalogLoaded,
  );

  if (
    waitingForBaseGardenHydration ||
    isWaitingForExternalHydration ||
    !history ||
    !blueprint ||
    !metrics
  ) {
    const failed = !catalogLoaded && Boolean(catalogError);
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#181F26] p-8 text-[#F6F2E9]">
        <div className="flex max-w-md flex-col items-center gap-3.5 rounded-2xl border border-[#F6F2E9]/14 bg-[#212B33]/90 p-8 text-center shadow-2xl backdrop-blur-md animate-ink-in">
          {failed ? (
            <>
              <p className="font-serif-sc text-lg font-bold tracking-wider text-[#F5B0A8]">
                名录园林蓝本加载受阻
              </p>
              <p className="text-xs leading-6 text-[#F6F2E9]/75">
                {catalogError}
              </p>
              <button
                type="button"
                onClick={() => {
                  void ensureCatalogLoaded().catch(() => {});
                }}
                className="mt-1 rounded-lg bg-[#A9382C] px-4 py-2 text-xs font-semibold text-[#F6F2E9] transition-colors hover:bg-[#8A2A20]"
              >
                重新加载
              </button>
            </>
          ) : (
            <>
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E5B977]/25 border-t-[#E5B977]" />
              <p className="font-serif-sc text-lg font-bold tracking-wider text-[#F1D59B]">
                名录 108 园同步中…
              </p>
              <p className="text-xs leading-6 text-[#F6F2E9]/75">
                正在载入指定名录园林的程序化缩尺蓝本与空间构件至造园工坊，请稍候。
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#181F26]">
      {/* Hidden JSON File Input for Top Bar Import */}
      <input
        id="studio-import-blueprint-file"
        name="studio-import-blueprint-file"
        ref={importFileRef}
        type="file"
        accept=".json,application/json"
        aria-label="导入园林蓝图 JSON 文件"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportJsonFile(f);
          e.target.value = '';
        }}
      />

      {/* TOP STUDIO COMMAND RIBBON */}
      <div className="z-20 flex min-h-13 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#2E3A42]/16 bg-[#F6F2E9] px-3 py-1.5 text-[#181F26] shadow-xs lg:h-13 lg:flex-nowrap lg:gap-3 lg:px-3.5 lg:py-0">
        {/* Left: Editable Garden Title, Origin Badge & Template Switcher */}
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTemplateModalTab('renovate');
              setTemplateModalOpen(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#2E3A42]/18 bg-[#FBF9F4] px-2.5 py-1.5 text-xs font-medium text-[#181F26] transition-colors hover:border-[#A9382C]/50 hover:text-[#A9382C]"
            title="新建园林、切换 108 园改建底图或打开作品集"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#A9382C]" />
            <span>新建 / 换底图</span>
          </button>

          <div className="hidden h-5 w-px bg-[#2E3A42]/14 sm:block" />

          <div className="flex min-w-0 items-center gap-1.5">
            <input
              id="studio-garden-name"
              name="studio-garden-name"
              type="text"
              value={blueprint.name}
              maxLength={28}
              aria-label="当前园林名称"
              title="编辑当前园林名称"
              onChange={(e) =>
                commitBlueprint(
                  (curr) => ({ ...curr, name: e.target.value }),
                  'rename-garden',
                )
              }
              className="w-36 truncate rounded-md border border-transparent bg-transparent px-1.5 py-1 font-serif-sc text-sm font-bold text-[#181F26] transition-colors hover:border-[#2E3A42]/18 hover:bg-[#FBF9F4] focus:border-[#A9382C] focus:bg-[#FBF9F4] focus:outline-none sm:w-44"
            />
            {baseGardenName ? (
              <span className="hidden shrink-0 items-center rounded-full border border-[#A9382C]/30 bg-[#A9382C]/8 px-2 py-0.5 text-[10px] font-medium text-[#A9382C] lg:inline-flex">
                改建自：{baseGardenName}
              </span>
            ) : (
              <span className="hidden shrink-0 items-center rounded-full border border-[#4D6E59]/30 bg-[#4D6E59]/10 px-2 py-0.5 text-[10px] font-medium text-[#355240] lg:inline-flex">
                原创 · {blueprint.gridSize}×{blueprint.gridSize}
              </span>
            )}
          </div>
        </div>

        {/* Center: Instant 3-Mode Switcher (Build / Walk Inside / Inspect Structure) */}
        <div className="flex max-w-full shrink-0 items-center overflow-x-auto rounded-xl border border-[#2E3A42]/15 bg-[#EFE9DC] p-1">
          {[
            {
              id: 'build' as const,
              label: '营建编辑',
              icon: Hammer,
            },
            {
              id: 'walk' as const,
              label: '漫步试游',
              icon: Footprints,
            },
            {
              id: 'dissect' as const,
              label: '拆解检验',
              icon: Layers,
            },
          ].map((m) => {
            const Icon = m.icon;
            const active = studioMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                title={`切换至${m.label}模式`}
                onClick={() => {
                  setStudioMode(m.id);
                  if (m.id === 'dissect') {
                    setInspectorTab('metrics');
                  }
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-[#181F26] text-[#F6F2E9] shadow-sm'
                    : 'text-[#2E3A42] hover:text-[#181F26]'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    active ? 'text-[#E5B977]' : 'text-[#6E787B]'
                  }`}
                />
                <span className="font-serif-sc">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Undo/Redo, Live Score, Save, Export/Import, Reset */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Undo / Redo */}
          <div className="flex items-center rounded-lg border border-[#2E3A42]/15 bg-[#FBF9F4] p-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.past.length === 0}
              aria-label={`撤销上一步操作，剩余 ${history.past.length} 步`}
              title={`撤销 (⌘Z) · 剩余 ${history.past.length} 步`}
              className="rounded-md p-1.5 text-[#2E3A42] transition-colors hover:bg-[#EFE9DC] disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={history.future.length === 0}
              aria-label={`重做下一步操作，剩余 ${history.future.length} 步`}
              title={`重做 (⌘⇧Z) · 剩余 ${history.future.length} 步`}
              className="rounded-md p-1.5 text-[#2E3A42] transition-colors hover:bg-[#EFE9DC] disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Live 《园冶》 Score Pill */}
          <button
            type="button"
            onClick={() => setInspectorTab('metrics')}
            className="hidden items-center gap-1.5 rounded-lg border border-[#B88B4A]/45 bg-[#B88B4A]/12 px-2.5 py-1.5 text-xs font-semibold text-[#7A5620] transition-colors hover:bg-[#B88B4A]/20 xl:inline-flex"
            title="查看《园冶》实时营造评析与优化建议"
          >
            <Award className="h-3.5 w-3.5 text-[#A9382C]" />
            <span>园冶 {metrics.overallScore}分</span>
          </button>

          {/* High-Quality Post-Processing Toggle */}
          <button
            type="button"
            onClick={() => setHighQuality(!highQuality)}
            aria-label={highQuality ? '关闭高画质后处理' : '开启高画质后处理'}
            aria-pressed={highQuality}
            title="高画质后处理（SSAO 接触阴影 + 夜景辉光）"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              highQuality
                ? 'border-[#B88B4A] bg-[#181F26] text-[#F1D59B] shadow-xs'
                : 'border-[#2E3A42]/15 bg-[#FBF9F4] text-[#2E3A42] hover:border-[#B88B4A] hover:text-[#7A5620]'
            }`}
          >
            <Sparkles
              className={`h-3.5 w-3.5 ${
                highQuality ? 'text-[#E5B977]' : 'text-[#B88B4A]'
              }`}
            />
            <span>高画质</span>
          </button>

          {/* Reset & Clear (always reachable across viewports) */}
          <button
            type="button"
            onClick={handleResetToBase}
            aria-label={
              baseGardenName
                ? `重置至「${baseGardenName}」初始蓝本`
                : '重置为初始地形'
            }
            title={
              baseGardenName
                ? `重置至「${baseGardenName}」初始蓝本`
                : '重置为初始地形'
            }
            className="inline-flex rounded-lg border border-[#2E3A42]/15 bg-[#FBF9F4] p-1.5 text-[#2E3A42] hover:border-[#A9382C]/40 hover:text-[#A9382C]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClearElements}
            aria-label="清空所有已置构件"
            title="清空所有已置构件（保留地形，支持 ⌘Z 撤销）"
            className="inline-flex rounded-lg border border-[#2E3A42]/15 bg-[#FBF9F4] p-1.5 text-[#2E3A42] hover:border-[#A9382C]/40 hover:text-[#A9382C]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          {/* Import / Export JSON */}
          <button
            type="button"
            onClick={() => importFileRef.current?.click()}
            aria-label="导入蓝图 JSON"
            title="导入 .json 蓝图文件"
            className="inline-flex rounded-lg border border-[#2E3A42]/15 bg-[#FBF9F4] p-1.5 text-[#2E3A42] hover:border-[#4D6E59] hover:text-[#355240]"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            aria-label="导出蓝图 JSON"
            title="导出 .json 蓝图文件"
            className="inline-flex rounded-lg border border-[#2E3A42]/15 bg-[#FBF9F4] p-1.5 text-[#2E3A42] hover:border-[#4D6E59] hover:text-[#355240]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          {/* Save Button */}
          <button
            type="button"
            onClick={handleSaveCurrentGarden}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#A9382C] px-3 py-1.5 text-xs font-semibold text-[#F6F2E9] shadow-xs transition-colors hover:bg-[#8A2A20]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>保存作品</span>
          </button>
        </div>
      </div>

      {/* MAIN WORKSPACE ROW */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT DOCK: Build Mode -> ElementPalette | Dissect Mode -> 6-Layer & Single-Building Dissection Controls */}
        {studioMode === 'build' && (
          <div
            className={`${
              mobileDrawer === 'left'
                ? 'absolute inset-y-0 left-0 z-30 flex shadow-2xl'
                : 'hidden'
            } lg:static lg:z-auto lg:flex lg:shadow-none`}
          >
            <ElementPalette
              activeTool={studioTool}
              onChangeTool={setStudioTool}
              terrainBrush={terrainBrush}
              onChangeTerrainBrush={setTerrainBrush}
              brushRadius={brushRadius}
              onChangeBrushRadius={setBrushRadius}
              placeKind={placeKind}
              onSelectPlaceKind={setPlaceKind}
              placeRotationDeg={placeRotationDeg}
              onRotatePlace={handleRotateAction}
              onResetPlaceRotation={() => setPlaceRotationDeg(0)}
              gridSnap={gridSnap}
              onToggleGridSnap={() => setGridSnap((v) => !v)}
              showGrid={showGrid}
              onToggleShowGrid={() => setShowGrid((v) => !v)}
              onClose={() => setMobileDrawer('none')}
            />
          </div>
        )}

        {studioMode === 'dissect' && (
          <aside
            className={`museum-scroll h-full w-72 max-w-[85vw] shrink-0 flex-col gap-4 overflow-y-auto border-r border-[#2E3A42]/14 bg-[#FBF9F4]/96 p-3.5 text-[#181F26] backdrop-blur-md ${
              mobileDrawer === 'left'
                ? 'absolute inset-y-0 left-0 z-30 flex shadow-2xl'
                : 'hidden'
            } lg:static lg:z-auto lg:flex lg:shadow-none`}
          >
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-serif-sc text-sm font-bold text-[#181F26]">
                  自造园林 · 拆解检验
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setStudioDeconstruct({
                        ...DEFAULT_DECONSTRUCT_STATE,
                        enabled: true,
                        layerExplosion: 0,
                        showSightlines: true,
                        showTourPath: true,
                      })
                    }
                    className="inline-flex min-h-6 items-center px-1 text-[10px] text-[#A9382C] hover:underline"
                  >
                    合拢复位
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileDrawer('none')}
                    className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-md p-1 text-[#6E787B] hover:bg-[#EFE9DC] hover:text-[#181F26] lg:hidden"
                    aria-label="关闭拆解图层面板"
                    title="关闭拆解图层面板"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-[11px] leading-4 text-[#6E787B]">
                纵向拉开六个营造图层，并可点选任意建筑拆解其屋顶、梁架、漏窗与台基构造。
              </p>
            </div>

            {/* Vertical Layer Explosion Slider */}
            <div className="rounded-xl border border-[#2E3A42]/12 bg-[#F6F2E9] p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label
                  htmlFor="studio-deconstruct-layer-explosion"
                  className="font-serif-sc font-semibold text-[#181F26]"
                >
                  六层纵深爆炸度
                </label>
                <span className="font-mono font-bold text-[#A9382C]">
                  {Math.round(studioDeconstruct.layerExplosion * 100)}%
                </span>
              </div>
              <input
                id="studio-deconstruct-layer-explosion"
                name="studio-deconstruct-layer-explosion"
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={studioDeconstruct.layerExplosion}
                onChange={(e) =>
                  setStudioDeconstruct((prev) => ({
                    ...prev,
                    enabled: true,
                    layerExplosion: parseFloat(e.target.value),
                  }))
                }
                aria-label="自造园林六层纵深爆炸度"
                title="调节自造园林六层纵深爆炸度"
                className="garden-slider w-full"
              />
              <div className="mt-2.5 flex gap-1.5">
                <button
                  type="button"
                  aria-pressed={studioDeconstruct.showSightlines}
                  onClick={() =>
                    setStudioDeconstruct((prev) => ({
                      ...prev,
                      showSightlines: !prev.showSightlines,
                    }))
                  }
                  className={`inline-flex min-h-6 flex-1 items-center justify-center rounded-md border py-1 text-[11px] font-medium transition-colors ${
                    studioDeconstruct.showSightlines
                      ? 'border-[#A9382C] bg-[#A9382C] text-[#F6F2E9]'
                      : 'border-[#2E3A42]/16 bg-[#FBF9F4] text-[#2E3A42]'
                  }`}
                >
                  视线框景 ({blueprint.sightlines.length})
                </button>
                <button
                  type="button"
                  aria-pressed={studioDeconstruct.showTourPath}
                  onClick={() =>
                    setStudioDeconstruct((prev) => ({
                      ...prev,
                      showTourPath: !prev.showTourPath,
                    }))
                  }
                  className={`inline-flex min-h-6 flex-1 items-center justify-center rounded-md border py-1 text-[11px] font-medium transition-colors ${
                    studioDeconstruct.showTourPath
                      ? 'border-[#4D6E59] bg-[#4D6E59] text-[#F6F2E9]'
                      : 'border-[#2E3A42]/16 bg-[#FBF9F4] text-[#2E3A42]'
                  }`}
                >
                  游线动线
                </button>
              </div>
            </div>

            {/* 6 Architectural Layers */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#2E3A42]">
                六大建筑图层显隐与透明度
              </div>
              {ARCHITECTURAL_LAYER_META.map((layerMeta) => {
                const visible = studioDeconstruct.visibleLayers[layerMeta.id];
                const opacity = studioDeconstruct.layerOpacity[layerMeta.id];
                return (
                  <div
                    key={layerMeta.id}
                    className="rounded-lg border border-[#2E3A42]/12 bg-[#F6F2E9]/70 px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: layerMeta.color }}
                        />
                        <span className="font-serif-sc text-xs font-semibold text-[#181F26]">
                          {layerMeta.label}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={visible ? `隐藏${layerMeta.label}图层` : `显示${layerMeta.label}图层`}
                        aria-pressed={visible}
                        onClick={() =>
                          setStudioDeconstruct((prev) => ({
                            ...prev,
                            visibleLayers: {
                              ...prev.visibleLayers,
                              [layerMeta.id]: !prev.visibleLayers[layerMeta.id],
                            },
                          }))
                        }
                        className={`inline-flex min-h-6 min-w-6 items-center justify-center rounded p-1 transition-colors ${
                          visible
                            ? 'text-[#181F26] hover:bg-[#EFE9DC]'
                            : 'text-[#6E787B]/50 hover:bg-[#EFE9DC]'
                        }`}
                        title={visible ? `隐藏${layerMeta.label}图层` : `显示${layerMeta.label}图层`}
                      >
                        {visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    {visible && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <input
                          id={`studio-deconstruct-opacity-${layerMeta.id}`}
                          name={`studio-deconstruct-opacity-${layerMeta.id}`}
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={opacity}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setStudioDeconstruct((prev) => ({
                              ...prev,
                              layerOpacity: {
                                ...prev.layerOpacity,
                                [layerMeta.id]: val,
                              },
                            }));
                          }}
                          aria-label={`${layerMeta.label}图层透明度`}
                          title={`调节${layerMeta.label}图层透明度`}
                          className="garden-slider flex-1"
                        />
                        <span className="w-8 text-right font-mono text-[10px] text-[#6E787B]">
                          {Math.round(opacity * 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Single-Building Structural Dissection */}
            <div className="rounded-xl border border-[#B88B4A]/35 bg-[#B88B4A]/8 p-3">
              <div className="mb-1.5 font-serif-sc text-xs font-bold text-[#7A5620]">
                单体建筑解剖
              </div>
              {selectedElement ? (
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#181F26]">
                    已选：{selectedElement.plaqueText
                      ? `「${selectedElement.plaqueText}」${selectedElement.name}`
                      : selectedElement.name}
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[10px] text-[#6E787B]">
                      <label htmlFor="studio-deconstruct-building-explode">
                        单体构件拆开度
                      </label>
                      <span className="font-mono font-bold text-[#A9382C]">
                        {Math.round(
                          studioDeconstruct.buildingDissection.explode * 100,
                        )}
                        %
                      </span>
                    </div>
                    <input
                      id="studio-deconstruct-building-explode"
                      name="studio-deconstruct-building-explode"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={studioDeconstruct.buildingDissection.explode}
                      onChange={(e) =>
                        setStudioDeconstruct((prev) => ({
                          ...prev,
                          buildingDissection: {
                            ...prev.buildingDissection,
                            explode: parseFloat(e.target.value),
                          },
                        }))
                      }
                      aria-label="单体建筑构件拆开度"
                      title="调节单体建筑构件拆开度"
                      className="garden-slider w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { key: 'roof', label: '屋顶瓦作' },
                        { key: 'timber', label: '木构梁架' },
                        { key: 'lattice', label: '格扇花窗' },
                        { key: 'foundation', label: '台基柱础' },
                      ] as const
                    ).map((part) => {
                      const on = studioDeconstruct.buildingDissection[part.key];
                      return (
                        <button
                          key={part.key}
                          type="button"
                          aria-pressed={on}
                          title={on ? `隐藏${part.label}` : `显示${part.label}`}
                          onClick={() =>
                            setStudioDeconstruct((prev) => ({
                              ...prev,
                              buildingDissection: {
                                ...prev.buildingDissection,
                                [part.key]: !prev.buildingDissection[part.key],
                              },
                            }))
                          }
                          className={`flex min-h-6 items-center justify-between rounded-md border px-2 py-1 text-[11px] font-medium ${
                            on
                              ? 'border-[#4D6E59] bg-[#4D6E59] text-[#F6F2E9]'
                              : 'border-[#2E3A42]/16 bg-[#FBF9F4] text-[#6E787B]'
                          }`}
                        >
                          <span>{part.label}</span>
                          {on ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <X className="h-3 w-3" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] leading-4 text-[#6E787B]">
                  在三维场景中点击任意厅堂、凉亭或曲廊，即可逐层剖解其屋顶、梁架、花窗与台基。
                </p>
              )}
            </div>
          </aside>
        )}

        {/* CENTER 3D VIEWPORT */}
        <div className="relative min-w-0 flex-1">
          <GardenViewport
            blueprint={blueprint}
            cameraMode={activeCameraMode}
            activeViewpoint={activeWalkViewpoint}
            atmosphere={atmosphere}
            deconstruct={activeDeconstruct}
            interactiveMode={activeInteractiveMode}
            studioTool={studioTool}
            studioTerrainBrush={terrainBrush}
            studioBrushRadius={brushRadius}
            studioPlaceKind={studioTool === 'place_element' ? placeKind : null}
            studioPlaceRotation={placeRotationDeg}
            studioGridSnap={gridSnap}
            showGrid={studioMode === 'build' && showGrid}
            selectedElementId={studioMode === 'walk' ? null : selectedElementId}
            onSelectElement={handleSelectElement}
            onPlaceElement={handlePlaceElement}
            onMoveElement={handleMoveElement}
            onEraseElement={handleEraseElement}
            onPaintTerrain={handlePaintTerrain}
            highQuality={highQuality}
            className="h-full w-full"
          />

          {/* BUILD MODE FLOATING CAMERA & CONTEXT HINT PILL */}
          {studioMode === 'build' && (
            <>
              {/* Top-left subtle active tool indicator */}
              <div className="hud-ink-panel pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full px-3.5 py-1.5 text-xs">
                <span className="h-2 w-2 rounded-full bg-[#E5B977]" />
                {studioTool === 'select' && (
                  <span>点选建筑调整参数，拖曳可直接移动位置</span>
                )}
                {studioTool === 'paint_terrain' && (
                  <span>
                    地形笔刷：<strong>{activeBrushMeta.label}</strong>（拖曳地面涂绘）
                  </span>
                )}
                {studioTool === 'place_element' && (
                  <span>
                    点击地面营建：<strong>{activePlaceMeta?.name}</strong> ·{' '}
                    {placeRotationDeg}°（按 R 旋转）
                  </span>
                )}
                {studioTool === 'erase' && (
                  <span className="text-[#F5B0A8]">
                    拆除模式：点击三维场景中任意构件即刻移除
                  </span>
                )}
              </div>

              {/* Bottom-center quick build camera switcher */}
              <div className="hud-ink-panel absolute bottom-4 left-1/2 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1 rounded-full p-1">
                {(
                  [
                    { id: 'orbit', label: '自由轨道' },
                    { id: 'isometric', label: '轴测鸟瞰' },
                    { id: 'plan', label: '平面总图' },
                  ] as const
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    aria-pressed={buildCameraMode === cam.id}
                    onClick={() => setBuildCameraMode(cam.id)}
                    className={`inline-flex min-h-6 items-center justify-center rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      buildCameraMode === cam.id
                        ? 'bg-[#E5B977] text-[#181F26] font-semibold'
                        : 'text-[#F6F2E9]/85 hover:bg-white/10'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* WALK INSIDE MODE HUD (First-person strolling + 4-season & night-lantern switcher!) */}
          {studioMode === 'walk' && (
            <>
              <div className="hud-ink-panel absolute top-4 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs sm:left-4 sm:px-4">
                <Footprints className="h-4 w-4 text-[#E5B977]" />
                <div>
                  <div className="font-serif-sc font-semibold text-[#F6F2E9]">
                    正在漫步试游「{blueprint.name}」
                  </div>
                  <div className="text-[11px] text-[#F6F2E9]/70">
                    {walkCameraMode === 'first_person'
                      ? 'WASD / 方向键前行 · 鼠标拖曳环视 · 点击路径步移'
                      : '鼠标左键环绕 · 滚轮缩放 · 实时体验自建园林四时气象'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStudioMode('build')}
                  className="ml-2 inline-flex min-h-6 items-center justify-center rounded-lg bg-[#A9382C] px-2.5 py-1 text-[11px] font-medium text-[#F6F2E9] hover:bg-[#8A2A20]"
                >
                  返回营建
                </button>
              </div>

              {/* Bottom Walk Camera & 4-Season / Night Atmosphere Bar */}
              <div
                className={`hud-ink-panel absolute left-1/2 flex max-w-[95%] -translate-x-1/2 flex-wrap items-center justify-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs transition-all ${
                  walkCameraMode === 'first_person' ? 'bottom-14' : 'bottom-4'
                }`}
              >
                {/* Walk Camera Modes */}
                <div className="flex items-center gap-1 rounded-lg bg-white/8 p-0.5">
                  {(
                    [
                      { id: 'first_person', label: '第一人称漫步' },
                      { id: 'orbit', label: '鸟瞰环游' },
                      { id: 'framing', label: '漏窗框景' },
                      { id: 'viewpoint', label: '景致巡览' },
                    ] as const
                  ).map((cm) => (
                    <button
                      key={cm.id}
                      type="button"
                      aria-label={`漫步视角：${cm.label}`}
                      title={`切换漫步视角：${cm.label}`}
                      aria-pressed={walkCameraMode === cm.id}
                      onClick={() => setWalkCameraMode(cm.id)}
                      className={`inline-flex min-h-6 items-center justify-center rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        walkCameraMode === cm.id
                          ? 'bg-[#E5B977] text-[#181F26] font-semibold'
                          : 'text-[#F6F2E9]/85 hover:bg-white/10'
                      }`}
                    >
                      {cm.label}
                    </button>
                  ))}
                </div>

                {walkCameraMode === 'viewpoint' &&
                  blueprint.viewpoints.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setWalkViewpointIdx(
                          (i) => (i + 1) % blueprint.viewpoints.length,
                        )
                      }
                      className="inline-flex min-h-6 items-center gap-1 rounded-lg border border-[#E5B977]/40 bg-[#E5B977]/15 px-2.5 py-1 text-[11px] text-[#F6F2E9] hover:bg-[#E5B977]/25"
                    >
                      <Compass className="h-3.5 w-3.5 text-[#E5B977]" />
                      <span>
                        {activeWalkViewpoint?.name ?? '切换机位'} (
                        {(walkViewpointIdx % blueprint.viewpoints.length) + 1}/
                        {blueprint.viewpoints.length})
                      </span>
                    </button>
                  )}

                <div className="hidden h-5 w-px bg-white/15 md:block" />

                {/* 4 Seasons */}
                <div className="flex items-center gap-1 rounded-lg bg-white/8 p-0.5">
                  {SEASON_OPTIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`季节：${s.label}`}
                      title={`切换季节：${s.label}`}
                      aria-pressed={atmosphere.season === s.id}
                      onClick={() => setSeason(s.id)}
                      className={`inline-flex min-h-6 min-w-6 items-center justify-center rounded-md px-2 py-1 font-serif-sc text-[11px] transition-colors ${
                        atmosphere.season === s.id
                          ? 'bg-[#4D6E59] text-[#F6F2E9] font-semibold'
                          : 'text-[#F6F2E9]/80 hover:bg-white/10'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                {/* Time of Day (including Night Lanterns!) */}
                <div className="flex items-center gap-1 rounded-lg bg-white/8 p-0.5">
                  {TIME_OPTIONS.map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-label={`时段：${t.label}`}
                        title={`切换时段：${t.label}`}
                        aria-pressed={atmosphere.timeOfDay === t.id}
                        onClick={() => setTimeOfDay(t.id)}
                        className={`inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] transition-colors ${
                          atmosphere.timeOfDay === t.id
                            ? 'bg-[#A9382C] text-[#F6F2E9] font-semibold'
                            : 'text-[#F6F2E9]/80 hover:bg-white/10'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Weather */}
                <div className="flex items-center gap-1 rounded-lg bg-white/8 p-0.5">
                  {WEATHER_OPTIONS.map((w) => {
                    const Icon = w.icon;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        aria-label={`天气：${w.label}`}
                        title={`切换天气：${w.label}`}
                        aria-pressed={atmosphere.weather === w.id}
                        onClick={() => setWeather(w.id)}
                        className={`inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] transition-colors ${
                          atmosphere.weather === w.id
                            ? 'bg-[#5C7F84] text-[#F6F2E9] font-semibold'
                            : 'text-[#F6F2E9]/80 hover:bg-white/10'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        <span>{w.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* MOBILE / TABLET (<1024px) COLLAPSIBLE DRAWER TOGGLES */}
          {studioMode !== 'walk' && (
            <div className="pointer-events-none absolute inset-x-3 bottom-14 z-20 flex items-center justify-between lg:hidden">
              <button
                type="button"
                aria-expanded={mobileDrawer === 'left'}
                aria-label={studioMode === 'dissect' ? '展开拆解图层面板' : '展开苏作构件库面板'}
                onClick={() =>
                  setMobileDrawer((d) => (d === 'left' ? 'none' : 'left'))
                }
                className="hud-ink-panel pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow-lg"
              >
                {studioMode === 'dissect' ? (
                  <>
                    <Layers className="h-3.5 w-3.5 text-[#E5B977]" />
                    <span>拆解图层</span>
                  </>
                ) : (
                  <>
                    <Hammer className="h-3.5 w-3.5 text-[#E5B977]" />
                    <span>构件库</span>
                  </>
                )}
              </button>
              <button
                type="button"
                aria-expanded={mobileDrawer === 'right'}
                aria-label="展开属性与园冶评析面板"
                onClick={() =>
                  setMobileDrawer((d) => (d === 'right' ? 'none' : 'right'))
                }
                className="hud-ink-panel pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow-lg"
              >
                <Sliders className="h-3.5 w-3.5 text-[#E5B977]" />
                <span>属性 / 评析</span>
              </button>
            </div>
          )}

          {/* Toast Feedback Banner */}
          {toast && (
            <div
              className={`animate-ink-in absolute top-4 right-4 z-30 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md ${
                toast.tone === 'error'
                  ? 'border-[#A9382C] bg-[#3B1714]/92 text-[#FCE7E5]'
                  : toast.tone === 'success'
                    ? 'border-[#4D6E59] bg-[#1A2B22]/92 text-[#EBF5EE]'
                    : 'border-[#B88B4A]/50 bg-[#181F26]/90 text-[#F6F2E9]'
              }`}
            >
              <span>{toast.text}</span>
            </div>
          )}
        </div>

        {/* RIGHT DOCK: PropertyInspector & Live 《园冶》 Metrics (shown in Build & Dissect modes) */}
        {studioMode !== 'walk' && (
          <div
            className={`${
              mobileDrawer === 'right'
                ? 'absolute inset-y-0 right-0 z-30 flex shadow-2xl'
                : 'hidden'
            } lg:static lg:z-auto lg:flex lg:shadow-none`}
          >
            <PropertyInspector
              blueprint={blueprint}
              selectedElement={selectedElement}
              metrics={metrics}
              activeTab={inspectorTab}
              onChangeTab={setInspectorTab}
              onSelectElement={handleSelectElement}
              onUpdateElement={handleUpdateElement}
              onDuplicateElement={handleDuplicateElement}
              onDeleteElement={handleEraseElement}
              showSightlinesOverlay={
                studioMode === 'dissect'
                  ? studioDeconstruct.showSightlines
                  : showBuildSightlines
              }
              onToggleSightlinesOverlay={() => {
                if (studioMode === 'dissect') {
                  setStudioDeconstruct((prev) => ({
                    ...prev,
                    showSightlines: !prev.showSightlines,
                  }));
                } else {
                  setShowBuildSightlines((prev) => !prev);
                }
              }}
              onClose={() => setMobileDrawer('none')}
            />
          </div>
        )}
      </div>

      {/* TEMPLATE PICKER MODAL (From Scratch / Renovate 108 Gardens / My Saved Gardens) */}
      <TemplatePickerModal
        isOpen={templateModalOpen}
        initialTab={templateModalTab}
        savedGardens={customGardens}
        currentBaseGardenId={baseGardenId}
        onClose={() => setTemplateModalOpen(false)}
        onCreateFromScratch={handleCreateFromScratch}
        onSelectBaseGarden={handleSelectBaseGarden}
        onLoadSavedGarden={handleLoadSavedGarden}
        onDeleteSavedGarden={handleDeleteSavedGarden}
        onImportJsonFile={handleImportJsonFile}
      />
    </div>
  );
};
