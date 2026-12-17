/**
 * Photorealistic 3D Botanical Foliage, Sculpted Wood Skeletons & Groundcover Engine
 * for 「苏州园林博览馆」 (Suzhou Classical Gardens Museum).
 *
 * Engineering Principles:
 * - ZERO solid geometric canopy spheres (Icosahedron / Sphere / Dodecahedron).
 * - Smooth parallel-transport tapered curved branches with flared buttress roots (板根)
 *   merged into 1 draw call per tree skeleton.
 * - SpeedTree / Ghost-of-Tsushima volumetric foliage clouds:
 *   80–170 curved 2×2 alpha-tested 512×512 botanical spray cards per crown,
 *   dome-transferred spherical normals (78% radial + 22% up) for seamless sunlit
 *   volumetric shading, and baked linear per-vertex canopy AO + sunlit rim lighting.
 * - BFS RGB edge-bleed dilation across all alpha-tested 512×512 textures to eliminate
 *   black/white mipmap halos at every camera distance.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GardenElement } from '../types/blueprint';

export interface RealisticFloraHelpers {
  createBarkMaterial: (kind: 'pine' | 'dark' | 'bamboo' | 'magnolia') => THREE.MeshStandardMaterial;
  createSnowMaterial: () => THREE.MeshStandardMaterial;
  markWettable: <T extends THREE.MeshStandardMaterial>(mat: T, minRough?: number) => T;
}

type StructuralPartName = 'roof' | 'timber' | 'lattice' | 'foundation';
type WindKind = 'willow_strand' | 'bamboo_sway' | 'canopy_sway' | 'banana_sway' | 'lotus_sway';

interface StructuralGroups {
  root: THREE.Group;
  roof: THREE.Group;
  timber: THREE.Group;
  lattice: THREE.Group;
  foundation: THREE.Group;
}

// ============================================================================
// 1. Deterministic PRNG, Container & Geometry Utilities
// ============================================================================

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedVal: number): () => number {
  let a = (Math.floor(seedVal * 1664525) ^ 0x9e3779b9) >>> 0;
  if (a === 0) a = 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createStructuralContainer(): StructuralGroups {
  const root = new THREE.Group();
  root.userData.plaqueKeys = [];
  root.userData.coupletKeys = [];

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
  };
}

function tagFoliage<T extends THREE.Object3D>(obj: T, role: string): T {
  obj.userData.foliageRole = role;
  return obj;
}

function tagWindSway<T extends THREE.Object3D>(
  obj: T,
  kind: WindKind,
  phase: number,
  amp = 1.0,
): T {
  obj.userData.windSway = {
    kind,
    phase,
    amp,
    baseRotX: obj.rotation.x,
    baseRotZ: obj.rotation.z,
    basePosY: obj.position.y,
  };
  return obj;
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function ensureIndexedWithAttrs(
  geo: THREE.BufferGeometry,
  needsColor: boolean,
): THREE.BufferGeometry {
  if (!geo.hasAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const vCount = geo.attributes.position.count;
  if (!geo.hasAttribute('uv')) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
  }
  if (needsColor && !geo.hasAttribute('color')) {
    const colors = new Float32Array(vCount * 3);
    colors.fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  if (!geo.index) {
    const indices = new Uint32Array(vCount);
    for (let i = 0; i < vCount; i++) indices[i] = i;
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
  }
  return geo;
}

/**
 * Safely merges an array of BufferGeometries into a single indexed BufferGeometry
 * and disposes all temporary input geometries.
 */
function mergeIndexedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 0) {
    const empty = new THREE.BufferGeometry();
    empty.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
    empty.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(0), 3));
    empty.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(0), 2));
    return empty;
  }
  if (geos.length === 1) {
    return geos[0];
  }

  let anyColor = false;
  for (const g of geos) {
    if (g.hasAttribute('color')) {
      anyColor = true;
      break;
    }
  }

  const normalized: THREE.BufferGeometry[] = [];
  for (const g of geos) {
    ensureIndexedWithAttrs(g, anyColor);
    // Strip extra attributes beyond position/normal/uv/(color) so mergeGeometries never fails
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv' && !(anyColor && key === 'color')) {
        g.deleteAttribute(key);
      }
    }
    normalized.push(g);
  }

  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();

  if (!merged) {
    const fallback = new THREE.BufferGeometry();
    fallback.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
    fallback.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(0), 3));
    fallback.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(0), 2));
    return fallback;
  }
  return merged;
}

function translateGeometry(geo: THREE.BufferGeometry, dx: number, dy: number, dz: number): void {
  geo.translate(dx, dy, dz);
}

// ============================================================================
// 2. High-Resolution 512×512 Botanical Texture Painters & Mipmap Halo Fix
// ============================================================================

const floraTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Single-pass O(N) multi-source BFS RGB edge-bleed dilation.
 * Copies nearest opaque leaf pixel RGB into every alpha=0 pixel (leaving alpha untouched)
 * so WebGL bilinear filtering & mipmap downsampling NEVER bleed black or white halos!
 */
function dilateAlphaEdges(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Seed BFS from all solid/semi-solid botanical pixels (alpha >= 28)
  for (let i = 0; i < total; i++) {
    const a = data[i * 4 + 3];
    if (a >= 28) {
      visited[i] = 1;
      queue[tail++] = i;
    }
  }

  if (tail === 0) return;

  const dx = [1, -1, 0, 0];
  const dy = [0, 0, 1, -1];

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    const srcOff = idx * 4;
    const r = data[srcOff];
    const g = data[srcOff + 1];
    const b = data[srcOff + 2];

    for (let k = 0; k < 4; k++) {
      const nx = x + dx[k];
      const ny = y + dy[k];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;
      const dstOff = nIdx * 4;
      data[dstOff] = r;
      data[dstOff + 1] = g;
      data[dstOff + 2] = b;
      // Preserve data[dstOff + 3] (alpha stays 0 or original soft edge)
      queue[tail++] = nIdx;
    }
  }

  ctx.putImageData(img, 0, 0);
}

function getOrPaintFloraTexture(
  key: string,
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const cached = floraTextureCache.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') {
    const dummy = new THREE.CanvasTexture();
    floraTextureCache.set(key, dummy);
    return dummy;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    paint(ctx, width, height);
    dilateAlphaEdges(ctx, width, height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  floraTextureCache.set(key, tex);
  return tex;
}

/** Luminance-calibrated neutral-botanical RGB string (0.72–1.00 sRGB range for seasonal tinting) */
function botanicalTone(lum: number, warmShift = 0): string {
  const c = clamp(lum, 0.35, 1.0);
  const r = Math.round(clamp(c + warmShift * 0.045, 0, 1) * 255);
  const g = Math.round(clamp(c + 0.014 + warmShift * 0.015, 0, 1) * 255);
  const b = Math.round(clamp(c - 0.032 - warmShift * 0.045, 0, 1) * 255);
  return `rgb(${r},${g},${b})`;
}

/** Draws a curved tapering narrow willow or bamboo lanceolate leaf blade */
function drawLanceolateLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  width: number,
  bend: number,
  lum: number,
  warmShift: number,
  veinBoost = 0.07,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, 0, len, bend);
  grad.addColorStop(0, botanicalTone(lum - 0.07, warmShift - 0.2));
  grad.addColorStop(0.55, botanicalTone(lum, warmShift));
  grad.addColorStop(1, botanicalTone(lum + 0.06, warmShift + 0.35));

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.28, -width * 0.58 + bend * 0.25, len * 0.68, -width * 0.34 + bend * 0.72, len, bend);
  ctx.bezierCurveTo(len * 0.68, width * 0.36 + bend * 0.72, len * 0.28, width * 0.56 + bend * 0.25, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Subtle dark underside rim + pale central midrib vein
  ctx.strokeStyle = botanicalTone(lum - 0.13, warmShift - 0.3);
  ctx.lineWidth = Math.max(0.7, width * 0.08);
  ctx.stroke();

  ctx.strokeStyle = botanicalTone(Math.min(1.0, lum + veinBoost), warmShift + 0.2);
  ctx.lineWidth = Math.max(0.8, width * 0.11);
  ctx.beginPath();
  ctx.moveTo(len * 0.05, 0);
  ctx.quadraticCurveTo(len * 0.52, bend * 0.45, len * 0.92, bend * 0.92);
  ctx.stroke();

  ctx.restore();
}

/** Draws a woody fine twig stroke */
function drawWoodTwig(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  wStart: number,
  wEnd: number,
  color = 'rgb(122, 112, 96)',
): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  for (let i = 0; i < pts.length - 1; i++) {
    const t = i / Math.max(1, pts.length - 2);
    ctx.lineWidth = lerp(wStart, wEnd, t);
    ctx.beginPath();
    ctx.moveTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Shared botanical weeping-willow shoot renderer used by BOTH willow textures so
 * upper-bough shoots and cascading fountain arches speak the EXACT same slender
 * Salix babylonica leaf language (identical leaf scale, curvature, stem color & luminance).
 */
function paintWillowShoot(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  opts: {
    stemWStart: number;
    stemWEnd: number;
    stemColor: string;
    leafCount: number;
    lenMin: number;
    lenMax: number;
    widthMin: number;
    widthMax: number;
    lum: number;
    warm: number;
    rng: () => number;
    sparseBottom?: boolean;
    droopBias?: number;
  },
): void {
  drawWoodTwig(ctx, pts, opts.stemWStart, opts.stemWEnd, opts.stemColor);
  const droopBias = opts.droopBias ?? 0.72;
  for (let i = 0; i < opts.leafCount; i++) {
    const t = (i + 0.35) / opts.leafCount;
    if (opts.sparseBottom && t > 0.84 && opts.rng() < 0.28) continue;

    const f = t * (pts.length - 1);
    const idx = Math.min(pts.length - 2, Math.floor(f));
    const sub = f - idx;
    const bx = lerp(pts[idx][0], pts[idx + 1][0], sub);
    const by = lerp(pts[idx][1], pts[idx + 1][1], sub);
    const dirAng = Math.atan2(pts[idx + 1][1] - pts[idx][1], pts[idx + 1][0] - pts[idx][0]);

    const side = i % 2 === 0 ? 1 : -1;
    const tangentLeafAng = dirAng + side * (0.34 + opts.rng() * 0.34);
    const hangAng = Math.PI * 0.5 + side * (0.22 + opts.rng() * 0.38);
    const leafAng = lerp(tangentLeafAng, hangAng, droopBias);

    const taper = lerp(1.04, 0.66, t);
    const len = lerp(opts.lenMin, opts.lenMax, opts.rng()) * taper;
    const width = lerp(opts.widthMin, opts.widthMax, opts.rng()) * lerp(1.04, 0.74, t);
    const bend = -side * (6 + opts.rng() * 10);

    drawLanceolateLeaf(
      ctx,
      bx,
      by,
      leafAng,
      len,
      width,
      bend,
      opts.lum + (opts.rng() - 0.5) * 0.055,
      opts.warm + (opts.rng() - 0.5) * 0.2,
    );
  }
}

/**
 * 1. willow_crown_512: Airy, feathery drooping narrow-leaf willow twiglets for subtle
 * inner-bough accents ONLY — matches willow_drape_512 leaf proportions & luminance 1:1
 * (zero chunky broadleaf bush look!).
 */
function getWillowCrownTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('willow_crown_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(109.4);

    // 6 graceful arching-over willow twiglets fanning gently from upper-center & drooping cleanly
    const shoots: Array<{ pts: Array<[number, number]>; pass: number }> = [];
    for (let s = 0; s < 6; s++) {
      const side = (s / 5) * 2 - 1; // -1 .. +1
      const sx = w * (0.5 + side * 0.08 + (rng() - 0.5) * 0.04);
      const sy = h * (0.18 + Math.abs(side) * 0.07 + rng() * 0.04);
      const reachX = side * w * (0.28 + rng() * 0.14);
      const riseY = -h * (0.08 + (1 - Math.abs(side)) * 0.07);
      const dropY = h * (0.52 + (1 - Math.abs(side) * 0.45) * 0.24 + rng() * 0.06);
      const pts: Array<[number, number]> = [];
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = sx + reachX * Math.pow(t, 0.72) + Math.sin(t * Math.PI * 1.5 + s) * 8;
        const py = sy + riseY * Math.sin(t * Math.PI * 0.75) + dropY * Math.pow(t, 1.35);
        pts.push([px, py]);
      }
      shoots.push({ pts, pass: s % 3 });
    }

    for (let pass = 0; pass < 3; pass++) {
      const lum = pass === 0 ? 0.80 : pass === 1 ? 0.89 : 0.96;
      const warm = pass === 0 ? -0.22 : pass === 1 ? 0.08 : 0.34;
      const stemColor = pass === 0 ? 'rgb(138,144,108)' : pass === 1 ? 'rgb(164,172,128)' : 'rgb(188,196,150)';
      for (const sh of shoots) {
        if (sh.pass !== pass) continue;
        paintWillowShoot(ctx, sh.pts, {
          stemWStart: 3.4,
          stemWEnd: 1.1,
          stemColor,
          leafCount: 18,
          lenMin: 40,
          lenMax: 64,
          widthMin: 9.5,
          widthMax: 13.5,
          lum,
          warm,
          rng,
          sparseBottom: true,
          droopBias: 0.65,
        });
      }
    }
  });
}

/**
 * 2. willow_drape_512 (512×1024 aspect-true vertical fountain curtain):
 * Lush, luminous, airy cascading Salix babylonica weeping willow shoots with feathery
 * arch-crest foliage at top and organically staggered wispy trailing tips below.
 */
function getWillowDrapeTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('willow_drape_512', 512, 1024, (ctx, w, h) => {
    const rng = createRng(211.7);

    // 10 delicate cascading weeping shoots emerging smoothly near arch crest & fanning down
    const shootCount = 10;
    interface ShootSpec {
      pts: Array<[number, number]>;
      depth: number;
      startY: number;
      endY: number;
    }
    const shoots: ShootSpec[] = [];

    for (let s = 0; s < shootCount; s++) {
      const frac = (s + 0.5) / shootCount;
      const distCenter = Math.abs(frac - 0.5) * 2; // 0 center .. 1 outer
      const topX = w * (0.28 + frac * 0.44 + (rng() - 0.5) * 0.04);
      const startY = h * (0.015 + distCenter * 0.065 + rng() * 0.025);
      const spreadX = (frac - 0.5) * w * 0.62 + (rng() - 0.5) * 24;
      // Staggered organic hanging lengths (feathery ragged tips — NEVER a straight cutoff!)
      const centerBoost = 1 - distCenter * 0.66;
      const endY = h * (0.60 + centerBoost * 0.30 + rng() * 0.08);
      const waveAmp = 10 + rng() * 14;
      const waveFreq = 1.3 + rng() * 1.1;
      const wavePhase = rng() * Math.PI * 2;

      const pts: Array<[number, number]> = [];
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px =
          topX +
          spreadX * Math.pow(t, 0.58) +
          Math.sin(t * Math.PI * waveFreq + wavePhase) * waveAmp * t;
        const py = lerp(startY, endY, t);
        pts.push([px, py]);
      }
      shoots.push({ pts, depth: s % 3, startY, endY });
    }

    // Draw back-to-front in identical luminous range (0.80–0.96) as willow_crown_512!
    for (let pass = 0; pass < 3; pass++) {
      const lum = pass === 0 ? 0.80 : pass === 1 ? 0.89 : 0.96;
      const warm = pass === 0 ? -0.22 : pass === 1 ? 0.08 : 0.34;
      const stemColor = pass === 0 ? 'rgb(138,144,108)' : pass === 1 ? 'rgb(164,172,128)' : 'rgb(188,196,150)';

      for (const shoot of shoots) {
        if (shoot.depth !== pass) continue;
        const spanRatio = (shoot.endY - shoot.startY) / h;
        const leafCount = Math.floor(38 + spanRatio * 24);
        paintWillowShoot(ctx, shoot.pts, {
          stemWStart: 4.0,
          stemWEnd: 1.2,
          stemColor,
          leafCount,
          lenMin: 46,
          lenMax: 78,
          widthMin: 11.5,
          widthMax: 16.5,
          lum,
          warm,
          rng,
          sparseBottom: true,
          droopBias: 0.76,
        });

        // Delicate secondary weeping spur off mid-upper arch for airy horizontal bridging
        if (pass !== 0) {
          const spurIdx = Math.floor(shoot.pts.length * (0.14 + rng() * 0.22));
          const [sx, sy] = shoot.pts[spurIdx];
          const sSide = rng() < 0.5 ? -1 : 1;
          const spurPts: Array<[number, number]> = [
            [sx, sy],
            [sx + sSide * 26, sy + 88],
            [sx + sSide * 34, sy + 215],
          ];
          paintWillowShoot(ctx, spurPts, {
            stemWStart: 2.5,
            stemWEnd: 1.0,
            stemColor,
            leafCount: 13,
            lenMin: 38,
            lenMax: 60,
            widthMin: 10.0,
            widthMax: 14.5,
            lum,
            warm,
            rng,
            sparseBottom: true,
            droopBias: 0.72,
          });
        }
      }
    }
  });
}

/** 3. pine_cluster_512: Radiating Japanese/Suzhou black-pine needle starburst fans on woody shoots */
function getPineClusterTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('pine_cluster_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(307.3);

    // Gnarled short woody pine shoots branching upward/outward from lower center
    const shoots: Array<{ cx: number; cy: number; baseAng: number; radius: number; layer: number }> = [];
    const originX = w * 0.5;
    const originY = h * 0.72;

    const branchEnds: Array<[number, number]> = [
      [w * 0.5, h * 0.28],
      [w * 0.26, h * 0.38],
      [w * 0.74, h * 0.36],
      [w * 0.18, h * 0.56],
      [w * 0.82, h * 0.55],
      [w * 0.36, h * 0.52],
      [w * 0.64, h * 0.50],
      [w * 0.48, h * 0.44],
      [w * 0.31, h * 0.24],
      [w * 0.69, h * 0.25],
      [w * 0.50, h * 0.62],
      [w * 0.23, h * 0.47],
      [w * 0.77, h * 0.47],
      [w * 0.40, h * 0.33],
      [w * 0.60, h * 0.33],
      [w * 0.32, h * 0.64],
      [w * 0.68, h * 0.63],
    ];

    // Draw dark woody shoot skeleton first
    for (const [ex, ey] of branchEnds) {
      const mx = lerp(originX, ex, 0.5) + (rng() - 0.5) * 20;
      const my = lerp(originY, ey, 0.5) + (rng() - 0.5) * 16;
      drawWoodTwig(ctx, [[originX, originY], [mx, my], [ex, ey]], 7.5, 3.0, 'rgb(112, 96, 80)');
    }

    // Build 22 pine fascicle rosette centers
    for (let i = 0; i < branchEnds.length; i++) {
      const [bx, by] = branchEnds[i];
      const ang = Math.atan2(by - originY, bx - originX);
      shoots.push({
        cx: bx,
        cy: by,
        baseAng: ang,
        radius: 52 + rng() * 24,
        layer: i % 3,
      });
    }

    // Paint pine needle starburst rosettes in 3 depth layers
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 3; pass++) {
      const lum = pass === 0 ? 0.71 : pass === 1 ? 0.84 : 0.95;
      const warm = pass === 0 ? -0.35 : pass === 1 ? 0.0 : 0.35;

      for (const sh of shoots) {
        if (pass === 0 || sh.layer === pass || (pass === 2 && sh.layer === 1)) {
          const needleCount = pass === 0 ? 36 : 28;
          const fanSpan = Math.PI * 1.54;
          for (let n = 0; n < needleCount; n++) {
            const nf = n / Math.max(1, needleCount - 1) - 0.5;
            const ang = sh.baseAng + nf * fanSpan + (rng() - 0.5) * 0.14;
            const len = sh.radius * (0.68 + rng() * 0.52) * (pass === 2 ? 0.88 : 1.0);
            const curve = (rng() - 0.5) * 10;
            const x2 = sh.cx + Math.cos(ang) * len;
            const y2 = sh.cy + Math.sin(ang) * len;
            const mx = sh.cx + Math.cos(ang) * len * 0.52 - Math.sin(ang) * curve;
            const my = sh.cy + Math.sin(ang) * len * 0.52 + Math.cos(ang) * curve;

            const grad = ctx.createLinearGradient(sh.cx, sh.cy, x2, y2);
            grad.addColorStop(0, botanicalTone(lum - 0.08, warm - 0.2));
            grad.addColorStop(0.55, botanicalTone(lum, warm));
            grad.addColorStop(1, botanicalTone(Math.min(1.0, lum + 0.06), warm + 0.25));

            ctx.strokeStyle = grad;
            ctx.lineWidth = pass === 0 ? 4.2 : pass === 1 ? 3.5 : 2.9;
            ctx.beginPath();
            ctx.moveTo(sh.cx, sh.cy);
            ctx.quadraticCurveTo(mx, my, x2, y2);
            ctx.stroke();
          }

          // Pale woody needle-sheath bud at rosette core
          if (pass === 1) {
            ctx.fillStyle = 'rgb(142, 126, 102)';
            ctx.beginPath();
            ctx.arc(sh.cx, sh.cy, 4.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  });
}

/** Draws a sharp 7-lobed Japanese/Jiangnan maple leaf (鸡爪槭 / Acer palmatum) */
function drawPalmateMapleLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rot: number,
  radius: number,
  lum: number,
  warmShift: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // 7 palmate lobes: [angleDeg, relativeLen, lobeWidth]
  const lobes: Array<[number, number, number]> = [
    [-112, 0.44, 0.14],
    [-70, 0.72, 0.17],
    [-33, 0.90, 0.18],
    [0, 1.04, 0.19],
    [33, 0.90, 0.18],
    [70, 0.72, 0.17],
    [112, 0.44, 0.14],
  ];

  const grad = ctx.createRadialGradient(0, radius * 0.05, radius * 0.06, 0, -radius * 0.2, radius * 1.15);
  grad.addColorStop(0, botanicalTone(lum - 0.08, warmShift - 0.25));
  grad.addColorStop(0.55, botanicalTone(lum, warmShift));
  grad.addColorStop(1, botanicalTone(Math.min(1.0, lum + 0.07), warmShift + 0.4));

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, radius * 0.14);

  for (let i = 0; i < lobes.length; i++) {
    const [deg, relLen, lobeW] = lobes[i];
    const ang = ((deg - 90) * Math.PI) / 180;
    const tipX = Math.cos(ang) * radius * relLen;
    const tipY = Math.sin(ang) * radius * relLen;

    const leftAng = ang - lobeW * 1.25;
    const rightAng = ang + lobeW * 1.25;
    const shoulder = radius * relLen * 0.56;
    const notchR = radius * 0.26;

    const lX = Math.cos(leftAng) * shoulder;
    const lY = Math.sin(leftAng) * shoulder;
    const rX = Math.cos(rightAng) * shoulder;
    const rY = Math.sin(rightAng) * shoulder;

    if (i === 0) {
      ctx.lineTo(lX * 0.65, lY * 0.65);
    }
    ctx.quadraticCurveTo(lX, lY, tipX, tipY);
    ctx.quadraticCurveTo(rX, rY, Math.cos(ang + 0.34) * notchR, Math.sin(ang + 0.34) * notchR);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = botanicalTone(lum - 0.12, warmShift - 0.2);
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // Delicate radiating palmate veins from base into each lobe tip
  ctx.strokeStyle = botanicalTone(Math.min(1.0, lum + 0.06), warmShift + 0.25);
  ctx.lineWidth = 1.15;
  for (const [deg, relLen] of lobes) {
    const ang = ((deg - 90) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(0, radius * 0.06);
    ctx.lineTo(Math.cos(ang) * radius * relLen * 0.86, Math.sin(ang) * radius * relLen * 0.86);
    ctx.stroke();
  }

  ctx.restore();
}

/** 4. maple_spray_512: Branched forked twig with 18 sharp 7-lobed Japanese maple leaves */
function getMapleSprayTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('maple_spray_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(409.1);

    // Delicate dark forked horizontal Japanese maple twiglet
    const stemPts: Array<[number, number]> = [
      [w * 0.48, h * 0.90],
      [w * 0.49, h * 0.65],
      [w * 0.46, h * 0.42],
      [w * 0.50, h * 0.22],
    ];
    const leftFork: Array<[number, number]> = [
      [w * 0.49, h * 0.65],
      [w * 0.32, h * 0.52],
      [w * 0.19, h * 0.36],
    ];
    const rightFork: Array<[number, number]> = [
      [w * 0.48, h * 0.58],
      [w * 0.67, h * 0.48],
      [w * 0.81, h * 0.34],
    ];
    const leftLow: Array<[number, number]> = [
      [w * 0.48, h * 0.74],
      [w * 0.28, h * 0.68],
    ];
    const rightLow: Array<[number, number]> = [
      [w * 0.49, h * 0.72],
      [w * 0.72, h * 0.66],
    ];

    const leafPlacements: Array<{
      x: number;
      y: number;
      rot: number;
      r: number;
      layer: number;
      px: number;
      py: number;
    }> = [
      // Back shadow layer
      { x: 0.38, y: 0.50, rot: -0.45, r: 78, layer: 0, px: 0.47, py: 0.56 },
      { x: 0.61, y: 0.52, rot: 0.55, r: 76, layer: 0, px: 0.51, py: 0.58 },
      { x: 0.49, y: 0.36, rot: 0.08, r: 80, layer: 0, px: 0.48, py: 0.45 },
      { x: 0.32, y: 0.66, rot: -1.05, r: 66, layer: 0, px: 0.42, py: 0.70 },
      { x: 0.68, y: 0.65, rot: 1.02, r: 68, layer: 0, px: 0.56, py: 0.68 },
      // Mid layer
      { x: 0.24, y: 0.44, rot: -0.82, r: 74, layer: 1, px: 0.32, py: 0.51 },
      { x: 0.76, y: 0.42, rot: 0.86, r: 74, layer: 1, px: 0.68, py: 0.48 },
      { x: 0.36, y: 0.26, rot: -0.32, r: 70, layer: 1, px: 0.44, py: 0.35 },
      { x: 0.64, y: 0.27, rot: 0.38, r: 72, layer: 1, px: 0.54, py: 0.35 },
      { x: 0.48, y: 0.64, rot: -0.15, r: 66, layer: 1, px: 0.49, py: 0.72 },
      { x: 0.21, y: 0.58, rot: -1.22, r: 60, layer: 1, px: 0.30, py: 0.63 },
      { x: 0.79, y: 0.56, rot: 1.18, r: 62, layer: 1, px: 0.70, py: 0.61 },
      // Sunlit front layer
      { x: 0.50, y: 0.19, rot: 0.04, r: 72, layer: 2, px: 0.49, py: 0.28 },
      { x: 0.32, y: 0.39, rot: -0.52, r: 74, layer: 2, px: 0.40, py: 0.48 },
      { x: 0.67, y: 0.38, rot: 0.48, r: 74, layer: 2, px: 0.58, py: 0.47 },
      { x: 0.48, y: 0.48, rot: 0.16, r: 76, layer: 2, px: 0.48, py: 0.58 },
      { x: 0.20, y: 0.32, rot: -0.74, r: 58, layer: 2, px: 0.28, py: 0.41 },
      { x: 0.80, y: 0.30, rot: 0.76, r: 58, layer: 2, px: 0.72, py: 0.39 },
    ];

    for (let pass = 0; pass < 3; pass++) {
      if (pass === 1) {
        drawWoodTwig(ctx, stemPts, 5.5, 2.2, 'rgb(112, 98, 86)');
        drawWoodTwig(ctx, leftFork, 3.8, 1.6, 'rgb(116, 102, 88)');
        drawWoodTwig(ctx, rightFork, 3.8, 1.6, 'rgb(116, 102, 88)');
        drawWoodTwig(ctx, leftLow, 3.0, 1.4, 'rgb(116, 102, 88)');
        drawWoodTwig(ctx, rightLow, 3.0, 1.4, 'rgb(116, 102, 88)');
      }

      const lum = pass === 0 ? 0.74 : pass === 1 ? 0.85 : 0.95;
      const warm = pass === 0 ? -0.3 : pass === 1 ? 0.1 : 0.5;
      for (const lp of leafPlacements) {
        if (lp.layer !== pass) continue;
        // Fine petiole connecting twig to maple leaf base
        drawWoodTwig(ctx, [[lp.px * w, lp.py * h], [lp.x * w, lp.y * h]], 1.8, 1.1, 'rgb(138, 118, 100)');
        drawPalmateMapleLeaf(
          ctx,
          lp.x * w,
          lp.y * h,
          lp.rot + (rng() - 0.5) * 0.12,
          lp.r * (0.94 + rng() * 0.12),
          lum + (rng() - 0.5) * 0.05,
          warm + (rng() - 0.5) * 0.22,
        );
      }
    }
  });
}

/** Draws a glossy elliptic/obovate broadleaf blade with midrib fold & pinnate veins */
function drawBroadleafBlade(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  width: number,
  lum: number,
  warmShift: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Upper half (slightly brighter sunlit fold)
  ctx.fillStyle = botanicalTone(Math.min(1.0, lum + 0.04), warmShift + 0.2);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, -width * 0.56, len * 0.72, -width * 0.52, len, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  // Lower half (subtle shadow crease across midrib)
  ctx.fillStyle = botanicalTone(lum - 0.05, warmShift - 0.2);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, width * 0.56, len * 0.72, width * 0.52, len, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  // Crisp botanical margin outline
  ctx.strokeStyle = botanicalTone(lum - 0.13, warmShift - 0.25);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, -width * 0.56, len * 0.72, -width * 0.52, len, 0);
  ctx.bezierCurveTo(len * 0.72, width * 0.52, len * 0.25, width * 0.56, 0, 0);
  ctx.stroke();

  // Central midrib + curved pinnate lateral veins
  ctx.strokeStyle = botanicalTone(Math.min(1.0, lum + 0.09), warmShift + 0.25);
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(len * 0.92, 0);
  ctx.stroke();

  ctx.lineWidth = 0.85;
  for (let v = 1; v <= 4; v++) {
    const vx = len * (0.16 + v * 0.16);
    const vw = width * (0.36 - Math.abs(v - 2.4) * 0.05);
    ctx.beginPath();
    ctx.moveTo(vx, 0);
    ctx.quadraticCurveTo(vx + len * 0.08, -vw * 0.6, vx + len * 0.13, -vw);
    ctx.moveTo(vx, 0);
    ctx.quadraticCurveTo(vx + len * 0.08, vw * 0.6, vx + len * 0.13, vw);
    ctx.stroke();
  }

  ctx.restore();
}

/** 5. broadleaf_spray_512: Glossy evergreen/deciduous broadleaf cluster (osmanthus, magnolia, plum) */
function getBroadleafSprayTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('broadleaf_spray_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(521.4);

    const twigs: Array<Array<[number, number]>> = [
      [[w * 0.5, h * 0.88], [w * 0.5, h * 0.55], [w * 0.48, h * 0.25]],
      [[w * 0.5, h * 0.64], [w * 0.29, h * 0.48], [w * 0.18, h * 0.34]],
      [[w * 0.5, h * 0.62], [w * 0.71, h * 0.46], [w * 0.82, h * 0.32]],
      [[w * 0.49, h * 0.74], [w * 0.32, h * 0.68]],
      [[w * 0.51, h * 0.72], [w * 0.69, h * 0.66]],
    ];

    for (let pass = 0; pass < 3; pass++) {
      if (pass === 1) {
        for (const t of twigs) drawWoodTwig(ctx, t, 5.2, 2.0, 'rgb(118, 106, 90)');
      }

      const lum = pass === 0 ? 0.73 : pass === 1 ? 0.85 : 0.94;
      const warm = pass === 0 ? -0.3 : pass === 1 ? 0.06 : 0.42;

      for (const tw of twigs) {
        const count = pass === 1 ? 6 : 5;
        for (let i = 0; i < count; i++) {
          const t = (i + 0.3) / count;
          const f = t * (tw.length - 1);
          const idx = Math.min(tw.length - 2, Math.floor(f));
          const sub = f - idx;
          const bx = lerp(tw[idx][0], tw[idx + 1][0], sub) + (rng() - 0.5) * 16;
          const by = lerp(tw[idx][1], tw[idx + 1][1], sub) + (rng() - 0.5) * 16;
          const dir = Math.atan2(tw[idx + 1][1] - tw[idx][1], tw[idx + 1][0] - tw[idx][0]);
          const side = i % 2 === 0 ? 1 : -1;
          const ang = dir + side * (0.48 + rng() * 0.46);
          const len = 54 + rng() * 34;
          const width = 24 + rng() * 14;
          drawBroadleafBlade(ctx, bx, by, ang, len, width, lum + (rng() - 0.5) * 0.06, warm + (rng() - 0.5) * 0.2);
        }
      }
    }
  });
}

/** 6. bamboo_spray_512: Slender nodal bamboo twiglets fanning pointed lanceolate leaf clusters */
function getBambooSprayTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('bamboo_spray_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(613.2);

    const twiglets: Array<{ pts: Array<[number, number]>; tipAngle: number; layer: number }> = [
      { pts: [[w * 0.16, h * 0.86], [w * 0.36, h * 0.62], [w * 0.58, h * 0.42]], tipAngle: -0.42, layer: 0 },
      { pts: [[w * 0.36, h * 0.62], [w * 0.24, h * 0.42]], tipAngle: -1.18, layer: 0 },
      { pts: [[w * 0.36, h * 0.62], [w * 0.64, h * 0.58], [w * 0.80, h * 0.52]], tipAngle: -0.15, layer: 1 },
      { pts: [[w * 0.52, h * 0.48], [w * 0.44, h * 0.26]], tipAngle: -1.35, layer: 1 },
      { pts: [[w * 0.58, h * 0.42], [w * 0.76, h * 0.30]], tipAngle: -0.58, layer: 2 },
      { pts: [[w * 0.44, h * 0.54], [w * 0.32, h * 0.32]], tipAngle: -1.08, layer: 2 },
      { pts: [[w * 0.64, h * 0.58], [w * 0.72, h * 0.72]], tipAngle: 0.42, layer: 1 },
      { pts: [[w * 0.28, h * 0.72], [w * 0.48, h * 0.76]], tipAngle: 0.24, layer: 2 },
    ];

    for (let pass = 0; pass < 3; pass++) {
      if (pass === 1) {
        for (const tw of twiglets) {
          drawWoodTwig(ctx, tw.pts, 3.2, 1.2, 'rgb(142, 152, 118)');
        }
      }

      const lum = pass === 0 ? 0.74 : pass === 1 ? 0.86 : 0.95;
      const warm = pass === 0 ? -0.3 : pass === 1 ? 0.05 : 0.42;

      for (const tw of twiglets) {
        if (tw.layer !== pass) continue;
        const tip = tw.pts[tw.pts.length - 1];
        const mid = tw.pts[Math.max(0, tw.pts.length - 2)];

        // Fan of 5–7 crisp pointed lanceolate bamboo leaves at each twiglet tip & node
        const anchors: Array<[number, number, number]> = [
          [tip[0], tip[1], 6],
          [lerp(mid[0], tip[0], 0.52), lerp(mid[1], tip[1], 0.52), 4],
        ];
        for (const [ax, ay, count] of anchors) {
          for (let k = 0; k < count; k++) {
            const fanFrac = (k / Math.max(1, count - 1)) - 0.5;
            // Bamboo leaves hang slightly downward with a graceful calligraphic fan
            const ang = lerp(tw.tipAngle + fanFrac * 1.45, Math.PI * 0.35 + fanFrac * 0.95, 0.44) + (rng() - 0.5) * 0.14;
            const len = 76 + rng() * 44;
            const width = 12.5 + rng() * 5.2;
            const bend = 8 + rng() * 14;
            drawLanceolateLeaf(
              ctx,
              ax,
              ay,
              ang,
              len,
              width,
              bend,
              lum + (rng() - 0.5) * 0.06,
              warm + (rng() - 0.5) * 0.22,
              0.09,
            );
          }
        }
      }
    }
  });
}

/** 7a. shore_reeds_512: Pondside sweet-flag / reed tussock (菖蒲/芦苇) in desaturated Jiangnan tones */
function getShoreReedsTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('shore_reeds_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(701.5);
    const bladeCount = 36;

    // Back-to-front curving reed blades rising from y = h
    for (let i = 0; i < bladeCount; i++) {
      const layer = i / bladeCount;
      const bx = w * (0.14 + rng() * 0.72);
      const height = h * (0.48 + rng() * 0.46);
      const arch = ((bx / w - 0.5) * 1.5 + (rng() - 0.5) * 0.9) * w * 0.22;
      const baseW = 10.0 + rng() * 7.5;

      const grad = ctx.createLinearGradient(bx, h, bx + arch, h - height);
      // Damp dark humus base -> natural desaturated Jiangnan reed green -> warm ochre tip
      const gShift = Math.round((layer - 0.5) * 26);
      grad.addColorStop(0, `rgb(${44 + gShift * 0.3}, ${54 + gShift * 0.4}, ${34 + gShift * 0.2})`);
      grad.addColorStop(0.32, `rgb(${68 + gShift}, ${92 + gShift}, ${52 + Math.round(gShift * 0.6)})`);
      grad.addColorStop(0.76, `rgb(${94 + gShift}, ${116 + gShift}, ${68 + Math.round(gShift * 0.7)})`);
      grad.addColorStop(1, `rgb(${136 + Math.round(gShift * 0.5)}, ${134 + Math.round(gShift * 0.4)}, ${82})`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - baseW * 0.5, h);
      ctx.quadraticCurveTo(bx + arch * 0.35 - baseW * 0.32, h - height * 0.55, bx + arch, h - height);
      ctx.quadraticCurveTo(bx + arch * 0.35 + baseW * 0.32, h - height * 0.55, bx + baseW * 0.5, h);
      ctx.closePath();
      ctx.fill();

      // Subtle central ridge highlight
      ctx.strokeStyle = `rgba(170, 184, 130, ${0.24 + layer * 0.2})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx, h);
      ctx.quadraticCurveTo(bx + arch * 0.35, h - height * 0.55, bx + arch * 0.92, h - height * 0.92);
      ctx.stroke();
    }

    // 3 delicate pale feathery reed plumes (芦花) on tallest stalks
    for (let p = 0; p < 3; p++) {
      const px = w * (0.28 + p * 0.22 + (rng() - 0.5) * 0.06);
      const py = h * (0.14 + rng() * 0.12);
      const lean = (p - 1) * 24;
      ctx.strokeStyle = 'rgb(112, 118, 80)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px - lean * 0.5, h);
      ctx.quadraticCurveTo(px - lean * 0.1, h * 0.5, px, py + 45);
      ctx.stroke();

      for (let f = 0; f < 26; f++) {
        const ft = f / 25;
        const fx = px + lean * (1 - ft) * 0.35;
        const fy = py + ft * 64;
        const spread = (1 - Math.abs(ft - 0.45) * 1.4) * 24 + 5;
        const side = f % 2 === 0 ? 1 : -1;
        ctx.strokeStyle = f % 3 === 0 ? 'rgb(208, 198, 170)' : 'rgb(184, 174, 146)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(fx + side * spread * 0.6, fy - 8, fx + side * spread, fy - 14 + rng() * 10);
        ctx.stroke();
      }
    }
  });
}

/** 7b. shore_fern_512: Arching woodland & rockery-crevice fern frond (蕨类) */
function getShoreFernTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('shore_fern_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(709.8);
    const stemX = w * 0.5;

    // Central rachis stem rising from base y = h to crisp tapering apex
    ctx.strokeStyle = 'rgb(64, 78, 46)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(stemX, h);
    ctx.quadraticCurveTo(stemX + 8, h * 0.52, stemX, h * 0.06);
    ctx.stroke();

    // 26 pairs of opposing finely serrated pinnae tapering smoothly toward tip
    const pairs = 26;
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1);
      const y = lerp(h * 0.92, h * 0.09, t);
      const cx = stemX + Math.sin(t * Math.PI) * 5;
      // Classic fern frond diamond-lanceolate envelope
      const env = Math.sin(Math.pow(t, 0.78) * Math.PI) * (1 - t * 0.22);
      const pinnaLen = w * (0.06 + env * 0.39);
      const pinnaW = 10 + env * 11;

      for (const side of [-1, 1]) {
        const ang = side === 1 ? -0.26 - t * 0.24 : Math.PI + 0.26 + t * 0.24;
        const shade = Math.round((t * 0.55 + (rng() - 0.5) * 0.18) * 32);
        const r = clamp(56 + shade, 36, 118);
        const g = clamp(84 + shade, 54, 146);
        const b = clamp(44 + Math.round(shade * 0.6), 28, 92);

        ctx.save();
        ctx.translate(cx, y);
        ctx.rotate(ang);

        // Pinna leaflet with tiny sub-lobes (pinnules) for photographic fern silhouette
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const segs = Math.max(4, Math.floor(pinnaLen / 16));
        for (let s = 1; s <= segs; s++) {
          const st = s / segs;
          const sw = pinnaW * (1 - st * 0.78);
          ctx.lineTo(pinnaLen * (st - 0.5 / segs), -sw * 0.65);
          ctx.lineTo(pinnaLen * st, -sw * 0.28);
        }
        ctx.lineTo(pinnaLen, 0);
        for (let s = segs; s >= 1; s--) {
          const st = s / segs;
          const sw = pinnaW * (1 - st * 0.78);
          ctx.lineTo(pinnaLen * st, sw * 0.28);
          ctx.lineTo(pinnaLen * (st - 0.5 / segs), sw * 0.65);
        }
        ctx.closePath();
        ctx.fill();

        // Pale central pinna midvein
        ctx.strokeStyle = `rgba(${r + 28},${g + 32},${b + 16},0.65)`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(pinnaLen * 0.9, 0);
        ctx.stroke();

        ctx.restore();
      }
    }
  });
}

/** 7c. shore_shrub_512: Low feathery mossy Jiangnan garden groundcover / dwarf shrub cluster */
function getShoreShrubTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('shore_shrub_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(733.1);

    // Subtle dark woody stems radiating from lower center
    for (let s = 0; s < 7; s++) {
      const ang = -Math.PI * 0.14 - (s / 6) * Math.PI * 0.72;
      const len = h * (0.42 + rng() * 0.28);
      drawWoodTwig(
        ctx,
        [
          [w * 0.5, h * 0.92],
          [w * 0.5 + Math.cos(ang) * len * 0.5, h * 0.92 + Math.sin(ang) * len * 0.5],
          [w * 0.5 + Math.cos(ang) * len, h * 0.92 + Math.sin(ang) * len],
        ],
        4.0,
        1.4,
        'rgb(68, 62, 48)',
      );
    }

    // 96 overlapping small botanical evergreen shrub leaves in desaturated moss-olive greens
    for (let pass = 0; pass < 3; pass++) {
      const count = pass === 0 ? 34 : pass === 1 ? 34 : 28;
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const rad = Math.pow(rng(), 0.58) * w * 0.41;
        const lx = w * 0.5 + Math.cos(a) * rad;
        const ly = h * 0.54 + Math.sin(a) * rad * 0.84;
        if (lx < 28 || lx > w - 28 || ly < 28 || ly > h - 18) continue;

        const leafAng = Math.atan2(ly - h * 0.85, lx - w * 0.5) + (rng() - 0.5) * 0.75;
        const len = 30 + rng() * 26;
        const width = 14 + rng() * 11;

        const shade = pass * 17 + Math.round((rng() - 0.5) * 14);
        const r = clamp(56 + shade, 36, 118);
        const g = clamp(80 + shade, 52, 138);
        const b = clamp(46 + Math.round(shade * 0.65), 30, 92);

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(leafAng);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(len * 0.25, -width * 0.55, len * 0.72, -width * 0.48, len, 0);
        ctx.bezierCurveTo(len * 0.72, width * 0.48, len * 0.25, width * 0.55, 0, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = `rgb(${r + 20},${g + 24},${b + 12})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(3, 0);
        ctx.lineTo(len * 0.85, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
  });
}

/** 8. banana_leaf_512: Ribbed wind-notched plantain blade (芭蕉叶) */
function getBananaLeafTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('banana_leaf_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(809.3);

    // Create authentic oblong arched banana blade with natural wind-split notches (风裂)
    const notchesL = [0.28, 0.51, 0.73];
    const notchesR = [0.36, 0.62, 0.81];

    const halfWidthAt = (t: number): number => {
      if (t < 0.06) return lerp(14, w * 0.28, t / 0.06);
      if (t > 0.86) return w * 0.43 * Math.cos(((t - 0.86) / 0.14) * Math.PI * 0.5);
      return w * (0.28 + Math.sin(((t - 0.06) / 0.80) * Math.PI) * 0.17);
    };

    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, botanicalTone(0.75, -0.25));
    grad.addColorStop(0.45, botanicalTone(0.88, 0.05));
    grad.addColorStop(1, botanicalTone(0.96, 0.35));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.99);

    const steps = 64;
    // Left edge upward
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const y = lerp(h * 0.98, h * 0.03, t);
      let hw = halfWidthAt(t);
      for (const n of notchesL) {
        const d = Math.abs(t - n);
        if (d < 0.022) hw *= 0.22 + (d / 0.022) * 0.78;
      }
      ctx.lineTo(w * 0.5 - hw, y);
    }
    ctx.lineTo(w * 0.5, h * 0.02);
    // Right edge downward
    for (let i = steps; i >= 1; i--) {
      const t = i / steps;
      const y = lerp(h * 0.98, h * 0.03, t);
      let hw = halfWidthAt(t);
      for (const n of notchesR) {
        const d = Math.abs(t - n);
        if (d < 0.022) hw *= 0.26 + (d / 0.022) * 0.74;
      }
      ctx.lineTo(w * 0.5 + hw, y);
    }
    ctx.closePath();
    ctx.fill();

    // Clip lateral ribs inside blade silhouette
    ctx.save();
    ctx.clip();

    // Subtle sunlit half-blade contrast along central midrib
    ctx.fillStyle = 'rgba(255, 252, 232, 0.14)';
    ctx.fillRect(w * 0.5, 0, w * 0.5, h);
    ctx.fillStyle = 'rgba(130, 145, 118, 0.14)';
    ctx.fillRect(0, 0, w * 0.5, h);

    // Parallel angled botanical banana ribs
    for (let y = h * 0.94; y > h * 0.05; y -= 9) {
      const bright = rng() < 0.5;
      ctx.strokeStyle = bright ? 'rgba(248, 252, 230, 0.34)' : 'rgba(136, 148, 120, 0.28)';
      ctx.lineWidth = bright ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y);
      ctx.quadraticCurveTo(w * 0.26, y - 16, w * 0.04, y - 42);
      ctx.moveTo(w * 0.5, y);
      ctx.quadraticCurveTo(w * 0.74, y - 16, w * 0.96, y - 42);
      ctx.stroke();
    }

    // Thick pale central midrib tapering smoothly toward apex
    const ribGrad = ctx.createLinearGradient(w * 0.5, h, w * 0.5, 0);
    ribGrad.addColorStop(0, botanicalTone(0.95, 0.3));
    ribGrad.addColorStop(1, botanicalTone(0.99, 0.35));
    ctx.fillStyle = ribGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 10, h);
    ctx.lineTo(w * 0.5 - 2, h * 0.04);
    ctx.lineTo(w * 0.5 + 2, h * 0.04);
    ctx.lineTo(w * 0.5 + 10, h);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  });
}

/** 9. lotus_pad_512: Circular veined notched lotus leaf (荷叶) with undulating margin */
function getLotusPadTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('lotus_pad_512', 512, 512, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseR = w * 0.45;
    const rng = createRng(907.4);

    // Undulating scalloped lotus leaf disc with deep authentic V-cleft
    const grad = ctx.createRadialGradient(cx, cy, baseR * 0.04, cx, cy, baseR);
    grad.addColorStop(0, botanicalTone(0.74, 0.25));
    grad.addColorStop(0.14, botanicalTone(0.84, 0.05));
    grad.addColorStop(0.75, botanicalTone(0.91, 0.08));
    grad.addColorStop(1, botanicalTone(0.79, -0.15));

    ctx.fillStyle = grad;
    ctx.beginPath();
    const segs = 96;
    const cleftHalf = 0.22;
    ctx.moveTo(cx, cy);
    for (let i = 0; i <= segs; i++) {
      const a = cleftHalf + (i / segs) * (Math.PI * 2 - cleftHalf * 2);
      const wave = 1 + Math.sin(a * 14) * 0.025 + Math.cos(a * 7) * 0.018;
      ctx.lineTo(cx + Math.cos(a) * baseR * wave, cy + Math.sin(a) * baseR * wave);
    }
    ctx.closePath();
    ctx.fill();

    // Subtle shadowed edge & radial lotus veins forking near outer rim
    ctx.strokeStyle = botanicalTone(0.72, -0.2);
    ctx.lineWidth = 2.0;
    ctx.stroke();

    const veinCount = 19;
    for (let v = 0; v < veinCount; v++) {
      const a = cleftHalf + 0.14 + (v / (veinCount - 1)) * (Math.PI * 2 - cleftHalf * 2 - 0.28);
      const rMid = baseR * (0.62 + rng() * 0.08);
      const rEnd = baseR * 0.94;
      ctx.strokeStyle = botanicalTone(0.97, 0.3);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * rMid, cy + Math.sin(a) * rMid);
      ctx.stroke();

      // Forked secondary tip veins
      ctx.lineWidth = 1.25;
      for (const da of [-0.08, 0.08]) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rMid, cy + Math.sin(a) * rMid);
        ctx.lineTo(cx + Math.cos(a + da) * rEnd, cy + Math.sin(a + da) * rEnd);
        ctx.stroke();
      }
    }

    // Pale central leaf umbilicus (叶脐)
    ctx.fillStyle = botanicalTone(0.98, 0.35);
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** 10. osmanthus_blossom_512: Fine starry sprays of tiny 4-petal golden sweet osmanthus florets (金桂) */
function getOsmanthusBlossomTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('osmanthus_blossom_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(941.6);

    // Fine slender twigs
    const clusters: Array<[number, number, number]> = [
      [0.50, 0.48, 12],
      [0.32, 0.38, 10],
      [0.68, 0.40, 10],
      [0.42, 0.26, 9],
      [0.60, 0.28, 9],
      [0.26, 0.56, 8],
      [0.74, 0.58, 8],
      [0.50, 0.68, 9],
    ];

    for (const [cx, cy] of clusters) {
      drawWoodTwig(ctx, [[w * 0.5, h * 0.85], [cx * w, cy * h]], 2.4, 1.0, 'rgb(112, 98, 66)');
    }

    // Hundreds of tiny authentic 4-petal golden-amber sweet osmanthus florets
    for (const [cx, cy, count] of clusters) {
      for (let f = 0; f < count; f++) {
        const a = rng() * Math.PI * 2;
        const d = Math.pow(rng(), 0.6) * 52;
        const fx = cx * w + Math.cos(a) * d;
        const fy = cy * h + Math.sin(a) * d;
        const petalR = 6.5 + rng() * 5.2;
        const rot = rng() * Math.PI;
        const tone = rng();
        const col =
          tone < 0.33
            ? 'rgb(226, 166, 38)'
            : tone < 0.72
              ? 'rgb(244, 192, 56)'
              : 'rgb(252, 218, 102)';

        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        for (let p = 0; p < 4; p++) {
          const pa = (p / 4) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(Math.cos(pa) * petalR * 0.65, Math.sin(pa) * petalR * 0.65, petalR * 0.56, petalR * 0.42, pa, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgb(198, 118, 22)';
        ctx.beginPath();
        ctx.arc(0, 0, petalR * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  });
}

/** 11. plum_blossom_512: Airy gnarled dark plum twigs dotted with 5-petal blossoms & crimson buds */
function getPlumBlossomTexture(): THREE.CanvasTexture {
  return getOrPaintFloraTexture('plum_blossom_512', 512, 512, (ctx, w, h) => {
    const rng = createRng(977.2);

    // Crooked poetic plum twigs (疏影横斜)
    const twigs: Array<Array<[number, number]>> = [
      [[w * 0.14, h * 0.84], [w * 0.38, h * 0.60], [w * 0.64, h * 0.46], [w * 0.88, h * 0.24]],
      [[w * 0.38, h * 0.60], [w * 0.28, h * 0.34], [w * 0.22, h * 0.16]],
      [[w * 0.56, h * 0.50], [w * 0.66, h * 0.24]],
      [[w * 0.44, h * 0.56], [w * 0.76, h * 0.68]],
    ];
    for (const tw of twigs) {
      drawWoodTwig(ctx, tw, 4.6, 1.5, 'rgb(112, 92, 94)');
    }

    const drawPlumFlower = (fx: number, fy: number, r: number, lum: number) => {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(rng() * Math.PI * 2);

      // 5 rounded overlapping plum petals (neutral luminance 0.82–1.0 so plumBlossom seasonal tint shines)
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const px = Math.cos(pa) * r * 0.56;
        const py = Math.sin(pa) * r * 0.56;
        const pg = ctx.createRadialGradient(0, 0, r * 0.08, px, py, r * 0.68);
        pg.addColorStop(0, botanicalTone(lum - 0.14, -0.1));
        pg.addColorStop(0.55, botanicalTone(lum, 0.1));
        pg.addColorStop(1, botanicalTone(Math.min(1.0, lum + 0.08), 0.25));
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }

      // Delicate radiating golden stamens at flower center
      ctx.strokeStyle = 'rgb(252, 232, 134)';
      ctx.lineWidth = 1.25;
      for (let s = 0; s < 9; s++) {
        const sa = (s / 9) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sa) * r * 0.44, Math.sin(sa) * r * 0.44);
        ctx.stroke();
        ctx.fillStyle = 'rgb(255, 236, 128)';
        ctx.beginPath();
        ctx.arc(Math.cos(sa) * r * 0.46, Math.sin(sa) * r * 0.46, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    // Place 16 blossoms & 12 tight crimson buds directly along the crooked twigs
    for (const tw of twigs) {
      const count = tw.length > 2 ? 6 : 3;
      for (let i = 0; i < count; i++) {
        const t = 0.18 + (i / Math.max(1, count - 1)) * 0.78;
        const f = t * (tw.length - 1);
        const idx = Math.min(tw.length - 2, Math.floor(f));
        const sub = f - idx;
        const bx = lerp(tw[idx][0], tw[idx + 1][0], sub) + (rng() - 0.5) * 28;
        const by = lerp(tw[idx][1], tw[idx + 1][1], sub) + (rng() - 0.5) * 28;

        if (rng() < 0.34) {
          // Tight crimson-plum bud
          ctx.fillStyle = botanicalTone(0.76, -0.1);
          ctx.beginPath();
          ctx.arc(bx, by, 7 + rng() * 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          drawPlumFlower(bx, by, 18 + rng() * 14, 0.86 + rng() * 0.12);
        }
      }
    }
  });
}

// ============================================================================
// 3. Smooth Tapered Organic Wood Skeleton Engine (Parallel-Transport Bishop Frames)
// ============================================================================

interface BranchOptions {
  taperPower?: number;
  rootFlare?: number;
  buttressLobes?: number;
  flarePhase?: number;
  gnarl?: number;
  gnarlPhase?: number;
  uRepeat?: number;
  vScale?: number;
  capTip?: boolean;
}

/**
 * Generates an indexed smooth-normal tapered organic branch tube along any 3D Curve,
 * using twist-free parallel-transport Bishop frames, flared buttress roots (板根),
 * subtle bark gnarl eccentricity, and welded seam vertex normals.
 */
function buildTaperedCurvedBranch(
  curve: THREE.Curve<THREE.Vector3>,
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  opts: BranchOptions = {},
): THREE.BufferGeometry {
  const {
    taperPower = 0.85,
    rootFlare = 0,
    buttressLobes = 4,
    flarePhase = 0,
    gnarl = 0.04,
    gnarlPhase = 0,
    uRepeat = 1,
    vScale = 0.9,
    capTip = true,
  } = opts;

  const pts = curve.getPoints(tubularSegs);
  const ringCount = tubularSegs + 1;
  const cols = radialSegs + 1;

  // Compute parallel-transport (Bishop) frames to prevent vertical twist artifacts
  const tangents: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  const arcLens: number[] = [0];

  for (let i = 0; i < ringCount; i++) {
    if (i > 0) {
      arcLens.push(arcLens[i - 1] + pts[i].distanceTo(pts[i - 1]));
    }
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(ringCount - 1, i + 1)];
    const tan = new THREE.Vector3().subVectors(next, prev);
    if (tan.lengthSq() < 1e-10) tan.set(0, 1, 0);
    else tan.normalize();
    tangents.push(tan);
  }

  const refAxis = Math.abs(tangents[0].x) < 0.88 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const n0 = new THREE.Vector3().crossVectors(tangents[0], refAxis).normalize();
  const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  const rotQ = new THREE.Quaternion();
  for (let i = 1; i < ringCount; i++) {
    rotQ.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const ni = normals[i - 1].clone().applyQuaternion(rotQ);
    // Re-orthogonalize against tangent for numerical stability
    ni.addScaledVector(tangents[i], -ni.dot(tangents[i])).normalize();
    const bi = new THREE.Vector3().crossVectors(tangents[i], ni).normalize();
    normals.push(ni);
    binormals.push(bi);
  }

  const extraTipVert = capTip ? 1 : 0;
  const vertCount = ringCount * cols + extraTipVert;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i < ringCount; i++) {
    const t = i / tubularSegs;
    const baseR = lerp(rStart, rEnd, Math.pow(t, taperPower));
    const center = pts[i];
    const ni = normals[i];
    const bi = binormals[i];
    const vCoord = arcLens[i] * vScale;

    for (let j = 0; j < cols; j++) {
      const uFrac = j / radialSegs;
      const theta = uFrac * Math.PI * 2;
      let r = baseR;

      // Flared organic buttress roots (板根) gripping earth at trunk base
      if (rootFlare > 0 && t < 0.28) {
        const ft = 1 - t / 0.28;
        const lobe =
          1 +
          0.38 * Math.cos(buttressLobes * theta + flarePhase) +
          0.16 * Math.sin((buttressLobes + 1) * theta - flarePhase * 1.3);
        r += rootFlare * ft * ft * lobe;
      }

      // Organic cross-section gnarl
      if (gnarl > 0) {
        r *=
          1 +
          gnarl * Math.sin(theta * 2 + t * 6.5 + gnarlPhase) * 0.55 +
          gnarl * Math.cos(theta * 3 - t * 4.8 + gnarlPhase * 0.7) * 0.35;
      }

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const px = center.x + (ni.x * cosT + bi.x * sinT) * r;
      const py = center.y + (ni.y * cosT + bi.y * sinT) * r;
      const pz = center.z + (ni.z * cosT + bi.z * sinT) * r;

      const vIdx = i * cols + j;
      positions[vIdx * 3] = px;
      positions[vIdx * 3 + 1] = py;
      positions[vIdx * 3 + 2] = pz;
      uvs[vIdx * 2] = uFrac * uRepeat;
      uvs[vIdx * 2 + 1] = vCoord;
    }
  }

  // Outward counter-clockwise winding in right-handed (N, B, T) basis: (+B) × (+T) = +N
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  if (capTip) {
    const tipCenterIdx = ringCount * cols;
    const tipEnd = pts[ringCount - 1].clone().addScaledVector(tangents[ringCount - 1], Math.max(0.008, rEnd * 0.9));
    positions[tipCenterIdx * 3] = tipEnd.x;
    positions[tipCenterIdx * 3 + 1] = tipEnd.y;
    positions[tipCenterIdx * 3 + 2] = tipEnd.z;
    uvs[tipCenterIdx * 2] = 0.5;
    uvs[tipCenterIdx * 2 + 1] = arcLens[ringCount - 1] * vScale + 0.05;

    const lastRing = (ringCount - 1) * cols;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(lastRing + j, lastRing + j + 1, tipCenterIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld shading normals smoothly across the u = 0 / u = 1 seam
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < ringCount; i++) {
    const i0 = i * cols;
    const i1 = i * cols + radialSegs;
    const nx = normAttr.getX(i0) + normAttr.getX(i1);
    const ny = normAttr.getY(i0) + normAttr.getY(i1);
    const nz = normAttr.getZ(i0) + normAttr.getZ(i1);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i0, nx / len, ny / len, nz / len);
    normAttr.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  normAttr.needsUpdate = true;

  return geo;
}

/** Helper to push a curved tapered branch between two 3D points with organic mid-arch */
function pushCurvedLimb(
  out: THREE.BufferGeometry[],
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  rStart: number,
  rEnd: number,
  archY: number,
  swaySide: THREE.Vector3,
  tubularSegs = 8,
  radialSegs = 6,
): THREE.CatmullRomCurve3 {
  const mid1 = p0.clone().lerp(p1, 0.36);
  mid1.y += archY * 0.72;
  mid1.addScaledVector(swaySide, 0.65);

  const mid2 = p0.clone().lerp(p1, 0.72);
  mid2.y += archY * 0.85;
  mid2.addScaledVector(swaySide, -0.35);

  const curve = new THREE.CatmullRomCurve3([p0.clone(), mid1, mid2, p1.clone()]);
  out.push(
    buildTaperedCurvedBranch(curve, rStart, rEnd, tubularSegs, radialSegs, {
      gnarl: 0.045,
      vScale: 0.95,
    }),
  );
  return curve;
}

// ============================================================================
// 4. SpeedTree / Ghost-of-Tsushima Volumetric Foliage Cloud Engine
// ============================================================================

interface FoliageCardSpec {
  pos: THREE.Vector3;
  rotEuler: THREE.Euler;
  width: number;
  height: number;
  cupX: number;
  cupY: number;
  tintR: number;
  tintG: number;
  tintB: number;
  /** Optional override for local dome center (e.g., per pine pad or maple tier) */
  domeCenter?: THREE.Vector3;
  domeRadius?: number;
}

/**
 * Builds a single merged foliage cloud BufferGeometry from dozens/hundreds of curved 2×2
 * botanical cards, transferring smooth dome normals (78% radial + 22% up) and baking
 * linear canopy ambient occlusion + sunlit rim lighting into vertex colors!
 */
function buildFoliageCloudGeometry(
  cards: FoliageCardSpec[],
  defaultCenter: THREE.Vector3,
  defaultRadius: number,
  opts: {
    aoMin?: number;
    aoMax?: number;
    upBlend?: number;
    pivotOffset?: THREE.Vector3;
    cardSubdivs?: 1 | 2;
  } = {},
): THREE.BufferGeometry {
  const aoMin = opts.aoMin ?? 0.44;
  const aoMax = opts.aoMax ?? 1.08;
  const upBlend = opts.upBlend ?? 0.22;
  const radialBlend = 1 - upBlend;
  const pivot = opts.pivotOffset;
  const subdivs = opts.cardSubdivs ?? 2;
  const gridStride = subdivs + 1;

  // Each card has (subdivs+1)^2 vertices and subdivs*subdivs*2 triangles
  const vertsPerCard = gridStride * gridStride;
  const idxPerCard = subdivs * subdivs * 6;
  const totalVerts = cards.length * vertsPerCard;
  const totalIdx = cards.length * idxPerCard;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  const localV = new THREE.Vector3();
  const worldV = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();

  // Compute global canopy vertical range for sunlit-top height gradient
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of cards) {
    if (c.pos.y - c.height * 0.5 < minY) minY = c.pos.y - c.height * 0.5;
    if (c.pos.y + c.height * 0.5 > maxY) maxY = c.pos.y + c.height * 0.5;
  }
  const spanY = Math.max(0.4, maxY - minY);

  let vCursor = 0;
  let iCursor = 0;
  const invSub = 1 / subdivs;

  for (let ci = 0; ci < cards.length; ci++) {
    const card = cards[ci];
    const center = card.domeCenter ?? defaultCenter;
    const radius = Math.max(0.35, card.domeRadius ?? defaultRadius);
    rotMat.makeRotationFromEuler(card.rotEuler);

    const baseVert = vCursor;

    for (let gy = 0; gy <= subdivs; gy++) {
      const v = gy * invSub;
      const ny = v - 0.5; // -0.5 .. 0.5
      for (let gx = 0; gx <= subdivs; gx++) {
        const u = gx * invSub;
        const nx = u - 0.5; // -0.5 .. 0.5

        // Gentle botanical arch/cup curvature (eliminates edge-on flat quad look)
        const cupZ =
          subdivs === 2
            ? (0.25 - nx * nx) * card.cupX * card.width +
              (0.25 - ny * ny) * card.cupY * card.height
            : 0;

        localV.set(nx * card.width, ny * card.height, cupZ).applyMatrix4(rotMat);
        worldV.copy(card.pos).add(localV);

        // Transferred dome normal: 78% outward spherical radial + 22% sky up
        radial.subVectors(worldV, center);
        const dist = radial.length();
        if (dist > 1e-4) radial.divideScalar(dist);
        else radial.set(0, 1, 0);

        const normX = radial.x * radialBlend;
        const normY = radial.y * radialBlend + upBlend;
        const normZ = radial.z * radialBlend;
        const normLen = Math.hypot(normX, normY, normZ) || 1;

        // Baked linear interior AO + sunlit upper rim + micro-card variation
        const radialNorm = clamp(dist / radius, 0, 1.18);
        const heightNorm = clamp((worldV.y - minY) / spanY, 0, 1);
        // Slightly darker toward card center-base where stem sits, brighter at outer leaf tips
        const cardEdgeLift = 0.94 + (Math.abs(nx) + Math.abs(ny)) * 0.09;
        const ao = clamp(
          (aoMin + (aoMax - aoMin) * (0.64 * Math.pow(radialNorm, 0.85) + 0.36 * heightNorm)) * cardEdgeLift,
          aoMin * 0.92,
          aoMax * 1.05,
        );

        const outX = pivot ? worldV.x - pivot.x : worldV.x;
        const outY = pivot ? worldV.y - pivot.y : worldV.y;
        const outZ = pivot ? worldV.z - pivot.z : worldV.z;

        positions[vCursor * 3] = outX;
        positions[vCursor * 3 + 1] = outY;
        positions[vCursor * 3 + 2] = outZ;

        normals[vCursor * 3] = normX / normLen;
        normals[vCursor * 3 + 1] = normY / normLen;
        normals[vCursor * 3 + 2] = normZ / normLen;

        uvs[vCursor * 2] = u;
        uvs[vCursor * 2 + 1] = v;

        colors[vCursor * 3] = ao * card.tintR;
        colors[vCursor * 3 + 1] = ao * card.tintG;
        colors[vCursor * 3 + 2] = ao * card.tintB;

        vCursor++;
      }
    }

    for (let gy = 0; gy < subdivs; gy++) {
      for (let gx = 0; gx < subdivs; gx++) {
        const a = baseVert + gy * gridStride + gx;
        const b = a + 1;
        const c = a + gridStride;
        const d = c + 1;
        indices[iCursor++] = a;
        indices[iCursor++] = b;
        indices[iCursor++] = d;
        indices[iCursor++] = a;
        indices[iCursor++] = d;
        indices[iCursor++] = c;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

/**
 * Helper to populate curved overlapping foliage cards around an ellipsoidal cloud volume
 * (layered inner core + outer billowy sunlit shell — zero geometric blob feel!).
 */
function populateEllipsoidFoliageCloud(
  cards: FoliageCardSpec[],
  center: THREE.Vector3,
  rx: number,
  ry: number,
  rz: number,
  cardCount: number,
  sizeRange: [number, number],
  rng: () => number,
  opts: {
    tiltPitchRange?: [number, number];
    warmBias?: number;
    cupStrength?: number;
    flatness?: number;
  } = {},
): void {
  const [minSz, maxSz] = sizeRange;
  const [minPitch, maxPitch] = opts.tiltPitchRange ?? [-0.55, 0.55];
  const cup = opts.cupStrength ?? 0.24;
  const flatness = opts.flatness ?? 0.0;
  const domeR = Math.max(rx, ry, rz);

  // Golden-angle Fibonacci distribution + organic jitter for lush, hole-free natural cloud coverage
  const goldenAngle = 2.39996323;
  for (let i = 0; i < cardCount; i++) {
    const frac = (i + 0.5) / cardCount;
    // Mix inner volume (32%) and billowy outer surface (68%)
    const shell = i % 3 === 0 ? 0.32 + rng() * 0.42 : 0.68 + rng() * 0.36;
    const yUnit = lerp(-0.78, 0.96, frac) + (rng() - 0.5) * 0.22;
    const yClamped = clamp(yUnit, -0.92, 0.98);
    const ringR = Math.sqrt(Math.max(0.02, 1 - yClamped * yClamped));
    const theta = i * goldenAngle + (rng() - 0.5) * 0.48;

    const px = center.x + Math.cos(theta) * ringR * rx * shell;
    const py = center.y + yClamped * ry * shell;
    const pz = center.z + Math.sin(theta) * ringR * rz * shell;

    const sz = lerp(minSz, maxSz, rng());
    const aspect = 0.86 + rng() * 0.28;

    // Orient card outward along radial azimuth with organic botanical pitch & roll
    const outYaw = Math.atan2(px - center.x, pz - center.z) + (rng() - 0.5) * 0.95;
    const pitch = lerp(minPitch, maxPitch, rng()) + yClamped * (0.42 + flatness * 0.55);
    const roll = (rng() - 0.5) * 1.15;

    // Subtle botanical per-card warm/cool shift (±7%)
    const shift = (rng() - 0.5) * 0.14 + (opts.warmBias ?? 0);
    cards.push({
      pos: new THREE.Vector3(px, py, pz),
      rotEuler: new THREE.Euler(pitch, outYaw, roll, 'YXZ'),
      width: sz * aspect,
      height: sz,
      cupX: cup * (0.75 + rng() * 0.5),
      cupY: cup * (0.75 + rng() * 0.5),
      tintR: clamp(1 + shift * 0.72, 0.88, 1.12),
      tintG: clamp(1 + shift * 0.24, 0.91, 1.09),
      tintB: clamp(1 - shift * 0.62, 0.88, 1.10),
      domeCenter: center,
      domeRadius: domeR,
    });
  }
}

/**
 * ONE continuous 3D dome-normal + sunlight/core-AO field shared by EVERY willow foliage
 * vertex (top apex fountain arches, mid shoulder arches, outer curtains, AND inner twigs)
 * so the entire weeping willow shades as ONE seamless, unified botanical crown!
 */
interface UnifiedWillowField {
  center: THREE.Vector3;
  bottomY: number;
  topY: number;
  radiusXZ: number;
}

function sampleUnifiedWillowShading(
  wx: number,
  wy: number,
  wz: number,
  field: UnifiedWillowField,
  contourBias: THREE.Vector3,
  tintR: number,
  tintG: number,
  tintB: number,
  outN: [number, number, number],
  outC: [number, number, number],
): void {
  const dx = wx - field.center.x;
  const dy = wy - (field.center.y - 0.35);
  const dz = wz - field.center.z;

  const hNorm = clamp((wy - field.bottomY) / Math.max(0.5, field.topY - field.bottomY), 0, 1);
  const rXZ = Math.hypot(dx, dz) / Math.max(0.5, field.radiusXZ);
  const yNormFromCenter = Math.max(0, (wy - field.center.y) / Math.max(0.5, field.topY - field.center.y));

  // Continuous smooth dome-transferred normal from crown center (zero tier seam!)
  let nx = dx * 0.85 + contourBias.x * 0.14;
  let ny = Math.max(0.22, dy * 0.72 + lerp(0.32, 0.96, hNorm)) + contourBias.y * 0.08;
  let nz = dz * 0.85 + contourBias.z * 0.14;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  outN[0] = nx / nLen;
  outN[1] = ny / nLen;
  outN[2] = nz / nLen;

  // Continuous 3D core-to-shell AO + top-to-bottom sunlit fountain gradient:
  // Inner core near dark trunk/limbs (~0.62–0.70) -> sunlit outer fountain crests (~1.03)
  // -> smooth luminous mid waterfall (~0.90–0.98) -> softly backlit tapered tips (~0.80–0.88).
  const shellFactor = Math.min(1.12, Math.hypot(rXZ * 0.92, yNormFromCenter * 1.05));
  const coreAo = lerp(0.62, 1.0, Math.pow(clamp(shellFactor / 0.82, 0, 1), 0.72));
  const heightLight = lerp(0.83, 1.05, Math.pow(hNorm, 0.75));
  const shade = coreAo * heightLight;

  // Subtle sunlit warm tender-willow lift smoothly toward the upper outer fountain crests
  const sunWarm = Math.max(0, hNorm - 0.45) * clamp(shellFactor, 0, 1) * 0.09;
  outC[0] = shade * (tintR + sunWarm * 0.55);
  outC[1] = shade * (tintG + sunWarm * 0.25);
  outC[2] = shade * Math.max(0.5, tintB - sunWarm * 0.48);
}

/**
 * Builds a single 3D curved parabolic fountain-arch weeping willow drape (3×9 cupped V-fold
 * mesh + optional angled cross-veil) that rises gracefully from its branch anchor, crests
 * outward in a smooth parabolic arch, and cascades downward under gravity.
 * Used identically across Apex, Mid-Crown, and Outer Perimeter tiers!
 */
function buildWillowDrapeGeometry(
  attachPos: THREE.Vector3,
  outDir: THREE.Vector3,
  pivotPos: THREE.Vector3,
  field: UnifiedWillowField,
  length: number,
  width: number,
  archRise: number,
  archOut: number,
  breezeCurl: number,
  addCrossVeil: boolean,
  rng: () => number,
): THREE.BufferGeometry {
  const segsU = 2;
  const segsV = 5;
  const cols = segsU + 1;
  const rows = segsV + 1;

  const outward = outDir.clone().setY(0);
  if (outward.lengthSq() < 1e-4) outward.set(1, 0, 0);
  outward.normalize();
  const side = new THREE.Vector3(-outward.z, 0, outward.x);

  const panels = addCrossVeil ? 2 : 1;
  const vertsPerPanel = cols * rows;
  const idxPerPanel = segsU * segsV * 6;

  const positions = new Float32Array(panels * vertsPerPanel * 3);
  const normals = new Float32Array(panels * vertsPerPanel * 3);
  const uvs = new Float32Array(panels * vertsPerPanel * 2);
  const colors = new Float32Array(panels * vertsPerPanel * 3);
  const indices = new Uint32Array(panels * idxPerPanel);

  // Subtle natural botanical tint variation per fountain cascade
  const tintShift = (rng() - 0.5) * 0.08;
  const tintR = 1 + tintShift * 0.55;
  const tintG = 1 + tintShift * 0.22;
  const tintB = 1 - tintShift * 0.45;

  const tmpN: [number, number, number] = [0, 1, 0];
  const tmpC: [number, number, number] = [1, 1, 1];
  const contourBias = new THREE.Vector3();

  let vCur = 0;
  let iCur = 0;

  for (let p = 0; p < panels; p++) {
    const baseV = vCur;
    const yawOffset = p === 0 ? (rng() - 0.5) * 0.24 : (rng() < 0.5 ? 1 : -1) * (0.88 + rng() * 0.26);
    const cosY = Math.cos(yawOffset);
    const sinY = Math.sin(yawOffset);
    const pSide = new THREE.Vector3(
      side.x * cosY + outward.x * sinY,
      0,
      side.z * cosY + outward.z * sinY,
    );
    const pOut = new THREE.Vector3(
      outward.x * cosY - side.x * sinY,
      0,
      outward.z * cosY - side.z * sinY,
    );

    const panelLen = p === 0 ? length : length * (0.82 + rng() * 0.14);
    const panelW = p === 0 ? width : width * 0.86;
    const cupDepth = panelW * (0.22 + rng() * 0.08);

    for (let r = 0; r < rows; r++) {
      const vt = r / segsV; // 0 at branch anchor -> 1 at trailing wispy tip
      // True Salix babylonica parabolic fountain profile:
      // rises upward into a lush sunlit dome crest (vt 0.15–0.32), arches outward, then cascades down!
      const riseEnv = Math.sin(Math.min(1, vt * 1.9) * Math.PI) * Math.max(0, 1 - vt * 0.9);
      const outReach =
        Math.sin(Math.min(1, vt * 1.35) * Math.PI * 0.5) * archOut +
        Math.pow(vt, 2.3) * breezeCurl;
      const dropY = riseEnv * archRise - Math.pow(vt, 1.55) * panelLen;

      // Natural feathery silhouette: gentle shoulder fullness tapering cleanly to airy lower tips
      const widthEnvelope =
        lerp(0.76, 1.14, Math.sin(vt * Math.PI * 0.72)) * lerp(1.0, 0.72, Math.pow(vt, 1.75));
      const curW = panelW * widthEnvelope;
      const flutter = Math.sin(vt * Math.PI * 1.5 + p * 1.8) * 0.042 * vt;

      for (let c = 0; c < cols; c++) {
        const u = c / segsU;
        const uCentered = u - 0.5;
        const vFold = (0.5 - Math.abs(uCentered)) * 2.0; // 0 edges, 1 spine
        const depthOffset = (vFold * vFold - 0.35) * cupDepth;

        const wx =
          attachPos.x +
          outward.x * outReach +
          pSide.x * (uCentered * curW + flutter) +
          pOut.x * depthOffset;
        const wy = attachPos.y + dropY;
        const wz =
          attachPos.z +
          outward.z * outReach +
          pSide.z * (uCentered * curW + flutter) +
          pOut.z * depthOffset;

        contourBias.set(pOut.x * 0.85, (1 - vt) * 0.65, pOut.z * 0.85);
        sampleUnifiedWillowShading(
          wx,
          wy,
          wz,
          field,
          contourBias,
          tintR,
          tintG,
          tintB,
          tmpN,
          tmpC,
        );

        // Subtle rib-fold contrast inside the 3D arched veil
        const foldBoost = 0.96 + vFold * 0.06;

        positions[vCur * 3] = wx - pivotPos.x;
        positions[vCur * 3 + 1] = wy - pivotPos.y;
        positions[vCur * 3 + 2] = wz - pivotPos.z;

        normals[vCur * 3] = tmpN[0];
        normals[vCur * 3 + 1] = tmpN[1];
        normals[vCur * 3 + 2] = tmpN[2];

        uvs[vCur * 2] = u;
        uvs[vCur * 2 + 1] = 1 - vt;

        colors[vCur * 3] = tmpC[0] * foldBoost;
        colors[vCur * 3 + 1] = tmpC[1] * foldBoost;
        colors[vCur * 3 + 2] = tmpC[2] * foldBoost;

        vCur++;
      }
    }

    for (let r = 0; r < segsV; r++) {
      for (let c = 0; c < segsU; c++) {
        const a = baseV + r * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        indices[iCur++] = a;
        indices[iCur++] = d;
        indices[iCur++] = b;
        indices[iCur++] = b;
        indices[iCur++] = d;
        indices[iCur++] = e;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

// ============================================================================
// 5. Sculpted Parametric Petals, Pine Snow Pillows & Realistic Koi Helpers
// ============================================================================

/** Sculpted cupped botanical petal (used for Magnolia goblets, Lotus petals & Plum florets — ZERO spheres!) */
function createCuppedPetalGeometry(
  length: number,
  width: number,
  cupDepth: number,
  curveBack: number,
  baseColor: THREE.Color,
  tipColor: THREE.Color,
): THREE.BufferGeometry {
  const segU = 2;
  const segV = 2;
  const cols = segU + 1;
  const rows = segV + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const colors = new Float32Array(cols * rows * 3);
  const indices: number[] = [];

  const tmpCol = new THREE.Color();
  let cur = 0;
  for (let r = 0; r < rows; r++) {
    const v = r / segV; // 0 = base -> 1 = pointed/rounded tip
    // Graceful spoon/obovate petal width profile
    const wProfile = Math.sin(Math.pow(v, 0.72) * Math.PI) * (0.28 + 0.72 * Math.sin(v * Math.PI * 0.85));
    const halfW = width * 0.5 * wProfile;
    const y = v * length;
    const zArch = Math.sin(v * Math.PI) * cupDepth - Math.pow(v, 2.2) * curveBack;

    tmpCol.copy(baseColor).lerp(tipColor, Math.pow(v, 0.85));

    for (let c = 0; c < cols; c++) {
      const u = c / segU;
      const uNorm = (u - 0.5) * 2; // -1 .. 1
      const x = uNorm * halfW;
      const cupZ = (1 - uNorm * uNorm) * cupDepth * 0.65 * Math.sin(v * Math.PI);

      positions[cur * 3] = x;
      positions[cur * 3 + 1] = y;
      positions[cur * 3 + 2] = zArch + cupZ;

      uvs[cur * 2] = u;
      uvs[cur * 2 + 1] = v;

      colors[cur * 3] = tmpCol.r;
      colors[cur * 3 + 1] = tmpCol.g;
      colors[cur * 3 + 2] = tmpCol.b;
      cur++;
    }
  }

  for (let r = 0; r < segV; r++) {
    for (let c = 0; c < segU; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      indices.push(a, b, e, a, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Organic undulating snow drift pillow conforming gently onto the top of a pine cloud pad */
function createPineSnowPillowGeometry(
  rx: number,
  rz: number,
  thickness: number,
  seed: number,
): THREE.BufferGeometry {
  const rings = 3;
  const sectors = 10;
  const vertCount = 1 + rings * sectors;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  positions[0] = 0;
  positions[1] = thickness;
  positions[2] = 0;
  uvs[0] = 0.5;
  uvs[1] = 0.5;

  let cur = 1;
  for (let r = 1; r <= rings; r++) {
    const rf = r / rings;
    for (let s = 0; s < sectors; s++) {
      const a = (s / sectors) * Math.PI * 2;
      const edgeLobe =
        1 +
        Math.sin(a * 3 + seed) * 0.18 +
        Math.cos(a * 5 - seed * 1.4) * 0.11;
      const px = Math.cos(a) * rx * rf * edgeLobe;
      const pz = Math.sin(a) * rz * rf * edgeLobe;
      const dome = Math.cos(rf * Math.PI * 0.5);
      const ripple = Math.sin(a * 4 + seed * 2) * 0.028 * rf;
      const py = Math.max(-0.02, dome * thickness + ripple);

      positions[cur * 3] = px;
      positions[cur * 3 + 1] = py;
      positions[cur * 3 + 2] = pz;
      uvs[cur * 2] = 0.5 + Math.cos(a) * rf * 0.5;
      uvs[cur * 2 + 1] = 0.5 + Math.sin(a) * rf * 0.5;
      cur++;
    }
  }

  for (let s = 0; s < sectors; s++) {
    const next = (s + 1) % sectors;
    indices.push(0, 1 + next, 1 + s);
  }
  for (let r = 1; r < rings; r++) {
    const base0 = 1 + (r - 1) * sectors;
    const base1 = 1 + r * sectors;
    for (let s = 0; s < sectors; s++) {
      const next = (s + 1) % sectors;
      indices.push(base0 + s, base0 + next, base1 + next);
      indices.push(base0 + s, base1 + next, base1 + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted realistic Jiangnan Koi fish with vertex-colored Kohaku / Yamabuki markings & waving tail */
function createRealisticKoi(
  primaryHex: number,
  accentHex: number,
  seed: number,
  idx: number,
): THREE.Group {
  const koi = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.26,
    metalness: 0.06,
  });

  // Smooth fusiform koi body along +Z
  const profile = [
    new THREE.Vector2(0.0, 0.25),
    new THREE.Vector2(0.036, 0.20),
    new THREE.Vector2(0.062, 0.11),
    new THREE.Vector2(0.064, 0.01),
    new THREE.Vector2(0.044, -0.10),
    new THREE.Vector2(0.022, -0.20),
    new THREE.Vector2(0.010, -0.26),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 7);
  bodyGeo.rotateX(Math.PI / 2);

  // Paint organic Kohaku / Sanke dorsal markings into vertex colors & merge dorsal/pectoral fins into 1 body mesh!
  const c1 = new THREE.Color(primaryHex);
  const c2 = new THREE.Color(accentHex);
  const finColor = new THREE.Color(0xfaf2e6);
  const pos = bodyGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const patch = Math.sin(z * 16 + seed + idx * 2.1) * Math.cos(x * 18 - idx);
    const isDorsal = y > -0.015;
    const blend = isDorsal && patch > -0.12 ? 1 : 0;
    tmp.copy(c2).lerp(c1, blend);
    if (y < -0.015) tmp.multiplyScalar(0.92);
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  bodyGeo.scale(0.84, 1.06, 1.0);

  const koiStaticGeos: THREE.BufferGeometry[] = [bodyGeo];
  const colorizeFin = (g: THREE.BufferGeometry) => {
    const cnt = g.attributes.position.count;
    const fCols = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      fCols[i * 3] = finColor.r;
      fCols[i * 3 + 1] = finColor.g;
      fCols[i * 3 + 2] = finColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(fCols, 3));
    return g;
  };

  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0, 0);
  dorsalShape.quadraticCurveTo(0.04, 0.08, 0.14, 0.06);
  dorsalShape.lineTo(0.18, 0);
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ShapeGeometry(dorsalShape, 3);
  dorsalGeo.rotateY(Math.PI / 2);
  translateGeometry(dorsalGeo, 0, 0.048, 0.08);
  koiStaticGeos.push(colorizeFin(dorsalGeo));

  for (const sx of [-1, 1]) {
    const pecShape = new THREE.Shape();
    pecShape.moveTo(0, 0);
    pecShape.quadraticCurveTo(sx * 0.09, 0.03, sx * 0.13, -0.05);
    pecShape.quadraticCurveTo(sx * 0.06, -0.08, 0, -0.03);
    pecShape.closePath();
    const pecGeo = new THREE.ShapeGeometry(pecShape, 3);
    pecGeo.rotateX(-Math.PI / 2);
    translateGeometry(pecGeo, sx * 0.045, -0.018, 0.09);
    koiStaticGeos.push(colorizeFin(pecGeo));
  }
  // Forked caudal tail fin merged cleanly into the single 1-draw-call koi body mesh
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.quadraticCurveTo(0.08, 0.06, 0.13, 0.09);
  tailShape.lineTo(0.05, 0.01);
  tailShape.lineTo(0.13, -0.09);
  tailShape.quadraticCurveTo(0.08, -0.06, 0, 0);
  tailShape.closePath();
  const tailGeo = new THREE.ShapeGeometry(tailShape, 3);
  tailGeo.rotateY(Math.PI / 2);
  translateGeometry(tailGeo, 0, 0, -0.25);
  {
    const cnt = tailGeo.attributes.position.count;
    const tCols = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      tCols[i * 3] = c1.r;
      tCols[i * 3 + 1] = c1.g;
      tCols[i * 3 + 2] = c1.b;
    }
    tailGeo.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
  }
  koiStaticGeos.push(tailGeo);

  bodyMat.side = THREE.DoubleSide;
  const body = new THREE.Mesh(mergeIndexedGeometries(koiStaticGeos), bodyMat);
  koi.add(body);

  koi.position.set(0, -0.08, 0);
  koi.userData.koiSwim = {
    radius: 0.65 + idx * 0.34,
    speed: 0.38 + idx * 0.13,
    phase: idx * 1.9 + seed,
  };
  return koi;
}

// ============================================================================
// 6. All Nine Photorealistic Classical Suzhou Flora Species Builders
// ============================================================================

function createFoliageMaterial(
  map: THREE.CanvasTexture,
  initialColor: number,
  opts: { alphaTest?: number; roughness?: number; vertexColors?: boolean } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map,
    color: initialColor,
    vertexColors: opts.vertexColors ?? true,
    alphaTest: opts.alphaTest ?? 0.38,
    side: THREE.DoubleSide,
    roughness: opts.roughness ?? 0.72,
    metalness: 0.0,
  });
}

/**
 * 6.1 垂柳 (tree_willow): Seamless Unified 3-Tier Parabolic Fountain-Arch Salix babylonica
 * - Zero separate bushy crown hat & zero horizontal seam!
 * - Tier 1 Apex Fountain Arches rise above the upper crown (y ≈ 4.1–4.7m), bend over in a
 *   graceful sunlit parabolic dome, and cascade smoothly over Tier 2 Mid-Crown Arches and
 *   Tier 3 Outer Perimeter Curtains — all sharing ONE unified leaf language, material,
 *   and continuous 3D dome-normal + sunlight/core-AO shading field.
 */
function buildWillowTree(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 11.3);
  const barkMat = helpers.createBarkMaterial('dark');
  const barkGeos: THREE.BufferGeometry[] = [];

  // Expressive leaning lakeside willow trunk with flared 5-lobe buttress roots (板根)
  const leanAng = rng() * Math.PI * 2;
  const leanDist = 0.42 + rng() * 0.26;
  const leanX = Math.cos(leanAng) * leanDist;
  const leanZ = Math.sin(leanAng) * leanDist;

  const crownBase = new THREE.Vector3(leanX, 2.55 + rng() * 0.22, leanZ);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.09, 0),
    new THREE.Vector3(leanX * 0.22, 0.78, leanZ * 0.22),
    new THREE.Vector3(leanX * 0.62, 1.72, leanZ * 0.62),
    crownBase.clone(),
  ]);
  barkGeos.push(
    buildTaperedCurvedBranch(trunkCurve, 0.22, 0.135, 10, 7, {
      rootFlare: 0.14,
      buttressLobes: 5,
      flarePhase: rng() * Math.PI * 2,
      gnarl: 0.065,
      gnarlPhase: seed,
      vScale: 0.78,
    }),
  );

  // Unified 3D shading volume covering the entire willow fountain from apex to trailing tips
  const crownCenter = new THREE.Vector3(crownBase.x, crownBase.y + 0.92, crownBase.z);
  const willowField: UnifiedWillowField = {
    center: crownCenter,
    bottomY: 0.55,
    topY: crownBase.y + 2.15,
    radiusXZ: 2.35,
  };

  interface FountainAnchor {
    pos: THREE.Vector3;
    outDir: THREE.Vector3;
    tier: 'apex' | 'mid' | 'outer';
  }
  const fountainAnchors: FountainAnchor[] = [];
  const innerTwigCards: FoliageCardSpec[] = [];

  // 4 high ascending inner leader boughs reaching up to y ≈ 3.85–4.25m to anchor the Apex Fountain Tier!
  for (let u = 0; u < 4; u++) {
    const uAz = (u / 4) * Math.PI * 2 + seed * 0.35 + (rng() - 0.5) * 0.35;
    const uReach = 0.48 + rng() * 0.32;
    const uTopY = crownBase.y + 1.25 + rng() * 0.36;
    const uStart = trunkCurve.getPoint(0.86 + (u % 2) * 0.08);
    const uMid = new THREE.Vector3(
      uStart.x + Math.cos(uAz) * uReach * 0.45,
      lerp(uStart.y, uTopY, 0.62),
      uStart.z + Math.sin(uAz) * uReach * 0.45,
    );
    const uTip = new THREE.Vector3(
      uStart.x + Math.cos(uAz) * uReach,
      uTopY,
      uStart.z + Math.sin(uAz) * uReach,
    );
    const uCurve = new THREE.CatmullRomCurve3([uStart, uMid, uTip]);
    barkGeos.push(
      buildTaperedCurvedBranch(uCurve, 0.062, 0.016, 5, 4, {
        gnarl: 0.035,
        gnarlPhase: seed + u * 2.1,
      }),
    );

    // Anchor 5 overlapping sweeping Tier-1 Apex Fountain Arches radiating out from each upper leader
    for (let k = 0; k < 5; k++) {
      const fanAz = uAz + (k - 2) * 0.38 + (rng() - 0.5) * 0.22;
      const tPt = uCurve.getPoint(0.58 + (k % 3) * 0.20);
      fountainAnchors.push({
        pos: tPt.clone(),
        outDir: new THREE.Vector3(Math.cos(fanAz), 0, Math.sin(fanAz)),
        tier: 'apex',
      });
    }
  }

  // 6 central apex fountain arches rising from the dead center of the crown so bird's-eye views have zero center hole
  for (let c = 0; c < 6; c++) {
    const cAz = (c / 6) * Math.PI * 2 + seed * 0.45 + (rng() - 0.5) * 0.25;
    fountainAnchors.push({
      pos: new THREE.Vector3(
        crownCenter.x + Math.cos(cAz) * 0.16,
        crownBase.y + 1.34 + rng() * 0.18,
        crownCenter.z + Math.sin(cAz) * 0.16,
      ),
      outDir: new THREE.Vector3(Math.cos(cAz), 0, Math.sin(cAz)),
      tier: 'apex',
    });
  }

  // 8 sweeping arched primary boughs + secondary limbs & bare drooping winter twigs
  const boughCount = 8;
  for (let i = 0; i < boughCount; i++) {
    const az = (i / boughCount) * Math.PI * 2 + (rng() - 0.5) * 0.28 + seed * 0.2;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    const reach = 1.48 + (i % 3) * 0.32 + rng() * 0.24;
    const peakY = crownBase.y + 0.96 + (i % 2) * 0.42 + rng() * 0.24;
    const tipY = peakY - (0.22 + rng() * 0.30);

    const bStart = trunkCurve.getPoint(0.75 + (i % 3) * 0.10);
    const bMid1 = new THREE.Vector3(
      bStart.x + cosA * reach * 0.44,
      lerp(bStart.y, peakY, 0.85),
      bStart.z + sinA * reach * 0.44,
    );
    const bMid2 = new THREE.Vector3(
      bStart.x + cosA * reach * 0.78,
      peakY + 0.08,
      bStart.z + sinA * reach * 0.78,
    );
    const bTip = new THREE.Vector3(bStart.x + cosA * reach, tipY, bStart.z + sinA * reach);

    const bCurve = new THREE.CatmullRomCurve3([bStart, bMid1, bMid2, bTip]);
    barkGeos.push(
      buildTaperedCurvedBranch(bCurve, 0.082, 0.022, 7, 5, {
        gnarl: 0.04,
        gnarlPhase: seed + i,
      }),
    );

    const outVec = new THREE.Vector3(cosA, 0, sinA);
    // Mid-tier arches emerging smoothly along the arched primary bough shoulders
    fountainAnchors.push({ pos: bCurve.getPoint(0.52), outDir: outVec, tier: 'mid' });
    fountainAnchors.push({ pos: bCurve.getPoint(0.76), outDir: outVec, tier: 'mid' });
    // Outer perimeter waterfall curtains cascading off the outer tips
    fountainAnchors.push({ pos: bTip.clone(), outDir: outVec, tier: 'outer' });

    // 1–2 subtle feathery narrow-leaf shoots woven lightly along each inner bough (NOT a bright hat!)
    const shootPt = bCurve.getPoint(0.45 + (i % 2) * 0.22);
    const shift = (rng() - 0.5) * 0.08;
    innerTwigCards.push({
      pos: new THREE.Vector3(shootPt.x, shootPt.y + 0.04, shootPt.z),
      rotEuler: new THREE.Euler(0.18 + (rng() - 0.5) * 0.35, az + (rng() - 0.5) * 0.9, (rng() - 0.5) * 0.35, 'YXZ'),
      width: 0.68 + rng() * 0.24,
      height: 0.68 + rng() * 0.24,
      cupX: 0.22,
      cupY: 0.22,
      tintR: 1 + shift * 0.5,
      tintG: 1 + shift * 0.2,
      tintB: 1 - shift * 0.45,
      domeCenter: crownCenter,
      domeRadius: 2.35,
    });

    // 2–3 arched secondary limbs + delicate bare drooping winter shoots
    const secCount = i % 2 === 0 ? 3 : 2;
    for (let s = 0; s < secCount; s++) {
      const st = 0.40 + (s / secCount) * 0.46;
      const sOrigin = bCurve.getPoint(st);
      const sAz = az + (s % 2 === 0 ? 1 : -1) * (0.40 + rng() * 0.34);
      const sReach = 0.68 + rng() * 0.52;
      const sEnd = new THREE.Vector3(
        sOrigin.x + Math.cos(sAz) * sReach,
        sOrigin.y + 0.22 - rng() * 0.36,
        sOrigin.z + Math.sin(sAz) * sReach,
      );
      const sMid = sOrigin.clone().lerp(sEnd, 0.55);
      sMid.y += 0.22;
      const sCurve = new THREE.CatmullRomCurve3([sOrigin, sMid, sEnd]);
      barkGeos.push(buildTaperedCurvedBranch(sCurve, 0.036, 0.011, 5, 4, { gnarl: 0.03 }));

      const sOut = new THREE.Vector3(Math.cos(sAz), 0, Math.sin(sAz));
      fountainAnchors.push({ pos: sCurve.getPoint(0.58), outDir: sOut, tier: 'mid' });
      fountainAnchors.push({ pos: sEnd.clone(), outDir: sOut, tier: 'outer' });

      // Delicate bare drooping winter twig shoot (poetic bare silhouette in winter!)
      const twEnd = new THREE.Vector3(
        sEnd.x + Math.cos(sAz) * 0.18,
        sEnd.y - (0.68 + rng() * 0.45),
        sEnd.z + Math.sin(sAz) * 0.18,
      );
      const twMid = sEnd.clone().lerp(twEnd, 0.45);
      twMid.x += Math.cos(sAz) * 0.14;
      twMid.z += Math.sin(sAz) * 0.14;
      barkGeos.push(
        buildTaperedCurvedBranch(
          new THREE.CatmullRomCurve3([sEnd, twMid, twEnd]),
          0.012,
          0.004,
          3,
          3,
          { gnarl: 0.02 },
        ),
      );

      if (s === 0) {
        const sPt = sCurve.getPoint(0.52);
        const sShift = (rng() - 0.5) * 0.08;
        innerTwigCards.push({
          pos: new THREE.Vector3(sPt.x, sPt.y + 0.02, sPt.z),
          rotEuler: new THREE.Euler(0.15 + (rng() - 0.5) * 0.3, sAz + (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.35, 'YXZ'),
          width: 0.62 + rng() * 0.20,
          height: 0.62 + rng() * 0.20,
          cupX: 0.20,
          cupY: 0.20,
          tintR: 1 + sShift * 0.5,
          tintG: 1 + sShift * 0.2,
          tintB: 1 - sShift * 0.45,
          domeCenter: crownCenter,
          domeRadius: 2.35,
        });
      }
    }
  }

  // Merge entire wooden willow skeleton into 1 static draw call
  const barkMesh = new THREE.Mesh(mergeIndexedGeometries(barkGeos), barkMat);
  parts.timber.add(barkMesh);

  // Build subtle feathery inner-bough willow shoots shaded with the EXACT SAME unified field & material params!
  const innerMat = createFoliageMaterial(getWillowCrownTexture(), 0x8aa862, {
    alphaTest: 0.34,
    roughness: 0.70,
  });
  const innerGeo = buildFoliageCloudGeometry(innerTwigCards, crownCenter, 2.35, {
    aoMin: 0.62,
    aoMax: 1.04,
    upBlend: 0.26,
    pivotOffset: crownBase,
  });
  // Re-evaluate inner shoot vertices with the EXACT SAME continuous willow lighting/normal field!
  {
    const posAttr = innerGeo.attributes.position as THREE.BufferAttribute;
    const normAttr = innerGeo.attributes.normal as THREE.BufferAttribute;
    const colAttr = innerGeo.attributes.color as THREE.BufferAttribute;
    const tmpN: [number, number, number] = [0, 1, 0];
    const tmpC: [number, number, number] = [1, 1, 1];
    const zeroBias = new THREE.Vector3(0, 0.35, 0);
    for (let i = 0; i < posAttr.count; i++) {
      const wx = posAttr.getX(i) + crownBase.x;
      const wy = posAttr.getY(i) + crownBase.y;
      const wz = posAttr.getZ(i) + crownBase.z;
      sampleUnifiedWillowShading(wx, wy, wz, willowField, zeroBias, 1.0, 1.0, 1.0, tmpN, tmpC);
      normAttr.setXYZ(i, tmpN[0], tmpN[1], tmpN[2]);
      colAttr.setXYZ(i, tmpC[0], tmpC[1], tmpC[2]);
    }
    normAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.position.copy(crownBase);
  tagFoliage(innerMesh, 'willow');
  tagWindSway(innerMesh, 'canopy_sway', seed, 0.45);
  parts.roof.add(innerMesh);

  // Unified 3-Tier Parabolic Fountain-Arch Canopy (Apex + Mid-Crown + Outer Curtains)
  // ONE shared material, ONE shared leaf texture, ONE continuous 3D shading field!
  const drapeMat = createFoliageMaterial(getWillowDrapeTexture(), 0x8aa862, {
    alphaTest: 0.34,
    roughness: 0.70,
  });
  const phaseBuckets = 2;
  const bucketGeos: THREE.BufferGeometry[][] = Array.from({ length: phaseBuckets }, () => []);
  const bucketPivots: THREE.Vector3[] = [];
  for (let b = 0; b < phaseBuckets; b++) {
    const ba = (b / phaseBuckets) * Math.PI * 2 + seed * 0.3;
    bucketPivots.push(
      new THREE.Vector3(
        crownCenter.x + Math.cos(ba) * 0.48,
        crownCenter.y + 0.16,
        crownCenter.z + Math.sin(ba) * 0.48,
      ),
    );
  }

  for (let d = 0; d < fountainAnchors.length; d++) {
    const anchor = fountainAnchors[d];
    const bucketIdx = d % phaseBuckets;
    const pivotPos = bucketPivots[bucketIdx];

    let drapeLen: number;
    let drapeW: number;
    let archRise: number;
    let archOut: number;
    let addCross: boolean;

    if (anchor.tier === 'apex') {
      // Tier 1: High parabolic crown fountain arches rising above apex & cascading over mid shoulders!
      archRise = 0.56 + rng() * 0.34;
      archOut = 0.85 + rng() * 0.48;
      drapeLen = 1.65 + rng() * 0.68;
      drapeW = 0.74 + rng() * 0.24;
      addCross = d % 2 === 0;
    } else if (anchor.tier === 'mid') {
      // Tier 2: Mid-crown shoulder arches bridging smoothly between apex cascade & outer perimeter
      const maxClear = Math.max(1.45, anchor.pos.y - (0.55 + rng() * 0.65));
      archRise = 0.28 + rng() * 0.20;
      archOut = 0.50 + rng() * 0.34;
      drapeLen = Math.min(1.92 + rng() * 0.75, maxClear);
      drapeW = 0.66 + rng() * 0.20;
      addCross = d % 3 === 0;
    } else {
      // Tier 3: Outer perimeter cascading curtains trailing organically above pond & ground
      const maxClear = Math.max(1.35, anchor.pos.y - (0.30 + rng() * 0.68));
      archRise = 0.14 + rng() * 0.16;
      archOut = 0.30 + rng() * 0.24;
      drapeLen = Math.min(2.15 + rng() * 0.90, maxClear);
      drapeW = 0.62 + rng() * 0.20;
      addCross = d % 2 === 0;
    }

    const breezeCurl = 0.08 + rng() * 0.12;
    const jitterPos = anchor.pos
      .clone()
      .add(new THREE.Vector3((rng() - 0.5) * 0.16, (rng() - 0.5) * 0.10, (rng() - 0.5) * 0.16));

    bucketGeos[bucketIdx].push(
      buildWillowDrapeGeometry(
        jitterPos,
        anchor.outDir,
        pivotPos,
        willowField,
        drapeLen,
        drapeW,
        archRise,
        archOut,
        breezeCurl,
        addCross,
        rng,
      ),
    );
  }

  for (let b = 0; b < phaseBuckets; b++) {
    if (bucketGeos[b].length === 0) continue;
    const swayGroup = new THREE.Group();
    swayGroup.position.copy(bucketPivots[b]);
    tagFoliage(swayGroup, 'willow');
    tagWindSway(swayGroup, 'willow_strand', seed + b * 0.95, 0.78 + (b % 3) * 0.16);

    const mesh = new THREE.Mesh(mergeIndexedGeometries(bucketGeos[b]), drapeMat);
    tagFoliage(mesh, 'willow');
    swayGroup.add(mesh);
    parts.roof.add(swayGroup);
  }
}

/** 6.2 古松 / 罗汉松 (tree_pine): Sinuous bonsai trunk + twisting limbs + 6 layered needle-fan cloud pads */
function buildPineTree(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 23.7);
  const barkMat = helpers.createBarkMaterial('pine');
  const snowMat = helpers.createSnowMaterial();
  const barkGeos: THREE.BufferGeometry[] = [];
  const snowGeos: THREE.BufferGeometry[] = [];
  const cards: FoliageCardSpec[] = [];

  // Expressive sinuous Suzhou bonsai pine trunk
  const twist = (rng() - 0.5) * 0.8;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.09, 0),
    new THREE.Vector3(0.32 * Math.cos(twist), 0.95, 0.24 * Math.sin(twist)),
    new THREE.Vector3(-0.24, 2.15, -0.14),
    new THREE.Vector3(0.28, 3.25, 0.14),
    new THREE.Vector3(0.10, 4.05, 0.04),
  ]);
  barkGeos.push(
    buildTaperedCurvedBranch(trunkCurve, 0.23, 0.085, 16, 9, {
      rootFlare: 0.15,
      buttressLobes: 5,
      flarePhase: rng() * Math.PI * 2,
      gnarl: 0.08,
      gnarlPhase: seed,
      vScale: 0.85,
    }),
  );

  // 6 asymmetric tiered Suzhou bonsai pine cloud pads
  const padSpecs: Array<{ pos: THREE.Vector3; rx: number; ry: number; rz: number; trunkT: number; count: number }> = [
    { pos: new THREE.Vector3(0.18, 4.22, 0.06), rx: 1.18, ry: 0.36, rz: 1.08, trunkT: 0.96, count: 28 },
    { pos: new THREE.Vector3(1.26, 3.38, 0.42), rx: 1.38, ry: 0.40, rz: 1.18, trunkT: 0.78, count: 30 },
    { pos: new THREE.Vector3(-1.12, 3.12, -0.34), rx: 1.28, ry: 0.38, rz: 1.12, trunkT: 0.72, count: 28 },
    { pos: new THREE.Vector3(0.68, 2.52, -1.04), rx: 1.16, ry: 0.34, rz: 1.02, trunkT: 0.58, count: 26 },
    { pos: new THREE.Vector3(-0.82, 2.18, 0.88), rx: 1.08, ry: 0.33, rz: 0.98, trunkT: 0.48, count: 26 },
    { pos: new THREE.Vector3(1.48, 2.28, 0.15), rx: 0.94, ry: 0.30, rz: 0.86, trunkT: 0.52, count: 24 },
  ];

  const swayPivot = new THREE.Vector3(0, 2.15, 0);

  for (let idx = 0; idx < padSpecs.length; idx++) {
    const pad = padSpecs[idx];
    const p = pad.pos.clone();
    p.x += (rng() - 0.5) * 0.22;
    p.z += (rng() - 0.5) * 0.22;

    // Twisting cantilevered bonsai bough supporting the pad from underneath
    const origin = trunkCurve.getPoint(pad.trunkT);
    const padUnder = new THREE.Vector3(p.x, p.y - pad.ry * 0.55, p.z);
    const sideDir = new THREE.Vector3(-(p.z - origin.z), 0, p.x - origin.x).normalize().multiplyScalar((idx % 2 === 0 ? 1 : -1) * 0.22);
    const bCurve = pushCurvedLimb(barkGeos, origin, padUnder, 0.088, 0.026, -0.14, sideDir, 9, 6);

    // 3 short forked woody sub-shoots spreading inside the pad underside
    for (let s = 0; s < 3; s++) {
      const sa = (s / 3) * Math.PI * 2 + seed + idx;
      const subStart = bCurve.getPoint(0.66 + s * 0.1);
      const subEnd = new THREE.Vector3(
        p.x + Math.cos(sa) * pad.rx * 0.62,
        p.y - 0.05,
        p.z + Math.sin(sa) * pad.rz * 0.62,
      );
      pushCurvedLimb(barkGeos, subStart, subEnd, 0.032, 0.011, 0.08, new THREE.Vector3(0, 0, 0), 5, 4);
    }

    // 24–30 layered curved pine needle fan cards forming a dense, spiky, cloud-like pine pad (ZERO solid pancake!)
    const padCenter = new THREE.Vector3(p.x, p.y + 0.02, p.z);
    populateEllipsoidFoliageCloud(
      cards,
      padCenter,
      pad.rx * 0.86,
      pad.ry * 0.92,
      pad.rz * 0.86,
      pad.count,
      [0.64, 0.96],
      rng,
      {
        tiltPitchRange: [-0.25, 0.42],
        cupStrength: 0.22,
        flatness: 0.65,
      },
    );

    // Conforming organic snow drift pillow tucked subtly over pad upper surface (winter + snow only)
    const snowGeo = createPineSnowPillowGeometry(pad.rx * 0.82, pad.rz * 0.80, 0.22, seed + idx * 3.1);
    translateGeometry(snowGeo, p.x, p.y + pad.ry * 0.35, p.z);
    snowGeos.push(snowGeo);
  }

  parts.timber.add(new THREE.Mesh(mergeIndexedGeometries(barkGeos), barkMat));

  const needleMat = createFoliageMaterial(getPineClusterTexture(), 0x2b4735, {
    alphaTest: 0.36,
    roughness: 0.78,
  });
  const needleGeo = buildFoliageCloudGeometry(cards, new THREE.Vector3(0.1, 3.1, 0.05), 1.45, {
    aoMin: 0.42,
    aoMax: 1.08,
    upBlend: 0.26,
    pivotOffset: swayPivot,
  });
  const needleMesh = new THREE.Mesh(needleGeo, needleMat);
  needleMesh.position.copy(swayPivot);
  tagFoliage(needleMesh, 'evergreen');
  tagWindSway(needleMesh, 'canopy_sway', seed, 0.35);
  parts.roof.add(needleMesh);

  const snowMesh = new THREE.Mesh(mergeIndexedGeometries(snowGeos), snowMat);
  snowMesh.userData.winterSnow = true;
  snowMesh.visible = false;
  parts.roof.add(snowMesh);
}

/** 6.3 江南红枫 / 鸡爪槭 (tree_maple): Multi-stemmed crooked dark skeleton + 7 airy horizontal palmate tiers */
function buildMapleTree(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 37.9);
  const barkMat = helpers.createBarkMaterial('dark');
  const barkGeos: THREE.BufferGeometry[] = [];
  const cards: FoliageCardSpec[] = [];

  // Multi-stemmed sculptural Japanese maple lower trunk splitting organically at y = 0.85m
  const forkPt = new THREE.Vector3((rng() - 0.5) * 0.14, 0.92, (rng() - 0.5) * 0.14);
  const lowerTrunk = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(forkPt.x * 0.4, 0.44, forkPt.z * 0.4),
    forkPt.clone(),
  ]);
  barkGeos.push(
    buildTaperedCurvedBranch(lowerTrunk, 0.18, 0.125, 8, 8, {
      rootFlare: 0.11,
      buttressLobes: 4,
      flarePhase: rng() * Math.PI * 2,
      gnarl: 0.05,
    }),
  );

  // 7 graceful horizontal spreading Japanese-maple tiers
  const tierSpecs: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number; count: number }> = [
    { x: 0.08, y: 3.45, z: -0.06, rx: 1.25, ry: 0.42, rz: 1.18, count: 24 },
    { x: -1.08, y: 2.72, z: 0.44, rx: 1.18, ry: 0.36, rz: 1.06, count: 22 },
    { x: 1.12, y: 2.86, z: -0.34, rx: 1.22, ry: 0.38, rz: 1.08, count: 22 },
    { x: 0.38, y: 2.28, z: 1.08, rx: 1.05, ry: 0.34, rz: 0.98, count: 18 },
    { x: -0.58, y: 2.38, z: -0.96, rx: 1.04, ry: 0.34, rz: 0.96, count: 18 },
    { x: 1.24, y: 2.15, z: 0.62, rx: 0.92, ry: 0.30, rz: 0.88, count: 16 },
    { x: -0.32, y: 3.82, z: 0.24, rx: 0.96, ry: 0.34, rz: 0.90, count: 16 },
  ];

  const swayPivot = new THREE.Vector3(0, 1.55, 0);

  for (let i = 0; i < tierSpecs.length; i++) {
    const t = tierSpecs[i];
    const tip = new THREE.Vector3(
      t.x + (rng() - 0.5) * 0.22,
      t.y + (rng() - 0.5) * 0.14,
      t.z + (rng() - 0.5) * 0.22,
    );
    const underTip = new THREE.Vector3(tip.x, tip.y - 0.18, tip.z);
    const sideCurve = new THREE.Vector3((rng() - 0.5) * 0.35, 0, (rng() - 0.5) * 0.35);
    const limb = pushCurvedLimb(barkGeos, forkPt, underTip, 0.072, 0.020, 0.18, sideCurve, 9, 6);

    // 4 delicate forked horizontal winter twigs spreading across each tier (breathtaking in winter!)
    for (let f = 0; f < 4; f++) {
      const fOrigin = limb.getPoint(0.55 + (f / 4) * 0.42);
      const fa = Math.atan2(tip.z, tip.x) + (f - 1.5) * 0.62 + (rng() - 0.5) * 0.25;
      const fReach = 0.52 + rng() * 0.45;
      const fEnd = new THREE.Vector3(
        fOrigin.x + Math.cos(fa) * fReach,
        fOrigin.y + 0.12 + rng() * 0.18,
        fOrigin.z + Math.sin(fa) * fReach,
      );
      pushCurvedLimb(barkGeos, fOrigin, fEnd, 0.022, 0.006, 0.06, new THREE.Vector3(0, 0, 0), 5, 4);
    }

    // Airy horizontal Japanese maple foliage cloud tier (136 cards total!)
    populateEllipsoidFoliageCloud(
      cards,
      tip,
      t.rx * 0.88,
      t.ry,
      t.rz * 0.88,
      t.count,
      [0.64, 0.96],
      rng,
      {
        tiltPitchRange: [-0.22, 0.38],
        cupStrength: 0.22,
        flatness: 0.72,
      },
    );
  }

  parts.timber.add(new THREE.Mesh(mergeIndexedGeometries(barkGeos), barkMat));

  const mapleMat = createFoliageMaterial(getMapleSprayTexture(), 0x6ca14d, {
    alphaTest: 0.36,
    roughness: 0.70,
  });
  const mapleGeo = buildFoliageCloudGeometry(cards, new THREE.Vector3(0, 2.85, 0), 1.65, {
    aoMin: 0.45,
    aoMax: 1.10,
    upBlend: 0.24,
    pivotOffset: swayPivot,
  });
  const mapleMesh = new THREE.Mesh(mapleGeo, mapleMat);
  mapleMesh.position.copy(swayPivot);
  tagFoliage(mapleMesh, 'maple');
  tagWindSway(mapleMesh, 'canopy_sway', seed, 0.58);
  parts.roof.add(mapleMesh);
}

/** 6.4 古梅 (tree_plum): Gnarled ancient dark plum skeleton + winter/spring blossoms + airy summer crown */
function buildPlumTree(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 53.1);
  const barkMat = helpers.createBarkMaterial('dark');
  const barkGeos: THREE.BufferGeometry[] = [];
  const twigAnchors: THREE.Vector3[] = [];

  // Iconic gnarled twisted ancient plum trunk (曲干苍枝)
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(-0.28, 0.82, 0.14),
    new THREE.Vector3(0.26, 1.62, -0.14),
    new THREE.Vector3(0.84, 2.38, 0.24),
    new THREE.Vector3(1.38, 2.68, 0.42),
  ]);
  barkGeos.push(
    buildTaperedCurvedBranch(trunkCurve, 0.17, 0.032, 16, 8, {
      rootFlare: 0.11,
      buttressLobes: 4,
      flarePhase: rng() * Math.PI * 2,
      gnarl: 0.085,
      gnarlPhase: seed,
    }),
  );

  // Expressive cantilevered crooked counter-boughs (疏影横斜)
  const boughCurves: THREE.CatmullRomCurve3[] = [
    trunkCurve,
    new THREE.CatmullRomCurve3([
      trunkCurve.getPoint(0.45),
      new THREE.Vector3(-0.62, 1.88, 0.34),
      new THREE.Vector3(-1.26, 2.32, 0.56),
      new THREE.Vector3(-1.58, 2.48, 0.62),
    ]),
    new THREE.CatmullRomCurve3([
      trunkCurve.getPoint(0.60),
      new THREE.Vector3(0.18, 2.46, -0.58),
      new THREE.Vector3(-0.18, 2.98, -0.92),
    ]),
    new THREE.CatmullRomCurve3([
      trunkCurve.getPoint(0.55),
      new THREE.Vector3(0.24, 2.48, 0.52),
      new THREE.Vector3(0.12, 3.12, 0.68),
    ]),
    new THREE.CatmullRomCurve3([
      trunkCurve.getPoint(0.72),
      new THREE.Vector3(0.95, 2.86, -0.28),
      new THREE.Vector3(1.24, 3.16, -0.54),
    ]),
  ];

  for (let b = 1; b < boughCurves.length; b++) {
    barkGeos.push(
      buildTaperedCurvedBranch(boughCurves[b], 0.072 - b * 0.008, 0.015, 10, 6, {
        gnarl: 0.07,
        gnarlPhase: seed + b,
      }),
    );
  }

  // Angular crooked plum shoots along all boughs
  for (let b = 0; b < boughCurves.length; b++) {
    const curve = boughCurves[b];
    const startT = b === 0 ? 0.42 : 0.25;
    for (let s = 0; s < 5; s++) {
      const st = lerp(startT, 0.96, s / 4);
      const origin = curve.getPoint(st);
      const a = rng() * Math.PI * 2;
      const len = 0.45 + rng() * 0.48;
      const elbow = new THREE.Vector3(
        origin.x + Math.cos(a) * len * 0.48,
        origin.y + 0.14 + (rng() - 0.35) * 0.24,
        origin.z + Math.sin(a) * len * 0.48,
      );
      const end = new THREE.Vector3(
        elbow.x + Math.cos(a + (rng() - 0.5) * 0.9) * len * 0.56,
        elbow.y + 0.18 + (rng() - 0.25) * 0.28,
        elbow.z + Math.sin(a + (rng() - 0.5) * 0.9) * len * 0.56,
      );
      barkGeos.push(
        buildTaperedCurvedBranch(new THREE.CatmullRomCurve3([origin, elbow, end]), 0.022, 0.006, 6, 4, {
          gnarl: 0.05,
        }),
      );
      twigAnchors.push(elbow, end);
    }
  }

  parts.timber.add(new THREE.Mesh(mergeIndexedGeometries(barkGeos), barkMat));

  const swayPivot = new THREE.Vector3(0.05, 1.45, 0.02);
  const crownCenter = new THREE.Vector3(0.05, 2.55, 0.08);

  // Winter & Spring Plum Blossom Sprays (56 curved alpha-tested plum blossom cards + 3D hero blossoms)
  const blossomCards: FoliageCardSpec[] = [];
  for (let i = 0; i < twigAnchors.length; i++) {
    const p = twigAnchors[i];
    const copies = i % 2 === 0 ? 2 : 1;
    for (let c = 0; c < copies; c++) {
      const sz = 0.54 + rng() * 0.34;
      blossomCards.push({
        pos: new THREE.Vector3(
          p.x + (rng() - 0.5) * 0.24,
          p.y + (rng() - 0.5) * 0.18,
          p.z + (rng() - 0.5) * 0.24,
        ),
        rotEuler: new THREE.Euler(
          (rng() - 0.5) * 0.85,
          rng() * Math.PI * 2,
          (rng() - 0.5) * 0.85,
          'YXZ',
        ),
        width: sz,
        height: sz,
        cupX: 0.20,
        cupY: 0.20,
        tintR: 0.98 + rng() * 0.08,
        tintG: 0.94 + rng() * 0.08,
        tintB: 0.96 + rng() * 0.08,
        domeCenter: crownCenter,
        domeRadius: 1.65,
      });
    }
  }

  const plumBlosMat = createFoliageMaterial(getPlumBlossomTexture(), 0xd95674, {
    alphaTest: 0.34,
    roughness: 0.62,
  });
  const plumBlosGeo = buildFoliageCloudGeometry(blossomCards, crownCenter, 1.75, {
    aoMin: 0.68,
    aoMax: 1.08,
    upBlend: 0.28,
    pivotOffset: swayPivot,
  });
  const plumBlosMesh = new THREE.Mesh(plumBlosGeo, plumBlosMat);
  plumBlosMesh.position.copy(swayPivot);
  tagFoliage(plumBlosMesh, 'plum_blossom');
  tagWindSway(plumBlosMesh, 'canopy_sway', seed, 0.45);
  parts.roof.add(plumBlosMesh);

  // 18 sculptural 3D 5-petal hero plum florets perched on prominent twigs for macro close-up beauty
  const floretGeos: THREE.BufferGeometry[] = [];
  const pBase = new THREE.Color(0xc84a68);
  const pTip = new THREE.Color(0xfff0f4);
  const dummyMat = new THREE.Matrix4();
  const petalQ = new THREE.Quaternion();
  const flowerQ = new THREE.Quaternion();
  const euler = new THREE.Euler();

  for (let i = 0; i < Math.min(18, twigAnchors.length); i++) {
    const anchor = twigAnchors[(i * 3) % twigAnchors.length];
    euler.set((rng() - 0.5) * 1.1, rng() * Math.PI * 2, (rng() - 0.5) * 1.1);
    flowerQ.setFromEuler(euler);
    for (let p = 0; p < 5; p++) {
      const petal = createCuppedPetalGeometry(0.068, 0.056, 0.014, 0.008, pBase, pTip);
      const pa = (p / 5) * Math.PI * 2;
      petalQ.setFromEuler(new THREE.Euler(1.18, pa, 0, 'YXZ'));
      petalQ.premultiply(flowerQ);
      dummyMat.compose(
        new THREE.Vector3(anchor.x - swayPivot.x, anchor.y - swayPivot.y, anchor.z - swayPivot.z),
        petalQ,
        new THREE.Vector3(1, 1, 1),
      );
      petal.applyMatrix4(dummyMat);
      floretGeos.push(petal);
    }
  }
  const heroFloretMat = new THREE.MeshStandardMaterial({
    color: 0xd95674,
    vertexColors: true,
    roughness: 0.56,
    side: THREE.DoubleSide,
  });
  const heroFloretMesh = new THREE.Mesh(mergeIndexedGeometries(floretGeos), heroFloretMat);
  heroFloretMesh.position.copy(swayPivot);
  tagFoliage(heroFloretMesh, 'plum_blossom');
  tagWindSway(heroFloretMesh, 'canopy_sway', seed, 0.45);
  parts.roof.add(heroFloretMesh);

  // Summer & Autumn airy broadleaf crown (88 curved broadleaf cards — ZERO solid balls!)
  const leafCards: FoliageCardSpec[] = [];
  for (let i = 0; i < twigAnchors.length; i++) {
    const p = twigAnchors[i];
    for (let c = 0; c < 2; c++) {
      const sz = 0.62 + rng() * 0.34;
      const shift = (rng() - 0.5) * 0.14;
      leafCards.push({
        pos: new THREE.Vector3(
          p.x + (rng() - 0.5) * 0.34,
          p.y + 0.08 + (rng() - 0.5) * 0.26,
          p.z + (rng() - 0.5) * 0.34,
        ),
        rotEuler: new THREE.Euler(
          (rng() - 0.5) * 0.72,
          rng() * Math.PI * 2,
          (rng() - 0.5) * 0.82,
          'YXZ',
        ),
        width: sz,
        height: sz,
        cupX: 0.24,
        cupY: 0.24,
        tintR: 1 + shift * 0.65,
        tintG: 1 + shift * 0.22,
        tintB: 1 - shift * 0.55,
        domeCenter: crownCenter,
        domeRadius: 1.75,
      });
    }
  }
  const plumLeafMat = createFoliageMaterial(getBroadleafSprayTexture(), 0x467342, {
    alphaTest: 0.38,
    roughness: 0.72,
  });
  const plumLeafGeo = buildFoliageCloudGeometry(leafCards, crownCenter, 1.75, {
    aoMin: 0.46,
    aoMax: 1.08,
    upBlend: 0.22,
    pivotOffset: swayPivot,
  });
  const plumLeafMesh = new THREE.Mesh(plumLeafGeo, plumLeafMat);
  plumLeafMesh.position.copy(swayPivot);
  tagFoliage(plumLeafMesh, 'plum_leaf');
  tagWindSway(plumLeafMesh, 'canopy_sway', seed, 0.48);
  parts.roof.add(plumLeafMesh);
}

/** 6.5 白玉兰 (tree_magnolia): Silver-grey upward-spreading skeleton + ivory rose-blushed goblets + 104-card summer crown */
function buildMagnoliaTree(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 71.3);
  const barkMat = helpers.createBarkMaterial('magnolia');
  const barkGeos: THREE.BufferGeometry[] = [];
  const twigTips: THREE.Vector3[] = [];

  // Smooth silver-grey graceful upright trunk with buttress roots
  const forkPt = new THREE.Vector3((rng() - 0.5) * 0.12, 1.65, (rng() - 0.5) * 0.12);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(forkPt.x * 0.5, 0.85, forkPt.z * 0.5),
    forkPt.clone(),
  ]);
  barkGeos.push(
    buildTaperedCurvedBranch(trunkCurve, 0.19, 0.125, 10, 9, {
      rootFlare: 0.10,
      buttressLobes: 4,
      flarePhase: rng() * Math.PI * 2,
      gnarl: 0.035,
    }),
  );

  // 6 chalice-like upward-curving silver-grey magnolia boughs + forked upturned twigs
  const boughCount = 6;
  for (let i = 0; i < boughCount; i++) {
    const az = (i / boughCount) * Math.PI * 2 + seed * 0.25 + (rng() - 0.5) * 0.28;
    const reach = 1.15 + (i % 2) * 0.34 + rng() * 0.22;
    const tipY = 3.12 + (i % 3) * 0.32 + rng() * 0.22;

    const bMid = new THREE.Vector3(
      forkPt.x + Math.cos(az) * reach * 0.58,
      lerp(forkPt.y, tipY, 0.48),
      forkPt.z + Math.sin(az) * reach * 0.58,
    );
    const bEnd = new THREE.Vector3(
      forkPt.x + Math.cos(az) * reach,
      tipY,
      forkPt.z + Math.sin(az) * reach,
    );
    const bCurve = new THREE.CatmullRomCurve3([forkPt, bMid, bEnd]);
    barkGeos.push(buildTaperedCurvedBranch(bCurve, 0.072, 0.020, 9, 6, { gnarl: 0.03 }));
    twigTips.push(bEnd);

    // 3 upturned goblet-bearing twiglets per bough
    for (let s = 0; s < 3; s++) {
      const origin = bCurve.getPoint(0.42 + s * 0.24);
      const sa = az + (s - 1) * 0.62 + (rng() - 0.5) * 0.22;
      const sr = 0.42 + rng() * 0.36;
      const sEnd = new THREE.Vector3(
        origin.x + Math.cos(sa) * sr,
        origin.y + 0.42 + rng() * 0.34,
        origin.z + Math.sin(sa) * sr,
      );
      const sMid = origin.clone().lerp(sEnd, 0.5);
      sMid.x += Math.cos(sa) * 0.08;
      sMid.z += Math.sin(sa) * 0.08;
      barkGeos.push(
        buildTaperedCurvedBranch(new THREE.CatmullRomCurve3([origin, sMid, sEnd]), 0.026, 0.008, 6, 5, {
          gnarl: 0.02,
        }),
      );
      twigTips.push(sEnd);
    }
  }

  // Central ascending crown leader
  const leaderEnd = new THREE.Vector3((rng() - 0.5) * 0.2, 3.82, (rng() - 0.5) * 0.2);
  barkGeos.push(
    buildTaperedCurvedBranch(
      new THREE.CatmullRomCurve3([forkPt, new THREE.Vector3(0.08, 2.72, -0.06), leaderEnd]),
      0.078,
      0.018,
      8,
      6,
    ),
  );
  twigTips.push(leaderEnd);

  parts.timber.add(new THREE.Mesh(mergeIndexedGeometries(barkGeos), barkMat));

  // Spring Upright Ivory-Cream Goblet Magnolia Blossoms (25+ blossoms merged into 1 single mesh!)
  const blossomGeos: THREE.BufferGeometry[] = [];
  const roseBase = new THREE.Color(0xe6c3c6); // Subtle authentic Yulan rose-blush base
  const ivoryTip = new THREE.Color(0xfdf9f0); // Luminous ivory-cream tips
  const pistilCol = new THREE.Color(0xd2ce74);
  const mat4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();

  for (let i = 0; i < twigTips.length; i++) {
    const tip = twigTips[i];
    const scale = 0.88 + rng() * 0.32;
    const baseRot = rng() * Math.PI * 2;

    // 2 concentric rings of 3 cupped upright spoon petals (6 petals per goblet!)
    for (let ring = 0; ring < 2; ring++) {
      const tilt = ring === 0 ? 0.38 : 0.18;
      for (let p = 0; p < 3; p++) {
        const a = baseRot + (p / 3) * Math.PI * 2 + ring * (Math.PI / 3);
        const petal = createCuppedPetalGeometry(
          0.19 * scale,
          0.095 * scale,
          0.028 * scale,
          0.014 * scale,
          roseBase,
          ivoryTip,
        );
        q.setFromEuler(new THREE.Euler(tilt, a, 0, 'YXZ'));
        mat4.compose(
          new THREE.Vector3(
            tip.x - forkPt.x + Math.sin(a) * 0.014,
            tip.y - forkPt.y + 0.01,
            tip.z - forkPt.z + Math.cos(a) * 0.014,
          ),
          q,
          new THREE.Vector3(1, 1, 1),
        );
        petal.applyMatrix4(mat4);
        blossomGeos.push(petal);
      }
    }

    // Upright pale chartreuse central pistil cone
    const pistil = new THREE.ConeGeometry(0.014 * scale, 0.075 * scale, 5);
    const pCount = pistil.attributes.position.count;
    const pCols = new Float32Array(pCount * 3);
    for (let k = 0; k < pCount; k++) {
      pCols[k * 3] = pistilCol.r;
      pCols[k * 3 + 1] = pistilCol.g;
      pCols[k * 3 + 2] = pistilCol.b;
    }
    pistil.setAttribute('color', new THREE.BufferAttribute(pCols, 3));
    translateGeometry(pistil, tip.x - forkPt.x, tip.y - forkPt.y + 0.055 * scale, tip.z - forkPt.z);
    blossomGeos.push(pistil);
  }

  const magnoliaBlosMat = helpers.markWettable(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.48,
      side: THREE.DoubleSide,
    }),
    0.08,
  );
  const magnoliaBlosMesh = new THREE.Mesh(mergeIndexedGeometries(blossomGeos), magnoliaBlosMat);
  magnoliaBlosMesh.position.copy(forkPt);
  tagFoliage(magnoliaBlosMesh, 'magnolia_blossom');
  tagWindSway(magnoliaBlosMesh, 'canopy_sway', seed, 0.46);
  parts.roof.add(magnoliaBlosMesh);

  // Summer & Autumn airy broadleaf crown (104 curved broadleaf_spray_512 cards — ZERO solid green spheres!)
  const crownCenter = new THREE.Vector3(0, 3.08, 0);
  const leafCards: FoliageCardSpec[] = [];
  populateEllipsoidFoliageCloud(leafCards, crownCenter, 1.56, 1.05, 1.52, 64, [0.76, 1.14], rng, {
    tiltPitchRange: [-0.45, 0.48],
    cupStrength: 0.25,
  });
  // Anchor additional cards right onto upper branch tips for authentic silhouette
  for (let i = 0; i < twigTips.length; i++) {
    const t = twigTips[i];
    for (let c = 0; c < 2; c++) {
      const sz = 0.72 + rng() * 0.36;
      const shift = (rng() - 0.5) * 0.14;
      leafCards.push({
        pos: new THREE.Vector3(
          t.x + (rng() - 0.5) * 0.36,
          t.y + (rng() - 0.5) * 0.28,
          t.z + (rng() - 0.5) * 0.36,
        ),
        rotEuler: new THREE.Euler((rng() - 0.5) * 0.75, rng() * Math.PI * 2, (rng() - 0.5) * 0.8, 'YXZ'),
        width: sz,
        height: sz,
        cupX: 0.25,
        cupY: 0.25,
        tintR: 1 + shift * 0.65,
        tintG: 1 + shift * 0.2,
        tintB: 1 - shift * 0.55,
        domeCenter: crownCenter,
        domeRadius: 1.72,
      });
    }
  }

  const magnoliaLeafMat = createFoliageMaterial(getBroadleafSprayTexture(), 0x467342, {
    alphaTest: 0.38,
    roughness: 0.68,
  });
  const magnoliaLeafGeo = buildFoliageCloudGeometry(leafCards, crownCenter, 1.72, {
    aoMin: 0.44,
    aoMax: 1.09,
    upBlend: 0.22,
    pivotOffset: forkPt,
  });
  const magnoliaLeafMesh = new THREE.Mesh(magnoliaLeafGeo, magnoliaLeafMat);
  magnoliaLeafMesh.position.copy(forkPt);
  tagFoliage(magnoliaLeafMesh, 'magnolia_leaf');
  tagWindSway(magnoliaLeafMesh, 'canopy_sway', seed, 0.46);
  parts.roof.add(magnoliaLeafMesh);
}

/** 6.6 金桂 (tree_osmanthus): Low-branching gnarled woody crown + 132 glossy evergreen cards + fine golden autumn floret sprays */
function buildOsmanthusTree(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 89.4);
  const barkMat = helpers.createBarkMaterial('pine');
  const barkGeos: THREE.BufferGeometry[] = [];

  // Low-branching spreading gnarled osmanthus trunk
  const forkPt = new THREE.Vector3((rng() - 0.5) * 0.1, 1.18, (rng() - 0.5) * 0.1);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(forkPt.x * 0.5, 0.62, forkPt.z * 0.5),
    forkPt.clone(),
  ]);
  barkGeos.push(
    buildTaperedCurvedBranch(trunkCurve, 0.20, 0.13, 9, 8, {
      rootFlare: 0.11,
      buttressLobes: 4,
      flarePhase: rng() * Math.PI * 2,
      gnarl: 0.06,
    }),
  );

  // 7 spreading low-branching primary boughs & secondary twigs
  const boughTips: THREE.Vector3[] = [];
  for (let i = 0; i < 7; i++) {
    const az = (i / 7) * Math.PI * 2 + seed * 0.3 + (rng() - 0.5) * 0.25;
    const reach = 1.08 + (i % 3) * 0.24 + rng() * 0.2;
    const ty = 2.28 + (i % 2) * 0.44 + rng() * 0.26;
    const tip = new THREE.Vector3(forkPt.x + Math.cos(az) * reach, ty, forkPt.z + Math.sin(az) * reach);
    const bCurve = pushCurvedLimb(
      barkGeos,
      forkPt,
      tip,
      0.072,
      0.020,
      0.22,
      new THREE.Vector3((rng() - 0.5) * 0.2, 0, (rng() - 0.5) * 0.2),
      8,
      6,
    );
    boughTips.push(tip);

    for (let s = 0; s < 2; s++) {
      const origin = bCurve.getPoint(0.45 + s * 0.32);
      const sa = az + (s === 0 ? 0.55 : -0.55);
      const sEnd = new THREE.Vector3(
        origin.x + Math.cos(sa) * (0.55 + rng() * 0.28),
        origin.y + 0.28 + rng() * 0.25,
        origin.z + Math.sin(sa) * (0.55 + rng() * 0.28),
      );
      pushCurvedLimb(barkGeos, origin, sEnd, 0.028, 0.009, 0.10, new THREE.Vector3(0, 0, 0), 5, 4);
      boughTips.push(sEnd);
    }
  }

  parts.timber.add(new THREE.Mesh(mergeIndexedGeometries(barkGeos), barkMat));

  // Rich glossy evergreen osmanthus foliage cloud (132 curved broadleaf_spray_512 cards — ZERO spheres!)
  const crownCenter = new THREE.Vector3(0, 2.52, 0);
  const leafCards: FoliageCardSpec[] = [];
  populateEllipsoidFoliageCloud(leafCards, crownCenter, 1.54, 1.08, 1.48, 96, [0.70, 1.06], rng, {
    tiltPitchRange: [-0.48, 0.52],
    cupStrength: 0.26,
  });
  for (let i = 0; i < boughTips.length; i++) {
    const bt = boughTips[i];
    const sz = 0.68 + rng() * 0.34;
    const shift = (rng() - 0.5) * 0.14;
    leafCards.push({
      pos: bt.clone().add(new THREE.Vector3((rng() - 0.5) * 0.28, (rng() - 0.5) * 0.22, (rng() - 0.5) * 0.28)),
      rotEuler: new THREE.Euler((rng() - 0.5) * 0.72, rng() * Math.PI * 2, (rng() - 0.5) * 0.78, 'YXZ'),
      width: sz,
      height: sz,
      cupX: 0.25,
      cupY: 0.25,
      tintR: 1 + shift * 0.6,
      tintG: 1 + shift * 0.2,
      tintB: 1 - shift * 0.5,
      domeCenter: crownCenter,
      domeRadius: 1.65,
    });
  }

  // Note: osmanthus_leaf is evergreen and not overwritten by SEASON_COLORS, so it keeps a deep waxy Jiangnan green
  const osmanthusLeafMat = helpers.markWettable(
    createFoliageMaterial(getBroadleafSprayTexture(), 0x355837, {
      alphaTest: 0.38,
      roughness: 0.64,
    }),
    0.12,
  );
  const osmanthusLeafGeo = buildFoliageCloudGeometry(leafCards, crownCenter, 1.68, {
    aoMin: 0.42,
    aoMax: 1.08,
    upBlend: 0.22,
    pivotOffset: forkPt,
  });
  const osmanthusLeafMesh = new THREE.Mesh(osmanthusLeafGeo, osmanthusLeafMat);
  osmanthusLeafMesh.position.copy(forkPt);
  tagFoliage(osmanthusLeafMesh, 'osmanthus_leaf');
  tagWindSway(osmanthusLeafMesh, 'canopy_sway', seed, 0.4);
  parts.roof.add(osmanthusLeafMesh);

  // Delicate autumn golden sweet osmanthus floret sprays (48 alpha-tested starry floret clusters — NOT yellow balls!)
  const blossomCards: FoliageCardSpec[] = [];
  populateEllipsoidFoliageCloud(blossomCards, crownCenter, 1.56, 1.06, 1.50, 48, [0.46, 0.72], rng, {
    tiltPitchRange: [-0.52, 0.55],
    cupStrength: 0.22,
  });
  const osmanthusBlosMat = createFoliageMaterial(getOsmanthusBlossomTexture(), 0xffffff, {
    alphaTest: 0.32,
    roughness: 0.60,
  });
  const osmanthusBlosGeo = buildFoliageCloudGeometry(blossomCards, crownCenter, 1.68, {
    aoMin: 0.72,
    aoMax: 1.12,
    upBlend: 0.24,
    pivotOffset: forkPt,
  });
  const osmanthusBlosMesh = new THREE.Mesh(osmanthusBlosGeo, osmanthusBlosMat);
  osmanthusBlosMesh.position.copy(forkPt);
  tagFoliage(osmanthusBlosMesh, 'osmanthus_blossom');
  tagWindSway(osmanthusBlosMesh, 'canopy_sway', seed, 0.4);
  parts.roof.add(osmanthusBlosMesh);
}

/** 6.7 翠竹 (bamboo_grove): 15 gracefully arching curved culms with pale nodal rings + 120+ fluttering leaf fans */
function buildBambooGrove(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 107.2);
  const culmMat = helpers.createBarkMaterial('bamboo');
  const culmGeos: THREE.BufferGeometry[] = [];

  const culmCount = 11;
  const phaseBuckets = 1;
  const bucketCards: FoliageCardSpec[][] = Array.from({ length: phaseBuckets }, () => []);
  const bucketPivots: THREE.Vector3[] = [];
  for (let b = 0; b < phaseBuckets; b++) {
    const ba = (b / phaseBuckets) * Math.PI * 2;
    bucketPivots.push(new THREE.Vector3(Math.cos(ba) * 0.24, 1.45, Math.sin(ba) * 0.24));
  }

  const groveCenter = new THREE.Vector3(0, 3.15, 0);
  const upVec = new THREE.Vector3(0, 1, 0);
  const ringQuat = new THREE.Quaternion();
  const ringMat4 = new THREE.Matrix4();

  for (let i = 0; i < culmCount; i++) {
    const az = (i / culmCount) * Math.PI * 2 + (rng() - 0.5) * 0.32 + seed * 0.2;
    const baseRad = i === 0 ? 0.04 : 0.22 + (i % 4) * 0.21 + rng() * 0.14;
    const bx = Math.cos(az) * baseRad;
    const bz = Math.sin(az) * baseRad;
    const height = 2.95 + (i % 4) * 0.56 + rng() * 0.48;

    // Realistic outward gravity arch under upper foliage weight (NEVER stiff straight vertical sticks!)
    const archDir = az + (rng() - 0.5) * 0.65;
    const archReach = 0.42 + (height / 4.8) * 0.72 + rng() * 0.28;
    const cAx = Math.cos(archDir);
    const cAz = Math.sin(archDir);

    const culmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bx, -0.06, bz),
      new THREE.Vector3(bx + cAx * archReach * 0.12, height * 0.34, bz + cAz * archReach * 0.12),
      new THREE.Vector3(bx + cAx * archReach * 0.44, height * 0.70, bz + cAz * archReach * 0.44),
      new THREE.Vector3(bx + cAx * archReach, height * 0.96, bz + cAz * archReach),
    ]);

    const rBase = 0.044 + rng() * 0.010;
    const rTop = 0.014 + rng() * 0.004;
    culmGeos.push(
      buildTaperedCurvedBranch(culmCurve, rBase, rTop, 6, 5, {
        gnarl: 0.01,
        taperPower: 0.95,
        vScale: 0.75,
      }),
    );

    // Sculpted 3D raised bamboo nodal collars (竹节) aligned cleanly to the curved culm tangent
    const nodeCount = Math.floor(height / 0.62);
    for (let n = 1; n <= nodeCount; n++) {
      const nt = n / (nodeCount + 0.6);
      const nPt = culmCurve.getPoint(nt);
      const nTan = culmCurve.getTangent(nt).normalize();
      const nR = lerp(rBase, rTop, nt);

      const ringGeo = new THREE.CylinderGeometry(nR * 1.15, nR * 1.15, 0.018, 5, 1, true);
      ringQuat.setFromUnitVectors(upVec, nTan);
      ringMat4.compose(nPt, ringQuat, new THREE.Vector3(1, 1, 1));
      ringGeo.applyMatrix4(ringMat4);
      culmGeos.push(ringGeo);

      // Fine diagonal lateral bamboo twigs + fluttering bamboo_spray_512 leaf fans on upper 55% of culm
      if (nt >= 0.42) {
        const bucket = i % phaseBuckets;
        const twigCount = nt > 0.7 ? 2 : 1;
        for (let tw = 0; tw < twigCount; tw++) {
          const tAz = archDir + (tw === 0 ? 0.65 : -0.75) + (rng() - 0.5) * 0.55;
          const tLen = 0.42 + rng() * 0.32;
          const tEnd = new THREE.Vector3(
            nPt.x + Math.cos(tAz) * tLen,
            nPt.y + 0.22 + rng() * 0.16,
            nPt.z + Math.sin(tAz) * tLen,
          );
          pushCurvedLimb(culmGeos, nPt, tEnd, 0.007, 0.003, 0.04, new THREE.Vector3(0, 0, 0), 2, 3);

          // 2 curved overlapping bamboo leaf fan sprays per lateral twiglet (~120+ cards total!)
          for (let f = 0; f < 2; f++) {
            const sz = 0.76 + rng() * 0.36;
            const shift = (rng() - 0.5) * 0.14;
            bucketCards[bucket].push({
              pos: tEnd.clone().add(
                new THREE.Vector3((rng() - 0.5) * 0.24, (rng() - 0.5) * 0.18, (rng() - 0.5) * 0.24),
              ),
              rotEuler: new THREE.Euler(
                0.15 + (rng() - 0.5) * 0.55,
                tAz + (f === 0 ? 0 : 1.05) + (rng() - 0.5) * 0.5,
                (rng() - 0.5) * 0.55,
                'YXZ',
              ),
              width: sz * 1.08,
              height: sz,
              cupX: 0.24,
              cupY: 0.28,
              tintR: 1 + shift * 0.6,
              tintG: 1 + shift * 0.22,
              tintB: 1 - shift * 0.52,
              domeCenter: groveCenter,
              domeRadius: 2.2,
            });
          }
        }
      }
    }
  }

  parts.timber.add(new THREE.Mesh(mergeIndexedGeometries(culmGeos), culmMat));

  const bambooLeafMat = createFoliageMaterial(getBambooSprayTexture(), 0x4a6b42, {
    alphaTest: 0.35,
    roughness: 0.70,
  });

  for (let b = 0; b < phaseBuckets; b++) {
    if (bucketCards[b].length === 0) continue;
    const pivot = bucketPivots[b];
    const geo = buildFoliageCloudGeometry(bucketCards[b], groveCenter, 2.25, {
      aoMin: 0.52,
      aoMax: 1.09,
      upBlend: 0.24,
      pivotOffset: pivot,
      cardSubdivs: 1,
    });
    const mesh = new THREE.Mesh(geo, bambooLeafMat);
    mesh.position.copy(pivot);
    tagFoliage(mesh, 'bamboo');
    tagWindSway(mesh, 'bamboo_sway', seed + b * 1.15, 0.85 + (b % 2) * 0.25);
    parts.roof.add(mesh);
  }
}

/** 6.8 芭蕉 (plant_banana): Layered leaf-sheath pseudo-stems + 18 sculpted ribbed 3×10 arched banana blades */
function buildBananaPlant(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 131.5);

  const stemMat = helpers.markWettable(
    new THREE.MeshStandardMaterial({
      color: 0x546f3c,
      roughness: 0.74,
      metalness: 0.0,
    }),
    0.14,
  );
  const leafMat = createFoliageMaterial(getBananaLeafTexture(), 0x527f3c, {
    alphaTest: 0.34,
    roughness: 0.60,
  });

  const stemGeos: THREE.BufferGeometry[] = [];
  const stems: Array<{ x: number; z: number; h: number; r: number }> = [
    { x: 0.0, z: 0.0, h: 1.24, r: 0.13 },
    { x: 0.38, z: 0.22, h: 0.96, r: 0.105 },
    { x: -0.34, z: -0.18, h: 1.06, r: 0.115 },
  ];

  // Helper to build a single sculpted 2×6 ribbed arched banana blade pivoted at petiole base
  const createBananaBladeGeo = (len: number, width: number, archAngle: number, droop: number): THREE.BufferGeometry => {
    const segU = 2;
    const segV = 6;
    const cols = segU + 1;
    const rows = segV + 1;
    const positions = new Float32Array(cols * rows * 3);
    const uvs = new Float32Array(cols * rows * 2);
    const colors = new Float32Array(cols * rows * 3);
    const indices: number[] = [];

    const tint = (rng() - 0.5) * 0.12;
    const tR = 1 + tint * 0.6;
    const tG = 1 + tint * 0.2;
    const tB = 1 - tint * 0.5;

    let cur = 0;
    for (let r = 0; r < rows; r++) {
      const vt = r / segV; // 0 = petiole base -> 1 = drooping blade tip
      // Parabolic upward-then-outward botanical arch
      const forward = vt * len * Math.cos(archAngle) + Math.pow(vt, 1.55) * 0.38;
      const height = Math.sin(vt * Math.PI * 0.68) * len * Math.sin(archAngle) - Math.pow(vt, 2.3) * droop;
      const wScale = 0.22 + Math.sin(Math.pow(vt, 0.72) * Math.PI) * 0.84;
      const troughDepth = width * 0.17 * Math.sin(vt * Math.PI * 0.88);
      const ao = lerp(0.58, 1.08, Math.pow(vt, 0.55));

      for (let c = 0; c < cols; c++) {
        const u = c / segU;
        const uC = (u - 0.5) * 2; // -1 .. 1
        // Central V-trough rib + soft marginal curl
        const x = uC * (width * 0.5 * wScale);
        const yOff = Math.abs(uC) * troughDepth - uC * uC * troughDepth * 0.35;

        positions[cur * 3] = x;
        positions[cur * 3 + 1] = height + yOff;
        positions[cur * 3 + 2] = forward;

        uvs[cur * 2] = u;
        uvs[cur * 2 + 1] = vt;

        // Slightly lighter sunlit central midrib
        const ribBoost = 1 + (1 - Math.abs(uC)) * 0.07;
        colors[cur * 3] = ao * tR * ribBoost;
        colors[cur * 3 + 1] = ao * tG * ribBoost;
        colors[cur * 3 + 2] = ao * tB * ribBoost;
        cur++;
      }
    }

    // Upward sun-facing front winding along (+X right, +Z forward)
    for (let r = 0; r < segV; r++) {
      for (let c = 0; c < segU; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        indices.push(a, d, e, a, e, b);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // Build organic layered pseudo-stems + 18 sculpted banana blades merged into 1 swaying crown draw call
  const allBladeGeos: THREE.BufferGeometry[] = [];
  const bananaPivot = new THREE.Vector3(0, 1.05, 0);

  for (let sIdx = 0; sIdx < stems.length; sIdx++) {
    const st = stems[sIdx];
    const leanX = (st.x === 0 ? 0.05 : st.x * 0.32) + (rng() - 0.5) * 0.06;
    const leanZ = (st.z === 0 ? -0.04 : st.z * 0.32) + (rng() - 0.5) * 0.06;
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(st.x, -0.06, st.z),
      new THREE.Vector3(st.x + leanX * 0.45, st.h * 0.52, st.z + leanZ * 0.45),
      new THREE.Vector3(st.x + leanX, st.h, st.z + leanZ),
    ]);
    stemGeos.push(
      buildTaperedCurvedBranch(stemCurve, st.r * 1.25, st.r * 0.68, 6, 6, {
        rootFlare: 0.05,
        buttressLobes: 3,
        gnarl: 0.03,
      }),
    );

    // Overlapping layered leaf-sheath collars wrapping the pseudo-stem
    for (let collar = 0; collar < 3; collar++) {
      const ct = 0.25 + collar * 0.26;
      const cPt = stemCurve.getPoint(ct);
      const collarGeo = new THREE.CylinderGeometry(st.r * (0.95 - collar * 0.1), st.r * (1.18 - collar * 0.1), 0.28, 6, 1, false);
      translateGeometry(collarGeo, cPt.x, cPt.y, cPt.z);
      stemGeos.push(collarGeo);
    }

    const crownTop = stemCurve.getPoint(1.0);
    for (let idx = 0; idx < 6; idx++) {
      const az = (idx / 6) * Math.PI * 2 + sIdx * 0.9 + (rng() - 0.5) * 0.28;
      const isInner = idx % 2 === 0;
      const bladeLen = (isInner ? 1.38 : 1.56) + rng() * 0.26;
      const bladeW = 0.52 + rng() * 0.14;
      const archAng = isInner ? 0.92 + rng() * 0.2 : 0.64 + rng() * 0.18;
      const droop = isInner ? 0.34 + rng() * 0.14 : 0.56 + rng() * 0.18;

      // Petiole stalk connecting pseudo-stem crown to blade base
      const petEnd = new THREE.Vector3(Math.sin(az) * 0.20, 0.16 + (isInner ? 0.12 : 0.0), Math.cos(az) * 0.20);
      pushCurvedLimb(
        stemGeos,
        crownTop.clone().add(new THREE.Vector3(0, -0.14, 0)),
        crownTop.clone().add(petEnd),
        0.032,
        0.018,
        0.04,
        new THREE.Vector3(0, 0, 0),
        3,
        4,
      );

      const bladeGeo = createBananaBladeGeo(bladeLen, bladeW, archAng, droop);
      bladeGeo.rotateY(az);
      translateGeometry(
        bladeGeo,
        crownTop.x + petEnd.x - bananaPivot.x,
        crownTop.y + petEnd.y - 0.04 - bananaPivot.y,
        crownTop.z + petEnd.z - bananaPivot.z,
      );
      allBladeGeos.push(bladeGeo);
    }
  }

  const bladeMesh = new THREE.Mesh(mergeIndexedGeometries(allBladeGeos), leafMat);
  bladeMesh.position.copy(bananaPivot);
  tagFoliage(bladeMesh, 'banana');
  tagWindSway(bladeMesh, 'banana_sway', seed, 0.9);
  parts.roof.add(bladeMesh);

  parts.timber.add(new THREE.Mesh(mergeIndexedGeometries(stemGeos), stemMat));
}

/** 6.9 荷塘锦鲤 (lotus_pond): 16 cupped floating & elevated lily pads + 6 layered lotus flowers & pods + withered winter lotus + 4 sculpted Koi */
function buildLotusPond(parts: StructuralGroups, seed: number, helpers: RealisticFloraHelpers): void {
  const rng = createRng(seed + 157.8);

  const padMat = createFoliageMaterial(getLotusPadTexture(), 0x4b7d48, {
    alphaTest: 0.35,
    roughness: 0.62,
  });
  const stalkMat = new THREE.MeshStandardMaterial({
    color: 0x456e3e,
    roughness: 0.74,
  });
  const petalMat = helpers.markWettable(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.44,
      side: THREE.DoubleSide,
    }),
    0.08,
  );
  const witheredMat = helpers.markWettable(
    new THREE.MeshStandardMaterial({
      color: 0x5c4932,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    0.16,
  );

  /** Builds a 2×2 organically undulating cupped lily pad quad (floating or bowl-cupped elevated) */
  const createCuppedLotusPadGeo = (size: number, cupRise: number, waveAmp: number): THREE.BufferGeometry => {
    const seg = 2;
    const cols = seg + 1;
    const positions = new Float32Array(cols * cols * 3);
    const uvs = new Float32Array(cols * cols * 2);
    const colors = new Float32Array(cols * cols * 3);
    const indices: number[] = [];

    const tint = (rng() - 0.5) * 0.14;
    const tR = 1 + tint * 0.55;
    const tG = 1 + tint * 0.25;
    const tB = 1 - tint * 0.45;
    const phase = rng() * Math.PI * 2;

    let cur = 0;
    for (let r = 0; r < cols; r++) {
      const v = r / seg;
      const nz = v - 0.5;
      for (let c = 0; c < cols; c++) {
        const u = c / seg;
        const nx = u - 0.5;
        const dist = Math.hypot(nx, nz) * 2; // 0 center .. ~1.4 corners
        const ang = Math.atan2(nz, nx);
        const y = dist * dist * cupRise + Math.sin(ang * 5 + phase) * waveAmp * Math.min(1, dist);
        // Subtle bowl interior AO shading toward umbilicus center
        const ao = lerp(0.76, 1.05, Math.min(1, dist));

        positions[cur * 3] = nx * size;
        positions[cur * 3 + 1] = y;
        positions[cur * 3 + 2] = nz * size;

        uvs[cur * 2] = u;
        uvs[cur * 2 + 1] = v;

        colors[cur * 3] = ao * tR;
        colors[cur * 3 + 1] = ao * tG;
        colors[cur * 3 + 2] = ao * tB;
        cur++;
      }
    }

    for (let r = 0; r < seg; r++) {
      for (let c = 0; c < seg; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // 16 organically cupped lily pads merged into 1 gentle swaying mesh
  const padGeos: THREE.BufferGeometry[] = [];
  const stalkGeos: THREE.BufferGeometry[] = [];
  const flowerGeos: THREE.BufferGeometry[] = [];
  const flowerStalkGeos: THREE.BufferGeometry[] = [];

  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + seed * 0.4 + (rng() - 0.5) * 0.25;
    const dist = 0.26 + (i % 4) * 0.36 + rng() * 0.24;
    const px = Math.cos(ang) * dist;
    const pz = Math.sin(ang) * dist;
    const isElevated = i % 3 === 1;
    const padSize = (isElevated ? 0.54 : 0.46) + rng() * 0.18;
    const padY = isElevated ? 0.24 + rng() * 0.26 : 0.02 + (i % 3) * 0.012;

    const padGeo = createCuppedLotusPadGeo(
      padSize,
      isElevated ? 0.085 : 0.022,
      isElevated ? 0.026 : 0.010,
    );
    padGeo.rotateY(ang + rng() * 2.4);
    if (isElevated) {
      padGeo.rotateX((rng() - 0.5) * 0.32);
      padGeo.rotateZ((rng() - 0.5) * 0.32);

      // Curved submerged-to-elevated lotus leaf stalk
      const stalkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(px * 0.92, -0.18, pz * 0.92),
        new THREE.Vector3(px * 0.96 + (rng() - 0.5) * 0.08, padY * 0.45, pz * 0.96 + (rng() - 0.5) * 0.08),
        new THREE.Vector3(px, padY, pz),
      ]);
      stalkGeos.push(buildTaperedCurvedBranch(stalkCurve, 0.015, 0.010, 4, 4, { gnarl: 0.01 }));
    }
    translateGeometry(padGeo, px, padY, pz);
    padGeos.push(padGeo);
  }

  const padsMesh = new THREE.Mesh(mergeIndexedGeometries(padGeos), padMat);
  tagFoliage(padsMesh, 'lotus_pad');
  tagWindSway(padsMesh, 'lotus_sway', seed, 0.85);
  parts.roof.add(padsMesh);
  if (stalkGeos.length > 0) {
    const stalkMesh = new THREE.Mesh(mergeIndexedGeometries(stalkGeos), stalkMat);
    tagFoliage(stalkMesh, 'lotus_pad');
    parts.roof.add(stalkMesh);
  }

  // 6 Multi-layered Cupped Lotus Blossoms + 2 Green Lotus Seed Pods (莲蓬) + 2 Pointed Buds (summer)
  const outerBase = new THREE.Color(0xfff4f6);
  const outerTip = new THREE.Color(0xea7a9a);
  const innerBase = new THREE.Color(0xfff9f0);
  const innerTip = new THREE.Color(0xf6adc2);
  const podGreen = new THREE.Color(0x88aa4c);
  const podYellow = new THREE.Color(0xdcc258);
  const mat4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();

  for (let f = 0; f < 8; f++) {
    const fa = (f / 8) * Math.PI * 2 + seed * 0.7 + (rng() - 0.5) * 0.3;
    const fd = 0.34 + (f % 3) * 0.38 + rng() * 0.16;
    const fx = Math.cos(fa) * fd;
    const fz = Math.sin(fa) * fd;
    const fy = 0.34 + rng() * 0.24;

    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx * 0.9, -0.18, fz * 0.9),
      new THREE.Vector3(fx * 0.95 + (rng() - 0.5) * 0.06, fy * 0.45, fz * 0.95 + (rng() - 0.5) * 0.06),
      new THREE.Vector3(fx, fy, fz),
    ]);
    flowerStalkGeos.push(buildTaperedCurvedBranch(stemCurve, 0.014, 0.010, 4, 4, { gnarl: 0.01 }));

    const isSeedPodOnly = f >= 6;
    const isBud = f === 5;

    if (!isSeedPodOnly) {
      // 3 concentric rings of cupped spoon lotus petals
      const ringSpecs = isBud
        ? [{ count: 5, tilt: 0.22, len: 0.14, w: 0.068, bCol: innerBase, tCol: outerTip }]
        : [
            { count: 8, tilt: 1.02, len: 0.155, w: 0.072, bCol: outerBase, tCol: outerTip },
            { count: 6, tilt: 0.64, len: 0.135, w: 0.062, bCol: innerBase, tCol: innerTip },
            { count: 5, tilt: 0.32, len: 0.105, w: 0.048, bCol: innerBase, tCol: innerTip },
          ];

      for (let rIdx = 0; rIdx < ringSpecs.length; rIdx++) {
        const rs = ringSpecs[rIdx];
        for (let p = 0; p < rs.count; p++) {
          const pa = (p / rs.count) * Math.PI * 2 + rIdx * 0.42 + f;
          const petal = createCuppedPetalGeometry(rs.len, rs.w, 0.024, 0.010, rs.bCol, rs.tCol);
          q.setFromEuler(new THREE.Euler(rs.tilt, pa, 0, 'YXZ'));
          mat4.compose(
            new THREE.Vector3(fx + Math.sin(pa) * 0.015, fy + 0.01, fz + Math.cos(pa) * 0.015),
            q,
            new THREE.Vector3(1, 1, 1),
          );
          petal.applyMatrix4(mat4);
          flowerGeos.push(petal);
        }
      }
    }

    // Golden-green conical lotus seed pod receptacle (莲蓬)
    if (!isBud) {
      const podH = isSeedPodOnly ? 0.085 : 0.058;
      const podTopR = isSeedPodOnly ? 0.058 : 0.044;
      const podGeo = new THREE.CylinderGeometry(podTopR, 0.016, podH, 8);
      const pPos = podGeo.attributes.position;
      const pCols = new Float32Array(pPos.count * 3);
      const tmpC = new THREE.Color();
      for (let k = 0; k < pPos.count; k++) {
        const topF = clamp((pPos.getY(k) + podH * 0.5) / podH, 0, 1);
        tmpC.copy(podGreen).lerp(podYellow, topF * (isSeedPodOnly ? 0.35 : 0.85));
        pCols[k * 3] = tmpC.r;
        pCols[k * 3 + 1] = tmpC.g;
        pCols[k * 3 + 2] = tmpC.b;
      }
      podGeo.setAttribute('color', new THREE.BufferAttribute(pCols, 3));
      translateGeometry(podGeo, fx, fy + podH * 0.5 + 0.01, fz);
      flowerGeos.push(podGeo);
    }
  }

  const lotusFlowerMesh = new THREE.Mesh(mergeIndexedGeometries(flowerGeos), petalMat);
  tagFoliage(lotusFlowerMesh, 'lotus_flower');
  tagWindSway(lotusFlowerMesh, 'lotus_sway', seed + 2.2, 1.1);
  parts.roof.add(lotusFlowerMesh);

  const flowerStalkMesh = new THREE.Mesh(mergeIndexedGeometries(flowerStalkGeos), stalkMat);
  tagFoliage(flowerStalkMesh, 'lotus_flower');
  parts.roof.add(flowerStalkMesh);

  // Poetic bent withered winter lotus stalks & dried nodding seed pods (残荷)
  // Tagged `withered_lotus` and hidden by default until autumn/winter toggle activates it
  const witheredGeos: THREE.BufferGeometry[] = [];
  for (let w = 0; w < 7; w++) {
    const wa = (w / 7) * Math.PI * 2 + seed * 1.1;
    const wd = 0.28 + (w % 3) * 0.36;
    const wx = Math.cos(wa) * wd;
    const wz = Math.sin(wa) * wd;
    const riseH = 0.34 + rng() * 0.24;
    const bendAng = wa + (rng() - 0.5) * 1.2;

    // Characteristic broken/kinked winter lotus stem arching up then folding sharply back toward water
    const knee = new THREE.Vector3(wx + Math.cos(bendAng) * 0.08, riseH, wz + Math.sin(bendAng) * 0.08);
    const tip = new THREE.Vector3(
      knee.x + Math.cos(bendAng) * (0.28 + rng() * 0.22),
      0.06 + rng() * 0.14,
      knee.z + Math.sin(bendAng) * (0.28 + rng() * 0.22),
    );
    witheredGeos.push(
      buildTaperedCurvedBranch(
        new THREE.CatmullRomCurve3([new THREE.Vector3(wx, -0.18, wz), knee]),
        0.013,
        0.010,
        5,
        5,
      ),
    );
    witheredGeos.push(
      buildTaperedCurvedBranch(
        new THREE.CatmullRomCurve3([knee, tip]),
        0.010,
        0.007,
        5,
        5,
      ),
    );

    // Nodding dried bronze seed pod or crumpled dried lotus leaf at tip
    if (w % 2 === 0) {
      const driedPod = new THREE.CylinderGeometry(0.048, 0.015, 0.065, 7);
      driedPod.rotateZ(Math.PI * 0.72);
      driedPod.rotateY(bendAng);
      translateGeometry(driedPod, tip.x, tip.y, tip.z);
      witheredGeos.push(driedPod);
    } else {
      const crumpledPad = createCuppedLotusPadGeo(0.28 + rng() * 0.12, -0.075, 0.045);
      crumpledPad.deleteAttribute('color');
      crumpledPad.rotateZ(0.85);
      crumpledPad.rotateY(bendAng);
      translateGeometry(crumpledPad, tip.x, tip.y, tip.z);
      witheredGeos.push(crumpledPad);
    }
  }
  const witheredMesh = new THREE.Mesh(mergeIndexedGeometries(witheredGeos), witheredMat);
  tagFoliage(witheredMesh, 'withered_lotus');
  witheredMesh.visible = false;
  parts.roof.add(witheredMesh);

  // 4 Sculpted Swimming Jiangnan Koi (foundation group, exact koiSwim & koiTail contract!)
  const koiPalettes: Array<[number, number]> = [
    [0xdc4424, 0xf6f0e4], // Kohaku red-and-white
    [0xf4eee0, 0xd83b22], // Tancho white with vermilion cap
    [0xe4962c, 0xf8e6b4], // Yamabuki golden
    [0xcf3822, 0x2a292b], // Showa crimson-and-ink
  ];
  for (let k = 0; k < 2; k++) {
    const [c1, c2] = koiPalettes[k];
    parts.foundation.add(createRealisticKoi(c1, c2, seed, k));
  }
}

// ============================================================================
// Public Hero Flora Entry Point
// ============================================================================

export function buildRealisticFloraGroup(
  el: GardenElement,
  helpers: RealisticFloraHelpers,
): THREE.Group {
  const parts = createStructuralContainer();
  const seed = el.x * 3.17 + el.z * 5.41 + hashString(el.id) * 0.0001;

  switch (el.kind) {
    case 'tree_willow':
      buildWillowTree(parts, seed, helpers);
      break;
    case 'tree_pine':
      buildPineTree(parts, seed, helpers);
      break;
    case 'tree_maple':
      buildMapleTree(parts, seed, helpers);
      break;
    case 'tree_plum':
      buildPlumTree(parts, seed, helpers);
      break;
    case 'tree_magnolia':
      buildMagnoliaTree(parts, seed, helpers);
      break;
    case 'tree_osmanthus':
      buildOsmanthusTree(parts, seed, helpers);
      break;
    case 'bamboo_grove':
      buildBambooGrove(parts, seed, helpers);
      break;
    case 'plant_banana':
      buildBananaPlant(parts, seed, helpers);
      break;
    case 'lotus_pond':
    default:
      buildLotusPond(parts, seed, helpers);
      break;
  }

  enableShadows(parts.root, el.kind !== 'lotus_pond', true);
  return parts.root;
}

// ============================================================================
// 7. Shoreline & Woodland Groundcover Pack (Ready for InstancedMesh!)
// ============================================================================

/** Builds a curved 2×4 arched tussock of pondside reeds / sweet-flag (菖蒲/芦苇) */
function createReedTussockGeometry(): THREE.BufferGeometry {
  const rng = createRng(2101.4);
  const segU = 1;
  const segV = 3;
  const cols = segU + 1;
  const rows = segV + 1;
  const cardCount = 6;

  const vertsPerCard = cols * rows;
  const idxPerCard = segU * segV * 6;
  const positions = new Float32Array(cardCount * vertsPerCard * 3);
  const normals = new Float32Array(cardCount * vertsPerCard * 3);
  const uvs = new Float32Array(cardCount * vertsPerCard * 2);
  const colors = new Float32Array(cardCount * vertsPerCard * 3);
  const indices = new Uint32Array(cardCount * idxPerCard);

  let vCur = 0;
  let iCur = 0;

  for (let c = 0; c < cardCount; c++) {
    const baseV = vCur;
    const az = (c / cardCount) * Math.PI + (rng() - 0.5) * 0.35;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    const ox = (rng() - 0.5) * 0.18;
    const oz = (rng() - 0.5) * 0.18;
    const cardW = 0.62 + rng() * 0.22;
    const cardH = 0.72 + rng() * 0.24;
    const archOut = (rng() - 0.5) * 0.20;
    const tint = (rng() - 0.5) * 0.12;
    const tR = 1 + tint * 0.5;
    const tG = 1 + tint * 0.2;
    const tB = 1 - tint * 0.4;

    for (let r = 0; r < rows; r++) {
      const vt = r / segV;
      const y = -0.04 + vt * cardH;
      const bend = vt * vt * archOut;
      // Damp shadowed roots rising into sunlit reed tips
      const ao = lerp(0.52, 1.06, Math.pow(vt, 0.7));

      for (let g = 0; g < cols; g++) {
        const u = g / segU;
        const uC = u - 0.5;
        const cup = (0.25 - uC * uC) * 0.14;

        const lx = uC * cardW;
        const lz = bend + cup;
        const wx = ox + lx * cosA - lz * sinA;
        const wz = oz + lx * sinA + lz * cosA;

        // Smooth upward-outward clump normal
        const rLen = Math.hypot(wx, wz) || 1;
        const nx = (wx / rLen) * 0.55;
        const ny = 0.84;
        const nz = (wz / rLen) * 0.55;
        const nLen = Math.hypot(nx, ny, nz) || 1;

        positions[vCur * 3] = wx;
        positions[vCur * 3 + 1] = y;
        positions[vCur * 3 + 2] = wz;

        normals[vCur * 3] = nx / nLen;
        normals[vCur * 3 + 1] = ny / nLen;
        normals[vCur * 3 + 2] = nz / nLen;

        uvs[vCur * 2] = u;
        uvs[vCur * 2 + 1] = vt;

        colors[vCur * 3] = ao * tR;
        colors[vCur * 3 + 1] = ao * tG;
        colors[vCur * 3 + 2] = ao * tB;
        vCur++;
      }
    }

    for (let r = 0; r < segV; r++) {
      for (let g = 0; g < segU; g++) {
        const a = baseV + r * cols + g;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        indices[iCur++] = a;
        indices[iCur++] = b;
        indices[iCur++] = e;
        indices[iCur++] = a;
        indices[iCur++] = e;
        indices[iCur++] = d;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.userData.sharedGeometry = true;
  return geo;
}

/** Builds a 7-frond gracefully outward-arching woodland & rockery fern rosette (蕨类) */
function createFernRosetteGeometry(): THREE.BufferGeometry {
  const rng = createRng(2207.9);
  const segU = 2;
  const segV = 5;
  const cols = segU + 1;
  const rows = segV + 1;
  const frondCount = 7;

  const vertsPerFrond = cols * rows;
  const idxPerFrond = segU * segV * 6;
  const positions = new Float32Array(frondCount * vertsPerFrond * 3);
  const normals = new Float32Array(frondCount * vertsPerFrond * 3);
  const uvs = new Float32Array(frondCount * vertsPerFrond * 2);
  const colors = new Float32Array(frondCount * vertsPerFrond * 3);
  const indices = new Uint32Array(frondCount * idxPerFrond);

  let vCur = 0;
  let iCur = 0;

  for (let f = 0; f < frondCount; f++) {
    const baseV = vCur;
    const az = (f / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.28;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    const len = 0.44 + rng() * 0.14;
    const width = 0.24 + rng() * 0.06;
    const rise = (f % 2 === 0 ? 0.28 : 0.20) + rng() * 0.08;
    const droop = 0.16 + rng() * 0.08;
    const tint = (rng() - 0.5) * 0.12;
    const tR = 1 + tint * 0.5;
    const tG = 1 + tint * 0.2;
    const tB = 1 - tint * 0.4;

    for (let r = 0; r < rows; r++) {
      const vt = r / segV;
      const forward = vt * len;
      const y = -0.02 + Math.sin(vt * Math.PI * 0.68) * rise - vt * vt * droop;
      const ao = lerp(0.46, 1.05, Math.pow(vt, 0.62));

      for (let g = 0; g < cols; g++) {
        const u = g / segU;
        const uC = u - 0.5;
        // Subtle V-trough fold along rachis
        const troughY = Math.abs(uC) * 0.032 * Math.sin(vt * Math.PI);
        const lx = uC * width;
        const lz = forward;

        const wx = lx * cosA + lz * sinA;
        const wz = -lx * sinA + lz * cosA;

        const nx = sinA * (0.35 + vt * 0.25);
        const ny = 0.88;
        const nz = cosA * (0.35 + vt * 0.25);
        const nLen = Math.hypot(nx, ny, nz) || 1;

        positions[vCur * 3] = wx;
        positions[vCur * 3 + 1] = y + troughY;
        positions[vCur * 3 + 2] = wz;

        normals[vCur * 3] = nx / nLen;
        normals[vCur * 3 + 1] = ny / nLen;
        normals[vCur * 3 + 2] = nz / nLen;

        uvs[vCur * 2] = u;
        uvs[vCur * 2 + 1] = vt;

        colors[vCur * 3] = ao * tR;
        colors[vCur * 3 + 1] = ao * tG;
        colors[vCur * 3 + 2] = ao * tB;
        vCur++;
      }
    }

    for (let r = 0; r < segV; r++) {
      for (let g = 0; g < segU; g++) {
        const a = baseV + r * cols + g;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        indices[iCur++] = a;
        indices[iCur++] = b;
        indices[iCur++] = e;
        indices[iCur++] = a;
        indices[iCur++] = e;
        indices[iCur++] = d;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.userData.sharedGeometry = true;
  return geo;
}

/** Builds a low feathery mossy garden shrub / groundcover cluster (12 domed curved cards) */
function createGroundcoverShrubGeometry(): THREE.BufferGeometry {
  const rng = createRng(2311.3);
  const center = new THREE.Vector3(0, 0.20, 0);
  const cards: FoliageCardSpec[] = [];

  populateEllipsoidFoliageCloud(cards, center, 0.42, 0.24, 0.42, 12, [0.38, 0.56], rng, {
    tiltPitchRange: [-0.38, 0.42],
    cupStrength: 0.26,
  });

  const geo = buildFoliageCloudGeometry(cards, center, 0.48, {
    aoMin: 0.46,
    aoMax: 1.05,
    upBlend: 0.30,
  });
  geo.userData.sharedGeometry = true;
  return geo;
}

export function createShorelineGroundcoverPack(): {
  reedGeometry: THREE.BufferGeometry;
  reedMaterial: THREE.MeshStandardMaterial;
  fernGeometry: THREE.BufferGeometry;
  fernMaterial: THREE.MeshStandardMaterial;
  shrubGeometry: THREE.BufferGeometry;
  shrubMaterial: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const reedGeometry = createReedTussockGeometry();
  const reedMaterial = createFoliageMaterial(getShoreReedsTexture(), 0xffffff, {
    alphaTest: 0.35,
    roughness: 0.76,
  });

  const fernGeometry = createFernRosetteGeometry();
  const fernMaterial = createFoliageMaterial(getShoreFernTexture(), 0xffffff, {
    alphaTest: 0.35,
    roughness: 0.72,
  });

  const shrubGeometry = createGroundcoverShrubGeometry();
  const shrubMaterial = createFoliageMaterial(getShoreShrubTexture(), 0xffffff, {
    alphaTest: 0.36,
    roughness: 0.78,
  });

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    reedGeometry.dispose();
    reedMaterial.dispose();
    fernGeometry.dispose();
    fernMaterial.dispose();
    shrubGeometry.dispose();
    shrubMaterial.dispose();
  };

  return {
    reedGeometry,
    reedMaterial,
    fernGeometry,
    fernMaterial,
    shrubGeometry,
    shrubMaterial,
    dispose,
  };
}

export interface GardenFoliageEnhancementPack {
  backdropTrunkGeometry: THREE.BufferGeometry;
  backdropTrunkMaterial: THREE.MeshStandardMaterial;
  backdropCanopyGeometry: THREE.BufferGeometry;
  backdropCanopyMaterial: THREE.MeshStandardMaterial;
  backdropAccentCanopyGeometry: THREE.BufferGeometry;
  backdropAccentCanopyMaterial: THREE.MeshStandardMaterial;
  lushShrubGeometry: THREE.BufferGeometry;
  lushShrubMaterial: THREE.MeshStandardMaterial;
  lushShrubAccentGeometry: THREE.BufferGeometry;
  lushShrubAccentMaterial: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/** Builds an ancient gnarled camphor/ginkgo perimeter backdrop trunk + 4 spreading main limbs */
function createBackdropTreeTrunkGeometry(): THREE.BufferGeometry {
  const rng = createRng(4109.7);
  const geos: THREE.BufferGeometry[] = [];

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.35, 0),
    new THREE.Vector3(0.08, 1.8, -0.05),
    new THREE.Vector3(-0.06, 3.6, 0.08),
    new THREE.Vector3(0.04, 5.4, -0.04),
  ]);
  geos.push(
    buildTaperedCurvedBranch(trunkCurve, 0.44, 0.24, 6, 5, {
      rootFlare: 0.16,
      buttressLobes: 4,
      flarePhase: 0.7,
      gnarl: 0.04,
      gnarlPhase: 1.9,
      vScale: 0.55,
    }),
  );

  // 4 spreading primary crown boughs lifting into the multi-lobe backdrop foliage
  for (let i = 0; i < 4; i++) {
    const az = (i / 4) * Math.PI * 2 + 0.45 + (rng() - 0.5) * 0.35;
    const start = trunkCurve.getPoint(0.62 + (i % 2) * 0.16);
    const reach = 1.85 + rng() * 0.65;
    const endY = 6.2 + (i % 2) * 0.9 + rng() * 0.6;
    const mid = new THREE.Vector3(
      start.x + Math.cos(az) * reach * 0.55,
      lerp(start.y, endY, 0.58),
      start.z + Math.sin(az) * reach * 0.55,
    );
    const end = new THREE.Vector3(
      start.x + Math.cos(az) * reach,
      endY,
      start.z + Math.sin(az) * reach,
    );
    geos.push(
      buildTaperedCurvedBranch(new THREE.CatmullRomCurve3([start, mid, end]), 0.17, 0.055, 4, 4, {
        gnarl: 0.03,
      }),
    );
  }

  const merged = mergeIndexedGeometries(geos);
  merged.userData.sharedGeometry = true;
  return merged;
}

/**
 * Builds a towering, lush multi-lobed ancient camphor / broadleaf backdrop tree crown
 * (7–11m height range at scale 1.0, 92 curved alpha-tested cards, ZERO spheres!).
 */
function createBackdropTreeCanopyGeometry(accentVariant: boolean): THREE.BufferGeometry {
  const rng = createRng(accentVariant ? 5231.9 : 4817.3);
  const crownCenter = new THREE.Vector3(0, accentVariant ? 6.5 : 7.0, 0);
  const cards: FoliageCardSpec[] = [];

  // 5 billowing organic foliage lobes creating an unmistakable ancient Jiangnan tree silhouette
  const lobes: Array<[number, number, number, number, number, number, number]> = accentVariant
    ? [
        [0.0, 8.2, 0.0, 2.35, 1.45, 2.35, 15],
        [-1.85, 6.7, 0.65, 1.95, 1.35, 1.85, 11],
        [1.95, 6.9, -0.55, 1.9, 1.3, 1.95, 11],
        [0.45, 6.2, 1.75, 1.75, 1.25, 1.75, 10],
        [-0.65, 6.4, -1.75, 1.8, 1.25, 1.75, 10],
      ]
    : [
        [0.0, 8.9, 0.0, 2.65, 1.65, 2.65, 17],
        [-2.05, 7.2, 0.72, 2.15, 1.5, 2.05, 12],
        [2.1, 7.4, -0.62, 2.1, 1.48, 2.15, 12],
        [0.52, 6.6, 1.92, 1.95, 1.4, 1.9, 10],
        [-0.75, 6.8, -1.92, 1.95, 1.42, 1.95, 10],
      ];

  for (const [lx, ly, lz, rx, ry, rz, count] of lobes) {
    populateEllipsoidFoliageCloud(
      cards,
      new THREE.Vector3(lx, ly, lz),
      rx,
      ry,
      rz,
      count,
      accentVariant ? [1.98, 2.82] : [2.18, 3.12],
      rng,
      { tiltPitchRange: [-0.45, 0.48], cupStrength: 0.3 },
    );
  }

  // Dramatic sunlit crown crest (1.08) -> deep shaded lower canopy underside (0.34)
  const geo = buildFoliageCloudGeometry(cards, crownCenter, accentVariant ? 3.85 : 4.25, {
    aoMin: 0.34,
    aoMax: 1.08,
    upBlend: 0.28,
    cardSubdivs: 1,
  });
  geo.userData.sharedGeometry = true;
  return geo;
}

/**
 * Builds dense, lush multi-tone Jiangnan garden understory shrubs (黄杨 / 杜鹃 / 南天竹 / 麦冬)
 * that spill organically around rockery bases, pond banks, and courtyard corners (ZERO spheres!).
 */
function createLushUnderstoryShrubGeometry(accentVariant: boolean): THREE.BufferGeometry {
  const rng = createRng(accentVariant ? 6119.5 : 5903.1);
  const center = new THREE.Vector3(0, accentVariant ? 0.42 : 0.52, 0);
  const cards: FoliageCardSpec[] = [];

  const mounds: Array<[number, number, number, number, number, number, number]> = accentVariant
    ? [
        [0.0, 0.42, 0.0, 0.68, 0.34, 0.64, 10],
        [0.52, 0.32, 0.22, 0.48, 0.28, 0.46, 7],
        [-0.48, 0.30, -0.24, 0.46, 0.26, 0.46, 6],
      ]
    : [
        [0.0, 0.56, 0.0, 0.72, 0.44, 0.68, 12],
        [-0.46, 0.38, 0.32, 0.54, 0.34, 0.50, 8],
        [0.48, 0.40, -0.26, 0.52, 0.34, 0.50, 8],
      ];

  for (const [mx, my, mz, rx, ry, rz, count] of mounds) {
    populateEllipsoidFoliageCloud(
      cards,
      new THREE.Vector3(mx, my, mz),
      rx,
      ry,
      rz,
      count,
      accentVariant ? [0.62, 0.92] : [0.68, 1.02],
      rng,
      { tiltPitchRange: [-0.42, 0.46], cupStrength: 0.28 },
    );
  }

  const geo = buildFoliageCloudGeometry(cards, center, accentVariant ? 0.96 : 1.05, {
    aoMin: 0.36,
    aoMax: 1.08,
    upBlend: 0.32,
    cardSubdivs: 1,
  });
  geo.userData.sharedGeometry = true;
  return geo;
}

export function createGardenFoliageEnhancementPack(): GardenFoliageEnhancementPack {
  const backdropTrunkGeometry = createBackdropTreeTrunkGeometry();
  const backdropTrunkMaterial = new THREE.MeshStandardMaterial({
    color: 0x4b3f34,
    roughness: 0.92,
    metalness: 0.0,
  });
  backdropTrunkMaterial.userData.sharedMaterial = true;

  const backdropCanopyGeometry = createBackdropTreeCanopyGeometry(false);
  const backdropCanopyMaterial = createFoliageMaterial(getBroadleafSprayTexture(), 0x456b38, {
    alphaTest: 0.34,
    roughness: 0.78,
  });
  backdropCanopyMaterial.userData.sharedMaterial = true;

  const backdropAccentCanopyGeometry = createBackdropTreeCanopyGeometry(true);
  const backdropAccentCanopyMaterial = createFoliageMaterial(getMapleSprayTexture(), 0x5c7f41, {
    alphaTest: 0.34,
    roughness: 0.76,
  });
  backdropAccentCanopyMaterial.userData.sharedMaterial = true;

  const lushShrubGeometry = createLushUnderstoryShrubGeometry(false);
  const lushShrubMaterial = createFoliageMaterial(getBroadleafSprayTexture(), 0x4b7038, {
    alphaTest: 0.35,
    roughness: 0.76,
  });
  lushShrubMaterial.userData.sharedMaterial = true;

  const lushShrubAccentGeometry = createLushUnderstoryShrubGeometry(true);
  // getShoreShrubTexture() already carries natural olive-moss leaf pigmentation, so keep
  // material.color near-white for seasonal tinting without double-darkening.
  const lushShrubAccentMaterial = createFoliageMaterial(getShoreShrubTexture(), 0xdce8cc, {
    alphaTest: 0.35,
    roughness: 0.74,
  });
  lushShrubAccentMaterial.userData.sharedMaterial = true;

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    backdropTrunkGeometry.dispose();
    backdropTrunkMaterial.dispose();
    backdropCanopyGeometry.dispose();
    backdropCanopyMaterial.dispose();
    backdropAccentCanopyGeometry.dispose();
    backdropAccentCanopyMaterial.dispose();
    lushShrubGeometry.dispose();
    lushShrubMaterial.dispose();
    lushShrubAccentGeometry.dispose();
    lushShrubAccentMaterial.dispose();
  };

  return {
    backdropTrunkGeometry,
    backdropTrunkMaterial,
    backdropCanopyGeometry,
    backdropCanopyMaterial,
    backdropAccentCanopyGeometry,
    backdropAccentCanopyMaterial,
    lushShrubGeometry,
    lushShrubMaterial,
    lushShrubAccentGeometry,
    lushShrubAccentMaterial,
    dispose,
  };
}

export function disposeRealisticFloraCache(): void {
  for (const tex of floraTextureCache.values()) {
    tex.dispose();
  }
  floraTextureCache.clear();
}
