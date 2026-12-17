import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  AtmosphereState,
  GardenElement,
  LatticePattern,
  RoofStyle,
  Season,
  TimberFinish,
  Weather,
} from '../types/blueprint';
import { ELEMENT_CATALOG_BY_KIND } from './elementCatalog';
import {
  acquireCoupletTexture,
  acquirePlaqueTexture,
  getBarkTextureSet,
  getLatticeTexture,
  getPlasterTextureSet,
  getQingStoneTextureSet,
  getTileTextureSet,
  getTimberTextureSet,
  releaseCoupletTexture,
  releasePlaqueTexture,
  type BarkVariant,
} from './proceduralTextures';
import { buildRealisticFloraGroup } from './realisticFlora';
import { buildVolumetricRockeryGroup } from './volumetricRockery';

export type StructuralPartName = 'roof' | 'timber' | 'lattice' | 'foundation';

const DEFAULT_ATMOSPHERE: AtmosphereState = {
  season: 'spring',
  timeOfDay: 'noon',
  weather: 'clear',
};

// ============================================================================
// Per-Element Scoped PBR Material Factories (Isolated Opacity & Wetness)
// ============================================================================

const TIMBER_HEX: Record<TimberFinish, number> = {
  chestnut: 0x5c3624,
  vermilion: 0xa33226,
  nanmu: 0x997047,
};

function markWettable<T extends THREE.MeshStandardMaterial>(
  mat: T,
  wetDarken = 0.16,
): T {
  mat.userData.wettable = true;
  mat.userData.baseRoughness = mat.roughness;
  mat.userData.baseColorHex = mat.color.getHex();
  mat.userData.wetDarken = wetDarken;
  return mat;
}

function createTimberMaterial(finish: TimberFinish = 'chestnut'): THREE.MeshStandardMaterial {
  const tex = getTimberTextureSet(finish);
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: tex.roughnessMap,
    color: 0xffffff,
    roughness: finish === 'vermilion' ? 0.48 : finish === 'chestnut' ? 0.54 : 0.62,
    metalness: 0.04,
  });
  return markWettable(mat, 0.14);
}

function createRoofTileMaterial(): THREE.MeshStandardMaterial {
  const tex = getTileTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: tex.roughnessMap,
    ...(tex.aoMap ? { aoMap: tex.aoMap, aoMapIntensity: 0.45 } : {}),
    color: 0xe6edf2,
    roughness: 0.78,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  return markWettable(mat, 0.2);
}

function createRidgeMaterial(): THREE.MeshStandardMaterial {
  const tex = getQingStoneTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0x2a333b,
    roughness: 0.68,
    metalness: 0.07,
  });
  return markWettable(mat, 0.18);
}

function createPlasterMaterial(): THREE.MeshStandardMaterial {
  const tex = getPlasterTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: tex.roughnessMap,
    ...(tex.aoMap ? { aoMap: tex.aoMap, aoMapIntensity: 0.22 } : {}),
    color: 0xf6f3ec,
    roughness: 0.86,
    metalness: 0.0,
  });
  return markWettable(mat, 0.06);
}

// ============================================================================
// Local Cached Suzhou Museum Flamed-Granite Ink-Wash & Black-Pebble Textures
// ============================================================================

interface LocalStoneTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

let cachedSuboInkGranite: LocalStoneTextures | null = null;
let cachedSuboBlackPebble: LocalStoneTextures | null = null;

function suboHash2(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function suboPeriodicNoise(u: number, v: number, freq: number, seed: number): number {
  const x = (((u % 1) + 1) % 1) * freq;
  const y = (((v % 1) + 1) % 1) * freq;
  const x0 = Math.floor(x) % freq;
  const y0 = Math.floor(y) % freq;
  const x1 = (x0 + 1) % freq;
  const y1 = (y0 + 1) % freq;
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = suboHash2(x0, y0, seed);
  const n10 = suboHash2(x1, y0, seed);
  const n01 = suboHash2(x0, y1, seed);
  const n11 = suboHash2(x1, y1, seed);
  return n00 + (n10 - n00) * sx + (n01 - n00 + (n00 - n10 - n01 + n11) * sx) * sy;
}

function suboFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += suboPeriodicNoise(u, v, freq, seed + o * 17.3) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildLocalNormalAndRoughness(
  heights: Float32Array,
  rough: Float32Array,
  w: number,
  h: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  clampT: boolean,
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const nCtx = nCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');

  if (nCtx && rCtx) {
    const nImg = nCtx.createImageData(w, h);
    const rImg = rCtx.createImageData(w, h);
    const nData = nImg.data;
    const rData = rImg.data;
    for (let y = 0; y < h; y++) {
      const ym = clampT ? Math.max(0, y - 1) : (y - 1 + h) % h;
      const yp = clampT ? Math.min(h - 1, y + 1) : (y + 1) % h;
      for (let x = 0; x < w; x++) {
        const xm = (x - 1 + w) % w;
        const xp = (x + 1) % w;
        const idx = y * w + x;
        const dx = (heights[y * w + xp] - heights[y * w + xm]) * strength;
        const dy = (heights[yp * w + x] - heights[ym * w + x]) * strength;
        const inv = 1 / Math.hypot(-dx, -dy, 1);
        const p = idx * 4;
        nData[p] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        nData[p + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        nData[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        nData[p + 3] = 255;

        const rv = Math.max(20, Math.min(250, Math.round(rough[idx] * 255)));
        rData[p] = rv;
        rData[p + 1] = rv;
        rData[p + 2] = rv;
        rData[p + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
  }

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = clampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 8;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = clampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

/**
 * Seamless flamed-granite Mi-Fu ink-wash texture (ZERO brick mortar lines!):
 * Deep weathered charcoal-grey top peaks organically fading into smoky mid-grey
 * and pale silver-grey stone base.
 */
function getSuboGraniteInkWashTextures(): LocalStoneTextures | null {
  if (cachedSuboInkGranite) return cachedSuboInkGranite;
  if (typeof document === 'undefined') return null;

  const w = 512;
  const h = 512;
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      // Canvas y=0 corresponds to UV v=1 (mountain peak top); y=h-1 corresponds to UV v=0 (base)
      const vFromTop = y / (h - 1);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const idx = y * w + x;

        const broad = suboFbm(u, vFromTop, 4, 4, 11.4);
        const strataWarp = suboFbm(u * 1.2, vFromTop * 0.7, 6, 3, 29.1);
        const grain = suboFbm(u, vFromTop, 28, 3, 53.7);
        const mica = suboPeriodicNoise(u, vFromTop, 96, 87.2);

        // Organic Mi-Fu ink-wash vertical gradient: dark charcoal crest -> smoky mid -> misty pale base
        const inkT = Math.max(0, Math.min(1, vFromTop + (broad - 0.5) * 0.24 + (strataWarp - 0.5) * 0.08));
        // Subtle natural flamed-granite layered mineral strata (curved diagonal geological veining)
        const strataPhase = (vFromTop * 5.2 + u * 1.4 + strataWarp * 1.35) * Math.PI * 2;
        const strata = Math.sin(strataPhase) * 0.5 + 0.5;
        const bandDarken = Math.pow(strata, 2.2) * 14;

        // Top peak (inkT=0): ~58-68 charcoal-ink; Mid (inkT=0.5): ~112-128 smoky grey; Base (inkT=1): ~158-174 pale silver-grey
        const baseLum = 58 + Math.pow(inkT, 0.86) * 112;
        const speckle = (grain - 0.5) * 24 + (mica - 0.5) * 18 - bandDarken;
        const warmDrift = (broad - 0.48) * 10;

        const r = Math.max(36, Math.min(198, Math.round(baseLum + speckle + warmDrift * 0.55)));
        const g = Math.max(38, Math.min(200, Math.round(baseLum + speckle + warmDrift * 0.35 + 1.5)));
        const b = Math.max(40, Math.min(204, Math.round(baseLum + speckle - warmDrift * 0.25 + 4)));

        const p = idx * 4;
        data[p] = r;
        data[p + 1] = g;
        data[p + 2] = b;
        data[p + 3] = 255;

        heights[idx] = broad * 0.44 + strata * 0.2 + grain * 0.24 + mica * 0.12;
        rough[idx] = Math.max(0.68, Math.min(0.94, 0.78 + (1 - grain) * 0.1 + (1 - inkT) * 0.04));
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = buildLocalNormalAndRoughness(
    heights,
    rough,
    w,
    h,
    1.65,
    1,
    1,
    true,
  );

  cachedSuboInkGranite = { map, normalMap, roughnessMap };
  return cachedSuboInkGranite;
}

/**
 * Seamless fine crushed dark black-pebble gravel bed texture (#26292b)
 * matching Suzhou Museum's iconic pebble shoal beneath 片石假山.
 */
function getSuboBlackPebbleTextures(): LocalStoneTextures | null {
  if (cachedSuboBlackPebble) return cachedSuboBlackPebble;
  if (typeof document === 'undefined') return null;

  const w = 512;
  const h = 512;
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);
  heights.fill(0.18);
  rough.fill(0.9);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep charcoal crushed-gravel bed ground
    ctx.fillStyle = '#232628';
    ctx.fillRect(0, 0, w, h);

    // Deterministic seeded PRNG for ~3,200 fine overlapping black/slate pebbles
    let s = 20260419 >>> 0;
    const rand = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const pebblePalette = [
      '#1b1e20',
      '#222629',
      '#282c2f',
      '#303539',
      '#383d42',
      '#43484d',
      '#51565b',
    ];

    for (let i = 0; i < 3200; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const rx = 2.0 + rand() * 3.8;
      const ry = 1.6 + rand() * 3.1;
      const rot = rand() * Math.PI;
      const colRoll = rand();
      const colIdx =
        colRoll < 0.14
          ? 0
          : colRoll < 0.34
            ? 1
            : colRoll < 0.56
              ? 2
              : colRoll < 0.76
                ? 3
                : colRoll < 0.89
                  ? 4
                  : colRoll < 0.96
                    ? 5
                    : 6;
      const fill = pebblePalette[colIdx];
      const pebbleH = 0.45 + rand() * 0.52;
      const pebbleR = 0.62 + rand() * 0.24;

      // Wrap across tile edges for seamless tiling
      const offsetsX = [0];
      const offsetsY = [0];
      if (cx < rx + 2) offsetsX.push(w);
      else if (cx > w - rx - 2) offsetsX.push(-w);
      if (cy < ry + 2) offsetsY.push(h);
      else if (cy > h - ry - 2) offsetsY.push(-h);

      for (const ox of offsetsX) {
        for (const oy of offsetsY) {
          const px = cx + ox;
          const py = cy + oy;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = 'rgba(10, 12, 14, 0.42)';
          ctx.lineWidth = 0.75;
          ctx.stroke();
          // Subtle top-left crystalline pebble glint
          ctx.beginPath();
          ctx.ellipse(-rx * 0.24, -ry * 0.24, rx * 0.34, ry * 0.28, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(210, 218, 224, 0.09)';
          ctx.fill();
          ctx.restore();
        }
      }

      // Stamp dome height into heightmap for crisp pebble normal lighting
      const rad = Math.ceil(Math.max(rx, ry));
      const ix0 = Math.floor(cx) - rad;
      const ix1 = Math.floor(cx) + rad;
      const iy0 = Math.floor(cy) - rad;
      const iy1 = Math.floor(cy) + rad;
      const cosR = Math.cos(-rot);
      const sinR = Math.sin(-rot);
      for (let py = iy0; py <= iy1; py++) {
        const wy = ((py % h) + h) % h;
        const dy = py - cy;
        for (let px = ix0; px <= ix1; px++) {
          const wx = ((px % w) + w) % w;
          const dx = px - cx;
          const lx = (dx * cosR - dy * sinR) / rx;
          const ly = (dx * sinR + dy * cosR) / ry;
          const d2 = lx * lx + ly * ly;
          if (d2 < 1.0) {
            const dome = Math.sqrt(1 - d2) * pebbleH;
            const idx = wy * w + wx;
            if (dome > heights[idx]) {
              heights[idx] = dome;
              rough[idx] = pebbleR;
            }
          }
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.5, 2.0);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = buildLocalNormalAndRoughness(
    heights,
    rough,
    w,
    h,
    2.6,
    3.5,
    2.0,
    false,
  );

  cachedSuboBlackPebble = { map, normalMap, roughnessMap };
  return cachedSuboBlackPebble;
}

function createSuboWhiteWallMaterial(): THREE.MeshStandardMaterial {
  const tex = getPlasterTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    color: 0xf7f5ef,
    roughness: 0.87,
    metalness: 0.0,
  });
  return markWettable(mat, 0.05);
}

function createSuboSmoothGraniteMaterial(tint = 0xd2d6d9): THREE.MeshStandardMaterial {
  const ink = getSuboGraniteInkWashTextures();
  const mat = new THREE.MeshStandardMaterial({
    ...(ink
      ? {
          normalMap: ink.normalMap,
          normalScale: new THREE.Vector2(0.24, 0.24),
          roughnessMap: ink.roughnessMap,
        }
      : {}),
    color: tint,
    roughness: 0.78,
    metalness: 0.04,
  });
  return markWettable(mat, 0.16);
}

function createStoneMaterial(tint = 0xd6dadc): THREE.MeshStandardMaterial {
  const tex = getQingStoneTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: tex.roughnessMap,
    color: tint,
    roughness: 0.84,
    metalness: 0.03,
  });
  return markWettable(mat, 0.18);
}

function createSuboTrimMaterial(): THREE.MeshStandardMaterial {
  const ink = getSuboGraniteInkWashTextures();
  const mat = new THREE.MeshStandardMaterial({
    ...(ink
      ? {
          normalMap: ink.normalMap,
          normalScale: new THREE.Vector2(0.16, 0.16),
        }
      : {}),
    color: 0x31373d,
    roughness: 0.44,
    metalness: 0.22,
  });
  return markWettable(mat, 0.14);
}

function createSnowMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xf4f8fc,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

function createLanternGlowMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf8e7c4,
    emissive: new THREE.Color(0xff9c38),
    emissiveIntensity: 0.12,
    roughness: 0.45,
  });
  mat.userData.nightGlow = true;
  return mat;
}

function createBarkMaterial(variant: BarkVariant): THREE.MeshStandardMaterial {
  const tex = getBarkTextureSet(variant);
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: tex.roughnessMap,
    color: 0xffffff,
    roughness: variant === 'bamboo' ? 0.56 : 0.9,
    metalness: 0.02,
  });
  return markWettable(mat, 0.16);
}

// ============================================================================
// Structural Sub-Group Helpers (For Single-Building Dissection!)
// ============================================================================

interface StructuralGroups {
  root: THREE.Group;
  roof: THREE.Group;
  timber: THREE.Group;
  lattice: THREE.Group;
  foundation: THREE.Group;
  plaqueKeys: string[];
  coupletKeys: string[];
}

function createStructuralContainer(): StructuralGroups {
  const root = new THREE.Group();
  const plaqueKeys: string[] = [];
  const coupletKeys: string[] = [];
  root.userData.plaqueKeys = plaqueKeys;
  root.userData.coupletKeys = coupletKeys;

  const makePart = (part: StructuralPartName) => {
    const g = new THREE.Group();
    g.name = `part_${part}`;
    g.userData.structuralPart = part;
    root.add(g);
    return g;
  };
  return {
    root,
    foundation: makePart('foundation'),
    lattice: makePart('lattice'),
    timber: makePart('timber'),
    roof: makePart('roof'),
    plaqueKeys,
    coupletKeys,
  };
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

// ============================================================================
// Architectural Detail Primitives (月梁, 雀替, 飞椽, 吻兽, 鹅颈美人靠, 格扇)
// ============================================================================

/** Gently arched Suzhou crescent beam (月梁) */
function addCrescentBeam(
  timberGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  span: number,
  rotY: number,
  timberMat: THREE.Material,
  thickness = 0.14,
  archRise = 0.12,
) {
  const half = span / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-half, -0.07);
  shape.quadraticCurveTo(0, archRise, half, -0.07);
  shape.lineTo(half, 0.09);
  shape.quadraticCurveTo(0, archRise + 0.18, -half, 0.09);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.015,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -thickness / 2);
  const mesh = new THREE.Mesh(geo, timberMat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  timberGroup.add(mesh);
}

/** Stepped Suzhou eaves bracket cluster (斗拱: 斗 + 华拱 + 泥道拱 + 升) */
function addDougongBracket(
  timberGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  timberMat: THREE.Material,
  scale = 1.0,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);

  // Base bearing cap block (大斗 / 栌斗)
  const ludou = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.085, 0.18), timberMat);
  ludou.position.y = 0.04;
  g.add(ludou);

  // Lower transverse bow bracket arm (泥道拱) & projecting arm (华拱)
  const nidaoArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.068, 0.095), timberMat);
  nidaoArm.position.y = 0.115;
  const huaArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.072, 0.38), timberMat);
  huaArm.position.set(0, 0.12, 0.06);
  g.add(nidaoArm, huaArm);

  // Stepped outer bearing blocks (散斗 / 交互斗)
  const blockGeo = new THREE.BoxGeometry(0.082, 0.052, 0.082);
  const blockOffsets: [number, number, number][] = [
    [-0.17, 0.172, 0],
    [0.17, 0.172, 0],
    [0, 0.175, 0.19],
    [0, 0.175, -0.11],
  ];
  for (const [bx, by, bz] of blockOffsets) {
    const b = new THREE.Mesh(blockGeo, timberMat);
    b.position.set(bx, by, bz);
    g.add(b);
  }

  // Upper eave-supporting linggong arm (令拱) + top tie block (撩檐枋)
  const lingArm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.065, 0.105), timberMat);
  lingArm.position.set(0, 0.225, 0.14);
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.28), timberMat);
  topCap.position.set(0, 0.275, 0.08);
  g.add(lingArm, topCap);

  timberGroup.add(g);
}

/** Carved corner bracket spandrel (雀替) tucked beneath eave beams */
function addQueTiBracket(
  timberGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  timberMat: THREE.Material,
  scale = 1.0,
) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.42 * scale, 0);
  shape.quadraticCurveTo(0.32 * scale, -0.14 * scale, 0.16 * scale, -0.2 * scale);
  shape.quadraticCurveTo(0.08 * scale, -0.28 * scale, 0, -0.34 * scale);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07 * scale,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -0.035 * scale);
  const mesh = new THREE.Mesh(geo, timberMat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  timberGroup.add(mesh);
}

/** Sculpted upturned dragon-tail ridge finial (吻兽) */
function addChiwenFinial(
  roofGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  dir: number,
  ridgeMat: THREE.Material,
  scale = 1.0,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.set(dir * scale, scale, scale);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.09, 0.16, 0),
    new THREE.Vector3(0.04, 0.34, 0),
    new THREE.Vector3(-0.08, 0.42, 0),
  ]);
  const body = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.065, 6, false), ridgeMat);
  const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), ridgeMat);
  baseBlock.position.set(0.02, 0.05, 0);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), ridgeMat);
  crest.position.set(-0.08, 0.45, 0);
  crest.rotation.z = 0.65;

  g.add(baseBlock, body, crest);
  roofGroup.add(g);
}

/** Sculpted multi-tiered gourd/lotus spire finial (宝顶) */
function addBaodingFinial(
  roofGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  ridgeMat: THREE.Material,
  scale = 1.0,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 0.14, 8), ridgeMat);
  base.position.y = 0.07;
  const lowerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), ridgeMat);
  lowerOrb.scale.set(1, 0.85, 1);
  lowerOrb.position.y = 0.22;
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.08, 8), ridgeMat);
  waist.position.y = 0.33;
  const upperOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), ridgeMat);
  upperOrb.position.y = 0.42;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 8), ridgeMat);
  spire.position.y = 0.59;

  g.add(base, lowerOrb, waist, upperOrb, spire);
  roofGroup.add(g);
}

/** Exposed cylindrical eave rafters (椽子) along rectangular roof overhang */
function addRectEaveRafters(
  roofGroup: THREE.Group,
  width: number,
  depth: number,
  baseY: number,
  timberMat: THREE.Material,
  includeSides: boolean,
) {
  const rafterGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.72, 6);
  rafterGeo.rotateX(Math.PI / 2);

  const step = 0.36;
  const countX = Math.max(4, Math.floor((width - 0.6) / step));
  for (let i = 0; i <= countX; i++) {
    const rx = -width / 2 + 0.3 + (i / countX) * (width - 0.6);
    const nx = Math.abs(rx) / Math.max(0.01, width / 2);
    const cornerRaise = Math.pow(nx, 2.8) * 0.14;
    for (const sz of [-1, 1]) {
      const r = new THREE.Mesh(rafterGeo, timberMat);
      r.position.set(rx, baseY + 0.01 + cornerRaise, sz * (depth / 2 - 0.26));
      r.rotation.x = sz * 0.22;
      roofGroup.add(r);
    }
  }

  if (includeSides) {
    const sideRafterGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.68, 6);
    sideRafterGeo.rotateZ(Math.PI / 2);
    const countZ = Math.max(3, Math.floor((depth - 0.6) / step));
    for (let i = 0; i <= countZ; i++) {
      const rz = -depth / 2 + 0.3 + (i / countZ) * (depth - 0.6);
      const nz = Math.abs(rz) / Math.max(0.01, depth / 2);
      const cornerRaise = Math.pow(nz, 2.8) * 0.14;
      for (const sx of [-1, 1]) {
        const r = new THREE.Mesh(sideRafterGeo, timberMat);
        r.position.set(sx * (width / 2 - 0.26), baseY + 0.01 + cornerRaise, rz);
        r.rotation.z = -sx * 0.22;
        roofGroup.add(r);
      }
    }
  }
}

// ============================================================================
// Procedural Suzhou Curved Roofs (飞檐翘角: 歇山 / 硬山 / 卷棚 / 攒尖)
// ============================================================================

function buildCurvedRectRoof(
  roofGroup: THREE.Group,
  width: number,
  depth: number,
  height: number,
  baseY: number,
  style: RoofStyle,
  plasterMat: THREE.Material,
  timberMat: THREE.Material,
  tileMat: THREE.Material,
  ridgeMat: THREE.Material,
  snowMat: THREE.Material,
) {
  const segX = 22;
  const segZ = 18;
  const halfW = width / 2;
  const halfD = depth / 2;

  const isJuanpeng = style === 'juanpeng';
  const isYingshan = style === 'yingshan';
  const isZuanjian = style === 'zuanjian';

  const ridgeHalfX = isZuanjian
    ? 0
    : isYingshan
      ? halfW * 0.96
      : halfW * 0.54;

  const buildRoofGeometry = (yLift: number, scaleXZ = 1.0): THREE.BufferGeometry => {
    const geom = new THREE.PlaneGeometry(width * scaleXZ, depth * scaleXZ, segX, segZ);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const hw = halfW * scaleXZ;
    const hd = halfD * scaleXZ;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);

      const nx = Math.min(1, Math.abs(x) / Math.max(0.001, hw));
      const nz = Math.min(1, Math.abs(z) / Math.max(0.001, hd));

      let t: number;
      if (isYingshan) {
        t = nz;
      } else if (isZuanjian) {
        t = Math.max(nx, nz);
      } else {
        const dxPastRidge = Math.max(0, Math.abs(x) - ridgeHalfX * scaleXZ);
        const hipSpan = Math.max(0.001, hw - ridgeHalfX * scaleXZ);
        const tx = dxPastRidge / hipSpan;
        t = Math.max(nz, tx * (isJuanpeng ? 0.72 : 0.96));
      }

      let y: number;
      if (isJuanpeng) {
        const crestRoll = Math.cos(t * Math.PI * 0.5);
        y = height * Math.pow(crestRoll, 1.35);
      } else {
        y = height * Math.pow(Math.max(0, 1 - t), 1.55);
      }

      const cornerFactor = Math.pow(nx, 2.6) * Math.pow(nz, 2.4);
      const eaveCurl = Math.pow(t, 4.0) * 0.09 * height;
      const flyingLift = cornerFactor * (isYingshan ? 0.22 : 0.45) * height + eaveCurl;

      pos.setY(i, baseY + y + flyingLift + yLift);
    }

    geom.computeVertexNormals();
    return geom;
  };

  // Top tiled roof surface + underside timber roof board thickness
  const roofMesh = new THREE.Mesh(buildRoofGeometry(0), tileMat);
  roofGroup.add(roofMesh);

  const undersideMesh = new THREE.Mesh(buildRoofGeometry(-0.075, 0.985), timberMat);
  roofGroup.add(undersideMesh);

  // Exposed cylindrical eave rafters (椽子) + eave purlins (檐桁)
  addRectEaveRafters(roofGroup, width, depth, baseY, timberMat, !isYingshan);

  const purlinF = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.08, 0.08), timberMat);
  purlinF.position.set(0, baseY + 0.05, halfD * 0.76);
  const purlinB = purlinF.clone();
  purlinB.position.z = -halfD * 0.76;
  roofGroup.add(purlinF, purlinB);

  // Wooden ceiling soffit panel under roof
  const soffit = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.84, 0.06, depth * 0.84),
    timberMat,
  );
  soffit.position.y = baseY + 0.03;
  roofGroup.add(soffit);

  // Winter snow cap overlay (strictly controlled by weather === 'snow')
  const snowCap = new THREE.Mesh(buildRoofGeometry(0.045, 0.96), snowMat);
  snowCap.userData.winterSnow = true;
  snowCap.visible = false;
  roofGroup.add(snowCap);

  // Main ridge (正脊) + carved openwork hollow filigree ridge crest (花脊) + sculpted Chiwen (吻兽)
  if (!isJuanpeng && !isZuanjian) {
    const ridgeLen = ridgeHalfX * 2 + 0.14;
    const mainRidge = new THREE.Mesh(
      new THREE.BoxGeometry(ridgeLen, 0.15, 0.15),
      ridgeMat,
    );
    mainRidge.position.set(0, baseY + height + 0.055, 0);
    roofGroup.add(mainRidge);

    // Openwork filigree ridge crest (花脊透雕): upper crest rail + perforated vertical/diamond struts
    const crestSpan = ridgeLen * 0.88;
    const crestTop = new THREE.Mesh(
      new THREE.BoxGeometry(crestSpan, 0.036, 0.06),
      ridgeMat,
    );
    crestTop.position.set(0, baseY + height + 0.22, 0);
    roofGroup.add(crestTop);

    const crestMid = new THREE.Mesh(
      new THREE.BoxGeometry(crestSpan * 0.96, 0.024, 0.048),
      ridgeMat,
    );
    crestMid.position.set(0, baseY + height + 0.17, 0);
    roofGroup.add(crestMid);

    const holes = Math.max(4, Math.floor(crestSpan / 0.28));
    const strutGeo = new THREE.BoxGeometry(0.032, 0.11, 0.052);
    const ringGeo = new THREE.TorusGeometry(0.034, 0.011, 5, 8);
    for (let i = 0; i <= holes; i++) {
      const sx = -crestSpan / 2 + (i / holes) * crestSpan;
      const strut = new THREE.Mesh(strutGeo, ridgeMat);
      strut.position.set(sx, baseY + height + 0.17, 0);
      roofGroup.add(strut);
      if (i < holes) {
        const ring = new THREE.Mesh(ringGeo, ridgeMat);
        ring.position.set(sx + crestSpan / (holes * 2), baseY + height + 0.17, 0);
        roofGroup.add(ring);
      }
    }

    for (const dir of [-1, 1]) {
      addChiwenFinial(roofGroup, dir * (ridgeHalfX + 0.04), baseY + height + 0.08, 0, dir, ridgeMat, 1.0);
    }
  } else if (isZuanjian) {
    addBaodingFinial(roofGroup, 0, baseY + height + 0.02, 0, ridgeMat, 1.0);
  }

  // Sweeping corner hip ridges (垂脊/戗脊) with upturned 嫩戗 tips
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  const cornerLiftY = (isYingshan ? 0.22 : 0.45) * height + 0.09 * height;
  for (const [sx, sz] of corners) {
    const startX = isZuanjian ? 0 : sx * ridgeHalfX;
    const endX = sx * halfW;
    const endZ = sz * halfD;
    const midX = (startX + endX) * 0.55;
    const midZ = endZ * 0.55;
    const startY = baseY + height + (isJuanpeng ? -0.02 : 0.06);
    const midY = baseY + height * 0.36;
    const endY = baseY + cornerLiftY + 0.05;

    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(startX, startY, 0),
      new THREE.Vector3(midX, midY, midZ),
      new THREE.Vector3(endX, endY, endZ),
    );
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 12, 0.048, 6, false),
      ridgeMat,
    );
    roofGroup.add(tube);

    // Upturned flying corner finial tip (嫩戗尖)
    const tipCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(endX, endY - 0.02, endZ),
      new THREE.Vector3(endX + sx * 0.08, endY + 0.12, endZ + sz * 0.08),
      new THREE.Vector3(endX + sx * 0.04, endY + 0.26, endZ + sz * 0.04),
    );
    roofGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tipCurve, 6, 0.036, 5, false), ridgeMat));
  }

  // Gable triangles (山花板)
  if (isYingshan) {
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-halfD * 0.94, 0);
    gableShape.lineTo(halfD * 0.94, 0);
    gableShape.lineTo(0, height + 0.14);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, {
      depth: 0.14,
      bevelEnabled: false,
    });
    gableGeom.rotateY(Math.PI / 2);
    for (const dir of [-1, 1]) {
      const gable = new THREE.Mesh(gableGeom, plasterMat);
      gable.position.set(dir * (halfW * 0.92) - (dir > 0 ? 0.14 : 0), baseY, 0);
      roofGroup.add(gable);
    }
  } else if (style === 'xieshan') {
    const shanHuaShape = new THREE.Shape();
    shanHuaShape.moveTo(-halfD * 0.45, 0);
    shanHuaShape.lineTo(halfD * 0.45, 0);
    shanHuaShape.lineTo(0, height * 0.58);
    shanHuaShape.closePath();
    const shanGeom = new THREE.ExtrudeGeometry(shanHuaShape, {
      depth: 0.08,
      bevelEnabled: false,
    });
    shanGeom.rotateY(Math.PI / 2);
    for (const dir of [-1, 1]) {
      const shan = new THREE.Mesh(shanGeom, plasterMat);
      shan.position.set(dir * ridgeHalfX - 0.04, baseY + height * 0.44, 0);
      roofGroup.add(shan);
    }
  }
}

/**
 * Generates an N-sided polygonal Suzhou Zuanjian (攒尖顶) roof with curved concave facets,
 * underside thickness, exposed radial rafters, and sharply upturned flying corners.
 */
function buildPolygonalZuanjianRoof(
  roofGroup: THREE.Group,
  sides: number,
  radius: number,
  height: number,
  baseY: number,
  timberMat: THREE.Material,
  tileMat: THREE.Material,
  ridgeMat: THREE.Material,
  snowMat: THREE.Material,
  withFinial = true,
) {
  const buildPolygonRoofGeo = (yOffset: number, radScale = 1.0): THREE.BufferGeometry => {
    const radialSegs = 11;
    const edgeSubdivs = 4;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const rMax = radius * radScale;
    let vertIndex = 0;

    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2 + Math.PI / sides;
      const a1 = ((s + 1) / sides) * Math.PI * 2 + Math.PI / sides;

      const baseStart = vertIndex;
      for (let ri = 0; ri <= radialSegs; ri++) {
        const t = ri / radialSegs;
        for (let ei = 0; ei <= edgeSubdivs; ei++) {
          const u = ei / edgeSubdivs;
          const x0 = Math.cos(a0) * rMax * t;
          const z0 = Math.sin(a0) * rMax * t;
          const x1 = Math.cos(a1) * rMax * t;
          const z1 = Math.sin(a1) * rMax * t;

          const x = x0 + (x1 - x0) * u;
          const z = z0 + (z1 - z0) * u;

          const cornerProximity = Math.abs(u * 2 - 1);
          const concaveY = height * Math.pow(1 - t, 1.62);
          const flyingLift =
            Math.pow(t, 2.7) * Math.pow(cornerProximity, 2.1) * height * 0.44 +
            Math.pow(t, 3.8) * height * 0.085;

          positions.push(x, baseY + concaveY + flyingLift + yOffset, z);
          uvs.push(u * 1.5, t * 2.0);
          vertIndex++;
        }
      }

      const rowStride = edgeSubdivs + 1;
      for (let ri = 0; ri < radialSegs; ri++) {
        for (let ei = 0; ei < edgeSubdivs; ei++) {
          const a = baseStart + ri * rowStride + ei;
          const b = a + 1;
          const c = a + rowStride;
          const d = c + 1;
          indices.push(a, b, c, b, d, c);
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  };

  roofGroup.add(new THREE.Mesh(buildPolygonRoofGeo(0), tileMat));
  roofGroup.add(new THREE.Mesh(buildPolygonRoofGeo(-0.07, 0.985), timberMat));

  // Winter snow cover (strictly weather === 'snow')
  const snow = new THREE.Mesh(buildPolygonRoofGeo(0.04, 0.96), snowMat);
  snow.userData.winterSnow = true;
  snow.visible = false;
  roofGroup.add(snow);

  // Underside coffered ceiling (藻井) & radial exposed eave rafters (椽子)
  const soffit = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.68, radius * 0.72, 0.08, sides),
    timberMat,
  );
  soffit.position.y = baseY + 0.04;
  soffit.rotation.y = Math.PI / sides;
  roofGroup.add(soffit);

  const rafterGeo = new THREE.CylinderGeometry(0.022, 0.024, radius * 0.42, 6);
  rafterGeo.rotateX(Math.PI / 2);
  const rafterCount = sides * 3;
  for (let i = 0; i < rafterCount; i++) {
    const ang = (i / rafterCount) * Math.PI * 2;
    const r = new THREE.Mesh(rafterGeo, timberMat);
    r.position.set(
      Math.cos(ang) * radius * 0.74,
      baseY + 0.03,
      Math.sin(ang) * radius * 0.74,
    );
    r.rotation.y = -ang + Math.PI / 2;
    r.rotation.x = 0.22;
    roofGroup.add(r);
  }

  // Curved corner ridges + upturned eaves finials
  for (let s = 0; s < sides; s++) {
    const ang = (s / sides) * Math.PI * 2 + Math.PI / sides;
    const ex = Math.cos(ang) * radius;
    const ez = Math.sin(ang) * radius;
    const liftY = baseY + height * 0.52;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, baseY + height + 0.04, 0),
      new THREE.Vector3(ex * 0.55, baseY + height * 0.34, ez * 0.55),
      new THREE.Vector3(ex * 1.03, liftY, ez * 1.03),
    );
    roofGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.044, 6, false), ridgeMat),
    );

    const tipCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(ex * 1.02, liftY - 0.02, ez * 1.02),
      new THREE.Vector3(ex * 1.09, liftY + 0.12, ez * 1.09),
      new THREE.Vector3(ex * 1.05, liftY + 0.26, ez * 1.05),
    );
    roofGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(tipCurve, 6, 0.032, 5, false), ridgeMat),
    );
  }

  if (withFinial) {
    addBaodingFinial(roofGroup, 0, baseY + height + 0.02, 0, ridgeMat, 1.0);
  }
}

// ============================================================================
// Reusable Suzhou Architectural Sub-Assemblies
// ============================================================================

/** Stone drum column plinth (鼓磴柱础) + timber column */
function addColumnWithPlinth(
  foundationGroup: THREE.Group,
  timberGroup: THREE.Group,
  x: number,
  z: number,
  baseY: number,
  height: number,
  radius: number,
  timberMat: THREE.Material,
  stoneMat: THREE.Material,
) {
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.32, radius * 1.62, 0.17, 12),
    stoneMat,
  );
  plinth.position.set(x, baseY + 0.085, z);
  foundationGroup.add(plinth);

  const col = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.93, radius, height - 0.17, 12),
    timberMat,
  );
  col.position.set(x, baseY + 0.17 + (height - 0.17) / 2, z);
  timberGroup.add(col);
}

/** Calligraphy Plaque (匾额) hung beneath front eave beam (refcounted LRU texture) */
function addPlaqueBoard(
  parts: StructuralGroups,
  text: string | undefined,
  x: number,
  y: number,
  z: number,
  width = 1.45,
  height = 0.52,
  rotY = 0,
  opts?: { scaleFactor?: number; tiltX?: number },
) {
  if (!text || !text.trim()) return;
  const { key, texture } = acquirePlaqueTexture(text);
  parts.plaqueKeys.push(key);

  const scaleFactor = opts?.scaleFactor ?? 0.78;
  const w = width * scaleFactor;
  const h = height * scaleFactor;

  const boardMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.42,
      metalness: 0.15,
    }),
    0.1,
  );
  const backMat = markWettable(
    new THREE.MeshStandardMaterial({
      color: 0x241913,
      roughness: 0.7,
    }),
    0.12,
  );
  const materials = [backMat, backMat, backMat, backMat, boardMat, backMat];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.048), materials);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.rotation.x = opts?.tiltX ?? 0.15;
  mesh.userData.isSignboard = true;
  parts.timber.add(mesh);
}

/** Vertical Carved Wooden Couplets (楹联) mounted on flanking hall columns (refcounted LRU texture) */
function addCoupletBoards(
  parts: StructuralGroups,
  upper: string | undefined,
  lower: string | undefined,
  leftX: number,
  rightX: number,
  y: number,
  z: number,
  rotY: number,
  height = 1.42,
) {
  if (!upper?.trim() || !lower?.trim()) return;
  const upperRes = acquireCoupletTexture(upper, 'upper');
  const lowerRes = acquireCoupletTexture(lower, 'lower');
  parts.coupletKeys.push(upperRes.key, lowerRes.key);

  const backMat = markWettable(
    new THREE.MeshStandardMaterial({
      color: 0x1d120c,
      roughness: 0.68,
    }),
    0.12,
  );
  const boardGeo = new THREE.BoxGeometry(0.24, height, 0.045);

  const mountOne = (tex: THREE.CanvasTexture, bx: number) => {
    const faceMat = markWettable(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.44,
        metalness: 0.16,
      }),
      0.1,
    );
    const mesh = new THREE.Mesh(boardGeo, [backMat, backMat, backMat, backMat, faceMat, backMat]);
    mesh.position.set(bx, y, z);
    mesh.rotation.y = rotY;
    mesh.userData.isSignboard = true;
    parts.timber.add(mesh);
  };

  // Traditional Chinese couplet mounting: 上联 on viewer's right (+X), 下联 on viewer's left (-X)
  mountOne(upperRes.texture, rightX);
  mountOne(lowerRes.texture, leftX);
}

/** Hanging red-gold Jiangnan eave lantern (宫灯) */
function addHangingLantern(
  timberGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale = 1.0,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2016, roughness: 0.6 });
  const glowMat = createLanternGlowMaterial();
  const tasselMat = new THREE.MeshStandardMaterial({ color: 0xa9382c, roughness: 0.7 });

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), frameMat);
  cord.position.y = -0.11;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.06, 6), frameMat);
  cap.position.y = -0.23;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.24, 6), glowMat);
  body.position.y = -0.37;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.05, 6), frameMat);
  base.position.y = -0.5;
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.12, 6), tasselMat);
  tassel.position.y = -0.58;
  tassel.rotation.x = Math.PI;

  g.add(cord, cap, body, base, tassel);
  timberGroup.add(g);
}

/** Classic Jiangnan S-curved swan-neck Meirenkao bench railing (鹅颈椅 / 美人靠) */
function addMeirenkaoSegment(
  timberGroup: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  baseY: number,
  timberMat: THREE.Material,
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const ang = Math.atan2(dx, dz);

  const seg = new THREE.Group();
  seg.position.set((x1 + x2) / 2, baseY, (z1 + z2) / 2);
  seg.rotation.y = ang;

  // Seat plank + front edge apron
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, len), timberMat);
  seat.position.set(0.02, 0.42, 0);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, len), timberMat);
  apron.position.set(-0.14, 0.36, 0);
  seg.add(seat, apron);

  // Gracefully rolled swan-neck top handrail (鹅颈扶手) & mid rail
  const backRail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, len, 8),
    timberMat,
  );
  backRail.rotation.x = Math.PI / 2;
  backRail.position.set(0.24, 0.88, 0);
  seg.add(backRail);

  const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, len), timberMat);
  midRail.position.set(0.16, 0.62, 0);
  seg.add(midRail);

  // True S-profile swan-neck balusters (鹅颈曲栏杆)
  const swanCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, 0.42, 0),
    new THREE.Vector3(0.11, 0.56, 0),
    new THREE.Vector3(0.21, 0.72, 0),
    new THREE.Vector3(0.25, 0.85, 0),
    new THREE.Vector3(0.22, 0.9, 0),
  ]);
  const swanGeo = new THREE.TubeGeometry(swanCurve, 10, 0.023, 6, false);

  const posts = Math.max(2, Math.round(len / 0.42));
  for (let i = 0; i <= posts; i++) {
    const pz = -len / 2 + (i / posts) * len;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), timberMat);
    leg.position.set(-0.08, 0.21, pz);
    const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), timberMat);
    backLeg.position.set(0.08, 0.21, pz);
    const swan = new THREE.Mesh(swanGeo, timberMat);
    swan.position.z = pz;
    seg.add(leg, backLeg, swan);
  }
  timberGroup.add(seg);
}

/**
 * See-through Suzhou lattice door/window panel (格扇):
 * - Solid carved lower skirt board (裙板)
 * - Crisp 512x512 alpha-tested wooden lattice fretwork (格心)
 * - Subtle translucent glass / rice-paper backing tagged with baseOpacity & alwaysTransparent
 *   so sightlines pass cleanly through open halls like 远香堂!
 */
function addLatticePanel(
  latticeGroup: THREE.Group,
  width: number,
  height: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  pattern: LatticePattern,
  timberMat: THREE.Material,
  timberFinish: TimberFinish = 'chestnut',
  opts?: { seeThrough?: boolean; skipSkirt?: boolean },
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const skirtH = opts?.skipSkirt ? 0.06 : height * 0.24;
  if (!opts?.skipSkirt) {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(width, skirtH, 0.075),
      timberMat,
    );
    skirt.position.y = -height / 2 + skirtH / 2;
    g.add(skirt);

    // Waist molding rail (绦环板边框)
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.065, 0.095), timberMat);
    midBar.position.y = -height / 2 + skirtH;
    g.add(midBar);
  }

  const latH = height - skirtH;
  const latY = -height / 2 + skirtH + latH / 2;
  const bays = Math.max(1, Math.min(4, Math.round(width / 1.15)));
  const bayW = (width - 0.08) / bays;

  // Vertical door stiles separating individual 格扇 leaves
  for (let b = 0; b <= bays; b++) {
    const sx = -width / 2 + 0.04 + b * bayW;
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.05, latH, 0.085), timberMat);
    stile.position.set(sx, latY, 0);
    g.add(stile);
  }

  // Crisp alpha-tested 512x512 fretwork grid
  const fretTex = getLatticeTexture(pattern, true);
  const fretMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: fretTex,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      color: TIMBER_HEX[timberFinish],
      roughness: 0.65,
    }),
    0.1,
  );

  // Subtle translucent Xuan-paper / glass backing (tagged for DeconstructPanel layer opacity!)
  const glassOpacity = opts?.seeThrough ? 0.22 : 0.34;
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xf7f1e3,
    roughness: 0.38,
    metalness: 0.04,
    transparent: true,
    opacity: glassOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0xffb562),
    emissiveIntensity: 0.0,
  });
  glassMat.userData.baseOpacity = glassOpacity;
  glassMat.userData.alwaysTransparent = true;
  glassMat.userData.windowGlow = true;

  // 3D recessed sill bead along bottom of lattice frame
  const sillBead = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.045, 0.105), timberMat);
  sillBead.position.set(0, -height / 2 + skirtH + 0.022, 0);
  g.add(sillBead);

  for (let b = 0; b < bays; b++) {
    const bx = -width / 2 + 0.04 + (b + 0.5) * bayW;
    const panelW = bayW - 0.04;
    const panelH = latH - 0.05;

    const fret = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), fretMat);
    fret.position.set(bx, latY, 0.018);
    const fretBack = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), fretMat);
    fretBack.position.set(bx, latY, -0.018);

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), glassMat);
    glass.position.set(bx, latY, 0);

    g.add(glass, fret, fretBack);

    if (opts?.seeThrough) {
      // 3D recessed frame stiles & 0.04m depth mullion strips for close-up (<2.5m) architectural relief
      const leftRecess = new THREE.Mesh(new THREE.BoxGeometry(0.028, panelH, 0.04), timberMat);
      leftRecess.position.set(bx - panelW / 2 + 0.014, latY, 0);
      const rightRecess = leftRecess.clone();
      rightRecess.position.x = bx + panelW / 2 - 0.014;

      const topRecess = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.028, 0.04), timberMat);
      topRecess.position.set(bx, latY + panelH / 2 - 0.014, 0);
      const botRecess = topRecess.clone();
      botRecess.position.y = latY - panelH / 2 + 0.014;

      const midTransom = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.024, 0.04), timberMat);
      midTransom.position.set(bx, latY + panelH * 0.18, 0);

      const midMullion = new THREE.Mesh(new THREE.BoxGeometry(0.022, panelH, 0.04), timberMat);
      midMullion.position.set(bx, latY, 0);

      g.add(leftRecess, rightRecess, topRecess, botRecess, midTransom, midMullion);
    }
  }

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, 0.095), timberMat);
  topBar.position.y = height / 2 - 0.035;
  g.add(topBar);

  latticeGroup.add(g);
}

// ============================================================================
// I.M. Pei Suzhou Museum Geometric Architecture & Pagoda Builders
// ============================================================================

function buildSuboGeometricBuilding(
  el: GardenElement,
  isPavilion: boolean,
  w: number,
  d: number,
  wallH: number,
): THREE.Group {
  const parts = createStructuralContainer();
  const plasterMat = createSuboWhiteWallMaterial();
  const trimMat = createSuboTrimMaterial();
  const stoneMat = createSuboSmoothGraniteMaterial(0xd2d6d8);
  const darkCurbMat = createSuboSmoothGraniteMaterial(0x4b5156);
  const snowMat = createSnowMaterial();

  const roofSlopeMat = markWettable(
    new THREE.MeshStandardMaterial({
      color: 0x343a40,
      roughness: 0.6,
      metalness: 0.2,
      side: THREE.DoubleSide,
    }),
    0.18,
  );
  const skylightGlassMat = new THREE.MeshStandardMaterial({
    color: 0xebf1f3,
    roughness: 0.22,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0xffe1b0),
    emissiveIntensity: 0.0,
  });
  skylightGlassMat.userData.baseOpacity = 0.42;
  skylightGlassMat.userData.alwaysTransparent = true;
  skylightGlassMat.userData.windowGlow = true;

  // Sleek I.M. Pei Octagonal Water Pavilion (几何八角水亭 — open, airy, ZERO classical plaque!)
  if (isPavilion && el.kind === 'pavilion_hex') {
    const sides = 8;
    const radius = 1.92;
    const plinthH = 0.26;
    const roofBaseY = plinthH + wallH;
    const roofH = 1.18;

    // Minimalist octagonal pale granite deck + crisp dark granite edge border
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.36, radius + 0.42, plinthH, sides),
      stoneMat,
    );
    deck.position.y = plinthH / 2;
    deck.rotation.y = Math.PI / sides;
    const edgeRim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.45, radius + 0.47, 0.08, sides),
      darkCurbMat,
    );
    edgeRim.position.y = plinthH - 0.03;
    edgeRim.rotation.y = Math.PI / sides;
    parts.foundation.add(deck, edgeRim);

    // 8 slim square charcoal steel/granite columns around perimeter (completely open!)
    const colPts: [number, number][] = [];
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * Math.PI * 2 + Math.PI / sides;
      const cx = Math.cos(ang) * (radius - 0.06);
      const cz = Math.sin(ang) * (radius - 0.06);
      colPts.push([cx, cz]);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, wallH, 0.11), trimMat);
      col.position.set(cx, plinthH + wallH / 2, cz);
      col.rotation.y = -ang;
      parts.timber.add(col);
    }

    // Crisp octagonal dark steel eave tie-beams + slim inner geometric low granite bench
    for (let i = 0; i < sides; i++) {
      const [x1, z1] = colPts[i];
      const [x2, z2] = colPts[(i + 1) % sides];
      const segLen = Math.hypot(x2 - x1, z2 - z1) + 0.08;
      const segAng = Math.atan2(x2 - x1, z2 - z1);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, segLen), trimMat);
      beam.position.set((x1 + x2) / 2, roofBaseY - 0.06, (z1 + z2) / 2);
      beam.rotation.y = segAng;
      parts.timber.add(beam);
    }

    const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.68, 0.36, sides), stoneMat);
    bench.position.y = plinthH + 0.18;
    bench.rotation.y = Math.PI / sides;
    parts.timber.add(bench);

    // Crisp white plaster ceiling soffit + dark steel-framed octagonal skylight pyramid roof
    const soffit = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.56, radius + 0.28, 0.1, sides),
      plasterMat,
    );
    soffit.position.y = roofBaseY + 0.04;
    soffit.rotation.y = Math.PI / sides;
    parts.roof.add(soffit);

    const fascia = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.54, radius + 0.58, 0.11, sides),
      trimMat,
    );
    fascia.position.y = roofBaseY + 0.05;
    fascia.rotation.y = Math.PI / sides;
    parts.roof.add(fascia);

    const roofR = radius + 0.52;
    const roofCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, roofR, roofH, sides, 1, true),
      roofSlopeMat,
    );
    roofCone.position.y = roofBaseY + 0.08 + roofH / 2;
    roofCone.rotation.y = Math.PI / sides;
    parts.roof.add(roofCone);

    // Radial crisp steel hip ribs converging to octagonal glass skylight lantern
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * Math.PI * 2 + Math.PI / sides;
      const start = new THREE.Vector3(Math.cos(ang) * 0.46, roofBaseY + roofH + 0.08, Math.sin(ang) * 0.46);
      const end = new THREE.Vector3(Math.cos(ang) * roofR, roofBaseY + 0.09, Math.sin(ang) * roofR);
      const ribLen = start.distanceTo(end);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, ribLen), trimMat);
      rib.position.copy(start).add(end).multiplyScalar(0.5);
      rib.lookAt(end);
      parts.roof.add(rib);
    }

    const skylightFrame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.52, 0.14, sides),
      trimMat,
    );
    skylightFrame.position.y = roofBaseY + roofH + 0.12;
    skylightFrame.rotation.y = Math.PI / sides;
    const skylightPane = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.44, 0.24, sides),
      skylightGlassMat,
    );
    skylightPane.position.y = roofBaseY + roofH + 0.26;
    skylightPane.rotation.y = Math.PI / sides;
    parts.roof.add(skylightFrame, skylightPane);

    const snowCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, roofR * 0.96, roofH, sides, 1, true),
      snowMat,
    );
    snowCone.position.y = roofBaseY + 0.12 + roofH / 2;
    snowCone.rotation.y = Math.PI / sides;
    snowCone.userData.winterSnow = true;
    snowCone.visible = false;
    parts.roof.add(snowCone);

    // NO classical gold-bordered wood plaque on I.M. Pei modern pavilion!
    enableShadows(parts.root);
    return parts.root;
  }

  const plinthH = 0.28;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.62, plinthH, d + 0.62), stoneMat);
  base.position.y = plinthH / 2;
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.68, 0.06, d + 0.68), darkCurbMat);
  baseTrim.position.y = plinthH - 0.02;
  parts.foundation.add(base, baseTrim);

  // Clean minimalist step slab
  const step = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.2, w * 0.48), plinthH * 0.48, 0.42), stoneMat);
  step.position.set(0, plinthH * 0.24, d / 2 + 0.5);
  parts.foundation.add(step);

  // Slim square dark charcoal steel/granite corner columns & lintels
  const colPts: [number, number][] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ];
  for (const [cx, cz] of colPts) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallH, 0.14), trimMat);
    col.position.set(cx, plinthH + wallH / 2, cz);
    parts.timber.add(col);
  }

  // Crisp perimeter dark-steel cornice frame
  const fBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.12, 0.14), trimMat);
  fBeam.position.set(0, plinthH + wallH - 0.06, d / 2);
  const bBeam = fBeam.clone();
  bBeam.position.z = -d / 2;
  const lBeam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, d + 0.22), trimMat);
  lBeam.position.set(-w / 2, plinthH + wallH - 0.06, 0);
  const rBeam = lBeam.clone();
  rBeam.position.x = w / 2;
  parts.timber.add(fBeam, bBeam, lBeam, rBeam);

  // Clean pristine white plaster walls with geometric framed apertures
  if (isPavilion) {
    // Open minimalist stone bench (no heavy wall slab blocking views)
    const bench = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 0.38, 0.46), stoneMat);
    bench.position.set(0, plinthH + 0.19, 0);
    parts.timber.add(bench);
  } else {
    // Crisp white plaster side walls + see-through minimalist dark-steel mullion glass screens
    for (const dir of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, wallH, d - 0.12), plasterMat);
      sideWall.position.set(dir * (w / 2 - 0.04), plinthH + wallH / 2, 0);
      parts.lattice.add(sideWall);
    }

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe9eef0,
      roughness: 0.2,
      metalness: 0.12,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0xffcf88),
      emissiveIntensity: 0.0,
    });
    glassMat.userData.baseOpacity = 0.22;
    glassMat.userData.alwaysTransparent = true;
    glassMat.userData.windowGlow = true;

    for (const sz of [-d / 2 + 0.04, d / 2 - 0.04]) {
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.32, wallH - 0.2), glassMat);
      glass.position.set(0, plinthH + wallH / 2, sz);
      parts.lattice.add(glass);

      const mulCount = 5;
      for (let m = 0; m < mulCount; m++) {
        const mx = -w / 2 + 0.28 + (m / (mulCount - 1)) * (w - 0.56);
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.045, wallH - 0.16, 0.055), trimMat);
        mul.position.set(mx, plinthH + wallH / 2, sz);
        parts.lattice.add(mul);
      }
      // Subtle modern horizontal steel transom bar
      const transom = new THREE.Mesh(new THREE.BoxGeometry(w - 0.26, 0.045, 0.055), trimMat);
      transom.position.set(0, plinthH + wallH * 0.74, sz);
      parts.lattice.add(transom);
    }
  }

  // Minimalist geometric pitched slate roof + white soffit + steel skylight ridge
  const roofBaseY = plinthH + wallH;
  const roofH = isPavilion ? 1.15 : 1.32;
  const rw = w + 0.85;
  const rd = d + 0.85;

  const fascia = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.11, rd), trimMat);
  fascia.position.y = roofBaseY + 0.055;
  const soffit = new THREE.Mesh(new THREE.BoxGeometry(rw - 0.16, 0.05, rd - 0.16), plasterMat);
  soffit.position.y = roofBaseY - 0.01;
  parts.roof.add(fascia, soffit);

  const buildGeometricRoofGeo = (yOff: number, s = 1.0): THREE.BufferGeometry => {
    const hw = (rw * s) / 2;
    const hd = (rd * s) / 2;
    const rx = isPavilion ? 0 : hw * 0.36;
    const pts = [
      // Front slope
      -hw, roofBaseY + 0.1 + yOff, hd,
      hw, roofBaseY + 0.1 + yOff, hd,
      rx, roofBaseY + roofH + yOff, 0,
      -hw, roofBaseY + 0.1 + yOff, hd,
      rx, roofBaseY + roofH + yOff, 0,
      -rx, roofBaseY + roofH + yOff, 0,
      // Back slope
      hw, roofBaseY + 0.1 + yOff, -hd,
      -hw, roofBaseY + 0.1 + yOff, -hd,
      -rx, roofBaseY + roofH + yOff, 0,
      hw, roofBaseY + 0.1 + yOff, -hd,
      -rx, roofBaseY + roofH + yOff, 0,
      rx, roofBaseY + roofH + yOff, 0,
      // Left hip
      -hw, roofBaseY + 0.1 + yOff, -hd,
      -hw, roofBaseY + 0.1 + yOff, hd,
      -rx, roofBaseY + roofH + yOff, 0,
      // Right hip
      hw, roofBaseY + 0.1 + yOff, hd,
      hw, roofBaseY + 0.1 + yOff, -hd,
      rx, roofBaseY + roofH + yOff, 0,
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.computeVertexNormals();
    return geo;
  };

  parts.roof.add(new THREE.Mesh(buildGeometricRoofGeo(0), roofSlopeMat));

  // Signature Pei dark-steel geometric skylight ridge lantern
  const capW = isPavilion ? 0.56 : rw * 0.42;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, 0.1, 0.54), trimMat);
  cap.position.y = roofBaseY + roofH + 0.04;
  const skylight = new THREE.Mesh(new THREE.BoxGeometry(capW * 0.86, 0.16, 0.42), skylightGlassMat);
  skylight.position.y = roofBaseY + roofH + 0.14;
  parts.roof.add(cap, skylight);

  const snow = new THREE.Mesh(buildGeometricRoofGeo(0.04, 0.96), snowMat);
  snow.userData.winterSnow = true;
  snow.visible = false;
  parts.roof.add(snow);

  // NO classical gold-bordered wood plaque on I.M. Pei modern architecture!
  enableShadows(parts.root);
  return parts.root;
}

/** Multi-tiered Classical Suzhou Brick-Wood Pagoda (北寺塔 / 方塔 / 双塔) */
function buildClassicalPagoda(el: GardenElement, sides: 4 | 8): THREE.Group {
  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const timberFinish = el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut';
  const timberMat = createTimberMaterial(timberFinish);
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0xc0c6c8);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const tiers = 5;
  const baseRadius = sides === 4 ? 2.15 : 2.35;
  const plinthH = 0.65;

  // Stepped Xumi stone terrace base (须弥座)
  const lowerPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(baseRadius + 0.72, baseRadius + 0.88, plinthH * 0.55, sides),
    stoneMat,
  );
  lowerPlinth.position.y = plinthH * 0.275;
  lowerPlinth.rotation.y = Math.PI / sides;
  const upperPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(baseRadius + 0.42, baseRadius + 0.55, plinthH * 0.5, sides),
    stoneMat,
  );
  upperPlinth.position.y = plinthH * 0.75;
  upperPlinth.rotation.y = Math.PI / sides;
  parts.foundation.add(lowerPlinth, upperPlinth);

  let curY = plinthH;
  for (let t = 0; t < tiers; t++) {
    const scale = 1 - t * 0.135;
    const coreR = baseRadius * 0.66 * scale;
    const tierH = (t === 0 ? 1.85 : 1.45) * (1 - t * 0.05);
    const roofR = baseRadius * 1.18 * scale;
    const roofH = 0.92 * (1 - t * 0.07);

    // Whitewashed octagonal/square brick core
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(coreR * 0.96, coreR, tierH, sides),
      plasterMat,
    );
    core.position.y = curY + tierH / 2;
    core.rotation.y = Math.PI / sides;
    parts.lattice.add(core);

    // Timber corner columns & balcony wrap-around (平座回廊)
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + Math.PI / sides;
      const cx = Math.cos(a) * (coreR + 0.16 * scale);
      const cz = Math.sin(a) * (coreR + 0.16 * scale);
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06 * scale, 0.07 * scale, tierH, 8),
        timberMat,
      );
      col.position.set(cx, curY + tierH / 2, cz);
      parts.timber.add(col);
    }

    // Balcony walkway deck & railing on upper stories
    if (t > 0) {
      const balc = new THREE.Mesh(
        new THREE.CylinderGeometry(coreR + 0.34 * scale, coreR + 0.28 * scale, 0.1, sides),
        timberMat,
      );
      balc.position.y = curY + 0.05;
      balc.rotation.y = Math.PI / sides;
      parts.timber.add(balc);
    }

    // Arched dark doorway niches on front & back faces
    for (const sz of [-1, 1]) {
      const niche = new THREE.Mesh(
        new THREE.BoxGeometry(0.46 * scale, tierH * 0.56, 0.12),
        timberMat,
      );
      niche.position.set(0, curY + tierH * 0.34, sz * (coreR * 0.92));
      parts.lattice.add(niche);
    }

    // Sweeping upturned polygonal pagoda roof tier
    buildPolygonalZuanjianRoof(
      parts.roof,
      sides,
      roofR,
      roofH,
      curY + tierH - 0.12,
      timberMat,
      tileMat,
      ridgeMat,
      snowMat,
      t === tiers - 1,
    );

    curY += tierH + 0.34 * (1 - t * 0.05);
  }

  // Tall bronze-gold pagoda spire (相轮塔刹) atop top tier
  const spireMat = markWettable(
    new THREE.MeshStandardMaterial({
      color: 0xb99142,
      roughness: 0.34,
      metalness: 0.68,
    }),
    0.1,
  );
  const spireY = curY + 0.65;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.09, 1.45, 10), spireMat);
  shaft.position.y = spireY + 0.65;
  parts.roof.add(shaft);
  for (let r = 0; r < 5; r++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16 - r * 0.02, 0.02, 6, 14), spireMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = spireY + 0.25 + r * 0.16;
    parts.roof.add(ring);
  }

  if (el.plaqueText || el.label) {
    addPlaqueBoard(
      parts,
      el.plaqueText || el.label || el.name,
      0,
      plinthH + 1.55,
      baseRadius * 0.8,
      1.2,
      0.4,
      0,
    );
  }

  enableShadows(parts.root);
  return parts.root;
}

// ============================================================================
// Building & Architecture Builders (All 35 ElementKinds!)
// ============================================================================

function buildRectangularHall(
  el: GardenElement,
  w: number,
  d: number,
  wallH: number,
  roofH: number,
  opts: {
    isMandarin?: boolean;
    isStudy?: boolean;
    openFront?: boolean;
    openFourSides?: boolean;
    stonePiers?: boolean;
    doubleStory?: boolean;
    courtyardGrand?: boolean;
    defaultDougong?: boolean;
    allowCouplets?: boolean;
  } = {},
): THREE.Group {
  if (el.visualVariant === 'subo_geometric') {
    return buildSuboGeometricBuilding(el, false, w, d, wallH);
  }
  if (el.visualVariant === 'pagoda') {
    return buildClassicalPagoda(el, 8);
  }

  const isGrand = opts.courtyardGrand || el.visualVariant === 'courtyard_hall';
  const effW = isGrand ? w * 1.18 : w;
  const effD = isGrand ? d * 1.12 : d;

  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const roofStyle = el.roofStyle ?? catalog.defaultRoofStyle ?? 'xieshan';
  const timberFinish = el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut';
  const latticePattern = el.latticePattern ?? catalog.defaultLatticePattern ?? 'rhombus';

  const timberMat = createTimberMaterial(timberFinish);
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const plinthH = opts.stonePiers ? 0.55 : isGrand ? 0.62 : opts.isStudy ? 0.36 : 0.48;

  // --- FOUNDATION ---
  if (opts.stonePiers) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(effW + 0.6, 0.16, effD + 0.6), timberMat);
    deck.position.y = plinthH - 0.08;
    parts.foundation.add(deck);
    const rearStone = new THREE.Mesh(
      new THREE.BoxGeometry(effW + 0.5, plinthH - 0.12, effD * 0.48),
      stoneMat,
    );
    rearStone.position.set(0, (plinthH - 0.12) / 2, -effD * 0.26);
    parts.foundation.add(rearStone);

    for (const px of [-effW * 0.45, 0, effW * 0.45]) {
      for (const pz of [effD * 0.1, effD * 0.45]) {
        const pier = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, plinthH + 0.75, 0.28),
          stoneMat,
        );
        pier.position.set(px, plinthH / 2 - 0.42, pz);
        parts.foundation.add(pier);
      }
    }
  } else {
    const terracePad = isGrand ? 1.45 : 0.75;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(effW + terracePad, plinthH, effD + terracePad),
      stoneMat,
    );
    base.position.y = plinthH / 2;
    parts.foundation.add(base);

    // Crisp carved stone terrace coping lip (台明压顶线脚) & low edge curbs
    const copeMat = createStoneMaterial(0xe0e3e4);
    const coping = new THREE.Mesh(
      new THREE.BoxGeometry(effW + terracePad + 0.14, 0.075, effD + terracePad + 0.14),
      copeMat,
    );
    coping.position.y = plinthH - 0.025;
    parts.foundation.add(coping);

    const stepW = Math.min(2.6, effW * 0.45);
    const frontEdgeZ = effD / 2 + terracePad * 0.46;
    const wingLen = Math.max(0.45, (effW + terracePad - stepW) * 0.46);
    for (const sx of [-1, 1]) {
      const curbH = isGrand ? 0.44 : 0.18;
      const wingCenterX = sx * (stepW / 2 + wingLen / 2 + 0.08);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(wingLen, curbH, 0.11), copeMat);
      curb.position.set(wingCenterX, plinthH + curbH / 2, frontEdgeZ);
      parts.foundation.add(curb);

      // Corner carved stone post (角望柱) & stair cheek block (抱鼓垂带)
      const cornerPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, curbH + 0.12, 0.14),
        copeMat,
      );
      cornerPost.position.set(sx * (effW / 2 + terracePad * 0.46), plinthH + (curbH + 0.12) / 2, frontEdgeZ);
      const cheekPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, curbH + 0.1, 0.14),
        copeMat,
      );
      cheekPost.position.set(sx * (stepW / 2 + 0.08), plinthH + (curbH + 0.1) / 2, frontEdgeZ);
      parts.foundation.add(cornerPost, cheekPost);
    }

    // Front stone steps (踏跺)
    const stepCount = isGrand ? 4 : 3;
    for (let s = 0; s < stepCount; s++) {
      const sh = plinthH * ((stepCount - s) / stepCount);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(stepW, sh, 0.28),
        stoneMat,
      );
      step.position.set(0, sh / 2, effD / 2 + terracePad * 0.5 + s * 0.24 + 0.12);
      parts.foundation.add(step);
    }
  }

  // --- TIMBER COLUMNS, CRESCENT BEAMS (月梁) & BRACKETS (雀替) ---
  const colsX =
    effW >= 6.8
      ? [-effW / 2, -effW / 4, 0, effW / 4, effW / 2]
      : effW >= 4.8
        ? [-effW / 2, -effW / 6, effW / 6, effW / 2]
        : [-effW / 2, 0, effW / 2];
  const colsZ = [-effD / 2, effD / 2];
  for (const cx of colsX) {
    for (const cz of colsZ) {
      addColumnWithPlinth(
        parts.foundation,
        parts.timber,
        cx,
        cz,
        plinthH,
        wallH,
        0.105,
        timberMat,
        stoneMat,
      );
    }
  }
  if (effD >= 3.4) {
    for (const cx of [-effW / 2, effW / 2]) {
      addColumnWithPlinth(
        parts.foundation,
        parts.timber,
        cx,
        0,
        plinthH,
        wallH,
        0.1,
        timberMat,
        stoneMat,
      );
    }
  }

  const beamY = plinthH + wallH - 0.1;
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(effW + 0.24, 0.18, 0.16), timberMat);
  frontBeam.position.set(0, beamY, effD / 2);
  const backBeam = frontBeam.clone();
  backBeam.position.z = -effD / 2;
  const leftBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, effD + 0.24), timberMat);
  leftBeam.position.set(-effW / 2, beamY, 0);
  const rightBeam = leftBeam.clone();
  rightBeam.position.x = effW / 2;
  parts.timber.add(frontBeam, backBeam, leftBeam, rightBeam);

  // Carved crescent tie beams (月梁) + column-beam brackets (雀替)
  for (const cx of colsX) {
    addCrescentBeam(parts.timber, cx, beamY - 0.12, 0, effD - 0.1, Math.PI / 2, timberMat, 0.14, 0.15);
  }
  for (let i = 0; i < colsX.length - 1; i++) {
    const lx = colsX[i];
    const rx = colsX[i + 1];
    for (const cz of colsZ) {
      addQueTiBracket(parts.timber, lx, beamY - 0.08, cz, 0, timberMat, isGrand ? 1.15 : 0.95);
      addQueTiBracket(parts.timber, rx, beamY - 0.08, cz, Math.PI, timberMat, isGrand ? 1.15 : 0.95);
    }
  }

  // Stepped eaves brackets (斗拱) above perimeter columns beneath the eave beam
  const shouldMountDougong = opts.defaultDougong
    ? el.hasDougong !== false
    : el.hasDougong === true;
  if (shouldMountDougong) {
    const dougongScale = isGrand ? 1.12 : 0.96;
    for (const cx of colsX) {
      for (const cz of colsZ) {
        addDougongBracket(
          parts.timber,
          cx,
          beamY + 0.01,
          cz,
          cz > 0 ? 0 : Math.PI,
          timberMat,
          dougongScale,
        );
      }
    }
    if (effD >= 3.4) {
      for (const cx of [-effW / 2, effW / 2]) {
        addDougongBracket(
          parts.timber,
          cx,
          beamY + 0.01,
          0,
          cx > 0 ? Math.PI / 2 : -Math.PI / 2,
          timberMat,
          dougongScale,
        );
      }
    }
  }

  // Hanging eave lanterns
  addHangingLantern(parts.timber, -effW * 0.36, beamY - 0.08, effD / 2 + 0.28, 0.9);
  addHangingLantern(parts.timber, effW * 0.36, beamY - 0.08, effD / 2 + 0.28, 0.9);

  // Calligraphy plaque under front eaves
  const plaqueLabel = el.plaqueText || el.label || el.name;
  addPlaqueBoard(
    parts,
    plaqueLabel,
    0,
    beamY - 0.24,
    effD / 2 + 0.16,
    Math.min(1.9, effW * 0.38),
    0.52,
    0,
  );

  // Vertical carved wooden couplets (楹联) flanking the front central bay
  if (opts.allowCouplets && el.coupletUpper && el.coupletLower) {
    const cX =
      colsX.length === 4 || colsX.length === 5
        ? Math.abs(colsX[1])
        : effW * 0.28;
    addCoupletBoards(
      parts,
      el.coupletUpper,
      el.coupletLower,
      -cX,
      cX,
      plinthH + wallH * 0.52,
      effD / 2 + 0.13,
      0,
      Math.min(1.55, wallH * 0.56),
    );
  }

  // --- SEE-THROUGH LATTICE DOORS (格扇) & WHITEWASHED WALLS ---
  const insetW = effW - 0.28;
  const insetD = effD - 0.28;
  const panelY = plinthH + (wallH - 0.2) / 2;

  if (opts.openFront) {
    // Open waterside lounge with S-curved Meirenkao seating on 3 sides and see-through back lattice screen
    addLatticePanel(
      parts.lattice,
      insetW,
      wallH - 0.22,
      0,
      panelY,
      -effD / 2 + 0.08,
      0,
      latticePattern,
      timberMat,
      timberFinish,
      { seeThrough: true },
    );
    addMeirenkaoSegment(parts.timber, -effW / 2 + 0.2, effD / 2, -0.75, effD / 2, plinthH, timberMat);
    addMeirenkaoSegment(parts.timber, 0.75, effD / 2, effW / 2 - 0.2, effD / 2, plinthH, timberMat);
    addMeirenkaoSegment(parts.timber, -effW / 2, -effD / 2 + 0.2, -effW / 2, effD / 2 - 0.2, plinthH, timberMat);
    addMeirenkaoSegment(parts.timber, effW / 2, effD / 2 - 0.2, effW / 2, -effD / 2 + 0.2, plinthH, timberMat);
  } else {
    // Front & back classic full-height see-through 格扇 doors
    addLatticePanel(
      parts.lattice,
      insetW,
      wallH - 0.22,
      0,
      panelY,
      effD / 2 - 0.05,
      0,
      latticePattern,
      timberMat,
      timberFinish,
      { seeThrough: true },
    );
    addLatticePanel(
      parts.lattice,
      insetW,
      wallH - 0.22,
      0,
      panelY,
      -effD / 2 + 0.05,
      Math.PI,
      latticePattern,
      timberMat,
      timberFinish,
      { seeThrough: true },
    );

    if (opts.openFourSides) {
      // 四面厅 (e.g. 远香堂): translucent/open lattice doors on left & right sides too!
      for (const dir of [-1, 1]) {
        addLatticePanel(
          parts.lattice,
          insetD,
          wallH - 0.22,
          dir * (effW / 2 - 0.05),
          panelY,
          0,
          dir > 0 ? Math.PI / 2 : -Math.PI / 2,
          latticePattern,
          timberMat,
          timberFinish,
          { seeThrough: true },
        );
      }
    } else {
      for (const dir of [-1, 1]) {
        const sideWall = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, wallH - 0.15, insetD),
          plasterMat,
        );
        sideWall.position.set(dir * (effW / 2 - 0.05), panelY, 0);
        parts.lattice.add(sideWall);

        addLatticePanel(
          parts.lattice,
          insetD * 0.56,
          wallH * 0.55,
          dir * (effW / 2 + 0.05),
          plinthH + wallH * 0.54,
          0,
          dir > 0 ? Math.PI / 2 : -Math.PI / 2,
          latticePattern,
          timberMat,
          timberFinish,
          { seeThrough: true, skipSkirt: true },
        );
      }
    }

    if (opts.isMandarin) {
      // Central ornamental carved partition screen (花罩) leaving central sightline open
      const archWidth = insetW * 0.92;
      addLatticePanel(
        parts.lattice,
        archWidth * 0.3,
        wallH - 0.25,
        -archWidth * 0.35,
        panelY,
        0,
        0,
        'begonia',
        timberMat,
        timberFinish,
        { seeThrough: true },
      );
      addLatticePanel(
        parts.lattice,
        archWidth * 0.3,
        wallH - 0.25,
        archWidth * 0.35,
        panelY,
        0,
        0,
        'begonia',
        timberMat,
        timberFinish,
        { seeThrough: true },
      );
      addLatticePanel(
        parts.lattice,
        archWidth * 0.4,
        (wallH - 0.25) * 0.32,
        0,
        plinthH + wallH - 0.55,
        0,
        0,
        'begonia',
        timberMat,
        timberFinish,
        { seeThrough: true, skipSkirt: true },
      );
    }
  }

  // --- DOUBLE STORY OR GRAND DOUBLE-EAVE COURTYARD HALL ---
  if (opts.doubleStory || isGrand) {
    const lowerRoofBaseY = plinthH + wallH;
    buildCurvedRectRoof(
      parts.roof,
      effW + 1.55,
      effD + 1.55,
      isGrand ? 0.82 : 0.72,
      lowerRoofBaseY - 0.12,
      'xieshan',
      plasterMat,
      timberMat,
      tileMat,
      ridgeMat,
      snowMat,
    );

    const f2Y = lowerRoofBaseY + (isGrand ? 0.55 : 0.28);
    const f2W = effW * (isGrand ? 0.82 : 0.86);
    const f2D = effD * (isGrand ? 0.8 : 0.84);
    const f2H = wallH * (isGrand ? 0.55 : 0.86);

    if (!isGrand) {
      const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.65, 0.14, f2D + 0.65), timberMat);
      floorDeck.position.y = f2Y;
      parts.timber.add(floorDeck);

      const railH = 0.62;
      const rF = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.62, 0.06, 0.06), timberMat);
      rF.position.set(0, f2Y + railH, f2D / 2 + 0.3);
      const rB = rF.clone();
      rB.position.z = -(f2D / 2 + 0.3);
      const rL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, f2D + 0.62), timberMat);
      rL.position.set(-(f2W / 2 + 0.3), f2Y + railH, 0);
      const rR = rL.clone();
      rR.position.x = f2W / 2 + 0.3;
      parts.timber.add(rF, rB, rL, rR);
    }

    for (const cx of [-f2W / 2, 0, f2W / 2]) {
      for (const cz of [-f2D / 2, f2D / 2]) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.095, f2H, 10),
          timberMat,
        );
        col.position.set(cx, f2Y + f2H / 2, cz);
        parts.timber.add(col);
        if (shouldMountDougong) {
          addDougongBracket(
            parts.timber,
            cx,
            f2Y + f2H - 0.08,
            cz,
            cz > 0 ? 0 : Math.PI,
            timberMat,
            0.84,
          );
        }
      }
    }

    addLatticePanel(
      parts.lattice,
      f2W - 0.16,
      f2H - 0.15,
      0,
      f2Y + f2H / 2,
      f2D / 2 - 0.04,
      0,
      latticePattern,
      timberMat,
      timberFinish,
      { seeThrough: true, skipSkirt: isGrand },
    );
    addLatticePanel(
      parts.lattice,
      f2W - 0.16,
      f2H - 0.15,
      0,
      f2Y + f2H / 2,
      -f2D / 2 + 0.04,
      Math.PI,
      latticePattern,
      timberMat,
      timberFinish,
      { seeThrough: true, skipSkirt: isGrand },
    );
    for (const dir of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.15, f2H - 0.1, f2D - 0.1), plasterMat);
      sw.position.set(dir * (f2W / 2 - 0.04), f2Y + f2H / 2, 0);
      parts.lattice.add(sw);
    }

    buildCurvedRectRoof(
      parts.roof,
      f2W + 1.65,
      f2D + 1.65,
      roofH,
      f2Y + f2H - 0.05,
      roofStyle,
      plasterMat,
      timberMat,
      tileMat,
      ridgeMat,
      snowMat,
    );
  } else {
    buildCurvedRectRoof(
      parts.roof,
      effW + 1.6,
      effD + 1.6,
      roofH,
      plinthH + wallH - 0.06,
      roofStyle,
      plasterMat,
      timberMat,
      tileMat,
      ridgeMat,
      snowMat,
    );
  }

  enableShadows(parts.root);
  return parts.root;
}

function buildPolygonalPavilion(el: GardenElement, sides: 4 | 6): THREE.Group {
  if (el.visualVariant === 'subo_geometric') {
    return buildSuboGeometricBuilding(el, true, 3.2, 3.2, 2.5);
  }
  if (el.visualVariant === 'pagoda') {
    return buildClassicalPagoda(el, sides === 4 ? 4 : 8);
  }

  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const timberFinish = el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut';
  const timberMat = createTimberMaterial(timberFinish);
  const stoneMat = createStoneMaterial();
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const radius = sides === 6 ? 1.85 : 1.75;
  const plinthH = 0.42;
  const colH = 2.45;
  const roofH = sides === 6 ? 1.78 : 1.68;

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + 0.35, radius + 0.48, plinthH, sides),
    stoneMat,
  );
  plinth.position.y = plinthH / 2;
  plinth.rotation.y = Math.PI / sides;
  parts.foundation.add(plinth);

  // Carved pale Qing-stone coping rim & low terrace balustrade curb (台明压顶石栏)
  const copeMat = createStoneMaterial(0xe0e3e4);
  const plinthCap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + 0.42, radius + 0.44, 0.07, sides),
    copeMat,
  );
  plinthCap.position.y = plinthH - 0.02;
  plinthCap.rotation.y = Math.PI / sides;
  parts.foundation.add(plinthCap);

  const rimR = radius + 0.36;
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const a1 = ((i + 1) / sides) * Math.PI * 2 + Math.PI / sides;
    const x0 = Math.cos(a0) * rimR;
    const z0 = Math.sin(a0) * rimR;
    const x1 = Math.cos(a1) * rimR;
    const z1 = Math.sin(a1) * rimR;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.11), copeMat);
    post.position.set(x0, plinthH + 0.12, z0);
    parts.foundation.add(post);

    const midZ = (z0 + z1) * 0.5;
    if (midZ < radius * 0.72) {
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, segLen), copeMat);
      curb.position.set((x0 + x1) * 0.5, plinthH + 0.075, midZ);
      curb.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      parts.foundation.add(curb);
    }
  }

  const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, plinthH * 0.5, 0.46), stoneMat);
  step.position.set(0, plinthH * 0.25, radius + 0.45);
  parts.foundation.add(step);

  const corners: [number, number][] = [];
  for (let i = 0; i < sides; i++) {
    const ang = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const cx = Math.cos(ang) * (radius - 0.08);
    const cz = Math.sin(ang) * (radius - 0.08);
    corners.push([cx, cz]);
    addColumnWithPlinth(
      parts.foundation,
      parts.timber,
      cx,
      cz,
      plinthH,
      colH,
      0.095,
      timberMat,
      stoneMat,
    );
    if (el.hasDougong !== false) {
      addDougongBracket(
        parts.timber,
        cx,
        plinthH + colH - 0.04,
        cz,
        Math.atan2(cx, cz),
        timberMat,
        0.86,
      );
    }
  }

  const valanceTex = getLatticeTexture(
    el.latticePattern ?? catalog.defaultLatticePattern ?? 'swastika',
    true,
  );
  const valanceMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: valanceTex,
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      color: TIMBER_HEX[timberFinish],
      roughness: 0.65,
    }),
    0.1,
  );

  for (let i = 0; i < sides; i++) {
    const [x1, z1] = corners[i];
    const [x2, z2] = corners[(i + 1) % sides];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(x2 - x1, z2 - z1);

    addCrescentBeam(
      parts.timber,
      (x1 + x2) / 2,
      plinthH + colH - 0.1,
      (z1 + z2) / 2,
      len + 0.08,
      ang + Math.PI / 2,
      timberMat,
      0.13,
      0.08,
    );

    const valance = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.16, 0.34), valanceMat);
    valance.position.set((x1 + x2) / 2, plinthH + colH - 0.32, (z1 + z2) / 2);
    valance.rotation.y = ang + Math.PI / 2;
    parts.lattice.add(valance);

    const midZ = (z1 + z2) / 2;
    if (midZ < radius * 0.65) {
      addMeirenkaoSegment(parts.timber, x1, z1, x2, z2, plinthH, timberMat);
    }
  }

  addHangingLantern(parts.timber, 0, plinthH + colH - 0.1, 0, 1.05);
  addPlaqueBoard(
    parts,
    el.plaqueText || el.label || el.name,
    0,
    plinthH + colH - 0.24,
    radius + 0.08,
    1.28,
    0.44,
    0,
  );

  const roofStyle = el.roofStyle ?? 'zuanjian';
  if (sides === 4 && roofStyle !== 'zuanjian') {
    const plasterMat = createPlasterMaterial();
    buildCurvedRectRoof(
      parts.roof,
      radius * 2.18,
      radius * 2.18,
      roofH * 0.9,
      plinthH + colH - 0.05,
      roofStyle,
      plasterMat,
      timberMat,
      tileMat,
      ridgeMat,
      snowMat,
    );
  } else {
    buildPolygonalZuanjianRoof(
      parts.roof,
      sides,
      radius + 0.86,
      roofH,
      plinthH + colH - 0.05,
      timberMat,
      tileMat,
      ridgeMat,
      snowMat,
    );
  }

  enableShadows(parts.root);
  return parts.root;
}

/** Fan-shaped pavilion (扇面亭, e.g. 与谁同坐轩) */
function buildFanPavilion(el: GardenElement): THREE.Group {
  if (el.visualVariant === 'subo_geometric') {
    return buildSuboGeometricBuilding(el, true, 3.6, 2.6, 2.4);
  }
  const parts = createStructuralContainer();
  const timberMat = createTimberMaterial(el.timberFinish ?? 'chestnut');
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const innerR = 1.05;
  const outerR = 2.85;
  const arcHalf = Math.PI * 0.34;
  const plinthH = 0.4;
  const colH = 2.35;

  const fanShape = new THREE.Shape();
  const segs = 16;
  for (let i = 0; i <= segs; i++) {
    const a = -arcHalf + (i / segs) * arcHalf * 2;
    const x = Math.sin(a) * outerR;
    const y = Math.cos(a) * outerR;
    if (i === 0) fanShape.moveTo(x, y);
    else fanShape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = -arcHalf + (i / segs) * arcHalf * 2;
    fanShape.lineTo(Math.sin(a) * innerR, Math.cos(a) * innerR);
  }
  fanShape.closePath();

  const baseGeo = new THREE.ExtrudeGeometry(fanShape, { depth: plinthH, bevelEnabled: false });
  baseGeo.rotateX(Math.PI / 2);
  const plinth = new THREE.Mesh(baseGeo, stoneMat);
  plinth.position.set(0, plinthH, -1.65);
  parts.foundation.add(plinth);

  const fanAngles = [-arcHalf * 0.9, -arcHalf * 0.3, arcHalf * 0.3, arcHalf * 0.9];
  for (const a of fanAngles) {
    for (const r of [innerR + 0.14, outerR - 0.18]) {
      const cx = Math.sin(a) * r;
      const cz = Math.cos(a) * r - 1.65;
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, plinthH, colH, 0.085, timberMat, stoneMat);
    }
  }

  const backSegs = 10;
  for (let i = 0; i < backSegs; i++) {
    const a0 = -arcHalf * 0.92 + (i / backSegs) * arcHalf * 1.84;
    const a1 = -arcHalf * 0.92 + ((i + 1) / backSegs) * arcHalf * 1.84;
    const x0 = Math.sin(a0) * (innerR + 0.12);
    const z0 = Math.cos(a0) * (innerR + 0.12) - 1.65;
    const x1 = Math.sin(a1) * (innerR + 0.12);
    const z1 = Math.cos(a1) * (innerR + 0.12) - 1.65;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    const segWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, i >= 3 && i <= 6 ? colH * 0.45 : colH, len + 0.04),
      plasterMat,
    );
    segWall.position.set(
      (x0 + x1) / 2,
      plinthH + (i >= 3 && i <= 6 ? colH * 0.225 : colH / 2),
      (z0 + z1) / 2,
    );
    segWall.rotation.y = ang;
    parts.lattice.add(segWall);
  }

  // Front curved S-profile Meirenkao along outer fan rim
  for (let i = 0; i < 3; i++) {
    const a0 = fanAngles[i];
    const a1 = fanAngles[i + 1];
    if (i === 1) continue; // center open entry
    addMeirenkaoSegment(
      parts.timber,
      Math.sin(a0) * (outerR - 0.18),
      Math.cos(a0) * (outerR - 0.18) - 1.65,
      Math.sin(a1) * (outerR - 0.18),
      Math.cos(a1) * (outerR - 0.18) - 1.65,
      plinthH,
      timberMat,
    );
  }

  const buildFanRoofGeo = (yOff: number, pad: number): THREE.BufferGeometry => {
    const rSteps = 10;
    const aSteps = 18;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const r0 = innerR - pad * 0.45;
    const r1 = outerR + pad;
    const aSpan = arcHalf + 0.12;

    for (let ri = 0; ri <= rSteps; ri++) {
      const rt = ri / rSteps;
      const r = r0 + (r1 - r0) * rt;
      const arch = Math.sin(rt * Math.PI);
      const baseRise = arch * 0.95;
      for (let ai = 0; ai <= aSteps; ai++) {
        const at = ai / aSteps;
        const ang = -aSpan + at * aSpan * 2;
        const edgeBoost = Math.pow(Math.abs(at * 2 - 1), 2.5);
        const cornerLift = edgeBoost * 0.28 + Math.pow(Math.abs(rt * 2 - 1), 3) * 0.16;
        const x = Math.sin(ang) * r;
        const z = Math.cos(ang) * r - 1.65;
        positions.push(x, plinthH + colH + baseRise + cornerLift + yOff, z);
        uvs.push(at * 3, rt * 2);
      }
    }
    const stride = aSteps + 1;
    for (let ri = 0; ri < rSteps; ri++) {
      for (let ai = 0; ai < aSteps; ai++) {
        const a = ri * stride + ai;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  parts.roof.add(new THREE.Mesh(buildFanRoofGeo(0, 0.55), tileMat));
  parts.roof.add(new THREE.Mesh(buildFanRoofGeo(-0.06, 0.5), timberMat));
  const snow = new THREE.Mesh(buildFanRoofGeo(0.04, 0.48), snowMat);
  snow.userData.winterSnow = true;
  snow.visible = false;
  parts.roof.add(snow);

  const spinePts: THREE.Vector3[] = [];
  const midR = (innerR + outerR) / 2;
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const ang = -(arcHalf + 0.1) + t * (arcHalf + 0.1) * 2;
    const lift = Math.pow(Math.abs(t * 2 - 1), 2.5) * 0.28;
    spinePts.push(new THREE.Vector3(Math.sin(ang) * midR, plinthH + colH + 0.99 + lift, Math.cos(ang) * midR - 1.65));
  }
  parts.roof.add(
    new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spinePts), 14, 0.055, 6, false), ridgeMat),
  );

  addPlaqueBoard(parts, el.plaqueText || el.label || '与谁同坐', 0, plinthH + colH - 0.18, outerR - 1.55, 1.32, 0.44, 0);
  addHangingLantern(parts.timber, 0, plinthH + colH - 0.1, (innerR + outerR) / 2 - 1.65, 0.9);

  enableShadows(parts.root);
  return parts.root;
}

/** Half Pavilion backing a white wall (依壁半亭) */
function buildHalfPavilion(el: GardenElement): THREE.Group {
  if (el.visualVariant === 'subo_geometric') {
    return buildSuboGeometricBuilding(el, true, 3.0, 1.8, 2.4);
  }
  const parts = createStructuralContainer();
  const timberMat = createTimberMaterial(el.timberFinish ?? 'chestnut');
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const w = 3.0;
  const d = 1.65;
  const plinthH = 0.36;
  const colH = 2.4;

  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, plinthH, d + 0.3), stoneMat);
  base.position.y = plinthH / 2;
  parts.foundation.add(base);

  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, colH + 0.5, 0.26), plasterMat);
  rearWall.position.set(0, plinthH + (colH + 0.5) / 2, -d / 2);
  parts.lattice.add(rearWall);

  for (const cx of [-w / 2 + 0.1, w / 2 - 0.1]) {
    addColumnWithPlinth(parts.foundation, parts.timber, cx, d / 2 - 0.1, plinthH, colH, 0.09, timberMat, stoneMat);
  }
  addCrescentBeam(parts.timber, 0, plinthH + colH - 0.1, d / 2 - 0.1, w, 0, timberMat, 0.14, 0.1);
  addQueTiBracket(parts.timber, -w / 2 + 0.1, plinthH + colH - 0.08, d / 2 - 0.1, 0, timberMat);
  addQueTiBracket(parts.timber, w / 2 - 0.1, plinthH + colH - 0.08, d / 2 - 0.1, Math.PI, timberMat);

  addMeirenkaoSegment(parts.timber, -w / 2 + 0.1, -d / 2 + 0.15, -w / 2 + 0.1, d / 2 - 0.15, plinthH, timberMat);
  addMeirenkaoSegment(parts.timber, w / 2 - 0.1, d / 2 - 0.15, w / 2 - 0.1, -d / 2 + 0.15, plinthH, timberMat);
  addPlaqueBoard(parts, el.plaqueText || el.label || el.name, 0, plinthH + colH - 0.22, d / 2 + 0.08, 1.25, 0.42, 0);
  addHangingLantern(parts.timber, 0, plinthH + colH - 0.1, 0, 0.85);

  buildCurvedRectRoof(
    parts.roof,
    w + 1.2,
    d + 1.1,
    1.15,
    plinthH + colH - 0.06,
    el.roofStyle ?? 'xieshan',
    plasterMat,
    timberMat,
    tileMat,
    ridgeMat,
    snowMat,
  );
  enableShadows(parts.root);
  return parts.root;
}

/** Stone Boat / Land Boat (旱舫·石舫, e.g. 拙政园香洲, 退思园闹红一舸) */
function buildStoneBoat(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const timberFinish = el.timberFinish ?? 'nanmu';
  const timberMat = createTimberMaterial(timberFinish);
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0xc8cfd2);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();
  const latticePattern = el.latticePattern ?? 'begonia';

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-3.4, -1.25);
  hullShape.lineTo(1.85, -1.25);
  hullShape.quadraticCurveTo(3.2, -1.0, 3.85, 0);
  hullShape.quadraticCurveTo(3.2, 1.0, 1.85, 1.25);
  hullShape.lineTo(-3.4, 1.25);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, stoneMat);
  hull.position.y = 0.48;
  parts.foundation.add(hull);

  const deckY = 0.54;
  const prowGuard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 1.5), stoneMat);
  prowGuard.position.set(2.95, deckY + 0.24, 0);
  parts.foundation.add(prowGuard);

  const cabinColsX = [-2.9, -1.35, 0.2, 1.75];
  for (const cx of cabinColsX) {
    const h = cx < -1.1 ? 3.05 : 2.3;
    for (const cz of [-1.05, 1.05]) {
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, deckY, h, 0.08, timberMat, stoneMat);
    }
  }

  addMeirenkaoSegment(parts.timber, 0.2, 1.05, 1.75, 1.05, deckY, timberMat);
  addMeirenkaoSegment(parts.timber, 1.75, -1.05, 0.2, -1.05, deckY, timberMat);

  addLatticePanel(parts.lattice, 1.45, 2.05, -0.58, deckY + 1.05, 1.02, 0, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, 1.45, 2.05, -0.58, deckY + 1.05, -1.02, Math.PI, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, 1.45, 2.75, -2.12, deckY + 1.4, 1.02, 0, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, 1.45, 2.75, -2.12, deckY + 1.4, -1.02, Math.PI, latticePattern, timberMat, timberFinish, { seeThrough: true });

  const sternWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 2.05), plasterMat);
  sternWall.position.set(-2.95, deckY + 1.45, 0);
  parts.lattice.add(sternWall);

  const frontRoofWrap = new THREE.Group();
  frontRoofWrap.position.set(0.32, 0, 0);
  buildCurvedRectRoof(frontRoofWrap, 3.9, 2.85, 0.88, deckY + 2.25, 'juanpeng', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
  parts.roof.add(frontRoofWrap);

  const sternRoofWrap = new THREE.Group();
  sternRoofWrap.position.set(-2.12, 0, 0);
  buildCurvedRectRoof(sternRoofWrap, 2.45, 2.95, 1.12, deckY + 3.0, 'xieshan', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
  parts.roof.add(sternRoofWrap);

  addPlaqueBoard(parts, el.plaqueText || el.label || '香洲', 1.85, deckY + 2.05, 0, 1.25, 0.42, Math.PI / 2);
  addHangingLantern(parts.timber, 2.2, deckY + 2.15, 0, 0.9);

  enableShadows(parts.root);
  return parts.root;
}

/**
 * Gracefully arched covered water corridor-bridge (e.g. 拙政园 小飞虹):
 * - Slim Qing-stone piers descending into the pond
 * - Gently parabolically arched timber bridge deck & curved vermilion fascia
 * - Ornate delicate carved vermilion fretwork balustrades following the arch
 * - Slender timber columns + dark carved hanging filigree frieze (挂落) under curved eaves
 * - Doubly-curved arched dark-tile Juanpeng roof with exposed rafters & drip-eave bead
 * - Tasteful smaller recessed plaque tucked beneath the central inner eave beam (0.68× scale)
 */
function buildArchedWaterCorridor(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const labelBlob = `${el.name ?? ''} ${el.label ?? ''} ${el.plaqueText ?? ''}`;
  const isFeihong = /飞虹|廊桥|桥/.test(labelBlob);

  const timberFinish = el.timberFinish ?? catalog.defaultTimberFinish ?? 'vermilion';
  const railTimberMat = createTimberMaterial(isFeihong ? 'vermilion' : timberFinish);
  // Real 小飞虹 features dark chestnut-lacquered columns & upper carved 挂落 paired with glowing vermilion balustrades!
  const structTimberMat = createTimberMaterial(isFeihong ? 'chestnut' : timberFinish);
  const stoneMat = createStoneMaterial(0xc6cbcd);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const span = isFeihong ? 7.6 : 6.4;
  const halfSpan = span / 2;
  const width = isFeihong ? 2.05 : 1.92;
  const halfW = width / 2;
  const deckBaseY = 0.52;
  const archRise = isFeihong ? 0.52 : 0.36;
  const colH = 2.24;

  const archY = (x: number): number => {
    const nx = Math.min(1, Math.abs(x) / halfSpan);
    return deckBaseY + (1 - nx * nx) * archRise;
  };

  // Helper to build a curved extruded ribbon beam in the XY plane extruded along Z
  const buildArchedStripGeo = (
    x0: number,
    x1: number,
    yOffBot: number,
    yOffTop: number,
    depthZ: number,
    segs = 20,
  ): THREE.BufferGeometry => {
    const sh = new THREE.Shape();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = x0 + (x1 - x0) * t;
      const y = archY(x) + yOffBot;
      if (i === 0) sh.moveTo(x, y);
      else sh.lineTo(x, y);
    }
    for (let i = segs; i >= 0; i--) {
      const t = i / segs;
      const x = x0 + (x1 - x0) * t;
      sh.lineTo(x, archY(x) + yOffTop);
    }
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: depthZ, bevelEnabled: false });
    geo.translate(0, 0, -depthZ / 2);
    geo.computeVertexNormals();
    return geo;
  };

  // Helper to build a curved vertical alpha-tested fretwork quad strip along a bay [x0..x1]
  const buildArchedFretStripGeo = (
    x0: number,
    x1: number,
    yOffBot: number,
    yOffTop: number,
    zPos: number,
    uRepeat: number,
    segs = 8,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = x0 + (x1 - x0) * t;
      const ay = archY(x);
      positions.push(x, ay + yOffBot, zPos);
      uvs.push(t * uRepeat, 0);
      positions.push(x, ay + yOffTop, zPos);
      uvs.push(t * uRepeat, 1);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // --- 1. SLIM STONE PIERS & CAP LINTELS DESCENDING INTO POND (Aligned beneath 4 column pairs = 3 bays!) ---
  const colXs = [-halfSpan * 0.92, -halfSpan * 0.34, halfSpan * 0.34, halfSpan * 0.92];
  for (const px of colXs) {
    const topY = archY(px) - 0.13;
    const pierH = topY + 0.92;
    const isInner = Math.abs(px) < halfSpan * 0.6;
    const pierW = isInner ? 0.21 : 0.26;
    for (const pz of [-halfW * 0.78, halfW * 0.78]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(pierW, pierH, pierW), stoneMat);
      pier.position.set(px, topY - pierH / 2, pz);
      parts.foundation.add(pier);
    }
    // Transverse stone lintel cap supporting arched bridge stringers
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(pierW + 0.06, 0.12, width + 0.08),
      stoneMat,
    );
    lintel.position.set(px, topY - 0.06, 0);
    parts.foundation.add(lintel);
  }

  // --- 2. ARCHED TIMBER DECK & CURVED VERMILION SIDE FASCIA BEAMS ---
  const deckGeo = buildArchedStripGeo(-halfSpan, halfSpan, -0.14, 0.0, width + 0.04, 24);
  parts.foundation.add(new THREE.Mesh(deckGeo, structTimberMat));

  const fasciaGeo = buildArchedStripGeo(-halfSpan - 0.04, halfSpan + 0.04, -0.18, 0.04, 0.075, 24);
  const trimBeadGeo = buildArchedStripGeo(-halfSpan - 0.04, halfSpan + 0.04, -0.21, -0.16, 0.095, 24);
  for (const side of [-1, 1]) {
    const fascia = new THREE.Mesh(fasciaGeo, railTimberMat);
    fascia.position.z = side * (halfW + 0.02);
    const trimBead = new THREE.Mesh(trimBeadGeo, structTimberMat);
    trimBead.position.z = side * (halfW + 0.025);
    parts.timber.add(fascia, trimBead);
  }

  // --- 3. SLENDER COLUMNS (3 Open Bays, Center Bay Open for Plaque!), ARCHED EAVE BEAMS & CRESCENT BEAMS ---
  for (const cx of colXs) {
    const baseY = archY(cx);
    for (const cz of [-halfW, halfW]) {
      addColumnWithPlinth(
        parts.foundation,
        parts.timber,
        cx,
        cz,
        baseY,
        colH,
        0.066,
        structTimberMat,
        stoneMat,
      );
    }
    addCrescentBeam(
      parts.timber,
      cx,
      baseY + colH - 0.11,
      0,
      width,
      Math.PI / 2,
      structTimberMat,
      0.1,
      0.09,
    );
  }

  // Curved arched longitudinal eave beams (弧形檐枋)
  const eaveBeamGeo = buildArchedStripGeo(-halfSpan, halfSpan, colH - 0.13, colH - 0.01, 0.11, 24);
  const subEaveGeo = buildArchedStripGeo(-halfSpan, halfSpan, colH - 0.46, colH - 0.42, 0.045, 24);
  for (const side of [-1, 1]) {
    const eaveBeam = new THREE.Mesh(eaveBeamGeo, structTimberMat);
    eaveBeam.position.z = side * halfW;
    const subEave = new THREE.Mesh(subEaveGeo, structTimberMat);
    subEave.position.z = side * halfW;
    parts.timber.add(eaveBeam, subEave);
  }

  // --- 4. CARVED OPENWORK HANGING-LATTICE FRIEZE (挂落) & VERMILION FRETWORK BALUSTRADES ---
  const filigreeTex = getLatticeTexture(el.latticePattern ?? 'swastika', true);
  const hangingLatticeMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: filigreeTex,
      transparent: true,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      color: isFeihong ? 0x3b2116 : TIMBER_HEX[timberFinish],
      roughness: 0.62,
    }),
    0.1,
  );

  const railFretTex = getLatticeTexture('swastika', true);
  const railFretMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: railFretTex,
      transparent: true,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      color: isFeihong ? 0xa3261d : TIMBER_HEX[timberFinish],
      roughness: 0.48,
    }),
    0.12,
  );

  // Curved continuous delicate vermilion handrails & lower curb rails (寻杖 / 横枋 / 地栿)
  const railSpanHalf = halfSpan * 0.92;
  const topHandrailGeo = buildArchedStripGeo(-railSpanHalf, railSpanHalf, 0.81, 0.865, 0.068, 24);
  const upperRailGeo = buildArchedStripGeo(-railSpanHalf, railSpanHalf, 0.69, 0.725, 0.044, 24);
  const botCurbGeo = buildArchedStripGeo(-railSpanHalf, railSpanHalf, 0.07, 0.125, 0.052, 24);
  const innerBenchGeo = buildArchedStripGeo(-railSpanHalf + 0.04, railSpanHalf - 0.04, 0.4, 0.445, 0.24, 24);

  for (const side of [-1, 1]) {
    const zRail = side * (halfW - 0.01);
    const topHand = new THREE.Mesh(topHandrailGeo, railTimberMat);
    topHand.position.z = zRail;
    const upRail = new THREE.Mesh(upperRailGeo, railTimberMat);
    upRail.position.z = zRail;
    const botCurb = new THREE.Mesh(botCurbGeo, railTimberMat);
    botCurb.position.z = zRail;
    // Sleek inward bench plank tucked inside the vermilion fretwork balustrade
    const bench = new THREE.Mesh(innerBenchGeo, railTimberMat);
    bench.position.z = side * (halfW - 0.16);
    parts.timber.add(topHand, upRail, botCurb, bench);
  }

  for (let i = 0; i < colXs.length - 1; i++) {
    const x0 = colXs[i] + 0.06;
    const x1 = colXs[i + 1] - 0.06;
    const bayLen = x1 - x0;

    for (const side of [-1, 1]) {
      const zSide = side * halfW;

      // Delicate arched carved wooden 挂落 filigree under eave beam
      const guaGeo = buildArchedFretStripGeo(x0, x1, colH - 0.44, colH - 0.12, zSide, Math.max(1.5, bayLen * 0.9), 6);
      parts.lattice.add(new THREE.Mesh(guaGeo, hangingLatticeMat));

      // Corner bracket spandrels (雀替) tucked under arched eave beam
      addQueTiBracket(parts.timber, colXs[i], archY(colXs[i]) + colH - 0.11, zSide, 0, structTimberMat, 0.62);
      addQueTiBracket(parts.timber, colXs[i + 1], archY(colXs[i + 1]) + colH - 0.11, zSide, Math.PI, structTimberMat, 0.62);

      // Ornate carved vermilion fretwork balustrade panel along arched bay
      const railGeo = buildArchedFretStripGeo(x0, x1, 0.12, 0.7, zSide - side * 0.01, Math.max(1.8, bayLen * 1.15), 8);
      parts.lattice.add(new THREE.Mesh(railGeo, railFretMat));

      // Slender vertical vermilion baluster stiles subdividing each bay into crisp delicate panels
      const subDivs = 3;
      for (let s = 1; s < subDivs; s++) {
        const sx = x0 + (s / subDivs) * bayLen;
        const ay = archY(sx);
        const stile = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.74, 0.034), railTimberMat);
        stile.position.set(sx, ay + 0.45, zSide - side * 0.01);
        parts.timber.add(stile);
      }
      // Subtle 3D mid horizontal bar in upper window band between handrail & upper sub-rail
      const postCount = 5;
      for (let p = 1; p < postCount; p++) {
        const px = x0 + (p / postCount) * bayLen;
        const ay = archY(px);
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.024), railTimberMat);
        tooth.position.set(px, ay + 0.76, zSide - side * 0.01);
        parts.timber.add(tooth);
      }
    }
  }

  // Hanging palace lanterns gently suspended inside flanking side bays (leaving center plaque bay 100% open!)
  const sideBayX = halfSpan * 0.63;
  addHangingLantern(parts.timber, -sideBayX, archY(-sideBayX) + colH - 0.12, 0, 0.76);
  addHangingLantern(parts.timber, sideBayX, archY(sideBayX) + colH - 0.12, 0, 0.76);

  // --- 5. DOUBLY-CURVED ARCHED DARK-TILE ROOF (卷棚飞虹黛瓦顶) ---
  const roofW = span + 0.78;
  const roofD = width + 1.12;
  const roofH = 0.76;

  const buildArchedRoofGeo = (yOff: number, scaleXZ = 1.0): THREE.BufferGeometry => {
    const segX = 28;
    const segZ = 14;
    const rw = roofW * scaleXZ;
    const rd = roofD * scaleXZ;
    const geom = new THREE.PlaneGeometry(rw, rd, segX, segZ);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    const hw = rw / 2;
    const hd = rd / 2;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const nx = Math.min(1, Math.abs(x) / Math.max(0.001, hw));
      const nz = Math.min(1, Math.abs(z) / Math.max(0.001, hd));

      const clampedX = Math.max(-halfSpan, Math.min(halfSpan, x));
      const baseArchY = archY(clampedX) + colH - 0.05;
      // Soft rounded Suzhou Juanpeng crest roll across Z
      const crestRoll = Math.pow(Math.cos(nz * Math.PI * 0.5), 1.32) * roofH;
      // Subtle upturned eave drip edge & gentle corner wing lift
      const eaveCurl = Math.pow(nz, 3.6) * 0.11 * roofH;
      const cornerLift = Math.pow(nx, 3.0) * Math.pow(nz, 2.2) * 0.2 * roofH;

      pos.setY(i, baseArchY + crestRoll + eaveCurl + cornerLift + yOff);
      uv.setXY(i, (x / rw + 0.5) * 4.5, (z / rd + 0.5) * 2.2);
    }
    geom.computeVertexNormals();
    return geom;
  };

  parts.roof.add(new THREE.Mesh(buildArchedRoofGeo(0), tileMat));
  parts.roof.add(new THREE.Mesh(buildArchedRoofGeo(-0.068, 0.985), structTimberMat));

  const snowCap = new THREE.Mesh(buildArchedRoofGeo(0.042, 0.96), snowMat);
  snowCap.userData.winterSnow = true;
  snowCap.visible = false;
  parts.roof.add(snowCap);

  // Curved eave drip-tile fascia beads (瓦当滴水檐口) & rhythmic exposed arched rafters (椽子)
  const eaveZ = roofD / 2 - 0.04;
  for (const side of [-1, 1]) {
    const eavePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const ex = -roofW / 2 + t * roofW;
      const clampedX = Math.max(-halfSpan, Math.min(halfSpan, ex));
      const nx = Math.min(1, Math.abs(ex) / (roofW / 2));
      const ey = archY(clampedX) + colH - 0.02 + 0.11 * roofH + Math.pow(nx, 3.0) * 0.2 * roofH;
      eavePts.push(new THREE.Vector3(ex, ey, side * eaveZ));
    }
    const dripTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(eavePts), 22, 0.046, 6, false),
      ridgeMat,
    );
    parts.roof.add(dripTube);
  }

  // Exposed cylindrical eave rafters following the parabolic bridge arch
  const rafterGeo = new THREE.CylinderGeometry(0.02, 0.022, 0.68, 6);
  rafterGeo.rotateX(Math.PI / 2);
  const rafterCount = Math.max(12, Math.floor(span / 0.36));
  for (let i = 0; i <= rafterCount; i++) {
    const rx = -halfSpan + 0.15 + (i / rafterCount) * (span - 0.3);
    const ay = archY(rx) + colH - 0.03;
    for (const sz of [-1, 1]) {
      const r = new THREE.Mesh(rafterGeo, structTimberMat);
      r.position.set(rx, ay, sz * (roofD / 2 - 0.28));
      r.rotation.x = sz * 0.24;
      parts.roof.add(r);
    }
  }

  // Curved end gable edge ridges (垂脊) framing both ends of the arched bridge roof
  for (const sx of [-1, 1]) {
    const gx = sx * (roofW / 2 - 0.03);
    const clampedX = sx * halfSpan;
    const gPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const nz = -1 + (i / 10) * 2;
      const az = Math.abs(nz);
      const gy =
        archY(clampedX) +
        colH -
        0.02 +
        Math.pow(Math.cos(az * Math.PI * 0.5), 1.32) * roofH +
        Math.pow(az, 3.6) * 0.11 * roofH +
        Math.pow(az, 2.2) * 0.2 * roofH;
      gPts.push(new THREE.Vector3(gx, gy + 0.03, nz * (roofD / 2)));
    }
    parts.roof.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gPts), 12, 0.042, 6, false), ridgeMat),
    );
  }

  // --- 6. REFINED SMALLER PLAQUE MOUNTED TASTEFULLY UNDER CENTRAL INNER EAVE BEAM (0.68× scale, NO billboard!) ---
  if (el.plaqueText) {
    addPlaqueBoard(
      parts,
      el.plaqueText,
      0,
      archY(0) + colH - 0.34,
      halfW - 0.14,
      1.25,
      0.4,
      0,
      { scaleFactor: 0.68, tiltX: 0.22 },
    );
  }

  enableShadows(parts.root);
  return parts.root;
}

/** Corridors: straight, corner, and water corridor (小飞虹水廊), plus Suzhou Museum geometric variant */
function buildCorridor(el: GardenElement, variant: 'straight' | 'corner' | 'water'): THREE.Group {
  if (variant === 'water' && el.visualVariant !== 'subo_geometric') {
    return buildArchedWaterCorridor(el);
  }
  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const isSubo = el.visualVariant === 'subo_geometric';
  const timberFinish = el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut';
  const timberMat = isSubo ? createSuboTrimMaterial() : createTimberMaterial(timberFinish);
  const stoneMat = isSubo ? createSuboSmoothGraniteMaterial(0xc8cdd0) : createStoneMaterial();
  const snowMat = createSnowMaterial();
  const suboSlopeMat = isSubo ? createSuboTrimMaterial() : null;
  const plasterMat = isSubo ? null : createPlasterMaterial();
  const tileMat = isSubo ? null : createRoofTileMaterial();
  const ridgeMat = isSubo ? null : createRidgeMaterial();

  const span = variant === 'water' ? 6.2 : 4.8;
  const width = 1.95;
  const colH = 2.3;
  const plinthH = variant === 'water' ? 0.65 : 0.24;

  const valMat = isSubo
    ? null
    : markWettable(
        new THREE.MeshStandardMaterial({
          map: getLatticeTexture(el.latticePattern ?? 'swastika', true),
          transparent: true,
          alphaTest: 0.32,
          side: THREE.DoubleSide,
          color: TIMBER_HEX[timberFinish],
          roughness: 0.65,
        }),
        0.1,
      );

  const buildStraightRun = (len: number, offsetX: number, offsetZ: number, rotY: number) => {
    const sub = createStructuralContainer();
    sub.root.position.set(offsetX, 0, offsetZ);
    sub.root.rotation.y = rotY;

    if (variant === 'water') {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, width + 0.2), timberMat);
      deck.position.y = plinthH - 0.08;
      sub.foundation.add(deck);
      for (const px of [-len * 0.42, 0, len * 0.42]) {
        for (const pz of [-width * 0.42, width * 0.42]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(0.26, plinthH + 0.85, 0.26), stoneMat);
          pier.position.set(px, plinthH / 2 - 0.42, pz);
          sub.foundation.add(pier);
        }
      }
    } else {
      const floor = new THREE.Mesh(new THREE.BoxGeometry(len, plinthH, width + 0.24), stoneMat);
      floor.position.y = plinthH / 2;
      sub.foundation.add(floor);
    }

    const colXs = [-len / 2 + 0.15, 0, len / 2 - 0.15];
    for (const cx of colXs) {
      for (const cz of [-width / 2, width / 2]) {
        if (isSubo) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, colH, 0.14), timberMat);
          col.position.set(cx, plinthH + colH / 2, cz);
          sub.timber.add(col);
        } else {
          addColumnWithPlinth(sub.foundation, sub.timber, cx, cz, plinthH, colH, 0.075, timberMat, stoneMat);
        }
      }
      addCrescentBeam(sub.timber, cx, plinthH + colH - 0.1, 0, width, Math.PI / 2, timberMat, 0.11, isSubo ? 0.01 : 0.08);
    }

    for (const cz of [-width / 2, width / 2]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.13, 0.12), timberMat);
      beam.position.set(0, plinthH + colH - 0.07, cz);
      sub.timber.add(beam);
    }

    if (!isSubo) {
      if (variant === 'water') {
        addMeirenkaoSegment(sub.timber, -len / 2 + 0.2, width / 2, len / 2 - 0.2, width / 2, plinthH, timberMat);
        addMeirenkaoSegment(sub.timber, len / 2 - 0.2, -width / 2, -len / 2 + 0.2, -width / 2, plinthH, timberMat);
        addHangingLantern(sub.timber, 0, plinthH + colH - 0.12, 0, 0.88);
      } else {
        addMeirenkaoSegment(sub.timber, -len / 2 + 0.2, width / 2, len / 2 - 0.2, width / 2, plinthH, timberMat);
      }

      if (valMat) {
        for (const cz of [-width / 2, width / 2]) {
          const val = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.2, 0.3), valMat);
          val.position.set(0, plinthH + colH - 0.28, cz);
          sub.lattice.add(val);
        }
      }
    }

    if (isSubo && suboSlopeMat) {
      // Crisp geometric pitched canopy roof for Suzhou Museum corridor
      const capW = len + 0.45;
      const capD = width + 0.85;
      const sGeo = new THREE.BoxGeometry(capW, 0.08, capD * 0.54);
      const fS = new THREE.Mesh(sGeo, suboSlopeMat);
      fS.position.set(0, plinthH + colH + 0.22, capD * 0.24);
      fS.rotation.x = 0.26;
      const bS = new THREE.Mesh(sGeo, suboSlopeMat);
      bS.position.set(0, plinthH + colH + 0.22, -capD * 0.24);
      bS.rotation.x = -0.26;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, 0.1, 0.16), timberMat);
      cap.position.set(0, plinthH + colH + 0.4, 0);
      sub.roof.add(fS, bS, cap);

      const snow = new THREE.Mesh(new THREE.BoxGeometry(capW * 0.96, 0.05, capD * 0.94), snowMat);
      snow.position.set(0, plinthH + colH + 0.34, 0);
      snow.userData.winterSnow = true;
      snow.visible = false;
      sub.roof.add(snow);
    } else if (plasterMat && tileMat && ridgeMat) {
      buildCurvedRectRoof(
        sub.roof,
        len + 0.55,
        width + 1.05,
        0.86,
        plinthH + colH - 0.04,
        el.roofStyle ?? 'juanpeng',
        plasterMat,
        timberMat,
        tileMat,
        ridgeMat,
        snowMat,
      );
    }

    const copyChildren = (src: THREE.Group, dst: THREE.Group) => {
      const wrap = new THREE.Group();
      wrap.position.set(offsetX, 0, offsetZ);
      wrap.rotation.y = rotY;
      while (src.children.length) wrap.add(src.children[0]);
      dst.add(wrap);
    };
    copyChildren(sub.foundation, parts.foundation);
    copyChildren(sub.timber, parts.timber);
    copyChildren(sub.lattice, parts.lattice);
    copyChildren(sub.roof, parts.roof);
  };

  if (variant === 'corner') {
    buildStraightRun(3.6, 1.05, 0, 0);
    buildStraightRun(3.6, 0, 1.05, Math.PI / 2);
  } else {
    buildStraightRun(span, 0, 0, 0);
    if (variant === 'water' && el.plaqueText && !isSubo) {
      addPlaqueBoard(parts, el.plaqueText, 0, plinthH + colH - 0.2, width / 2 + 0.14, 1.25, 0.4, 0, {
        scaleFactor: 0.68,
      });
    }
  }

  enableShadows(parts.root);
  return parts.root;
}

/** Bridges & Stepping Stones */
function buildBridge(el: GardenElement, variant: 'zigzag' | 'arch' | 'stepping'): THREE.Group {
  const parts = createStructuralContainer();
  const isSubo =
    el.visualVariant === 'subo_geometric' ||
    Boolean(el.name && (el.name.includes('几何') || el.name.includes('苏博')));
  const isFlatBalustradeBridge =
    variant === 'arch' &&
    Boolean(el.name && (el.name.includes('飞雪') || el.name.includes('平石') || el.name.includes('石板')));
  const stoneMat = isSubo
    ? createSuboSmoothGraniteMaterial(0xcbd0d3)
    : createStoneMaterial(0xc8cecf);

  if (variant === 'zigzag' && isSubo) {
    // Minimalist I.M. Pei geometric water-court walkway with slim low double-bar timber/granite guardrail
    const deckMat = createSuboSmoothGraniteMaterial(0xcbd0d2);
    const railMat = createTimberMaterial('chestnut');
    const pierMat = createSuboSmoothGraniteMaterial(0x52585d);
    const pts: [number, number][] = [
      [-3.5, -0.32],
      [-0.8, 0.32],
      [1.8, -0.32],
      [3.5, 0.25],
    ];
    const deckY = 0.22;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1) + 0.28;
      const ang = Math.atan2(x2 - x1, z2 - z1);

      const seg = new THREE.Group();
      seg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
      seg.rotation.y = ang;

      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.11, len), deckMat);
      slab.position.y = deckY;
      seg.add(slab);

      // Sleek minimalist low horizontal double-bar railing on both sides (matching Suzhou Museum foreground bridge!)
      for (const sx of [-0.54, 0.54]) {
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.05, len), railMat);
        topRail.position.set(sx, deckY + 0.52, 0);
        const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.036, len), railMat);
        midRail.position.set(sx, deckY + 0.29, 0);
        seg.add(topRail, midRail);

        const pCount = Math.max(2, Math.round(len / 1.1));
        for (let p = 0; p <= pCount; p++) {
          const pz = -len / 2 + 0.12 + (p / pCount) * (len - 0.24);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.54, 0.055), railMat);
          post.position.set(sx, deckY + 0.27, pz);
          seg.add(post);
        }
      }
      parts.foundation.add(seg);

      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.22), pierMat);
      pier.position.set(x1, deckY - 0.46, z1);
      parts.foundation.add(pier);
    }
    const lastPier = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.22), pierMat);
    lastPier.position.set(pts[3][0], deckY - 0.46, pts[3][1]);
    parts.foundation.add(lastPier);

    enableShadows(parts.root);
    return parts.root;
  }

  if (isFlatBalustradeBridge) {
    // Low flat Qing-stone slab bridge with carved pale-stone balustrade (环秀山庄 飞雪石桥)
    const span = 6.6;
    const width = 1.65;
    const deckY = 0.28;
    const paleStoneMat = createStoneMaterial(0xd7dbdc);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.16, width), paleStoneMat);
    deck.position.set(0, deckY, 0);
    parts.foundation.add(deck);

    // Subtle transverse stone slab joints & underside piers descending into 飞雪潭
    for (const px of [-span * 0.42, -span * 0.14, span * 0.14, span * 0.42]) {
      for (const pz of [-width * 0.36, width * 0.36]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.96, 0.24), stoneMat);
        pier.position.set(px, deckY - 0.54, pz);
        parts.foundation.add(pier);
      }
    }

    // Authentic simple flat Qing-stone horizontal balustrade along both sides
    const postCount = 6;
    for (const side of [-1, 1]) {
      const rz = side * (width / 2 - 0.09);
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(span - 0.12, 0.1, 0.12), paleStoneMat);
      topBeam.position.set(0, deckY + 0.62, rz);
      const midBeam = new THREE.Mesh(new THREE.BoxGeometry(span - 0.16, 0.075, 0.09), paleStoneMat);
      midBeam.position.set(0, deckY + 0.32, rz);
      parts.timber.add(topBeam, midBeam);

      for (let i = 0; i <= postCount; i++) {
        const px = -span / 2 + 0.12 + (i / postCount) * (span - 0.24);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.14), paleStoneMat);
        post.position.set(px, deckY + 0.36, rz);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.17), paleStoneMat);
        cap.position.set(px, deckY + 0.72, rz);
        parts.timber.add(post, cap);
      }
    }

    enableShadows(parts.root);
    return parts.root;
  }

  if (variant === 'zigzag') {
    const pts: [number, number][] = [
      [-3.1, -0.5],
      [-1.1, 0.65],
      [1.1, -0.65],
      [3.1, 0.5],
    ];
    const deckY = 0.28;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1) + 0.42;
      const ang = Math.atan2(x2 - x1, z2 - z1);

      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, len), stoneMat);
      slab.position.set((x1 + x2) / 2, deckY, (z1 + z2) / 2);
      slab.rotation.y = ang;
      parts.foundation.add(slab);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), stoneMat);
      post.position.set(x1, deckY + 0.18, z1 + 0.45);
      parts.timber.add(post);
      const post2 = post.clone();
      post2.position.set(x1, deckY + 0.18, z1 - 0.45);
      parts.timber.add(post2);

      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.28), stoneMat);
      pier.position.set(x1, deckY - 0.5, z1);
      parts.foundation.add(pier);
    }
    const lastPier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.28), stoneMat);
    lastPier.position.set(pts[3][0], deckY - 0.5, pts[3][1]);
    parts.foundation.add(lastPier);
  } else if (variant === 'arch') {
    const span = 5.6;
    const archH = 1.45;
    const width = 1.55;

    const bridgeShape = new THREE.Shape();
    const half = span / 2;
    bridgeShape.moveTo(-half, -0.45);
    bridgeShape.lineTo(-half, 0.22);
    bridgeShape.quadraticCurveTo(0, archH + 0.42, half, 0.22);
    bridgeShape.lineTo(half, -0.45);
    bridgeShape.lineTo(half * 0.66, -0.45);
    bridgeShape.absarc(0, -0.35, half * 0.66, 0, Math.PI, false);
    bridgeShape.closePath();

    const archGeo = new THREE.ExtrudeGeometry(bridgeShape, {
      depth: width,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
    });
    archGeo.translate(0, 0, -width / 2);
    const archBody = new THREE.Mesh(archGeo, stoneMat);
    parts.foundation.add(archBody);

    for (const side of [-1, 1]) {
      const railPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const x = -half + t * span;
        const y = 0.22 + Math.sin(t * Math.PI) * (archH - 0.06) + 0.56;
        railPts.push(new THREE.Vector3(x, y, side * (width / 2 - 0.08)));
        if (i % 2 === 0) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.64, 0.13), stoneMat);
          post.position.set(x, y - 0.26, side * (width / 2 - 0.08));
          const finial = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), stoneMat);
          finial.position.set(x, y + 0.09, side * (width / 2 - 0.08));
          parts.timber.add(post, finial);
        }
      }
      const railTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 16, 0.06, 6, false),
        stoneMat,
      );
      parts.timber.add(railTube);
    }
  } else {
    const count = 7;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = -2.6 + t * 5.2;
      const z = (i % 2 === 0 ? 1 : -1) * 0.22 + Math.sin(i * 1.4) * 0.12;
      const rx = 0.34 + (i % 3) * 0.05;
      const rz = 0.26 + ((i + 1) % 3) * 0.04;
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx * 1.08, 0.42, 9), stoneMat);
      stone.scale.set(1, 1, rz / rx);
      stone.position.set(x, -0.04, z);
      stone.rotation.y = i * 0.7;
      parts.foundation.add(stone);
    }
  }

  enableShadows(parts.root);
  return parts.root;
}

/**
 * Whitewashed Suzhou Walls, Moon Gate, Begonia Gate, Lattice Window Wall,
 * Undulating Cloud Wall (visualVariant === 'cloud_wall'), and Pei Geometric Wall ('subo_geometric').
 */
function buildWallOrGate(
  el: GardenElement,
  variant: 'wall' | 'moon' | 'begonia' | 'lattice',
): THREE.Group {
  const parts = createStructuralContainer();
  const isCloud = el.visualVariant === 'cloud_wall';
  const isSubo = el.visualVariant === 'subo_geometric';
  const plasterMat = isSubo ? createSuboWhiteWallMaterial() : createPlasterMaterial();
  const stoneMat = isSubo ? createSuboSmoothGraniteMaterial(0x5d6368) : createStoneMaterial(0x7c8488);
  const snowMat = createSnowMaterial();

  const isSuboCanvasWall =
    isSubo &&
    variant === 'wall' &&
    Boolean(el.name && (el.name.includes('北粉墙') || el.name.includes('画壁') || el.name.includes('片石')));

  const w = 4.6;
  const h = isSuboCanvasWall ? 3.55 : variant === 'wall' ? (isSubo ? 2.8 : 2.55) : 2.95;
  const thick = 0.32;

  const cloudHeightAt = (x: number) =>
    isCloud ? h + Math.sin((x / w) * Math.PI * 2 + el.x * 0.4) * 0.36 : h;

  // Stone base plinth (青石勒脚) or threshold (门槛)
  if (variant === 'wall' || variant === 'lattice') {
    const plinthH = isSubo ? 0.16 : 0.32;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, plinthH, thick + 0.05), stoneMat);
    base.position.y = plinthH / 2;
    parts.foundation.add(base);
  } else {
    const thresh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, thick + 0.08), stoneMat);
    thresh.position.y = 0.07;
    parts.foundation.add(thresh);
  }

  // Helper to build wall profile shape with optional undulating cloud top
  const makeWallShape = (yBottom: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, yBottom);
    shape.lineTo(w / 2, yBottom);
    if (isCloud) {
      const steps = 20;
      for (let i = steps; i >= 0; i--) {
        const px = -w / 2 + (i / steps) * w;
        shape.lineTo(px, cloudHeightAt(px));
      }
    } else {
      shape.lineTo(w / 2, h);
      shape.lineTo(-w / 2, h);
    }
    shape.closePath();
    return shape;
  };

  if (variant === 'wall') {
    const wallBaseY = isSubo ? 0.16 : 0.32;
    if (isCloud) {
      const geo = new THREE.ExtrudeGeometry(makeWallShape(wallBaseY), { depth: thick, bevelEnabled: false });
      geo.translate(0, 0, -thick / 2);
      parts.lattice.add(new THREE.Mesh(geo, plasterMat));
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - wallBaseY, thick), plasterMat);
      body.position.y = wallBaseY + (h - wallBaseY) / 2;
      parts.lattice.add(body);
    }
  } else if (variant === 'moon') {
    const wallShape = makeWallShape(0.12);
    const holeR = 1.12;
    const holeCenterY = 1.28;
    if (isSubo) {
      // Pei geometric octagonal/hexagonal aperture
      const hole = new THREE.Path();
      for (let i = 0; i <= 8; i++) {
        const a = -(i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * holeR;
        const py = holeCenterY + Math.sin(a) * holeR;
        if (i === 0) hole.moveTo(px, py);
        else hole.lineTo(px, py);
      }
      wallShape.holes.push(hole);
    } else {
      const hole = new THREE.Path();
      hole.absarc(0, holeCenterY, holeR, 0, Math.PI * 2, true);
      wallShape.holes.push(hole);

      const trim = new THREE.Mesh(
        new THREE.TorusGeometry(holeR, 0.055, 8, 36),
        markWettable(new THREE.MeshStandardMaterial({ color: 0x5c646a, roughness: 0.8 }), 0.16),
      );
      trim.position.set(0, holeCenterY, 0);
      trim.scale.set(1, 1, thick / 0.1);
      parts.timber.add(trim);
    }

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: thick, bevelEnabled: false });
    wallGeo.translate(0, 0, -thick / 2);
    parts.lattice.add(new THREE.Mesh(wallGeo, plasterMat));

    if (el.plaqueText && !isSubo) {
      addPlaqueBoard(parts, el.plaqueText, 0, h - 0.32, thick / 2 + 0.04, 1.15, 0.34, 0);
    }
  } else if (variant === 'begonia') {
    const wallShape = makeWallShape(0.12);
    const hole = new THREE.Path();
    const cy = 1.32;
    const pts = 48;
    for (let i = 0; i <= pts; i++) {
      const ang = -(i / pts) * Math.PI * 2;
      const r = 0.92 + 0.28 * Math.pow(Math.abs(Math.cos(2 * ang)), 0.75);
      const px = Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * (r * 1.04);
      if (i === 0) hole.moveTo(px, py);
      else hole.lineTo(px, py);
    }
    hole.closePath();
    wallShape.holes.push(hole);

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: thick, bevelEnabled: false });
    wallGeo.translate(0, 0, -thick / 2);
    parts.lattice.add(new THREE.Mesh(wallGeo, plasterMat));

    if (el.plaqueText) {
      addPlaqueBoard(parts, el.plaqueText, 0, h - 0.3, thick / 2 + 0.04, 1.15, 0.34, 0);
    }
  } else {
    // Lattice window wall (什锦漏窗墙) with 3D molded brick/stone frame + 512x512 crisp fretwork
    const winW = 1.82;
    const winH = 1.28;
    const winCY = 1.62;

    const wallShape = makeWallShape(0.32);
    const hole = new THREE.Path();
    hole.moveTo(-winW / 2, winCY - winH / 2);
    hole.lineTo(-winW / 2, winCY + winH / 2);
    hole.lineTo(winW / 2, winCY + winH / 2);
    hole.lineTo(winW / 2, winCY - winH / 2);
    hole.closePath();
    wallShape.holes.push(hole);

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: thick, bevelEnabled: false });
    wallGeo.translate(0, 0, -thick / 2);
    parts.lattice.add(new THREE.Mesh(wallGeo, plasterMat));

    // 3D molded brick/granite frame surround + protruding stone sill
    const frameMat = isSubo ? createSuboTrimMaterial() : createStoneMaterial(0x636b70);
    const fbTop = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.22, 0.1, thick + 0.08), frameMat);
    fbTop.position.set(0, winCY + winH / 2 + 0.04, 0);
    const fbBot = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.28, 0.11, thick + 0.12), frameMat);
    fbBot.position.set(0, winCY - winH / 2 - 0.045, 0);
    const fbL = new THREE.Mesh(new THREE.BoxGeometry(0.1, winH + 0.18, thick + 0.08), frameMat);
    fbL.position.set(-winW / 2 - 0.04, winCY, 0);
    const fbR = fbL.clone();
    fbR.position.x = winW / 2 + 0.04;
    parts.timber.add(fbTop, fbBot, fbL, fbR);

    const pattern = el.latticePattern ?? 'ice_crack';
    const fretTex = getLatticeTexture(pattern, true);
    const fretMat = markWettable(
      new THREE.MeshStandardMaterial({
        map: fretTex,
        transparent: true,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        color: isSubo ? 0x3b4147 : 0x454b52,
        roughness: 0.82,
      }),
      0.12,
    );
    const fretPlane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), fretMat);
    fretPlane.position.set(0, winCY, 0.015);
    const fretPlaneB = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), fretMat);
    fretPlaneB.position.set(0, winCY, -0.015);
    parts.lattice.add(fretPlane, fretPlaneB);
  }

  // Coping Roof Cap: Suzhou Museum dark granite geometric coping, Undulating Cloud Coping, or Standard Clay Tile Coping
  if (isSubo) {
    const trimMat = createSuboTrimMaterial();
    const copingLower = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.08, thick + 0.08), trimMat);
    copingLower.position.set(0, h + 0.04, 0);
    const copingUpper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.11, thick + 0.2), trimMat);
    copingUpper.position.set(0, h + 0.13, 0);
    parts.roof.add(copingLower, copingUpper);

    const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.05, thick + 0.16), snowMat);
    snowStrip.position.set(0, h + 0.21, 0);
    snowStrip.userData.winterSnow = true;
    snowStrip.visible = false;
    parts.roof.add(snowStrip);
  } else if (isCloud) {
    const tileMat = createRoofTileMaterial();
    const ridgeMat = createRidgeMaterial();
    // Sinuous wave coping along undulating cloud wall top (云墙黛瓦脊)
    const segs = 16;
    const segW = (w + 0.2) / segs;
    const ridgePts: THREE.Vector3[] = [];
    const snowPts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const cx = -w / 2 - 0.1 + (i + 0.5) * segW;
      const cy = cloudHeightAt(cx);
      const nextY = cloudHeightAt(cx + segW * 0.5);
      const prevY = cloudHeightAt(cx - segW * 0.5);
      const slopeAng = Math.atan2(nextY - prevY, segW);

      const tileGeo = new THREE.BoxGeometry(segW + 0.04, 0.07, 0.34);
      const fTile = new THREE.Mesh(tileGeo, tileMat);
      fTile.position.set(cx, cy + 0.05, 0.13);
      fTile.rotation.set(0.42, 0, slopeAng);
      const bTile = new THREE.Mesh(tileGeo, tileMat);
      bTile.position.set(cx, cy + 0.05, -0.13);
      bTile.rotation.set(-0.42, 0, slopeAng);
      parts.roof.add(fTile, bTile);

      ridgePts.push(new THREE.Vector3(cx, cy + 0.14, 0));
      snowPts.push(new THREE.Vector3(cx, cy + 0.17, 0));
    }
    parts.roof.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ridgePts), 20, 0.065, 6, false), ridgeMat),
    );
    const snowTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(snowPts), 20, 0.16, 6, false),
      snowMat,
    );
    snowTube.scale.set(1, 0.32, 1.5);
    snowTube.userData.winterSnow = true;
    snowTube.visible = false;
    parts.roof.add(snowTube);
  } else {
    const tileMat = createRoofTileMaterial();
    const ridgeMat = createRidgeMaterial();
    const capW = w + 0.22;
    const slopeGeo = new THREE.BoxGeometry(capW, 0.08, 0.36);
    const frontSlope = new THREE.Mesh(slopeGeo, tileMat);
    frontSlope.position.set(0, h + 0.06, 0.14);
    frontSlope.rotation.x = 0.42;
    const backSlope = new THREE.Mesh(slopeGeo, tileMat);
    backSlope.position.set(0, h + 0.06, -0.14);
    backSlope.rotation.x = -0.42;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(capW, 0.11, 0.11), ridgeMat);
    ridge.position.set(0, h + 0.15, 0);
    parts.roof.add(frontSlope, backSlope, ridge);

    const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(capW * 0.96, 0.06, 0.56), snowMat);
    snowStrip.position.set(0, h + 0.17, 0);
    snowStrip.userData.winterSnow = true;
    snowStrip.visible = false;
    parts.roof.add(snowStrip);
  }

  enableShadows(parts.root);
  return parts.root;
}

// ============================================================================
// Sculpted Taihu Karst (瘦皱漏透), Yellow-Stone Cliffs (斧劈皴) & Pei Sliced Stone
// ============================================================================

/**
 * I.M. Pei Suzhou Museum Layered Sliced-Granite Rockery (片石假山):
 * Authentic broad, low, sweeping undulating Mi-Fu ink-wash flamed-granite mountain slices
 * (ZERO brick mortar lines!) seated on a wide crushed black-pebble gravel shoal (#26292b).
 */
function buildSuboSlicedStone(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const inkTex = getSuboGraniteInkWashTextures();
  const pebbleTex = getSuboBlackPebbleTextures();
  const snowMat = createSnowMaterial();

  const makeInkGraniteMat = (tint: number, rough: number, wetDarken = 0.18) =>
    markWettable(
      new THREE.MeshStandardMaterial({
        ...(inkTex
          ? {
              map: inkTex.map,
              normalMap: inkTex.normalMap,
              normalScale: new THREE.Vector2(0.45, 0.45),
              roughnessMap: inkTex.roughnessMap,
            }
          : {}),
        color: tint,
        roughness: rough,
        metalness: 0.04,
      }),
      wetDarken,
    );

  // 3 nuanced Mi-Fu ink-wash flamed-granite tones (cool dark crest, balanced silver-ink, subtle warm weathered slate)
  const backInkMat = makeInkGraniteMat(0xdbe0e4, 0.82, 0.2);
  const midInkMat = makeInkGraniteMat(0xedf0f2, 0.84, 0.18);
  const frontSlateMat = makeInkGraniteMat(0xe5e0d5, 0.86, 0.18);

  const blackPebbleMat = markWettable(
    new THREE.MeshStandardMaterial({
      ...(pebbleTex
        ? {
            map: pebbleTex.map,
            normalMap: pebbleTex.normalMap,
            normalScale: new THREE.Vector2(0.75, 0.75),
            roughnessMap: pebbleTex.roughnessMap,
          }
        : {}),
      color: pebbleTex ? 0xffffff : 0x26292b,
      roughness: 0.88,
      metalness: 0.04,
    }),
    0.24,
  );
  const curbMat = createSuboSmoothGraniteMaterial(0x3b4045);

  // Wide dark crushed black-pebble gravel bed extending cleanly along shore (no brick blocks!)
  const bedW = 5.4;
  const bedD = 2.85;
  const bedH = 0.14;
  const pebbleBed = new THREE.Mesh(new THREE.BoxGeometry(bedW, bedH, bedD), blackPebbleMat);
  pebbleBed.position.set(0, bedH / 2, 0);
  parts.foundation.add(pebbleBed);

  // Crisp low dark-granite water-edge curb bounding the black pebble shoal
  const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(bedW, bedH + 0.03, 0.12), curbMat);
  frontCurb.position.set(0, (bedH + 0.03) / 2, bedD / 2 + 0.04);
  parts.foundation.add(frontCurb);

  const seed = el.x * 1.73 + el.z * 2.41;
  const flipX = Math.sin(seed * 3.1) > 0 ? 1 : -1;

  interface MountainSliceDef {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    tone: 'back' | 'mid' | 'front';
    // Organic undulating ridge points: [u in -0.5..0.5, v in 0..1]
    ridge: Array<[number, number]>;
  }

  // 11 staggered overlapping low, broad, sweeping Mi-Fu horizontal mountain ridges (0.55m - 2.32m)
  const slices: MountainSliceDef[] = [
    // Back distant mountain range (broadest, tallest, soft misty peaks)
    {
      x: -1.45,
      z: -0.92,
      w: 2.65,
      h: 2.15,
      d: 0.16,
      tone: 'back',
      ridge: [
        [-0.5, 0.0], [-0.44, 0.24], [-0.3, 0.56], [-0.14, 0.88],
        [-0.04, 1.0], [0.08, 0.92], [0.22, 0.62], [0.36, 0.44], [0.5, 0.0],
      ],
    },
    {
      x: 0.15,
      z: -0.78,
      w: 2.95,
      h: 2.32,
      d: 0.18,
      tone: 'back',
      ridge: [
        [-0.5, 0.0], [-0.42, 0.28], [-0.26, 0.62], [-0.08, 0.78],
        [0.08, 1.0], [0.2, 0.94], [0.34, 0.6], [0.45, 0.26], [0.5, 0.0],
      ],
    },
    {
      x: 1.65,
      z: -0.88,
      w: 2.45,
      h: 1.92,
      d: 0.16,
      tone: 'back',
      ridge: [
        [-0.5, 0.0], [-0.38, 0.34], [-0.2, 0.72], [-0.02, 0.98],
        [0.12, 0.88], [0.28, 0.54], [0.42, 0.28], [0.5, 0.0],
      ],
    },
    // Mid-plane sweeping undulating ridges
    {
      x: -1.95,
      z: -0.34,
      w: 2.25,
      h: 1.56,
      d: 0.15,
      tone: 'mid',
      ridge: [
        [-0.5, 0.0], [-0.36, 0.42], [-0.18, 0.96], [-0.02, 0.86],
        [0.16, 0.52], [0.34, 0.36], [0.5, 0.0],
      ],
    },
    {
      x: -0.58,
      z: -0.22,
      w: 2.55,
      h: 1.78,
      d: 0.16,
      tone: 'mid',
      ridge: [
        [-0.5, 0.0], [-0.38, 0.3], [-0.2, 0.68], [-0.04, 1.0],
        [0.1, 0.86], [0.25, 0.58], [0.4, 0.28], [0.5, 0.0],
      ],
    },
    {
      x: 0.92,
      z: -0.26,
      w: 2.4,
      h: 1.68,
      d: 0.15,
      tone: 'mid',
      ridge: [
        [-0.5, 0.0], [-0.36, 0.28], [-0.16, 0.66], [0.06, 0.98],
        [0.18, 0.92], [0.34, 0.56], [0.46, 0.22], [0.5, 0.0],
      ],
    },
    {
      x: 2.02,
      z: -0.18,
      w: 1.85,
      h: 1.38,
      d: 0.15,
      tone: 'mid',
      ridge: [
        [-0.5, 0.0], [-0.34, 0.38], [-0.12, 0.86], [0.06, 1.0],
        [0.24, 0.66], [0.42, 0.3], [0.5, 0.0],
      ],
    },
    // Foreground low sweeping foothill outcrops seated directly in the black pebbles
    {
      x: -1.55,
      z: 0.34,
      w: 2.15,
      h: 1.08,
      d: 0.17,
      tone: 'front',
      ridge: [
        [-0.5, 0.0], [-0.34, 0.44], [-0.12, 0.94], [0.04, 0.98],
        [0.22, 0.62], [0.4, 0.26], [0.5, 0.0],
      ],
    },
    {
      x: -0.08,
      z: 0.42,
      w: 2.25,
      h: 1.18,
      d: 0.18,
      tone: 'front',
      ridge: [
        [-0.5, 0.0], [-0.38, 0.32], [-0.16, 0.72], [0.04, 1.0],
        [0.2, 0.82], [0.36, 0.42], [0.5, 0.0],
      ],
    },
    {
      x: 1.32,
      z: 0.36,
      w: 1.95,
      h: 0.96,
      d: 0.17,
      tone: 'front',
      ridge: [
        [-0.5, 0.0], [-0.36, 0.4], [-0.14, 0.96], [0.08, 0.84],
        [0.28, 0.48], [0.44, 0.22], [0.5, 0.0],
      ],
    },
    {
      x: 0.45,
      z: 0.82,
      w: 1.75,
      h: 0.62,
      d: 0.16,
      tone: 'front',
      ridge: [
        [-0.5, 0.0], [-0.32, 0.48], [-0.08, 0.96], [0.14, 0.88],
        [0.34, 0.46], [0.5, 0.0],
      ],
    },
  ];

  const createMountainSliceGeo = (
    w: number,
    h: number,
    d: number,
    ridge: Array<[number, number]>,
    varSeed: number,
  ): THREE.BufferGeometry => {
    const pts: THREE.Vector2[] = ridge.map(([u, v], idx) => {
      const jitterU = idx === 0 || idx === ridge.length - 1 ? 0 : Math.sin(varSeed + idx * 2.3) * 0.025;
      const jitterV = idx === 0 || idx === ridge.length - 1 ? 0 : Math.cos(varSeed * 1.4 + idx * 1.9) * 0.05;
      return new THREE.Vector2(
        (u + jitterU) * w,
        Math.max(0, Math.min(1.06, v + jitterV)) * h,
      );
    });

    const sh = new THREE.Shape();
    sh.moveTo(pts[0].x, pts[0].y);
    // Smooth organic quadratic-curve spline across ridge summits & saddles
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) * 0.5;
      const midY = (pts[i].y + pts[i + 1].y) * 0.5;
      sh.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    sh.lineTo(last.x, last.y);
    sh.closePath();

    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: d,
      bevelEnabled: true,
      bevelSize: 0.024,
      bevelThickness: 0.022,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.translate(0, 0, -d / 2);

    // Normalize UVs cleanly: u in [0, 1] across width, v in [0, 1] from base (0) to mountain crest (1)
    const posAttr = geo.attributes.position;
    const uvAttr = geo.attributes.uv;
    if (posAttr && uvAttr) {
      let minX = Infinity;
      let maxX = -Infinity;
      let maxY = 0.01;
      for (let i = 0; i < posAttr.count; i++) {
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
      const spanX = Math.max(0.01, maxX - minX);
      const uOffset = (Math.sin(varSeed * 1.7) * 0.5 + 0.5) * 0.5;
      for (let i = 0; i < posAttr.count; i++) {
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        const pz = posAttr.getZ(i);
        const u = ((px - minX) / spanX) * 0.85 + uOffset + pz * 0.15;
        const v = Math.max(0, Math.min(1, py / maxY));
        uvAttr.setXY(i, u, v);
      }
      uvAttr.needsUpdate = true;
    }

    geo.computeVertexNormals();
    return geo;
  };

  slices.forEach((sl, idx) => {
    const varSeed = seed + idx * 3.17;
    const hScale = 0.92 + (Math.sin(varSeed * 1.3) * 0.5 + 0.5) * 0.16;
    const effH = Math.max(0.55, Math.min(2.35, sl.h * hScale));
    const geo = createMountainSliceGeo(sl.w, effH, sl.d, sl.ridge, varSeed);
    const mat =
      sl.tone === 'back' ? backInkMat : sl.tone === 'mid' ? midInkMat : frontSlateMat;

    const slab = new THREE.Mesh(geo, mat);
    slab.position.set(sl.x * flipX, bedH - 0.02, sl.z);
    slab.rotation.y = Math.sin(varSeed) * 0.045;
    parts.timber.add(slab);

    // Subtle conforming winter snow dust on upper crests (strictly weather === 'snow')
    if (sl.tone === 'back' || idx === 4 || idx === 5) {
      const snowCap = new THREE.Mesh(
        new THREE.BoxGeometry(sl.w * 0.34, 0.045, sl.d + 0.04),
        snowMat,
      );
      snowCap.position.set(sl.x * flipX, bedH + effH * 0.94, sl.z);
      snowCap.userData.winterSnow = true;
      snowCap.visible = false;
      parts.roof.add(snowCap);
    }
  });

  enableShadows(parts.root);
  return parts.root;
}

function buildRockery(
  el: GardenElement,
  variant: 'taihu_peak' | 'yellow_hill' | 'cave' | 'scatter',
): THREE.Group {
  if (el.visualVariant === 'subo_sliced_stone') {
    return buildSuboSlicedStone(el);
  }

  return buildVolumetricRockeryGroup(el, variant, {
    createStoneMaterial,
    createSnowMaterial,
    markWettable,
  });
}

// ============================================================================
// Four-Season Photorealistic Botanical Flora & Lotus Pond with Koi
// ============================================================================

function buildFlora(el: GardenElement): THREE.Group {
  return buildRealisticFloraGroup(el, {
    createBarkMaterial,
    createSnowMaterial,
    markWettable,
  });
}

/** Garden Ornaments: Stone Lantern (古石灯笼) & Stone Table + Stools (青石桌凳) */
function buildOrnament(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const stoneMat = createStoneMaterial(0xbcc2c4);

  if (el.kind === 'lantern_stone') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.22, 6), stoneMat);
    base.position.y = 0.11;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.85, 6), stoneMat);
    shaft.position.y = 0.64;
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.14, 6), stoneMat);
    tray.position.y = 1.12;
    parts.foundation.add(base, shaft, tray);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 6), createLanternGlowMaterial());
    core.position.y = 1.34;
    parts.lattice.add(core);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 5), stoneMat);
      post.position.set(Math.cos(a) * 0.2, 1.35, Math.sin(a) * 0.2);
      parts.timber.add(post);
    }

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.34, 6), stoneMat);
    cap.position.y = 1.68;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), stoneMat);
    knob.position.y = 1.88;
    parts.roof.add(cap, knob);
  } else {
    const tablePed = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.72, 8), stoneMat);
    tablePed.position.y = 0.36;
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.66, 0.12, 16), stoneMat);
    tableTop.position.y = 0.76;
    parts.foundation.add(tablePed);
    parts.timber.add(tableTop);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.44, 12), stoneMat);
      stool.position.set(Math.cos(a) * 1.02, 0.22, Math.sin(a) * 1.02);
      parts.foundation.add(stool);
    }
  }

  enableShadows(parts.root);
  return parts.root;
}

// ============================================================================
// Static Submesh Batching (Per-Part Merging to Minimize Draw Calls)
// ============================================================================

function shouldSkipSubtreeForMerge(obj: THREE.Object3D): boolean {
  const ud = obj.userData;
  if (
    ud.windSway ||
    ud.koiSwim ||
    ud.koiTail ||
    ud.winterSnow ||
    ud.deconstructDatum ||
    ud.noMerge ||
    ud.isSignboard
  ) {
    return true;
  }
  if (obj.name.startsWith('datum_') || obj.name === 'part_plaque') {
    return true;
  }
  // Keep Group-level foliage containers intact (their internals are merged separately)
  if (!(obj as THREE.Mesh).isMesh && ud.foliageRole) {
    return true;
  }
  return false;
}

function flipGeometryWinding(geom: THREE.BufferGeometry): void {
  if (geom.index) {
    const idx = geom.index;
    for (let i = 0; i + 2 < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, b);
    }
    idx.needsUpdate = true;
    return;
  }
  for (const attrName of Object.keys(geom.attributes)) {
    const attr = geom.getAttribute(attrName);
    if (!(attr instanceof THREE.BufferAttribute)) continue;
    const itemSize = attr.itemSize;
    const arr = attr.array as Float32Array;
    for (let i = 0; i + 2 < attr.count; i += 3) {
      const o1 = (i + 1) * itemSize;
      const o2 = (i + 2) * itemSize;
      for (let k = 0; k < itemSize; k++) {
        const tmp = arr[o1 + k];
        arr[o1 + k] = arr[o2 + k];
        arr[o2 + k] = tmp;
      }
    }
    attr.needsUpdate = true;
  }
}

function mergeContainerStaticMeshes(container: THREE.Object3D, skipStructuralChildren: boolean): void {
  container.updateMatrixWorld(true);
  const invParent = container.matrixWorld.clone().invert();

  interface MergeBucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    foliageRole?: string;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<string, MergeBucket>();

  const collect = (obj: THREE.Object3D) => {
    if (obj !== container) {
      if (skipStructuralChildren && obj.userData.structuralPart) return;
      if (shouldSkipSubtreeForMerge(obj)) return;
    }

    if ((obj as THREE.InstancedMesh).isInstancedMesh) return;

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (Array.isArray(mesh.material) || !mesh.material || !mesh.geometry) return;
      if (mesh.material.userData?.isSignboard) return;

      const mat = mesh.material;
      const role = mesh.userData.foliageRole as string | undefined;
      const key = `${mat.uuid}_${mesh.castShadow ? 1 : 0}_${mesh.receiveShadow ? 1 : 0}_${role ?? ''}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          material: mat,
          castShadow: mesh.castShadow,
          receiveShadow: mesh.receiveShadow,
          foliageRole: role,
          meshes: [],
        };
        buckets.set(key, bucket);
      }
      bucket.meshes.push(mesh);
      return;
    }

    for (const child of obj.children) {
      collect(child);
    }
  };

  collect(container);

  const oldGeometries = new Set<THREE.BufferGeometry>();
  const relMat = new THREE.Matrix4();
  let mergedAny = false;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    let hasIndexed = false;
    let hasNonIndexed = false;
    for (const m of bucket.meshes) {
      if (m.geometry.index !== null) hasIndexed = true;
      else hasNonIndexed = true;
    }
    const forceNonIndexed = hasIndexed && hasNonIndexed;

    const prepared: THREE.BufferGeometry[] = [];
    let abortBucket = false;

    for (const m of bucket.meshes) {
      if (Object.keys(m.geometry.morphAttributes).length > 0) {
        abortBucket = true;
        break;
      }

      relMat.multiplyMatrices(invParent, m.matrixWorld);
      let g = m.geometry.clone();
      if (forceNonIndexed && g.index !== null) {
        const ni = g.toNonIndexed();
        g.dispose();
        g = ni;
      }
      if (!g.hasAttribute('normal')) {
        g.computeVertexNormals();
      }
      g.applyMatrix4(relMat);
      if (relMat.determinant() < 0) {
        flipGeometryWinding(g);
      }
      prepared.push(g);
    }

    if (abortBucket || prepared.length < 2) {
      for (const g of prepared) g.dispose();
      continue;
    }

    // Intersect attribute names with matching itemSize/array constructor across bucket
    const first = prepared[0];
    const commonAttrs = Object.keys(first.attributes).filter((attrName) => {
      const refAttr = first.getAttribute(attrName);
      if (!(refAttr instanceof THREE.BufferAttribute)) return false;
      for (let i = 1; i < prepared.length; i++) {
        const other = prepared[i].getAttribute(attrName);
        if (
          !(other instanceof THREE.BufferAttribute) ||
          other.itemSize !== refAttr.itemSize ||
          other.array.constructor !== refAttr.array.constructor
        ) {
          return false;
        }
      }
      return true;
    });
    const commonSet = new Set(commonAttrs);

    if (!commonSet.has('position')) {
      for (const g of prepared) g.dispose();
      continue;
    }

    for (const g of prepared) {
      for (const attrName of Object.keys(g.attributes)) {
        if (!commonSet.has(attrName)) {
          g.deleteAttribute(attrName);
        }
      }
    }

    const mergedGeom = mergeGeometries(prepared, false);
    for (const g of prepared) g.dispose();

    if (!mergedGeom) continue;

    for (const m of bucket.meshes) {
      oldGeometries.add(m.geometry);
      m.parent?.remove(m);
    }

    const mergedMesh = new THREE.Mesh(mergedGeom, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    if (bucket.foliageRole) {
      mergedMesh.userData.foliageRole = bucket.foliageRole;
    }
    const partName = container.userData.structuralPart as string | undefined;
    if (partName) {
      mergedMesh.name = `merged_${partName}`;
    }
    container.add(mergedMesh);
    mergedAny = true;
  }

  if (!mergedAny) return;

  // Prune empty intermediate wrapper groups created during assembly (e.g., corridor/finial/flower wrappers)
  const pruneEmptyGroups = (obj: THREE.Object3D) => {
    for (let i = obj.children.length - 1; i >= 0; i--) {
      pruneEmptyGroups(obj.children[i]);
    }
    if (
      obj !== container &&
      obj.children.length === 0 &&
      !(obj as THREE.Mesh).isMesh &&
      !obj.userData.structuralPart &&
      !shouldSkipSubtreeForMerge(obj)
    ) {
      obj.parent?.remove(obj);
    }
  };
  pruneEmptyGroups(container);

  // Dispose only old geometries no longer referenced by any surviving mesh in container
  const survivingGeoms = new Set<THREE.BufferGeometry>();
  container.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.geometry) survivingGeoms.add(m.geometry);
    }
  });
  for (const oldG of oldGeometries) {
    if (!survivingGeoms.has(oldG) && !oldG.userData?.sharedGeometry) {
      oldG.dispose();
    }
  }
}

function mergeStaticSubmeshes(root: THREE.Group): void {
  // First merge static meshes inside animated/seasonal sub-groups (e.g., blossom sprigs, leaf spray cards, koi fins)
  const subContainers: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj === root || (obj as THREE.Mesh).isMesh || obj.userData.structuralPart) return;
    if (obj.userData.windSway || obj.userData.foliageRole || obj.userData.koiSwim) {
      subContainers.push(obj);
    }
  });
  for (let i = subContainers.length - 1; i >= 0; i--) {
    mergeContainerStaticMeshes(subContainers[i], false);
  }

  let hasStructuralParts = false;
  for (const child of root.children) {
    if (child.userData.structuralPart) {
      hasStructuralParts = true;
      mergeContainerStaticMeshes(child, false);
    }
  }
  if (!hasStructuralParts) {
    mergeContainerStaticMeshes(root, false);
  } else {
    mergeContainerStaticMeshes(root, true);
  }
}

// ============================================================================
// Master Element Builder Dispatcher (All 35 Kinds!)
// ============================================================================

export function buildGardenElementMesh(
  el: GardenElement,
  atmosphere: AtmosphereState = DEFAULT_ATMOSPHERE,
): THREE.Group {
  let group: THREE.Group;

  switch (el.kind) {
    case 'hall_main':
      group = buildRectangularHall(el, 6.4, 4.0, 3.05, 1.95, {
        openFourSides: true,
        courtyardGrand: el.visualVariant === 'courtyard_hall',
        defaultDougong: true,
        allowCouplets: true,
      });
      break;
    case 'hall_mandarin':
      group = buildRectangularHall(el, 7.2, 4.6, 3.15, 2.1, {
        isMandarin: true,
        courtyardGrand: el.visualVariant === 'courtyard_hall',
        defaultDougong: true,
        allowCouplets: true,
      });
      break;
    case 'study':
      group = buildRectangularHall(el, 4.6, 3.2, 2.65, 1.38, {
        isStudy: true,
        courtyardGrand: el.visualVariant === 'courtyard_hall',
        allowCouplets: true,
      });
      break;
    case 'pavilion_hex':
      group = buildPolygonalPavilion(el, 6);
      break;
    case 'pavilion_square':
      group = buildPolygonalPavilion(el, 4);
      break;
    case 'pavilion_fan':
      group = buildFanPavilion(el);
      break;
    case 'pavilion_half':
      group = buildHalfPavilion(el);
      break;
    case 'tower':
      group = buildRectangularHall(el, 5.4, 3.8, 2.7, 1.75, {
        doubleStory: true,
        courtyardGrand: el.visualVariant === 'courtyard_hall',
        defaultDougong: true,
      });
      break;
    case 'waterside_lounge':
      group = buildRectangularHall(el, 4.8, 3.3, 2.65, 1.55, {
        openFront: true,
        stonePiers: true,
        defaultDougong: true,
        allowCouplets: true,
      });
      break;
    case 'stone_boat':
      group = buildStoneBoat(el);
      break;
    case 'corridor_straight':
      group = buildCorridor(el, 'straight');
      break;
    case 'corridor_corner':
      group = buildCorridor(el, 'corner');
      break;
    case 'corridor_water':
      group = buildCorridor(el, 'water');
      break;
    case 'bridge_zigzag':
      group = buildBridge(el, 'zigzag');
      break;
    case 'bridge_arch':
      group = buildBridge(el, 'arch');
      break;
    case 'stepping_stones':
      group = buildBridge(el, 'stepping');
      break;
    case 'wall_white':
      group = buildWallOrGate(el, 'wall');
      break;
    case 'gate_moon':
      group = buildWallOrGate(el, 'moon');
      break;
    case 'gate_begonia':
      group = buildWallOrGate(el, 'begonia');
      break;
    case 'wall_lattice':
      group = buildWallOrGate(el, 'lattice');
      break;
    case 'rock_taihu_peak':
      group = buildRockery(el, 'taihu_peak');
      break;
    case 'rock_yellow_hill':
      group = buildRockery(el, 'yellow_hill');
      break;
    case 'rock_cave':
      group = buildRockery(el, 'cave');
      break;
    case 'rock_scatter':
      group = buildRockery(el, 'scatter');
      break;
    case 'tree_pine':
    case 'tree_willow':
    case 'tree_maple':
    case 'bamboo_grove':
    case 'tree_plum':
    case 'tree_magnolia':
    case 'tree_osmanthus':
    case 'plant_banana':
    case 'lotus_pond':
      group = buildFlora(el);
      break;
    case 'lantern_stone':
    case 'stone_table':
      group = buildOrnament(el);
      break;
    default: {
      const _exhaustive: never = el.kind;
      void _exhaustive;
      group = createStructuralContainer().root;
    }
  }

  group.name = `el_${el.id}`;
  group.userData.elementId = el.id;
  group.userData.elementKind = el.kind;
  group.userData.layer = el.layer;
  group.userData.baseY = el.yOffset ?? 0;

  mergeStaticSubmeshes(group);

  group.position.set(el.x, el.yOffset ?? 0, el.z);
  group.rotation.y = (el.rotation * Math.PI) / 180;
  group.scale.setScalar(el.scale || 1);

  applyAtmosphereToElementGroup(group, atmosphere);
  return group;
}

// ============================================================================
// Dynamic Four-Season, Weather Wetness, Wind Sway & Night Atmosphere
// ============================================================================

const SEASON_COLORS: Record<
  Season,
  {
    evergreen: number;
    willow: number;
    maple: number;
    bamboo: number;
    banana: number;
    lotusPad: number;
    plumBlossom: number;
    deciduousLeaf: number;
    osmanthusLeaf: number;
  }
> = {
  spring: {
    evergreen: 0x2b4735,
    willow: 0x8aa862,
    maple: 0x617d45,
    bamboo: 0x4e7045,
    banana: 0x567841,
    lotusPad: 0x51784a,
    plumBlossom: 0xd96b82,
    deciduousLeaf: 0x567545,
    osmanthusLeaf: 0x3b593a,
  },
  summer: {
    evergreen: 0x254030,
    willow: 0x587544,
    maple: 0x436239,
    bamboo: 0x42613b,
    banana: 0x456938,
    lotusPad: 0x3d6640,
    plumBlossom: 0xc9526b,
    deciduousLeaf: 0x44633c,
    osmanthusLeaf: 0x324e32,
  },
  autumn: {
    evergreen: 0x2b4534,
    willow: 0xa89950,
    maple: 0x9e3226,
    bamboo: 0x4a6642,
    banana: 0x737844,
    lotusPad: 0x675b3e,
    plumBlossom: 0xc9526b,
    deciduousLeaf: 0x99793d,
    osmanthusLeaf: 0x375235,
  },
  winter: {
    evergreen: 0x243d2e,
    willow: 0x756f62,
    maple: 0x665448,
    bamboo: 0x3c543b,
    banana: 0x66664e,
    lotusPad: 0x564834,
    plumBlossom: 0xc22f4b,
    deciduousLeaf: 0x685b48,
    osmanthusLeaf: 0x2e452e,
  },
};

export function setArchitectureRainWetness(group: THREE.Object3D, wetness: number): void {
  const w = Math.max(0, Math.min(1, wetness));
  group.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial) || !m.userData.wettable) continue;
      if (m.userData.baseRoughness === undefined) {
        m.userData.baseRoughness = m.roughness;
      }
      if (m.userData.baseColorHex === undefined) {
        m.userData.baseColorHex = m.color.getHex();
      }
      const baseR = m.userData.baseRoughness as number;
      const baseHex = m.userData.baseColorHex as number;
      const darken = (m.userData.wetDarken as number | undefined) ?? 0.16;

      m.roughness = Math.max(0.16, baseR * (1 - 0.56 * w));
      m.color.setHex(baseHex).multiplyScalar(1 - darken * w);
    }
  });
}

export function animateFloraWind(group: THREE.Object3D, elapsed: number, weather: Weather): void {
  const gustScale =
    weather === 'rain' ? 1.65 : weather === 'snow' ? 1.25 : weather === 'mist' ? 0.65 : 1.0;

  group.traverse((obj) => {
    if (!obj.visible) return;
    const sway = obj.userData.windSway as
      | {
          kind: 'willow_strand' | 'bamboo_sway' | 'canopy_sway' | 'banana_sway' | 'lotus_sway';
          phase: number;
          amp: number;
          baseRotX: number;
          baseRotZ: number;
          basePosY: number;
        }
      | undefined;

    if (sway) {
      const t = elapsed * 1.35 + sway.phase;
      if (sway.kind === 'willow_strand') {
        obj.rotation.z = sway.baseRotZ + Math.sin(t * 1.15) * 0.085 * gustScale * sway.amp;
        obj.rotation.x = sway.baseRotX + Math.cos(t * 0.85) * 0.045 * gustScale * sway.amp;
      } else if (sway.kind === 'bamboo_sway') {
        obj.rotation.z = sway.baseRotZ + Math.sin(t * 1.45) * 0.065 * gustScale * sway.amp;
        obj.rotation.x = sway.baseRotX + Math.cos(t * 1.1) * 0.04 * gustScale * sway.amp;
      } else if (sway.kind === 'banana_sway') {
        obj.rotation.x = sway.baseRotX + Math.sin(t * 1.05) * 0.045 * gustScale * sway.amp;
      } else if (sway.kind === 'lotus_sway') {
        obj.position.y = sway.basePosY + Math.sin(t * 1.3) * 0.012;
        obj.rotation.z = sway.baseRotZ + Math.cos(t * 0.9) * 0.025 * gustScale;
      } else {
        obj.rotation.z = sway.baseRotZ + Math.sin(t * 0.9) * 0.022 * gustScale * sway.amp;
        obj.rotation.x = sway.baseRotX + Math.cos(t * 0.7) * 0.016 * gustScale * sway.amp;
      }
    }

    const tail = obj.userData.koiTail as { phase: number } | undefined;
    if (tail) {
      obj.rotation.y = Math.sin(elapsed * 7.2 + tail.phase) * 0.28;
    }
  });
}

export function applyAtmosphereToElementGroup(
  group: THREE.Object3D,
  atmosphere: AtmosphereState,
): void {
  const { season, timeOfDay, weather } = atmosphere;
  const palette = SEASON_COLORS[season];
  // Strict Snow Rule: snow caps ONLY when weather === 'snow' (never forced on winter + clear!)
  const isSnowing = weather === 'snow';
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';

  group.traverse((obj) => {
    if (obj.userData.winterSnow) {
      obj.visible = isSnowing;
      return;
    }

    const role = obj.userData.foliageRole as string | undefined;
    if (role) {
      if (role === 'plum_blossom') {
        obj.visible = season === 'spring' || season === 'winter';
      } else if (role === 'plum_leaf') {
        obj.visible = season === 'summer' || season === 'autumn';
      } else if (role === 'magnolia_blossom') {
        obj.visible = season === 'spring';
      } else if (role === 'magnolia_leaf') {
        obj.visible = season === 'summer' || season === 'autumn';
      } else if (role === 'osmanthus_blossom') {
        obj.visible = season === 'autumn';
      } else if (role === 'lotus_flower') {
        obj.visible = season === 'summer';
      } else if (role === 'lotus_pad') {
        // Lush lotus pads spring–autumn; winter transitions to sculpted withered stalks (残荷)
        obj.visible = season !== 'winter';
      } else if (role === 'withered_lotus') {
        obj.visible = season === 'autumn' || season === 'winter';
      } else if (role === 'willow' || role === 'maple' || role === 'banana') {
        // Deciduous trees reveal bare sculpted branch/twig silhouettes in winter!
        obj.visible = season !== 'winter';
      }
    }

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;

        if (role === 'evergreen') m.color.setHex(palette.evergreen);
        else if (role === 'willow') m.color.setHex(palette.willow);
        else if (role === 'maple') m.color.setHex(palette.maple);
        else if (role === 'bamboo') m.color.setHex(palette.bamboo);
        else if (role === 'banana') m.color.setHex(palette.banana);
        else if (role === 'lotus_pad') m.color.setHex(palette.lotusPad);
        else if (role === 'plum_blossom') m.color.setHex(palette.plumBlossom);
        else if (role === 'osmanthus_leaf') m.color.setHex(palette.osmanthusLeaf);
        else if (role === 'plum_leaf' || role === 'magnolia_leaf') {
          m.color.setHex(palette.deciduousLeaf);
        }
        if (role && m.userData.wettable) {
          m.userData.baseColorHex = m.color.getHex();
        }

        if (m.userData.nightGlow) {
          m.emissiveIntensity = isNight ? 2.4 : isSunset ? 0.95 : 0.1;
        }
        if (m.userData.windowGlow) {
          m.emissiveIntensity = isNight ? 0.72 : isSunset ? 0.25 : 0.0;
        }
      }
    }
  });

  const wetness = weather === 'rain' ? 1.0 : weather === 'mist' ? 0.35 : 0.0;
  setArchitectureRainWetness(group, wetness);
}

/**
 * Disposes geometries, per-instance materials, and releases refcounted dynamic plaque textures
 * WITHOUT ever disposing shared static CanvasTextures referenced by other live canvases!
 */
export function disposeElementGroup(group: THREE.Object3D): void {
  const plaqueKeys = group.userData.plaqueKeys as string[] | undefined;
  if (Array.isArray(plaqueKeys)) {
    for (const key of plaqueKeys) {
      releasePlaqueTexture(key);
    }
    plaqueKeys.length = 0;
  }

  const coupletKeys = group.userData.coupletKeys as string[] | undefined;
  if (Array.isArray(coupletKeys)) {
    for (const key of coupletKeys) {
      releaseCoupletTexture(key);
    }
    coupletKeys.length = 0;
  }

  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();

  group.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      (obj as THREE.InstancedMesh).dispose();
    }
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.sharedGeometry) {
        geos.add(mesh.geometry);
      }
      const mList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mList) {
        if (m && !m.userData?.sharedMaterial) {
          mats.add(m);
        }
      }
    }
  });

  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
}
