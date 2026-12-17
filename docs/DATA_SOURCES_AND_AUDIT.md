# 苏州园林博览馆 · 数据来源、勘误日志与客观审计档案

> **定位声明**：本项目三维场景为基于苏州香山帮传统营造法式（35 类通用参数化构件）的程序化缩尺三维模型（非 1:1 激光点云或倾斜摄影测绘模型）。本文档记录全部 108 座园林官方名录来源、实景参照图授权、R9 数据勘误明细、可复现的 S9 客观保真审计基线，以及 R8 全 108 园盲审档案，供独立第三方直接从 Git 复核。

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

---

## 三、S9 外部客观保真审计基线（可一键复现）

任何贡献者或外部审查者均可在仓库根目录执行以下命令，实时独立复算全库 108 园合规指标、缩尺比例与世遗九园官方景点覆盖率：

```bash
npm run audit:fidelity             # 输出完整 Markdown 报表 + JSON 汇总
npm run audit:fidelity -- --json   # 输出纯 JSON 结构化数据
npm run audit:fidelity -- --strict # 若存在任何 S1–S7 不变量失败则返回非零退出码
```

### 3.1 当前基线实测结果（R9 数据对齐后）

- **内部自洽规范（S1–S7）**：**108 / 108 PASS**（失败 `0`；专属蓝图 `108`，回退模板 `0`；全部 9 项空间/穿模/遮挡不变量均为 `0`）
- **模型占地缩尺透明度（S9.2）**：
  - 官方面积总计：**1,244,762 ㎡** vs 程序化三维模型总占地：**166,329 ㎡**
  - 加权总缩尺比：**13.36%**；中位数缩尺比：**32.36%**（96 座为缩尺营造模型，12 座袖珍宅园采用 `1:1+` 展陈格网）
  - 最小缩尺比：寒山别业遗址（模型 `2,025㎡` / 实园 `168,000㎡` = `1.21%`）
  - 最大格网比：芥舟园（模型 `729㎡` / 实园 `200㎡` = `364.5%`）
- **世遗九园官方核心景点客观覆盖率（S9.3）**：**86 / 118（72.9%）**，实拍参照图覆盖 **27 座**（含全部 9 座世遗园）：

| 世遗名园 | 官方面积 (㎡) | 模型格网 | 模型占地 (㎡) | 缩尺比 | 官方核心景点覆盖 | 尚未在 3D 中单列覆盖的官方景点（客观记录） |
|---|---:|---|---:|---:|---|---|
| 拙政园 | 45,790 | 34×34 (51m) | 2,601 | 5.68% | **12 / 23 (52.2%)** | 秫香馆、涵青亭、天泉亭、缀云峰、松风水阁、玉兰堂、笠亭、宜两亭、倒影楼、浮翠阁、塔影亭 |
| 留园 | 20,390 | 32×32 (48m) | 2,304 | 11.30% | **11 / 16 (68.8%)** | 濠濮亭、小蓬莱、揖峰轩、石林小院、又一村 |
| 网师园 | 5,970 | 24×24 (36m) | 1,296 | 21.71% | **10 / 13 (76.9%)** | 万卷堂、撷秀楼、冷泉亭 |
| 环秀山庄 | 1,950 | 22×22 (33m) | 1,089 | 55.85% | **8 / 8 (100.0%)** | 全部覆盖 |
| 沧浪亭 | 14,460 | 28×28 (42m) | 1,764 | 12.20% | **8 / 11 (72.7%)** | 观鱼处、清香馆、闻妙香室 |
| 狮子林 | 11,120 | 28×28 (42m) | 1,764 | 15.86% | **11 / 13 (84.6%)** | 湖心亭、修竹阁 |
| 艺圃 | 5,450 | 24×24 (36m) | 1,296 | 23.78% | **7 / 10 (70.0%)** | 渡香桥、思嗜轩、池南土石假山 |
| 耦园 | 7,740 | 28×28 (42m) | 1,764 | 22.79% | **10 / 12 (83.3%)** | 还砚斋、西园湖石假山 |
| 退思园 | 5,670 | 28×28 (42m) | 1,764 | 31.11% | **9 / 12 (75.0%)** | 畹芗楼、坐春望月楼、清风月洞门 |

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
