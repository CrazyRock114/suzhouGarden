# 开放典籍层（knowledge/sources/open/）

本目录是知识库二期的 **L0 开放来源层**：保存从开放来源抓取的**公有领域古籍原始快照**及其解析数据，供 `knowledge/kb/tools/parse-open.mjs` 与 `build.mjs` 离线编译为语料（`corpus/classics.works.jsonl`、`corpus/classics.entries.jsonl`、`corpus/open.resources.jsonl`）。

- 抓取日期：**2026-12-22**；来源：**维基文库（中文） zh.wikisource.org**、**Wikidata**。
- 规模：维基文库 **29 页 → 8 部作品 / 577 条 / 纯汉字 73857 / 含标点字元 82914**；Wikidata **9 个园林实体**。
- 唯一联网脚本：`knowledge/kb/tools/fetch-open.mjs`；解析脚本：`knowledge/kb/tools/parse-open.mjs`（离线、确定性）；`build.mjs` / `audit.mjs` / `kb.mjs` 均不联网。

## 一、目录布局

```text
knowledge/sources/open/
├── README.md                # 本文件
├── classics.json            # 解析结果（parse-open.mjs 生成；build.mjs 读取）：8 部作品 + 577 条 + 来源页投影
├── wikidata-gardens.json    # Wikidata 九园实体（9 项）
└── wikisource/
    ├── index.json           # 29 页抓取索引（逐页 revid/timestamp/api_sha1/sha256/url/oldid_url/categories/license/work/volume/size/file）
    ├── skchar-map.json      # Module:SKchar（rev 14097288）码表：本地页面实际用到的 41 码（code → char/desc/occurrences/pages）
    └── <slug>.wikitext      # 29 个原始维基文本快照（抓取时的页面原文）
```

`<slug>` 命名：`changwuzhi-01..12`、`xianqingouji-js-01..05`（居室部）、`xianqingouji-zz-01..05`（種植部）、`yunlinshipu`、`luoyang-mingyuanji`、`luoyang-mingyuanji-xu`、`wuxing-yuanlinji`、`canglangting-su`、`canglangting-gui`、`meihuasuo`。

`index.json` 页字段：

| 字段 | 说明 |
| :--- | :--- |
| `slug` / `title` / `requested_title` | 本地 slug / 规范化后页面标题 / 请求时的标题 |
| `work` / `volume` | 所属 work id / 卷次或部次（数字或字符串） |
| `revid` / `timestamp` / `pageid` | MediaWiki 修订号、时间戳、页面 ID |
| `api_sha1` / `sha256` / `size` | API 返回的 sha1、本地快照字节 sha256、字节数 |
| `url` / `oldid_url` / `file` | 页面 URL / 固定修订 oldid URL / 本地相对路径 |
| `categories` / `license` | 页面分类列表 / 许可标注（`PD-old` 等） |

## 二、已入库作品（8 部 / 577 条）

| work id | 命名空间 | 书名 | 作者 | 底本（维基文库页面） | 来源页 | 条目 | 纯汉字 | 含标点 | 说明 |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| `changwuzhi` | CWZ | 《長物志》 | 明·文震亨 | 欽定四庫全書本 卷01–12（繁體無標點） | 12 | 277 | 26508 | 26532 | 12 卷：室廬 18 / 花木 43 / 水石 19 / 禽魚 11 / 書畵 25 / 几榻 21 / 器具 59 / 位置 12 / 衣飾 11 / 舟車 5 / 蔬果 28 / 香茗 25（含各卷小引 1 条）；SKchar 85 处（本字 69 / 描述字代 11 / 占位 5） |
| `xianqingouji` | XQOJ | 《閑情偶寄》 | 清·李漁 | 居室部 5 篇（简体现代标点本）+ 種植部 5 篇（繁體標點本） | 10 | 110 | 27760 | 32986 | 仅居室部/種植部共 10 篇，非全书；JS 40 条 + ZZ 70 条；两部底本繁简不一 |
| `yunlinshipu` | YLSP | 《雲林石譜》 | 宋·杜綰（序孔傳、跋鮑廷博） | 維基文庫本（頁面標 `Textquality 50%`） | 1 | 118 | 11852 | 14098 | 序 1 + 卷上 45 + 卷中 30 + 卷下 41 + 跋 1；石种 116 与鲍廷博跋「其書彙載石品一百十六」相合 |
| `luoyang-mingyuanji` | GR | 《洛陽名園記》 | 宋·李格非 | 維基文庫本（1927 涵芬樓《說郛》本，附張琰序、邵博記、陳瑗跋） | 2 | 23 | 3980 | 4798 | 序 1 + 19 園 + 論曰 1 + 邵博記 + 陳瑗跋；序取自獨立頁《洛陽名園記序》 |
| `wuxing-yuanlinji` | GR | 《吳興園林記》 | 宋·周密 | 維基文庫本（《說郛》本） | 1 | 36 | 1927 | 2301 | 總述 1 + 分園 35（含同名「程氏園」二處，按原文順序分列） |
| `canglangting-su` | GR | 《滄浪亭記》 | 宋·蘇舜欽 | 維基文庫本（header from=全宋文） | 1 | 4 | 394 | 473 | 与归有光同名《滄浪亭記》为两篇不同作品 |
| `canglangting-gui` | GR | 《滄浪亭記》 | 明·歸有光 | 維基文庫本（header from=古文觀止 / 震川先生集卷十五） | 1 | 2 | 298 | 359 | 原文人名地名 `<u>` 标记已去，保留文字 |
| `meihuasuo` | GR | 《梅花墅記》 | 明·鍾惺 | 維基文庫本（header from=鍾惺集） | 1 | 7 | 1138 | 1367 | 正文 7 段；文末编者注「沈刻《隱秀軒集·文辰集·記二》止此」移至 `work.notes` |

合计：**29 页 / 8 部 / 577 条 / 纯汉字 73857 / 含标点字元 82914**（`manifest.counts` 与 `kb:audit` 的 `counts:classics`、`content:classics-counts` 逐项校验）。

Wikidata：`wikidata-gardens.json` 含 **9 个实体**（拙政園 Q1076650、留園 Q6553852、網師園 Q1193715、環秀山莊 Q6925405、滄浪亭 Q5600169、獅子林 Q6555424、藝圃 Q5522381、耦園 Q3372384、退思園 Q2459376），字段：`qid`、`label_zh` / `label_en`、`description_zh` / `description_en`、`sitelinks`（zhwiki/enwiki）、`coordinates`（lat/lon）、`instance_of`、`heritage_designation`、`expected_garden`、`url`。`kb:audit` 的 `open:wikidata-gardens` 校验九园 `label_zh` 与 108 园注册表一致。

## 三、抓取（`fetch-open.mjs`，唯一联网）

```bash
node knowledge/kb/tools/fetch-open.mjs                    # 全部：wikisource → skchar → wikidata（已有快照自动跳过）
node knowledge/kb/tools/fetch-open.mjs --only=wikisource  # 仅维基文库 29 页
node knowledge/kb/tools/fetch-open.mjs --only=skchar      # 仅 Module:SKchar 码表
node knowledge/kb/tools/fetch-open.mjs --only=wikidata    # 仅 Wikidata 九园
node knowledge/kb/tools/fetch-open.mjs --force            # 忽略已有文件，强制重抓
```

- `WIKISOURCE_PAGES`（脚本内导出常量）登记 29 页的 `{ slug, work, volume/part/order, title }`；新增页面在此追加。
- 维基文库批量查询：`action=query&titles=...&prop=revisions|categories|info&rvprop=content|ids|timestamp|sha1|size&rvslots=main&cllimit=max&inprop=url&redirects=1&formatversion=2&format=json`，每批 **≤6 页**，批次间隔 **≥6.5s**。
- 限流处理：匿名调用维基文库 API 短间隔会返回纯文本 `You are making too many requests to the API.`（非 JSON）→ 指数退避（8s 起，上限 60s，5 次）。UA：`SuzhouGardensKB/2.0 (research; local)`。
- 每页写出 `<slug>.wikitext`，并计算本地 `sha256`；`index.json` 记录 `revid/timestamp/api_sha1/sha256/url/oldid_url/categories/license` 等。
- `Module:SKchar`：从源码抽取 `{{SKchar|code}}` 相关映射，仅保留本地页面实际用到的 41 码（`skchar-map.json`：`revid: 14097288`、`timestamp`、`license: CC BY-SA 4.0`、`chars: { code: { char, desc, occurrences, pages } }`）。
- Wikidata：`action=wbgetentities&ids=Q1076650|…&props=labels|descriptions|sitelinks|claims&languages=zh|zh-hans|zh-hant|en&sitefilter=zhwiki|enwiki`；退思園 QID 由 `wbsearchentities`（zh）查得 Q2459376。
- 已知页面缺失/消歧陷阱（已处理，复抓时留意）：
  - `滄浪亭記` 为消歧义页；蘇舜欽本与歸有光本须用 `滄浪亭記 (蘇舜欽)` / `滄浪亭記 (歸有光)` 两个标题。
  - 《洛陽名園記》正文与序分属 `洛陽名園記`、`洛陽名園記序` 两页。
  - 早前探测记录：裸标题 `園冶`、`長物志` 返回 MISSING（《長物志》实际以 `長物志 (四庫全書本)/卷NN` 存在，已入库）；`浮生六記/卷二 閒情記趣` 返回 MISSING（总页《浮生六記》仅 924B，目录/消歧页）。这些均不在本清单内；最终清单以 `WIKISOURCE_PAGES` 29 页为准。

## 四、解析（`parse-open.mjs`，离线确定性）

```bash
node knowledge/kb/tools/parse-open.mjs           # 读 wikisource/*.wikitext + index.json + skchar-map.json → 写 classics.json
node knowledge/kb/tools/parse-open.mjs --quiet   # 静默
```

清洗规则（`toPlain()`，摘要）：

- 去 `<!-- 注释 -->`；整行去掉 `{{Header}}` / `{{SKQS header}}` / `{{SKQS footer}}` / `{{footer}}` / `{{PD-old}}` / 作品模板 / `{{Textquality|…}}` / `{{align|…}}` / `see also` / `{{:…}}` 等模板与魔术字（`__NOTOC__` 等）；去 `<u>` 等 HTML 标签。
- `{{SK anchor|X}}`：行级标题（門類名/植物名等），作为条目切分依据并去掉标记。
- `{{SKchar|N}}`：按 `skchar-map.json` 映射——有「本字」直接用本字（resolved）；无本字时从描述字（`desc`）提取可显示的异体字（`--` 后异体字 / 「」引号内字 / 括号前本字 / 本身单字）（substituted）；構字式（如 `⿰土厈`，码 2785）无法显示，保留 `〓` 占位（placeholder）并记入条目 `skchar_placeholders`；可还原的记入 `skchar_variants`。
- `{{*|X}}` → `〔注：X〕`（维基文库脚注模板转写）；`{{!|X|desc}}` → `X`；`{{YL|X}}` → `X`；`-{云}-` → `云`。
- `[[链接|显示名]]` / `[[链接]]` → 显示名；去分类链接。
- 原文**不改字、不加标点**；标题行（`==` / `===`）与 `{{SK anchor}}` 用于切分条目。

`classics.json` 结构（`schema_version: 2.0.0`，`generated_by: knowledge/kb/tools/parse-open.mjs`）：

```jsonc
{
  "schema_version": "2.0.0",
  "generated_by": "knowledge/kb/tools/parse-open.mjs",
  "fetched": "2026-12-22",
  "note": "开放典籍层：公有领域古籍全文（维基文库快照解析）。…",
  "skchar_map": "knowledge/sources/open/wikisource/skchar-map.json",
  "source_index": "knowledge/sources/open/wikisource/index.json",
  "work_count": 8, "entry_count": 577, "hanzi_count": 73857, "char_count": 82914,
  "works": [ { "id", "work", "namespace", "title", "author", "author_name", "times", "genre",
               "edition", "description", "scope_note", "quality_note", "quality_flag",
               "divisions": [...], "entry_count", "hanzi_count", "char_count",
               "pages": [...], "skchar": {...}|null, "notes": [...],
               "license", "copyright", "verification", "source_ids": ["ws-…"],
               "entries": [ { "id", "seq", "kind", "heading", "heading_source",
                              "division", "division_no", "division_topic", "chapter", "part",
                              "paragraphs": [...], "hanzi_count", "char_count",
                              "attribution"?, "skchar_variants"?, "skchar_placeholders"?,
                              "source_slug", "verification", "copyright" } ] } ]
}
```

`kind` 取值：`volume-preface`（CWZ 卷首小引 12）、`preface`（序 12）、`section`（正文 548）、`intro`（總述 1）、`conclusion`（論曰 1）、`postscript`（跋/後記 3）。`heading_source`：`source`（原文标题）或 `editor`（编者补，如「卷首小引」）。

构建侧：`build.mjs` 只读 `classics.json` 与 `kb/open-sources.json`（不读 wikitext 快照），产出 `corpus/classics.works.jsonl`（8）、`corpus/classics.entries.jsonl`（577）、`corpus/open.resources.jsonl`（19）、`generated/classics.catalog.md`、`generated/open-registry.md`，并把 29 个快照 + index + skchar-map + classics.json + wikidata-gardens.json 记入 `manifest.inputs`（sha256 溯源）。`audit.mjs` 校验：条目 ID 模式/连续/唯一、正文非空、字数合计、`source_slug` 与 index 对应、`pages[].revid/sha256` 与 index 一致、29 快照 sha256 与 index 一致、8 部均 `public-domain` 且记录许可。

## 五、许可与版权规则

- 古籍原文属**公有领域**（作者均为宋、明、清初人，逝世远超保护期）；维基文库文本页面的转录部分以 **CC BY-SA 4.0** 授权。本目录保留转录快照与逐页 `revid` / `oldid_url`，引用原文时建议注明「维基文库（中文）《书名》revid/oldid」。
- **逐页分类事实（不是每页都标 PD-old）**：`wikisource/index.json` 的 `categories` 记录各页真实分类——**13 页直接标 `Category:PD-old`**（《長物志》12 卷 + 《滄浪亭記》(蘇舜欽)）；其余为作者/朝代/作品分类（如 `Category:宋朝`、`Category:明朝`、`Category:李格非`、`Category:古文觀止`、`Category:鍾惺集`、`Category:50%` 等）；**《閑情偶寄》居室部 5 页无任何分类标签**（总页《閑情偶寄》rev 1501662 为 `Category:PD-old`），種植部 5 页为 `Category:植物`。新增页面须先核作者年代与页面分类/无版权保留声明，再入 `WIKISOURCE_PAGES`；无法确认的不入库。
- 开放资源登记（`knowledge/kb/open-sources.json`）`license_class` 九值中只有 `public-domain / cc0 / cc-by-sa-4.0 / cc-by-sa` 允许 `ingested` 或 `queued`；网站与仓库只登记元数据与许可，不复制正文/代码（`audit.mjs` 的 `copyright:open-registry-no-unclear-ingest` 强制）。

## 六、已知限制与约定

1. **均未人工对校扫描版**：577 条为维基文库转录文本的自动解析结果（parse 0 warnings），未逐字对校原刊/四库扫描。
2. **《長物志》生僻字**：`{{SKchar}}` 85 处中 69 处还原本字、11 处取描述字异体字、**5 处「⿰土厈」（码 2785）无法显示保留 `〓`**（CWZ-02-016、CWZ-02-028、CWZ-03-001 ×2、CWZ-07-047，见条目 `skchar_placeholders`）。Module:SKchar 将 2025/2026/2029 映射为 `⿰/⿱/⿴`（如「玻璃管」渲染为「玻⿰管」），照录未改。维基文库页面带「请根据四库全书扫描版校对」提示、未标校对等级。
3. **《長物志》卷六条数**：卷六末尾另有页脚空锚点 `{{SK anchor|長物志卷六}}`（后接四库分类行），不计入正文，故卷六 21 条（小引 1 + 门类 20）。
4. **《閑情偶寄》**：仅居室部 5 篇 + 種植部 5 篇共 10 篇，非全书；居室部（js-01..05）为简体现代标点本、種植部（zz-01..05）为繁體標點本，两部底本不同；居室部 5 页本身无分类标签（总页《閑情偶寄》rev 1501662 为 `Category:PD-old`）。
5. **《雲林石譜》**：页面标 `Textquality 50%`（`quality_flag: "Textquality 50%"`），录文可能有讹字；未与四库本对校（四库本卷上/中/下 rev 626783/626787/626791，见 `kb/open-sources.json` OR-003 `queued`）。
6. **《洛陽名園記》**：用《說郛》本（1927 涵芬樓本）而非四库本；四库本 OR-004 需展开 `{{transclude pages}}`，本轮未抓。
7. **《滄浪亭記》两篇**：蘇舜欽（GR-cltsq）与歸有光（GR-cltgy）分列；《震川先生集》卷十五本（OR-005，首句「治南園於子城之西南」与《古文觀止》本「治園於子城之西南」略异）未入库。
8. **《梅花墅記》**：文末维基文库编者注已移至 `work.notes`，不计正文。
9. **检索**：`tokenize()` 未覆盖 CJK 扩展区生僻字（不可检索；`countCjk` 已覆盖）。

## 七、复验

```bash
# 1) 校验快照与索引（离线）
npm run kb:audit      # refs:wikisource-snapshots / refs:classics-sources-pages / counts:classics / coverage:classics 等 63 项 PASS

# 2) 重生成 classics.json（离线确定性；应与现有文件逐字节一致）
node knowledge/kb/tools/parse-open.mjs --quiet

# 3) 重建并确认 warnings 0、manifest 稳定
npm run kb:build
npm run kb:audit
```
