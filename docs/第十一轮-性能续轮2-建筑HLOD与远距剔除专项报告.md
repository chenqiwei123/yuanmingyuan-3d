# 圆明园 3D 复原 · 第十一轮：性能续轮 2 —— 建筑远距 HLOD 代理 + 远距活动实体裁剪（#120）

> 承接第十轮（远端 main `944d0d3`，含 #119a vendor 本地化、#119b NPC LOD + 自适应 DPR 与第十轮文档）。本轮继续沿"对齐和平精英实时渲染技术"主线，关闭第十轮报告第九节第 1 条中的"**建筑/地形空间分块 HLOD**"之**远距 HLOD 代理**部分，并新增"**远距活动实体距离裁剪**"，且把同一套 HLOD/cull 管线同时接入 **garden 全园页**与 **tour 西洋楼页**。代码提交 **`b9e1877`**（6 文件，+350/−2）。

---

## 一、本轮目标与对标点

和平精英等商业大场景游戏在"同屏大量建筑 + 生态 + 角色"下保帧率，除第九轮静态合批、第十轮 NPC LOD/动态分辨率外，还依赖**建筑 HLOD/远景代理（Hierarchical LOD / Impostor）**与**远距实体/生态裁剪（Distance Culling）**。本轮对应：

| 和平精英/商业引擎做法 | 本项目本轮动作 | 状态 |
|---|---|---|
| 建筑/地形远距 HLOD、远景代理（远距用单 Mesh 代理，近景回精模） | 新增 `js/hlod.js`：合批后对每个白名单静态根把全部 mesh 几何烘焙到根局部、按材质色写顶点色，`mergeGeometries` 成**单个代理 Mesh**（形状零损失、不做减面）；距离迟滞切换，近景自动回精模 | 已闭环（#120a） |
| 远距生态/粒子/小实体距离裁剪（亚像素个体不渲染） | 新增 `js/cull.js`：蝶/蜻蜓/鸭/锦鲤等独立活动实体按相机距离 + 迟滞切 `visible`，只停渲染、不停运动 | 已闭环（#120b） |
| 同一性能管线多页一致（garden 全园 + tour 西洋楼） | 两页均接入 HLOD/cull；tour 因含真实 glb/PBR 贴图而采用更保守阈值与 `skipTextured` 保护 | 已闭环（#120b） |
| 灰度开关 / A-B / 可观测调试钩子（商业游戏标配） | `?hlod=0`、`?cull=0`、`?hlodDist=`、`?cullDist=`；`window.__DEBUG.hlod/cull`（`stats/entries/last/force/update`） | 已闭环 |
| 真正 GPU 遮挡查询 / Hi-Z、空间分块流式加载、三角面减面 LOD、tour glb 子网格合批 | 本轮**未做**（见第七节诚实边界） | 转后续 |

---

## 二、改前基线（Windows 真机 D3D11 同机 A/B）

> 本轮验收环境为 **Windows 本机硬件 GPU**（Chrome 159 headless=new，CDP，ANGLE `Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11`，视口 1600×913，`http://127.0.0.1:8123`），区别于第十轮的云主机 vm SwiftShader 软件渲染；同机 A/B 更能反映真机 draw call/提交开销。

### 2.1 garden 全园总览机位 `(0,64,92)`（探针 `baseline120.json`，#119b 后、#120 前）

| 指标 | 数值 | 说明 |
|---|---:|---|
| draw calls（主 pass） | **6044** | 第十轮 NPC LOD 后基线 |
| 三角面（主 pass） | **6,256,927** | D3D11 可承受，瓶颈在 calls 而非面数 |
| 白名单静态根 / 根内 mesh | **166 根 / 4847 mesh** | 根内合计仅 917,070 三角面（约占总面数 15%），却占 calls 大头 |
| 根包围球中心距相机 | min 62.6 / **med 149.8** / max 232 m | 总览机位下绝大多数建筑根在 100–230m，单栋屏幕仅 20–60px，多材质细部不可辨 |
| 静态合批 mergeStats | `{roots:166,groups:1138,buckets:1977,meshesIn:15552,meshesOut:1977,removed:15552,failed:0,matchedRoots:166}` | 与第九轮逐字一致，本轮在其之后构建 HLOD |
| 质量档（探针快照） | auto/medium、`adaptiveDpr=0.75`、shadow 1024²、草 147 chunk/114,167 instances、场景总三角 7,815,268（含视锥外） | 自适应 DPR 已在无头窗口下降到 0.75 |

### 2.2 远距微物 / 阴影 / 视锥审计（为 cull 与阴影安全做准备）

- **活动小实体**：garden 共 **58 个顶层实体**（37 个野生动物组：蝶/蜻蜓/鸭等；21 条锦鲤），其世界中心距相机约 **109.7–179.2m**（野生）/ **114.2–179.2m**（锦鲤）；远距仅 1–3px，却各带多个 mesh（每只蝶约 5 个、每条锦鲤约 6 个），总览贡献数百 calls。
- **阴影**：全场景 10,776 个 mesh，其中 9,882 个 `castShadow`；阴影为 PCFSoft、1024²、正交范围 ±135、near 1 / far 320、bias −0.0004。HLOD 代理设 `castShadow=false`、远距精模 `visible=false`，阴影 pass 会自动少提交，**不改动任何阴影参数与覆盖范围**。
- **视锥**：`frustumCulled=false` 的仅 8 个对象（2 Sphere + 2 Circle + 4 Buffer，为天空/光晕/粒子刻意关闭），无漏网的大面积对象；three 原生视锥剔除继续保留。
- **实例化**：166 个静态根中仅 **7 个根含 `InstancedMesh`**（树/石件实例），HLOD 一律跳过，避免破坏实例管线。

**结论**：总览瓶颈是 **draw call（6044）**而非三角面（6.26M）；建筑根远距占屏小、多材质不可辨，最适合"合批代理"降 calls；亚像素活动小实体适合距离裁剪。

---

## 三、落地清单

### 3.1 #120a：`js/hlod.js` 建筑远距 HLOD 代理（新文件，7849B）

`buildSceneHlod(scene, { enter=105, exit=92, predicate, skipTextured=false })` 与 `updateSceneHlod(entries, camera, force='auto')`：

1. **同口径白名单**：`scene.children.filter(c => c.isGroup && !c.userData.noMerge && (c.userData.sceneId || c.userData.staticRoot))`，与 `merge.js` 合批白名单一致；构建前 `scene.updateMatrixWorld(true)`。
2. **逐根烘焙**：遍历根内全部 mesh（跳过 `InstancedMesh/SkinnedMesh` 与已生成的代理），几何 `toNonIndexed()`/`clone()`、补 `normal/uv`，`applyMatrix4(mesh.matrixWorld)` 再 `applyMatrix4(根矩阵逆)` 烘焙到**根局部空间**；按 mesh 材质代表色（多材质取第一个，无材质取白）写**顶点色**；只保留 `position/normal/uv/color` 属性、清空 `groups`，最后 `mergeGeometries` 成**单个 Mesh**。
3. **共享代理材质**：`MeshStandardMaterial({ vertexColors:true, roughness:.92, metalness:0, side:DoubleSide })`；代理 `castShadow=false`、`receiveShadow=true`、初始 `visible=false`，作为根的子节点加入（不进点击热区）。
4. **距离判定**：用合并几何包围球中心（根局部→世界）到相机的 3D 距离；`enter`（精模→代理，`d≥enter`）/`exit`（代理→精模，`d<exit`）双阈值迟滞，防止临界距离来回跳变（pop）。
5. **`skipTextured` 安全开关**：为 true 时，根内任一 mesh 材质含 `map/normalMap/roughnessMap/metalnessMap/emissiveMap/aoMap` 即整根跳过并计入 `stats.skipped`，保护真实 glb/PBR 贴图；**默认 false**（garden 为程序化材质），行为与已验证版本完全一致。
6. **失败兜底**：单根几何/合并异常时 `stats.failed++`、释放临时几何并保留原精模，不影响其它根与主流程。
7. **构建结果（garden）**：`{roots:159, proxies:159, skipped:7, meshesBaked:4826, tris:910742, failed:0, enter:105, exit:92}`——166 个候选根 = 159 个成功代理 + 7 个含实例化根安全跳过；4826 个 mesh 烘焙为 159 个代理。

### 3.2 #120b：`js/cull.js` 远距活动实体裁剪（新文件，2366B）

`createDistanceCuller(objects, { enter=165, exit=148 })`：

- 每个实体记录 `{o, state:'on'|'off', center:Vector3}`；`update(camera, force='auto')` 用 `getWorldPosition` 取世界中心并算相机距离，按 enter/exit 迟滞切换 `o.visible`，返回 `{hidden, shown, changed}`；`force:'hide'|'show'` 供 A/B。
- **只切 `visible`，不删对象、不改层级/碰撞/拾取，也不停止运动更新**（数学开销极小，恢复瞬间位置连续、无跳变）。
- 阈值保守（165/148m），只裁真正亚像素的最远个体，近景/中景的"生活气息"全部保留；NPC 已有 #119b LOD 代理，不在此重复裁剪。
- 接入规模：**garden 58 实体**（37 野生动物 + 21 锦鲤）；**tour 37 实体**（仅野生动物，tour 无锦鲤）。

### 3.3 garden / tour 两页接入与调试钩子

- **garden.js**：`import { buildSceneHlod, updateSceneHlod } from './hlod.js'`、`import { createDistanceCuller } from './cull.js'`；在 #115 静态合批块**之后**构建（保证合批后的根/mesh 稳定）；`animate()` 内节流更新（HLOD 约 0.12s、cull 约 0.15s，避免每帧遍历 4826 个 mesh）；暴露 `window.__DEBUG.hlod = { stats, entries, last, force(m), update() }` 与 `window.__DEBUG.cull = { stats, last, force(m), update() }`；**`force/update` 同步写 `last`**（修复探针在无头约 1fps 下读到上一视图残留 `last` 的时序假象，真实浏览器 60fps 本就无此问题）；URL 开关 `?hlod=0`、`?cull=0`、`?hlodDist=<n>`、`?cullDist=<n>`。
- **tour.js**：同样接入，但因 tour 含海晏堂/谐奇趣真实 glb 与大量 PBR 贴图建筑，采用更保守的 **`enter=78 / exit=65`**（tour 预设最远高位机位距目标约 66m、默认机位约 53m、`controls.maxDistance=170`）并置 **`skipTextured:true`**。两个真实 glb 在 `loadModel` 内 `scene.add(gltf.scene)` 直挂场景、**不带 `sceneId/staticRoot` 标记**，谓词天然不代理，`skipTextured` 再做第二重保护；同样暴露 `__DEBUG.hlod/cull` 与 URL 开关。
- **版本号**：`garden.html` 引用 `garden.js?v=66`、`tour.html` 引用 `tour.js?v=47`；两页首次引入 `hlod.js?v=1`、`cull.js?v=1`。

---

## 四、算法安全约束（不破坏既有交互/动画/数据）

1. **只切可见性 + 新增代理**：不重构层级，不碰碰撞盒、地面、标签、NPC 路线；代理是根的子节点，但不加入 `hotTargets`。
2. **点击拾取不受影响**：建筑点击走独立的 `ray.intersectObjects(hotTargets,false)`（隐形热区球、非递归），代理不在其中；隐藏精模 mesh 不影响热区射线。本轮用真实投影点点击验证可打开景点面板（见 5.1）。
3. **实例化/骨骼/贴图保护**：含 `InstancedMesh/SkinnedMesh` 的根跳过；tour 含贴图材质的根整根跳过，真实 glb 双重保护。
4. **迟滞防抖**：enter/exit 双阈值 + 节流更新，避免临界距离来回切换与每帧全量遍历。
5. **形状零损失**：代理几何与精模完全相同（不做减面、不做方块化），仅把多材质在远距扁平化为顶点色，远距视觉等价；近景自动切回精模，瓦垄/红柱/灯笼/匾额/兽首等细节完整。
6. **阴影安全**：代理 `castShadow=false` 省阴影 pass，`receiveShadow=true`；不改阴影贴图尺寸、正交范围、bias 等任何参数。
7. **失败可回退**：构建异常时保留精模（`__hlod=null`）；`?hlod=0&cull=0` 一键完全回到 #119b 行为。
8. **cull 不停运动**：仅隐藏渲染，鱼/蝶/鸭的运动与位置更新照常，恢复时无跳变；这些实体不参与点击。

---

## 五、回归证据（Windows 真机 D3D11，Chrome 159 headless / CDP；原始 JSON 与截图存仓库外 `shots120/`）

### 5.1 同机 A/B：同一探针、同一总览机位、force 三态（`hlod120.json`）

| 状态 | draw calls | 三角面 | 同步渲染均值 | HLOD 分级 |
|---|---:|---:|---:|---|
| **auto（距离迟滞，默认）** | **2301** | 6,276,168 | **41.36 ms/帧** | 139 代理 / 20 精模 |
| detail（强制全部精模） | 6049 | 6,243,220 | 105.53 ms/帧 | 0 代理 / 159 精模 |
| proxy（强制全部代理极限） | 1700–1701 | 6,278,012 | 34.83 ms/帧 | 159 代理 / 0 精模 |

- **auto vs detail：draw call 6049→2301（约 −62.0%）**；同步渲染提交 105.53→41.36ms（**约 2.55×**）；全代理极限 1700 calls / 34.83ms（约 3.03×）。
- **三角面基本持平（约 6.24–6.28M，差异 <1%）**：证明本轮是"**合批降 draw call**"而非"减面降三角面"——代理保留了全部烘焙几何，这是刻意的高保真选择（用户要求零低模粗糙感，且 D3D11 下 6.2M 面非瓶颈）。
- **近景自动回精模**：正大光明机位 `(-65.7,11.1,46.7)` stable **2402 calls / 4.37M tris**，119 代理 / 40 精模，近殿瓦垄、红柱、灯笼、匾额、铜鼎、NPC 完整（`hlod120_close_zhengda.png`）；中景九洲清晏机位 2271 calls / 4.29M tris（`hlod120_mid_jiuzhou.png`）。
- **点击不回退**：在总览投影点真实点击，`#info-panel` 打开且 `h2="正大光明"`（`hlod120.json` 的 `click.open=true`）。
- **回退开关**：`?hlod=0` 总览 6077 calls，回到基线（`hlod120_killoff.png`）。

### 5.2 最终集成回归：garden + tour 双页、含 `.last` 修复（`final121.json`，全程 `errors=[]`）

**garden 全园页**

| 机位/状态 | calls | tris | HLOD | cull |
|---|---:|---:|---|---|
| 总览 auto `(0,64,92)` | **2237** | 6,311,322 | 139 代理 / 20 精模；force/update/last 三者一致，`lastEqUpdate=true` | 隐藏 7 / 显示 51，`cullLastEq=true` |
| 鱼群低机位 `(-49.4,3.1,-16.5)` | — | — | force/update/last 均 **99 代理 / 60 精模**，`lastEqUpdate=true` | — |
| 双关回退 `?hlod=0&cull=0` | **6071** | — | `hasHlod=false` | `hasCull=false` |

- `.last` 修复验证：鱼群低机位下 `force()` 立即返回权威结果并切换可见性，修复前暴露的 `update()` 不写 `last`，探针在无头约 1fps、450ms 内可能读不到节流帧而读到上一视图残留（曾误显 0 代理）；修复后 `last` 与 `update` 完全一致（`lastEqUpdate=true`）。
- cull 单独收益（`final120.json` 专用 A/B）：总览 `cull-show` 2319 vs auto 约 2280，**仅隐藏 7 个最远微物即省约 39 calls**。
- 视觉目检：`final121_garden_ov.png`（94 景总览、湖荷、道路、西洋楼完整）、`final121_garden_fish.png`（前景红白锦鲤、带叶脉的荷叶与粉荷、远处正大光明殿、石狮子、铜鼎、白鸭、NPC 均正常）。

**tour 西洋楼页（本轮新接入）**

- HLOD 构建：`{roots:8, proxies:8, skipped:84, meshesBaked:24, tris:288, failed:0, enter:78, exit:65}`——与 #115 合批**同口径的 92 个白名单根 = 8 个纯色色块占位根成功代理（24 mesh→8 代理）+ 84 个含贴图/实例化的精细根安全跳过**。
- cull：`{entities:37, enter:165, exit:148}`（仅野生动物）。
- 高位全景 `(-8,30,60)`：**845 calls / 1,047,411 tris**，6 个代理可见 / 2 精模，cull `hidden=0`（西洋楼片区紧凑，所有实体都在 165m 内，裁剪作为未来 zoom-out 的兜底）。
- 海晏堂近景 `(0,9,30)→target(0,7,12)`：**471 calls / 934,224 tris**，4 个最远占位根因 `exit=65` 迟滞仍处代理态（约 66–73m），较近的 4 个已自动切回精模；**glb 场景 663 个 mesh 全部保持精模、未被代理**（`texturedMeshes=663`），`glbReady=true`。
- 双关回退：`?hlod=0&cull=0` 840 calls、`hasHlod/hasCull=false`。
- 视觉目检：`final121_tour_high.png`（海晏堂/谐奇趣 glb 的绿琉璃重檐、粉墙、兽首喷泉完整，8 个占位色块代理后外观一致，标签/湖荷/驳岸/松树/道路齐全）、`final121_tour_glb.png`（海晏堂近景：绿琉璃重檐、粉墙拱窗、金门、十二兽首、中央喷泉与石雕完整保留，无代理穿帮）、`final121_tour_kill.png`（双关回退与 auto 视觉等价）。
- **诚实说明**：tour 跨加载 auto(845)/kill(840) 差异 <1%，处于帧间/相机态噪声内；tour 的重负载是真实 glb 与 PBR 贴图建筑，本轮刻意保守不代理，故 calls 降幅小。其价值在于**两页技术对齐、cull 兜底与未来 zoom-out 扩展**；tour 真正的大幅降 calls 需后续"glb 静态子网格合批"。

### 5.3 与第十轮 vm 结果的关系

第十轮在 vm SwiftShader 软件渲染测得 garden 总览 6071–6087 calls（#119b 后）；本轮在 Windows 真机 D3D11 测得 #119b 基线 6044、双关回退 6071，二者一致（跨后端/跨加载的小幅差异来自相机、鱼/NPC 动画态与视锥剔除的帧间变化）。本轮 HLOD 收益在**同一台真机、同一探针、同一机位**的 A/B 上成立（6049→2301），证据强度高于跨后端比较。

---

## 六、官网权威复核（以 `https://www.yuanmingyuanpark.cn/` 为准）

本轮为**渲染性能/工程专项**，不新增、不修改任何景点坐标、形制、水系、名称、NPC 数量与路线，也不改变草木/池塘/鱼/小动物的种类与位置；94 景方位与形制仍以官网及前序 #83–#89 比对结论为准。HLOD 仅在远距把同一几何的多材质扁平化为顶点色代理（代表色取自原材质，外形/位置/颜色语义不变），cull 仅隐藏亚像素远距个体、不删除任何生态元素。

---

## 七、与和平精英的对齐结论与剩余差距

**已对齐（本轮新增）**：

1. **大场景建筑 HLOD / 远景代理**：garden 总览 draw call 约 −62%（同机 A/B）/ 约 −63%（最终集成帧），同步提交约 2.55×，近景精模与细节零损失——与和平精英"远景 HLOD/Impostor、近景精模"的分级策略一致。
2. **远距生态/粒子距离裁剪**：只裁真正亚像素的最远个体，近中景生活气息（锦鲤、荷花、鸭、蝶、NPC）全部保留。
3. **两页统一的性能管线与可回退/可观测能力**：同一 `hlod.js/cull.js` 接入 garden/tour，带 URL 开关与 `__DEBUG` 钩子，便于灰度、A/B 与线上排查。
4. **安全优先的资源保护**：glb/PBR 贴图根、实例化/骨骼根默认跳过，宁可不优化也不丢贴图、不破坏实例与骨骼管线。

**诚实边界（转入后续轮次，不夸大）**：

1. 本轮 HLOD 是"**形状零损失的顶点色合批代理**"，**不做减面**，主 pass 三角面基本不变（约 6.2–6.3M），收益是 draw call 与 CPU 提交；真正的**三角面减面型 LOD / 贴图 Impostor** 未做（用户要求高保真，且 D3D11 下 6.2M 面非瓶颈）。
2. **未做真正 GPU 遮挡查询（Occlusion Query）/ Hi-Z 遮挡剔除**：当前只有距离 HLOD + three 原生视锥剔除 + 距离裁剪，被建筑遮挡的远件仍会提交。
3. **未做地形/建筑空间分块（tile/quadtree）与流式加载**：当前为整场景一次性构建，HLOD 也是全量烘焙。
4. **tour glb 静态子网格合批**（排除 Skinned/动画节点）仍未做，是 tour 页最大的潜在 calls 优化点；本轮 `skipTextured` 保守跳过。
5. **移动端真机校准待做**：本轮为 Windows 真机 D3D11 + 无头 Chrome，非移动 GPU；HLOD 距离、cull 阈值与自适应 DPR 需在 iOS/Android 真机按帧率与发热再校准。
6. 人物/NPC 骨骼表情、水体折射焦散/反射、天气雪雷电彩虹等沿用第十轮清单继续推进。

---

## 八、推送与对账

- **代码提交**：`b9e1877` #120（6 文件，+350/−2）——新增 `js/hlod.js`、`js/cull.js`；修改 `js/garden.js`、`js/tour.js`、`garden.html`、`tour.html`。
- **推送**：`944d0d3..b9e1877 main`（一次性 `http.extraHeader` Basic 认证，PAT 未写入 git config/历史/截图/落盘文件）；`git fetch origin main` 后 `LOCAL=ORIGIN=b9e187759371af5e41ea3c2279b12ba4d71e656c`，`git rev-list --left-right --count origin/main...HEAD = 0 0`。
- **GitHub Pages**（`https://chenqiwei123.github.io/yuanmingyuan-3d/`）线上复核（2026-12-16 15:22 本机时钟，`?nocache=` 绕缓存，**以 git 提交 blob 字节为基准**，原始输出存仓库外 `shots120/pages120_verify.txt`，不入库）：6 个代码资产均 HTTP 200、**try 1 即通过**、线上字节与 sha256 前 12 位和提交 blob **逐一相同**，关键标记全部命中：

| 线上文件 | blob 字节 | sha256 前 12 | 关键标记 |
|---|---:|---|---|
| `garden.html` | 2650 | `e2080fe1a206` | 引用 `garden.js?v=66` |
| `tour.html` | 3075 | `92cf7b80a801` | 引用 `tour.js?v=47` |
| `js/garden.js` | 119295 | `5f53b238aca1` | `buildSceneHlod`/`updateSceneHlod`/`createDistanceCuller`/`__hlod`/`__cull` |
| `js/tour.js` | 47766 | `885e33466fe6` | `buildSceneHlod`/`skipTextured`/`__tHlod`/`__tCull` |
| `js/hlod.js` | 7849 | `6a01ce1ff695` | `buildSceneHlod`/`updateSceneHlod`/`skipTextured` |
| `js/cull.js` | 2366 | `388816f58756` | `createDistanceCuller`/`exit` |

> 口径说明：表中字节为 **git 提交 blob（LF 行尾）** 字节，即 GitHub Pages 实际服务内容；Windows 工作区对 `garden.html/tour.html/garden.js/tour.js` 保留 CRLF，故工作区字节略大（如 `garden.js` 工作区 121664B vs blob 119295B，差值为每行一个 CR），属 `core.autocrlf` 归一化，**不是内容差异**；`hlod.js/cull.js` 工作区即 LF，两处字节一致。复核脚本曾误把探针字段 `lastEqUpdate` 当作产品标记导致 garden.js 一次误报，修正标记后重跑 `RESULT=ALL_OK`（sha 始终一致，误报仅为标记笔误）。

- **文档提交**：本报告与《和平精英技术对标差距矩阵.md》第十一节（提交哈希以 `git log --oneline -1` 为准，报告无法包含其自身所在提交哈希，沿用第九/十轮口径）。
- **提交纪律**：代码提交仅含上述 6 个目标文件；文档提交仅含本报告与矩阵第十一节；**未 add** 仓库外的 `probes120/`、`shots120/`、`%TEMP%` 探针 profile 与任何备份/补丁。

---

## 九、下一轮建议（#121+）

1. **tour glb 静态子网格合批（最高优先）**：在海晏堂/谐奇趣单模型上先做"排除 Skinned/动画节点"的静态子网格合批 A/B，验证贴图、兽首喷泉动画与 Draco 解码不回退，再接入 tour，压下 tour 页 calls。
2. **遮挡剔除**：引入 GPU Occlusion Query 或 Hi-Z/软件遮挡，针对总览被建筑遮挡的远件，与距离 HLOD 叠加。
3. **空间分块 / 流式加载**：地形与建筑按 tile/象限分块，配合视锥与距离做加载/卸载，为更大园区与移动端铺路。
4. **移动端真机校准**：iOS/Android 实测 DPR 阈值、发热、HLOD 距离与 cull 阈值，必要时按设备档位下发不同阈值。
5. **延续既有主线**：人物/NPC SkinnedMesh 骨骼与表情、水体折射/焦散/反射、天气雪/雷电/彩虹/晨昏霞光、官网新全景与研究期刊持续校准（同第十轮第九节）。
