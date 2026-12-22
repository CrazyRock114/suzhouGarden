#!/usr/bin/env node
// knowledge/kb/tools/fetch-open.mjs — 抓取开放来源快照（维基文库 Wikisource 文本 + Wikidata 园林实体）
// 用法：node knowledge/kb/tools/fetch-open.mjs [--only=wikisource|wikidata] [--force]
//
// 说明：
//   - 本脚本是知识库唯一联网的抓取工具；build/audit 均离线读取本脚本产出的快照与索引。
//   - 所有页面均逐页记录 revid / timestamp / sha1 / 本地 sha256 / 页面 URL，便于复核与追溯。
//   - 维基文库对匿名 API 调用限流严格（短间隔会返回纯文本 "You are making too many requests to the API."），
//     因此按批（默认 6 页/请求）抓取并保持 ≥6s 间隔，失败时指数退避重试。
//   - 只抓取公有领域古籍（PD-old）的转录文本；维基文库转录部分以 CC BY-SA 4.0 授权，古籍原文本身属公有领域。

import fs from 'node:fs';
import path from 'node:path';
import {
  SOURCES_DIR, rel, readText, readJson, writeJson, sha256, ensureDir,
} from './lib.mjs';

const UA = 'SuzhouGardensKB/2.0 (research; local)';
const OPEN_DIR = path.join(SOURCES_DIR, 'open');
const WS_DIR = path.join(OPEN_DIR, 'wikisource');
const WS_INDEX = path.join(WS_DIR, 'index.json');
const WD_FILE = path.join(OPEN_DIR, 'wikidata-gardens.json');
const FETCH_DATE = '2026-12-23';

// ───────────────────────── 抓取清单 ─────────────────────────

/** 维基文库页面清单（title 为 zh.wikisource.org 上的精确页面标题） */
export const WIKISOURCE_PAGES = [
  // 《長物志》十二卷（明·文震亨；四庫全書本）
  ...Array.from({ length: 12 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return { slug: `changwuzhi-${n}`, work: 'changwuzhi', volume: i + 1, title: `長物志 (四庫全書本)/卷${n}` };
  }),
  // 《閑情偶寄》居室部（清·李漁）
  { slug: 'xianqingouji-js-01', work: 'xianqingouji', part: '居室部', order: 1, title: '閑情偶寄/居室部/房舍第一' },
  { slug: 'xianqingouji-js-02', work: 'xianqingouji', part: '居室部', order: 2, title: '閑情偶寄/居室部/窗欄第二' },
  { slug: 'xianqingouji-js-03', work: 'xianqingouji', part: '居室部', order: 3, title: '閑情偶寄/居室部/墻壁第三' },
  { slug: 'xianqingouji-js-04', work: 'xianqingouji', part: '居室部', order: 4, title: '閑情偶寄/居室部/聯匾第四' },
  { slug: 'xianqingouji-js-05', work: 'xianqingouji', part: '居室部', order: 5, title: '閑情偶寄/居室部/山石第五' },
  // 《閑情偶寄》種植部
  { slug: 'xianqingouji-zz-01', work: 'xianqingouji', part: '種植部', order: 6, title: '閑情偶寄/種植部/木本第一' },
  { slug: 'xianqingouji-zz-02', work: 'xianqingouji', part: '種植部', order: 7, title: '閑情偶寄/種植部/藤本第二' },
  { slug: 'xianqingouji-zz-03', work: 'xianqingouji', part: '種植部', order: 8, title: '閑情偶寄/種植部/草本第三' },
  { slug: 'xianqingouji-zz-04', work: 'xianqingouji', part: '種植部', order: 9, title: '閑情偶寄/種植部/眾卉第四' },
  { slug: 'xianqingouji-zz-05', work: 'xianqingouji', part: '種植部', order: 10, title: '閑情偶寄/種植部/竹木第五' },
  // 《洛陽名園記》（宋·李格非）—— 正文与序分属两页
  { slug: 'luoyang-mingyuanji', work: 'luoyang-mingyuanji', title: '洛陽名園記' },
  { slug: 'luoyang-mingyuanji-xu', work: 'luoyang-mingyuanji', title: '洛陽名園記序' },
  // 《吳興園林記》（宋·周密）
  { slug: 'wuxing-yuanlinji', work: 'wuxing-yuanlinji', title: '吳興園林記' },
  // 《滄浪亭記》两篇（蘇舜欽 / 歸有光）—— 同名，须用消歧义标题
  { slug: 'canglangting-su', work: 'canglangting-su', title: '滄浪亭記 (蘇舜欽)' },
  { slug: 'canglangting-gui', work: 'canglangting-gui', title: '滄浪亭記 (歸有光)' },
  // 《梅花墅記》（明·鍾惺）
  { slug: 'meihuasuo', work: 'meihuasuo', title: '梅花墅記' },
  // 《雲林石譜》（宋·杜綰）
  { slug: 'yunlinshipu', work: 'yunlinshipu', title: '雲林石譜' },
  // 《履園叢話》卷二十〈園林〉（清·錢泳）—— 二批首批（2026-12-23 增補），按 == 小標題 == 分條
  { slug: 'lvyuan-conghua-20', work: 'lvyuan-conghua', volume: 20, title: '履園叢話/20' },
  // 《浮生六記》卷二〈閑情記趣〉、卷四〈浪遊記快〉（清·沈復）—— 按段分條
  { slug: 'fusheng-liuji-02', work: 'fusheng-liuji', part: '卷二 閑情記趣', order: 2, title: '浮生六記/卷二 閑情記趣' },
  { slug: 'fusheng-liuji-04', work: 'fusheng-liuji', part: '卷四 浪遊記快', order: 4, title: '浮生六記/卷四 浪遊記快' },
  // 《瓶史》（明·袁宏道）—— 按 ==== 小題 ==== 分條
  { slug: 'pingshi', work: 'pingshi', title: '瓶史' },
  // 《瓶花譜》（明·張謙德）—— 按 ==== 小題 ==== 分條
  { slug: 'pinghuapu', work: 'pinghuapu', title: '瓶花譜' },
];

/** Wikidata 园林实体（九园 QID；名称以抓取回的 zh 标签为准，与 108 园注册表对账） */
export const WIKIDATA_GARDENS = [
  { qid: 'Q1076650', expected: '拙政园' },
  { qid: 'Q6553852', expected: '留园' },
  { qid: 'Q1193715', expected: '网师园' },
  { qid: 'Q6925405', expected: '环秀山庄' },
  { qid: 'Q5600169', expected: '沧浪亭' },
  { qid: 'Q6555424', expected: '狮子林' },
  { qid: 'Q5522381', expected: '艺圃' },
  { qid: 'Q3372384', expected: '耦园' },
  { qid: 'Q2459376', expected: '退思园' },
];

// ───────────────────────── 工具 ─────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, { retries = 5, label = '' } = {}) {
  let wait = 8000;
  for (let i = 0; i < retries; i++) {
    let text = '';
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      text = await r.text();
      const j = JSON.parse(text);
      if (j && j.error) {
        // API 层错误（如 badtitle）不重试，直接抛出
        throw Object.assign(new Error(`API error (${j.error.code}): ${j.error.info}`), { fatal: true });
      }
      return j;
    } catch (e) {
      if (e.fatal) throw e;
      const snippet = String(text || e.message || '').replace(/\s+/g, ' ').slice(0, 100);
      console.error(`  ⚠ ${label} 第 ${i + 1} 次失败：${snippet}`);
      if (i === retries - 1) throw new Error(`${label} 重试 ${retries} 次仍失败：${snippet}`);
      await sleep(wait);
      wait = Math.min(wait * 2, 60000);
    }
  }
}

function pageUrl(title) {
  return `https://zh.wikisource.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

// ───────────────────────── Wikisource ─────────────────────────

async function fetchWikisource({ force = false, batchSize = 6, gapMs = 6500 } = {}) {
  ensureDir(WS_DIR);
  let index = { schema_version: '2.0.0', fetched: FETCH_DATE, source: 'zh.wikisource.org', pages: [] };
  if (fs.existsSync(WS_INDEX) && !force) {
    index = readJson(WS_INDEX);
  }
  const known = new Map((index.pages || []).map((p) => [p.slug, p]));
  const todo = WIKISOURCE_PAGES.filter((p) => {
    const k = known.get(p.slug);
    return force || !k || !fs.existsSync(path.join(WS_DIR, `${p.slug}.wikitext`));
  });
  console.log(`Wikisource：共 ${WIKISOURCE_PAGES.length} 页，已有 ${WIKISOURCE_PAGES.length - todo.length} 页，待抓 ${todo.length} 页`);

  for (let i = 0; i < todo.length; i += batchSize) {
    const batch = todo.slice(i, i + batchSize);
    const url = new URL('https://zh.wikisource.org/w/api.php');
    const params = {
      action: 'query',
      titles: batch.map((b) => b.title).join('|'),
      prop: 'revisions|categories|info',
      rvprop: 'content|ids|timestamp|sha1|size',
      rvslots: 'main',
      cllimit: 'max',
      inprop: 'url',
      redirects: '1',
      formatversion: '2',
      format: 'json',
    };
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    console.log(`  批次 ${Math.floor(i / batchSize) + 1}：${batch.map((b) => b.title).join(' / ')}`);
    const j = await fetchJson(url, { label: 'wikisource' });
    const pages = j.query?.pages || [];
    const byTitle = new Map();
    for (const p of pages) {
      if (p.missing) { console.error(`  ✗ 页面不存在：${p.title}`); continue; }
      byTitle.set(p.title, p);
    }
    // 处理重定向映射：normalized / redirects
    const remap = new Map();
    for (const n of j.query?.normalized || []) remap.set(n.from, n.to);
    for (const r of j.query?.redirects || []) remap.set(r.from, r.to);

    for (const spec of batch) {
      let t = spec.title;
      for (let hop = 0; hop < 3 && remap.has(t); hop++) t = remap.get(t);
      const p = byTitle.get(t) || byTitle.get(spec.title);
      if (!p) { console.error(`  ✗ 批次响应中找不到：${spec.title}`); continue; }
      const rev = p.revisions?.[0];
      if (!rev) { console.error(`  ✗ 无修订记录：${spec.title}`); continue; }
      const content = rev.slots?.main?.content ?? '';
      const file = path.join(WS_DIR, `${spec.slug}.wikitext`);
      fs.writeFileSync(file, content, 'utf8');
      const entry = {
        slug: spec.slug,
        work: spec.work,
        ...(spec.volume ? { volume: spec.volume } : {}),
        ...(spec.part ? { part: spec.part, order: spec.order } : {}),
        title: p.title,
        requested_title: spec.title,
        pageid: p.pageid,
        revid: rev.revid,
        timestamp: rev.timestamp,
        api_sha1: rev.sha1 || null,
        size: rev.size ?? Buffer.byteLength(content, 'utf8'),
        sha256: sha256(Buffer.from(content, 'utf8')),
        file: `knowledge/sources/open/wikisource/${spec.slug}.wikitext`,
        url: p.fullurl || pageUrl(p.title),
        oldid_url: `https://zh.wikisource.org/w/index.php?oldid=${rev.revid}`,
        categories: (p.categories || []).map((c) => c.title).sort(),
        license: 'public-domain (PD-old 原文) / CC BY-SA 4.0 (维基文库转录)',
      };
      const existingIdx = index.pages.findIndex((x) => x.slug === spec.slug);
      if (existingIdx >= 0) index.pages[existingIdx] = entry; else index.pages.push(entry);
      console.log(`  ✓ ${spec.slug} rev ${rev.revid} ${entry.size}B → ${entry.file}`);
    }
    if (i + batchSize < todo.length) await sleep(gapMs);
  }

  // 按清单顺序排序，保持确定性
  const order = new Map(WIKISOURCE_PAGES.map((p, i) => [p.slug, i]));
  index.pages.sort((a, b) => (order.get(a.slug) ?? 999) - (order.get(b.slug) ?? 999));
  index.fetched = FETCH_DATE;
  index.page_count = index.pages.length;
  index.license_note = '维基文库文本页面的转录部分以 CC BY-SA 4.0 授权；所录古籍原文本身属公有领域（PD-old）。快照保存抓取时的页面维基文本（wikitext），逐页记录 revid / timestamp / api_sha1 / 本地 sha256。';
  writeJson(WS_INDEX, index);
  console.log(`Wikisource 索引写入 ${rel(WS_INDEX)}：${index.pages.length} 页`);
  return index;
}

// ───────────────────────── SKchar 生僻字码表 ─────────────────────────

// 《長物志》四庫全書本用 {{SKchar|NNNN}} 表示字库外的生僻字；Module:SKchar 给出「本字」或「描述字」。
// 这里只抽取本地已抓页面实际用到的码，存为小体积码表（附模块 revid 以便复核）。
async function fetchSkcharMap({ force = false } = {}) {
  const outFile = path.join(WS_DIR, 'skchar-map.json');
  if (fs.existsSync(outFile) && !force) {
    console.log(`SKchar：已存在 ${rel(outFile)}，跳过（--force 重抓）`);
    return readJson(outFile);
  }
  const used = new Map(); // code -> [{slug, line}]
  for (const spec of WIKISOURCE_PAGES) {
    const f = path.join(WS_DIR, `${spec.slug}.wikitext`);
    if (!fs.existsSync(f)) continue;
    const text = readText(f);
    for (const m of text.matchAll(/\{\{SKchar\|(\d+)\}\}/g)) {
      if (!used.has(m[1])) used.set(m[1], []);
      used.get(m[1]).push(spec.slug);
    }
  }
  if (!used.size) { console.log('SKchar：本地页面未用到 SKchar，跳过'); return null; }
  const url = new URL('https://zh.wikisource.org/w/api.php');
  for (const [k, v] of Object.entries({ action: 'query', titles: 'Module:SKchar', prop: 'revisions', rvprop: 'content|ids|timestamp', rvslots: 'main', formatversion: '2', format: 'json' })) url.searchParams.set(k, v);
  const j = await fetchJson(url, { label: 'Module:SKchar' });
  const page = j.query?.pages?.[0];
  const rev = page?.revisions?.[0];
  if (!rev) throw new Error('Module:SKchar 无修订记录');
  const lua = rev.slots?.main?.content || '';
  const chars = {};
  let missing = [];
  for (const [code] of used) {
    const m = lua.match(new RegExp(`\\['${code}'\\]=\\{([^}]*)\\}`));
    if (!m) { missing.push(code); continue; }
    const mm = m[1].match(/^\s*(nil|"([^"]*)")\s*(?:,\s*(nil|"([^"]*)"))?\s*$/);
    if (!mm) { missing.push(code); continue; }
    chars[code] = { char: mm[1] === 'nil' ? null : mm[2], desc: mm[4] ?? null, occurrences: used.get(code).length, pages: [...new Set(used.get(code))] };
  }
  if (missing.length) console.warn(`  ⚠ 码表未匹配的码：${missing.join(', ')}`);
  const doc = {
    schema_version: '2.0.0',
    fetched: FETCH_DATE,
    source: 'zh.wikisource.org Module:SKchar',
    revid: rev.revid,
    timestamp: rev.timestamp,
    url: `https://zh.wikisource.org/w/index.php?oldid=${rev.revid}`,
    license: 'CC BY-SA 4.0（维基文库模块）；码表抽取仅作字符映射事实使用',
    note: 'char = 模块给出的「本字」（可直接显示）；char 为空时用 desc（描述字/异体字/构字式）。码表仅含本地已抓页面实际用到的码。',
    code_count: Object.keys(chars).length,
    chars,
  };
  writeJson(outFile, doc);
  console.log(`SKchar 码表写入 ${rel(outFile)}：${doc.code_count} 码（Module:SKchar rev ${rev.revid}）`);
  return doc;
}

// ───────────────────────── Wikidata ─────────────────────────

function claimValues(entity, prop) {
  const claims = entity.claims?.[prop] || [];
  return claims.map((c) => c.mainsnak?.datavalue?.value).filter((v) => v !== undefined);
}

async function fetchWikidata({ force = false } = {}) {
  ensureDir(OPEN_DIR);
  if (fs.existsSync(WD_FILE) && !force) {
    console.log(`Wikidata：已存在 ${rel(WD_FILE)}，跳过（--force 重抓）`);
    return readJson(WD_FILE);
  }
  const url = new URL('https://www.wikidata.org/w/api.php');
  const params = {
    action: 'wbgetentities',
    ids: WIKIDATA_GARDENS.map((g) => g.qid).join('|'),
    props: 'labels|descriptions|sitelinks|claims',
    languages: 'zh|zh-hans|zh-hant|en',
    sitefilter: 'zhwiki|enwiki',
    format: 'json',
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const j = await fetchJson(url, { label: 'wikidata' });
  const out = [];
  for (const spec of WIKIDATA_GARDENS) {
    const e = j.entities?.[spec.qid];
    if (!e) { console.error(`  ✗ Wikidata 实体不存在：${spec.qid}`); continue; }
    const labelZh = e.labels?.zh?.value || e.labels?.['zh-hans']?.value || e.labels?.['zh-hant']?.value || null;
    const labelEn = e.labels?.en?.value || null;
    const descZh = e.descriptions?.zh?.value || null;
    const descEn = e.descriptions?.en?.value || null;
    const coord = claimValues(e, 'P625')[0] || null;
    out.push({
      qid: spec.qid,
      expected_garden: spec.expected,
      label_zh: labelZh,
      label_en: labelEn,
      description_zh: descZh,
      description_en: descEn,
      sitelinks: {
        zhwiki: e.sitelinks?.zhwiki?.title || null,
        enwiki: e.sitelinks?.enwiki?.title || null,
      },
      coordinates: coord ? { lat: coord.latitude, lon: coord.longitude } : null,
      instance_of: claimValues(e, 'P31').map((v) => v.id).filter(Boolean),
      heritage_designation: claimValues(e, 'P1435').map((v) => v.id).filter(Boolean),
      url: `https://www.wikidata.org/wiki/${spec.qid}`,
    });
    console.log(`  ✓ ${spec.qid} ${labelZh || '?'} / ${labelEn || '?'}`);
  }
  const doc = {
    schema_version: '2.0.0',
    fetched: FETCH_DATE,
    source: 'www.wikidata.org',
    license: 'CC0-1.0',
    note: '九园 Wikidata 实体：标签、描述、中英文维基百科站点链接、坐标与遗产身份声明。名称为 Wikidata 当前标签，须与 108 园注册表人工对账。',
    entities: out,
  };
  writeJson(WD_FILE, doc);
  console.log(`Wikidata 写入 ${rel(WD_FILE)}：${out.length} 个实体`);
  return doc;
}

// ───────────────────────── CLI ─────────────────────────

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const only = onlyArg ? onlyArg.split('=')[1] : null;
  const force = process.argv.includes('--force');
  if (!only || only === 'wikisource') await fetchWikisource({ force });
  if (!only || only === 'skchar') await fetchSkcharMap({ force });
  if (!only || only === 'wikidata') await fetchWikidata({ force });
}
