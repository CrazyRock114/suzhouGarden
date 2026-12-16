import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  ArchitecturalLayer,
  AtmosphereState,
  CameraMode,
  DeconstructState,
  ElementKind,
  GardenBlueprint,
  GardenElement,
  SightlineTechnique,
  StudioTool,
  TerrainCellType,
} from '../types/blueprint';
import type { ScenicViewpoint } from '../types/garden';
import {
  applyAtmosphereToElementGroup,
  buildGardenElementMesh,
  disposeElementGroup,
} from './architectureModels';
import {
  DEFAULT_DECONSTRUCT_STATE,
  gridToWorld,
  worldToGrid,
} from './blueprintGenerator';
import { ELEMENT_CATALOG_BY_KIND } from './elementCatalog';

export interface SceneCallbacks {
  onSelectElement?: (elementId: string | null) => void;
  onPlaceElement?: (x: number, z: number) => void;
  onMoveElement?: (elementId: string, x: number, z: number) => void;
  onEraseElement?: (elementId: string) => void;
  onPaintTerrain?: (cells: Array<{ row: number; col: number }>) => void;
}

export interface StudioInteractionConfig {
  interactiveMode: 'tour' | 'deconstruct' | 'studio';
  studioTool: StudioTool;
  studioTerrainBrush: TerrainCellType;
  studioBrushRadius: number;
  studioPlaceKind: ElementKind | null;
  studioPlaceRotation: number;
  studioGridSnap: boolean;
  showGrid: boolean;
  selectedElementId: string | null;
  autoRotateDemo: boolean;
}

const LAYER_ORDER: ArchitecturalLayer[] = [
  'terrain',
  'rockery',
  'walls',
  'corridors',
  'buildings',
  'flora',
];

const LAYER_EXPLODE_STEP = 4.8;

const LAYER_DATUM_META: Record<
  ArchitecturalLayer,
  { color: number; css: string; label: string }
> = {
  terrain: { color: 0x4d6e59, css: '#4D6E59', label: '01 山水地形' },
  rockery: { color: 0x6e787b, css: '#6E787B', label: '02 叠山理石' },
  walls: { color: 0xb88b4a, css: '#B88B4A', label: '03 粉墙漏窗' },
  corridors: { color: 0x7b5b44, css: '#7B5B44', label: '04 曲廊桥径' },
  buildings: { color: 0xa9382c, css: '#A9382C', label: '05 亭台楼阁' },
  flora: { color: 0x3d7a56, css: '#3D7A56', label: '06 四时花木' },
};

interface LayerDatumVisual {
  group: THREE.Group;
  outlineMat: THREE.LineBasicMaterial;
  planeMat: THREE.MeshBasicMaterial | null;
  badgeMat: THREE.SpriteMaterial;
}

const SIGHTLINE_COLORS: Record<SightlineTechnique, number> = {
  框景: 0xc94232,
  对景: 0xd9a13b,
  借景: 0x3e9b70,
  漏景: 0x3d8fa8,
  夹景: 0xd17432,
};

const BRUSH_RING_COLORS: Record<TerrainCellType, number> = {
  water: 0x2f8596,
  paving: 0xc2b89f,
  path: 0x809099,
  moss: 0x55844d,
  mound: 0x99794f,
  ground: 0xbda98a,
};

interface ElementEntry {
  element: GardenElement;
  signature: string;
  group: THREE.Group;
  partCurrentY: Record<'roof' | 'timber' | 'lattice' | 'foundation', number>;
}

// ============================================================================
// Animated Jiangnan Water Shimmer Shader
// ============================================================================

const WATER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  uniform float uTime;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(p.x * 1.15 + uTime * 1.25) * 0.018 + cos(p.z * 1.35 - uTime * 0.95) * 0.016;
    p.y += wave;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunColor;
  uniform float uRain;
  uniform float uOpacity;

  void main() {
    vec2 p = vWorldPos.xz;
    // Layered gentle Jiangnan water ripples
    float w1 = sin(p.x * 2.1 + uTime * 1.35 + sin(p.y * 1.4 - uTime * 0.6));
    float w2 = cos(p.y * 2.4 - uTime * 1.1 + cos(p.x * 1.7 + uTime * 0.8));
    float ripple = (w1 + w2) * 0.5;

    // Raindrop concentric rings when weather === 'rain'
    float rainRings = 0.0;
    if (uRain > 0.01) {
      vec2 cell = fract(p * 0.48) - 0.5;
      float d = length(cell);
      float t = fract(uTime * 0.9 + sin(dot(floor(p * 0.48), vec2(12.9898, 78.233))) * 43758.5453);
      rainRings = smoothstep(0.05, 0.0, abs(d - t * 0.42)) * (1.0 - t) * uRain * 0.55;
    }

    vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(0.45 + ripple * 0.25, 0.0, 1.0));

    // Fresnel-like grazing sky reflection
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 normal = normalize(vec3(w1 * 0.06, 1.0, w2 * 0.06));
    float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 2.8);
    vec3 col = mix(baseCol, uSkyColor, fresnel * 0.55);

    // Subtle specular sun/moon sparkle
    float spec = pow(max(0.0, ripple * 0.5 + 0.5), 10.0) * 0.28;
    col += uSunColor * (spec + rainRings);

    gl_FragColor = vec4(col, uOpacity);
  }
`;

// ============================================================================
// Main Three.js Garden Scene Engine
// ============================================================================

export class GardenSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  // Lighting & Atmosphere
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private nightLights: THREE.PointLight[] = [];
  private distantHillsGroup: THREE.Group;

  // Architectural Layer Root Groups (For 6-layer vertical explosion!)
  private layerGroups: Record<ArchitecturalLayer, THREE.Group>;
  private layerCurrentY: Record<ArchitecturalLayer, number> = {
    terrain: 0,
    rockery: 0,
    walls: 0,
    corridors: 0,
    buildings: 0,
    flora: 0,
  };

  // Terrain & Animated Water
  private terrainMesh: THREE.Mesh | null = null;
  private terrainTexture: THREE.CanvasTexture | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private waterUniforms: {
    uTime: { value: number };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uSkyColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uRain: { value: number };
    uOpacity: { value: number };
  };
  private terrainSignature = '';

  // Elements registry
  private elementEntries = new Map<string, ElementEntry>();

  // Overlays: Selection Bracket, Sightlines, Tour Path, Grid, Exploded Datums & Rails, Studio Ghost & Brush Ring
  private selectionGroup: THREE.Group;
  private sightlinesGroup: THREE.Group;
  private tourPathGroup: THREE.Group;
  private tourBeacons: Array<{ mesh: THREE.Mesh; offset: number }> = [];
  private tourCurve: THREE.CatmullRomCurve3 | null = null;
  private gridHelper: THREE.GridHelper | null = null;
  private layerDatums: Partial<Record<ArchitecturalLayer, LayerDatumVisual>> = {};
  private elevationRailsGroup: THREE.Group;
  private cornerRailLines: THREE.Line[] = [];
  private cornerRailMat: THREE.LineBasicMaterial;
  private cornerTickGroups: Partial<Record<ArchitecturalLayer, { group: THREE.Group; mat: THREE.LineBasicMaterial }>> = {};
  private datumFadeCurrent = 0;

  private ghostGroup: THREE.Group | null = null;
  private ghostKind: ElementKind | null = null;
  private brushRing: THREE.Mesh;

  // Weather particle systems
  private rainLines: THREE.LineSegments | null = null;
  private snowPoints: THREE.Points | null = null;
  private snowTex: THREE.CanvasTexture;

  // State
  private blueprint: GardenBlueprint | null = null;
  private atmosphere: AtmosphereState = { season: 'spring', timeOfDay: 'noon', weather: 'clear' };
  private baseFogDensity = 0.008;
  private appliedCamStackExp = 0;
  private deconstruct: DeconstructState = { ...DEFAULT_DECONSTRUCT_STATE };
  private cameraMode: CameraMode = 'orbit';
  private activeViewpoint: ScenicViewpoint | null = null;
  private studioCfg: StudioInteractionConfig = {
    interactiveMode: 'tour',
    studioTool: 'select',
    studioTerrainBrush: 'water',
    studioBrushRadius: 1,
    studioPlaceKind: null,
    studioPlaceRotation: 0,
    studioGridSnap: true,
    showGrid: false,
    selectedElementId: null,
    autoRotateDemo: false,
  };
  private callbacks: SceneCallbacks = {};

  // Camera Animation (Cubic Fly-Through)
  private camAnim: {
    active: boolean;
    elapsed: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    fromFov: number;
    toFov: number;
  } = {
    active: false,
    elapsed: 0,
    duration: 0.9,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    fromFov: 48,
    toFov: 48,
  };

  // First-person strolling state
  private fpYaw = 0;
  private fpPitch = -0.06;
  private fpWalkPhase = 0;
  private fpTargetPos: THREE.Vector3 | null = null;
  private keysDown = new Set<string>();
  private isFpDragging = false;
  private fpLastX = 0;
  private fpLastY = 0;

  // Pointer & Raycasting state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private pointerDownPos = { x: 0, y: 0 };
  private isDraggingElement = false;
  private draggingElementId: string | null = null;
  private isPaintingTerrain = false;
  private paintedCellsThisStroke = new Set<string>();

  // Animation loop & ResizeObserver
  private rafId: number | null = null;
  private lastFrameTime = performance.now();
  private elapsedTotal = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(
      Math.max(1, container.clientWidth),
      Math.max(1, container.clientHeight),
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdce8ec);
    this.scene.fog = new THREE.FogExp2(0xdce8ec, 0.0085);

    // 3. Camera & Controls
    const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.15, 420);
    this.camera.position.set(-22, 18, 26);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI * 0.488;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 210;
    this.controls.target.set(0, 1.2, 0);

    // 4. Lighting
    this.hemiLight = new THREE.HemisphereLight(0xeef6f9, 0x7b7868, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e2, 1.55);
    this.sunLight.position.set(28, 36, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    this.sunLight.shadow.camera.left = -34;
    this.sunLight.shadow.camera.right = 34;
    this.sunLight.shadow.camera.top = 34;
    this.sunLight.shadow.camera.bottom = -34;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xbcd5e5, 0.42);
    this.fillLight.position.set(-24, 16, -20);
    this.scene.add(this.fillLight);

    // Warm night-tour point lights positioned around garden halls
    const nightOffsets: [number, number, number][] = [
      [0, 3.8, 8],
      [-9, 3.8, 0],
      [9, 3.8, 0],
      [0, 3.8, -8],
      [-10, 3.8, -10],
      [10, 3.8, 10],
    ];
    for (const [nx, ny, nz] of nightOffsets) {
      const pl = new THREE.PointLight(0xffa94d, 0, 22, 1.5);
      pl.position.set(nx, ny, nz);
      this.scene.add(pl);
      this.nightLights.push(pl);
    }

    // 5. Distant Jiangnan Ink-Wash Hills (远山借景)
    this.distantHillsGroup = this.buildDistantJiangnanHills();
    this.scene.add(this.distantHillsGroup);

    // 6. Architectural Layer Groups
    this.layerGroups = {
      terrain: new THREE.Group(),
      rockery: new THREE.Group(),
      walls: new THREE.Group(),
      corridors: new THREE.Group(),
      buildings: new THREE.Group(),
      flora: new THREE.Group(),
    };
    for (const layer of LAYER_ORDER) {
      this.layerGroups[layer].name = `layer_${layer}`;
      this.scene.add(this.layerGroups[layer]);
    }

    // 7. Water Shader Uniforms
    this.waterUniforms = {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(0x285458) },
      uShallowColor: { value: new THREE.Color(0x4b7d7c) },
      uSkyColor: { value: new THREE.Color(0xcce0e6) },
      uSunColor: { value: new THREE.Color(0xfff2d6) },
      uRain: { value: 0 },
      uOpacity: { value: 0.84 },
    };

    // 8. Overlays
    this.selectionGroup = new THREE.Group();
    this.selectionGroup.visible = false;
    this.scene.add(this.selectionGroup);

    this.sightlinesGroup = new THREE.Group();
    this.sightlinesGroup.visible = false;
    this.scene.add(this.sightlinesGroup);

    this.tourPathGroup = new THREE.Group();
    this.tourPathGroup.visible = false;
    this.scene.add(this.tourPathGroup);

    this.elevationRailsGroup = new THREE.Group();
    this.elevationRailsGroup.visible = false;
    this.scene.add(this.elevationRailsGroup);
    this.cornerRailMat = new THREE.LineBasicMaterial({
      color: 0x2e3a42,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    this.brushRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.0, 36),
      new THREE.MeshBasicMaterial({
        color: 0x2f8596,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.brushRing.rotation.x = -Math.PI / 2;
    this.brushRing.position.y = 0.1;
    this.brushRing.visible = false;
    this.scene.add(this.brushRing);

    this.snowTex = this.createSnowflakeTexture();
    this.initWeatherParticles();

    // 9. Events & Resize
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.applyAtmosphereVisuals();
    this.startLoop();
  }

  // ==========================================================================
  // Public Synchronization API (Called by GardenViewport.tsx)
  // ==========================================================================

  setCallbacks(callbacks: SceneCallbacks) {
    this.callbacks = callbacks;
  }

  setBlueprint(next: GardenBlueprint) {
    const prevId = this.blueprint?.id;
    const prevGridSize = this.blueprint?.gridSize;
    this.blueprint = next;

    // 1. Update Terrain if grid changed or cell contents changed
    const tSig = `${next.gridSize}_${next.cellSize}_${next.terrain.map((r) => r.join('')).join('|')}`;
    if (tSig !== this.terrainSignature) {
      this.terrainSignature = tSig;
      this.rebuildTerrain(next);
    }

    // 2. Incremental Element Diff Sync (60fps Studio Editing!)
    const incomingIds = new Set<string>();
    for (const el of next.elements) {
      incomingIds.add(el.id);
      const sig = this.getElementBuildSignature(el);
      const existing = this.elementEntries.get(el.id);

      if (!existing) {
        this.mountElement(el, sig);
      } else if (existing.signature !== sig) {
        // Structural visual property changed (kind/roof/timber/lattice/plaque/rockeryType) -> rebuild cleanly
        this.unmountElement(el.id);
        this.mountElement(el, sig);
      } else {
        // Only transform changed (move/rotate/scale/yOffset) -> update in place with zero allocation!
        existing.element = el;
        existing.group.position.set(el.x, el.yOffset ?? 0, el.z);
        existing.group.rotation.y = (el.rotation * Math.PI) / 180;
        existing.group.scale.setScalar(el.scale || 1);
        existing.group.userData.baseY = el.yOffset ?? 0;
      }
    }

    for (const existingId of Array.from(this.elementEntries.keys())) {
      if (!incomingIds.has(existingId)) {
        this.unmountElement(existingId);
      }
    }

    // 3. Rebuild Sightlines & Tour Path overlays
    this.rebuildSightlines(next);
    this.rebuildTourPath(next);

    // 4. Rebuild Grid helper & Exploded Layer Datum Frames if grid size changed
    if (prevGridSize !== next.gridSize || !this.gridHelper) {
      this.rebuildGridHelper(next);
      this.rebuildLayerDatums(next);
    }

    // 5. Re-apply current atmosphere & deconstruction visibility
    this.applyDeconstructImmediate();
    this.updateSelectionBracket();

    // 6. Frame camera smoothly when switching to a brand new garden!
    if (prevId !== next.id) {
      this.frameCameraForMode(this.cameraMode, false);
    }
  }

  setAtmosphere(next: AtmosphereState) {
    const changed =
      this.atmosphere.season !== next.season ||
      this.atmosphere.timeOfDay !== next.timeOfDay ||
      this.atmosphere.weather !== next.weather;
    this.atmosphere = { ...next };
    if (!changed) return;

    this.applyAtmosphereVisuals();
    for (const entry of this.elementEntries.values()) {
      applyAtmosphereToElementGroup(entry.group, this.atmosphere);
    }
    if (this.blueprint) {
      this.rebuildTerrain(this.blueprint);
    }
  }

  setDeconstruct(next?: DeconstructState) {
    this.deconstruct = next ? { ...next } : { ...DEFAULT_DECONSTRUCT_STATE };
    this.applyDeconstructImmediate();
    this.updateSelectionBracket();
  }

  setCameraMode(mode: CameraMode, activeViewpoint?: ScenicViewpoint | null) {
    const modeChanged = this.cameraMode !== mode;
    const vpChanged = activeViewpoint?.id !== this.activeViewpoint?.id;
    this.cameraMode = mode;
    this.activeViewpoint = activeViewpoint ?? null;

    if (modeChanged && this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = this.getEffectiveFogDensity();
    }

    if (modeChanged || (mode === 'viewpoint' && vpChanged) || (mode === 'framing' && vpChanged)) {
      this.frameCameraForMode(mode, true);
    }
  }

  setStudioConfig(next: StudioInteractionConfig) {
    const prevKind = this.studioCfg.studioPlaceKind;
    const prevSelected = this.studioCfg.selectedElementId;
    const prevTool = this.studioCfg.studioTool;
    const prevMode = this.studioCfg.interactiveMode;
    this.studioCfg = { ...next };

    if (this.gridHelper) {
      this.gridHelper.visible = next.showGrid;
    }

    this.controls.autoRotate = next.autoRotateDemo && this.cameraMode === 'orbit';
    this.controls.autoRotateSpeed = 0.72;

    // Disable left-click orbit while painting terrain so dragging paints smoothly!
    const paintingActive =
      next.interactiveMode === 'studio' && next.studioTool === 'paint_terrain';
    this.controls.mouseButtons.LEFT = paintingActive
      ? (null as unknown as THREE.MOUSE)
      : THREE.MOUSE.ROTATE;

    // Rebuild or toggle placement ghost preview
    if (
      next.interactiveMode === 'studio' &&
      next.studioTool === 'place_element' &&
      next.studioPlaceKind
    ) {
      if (prevKind !== next.studioPlaceKind || !this.ghostGroup) {
        this.rebuildGhostMesh(next.studioPlaceKind);
      }
      if (this.ghostGroup) {
        this.ghostGroup.rotation.y = (next.studioPlaceRotation * Math.PI) / 180;
      }
    } else if (this.ghostGroup) {
      this.ghostGroup.visible = false;
    }

    if (!paintingActive) {
      this.brushRing.visible = false;
    } else {
      const mat = this.brushRing.material as THREE.MeshBasicMaterial;
      mat.color.setHex(BRUSH_RING_COLORS[next.studioTerrainBrush] ?? 0x2f8596);
      const cell = this.blueprint?.cellSize ?? 1.5;
      const rad = Math.max(0.75, (next.studioBrushRadius - 0.35) * cell);
      this.brushRing.scale.set(rad, rad, 1);
    }

    if (prevSelected !== next.selectedElementId || prevTool !== next.studioTool || prevMode !== next.interactiveMode) {
      this.updateSelectionBracket();
    }
  }

  dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.controls.dispose();

    for (const id of Array.from(this.elementEntries.keys())) {
      this.unmountElement(id);
    }
    if (this.terrainMesh) {
      this.terrainMesh.geometry.dispose();
      (this.terrainMesh.material as THREE.Material).dispose();
    }
    this.terrainTexture?.dispose();
    if (this.waterMesh) {
      this.waterMesh.geometry.dispose();
      (this.waterMesh.material as THREE.Material).dispose();
    }
    if (this.rainLines) {
      this.rainLines.geometry.dispose();
      (this.rainLines.material as THREE.Material).dispose();
    }
    if (this.snowPoints) {
      this.snowPoints.geometry.dispose();
      (this.snowPoints.material as THREE.Material).dispose();
    }
    if (this.ghostGroup) {
      disposeElementGroup(this.ghostGroup);
    }
    this.clearOverlayGroup(this.sightlinesGroup);
    this.clearOverlayGroup(this.tourPathGroup);
    this.clearOverlayGroup(this.selectionGroup);
    this.disposeLayerDatums();
    this.cornerRailMat.dispose();
    this.snowTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ==========================================================================
  // Element Mounting & Incremental Diffing
  // ==========================================================================

  private getElementBuildSignature(el: GardenElement): string {
    return [
      el.kind,
      el.roofStyle ?? '',
      el.timberFinish ?? '',
      el.latticePattern ?? '',
      el.plaqueText ?? '',
      el.label ?? '',
      el.rockeryType ?? '',
    ].join('|');
  }

  private mountElement(el: GardenElement, sig: string) {
    const group = buildGardenElementMesh(el);
    applyAtmosphereToElementGroup(group, this.atmosphere);
    this.layerGroups[el.layer].add(group);
    this.elementEntries.set(el.id, {
      element: el,
      signature: sig,
      group,
      partCurrentY: { foundation: 0, lattice: 0, timber: 0, roof: 0 },
    });
  }

  private unmountElement(id: string) {
    const entry = this.elementEntries.get(id);
    if (!entry) return;
    entry.group.parent?.remove(entry.group);
    disposeElementGroup(entry.group);
    this.elementEntries.delete(id);
  }

  // ==========================================================================
  // Sculpted Terrain & Procedural Jiangnan Paving Texture + Shimmering Water
  // ==========================================================================

  private getCellElevation(terrain: TerrainCellType[][], r: number, c: number): number {
    const n = terrain.length;
    const rr = Math.max(0, Math.min(n - 1, r));
    const cc = Math.max(0, Math.min(n - 1, c));
    const cell = terrain[rr][cc];
    if (cell === 'water') return -0.52;
    if (cell === 'mound') return 1.15;
    if (cell === 'path') return 0.03;
    if (cell === 'paving') return 0.02;
    return 0.0;
  }

  private getTerrainHeightAt(x: number, z: number): number {
    if (!this.blueprint) return 0;
    const { row, col } = worldToGrid(x, z, this.blueprint.gridSize, this.blueprint.cellSize);
    const cell = this.blueprint.terrain[row]?.[col];
    if (cell === 'mound') return 0.92;
    if (cell === 'water') return 0.05; // walking on bridges/water edge stays above water
    return 0.02;
  }

  private rebuildTerrain(bp: GardenBlueprint) {
    const terrainLayer = this.layerGroups.terrain;
    if (this.terrainMesh) {
      terrainLayer.remove(this.terrainMesh);
      this.terrainMesh.geometry.dispose();
      (this.terrainMesh.material as THREE.Material).dispose();
      this.terrainMesh = null;
    }
    if (this.terrainTexture) {
      this.terrainTexture.dispose();
      this.terrainTexture = null;
    }
    if (this.waterMesh) {
      terrainLayer.remove(this.waterMesh);
      this.waterMesh.geometry.dispose();
      (this.waterMesh.material as THREE.Material).dispose();
      this.waterMesh = null;
    }

    const totalSpan = bp.gridSize * bp.cellSize;
    const segs = bp.gridSize * 2;
    const geo = new THREE.PlaneGeometry(totalSpan, totalSpan, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const half = totalSpan / 2;

    // Smooth heightmap sampling over terrain grid
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const fc = (x + half) / bp.cellSize - 0.5;
      const fr = (z + half) / bp.cellSize - 0.5;
      const c0 = Math.floor(fc);
      const r0 = Math.floor(fr);
      const tx = Math.max(0, Math.min(1, fc - c0));
      const tz = Math.max(0, Math.min(1, fr - r0));

      const h00 = this.getCellElevation(bp.terrain, r0, c0);
      const h10 = this.getCellElevation(bp.terrain, r0, c0 + 1);
      const h01 = this.getCellElevation(bp.terrain, r0 + 1, c0);
      const h11 = this.getCellElevation(bp.terrain, r0 + 1, c0 + 1);
      const hTop = h00 + (h10 - h00) * tx;
      const hBot = h01 + (h11 - h01) * tx;
      let h = hTop + (hBot - hTop) * tz;

      // Subtle organic mound dome
      if (h > 0.25) {
        h += Math.sin(x * 0.55) * Math.cos(z * 0.55) * 0.14;
      }
      pos.setY(i, h);
    }
    geo.computeVertexNormals();

    // Procedural Jiangnan terrain texture (花街铺地 / 青石小径 / 苔藓草坪 / 水岸石驳)
    const texSize = Math.min(1024, bp.gridSize * 24);
    const canvas = document.createElement('canvas');
    canvas.width = texSize;
    canvas.height = texSize;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const step = texSize / bp.gridSize;
      const isWinter = this.atmosphere.season === 'winter' || this.atmosphere.weather === 'snow';
      const isAutumn = this.atmosphere.season === 'autumn';

      const cellFill: Record<TerrainCellType, string> = {
        ground: isWinter ? '#cfc9bd' : '#c6bca8',
        water: '#244144',
        path: isWinter ? '#969ea3' : '#858f94',
        paving: isWinter ? '#cbc7be' : '#bcb5a6',
        moss: isWinter ? '#8a968e' : isAutumn ? '#777c4e' : '#58784f',
        mound: isWinter ? '#99a49c' : isAutumn ? '#7d7a4c' : '#527049',
      };

      for (let r = 0; r < bp.gridSize; r++) {
        for (let c = 0; c < bp.gridSize; c++) {
          const cell = bp.terrain[r][c];
          const px = c * step;
          const py = r * step;
          ctx.fillStyle = cellFill[cell];
          ctx.fillRect(px, py, step + 0.8, step + 0.8);

          // Decorative Suzhou paving motifs (花街铺地 & 青石板缝)
          if (cell === 'paving') {
            ctx.strokeStyle = 'rgba(72, 68, 60, 0.24)';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 2, py + 2, step - 4, step - 4);
            // Subtle diamond floral pebble inset
            ctx.beginPath();
            ctx.moveTo(px + step * 0.5, py + 3);
            ctx.lineTo(px + step - 3, py + step * 0.5);
            ctx.lineTo(px + step * 0.5, py + step - 3);
            ctx.lineTo(px + 3, py + step * 0.5);
            ctx.closePath();
            ctx.stroke();
          } else if (cell === 'path') {
            ctx.strokeStyle = 'rgba(42, 48, 52, 0.34)';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(px + 1, py + 1, step - 2, step * 0.48);
            ctx.strokeRect(px + 1, py + step * 0.5, step - 2, step * 0.48);
          } else if (cell === 'moss' || cell === 'mound') {
            ctx.fillStyle = isWinter
              ? 'rgba(245, 248, 252, 0.32)'
              : 'rgba(130, 165, 102, 0.16)';
            ctx.beginPath();
            ctx.arc(px + step * 0.35, py + step * 0.42, step * 0.22, 0, Math.PI * 2);
            ctx.arc(px + step * 0.72, py + step * 0.68, step * 0.18, 0, Math.PI * 2);
            ctx.fill();
          }

          // Dark stone shore coping edge wherever land meets water
          if (cell !== 'water') {
            const touchesWater =
              bp.terrain[r - 1]?.[c] === 'water' ||
              bp.terrain[r + 1]?.[c] === 'water' ||
              bp.terrain[r]?.[c - 1] === 'water' ||
              bp.terrain[r]?.[c + 1] === 'water';
            if (touchesWater) {
              ctx.strokeStyle = 'rgba(65, 72, 74, 0.45)';
              ctx.lineWidth = 2.4;
              ctx.strokeRect(px + 1, py + 1, step - 2, step - 2);
            }
          }
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.terrainTexture = tex;

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'garden_terrain_surface';
    terrainLayer.add(mesh);
    this.terrainMesh = mesh;

    // Animated Shimmering Water Plane covering the garden basin at y = -0.08
    const waterGeo = new THREE.PlaneGeometry(totalSpan - 0.15, totalSpan - 0.15, 36, 36);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERTEX_SHADER,
      fragmentShader: WATER_FRAGMENT_SHADER,
      uniforms: this.waterUniforms,
      transparent: true,
      depthWrite: false,
    });
    const wMesh = new THREE.Mesh(waterGeo, waterMat);
    wMesh.position.y = -0.09;
    wMesh.name = 'garden_water_surface';
    terrainLayer.add(wMesh);
    this.waterMesh = wMesh;

    // Subtle wooden/stone architectural plinth border around the whole garden plot (museum maquette feel!)
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b3833, roughness: 0.85 });
    const rimH = 0.8;
    const rimThickness = 0.35;
    const rimGroup = new THREE.Group();
    const northRim = new THREE.Mesh(new THREE.BoxGeometry(totalSpan + rimThickness * 2, rimH, rimThickness), rimMat);
    northRim.position.set(0, -rimH / 2 - 0.02, -half - rimThickness / 2);
    const southRim = northRim.clone();
    southRim.position.z = half + rimThickness / 2;
    const westRim = new THREE.Mesh(new THREE.BoxGeometry(rimThickness, rimH, totalSpan), rimMat);
    westRim.position.set(-half - rimThickness / 2, -rimH / 2 - 0.02, 0);
    const eastRim = westRim.clone();
    eastRim.position.x = half + rimThickness / 2;
    rimGroup.add(northRim, southRim, westRim, eastRim);
    mesh.add(rimGroup);
  }

  // ==========================================================================
  // Distant Misty Jiangnan Mountain Silhouette (远山借景)
  // ==========================================================================

  private buildDistantJiangnanHills(): THREE.Group {
    const group = new THREE.Group();
    const hillMat1 = new THREE.MeshStandardMaterial({
      color: 0x8da0a4,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: true,
    });
    const hillMat2 = new THREE.MeshStandardMaterial({
      color: 0xa6b7ba,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: true,
    });

    // Outer ground apron extending smoothly into Jiangnan fog
    const outerGround = new THREE.Mesh(
      new THREE.CircleGeometry(180, 48),
      new THREE.MeshStandardMaterial({ color: 0x9aa498, roughness: 1.0 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.82;
    outerGround.name = 'outer_ground';
    group.add(outerGround);

    // Soft ring of distant ink-wash Suzhou peaks (灵岩/天平/虎丘 distant skyline)
    const peakCount = 14;
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2 + 0.2;
      const dist = 78 + (i % 3) * 18;
      const rad = 22 + (i % 4) * 9;
      const height = 12 + ((i * 7) % 14);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(rad, height, 7),
        i % 2 === 0 ? hillMat1 : hillMat2,
      );
      cone.position.set(Math.cos(ang) * dist, height * 0.42 - 1.2, Math.sin(ang) * dist);
      cone.scale.set(1.3, 1.0, 0.85);
      cone.rotation.y = i * 0.8;
      group.add(cone);
    }

    return group;
  }

  // ==========================================================================
  // Atmosphere: TimeOfDay + Season + Weather
  // ==========================================================================

  private applyAtmosphereVisuals() {
    const { timeOfDay, season, weather } = this.atmosphere;
    const isSnow = weather === 'snow' || season === 'winter';
    const isRain = weather === 'rain';

    let skyHex = 0xdbe8ec;
    let fogDensity = 0.008;
    let sunHex = 0xfff5e0;
    let sunIntensity = 1.55;
    let sunPos: [number, number, number] = [26, 36, 20];
    let hemiSky = 0xeaf4f7;
    let hemiGround = 0x7a7666;
    let hemiInt = 0.9;
    let nightLightInt = 0;
    let exposure = 1.08;

    if (timeOfDay === 'morning') {
      skyHex = 0xd6e6e4;
      fogDensity = 0.0115;
      sunHex = 0xffe4b8;
      sunIntensity = 1.35;
      sunPos = [34, 18, 16];
      hemiSky = 0xdcf0ee;
      hemiGround = 0x767f73;
      hemiInt = 0.92;
      exposure = 1.04;
    } else if (timeOfDay === 'sunset') {
      skyHex = 0xdfb194;
      fogDensity = 0.0105;
      sunHex = 0xff9d60;
      sunIntensity = 1.5;
      sunPos = [-36, 14, 18];
      hemiSky = 0xf2c2a2;
      hemiGround = 0x5c4b47;
      hemiInt = 0.78;
      nightLightInt = 3.2;
      exposure = 1.02;
    } else if (timeOfDay === 'night') {
      skyHex = 0x111a2b;
      fogDensity = 0.0115;
      sunHex = 0x8eb2dc; // Cool Jiangnan moonlight
      sunIntensity = 0.52;
      sunPos = [-22, 32, -18];
      hemiSky = 0x263856;
      hemiGround = 0x151921;
      hemiInt = 0.45;
      nightLightInt = 11.5;
      exposure = 1.15;
    }

    if (isRain) {
      skyHex = timeOfDay === 'night' ? 0x0d1522 : 0x9aa9b2;
      fogDensity += 0.0045;
      sunIntensity *= 0.65;
    } else if (isSnow && timeOfDay !== 'night') {
      skyHex = timeOfDay === 'sunset' ? 0xd9c2b8 : 0xdce4ea;
      fogDensity += 0.0025;
    }

    this.baseFogDensity = fogDensity;
    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.FogExp2(skyHex, this.getEffectiveFogDensity());
    this.sunLight.color.setHex(sunHex);
    this.sunLight.intensity = sunIntensity;
    this.sunLight.position.set(...sunPos);
    this.hemiLight.color.setHex(hemiSky);
    this.hemiLight.groundColor.setHex(hemiGround);
    this.hemiLight.intensity = hemiInt;
    this.renderer.toneMappingExposure = exposure;

    for (const pl of this.nightLights) {
      pl.intensity = nightLightInt;
    }

    // Update water shader palette
    this.waterUniforms.uSkyColor.value.setHex(skyHex);
    this.waterUniforms.uSunColor.value.setHex(sunHex);
    this.waterUniforms.uRain.value = isRain ? 1.0 : 0.0;
    if (timeOfDay === 'night') {
      this.waterUniforms.uDeepColor.value.setHex(0x0d1e2b);
      this.waterUniforms.uShallowColor.value.setHex(0x1b3747);
    } else if (season === 'autumn') {
      this.waterUniforms.uDeepColor.value.setHex(0x2b4e50);
      this.waterUniforms.uShallowColor.value.setHex(0x4c736d);
    } else if (isSnow) {
      this.waterUniforms.uDeepColor.value.setHex(0x2a4552);
      this.waterUniforms.uShallowColor.value.setHex(0x526e7a);
    } else {
      this.waterUniforms.uDeepColor.value.setHex(0x245558);
      this.waterUniforms.uShallowColor.value.setHex(0x49827e);
    }

    // Toggle weather particles
    if (this.rainLines) this.rainLines.visible = weather === 'rain';
    if (this.snowPoints) this.snowPoints.visible = weather === 'snow';
  }

  private getEffectiveFogDensity(): number {
    const scale =
      this.cameraMode === 'isometric' || this.cameraMode === 'plan' ? 0.22 : 1.0;
    return this.baseFogDensity * scale;
  }

  private createSnowflakeTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 14);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.55, 'rgba(240,248,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    }
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }

  private initWeatherParticles() {
    // 1. Rain streaks (LineSegments)
    const rainCount = 1200;
    const rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 72;
      const y = Math.random() * 28;
      const z = (Math.random() - 0.5) * 72;
      rainPos[i * 6] = x;
      rainPos[i * 6 + 1] = y;
      rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x - 0.14;
      rainPos[i * 6 + 4] = y - 0.85;
      rainPos[i * 6 + 5] = z;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe0eb,
      transparent: true,
      opacity: 0.48,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // 2. Drifting Snowflakes
    const snowCount = 1100;
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 74;
      snowPos[i * 3 + 1] = Math.random() * 26;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 74;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      map: this.snowTex,
      size: 0.42,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);
  }

  private animateWeather(dt: number) {
    if (this.rainLines?.visible) {
      const attr = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const dropSpeed = 24 * dt;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= dropSpeed;
        arr[i + 4] -= dropSpeed;
        arr[i] -= 2.2 * dt;
        arr[i + 3] -= 2.2 * dt;
        if (arr[i + 1] < 0) {
          const x = (Math.random() - 0.5) * 72;
          const y = 24 + Math.random() * 6;
          const z = (Math.random() - 0.5) * 72;
          arr[i] = x;
          arr[i + 1] = y;
          arr[i + 2] = z;
          arr[i + 3] = x - 0.14;
          arr[i + 4] = y - 0.85;
          arr[i + 5] = z;
        }
      }
      attr.needsUpdate = true;
    }

    if (this.snowPoints?.visible) {
      const attr = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(this.elapsedTotal * 0.9 + i) * 0.45 * dt;
        arr[i + 1] -= 1.85 * dt;
        arr[i + 2] += Math.cos(this.elapsedTotal * 0.7 + i) * 0.35 * dt;
        if (arr[i + 1] < 0) {
          arr[i] = (Math.random() - 0.5) * 74;
          arr[i + 1] = 24 + Math.random() * 4;
          arr[i + 2] = (Math.random() - 0.5) * 74;
        }
      }
      attr.needsUpdate = true;
    }
  }

  // ==========================================================================
  // Architectural Deconstruction (6 Layers + Single-Building 4-Part Dissection)
  // ==========================================================================

  private applyDeconstructImmediate() {
    const dec = this.deconstruct;
    const active = dec.enabled;
    const hiddenSet = new Set(active ? dec.hiddenElementIds : []);

    for (const layer of LAYER_ORDER) {
      const grp = this.layerGroups[layer];
      grp.visible = active ? dec.visibleLayers[layer] : true;

      const opacity = active ? dec.layerOpacity[layer] : 1;
      grp.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        if (mesh === this.waterMesh) {
          this.waterUniforms.uOpacity.value = 0.84 * opacity;
          return;
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!(m instanceof THREE.MeshStandardMaterial)) continue;
          // Preserve alphaTest fretwork transparency without forcing blend issues
          if (m.alphaTest > 0) {
            m.opacity = opacity;
            continue;
          }
          const needsTrans = opacity < 0.99;
          if (m.transparent !== needsTrans) {
            m.transparent = needsTrans;
            m.needsUpdate = true;
          }
          m.opacity = opacity;
        }
      });
    }

    const activeSelectedId = this.getActiveSelectedElementId();

    for (const [id, entry] of this.elementEntries.entries()) {
      entry.group.visible = !hiddenSet.has(id);

      // Single-building 4-part visibility toggle on selected building!
      const isDissected = active && activeSelectedId === id;
      entry.group.children.forEach((child) => {
        const part = child.userData.structuralPart as
          | 'roof'
          | 'timber'
          | 'lattice'
          | 'foundation'
          | undefined;
        if (!part) return;
        child.visible = isDissected ? dec.buildingDissection[part] : true;
      });
    }

    this.sightlinesGroup.visible = dec.showSightlines;
    this.tourPathGroup.visible = dec.showTourPath;
  }

  private animateDeconstructLerp(dt: number) {
    const dec = this.deconstruct;
    const active = dec.enabled;
    const exp = active ? dec.layerExplosion : 0;
    const factor = 1 - Math.exp(-8.5 * dt);

    // 1. 6-Layer Vertical Explosion
    let maxVisibleLayerY = 0;
    LAYER_ORDER.forEach((layer, idx) => {
      const targetY = idx * LAYER_EXPLODE_STEP * exp;
      this.layerCurrentY[layer] += (targetY - this.layerCurrentY[layer]) * factor;
      this.layerGroups[layer].position.y = this.layerCurrentY[layer];
      if (!active || dec.visibleLayers[layer]) {
        maxVisibleLayerY = Math.max(maxVisibleLayerY, this.layerCurrentY[layer]);
      }
    });

    // 1a. Update Exploded Layer Datum Wireframes, Stratum Planes & 4 Corner Elevation Rails
    const targetDatumFade = active && exp > 0.04 ? Math.min(1, (exp - 0.04) / 0.16) : 0;
    this.datumFadeCurrent += (targetDatumFade - this.datumFadeCurrent) * factor;
    this.updateExplodedDatumVisuals(maxVisibleLayerY);

    // 1b. Smoothly keep the 6-layer exploded stack centered in isometric / orbit views
    if (!this.camAnim.active && (this.cameraMode === 'isometric' || this.cameraMode === 'orbit')) {
      const desiredCamExp = active ? dec.layerExplosion : 0;
      const deltaExp = (desiredCamExp - this.appliedCamStackExp) * factor;
      if (Math.abs(deltaExp) > 1e-5) {
        const half = this.blueprint ? (this.blueprint.gridSize * this.blueprint.cellSize) / 2 : 18;
        const yShift = deltaExp * 10.5;
        this.controls.target.y += yShift;
        this.camera.position.y += yShift;

        // Pull distance modestly outward along current view ray as layers expand
        const ray = this.camera.position.clone().sub(this.controls.target);
        const curLen = ray.length();
        const nextLen = Math.max(8, Math.min(205, curLen + deltaExp * (half * 0.55 + 22.0)));
        if (curLen > 0.001) {
          ray.multiplyScalar(nextLen / curLen);
          this.camera.position.copy(this.controls.target).add(ray);
        }
        this.appliedCamStackExp += deltaExp;
      }
    }

    // 2. Single-Building 4-Part Vertical Dissection
    const activeSelectedId = this.getActiveSelectedElementId();
    const partOffsets: Record<'foundation' | 'lattice' | 'timber' | 'roof', number> = {
      foundation: 0,
      lattice: 1.75,
      timber: 3.45,
      roof: 5.5,
    };

    for (const [id, entry] of this.elementEntries.entries()) {
      const isDissected = active && activeSelectedId === id;
      const bExp = isDissected ? dec.buildingDissection.explode : 0;
      entry.group.children.forEach((child) => {
        const part = child.userData.structuralPart as
          | 'roof'
          | 'timber'
          | 'lattice'
          | 'foundation'
          | undefined;
        if (!part) return;
        const target = partOffsets[part] * bExp;
        entry.partCurrentY[part] += (target - entry.partCurrentY[part]) * factor;
        child.position.y = entry.partCurrentY[part];
      });
    }

    // Keep selection bracket synced with exploded layer height
    if (this.selectionGroup.visible && activeSelectedId) {
      const entry = this.elementEntries.get(activeSelectedId);
      if (entry) {
        this.selectionGroup.position.set(
          entry.element.x,
          (entry.element.yOffset ?? 0) + this.layerCurrentY[entry.element.layer],
          entry.element.z,
        );
      }
    }
  }

  private getActiveSelectedElementId(): string | null {
    return this.studioCfg.selectedElementId ?? this.deconstruct.selectedElementId ?? null;
  }

  // ==========================================================================
  // Selection Bracket, Sightline Beams & Animated Tour Path Ribbon
  // ==========================================================================

  private updateSelectionBracket() {
    while (this.selectionGroup.children.length) {
      const ch = this.selectionGroup.children[0];
      this.selectionGroup.remove(ch);
      if ((ch as THREE.Mesh).isMesh) {
        (ch as THREE.Mesh).geometry.dispose();
        ((ch as THREE.Mesh).material as THREE.Material).dispose();
      }
    }

    const selId = this.getActiveSelectedElementId();
    if (!selId) {
      this.selectionGroup.visible = false;
      return;
    }
    const entry = this.elementEntries.get(selId);
    if (!entry) {
      this.selectionGroup.visible = false;
      return;
    }

    // Compute rough footprint radius from bounding box
    const box = new THREE.Box3().setFromObject(entry.group);
    const size = new THREE.Vector3();
    box.getSize(size);
    const rx = Math.max(1.1, size.x * 0.56);
    const rz = Math.max(1.1, size.z * 0.56);

    const cinnabarMat = new THREE.MeshBasicMaterial({ color: 0xb8382c });
    const goldMat = new THREE.MeshBasicMaterial({
      color: 0xd4a24c,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });

    // Subtle glowing architectural ground halo ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(rx, rz) * 0.95, Math.max(rx, rz) * 1.06, 40), goldMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    this.selectionGroup.add(ring);

    // Four crisp cinnabar architectural corner brackets (角标)
    const arm = 0.55;
    const thick = 0.09;
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [sx, sz] of corners) {
      const barX = new THREE.Mesh(new THREE.BoxGeometry(arm, thick, thick), cinnabarMat);
      barX.position.set(sx * rx - sx * arm * 0.5, 0.14, sz * rz);
      const barZ = new THREE.Mesh(new THREE.BoxGeometry(thick, thick, arm), cinnabarMat);
      barZ.position.set(sx * rx, 0.14, sz * rz - sz * arm * 0.5);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.42, thick), cinnabarMat);
      pillar.position.set(sx * rx, 0.25, sz * rz);
      this.selectionGroup.add(barX, barZ, pillar);
    }

    this.selectionGroup.position.set(
      entry.element.x,
      (entry.element.yOffset ?? 0) + this.layerCurrentY[entry.element.layer],
      entry.element.z,
    );
    this.selectionGroup.visible = true;
  }

  private createTagSprite(text: string, bgHex: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(20, 26, 32, 0.88)';
      ctx.beginPath();
      ctx.roundRect(6, 8, 348, 68, 14);
      ctx.fill();
      ctx.strokeStyle = bgHex;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#f6f2e9';
      ctx.font = '600 28px "Noto Serif SC", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text.slice(0, 14), 180, 44);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(4.8, 1.12, 1);
    sp.renderOrder = 20;
    return sp;
  }

  private clearOverlayGroup(group: THREE.Group) {
    while (group.children.length) {
      const ch = group.children[0];
      group.remove(ch);
      ch.traverse((obj) => {
        if ((obj as THREE.Sprite).isSprite) {
          const sp = obj as THREE.Sprite;
          sp.material.map?.dispose();
          sp.material.dispose();
        } else if ((obj as THREE.Line).isLine) {
          const ln = obj as THREE.Line;
          ln.geometry?.dispose();
          const mats = Array.isArray(ln.material) ? ln.material : [ln.material];
          mats.forEach((m) => m?.dispose());
        } else if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m?.dispose());
        }
      });
    }
  }

  private rebuildSightlines(bp: GardenBlueprint) {
    this.clearOverlayGroup(this.sightlinesGroup);

    for (const sl of bp.sightlines) {
      const colorHex = SIGHTLINE_COLORS[sl.technique] ?? 0xd9a13b;
      const from = new THREE.Vector3(...sl.from);
      const to = new THREE.Vector3(...sl.to);
      const mid = from.clone().lerp(to, 0.5);
      mid.y += 1.45;

      const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, 0.075, 8, false),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 }),
      );
      this.sightlinesGroup.add(tube);

      // Origin orb & target arrow cone
      const originOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      originOrb.position.copy(from);
      this.sightlinesGroup.add(originOrb);

      const dir = to.clone().sub(mid).normalize();
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.72, 10),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      arrow.position.copy(to);
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      this.sightlinesGroup.add(arrow);

      const cssColor = `#${colorHex.toString(16).padStart(6, '0')}`;
      const badge = this.createTagSprite(`【${sl.technique}】${sl.label}`, cssColor);
      badge.position.copy(mid).add(new THREE.Vector3(0, 0.85, 0));
      this.sightlinesGroup.add(badge);
    }
  }

  private rebuildTourPath(bp: GardenBlueprint) {
    while (this.tourPathGroup.children.length) {
      const ch = this.tourPathGroup.children[0];
      this.tourPathGroup.remove(ch);
      disposeElementGroup(ch);
    }
    this.tourBeacons = [];
    this.tourCurve = null;

    if (!bp.tourPath || bp.tourPath.length < 2) return;

    const pts = bp.tourPath.map(([x, z]) => new THREE.Vector3(x, this.getTerrainHeightAt(x, z) + 0.38, z));
    const curve = new THREE.CatmullRomCurve3(pts);
    this.tourCurve = curve;

    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(36, pts.length * 12), 0.12, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x4ca87a, transparent: true, opacity: 0.78 }),
    );
    this.tourPathGroup.add(tube);

    // Waypoint nodes + animated gliding beacons along the tour path!
    for (const p of pts) {
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12),
        new THREE.MeshBasicMaterial({ color: 0xe6b450 }),
      );
      pin.position.copy(p);
      this.tourPathGroup.add(pin);
    }

    for (let i = 0; i < 4; i++) {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe49e }),
      );
      this.tourPathGroup.add(orb);
      this.tourBeacons.push({ mesh: orb, offset: i * 0.25 });
    }
  }

  private rebuildGridHelper(bp: GardenBlueprint) {
    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      this.gridHelper.dispose();
      this.gridHelper = null;
    }
    const size = bp.gridSize * bp.cellSize;
    const helper = new THREE.GridHelper(size, bp.gridSize, 0x8f4335, 0x627078);
    helper.position.y = 0.055;
    const mats = Array.isArray(helper.material) ? helper.material : [helper.material];
    mats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.32;
    });
    helper.visible = this.studioCfg.showGrid;
    this.scene.add(helper);
    this.gridHelper = helper;
  }

  private createDatumBadgeSprite(text: string, accentCss: string): {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
  } {
    const canvas = document.createElement('canvas');
    canvas.width = 280;
    canvas.height = 68;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(24, 31, 38, 0.84)';
      ctx.beginPath();
      ctx.roundRect(4, 6, 272, 56, 12);
      ctx.fill();
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Colored layer indicator dot
      ctx.fillStyle = accentCss;
      ctx.beginPath();
      ctx.arc(28, 34, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F6F2E9';
      ctx.font = '600 24px "Noto Serif SC", "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 48, 35);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(5.6, 1.36, 1);
    sprite.renderOrder = 15;
    return { sprite, mat };
  }

  private disposeLayerDatums() {
    for (const layer of LAYER_ORDER) {
      const vis = this.layerDatums[layer];
      if (vis) {
        this.layerGroups[layer].remove(vis.group);
        this.clearOverlayGroup(vis.group);
      }
    }
    this.layerDatums = {};

    // Clear corner rail lines (keep shared cornerRailMat) and corner tick groups
    while (this.elevationRailsGroup.children.length) {
      const ch = this.elevationRailsGroup.children[0];
      this.elevationRailsGroup.remove(ch);
      ch.traverse((obj) => {
        if ((obj as THREE.Line).isLine) {
          const ln = obj as THREE.Line;
          ln.geometry?.dispose();
          if (ln.material !== this.cornerRailMat) {
            const mats = Array.isArray(ln.material) ? ln.material : [ln.material];
            mats.forEach((m) => m?.dispose());
          }
        }
      });
    }
    this.cornerRailLines = [];
    this.cornerTickGroups = {};
  }

  private rebuildLayerDatums(bp: GardenBlueprint) {
    this.disposeLayerDatums();

    const totalSpan = bp.gridSize * bp.cellSize;
    const half = totalSpan / 2;
    const cornerArm = Math.min(3.2, totalSpan * 0.08);
    const corners: [number, number][] = [
      [-half, -half],
      [half, -half],
      [half, half],
      [-half, half],
    ];

    // 1. Per-layer horizontal datum perimeter wireframes, subtle translucent planes & left-edge badges
    for (const layer of LAYER_ORDER) {
      const meta = LAYER_DATUM_META[layer];
      const group = new THREE.Group();
      group.name = `datum_${layer}`;
      group.visible = false;

      const outlineMat = new THREE.LineBasicMaterial({
        color: meta.color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      // Outer perimeter datum rectangle
      const perimPts = [
        new THREE.Vector3(-half, 0.04, -half),
        new THREE.Vector3(half, 0.04, -half),
        new THREE.Vector3(half, 0.04, half),
        new THREE.Vector3(-half, 0.04, half),
      ];
      const loopGeo = new THREE.BufferGeometry().setFromPoints(perimPts);
      const loop = new THREE.LineLoop(loopGeo, outlineMat);
      loop.renderOrder = 5;
      group.add(loop);

      // Subtle architectural cross-axis hairlines (center north-south & east-west) on lifted layers
      if (layer !== 'terrain') {
        const tickPts: THREE.Vector3[] = [];
        for (const [cx, cz] of corners) {
          const sx = Math.sign(cx);
          const sz = Math.sign(cz);
          tickPts.push(
            new THREE.Vector3(cx, 0.06, cz),
            new THREE.Vector3(cx - sx * cornerArm, 0.06, cz),
            new THREE.Vector3(cx, 0.06, cz),
            new THREE.Vector3(cx, 0.06, cz - sz * cornerArm),
          );
        }
        const cornerSegs = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(tickPts),
          outlineMat,
        );
        cornerSegs.renderOrder = 6;
        group.add(cornerSegs);
      }

      // Faint translucent stratum plane (only on lifted layers above terrain)
      let planeMat: THREE.MeshBasicMaterial | null = null;
      if (layer !== 'terrain') {
        planeMat = new THREE.MeshBasicMaterial({
          color: meta.color,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const planeGeo = new THREE.PlaneGeometry(totalSpan, totalSpan);
        planeGeo.rotateX(-Math.PI / 2);
        const plane = new THREE.Mesh(planeGeo, planeMat);
        plane.position.y = 0.02;
        plane.renderOrder = 1;
        group.add(plane);
      }

      // Stratum label sprite anchored just outside the screen-left corner (-half, +half)
      const { sprite, mat: badgeMat } = this.createDatumBadgeSprite(meta.label, meta.css);
      sprite.position.set(-half - 3.6, 0.25, half + 0.8);
      group.add(sprite);

      this.layerGroups[layer].add(group);
      this.layerDatums[layer] = { group, outlineMat, planeMat, badgeMat };
    }

    // 2. Four vertical corner elevation guide rails spanning from y = 0 to top visible layer
    for (const [cx, cz] of corners) {
      const railGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cx, 0, cz),
        new THREE.Vector3(cx, 1, cz),
      ]);
      const rail = new THREE.Line(railGeo, this.cornerRailMat);
      rail.renderOrder = 4;
      this.elevationRailsGroup.add(rail);
      this.cornerRailLines.push(rail);
    }

    // 3. Per-layer horizontal corner elevation tick markers riding along the 4 vertical corner rails
    const tickLen = 1.05;
    for (const layer of LAYER_ORDER) {
      const meta = LAYER_DATUM_META[layer];
      const mat = new THREE.LineBasicMaterial({
        color: meta.color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const pts: THREE.Vector3[] = [];
      for (const [cx, cz] of corners) {
        const sx = Math.sign(cx);
        const sz = Math.sign(cz);
        pts.push(
          new THREE.Vector3(cx, 0, cz),
          new THREE.Vector3(cx + sx * tickLen, 0, cz),
          new THREE.Vector3(cx, 0, cz),
          new THREE.Vector3(cx, 0, cz + sz * tickLen),
        );
      }
      const tickGroup = new THREE.Group();
      const segs = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat);
      segs.renderOrder = 7;
      tickGroup.add(segs);
      this.elevationRailsGroup.add(tickGroup);
      this.cornerTickGroups[layer] = { group: tickGroup, mat };
    }
  }

  private updateExplodedDatumVisuals(maxVisibleLayerY: number) {
    const fade = this.datumFadeCurrent;
    const show = fade > 0.01 && maxVisibleLayerY > 0.15;
    const dec = this.deconstruct;

    this.elevationRailsGroup.visible = show;
    if (show) {
      const isNight = this.atmosphere.timeOfDay === 'night';
      this.cornerRailMat.color.setHex(isNight ? 0xc8b48a : 0x2e3a42);
      this.cornerRailMat.opacity = 0.44 * fade;

      const railTop = maxVisibleLayerY + 0.55;
      for (const rail of this.cornerRailLines) {
        const pos = rail.geometry.attributes.position as THREE.BufferAttribute;
        pos.setY(1, railTop);
        pos.needsUpdate = true;
      }
    }

    for (const layer of LAYER_ORDER) {
      const layerVisible = !dec.enabled || dec.visibleLayers[layer];
      const vis = this.layerDatums[layer];
      if (vis) {
        vis.group.visible = show && layerVisible;
        if (vis.group.visible) {
          vis.outlineMat.opacity = 0.52 * fade;
          if (vis.planeMat) {
            vis.planeMat.opacity = 0.048 * fade;
          }
          vis.badgeMat.opacity = 0.92 * fade;
        }
      }

      const tick = this.cornerTickGroups[layer];
      if (tick) {
        tick.group.visible = show && layerVisible;
        if (tick.group.visible) {
          tick.group.position.y = this.layerCurrentY[layer] + 0.04;
          tick.mat.opacity = 0.78 * fade;
        }
      }
    }
  }

  // ==========================================================================
  // All 6 Camera Modes (Orbit / First-Person / Viewpoint / Framing / Plan / Iso)
  // ==========================================================================

  private animateCameraTo(
    pos: THREE.Vector3,
    target: THREE.Vector3,
    fov = 46,
    duration = 0.9,
  ) {
    if (duration <= 0.01) {
      this.camera.position.copy(pos);
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      this.controls.target.copy(target);
      this.controls.update();
      this.camAnim.active = false;
      return;
    }
    this.camAnim = {
      active: true,
      elapsed: 0,
      duration,
      fromPos: this.camera.position.clone(),
      toPos: pos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: target.clone(),
      fromFov: this.camera.fov,
      toFov: fov,
    };
  }

  private frameCameraForMode(mode: CameraMode, smooth: boolean) {
    const bp = this.blueprint;
    const half = bp ? (bp.gridSize * bp.cellSize) / 2 : 18;
    const dur = smooth ? 0.92 : 0;

    this.fpTargetPos = null;
    this.appliedCamStackExp = 0;

    if (mode === 'first_person') {
      this.controls.enabled = false;
      const startXZ = bp?.tourPath?.[0] ?? [0, half * 0.65];
      const groundY = this.getTerrainHeightAt(startXZ[0], startXZ[1]);
      const startPos = new THREE.Vector3(startXZ[0], groundY + 1.65, startXZ[1]);
      const lookCenter = new THREE.Vector3(0, 1.9, 0);
      const dir = lookCenter.clone().sub(startPos).normalize();
      this.fpYaw = Math.atan2(-dir.x, -dir.z);
      this.fpPitch = Math.asin(Math.max(-0.5, Math.min(0.5, dir.y)));
      this.animateCameraTo(startPos, lookCenter, 56, dur);
      return;
    }

    this.controls.enabled = true;

    if (mode === 'plan') {
      const dist = half * 4.2;
      this.animateCameraTo(
        new THREE.Vector3(0, dist, 0.01),
        new THREE.Vector3(0, 0, 0),
        28,
        dur,
      );
      return;
    }

    if (mode === 'isometric') {
      const exp = this.deconstruct.enabled ? this.deconstruct.layerExplosion : 0;
      const targetY = 1.5 + exp * 10.5;
      const d = half * 2.35 + exp * (half * 0.35 + 15.5);
      this.appliedCamStackExp = exp;
      this.animateCameraTo(
        new THREE.Vector3(d, targetY + d * 0.58, d),
        new THREE.Vector3(0, targetY, 0),
        30,
        dur,
      );
      return;
    }

    if (mode === 'viewpoint' && this.activeViewpoint) {
      this.animateCameraTo(
        new THREE.Vector3(...this.activeViewpoint.cameraPos),
        new THREE.Vector3(...this.activeViewpoint.lookAt),
        46,
        dur,
      );
      return;
    }

    if (mode === 'framing') {
      // 1. Prefer explicit framing viewpoint if selected or present in blueprint
      const framingVp =
        (this.activeViewpoint?.mode === 'framing' ? this.activeViewpoint : null) ??
        bp?.viewpoints.find((v) => v.mode === 'framing');
      if (framingVp) {
        this.animateCameraTo(
          new THREE.Vector3(...framingVp.cameraPos),
          new THREE.Vector3(...framingVp.lookAt),
          44,
          dur,
        );
        return;
      }
      // 2. Otherwise dynamically snap behind any Moon Gate / Begonia Gate / Lattice Wall looking through it!
      const aperture = bp?.elements.find(
        (e) => e.kind === 'gate_moon' || e.kind === 'gate_begonia' || e.kind === 'wall_lattice',
      );
      if (aperture) {
        const center = new THREE.Vector3(0, 1.75, 0);
        const gatePos = new THREE.Vector3(aperture.x, 1.65, aperture.z);
        const outDir = gatePos.clone().sub(center);
        outDir.y = 0;
        if (outDir.lengthSq() < 0.01) outDir.set(0, 0, 1);
        outDir.normalize();
        const camPos = gatePos.clone().addScaledVector(outDir, 3.6);
        camPos.y = 1.65;
        this.animateCameraTo(camPos, center, 44, dur);
        return;
      }
    }

    // Default 'orbit': grand classical bird's-eye establishing shot
    const exp = this.deconstruct.enabled ? this.deconstruct.layerExplosion : 0;
    const orbitTargetY = 1.2 + exp * 10.5;
    const orbitScale = 1 + exp * 0.45;
    this.appliedCamStackExp = exp;
    this.animateCameraTo(
      new THREE.Vector3(-half * 0.95 * orbitScale, orbitTargetY + half * 0.68 * orbitScale, half * 1.12 * orbitScale),
      new THREE.Vector3(0, orbitTargetY, 0),
      46,
      dur,
    );
  }

  private updateFirstPerson(dt: number) {
    if (this.cameraMode !== 'first_person' || this.camAnim.active) return;

    const speed = 5.2 * dt;
    const forward = new THREE.Vector3(-Math.sin(this.fpYaw), 0, -Math.cos(this.fpYaw));
    const right = new THREE.Vector3(Math.cos(this.fpYaw), 0, -Math.sin(this.fpYaw));
    const move = new THREE.Vector3();

    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) move.add(forward);
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) move.sub(forward);
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) move.add(right);
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) move.sub(right);

    let moving = false;
    if (move.lengthSq() > 0.001) {
      this.fpTargetPos = null;
      move.normalize().multiplyScalar(speed);
      this.camera.position.add(move);
      moving = true;
    } else if (this.fpTargetPos) {
      const toDest = new THREE.Vector3(
        this.fpTargetPos.x - this.camera.position.x,
        0,
        this.fpTargetPos.z - this.camera.position.z,
      );
      const dist = toDest.length();
      if (dist < 0.3) {
        this.fpTargetPos = null;
      } else {
        toDest.normalize().multiplyScalar(Math.min(dist, speed));
        this.camera.position.add(toDest);
        moving = true;
      }
    }

    // Clamp inside garden bounds
    const maxBound = this.blueprint ? (this.blueprint.gridSize * this.blueprint.cellSize) / 2 + 2.5 : 22;
    this.camera.position.x = Math.max(-maxBound, Math.min(maxBound, this.camera.position.x));
    this.camera.position.z = Math.max(-maxBound, Math.min(maxBound, this.camera.position.z));

    // Eye-level elevation + gentle footstep head-bobbing
    const groundY = this.getTerrainHeightAt(this.camera.position.x, this.camera.position.z);
    if (moving) {
      this.fpWalkPhase += dt * 7.8;
    } else {
      this.fpWalkPhase *= 0.85;
    }
    const bob = moving ? Math.sin(this.fpWalkPhase) * 0.045 : 0;
    const targetEyeY = groundY + 1.65 + bob;
    this.camera.position.y += (targetEyeY - this.camera.position.y) * Math.min(1, dt * 10);

    const lookDir = new THREE.Vector3(
      -Math.sin(this.fpYaw) * Math.cos(this.fpPitch),
      Math.sin(this.fpPitch),
      -Math.cos(this.fpYaw) * Math.cos(this.fpPitch),
    );
    const lookTarget = this.camera.position.clone().add(lookDir);
    this.camera.lookAt(lookTarget);
    this.controls.target.copy(lookTarget);
  }

  // ==========================================================================
  // Studio Ghost Preview & Pointer Raycasting Interactions
  // ==========================================================================

  private rebuildGhostMesh(kind: ElementKind) {
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      disposeElementGroup(this.ghostGroup);
      this.ghostGroup = null;
    }
    this.ghostKind = kind;
    const cat = ELEMENT_CATALOG_BY_KIND[kind];
    const dummyEl: GardenElement = {
      id: '__ghost__',
      kind,
      category: cat.category,
      layer: cat.layer,
      name: cat.name,
      x: 0,
      z: 0,
      rotation: this.studioCfg.studioPlaceRotation,
      scale: cat.defaultScale,
      roofStyle: cat.defaultRoofStyle,
      timberFinish: cat.defaultTimberFinish,
      latticePattern: cat.defaultLatticePattern,
      rockeryType: cat.defaultRockeryType,
    };
    const g = buildGardenElementMesh(dummyEl);
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = false;
        m.receiveShadow = false;
        m.material = new THREE.MeshStandardMaterial({
          color: 0x4d9e77,
          emissive: 0x1d4d38,
          transparent: true,
          opacity: 0.55,
          roughness: 0.6,
        });
      }
    });
    g.visible = false;
    this.scene.add(g);
    this.ghostGroup = g;
  }

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastGround(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    if (this.blueprint) {
      const half = (this.blueprint.gridSize * this.blueprint.cellSize) / 2;
      if (Math.abs(hit.x) > half || Math.abs(hit.z) > half) return null;
    }
    return hit;
  }

  private snapPosition(pt: THREE.Vector3): { x: number; z: number } {
    if (!this.studioCfg.studioGridSnap || !this.blueprint) {
      return { x: Math.round(pt.x * 100) / 100, z: Math.round(pt.z * 100) / 100 };
    }
    const { row, col } = worldToGrid(pt.x, pt.z, this.blueprint.gridSize, this.blueprint.cellSize);
    const w = gridToWorld(row, col, this.blueprint.gridSize, this.blueprint.cellSize);
    return { x: Math.round(w.x * 100) / 100, z: Math.round(w.z * 100) / 100 };
  }

  private raycastElementId(): string | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const groups: THREE.Object3D[] = [];
    for (const entry of this.elementEntries.values()) {
      if (entry.group.visible && this.layerGroups[entry.element.layer].visible) {
        groups.push(entry.group);
      }
    }
    const hits = this.raycaster.intersectObjects(groups, true);
    for (const h of hits) {
      let cur: THREE.Object3D | null = h.object;
      while (cur) {
        if (cur.userData?.elementId) {
          return cur.userData.elementId as string;
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  private emitTerrainPaintAt(pt: THREE.Vector3) {
    if (!this.blueprint || !this.callbacks.onPaintTerrain) return;
    const { row, col } = worldToGrid(pt.x, pt.z, this.blueprint.gridSize, this.blueprint.cellSize);
    const rad = Math.max(0, this.studioCfg.studioBrushRadius - 1);
    const cells: Array<{ row: number; col: number }> = [];
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (rad > 0 && dr * dr + dc * dc > rad * rad + 0.5) continue;
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= this.blueprint.gridSize || c < 0 || c >= this.blueprint.gridSize) continue;
        const key = `${r},${c}`;
        if (!this.paintedCellsThisStroke.has(key)) {
          this.paintedCellsThisStroke.add(key);
          cells.push({ row: r, col: c });
        }
      }
    }
    if (cells.length > 0) {
      this.callbacks.onPaintTerrain(cells);
    }
  }

  // ==========================================================================
  // DOM Event Listeners
  // ==========================================================================

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.updatePointerNdc(e);

    if (this.cameraMode === 'first_person') {
      this.isFpDragging = true;
      this.fpLastX = e.clientX;
      this.fpLastY = e.clientY;
      return;
    }

    if (this.studioCfg.interactiveMode === 'studio') {
      if (this.studioCfg.studioTool === 'paint_terrain') {
        const pt = this.raycastGround();
        if (pt) {
          this.isPaintingTerrain = true;
          this.paintedCellsThisStroke.clear();
          this.emitTerrainPaintAt(pt);
        }
        return;
      }
      if (this.studioCfg.studioTool === 'select') {
        const hitId = this.raycastElementId();
        if (hitId && hitId === this.getActiveSelectedElementId()) {
          this.isDraggingElement = true;
          this.draggingElementId = hitId;
          this.controls.enabled = false;
        }
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    this.updatePointerNdc(e);

    if (this.cameraMode === 'first_person') {
      if (this.isFpDragging) {
        const dx = e.clientX - this.fpLastX;
        const dy = e.clientY - this.fpLastY;
        this.fpLastX = e.clientX;
        this.fpLastY = e.clientY;
        this.fpYaw -= dx * 0.0042;
        this.fpPitch = Math.max(-0.55, Math.min(0.55, this.fpPitch - dy * 0.0035));
      }
      return;
    }

    if (this.studioCfg.interactiveMode !== 'studio') return;

    const pt = this.raycastGround();

    // Dragging selected element in studio
    if (this.isDraggingElement && this.draggingElementId && pt) {
      const snapped = this.snapPosition(pt);
      const entry = this.elementEntries.get(this.draggingElementId);
      if (entry) {
        entry.group.position.x = snapped.x;
        entry.group.position.z = snapped.z;
        entry.element.x = snapped.x;
        entry.element.z = snapped.z;
        this.selectionGroup.position.x = snapped.x;
        this.selectionGroup.position.z = snapped.z;
      }
      return;
    }

    // Painting terrain brush preview & stroke
    if (this.studioCfg.studioTool === 'paint_terrain') {
      if (pt) {
        this.brushRing.visible = true;
        this.brushRing.position.set(pt.x, this.getTerrainHeightAt(pt.x, pt.z) + 0.12, pt.z);
        if (this.isPaintingTerrain) {
          this.emitTerrainPaintAt(pt);
        }
      } else {
        this.brushRing.visible = false;
      }
      return;
    }

    // Placement ghost preview
    if (this.studioCfg.studioTool === 'place_element' && this.ghostGroup && this.ghostKind) {
      if (pt) {
        const snapped = this.snapPosition(pt);
        this.ghostGroup.visible = true;
        this.ghostGroup.position.set(snapped.x, this.getTerrainHeightAt(snapped.x, snapped.z), snapped.z);
        this.ghostGroup.rotation.y = (this.studioCfg.studioPlaceRotation * Math.PI) / 180;
      } else {
        this.ghostGroup.visible = false;
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.updatePointerNdc(e);

    const movedDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );

    if (this.isDraggingElement && this.draggingElementId) {
      const pt = this.raycastGround();
      if (pt && movedDist > 4) {
        const snapped = this.snapPosition(pt);
        this.callbacks.onMoveElement?.(this.draggingElementId, snapped.x, snapped.z);
      }
      this.isDraggingElement = false;
      this.draggingElementId = null;
      this.controls.enabled = true;
      return;
    }

    if (this.isPaintingTerrain) {
      this.isPaintingTerrain = false;
      this.paintedCellsThisStroke.clear();
      return;
    }

    if (this.cameraMode === 'first_person') {
      this.isFpDragging = false;
      if (movedDist < 6) {
        // Click on ground to walk smoothly toward that spot!
        const pt = this.raycastGround();
        if (pt) {
          this.fpTargetPos = pt.clone();
        }
      }
      return;
    }

    // Short click actions (ignore orbit drags)
    if (movedDist > 6) return;

    if (this.studioCfg.interactiveMode === 'studio') {
      if (this.studioCfg.studioTool === 'place_element' && this.studioCfg.studioPlaceKind) {
        const pt = this.raycastGround();
        if (pt) {
          const snapped = this.snapPosition(pt);
          this.callbacks.onPlaceElement?.(snapped.x, snapped.z);
        }
        return;
      }
      if (this.studioCfg.studioTool === 'erase') {
        const hitId = this.raycastElementId();
        if (hitId) {
          this.callbacks.onEraseElement?.(hitId);
        }
        return;
      }
    }

    // Select element (works in Tour, Deconstruct, and Studio Select tool!)
    const hitId = this.raycastElementId();
    this.callbacks.onSelectElement?.(hitId);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (
      document.activeElement?.tagName === 'INPUT' ||
      document.activeElement?.tagName === 'TEXTAREA'
    ) {
      return;
    }
    this.keysDown.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.code);
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private unbindEvents() {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // ==========================================================================
  // Main 60FPS Render Loop
  // ==========================================================================

  private startLoop() {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.elapsedTotal += dt;

      // 1. Water shader animation & smooth fog density transition
      this.waterUniforms.uTime.value = this.elapsedTotal;
      if (this.scene.fog instanceof THREE.FogExp2) {
        const targetFog = this.getEffectiveFogDensity();
        this.scene.fog.density += (targetFog - this.scene.fog.density) * Math.min(1, dt * 8);
      }

      // 2. Smooth Cubic Camera Fly-Through
      if (this.camAnim.active) {
        this.camAnim.elapsed += dt;
        const rawT = Math.min(1, this.camAnim.elapsed / this.camAnim.duration);
        const ease = 1 - Math.pow(1 - rawT, 3);
        this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, ease);
        this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, ease);
        this.camera.fov = this.camAnim.fromFov + (this.camAnim.toFov - this.camAnim.fromFov) * ease;
        this.camera.updateProjectionMatrix();
        if (rawT >= 1) {
          this.camAnim.active = false;
        }
      }

      // 3. First-person strolling or OrbitControls update
      if (this.cameraMode === 'first_person') {
        this.updateFirstPerson(dt);
      } else {
        this.controls.update();
      }

      // 4. Animate 6-layer & single-building architectural dissection
      this.animateDeconstructLerp(dt);

      // 5. Animate Koi fish swimming in lotus ponds!
      for (const entry of this.elementEntries.values()) {
        if (entry.element.kind !== 'lotus_pond') continue;
        entry.group.traverse((obj) => {
          const koi = obj.userData.koiSwim as
            | { radius: number; speed: number; phase: number }
            | undefined;
          if (!koi) return;
          const ang = this.elapsedTotal * koi.speed + koi.phase;
          obj.position.x = Math.cos(ang) * koi.radius;
          obj.position.z = Math.sin(ang) * koi.radius;
          obj.rotation.y = -ang;
        });
      }

      // 6. Animate Tour Path beacons
      if (this.tourPathGroup.visible && this.tourCurve) {
        for (const b of this.tourBeacons) {
          const t = (this.elapsedTotal * 0.08 + b.offset) % 1;
          this.tourCurve.getPointAt(t, b.mesh.position);
          b.mesh.position.y += 0.12;
        }
      }

      // 7. Weather particles (Rain & Snow)
      this.animateWeather(dt);

      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
