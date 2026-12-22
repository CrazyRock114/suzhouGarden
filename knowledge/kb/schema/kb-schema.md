# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
| `WORK` | `^[a-z]+(-[a-z]+)*# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
 | `classic.work` | 开放典籍作品（以 work id 直接标识，检索文档 id = work id，不带前缀）：`changwuzhi`、`xianqingouji`、`yunlinshipu`、`luoyang-mingyuanji`、`wuxing-yuanlinji`、`canglangting-su`、`canglangting-gui`、`meihuasuo`、`lvyuan-conghua`、`fusheng-liuji`、`pingshi`、`pinghuapu` | `public-domain` | 8 |
| `CWZ` | `^CWZ-\d{2}-\d{3}$` | `classic.entry` | 《長物志》四庫全書本：`CWZ-<卷 01–12>-<000 卷首小引 / 001.. 门类>`（`{{SK anchor}}` 行级标题） | `public-domain` | 277 |
| `XQOJ` | `^XQOJ-(JS\|ZZ)-\d{2}-\d{3}$` | `classic.entry` | 《閑情偶寄》：`XQOJ-<JS 居室部 \| ZZ 種植部>-<篇 01–05>-<条 001..>`；居室部按 `○` 小题、種植部按 `=== 植物名 ===` 分条 | `public-domain` | 110 |
| `YLSP` | `^YLSP-\d{2}-\d{3}$` | `classic.entry` | 《雲林石譜》：`YLSP-<00 序 \| 01 卷上 \| 02 卷中 \| 03 卷下 \| 04 跋>-<条 001..>` | `public-domain` | 118 |
| `LYCH` | `^LYCH-\d{3}# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
| `WORK` | `^[a-z]+(-[a-z]+)*# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
 | `classic.work` | 开放典籍作品（以 work id 直接标识，检索文档 id = work id，不带前缀）：`changwuzhi`、`xianqingouji`、`yunlinshipu`、`luoyang-mingyuanji`、`wuxing-yuanlinji`、`canglangting-su`、`canglangting-gui`、`meihuasuo`、`lvyuan-conghua`、`fusheng-liuji`、`pingshi`、`pinghuapu` | `public-domain` | 8 |
| `CWZ` | `^CWZ-\d{2}-\d{3}$` | `classic.entry` | 《長物志》四庫全書本：`CWZ-<卷 01–12>-<000 卷首小引 / 001.. 门类>`（`{{SK anchor}}` 行级标题） | `public-domain` | 277 |
| `XQOJ` | `^XQOJ-(JS\|ZZ)-\d{2}-\d{3}$` | `classic.entry` | 《閑情偶寄》：`XQOJ-<JS 居室部 \| ZZ 種植部>-<篇 01–05>-<条 001..>`；居室部按 `○` 小题、種植部按 `=== 植物名 ===` 分条 | `public-domain` | 110 |
| `YLSP` | `^YLSP-\d{2}-\d{3}$` | `classic.entry` | 《雲林石譜》：`YLSP-<00 序 \| 01 卷上 \| 02 卷中 \| 03 卷下 \| 04 跋>-<条 001..>` | `public-domain` | 118 |
 | `classic.entry` | 《履園叢話》卷二十〈園林〉：`LYCH-<001..057>`（56 处园林条目 + 卷末〈造園〉总论；Textquality 0%，`verification: B`） | `public-domain` | 57 |
| `FSLJ` | `^FSLJ-0[24]-\d{3}# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
| `WORK` | `^[a-z]+(-[a-z]+)*# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
 | `classic.work` | 开放典籍作品（以 work id 直接标识，检索文档 id = work id，不带前缀）：`changwuzhi`、`xianqingouji`、`yunlinshipu`、`luoyang-mingyuanji`、`wuxing-yuanlinji`、`canglangting-su`、`canglangting-gui`、`meihuasuo`、`lvyuan-conghua`、`fusheng-liuji`、`pingshi`、`pinghuapu` | `public-domain` | 8 |
| `CWZ` | `^CWZ-\d{2}-\d{3}$` | `classic.entry` | 《長物志》四庫全書本：`CWZ-<卷 01–12>-<000 卷首小引 / 001.. 门类>`（`{{SK anchor}}` 行级标题） | `public-domain` | 277 |
| `XQOJ` | `^XQOJ-(JS\|ZZ)-\d{2}-\d{3}$` | `classic.entry` | 《閑情偶寄》：`XQOJ-<JS 居室部 \| ZZ 種植部>-<篇 01–05>-<条 001..>`；居室部按 `○` 小题、種植部按 `=== 植物名 ===` 分条 | `public-domain` | 110 |
| `YLSP` | `^YLSP-\d{2}-\d{3}$` | `classic.entry` | 《雲林石譜》：`YLSP-<00 序 \| 01 卷上 \| 02 卷中 \| 03 卷下 \| 04 跋>-<条 001..>` | `public-domain` | 118 |
 | `classic.entry` | 《浮生六記》卷二/卷四：`FSLJ-<02 卷二 閑情記趣 \| 04 卷四 浪遊記快>-<001..>`（原页无小标题，按空行分段，每段一条） | `public-domain` | 59 |
| `PS` | `^PS-\d{3}# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
| `WORK` | `^[a-z]+(-[a-z]+)*# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
 | `classic.work` | 开放典籍作品（以 work id 直接标识，检索文档 id = work id，不带前缀）：`changwuzhi`、`xianqingouji`、`yunlinshipu`、`luoyang-mingyuanji`、`wuxing-yuanlinji`、`canglangting-su`、`canglangting-gui`、`meihuasuo`、`lvyuan-conghua`、`fusheng-liuji`、`pingshi`、`pinghuapu` | `public-domain` | 8 |
| `CWZ` | `^CWZ-\d{2}-\d{3}$` | `classic.entry` | 《長物志》四庫全書本：`CWZ-<卷 01–12>-<000 卷首小引 / 001.. 门类>`（`{{SK anchor}}` 行级标题） | `public-domain` | 277 |
| `XQOJ` | `^XQOJ-(JS\|ZZ)-\d{2}-\d{3}$` | `classic.entry` | 《閑情偶寄》：`XQOJ-<JS 居室部 \| ZZ 種植部>-<篇 01–05>-<条 001..>`；居室部按 `○` 小题、種植部按 `=== 植物名 ===` 分条 | `public-domain` | 110 |
| `YLSP` | `^YLSP-\d{2}-\d{3}$` | `classic.entry` | 《雲林石譜》：`YLSP-<00 序 \| 01 卷上 \| 02 卷中 \| 03 卷下 \| 04 跋>-<条 001..>` | `public-domain` | 118 |
 | `classic.entry` | 《瓶史》：`PS-001` 小序（拟题）+ `PS-002..013` 十二节（花目…監戒） | `public-domain` | 13 |
| `PH` | `^PH-\d{3}# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
| `WORK` | `^[a-z]+(-[a-z]+)*# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
 | `classic.work` | 开放典籍作品（以 work id 直接标识，检索文档 id = work id，不带前缀）：`changwuzhi`、`xianqingouji`、`yunlinshipu`、`luoyang-mingyuanji`、`wuxing-yuanlinji`、`canglangting-su`、`canglangting-gui`、`meihuasuo`、`lvyuan-conghua`、`fusheng-liuji`、`pingshi`、`pinghuapu` | `public-domain` | 8 |
| `CWZ` | `^CWZ-\d{2}-\d{3}$` | `classic.entry` | 《長物志》四庫全書本：`CWZ-<卷 01–12>-<000 卷首小引 / 001.. 门类>`（`{{SK anchor}}` 行级标题） | `public-domain` | 277 |
| `XQOJ` | `^XQOJ-(JS\|ZZ)-\d{2}-\d{3}$` | `classic.entry` | 《閑情偶寄》：`XQOJ-<JS 居室部 \| ZZ 種植部>-<篇 01–05>-<条 001..>`；居室部按 `○` 小题、種植部按 `=== 植物名 ===` 分条 | `public-domain` | 110 |
| `YLSP` | `^YLSP-\d{2}-\d{3}$` | `classic.entry` | 《雲林石譜》：`YLSP-<00 序 \| 01 卷上 \| 02 卷中 \| 03 卷下 \| 04 跋>-<条 001..>` | `public-domain` | 118 |
 | `classic.entry` | 《瓶花譜》：`PH-001` 小引（拟题）+ `PH-002..009` 品瓶、品花（依文意析出拟题）、折枝、插貯、滋養、事宜、花忌、護瓶 | `public-domain` | 9 |
| `GR` | `^GR-[a-z]+-\d{3}# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
| `WORK` | `^[a-z]+(-[a-z]+)*# 知识库 v2 数据模式（kb-schema 2.0.0 · KB 2.3.0-phase3）

本文件说明 `knowledge/kb/` 下语料（JSONL）、索引与元数据的记录结构、ID 规范、核验层级与不变量。所有生成物由 `knowledge/kb/tools/build.mjs` 产出，**请勿手改生成物**；改数据源后重跑 `npm run kb:build && npm run kb:export && npm run kb:audit`。

> 二期（2026-12-22，`kb_version = 2.1.0-phase2`）为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 6 个命名空间（WORK/CWZ/XQOJ/YLSP/GR/OR）、4 条关系、3 个语料文件、2 个索引汇总字段与 5 个生成物/清单项（均在本文档登记）。
>
> 三期 M1（2026-12-22 晚，`kb_version = 2.2.0-phase3`）同为**向后兼容的新增**：`schema_version` 保持 `2.0.0`；新增 1 个命名空间（`CIT`，引文核验记录）、4 条关系（`citation_targets_compendium_item` / `citation_references_entry` / `alias_resolves_to_garden` / `literal_mention_of_garden`）；新增人工维护输入 `citations.json`（47 条）、`garden-aliases.json`（62 条别名 + 13 条误配排除）、`data/trad2simp.tsv`（3221 条单字繁→简）；新增输出 `index/citations.json`、`generated/citations.report.md`；`index/crossrefs.json` 与 `index/gardens.json` 增字面提及字段（不改既有字段语义）；新增导出层 `src/data/kb.generated.ts`（`src/types/kb.ts` 定义类型）。
>
> 三期 M2（2026-12-23，`kb_version = 2.3.0-phase3`）：开放典籍层增补 4 部 138 条——履園叢話卷二十 `lvyuan-conghua`（LYCH 57 条，Textquality 0% → work 与条目 `verification: B`）、浮生六記卷二/卷四 `fusheng-liuji`（FSLJ 59 条）、瓶史 `pingshi`（PS 13 条）、瓶花譜 `pinghuapu`（PH 9 条）；`ontology.namespaces` 增 4 个命名空间（LYCH/FSLJ/PS/PH）；`garden-aliases.json` 误配排除 13→20 条园名（新增 7 条）与 3→6 条景点（新增 3 条）；修復 `parse-open.mjs` 将 `-{云}-` 单字转换标记整段删除的 bug（回补 13 个「云」字）。`schema_version` 保持 `2.0.0`。

## 1. 命名空间（`ontology.json`）

| 前缀 | 模式 | 记录类型 | 含义 | 版权状态 | 数量 |
| :--- | :--- | :--- | :--- | :--- | ---: |
| `YY` | `^YY-\d{2}-\d{2}$` | `yuanye.paragraph` | 《园冶》原文段：`YY-<篇 00–14>-<段 01–nn>`，篇内连续 | `public-domain` | 170 |
| `YYC` | `^YYC-\d{2}$` | `yuanye.chapter` | 《园冶》篇目：`YYC-00`…`YYC-14` | `public-domain`（篇首说明与校记为本库原创） | 15 |
| `YYG` | `^YYG-\d{3}$` | `yuanye.glossary` | 《园冶》术语（按 `glossary.json` 顺序；释义原创） | `original-cc` | 101 |
| `YYF` | `^YYF-[a-z]+-\d{3}$` | `yuanye.figure` | 《园冶》原刊图式，沿用 `figures/catalog.json` 主键 | `public-domain-scan` | 235 |
| `YD` | `^YD-\d{2}-\d{2}$` | `yuandao.section` | 《园道》章节条目：`YD-<章 00/01–09/10>-<节>` | `original-summary-of-copyrighted-work` | 52 |
| `CNG` | `^CNG-\d{3}$` | `general.entry` | 中国园林总论条目 | `original-compilation` | 16 |
| `BK` | `^BK-\d{3}$` | `backlog.book` | 拓展书目（来自 `reading-list.md`） | `metadata-only` | 41 |
| `G` | `^(unesco\|flagship\|registry)-` | `garden.record` | 108 园索引副本（`id` 为源数据 slug；检索文档 id 为 `G:<园名>`） | `project-data` | 108 |
 | `classic.work` | 开放典籍作品（以 work id 直接标识，检索文档 id = work id，不带前缀）：`changwuzhi`、`xianqingouji`、`yunlinshipu`、`luoyang-mingyuanji`、`wuxing-yuanlinji`、`canglangting-su`、`canglangting-gui`、`meihuasuo`、`lvyuan-conghua`、`fusheng-liuji`、`pingshi`、`pinghuapu` | `public-domain` | 8 |
| `CWZ` | `^CWZ-\d{2}-\d{3}$` | `classic.entry` | 《長物志》四庫全書本：`CWZ-<卷 01–12>-<000 卷首小引 / 001.. 门类>`（`{{SK anchor}}` 行级标题） | `public-domain` | 277 |
| `XQOJ` | `^XQOJ-(JS\|ZZ)-\d{2}-\d{3}$` | `classic.entry` | 《閑情偶寄》：`XQOJ-<JS 居室部 \| ZZ 種植部>-<篇 01–05>-<条 001..>`；居室部按 `○` 小题、種植部按 `=== 植物名 ===` 分条 | `public-domain` | 110 |
| `YLSP` | `^YLSP-\d{2}-\d{3}$` | `classic.entry` | 《雲林石譜》：`YLSP-<00 序 \| 01 卷上 \| 02 卷中 \| 03 卷下 \| 04 跋>-<条 001..>` | `public-domain` | 118 |
 | `classic.entry` | 園記五篇：`GR-<lymyj 洛陽名園記 \| wxylj 吳興園林記 \| cltsq 滄浪亭記·蘇舜欽 \| cltgy 滄浪亭記·歸有光 \| mhs 梅花墅記>-<条 001..>` | `public-domain` | 72 |
| `OR` | `^OR-\d{3}$` | `open.resource` | 开放资源登记（`kb/open-sources.json`：`classic-text` / `dataset` / `website` / `repo`；`status` 四态） | `metadata-only` | 19 |
| `CIT` | `^CIT-\d{3}$` | `citation.record` | 引文核验记录（`kb/citations.json`）：compendium 47 条引文型字段的核验登记，逐段锚定 KB 条目 | `metadata-only` | 47 |

对象关系（`ontology.json.relations`，20 条）：`paragraph_in_chapter`、`term_defined_by_paragraphs`、`figure_in_chapter`、`chapter_illustrated_by_figures`、`section_cites_paragraph`、`section_cites_figure`、`section_cites_term`、`section_mentions_garden`、`paragraph_mentions_garden`、`entry_cites_paragraph`、`book_planned_for_module`、`kb_item_maps_to_module`；二期新增 `entry_in_work`（classic.entry → classic.work）、`work_from_source`（classic.work → sources.json 的 ws-*）、`open_resource_ingested_as`（OR → WORK）、`open_resource_documents_source`（OR → source）；三期 M1 新增 `citation_targets_compendium_item`（CIT → compendium 条目字段）、`citation_references_entry`（CIT → 语料条目）、`alias_resolves_to_garden`（别名 → 108 园）、`literal_mention_of_garden`（语料 → 108 园，字面提及）。

模块代码（`module_codes`）：`museum`（博物总览与百园全录）、`immersion`（三维园林沉浸与机位导览）、`anatomy`（六层建筑拆解）、`workshop`（DIY 造园工坊）、`compendium`（《园冶》营造百科图谱）、`dossier`（对照图志与景点核验）。

## 2. 核验层级（`verification_levels`）

| 代码 | 含义 | 使用规则 |
| :--- | :--- | :--- |
| `A` | 原典公有领域文本（逐段校录，段号连续） | 可直接引用与展示原文 |
| `B` | 本库原创释义/条目（锚定原典或公开来源）；三期 M2 起：维基文库 Textquality 0%/25% 未校勘原典文本（work 与条目）亦标 B | 可引用，标注为本库原创 / 未校勘底本 |
| `C` | 公开资料支撑的二次信息（目录、出版方简介、作者署名文章、书评） | 须标注来源；不得表述为原书正文 |
| `D` | 主题映射/编者推断（节↔段、模块↔条目） | 只作检索线索 |
| `U` | 未核/待补 | 必须显式标出，不得当作事实使用 |

## 3. 语料记录（`corpus/*.jsonl`）

JSONL：UTF-8，每行一个 JSON 对象，键按 `stableStringify` 排序，行末 `\n`。

### 3.1 `yuanye.chapters.jsonl` — `yuanye.chapter`

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | string | `YYC-00`…`YYC-14` |
| `work` | string | 固定 `yuanye` |
| `chapter_no` / `order` | number | 篇序号 0–14 |
| `title` / `title_full` | string | 篇名（繁体）/ 完整标题 |
| `volume` | string | 卷次（卷首/卷一/卷二/卷三/卷末） |
| `pages` | string | 底本页码 |
| `para_count` | number | 段数（与 `paragraphs` 长度一致） |
| `paragraphs` | string[] | 段 ID 列表 |
| `original_hanzi` / `original_chars` | number | 纯汉字数 / 含标点数（与 `sources/yuanye/README.md` 15 行表一致） |
| `key_points` | string[] | 要点（Markdown 片段） |
| `key_points_md` | string | 要点合并文本（检索用） |
| `examples` | object[] | `{ principle, examples, analysis, garden_tokens: string[], refs: string[] }` 苏州实例对照 |
| `collation_notes` | object[] | `{ text, refs: string[] }` 校记 |
| `source_file` | string | 来源 Markdown 相对路径 |
| `copyright` | string | `public-domain` |

### 3.2 `yuanye.paragraphs.jsonl` — `yuanye.paragraph`

| 字段 | 说明 |
| :--- | :--- |
| `id` | `YY-xx-yy` |
| `work` / `chapter_id` / `chapter` / `chapter_slug` / `chapter_order` / `order` | 归属与顺序 |
| `volume` / `subhead` | 卷次、小标题（如「冶敘（阮大鋮）」） |
| `original` | 原文（繁体，含底本标点） |
| `original_clean` | 原文纯文本（去 Markdown 标记，用于计数与检索） |
| `vernacular` | 白话释义（原创） |
| `vernacular_subhead` | 0 篇合并释义时为 `{ merged: true, range: "YY-00-15–YY-00-17", label: "..." }`，否则 `{}` |
| `collation` | 段落级校记数组（可为空） |
| `editorial_notes` | 编者注数组 |
| `verification` | `A` |
| `copyright` | `public-domain` |

不变量：170 条；每篇段号自 01 连续；`vernacular` 非空；`original_clean.length ≥ 2`。

### 3.3 `yuanye.glossary.jsonl` — `yuanye.glossary`

| 字段 | 说明 |
| :--- | :--- |
| `id` | `YYG-001`…`YYG-101`（顺序固定） |
| `work` | `yuanye` |
| `term` / `simplified` / `pinyin` / `category` | 术语（繁体）/ 简体 / 拼音 / 分类 |
| `definition` | 原创释义 |
| `paragraphs` | 锚定的原文段 ID 数组（必须全部可解析） |
| `verification` / `copyright` | `B` / `original-cc` |

### 3.4 `yuanye.figures.jsonl` — `yuanye.figure`

| 字段 | 说明 |
| :--- | :--- |
| `id` | `YYF-<篇拼音>-<三位序>`，如 `YYF-wuyu-001` |
| `work` / `chapter` / `chapter_slug` / `volume` | 归属 |
| `full_title` / `original_caption` / `series_title` / `category` | 图题、原图说明、系列、分类 |
| `original_notes` / `description` | 原注 / 原创形制描述 |
| `local_image` | 相对 `knowledge/` 的图片路径 |
| `image_downloaded` | boolean |
| `license_status` / `source` | 许可说明与来源对象 |
| `verification` / `copyright` | `public-domain-scan` |

不变量：235 条，按篇 `wuyu:11 zhuangzhe:62 langan:100 menchuang:31 qiangyuan:16 pudi:15`；盘上图片 235 张，无缺失无孤儿。

### 3.5 `yuandao.sections.jsonl` — `yuandao.section`

数据源 `knowledge/sources/yuandao/sections.json`（人工撰写），构建时补入固定字段。

| 字段 | 说明 |
| :--- | :--- |
| `id` | `YD-<章>-<节>`，52 条唯一 |
| `work` | `yuandao` |
| `part` | `front`（卷首）/ `chapter`（正文）/ `back`（书末）/ `edition-2025`（新版注记） |
| `chapter_no` / `chapter` / `section_no` | 章号、章题、节号 |
| `edition` | 仅 `YD-10-03` 为 `yuandao-2025` |
| `title` / `title_variants` | 节题（校订后）/ 异文数组（如 `YD-05-02` 的「置」） |
| `topic` | 原创主题定位（1–3 句） |
| `points` | `{ text, source }[]`：**仅限公开资料明确支撑的要点**，`source` 必须在 `sources.json` 中 |
| `coverage` | `public-source`（有公开要点，19 条）/ `outline-only`（仅目录定位，31 条）/ `edition-note`（版次注记，2 条） |
| `sources` | 该节引用的来源 ID 数组 |
| `garden_refs` | 涉及园林名（须在 108 园名中） |
| `yuanye_refs` | 主题对应的《园冶》段 ID（主题映射，非原书引用页码；须可解析） |
| `figure_refs` | `YYF-…` 精确 ID 或 `YYF-<篇>-*` 通配（须至少匹配 1 条图式） |
| `glossary_refs` | `YYG-…`（须可解析） |
| `module_refs` | 模块代码 |
| `compendium_refs` | `src/data/compendium.ts` 数组符号名（如 `SCENERY_TECHNIQUES`） |
| `notes` | 限定语（「未核原书正文」等） |
| `verification` | `{ content: "not-verified-against-book", outline: "verified-public-toc" }` |
| `copyright_status` | 固定 `original-summary-not-book-text` |

版权不变量：每条 `points[].source` 有效；单节 `topic + notes + points[].text` 合计 < 2000 字符；无原书正文。

### 3.6 `general.entries.jsonl` — `general.entry`

数据源 `knowledge/sources/general/entries.json`。

| 字段 | 说明 |
| :--- | :--- |
| `id` | `CNG-001`…（顺序连续，≥10） |
| `work` | `general` |
| `domain` / `title` / `statement` / `detail` | 主题域、标题、一句话结论、展开说明（含限定语） |
| `verification` | `verified`（可追溯到所列来源）或 `framework`（通行框架/编者归纳） |
| `sources` | 来源 ID 数组（须有效） |
| `yuanye_refs` / `glossary_refs` | 可选，《园冶》段号/术语号（须可解析） |
| `module_refs` | 模块代码 |
| `copyright_status` | `original-compilation` |

### 3.7 `backlog.books.jsonl` — `backlog.book`

由 `reading-list.md` 中带 `[S]`/`[A]`/`[B]` 的 41 条解析而来。

| 字段 | 说明 |
| :--- | :--- |
| `id` | `BK-001`…`BK-041` |
| `work` | `backlog` |
| `title` / `author` / `edition` / `date` / `value` | 书目字段（来自清单原文） |
| `grade` | `S` / `A` / `B` |
| `section` | 清单分类名（如「一、古代造园与营造典籍」） |
| `status` | 入库状态（如 `planned`） |
| `modules_text` / `module_refs` | 适用模块原文 / 映射后的模块代码 |
| `copyright_raw` / `copyright_flags` | 版权状态原文 / 结构化标记 |
| `open_sources` | 公开可得来源 URL 数组 |

### 3.8 `gardens.jsonl` — `garden.record`

从 `src/data/gardens*.ts` 抽取的只读副本（不改源数据），字段：`id`（源 slug）、`name`、`pinyin`、`district`、`era`、`foundedYear`、`areaSqm`、`heritageLevel`、`openStatus`、`scale`、`batch`、`isWorldHeritage`、`tier`（`unesco`/`flagship`/`registry`）、`source_file`。共 108 条，`name` 与 `id` 唯一。

### 3.9 `classics.works.jsonl` — `classic.work`（二期）

数据源 `knowledge/sources/open/classics.json`（由 `parse-open.mjs` 从维基文库快照离线解析生成），`build.mjs` 只读该文件、不读原始 wikitext。共 12 部。

| 字段 | 说明 |
| :--- | :--- |
| `id` / `work` | work id（如 `changwuzhi`）；两字段相同 |
| `record_type` | `classic.work` |
| `namespace` | `CWZ` / `XQOJ` / `YLSP` / `GR` / `LYCH` / `FSLJ` / `PS` / `PH`（作品对应条目命名空间） |
| `title` / `author` / `author_name` / `times` / `genre` | 书名、作者、作者名、朝代、门类（如「清玩生活美學」「石譜・賞石」「園記・園林志」） |
| `edition` | 底本说明（如「欽定四庫全書本（維基文庫轉錄，繁體、無標點）」「維基文庫本（頁面標記 Textquality 50%）」） |
| `description` / `scope_note` / `quality_note` | 内容范围、收录边界（是否全书、条数口径）、校对质量说明；可为 `null` |
| `quality_flag` | 维基文库页面质量标记（《雲林石譜》`"Textquality 50%"`（verification A）；《履園叢話》卷二十 `"Textquality 0%"`（verification B）；其余 `null`） |
| `divisions` | 分卷/分部数组：CWZ 为 `{ no, label, topic, entry_count }`；XQOJ 为 `{ key, part, chapter_no, chapter, label, slug, entry_count }`；YLSP 为 `{ no, label, entry_count }`；短篇作品为 `[]` |
| `entry_count` / `hanzi_count` / `char_count` | 条目数 / 纯汉字数 / 含标点与标记字元数（与 `classics.entries` 逐条合计一致） |
| `pages` | 来源页数组：`{ slug, title, revid, timestamp, sha256, url, oldid_url, pageid, categories }`（由 `wikisource/index.json` 投影） |
| `skchar` | 仅《長物志》：`{ code_count, occurrences, resolved, substituted, placeholder }`；其余作品 `null` |
| `notes` | 作品级说明数组（如《梅花墅記》编者注移入；《長物志》卷六页脚锚点说明与 SKchar 处理） |
| `license` / `copyright` / `verification` | 许可说明 / `public-domain` / `A`（唯《履園叢話》卷二十 Textquality 0% 为 `B`，条目 verification 继承 work） |
| `source_ids` | 对应 `sources.json` 的来源 ID（`ws-*`，每部 1 条） |

不变量：12 部；`id` 唯一；`entry_count` = 对应条目数；`hanzi_count` / `char_count` 与条目合计一致；`pages[].revid` / `sha256` 与 `wikisource/index.json` 一致；`source_ids` 在 `sources.json` 中存在且 `copyright = public-domain`。

### 3.10 `classics.entries.jsonl` — `classic.entry`（二期）

最小可引用单元：一条（《長物志》门类 / 卷首小引）、一小节（《閑情偶寄》`○` 小题或 `===` 植物名）、《雲林石譜》一种石、园记一园或一段；M2 新增：履園叢話一园/一篇一条、浮生六記按空行一段一条、《瓶史》《瓶花譜》一节一条（小序/小引拟题、品花析题）。共 715 条。

| 字段 | 说明 |
| :--- | :--- |
| `id` | 按命名空间模式：`CWZ-xx-yyy` / `XQOJ-(JS\|ZZ)-xx-yyy` / `YLSP-xx-yyy` / `GR-<篇>-yyy` |
| `work` / `work_title` | 所属作品 id / 书名 |
| `namespace` | `CWZ` / `XQOJ` / `YLSP` / `GR` |
| `record_type` | `classic.entry` |
| `seq` | 作品内顺序（1..N，连续，与 `work.entry_count` 一致） |
| `kind` | `volume-preface`（CWZ 卷首小引 12）/ `preface`（序 12，含各书序与卷序）/ `section`（正文 548）/ `intro`（總述 1）/ `conclusion`（論曰 1）/ `postscript`（跋/後記 3） |
| `heading` / `heading_source` | 条目标题（门类名/小题/石名/园名等）/ `source`（原文标题）或 `editor`（编者补，如「卷首小引」）；可为 `null` |
| `division` / `division_no` / `division_topic` | 分卷/分部（如「卷一」「居室部·窗欄第二」「卷上」）、序号、主题（如「室廬」）；无则 `null` |
| `chapter` / `part` | 篇章名 / 部名（可为 `null`） |
| `paragraphs` | 正文段落数组（原文照录，繁体/简体依底本，不改字不加标点；维基文库脚注 `{{*|…}}` 转写为 `〔注：…〕`） |
| `hanzi_count` / `char_count` | 纯汉字数 / 含标点字元数 |
| `attribution` | 可选：署名（如《洛陽名園記》序「張琰（字德和，豳國人）」、論曰「李格非」、邵博記、陳瑗跋） |
| `skchar_variants` | 可选数组：`{ code, char, desc }`，`{{SKchar}}` 生僻字还原记录（本字或描述字代录） |
| `skchar_placeholders` | 可选数组：`{ code, desc }`，无法还原的構字式（目前 4 条 5 处，码 2785 `⿰土厈`，正文保留 `〓`） |
| `source_slug` | 来源页 slug（对应 `wikisource/index.json` 的 `pages[].slug`，也对应快照文件 `<slug>.wikitext`） |
| `verification` / `copyright` | `A` / `public-domain` |

不变量：715 条；每部 `seq` 自 1 连续；`paragraphs` 至少 1 段且每段非空；`source_slug` 均存在于 index；ID 全局唯一且匹配命名空间正则；`content:classics-counts` 校验纯汉字合计 103446；`quality:classics-verification` 校验 Textquality 0%/25% 作品 verification=B 且条目 verification 继承 work。

### 3.11 `open.resources.jsonl` — `open.resource`（二期）

数据源 `knowledge/kb/open-sources.json`（人工维护），`build.mjs` 原样投影并加 `record_type` / `work: "open-registry"`。共 19 项（`OR-001`…`OR-019`）。

| 字段 | 说明 |
| :--- | :--- |
| `id` | `OR-001`…`OR-019` |
| `work` / `record_type` | 固定 `open-registry` / `open.resource` |
| `category` | `classic-text`（古籍文本 5）/ `dataset`（数据集 1）/ `website`（网站 10）/ `repo`（开源仓库 3） |
| `title` / `organization` / `url` | 名称、机构、入口 URL |
| `license` / `license_class` | 许可说明原文 / 枚举九值：`public-domain`、`cc0`、`cc-by-sa-4.0`、`cc-by-sa`、`mit`、`gpl-3.0`、`varies-free`、`unclear`、`copyrighted` |
| `status` | `ingested`（已入库）/ `queued`（许可明确、尚未抓取）/ `linked`（仅登记链接，不抓正文）/ `evaluated-not-adopted`（已评估不采用） |
| `evidence` | 本轮核实证据（抓取/HTTP 状态/API 元数据/已作 CNG 来源等） |
| `kb_refs` | 可选：`{ sources?: string[], works?: string[], files?: string[] }`，指向 `sources.json` 来源、work id、本库文件 |
| `repo_meta` | 可选（仅 repo）：`{ stars, forks, pushed_at, created_at, default_branch }` |
| `notes` | 说明与使用限制 |

不变量：19 项；字段完整（`id/category/title/organization/url/license/license_class/status/evidence/notes`）；**只有 `public-domain / cc0 / cc-by-sa-4.0 / cc-by-sa` 四类许可可进入 `ingested` 或 `queued`**（`copyright:open-registry-no-unclear-ingest`）；所有 `kb_refs.sources` / `works` 必须可解析（`open:registry-fields`）；`open:ingested-links` 校验 `ingested` ≥ 2 且含 OR-001（8 works）与 OR-002（dataset）。

## 4. 索引（`index/*.json`）

| 文件 | 结构 |
| :--- | :--- |
| `search.json` | `{ schema_version, tokenizer, doc_count, docs: [{ id, type, title }], postings: { token: number[] } }`。文档类型（11 种，合计 **1484**，词项 **93977**）：`yuanye.chapter`（15）、`yuanye.paragraph`（170）、`yuanye.glossary`（101）、`yuanye.figure`（235）、`yuandao.section`（52）、`general.entry`（16）、`backlog.book`（41）、`garden.record`（108）、二期新增 `classic.work`（12，id = work id）、`classic.entry`（715）、`open.resource`（19）。分词：中文单字 + 双字 bigram + ASCII 词（小写）；扩展区（CJK Ext-B 等）生僻字暂未纳入倒排。 |
| `crossrefs.json` | `chapter_paragraphs`、`chapter_figures`、`chapter_terms`、`paragraph_terms`、`paragraph_sections`（段→引用它的《园道》节）、`term_paragraphs`、`section_refs`（节→段/图式/术语/园林/模块/图谱数组/解析状态）、`garden_mentions`（园→节/章/段）、`unmatched_garden_tokens`、`counts`；二期新增 `classics`（`{ works: 12, entries: 715, by_work: {...}, by_kind: {...}, source_pages: 34 }`）与 `open_resources`（`{ total: 19, by_status: {...}, by_category: {...} }`），`counts` 增 `classic_works` / `classic_entries` / `open_resources`；三期 M1 新增 `garden_mentions_literal`（园→`{ garden_id, name: { term, count, by_layer, by_tier, hits:[{id,layer,tier,ctx}] }, aliases:[{ alias, normalized, kind, count, by_layer, by_tier, hits, excluded }], excluded:[{ entryId, layer, tier, ctx, reason, rule_index }] }`，只记录有命中或有排除的园）、`garden_literal_counts`（`records_scanned` / `gardens_with_name_hits` / `gardens_with_alias_hits` / `gardens_with_any_hits` / `name_hits` / `alias_hits` / `excluded_hits` / `name_hits_by_layer` / `name_hits_by_tier` / `alias_hits_by_layer` / `alias_hits_by_tier`）、`garden_literal_exclusion_usage`（`[{ index, garden_id, term, entryId, ifContains, hits, reason }]`），`counts` 增 `gardens_with_literal_mentions` / `garden_literal_name_hits` / `garden_literal_alias_hits` / `garden_literal_excluded_hits`。 |
| `gardens.json` | `{ schema_version, total: 108, unesco_nine: string[9], by_batch, by_tier, gardens: [...] }`，每园附 `kb_mentions: { chapters, sections, paragraphs, count, literal: { count, by_layer, by_tier }, alias: { count, by_layer, terms: [{ alias, count, by_layer }] }, excluded }`（编目字段 `paragraphs`/`sections`/`count` 语义与二期一致；`literal`/`alias`/`excluded` 为三期 M1 新增字面子段）。 |
| `citations.json` | `{ schema_version: "1.0.0", kb_version, total: 47, by_status: {...}, by_array: {...}, segment_status: {...}, citations: [citation.record × 47] }`（由 `kb/citations.json` 投影 + 统计；字段见 §5 元数据文件）。 |

## 5. 元数据文件

- **`manifest.json`**：`schema_version`、`kb_version`（`2.3.0-phase3`）、`generated_by`、`deterministic: true`、`inputs`（77 个文件+sha256，含维基文库原始快照 34 wikitext + index.json + skchar-map.json、classics.json、wikidata-gardens.json、open-sources.json、citations.json、garden-aliases.json、data/trad2simp.tsv）、`outputs`（21 个：路径+字节数+sha256；三期 M1 新增 `index/citations.json`、`generated/citations.report.md`）、`counts`（一期计数 + 二期 `classic_works: 12`、`classic_entries: 715`、`classic_hanzi: 103446`、`classic_by_work`、`classic_by_kind`、`open_resources: 19`、`open_resources_by_status`、`open_resources_by_category` + 三期 `citations_total: 47`、`citations_by_status`、`citations_by_array`、`citation_segment_status`、`garden_aliases: 62`、`garden_alias_gardens: 50`、`garden_alias_exclusions: 20`、`garden_literal_name_hits: 574`、`garden_literal_alias_hits: 9`、`garden_literal_excluded_hits: 34`、`gardens_with_literal_mentions: 19`）、`yuanye_totals`（`original_hanzi: 12189`、`original_chars: 15383`）、`warnings`（数组，正常为 0）。无时间戳。
- **`citations.json`**（三期 M1，人工维护）：`{ schema_version: "1.0.0", kb_version: "2.3.0-phase3", scope, method, status_definitions: {verbatim, partial, adapted, editorial, unresolved}, segment_status_values: ["verbatim","adapted","editorial","unresolved"], revision_notes: string[], citations: [citation.record × 47] }`。每条 `citation.record`：`{ id: "CIT-001".."CIT-047", target: { kind: "compendium.item", array, array_label, ref, label, field }, quote, attribution_claim: string|null, status, verified: boolean, segments: [{ text, status, kb_refs: string[] }], kb_refs: string[], attribution_note }`。不变量：`quote` 与 `src/data/compendium.ts` 对应字段逐字一致；`segments` 按序完整覆盖 `quote` 正文 CJK（`normCjk`）；verbatim 段在 `kb_refs` 条目原文归一后子串命中；adapted 段无完整子串但最长连续重合 ≥ 8 字且 `kb_refs` 非空；editorial/unresolved 段 `kb_refs` 为空；`kb_refs` = 分段并集；`status` 推导（全 verbatim→verbatim；含 verbatim→partial；含 adapted→adapted；含 unresolved→unresolved；否则 editorial）；`verified = (status === "verbatim")`；`attribution_note` 非空。当前分布：verbatim 1 / partial 9 / adapted 1 / editorial 34 / unresolved 2（分段 verbatim 12 / adapted 6 / editorial 44 / unresolved 2）。
- **`garden-aliases.json`**（三期 M1，人工维护）：`{ schema_version: "1.0.0", kb_version, description, kinds: ["historical-name","alternate-name","institution-name"], counts: { aliases: 62, gardens_with_alias: 50, exclusions: 13 }, aliases: [{ garden_id, garden_name, alias, normalized, kind, evidence: "src/data/gardens*.ts:<line>", note, verification: "A" }], mention_exclusions: [{ garden_id, garden_name, term?, entryId?, ifContains?, reason }] }`。不变量：`normalized = normCjk(alias)` 且 ≥ 2 字；别名不与任何 108 园正名相同、不与其他园别名重复；`evidence` 行存在且该行包含该别名；每条排除规则至少命中 1 处（否则 `kb:build` warning / `kb:audit` FAIL），`entryId` 若存在须可解析到语料。
- **`data/trad2simp.tsv`**（三期 M1）：3 行 `#` 注释头 + 3221 行 `繁<TAB>简`（OpenCC TSCharacters 首候选，Apache-2.0），仅用于 `normCjk` / `toSimpFull` 匹配归一化，不用于 UI 转写。
- **导出层 `src/data/kb.generated.ts`**（三期 M1 F0，生成物，勿手改）：由 `tools/export.mjs` 生成（95,787 B；`--check` 逐字节校验），类型契约在 `src/types/kb.ts`。导出常量：`KB_META`（`{ kbVersion, schemaVersion, generatedBy, deterministic, counts }`）、`KB_ENTRY_TITLES`（404 个条目 id → 编号+标题）、`KB_QUOTE_TEXT`（13 个引文锚定条目的 KB 原文，YY 取 `original_clean`、典籍取 `paragraphs.join("\n")`）、`COMPENDIUM_CITATIONS`（47 条，key = compendium item id → `{ id, status, entryIds, attributionClaim, note, segments: [{ status, text, entryIds }] }`）、`GARDEN_KB_LINKS`（18 园，key = 园名 → `{ gardenId, curated: string[], literal: { original, editorial }, alias: [{ term, original, editorial }] }`）、`LANDMARK_KB_LINKS`（86 个景点，key = `${gardenId}:${landmarkName}` → `{ original, editorial }`）。无时间戳，重复运行字节一致。
- **`sources.json`**：`{ schema_version: "2.0.0", accessed, note, sources: [{ id, kind, title, author?, publisher?, date?, url?, isbn?, copyright, in_kb, verification, pages?, price?, notes?, full_text_status?, edition?, license? }] }`，共 **27** 条（一期 19 条 + 二期维基文库 `ws-*` 8 条，`kind: "open-classic-text"`，`copyright: "public-domain"`，`verification: "A"`，`edition` / `license` / `in_kb` 记录底本与快照位置）。`yuandao-2012.full_text_status` 必须含「未收录」。
- **`open-sources.json`**（二期，人工维护）：`{ schema_version: "2.0.0", updated, note, status_definitions: { ingested, queued, linked, evaluated-not-adopted }, license_classes: { public-domain, cc0, cc-by-sa-4.0, cc-by-sa, mit, gpl-3.0, varies-free, unclear, copyrighted }, resources: [{ id, category, title, organization, url, license, license_class, status, evidence, kb_refs?, repo_meta?, notes }] }`，共 19 项。
- **`modules.json`**：`{ schema_version, updated, project, note, modules: [{ code, name, views[], data_files[]?, kb_inputs[], upgrade_hooks[] }], compendium_arrays: [{ symbol, file, line, count, kb_sources? }], garden_crosswalk, integration_paths, open_sources }`。`kb_inputs` 二期追加经典层映射；`integration_paths` 为四阶段数组（一期已完成 / 二期本轮 / 下一期建议 / 后续）；`open_sources` 为 `{ registry, corpus, classics_works, classics_entries, desc }`。行号基线 `main@1a69284`。
- **`ontology.json`**：`{ schema_version, kb: { name, slug, version: "2.3.0-phase3", scope, layers[] }, namespaces[]（19：M1 新增 CIT；M2 新增 LYCH/FSLJ/PS/PH）, relations[]（20：新增 4 条引文/别名关系）, module_codes[], verification_levels[] }`。

## 6. 审计不变量摘要（76 项，见 `tools/audit.mjs`）

- **计数（8）**：`counts:{yuanye,expected,yuandao,general,backlog,gardens,classics,open-resources}`；`yuanye = 15/170/101/235`、`yuandao ≥ 47`、`general ≥ 10`、`backlog ≥ 30`、`gardens = 108`、`classics = 12 部 / 715 条 / 103446 汉字`、`open-resources = 19`。
- **ID（14）**：`ids:{paragraphs-unique,paragraphs-continuous,chapters,glossary,figures-unique,figures-continuous,yuandao-unique,general,backlog,gardens-unique}`；二期 `ids:{classics-unique,classics-pattern,classics-sequence,classics-seq-per-work}`。
- **内容（8）**：`content:{paragraphs-original,paragraphs-vernacular,chapter-paragraph-links,readme-chapter-table}`；二期 `content:{classics-entries,classics-counts,classics-work-totals}`；三期 M2 `quality:classics-verification`（Textquality 0%/25% 作品 work/条目 verification=B，其余 A）。
- **引用（8）**：`refs:{glossary-paragraphs,examples-paragraphs,collation-paragraphs,yuandao,general,module-codes}`；二期 `refs:{classics-sources-pages,wikisource-snapshots}`（12 部作品 34 页 revid/sha256 与 index 一致；34 快照 sha256 与 index 一致）。
- **开放层（5）**：`open:{wikidata-gardens,registry-fields,ingested-links}`（3 项）与 `index:{crossrefs-classics,classics-search-docs}`（2 项）。
- **图式/索引（4）**：`figures:images-exist`、`index:{search-docs,gardens,crossrefs}`。
- **版权/隔离（11）**：`copyright:{yuandao-not-fulltext,yuandao-points-sourced,yuandao-unverified-flag,yuandao-no-book-verbatim}`、`copyright:{classics-public-domain,classics-license-recorded,open-registry-no-unclear-ingest}`、`privacy:{private-ignored,private-only-readme-tracked,private-yuandao-scan,build-excludes-private}`。
- **manifest（2）**：`manifest:output-hashes`（21 个输出）、`manifest:phase2-outputs`（5 个二期输出）。
- **覆盖（3）**：`coverage:{yuandao,yuandao-9-chapters}`（`public-source ≥ 8`、`outline-only ≥ 10`，第 1–9 章均有 `part === "chapter"` 条目）、`coverage:classics`（12 部 / 715 条）。
- **信息项（1）**：`crossrefs:garden-unmatched-info`（6 个非 108 园/复合 token）。
- **三期 M1（11）**：
  - `citations:{coverage,ids-unique,targets-exist,kb-refs-resolve,kb-refs-verification,status-distribution}`（47 条；逐条与 `src/data/compendium.ts` 比对、分段复算 verbatim 子串 / adapted LCS≥8 非子串 / 按序覆盖 / status 推导 / `verified` / note；`index/citations.json` 与 `manifest.counts` 三处一致）；
  - `garden-aliases:{valid,exclusions}`（62 条 / 50 园 / 20 规则；正名冲突与重复检查、`evidence` 行号与内容校验；排除规则全部命中且重算一致，共排除 34 处）；`landmark-exclusions:valid`（6 条景点误配规则全部命中并剔除）；
  - `index:gardens-literal`（重算 `buildLiteralIndex` 与 `crossrefs.json` / `gardens.json` / `manifest.counts` 一致：正名 574 / 别名 9 / 34 排除 / 19 园命中 / 扫描 1459 条记录；108 园编目 `count = paragraphs + sections` 不受影响）；
  - `manifest:phase3-outputs`（3 个新输入 + 2 个新输出已登记；`kb_version = 2.3.0-phase3`）；
  - `export:in-sync`（`src/data/kb.generated.ts` 与 `renderKbGenerated()` 逐字节一致）。

## 7. 版本演进约定

- `schema_version` 主版本号变更才允许破坏性改字段；新增字段须在 `build.mjs` 中给默认值并更新本文件。
- 新增命名空间须先登记 `ontology.json.namespaces`，再在 `build.mjs` 输出并在 `audit.mjs` 增加计数/ID/引用校验。
- 二期（`2.1.0-phase2`）按此约定执行：`schema_version` 保持 `2.0.0`，只做新增（6 命名空间、4 关系、3 语料、2 索引汇总、5 输出清单项）；`KB_VERSION` 与 `ontology.kb.version` 同步为 `2.1.0-phase2`。
- 三期 M1（`2.2.0-phase3`）按同约定执行：`schema_version` 保持 `2.0.0`，只做新增（1 命名空间 CIT、4 关系、`citations.json` / `garden-aliases.json` / `trad2simp.tsv` 输入、`index/citations.json` / `generated/citations.report.md` 输出、crossrefs/gardens 新字段、导出层 `src/data/kb.generated.ts`）；`KB_VERSION` 与 `ontology.kb.version` 同步为 `2.2.0-phase3`（M2 升至 `2.3.0-phase3`）。后续修订引文文案前须先改 `citations.json` 的 `quote` 与分段，再 `kb:build` → `kb:export` → `kb:audit`。
- 升级《园道》条目为「已核原书」需另立 `verification.content = "verified-against-book"` 并同步修改 `audit.mjs` 的 `copyright:yuandao-unverified-flag`（仅在合法取得原书并人工核对后）。
- 开放典籍层后续扩展（`queued` 的 OR-003 四庫本《雲林石譜》對校、OR-004《洛陽名園記》四庫本、OR-005《震川先生集》卷十五）：在 `fetch-open.mjs` 的 `WIKISOURCE_PAGES` 增页 → `parse-open.mjs` 支持新作品/对校 → `sources.json` / `open-sources.json` / `ontology.json` 登记 → `build.mjs` / `audit.mjs` 增校验。
