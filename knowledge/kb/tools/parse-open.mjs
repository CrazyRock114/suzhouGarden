#!/usr/bin/env node
// knowledge/kb/tools/parse-open.mjs — 离线解析开放来源维基文本快照 → knowledge/sources/open/classics.json
// 用法：node knowledge/kb/tools/parse-open.mjs [--quiet]
//
// 设计：
//   - 只读 knowledge/sources/open/wikisource/ 下的 *.wikitext 快照 + index.json + skchar-map.json（不联网）。
//   - 输出 classics.json 是「开放典籍层」的数据源（类比 sources/yuandao/sections.json）；
//     build.mjs 只读 classics.json，保持构建离线、确定性。
//   - 每个条目（entry）是最小可引用单元：一条（長物志门类）、一小节（閑情偶寄 ○ / ===）、
//     一种石（雲林石譜 ===）、一园（洛陽名園記/吳興園林記 == / ===）、一段（滄浪亭記/梅花墅記）。
//   - 保留原文（不改字、不加标点）；模板/链接/注释等维基标记转为纯文本，规则见 toPlain()。

import fs from 'node:fs';
import path from 'node:path';
import {
  SOURCES_DIR, rel, readText, readJson, writeJson, countCjk, charLen,
} from './lib.mjs';

const QUIET = process.argv.includes('--quiet');
const log = (...a) => { if (!QUIET) console.log(...a); };

const OPEN_DIR = path.join(SOURCES_DIR, 'open');
const WS_DIR = path.join(OPEN_DIR, 'wikisource');
const OUT_FILE = path.join(OPEN_DIR, 'classics.json');

// ───────────────────────── 载入索引与码表 ─────────────────────────

const index = readJson(path.join(WS_DIR, 'index.json'));
const idxBySlug = new Map(index.pages.map((p) => [p.slug, p]));
const skcharDoc = readJson(path.join(WS_DIR, 'skchar-map.json'));

// ───────────────────────── 文本清洗（维基标记 → 纯文本） ─────────────────────────

const CJK_CHAR_RE = /^[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{2ebef}]$/u;

function newCtx() {
  return {
    skchar: skcharDoc.chars || {},
    skcharStats: { occurrences: 0, resolved: 0, substituted: 0, placeholder: 0 },
    skcharEvents: [],
    warnings: [],
  };
}

function splitTop(s, sep) {
  const out = [];
  let depth = 0;
  let link = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '{' && s[i + 1] === '{') { depth++; cur += '{{'; i++; continue; }
    if (s[i] === '}' && s[i + 1] === '}' && depth > 0) { depth--; cur += '}}'; i++; continue; }
    if (s[i] === '[' && s[i + 1] === '[') { link++; cur += '[['; i++; continue; }
    if (s[i] === ']' && s[i + 1] === ']' && link > 0) { link--; cur += ']]'; i++; continue; }
    if (s[i] === sep && depth === 0 && link === 0) { out.push(cur); cur = ''; continue; }
    cur += s[i];
  }
  out.push(cur);
  return out;
}

// 无「本字」时，尝试从「描述字」提取可显示的单字：
//   ① 「A -- B」取破折号后的异体字 B；② 「X」引号内单字；③ 「X（…）」括号前的本字；④ 本身就是单字。
//   ⿰/⿱/⿴ 开头的构字式（如「⿰土厈」）无法直接显示，保留 〓 占位并记录码号。
function fallbackChar(desc) {
  if (!desc) return null;
  const alt = desc.match(/--\s*(\S+)\s*$/);
  if (alt && CJK_CHAR_RE.test(alt[1])) return alt[1];
  const quoted = desc.match(/^「(.+?)」/);
  if (quoted && CJK_CHAR_RE.test(quoted[1])) return quoted[1];
  const base = desc.match(/^([\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{2ebef}])[（(]/u);
  if (base) return base[1];
  if (CJK_CHAR_RE.test(desc)) return desc;
  return null;
}

function resolveTemplate(nameRaw, args, ctx) {
  const name = nameRaw.trim();
  if (name === 'SKchar') {
    const code = String(args[0] ?? '').trim();
    const rec = ctx.skchar[code];
    ctx.skcharStats.occurrences++;
    if (rec && rec.char) { ctx.skcharStats.resolved++; return rec.char; }
    const fb = rec ? fallbackChar(rec.desc) : null;
    if (fb) {
      ctx.skcharStats.substituted++;
      ctx.skcharEvents.push({ code, used: fb, method: 'desc', desc: rec.desc });
      return fb;
    }
    ctx.skcharStats.placeholder++;
    ctx.skcharEvents.push({ code, used: '〓', method: 'placeholder', desc: rec?.desc || null });
    return '〓';
  }
  if (name === '*') {
    const note = args.join('|').trim();
    return note ? `〔注：${note}〕` : '';
  }
  if (name === '!') return String(args[0] ?? '').trim();       // {{!|字|描述}} → 字
  if (name === 'YL') return String(args[0] ?? '').trim();      // {{YL|紹聖乙亥}} → 紹聖乙亥
  if (name === '另') {                                         // {{另|南|寧}} → 南（一作「寧」）
    const a = String(args[0] ?? '').trim();
    const b = String(args[1] ?? '').trim();
    return b ? `${a}（一作「${b}」）` : a;
  }
  if (name === 'SK anchor') return String(args[0] ?? '').trim();
  // 其余一律丢弃：Header/header、SKQS header/footer、footer、PD-old、作品模板、Textquality、align、see also、{{:转写}}
  return '';
}

function processTemplates(text, ctx) {
  let out = text;
  let guard = 0;
  const re = /\{\{((?:(?!\{\{|\}\})[\s\S])*)\}\}/;
  while (guard++ < 20000) {
    const m = re.exec(out);
    if (!m) break;
    const parts = splitTop(m[1], '|');
    out = out.slice(0, m.index) + resolveTemplate(parts[0], parts.slice(1), ctx) + out.slice(m.index + m[0].length);
  }
  if (out.includes('{{')) ctx.warnings.push(`模板未完全解析：${out.slice(Math.max(0, out.indexOf('{{') - 20), out.indexOf('{{') + 40).replace(/\n/g, ' ')}`);
  return out;
}

function decodeEntities(s) {
  return s.replace(/&(nbsp|amp|lt|gt|quot|#\d+|#x[0-9a-fA-F]+);/g, (m0, e) => {
    switch (e) {
      case 'nbsp': return ' ';
      case 'amp': return '&';
      case 'lt': return '<';
      case 'gt': return '>';
      case 'quot': return '"';
      default: break;
    }
    return e.startsWith('#x') ? String.fromCodePoint(parseInt(e.slice(2), 16)) : String.fromCodePoint(parseInt(e.slice(1), 10));
  });
}

/** 维基文本 → 纯文本（不含结构标题；结构标题由各作品解析器在切分后单独处理） */
function toPlain(text, ctx) {
  let s = String(text).replace(/<!--[\s\S]*?-->/g, '');
  s = processTemplates(s, ctx);
  // 语言转换标记 -{zh-hans:X;zh-hant:Y}- / -{云}-
  // 注意：单字转换标记 -{云}- 必须保留文字（早期版本整段删除会丢「云」字，2026-12-23 修复）
  s = s.replace(/-\{zh(?:-[a-z]+)?:([^;{}]+);[^{}]*\}-/g, '$1');
  s = s.replace(/-\{([^{}|]+)\}-/g, '$1');
  // include 标签
  s = s.replace(/<\/?(?:onlyinclude|noinclude|includeonly)>/gi, '');
  // 换行标签
  s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/br>/gi, '\n');
  // 其余 HTML 标签（<u>、<span> 等）
  s = s.replace(/<[^>]+>/g, '');
  // 维基内链
  s = s.replace(/\[\[([^\[\]|]+)(?:\|([^\[\]]+))?\]\]/g, (m0, targetRaw, display) => {
    const t = targetRaw.trim();
    if (/^(?:Category|分类|分類):/i.test(t)) return '';
    if (/^(?:w|wikt|s|Wikisource|Author|作者|Author2):/i.test(t)) {
      if (display !== undefined) return display.trim();
      return t.replace(/^[^:]+:/, '');
    }
    if (t.startsWith('#')) return display !== undefined ? display.trim() : t.slice(1);
    return display !== undefined ? display.trim() : t;
  });
  // 外链
  s = s.replace(/\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/g, '$1').replace(/\[https?:\/\/[^\]]*\]/g, '');
  // 粗体/斜体
  s = s.replace(/'''/g, '').replace(/''/g, '');
  // 魔术字
  s = s.replace(/__[A-Z]+__/g, '');
  s = decodeEntities(s);
  return s;
}

/** 记录本次清洗触发的 SKchar 事件，挂到条目上 */
function plainWithEvents(text, ctx) {
  const start = ctx.skcharEvents.length;
  const out = toPlain(text, ctx);
  return { text: out, events: ctx.skcharEvents.slice(start) };
}

function attachSkchar(entry, events) {
  for (const ev of events) {
    if (ev.method === 'desc') (entry.skchar_variants ||= []).push({ code: ev.code, char: ev.used });
    else (entry.skchar_placeholders ||= []).push({ code: ev.code, desc: ev.desc });
  }
}

function normText(s) {
  return String(s).replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
}

/** 合并块内折行：CJK 边界不加空格，其余加空格 */
function joinBlockLines(s) {
  const lines = String(s).split('\n').map((x) => x.trim()).filter(Boolean);
  let out = '';
  for (const l of lines) {
    if (!out) { out = l; continue; }
    const prev = Array.from(out).pop();
    const next = Array.from(l)[0];
    const cjk = (ch) => /[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch || '');
    out += cjk(prev) && cjk(next) ? l : ' ' + l;
  }
  return out;
}

function splitBlocks(text) {
  return String(text).split(/\n\s*\n/).map((b) => joinBlockLines(normText(b))).filter(Boolean);
}

function pageMeta(slug) {
  const p = idxBySlug.get(slug);
  if (!p) return { slug, missing: true };
  return { slug, title: p.title, pageid: p.pageid, revid: p.revid, timestamp: p.timestamp, url: p.url, oldid_url: p.oldid_url, sha256: p.sha256, categories: p.categories };
}

function mkEntry(work, fields) {
  const text = fields.paragraphs.join('\n');
  return {
    id: fields.id,
    work,
    seq: 0, // 由 finalizeWork 赋
    division_no: fields.division_no ?? null,
    division: fields.division ?? null,
    part: fields.part ?? null,
    chapter: fields.chapter ?? null,
    heading: fields.heading ?? null,
    heading_source: fields.heading_source ?? null,
    kind: fields.kind || 'section',
    paragraphs: fields.paragraphs,
    hanzi_count: countCjk(text),
    char_count: charLen(text),
    source_slug: fields.source_slug,
    ...(fields.skchar_variants ? { skchar_variants: fields.skchar_variants } : {}),
    ...(fields.skchar_placeholders ? { skchar_placeholders: fields.skchar_placeholders } : {}),
  };
}

// ───────────────────────── 1. 《長物志》十二卷（四庫全書本） ─────────────────────────

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

function parseChangwuzhi() {
  const ctx = newCtx();
  const entries = [];
  const divisions = [];
  for (let v = 1; v <= 12; v++) {
    const nn = String(v).padStart(2, '0');
    const slug = `changwuzhi-${nn}`;
    const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
    const pm = raw.match(/<onlyinclude>\s*<poem>([\s\S]*?)<\/poem>\s*<\/onlyinclude>/);
    if (!pm) { ctx.warnings.push(`${slug}: 未找到 <onlyinclude><poem> 块`); continue; }
    const lines = pm[1].split('\n');
    let topic = null;
    let cur = null;
    let order = 0;
    const flush = () => {
      if (!cur || !cur.paragraphs.length) { cur = null; return; }
      const e = mkEntry('changwuzhi', { ...cur, source_slug: slug });
      if (cur.__variants) { e.skchar_variants = cur.__variants; }
      if (cur.__placeholders) { e.skchar_placeholders = cur.__placeholders; }
      entries.push(e);
      cur = null;
    };
    const ensure = (heading, headingSource, kind, ord) => {
      cur = { id: `CWZ-${nn}-${String(ord).padStart(3, '0')}`, division_no: v, division: `卷${CN_NUM[v - 1]}`, heading, heading_source: headingSource, kind, paragraphs: [] };
    };
    for (const rawLine of lines) {
      let line = rawLine.replace(/^\u3000+/, '').trim();
      if (!line) continue;
      if (line === '欽定四庫全書') continue;
      if (/^長物志卷[一二三四五六七八九十]+$/.test(line)) continue; // 卷末牌记行
      const tm = line.match(/^長物志卷[一二三四五六七八九十]+\s+.*?撰\s*(\S+)$/);
      if (tm && !cur && !topic) { topic = tm[1]; continue; }
      const am = line.match(/^\{\{\s*SK anchor\|([^}|]+)\}\}$/);
      if (am) {
        flush();
        order += 1;
        ensure(am[1].trim(), 'source', 'section', order);
        cur.division_topic = topic;
        continue;
      }
      if (!cur) {
        order = 0;
        ensure('卷首小引', 'editor', 'volume-preface', 0);
        cur.division_topic = topic;
      }
      const { text, events } = plainWithEvents(line, ctx);
      const plain = normText(text);
      if (!plain) continue;
      cur.paragraphs.push(plain);
      for (const ev of events) {
        if (ev.method === 'desc') (cur.__variants ||= []).push({ code: ev.code, char: ev.used, desc: ev.desc });
        else (cur.__placeholders ||= []).push({ code: ev.code, desc: ev.desc });
      }
    }
    flush();
    // 给本卷条目的 division 补上主题（如「卷一 室廬」）
    for (const e of entries) if (e.division_no === v) e.division_topic = topic;
    divisions.push({ no: v, label: `卷${CN_NUM[v - 1]}`, topic, entry_count: entries.filter((e) => e.division_no === v).length });
  }
  return { ctx, entries, divisions };
}

// ───────────────────────── 2. 《閑情偶寄》居室部 / 種植部 ─────────────────────────

const XQOJ_PARTS = [
  { key: 'js', part: '居室部', chapters: [['01', '房舍第一'], ['02', '窗欄第二'], ['03', '墻壁第三'], ['04', '聯匾第四'], ['05', '山石第五']] },
  { key: 'zz', part: '種植部', chapters: [['01', '木本第一'], ['02', '藤本第二'], ['03', '草本第三'], ['04', '眾卉第四'], ['05', '竹木第五']] },
];

function parseXqoj() {
  const ctx = newCtx();
  const entries = [];
  const divisions = [];
  for (const { key, part, chapters } of XQOJ_PARTS) {
    for (const [cn, chapter] of chapters) {
      const slug = `xianqingouji-${key}-${cn}`;
      const prefix = `XQOJ-${key.toUpperCase()}-${cn}`;
      const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
      const rawLines = raw.split('\n');
      const secs = []; // {heading, heading_source, kind, paragraphs, __variants/__placeholders}
      let cur = null;
      let buf = [];
      const flushPara = () => {
        const joined = buf.join('');
        buf = [];
        const { text, events } = plainWithEvents(joined, ctx);
        const plain = normText(text);
        if (!plain) return;
        if (!cur) {
          cur = { heading: '小序', heading_source: 'editor', kind: 'preface', paragraphs: [] };
          secs.push(cur);
        }
        cur.paragraphs.push(plain);
        for (const ev of events) {
          if (ev.method === 'desc') (cur.__variants ||= []).push({ code: ev.code, char: ev.used, desc: ev.desc });
          else (cur.__placeholders ||= []).push({ code: ev.code, desc: ev.desc });
        }
      };
      for (const rawLine of rawLines) {
        const line = rawLine.trim();
        if (!line) { flushPara(); continue; }
        if (key === 'js') {
          if (line === '小序') { flushPara(); cur = { heading: '小序', heading_source: 'source', kind: 'preface', paragraphs: [] }; secs.push(cur); continue; }
          if (/^○/.test(line)) { flushPara(); cur = { heading: line.replace(/^○+\s*/, '').trim(), heading_source: 'source', kind: 'section', paragraphs: [] }; secs.push(cur); continue; }
          buf.push(line);
        } else {
          const h3 = line.match(/^===\s*([^=].*?)\s*===$/);
          if (h3) { flushPara(); cur = { heading: h3[1].trim(), heading_source: 'source', kind: 'section', paragraphs: [] }; secs.push(cur); continue; }
          const h2 = line.match(/^==\s*([^=].*?)\s*==$/);
          if (h2) { flushPara(); continue; } // 篇题行（目录已有）
          if (/^\[\[(?:Category|分类|分類):/.test(line)) continue;
          buf.push(line);
        }
      }
      flushPara();
      let order = 0;
      const pageCountBefore = entries.length;
      for (const s of secs) {
        if (!s.paragraphs.length) continue;
        order += 1;
        const id = `${prefix}-${String(order).padStart(3, '0')}`;
        const e = mkEntry('xianqingouji', {
          id, division_no: Number(cn), division: `${part}·${chapter}`, part, chapter,
          heading: s.heading, heading_source: s.heading_source, kind: s.kind,
          paragraphs: s.paragraphs, source_slug: slug,
        });
        if (s.__variants) e.skchar_variants = s.__variants;
        if (s.__placeholders) e.skchar_placeholders = s.__placeholders;
        entries.push(e);
      }
      divisions.push({ key: `${key}-${cn}`, part, chapter, chapter_no: Number(cn), label: `${part}·${chapter}`, slug, entry_count: entries.length - pageCountBefore });
    }
  }
  return { ctx, entries, divisions };
}

// ───────────────────────── 3. 《雲林石譜》 ─────────────────────────

const YL_SPLIT = { 序: 0, 卷上: 1, 卷中: 2, 卷下: 3, 跋: 4 };

function parseYunlinshipu() {
  const ctx = newCtx();
  const slug = 'yunlinshipu';
  const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
  // 先去掉 <!-- --> 与 header/Textquality 模板（整行），保留 == / === 标题行
  const plain = toPlain(raw, ctx);
  const entries = [];
  const divisions = [];
  let curDiv = null; // {name, no}
  let curSec = null; // {heading, kind, heading_source, paragraphs}
  let buf = [];
  const allSecs = [];
  const flushPara = () => {
    const joined = joinBlockLines(normText(buf.join('\n')));
    buf = [];
    if (!joined) return;
    if (!curSec) {
      curSec = { div: curDiv, heading: curDiv?.name || '正文', kind: curDiv?.no === 0 ? 'preface' : curDiv?.no === 4 ? 'postscript' : 'section', heading_source: 'source', paragraphs: [] };
      allSecs.push(curSec);
    }
    curSec.paragraphs.push(joined);
  };
  for (const rawLine of plain.split('\n')) {
    const line = rawLine.trim();
    if (!line) { flushPara(); continue; }
    const h2 = line.match(/^==\s*([^=].*?)\s*==$/);
    if (h2) {
      flushPara();
      const name = h2[1].trim();
      if (!(name in YL_SPLIT)) ctx.warnings.push(`雲林石譜：未知的卷题「${name}」`);
      curDiv = { name, no: name in YL_SPLIT ? YL_SPLIT[name] : 9 };
      curSec = null;
      continue;
    }
    const h3 = line.match(/^===\s*([^=].*?)\s*===$/);
    if (h3) {
      flushPara();
      curSec = { div: curDiv, heading: h3[1].trim(), kind: 'section', heading_source: 'source', paragraphs: [] };
      allSecs.push(curSec);
      continue;
    }
    if (/^\[\[(?:Category|分类|分類):/.test(line)) continue;
    buf.push(line);
  }
  flushPara();
  // 生成条目：按 division 编号排序（序 0 → 跋 4），division 内按出现顺序
  const divOrder = (s) => s.div?.no ?? 9;
  allSecs.sort((a, b) => divOrder(a) - divOrder(b));
  const seenDiv = new Map();
  for (const s of allSecs) {
    if (!s.paragraphs.length) continue;
    const dv = s.div || { name: '正文', no: 9 };
    const ord = (seenDiv.get(dv.no) || 0) + 1;
    seenDiv.set(dv.no, ord);
    const e = mkEntry('yunlinshipu', {
      id: `YLSP-${String(dv.no).padStart(2, '0')}-${String(ord).padStart(3, '0')}`,
      division_no: dv.no, division: dv.name,
      heading: s.heading, heading_source: s.heading_source, kind: s.kind,
      paragraphs: s.paragraphs, source_slug: slug,
    });
    entries.push(e);
  }
  for (const [name, no] of Object.entries(YL_SPLIT)) {
    divisions.push({ no, label: name, entry_count: entries.filter((e) => e.division_no === no).length });
  }
  return { ctx, entries, divisions };
}

// ───────────────────────── 4. 《洛陽名園記》 ─────────────────────────

function parseLuoyang() {
  const ctx = newCtx();
  const entries = [];
  // 4a. 序（单独页面 洛陽名園記序，作者張琰）
  {
    const slug = 'luoyang-mingyuanji-xu';
    const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
    const body = (raw.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/) || [])[1] ?? raw;
    const plain = toPlain(body, ctx);
    const paras = splitBlocks(plain);
    const e = mkEntry('luoyang-mingyuanji', {
      id: 'GR-lymyj-001', division_no: null, division: null,
      heading: '序', heading_source: 'source', kind: 'preface',
      paragraphs: paras, source_slug: slug,
    });
    e.attribution = '張琰（字德和，豳國人）';
    entries.push(e);
  }
  // 4b. 正文（19 园 + 论曰 + 邵博记 + 陈瑗跋）
  {
    const slug = 'luoyang-mingyuanji';
    const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
    const plain = toPlain(raw, ctx);
    const sections = [];
    let cur = null;
    let buf = [];
    const flushPara = () => {
      const t = joinBlockLines(normText(buf.join('\n')));
      buf = [];
      if (t && cur) cur.blocks.push(t);
    };
    for (const rawLine of plain.split('\n')) {
      const line = rawLine.trim();
      if (!line) { flushPara(); continue; }
      const h2 = line.match(/^==\s*([^=].*?)\s*==$/);
      if (h2) { flushPara(); cur = { heading: h2[1].trim(), blocks: [] }; sections.push(cur); continue; }
      if (/^\[\[(?:Category|分类|分類):/.test(line)) continue;
      if (!cur) { cur = { heading: null, blocks: [] }; sections.push(cur); }
      buf.push(line);
    }
    flushPara();
    let order = 1; // 001 已给序
    for (const sec of sections) {
      if (!sec.heading || sec.heading === '序') continue; // 转写占位，正文由序页提供
      if (!sec.blocks.length) continue;
      // 第一块 = 该园正文
      order += 1;
      entries.push(mkEntry('luoyang-mingyuanji', {
        id: `GR-lymyj-${String(order).padStart(3, '0')}`, division_no: null, division: null,
        heading: sec.heading, heading_source: 'source', kind: 'section',
        paragraphs: [sec.blocks[0]], source_slug: slug,
      }));
      // 附加块：论曰 / 邵博记 / 陈瑗跋
      for (const b of sec.blocks.slice(1)) {
        order += 1;
        let heading = '附记'; let kind = 'appendix'; let hs = 'editor'; let attribution = null;
        if (/^論曰/.test(b)) { heading = '論曰'; kind = 'conclusion'; hs = 'source'; attribution = '李格非'; }
        else if (/邵博記。?$/.test(b)) { heading = '邵博記'; kind = 'postscript'; hs = 'editor'; attribution = '宋·邵博'; }
        else if (/陳瑗伯玉書。?$/.test(b)) { heading = '陳瑗跋'; kind = 'postscript'; hs = 'editor'; attribution = '宋·陳瑗'; }
        else ctx.warnings.push(`洛陽名園記：${sec.heading} 节存在未分类附加段：${b.slice(0, 24)}`);
        const e = mkEntry('luoyang-mingyuanji', {
          id: `GR-lymyj-${String(order).padStart(3, '0')}`, division_no: null, division: null,
          heading, heading_source: hs, kind, paragraphs: [b], source_slug: slug,
        });
        if (attribution) e.attribution = attribution;
        entries.push(e);
      }
    }
  }
  return { ctx, entries, divisions: [] };
}

// ───────────────────────── 5. 《吳興園林記》 ─────────────────────────

function parseWuxing() {
  const ctx = newCtx();
  const slug = 'wuxing-yuanlinji';
  const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
  const plain = toPlain(raw, ctx);
  const sections = [];
  let cur = null;
  let buf = [];
  const flushPara = () => {
    const t = joinBlockLines(normText(buf.join('\n')));
    buf = [];
    if (!t) return;
    if (!cur) { cur = { heading: null, kind: 'intro', paragraphs: [] }; sections.push(cur); }
    cur.paragraphs.push(t);
  };
  for (const rawLine of plain.split('\n')) {
    const line = rawLine.trim();
    if (!line) { flushPara(); continue; }
    const h3 = line.match(/^===\s*([^=].*?)\s*===$/);
    if (h3) { flushPara(); cur = { heading: h3[1].trim(), kind: 'section', heading_source: 'source', paragraphs: [] }; sections.push(cur); continue; }
    const h2 = line.match(/^==\s*([^=].*?)\s*==$/);
    if (h2) { flushPara(); cur = { heading: h2[1].trim(), kind: 'intro', heading_source: 'source', paragraphs: [] }; sections.push(cur); continue; }
    if (/^\[\[(?:Category|分类|分類):/.test(line)) continue;
    if (!cur) { cur = { heading: null, kind: 'intro', paragraphs: [] }; sections.push(cur); }
    buf.push(line);
  }
  flushPara();
  const entries = [];
  let order = 0;
  for (const s of sections) {
    if (!s.paragraphs.length) continue;
    order += 1;
    entries.push(mkEntry('wuxing-yuanlinji', {
      id: `GR-wxylj-${String(order).padStart(3, '0')}`, division_no: null, division: null,
      heading: s.heading, heading_source: s.heading_source || 'editor', kind: s.kind,
      paragraphs: s.paragraphs, source_slug: slug,
    }));
  }
  return { ctx, entries, divisions: [] };
}

// ───────────────────────── 6. 園記短篇（滄浪亭記 ×2 / 梅花墅記） ─────────────────────────

function parseSingleEssay({ slug, workId, idPrefix }) {
  const ctx = newCtx();
  const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
  const body = (raw.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/) || [])[1] ?? raw;
  const plain = toPlain(body, ctx);
  let blocks = splitBlocks(plain);
  // 梅花墅記末尾的 {{*|（沈刻…止此）}} → 〔注：…〕：属底本说明，不计入正文单元
  const notes = [];
  while (blocks.length && /^〔注：/.test(blocks[blocks.length - 1])) {
    notes.unshift(blocks.pop());
  }
  const entries = blocks.map((b, i) => mkEntry(workId, {
    id: `${idPrefix}-${String(i + 1).padStart(3, '0')}`, division_no: null, division: null,
    heading: null, heading_source: null, kind: 'section',
    paragraphs: [b], source_slug: slug,
  }));
  return { ctx, entries, divisions: [], notes };
}

// ───────────────────────── 9. 《履園叢話》卷二十・園林 ─────────────────────────

function parseLvyuanConghua() {
  const ctx = newCtx();
  const slug = 'lvyuan-conghua-20';
  const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
  const body = (raw.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/) || [])[1] ?? raw;
  const plain = toPlain(body, ctx);
  const sections = [];
  let cur = null;
  let buf = [];
  const flush = () => {
    const blocks = splitBlocks(buf.join('\n'));
    buf = [];
    if (!blocks.length) return;
    if (!cur) { cur = { heading: null, blocks: [] }; sections.push(cur); }
    for (const b of blocks) cur.blocks.push(b);
  };
  for (const rawLine of plain.split('\n')) {
    const line = rawLine.trim();
    if (!line) { flush(); continue; }
    if (/^=([^=].*?)=$/.test(line)) { flush(); continue; }       // 一级章题「=叢話二十•園林=」
    const h2 = line.match(/^==\s*([^=].*?)\s*==$/);
    if (h2) { flush(); cur = { heading: h2[1].trim(), blocks: [] }; sections.push(cur); continue; }
    buf.push(line);
  }
  flush();
  const entries = [];
  for (const s of sections) {
    if (!s.blocks.length) continue;
    entries.push(mkEntry('lvyuan-conghua', {
      id: `LYCH-${String(entries.length + 1).padStart(3, '0')}`,
      division_no: null, division: null,
      heading: s.heading, heading_source: s.heading ? 'source' : null, kind: 'section',
      paragraphs: s.blocks, source_slug: slug,
    }));
  }
  return { ctx, entries, divisions: [] };
}

// ───────────────────────── 10. 《浮生六記》卷二・卷四 ─────────────────────────

function parseFushengLiuji() {
  const ctx = newCtx();
  const entries = [];
  const divisions = [];
  const parts = [
    { slug: 'fusheng-liuji-02', no: 2, label: '卷二 閑情記趣' },
    { slug: 'fusheng-liuji-04', no: 4, label: '卷四 浪遊記快' },
  ];
  for (const { slug, no, label } of parts) {
    const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
    const body = (raw.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/) || [])[1] ?? raw;
    const plain = toPlain(body, ctx);
    const blocks = splitBlocks(plain);
    let order = 0;
    for (const b of blocks) {
      order += 1;
      entries.push(mkEntry('fusheng-liuji', {
        id: `FSLJ-${String(no).padStart(2, '0')}-${String(order).padStart(3, '0')}`,
        division_no: no, division: label, part: '浮生六記', chapter: label,
        heading: null, heading_source: null, kind: 'section',
        paragraphs: [b], source_slug: slug,
      }));
    }
    divisions.push({ no, label, slug, entry_count: order });
  }
  return { ctx, entries, divisions };
}

// ───────────────────────── 11. 《瓶史》 ─────────────────────────

function parsePingshi() {
  const ctx = newCtx();
  const slug = 'pingshi';
  const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
  const plain = toPlain(raw, ctx);
  const secs = [];
  let cur = { heading: '小序', heading_source: 'editor', kind: 'preface', paragraphs: [] };
  secs.push(cur);
  let buf = [];
  const flush = () => {
    const t = joinBlockLines(normText(buf.join('\n')));
    buf = [];
    if (!t) return;
    cur.paragraphs.push(t);
  };
  for (const rawLine of plain.split('\n')) {
    const line = rawLine.trim();
    if (!line) { flush(); continue; }
    const hm = line.match(/^=+\s*([^=].*?)\s*=+$/);
    if (hm) { flush(); cur = { heading: hm[1].trim(), heading_source: 'source', kind: 'section', paragraphs: [] }; secs.push(cur); continue; }
    buf.push(line);
  }
  flush();
  const entries = [];
  for (const s of secs) {
    if (!s.paragraphs.length) continue;
    entries.push(mkEntry('pingshi', {
      id: `PS-${String(entries.length + 1).padStart(3, '0')}`,
      division_no: null, division: null,
      heading: s.heading, heading_source: s.heading_source, kind: s.kind,
      paragraphs: s.paragraphs, source_slug: slug,
    }));
  }
  return { ctx, entries, divisions: [] };
}

// ───────────────────────── 12. 《瓶花譜》 ─────────────────────────

function parsePinghuapu() {
  const ctx = newCtx();
  const slug = 'pinghuapu';
  const raw = readText(path.join(WS_DIR, `${slug}.wikitext`));
  const plain = toPlain(raw, ctx);
  const secs = [];
  let cur = { heading: '小引', heading_source: 'editor', kind: 'preface', paragraphs: [] };
  secs.push(cur);
  for (const rawLine of plain.split('\n')) {
    let line = rawLine.trim();
    if (!line) continue;
    const hm = line.match(/^=+\s*([^=].*?)\s*=+$/);
    if (hm) { cur = { heading: hm[1].trim(), heading_source: 'source', kind: 'section', paragraphs: [] }; secs.push(cur); continue; }
    // 維基文庫本漏「==== 品花 ====」標題，「品花」二字黏在品瓶節末句「…插供亦得。品花」末尾
    if (cur.heading === '品瓶' && line.endsWith('亦得。品花')) {
      cur.paragraphs.push(line.slice(0, -2));
      cur = { heading: '品花', heading_source: 'editor', kind: 'section', paragraphs: [] };
      secs.push(cur);
      continue;
    }
    cur.paragraphs.push(line.replace(/^\*\s*/, ''));
  }
  const entries = [];
  for (const s of secs) {
    if (!s.paragraphs.length) continue;
    entries.push(mkEntry('pinghuapu', {
      id: `PH-${String(entries.length + 1).padStart(3, '0')}`,
      division_no: null, division: null,
      heading: s.heading, heading_source: s.heading_source, kind: s.kind,
      paragraphs: s.paragraphs, source_slug: slug,
    }));
  }
  return { ctx, entries, divisions: [] };
}

// ───────────────────────── 作品元数据 ─────────────────────────

function pagesFor(workKey) {
  return index.pages.filter((p) => p.work === workKey).map((p) => pageMeta(p.slug));
}

function finalizeWork(base, parsed) {
  const entries = parsed.entries.map((e, i) => ({ ...e, seq: i + 1 }));
  const hanzi = entries.reduce((s, e) => s + e.hanzi_count, 0);
  const chars = entries.reduce((s, e) => s + e.char_count, 0);
  const work = {
    ...base,
    pages: pagesFor(base.id),
    entry_count: entries.length,
    hanzi_count: hanzi,
    char_count: chars,
    ...(parsed.divisions?.length ? { divisions: parsed.divisions } : {}),
    ...(parsed.notes?.length ? { notes: parsed.notes } : {}),
    ...(base.skchar ? { skchar: { ...parsed.ctx.skcharStats, code_count: Object.keys(parsed.ctx.skchar).length } } : {}),
    parse_warnings: parsed.ctx.warnings,
    entries,
  };
  return work;
}

const WORKS = [];

// 1) 長物志
{
  const p = parseChangwuzhi();
  WORKS.push(finalizeWork({
    id: 'changwuzhi', namespace: 'CWZ', title: '長物志', author: '明·文震亨', author_name: '文震亨', times: '明',
    edition: '欽定四庫全書本（維基文庫轉錄，繁體、無標點）',
    genre: '清玩生活美學',
    source_ids: ['ws-changwuzhi'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '十二卷：室廬、花木、水石、禽魚、書畫、几榻、器具、衣飾、舟車、位置、蔬果、香茗。逐卷按門類（{{SK anchor}}）編排，每門一條。',
    scope_note: '僅收四庫全書本十二卷正文（含各卷小引）；四庫本無標點、多異體字，本庫照錄不改字。',
    quality_note: '維基文庫頁面帶「請根據四庫全書掃描版校對本頁」提示，未標校對等級；生僻字以 {{SKchar}} 轉錄，已按 Module:SKchar 映射還原。',
    notes: [
      '底本為四庫全書本，繁體無標點，本庫照錄不改字、不加標點。',
      '卷六末尾另有一個 {{SK anchor|長物志卷六}} 頁腳錨點（後接四庫分類行「子部,雜家類,雜品之屬,長物志」），不計入正文條目，故卷六條目數為 21（小引 1 + 門類 20），其餘各卷為 小引 1 + 門類數。',
      '生僻字 {{SKchar}} 依 Module:SKchar 映射：有「本字」者直接用本字；無本字者從「描述字」提取可顯示異體字（如 3232→澀、3500→絃、3637→蟹、3248→𣾰、2938→廢、3614→舊、3787→鉉、3645→𧚌）；構字式「⿰土厈」（碼 2785）無法顯示，保留 〓 占位並在條目 skchar_placeholders 記錄。',
      'Module:SKchar 將 2025/2026/2029 映射為構字式符號 ⿰/⿱/⿴（如「玻璃管」在維基文庫渲染為「玻⿰管」），本庫照錄未改。',
    ],
    skchar: true,
  }, p));
}

// 2) 閑情偶寄
{
  const p = parseXqoj();
  WORKS.push(finalizeWork({
    id: 'xianqingouji', namespace: 'XQOJ', title: '閑情偶寄（居室部・種植部）', author: '清·李漁', author_name: '李漁', times: '清',
    edition: '維基文庫本：居室部為簡體現代標點本，種植部為繁體標點本（兩部底本不同）',
    genre: '生活美學・園居',
    source_ids: ['ws-xianqingouji'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '居室部五篇：房舍第一、窗欄第二、墻壁第三、聯匾第四、山石第五；種植部五篇：木本第一、藤本第二、草本第三、眾卉第四、竹木第五。逐節按 ○ 小題（居室部）或 === 植物名 ===（種植部）編排。',
    scope_note: '僅收居室部、種植部共 10 篇，不是《閑情偶寄》全書（原書另有詞曲、演習、聲容、器玩、飲饌、頤養等部，未入庫）。',
    quality_note: '居室部頁面無校對模板、為簡體標點轉錄；種植部頁面為繁體標點轉錄。兩部文字繁簡與標點風格不一致，引用時請注明。',
  }, p));
}

// 3) 雲林石譜
{
  const p = parseYunlinshipu();
  WORKS.push(finalizeWork({
    id: 'yunlinshipu', namespace: 'YLSP', title: '雲林石譜', author: '宋·杜綰', author_name: '杜綰', times: '宋',
    edition: '維基文庫本（三卷，附孔傳序、鮑廷博跋；頁面標記 Textquality 50%）',
    genre: '石譜・賞石',
    source_ids: ['ws-yunlinshipu'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    quality_flag: 'Textquality 50%',
    description: '三卷石譜：序（宋紹興癸丑孔傳題）、卷上 45 種、卷中 30 種、卷下 41 種（卷下附《縐雲石記》）、跋（清嘉慶十九年鮑廷博識）。',
    scope_note: '所收石種共 116 節（卷上 45 + 卷中 30 + 卷下 41），與鮑廷博跋「其書彙載石品一百十六」相合；正文依維基文庫本轉錄，未與四庫全書本對校。',
    quality_note: '維基文庫頁面標注{{Textquality|50%}}（校對質量 50%），錄文可能有訛字；另有《雲林石譜 (四庫全書本)》卷上中下可作對校（本庫未抓取）。',
  }, p));
}

// 4) 洛陽名園記
{
  const p = parseLuoyang();
  WORKS.push(finalizeWork({
    id: 'luoyang-mingyuanji', namespace: 'GR', title: '洛陽名園記', author: '宋·李格非', author_name: '李格非', times: '北宋',
    edition: '維基文庫本（據 1927 年涵芬樓本《說郛》卷十九；附張琰序、邵博記、陳瑗跋）',
    genre: '園記・園林志',
    source_ids: ['ws-luoyang-mingyuanji'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '記洛陽十九園（富鄭公園至呂文穆園），末附「論曰」；另收張琰《洛陽名園記序》、邵博記、陳瑗跋。',
    scope_note: '正文 19 園 + 論曰 1 篇（李格非）+ 序 1（張琰）+ 後人題記 2（邵博、陳瑗），共 23 條。序取自獨立頁面《洛陽名園記序》。',
    quality_note: '《說郛》本系統，與《四庫全書》本文字略有異同（維基文庫另有《洛陽名園記 (四庫全書本)》，本庫未抓取）。',
  }, p));
}

// 5) 吳興園林記
{
  const p = parseWuxing();
  WORKS.push(finalizeWork({
    id: 'wuxing-yuanlinji', namespace: 'GR', title: '吳興園林記', author: '宋·周密', author_name: '周密', times: '宋',
    edition: '維基文庫本（《說郛》本）',
    genre: '園記・園林志',
    source_ids: ['ws-wuxing-yuanlinji'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '記吳興（湖州）城內外園林 35 處，前有總述；各園一則，多記園主、位置、池石堂亭。',
    scope_note: '總述 1 條 + 分園 35 條（另有同名「程氏園」二處，按原文順序分列）。',
  }, p));
}

// 6) 滄浪亭記（蘇舜欽）
{
  const p = parseSingleEssay({ slug: 'canglangting-su', workId: 'canglangting-su', idPrefix: 'GR-cltsq' });
  WORKS.push(finalizeWork({
    id: 'canglangting-su', namespace: 'GR', title: '滄浪亭記', author: '宋·蘇舜欽', author_name: '蘇舜欽', times: '北宋',
    edition: '維基文庫本（頁面 header：from=全宋文；Category:PD-old）',
    genre: '園記・亭記',
    source_ids: ['ws-canglangting-su'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '蘇舜欽記其罷官後買地構滄浪亭之始末與心境，四段。',
    scope_note: '蘇州滄浪亭的奠基文本；與歸有光同名《滄浪亭記》為兩篇不同作品，分列不同 work id。',
  }, p));
}

// 7) 滄浪亭記（歸有光）
{
  const p = parseSingleEssay({ slug: 'canglangting-gui', workId: 'canglangting-gui', idPrefix: 'GR-cltgy' });
  WORKS.push(finalizeWork({
    id: 'canglangting-gui', namespace: 'GR', title: '滄浪亭記', author: '明·歸有光', author_name: '歸有光', times: '明',
    edition: '維基文庫本（頁面 header：from=古文觀止 / 震川先生集卷十五）',
    genre: '園記・亭記',
    source_ids: ['ws-canglangting-gui'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '歸有光應滄浪亭僧人（浮圖文瑛）之請作記，述滄浪亭沿革與「士之欲垂名於千載」之思，二段。',
    scope_note: '與蘇舜欽同名《滄浪亭記》為兩篇不同作品；維基文庫原文中的人名、地名帶 <u> 底線標記，已去標記保留文字。',
  }, p));
}

// 8) 梅花墅記
{
  const p = parseSingleEssay({ slug: 'meihuasuo', workId: 'meihuasuo', idPrefix: 'GR-mhs' });
  WORKS.push(finalizeWork({
    id: 'meihuasuo', namespace: 'GR', title: '梅花墅記', author: '明·鍾惺', author_name: '鍾惺', times: '明',
    edition: '維基文庫本（頁面 header：from=鍾惺集；文末注沈刻《隱秀軒集·文辰集·記二》止此）',
    genre: '園記・墅記',
    source_ids: ['ws-meihuasuo'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '鍾惺記友人許玄祐（許自昌）甫里梅花墅，文中並及姑蘇徐氏拙政、范氏天平、趙氏寒山諸園，七段。',
    scope_note: '正文 7 段；文末「沈刻《隱秀軒集·文辰集·記二》止此」為維基文庫編者注，已移至 work.notes，不計入正文單元。',
  }, p));
}

// 9) 履園叢話（卷二十・園林）
{
  const p = parseLvyuanConghua();
  WORKS.push(finalizeWork({
    id: 'lvyuan-conghua', namespace: 'LYCH', title: '履園叢話（卷二十・園林）', author: '清·錢泳', author_name: '錢泳', times: '清',
    edition: '維基文庫本（僅〈叢話二十・園林〉一卷；頁面標記 Textquality 0%，rev 2536061）',
    genre: '筆記・園林',
    source_ids: ['ws-lvyuan-conghua'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'B',
    quality_flag: 'Textquality 0%',
    description: '清錢泳《履園叢話》卷二十〈園林〉：記京師、江寧、蘇州、常熟、揚州、松江、上海、太倉、杭州、嘉興、紹興等地園林園墅 56 處（含同名「南園」二處），末附〈造園〉總論一篇，共 57 條。',
    scope_note: '僅收卷二十〈園林〉一卷（57 條），非《履園叢話》全書；各條含非蘇州園林（京師、揚州、杭州等地），供比較參照，不可全部當作蘇州園林。',
    quality_note: '維基文庫頁面分類標 Category:0%（Textquality 0%，未經校對），錄文可能有訛字脫字；本庫照錄不改字，未與刻本對校，work 級標 verification: B（不視為已校勘底本），引用須注明。頁面未掛 Category:PD-old（僅 Category:清朝、Category:園林 等），原文 PD 性依作者錢泳（1759–1844）逝世年代判定。',
    notes: [
      '底本為維基文庫 2026-12-23 快照（rev 2536061）。維基標記轉寫：{{YL|…}} 保留年號文字；{{*|…}} 轉為「〔注：…〕」（各組末的「以上京師」「以上蘇州」等 10 條地域小注照錄為該條末段）；{{另|南|寧}} 轉為「南（一作「寧」）」並保留正文用字。',
      '卷末〈造園〉（LYCH-057）為通論性文字，非記某一園。',
      'Textquality 0%：本卷未經維基文庫校對，本庫未與刻本對校，條目引用時應注明「未校勘」。',
    ],
  }, p));
}

// 10) 浮生六記（卷二・卷四）
{
  const p = parseFushengLiuji();
  WORKS.push(finalizeWork({
    id: 'fusheng-liuji', namespace: 'FSLJ', title: '浮生六記（卷二・卷四）', author: '清·沈復', author_name: '沈復', times: '清',
    edition: '維基文庫本（卷二 rev 14197382、卷四 rev 2155592；頁面分類 Category:PD-old、Category:沈復）',
    genre: '自傳・記趣',
    source_ids: ['ws-fusheng-liuji'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '清沈復《浮生六記》卷二〈閑情記趣〉17 段、卷四〈浪遊記快〉42 段，共 59 段；原文照錄，按原頁空行分段，每段一條（原頁無小標題）。',
    scope_note: '僅收卷二、卷四（《浮生六記》現存四卷中的兩卷；卷一〈閨房記樂〉、卷三〈坎坷記愁〉未收；卷五、卷六為後人偽續，不收）。',
    quality_note: '維基文庫《浮生六記》卷二、卷四為現代標點整理本，頁面掛 Category:PD-old；本庫照錄不改字、不加標點。',
    notes: [
      '底本為維基文庫 2026-12-23 快照；原頁 <onlyinclude> 內無小標題，按空行分段（卷二 17 段、卷四 42 段），每段一條，heading 為空；段首全角空格已去除。',
      '卷二頁面標題作「卷二 閑情記趣」（頁內 header 作「閒情記趣」），本庫分卷名從頁面標題用字「閑」。',
      '卷二「蘇城有南園、北園」之「南園」為蘇城南園、卷四「南園老人」亦非太倉南園，均已在 garden-aliases.json 排除；卷四記獅子林、高義園（范文正公墓／天平山白雲精舍）等蘇州園林。',
    ],
  }, p));
}

// 11) 瓶史
{
  const p = parsePingshi();
  WORKS.push(finalizeWork({
    id: 'pingshi', namespace: 'PS', title: '瓶史', author: '明·袁宏道', author_name: '袁宏道', times: '明',
    edition: '維基文庫本（rev 1663283；頁面分類 Category:明朝、Category:袁宏道，未掛 PD-old）',
    genre: '瓶花譜錄・清玩',
    source_ids: ['ws-pingshi'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '明袁宏道《瓶史》：小序 1 篇 + 花目、品第、器具、擇水、宜稱、屏俗、花祟、洗沐、使令、好事、清賞、監戒 12 節，共 13 條。',
    scope_note: '全書（小序 + 12 節）；小序原頁無標題，本庫擬題「小序」（heading_source: editor）。',
    quality_note: '頁面未掛 Category:PD-old，僅 Category:明朝、Category:袁宏道（另有維護分類 Category:有跨維基鏈接需要清理）；原文 PD 性依作者袁宏道（1568–1610）逝世年代判定。',
    notes: [
      '底本為維基文庫 2026-12-23 快照（rev 1663283）；原頁第 1 行為 {{Header}} 模板（已去），第 2 行小序無標題，本庫擬題「小序」（heading_source: editor）。',
      '原文用字照錄未改（如「鐘於山水花竹」「遷徒無常」「餘於諸花」等，「餘」當作「余」、疑為維基文庫錄入訛字），本庫未校勘，引用須注明。',
    ],
  }, p));
}

// 12) 瓶花譜
{
  const p = parsePinghuapu();
  WORKS.push(finalizeWork({
    id: 'pinghuapu', namespace: 'PH', title: '瓶花譜', author: '明·張謙德', author_name: '張謙德', times: '明',
    edition: '維基文庫本（rev 2264132；頁面分類 Category:張謙德、Category:明朝，未掛 PD-old）',
    genre: '瓶花譜錄・清玩',
    source_ids: ['ws-pinghuapu'],
    copyright: 'public-domain',
    license: 'PD-old（原文，公有領域）/ CC BY-SA 4.0（維基文庫轉錄）',
    verification: 'A',
    description: '明張謙德《瓶花譜》：小引 + 品瓶、品花、折枝、插貯、滋養、事宜、花忌、護瓶 8 節，共 9 條。',
    scope_note: '全書（小引 + 8 節）。維基文庫本漏「品花」節標題（「品花」二字黏在品瓶節末句「…插供亦得。品花」末尾），本庫依文意析出「品花」一節（heading_source: editor）；品花節九品列表逐行成段並去「*」標記。',
    quality_note: '頁面未掛 Category:PD-old，僅 Category:張謙德、Category:明朝；原文 PD 性依作者張謙德（1577–1643）逝世年代判定。',
    notes: [
      '底本為維基文庫 2026-12-23 快照（rev 2264132）；原頁無空行、每行自成一段。',
      '品瓶節末行「…斫大枝梅花插供亦得。品花」中「品花」為下節標題（維基文庫本漏標題），本庫將此二字析出為節題「品花」（heading_source: editor），該行正文止於「…插供亦得。」。',
      '「《花經九命升降》…片楮矣今譜瓶花…」原文「矣今」之間無標點，照錄。',
      '原頁錄文有疑似訛字（如「可兔破裂之患」「侯既冷」），本庫未校勘、照錄不改字。',
    ],
  }, p));
}

// ───────────────────────── 汇总与写出 ─────────────────────────

const allEntries = WORKS.flatMap((w) => w.entries);
const doc = {
  schema_version: '2.0.0',
  generated_by: 'knowledge/kb/tools/parse-open.mjs',
  source_index: 'knowledge/sources/open/wikisource/index.json',
  skchar_map: 'knowledge/sources/open/wikisource/skchar-map.json',
  fetched: index.fetched,
  note: '开放典籍层：公有领域古籍全文（维基文库快照解析）。每条 entry 为最小可引用单元；原文照录不改字；〔注：…〕为维基文库脚注模板 {{*|…}} 的转写。',
  work_count: WORKS.length,
  entry_count: allEntries.length,
  hanzi_count: allEntries.reduce((s, e) => s + e.hanzi_count, 0),
  char_count: allEntries.reduce((s, e) => s + e.char_count, 0),
  works: WORKS,
};
writeJson(OUT_FILE, doc);

log(`✓ classics.json 写出：${rel(OUT_FILE)}`);
log(`  作品 ${doc.work_count} ｜ 条目 ${doc.entry_count} ｜ 纯汉字 ${doc.hanzi_count} ｜ 含标点/标记字元 ${doc.char_count}`);
for (const w of WORKS) {
  const warn = w.parse_warnings.length ? `  ⚠ warnings ${w.parse_warnings.length}` : '';
  const sk = w.skchar ? ` ｜ SKchar ${w.skchar.occurrences}（本字 ${w.skchar.resolved} / 描述字代 ${w.skchar.substituted} / 占位 ${w.skchar.placeholder}）` : '';
  log(`  ${w.namespace} ${w.id} 《${w.title}》 条目 ${w.entry_count} ｜ 汉字 ${w.hanzi_count} ｜ 字元 ${w.char_count}${sk}${warn}`);
  for (const wn of w.parse_warnings.slice(0, 6)) log(`      - ${wn}`);
}
