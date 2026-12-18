#!/usr/bin/env node
/**
 * Reproducible 64-State (4 Seasons × 4 Weathers × 4 Times) WebGL CDP Matrix Probe CLI
 * for 「苏州园林博览馆」 (S9.5 Atmospheric Physical Consistency Regression Gate).
 *
 * Zero external npm dependencies: uses Node 20+/24 built-in `http`, `crypto`, `WebSocket`
 * and system Chrome/Chromium via Chrome DevTools Protocol (CDP).
 *
 * Usage:
 *   node scripts/audit-matrix-probe.mjs                           # Default 43 curated outlier + UNESCO-9 VPs (2,752 states)
 *   node scripts/audit-matrix-probe.mjs --strict                  # Fail non-zero if any S9.5 physical gate fails
 *   node scripts/audit-matrix-probe.mjs --all                     # Full 108 gardens × all viewpoints (27,968 states)
 *   node scripts/audit-matrix-probe.mjs --all --shard=0/4         # Parallel shard 0 of 4 over all 108 gardens
 *   node scripts/audit-matrix-probe.mjs --url=http://localhost:4173
 *   node scripts/audit-matrix-probe.mjs --gardens=拙政园,北寺塔
 *   node scripts/audit-matrix-probe.mjs --limit=2                 # Smoke-test first N viewpoints
 *   node scripts/audit-matrix-probe.mjs --json --out=matrix.json
 */

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const SEASONS = ['春', '夏', '秋', '冬'];
const WEATHERS = ['晴', '烟岚', '烟雨', '微雪'];
const TIMES = ['晨', '午', '夕', '夜游'];

/**
 * Curated 43 targeted viewpoints (2,752 live states) spanning UNESCO-9 flagship views
 * AND every R3 + R4 + R15 outlier category from the 27,968-state full-matrix audits:
 * - R4 residual luma<20 night views (寒山寺/v1, 沧浪亭/v1, 顾炎武故居/v1, 醉石山庄/v3) & near-20 views (拂水山庄/v3, 拙政园/v7, 西溪环翠/v3)
 * - R4/R15 brightest / white-wall overexposure & snow-vs-mist balance (五峰园/v1, 南石皮记/v2, 聚沙园/v1, 狮子林/v0, 赵园/v2, 墨客园/v2)
 * - R4/R15 tightest pairMin & smallest night-vs-morning/dusk lantern margins (玉涵堂/v1, 南半园/v1, 网师园/v1, 吴家花园/v1, 宝俭堂/v2)
 * - R3 sunset+rain reversal (拙政园/v5), night>dusk reversal (古松园/v1), darkest night & worst mist reversal (北寺塔/v1, 东山雕花楼/v2, 师俭园/v2)
 * - R3 4 zero-diff seasonal fingerprint VPs (耕乐堂/v1, 环翠山庄/v2, 惠和堂/v2, 怀古堂/v2)
 * - R3 weakest framing & non-framing seasonal VPs (小筑春深/v2,v3, 揖秀园/v2, 静思园/v1,
 *   怡园/v1,v2, 南园/v2, 忠王府/v1,v2, 狮子林/v1, 拙政园/v4)
 * - UNESCO-9 & high-sensitivity anchors (拙政园/v0,v1, 留园/v0,v1, 双塔影园/v0)
 */
const CURATED_TARGETS = [
  { garden: '拙政园', vps: [0, 1, 4, 5, 7] },
  { garden: '留园', vps: [0, 1] },
  { garden: '网师园', vps: [1] },
  { garden: '沧浪亭', vps: [1] },
  { garden: '狮子林', vps: [0, 1] },
  { garden: '五峰园', vps: [1] },
  { garden: '寒山寺', vps: [1] },
  { garden: '怡园', vps: [1, 2] },
  { garden: '南半园', vps: [1] },
  { garden: '赵园', vps: [2] },
  { garden: '南园', vps: [2] },
  { garden: '静思园', vps: [1] },
  { garden: '北寺塔', vps: [1] },
  { garden: '吴家花园', vps: [1] },
  { garden: '古松园', vps: [1] },
  { garden: '耕乐堂', vps: [1] },
  { garden: '聚沙园', vps: [1] },
  { garden: '拂水山庄', vps: [3] },
  { garden: '顾炎武故居', vps: [1] },
  { garden: '环翠山庄', vps: [2] },
  { garden: '西溪环翠', vps: [3] },
  { garden: '南石皮记', vps: [2] },
  { garden: '玉涵堂', vps: [1] },
  { garden: '小筑春深', vps: [2, 3] },
  { garden: '醉石山庄', vps: [3] },
  { garden: '忠王府', vps: [1, 2] },
  { garden: '墨客园', vps: [2] },
  { garden: '揖秀园', vps: [2] },
  { garden: '惠和堂', vps: [2] },
  { garden: '怀古堂', vps: [2] },
  { garden: '宝俭堂', vps: [2] },
  { garden: '东山雕花楼', vps: [2] },
  { garden: '师俭园', vps: [2] },
  { garden: '双塔影园', vps: [0] },
];

function parseCliArgs(argv) {
  const opts = {
    url: null,
    all: false,
    shardIndex: null,
    shardTotal: null,
    gardens: null,
    limit: null,
    json: false,
    strict: false,
    out: null,
    chromePath: process.env.CHROME_PATH || null,
    vpWaitMs: 1120,
  };
  for (const arg of argv) {
    if (arg === '--all') opts.all = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--strict') opts.strict = true;
    else if (arg.startsWith('--shard=')) {
      const [iStr, nStr] = arg.slice(8).split('/');
      const si = Number.parseInt(iStr, 10);
      const sn = Number.parseInt(nStr, 10);
      if (Number.isFinite(si) && Number.isFinite(sn) && sn > 0 && si >= 0 && si < sn) {
        opts.shardIndex = si;
        opts.shardTotal = sn;
      }
    } else if (arg.startsWith('--url=')) opts.url = arg.slice(6).replace(/\/+$/, '');
    else if (arg.startsWith('--gardens=')) {
      opts.gardens = arg
        .slice(10)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg.startsWith('--limit=')) {
      const n = Number.parseInt(arg.slice(8), 10);
      if (Number.isFinite(n) && n > 0) opts.limit = n;
    } else if (arg.startsWith('--out=')) opts.out = arg.slice(6);
    else if (arg.startsWith('--chrome=')) opts.chromePath = arg.slice(9);
    else if (arg.startsWith('--vp-wait-ms=')) {
      const n = Number.parseInt(arg.slice(13), 10);
      if (Number.isFinite(n) && n >= 200) opts.vpWaitMs = n;
    }
  }
  return opts;
}

function findChromeBinary(explicitPath) {
  const candidates = [
    explicitPath,
    process.env.CHROME_PATH,
    process.env.PLAYWRIGHT_CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(
    'No Chrome/Chromium binary found. Install Google Chrome or pass --chrome=/path/to/chrome (or set CHROME_PATH).',
  );
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function startDistServer(distDir) {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(
      `dist/index.html not found at ${distDir}. Run "npm run build" first or pass --url=http://localhost:4173.`,
    );
  }
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rawUrl = (req.url || '/').split('?')[0];
      let relPath = decodeURIComponent(rawUrl);
      if (relPath === '/') relPath = '/index.html';
      const resolved = path.resolve(distDir, `.${relPath}`);
      const safePath = resolved.startsWith(distDir) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
        ? resolved
        : path.join(distDir, 'index.html');
      const ext = path.extname(safePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(safePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

function launchChrome(chromeBin, userDataDir) {
  const isMac = process.platform === 'darwin';
  const flags = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--ignore-gpu-blocklist',
    '--enable-gpu',
    isMac ? '--use-angle=metal' : '--use-gl=angle',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1280,800',
    'about:blank',
  ];

  const proc = spawn(chromeBin, flags, { stdio: ['ignore', 'ignore', 'pipe'] });
  return new Promise((resolve, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error(`Timed out waiting for Chrome DevTools port. stderr:\n${stderrBuf}`));
    }, 20000);

    proc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve({ proc, browserWsUrl: match[1], port: Number(match[2]) });
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early with code ${code}. stderr:\n${stderrBuf}`));
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.eventHandlers = new Map();
  }

  async connect() {
    if (typeof globalThis.WebSocket !== 'function') {
      throw new Error('Node 22+ native WebSocket is required to run audit-matrix-probe.mjs.');
    }
    await new Promise((resolve, reject) => {
      const ws = new globalThis.WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(new Error(`CDP WebSocket error: ${err?.message || err}`)));
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id) {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            clearTimeout(entry.timer);
            if (msg.error) entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message}`));
            else entry.resolve(msg.result);
          }
        } else if (msg.method) {
          const listeners = this.eventHandlers.get(msg.method);
          if (listeners) {
            for (const fn of listeners) fn(msg.params);
          }
        }
      });
    });
  }

  on(method, fn) {
    if (!this.eventHandlers.has(method)) this.eventHandlers.set(method, []);
    this.eventHandlers.get(method).push(fn);
  }

  send(method, params = {}, timeoutMs = 25000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout (${timeoutMs}ms) on ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const desc =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Unknown Runtime.evaluate error';
      throw new Error(desc);
    }
    return res.result?.value;
  }

  close() {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('CDP closed'));
    }
    this.pending.clear();
    if (this.ws && this.ws.readyState === 1) {
      this.ws.close();
    }
  }
}

const INIT_PROBE_SCRIPT = `
(() => {
  if (window.__matrixProbeInstalled) return;
  window.__matrixProbeInstalled = true;
  window.__gls = { draws: 0, ctx: null };

  function wrapProto(proto) {
    if (!proto || proto.__matrixWrapped) return;
    proto.__matrixWrapped = true;
    const fns = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'];
    for (const name of fns) {
      const orig = proto[name];
      if (typeof orig !== 'function') continue;
      proto[name] = function (...args) {
        window.__gls.draws++;
        window.__gls.ctx = this;
        return orig.apply(this, args);
      };
    }
  }
  if (typeof WebGL2RenderingContext !== 'undefined') wrapProto(WebGL2RenderingContext.prototype);
  if (typeof WebGLRenderingContext !== 'undefined') wrapProto(WebGLRenderingContext.prototype);

  window.__getGlError = () => {
    try {
      const ctx = window.__gls.ctx || document.querySelector('canvas')?.getContext('webgl2') || document.querySelector('canvas')?.getContext('webgl');
      return ctx ? ctx.getError() : -1;
    } catch {
      return -1;
    }
  };

  let probeCanvas = null;
  let probeCtx = null;

  window.__decodeProbe = async (base64Jpeg) => {
    const resp = await fetch('data:image/jpeg;base64,' + base64Jpeg);
    const blob = await resp.blob();
    const bmp = await createImageBitmap(blob);
    const w = bmp.width;
    const h = bmp.height;
    if (!probeCanvas || probeCanvas.width !== w || probeCanvas.height !== h) {
      probeCanvas = document.createElement('canvas');
      probeCanvas.width = w;
      probeCanvas.height = h;
      probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
    }
    probeCtx.drawImage(bmp, 0, 0);
    bmp.close();
    const data = probeCtx.getImageData(0, 0, w, h).data;
    const totalPx = w * h;
    let sumL = 0;
    let sumL2 = 0;
    let sumSat = 0;
    const bR = new Float64Array(64);
    const bG = new Float64Array(64);
    const bB = new Float64Array(64);
    const bC = new Uint32Array(64);

    for (let y = 0; y < h; y++) {
      const by = Math.min(7, Math.floor((y * 8) / h));
      for (let x = 0; x < w; x++) {
        const bx = Math.min(7, Math.floor((x * 8) / w));
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        sumL += l;
        sumL2 += l * l;
        const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
        sumSat += mx - mn;
        const bi = by * 8 + bx;
        bR[bi] += r;
        bG[bi] += g;
        bB[bi] += b;
        bC[bi] += 1;
      }
    }

    const meanL = sumL / Math.max(1, totalPx);
    const varL = Math.max(0, sumL2 / Math.max(1, totalPx) - meanL * meanL);
    const blocks = new Array(192);
    for (let i = 0; i < 64; i++) {
      const c = bC[i] || 1;
      blocks[i * 3] = Math.round(bR[i] / c);
      blocks[i * 3 + 1] = Math.round(bG[i] / c);
      blocks[i * 3 + 2] = Math.round(bB[i] / c);
    }
    return {
      width: w,
      height: h,
      luma: Number(meanL.toFixed(2)),
      sd: Number(Math.sqrt(varL).toFixed(2)),
      sat: Number((sumSat / Math.max(1, totalPx)).toFixed(2)),
      blocks,
    };
  };

  window.__waitFrames = (n = 2) =>
    new Promise((resolve) => {
      let count = 0;
      const step = () => {
        count++;
        if (count >= n) resolve(true);
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
})();
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function blockDiff(a, b) {
  let sum = 0;
  for (let i = 0; i < 192; i++) {
    sum += Math.abs(a[i] - b[i]);
  }
  return sum / 192;
}

function round2(n) {
  return Number(n.toFixed(2));
}

function round1(n) {
  return Number(n.toFixed(1));
}

async function waitForCondition(cdp, jsExpr, timeoutMs = 15000, pollMs = 100) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await cdp.evalJs(jsExpr);
    if (val) return val;
    await sleep(pollMs);
  }
  throw new Error(`Timed out waiting for condition: ${jsExpr.slice(0, 120)}`);
}

async function enterImmerseMode(cdp) {
  await waitForCondition(
    cdp,
    `(() => {
      const btns = Array.from(document.querySelectorAll('header nav button, button'));
      const btn = btns.find((b) => b.textContent && b.textContent.includes('园林沉浸'));
      if (!btn) return false;
      btn.click();
      return true;
    })()`,
    15000,
  );
  await waitForCondition(
    cdp,
    `Boolean(document.querySelector('button[aria-haspopup="dialog"][aria-label^="切换园林"]') && document.querySelector('canvas'))`,
    20000,
  );
  await cdp.evalJs('window.__waitFrames(4)');
}

async function openSwitcherAndGetAllGardens(cdp) {
  await cdp.evalJs(`(() => {
    if (!document.querySelector('[role="dialog"][aria-label="切换苏州园林"]')) {
      document.querySelector('button[aria-haspopup="dialog"][aria-label^="切换园林"]')?.click();
    }
  })()`);

  await waitForCondition(
    cdp,
    `(() => {
      const dlg = document.querySelector('[role="dialog"][aria-label="切换苏州园林"]');
      if (!dlg) return false;
      const items = dlg.querySelectorAll('.museum-scroll button .font-serif-sc');
      return items.length >= 108 ? items.length : false;
    })()`,
    20000,
    150,
  );

  const names = await cdp.evalJs(`(() => {
    const dlg = document.querySelector('[role="dialog"][aria-label="切换苏州园林"]');
    return Array.from(dlg.querySelectorAll('.museum-scroll button .font-serif-sc')).map((el) => el.textContent.trim());
  })()`);

  // Close switcher cleanly
  await cdp.evalJs(`(() => {
    if (document.querySelector('[role="dialog"][aria-label="切换苏州园林"]')) {
      document.querySelector('button[aria-haspopup="dialog"][aria-label^="切换园林"]')?.click();
    }
  })()`);

  return names;
}

async function selectGardenByName(cdp, gardenName) {
  const alreadySelected = await cdp.evalJs(
    `document.querySelector('button[aria-haspopup="dialog"][aria-label^="切换园林"]')?.getAttribute('aria-label') === ${JSON.stringify(`切换园林，当前：${gardenName}`)}`,
  );

  if (!alreadySelected) {
    await cdp.evalJs(`(() => {
      if (!document.querySelector('[role="dialog"][aria-label="切换苏州园林"]')) {
        document.querySelector('button[aria-haspopup="dialog"][aria-label^="切换园林"]')?.click();
      }
    })()`);

    await waitForCondition(
      cdp,
      `(() => {
        const dlg = document.querySelector('[role="dialog"][aria-label="切换苏州园林"]');
        if (!dlg) return false;
        const btns = Array.from(dlg.querySelectorAll('.museum-scroll button'));
        const target = btns.find((b) => b.querySelector('.font-serif-sc')?.textContent?.trim() === ${JSON.stringify(gardenName)});
        if (!target) return false;
        target.click();
        return true;
      })()`,
      20000,
      120,
    );

    await waitForCondition(
      cdp,
      `document.querySelector('button[aria-haspopup="dialog"][aria-label^="切换园林"]')?.getAttribute('aria-label') === ${JSON.stringify(`切换园林，当前：${gardenName}`)}`,
      15000,
      100,
    );
  }

  // Wait for canvas and at least 3 rendered frames + 8x8 dummy capture to stabilize headless Metal viewport
  await waitForCondition(cdp, `Boolean(document.querySelector('canvas'))`, 15000);
  await cdp.evalJs('window.__waitFrames(4)');
  await cdp.send('Page.captureScreenshot', {
    format: 'jpeg',
    quality: 20,
    clip: { x: 0, y: 0, width: 8, height: 8, scale: 1 },
    fromSurface: true,
  });
  await cdp.evalJs('window.__waitFrames(2)');

  const info = await cdp.evalJs(`(() => {
    const canvas = document.querySelector('canvas');
    const r = canvas.getBoundingClientRect();
    const vpBtns = Array.from(document.querySelectorAll('button')).filter((b) => /^\\d+\\.\\s+/.test((b.textContent || '').trim()));
    return {
      rect: { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) },
      vpNames: vpBtns.map((b) => b.textContent.trim().replace(/^\\d+\\.\\s+/, '')),
    };
  })()`);
  return info;
}

async function selectViewpointIndex(cdp, vi, vpWaitMs) {
  const clicked = await cdp.evalJs(`(() => {
    const vpBtns = Array.from(document.querySelectorAll('button')).filter((b) => /^\\d+\\.\\s+/.test((b.textContent || '').trim()));
    const btn = vpBtns[${vi}];
    if (!btn) return null;
    btn.click();
    return btn.textContent.trim().replace(/^\\d+\\.\\s+/, '');
  })()`);
  if (!clicked) {
    throw new Error(`Viewpoint button index ${vi} not found`);
  }
  await sleep(vpWaitMs);
  await cdp.evalJs('window.__waitFrames(3)');
  const isActive = await cdp.evalJs(`(() => {
    const vpBtns = Array.from(document.querySelectorAll('button')).filter((b) => /^\\d+\\.\\s+/.test((b.textContent || '').trim()));
    const btn = vpBtns[${vi}];
    return Boolean(btn && btn.className.includes('bg-[#E5B977]'));
  })()`);
  return { vpName: clicked, isActive };
}

async function applyAtmosphereAndProbe(cdp, rect, s, w, t, prevDraws) {
  async function attempt() {
    const stateCheck = await cdp.evalJs(`(async () => {
      const clickIfNeeded = (label) => {
        const b = document.querySelector('button[aria-label="' + label + '"]');
        if (!b) return false;
        if (b.getAttribute('aria-pressed') !== 'true') b.click();
        return true;
      };
      const okS = clickIfNeeded(${JSON.stringify(`季节：${s}`)});
      const okW = clickIfNeeded(${JSON.stringify(`天气：${w}`)});
      const okT = clickIfNeeded(${JSON.stringify(`时段：${t}`)});
      await window.__waitFrames(2);
      const pS = document.querySelector('button[aria-label=${JSON.stringify(`季节：${s}`)}]')?.getAttribute('aria-pressed') === 'true';
      const pW = document.querySelector('button[aria-label=${JSON.stringify(`天气：${w}`)}]')?.getAttribute('aria-pressed') === 'true';
      const pT = document.querySelector('button[aria-label=${JSON.stringify(`时段：${t}`)}]')?.getAttribute('aria-pressed') === 'true';
      return {
        found: okS && okW && okT,
        pressed: pS && pW && pT,
        glErr: window.__getGlError(),
        draws: window.__gls.draws,
      };
    })()`);

    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 40,
      clip: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        scale: 0.25,
      },
      fromSurface: true,
    });

    const b64 = shot.data;
    const rawBuf = Buffer.from(b64, 'base64');
    const bytes = rawBuf.length;
    const sha10 = crypto.createHash('sha1').update(rawBuf).digest('hex').slice(0, 10);
    const decoded = await cdp.evalJs(`window.__decodeProbe(${JSON.stringify(b64)})`);

    const dd = prevDraws === null ? 999 : stateCheck.draws - prevDraws;
    const ok =
      stateCheck.found &&
      stateCheck.pressed &&
      stateCheck.glErr === 0 &&
      bytes >= 2200 &&
      decoded.luma >= 2.5 &&
      decoded.sd >= 1.0 &&
      dd > 0 &&
      Array.isArray(decoded.blocks) &&
      decoded.blocks.length === 192;

    return {
      ok,
      pressed: stateCheck.pressed,
      glErr: stateCheck.glErr,
      draws: stateCheck.draws,
      dd,
      bytes,
      sha10,
      luma: decoded.luma,
      sd: decoded.sd,
      sat: decoded.sat,
      blocks: decoded.blocks,
    };
  }

  let res = await attempt();
  if (!res.ok) {
    await sleep(90);
    await cdp.evalJs('window.__waitFrames(2)');
    res = await attempt();
  }
  return res;
}

function analyzeVpStates(gardenName, vi, vpName, states) {
  const byKey = new Map();
  for (const st of states) {
    byKey.set(`${st.s}|${st.w}|${st.t}`, st);
  }

  const avgLuma = (filterFn) => {
    const arr = states.filter(filterFn);
    return arr.reduce((acc, x) => acc + x.luma, 0) / Math.max(1, arr.length);
  };

  const lumaMorning = avgLuma((x) => x.t === '晨');
  const lumaNoon = avgLuma((x) => x.t === '午');
  const lumaSunset = avgLuma((x) => x.t === '夕');
  const lumaNight = avgLuma((x) => x.t === '夜游');

  const lumaClear = avgLuma((x) => x.w === '晴');
  const lumaMist = avgLuma((x) => x.w === '烟岚');
  const lumaRain = avgLuma((x) => x.w === '烟雨');
  const lumaSnow = avgLuma((x) => x.w === '微雪');

  const nightDarkerThanAll = lumaNight < lumaMorning && lumaNight < lumaNoon && lumaNight < lumaSunset;
  const nightDarkerThanNoonBy2 = lumaNight < lumaNoon - 2;
  const rainDarkerThanSunny = lumaRain < lumaClear;
  const rainDarkerThanSunnyBy2 = lumaRain < lumaClear - 2;
  const mistBrighterThanSunny = lumaMist > lumaClear;
  const mistBrighterThanSunnyBy2 = lumaMist > lumaClear + 2;
  const snowBrighterThanSunny = lumaSnow > lumaClear;
  const snowBrighterThanSunnyBy2 = lumaSnow > lumaClear + 2;

  // Adjacent season sensitivity (48 pairs = 16 weather×time × 3 adjacent season steps)
  let sDiffSum = 0;
  let sDiffCount = 0;
  let zeroDiffSeasonPairs = 0;
  let sU1Count = 0;
  let minSeasonPairDiff = Infinity;
  let dawnNoonMinStep = Infinity;
  let dawnNoonMinCtx = null;

  for (const w of WEATHERS) {
    for (const t of TIMES) {
      for (let si = 0; si < SEASONS.length - 1; si++) {
        const a = byKey.get(`${SEASONS[si]}|${w}|${t}`);
        const b = byKey.get(`${SEASONS[si + 1]}|${w}|${t}`);
        if (a && b) {
          const d = blockDiff(a.blocks, b.blocks);
          sDiffSum += d;
          sDiffCount++;
          if (d < minSeasonPairDiff) minSeasonPairDiff = d;
          if (d < 1.0) sU1Count++;
          if (Number(d.toFixed(2)) === 0) zeroDiffSeasonPairs++;
        }
      }
    }
  }

  // Per-viewpoint 4x4 Time × Weather luma and R-B (color temperature) matrices
  const blockRMinusB = (blocks) => {
    let rbSum = 0;
    const count = Math.floor(blocks.length / 3);
    for (let i = 0; i < count; i++) {
      rbSum += blocks[i * 3] - blocks[i * 3 + 2];
    }
    return count > 0 ? rbSum / count : 0;
  };
  const lumaTW = TIMES.map((t) =>
    WEATHERS.map((w) => {
      const subset = states.filter((st) => st.t === t && st.w === w);
      return subset.reduce((acc, st) => acc + st.luma, 0) / Math.max(1, subset.length);
    }),
  );
  const rbTW = TIMES.map((t) =>
    WEATHERS.map((w) => {
      const subset = states.filter((st) => st.t === t && st.w === w);
      return subset.reduce((acc, st) => acc + blockRMinusB(st.blocks), 0) / Math.max(1, subset.length);
    }),
  );

  for (const s of SEASONS) {
    for (const w of WEATHERS) {
      const a = byKey.get(`${s}|${w}|晨`);
      const b = byKey.get(`${s}|${w}|午`);
      if (a && b) {
        const d = blockDiff(a.blocks, b.blocks);
        if (d < dawnNoonMinStep) {
          dawnNoonMinStep = d;
          dawnNoonMinCtx = `${s}·${w}`;
        }
      }
    }
  }

  const sSens = sDiffCount > 0 ? round2(sDiffSum / sDiffCount) : 0;

  // All-pairs minimum fingerprint diff (64*63/2 = 2,016 pairs)
  let minPairDiff = Infinity;
  let minPairRef = null;
  for (let i = 0; i < states.length; i++) {
    for (let j = i + 1; j < states.length; j++) {
      const d = blockDiff(states[i].blocks, states[j].blocks);
      if (d < minPairDiff) {
        minPairDiff = d;
        minPairRef = `${states[i].s}${states[i].w}${states[i].t} vs ${states[j].s}${states[j].w}${states[j].t}`;
      }
    }
  }

  const lumaUnder20 = states.filter((st) => st.luma < 20);
  const lumaOver160 = states.filter((st) => st.luma >= 160);
  const minLumaState = states.reduce((best, st) => (st.luma < best.luma ? st : best), states[0]);
  const maxLumaState = states.reduce((best, st) => (st.luma > best.luma ? st : best), states[0]);
  const snowBrighterThanMist = lumaSnow > lumaMist;
  const noonBrighterThanMorning = lumaNoon > lumaMorning;

  return {
    garden: gardenName,
    vi,
    vpName,
    statesCount: states.length,
    statesOk: states.filter((s) => s.ok).length,
    statesFail: states.filter((s) => !s.ok).length,
    glError: states.filter((s) => s.glErr !== 0).length,
    luma: {
      morning: round1(lumaMorning),
      noon: round1(lumaNoon),
      sunset: round1(lumaSunset),
      night: round1(lumaNight),
      clear: round1(lumaClear),
      mist: round1(lumaMist),
      rain: round1(lumaRain),
      snow: round1(lumaSnow),
      min: minLumaState.luma,
      minCtx: `${minLumaState.s}·${minLumaState.w}·${minLumaState.t}`,
      max: maxLumaState.luma,
      maxCtx: `${maxLumaState.s}·${maxLumaState.w}·${maxLumaState.t}`,
    },
    lumaUnder20Count: lumaUnder20.length,
    lumaOver160Count: lumaOver160.length,
    nightDarkerThanAll,
    nightDarkerThanNoonBy2,
    rainDarkerThanSunny,
    rainDarkerThanSunnyBy2,
    mistBrighterThanSunny,
    mistBrighterThanSunnyBy2,
    snowBrighterThanSunny,
    snowBrighterThanSunnyBy2,
    snowBrighterThanMist,
    noonBrighterThanMorning,
    sSens,
    sU1Count,
    minSeasonPairDiff: round2(minSeasonPairDiff === Infinity ? 0 : minSeasonPairDiff),
    minPairDiff: round2(minPairDiff === Infinity ? 0 : minPairDiff),
    minPairRef,
    zeroDiffSeasonPairs,
    dawnNoonMinStep: round2(dawnNoonMinStep === Infinity ? 0 : dawnNoonMinStep),
    dawnNoonMinCtx,
    lumaTW: lumaTW.map((row) => row.map(round2)),
    rbTW: rbTW.map((row) => row.map(round2)),
  };
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const startedAt = Date.now();
  const chromeBin = findChromeBinary(opts.chromePath);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'suzhou-matrix-chrome-'));

  let serverHandle = null;
  let chromeProc = null;
  let cdp = null;

  const cleanup = async () => {
    try {
      if (cdp) cdp.close();
    } catch {}
    try {
      if (chromeProc && !chromeProc.killed) {
        chromeProc.kill('SIGTERM');
        await sleep(300);
        if (!chromeProc.killed) chromeProc.kill('SIGKILL');
      }
    } catch {}
    try {
      if (serverHandle) await serverHandle.close();
    } catch {}
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  };

  process.on('SIGINT', async () => {
    await cleanup();
    process.exit(130);
  });
  process.on('SIGTERM', async () => {
    await cleanup();
    process.exit(143);
  });

  try {
    let baseUrl = opts.url;
    if (!baseUrl) {
      serverHandle = await startDistServer(DIST_DIR);
      baseUrl = serverHandle.url;
    }

    const launched = await launchChrome(chromeBin, userDataDir);
    chromeProc = launched.proc;

    const listResp = await fetch(`http://127.0.0.1:${launched.port}/json/list`);
    const targets = await listResp.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error('Could not find Chrome page DevTools target.');
    }

    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    const pageErrors = [];
    cdp.on('Runtime.exceptionThrown', (params) => {
      pageErrors.push(params?.exceptionDetails?.text || 'Uncaught runtime exception');
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params?.type === 'error') {
        pageErrors.push((params.args || []).map((a) => a.value ?? a.description).join(' '));
      }
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: INIT_PROBE_SCRIPT });
    await cdp.send('Page.navigate', { url: baseUrl });
    await sleep(900);

    await enterImmerseMode(cdp);
    const allGardenNames = await openSwitcherAndGetAllGardens(cdp);

    // Build target list
    let targetPlan = [];
    if (opts.all) {
      targetPlan = allGardenNames.map((name) => ({ garden: name, vps: null }));
    } else if (opts.gardens && opts.gardens.length > 0) {
      // Explicit --gardens=<names> audits ALL viewpoints of each requested garden so local edits never skip sibling VPs.
      targetPlan = opts.gardens.map((name) => ({
        garden: name,
        vps: null,
      }));
    } else {
      targetPlan = CURATED_TARGETS.map((c) => ({ ...c }));
    }
    if (opts.shardTotal !== null && opts.shardIndex !== null) {
      targetPlan = targetPlan.filter((_, idx) => idx % opts.shardTotal === opts.shardIndex);
    }

    const vpReports = [];
    let totalStatesOk = 0;
    let totalStatesFail = 0;
    let totalGlError = 0;
    let totalLumaUnder20 = 0;
    let totalLumaOver160 = 0;
    let totalZeroDiffSeasonPairs = 0;
    let globalMinLuma = Infinity;
    let globalMinLumaRef = null;
    let globalMaxLuma = -Infinity;
    let globalMaxLumaRef = null;
    let globalMinPairDiff = Infinity;
    let globalMinPairRef = null;
    let globalDawnNoonMinStep = Infinity;
    let globalDawnNoonMinRef = null;
    const allHashes = new Set();

    let vpsCompleted = 0;

    for (const item of targetPlan) {
      if (opts.limit && vpsCompleted >= opts.limit) break;

      const { rect, vpNames } = await selectGardenByName(cdp, item.garden);
      const vpIndices =
        item.vps === null
          ? vpNames.map((_, idx) => idx)
          : item.vps.filter((idx) => idx >= 0 && idx < vpNames.length);

      let prevDraws = null;

      for (const vi of vpIndices) {
        if (opts.limit && vpsCompleted >= opts.limit) break;

        const { vpName } = await selectViewpointIndex(cdp, vi, opts.vpWaitMs);
        const states = [];

        for (const s of SEASONS) {
          for (const w of WEATHERS) {
            for (const t of TIMES) {
              const probe = await applyAtmosphereAndProbe(cdp, rect, s, w, t, prevDraws);
              prevDraws = probe.draws;
              allHashes.add(probe.sha10);
              states.push({ s, w, t, ...probe });
            }
          }
        }

        const vpReport = analyzeVpStates(item.garden, vi, vpName, states);
        vpReports.push(vpReport);

        totalStatesOk += vpReport.statesOk;
        totalStatesFail += vpReport.statesFail;
        totalGlError += vpReport.glError;
        totalLumaUnder20 += vpReport.lumaUnder20Count;
        totalLumaOver160 += vpReport.lumaOver160Count;
        totalZeroDiffSeasonPairs += vpReport.zeroDiffSeasonPairs;

        if (vpReport.luma.min < globalMinLuma) {
          globalMinLuma = vpReport.luma.min;
          globalMinLumaRef = `${item.garden}/v${vi} (${vpName}) ${vpReport.luma.minCtx}`;
        }
        if (vpReport.luma.max > globalMaxLuma) {
          globalMaxLuma = vpReport.luma.max;
          globalMaxLumaRef = `${item.garden}/v${vi} (${vpName}) ${vpReport.luma.maxCtx}`;
        }
        if (vpReport.minPairDiff < globalMinPairDiff) {
          globalMinPairDiff = vpReport.minPairDiff;
          globalMinPairRef = `${item.garden}/v${vi} (${vpName}) ${vpReport.minPairRef}`;
        }
        if (vpReport.dawnNoonMinStep < globalDawnNoonMinStep) {
          globalDawnNoonMinStep = vpReport.dawnNoonMinStep;
          globalDawnNoonMinRef = `${item.garden}/v${vi} (${vpName}) ${vpReport.dawnNoonMinCtx}`;
        }

        vpsCompleted++;
        if (!opts.json) {
          process.stderr.write(
            `[matrix ${vpsCompleted}] ${item.garden}/v${vi} (${vpName}) ok=${vpReport.statesOk}/64 min=${vpReport.luma.min} max=${vpReport.luma.max} sSens=${vpReport.sSens} pMin=${vpReport.minPairDiff} mist-clr=${round1(vpReport.luma.mist - vpReport.luma.clear)} snow-mist=${round1(vpReport.luma.snow - vpReport.luma.mist)} noon-morn=${round1(vpReport.luma.noon - vpReport.luma.morning)} night-dusk=${round1(vpReport.luma.night - vpReport.luma.sunset)}\n`,
          );
        }
      }
    }

    const vpCount = Math.max(1, vpReports.length);
    const nightDarkerCount = vpReports.filter((r) => r.nightDarkerThanAll).length;
    const rainDarkerCount = vpReports.filter((r) => r.rainDarkerThanSunnyBy2).length;
    const mistBrighterCount = vpReports.filter((r) => r.mistBrighterThanSunnyBy2).length;
    const snowBrighterCount = vpReports.filter((r) => r.snowBrighterThanSunnyBy2).length;
    const snowOverMistCount = vpReports.filter((r) => r.snowBrighterThanMist).length;
    const noonOverMorningCount = vpReports.filter((r) => r.noonBrighterThanMorning).length;
    const weakSeasonVpsUnder1 = vpReports.filter((r) => r.sSens < 1.0).length;
    const weakSeasonVpsUnder2 = vpReports.filter((r) => r.sSens < 2.0).length;
    const sU1TotalCount = vpReports.reduce((acc, r) => acc + (r.sU1Count || 0), 0);
    const pairMinUnder1Count = vpReports.filter((r) => r.minPairDiff < 1.0).length;
    const avgOf = (fn) => round2(vpReports.reduce((s, r) => s + fn(r), 0) / vpCount);
    const lumaByTimeWeather = Object.fromEntries(
      TIMES.map((t, ti) => [
        t,
        Object.fromEntries(WEATHERS.map((w, wi) => [w, avgOf((r) => r.lumaTW[ti][wi])])),
      ]),
    );
    const rbByTimeWeather = Object.fromEntries(
      TIMES.map((t, ti) => [
        t,
        Object.fromEntries(WEATHERS.map((w, wi) => [w, avgOf((r) => r.rbTW[ti][wi])])),
      ]),
    );

    const summary = {
      generatedAt: new Date().toISOString(),
      mode: opts.all
        ? opts.shardTotal
          ? `all-108-shard-${opts.shardIndex}of${opts.shardTotal}`
          : 'all-108'
        : opts.gardens
          ? 'custom-gardens'
          : `curated-${vpReports.length}`,
      targetUrl: baseUrl,
      durationSec: round1((Date.now() - startedAt) / 1000),
      viewpointsAudited: vpReports.length,
      totalStates: totalStatesOk + totalStatesFail,
      statesOk: totalStatesOk,
      statesFail: totalStatesFail,
      glError: totalGlError,
      pageErrorsCount: pageErrors.length,
      uniqueProbeHashes: allHashes.size,
      lumaUnder20Count: totalLumaUnder20,
      lumaOver160Count: totalLumaOver160,
      minLuma: globalMinLuma === Infinity ? 0 : globalMinLuma,
      minLumaRef: globalMinLumaRef,
      maxLuma: globalMaxLuma === -Infinity ? 0 : globalMaxLuma,
      maxLumaRef: globalMaxLumaRef,
      lumaByTime: {
        morning: avgOf((r) => r.luma.morning),
        noon: avgOf((r) => r.luma.noon),
        sunset: avgOf((r) => r.luma.sunset),
        night: avgOf((r) => r.luma.night),
      },
      lumaByWeather: {
        clear: avgOf((r) => r.luma.clear),
        mist: avgOf((r) => r.luma.mist),
        rain: avgOf((r) => r.luma.rain),
        snow: avgOf((r) => r.luma.snow),
      },
      lumaByTimeWeather,
      rbByTimeWeather,
      nightDarkerThanAllPct: round1((nightDarkerCount / vpCount) * 100),
      rainDarkerThanSunnyPct: round1((rainDarkerCount / vpCount) * 100),
      mistBrighterThanSunnyPct: round1((mistBrighterCount / vpCount) * 100),
      snowBrighterThanSunnyPct: round1((snowBrighterCount / vpCount) * 100),
      snowBrighterThanMistPct: round1((snowOverMistCount / vpCount) * 100),
      noonBrighterThanMorningPct: round1((noonOverMorningCount / vpCount) * 100),
      avgNoonMinusMorning: avgOf((r) => r.luma.noon - r.luma.morning),
      zeroDiffSeasonPairs: totalZeroDiffSeasonPairs,
      sU1TotalCount,
      weakSeasonVpsUnder1,
      weakSeasonVpsUnder2,
      pairMinUnder1Count,
      minPairDiff: globalMinPairDiff === Infinity ? 0 : globalMinPairDiff,
      minPairRef: globalMinPairRef,
      avgSeasonSensitivity: round2(
        vpReports.reduce((s, r) => s + r.sSens, 0) / vpCount,
      ),
      dawnNoonMinStep: globalDawnNoonMinStep === Infinity ? 0 : globalDawnNoonMinStep,
      dawnNoonMinRef: globalDawnNoonMinRef,
      exceptions: {
        nightNotDarkest: vpReports
          .filter((r) => !r.nightDarkerThanAll)
          .map((r) => `${r.garden}/v${r.vi} (night ${r.luma.night} vs sunset ${r.luma.sunset})`),
        rainNotDarker: vpReports
          .filter((r) => !r.rainDarkerThanSunnyBy2)
          .map((r) => `${r.garden}/v${r.vi} (rain ${r.luma.rain} vs clear ${r.luma.clear})`),
        mistNotBrighter: vpReports
          .filter((r) => !r.mistBrighterThanSunnyBy2)
          .map((r) => `${r.garden}/v${r.vi} (mist ${r.luma.mist} vs clear ${r.luma.clear})`),
        snowNotBrighter: vpReports
          .filter((r) => !r.snowBrighterThanSunnyBy2)
          .map((r) => `${r.garden}/v${r.vi} (snow ${r.luma.snow} vs clear ${r.luma.clear})`),
        mistOverSnow: vpReports
          .filter((r) => !r.snowBrighterThanMist)
          .map((r) => `${r.garden}/v${r.vi} (mist ${r.luma.mist} vs snow ${r.luma.snow})`),
        morningOverNoon: vpReports
          .filter((r) => !r.noonBrighterThanMorning)
          .map((r) => `${r.garden}/v${r.vi} (morning ${r.luma.morning} vs noon ${r.luma.noon})`),
        weakSeasonVps: vpReports
          .filter((r) => r.sSens < 1.0)
          .map((r) => `${r.garden}/v${r.vi} (${r.vpName}: sSens=${r.sSens})`),
        tightPairMinVps: vpReports
          .filter((r) => r.minPairDiff < 1.0)
          .map((r) => `${r.garden}/v${r.vi} (${r.minPairDiff} @ ${r.minPairRef})`),
        darkVpsUnder20: vpReports
          .filter((r) => r.lumaUnder20Count > 0)
          .map((r) => `${r.garden}/v${r.vi} (${r.lumaUnder20Count} states, min=${r.luma.min} @ ${r.luma.minCtx})`),
        overExposedVps160: vpReports
          .filter((r) => r.lumaOver160Count > 0)
          .map((r) => `${r.garden}/v${r.vi} (${r.lumaOver160Count} states, max=${r.luma.max} @ ${r.luma.maxCtx})`),
      },
      viewpoints: vpReports,
      pageErrors,
    };

    if (opts.out) {
      fs.writeFileSync(path.resolve(ROOT_DIR, opts.out), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
    }

    if (opts.json) {
      process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    } else {
      const lines = [];
      lines.push('# 苏州园林博览馆 · 全天候 64 状态 WebGL 探针回归报告（S9.5）');
      lines.push('');
      lines.push(
        `- **运行模式**：\`${summary.mode}\`（${summary.viewpointsAudited} 机位 × 64 组合 = **${summary.totalStates}** 状态，耗时 ${summary.durationSec}s）`,
      );
      lines.push(
        `- **状态完整性**：\`statesOk=${summary.statesOk}\`, \`statesFail=${summary.statesFail}\`, \`glError=${summary.glError}\`, \`pageErrors=${summary.pageErrorsCount}\`, 唯一探针哈希 ${summary.uniqueProbeHashes}/${summary.totalStates}`,
      );
      lines.push(
        `- **亮度范围与底线**：\`lumaUnder20Count=${summary.lumaUnder20Count}\`（最低 **${summary.minLuma}** @ ${summary.minLumaRef}）| \`lumaOver160Count=${summary.lumaOver160Count}\`（最高 **${summary.maxLuma}** @ ${summary.maxLumaRef}）`,
      );
      lines.push(
        `- **维度均值**：时段 午 **${summary.lumaByTime.noon}** / 晨 **${summary.lumaByTime.morning}** / 夕 **${summary.lumaByTime.sunset}** / 夜 **${summary.lumaByTime.night}** | 天气 雪 **${summary.lumaByWeather.snow}** / 岚 **${summary.lumaByWeather.mist}** / 晴 **${summary.lumaByWeather.clear}** / 雨 **${summary.lumaByWeather.rain}**`,
      );
      lines.push(
        `- **物理方向性命中率**：` +
          `夜游最暗 **${summary.nightDarkerThanAllPct}%** | ` +
          `烟雨<晴(-2) **${summary.rainDarkerThanSunnyPct}%** | ` +
          `烟岚>晴(+2) **${summary.mistBrighterThanSunnyPct}%** | ` +
          `微雪>晴(+2) **${summary.snowBrighterThanSunnyPct}%** | ` +
          `微雪>烟岚 **${summary.snowBrighterThanMistPct}%** | ` +
          `午>晨 **${summary.noonBrighterThanMorningPct}%** (均差 ${summary.avgNoonMinusMorning >= 0 ? `+${summary.avgNoonMinusMorning}` : summary.avgNoonMinusMorning})`,
      );
      lines.push(
        `- **四季与状态分离度**：\`zeroDiffSeasonPairs=${summary.zeroDiffSeasonPairs}\`, \`sU1=${summary.sU1TotalCount}\`, \`weakSeasonVpsUnder1=${summary.weakSeasonVpsUnder1}\`, \`weakSeasonVpsUnder2=${summary.weakSeasonVpsUnder2}\`（均 sSens **${summary.avgSeasonSensitivity}**）, \`pairMinUnder1=${summary.pairMinUnder1Count}\`（min **${summary.minPairDiff}** @ ${summary.minPairRef}）, \`dawnNoonMinStep=${summary.dawnNoonMinStep}\` (@ ${summary.dawnNoonMinRef})`,
      );
      lines.push(
        `- **色温矩阵 R−B（晴/岚/雨/雪）**：晨 \`${WEATHERS.map((w) => summary.rbByTimeWeather['晨'][w]).join(' / ')}\` | 午 \`${WEATHERS.map((w) => summary.rbByTimeWeather['午'][w]).join(' / ')}\` | 夕 \`${WEATHERS.map((w) => summary.rbByTimeWeather['夕'][w]).join(' / ')}\` | 夜 \`${WEATHERS.map((w) => summary.rbByTimeWeather['夜游'][w]).join(' / ')}\``,
      );
      lines.push('');
      lines.push('| 园林/机位 | 机位名 | ok | min/max | 岚-晴 | 雪-岚 | 雨-晴 | 午-晨 | 夜-夕 | sSens | pairMin | 晨→午最小 |');
      lines.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
      for (const r of vpReports) {
        const fmtD = (v) => (v >= 0 ? `+${v}` : `${v}`);
        const dMist = round1(r.luma.mist - r.luma.clear);
        const dSnowMist = round1(r.luma.snow - r.luma.mist);
        const dRain = round1(r.luma.rain - r.luma.clear);
        const dNoonMorn = round1(r.luma.noon - r.luma.morning);
        const dNight = round1(r.luma.night - r.luma.sunset);
        lines.push(
          `| ${r.garden}/v${r.vi} | ${r.vpName} | ${r.statesOk}/64 | ${r.luma.min}/${r.luma.max} | ${fmtD(dMist)} | ${fmtD(dSnowMist)} | ${fmtD(dRain)} | ${fmtD(dNoonMorn)} | ${fmtD(dNight)} | ${r.sSens} | ${r.minPairDiff} | ${r.dawnNoonMinStep} |`,
        );
      }
      lines.push('');
      lines.push('## Summary JSON');
      lines.push('```json');
      lines.push(
        JSON.stringify(
          {
            statesOk: summary.statesOk,
            statesFail: summary.statesFail,
            glError: summary.glError,
            lumaUnder20Count: summary.lumaUnder20Count,
            lumaOver160Count: summary.lumaOver160Count,
            minLuma: summary.minLuma,
            maxLuma: summary.maxLuma,
            lumaByTime: summary.lumaByTime,
            lumaByWeather: summary.lumaByWeather,
            lumaByTimeWeather: summary.lumaByTimeWeather,
            rbByTimeWeather: summary.rbByTimeWeather,
            nightDarkerThanAllPct: summary.nightDarkerThanAllPct,
            rainDarkerThanSunnyPct: summary.rainDarkerThanSunnyPct,
            mistBrighterThanSunnyPct: summary.mistBrighterThanSunnyPct,
            snowBrighterThanSunnyPct: summary.snowBrighterThanSunnyPct,
            snowBrighterThanMistPct: summary.snowBrighterThanMistPct,
            noonBrighterThanMorningPct: summary.noonBrighterThanMorningPct,
            avgNoonMinusMorning: summary.avgNoonMinusMorning,
            zeroDiffSeasonPairs: summary.zeroDiffSeasonPairs,
            sU1TotalCount: summary.sU1TotalCount,
            weakSeasonVpsUnder1: summary.weakSeasonVpsUnder1,
            weakSeasonVpsUnder2: summary.weakSeasonVpsUnder2,
            pairMinUnder1Count: summary.pairMinUnder1Count,
            minPairDiff: summary.minPairDiff,
            avgSeasonSensitivity: summary.avgSeasonSensitivity,
            dawnNoonMinStep: summary.dawnNoonMinStep,
            exceptions: summary.exceptions,
          },
          null,
          2,
        ),
      );
      lines.push('```');
      lines.push('');
      process.stdout.write(`${lines.join('\n')}\n`);
    }

    if (opts.strict) {
      const strictFailures = [];
      if (summary.statesFail > 0) strictFailures.push(`statesFail=${summary.statesFail}`);
      if (summary.glError > 0) strictFailures.push(`glError=${summary.glError}`);
      if (summary.pageErrorsCount > 0) strictFailures.push(`pageErrors=${summary.pageErrorsCount}`);
      if (summary.lumaUnder20Count > 0) strictFailures.push(`lumaUnder20Count=${summary.lumaUnder20Count}`);
      if (summary.lumaOver160Count > 0) strictFailures.push(`lumaOver160Count=${summary.lumaOver160Count}`);
      if (summary.nightDarkerThanAllPct < 100) strictFailures.push(`nightDarkerThanAllPct=${summary.nightDarkerThanAllPct}%`);
      if (summary.rainDarkerThanSunnyPct < 100) strictFailures.push(`rainDarkerThanSunnyPct=${summary.rainDarkerThanSunnyPct}%`);
      if (summary.snowBrighterThanSunnyPct < 100) strictFailures.push(`snowBrighterThanSunnyPct=${summary.snowBrighterThanSunnyPct}%`);
      if (summary.mistBrighterThanSunnyPct < 100) strictFailures.push(`mistBrighterThanSunnyPct=${summary.mistBrighterThanSunnyPct}%`);
      if (summary.lumaByWeather.snow <= summary.lumaByWeather.mist) {
        strictFailures.push(`snowMean(${summary.lumaByWeather.snow})<=mistMean(${summary.lumaByWeather.mist})`);
      }
      if (summary.snowBrighterThanMistPct < 100) {
        strictFailures.push(`snowBrighterThanMistPct=${summary.snowBrighterThanMistPct}%`);
      }
      if (summary.noonBrighterThanMorningPct < 100) {
        strictFailures.push(`noonBrighterThanMorningPct=${summary.noonBrighterThanMorningPct}%`);
      }
      if (summary.avgNoonMinusMorning < 2.0) {
        strictFailures.push(`avgNoonMinusMorning=${summary.avgNoonMinusMorning}<2.0`);
      }
      if (summary.zeroDiffSeasonPairs > 0) strictFailures.push(`zeroDiffSeasonPairs=${summary.zeroDiffSeasonPairs}`);
      if (summary.sU1TotalCount > 0) strictFailures.push(`sU1TotalCount=${summary.sU1TotalCount}`);
      if (summary.weakSeasonVpsUnder2 > 0) strictFailures.push(`weakSeasonVpsUnder2=${summary.weakSeasonVpsUnder2}`);
      if (summary.pairMinUnder1Count > 0) strictFailures.push(`pairMinUnder1Count=${summary.pairMinUnder1Count}`);
      if (strictFailures.length > 0) {
        if (!opts.json) {
          console.error(`[audit:matrix --strict] FAILED: ${strictFailures.join(', ')}`);
        }
        process.exitCode = 1;
      }
    }
  } finally {
    await cleanup();
  }
}

main().catch((err) => {
  console.error('[audit:matrix] Failed:', err);
  process.exitCode = 1;
});
