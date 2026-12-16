/**
 * LocalStorage persistence & schema-validated JSON import/export for DIY custom gardens.
 * Shares the exact LocalStorage key with `src/store/museumStore.tsx` so state stays synchronized.
 */

import type {
  ArchitecturalLayer,
  ElementCategory,
  ElementKind,
  GardenBlueprint,
  GardenElement,
  LatticePattern,
  RoofStyle,
  SavedCustomGarden,
  SightlineTechnique,
  SightlineVector,
  TerrainCellType,
  TimberFinish,
} from '../types/blueprint';
import type { ScenicViewpoint } from '../types/garden';

export const STUDIO_STORAGE_KEY = 'suzhou_gardens_custom_blueprints_v1';

const VALID_TERRAIN_CELLS = new Set<TerrainCellType>([
  'ground',
  'water',
  'path',
  'paving',
  'moss',
  'mound',
]);

const VALID_LAYERS = new Set<ArchitecturalLayer>([
  'terrain',
  'rockery',
  'walls',
  'corridors',
  'buildings',
  'flora',
]);

const VALID_CATEGORIES = new Set<ElementCategory>([
  'building',
  'corridor',
  'wall',
  'bridge',
  'rockery',
  'flora',
  'ornament',
]);

const VALID_ELEMENT_KINDS = new Set<ElementKind>([
  'hall_main',
  'hall_mandarin',
  'study',
  'pavilion_hex',
  'pavilion_square',
  'pavilion_fan',
  'pavilion_half',
  'tower',
  'waterside_lounge',
  'stone_boat',
  'corridor_straight',
  'corridor_corner',
  'corridor_water',
  'bridge_zigzag',
  'bridge_arch',
  'stepping_stones',
  'wall_white',
  'gate_moon',
  'gate_begonia',
  'wall_lattice',
  'rock_taihu_peak',
  'rock_yellow_hill',
  'rock_cave',
  'rock_scatter',
  'tree_pine',
  'tree_willow',
  'tree_maple',
  'bamboo_grove',
  'tree_plum',
  'tree_magnolia',
  'tree_osmanthus',
  'plant_banana',
  'lotus_pond',
  'lantern_stone',
  'stone_table',
]);

const VALID_ROOF_STYLES = new Set<RoofStyle>([
  'xieshan',
  'yingshan',
  'juanpeng',
  'zuanjian',
]);

const VALID_TIMBER_FINISHES = new Set<TimberFinish>([
  'chestnut',
  'vermilion',
  'nanmu',
]);

const VALID_LATTICE_PATTERNS = new Set<LatticePattern>([
  'ice_crack',
  'begonia',
  'swastika',
  'rhombus',
  'octagonal',
]);

const VALID_SIGHTLINE_TECHNIQUES = new Set<SightlineTechnique>([
  '框景',
  '对景',
  '借景',
  '漏景',
  '夹景',
]);

const VALID_VISUAL_VARIANTS = new Set<NonNullable<GardenElement['visualVariant']>>([
  'subo_geometric',
  'subo_sliced_stone',
  'pagoda',
  'cloud_wall',
  'courtyard_hall',
]);

let storageIdSeq = 0;
function nextImportId(prefix: string): string {
  storageIdSeq += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${storageIdSeq}`;
}

export interface ExportedBlueprintEnvelope {
  schema: 'suzhou-garden-blueprint/v1';
  exportedAt: string;
  description?: string;
  baseGardenId?: string;
  baseGardenName?: string;
  blueprint: GardenBlueprint;
}

export type ImportBlueprintResult =
  | {
      ok: true;
      blueprint: GardenBlueprint;
      meta?: {
        description?: string;
        baseGardenId?: string;
        baseGardenName?: string;
      };
    }
  | {
      ok: false;
      error: string;
    };

/** Deep clones a GardenBlueprint safely for undo/redo snapshots and non-mutating edits. */
export function cloneBlueprint(blueprint: GardenBlueprint): GardenBlueprint {
  return {
    ...blueprint,
    terrain: blueprint.terrain.map((row) => [...row]),
    elements: blueprint.elements.map((el) => ({
      ...el,
      structuralSpec: el.structuralSpec ? { ...el.structuralSpec } : undefined,
    })),
    sightlines: blueprint.sightlines.map((sl) => ({
      ...sl,
      from: [...sl.from] as [number, number, number],
      to: [...sl.to] as [number, number, number],
    })),
    tourPath: blueprint.tourPath.map(([x, z]) => [x, z] as [number, number]),
    viewpoints: blueprint.viewpoints.map((vp) => ({
      ...vp,
      cameraPos: [...vp.cameraPos] as [number, number, number],
      lookAt: [...vp.lookAt] as [number, number, number],
    })),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isTuple3(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    isFiniteNum(value[0]) &&
    isFiniteNum(value[1]) &&
    isFiniteNum(value[2])
  );
}

function validateBlueprintObject(raw: unknown): {
  ok: true;
  blueprint: GardenBlueprint;
} | {
  ok: false;
  error: string;
} {
  if (!isRecord(raw)) {
    return { ok: false, error: '蓝图数据格式错误：根节点必须是 JSON 对象。' };
  }

  const name =
    typeof raw.name === 'string' && raw.name.trim().length > 0
      ? raw.name.trim().slice(0, 48)
      : '未命名苏园';

  const gridSize = raw.gridSize;
  if (
    !isFiniteNum(gridSize) ||
    !Number.isInteger(gridSize) ||
    gridSize < 10 ||
    gridSize > 64
  ) {
    return {
      ok: false,
      error: '蓝图网格尺寸（gridSize）无效，需为 10 至 64 之间的整数。',
    };
  }

  const cellSize = isFiniteNum(raw.cellSize) && raw.cellSize > 0.25 && raw.cellSize <= 10
    ? raw.cellSize
    : 2;

  if (!Array.isArray(raw.terrain) || raw.terrain.length !== gridSize) {
    return {
      ok: false,
      error: `地形矩阵（terrain）行数与网格尺寸 ${gridSize}×${gridSize} 不匹配。`,
    };
  }

  const terrain: TerrainCellType[][] = [];
  for (let r = 0; r < gridSize; r++) {
    const row = raw.terrain[r];
    if (!Array.isArray(row) || row.length !== gridSize) {
      return {
        ok: false,
        error: `地形矩阵第 ${r + 1} 行长度与网格尺寸 ${gridSize} 不匹配。`,
      };
    }
    const cleanRow: TerrainCellType[] = [];
    for (let c = 0; c < gridSize; c++) {
      const cell = row[c];
      if (typeof cell !== 'string' || !VALID_TERRAIN_CELLS.has(cell as TerrainCellType)) {
        return {
          ok: false,
          error: `地形矩阵坐标 (${r}, ${c}) 包含未知地貌类型「${String(cell)}」。`,
        };
      }
      cleanRow.push(cell as TerrainCellType);
    }
    terrain.push(cleanRow);
  }

  if (!Array.isArray(raw.elements)) {
    return { ok: false, error: '蓝图缺少构件列表（elements 数组）。' };
  }

  const maxCoord = (gridSize * cellSize) / 2 + 4;
  const seenIds = new Set<string>();
  const elements: GardenElement[] = [];

  for (let i = 0; i < raw.elements.length; i++) {
    const item = raw.elements[i];
    if (!isRecord(item)) {
      return { ok: false, error: `第 ${i + 1} 个构件数据结构无效。` };
    }

    if (
      typeof item.kind !== 'string' ||
      !VALID_ELEMENT_KINDS.has(item.kind as ElementKind)
    ) {
      return {
        ok: false,
        error: `第 ${i + 1} 个构件包含未知类型「${String(item.kind)}」。`,
      };
    }

    if (
      typeof item.category !== 'string' ||
      !VALID_CATEGORIES.has(item.category as ElementCategory)
    ) {
      return {
        ok: false,
        error: `第 ${i + 1} 个构件类别「${String(item.category)}」不受支持。`,
      };
    }

    if (
      typeof item.layer !== 'string' ||
      !VALID_LAYERS.has(item.layer as ArchitecturalLayer)
    ) {
      return {
        ok: false,
        error: `第 ${i + 1} 个构件图层「${String(item.layer)}」不受支持。`,
      };
    }

    if (!isFiniteNum(item.x) || !isFiniteNum(item.z)) {
      return { ok: false, error: `第 ${i + 1} 个构件坐标 (x, z) 无效。` };
    }

    let id =
      typeof item.id === 'string' && item.id.trim().length > 0
        ? item.id.trim()
        : nextImportId(`el-import-${i}`);
    while (seenIds.has(id)) {
      id = `${id}-${i}`;
    }
    seenIds.add(id);

    const cleanEl: GardenElement = {
      id,
      kind: item.kind as ElementKind,
      category: item.category as ElementCategory,
      layer: item.layer as ArchitecturalLayer,
      name:
        typeof item.name === 'string' && item.name.trim().length > 0
          ? item.name.trim().slice(0, 32)
          : item.kind,
      label:
        typeof item.label === 'string' && item.label.trim().length > 0
          ? item.label.trim().slice(0, 32)
          : undefined,
      x: Math.max(-maxCoord, Math.min(maxCoord, item.x)),
      z: Math.max(-maxCoord, Math.min(maxCoord, item.z)),
      yOffset: isFiniteNum(item.yOffset)
        ? Math.max(-3, Math.min(12, item.yOffset))
        : 0,
      rotation: isFiniteNum(item.rotation) ? item.rotation : 0,
      scale: isFiniteNum(item.scale)
        ? Math.max(0.3, Math.min(3, item.scale))
        : 1,
      roofStyle:
        typeof item.roofStyle === 'string' &&
        VALID_ROOF_STYLES.has(item.roofStyle as RoofStyle)
          ? (item.roofStyle as RoofStyle)
          : undefined,
      timberFinish:
        typeof item.timberFinish === 'string' &&
        VALID_TIMBER_FINISHES.has(item.timberFinish as TimberFinish)
          ? (item.timberFinish as TimberFinish)
          : undefined,
      latticePattern:
        typeof item.latticePattern === 'string' &&
        VALID_LATTICE_PATTERNS.has(item.latticePattern as LatticePattern)
          ? (item.latticePattern as LatticePattern)
          : undefined,
      plaqueText:
        typeof item.plaqueText === 'string'
          ? item.plaqueText.trim().slice(0, 16) || undefined
          : undefined,
      rockeryType:
        item.rockeryType === '太湖石' ||
        item.rockeryType === '黄石' ||
        item.rockeryType === '湖石黄石并用'
          ? item.rockeryType
          : undefined,
      architecturalNote:
        typeof item.architecturalNote === 'string'
          ? item.architecturalNote.slice(0, 240)
          : undefined,
      structuralSpec:
        isRecord(item.structuralSpec) &&
        typeof item.structuralSpec.roof === 'string' &&
        typeof item.structuralSpec.timber === 'string' &&
        typeof item.structuralSpec.lattice === 'string' &&
        typeof item.structuralSpec.foundation === 'string'
          ? {
              roof: item.structuralSpec.roof,
              timber: item.structuralSpec.timber,
              lattice: item.structuralSpec.lattice,
              foundation: item.structuralSpec.foundation,
            }
          : undefined,
      visualVariant:
        typeof item.visualVariant === 'string' &&
        VALID_VISUAL_VARIANTS.has(
          item.visualVariant as NonNullable<GardenElement['visualVariant']>,
        )
          ? (item.visualVariant as GardenElement['visualVariant'])
          : undefined,
    };

    elements.push(cleanEl);
  }

  // Optional sightlines sanitization
  const sightlines: SightlineVector[] = [];
  if (Array.isArray(raw.sightlines)) {
    for (let i = 0; i < raw.sightlines.length; i++) {
      const sl = raw.sightlines[i];
      if (
        isRecord(sl) &&
        typeof sl.label === 'string' &&
        typeof sl.technique === 'string' &&
        VALID_SIGHTLINE_TECHNIQUES.has(sl.technique as SightlineTechnique) &&
        isTuple3(sl.from) &&
        isTuple3(sl.to)
      ) {
        sightlines.push({
          id: typeof sl.id === 'string' ? sl.id : `sl-${i}`,
          label: sl.label,
          technique: sl.technique as SightlineTechnique,
          from: [sl.from[0], sl.from[1], sl.from[2]],
          to: [sl.to[0], sl.to[1], sl.to[2]],
          description: typeof sl.description === 'string' ? sl.description : '',
        });
      }
    }
  }

  // Optional tourPath sanitization
  const tourPath: [number, number][] = [];
  if (Array.isArray(raw.tourPath)) {
    for (const pt of raw.tourPath) {
      if (Array.isArray(pt) && pt.length === 2 && isFiniteNum(pt[0]) && isFiniteNum(pt[1])) {
        tourPath.push([pt[0], pt[1]]);
      }
    }
  }

  // Optional viewpoints sanitization
  const viewpoints: ScenicViewpoint[] = [];
  if (Array.isArray(raw.viewpoints)) {
    for (let i = 0; i < raw.viewpoints.length; i++) {
      const vp = raw.viewpoints[i];
      if (
        isRecord(vp) &&
        typeof vp.name === 'string' &&
        isTuple3(vp.cameraPos) &&
        isTuple3(vp.lookAt)
      ) {
        viewpoints.push({
          id: typeof vp.id === 'string' ? vp.id : `vp-${i}`,
          name: vp.name,
          subtitle: typeof vp.subtitle === 'string' ? vp.subtitle : '自定义视角',
          description: typeof vp.description === 'string' ? vp.description : '',
          poeticQuote: typeof vp.poeticQuote === 'string' ? vp.poeticQuote : undefined,
          cameraPos: [vp.cameraPos[0], vp.cameraPos[1], vp.cameraPos[2]],
          lookAt: [vp.lookAt[0], vp.lookAt[1], vp.lookAt[2]],
          mode: vp.mode === 'framing' ? 'framing' : 'viewpoint',
        });
      }
    }
  }

  const blueprint: GardenBlueprint = {
    id:
      typeof raw.id === 'string' && raw.id.trim().length > 0
        ? raw.id.trim()
        : nextImportId('custom'),
    gardenId: typeof raw.gardenId === 'string' ? raw.gardenId : undefined,
    name,
    author: typeof raw.author === 'string' ? raw.author : '工坊营造师',
    gridSize,
    cellSize,
    terrain,
    elements,
    sightlines,
    tourPath,
    viewpoints,
    updatedAt: new Date().toISOString(),
  };

  return { ok: true, blueprint };
}

/** Reads all saved custom gardens from LocalStorage. */
export function loadSavedGardens(): SavedCustomGarden[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STUDIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SavedCustomGarden[] = [];
    for (const item of parsed) {
      if (
        isRecord(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        isRecord(item.blueprint)
      ) {
        const checked = validateBlueprintObject(item.blueprint);
        if (checked.ok) {
          valid.push({
            id: item.id,
            name: item.name,
            description:
              typeof item.description === 'string' ? item.description : '',
            baseGardenId:
              typeof item.baseGardenId === 'string'
                ? item.baseGardenId
                : undefined,
            baseGardenName:
              typeof item.baseGardenName === 'string'
                ? item.baseGardenName
                : undefined,
            createdAt:
              typeof item.createdAt === 'string'
                ? item.createdAt
                : new Date().toISOString(),
            updatedAt:
              typeof item.updatedAt === 'string'
                ? item.updatedAt
                : new Date().toISOString(),
            blueprint: checked.blueprint,
          });
        }
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export interface StorageMutationResult {
  ok: boolean;
  entries: SavedCustomGarden[];
  error?: string;
}

function formatStorageError(err: unknown): string {
  if (
    err instanceof DOMException &&
    (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014)
  ) {
    return '本地存储空间已满，无法保存更多园林作品，请先删除旧作品或导出 JSON 备份。';
  }
  if (err instanceof Error && /quota/i.test(err.message)) {
    return '本地存储空间已满，无法保存更多园林作品，请先删除旧作品或导出 JSON 备份。';
  }
  return '写入本地存储失败，请检查浏览器存储权限或导出 JSON 备份。';
}

/** Synchronously inserts or updates a SavedCustomGarden in LocalStorage and reports storage errors. */
export function trySaveCustomGarden(
  entry: SavedCustomGarden,
): StorageMutationResult {
  const existing = loadSavedGardens();
  const idx = existing.findIndex((item) => item.id === entry.id);
  const next =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? entry : item))
      : [entry, ...existing];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      return {
        ok: false,
        entries: existing,
        error: formatStorageError(err),
      };
    }
  }
  return { ok: true, entries: next };
}

/** Synchronously removes a saved custom garden by ID from LocalStorage and reports storage errors. */
export function tryDeleteCustomGarden(id: string): StorageMutationResult {
  const existing = loadSavedGardens();
  const next = existing.filter((item) => item.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      return {
        ok: false,
        entries: existing,
        error: formatStorageError(err),
      };
    }
  }
  return { ok: true, entries: next };
}

/** Inserts or updates a SavedCustomGarden in LocalStorage and returns the updated list. */
export function saveCustomGarden(entry: SavedCustomGarden): SavedCustomGarden[] {
  return trySaveCustomGarden(entry).entries;
}

/** Removes a saved custom garden by ID from LocalStorage and returns the updated list. */
export function deleteCustomGarden(id: string): SavedCustomGarden[] {
  return tryDeleteCustomGarden(id).entries;
}

/** Serializes a GardenBlueprint to a pretty, schema-tagged JSON string. */
export function exportBlueprintJson(
  blueprint: GardenBlueprint,
  meta?: {
    description?: string;
    baseGardenId?: string;
    baseGardenName?: string;
  },
): string {
  const envelope: ExportedBlueprintEnvelope = {
    schema: 'suzhou-garden-blueprint/v1',
    exportedAt: new Date().toISOString(),
    description: meta?.description,
    baseGardenId: meta?.baseGardenId,
    baseGardenName: meta?.baseGardenName,
    blueprint: {
      ...blueprint,
      updatedAt: new Date().toISOString(),
    },
  };
  return JSON.stringify(envelope, null, 2);
}

/** Triggers a browser download of the exported `.json` blueprint file. */
export function downloadBlueprintJson(
  blueprint: GardenBlueprint,
  meta?: {
    description?: string;
    baseGardenId?: string;
    baseGardenName?: string;
  },
): void {
  const json = exportBlueprintJson(blueprint, meta);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = (blueprint.name || 'suzhou-garden')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}-blueprint.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Parses and strictly schema-validates an imported JSON string.
 * Supports wrapped `suzhou-garden-blueprint/v1` envelopes, `SavedCustomGarden`, or raw `GardenBlueprint`.
 */
export function importBlueprintJson(rawJson: string): ImportBlueprintResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: '无法解析 JSON 文件，请确认文件内容格式完整无误。',
    };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: '蓝图文件必须是合法的 JSON 对象。' };
  }

  // Unwrap ExportedBlueprintEnvelope or SavedCustomGarden if present
  const candidate = isRecord(parsed.blueprint) ? parsed.blueprint : parsed;
  const validated = validateBlueprintObject(candidate);
  if (!validated.ok) {
    return validated;
  }

  return {
    ok: true,
    blueprint: validated.blueprint,
    meta: {
      description:
        typeof parsed.description === 'string' ? parsed.description : undefined,
      baseGardenId:
        typeof parsed.baseGardenId === 'string'
          ? parsed.baseGardenId
          : undefined,
      baseGardenName:
        typeof parsed.baseGardenName === 'string'
          ? parsed.baseGardenName
          : undefined,
    },
  };
}
