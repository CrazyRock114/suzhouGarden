# 苏州园林博览馆 · 数据来源、勘误日志与客观审计档案

> **定位声明**：本项目三维场景为基于苏州香山帮传统营造法式（35 类通用参数化构件 + 9 类定制标志单体）的程序化缩尺三维模型（非 1:1 激光点云或倾斜摄影测绘模型）。本文档记录全部 108 座园林官方名录来源、实景参照图授权、R9 与 R14 数据勘误明细、可复现的 S9 客观保真与 27,968 状态全矩阵审计基线，以及 R8 全 108 园盲审档案，供独立第三方直接从 Git 复核。

---

## 一、官方名录与核心数据来源（Data Provenance）

### 1.1 法定《苏州园林名录》（第一至四批，共 108 座）

本项目所收录的 108 座园林名称、行政区划、批次归属、保护等级与法定面积严格对照苏州市人民政府发布的四批官方名录文件及苏州市园林和绿化管理局官网档案库（`https://ylj.suzhou.gov.cn/szsylj/ylml/`）：

| 批次 | 市政府发文号 | 公布时间 | 收录数量 | 范围特征 |
|---|---|---|---:|---|
| 第一批 | 苏府〔2015〕118 号 | 2015-08-12 | 33 座 | 姑苏区古城区内民国及以前古典园林（含 8 座世界文化遗产） |
| 第二批 | 苏府〔2016〕82 号 | 2016-05-20 | 26 座 | 苏州大市范围（含同里退思园等）民国及以前历史园林与遗址 |
| 第三批 | 苏府〔2017〕108 号 | 2017-08-18 | 31 座 | 1949 年以来修复、重建或新建的当代苏州园林代表 |
| 第四批 | 苏府〔2018〕104 号 | 2018-09-22 | 18 座 | 增补古建宅园、会馆、博物馆花园与太湖东西山雕花楼群落 |
| **合计** | **四批完整法定名录** | **2015–2018** | **108 座** | **全库唯一 ID 108 / 唯一园名 108 / 批次精确匹配 33/26/31/18** |

### 1.2 世遗九园官方景点与权威学术文献

- **苏州市发展和改革委员会官网《拙政园》**：`https://fg.suzhou.gov.cn/szfgw/szyl/202311/e31de791ab254942ab931e9e74c31526.shtml`（提供拙政园东/中/西三园 23 处主要景点官方清单与 62 亩/中部 18.5 亩/西部 12.5 亩面积口径）。
- **苏州市园林和绿化管理局《苏州园林名录》档案页**：`https://ylj.suzhou.gov.cn/szsylj/ylml/`（含《108 雕花楼（仁本堂）》官方原文：`e018c07eeebe4f1bbe13ff692db2df32.shtml`）。
- **经典造园典籍与学术参考**：明·计成《园冶》、明·文震亨《长物志》、刘敦桢《苏州古典园林》、姚承祖《营造法原》、陈从周《说园》；相关结构化对照清单见 [`src/data/officialLandmarks.ts`](../src/data/officialLandmarks.ts)。

### 1.3 可核查实景摄影参照（Wikimedia Commons CC / PD 授权）

- 代码内导出的 `VERIFIED_PHOTO_REFS`（[`src/data/officialLandmarks.ts`](../src/data/officialLandmarks.ts)）收录 **27 座**代表性园林（含全部 **9 座世界文化遗产**、9 座经典旗舰名园及 9 座名录代表园）的 Wikimedia Commons 实景摄影直链（`upload.wikimedia.org/wikipedia/commons/...`）。
- 每一条均经 Wikimedia Commons `action=query&prop=imageinfo&iiprop=url|extmetadata` 接口核验真实作者（`author`）、许可协议（`CC BY-SA 4.0` / `CC BY-SA 3.0` / `CC BY 3.0` / `CC BY-SA 2.0` / `CC BY 4.0` / `CC BY 2.5` / `Public domain`）与原始文件页 URL（`sourcePageUrl`），供应用内实景对照功能合法署名使用。

---

## 二、R9 数据核验与勘误日志（2026-12-18）

依据独立审查报告（2026-12-18）指出的 10 项面积差异与 2 项年代存疑，本项目逐条回查苏州市园林和绿化管理局官网档案（`ylj.suzhou.gov.cn`）与《苏州园林名录》官方表格，完成全部 **12 处实质勘误 + 1 处取整口径说明**：

| 序号 | 园林名称 (`id`) | 所在数据文件 | 修订字段 | 修订前 | 修订后（官方对齐） | 核验依据与文案同步说明 |
|---:|---|---|---|---|---|---|
| 1 | 雕花楼（任本堂） (`renbentang-diaohualou`) | `src/data/gardensRegistryBatch34.ts` | `areaSqm` / `scale` / 全文 | `17523` / `大型名园` | **`6000`** / **`中型园林`** | 依据 `ylj.suzhou.gov.cn`《108 雕花楼（仁本堂）》原文（“总面积约为 6000 平方米……园内假山 3 座，水体 1 处，建有亭、楼等建筑多座”）；彻底清除“万七千平”“大十三倍”“百亩”“万平大园”“古戏楼”“私家水埠”等衍生失实表述 |
| 2 | 耕乐堂 (`gengle-tang`) | `src/data/gardensRegistryBatch12.ts` | `areaSqm` | `3200` | **`4200`** | 对齐第二批《苏州园林名录》官方登记面积表 |
| 3 | 陶氏花园 (`taoshi-huayuan`) | `src/data/gardensRegistryBatch12.ts` | `areaSqm` / 文案 | `2100` | **`1500`** | 对齐第二批官方名录表；同步修订文案“两千余平方米内”→“一千五百平方米内” |
| 4 | 雷氏别墅花园 (`leishi-bieshu`) | `src/data/gardensRegistryBatch12.ts` | `areaSqm` | `1850` | **`2600`** | 对齐第二批官方名录表 |
| 5 | 墨园 (`mo-yuan`) | `src/data/gardensRegistryBatch12.ts` | `areaSqm` / `scale` / `heritageLevel` / 文案 | `1920` / `小型精园` / `名录保护` | **`7500`** / **`中型园林`** / **`苏州市文保`** | 对齐第二批官方名录表与 `ylj.suzhou.gov.cn` 档案（人民路 2114 号原苏州阀门厂内民国中西合璧花园别墅，建有西式洋楼、松毛亭、荷花亭、湖心亭）；同步更新简介与布局说明 |
| 6 | 顾氏花园 (`gushi-huayuan`) | `src/data/gardensRegistryBatch12.ts` | `areaSqm` / 文案 | `1450` | **`420`** | 对齐第二批官方名录表；同步修订文案“不到一千五百平方米内”→“四百二十平方米方寸之间” |
| 7 | 双塔影园 (`shuangtaying-yuan`) | `src/data/gardensRegistryBatch12.ts` | `areaSqm` / `heritageLevel` / 文案 | `1680` / `名录保护` | **`3000`** / **`苏州市文保`** | 对齐第二批官方名录表与 `ylj.suzhou.gov.cn` 档案，补正园主为清代文学家、戏曲家**袁学澜**（《吴郡岁华纪丽》作者）故居，并同步修订面积表述 |
| 8 | 詹氏花园 (`zhanshi-huayuan`) | `src/data/gardensRegistryBatch12.ts` | `areaSqm` / `foundedYear` / 文案 | `1320` / 清代中后期 | **`1900`** / **`清嘉庆二十一年（1816年）`** | 对齐第二批官方名录表与 `ylj.suzhou.gov.cn` 档案；同步修订文案面积表述 |
| 9 | 唐寅故居遗址 (`tangyin-guju`) | `src/data/gardensRegistryBatch12.ts` | `areaSqm` | `4200` | **`8740`** | 对齐第二批官方名录表 |
| 10 | 全晋会馆 (`quanjin-huiguan`) | `src/data/gardensRegistryBatch34.ts` | `areaSqm` / 文案 | `3600` | **`3577`** | 对齐第四批官方名录表精确值（`3577㎡`），同步更新布局文案 |
| 11 | 墨客园 (`moke-yuan`) | `src/data/gardensRegistryBatch34.ts` | `areaSqm` 口径说明 | `1980` | **`1980`**（保留整数取整） | 官方名录原表精确值为 `1979.8㎡`，本库为展示整数一致性保留四舍五入值 `1980㎡` 并在此透明注明 |
| 12 | 西园 (`xi-yuan`) | `src/data/gardensFlagshipClassic.ts` | `era` / `foundedYear` | `元` | **`明`** | 对齐第一批官方名录及 `ylj.suzhou.gov.cn` “始建于明”口径；`foundedYear` 保留地方志“一说元至正间初建归元寺，明嘉靖间徐泰时营西园，崇祯八年舍宅为戒幢律寺”的学术考据说明 |
| 13 | 慕园 (`mu-yuan`) | `src/data/gardensRegistryBatch12.ts` | `era` / `openStatus` / 全文 | `民国` / `预约开放` | **`清`** / **`单位保护`** | 对齐第一批官方名录（清代、不开放、苏州电信管理控保建筑）及刘敦桢《苏州古典园林》史实，重写为太平天国慕王谭绍光府邸（慕王府）、清同治潘霨重修、1962 年周瘦鹃倡议改建苏州盆景园、南部湖石包土双洞假山与三曲湖石栏杆石桥真貌 |

> **面积校验汇总**：修正全部 10 处面积差异后，全库 108 园 `areaSqm` 总计 **1,244,762㎡**（修订前为 1,244,168㎡），与四批《苏州园林名录》官方表格实现 **107/108 精确一致 + 1/108 四舍五入取整（墨客园 1979.8 → 1980）**。

### 2.1 R14 古刹名塔建造年代官方对齐日志（2026-12-18）

早期版本为兼容六朝代枚举（`宋 / 元 / 明 / 清 / 民国 / 现代`），将 4 座始建于三国、南北朝时期的古刹名塔暂归入 `era: '宋'`，导致与各自 `foundedYear` 字段及官方《苏州园林名录》原载朝代不符。R14 正式扩展 `GardenEra` 联合类型（`src/types/garden.ts`）纳入 `'三国'` 与 `'南北朝'`，并完成全部 4 处对齐及全库 108 园年代一致性普查：

| 序号 | 园林名称 (`id`) | 所在数据文件 | 修订前 `era` | 修订后 `era` | 官方名录与 `foundedYear` 依据 |
|---:|---|---|---|---|---|
| 1 | 北寺塔 (`beisi-ta`) | `src/data/gardensRegistryBatch12.ts` | `宋` | **`三国`** | 第一批官方名录记 `三国（吴）`；`foundedYear`: `三国赤乌年间（238–251年）始建，南宋重修` |
| 2 | 寒山寺 (`hanshan-si`) | `src/data/gardensFlagshipClassic.ts` | `宋` | **`南北朝`** | 第一批官方名录记 `南北朝（梁）`；`foundedYear`: `南朝梁天监年间（502–519年）始建，清光绪重修` |
| 3 | 兴福禅寺 (`xingfu-chansi`) | `src/data/gardensRegistryBatch12.ts` | `宋` | **`南北朝`** | 第二批官方名录记 `南北朝（齐）`；`foundedYear`: `南朝齐延兴元年（494年）` |
| 4 | 保圣寺 (`baosheng-si`) | `src/data/gardensRegistryBatch12.ts` | `宋` | **`南北朝`** | 第二批官方名录记 `南北朝（梁）`；`foundedYear`: `南朝梁天监二年（503年）` |

> **全库 108 园年代一致性校验**：经脚本全量比对全部 108 条记录的 `era` 与 `foundedYear`，确认无其余自相矛盾项。修订后全库 8 朝代分布为：**三国 1 座、南北朝 3 座、宋 4 座、元 1 座、明 19 座、清 45 座、民国 9 座、现代 26 座**（合计 108 座）。

---

## 三、S9 外部客观保真与全矩阵审计基线（可一键复现）

任何贡献者或外部审查者均可在仓库根目录执行以下命令，实时独立复算全库 108 园合规指标、缩尺比例、纯三维构件级世遗景点覆盖率以及全天候光影物理矩阵探针：

```bash
npm run audit:fidelity             # 输出完整 108 园 Markdown 报表 + JSON 汇总
npm run audit:fidelity -- --json   # 输出纯 JSON 结构化数据
npm run audit:fidelity -- --strict # 严格校验 S1–S7 零缺陷及世遗九园 118/118 纯构件覆盖
npm run audit:matrix               # 运行内置 64 氛围全矩阵浏览器探针回归（支持 --all 跑全 108 园）
```

### 3.1 最新客观保真基线实测结果（R11–R15 扩建与数据对齐后）

- **内部自洽规范（S1–S7）**：**108 / 108 PASS**（失败 `0`；专属蓝图 `108`——其中 61 园为独立手写蓝图函数、第 3–4 批 47 园由声明式规格表 `GARDEN_SPECS` 经 `buildFromSpec` 生成专属布局，回退模板 `0`；全部 9 项空间/穿模/遮挡不变量均为 `0`）
- **全库三维构件规模**：总构件 **8,669**（均 **80.3**/园），古建 **632** 栋，花木 **1,970** 株，策划机位 **437** 个，楹联 **184** 副，平均匾额覆盖率 **100.0%**；另含 9 类定制标志单体（拙政园蓝玻卅六鸳鸯馆、退思园贴水闹红一舸、狮子林多层太湖石洞壑、东西山雕花楼倒挂花篮花厅、民国拱券洋楼、高义园四柱石牌坊、忠王府文徵明手植古紫藤架、保圣寺唐代经幢、留园五峰仙馆楠木大厅）
- **模型占地缩尺透明度（S9.2）**：
  - 官方面积总计：**1,244,762 ㎡** vs 程序化三维模型总占地：**169,218 ㎡**（R11 世遗扩建较 R9 的 `166,329 ㎡` 提升 `+2,889 ㎡`）
  - 加权总缩尺比：**13.59%**；中位数缩尺比：**32.23%**（96 座为缩尺营造模型，12 座袖珍宅园采用 `1:1+` 展陈格网）
  - 最小缩尺比：寒山别业遗址（模型 `2,025㎡` / 实园 `168,000㎡` = `1.21%`）
  - 最大格网比：芥舟园（模型 `729㎡` / 实园 `200㎡` = `364.5%`）
- **世遗九园官方核心景点客观覆盖率（S9.3）**：**118 / 118（100.0%，`elementMatched` 构件名称/匾额级覆盖，`viewpointOnlyCount = 0`；注：为程序化缩尺构筑的名称/匾额级匹配，非 1:1 实景形制测绘复原）**，实拍参照图覆盖 **27 座**（含全部 9 座世遗园，支持站内「对照图志」并排实景参照）：

| 世遗名园 | 官方面积 (㎡) | 模型格网 | 模型占地 (㎡) | 缩尺比 | 构件 / 古建 / 花木 | 官方核心景点覆盖（构件名称/匾额级） |
|---|---:|---|---:|---:|---:|---|
| 拙政园 | 45,790 | 44×44 (66m) | 4,356 | 9.51% | 175 / 25 / 50 | **23 / 23 (100.0%)** |
| 留园 | 20,390 | 38×38 (57m) | 3,249 | 15.93% | 127 / 16 / 23 | **16 / 16 (100.0%)** |
| 网师园 | 5,970 | 28×28 (42m) | 1,764 | 29.55% | 86 / 12 / 15 | **13 / 13 (100.0%)** |
| 环秀山庄 | 1,950 | 22×22 (33m) | 1,089 | 55.85% | 70 / 5 / 14 | **8 / 8 (100.0%)** |
| 沧浪亭 | 14,460 | 28×28 (42m) | 1,764 | 12.20% | 84 / 11 / 22 | **11 / 11 (100.0%)** |
| 狮子林 | 11,120 | 28×28 (42m) | 1,764 | 15.86% | 93 / 11 / 20 | **13 / 13 (100.0%)** |
| 艺圃 | 5,450 | 24×24 (36m) | 1,296 | 23.78% | 73 / 9 / 15 | **10 / 10 (100.0%)** |
| 耦园 | 7,740 | 28×28 (42m) | 1,764 | 22.79% | 94 / 11 / 15 | **12 / 12 (100.0%)** |
| 退思园 | 5,670 | 30×30 (45m) | 2,025 | 35.71% | 91 / 11 / 16 | **12 / 12 (100.0%)** |

### 3.2 第三方全矩阵 27,968 状态验收档案与 R13–R14 专项闭环

2026-12-18 独立第三方对线上版本 `e249d69`（R12）执行了覆盖全部 **108 园 × 437 经典机位 × 64 氛围组合（4 季 × 4 天气 × 4 时段）= 27,968 个实测状态** 的全矩阵浏览器自动化验收：

- **全量渲染与交互健康度（零失败）**：`statesOk = 27,968 / 27,968`、`statesFail = 0`、`statesMissing = 0`、`vpMismatch = 0`、`pressedFalse = 0`、`glError = 0`、`bytes < 2200 = 0`、`luma < 2.5 = 0`、`sd < 1 = 0`、`drawsDelta ≤ 0 = 0`、`gardenErrors = 0`，全部 27,968 张 CDP 探针截图 SHA-1 互不重复（`0` 组重复）。
- **发现的 7 类光影物理 / 取景离群现象及 R13–R14 专项修复**：
  1. **季节光影偏弱与 4 组 `0.00` 差值对**（66 个机位 `sSens < 1.0`、410/437 最相近状态对在夜游）：R13 在 `GardenSceneEngine.ts` `applyAtmosphereVisuals()` 全面引入四季物理太阳高度角/色温、天空渐变、半球漫反射与四季月光微调，并收紧弱季节取景机位外墙距离且在窗洞视域内补充落叶/花木元素，消除 `0.00` 差值对。
  2. **夜游极暗状态**（531 个状态 `luma < 20`，最低 `北寺塔/v1` `12.7`）：R13 提升夜间与夜雨环境可读性下限并优化背光漏窗取景构图，将 `< 20` 压降至 10 个（−98.1%），随后由 R15 彻底清零（全量 27,968 状态基线最低 `22.05`，R15.3 进一步将最暗边界 `醉石山庄/v3` 与 `顾炎武故居/v1` 分别抬升至 `35.50` 与 `29.10`）。
  3. **36 个取景机位 `烟岚 < 晴`**（最深 `北寺塔/v1` `-5.8`）：R13 在 `烟岚` 模式下加入近景白墙全向散射漫反射增益，修复近距取景壁面变暗反转（R15 进一步回调远距雾与雾霭粒子透明度，消除烟岚反超微雪副作用）。
  4. **唯一 `烟雨 > 晴` 反转**（`拙政园/v5` 黄昏烟雨反转）与 **14 个雾雨下晨午近同机位**：R13 独立校准 `sunset + rain` 暮雨低曝天光，并拉开晨/午色温区分；随后由 R15 同步建立跨全天气的亮度与色温双区分。
  5. **唯一 `夜游 > 夕` 反转**（`古松园/v1` `101.2` vs `98.4`）：R13 下调石灯笼点光源峰值（`12.5 → 7.2`）并将贴墙石灯移入内庭，消除近距白墙过曝。
  6. **高画质（`@2x` SSAO+Bloom）三角形预算超 1M**（`1,094,565 tris`）：R13 在 HQ 平面反射通道与级联阴影中也跳过远景屋海与微景地面杂项，将 HQ 三角形数压回 S9 硬门禁（`< 1M`）以内。
  7. **R14 静态考据、构件命名对齐与初步无障碍补齐**：对齐 4 座三国/南北朝古刹 `era` 字段；将世遗九园 4 处仅靠机位文案命中的景点在既有水池/假山构件上补齐正式命名与标注，通过 `audit:fidelity --strict` 严格校验 `118/118`（`viewpointOnlyCount = 0`）；为建筑拆解面板全部 7 个 `<input type="range">` 与 1 个 `<select>` 补全 `id`/`name`/`aria-label`；修复 390px 移动端顶部导航截断；内置 `npm run audit:matrix` 可复现全矩阵探针脚本。

### 3.3 第四轮复核验收发现及 R15 全量 27,968 状态闭环（2026-12-18）

独立第三方对 `324d656`（R14）重跑全量 27,968 状态矩阵复核，确认核心方向性规则 5/5 全部达标（100%）、4 组 `0.00` 差值对与弱季节机位全部清零、HQ 三角形降至 `< 1M`，同时指出了 5 项待闭环问题（残留 10 个 `luma < 20` 夜间状态、烟岚过亮反超微雪且 `南石皮记/v2` 过曝 27 状态、晨午仅色温区分未拉开亮度区分、造园工坊与切换器 12 个表单控件仍缺 `id`/`name`/`aria-label`、文档构件数与 CSS 扫描源差异）。R15 逐项完成根治并在本地全量 108 园 × 437 机位 × 64 状态（**27,968 状态**）复跑实测验证：

1. **全量 `luma ≥ 20` 清零与防过曝（`lumaUnder20Count === 0`、`lumaOver160Count === 0`）**：校准 `GardenSceneEngine.ts` 夜间与夜雨暗部环境漫射保底、下调近墙石灯点光峰值（`7.2 → 3.6`）并移开贴墙石灯（`网师园/v1`、`拙政园/v4`、`吴家花园/v1`、`宝俭堂/v2`、`惠和堂/v2`）；将 `寒山寺` 碑廊万字漏窗调整至 `(3.8, -7.6)` 并把机位对准 `[3.8, 1.66, -10.0]` 彻底避开走廊立柱与碰撞退距；校准 `subo_geometric` 极简白墙反射率（`0xf7f5ef → 0xdad7cf`）并收紧门洞框景退距（`2.35m → 1.02m`）。R15 全量 27,968 状态实测达成 `lumaUnder20Count = 0`、`lumaOver160Count = 0`；R15.3–R15.4 进一步对 6 处 1440×900 边界机位执行纯局部构图精修：`醉石山庄/v3` 移出望湖阁背坡屋面遮挡（1280p 最低 `22.05 → 35.43`，1440p `夏·晴·夜游` `20.70 → 41.67`）、`顾炎武故居/v1` 优化致用堂前庭斜轴与石灯位置（1280p 最低 `23.59 → 29.26`，1440p `夏·晴·夜游` `20.96 → 32.70`）、`拂水山庄/v3` 移出绛云楼屋面遮挡（1280p 最低 `23.65 → 30.45`，1440p `夏·晴·夜游` `22.62 → 30.60`）、`西溪环翠/v3` 移出环翠阁屋面遮挡（1280p 最低 `37.15`，1440p `夏·晴·夜游` `23.89 → 40.33`）、`南石皮记/v2` 收紧重圆月洞退距至 `1.02m` 并对称居中轴线（1280p 最高 `153.88 → 147.57`，1440p 最高 `157.89 → 152.06`）、`五峰园/v1` 收紧南墙月洞框景退距（`18.8m → 17.95m`，1280p 最高 `153.95 → 141.79`，1440p 最高 `158.40 → 142.68`），在 1280×800 与 1440×900 双分辨率下均建立充足安全余量。
2. **全 437 机位 100% 恢复物理天气亮度序列（`微雪 > 烟岚 > 晴 > 烟雨`）**：降低前景雾霭精灵不透明度（`0.42–0.62 → 0.13–0.21`）与远距雾密度叠加，平衡近景漫射补光与微雪反射，使 **437/437（100.0%）机位同时满足 `微雪 > 烟岚`（最小差 `+6.30`）、`烟岚 > 晴 + 2`（最小差 `+5.20`）、`微雪 > 晴 + 2` 与 `烟雨 < 晴 − 2`**。全量 27,968 状态均值：**微雪 `100.72` > 烟岚 `81.28` > 晴 `70.98` > 烟雨 `52.10`**。
3. **全 437 机位 100% 建立晨/午「色温 + 亮度」双区分与全对高分离度**：调整 `午`（均值 `95.63`）与 `晨`（`81.08`）、`夕`（`79.60`）、`夜游`（`48.77`）的光照阶梯；全量 437 机位 **`午 > 晨` 达 437/437（100.0%，均差 `+14.55`，最小 `+3.80`）**、**`夜游最暗` 437/437（100.0%，最小安全余量 `+7.30`）**，且全量 27,968 状态色温矩阵 4 天气下晨 `R−B` 恒正（`+10.11 / +13.37 / +5.01 / +9.40`）、午 `R−B` 恒负（`-6.33 / -4.66 / -8.82 / -4.41`）；全矩阵 `dawnNoonMinStep = 8.64`，相邻四季帧差 `sU1 = 0`，全状态 2,016 对最小帧差 **`pairMin < 1.0` 清零（`0/437`，全局最小 `1.35`）**、`sSens < 2.0` 为 `0`（均 `7.35`，最低 `4.44`）。
4. **全仓 28 个表单控件 100% 无障碍、弹窗语义与全站全端 `>=24px` 触控目标补齐**：为造园工坊 `PropertyInspector.tsx` 全部 5 个 `<input type="range">` 与 2 个文本输入框、`TemplatePickerModal.tsx` 3 个输入框及清空/作品集导出删除按钮（并补全 `role="dialog"` / `aria-modal="true"` / `aria-labelledby` 与图标 `aria-label`）、`ElementPalette.tsx` 搜索框、`GardenExperienceView.tsx` 园林切换器搜索框补全 `id`/`name`/`aria-label`（全仓 `src/**/*.tsx` **28 / 28 表单控件 0 缺失**，其中 `<input type="range">` 共 12 个 = 拆解 7 + 工坊 5）；同步补齐全站 13 个视图组件（含选中构件非零高程 `归零` 按钮、作品集导出/删除图标按钮、博物总览、百园全录四视图含时空长卷/参数对比表/舆图、三维沉浸、建筑拆解、图志抽屉、造园工坊与模板弹窗、园冶图谱全部 7 章节）紧凑按钮 `min-h-6` / `min-w-6`，桌面端 `1440×900` 与移动端 `390×844` 全视图及条件态实测 `smallButtons (<24px) === 0`、`iconNoAria === 0`、零水平溢出；同步更新首页「35+9 类苏作与定制构件」文案。
5. **构建一致性与审计 CLI 强化**：在 `src/styles/theme.css` 使用 Tailwind v4 `@import "tailwindcss" source("../")` 严格限定扫描源为 `src/` 与 `index.html`，消除因工作区非源码文件导致的 `.resize` / `.shadow!` / `.filter!` 冗余 CSS 规则；升级 `scripts/audit-matrix-probe.mjs` 纳入 43 个高危边界机位（含 `五峰园/v1` 与 R3/R4/R15 全部暗/亮/紧对/灯笼边界机位，且 `--gardens=` 显式扫描指定园林全部机位），新增全局 4×4 `R−B` 色温矩阵与 `sU1` / `weakSeasonVpsUnder2` / `--shard=i/n` 并行分片及全量 S9.5 严格门禁校验。
6. **渲染分辨率口径透明声明与 HQ `@2x` 首帧 SSAO 错峰防过载**：默认性能档 WebGL 画布 DPR 上限为 `1.5x`（兼顾主流设备流畅度），开启顶部「高画质」开关后提升至 Retina `@2x` 并启用 SSAO + Bloom 后处理；并在 `GardenSceneEngine.ts` 严格令首次 HQ 预热帧也遵守 `deferSsaoBakeThisFrame` 错峰机制，避免平面反射与 SSAO 法线通道同帧叠加，实测高画质 `@2x`（`2880×1560`）鸟瞰环视稳态 `draws = 317`（峰值 `439 < 600`）、`tris = 602,599`（含全部预热帧峰值 `949,050 < 1,000,000`，`over1M = 0`）。

---

## 四、R8 全 108 园实景对照盲审历史档案（可从 Git 独立追溯）

提交 `3bf89f0`（`feat(r8-108-blind-audit)`）执行了覆盖全部 108 园的实景对照盲审与 95 园返工。为回应外部审查“仓库中未公开原始盲审评分表与返工清单”的合理质疑，现将原始 R8 盲审统计与逐园明细正式归档至 Git。

### 4.1 原始实拍参照库与盲审分级汇总

- **实拍参照库规模**：覆盖 **108 / 108 园**（缺失 `0`），共采录 **345 张**实拍对照图（其中苏州市园林和绿化管理局官方档案 `ylj.suzhou.gov.cn` **256 张**，Wikimedia Commons `commons.wikimedia.org` **89 张**）。
- **返工前盲审评级分布（R7.2 → R8 审查基线）**：
  - **A 级（维持原状，未返工）**：**13 园**（拙政园、留园、网师园、艺圃、退思园、怡园、鹤园、北半园、柴园、织造署旧址、赵园、南园、苏州博物馆花园）
  - **B 级（局部结构/机位调整，已返工）**：**7 园**（可园、听枫园、南半园、高义园、静思园、方塔园、石佛寺）
  - **C 级（存在首帧遮挡/空间错配/几何瑕疵，已重点返工）**：**88 园**
  - **合计返工**：`7 B + 88 C = 95 园`（与外部审查独立比对 `cdfe930..3bf89f0` 蓝图指纹得出的“95 园变动、13 园未变”完全吻合）。
- **返工前缺陷标签频次**：
  - `MISMATCH_SIGNATURE`（标志性空间/风貌错配）：**81 园**
  - `CAMERA_ANGLE`（首帧机位取景构图欠佳）：**79 园**
  - `WALL_BLOCK_VP1`（VP1 入口镜头被白墙/门洞遮挡）：**72 园**
  - `GEOMETRY_ARTIFACT`（几何穿插/构件缺陷）：**48 园**
  - `OCCLUSION`（前景树石遮挡主景）：**35 园**
- **按蓝图源码模块分布**：

| 蓝图模块 | 园林数 | A 级（保留） | B 级（返工） | C 级（返工） |
|---|---:|---:|---:|---:|
| `blueprintGenerator`（世遗 9 + 核心经典 12） | 21 | 7 | 3 | 11 |
| `FlagshipRemaining`（其余经典旗舰 12） | 12 | 6 | 2 | 4 |
| `Batch1_2`（第 1–2 批名录 28 园） | 28 | 0 | 2 | 26 |
| `Batch3_4`（第 3–4 批名录 47 园） | 47 | 0 | 0 | 47 |
| **合计** | **108** | **13** | **7** | **88** |

### 4.2 全 108 园逐园 R8 盲审原始评级与处置明细

| 序号 | 园林名称 (`id`) | 蓝图模块 | R8前评级 | 缺陷标签 | R8 处置 | 原始盲审视觉记录摘要 |
|---:|---|---|---|---|---|---|
| 1 | 拙政园 (`zhuozhengyuan`) | `blueprintGenerator` | **A** | — | 保持原状 | Clean, open, unobstructed VP1 (远香堂临池赏荷) across reflective lotus/koi pond with centered sto… |
| 2 | 留园 (`liuyuan`) | `blueprintGenerator` | **A** | — | 保持原状 | Well-balanced open VP1 (涵碧山房全景) over reflective lotus/koi pond with 可亭 pavilion centered, … |
| 3 | 网师园 (`wangshiyuan`) | `blueprintGenerator` | **A** | — | 保持原状 | Highly faithful to real photo's 彩霞池 signature: crisp pond reflections, 月到风来 pavilion cente… |
| 4 | 环秀山庄 (`huanxiushanzhuang`) | `blueprintGenerator` | **C** | `GEOMETRY_ARTIFACT` `CAMERA_ANGLE` `OCCLUSION` | R8 已返工 | Camera is way too tight directly on three oversized bright-white lumpy rock arches filling… |
| 5 | 沧浪亭 (`canglangting`) | `blueprintGenerator` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Severe wall block: a solid white plaster wall with dark lattice windows stretches horizont… |
| 6 | 狮子林 (`shizilin`) | `blueprintGenerator` | **C** | `OCCLUSION` `CAMERA_ANGLE` | R8 已返工 | Four oversized pale-white Taihu rock pieces dominate ~55% of the foreground/midground dire… |
| 7 | 艺圃 (`yipu`) | `blueprintGenerator` | **A** | — | 保持原状 | Open, refined Ming-style water composition (延光阁明代水韵): reflective lotus/koi pond foreground… |
| 8 | 耦园 (`ouyuan`) | `blueprintGenerator` | **C** | `OCCLUSION` `GEOMETRY_ARTIFACT` `MISMATCH_SIGNATURE` | R8 已返工 | A giant foreground weeping willow dominates ~55% of the left/center viewport directly in f… |
| 9 | 退思园 (`tuisiyuan`) | `blueprintGenerator` | **A** | — | 保持原状 | Faithful horizontal water-hugging panorama (退思池横向贴水画卷): crisp reflections across open lotu… |
| 10 | 怡园 (`yi-yuan`) | `blueprintGenerator` | **A** | — | 保持原状 | Clean, open vista across East Pond (藕香榭览东池) with crisp reflections, 画舫斋 two-tier stone boa… |
| 11 | 可园 (`ke-yuan`) | `blueprintGenerator` | **B** | `OCCLUSION` `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Good architectural craft (坐春舻 stone boat center, 博约楼 two-story hall right) with no fatal g… |
| 12 | 曲园 (`qu-yuan`) | `blueprintGenerator` | **C** | `OCCLUSION` `CAMERA_ANGLE` | R8 已返工 | Severe foreground occlusion and cramped framing (meanLuma 67.95): a massive weeping willow… |
| 13 | 畅园 (`chang-yuan`) | `blueprintGenerator` | **C** | `OCCLUSION` `GEOMETRY_ARTIFACT` | R8 已返工 | While the left half (pond, zigzag bridge, waterside corridor, borrowed pagoda) is clean, a… |
| 14 | 五峰园 (`wufeng-yuan`) | `blueprintGenerator` | **C** | `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | Five nearly identical giant white perforated vertical columns stand in a rigid marching ro… |
| 15 | 西园 (`xi-yuan`) | `blueprintGenerator` | **C** | `OCCLUSION` `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Elevated downward-pitched camera sits immediately behind a giant bright-white Taihu boulde… |
| 16 | 寒山寺 (`hanshan-si`) | `blueprintGenerator` | **C** | `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Uses steep bird's-eye orbit default (cameraMode: orbit, dim meanLuma 74.07) staring down a… |
| 17 | 听枫园 (`tingfeng-yuan`) | `FlagshipRemaining` | **B** | `CAMERA_ANGLE` `OCCLUSION` | R8 已返工 | Pleasant autumn atmosphere with crimson maples, legible 墨香阁 plaque, lanterns, and no fatal… |
| 18 | 鹤园 (`he-yuan`) | `FlagshipRemaining` | **A** | — | 保持原状 | Exemplary open scenic VP1 (携鹤草堂望四面厅): mirror-like lotus/koi pond foreground, 枕流漱石 four-sid… |
| 19 | 北半园 (`beiban-yuan`) | `FlagshipRemaining` | **A** | — | 保持原状 | Clean, faithful VP1 (半桥北望二层半楼): foreground stone arch bridge leads cleanly across reflecti… |
| 20 | 南半园 (`nanban-yuan`) | `FlagshipRemaining` | **B** | `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | Clean foreground pond reflection and well-framed 风亭 + borrowed pagoda on left with no wall… |
| 21 | 朴园 (`pu-yuan`) | `FlagshipRemaining` | **C** | `GEOMETRY_ARTIFACT` `OCCLUSION` `CAMERA_ANGLE` | R8 已返工 | Catastrophic VP1 camera clip (meanLuma 47.02, darkPct 14.78%): camera is embedded directly… |
| 22 | 柴园 (`chai-yuan`) | `FlagshipRemaining` | **A** | — | 保持原状 | Rich, unobstructed VP1 (留余堂南望船舫池) capturing Chai Garden's famous boat-hall pond: reflectiv… |
| 23 | 织造署旧址 (`zhizaoshu-jiuzhi`) | `FlagshipRemaining` | **A** | — | 保持原状 | Crisp symmetrical VP1 (明池仰瞻瑞云峰) showcasing Suzhou's celebrated 瑞云峰 centered on its octagon… |
| 24 | 拥翠山庄 (`yongcui-shanzhuang`) | `FlagshipRemaining` | **C** | `GEOMETRY_ARTIFACT` `MISMATCH_SIGNATURE` | R8 已返工 | Severe terrain/paving intersection artifact across lower center/left: stretched low-res ge… |
| 25 | 燕园 (`yan-yuan`) | `FlagshipRemaining` | **C** | `GEOMETRY_ARTIFACT` `WALL_BLOCK_VP1` `CAMERA_ANGLE` | R8 已返工 | A blank white garden wall with a cropped moon gate intrudes across ~22% of the bottom-left… |
| 26 | 曾园 (`zeng-yuan`) | `FlagshipRemaining` | **C** | `OCCLUSION` `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Extreme tight framing and occlusion (meanLuma 79.69): VP1 is parked ~1m directly in front … |
| 27 | 赵园 (`zhao-yuan`) | `FlagshipRemaining` | **A** | — | 保持原状 | Outstanding, faithful VP1 (曲桥凌波望能静居) mirroring the real photo's expansive serene pond, gra… |
| 28 | 南园 (`taicang-nanyuan`) | `FlagshipRemaining` | **A** | — | 保持原状 | Vibrant, open VP1 (月波拱桥望大还琴楼): foreground stone arch bridge sweeps cleanly across reflecti… |
| 29 | 严家花园 (`yanjia-huayuan`) | `blueprintGenerator` | **C** | `OCCLUSION` `GEOMETRY_ARTIFACT` `CAMERA_ANGLE` | R8 已返工 | A massive weeping willow curtain directly in front of the camera blankets the entire left … |
| 30 | 启园 (`qi-yuan`) | `blueprintGenerator` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Severe wall block and signature mismatch: a wide white plaster wall with a lattice window … |
| 31 | 高义园 (`gaoyi-yuan`) | `blueprintGenerator` | **B** | `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Attractive autumn composition with blazing crimson maples (天平霜枫), yellow mountain cliffs (… |
| 32 | 静思园 (`jingsi-yuan`) | `blueprintGenerator` | **B** | `CAMERA_ANGLE` `MISMATCH_SIGNATURE` `OCCLUSION` | R8 已返工 | Key elements (鹤亭桥 red covered bridge, 鹤亭 pavilion, towering white 庆云峰 peak, pond reflectio… |
| 33 | 苏州博物馆花园 (`suzhou-museum-garden`) | `blueprintGenerator` | **A** | — | 保持原状 | Immediately recognizable and faithful VP1 (北望片石水墨云山) capturing I.M. Pei's iconic sliced-st… |
| 34 | 天香小筑 (`tianxiang-xiaozhu`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `MISMATCH_SIGNATURE` | R8 已返工 | Severe dual blockage obscuring ~80% of the viewport: a giant weeping willow fills the enti… |
| 35 | 北寺塔 (`beisi-ta`) | `Batch1_2` | **C** | `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Uses steep bird's-eye orbit mode (cameraMode: orbit, dim meanLuma 68.52) looking down onto… |
| 36 | 惠荫园 (`huiyin-yuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` | R8 已返工 | Extreme wall block: a blank white plaster wall and cropped 洞天 moon gate occupy ~70% of the… |
| 37 | 残粒园 (`canli-yuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, black-tiled coping, circular moon gate, and empty plaque frame bloc… |
| 38 | 遂园 (`sui-yuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white moon-gate wall and empty plaque frame cover ~72% of the viewport, framing… |
| 39 | 塔影园 (`taying-yuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | A white garden wall with black tile coping blocks the bottom ~32% of the frame, hiding the… |
| 40 | 万氏花园 (`wanshi-huayuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Camera stands obliquely right outside a white perimeter wall with two lattice windows and … |
| 41 | 慕园 (`mu-yuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Foreground white wall, black tile ridge, and moon-gate corner block the bottom ~36% of the… |
| 42 | 吴家花园 (`wujia-huayuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall with a lattice window and moon-gate corner blocks ~46% of the viewpo… |
| 43 | 绣园 (`xiu-yuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white moon-gate wall and empty plaque frame cover ~70% of the viewport. Inside … |
| 44 | 兴福禅寺 (`xingfu-chansi`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, black tile ridge, and moon-gate top lintel block the bottom ~40% of… |
| 45 | 松梅小圃 (`songmei-xiaopu`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Both a foreground white wall (~15%) and a large curved dark-tiled corridor roof directly b… |
| 46 | 方塔园 (`fangta-yuan`) | `Batch1_2` | **B** | `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Clean, open, unobstructed elevated orbit render with zero wall-blocking or clipping, clear… |
| 47 | 张厅 (`zhang-ting`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | Camera is jammed against a foreground white wall with a moon-gate corner and a blank textl… |
| 48 | 师俭堂锄经园 (`shijiantang-chujingyuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white moon-gate wall and empty plaque frame cover ~72% of the viewport. Through… |
| 49 | 耕乐堂 (`gengle-tang`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, black tile coping, moon gate, and '耕乐' plaque cover ~60% of the vie… |
| 50 | 陶氏花园 (`taoshi-huayuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile ridge, and oversized centered '陶然' plaque over a moon gate cov… |
| 51 | 雷氏别墅花园 (`leishi-bieshu`) | `Batch1_2` | **C** | `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall and black tile coping slice across the bottom ~22% of the frame, cut… |
| 52 | 墨园 (`mo-yuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground solid white wall with a lattice window corner and partial moon gate fills ~65% … |
| 53 | 顾氏花园 (`gushi-huayuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `CAMERA_ANGLE` | R8 已返工 | A diagonal foreground white wall and giant black-tiled eave slam across ~65% of the viewpo… |
| 54 | 双塔影园 (`shuangtaying-yuan`) | `Batch1_2` | **C** | `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | Crucial signature error: THREE background pagodas appear (one on the left plus two cluster… |
| 55 | 詹氏花园 (`zhanshi-huayuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Extreme wall block: a solid blank white wall and black tiled coping fill ~88% of the entir… |
| 56 | 唐寅故居遗址 (`tangyin-guju`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Solid foreground white wall with tiny corner edges of a lattice window and moon gate block… |
| 57 | 渔庄 (`yu-zhuang`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile ridge, empty plaque frame, and partial moon gate block the bot… |
| 58 | 古松园 (`gusong-yuan`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, black tile ridge, '古松园' plaque, and moon-gate top rim block the bot… |
| 59 | 保圣寺 (`baosheng-si`) | `Batch1_2` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Foreground white wall with black tile coping, lattice window, and moon-gate lintel covers … |
| 60 | 寒山别业遗址 (`hanshan-bieye`) | `Batch1_2` | **C** | `GEOMETRY_ARTIFACT` `OCCLUSION` `MISMATCH_SIGNATURE` | R8 已返工 | While the snow-dusted '听雪阁' pavilion, red plum blossoms, stone arch bridge, koi pond, and … |
| 61 | 石佛寺 (`shifo-si`) | `Batch1_2` | **B** | `CAMERA_ANGLE` `MISMATCH_SIGNATURE` | R8 已返工 | Strongest render in #037-#072: clean, open, well-centered axial framing of the crimson two… |
| 62 | 聚沙园 (`jusha-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, black tile coping, empty plaque frame, and moon-gate top block the … |
| 63 | 读书台 (`dushu-tai`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, black tile coping, empty plaque frame, and circular moon gate block… |
| 64 | 拂水山庄 (`fushui-shanzhuang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile coping, empty plaque frame, and moon gate cover ~55% of the vi… |
| 65 | 翁家花园 (`wengjia-huayuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile ridge, empty plaque frame, and moon gate cover ~62% of the vie… |
| 66 | 倚晴园 (`yiqing-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile coping, empty plaque frame, and moon gate occupy ~64% of the v… |
| 67 | 顾炎武故居 (`guyanwu-guju`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile coping, empty plaque frame, and moon gate block ~56% of the vi… |
| 68 | 恬庄榜眼府 (`tianzhuang-bangyanfu`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | Foreground white moon-gate wall and empty plaque frame cover ~62% of the viewport while im… |
| 69 | 枫华园 (`fenghua-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile ridge, empty plaque frame, and moon gate cover ~60% of the vie… |
| 70 | 先蚕祠花园 (`xiancanci-huayuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile coping, empty plaque frame, and off-center moon gate block ~72… |
| 71 | 珍珠塔园 (`zhenzhuta-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile coping, empty plaque frame, and moon gate cover ~52% of the vi… |
| 72 | 环翠山庄 (`huancui-shanzhuang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Foreground white wall, tile ridge, empty plaque frame, and moon gate cover ~65% of the vie… |
| 73 | 明轩实样 (`mingxuan-shiyang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~65% of VP1; empty black plaque frame clips across the top of … |
| 74 | 万景山庄 (`wanjing-shanzhuang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `OCCLUSION` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque frame clipping the arch; only ba… |
| 75 | 西溪环翠 (`xixi-huancui`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch, leaving only … |
| 76 | 一榭园 (`yixie-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; bare paving t… |
| 77 | 一枝园 (`yizhi-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `OCCLUSION` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~65% of VP1 with blank plaque clipping the arch; through the o… |
| 78 | 师俭园 (`shijian-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 (blank plaque clips arch), AND directly behind sit… |
| 79 | 南石皮记 (`nanshipiji`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | Monolithic flat white wall with a small trapezoidal/octagonal gate covers ~70% of VP1. Dea… |
| 80 | 玉涵堂 (`yuhan-tang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; inside the ar… |
| 81 | 铜观音寺花园 (`tongguanyinsi-huayuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~55% of VP1 (blank plaque clips arch) with stone stairs glimps… |
| 82 | 司徒庙后花园 (`situmiao-houhuayuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | Raised white moon-gate wall covers ~70% of VP1 with blank plaque clipping the top of the c… |
| 83 | 榜眼府第 (`bangyan-fudi`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `CAMERA_ANGLE` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~58% of VP1 (blank plaque clips arch) with only a dim glimpse … |
| 84 | 虹饮山房 (`hongyin-shanfang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; inside the ar… |
| 85 | 瑞园 (`rui-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; only empty fl… |
| 86 | 小筑春深 (`xiaozhu-chunshen`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | Generic white plaster moon-gate wall covers ~58% of VP1 (blank plaque clips arch) with dar… |
| 87 | 灵岩山寺花园 (`lingyanshansi-huayuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~55% of VP1 with blank plaque clipping the arch; inside the ar… |
| 88 | 乡畦小筑 (`xiangqi-xiaozhu`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; inside the ar… |
| 89 | 道勤小筑 (`daoqin-xiaozhu`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 (blank plaque clips arch), AND directly behind sit… |
| 90 | 醉石山庄 (`zuishi-shanzhuang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; inside the ar… |
| 91 | 后乐园 (`houle-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | Snowy winter atmosphere matches the real photo ('鸿广堂雪景'), and a snowy 2-story pavilion plu… |
| 92 | 端本园 (`duanben-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | Raised white moon-gate wall covers ~68% of VP1 (blank plaque clips top of circle), confini… |
| 93 | 南社通讯处旧址 (`nanshe-jiuzhi`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 (blank plaque clips arch), AND directly behind sit… |
| 94 | 尚志堂吴宅 (`shangzhitang-wuzhai`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~58% of VP1 with blank plaque clipping the arch. Inside the ar… |
| 95 | 全晋会馆 (`quanjin-huiguan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~58% of VP1 with blank plaque clipping the arch; inside the ar… |
| 96 | 忠王府 (`zhongwang-fu`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; inside the ar… |
| 97 | 墨客园 (`moke-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; inside the ar… |
| 98 | 揖秀园 (`yixiu-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 (blank plaque clips arch), AND directly behind sit… |
| 99 | 延林园 (`yanlin-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~62% of VP1 with blank plaque clipping the arch. Inside the ar… |
| 100 | 芥舟园 (`jiezhou-yuan`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | Raised white moon-gate wall covers ~65% of VP1 (blank plaque clips top of circle), trappin… |
| 101 | 石湖梅圃 (`shihu-meipu`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; inside the ar… |
| 102 | 嘉树堂 (`jiashu-tang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 (blank plaque clips arch), AND directly behind sit… |
| 103 | 维摩精舍 (`weimo-jingshe`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` | R8 已返工 | Monolithic flat white wall with a small trapezoidal/octagonal opening covers ~72% of VP1 (… |
| 104 | 惠和堂 (`huihe-tang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White begonia-gate ('海棠门') wall covers ~58% of VP1 (blank plaque clips top lobe), AND dire… |
| 105 | 怀古堂 (`huaigu-tang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White begonia-gate ('海棠门') wall covers ~62% of VP1 (blank plaque clips top lobe), AND dire… |
| 106 | 宝俭堂 (`baojian-tang`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `CAMERA_ANGLE` `OCCLUSION` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | White begonia-gate ('海棠门') wall covers ~58% of VP1 (blank plaque clips top lobe), AND dire… |
| 107 | 东山雕花楼 (`dongshan-diaohualou`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `OCCLUSION` `CAMERA_ANGLE` `MISMATCH_SIGNATURE` `GEOMETRY_ARTIFACT` | R8 已返工 | Massive white circular moon-gate wall covers ~72% of VP1 (blank plaque clips top of circle… |
| 108 | 雕花楼（任本堂） (`renbentang-diaohualou`) | `Batch3_4` | **C** | `WALL_BLOCK_VP1` `MISMATCH_SIGNATURE` `CAMERA_ANGLE` `GEOMETRY_ARTIFACT` | R8 已返工 | White moon-gate wall covers ~60% of VP1 with blank plaque clipping the arch; inside the ar… |
