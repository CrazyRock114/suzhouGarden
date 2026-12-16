import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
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
  Weather,
} from '../types/blueprint';
import type { ScenicViewpoint } from '../types/garden';
import {
  animateFloraWind,
  applyAtmosphereToElementGroup,
  buildGardenElementMesh,
  disposeElementGroup,
  setArchitectureRainWetness,
} from './architectureModels';
import {
  DEFAULT_DECONSTRUCT_STATE,
  gridToWorld,
  sampleTerrainElevation,
  worldToGrid,
} from './blueprintGenerator';
import { ELEMENT_CATALOG_BY_KIND } from './elementCatalog';

export interface SceneCallbacks {
  onSelectElement?: (elementId: string | null) => void;
  onPlaceElement?: (x: number, z: number) => void;
  onMoveElement?: (elementId: string, x: number, z: number) => void;
  onEraseElement?: (elementId: string) => void;
  onPaintTerrain?: (cells: Array<{ row: number; col: number }>) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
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

// Elements that first-person visitors can freely walk through or under
const PASSABLE_KINDS = new Set<ElementKind>([
  'gate_moon',
  'gate_begonia',
  'corridor_straight',
  'corridor_corner',
  'corridor_water',
  'bridge_zigzag',
  'bridge_arch',
  'stepping_stones',
  'pavilion_hex',
  'pavilion_square',
  'pavilion_fan',
  'pavilion_half',
  'waterside_lounge',
  'lotus_pond',
]);

// Elements that allow walking across water cells
const WATER_WALKWAY_KINDS = new Set<ElementKind>([
  'bridge_zigzag',
  'bridge_arch',
  'corridor_water',
  'corridor_straight',
  'corridor_corner',
  'waterside_lounge',
  'stepping_stones',
  'pavilion_hex',
  'pavilion_square',
  'pavilion_fan',
  'pavilion_half',
]);

// Oriented half-extents (hx, hz) for solid wall/building collision
const SOLID_BOX_EXTENTS: Partial<Record<ElementKind, [number, number]>> = {
  wall_white: [2.15, 0.34],
  wall_lattice: [2.15, 0.34],
  hall_main: [3.2, 2.2],
  hall_mandarin: [3.4, 2.3],
  study: [2.25, 1.75],
  tower: [2.35, 2.05],
  stone_boat: [3.35, 1.25],
};

// Circular collision radii for rockeries, trunks, and stone ornaments
const SOLID_RADIUS: Partial<Record<ElementKind, number>> = {
  rock_taihu_peak: 0.95,
  rock_yellow_hill: 1.75,
  rock_cave: 1.45,
  rock_scatter: 0.78,
  tree_pine: 0.42,
  tree_willow: 0.42,
  tree_maple: 0.4,
  bamboo_grove: 0.55,
  tree_plum: 0.38,
  tree_magnolia: 0.38,
  tree_osmanthus: 0.38,
  plant_banana: 0.45,
  lantern_stone: 0.36,
  stone_table: 0.65,
};

interface ElementEntry {
  element: GardenElement;
  signature: string;
  group: THREE.Group;
  partCurrentY: Record<'roof' | 'timber' | 'lattice' | 'foundation', number>;
}

interface MistWisp {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  speedX: number;
  phase: number;
}

// ============================================================================
// Procedural Sky Dome & IBL Environment Shaders
// ============================================================================

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_CORE = /* glsl */ `
  varying vec3 vWorldDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlowColor;
  uniform float uSunGlowStrength;
  uniform float uMistFactor;

  vec3 computeSkyRadiance() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;
    vec3 skyCol;
    if (h >= 0.0) {
      float t = pow(clamp(h, 0.0, 1.0), 0.55);
      skyCol = mix(uHorizonColor, uZenithColor, t);
    } else {
      float t = pow(clamp(-h * 3.0, 0.0, 1.0), 0.75);
      skyCol = mix(uHorizonColor, uGroundColor, t);
    }
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunDot, 10.0) * 0.32 + pow(sunDot, 96.0) * 0.65;
    skyCol += uSunGlowColor * (halo * uSunGlowStrength);

    float horizonMist = exp(-abs(h) * 6.5) * uMistFactor;
    skyCol = mix(skyCol, uHorizonColor * 1.04, clamp(horizonMist, 0.0, 0.75));
    return skyCol;
  }
`;

const SKY_DOME_FRAGMENT_SHADER = /* glsl */ `
  ${SKY_FRAGMENT_CORE}
  void main() {
    gl_FragColor = vec4(computeSkyRadiance(), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const ENV_IBL_FRAGMENT_SHADER = /* glsl */ `
  ${SKY_FRAGMENT_CORE}
  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 rad = computeSkyRadiance();
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    rad += uSunGlowColor * pow(sunDot, 42.0) * (1.85 * uSunGlowStrength);
    gl_FragColor = vec4(rad, 1.0);
  }
`;

// ============================================================================
// Animated Jiangnan Water Shimmer + Planar Reflection + Depth Shader
// ============================================================================

const WATER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vReflectUv;
  uniform float uTime;
  uniform mat4 uReflectMatrix;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(p.x * 1.15 + uTime * 1.25) * 0.015 + cos(p.z * 1.35 - uTime * 0.95) * 0.014;
    p.y += wave;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vReflectUv = uReflectMatrix * wp;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vReflectUv;
  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunColor;
  uniform float uRain;
  uniform float uOpacity;
  uniform float uHasReflection;
  uniform sampler2D tReflect;
  uniform sampler2D tShoreDepth;

  void main() {
    vec2 p = vWorldPos.xz;
    float shoreDepth = texture2D(tShoreDepth, clamp(vUv, 0.001, 0.999)).r;

    // Multi-layered gentle Jiangnan water ripples
    float w1 = sin(p.x * 2.1 + uTime * 1.35 + sin(p.y * 1.4 - uTime * 0.6));
    float w2 = cos(p.y * 2.4 - uTime * 1.1 + cos(p.x * 1.7 + uTime * 0.8));
    float w3 = sin((p.x + p.y) * 3.8 + uTime * 1.9) * 0.35;
    float ripple = (w1 + w2 + w3) * 0.42;

    // Raindrop concentric rings when weather === 'rain'
    float rainRings = 0.0;
    if (uRain > 0.01) {
      vec2 cellA = fract(p * 0.52) - 0.5;
      float dA = length(cellA);
      float tA = fract(uTime * 0.95 + sin(dot(floor(p * 0.52), vec2(12.9898, 78.233))) * 43758.5453);
      float ringA = smoothstep(0.055, 0.0, abs(dA - tA * 0.43)) * (1.0 - tA);

      vec2 pB = p * 0.83 + vec2(3.7, 7.1);
      vec2 cellB = fract(pB) - 0.5;
      float dB = length(cellB);
      float tB = fract(uTime * 1.18 + sin(dot(floor(pB), vec2(39.346, 11.135))) * 24634.6345);
      float ringB = smoothstep(0.048, 0.0, abs(dB - tB * 0.4)) * (1.0 - tB) * 0.75;

      rainRings = (ringA + ringB) * uRain * 0.62;
    }

    // Depth-modulated water tint (shallow jade edge -> deep ink pool)
    vec3 baseCol = mix(uShallowColor, uDeepColor, clamp(shoreDepth * 0.86 + ripple * 0.14, 0.0, 1.0));

    // Perturbed water surface normal & Fresnel factor
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float nAmp = 0.055 + uRain * 0.035;
    vec3 normal = normalize(vec3((w1 + w3) * nAmp, 1.0, (w2 - w3) * nAmp));
    float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 2.5);

    vec3 reflCol = uSkyColor;
    if (uHasReflection > 0.5 && vReflectUv.w > 0.001) {
      vec2 rUv = vReflectUv.xy / vReflectUv.w;
      rUv += vec2(w1 + w3 * 0.5, w2 - w3 * 0.5) * (0.009 + uRain * 0.007);
      rUv = clamp(rUv, vec2(0.003), vec2(0.997));
      vec3 planar = texture2D(tReflect, rUv).rgb;
      float edgeFade = smoothstep(0.0, 0.08, rUv.x) * smoothstep(1.0, 0.92, rUv.x) *
                       smoothstep(0.0, 0.08, rUv.y) * smoothstep(1.0, 0.92, rUv.y);
      reflCol = mix(uSkyColor, planar, edgeFade);
    }

    float uReflectMix = clamp(0.16 + fresnel * 0.64, 0.0, 0.82);
    vec3 col = mix(baseCol, reflCol, uReflectMix);

    // Subtle shoreline stone-contact shimmer
    float edgeHighlight = smoothstep(0.32, 0.04, shoreDepth) * (0.08 + 0.06 * abs(ripple));
    col = mix(col, uShallowColor * 1.25 + vec3(0.06), edgeHighlight);

    // Specular sun/moon sparkle + raindrop glints
    float spec = pow(max(0.0, ripple * 0.5 + 0.5), 12.0) * (0.24 - uRain * 0.1);
    col += uSunColor * (max(0.0, spec) + rainRings);

    // Preserve downward transparency for submerged basin & Koi while keeping deconstruct opacity control
    float depthAlpha = mix(0.74, 0.94, clamp(fresnel + shoreDepth * 0.25, 0.0, 1.0));
    float alpha = clamp(uOpacity * depthAlpha, 0.0, 0.95);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Deterministic hash helper for organic procedural terrain painting
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

// ============================================================================
// Main Three.js Garden Scene Engine
// ============================================================================

export class GardenSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  // Sky Dome & Procedural IBL
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunGlowColor: { value: THREE.Color };
    uSunGlowStrength: { value: number };
    uMistFactor: { value: number };
  };

  // Lighting & Atmosphere
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private nightLights: THREE.PointLight[] = [];
  private distantHillsGroup: THREE.Group;
  private distantHillMats: THREE.MeshStandardMaterial[] = [];
  private outerGroundMat: THREE.MeshStandardMaterial | null = null;

  // Architectural Layer Root Groups (6-layer vertical explosion)
  private layerGroups: Record<ArchitecturalLayer, THREE.Group>;
  private layerCurrentY: Record<ArchitecturalLayer, number> = {
    terrain: 0,
    rockery: 0,
    walls: 0,
    corridors: 0,
    buildings: 0,
    flora: 0,
  };

  // Terrain, Shoreline Coping & Offscreen Planar Water Reflector
  private terrainMesh: THREE.Mesh | null = null;
  private terrainTexture: THREE.CanvasTexture | null = null;
  private terrainBumpTex: THREE.CanvasTexture | null = null;
  private terrainRoughnessTex: THREE.CanvasTexture | null = null;
  private shoreDepthTex: THREE.DataTexture | null = null;
  private shorelineGroup: THREE.Group;
  private waterMesh: THREE.Mesh | null = null;
  private reflector: Reflector;
  private reflectorGeo: THREE.PlaneGeometry;
  private reflectorInvWorld = new THREE.Matrix4();
  private reflectWorldMatrix = new THREE.Matrix4();
  private isReflectionPass = false;
  private waterUniforms: {
    uTime: { value: number };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uSkyColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uRain: { value: number };
    uOpacity: { value: number };
    uHasReflection: { value: number };
    uReflectMatrix: { value: THREE.Matrix4 };
    tReflect: { value: THREE.Texture | null };
    tShoreDepth: { value: THREE.Texture | null };
  };
  private terrainSignature = '';

  // Elements registry
  private elementEntries = new Map<string, ElementEntry>();

  // Overlays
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

  // Weather & seasonal particle / mist systems
  private rainLines: THREE.LineSegments | null = null;
  private snowPoints: THREE.Points | null = null;
  private snowTex: THREE.CanvasTexture;
  private seasonalParticles: THREE.Points | null = null;
  private seasonalTex: THREE.CanvasTexture | null = null;
  private seasonalPhases = new Float32Array(180);
  private seasonalSpeeds = new Float32Array(180);
  private seasonalMode: 'none' | 'spring' | 'autumn' | 'firefly' = 'none';
  private seasonalColorScratch = new THREE.Color();
  private mistGroup: THREE.Group;
  private mistTex: THREE.CanvasTexture;
  private mistWisps: MistWisp[] = [];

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
  private dragOriginPos: { x: number; z: number; y: number } | null = null;
  private isPaintingTerrain = false;
  private paintedCellsThisStroke = new Set<string>();

  // Animation loop, ResizeObserver & WebGL context state
  private rafId: number | null = null;
  private lastFrameTime = performance.now();
  private elapsedTotal = 0;
  private resizeObserver: ResizeObserver;
  private contextLost = false;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Fog & Gradient Sky Dome
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdce8ec);
    this.scene.fog = new THREE.FogExp2(0xdce8ec, 0.0085);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();

    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color(0x88b4cc) },
      uHorizonColor: { value: new THREE.Color(0xdce8ec) },
      uGroundColor: { value: new THREE.Color(0x8e998e) },
      uSunDir: { value: new THREE.Vector3(26, 36, 20).normalize() },
      uSunGlowColor: { value: new THREE.Color(0xfff0cc) },
      uSunGlowStrength: { value: 0.55 },
      uMistFactor: { value: 0.2 },
    };
    const skyGeo = new THREE.SphereGeometry(360, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_DOME_FRAGMENT_SHADER,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.name = 'jiangnan_sky_dome';
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    // 3. Camera & Controls
    const aspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.15, 800);
    this.camera.position.set(-22, 18, 26);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI * 0.488;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 210;
    this.controls.target.set(0, 1.2, 0);

    // 4. Lighting
    this.hemiLight = new THREE.HemisphereLight(0xeef6f9, 0x7b7868, 0.82);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e2, 1.55);
    this.sunLight.position.set(28, 36, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 36;
    this.sunLight.shadow.camera.bottom = -36;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.015;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xbcd5e5, 0.38);
    this.fillLight.position.set(-24, 16, -20);
    this.scene.add(this.fillLight);

    // Warm night-tour point lights (re-anchored per blueprint)
    const nightOffsets: [number, number, number][] = [
      [0, 3.6, 8],
      [-9, 3.6, 0],
      [9, 3.6, 0],
      [0, 3.6, -8],
      [-10, 3.6, -10],
      [10, 3.6, 10],
    ];
    for (const [nx, ny, nz] of nightOffsets) {
      const pl = new THREE.PointLight(0xffa94d, 0, 22, 1.45);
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

    this.shorelineGroup = new THREE.Group();
    this.shorelineGroup.name = 'granite_shoreline_coping';
    this.layerGroups.terrain.add(this.shorelineGroup);

    // 7. Offscreen Planar Water Reflector (persistent across rebuildTerrain!)
    const rtW = Math.min(1024, Math.max(128, Math.floor(initW * 0.5)));
    const rtH = Math.min(1024, Math.max(128, Math.floor(initH * 0.5)));
    this.reflectorGeo = new THREE.PlaneGeometry(120, 120);
    this.reflector = this.createReflector(this.reflectorGeo, rtW, rtH);

    this.waterUniforms = {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(0x245558) },
      uShallowColor: { value: new THREE.Color(0x49827e) },
      uSkyColor: { value: new THREE.Color(0xcce0e6) },
      uSunColor: { value: new THREE.Color(0xfff2d6) },
      uRain: { value: 0 },
      uOpacity: { value: 0.84 },
      uHasReflection: { value: 0 },
      uReflectMatrix: { value: new THREE.Matrix4() },
      tReflect: { value: this.reflector.getRenderTarget().texture },
      tShoreDepth: { value: null },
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
    this.seasonalTex = this.createSeasonalParticleTexture();
    this.mistTex = this.createMistTexture();
    this.mistGroup = new THREE.Group();
    this.mistGroup.name = 'jiangnan_mist_wisps';
    this.mistGroup.visible = false;
    this.scene.add(this.mistGroup);
    this.initWeatherParticles();
    this.initSeasonalParticles();
    this.initMistWisps();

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

    // 2. Dynamic shadow frustum & anchored night lantern lights
    this.updateShadowFrustum(next);
    this.updateNightLightAnchors(next);

    // 3. Incremental Element Diff Sync (60fps Studio Editing)
    const incomingIds = new Set<string>();
    for (const el of next.elements) {
      incomingIds.add(el.id);
      const sig = this.getElementBuildSignature(el);
      const existing = this.elementEntries.get(el.id);

      if (!existing) {
        this.mountElement(el, sig);
      } else if (existing.signature !== sig) {
        this.unmountElement(el.id);
        this.mountElement(el, sig);
      } else {
        existing.element = { ...el };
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

    // 4. Rebuild Sightlines & Tour Path overlays
    this.rebuildSightlines(next);
    this.rebuildTourPath(next);

    // 5. Rebuild Grid helper & Exploded Layer Datum Frames if grid size changed
    if (prevGridSize !== next.gridSize || !this.gridHelper) {
      this.rebuildGridHelper(next);
      this.rebuildLayerDatums(next);
    }

    // 6. Re-apply current atmosphere & deconstruction visibility
    this.applyDeconstructImmediate();
    this.syncSeasonalParticles(prevId !== next.id || prevGridSize !== next.gridSize);
    this.updateSelectionBracket();

    // 7. Frame camera smoothly when switching to a new garden
    if (prevId !== next.id) {
      this.frameCameraForMode(this.cameraMode, false);
    }
  }

  setAtmosphere(next: AtmosphereState) {
    const prev = this.atmosphere;
    const changed =
      prev.season !== next.season ||
      prev.timeOfDay !== next.timeOfDay ||
      prev.weather !== next.weather;
    if (!changed) return;

    const prevSnow = prev.weather === 'snow';
    const nextSnow = next.weather === 'snow';
    const needsTerrainRebuild = prev.season !== next.season || prevSnow !== nextSnow;

    this.atmosphere = { ...next };

    this.applyAtmosphereVisuals();

    const wetness = next.weather === 'rain' ? 1.0 : next.weather === 'mist' ? 0.35 : 0.0;
    for (const entry of this.elementEntries.values()) {
      applyAtmosphereToElementGroup(entry.group, this.atmosphere);
      setArchitectureRainWetness(entry.group, wetness);
    }

    // Gate terrain rebuild strictly on season or snow changes (never on timeOfDay, rain, or mist)
    if (needsTerrainRebuild && this.blueprint) {
      this.rebuildTerrain(this.blueprint);
    } else if (this.terrainMesh) {
      const tMat = this.terrainMesh.material as THREE.MeshStandardMaterial;
      tMat.roughness = next.weather === 'rain' ? 0.44 : 0.9;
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

    const paintingActive =
      next.interactiveMode === 'studio' && next.studioTool === 'paint_terrain';
    this.controls.mouseButtons.LEFT = paintingActive
      ? (null as unknown as THREE.MOUSE)
      : THREE.MOUSE.ROTATE;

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

    this.disposeTerrainResources();

    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      this.gridHelper.dispose();
      this.gridHelper = null;
    }

    this.scene.remove(this.brushRing);
    this.brushRing.geometry.dispose();
    (this.brushRing.material as THREE.Material).dispose();

    this.scene.remove(this.distantHillsGroup);
    this.clearOverlayGroup(this.distantHillsGroup);
    this.distantHillMats = [];
    this.outerGroundMat = null;

    this.scene.remove(this.skyDome);
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();

    this.scene.remove(this.mistGroup);
    this.clearOverlayGroup(this.mistGroup);
    this.mistWisps = [];
    this.mistTex.dispose();

    if (this.rainLines) {
      this.scene.remove(this.rainLines);
      this.rainLines.geometry.dispose();
      (this.rainLines.material as THREE.Material).dispose();
      this.rainLines = null;
    }
    if (this.snowPoints) {
      this.scene.remove(this.snowPoints);
      this.snowPoints.geometry.dispose();
      (this.snowPoints.material as THREE.Material).dispose();
      this.snowPoints = null;
    }
    if (this.seasonalParticles) {
      this.scene.remove(this.seasonalParticles);
      this.seasonalParticles.geometry.dispose();
      (this.seasonalParticles.material as THREE.Material).dispose();
      this.seasonalParticles = null;
    }
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      disposeElementGroup(this.ghostGroup);
      this.ghostGroup = null;
    }

    this.clearOverlayGroup(this.sightlinesGroup);
    this.clearOverlayGroup(this.tourPathGroup);
    this.clearOverlayGroup(this.selectionGroup);
    this.disposeLayerDatums();
    this.cornerRailMat.dispose();
    this.snowTex.dispose();
    if (this.seasonalTex) {
      this.seasonalTex.dispose();
      this.seasonalTex = null;
    }

    this.waterUniforms.tReflect.value = null;
    if (!this.contextLost) {
      this.reflectorGeo.dispose();
      this.reflector.dispose();
    }

    this.scene.environment = null;
    if (this.envTarget) {
      if (!this.contextLost) {
        this.envTarget.dispose();
      }
      this.envTarget = null;
    }
    if (this.pmremGenerator) {
      if (!this.contextLost) {
        this.pmremGenerator.dispose();
      }
      this.pmremGenerator = null;
    }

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
      el.visualVariant ?? '',
      el.roofStyle ?? '',
      el.timberFinish ?? '',
      el.latticePattern ?? '',
      el.plaqueText ?? '',
      el.label ?? '',
      el.rockeryType ?? '',
      el.coupletUpper ?? '',
      el.coupletLower ?? '',
      String(el.hasDougong ?? ''),
    ].join('|');
  }

  private mountElement(el: GardenElement, sig: string) {
    const group = buildGardenElementMesh(el);
    applyAtmosphereToElementGroup(group, this.atmosphere);
    const wetness =
      this.atmosphere.weather === 'rain' ? 1.0 : this.atmosphere.weather === 'mist' ? 0.35 : 0.0;
    setArchitectureRainWetness(group, wetness);
    this.layerGroups[el.layer].add(group);
    this.elementEntries.set(el.id, {
      element: { ...el },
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
  // Shadow Frustum & Blueprint-Anchored Night Lantern Lights
  // ==========================================================================

  private updateShadowFrustum(bp: GardenBlueprint) {
    const span = bp.gridSize * bp.cellSize;
    const halfSpan = Math.max(24, span * 0.68);
    this.sunLight.shadow.camera.left = -halfSpan;
    this.sunLight.shadow.camera.right = halfSpan;
    this.sunLight.shadow.camera.top = halfSpan;
    this.sunLight.shadow.camera.bottom = -halfSpan;
    this.sunLight.shadow.camera.far = Math.max(130, span * 2.8);
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  private updateNightLightAnchors(bp: GardenBlueprint) {
    const candidates: Array<{ x: number; y: number; z: number; priority: number }> = [];
    for (const el of bp.elements) {
      const baseY = el.yOffset ?? 0;
      if (el.kind === 'lantern_stone') {
        candidates.push({ x: el.x, y: baseY + 1.85, z: el.z, priority: 3 });
      } else if (
        el.kind === 'hall_main' ||
        el.kind === 'hall_mandarin' ||
        el.kind === 'waterside_lounge' ||
        el.kind === 'tower' ||
        el.kind === 'study'
      ) {
        candidates.push({ x: el.x, y: baseY + 3.4, z: el.z, priority: 2 });
      } else if (
        el.kind === 'pavilion_hex' ||
        el.kind === 'pavilion_square' ||
        el.kind === 'pavilion_fan' ||
        el.kind === 'pavilion_half' ||
        el.kind === 'stone_boat'
      ) {
        candidates.push({ x: el.x, y: baseY + 2.9, z: el.z, priority: 1 });
      }
    }

    candidates.sort((a, b) => b.priority - a.priority);

    const chosen: Array<[number, number, number]> = [];
    const minSepSq = 32; // ~5.6m minimum spacing for broad warm wash
    for (const c of candidates) {
      if (chosen.length >= this.nightLights.length) break;
      const tooClose = chosen.some(([cx, , cz]) => {
        const dx = cx - c.x;
        const dz = cz - c.z;
        return dx * dx + dz * dz < minSepSq;
      });
      if (!tooClose) {
        chosen.push([c.x, c.y, c.z]);
      }
    }

    const half = (bp.gridSize * bp.cellSize) / 2;
    const fallbacks: Array<[number, number, number]> = [
      [0, 3.6, half * 0.45],
      [-half * 0.45, 3.6, 0],
      [half * 0.45, 3.6, 0],
      [0, 3.6, -half * 0.45],
      [-half * 0.48, 3.6, -half * 0.48],
      [half * 0.48, 3.6, half * 0.48],
    ];
    let fbIdx = 0;
    while (chosen.length < this.nightLights.length && fbIdx < fallbacks.length) {
      chosen.push(fallbacks[fbIdx++]);
    }

    for (let i = 0; i < this.nightLights.length; i++) {
      const [nx, ny, nz] = chosen[i] ?? [0, 3.6, 0];
      this.nightLights[i].position.set(nx, ny, nz);
    }
  }

  // ==========================================================================
  // Sculpted Terrain, Bump/Roughness Maps, Shoreline Coping & Water
  // ==========================================================================

  private getTerrainHeightAt(x: number, z: number): number {
    if (!this.blueprint) return 0;
    const bp = this.blueprint;
    const h = sampleTerrainElevation(bp.terrain, bp.gridSize, bp.cellSize, x, z);
    const { row, col } = worldToGrid(x, z, bp.gridSize, bp.cellSize);
    const cell = bp.terrain[row]?.[col];
    if (cell === 'water') {
      return this.isOnWaterWalkway(x, z) ? 0.14 : Math.max(0.05, h);
    }
    return h;
  }

  private createReflector(
    geo: THREE.PlaneGeometry,
    rtW: number,
    rtH: number,
  ): Reflector {
    const reflector = new Reflector(geo, {
      clipBias: 0.003,
      textureWidth: rtW,
      textureHeight: rtH,
      color: 0x8eaeb0,
      multisample: 0,
    });
    reflector.position.set(0, -0.09, 0);
    reflector.rotation.x = -Math.PI / 2;
    reflector.updateMatrixWorld(true);
    this.reflectorInvWorld.copy(reflector.matrixWorld).invert();
    return reflector;
  }

  private disposeMeshTree(root: THREE.Object3D) {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        (obj as THREE.InstancedMesh).dispose();
      }
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && !disposedMats.has(m)) {
          disposedMats.add(m);
          m.dispose();
        }
      }
    });
  }

  private disposeTerrainResources() {
    const terrainLayer = this.layerGroups.terrain;
    if (this.contextLost) {
      if (this.terrainMesh) {
        terrainLayer.remove(this.terrainMesh);
        this.terrainMesh = null;
      }
      this.shorelineGroup.clear();
      this.terrainTexture = null;
      this.terrainBumpTex = null;
      this.terrainRoughnessTex = null;
      this.shoreDepthTex = null;
      this.waterUniforms.tShoreDepth.value = null;
      if (this.waterMesh) {
        terrainLayer.remove(this.waterMesh);
        this.waterMesh = null;
      }
      return;
    }

    if (this.terrainMesh) {
      terrainLayer.remove(this.terrainMesh);
      this.disposeMeshTree(this.terrainMesh);
      this.terrainMesh = null;
    }
    this.clearOverlayGroup(this.shorelineGroup);

    this.terrainTexture?.dispose();
    this.terrainTexture = null;
    this.terrainBumpTex?.dispose();
    this.terrainBumpTex = null;
    this.terrainRoughnessTex?.dispose();
    this.terrainRoughnessTex = null;
    this.shoreDepthTex?.dispose();
    this.shoreDepthTex = null;
    this.waterUniforms.tShoreDepth.value = null;

    if (this.waterMesh) {
      terrainLayer.remove(this.waterMesh);
      this.waterMesh.geometry.dispose();
      (this.waterMesh.material as THREE.Material).dispose();
      this.waterMesh = null;
    }
  }

  private rebuildTerrain(bp: GardenBlueprint) {
    const terrainLayer = this.layerGroups.terrain;
    this.disposeTerrainResources();
    if (this.contextLost) {
      this.terrainSignature = '';
      return;
    }

    const totalSpan = bp.gridSize * bp.cellSize;
    const half = totalSpan / 2;
    const segs = bp.gridSize * 2;
    const geo = new THREE.PlaneGeometry(totalSpan, totalSpan, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, sampleTerrainElevation(bp.terrain, bp.gridSize, bp.cellSize, x, z));
    }
    geo.computeVertexNormals();

    // 1. Compute smooth water-depth field for water shader & shoreline blending
    const subRes = bp.gridSize * 4;
    let depthField = new Float32Array(subRes * subRes);
    for (let sr = 0; sr < subRes; sr++) {
      const gr = Math.min(bp.gridSize - 1, Math.floor(sr / 4));
      for (let sc = 0; sc < subRes; sc++) {
        const gc = Math.min(bp.gridSize - 1, Math.floor(sc / 4));
        depthField[sr * subRes + sc] = bp.terrain[gr][gc] === 'water' ? 1.0 : 0.0;
      }
    }
    // 4-pass separable smoothing for natural shoreline depth gradient
    const tempField = new Float32Array(subRes * subRes);
    for (let pass = 0; pass < 4; pass++) {
      for (let r = 0; r < subRes; r++) {
        for (let c = 0; c < subRes; c++) {
          const l = depthField[r * subRes + Math.max(0, c - 1)];
          const m = depthField[r * subRes + c];
          const ri = depthField[r * subRes + Math.min(subRes - 1, c + 1)];
          tempField[r * subRes + c] = (l + m * 2 + ri) * 0.25;
        }
      }
      for (let r = 0; r < subRes; r++) {
        const u = Math.max(0, r - 1);
        const d = Math.min(subRes - 1, r + 1);
        for (let c = 0; c < subRes; c++) {
          depthField[r * subRes + c] =
            (tempField[u * subRes + c] + tempField[r * subRes + c] * 2 + tempField[d * subRes + c]) * 0.25;
        }
      }
    }

    const depthPixels = new Uint8Array(subRes * subRes * 4);
    for (let sr = 0; sr < subRes; sr++) {
      // Flip vertically so DataTexture flipY=false or flipY=true aligns with row=0 at z=-half
      const srcRow = subRes - 1 - sr;
      for (let sc = 0; sc < subRes; sc++) {
        const v = Math.round(Math.max(0, Math.min(1, depthField[srcRow * subRes + sc])) * 255);
        const idx = (sr * subRes + sc) * 4;
        depthPixels[idx] = v;
        depthPixels[idx + 1] = v;
        depthPixels[idx + 2] = v;
        depthPixels[idx + 3] = 255;
      }
    }
    const shoreTex = new THREE.DataTexture(depthPixels, subRes, subRes, THREE.RGBAFormat);
    shoreTex.minFilter = THREE.LinearFilter;
    shoreTex.magFilter = THREE.LinearFilter;
    shoreTex.wrapS = THREE.ClampToEdgeWrapping;
    shoreTex.wrapT = THREE.ClampToEdgeWrapping;
    shoreTex.needsUpdate = true;
    this.shoreDepthTex = shoreTex;
    this.waterUniforms.tShoreDepth.value = shoreTex;

    // 2. High-res organic Jiangnan terrain diffuse + bump + roughness canvases
    const texSize = Math.min(2048, Math.max(1024, bp.gridSize * 40));
    const step = texSize / bp.gridSize;
    const hasSnow = this.atmosphere.weather === 'snow';
    const isAutumn = this.atmosphere.season === 'autumn';
    const isSpring = this.atmosphere.season === 'spring';

    const diffuseCanvas = document.createElement('canvas');
    diffuseCanvas.width = texSize;
    diffuseCanvas.height = texSize;
    const ctx = diffuseCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = texSize;
    bumpCanvas.height = texSize;
    const bCtx = bumpCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = texSize;
    roughCanvas.height = texSize;
    const rCtx = roughCanvas.getContext('2d');

    if (ctx && bCtx && rCtx) {
      // Base organic ground wash
      ctx.fillStyle = isAutumn ? '#b7aa90' : '#bfb49c';
      ctx.fillRect(0, 0, texSize, texSize);
      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, texSize, texSize);
      rCtx.fillStyle = '#dedede';
      rCtx.fillRect(0, 0, texSize, texSize);

      // Pass 1: Soft organic ground, moss, mound & pond-bed blends (overlapping feathered dabs eliminate grid edges)
      for (let r = 0; r < bp.gridSize; r++) {
        for (let c = 0; c < bp.gridSize; c++) {
          const cell = bp.terrain[r][c];
          const cx = (c + 0.5) * step;
          const cy = (r + 0.5) * step;

          if (cell === 'water') {
            const g = ctx.createRadialGradient(cx, cy, step * 0.1, cx, cy, step * 0.9);
            g.addColorStop(0, '#1a3235');
            g.addColorStop(1, 'rgba(34, 58, 60, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(cx - step, cy - step, step * 2, step * 2);

            // Submerged river pebbles on basin bed
            for (let p = 0; p < 5; p++) {
              const px = cx + (hash2(c * 7 + p, r * 11) - 0.5) * step * 0.75;
              const py = cy + (hash2(r * 13, c * 5 + p) - 0.5) * step * 0.75;
              ctx.fillStyle = p % 2 === 0 ? 'rgba(66, 84, 80, 0.35)' : 'rgba(22, 34, 36, 0.42)';
              ctx.beginPath();
              ctx.ellipse(px, py, step * 0.08, step * 0.055, hash2(p, r) * Math.PI, 0, Math.PI * 2);
              ctx.fill();
            }
            rCtx.fillStyle = '#505050';
            rCtx.fillRect(c * step, r * step, step + 1, step + 1);
          } else if (cell === 'moss' || cell === 'mound' || cell === 'ground') {
            const baseCol =
              cell === 'ground'
                ? isAutumn
                  ? 'rgba(182, 168, 138, 0.86)'
                  : 'rgba(193, 182, 158, 0.85)'
                : cell === 'moss'
                  ? isAutumn
                    ? 'rgba(116, 120, 74, 0.92)'
                    : isSpring
                      ? 'rgba(84, 122, 74, 0.92)'
                      : 'rgba(72, 108, 68, 0.92)'
                  : isAutumn
                    ? 'rgba(124, 114, 72, 0.94)'
                    : 'rgba(78, 106, 68, 0.94)';

            const rad = step * (0.82 + hash2(c, r) * 0.25);
            const grad = ctx.createRadialGradient(cx, cy, step * 0.14, cx, cy, rad);
            grad.addColorStop(0, baseCol);
            grad.addColorStop(0.68, baseCol);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fill();

            // Subtle dappled moss & earth texture
            const specks = cell === 'ground' ? 6 : 10;
            for (let s = 0; s < specks; s++) {
              const sx = cx + (hash2(c * 17 + s, r * 19) - 0.5) * step * 0.95;
              const sy = cy + (hash2(r * 23, c * 13 + s) - 0.5) * step * 0.95;
              const sr = step * (0.06 + hash2(s, r + c) * 0.12);
              if (cell === 'ground') {
                ctx.fillStyle = s % 2 === 0 ? 'rgba(148, 136, 112, 0.24)' : 'rgba(214, 204, 182, 0.22)';
              } else if (isAutumn && s % 3 === 0) {
                // Subtle autumn fallen leaves on moss
                ctx.fillStyle = s % 2 === 0 ? 'rgba(186, 114, 52, 0.36)' : 'rgba(162, 68, 44, 0.3)';
              } else {
                ctx.fillStyle = s % 2 === 0 ? 'rgba(114, 152, 90, 0.24)' : 'rgba(54, 78, 48, 0.22)';
              }
              ctx.beginPath();
              ctx.arc(sx, sy, sr, 0, Math.PI * 2);
              ctx.fill();

              bCtx.fillStyle = s % 2 === 0 ? 'rgba(155, 155, 155, 0.35)' : 'rgba(105, 105, 105, 0.35)';
              bCtx.beginPath();
              bCtx.arc(sx, sy, sr, 0, Math.PI * 2);
              bCtx.fill();
            }
          }
        }
      }

      // Pass 2: Crisp architectural stone paving (花街铺地) & slate garden paths (青石小径)
      for (let r = 0; r < bp.gridSize; r++) {
        for (let c = 0; c < bp.gridSize; c++) {
          const cell = bp.terrain[r][c];
          const px = c * step;
          const py = r * step;

          if (cell === 'paving') {
            const tone = Math.round((hash2(c * 3, r * 5) - 0.5) * 14);
            ctx.fillStyle = `rgb(${186 + tone}, ${179 + tone}, ${163 + tone})`;
            ctx.fillRect(px - 0.5, py - 0.5, step + 1, step + 1);

            // Outer stone border & floral pebble diamond (花街铺地)
            ctx.strokeStyle = 'rgba(78, 73, 64, 0.34)';
            ctx.lineWidth = Math.max(1.2, step * 0.045);
            ctx.strokeRect(px + step * 0.06, py + step * 0.06, step * 0.88, step * 0.88);

            ctx.beginPath();
            ctx.moveTo(px + step * 0.5, py + step * 0.1);
            ctx.lineTo(px + step * 0.9, py + step * 0.5);
            ctx.lineTo(px + step * 0.5, py + step * 0.9);
            ctx.lineTo(px + step * 0.1, py + step * 0.5);
            ctx.closePath();
            ctx.fillStyle = `rgba(${162 + tone}, ${156 + tone}, ${144 + tone}, 0.55)`;
            ctx.fill();
            ctx.stroke();

            // Inner four-petal plum pebble rosette
            const pr = step * 0.07;
            ctx.fillStyle = 'rgba(116, 110, 98, 0.5)';
            for (const [dx, dy] of [
              [0, -1],
              [1, 0],
              [0, 1],
              [-1, 0],
            ]) {
              ctx.beginPath();
              ctx.arc(px + step * 0.5 + dx * step * 0.11, py + step * 0.5 + dy * step * 0.11, pr, 0, Math.PI * 2);
              ctx.fill();
            }

            bCtx.fillStyle = '#bcbcbc';
            bCtx.fillRect(px, py, step, step);
            bCtx.strokeStyle = '#555555';
            bCtx.lineWidth = Math.max(1.5, step * 0.055);
            bCtx.strokeRect(px + step * 0.06, py + step * 0.06, step * 0.88, step * 0.88);

            rCtx.fillStyle = '#9a9a9a';
            rCtx.fillRect(px, py, step, step);
          } else if (cell === 'path') {
            // Staggered Qing-stone flagstones (青石板路)
            ctx.fillStyle = '#7b858b';
            ctx.fillRect(px - 0.5, py - 0.5, step + 1, step + 1);

            const slabs: Array<[number, number, number, number]> =
              (r + c) % 2 === 0
                ? [
                    [0.05, 0.05, 0.56, 0.42],
                    [0.65, 0.05, 0.3, 0.42],
                    [0.05, 0.52, 0.36, 0.43],
                    [0.45, 0.52, 0.5, 0.43],
                  ]
                : [
                    [0.05, 0.05, 0.44, 0.44],
                    [0.53, 0.05, 0.42, 0.44],
                    [0.05, 0.53, 0.6, 0.42],
                    [0.69, 0.53, 0.26, 0.42],
                  ];

            slabs.forEach(([sx, sy, sw, sh], idx) => {
              const j = Math.round((hash2(c * 11 + idx, r * 7) - 0.5) * 16);
              ctx.fillStyle = `rgb(${132 + j}, ${142 + j}, ${147 + j})`;
              ctx.fillRect(px + sx * step, py + sy * step, sw * step, sh * step);
              ctx.strokeStyle = 'rgba(42, 52, 46, 0.48)';
              ctx.lineWidth = Math.max(1, step * 0.04);
              ctx.strokeRect(px + sx * step, py + sy * step, sw * step, sh * step);

              bCtx.fillStyle = '#b4b4b4';
              bCtx.fillRect(px + sx * step, py + sy * step, sw * step, sh * step);
              bCtx.strokeStyle = '#484848';
              bCtx.lineWidth = Math.max(1.2, step * 0.045);
              bCtx.strokeRect(px + sx * step, py + sy * step, sw * step, sh * step);
            });

            rCtx.fillStyle = '#8e8e8e';
            rCtx.fillRect(px, py, step, step);
          }
        }
      }

      // Pass 3: Soft radial snow blanket drifts ONLY when weather === 'snow' (never stipple dots!)
      if (hasSnow) {
        for (let r = 0; r < bp.gridSize; r++) {
          for (let c = 0; c < bp.gridSize; c++) {
            const cell = bp.terrain[r][c];
            if (cell === 'water') continue;
            const cx = (c + 0.5) * step;
            const cy = (r + 0.5) * step;

            const isHardstone = cell === 'paving' || cell === 'path';
            const centerAlpha = isHardstone ? 0.54 : 0.88;
            const edgeAlpha = isHardstone ? 0.14 : 0.58;
            const rad = step * (isHardstone ? 0.82 : 1.05);

            const snowGrad = ctx.createRadialGradient(cx, cy, step * 0.08, cx, cy, rad);
            snowGrad.addColorStop(0, `rgba(244, 248, 252, ${centerAlpha})`);
            snowGrad.addColorStop(0.65, `rgba(226, 236, 245, ${edgeAlpha})`);
            snowGrad.addColorStop(1, 'rgba(220, 232, 242, 0)');
            ctx.fillStyle = snowGrad;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fill();

            if (!isHardstone) {
              // Gentle wind-swept shadow drift across snow mounds
              const driftGrad = ctx.createLinearGradient(cx - step * 0.6, cy - step * 0.3, cx + step * 0.6, cy + step * 0.3);
              driftGrad.addColorStop(0, 'rgba(196, 212, 228, 0.24)');
              driftGrad.addColorStop(0.5, 'rgba(250, 252, 255, 0.26)');
              driftGrad.addColorStop(1, 'rgba(204, 218, 232, 0.12)');
              ctx.fillStyle = driftGrad;
              ctx.fillRect(c * step - step * 0.2, r * step - step * 0.2, step * 1.4, step * 1.4);

              bCtx.fillStyle = 'rgba(205, 205, 205, 0.55)';
              bCtx.beginPath();
              bCtx.arc(cx, cy, step * 0.85, 0, Math.PI * 2);
              bCtx.fill();

              rCtx.fillStyle = 'rgba(220, 220, 220, 0.7)';
              rCtx.fillRect(c * step, r * step, step, step);
            }
          }
        }
      }
    }

    const tex = new THREE.CanvasTexture(diffuseCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.terrainTexture = tex;

    const bumpTex = new THREE.CanvasTexture(bumpCanvas);
    bumpTex.colorSpace = THREE.NoColorSpace;
    bumpTex.anisotropy = 4;
    this.terrainBumpTex = bumpTex;

    const roughTex = new THREE.CanvasTexture(roughCanvas);
    roughTex.colorSpace = THREE.NoColorSpace;
    roughTex.anisotropy = 4;
    this.terrainRoughnessTex = roughTex;

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: bumpTex,
      bumpScale: 0.045,
      roughnessMap: roughTex,
      roughness: this.atmosphere.weather === 'rain' ? 0.44 : 0.9,
      metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'garden_terrain_surface';
    terrainLayer.add(mesh);
    this.terrainMesh = mesh;

    // 3. 3D Granite Shoreline Curb Stones along water/land borders (青石驳岸)
    this.buildShorelineCoping(bp, hasSnow);

    // 4. Animated Shimmering Water Plane with Offscreen Planar Reflection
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

    // 5. Architectural plinth border around the garden plot (shared geometries/material for clean disposal)
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b3833, roughness: 0.85 });
    const rimH = 0.8;
    const rimThickness = 0.35;
    const nsGeo = new THREE.BoxGeometry(totalSpan + rimThickness * 2, rimH, rimThickness);
    const ewGeo = new THREE.BoxGeometry(rimThickness, rimH, totalSpan);
    const rimGroup = new THREE.Group();
    rimGroup.name = 'garden_plinth_rim';

    const northRim = new THREE.Mesh(nsGeo, rimMat);
    northRim.position.set(0, -rimH / 2 - 0.02, -half - rimThickness / 2);
    const southRim = new THREE.Mesh(nsGeo, rimMat);
    southRim.position.set(0, -rimH / 2 - 0.02, half + rimThickness / 2);
    const westRim = new THREE.Mesh(ewGeo, rimMat);
    westRim.position.set(-half - rimThickness / 2, -rimH / 2 - 0.02, 0);
    const eastRim = new THREE.Mesh(ewGeo, rimMat);
    eastRim.position.set(half + rimThickness / 2, -rimH / 2 - 0.02, 0);

    rimGroup.add(northRim, southRim, westRim, eastRim);
    mesh.add(rimGroup);
  }

  private buildShorelineCoping(bp: GardenBlueprint, hasSnow: boolean) {
    interface CopingTransform {
      x: number;
      y: number;
      z: number;
      ry: number;
      sx: number;
      sy: number;
      sz: number;
    }

    const blocks: CopingTransform[] = [];
    const boulders: CopingTransform[] = [];
    const cell = bp.cellSize;

    for (let r = 0; r < bp.gridSize; r++) {
      for (let c = 0; c < bp.gridSize; c++) {
        const cur = bp.terrain[r][c];
        if (cur === 'water') continue;
        const center = gridToWorld(r, c, bp.gridSize, cell);
        const dirs: Array<{ dr: number; dc: number; ry: number }> = [
          { dr: -1, dc: 0, ry: 0 },
          { dr: 1, dc: 0, ry: 0 },
          { dr: 0, dc: -1, ry: Math.PI / 2 },
          { dr: 0, dc: 1, ry: Math.PI / 2 },
        ];

        for (const d of dirs) {
          const nr = r + d.dr;
          const nc = c + d.dc;
          if (nr < 0 || nr >= bp.gridSize || nc < 0 || nc >= bp.gridSize) continue;
          if (bp.terrain[nr][nc] !== 'water') continue;

          const edgeX = center.x + d.dc * (cell * 0.46);
          const edgeZ = center.z + d.dr * (cell * 0.46);
          const jitter = (hash2(r * 13 + d.dr, c * 17 + d.dc) - 0.5) * 0.08;

          if (cur === 'paving' || cur === 'path') {
            // Dressed granite coping slabs (青石条石驳岸)
            blocks.push({
              x: edgeX,
              y: -0.02,
              z: edgeZ,
              ry: d.ry + jitter * 0.5,
              sx: cell * 0.92,
              sy: 0.24,
              sz: 0.26,
            });
          } else {
            // Natural lakeside granite boulders (湖石自然驳岸)
            for (let k = -1; k <= 1; k += 2) {
              const offset = k * cell * 0.25;
              const bx = edgeX + (d.dc === 0 ? offset : 0);
              const bz = edgeZ + (d.dr === 0 ? offset : 0);
              const s = 0.72 + hash2(r + k, c - k) * 0.46;
              boulders.push({
                x: bx,
                y: -0.04 + (s - 0.8) * 0.06,
                z: bz,
                ry: hash2(bx, bz) * Math.PI * 2,
                sx: 0.34 * s,
                sy: 0.24 * s,
                sz: 0.28 * s,
              });
            }
          }
        }
      }
    }

    const dummy = new THREE.Object3D();

    if (blocks.length > 0) {
      const slabGeo = new THREE.BoxGeometry(1, 1, 1);
      const slabMat = new THREE.MeshStandardMaterial({
        color: hasSnow ? 0xbcc4ca : 0x767d80,
        roughness: 0.76,
        metalness: 0.04,
      });
      const inst = new THREE.InstancedMesh(slabGeo, slabMat, blocks.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      blocks.forEach((b, i) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, b.ry, 0);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.shorelineGroup.add(inst);
    }

    if (boulders.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(1, 1);
      const rockMat = new THREE.MeshStandardMaterial({
        color: hasSnow ? 0xaab4bc : 0x69706e,
        roughness: 0.84,
        metalness: 0.02,
      });
      const inst = new THREE.InstancedMesh(rockGeo, rockMat, boulders.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      boulders.forEach((b, i) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0.08, b.ry, 0.05);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.shorelineGroup.add(inst);
    }
  }

  // ==========================================================================
  // Multi-Layered Misty Ink-Wash Distant Hills (远山借景)
  // ==========================================================================

  private buildRidgeRingGeometry(
    radius: number,
    baseHeight: number,
    amp1: number,
    amp2: number,
    phase: number,
    segments = 128,
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const baseCol = new THREE.Color(0x9cb0b3);
    const peakCol = new THREE.Color(0x5f747c);

    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      const x = Math.cos(t) * radius;
      const z = Math.sin(t) * radius;

      // Smooth undulating Jiangnan ridge silhouette
      const hWave =
        Math.sin(t * 3 + phase) * amp1 +
        Math.sin(t * 7 + phase * 1.7) * amp2 +
        Math.cos(t * 11 - phase * 0.9) * (amp2 * 0.45);
      const peakY = Math.max(2.0, baseHeight + hWave);
      const heightRatio = Math.min(1, peakY / (baseHeight + amp1 + amp2));

      // Bottom vertex anchored below ground horizon
      positions.push(x * 1.04, -1.6, z * 1.04);
      colors.push(baseCol.r, baseCol.g, baseCol.b);

      // Top ridge crest vertex
      positions.push(x, peakY - 1.2, z);
      const crest = baseCol.clone().lerp(peakCol, heightRatio);
      colors.push(crest.r, crest.g, crest.b);
    }

    for (let i = 0; i < segments; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildDistantJiangnanHills(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'distant_jiangnan_hills';
    this.distantHillMats = [];

    // Outer ground apron extending smoothly into Jiangnan fog
    const outerMat = new THREE.MeshStandardMaterial({
      color: 0x9aa498,
      roughness: 1.0,
      metalness: 0.0,
    });
    this.outerGroundMat = outerMat;
    const outerGround = new THREE.Mesh(new THREE.CircleGeometry(220, 64), outerMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.82;
    outerGround.name = 'outer_ground';
    group.add(outerGround);

    // Three concentric ink-wash Suzhou mountain ridge rings (灵岩 / 天平 / 虎丘远黛)
    const layers = [
      { radius: 74, baseH: 7.5, amp1: 3.4, amp2: 1.8, phase: 0.3, color: 0x8ea3a6, opacity: 0.94 },
      { radius: 108, baseH: 13.5, amp1: 5.2, amp2: 2.6, phase: 1.7, color: 0xa4b7ba, opacity: 0.88 },
      { radius: 148, baseH: 20.5, amp1: 7.5, amp2: 3.4, phase: 3.1, color: 0xbacacc, opacity: 0.8 },
    ];

    for (const l of layers) {
      const geo = this.buildRidgeRingGeometry(l.radius, l.baseH, l.amp1, l.amp2, l.phase);
      const mat = new THREE.MeshStandardMaterial({
        color: l.color,
        vertexColors: true,
        roughness: 1.0,
        metalness: 0.0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: l.opacity,
      });
      this.distantHillMats.push(mat);
      const ridge = new THREE.Mesh(geo, mat);
      group.add(ridge);
    }

    return group;
  }

  private updateDistantHillsAtmosphere() {
    const { timeOfDay, season, weather } = this.atmosphere;
    const hasSnow = weather === 'snow';

    let groundHex = 0x949e8f;
    let ringHexes = [0x82989c, 0x9ab0b4, 0xb6c7ca];

    if (season === 'autumn') {
      groundHex = 0x9b947c;
      ringHexes = [0x8d958c, 0xa3aba3, 0xbac1bb];
    }

    if (hasSnow) {
      groundHex = 0xdbe3ea;
      ringHexes = [0xc2d0da, 0xd4dfe8, 0xe4ecf2];
    } else if (weather === 'mist') {
      groundHex = 0xa9b6b8;
      ringHexes = [0xa8b8bc, 0xbdcbce, 0xd2dcde];
    } else if (weather === 'rain') {
      groundHex = 0x738082;
      ringHexes = [0x6e8086, 0x84969c, 0x9baab0];
    }

    if (timeOfDay === 'sunset') {
      groundHex = hasSnow ? 0xcfc1c2 : 0x88766d;
      ringHexes = hasSnow
        ? [0xc4b8c2, 0xd4c6cd, 0xe2d4d6]
        : [0x8f7e86, 0xa89496, 0xc3aba5];
    } else if (timeOfDay === 'night') {
      groundHex = 0x16202a;
      ringHexes = [0x1c2a3a, 0x223346, 0x2a3e54];
    } else if (timeOfDay === 'morning') {
      ringHexes = hasSnow
        ? [0xc6d4de, 0xd6e2ea, 0xe4edf2]
        : [0x8ba3a6, 0xa5babc, 0xc2d3d4];
    }

    this.outerGroundMat?.color.setHex(groundHex);
    this.distantHillMats.forEach((mat, idx) => {
      mat.color.setHex(ringHexes[idx] ?? ringHexes[0]);
    });
  }

  // ==========================================================================
  // Procedural IBL & Atmosphere: TimeOfDay + Season + Weather
  // ==========================================================================

  private updateEnvironmentIBL(envIntensity: number) {
    if (this.contextLost || !this.pmremGenerator) return;
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(12, 20, 14);
    const envMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: ENV_IBL_FRAGMENT_SHADER,
      uniforms: {
        uZenithColor: { value: this.skyUniforms.uZenithColor.value },
        uHorizonColor: { value: this.skyUniforms.uHorizonColor.value },
        uGroundColor: { value: this.skyUniforms.uGroundColor.value },
        uSunDir: { value: this.skyUniforms.uSunDir.value },
        uSunGlowColor: { value: this.skyUniforms.uSunGlowColor.value },
        uSunGlowStrength: { value: this.skyUniforms.uSunGlowStrength.value },
        uMistFactor: { value: this.skyUniforms.uMistFactor.value },
      },
      side: THREE.BackSide,
    });
    const envMesh = new THREE.Mesh(envGeo, envMat);
    envScene.add(envMesh);

    const nextTarget = this.pmremGenerator.fromScene(envScene, 0.04);

    // Immediately dispose temporary env-scene geometry & material
    envGeo.dispose();
    envMat.dispose();

    // Dispose previous envTarget before replacing
    if (this.envTarget) {
      this.envTarget.dispose();
    }
    this.envTarget = nextTarget;
    this.scene.environment = nextTarget.texture;
    this.scene.environmentIntensity = envIntensity;
  }

  private applyAtmosphereVisuals() {
    const { timeOfDay, season, weather } = this.atmosphere;
    const hasSnow = weather === 'snow';
    const isRain = weather === 'rain';
    const isMist = weather === 'mist';

    let zenithHex = 0x7ba8c7;
    let horizonHex = 0xdbe8ec;
    let groundHex = 0x828c7d;
    let fogDensity = 0.0075;
    let sunHex = 0xfff5e0;
    let sunGlowHex = 0xfff2cf;
    let sunGlowStrength = 0.55;
    let sunIntensity = 1.55;
    let sunPos: [number, number, number] = [26, 36, 20];
    let hemiSky = 0xeaf4f7;
    let hemiGround = 0x7a7666;
    let hemiInt = 0.82;
    let nightLightInt = 0;
    let exposure = 1.08;
    let envIntensity = 0.72;
    let mistFactor = 0.22;

    if (timeOfDay === 'morning') {
      zenithHex = 0x8ab4c4;
      horizonHex = 0xd8e8e6;
      groundHex = 0x7c8678;
      fogDensity = 0.011;
      sunHex = 0xffe4b8;
      sunGlowHex = 0xffe6ba;
      sunGlowStrength = 0.75;
      sunIntensity = 1.35;
      sunPos = [34, 18, 16];
      hemiSky = 0xdcf0ee;
      hemiGround = 0x767f73;
      hemiInt = 0.86;
      exposure = 1.04;
      envIntensity = 0.75;
      mistFactor = 0.36;
    } else if (timeOfDay === 'sunset') {
      zenithHex = 0x5d6d8c;
      horizonHex = 0xdfb194;
      groundHex = 0x5c4c47;
      fogDensity = 0.01;
      sunHex = 0xff9d60;
      sunGlowHex = 0xffa468;
      sunGlowStrength = 1.05;
      sunIntensity = 1.5;
      sunPos = [-36, 14, 18];
      hemiSky = 0xf2c2a2;
      hemiGround = 0x5c4b47;
      hemiInt = 0.72;
      nightLightInt = 3.2;
      exposure = 1.02;
      envIntensity = 0.68;
      mistFactor = 0.3;
    } else if (timeOfDay === 'night') {
      zenithHex = 0x0a111f;
      horizonHex = 0x162338;
      groundHex = 0x0c1118;
      fogDensity = 0.011;
      sunHex = 0x8eb2dc;
      sunGlowHex = 0x9cc0ec;
      sunGlowStrength = 0.4;
      sunIntensity = 0.54;
      sunPos = [-22, 32, -18];
      hemiSky = 0x263856;
      hemiGround = 0x151921;
      hemiInt = 0.42;
      nightLightInt = 11.5;
      exposure = 1.15;
      envIntensity = 0.38;
      mistFactor = 0.28;
    }

    if (isRain) {
      zenithHex = timeOfDay === 'night' ? 0x0a101b : 0x73828b;
      horizonHex = timeOfDay === 'night' ? 0x111c2b : 0x9aa9b2;
      fogDensity += 0.0045;
      sunIntensity *= 0.62;
      sunGlowStrength *= 0.2;
      envIntensity *= 0.65;
      mistFactor = 0.52;
    } else if (isMist) {
      zenithHex = timeOfDay === 'night' ? 0x121d2b : timeOfDay === 'sunset' ? 0x9aa3ab : 0xb3c4ca;
      horizonHex = timeOfDay === 'night' ? 0x1e2c3b : timeOfDay === 'sunset' ? 0xd2c0b6 : 0xd6e1e2;
      fogDensity += 0.014;
      sunIntensity *= 0.74;
      sunGlowStrength *= 0.45;
      envIntensity *= 0.8;
      mistFactor = 0.78;
    } else if (hasSnow && timeOfDay !== 'night') {
      zenithHex = timeOfDay === 'sunset' ? 0x898a9e : 0xa5b9c9;
      horizonHex = timeOfDay === 'sunset' ? 0xd9c2b8 : 0xdce4ea;
      groundHex = 0xc5ced6;
      fogDensity += 0.0025;
      sunGlowStrength *= 0.6;
      envIntensity *= 0.92;
      mistFactor = 0.34;
    }

    this.baseFogDensity = fogDensity;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(horizonHex, this.getEffectiveFogDensity());

    this.skyUniforms.uZenithColor.value.setHex(zenithHex);
    this.skyUniforms.uHorizonColor.value.setHex(horizonHex);
    this.skyUniforms.uGroundColor.value.setHex(groundHex);
    this.skyUniforms.uSunDir.value.set(...sunPos).normalize();
    this.skyUniforms.uSunGlowColor.value.setHex(sunGlowHex);
    this.skyUniforms.uSunGlowStrength.value = sunGlowStrength;
    this.skyUniforms.uMistFactor.value = mistFactor;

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

    // Update procedural IBL & distant mountain tints
    this.updateEnvironmentIBL(envIntensity);
    this.updateDistantHillsAtmosphere();

    // Update water shader palette
    this.waterUniforms.uSkyColor.value.setHex(horizonHex);
    this.waterUniforms.uSunColor.value.setHex(sunHex);
    this.waterUniforms.uRain.value = isRain ? 1.0 : 0.0;
    if (timeOfDay === 'night') {
      this.waterUniforms.uDeepColor.value.setHex(0x0d1e2b);
      this.waterUniforms.uShallowColor.value.setHex(0x1b3747);
    } else if (season === 'autumn') {
      this.waterUniforms.uDeepColor.value.setHex(0x2b4e50);
      this.waterUniforms.uShallowColor.value.setHex(0x4c736d);
    } else if (hasSnow) {
      this.waterUniforms.uDeepColor.value.setHex(0x2a4552);
      this.waterUniforms.uShallowColor.value.setHex(0x526e7a);
    } else {
      this.waterUniforms.uDeepColor.value.setHex(0x245558);
      this.waterUniforms.uShallowColor.value.setHex(0x49827e);
    }

    // Toggle weather particles & drifting mist wisps
    if (this.rainLines) this.rainLines.visible = isRain;
    if (this.snowPoints) this.snowPoints.visible = hasSnow;
    this.mistGroup.visible = isMist;
    for (const w of this.mistWisps) {
      w.sprite.material.color.setHex(timeOfDay === 'night' ? 0x627488 : 0xeef4f5);
    }
    this.syncSeasonalParticles(false);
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

  private createSeasonalParticleTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.translate(24, 24);
      ctx.rotate(-0.35);
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 19);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.78)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  private initSeasonalParticles() {
    const count = 180;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const rx = hash2(i, 13.7) - 0.5;
      const ry = hash2(i, 29.1);
      const rz = hash2(i, 47.3) - 0.5;
      positions[i * 3] = rx * 42;
      positions[i * 3 + 1] = 0.4 + ry * 11.5;
      positions[i * 3 + 2] = rz * 42;

      colors[i * 3] = 1;
      colors[i * 3 + 1] = 1;
      colors[i * 3 + 2] = 1;

      this.seasonalPhases[i] = hash2(i, 71.9) * Math.PI * 2;
      this.seasonalSpeeds[i] = 0.72 + hash2(i, 93.3) * 0.68;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 75);

    const mat = new THREE.PointsMaterial({
      map: this.seasonalTex,
      size: 0.3,
      vertexColors: true,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    this.seasonalParticles = new THREE.Points(geo, mat);
    this.seasonalParticles.name = 'seasonal_floating_particles';
    this.seasonalParticles.visible = false;
    this.seasonalParticles.frustumCulled = false;
    this.scene.add(this.seasonalParticles);
  }

  private syncSeasonalParticles(reseedPositions: boolean) {
    if (!this.seasonalParticles) return;

    const dec = this.deconstruct;
    const deconstructHidden =
      dec.enabled && (dec.layerExplosion > 0.05 || !dec.visibleLayers.flora);

    const { season, timeOfDay, weather } = this.atmosphere;
    let nextMode: 'none' | 'spring' | 'autumn' | 'firefly' = 'none';
    if (!deconstructHidden) {
      if (season === 'spring' && weather !== 'snow') {
        nextMode = 'spring';
      } else if (season === 'autumn' && weather !== 'snow') {
        nextMode = 'autumn';
      } else if (season === 'summer' && timeOfDay === 'night' && weather === 'clear') {
        nextMode = 'firefly';
      }
    }

    if (nextMode === 'none') {
      this.seasonalParticles.visible = false;
      this.seasonalMode = 'none';
      return;
    }

    const modeChanged = this.seasonalMode !== nextMode;
    this.seasonalMode = nextMode;
    this.seasonalParticles.visible = true;

    const geo = this.seasonalParticles.geometry;
    const mat = this.seasonalParticles.material as THREE.PointsMaterial;

    if (modeChanged || reseedPositions) {
      const half = this.blueprint
        ? Math.max(10, (this.blueprint.gridSize * this.blueprint.cellSize) * 0.48)
        : 21;
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const posArr = posAttr.array as Float32Array;
      const count = this.seasonalPhases.length;

      for (let i = 0; i < count; i++) {
        const idx3 = i * 3;
        if (reseedPositions || Math.abs(posArr[idx3]) > half || Math.abs(posArr[idx3 + 2]) > half) {
          posArr[idx3] = (hash2(i, 13.7) - 0.5) * 2 * half;
          posArr[idx3 + 2] = (hash2(i, 47.3) - 0.5) * 2 * half;
        }
        if (modeChanged || reseedPositions) {
          const ry = hash2(i, 29.1);
          posArr[idx3 + 1] =
            nextMode === 'firefly' ? 0.35 + ry * 2.55 : 0.4 + ry * 11.6;
        }
      }
      posAttr.needsUpdate = true;
    }

    if (modeChanged) {
      const colAttr = geo.attributes.color as THREE.BufferAttribute;
      const colArr = colAttr.array as Float32Array;
      const palette =
        nextMode === 'spring'
          ? [0xf6c5cf, 0xfae6eb, 0xf2aebc]
          : nextMode === 'autumn'
            ? [0xb83828, 0xd67c2e, 0xe3b838]
            : [0xf7da72, 0xfae48e, 0xf2c94c];

      for (let i = 0; i < this.seasonalPhases.length; i++) {
        this.seasonalColorScratch.setHex(palette[i % palette.length]);
        const idx3 = i * 3;
        colArr[idx3] = this.seasonalColorScratch.r;
        colArr[idx3 + 1] = this.seasonalColorScratch.g;
        colArr[idx3 + 2] = this.seasonalColorScratch.b;
      }
      colAttr.needsUpdate = true;

      if (nextMode === 'spring') {
        mat.size = 0.28;
        mat.opacity = 0.84;
      } else if (nextMode === 'autumn') {
        mat.size = 0.36;
        mat.opacity = 0.9;
      } else {
        mat.size = 0.26;
        mat.opacity = 0.88;
      }
    }
  }

  private createMistTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      g.addColorStop(0, 'rgba(245, 250, 252, 0.34)');
      g.addColorStop(0.45, 'rgba(232, 240, 244, 0.16)');
      g.addColorStop(1, 'rgba(232, 240, 244, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  private initMistWisps() {
    this.clearOverlayGroup(this.mistGroup);
    this.mistWisps = [];
    const count = 22;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.mistTex,
        transparent: true,
        opacity: 0.42 + (i % 3) * 0.1,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      const bx = (hash2(i, 11) - 0.5) * 42;
      const by = 0.55 + (i % 4) * 0.45;
      const bz = (hash2(19, i) - 0.5) * 42;
      const wScale = 11 + (i % 5) * 3.2;
      sp.scale.set(wScale * 1.45, wScale * 0.42, 1);
      sp.position.set(bx, by, bz);
      this.mistGroup.add(sp);
      this.mistWisps.push({
        sprite: sp,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        speedX: 0.32 + (i % 4) * 0.14,
        phase: i * 0.7,
      });
    }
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

    if (this.mistGroup.visible) {
      for (const w of this.mistWisps) {
        const drift = ((this.elapsedTotal * w.speedX + w.phase * 3.0) % 48) - 24;
        w.sprite.position.x = w.baseX * 0.4 + drift;
        w.sprite.position.y = w.baseY + Math.sin(this.elapsedTotal * 0.45 + w.phase) * 0.18;
        w.sprite.position.z = w.baseZ + Math.cos(this.elapsedTotal * 0.32 + w.phase) * 1.4;
      }
    }

    if (this.seasonalParticles?.visible && this.seasonalMode !== 'none') {
      const attr = this.seasonalParticles.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const half = this.blueprint
        ? Math.max(10, (this.blueprint.gridSize * this.blueprint.cellSize) * 0.48)
        : 21;
      const t = this.elapsedTotal;
      const count = this.seasonalPhases.length;

      if (this.seasonalMode === 'spring') {
        for (let i = 0; i < count; i++) {
          const idx = i * 3;
          const phase = this.seasonalPhases[i];
          const spd = this.seasonalSpeeds[i];
          arr[idx] += (0.42 + Math.sin(t * 1.1 + phase) * 0.36) * dt;
          arr[idx + 1] -= 0.72 * spd * dt;
          arr[idx + 2] += Math.cos(t * 0.85 + phase) * 0.28 * dt;

          if (arr[idx + 1] < 0.08) {
            arr[idx + 1] = 10.5 + (phase % 2.5);
            arr[idx] = (hash2(i + Math.floor(t), 3.1) - 0.5) * 2 * half;
            arr[idx + 2] = (hash2(i + Math.floor(t), 7.7) - 0.5) * 2 * half;
          } else {
            if (arr[idx] > half) arr[idx] -= half * 2;
            else if (arr[idx] < -half) arr[idx] += half * 2;
            if (arr[idx + 2] > half) arr[idx + 2] -= half * 2;
            else if (arr[idx + 2] < -half) arr[idx + 2] += half * 2;
          }
        }
      } else if (this.seasonalMode === 'autumn') {
        for (let i = 0; i < count; i++) {
          const idx = i * 3;
          const phase = this.seasonalPhases[i];
          const spd = this.seasonalSpeeds[i];
          arr[idx] += Math.sin(t * 1.65 + phase) * 0.88 * dt;
          arr[idx + 1] -= 1.05 * spd * dt;
          arr[idx + 2] += Math.cos(t * 1.35 + phase * 1.3) * 0.62 * dt;

          if (arr[idx + 1] < 0.08) {
            arr[idx + 1] = 10.8 + (phase % 2.4);
            arr[idx] = (hash2(i + Math.floor(t), 5.3) - 0.5) * 2 * half;
            arr[idx + 2] = (hash2(i + Math.floor(t), 9.1) - 0.5) * 2 * half;
          } else {
            if (arr[idx] > half) arr[idx] -= half * 2;
            else if (arr[idx] < -half) arr[idx] += half * 2;
            if (arr[idx + 2] > half) arr[idx + 2] -= half * 2;
            else if (arr[idx + 2] < -half) arr[idx + 2] += half * 2;
          }
        }
      } else if (this.seasonalMode === 'firefly') {
        for (let i = 0; i < count; i++) {
          const idx = i * 3;
          const phase = this.seasonalPhases[i];
          const spd = this.seasonalSpeeds[i];
          arr[idx] += Math.sin(t * 0.85 * spd + phase) * 0.42 * dt;
          arr[idx + 1] += Math.sin(t * 1.45 * spd + phase * 1.7) * 0.24 * dt;
          arr[idx + 2] += Math.cos(t * 0.78 * spd + phase * 0.9) * 0.42 * dt;

          if (arr[idx + 1] < 0.3) arr[idx + 1] = 0.3;
          else if (arr[idx + 1] > 3.1) arr[idx + 1] = 3.1;
          if (arr[idx] > half) arr[idx] -= half * 2;
          else if (arr[idx] < -half) arr[idx] += half * 2;
          if (arr[idx + 2] > half) arr[idx + 2] -= half * 2;
          else if (arr[idx + 2] < -half) arr[idx + 2] += half * 2;
        }
        const mat = this.seasonalParticles.material as THREE.PointsMaterial;
        mat.opacity = 0.65 + Math.sin(t * 2.6) * 0.23;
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
          const baseOpacity =
            typeof m.userData.baseOpacity === 'number' ? m.userData.baseOpacity : 1;
          const effectiveOpacity = baseOpacity * opacity;
          if (m.alphaTest > 0) {
            m.opacity = effectiveOpacity;
            continue;
          }
          const needsTrans = Boolean(m.userData.alwaysTransparent) || effectiveOpacity < 0.99;
          if (m.transparent !== needsTrans) {
            m.transparent = needsTrans;
            m.needsUpdate = true;
          }
          m.opacity = effectiveOpacity;
        }
      });
    }

    const activeSelectedId = this.getActiveSelectedElementId();

    for (const [id, entry] of this.elementEntries.entries()) {
      entry.group.visible = !hiddenSet.has(id);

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
    this.syncSeasonalParticles(false);
  }

  private animateDeconstructLerp(dt: number) {
    const dec = this.deconstruct;
    const active = dec.enabled;
    const exp = active ? dec.layerExplosion : 0;
    const factor = 1 - Math.exp(-8.5 * dt);

    let maxVisibleLayerY = 0;
    LAYER_ORDER.forEach((layer, idx) => {
      const targetY = idx * LAYER_EXPLODE_STEP * exp;
      this.layerCurrentY[layer] += (targetY - this.layerCurrentY[layer]) * factor;
      this.layerGroups[layer].position.y = this.layerCurrentY[layer];
      if (!active || dec.visibleLayers[layer]) {
        maxVisibleLayerY = Math.max(maxVisibleLayerY, this.layerCurrentY[layer]);
      }
    });

    const targetDatumFade = active && exp > 0.04 ? Math.min(1, (exp - 0.04) / 0.16) : 0;
    this.datumFadeCurrent += (targetDatumFade - this.datumFadeCurrent) * factor;
    this.updateExplodedDatumVisuals(maxVisibleLayerY);

    if (!this.camAnim.active && (this.cameraMode === 'isometric' || this.cameraMode === 'orbit')) {
      const desiredCamExp = active ? dec.layerExplosion : 0;
      const deltaExp = (desiredCamExp - this.appliedCamStackExp) * factor;
      if (Math.abs(deltaExp) > 1e-5) {
        const half = this.blueprint ? (this.blueprint.gridSize * this.blueprint.cellSize) / 2 : 18;
        const yShift = deltaExp * 10.5;
        this.controls.target.y += yShift;
        this.camera.position.y += yShift;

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

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(rx, rz) * 0.95, Math.max(rx, rz) * 1.06, 40),
      goldMat,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    this.selectionGroup.add(ring);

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
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    while (group.children.length) {
      const ch = group.children[0];
      group.remove(ch);
      ch.traverse((obj) => {
        if ((obj as THREE.Sprite).isSprite) {
          const sp = obj as THREE.Sprite;
          sp.material.map?.dispose();
          if (!disposedMats.has(sp.material)) {
            disposedMats.add(sp.material);
            sp.material.dispose();
          }
        } else if ((obj as THREE.Line).isLine) {
          const ln = obj as THREE.Line;
          if (ln.geometry && !disposedGeos.has(ln.geometry)) {
            disposedGeos.add(ln.geometry);
            ln.geometry.dispose();
          }
          const mats = Array.isArray(ln.material) ? ln.material : [ln.material];
          mats.forEach((m) => {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          });
        } else if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if ((obj as THREE.InstancedMesh).isInstancedMesh) {
            (obj as THREE.InstancedMesh).dispose();
          }
          if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
            disposedGeos.add(mesh.geometry);
            mesh.geometry.dispose();
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          });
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

      const { sprite, mat: badgeMat } = this.createDatumBadgeSprite(meta.label, meta.css);
      sprite.position.set(-half - 3.6, 0.25, half + 0.8);
      group.add(sprite);

      this.layerGroups[layer].add(group);
      this.layerDatums[layer] = { group, outlineMat, planeMat, badgeMat };
    }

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
  // All 6 Camera Modes & First-Person Collision Detection
  // ==========================================================================

  private isElementActiveInScene(entry: ElementEntry): boolean {
    if (!entry.group.visible) return false;
    if (this.deconstruct.enabled) {
      if (!this.deconstruct.visibleLayers[entry.element.layer]) return false;
      if (this.deconstruct.hiddenElementIds.includes(entry.element.id)) return false;
    }
    return true;
  }

  private isPointInOrientedElement(
    px: number,
    pz: number,
    el: GardenElement,
    hx: number,
    hz: number,
    padding: number,
  ): boolean {
    const dx = px - el.x;
    const dz = pz - el.z;
    const rad = ((el.rotation || 0) * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    // Rotate world offset into element's local frame
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const sc = el.scale || 1;
    return Math.abs(lx) <= hx * sc + padding && Math.abs(lz) <= hz * sc + padding;
  }

  private isOnWaterWalkway(x: number, z: number): boolean {
    const padding = 0.35;
    for (const entry of this.elementEntries.values()) {
      if (!this.isElementActiveInScene(entry)) continue;
      const el = entry.element;
      if (!WATER_WALKWAY_KINDS.has(el.kind)) continue;

      if (el.kind === 'corridor_corner') {
        const dx = x - el.x;
        const dz = z - el.z;
        const rad = ((el.rotation || 0) * Math.PI) / 180;
        const c = Math.cos(rad);
        const s = Math.sin(rad);
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        const sc = el.scale || 1;
        const inArmX =
          lx >= -0.98 * sc - padding &&
          lx <= 2.85 * sc + padding &&
          Math.abs(lz) <= 0.98 * sc + padding;
        const inArmZ =
          Math.abs(lx) <= 0.98 * sc + padding &&
          lz >= -0.98 * sc - padding &&
          lz <= 2.85 * sc + padding;
        if (inArmX || inArmZ) return true;
        continue;
      }

      let hx = 1.65;
      let hz = 1.65;
      if (el.kind === 'bridge_zigzag') {
        hx = 3.1;
        hz = 1.65;
      } else if (el.kind === 'bridge_arch') {
        hx = 2.8;
        hz = 1.1;
      } else if (el.kind === 'corridor_water') {
        hx = 3.1;
        hz = 1.05;
      } else if (el.kind === 'corridor_straight') {
        hx = 2.4;
        hz = 1.05;
      } else if (el.kind === 'waterside_lounge') {
        hx = 2.55;
        hz = 1.95;
      } else if (el.kind === 'stepping_stones') {
        hx = 2.6;
        hz = 1.1;
      }
      if (this.isPointInOrientedElement(x, z, el, hx, hz, padding)) {
        return true;
      }
    }
    return false;
  }

  private isNearPassableGate(x: number, z: number): boolean {
    for (const entry of this.elementEntries.values()) {
      if (!this.isElementActiveInScene(entry)) continue;
      const el = entry.element;
      if (el.kind !== 'gate_moon' && el.kind !== 'gate_begonia') continue;
      const sc = el.scale || 1;
      const dx = x - el.x;
      const dz = z - el.z;
      if (dx * dx + dz * dz <= (1.2 * sc) * (1.2 * sc)) {
        return true;
      }
    }
    return false;
  }

  private isWalkablePosition(x: number, z: number): boolean {
    const bp = this.blueprint;
    if (!bp) return true;
    const maxBound = (bp.gridSize * bp.cellSize) / 2 + 2.2;
    if (Math.abs(x) > maxBound || Math.abs(z) > maxBound) return false;

    const playerRadius = 0.36;

    // 1. Water check (allow crossing only when standing on a bridge, water corridor, lounge, or stepping stones)
    const { row, col } = worldToGrid(x, z, bp.gridSize, bp.cellSize);
    const cell = bp.terrain[row]?.[col];
    if (cell === 'water' && !this.isOnWaterWalkway(x, z)) {
      return false;
    }

    const nearGate = this.isNearPassableGate(x, z);

    // 2. Solid building / wall / rockery / trunk collision
    for (const entry of this.elementEntries.values()) {
      if (!this.isElementActiveInScene(entry)) continue;
      const el = entry.element;
      if (PASSABLE_KINDS.has(el.kind)) continue;

      const boxExt = SOLID_BOX_EXTENTS[el.kind];
      if (boxExt) {
        if ((el.kind === 'wall_white' || el.kind === 'wall_lattice') && nearGate) {
          continue;
        }
        if (this.isPointInOrientedElement(x, z, el, boxExt[0], boxExt[1], playerRadius)) {
          return false;
        }
        continue;
      }

      const rad = SOLID_RADIUS[el.kind];
      if (rad !== undefined) {
        const effRad = rad * (el.scale || 1) + playerRadius;
        const dx = x - el.x;
        const dz = z - el.z;
        if (dx * dx + dz * dz <= effRad * effRad) {
          return false;
        }
      }
    }

    return true;
  }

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

    const exp = this.deconstruct.enabled ? this.deconstruct.layerExplosion : 0;
    const orbitTargetY = 1.2 + exp * 10.5;
    const orbitScale = 1 + exp * 0.45;
    this.appliedCamStackExp = exp;
    this.animateCameraTo(
      new THREE.Vector3(
        -half * 0.95 * orbitScale,
        orbitTargetY + half * 0.68 * orbitScale,
        half * 1.12 * orbitScale,
      ),
      new THREE.Vector3(0, orbitTargetY, 0),
      46,
      dur,
    );
  }

  private tryMoveFirstPerson(dx: number, dz: number): boolean {
    const curX = this.camera.position.x;
    const curZ = this.camera.position.z;

    if (this.isWalkablePosition(curX + dx, curZ + dz)) {
      this.camera.position.x = curX + dx;
      this.camera.position.z = curZ + dz;
      return true;
    }
    // Axis-separated sliding along walls & shorelines
    let moved = false;
    if (Math.abs(dx) > 1e-4 && this.isWalkablePosition(curX + dx, curZ)) {
      this.camera.position.x = curX + dx;
      moved = true;
    }
    if (Math.abs(dz) > 1e-4 && this.isWalkablePosition(this.camera.position.x, curZ + dz)) {
      this.camera.position.z = curZ + dz;
      moved = true;
    }
    return moved;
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
      moving = this.tryMoveFirstPerson(move.x, move.z);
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
        moving = this.tryMoveFirstPerson(toDest.x, toDest.z);
        if (!moving) {
          this.fpTargetPos = null;
        }
      }
    }

    const maxBound = this.blueprint ? (this.blueprint.gridSize * this.blueprint.cellSize) / 2 + 2.2 : 22;
    this.camera.position.x = Math.max(-maxBound, Math.min(maxBound, this.camera.position.x));
    this.camera.position.z = Math.max(-maxBound, Math.min(maxBound, this.camera.position.z));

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
      visualVariant: cat.visualVariant,
    };
    const g = buildGardenElementMesh(dummyEl);
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x4d9e77,
      emissive: 0x1d4d38,
      transparent: true,
      opacity: 0.55,
      roughness: 0.6,
    });
    const disposedOldMats = new Set<THREE.Material>();
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        const oldMats = Array.isArray(m.material) ? m.material : [m.material];
        for (const old of oldMats) {
          if (old && !disposedOldMats.has(old)) {
            disposedOldMats.add(old);
            old.dispose();
          }
        }
        m.castShadow = false;
        m.receiveShadow = false;
        m.material = ghostMat;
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
  // DOM & WebGL Context Event Listeners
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
          const entry = this.elementEntries.get(hitId);
          if (entry) {
            this.isDraggingElement = true;
            this.draggingElementId = hitId;
            this.dragOriginPos = {
              x: entry.element.x,
              z: entry.element.z,
              y: entry.element.yOffset ?? 0,
            };
            this.controls.enabled = false;
          }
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

    if (this.isDraggingElement && this.draggingElementId && pt) {
      const snapped = this.snapPosition(pt);
      const entry = this.elementEntries.get(this.draggingElementId);
      if (entry) {
        const previewY = this.getTerrainHeightAt(snapped.x, snapped.z);
        entry.group.position.set(snapped.x, previewY, snapped.z);
        entry.element.x = snapped.x;
        entry.element.z = snapped.z;
        this.selectionGroup.position.set(
          snapped.x,
          previewY + this.layerCurrentY[entry.element.layer],
          snapped.z,
        );
      }
      return;
    }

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
      const entry = this.elementEntries.get(this.draggingElementId);
      const pt = this.raycastGround();
      if (pt && movedDist > 4) {
        const snapped = this.snapPosition(pt);
        this.callbacks.onMoveElement?.(this.draggingElementId, snapped.x, snapped.z);
      } else if (entry && this.dragOriginPos) {
        // Restore pre-drag transform when drag was canceled or below threshold
        entry.element.x = this.dragOriginPos.x;
        entry.element.z = this.dragOriginPos.z;
        entry.group.position.set(this.dragOriginPos.x, this.dragOriginPos.y, this.dragOriginPos.z);
        this.selectionGroup.position.set(
          this.dragOriginPos.x,
          this.dragOriginPos.y + this.layerCurrentY[entry.element.layer],
          this.dragOriginPos.z,
        );
      }
      this.isDraggingElement = false;
      this.draggingElementId = null;
      this.dragOriginPos = null;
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
        const pt = this.raycastGround();
        if (pt && this.isWalkablePosition(pt.x, pt.z)) {
          this.fpTargetPos = pt.clone();
        }
      }
      return;
    }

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

  private cancelActiveInteractions() {
    this.keysDown.clear();
    this.isFpDragging = false;

    if (this.isDraggingElement && this.draggingElementId) {
      const entry = this.elementEntries.get(this.draggingElementId);
      if (entry && this.dragOriginPos) {
        entry.element.x = this.dragOriginPos.x;
        entry.element.z = this.dragOriginPos.z;
        entry.group.position.set(this.dragOriginPos.x, this.dragOriginPos.y, this.dragOriginPos.z);
        this.selectionGroup.position.set(
          this.dragOriginPos.x,
          this.dragOriginPos.y + this.layerCurrentY[entry.element.layer],
          this.dragOriginPos.z,
        );
      }
      this.isDraggingElement = false;
      this.draggingElementId = null;
      this.dragOriginPos = null;
      this.controls.enabled = this.cameraMode !== 'first_person';
    }

    if (this.isPaintingTerrain) {
      this.isPaintingTerrain = false;
      this.paintedCellsThisStroke.clear();
    }
  }

  private onWindowBlur = () => {
    this.cancelActiveInteractions();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.cancelActiveInteractions();

    // Clear GPU-only handles from the lost context without invoking .dispose() on dead GL handles
    this.scene.environment = null;
    this.envTarget = null;
    this.pmremGenerator = null;
    this.seasonalTex = null;
    if (this.seasonalParticles) {
      this.scene.remove(this.seasonalParticles);
      this.seasonalParticles = null;
    }
    this.waterUniforms.tReflect.value = null;
    this.waterUniforms.uHasReflection.value = 0.0;

    this.callbacks.onContextLost?.();
  };

  private onContextRestored = () => {
    if (this.disposed) return;
    this.contextLost = false;

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const rtW = Math.min(1024, Math.max(128, Math.floor(w * 0.5)));
    const rtH = Math.min(1024, Math.max(128, Math.floor(h * 0.5)));
    this.reflectorGeo = new THREE.PlaneGeometry(120, 120);
    this.reflector = this.createReflector(this.reflectorGeo, rtW, rtH);
    this.waterUniforms.tReflect.value = this.reflector.getRenderTarget().texture;

    if (this.terrainTexture) this.terrainTexture.needsUpdate = true;
    if (this.terrainBumpTex) this.terrainBumpTex.needsUpdate = true;
    if (this.terrainRoughnessTex) this.terrainRoughnessTex.needsUpdate = true;
    if (this.shoreDepthTex) this.shoreDepthTex.needsUpdate = true;
    this.snowTex.needsUpdate = true;
    this.mistTex.needsUpdate = true;

    this.seasonalTex = this.createSeasonalParticleTexture();
    this.seasonalMode = 'none';
    this.initSeasonalParticles();

    if (this.blueprint && !this.terrainMesh) {
      this.terrainSignature = `${this.blueprint.gridSize}_${this.blueprint.cellSize}_${this.blueprint.terrain.map((r) => r.join('')).join('|')}`;
      this.rebuildTerrain(this.blueprint);
    }

    this.applyAtmosphereVisuals();
    this.syncSeasonalParticles(true);
    this.callbacks.onContextRestored?.();
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  private unbindEvents() {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
  }

  private handleResize() {
    if (this.disposed || this.contextLost) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);

    const rtW = Math.min(1024, Math.max(128, Math.floor(w * 0.5)));
    const rtH = Math.min(1024, Math.max(128, Math.floor(h * 0.5)));
    this.reflector.getRenderTarget().setSize(rtW, rtH);
  }

  // ==========================================================================
  // Main 60FPS Render Loop (with Safe Offscreen Planar Water Reflection)
  // ==========================================================================

  private renderWaterReflectionPass() {
    const canReflect =
      !this.contextLost &&
      !this.isReflectionPass &&
      this.waterMesh !== null &&
      this.waterMesh.visible &&
      this.layerGroups.terrain.visible &&
      !(this.deconstruct.enabled && this.deconstruct.layerExplosion > 0.05) &&
      this.cameraMode !== 'plan' &&
      this.camera.position.y > -0.04;

    if (!canReflect || !this.waterMesh) {
      this.waterUniforms.uHasReflection.value = 0.0;
      return;
    }

    this.isReflectionPass = true;
    const prevWaterVis = this.waterMesh.visible;
    const prevBrushVis = this.brushRing.visible;
    const prevSelVis = this.selectionGroup.visible;
    const prevGridVis = this.gridHelper?.visible ?? false;
    const prevGhostVis = this.ghostGroup?.visible ?? false;

    try {
      // Hide water mesh (prevents WebGL RT read/write feedback loop!) and editor overlays
      this.waterMesh.visible = false;
      this.brushRing.visible = false;
      this.selectionGroup.visible = false;
      if (this.gridHelper) this.gridHelper.visible = false;
      if (this.ghostGroup) this.ghostGroup.visible = false;

      this.camera.updateMatrixWorld();
      this.reflector.updateMatrixWorld(true);
      this.reflector.forceUpdate = true;
      this.reflector.onBeforeRender(
        this.renderer,
        this.scene,
        this.camera,
        this.reflectorGeo,
        this.reflector.material as THREE.Material,
        this.layerGroups.terrain,
      );

      const refMat = this.reflector.material as THREE.ShaderMaterial;
      const texMat = refMat.uniforms['textureMatrix']?.value as THREE.Matrix4 | undefined;
      if (texMat) {
        this.reflectWorldMatrix.copy(texMat).multiply(this.reflectorInvWorld);
        this.waterUniforms.uReflectMatrix.value.copy(this.reflectWorldMatrix);
        this.waterUniforms.tReflect.value = this.reflector.getRenderTarget().texture;
        this.waterUniforms.uHasReflection.value = 1.0;
      } else {
        this.waterUniforms.uHasReflection.value = 0.0;
      }
    } finally {
      this.waterMesh.visible = prevWaterVis;
      this.brushRing.visible = prevBrushVis;
      this.selectionGroup.visible = prevSelVis;
      if (this.gridHelper) this.gridHelper.visible = prevGridVis;
      if (this.ghostGroup) this.ghostGroup.visible = prevGhostVis;
      this.isReflectionPass = false;
    }
  }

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

      // 2. Smooth Cubic Camera Fly-Through (with D2 lookAt fix in first_person!)
      if (this.camAnim.active) {
        this.camAnim.elapsed += dt;
        const rawT = Math.min(1, this.camAnim.elapsed / this.camAnim.duration);
        const ease = 1 - Math.pow(1 - rawT, 3);
        this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, ease);
        this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, ease);
        this.camera.fov = this.camAnim.fromFov + (this.camAnim.toFov - this.camAnim.fromFov) * ease;
        this.camera.updateProjectionMatrix();
        if (this.cameraMode === 'first_person') {
          this.camera.lookAt(this.controls.target);
        }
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

      // 5. Animate Koi fish swimming in lotus ponds + gentle flora wind sway
      const weather: Weather = this.atmosphere.weather;
      for (const entry of this.elementEntries.values()) {
        if (entry.element.layer === 'flora') {
          animateFloraWind(entry.group, this.elapsedTotal, weather);
        }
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

      // 7. Weather particles (Rain, Snow & Drifting Mist)
      this.animateWeather(dt);

      // 8. Offscreen planar water reflection pass + main render
      if (!this.contextLost) {
        this.renderWaterReflectionPass();
        this.renderer.render(this.scene, this.camera);
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
