import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  AtmosphereState,
  GardenElement,
  LatticePattern,
  RoofStyle,
  Season,
  TimberFinish,
  TimeOfDay,
  Weather,
} from '../types/blueprint';
import { ELEMENT_CATALOG_BY_KIND } from './elementCatalog';
import {
  acquireCoupletTexture,
  acquirePlaqueTexture,
  getBarkTextureSet,
  getHallScrollTexture,
  getLatticeTexture,
  getPlasterTextureSet,
  getQingStoneTextureSet,
  getTileTextureSet,
  getTimberTextureSet,
  getWisteriaLeafSprayTexture,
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
  wetDarken = 0.12,
  wetRoughness?: number,
): T {
  mat.userData.wettable = true;
  mat.userData.baseRoughness = mat.roughness;
  mat.userData.baseColorHex = mat.color.getHex();
  mat.userData.wetDarken = wetDarken;
  if (typeof wetRoughness === 'number') {
    mat.userData.wetRoughness = wetRoughness;
  }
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
  return markWettable(mat, 0.12, 0.28);
}

function createRoofTileMaterial(): THREE.MeshStandardMaterial {
  const tex = getTileTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(1.12, 1.12),
    roughnessMap: tex.roughnessMap,
    ...(tex.aoMap ? { aoMap: tex.aoMap, aoMapIntensity: 0.48 } : {}),
    color: 0xe6edf2,
    roughness: 0.78,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  return markWettable(mat, 0.13, 0.3);
}

function createRidgeMaterial(): THREE.MeshStandardMaterial {
  const tex = getQingStoneTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    color: 0x2a333b,
    roughness: 0.68,
    metalness: 0.07,
  });
  return markWettable(mat, 0.12, 0.3);
}

function createPlasterMaterial(): THREE.MeshStandardMaterial {
  const tex = getPlasterTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.44, 0.44),
    roughnessMap: tex.roughnessMap,
    ...(tex.aoMap ? { aoMap: tex.aoMap, aoMapIntensity: 0.28 } : {}),
    color: 0xf6f3ec,
    roughness: 0.86,
    metalness: 0.0,
  });
  return markWettable(mat, 0.08, 0.56);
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
    // Physically calibrated museum lime-plaster reflectance (~78% sRGB, matching textured classical plaster
    // so double-portal white framing views never clip above luma 160 under bright noon mist/snow)
    color: 0xdad7cf,
    roughness: 0.88,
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
  return markWettable(mat, 0.12, 0.24);
}

function createStoneMaterial(tint = 0xd6dadc): THREE.MeshStandardMaterial {
  const tex = getQingStoneTextureSet();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.92, 0.92),
    roughnessMap: tex.roughnessMap,
    ...(tex.aoMap ? { aoMap: tex.aoMap, aoMapIntensity: 0.46 } : {}),
    color: tint,
    roughness: 0.84,
    metalness: 0.03,
  });
  return markWettable(mat, 0.12, 0.25);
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
  return markWettable(mat, 0.12, 0.26);
}

function createSnowMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xf4f8fc,
    emissive: new THREE.Color(0x162230),
    emissiveIntensity: 0.08,
    roughness: 0.82,
    metalness: 0.02,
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

export function getInteriorGlowTargetIntensity(timeOfDay: TimeOfDay): number {
  if (timeOfDay === 'night') return 1.35;
  if (timeOfDay === 'sunset') return 0.65;
  if (timeOfDay === 'morning') return 0.22;
  return 0.14;
}

function createInteriorLanternGlowMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd79a,
    emissive: new THREE.Color(0xffbe66),
    emissiveIntensity: 0.14,
    roughness: 0.36,
    metalness: 0.02,
  });
  mat.userData.interiorGlow = true;
  return mat;
}

function createHallScrollMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: getHallScrollTexture(),
    color: 0xf7f1e3,
    emissive: new THREE.Color(0xffbe66),
    emissiveIntensity: 0.14 * 0.24,
    roughness: 0.78,
    metalness: 0.0,
  });
  mat.userData.interiorScroll = true;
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
      child.castShadow = child.userData?.isSignboard || child.userData?.noShadowCast ? false : cast;
      child.receiveShadow = receive;
    }
  });
}

/**
 * Normalizes ExtrudeGeometry plaster wall UVs so vertical v runs cleanly [0..1] from plinth seam
 * to roof-eave coping, aligning Suzhou 梅雨 rainwater drip-streaks (top 18%) & capillary dampness
 * (bottom 15%) accurately on moon gates, begonia gates, cloud walls & pierced window walls.
 */
function normalizeWallPlanarUVs(geo: THREE.BufferGeometry, tileWidth = 4.2): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!bb || !pos || !uv) return geo;
  const minX = bb.min.x;
  const minY = bb.min.y;
  const spanY = Math.max(0.05, bb.max.y - minY);
  const invW = 1 / Math.max(1.5, tileWidth);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    uv.setXY(i, (px - minX) * invW, Math.max(0, Math.min(1, (py - minY) / spanY)));
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Safe solid ExtrudeGeometry factory working around three@0.175.0 omitting front/back cap faces
 * when `bevelEnabled: false`. Uses a symmetric ±0.002m micro-bevel so caps are 100% solid,
 * normals remain clean unit-length, and total extrusion thickness stays exact.
 */
function createSolidExtrudeGeometry(
  shape: THREE.Shape,
  depth: number,
  centerZ = true,
  extra?: Partial<THREE.ExtrudeGeometryOptions>,
): THREE.ExtrudeGeometry {
  const bevel = 0.002;
  const safeDepth = Math.max(0.004, depth - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: safeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    ...extra,
  });
  if (centerZ) {
    geo.translate(0, 0, -safeDepth / 2);
  } else {
    geo.translate(0, 0, bevel);
  }
  return geo;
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
    curveSegments: 6,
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

  const geo = createSolidExtrudeGeometry(shape, 0.07 * scale, true, { curveSegments: 4 });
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

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 0.14, 6), ridgeMat);
  base.position.y = 0.07;
  const lowerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 5), ridgeMat);
  lowerOrb.scale.set(1, 0.85, 1);
  lowerOrb.position.y = 0.22;
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.08, 6), ridgeMat);
  waist.position.y = 0.33;
  const upperOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 5), ridgeMat);
  upperOrb.position.y = 0.42;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 6), ridgeMat);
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
  const rafterGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.72, 4, 1, true);
  rafterGeo.rotateX(Math.PI / 2);

  const step = 0.48;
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
    const sideRafterGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.68, 4, 1, true);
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
  const segX = 12;
  const segZ = 10;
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

  // Sculpted pillowed eave snow cap overlay (strictly controlled by weather === 'snow')
  const buildSculptedSnowGeo = (): THREE.BufferGeometry => {
    const geom = buildRoofGeometry(0.02, 0.985);
    const pos = geom.attributes.position;
    const hw = halfW * 0.985;
    const hd = halfD * 0.985;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const nx = Math.min(1, Math.abs(x) / Math.max(0.001, hw));
      const nz = Math.min(1, Math.abs(z) / Math.max(0.001, hd));
      const slopeT = isYingshan ? nz : Math.max(nx, nz);
      // Organic pillowed drift nestled in lower concave roof valleys, tapering along ridge & flying corners
      const valleyPillow = Math.sin(Math.min(1, slopeT) * Math.PI) * 0.058;
      const eaveApron = Math.pow(slopeT, 2.2) * (1 - Math.pow(nx * nz, 2.2) * 0.65) * 0.036;
      const driftWave = (Math.sin(x * 1.9 + z * 1.4) * 0.5 + 0.5) * 0.018 * (1 - slopeT * 0.45);
      // Softly hug outer eave drip edge so zero air-gap floats above dark clay tiles
      const edgeTuck = slopeT > 0.92 ? -((slopeT - 0.92) / 0.08) * 0.032 : 0;
      pos.setY(i, pos.getY(i) + valleyPillow + eaveApron + driftWave + edgeTuck);
    }
    geom.computeVertexNormals();
    return geom;
  };
  const snowCap = new THREE.Mesh(buildSculptedSnowGeo(), snowMat);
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

    const holes = Math.max(3, Math.floor(crestSpan / 0.42));
    const strutGeo = new THREE.BoxGeometry(0.032, 0.11, 0.052);
    const ringGeo = new THREE.TorusGeometry(0.034, 0.011, 3, 5);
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
      new THREE.TubeGeometry(curve, 7, 0.048, 4, false),
      ridgeMat,
    );
    roofGroup.add(tube);

    // Upturned flying corner finial tip (嫩戗尖)
    const tipCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(endX, endY - 0.02, endZ),
      new THREE.Vector3(endX + sx * 0.08, endY + 0.12, endZ + sz * 0.08),
      new THREE.Vector3(endX + sx * 0.04, endY + 0.26, endZ + sz * 0.04),
    );
    roofGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tipCurve, 4, 0.036, 4, false), ridgeMat));
  }

  // Gable triangles (山花板), Carved Wooden Bargeboards (博风板 / 悬鱼) & Stepped Suzhou Brick Gables (马头墙)
  if (isYingshan) {
    const gableHalfZ = halfD * 0.94;
    const gableTopH = height + 0.14;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-gableHalfZ, 0);
    gableShape.lineTo(gableHalfZ, 0);
    gableShape.lineTo(0, gableTopH);
    gableShape.closePath();
    const gableGeom = createSolidExtrudeGeometry(gableShape, 0.14, false);
    gableGeom.rotateY(Math.PI / 2);

    const slopeLen = Math.hypot(gableHalfZ, gableTopH);
    const slopeAng = Math.atan2(gableTopH, gableHalfZ);

    for (const dir of [-1, 1]) {
      const gxInner = dir * (halfW * 0.92) - (dir > 0 ? 0.14 : 0);
      const gxOuter = dir * (halfW * 0.92 + 0.04);
      const gable = new THREE.Mesh(gableGeom, plasterMat);
      gable.position.set(gxInner, baseY, 0);
      roofGroup.add(gable);

      // Stepped brick gable verge coping fascia (博风砖线) along both roof slopes
      for (const sz of [-1, 1]) {
        const barge = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.1, slopeLen + 0.14),
          ridgeMat,
        );
        barge.position.set(gxOuter, baseY + gableTopH * 0.5 + 0.02, sz * gableHalfZ * 0.5);
        barge.rotation.x = sz * slopeAng;
        roofGroup.add(barge);

        // Stepped Suzhou Matouqiang (马头墙 / 观音兜) brick shoulder pilaster + tile shoulder cap at gable eaves
        const shZ = sz * (gableHalfZ + 0.02);
        const shoulderWall = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.42, 0.24),
          plasterMat,
        );
        shoulderWall.position.set(gxOuter, baseY + 0.14, shZ);
        const shoulderCap = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.075, 0.34),
          ridgeMat,
        );
        shoulderCap.position.set(gxOuter, baseY + 0.37, shZ);
        const shoulderTip = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.11, 0.12),
          ridgeMat,
        );
        shoulderTip.position.set(gxOuter, baseY + 0.44, sz * (gableHalfZ + 0.1));
        roofGroup.add(shoulderWall, shoulderCap, shoulderTip);
      }

      // Horizontal eave tie trim + carved brick apex gable medallion (山花悬鱼)
      const tieTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.07, gableHalfZ * 1.94),
        ridgeMat,
      );
      tieTrim.position.set(gxOuter, baseY + 0.02, 0);
      const xuanyuStem = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, Math.min(0.42, height * 0.34), 0.11),
        timberMat,
      );
      xuanyuStem.position.set(gxOuter + dir * 0.02, baseY + gableTopH - Math.min(0.26, height * 0.2), 0);
      const xuanyuDrop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.035, 0.14, 6),
        timberMat,
      );
      xuanyuDrop.position.set(gxOuter + dir * 0.02, baseY + gableTopH - Math.min(0.46, height * 0.36), 0);
      roofGroup.add(tieTrim, xuanyuStem, xuanyuDrop);
    }
  } else if (style === 'xieshan') {
    const shanHalfZ = halfD * 0.46;
    const shanH = height * 0.58;
    const shanBaseY = baseY + height * 0.44;
    const shanHuaShape = new THREE.Shape();
    shanHuaShape.moveTo(-shanHalfZ, 0);
    shanHuaShape.lineTo(shanHalfZ, 0);
    shanHuaShape.lineTo(0, shanH);
    shanHuaShape.closePath();
    const shanGeom = createSolidExtrudeGeometry(shanHuaShape, 0.09, false);
    shanGeom.rotateY(Math.PI / 2);

    const bargeLen = Math.hypot(shanHalfZ, shanH) + 0.12;
    const bargeAng = Math.atan2(shanH, shanHalfZ);

    for (const dir of [-1, 1]) {
      const shanX = dir * ridgeHalfX;
      const shan = new THREE.Mesh(shanGeom, plasterMat);
      shan.position.set(shanX - 0.045, shanBaseY, 0);
      roofGroup.add(shan);

      // Carved wooden bargeboards (博风板) framing both angled gable slopes
      const trimX = shanX + dir * 0.055;
      for (const sz of [-1, 1]) {
        const bofeng = new THREE.Mesh(
          new THREE.BoxGeometry(0.075, 0.11, bargeLen),
          timberMat,
        );
        bofeng.position.set(trimX, shanBaseY + shanH * 0.5, sz * shanHalfZ * 0.5);
        bofeng.rotation.x = sz * bargeAng;
        roofGroup.add(bofeng);
      }

      // Base timber sill beam (山花承木) + subtle vertical decorative gable muntin ribs
      const sillBeam = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.07, shanHalfZ * 2.04),
        timberMat,
      );
      sillBeam.position.set(trimX, shanBaseY + 0.02, 0);
      roofGroup.add(sillBeam);

      for (const frac of [-0.42, 0, 0.42]) {
        const ribH = shanH * (1 - Math.abs(frac)) * 0.88;
        if (ribH > 0.14) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, ribH, 0.04), timberMat);
          rib.position.set(trimX - dir * 0.01, shanBaseY + ribH / 2 + 0.03, frac * shanHalfZ);
          roofGroup.add(rib);
        }
      }

      // Sculpted hanging pendant gable finial (悬鱼: carved cloud/lotus drop at gable peak)
      const fishH = Math.min(0.46, shanH * 0.62);
      const fishX = trimX + dir * 0.035;
      const fishTopY = shanBaseY + shanH - 0.06;
      const fishBody = new THREE.Mesh(new THREE.BoxGeometry(0.055, fishH * 0.65, 0.12), timberMat);
      fishBody.position.set(fishX, fishTopY - fishH * 0.34, 0);
      const fishWings = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.09, 0.24), timberMat);
      fishWings.position.set(fishX, fishTopY - fishH * 0.28, 0);
      const fishDrop = new THREE.Mesh(new THREE.ConeGeometry(0.065, fishH * 0.42, 6), ridgeMat);
      fishDrop.rotation.x = Math.PI;
      fishDrop.position.set(fishX, fishTopY - fishH * 0.82, 0);
      roofGroup.add(fishBody, fishWings, fishDrop);
    }
  } else if (isJuanpeng) {
    // Crisp curved dark-timber gable fascia bargeboards (卷棚博风板) framing both corridor/canopy ends
    for (const dir of [-1, 1]) {
      const gx = dir * (halfW - 0.06);
      const fasciaPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 12; i++) {
        const nz = -1 + (i / 12) * 2;
        const az = Math.abs(nz);
        const crestRoll = Math.cos(az * Math.PI * 0.5);
        const fy =
          baseY +
          height * Math.pow(crestRoll, 1.35) +
          Math.pow(az, 4.0) * 0.09 * height +
          Math.pow(az, 2.4) * 0.45 * height -
          0.03;
        fasciaPts.push(new THREE.Vector3(gx, fy, nz * halfD * 0.98));
      }
      const fasciaTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fasciaPts), 8, 0.046, 4, false),
        timberMat,
      );
      roofGroup.add(fasciaTube);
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
    const radialSegs = 7;
    const edgeSubdivs = 2;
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
        const rFrac = Math.max(0.004, t);
        for (let ei = 0; ei <= edgeSubdivs; ei++) {
          const u = ei / edgeSubdivs;
          const x0 = Math.cos(a0) * rMax * rFrac;
          const z0 = Math.sin(a0) * rMax * rFrac;
          const x1 = Math.cos(a1) * rMax * rFrac;
          const z1 = Math.sin(a1) * rMax * rFrac;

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

  // Sculpted pillowed eave snow cover (strictly weather === 'snow')
  const buildSculptedPolySnowGeo = (): THREE.BufferGeometry => {
    const geom = buildPolygonRoofGeo(0.02, 0.985);
    const pos = geom.attributes.position;
    const maxR = Math.max(0.001, radius * 0.985);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const t = Math.min(1, Math.hypot(x, z) / maxR);
      const pillow = Math.sin(t * Math.PI) * 0.052 + Math.pow(t, 2.1) * 0.024;
      const drift = (Math.sin(x * 2.1 - z * 1.7) * 0.5 + 0.5) * 0.016;
      const edgeTuck = t > 0.9 ? -((t - 0.9) / 0.1) * 0.028 : 0;
      pos.setY(i, pos.getY(i) + pillow + drift + edgeTuck);
    }
    geom.computeVertexNormals();
    return geom;
  };
  const snow = new THREE.Mesh(buildSculptedPolySnowGeo(), snowMat);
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

  const rafterGeo = new THREE.CylinderGeometry(0.022, 0.024, radius * 0.42, 4, 1, true);
  rafterGeo.rotateX(Math.PI / 2);
  const rafterCount = sides * 2;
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
      new THREE.Mesh(new THREE.TubeGeometry(curve, 7, 0.044, 4, false), ridgeMat),
    );

    const tipCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(ex * 1.02, liftY - 0.02, ez * 1.02),
      new THREE.Vector3(ex * 1.09, liftY + 0.12, ez * 1.09),
      new THREE.Vector3(ex * 1.05, liftY + 0.26, ez * 1.05),
    );
    roofGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(tipCurve, 4, 0.032, 4, false), ridgeMat),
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
    new THREE.CylinderGeometry(radius * 1.32, radius * 1.62, 0.17, 8),
    stoneMat,
  );
  plinth.position.set(x, baseY + 0.085, z);
  foundationGroup.add(plinth);

  const col = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.93, radius, height - 0.17, 8),
    timberMat,
  );
  col.position.set(x, baseY + 0.17 + (height - 0.17) / 2, z);
  timberGroup.add(col);
}

/**
 * Upper-story timber column seated cleanly onto the wooden 2F gallery deck or clerestory
 * sill beam (uses a slim timber collar rather than a ground-level stone plinth so 2F column
 * bases never appear to hover over lower roof tiles).
 */
function addUpperTimberColumn(
  timberGroup: THREE.Group,
  x: number,
  z: number,
  baseY: number,
  height: number,
  radius: number,
  timberMat: THREE.Material,
) {
  const collarH = 0.075;
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.18, radius * 1.28, collarH, 8),
    timberMat,
  );
  collar.position.set(x, baseY + collarH * 0.5, z);
  timberGroup.add(collar);

  const shaftH = Math.max(0.25, height - collarH * 0.5);
  const col = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.94, radius, shaftH, 8),
    timberMat,
  );
  col.position.set(x, baseY + collarH * 0.5 + shaftH * 0.5, z);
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
  const wrap = new THREE.Group();
  wrap.position.set(x, y, z);
  wrap.rotation.y = rotY;
  wrap.rotation.x = opts?.tiltX ?? 0.15;

  // Static backing board merges into the layer timber batch; calligraphy face is a single 1-draw-call plane
  const backing = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.044), backMat);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), boardMat);
  face.position.z = 0.0235;
  face.userData.isSignboard = true;
  face.castShadow = false;
  wrap.add(backing, face);
  parts.timber.add(wrap);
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
  const boardGeo = new THREE.BoxGeometry(0.24, height, 0.042);
  const faceGeo = new THREE.PlaneGeometry(0.24, height);

  const mountOne = (tex: THREE.CanvasTexture, bx: number) => {
    const faceMat = markWettable(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.44,
        metalness: 0.16,
      }),
      0.1,
    );
    const wrap = new THREE.Group();
    wrap.position.set(bx, y, z);
    wrap.rotation.y = rotY;
    const backing = new THREE.Mesh(boardGeo, backMat);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.z = 0.0225;
    face.userData.isSignboard = true;
    face.castShadow = false;
    wrap.add(backing, face);
    parts.timber.add(wrap);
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

  // Per-element scoped material reuse so all lanterns on one building batch into 3 draw calls total
  let cached = timberGroup.userData._lanternMats as
    | {
        frameMat: THREE.MeshStandardMaterial;
        glowMat: THREE.MeshStandardMaterial;
        tasselMat: THREE.MeshStandardMaterial;
      }
    | undefined;
  if (!cached) {
    cached = {
      frameMat: new THREE.MeshStandardMaterial({ color: 0x3b2016, roughness: 0.6 }),
      glowMat: createLanternGlowMaterial(),
      tasselMat: new THREE.MeshStandardMaterial({ color: 0xa9382c, roughness: 0.7 }),
    };
    timberGroup.userData._lanternMats = cached;
  }
  const { frameMat, glowMat, tasselMat } = cached;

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
    new THREE.CylinderGeometry(0.038, 0.038, len, 6),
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
  const swanGeo = new THREE.TubeGeometry(swanCurve, 5, 0.023, 4, false);

  const posts = Math.max(2, Math.round(len / 0.56));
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
  opts?: {
    seeThrough?: boolean;
    skipSkirt?: boolean;
    glassMat?: THREE.MeshStandardMaterial;
    fretColorHex?: number;
  },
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

  // Per-element scoped lattice fretwork & glass material reuse so all panels on one building batch cleanly
  let matMap = latticeGroup.userData._latticeMats as Map<string, THREE.MeshStandardMaterial> | undefined;
  if (!matMap) {
    matMap = new Map();
    latticeGroup.userData._latticeMats = matMap;
  }

  const fretColorHex = opts?.fretColorHex ?? TIMBER_HEX[timberFinish];
  const fretKey = `fret_${pattern}_${fretColorHex}`;
  let fretMat = matMap.get(fretKey);
  if (!fretMat) {
    const fretTex = getLatticeTexture(pattern, true);
    fretMat = markWettable(
      new THREE.MeshStandardMaterial({
        map: fretTex,
        transparent: true,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        color: fretColorHex,
        roughness: 0.65,
      }),
      0.1,
    );
    matMap.set(fretKey, fretMat);
  }

  // Subtle translucent Xuan-paper / glass backing (tagged for DeconstructPanel layer opacity!)
  const glassOpacity = opts?.seeThrough ? 0.22 : 0.34;
  const glassKey = `glass_${glassOpacity}`;
  let glassMat = opts?.glassMat ?? matMap.get(glassKey);
  if (!glassMat) {
    glassMat = new THREE.MeshStandardMaterial({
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
    matMap.set(glassKey, glassMat);
  }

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

/** Sculpted Qing-stone balustrade pillar with multi-tier lotus-bud finial (望柱 + 莲花望柱头) */
function addLotusStonePost(
  parent: THREE.Group,
  x: number,
  baseY: number,
  z: number,
  shaftH: number,
  postW: number,
  stoneMat: THREE.Material,
  copeMat: THREE.Material,
  rotY = 0,
) {
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  g.rotation.y = rotY;

  // Stepped square base collar (柱座)
  const collarH = Math.min(0.07, shaftH * 0.14);
  const baseCollar = new THREE.Mesh(
    new THREE.BoxGeometry(postW * 1.18, collarH, postW * 1.18),
    copeMat,
  );
  baseCollar.position.y = collarH / 2;

  // Square carved shaft (柱身)
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(postW, shaftH, postW),
    stoneMat,
  );
  shaft.position.y = shaftH / 2;

  // Recessed top neck collar (柱颈)
  const capCollar = new THREE.Mesh(
    new THREE.BoxGeometry(postW * 1.22, 0.05, postW * 1.22),
    copeMat,
  );
  capCollar.position.y = shaftH + 0.025;

  // Sculpted multi-tier lotus-bud finial (仰莲托 + 莲蓬 + 莲花蕾)
  const r = postW * 0.56;
  const lotusBase = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 1.12, r * 0.82, 0.048, 6),
    copeMat,
  );
  lotusBase.position.y = shaftH + 0.074;

  const lotusBulb = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.94, 6, 5),
    copeMat,
  );
  lotusBulb.scale.set(1, 1.12, 1);
  lotusBulb.position.y = shaftH + 0.145;

  const lotusNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.55, r * 0.72, 0.028, 6),
    copeMat,
  );
  lotusNeck.position.y = shaftH + 0.21;

  const lotusTip = new THREE.Mesh(
    new THREE.ConeGeometry(r * 0.52, 0.075, 6),
    copeMat,
  );
  lotusTip.position.y = shaftH + 0.258;

  g.add(baseCollar, shaft, capCollar, lotusBase, lotusBulb, lotusNeck, lotusTip);
  parent.add(g);
}

/** 3D Timber-Framed Hanging-Lattice Frieze (挂落: 边框木线 + 竖棂 + 双面透雕花格) */
function addFramedGualuo(
  timberGroup: THREE.Group,
  latticeGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  span: number,
  height: number,
  rotY: number,
  timberMat: THREE.Material,
  valanceMat: THREE.Material,
) {
  if (span < 0.35 || height < 0.12) return;

  const tWrap = new THREE.Group();
  tWrap.position.set(x, y, z);
  tWrap.rotation.y = rotY;

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.042, 0.068), timberMat);
  topRail.position.y = height / 2 - 0.021;
  const botRail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.036, 0.056), timberMat);
  botRail.position.y = -height / 2 + 0.018;
  tWrap.add(topRail, botRail);

  const subBays = Math.max(1, Math.min(4, Math.round(span / 1.15)));
  for (let i = 0; i <= subBays; i++) {
    const sx = -span / 2 + (i / subBays) * span;
    const isEnd = i === 0 || i === subBays;
    const stile = new THREE.Mesh(
      new THREE.BoxGeometry(isEnd ? 0.038 : 0.024, height, isEnd ? 0.06 : 0.044),
      timberMat,
    );
    stile.position.set(sx + (i === 0 ? 0.019 : i === subBays ? -0.019 : 0), 0, 0);
    tWrap.add(stile);

    // Subtle carved drop pendant bead (垂莲珠) at end corners of bottom border
    if (isEnd) {
      const drop = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, 0.042), timberMat);
      drop.position.set(sx + (i === 0 ? 0.06 : -0.06), -height / 2 - 0.02, 0);
      tWrap.add(drop);
    }
  }
  timberGroup.add(tWrap);

  const lWrap = new THREE.Group();
  lWrap.position.set(x, y, z);
  lWrap.rotation.y = rotY;
  const innerW = Math.max(0.2, span - 0.06);
  const innerH = Math.max(0.08, height - 0.06);
  const pF = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), valanceMat);
  pF.position.z = 0.012;
  const pB = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), valanceMat);
  pB.position.z = -0.012;
  lWrap.add(pF, pB);
  latticeGroup.add(lWrap);
}

/** Cantilevered carved wooden corbel bracket supporting 2nd-floor Pingzuo balconies (平座斗拱 / 牛腿) */
function addCantileverCorbel(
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

  // Curved stepped Niutui corbel arm projecting outward along +Z
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.36, 0);
  shape.lineTo(0.36, -0.09);
  shape.quadraticCurveTo(0.26, -0.14, 0.18, -0.22);
  shape.quadraticCurveTo(0.11, -0.32, 0.06, -0.4);
  shape.lineTo(0, -0.4);
  shape.closePath();

  const armGeo = createSolidExtrudeGeometry(shape, 0.085, true, { curveSegments: 4 });
  armGeo.rotateY(-Math.PI / 2);
  const arm = new THREE.Mesh(armGeo, timberMat);

  // Upper transverse bearing cap block (平座坐斗 + 横拱)
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.14), timberMat);
  cap.position.set(0, -0.032, 0.25);
  const lowerBlock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), timberMat);
  lowerBlock.position.set(0, -0.16, 0.12);

  g.add(arm, cap, lowerBlock);
  timberGroup.add(g);
}

/** Complete Suzhou carved wooden balcony balustrade run (地栿 + 望柱 + 栏板花格 + 立棂 + 寻杖) */
function addCarvedBalustradeRun(
  timberGroup: THREE.Group,
  latticeGroup: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  baseY: number,
  railH: number,
  timberMat: THREE.Material,
  fretMat: THREE.Material,
  includeStartPost = true,
  includeEndPost = true,
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.25) return;
  const ang = Math.atan2(dx, dz);

  const tWrap = new THREE.Group();
  tWrap.position.set((x1 + x2) / 2, baseY, (z1 + z2) / 2);
  tWrap.rotation.y = ang;

  // Lower curb (地栿), mid tie rail (横枋), and molded top handrail (寻杖)
  const botCurb = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, len), timberMat);
  botCurb.position.y = 0.04;
  const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, len), timberMat);
  midRail.position.y = railH - 0.14;
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.058, len + 0.04), timberMat);
  topRail.position.y = railH;
  tWrap.add(botCurb, midRail, topRail);

  const bays = Math.max(1, Math.round(len / 1.15));
  const bayLen = len / bays;

  for (let i = 0; i <= bays; i++) {
    const isStart = i === 0;
    const isEnd = i === bays;
    if ((isStart && !includeStartPost) || (isEnd && !includeEndPost)) continue;
    const pz = -len / 2 + i * bayLen;
    const postW = isStart || isEnd ? 0.095 : 0.078;
    const post = new THREE.Mesh(new THREE.BoxGeometry(postW, railH + 0.11, postW), timberMat);
    post.position.set(0, (railH + 0.11) / 2, pz);
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(postW * 1.24, 0.036, postW * 1.24),
      timberMat,
    );
    collar.position.set(0, railH + 0.09, pz);
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(postW * 0.56, 6, 4),
      timberMat,
    );
    finial.scale.set(1, 1.15, 1);
    finial.position.set(0, railH + 0.145, pz);
    tWrap.add(post, collar, finial);
  }

  // Slender vertical baluster stiles + upper openwork lattice teeth inside each bay
  const lWrap = new THREE.Group();
  lWrap.position.set((x1 + x2) / 2, baseY, (z1 + z2) / 2);
  lWrap.rotation.y = ang;

  const panelH = Math.max(0.18, railH - 0.24);
  const panelCenterY = 0.08 + panelH / 2;

  for (let b = 0; b < bays; b++) {
    const zStart = -len / 2 + b * bayLen + 0.05;
    const zEnd = -len / 2 + (b + 1) * bayLen - 0.05;
    const spanLen = zEnd - zStart;
    if (spanLen < 0.16) continue;
    const zMid = (zStart + zEnd) / 2;

    // 2 slender vertical timber stiles framing the carved openwork panel
    for (const frac of [0.33, 0.67]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.034, railH - 0.08, 0.034), timberMat);
      st.position.set(0, railH / 2, zStart + spanLen * frac);
      tWrap.add(st);
    }

    // Twin alpha-tested fretwork lattice panels (栏板花格)
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(spanLen, panelH), fretMat);
    p1.rotation.y = Math.PI / 2;
    p1.position.set(0.012, panelCenterY, zMid);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(spanLen, panelH), fretMat);
    p2.rotation.y = -Math.PI / 2;
    p2.position.set(-0.012, panelCenterY, zMid);
    lWrap.add(p1, p2);
  }

  timberGroup.add(tWrap);
  latticeGroup.add(lWrap);
}

/**
 * Extruded whitewashed plaster wall pierced with a true recessed dark-timber side lattice window (支摘窗)
 * + Qing-stone base skirting, projecting stone sill, stepped timber surround, 3D muntins, & warm night glass.
 */
function addPlasterWallWithCarvedWindow(
  parts: StructuralGroups,
  wallLen: number,
  wallH: number,
  wallThick: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  winW: number,
  winH: number,
  pattern: LatticePattern,
  plasterMat: THREE.Material,
  timberMat: THREE.Material,
  stoneMat: THREE.Material,
  timberFinish: TimberFinish = 'chestnut',
  includeSkirt = true,
) {
  const safeWinW = Math.min(winW, Math.max(0.42, wallLen - 0.68));
  const safeWinH = Math.min(winH, Math.max(0.42, wallH - 0.72));
  const canCutHole = wallLen >= 1.15 && wallH >= 1.15 && safeWinW > 0.35 && safeWinH > 0.35;
  const winCY = Math.min(wallH * 0.07, (wallH - safeWinH) * 0.5 - 0.24);

  const lWrap = new THREE.Group();
  lWrap.position.set(x, y, z);
  lWrap.rotation.y = rotY;

  const tWrap = new THREE.Group();
  tWrap.position.set(x, y, z);
  tWrap.rotation.y = rotY;

  const fWrap = new THREE.Group();
  fWrap.position.set(x, y, z);
  fWrap.rotation.y = rotY;

  if (canCutHole) {
    const shape = new THREE.Shape();
    shape.moveTo(-wallLen / 2, -wallH / 2);
    shape.lineTo(wallLen / 2, -wallH / 2);
    shape.lineTo(wallLen / 2, wallH / 2);
    shape.lineTo(-wallLen / 2, wallH / 2);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-safeWinW / 2, winCY - safeWinH / 2);
    hole.lineTo(-safeWinW / 2, winCY + safeWinH / 2);
    hole.lineTo(safeWinW / 2, winCY + safeWinH / 2);
    hole.lineTo(safeWinW / 2, winCY - safeWinH / 2);
    hole.closePath();
    shape.holes.push(hole);

    const wallGeo = normalizeWallPlanarUVs(createSolidExtrudeGeometry(shape, wallThick, true), wallLen);
    lWrap.add(new THREE.Mesh(wallGeo, plasterMat));

    // Stepped dark-timber outer frame jambs & lintel (支摘窗框) + recessed inner lining
    const outerD = wallThick + 0.075;
    const innerD = wallThick + 0.03;
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(safeWinW + 0.16, 0.075, outerD), timberMat);
    fTop.position.set(0, winCY + safeWinH / 2 + 0.032, 0);
    const fBot = new THREE.Mesh(new THREE.BoxGeometry(safeWinW + 0.16, 0.065, innerD), timberMat);
    fBot.position.set(0, winCY - safeWinH / 2 - 0.028, 0);
    const fL = new THREE.Mesh(new THREE.BoxGeometry(0.075, safeWinH + 0.12, outerD), timberMat);
    fL.position.set(-safeWinW / 2 - 0.032, winCY, 0);
    const fR = fL.clone();
    fR.position.x = safeWinW / 2 + 0.032;

    // 3D crossed timber muntin mullions inside recessed reveal
    const midTransom = new THREE.Mesh(new THREE.BoxGeometry(safeWinW, 0.032, 0.044), timberMat);
    midTransom.position.set(0, winCY + safeWinH * 0.18, 0);
    const midMullion = new THREE.Mesh(new THREE.BoxGeometry(0.032, safeWinH, 0.044), timberMat);
    midMullion.position.set(0, winCY, 0);
    tWrap.add(fTop, fBot, fL, fR, midTransom, midMullion);

    // Projecting window sill (ground floor: carved Qing-stone 青石窗台板; upper floor: carved wood sill 木窗台)
    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(safeWinW + 0.28, 0.085, wallThick + 0.15),
      includeSkirt ? stoneMat : timberMat,
    );
    sill.position.set(0, winCY - safeWinH / 2 - 0.072, 0);
    (includeSkirt ? fWrap : tWrap).add(sill);

    // Crisp twin alpha-tested fretwork planes + warm glowing translucent paper/glass backing (scoped reuse per element)
    let matMap = parts.lattice.userData._latticeMats as Map<string, THREE.MeshStandardMaterial> | undefined;
    if (!matMap) {
      matMap = new Map();
      parts.lattice.userData._latticeMats = matMap;
    }
    const fretKey = `fret_${pattern}_${timberFinish}`;
    let fretMat = matMap.get(fretKey);
    if (!fretMat) {
      const fretTex = getLatticeTexture(pattern, true);
      fretMat = markWettable(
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
      matMap.set(fretKey, fretMat);
    }
    const glassKey = 'glass_0.22';
    let glassMat = matMap.get(glassKey);
    if (!glassMat) {
      glassMat = new THREE.MeshStandardMaterial({
        color: 0xf7f1e3,
        roughness: 0.38,
        metalness: 0.04,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
        emissive: new THREE.Color(0xffb562),
        emissiveIntensity: 0.0,
      });
      glassMat.userData.baseOpacity = 0.22;
      glassMat.userData.alwaysTransparent = true;
      glassMat.userData.windowGlow = true;
      matMap.set(glassKey, glassMat);
    }

    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(safeWinW - 0.02, safeWinH - 0.02), fretMat);
    f1.position.set(0, winCY, 0.018);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(safeWinW - 0.02, safeWinH - 0.02), fretMat);
    f2.position.set(0, winCY, -0.018);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(safeWinW - 0.02, safeWinH - 0.02), glassMat);
    gl.position.set(0, winCY, 0);
    lWrap.add(gl, f1, f2);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(wallLen, wallH, wallThick), plasterMat);
    lWrap.add(body);
  }

  // Qing-stone base wainscot skirting (墙裙青石勒脚) + slim top cornice molding
  if (includeSkirt) {
    const skirtH = Math.min(0.32, wallH * 0.14);
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(wallLen + 0.02, skirtH, wallThick + 0.05),
      stoneMat,
    );
    skirt.position.y = -wallH / 2 + skirtH / 2;
    fWrap.add(skirt);
  }
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(wallLen + 0.04, 0.06, wallThick + 0.05),
    timberMat,
  );
  cornice.position.y = wallH / 2 - 0.03;
  tWrap.add(cornice);

  parts.lattice.add(lWrap);
  parts.timber.add(tWrap);
  if (fWrap.children.length > 0) {
    parts.foundation.add(fWrap);
  }
}

/** Full 3D stepped dark-brick circular arch surround ring (砖雕满月门套) hugging both faces of a moon gate */
function addCircularBrickArchFrame(
  timberGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  wallThick: number,
  rotY: number,
  brickMat: THREE.Material,
  yClipMin = -999,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const makeRing = (rIn: number, rOut: number, depth: number) => {
    const segs = 44;
    const shape = new THREE.Shape();
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const px = Math.cos(a) * rOut;
      const py = Math.max(yClipMin, Math.sin(a) * rOut);
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();

    const hole = new THREE.Path();
    for (let i = segs; i >= 0; i--) {
      const a = (i / segs) * Math.PI * 2;
      const px = Math.cos(a) * rIn;
      const py = Math.max(yClipMin + 0.02, Math.sin(a) * rIn);
      if (i === segs) hole.moveTo(px, py);
      else hole.lineTo(px, py);
    }
    hole.closePath();
    shape.holes.push(hole);

    const geo = createSolidExtrudeGeometry(shape, depth, true);
    return new THREE.Mesh(geo, brickMat);
  };

  // Inner reveal sleeve + main stepped carved arch surround + slim outer relief fillet
  g.add(makeRing(radius - 0.015, radius + 0.032, wallThick + 0.025));
  g.add(makeRing(radius + 0.018, radius + 0.135, wallThick + 0.095));
  g.add(makeRing(radius + 0.125, radius + 0.175, wallThick + 0.055));

  timberGroup.add(g);
}

/** Subtle interior classical timber purlins & king-post ceiling trusses (轩顶木构 / 桁条 + 瓜柱) */
function addInteriorCeilingFraming(
  timberGroup: THREE.Group,
  width: number,
  depth: number,
  beamY: number,
  roofH: number,
  colsX: number[],
  timberMat: THREE.Material,
) {
  // Longitudinal ceiling purlins (金檩 / 脊檩) visible cleanly through open lattice doors
  const purlinOffsets: [number, number][] = [
    [-depth * 0.25, beamY + Math.min(0.32, roofH * 0.22)],
    [0, beamY + Math.min(0.56, roofH * 0.42)],
    [depth * 0.25, beamY + Math.min(0.32, roofH * 0.22)],
  ];
  for (const [pz, py] of purlinOffsets) {
    const purlin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, width - 0.12, 8),
      timberMat,
    );
    purlin.rotation.z = Math.PI / 2;
    purlin.position.set(0, py, pz);
    timberGroup.add(purlin);
  }
  // Stepped short king-posts (瓜柱 + 驼峰) atop each transverse crescent beam
  for (const cx of colsX) {
    const strutH = Math.min(0.46, roofH * 0.34);
    const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.095, strutH, 0.095), timberMat);
    kingPost.position.set(cx, beamY + strutH / 2 + 0.06, 0);
    const camelBlock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.26), timberMat);
    camelBlock.position.set(cx, beamY + 0.09, 0);
    timberGroup.add(kingPost, camelBlock);
  }
}

/**
 * Low-poly crisp box primitive omitting hidden floor/joint faces for lean hall furnishings.
 */
function makeTrimmedBoxGeometry(
  w: number,
  h: number,
  d: number,
  skipBottom = true,
  skipTop = false,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const idx = geo.index;
  const nrm = geo.getAttribute('normal');
  if (!idx || !nrm) return geo;

  const kept: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    const ny = nrm.getY(a);
    if (skipBottom && ny < -0.5) continue;
    if (skipTop && ny > 0.5) continue;
    kept.push(a, b, c);
  }
  geo.setIndex(kept);
  return geo;
}

interface HallInteriorOptions {
  floorY: number;
  ceilingY: number;
  hallW: number;
  hallD: number;
  timberMat: THREE.Material;
  accentMat?: THREE.Material;
  screenZ?: number;
  lanternZ?: number;
  scale?: number;
  upperFloor?: {
    ceilingY: number;
    lanternZ?: number;
    scale?: number;
  };
}

/**
 * Lean classical Suzhou hall interior furnishings clearly visible through the open central 明间
 * doorway & translucent lattice doors:
 * - Rosewood altar table (条案) + pair of flanking 太师椅 armchairs (< 80 tris total: 74 tris!)
 * - 3-panel wooden partition screen (屏风) + shared painted Jiangnan ink-landscape hanging scroll (中堂山水挂画)
 * - Central overhead warm amber palace lantern (宫灯) coupled to atmosphere time-of-day glow
 * All interior timber meshes merge directly into `parts.timber`; scrolls & lanterns batch globally (<= +2 draw calls!).
 */
function addClassicalHallInterior(parts: StructuralGroups, opts: HallInteriorOptions): void {
  const sc = opts.scale ?? 0.92;
  const floorY = opts.floorY;
  const screenZ = opts.screenZ ?? -opts.hallD * 0.28;
  const lanternZ = opts.lanternZ ?? opts.hallD * 0.08;
  const woodMat = opts.timberMat;
  const lanternFrameMat = opts.accentMat ?? woodMat;

  // --- 1. REAR WOODEN 3-PANEL PARTITION SCREEN (屏风) + HANGING SCROLL (中堂山水挂画) ---
  const screenW = Math.min(opts.hallW * 0.42, 1.72 * sc);
  const screenH = Math.min(opts.ceilingY - floorY - 0.34, 2.08 * sc);
  const centerPanel = new THREE.Mesh(
    makeTrimmedBoxGeometry(screenW, screenH, 0.072 * sc, true, false),
    woodMat,
  );
  centerPanel.position.set(0, floorY + screenH / 2, screenZ);
  const topCrest = new THREE.Mesh(
    makeTrimmedBoxGeometry(screenW + 0.14 * sc, 0.075 * sc, 0.115 * sc, false, false),
    woodMat,
  );
  topCrest.position.set(0, floorY + screenH + 0.025 * sc, screenZ);
  const screenFoot = new THREE.Mesh(
    makeTrimmedBoxGeometry(screenW + 0.18 * sc, 0.085 * sc, 0.22 * sc, true, false),
    woodMat,
  );
  screenFoot.position.set(0, floorY + 0.042 * sc, screenZ);
  parts.timber.add(centerPanel, topCrest, screenFoot);

  // Angled flanking folding screen wings
  const wingW = 0.42 * sc;
  const wingH = screenH * 0.92;
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(
      makeTrimmedBoxGeometry(wingW, wingH, 0.055 * sc, true, false),
      woodMat,
    );
    wing.position.set(sx * (screenW / 2 + wingW * 0.44), floorY + wingH / 2, screenZ + 0.08 * sc);
    wing.rotation.y = -sx * 0.3;
    parts.timber.add(wing);
  }

  // Painted Jiangnan ink-landscape hanging scroll (shared cached CanvasTexture -> 1 batched draw call!)
  const scrollW = Math.min(screenW * 0.56, 0.92 * sc);
  const scrollH = Math.min(screenH * 0.78, 1.54 * sc);
  const scrollMat = createHallScrollMaterial();
  const scrollMesh = new THREE.Mesh(new THREE.PlaneGeometry(scrollW, scrollH), scrollMat);
  scrollMesh.position.set(0, floorY + screenH * 0.54, screenZ + 0.044 * sc);
  scrollMesh.userData.noShadowCast = true;
  parts.timber.add(scrollMesh);

  // --- 2. CENTRAL ALTAR TABLE (条案, 34 tris) + PAIR OF FLANKING 太师椅 ARMCHAIRS (40 tris) = 74 tris (< 80!) ---
  const tableW = Math.min(opts.hallW * 0.36, 1.5 * sc);
  const tableH = 0.78 * sc;
  const tableD = 0.36 * sc;
  const tableZ = screenZ + 0.34 * sc;

  const tableTop = new THREE.Mesh(
    makeTrimmedBoxGeometry(tableW, 0.072 * sc, tableD, true, false), // 10 tris
    woodMat,
  );
  tableTop.position.set(0, floorY + tableH - 0.036 * sc, tableZ);

  const legH = tableH - 0.072 * sc;
  const legGeo = makeTrimmedBoxGeometry(0.075 * sc, legH, tableD * 0.82, true, true); // 8 tris each
  const leftLeg = new THREE.Mesh(legGeo, woodMat);
  leftLeg.position.set(-tableW * 0.41, floorY + legH / 2, tableZ);
  const rightLeg = new THREE.Mesh(legGeo, woodMat);
  rightLeg.position.set(tableW * 0.41, floorY + legH / 2, tableZ);

  const stretcher = new THREE.Mesh(
    makeTrimmedBoxGeometry(tableW * 0.78, 0.068 * sc, 0.048 * sc, true, true), // 8 tris
    woodMat,
  );
  stretcher.position.set(0, floorY + tableH - 0.14 * sc, tableZ);
  parts.timber.add(tableTop, leftLeg, rightLeg, stretcher);

  const chairW = 0.48 * sc;
  const seatH = 0.43 * sc;
  const chairD = 0.44 * sc;
  const backH = 0.54 * sc;
  const seatGeo = makeTrimmedBoxGeometry(chairW, seatH, chairD, true, false); // 10 tris
  const backGeo = makeTrimmedBoxGeometry(chairW * 0.96, backH, 0.072 * sc, true, false); // 10 tris
  const chairSpanX = Math.min(opts.hallW * 0.24, 0.74 * sc);
  const chairZ = screenZ + 0.64 * sc;

  for (const sx of [-1, 1]) {
    const chair = new THREE.Group();
    chair.position.set(sx * chairSpanX, floorY, chairZ);
    chair.rotation.y = -sx * 0.22;

    const seat = new THREE.Mesh(seatGeo, woodMat);
    seat.position.y = seatH / 2;
    const back = new THREE.Mesh(backGeo, woodMat);
    back.position.set(0, seatH + backH / 2, -chairD * 0.41);
    chair.add(seat, back);
    parts.timber.add(chair);
  }

  // --- 3. CENTRAL OVERHEAD WARM PALACE LANTERN (宫灯, 1 batched glow draw call!) ---
  const interiorGlowMat = createInteriorLanternGlowMaterial();
  const mountInteriorLantern = (ly: number, lz: number, lScale: number) => {
    const g = new THREE.Group();
    g.position.set(0, ly, lz);
    g.scale.setScalar(lScale);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 5), lanternFrameMat);
    cord.position.y = -0.12;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, 0.07, 6), lanternFrameMat);
    cap.position.y = -0.26;
    const lanternCore = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.135, 0.3, 6), interiorGlowMat);
    lanternCore.position.y = -0.44;
    lanternCore.userData.noShadowCast = true;
    const bottomRing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.075, 0.055, 6), lanternFrameMat);
    bottomRing.position.y = -0.61;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 5), lanternFrameMat);
    finial.rotation.x = Math.PI;
    finial.position.y = -0.7;

    g.add(cord, cap, lanternCore, bottomRing, finial);
    parts.timber.add(g);
  };

  mountInteriorLantern(opts.ceilingY - 0.04, lanternZ, Math.max(0.84, sc));
  if (opts.upperFloor) {
    mountInteriorLantern(
      opts.upperFloor.ceilingY - 0.04,
      opts.upperFloor.lanternZ ?? 0,
      opts.upperFloor.scale ?? 0.78,
    );
  }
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
// R11 Bespoke Signature Architectural Models (9 Museum-Grade Suzhou Landmarks)
// ============================================================================

const cachedBrickTextures = new Map<'red' | 'bluegrey', THREE.CanvasTexture>();

function getRepublicanBrickTexture(variant: 'red' | 'bluegrey'): THREE.CanvasTexture | null {
  const existing = cachedBrickTextures.get(variant);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = variant === 'red' ? '#cfc6b8' : '#b8bec2';
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = ((r * 13 + c * 7) % 5) - 2;
        if (variant === 'red') {
          ctx.fillStyle = `rgb(${156 + shade * 6}, ${78 + shade * 4}, ${62 + shade * 3})`;
        } else {
          ctx.fillStyle = `rgb(${94 + shade * 5}, ${104 + shade * 5}, ${114 + shade * 5})`;
        }
        ctx.fillRect(c * cw + offset + 1.2, r * rh + 1.2, cw - 2.4, rh - 2.4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedBrickTextures.set(variant, tex);
  return tex;
}

/** Sculpted hanging floral-basket eave capital (倒挂花篮 — 东山/西山雕花楼 signature) */
function addHangingFloralBasket(
  timberGroup: THREE.Group,
  x: number,
  y: number,
  z: number,
  crimsonMat: THREE.Material,
  goldMat: THREE.Material,
  scale = 1.0,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.075, 8), goldMat);
  collar.position.y = -0.04;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 0.14, 8), crimsonMat);
  stem.position.y = -0.14;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.115, 0.075, 8), goldMat);
  rim.position.y = -0.24;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.068, 0.19, 8), crimsonMat);
  body.position.y = -0.37;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 4, 8), goldMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = -0.35;
  const lotusDrop = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.15, 6), goldMat);
  lotusDrop.rotation.x = Math.PI;
  lotusDrop.position.y = -0.53;

  g.add(collar, stem, rim, body, band, lotusDrop);
  timberGroup.add(g);
}

/** Pierced plaster wall with genuine semicircular arched wooden lattice window (拱券花窗) */
function addArchedLatticeWall(
  parts: StructuralGroups,
  wallW: number,
  wallH: number,
  thick: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  winW: number,
  winH: number,
  plasterMat: THREE.Material,
  timberMat: THREE.Material,
  glassMat: THREE.Material,
  fretMat: THREE.Material,
) {
  const lWrap = new THREE.Group();
  lWrap.position.set(x, y, z);
  lWrap.rotation.y = rotY;
  const tWrap = new THREE.Group();
  tWrap.position.set(x, y, z);
  tWrap.rotation.y = rotY;

  const r = Math.min(winW * 0.5, wallW * 0.36);
  const rectH = Math.max(0.28, winH - r);
  const botY = -wallH * 0.22;
  const springY = botY + rectH;

  const wallShape = new THREE.Shape();
  wallShape.moveTo(-wallW / 2, -wallH / 2);
  wallShape.lineTo(wallW / 2, -wallH / 2);
  wallShape.lineTo(wallW / 2, wallH / 2);
  wallShape.lineTo(-wallW / 2, wallH / 2);
  wallShape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-r, botY);
  hole.lineTo(-r, springY);
  hole.absarc(0, springY, r, Math.PI, 0, true);
  hole.lineTo(r, botY);
  hole.closePath();
  wallShape.holes.push(hole);

  lWrap.add(new THREE.Mesh(createSolidExtrudeGeometry(wallShape, thick, true, { curveSegments: 8 }), plasterMat));

  // Stepped dark-timber semicircular arch frame ring + vertical jambs & sill
  const frameShape = new THREE.Shape();
  const rOut = r + 0.065;
  frameShape.moveTo(-rOut, botY - 0.05);
  frameShape.lineTo(rOut, botY - 0.05);
  frameShape.lineTo(rOut, springY);
  frameShape.absarc(0, springY, rOut, 0, Math.PI, false);
  frameShape.lineTo(-rOut, botY - 0.05);
  frameShape.closePath();
  const frameHole = new THREE.Path();
  frameHole.moveTo(-r, botY);
  frameHole.lineTo(-r, springY);
  frameHole.absarc(0, springY, r, Math.PI, 0, true);
  frameHole.lineTo(r, botY);
  frameHole.closePath();
  frameShape.holes.push(frameHole);
  tWrap.add(new THREE.Mesh(createSolidExtrudeGeometry(frameShape, thick + 0.055, true, { curveSegments: 8 }), timberMat));

  // Crossed timber mullions + warm translucent glass & carved lattice fretwork
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.028, rectH + r, 0.04), timberMat);
  mullionV.position.set(0, botY + (rectH + r) * 0.5, 0);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(r * 2, 0.028, 0.04), timberMat);
  mullionH.position.set(0, springY, 0);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(rOut * 2 + 0.1, 0.065, thick + 0.1), timberMat);
  sill.position.set(0, botY - 0.06, 0);
  tWrap.add(mullionV, mullionH, sill);

  const paneShape = new THREE.Shape();
  paneShape.moveTo(-r, botY);
  paneShape.lineTo(r, botY);
  paneShape.lineTo(r, springY);
  paneShape.absarc(0, springY, r, 0, Math.PI, false);
  paneShape.closePath();
  const paneGeo = new THREE.ShapeGeometry(paneShape, 8);
  lWrap.add(new THREE.Mesh(paneGeo, glassMat));
  const fretF = new THREE.Mesh(paneGeo, fretMat);
  fretF.position.z = 0.016;
  const fretB = new THREE.Mesh(paneGeo, fretMat);
  fretB.position.z = -0.016;
  lWrap.add(fretF, fretB);

  parts.lattice.add(lWrap);
  parts.timber.add(tWrap);
}

/**
 * R11 #1: 拙政园 卅六鸳鸯馆 (blue_glass_mandarin)
 * Authentic twin parallel roll-roof Mandarin Duck Hall (双卷棚顶) with cobalt/sapphire
 * translucent stained-glass lattice panes (#1b57b8), 4 distinct corner ear-room bays (四隅耳室),
 * warm interior wood coffered ceiling, and plaque/couplet compatibility.
 */
function buildBlueGlassMandarinHall(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const timberFinish = el.timberFinish ?? 'chestnut';
  const timberMat = createTimberMaterial(timberFinish);
  const warmCeilingMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getTimberTextureSet('nanmu').map,
      normalMap: getTimberTextureSet('nanmu').normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: 0xd99b56,
      roughness: 0.46,
      metalness: 0.06,
    }),
    0.1,
  );
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0xd2d7da);
  const copeMat = createStoneMaterial(0xe2e5e6);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();
  const latticePattern = el.latticePattern ?? 'begonia';

  // Signature cobalt/sapphire stained-glass panes (#1b57b8) with specular sheen & soft blue tint
  const blueGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1b57b8,
    roughness: 0.14,
    metalness: 0.14,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0x2d74eb),
    emissiveIntensity: 0.14,
  });
  blueGlassMat.userData.baseOpacity = 0.48;
  blueGlassMat.userData.alwaysTransparent = true;
  blueGlassMat.userData.windowGlow = true;

  const valanceMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getLatticeTexture(latticePattern, true),
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      color: TIMBER_HEX[timberFinish],
      roughness: 0.62,
    }),
    0.1,
  );

  const mainW = 5.8;
  const mainD = 4.6;
  const wallH = 3.08;
  const plinthH = 0.52;
  const earW = 1.12;
  const earD = 1.52;
  const earH = 2.46;

  // --- 1. FOUNDATION TERRACE & FRONT/REAR STONE STEPS ---
  const baseH = plinthH + 0.14;
  const mainBase = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.9, baseH, mainD + 0.9), stoneMat);
  mainBase.position.y = plinthH - baseH / 2;
  const mainCoping = new THREE.Mesh(new THREE.BoxGeometry(mainW + 1.04, 0.075, mainD + 1.04), copeMat);
  mainCoping.position.y = plinthH - 0.025;
  parts.foundation.add(mainBase, mainCoping);

  const stepW = 2.25;
  for (const sz of [-1, 1]) {
    for (let s = 0; s < 3; s++) {
      const sh = plinthH * ((3 - s) / 3);
      const step = new THREE.Mesh(new THREE.BoxGeometry(stepW, sh, 0.28), stoneMat);
      step.position.set(0, sh / 2, sz * (mainD / 2 + 0.54 + s * 0.24));
      parts.foundation.add(step);
    }
  }

  // --- 2. CENTRAL TWIN-HALL TIMBER COLONNADE, DOUGONG & WARM WOOD CEILING ---
  const colsX = [-mainW / 2, -mainW * 0.18, mainW * 0.18, mainW / 2];
  const colsZ = [-mainD / 2, 0, mainD / 2];
  const beamY = plinthH + wallH - 0.1;

  for (const cx of colsX) {
    for (const cz of colsZ) {
      if (cz === 0 && Math.abs(cx) < mainW * 0.45) continue;
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, plinthH, wallH, 0.105, timberMat, stoneMat);
      if (cz !== 0) {
        addDougongBracket(parts.timber, cx, beamY + 0.01, cz, cz > 0 ? 0 : Math.PI, timberMat, 0.96);
      }
    }
    addCrescentBeam(parts.timber, cx, beamY - 0.1, mainD * 0.25, mainD * 0.48, Math.PI / 2, warmCeilingMat, 0.13, 0.13);
    addCrescentBeam(parts.timber, cx, beamY - 0.1, -mainD * 0.25, mainD * 0.48, Math.PI / 2, warmCeilingMat, 0.13, 0.13);
  }

  for (const cz of [-mainD / 2, 0, mainD / 2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.22, 0.17, 0.15), timberMat);
    beam.position.set(0, beamY, cz);
    parts.timber.add(beam);
  }
  for (const sx of [-1, 1]) {
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.17, mainD + 0.22), timberMat);
    sideBeam.position.set(sx * (mainW / 2), beamY, 0);
    parts.timber.add(sideBeam);
  }

  // Warm honey-wood twin vaulted interior ceiling coffers & purlins (轩顶木棚)
  for (const sz of [-1, 1]) {
    const zMid = sz * (mainD * 0.25);
    const ceilBoard = new THREE.Mesh(new THREE.BoxGeometry(mainW - 0.14, 0.07, mainD * 0.46), warmCeilingMat);
    ceilBoard.position.set(0, beamY + 0.28, zMid);
    const ridgePurlin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, mainW - 0.1, 8), warmCeilingMat);
    ridgePurlin.rotation.z = Math.PI / 2;
    ridgePurlin.position.set(0, beamY + 0.48, zMid);
    parts.timber.add(ceilBoard, ridgePurlin);
  }

  // Framed Gualuo & QueTi across front & rear bays
  for (let i = 0; i < colsX.length - 1; i++) {
    const lx = colsX[i];
    const rx = colsX[i + 1];
    const bayW = rx - lx - 0.16;
    const bayMid = (lx + rx) * 0.5;
    for (const cz of [-mainD / 2, mainD / 2]) {
      addQueTiBracket(parts.timber, lx, beamY - 0.08, cz, 0, timberMat, 0.94);
      addQueTiBracket(parts.timber, rx, beamY - 0.08, cz, Math.PI, timberMat, 0.94);
      addFramedGualuo(parts.timber, parts.lattice, bayMid, beamY - 0.25, cz, bayW, 0.32, 0, timberMat, valanceMat);
    }
  }

  // --- 3. COBALT-SAPPHIRE STAINED-GLASS LATTICE FACADES & INTERIOR PARTITION ---
  const panelY = plinthH + (wallH - 0.22) / 2;
  const innerBayHalfX = mainW * 0.18;
  const wingW = mainW / 2 - innerBayHalfX - 0.16;
  const wingCX = innerBayHalfX + 0.06 + wingW / 2;

  for (const sz of [-1, 1]) {
    const fz = sz * (mainD / 2 - 0.05);
    const rot = sz > 0 ? 0 : Math.PI;
    for (const sx of [-1, 1]) {
      addLatticePanel(parts.lattice, wingW, wallH - 0.22, sx * wingCX, panelY, fz, rot, latticePattern, timberMat, timberFinish, {
        seeThrough: true,
        glassMat: blueGlassMat,
      });
      // Folded doorway side leaves framing open entrance
      addLatticePanel(parts.lattice, 0.34, wallH - 0.24, sx * (innerBayHalfX - 0.2), panelY, fz - sz * 0.12, rot + sx * Math.PI * 0.34, latticePattern, timberMat, timberFinish, {
        seeThrough: true,
        glassMat: blueGlassMat,
      });
    }
    // Cobalt stained-glass upper entrance transom (蓝色玻璃亮格门楣)
    addLatticePanel(parts.lattice, innerBayHalfX * 2 - 0.14, 0.56, 0, plinthH + wallH - 0.4, fz, rot, latticePattern, timberMat, timberFinish, {
      seeThrough: true,
      skipSkirt: true,
      glassMat: blueGlassMat,
    });
  }

  // Recessed central side porch cobalt lattice screens (between the front & rear ear-rooms)
  const midSideSpan = mainD - earD * 2 - 0.16;
  for (const sx of [-1, 1]) {
    addLatticePanel(parts.lattice, midSideSpan, wallH - 0.22, sx * (mainW / 2 - 0.05), panelY, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, latticePattern, timberMat, timberFinish, {
      seeThrough: true,
      glassMat: blueGlassMat,
    });
  }

  // Central Mandarin-Duck carved begonia partition screen (鸳鸯花罩) with cobalt glass transom
  const screenW = mainW - 0.32;
  addLatticePanel(parts.lattice, screenW * 0.3, wallH - 0.24, -screenW * 0.35, panelY, 0, 0, 'begonia', warmCeilingMat, 'nanmu', {
    seeThrough: true,
    glassMat: blueGlassMat,
  });
  addLatticePanel(parts.lattice, screenW * 0.3, wallH - 0.24, screenW * 0.35, panelY, 0, 0, 'begonia', warmCeilingMat, 'nanmu', {
    seeThrough: true,
    glassMat: blueGlassMat,
  });
  addLatticePanel(parts.lattice, screenW * 0.4, (wallH - 0.24) * 0.32, 0, plinthH + wallH - 0.54, 0, 0, 'begonia', warmCeilingMat, 'nanmu', {
    seeThrough: true,
    skipSkirt: true,
    glassMat: blueGlassMat,
  });

  // --- 4. FOUR DISTINCT CORNER EAR-ROOM BAYS (四隅耳室) WITH COBALT GLASS WINDOWS ---
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const ex = sx * (mainW / 2 + earW / 2 - 0.04);
      const ez = sz * (mainD / 2 - earD / 2);

      // Grounded ear-room stone plinth
      const earPlinth = new THREE.Mesh(new THREE.BoxGeometry(earW + 0.28, baseH - 0.04, earD + 0.28), stoneMat);
      earPlinth.position.set(ex, plinthH - (baseH - 0.04) / 2 - 0.02, ez);
      const earCope = new THREE.Mesh(new THREE.BoxGeometry(earW + 0.36, 0.06, earD + 0.36), copeMat);
      earCope.position.set(ex, plinthH - 0.04, ez);
      parts.foundation.add(earPlinth, earCope);

      // Outer ear-room columns & eave beams
      for (const ezOff of [-earD / 2 + 0.06, earD / 2 - 0.06]) {
        addColumnWithPlinth(parts.foundation, parts.timber, sx * (mainW / 2 + earW - 0.08), ez + ezOff, plinthH, earH, 0.075, timberMat, stoneMat);
      }
      const earBeamOut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, earD + 0.08), timberMat);
      earBeamOut.position.set(sx * (mainW / 2 + earW - 0.08), plinthH + earH - 0.06, ez);
      const earBeamEnd = new THREE.Mesh(new THREE.BoxGeometry(earW + 0.1, 0.13, 0.12), timberMat);
      earBeamEnd.position.set(ex, plinthH + earH - 0.06, sz * (mainD / 2 - 0.06));
      parts.timber.add(earBeamOut, earBeamEnd);

      // Outer & front/rear cobalt-glass lattice walls on each ear-room
      const earPanelY = plinthH + (earH - 0.14) / 2;
      addLatticePanel(parts.lattice, earD - 0.18, earH - 0.18, sx * (mainW / 2 + earW - 0.08), earPanelY, ez, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 'ice_crack', timberMat, timberFinish, {
        seeThrough: true,
        glassMat: blueGlassMat,
      });
      addLatticePanel(parts.lattice, earW - 0.16, earH - 0.18, ex, earPanelY, sz * (mainD / 2 - 0.06), sz > 0 ? 0 : Math.PI, 'ice_crack', timberMat, timberFinish, {
        seeThrough: true,
        glassMat: blueGlassMat,
      });
      // Solid plaster inner-side flank wall for structural crispness
      const innerSideWall = new THREE.Mesh(new THREE.BoxGeometry(earW - 0.1, earH - 0.12, 0.14), plasterMat);
      innerSideWall.position.set(ex, earPanelY, ez - sz * (earD / 2 - 0.07));
      parts.lattice.add(innerSideWall);

      // Petite curved roll-roof crowning each corner ear-room
      const earRoofWrap = new THREE.Group();
      earRoofWrap.position.set(ex + sx * 0.08, 0, ez + sz * 0.04);
      buildCurvedRectRoof(earRoofWrap, earW + 0.65, earD + 0.68, 0.56, plinthH + earH - 0.04, 'juanpeng', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
      parts.roof.add(earRoofWrap);
    }
  }

  // --- 5. AUTHENTIC TWIN PARALLEL ROLL-ROOFS (双卷棚顶) + CENTRAL VALLEY GUTTER (天沟) ---
  const twinDepth = mainD * 0.54 + 0.72;
  for (const sz of [-1, 1]) {
    const roofWrap = new THREE.Group();
    roofWrap.position.set(0, 0, sz * (mainD * 0.26));
    buildCurvedRectRoof(
      roofWrap,
      mainW + 1.38,
      twinDepth,
      1.26,
      plinthH + wallH - 0.06,
      'juanpeng',
      plasterMat,
      timberMat,
      tileMat,
      ridgeMat,
      snowMat,
    );
    parts.roof.add(roofWrap);
  }
  const valleyGutter = new THREE.Mesh(new THREE.BoxGeometry(mainW + 1.15, 0.14, 0.34), ridgeMat);
  valleyGutter.position.set(0, plinthH + wallH + 0.04, 0);
  parts.roof.add(valleyGutter);

  // --- 6. CLASSICAL HALL INTERIOR FURNISHINGS, PLAQUE, COUPLETS & PALACE LANTERNS ---
  addClassicalHallInterior(parts, {
    floorY: plinthH,
    ceilingY: beamY,
    hallW: mainW,
    hallD: mainD,
    timberMat,
    accentMat: warmCeilingMat,
    screenZ: -mainD * 0.28,
    lanternZ: mainD * 0.17,
    scale: 0.9,
  });
  addPlaqueBoard(parts, el.plaqueText || el.label || '卅六鸳鸯馆', 0, beamY - 0.24, mainD / 2 + 0.16, 1.85, 0.52, 0);
  if (el.coupletUpper && el.coupletLower) {
    addCoupletBoards(parts, el.coupletUpper, el.coupletLower, -innerBayHalfX, innerBayHalfX, plinthH + wallH * 0.52, mainD / 2 + 0.13, 0, 1.5);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addHangingLantern(parts.timber, sx * (mainW * 0.36), beamY - 0.08, sz * (mainD / 2 + 0.26), 0.88);
    }
  }

  enableShadows(parts.root);
  return parts.root;
}

/**
 * R11 #2: 退思园 闹红一舸 (floating_boat_tuisiyuan)
 * Low water-skimming carved Qing-stone hull with dramatic upturned prow jutting over the pond,
 * carved openwork stone bow balustrade, elegant two-part waterside boat cabin (前舱敞轩 + 后舱小楼)
 * with arched lattice windows, and glowing bow lantern.
 */
function buildTuisiyuanFloatingBoat(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const timberFinish = el.timberFinish ?? 'chestnut';
  const timberMat = createTimberMaterial(timberFinish);
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0xc4cccf);
  const copeMat = createStoneMaterial(0xdce1e3);
  const darkStoneMat = createStoneMaterial(0x909a9f);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();
  const latticePattern = el.latticePattern ?? 'begonia';

  const valanceMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getLatticeTexture(latticePattern, true),
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      color: TIMBER_HEX[timberFinish],
      roughness: 0.6,
    }),
    0.1,
  );
  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: 0xf7efe0,
    roughness: 0.3,
    metalness: 0.06,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0xffb562),
    emissiveIntensity: 0.0,
  });
  warmGlassMat.userData.baseOpacity = 0.3;
  warmGlassMat.userData.alwaysTransparent = true;
  warmGlassMat.userData.windowGlow = true;

  // --- 1. LOW WATER-SKIMMING CARVED QING-STONE HULL & DRAMATIC UPTURNED PROW ---
  const makeLowHullShape = (inset = 0): THREE.Shape => {
    const sh = new THREE.Shape();
    const minX = -3.15 + inset;
    const midX = 1.65 - inset * 0.4;
    const tipX = 3.72 - inset * 1.1;
    const halfZ = 1.14 - inset;
    sh.moveTo(minX, -halfZ);
    sh.lineTo(midX, -halfZ);
    sh.quadraticCurveTo(3.05 - inset * 0.7, -halfZ * 0.78, tipX, 0);
    sh.quadraticCurveTo(3.05 - inset * 0.7, halfZ * 0.78, midX, halfZ);
    sh.lineTo(minX, halfZ);
    sh.closePath();
    return sh;
  };

  const deckY = 0.38;
  const keelGeo = createSolidExtrudeGeometry(makeLowHullShape(0.06), 0.72, false, { curveSegments: 8 });
  keelGeo.rotateX(Math.PI / 2);
  const keel = new THREE.Mesh(keelGeo, darkStoneMat);
  keel.position.y = 0.16;

  const hullGeo = createSolidExtrudeGeometry(makeLowHullShape(0), 0.24, false, { curveSegments: 8 });
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, stoneMat);
  hull.position.y = deckY;

  const gunwaleGeo = createSolidExtrudeGeometry(makeLowHullShape(-0.045), 0.065, false, { curveSegments: 8 });
  gunwaleGeo.rotateX(Math.PI / 2);
  const gunwale = new THREE.Mesh(gunwaleGeo, copeMat);
  gunwale.position.y = deckY + 0.03;
  parts.foundation.add(keel, hull, gunwale);

  // Dramatic curved upturned stone prow beak jutting forward over the pond (翘首船头)
  const prowProfile = new THREE.Shape();
  prowProfile.moveTo(2.05, 0.08);
  prowProfile.quadraticCurveTo(3.35, 0.16, 4.34, 0.98);
  prowProfile.quadraticCurveTo(4.24, 1.12, 4.02, 1.06);
  prowProfile.quadraticCurveTo(3.15, 0.46, 2.05, 0.38);
  prowProfile.closePath();
  const prowBeakGeo = createSolidExtrudeGeometry(prowProfile, 0.44, true, { curveSegments: 8 });
  const prowBeak = new THREE.Mesh(prowBeakGeo, stoneMat);
  const prowCrestGeo = createSolidExtrudeGeometry(prowProfile, 0.24, true, { curveSegments: 8 });
  const prowCrest = new THREE.Mesh(prowCrestGeo, copeMat);
  prowCrest.position.y = 0.05;
  parts.foundation.add(prowBeak, prowCrest);

  // Flanking swept bow cheek scrolls (船艏卷草石舷)
  for (const sz of [-1, 1]) {
    const cheekCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.85, deckY + 0.04, sz * 1.04),
      new THREE.Vector3(2.85, deckY + 0.14, sz * 0.72),
      new THREE.Vector3(3.62, deckY + 0.34, sz * 0.28),
      new THREE.Vector3(4.18, 1.02, sz * 0.12),
    ]);
    parts.foundation.add(new THREE.Mesh(new THREE.TubeGeometry(cheekCurve, 8, 0.065, 5, false), copeMat));
  }

  // --- 2. CARVED OPENWORK STONE BOW BALUSTRADE (镂空青石船头栏杆) ---
  const bowPts: [number, number, number][] = [
    [1.56, deckY, 1.04],
    [2.32, deckY + 0.04, 0.88],
    [3.04, deckY + 0.12, 0.5],
    [3.58, deckY + 0.26, 0],
    [3.04, deckY + 0.12, -0.5],
    [2.32, deckY + 0.04, -0.88],
    [1.56, deckY, -1.04],
  ];
  for (let i = 0; i < bowPts.length; i++) {
    const [bx, by, bz] = bowPts[i];
    const isTip = i === 3;
    addLotusStonePost(parts.foundation, bx, by, bz, isTip ? 0.56 : 0.44, isTip ? 0.13 : 0.1, stoneMat, copeMat);
    if (i < bowPts.length - 1) {
      const [nx, ny, nz] = bowPts[i + 1];
      const segLen = Math.hypot(nx - bx, nz - bz);
      const ang = Math.atan2(nx - bx, nz - bz);
      const midY = (by + ny) * 0.5;
      const seg = new THREE.Group();
      seg.position.set((bx + nx) * 0.5, midY, (bz + nz) * 0.5);
      seg.rotation.y = ang;

      // Openwork stone rail: low curb + top coping + slim stone lotus balusters with sunlit gaps!
      const botCurb = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.085, segLen), copeMat);
      botCurb.position.y = 0.042;
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.045, segLen - 0.04), stoneMat);
      midRail.position.y = 0.24;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.068, segLen + 0.02), copeMat);
      topRail.position.y = 0.42;
      seg.add(botCurb, midRail, topRail);

      for (const f of [-0.28, 0, 0.28]) {
        const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.34, 6), stoneMat);
        bal.position.set(0, 0.23, f * segLen);
        seg.add(bal);
      }
      parts.foundation.add(seg);
    }
  }

  // --- 3. FRONT OPEN CABIN PAVILION (前舱敞轩, x = -0.35 .. +1.56) ---
  const h1 = 2.18;
  const beam1Y = deckY + h1 - 0.08;
  for (const cx of [-0.35, 1.56]) {
    for (const cz of [-0.96, 0.96]) {
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, deckY, h1, 0.078, timberMat, stoneMat);
    }
    addCrescentBeam(parts.timber, cx, beam1Y - 0.08, 0, 1.9, Math.PI / 2, timberMat, 0.1, 0.09);
  }
  for (const cz of [-0.96, 0.96]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.13, 0.11), timberMat);
    beam.position.set(0.605, beam1Y, cz);
    parts.timber.add(beam);
    addQueTiBracket(parts.timber, -0.35, beam1Y - 0.04, cz, 0, timberMat, 0.68);
    addQueTiBracket(parts.timber, 1.56, beam1Y - 0.04, cz, Math.PI, timberMat, 0.68);
    addFramedGualuo(parts.timber, parts.lattice, 0.605, beam1Y - 0.21, cz, 1.76, 0.28, 0, timberMat, valanceMat);
  }
  addFramedGualuo(parts.timber, parts.lattice, 1.56, beam1Y - 0.21, 0, 1.76, 0.3, Math.PI / 2, timberMat, valanceMat);
  addMeirenkaoSegment(parts.timber, -0.25, 0.96, 1.48, 0.96, deckY, timberMat);
  addMeirenkaoSegment(parts.timber, 1.48, -0.96, -0.25, -0.96, deckY, timberMat);

  const frontRoofWrap = new THREE.Group();
  frontRoofWrap.position.set(0.68, 0, 0);
  buildCurvedRectRoof(frontRoofWrap, 2.75, 2.74, 0.78, deckY + h1 - 0.04, 'juanpeng', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
  parts.roof.add(frontRoofWrap);

  // --- 4. REAR 2-LEVEL PETITE CABIN LOFT (后舱小楼, x = -2.95 .. -0.35) WITH ARCHED WINDOWS ---
  const rearDeckY = deckY + 0.14;
  const rearFloor = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.16, 2.1), stoneMat);
  rearFloor.position.set(-1.65, deckY + 0.07, 0);
  parts.foundation.add(rearFloor);

  const rearH1 = 2.08;
  const rearBeam1Y = rearDeckY + rearH1 - 0.08;
  for (const cx of [-2.95, -1.65, -0.35]) {
    for (const cz of [-0.96, 0.96]) {
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, rearDeckY, rearH1, 0.074, timberMat, stoneMat);
    }
  }
  // Arched lattice windows on port, starboard & stern of rear cabin 1F
  for (const sz of [-1, 1]) {
    addArchedLatticeWall(parts, 1.24, rearH1 - 0.14, 0.14, -1.0, rearDeckY + rearH1 * 0.5, sz * 0.95, sz > 0 ? 0 : Math.PI, 0.76, 1.25, plasterMat, timberMat, warmGlassMat, valanceMat);
    addArchedLatticeWall(parts, 1.24, rearH1 - 0.14, 0.14, -2.3, rearDeckY + rearH1 * 0.5, sz * 0.95, sz > 0 ? 0 : Math.PI, 0.76, 1.25, plasterMat, timberMat, warmGlassMat, valanceMat);
  }
  addArchedLatticeWall(parts, 1.88, rearH1 - 0.14, 0.15, -2.95, rearDeckY + rearH1 * 0.5, 0, -Math.PI / 2, 0.92, 1.28, plasterMat, timberMat, warmGlassMat, valanceMat);

  // Lower eave skirt & upper petit cabin loft (后舱小楼二层)
  const rearCX = -1.68;
  const rearLowRoof = new THREE.Group();
  rearLowRoof.position.set(rearCX, 0, 0);
  buildCurvedRectRoof(rearLowRoof, 3.05, 2.86, 0.48, rearDeckY + rearH1 - 0.05, 'xieshan', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
  parts.roof.add(rearLowRoof);

  const f2Y = rearDeckY + rearH1 + 0.18;
  const f2W = 2.15;
  const f2D = 1.72;
  const f2H = 1.48;
  const f2BeamY = f2Y + f2H - 0.07;

  const loftDeck = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.44, 0.12, f2D + 0.44), timberMat);
  loftDeck.position.set(rearCX, f2Y, 0);
  parts.timber.add(loftDeck);

  const bx0 = rearCX - (f2W + 0.36) * 0.5;
  const bx1 = rearCX + (f2W + 0.36) * 0.5;
  const bzH = (f2D + 0.36) * 0.5;
  addCarvedBalustradeRun(parts.timber, parts.lattice, bx0, bzH, bx1, bzH, f2Y + 0.06, 0.5, timberMat, valanceMat, true, true);
  addCarvedBalustradeRun(parts.timber, parts.lattice, bx1, -bzH, bx0, -bzH, f2Y + 0.06, 0.5, timberMat, valanceMat, true, true);
  addCarvedBalustradeRun(parts.timber, parts.lattice, bx0, -bzH, bx0, bzH, f2Y + 0.06, 0.5, timberMat, valanceMat, false, false);
  addCarvedBalustradeRun(parts.timber, parts.lattice, bx1, bzH, bx1, -bzH, f2Y + 0.06, 0.5, timberMat, valanceMat, false, false);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addUpperTimberColumn(parts.timber, rearCX + sx * (f2W * 0.5), sz * (f2D * 0.5), f2Y + 0.06, f2H - 0.06, 0.065, timberMat);
    }
  }
  for (const sz of [-1, 1]) {
    addArchedLatticeWall(parts, f2W - 0.12, f2H - 0.14, 0.12, rearCX, f2Y + f2H * 0.52, sz * (f2D * 0.5), sz > 0 ? 0 : Math.PI, 1.05, 0.96, plasterMat, timberMat, warmGlassMat, valanceMat);
  }
  for (const sx of [-1, 1]) {
    addArchedLatticeWall(parts, f2D - 0.12, f2H - 0.14, 0.12, rearCX + sx * (f2W * 0.5), f2Y + f2H * 0.52, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0.88, 0.96, plasterMat, timberMat, warmGlassMat, valanceMat);
  }

  const rearTopRoof = new THREE.Group();
  rearTopRoof.position.set(rearCX, 0, 0);
  buildCurvedRectRoof(rearTopRoof, f2W + 1.02, f2D + 1.05, 1.04, f2Y + f2H - 0.04, 'xieshan', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
  parts.roof.add(rearTopRoof);

  // --- 5. GLOWING BOW LANTERN BOOM (船头挑灯) & PLAQUE ---
  const boomCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.48, deckY + 0.72, 0),
    new THREE.Vector3(3.92, deckY + 1.18, 0),
    new THREE.Vector3(4.36, deckY + 1.24, 0),
  ]);
  parts.timber.add(new THREE.Mesh(new THREE.TubeGeometry(boomCurve, 7, 0.026, 5, false), timberMat));
  addHangingLantern(parts.timber, 4.36, deckY + 1.24, 0, 0.88);
  addHangingLantern(parts.timber, 1.72, beam1Y - 0.06, 0.86, 0.7);
  addHangingLantern(parts.timber, 1.72, beam1Y - 0.06, -0.86, 0.7);
  addHangingLantern(parts.timber, rearCX + f2W * 0.5 + 0.2, f2BeamY - 0.04, 0, 0.72);

  addPlaqueBoard(parts, el.plaqueText || el.label || '闹红一舸', 1.65, beam1Y - 0.2, 0, 1.25, 0.4, Math.PI / 2);

  enableShadows(parts.root);
  return parts.root;
}

/**
 * R11 #4: 东山雕花楼 春在楼 / 西山雕花楼 任本堂 (carved_atrium_hall)
 * Ornate crimson-and-gold carved 2-story Jiangnan atrium mansion featuring hanging floral-basket
 * eave capitals (倒挂花篮), deeply carved circular & begonia red-gold lattice galleries,
 * upturned double flying eaves, open front center doorway, and warm festive red lanterns.
 */
function buildCarvedAtriumHall(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const crimsonMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getTimberTextureSet('vermilion').map,
      normalMap: getTimberTextureSet('vermilion').normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: getTimberTextureSet('vermilion').roughnessMap,
      color: 0xa6281f,
      roughness: 0.44,
      metalness: 0.06,
    }),
    0.12,
  );
  const goldMat = markWettable(
    new THREE.MeshStandardMaterial({
      color: 0xdca840,
      roughness: 0.34,
      metalness: 0.56,
    }),
    0.08,
  );
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0xd2d6d8);
  const copeMat = createStoneMaterial(0xe2e5e6);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const redGoldValanceMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getLatticeTexture('begonia', true),
      transparent: true,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      color: 0xd69f38,
      roughness: 0.46,
      metalness: 0.28,
    }),
    0.1,
  );
  const festiveLanternGlow = new THREE.MeshStandardMaterial({
    color: 0xe84836,
    emissive: new THREE.Color(0xff5a28),
    emissiveIntensity: 0.28,
    roughness: 0.42,
  });
  festiveLanternGlow.userData.nightGlow = true;

  const addFestiveRedLantern = (lx: number, ly: number, lz: number, sc = 0.92) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.scale.setScalar(sc);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), goldMat);
    cord.position.y = -0.1;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.13, 0.055, 6), goldMat);
    cap.position.y = -0.22;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 6), festiveLanternGlow);
    orb.scale.set(1, 0.88, 1);
    orb.position.y = -0.36;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.065, 0.05, 6), goldMat);
    base.position.y = -0.49;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 5), crimsonMat);
    tassel.rotation.x = Math.PI;
    tassel.position.y = -0.58;
    g.add(cord, cap, orb, base, tassel);
    parts.timber.add(g);
  };

  // Carved circular gilded medallion accent (团花红金雕花圆窗饰)
  const circleMedallionShape = new THREE.Shape();
  circleMedallionShape.absarc(0, 0, 0.34, 0, Math.PI * 2, false);
  const circleMedallionHole = new THREE.Path();
  circleMedallionHole.absarc(0, 0, 0.26, 0, Math.PI * 2, true);
  circleMedallionShape.holes.push(circleMedallionHole);
  const circleMedallionGeo = createSolidExtrudeGeometry(circleMedallionShape, 0.05, true, { curveSegments: 10 });

  const w = 6.2;
  const d = 4.2;
  const plinthH = 0.56;
  const h1 = 2.86;
  const h2 = 2.38;

  // --- 1. CARVED STONE TERRACE & FRONT STEPS ---
  const baseH = plinthH + 0.14;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, baseH, d + 1.1), stoneMat);
  base.position.y = plinthH - baseH / 2;
  const coping = new THREE.Mesh(new THREE.BoxGeometry(w + 1.24, 0.075, d + 1.24), copeMat);
  coping.position.y = plinthH - 0.025;
  parts.foundation.add(base, coping);

  const stepW = 2.3;
  for (let s = 0; s < 4; s++) {
    const sh = plinthH * ((4 - s) / 4);
    const step = new THREE.Mesh(new THREE.BoxGeometry(stepW, sh, 0.26), stoneMat);
    step.position.set(0, sh / 2, d / 2 + 0.56 + s * 0.24);
    parts.foundation.add(step);
  }
  for (const sx of [-1, 1]) {
    addLotusStonePost(parts.foundation, sx * (stepW * 0.5 + 0.12), plinthH, d / 2 + 0.52, 0.48, 0.13, stoneMat, copeMat);
    addLotusStonePost(parts.foundation, sx * (w * 0.5 + 0.5), plinthH, d / 2 + 0.52, 0.48, 0.13, stoneMat, copeMat);
  }

  // --- 2. 1F CRIMSON-AND-GOLD COLONNADE, OPEN DOORWAY, BEGONIA LATTICE & HANGING FLORAL BASKETS ---
  const colsX = [-w / 2, -w * 0.19, w * 0.19, w / 2];
  const innerHalfX = w * 0.19;
  const beam1Y = plinthH + h1 - 0.1;

  for (const cx of colsX) {
    for (const cz of [-d / 2, d / 2]) {
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, plinthH, h1, 0.105, crimsonMat, stoneMat);
      addDougongBracket(parts.timber, cx, beam1Y + 0.01, cz, cz > 0 ? 0 : Math.PI, goldMat, 0.96);
    }
    addCrescentBeam(parts.timber, cx, beam1Y - 0.1, 0, d - 0.1, Math.PI / 2, crimsonMat, 0.13, 0.14);
  }
  // Iconic 1F Hanging Floral-Basket Eave Capitals (倒挂花篮) across front eave overhang!
  for (const cx of colsX) {
    addHangingFloralBasket(parts.timber, cx, beam1Y - 0.04, d / 2 + 0.42, crimsonMat, goldMat, 1.0);
  }
  for (const sx of [-1, 1]) {
    addHangingFloralBasket(parts.timber, sx * (w / 2 + 0.36), beam1Y - 0.04, 0, crimsonMat, goldMat, 0.94);
  }

  for (const cz of [-d / 2, d / 2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.18, 0.16), crimsonMat);
    b.position.set(0, beam1Y, cz);
    const goldFrieze = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.06, 0.185), goldMat);
    goldFrieze.position.set(0, beam1Y - 0.04, cz);
    parts.timber.add(b, goldFrieze);
  }
  for (const sx of [-1, 1]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, d + 0.24), crimsonMat);
    sb.position.set(sx * (w / 2), beam1Y, 0);
    parts.timber.add(sb);
  }
  for (let i = 0; i < colsX.length - 1; i++) {
    const lx = colsX[i];
    const rx = colsX[i + 1];
    const bayMid = (lx + rx) * 0.5;
    const bayW = rx - lx - 0.16;
    for (const cz of [-d / 2, d / 2]) {
      addQueTiBracket(parts.timber, lx, beam1Y - 0.08, cz, 0, goldMat, 1.05);
      addQueTiBracket(parts.timber, rx, beam1Y - 0.08, cz, Math.PI, goldMat, 1.05);
      addFramedGualuo(parts.timber, parts.lattice, bayMid, beam1Y - 0.24, cz, bayW, 0.34, 0, crimsonMat, redGoldValanceMat);
    }
  }

  // Open front center doorway + crimson-gold carved begonia & circular medallion flanking wings
  const p1Y = plinthH + (h1 - 0.2) / 2;
  const wingW = w / 2 - innerHalfX - 0.16;
  const wingCX = innerHalfX + 0.06 + wingW / 2;
  for (const sx of [-1, 1]) {
    addLatticePanel(parts.lattice, wingW, h1 - 0.22, sx * wingCX, p1Y, d / 2 - 0.05, 0, 'begonia', crimsonMat, 'vermilion', {
      seeThrough: true,
      fretColorHex: 0xd49d3a,
    });
    // Gilded circular carved medallion inset on each 1F front wing
    const med = new THREE.Mesh(circleMedallionGeo, goldMat);
    med.position.set(sx * wingCX, p1Y + 0.22, d / 2 - 0.02);
    parts.timber.add(med);

    // Folded open doorway leaf framing unobstructed center entry
    addLatticePanel(parts.lattice, 0.34, h1 - 0.24, sx * (innerHalfX - 0.2), p1Y, d / 2 - 0.16, sx * Math.PI * 0.36, 'begonia', crimsonMat, 'vermilion', {
      seeThrough: true,
      fretColorHex: 0xd49d3a,
    });

    // Side plaster walls with crimson-gold carved begonia windows
    addPlasterWallWithCarvedWindow(parts, d - 0.26, h1 - 0.16, 0.18, sx * (w / 2 - 0.04), p1Y, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, d * 0.56, h1 * 0.52, 'begonia', plasterMat, crimsonMat, stoneMat, 'vermilion', true);
  }
  addLatticePanel(parts.lattice, innerHalfX * 2 - 0.16, 0.54, 0, plinthH + h1 - 0.38, d / 2 - 0.05, 0, 'begonia', crimsonMat, 'vermilion', {
    seeThrough: true,
    skipSkirt: true,
    fretColorHex: 0xd49d3a,
  });
  addLatticePanel(parts.lattice, w - 0.24, h1 - 0.22, 0, p1Y, -d / 2 + 0.05, Math.PI, 'begonia', crimsonMat, 'vermilion', {
    seeThrough: true,
    fretColorHex: 0xd49d3a,
  });

  // --- 3. LOWER FLYING EAVE SKIRT & 2F CARVED RED-GOLD ATRIUM GALLERY ---
  buildCurvedRectRoof(parts.roof, w + 1.65, d + 1.65, 0.74, plinthH + h1 - 0.12, 'xieshan', plasterMat, crimsonMat, tileMat, ridgeMat, snowMat);

  const f2Y = plinthH + h1 + 0.3;
  const f2W = w * 0.88;
  const f2D = d * 0.84;
  const f2BeamY = f2Y + h2 - 0.09;
  const f2ColsX = [-f2W / 2, -f2W * 0.18, f2W * 0.18, f2W / 2];

  const deckW = f2W + 0.78;
  const deckD = f2D + 0.78;
  const f2Deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.14, deckD), crimsonMat);
  f2Deck.position.y = f2Y;
  const f2DeckGold = new THREE.Mesh(new THREE.BoxGeometry(deckW + 0.08, 0.065, deckD + 0.08), goldMat);
  f2DeckGold.position.y = f2Y + 0.06;
  parts.timber.add(f2Deck, f2DeckGold);

  for (const bx of f2ColsX) {
    for (const sz of [-1, 1]) {
      addCantileverCorbel(parts.timber, bx, f2Y - 0.06, sz * (f2D / 2 + 0.01), sz > 0 ? 0 : Math.PI, goldMat, 0.96);
    }
  }
  const rX = f2W / 2 + 0.34;
  const rZ = f2D / 2 + 0.34;
  addCarvedBalustradeRun(parts.timber, parts.lattice, -rX, rZ, rX, rZ, f2Y + 0.07, 0.68, crimsonMat, redGoldValanceMat, true, true);
  addCarvedBalustradeRun(parts.timber, parts.lattice, rX, -rZ, -rX, -rZ, f2Y + 0.07, 0.68, crimsonMat, redGoldValanceMat, true, true);
  addCarvedBalustradeRun(parts.timber, parts.lattice, -rX, -rZ, -rX, rZ, f2Y + 0.07, 0.68, crimsonMat, redGoldValanceMat, false, false);
  addCarvedBalustradeRun(parts.timber, parts.lattice, rX, rZ, rX, -rZ, f2Y + 0.07, 0.68, crimsonMat, redGoldValanceMat, false, false);

  // Circular gilded relief medallions along 2F front balcony balustrade
  for (const mx of [-f2W * 0.34, 0, f2W * 0.34]) {
    const bMed = new THREE.Mesh(circleMedallionGeo, goldMat);
    bMed.scale.setScalar(0.62);
    bMed.position.set(mx, f2Y + 0.38, rZ + 0.03);
    parts.timber.add(bMed);
  }

  for (const cx of f2ColsX) {
    for (const cz of [-f2D / 2, f2D / 2]) {
      addUpperTimberColumn(parts.timber, cx, cz, f2Y + 0.07, h2 - 0.07, 0.088, crimsonMat);
      addDougongBracket(parts.timber, cx, f2BeamY + 0.01, cz, cz > 0 ? 0 : Math.PI, goldMat, 0.88);
    }
    // 2F Iconic Hanging Floral-Basket Eave Capitals (二层倒挂花篮)
    addHangingFloralBasket(parts.timber, cx, f2BeamY - 0.03, f2D / 2 + 0.4, crimsonMat, goldMat, 0.9);
  }
  for (const sx of [-1, 1]) {
    addHangingFloralBasket(parts.timber, sx * (f2W / 2 + 0.34), f2BeamY - 0.03, 0, crimsonMat, goldMat, 0.86);
  }

  for (const cz of [-f2D / 2, f2D / 2]) {
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.2, 0.16, 0.14), crimsonMat);
    b2.position.set(0, f2BeamY, cz);
    const gf2 = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.12, 0.055, 0.17), goldMat);
    gf2.position.set(0, f2BeamY - 0.04, cz);
    parts.timber.add(b2, gf2);
  }
  for (let i = 0; i < f2ColsX.length - 1; i++) {
    const bayMid = (f2ColsX[i] + f2ColsX[i + 1]) * 0.5;
    const bayW = f2ColsX[i + 1] - f2ColsX[i] - 0.14;
    addFramedGualuo(parts.timber, parts.lattice, bayMid, f2BeamY - 0.22, f2D / 2, bayW, 0.3, 0, crimsonMat, redGoldValanceMat);
    addFramedGualuo(parts.timber, parts.lattice, bayMid, f2BeamY - 0.22, -f2D / 2, bayW, 0.3, 0, crimsonMat, redGoldValanceMat);
  }

  // 2F red-gold begonia lattice gallery windows & side carved windows
  addLatticePanel(parts.lattice, f2W - 0.16, h2 - 0.22, 0, f2Y + h2 * 0.52, f2D / 2 - 0.04, 0, 'begonia', crimsonMat, 'vermilion', {
    seeThrough: true,
    fretColorHex: 0xdca840,
  });
  addLatticePanel(parts.lattice, f2W - 0.16, h2 - 0.22, 0, f2Y + h2 * 0.52, -f2D / 2 + 0.04, Math.PI, 'begonia', crimsonMat, 'vermilion', {
    seeThrough: true,
    fretColorHex: 0xdca840,
  });
  for (const sx of [-1, 1]) {
    addPlasterWallWithCarvedWindow(parts, f2D - 0.14, h2 - 0.18, 0.16, sx * (f2W / 2 - 0.04), f2Y + h2 * 0.52, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, f2D * 0.58, h2 * 0.56, 'begonia', plasterMat, crimsonMat, stoneMat, 'vermilion', false);
  }

  // --- 4. GRAND UPPER FLYING XIESHAN ROOF, HALL INTERIOR, FESTIVE RED LANTERNS & PLAQUE ---
  addClassicalHallInterior(parts, {
    floorY: plinthH,
    ceilingY: beam1Y,
    hallW: w,
    hallD: d,
    timberMat: crimsonMat,
    accentMat: goldMat,
    screenZ: -d * 0.28,
    lanternZ: d * 0.08,
    scale: 0.9,
    upperFloor: { ceilingY: f2BeamY, lanternZ: 0, scale: 0.8 },
  });
  buildCurvedRectRoof(parts.roof, f2W + 1.78, f2D + 1.78, 1.82, f2Y + h2 - 0.05, 'xieshan', plasterMat, crimsonMat, tileMat, ridgeMat, snowMat);

  for (const sx of [-1, 1]) {
    addFestiveRedLantern(sx * (w * 0.35), beam1Y - 0.08, d / 2 + 0.3, 0.94);
    addFestiveRedLantern(sx * (f2W * 0.42), f2BeamY - 0.05, f2D / 2 + 0.28, 0.82);
    addFestiveRedLantern(sx * (f2W * 0.42), f2BeamY - 0.05, -(f2D / 2 + 0.28), 0.78);
  }

  addPlaqueBoard(parts, el.plaqueText || el.label || el.name, 0, beam1Y - 0.24, d / 2 + 0.18, 1.75, 0.5, 0);
  if (el.coupletUpper && el.coupletLower) {
    addCoupletBoards(parts, el.coupletUpper, el.coupletLower, -innerHalfX, innerHalfX, plinthH + h1 * 0.52, d / 2 + 0.14, 0, 1.45);
  }

  enableShadows(parts.root);
  return parts.root;
}

/**
 * R11 #5: 雷氏别墅花园 / 天香小筑 (republican_villa)
 * Republican-era Sino-Western Jiangnan brick villa: warm red or grey-blue brick masonry facade,
 * rhythmic semicircular arched veranda colonnade (拱券券廊) with pale limestone keystones & columns,
 * molded stone cornice, hip/gable tiled roof, and tall shuttered French-grid windows.
 */
function buildRepublicanVilla(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const labelBlob = `${el.name ?? ''} ${el.label ?? ''} ${el.plaqueText ?? ''}`;
  const isBlueGreyBrick = /青砖|雷氏/.test(labelBlob);

  const brickTex = getRepublicanBrickTexture(isBlueGreyBrick ? 'bluegrey' : 'red');
  const stoneTex = getQingStoneTextureSet();
  const brickMat = markWettable(
    new THREE.MeshStandardMaterial({
      ...(brickTex ? { map: brickTex } : {}),
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: brickTex ? 0xffffff : isBlueGreyBrick ? 0x5c6670 : 0x9b4b3c,
      roughness: 0.84,
      metalness: 0.02,
    }),
    0.16,
  );
  const accentBrickMat = markWettable(
    new THREE.MeshStandardMaterial({
      color: isBlueGreyBrick ? 0x8d4538 : 0x7e392d,
      roughness: 0.8,
      metalness: 0.02,
    }),
    0.16,
  );
  const limestoneMat = createStoneMaterial(0xe4dfd3);
  const baseStoneMat = createStoneMaterial(0xb7bcc0);
  const frameWhiteMat = markWettable(new THREE.MeshStandardMaterial({ color: 0xefeae0, roughness: 0.58 }), 0.08);
  const shutterMat = markWettable(new THREE.MeshStandardMaterial({ color: 0x2e4c3d, roughness: 0.62 }), 0.12);
  const darkTimberMat = createTimberMaterial('chestnut');
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const villaGlassMat = new THREE.MeshStandardMaterial({
    color: 0x354b5e,
    roughness: 0.16,
    metalness: 0.22,
    transparent: true,
    opacity: 0.72,
    emissive: new THREE.Color(0xffbd6b),
    emissiveIntensity: 0.0,
  });
  villaGlassMat.userData.baseOpacity = 0.72;
  villaGlassMat.userData.alwaysTransparent = true;
  villaGlassMat.userData.windowGlow = true;

  const w = 6.4;
  const d = 4.2;
  const verandaD = 1.04;
  const plinthH = 0.62;
  const h1 = 2.72;
  const h2 = 2.42;

  // --- 1. RUSTICATED DRESSED-STONE BASEMENT PLINTH & FRONT LIMESTONE STEPS ---
  const baseH = plinthH + 0.14;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.42, baseH, d + 0.42), baseStoneMat);
  base.position.y = plinthH - baseH / 2;
  const waterTable = new THREE.Mesh(new THREE.BoxGeometry(w + 0.56, 0.09, d + 0.56), limestoneMat);
  waterTable.position.y = plinthH - 0.03;
  parts.foundation.add(base, waterTable);

  for (let s = 0; s < 4; s++) {
    const sh = plinthH * ((4 - s) / 4);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.72, sh, 0.26), limestoneMat);
    step.position.set(0, sh / 2, d / 2 + 0.24 + s * 0.24);
    parts.foundation.add(step);
  }
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.18, plinthH + 0.12, 1.02), limestoneMat);
    cheek.position.set(sx * 0.94, (plinthH + 0.12) * 0.5, d / 2 + 0.56);
    parts.foundation.add(cheek);
  }

  // Helper: tall shuttered French-grid window (法式格子百叶窗)
  const addFrenchWindow = (
    wx: number,
    wy: number,
    wz: number,
    rotY: number,
    winW = 0.82,
    winH = 1.56,
    withShutters = true,
  ) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.rotation.y = rotY;

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), villaGlassMat);
    glass.position.z = 0.01;
    wg.add(glass);

    // Crisp cream-white French-grid mullions (2×3 panes)
    const frameT = 0.045;
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.08, frameT, 0.06), frameWhiteMat);
    fTop.position.set(0, winH / 2, 0.02);
    const fBot = fTop.clone();
    fBot.position.y = -winH / 2;
    const fL = new THREE.Mesh(new THREE.BoxGeometry(frameT, winH, 0.06), frameWhiteMat);
    fL.position.set(-winW / 2, 0, 0.02);
    const fR = fL.clone();
    fR.position.x = winW / 2;
    const vMid = new THREE.Mesh(new THREE.BoxGeometry(0.024, winH, 0.045), frameWhiteMat);
    vMid.position.set(0, 0, 0.024);
    wg.add(fTop, fBot, fL, fR, vMid);

    for (const fy of [-0.18, 0.18]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.022, 0.045), frameWhiteMat);
      hBar.position.set(0, fy * winH, 0.024);
      wg.add(hBar);
    }

    // Pale limestone window lintel hood & sill
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.22, 0.095, 0.12), limestoneMat);
    lintel.position.set(0, winH / 2 + 0.065, 0.03);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.24, 0.08, 0.14), limestoneMat);
    sill.position.set(0, -winH / 2 - 0.055, 0.04);
    wg.add(lintel, sill);

    // Heritage dark-green louvered wooden shutters flanking window
    if (withShutters) {
      const shW = winW * 0.36;
      for (const sx of [-1, 1]) {
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(shW, winH - 0.04, 0.035), shutterMat);
        shutter.position.set(sx * (winW / 2 + shW / 2 + 0.035), 0, 0.026);
        wg.add(shutter);
      }
    }
    parts.lattice.add(wg);
  };

  // --- 2. MAIN BRICK MASONRY BODY (RECESSED BEHIND THE ARCHED VERANDA COLONNADE) ---
  const bodyD = d - verandaD;
  const bodyCZ = -verandaD / 2;
  const totalWallH = h1 + h2;
  const coreBody = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, totalWallH, bodyD), brickMat);
  coreBody.position.set(0, plinthH + totalWallH / 2, bodyCZ);
  parts.lattice.add(coreBody);

  // Corner pale limestone quoin pilasters framing the masonry mass
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const q = new THREE.Mesh(new THREE.BoxGeometry(0.24, totalWallH + 0.04, 0.24), limestoneMat);
      q.position.set(sx * (w / 2 - 0.08), plinthH + totalWallH / 2, sz > 0 ? d / 2 - 0.1 : -d / 2 + 0.08);
      parts.timber.add(q);
    }
  }

  // --- 3. RHYTHMIC 5-BAY SEMICIRCULAR ARCHED VERANDA COLONNADE (拱券券廊) ON 1F & 2F ---
  const bays = 5;
  const baySpan = (w - 0.44) / bays; // ~1.192m
  const archR = baySpan * 0.39; // ~0.465m

  const buildArchedVerandaStory = (storyBaseY: number, storyH: number, isGround: boolean) => {
    const springY = storyH - archR - 0.34;
    const wallShape = new THREE.Shape();
    wallShape.moveTo(-w / 2, 0);
    wallShape.lineTo(w / 2, 0);
    wallShape.lineTo(w / 2, storyH);
    wallShape.lineTo(-w / 2, storyH);
    wallShape.closePath();

    for (let b = 0; b < bays; b++) {
      const bx = -w / 2 + 0.22 + (b + 0.5) * baySpan;
      const openBottom = isGround && b === 2 ? 0.02 : 0.62;
      const hole = new THREE.Path();
      hole.moveTo(bx - archR, openBottom);
      hole.lineTo(bx - archR, springY);
      hole.absarc(bx, springY, archR, Math.PI, 0, true);
      hole.lineTo(bx + archR, openBottom);
      hole.closePath();
      wallShape.holes.push(hole);

      // Pale limestone keystone (拱顶楔石) at the crown of every semicircular arch!
      const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.3), limestoneMat);
      keystone.position.set(bx, storyBaseY + springY + archR + 0.03, d / 2 - 0.1);
      parts.timber.add(keystone);

      // Terracotta/contrast arch intrados crown ring trim
      const archCrown = new THREE.Mesh(
        new THREE.TorusGeometry(archR + 0.035, 0.035, 4, 12, Math.PI),
        accentBrickMat,
      );
      archCrown.position.set(bx, storyBaseY + springY, d / 2 - 0.01);
      parts.timber.add(archCrown);

      // Classical pale limestone veranda balustrade balusters inside non-entry arches
      if (!(isGround && b === 2)) {
        const railCap = new THREE.Mesh(new THREE.BoxGeometry(archR * 2 + 0.06, 0.075, 0.24), limestoneMat);
        railCap.position.set(bx, storyBaseY + 0.65, d / 2 - 0.11);
        parts.timber.add(railCap);
        for (const f of [-0.55, 0, 0.55]) {
          const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.046, 0.56, 6), limestoneMat);
          bal.position.set(bx + f * archR, storyBaseY + 0.34, d / 2 - 0.11);
          parts.foundation.add(bal);
        }
      }
    }

    const arcadeGeo = createSolidExtrudeGeometry(wallShape, 0.22, true, { curveSegments: 8 });
    const arcadeMesh = new THREE.Mesh(arcadeGeo, brickMat);
    arcadeMesh.position.set(0, storyBaseY, d / 2 - 0.11);
    parts.lattice.add(arcadeMesh);

    // Pale limestone veranda columns / pier capitals & bases between arches
    for (let i = 0; i <= bays; i++) {
      const px = -w / 2 + 0.22 + i * baySpan;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.098, springY - 0.16, 8), limestoneMat);
      col.position.set(px, storyBaseY + (springY - 0.16) * 0.5 + 0.08, d / 2 - 0.04);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.28), limestoneMat);
      cap.position.set(px, storyBaseY + springY - 0.03, d / 2 - 0.08);
      const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.28), limestoneMat);
      pBase.position.set(px, storyBaseY + 0.07, d / 2 - 0.08);
      parts.timber.add(col, cap, pBase);
    }

    // Side veranda end arches (left & right returns)
    const sideShape = new THREE.Shape();
    sideShape.moveTo(-verandaD / 2, 0);
    sideShape.lineTo(verandaD / 2, 0);
    sideShape.lineTo(verandaD / 2, storyH);
    sideShape.lineTo(-verandaD / 2, storyH);
    sideShape.closePath();
    const sR = verandaD * 0.32;
    const sHole = new THREE.Path();
    sHole.moveTo(-sR, 0.62);
    sHole.lineTo(-sR, springY);
    sHole.absarc(0, springY, sR, Math.PI, 0, true);
    sHole.lineTo(sR, 0.62);
    sHole.closePath();
    sideShape.holes.push(sHole);
    const sideArchGeo = createSolidExtrudeGeometry(sideShape, 0.2, true, { curveSegments: 8 });
    for (const sx of [-1, 1]) {
      const sm = new THREE.Mesh(sideArchGeo, brickMat);
      sm.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      sm.position.set(sx * (w / 2 - 0.1), storyBaseY, d / 2 - verandaD / 2);
      parts.lattice.add(sm);
    }

    // Veranda floor/ceiling slab
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.14, verandaD + 0.1), limestoneMat);
    slab.position.set(0, storyBaseY + storyH - 0.05, d / 2 - verandaD / 2);
    parts.timber.add(slab);
  };

  buildArchedVerandaStory(plinthH, h1, true);
  buildArchedVerandaStory(plinthH + h1, h2, false);

  // Molded pale limestone stringcourse belt (腰线) & classical stepped roof cornice (线脚檐口)
  const belt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.14, d + 0.26), limestoneMat);
  belt.position.y = plinthH + h1;
  const corniceLower = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, 0.12, d + 0.32), limestoneMat);
  corniceLower.position.y = plinthH + totalWallH - 0.04;
  const corniceUpper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.56, 0.14, d + 0.56), limestoneMat);
  corniceUpper.position.y = plinthH + totalWallH + 0.08;
  parts.timber.add(belt, corniceLower, corniceUpper);

  // --- 4. TALL SHUTTERED FRENCH-GRID WINDOWS & CENTRAL ARCHED ENTRY DOOR ---
  const innerFrontZ = d / 2 - verandaD + 0.02;
  // Grand timber French entrance door in center of 1F recessed veranda
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.22, 0.12), darkTimberMat);
  doorFrame.position.set(0, plinthH + 1.11, innerFrontZ);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.42), villaGlassMat);
  doorGlass.position.set(0, plinthH + 1.38, innerFrontZ + 0.07);
  parts.timber.add(doorFrame);
  parts.lattice.add(doorGlass);

  // 1F & 2F tall French-grid windows on recessed veranda wall, rear facade & side brick walls
  for (const fx of [-2.15, -1.12, 1.12, 2.15]) {
    addFrenchWindow(fx, plinthH + 1.38, innerFrontZ, 0, 0.72, 1.56, false);
  }
  for (const fx of [-2.15, -1.08, 0, 1.08, 2.15]) {
    addFrenchWindow(fx, plinthH + h1 + 1.24, innerFrontZ, 0, 0.7, 1.46, false);
  }
  for (const fx of [-1.95, 0, 1.95]) {
    addFrenchWindow(fx, plinthH + 1.38, -d / 2 - 0.02, Math.PI, 0.84, 1.52, true);
    addFrenchWindow(fx, plinthH + h1 + 1.24, -d / 2 - 0.02, Math.PI, 0.84, 1.42, true);
  }
  for (const sx of [-1, 1]) {
    const rot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    addFrenchWindow(sx * (w / 2 - 0.02), plinthH + 1.38, bodyCZ, rot, 0.86, 1.52, true);
    addFrenchWindow(sx * (w / 2 - 0.02), plinthH + h1 + 1.24, bodyCZ, rot, 0.86, 1.42, true);
  }

  // --- 5. SINO-WESTERN HIPPED TILED ROOF + CENTRAL GABLE PEDIMENT + CHIMNEY ---
  const roofBaseY = plinthH + totalWallH + 0.12;
  const roofW = w + 0.92;
  const roofD = d + 0.92;
  const roofH = 1.65;
  const ridgeHalfX = roofW * 0.26;

  const buildHipRoofGeo = (yLift: number, sc = 1.0): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(roofW * sc, roofD * sc, 10, 8);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const hw = (roofW * sc) / 2;
    const hd = (roofD * sc) / 2;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const nz = Math.min(1, Math.abs(pz) / hd);
      const dxR = Math.max(0, Math.abs(px) - ridgeHalfX * sc);
      const tx = dxR / Math.max(0.01, hw - ridgeHalfX * sc);
      const t = Math.max(nz, tx);
      pos.setY(i, roofBaseY + roofH * (1 - t) + yLift);
    }
    g.computeVertexNormals();
    return g;
  };

  parts.roof.add(new THREE.Mesh(buildHipRoofGeo(0), tileMat));
  parts.roof.add(new THREE.Mesh(buildHipRoofGeo(-0.07, 0.985), darkTimberMat));
  const hipRidge = new THREE.Mesh(new THREE.BoxGeometry(ridgeHalfX * 2 + 0.14, 0.14, 0.16), ridgeMat);
  hipRidge.position.set(0, roofBaseY + roofH + 0.05, 0);
  parts.roof.add(hipRidge);

  // 4 crisp diagonal hip ridges
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const c = new THREE.LineCurve3(
      new THREE.Vector3(sx * ridgeHalfX, roofBaseY + roofH + 0.05, 0),
      new THREE.Vector3(sx * (roofW * 0.5), roofBaseY + 0.03, sz * (roofD * 0.5)),
    );
    parts.roof.add(new THREE.Mesh(new THREE.TubeGeometry(c, 4, 0.045, 4, false), ridgeMat));
  }

  // Classical triangular central brick/limestone pediment crowning the front roof eaves
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-1.35, 0);
  pedShape.lineTo(1.35, 0);
  pedShape.lineTo(0, 0.72);
  pedShape.closePath();
  const pedMesh = new THREE.Mesh(createSolidExtrudeGeometry(pedShape, 0.18, true), limestoneMat);
  pedMesh.position.set(0, roofBaseY + 0.04, d / 2 + 0.18);
  const pedInset = new THREE.Mesh(createSolidExtrudeGeometry(pedShape, 0.08, true), brickMat);
  pedInset.scale.set(0.76, 0.72, 1);
  pedInset.position.set(0, roofBaseY + 0.1, d / 2 + 0.25);
  parts.roof.add(pedMesh, pedInset);

  // Subtle brick villa chimney stack on rear roof slope
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.12, 0.46), accentBrickMat);
  chimney.position.set(w * 0.28, roofBaseY + roofH * 0.86, -d * 0.22);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.58), limestoneMat);
  chimCap.position.set(w * 0.28, roofBaseY + roofH * 0.86 + 0.58, -d * 0.22);
  parts.roof.add(chimney, chimCap);

  const snowCap = new THREE.Mesh(buildHipRoofGeo(0.045, 0.96), snowMat);
  snowCap.userData.winterSnow = true;
  snowCap.visible = false;
  parts.roof.add(snowCap);

  // Veranda globe lantern & plaque
  addHangingLantern(parts.timber, 0, plinthH + h1 - 0.16, d / 2 - verandaD * 0.5, 0.76);
  addPlaqueBoard(parts, el.plaqueText || el.label || el.name, 0, plinthH + h1 + 0.02, d / 2 + 0.16, 1.55, 0.42, 0, {
    tiltX: 0.04,
  });

  enableShadows(parts.root);
  return parts.root;
}

/**
 * R11 #9: 留园 五峰仙馆 楠木大厅 (nanmu_grand_hall)
 * Grand 5-bay warm golden Nanmu-timber hall (#b27638) set on a broad Qing-stone terrace (月台)
 * with stone balustrade steps, tall openwork carved Nanmu partition screens, double-eave sweeping
 * xieshan roof, and rich bracketed eaves (密列斗拱).
 */
function buildNanmuGrandHall(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const nanmuTex = getTimberTextureSet('nanmu');
  const nanmuMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: nanmuTex.map,
      normalMap: nanmuTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: nanmuTex.roughnessMap,
      color: 0xd99c58, // luminous golden Nanmu (#b27638 tone with wood grain!)
      roughness: 0.42,
      metalness: 0.08,
    }),
    0.12,
  );
  const deepNanmuMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: nanmuTex.map,
      normalMap: nanmuTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: 0xb27638,
      roughness: 0.48,
      metalness: 0.07,
    }),
    0.12,
  );
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0xd0d5d8);
  const copeMat = createStoneMaterial(0xe3e6e7);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();
  const latticePattern = el.latticePattern ?? 'begonia';

  const nanmuValanceMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getLatticeTexture(latticePattern, true),
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      color: 0xb27638,
      roughness: 0.52,
    }),
    0.1,
  );

  const w = 7.4;
  const d = 4.6;
  const plinthH = 0.66;
  const wallH = 3.22;

  // --- 1. BROAD QING-STONE TERRACE (月台) WITH STONE BALUSTRADES & CEREMONIAL STEPS ---
  const terraceW = w + 1.55;
  const terraceD = d + 1.95;
  const terraceCZ = 0.42; // generous front 月台 apron extending forward!
  const baseH = plinthH + 0.16;
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(terraceW, baseH, terraceD), stoneMat);
  terrace.position.set(0, plinthH - baseH / 2, terraceCZ);
  const coping = new THREE.Mesh(new THREE.BoxGeometry(terraceW + 0.16, 0.08, terraceD + 0.16), copeMat);
  coping.position.set(0, plinthH - 0.025, terraceCZ);
  parts.foundation.add(terrace, coping);

  const frontZ = terraceCZ + terraceD / 2 - 0.08;
  const backZ = terraceCZ - terraceD / 2 + 0.08;
  const sideX = terraceW / 2 - 0.08;
  const stepW = 2.68;

  // Helper: carved Qing-stone terrace balustrade run with lotus-bud posts
  const addStoneBalustradeRun = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.3) return;
    const ang = Math.atan2(dx, dz);
    const segs = Math.max(1, Math.round(len / 1.45));
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      addLotusStonePost(parts.foundation, x1 + dx * t, plinthH, z1 + dz * t, 0.56, 0.13, stoneMat, copeMat);
    }
    const g = new THREE.Group();
    g.position.set((x1 + x2) * 0.5, plinthH, (z1 + z2) * 0.5);
    g.rotation.y = ang;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, len), copeMat);
    curb.position.y = 0.05;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, len - 0.1), stoneMat);
    panel.position.y = 0.28;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, len + 0.02), copeMat);
    rail.position.y = 0.52;
    g.add(curb, panel, rail);
    parts.foundation.add(g);
  };

  // Stone balustrade wrapping front 月台 flanks & left/right terrace edges
  addStoneBalustradeRun(-sideX, frontZ, -(stepW / 2 + 0.12), frontZ);
  addStoneBalustradeRun(stepW / 2 + 0.12, frontZ, sideX, frontZ);
  addStoneBalustradeRun(-sideX, backZ, -sideX, frontZ);
  addStoneBalustradeRun(sideX, frontZ, sideX, backZ);

  // Broad 4-riser ceremonial front stone steps + sloping stone stair cheeks
  for (let s = 0; s < 4; s++) {
    const sh = plinthH * ((4 - s) / 4);
    const step = new THREE.Mesh(new THREE.BoxGeometry(stepW, sh, 0.3), stoneMat);
    step.position.set(0, sh / 2, frontZ + 0.16 + s * 0.26);
    parts.foundation.add(step);
  }
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.18, plinthH * 0.72, 1.15), copeMat);
    cheek.position.set(sx * (stepW / 2 + 0.1), plinthH * 0.36, frontZ + 0.56);
    parts.foundation.add(cheek);
    addLotusStonePost(parts.foundation, sx * (stepW / 2 + 0.1), 0, frontZ + 1.12, 0.62, 0.13, stoneMat, copeMat);
  }

  // --- 2. GRAND 5-BAY GOLDEN NANMU COLONNADE & RICH BRACKETED EAVES (密列斗拱) ---
  const colsX = [-w / 2, -w * 0.305, -w * 0.135, w * 0.135, w * 0.305, w / 2];
  const innerBayHalfX = w * 0.135;
  const beamY = plinthH + wallH - 0.11;

  for (const cx of colsX) {
    for (const cz of [-d / 2, d / 2]) {
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, plinthH, wallH, 0.118, nanmuMat, copeMat);
      addDougongBracket(parts.timber, cx, beamY + 0.01, cz, cz > 0 ? 0 : Math.PI, deepNanmuMat, 1.08);
    }
    addCrescentBeam(parts.timber, cx, beamY - 0.12, 0, d - 0.1, Math.PI / 2, nanmuMat, 0.15, 0.16);
  }
  for (const sx of [-1, 1]) {
    addColumnWithPlinth(parts.foundation, parts.timber, sx * (w / 2), 0, plinthH, wallH, 0.11, nanmuMat, copeMat);
    addDougongBracket(parts.timber, sx * (w / 2), beamY + 0.01, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, deepNanmuMat, 1.05);
  }

  // Inter-columnar bracket clusters (补间斗拱) + framed Nanmu Gualuo across all 5 bays!
  for (let i = 0; i < colsX.length - 1; i++) {
    const lx = colsX[i];
    const rx = colsX[i + 1];
    const bayMid = (lx + rx) * 0.5;
    const bayW = rx - lx - 0.16;
    for (const cz of [-d / 2, d / 2]) {
      addDougongBracket(parts.timber, bayMid, beamY + 0.01, cz, cz > 0 ? 0 : Math.PI, deepNanmuMat, 0.94);
      addQueTiBracket(parts.timber, lx, beamY - 0.08, cz, 0, deepNanmuMat, 1.08);
      addQueTiBracket(parts.timber, rx, beamY - 0.08, cz, Math.PI, deepNanmuMat, 1.08);
      addFramedGualuo(parts.timber, parts.lattice, bayMid, beamY - 0.25, cz, bayW, 0.34, 0, nanmuMat, nanmuValanceMat);
    }
  }

  for (const cz of [-d / 2, d / 2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.2, 0.18), nanmuMat);
    b.position.set(0, beamY, cz);
    parts.timber.add(b);
  }
  for (const sx of [-1, 1]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, d + 0.28), nanmuMat);
    sb.position.set(sx * (w / 2), beamY, 0);
    parts.timber.add(sb);
  }
  addInteriorCeilingFraming(parts.timber, w, d, beamY, 1.8, colsX, nanmuMat);

  // --- 3. TALL OPENWORK CARVED NANMU LATTICE FACADES & INTERIOR NANMU PARTITION SCREEN (落地花罩) ---
  const panelY = plinthH + (wallH - 0.22) / 2;
  const wingW = w / 2 - innerBayHalfX - 0.18;
  const wingCX = innerBayHalfX + 0.06 + wingW / 2;
  for (const sx of [-1, 1]) {
    addLatticePanel(parts.lattice, wingW, wallH - 0.24, sx * wingCX, panelY, d / 2 - 0.05, 0, latticePattern, nanmuMat, 'nanmu', {
      seeThrough: true,
      fretColorHex: 0xb27638,
    });
    addLatticePanel(parts.lattice, 0.36, wallH - 0.26, sx * (innerBayHalfX - 0.2), panelY, d / 2 - 0.16, sx * Math.PI * 0.36, latticePattern, nanmuMat, 'nanmu', {
      seeThrough: true,
      fretColorHex: 0xb27638,
    });
    addLatticePanel(parts.lattice, d - 0.28, wallH - 0.24, sx * (w / 2 - 0.05), panelY, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, latticePattern, nanmuMat, 'nanmu', {
      seeThrough: true,
      fretColorHex: 0xb27638,
    });
  }
  addLatticePanel(parts.lattice, innerBayHalfX * 2 - 0.16, 0.56, 0, plinthH + wallH - 0.4, d / 2 - 0.05, 0, latticePattern, nanmuMat, 'nanmu', {
    seeThrough: true,
    skipSkirt: true,
    fretColorHex: 0xb27638,
  });
  addLatticePanel(parts.lattice, w - 0.28, wallH - 0.24, 0, panelY, -d / 2 + 0.05, Math.PI, latticePattern, nanmuMat, 'nanmu', {
    seeThrough: true,
    fretColorHex: 0xb27638,
  });

  // Signature tall openwork carved golden Nanmu interior partition screen (落地楠木花罩)
  const screenZ = -0.32;
  const scrPierH = wallH - 0.18;
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.12, scrPierH, 0.12), deepNanmuMat);
    pier.position.set(sx * 1.12, plinthH + scrPierH / 2, screenZ);
    parts.timber.add(pier);
    addLatticePanel(parts.lattice, w * 0.31, scrPierH - 0.08, sx * (1.12 + w * 0.16), panelY, screenZ, 0, 'begonia', deepNanmuMat, 'nanmu', {
      seeThrough: true,
      fretColorHex: 0xb27638,
    });
  }
  addLatticePanel(parts.lattice, 2.16, scrPierH * 0.3, 0, plinthH + scrPierH - scrPierH * 0.18, screenZ, 0, 'begonia', deepNanmuMat, 'nanmu', {
    seeThrough: true,
    skipSkirt: true,
    fretColorHex: 0xb27638,
  });

  // --- 4. DOUBLE-EAVE SWEEPING XIESHAN ROOF (重檐歇山顶) WITH UPPER CLERESTORY & BRACKETS ---
  const lowerRoofBaseY = plinthH + wallH;
  buildCurvedRectRoof(parts.roof, w + 1.72, d + 1.72, 0.86, lowerRoofBaseY - 0.12, 'xieshan', plasterMat, nanmuMat, tileMat, ridgeMat, snowMat);

  const f2Y = lowerRoofBaseY + 0.48;
  const f2W = w * 0.78;
  const f2D = d * 0.74;
  const f2H = 1.56;
  const f2BeamY = f2Y + f2H - 0.09;
  const f2ColsX = [-f2W / 2, -f2W * 0.18, f2W * 0.18, f2W / 2];

  const sillBase = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.3, 0.44, f2D + 0.3), deepNanmuMat);
  sillBase.position.y = f2Y - 0.16;
  const sillTrim = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.38, 0.09, f2D + 0.38), nanmuMat);
  sillTrim.position.y = f2Y + 0.03;
  parts.timber.add(sillBase, sillTrim);

  for (const cx of f2ColsX) {
    for (const cz of [-f2D / 2, f2D / 2]) {
      addUpperTimberColumn(parts.timber, cx, cz, f2Y + 0.06, f2H - 0.06, 0.09, nanmuMat);
      addDougongBracket(parts.timber, cx, f2BeamY + 0.01, cz, cz > 0 ? 0 : Math.PI, deepNanmuMat, 0.9);
    }
  }
  for (let i = 0; i < f2ColsX.length - 1; i++) {
    const bm = (f2ColsX[i] + f2ColsX[i + 1]) * 0.5;
    for (const cz of [-f2D / 2, f2D / 2]) {
      addDougongBracket(parts.timber, bm, f2BeamY + 0.01, cz, cz > 0 ? 0 : Math.PI, deepNanmuMat, 0.8);
    }
  }
  for (const cz of [-f2D / 2, f2D / 2]) {
    const ub = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.22, 0.16, 0.14), nanmuMat);
    ub.position.set(0, f2BeamY, cz);
    parts.timber.add(ub);
  }
  addLatticePanel(parts.lattice, f2W - 0.16, f2H - 0.2, 0, f2Y + f2H * 0.52, f2D / 2 - 0.04, 0, latticePattern, nanmuMat, 'nanmu', {
    seeThrough: true,
    skipSkirt: true,
    fretColorHex: 0xb27638,
  });
  addLatticePanel(parts.lattice, f2W - 0.16, f2H - 0.2, 0, f2Y + f2H * 0.52, -f2D / 2 + 0.04, Math.PI, latticePattern, nanmuMat, 'nanmu', {
    seeThrough: true,
    skipSkirt: true,
    fretColorHex: 0xb27638,
  });
  for (const sx of [-1, 1]) {
    addLatticePanel(parts.lattice, f2D - 0.16, f2H - 0.2, sx * (f2W / 2 - 0.04), f2Y + f2H * 0.52, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, latticePattern, nanmuMat, 'nanmu', {
      seeThrough: true,
      skipSkirt: true,
      fretColorHex: 0xb27638,
    });
  }

  buildCurvedRectRoof(parts.roof, f2W + 1.76, f2D + 1.76, 1.94, f2Y + f2H - 0.05, 'xieshan', plasterMat, nanmuMat, tileMat, ridgeMat, snowMat);

  // --- 5. CLASSICAL HALL INTERIOR FURNISHINGS, PLAQUE, COUPLETS & PALACE LANTERNS ---
  addClassicalHallInterior(parts, {
    floorY: plinthH,
    ceilingY: beamY,
    hallW: w,
    hallD: d,
    timberMat: deepNanmuMat,
    accentMat: nanmuMat,
    screenZ: -1.36,
    lanternZ: 0.76,
    scale: 0.96,
  });
  addPlaqueBoard(parts, el.plaqueText || el.label || '五峰仙馆', 0, beamY - 0.24, d / 2 + 0.18, 2.0, 0.54, 0);
  if (el.coupletUpper && el.coupletLower) {
    addCoupletBoards(parts, el.coupletUpper, el.coupletLower, -innerBayHalfX, innerBayHalfX, plinthH + wallH * 0.52, d / 2 + 0.14, 0, 1.56);
  }
  for (const sx of [-1, 1]) {
    addHangingLantern(parts.timber, sx * (w * 0.36), beamY - 0.08, d / 2 + 0.3, 0.94);
    addHangingLantern(parts.timber, sx * (f2W * 0.38), f2BeamY - 0.05, f2D / 2 + 0.26, 0.78);
  }

  enableShadows(parts.root);
  return parts.root;
}

/**
 * R11 #6: 高义园 范仲淹四柱三间石牌坊 (stone_paifang)
 * Authentic 4-pillar 3-bay carved Qing-stone / granite memorial archway (四柱三间楼阁式石牌坊):
 * carved drum-stone column bases (抱鼓石), stepped beam lintels (额枋), tall central inscribed
 * tablet frame (高义园), and 3-tier carved stone hip rooflets with upturned corners.
 */
function buildStonePaifang(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const stoneMat = createStoneMaterial(0xd2d6d8);
  const reliefMat = createStoneMaterial(0xe3e6e7);
  const roofStoneMat = createStoneMaterial(0xb4bcc1);
  const ridgeStoneMat = createStoneMaterial(0x8e989e);
  const snowMat = createSnowMaterial();

  // --- 1. GROUNDED THRESHOLD PAVING SLAB & 8 SCULPTED DRUM-STONE BASES (抱鼓石) ---
  const thresh = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.24, 1.72), stoneMat);
  thresh.position.y = -0.02; // extends down to -0.14m so archway never hovers on sloped grade
  parts.foundation.add(thresh);

  // Sculpted curved Suzhou drum-stone profile (抱鼓石) via solid capped extrusion
  const drumShape = new THREE.Shape();
  drumShape.moveTo(0, 0);
  drumShape.lineTo(0.62, 0);
  drumShape.lineTo(0.62, 0.22);
  drumShape.quadraticCurveTo(0.56, 0.54, 0.36, 0.72);
  drumShape.quadraticCurveTo(0.18, 0.88, 0, 0.9);
  drumShape.closePath();
  const drumGeo = createSolidExtrudeGeometry(drumShape, 0.2, true, { curveSegments: 8 });
  drumGeo.rotateY(-Math.PI / 2); // now extends along +Z

  const pillarSpecs: Array<{ x: number; h: number; w: number }> = [
    { x: -2.42, h: 3.6, w: 0.25 },
    { x: -1.14, h: 4.62, w: 0.28 },
    { x: 1.14, h: 4.62, w: 0.28 },
    { x: 2.42, h: 3.6, w: 0.25 },
  ];

  for (const p of pillarSpecs) {
    // Stepped granite pedestal plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.18, 0.28, p.w + 0.18), reliefMat);
    plinth.position.set(p.x, 0.14, 0);
    parts.foundation.add(plinth);

    // Front (+Z) and rear (-Z) drum-stone buttresses gripping each pillar!
    for (const sz of [-1, 1]) {
      const drum = new THREE.Mesh(drumGeo, reliefMat);
      drum.position.set(p.x, 0.08, sz * (p.w * 0.48));
      if (sz < 0) drum.rotation.y = Math.PI;
      parts.foundation.add(drum);
      // Carved round drum boss disk on side cheek of each 抱鼓石
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10), stoneMat);
      boss.rotation.z = Math.PI / 2;
      boss.position.set(p.x, 0.44, sz * (p.w * 0.48 + 0.26));
      parts.foundation.add(boss);
    }

    // Main square chamfered carved stone pillar shaft (石坊柱)
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.w), stoneMat);
    shaft.position.set(p.x, p.h * 0.5 + 0.04, 0);
    // Mid-height & upper carved granite collar bands
    const collar = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.06, 0.08, p.w + 0.06), reliefMat);
    collar.position.set(p.x, p.h - 0.14, 0);
    parts.timber.add(shaft, collar);
  }

  // --- 2. STEPPED CARVED STONE BEAM LINTELS (大小额枋 + 雀替 + 花板) ---
  // Central Bay (明间, x = -1.14 .. +1.14, clear height 3.04m)
  addQueTiBracket(parts.timber, -1.14, 3.1, 0, 0, reliefMat, 0.95);
  addQueTiBracket(parts.timber, 1.14, 3.1, 0, Math.PI, reliefMat, 0.95);

  const mainLintelLow = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.28, 0.34), stoneMat);
  mainLintelLow.position.set(0, 3.22, 0);
  const mainFrieze = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.26, 0.16), reliefMat);
  mainFrieze.position.set(0, 3.48, 0);
  const mainLintelHigh = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.22, 0.36), stoneMat);
  mainLintelHigh.position.set(0, 3.72, 0);
  parts.timber.add(mainLintelLow, mainLintelHigh);
  parts.lattice.add(mainFrieze);

  // Carved relief vertical struts dividing central 花板 frieze
  for (const fx of [-0.66, 0, 0.66]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.22), stoneMat);
    strut.position.set(fx, 3.48, 0);
    parts.lattice.add(strut);
  }

  // Tall Central Inscribed Tablet Frame (字牌框 — 高义园) + Honorific Top Tablet (圣旨牌)
  const tabletCY = 4.16;
  const tabletCore = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.6, 0.2), reliefMat);
  tabletCore.position.set(0, tabletCY, 0);
  parts.lattice.add(tabletCore);
  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.28), stoneMat);
    jamb.position.set(sx * 0.84, tabletCY, 0);
    parts.timber.add(jamb);
  }
  const tabletCap = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.16, 0.38), reliefMat);
  tabletCap.position.set(0, 4.54, 0);
  parts.timber.add(tabletCap);

  // Stone bracket course (石斗拱带) beneath central roof
  for (const bx of [-0.92, -0.46, 0, 0.46, 0.92]) {
    addDougongBracket(parts.timber, bx, 4.38, 0.14, 0, reliefMat, 0.54);
    addDougongBracket(parts.timber, bx, 4.38, -0.14, Math.PI, reliefMat, 0.54);
  }

  // Flanking Left & Right Side Bays (次间, x = ±1.14 .. ±2.42)
  for (const sx of [-1, 1]) {
    const midX = sx * 1.78;
    const innerX = sx * 1.14;
    const outerX = sx * 2.42;
    addQueTiBracket(parts.timber, Math.min(innerX, outerX), 2.48, 0, 0, reliefMat, 0.75);
    addQueTiBracket(parts.timber, Math.max(innerX, outerX), 2.48, 0, Math.PI, reliefMat, 0.75);

    const sideLow = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.3), stoneMat);
    sideLow.position.set(midX, 2.58, 0);
    const sideFrieze = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 0.14), reliefMat);
    sideFrieze.position.set(midX, 2.84, 0);
    const sideHigh = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.22, 0.32), stoneMat);
    sideHigh.position.set(midX, 3.08, 0);
    const sideCap = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.15, 0.36), reliefMat);
    sideCap.position.set(midX, 3.48, 0);
    parts.timber.add(sideLow, sideHigh, sideCap);
    parts.lattice.add(sideFrieze);

    // Side bay miniature carved stone brackets
    for (const off of [-0.36, 0, 0.36]) {
      addDougongBracket(parts.timber, midX + off, 3.3, 0.12, 0, reliefMat, 0.48);
      addDougongBracket(parts.timber, midX + off, 3.3, -0.12, Math.PI, reliefMat, 0.48);
    }
  }

  // --- 3. 3-TIER CARVED STONE HIP ROOFLETS WITH UPTURNED CORNERS (三楼石庑殿/歇山顶) ---
  buildCurvedRectRoof(parts.roof, 3.08, 1.48, 0.96, 4.58, 'xieshan', reliefMat, stoneMat, roofStoneMat, ridgeStoneMat, snowMat);
  for (const sx of [-1, 1]) {
    const wingRoof = new THREE.Group();
    wingRoof.position.set(sx * 1.82, 0, 0);
    buildCurvedRectRoof(wingRoof, 1.84, 1.24, 0.72, 3.52, 'xieshan', reliefMat, stoneMat, roofStoneMat, ridgeStoneMat, snowMat);
    parts.roof.add(wingRoof);
  }

  // Inscribed front calligraphy tablet (e.g. 高义园)
  addPlaqueBoard(parts, el.plaqueText || el.label || '高义园', 0, tabletCY, 0.125, 1.5, 0.52, 0, {
    scaleFactor: 0.9,
    tiltX: 0.02,
  });

  enableShadows(parts.root);
  return parts.root;
}

/**
 * R11 #7: 忠王府 文徵明手植明代古紫藤架 (wisteria_arbor)
 * Weathered dark chestnut timber pergola posts, cross-beams & overhead lattice trellises draped
 * with gnarled twisting woody vines and lush cascading blooming lavender/purple wisteria flower
 * clusters (#8b5fd1 / #b48ce8 / #d5bcf5) plus spring green foliage accents.
 */
function buildWisteriaArbor(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const isSquare = el.kind === 'pavilion_square';
  const len = isSquare ? 4.2 : 5.2;
  const wid = isSquare ? 3.4 : 2.55;
  const colH = 2.58;

  const timberTex = getTimberTextureSet('chestnut');
  const timberMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: timberTex.map,
      normalMap: timberTex.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: timberTex.roughnessMap,
      color: 0x866855, // weathered antique dark chestnut patina
      roughness: 0.68,
      metalness: 0.03,
    }),
    0.16,
  );
  const stoneMat = createStoneMaterial(0xc2c8cb);
  const snowMat = createSnowMaterial();
  const vineBarkMat = createBarkMaterial('pine');
  vineBarkMat.color.setHex(0x8c7764);

  // --- 1. STONE COLUMN PLINTHS & WALKWAY CURBS ---
  const colXs = isSquare ? [-len / 2 + 0.35, len / 2 - 0.35] : [-len / 2 + 0.32, 0, len / 2 - 0.32];
  const colZs = [-wid / 2 + 0.22, wid / 2 - 0.22];

  // Subtle grounded garden stone path curbs flanking pergola
  for (const cz of colZs) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(len + 0.24, 0.22, 0.24), stoneMat);
    curb.position.set(0, -0.02, cz);
    parts.foundation.add(curb);
  }

  // --- 2. WEATHERED CHESTNUT PERGOLA POSTS, CROSS-BEAMS & OVERHEAD LATTICE TRELLIS ---
  const beamY = colH - 0.08;
  for (const cx of colXs) {
    for (const cz of colZs) {
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, 0.06, colH - 0.06, 0.088, timberMat, stoneMat);
      addQueTiBracket(parts.timber, cx, beamY - 0.04, cz, cx < 0 ? 0 : Math.PI, timberMat, 0.72);
    }
  }
  // Longitudinal eave carry-beams (顺梁)
  for (const cz of colZs) {
    const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(len + 0.42, 0.14, 0.13), timberMat);
    mainBeam.position.set(0, beamY, cz);
    parts.timber.add(mainBeam);
  }
  // Projecting notched transverse cross-beams (紫藤花架横梁)
  const crossCount = isSquare ? 6 : 7;
  for (let i = 0; i < crossCount; i++) {
    const cx = -len / 2 + 0.08 + (i / (crossCount - 1)) * (len - 0.16);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, wid + 0.68), timberMat);
    cross.position.set(cx, beamY + 0.12, 0);
    parts.timber.add(cross);
  }
  // Overhead slender longitudinal lattice trellis purlins (花架顶木格栅)
  const purlinCount = isSquare ? 7 : 6;
  for (let j = 0; j < purlinCount; j++) {
    const pz = -wid / 2 - 0.16 + (j / (purlinCount - 1)) * (wid + 0.32);
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(len + 0.52, 0.052, 0.056), timberMat);
    purlin.position.set(0, beamY + 0.2, pz);
    parts.lattice.add(purlin);
  }

  // --- 3. GNARLED TWISTING WOODY WISTERIA VINES (明代古紫藤虬枝老藤) ---
  const makeVineTube = (pts: THREE.Vector3[], r: number, tubularSegs = 12) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegs, r, 5, false), vineBarkMat);
  };

  // Two ancient twisting woody trunks spiraling up opposite corner posts & branching overhead
  const trunk1 = makeVineTube(
    [
      new THREE.Vector3(colXs[0] - 0.24, -0.14, colZs[1] + 0.22),
      new THREE.Vector3(colXs[0] + 0.14, 0.72, colZs[1] + 0.18),
      new THREE.Vector3(colXs[0] - 0.16, 1.54, colZs[1] - 0.16),
      new THREE.Vector3(colXs[0] + 0.1, 2.38, colZs[1] + 0.06),
      new THREE.Vector3(colXs[0] + len * 0.28, beamY + 0.34, colZs[1] * 0.45),
      new THREE.Vector3(0, beamY + 0.38, -colZs[1] * 0.22),
      new THREE.Vector3(len * 0.36, beamY + 0.32, colZs[1] * 0.58),
    ],
    0.072,
    16,
  );
  const trunk2 = makeVineTube(
    [
      new THREE.Vector3(colXs[colXs.length - 1] + 0.22, -0.14, colZs[0] - 0.22),
      new THREE.Vector3(colXs[colXs.length - 1] - 0.12, 0.85, colZs[0] - 0.16),
      new THREE.Vector3(colXs[colXs.length - 1] + 0.15, 1.68, colZs[0] + 0.14),
      new THREE.Vector3(colXs[colXs.length - 1] - 0.08, 2.42, colZs[0] - 0.05),
      new THREE.Vector3(len * 0.15, beamY + 0.36, -colZs[1] * 0.42),
      new THREE.Vector3(-len * 0.22, beamY + 0.34, colZs[1] * 0.18),
      new THREE.Vector3(-len * 0.4, beamY + 0.3, -colZs[1] * 0.54),
    ],
    0.064,
    16,
  );
  const crossVineA = makeVineTube(
    [
      new THREE.Vector3(-len * 0.44, beamY + 0.28, -wid * 0.38),
      new THREE.Vector3(-len * 0.12, beamY + 0.42, wid * 0.32),
      new THREE.Vector3(len * 0.24, beamY + 0.34, -wid * 0.28),
      new THREE.Vector3(len * 0.45, beamY + 0.28, wid * 0.38),
    ],
    0.044,
    10,
  );
  const crossVineB = makeVineTube(
    [
      new THREE.Vector3(-len * 0.42, beamY + 0.3, wid * 0.4),
      new THREE.Vector3(-len * 0.04, beamY + 0.38, -wid * 0.32),
      new THREE.Vector3(len * 0.32, beamY + 0.32, wid * 0.24),
    ],
    0.038,
    9,
  );
  parts.timber.add(trunk1, trunk2, crossVineA, crossVineB);

  // --- 4. LUSH CASCADING LAVENDER/PURPLE WISTERIA RACEMES & LAYERED BOTANICAL FOLIAGE SPRAYS ---
  const wisteriaDeepMat = markWettable(new THREE.MeshStandardMaterial({ color: 0x8b5fd1, roughness: 0.7 }), 0.12, 0.36);
  const wisteriaMidMat = markWettable(new THREE.MeshStandardMaterial({ color: 0xb48ce8, roughness: 0.68 }), 0.12, 0.36);
  const wisteriaPaleMat = markWettable(new THREE.MeshStandardMaterial({ color: 0xd5bcf5, roughness: 0.66 }), 0.1, 0.36);

  const blossomGroup = new THREE.Group();
  blossomGroup.userData.foliageRole = 'wisteria_blossom';
  blossomGroup.userData.windSway = {
    kind: 'canopy_sway',
    phase: el.x * 0.6 + el.z * 0.4,
    amp: 0.48,
    baseRotX: 0,
    baseRotZ: 0,
    basePosY: 0,
  };

  // Shared lean geometries for flower florets & leaf sprays
  const topClusterGeo = new THREE.ConeGeometry(0.115, 0.28, 5);
  topClusterGeo.rotateX(Math.PI);
  const midClusterGeo = new THREE.ConeGeometry(0.095, 0.28, 5);
  midClusterGeo.rotateX(Math.PI);
  const tipClusterGeo = new THREE.ConeGeometry(0.068, 0.26, 5);
  tipClusterGeo.rotateX(Math.PI);

  // Deterministic pseudo-random distribution of 44 cascading lavender wisteria racemes
  const racemeCount = 44;
  for (let i = 0; i < racemeCount; i++) {
    const h1 = Math.sin(i * 127.1 + 19.3) * 43758.5453;
    const h2 = Math.sin(i * 269.5 + 47.7) * 43758.5453;
    const h3 = Math.sin(i * 419.2 + 83.1) * 43758.5453;
    const u = h1 - Math.floor(h1);
    const v = h2 - Math.floor(h2);
    const wRand = h3 - Math.floor(h3);

    const rx = (u - 0.5) * (len + 0.25);
    const rz = (v - 0.5) * (wid + 0.38);
    // Keep center walkway generous headroom; let outer eaves drape extra lush & long!
    const edgeFactor = Math.max(Math.abs(rx) / (len * 0.55), Math.abs(rz) / (wid * 0.55));
    const dropScale = 0.72 + Math.min(1, edgeFactor) * 0.42 + wRand * 0.34;
    const startY = beamY + 0.16;

    const topFl = new THREE.Mesh(topClusterGeo, i % 3 === 0 ? wisteriaMidMat : wisteriaDeepMat);
    topFl.scale.set(0.95 + wRand * 0.25, dropScale, 0.95 + wRand * 0.25);
    topFl.position.set(rx, startY - 0.13 * dropScale, rz);
    topFl.rotation.y = wRand * Math.PI * 2;

    const midFl = new THREE.Mesh(midClusterGeo, i % 4 === 0 ? wisteriaDeepMat : wisteriaMidMat);
    midFl.scale.set(0.9 + wRand * 0.2, dropScale * 1.05, 0.9 + wRand * 0.2);
    midFl.position.set(rx + (wRand - 0.5) * 0.04, startY - 0.34 * dropScale, rz + (u - 0.5) * 0.04);
    midFl.rotation.y = u * Math.PI * 2;

    const tipFl = new THREE.Mesh(tipClusterGeo, wisteriaPaleMat);
    tipFl.scale.set(0.85 + wRand * 0.2, dropScale, 0.85 + wRand * 0.2);
    tipFl.position.set(rx + (v - 0.5) * 0.05, startY - 0.54 * dropScale, rz + (wRand - 0.5) * 0.05);
    tipFl.rotation.y = v * Math.PI * 2;

    blossomGroup.add(topFl, midFl, tipFl);
  }
  parts.roof.add(blossomGroup);

  // Soft multi-angled overlapping botanical wisteria foliage spray clusters (realisticFlora alpha-card style)
  // merged into 1 single draw call with dome-transferred normals & baked linear canopy AO!
  const wisteriaSprayMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getWisteriaLeafSprayTexture(),
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      vertexColors: true,
      color: 0xf4faec,
      roughness: 0.68,
      metalness: 0.0,
    }),
    0.14,
    0.34,
  );
  const sprayCardGeos: THREE.BufferGeometry[] = [];
  const cardEuler = new THREE.Euler();
  const cardMat4 = new THREE.Matrix4();
  const cardQuat = new THREE.Quaternion();
  const cardPos = new THREE.Vector3();
  const cardScale = new THREE.Vector3();
  const domeCenter = new THREE.Vector3(0, beamY - 0.35, 0);
  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();
  const nDome = new THREE.Vector3();
  const shadeCol = new THREE.Color();
  const innerShade = new THREE.Color(0x5b8244).convertSRGBToLinear();
  const sunlitTip = new THREE.Color(0xcce29e).convertSRGBToLinear();

  const pushWisteriaSprayCard = (
    cx: number,
    cy: number,
    cz: number,
    cardW: number,
    cardH: number,
    rx: number,
    ry: number,
    rz: number,
    camber: number,
    aoBoost: number,
  ) => {
    const g = new THREE.PlaneGeometry(cardW, cardH, 2, 2);
    const pAttr = g.getAttribute('position');
    for (let k = 0; k < pAttr.count; k++) {
      const lx = pAttr.getX(k) / Math.max(0.01, cardW * 0.5);
      const ly = pAttr.getY(k) / Math.max(0.01, cardH * 0.5);
      // Graceful botanical leaf-spray arch camber (never razor-flat!)
      const archZ = camber * (1 - (lx * lx * 0.6 + ly * ly * 0.8));
      pAttr.setZ(k, archZ);
    }
    g.computeVertexNormals();

    cardEuler.set(rx, ry, rz, 'YXZ');
    cardQuat.setFromEuler(cardEuler);
    cardPos.set(cx, cy, cz);
    cardScale.set(1, 1, 1);
    cardMat4.compose(cardPos, cardQuat, cardScale);
    g.applyMatrix4(cardMat4);

    // Dome-transferred volumetric canopy normals (74% radial/upward dome + 26% card normal) + linear AO
    const nAttr = g.getAttribute('normal');
    const colors = new Float32Array(pAttr.count * 3);
    for (let k = 0; k < pAttr.count; k++) {
      vTmp.fromBufferAttribute(pAttr, k);
      nTmp.fromBufferAttribute(nAttr, k);
      nDome.subVectors(vTmp, domeCenter);
      nDome.y = Math.max(0.35, nDome.y * 1.45);
      nDome.normalize();
      nTmp.multiplyScalar(0.26).addScaledVector(nDome, 0.74).normalize();
      nAttr.setXYZ(k, nTmp.x, nTmp.y, nTmp.z);

      const hFactor = Math.max(0, Math.min(1, (vTmp.y - (beamY + 0.08)) / 0.52));
      const rimFactor = Math.min(
        1,
        Math.max(Math.abs(vTmp.x) / (len * 0.54), Math.abs(vTmp.z) / (wid * 0.54)),
      );
      const litT = Math.max(0.12, Math.min(1, 0.25 + hFactor * 0.52 + rimFactor * 0.22 + aoBoost));
      shadeCol.copy(innerShade).lerp(sunlitTip, litT);
      colors[k * 3] = shadeCol.r;
      colors[k * 3 + 1] = shadeCol.g;
      colors[k * 3 + 2] = shadeCol.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    sprayCardGeos.push(g);
  };

  // 58 multi-angled overhead crown spray clusters draping across the pergola lattice
  const crownSprayCount = 58;
  for (let i = 0; i < crownSprayCount; i++) {
    const h1 = Math.sin(i * 193.7 + 11.1) * 43758.5453;
    const h2 = Math.sin(i * 353.3 + 61.9) * 43758.5453;
    const h3 = Math.sin(i * 521.9 + 29.7) * 43758.5453;
    const u = h1 - Math.floor(h1);
    const v = h2 - Math.floor(h2);
    const r = h3 - Math.floor(h3);

    const lx = (u - 0.5) * (len + 0.48);
    const lz = (v - 0.5) * (wid + 0.56);
    const edgeDist = Math.max(Math.abs(lx) / (len * 0.52), Math.abs(lz) / (wid * 0.52));
    const domeLift = Math.max(0, 1 - edgeDist * edgeDist * 0.65) * 0.22;
    const ly = beamY + 0.26 + domeLift + (r - 0.35) * 0.16;
    const cardW = 0.78 + r * 0.42;
    const cardH = 0.72 + ((i * 7) % 5) * 0.08;
    // Softly angled layered leaf sprays (not flat horizontal sheets!)
    const tiltX = -Math.PI * 0.5 + (u - 0.5) * 0.62 + (lz / (wid * 0.6)) * 0.28;
    const tiltZ = (v - 0.5) * 0.56 - (lx / (len * 0.6)) * 0.22;
    pushWisteriaSprayCard(lx, ly, lz, cardW, cardH, tiltX, r * Math.PI * 2, tiltZ, 0.12, (r - 0.5) * 0.16);
  }

  // 24 cascading outer-eave leafy fringe sprays blending organically into hanging lavender racemes
  const fringeCount = 24;
  for (let i = 0; i < fringeCount; i++) {
    const t = i / fringeCount;
    const perim = (len + wid) * 2;
    let dAlong = t * perim;
    let fx = 0;
    let fz = 0;
    let outYaw = 0;
    if (dAlong < len) {
      fx = -len * 0.5 + dAlong;
      fz = wid * 0.5 + 0.18;
      outYaw = 0;
    } else if (dAlong < len + wid) {
      dAlong -= len;
      fx = len * 0.5 + 0.18;
      fz = wid * 0.5 - dAlong;
      outYaw = Math.PI * 0.5;
    } else if (dAlong < len * 2 + wid) {
      dAlong -= len + wid;
      fx = len * 0.5 - dAlong;
      fz = -wid * 0.5 - 0.18;
      outYaw = Math.PI;
    } else {
      dAlong -= len * 2 + wid;
      fx = -len * 0.5 - 0.18;
      fz = -wid * 0.5 + dAlong;
      outYaw = -Math.PI * 0.5;
    }
    const h = Math.sin(i * 317.3 + 13.7) * 43758.5453;
    const j = h - Math.floor(h);
    pushWisteriaSprayCard(
      fx + (j - 0.5) * 0.18,
      beamY + 0.2 + (j - 0.5) * 0.12,
      fz + (j - 0.5) * 0.18,
      0.74 + j * 0.28,
      0.66 + j * 0.24,
      -0.68 - j * 0.34,
      outYaw + (j - 0.5) * 0.45,
      (j - 0.5) * 0.24,
      0.1,
      0.1,
    );
  }

  const mergedLeavesGeo = mergeGeometries(sprayCardGeos, false);
  for (const g of sprayCardGeos) g.dispose();
  if (mergedLeavesGeo) {
    const leafMesh = new THREE.Mesh(mergedLeavesGeo, wisteriaSprayMat);
    leafMesh.userData.foliageRole = 'wisteria_leaf';
    leafMesh.userData.noShadowCast = true;
    parts.roof.add(leafMesh);
  }

  // Winter snow strip on pergola cross-beams
  const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(len + 0.35, 0.05, wid + 0.35), snowMat);
  snowStrip.position.set(0, beamY + 0.26, 0);
  snowStrip.userData.winterSnow = true;
  snowStrip.visible = false;
  parts.roof.add(snowStrip);

  if (el.plaqueText) {
    addPlaqueBoard(parts, el.plaqueText, 0, beamY - 0.16, wid / 2 - 0.1, 1.32, 0.38, 0, {
      scaleFactor: 0.72,
    });
  }

  enableShadows(parts.root);
  return parts.root;
}

/**
 * R11 #8: 保圣寺 唐代尊胜陀罗尼经幢 (sutra_pillar)
 * Tall monumental octagonal Tang Dynasty carved limestone Buddhist sutra pillar (~4.25m tall):
 * multi-tier octagonal Sumeru lotus pedestal (莲瓣须弥座), fluted/inscribed octagonal stone shaft,
 * carved octagonal stone canopy eaves (宝盖) with upturned ribs, and sculpted flame-lotus finial (宝顶).
 */
function buildSutraPillar(el: GardenElement): THREE.Group {
  void el;
  const parts = createStructuralContainer();
  const stoneMat = createStoneMaterial(0xcbc6bc);
  const reliefMat = createStoneMaterial(0xddd8cd);
  const engravedMat = createStoneMaterial(0x9a958b);
  const snowMat = createSnowMaterial();

  const octRot = Math.PI / 8;

  // --- 1. MULTI-TIER OCTAGONAL SUMERU LOTUS PEDESTAL (莲瓣须弥座, y = -0.16 .. 1.12m) ---
  const subPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.9, 0.32, 8), stoneMat);
  subPlinth.position.y = 0.0; // spans -0.16m to +0.16m solidly grounded
  subPlinth.rotation.y = octRot;

  // Lower overturned lotus base (覆莲座) + 8 sculpted downward petals
  const lowerLotus = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.75, 0.28, 8), reliefMat);
  lowerLotus.position.y = 0.3;
  lowerLotus.rotation.y = octRot;

  // Pinched octagonal Sumeru waist (束腰) + 8 corner pilasters
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.45, 0.36, 8), engravedMat);
  waist.position.y = 0.62;
  waist.rotation.y = octRot;

  // Upper upturned blooming lotus cradle (仰莲托)
  const upperLotus = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.46, 0.32, 8), reliefMat);
  upperLotus.position.y = 0.96;
  upperLotus.rotation.y = octRot;
  parts.foundation.add(subPlinth, lowerLotus, waist, upperLotus);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Corner Sumeru waist pilaster
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.36, 5), reliefMat);
    pil.position.set(Math.cos(a + octRot) * 0.44, 0.62, Math.sin(a + octRot) * 0.44);
    // Carved lotus petal bosses around both lower & upper lotus collars
    const lowPetal = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 4), stoneMat);
    lowPetal.scale.set(1.15, 0.72, 0.72);
    lowPetal.position.set(ca * 0.62, 0.28, sa * 0.62);
    lowPetal.rotation.y = -a;
    const upPetal = new THREE.Mesh(new THREE.SphereGeometry(0.115, 6, 4), stoneMat);
    upPetal.scale.set(1.18, 0.88, 0.72);
    upPetal.position.set(ca * 0.58, 0.98, sa * 0.58);
    upPetal.rotation.y = -a;
    parts.foundation.add(pil, lowPetal, upPetal);
  }

  // --- 2. FLUTED / INSCRIBED OCTAGONAL STONE SHAFT (八棱刻经幢身, y = 1.12 .. 3.12m) ---
  const shaftCollarBot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.1, 8), stoneMat);
  shaftCollarBot.position.y = 1.17;
  shaftCollarBot.rotation.y = octRot;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.66, 8), stoneMat);
  shaft.position.y = 2.02;
  shaft.rotation.y = octRot;

  const shaftCollarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.35, 0.12, 8), reliefMat);
  shaftCollarTop.position.y = 2.86;
  shaftCollarTop.rotation.y = octRot;

  // Upper octagonal Buddha-niche drum (短幢佛龛座)
  const nicheDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 8), stoneMat);
  nicheDrum.position.y = 3.04;
  nicheDrum.rotation.y = octRot;
  parts.timber.add(shaftCollarBot, shaft, shaftCollarTop, nicheDrum);

  // 8 recessed inscribed Tang sutra faces + corner fluted stone ribs + upper Buddha niches
  for (let i = 0; i < 8; i++) {
    const faceA = (i / 8) * Math.PI * 2;
    const cornerA = faceA + octRot;
    // Fluted corner rib
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.64, 5), reliefMat);
    rib.position.set(Math.cos(cornerA) * 0.34, 2.02, Math.sin(cornerA) * 0.34);
    parts.timber.add(rib);

    // Inscribed sutra tablet recess on each face
    const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.19, 1.44, 0.028), engravedMat);
    tablet.position.set(Math.cos(faceA) * 0.312, 2.02, Math.sin(faceA) * 0.312);
    tablet.rotation.y = -faceA + Math.PI / 2;
    parts.lattice.add(tablet);

    // Upper carved miniature Buddha niche recess
    const niche = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.032), engravedMat);
    niche.position.set(Math.cos(faceA) * 0.315, 3.04, Math.sin(faceA) * 0.315);
    niche.rotation.y = -faceA + Math.PI / 2;
    parts.lattice.add(niche);
  }

  // --- 3. CARVED OCTAGONAL STONE CANOPY EAVES (八角宝盖, y = 3.16 .. 3.74m) ---
  const canopyBaseY = 3.16;
  // Carved draped bead-curtain valance (垂幔璎珞) beneath canopy overhang
  const valance = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.12, 8), reliefMat);
  valance.position.y = canopyBaseY + 0.04;
  valance.rotation.y = octRot;
  parts.roof.add(valance);

  // Sweeping concave octagonal stone canopy roof with 8 upturned corner ribs (翘角垂脊)
  const canopyCone = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.92, 0.42, 8), stoneMat);
  canopyCone.position.y = canopyBaseY + 0.28;
  canopyCone.rotation.y = octRot;
  const upperCanopy = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.5, 0.2, 8), reliefMat);
  upperCanopy.position.y = canopyBaseY + 0.54;
  upperCanopy.rotation.y = octRot;
  parts.roof.add(canopyCone, upperCanopy);

  for (let i = 0; i < 8; i++) {
    const ca = (i / 8) * Math.PI * 2 + octRot;
    const cosA = Math.cos(ca);
    const sinA = Math.sin(ca);
    // Upturned carved stone canopy corner rib curving gracefully upward at outer tip!
    const ribCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(cosA * 0.34, canopyBaseY + 0.48, sinA * 0.34),
      new THREE.Vector3(cosA * 0.72, canopyBaseY + 0.16, sinA * 0.72),
      new THREE.Vector3(cosA * 0.98, canopyBaseY + 0.26, sinA * 0.98),
    );
    parts.roof.add(new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 6, 0.032, 4, false), reliefMat));

    // Hanging carved stone corner tassel bead beneath each canopy corner
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 5), engravedMat);
    tassel.rotation.x = Math.PI;
    tassel.position.set(cosA * 0.76, canopyBaseY - 0.07, sinA * 0.76);
    parts.roof.add(tassel);
  }

  // Winter snow cap on octagonal canopy
  const snowCap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.88, 0.36, 8), snowMat);
  snowCap.position.y = canopyBaseY + 0.32;
  snowCap.rotation.y = octRot;
  snowCap.userData.winterSnow = true;
  snowCap.visible = false;
  parts.roof.add(snowCap);

  // --- 4. SCULPTED FLAME-LOTUS FINIAL (仰莲火焰宝珠顶, y = 3.74 .. 4.26m) ---
  const finialY = 3.74;
  const lotusCup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.13, 8), reliefMat);
  lotusCup.position.y = finialY + 0.06;
  const maniOrb = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 6), reliefMat);
  maniOrb.scale.set(1, 1.08, 1);
  maniOrb.position.y = finialY + 0.24;

  // Crossed sculpted flame-lotus crest via solid capped extrusion reaching ~4.26m!
  const flameShape = new THREE.Shape();
  flameShape.moveTo(0, 0);
  flameShape.quadraticCurveTo(0.15, 0.12, 0.09, 0.26);
  flameShape.quadraticCurveTo(0.05, 0.36, 0, 0.44);
  flameShape.quadraticCurveTo(-0.05, 0.36, -0.09, 0.26);
  flameShape.quadraticCurveTo(-0.15, 0.12, 0, 0);
  flameShape.closePath();
  const flameGeo = createSolidExtrudeGeometry(flameShape, 0.042, true, { curveSegments: 6 });
  const flameA = new THREE.Mesh(flameGeo, stoneMat);
  flameA.position.y = finialY + 0.08;
  const flameB = flameA.clone();
  flameB.rotation.y = Math.PI / 2;
  parts.roof.add(lotusCup, maniOrb, flameA, flameB);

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
  if (el.visualVariant === 'blue_glass_mandarin') {
    return buildBlueGlassMandarinHall(el);
  }
  if (el.visualVariant === 'carved_atrium_hall') {
    return buildCarvedAtriumHall(el);
  }
  if (el.visualVariant === 'republican_villa') {
    return buildRepublicanVilla(el);
  }
  if (el.visualVariant === 'nanmu_grand_hall') {
    return buildNanmuGrandHall(el);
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
  // Authentic Chinese odd-bay spacing (三开间 = 4 cols, 五开间 = 6 cols) so the central 明间
  // doorway bay at x = 0 ALWAYS opens cleanly onto the front stone steps with zero center pillar!
  const colsX =
    effW >= 7.0
      ? [-effW / 2, -effW * 0.31, -effW * 0.14, effW * 0.14, effW * 0.31, effW / 2]
      : [-effW / 2, -effW * 0.18, effW * 0.18, effW / 2];
  const innerBayHalfX = colsX.length === 6 ? effW * 0.14 : effW * 0.18;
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

  // Carved crescent tie beams (月梁), column-beam brackets (雀替) & 3D timber-framed Gualuo (挂落)
  const valanceMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getLatticeTexture(el.latticePattern ?? 'swastika', true),
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      color: TIMBER_HEX[timberFinish],
      roughness: 0.64,
    }),
    0.1,
  );

  for (const cx of colsX) {
    addCrescentBeam(parts.timber, cx, beamY - 0.12, 0, effD - 0.1, Math.PI / 2, timberMat, 0.14, 0.15);
  }
  for (let i = 0; i < colsX.length - 1; i++) {
    const lx = colsX[i];
    const rx = colsX[i + 1];
    const bayW = rx - lx - 0.16;
    const bayMid = (lx + rx) * 0.5;
    for (const cz of colsZ) {
      addQueTiBracket(parts.timber, lx, beamY - 0.08, cz, 0, timberMat, isGrand ? 1.15 : 0.95);
      addQueTiBracket(parts.timber, rx, beamY - 0.08, cz, Math.PI, timberMat, isGrand ? 1.15 : 0.95);
      if (bayW > 0.45) {
        addFramedGualuo(
          parts.timber,
          parts.lattice,
          bayMid,
          beamY - 0.25,
          cz,
          bayW,
          0.32,
          0,
          timberMat,
          valanceMat,
        );
      }
    }
  }
  if (opts.openFront || opts.openFourSides) {
    for (const sx of [-1, 1]) {
      const sideX = sx * (effW / 2);
      addQueTiBracket(parts.timber, sideX, beamY - 0.08, -effD / 2, -Math.PI / 2, timberMat, 0.9);
      addQueTiBracket(parts.timber, sideX, beamY - 0.08, effD / 2, Math.PI / 2, timberMat, 0.9);
      addFramedGualuo(
        parts.timber,
        parts.lattice,
        sideX,
        beamY - 0.25,
        0,
        effD - 0.24,
        0.32,
        Math.PI / 2,
        timberMat,
        valanceMat,
      );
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
    const cX = innerBayHalfX;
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
    // Front facade: open central 明间 doorway directly facing the front stone steps (ZERO skirt/stile clash!)
    // flanked symmetrically by left & right full-height see-through 格扇 lattice wings + upper transom lintel
    const sideWingW = Math.max(0.55, effW / 2 - innerBayHalfX - 0.18);
    const sideWingCenterX = innerBayHalfX + 0.06 + sideWingW / 2;
    for (const sx of [-1, 1]) {
      addLatticePanel(
        parts.lattice,
        sideWingW,
        wallH - 0.22,
        sx * sideWingCenterX,
        panelY,
        effD / 2 - 0.05,
        0,
        latticePattern,
        timberMat,
        timberFinish,
        { seeThrough: true },
      );
      // Narrow folded doorway leaf tucked neatly beside each central doorway column
      addLatticePanel(
        parts.lattice,
        0.34,
        wallH - 0.24,
        sx * (innerBayHalfX - 0.2),
        panelY,
        effD / 2 - 0.16,
        sx * (Math.PI * 0.36),
        latticePattern,
        timberMat,
        timberFinish,
        { seeThrough: true },
      );
    }
    // Delicate open upper lattice transom (门楣亮格) crowning the central entrance opening
    const transomH = Math.min(0.56, wallH * 0.2);
    addLatticePanel(
      parts.lattice,
      Math.max(0.8, innerBayHalfX * 2 - 0.16),
      transomH,
      0,
      plinthH + wallH - 0.12 - transomH / 2,
      effD / 2 - 0.05,
      0,
      latticePattern,
      timberMat,
      timberFinish,
      { seeThrough: true, skipSkirt: true },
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
      // Pierced whitewashed plaster side walls with recessed dark-timber 支摘窗 lattice windows + stone sills
      for (const dir of [-1, 1]) {
        addPlasterWallWithCarvedWindow(
          parts,
          insetD,
          wallH - 0.15,
          0.18,
          dir * (effW / 2 - 0.04),
          panelY,
          0,
          dir > 0 ? Math.PI / 2 : -Math.PI / 2,
          insetD * 0.56,
          wallH * 0.52,
          latticePattern,
          plasterMat,
          timberMat,
          stoneMat,
          timberFinish,
          true,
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

  // --- DOUBLE STORY TOWER (e.g. 见山楼) OR GRAND DOUBLE-EAVE COURTYARD HALL ---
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

    const f2Y = lowerRoofBaseY + (isGrand ? 0.46 : 0.3);
    const f2W = effW * (isGrand ? 0.78 : 0.86);
    const f2D = effD * (isGrand ? 0.74 : 0.84);
    const f2H = wallH * (isGrand ? 0.54 : 0.88);
    // Odd 3-bay 2F column grid (no center pillar blocking upper window symmetry)
    const f2ColsX = [-f2W / 2, -f2W * 0.18, f2W * 0.18, f2W / 2];

    if (isGrand) {
      // Grounded dark-timber clerestory plinth/sill deck anchoring the upper eave cleanly into the lower roof
      const sillBase = new THREE.Mesh(
        new THREE.BoxGeometry(f2W + 0.28, 0.42, f2D + 0.28),
        timberMat,
      );
      sillBase.position.y = f2Y - 0.16;
      const sillTrim = new THREE.Mesh(
        new THREE.BoxGeometry(f2W + 0.36, 0.09, f2D + 0.36),
        timberMat,
      );
      sillTrim.position.y = f2Y + 0.025;
      parts.timber.add(sillBase, sillTrim);
    } else {
      // Projecting Pingzuo balcony deck (平座台板) + molded perimeter fascia rim (雁翅板)
      const deckW = f2W + 0.74;
      const deckD = f2D + 0.74;
      const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.14, deckD), timberMat);
      floorDeck.position.y = f2Y;
      const deckTrim = new THREE.Mesh(
        new THREE.BoxGeometry(deckW + 0.08, 0.08, deckD + 0.08),
        timberMat,
      );
      deckTrim.position.y = f2Y + 0.06;
      const deckSoffit = new THREE.Mesh(
        new THREE.BoxGeometry(deckW - 0.14, 0.08, deckD - 0.14),
        timberMat,
      );
      deckSoffit.position.y = f2Y - 0.1;
      parts.timber.add(floorDeck, deckTrim, deckSoffit);

      // Cantilevered Pingzuo Dougong / Niutui corbel brackets (平座斗拱 / 牛腿) supporting the 2nd-floor balcony
      for (const bx of f2ColsX) {
        for (const sz of [-1, 1]) {
          addCantileverCorbel(
            parts.timber,
            bx,
            f2Y - 0.06,
            sz * (f2D / 2 + 0.01),
            sz > 0 ? 0 : Math.PI,
            timberMat,
            0.94,
          );
        }
      }
      for (const bz of [-f2D * 0.32, 0, f2D * 0.32]) {
        for (const sx of [-1, 1]) {
          addCantileverCorbel(
            parts.timber,
            sx * (f2W / 2 + 0.01),
            f2Y - 0.06,
            bz,
            sx > 0 ? Math.PI / 2 : -Math.PI / 2,
            timberMat,
            0.94,
          );
        }
      }

      // Complete 2nd-floor carved wooden balustrade (地栿 + 望柱柱头 + 栏板花格 + 立棂 + 寻杖)
      const railH = 0.66;
      const rX = f2W / 2 + 0.32;
      const rZ = f2D / 2 + 0.32;
      const balBaseY = f2Y + 0.07;
      addCarvedBalustradeRun(parts.timber, parts.lattice, -rX, rZ, rX, rZ, balBaseY, railH, timberMat, valanceMat, true, true);
      addCarvedBalustradeRun(parts.timber, parts.lattice, rX, -rZ, -rX, -rZ, balBaseY, railH, timberMat, valanceMat, true, true);
      addCarvedBalustradeRun(parts.timber, parts.lattice, -rX, -rZ, -rX, rZ, balBaseY, railH, timberMat, valanceMat, false, false);
      addCarvedBalustradeRun(parts.timber, parts.lattice, rX, rZ, rX, -rZ, balBaseY, railH, timberMat, valanceMat, false, false);
    }

    // 2nd-floor timber columns seated directly on the wooden 2F gallery deck / clerestory sill
    // (zero floating ground-level stone plinths hovering over lower roof tiles!)
    const f2ColBaseY = f2Y + 0.07;
    const f2ColH = f2H - 0.07;
    const f2BeamY = f2Y + f2H - 0.09;

    for (const cx of f2ColsX) {
      for (const cz of [-f2D / 2, f2D / 2]) {
        addUpperTimberColumn(
          parts.timber,
          cx,
          cz,
          f2ColBaseY,
          f2ColH,
          0.088,
          timberMat,
        );
        if (shouldMountDougong) {
          addDougongBracket(
            parts.timber,
            cx,
            f2BeamY + 0.01,
            cz,
            cz > 0 ? 0 : Math.PI,
            timberMat,
            0.86,
          );
        }
      }
      addCrescentBeam(parts.timber, cx, f2BeamY - 0.1, 0, f2D - 0.08, Math.PI / 2, timberMat, 0.12, 0.11);
    }
    if (!isGrand && f2D >= 2.6) {
      for (const sx of [-1, 1]) {
        addUpperTimberColumn(
          parts.timber,
          sx * (f2W / 2),
          0,
          f2ColBaseY,
          f2ColH,
          0.082,
          timberMat,
        );
      }
    }

    // 2nd-floor perimeter eave beams
    const f2BeamF = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.2, 0.15, 0.14), timberMat);
    f2BeamF.position.set(0, f2BeamY, f2D / 2);
    const f2BeamB = f2BeamF.clone();
    f2BeamB.position.z = -f2D / 2;
    const f2BeamL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, f2D + 0.2), timberMat);
    f2BeamL.position.set(-f2W / 2, f2BeamY, 0);
    const f2BeamR = f2BeamL.clone();
    f2BeamR.position.x = f2W / 2;
    parts.timber.add(f2BeamF, f2BeamB, f2BeamL, f2BeamR);

    for (let i = 0; i < f2ColsX.length - 1; i++) {
      const lx = f2ColsX[i];
      const rx = f2ColsX[i + 1];
      const bayW = rx - lx - 0.14;
      const bayMid = (lx + rx) * 0.5;
      for (const cz of [-f2D / 2, f2D / 2]) {
        addQueTiBracket(parts.timber, lx, f2BeamY - 0.07, cz, 0, timberMat, 0.8);
        addQueTiBracket(parts.timber, rx, f2BeamY - 0.07, cz, Math.PI, timberMat, 0.8);
        if (!isGrand && bayW > 0.4) {
          addFramedGualuo(
            parts.timber,
            parts.lattice,
            bayMid,
            f2BeamY - 0.22,
            cz,
            bayW,
            0.28,
            0,
            timberMat,
            valanceMat,
          );
        }
      }
    }

    if (!isGrand) {
      // 4 corner hanging palace lanterns (宫灯) beneath upper tower eaves
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addHangingLantern(
            parts.timber,
            sx * (f2W / 2 + 0.24),
            f2BeamY - 0.04,
            sz * (f2D / 2 + 0.24),
            0.78,
          );
        }
      }
      addInteriorCeilingFraming(parts.timber, f2W, f2D, f2BeamY, roofH, f2ColsX, timberMat);
    }

    // Classical 1F hall furnishings + 2F warm overhead palace lantern for double-story towers
    addClassicalHallInterior(parts, {
      floorY: plinthH,
      ceilingY: beamY,
      hallW: effW,
      hallD: effD,
      timberMat,
      screenZ: opts.isMandarin ? -effD * 0.3 : -effD * 0.28,
      lanternZ: opts.isMandarin ? effD * 0.17 : effD * 0.08,
      scale: isGrand ? 0.96 : opts.isStudy ? 0.8 : 0.86,
      upperFloor: !isGrand ? { ceilingY: f2BeamY, lanternZ: 0, scale: 0.78 } : undefined,
    });

    addLatticePanel(
      parts.lattice,
      f2W - 0.16,
      f2H - 0.22,
      0,
      f2Y + f2H / 2 + 0.02,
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
      f2H - 0.22,
      0,
      f2Y + f2H / 2 + 0.02,
      -f2D / 2 + 0.04,
      Math.PI,
      latticePattern,
      timberMat,
      timberFinish,
      { seeThrough: true, skipSkirt: isGrand },
    );

    // 2nd-floor side walls with recessed dark-timber 支摘窗 lattice windows (ZERO blank white boxes!)
    for (const dir of [-1, 1]) {
      addPlasterWallWithCarvedWindow(
        parts,
        f2D - 0.12,
        f2H - 0.18,
        0.16,
        dir * (f2W / 2 - 0.04),
        f2Y + f2H / 2 + 0.02,
        0,
        dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        (f2D - 0.12) * 0.56,
        (f2H - 0.18) * 0.54,
        latticePattern,
        plasterMat,
        timberMat,
        stoneMat,
        timberFinish,
        false,
      );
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
    // Subtle interior timber ceiling purlins & king-posts + classical Suzhou hall furnishings
    addInteriorCeilingFraming(parts.timber, effW, effD, beamY, roofH, colsX, timberMat);
    addClassicalHallInterior(parts, {
      floorY: plinthH,
      ceilingY: beamY,
      hallW: effW,
      hallD: effD,
      timberMat,
      screenZ: opts.isMandarin ? -effD * 0.3 : -effD * 0.28,
      lanternZ: opts.isMandarin ? effD * 0.17 : opts.openFront ? effD * 0.09 : effD * 0.08,
      scale: opts.isStudy ? 0.8 : opts.openFront ? 0.82 : opts.isMandarin ? 0.96 : 0.92,
    });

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
  if (el.visualVariant === 'wisteria_arbor') {
    return buildWisteriaArbor(el);
  }

  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const timberFinish = el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut';
  const timberMat = createTimberMaterial(timberFinish);
  const stoneMat = createStoneMaterial();
  const copeMat = createStoneMaterial(0xe0e3e4);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  // Iconic 拙政园 梧竹幽居亭: Authentic Four-Moon-Gate Whitewashed Square Pavilion (四面月门亭)
  const labelBlob = `${el.name ?? ''} ${el.label ?? ''} ${el.plaqueText ?? ''}`;
  if (/梧竹幽居/.test(labelBlob)) {
    const plasterMat = createPlasterMaterial();
    const brickMat = createStoneMaterial(0x4d555b);
    const plinthH = 0.42;
    const chamberSpan = 3.28;
    const wallThick = 0.24;
    const wallH = 2.66;
    const halfSpan = chamberSpan / 2;
    const wallOffset = halfSpan - wallThick / 2;
    const holeR = 0.98;
    const holeCenterY = plinthH + 1.18;

    // Grounded square Qing-stone terrace plinth + pale coping rim + 4 cardinal entry steps
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(chamberSpan + 0.68, plinthH + 0.14, chamberSpan + 0.68),
      stoneMat,
    );
    plinth.position.y = (plinthH - 0.14) / 2;
    const plinthCap = new THREE.Mesh(
      new THREE.BoxGeometry(chamberSpan + 0.82, 0.075, chamberSpan + 0.82),
      copeMat,
    );
    plinthCap.position.y = plinthH - 0.025;
    parts.foundation.add(plinth, plinthCap);

    for (let s = 0; s < 4; s++) {
      const ang = (s * Math.PI) / 2;
      const stepWrap = new THREE.Group();
      stepWrap.rotation.y = ang;
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.56, plinthH * 0.56, 0.34), stoneMat);
      step1.position.set(0, plinthH * 0.28, halfSpan + 0.48);
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.66, plinthH * 0.28, 0.28), copeMat);
      step2.position.set(0, plinthH * 0.14, halfSpan + 0.72);
      stepWrap.add(step1, step2);
      parts.foundation.add(stepWrap);
    }

    // 4 Whitewashed Enclosure Walls each pierced by a full-height circular moon-gate + stepped dark-brick rings
    const wallShape = new THREE.Shape();
    wallShape.moveTo(-halfSpan, plinthH + 0.12);
    wallShape.lineTo(halfSpan, plinthH + 0.12);
    wallShape.lineTo(halfSpan, plinthH + wallH);
    wallShape.lineTo(-halfSpan, plinthH + wallH);
    wallShape.closePath();

    const moonHole = new THREE.Path();
    moonHole.absarc(0, holeCenterY, holeR, 0, Math.PI * 2, true);
    wallShape.holes.push(moonHole);

    const wallGeo = createSolidExtrudeGeometry(wallShape, wallThick, true);

    for (let s = 0; s < 4; s++) {
      const rotY = (s * Math.PI) / 2;
      const sinR = Math.sin(rotY);
      const cosR = Math.cos(rotY);
      const wx = sinR * wallOffset;
      const wz = cosR * wallOffset;

      const wMesh = new THREE.Mesh(wallGeo, plasterMat);
      wMesh.position.set(wx, 0, wz);
      wMesh.rotation.y = rotY;
      parts.lattice.add(wMesh);

      // Stepped dark-brick circular arch surround ring (砖雕满月门套) on both interior & exterior faces
      addCircularBrickArchFrame(
        parts.timber,
        wx,
        holeCenterY,
        wz,
        holeR,
        wallThick,
        rotY,
        brickMat,
        -(holeCenterY - (plinthH + 0.12)),
      );

      // Carved Qing-stone threshold sill (青石门槛) + top dark-brick wall cornice molding
      const thresh = new THREE.Mesh(
        new THREE.BoxGeometry(2.12, 0.14, wallThick + 0.14),
        copeMat,
      );
      thresh.position.set(wx, plinthH + 0.06, wz);
      thresh.rotation.y = rotY;
      parts.foundation.add(thresh);

      const cornice = new THREE.Mesh(
        new THREE.BoxGeometry(chamberSpan + 0.1, 0.085, wallThick + 0.12),
        brickMat,
      );
      cornice.position.set(wx, plinthH + wallH - 0.04, wz);
      cornice.rotation.y = rotY;
      parts.timber.add(cornice);
    }

    // 4 Corner Brick Pilasters, Stone Base Collars, Interior Timber Columns & Crescent Tie Beams
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * (halfSpan - 0.08);
        const cz = sz * (halfSpan - 0.08);
        const cornerPilaster = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, wallH, 0.32),
          plasterMat,
        );
        cornerPilaster.position.set(cx, plinthH + wallH / 2, cz);
        parts.lattice.add(cornerPilaster);

        const cornerBase = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.34, 0.38),
          copeMat,
        );
        cornerBase.position.set(cx, plinthH + 0.17, cz);
        parts.foundation.add(cornerBase);

        const cornerCap = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.11, 0.38),
          brickMat,
        );
        cornerCap.position.set(cx, plinthH + wallH - 0.05, cz);
        parts.timber.add(cornerCap);

        // Interior dark-timber corner column + eaves Dougong bracket supporting soaring roof
        addColumnWithPlinth(
          parts.foundation,
          parts.timber,
          sx * (halfSpan - 0.28),
          sz * (halfSpan - 0.28),
          plinthH,
          wallH,
          0.085,
          timberMat,
          stoneMat,
        );
        addDougongBracket(
          parts.timber,
          sx * (halfSpan - 0.12),
          plinthH + wallH - 0.02,
          sz * (halfSpan - 0.12),
          Math.atan2(sx, sz),
          timberMat,
          0.88,
        );
      }
    }

    // Interior intersecting crescent tie beams + warm central palace lantern visible through all 4 moon gates
    addCrescentBeam(parts.timber, 0, plinthH + wallH - 0.16, 0, chamberSpan - 0.4, 0, timberMat, 0.12, 0.1);
    addCrescentBeam(parts.timber, 0, plinthH + wallH - 0.16, 0, chamberSpan - 0.4, Math.PI / 2, timberMat, 0.12, 0.1);
    addHangingLantern(parts.timber, 0, plinthH + wallH - 0.14, 0, 1.05);

    addPlaqueBoard(
      parts,
      el.plaqueText || el.label || '梧竹幽居',
      0,
      plinthH + wallH - 0.26,
      halfSpan + 0.08,
      1.26,
      0.38,
      0,
      { scaleFactor: 0.74, tiltX: 0.12 },
    );

    // Soaring double-curved 4-sided Suzhou dark-tile roof (四角攒尖飞檐顶)
    buildPolygonalZuanjianRoof(
      parts.roof,
      4,
      2.88,
      1.98,
      plinthH + wallH - 0.04,
      timberMat,
      tileMat,
      ridgeMat,
      snowMat,
      true,
    );

    enableShadows(parts.root);
    return parts.root;
  }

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

  // Carved pale Qing-stone coping rim & low terrace balustrade curb with lotus posts (台明压顶石栏)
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
    addLotusStonePost(parts.foundation, x0, plinthH, z0, 0.22, 0.115, stoneMat, copeMat);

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
    const beamY = plinthH + colH - 0.1;

    addCrescentBeam(
      parts.timber,
      (x1 + x2) / 2,
      beamY,
      (z1 + z2) / 2,
      len + 0.08,
      ang + Math.PI / 2,
      timberMat,
      0.13,
      0.08,
    );

    // Carved QueTi corner spandrels + 3D timber-framed Gualuo frieze under every bay beam
    addQueTiBracket(parts.timber, x1, beamY - 0.02, z1, ang - Math.PI / 2, timberMat, 0.72);
    addQueTiBracket(parts.timber, x2, beamY - 0.02, z2, ang + Math.PI / 2, timberMat, 0.72);
    addFramedGualuo(
      parts.timber,
      parts.lattice,
      (x1 + x2) / 2,
      beamY - 0.22,
      (z1 + z2) / 2,
      len - 0.16,
      0.32,
      ang + Math.PI / 2,
      timberMat,
      valanceMat,
    );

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

/** Fan-shaped pavilion (扇面亭, e.g. 与谁同坐轩) with iconic recessed fan-shaped lattice window & radial fan-rib rafters */
function buildFanPavilion(el: GardenElement): THREE.Group {
  if (el.visualVariant === 'subo_geometric') {
    return buildSuboGeometricBuilding(el, true, 3.6, 2.6, 2.4);
  }
  const parts = createStructuralContainer();
  const timberFinish = el.timberFinish ?? 'chestnut';
  const timberMat = createTimberMaterial(timberFinish);
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();
  const copeMat = createStoneMaterial(0xdfe3e4);
  const brickMat = createStoneMaterial(0x525a60);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const innerR = 1.05;
  const outerR = 2.85;
  const arcHalf = Math.PI * 0.34;
  const plinthH = 0.42;
  const colH = 2.38;
  const zOrigin = -1.65;

  const makeFanPlanShape = (r0: number, r1: number, halfA: number): THREE.Shape => {
    const sh = new THREE.Shape();
    const segs = 18;
    for (let i = 0; i <= segs; i++) {
      const a = -halfA + (i / segs) * halfA * 2;
      const x = Math.sin(a) * r1;
      const y = Math.cos(a) * r1;
      if (i === 0) sh.moveTo(x, y);
      else sh.lineTo(x, y);
    }
    for (let i = segs; i >= 0; i--) {
      const a = -halfA + (i / segs) * halfA * 2;
      sh.lineTo(Math.sin(a) * r0, Math.cos(a) * r0);
    }
    sh.closePath();
    return sh;
  };

  // Grounded Qing-stone fan plinth + stepped pale stone fan coping rim + front entry step
  const baseGeo = createSolidExtrudeGeometry(
    makeFanPlanShape(innerR, outerR, arcHalf),
    plinthH + 0.14,
    false,
  );
  baseGeo.rotateX(Math.PI / 2);
  const plinth = new THREE.Mesh(baseGeo, stoneMat);
  plinth.position.set(0, plinthH, zOrigin);
  parts.foundation.add(plinth);

  const capGeo = createSolidExtrudeGeometry(
    makeFanPlanShape(innerR - 0.06, outerR + 0.09, arcHalf + 0.025),
    0.07,
    false,
  );
  capGeo.rotateX(Math.PI / 2);
  const plinthCap = new THREE.Mesh(capGeo, copeMat);
  plinthCap.position.set(0, plinthH + 0.01, zOrigin);
  parts.foundation.add(plinthCap);

  const entryStep = new THREE.Mesh(new THREE.BoxGeometry(1.18, plinthH * 0.5, 0.38), copeMat);
  entryStep.position.set(0, plinthH * 0.25, outerR + zOrigin + 0.18);
  parts.foundation.add(entryStep);

  const fanAngles = [-arcHalf * 0.9, -arcHalf * 0.3, arcHalf * 0.3, arcHalf * 0.9];
  for (const a of fanAngles) {
    for (const r of [innerR + 0.14, outerR - 0.18]) {
      const cx = Math.sin(a) * r;
      const cz = Math.cos(a) * r + zOrigin;
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, plinthH, colH, 0.085, timberMat, stoneMat);
    }
  }

  // Curved outer & radial side crescent beams + QueTi spandrels + 3D timber-framed Gualuo frieze
  const valanceMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getLatticeTexture(el.latticePattern ?? 'swastika', true),
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      color: TIMBER_HEX[timberFinish],
      roughness: 0.64,
    }),
    0.1,
  );
  const beamY = plinthH + colH - 0.1;

  for (let i = 0; i < 3; i++) {
    const a0 = fanAngles[i];
    const a1 = fanAngles[i + 1];
    const x0 = Math.sin(a0) * (outerR - 0.18);
    const z0 = Math.cos(a0) * (outerR - 0.18) + zOrigin;
    const x1 = Math.sin(a1) * (outerR - 0.18);
    const z1 = Math.cos(a1) * (outerR - 0.18) + zOrigin;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);

    addCrescentBeam(parts.timber, (x0 + x1) / 2, beamY, (z0 + z1) / 2, len + 0.08, ang + Math.PI / 2, timberMat, 0.12, 0.08);
    addQueTiBracket(parts.timber, x0, beamY - 0.02, z0, ang - Math.PI / 2, timberMat, 0.68);
    addQueTiBracket(parts.timber, x1, beamY - 0.02, z1, ang + Math.PI / 2, timberMat, 0.68);
    addFramedGualuo(parts.timber, parts.lattice, (x0 + x1) / 2, beamY - 0.22, (z0 + z1) / 2, len - 0.16, 0.3, ang + Math.PI / 2, timberMat, valanceMat);

    if (i !== 1) {
      addMeirenkaoSegment(parts.timber, x0, z0, x1, z1, plinthH, timberMat);
    }
  }
  for (const a of [fanAngles[0], fanAngles[3]]) {
    const xIn = Math.sin(a) * (innerR + 0.14);
    const zIn = Math.cos(a) * (innerR + 0.14) + zOrigin;
    const xOut = Math.sin(a) * (outerR - 0.18);
    const zOut = Math.cos(a) * (outerR - 0.18) + zOrigin;
    const len = Math.hypot(xOut - xIn, zOut - zIn);
    const ang = Math.atan2(xOut - xIn, zOut - zIn);
    addCrescentBeam(parts.timber, (xIn + xOut) / 2, beamY, (zIn + zOut) / 2, len + 0.06, ang + Math.PI / 2, timberMat, 0.11, 0.07);
    addFramedGualuo(parts.timber, parts.lattice, (xIn + xOut) / 2, beamY - 0.22, (zIn + zOut) / 2, len - 0.16, 0.28, ang + Math.PI / 2, timberMat, valanceMat);
  }

  // Curved white rear wall with iconic recessed FAN-SHAPED LATTICE WINDOW (扇面漏窗)
  const rWall = innerR + 0.14;
  const winAngleHalf = 0.6;
  const wallThick = 0.16;

  // Solid curved plaster left & right rear wall wings + Qing-stone base skirting
  for (const side of [-1, 1]) {
    const wingSegs = 4;
    const aStart = side < 0 ? -arcHalf * 0.92 : winAngleHalf;
    const aEnd = side < 0 ? -winAngleHalf : arcHalf * 0.92;
    for (let i = 0; i < wingSegs; i++) {
      const a0 = aStart + (i / wingSegs) * (aEnd - aStart);
      const a1 = aStart + ((i + 1) / wingSegs) * (aEnd - aStart);
      const x0 = Math.sin(a0) * rWall;
      const z0 = Math.cos(a0) * rWall + zOrigin;
      const x1 = Math.sin(a1) * rWall;
      const z1 = Math.cos(a1) * rWall + zOrigin;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ang = Math.atan2(x1 - x0, z1 - z0);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(wallThick, colH, len + 0.05), plasterMat);
      seg.position.set((x0 + x1) / 2, plinthH + colH / 2, (z0 + z1) / 2);
      seg.rotation.y = ang;
      parts.lattice.add(seg);

      const skirt = new THREE.Mesh(new THREE.BoxGeometry(wallThick + 0.05, 0.3, len + 0.06), stoneMat);
      skirt.position.set((x0 + x1) / 2, plinthH + 0.15, (z0 + z1) / 2);
      skirt.rotation.y = ang;
      parts.foundation.add(skirt);
    }
  }

  // Center rear plaster chord panel pierced with a true folding-fan aperture (扇面漏窗)
  const chordHalfW = Math.sin(winAngleHalf) * rWall + 0.06;
  const chordZ = Math.cos(winAngleHalf) * rWall + zOrigin + 0.06;
  const fanPivotY = plinthH + 0.56;
  const wfR0 = 0.44;
  const wfR1 = 1.18;
  const wfHalfA = 0.54;
  const wfSegs = 16;

  const centerWallShape = new THREE.Shape();
  centerWallShape.moveTo(-chordHalfW, plinthH);
  centerWallShape.lineTo(chordHalfW, plinthH);
  centerWallShape.lineTo(chordHalfW, plinthH + colH);
  centerWallShape.lineTo(-chordHalfW, plinthH + colH);
  centerWallShape.closePath();

  const fanHole = new THREE.Path();
  for (let i = 0; i <= wfSegs; i++) {
    const a = -wfHalfA + (i / wfSegs) * wfHalfA * 2;
    const fx = Math.sin(a) * wfR1;
    const fy = fanPivotY + Math.cos(a) * wfR1;
    if (i === 0) fanHole.moveTo(fx, fy);
    else fanHole.lineTo(fx, fy);
  }
  for (let i = wfSegs; i >= 0; i--) {
    const a = -wfHalfA + (i / wfSegs) * wfHalfA * 2;
    fanHole.lineTo(Math.sin(a) * wfR0, fanPivotY + Math.cos(a) * wfR0);
  }
  fanHole.closePath();
  centerWallShape.holes.push(fanHole);

  const centerWallGeo = createSolidExtrudeGeometry(centerWallShape, wallThick, true);
  const centerWall = new THREE.Mesh(centerWallGeo, plasterMat);
  centerWall.position.z = chordZ;
  parts.lattice.add(centerWall);

  const centerSkirt = new THREE.Mesh(
    new THREE.BoxGeometry(chordHalfW * 2 + 0.04, 0.3, wallThick + 0.05),
    stoneMat,
  );
  centerSkirt.position.set(0, plinthH + 0.15, chordZ);
  parts.foundation.add(centerSkirt);

  // 3D stepped dark-brick fan-shaped surround frame (扇面砖雕套框) hugging BOTH faces
  const fanFrameShape = new THREE.Shape();
  const wfOutR0 = wfR0 - 0.08;
  const wfOutR1 = wfR1 + 0.085;
  const wfOutA = wfHalfA + 0.065;
  for (let i = 0; i <= wfSegs; i++) {
    const a = -wfOutA + (i / wfSegs) * wfOutA * 2;
    const fx = Math.sin(a) * wfOutR1;
    const fy = fanPivotY + Math.cos(a) * wfOutR1;
    if (i === 0) fanFrameShape.moveTo(fx, fy);
    else fanFrameShape.lineTo(fx, fy);
  }
  for (let i = wfSegs; i >= 0; i--) {
    const a = -wfOutA + (i / wfSegs) * wfOutA * 2;
    fanFrameShape.lineTo(Math.sin(a) * wfOutR0, fanPivotY + Math.cos(a) * wfOutR0);
  }
  fanFrameShape.closePath();

  const fanFrameHole = new THREE.Path();
  for (let i = 0; i <= wfSegs; i++) {
    const a = wfHalfA - (i / wfSegs) * wfHalfA * 2;
    const fx = Math.sin(a) * wfR1;
    const fy = fanPivotY + Math.cos(a) * wfR1;
    if (i === 0) fanFrameHole.moveTo(fx, fy);
    else fanFrameHole.lineTo(fx, fy);
  }
  for (let i = wfSegs; i >= 0; i--) {
    const a = wfHalfA - (i / wfSegs) * wfHalfA * 2;
    fanFrameHole.lineTo(Math.sin(a) * wfR0, fanPivotY + Math.cos(a) * wfR0);
  }
  fanFrameHole.closePath();
  fanFrameShape.holes.push(fanFrameHole);

  const frameGeo = createSolidExtrudeGeometry(fanFrameShape, wallThick + 0.085, true);
  const fanFrameMesh = new THREE.Mesh(frameGeo, brickMat);
  fanFrameMesh.position.z = chordZ;
  parts.timber.add(fanFrameMesh);

  // Radial 3D fan-rib muntin bars (扇骨窗棂) + fan-shaped openwork lattice fretwork inside the fan window
  const ribAngles = [-wfHalfA * 0.66, -wfHalfA * 0.33, 0, wfHalfA * 0.33, wfHalfA * 0.66];
  const ribLen = wfR1 - wfR0;
  const ribMidR = (wfR0 + wfR1) * 0.5;
  for (const ra of ribAngles) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.028, ribLen, 0.048), timberMat);
    rib.position.set(Math.sin(ra) * ribMidR, fanPivotY + Math.cos(ra) * ribMidR, chordZ);
    rib.rotation.z = -ra;
    parts.timber.add(rib);
  }
  // Concentric curved mid fan mullion arc
  const midArcPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = -wfHalfA + (i / 12) * wfHalfA * 2;
    midArcPts.push(new THREE.Vector3(Math.sin(a) * ribMidR, fanPivotY + Math.cos(a) * ribMidR, chordZ));
  }
  parts.timber.add(
    new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midArcPts), 12, 0.018, 6, false), timberMat),
  );

  // Fan-shaped openwork lattice fretwork pane cleanly trimmed to the fan contour
  const fretFanShape = new THREE.Shape();
  for (let i = 0; i <= wfSegs; i++) {
    const a = -wfHalfA + (i / wfSegs) * wfHalfA * 2;
    const fx = Math.sin(a) * wfR1;
    const fy = fanPivotY + Math.cos(a) * wfR1;
    if (i === 0) fretFanShape.moveTo(fx, fy);
    else fretFanShape.lineTo(fx, fy);
  }
  for (let i = wfSegs; i >= 0; i--) {
    const a = -wfHalfA + (i / wfSegs) * wfHalfA * 2;
    fretFanShape.lineTo(Math.sin(a) * wfR0, fanPivotY + Math.cos(a) * wfR0);
  }
  fretFanShape.closePath();
  const fretFanGeo = new THREE.ShapeGeometry(fretFanShape);
  // Normalize fan window UVs cleanly into [0..1] so the 512x512 lattice fretwork fills the fan aperture crisply
  const fPos = fretFanGeo.attributes.position;
  const fUv = fretFanGeo.attributes.uv;
  const fanMaxX = Math.sin(wfHalfA) * wfR1;
  const fanMinY = fanPivotY + Math.cos(wfHalfA) * wfR0;
  const fanMaxY = fanPivotY + wfR1;
  for (let i = 0; i < fPos.count; i++) {
    const u = (fPos.getX(i) + fanMaxX) / Math.max(0.001, fanMaxX * 2);
    const v = (fPos.getY(i) - fanMinY) / Math.max(0.001, fanMaxY - fanMinY);
    fUv.setXY(i, u, v);
  }
  fUv.needsUpdate = true;
  const fanFretF = new THREE.Mesh(fretFanGeo, valanceMat);
  fanFretF.position.z = chordZ + 0.014;
  const fanFretB = new THREE.Mesh(fretFanGeo, valanceMat);
  fanFretB.position.z = chordZ - 0.014;
  parts.lattice.add(fanFretF, fanFretB);

  // Curved radial ceiling rafters (扇骨轩椽) fanning smoothly underneath the curved fan roof
  const radialRafterCount = 11;
  const rInnerRib = innerR + 0.04;
  const rOuterRib = outerR + 0.42;
  const ribSpan = rOuterRib - rInnerRib;
  const rCenterRib = (rInnerRib + rOuterRib) * 0.5;
  const rafterGeo = new THREE.CylinderGeometry(0.024, 0.028, ribSpan, 6);
  rafterGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < radialRafterCount; i++) {
    const t = i / (radialRafterCount - 1);
    const ang = -arcHalf * 0.94 + t * arcHalf * 1.88;
    const rMesh = new THREE.Mesh(rafterGeo, timberMat);
    rMesh.position.set(
      Math.sin(ang) * rCenterRib,
      plinthH + colH + 0.08,
      Math.cos(ang) * rCenterRib + zOrigin,
    );
    rMesh.rotation.y = ang;
    parts.roof.add(rMesh);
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
        const z = Math.cos(ang) * r + zOrigin;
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
    spinePts.push(new THREE.Vector3(Math.sin(ang) * midR, plinthH + colH + 0.99 + lift, Math.cos(ang) * midR + zOrigin));
  }
  parts.roof.add(
    new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spinePts), 14, 0.055, 6, false), ridgeMat),
  );

  addPlaqueBoard(parts, el.plaqueText || el.label || '与谁同坐', 0, plinthH + colH - 0.18, outerR - 1.55, 1.32, 0.44, 0);
  addHangingLantern(parts.timber, 0, plinthH + colH - 0.1, (innerR + outerR) / 2 + zOrigin, 0.9);

  enableShadows(parts.root);
  return parts.root;
}

/** Half Pavilion backing a white wall (依壁半亭) */
function buildHalfPavilion(el: GardenElement): THREE.Group {
  if (el.visualVariant === 'subo_geometric') {
    return buildSuboGeometricBuilding(el, true, 3.0, 1.8, 2.4);
  }
  const parts = createStructuralContainer();
  const timberFinish = el.timberFinish ?? 'chestnut';
  const timberMat = createTimberMaterial(timberFinish);
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();
  const copeMat = createStoneMaterial(0xdfe3e4);
  const brickMat = createStoneMaterial(0x525a60);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const w = 3.0;
  const d = 1.65;
  const plinthH = 0.36;
  const colH = 2.4;

  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.44, plinthH + 0.12, d + 0.34), stoneMat);
  base.position.y = (plinthH - 0.12) / 2;
  const baseCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.54, 0.065, d + 0.42), copeMat);
  baseCap.position.y = plinthH - 0.02;
  parts.foundation.add(base, baseCap);

  // Rear backing white wall with Qing-stone plinth, end brick pilasters & pitched dark-tile coping
  const rearW = w + 0.86;
  const rearH = colH + 0.52;
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(rearW, rearH, 0.26), plasterMat);
  rearWall.position.set(0, plinthH + rearH / 2, -d / 2);
  parts.lattice.add(rearWall);

  const rearPlinth = new THREE.Mesh(new THREE.BoxGeometry(rearW + 0.06, 0.34, 0.34), stoneMat);
  rearPlinth.position.set(0, plinthH + 0.15, -d / 2);
  parts.foundation.add(rearPlinth);

  for (const sx of [-1, 1]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, rearH, 0.33), plasterMat);
    pil.position.set(sx * (rearW / 2 - 0.08), plinthH + rearH / 2, -d / 2);
    const pilCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.38), brickMat);
    pilCap.position.set(sx * (rearW / 2 - 0.08), plinthH + rearH - 0.03, -d / 2);
    parts.lattice.add(pil);
    parts.timber.add(pilCap);
  }
  const rearCoping = new THREE.Mesh(new THREE.BoxGeometry(rearW + 0.2, 0.1, 0.44), ridgeMat);
  rearCoping.position.set(0, plinthH + rearH + 0.05, -d / 2);
  parts.roof.add(rearCoping);

  for (const cx of [-w / 2 + 0.1, w / 2 - 0.1]) {
    addColumnWithPlinth(parts.foundation, parts.timber, cx, d / 2 - 0.1, plinthH, colH, 0.09, timberMat, stoneMat);
  }
  const beamY = plinthH + colH - 0.1;
  addCrescentBeam(parts.timber, 0, beamY, d / 2 - 0.1, w, 0, timberMat, 0.14, 0.1);
  addQueTiBracket(parts.timber, -w / 2 + 0.1, beamY + 0.02, d / 2 - 0.1, 0, timberMat);
  addQueTiBracket(parts.timber, w / 2 - 0.1, beamY + 0.02, d / 2 - 0.1, Math.PI, timberMat);

  const valanceMat = markWettable(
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
  addFramedGualuo(parts.timber, parts.lattice, 0, beamY - 0.22, d / 2 - 0.1, w - 0.32, 0.3, 0, timberMat, valanceMat);
  for (const sx of [-1, 1]) {
    addFramedGualuo(parts.timber, parts.lattice, sx * (w / 2 - 0.1), beamY - 0.22, 0, d - 0.24, 0.28, Math.PI / 2, timberMat, valanceMat);
  }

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

/**
 * Stone Boat / Land Boat (旱舫·石舫, e.g. 拙政园香洲, 退思园闹红一舸):
 * Multi-tier carved Qing-stone hull with waterline molding, curved stone prow parapet &
 * carved Qing-stone gunwale balustrades, front Juanpeng open canopy with Gualuo/QueTi,
 * middle flower hall, and authentic 2-story stern 澄观楼 pavilion with Pingzuo balcony & 4-sided lattice!
 */
function buildStoneBoat(el: GardenElement): THREE.Group {
  if (el.visualVariant === 'floating_boat_tuisiyuan') {
    return buildTuisiyuanFloatingBoat(el);
  }
  const parts = createStructuralContainer();
  const timberFinish = el.timberFinish ?? 'nanmu';
  const timberMat = createTimberMaterial(timberFinish);
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0xc8cfd2);
  const copeMat = createStoneMaterial(0xdce0e2);
  const darkStoneMat = createStoneMaterial(0x98a2a6);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();
  const latticePattern = el.latticePattern ?? 'begonia';

  const valanceMat = markWettable(
    new THREE.MeshStandardMaterial({
      map: getLatticeTexture(latticePattern, true),
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      color: TIMBER_HEX[timberFinish],
      roughness: 0.62,
    }),
    0.1,
  );

  // Helper: tapered classical Suzhou boat hull silhouette in XZ (drawn in Shape XY then rotated +π/2 around X)
  const makeHullShape = (inset = 0): THREE.Shape => {
    const sh = new THREE.Shape();
    const minX = -3.4 + inset;
    const midX = 1.85 - inset * 0.4;
    const tipX = 3.85 - inset * 1.1;
    const halfZ = 1.25 - inset;
    sh.moveTo(minX, -halfZ);
    sh.lineTo(midX, -halfZ);
    sh.quadraticCurveTo(3.2 - inset * 0.7, -halfZ * 0.8, tipX, 0);
    sh.quadraticCurveTo(3.2 - inset * 0.7, halfZ * 0.8, midX, halfZ);
    sh.lineTo(minX, halfZ);
    sh.closePath();
    return sh;
  };

  // --- 1. MULTI-TIER CARVED QING-STONE BOAT HULL WITH WATERLINE MOLDING ---
  const keelGeo = createSolidExtrudeGeometry(makeHullShape(0.05), 0.78, false);
  keelGeo.rotateX(Math.PI / 2);
  const keel = new THREE.Mesh(keelGeo, darkStoneMat);
  keel.position.y = 0.14;

  const waterLineGeo = createSolidExtrudeGeometry(makeHullShape(0.095), 0.1, false);
  waterLineGeo.rotateX(Math.PI / 2);
  const waterLine = new THREE.Mesh(waterLineGeo, darkStoneMat);
  waterLine.position.y = 0.22;

  const mainHullGeo = new THREE.ExtrudeGeometry(makeHullShape(0), {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 1,
  });
  mainHullGeo.rotateX(Math.PI / 2);
  const mainHull = new THREE.Mesh(mainHullGeo, stoneMat);
  mainHull.position.y = 0.54;

  // Projecting pale Qing-stone gunwale deck coping rim (船舷压顶石)
  const gunwaleGeo = new THREE.ExtrudeGeometry(makeHullShape(-0.045), {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  gunwaleGeo.rotateX(Math.PI / 2);
  const gunwale = new THREE.Mesh(gunwaleGeo, copeMat);
  gunwale.position.y = 0.58;
  parts.foundation.add(keel, waterLine, mainHull, gunwale);

  const deckY = 0.58;

  // --- 2. CURVED STONE PROW PARAPET & CARVED QING-STONE GUNWALE BALUSTRADES (船艏雕石 + 石望柱栏板) ---
  const bowPts: [number, number][] = [
    [1.75, 1.13],
    [2.48, 0.98],
    [3.15, 0.58],
    [3.64, 0],
    [3.15, -0.58],
    [2.48, -0.98],
    [1.75, -1.13],
  ];

  for (let i = 0; i < bowPts.length; i++) {
    const [bx, bz] = bowPts[i];
    const isProwTip = i === 3;
    addLotusStonePost(
      parts.foundation,
      bx,
      deckY,
      bz,
      isProwTip ? 0.56 : 0.48,
      isProwTip ? 0.145 : 0.115,
      stoneMat,
      copeMat,
    );

    if (i < bowPts.length - 1) {
      const [nx, nz] = bowPts[i + 1];
      const segLen = Math.hypot(nx - bx, nz - bz);
      const ang = Math.atan2(nx - bx, nz - bz);
      const segGroup = new THREE.Group();
      segGroup.position.set((bx + nx) / 2, deckY, (bz + nz) / 2);
      segGroup.rotation.y = ang;

      // Stone bottom plinth curb (地栿), carved stone balustrade panel (栏板) with relief frame, & top stone handrail (寻杖)
      const difu = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.095, segLen), copeMat);
      difu.position.y = 0.048;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.34, segLen - 0.06), stoneMat);
      panel.position.y = 0.25;
      const relief = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.16, Math.max(0.14, segLen - 0.24)), copeMat);
      relief.position.y = 0.25;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.072, segLen + 0.02), copeMat);
      topRail.position.y = 0.45;
      segGroup.add(difu, panel, relief, topRail);
      parts.foundation.add(segGroup);
    }
  }

  // --- 3. 1ST-STORY COLUMNS, FRONT OPEN CANOPY (卷棚敞亭) & MIDDLE FLOWER HALL (中花厅) ---
  const h1 = 2.28;
  const beam1Y = deckY + h1 - 0.09;
  const cabinColsX = [-2.9, -1.35, 0.2, 1.75];
  for (const cx of cabinColsX) {
    for (const cz of [-1.05, 1.05]) {
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, deckY, h1, 0.08, timberMat, stoneMat);
    }
    addCrescentBeam(parts.timber, cx, beam1Y - 0.08, 0, 2.08, Math.PI / 2, timberMat, 0.11, 0.09);
  }
  // Longitudinal 1st-story eave beams
  for (const cz of [-1.05, 1.05]) {
    const longBeam = new THREE.Mesh(new THREE.BoxGeometry(4.82, 0.14, 0.12), timberMat);
    longBeam.position.set(-0.575, beam1Y, cz);
    parts.timber.add(longBeam);
  }

  // Framed 3D Gualuo + QueTi spandrels under the front Juanpeng open canopy (port, starboard, and prow-facing front!)
  for (const cz of [-1.05, 1.05]) {
    addQueTiBracket(parts.timber, 0.2, beam1Y - 0.04, cz, 0, timberMat, 0.72);
    addQueTiBracket(parts.timber, 1.75, beam1Y - 0.04, cz, Math.PI, timberMat, 0.72);
    addFramedGualuo(parts.timber, parts.lattice, 0.975, beam1Y - 0.22, cz, 1.4, 0.3, 0, timberMat, valanceMat);
  }
  addQueTiBracket(parts.timber, 1.75, beam1Y - 0.04, -1.05, -Math.PI / 2, timberMat, 0.72);
  addQueTiBracket(parts.timber, 1.75, beam1Y - 0.04, 1.05, Math.PI / 2, timberMat, 0.72);
  addFramedGualuo(parts.timber, parts.lattice, 1.75, beam1Y - 0.22, 0, 1.94, 0.32, Math.PI / 2, timberMat, valanceMat);

  addMeirenkaoSegment(parts.timber, 0.2, 1.05, 1.75, 1.05, deckY, timberMat);
  addMeirenkaoSegment(parts.timber, 1.75, -1.05, 0.2, -1.05, deckY, timberMat);

  // Middle flower hall & 1st-floor stern see-through lattice doors
  addLatticePanel(parts.lattice, 1.45, h1 - 0.2, -0.58, deckY + h1 / 2 - 0.02, 1.02, 0, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, 1.45, h1 - 0.2, -0.58, deckY + h1 / 2 - 0.02, -1.02, Math.PI, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, 1.45, h1 - 0.2, -2.12, deckY + h1 / 2 - 0.02, 1.02, 0, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, 1.45, h1 - 0.2, -2.12, deckY + h1 / 2 - 0.02, -1.02, Math.PI, latticePattern, timberMat, timberFinish, { seeThrough: true });

  // Carved stern 1st-floor rear wall with real recessed lattice viewing window (船尾花窗)
  addPlasterWallWithCarvedWindow(
    parts,
    2.06,
    h1 - 0.14,
    0.16,
    -2.92,
    deckY + h1 / 2 - 0.02,
    0,
    -Math.PI / 2,
    1.16,
    1.12,
    latticePattern,
    plasterMat,
    timberMat,
    stoneMat,
    timberFinish,
    true,
  );

  // Front & middle curved Juanpeng canopy roof (卷棚前轩顶)
  const frontRoofWrap = new THREE.Group();
  frontRoofWrap.position.set(0.36, 0, 0);
  buildCurvedRectRoof(frontRoofWrap, 3.85, 2.86, 0.86, deckY + h1 - 0.04, 'juanpeng', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
  parts.roof.add(frontRoofWrap);

  // --- 4. AUTHENTIC 2-STORY STERN 澄观楼 PAVILION (平座挑台 + 栏杆 + 四面格扇 + 歇山顶) ---
  const sternCX = -2.12;
  const sternLowerEave = new THREE.Group();
  sternLowerEave.position.set(sternCX, 0, 0);
  buildCurvedRectRoof(sternLowerEave, 2.52, 3.04, 0.54, deckY + h1 - 0.06, 'xieshan', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
  parts.roof.add(sternLowerEave);

  const f2Y = deckY + h1 + 0.24;
  const f2W = 1.56;
  const f2D = 1.94;
  const f2H = 1.88;
  const f2BeamY = f2Y + f2H - 0.08;

  // Projecting stern 2nd-floor Pingzuo balcony deck + cantilevered Niutui corbel brackets
  const balW = f2W + 0.62;
  const balD = f2D + 0.62;
  const sternDeck = new THREE.Mesh(new THREE.BoxGeometry(balW, 0.13, balD), timberMat);
  sternDeck.position.set(sternCX, f2Y, 0);
  const sternDeckRim = new THREE.Mesh(new THREE.BoxGeometry(balW + 0.07, 0.07, balD + 0.07), timberMat);
  sternDeckRim.position.set(sternCX, f2Y + 0.055, 0);
  parts.timber.add(sternDeck, sternDeckRim);

  for (const dx of [-f2W * 0.44, f2W * 0.44]) {
    for (const sz of [-1, 1]) {
      addCantileverCorbel(parts.timber, sternCX + dx, f2Y - 0.05, sz * (f2D / 2), sz > 0 ? 0 : Math.PI, timberMat, 0.78);
    }
  }
  for (const dz of [-f2D * 0.36, f2D * 0.36]) {
    for (const sx of [-1, 1]) {
      addCantileverCorbel(parts.timber, sternCX + sx * (f2W / 2), f2Y - 0.05, dz, sx > 0 ? Math.PI / 2 : -Math.PI / 2, timberMat, 0.78);
    }
  }

  // Complete 2nd-floor carved wooden balustrade wrapping 澄观楼 balcony
  const bxMin = sternCX - balW / 2 + 0.05;
  const bxMax = sternCX + balW / 2 - 0.05;
  const bzHalf = balD / 2 - 0.05;
  const bBaseY = f2Y + 0.065;
  const bRailH = 0.58;
  addCarvedBalustradeRun(parts.timber, parts.lattice, bxMin, bzHalf, bxMax, bzHalf, bBaseY, bRailH, timberMat, valanceMat, true, true);
  addCarvedBalustradeRun(parts.timber, parts.lattice, bxMax, -bzHalf, bxMin, -bzHalf, bBaseY, bRailH, timberMat, valanceMat, true, true);
  addCarvedBalustradeRun(parts.timber, parts.lattice, bxMin, -bzHalf, bxMin, bzHalf, bBaseY, bRailH, timberMat, valanceMat, false, false);
  addCarvedBalustradeRun(parts.timber, parts.lattice, bxMax, bzHalf, bxMax, -bzHalf, bBaseY, bRailH, timberMat, valanceMat, false, false);

  // 2nd-floor stern timber columns seated directly on the wooden 澄观楼 balcony deck
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addUpperTimberColumn(
        parts.timber,
        sternCX + sx * (f2W / 2),
        sz * (f2D / 2),
        f2Y + 0.06,
        f2H - 0.06,
        0.074,
        timberMat,
      );
      addDougongBracket(
        parts.timber,
        sternCX + sx * (f2W / 2),
        f2BeamY + 0.01,
        sz * (f2D / 2),
        sz > 0 ? 0 : Math.PI,
        timberMat,
        0.72,
      );
    }
  }
  const stBeamF = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.16, 0.13, 0.12), timberMat);
  stBeamF.position.set(sternCX, f2BeamY, f2D / 2);
  const stBeamB = stBeamF.clone();
  stBeamB.position.z = -f2D / 2;
  const stBeamL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, f2D + 0.16), timberMat);
  stBeamL.position.set(sternCX - f2W / 2, f2BeamY, 0);
  const stBeamR = stBeamL.clone();
  stBeamR.position.x = sternCX + f2W / 2;
  parts.timber.add(stBeamF, stBeamB, stBeamL, stBeamR);

  for (const sz of [-1, 1]) {
    addFramedGualuo(parts.timber, parts.lattice, sternCX, f2BeamY - 0.19, sz * (f2D / 2), f2W - 0.16, 0.24, 0, timberMat, valanceMat);
  }
  for (const sx of [-1, 1]) {
    addFramedGualuo(parts.timber, parts.lattice, sternCX + sx * (f2W / 2), f2BeamY - 0.19, 0, f2D - 0.16, 0.24, Math.PI / 2, timberMat, valanceMat);
  }

  // 4-sided see-through lattice windows enclosing 澄观楼 upper story
  addLatticePanel(parts.lattice, f2W - 0.14, f2H - 0.2, sternCX, f2Y + f2H / 2 + 0.02, f2D / 2 - 0.03, 0, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, f2W - 0.14, f2H - 0.2, sternCX, f2Y + f2H / 2 + 0.02, -f2D / 2 + 0.03, Math.PI, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, f2D - 0.14, f2H - 0.2, sternCX + f2W / 2 - 0.03, f2Y + f2H / 2 + 0.02, 0, Math.PI / 2, latticePattern, timberMat, timberFinish, { seeThrough: true });
  addLatticePanel(parts.lattice, f2D - 0.14, f2H - 0.2, sternCX - f2W / 2 + 0.03, f2Y + f2H / 2 + 0.02, 0, -Math.PI / 2, latticePattern, timberMat, timberFinish, { seeThrough: true });

  // Upper soaring Xieshan roof crowning 澄观楼 (with carved 山花博风 + 悬鱼)
  const sternRoofWrap = new THREE.Group();
  sternRoofWrap.position.set(sternCX, 0, 0);
  buildCurvedRectRoof(sternRoofWrap, 2.58, 2.98, 1.14, f2Y + f2H - 0.04, 'xieshan', plasterMat, timberMat, tileMat, ridgeMat, snowMat);
  parts.roof.add(sternRoofWrap);

  addPlaqueBoard(parts, el.plaqueText || el.label || '香洲', 1.84, deckY + h1 - 0.22, 0, 1.25, 0.42, Math.PI / 2);
  addHangingLantern(parts.timber, 2.15, deckY + h1 - 0.14, 0, 0.86);
  addHangingLantern(parts.timber, sternCX + f2W / 2 + 0.22, f2BeamY - 0.04, f2D / 2 + 0.2, 0.72);
  addHangingLantern(parts.timber, sternCX + f2W / 2 + 0.22, f2BeamY - 0.04, -(f2D / 2 + 0.2), 0.72);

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
    const geo = createSolidExtrudeGeometry(sh, depthZ, true);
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

      // Delicate arched carved wooden 挂落 filigree under eave beam (clear center-bay front directly behind plaque!)
      const skipForPlaque = Boolean(el.plaqueText && i === 1 && side === 1);
      if (!skipForPlaque) {
        const guaGeo = buildArchedFretStripGeo(x0, x1, colH - 0.44, colH - 0.12, zSide, Math.max(1.5, bayLen * 0.9), 6);
        parts.lattice.add(new THREE.Mesh(guaGeo, hangingLatticeMat));
      }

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
    const segX = 16;
    const segZ = 8;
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
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const ex = -roofW / 2 + t * roofW;
      const clampedX = Math.max(-halfSpan, Math.min(halfSpan, ex));
      const nx = Math.min(1, Math.abs(ex) / (roofW / 2));
      const ey = archY(clampedX) + colH - 0.02 + 0.11 * roofH + Math.pow(nx, 3.0) * 0.2 * roofH;
      eavePts.push(new THREE.Vector3(ex, ey, side * eaveZ));
    }
    const dripTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(eavePts), 14, 0.046, 4, false),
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

  // --- 6. REFINED SMALLER PLAQUE MOUNTED CLEANLY ON FRONT CENTRAL EAVE BEAM (ZERO 挂落 COLLISION!) ---
  if (el.plaqueText) {
    addPlaqueBoard(
      parts,
      el.plaqueText,
      0,
      archY(0) + colH - 0.25,
      halfW + 0.11,
      1.25,
      0.4,
      0,
      { scaleFactor: 0.68, tiltX: 0.18 },
    );
  }

  enableShadows(parts.root);
  return parts.root;
}

/** Corridors: straight, corner, and water corridor (小飞虹水廊), plus Suzhou Museum geometric variant */
function buildCorridor(el: GardenElement, variant: 'straight' | 'corner' | 'water'): THREE.Group {
  if (el.visualVariant === 'wisteria_arbor') {
    return buildWisteriaArbor(el);
  }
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
  const plinthH = variant === 'water' ? 0.65 : 0.26;
  const copeMat = isSubo ? stoneMat : createStoneMaterial(0xdce0e2);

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

  const railFretMat = isSubo
    ? null
    : markWettable(
        new THREE.MeshStandardMaterial({
          map: getLatticeTexture('swastika', true),
          transparent: true,
          alphaTest: 0.32,
          side: THREE.DoubleSide,
          color: TIMBER_HEX[timberFinish],
          roughness: 0.62,
        }),
        0.1,
      );

  const buildStraightRun = (
    len: number,
    offsetX: number,
    offsetZ: number,
    rotY: number,
    runOpts?: { benchSide?: 'pos' | 'neg' | 'both'; cornerOuterTrim?: boolean },
  ) => {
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
      // Grounded Qing-stone terrace floor (extends -0.14 below grade to prevent floating light leaks)
      const floorH = plinthH + 0.14;
      const floor = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, floorH, width + 0.28), stoneMat);
      floor.position.y = plinthH - floorH / 2;
      sub.foundation.add(floor);

      if (!isSubo) {
        // Carved pale Qing-stone terrace coping rim (台明压顶石) + side curb strips
        const coping = new THREE.Mesh(
          new THREE.BoxGeometry(len + 0.12, 0.06, width + 0.38),
          copeMat,
        );
        coping.position.y = plinthH - 0.025;
        sub.foundation.add(coping);
        for (const sz of [-1, 1]) {
          const curb = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.065, 0.085), copeMat);
          curb.position.set(0, plinthH + 0.032, sz * (width / 2 + 0.12));
          sub.foundation.add(curb);
        }
      }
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
      addCrescentBeam(sub.timber, cx, plinthH + colH - 0.1, 0, width, Math.PI / 2, timberMat, 0.11, isSubo ? 0.01 : 0.085);
    }

    for (const cz of [-width / 2, width / 2]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.13, 0.12), timberMat);
      beam.position.set(0, plinthH + colH - 0.07, cz);
      sub.timber.add(beam);
    }

    if (!isSubo) {
      const beamY = plinthH + colH - 0.09;
      // QueTi corner spandrels (雀替) + 3D timber-framed hanging-lattice Gualuo (挂落) under every bay
      for (let i = 0; i < colXs.length - 1; i++) {
        const x0 = colXs[i] + 0.07;
        const x1 = colXs[i + 1] - 0.07;
        const bayMid = (x0 + x1) * 0.5;
        const bayLen = x1 - x0;
        for (const cz of [-width / 2, width / 2]) {
          addQueTiBracket(sub.timber, colXs[i], beamY, cz, 0, timberMat, 0.68);
          addQueTiBracket(sub.timber, colXs[i + 1], beamY, cz, Math.PI, timberMat, 0.68);
          if (valMat) {
            addFramedGualuo(
              sub.timber,
              sub.lattice,
              bayMid,
              beamY - 0.21,
              cz,
              bayLen,
              0.32,
              0,
              timberMat,
              valMat,
            );
          }
        }
      }

      // Rich S-curved Meirenkao balustrades with vertical baluster stiles + carved fretwork backing
      const addEnrichedMeirenkao = (xA: number, zA: number, xB: number, zB: number, zSign: number) => {
        addMeirenkaoSegment(sub.timber, xA, zA, xB, zB, plinthH, timberMat);
        const segLen = Math.hypot(xB - xA, zB - zA);
        if (railFretMat && segLen > 0.5) {
          const midX = (xA + xB) * 0.5;
          const midZ = (zA + zB) * 0.5;
          const fret = new THREE.Mesh(new THREE.PlaneGeometry(segLen - 0.14, 0.34), railFretMat);
          fret.position.set(midX, plinthH + 0.22, midZ + zSign * 0.04);
          sub.lattice.add(fret);
          const stileCount = Math.max(2, Math.round(segLen / 0.45));
          for (let s = 1; s < stileCount; s++) {
            const sx = Math.min(xA, xB) + (s / stileCount) * segLen;
            const stile = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.38, 0.034), timberMat);
            stile.position.set(sx, plinthH + 0.22, midZ + zSign * 0.04);
            sub.timber.add(stile);
          }
        }
      };

      const benchSide = runOpts?.benchSide ?? (variant === 'water' ? 'both' : 'pos');
      if (benchSide === 'both' || benchSide === 'pos') {
        addEnrichedMeirenkao(-len / 2 + 0.2, width / 2, len / 2 - 0.2, width / 2, 1);
      }
      if (benchSide === 'both' || benchSide === 'neg') {
        addEnrichedMeirenkao(len / 2 - 0.2, -width / 2, -len / 2 + 0.2, -width / 2, -1);
      }

      // Hanging palace lanterns centered cleanly inside corridor bays (avoiding center crescent beam)
      if (!runOpts?.cornerOuterTrim) {
        addHangingLantern(sub.timber, -len * 0.24, beamY - 0.04, 0, 0.78);
        addHangingLantern(sub.timber, len * 0.24, beamY - 0.04, 0, 0.78);
      } else {
        addHangingLantern(sub.timber, len * 0.22, beamY - 0.04, 0, 0.76);
      }

      // Crisp end gable verge tie-fascia (博风封檐梁) at corridor portal ends
      for (const sx of [-1, 1]) {
        const endFascia = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, width + 0.36), timberMat);
        endFascia.position.set(sx * (len / 2 - 0.04), plinthH + colH - 0.05, 0);
        sub.timber.add(endFascia);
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
    // Keep outer L edges lined with Meirenkao so the interior corner walkway stays 100% open!
    buildStraightRun(3.6, 1.05, 0, 0, { benchSide: 'neg', cornerOuterTrim: true });
    buildStraightRun(3.6, 0, 1.05, Math.PI / 2, { benchSide: 'neg', cornerOuterTrim: true });
    if (!isSubo) {
      addHangingLantern(parts.timber, 0, plinthH + colH - 0.14, 0, 0.82);
    }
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
    const copeMat = createStoneMaterial(0xdbe0e2);
    const darkStoneMat = createStoneMaterial(0xa4adaf);

    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const rawLen = Math.hypot(x2 - x1, z2 - z1);
      const len = rawLen + 0.42;
      const ang = Math.atan2(x2 - x1, z2 - z1);

      const segGroup = new THREE.Group();
      segGroup.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
      segGroup.rotation.y = ang;

      // Main Qing-stone bridge deck slab + lower stone bearer stringer
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.14, len), stoneMat);
      slab.position.y = deckY;
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.12, len - 0.16), darkStoneMat);
      stringer.position.y = deckY - 0.11;
      segGroup.add(slab, stringer);

      // Stepped pale Qing-stone coping curbs (压边石) running along both bridge edges
      for (const sx of [-0.52, 0.52]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, len + 0.04), copeMat);
        curb.position.set(sx, deckY + 0.085, 0);
        const outerLip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, len + 0.04), copeMat);
        outerLip.position.set(sx + Math.sign(sx) * 0.055, deckY + 0.055, 0);
        segGroup.add(curb, outerLip);
      }

      // Subtle transverse Qing-stone slab seam reliefs (石板接缝)
      const seamCount = 4;
      for (let s = 1; s < seamCount; s++) {
        const sz = -len / 2 + (s / seamCount) * len;
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.018, 0.026), darkStoneMat);
        seam.position.set(0, deckY + 0.072, sz);
        segGroup.add(seam);
      }
      parts.foundation.add(segGroup);
    }

    // Paired stone piers + transverse stone lintel caps + carved lotus-capped corner posts at all 4 bends
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      // Compute tangent direction at vertex for crisp perpendicular pier/post placement
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const tx = next[0] - prev[0];
      const tz = next[1] - prev[1];
      const tLen = Math.max(0.001, Math.hypot(tx, tz));
      const nx = -tz / tLen;
      const nz = tx / tLen;
      const vertAng = Math.atan2(tx, tz);

      // Paired water piers + transverse lintel cap
      for (const side of [-1, 1]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.96, 0.24), darkStoneMat);
        pier.position.set(px + nx * side * 0.36, deckY - 0.54, pz + nz * side * 0.36);
        pier.rotation.y = vertAng;
        parts.foundation.add(pier);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.28), stoneMat);
      lintel.position.set(px, deckY - 0.12, pz);
      lintel.rotation.y = vertAng;
      parts.foundation.add(lintel);

      // Carved lotus-capped Qing-stone corner posts (莲花望柱) flanking both deck edges
      for (const side of [-1, 1]) {
        addLotusStonePost(
          parts.timber,
          px + nx * side * 0.5,
          deckY + 0.07,
          pz + nz * side * 0.5,
          0.38,
          0.13,
          stoneMat,
          copeMat,
          vertAng,
        );
      }
    }
  } else if (variant === 'arch') {
    // Authentic 香山帮单孔石拱桥 (True Semicircular/Segmental Qing-Stone Masonry Arch Bridge)
    const span = 5.8;
    const half = span / 2;
    const width = 1.62;
    const halfW = width / 2;
    const copeMat = createStoneMaterial(0xdadfe0);
    const darkStoneMat = createStoneMaterial(0xa5aeb1);

    // Mathematically guaranteed non-intersecting smooth circular arch intrados:
    // Center (0, -0.78), Radius R = 1.98 -> Crown at (0, +1.20), Springings at (±1.828, -0.02)
    const archCenterY = -0.78;
    const archR = 1.98;
    const springY = -0.02;
    const thetaRight = Math.asin((springY - archCenterY) / archR);
    const thetaLeft = Math.PI - thetaRight;
    const xSpring = archR * Math.cos(thetaRight);
    const abutBotY = -0.72;

    // Smooth parabolic upper bridge deck: y = 0.24 at x = ±2.9 -> y = 1.62 at x = 0
    // Crown thickness = 1.62 - 1.20 = 0.42m everywhere across the arch (ZERO self-intersection!)
    const deckY = (x: number): number => {
      const nx = x / half;
      return 1.62 - 1.38 * nx * nx;
    };

    // Helper: curved stone ribbon extruded along Z following deckY(x)
    const buildBridgeArcStrip = (
      x0: number,
      x1: number,
      yOffBot: number,
      yOffTop: number,
      depthZ: number,
      segs = 14,
    ): THREE.BufferGeometry => {
      const sh = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const x = x0 + (i / segs) * (x1 - x0);
        const y = deckY(x) + yOffBot;
        if (i === 0) sh.moveTo(x, y);
        else sh.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const x = x0 + (i / segs) * (x1 - x0);
        sh.lineTo(x, deckY(x) + yOffTop);
      }
      sh.closePath();
      const geo = createSolidExtrudeGeometry(sh, depthZ, true);
      geo.computeVertexNormals();
      return geo;
    };

    // 1. Main Qing-stone spandrel arch masonry body (explicitly sampled top parabola + 18-pt circular intrados)
    const bridgeShape = new THREE.Shape();
    bridgeShape.moveTo(-half, abutBotY);
    bridgeShape.lineTo(-half, deckY(-half));
    const topSteps = 16;
    for (let i = 1; i <= topSteps; i++) {
      const x = -half + (i / topSteps) * span;
      bridgeShape.lineTo(x, deckY(x));
    }
    bridgeShape.lineTo(half, abutBotY);
    bridgeShape.lineTo(xSpring, abutBotY);
    bridgeShape.lineTo(xSpring, springY);
    const archSteps = 18;
    for (let i = 1; i <= archSteps; i++) {
      const theta = thetaRight + (i / archSteps) * (thetaLeft - thetaRight);
      bridgeShape.lineTo(archR * Math.cos(theta), archCenterY + archR * Math.sin(theta));
    }
    bridgeShape.lineTo(-xSpring, abutBotY);
    bridgeShape.closePath();

    const archGeo = new THREE.ExtrudeGeometry(bridgeShape, {
      depth: width,
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      bevelSegments: 1,
    });
    archGeo.translate(0, 0, -halfW);
    archGeo.computeVertexNormals();
    parts.foundation.add(new THREE.Mesh(archGeo, stoneMat));

    // 2. 15 Radial Wedge-Cut Qing-Stone Arch Ring Voussoirs (拱券石) + Proud Central Keystone (龙门石)
    const voussoirCount = 15;
    const dTheta = (thetaLeft - thetaRight) / voussoirCount;
    for (let i = 0; i < voussoirCount; i++) {
      const isKeystone = i === Math.floor(voussoirCount / 2);
      const gap = 0.007;
      const a0 = thetaRight + i * dTheta + (i === 0 ? 0 : gap);
      const a1 = thetaRight + (i + 1) * dTheta - (i === voussoirCount - 1 ? 0 : gap);
      const rIn = archR - 0.015;
      const rOut = archR + (isKeystone ? 0.285 : 0.22);

      const vShape = new THREE.Shape();
      const subArc = 1;
      for (let s = 0; s <= subArc; s++) {
        const a = a0 + (s / subArc) * (a1 - a0);
        const vx = rIn * Math.cos(a);
        const vy = archCenterY + rIn * Math.sin(a);
        if (s === 0) vShape.moveTo(vx, vy);
        else vShape.lineTo(vx, vy);
      }
      for (let s = subArc; s >= 0; s--) {
        const a = a0 + (s / subArc) * (a1 - a0);
        vShape.lineTo(rOut * Math.cos(a), archCenterY + rOut * Math.sin(a));
      }
      vShape.closePath();

      const vzDepth = width + (isKeystone ? 0.145 : 0.088);
      const vGeo = new THREE.ExtrudeGeometry(vShape, {
        depth: vzDepth,
        bevelEnabled: true,
        bevelSize: 0.008,
        bevelThickness: 0.008,
        bevelSegments: 1,
      });
      vGeo.translate(0, 0, -vzDepth / 2);
      parts.foundation.add(new THREE.Mesh(vGeo, isKeystone ? copeMat : i % 2 === 0 ? copeMat : stoneMat));
    }

    // 3. Curved Stone Spandrel String-Course Coping (桥面压顶石线脚) on BOTH vertical faces
    const stringCourseGeo = buildBridgeArcStrip(-half - 0.03, half + 0.03, -0.11, 0.03, 0.085, 14);
    const underBeadGeo = buildBridgeArcStrip(-half - 0.02, half + 0.02, -0.145, -0.105, 0.055, 14);
    for (const side of [-1, 1]) {
      const sc = new THREE.Mesh(stringCourseGeo, copeMat);
      sc.position.z = side * (halfW + 0.025);
      const ub = new THREE.Mesh(underBeadGeo, darkStoneMat);
      ub.position.z = side * (halfW + 0.015);
      parts.foundation.add(sc, ub);
    }

    // 4. Real Stepped Qing-Stone Treads (7 Crisp Steps per Side + Flat Crown Stone Slab at Apex)
    const treadW = width - 0.28;
    const crownHalf = 0.46;
    const crownSlab = new THREE.Mesh(
      new THREE.BoxGeometry(crownHalf * 2, 0.14, treadW),
      copeMat,
    );
    crownSlab.position.set(0, deckY(0) - 0.025, 0);
    const crownTop = new THREE.Mesh(
      new THREE.BoxGeometry(crownHalf * 2 + 0.04, 0.036, treadW + 0.03),
      copeMat,
    );
    crownTop.position.set(0, deckY(0) + 0.048, 0);
    parts.foundation.add(crownSlab, crownTop);

    const stepsPerSide = 7;
    const stepSpan = half - 0.04 - crownHalf;
    const stepRun = stepSpan / stepsPerSide;
    for (const dir of [-1, 1]) {
      for (let s = 1; s <= stepsPerSide; s++) {
        const xInner = crownHalf + (s - 1) * stepRun;
        const xOuter = crownHalf + s * stepRun;
        const xMid = dir * ((xInner + xOuter) * 0.5);
        const yTop = deckY(xInner) + 0.022;
        const yBot = deckY(xOuter) - 0.14;
        const riserH = Math.max(0.14, yTop - yBot);

        const riser = new THREE.Mesh(
          new THREE.BoxGeometry(stepRun + 0.03, riserH, treadW),
          stoneMat,
        );
        riser.position.set(xMid, yBot + riserH * 0.5, 0);

        const nosing = new THREE.Mesh(
          new THREE.BoxGeometry(stepRun + 0.045, 0.038, treadW + 0.025),
          copeMat,
        );
        nosing.position.set(xMid, yTop + 0.012, 0);
        parts.foundation.add(riser, nosing);
      }
    }

    // 5. Full Carved Qing-Stone Balustrades (地栿 + 栏板浮雕 + 7望柱 + 莲花望柱头 + 弧形寻杖)
    const railZ = halfW - 0.085;
    const pillarCount = 7;
    const pillarXs: number[] = [];
    for (let p = 0; p < pillarCount; p++) {
      pillarXs.push(-2.72 + (p / (pillarCount - 1)) * 5.44);
    }

    const difuGeo = buildBridgeArcStrip(-half + 0.05, half - 0.05, -0.02, 0.13, 0.135, 14);
    const xunzhangBodyGeo = buildBridgeArcStrip(-2.78, 2.78, 0.56, 0.645, 0.112, 14);
    const xunzhangCapGeo = buildBridgeArcStrip(-2.8, 2.8, 0.64, 0.688, 0.138, 14);

    for (const side of [-1, 1]) {
      const zPos = side * railZ;

      const difu = new THREE.Mesh(difuGeo, copeMat);
      difu.position.z = zPos;
      const xunBody = new THREE.Mesh(xunzhangBodyGeo, stoneMat);
      xunBody.position.z = zPos;
      const xunCap = new THREE.Mesh(xunzhangCapGeo, copeMat);
      xunCap.position.z = zPos;
      parts.timber.add(difu, xunBody, xunCap);

      // 7 Carved Square Stone Pillars with Sculpted Multi-Tier Lotus-Bud Finials (望柱 + 莲花头)
      for (const px of pillarXs) {
        addLotusStonePost(
          parts.timber,
          px,
          deckY(px) + 0.04,
          zPos,
          0.66,
          0.136,
          stoneMat,
          copeMat,
        );
      }

      // 6 Curved Carved Stone Balustrade Panels (栏板) with Recessed Decorative Relief Frames
      for (let b = 0; b < pillarXs.length - 1; b++) {
        const bx0 = pillarXs[b] + 0.068;
        const bx1 = pillarXs[b + 1] - 0.068;
        const panelGeo = buildBridgeArcStrip(bx0, bx1, 0.125, 0.56, 0.072, 4);
        const panel = new THREE.Mesh(panelGeo, stoneMat);
        panel.position.z = zPos;
        parts.timber.add(panel);

        // Recessed decorative rectangular/begonia relief frame molding (栏板花框线脚)
        const rimTopGeo = buildBridgeArcStrip(bx0 + 0.05, bx1 - 0.05, 0.455, 0.495, 0.098, 3);
        const rimBotGeo = buildBridgeArcStrip(bx0 + 0.05, bx1 - 0.05, 0.185, 0.225, 0.098, 3);
        const rimTop = new THREE.Mesh(rimTopGeo, copeMat);
        rimTop.position.z = zPos;
        const rimBot = new THREE.Mesh(rimBotGeo, copeMat);
        rimBot.position.z = zPos;
        parts.timber.add(rimTop, rimBot);

        // Vertical relief frame stiles + central octagonal begonia relief medallion (海棠浮雕心)
        for (const sx of [bx0 + 0.065, bx1 - 0.065]) {
          const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.31, 0.098), copeMat);
          vBar.position.set(sx, deckY(sx) + 0.34, zPos);
          parts.timber.add(vBar);
        }
        const midX = (bx0 + bx1) * 0.5;
        const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.1, 8), copeMat);
        medallion.rotation.x = Math.PI / 2;
        medallion.position.set(midX, deckY(midX) + 0.34, zPos);
        parts.timber.add(medallion);
      }
    }

    // 6. Flared Qing-Stone Wing-Wall Abutments & Drum End Stones (八字桥台 + 抱鼓石) at Both Ends
    for (const endDir of [-1, 1]) {
      for (const side of [-1, 1]) {
        const wing = new THREE.Group();
        wing.position.set(endDir * (half - 0.02), 0, side * (halfW - 0.06));
        wing.rotation.y = -endDir * side * 0.42;

        const wLen = 0.68;
        const wTopY = deckY(half) + 0.36;
        const wH = wTopY - abutBotY;
        const wingWall = new THREE.Mesh(new THREE.BoxGeometry(wLen, wH, 0.19), stoneMat);
        wingWall.position.set(endDir * (wLen * 0.5), abutBotY + wH * 0.5, 0);

        const wingCap = new THREE.Mesh(new THREE.BoxGeometry(wLen + 0.08, 0.085, 0.25), copeMat);
        wingCap.position.set(endDir * (wLen * 0.5), wTopY + 0.02, 0);
        wingCap.rotation.z = -endDir * 0.2;

        // Carved terminal drum stone (抱鼓石) anchoring wing-wall into the shore
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.17, 8), copeMat);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(endDir * (wLen + 0.04), deckY(half) + 0.22, 0);
        const drumBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.22), darkStoneMat);
        drumBase.position.set(endDir * (wLen + 0.04), deckY(half) - 0.04, 0);

        wing.add(wingWall, wingCap, drum, drumBase);
        parts.foundation.add(wing);
      }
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
  if (el.visualVariant === 'stone_paifang') {
    return buildStonePaifang(el);
  }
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

  const gatePlaqueText = ((el.plaqueText ?? '').trim() || (el.label ?? '').trim());
  const hasGatePlaque =
    !isSubo && (variant === 'moon' || variant === 'begonia') && gatePlaqueText.length >= 1;

  const w = 4.6;
  const h = isSuboCanvasWall
    ? 3.55
    : variant === 'wall'
      ? isSubo
        ? 2.8
        : 2.55
      : variant === 'moon'
        ? hasGatePlaque
          ? 3.28
          : 2.95
        : variant === 'begonia'
          ? hasGatePlaque
            ? 3.38
            : 3.05
          : 2.95;
  const thick = 0.32;
  const plinthH = isSubo ? 0.16 : 0.34;
  const copeStoneMat = isSubo ? stoneMat : createStoneMaterial(0xb4bcc0);
  const brickMat = isSubo ? createSuboTrimMaterial() : createStoneMaterial(0x525a60);

  const cloudHeightAt = (x: number) =>
    isCloud ? h + Math.sin((x / w) * Math.PI * 2 + el.x * 0.4) * 0.34 : h;

  // Substantial carved Qing-stone base plinth (青石勒脚, h=0.34m + beveled cap) or gate threshold (石门槛)
  if (variant === 'wall' || variant === 'lattice') {
    const baseDepth = isSubo ? thick + 0.05 : thick + 0.08;
    const sinkH = isSubo ? 0 : 0.14;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(w + (isSubo ? 0 : 0.04), plinthH + sinkH, baseDepth),
      stoneMat,
    );
    base.position.y = (plinthH - sinkH) / 2;
    parts.foundation.add(base);

    if (!isSubo) {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.06, 0.058, thick + 0.12),
        copeStoneMat,
      );
      cap.position.y = plinthH - 0.015;
      parts.foundation.add(cap);
    }
  } else {
    // Carved Qing-stone threshold step (青石门槛) + stepped front/rear stone entry treads
    const thresh = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.24, thick + 0.22),
      stoneMat,
    );
    thresh.position.y = 0.02;
    parts.foundation.add(thresh);

    if (!isSubo) {
      const entrySlab = new THREE.Mesh(
        new THREE.BoxGeometry(2.48, 0.12, thick + 0.62),
        copeStoneMat,
      );
      entrySlab.position.y = 0.0;
      parts.foundation.add(entrySlab);

      // Flanking Qing-stone base plinths (青石勒脚) with beveled caps on left/right piers
      const pierStart = 1.1;
      const pierLen = w / 2 - pierStart + 0.02;
      for (const sx of [-1, 1]) {
        const px = sx * (pierStart + pierLen / 2);
        const pierBase = new THREE.Mesh(
          new THREE.BoxGeometry(pierLen, plinthH + 0.14, thick + 0.08),
          stoneMat,
        );
        pierBase.position.set(px, (plinthH - 0.14) / 2, 0);
        const pierCap = new THREE.Mesh(
          new THREE.BoxGeometry(pierLen + 0.02, 0.055, thick + 0.12),
          copeStoneMat,
        );
        pierCap.position.set(px, plinthH - 0.015, 0);
        parts.foundation.add(pierBase, pierCap);
      }
    }
  }

  // Rhythmic Suzhou brick pilasters (壁柱 / 墙垛) with stone plinth collar & stepped brick neck moldings
  if (!isSubo) {
    const pilasterXs =
      variant === 'wall' ? [-w / 2 + 0.12, 0, w / 2 - 0.12] : [-w / 2 + 0.12, w / 2 - 0.12];
    for (const px of pilasterXs) {
      const topY = cloudHeightAt(px);
      const shaftH = Math.max(0.8, topY - plinthH);
      const shaft = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, shaftH, thick + 0.075),
        plasterMat,
      );
      shaft.position.set(px, plinthH + shaftH / 2, 0);
      parts.lattice.add(shaft);

      const pilBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, plinthH + 0.14, thick + 0.135),
        copeStoneMat,
      );
      pilBase.position.set(px, (plinthH - 0.14) / 2, 0);
      parts.foundation.add(pilBase);

      // Stepped dark-brick capital neck molding & tiled shoulder collar (砖雕柱头)
      const neck1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.055, thick + 0.105),
        brickMat,
      );
      neck1.position.set(px, topY - 0.13, 0);
      const neck2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.06, thick + 0.145),
        brickMat,
      );
      neck2.position.set(px, topY - 0.07, 0);
      parts.timber.add(neck1, neck2);
    }
  }

  // Helper to build wall profile shape with optional undulating cloud top
  const makeWallShape = (yBottom: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, yBottom);
    shape.lineTo(w / 2, yBottom);
    if (isCloud) {
      const steps = 14;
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

  // Helper: inset carved dark-brick lintel plaque surround (砖雕门额框) mounted ONLY on the
  // front (+Z) entry face when non-empty plaque text exists, keeping rear face clean plaster!
  const addGateLintelSurround = (centerY: number) => {
    const fW = 1.06;
    const fH = 0.32;
    const fD = 0.062;
    const zFront = thick / 2 + 0.024;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(fW + 0.12, 0.052, fD), brickMat);
    topBar.position.set(0, centerY + fH / 2 + 0.02, zFront);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(fW + 0.16, 0.056, fD + 0.022), brickMat);
    botBar.position.set(0, centerY - fH / 2 - 0.02, zFront);
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.056, fH + 0.05, fD), brickMat);
    leftBar.position.set(-fW / 2 - 0.022, centerY, zFront);
    const rightBar = leftBar.clone();
    rightBar.position.x = fW / 2 + 0.022;
    parts.timber.add(topBar, botBar, leftBar, rightBar);
  };

  if (variant === 'wall') {
    const wallBaseY = plinthH;
    if (isCloud) {
      const geo = normalizeWallPlanarUVs(createSolidExtrudeGeometry(makeWallShape(wallBaseY), thick, true), w);
      parts.lattice.add(new THREE.Mesh(geo, plasterMat));
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - wallBaseY, thick), plasterMat);
      body.position.y = wallBaseY + (h - wallBaseY) / 2;
      parts.lattice.add(body);
    }
  } else if (variant === 'moon') {
    const wallShape = makeWallShape(0.12);
    const holeR = 1.1;
    const holeCenterY = 1.24;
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

      // Full 3D stepped grey-brick circular surround arch ring (砖雕满月门套券线) on both faces
      addCircularBrickArchFrame(
        parts.timber,
        0,
        holeCenterY,
        0,
        holeR,
        thick,
        0,
        brickMat,
        -holeCenterY + 0.12,
      );
    }

    const wallGeo = normalizeWallPlanarUVs(createSolidExtrudeGeometry(wallShape, thick, true), w);
    parts.lattice.add(new THREE.Mesh(wallGeo, plasterMat));

    // Only build lintel surround & plaque when text is non-empty, seated clearly ABOVE arch apex + brick ring!
    if (hasGatePlaque) {
      const archRingTopY = holeCenterY + holeR + 0.165; // ~2.505m
      const plaqueY = Math.min(h - 0.36, Math.max(archRingTopY + 0.36, 2.88)); // ~2.88m (+0.18m white plaster gap!)
      addGateLintelSurround(plaqueY);
      addPlaqueBoard(parts, gatePlaqueText, 0, plaqueY, thick / 2 + 0.045, 1.18, 0.34, 0, {
        tiltX: 0.04,
      });
    }
  } else if (variant === 'begonia') {
    const wallShape = makeWallShape(0.12);
    const hole = new THREE.Path();
    const cy = 1.31;
    const pts = 28;
    const begoniaR = (ang: number) => 0.85 + 0.24 * Math.pow(Math.abs(Math.cos(2 * ang)), 0.75);
    for (let i = 0; i <= pts; i++) {
      const ang = -(i / pts) * Math.PI * 2;
      const r = begoniaR(ang);
      const px = Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * (r * 1.03);
      if (i === 0) hole.moveTo(px, py);
      else hole.lineTo(px, py);
    }
    hole.closePath();
    wallShape.holes.push(hole);

    const wallGeo = normalizeWallPlanarUVs(createSolidExtrudeGeometry(wallShape, thick, true), w);
    parts.lattice.add(new THREE.Mesh(wallGeo, plasterMat));

    // Full 3D stepped grey-brick begonia surround arch ring (砖雕海棠门套券线) on both faces
    if (!isSubo) {
      const makeBegoniaRing = (drIn: number, drOut: number, depth: number) => {
        const ringShape = new THREE.Shape();
        for (let i = 0; i <= pts; i++) {
          const ang = (i / pts) * Math.PI * 2;
          const r = begoniaR(ang) + drOut;
          const px = Math.cos(ang) * r;
          const py = Math.max(0.12, cy + Math.sin(ang) * (r * 1.03));
          if (i === 0) ringShape.moveTo(px, py);
          else ringShape.lineTo(px, py);
        }
        ringShape.closePath();

        const ringHole = new THREE.Path();
        for (let i = pts; i >= 0; i--) {
          const ang = (i / pts) * Math.PI * 2;
          const r = begoniaR(ang) + drIn;
          const px = Math.cos(ang) * r;
          const py = Math.max(0.14, cy + Math.sin(ang) * (r * 1.03));
          if (i === pts) ringHole.moveTo(px, py);
          else ringHole.lineTo(px, py);
        }
        ringHole.closePath();
        ringShape.holes.push(ringHole);

        const rGeo = createSolidExtrudeGeometry(ringShape, depth, true);
        return new THREE.Mesh(rGeo, brickMat);
      };

      parts.timber.add(
        makeBegoniaRing(-0.015, 0.035, thick + 0.025),
        makeBegoniaRing(0.018, 0.132, thick + 0.095),
        makeBegoniaRing(0.122, 0.168, thick + 0.055),
      );
    }

    if (hasGatePlaque) {
      const begoniaRingTopY = cy + (0.85 + 0.24 + 0.168) * 1.03; // ~2.606m
      const plaqueY = Math.min(h - 0.36, Math.max(begoniaRingTopY + 0.38, 2.99)); // ~2.99m (+0.19m clear gap!)
      addGateLintelSurround(plaqueY);
      addPlaqueBoard(parts, gatePlaqueText, 0, plaqueY, thick / 2 + 0.045, 1.18, 0.34, 0, {
        tiltX: 0.04,
      });
    }
  } else {
    // 3D Deep-Recessed Brick-Framed Lattice Window Wall (砖雕套框漏窗墙)
    const winW = 1.82;
    const winH = 1.28;
    const winCY = 1.62;

    const wallShape = makeWallShape(plinthH);
    const hole = new THREE.Path();
    hole.moveTo(-winW / 2, winCY - winH / 2);
    hole.lineTo(-winW / 2, winCY + winH / 2);
    hole.lineTo(winW / 2, winCY + winH / 2);
    hole.lineTo(winW / 2, winCY - winH / 2);
    hole.closePath();
    wallShape.holes.push(hole);

    const wallGeo = normalizeWallPlanarUVs(createSolidExtrudeGeometry(wallShape, thick, true), w);
    parts.lattice.add(new THREE.Mesh(wallGeo, plasterMat));

    // Multi-tier stepped dark-brick outer frame surround + recessed inner reveal + projecting brick sill
    const frameMat = isSubo ? createSuboTrimMaterial() : brickMat;
    // Inner reveal lining hugging all 4 aperture edges
    const revTop = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.04, 0.05, thick + 0.02), frameMat);
    revTop.position.set(0, winCY + winH / 2 - 0.015, 0);
    const revBot = revTop.clone();
    revBot.position.y = winCY - winH / 2 + 0.015;
    const revL = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH, thick + 0.02), frameMat);
    revL.position.set(-winW / 2 + 0.015, winCY, 0);
    const revR = revL.clone();
    revR.position.x = winW / 2 - 0.015;

    // Stepped outer brick surround molding (砖雕外框套线)
    const fbTop = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.26, 0.11, thick + 0.11), frameMat);
    fbTop.position.set(0, winCY + winH / 2 + 0.05, 0);
    const fbTopLip = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.34, 0.055, thick + 0.15), frameMat);
    fbTopLip.position.set(0, winCY + winH / 2 + 0.125, 0);
    const fbBot = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.34, 0.11, thick + 0.18), copeStoneMat);
    fbBot.position.set(0, winCY - winH / 2 - 0.05, 0);
    const fbL = new THREE.Mesh(new THREE.BoxGeometry(0.11, winH + 0.2, thick + 0.11), frameMat);
    fbL.position.set(-winW / 2 - 0.05, winCY, 0);
    const fbR = fbL.clone();
    fbR.position.x = winW / 2 + 0.05;
    parts.timber.add(revTop, revBot, revL, revR, fbTop, fbTopLip, fbBot, fbL, fbR);

    // Subtle projecting sill corbel brackets (窗台砖托) & 3D carved mullion framing bars in front of fretwork
    if (!isSubo) {
      for (const sx of [-winW * 0.38, winW * 0.38]) {
        const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, thick + 0.14), frameMat);
        corbel.position.set(sx, winCY - winH / 2 - 0.14, 0);
        parts.timber.add(corbel);
      }
      const mInnerTop = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.06, 0.036, 0.052), frameMat);
      mInnerTop.position.set(0, winCY + winH * 0.22, 0);
      const mInnerBot = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.06, 0.036, 0.052), frameMat);
      mInnerBot.position.set(0, winCY - winH * 0.22, 0);
      const mInnerL = new THREE.Mesh(new THREE.BoxGeometry(0.036, winH - 0.06, 0.052), frameMat);
      mInnerL.position.set(-winW * 0.24, winCY, 0);
      const mInnerR = mInnerL.clone();
      mInnerR.position.x = winW * 0.24;
      parts.timber.add(mInnerTop, mInnerBot, mInnerL, mInnerR);
    }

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
    const fretPlane = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.04, winH - 0.04), fretMat);
    fretPlane.position.set(0, winCY, 0.016);
    const fretPlaneB = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.04, winH - 0.04), fretMat);
    fretPlaneB.position.set(0, winCY, -0.016);
    parts.lattice.add(fretPlane, fretPlaneB);
  }

  // Coping Roof Cap: Suzhou Museum granite coping, Smooth Dual-Slope Cloud-Wall Tile Coping, or Standard Tile Coping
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

    // Smooth continuous lofted Dual-Slope Suzhou Tile Coping (双坡小青瓦云墙压顶) following cloudHeightAt(x)
    const segs = 14;
    const xStart = -w / 2 - 0.12;
    const xEnd = w / 2 + 0.12;
    const buildCloudTileSurface = (yLift: number, zScale = 1.0): THREE.BufferGeometry => {
      const profile: [number, number, number][] = [
        [-0.31 * zScale, 0.025, 0.0],
        [-0.17 * zScale, 0.092, 0.5],
        [0.0, 0.215, 1.0],
        [0.17 * zScale, 0.092, 0.5],
        [0.31 * zScale, 0.025, 0.0],
      ];
      const pCount = profile.length;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const x = xStart + t * (xEnd - xStart);
        const cy = cloudHeightAt(x);
        for (let p = 0; p < pCount; p++) {
          const [pz, pyOff, pv] = profile[p];
          positions.push(x, cy + pyOff + yLift, pz);
          uvs.push(t * 4.5, pv * 1.4);
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let p = 0; p < pCount - 1; p++) {
          const a = i * pCount + p;
          const b = a + 1;
          const c = a + pCount;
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

    const buildCloudWaveBand = (yOffBot: number, yOffTop: number, depthZ: number): THREE.BufferGeometry => {
      const sh = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const x = xStart + (i / segs) * (xEnd - xStart);
        const y = cloudHeightAt(x) + yOffBot;
        if (i === 0) sh.moveTo(x, y);
        else sh.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const x = xStart + (i / segs) * (xEnd - xStart);
        sh.lineTo(x, cloudHeightAt(x) + yOffTop);
      }
      sh.closePath();
      const geo = createSolidExtrudeGeometry(sh, depthZ, true);
      geo.computeVertexNormals();
      return geo;
    };

    // Dark-brick eave fascia molding (砖雕滴水线脚) + Dual tile slopes + Ceramic wave ridge + White fillet
    const fasciaBand = new THREE.Mesh(buildCloudWaveBand(-0.075, 0.032, thick + 0.16), brickMat);
    const tileRoof = new THREE.Mesh(buildCloudTileSurface(0), tileMat);
    const tileUnder = new THREE.Mesh(buildCloudTileSurface(-0.045, 0.96), ridgeMat);
    const ridgeFillet = new THREE.Mesh(buildCloudWaveBand(0.18, 0.225, 0.135), plasterMat);
    const waveRidge = new THREE.Mesh(buildCloudWaveBand(0.215, 0.315, 0.11), ridgeMat);
    parts.roof.add(fasciaBand, tileRoof, tileUnder, ridgeFillet, waveRidge);

    const snowCloud = new THREE.Mesh(buildCloudTileSurface(0.042, 0.92), snowMat);
    snowCloud.userData.winterSnow = true;
    snowCloud.visible = false;
    parts.roof.add(snowCloud);
  } else {
    const tileMat = createRoofTileMaterial();
    const ridgeMat = createRidgeMaterial();
    const capW = w + 0.24;

    // Dark-brick eave fascia molding (滴水线脚) right beneath dual-slope clay tile coping
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, 0.088, thick + 0.15),
      brickMat,
    );
    fascia.position.set(0, h - 0.015, 0);

    const slopeGeo = new THREE.BoxGeometry(capW, 0.075, 0.36);
    const frontSlope = new THREE.Mesh(slopeGeo, tileMat);
    frontSlope.position.set(0, h + 0.085, 0.155);
    frontSlope.rotation.x = 0.44;
    const backSlope = new THREE.Mesh(slopeGeo, tileMat);
    backSlope.position.set(0, h + 0.085, -0.155);
    backSlope.rotation.x = -0.44;
    const ridgeFillet = new THREE.Mesh(new THREE.BoxGeometry(capW - 0.02, 0.045, 0.135), plasterMat);
    ridgeFillet.position.set(0, h + 0.185, 0);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(capW, 0.105, 0.11), ridgeMat);
    ridge.position.set(0, h + 0.24, 0);
    parts.roof.add(fascia, frontSlope, backSlope, ridgeFillet, ridge);

    const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(capW * 0.96, 0.06, 0.58), snowMat);
    snowStrip.position.set(0, h + 0.22, 0);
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
  if (el.kind === 'lantern_stone' && el.visualVariant === 'sutra_pillar') {
    return buildSutraPillar(el);
  }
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

  // Clear transient per-element material cache maps after static batching
  for (const child of root.children) {
    if (child.userData._lanternMats) delete child.userData._lanternMats;
    if (child.userData._latticeMats) delete child.userData._latticeMats;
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
      const darken = (m.userData.wetDarken as number | undefined) ?? 0.12;
      const targetR =
        typeof m.userData.wetRoughness === 'number'
          ? (m.userData.wetRoughness as number)
          : Math.max(0.22, baseR * 0.44);

      if (w <= 0.0001) {
        m.roughness = baseR;
        m.color.setHex(baseHex);
      } else {
        m.roughness = baseR + (targetR - baseR) * w;
        m.color.setHex(baseHex).multiplyScalar(1 - darken * w);
      }
    }
  });
}

export function setArchitectureInteriorGlow(group: THREE.Object3D, intensity: number): void {
  const clamped = Math.max(0, intensity);
  group.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      if (m.userData.interiorGlow) {
        m.emissiveIntensity = clamped;
      } else if (m.userData.interiorScroll) {
        m.emissiveIntensity = clamped * 0.24;
      }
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
  opts?: { skipWetness?: boolean; skipInteriorGlow?: boolean },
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
      } else if (role === 'wisteria_blossom') {
        obj.visible = season === 'spring' || season === 'summer';
      } else if (role === 'wisteria_leaf') {
        obj.visible = season !== 'winter';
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
        else if (role === 'wisteria_leaf') {
          m.color.setHex(
            season === 'spring'
              ? 0xf4faec
              : season === 'summer'
                ? 0xd6eab8
                : season === 'autumn'
                  ? 0xe4d48c
                  : 0xc2b89c,
          );
        } else if (role === 'plum_leaf' || role === 'magnolia_leaf') {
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

  if (!opts?.skipInteriorGlow) {
    setArchitectureInteriorGlow(group, getInteriorGlowTargetIntensity(timeOfDay));
  }
  if (!opts?.skipWetness) {
    const wetness = weather === 'rain' ? 1.0 : 0.0;
    setArchitectureRainWetness(group, wetness);
  }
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
