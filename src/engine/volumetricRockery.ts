import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GardenElement } from '../types/blueprint';

// ============================================================================
// Public Export Contract
// ============================================================================

export type RockeryVariant = 'taihu_peak' | 'yellow_hill' | 'cave' | 'scatter';

export interface VolumetricRockeryHelpers {
  createStoneMaterial: (tint?: number) => THREE.MeshStandardMaterial;
  createSnowMaterial: () => THREE.MeshStandardMaterial;
  markWettable: <T extends THREE.MeshStandardMaterial>(mat: T, minRough?: number) => T;
}

type StructuralPartName = 'foundation' | 'timber' | 'lattice' | 'roof';
type StoneStyle = 'taihu' | 'yellow';

// ============================================================================
// Geometry Caches (Shared Across Instances; Disposed via disposeVolumetricRockeryCache)
// ============================================================================

const rockeryGeoCache = new Map<string, THREE.BufferGeometry>();
const snowGeoCache = new Map<string, THREE.BufferGeometry>();
const foundationGeoCache = new Map<string, THREE.BufferGeometry>();
const shorelineBoulderCache = new Map<number, THREE.BufferGeometry>();

function markShared(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.userData.sharedGeometry = true;
  return geo;
}

// ============================================================================
// Deterministic PRNG & Fast Zero-Allocation 3D Gradient Noise (Perlin)
// ============================================================================

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeedBucket(el: GardenElement, buckets: number): number {
  let h = 2166136261 >>> 0;
  const s = el.id || el.name || 'rock';
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const ix = Math.round(el.x * 11.3);
  const iz = Math.round(el.z * 17.7);
  h ^= (ix * 374761393) >>> 0;
  h ^= (iz * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h >>> 0) % buckets + buckets) % buckets;
}

// 12 canonical 3D Perlin gradient directions
const GRAD3 = new Int8Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0,
  1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1,
  0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
]);

class Noise3D {
  private readonly perm = new Uint8Array(512);
  private readonly perm12 = new Uint8Array(512);

  constructor(seed: number) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    const rand = mulberry32(seed);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      const v = p[i & 255];
      this.perm[i] = v;
      this.perm12[i] = v % 12;
    }
  }

  /** Smooth C2 3D gradient noise in approximately [-1, 1]. */
  sample(x: number, y: number, z: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;

    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const fz = z - Math.floor(z);

    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);

    const perm = this.perm;
    const perm12 = this.perm12;

    const A = perm[X] + Y;
    const AA = perm[A] + Z;
    const AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y;
    const BA = perm[B] + Z;
    const BB = perm[B + 1] + Z;

    const g000 = perm12[AA] * 3;
    const g100 = perm12[BA] * 3;
    const g010 = perm12[AB] * 3;
    const g110 = perm12[BB] * 3;
    const g001 = perm12[AA + 1] * 3;
    const g101 = perm12[BA + 1] * 3;
    const g011 = perm12[AB + 1] * 3;
    const g111 = perm12[BB + 1] * 3;

    const n000 = GRAD3[g000] * fx + GRAD3[g000 + 1] * fy + GRAD3[g000 + 2] * fz;
    const n100 = GRAD3[g100] * (fx - 1) + GRAD3[g100 + 1] * fy + GRAD3[g100 + 2] * fz;
    const n010 = GRAD3[g010] * fx + GRAD3[g010 + 1] * (fy - 1) + GRAD3[g010 + 2] * fz;
    const n110 = GRAD3[g110] * (fx - 1) + GRAD3[g110 + 1] * (fy - 1) + GRAD3[g110 + 2] * fz;
    const n001 = GRAD3[g001] * fx + GRAD3[g001 + 1] * fy + GRAD3[g001 + 2] * (fz - 1);
    const n101 = GRAD3[g101] * (fx - 1) + GRAD3[g101 + 1] * fy + GRAD3[g101 + 2] * (fz - 1);
    const n011 = GRAD3[g011] * fx + GRAD3[g011 + 1] * (fy - 1) + GRAD3[g011 + 2] * (fz - 1);
    const n111 = GRAD3[g111] * (fx - 1) + GRAD3[g111 + 1] * (fy - 1) + GRAD3[g111 + 2] * (fz - 1);

    const nx00 = n000 + u * (n100 - n000);
    const nx10 = n010 + u * (n110 - n010);
    const nx01 = n001 + u * (n101 - n001);
    const nx11 = n011 + u * (n111 - n011);

    const nxy0 = nx00 + v * (nx10 - nx00);
    const nxy1 = nx01 + v * (nx11 - nx01);

    return nxy0 + w * (nxy1 - nxy0);
  }

  /** 3-octave FBM in approximately [-1, 1]. */
  fbm3(x: number, y: number, z: number): number {
    return (
      this.sample(x, y, z) * 0.56 +
      this.sample(x * 2.03 + 17.1, y * 2.03 - 9.4, z * 2.03 + 5.7) * 0.29 +
      this.sample(x * 4.07 - 11.3, y * 4.07 + 21.8, z * 4.07 - 14.2) * 0.15
    );
  }

  /** 2-octave FBM for fast warping & surface color variation. */
  fbm2(x: number, y: number, z: number): number {
    return (
      this.sample(x, y, z) * 0.67 +
      this.sample(x * 2.11 + 13.7, y * 2.11 - 7.3, z * 2.11 + 19.2) * 0.33
    );
  }

  /** Ridged karst erosion FBM in [0, 1] with sharp ridges & scooped water-worn troughs. */
  ridged2(x: number, y: number, z: number): number {
    const r0 = 1 - Math.abs(this.sample(x, y, z));
    const r1 = 1 - Math.abs(this.sample(x * 2.17 + 8.3, y * 2.17 - 12.1, z * 2.17 + 4.9));
    return r0 * r0 * 0.68 + r1 * r1 * 0.32;
  }
}

// ============================================================================
// 3D Signed Distance Field (SDF) Building Blocks
// ============================================================================

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Polynomial smooth union (Inigo Quilez). */
function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Polynomial smooth intersection / subtraction: smax(a, -b, k) carves b from a with rounded lip. */
function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

/** Ellipsoid SDF approximation (clean, Lipschitz-well-behaved near surface). */
function sdEllipsoid(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
): number {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  const dz = (pz - cz) / rz;
  const k0 = Math.hypot(dx, dy, dz);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const k1 = Math.hypot(dx / rx, dy / ry, dz / rz);
  return (k0 * (k0 - 1)) / k1;
}

/** Tapered 3D capsule segment between A and B with radius rA -> rB. */
function sdTaperedCapsule(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  rA: number,
  rB: number,
): number {
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const baLenSq = bax * bax + bay * bay + baz * baz;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (baLenSq || 1), 0, 1);
  const rx = pax - bax * h;
  const ry = pay - bay * h;
  const rz = paz - baz * h;
  return Math.hypot(rx, ry, rz) - (rA + (rB - rA) * h);
}

/** Rotated rounded box SDF with optional diagonal axe-cut cleavage planes ("斧劈皴"). */
function sdCleavedSlab(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  hx: number,
  hy: number,
  hz: number,
  rad: number,
  cosY: number,
  sinY: number,
  cosZ: number,
  sinZ: number,
  cutNx = 0,
  cutNy = 0,
  cutNz = 0,
  cutOff = 1e6,
  cut2Nx = 0,
  cut2Ny = 0,
  cut2Nz = 0,
  cut2Off = 1e6,
): number {
  const tx = px - cx;
  const ty = py - cy;
  const tz = pz - cz;
  // Rotate -Y then -Z
  const rx1 = tx * cosY + tz * sinY;
  const rz1 = -tx * sinY + tz * cosY;
  const rx = rx1 * cosZ + ty * sinZ;
  const ry = -rx1 * sinZ + ty * cosZ;

  const qx = Math.abs(rx) - hx + rad;
  const qy = Math.abs(ry) - hy + rad;
  const qz = Math.abs(rz1) - hz + rad;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const oz = Math.max(qz, 0);
  let d = Math.hypot(ox, oy, oz) + Math.min(Math.max(qx, qy, qz), 0) - rad;

  if (cutOff < 1e5) {
    const p1 = rx * cutNx + ry * cutNy + rz1 * cutNz - cutOff;
    d = smax(d, p1, rad * 0.9);
  }
  if (cut2Off < 1e5) {
    const p2 = rx * cut2Nx + ry * cut2Ny + rz1 * cut2Nz - cut2Off;
    d = smax(d, p2, rad * 0.9);
  }
  return d;
}

/** Rotated rounded box SDF for cleaved sandstone strata & faceted cliffs. */
function sdOrientedRoundBox(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  hx: number,
  hy: number,
  hz: number,
  rad: number,
  cosY: number,
  sinY: number,
  cosZ: number,
  sinZ: number,
): number {
  return sdCleavedSlab(px, py, pz, cx, cy, cz, hx, hy, hz, rad, cosY, sinY, cosZ, sinZ);
}

/**
 * Infinite-length gently curved elliptical through-tunnel SDF along arbitrary horizontal direction.
 * Used to pierce real 3D karst arches ("透 / 漏") from front-back AND oblique/side angles.
 */
interface KarstTunnelSpec {
  cx: number;
  cy: number;
  cz: number;
  dirX: number; // unit horizontal direction in XZ
  dirZ: number;
  rx: number; // horizontal half-width
  ry: number; // vertical half-height
  bendAmp: number; // subtle S-curve lateral bend
  bendFreq: number;
  tiltY: number; // slight vertical slope along tunnel axis
  halfLen?: number; // optional finite length cap
}

function sdCurvedTunnel(px: number, py: number, pz: number, t: KarstTunnelSpec): number {
  const dx = px - t.cx;
  const dy = py - t.cy;
  const dz = pz - t.cz;
  // Project onto tunnel axis u and perpendicular horizontal v
  const u = dx * t.dirX + dz * t.dirZ;
  const v = -dx * t.dirZ + dz * t.dirX;

  const bendV = v - Math.sin(u * t.bendFreq) * t.bendAmp;
  const bendY = dy - u * t.tiltY - Math.cos(u * t.bendFreq * 0.8) * t.bendAmp * 0.45;

  const ex = bendV / t.rx;
  const ey = bendY / t.ry;
  const k0 = Math.hypot(ex, ey);
  const radial =
    k0 < 1e-5
      ? -Math.min(t.rx, t.ry)
      : (k0 * (k0 - 1)) / Math.hypot(ex / t.rx, ey / t.ry);

  if (t.halfLen !== undefined) {
    const cap = Math.abs(u) - t.halfLen;
    return Math.max(radial, cap);
  }
  return radial;
}

// ============================================================================
// 3D Surface Nets Iso-Surface Mesher + Taubin Smoothing + 3D Cavity AO + Triplanar UV
// ============================================================================

interface Bounds3 {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface ScalarFieldSpec {
  /** Full high-detail signed distance field (<0 inside rock, >0 outside in air). */
  evalFull: (x: number, y: number, z: number, coarseVal?: number) => number;
  /** Optional fast analytical bound; if |coarse| > narrowMargin, evalFull is skipped during grid sampling. */
  evalCoarse?: (x: number, y: number, z: number) => number;
  /** Optional [0..1] interlocking block-seam crevice strength for deep charcoal-brown joint shading. */
  evalSeam?: (x: number, y: number, z: number) => number;
  narrowMargin?: number;
}

interface SurfaceNetOptions {
  bounds: Bounds3;
  nx: number;
  ny: number;
  nz: number;
  smoothPasses: number;
  lambda: number;
  mu: number;
  uvScale: number;
  style: StoneStyle;
  noise: Noise3D;
  /** Height range used for capillary base darkening & moss placement */
  baseY: number;
  topY: number;
  /** Stronger wet waterline band for shoreline boulders */
  isShoreline?: boolean;
  /** Extra cavity depth multiplier for deep grotto interiors */
  aoRadiusScale?: number;
  /** Optional crease angle (degrees) for crisp fractured rock ridges while keeping faces smooth */
  creaseAngleDeg?: number;
}

// 12 edges of a unit voxel cube (corner indices 0..7 where bit0=x, bit1=y, bit2=z)
const CUBE_EDGES = new Uint8Array([
  0, 1, 2, 3, 4, 5, 6, 7, // X edges
  0, 2, 1, 3, 4, 6, 5, 7, // Y edges
  0, 4, 1, 5, 2, 6, 3, 7, // Z edges
]);

const CORNER_DX = new Float32Array([0, 1, 0, 1, 0, 1, 0, 1]);
const CORNER_DY = new Float32Array([0, 0, 1, 1, 0, 0, 1, 1]);
const CORNER_DZ = new Float32Array([0, 0, 0, 0, 1, 1, 1, 1]);

function extractSurfaceNets(field: ScalarFieldSpec, opts: SurfaceNetOptions): THREE.BufferGeometry {
  const { bounds, nx, ny, nz, smoothPasses, lambda, mu, uvScale, style, noise } = opts;
  const dx = (bounds.maxX - bounds.minX) / (nx - 1);
  const dy = (bounds.maxY - bounds.minY) / (ny - 1);
  const dz = (bounds.maxZ - bounds.minZ) / (nz - 1);
  const voxelDiag = Math.hypot(dx, dy, dz);

  const strideY = nx;
  const strideZ = nx * ny;
  const values = new Float32Array(nx * ny * nz);

  const evalFull = field.evalFull;
  const evalCoarse = field.evalCoarse;
  const narrowMargin = (field.narrowMargin ?? 0.35) + voxelDiag * 2.4;

  // 1. Sample 3D Scalar Field (clamp outer shell strictly positive to guarantee watertight closure,
  // while preserving large positive exterior distances so far AO probes never falsely darken crests)
  for (let iz = 0; iz < nz; iz++) {
    const z = bounds.minZ + iz * dz;
    const zBound = iz === 0 || iz === nz - 1;
    const zOff = iz * strideZ;
    for (let iy = 0; iy < ny; iy++) {
      const y = bounds.minY + iy * dy;
      const yzBound = zBound || iy === 0 || iy === ny - 1;
      const yzOff = zOff + iy * strideY;
      for (let ix = 0; ix < nx; ix++) {
        const idx = yzOff + ix;
        const x = bounds.minX + ix * dx;
        if (yzBound || ix === 0 || ix === nx - 1) {
          const outer = evalCoarse ? evalCoarse(x, y, z) : evalFull(x, y, z);
          values[idx] = outer > voxelDiag * 0.75 ? outer : voxelDiag * 0.75;
          continue;
        }
        if (evalCoarse) {
          const c = evalCoarse(x, y, z);
          if (c > narrowMargin || c < -narrowMargin) {
            values[idx] = c;
            continue;
          }
          values[idx] = evalFull(x, y, z, c);
          continue;
        }
        values[idx] = evalFull(x, y, z);
      }
    }
  }

  // 2. Place 1 Surface-Net Vertex per Active Sign-Change Cell via 12-Edge Zero-Crossing Average
  const cxCount = nx - 1;
  const cyCount = ny - 1;
  const czCount = nz - 1;
  const cellStrideY = cxCount;
  const cellStrideZ = cxCount * cyCount;
  const cellToVert = new Int32Array(cxCount * cyCount * czCount);
  cellToVert.fill(-1);

  const rawPos: number[] = [];
  const cornerVals = new Float32Array(8);

  for (let iz = 0; iz < czCount; iz++) {
    const z0 = bounds.minZ + iz * dz;
    const zOff = iz * strideZ;
    const czOff = iz * cellStrideZ;
    for (let iy = 0; iy < cyCount; iy++) {
      const y0 = bounds.minY + iy * dy;
      const yzOff = zOff + iy * strideY;
      const cyzOff = czOff + iy * cellStrideY;
      for (let ix = 0; ix < cxCount; ix++) {
        const i000 = yzOff + ix;
        const v0 = values[i000];
        const v1 = values[i000 + 1];
        const v2 = values[i000 + strideY];
        const v3 = values[i000 + strideY + 1];
        const v4 = values[i000 + strideZ];
        const v5 = values[i000 + strideZ + 1];
        const v6 = values[i000 + strideZ + strideY];
        const v7 = values[i000 + strideZ + strideY + 1];

        let mask = 0;
        if (v0 < 0) mask |= 1;
        if (v1 < 0) mask |= 2;
        if (v2 < 0) mask |= 4;
        if (v3 < 0) mask |= 8;
        if (v4 < 0) mask |= 16;
        if (v5 < 0) mask |= 32;
        if (v6 < 0) mask |= 64;
        if (v7 < 0) mask |= 128;
        if (mask === 0 || mask === 255) continue;

        cornerVals[0] = v0;
        cornerVals[1] = v1;
        cornerVals[2] = v2;
        cornerVals[3] = v3;
        cornerVals[4] = v4;
        cornerVals[5] = v5;
        cornerVals[6] = v6;
        cornerVals[7] = v7;

        let sumX = 0;
        let sumY = 0;
        let sumZ = 0;
        let crossings = 0;

        for (let e = 0; e < 24; e += 2) {
          const c0 = CUBE_EDGES[e];
          const c1 = CUBE_EDGES[e + 1];
          const a = cornerVals[c0];
          const b = cornerVals[c1];
          if ((a < 0) !== (b < 0)) {
            const denom = a - b;
            const t = Math.abs(denom) > 1e-8 ? clamp(a / denom, 0.02, 0.98) : 0.5;
            sumX += CORNER_DX[c0] + t * (CORNER_DX[c1] - CORNER_DX[c0]);
            sumY += CORNER_DY[c0] + t * (CORNER_DY[c1] - CORNER_DY[c0]);
            sumZ += CORNER_DZ[c0] + t * (CORNER_DZ[c1] - CORNER_DZ[c0]);
            crossings++;
          }
        }

        if (crossings === 0) continue;
        const inv = 1 / crossings;
        const vertIdx = rawPos.length / 3;
        cellToVert[cyzOff + ix] = vertIdx;
        rawPos.push(
          bounds.minX + (ix + sumX * inv) * dx,
          y0 + sumY * inv * dy,
          z0 + sumZ * inv * dz,
        );
      }
    }
  }

  const baseVertCount = rawPos.length / 3;
  const posArr = new Float32Array(rawPos);

  // 3. Emit Outward-Oriented CCW Quads for Every Interior Sign-Change Edge
  const quads: number[] = [];

  // X-directed edges (ix, iy, iz) -> (ix+1, iy, iz)
  for (let iz = 1; iz < nz - 1; iz++) {
    const zOff = iz * strideZ;
    for (let iy = 1; iy < ny - 1; iy++) {
      const yzOff = zOff + iy * strideY;
      for (let ix = 0; ix < nx - 1; ix++) {
        const a = values[yzOff + ix];
        const b = values[yzOff + ix + 1];
        if ((a < 0) === (b < 0)) continue;

        const q0 = cellToVert[(iz - 1) * cellStrideZ + (iy - 1) * cellStrideY + ix];
        const q1 = cellToVert[(iz - 1) * cellStrideZ + iy * cellStrideY + ix];
        const q2 = cellToVert[iz * cellStrideZ + iy * cellStrideY + ix];
        const q3 = cellToVert[iz * cellStrideZ + (iy - 1) * cellStrideY + ix];
        if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;

        if (a < 0) {
          quads.push(q0, q1, q2, q3);
        } else {
          quads.push(q0, q3, q2, q1);
        }
      }
    }
  }

  // Y-directed edges (ix, iy, iz) -> (ix, iy+1, iz)
  for (let iz = 1; iz < nz - 1; iz++) {
    const zOff = iz * strideZ;
    for (let iy = 0; iy < ny - 1; iy++) {
      const yzOff = zOff + iy * strideY;
      for (let ix = 1; ix < nx - 1; ix++) {
        const a = values[yzOff + ix];
        const b = values[yzOff + strideY + ix];
        if ((a < 0) === (b < 0)) continue;

        const q0 = cellToVert[(iz - 1) * cellStrideZ + iy * cellStrideY + (ix - 1)];
        const q1 = cellToVert[iz * cellStrideZ + iy * cellStrideY + (ix - 1)];
        const q2 = cellToVert[iz * cellStrideZ + iy * cellStrideY + ix];
        const q3 = cellToVert[(iz - 1) * cellStrideZ + iy * cellStrideY + ix];
        if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;

        if (a < 0) {
          quads.push(q0, q1, q2, q3);
        } else {
          quads.push(q0, q3, q2, q1);
        }
      }
    }
  }

  // Z-directed edges (ix, iy, iz) -> (ix, iy, iz+1)
  for (let iz = 0; iz < nz - 1; iz++) {
    const zOff = iz * strideZ;
    for (let iy = 1; iy < ny - 1; iy++) {
      const yzOff = zOff + iy * strideY;
      for (let ix = 1; ix < nx - 1; ix++) {
        const a = values[yzOff + ix];
        const b = values[yzOff + strideZ + ix];
        if ((a < 0) === (b < 0)) continue;

        const q0 = cellToVert[iz * cellStrideZ + (iy - 1) * cellStrideY + (ix - 1)];
        const q1 = cellToVert[iz * cellStrideZ + (iy - 1) * cellStrideY + ix];
        const q2 = cellToVert[iz * cellStrideZ + iy * cellStrideY + ix];
        const q3 = cellToVert[iz * cellStrideZ + iy * cellStrideY + (ix - 1)];
        if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;

        if (a < 0) {
          quads.push(q0, q1, q2, q3);
        } else {
          quads.push(q0, q3, q2, q1);
        }
      }
    }
  }

  // Prune tiny disconnected micro-specks/internal air bubbles (< 32 base vertices) if present
  if (baseVertCount > 64 && quads.length > 0) {
    const parent = new Int32Array(baseVertCount);
    const compSize = new Int32Array(baseVertCount);
    for (let i = 0; i < baseVertCount; i++) {
      parent[i] = i;
      compSize[i] = 1;
    }
    const findRoot = (x: number): number => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const unite = (a: number, b: number) => {
      let ra = findRoot(a);
      let rb = findRoot(b);
      if (ra === rb) return;
      if (compSize[ra] < compSize[rb]) {
        const tmp = ra;
        ra = rb;
        rb = tmp;
      }
      parent[rb] = ra;
      compSize[ra] += compSize[rb];
    };
    for (let q = 0; q < quads.length; q += 4) {
      unite(quads[q], quads[q + 1]);
      unite(quads[q + 1], quads[q + 2]);
      unite(quads[q + 2], quads[q + 3]);
    }
    let writeQ = 0;
    for (let q = 0; q < quads.length; q += 4) {
      if (compSize[findRoot(quads[q])] >= 32) {
        quads[writeQ++] = quads[q];
        quads[writeQ++] = quads[q + 1];
        quads[writeQ++] = quads[q + 2];
        quads[writeQ++] = quads[q + 3];
      }
    }
    quads.length = writeQ;
  }

  // 4. Taubin Shrink-Free Smoothing (λ shrink + μ inflate) Using Quad-Edge Connectivity
  if (smoothPasses > 0 && baseVertCount > 0 && quads.length > 0) {
    // Accumulate neighbor positions directly over quad edges (each interior edge visited twice symmetrically)
    const accX = new Float32Array(baseVertCount);
    const accY = new Float32Array(baseVertCount);
    const accZ = new Float32Array(baseVertCount);
    const counts = new Uint16Array(baseVertCount);

    const runStep = (factor: number) => {
      accX.fill(0);
      accY.fill(0);
      accZ.fill(0);
      counts.fill(0);

      for (let q = 0; q < quads.length; q += 4) {
        const i0 = quads[q];
        const i1 = quads[q + 1];
        const i2 = quads[q + 2];
        const i3 = quads[q + 3];

        const x0 = posArr[i0 * 3];
        const y0 = posArr[i0 * 3 + 1];
        const z0 = posArr[i0 * 3 + 2];
        const x1 = posArr[i1 * 3];
        const y1 = posArr[i1 * 3 + 1];
        const z1 = posArr[i1 * 3 + 2];
        const x2 = posArr[i2 * 3];
        const y2 = posArr[i2 * 3 + 1];
        const z2 = posArr[i2 * 3 + 2];
        const x3 = posArr[i3 * 3];
        const y3 = posArr[i3 * 3 + 1];
        const z3 = posArr[i3 * 3 + 2];

        // 4 quad edges: (0,1), (1,2), (2,3), (3,0)
        accX[i0] += x1 + x3;
        accY[i0] += y1 + y3;
        accZ[i0] += z1 + z3;
        counts[i0] += 2;

        accX[i1] += x0 + x2;
        accY[i1] += y0 + y2;
        accZ[i1] += z0 + z2;
        counts[i1] += 2;

        accX[i2] += x1 + x3;
        accY[i2] += y1 + y3;
        accZ[i2] += z1 + z3;
        counts[i2] += 2;

        accX[i3] += x2 + x0;
        accY[i3] += y2 + y0;
        accZ[i3] += z2 + z0;
        counts[i3] += 2;
      }

      for (let i = 0; i < baseVertCount; i++) {
        const c = counts[i];
        if (c === 0) continue;
        const inv = 1 / c;
        const o = i * 3;
        posArr[o] += factor * (accX[i] * inv - posArr[o]);
        posArr[o + 1] += factor * (accY[i] * inv - posArr[o + 1]);
        posArr[o + 2] += factor * (accZ[i] * inv - posArr[o + 2]);
      }
    };

    for (let p = 0; p < smoothPasses; p++) {
      runStep(lambda);
      runStep(mu);
    }
  }

  // 5. Triangulate Quads Along Shorter Diagonal & Compute Welded Smooth Vertex Normals
  const triCount = (quads.length / 4) * 2;
  const rawIndices = new Uint32Array(triCount * 3);
  const normArr = new Float32Array(baseVertCount * 3);
  let tWrite = 0;

  const accumTriNormal = (a: number, b: number, c: number) => {
    const ao = a * 3;
    const bo = b * 3;
    const co = c * 3;
    const e1x = posArr[bo] - posArr[ao];
    const e1y = posArr[bo + 1] - posArr[ao + 1];
    const e1z = posArr[bo + 2] - posArr[ao + 2];
    const e2x = posArr[co] - posArr[ao];
    const e2y = posArr[co + 1] - posArr[ao + 1];
    const e2z = posArr[co + 2] - posArr[ao + 2];
    // Area-weighted face normal
    const fnx = e1y * e2z - e1z * e2y;
    const fny = e1z * e2x - e1x * e2z;
    const fnz = e1x * e2y - e1y * e2x;

    normArr[ao] += fnx;
    normArr[ao + 1] += fny;
    normArr[ao + 2] += fnz;
    normArr[bo] += fnx;
    normArr[bo + 1] += fny;
    normArr[bo + 2] += fnz;
    normArr[co] += fnx;
    normArr[co + 1] += fny;
    normArr[co + 2] += fnz;
  };

  for (let q = 0; q < quads.length; q += 4) {
    const q0 = quads[q];
    const q1 = quads[q + 1];
    const q2 = quads[q + 2];
    const q3 = quads[q + 3];

    const d02x = posArr[q0 * 3] - posArr[q2 * 3];
    const d02y = posArr[q0 * 3 + 1] - posArr[q2 * 3 + 1];
    const d02z = posArr[q0 * 3 + 2] - posArr[q2 * 3 + 2];
    const d13x = posArr[q1 * 3] - posArr[q3 * 3];
    const d13y = posArr[q1 * 3 + 1] - posArr[q3 * 3 + 1];
    const d13z = posArr[q1 * 3 + 2] - posArr[q3 * 3 + 2];

    if (d02x * d02x + d02y * d02y + d02z * d02z <= d13x * d13x + d13y * d13y + d13z * d13z) {
      rawIndices[tWrite++] = q0;
      rawIndices[tWrite++] = q1;
      rawIndices[tWrite++] = q2;
      rawIndices[tWrite++] = q0;
      rawIndices[tWrite++] = q2;
      rawIndices[tWrite++] = q3;
      accumTriNormal(q0, q1, q2);
      accumTriNormal(q0, q2, q3);
    } else {
      rawIndices[tWrite++] = q0;
      rawIndices[tWrite++] = q1;
      rawIndices[tWrite++] = q3;
      rawIndices[tWrite++] = q1;
      rawIndices[tWrite++] = q2;
      rawIndices[tWrite++] = q3;
      accumTriNormal(q0, q1, q3);
      accumTriNormal(q1, q2, q3);
    }
  }

  for (let i = 0; i < baseVertCount; i++) {
    const o = i * 3;
    const len = Math.hypot(normArr[o], normArr[o + 1], normArr[o + 2]);
    if (len > 1e-8) {
      const inv = 1 / len;
      normArr[o] *= inv;
      normArr[o + 1] *= inv;
      normArr[o + 2] *= inv;
    } else {
      normArr[o] = 0;
      normArr[o + 1] = 1;
      normArr[o + 2] = 0;
    }
  }

  // 6. Bake Rich Per-Vertex Colors (Fast Trilinear 3D SDF Cavity AO + Moss + Capillary Moisture + Veining)
  const colorArr = new Float32Array(baseVertCount * 3);
  const aoScale = opts.aoRadiusScale ?? 1.0;
  const rNear = voxelDiag * 1.05 * aoScale;
  const rMid = voxelDiag * 2.25 * aoScale;
  const rFar = voxelDiag * 3.85 * aoScale;
  const heightSpan = Math.max(0.25, opts.topY - opts.baseY);

  const invDx = 1 / dx;
  const invDy = 1 / dy;
  const invDz = 1 / dz;
  const maxIx = nx - 2;
  const maxIy = ny - 2;
  const maxIz = nz - 2;

  // Fast trilinear SDF lookup directly from the already-evaluated 3D scalar field (200x faster than re-evaluating FBM!)
  const sampleField = (qx: number, qy: number, qz: number): number => {
    // Analytic distance outside the grid domain guarantees open sky past bounds
    const ox = qx < bounds.minX ? bounds.minX - qx : qx > bounds.maxX ? qx - bounds.maxX : 0;
    const oy = qy < bounds.minY ? bounds.minY - qy : qy > bounds.maxY ? qy - bounds.maxY : 0;
    const oz = qz < bounds.minZ ? bounds.minZ - qz : qz > bounds.maxZ ? qz - bounds.maxZ : 0;

    const fxRaw = (qx - bounds.minX) * invDx;
    const fyRaw = (qy - bounds.minY) * invDy;
    const fzRaw = (qz - bounds.minZ) * invDz;

    const ix = clamp(Math.floor(fxRaw), 0, maxIx);
    const iy = clamp(Math.floor(fyRaw), 0, maxIy);
    const iz = clamp(Math.floor(fzRaw), 0, maxIz);
    const tx = clamp(fxRaw - ix, 0, 1);
    const ty = clamp(fyRaw - iy, 0, 1);
    const tz = clamp(fzRaw - iz, 0, 1);

    const baseIdx = iz * strideZ + iy * strideY + ix;
    const c000 = values[baseIdx];
    const c100 = values[baseIdx + 1];
    const c010 = values[baseIdx + strideY];
    const c110 = values[baseIdx + strideY + 1];
    const c001 = values[baseIdx + strideZ];
    const c101 = values[baseIdx + strideZ + 1];
    const c011 = values[baseIdx + strideZ + strideY];
    const c111 = values[baseIdx + strideZ + strideY + 1];

    const x00 = c000 + (c100 - c000) * tx;
    const x10 = c010 + (c110 - c010) * tx;
    const x01 = c001 + (c101 - c001) * tx;
    const x11 = c011 + (c111 - c011) * tx;
    const y0 = x00 + (x10 - x00) * ty;
    const y1 = x01 + (x11 - x01) * ty;
    const gridVal = y0 + (y1 - y0) * tz;

    return ox > 0 || oy > 0 || oz > 0 ? gridVal + Math.hypot(ox, oy, oz) : gridVal;
  };

  for (let i = 0; i < baseVertCount; i++) {
    const o = i * 3;
    const px = posArr[o];
    const py = posArr[o + 1];
    const pz = posArr[o + 2];
    const nxv = normArr[o];
    const nyv = normArr[o + 1];
    const nzv = normArr[o + 2];

    // Build orthonormal tangent basis (t1, t2, n) for 7-probe hemisphere 3D SDF Cavity AO
    let t1x: number;
    let t1y: number;
    let t1z: number;
    if (Math.abs(nyv) < 0.85) {
      const inv = 1 / Math.hypot(nzv, nxv);
      t1x = nzv * inv;
      t1y = 0;
      t1z = -nxv * inv;
    } else {
      const inv = 1 / Math.hypot(nzv, nyv);
      t1x = 0;
      t1y = -nzv * inv;
      t1z = nyv * inv;
    }
    const t2x = nyv * t1z - nzv * t1y;
    const t2y = nzv * t1x - nxv * t1z;
    const t2z = nxv * t1y - nyv * t1x;

    // 7 hemisphere/cavity SDF probes: close normal + mid normal + 4 tilted 48° + far sky-biased
    const d0 = sampleField(px + nxv * rNear, py + nyv * rNear, pz + nzv * rNear);
    const d1 = sampleField(px + nxv * rMid, py + nyv * rMid, pz + nzv * rMid);

    const c48 = 0.669;
    const s48 = 0.743;
    const d2 = sampleField(
      px + (nxv * c48 + t1x * s48) * rMid,
      py + (nyv * c48 + t1y * s48) * rMid,
      pz + (nzv * c48 + t1z * s48) * rMid,
    );
    const d3 = sampleField(
      px + (nxv * c48 - t1x * s48) * rMid,
      py + (nyv * c48 - t1y * s48) * rMid,
      pz + (nzv * c48 - t1z * s48) * rMid,
    );
    const d4 = sampleField(
      px + (nxv * c48 + t2x * s48) * rMid,
      py + (nyv * c48 + t2y * s48) * rMid,
      pz + (nzv * c48 + t2z * s48) * rMid,
    );
    const d5 = sampleField(
      px + (nxv * c48 - t2x * s48) * rMid,
      py + (nyv * c48 - t2y * s48) * rMid,
      pz + (nzv * c48 - t2z * s48) * rMid,
    );

    // Far upward-biased occlusion probe (captures overhangs, tunnel ceilings, deep pockets)
    let sx = nxv * 0.68;
    let sy = nyv * 0.68 + 0.55;
    let sz = nzv * 0.68;
    const sLen = Math.hypot(sx, sy, sz) || 1;
    sx /= sLen;
    sy /= sLen;
    sz /= sLen;
    const d6 = sampleField(px + sx * rFar, py + sy * rFar, pz + sz * rFar);

    const o0 = clamp(d0 / rNear, 0, 1);
    const o1 = clamp(d1 / rMid, 0, 1);
    const o2 = clamp(d2 / (rMid * c48), 0, 1);
    const o3 = clamp(d3 / (rMid * c48), 0, 1);
    const o4 = clamp(d4 / (rMid * c48), 0, 1);
    const o5 = clamp(d5 / (rMid * c48), 0, 1);
    const o6 = clamp(d6 / (rFar * 0.72), 0, 1);

    const openness =
      o0 * 0.19 + o1 * 0.19 + (o2 + o3 + o4 + o5) * 0.115 + o6 * 0.16;

    // High-contrast photographic 3D SDF Cavity AO:
    // - Exposed sunlit karst crests & faces stay bright (~0.94–1.0)
    // - Deep internal cavities, sky-windows, undercuts & grotto recesses drop sharply
    //   into cool charcoal-grey (#2f3432, linear ~0.09–0.18) so carved holes pop crisply!
    const openClamped = clamp(openness, 0, 1);
    const ao = opts.isShoreline
      ? 0.2 + 0.8 * Math.pow(smoothstep(0.06, 0.86, openClamped), 1.2)
      : style === 'taihu'
        ? 0.07 + 0.93 * Math.pow(smoothstep(0.08, 0.85, openClamped), 1.42)
        : 0.13 + 0.87 * Math.pow(smoothstep(0.06, 0.86, openClamped), 1.26);

    // Mineral veining & geological stone color (linear-space reflectance multipliers)
    let r: number;
    let g: number;
    let b: number;
    const seamStrength = field.evalSeam ? clamp(field.evalSeam(px, py, pz), 0, 1) : 0;

    if (opts.isShoreline) {
      // Shoreline boulders use GardenSceneEngine's darker getTaihuStoneTextureSet() material:
      // calibrate weathered silver-grey granite/limestone without chalky glare.
      const mineralVar = noise.fbm2(px * 1.45 + 3.7, py * 1.15 - 5.1, pz * 1.45 + 7.9) * 0.5 + 0.5;
      const calcite = 1 - Math.abs(noise.sample(px * 2.3 - 2.1, py * 1.9 + 4.6, pz * 2.3));
      const paleFleck = smoothstep(0.66, 0.95, calcite) * 0.18;
      const dryBoost = 1.94 + (mineralVar - 0.5) * 0.24 + paleFleck;

      r = dryBoost * 0.99;
      g = dryBoost * 1.005;
      b = dryBoost * 0.97;
    } else if (style === 'yellow') {
      // Authentic photographic weathered Suzhou yellow-stone granite (黄石:
      // warm ochre-taupe #a69881, mid weathered taupe #857863, cool weathered slate #60594d)
      const macroVar = noise.fbm2(px * 0.68 + 5.1, py * 0.58 - 2.3, pz * 0.68 + 8.4) * 0.5 + 0.5;
      const strataVar =
        noise.fbm2(px * 0.92 + py * 0.28, py * 1.35 - px * 0.24, pz * 0.92 + 3.1) * 0.5 + 0.5;
      const ochreWash = smoothstep(0.46, 0.86, strataVar) * 0.22;
      const slatePatch = smoothstep(0.52, 0.88, 1 - macroVar) * 0.3;

      r = 0.9 + (macroVar - 0.5) * 0.14 + ochreWash * 0.13 - slatePatch * 0.22;
      g = 0.88 + (macroVar - 0.5) * 0.12 + ochreWash * 0.05 - slatePatch * 0.18;
      b = 0.85 + (macroVar - 0.5) * 0.08 - ochreWash * 0.08 - slatePatch * 0.12;
    } else {
      // Natural weathered silver-cream Taihu limestone (#bcc0b7–#d0d2c9) — sculpted depth without chalk glare
      const veinN = noise.fbm2(px * 1.25 + 4.1, py * 0.9 - 6.3, pz * 1.25 + 9.2);
      const calciteRidge = 1 - Math.abs(noise.sample(px * 2.2 - 3.1, py * 1.7 + 5.4, pz * 2.2));
      const cream = smoothstep(0.64, 0.96, calciteRidge) * 0.085;
      const warmCool = veinN * 0.5 + 0.5;

      r = 0.86 + warmCool * 0.11 + cream * 0.8;
      g = 0.88 + warmCool * 0.1 + cream * 0.76;
      b = 0.87 + warmCool * 0.06 + cream * 0.62;
    }

    // Crisp sunlit crest & upward ridge highlight (controlled so peaks never blow out to chalk white)
    const ridgeBoost =
      smoothstep(0.74, 0.98, ao) *
      smoothstep(0.14, 0.8, nyv) *
      (opts.isShoreline ? 0.16 : style === 'taihu' ? 0.055 : 0.045);
    r += ridgeBoost;
    g += ridgeBoost * 0.99;
    b += ridgeBoost * 0.94;

    // Apply high-contrast 3D Cavity AO (plus gentle natural monolith-joint shadow for yellow bedrock)
    const effectiveAo = style === 'yellow' ? ao * (1 - seamStrength * 0.34) : ao;
    const cavityTint = clamp((0.82 - effectiveAo) / 0.68, 0, 1);
    if (style === 'yellow') {
      // Natural warm-umber / cool-slate cliff shadow inside bedrock overhangs & gorges
      r *= effectiveAo * (1 - cavityTint * 0.06);
      g *= effectiveAo * (1 - cavityTint * 0.08);
      b *= effectiveAo * (1 - cavityTint * 0.1);
    } else {
      // Crisp cool charcoal-grey (#2f3432) shadow inside deep Taihu cavities, holes & caves
      r *= effectiveAo * (1 - cavityTint * 0.16);
      g *= effectiveAo * (1 - cavityTint * 0.06);
      b *= effectiveAo * (1 - cavityTint * 0.05);
    }

    // Vibrant natural Jiangnan moss (#4f753a–#638a46) tucked organically onto horizontal ledges & damp hollows
    const hNorm = clamp((py - opts.baseY) / heightSpan, 0, 1);
    const mossNoise = noise.fbm2(px * 1.65 + 11.4, py * 1.35 - 4.7, pz * 1.65 + 6.8) * 0.5 + 0.5;
    const mossDetail = noise.sample(px * 3.8 - 3.3, py * 3.4 + 7.1, pz * 3.8) * 0.5 + 0.5;
    const upFacing = smoothstep(0.34, 0.72, nyv);
    const creviceBoost = clamp((0.8 - ao) * 1.05 + seamStrength * 0.42, 0, 0.52);
    const heightEnvelope = opts.isShoreline
      ? smoothstep(0.06, 0.24, py)
      : 1 - smoothstep(0.76, 0.97, hNorm) * 0.48;
    const rawMoss =
      (upFacing * 0.92 + creviceBoost * 0.48 * smoothstep(0.08, 0.55, nyv)) *
      smoothstep(0.32, 0.66, mossNoise * 0.74 + mossDetail * 0.26) *
      heightEnvelope;
    const mossAmt = clamp(rawMoss * (opts.isShoreline ? 0.88 : style === 'yellow' ? 0.82 : 0.85), 0, 0.86);

    if (mossAmt > 0.005) {
      // Calibrated linear-space moss targets so (stoneTex * mossMult) renders authentic #4f753a–#638a46!
      const shade = 0.52 + 0.56 * effectiveAo;
      const mR = (opts.isShoreline ? 0.54 : style === 'yellow' ? 0.21 : 0.15) * shade;
      const mG = (opts.isShoreline ? 1.28 : style === 'yellow' ? 0.56 : 0.365) * shade;
      const mB = (opts.isShoreline ? 0.26 : style === 'yellow' ? 0.16 : 0.082) * shade;
      r = r * (1 - mossAmt) + mR * mossAmt;
      g = g * (1 - mossAmt) + mG * mossAmt;
      b = b * (1 - mossAmt) + mB * mossAmt;
    }

    // Shoreline wet waterline darkening (py < 0.05 -> clean transition to wet charcoal)
    // & capillary soil moisture on bottom 16% of terrestrial rockeries
    if (opts.isShoreline) {
      const wetBand = smoothstep(0.16, -0.04, py);
      if (wetBand > 0.002) {
        const wetFactor = 1 - wetBand * 0.84;
        r *= wetFactor * (1 - wetBand * 0.12);
        g *= wetFactor * (1 - wetBand * 0.06);
        b *= wetFactor * (1 + wetBand * 0.03);
      }
    } else {
      const dampZone = 0.16;
      if (hNorm < dampZone) {
        const damp = smoothstep(dampZone, 0, hNorm);
        const factor = 1 - damp * 0.28;
        r *= factor * (1 - damp * 0.08);
        g *= factor * (1 - damp * 0.03);
        b *= factor * (1 + damp * 0.03);
      }
    }

    const maxCol = opts.isShoreline ? 2.35 : 1.06;
    colorArr[o] = clamp(r, 0.04, maxCol);
    colorArr[o + 1] = clamp(g, 0.04, maxCol);
    colorArr[o + 2] = clamp(b, 0.04, maxCol);
  }

  // 7. Seam-Aware Triplanar UV Projection (+ Optional Crease-Preserving Normals for Fractured Cliffs!)
  const outPos: number[] = [];
  const outNorm: number[] = [];
  const outCol: number[] = [];
  const outUv: number[] = [];
  const outIndices = new Uint32Array(rawIndices.length);

  if (opts.creaseAngleDeg !== undefined && opts.creaseAngleDeg > 0) {
    // Crease-preserving normals: smoothly blend across gentle stone curvature (< creaseAngle),
    // cleanly split along bold fractured granite cliff ridges & recessed block seams (>= creaseAngle)!
    const cosCrease = Math.cos((opts.creaseAngleDeg * Math.PI) / 180);
    const numTris = rawIndices.length / 3;
    const faceNX = new Float32Array(numTris);
    const faceNY = new Float32Array(numTris);
    const faceNZ = new Float32Array(numTris);
    const faceWeight = new Float32Array(numTris);

    // Build incident triangle list per base vertex
    const vertTriCounts = new Uint16Array(baseVertCount);
    for (let i = 0; i < rawIndices.length; i++) {
      vertTriCounts[rawIndices[i]]++;
    }
    const vertTriOffsets = new Uint32Array(baseVertCount + 1);
    for (let v = 0; v < baseVertCount; v++) {
      vertTriOffsets[v + 1] = vertTriOffsets[v] + vertTriCounts[v];
    }
    const vertTris = new Uint32Array(rawIndices.length);
    const fillCursor = new Uint32Array(vertTriOffsets);

    for (let t = 0; t < numTris; t++) {
      const a = rawIndices[t * 3];
      const b = rawIndices[t * 3 + 1];
      const c = rawIndices[t * 3 + 2];
      vertTris[fillCursor[a]++] = t;
      vertTris[fillCursor[b]++] = t;
      vertTris[fillCursor[c]++] = t;

      const ao = a * 3;
      const bo = b * 3;
      const co = c * 3;
      const e1x = posArr[bo] - posArr[ao];
      const e1y = posArr[bo + 1] - posArr[ao + 1];
      const e1z = posArr[bo + 2] - posArr[ao + 2];
      const e2x = posArr[co] - posArr[ao];
      const e2y = posArr[co + 1] - posArr[ao + 1];
      const e2z = posArr[co + 2] - posArr[ao + 2];
      const fnx = e1y * e2z - e1z * e2y;
      const fny = e1z * e2x - e1x * e2z;
      const fnz = e1x * e2y - e1y * e2x;
      const len = Math.hypot(fnx, fny, fnz);
      if (len > 1e-8) {
        faceNX[t] = fnx / len;
        faceNY[t] = fny / len;
        faceNZ[t] = fnz / len;
        faceWeight[t] = len;
      } else {
        faceNY[t] = 1;
        faceWeight[t] = 1e-6;
      }
    }

    // Track emitted vertex buckets per (baseVert, axis) so smooth neighbors share indices
    const bucketLists: number[][] = new Array(baseVertCount * 3);

    const emitCreaseVert = (vIdx: number, tIdx: number, axis: number): number => {
      const fnx = faceNX[tIdx];
      const fny = faceNY[tIdx];
      const fnz = faceNZ[tIdx];
      const start = vertTriOffsets[vIdx];
      const end = vertTriOffsets[vIdx + 1];

      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (let k = start; k < end; k++) {
        const ot = vertTris[k];
        const dot = fnx * faceNX[ot] + fny * faceNY[ot] + fnz * faceNZ[ot];
        if (dot >= cosCrease) {
          const w = faceWeight[ot];
          sx += faceNX[ot] * w;
          sy += faceNY[ot] * w;
          sz += faceNZ[ot] * w;
        }
      }
      const nLen = Math.hypot(sx, sy, sz);
      const cnx = nLen > 1e-8 ? sx / nLen : fnx;
      const cny = nLen > 1e-8 ? sy / nLen : fny;
      const cnz = nLen > 1e-8 ? sz / nLen : fnz;

      const key = vIdx * 3 + axis;
      let list = bucketLists[key];
      if (list) {
        for (let m = 0; m < list.length; m++) {
          const existing = list[m];
          const eo = existing * 3;
          if (outNorm[eo] * cnx + outNorm[eo + 1] * cny + outNorm[eo + 2] * cnz > 0.992) {
            return existing;
          }
        }
      } else {
        list = [];
        bucketLists[key] = list;
      }

      const newIdx = outPos.length / 3;
      list.push(newIdx);
      const o = vIdx * 3;
      const vx = posArr[o];
      const vy = posArr[o + 1];
      const vz = posArr[o + 2];
      outPos.push(vx, vy, vz);
      outNorm.push(cnx, cny, cnz);
      outCol.push(colorArr[o], colorArr[o + 1], colorArr[o + 2]);
      if (axis === 1) {
        outUv.push(vx * uvScale, vz * uvScale);
      } else if (axis === 0) {
        outUv.push(vz * uvScale, vy * uvScale);
      } else {
        outUv.push(vx * uvScale, vy * uvScale);
      }
      return newIdx;
    };

    for (let t = 0; t < numTris; t++) {
      const i0 = rawIndices[t * 3];
      const i1 = rawIndices[t * 3 + 1];
      const i2 = rawIndices[t * 3 + 2];
      const anx = Math.abs(faceNX[t]);
      const any = Math.abs(faceNY[t]);
      const anz = Math.abs(faceNZ[t]);
      const axis = any >= anx && any >= anz ? 1 : anx >= anz ? 0 : 2;
      outIndices[t * 3] = emitCreaseVert(i0, t, axis);
      outIndices[t * 3 + 1] = emitCreaseVert(i1, t, axis);
      outIndices[t * 3 + 2] = emitCreaseVert(i2, t, axis);
    }
  } else {
    // 100% smooth welded vertex normals (for Taihu karst, vaulted caves, and water-worn shore boulders)
    const vertAxisMap = new Int32Array(baseVertCount * 3);
    vertAxisMap.fill(-1);

    const getOrEmitVertex = (vIdx: number, axis: number): number => {
      const key = vIdx * 3 + axis;
      const existing = vertAxisMap[key];
      if (existing >= 0) return existing;

      const newIdx = outPos.length / 3;
      vertAxisMap[key] = newIdx;

      const o = vIdx * 3;
      const vx = posArr[o];
      const vy = posArr[o + 1];
      const vz = posArr[o + 2];

      outPos.push(vx, vy, vz);
      outNorm.push(normArr[o], normArr[o + 1], normArr[o + 2]);
      outCol.push(colorArr[o], colorArr[o + 1], colorArr[o + 2]);

      if (axis === 1) {
        outUv.push(vx * uvScale, vz * uvScale);
      } else if (axis === 0) {
        outUv.push(vz * uvScale, vy * uvScale);
      } else {
        outUv.push(vx * uvScale, vy * uvScale);
      }
      return newIdx;
    };

    for (let i = 0; i < rawIndices.length; i += 3) {
      const i0 = rawIndices[i];
      const i1 = rawIndices[i + 1];
      const i2 = rawIndices[i + 2];

      const anx = Math.abs(normArr[i0 * 3] + normArr[i1 * 3] + normArr[i2 * 3]);
      const any = Math.abs(normArr[i0 * 3 + 1] + normArr[i1 * 3 + 1] + normArr[i2 * 3 + 1]);
      const anz = Math.abs(normArr[i0 * 3 + 2] + normArr[i1 * 3 + 2] + normArr[i2 * 3 + 2]);

      const axis = any >= anx && any >= anz ? 1 : anx >= anz ? 0 : 2;
      outIndices[i] = getOrEmitVertex(i0, axis);
      outIndices[i + 1] = getOrEmitVertex(i1, axis);
      outIndices[i + 2] = getOrEmitVertex(i2, axis);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(outPos), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(outNorm), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(outCol), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(outUv), 2));
  const finalVertCount = outPos.length / 3;
  geo.setIndex(
    finalVertCount <= 65535
      ? new THREE.BufferAttribute(new Uint16Array(outIndices), 1)
      : new THREE.BufferAttribute(outIndices, 1),
  );
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ============================================================================
// Conforming Winter Snow Mantle Generator (Directly Extracted from Sculpted Mesh)
// ============================================================================

function extractConformingSnowGeometry(
  sourceGeo: THREE.BufferGeometry,
  minY: number,
  normalYThresh = 0.56,
  minBrightness = 0.48,
  lift = 0.036,
): THREE.BufferGeometry {
  const posAttr = sourceGeo.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = sourceGeo.getAttribute('normal') as THREE.BufferAttribute;
  const colAttr = sourceGeo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const indexAttr = sourceGeo.getIndex();

  const vertCount = posAttr.count;
  const triCount = indexAttr ? indexAttr.count / 3 : vertCount / 3;

  // Weld duplicate triplanar/crease vertices by quantized position so snow forms smooth seamless pillows
  const weldMap = new Map<string, number>();
  const vertToWeld = new Int32Array(vertCount);
  const wPosX: number[] = [];
  const wPosY: number[] = [];
  const wPosZ: number[] = [];
  const wNormX: number[] = [];
  const wNormY: number[] = [];
  const wNormZ: number[] = [];
  const wScore: number[] = [];
  const wCounts: number[] = [];

  for (let i = 0; i < vertCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const key = `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`;
    let wid = weldMap.get(key);
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    const lum = colAttr
      ? (colAttr.getX(i) + colAttr.getY(i) + colAttr.getZ(i)) / 3
      : 0.85;
    const sc =
      y >= minY && ny >= normalYThresh - 0.1 && lum >= minBrightness
        ? smoothstep(normalYThresh - 0.1, normalYThresh + 0.24, ny) *
          smoothstep(minY, minY + 0.4, y) *
          smoothstep(minBrightness, minBrightness + 0.2, lum)
        : 0;

    if (wid === undefined) {
      wid = wPosX.length;
      weldMap.set(key, wid);
      wPosX.push(x);
      wPosY.push(y);
      wPosZ.push(z);
      wNormX.push(nx);
      wNormY.push(ny);
      wNormZ.push(nz);
      wScore.push(sc);
      wCounts.push(1);
    } else {
      wNormX[wid] += nx;
      wNormY[wid] += ny;
      wNormZ[wid] += nz;
      if (sc > wScore[wid]) wScore[wid] = sc;
      wCounts[wid]++;
    }
    vertToWeld[i] = wid;
  }

  for (let w = 0; w < wPosX.length; w++) {
    const len = Math.hypot(wNormX[w], wNormY[w], wNormZ[w]) || 1;
    wNormX[w] /= len;
    wNormY[w] /= len;
    wNormZ[w] /= len;
  }

  // Select genuinely upward-facing triangles (strict face-normal & minimum vertex check prevents steep slope spills!)
  let candTris: number[] = [];
  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    const a = vertToWeld[i0];
    const b = vertToWeld[i1];
    const c = vertToWeld[i2];
    if (a === b || b === c || c === a) continue;

    // Face normal Y check
    const e1x = wPosX[b] - wPosX[a];
    const e1y = wPosY[b] - wPosY[a];
    const e1z = wPosZ[b] - wPosZ[a];
    const e2x = wPosX[c] - wPosX[a];
    const e2y = wPosY[c] - wPosY[a];
    const e2z = wPosZ[c] - wPosZ[a];
    const fnx = e1y * e2z - e1z * e2y;
    const fny = e1z * e2x - e1x * e2z;
    const fnz = e1x * e2y - e1y * e2x;
    const fLen = Math.hypot(fnx, fny, fnz);
    if (fLen < 1e-7 || fny / fLen < normalYThresh) continue;

    const s0 = wScore[a];
    const s1 = wScore[b];
    const s2 = wScore[c];
    const minSc = Math.min(s0, s1, s2);
    const avgSc = (s0 + s1 + s2) / 3;
    if (minSc < 0.06 || avgSc < 0.28) continue;

    candTris.push(a, b, c);
  }

  // Prune isolated protruding "ear/spike" triangles iteratively until zero lone-edge ears remain
  const edgeKey = (u: number, v: number) => (u < v ? u * 1000000 + v : v * 1000000 + u);
  for (let pass = 0; pass < 24; pass++) {
    const edgeCounts = new Map<number, number>();
    for (let i = 0; i < candTris.length; i += 3) {
      const a = candTris[i];
      const b = candTris[i + 1];
      const c = candTris[i + 2];
      for (const ek of [edgeKey(a, b), edgeKey(b, c), edgeKey(c, a)]) {
        edgeCounts.set(ek, (edgeCounts.get(ek) ?? 0) + 1);
      }
    }
    const nextTris: number[] = [];
    for (let i = 0; i < candTris.length; i += 3) {
      const a = candTris[i];
      const b = candTris[i + 1];
      const c = candTris[i + 2];
      let shared = 0;
      if ((edgeCounts.get(edgeKey(a, b)) ?? 0) >= 2) shared++;
      if ((edgeCounts.get(edgeKey(b, c)) ?? 0) >= 2) shared++;
      if ((edgeCounts.get(edgeKey(c, a)) ?? 0) >= 2) shared++;
      if (shared >= 2) {
        nextTris.push(a, b, c);
      }
    }
    const changed = nextTris.length !== candTris.length;
    candTris = nextTris;
    if (!changed) break;
  }

  if (candTris.length === 0) {
    const bb = sourceGeo.boundingBox ?? new THREE.Box3();
    const cx = (bb.min.x + bb.max.x) * 0.5;
    const cz = (bb.min.z + bb.max.z) * 0.5;
    const fallback = new THREE.CylinderGeometry(0.18, 0.28, 0.05, 8);
    fallback.translate(cx, bb.max.y, cz);
    return fallback;
  }

  // Identify snow perimeter boundary vertices so edges tuck smoothly onto rock ledges (zero sharp lip!)
  const finalEdgeCounts = new Map<number, number>();
  for (let i = 0; i < candTris.length; i += 3) {
    const a = candTris[i];
    const b = candTris[i + 1];
    const c = candTris[i + 2];
    for (const ek of [edgeKey(a, b), edgeKey(b, c), edgeKey(c, a)]) {
      finalEdgeCounts.set(ek, (finalEdgeCounts.get(ek) ?? 0) + 1);
    }
  }
  const isBoundary = new Uint8Array(wPosX.length);
  for (let i = 0; i < candTris.length; i += 3) {
    const a = candTris[i];
    const b = candTris[i + 1];
    const c = candTris[i + 2];
    if ((finalEdgeCounts.get(edgeKey(a, b)) ?? 0) === 1) {
      isBoundary[a] = 1;
      isBoundary[b] = 1;
    }
    if ((finalEdgeCounts.get(edgeKey(b, c)) ?? 0) === 1) {
      isBoundary[b] = 1;
      isBoundary[c] = 1;
    }
    if ((finalEdgeCounts.get(edgeKey(c, a)) ?? 0) === 1) {
      isBoundary[c] = 1;
      isBoundary[a] = 1;
    }
  }

  const remap = new Int32Array(wPosX.length);
  remap.fill(-1);
  const sPos: number[] = [];
  const sNorm: number[] = [];
  const sUv: number[] = [];
  const sIdx: number[] = [];

  const emitVert = (w: number): number => {
    const ex = remap[w];
    if (ex >= 0) return ex;
    const ni = sPos.length / 3;
    remap[w] = ni;
    const nx = wNormX[w];
    const ny = wNormY[w];
    const nz = wNormZ[w];
    // Inset/tuck boundary perimeter gently against rock while puffing interior snow cleanly
    const boundaryScale = isBoundary[w] ? 0.16 : 0.42 + 0.58 * wScore[w];
    const thickness = lift * boundaryScale;
    sPos.push(
      wPosX[w] + nx * thickness,
      wPosY[w] + ny * thickness + (isBoundary[w] ? 0 : thickness * 0.25),
      wPosZ[w] + nz * thickness,
    );
    sNorm.push(nx, ny, nz);
    sUv.push(wPosX[w] * 0.4, wPosZ[w] * 0.4);
    return ni;
  };

  for (let i = 0; i < candTris.length; i += 3) {
    sIdx.push(emitVert(candTris[i]), emitVert(candTris[i + 1]), emitVert(candTris[i + 2]));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(sPos), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(sNorm), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(sUv), 2));
  const snowVertCount = sPos.length / 3;
  geo.setIndex(
    snowVertCount <= 65535
      ? new THREE.BufferAttribute(new Uint16Array(sIdx), 1)
      : new THREE.BufferAttribute(new Uint32Array(sIdx), 1),
  );
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ============================================================================
// Variant 1: Taihu Scholar Rock Peak (太湖石主峰 · 瘦皱漏透，如冠云峰/狮子林)
// ============================================================================

function getTaihuPeakGeometry(seedBucket: number, style: StoneStyle): THREE.BufferGeometry {
  const key = `taihu_peak_${style}_${seedBucket}`;
  const cached = rockeryGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(104729 + seedBucket * 7919);
  const noise = new Noise3D(4211 + seedBucket * 997);

  // Asymmetric S-curve lean & cloud-crest overhang parameters
  const leanX = (rand() - 0.5) * 0.34;
  const leanZ = (rand() - 0.5) * 0.24;
  const crestBiasX = (leanX >= 0 ? 1 : -1) * (0.28 + rand() * 0.18);
  const crestBiasZ = (rand() - 0.5) * 0.16;
  const wingSign = crestBiasX >= 0 ? -1 : 1;

  // 4-5 genuine 3D curved through-tunnels pierced from BOTH front-back AND oblique/side angles
  const tunnels: KarstTunnelSpec[] = [
    // 1. Lower-waist front-oblique eye (透)
    {
      cx: -crestBiasX * 0.14 + (rand() - 0.5) * 0.08,
      cy: 1.48 + (rand() - 0.5) * 0.08,
      cz: 0.02,
      dirX: Math.sin(0.1 * wingSign),
      dirZ: Math.cos(0.1 * wingSign),
      rx: 0.25,
      ry: 0.32,
      bendAmp: 0.04,
      bendFreq: 1.4,
      tiltY: 0.04 * wingSign,
    },
    // 2. Main showcase central karst window (front-back slightly angled, dramatic sky-window!)
    {
      cx: crestBiasX * 0.18 + (rand() - 0.5) * 0.08,
      cy: 2.48 + (rand() - 0.5) * 0.1,
      cz: -0.02,
      dirX: Math.sin(-0.08 * wingSign),
      dirZ: Math.cos(-0.08 * wingSign),
      rx: 0.31,
      ry: 0.38,
      bendAmp: 0.05,
      bendFreq: 1.3,
      tiltY: -0.03,
    },
    // 3. Side piercing karst arch (~85° from Z so side camera views clearly see sky through!)
    {
      cx: 0.02,
      cy: 2.02 + (rand() - 0.5) * 0.08,
      cz: (rand() - 0.5) * 0.08,
      dirX: Math.cos(0.08),
      dirZ: Math.sin(0.08) * wingSign,
      rx: 0.28,
      ry: 0.34,
      bendAmp: 0.04,
      bendFreq: 1.4,
      tiltY: 0.04,
    },
    // 4. High cloud-crest eyelet (漏透云冠 — visible open sky window in upper crest!)
    {
      cx: crestBiasX * 0.62,
      cy: 3.44 + (rand() - 0.5) * 0.08,
      cz: crestBiasZ * 0.25,
      dirX: Math.sin(0.1 * wingSign),
      dirZ: Math.cos(0.1 * wingSign),
      rx: 0.26,
      ry: 0.29,
      bendAmp: 0.03,
      bendFreq: 1.7,
      tiltY: -0.03,
    },
    // 5. High side-oblique eyelet piercing upper cloud neck (clearly visible from side/3-4 angles!)
    {
      cx: wingSign * 0.1,
      cy: 3.12 + (rand() - 0.5) * 0.08,
      cz: 0.04,
      dirX: Math.cos(-0.14),
      dirZ: Math.sin(-0.14) * wingSign,
      rx: 0.24,
      ry: 0.28,
      bendAmp: 0.03,
      bendFreq: 1.6,
      tiltY: 0.03,
    },
  ];

  // Carved exterior karst pockmarks ("涡洞 / 漏") catching crisp high-contrast shadow
  const pockets: Array<[number, number, number, number, number, number]> = [
    [-crestBiasX * 0.45, 2.86, 0.48, 0.24, 0.26, 0.22],
    [crestBiasX * 0.52, 2.02, -0.44, 0.22, 0.28, 0.22],
    [wingSign * 0.62, 2.62, 0.34, 0.24, 0.24, 0.22],
    [crestBiasX * 0.92, 3.74, 0.46, 0.26, 0.24, 0.22],
    [-crestBiasX * 0.18, 1.06, 0.38, 0.22, 0.22, 0.2],
  ];

  const evalBase = (x: number, y: number, z: number): number => {
    // 1. Slender pinched-waist structural spine (seated at y=0.45 on Xumi pedestal)
    let d = sdTaperedCapsule(
      x,
      y,
      z,
      0,
      0.56,
      0,
      leanX * 0.45,
      1.85,
      leanZ * 0.4,
      0.46,
      0.36,
    );

    // 2. Sculpted basal gripping spurs anchored firmly onto pedestal top
    const spurL = sdEllipsoid(x, y, z, -0.34, 0.76, 0.15, 0.34, 0.38, 0.3);
    const spurR = sdEllipsoid(x, y, z, 0.33, 0.7, -0.14, 0.32, 0.34, 0.28);
    d = smin(d, spurL, 0.2);
    d = smin(d, spurR, 0.2);

    // 3. Flaring mid-body twin karst ribs (gives 3D bulk around tunnels from all 360° viewpoints)
    const midSpine = sdTaperedCapsule(
      x,
      y,
      z,
      leanX * 0.4,
      1.68,
      leanZ * 0.35,
      crestBiasX * 0.68,
      3.18,
      crestBiasZ * 0.5,
      0.54,
      0.72,
    );
    const midWing = sdEllipsoid(
      x,
      y,
      z,
      wingSign * 0.5,
      2.34,
      -leanZ * 0.4 + 0.12,
      0.52,
      0.74,
      0.46,
    );
    const crossRib = sdEllipsoid(
      x,
      y,
      z,
      -wingSign * 0.2,
      2.05,
      0.34,
      0.42,
      0.66,
      0.38,
    );
    d = smin(d, midSpine, 0.32);
    d = smin(d, midWing, 0.32);
    d = smin(d, crossRib, 0.32);

    // 4. Dramatic overhanging craggy cloud crest (上大下小)
    const cloudMain = sdEllipsoid(
      x,
      y,
      z,
      crestBiasX * 1.12,
      3.54,
      crestBiasZ * 0.65,
      0.86,
      0.65,
      0.6,
    );
    const cloudPeak = sdTaperedCapsule(
      x,
      y,
      z,
      crestBiasX * 0.92,
      3.44,
      crestBiasZ * 0.5,
      crestBiasX * 1.32,
      4.26,
      crestBiasZ * 0.3,
      0.48,
      0.22,
    );
    const cloudCounter = sdEllipsoid(
      x,
      y,
      z,
      wingSign * 0.52,
      3.36,
      -0.14,
      0.5,
      0.45,
      0.44,
    );
    d = smin(d, cloudMain, 0.34);
    d = smin(d, cloudPeak, 0.28);
    d = smin(d, cloudCounter, 0.32);

    // 5. Gently flatten underside at pedestal seating plane (y = 0.44)
    d = smax(d, 0.44 - y, 0.08);

    // 6. Carve 5 curved 3D karst through-tunnels with crisp water-worn lips
    for (let i = 0; i < tunnels.length; i++) {
      const td = sdCurvedTunnel(x, y, z, tunnels[i]);
      d = smax(d, -td, 0.11);
    }

    // 7. Carve sculpted exterior karst pockmarks (涡洞)
    for (let i = 0; i < pockets.length; i++) {
      const p = pockets[i];
      const pd = sdEllipsoid(x, y, z, p[0], p[1], p[2], p[3], p[4], p[5]);
      d = smax(d, -pd, 0.08);
    }

    return d;
  };

  const evalFull = (x: number, y: number, z: number, coarseVal?: number): number => {
    const base = coarseVal !== undefined ? coarseVal : evalBase(x, y, z);

    // Craggier domain-warped 3D ridged karst erosion waves ("皱") & micro-cavities
    const wx = x + noise.fbm2(x * 1.15, y * 0.92, z * 1.15) * 0.24;
    const wy = y + noise.fbm2(x * 1.15 + 19.3, y * 0.92 - 7.1, z * 1.15 + 4.2) * 0.2;
    const wz = z + noise.fbm2(x * 1.15 - 8.7, y * 0.92 + 14.2, z * 1.15 - 11.5) * 0.24;

    const ridged = noise.ridged2(wx * 1.65, wy * 1.3, wz * 1.65); // [0, 1]
    const dimple = noise.fbm3(wx * 2.45, wy * 2.1, wz * 2.45); // [-1, 1]
    const pockRaw = noise.sample(wx * 3.2 - 5.1, wy * 2.9 + 7.3, wz * 3.2 + 2.4);
    const microCav = smoothstep(0.32, 0.78, pockRaw) * 0.1;
    // Crisp vertical rainwater karst fluting
    const flute = Math.sin(wx * 4.2 + wz * 3.1 + dimple * 1.8) * 0.042;

    // Fade displacement near flat pedestal base so seating remains flush
    const baseMask = smoothstep(0.45, 0.72, y);
    const disp = ((0.52 - ridged) * 0.25 + dimple * 0.12 + microCav + flute) * baseMask;
    return base + disp;
  };

  const geo = extractSurfaceNets(
    { evalFull, evalCoarse: evalBase, narrowMargin: 0.3 },
    {
      bounds: { minX: -1.52, maxX: 1.52, minY: 0.3, maxY: 4.68, minZ: -1.2, maxZ: 1.2 },
      nx: 16,
      ny: 21,
      nz: 16,
      smoothPasses: 2,
      lambda: 0.38,
      mu: -0.4,
      uvScale: 0.26,
      style,
      noise,
      baseY: 0.44,
      topY: 4.42,
      aoRadiusScale: 1.0,
    },
  );

  markShared(geo);
  rockeryGeoCache.set(key, geo);
  return geo;
}

// ============================================================================
// Variant 1B: Dedicated Ultra-Slender Sculptural Hero Spire (冠云峰 / 瑞云峰 / 庆云峰)
// Height ~4.9m, pinched slender waist ~0.95m, overhanging cloud crest ~1.65m (2.8:1 aspect!),
// with 6 crisp sky-piercing karst apertures including the iconic upper-right oval window.
// ============================================================================

function getGuanyunSpireGeometry(
  seedBucket: number,
  style: StoneStyle,
  isCanonicalGuanyun: boolean,
): THREE.BufferGeometry {
  const variantTag = isCanonicalGuanyun ? 'canonical' : `s${seedBucket}`;
  const key = `guanyun_spire_${style}_${variantTag}`;
  const cached = rockeryGeoCache.get(key);
  if (cached) return cached;

  const effSeed = isCanonicalGuanyun ? 2 : seedBucket;
  const rand = mulberry32(167843 + effSeed * 8623);
  const noise = new Noise3D(5717 + effSeed * 1109);

  // Canonical 冠云峰 leans gently right with iconic upper-right oval aperture; other peaks vary naturally
  const sideSign = isCanonicalGuanyun ? 1 : seedBucket % 2 === 0 ? 1 : -1;
  const swayAmp = isCanonicalGuanyun ? 0.14 : 0.12 + rand() * 0.08;
  const depthTilt = isCanonicalGuanyun ? 0.05 : (rand() - 0.5) * 0.12;

  // 6 crisp sky-piercing karst windows (透 / 漏) from BOTH front-back AND cross-side angles
  const tunnels: KarstTunnelSpec[] = [
    // 1. ICONIC UPPER-RIGHT OVAL SKY APERTURE (冠云峰 signature cloud-head oval window!)
    {
      cx: sideSign * 0.27,
      cy: 4.34,
      cz: 0.0,
      dirX: Math.sin(0.11 * sideSign),
      dirZ: Math.cos(0.11 * sideSign),
      rx: 0.21,
      ry: 0.31,
      bendAmp: 0.03,
      bendFreq: 1.6,
      tiltY: -0.02,
    },
    // 2. Upper-left overhanging wing sky eyelet (delicate lacy cloud perforation)
    {
      cx: -sideSign * 0.29,
      cy: 3.68,
      cz: 0.02,
      dirX: Math.sin(-0.12 * sideSign),
      dirZ: Math.cos(-0.12 * sideSign),
      rx: 0.21,
      ry: 0.25,
      bendAmp: 0.025,
      bendFreq: 1.7,
      tiltY: 0.03,
    },
    // 3. Upper cross-side karst aperture (visible from 3/4 and lateral sightlines)
    {
      cx: sideSign * 0.05,
      cy: 3.96,
      cz: 0.02,
      dirX: Math.cos(0.12),
      dirZ: Math.sin(0.12) * sideSign,
      rx: 0.19,
      ry: 0.25,
      bendAmp: 0.03,
      bendFreq: 1.5,
      tiltY: -0.03,
    },
    // 4. Mid-body showcase front-oblique sky window
    {
      cx: sideSign * 0.09,
      cy: 2.86,
      cz: -0.02,
      dirX: Math.sin(-0.08 * sideSign),
      dirZ: Math.cos(-0.08 * sideSign),
      rx: 0.21,
      ry: 0.28,
      bendAmp: 0.04,
      bendFreq: 1.4,
      tiltY: 0.03,
    },
    // 5. Mid-lower cross-side eyelet piercing the slender trunk
    {
      cx: 0.0,
      cy: 2.38,
      cz: 0.0,
      dirX: Math.cos(-0.14),
      dirZ: Math.sin(-0.14) * sideSign,
      rx: 0.18,
      ry: 0.23,
      bendAmp: 0.03,
      bendFreq: 1.5,
      tiltY: 0.02,
    },
    // 6. Slender lower-waist piercing eye (透腰小孔)
    {
      cx: -sideSign * 0.04,
      cy: 1.82,
      cz: 0.02,
      dirX: Math.sin(0.08 * sideSign),
      dirZ: Math.cos(0.08 * sideSign),
      rx: 0.19,
      ry: 0.25,
      bendAmp: 0.02,
      bendFreq: 1.8,
      tiltY: -0.02,
    },
  ];

  // Sculpted blind karst pockets ("涡洞") carved on front/back/side ribs for crisp photographic shading
  const pockets: Array<[number, number, number, number, number, number]> = [
    [-sideSign * 0.24, 3.24, 0.36, 0.18, 0.22, 0.18],
    [sideSign * 0.48, 3.62, -0.34, 0.2, 0.22, 0.18],
    [sideSign * 0.34, 2.48, 0.34, 0.17, 0.2, 0.16],
    [-sideSign * 0.28, 2.26, -0.32, 0.17, 0.22, 0.16],
    [-sideSign * 0.26, 4.46, 0.34, 0.19, 0.22, 0.17],
    [sideSign * 0.24, 1.32, 0.3, 0.16, 0.18, 0.16],
  ];

  const evalBase = (x: number, y: number, z: number): number => {
    // 1. Compact gripping foot anchored onto refined octagonal plinth (y = 0.44..1.15)
    let d = sdTaperedCapsule(
      x,
      y,
      z,
      0,
      0.48,
      0,
      -sideSign * swayAmp * 0.65,
      1.35,
      depthTilt * 0.4,
      0.4,
      0.3,
    );
    const rootL = sdEllipsoid(x, y, z, -sideSign * 0.26, 0.66, 0.1, 0.25, 0.32, 0.22);
    const rootR = sdEllipsoid(x, y, z, sideSign * 0.24, 0.62, -0.09, 0.23, 0.28, 0.21);
    d = smin(d, rootL, 0.16);
    d = smin(d, rootR, 0.16);

    // 2. Ultra-slender pinched lower-to-mid waist (瘦腰 ~0.95m wide, subtle S-curve rhythm!)
    const lowerWaist = sdTaperedCapsule(
      x,
      y,
      z,
      -sideSign * swayAmp * 0.58,
      1.26,
      depthTilt * 0.32,
      sideSign * swayAmp * 0.18,
      2.48,
      -depthTilt * 0.22,
      0.34,
      0.4,
    );
    // Crisp narrow vertical karst ribs bracketing the waist eyelet so stone struts remain continuous
    const waistRibL = sdEllipsoid(x, y, z, -sideSign * 0.29, 1.84, 0.03, 0.18, 0.52, 0.23);
    const waistRibR = sdEllipsoid(x, y, z, sideSign * 0.26, 1.94, -0.04, 0.19, 0.54, 0.23);
    d = smin(d, lowerWaist, 0.18);
    d = smin(d, waistRibL, 0.14);
    d = smin(d, waistRibR, 0.14);

    // 3. Flaring mid-upper lacy trunk (~1.22–1.35m wide)
    const midTrunk = sdTaperedCapsule(
      x,
      y,
      z,
      sideSign * swayAmp * 0.15,
      2.34,
      -depthTilt * 0.2,
      sideSign * 0.15,
      3.58,
      depthTilt * 0.28,
      0.43,
      0.54,
    );
    const midFlankL = sdEllipsoid(x, y, z, -sideSign * 0.35, 2.98, 0.05, 0.27, 0.6, 0.31);
    const midFlankR = sdEllipsoid(x, y, z, sideSign * 0.4, 3.16, -0.04, 0.29, 0.56, 0.31);
    d = smin(d, midTrunk, 0.24);
    d = smin(d, midFlankL, 0.2);
    d = smin(d, midFlankR, 0.2);

    // 4. Dramatic overhanging upper cloud head (~1.65m wide, 上大下小 · 冠云峰 crown!)
    // Left counter-wing overhang
    const cloudWingL = sdEllipsoid(x, y, z, -sideSign * 0.38, 3.84, 0.04, 0.41, 0.5, 0.35);
    // Main sculptural right-sweeping cloud body framing the iconic upper-right oval aperture
    const cloudCore = sdEllipsoid(x, y, z, sideSign * 0.14, 4.18, 0.0, 0.64, 0.76, 0.45);
    // Right outer arch rim curving smoothly up around the iconic upper-right oval aperture!
    const cloudOuterArch = sdTaperedCapsule(
      x,
      y,
      z,
      sideSign * 0.61,
      3.72,
      0.02,
      sideSign * 0.54,
      4.78,
      -0.02,
      0.26,
      0.22,
    );
    // Sculpted upper crown crest bridging over the oval window up to y ≈ 5.34m!
    const cloudCrownBridge = sdEllipsoid(x, y, z, sideSign * 0.2, 4.92, -0.02, 0.48, 0.41, 0.34);
    const cloudSummit = sdTaperedCapsule(
      x,
      y,
      z,
      sideSign * 0.06,
      4.68,
      -0.03,
      sideSign * 0.17,
      5.26,
      0.02,
      0.3,
      0.15,
    );
    const cloudTipSub = sdEllipsoid(x, y, z, -sideSign * 0.2, 4.56, 0.04, 0.28, 0.36, 0.28);

    d = smin(d, cloudWingL, 0.22);
    d = smin(d, cloudCore, 0.26);
    d = smin(d, cloudOuterArch, 0.2);
    d = smin(d, cloudCrownBridge, 0.22);
    d = smin(d, cloudSummit, 0.2);
    d = smin(d, cloudTipSub, 0.2);

    // 5. Clean flush seating plane on octagonal plinth (y = 0.44)
    d = smax(d, 0.44 - y, 0.07);

    // 6. Carve all 6 crisp sky-piercing karst windows (透 / 漏)
    for (let i = 0; i < tunnels.length; i++) {
      const td = sdCurvedTunnel(x, y, z, tunnels[i]);
      d = smax(d, -td, 0.085);
    }

    // 7. Carve sculpted exterior karst pockmarks (涡洞)
    for (let i = 0; i < pockets.length; i++) {
      const p = pockets[i];
      const pd = sdEllipsoid(x, y, z, p[0], p[1], p[2], p[3], p[4], p[5]);
      d = smax(d, -pd, 0.07);
    }

    return d;
  };

  const evalFull = (x: number, y: number, z: number, coarseVal?: number): number => {
    const base = coarseVal !== undefined ? coarseVal : evalBase(x, y, z);

    // Rich domain-warped Taihu karst erosion ("皱") + vertical rainwater fluting
    const wx = x + noise.fbm2(x * 1.25, y * 0.95, z * 1.25) * 0.18;
    const wy = y + noise.fbm2(x * 1.25 + 17.4, y * 0.95 - 8.2, z * 1.25 + 5.6) * 0.16;
    const wz = z + noise.fbm2(x * 1.25 - 9.3, y * 0.95 + 13.5, z * 1.25 - 10.4) * 0.18;

    const ridged = noise.ridged2(wx * 1.75, wy * 1.35, wz * 1.75);
    const dimple = noise.fbm3(wx * 2.55, wy * 2.2, wz * 2.55);
    const pockRaw = noise.sample(wx * 3.3 - 4.7, wy * 2.8 + 6.9, wz * 3.3 + 1.8);
    const microCav = smoothstep(0.35, 0.8, pockRaw) * 0.075;
    const flute = Math.sin(wx * 4.6 + wz * 3.4 + dimple * 1.7) * 0.03;

    const baseMask = smoothstep(0.45, 0.72, y);
    const disp = ((0.52 - ridged) * 0.18 + dimple * 0.09 + microCav + flute) * baseMask;
    return base + disp;
  };

  const geo = extractSurfaceNets(
    { evalFull, evalCoarse: evalBase, narrowMargin: 0.23 },
    {
      bounds: { minX: -1.24, maxX: 1.24, minY: 0.32, maxY: 5.52, minZ: -0.96, maxZ: 0.96 },
      nx: 16,
      ny: 24,
      nz: 15,
      smoothPasses: 2,
      lambda: 0.36,
      mu: -0.38,
      uvScale: 0.28,
      style,
      noise,
      baseY: 0.44,
      topY: 5.34,
      aoRadiusScale: 1.02,
    },
  );

  markShared(geo);
  rockeryGeoCache.set(key, geo);
  return geo;
}

// ============================================================================
// Variant 2: Yellow Stone Fractured Cliff Crags (黄石假山 · 斧劈皴，如环秀山庄/耦园)
// ============================================================================

function getYellowHillGeometry(seedBucket: number): THREE.BufferGeometry {
  const key = `yellow_hill_${seedBucket}`;
  const cached = rockeryGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(238913 + seedBucket * 6151);
  const noise = new Noise3D(8831 + seedBucket * 1237);

  // Cohesive Suzhou "斧劈皴" interlocking granite crag architecture (10 tilted angular slabs)
  // Varied geological dip angles around a primary cliff strike, zero regular horizontal stripes!
  const strikeSign = seedBucket % 2 === 0 ? 1 : -1;
  const baseDip = strikeSign * (0.18 + rand() * 0.08);
  const yawVar = (rand() - 0.5) * 0.22;

  interface CleavedCragSpec {
    cx: number;
    cy: number;
    cz: number;
    hx: number;
    hy: number;
    hz: number;
    rad: number;
    cosY: number;
    sinY: number;
    cosZ: number;
    sinZ: number;
    cutNx: number;
    cutNy: number;
    cutNz: number;
    cutOff: number;
    cut2Nx: number;
    cut2Ny: number;
    cut2Nz: number;
    cut2Off: number;
  }

  const makeCrag = (
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    rad: number,
    ry: number,
    rz: number,
    cut1?: [number, number, number, number],
    cut2?: [number, number, number, number],
  ): CleavedCragSpec => {
    const normCut = (c?: [number, number, number, number]): [number, number, number, number] => {
      if (!c) return [0, 0, 0, 1e6];
      const l = Math.hypot(c[0], c[1], c[2]) || 1;
      return [c[0] / l, c[1] / l, c[2] / l, c[3]];
    };
    const c1 = normCut(cut1);
    const c2 = normCut(cut2);
    return {
      cx,
      cy,
      cz,
      hx,
      hy,
      hz,
      rad,
      cosY: Math.cos(ry + yawVar),
      sinY: Math.sin(ry + yawVar),
      cosZ: Math.cos(rz + baseDip * 0.65),
      sinZ: Math.sin(rz + baseDip * 0.65),
      cutNx: c1[0],
      cutNy: c1[1],
      cutNz: c1[2],
      cutOff: c1[3],
      cut2Nx: c2[0],
      cut2Ny: c2[1],
      cut2Nz: c2[2],
      cut2Off: c2[3],
    };
  };

  // 12 interlocking sharp-beveled granite cliff monoliths (主峰危崖 + 双层悬崖挑石 + 阶梯断岩 + 拉底山脚)
  // Designed for deep real geometric overhangs & stepped natural bedrock ledges ("斧劈皴")!
  const crags: CleavedCragSpec[] = [
    // 1. Tall dramatic western-central Master Cliff Monolith (主峰危崖 — diagonally cleaved jagged peak!)
    makeCrag(
      -0.72,
      2.28,
      -0.32,
      0.86,
      2.08,
      0.76,
      0.045,
      -0.18,
      0.16,
      [0.64, 0.76, 0.14, 1.4], // sharp diagonal Song-painting crag summit ridge
      [-0.56, 0.64, 0.52, 1.32], // bevelled front-left axe-cut flank
    ),
    // 2. Stepped summit capstone interlocking with Master Cliff (收顶危石)
    makeCrag(
      -0.14,
      3.34,
      -0.42,
      0.66,
      1.02,
      0.58,
      0.042,
      0.24,
      -0.12,
      [-0.7, 0.7, 0.12, 0.66], // opposite angled peak facet creates crisp asymmetric crag saddle
      [0.36, 0.66, 0.65, 0.68],
    ),
    // 3. Bold cantilevered upper-left cliff overhang shelf (高悬挑石 — deep physical shadow beneath!)
    makeCrag(
      -1.36,
      2.22,
      0.34,
      0.84,
      0.52,
      0.74,
      0.042,
      0.32,
      -0.12,
      [-0.42, 0.88, 0.24, 0.48], // flat-tilted natural mossy cliff terrace on top
      [0.18, -0.84, 0.52, 0.42], // sharp undercut cliff overhang casting real shadow
    ),
    // 4. Stepped mid-left bedrock terrace shelf tucked beneath the overhang
    makeCrag(
      -1.18,
      1.18,
      -0.06,
      0.76,
      0.68,
      0.64,
      0.048,
      -0.2,
      0.1,
      [-0.3, 0.92, 0.22, 0.62],
    ),
    // 5. Eastern stepped cliff bastion (次峰叠嶂, framing right wall of the front mountain gorge)
    makeCrag(
      1.32,
      1.48,
      -0.08,
      0.88,
      1.36,
      0.74,
      0.046,
      0.28,
      -0.18,
      [0.58, 0.8, 0.12, 1.04],
      [-0.3, 0.5, 0.8, 0.88],
    ),
    // 6. Eastern cantilevered cliff brow (东崖挑檐 — bold asymmetric stepped ledge!)
    makeCrag(
      1.08,
      2.62,
      -0.22,
      0.74,
      0.58,
      0.66,
      0.042,
      -0.24,
      0.14,
      [0.72, 0.68, -0.1, 0.54],
      [-0.22, -0.8, 0.56, 0.46], // crisp undercut beneath eastern upper crag
    ),
    // 7. Rear-center granite spine linking both peaks behind the stair gorge
    makeCrag(
      0.32,
      1.96,
      -0.88,
      1.12,
      1.54,
      0.64,
      0.052,
      0.08,
      0.08,
      [0.42, 0.88, -0.22, 1.24],
    ),
    // 8. Grounded front-left angular foothill boulder framing the lower steps (拉底前左)
    makeCrag(
      -1.56,
      0.62,
      0.78,
      0.84,
      0.74,
      0.66,
      0.048,
      0.42,
      0.12,
      [-0.55, 0.82, 0.16, 0.64],
    ),
    // 9. Grounded front-right angular foothill slab framing the right side of the gorge (拉底前右)
    makeCrag(
      1.5,
      0.56,
      0.76,
      0.8,
      0.66,
      0.62,
      0.048,
      -0.36,
      -0.14,
      [0.52, 0.82, 0.22, 0.6],
    ),
    // 10. Broad keyed base plinth slab tying western & central roots into the earth
    makeCrag(
      -0.52,
      0.5,
      0.06,
      1.2,
      0.64,
      0.98,
      0.052,
      -0.1,
      0.05,
      [0.3, 0.92, 0.25, 0.64],
    ),
    // 11. Rear flanking granite bastion for rich 360-degree silhouette
    makeCrag(
      -1.22,
      1.1,
      -0.96,
      0.88,
      1.04,
      0.62,
      0.05,
      -0.32,
      -0.12,
      [-0.6, 0.78, -0.18, 0.86],
    ),
    // 12. Far-right stepped bedrock terrace anchoring eastern flank
    makeCrag(
      1.86,
      0.96,
      -0.58,
      0.62,
      0.88,
      0.56,
      0.048,
      0.38,
      -0.16,
      [0.64, 0.74, -0.18, 0.72],
    ),
  ];

  // Track closest (d1) and second-closest (d2) crag SDFs to accent ONLY real 3D monolith bedrock joints
  const evalCragUnionAndSeam = (x: number, y: number, z: number): [number, number] => {
    let d1 = 1e6;
    let d2 = 1e6;
    let dSmooth = 1e6;

    for (let i = 0; i < crags.length; i++) {
      const c = crags[i];
      const bd = sdCleavedSlab(
        x,
        y,
        z,
        c.cx,
        c.cy,
        c.cz,
        c.hx,
        c.hy,
        c.hz,
        c.rad,
        c.cosY,
        c.sinY,
        c.cosZ,
        c.sinZ,
        c.cutNx,
        c.cutNy,
        c.cutNz,
        c.cutOff,
        c.cut2Nx,
        c.cut2Ny,
        c.cut2Nz,
        c.cut2Off,
      );
      if (bd < d1) {
        d2 = d1;
        d1 = bd;
      } else if (bd < d2) {
        d2 = bd;
      }
      // Crisp angular union (k=0.05) keeps stepped overhangs & bedrock ledges bold while watertight
      dSmooth = i === 0 ? bd : smin(dSmooth, bd, 0.05);
    }

    // Carve an angular recessed mountain gorge along the front steps (-0.20, 0.24, 1.72 -> 0.44, 1.82, 0.36)
    const gorgeD = sdTaperedCapsule(
      x,
      y,
      z,
      -0.2,
      0.24,
      1.74,
      0.44,
      1.84,
      0.36,
      0.54,
      0.36,
    );
    dSmooth = smax(dSmooth, -gorgeD, 0.08);

    // Deep recessed geometric shadow pocket beneath western cantilevered cliff overhang (真实悬崖阴影凹槽)
    const overhangHollow = sdEllipsoid(x, y, z, -1.28, 1.48, 0.66, 0.58, 0.36, 0.46);
    dSmooth = smax(dSmooth, -overhangHollow, 0.08);

    // Recessed bedrock cleft between western master peak and eastern bastion
    const upperCleft = sdTaperedCapsule(x, y, z, 0.34, 1.95, 0.38, 0.56, 3.15, -0.18, 0.24, 0.28);
    dSmooth = smax(dSmooth, -upperCleft, 0.07);

    // Deep grounded bedrock root skirt beneath the entire yellow-stone massif (zero hovering foothill edges!)
    const baseFootL = sdEllipsoid(x, y, z, -0.95, -0.04, 0.18, 1.48, 0.56, 1.24);
    const baseFootR = sdEllipsoid(x, y, z, 1.18, -0.04, 0.08, 1.32, 0.54, 1.18);
    const baseFootRear = sdEllipsoid(x, y, z, 0.08, -0.04, -0.78, 1.65, 0.52, 0.88);
    dSmooth = smin(dSmooth, baseFootL, 0.12);
    dSmooth = smin(dSmooth, baseFootR, 0.12);
    dSmooth = smin(dSmooth, baseFootRear, 0.12);

    // Ground the root firmly below terrain (y = -0.26)
    dSmooth = smax(dSmooth, -0.26 - y, 0.06);

    const seamDist = Math.max(0, d2 - d1);
    const seamStrength = Math.exp(-seamDist * 8.5);
    return [dSmooth, seamStrength];
  };

  let lastCragX = NaN;
  let lastCragY = NaN;
  let lastCragZ = NaN;
  let lastCragD = 0;
  let lastCragSeam = 0;

  const evalCoarse = (x: number, y: number, z: number): number => {
    const [d, seam] = evalCragUnionAndSeam(x, y, z);
    lastCragX = x;
    lastCragY = y;
    lastCragZ = z;
    lastCragD = d;
    lastCragSeam = seam;
    return d;
  };

  const evalSeam = (x: number, y: number, z: number): number => {
    const [, seam] = evalCragUnionAndSeam(x, y, z);
    // Keep seams strictly grounded in real 3D interlocking monolith joints (no synthetic painted grid!)
    return clamp(seam * 0.85, 0, 1);
  };

  const evalFull = (x: number, y: number, z: number): number => {
    let base: number;
    let seam: number;
    if (x === lastCragX && y === lastCragY && z === lastCragZ) {
      base = lastCragD;
      seam = lastCragSeam;
    } else {
      [base, seam] = evalCragUnionAndSeam(x, y, z);
    }

    // Subtle physical recess where real stepped granite cliff blocks interlock
    const surfMask = smoothstep(-0.2, -0.02, base);
    const jointGroove = seam * 0.036 * surfMask;

    // Coarse irregular multi-directional craggy rock fracture relief ("斧劈皴" natural bedrock facets)
    const wx = x * 0.92 + z * 0.24;
    const wy = y * 0.78 - x * 0.22;
    const wz = z * 0.92 - y * 0.16;

    const frac1 = Math.abs(noise.sample(wx * 1.1 + 2.7, wy * 0.9 - 1.4, wz * 1.1 + 4.1));
    const frac2 = Math.abs(noise.sample(wx * 2.05 - 6.3, wy * 1.7 + 3.8, wz * 2.05 - 5.2));
    const chiseled = noise.fbm2(wx * 1.6, wy * 1.4, wz * 1.6);
    // Subtle natural irregular stepped rock bedding ledges (warped heavily so never uniform stripes)
    const strataStep = noise.sample(wx * 0.85, wy * 2.15 + chiseled * 0.9, wz * 0.85) * 0.05;

    const groundFade = smoothstep(-0.24, 0.16, y);
    const disp =
      (jointGroove + (frac1 - 0.48) * 0.17 + (frac2 - 0.46) * 0.075 + chiseled * 0.065 + strataStep) *
      groundFade;
    return base + disp;
  };

  const geo = extractSurfaceNets(
    { evalFull, evalCoarse, evalSeam, narrowMargin: 0.22 },
    {
      bounds: { minX: -2.65, maxX: 2.65, minY: -0.38, maxY: 4.62, minZ: -1.85, maxZ: 1.85 },
      nx: 17,
      ny: 16,
      nz: 15,
      smoothPasses: 1, // Very light micro-pass keeps cleaved cliff faces & angular crag edges crisp!
      lambda: 0.14,
      mu: -0.15,
      uvScale: 0.22,
      style: 'yellow',
      noise,
      baseY: -0.26,
      topY: 4.42,
      aoRadiusScale: 1.05,
      creaseAngleDeg: 34, // Smooth weathered rock faces + razor-crisp chiseled bedrock ledges!
    },
  );

  markShared(geo);
  rockeryGeoCache.set(key, geo);
  return geo;
}

// ============================================================================
// Variant 3: Vaulted Limestone Grotto Cave (假山洞壑 · 狮子林迷宫洞穴)
// ============================================================================

function getCaveGeometry(seedBucket: number, style: StoneStyle): THREE.BufferGeometry {
  const key = `cave_${style}_${seedBucket}`;
  const cached = rockeryGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(319421 + seedBucket * 5113);
  const noise = new Noise3D(12907 + seedBucket * 811);

  const cragSide = seedBucket % 2 === 0 ? -1 : 1;
  const tunnelBend = (rand() - 0.5) * 0.24;

  // 3 Side peering karst apertures (漏窗洞) piercing cave flanks & upper brow
  const sideApertures: KarstTunnelSpec[] = [
    // Left flank peering window connecting exterior -> grotto interior
    {
      cx: -1.48,
      cy: 1.46 + (rand() - 0.5) * 0.1,
      cz: 0.1,
      dirX: Math.cos(0.16),
      dirZ: Math.sin(0.16),
      rx: 0.32,
      ry: 0.4,
      bendAmp: 0.04,
      bendFreq: 1.4,
      tiltY: 0.04,
      halfLen: 1.35,
    },
    // Right flank peering window connecting exterior -> grotto interior
    {
      cx: 1.46,
      cy: 1.56 + (rand() - 0.5) * 0.1,
      cz: -0.1,
      dirX: Math.cos(-0.16),
      dirZ: Math.sin(-0.16),
      rx: 0.3,
      ry: 0.38,
      bendAmp: 0.04,
      bendFreq: 1.5,
      tiltY: -0.04,
      halfLen: 1.35,
    },
    // Upper crag oculus / sky-peering window above the cave arch
    {
      cx: cragSide * 0.44,
      cy: 3.04 + (rand() - 0.5) * 0.08,
      cz: 0.06,
      dirX: Math.sin(0.12 * cragSide),
      dirZ: Math.cos(0.12 * cragSide),
      rx: 0.26,
      ry: 0.3,
      bendAmp: 0.04,
      bendFreq: 1.6,
      tiltY: 0.03,
    },
  ];

  // Vaulted archway tunnel SDF passing organically through along Z
  const evalMainArchTunnel = (x: number, y: number, z: number): number => {
    const cx = Math.sin(z * 0.72) * tunnelBend;
    const dx = x - cx;
    // Flat floor at y = 0.06, vaulted pointed-elliptical ceiling rising to y = 2.18
    const halfW = 0.84 - Math.max(0, y - 0.9) * 0.24;
    const floorD = 0.06 - y;
    const archDy = (y - 1.18) / 1.06;
    const archDx = dx / Math.max(0.32, halfW);
    const archEllipse = (Math.hypot(archDx, archDy) - 1.0) * 0.86;
    // Lower rectangular passage blended smoothly with upper vault
    const lowerBoxX = Math.abs(dx) - 0.82;
    const lowerBoxY = Math.max(floorD, y - 1.55);
    const lowerTunnel = Math.max(lowerBoxX, lowerBoxY);
    return Math.max(floorD, smin(lowerTunnel, archEllipse, 0.24));
  };

  // Sculpted front/flank karst pockmark hollows ("涡洞 / 漏孔") for authentic 狮子林 & 环秀山庄 pitted karst texture!
  const karstPockets: Array<[number, number, number, number, number, number]> = [
    [-1.48, 2.02, 0.98, 0.34, 0.36, 0.34],
    [1.46, 1.94, 0.96, 0.32, 0.38, 0.34],
    [-1.12, 0.94, 1.06, 0.3, 0.32, 0.3],
    [1.18, 0.88, 1.04, 0.32, 0.3, 0.3],
    [cragSide * 0.18, 2.58, 1.16, 0.34, 0.28, 0.32],
    [-cragSide * 0.66, 2.86, 0.72, 0.28, 0.3, 0.28],
    [cragSide * 1.28, 2.48, -0.82, 0.32, 0.34, 0.32],
  ];

  const evalBase = (x: number, y: number, z: number): number => {
    // 1. Massive organic left & right karst haunches with wide deeply-grounded root skirts
    //    (anchored solidly below y = -0.24 so neither arch leg nor outer spur EVER floats above paving!)
    let d = sdEllipsoid(x, y, z, -1.44, 1.32, 0.04, 0.96, 1.56, 1.24);
    const rightHaunch = sdEllipsoid(x, y, z, 1.46, 1.28, -0.04, 0.94, 1.54, 1.22);
    const leftSpur = sdEllipsoid(x, y, z, -1.96, 0.64, 0.56, 0.66, 0.86, 0.62);
    const rightSpur = sdEllipsoid(x, y, z, 1.94, 0.62, -0.44, 0.64, 0.86, 0.62);
    const leftRootSkirt = sdEllipsoid(x, y, z, -1.52, -0.04, 0.12, 1.18, 0.52, 1.28);
    const rightRootSkirt = sdEllipsoid(x, y, z, 1.52, -0.04, -0.08, 1.16, 0.52, 1.24);
    d = smin(d, rightHaunch, 0.28);
    d = smin(d, leftSpur, 0.24);
    d = smin(d, rightSpur, 0.24);
    d = smin(d, leftRootSkirt, 0.22);
    d = smin(d, rightRootSkirt, 0.22);

    // 2. Continuous vaulted roof arch + overhanging craggy front brow (悬崖挑檐)
    const vaultBridge = sdEllipsoid(x, y, z, 0.0, 2.52, -0.02, 2.02, 0.88, 1.34);
    const frontBrow = sdEllipsoid(x, y, z, -0.14 * cragSide, 2.66, 0.88, 1.4, 0.56, 0.64);
    const rearBrow = sdEllipsoid(x, y, z, 0.18 * cragSide, 2.48, -0.84, 1.28, 0.52, 0.58);
    d = smin(d, vaultBridge, 0.34);
    d = smin(d, frontBrow, 0.28);
    d = smin(d, rearBrow, 0.28);

    // 3. Craggy multi-peak limestone cliff skyline (峰峦叠嶂 — 狮子林 / 环秀山庄 tiered pinnacles!)
    const summit = sdTaperedCapsule(
      x,
      y,
      z,
      cragSide * 0.52,
      2.62,
      -0.08,
      cragSide * 0.26,
      4.08,
      0.06,
      0.74,
      0.26,
    );
    const subPeakL = sdTaperedCapsule(
      x,
      y,
      z,
      -cragSide * 1.12,
      2.34,
      -0.14,
      -cragSide * 0.94,
      3.62,
      0.1,
      0.66,
      0.24,
    );
    const subPeakR = sdTaperedCapsule(
      x,
      y,
      z,
      cragSide * 1.48,
      2.06,
      -0.22,
      cragSide * 1.34,
      3.18,
      -0.06,
      0.56,
      0.22,
    );
    const browCrag = sdEllipsoid(x, y, z, -cragSide * 0.28, 3.36, 0.36, 0.52, 0.54, 0.44);
    d = smin(d, summit, 0.28);
    d = smin(d, subPeakL, 0.26);
    d = smin(d, subPeakR, 0.24);
    d = smin(d, browCrag, 0.24);

    // Ground roots solidly below floor & sloped terrain level (y = -0.28)
    d = smax(d, -0.28 - y, 0.06);

    // 4. Carve main vaulted walkthrough tunnel
    const mainTunnel = evalMainArchTunnel(x, y, z);
    d = smax(d, -mainTunnel, 0.16);

    // 5. Carve 3 side & upper peering karst apertures (漏窗洞)
    for (let i = 0; i < sideApertures.length; i++) {
      const ad = sdCurvedTunnel(x, y, z, sideApertures[i]);
      d = smax(d, -ad, 0.12);
    }

    // 6. Carve deeply recessed karst pockmark hollows (涡洞) catching high-contrast charcoal AO
    for (let i = 0; i < karstPockets.length; i++) {
      const p = karstPockets[i];
      const pd = sdEllipsoid(x, y, z, p[0], p[1], p[2], p[3], p[4], p[5]);
      d = smax(d, -pd, 0.09);
    }

    return d;
  };

  const evalFull = (x: number, y: number, z: number, coarseVal?: number): number => {
    const base = coarseVal !== undefined ? coarseVal : evalBase(x, y, z);
    const wx = x + noise.fbm2(x * 1.05, y * 0.92, z * 1.05) * 0.23;
    const wy = y + noise.fbm2(x * 1.05 + 11.2, y * 0.92 - 5.4, z * 1.05 + 8.1) * 0.19;
    const wz = z + noise.fbm2(x * 1.05 - 6.8, y * 0.92 + 13.7, z * 1.05 - 4.9) * 0.23;

    const ridged = noise.ridged2(wx * 1.55, wy * 1.28, wz * 1.55);
    const fbm = noise.fbm3(wx * 2.25, wy * 2.05, wz * 2.25);
    const pockRaw = noise.sample(wx * 3.1 + 4.3, wy * 2.8 - 6.2, wz * 3.1 + 1.9);
    const microCav = smoothstep(0.3, 0.78, pockRaw) * 0.115;
    const groundFade = smoothstep(-0.26, 0.16, y);

    if (style === 'yellow') {
      const cleave = Math.abs(noise.sample(wx * 1.25, wy * 1.05, wz * 1.25));
      return base + ((cleave - 0.46) * 0.19 + fbm * 0.11) * groundFade;
    }
    return base + ((0.52 - ridged) * 0.26 + fbm * 0.125 + microCav) * groundFade;
  };

  const geo = extractSurfaceNets(
    { evalFull, evalCoarse: evalBase, narrowMargin: 0.3 },
    {
      bounds: { minX: -2.62, maxX: 2.62, minY: -0.4, maxY: 4.52, minZ: -1.88, maxZ: 1.88 },
      nx: 17,
      ny: 20,
      nz: 16,
      smoothPasses: style === 'yellow' ? 1 : 2,
      lambda: style === 'yellow' ? 0.26 : 0.38,
      mu: style === 'yellow' ? -0.28 : -0.4,
      uvScale: 0.24,
      style,
      noise,
      baseY: -0.28,
      topY: 4.3,
      aoRadiusScale: 1.18, // Deep high-contrast ambient occlusion inside grotto vault & karst pockmarks!
    },
  );

  markShared(geo);
  rockeryGeoCache.set(key, geo);
  return geo;
}

// ============================================================================
// Variant 3B: Lion Grove 2-Tier Labyrinth Karst Grotto (狮子林多层迷宫太湖石洞壑)
// ============================================================================

function getLabyrinthGrottoGeometry(seedBucket: number, style: StoneStyle): THREE.BufferGeometry {
  const key = `labyrinth_grotto_${style}_${seedBucket}`;
  const cached = rockeryGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(481927 + seedBucket * 6133);
  const noise = new Noise3D(27409 + seedBucket * 977);
  const cragSide = seedBucket % 2 === 0 ? 1 : -1;
  const bendZ = (rand() - 0.5) * 0.22;
  const bendX = (rand() - 0.5) * 0.18;

  // Lower tier intersecting cruciform arched walkthrough caverns (下层十字交错拱洞)
  const evalLowerCaves = (x: number, y: number, z: number): number => {
    const floorD = 0.04 - y;

    // Primary front-to-back Z tunnel
    const cx = Math.sin(z * 0.65) * (0.18 + bendZ);
    const dx = x - cx;
    const hwZ = 0.74 - Math.max(0, y - 0.85) * 0.22;
    const archZ = (Math.hypot(dx / Math.max(0.28, hwZ), (y - 1.05) / 0.96) - 1.0) * 0.78;
    const boxZ = Math.max(Math.abs(dx) - 0.72, Math.max(floorD, y - 1.42));
    const tunnelZ = Math.max(floorD, smin(boxZ, archZ, 0.2));

    // Intersecting transverse X tunnel
    const cz = Math.cos(x * 0.55) * (0.16 + bendX);
    const dz = z - cz;
    const hwX = 0.62 - Math.max(0, y - 0.78) * 0.2;
    const archX = (Math.hypot(dz / Math.max(0.26, hwX), (y - 0.96) / 0.86) - 1.0) * 0.72;
    const boxX = Math.max(Math.abs(dz) - 0.6, Math.max(floorD, y - 1.28));
    const tunnelX = Math.max(floorD, smin(boxX, archX, 0.18));

    return smin(tunnelZ, tunnelX, 0.22);
  };

  // Upper tier intersecting grotto caverns & porous Taihu sky-oculi (上层穿行石洞 + 漏孔天窗)
  const upperTunnels: KarstTunnelSpec[] = [
    // Upper transverse cave above the stone bridge deck (y ≈ 2.28 -> 3.55)
    {
      cx: 0.0,
      cy: 2.86,
      cz: -0.06,
      dirX: Math.cos(0.14 * cragSide),
      dirZ: Math.sin(0.14 * cragSide),
      rx: 0.66,
      ry: 0.62,
      bendAmp: 0.08,
      bendFreq: 0.9,
      tiltY: 0.05,
      halfLen: 2.45,
    },
    // Upper front-to-back viewing portal opening onto the stone linking bridge
    {
      cx: -cragSide * 0.12,
      cy: 2.94,
      cz: 0.18,
      dirX: Math.sin(0.1 * cragSide),
      dirZ: Math.cos(0.1 * cragSide),
      rx: 0.58,
      ry: 0.56,
      bendAmp: 0.05,
      bendFreq: 1.1,
      tiltY: 0.02,
      halfLen: 1.85,
    },
    // Upper karst oculus piercing beneath the rearing lion mane peak
    {
      cx: cragSide * 0.54,
      cy: 3.92,
      cz: 0.06,
      dirX: Math.sin(0.18 * cragSide),
      dirZ: Math.cos(0.18 * cragSide),
      rx: 0.27,
      ry: 0.31,
      bendAmp: 0.04,
      bendFreq: 1.4,
      tiltY: 0.03,
    },
    // Left flank high peering hole (漏窗洞)
    {
      cx: -cragSide * 1.18,
      cy: 3.12,
      cz: 0.16,
      dirX: Math.sin(-0.22 * cragSide),
      dirZ: Math.cos(-0.22 * cragSide),
      rx: 0.25,
      ry: 0.29,
      bendAmp: 0.03,
      bendFreq: 1.5,
      tiltY: -0.03,
    },
    // Vertical chimney sky-well connecting lower cavern intersection to upper grotto
    {
      cx: -cragSide * 0.24,
      cy: 2.15,
      cz: -0.38,
      dirX: 0.12,
      dirZ: 0.99,
      rx: 0.32,
      ry: 0.34,
      bendAmp: 0.03,
      bendFreq: 1.2,
      tiltY: 0.04,
      halfLen: 0.72,
    },
  ];

  // Recessed Taihu karst pockmark hollows ("涡洞 / 皱漏")
  const karstPockets: Array<[number, number, number, number, number, number]> = [
    [-1.78, 1.54, 1.22, 0.34, 0.36, 0.32],
    [1.76, 1.46, 1.18, 0.32, 0.38, 0.32],
    [-1.68, 2.66, 0.96, 0.3, 0.32, 0.3],
    [1.72, 2.58, 0.92, 0.32, 0.32, 0.3],
    [cragSide * 0.24, 3.68, 0.88, 0.32, 0.28, 0.3],
    [-cragSide * 0.82, 3.54, -0.78, 0.3, 0.32, 0.3],
    [cragSide * 1.38, 1.88, -1.24, 0.34, 0.34, 0.32],
    [-cragSide * 1.42, 1.62, -1.18, 0.32, 0.36, 0.3],
  ];

  const evalBase = (x: number, y: number, z: number): number => {
    // 1. Four deeply rooted corner karst piers anchoring the cruciform lower labyrinth (minY <= -0.30m)
    let d = sdEllipsoid(x, y, z, -1.56, 1.26, 0.96, 0.86, 1.56, 0.84);
    d = smin(d, sdEllipsoid(x, y, z, 1.58, 1.24, 0.92, 0.86, 1.54, 0.84), 0.26);
    d = smin(d, sdEllipsoid(x, y, z, -1.52, 1.3, -0.98, 0.88, 1.6, 0.86), 0.26);
    d = smin(d, sdEllipsoid(x, y, z, 1.56, 1.28, -0.94, 0.88, 1.58, 0.86), 0.26);

    // Wide grounded root skirts + outer karst spurs (anchored below y = -0.30m so zero edges hover!)
    d = smin(d, sdEllipsoid(x, y, z, -1.72, -0.06, 0.98, 1.04, 0.5, 0.96), 0.22);
    d = smin(d, sdEllipsoid(x, y, z, 1.72, -0.06, 0.92, 1.04, 0.5, 0.96), 0.22);
    d = smin(d, sdEllipsoid(x, y, z, -1.68, -0.06, -1.0, 1.06, 0.5, 0.98), 0.22);
    d = smin(d, sdEllipsoid(x, y, z, 1.7, -0.06, -0.96, 1.06, 0.5, 0.98), 0.22);
    d = smin(d, sdEllipsoid(x, y, z, -2.26, 0.62, 0.42, 0.58, 0.92, 0.68), 0.24);
    d = smin(d, sdEllipsoid(x, y, z, 2.24, 0.58, -0.34, 0.58, 0.88, 0.66), 0.24);

    // 2. Mid-level vault ceiling slab & second-tier karst cliffs flanking the upper cavern
    const midDeck = sdEllipsoid(x, y, z, 0.0, 2.18, -0.08, 2.18, 0.62, 1.52);
    const upperHaunchL = sdEllipsoid(x, y, z, -1.48, 2.88, -0.14, 0.88, 1.04, 1.08);
    const upperHaunchR = sdEllipsoid(x, y, z, 1.5, 2.84, -0.06, 0.86, 1.02, 1.06);
    const upperBridgeVault = sdEllipsoid(x, y, z, 0.06 * cragSide, 3.66, -0.16, 1.88, 0.62, 1.04);
    const frontOverhang = sdEllipsoid(x, y, z, -0.22 * cragSide, 3.68, 0.64, 1.18, 0.46, 0.54);
    d = smin(d, midDeck, 0.3);
    d = smin(d, upperHaunchL, 0.28);
    d = smin(d, upperHaunchR, 0.28);
    d = smin(d, upperBridgeVault, 0.3);
    d = smin(d, frontOverhang, 0.24);

    // 3. Sculpted craggy lion-profile upper peaks (狮子林九狮峰群: 昂首雄狮 + 伏狮 + 卧狮)
    const lionTorso = sdTaperedCapsule(
      x,
      y,
      z,
      cragSide * 0.28,
      3.56,
      -0.18,
      cragSide * 0.52,
      4.98,
      0.08,
      0.66,
      0.34,
    );
    const lionHead = sdEllipsoid(x, y, z, cragSide * 0.72, 4.72, 0.36, 0.42, 0.38, 0.44);
    const lionSpine = sdTaperedCapsule(
      x,
      y,
      z,
      cragSide * 0.16,
      3.92,
      -0.12,
      -cragSide * 0.86,
      4.26,
      -0.28,
      0.52,
      0.28,
    );
    const cubPeakL = sdTaperedCapsule(
      x,
      y,
      z,
      -cragSide * 1.44,
      3.16,
      0.06,
      -cragSide * 1.26,
      4.34,
      0.26,
      0.58,
      0.24,
    );
    const cubPeakR = sdTaperedCapsule(
      x,
      y,
      z,
      cragSide * 1.62,
      2.96,
      -0.24,
      cragSide * 1.48,
      3.96,
      -0.06,
      0.54,
      0.24,
    );
    d = smin(d, lionTorso, 0.28);
    d = smin(d, lionHead, 0.2);
    d = smin(d, lionSpine, 0.26);
    d = smin(d, cubPeakL, 0.24);
    d = smin(d, cubPeakR, 0.24);

    // Ground roots solidly below grade (minY <= -0.30m)
    d = smax(d, -0.32 - y, 0.06);

    // 4. Carve lower cruciform arched caves
    const lowerCaves = evalLowerCaves(x, y, z);
    d = smax(d, -lowerCaves, 0.15);

    // 5. Carve upper tier arched cavern & Taihu sky-oculi
    for (let i = 0; i < upperTunnels.length; i++) {
      const ad = sdCurvedTunnel(x, y, z, upperTunnels[i]);
      d = smax(d, -ad, 0.12);
    }

    // 6. Carve deep porous Taihu karst pockmarks
    for (let i = 0; i < karstPockets.length; i++) {
      const p = karstPockets[i];
      const pd = sdEllipsoid(x, y, z, p[0], p[1], p[2], p[3], p[4], p[5]);
      d = smax(d, -pd, 0.09);
    }

    return d;
  };

  const evalFull = (x: number, y: number, z: number, coarseVal?: number): number => {
    const base = coarseVal !== undefined ? coarseVal : evalBase(x, y, z);
    const wx = x + noise.fbm2(x * 1.02, y * 0.9, z * 1.02) * 0.22;
    const wy = y + noise.fbm2(x * 1.02 + 9.7, y * 0.9 - 6.1, z * 1.02 + 7.4) * 0.18;
    const wz = z + noise.fbm2(x * 1.02 - 5.9, y * 0.9 + 12.3, z * 1.02 - 4.4) * 0.22;

    const ridged = noise.ridged2(wx * 1.58, wy * 1.32, wz * 1.58);
    const fbm = noise.fbm3(wx * 2.2, wy * 2.0, wz * 2.2);
    const pockRaw = noise.sample(wx * 3.05 + 3.8, wy * 2.85 - 5.9, wz * 3.05 + 2.1);
    const microCav = smoothstep(0.3, 0.78, pockRaw) * 0.11;
    const groundFade = smoothstep(-0.3, 0.14, y);

    return base + ((0.52 - ridged) * 0.25 + fbm * 0.12 + microCav) * groundFade;
  };

  const geo = extractSurfaceNets(
    { evalFull, evalCoarse: evalBase, narrowMargin: 0.3 },
    {
      bounds: { minX: -2.95, maxX: 2.95, minY: -0.44, maxY: 5.3, minZ: -2.25, maxZ: 2.25 },
      nx: 20,
      ny: 22,
      nz: 18,
      smoothPasses: 2,
      lambda: 0.36,
      mu: -0.38,
      uvScale: 0.24,
      style,
      noise,
      baseY: -0.32,
      topY: 5.05,
      aoRadiusScale: 1.2,
    },
  );

  markShared(geo);
  rockeryGeoCache.set(key, geo);
  return geo;
}

// ============================================================================
// Variant 4: Scattered Garden Rocks (散点置石 · 主石 + 辅石 + 蹲石 + 卧石)
// ============================================================================

function buildSingleScatterStone(
  seed: number,
  style: StoneStyle,
  rx: number,
  ry: number,
  rz: number,
  hasHole: boolean,
): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const noise = new Noise3D(seed * 3 + 71);
  const leanX = (rand() - 0.5) * rx * 0.45;
  const leanZ = (rand() - 0.5) * rz * 0.4;
  const holeAngle = rand() * Math.PI;
  const holeDirX = Math.cos(holeAngle);
  const holeDirZ = Math.sin(holeAngle);

  const holeSpec: KarstTunnelSpec = {
    cx: leanX * 0.25,
    cy: ry * 0.58,
    cz: leanZ * 0.25,
    dirX: holeDirX,
    dirZ: holeDirZ,
    rx: Math.min(rx, rz) * 0.3,
    ry: ry * 0.28,
    bendAmp: 0.04,
    bendFreq: 2.2,
    tiltY: 0.05,
  };

  const evalBase = (x: number, y: number, z: number): number => {
    let d: number;
    if (style === 'yellow') {
      const cY = Math.cos(0.25);
      const sY = Math.sin(0.25);
      const cZ = Math.cos(0.18);
      const sZ = Math.sin(0.18);
      d = sdCleavedSlab(
        x,
        y,
        z,
        0,
        ry * 0.46,
        0,
        rx * 0.88,
        ry * 0.68,
        rz * 0.84,
        Math.min(rx, ry, rz) * 0.09,
        cY,
        sY,
        cZ,
        sZ,
        0.52,
        0.82,
        0.22,
        ry * 0.56,
      );
      const sub = sdCleavedSlab(
        x,
        y,
        z,
        leanX * 0.58,
        ry * 0.88,
        leanZ * 0.48,
        rx * 0.52,
        ry * 0.44,
        rz * 0.48,
        Math.min(rx, ry, rz) * 0.08,
        cY,
        -sY,
        cZ,
        sZ,
        -0.58,
        0.78,
        0.2,
        ry * 0.36,
      );
      d = smin(d, sub, 0.045);
    } else {
      d = sdEllipsoid(x, y, z, 0, ry * 0.48, 0, rx * 0.92, ry * 0.72, rz * 0.86);
      const lobe = sdEllipsoid(
        x,
        y,
        z,
        leanX * 0.85,
        ry * 0.95,
        leanZ * 0.75,
        rx * 0.62,
        ry * 0.56,
        rz * 0.58,
      );
      d = smin(d, lobe, 0.2);
      if (hasHole) {
        d = smax(d, -sdCurvedTunnel(x, y, z, holeSpec), 0.08);
      }
    }
    // Flared basal earth root ensuring every scatter stone anchors below y = -0.20 even on slopes
    const rootLobe = sdEllipsoid(x, y, z, 0, -0.08, 0, rx * 0.88, Math.max(0.28, ry * 0.45), rz * 0.82);
    d = smin(d, rootLobe, 0.12);
    // Root bottom firmly below earth
    d = smax(d, -0.26 - y, 0.06);
    return d;
  };

  const evalFull = (x: number, y: number, z: number, coarseVal?: number): number => {
    const base = coarseVal !== undefined ? coarseVal : evalBase(x, y, z);
    const scale = 1.6 / Math.max(0.45, (rx + ry + rz) / 3);
    const ridged = noise.ridged2(x * scale, y * scale * 0.9, z * scale);
    const fbm = noise.fbm2(x * scale * 1.5, y * scale * 1.5, z * scale * 1.5);
    const amp = Math.min(rx, ry, rz) * 0.24;
    const rootFade = smoothstep(-0.24, 0.1, y);
    if (style === 'yellow') {
      const cleave = Math.abs(noise.sample(x * scale * 0.9, y * scale * 0.75, z * scale * 0.9));
      return base + ((cleave - 0.46) * amp * 0.75 + fbm * amp * 0.35) * rootFade;
    }
    return base + ((0.52 - ridged) * amp + fbm * amp * 0.55) * rootFade;
  };

  const padX = rx * 1.45 + 0.2;
  const padZ = rz * 1.45 + 0.2;
  const maxY = ry * 1.65 + 0.2;

  return extractSurfaceNets(
    { evalFull, evalCoarse: evalBase, narrowMargin: 0.24 },
    {
      bounds: { minX: -padX, maxX: padX, minY: -0.38, maxY, minZ: -padZ, maxZ: padZ },
      nx: 11,
      ny: 10,
      nz: 11,
      smoothPasses: style === 'yellow' ? 1 : 2,
      lambda: style === 'yellow' ? 0.18 : 0.42,
      mu: style === 'yellow' ? -0.19 : -0.44,
      uvScale: 0.34,
      style,
      noise,
      baseY: -0.2,
      topY: ry * 1.4,
      aoRadiusScale: 0.9,
      creaseAngleDeg: style === 'yellow' ? 36 : undefined,
    },
  );
}

function getScatterGeometry(seedBucket: number, style: StoneStyle): THREE.BufferGeometry {
  const key = `scatter_${style}_${seedBucket}`;
  const cached = rockeryGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(412091 + seedBucket * 8191);

  // Asymmetric 4-stone Suzhou composition: 主石 (master) + 辅石 (companion) + 蹲石 (crouch) + 卧石 (reclining)
  const specs = [
    {
      x: (rand() - 0.5) * 0.18,
      y: 0,
      z: (rand() - 0.5) * 0.16,
      rx: 0.62 + rand() * 0.12,
      ry: 0.92 + rand() * 0.18,
      rz: 0.52 + rand() * 0.1,
      ryRot: rand() * Math.PI * 2,
      tiltZ: (rand() - 0.5) * 0.18,
      hasHole: style === 'taihu',
    },
    {
      x: 0.92 + (rand() - 0.5) * 0.18,
      y: -0.02,
      z: 0.42 + (rand() - 0.5) * 0.18,
      rx: 0.52 + rand() * 0.1,
      ry: 0.62 + rand() * 0.12,
      rz: 0.46 + rand() * 0.08,
      ryRot: rand() * Math.PI * 2,
      tiltZ: (rand() - 0.5) * 0.16,
      hasHole: false,
    },
    {
      x: -0.84 + (rand() - 0.5) * 0.16,
      y: -0.03,
      z: -0.36 + (rand() - 0.5) * 0.16,
      rx: 0.56 + rand() * 0.1,
      ry: 0.5 + rand() * 0.1,
      rz: 0.48 + rand() * 0.08,
      ryRot: rand() * Math.PI * 2,
      tiltZ: (rand() - 0.5) * 0.14,
      hasHole: false,
    },
    {
      x: 0.18 + (rand() - 0.5) * 0.24,
      y: -0.05,
      z: -0.78 + (rand() - 0.5) * 0.14,
      rx: 0.46 + rand() * 0.08,
      ry: 0.34 + rand() * 0.08,
      rz: 0.4 + rand() * 0.08,
      ryRot: rand() * Math.PI * 2,
      tiltZ: (rand() - 0.5) * 0.12,
      hasHole: false,
    },
  ];

  const pieces: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scl = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const g = buildSingleScatterStone(
      50021 + seedBucket * 977 + i * 313,
      style,
      s.rx,
      s.ry,
      s.rz,
      s.hasHole,
    );
    pos.set(s.x, s.y, s.z);
    euler.set(0, s.ryRot, s.tiltZ);
    quat.setFromEuler(euler);
    mat4.compose(pos, quat, scl);
    g.applyMatrix4(mat4);
    pieces.push(g);
  }

  const merged = mergeGeometries(pieces, false);
  for (const g of pieces) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge volumetric scatter rockery geometries');
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  markShared(merged);
  rockeryGeoCache.set(key, merged);
  return merged;
}

// ============================================================================
// Shoreline Water-Eroded Organic Boulders (6 Cached Variants)
// ============================================================================

export function getVolumetricShorelineBoulderGeometry(seedIdx: number): THREE.BufferGeometry {
  const bucket = ((Math.floor(seedIdx) % 6) + 6) % 6;
  const cached = shorelineBoulderCache.get(bucket);
  if (cached) return cached;

  const rand = mulberry32(739103 + bucket * 4517);
  const noise = new Noise3D(19421 + bucket * 643);

  // 6 distinct natural granite/lake-stone shapes (unit scale ~[-1, 1] centered at origin)
  const rx = 0.88 + rand() * 0.2;
  const ry = 0.72 + rand() * 0.2;
  const rz = 0.82 + rand() * 0.2;
  const subOffX = (rand() - 0.5) * 0.55;
  const subOffZ = (rand() - 0.5) * 0.5;
  const dipCos = Math.cos(0.24 * (bucket % 2 === 0 ? 1 : -1));
  const dipSin = Math.sin(0.24 * (bucket % 2 === 0 ? 1 : -1));
  const useFaceted = bucket % 3 === 1;

  const evalBase = (x: number, y: number, z: number): number => {
    let d: number;
    if (useFaceted) {
      d = sdOrientedRoundBox(x, y, z, 0, -0.02, 0, rx * 0.86, ry * 0.8, rz * 0.84, 0.28, 1, 0, dipCos, dipSin);
      const shoulder = sdEllipsoid(x, y, z, subOffX, 0.16, subOffZ, rx * 0.56, ry * 0.54, rz * 0.54);
      d = smin(d, shoulder, 0.24);
    } else {
      d = sdEllipsoid(x, y, z, 0, -0.04, 0, rx, ry * 0.86, rz);
      const lobe = sdEllipsoid(x, y, z, subOffX, 0.18, subOffZ, rx * 0.62, ry * 0.58, rz * 0.6);
      d = smin(d, lobe, 0.28);
    }
    // Natural grounded resting underside extending deep into sloped pond banks
    d = smax(d, -ry * 0.94 - y, 0.16);
    return d;
  };

  const evalFull = (x: number, y: number, z: number, coarseVal?: number): number => {
    const base = coarseVal !== undefined ? coarseVal : evalBase(x, y, z);
    const gx = x * dipCos + y * dipSin;
    const gy = -x * dipSin + y * dipCos;
    const ridged = noise.ridged2(gx * 1.45, gy * 1.6, z * 1.45);
    const fbm = noise.fbm2(gx * 2.2, gy * 2.2, z * 2.2);
    // Water-worn bevel grooves + subtle karst pitting
    return base + (0.5 - ridged) * 0.24 + fbm * 0.13;
  };

  const geo = extractSurfaceNets(
    { evalFull, evalCoarse: evalBase, narrowMargin: 0.28 },
    {
      bounds: { minX: -1.36, maxX: 1.36, minY: -1.24, maxY: 1.24, minZ: -1.34, maxZ: 1.34 },
      nx: 8,
      ny: 7,
      nz: 8,
      smoothPasses: 2,
      lambda: 0.4,
      mu: -0.42,
      uvScale: 0.48,
      style: 'taihu',
      noise,
      baseY: -ry * 0.82,
      topY: ry * 0.92,
      isShoreline: true,
      aoRadiusScale: 0.9,
    },
  );

  markShared(geo);
  shorelineBoulderCache.set(bucket, geo);
  return geo;
}

// ============================================================================
// Architectural Foundations (Chamfered Xumi Pedestal, Hill Steps, Cave Floor)
// ============================================================================

function normalizeForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.hasAttribute('normal')) out.computeVertexNormals();
  if (!out.hasAttribute('uv')) {
    const count = out.getAttribute('position').count;
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return out;
}

/** Finely chamfered 3-tier octagonal Qing-stone Xumi pedestal (须弥座) with 8 waist pilasters. */
function getTaihuPedestalGeometry(): THREE.BufferGeometry {
  const key = 'foundation_xumi_pedestal_v1';
  const cached = foundationGeoCache.get(key);
  if (cached) return cached;

  const parts: THREE.BufferGeometry[] = [];
  const addCyl = (rt: number, rb: number, h: number, y: number, segs = 8) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    g.rotateY(Math.PI / segs);
    g.translate(0, y, 0);
    parts.push(normalizeForMerge(g));
    g.dispose();
  };

  // Tier 1: Deeply grounded base plinth skirt (y = -0.24..+0.08 so pedestal NEVER floats on slopes!) + 圭角 chamfer
  addCyl(1.16, 1.24, 0.32, -0.08);
  addCyl(1.04, 1.15, 0.1, 0.13);
  addCyl(0.94, 1.04, 0.04, 0.2);

  // Tier 2: Recessed octagonal waist (束腰) + 8 chamfered corner pilasters (隅柱)
  addCyl(0.81, 0.82, 0.14, 0.29);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pil = new THREE.BoxGeometry(0.085, 0.145, 0.085);
    pil.rotateY(-a);
    pil.translate(Math.cos(a) * 0.82, 0.29, Math.sin(a) * 0.82);
    parts.push(normalizeForMerge(pil));
    pil.dispose();
  }

  // Tier 3: Flared lotus table & chamfered capstone (仰莲 + 上枋)
  addCyl(1.03, 0.86, 0.08, 0.4);
  addCyl(1.07, 1.05, 0.06, 0.47);
  addCyl(0.99, 1.06, 0.025, 0.51);

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to build Xumi pedestal geometry');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  markShared(merged);
  foundationGeoCache.set(key, merged);
  return merged;
}

/** Refined, slender-proportioned octagonal carved stone plinth for hero Taihu spires (冠云峰 / 瑞云峰). */
function getGuanyunPedestalGeometry(): THREE.BufferGeometry {
  const key = 'foundation_guanyun_pedestal_v1';
  const cached = foundationGeoCache.get(key);
  if (cached) return cached;

  const parts: THREE.BufferGeometry[] = [];
  const addCyl = (rt: number, rb: number, h: number, y: number, segs = 8) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    g.rotateY(Math.PI / segs);
    g.translate(0, y, 0);
    parts.push(normalizeForMerge(g));
    g.dispose();
  };

  // Tier 1: Deeply grounded compact octagonal plinth skirt (y = -0.24..+0.075) + 圭角
  addCyl(0.9, 0.98, 0.315, -0.0825);
  addCyl(0.8, 0.89, 0.09, 0.12);
  addCyl(0.73, 0.8, 0.035, 0.182);

  // Tier 2: Crisp recessed waist (束腰) + 8 slim corner pilasters (隅柱)
  addCyl(0.64, 0.65, 0.13, 0.265);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pil = new THREE.BoxGeometry(0.068, 0.135, 0.068);
    pil.rotateY(-a);
    pil.translate(Math.cos(a) * 0.65, 0.265, Math.sin(a) * 0.65);
    parts.push(normalizeForMerge(pil));
    pil.dispose();
  }

  // Tier 3: Flared carved lotus table & chamfered capstone (仰莲 + 上枋)
  addCyl(0.81, 0.68, 0.075, 0.368);
  addCyl(0.85, 0.83, 0.055, 0.432);
  addCyl(0.79, 0.84, 0.024, 0.472);

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to build Guanyun pedestal geometry');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  markShared(merged);
  foundationGeoCache.set(key, merged);
  return merged;
}

/** Organic mossy limestone collar boulders hugging the narrow base of hero spires on the plinth. */
function getGuanyunCollarGeometry(seedBucket: number, style: StoneStyle): THREE.BufferGeometry {
  const key = `foundation_guanyun_collar_${style}_${seedBucket}`;
  const cached = foundationGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(84217 + seedBucket * 4093);
  const noise = new Noise3D(2917 + seedBucket * 677);

  // 5 organic limestone collar wedges seated naturally on top of the plinth (y ≈ 0.44..0.92)
  const wedges: Array<[number, number, number, number, number, number]> = [];
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.35 + (rand() - 0.5) * 0.28;
    const rad = 0.44 + rand() * 0.14;
    const rx = 0.24 + rand() * 0.09;
    const ry = 0.18 + rand() * 0.11;
    const rz = 0.22 + rand() * 0.08;
    wedges.push([Math.cos(ang) * rad, 0.52 + ry * 0.42, Math.sin(ang) * rad, rx, ry, rz]);
  }

  const evalBase = (x: number, y: number, z: number): number => {
    let d = 1e6;
    for (let i = 0; i < wedges.length; i++) {
      const w = wedges[i];
      const ed = sdEllipsoid(x, y, z, w[0], w[1], w[2], w[3], w[4], w[5]);
      d = i === 0 ? ed : smin(d, ed, 0.14);
    }
    // Rest cleanly on the plinth capstone (y = 0.44)
    d = smax(d, 0.44 - y, 0.05);
    return d;
  };

  const evalFull = (x: number, y: number, z: number, coarseVal?: number): number => {
    const base = coarseVal !== undefined ? coarseVal : evalBase(x, y, z);
    const ridged = noise.ridged2(x * 2.4, y * 2.2, z * 2.4);
    const fbm = noise.fbm2(x * 3.1, y * 2.8, z * 3.1);
    const mask = smoothstep(0.45, 0.62, y);
    return base + ((0.5 - ridged) * 0.09 + fbm * 0.05) * mask;
  };

  const geo = extractSurfaceNets(
    { evalFull, evalCoarse: evalBase, narrowMargin: 0.18 },
    {
      bounds: { minX: -0.96, maxX: 0.96, minY: 0.36, maxY: 1.04, minZ: -0.96, maxZ: 0.96 },
      nx: 11,
      ny: 7,
      nz: 11,
      smoothPasses: 2,
      lambda: 0.38,
      mu: -0.4,
      uvScale: 0.42,
      style,
      noise,
      baseY: 0.44,
      topY: 0.95,
      aoRadiusScale: 0.85,
    },
  );

  markShared(geo);
  foundationGeoCache.set(key, geo);
  return geo;
}

/**
 * Solid continuous stone masonry steps embedded deeply into the Yellow Stone front gorge
 * (every riser extends continuously down to y = -0.24 and overlaps deep into the rock core
 * behind it so ZERO floating horizontal wafer slabs or air gaps can ever appear!).
 */
function getYellowHillStepsGeometry(seedBucket: number): THREE.BufferGeometry {
  const key = `foundation_yellow_steps_solid_v2_${seedBucket}`;
  const cached = foundationGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(61091 + seedBucket * 3571);
  const parts: THREE.BufferGeometry[] = [];
  const stepCount = 6;
  const baseFloorY = -0.24;

  for (let s = 0; s < stepCount; s++) {
    const t = s / (stepCount - 1);
    const w = 0.84 - t * 0.12 + (rand() - 0.5) * 0.08;
    const topY = 0.22 + t * 1.44;
    const h = topY - baseFloorY;
    // Generous depth overlapping deep into the gorge & next step behind it (zero vertical/back air gap!)
    const d = 0.72 + (rand() - 0.5) * 0.06;

    const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const j = (rand() - 0.5) * 0.028;
      // Gently battered solid masonry step base (wider at earth root, subtly beveled at top tread)
      const isTop = vy > h * 0.35;
      const taper = isTop ? 0.94 : 1.05;
      pos.setXYZ(i, vx * taper + j, vy + (isTop ? (rand() - 0.5) * 0.01 : 0), vz * taper + j);
    }
    const yaw = -0.26 + (rand() - 0.5) * 0.1;
    g.rotateY(yaw);
    g.rotateZ((rand() - 0.5) * 0.03);
    g.translate(
      -0.2 + t * 0.62 + (rand() - 0.5) * 0.04,
      baseFloorY + h * 0.5,
      1.62 - t * 1.12 - 0.1,
    );
    parts.push(normalizeForMerge(g));
    g.dispose();
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to build Yellow Stone steps geometry');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  markShared(merged);
  foundationGeoCache.set(key, merged);
  return merged;
}

/** Weathered Qing-stone flagstones paving the curved grotto cave floor (deeply grounded to -0.18m). */
function getCaveFloorGeometry(seedBucket: number): THREE.BufferGeometry {
  const key = `foundation_cave_floor_v2_${seedBucket}`;
  const cached = foundationGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(92041 + seedBucket * 2297);
  const parts: THREE.BufferGeometry[] = [];
  const slabCount = 5;

  for (let i = 0; i < slabCount; i++) {
    const z = -1.36 + i * 0.68;
    const w = 1.48 + (rand() - 0.5) * 0.18;
    const d = 0.66 + (rand() - 0.5) * 0.05;
    const g = new THREE.BoxGeometry(w, 0.28, d, 2, 1, 2);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const vy = pos.getY(k);
      const bevel = vy > 0 ? 0.96 : 1.04;
      pos.setXYZ(
        k,
        pos.getX(k) * bevel + (rand() - 0.5) * 0.025,
        vy + (rand() - 0.5) * 0.008,
        pos.getZ(k) * bevel + (rand() - 0.5) * 0.02,
      );
    }
    g.rotateY((rand() - 0.5) * 0.08);
    g.translate((rand() - 0.5) * 0.1, -0.04, z);
    parts.push(normalizeForMerge(g));
    g.dispose();
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to build cave floor geometry');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  markShared(merged);
  foundationGeoCache.set(key, merged);
  return merged;
}

/**
 * Cruciform grounded flagstones, ascending Taihu stone labyrinth steps, and an arched
 * carved stone linking bridge spanning across the upper cavern of Lion Grove's labyrinth grotto.
 */
function getLabyrinthBridgeAndStepsGeometry(seedBucket: number): THREE.BufferGeometry {
  const key = `foundation_labyrinth_bridge_steps_v1_${seedBucket}`;
  const cached = foundationGeoCache.get(key);
  if (cached) return cached;

  const rand = mulberry32(741901 + seedBucket * 3187);
  const parts: THREE.BufferGeometry[] = [];
  const baseFloorY = -0.26;

  // 1. Cruciform grounded flagstones paving both intersecting lower cave passages
  for (let i = 0; i < 6; i++) {
    const z = -1.72 + i * 0.68;
    const g = new THREE.BoxGeometry(1.36 + (rand() - 0.5) * 0.14, 0.32, 0.64, 2, 1, 2);
    g.rotateY((rand() - 0.5) * 0.08);
    g.translate((rand() - 0.5) * 0.08, -0.1, z);
    parts.push(normalizeForMerge(g));
    g.dispose();
  }
  for (const sx of [-1.75, -1.08, 1.08, 1.75]) {
    const g = new THREE.BoxGeometry(0.66, 0.32, 1.18 + (rand() - 0.5) * 0.12, 2, 1, 2);
    g.rotateY((rand() - 0.5) * 0.08);
    g.translate(sx, -0.1, (rand() - 0.5) * 0.08);
    parts.push(normalizeForMerge(g));
    g.dispose();
  }

  // 2. Solid winding stone steps climbing the front-left rock spur up to the upper cavern bridge
  const stepCount = 7;
  for (let s = 0; s < stepCount; s++) {
    const t = s / (stepCount - 1);
    const topY = 0.24 + t * 2.02;
    const h = topY - baseFloorY;
    const w = 0.72 - t * 0.08;
    const d = 0.58;
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateY(-0.38 + t * 0.32);
    g.translate(-2.05 + t * 0.82, baseFloorY + h * 0.5, 1.62 - t * 1.06);
    parts.push(normalizeForMerge(g));
    g.dispose();
  }

  // 3. Gently arched carved stone linking bridge spanning across the upper cavern (x = -1.35 .. +1.35)
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const u0 = -1 + (i / segs) * 2;
    const u1 = -1 + ((i + 1) / segs) * 2;
    const um = (u0 + u1) * 0.5;
    const xPos = um * 1.38;
    const archRise = (1 - um * um) * 0.18;
    const slope = -um * 0.26;
    const slab = new THREE.BoxGeometry(0.62, 0.24, 0.68);
    slab.rotateZ(slope);
    slab.translate(xPos, 2.26 + archRise, 0.52);
    parts.push(normalizeForMerge(slab));
    slab.dispose();

    // Low chiseled stone edge curbs along the bridge sides
    for (const sz of [-0.28, 0.28]) {
      const curb = new THREE.BoxGeometry(0.6, 0.14, 0.1);
      curb.rotateZ(slope);
      curb.translate(xPos, 2.43 + archRise, 0.52 + sz);
      parts.push(normalizeForMerge(curb));
      curb.dispose();
    }
  }

  // Solid bridge end abutments embedded into left & right upper rockery haunches
  for (const sx of [-1.42, 1.42]) {
    const abut = new THREE.BoxGeometry(0.56, 0.52, 0.84);
    abut.translate(sx, 2.06, 0.5);
    parts.push(normalizeForMerge(abut));
    abut.dispose();
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to build labyrinth bridge and steps geometry');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  markShared(merged);
  foundationGeoCache.set(key, merged);
  return merged;
}

// ============================================================================
// Conforming Snow Cache Wrapper
// ============================================================================

function getCachedSnowGeometry(
  cacheKey: string,
  rockGeo: THREE.BufferGeometry,
  minY: number,
  normalYThresh: number,
  minBrightness: number,
  lift: number,
): THREE.BufferGeometry {
  const existing = snowGeoCache.get(cacheKey);
  if (existing) return existing;
  const geo = extractConformingSnowGeometry(rockGeo, minY, normalYThresh, minBrightness, lift);
  markShared(geo);
  snowGeoCache.set(cacheKey, geo);
  return geo;
}

// ============================================================================
// Structural Container & Material Assembly
// ============================================================================

function createRockeryStructuralContainer(): {
  root: THREE.Group;
  foundation: THREE.Group;
  timber: THREE.Group;
  lattice: THREE.Group;
  roof: THREE.Group;
} {
  const root = new THREE.Group();
  root.userData.plaqueKeys = [];
  root.userData.coupletKeys = [];

  const makePart = (part: StructuralPartName): THREE.Group => {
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

// ============================================================================
// Dedicated Photographic PBR Texture Sets (Weathered Suzhou Yellow Granite & Sunlit Taihu Limestone)
// ============================================================================

interface ProceduralRockPbr {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

let cachedFracturedYellowPbr: ProceduralRockPbr | null = null;
let cachedTaihuLimestonePbr: ProceduralRockPbr | null = null;

function hash2Periodic(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul((seed * 100) | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function periodicValNoise(u: number, v: number, freq: number, seed: number): number {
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

  const n00 = hash2Periodic(x0, y0, seed);
  const n10 = hash2Periodic(x1, y0, seed);
  const n01 = hash2Periodic(x0, y1, seed);
  const n11 = hash2Periodic(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += periodicValNoise(u, v, freq, seed + o * 17.3) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildSobelNormalData(
  heights: Float32Array,
  nData: Uint8ClampedArray,
  w: number,
  h: number,
  nStrength: number,
): void {
  const sampleH = (sx: number, sy: number) => heights[(((sy % h) + h) % h) * w + (((sx % w) + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const rH = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = (tr + 2 * rH + br - (tl + 2 * l + bl)) * nStrength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * nStrength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);

      const p = (y * w + x) * 4;
      nData[p] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      nData[p + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      nData[p + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      nData[p + 3] = 255;
    }
  }
}

function finalizePbrCanvasTexture(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  repeat = 2,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a seamless 512x512 photographic weathered Suzhou yellow-stone granite/sandstone PBR set:
 * subtle irregular mineral strata, fine granite crystal grain, sparse low-contrast hairline micro-cracks
 * (ZERO polygonal Voronoi outlines!), warm muted ochre-taupe-slate tones (#b4a790, #948772, #6d6558),
 * and organic green-grey lichen patches.
 */
function getFracturedYellowStoneTextureSet(): ProceduralRockPbr {
  if (cachedFracturedYellowPbr) return cachedFracturedYellowPbr;

  const w = 512;
  const h = 512;
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);

  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const dCanvas = makeCanvas();
  const nCanvas = makeCanvas();
  const rCanvas = makeCanvas();
  const dCtx = dCanvas.getContext('2d');
  const nCtx = nCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');

  if (dCtx && nCtx && rCtx) {
    const dImg = dCtx.createImageData(w, h);
    const nImg = nCtx.createImageData(w, h);
    const rImg = rCtx.createImageData(w, h);
    const dData = dImg.data;
    const nData = nImg.data;
    const rData = rImg.data;

    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const idx = y * w + x;

        // Gentle organic domain warp for irregular geological strata (no straight bands or cell lines)
        const warpU = u + (periodicFbm(u, v, 4, 2, 11.2) - 0.5) * 0.12;
        const warpV = v + (periodicFbm(u, v, 4, 2, 37.8) - 0.5) * 0.12;

        // Broad mineral clouding + subtle broken irregular strata grain
        const macro = periodicFbm(warpU, warpV, 4, 4, 21.5);
        const strata = periodicFbm(warpU * 0.85 + warpV * 0.25, warpV * 2.1 - warpU * 0.35, 5, 3, 47.2);
        const ochrePatch = periodicFbm(u, v, 3, 3, 83.2);
        const slatePocket = periodicFbm(u + 0.31, v - 0.19, 5, 3, 97.4);

        // Fine weathered sandstone/granite mineral grit + quartz/mica crystal speckling
        const medGrain = periodicFbm(u, v, 14, 3, 31.7);
        const fineGrit = periodicValNoise(u, v, 48, 41.9);
        const microCrystal = periodicValNoise(u, v, 112, 73.1);
        const micaSpeck = microCrystal > 0.84 ? -12 : microCrystal < 0.14 ? 9 : 0;

        // Sparse, ultra-fine, low-contrast hairline micro-cracks (localized pockets ONLY, NEVER polygons!)
        const crackZone = smoothstep(0.62, 0.85, periodicFbm(u, v, 4, 2, 53.7));
        const shearField = Math.abs(
          periodicFbm(warpU * 1.15 + warpV * 0.45, warpV * 1.15 - warpU * 0.4, 6, 3, 61.4) - 0.5,
        );
        const hairline = Math.exp(-Math.pow(shearField * 62, 2)) * crackZone;

        // Natural tactile granite heightfield (smoothly weathered rock tooth, subtle strata relief)
        const hVal = clamp(
          0.54 +
            (macro - 0.5) * 0.28 +
            (strata - 0.5) * 0.22 +
            (medGrain - 0.5) * 0.16 +
            (fineGrit - 0.5) * 0.1 +
            (microCrystal - 0.5) * 0.05 -
            hairline * 0.065,
          0,
          1,
        );
        heights[idx] = hVal;
        rough[idx] = clamp(
          0.85 + (1 - macro) * 0.06 + (fineGrit - 0.5) * 0.07 + hairline * 0.05,
          0.82,
          0.97,
        );

        // Authentic weathered Suzhou yellow-stone palette:
        // warm ochre-taupe (#b4a790), weathered mid taupe (#948772), cool weathered slate (#6d6558)
        const ochreAmt = smoothstep(0.32, 0.76, ochrePatch * 0.65 + strata * 0.35);
        const slateAmt = smoothstep(0.56, 0.86, slatePocket) * 0.56;

        let rCol = 152 + (macro - 0.5) * 32 + (strata - 0.5) * 20 + (medGrain - 0.5) * 15;
        let gCol = 140 + (macro - 0.5) * 29 + (strata - 0.5) * 18 + (medGrain - 0.5) * 14;
        let bCol = 121 + (macro - 0.5) * 24 + (strata - 0.5) * 14 + (medGrain - 0.5) * 11;

        // Blend warm sunlit ochre-taupe mineral wash (#a89a82)
        rCol = rCol * (1 - ochreAmt * 0.52) + 178 * (ochreAmt * 0.52);
        gCol = gCol * (1 - ochreAmt * 0.52) + 163 * (ochreAmt * 0.52);
        bCol = bCol * (1 - ochreAmt * 0.52) + 137 * (ochreAmt * 0.52);

        // Blend cool weathered slate-taupe mineral patches (#645d52)
        rCol = rCol * (1 - slateAmt) + 102 * slateAmt;
        gCol = gCol * (1 - slateAmt) + 96 * slateAmt;
        bCol = bCol * (1 - slateAmt) + 86 * slateAmt;

        // Add crisp granite crystal tooth + weathered low-contrast hairline rock fissure
        const gritDelta = (fineGrit - 0.5) * 15 + micaSpeck * 0.72;
        const crackMul = 1 - hairline * 0.2;
        rCol = (rCol + gritDelta) * crackMul;
        gCol = (gCol + gritDelta * 0.96) * crackMul;
        bCol = (bCol + gritDelta * 0.9) * crackMul;

        // Subtle organic weathered green-grey lichen patches (#89947c / #7b866f)
        const lichenField = periodicFbm(u - 0.17, v + 0.29, 7, 3, 129.3);
        const lichenEdge = periodicValNoise(u, v, 32, 151.7);
        const lichenAmt = smoothstep(0.62, 0.82, lichenField * 0.78 + lichenEdge * 0.22) * 0.34;
        if (lichenAmt > 0.005) {
          rCol = rCol * (1 - lichenAmt) + 124 * lichenAmt;
          gCol = gCol * (1 - lichenAmt) + 136 * lichenAmt;
          bCol = bCol * (1 - lichenAmt) + 110 * lichenAmt;
        }

        const p = idx * 4;
        dData[p] = clamp(Math.round(rCol), 64, 198);
        dData[p + 1] = clamp(Math.round(gCol), 58, 188);
        dData[p + 2] = clamp(Math.round(bCol), 50, 168);
        dData[p + 3] = 255;

        const rv = clamp(Math.round(rough[idx] * 255), 0, 255);
        rData[p] = rv;
        rData[p + 1] = rv;
        rData[p + 2] = rv;
        rData[p + 3] = 255;
      }
    }

    buildSobelNormalData(heights, nData, w, h, 2.45);

    dCtx.putImageData(dImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
  }

  cachedFracturedYellowPbr = {
    map: finalizePbrCanvasTexture(dCanvas, true, 2),
    normalMap: finalizePbrCanvasTexture(nCanvas, false, 2),
    roughnessMap: finalizePbrCanvasTexture(rCanvas, false, 2),
  };
  return cachedFracturedYellowPbr;
}

/**
 * Generates a seamless 512x512 photographic sunlit pale silver-cream Taihu limestone PBR set:
 * weathered pale limestone (#cfd2ca–#e4e4dc), delicate karst water-eroded micro-pockmarks (涡洞/皱),
 * pale calcite mineral streaks, matte mineral roughness (0.84–0.92), and crisp balanced micro-normals.
 */
function getSunlitTaihuLimestoneTextureSet(): ProceduralRockPbr {
  if (cachedTaihuLimestonePbr) return cachedTaihuLimestonePbr;

  const w = 512;
  const h = 512;
  const heights = new Float32Array(w * h);
  const rough = new Float32Array(w * h);

  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const dCanvas = makeCanvas();
  const nCanvas = makeCanvas();
  const rCanvas = makeCanvas();
  const dCtx = dCanvas.getContext('2d');
  const nCtx = nCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');

  if (dCtx && nCtx && rCtx) {
    const dImg = dCtx.createImageData(w, h);
    const nImg = nCtx.createImageData(w, h);
    const rImg = rCtx.createImageData(w, h);
    const dData = dImg.data;
    const nData = nImg.data;
    const rData = rImg.data;

    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const idx = y * w + x;

        // Softly warped weathered limestone clouding + dissolved karst micro-pockmarks
        const macro = periodicFbm(u, v, 5, 4, 3.7);
        const wu = u + (macro - 0.5) * 0.14;
        const wv = v - (periodicFbm(u, v, 5, 3, 19.3) - 0.5) * 0.14;

        // Subtle karst water-dissolved micro-dimples (adds crisp pale-limestone pockmark tooth without coal mud)
        const pitNoise1 = periodicFbm(wu, wv, 9, 3, 27.1);
        const pitNoise2 = periodicFbm(wu * 1.4, wv * 1.4, 18, 2, 59.4);
        const pit1 = smoothstep(0.64, 0.88, 1 - Math.abs(pitNoise1 - 0.5) * 2.2);
        const pit2 = smoothstep(0.68, 0.92, 1 - Math.abs(pitNoise2 - 0.5) * 2.4);
        const pit = clamp(pit1 * 0.58 + pit2 * 0.42, 0, 1);

        // Pale chalky calcite streaks & fine porous limestone mineral grain
        const calciteField = 1 - Math.abs(periodicFbm(wu * 0.9, wv * 1.35, 6, 3, 81.2) - 0.5) * 2;
        const calcite = smoothstep(0.72, 0.96, calciteField);
        const grain = periodicValNoise(u, v, 48, 33.9);
        const micro = periodicValNoise(u, v, 112, 67.5);
        const lichen = periodicFbm(u + 0.23, v - 0.17, 10, 3, 103.8);

        const hVal = clamp(
          0.58 +
            (macro - 0.5) * 0.34 -
            pit * 0.24 +
            calcite * 0.08 +
            (grain - 0.5) * 0.12 +
            (micro - 0.5) * 0.05,
          0,
          1,
        );
        heights[idx] = hVal;
        rough[idx] = clamp(0.84 + pit * 0.065 + (1 - macro) * 0.03 + (grain - 0.5) * 0.04, 0.84, 0.93);

        // Weathered sunlit silver-cream Taihu limestone (#b8bcb4–#cfd2c9) — balanced tone avoiding chalk glare
        const baseLum =
          196 +
          (macro - 0.5) * 26 -
          pit * 34 +
          calcite * 11 +
          (grain - 0.5) * 13 +
          (micro - 0.5) * 6;

        let rCol = baseLum * 0.994;
        let gCol = baseLum * 1.002;
        let bCol = baseLum * 0.974;

        // Crisp cool weathered mineral tint inside dissolved karst micro-dimples & fissures
        if (pit > 0.05) {
          const pCool = pit * 0.18;
          rCol *= 1 - pCool * 0.42;
          gCol *= 1 - pCool * 0.22;
          bCol *= 1 + pCool * 0.06;
        }

        // Delicate weathered pale grey-green lichen flecks on dry exposed shoulders
        if (lichen > 0.66 && pit < 0.32) {
          const lf = clamp((lichen - 0.66) * 0.85, 0, 0.26);
          rCol = rCol * (1 - lf) + 158 * lf;
          gCol = gCol * (1 - lf) + 168 * lf;
          bCol = bCol * (1 - lf) + 146 * lf;
        }

        const p = idx * 4;
        dData[p] = clamp(Math.round(rCol), 116, 214);
        dData[p + 1] = clamp(Math.round(gCol), 119, 216);
        dData[p + 2] = clamp(Math.round(bCol), 114, 210);
        dData[p + 3] = 255;

        const rv = clamp(Math.round(rough[idx] * 255), 0, 255);
        rData[p] = rv;
        rData[p + 1] = rv;
        rData[p + 2] = rv;
        rData[p + 3] = 255;
      }
    }

    buildSobelNormalData(heights, nData, w, h, 2.85);

    dCtx.putImageData(dImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
  }

  cachedTaihuLimestonePbr = {
    map: finalizePbrCanvasTexture(dCanvas, true, 2),
    normalMap: finalizePbrCanvasTexture(nCanvas, false, 2),
    roughnessMap: finalizePbrCanvasTexture(rCanvas, false, 2),
  };
  return cachedTaihuLimestonePbr;
}

function createVolumetricRockMaterial(
  style: StoneStyle,
  helpers: VolumetricRockeryHelpers,
): THREE.MeshStandardMaterial {
  if (style === 'yellow') {
    const yellowTex = getFracturedYellowStoneTextureSet();
    return helpers.markWettable(
      new THREE.MeshStandardMaterial({
        map: yellowTex.map,
        normalMap: yellowTex.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: yellowTex.roughnessMap,
        color: 0xf2ede4,
        roughness: 0.91,
        metalness: 0.015,
        vertexColors: true,
      }),
      0.24,
    );
  }

  const taihuTex = getSunlitTaihuLimestoneTextureSet();
  return helpers.markWettable(
    new THREE.MeshStandardMaterial({
      map: taihuTex.map,
      normalMap: taihuTex.normalMap,
      normalScale: new THREE.Vector2(1.18, 1.18),
      roughnessMap: taihuTex.roughnessMap,
      color: 0xf0f1ec,
      roughness: 0.9,
      metalness: 0.01,
      vertexColors: true,
    }),
    0.22,
  );
}

// ============================================================================
// Public Builder & Disposal API
// ============================================================================

export function buildVolumetricRockeryGroup(
  el: GardenElement,
  variant: RockeryVariant,
  helpers: VolumetricRockeryHelpers,
): THREE.Group {
  const parts = createRockeryStructuralContainer();
  const isYellow = el.rockeryType === '黄石' || variant === 'yellow_hill';
  const style: StoneStyle = isYellow ? 'yellow' : 'taihu';
  const seedBucket = hashSeedBucket(el, 5);

  const rockMat = createVolumetricRockMaterial(style, helpers);
  const snowMat = helpers.createSnowMaterial();

  if (el.visualVariant === 'labyrinth_grotto') {
    // Stacked 2-tier Lion Grove porous Taihu karst labyrinth with intersecting caves & upper stone bridge
    const bridgeMat = helpers.createStoneMaterial(0xbac1c5);
    const bridgeMesh = new THREE.Mesh(getLabyrinthBridgeAndStepsGeometry(seedBucket), bridgeMat);
    parts.foundation.add(bridgeMesh);

    const rockGeo = getLabyrinthGrottoGeometry(seedBucket, style);
    const rockMesh = new THREE.Mesh(rockGeo, rockMat);
    parts.timber.add(rockMesh);

    const snowGeo = getCachedSnowGeometry(
      `snow_labyrinth_grotto_${style}_${seedBucket}`,
      rockGeo,
      2.45,
      0.58,
      0.56,
      0.038,
    );
    const snowMesh = new THREE.Mesh(snowGeo, snowMat);
    snowMesh.userData.winterSnow = true;
    snowMesh.visible = false;
    parts.roof.add(snowMesh);
  } else if (variant === 'taihu_peak') {
    const spireText = `${el.name ?? ''}${el.label ?? ''}${el.plaqueText ?? ''}`;
    const isHeroSpire = /冠云|瑞云|庆云|峰|奇石/.test(spireText);
    const isCanonicalGuanyun = /冠云/.test(spireText);

    if (isHeroSpire) {
      // 1. Refined compact octagonal carved stone plinth + natural mossy limestone anchor collar
      const pedMat = helpers.createStoneMaterial(0xd4d8d5);
      const pedMesh = new THREE.Mesh(getGuanyunPedestalGeometry(), pedMat);
      parts.foundation.add(pedMesh);

      const collarMesh = new THREE.Mesh(getGuanyunCollarGeometry(seedBucket, style), rockMat);
      parts.foundation.add(collarMesh);

      // 2. Ultra-slender sculptural hero spire (height ~4.9m, pinched waist ~0.95m, 6 crisp sky-windows)
      const rockGeo = getGuanyunSpireGeometry(seedBucket, style, isCanonicalGuanyun);
      const rockMesh = new THREE.Mesh(rockGeo, rockMat);
      parts.timber.add(rockMesh);

      // 3. Conforming winter snow mantle on upper cloud crest & overhanging shoulders
      const snowGeo = getCachedSnowGeometry(
        `snow_guanyun_${style}_${isCanonicalGuanyun ? 'canonical' : seedBucket}`,
        rockGeo,
        2.55,
        0.56,
        0.48,
        0.036,
      );
      const snowMesh = new THREE.Mesh(snowGeo, snowMat);
      snowMesh.userData.winterSnow = true;
      snowMesh.visible = false;
      parts.roof.add(snowMesh);
    } else {
      // 1. Chamfered 3-tier octagonal Qing-stone Xumi pedestal (须弥座)
      const pedMat = helpers.createStoneMaterial(0xd2d6d4);
      const pedMesh = new THREE.Mesh(getTaihuPedestalGeometry(), pedMat);
      parts.foundation.add(pedMesh);

      // 2. Volumetric 3D Surface-Nets karst peak with 5 curved through-tunnels
      const rockGeo = getTaihuPeakGeometry(seedBucket, style);
      const rockMesh = new THREE.Mesh(rockGeo, rockMat);
      parts.timber.add(rockMesh);

      // 3. Conforming winter snow mantle on upper karst crest & shoulders
      const snowGeo = getCachedSnowGeometry(
        `snow_taihu_peak_${style}_${seedBucket}`,
        rockGeo,
        1.95,
        0.56,
        0.48,
        0.036,
      );
      const snowMesh = new THREE.Mesh(snowGeo, snowMat);
      snowMesh.userData.winterSnow = true;
      snowMesh.visible = false;
      parts.roof.add(snowMesh);
    }
  } else if (variant === 'yellow_hill') {
    // 1. Embedded weathered stone steps ascending the front mountain gorge
    const stepMat = helpers.createStoneMaterial(0xb9b09f);
    const stepMesh = new THREE.Mesh(getYellowHillStepsGeometry(seedBucket), stepMat);
    parts.foundation.add(stepMesh);

    // 2. Volumetric 3D stratified & cleaved Yellow Stone cliff formation
    const rockGeo = getYellowHillGeometry(seedBucket);
    const rockMesh = new THREE.Mesh(rockGeo, rockMat);
    parts.timber.add(rockMesh);

    // 3. Conforming winter snow mantle on terraced ledges & crag summit (inset perimeter, zero slope spikes)
    const snowGeo = getCachedSnowGeometry(
      `snow_yellow_hill_${seedBucket}`,
      rockGeo,
      1.32,
      0.64,
      0.4,
      0.032,
    );
    const snowMesh = new THREE.Mesh(snowGeo, snowMat);
    snowMesh.userData.winterSnow = true;
    snowMesh.visible = false;
    parts.roof.add(snowMesh);
  } else if (variant === 'cave') {
    // 1. Paved Qing-stone cave floor flagstones
    const floorMat = helpers.createStoneMaterial(0xb7bec2);
    const floorMesh = new THREE.Mesh(getCaveFloorGeometry(seedBucket), floorMat);
    parts.foundation.add(floorMesh);

    // 2. Continuous vaulted organic 3D limestone grotto with 3 side peering apertures
    const rockGeo = getCaveGeometry(seedBucket, style);
    const rockMesh = new THREE.Mesh(rockGeo, rockMat);
    parts.timber.add(rockMesh);

    // 3. Conforming winter snow mantle on exterior brow & summit crag (skipping interior ceiling!)
    const snowGeo = getCachedSnowGeometry(
      `snow_cave_${style}_${seedBucket}`,
      rockGeo,
      2.25,
      0.58,
      0.58,
      0.038,
    );
    const snowMesh = new THREE.Mesh(snowGeo, snowMat);
    snowMesh.userData.winterSnow = true;
    snowMesh.visible = false;
    parts.roof.add(snowMesh);
  } else {
    // 'scatter': Asymmetric 4-stone rooted volumetric composition (主石 + 辅石 + 蹲石 + 卧石)
    const rockGeo = getScatterGeometry(seedBucket, style);
    const rockMesh = new THREE.Mesh(rockGeo, rockMat);
    parts.timber.add(rockMesh);

    const snowGeo = getCachedSnowGeometry(
      `snow_scatter_${style}_${seedBucket}`,
      rockGeo,
      0.32,
      0.62,
      0.46,
      0.026,
    );
    const snowMesh = new THREE.Mesh(snowGeo, snowMat);
    snowMesh.userData.winterSnow = true;
    snowMesh.visible = false;
    parts.roof.add(snowMesh);
  }

  parts.root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  return parts.root;
}

export function disposeVolumetricRockeryCache(): void {
  for (const geo of rockeryGeoCache.values()) geo.dispose();
  rockeryGeoCache.clear();

  for (const geo of snowGeoCache.values()) geo.dispose();
  snowGeoCache.clear();

  for (const geo of foundationGeoCache.values()) geo.dispose();
  foundationGeoCache.clear();

  for (const geo of shorelineBoulderCache.values()) geo.dispose();
  shorelineBoulderCache.clear();

  if (cachedFracturedYellowPbr) {
    cachedFracturedYellowPbr.map.dispose();
    cachedFracturedYellowPbr.normalMap.dispose();
    cachedFracturedYellowPbr.roughnessMap.dispose();
    cachedFracturedYellowPbr = null;
  }

  if (cachedTaihuLimestonePbr) {
    cachedTaihuLimestonePbr.map.dispose();
    cachedTaihuLimestonePbr.normalMap.dispose();
    cachedTaihuLimestonePbr.roughnessMap.dispose();
    cachedTaihuLimestonePbr = null;
  }
}
