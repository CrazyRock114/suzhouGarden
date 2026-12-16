import * as THREE from 'three';
import type {
  AtmosphereState,
  ElementKind,
  GardenElement,
  LatticePattern,
  RoofStyle,
  Season,
  TimberFinish,
} from '../types/blueprint';
import { ELEMENT_CATALOG_BY_KIND } from './elementCatalog';

export type StructuralPartName = 'roof' | 'timber' | 'lattice' | 'foundation';

// ============================================================================
// Shared Procedural Canvas Textures & Material Helpers (Cached)
// ============================================================================

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCachedTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeatX?: number; repeatY?: number; srgb?: boolean },
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (opts?.repeatX || opts?.repeatY) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.colorSpace = opts?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Dark charcoal-slate Suzhou roof tiles (黛瓦) with semi-cylindrical ribbing */
export function getTileTexture(): THREE.CanvasTexture {
  return makeCachedTexture(
    'suzhou_roof_tile',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#2d3740';
      ctx.fillRect(0, 0, w, h);

      // Vertical cylindrical tile channels
      const cols = 16;
      const colW = w / cols;
      for (let i = 0; i < cols; i++) {
        const x = i * colW;
        const grad = ctx.createLinearGradient(x, 0, x + colW, 0);
        grad.addColorStop(0, '#1e252c');
        grad.addColorStop(0.28, '#3d4a56');
        grad.addColorStop(0.55, '#465460');
        grad.addColorStop(0.85, '#252e36');
        grad.addColorStop(1, '#181e24');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, colW, h);
      }

      // Horizontal overlapping tile drips
      const rows = 12;
      const rowH = h / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        ctx.fillStyle = 'rgba(12, 16, 20, 0.45)';
        ctx.fillRect(0, y, w, 2);
        ctx.fillStyle = 'rgba(130, 148, 162, 0.14)';
        ctx.fillRect(0, y + 2, w, 1.5);
      }

      // Subtle moss / mineral patina speckles
      for (let i = 0; i < 160; i++) {
        const px = ((i * 73) % w);
        const py = ((i * 137) % h);
        ctx.fillStyle =
          i % 3 === 0 ? 'rgba(84, 102, 86, 0.09)' : 'rgba(210, 220, 226, 0.05)';
        ctx.fillRect(px, py, 3, 2);
      }
    },
    { repeatX: 3, repeatY: 2 },
  );
}

/** Whitewashed Jiangnan lime plaster wall (粉墙) with subtle trowel texture */
export function getPlasterTexture(): THREE.CanvasTexture {
  return makeCachedTexture(
    'suzhou_white_plaster',
    256,
    256,
    (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#e8e2d5');
      bg.addColorStop(0.15, '#f4f0e6');
      bg.addColorStop(0.85, '#f2ede3');
      bg.addColorStop(1, '#dcd5c6');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle lime wash clouds & rainwater vertical patina
      for (let i = 0; i < 120; i++) {
        const x = (i * 59) % w;
        const y = (i * 97) % h;
        const rad = 10 + (i % 24);
        ctx.fillStyle =
          i % 2 === 0 ? 'rgba(255,253,248,0.16)' : 'rgba(170,162,148,0.06)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 24; i++) {
        const x = (i * 43) % w;
        ctx.fillStyle = 'rgba(130, 126, 118, 0.045)';
        ctx.fillRect(x, 0, 4 + (i % 6), 44 + (i % 50));
      }
    },
    { repeatX: 1, repeatY: 1 },
  );
}

/** Jinshan Qing-stone granite texture (金山青石) */
export function getQingStoneTexture(): THREE.CanvasTexture {
  return makeCachedTexture(
    'suzhou_qing_stone',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8b9194';
      ctx.fillRect(0, 0, w, h);

      // Ashlar stone blocks
      const rows = 4;
      const rowH = h / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        const offset = (r % 2) * 48;
        for (let c = -1; c < 4; c++) {
          const x = c * 96 + offset;
          const shade = 128 + ((r * 13 + c * 7) % 18);
          ctx.fillStyle = `rgb(${shade - 4}, ${shade}, ${shade + 3})`;
          ctx.fillRect(x + 1.5, y + 1.5, 93, rowH - 3);
        }
        ctx.fillStyle = 'rgba(42, 48, 52, 0.45)';
        ctx.fillRect(0, y, w, 2);
      }

      // Fine granite grain
      for (let i = 0; i < 420; i++) {
        const px = (i * 83) % w;
        const py = (i * 149) % h;
        ctx.fillStyle =
          i % 2 === 0 ? 'rgba(240,244,246,0.12)' : 'rgba(50,55,58,0.14)';
        ctx.fillRect(px, py, 2, 2);
      }
    },
    { repeatX: 2, repeatY: 1 },
  );
}

/** Translucent Xuan-paper lattice door/window texture for all 5 classical motifs */
export function getLatticeTexture(
  pattern: LatticePattern,
  transparentBg = false,
): THREE.CanvasTexture {
  const key = `lattice_${pattern}_${transparentBg ? 'open' : 'paper'}`;
  return makeCachedTexture(key, 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (!transparentBg) {
      // Warm Xuan window paper / subtle interior sheen
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ebe3d0');
      g.addColorStop(1, '#ddd2ba');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    const stroke = transparentBg ? '#3c3e42' : '#4a2e20';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = transparentBg ? 7 : 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer frame
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.lineWidth = transparentBg ? 5 : 4.5;

    if (pattern === 'ice_crack') {
      // 冰裂纹 — organic polygonal cracked-ice shards
      const pts: [number, number][] = [
        [8, 8], [128, 8], [248, 8],
        [8, 128], [94, 72], [176, 86], [248, 128],
        [68, 184], [156, 170], [218, 198],
        [8, 248], [122, 248], [248, 248],
      ];
      const edges: [number, number][] = [
        [0, 4], [1, 4], [1, 5], [2, 5],
        [3, 4], [4, 5], [5, 6],
        [3, 7], [4, 7], [4, 8], [5, 8], [5, 9], [6, 9],
        [7, 8], [8, 9],
        [7, 10], [7, 11], [8, 11], [8, 12], [9, 12],
      ];
      ctx.beginPath();
      for (const [a, b] of edges) {
        ctx.moveTo(pts[a][0], pts[a][1]);
        ctx.lineTo(pts[b][0], pts[b][1]);
      }
      ctx.stroke();
    } else if (pattern === 'begonia') {
      // 海棠纹 — four-lobed interlocking begonia flower
      const cx = w / 2;
      const cy = h / 2;
      const r = 46;
      const offsets: [number, number][] = [
        [cx - 32, cy],
        [cx + 32, cy],
        [cx, cy - 32],
        [cx, cy + 32],
      ];
      for (const [ox, oy] of offsets) {
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Corner braces
      ctx.beginPath();
      ctx.moveTo(8, cy); ctx.lineTo(cx - 78, cy);
      ctx.moveTo(w - 8, cy); ctx.lineTo(cx + 78, cy);
      ctx.moveTo(cx, 8); ctx.lineTo(cx, cy - 78);
      ctx.moveTo(cx, h - 8); ctx.lineTo(cx, cy + 78);
      ctx.stroke();
    } else if (pattern === 'swastika') {
      // 万字纹 — continuous fretwork grid
      const step = 60;
      for (let gx = 20; gx <= 200; gx += step) {
        for (let gy = 20; gy <= 200; gy += step) {
          const cx = gx + 18;
          const cy = gy + 18;
          const s = 18;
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
      // 八角锦 — concentric octagon + radiating ribs
      const cx = w / 2;
      const cy = h / 2;
      for (const rad of [42, 86]) {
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
        ctx.moveTo(cx + Math.cos(ang) * 42, cy + Math.sin(ang) * 42);
        ctx.lineTo(cx + Math.cos(ang) * 116, cy + Math.sin(ang) * 116);
        ctx.stroke();
      }
    } else {
      // 菱花纹 (rhombus) — classical floral diamond lattice
      const step = 48;
      for (let x = 8; x <= w - 8; x += step) {
        for (let y = 8; y <= h - 8; y += step) {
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
      ctx.moveTo(8, h / 2); ctx.lineTo(w - 8, h / 2);
      ctx.moveTo(w / 2, 8); ctx.lineTo(w / 2, h - 8);
      ctx.stroke();
    }
  });
}

/** Dynamic Calligraphy Plaque Texture (匾额) rendered onto dark lacquered wood */
export function getPlaqueTexture(text: string): THREE.CanvasTexture {
  const clean = text.trim().slice(0, 10) || '清风雅集';
  return makeCachedTexture(`plaque_${clean}`, 512, 192, (ctx, w, h) => {
    // Deep lacquered ink-chestnut board
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1e1612');
    bg.addColorStop(0.5, '#2b1e16');
    bg.addColorStop(1, '#17110d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Antique gilded double frame
    ctx.strokeStyle = '#c89e52';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = 'rgba(212, 174, 98, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    // Corner cloud brackets
    const corners: [number, number][] = [
      [22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22],
    ];
    ctx.fillStyle = '#c89e52';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Calligraphy text
    const len = clean.length;
    const fontSize = len <= 3 ? 86 : len <= 5 ? 70 : len <= 7 ? 54 : 42;
    ctx.font = `700 ${fontSize}px "Noto Serif SC", "Songti SC", "STSong", "KaiTi", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Subtle engraved gold shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillText(clean, w / 2 + 2, h / 2 + 4);
    ctx.fillStyle = '#ebd08d';
    ctx.fillText(clean, w / 2, h / 2 + 1);

    // Tiny cinnabar red collector's seal stamp on the left
    ctx.fillStyle = '#a9382c';
    ctx.fillRect(34, h / 2 - 22, 22, 44);
    ctx.strokeStyle = '#f5e7c9';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, h / 2 - 20, 18, 40);
    ctx.fillStyle = '#f5e7c9';
    ctx.font = '700 13px "Noto Serif SC", serif';
    ctx.fillText('苏', 45, h / 2 - 8);
    ctx.fillText('园', 45, h / 2 + 10);
  });
}

// ============================================================================
// Timber & Material Palette
// ============================================================================

const TIMBER_HEX: Record<TimberFinish, number> = {
  chestnut: 0x4b2c1e, // 栗壳色
  vermilion: 0x8e2c22, // 朱红漆
  nanmu: 0x8d6741, // 楠木原色
};

function createTimberMaterial(finish: TimberFinish = 'chestnut'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: TIMBER_HEX[finish],
    roughness: 0.62,
    metalness: 0.04,
  });
}

function createRoofTileMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: getTileTexture(),
    color: 0xd9e1e6,
    roughness: 0.78,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
}

function createRidgeMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x262f36,
    roughness: 0.7,
    metalness: 0.06,
  });
}

function createPlasterMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: getPlasterTexture(),
    color: 0xfaf7f0,
    roughness: 0.9,
    metalness: 0.0,
  });
}

function createStoneMaterial(tint = 0xd2d6d8): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: getQingStoneTexture(),
    color: tint,
    roughness: 0.85,
    metalness: 0.03,
  });
}

function createSnowMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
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

// ============================================================================
// Structural Sub-Group Helpers (For Single-Building Dissection!)
// ============================================================================

interface StructuralGroups {
  root: THREE.Group;
  roof: THREE.Group;
  timber: THREE.Group;
  lattice: THREE.Group;
  foundation: THREE.Group;
}

function createStructuralContainer(): StructuralGroups {
  const root = new THREE.Group();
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

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

// ============================================================================
// Procedural Suzhou Curved Roofs (飞檐翘角: 歇山 / 硬山 / 卷棚 / 攒尖)
// ============================================================================

/**
 * Generates a curved Suzhou rectangular hip/gable or rolled roof with genuine
 * concave catenary slopes AND upturned flying eave corners (嫩戗发戗)!
 */
function buildCurvedRectRoof(
  roofGroup: THREE.Group,
  width: number,
  depth: number,
  height: number,
  baseY: number,
  style: RoofStyle,
  plasterMat: THREE.MeshStandardMaterial,
  timberMat: THREE.MeshStandardMaterial,
) {
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const segX = 20;
  const segZ = 16;
  const halfW = width / 2;
  const halfD = depth / 2;

  const isJuanpeng = style === 'juanpeng';
  const isYingshan = style === 'yingshan';
  const isZuanjian = style === 'zuanjian';

  // Ridge half-length (0 for pyramid/zuanjian, full width for yingshan, partial for xieshan/juanpeng)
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

      // Distance fraction from ridge spine (0 at ridge, 1 at eave)
      let t: number;
      if (isYingshan) {
        t = nz;
      } else if (isZuanjian) {
        t = Math.max(nx, nz);
      } else {
        // Hip-and-gable (xieshan) or rolled-eave (juanpeng)
        const dxPastRidge = Math.max(0, Math.abs(x) - ridgeHalfX * scaleXZ);
        const hipSpan = Math.max(0.001, hw - ridgeHalfX * scaleXZ);
        const tx = dxPastRidge / hipSpan;
        t = Math.max(nz, tx * (isJuanpeng ? 0.72 : 0.96));
      }

      // Concave Jiangnan roof curve (举折)
      let y: number;
      if (isJuanpeng) {
        // Soft rounded roll at crest transitioning into gentle concave sweep
        const crestRoll = Math.cos(t * Math.PI * 0.5);
        y = height * Math.pow(crestRoll, 1.35);
      } else {
        y = height * Math.pow(Math.max(0, 1 - t), 1.55);
      }

      // Upturned flying eave corners (飞檐翘角 / 嫩戗发戗)
      const cornerFactor = Math.pow(nx, 2.6) * Math.pow(nz, 2.4);
      const eaveCurl = Math.pow(t, 4.0) * 0.08 * height;
      const flyingLift = cornerFactor * (isYingshan ? 0.22 : 0.44) * height + eaveCurl;

      pos.setY(i, baseY + y + flyingLift + yLift);
    }

    geom.computeVertexNormals();
    return geom;
  };

  const roofMesh = new THREE.Mesh(buildRoofGeometry(0), tileMat);
  roofGroup.add(roofMesh);

  // Subtle soffit (wooden ceiling panel under roof)
  const soffit = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.88, 0.07, depth * 0.88),
    timberMat,
  );
  soffit.position.y = baseY + 0.03;
  roofGroup.add(soffit);

  // Winter snow cap overlay (hidden unless season === 'winter')
  const snowCap = new THREE.Mesh(buildRoofGeometry(0.045, 0.96), snowMat);
  snowCap.userData.winterSnow = true;
  snowCap.visible = false;
  roofGroup.add(snowCap);

  // Main ridge (正脊) + upturned ridge-end finials (吻兽/翘角脊吻)
  if (!isJuanpeng && !isZuanjian) {
    const ridgeLen = ridgeHalfX * 2 + 0.14;
    const mainRidge = new THREE.Mesh(
      new THREE.BoxGeometry(ridgeLen, 0.17, 0.15),
      ridgeMat,
    );
    mainRidge.position.set(0, baseY + height + 0.06, 0);
    roofGroup.add(mainRidge);

    // Decorative hollow brick filigree strip along top of ridge (花脊)
    const ridgeCrest = new THREE.Mesh(
      new THREE.BoxGeometry(ridgeLen * 0.92, 0.07, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x3b4650, roughness: 0.72 }),
    );
    ridgeCrest.position.set(0, baseY + height + 0.17, 0);
    roofGroup.add(ridgeCrest);

    // Left & right upturned Chiwen / ridge ornaments (吻兽)
    for (const dir of [-1, 1]) {
      const finial = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.34, 5),
        ridgeMat,
      );
      finial.position.set(dir * (ridgeHalfX + 0.06), baseY + height + 0.2, 0);
      finial.rotation.z = -dir * 0.38;
      roofGroup.add(finial);
    }
  } else if (isZuanjian) {
    // Central ceramic lotus/gourd finial (宝顶)
    const baodingBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.16, 0.14, 8),
      ridgeMat,
    );
    baodingBase.position.y = baseY + height + 0.07;
    const baodingBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      ridgeMat,
    );
    baodingBall.position.y = baseY + height + 0.21;
    const baodingSpire = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.22, 8),
      ridgeMat,
    );
    baodingSpire.position.y = baseY + height + 0.36;
    roofGroup.add(baodingBase, baodingBall, baodingSpire);
  }

  // Sweeping corner hip ridges (垂脊/戗脊) with upturned tips
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  const cornerLiftY = (isYingshan ? 0.22 : 0.44) * height + 0.08 * height;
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
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.28, 5), ridgeMat);
    tip.position.set(endX + sx * 0.05, endY + 0.09, endZ + sz * 0.05);
    tip.rotation.z = -sx * 0.55;
    tip.rotation.x = sz * 0.55;
    roofGroup.add(tip);
  }

  // Gable triangles (山花板) for xieshan and stepped fire-gable walls (马头墙) for yingshan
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
      shan.position.set(
        dir * ridgeHalfX - (dir > 0 ? 0.04 : 0.04),
        baseY + height * 0.44,
        0,
      );
      roofGroup.add(shan);
    }
  }
}

/**
 * Generates an N-sided polygonal Suzhou Zuanjian (攒尖顶) roof (hexagonal or square)
 * with curved concave facets and sharply upturned flying corners!
 */
function buildPolygonalZuanjianRoof(
  roofGroup: THREE.Group,
  sides: number,
  radius: number,
  height: number,
  baseY: number,
  timberMat: THREE.MeshStandardMaterial,
) {
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const buildPolygonRoofGeo = (yOffset: number, radScale = 1.0): THREE.BufferGeometry => {
    const radialSegs = 10;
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
        const t = ri / radialSegs; // 0 = apex, 1 = eave
        for (let ei = 0; ei <= edgeSubdivs; ei++) {
          const u = ei / edgeSubdivs; // 0..1 across facet edge
          const x0 = Math.cos(a0) * rMax * t;
          const z0 = Math.sin(a0) * rMax * t;
          const x1 = Math.cos(a1) * rMax * t;
          const z1 = Math.sin(a1) * rMax * t;

          const x = x0 + (x1 - x0) * u;
          const z = z0 + (z1 - z0) * u;

          // Edge corner proximity (1 at corners u=0 or u=1, 0 at facet center u=0.5)
          const cornerProximity = Math.abs(u * 2 - 1);
          const concaveY = height * Math.pow(1 - t, 1.62);
          const flyingLift =
            Math.pow(t, 2.7) * Math.pow(cornerProximity, 2.1) * height * 0.42 +
            Math.pow(t, 3.8) * height * 0.08;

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

  // Winter snow cover
  const snow = new THREE.Mesh(buildPolygonRoofGeo(0.04, 0.96), snowMat);
  snow.userData.winterSnow = true;
  snow.visible = false;
  roofGroup.add(snow);

  // Underside coffered ceiling (藻井)
  const soffit = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.72, radius * 0.74, 0.08, sides),
    timberMat,
  );
  soffit.position.y = baseY + 0.04;
  soffit.rotation.y = Math.PI / sides;
  roofGroup.add(soffit);

  // Curved corner ridges + upturned eaves finials
  for (let s = 0; s < sides; s++) {
    const ang = (s / sides) * Math.PI * 2 + Math.PI / sides;
    const ex = Math.cos(ang) * radius;
    const ez = Math.sin(ang) * radius;
    const liftY = baseY + height * 0.5;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, baseY + height + 0.04, 0),
      new THREE.Vector3(ex * 0.55, baseY + height * 0.34, ez * 0.55),
      new THREE.Vector3(ex * 1.03, liftY, ez * 1.03),
    );
    const ridge = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 10, 0.044, 6, false),
      ridgeMat,
    );
    roofGroup.add(ridge);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.25, 5), ridgeMat);
    tip.position.set(ex * 1.07, liftY + 0.1, ez * 1.07);
    tip.lookAt(ex * 1.5, liftY + 0.6, ez * 1.5);
    tip.rotateX(Math.PI / 2);
    roofGroup.add(tip);
  }

  // Central gourd/lotus finial (宝顶)
  const finialStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.16, 0.18, 10),
    ridgeMat,
  );
  finialStem.position.y = baseY + height + 0.08;
  const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), ridgeMat);
  finialOrb.position.y = baseY + height + 0.24;
  const finialTip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 8), ridgeMat);
  finialTip.position.y = baseY + height + 0.4;
  roofGroup.add(finialStem, finialOrb, finialTip);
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
    new THREE.CylinderGeometry(radius * 1.35, radius * 1.58, 0.16, 10),
    stoneMat,
  );
  plinth.position.set(x, baseY + 0.08, z);
  foundationGroup.add(plinth);

  const col = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.94, radius, height - 0.16, 10),
    timberMat,
  );
  col.position.set(x, baseY + 0.16 + (height - 0.16) / 2, z);
  timberGroup.add(col);
}

/** Calligraphy Plaque (匾额) hung beneath front eave beam */
function addPlaqueBoard(
  timberGroup: THREE.Group,
  text: string | undefined,
  x: number,
  y: number,
  z: number,
  width = 1.45,
  height = 0.52,
  rotY = 0,
) {
  if (!text || !text.trim()) return;
  const tex = getPlaqueTexture(text);
  const boardMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.42,
    metalness: 0.15,
  });
  const backMat = new THREE.MeshStandardMaterial({
    color: 0x241913,
    roughness: 0.7,
  });
  const materials = [backMat, backMat, backMat, backMat, boardMat, backMat];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.06), materials);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  // Slight downward tilt (10 deg) just like real Jiangnan plaques so viewers below read easily!
  mesh.rotation.x = 0.16;
  timberGroup.add(mesh);
}

/** Hanging red-gold Jiangnan eave lantern (宫灯) that illuminates warmly at night */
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

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), frameMat);
  cord.position.y = -0.11;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.06, 6), frameMat);
  cap.position.y = -0.23;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.24, 6), glowMat);
  body.position.y = -0.37;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.05, 6), frameMat);
  base.position.y = -0.5;
  const tassel = new THREE.Mesh(
    new THREE.ConeGeometry(0.025, 0.12, 6),
    new THREE.MeshStandardMaterial({ color: 0xa9382c, roughness: 0.7 }),
  );
  tassel.position.y = -0.58;
  tassel.rotation.x = Math.PI;

  g.add(cord, cap, body, base, tassel);
  timberGroup.add(g);
}

/** Classic Jiangnan curved Meirenkao / Wuwangkao bench railing (美人靠/吴王靠) */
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

  // Seat plank
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, len), timberMat);
  seat.position.set(0, 0.42, 0);
  seg.add(seat);

  // Curved outward-leaning backrest bar (鹅颈靠背)
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, len), timberMat);
  backRail.position.set(0.18, 0.84, 0);
  seg.add(backRail);

  const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len), timberMat);
  midRail.position.set(0.13, 0.62, 0);
  seg.add(midRail);

  // Slanted backrest balusters
  const posts = Math.max(2, Math.round(len / 0.45));
  for (let i = 0; i <= posts; i++) {
    const pz = -len / 2 + (i / posts) * len;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), timberMat);
    leg.position.set(0, 0.21, pz);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.46, 0.045), timberMat);
    strut.position.set(0.12, 0.63, pz);
    strut.rotation.z = -0.34;
    seg.add(leg, strut);
  }
  timberGroup.add(seg);
}

/** Lattice door/window wall panel with glowing Xuan paper backing at night */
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
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  // Lower solid wooden skirt board (裙板)
  const skirtH = height * 0.28;
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(width, skirtH, 0.08),
    timberMat,
  );
  skirt.position.y = -height / 2 + skirtH / 2;
  g.add(skirt);

  // Upper intricate lattice glazing (格心)
  const latH = height - skirtH;
  const latTex = getLatticeTexture(pattern, false);
  const latMat = new THREE.MeshStandardMaterial({
    map: latTex,
    roughness: 0.72,
    emissive: new THREE.Color(0xffb562),
    emissiveIntensity: 0.0,
  });
  latMat.userData.windowGlow = true;

  const latMesh = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, latH - 0.06, 0.05), latMat);
  latMesh.position.y = -height / 2 + skirtH + latH / 2;
  g.add(latMesh);

  // Outer timber stile frame
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, 0.09), timberMat);
  topBar.position.y = height / 2 - 0.035;
  const midBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.09), timberMat);
  midBar.position.y = -height / 2 + skirtH;
  g.add(topBar, midBar);

  latticeGroup.add(g);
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
    hasMeirenkao?: boolean;
    stonePiers?: boolean;
    doubleStory?: boolean;
  } = {},
): THREE.Group {
  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const roofStyle = el.roofStyle ?? catalog.defaultRoofStyle ?? 'xieshan';
  const timberFinish = el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut';
  const latticePattern = el.latticePattern ?? catalog.defaultLatticePattern ?? 'rhombus';

  const timberMat = createTimberMaterial(timberFinish);
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();

  const plinthH = opts.stonePiers ? 0.55 : opts.isStudy ? 0.36 : 0.48;

  // --- FOUNDATION ---
  if (opts.stonePiers) {
    // Waterside lounge: half on shore, half supported by stone piers in water
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.16, d + 0.6), timberMat);
    deck.position.y = plinthH - 0.08;
    parts.foundation.add(deck);
    const rearStone = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, plinthH - 0.12, d * 0.48),
      stoneMat,
    );
    rearStone.position.set(0, (plinthH - 0.12) / 2, -d * 0.26);
    parts.foundation.add(rearStone);

    // Front water stone piers extending deep into pond
    for (const px of [-w * 0.45, 0, w * 0.45]) {
      for (const pz of [d * 0.1, d * 0.45]) {
        const pier = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, plinthH + 0.75, 0.28),
          stoneMat,
        );
        pier.position.set(px, plinthH / 2 - 0.42, pz);
        parts.foundation.add(pier);
      }
    }
  } else {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.75, plinthH, d + 0.75),
      stoneMat,
    );
    base.position.y = plinthH / 2;
    parts.foundation.add(base);

    // Front & rear stone steps (踏跺)
    const stepCount = 3;
    for (let s = 0; s < stepCount; s++) {
      const sh = plinthH * ((stepCount - s) / stepCount);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(2.2, w * 0.45), sh, 0.28),
        stoneMat,
      );
      step.position.set(0, sh / 2, d / 2 + 0.37 + s * 0.24 + 0.12);
      parts.foundation.add(step);
    }
  }

  // --- TIMBER COLUMNS & EAVE BEAMS ---
  const colsX = w >= 5 ? [-w / 2, -w / 6, w / 6, w / 2] : [-w / 2, 0, w / 2];
  const colsZ = [-d / 2, d / 2];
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
  // Mid side columns for deep halls
  if (d >= 3.4) {
    for (const cx of [-w / 2, w / 2]) {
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

  // Perimeter top beams (额枋) & decorative frieze (挂落)
  const beamY = plinthH + wallH - 0.1;
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.18, 0.16), timberMat);
  frontBeam.position.set(0, beamY, d / 2);
  const backBeam = frontBeam.clone();
  backBeam.position.z = -d / 2;
  const leftBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, d + 0.24), timberMat);
  leftBeam.position.set(-w / 2, beamY, 0);
  const rightBeam = leftBeam.clone();
  rightBeam.position.x = w / 2;
  parts.timber.add(frontBeam, backBeam, leftBeam, rightBeam);

  // Cross tie beams (月梁) visible during dissection!
  for (const cx of colsX) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, d), timberMat);
    tie.position.set(cx, beamY - 0.08, 0);
    parts.timber.add(tie);
  }

  // Hanging eave lanterns
  addHangingLantern(parts.timber, -w * 0.36, beamY - 0.08, d / 2 + 0.26, 0.9);
  addHangingLantern(parts.timber, w * 0.36, beamY - 0.08, d / 2 + 0.26, 0.9);

  // Calligraphy plaque under front eaves
  const plaqueLabel = el.plaqueText || el.label || el.name;
  addPlaqueBoard(
    parts.timber,
    plaqueLabel,
    0,
    beamY - 0.24,
    d / 2 + 0.16,
    Math.min(1.85, w * 0.38),
    0.52,
    0,
  );

  // --- LATTICE DOORS / WHITEWASHED WALLS ---
  const insetW = w - 0.28;
  const insetD = d - 0.28;
  const panelY = plinthH + (wallH - 0.2) / 2;

  if (opts.openFront) {
    // Open waterside lounge with Meirenkao seating on 3 sides and back lattice screen
    addLatticePanel(
      parts.lattice,
      insetW,
      wallH - 0.22,
      0,
      panelY,
      -d / 2 + 0.08,
      0,
      latticePattern,
      timberMat,
    );
    addMeirenkaoSegment(parts.timber, -w / 2 + 0.2, d / 2, -0.75, d / 2, plinthH, timberMat);
    addMeirenkaoSegment(parts.timber, 0.75, d / 2, w / 2 - 0.2, d / 2, plinthH, timberMat);
    addMeirenkaoSegment(parts.timber, -w / 2, -d / 2 + 0.2, -w / 2, d / 2 - 0.2, plinthH, timberMat);
    addMeirenkaoSegment(parts.timber, w / 2, d / 2 - 0.2, w / 2, -d / 2 + 0.2, plinthH, timberMat);
  } else {
    // Front & back classic full-height lattice doors
    addLatticePanel(
      parts.lattice,
      insetW,
      wallH - 0.22,
      0,
      panelY,
      d / 2 - 0.05,
      0,
      latticePattern,
      timberMat,
    );
    addLatticePanel(
      parts.lattice,
      insetW,
      wallH - 0.22,
      0,
      panelY,
      -d / 2 + 0.05,
      Math.PI,
      latticePattern,
      timberMat,
    );

    // Side whitewashed lime walls with inset lattice windows
    for (const dir of [-1, 1]) {
      const sideWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, wallH - 0.15, insetD),
        plasterMat,
      );
      sideWall.position.set(dir * (w / 2 - 0.05), panelY, 0);
      parts.lattice.add(sideWall);

      addLatticePanel(
        parts.lattice,
        insetD * 0.56,
        wallH * 0.55,
        dir * (w / 2 + 0.05),
        plinthH + wallH * 0.54,
        0,
        dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        latticePattern,
        timberMat,
      );
    }

    // Mandarin duck hall (鸳鸯厅) central dividing ornamental partition screen!
    if (opts.isMandarin) {
      addLatticePanel(
        parts.lattice,
        insetW * 0.94,
        wallH - 0.25,
        0,
        panelY,
        0,
        0,
        'begonia',
        timberMat,
      );
    }
  }

  // --- DOUBLE STORY (Tower / 轩楼) ---
  if (opts.doubleStory) {
    const lowerRoofBaseY = plinthH + wallH;
    // Lower skirt eave (腰檐)
    buildCurvedRectRoof(
      parts.roof,
      w + 1.5,
      d + 1.5,
      0.72,
      lowerRoofBaseY - 0.12,
      'xieshan',
      plasterMat,
      timberMat,
    );

    // Second floor balcony deck & balustrade
    const f2Y = lowerRoofBaseY + 0.28;
    const f2W = w * 0.86;
    const f2D = d * 0.84;
    const f2H = wallH * 0.86;

    const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.65, 0.14, f2D + 0.65), timberMat);
    floorDeck.position.y = f2Y;
    parts.timber.add(floorDeck);

    // Balcony railing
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

    for (const cx of [-f2W / 2, 0, f2W / 2]) {
      for (const cz of [-f2D / 2, f2D / 2]) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.095, f2H, 10),
          timberMat,
        );
        col.position.set(cx, f2Y + f2H / 2, cz);
        parts.timber.add(col);
      }
    }

    // Second-floor lattice windows & walls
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
    );
    for (const dir of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.15, f2H - 0.1, f2D - 0.1), plasterMat);
      sw.position.set(dir * (f2W / 2 - 0.04), f2Y + f2H / 2, 0);
      parts.lattice.add(sw);
    }

    // Upper sweeping roof
    buildCurvedRectRoof(
      parts.roof,
      f2W + 1.65,
      f2D + 1.65,
      roofH,
      f2Y + f2H - 0.05,
      roofStyle,
      plasterMat,
      timberMat,
    );
  } else {
    // Single-story roof with generous Jiangnan eave overhang
    buildCurvedRectRoof(
      parts.roof,
      w + 1.55,
      d + 1.55,
      roofH,
      plinthH + wallH - 0.06,
      roofStyle,
      plasterMat,
      timberMat,
    );
  }

  enableShadows(parts.root);
  return parts.root;
}

function buildPolygonalPavilion(el: GardenElement, sides: 4 | 6): THREE.Group {
  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const timberMat = createTimberMaterial(el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut');
  const stoneMat = createStoneMaterial();
  const plasterMat = createPlasterMaterial();

  const radius = sides === 6 ? 1.85 : 1.75;
  const plinthH = 0.42;
  const colH = 2.45;
  const roofH = sides === 6 ? 1.75 : 1.65;

  // --- FOUNDATION ---
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + 0.35, radius + 0.48, plinthH, sides),
    stoneMat,
  );
  plinth.position.y = plinthH / 2;
  plinth.rotation.y = Math.PI / sides;
  parts.foundation.add(plinth);

  // Entry stone step
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, plinthH * 0.5, 0.46), stoneMat);
  step.position.set(0, plinthH * 0.25, radius + 0.45);
  parts.foundation.add(step);

  // --- TIMBER COLUMNS, RING BEAM, MEIRENKAO SEATING ---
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
  }

  // Ring eave beams + Meirenkao seats on all sides except front entry
  for (let i = 0; i < sides; i++) {
    const [x1, z1] = corners[i];
    const [x2, z2] = corners[(i + 1) % sides];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(x2 - x1, z2 - z1);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, len + 0.12), timberMat);
    beam.position.set((x1 + x2) / 2, plinthH + colH - 0.08, (z1 + z2) / 2);
    beam.rotation.y = ang;
    parts.timber.add(beam);

    // Decorative lattice valance (挂落) right beneath ring beam
    const valanceTex = getLatticeTexture(
      el.latticePattern ?? catalog.defaultLatticePattern ?? 'swastika',
      true,
    );
    const valance = new THREE.Mesh(
      new THREE.PlaneGeometry(len - 0.16, 0.34),
      new THREE.MeshStandardMaterial({
        map: valanceTex,
        transparent: true,
        alphaTest: 0.25,
        side: THREE.DoubleSide,
        color: 0x5d3927,
      }),
    );
    valance.position.set((x1 + x2) / 2, plinthH + colH - 0.32, (z1 + z2) / 2);
    valance.rotation.y = ang + Math.PI / 2;
    parts.lattice.add(valance);

    // Leave front-facing side open for entry
    const midZ = (z1 + z2) / 2;
    if (midZ < radius * 0.65) {
      addMeirenkaoSegment(parts.timber, x1, z1, x2, z2, plinthH, timberMat);
    }
  }

  // Central hanging lantern inside pavilion
  addHangingLantern(parts.timber, 0, plinthH + colH - 0.1, 0, 1.05);
  // Front plaque
  addPlaqueBoard(
    parts.timber,
    el.plaqueText || el.label || el.name,
    0,
    plinthH + colH - 0.24,
    radius + 0.08,
    1.28,
    0.44,
    0,
  );

  // --- ROOF ---
  const roofStyle = el.roofStyle ?? 'zuanjian';
  if (sides === 4 && roofStyle !== 'zuanjian') {
    buildCurvedRectRoof(
      parts.roof,
      radius * 2.18,
      radius * 2.18,
      roofH * 0.9,
      plinthH + colH - 0.05,
      roofStyle,
      plasterMat,
      timberMat,
    );
  } else {
    buildPolygonalZuanjianRoof(
      parts.roof,
      sides,
      radius + 0.85,
      roofH,
      plinthH + colH - 0.05,
      timberMat,
    );
  }

  enableShadows(parts.root);
  return parts.root;
}

/** Fan-shaped pavilion (扇面亭, e.g. 与谁同坐轩) */
function buildFanPavilion(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const timberMat = createTimberMaterial(el.timberFinish ?? 'chestnut');
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const innerR = 1.05;
  const outerR = 2.85;
  const arcHalf = Math.PI * 0.34; // ~122 deg folding fan sweep
  const plinthH = 0.4;
  const colH = 2.35;

  // Fan sector 2D shape centered back at z = -1.5 so fan opens toward +Z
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

  // Foundation plinth
  const baseGeo = new THREE.ExtrudeGeometry(fanShape, { depth: plinthH, bevelEnabled: false });
  baseGeo.rotateX(Math.PI / 2);
  const plinth = new THREE.Mesh(baseGeo, stoneMat);
  plinth.position.set(0, plinthH, -1.65);
  parts.foundation.add(plinth);

  // Columns along inner and outer arcs
  const fanAngles = [-arcHalf * 0.9, -arcHalf * 0.3, arcHalf * 0.3, arcHalf * 0.9];
  for (const a of fanAngles) {
    for (const r of [innerR + 0.14, outerR - 0.18]) {
      const cx = Math.sin(a) * r;
      const cz = Math.cos(a) * r - 1.65;
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, plinthH, colH, 0.085, timberMat, stoneMat);
    }
  }

  // Curved back plaster wall along inner arc with fan window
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

  // Curved radial fan roof with upturned corners!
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
      const rt = ri / rSteps; // 0 inner, 1 outer
      const r = r0 + (r1 - r0) * rt;
      // Arched juanpeng curve peaking at mid-radius
      const arch = Math.sin(rt * Math.PI);
      const baseRise = arch * 0.95;
      for (let ai = 0; ai <= aSteps; ai++) {
        const at = ai / aSteps;
        const ang = -aSpan + at * aSpan * 2;
        const edgeBoost = Math.pow(Math.abs(at * 2 - 1), 2.5);
        const cornerLift = (edgeBoost * 0.28 + Math.pow(Math.abs(rt * 2 - 1), 3) * 0.16);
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
  const snow = new THREE.Mesh(buildFanRoofGeo(0.04, 0.48), snowMat);
  snow.userData.winterSnow = true;
  snow.visible = false;
  parts.roof.add(snow);

  // Curved ridge spine along middle radius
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

  addPlaqueBoard(parts.timber, el.plaqueText || el.label || '与谁同坐', 0, plinthH + colH - 0.18, outerR - 1.55, 1.32, 0.44, 0);
  addHangingLantern(parts.timber, 0, plinthH + colH - 0.1, (innerR + outerR) / 2 - 1.65, 0.9);

  enableShadows(parts.root);
  return parts.root;
}

/** Half Pavilion backing a white wall (依壁半亭) */
function buildHalfPavilion(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const timberMat = createTimberMaterial(el.timberFinish ?? 'chestnut');
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();

  const w = 3.0;
  const d = 1.65;
  const plinthH = 0.36;
  const colH = 2.4;

  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, plinthH, d + 0.3), stoneMat);
  base.position.y = plinthH / 2;
  parts.foundation.add(base);

  // Rear backing whitewashed wall with octagonal lattice window
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, colH + 0.5, 0.26), plasterMat);
  rearWall.position.set(0, plinthH + (colH + 0.5) / 2, -d / 2);
  parts.lattice.add(rearWall);

  // Two front columns
  for (const cx of [-w / 2 + 0.1, w / 2 - 0.1]) {
    addColumnWithPlinth(parts.foundation, parts.timber, cx, d / 2 - 0.1, plinthH, colH, 0.09, timberMat, stoneMat);
  }
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.16, 0.14), timberMat);
  frontBeam.position.set(0, plinthH + colH - 0.08, d / 2 - 0.1);
  parts.timber.add(frontBeam);

  // Side seat rails
  addMeirenkaoSegment(parts.timber, -w / 2 + 0.1, -d / 2 + 0.15, -w / 2 + 0.1, d / 2 - 0.15, plinthH, timberMat);
  addMeirenkaoSegment(parts.timber, w / 2 - 0.1, d / 2 - 0.15, w / 2 - 0.1, -d / 2 + 0.15, plinthH, timberMat);
  addPlaqueBoard(parts.timber, el.plaqueText || el.label || el.name, 0, plinthH + colH - 0.22, d / 2 + 0.08, 1.25, 0.42, 0);
  addHangingLantern(parts.timber, 0, plinthH + colH - 0.1, 0, 0.85);

  buildCurvedRectRoof(parts.roof, w + 1.2, d + 1.1, 1.15, plinthH + colH - 0.06, el.roofStyle ?? 'xieshan', plasterMat, timberMat);
  enableShadows(parts.root);
  return parts.root;
}

/** Stone Boat / Land Boat (旱舫·石舫, e.g. 拙政园香洲, 退思园闹红一舸) */
function buildStoneBoat(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const timberMat = createTimberMaterial(el.timberFinish ?? 'nanmu');
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0xc8cfd2);
  const latticePattern = el.latticePattern ?? 'begonia';

  // --- FOUNDATION: Sculpted stone boat hull pointing toward +X ---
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

  // Subtle sculpted prow rail
  const deckY = 0.54;
  const prowGuard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 1.5), stoneMat);
  prowGuard.position.set(2.95, deckY + 0.24, 0);
  parts.foundation.add(prowGuard);

  // --- TIMBER: Front open cabin (前舱) + Elevated rear stern pavilion (后楼) ---
  const cabinColsX = [-2.9, -1.35, 0.2, 1.75];
  for (const cx of cabinColsX) {
    const h = cx < -1.1 ? 3.05 : 2.3;
    for (const cz of [-1.05, 1.05]) {
      addColumnWithPlinth(parts.foundation, parts.timber, cx, cz, deckY, h, 0.08, timberMat, stoneMat);
    }
  }

  // Boat gunwale railings
  addMeirenkaoSegment(parts.timber, 0.2, 1.05, 1.75, 1.05, deckY, timberMat);
  addMeirenkaoSegment(parts.timber, 1.75, -1.05, 0.2, -1.05, deckY, timberMat);

  // Cabin lattice walls (mid cabin + rear stern cabin)
  addLatticePanel(parts.lattice, 1.45, 2.05, -0.58, deckY + 1.05, 1.02, 0, latticePattern, timberMat);
  addLatticePanel(parts.lattice, 1.45, 2.05, -0.58, deckY + 1.05, -1.02, Math.PI, latticePattern, timberMat);
  addLatticePanel(parts.lattice, 1.45, 2.75, -2.12, deckY + 1.4, 1.02, 0, latticePattern, timberMat);
  addLatticePanel(parts.lattice, 1.45, 2.75, -2.12, deckY + 1.4, -1.02, Math.PI, latticePattern, timberMat);

  const sternWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 2.05), plasterMat);
  sternWall.position.set(-2.95, deckY + 1.45, 0);
  parts.lattice.add(sternWall);

  // Front canopy juanpeng roof + elevated stern xieshan roof (properly aligned over fore & aft cabins!)
  const frontRoofWrap = new THREE.Group();
  frontRoofWrap.position.set(0.32, 0, 0);
  buildCurvedRectRoof(frontRoofWrap, 3.9, 2.85, 0.88, deckY + 2.25, 'juanpeng', plasterMat, timberMat);
  parts.roof.add(frontRoofWrap);

  const sternRoofWrap = new THREE.Group();
  sternRoofWrap.position.set(-2.12, 0, 0);
  buildCurvedRectRoof(sternRoofWrap, 2.45, 2.95, 1.12, deckY + 3.0, 'xieshan', plasterMat, timberMat);
  parts.roof.add(sternRoofWrap);

  addPlaqueBoard(parts.timber, el.plaqueText || el.label || '香洲', 1.85, deckY + 2.05, 0, 1.25, 0.42, Math.PI / 2);
  addHangingLantern(parts.timber, 2.2, deckY + 2.15, 0, 0.9);

  enableShadows(parts.root);
  return parts.root;
}

/** Corridors: straight, corner, and water corridor (小飞虹水廊) */
function buildCorridor(el: GardenElement, variant: 'straight' | 'corner' | 'water'): THREE.Group {
  const parts = createStructuralContainer();
  const catalog = ELEMENT_CATALOG_BY_KIND[el.kind];
  const timberMat = createTimberMaterial(el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut');
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial();

  const span = variant === 'water' ? 6.2 : 4.8;
  const width = 1.95;
  const colH = 2.3;
  const plinthH = variant === 'water' ? 0.65 : 0.24;

  const buildStraightRun = (len: number, offsetX: number, offsetZ: number, rotY: number) => {
    const sub = createStructuralContainer();
    sub.root.position.set(offsetX, 0, offsetZ);
    sub.root.rotation.y = rotY;

    // Foundation / water piers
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

    // Columns
    const colXs = [-len / 2 + 0.15, 0, len / 2 - 0.15];
    for (const cx of colXs) {
      for (const cz of [-width / 2, width / 2]) {
        addColumnWithPlinth(sub.foundation, sub.timber, cx, cz, plinthH, colH, 0.075, timberMat, stoneMat);
      }
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, width), timberMat);
      tie.position.set(cx, plinthH + colH - 0.1, 0);
      sub.timber.add(tie);
    }

    // Long top beams
    for (const cz of [-width / 2, width / 2]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.13, 0.12), timberMat);
      beam.position.set(0, plinthH + colH - 0.07, cz);
      sub.timber.add(beam);
    }

    // Meirenkao seating along water corridor or outer side
    if (variant === 'water') {
      addMeirenkaoSegment(sub.timber, -len / 2 + 0.2, width / 2, len / 2 - 0.2, width / 2, plinthH, timberMat);
      addMeirenkaoSegment(sub.timber, len / 2 - 0.2, -width / 2, -len / 2 + 0.2, -width / 2, plinthH, timberMat);
      addHangingLantern(sub.timber, 0, plinthH + colH - 0.12, 0, 0.88);
    } else {
      addMeirenkaoSegment(sub.timber, -len / 2 + 0.2, width / 2, len / 2 - 0.2, width / 2, plinthH, timberMat);
    }

    // Delicate hanging lattice frieze (挂落)
    const valTex = getLatticeTexture(el.latticePattern ?? 'swastika', true);
    const valMat = new THREE.MeshStandardMaterial({
      map: valTex,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      color: TIMBER_HEX[el.timberFinish ?? catalog.defaultTimberFinish ?? 'chestnut'],
    });
    for (const cz of [-width / 2, width / 2]) {
      const val = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.2, 0.3), valMat);
      val.position.set(0, plinthH + colH - 0.28, cz);
      sub.lattice.add(val);
    }

    buildCurvedRectRoof(sub.roof, len + 0.55, width + 1.05, 0.86, plinthH + colH - 0.04, el.roofStyle ?? 'juanpeng', plasterMat, timberMat);

    // Move children into main structural groups while baking local transform
    sub.root.updateMatrixWorld(true);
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
    if (variant === 'water' && el.plaqueText) {
      addPlaqueBoard(parts.timber, el.plaqueText, 0, plinthH + colH - 0.2, width / 2 + 0.14, 1.25, 0.4, 0);
    }
  }

  enableShadows(parts.root);
  return parts.root;
}

/** Bridges & Stepping Stones */
function buildBridge(el: GardenElement, variant: 'zigzag' | 'arch' | 'stepping'): THREE.Group {
  const parts = createStructuralContainer();
  const stoneMat = createStoneMaterial(0xc8cecf);
  const timberMat = createTimberMaterial(el.timberFinish ?? 'chestnut');

  if (variant === 'zigzag') {
    // 3-segment classic Jiangnan zigzag flat stone bridge (九曲桥)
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

      // Low carved stone kerb posts at joints
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), stoneMat);
      post.position.set(x1, deckY + 0.18, z1 + 0.45);
      parts.timber.add(post);
      const post2 = post.clone();
      post2.position.set(x1, deckY + 0.18, z1 - 0.45);
      parts.timber.add(post2);

      // Underwater support pier
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.28), stoneMat);
      pier.position.set(x1, deckY - 0.5, z1);
      parts.foundation.add(pier);
    }
    const lastPier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.28), stoneMat);
    lastPier.position.set(pts[3][0], deckY - 0.5, pts[3][1]);
    parts.foundation.add(lastPier);
  } else if (variant === 'arch') {
    // Classic semicircular Jiangnan single-arch stone bridge (青石拱桥)
    const span = 5.6;
    const archH = 1.45;
    const width = 1.55;

    // Extruded arch side spandrel walls & deck profile
    const bridgeShape = new THREE.Shape();
    const half = span / 2;
    bridgeShape.moveTo(-half, -0.45);
    bridgeShape.lineTo(-half, 0.22);
    bridgeShape.quadraticCurveTo(0, archH + 0.42, half, 0.22);
    bridgeShape.lineTo(half, -0.45);
    bridgeShape.lineTo(half * 0.66, -0.45);
    // Semicircular arch cutout underside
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

    // Carved curved stone railings & lotus newel posts (石望柱)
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
    // Stepping stones across water (汀步)
    const count = 7;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = -2.6 + t * 5.2;
      const z = (i % 2 === 0 ? 1 : -1) * 0.22 + Math.sin(i * 1.4) * 0.12;
      const rx = 0.34 + (i % 3) * 0.05;
      const rz = 0.26 + ((i + 1) % 3) * 0.04;
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx * 1.08, 0.42, 7), stoneMat);
      stone.scale.set(1, 1, rz / rx);
      stone.position.set(x, -0.04, z);
      stone.rotation.y = i * 0.7;
      parts.foundation.add(stone);
    }
  }

  void timberMat;
  enableShadows(parts.root);
  return parts.root;
}

/** Whitewashed Suzhou Walls, Moon Gate, Begonia Gate, and Lattice Window Wall */
function buildWallOrGate(
  el: GardenElement,
  variant: 'wall' | 'moon' | 'begonia' | 'lattice',
): THREE.Group {
  const parts = createStructuralContainer();
  const plasterMat = createPlasterMaterial();
  const stoneMat = createStoneMaterial(0x7c8488);
  const tileMat = createRoofTileMaterial();
  const ridgeMat = createRidgeMaterial();
  const snowMat = createSnowMaterial();

  const w = 4.6;
  const h = variant === 'wall' ? 2.55 : 2.95;
  const thick = 0.32;

  // Stone base plinth (青石勒脚)
  if (variant === 'wall' || variant === 'lattice') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.32, thick + 0.06), stoneMat);
    base.position.y = 0.16;
    parts.foundation.add(base);
  } else {
    // Threshold stone (门槛) + side plinths
    const thresh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, thick + 0.08), stoneMat);
    thresh.position.y = 0.07;
    parts.foundation.add(thresh);
  }

  // Main whitewashed wall body with REAL geometric apertures!
  if (variant === 'wall') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.32, thick), plasterMat);
    body.position.y = 0.32 + (h - 0.32) / 2;
    parts.lattice.add(body);
  } else if (variant === 'moon') {
    // Extruded wall with a true circular moon-gate opening!
    const wallShape = new THREE.Shape();
    wallShape.moveTo(-w / 2, 0.12);
    wallShape.lineTo(w / 2, 0.12);
    wallShape.lineTo(w / 2, h);
    wallShape.lineTo(-w / 2, h);
    wallShape.closePath();

    const holeR = 1.12;
    const holeCenterY = 1.28;
    const hole = new THREE.Path();
    hole.absarc(0, holeCenterY, holeR, 0, Math.PI * 2, true);
    wallShape.holes.push(hole);

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: thick, bevelEnabled: false });
    wallGeo.translate(0, 0, -thick / 2);
    parts.lattice.add(new THREE.Mesh(wallGeo, plasterMat));

    // Fine grey-brick inner arch ring trim (磨砖券口)
    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(holeR, 0.055, 8, 36),
      new THREE.MeshStandardMaterial({ color: 0x5c646a, roughness: 0.8 }),
    );
    trim.position.set(0, holeCenterY, 0);
    trim.scale.set(1, 1, thick / 0.1);
    parts.timber.add(trim);

    if (el.plaqueText) {
      addPlaqueBoard(parts.timber, el.plaqueText, 0, h - 0.32, thick / 2 + 0.04, 1.15, 0.34, 0);
    }
  } else if (variant === 'begonia') {
    // Extruded wall with an authentic 4-lobed Begonia flower gate opening!
    const wallShape = new THREE.Shape();
    wallShape.moveTo(-w / 2, 0.12);
    wallShape.lineTo(w / 2, 0.12);
    wallShape.lineTo(w / 2, h);
    wallShape.lineTo(-w / 2, h);
    wallShape.closePath();

    const hole = new THREE.Path();
    const cy = 1.32;
    const pts = 48;
    for (let i = 0; i <= pts; i++) {
      const ang = -(i / pts) * Math.PI * 2; // clockwise for hole
      // 4-petal begonia curve: r = base + lobe * |cos(2*ang)|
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
      addPlaqueBoard(parts.timber, el.plaqueText, 0, h - 0.3, thick / 2 + 0.04, 1.15, 0.34, 0);
    }
  } else {
    // Lattice window wall (什锦漏窗墙) with true window opening + intricate fretwork!
    const winW = 1.75;
    const winH = 1.25;
    const winCY = 1.62;

    const wallShape = new THREE.Shape();
    wallShape.moveTo(-w / 2, 0.32);
    wallShape.lineTo(w / 2, 0.32);
    wallShape.lineTo(w / 2, h);
    wallShape.lineTo(-w / 2, h);
    wallShape.closePath();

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

    // Brick window border frame
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x525a60, roughness: 0.78 });
    const fbTop = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.16, 0.08, thick + 0.05), frameMat);
    fbTop.position.set(0, winCY + winH / 2 + 0.03, 0);
    const fbBot = fbTop.clone();
    fbBot.position.y = winCY - winH / 2 - 0.03;
    const fbL = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH + 0.14, thick + 0.05), frameMat);
    fbL.position.set(-winW / 2 - 0.03, winCY, 0);
    const fbR = fbL.clone();
    fbR.position.x = winW / 2 + 0.03;
    parts.timber.add(fbTop, fbBot, fbL, fbR);

    // See-through sculpted lattice fretwork plane (alpha-tested so sightlines pass right through!)
    const pattern = el.latticePattern ?? 'ice_crack';
    const fretTex = getLatticeTexture(pattern, true);
    const fretMat = new THREE.MeshStandardMaterial({
      map: fretTex,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      color: 0x3b4147,
      roughness: 0.85,
    });
    const fretPlane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), fretMat);
    fretPlane.position.set(0, winCY, 0);
    parts.lattice.add(fretPlane);
  }

  // Dark tile coping roof cap along top of wall (黛瓦压顶)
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

  // Winter snow strip on wall coping
  const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(capW * 0.96, 0.06, 0.56), snowMat);
  snowStrip.position.set(0, h + 0.17, 0);
  snowStrip.userData.winterSnow = true;
  snowStrip.visible = false;
  parts.roof.add(snowStrip);

  enableShadows(parts.root);
  return parts.root;
}

// ============================================================================
// Sculpted Taihu & Yellow-Stone Rockeries (叠山置石)
// ============================================================================

function seededNoise(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 2.13 + y * 3.71 + z * 1.97 + seed * 11.3) * 43758.5453;
  return n - Math.floor(n);
}

function createDisplacedStoneGeo(
  radius: number,
  detail: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  cragginess: number,
  seed: number,
  angular = false,
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 2.4 + seed) * Math.cos(v.y * 2.1 - seed) * Math.sin(v.z * 2.5 + seed * 0.7);
    const n2 = seededNoise(Math.round(v.x * 2), Math.round(v.y * 2), Math.round(v.z * 2), seed) - 0.5;
    let disp = 1 + n1 * cragginess + n2 * cragginess * 0.55;
    if (angular) {
      // Quantize slightly for yellow-stone layered strata (斧劈皴/折带皴)
      disp = Math.round(disp * 5) / 5;
    }
    // Taper base slightly narrower for Taihu peak silhouette (瘦)
    const verticalFlare = !angular && v.y > 0 ? 1 + (v.y / radius) * 0.18 : 1;
    pos.setXYZ(i, v.x * scaleX * disp * verticalFlare, v.y * scaleY * disp, v.z * scaleZ * disp * verticalFlare);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildRockery(
  el: GardenElement,
  variant: 'taihu_peak' | 'yellow_hill' | 'cave' | 'scatter',
): THREE.Group {
  const parts = createStructuralContainer();
  const isYellow = el.rockeryType === '黄石' || variant === 'yellow_hill';

  const taihuMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2a4,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0x9a8462,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const darkCreviceMat = new THREE.MeshStandardMaterial({
    color: isYellow ? 0x6f5d44 : 0x71787c,
    roughness: 0.94,
    flatShading: true,
  });
  const stoneMat = createStoneMaterial();
  const snowMat = createSnowMaterial();

  const seed = el.x * 3.1 + el.z * 5.7 + el.id.length * 1.3;

  if (variant === 'taihu_peak') {
    // Carved stone lotus/sumi pedestal (须弥石座)
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.45, 8), stoneMat);
    ped.position.y = 0.225;
    parts.foundation.add(ped);

    // Dramatic slender, hollowed Taihu peak (瘦皱漏透, e.g. 冠云峰)
    const mainMat = isYellow ? yellowMat : taihuMat;
    const baseLobe = new THREE.Mesh(createDisplacedStoneGeo(0.7, 2, 0.95, 1.35, 0.82, 0.34, seed), mainMat);
    baseLobe.position.set(0, 1.1, 0);

    // Sculpted perforated torus ring creating real see-through Taihu stone hole ("漏/透")!
    const holeRingGeo = new THREE.TorusGeometry(0.62, 0.28, 7, 14);
    const hp = holeRingGeo.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      const x = hp.getX(i);
      const y = hp.getY(i);
      const z = hp.getZ(i);
      const wobble = 1 + 0.24 * Math.sin(x * 4 + y * 3 + seed);
      hp.setXYZ(i, x * 0.92 * wobble, y * 1.32 * wobble, z * 0.85 * wobble);
    }
    holeRingGeo.computeVertexNormals();
    const ring = new THREE.Mesh(holeRingGeo, mainMat);
    ring.position.set(0.06, 2.35, 0);
    ring.rotation.y = 0.25;

    const crown = new THREE.Mesh(createDisplacedStoneGeo(0.75, 2, 1.2, 1.05, 0.78, 0.36, seed + 2.3), mainMat);
    crown.position.set(0.18, 3.35, -0.05);

    const sideSpur = new THREE.Mesh(createDisplacedStoneGeo(0.45, 1, 0.85, 1.4, 0.7, 0.32, seed + 4.1), darkCreviceMat);
    sideSpur.position.set(-0.58, 1.85, 0.22);

    parts.timber.add(baseLobe, ring, crown, sideSpur);

    const snow = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), snowMat);
    snow.scale.set(1.1, 0.35, 0.75);
    snow.position.set(0.18, 4.05, -0.05);
    snow.userData.winterSnow = true;
    snow.visible = false;
    parts.roof.add(snow);
  } else if (variant === 'yellow_hill') {
    // Monumental multi-layered yellow-stone rockery mountain (e.g. 环秀山庄/耦园假山)
    const mat = isYellow ? yellowMat : taihuMat;
    const layers: [number, number, number, number, number, number, number][] = [
      [0, 0.9, 0, 2.2, 1.15, 1.8, 0],
      [-0.85, 1.95, -0.3, 1.45, 1.35, 1.3, 1.7],
      [0.95, 1.55, 0.45, 1.35, 1.05, 1.25, 3.1],
      [-0.35, 3.0, -0.15, 1.05, 1.25, 0.95, 5.2],
      [0.65, 2.45, -0.45, 0.85, 0.95, 0.85, 7.4],
      [-1.7, 0.7, 0.85, 0.95, 0.65, 0.85, 9.1],
    ];
    for (const [x, y, z, sx, sy, sz, sOff] of layers) {
      const m = new THREE.Mesh(
        createDisplacedStoneGeo(1.0, 2, sx, sy, sz, 0.32, seed + sOff, true),
        sOff % 2 > 1 ? darkCreviceMat : mat,
      );
      m.position.set(x, y, z);
      parts.timber.add(m);
    }

    // Winding mountain stone steps carved into front slope
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.4), stoneMat);
      step.position.set(-0.2 + s * 0.22, 0.22 + s * 0.32, 1.55 - s * 0.24);
      step.rotation.y = -0.25;
      parts.foundation.add(step);
    }

    // Snow patch on summit
    const snow = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), snowMat);
    snow.scale.set(1.2, 0.3, 0.95);
    snow.position.set(-0.35, 4.15, -0.15);
    snow.userData.winterSnow = true;
    snow.visible = false;
    parts.roof.add(snow);
  } else if (variant === 'cave') {
    // Walkable/viewable Taihu stone grotto archway (如狮子林石洞)
    const mat = isYellow ? yellowMat : taihuMat;
    const leftPillar = new THREE.Mesh(createDisplacedStoneGeo(0.95, 2, 0.95, 1.75, 1.25, 0.36, seed + 1), mat);
    leftPillar.position.set(-1.35, 1.35, 0);
    const rightPillar = new THREE.Mesh(createDisplacedStoneGeo(0.95, 2, 1.0, 1.65, 1.2, 0.36, seed + 2.5), mat);
    rightPillar.position.set(1.35, 1.28, 0.1);
    const archKeystone = new THREE.Mesh(createDisplacedStoneGeo(1.05, 2, 2.0, 0.78, 1.15, 0.3, seed + 4), darkCreviceMat);
    archKeystone.position.set(0, 2.75, 0);
    const topCrag = new THREE.Mesh(createDisplacedStoneGeo(0.72, 2, 1.15, 0.95, 0.85, 0.38, seed + 6), mat);
    topCrag.position.set(-0.45, 3.55, -0.1);

    parts.timber.add(leftPillar, rightPillar, archKeystone, topCrag);

    // Stone paving path leading cleanly through the cave floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 2.8), stoneMat);
    floor.position.set(0, 0.07, 0);
    parts.foundation.add(floor);
  } else {
    // Asymmetric cluster of 4 scattered garden rocks (散置湖石)
    const mat = isYellow ? yellowMat : taihuMat;
    const specs: [number, number, number, number, number, number][] = [
      [0, 0.55, 0, 0.95, 0.78, 0.82],
      [0.95, 0.35, 0.45, 0.65, 0.52, 0.58],
      [-0.85, 0.42, -0.35, 0.75, 0.65, 0.62],
      [0.25, 0.25, -0.78, 0.52, 0.38, 0.48],
    ];
    specs.forEach(([x, y, z, sx, sy, sz], idx) => {
      const rock = new THREE.Mesh(
        createDisplacedStoneGeo(0.75, 1, sx, sy, sz, 0.34, seed + idx * 2.1, isYellow),
        idx === 2 ? darkCreviceMat : mat,
      );
      rock.position.set(x, y, z);
      parts.timber.add(rock);
    });
  }

  enableShadows(parts.root);
  return parts.root;
}

// ============================================================================
// Four-Season Flora & Animated Lotus Pond with Koi (四时花木)
// ============================================================================

function tagFoliage(mesh: THREE.Object3D, role: string) {
  mesh.userData.foliageRole = role;
  return mesh;
}

function buildFlora(el: GardenElement): THREE.Group {
  const parts = createStructuralContainer();
  const kind = el.kind;
  const seed = el.x * 2.3 + el.z * 4.1 + el.id.length;

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4f3b2c, roughness: 0.92 });
  const darkBarkMat = new THREE.MeshStandardMaterial({ color: 0x382a22, roughness: 0.95 });
  const snowMat = createSnowMaterial();

  if (kind === 'tree_pine') {
    // Gnarled ancient Suzhou pine (古柏迎客松) with layered cloud-pad needles
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.28, 1.1, 0.12),
      new THREE.Vector3(-0.18, 2.35, -0.08),
      new THREE.Vector3(0.32, 3.45, 0.15),
    ]);
    parts.timber.add(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 12, 0.17, 7, false), barkMat));

    const pads: [number, number, number, number, number][] = [
      [0.45, 3.7, 0.2, 1.45, 0.52],
      [-0.78, 2.95, -0.25, 1.25, 0.45],
      [1.05, 2.55, 0.45, 1.15, 0.42],
      [-0.15, 4.15, -0.05, 1.05, 0.44],
      [-0.55, 2.15, 0.72, 0.88, 0.36],
    ];
    for (const [x, y, z, r, h] of pads) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x2d533d, roughness: 0.86, flatShading: true });
      const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
      pad.scale.set(1, h / r, 0.92);
      pad.position.set(x, y, z);
      tagFoliage(pad, 'evergreen');
      parts.roof.add(pad);

      // Branch connecting trunk to pad
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, Math.hypot(x, z) + 0.2, 5), barkMat);
      br.position.set(x * 0.45, y - 0.3, z * 0.45);
      br.rotation.z = -x * 0.55;
      br.rotation.x = z * 0.55;
      parts.timber.add(br);

      const snow = new THREE.Mesh(new THREE.SphereGeometry(r * 0.78, 7, 5), snowMat);
      snow.scale.set(1, 0.22, 0.9);
      snow.position.set(x, y + h * 0.45, z);
      snow.userData.winterSnow = true;
      snow.visible = false;
      parts.roof.add(snow);
    }
  } else if (kind === 'tree_willow') {
    // Graceful weeping willow (临水垂柳) leaning gently toward water
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.22, 1.25, 0.25),
      new THREE.Vector3(0.55, 2.65, 0.5),
    ]);
    parts.timber.add(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 10, 0.16, 7, false), barkMat));

    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x6b9454, roughness: 0.85, flatShading: true });
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 1), canopyMat);
    crown.scale.set(1.15, 0.82, 1.15);
    crown.position.set(0.55, 3.2, 0.5);
    tagFoliage(crown, 'willow');
    parts.roof.add(crown);

    // Curtain of weeping willow fronds (柳丝)
    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x7aa85b,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const rad = 0.75 + (i % 3) * 0.32;
      const len = 1.65 + (i % 4) * 0.35;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.11, len, 4), frondMat);
      frond.position.set(0.55 + Math.cos(ang) * rad, 3.05 - len * 0.48, 0.5 + Math.sin(ang) * rad);
      frond.rotation.x = Math.PI;
      tagFoliage(frond, 'willow');
      parts.roof.add(frond);
    }
  } else if (kind === 'tree_maple') {
    // Graceful Japanese/Jiangnan red maple (鸡爪槭/红枫)
    const mainTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.75, 7), darkBarkMat);
    mainTrunk.position.y = 0.88;
    parts.timber.add(mainTrunk);

    const tiers: [number, number, number, number][] = [
      [0, 2.95, 0, 1.25],
      [-0.85, 2.35, 0.35, 1.02],
      [0.88, 2.5, -0.25, 1.05],
      [0.25, 2.15, 0.78, 0.85],
      [-0.45, 3.35, -0.45, 0.88],
    ];
    for (const [x, y, z, r] of tiers) {
      const leafMat = new THREE.MeshStandardMaterial({ color: 0xb63d2b, roughness: 0.82, flatShading: true });
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
      tuft.scale.set(1.18, 0.54, 1.12);
      tuft.position.set(x, y, z);
      tagFoliage(tuft, 'maple');
      parts.roof.add(tuft);

      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, Math.hypot(x, y - 1.5, z), 5), darkBarkMat);
      br.position.set(x * 0.5, 1.5 + (y - 1.5) * 0.5, z * 0.5);
      br.lookAt(x, y, z);
      br.rotateX(Math.PI / 2);
      parts.timber.add(br);
    }
  } else if (kind === 'bamboo_grove') {
    // Cluster of slender segmented emerald bamboo culms + delicate leaf plumes (翠竹幽篁)
    const culmMat = new THREE.MeshStandardMaterial({ color: 0x5c8051, roughness: 0.55 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x456b42, roughness: 0.78, flatShading: true });
    const culmCount = 11;
    for (let i = 0; i < culmCount; i++) {
      const ang = (i / culmCount) * Math.PI * 2 + seed * 0.1;
      const r = i === 0 ? 0 : 0.25 + (i % 4) * 0.2;
      const h = 2.6 + (i % 4) * 0.65;
      const bx = Math.cos(ang) * r;
      const bz = Math.sin(ang) * r;

      const culm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, h, 6), culmMat);
      culm.position.set(bx, h / 2, bz);
      culm.rotation.z = (Math.sin(i * 2.1) * 0.09);
      culm.rotation.x = (Math.cos(i * 1.7) * 0.08);
      parts.timber.add(culm);

      // Upper leaf clusters
      for (let l = 0; l < 2; l++) {
        const plume = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), leafMat);
        plume.scale.set(1.25, 0.5, 0.9);
        plume.position.set(bx + (l === 0 ? 0.18 : -0.16), h - 0.35 - l * 0.55, bz + 0.1);
        tagFoliage(plume, 'bamboo');
        parts.roof.add(plume);
      }
    }
  } else if (kind === 'tree_plum') {
    // Gnarled winter/spring plum blossom tree (岁寒老梅)
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.22, 0.95, 0.1),
      new THREE.Vector3(0.32, 1.95, -0.12),
      new THREE.Vector3(0.85, 2.55, 0.25),
    ]);
    parts.timber.add(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 10, 0.12, 6, false), darkBarkMat));

    const branch2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 1.4, 0),
      new THREE.Vector3(-0.68, 2.1, 0.35),
      new THREE.Vector3(-1.15, 2.45, 0.55),
    ]);
    parts.timber.add(new THREE.Mesh(new THREE.TubeGeometry(branch2, 8, 0.075, 5, false), darkBarkMat));

    const clusters: [number, number, number, number][] = [
      [0.85, 2.6, 0.25, 0.72],
      [0.25, 2.25, -0.2, 0.68],
      [-0.75, 2.25, 0.38, 0.74],
      [-1.12, 2.5, 0.55, 0.58],
      [0.15, 2.85, 0.18, 0.65],
    ];
    for (const [x, y, z, r] of clusters) {
      // Blossoms (vibrant crimson-pink in winter & spring!)
      const blosMat = new THREE.MeshStandardMaterial({ color: 0xd95674, roughness: 0.78, flatShading: true });
      const blos = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), blosMat);
      blos.scale.set(1.15, 0.65, 1.05);
      blos.position.set(x, y, z);
      tagFoliage(blos, 'plum_blossom');
      parts.roof.add(blos);

      // Summer/autumn green leaves
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7848, roughness: 0.85, flatShading: true });
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.96, 1), leafMat);
      leaf.scale.set(1.1, 0.68, 1.0);
      leaf.position.set(x, y + 0.05, z);
      tagFoliage(leaf, 'plum_leaf');
      parts.roof.add(leaf);
    }
  } else if (kind === 'tree_magnolia') {
    // Regal white Yulan magnolia (玉堂白玉兰)
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 2.1, 8), new THREE.MeshStandardMaterial({ color: 0x767470, roughness: 0.86 }));
    trunk.position.y = 1.05;
    parts.timber.add(trunk);

    const spots: [number, number, number, number][] = [
      [0, 3.2, 0, 1.18],
      [-0.78, 2.55, 0.3, 0.92],
      [0.82, 2.65, -0.2, 0.95],
      [0.15, 2.45, 0.75, 0.85],
    ];
    for (const [x, y, z, r] of spots) {
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7a4b, roughness: 0.84, flatShading: true });
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
      leaf.scale.set(1.08, 0.78, 1.08);
      leaf.position.set(x, y, z);
      tagFoliage(leaf, 'magnolia_leaf');
      parts.roof.add(leaf);

      // Ivory-white spring blossoms
      const blosMat = new THREE.MeshStandardMaterial({ color: 0xfaf5eb, roughness: 0.65, flatShading: true });
      const blos = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.96, 1), blosMat);
      blos.scale.set(1.12, 0.75, 1.05);
      blos.position.set(x, y + 0.08, z);
      tagFoliage(blos, 'magnolia_blossom');
      parts.roof.add(blos);
    }
  } else if (kind === 'tree_osmanthus') {
    // Lush evergreen Suzhou osmanthus (金秋丹桂) with golden autumn flower clusters
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.65, 8), barkMat);
    trunk.position.y = 0.82;
    parts.timber.add(trunk);

    const spots: [number, number, number, number][] = [
      [0, 2.65, 0, 1.25],
      [-0.72, 2.15, 0.32, 0.95],
      [0.75, 2.25, -0.25, 0.95],
      [0.12, 2.05, -0.68, 0.82],
    ];
    for (const [x, y, z, r] of spots) {
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b633c, roughness: 0.82, flatShading: true });
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
      leaf.position.set(x, y, z);
      tagFoliage(leaf, 'osmanthus_leaf');
      parts.roof.add(leaf);

      // Golden autumn blossom clusters peeking through canopy
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6ad36, roughness: 0.72, flatShading: true });
      const gold = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.92, 1), goldMat);
      gold.position.set(x + 0.08, y + 0.12, z + 0.08);
      tagFoliage(gold, 'osmanthus_blossom');
      parts.roof.add(gold);
    }
  } else if (kind === 'plant_banana') {
    // Broad-leaf courtyard banana (听雨芭蕉)
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c7d42, roughness: 0.78 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x4b7d3b,
      roughness: 0.68,
      side: THREE.DoubleSide,
    });
    const stems: [number, number, number][] = [
      [0, 0, 1.15],
      [0.36, 0.2, 0.88],
      [-0.32, -0.18, 0.95],
    ];
    for (const [sx, sz, sh] of stems) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, sh, 6), stemMat);
      stem.position.set(sx, sh / 2, sz);
      parts.timber.add(stem);

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + sx * 2;
        const bladeGeo = new THREE.PlaneGeometry(0.42, 1.35, 2, 5);
        // Arch the leaf blade gently outward
        const pos = bladeGeo.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          const y = pos.getY(k); // -0.675..0.675
          const t = (y + 0.675) / 1.35;
          pos.setZ(k, -Math.pow(t, 2) * 0.42);
          // Taper leaf tip & base
          const taper = Math.sin(t * Math.PI);
          pos.setX(k, pos.getX(k) * (0.25 + taper * 0.85));
        }
        bladeGeo.computeVertexNormals();
        const blade = new THREE.Mesh(bladeGeo, leafMat);
        const pivot = new THREE.Group();
        pivot.position.set(sx, sh, sz);
        pivot.rotation.y = ang;
        blade.position.set(0, 0.5, 0.15);
        blade.rotation.x = 0.65;
        tagFoliage(blade, 'banana');
        pivot.add(blade);
        parts.roof.add(pivot);
      }
    }
  } else {
    // Lotus pond with lily pads, pink lotus blossoms, and animated swimming koi fish!
    const padMat = new THREE.MeshStandardMaterial({ color: 0x3f7545, roughness: 0.72, side: THREE.DoubleSide });
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xf08ba5, roughness: 0.55 });
    const lotusCenterMat = new THREE.MeshStandardMaterial({ color: 0xf2cd5c, roughness: 0.6 });

    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + seed;
      const dist = 0.35 + (i % 4) * 0.42;
      const rad = 0.24 + (i % 3) * 0.08;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(rad, 12, 0.25, Math.PI * 1.85), padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = ang;
      pad.position.set(Math.cos(ang) * dist, 0.04, Math.sin(ang) * dist);
      tagFoliage(pad, 'lotus_pad');
      parts.roof.add(pad);

      // 4 blooming pink lotus flowers
      if (i % 3 === 0) {
        const flower = new THREE.Group();
        flower.position.set(Math.cos(ang) * (dist * 0.88), 0.24, Math.sin(ang) * (dist * 0.88));
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.25, 5), padMat);
        stem.position.y = -0.12;
        flower.add(stem);
        for (let p = 0; p < 6; p++) {
          const pa = (p / 6) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), petalMat);
          petal.position.set(Math.cos(pa) * 0.06, 0.04, Math.sin(pa) * 0.06);
          petal.rotation.z = -Math.cos(pa) * 0.52;
          petal.rotation.x = Math.sin(pa) * 0.52;
          flower.add(petal);
        }
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), lotusCenterMat);
        core.position.y = 0.03;
        flower.add(core);
        tagFoliage(flower, 'lotus_flower');
        parts.roof.add(flower);
      }
    }

    // 3 Animated swimming Koi fish below the lotus leaves!
    const koiColors = [0xd94524, 0xf2ece1, 0xe88b26];
    for (let k = 0; k < 3; k++) {
      const koi = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: koiColors[k], roughness: 0.35 });
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34, 6), bodyMat);
      body.rotation.x = Math.PI / 2;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 3), bodyMat);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -0.2;
      koi.add(body, tail);
      koi.position.set(0, -0.08, 0);
      koi.userData.koiSwim = {
        radius: 0.72 + k * 0.32,
        speed: 0.45 + k * 0.16,
        phase: k * 2.1 + seed,
      };
      parts.foundation.add(koi);
    }
  }

  enableShadows(parts.root);
  return parts.root;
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

    // Glowing lantern fire-box chamber
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 6), createLanternGlowMaterial());
    core.position.y = 1.34;
    parts.lattice.add(core);

    // Corner mullions of fire-box
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 5), stoneMat);
      post.position.set(Math.cos(a) * 0.2, 1.35, Math.sin(a) * 0.2);
      parts.timber.add(post);
    }

    // Hexagonal pavilion-style stone cap roof + lotus finial
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.34, 6), stoneMat);
    cap.position.y = 1.68;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 6), stoneMat);
    knob.position.y = 1.88;
    parts.roof.add(cap, knob);
  } else {
    // Stone Table + 4 Carved Drum Stools (青石琴桌圆凳)
    const tablePed = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.72, 8), stoneMat);
    tablePed.position.y = 0.36;
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.66, 0.12, 16), stoneMat);
    tableTop.position.y = 0.76;
    parts.foundation.add(tablePed);
    parts.timber.add(tableTop);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.44, 10), stoneMat);
      stool.position.set(Math.cos(a) * 1.02, 0.22, Math.sin(a) * 1.02);
      parts.foundation.add(stool);
    }
  }

  enableShadows(parts.root);
  return parts.root;
}

// ============================================================================
// Master Element Builder Dispatcher (All 35 Kinds!)
// ============================================================================

export function buildGardenElementMesh(el: GardenElement): THREE.Group {
  let group: THREE.Group;

  switch (el.kind) {
    case 'hall_main':
      group = buildRectangularHall(el, 6.4, 4.0, 3.05, 1.95);
      break;
    case 'hall_mandarin':
      group = buildRectangularHall(el, 7.2, 4.6, 3.15, 2.1, { isMandarin: true });
      break;
    case 'study':
      group = buildRectangularHall(el, 4.6, 3.2, 2.65, 1.38, { isStudy: true });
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
      group = buildRectangularHall(el, 5.4, 3.8, 2.7, 1.75, { doubleStory: true });
      break;
    case 'waterside_lounge':
      group = buildRectangularHall(el, 4.8, 3.3, 2.65, 1.55, {
        openFront: true,
        hasMeirenkao: true,
        stonePiers: true,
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

  group.position.set(el.x, el.yOffset ?? 0, el.z);
  group.rotation.y = (el.rotation * Math.PI) / 180;
  group.scale.setScalar(el.scale || 1);

  return group;
}

// ============================================================================
// Dynamic Four-Season & Night Atmosphere Palette Updater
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
  }
> = {
  spring: {
    evergreen: 0x356444,
    willow: 0x91bf5e, // tender spring willow green
    maple: 0x6ca14d,
    bamboo: 0x52804a,
    banana: 0x5f9645,
    lotusPad: 0x5a9152,
    plumBlossom: 0xe67c95,
  },
  summer: {
    evergreen: 0x295239,
    willow: 0x578846,
    maple: 0x45743c,
    bamboo: 0x3e6b3d,
    banana: 0x457836,
    lotusPad: 0x3a7343,
    plumBlossom: 0xd95674,
  },
  autumn: {
    evergreen: 0x2f533c,
    willow: 0xb09f4c, // golden willow
    maple: 0xc83724, // blazing crimson red maple
    bamboo: 0x4c6e45,
    banana: 0x7a8543,
    lotusPad: 0x756c47, // withered autumn lotus (残荷)
    plumBlossom: 0xd95674,
  },
  winter: {
    evergreen: 0x274736,
    willow: 0x7c7668,
    maple: 0x6d584b,
    bamboo: 0x3c5b40,
    banana: 0x6d6e52,
    lotusPad: 0x5d5748,
    plumBlossom: 0xcf2f4c, // vivid winter red plum blossoms in snow!
  },
};

export function applyAtmosphereToElementGroup(
  group: THREE.Object3D,
  atmosphere: AtmosphereState,
) {
  const { season, timeOfDay, weather } = atmosphere;
  const palette = SEASON_COLORS[season];
  const isWinter = season === 'winter' || weather === 'snow';
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';

  group.traverse((obj) => {
    // Snow caps on roofs, walls, rocks, pines
    if (obj.userData.winterSnow) {
      obj.visible = isWinter;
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
        obj.visible = season !== 'winter';
      } else if (role === 'willow' || role === 'maple') {
        obj.visible = season !== 'winter';
      } else if (role === 'banana') {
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

        if (m.userData.nightGlow) {
          m.emissiveIntensity = isNight ? 2.4 : isSunset ? 0.95 : 0.1;
        }
        if (m.userData.windowGlow) {
          m.emissiveIntensity = isNight ? 0.72 : isSunset ? 0.25 : 0.0;
        }
      }
    }
  });
}

/** Disposes geometries & per-instance materials safely without touching cached CanvasTextures */
export function disposeElementGroup(group: THREE.Object3D) {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
}
