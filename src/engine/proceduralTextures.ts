import * as THREE from 'three';
import type { LatticePattern, TimberFinish } from '../types/blueprint';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap?: THREE.CanvasTexture;
}

export type BarkVariant = 'pine' | 'dark' | 'magnolia' | 'bamboo';

// ============================================================================
// Immutable Static Texture Cache (Never Disposed Mid-Session)
// ============================================================================

const staticTextureCache = new Map<string, THREE.CanvasTexture>();
const staticSetCache = new Map<string, PbrTextureSet>();

function createCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  opts?: { repeatX?: number; repeatY?: number; srgb?: boolean; clamp?: boolean },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = opts?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (opts?.repeatX || opts?.repeatY) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.colorSpace = opts?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function getOrMakeStaticTexture(
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeatX?: number; repeatY?: number; srgb?: boolean; clamp?: boolean },
): THREE.CanvasTexture {
  const existing = staticTextureCache.get(key);
  if (existing) return existing;

  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, w, h);
  }
  const tex = finalizeTexture(canvas, opts);
  staticTextureCache.set(key, tex);
  return tex;
}

// ============================================================================
// Seamless Periodic Noise & Height-to-Normal / Roughness Helpers
// ============================================================================

function hash2(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function periodicNoise(u: number, v: number, freq: number, seed: number): number {
  const x = ((u % 1) + 1) % 1 * freq;
  const y = ((v % 1) + 1) % 1 * freq;
  const x0 = Math.floor(x) % freq;
  const y0 = Math.floor(y) % freq;
  const x1 = (x0 + 1) % freq;
  const y1 = (y0 + 1) % freq;
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmPeriodic(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise(u, v, freq, seed + o * 19.3) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildNormalAndRoughnessMaps(
  keyPrefix: string,
  heights: Float32Array,
  roughness: Float32Array,
  w: number,
  h: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  ao?: Float32Array,
): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap?: THREE.CanvasTexture;
} {
  const normalKey = `${keyPrefix}_normal`;
  const roughKey = `${keyPrefix}_roughness`;
  const aoKey = `${keyPrefix}_ao`;
  const existingN = staticTextureCache.get(normalKey);
  const existingR = staticTextureCache.get(roughKey);
  const existingA = ao ? staticTextureCache.get(aoKey) : undefined;
  if (existingN && existingR && (!ao || existingA)) {
    return { normalMap: existingN, roughnessMap: existingR, aoMap: existingA };
  }

  const nCanvas = createCanvas(w, h);
  const nCtx = nCanvas.getContext('2d');
  const rCanvas = createCanvas(w, h);
  const rCtx = rCanvas.getContext('2d');
  const aCanvas = ao ? createCanvas(w, h) : null;
  const aCtx = aCanvas ? aCanvas.getContext('2d') : null;

  if (nCtx && rCtx) {
    const nImg = nCtx.createImageData(w, h);
    const rImg = rCtx.createImageData(w, h);
    const aImg = aCtx ? aCtx.createImageData(w, h) : null;
    const nData = nImg.data;
    const rData = rImg.data;
    const aData = aImg?.data;

    const sampleH = (x: number, y: number) => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return heights[wy * w + wx];
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const p = idx * 4;

        // Sobel gradient for smooth wrapping tangent-space normal
        const tl = sampleH(x - 1, y - 1);
        const t = sampleH(x, y - 1);
        const tr = sampleH(x + 1, y - 1);
        const l = sampleH(x - 1, y);
        const r = sampleH(x + 1, y);
        const bl = sampleH(x - 1, y + 1);
        const b = sampleH(x, y + 1);
        const br = sampleH(x + 1, y + 1);

        const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const nx = -dX;
        const ny = -dY;
        const nz = 1.0;
        const invLen = 1 / Math.hypot(nx, ny, nz);

        nData[p] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
        nData[p + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
        nData[p + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
        nData[p + 3] = 255;

        const rv = Math.max(0, Math.min(255, Math.round(roughness[idx] * 255)));
        rData[p] = rv;
        rData[p + 1] = rv;
        rData[p + 2] = rv;
        rData[p + 3] = 255;

        if (aData && ao) {
          const av = Math.max(0, Math.min(255, Math.round(ao[idx] * 255)));
          aData[p] = av;
          aData[p + 1] = av;
          aData[p + 2] = av;
          aData[p + 3] = 255;
        }
      }
    }

    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    if (aCtx && aImg) {
      aCtx.putImageData(aImg, 0, 0);
    }
  }

  const normalMap = finalizeTexture(nCanvas, { repeatX, repeatY, srgb: false });
  const roughnessMap = finalizeTexture(rCanvas, { repeatX, repeatY, srgb: false });
  staticTextureCache.set(normalKey, normalMap);
  staticTextureCache.set(roughKey, roughnessMap);

  let aoMap: THREE.CanvasTexture | undefined;
  if (aCanvas) {
    aoMap = finalizeTexture(aCanvas, { repeatX, repeatY, srgb: false });
    aoMap.channel = 0;
    staticTextureCache.set(aoKey, aoMap);
  }
  return { normalMap, roughnessMap, aoMap };
}

// ============================================================================
// 1. Suzhou Clay Roof Tiles (黛瓦) — Diffuse + Normal + Roughness + AO (v3)
// ============================================================================

export function getTileTextureSet(): PbrTextureSet {
  const key = 'pbr_suzhou_tile_v3';
  const cached = staticSetCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const repeatX = 4;
  const repeatY = 3;
  const cols = 16;
  const rows = 12;

  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);
  const ao = new Float32Array(w * h);

  const map = getOrMakeStaticTexture(
    `${key}_map`,
    w,
    h,
    (ctx) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        const v = y / h;
        const rowIdx = Math.floor(v * rows);
        const rowPhase = (v * rows) % 1;
        // Overlapping 俯瓦/仰瓦 lip step + crisp overlap crease
        const rowSlope = rowPhase * 0.78;
        const seamShadow = rowPhase < 0.11 ? rowPhase / 0.11 : 1.0;

        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = y * w + x;
          const colIdx = Math.floor(u * cols);
          const colPhase = (u * cols) % 1;

          // Kiln-fired (窑变) per-tile luminance & subtle warm-ochre firing variance
          const tileHash = hash2(colIdx, rowIdx, 73.1);
          const tileWarm = hash2(colIdx, rowIdx, 19.7);
          const kilnLumOffset = (tileHash - 0.5) * 18;
          const ochreFleck = tileWarm > 0.74 ? (tileWarm - 0.74) * 3.2 : 0;

          // Alternating convex ridge (俯瓦) & concave valley (仰瓦) with sharper rib edge
          const cylRaw = 0.5 + 0.5 * Math.cos(colPhase * Math.PI * 2);
          const cyl = Math.pow(cylRaw, 0.85);
          const edgeCrease = Math.min(1, Math.abs(colPhase - 0.5) * 7.5);
          const grit = fbmPeriodic(u, v, 20, 3, 11.4);
          const mossMask = Math.max(0, fbmPeriodic(u, v, 9, 3, 3.7) - 0.61) * 2.8;

          const hVal = cyl * 0.66 + rowSlope * 0.24 + grit * 0.1;
          heights[idx] = hVal;

          const seamAO = (0.45 + 0.55 * seamShadow) * (0.76 + 0.24 * edgeCrease);
          ao[idx] = Math.max(0.28, Math.min(1, seamAO * (0.72 + 0.28 * cyl)));
          rough[idx] = Math.min(
            0.97,
            0.58 + (1 - cyl) * 0.26 + (1 - seamShadow) * 0.14 + grit * 0.08,
          );

          // Charcoal-blue-grey kiln clay base with subtle kiln-ochre & moss patina
          const baseLum =
            (34 + cyl * 38 + kilnLumOffset + (grit - 0.5) * 16) * (0.58 + 0.42 * seamShadow);
          let rCol = baseLum * (0.89 + ochreFleck * 0.28);
          let gCol = baseLum * (0.97 + ochreFleck * 0.12);
          let bCol = baseLum * (1.1 - ochreFleck * 0.16);

          if (mossMask > 0.01 && (1 - cyl > 0.3 || seamShadow < 0.7)) {
            const m = Math.min(0.48, mossMask * Math.max(1 - cyl, 1 - seamShadow));
            rCol = rCol * (1 - m) + 60 * m;
            gCol = gCol * (1 - m) + 86 * m;
            bCol = bCol * (1 - m) + 52 * m;
          }

          const p = idx * 4;
          data[p] = Math.max(0, Math.min(255, Math.round(rCol)));
          data[p + 1] = Math.max(0, Math.min(255, Math.round(gCol)));
          data[p + 2] = Math.max(0, Math.min(255, Math.round(bCol)));
          data[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { repeatX, repeatY, srgb: true },
  );

  const { normalMap, roughnessMap, aoMap } = buildNormalAndRoughnessMaps(
    key,
    heights,
    rough,
    w,
    h,
    3.8,
    repeatX,
    repeatY,
    ao,
  );
  const set = { map, normalMap, roughnessMap, aoMap };
  staticSetCache.set(key, set);
  return set;
}

// ============================================================================
// 2. White Lime Plaster (粉墙) — Diffuse + Normal + Roughness + AO (v3)
// ============================================================================

export function getPlasterTextureSet(): PbrTextureSet {
  const key = 'pbr_suzhou_plaster_v3';
  const cached = staticSetCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);
  const ao = new Float32Array(w * h);

  const map = getOrMakeStaticTexture(
    `${key}_map`,
    w,
    h,
    (ctx) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        const v = y / h;
        // Under-eave top shadow (v near 0) + subtle rising capillary dampness at base (v near 1)
        const topEave = Math.pow(Math.max(0, 1 - v * 6.5), 2) * 0.08;
        const baseCapillary = Math.pow(Math.max(0, (v - 0.72) / 0.28), 1.75) * 0.14;

        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = y * w + x;
          const cloud = fbmPeriodic(u, v, 6, 4, 21.7);
          const trowel = fbmPeriodic(u * 1.6, v * 0.75, 16, 2, 7.1);
          const micro = periodicNoise(u, v, 64, 5.2);
          // Vertical rainwater wash streaks
          const streak = fbmPeriodic(u * 2.1, v * 0.18, 20, 2, 31.4);
          // Hairline plaster crazing cracks in weathered patches
          const crazePatch = fbmPeriodic(u, v, 5, 2, 61.8);
          const crazeRidge = Math.abs(fbmPeriodic(u, v, 10, 3, 47.3) - 0.5) * 46;
          const craze = crazePatch > 0.45 ? Math.exp(-crazeRidge * crazeRidge) * 0.65 : 0;

          const edgeWeather = topEave + baseCapillary * (0.75 + 0.5 * cloud);
          const hVal = cloud * 0.42 + trowel * 0.34 + micro * 0.18 - craze * 0.22;
          heights[idx] = hVal;
          rough[idx] = Math.min(0.98, 0.84 + micro * 0.08 + edgeWeather * 0.36 + craze * 0.08);
          ao[idx] = Math.max(0.58, Math.min(1.0, 1.0 - craze * 0.32 - edgeWeather * 0.95));

          // Mottled Jiangnan lime-plaster off-white + vertical wash + crazing
          const mottling =
            (cloud - 0.5) * 16 +
            (trowel - 0.5) * 9 -
            edgeWeather * 102 -
            Math.max(0, streak - 0.62) * 22 -
            craze * 24;
          const rCol = 240 + mottling;
          const gCol = 235 + mottling * 0.97;
          const bCol = 223 + mottling * 1.05;

          const p = idx * 4;
          data[p] = Math.max(140, Math.min(249, Math.round(rCol)));
          data[p + 1] = Math.max(136, Math.min(245, Math.round(gCol)));
          data[p + 2] = Math.max(128, Math.min(237, Math.round(bCol)));
          data[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { repeatX: 1, repeatY: 1, srgb: true },
  );

  const { normalMap, roughnessMap, aoMap } = buildNormalAndRoughnessMaps(
    key,
    heights,
    rough,
    w,
    h,
    1.75,
    1,
    1,
    ao,
  );
  const set = { map, normalMap, roughnessMap, aoMap };
  staticSetCache.set(key, set);
  return set;
}

// ============================================================================
// 3. Aged Timber (栗壳 / 朱红 / 楠木) — Diffuse + Normal + Roughness
// ============================================================================

const TIMBER_PALETTES: Record<TimberFinish, { base: [number, number, number]; dark: [number, number, number]; rMin: number; rMax: number }> = {
  chestnut: { base: [86, 51, 35], dark: [52, 30, 20], rMin: 0.44, rMax: 0.64 },
  vermilion: { base: [152, 46, 36], dark: [104, 28, 22], rMin: 0.38, rMax: 0.58 },
  nanmu: { base: [152, 112, 70], dark: [108, 76, 44], rMin: 0.50, rMax: 0.72 },
};

export function getTimberTextureSet(finish: TimberFinish = 'chestnut'): PbrTextureSet {
  const key = `pbr_suzhou_timber_${finish}_v2`;
  const cached = staticSetCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const repeatX = 1;
  const repeatY = 2;
  const pal = TIMBER_PALETTES[finish];
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);

  const map = getOrMakeStaticTexture(
    `${key}_map`,
    w,
    h,
    (ctx) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = y * w + x;

          const warp = fbmPeriodic(u, v, 4, 3, 9.1) * 0.16;
          const ringVal = Math.sin((u * 22 + warp * 14) * Math.PI * 2) * 0.5 + 0.5;
          const fineFiber = periodicNoise(u * 4, v * 0.5, 24, 15.3);
          const grain = Math.pow(ringVal, 0.75) * 0.7 + fineFiber * 0.3;

          heights[idx] = grain;
          rough[idx] = pal.rMin + (1 - grain) * (pal.rMax - pal.rMin);

          const t = grain;
          const p = idx * 4;
          data[p] = Math.round(pal.dark[0] + (pal.base[0] - pal.dark[0]) * t);
          data[p + 1] = Math.round(pal.dark[1] + (pal.base[1] - pal.dark[1]) * t);
          data[p + 2] = Math.round(pal.dark[2] + (pal.base[2] - pal.dark[2]) * t);
          data[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { repeatX, repeatY, srgb: true },
  );

  const { normalMap, roughnessMap } = buildNormalAndRoughnessMaps(key, heights, rough, w, h, 1.75, repeatX, repeatY);
  const set = { map, normalMap, roughnessMap };
  staticSetCache.set(key, set);
  return set;
}

// ============================================================================
// 4. Jinshan Qing-Stone Granite (金山青石) — Diffuse + Normal + Roughness
// ============================================================================

export function getQingStoneTextureSet(): PbrTextureSet {
  const key = 'pbr_suzhou_qingstone_v2';
  const cached = staticSetCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const repeatX = 2;
  const repeatY = 1;
  const rows = 4;
  const cols = 3;

  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);

  const map = getOrMakeStaticTexture(
    `${key}_map`,
    w,
    h,
    (ctx) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        const v = y / h;
        const rIdx = Math.floor(v * rows);
        const rLocal = (v * rows) % 1;
        const rowOffset = (rIdx % 2) * 0.5;

        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = y * w + x;
          const cu = (u * cols + rowOffset) % cols;
          const cIdx = Math.floor(cu);
          const cLocal = cu % 1;

          // Mortar joint bevel
          const edgeV = Math.min(rLocal, 1 - rLocal);
          const edgeU = Math.min(cLocal, 1 - cLocal);
          const jointBevel = Math.min(1, Math.min(edgeV * 14, edgeU * 10));

          const blockHash = hash2(cIdx, rIdx, 41.2);
          const crystal = periodicNoise(u, v, 48, 12.6);
          const chisel = fbmPeriodic(u * 2, v, 18, 3, 5.8);

          const hVal = jointBevel * (0.68 + chisel * 0.22 + crystal * 0.1);
          heights[idx] = hVal;
          rough[idx] = Math.min(0.95, 0.72 + (1 - jointBevel) * 0.2 + crystal * 0.12);

          const blockTint = (blockHash - 0.5) * 16;
          const sparkle = (crystal - 0.5) * 26 + (chisel - 0.5) * 14;
          const shade = (138 + blockTint + sparkle) * (0.62 + 0.38 * jointBevel);

          const p = idx * 4;
          data[p] = Math.max(40, Math.min(220, Math.round(shade * 0.94)));
          data[p + 1] = Math.max(40, Math.min(220, Math.round(shade * 0.99)));
          data[p + 2] = Math.max(40, Math.min(225, Math.round(shade * 1.03)));
          data[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { repeatX, repeatY, srgb: true },
  );

  const { normalMap, roughnessMap } = buildNormalAndRoughnessMaps(key, heights, rough, w, h, 2.5, repeatX, repeatY);
  const set = { map, normalMap, roughnessMap };
  staticSetCache.set(key, set);
  return set;
}

// ============================================================================
// 5. Weathered Taihu Karst Limestone (太湖石) — Diffuse + Normal + Roughness + AO (v3)
// ============================================================================

export function getTaihuStoneTextureSet(): PbrTextureSet {
  const key = 'pbr_suzhou_taihu_v3';
  const cached = staticSetCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const repeatX = 2;
  const repeatY = 2;
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);
  const ao = new Float32Array(w * h);

  const map = getOrMakeStaticTexture(
    `${key}_map`,
    w,
    h,
    (ctx) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = y * w + x;

          // Multi-scale karst water-eroded pitting (涡洞) + eroded wrinkle ridges (皱)
          const macro = fbmPeriodic(u, v, 5, 4, 3.1);
          const pitField = fbmPeriodic(u + macro * 0.14, v - macro * 0.14, 10, 3, 17.5);
          const pitMacro = Math.pow(Math.max(0, 1 - Math.abs(pitField - 0.5) * 4.5), 1.5);
          const pitMicroField = fbmPeriodic(u - macro * 0.08, v + macro * 0.08, 24, 2, 41.9);
          const pitMicro = Math.pow(Math.max(0, 1 - Math.abs(pitMicroField - 0.5) * 4.8), 1.6);
          const pit = Math.min(1, pitMacro * 0.72 + pitMicro * 0.42);
          const grain = periodicNoise(u, v, 48, 29.4);
          const lichen = fbmPeriodic(u, v, 14, 3, 71.2);

          const hVal = Math.max(0, macro * 0.58 + (1 - pit) * 0.3 + grain * 0.12);
          heights[idx] = hVal;
          ao[idx] = Math.max(0.24, Math.min(1.0, 0.96 - pit * 0.58 - (1 - macro) * 0.18));
          rough[idx] = Math.min(0.98, 0.7 + pit * 0.22 + grain * 0.08);

          const lum =
            (136 + (macro - 0.5) * 44 - pit * 46 + (grain - 0.5) * 18) *
            (0.68 + 0.32 * ao[idx]);
          let rCol = lum * 0.96;
          let gCol = lum * 1.0;
          let bCol = lum * 1.02;

          // Mineral lichen flecks on exposed karst shoulders
          if (lichen > 0.67 && pit < 0.35) {
            const lf = Math.min(0.45, (lichen - 0.67) * 1.6);
            rCol = rCol * (1 - lf) + 148 * lf;
            gCol = gCol * (1 - lf) + 156 * lf;
            bCol = bCol * (1 - lf) + 124 * lf;
          }

          const p = idx * 4;
          data[p] = Math.max(48, Math.min(218, Math.round(rCol)));
          data[p + 1] = Math.max(50, Math.min(220, Math.round(gCol)));
          data[p + 2] = Math.max(52, Math.min(222, Math.round(bCol)));
          data[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { repeatX, repeatY, srgb: true },
  );

  const { normalMap, roughnessMap, aoMap } = buildNormalAndRoughnessMaps(
    key,
    heights,
    rough,
    w,
    h,
    4.4,
    repeatX,
    repeatY,
    ao,
  );
  const set = { map, normalMap, roughnessMap, aoMap };
  staticSetCache.set(key, set);
  return set;
}

// ============================================================================
// 6. Yellow-Stone Stratified Sandstone (黄石·斧劈皴)
// ============================================================================

export function getYellowStoneTextureSet(): PbrTextureSet {
  const key = 'pbr_suzhou_yellowstone_v2';
  const cached = staticSetCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const repeatX = 2;
  const repeatY = 2;
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);

  const map = getOrMakeStaticTexture(
    `${key}_map`,
    w,
    h,
    (ctx) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = y * w + x;

          // Tilted sedimentary bedding strata + angular fracture steps
          const warp = fbmPeriodic(u, v, 4, 3, 44.2) * 0.18;
          const strataPhase = ((v * 9 + u * 1.5 + warp * 5) % 1 + 1) % 1;
          const step = Math.floor(strataPhase * 3) / 3;
          const seam = strataPhase < 0.08 ? strataPhase / 0.08 : 1.0;
          const grit = periodicNoise(u, v, 36, 18.7);
          const rust = fbmPeriodic(u, v, 7, 3, 52.1);

          const hVal = step * 0.55 + seam * 0.3 + grit * 0.15;
          heights[idx] = hVal;
          rough[idx] = Math.min(0.97, 0.82 + (1 - seam) * 0.12 + grit * 0.06);

          const base = (158 + (rust - 0.5) * 42 + (grit - 0.5) * 18) * (0.64 + 0.36 * seam);
          let rCol = base * 1.08;
          let gCol = base * 0.89;
          let bCol = base * 0.62;

          // Subtle moss patina in deep bedding crevices
          if (seam < 0.45 && rust > 0.58) {
            const moss = (0.45 - seam) * 1.2;
            rCol = rCol * (1 - moss) + 74 * moss;
            gCol = gCol * (1 - moss) + 92 * moss;
            bCol = bCol * (1 - moss) + 56 * moss;
          }

          const p = idx * 4;
          data[p] = Math.max(50, Math.min(225, Math.round(rCol)));
          data[p + 1] = Math.max(45, Math.min(200, Math.round(gCol)));
          data[p + 2] = Math.max(35, Math.min(165, Math.round(bCol)));
          data[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { repeatX, repeatY, srgb: true },
  );

  const { normalMap, roughnessMap } = buildNormalAndRoughnessMaps(key, heights, rough, w, h, 4.1, repeatX, repeatY);
  const set = { map, normalMap, roughnessMap };
  staticSetCache.set(key, set);
  return set;
}

// ============================================================================
// 7. Tree Bark & Bamboo Culm PBR Texture Sets
// ============================================================================

export function getBarkTextureSet(variant: BarkVariant): PbrTextureSet {
  const key = `pbr_bark_${variant}_v2`;
  const cached = staticSetCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 512;
  const repeatX = 1;
  const repeatY = 2;
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);

  const map = getOrMakeStaticTexture(
    `${key}_map`,
    w,
    h,
    (ctx) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = y * w + x;
          const p = idx * 4;

          if (variant === 'bamboo') {
            const fiber = periodicNoise(u * 3, v * 0.4, 24, 6.2);
            const nodePhase = (v * 5) % 1;
            const nodeRidge = Math.exp(-Math.pow((nodePhase - 0.5) * 18, 2));
            heights[idx] = 0.5 + fiber * 0.15 + nodeRidge * 0.35;
            rough[idx] = 0.48 + nodeRidge * 0.25;

            const shade = 1 - nodeRidge * 0.25 + (fiber - 0.5) * 0.16;
            data[p] = Math.round(92 * shade);
            data[p + 1] = Math.round(132 * shade);
            data[p + 2] = Math.round(78 * shade);
            data[p + 3] = 255;
          } else if (variant === 'magnolia') {
            const smooth = fbmPeriodic(u, v, 8, 3, 14.1);
            const lenticel = Math.sin(v * Math.PI * 34 + smooth * 4) * 0.5 + 0.5;
            heights[idx] = smooth * 0.65 + lenticel * 0.2;
            rough[idx] = 0.78 + (1 - smooth) * 0.12;

            const lum = 112 + (smooth - 0.5) * 26 - (1 - lenticel) * 12;
            data[p] = Math.round(lum * 1.01);
            data[p + 1] = Math.round(lum * 0.99);
            data[p + 2] = Math.round(lum * 0.95);
            data[p + 3] = 255;
          } else if (variant === 'pine') {
            // Scaly pine bark plates
            const plates = fbmPeriodic(u * 1.4, v * 0.7, 10, 3, 22.3);
            const crack = Math.abs(plates - 0.48) < 0.08 ? 0.2 : 1.0;
            const grain = periodicNoise(u, v, 32, 8.9);
            heights[idx] = plates * 0.6 * crack + grain * 0.2;
            rough[idx] = 0.84 + (1 - crack) * 0.12;

            const base = (88 + (plates - 0.5) * 34) * (0.55 + 0.45 * crack);
            data[p] = Math.round(base * 1.12);
            data[p + 1] = Math.round(base * 0.84);
            data[p + 2] = Math.round(base * 0.66);
            data[p + 3] = 255;
          } else {
            // Dark furrowed plum / maple bark
            const furrow = fbmPeriodic(u * 2.2, v * 0.5, 12, 3, 33.7);
            const grain = periodicNoise(u * 2, v, 30, 12.1);
            heights[idx] = furrow * 0.75 + grain * 0.25;
            rough[idx] = 0.86 + (1 - furrow) * 0.1;

            const lum = 58 + furrow * 34 + (grain - 0.5) * 12;
            data[p] = Math.round(lum * 1.08);
            data[p + 1] = Math.round(lum * 0.86);
            data[p + 2] = Math.round(lum * 0.72);
            data[p + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { repeatX, repeatY, srgb: true },
  );

  const strength = variant === 'bamboo' ? 1.4 : variant === 'magnolia' ? 1.2 : 2.8;
  const { normalMap, roughnessMap } = buildNormalAndRoughnessMaps(key, heights, rough, w, h, strength, repeatX, repeatY);
  const set = { map, normalMap, roughnessMap };
  staticSetCache.set(key, set);
  return set;
}

// ============================================================================
// 8. High-Res 512x512 Crisp Suzhou Lattice Fretwork (漏窗 / 格扇花格)
// ============================================================================

export function getLatticeTexture(
  pattern: LatticePattern,
  transparentBg = false,
): THREE.CanvasTexture {
  const key = `lattice_512_${pattern}_${transparentBg ? 'open' : 'paper'}`;
  return getOrMakeStaticTexture(
    key,
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      if (!transparentBg) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#efe8d7');
        g.addColorStop(1, '#dfd5be');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      const drawMotifStrokes = (strokeStyle: string, baseWidth: number, outerWidth: number) => {
        ctx.strokeStyle = strokeStyle;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Outer carved mortise border + inner bead molding
        ctx.lineWidth = outerWidth;
        ctx.strokeRect(14, 14, w - 28, h - 28);
        ctx.lineWidth = Math.max(4, baseWidth * 0.65);
        ctx.strokeRect(28, 28, w - 56, h - 56);

        ctx.lineWidth = baseWidth;

        if (pattern === 'ice_crack') {
          // 冰裂纹 — multi-shard polygonal cracked ice
          const pts: [number, number][] = [
            [28, 28], [256, 28], [484, 28],
            [28, 224], [148, 128], [312, 146], [484, 206],
            [116, 332], [268, 294], [392, 344],
            [28, 484], [220, 484], [484, 484],
            [196, 224], [362, 246],
          ];
          const edges: [number, number][] = [
            [0, 4], [1, 4], [1, 5], [2, 5],
            [3, 4], [4, 13], [13, 5], [5, 6],
            [3, 7], [4, 7], [13, 8], [14, 5], [6, 14],
            [7, 8], [8, 14], [14, 9], [6, 9],
            [7, 10], [7, 11], [8, 11], [8, 9], [9, 12], [11, 12], [13, 7],
          ];
          ctx.beginPath();
          for (const [a, b] of edges) {
            ctx.moveTo(pts[a][0], pts[a][1]);
            ctx.lineTo(pts[b][0], pts[b][1]);
          }
          ctx.stroke();
        } else if (pattern === 'begonia') {
          // 海棠纹 — interlocking 4-petal begonia blossoms & corner ribs
          const cx = w / 2;
          const cy = h / 2;
          const r = 92;
          const offsets: [number, number][] = [
            [cx - 64, cy],
            [cx + 64, cy],
            [cx, cy - 64],
            [cx, cy + 64],
          ];
          for (const [ox, oy] of offsets) {
            ctx.beginPath();
            ctx.arc(ox, oy, r, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(cx, cy, 38, 0, Math.PI * 2);
          ctx.moveTo(28, cy); ctx.lineTo(cx - 156, cy);
          ctx.moveTo(w - 28, cy); ctx.lineTo(cx + 156, cy);
          ctx.moveTo(cx, 28); ctx.lineTo(cx, cy - 156);
          ctx.moveTo(cx, h - 28); ctx.lineTo(cx, cy + 156);
          ctx.stroke();
        } else if (pattern === 'swastika') {
          // 万字纹 — continuous crisp interlocking fretwork grid
          const step = 114;
          for (let gx = 40; gx <= 390; gx += step) {
            for (let gy = 40; gy <= 390; gy += step) {
              const cx = gx + 48;
              const cy = gy + 48;
              const s = 40;
              ctx.beginPath();
              ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy);
              ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s);
              ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s, cy - s);
              ctx.moveTo(cx + s, cy); ctx.lineTo(cx + s, cy + s);
              ctx.moveTo(cx, cy + s); ctx.lineTo(cx - s, cy + s);
              ctx.moveTo(cx - s, cy); ctx.lineTo(cx - s, cy - s);
              ctx.stroke();
            }
          }
        } else if (pattern === 'octagonal') {
          // 八角锦 — concentric octagons + radiating ribs + corner framing
          const cx = w / 2;
          const cy = h / 2;
          for (const rad of [62, 128, 194]) {
            ctx.beginPath();
            for (let i = 0; i <= 8; i++) {
              const ang = (i * Math.PI) / 4 + Math.PI / 8;
              const px = cx + Math.cos(ang) * rad;
              const py = cy + Math.sin(ang) * rad;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4 + Math.PI / 8;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * 62, cy + Math.sin(ang) * 62);
            ctx.lineTo(cx + Math.cos(ang) * 224, cy + Math.sin(ang) * 224);
            ctx.stroke();
          }
        } else {
          // 菱花纹 (rhombus) — crisp diamond grid + inner petals
          const step = 91;
          for (let x = 28; x < w - 36; x += step) {
            for (let y = 28; y < h - 36; y += step) {
              ctx.beginPath();
              ctx.moveTo(x + step / 2, y);
              ctx.lineTo(x + step, y + step / 2);
              ctx.lineTo(x + step / 2, y + step);
              ctx.lineTo(x, y + step / 2);
              ctx.closePath();
              ctx.stroke();
            }
          }
          ctx.beginPath();
          ctx.moveTo(28, h / 2); ctx.lineTo(w - 28, h / 2);
          ctx.moveTo(w / 2, 28); ctx.lineTo(w / 2, h - 28);
          ctx.stroke();
        }
      };

      // Subtle dark carved bevel under-stroke + crisp light-catching main wood stroke
      if (transparentBg) {
        drawMotifStrokes('#2a2c30', 14, 18);
        drawMotifStrokes('#dcd6ca', 8, 10);
      } else {
        drawMotifStrokes('#3e271c', 12, 16);
      }
    },
    { repeatX: 1, repeatY: 1, srgb: true, clamp: true },
  );
}

// ============================================================================
// 9. Botanical Alpha-Tested Leaf & Blossom Sprays (256x256)
// ============================================================================

export function getPineNeedleTexture(): THREE.CanvasTexture {
  return getOrMakeStaticTexture(
    'botany_pine_needle_256',
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const clusters: [number, number, number][] = [
        [128, 175, 1.0],
        [78, 130, 0.85],
        [178, 132, 0.85],
        [128, 92, 0.92],
      ];
      for (const [cx, cy, sc] of clusters) {
        for (let i = 0; i < 34; i++) {
          const ang = -Math.PI * 0.92 + (i / 33) * Math.PI * 0.84;
          const len = (54 + ((i * 19) % 26)) * sc;
          ctx.strokeStyle = i % 3 === 0 ? '#d8e4d4' : '#f2f7f0';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
          ctx.stroke();
        }
      }
    },
    { srgb: true, clamp: true },
  );
}

export function getWillowFrondTexture(): THREE.CanvasTexture {
  return getOrMakeStaticTexture(
    'botany_willow_frond_256',
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // Multiple weeping willow whips with narrow pointed leaves
      const strands = [56, 128, 200];
      for (let s = 0; s < strands.length; s++) {
        const sx = strands[s];
        ctx.strokeStyle = '#d4e2c2';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx, 8);
        ctx.quadraticCurveTo(sx + (s - 1) * 8, 128, sx + (s - 1) * 4, 246);
        ctx.stroke();

        for (let y = 18; y < 238; y += 14) {
          const side = ((y / 14) % 2 === 0 ? 1 : -1) * (s % 2 === 0 ? 1 : -1);
          const bx = sx + (s - 1) * 4 * (y / 246);
          ctx.fillStyle = y % 28 === 0 ? '#e2edd4' : '#f6faef';
          ctx.beginPath();
          ctx.moveTo(bx, y);
          ctx.quadraticCurveTo(bx + side * 14, y + 10, bx + side * 18, y + 26);
          ctx.quadraticCurveTo(bx + side * 6, y + 16, bx, y);
          ctx.fill();
        }
      }
    },
    { srgb: true, clamp: true },
  );
}

export function getMapleLeafSprayTexture(): THREE.CanvasTexture {
  return getOrMakeStaticTexture(
    'botany_maple_spray_256',
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const drawPalmate = (cx: number, cy: number, scale: number, rot: number, tone: string) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.scale(scale, scale);
        ctx.fillStyle = tone;
        const lobes = [-1.15, -0.58, 0, 0.58, 1.15];
        for (const a of lobes) {
          const len = a === 0 ? 44 : Math.abs(a) < 0.7 ? 38 : 28;
          ctx.save();
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(-8, -len * 0.55, 0, -len);
          ctx.quadraticCurveTo(8, -len * 0.55, 0, 0);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      };

      const leaves: [number, number, number, number, string][] = [
        [128, 128, 1.15, 0.1, '#ffffff'],
        [72, 92, 0.95, -0.5, '#f0eded'],
        [184, 96, 0.95, 0.5, '#f5f2f2'],
        [82, 174, 0.9, -0.8, '#e8e5e5'],
        [176, 172, 0.9, 0.75, '#f2efef'],
        [128, 64, 0.85, 0.25, '#faf8f8'],
      ];
      for (const [lx, ly, sc, rot, tone] of leaves) {
        drawPalmate(lx, ly, sc, rot, tone);
      }
    },
    { srgb: true, clamp: true },
  );
}

export function getBambooLeafSprayTexture(): THREE.CanvasTexture {
  return getOrMakeStaticTexture(
    'botany_bamboo_spray_256',
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const nodes: [number, number, number[]][] = [
        [128, 54, [-0.95, -0.45, 0, 0.45, 0.95]],
        [84, 124, [-1.1, -0.55, 0.1, 0.65]],
        [172, 128, [-0.65, -0.1, 0.55, 1.1]],
        [128, 184, [-0.85, -0.25, 0.35, 0.9]],
      ];
      for (const [nx, ny, angles] of nodes) {
        for (let i = 0; i < angles.length; i++) {
          const ang = angles[i] + Math.PI * 0.5;
          const len = 56 + (i % 2) * 14;
          ctx.save();
          ctx.translate(nx, ny);
          ctx.rotate(ang - Math.PI * 0.5);
          ctx.fillStyle = i % 2 === 0 ? '#f6faf2' : '#e4eedc';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(9, len * 0.4, 0, len);
          ctx.quadraticCurveTo(-9, len * 0.4, 0, 0);
          ctx.fill();
          ctx.restore();
        }
      }
    },
    { srgb: true, clamp: true },
  );
}

export function getBananaLeafTexture(): THREE.CanvasTexture {
  return getOrMakeStaticTexture(
    'botany_banana_leaf_256',
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // Broad botanical banana blade silhouette with midrib and parallel veins
      ctx.fillStyle = '#f2f7ec';
      ctx.beginPath();
      ctx.moveTo(128, 8);
      ctx.bezierCurveTo(222, 42, 232, 184, 134, 248);
      ctx.lineTo(122, 248);
      ctx.bezierCurveTo(24, 184, 34, 42, 128, 8);
      ctx.closePath();
      ctx.fill();

      // Central midrib
      ctx.strokeStyle = '#d4e2c2';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(128, 14);
      ctx.lineTo(128, 246);
      ctx.stroke();

      // Lateral veins
      ctx.strokeStyle = 'rgba(130, 158, 102, 0.42)';
      ctx.lineWidth = 2;
      for (let y = 32; y < 228; y += 16) {
        ctx.beginPath();
        ctx.moveTo(128, y);
        ctx.quadraticCurveTo(175, y - 4, 212, y - 10);
        ctx.moveTo(128, y);
        ctx.quadraticCurveTo(81, y - 4, 44, y - 10);
        ctx.stroke();
      }
    },
    { srgb: true, clamp: true },
  );
}

export function getLotusPadTexture(): THREE.CanvasTexture {
  return getOrMakeStaticTexture(
    'botany_lotus_pad_256',
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const r = 116;

      // Wavy circular pad with V-shaped botanical notch
      ctx.fillStyle = '#f4f8ef';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let i = 0; i <= 48; i++) {
        const a = 0.22 + (i / 48) * (Math.PI * 2 - 0.44);
        const rad = r + Math.sin(a * 9) * 3.5;
        ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();

      // Radial lotus leaf veins
      ctx.strokeStyle = 'rgba(190, 212, 168, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = 0.28 + (i / 15) * (Math.PI * 2 - 0.56);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * (r * 0.9), cy + Math.sin(a) * (r * 0.9));
        ctx.stroke();
      }

      // Central light petiole scar
      ctx.fillStyle = '#e7eed2';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    },
    { srgb: true, clamp: true },
  );
}

// ============================================================================
// 10. Dynamic Refcounted LRU Plaque Texture Cache (max 64)
// ============================================================================

interface PlaqueCacheEntry {
  texture: THREE.CanvasTexture;
  refCount: number;
}

const PLAQUE_LRU_MAX = 64;
const plaqueLru = new Map<string, PlaqueCacheEntry>();
const evictedPlaques = new Map<string, PlaqueCacheEntry>();

function renderPlaqueTexture(clean: string): THREE.CanvasTexture {
  const canvas = createCanvas(512, 192);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const w = 512;
    const h = 192;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1e1612');
    bg.addColorStop(0.5, '#2b1e16');
    bg.addColorStop(1, '#17110d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#c89e52';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = 'rgba(212, 174, 98, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    const corners: [number, number][] = [
      [22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22],
    ];
    ctx.fillStyle = '#c89e52';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const len = clean.length;
    const fontSize = len <= 3 ? 86 : len <= 5 ? 70 : len <= 7 ? 54 : 42;
    ctx.font = `700 ${fontSize}px "Noto Serif SC", "Songti SC", "STSong", "KaiTi", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillText(clean, w / 2 + 2, h / 2 + 4);
    ctx.fillStyle = '#ebd08d';
    ctx.fillText(clean, w / 2, h / 2 + 1);

    ctx.fillStyle = '#a9382c';
    ctx.fillRect(34, h / 2 - 22, 22, 44);
    ctx.strokeStyle = '#f5e7c9';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, h / 2 - 20, 18, 40);
    ctx.fillStyle = '#f5e7c9';
    ctx.font = '700 13px "Noto Serif SC", serif';
    ctx.fillText('苏', 45, h / 2 - 8);
    ctx.fillText('园', 45, h / 2 + 10);
  }
  return finalizeTexture(canvas, { srgb: true, clamp: true });
}

export function acquirePlaqueTexture(text: string): {
  key: string;
  texture: THREE.CanvasTexture;
} {
  const clean = text.trim().slice(0, 10) || '清风雅集';
  const key = `plaque_${clean}`;

  const existing = plaqueLru.get(key);
  if (existing) {
    // Refresh LRU order
    plaqueLru.delete(key);
    existing.refCount += 1;
    plaqueLru.set(key, existing);
    return { key, texture: existing.texture };
  }

  const evicted = evictedPlaques.get(key);
  if (evicted) {
    evictedPlaques.delete(key);
    evicted.refCount += 1;
    plaqueLru.set(key, evicted);
    evictPlaqueOverflow();
    return { key, texture: evicted.texture };
  }

  const texture = renderPlaqueTexture(clean);
  plaqueLru.set(key, { texture, refCount: 1 });
  evictPlaqueOverflow();
  return { key, texture };
}

function evictPlaqueOverflow() {
  while (plaqueLru.size > PLAQUE_LRU_MAX) {
    const oldest = plaqueLru.entries().next();
    if (oldest.done) break;
    const [oldKey, entry] = oldest.value;
    plaqueLru.delete(oldKey);
    if (entry.refCount <= 0) {
      entry.texture.dispose();
    } else {
      evictedPlaques.set(oldKey, entry);
    }
  }
}

export function releasePlaqueTexture(key: string): void {
  const active = plaqueLru.get(key);
  if (active) {
    active.refCount = Math.max(0, active.refCount - 1);
    return;
  }
  const evicted = evictedPlaques.get(key);
  if (evicted) {
    evicted.refCount = Math.max(0, evicted.refCount - 1);
    if (evicted.refCount <= 0) {
      evicted.texture.dispose();
      evictedPlaques.delete(key);
    }
  }
}

export function getPlaqueTexture(text: string): THREE.CanvasTexture {
  return acquirePlaqueTexture(text).texture;
}

// ============================================================================
// 11. Dynamic Refcounted LRU Vertical Couplet Texture Cache (楹联, max 64)
// ============================================================================

const COUPLET_LRU_MAX = 64;
const coupletLru = new Map<string, PlaqueCacheEntry>();
const evictedCouplets = new Map<string, PlaqueCacheEntry>();

function renderCoupletTexture(
  clean: string,
  side: 'upper' | 'lower',
): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Dark lacquered cedar / nanmu wood board base
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#180f0a');
    bg.addColorStop(0.25, '#2b1b12');
    bg.addColorStop(0.5, '#352217');
    bg.addColorStop(0.75, '#291910');
    bg.addColorStop(1, '#160d08');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical cedar wood grain streaks
    ctx.strokeStyle = 'rgba(255, 214, 162, 0.045)';
    ctx.lineWidth = 1.5;
    for (let x = 10; x < w - 10; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.quadraticCurveTo(x + ((x % 2 === 0 ? 1 : -1) * 3), h * 0.5, x, h - 8);
      ctx.stroke();
    }

    // Carved gold/ochre outer & inner border molding
    ctx.strokeStyle = '#b98b44';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = 'rgba(218, 178, 102, 0.52)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(13, 13, w - 26, h - 26);

    // Corner brass/gold studs
    const corners: [number, number][] = [
      [14, 14],
      [w - 14, 14],
      [14, h - 14],
      [w - 14, h - 14],
    ];
    ctx.fillStyle = '#c89b50';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top-to-bottom carved gold/ochre calligraphy characters
    const chars = Array.from(clean);
    const count = Math.max(1, chars.length);
    const topPad = 36;
    const botPad = 48;
    const availH = h - topPad - botPad;
    const stepY = availH / count;
    const fontSize = Math.max(24, Math.min(54, Math.floor(stepY * 0.82)));

    ctx.font = `700 ${fontSize}px "Noto Serif SC", "Songti SC", "STSong", "KaiTi", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < chars.length; i++) {
      const cy = topPad + (i + 0.5) * stepY;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillText(chars[i], w / 2 + 1.8, cy + 2.2);
      ctx.fillStyle = '#e8c982';
      ctx.fillText(chars[i], w / 2, cy);
    }

    // Subtle vermilion artist seal on the lower scroll
    if (side === 'lower') {
      ctx.fillStyle = '#9e3328';
      ctx.fillRect(w / 2 - 11, h - 38, 22, 18);
      ctx.strokeStyle = '#f2e0be';
      ctx.lineWidth = 1;
      ctx.strokeRect(w / 2 - 9.5, h - 36.5, 19, 15);
      ctx.fillStyle = '#f2e0be';
      ctx.font = '700 10px "Noto Serif SC", serif';
      ctx.fillText('印', w / 2, h - 28.5);
    }
  }
  return finalizeTexture(canvas, { srgb: true, clamp: true });
}

export function acquireCoupletTexture(
  text: string,
  side: 'upper' | 'lower',
): { key: string; texture: THREE.CanvasTexture } {
  const clean = text.replace(/\s+/g, '').slice(0, 12) || (side === 'upper' ? '清风明月' : '流水高山');
  const key = `couplet_${side}_${clean}`;

  const existing = coupletLru.get(key);
  if (existing) {
    coupletLru.delete(key);
    existing.refCount += 1;
    coupletLru.set(key, existing);
    return { key, texture: existing.texture };
  }

  const evicted = evictedCouplets.get(key);
  if (evicted) {
    evictedCouplets.delete(key);
    evicted.refCount += 1;
    coupletLru.set(key, evicted);
    evictCoupletOverflow();
    return { key, texture: evicted.texture };
  }

  const texture = renderCoupletTexture(clean, side);
  coupletLru.set(key, { texture, refCount: 1 });
  evictCoupletOverflow();
  return { key, texture };
}

function evictCoupletOverflow() {
  while (coupletLru.size > COUPLET_LRU_MAX) {
    const oldest = coupletLru.entries().next();
    if (oldest.done) break;
    const [oldKey, entry] = oldest.value;
    coupletLru.delete(oldKey);
    if (entry.refCount <= 0) {
      entry.texture.dispose();
    } else {
      evictedCouplets.set(oldKey, entry);
    }
  }
}

export function releaseCoupletTexture(key: string): void {
  const active = coupletLru.get(key);
  if (active) {
    active.refCount = Math.max(0, active.refCount - 1);
    return;
  }
  const evicted = evictedCouplets.get(key);
  if (evicted) {
    evicted.refCount = Math.max(0, evicted.refCount - 1);
    if (evicted.refCount <= 0) {
      evicted.texture.dispose();
      evictedCouplets.delete(key);
    }
  }
}
