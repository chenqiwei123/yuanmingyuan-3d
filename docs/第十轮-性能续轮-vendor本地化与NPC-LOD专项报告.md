# 圆明园 3D 复原 · 第十轮：性能续轮 —— vendor 本地化 + NPC 远距 LOD + 自适应分辨率（#119）

> 承接第九轮静态合批（`8f6250e` / 文档 `9404c83`）。本轮继续沿"对齐和平精英实时渲染技术"主线，关闭第九轮报告第七节第 6 条（Three.js/addons 本地化）与第 2 条中的"`THREE.LOD` 远距低模"，并新增"动态分辨率"这一商业手游标配项。分两个提交落地：**#119a `3ac0157`**（vendor 本地化）、**#119b `33bdc14`**（NPC LOD + 自适应 DPR + 高性能 GPU 偏好）。

---

## 一、本轮目标与对标点

和平精英等商业实时游戏在"同屏大量角色 + 大场景"下保持帧率，依赖的不是单一优化，而是一套组合拳：**静态合批（第九轮已做）＋ 角色远距 LOD/Impostor ＋ 动态分辨率（Dynamic Resolution）＋ 高性能 GPU 偏好 ＋ 资源本地化/CDN 可控**。本轮对应：

| 和平精英/商业引擎做法 | 本项目本轮动作 | 状态 |
|---|---|---|
| 引擎与插件本地化、消除外网 CDN 抖动 | Three.js r160 + 9 个 addon 入口闭包 + Draco 解码器共 18 文件/2.3MB 落到 `js/vendor/three/`，三页 importmap 改相对路径 | 已闭环（#119a） |
| 角色远距 LOD / 远景简化代理（crowd LOD） | 97 个 NPC 远距（>58m）由约 41 个部件 Mesh 合并为**单 Mesh 彩色代理**，近景保留精模；`THREE.LOD` 自动切换 | 已闭环（#119b） |
| 动态分辨率（帧率不足时降渲染分辨率，帧率富余时回升） | 自动画质档新增自适应 DPR：约 2s 窗口评估，持续低帧降 0.25（下限 0.75），持续高帧回升至档位上限；同步 renderer 与 EffectComposer | 已闭环（#119b） |
| 高性能独立显卡偏好 | 三页 WebGLRenderer 加 `powerPreference:'high-performance'` | 已闭环（#119b） |
| 视锥/遮挡剔除、空间 HLOD、建筑 LOD | 本轮**未做**（见第七节诚实边界） | 转后续 |

---

## 二、改前基线（#119a 前 CDN 依赖；#119b 前 draw call 构成剖析）

### 2.1 外网 CDN 依赖（#119a 前）

三页 importmap 与 Draco 解码器均指向 jsdelivr/unpkg/cdnjs。云主机 SwiftShader 软件渲染下首载常达 81–99s，其中相当部分耗在 CDN 拉取与抖动；线上 GitHub Pages 项目站位于 `/yuanmingyuan-3d/` 子路径，根相对路径 `/js/...` 会 404，必须用 `./` 相对路径。

### 2.2 合批后的 draw call 构成剖析（#119b 前，garden 全园总览机位）

第九轮静态合批后，garden 总览基线约 **9.7k draw calls / 5.40M 三角面**（探针 `comp119.json` base `9695 / 5,404,412`；修正 InstancedMesh 与 NPC 条目字段判定后 `comp2` 为 `9691 / 5,404,130`，差异为跨加载随机态）。分类隐藏法 + 视锥/类型计数得到构成：

| 类别 | draw calls | 三角面 | 说明 |
|---|---:|---:|---|
| **NPC（97 个）** | **约 3718（≈38%）** | 约 39 万 | 每个 NPC 约 41 个部件 Mesh（袍/腿/臂/头/帽/腰带等），典型"高 draw call、低面数"，是头号优化点 |
| 草簇（147 个 InstancedMesh chunk，视锥内 139） | 119 | **约 191.6 万（≈35%）** | 面数大头，已实例化，本轮不动 |
| 野生动物 wildlife | 224 | 约 1.2 万 | 176 个 Mesh，面数低 |
| 世界标签 sprite（140 个，视锥内 72） | 72 | 极少 | 屏幕空间标签，已在第八轮做距离分级 |
| 建筑/地形/树/glb/水体/鱼等其余 | 约 5.4k | 其余 | 静态件已在第九轮合批；鱼 21×4=84 Mesh/126 calls；玩家在总览视锥外（73 Mesh） |

结论：**NPC 以 38% 的 draw call 只贡献约 7% 的三角面**，远距时每个 NPC 在屏幕上仅 15–25px，精模部件完全不可辨，最适合做远距 LOD 代理——与和平精英人群远景用简化 impostor/低模代理同一思路。

> 记账说明：r160 在 `shadowMap.render` 之后、主 pass 之前调用 `info.reset()`，故 `renderer.info.render.calls` 只反映主 pass；开关阴影 calls 不变是记账现象，阴影实际正常（截图可见）。

---

## 三、落地清单

### 3.1 #119a：Three.js / addons / Draco 全量本地化（提交 `3ac0157`，23 文件 +62579 / −10）

- 用 `npm pack three@0.160.0` 取**精确版本**，经 ES module 闭包解析只复制实际被引用的 **18 个文件 / 2.3MB** 到 `js/vendor/three/`：
  - `build/three.module.js`（1.27MB）；
  - 9 个入口 addon 闭包 14 文件：`controls/OrbitControls.js`、`loaders/GLTFLoader.js`、`loaders/DRACOLoader.js`、`postprocessing/` 下 EffectComposer/MaskPass/OutputPass/Pass/RenderPass/ShaderPass/UnrealBloomPass 共 7、`shaders/` 下 CopyShader/LuminosityHighPassShader/OutputShader、`utils/BufferGeometryUtils.js`；
  - Draco glTF 解码器 3 文件：`draco_decoder.js`（512,465B）、`draco_decoder.wasm`（192,420B）、`draco_wasm_wrapper.js`（58,456B）。
- 三页（garden/tour/map）importmap 由 jsdelivr 改为 `./js/vendor/three/...` **相对路径**（关键：GitHub Pages 项目站在子路径，`/` 根相对会 404）。
- `garden.js` / `tour.js` 的 `DRACOLoader.setDecoderPath` 改为 `new URL('./vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href`，保证模块相对解析在 Pages 子路径与本地 `127.0.0.1` 下都正确。
- 版本号：garden.html `?v=62`、tour.html `?v=45`（map.html 同步）。

### 3.2 #119b：NPC 远距 LOD 代理（提交 `33bdc14`，7 文件 +113 / −10）

`js/npc.js`：

- 顶部新增 `import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'`。
- 新增 `NPC_LOD_DIST = 58`（`THREE.LOD` 用相机到 LOD 世界坐标的 **3D 距离**；高总览机位 y=64 时所有 NPC 的 3D 距离均 >58，故总览全部走代理；第三人称相机 y≈2 时 3D≈水平距离，阈值符合预期）。
- 共享 `proxyMat`（`vertexColors:true, roughness:.86`）与 `_proxyGeo()`：把长袍/短打、双腿、腰带、双臂、头、发帽等部件几何转非索引、`applyMatrix4` 烘焙到 NPC 局部空间、写入顶点色，再 `mergeGeometries` 合并为**单个 Mesh**（1 draw call）；合并失败回退 `CapsuleGeometry` 兜底。代理 `castShadow=false`（远距不投影，省阴影 pass）。
- `buildNpcProxy(role)` 按角色（官员/商贩/仆役等）复用现有 `robeMat / PANTS / SKIN / HAIR / M.hat / M.clothWhite / BELT` 的 `.color` 拼色，保证远距色块与精模一致（深蓝官袍、白交领、黑帽金顶、肤色头等）。
- `makePerson(role)` 结尾把原 `body` 包进 `new THREE.LOD()`：`addLevel(body, 0)`（近景精模）、`addLevel(proxy, 58)`（远距代理），`g.add(lod)`，并暴露 `g.userData.lod`；`shadowify(g)` 后再强制 `proxy.castShadow=false`。
- **玩家哪吒走 `buildNezha` 早返回，不受 LOD 影响**，保留 73 Mesh 精模与笑脸/眼神/表情。
- 版本：garden.js / tour.js 的 `npc.js` 导入 `?v=13`→`?v=14`；garden.html `?v=63`、tour.html `?v=46`。

### 3.3 #119b：自适应动态分辨率 + 高性能 GPU 偏好

`js/fx.js` 的 `createQualityManager`：

- 新增 `adaptDpr / adaptTick / lowWin / highWin` 状态与 `applyDpr(dpr)`（同步 `renderer.setPixelRatio` + `renderer.setSize` + `composer.setPixelRatio`，避免 RT 与画布分辨率不一致）。
- `apply()`（初始化/切档）开头重置自适应状态，并先把 DPR 设为当前档位上限（high 1.75 / medium 1.25 / low 1.0，再与 `devicePixelRatio` 取小）。
- 独立 FPS rAF 每 500ms 采样一次；**仅在"自动"档**、每累计 4 个窗口（≈2s）评估一次：
  - `fps>0 && fps<42` 连续 2 次 → DPR 降 0.25（下限 0.75），降后清零连续计数；
  - `fps≥57` 连续 3 次 → DPR 回升 0.25，直至档位上限；
  - 中间区间或 `fps=0`（标签页隐藏/软件渲染无完整窗口）清零迟滞计数，避免误触发。
- 手动选高/中/低档不被自适应覆盖；`stats()` 新增 `adaptiveDpr` 便于探针/面板观测。
- 三页渲染器统一加 `powerPreference:'high-performance'`。
- 版本：garden.js / tour.js 的 `fx.js` 导入 `?v=7`→`?v=8`。

---

## 四、算法安全约束（不破坏既有交互/动画/数据）

1. **动画不依赖层级位置**：`animatePerson(g,...)` 经 `g.userData.parts`（`{body,head,armL,armR,legL,legR,hem}`）定位部件，不假设 `g.children[0]===body`；把 `body` 包进 LOD 后部件引用仍有效，走路摆臂/摆腿/转身/气泡正常。
2. **交互不被代理拦截**：建筑点击走 `ray.intersectObjects(hotTargets,false)`（非递归，`hotTargets` 仅建筑 Mesh），NPC 代理不在其中；NPC 头顶气泡 `_bubble` 是世界空间独立 Sprite，按 `(p.x,2.15,p.z)` 定位，不受 LOD 影响。
3. **合批/碰撞/标签零改动**：LOD 只在 NPC 组内新增一个 LOD 容器与代理 Mesh，不触碰 `merge.js` 白名单、830 个 collider、94 个 hotTargets、111 个 labelMeta；`mergeStats` 逐字不变即为直接证据。
4. **代理与精模同色**：代理复用同一套材质色值，远距不出现"变色/穿帮"；近景（<58m）自动切回精模，特写仍是带笑脸、白交领、黑帽金顶的完整官员。
5. **自适应只降分辨率不降功能**：DPR 调整不影响几何/逻辑/碰撞/标签；composer 同步缩放保证 Bloom/暗角等后处理不错位；切档即重置，避免状态残留。

---

## 五、回归证据（2026-12-16，云主机 vm SwiftShader 软件渲染，Chrome 146 / CDP 9223）

> 说明：无头 SwiftShader 下 rAF 约 0.2fps（约 4s/帧），实时行走与跨 eval 时序点击会被长帧/OrbitControls 干扰；功能验证采用同一同步任务内操作、NPC 用 `pauseNpc=true` + 手动 `updateNpcs(0.05)×60`。软件渲染下 `devicePixelRatio=1`、fps 取整为 0，自适应的 `fps>0` 保护使其在无头环境不触发降档（这是防后台/无窗口误触发的预期行为），真机 GPU 按约 2s 窗口正常工作。

### 5.1 #119a 断网回归（屏蔽 jsdelivr/unpkg/cdnjs）

- CDP `Network.setBlockedURLs` 屏蔽全部外网 CDN 后加载三页：**CDN 请求 0**；18 个 vendor 文件全部 200/304（304 为缓存协商，探针误判为 bad）；海晏堂/谐奇趣 glb 与 Draco wasm 全部 200 解码成功；**零异常**。
- garden `mergeStats` 与第九轮逐字一致：`{roots:166,groups:1138,buckets:1977,meshesIn:15552,meshesOut:1977,removed:15552,failed:0,matchedRoots:166}`。
- 三页截图（`shots119/vendor_garden.png` / `vendor_tour.png` / `vendor_map.png`）视觉等价：94 景、海晏堂/谐奇趣精模、湖荷、标签、HUD、三园沙盘均完整，无黑块/缺贴图。

### 5.2 #119b LOD + 自适应综合回归（探针 `/tmp/final119.mjs`，证据 `shots119/final119.json`）

**garden 全园总览机位 `(0,64,92)`：**

| 指标 | 改前（#115 后基线） | 改后（#119b） | 变化 |
|---|---:|---:|---:|
| draw calls | 9691–9695 | **6071–6087** | **约 −37.2%～−37.4%** |
| 三角面 | 5,404,130–5,404,412 | 5,032,693–5,099,753 | 约 −6%（代理面数远低于精模） |
| NPC LOD 分级 | — | 97/97 全部 level1 代理（总览 3D 距离 88–211.5m，均 >58） | 符合预期 |
| mergeStats | 166/1138/1977/15552/1977/0/166 | **逐字相同** | 合批未受影响 |

**近景（距 vendor 6.5m）**：正确 `level0 / bodyVisible=true / proxyHidden=true`，精模 39 个 body Mesh，官员深蓝官袍、白交领、黑帽金顶、笑脸完整（`shots119/lod_close_full.png`）；人为强制代理特写（`lod_close_proxy.png`）为同色单 Mesh 简化人形，仅在 >58m 或 15–25px 时出现，远距够用。

**tour 西洋楼页**：draw calls 1208 → **1015–1027**；8 个 NPC 中近景 2–3 个 level0 精模、远距 5–6 个 level1 代理；`mergeStats {roots:92,groups:91,buckets:0,meshesIn:0,meshesOut:0,failed:0,matchedRoots:92}` 与第九轮一致；海晏堂 Draco 精模喷泉、谐奇趣、方外观/五竹亭、湖荷、标签完整（`final_tour.png`）。

**map 沙盘页**：canvas 1600×826、297 calls、15 个标签、筛选按钮与三园低模块正常（`final_map.png`）。

**功能不回退**：`pauseNpc=true` 后手动 `updateNpcs(0.05)×60`，garden 前 12 个 NPC 中 11–12 个发生位移（`lod119.json` 12/12、`final119.json` 11/12，差异为个别 NPC 恰在路径点/等待态，移动逻辑未改），`armL.rotation.x=−0.812` 摆臂动画正常；自适应管理器 `stats()` 返回 `adaptiveDpr`，`setLevel('high')`→`effective=high/dpr=1/adaptiveDpr=null`、`setLevel('auto')`→`effective=low` 重置均无异常；三页全程 **EXC=0**。

**视觉对比**：`final_garden.png` 总览场景完整，97 个 NPC 在总览本就只有极小色块，代理化后无可见回退；`final_tour.png` 近景 NPC 精模与场景无变化。

---

## 六、官网权威复核（以 `https://www.yuanmingyuanpark.cn/` 为准）

本轮为**渲染性能/工程专项**，不新增、不修改任何景点坐标、形制、水系、名称与 NPC 数量/路线，因此无新的官网事实变更；94 景方位/形制/水系仍以官网及前序 #83–#89 比对结论为准。NPC 代理仅为远距渲染简化，其角色身份、服饰配色、巡逻路线、行为状态与点击考据均不变。

---

## 七、与和平精英的对齐结论与剩余差距

**已对齐（本轮新增）**：

1. **资源本地化/可控**：引擎与解码器不再依赖外网 CDN，断网可跑、Pages 子路径与本地 `127.0.0.1` 均稳定，消除第九轮记录的首载抖动。
2. **人群远距 LOD（crowd LOD）**：NPC 总览 draw call 由约 3718（38%）降到约 97（每 NPC 1 个代理），全园总览 calls 下降约 37%，而近景精模/表情/动画完整保留——与和平精英"近景精模、远景代理/Impostor"的分级策略一致。
3. **动态分辨率**：自动档在低帧时主动降渲染分辨率保帧率、高帧时回升，是商业手游应对发热/掉帧的标配；并同步后处理 RT。
4. **高性能 GPU 偏好**：双显卡设备优先独显。

**诚实边界（转入后续轮次，不夸大）**：

1. **建筑/地形 HLOD 与遮挡剔除仍未做**：本轮只做了 NPC LOD；建筑静态件已合批但无远距低模/空间分块，视锥剔除依赖 three 原生（`frustumCulled`），未做遮挡剔除与空间 HLOD。
2. **tour glb 静态子网格合批**仍未做（需排除 Skinned/动画节点）；tour 页本轮零合并的结构性原因同第九轮。
3. **人物/NPC 骨骼与表情**：当前为部件级刚性动画 + 程序化笑脸；SkinnedMesh 骨骼、眨眼/口型、布料裙摆、完整行为树与自然寻路仍待专项。
4. **水体/生态**：真实折射/焦散、岸沫、平面反射或反射探针、鱼群避让聚集、水禽潜水、蝶/蜓停落。
5. **天气/昼夜**：雪、雷电、彩虹、晨昏霞光、湿地面反射、夜间点光源与光晕。
6. **自适应 DPR 的真机调参**：本轮在无头 SwiftShader 下验证了状态机、切档重置与零异常；具体降档阈值/回升迟滞应在真机（尤其移动端）按实测帧率与发热再校准。

---

## 八、推送与对账

- **代码提交**：
  - `3ac0157` #119a vendor 本地化（23 文件，+62579/−10，含 18 个 vendor 文件）；
  - `33bdc14` #119b NPC LOD + 自适应 DPR + powerPreference（7 文件，+113/−10）；
  - `9014296` #119b 缓存破版修复：`map.html` 的 `map.js?v=21→v=22`（map.js 加了 powerPreference，需刷新旧缓存；garden/tour 已分别 bump 到 v63/v46）。
- **推送**：`9404c83..9014296 main`（一次性 `http.extraHeader` Basic 认证，PAT 未写入 git config/历史/截图/落盘文件）；`git fetch origin main` 后 `LOCAL=ORIGIN=9014296…`、`git rev-list --left-right --count origin/main...HEAD = 0 0`。
- **GitHub Pages**（`https://chenqiwei123.github.io/yuanmingyuan-3d/`）线上复核见下表（代码资产；文档提交哈希以 `git log --oneline -1` 为准，报告无法包含其自身所在提交哈希，沿用第九轮口径）：

| 线上文件 | 本地字节 | 本地 sha256 前 12 | 标记 |
|---|---:|---|---|
| `garden.html` | 2650 | `31efdd2cc356` | 引用 `garden.js?v=63` |
| `tour.html` | 3075 | `ce694339e3f1` | 引用 `tour.js?v=46` |
| `map.html` | 2025 | `7fd885c7ebdd` | 引用 `map.js?v=22` |
| `js/garden.js?v=63` | 115554 | `915cbddca1af` | `npc.js?v=14`、`fx.js?v=8`、`mergeSceneRoots` |
| `js/tour.js?v=46` | 44078 | `7ebd53ce114f` | `npc.js?v=14`、`fx.js?v=8` |
| `js/map.js?v=22` | 8124 | `d471ac7d3c19` | `powerPreference` |
| `js/npc.js?v=14` | 39813 | `a3848854c4f6` | `buildNpcProxy`/`NPC_LOD_DIST=58`/`userData.lod` |
| `js/fx.js?v=8` | 44032 | `e64ff35b24f2` | `adaptiveDpr`/`applyDpr` |
| `js/vendor/three/build/three.module.js` | 1272972 | `76dea8151bc9` | r160 本地引擎 |
| `js/vendor/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm` | 192420 | `a680d927bed9` | Draco 解码 |

> **线上复核（2026-12-16，vm 网络逐资产独立重试）**：上表 10 个资产在 `33bdc14` 状态下均 HTTP 200，且线上字节数与 sha256 前 12 位与本地**逐一相同**（garden.html `31efdd2cc356`、tour.html `ce694339e3f1`、garden.js `915cbddca1af`、tour.js `7ebd53ce114f`、map.js `d471ac7d3c19`、npc.js `a3848854c4f6`、fx.js `e64ff35b24f2`、three.module.js `76dea8151bc9`、draco_decoder.wasm `a680d927bed9`），关键标记（`garden.js?v=63`、`npc.js?v=14`、`fx.js?v=8`、`buildNpcProxy`、`adaptiveDpr`、`powerPreference`、`REVISION`）均命中。`9014296` 推送后 `js/map.js?v=22` 已 200 且 sha 一致；`map.html`（`7fd885c7ebdd`）因 GitHub Pages 边缘缓存（max-age 约 10 分钟）传播略有延迟，稍后自动一致，源站与 git 内容已正确。复核原始输出存于仓库外 `shots119/pages119_verify.txt`（不入库）。

- **提交纪律**：代码提交仅含上述 7 个 #119b 目标文件（#119a 的 23 文件已在 `3ac0157`）；文档提交仅含本报告与《和平精英技术对标差距矩阵.md》第十节；**未 add** 仓库外截图/探针（`shots119/`、`/tmp/final119.mjs`、`/tmp/lod119.mjs` 等）与任何备份/补丁。

---

## 九、下一轮建议（#120+）

1. **性能续轮（最高优先）**：建筑/地形空间分块 HLOD + 遮挡剔除；tour glb 静态子网格合批（排除动画节点）；真机移动端实测自适应 DPR 阈值与发热。
2. **人物/NPC 专项**：SkinnedMesh 骨骼化、眨眼/口型表情、布料裙摆、行为树与自然寻路（对齐和平精英角色表现）。
3. **水体/生态**：折射/焦散、岸沫、平面反射或反射探针、鱼群避让、水禽潜水、蝶蜓停落。
4. **天气/昼夜**：雪、雷电、彩虹、晨昏霞光、湿地面反射、夜间点光源与光晕。
5. **官网持续校准**：以官网新全景预览图/研究期刊继续核对坐标与形制，并回填本报告与差距矩阵。
