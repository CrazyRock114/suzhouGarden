# 知识库 v2 引擎（knowledge/kb/）· KB 2.4.0-phase3

`knowledge/kb/` 是「中国园林·苏州园林知识库」的**机器可读层**：把 `knowledge/sources/` 下的人读文献（《园冶》原典、图式与术语；《园道》公开层条目；中国园林总论；开放典籍层维基文库公有领域古籍）与 `kb/open-sources.json` 的开放资源登记，编译成语料（JSONL）、索引（JSON）、统计与覆盖报告，并提供零依赖的构建 / 审计 / 查询 / 导出工具。

> 零依赖：构建/审计/查询/导出工具仅使用 Node.js 内置模块（`fs` / `path` / `crypto` / `child_process`），要求 Node ≥ 18（本机 v24.14.1）。`knowledge/kb/` 本身不参与 Vite 打包；被前端消费的是两份导出层：`src/data/kb.generated.ts`（由 `export.mjs` 生成，`src/types/kb.ts` 定义类型，compendium 视图 `CitationQuote.tsx`、档案 `KnowledgeCitation.tsx` 读取）与 `src/data/kb.views.generated.ts`（同由 `export.mjs` 生成，F3/F4 视图映射：拆解 / 纹样铺地与工坊评语 / 机位出处，`KbRefList.tsx`、`DeconstructPanel.tsx`、`PropertyInspector.tsx`、`ElementPalette.tsx`、`GardenExperienceView.tsx` 读取）。
>
> 版本：`ontology.kb.version = manifest.kb_version = "2.4.0-phase3"`；`schema_version` 仍为 `2.0.0`（二期、三期均为向后兼容的**新增**：新命名空间、新语料、新索引字段，未改既有字段语义）。三期 M1 增补：引文核验登记 `citations.json`（47 条）、园名别名表 `garden-aliases.json`（62 条）+ 字面提及索引、导出层 `kb:export`、compendium 引文双轨渲染。三期 M2（2026-12-23）增补：开放典籍 4 部 138 条（履園叢話卷二十 LYCH 57 条、浮生六記卷二/卷四 FSLJ 59 条、瓶史 PS 13 条、瓶花譜 PH 9 条），并修复 parse-open 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。三期 M3（2026-12-25）增补：修复 `schema/kb-schema.md` 重复副本损坏并加 `schema:single-doc` 守卫、拓展书目对账 `backlog-progress.json`（6 条已入库）、OR-003/004/005 对校快照 `sources/open/collation/`（5 页）与 `collations.json`（COL-001/002/003，只登记不替换主本）、古画元数据登记 `image-sources.json`（5 条，不下载图像）、拆解映射 `anatomy-map.json`（126 锚点）、纹样铺地与评语 `design-motifs.json`（含漏窗 10 / 铺地 7 / 评语 2）、机位引文扫描 `poetic-quote-sources.json`（0 命中，`entries: []`）、二批源评估 `source-evaluations.md`、第二导出文件 `kb.views.generated.ts`；审计 76 → **86 项**。

## 四层架构

| 层 | 位置 | 内容 |
| :--- | :--- | :--- |
| L0 原典层 | `knowledge/sources/` | 人读文献：`yuanye/`（《园冶》全文+术语+图式）、`yuandao/`（《园道》公开层：书目/目录/逐节条目/研读笔记）、`general/`（中国园林总论）、`yuanye-chongqing/`（现代版《园冶》书目笔记）、**`open/`（开放典籍层：维基文库 34 页原始快照 + 索引 + SKchar 码表 + `classics.json` + Wikidata 九园数据 + `collation/` 对校快照 5 页 + index.json）** |
| L1 语料层 | `knowledge/kb/corpus/*.jsonl` | 可引用的最小知识单元（每行一条 JSON，带稳定 ID、来源锚点、版权状态）；共 11 个 JSONL |
| L2 知识层 | `knowledge/kb/{ontology,sources,open-sources,modules,citations,garden-aliases,backlog-progress,collations,image-sources,anatomy-map,design-motifs,poetic-quote-sources}.json`、`index/*.json` | 本体（19 个命名空间/20 条关系/核验层级）、来源登记（31 条）、开放资源登记（19 项）、引文核验登记（47 条）、园名别名表（62 条 + 20 条园名排除 + 6 条景点排除）、模块映射、检索引擎倒排、交叉引用、108 园索引、引文索引；M3 新增 backlog 对账、对校记录（COL×3）、古画元数据（IMG×5）、拆解映射、纹样铺地锚点、机位引文扫描记录 |
| L3 应用层 | `knowledge/kb/tools/*.mjs`、`generated/`、`src/data/kb.generated.ts`、`src/data/kb.views.generated.ts` | 抓取（唯一联网）/ 解析 / 构建 / 审计 / 查询 / 导出工具；`modules.json` 指向 `src/` 的消费点与升级钩子；两份导出层供前端只读消费 |

## 目录树

```text
knowledge/kb/
├── README.md                 # 本文件：用法与维护契约
├── ontology.json             # 本体：19 个命名空间（YY/YYC/YYG/YYF/YD/CNG/BK/G/WORK/LYCH/FSLJ/PS/PH/CWZ/XQOJ/YLSP/GR/OR/CIT）、20 条关系、模块码、核验层级 A–D/U
├── sources.json              # 31 个来源登记（作者、出版信息、URL、版权状态、核验层级）；一期 19 条 + 二期维基文库 ws-* 8 条 + 三期 M2 ws-* 4 条
├── open-sources.json         # 开放资源登记：19 项（OR-001..OR-019：classic-text / dataset / website / repo；status 四态；license_class 九值）
├── citations.json            # 引文核验登记：47 条 compendium 引文型字段（CIT-001..CIT-047；status + segments + kb_refs + attribution_note）
├── garden-aliases.json       # 园名别名表：62 条别名（50 园：历史名/别称/寺观机构名）+ 20 条园名误配排除 + 6 条景点误配排除（landmark_exclusions）
├── backlog-progress.json     # M3：拓展书目入库对账表（6 条：BK-001/002/006/009/010/013；build 回写 corpus/backlog.books.jsonl 的 status/ingested_* 字段）
├── collations.json           # M3：开放资源对校记录 COL-001..003（OR-003/004/005；由 tools/collate-open.mjs 离线确定性生成，只登记不替换主本）
├── image-sources.json        # M3：古画/图像元数据登记 IMG-001..005 ↔ BK-033..037（馆藏/版权/复用条款；image_downloaded 均 false，不下载图像）
├── anatomy-map.json          # M3：F3a 拆解映射（6 层 / 4 构件 / 31 形制 → 126 条 KB 锚点；stone_boat 未映射）
├── design-motifs.json        # M3：F4 纹样铺地锚点（漏窗 10 / 铺地 7 = 49 条）+ 工坊《园冶》评语 2 条
├── poetic-quote-sources.json # M3：F3b 机位 poeticQuote 只读扫描记录（437 机位 / 386 条 / 唯一 381 / 逐字命中 0；entries: []）
├── source-evaluations.md     # M3：二批开放典籍源评估（9 部候选，评分口径 + 元数据表 + 结论：本轮均不入库，M4 排序）
├── data/
│   └── trad2simp.tsv         # 繁→简单字归一表（3221 条，OpenCC TSCharacters 首候选，Apache-2.0；仅用于匹配归一化）
├── modules.json              # 6 个项目模块 ↔ KB 输入 / views / data_files / upgrade_hooks；compendium 7 数组行号；open_sources 摘要段
├── manifest.json             # 构建清单：计数、输入(89)/输出(21) sha256、warnings（无时间戳，可复现）
├── schema/
│   └── kb-schema.md          # 各 JSONL/JSON 记录字段说明、ID 规范、审计不变量（单一文档，kb-schema 2.0.0 · KB 2.4.0-phase3）
├── tools/
│   ├── lib.mjs               # 公共库：路径、读写、hash、Markdown 解析、繁简与园名规范化（normCjk/lcs/buildLiteralIndex/extractCompendiumQuotes）、CJK 计数
│   ├── fetch-open.mjs        # 【唯一联网】抓取开放来源快照：维基文库 34 页 + Module:SKchar 码表 + Wikidata 九园实体 + --only=collation 对校快照 5 页（sources/open/collation/）
│   ├── parse-open.mjs        # 【离线·确定性】解析维基文本快照 → knowledge/sources/open/classics.json
│   ├── collate-open.mjs      # M3【离线·确定性】对校快照 ↔ 已入库主本 → knowledge/kb/collations.json（COL-001..003）
│   ├── build.mjs             # 构建：sources + classics.json + open-sources.json + citations.json + garden-aliases.json + M3 六个输入 → corpus / index / generated / manifest
│   ├── audit.mjs             # 审计：86 项完整性 / 引用 / 版权 / 隔离 / 引文核验 / 别名 / M3 收尾 / 导出同步检查（exit 1 on FAIL）
│   ├── export.mjs            # 导出层：KB 已核验子集 → src/data/kb.generated.ts + src/data/kb.views.generated.ts（--check 双文件逐字节校验；被 audit import）
│   └── kb.mjs                # 查询 CLI（含 quote / list citations / list backlog / get OR-* / garden 字面提及）
├── corpus/                   # 生成物（勿手改）；11 个 JSONL
│   ├── yuanye.chapters.jsonl     # 15 篇
│   ├── yuanye.paragraphs.jsonl   # 170 段（原文+白话释义+要点）
│   ├── yuanye.glossary.jsonl     # 101 术语
│   ├── yuanye.figures.jsonl      # 235 图式编目
│   ├── yuandao.sections.jsonl    # 52 条《园道》章节条目（原创摘要，未收录原书正文）
│   ├── general.entries.jsonl     # 16 条总论条目
│   ├── backlog.books.jsonl       # 41 条 S/A/B 拓展书目
│   ├── gardens.jsonl             # 108 园索引副本（不改 src/data）
│   ├── classics.works.jsonl      # 12 部开放典籍作品（WORK）
│   ├── classics.entries.jsonl    # 715 条开放典籍条目（CWZ 277 / XQOJ 110 / YLSP 118 / GR 72 / LYCH 57 / FSLJ 59 / PS 13 / PH 9）
│   └── open.resources.jsonl      # 19 项开放资源登记（OR-001..019）
├── index/                    # 生成物（勿手改）
│   ├── search.json               # 倒排索引（1484 文档 / 94039 词项；doc 类型 11 种）
│   ├── crossrefs.json            # 段↔节、段↔术语、节↔图式、园↔段/节、园名字面提及（正名/别名/排除）、classics 汇总、open_resources 汇总
│   ├── gardens.json              # 108 园 + unesco_nine（每园 kb_mentions 含编目 + literal/alias/excluded 子段）
│   └── citations.json            # 引文核验索引：47 条（by_status / by_array / segment_status / citations）
└── generated/                # 生成物（勿手改）
    ├── kb-stats.md               # 统计快照（按篇/按类/按作品/引文/别名/字面提及）
    ├── citations.report.md       # 引文核验报告：47 条状态分布、非 editorial 逐条说明、逐条核验说明
    ├── yuandao.coverage.md       # 《园道》逐节覆盖表（人读）
    ├── yuandao.coverage.json     # 《园道》覆盖汇总（机读）
    ├── classics.catalog.md       # 开放典籍 12 部 715 条目录（47.9 KB）
    └── open-registry.md          # 开放资源登记 19 项清单（14.4 KB）
```

> 导出层（写 `src/`，不在 `knowledge/kb/` 内）：`src/data/kb.generated.ts`（由 `tools/export.mjs` 生成，当前 110,351 B，勿手改）+ `src/data/kb.views.generated.ts`（M3 新增，76,420 B，勿手改）+ `src/types/kb.ts`（类型契约）。
```

## 快速开始

在仓库根目录（`SuzhouGardens_kb`）执行：

```bash
npm run kb:build     # = node knowledge/kb/tools/build.mjs
npm run kb:audit     # = node knowledge/kb/tools/audit.mjs（86 项，必须 PASS）
npm run kb:export    # = node knowledge/kb/tools/export.mjs（写 src/data/kb.generated.ts + src/data/kb.views.generated.ts）
npm run kb:export -- --check   # 校验两份生成物与 KB 重渲染逐字节一致（exit 0/1）
npm run kb:stats     # = node knowledge/kb/tools/kb.mjs stats

# 查询：一期语料
node knowledge/kb/tools/kb.mjs search 借景 --limit 5
node knowledge/kb/tools/kb.mjs search 花木 --type yuanye.paragraph
node knowledge/kb/tools/kb.mjs get YY-02-01
node knowledge/kb/tools/kb.mjs get YD-09-01
node knowledge/kb/tools/kb.mjs get CNG-009
node knowledge/kb/tools/kb.mjs related YY-13-06
node knowledge/kb/tools/kb.mjs garden 拙政园    # 编目 / 字面（正名+别名）/ 误配排除
node knowledge/kb/tools/kb.mjs module all
node knowledge/kb/tools/kb.mjs list general

# 查询：二期开放典籍层与开放资源
node knowledge/kb/tools/kb.mjs list classics                               # 12 部作品概览
node knowledge/kb/tools/kb.mjs list classic-entries --work luoyang-mingyuanji
node knowledge/kb/tools/kb.mjs list open                                   # 19 项开放资源
node knowledge/kb/tools/kb.mjs get CWZ-01-001                              # 《長物志》卷一「門」
node knowledge/kb/tools/kb.mjs get XQOJ-JS-02-006                          # 《閑情偶寄》「取景在借」
node knowledge/kb/tools/kb.mjs get YLSP-01-004                             # 《雲林石譜》「太湖石」
node knowledge/kb/tools/kb.mjs get GR-lymyj-001                            # 《洛陽名園記》序
node knowledge/kb/tools/kb.mjs get GR-cltsq-001                            # 蘇舜欽《滄浪亭記》
node knowledge/kb/tools/kb.mjs get changwuzhi                              # 作品概览（卷/条目数/SKchar/来源页）
node knowledge/kb/tools/kb.mjs get OR-001                                  # 开放资源登记项
node knowledge/kb/tools/kb.mjs related XQOJ-JS-02-006                      # → 作品 / 分卷 / 前条 / 后条 / 来源页
node knowledge/kb/tools/kb.mjs related changwuzhi                          # → 命名空间 / 来源 / 页面 / 条目数
node knowledge/kb/tools/kb.mjs related OR-002                              # → 类别 / 状态 / 许可 / kb_refs
node knowledge/kb/tools/kb.mjs search 借景 --type classic                  # 前缀匹配 classic.work / classic.entry
node knowledge/kb/tools/kb.mjs search 太湖石 --limit 6                     # 跨库检索（会同时命中 YLSP 与 YY-12-02）
node knowledge/kb/tools/kb.mjs audit

# 查询：三期 M1（引文核验 / 别名 / 字面提及）
node knowledge/kb/tools/kb.mjs quote CIT-001                               # 按 CIT 编号查一条引文（状态/分段/条目引用/核验说明）
node knowledge/kb/tools/kb.mjs quote master-ge-yuliang                     # 也可用 compendium id 或名称查
node knowledge/kb/tools/kb.mjs list citations                              # 47 条一览
node knowledge/kb/tools/kb.mjs list citations --status unresolved          # 按状态/数组筛选（--array ARCHITECTURE_TYPOLOGIES 等）
node knowledge/kb/tools/kb.mjs garden 艺圃                                # 显示别名「药圃」命中 3 条 + 误配排除 2 条
```

`--json` 可加在任意查询命令后输出 JSON；`search` 支持 `--type T`（按类型或前缀过滤：`yuanye`、`yuanye.paragraph`、`yuandao`、`general`、`garden`、`classic`、`classic.work`、`classic.entry`、`open`、`open.resource`）与 `--limit N`（`--type T` 或 `--type=T` 均可）。

抓取与解析（通常无需重跑；仅在需要更新快照或重建 `classics.json` 时使用）：

```bash
node knowledge/kb/tools/fetch-open.mjs                    # 联网；已有快照自动跳过（--force 强制重抓）
node knowledge/kb/tools/fetch-open.mjs --only=wikisource  # 仅抓维基文库（另有 skchar / wikidata）
node knowledge/kb/tools/parse-open.mjs                    # 离线重生成 knowledge/sources/open/classics.json
node knowledge/kb/tools/parse-open.mjs --quiet
```

> `fetch-open.mjs` 是**唯一联网**的脚本：匿名调用维基文库 API 限流严格，按 ≤6 页/请求、间隔 ≥6.5s、失败指数退避（8s 起，上限 60s，5 次）。`build.mjs` / `audit.mjs` / `kb.mjs` 均不联网。

## 数据流与确定性

```text
sources/yuanye/*.md + glossary.json + figures/catalog.json ──────────────┐
sources/yuandao/sections.json + bibliographic/toc/notes ─────────────────┤
sources/general/entries.json ────────────────────────────────────────────┼─► build.mjs ─► corpus/ + index/ + generated/ + manifest.json
reading-list.md + src/data/gardens*.ts ──────────────────────────────────┤
knowledge/sources/open/classics.json ◄─ parse-open.mjs ◄─ wikisource/*.wikitext + index.json
knowledge/kb/open-sources.json ──────────────────────────────────────────┤
kb/{ontology,sources,modules}.json ──────────────────────────────────────┤
kb/{citations,garden-aliases}.json + data/trad2simp.tsv ─────────────────┤
kb/{backlog-progress,collations,image-sources,anatomy-map,design-motifs,poetic-quote-sources}.json ─┘

[导出] export.mjs ─► src/data/kb.generated.ts（KB_META / KB_ENTRY_TITLES / KB_QUOTE_TEXT /
                    COMPENDIUM_CITATIONS / GARDEN_KB_LINKS / LANDMARK_KB_LINKS）
                  ─► src/data/kb.views.generated.ts（KB_VIEW_META / KB_VIEW_ENTRY_TITLES / KB_VIEW_TEXTS /
                    ANATOMY_KB_MAP / MOTIF_KB_MAP / STUDIO_QUOTES / POETIC_QUOTE_SOURCES；无时间戳，逐字节可复现）
```

开放层数据流（唯一联网点在 `fetch-open.mjs`）：

```text
[联网] fetch-open.mjs ─┬─► sources/open/wikisource/<slug>.wikitext ×34 + index.json（revid/timestamp/api_sha1/sha256/url/oldid_url/categories/license）
                       ├─► sources/open/wikisource/skchar-map.json（Module:SKchar rev 14097288，41 码）
                       ├─► sources/open/wikidata-gardens.json（9 实体）
                       └─► sources/open/collation/collation-*.txt ×5 + index.json（--only=collation，M3 OR-003/004/005 对校快照）

[离线] parse-open.mjs  ─► sources/open/classics.json（12 部 / 715 条 / 纯汉字 103446）

[离线] collate-open.mjs ─► kb/collations.json（COL-001..003：对校快照 ↔ 已入库主本；不替换主本）

[离线] build.mjs       ─► corpus/classics.works.jsonl + classics.entries.jsonl + open.resources.jsonl
                          + index/{search,crossrefs}.json + generated/{classics.catalog.md,open-registry.md} + manifest.json
```

- 构建是**确定性**的：无时间戳、键排序稳定；连续两次 `kb:build` 的 `manifest.json` 逐字节一致（2026-12-22 实测 `DETERMINISTIC_OK`；M3 收尾复测一致）。
- `manifest.json` 记录每个输出文件的 sha256（21 个输出）；`kb:audit` 会重算比对。`manifest.inputs`（89 个输入）同时纳入维基文库原始快照（34 wikitext + index.json + skchar-map.json）、Wikidata 数据、`kb/citations.json`、`kb/garden-aliases.json`、`kb/data/trad2simp.tsv` 与 M3 六个新输入 + 对校快照 5 页 + index，用于 sha256 溯源（`build.mjs` 不读维基文库原文等原始快照，`audit.mjs` 的 `refs:wikisource-snapshots` / `refs:classics-sources-pages` / `collation-snapshots:hash` 校验快照与索引一致）。
- 输入缺失时构建不失败但 `warnings` 计数非零；`kb:audit` 对关键项（如缺少 `general/entries.json` → `counts:general`）判 FAIL。
- 导出层同样确定性：`export.mjs` 无时间戳、遍历顺序固定；`npm run kb:export -- --check` 校验 `src/data/kb.generated.ts` 与 `src/data/kb.views.generated.ts` 两份生成物与 KB 重渲染逐字节一致（`kb:audit` 的 `export:in-sync` 复用同一检查）。改任何 KB 数据或 `src/data/compendium.ts` 后须重跑 `npm run kb:export`。

## 审计（86 项）

`node knowledge/kb/tools/audit.mjs`（或 `kb.mjs audit`）逐项输出 `✓/✗`，`--json` 输出结构化结果（`{ok, passed, total, checks:[{id, ok, detail}]}`），FAIL 时 exit 1。覆盖面：

1. **计数（8）**：`counts:yuanye`（15/170/101/235）、`counts:expected`、`counts:yuandao`（52 ≥ 47）、`counts:general`（16）、`counts:backlog`（41）、`counts:gardens`（108）、`counts:classics`（12 部 / 715 条 / 103446 汉字）、`counts:open-resources`（19 项），均与 `manifest.counts` 一致。
2. **ID（14）**：段号篇内连续、术语顺序、图式篇内连续、《园道》`YD-xx-yy` 唯一、`CNG`/`BK`/`G` 唯一；二期新增 `ids:classics-unique`（715 条 / 12 部 / 19 项全局唯一）、`ids:classics-pattern`（按 10 个命名空间正则全部匹配）、`ids:classics-sequence`（37 组前缀段号连续：CWZ 卷 000 起，其余 001 起）、`ids:classics-seq-per-work`（12 部 seq 1..N 连续且与 entry_count 一致）。
3. **内容完整性（8）**：170/170 原文与白话释义、篇↔段链接、`sources/yuanye/README.md` 15 行统计表逐项一致（纯汉字 12189 / 含标点 15383）；二期新增 `content:classics-entries`（715/715 条均有正文）、`content:classics-counts`（纯汉字 103446 与逐条统计一致）、`content:classics-work-totals`（12 部作品条目数与字数合计一致）；三期 M2 新增 `quality:classics-verification`（维基文库 `Textquality 0%/25%` 未校勘作品 work 级 verification 必须为 B、其余为 A，且条目 verification 继承 work——当前 `lvyuan-conghua=B`）。
4. **引用可解析（8）**：术语→段、篇示例→段、校记→段、《园道》节→段/图式/术语/园林/来源、总论→段/术语/来源、模块代码在 ontology 中；二期新增 `refs:classics-sources-pages`（12 部作品、34 个来源页 revid/sha256 与 wikisource index 一致）、`refs:wikisource-snapshots`（34 个 wikitext 快照 sha256 与 index 一致）。
5. **开放层数据（5）**：`open:wikidata-gardens`（9 实体九园中文标签均在 108 园注册表内）、`open:registry-fields`（19 项字段完整、状态与许可匹配、`kb_refs.sources/works` 均可解析）、`open:ingested-links`（ingested 2 项：OR-001 含 12 works、OR-002 为 dataset）、`index:crossrefs-classics`、`index:classics-search-docs`（classic.work 12 / classic.entry 715 / open.resource 19）。
6. **图式与索引（4）**：`figures:images-exist`（235 图式在盘上全部存在、无孤儿）、`index:search-docs`（1484 docs / 94039 tokens）、`index:gardens`（108 与 unesco 9）、`index:crossrefs`。
7. **版权与隔离（11）**：`copyright:yuandao-*` 四项（`full_text_status` 标「未收录」、每条要点有有效 source、全部 `not-verified-against-book`、单节文本合计 < 2000 字符）；二期新增 `copyright:classics-public-domain`（12 部作品及来源均 `public-domain`）、`copyright:classics-license-recorded`（12 部均记录 PD-old/公有领域许可）、`copyright:open-registry-no-unclear-ingest`（许可未核实/受版权保护/传染性许可的资源均未进入 ingested/queued）；`privacy:*` 四项（`_private/*` 命中 `.gitignore`、仅 README 入库、无《园道》电子版、manifest 输入/输出不含 `_private`）。
8. **manifest（2）**：`manifest:output-hashes`（21 个输出文件重算 sha256 一致）、`manifest:phase2-outputs`（5 个二期输出均在 `manifest.outputs`）。
9. **覆盖下限（3）**：`coverage:yuandao`（`public-source ≥ 8`、`outline-only ≥ 10`）、`coverage:yuandao-9-chapters`（第 1–9 章均有章节条目）、`coverage:classics`（12 部 / 715 条）。
10. **信息项（1）**：`crossrefs:garden-unmatched-info`（6 个非 108 园/复合 token 未匹配，仅提示不影响校验）。
11. **引文核验 / 园名别名 / 字面提及 / 导出（11，三期 M1）**：
    - `citations:coverage`（47/47 条 `quote` 与 `src/data/compendium.ts` 逐字一致；target 的 array/ref/field/label/attribution_claim 与源码抽取一致，无漏登/重复）；
    - `citations:ids-unique`（`CIT-001..CIT-047` 连续唯一）；
    - `citations:targets-exist`（target 结构合法：`kind=compendium.item`、4 数组 × 3 字段，47 个全部可解析）；
    - `citations:kb-refs-resolve`（13 个条目 / 18 次段引用全部解析到语料）；
    - `citations:kb-refs-verification`（逐段复算：verbatim 归一后子串命中条目原文；adapted 无完整命中但 LCS ≥ 8 且非子串；editorial/unresolved 段 `kb_refs` 必须为空；分段按序完整覆盖正文 CJK；`kb_refs` = 分段并集；status 推导与 `verified` 标志一致；`attribution_note` 非空）；
    - `citations:status-distribution`（`index/citations.json` 与 `manifest.counts` 的 `citations_total/by_status/by_array/segment_status` 与 `citations.json` 一致）；
    - `garden-aliases:valid`（62 条 / 50 园；`garden_id/garden_name` 匹配；`normalized = normCjk(alias)` 且 ≥ 2 字；不与正名/他园别名冲突；`kind` ∈ 三值；`verification=A`；`evidence` 为 `src/data/gardens*.ts:<行>` 且该行确实出现该别名）；
    - `garden-aliases:exclusions`（20 条规则全部命中、条件合法、`entryId` 可解析；重算 `exclusion_usage` 与 `crossrefs.json` 一致）；`landmark-exclusions:valid`（6 条景点误配规则全部命中并剔除，误配不再进入 `LANDMARK_KB_LINKS.original`）；
    - `index:gardens-literal`（用 `buildLiteralRecords`+`buildLiteralIndex` 重算字面提及，比对 `crossrefs.garden_mentions_literal` / `garden_literal_counts` / `counts` / `manifest.counts` 与 108 园 `kb_mentions.literal/alias/excluded` 全部一致，且编目字段 `count = paragraphs + sections` 不被字面改动）；
    - `manifest:phase3-outputs`（3 个新输入 `citations.json` / `garden-aliases.json` / `data/trad2simp.tsv` 与 2 个新输出 `index/citations.json` / `generated/citations.report.md` 已登记；`kb_version = KB_VERSION`（当前 `2.4.0-phase3`）、`schema_version = 2.0.0`）；
    - `export:in-sync`（`src/data/kb.generated.ts` 110,351 B 与 `src/data/kb.views.generated.ts` 76,420 B 均与重渲染逐字节一致）。
12. **M3 收尾（10，三期 M3）**：
    - `schema:single-doc`（`schema/kb-schema.md` 单一文档：1 个 H1、无重复标题、≥7 节，同时含 `KB 2.4.0-phase3` 与 `kb-schema 2.0.0`）；
    - `backlog:reconciliation`（`backlog-progress.json` 6 条 ↔ `corpus/backlog.books.jsonl` 的 status/coverage/ingested_works/ingested_note/collation_refs 一致；未列入的 35 条不得带入库字段）；
    - `backlog:status-summary`（状态分布 `{ingested: 6, backlog: 35}` 与 manifest / `kb-stats.md` 一致）；
    - `collation-snapshots:hash`（`sources/open/collation/` 5 页快照 sha256/revid 与 `index.json` 一致，slug 不与 wikisource 34 页重复）；
    - `collations:valid`（COL-001..003：`replaced_main_text=false`、`matched = identical_after_norm + differing`、快照 revid/sha256 与 index 一致、OR 为 `evaluated-not-adopted` 且 `collation_record` 互指）；
    - `image-sources:valid`（IMG-001..005 ↔ BK-033..037，字段齐备、`image_downloaded=false`、含未联网复核说明）；
    - `anatomy-map:valid`（6 层 / 4 构件 / 31 形制、126 锚点可解析且组内不重复、related note 含「相关/非专述/批评」、`ARCHITECTURE_TYPOLOGIES` 11 形制未映射项仅 `stone_boat`）；
    - `design-motifs:valid`（漏窗 10 / 铺地 7 与 compendium id 一一对应、49 锚点可解析、评语 2 条为《园冶》原文段）；
    - `poetic-quote-sources:valid`（扫描口径 437/386/381/0 一致、0 命中时 `entries` 为空、登记项须逐字命中）；
    - `manifest:m3-inputs`（6 个新输入 + 对校快照 5 页 + index 已登记，`kb_version = 2.4.0-phase3`）。

## 版权与隐私边界

- 《园冶》属公有领域，全文入库；白话释义、术语释义、图式描述为本库原创。
- **开放典籍层（二期）**：仅收录维基文库（中文）上的**公有领域古籍**（作者均为宋、明、清人，逝世远超保护期；34 页中 15 页页面分类直接标 `Category:PD-old`——《長物志》12 卷 + 《滄浪亭記》(蘇舜欽) + 《浮生六記》卷二/卷四——其余为作者/朝代/作品分类，其中《履園叢話》卷二十标 `Category:0%`（Textquality 0%，**work 级 verification: B**，不作已校勘底本）、《瓶史》《瓶花譜》未挂 PD-old（仅作者/朝代分类，PD 性依作者逝世年代判定并在 `sources.json` 注明）；《閑情偶寄》居室部 5 页无分类标签（总页 rev 1501662 为 `Category:PD-old`）、種植部 5 页为 `Category:植物`；分类逐页记录在 `index.json` 的 `categories` 字段）。维基文库转录文本以 CC BY-SA 4.0 授权、古籍原文本身属公有领域。每页记录 `revid / timestamp / api_sha1 / sha256 / url / oldid_url / categories / license`（`knowledge/sources/open/wikisource/index.json`），引用时建议注明「维基文库 revid/oldid」。原文照录不改字、不加标点；`{{SKchar}}` 生僻字按 Module:SKchar 映射，无法还原的 5 处構字式保留 `〓` 并在条目 `skchar_placeholders` 记录；维基文库脚注模板 `{{*|…}}` 转写为 `〔注：…〕`。
- **开放资源登记（`open-sources.json`，OR-*）**：四态 `ingested`（已入库）/ `queued`（许可明确、尚未抓取）/ `linked`（仅登记入口，许可未核实或受版权保护，**不抓取正文**）/ `evaluated-not-adopted`（已评估不采用）。`license_class` 九值中**只有 `public-domain / cc0 / cc-by-sa-4.0 / cc-by-sa` 允许进入 `ingested` 或 `queued`**；`unclear / copyrighted / gpl-3.0` 一律 `linked` 或 `evaluated-not-adopted`。网站、开源仓库只登记元数据与许可，不复制正文或代码。
- **《园道》受版权保护**：公开层只含（a）书目信息、（b）事实性目录、（c）逐节**原创**主题定位与公开资料要点（每条带 source）、（d）原创研读笔记。`yuandao.sections.jsonl` 中所有条目 `copyright_status = "original-summary-not-book-text"`，**不含原书正文或近似全文转述**。
- `knowledge/_private/` 被根 `.gitignore` 排除，仅保留一份 `README.md` 入库；构建工具的输入/输出清单不包含该目录，`kb:audit` 的 `privacy:*` 检查确保这一点。
- 2025 年中国城市出版社《精神家园——苏州古典园林》登记为 `verification: U`（待核），不作为依据引用。

## 模块映射（如何支撑项目深度迭代）

`modules.json` 为 6 个项目模块分别列出 `views`（视图文件）、`data_files`、`kb_inputs`（可引用的 KB 条目范围）与 `upgrade_hooks`（升级用法），并给出 `compendium.ts` 七个数组的符号名与行号（基线 `main@1a69284`，改 `src/` 前先 `grep` 复核）。二期为每个模块的 `kb_inputs` 追加了经典层映射（museum 7 / immersion 6 / anatomy 7 / workshop 7 / compendium 5 / dossier 4 项），并新增 `open_sources` 摘要段与四阶段 `integration_paths`（一期已完成 / 二期本轮 / 下一期建议 / 后续）。

| 模块代码 | 名称 | 主要 KB 输入（含二期经典层） |
| :--- | :--- | :--- |
| `museum` | 博物总览与百园全录 | YYC-03/13、YD-01/02/08/09、CNG、gardens.jsonl；《長物志》十二卷（CWZ）、洛陽/吳興園記（GR-lymyj / GR-wxylj 作比较参照） |
| `immersion` | 三维园林沉浸与机位导览 | YY-03/13、YD-08/09、SEASONAL_BOTANY；《閑情偶寄》居室部（XQOJ-JS）、種植部（XQOJ-ZZ） |
| `anatomy` | 六层建筑拆解 | YY-05..12、YYF-*、YD-04/05/07；《長物志》室廬/水石/几榻/器具（CWZ）、《閑情偶寄》居室部、《雲林石譜》（YLSP）赏石 |
| `workshop` | DIY 造园工坊 | YY-01/02/05/08/10、YD-03/06、PAVING/LATTICE；《長物志》花木/水石/位置、《閑情偶寄》居室/種植 |
| `compendium` | 《园冶》营造百科图谱 | 全部 YY/YYG/YYF/YD 与 7 个数组；《長物志》器物/花木、《雲林石譜》石种、《滄浪亭記》等園記 |
| `dossier` | 对照图志与景点核验 | YD-09 景点个案、UNESCO 九园、gardens.jsonl；蘇舜欽/歸有光《滄浪亭記》（GR-cltsq / GR-cltgy）、《梅花墅記》（GR-mhs）、Wikidata 九园实体 |

查询：`node knowledge/kb/tools/kb.mjs module museum`（或 `module all`）。

## 维护工作流

1. 改一期数据源：`knowledge/sources/yuanye/*.md` / `yuandao/sections.json` / `general/entries.json` / `reading-list.md` 或 `src/data/gardens*.ts`；
2. 改开放层：先 `fetch-open.mjs`（需要新快照时；`--force` 会重抓全部）→ 必要时调整 `parse-open.mjs` 解析规则 → `parse-open.mjs` 重生成 `classics.json`；增删开放资源改 `knowledge/kb/open-sources.json`（字段见 schema 3.11）；
3. 改引文核验 / 别名：编辑 `knowledge/kb/citations.json`（每条 `quote` 必须与 `src/data/compendium.ts` 对应字段逐字一致；分段规则见 schema 5.x）或 `knowledge/kb/garden-aliases.json`（别名须带 `evidence` 行号；误配排除规则须命中 ≥ 1 处，否则 build warning / audit FAIL）；
4. `npm run kb:build` → 看输出计数与 `warnings` 是否为 0；
5. `npm run kb:export` → 重生成 `src/data/kb.generated.ts` 与 `src/data/kb.views.generated.ts`（若改了 `src/data/compendium.ts` 文案、KB 索引、`anatomy-map.json`、`design-motifs.json` 或 `poetic-quote-sources.json`，必须重跑）；
6. `npm run kb:audit` → 必须 PASS（86/86），`npm run kb:export -- --check` 应 exit 0；
7. 需要时更新 `kb/sources.json`、`kb/ontology.json`、`kb/modules.json`、`kb/open-sources.json`（新增来源先登记再引用，否则 `refs:*` / `open:*` 报错）；
8. 不手改 `corpus/`、`index/`、`generated/`、`manifest.json`、`src/data/kb.generated.ts`、`src/data/kb.views.generated.ts`、`kb/collations.json`；也不手改 `knowledge/sources/open/classics.json`（由 `parse-open.mjs` 生成）与 `knowledge/sources/open/collation/`（由 `fetch-open.mjs --only=collation` 抓取）；
9. 不提交/部署 `knowledge/_private/` 下任何非 README 文件。

## 已知限制（截至三期 M3，2026-12-25）

一期遗留：

- **《园道》全文未收录**：52 条中 19 条为公开资料支撑、31 条仅目录定位、2 条版次注记；所有条目均未核原书正文。若需逐节实证补全，须合法获取正版电子版/纸书并人工核对。
- **2025 新版关系待核**（ISBN 前缀存在两种转写，是否同一著作新版未确认）。
- **CNG 中 7 条为 `framework`**（CNG-001/002/007/008/011/012/015）：通行框架或编者归纳，未逐条锚定专著原典。
- **园名匹配**：`crossrefs:garden-unmatched-info` 仍列出 6 个未匹配 token（如「天平山庄」「扬州个园」为复合称法或不在 108 园注册表中的园林），仅作信息提示，不影响引用有效性。
- **前端构建**：一期时工作树未安装 `node_modules`；三期 M1 已在 `SuzhouGardens_kb` 工作树安装（`npm ci`）并跑通 `typecheck` / `build` / `audit:fidelity`（主树 `SuzhouGardens` r16 未触碰）。
- ~~`knowledge/sources/yuanye/figures/LICENSES.md` 含旧机器路径 `/Users/paulrock/...`~~ —— M3（2026-12-25）已改为仓库相对路径（`M3-7`）。

二期新增：

- **《長物志》底本与生僻字**：四庫全書本、繁體無標點，照錄不改字；`{{SKchar}}` 85 处中 69 处还原本字、11 处取描述字异体字、**5 处構字式「⿰土厈」（码 2785）无法显示，保留 `〓` 占位**（CWZ-02-016 / CWZ-02-028 / CWZ-03-001 ×2 / CWZ-07-047，记于 `skchar_placeholders`）。Module:SKchar 将 2025/2026/2029 映射为 `⿰/⿱/⿴`（如「玻璃管」渲染为「玻⿰管」），照录。维基文库页面带「请根据四库全书扫描版校对」提示、未标校对等级，本库未对扫描版校字。
- **《閑情偶寄》非全书、底本不一**：仅居室部 5 篇（40 条）+ 種植部 5 篇（70 条）共 10 篇 110 条，原书另有詞曲、演習、聲容、器玩、飲饌、頤養等部未入库。居室部为简体现代标点本、種植部为繁体标点本（两部底本不同），引用时须注明。居室部 5 页本身无分类标签（总页《閑情偶寄》rev 1501662 为 `Category:PD-old`），種植部 5 页分类为 `Category:植物`。
- **许可判定口径**：34 页中 15 页页面分类直接标 `Category:PD-old`（《長物志》12 卷 + 《滄浪亭記》(蘇舜欽) + 《浮生六記》卷二/卷四 2 页）；其余为作者/朝代/作品分类（如 `Category:宋朝`、`Category:明朝`、`Category:李格非`、`Category:古文觀止`、`Category:鍾惺集`、`Category:50%`、`Category:0%`、`Category:園林`、`Category:清朝` 等）。判定原文属公有领域的依据是作者年代（宋、明、清，逝世远超保护期）+ 页面分类，并非每页都有 PD-old 模板；逐页分类见 `sources/open/wikisource/index.json`。
- **《雲林石譜》校对质量**：维基文库页面标 `Textquality 50%`（`quality_flag: "Textquality 50%"`），录文可能有讹字；未与四库本对校（四库本卷上中下见 OR-003，仅 `queued`）。石种 116 节与鲍廷博跋「其書彙載石品一百十六」相合。
- **《洛陽名園記》用《說郛》本**（1927 年涵芬樓本，序取自独立页面《洛陽名園記序》rev 2526580）；四库本（OR-004）需展开 `{{transclude pages}}`，本轮未抓。
- **同名两篇《滄浪亭記》分列**：蘇舜欽（GR-cltsq，4 条）与歸有光（GR-cltgy，2 条）为不同作品；《震川先生集》卷十五本（OR-005，文字略异）未入库。歸有光本原文人名地名 `<u>` 底线标记已去标记保留文字。
- **开放资源仅登记不抓取**：19 项中 11 项 `linked`（ctext.org、书格、识典古籍、国图、苏州市园林局、UNESCO、中国非遗网、苏州非遗网、Commons Category、维基百科、GitHub MIT 仓库），许可未核实或受版权保护，**均未抓取正文/代码**；3 项 `queued` 未抓；3 项 `evaluated-not-adopted`（營造法式四库本残缺、Kanripo-data GPL-3.0、kanripo 组织无 LICENSE）。
- **条目均未人工对校扫描版**：开放典籍 715 条为维基文库转录文本的自动解析结果（0 warnings），未经人工逐字对校原刊/四库扫描。
- **检索分词**：`tokenize()` 覆盖基本区与扩展区单字/双字 bigram，但扩展区（CJK Ext-B 等）生僻字未纳入倒排（`countCjk` 计数已覆盖），这类字不可检索。
- **《梅花墅記》文末维基文库编者注**（「沈刻《隱秀軒集·文辰集·記二》止此」）移至 `work.notes`，不计入正文单元。

三期 M1 新增（2026-12-22）：

- **47 条引文只有 1 条全逐字（verbatim）**：1 verbatim / 9 partial / 1 adapted / 34 editorial / 2 unresolved（分段：verbatim 12 / adapted 6 / editorial 44 / unresolved 2）。`editorial` 不等于伪造，而是「当前 12 部语料无法逐字回链」——含编者释义/归纳/泛称署名，也含库外作品（林逋、苏轼、文徵明、宋之问、周敦颐、李商隐、常建、石涛、张南垣、《桃花源记》等，均未入库）。逐条说明见 `generated/citations.report.md`。
- **2 条 unresolved（署《长物志》而查无其文）**：CIT-028（芭蕉，原署名「《长物志》亦赞其『最宜粉墙阴角，蕉石相映』」）与 CIT-035（腊梅，原署名「《长物志》称腊梅『色如蜜蜡、香最清烈，冬日园斋不可无』」）——四库本《長物志》CWZ 全 277 条检得 0 命中（意近见 CWZ-02-000 / CWZ-02-008 / CWZ-02-032 但措辞不同）。**只做了登记与 UI 标注，未改 `src/data/compendium.ts` 文案**；改文案待用户决定。
- **《长物志》改写条的真实出处**：CIT-003（书斋）实为《長物志》卷一「山齋」CWZ-01-007 的改写（adapted，两段 LCS 10 / 9 字）——三期报告 §5.2 初筛「《长物志·室庐》未检出」有误，已在报告中勘误。
- **字面提及 ≠ 覆盖提升**：`garden_mentions_literal` 只扫描当前 12 部语料（1459 条记录：YY 原文/白话、YYF、YYG、YD、CNG、典籍 715 条），108 园中 19 园有正名/别名命中（正名 574 / 别名 9 / 误配排除 34）；《园冶》篇首实例对照（YYC）与 `poetry` 等未扫描。**不得**把 `kb_mentions.literal` 当作「KB 已覆盖该园」宣传。
- **高义园别名「天平山庄」仍 0 命中**：`garden-aliases.json` 收录了该历史名（档案 alias），当前语料中只出现在 `YYC-03` / `YYC-13` 篇首实例（不在字面扫描记录内）。M2 新增《浮生六記》卷四写「天平支硎」「高義園」而未出现「天平山庄」四字，故别名仍 0 命中；正名「高义园」在 FSLJ-04-011 / FSLJ-04-029 命中 2 处。
- **繁简归一 ≠ UI 转写**：`data/trad2simp.tsv`（OpenCC TSCharacters 首候选，3221 条，Apache-2.0）只用于匹配归一化（`normCjk`）；`CitationQuote` 的 KB 原文轨展示 `KB_QUOTE_TEXT` 库内原样（YY/CWZ 繁体、XQOJ 简体），不做自动繁转简。
- **`kb.generated.ts` 体积**：110,351 B（107.8 KB，在 120 KB 预算内）；`GARDEN_KB_LINKS` 22 园（有编目或字面命中的园）、`LANDMARK_KB_LINKS` 87 个景点（按景点名+别名归一后 ≥2 字字面命中）、`COMPENDIUM_CITATIONS` 47 条、`KB_QUOTE_TEXT` 27 条（含园名/景点原典原文）。
- **compendium 文案未改**：F1 只做展示层双轨（状态徽标 / 分段原文轨 / 编号徽标 / 编者语中性样式 / unresolved 警示 / 核验说明折叠）；`src/data/compendium.ts` 与 `src/types/compendium.ts` 未改。

三期 M2 新增（2026-12-23）：

- **新入库 4 部 138 条均未校勘**：《履園叢話》卷二十（LYCH 57 条，维基文库 `Textquality 0%` → work 与条目 `verification: B`）、《浮生六記》卷二/卷四（FSLJ 59 条，按原页空行分段、无小标题）、《瓶史》（PS 13 条）、《瓶花譜》（PH 9 条）。四部均照录不改字；履園叢話與瓶史/瓶花譜存在疑似錄入訛字，引用须注明「未校勘」。
- **拟题/析题 4 处（heading_source: editor）**：《瓶史》小序、《瓶花譜》小引原页无标题，本库拟题；《瓶花譜》维基文库本漏「品花」節标题（「品花」二字黏在品瓶节末句「…插供亦得。品花」末尾），本库析出为「品花」節（正文止于「…插供亦得。」），品花 9 品 `*` 列表去标记逐行成段。
- **`-{云}-` 丢字 bug 修复**：早期 `toPlain()` 用 `/ -\{[^{}|]+\}- /g` 整段删除单字转换标记，导致《雲林石譜》12 处、《梅花墅記》1 处「云」字丢失（《洛陽名園記》2 处标记位于 header 行不计）；2026-12-23 改为保留文字，回补 13 个汉字（73857 → 73870，另加新源 29576 = 103446）。未影响已登记 47 条引文（无引用受影响的条目）。
- **同名异园/误配排除 20 条园名 + 6 条景点**：M2 新增园名规则 7 条（五峰园←LYCH-054「二十五峰園」嘉善；南园←FSLJ-02-017「蘇城南園」、FSLJ-04-029「南園老人」、LYCH-053 嘉興王店南園；渔庄←LYCH-042「三泖漁莊」青浦；耦园别名涉园←LYCH-039「日涉園」上海；西园←LYCH-029「西園曲水」揚州）；新增景点规则 3 条（拙政园小飞虹←LYCH-007 狮子林诸胜；沧浪亭看山楼←LYCH-023 扬州小玲珑山馆；狮子林湖心亭←FSLJ-04-003 西湖）。
- **边界案例（未排除）**：燕园（常熟）命中的是其别名「燕谷园」——原文「名曰燕谷。園甚小」（LYCH-021）经 `normCjk` 去标点后跨句拼出「燕谷園」；归属对象正确（燕谷即常熟燕园），但属标点归一后的跨句匹配，已在报告记录。LYCH-032（仪征朴园）「較吳閶之獅子林尤有過之」为比较式提及，按字面保留给狮子林。
- **新源带来的原典述及园**：19 园有字面命中（M1 为 15 园）；新增 塔影园（LYCH-035）、燕园（LYCH-021，别名）、高义园（FSLJ-04-011/029）等；拙政园 +3 条（LYCH-007/008/009）、狮子林 +3 条（FSLJ-04-032、LYCH-007/032）、留园 别名寒碧山莊 1 条（LYCH-017）、网师园 1 条（LYCH-013）、耦园 别名涉园/小郁林 2 条（LYCH-014）、南园 1 条（LYCH-043）。
- **导出层**：`kb.generated.ts` 110,351 B（107.8 KB）；`GARDEN_KB_LINKS` 22 园、`LANDMARK_KB_LINKS` 87 个景点（其中 original 命中 6 个：沧浪亭·沧浪亭 GR-cltgy-001；狮子林·指柏轩/太湖石假山群/卧云室/问梅阁/立雪堂 LYCH-007）、`entryTitles` 413、`KB_QUOTE_TEXT` 27 条。

三期 M3 新增（2026-12-25）：

- **`kb-schema.md` 重复副本损坏已修**：M2 提交 9507684 的 `schema/kb-schema.md` 为 77,502 B、H1 出现 12 次、`## 1. 命名空间` 出现 12 次（H1 被粘进表格行），内容重复 12 遍；已恢复为单一文档（1 个 H1、7 节；补入 M3 字段说明后 48,530 B），去重完整、未新增未证实内容，并新增 `schema:single-doc` 审计守卫。损坏版证据留存于本轮 verifier 证据目录。
- **OR-003/004/005 只对校不替换主本**：`fetch-open.mjs --only=collation` 抓取维基文库四库本/别本 5 页快照（`yunlinshipu` 卷上/中/下 rev 626783/626787/626791、`luoyang-mingyuanji` 四库本 rev 14234065、`zhenchuan-15` 卷十五 rev 1524111），`collate-open.mjs` 生成 COL-001/002/003：COL-001 对齐 115/118（exact 85 / contain 3 / content 27，归一后仅 1 条全同，平均 Dice 0.804）、COL-002 对齐 23/23（均异，平均 Dice 0.908）、COL-003 对齐 1 组 298 vs 303 字（Dice 0.965，6 处差异块）。三者 `replaced_main_text: false`，OR 状态转 `evaluated-not-adopted` 并挂 `collation_record`。对校为启发式文本比对（`normCjk` 后 LCS / bigram Dice），不是人工校勘定本；`content` 对齐（COL-001 27 条）为启发式，须复核后方可用于引文校改。
- **二批源评估 9 部均不入库**：见 `source-evaluations.md`（元数据为 2026-12-25 维基文库 API 复核，仅元数据未逐页抓正文）。M4 候选排序：① 陶庵夢憶 6/6 ② 遵生八牋选卷七/八/十四–十六 4/6 ③ 吳門表隱试点 4/6 ④ 吳郡志精选卷、廣羣芳譜选卷 4/6 ⑤ 武林舊事/揚州畫舫錄/東京夢華錄/帝京景物略 主题 0 不入库。
- **古画登记未联网复核、未下载图像**：`image-sources.json` 5 条（BK-033..037）元数据转录自 `reading-list.md`（2026-12-22 核验记录），馆藏号/链接/数字复用条款本轮未重新打开馆方页面核对，`image_downloaded` 均 `false`。
- **M3-2 机位引文 0 命中**：当前代码重算 108 园蓝图共 437 机位 / 386 条 `poeticQuote`（唯一 381 条）；`normCjk` 逐字子串命中 0 条，5 字滑窗最长公共子串亦 0 命中。`poetic-quote-sources.json` 的 `entries: []`，F3b 仅落代码钩子，前端无可见变化。（2026-12-22 调研报告的 329/307 口径已过时，不引用。）
- **`anatomy-map.json` / `design-motifs.json` 锚点口径**：`related` 锚点为「相关非专述」，UI 必须标「相关」并展示 note（含原文批评，如漏窗万字纹《园冶·栏杆》「一概屏去」、铺地鹤鹿《园冶·铺地》「犹类狗者可笑」）；`stone_boat`（石舫）无原典锚点未映射，前端不显示锚点区。图式 YYF 条目为编者编目（`KB_VIEW_TEXTS` 取 `description`），UI 标注「图式编目（编者）」，非原典文字。
- **`kb.views.generated.ts` 体积**：76,420 B（74.6 KB）；`KB_VIEW_ENTRY_TITLES` / `KB_VIEW_TEXTS` 各 99 条、`ANATOMY_KB_MAP` 6 层/4 构件/31 形制（126 锚点）、`MOTIF_KB_MAP` 10 漏窗/7 铺地（49 锚点）、`STUDIO_QUOTES` 2 条、`POETIC_QUOTE_SOURCES` 0 条。两份导出合计 186,771 B。
