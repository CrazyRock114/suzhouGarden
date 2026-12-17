# 苏州园林 3D 高保真营造工作规范与验收标准 v1.1

> **文档编号**：SZGM-3D-STD-v1.1  
> **基准样板**：拙政园 (`zhuozhengyuan` · R7.1 Gold-Standard Benchmark `828d0b5`，R8 全园实拍对齐升级)  
> **适用范围**：「苏州园林博览馆」全部 **108 座**《苏州园林名录》（第一至四批）官方园林数字孪生蓝图、实时三维建筑/假山/花木渲染管线，以及 DIY 造园工坊基础模板  
> **执行载体**：[`src/engine/blueprintBuilder.ts`](../src/engine/blueprintBuilder.ts)（自动规范化器 `enforceGoldStandard` + 合规审计器 `auditGardenAgainstStandard`）、[`src/engine/architectureModels.ts`](../src/engine/architectureModels.ts)、[`src/engine/volumetricRockery.ts`](../src/engine/volumetricRockery.ts)、[`src/engine/realisticFlora.ts`](../src/engine/realisticFlora.ts)、[`src/engine/GardenSceneEngine.ts`](../src/engine/GardenSceneEngine.ts)

---

## 0. 总则与体系架构

本规范沉淀自 **R7.1 拙政园金标样板** 的工程实践，旨在将香山帮传统营造法式与现代 WebGL 实时渲染工程约束固化为**可计算、可自动矫正、可一键验收**的统一质量标准，确保 108 座园林在空间格局、古建细部、假山叠石、四时花木、机位构图、园外姑苏古城衔接与运行性能上全部达到博物馆级高保真水准。

### 0.1 蓝图构建与合规护栏流水线

每一座园林蓝图经由 `BlueprintBuilder.build()` 与 `generateBlueprintForGarden()` 输出时，必须依次通过以下 6 级自动流水线：

```text
蓝图声明 (BlueprintBuilder DSL)
  ├─ 1. enforceGoldStandardTerrain()        [S1/S2/S4] 桥心清水保护、双端桥台落岸、主厅月台与洞门通行整平
  ├─ 2. finalizePlacement() · 荷池校验       [S1/S4]    荷池严格入水 + 拱桥 2.0m 满月倒影水廊净空
  ├─ 3. finalizePlacement() · 陆地归位       [S4]       非亲水构件严格离水，自动同步土山高程 yOffset
  ├─ 4. enforceGoldStandardRockeryClearance() [S4]      建筑-假山零穿模自动避让（兼顾水体/边界/视锥）
  ├─ 5. finalizePlacement() · 游线校验       [S4]       tourPath[0] 严格落于干地/桥廊可通行点，节点数 >= 2
  ├─ 6. ensureViewpointsClear()             [S5]       全部机位坐标与 4.5m 前向视锥无遮挡校验
  └─ 7. attachDossierCouplets()             [S7]       自动挂接园林志正宗匾额与楹联（当代几何馆除外）
```

> **零漂移原则**：`enforceGoldStandard()` 具备严格幂等性与无侵入性——凡已满足本规范的精工样板（如 R7.1 拙政园），规范化器不得对其地形格网、构件坐标、高程或机位产生任何漂移（`0` 字节差异）。

### 0.2 坐标系与旋转约定

全引擎采用 Three.js 右手 Y-up 世界坐标系（网格步长 `cellSize = 1.5m`，半跨 `halfSpan = (gridSize * cellSize) / 2`）。构件绕 Y 轴旋转 `rad = (el.rotation * Math.PI) / 180` 时：

- **局部 `+X`（桥跨/墙身/廊身轴向）** 映射至世界方向 `(cos(rad), 0, -sin(rad))`；
- **局部 `+Z`（厅堂正立面阶梯/洞门通行法向）** 映射至世界方向 `(sin(rad), 0, cos(rad))`；
- **地形高程基准**：`water = -0.52m`、`ground/moss = 0.00m`、`paving = +0.02m`、`path = +0.03m`、`mound = +1.15m`（叠加缓坡丘包起伏）。

---

## S1. 拱桥真圆弧与跨水双端落岸规范

### 1.1 香山帮石拱桥真圆弧几何约束

所有传统单孔青石拱桥 (`bridge_arch`，除平石栏板桥如环秀山庄飞雪石桥外) 必须满足：

1. **数学无自交真圆弧券腹**：
   - 标准跨度 `span = 5.80m`（半跨 `2.90m`），桥面净宽 `1.62m`；
   - 拱券内弧采用圆心 `(0, -0.78)`、半径 `R = 1.98m` 的真圆弧，拱顶内沿高 `+1.20m`，起券脚位于 `(±1.828m, -0.02m)`，桥基深锚至 `-0.72m`；
   - 抛物线桥面方程 `deckY(x) = 1.62 - 1.38 * (x / 2.9)^2`，拱顶最小实石厚度 `minCrownThickness = 1.62 - 1.20 = 0.42m >= 0.36m`，全跨段严格满足**零自交、零穿薄**。
2. **传统砌筑细部完整**：
   - 15 块放射状楔形青石拱券石 (`voussoirCount = 15`) + 居中凸出龙门石 (`keystone`)；
   - 双侧立面弧形桥面压顶线脚与下缘阴线；
   - 顶部平置拱心石板 + 左右各 7 级青石踏步及挑口防滑沿；
   - 完整青石望柱栏板系统（弧形地栿 + 浮雕栏板 + 每侧 7 根莲花望柱 + 弧形寻杖扶手）。
3. **曲桥与水廊桥基准跨度**：
   - 传统九曲/折线青石桥 (`bridge_zigzag`) 基准跨度 `6.20m`（苏博极简几何木桥 `subo_geometric` 为 `7.00m`），配置双排入水石墩、压边石、板缝浮雕及转角莲花望柱；
   - 跨水拱廊桥 (`corridor_water`) 基准跨度 `6.40m`（小飞虹型廊桥 `/飞虹|廊桥|桥/` 为 `7.60m`），含弧形朱栏花格、暗栗木柱架、满堂挂落与双向卷棚瓦顶。

### 1.2 跨水通航、满月倒影净空与双端落岸约束

1. **桥心净水通航**：凡有水园林（`waterCells > 8`，自动豁免无水山地园林如拥翠山庄），每座 `bridge_arch`、`bridge_zigzag`、`corridor_water` 桥心轴向 `±0.90m`（短跨按 `min(0.9, halfSpan * 0.45)`）采样点必须全部位于 `water` 格网之上，严禁桥梁跨坐于干地土坡或铺装之上。
2. **拱桥满月倒影净空区**：每座 `bridge_arch` 桥心半径 **`2.0m` 内严禁布置 `lotus_pond`**，保证 `1024×1024` 平面镜面水体完整映出半圆拱券与水面倒影合璧而成的「满月桥影」。规范化器自动将侵入该区域的荷池移至 `>= 2.4m` 外的开阔深水格。
3. **双端桥台稳固落岸**：每座非 `subo_geometric` 跨水桥梁的正负两端（桥端 `±halfSpan` 与岸台 `±(halfSpan + 0.5m)`）不得同时悬空落水；凡两端之一悬空于水面时，`enforceGoldStandardTerrain()` 自动在 `±(halfSpan + 0.5m)` 处铺设紧凑的 1 格青石 `paving` 岸台（并避让受保护桥心水域），且与游览步道自然衔接。

### 1.3 验收指标

- `bridgeWaterSpanIssues === 0`
- `bridgeFloatingEndIssues === 0`

---

## S2. 连续廊墙围合与零浮空断节规范

### 2.1 外围粉墙与云墙法式

1. **完整墙身层次与洞门门额法式**：所有外围粉墙 (`wall_white` / `wall_lattice` / `cloud_wall`) 必须具备落地青石勒脚 (`plinth`)、砖砌墙柱垛 (`pilaster`)、粉刷墙面与青灰小青瓦双坡压顶；云墙采用连续波状起伏墙脊与双坡瓦顶收边，严禁墙底悬空或漏光。满月门 (`gate_moon`) 与海棠门 (`gate_begonia`) 仅在存在非空有效题额文字（`trim().length >= 1`）时方生成正面砖雕门额框与匾额（杜绝空白黑框），且门额必须置于拱券砖套顶点之上 `>= 0.14m` 净白粉墙带内，严禁与拱圈顶部曲线穿插。
2. **洞门通行整平与铺装零斜撕**：全园每座满月洞门 (`gate_moon`) 与海棠花洞门 (`gate_begonia`) 的园内两侧门坎外 `1.35m` 处必须为可通行干地 `path` / `paving`；地形网格采用 `3×` 精细细分保持庭院 `paving`/`path` 与池岸驳岸平齐，严禁相邻土丘斜向撕裂铺装砖面或使池边铺装塌陷成坑。

### 2.2 连续游廊与院落空间围合

1. **零孤立断节短廊**：直廊 (`corridor_straight`) 与转角廊 (`corridor_corner`) 须首尾相接形成连续围合廊道或半围合复廊体系（接缝重叠容差 `±0.10m`），配合鹅颈美人靠 (`Meirenkao`)，严禁在场地中散落孤立、悬空、无归属的随机单节短廊。
2. **四隅饱满、零空白背角**：园林前、中、后景及东北/西北/东南/西南四隅均须有主厅、次院书轩、半亭、花窗隔墙、游廊、太湖石峰、花木竹丛或石灯石桌有机收束，杜绝大面积光秃空白死角或裸露单调底墙。
3. **主厅堂月台整平**：每座古典主厅 (`hall_main`)、鸳鸯厅 (`hall_mandarin`) 与楼阁 (`tower`) 的建筑中心及正立面台阶前缘（`2.05m–2.45m * scale`）须坐落于平整干地 `paving` / `path` / `ground` 月台之上，严禁主厅台阶直接探空落入水中或杂乱荒苔。

---

## S3. 前中后景古建精细度一致规范

### 3.1 `three@0.175.0` 实体挤出封口铁律

`three@0.175.0` 中 `THREE.ExtrudeGeometry` 在 `bevelEnabled: false` 时会遗漏前后封口面导致模型空壳破洞。因此全项目所有挤出构件（山花板、博风板、雀替、云墙、月洞门环套、扇形亭墙、石舫船体、桥拱压顶等全部 23+ 处）**严禁直接使用 `bevelEnabled: false`**，必须统一通过 `createSolidExtrudeGeometry(shape, depth, centerZ)` 工厂生成（对称 `±0.002m` 微倒角、净厚精确守恒、法线单位化、100% 实心封口）。

### 3.2 前中后景全构件统一精工标准

无论处于主轴前景还是次院背景，同级别古建必须保持同等建模精度，严禁远景/后景以粗模方块敷衍：

1. **厅堂与书轩 (`hall_main` / `hall_mandarin` / `study` / `waterside_lounge`)**：
   - 青石须弥座/台明 + 阶梯踏跺 + 垂带石栏；遵循香山帮奇数开间法式（三开间 / 五开间），正立面居中「明间」敞开对应踏跺台阶，严禁中柱或裙板挡门；
   - 圆柱磉墩 + 斗栱/雀替 (`addQueti`) + 月梁 (`addCrescentBeam`) + 立体木框格心挂落 (`addFramedGualuo`)；
   - 正立面隔扇门窗 + 两侧山墙支摘窗 + 屋顶歇山/硬山/卷棚曲面瓦垄 + 翘角吻兽 + 山花博风板/悬鱼/苏式马头墙；
   - 府第、会馆、祠堂与古宅类园林按真实形制启用 `courtyard_hall` 大气院落厅堂变体，重檐承重台座稳固嵌接下檐屋脊，二层木柱直接落坐木质平座/承重梁（严禁二层出现悬空于瓦面之上的灰石柱础）。
2. **楼阁与石舫 (`tower` / `stone_boat`)**：
   - 楼阁二层须具备完整悬挑平座阳台、周圈鹅颈/寻杖栏杆、落地木柱座、重檐飞角与二层隔扇花窗（如见山楼、明瑟楼、冠云楼）；
   - 石舫须具备船尾泊岸、船首探水之立体石雕船体、前敞亭、中花厅、后二层澄观楼与挂落花灯（如拙政园香洲）。
3. **体积假山 (`volumetricRockery.ts`)**：
   - 全部太湖石峰、洞壑、黄石假山、须弥座基座及散置石须深锚入地 `y <= -0.18m`，杜绝洞腿、外挑石脚或基座边角在斜坡/铺装上悬空；
   - 太湖石峰与洞壑采用 3D Surface-Nets 等值面体积雕琢工艺，呈现真实「瘦、皱、漏、透」多孔溶蚀造型与自然温润风化银灰石灰岩 PBR 材质（抑制正午强光粉白过曝）；
   - 黄石假山采用真实折裂节理块面与暖赭黄花岗岩层理纹理，内嵌登峰石阶必须为直抵地底（`y = -0.24m`）且深嵌山腹的连续实心石砌踏步（杜绝薄片浮空台阶与缝隙透光），并配套冬季贴合积雪覆层；
   - 当代片石假山 (`subo_sliced_stone`) 保留贝聿铭泰山剖片石水墨构图。
4. **零球体高精度花木 (`realisticFlora.ts`)**：
   - **严禁使用任何球体/多面体 (`SphereGeometry` / `IcosahedronGeometry` / `DodecahedronGeometry`) 充当树冠**；
   - 全树种采用平行传输渐变曲枝骨架（含板根，单树 1 Draw Call 合并）+ 80–170 张 `512×512` 球面法线传递体积枝叶卡片（带 BFS RGB 边缘溢色消除 Mipmap 黑白边）；
   - 垂柳 (`tree_willow`) 统一采用 R5.1 三层抛物线喷泉拱形连续垂丝冠幕，自然垂落拂水。

### 3.3 验收指标

- `buildingCount >= 2`
- 全工程 `ExtrudeGeometry({ bevelEnabled: false })` 数量 `=== 0`

---

## S4. 跨介质防错位与零穿模规范

### 4.1 水陆介质刚性边界

1. **零陆地荷花池**：所有 `lotus_pond` 必须严格位于 `water` 格网之上；无水园林 (`waterCells === 0`) 自动剔除荷池，确保 `dryLotusCount === 0`。
2. **零非亲水构件落水**：除 `AQUATIC_OR_WATERSIDE_KINDS`（`lotus_pond`、`waterside_lounge`、`stone_boat`、`corridor_water`、`bridge_zigzag`、`bridge_arch`、`stepping_stones`）外，任何建筑、假山、树木、墙体、石灯、石桌均严禁落入 `water` 格网，确保 `dryElementInWaterCount === 0`。

### 4.2 建筑与假山零穿模规范

1. **物理包络半径表**（与 3D 实际柱网/台明/体积石块尺寸一致，按 `el.scale` 等比缩放）：

| 构件类别 | `ElementKind` | 基准水平包络半径 (m) |
|---|---|---|
| 主厅 / 鸳鸯厅 | `hall_main` / `hall_mandarin` | `2.35` / `2.55` |
| 书轩 / 水榭 / 楼阁 | `study` / `waterside_lounge` / `tower` | `1.85` / `2.00` / `2.05` |
| 石舫 | `stone_boat` | `1.85` |
| 六角亭 / 四角亭 / 扇亭 / 半亭 | `pavilion_hex` / `pavilion_square` / `pavilion_fan` / `pavilion_half` | `1.65` / `1.55` / `1.60` / `1.20` |
| 大型假山 | `rock_yellow_hill` / `rock_cave` / `rock_taihu_peak` | `1.60` / `1.45` / `1.00` |

2. **碰撞判定与高差豁免**：
   - 对每一对 `(building, largeRockery)`（豁免 `subo_sliced_stone` 剖片山石），若满足同层高差条件 `building.yOffset < rock.yOffset + 2.4`（即非高架于山峰之巅的山地亭台），则水平中心距必须严格满足：
     $$\mathrm{dist}(b, r) \ge R_{\mathrm{building}}(b) + R_{\mathrm{rock}}(r) - 0.02\text{m}$$
   - 违规时，`enforceGoldStandardRockeryClearance()` 自动沿背离建筑的径向平滑外推假山至最近干地空位，同步验证不落水、不越围墙、不与其它建筑冲突且不遮挡既有经典机位，确保全库 **108/108 园林零亭山穿模**。
3. **游览路径起点合法**：`tourPath.length >= 2`，且起点 `tourPath[0]` 必须位于围墙边界内（`halfSpan - 0.5m`）、干燥陆地或跨水桥廊之上，严禁陷入实体墙体、建筑或水域。

### 4.3 验收指标

- `dryLotusCount === 0`
- `dryElementInWaterCount === 0`
- `buildingRockCollisions === 0`
- `badTourStart === false`

---

## S5. 经典机位无遮挡与景深构图规范

### 5.1 机位配置与层次构图

1. **数量与类型门槛**：每座园林必须提供 **`>= 3` 个**策划机位（推荐 3–6 个），涵盖：
   - **主轴全景/临池对景** (`viewpoint`)：清晰呈现「前景驳岸/荷柳 — 中景拱桥/水亭 — 后景厅堂/游廊/假山 — 远景姑苏屋脊/借景古塔」四层景深；
   - **经典洞门/花窗框景** (`framing`)：至少包含 1 个近人眼高（`y ≈ 1.45–1.75m`）透过满月门、海棠门或花窗框收主景的经典构图；
   - **特色地标近观或制高俯瞰** (`viewpoint`)：如拱桥低角度满月倒影特写、石舫水廊或楼阁全景鸟瞰。
2. **零遮挡视锥约束**：
   - 相机高度须高于地表 `max(0.55m, groundY + 0.45m)`；
   - 相机自身不得嵌入任何实体构件碰撞盒（外扩 `0.35m`）；
   - `cameraPos -> lookAt` 前向 **`4.5m` 锥形视廊**（扩张容差 `0.22 + 0.04 * d`）内不得存在实体遮挡物（`mode === 'framing'` 机位合法允许穿过 `gate_moon`、`gate_begonia`、`wall_lattice` 框景孔洞及人眼高通透游廊 `py <= yOffset + 2.55m`）。
3. **远景借景视廊洁净**：对北寺塔、虎丘塔、瑞光塔等真实地理坐标远景借景古塔，园外林冠与天际线必须保留 `±9.2°` 洁净视廊（`GardenSceneEngine.rebuildBackdropForest`），保证塔影清晰入画；且双塔影园等主题借景园须去重无关远塔，杜绝双塔变三塔。
4. **首机位 VP1 防挡墙与防穿模铁律（v1.1 新增强制门禁）**：
   - **禁止以 `framing` 作为默认首机位**：`viewpoints[0]`（VP1）必须为园内开阔主景视角（`mode === 'viewpoint'`），经典月洞门/海棠门/漏窗框景统一置于 `VP2`–`VP4`，严禁用户进入园林第一时间面对大面积粉墙阻挡；
   - **三射线扇区防挡墙校验**：以 `vp1.cameraPos -> vp1.lookAt` 水平主轴及其左右 **`-16° / 0° / +16°`** 三条水平射线，在前向 **`min(8.5m, 0.72 × distToTarget)`** 景深区间内逐点检测所有围墙/花窗墙/云墙/月洞门/海棠门 (`wall_white` / `wall_lattice` / `cloud_wall` / `gate_moon` / `gate_begonia`)；若 **`>= 2/3` 射线**命中墙门构件，判定为 `VP1 挡墙违规`（`vp1WallBlockedIssues++`），必须将 VP1 前移入园或移至临池开阔岸台。

### 5.2 验收指标

- `viewpointCount >= 3`
- `occludedViewpoints === 0`
- `vp1WallBlockedIssues === 0`（v1.1 强制门禁）
- `duplicateViewpoints === 0`（全园策划机位名称严格唯一，杜绝重复胶囊标签）

---

## S6. 园外姑苏古城民居与林冠衔接规范

1. **古城民居天际线（城市园林）**：非山地园林在围墙外 `7.6m–20.2m` 处无缝生成双排错落姑苏粉墙黛瓦民居集群（单层 `3.25–3.80m`、二层 `4.35–5.30m`、带步步高升苏式马头墙与里弄粉墙，低于 `20m+` 远景古塔且留出约 10% 庭院林隙与外河水道缺口）。苏博北粉墙外侧保持纯净翠林，维持贝聿铭「以壁为纸」构图。
2. **山林绿岭与古镇地理边界（杜绝现代摩天楼穿帮）**：天平山、虎丘、灵岩山、穹窿山等山地园林园外以连绵苍翠丘陵林冠自然衔接；苏州工业园区「东方之门 / 金鸡湖现代天际线」**严格限定于姑苏区/工业园区 `<= 10km` 城市视线范围内**，严禁出现在吴江、同里、常熟、太仓、昆山、张家港、周庄、甪直、木渎、东山、西山等古镇与山水园林背景中。
3. **外延地裙零漏光**：园外地坪裙边 (`outerApronMesh`) 紧贴围墙底脚向外平滑延展并融入江南淡霭雾效，做到 `0` 墙脚漏光、`0` 水池底部穿帮。
4. **六层垂直拆解联动**：当用户开启建筑/园林 6 层垂直爆炸拆解或隐藏植物层时，`backdropForestGroup`（含古城民居与围墙外林冠）自动洁净隐藏，不干扰内部空间结构剖析。

---

## S7. 文化真实度与四时花木完整度规范

1. **正宗题名与匾额**：所有古典园林建筑（豁免当代极简 `subo_geometric` 展馆）均须具备源自史料与《苏州园林志》的真实亭台楼阁名称及高清晰书法匾额 (`plaqueText`)，全园古典建筑匾额覆盖率 `plaqueCoverage >= 0.50`（经自动补全后全库目标 `>= 0.95`）。
2. **楹联木刻全覆盖**：`attachDossierCouplets()` 自动将 `GardenRecord.dossier.literature.couplets` 中 4–11 字对仗工整的历代名联按方位优先匹配挂接至厅堂、鸳鸯厅、书轩与水榭柱面（不覆盖手工题联、不重复同联、不侵扰当代 `subo_geometric` 建筑），每座古典园林至少具备 `>= 1` 副正宗楹联（多联大园自动挂接至 2 副以上）。
3. **四时花木与驳岸生境**：
   - 每座园林至少配置 `floraCount >= 4` 组核心乔木/竹石花木，兼顾春梅玉兰、夏荷垂柳、秋枫丹桂、冬松古柏的四时季相更替，并与园林真实典故高度契合（如司徒庙「清奇古怪」四汉柏、石湖梅圃、天平山古枫林、忠王府文徵明手植紫藤）；
   - 水岸自动敷设自然湖石驳岸、水草芦苇、蕨类与墙脚灌木丛，消除生硬直角水泥岸线。

### 7.1 验收指标

- `floraCount >= 4`
- `plaqueCoverage >= 0.50`（当代 `subo_geometric` 园林自动记为 `1.0`）
- 古典园林 `coupletCount >= 1`（当代 `subo_geometric` 园林豁免）

---

## S8. 实时性能与 WebGL 零泄漏规范

1. **编译与类型零错误**：`npx tsc --noEmit` 必须 0 错误；`npm run build`（Vite 生产构建）必须 0 告警、0 打包失败。
2. **渲染零报错**：运行时 `gl.getError() === 0`，Console 零未捕获异常与 shader 编译警告。
3. **显存与资源零泄漏**：在四季/晨昏/雨雪天气连续切换及造园工坊笔刷涂绘压力测试下，几何体增量 `geoDelta === 0`、纹理增量 `texDelta === 0`（共享几何体与材质缓存通过统一清理器彻底释放）。
4. **渲染合批与桌面流畅帧率**：园外古城民居按材质合并为 4 个静态 Draw Call、园外林冠与树干采用 `InstancedMesh` 批处理、每株精细树木骨架合并为 1 Draw Call、平面水镜反射贴图复用 `1024×1024` 持久 RenderTarget，保障桌面端全尺寸视口丝滑交互帧率。

---

## 9. 程序化合规审计接口与验收标准汇总

[`src/engine/blueprintBuilder.ts`](../src/engine/blueprintBuilder.ts) 导出零依赖纯函数 `auditGardenAgainstStandard(bp: GardenBlueprint): StandardAuditReport`，可在 Node.js 或浏览器端数毫秒内完成全库 **108 座园林**自动化合规验收。

### 9.1 `StandardAuditReport` 验收指标矩阵

| 字段名 | 所属规范 | 合格门槛 | 语义说明 |
|---|---|---|---|
| `dryLotusCount` | S4 | `=== 0` | 误落陆地的荷花池数量 |
| `dryElementInWaterCount` | S4 | `=== 0` | 误入水体的非亲水构件数量 |
| `buildingRockCollisions` | S4 | `=== 0` | 同高程建筑-假山穿模对数 |
| `bridgeWaterSpanIssues` | S1 | `=== 0` | 桥心未跨清水或拱桥 2.0m 倒影区被荷池遮挡次数 |
| `bridgeFloatingEndIssues` | S1 | `=== 0` | 跨水桥廊桥台悬空落水端点数 |
| `occludedViewpoints` | S5 | `=== 0` | 相机低地、嵌模或前向 4.5m 视锥被遮挡机位数 |
| `vp1WallBlockedIssues` | S5 (v1.1) | `=== 0` | 首机位 VP1 误设 `framing` 或前向 `min(8.5m, 0.72d)` 扇区 `>= 2/3` 射线被墙门遮挡次数 |
| `duplicateViewpoints` | S5 | `=== 0` | 同园重复命名的机位数量 |
| `badTourStart` | S4 | `=== false` | `tourPath` 不足 2 点或起点越界/落水/嵌模 |
| `viewpointCount` | S5 | `>= 3` | 策划经典机位总数 |
| `elementCount` | S2/S3 | 信息统计 | 蓝图构件总数 |
| `buildingCount` | S3 | `>= 2` | 主体古建总数 |
| `floraCount` | S7 | `>= 4` | 花木植物总数 |
| `plaqueCoverage` | S7 | `>= 0.50` | 古典建筑匾额覆盖率（`0..1`） |
| `coupletCount` | S7 | 古典园 `>= 1` | 挂接楹联数量（纯 `subo_geometric` 豁免） |
| `passed` | S1–S7 | `=== true` | 全部量化门禁通过标志（`issues.length === 0`） |
| `issues` | S1–S7 | `[]` | 所有不合规项的精准中文诊断清单 |

### 9.2 108 园一键合规审计示例

```ts
import { loadFullGardensCatalog } from './src/data/index';
import { generateBlueprintForGarden } from './src/engine/blueprintGenerator';
import { auditGardenAgainstStandard } from './src/engine/blueprintBuilder';

const gardens = await loadFullGardensCatalog();
const reports = gardens.map((g) => auditGardenAgainstStandard(generateBlueprintForGarden(g)));
const failed = reports.filter((r) => !r.passed);
console.log(`合规通过：${reports.length - failed.length} / ${reports.length}`);
```

---

*本标准自 R7.2 版本起作为「苏州园林博览馆」全量 108 座园林蓝图入库与三维引擎迭代的强制验收基准执行。*
