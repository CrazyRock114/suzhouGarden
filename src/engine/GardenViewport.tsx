import React, { useEffect, useRef, useState } from 'react';
import type {
  AtmosphereState,
  CameraMode,
  DeconstructState,
  ElementKind,
  GardenBlueprint,
  StudioTool,
  TerrainCellType,
} from '../types/blueprint';
import type { ScenicViewpoint } from '../types/garden';
import { GardenSceneEngine } from './GardenSceneEngine';

export interface GardenViewportProps {
  blueprint: GardenBlueprint;
  cameraMode: CameraMode;
  activeViewpoint?: ScenicViewpoint | null;
  atmosphere: AtmosphereState;
  deconstruct?: DeconstructState;
  interactiveMode?: 'tour' | 'deconstruct' | 'studio';
  studioTool?: StudioTool;
  studioTerrainBrush?: TerrainCellType;
  studioBrushRadius?: number;
  studioPlaceKind?: ElementKind | null;
  studioPlaceRotation?: number;
  studioGridSnap?: boolean;
  showGrid?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (elementId: string | null) => void;
  onPlaceElement?: (x: number, z: number) => void;
  onMoveElement?: (elementId: string, x: number, z: number) => void;
  onEraseElement?: (elementId: string) => void;
  onPaintTerrain?: (cells: Array<{ row: number; col: number }>) => void;
  autoRotateDemo?: boolean;
  showFirstPersonHint?: boolean;
  highQuality?: boolean;
  previewMode?: boolean;
  className?: string;
}

export const GardenViewport: React.FC<GardenViewportProps> = ({
  blueprint,
  cameraMode,
  activeViewpoint = null,
  atmosphere,
  deconstruct,
  interactiveMode = 'tour',
  studioTool = 'select',
  studioTerrainBrush = 'water',
  studioBrushRadius = 1,
  studioPlaceKind = null,
  studioPlaceRotation = 0,
  studioGridSnap = true,
  showGrid = false,
  selectedElementId = null,
  onSelectElement,
  onPlaceElement,
  onMoveElement,
  onEraseElement,
  onPaintTerrain,
  autoRotateDemo = false,
  showFirstPersonHint = false,
  highQuality = false,
  previewMode = false,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GardenSceneEngine | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({
    onSelectElement,
    onPlaceElement,
    onMoveElement,
    onEraseElement,
    onPaintTerrain,
  });

  useEffect(() => {
    callbacksRef.current = {
      onSelectElement,
      onPlaceElement,
      onMoveElement,
      onEraseElement,
      onPaintTerrain,
    };
  }, [onSelectElement, onPlaceElement, onMoveElement, onEraseElement, onPaintTerrain]);

  // Mount Three.js scene controller once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let engine: GardenSceneEngine | null = null;
    try {
      engine = new GardenSceneEngine(
        el,
        {
          onSelectElement: (id) => callbacksRef.current.onSelectElement?.(id),
          onPlaceElement: (x, z) => callbacksRef.current.onPlaceElement?.(x, z),
          onMoveElement: (id, x, z) => callbacksRef.current.onMoveElement?.(id, x, z),
          onEraseElement: (id) => callbacksRef.current.onEraseElement?.(id),
          onPaintTerrain: (cells) => callbacksRef.current.onPaintTerrain?.(cells),
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
        },
        { previewMode },
      );
      engineRef.current = engine;
      engine.setHighQuality(highQuality);
      setWebglError(null);
      setContextLost(false);
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : '浏览器暂不支持 WebGL 三维渲染引擎',
      );
    }

    // Pause WebGL rAF completely whenever viewport is scrolled offscreen (0% idle GPU/CPU)
    let observer: IntersectionObserver | null = null;
    if (engine && typeof IntersectionObserver !== 'undefined') {
      const targetEngine = engine;
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            targetEngine.setPaused(!entry.isIntersecting);
          }
        },
        { threshold: 0.02 },
      );
      observer.observe(el);
    }

    return () => {
      observer?.disconnect();
      engine?.dispose();
      engineRef.current = null;
    };
  }, [previewMode]);

  // Sync Blueprint (incremental diff inside engine)
  useEffect(() => {
    engineRef.current?.setBlueprint(blueprint);
  }, [blueprint]);

  // Sync Atmosphere (Season / TimeOfDay / Weather)
  useEffect(() => {
    engineRef.current?.setAtmosphere(atmosphere);
  }, [atmosphere]);

  // Sync Deconstruction State
  useEffect(() => {
    engineRef.current?.setDeconstruct(deconstruct);
  }, [deconstruct]);

  // Sync High-Quality Post-Processing (SSAO + Selective Bloom)
  useEffect(() => {
    engineRef.current?.setHighQuality(highQuality);
  }, [highQuality]);

  // Sync Camera Mode & Active Viewpoint
  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode, activeViewpoint);
  }, [cameraMode, activeViewpoint]);

  // Sync Studio Editing & Selection Config
  useEffect(() => {
    engineRef.current?.setStudioConfig({
      interactiveMode,
      studioTool,
      studioTerrainBrush,
      studioBrushRadius,
      studioPlaceKind,
      studioPlaceRotation,
      studioGridSnap,
      showGrid,
      selectedElementId,
      autoRotateDemo,
    });
  }, [
    interactiveMode,
    studioTool,
    studioTerrainBrush,
    studioBrushRadius,
    studioPlaceKind,
    studioPlaceRotation,
    studioGridSnap,
    showGrid,
    selectedElementId,
    autoRotateDemo,
  ]);

  const cursorClass =
    interactiveMode === 'studio'
      ? studioTool === 'place_element' || studioTool === 'paint_terrain'
        ? 'cursor-crosshair'
        : studioTool === 'erase'
          ? 'cursor-pointer'
          : 'cursor-grab active:cursor-grabbing'
      : 'cursor-grab active:cursor-grabbing';

  return (
    <div
      className={`canvas-viewport-root relative w-full h-full overflow-hidden select-none ${cursorClass} ${className}`}
    >
      <div ref={containerRef} className="w-full h-full" />

      {showFirstPersonHint && cameraMode === 'first_person' && !webglError && !contextLost && (
        <div
          className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full px-4 py-1.5 text-xs tracking-wide shadow-md backdrop-blur-md"
          style={{
            background: 'rgba(24, 31, 38, 0.72)',
            color: '#F6F2E9',
            border: '1px solid rgba(184, 139, 74, 0.35)',
          }}
        >
          WASD / 方向键漫步 · 拖拽环顾四周 · 点击路径自动前行
        </div>
      )}

      {contextLost && !webglError && (
        <div
          className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 text-center backdrop-blur-xs"
          style={{ background: 'rgba(239, 233, 220, 0.88)', color: '#181F26' }}
        >
          <div className="mb-1.5 text-base font-semibold">三维画境上下文暂离，正在恢复中…</div>
          <p className="max-w-md text-xs opacity-75">
            浏览器正在重建 WebGL 渲染上下文，片刻后将自动恢复画境。
          </p>
        </div>
      )}

      {webglError && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center"
          style={{ background: '#EFE9DC', color: '#181F26' }}
        >
          <div className="mb-2 text-lg font-semibold">三维画境引擎未能初始化</div>
          <p className="max-w-md text-sm opacity-75">{webglError}</p>
        </div>
      )}
    </div>
  );
};
