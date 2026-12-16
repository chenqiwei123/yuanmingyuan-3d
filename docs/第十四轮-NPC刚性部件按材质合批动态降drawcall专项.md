# 圆明园 3D 复原 · 第十四轮：NPC 刚性部件按材质无损合批（动态类降 draw call，#123）

> 承接第十三轮（远端 main `e893795`，#122 近场根级静态合批 + glb 动画安全合批 + 树空间分块）。第十三轮 §7.5 把「人物/NPC 部件同材质合批」列为下一性能批的**首要杠杆**。本轮先用**渲染口径 rank 探针**权威归因（排除隐藏 HLOD 子树与视锥外对象的遍历口径虚高），确认 NPC 是主视角最大的动态 draw call 来源，随后在 `js/npc.js` 落地**NPC 刚性部件按材质无损合批**：只合并 head/body/hem/四肢等动画 pivot 的**直接 Mesh 子节点**，按材质 UUID 分桶烘焙到 pivot 局部空间，**绝不递归进动画子 pivot**，从而在完整保留摆臂/摆腿/转头/袍摆动画与全部外观的前提下，把单个近距 NPC 从约 41 个 mesh 压到约 26 个。代码提交 **`d8a40cb`**（5 文件，+97/−4）。

---

## 一、本轮目标与对标点

#122 已把**静态**合批可挖部分基本耗尽（94 景建筑根 + 两个 glb + 树分块），最密近景标准构图仍 1090–1139 calls。剩余 calls 主要来自**不可静态合批的动态/生态内容**与已近视觉下限的建筑本体。本轮对应商业引擎里「**角色刚性部件合并 / 动态网格按材质合批（Rigid-part Batching）**」：

| 商业引擎 / 通行做法 | 本项目本轮动作 | 状态 |
|---|---|---|
| 角色/道具由多个小 mesh 拼成、共享少量材质时，把**同一动画节点下不独立运动的刚性部件**按材质合并为每材质一个 mesh | `mergeRigidChildren(pivot)`：只合并指定 pivot 的**直接 Mesh 子节点**，按 `material.uuid` 分桶、烘焙到 pivot 局部、`mergeGeometries` 挂回同一 pivot | 已闭环 |
| 合批不得破坏骨骼/层级动画 | NPC **不是 SkinnedMesh**，而是 `Group` 层级 + pivot 驱动（head/body/armL/armR/legL/legR/hem）；只合并各 pivot 的直接 mesh，**不递归**进 arm/leg/head/hem 等动画子 pivot，动画层级与变换原样保留 | 已闭环（运行时跟随断言 + 特写目检） |
| 合批不得丢材质/贴图/阴影/外观 | 保留原材质与贴图，`cast/receiveShadow` 取桶内 OR；几何只留 position/normal/uv、清 groups、`applyMatrix4(mesh.matrix)` 烘焙；不 dispose 源几何 | 已闭环（三角面零损失 + 特写对比） |
| 灰度开关 / A-B / 可观测 | `?npcmerge=0` 回退到 #122 前逐 mesh 形态（默认开）；`g.userData.personMerge` 记录每 pivot 桶统计，合并体打 `userData.npcMerged` 标记 | 已闭环 |
| 主视角 calls ≤800（冲刺 ≤600） | 固定种子同布局 A/B 三机位总 calls **−144/−263/−104**，但最密近景仍 **910–995**，**硬线未达**；剩余为建筑本体、NPC 密度、野生动物、草/树分块等（见第七节） | 机制达成、硬线未达，转下一性能批 |

---

## 二、改前基线与测量口径

### 2.1 权威归因：渲染口径 rank（`probes123/rank123.mjs`，旧代码 `e893795`）

第十三轮报告 §7.3 的旧 rank 是**遍历口径**（含隐藏 HLOD 子树、视锥外对象），会虚高，不能直接用于归因。本轮新写探针，运行时 hook `renderer.renderBufferDirect` 与 `renderer.renderSprite`，按 `camera===D.camera` 区分**主相机 pass** 与**阴影相机 pass**，再按「暴露引用（player/npcs/wildlife/fishes/birds/grassField）+ 顶层 scene 根 `userData/name` + 材质/对象类型」分类。主相机桶合计与 `renderer.info.render.calls` **逐机位完全相等**（1096=1096、1055=1055、1082=1082），证明分类权威：

| 机位（spotStop 标准构图） | 主 pass calls | NPC | building | wildlife | tree-chunk | grass | sprite | fish | 其余 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 正大光明 X=−65.8 Z=29.4 | 1096 | **282** | 359 | 95 | 81 | 67 | 40 | 36 | 136 |
| 九洲清晏 X=−65.8 Z=4.2 | 1055 | **351** | 415 | 46 | 65 | 52 | 15 | 21 | 90 |
| 上下天光 X=−40.6 Z=−37.8 | 1082 | **643** | 312 | 0 | 42 | 31 | 12 | 0 | 42 |

- **NPC 是最大的动态杠杆**：每个近距 NPC 根约 **39–42 calls、15–19 种材质**（五官/发帽/服饰/鞋帽等小 mesh），三机位约 7/9/16 个近距 NPC。
- 其后 building 359/415/312（每 sceneId 根 9–27 calls、mats=calls，近视觉下限）、tree-chunk 81/65/42（仅 5 材质）、grass 67/52/31（全为 InstancedMesh、1 材质，却是最大三角面消耗 164 万/120 万/77 万）、wildlife 95/46/0、sprite 40/15/12、fish 36/21/0。
- 阴影深度 pass 另有 1050/1638/2594 次 draw（`MeshDepthMaterial`，旧代码 NPC 阴影 323/728/1457）。经核对 vendored three r160 源码：`render()` 先 `shadowMap.render`、再 `info.reset()`、最后渲染主场景，故 **`info.render.calls` 只统计主相机 pass**，阴影开销真实存在但不计入 ≤800 预算指标（归 #128 真机 FPS）。

### 2.2 本轮 A/B 口径（固定种子，同布局，仅切 `npcmerge`）

- **机位/取数**：沿用第十三轮 `spotStop` 标准构图（`pos=[X,7,Z+14]→[X,3,Z]`），`controls.enabled=false` → `hlod.update()` → `cull.update()` → 手动 `renderer.render` → 读 `renderer.info.render.calls/triangles` 与 rank 分类。
- **固定种子（关键改进）**：通过 CDP `Page.addScriptToEvaluateOnNewDocument` 在页面脚本前注入确定性 `Math.random`（mulberry32，种子 20261217），使 `full` 与 `npc0` 两个独立全新 profile 加载得到**同一套初始 NPC 布局/角色/路线**，唯一变量是 `?npcmerge=0` 开关。
- **残留噪声声明**：NPC 行走用真实 `dt` 积分，1.8s 静置窗口内 rAF 帧数/时序跨 load 略有差异，测量瞬间 NPC 朝向/位置有亚米级漂移，导致视锥边缘少量非 NPC 对象分类波动（总 calls 差与 NPC 分类差有 ±13 以内残差）；但 NPC 类别占绝对主导，因果结论稳健。另做一次**不固定种子**的随机布局复跑作为旁证。
- **环境**：Windows 本机 headless Chrome（CDP，ANGLE D3D11，1600×913），探针自托管动态端口 + 独立 profile + 硬超时 + 进程树强杀；8123 端口被无关沙箱服务占用（PID 17204），本轮不杀、一律动态端口。

---

## 三、落地清单（算法）

### 3.1 `mergeRigidChildren(pivot)` —— 动画 pivot 直接子节点按材质合批（`js/npc.js`）

1. **候选筛选（只收刚性直接 mesh）**：遍历 `pivot.children`，仅保留 `isMesh` 且非 `InstancedMesh/SkinnedMesh`、**自身无子节点**、无 `userData.noMerge`、材质为 `MeshStandard/Phong/LambertMaterial`（排除透明/多材质）、`visible`、有 position 属性、无 morph 的对象。
2. **按材质 UUID 分桶**：桶内 `<2` 个 mesh 直接跳过（单 mesh 无收益，保留原样，例如嘴、官帽金顶等单件）。
3. **烘焙到 pivot 局部空间**：每个 mesh 几何 `index?toNonIndexed():clone()`，缺 normal 则 `computeVertexNormals`、缺 uv 则补零 uv；只保留 `position/normal/uv`（删除 color/morph 等不一致属性，NPC 部件无顶点色）；清空 `groups`；`applyMatrix4(mesh.matrix)` 把源 mesh 相对 pivot 的局部变换烘焙进顶点。
4. **合并挂回**：`mergeGeometries(geos,false)` 成一个合并 mesh，`castShadow/receiveShadow` 取桶内 OR，打 `userData.npcMerged=true`，`pivot.add(merged)` 后从 pivot 移除源 mesh；刷新 boundingBox/Sphere。
5. **失败安全**：单桶任一步异常或合并失败，该桶临时几何 `dispose()`、**源几何不 dispose**（避免共享几何被误释放）、源 mesh 原样保留；累计 `buckets/meshesIn/meshesOut/failed`。

### 3.2 接入点与动画层级保护

- 在 `makePerson(role)` 内、LOD 建立后、`shadowify(g)` 之前，对 `head/body/hem/armL/armR/legL/legR` 七个 pivot 各调一次 `mergeRigidChildren`，统计写入 `g.userData.personMerge`。
- **关键边界**：`head/body/hem` 本身是动画 pivot，其下的 `armL/armR/legL/legR/head/hem` 是 **Group 子节点**（被 `ch.isMesh` 过滤），不会被递归合并；因此摆臂/摆腿/转头/袍摆的层级与 `animatePerson` 驱动的 pivot 旋转**完全不变**。四肢 pivot 的直接 mesh 材质各异（袖/袖口/手、裤/鞋），桶内均 <2，自然 no-op。
- **哪吒提前返回不受影响**：`makePerson('nezha')` 在函数开头 `return buildNezha(g)`，不走本轮合批（哪吒是玩家主角，独立精模）。
- 远距 LOD 代理 `buildNpcProxy`（单 mesh 顶点色）在合批之后才挂到 LOD，且 `proxy.castShadow=false`，不受影响。

### 3.3 灰度开关与版本链

- 模块级 `NPC_MERGE = !/^(0|false|off)$/i.test(new URLSearchParams(location.search).get('npcmerge') || '1')`，默认开；`?npcmerge=0` 关闭（`personMerge` 不写入，逐 mesh 形态）。
- `garden.js` / `tour.js` 的 npc import 升级为 `./npc.js?v=15`；`garden.html` `garden.js?v=70→v71`、`tour.html` `tour.js?v=51→v52`。

---

## 四、安全与正确性

1. **动画存活 + 刚性跟随（运行时断言，`probes123/anim123.mjs`，零异常）**：对一个 official NPC 采样——
   - 附着：head 9 个、body 2 个、hem 1 个 `npcMerged` 合并体，`parentOk=true`，合并体 `matrixWorld` 与 pivot `matrixWorld` 的 16 元素最大差 **`maxMatrixWorldDiff=0`**（局部单位阵、几何已烘焙，严格刚性挂在 pivot 上）。
   - 动画：900ms 内 head/body/hem/armL/armR/legL/legR 旋转均变化（摆臂 0.861rad、摆腿 0.620rad、袍摆 0.258rad、body 0.086rad、head 0.014rad）；12 个合并体的世界旋转同步变化（head 0.2658 / body 0.2639 / hem 0.2689），`anyMergedFollowed=true`，证明合并体随 pivot 一起运动、未被冻结或甩在原地。
2. **视觉无损（特写 A/B 目检）**：固定种子下取距正大光明最近的 attendant/guest/official，相机置于角色正前方 3m 同步渲染特写（同一 eval 内定位+渲染+截图，rAF 无法插入）。合批前后对比：五官（眼/眉/嘴）、黑帽/官帽金顶、白色 V 领、墨绿/藏青长袍褶裥、黑腰带、白袖口、手、袍摆全部完整就位，无错位/缺失/穿模/z-fighting；手臂仍为独立 pivot 保持摆动。
3. **三角面零损失**：固定种子 full vs npc0 三机位三角面 3,710,088/3,213,662/2,597,684 对 3,715,774/3,230,184/2,582,398，差异均 <0.6%（来自亚米级布局漂移与视锥边缘），证明合批不丢几何。
4. **阴影**：`shadowify` 仅 traverse 设置 cast/receive 标志，合批体继承 OR 标志，阴影正常；合并同时减少阴影 depth draw（见 5.4）。
5. **失败安全 / 内存**：本轮 garden 97 个 NPC、tour 8 个 NPC，`failed=0`；单桶失败只回退该桶，不影响其余 NPC。
6. **交互不被破坏**：NPC 不参与 `hotTargets` raycast（热区是独立不可见 Sphere），合批只改 NPC 自身 mesh 层级；真实点击回归（第六节）通过。

---

## 五、A/B 实测（固定种子同布局，零错误）

### 5.1 主表（spotStop 标准构图，手动 render 口径，种子 20261217）

| 机位 | full（合批开） | npc0（`?npcmerge=0`） | 总 calls Δ | NPC calls Δ |
|---|---:|---:|---:|---:|
| 正大光明 | **995**（npc 193） | 1139（npc 324） | **−144（−12.6%）** | −131（−40.4%） |
| 九洲清晏 | **915**（npc 210） | 1178（npc 474） | **−263（−22.3%）** | −264（−55.7%） |
| 上下天光 | **910**（npc 464） | 1014（npc 570） | **−104（−10.3%）** | −106（−18.6%） |

- 三机位总 calls 均下降，NPC 类别下降 18.6%–55.7%；九洲收益最大（该种子下近距 NPC 最多且角色部件多）。
- 上下天光 NPC 基数最高（该种子约 17 个近距 NPC），合批后仍有 464 NPC calls，属**密度问题**而非单 NPC 效率问题（见第七节）。

### 5.2 单 NPC 与构建期统计

- 特写实测每个 NPC 的 Mesh 后代数（含 LOD 代理）：attendant **41→26**、guest **41→26**、official **42→27**，即 **−15 个 mesh/NPC（约 −36%）**。
- garden 全量 97 个 NPC：**2596 个候选 mesh → 1163 个合并体**（1163 桶，`failed=0`）；按 pivot 分布 head 885 桶 / body 194 桶 / hem 84 桶，四肢 0（材质各异，符合预期）。
- tour 西洋楼页 8 个 NPC：**218 → 98**（98 桶，`failed=0`）。

### 5.3 随机布局复跑（不固定种子，旁证）

`measure123.mjs` 独立全新 profile 随机布局：full 正大光明/九洲/上下天光 = **1027/1009/862**（npc 221/310/418），同代码 `?npcmerge=0` = 1056/1044/1039（npc 246/339/607）。跨 load 随机 NPC 密度波动较大（上下天光该轮 full 仅 862），故**因果结论以 5.1 固定种子 A/B 为准**，随机复跑仅证明方向一致、无回退。

### 5.4 阴影 pass 附带收益（不计入 ≤800 指标）

固定种子下阴影深度 pass 总 draw 与其中 NPC 部分：

| 机位 | shadow 总（full / npc0） | shadow NPC（full / npc0） | NPC 阴影降幅 |
|---|---:|---:|---:|
| 正大光明 | 930 / 1047 | 205 / 324 | −37% |
| 九洲清晏 | 1346 / 1720 | 439 / 814 | −46% |
| 上下天光 | 2109 / 2597 | 975 / 1464 | −33% |

阴影相机正交范围覆盖全场，故阴影 NPC draw 高于主相机；合批后每个合并体在阴影 pass 也只提交一次，GPU 提交开销同步下降。该 pass 不计入 `info.render.calls`，真机 FPS/显存/功耗收益归 #128。

### 5.5 tour 西洋楼页（`tour123.mjs`，零错误）

- 默认视角 **467 calls**、谐奇趣近景 **368 calls**；8 个 NPC 全部合批（218→98，0 失败）。
- 截图 `t123_full_default.png`（海晏堂精模/方外观/五竹亭/湖景荷花/草坪松树，与 #122 基线一致）、`t123_full_xieqiqu.png`（谐奇趣双层拱廊柱列/粉墙/红檐/石地完整）、`t123_full_npc_attendant.png`（tour NPC 特写，五官/袍服无损）目检通过。

---

## 六、全新 profile 全流程回归（`regress123.mjs`，`ok=true, errors=0`）

独立全新 profile `profile123_reg`，真实 CDP 鼠标事件 + 跨页共享（沿用 #122 同一套断言，仅适配版本号与截图名）：

1. **garden 真实点击热区**：相机就位后投影可见热区并 CDP 点击 → `#info-panel.open=true`、`h2=夹镜鸣琴`。
2. **打卡 → 记忆碎片 → 图鉴**：`gp.checkin('zhengdaguangming',…)` → `memoryCount=1`、`memories=["mem_zhengda"]`、`localStorage.ymy_memories_v1=["mem_zhengda"]`、图鉴 `codexOpen=true`。
3. **跨页共享**：同 profile 导航 `tour.html` → tour 的 `gp.memoryCount()=1`、读到同一共享键 `["mem_zhengda"]`；tour 真实点击 → 海晏堂信息面板打开。
4. 全程 **0 console error / 0 exception**。

---

## 七、诚实结论：动态类最大杠杆已落地，≤800 硬线在最密近景仍未达

1. **本轮交付的是 NPC 动态刚性合批机制与全部收益**：单 NPC mesh 约 −36%（41→26），固定种子同布局 A/B 三机位总 calls **−144/−263/−104**、NPC 类别 −18.6%–55.7%，并附带阴影 pass NPC draw −33%–46%；动画存活/刚性跟随运行时断言、双页特写目检、三角面零损失、真实点击跨页回归全部通过，0 失败。
2. **但硬线仍未达**：固定种子高 NPC 密度下三机位 **910–995 calls**，约为 ≤800 硬线的 **1.14–1.24 倍**；随机布局复跑 full 为 1027/1009/862（上下天光该轮 NPC 较少）。三机位在该电影化近景构图下仍 >800。
3. **合批后新的主视角构成（固定种子 full，`result_rank123s_full.json`）**：
   - **building 359/415/312**：每 sceneId 根 9–27 calls、材质数≈calls，已近视觉下限；跨根合批会破坏 HLOD/视锥裁剪与材质图集，**不做**。
   - **NPC 193/210/464**：单 NPC 已压到约 26 calls，剩余主要是**近距 NPC 密度**；进一步降 calls 只能缩短 LOD 精模切换距离（当前 58m 内全精模、≥58m 单 mesh 顶点色代理）或对远距 NPC 做实例化/减面，**会牺牲近景人物保真度**，与高保真目标冲突，本轮不做。
   - **wildlife 95/50/0**：下一动态候选（鹿/兔/蝶/蜓/蜂等，含腿/翅动画件），需按动物结构做同样的「动画 pivot 刚性部件」合批 + 距离裁剪，收益中等、需逐类目检。
   - **grass 66/51/31**：全为 InstancedMesh、1 材质，本就 1 call/ chunk；当前 chunk cell=20m，调大 cell 可减 chunk 数但会让粗裁剪更粗、可能增加 overdraw，且草是最大三角面消耗（156 万/114 万/76 万），需 A/B 权衡。
   - **tree-chunk 72/61/44**（5 材质，cell=40m）、**sprite-label 38/13/11**（#113 已做距离/遮挡分级，再收紧可能丢标签）、**fish 36/18/0**、static/other/transparent/instanced 合计均较小。
4. **口径提醒**：`spotStop` 是电影化近景构图，比行走 rig 第三人称更贴近、更居中；跨轮绝对 calls 不直接可比，本轮有效结论是同机、同种子、仅切开关的 A/B。实际行走主视角的 post-#123 calls 建议在下一性能批用同一 walk-rig 口径复测。
5. **下一性能批建议**：①wildlife/fish/bird 等动画生态件的刚性合批 + 距离裁剪；②grass/tree chunk cell 调大的 A/B（calls vs 三角面/overdraw）；③透明特效（光柱/粒子/水面/路线）排序与 overdraw 预算；④复核阴影 pass 与真机 FPS。**真机 FPS / 显存 / 功耗 / 30 分钟衰减 / 半透明 overdraw 归 #128**，无头 ANGLE 后端 FPS 不代表真机。

---

## 八、探针与截图（仓库外 `probes123/`、`shots123/`，不入库）

- `probes123/rank123.mjs`（渲染口径 rank 权威归因，输出 `rank123.json`）、`measure123.mjs`（不固定种子 A/B，`node measure123.mjs <full|npc0>`）、`measure123s.mjs`（**固定种子干净 A/B + NPC 特写**，`node measure123s.mjs <full|npc0>`，输出 `result_rank123s_*.json`）、`anim123.mjs`（动画存活/刚性跟随断言，`anim123.json`）、`tour123.mjs`（tour 回归冒烟，`result_tour123_full.json`）、`regress123.mjs`（全新 profile 真实点击 + 记忆跨页，`result_regress123.json`）。
- 结果 JSON：`rank123.json`、`result_rank123_full.json`、`result_rank123_npc0.json`、`result_rank123s_full.json`、`result_rank123s_npc0.json`、`anim123.json`、`result_tour123_full.json`、`result_regress123.json`；各 `*.status.json`。
- 截图 `shots123/`：`m123_full_zhengdaguangming.png` / `m123_npc0_zhengdaguangming.png`（高角度机位对照）、`m123s_full_close_0_attendant.png` 与 `m123s_npc0_close_0_attendant.png`（attendant 特写 A/B）、`m123s_full_close_2_official.png` 与 `m123s_npc0_close_2_official.png`（official 特写 A/B）、`t123_full_default.png` / `t123_full_xieqiqu.png` / `t123_full_npc_attendant.png`（tour 回归）；均另存 `*_view.jpg` 便于目检。

---

## 九、版本链与上线复核

- 代码提交：**`d8a40cb`** `#123 NPC刚性部件按材质无损合批（动态类降draw call，保动画/外观）`（5 文件 +97/−4），父提交 `e893795`。
- 版本链：`js/npc.js` 新增 `mergeRigidChildren` 与 `NPC_MERGE` 门控（`?npcmerge=0`）；`garden.js` / `tour.js` import `npc.js?v=14→v15`；`garden.html` `garden.js?v=70→v71`；`tour.html` `tour.js?v=51→v52`。
- 文档：本报告（第十四轮）+ 第十二轮路线图 §2.2/§8 更新（#123 性能批落地；原规划 #123「身份/视角选择」顺延至后续功能批、编号待重排，避免与路线图已有的 #127「空间分块/遮挡评估」冲突）。
- 推送与 GitHub Pages 字节级复核（`git show HEAD:<path>` blob sha256 与线上下载字节逐文件比对）在推送后执行，结果见当轮交付说明。
