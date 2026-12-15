# 圆明园 3D 复原 · 第八轮：世界标签屏幕空间避让与 POI 分级报告（#113）

> 日期：2026-12-15　基线：`c889f8b`（第七轮 #112 已推送）　页面：`garden.html` / `tour.html` / `map.html`
> 对标对象：《和平精英》世界标记 / POI 标记的屏幕空间管理（近大远小、密集自动收起、关键 POI 优先、矩形防重叠、HUD 安全区、第一人称隐藏）。
> 本轮性质：**UI / 标签渲染技术对齐**，不改动任何景点坐标、形制、水系与官网考据数据。

---

## 一、本轮目标与对标点

第七轮《和平精英技术对标差距矩阵》第七节第 5 条、第七轮报告第九节第 2 条均把"世界标签在总览密集区重叠、需做避让 / 缩放分级"列为明确遗留项。本轮（#113）将其闭环。

和平精英的世界标记（POI / 物资点 / 队友标记）在屏幕空间有一套成熟策略，本项目在 Three.js r160 + Canvas Sprite 的可行域内对齐其**观感与技术思路**：

| 和平精英做法 | 本项目 #113 落地 |
|---|---|
| 标记随距离近大远小、远处弱化 | 按屏幕像素高度计算，屏高 <20px 的远标签透明度 0.62→1 渐变 |
| 密集区域自动收起、保证可读 | 屏幕矩形贪心相交避让，重叠 / 超上限的普通标签收起 |
| 关键 POI 优先保留 | 优先级排序：`always` > `priority`（海晏堂 / 谐奇趣=2，宫门=1，普通=0）> 距离近者优先 |
| 标记不压 HUD（小地图 / 顶部栏 / 底部提示） | `safeTop / safeBottom` 屏幕安全区剔除 |
| 第一人称 / 行走模式隐藏世界标记 | `enabled=false` 时全部隐藏（garden 行走模式实测 0/111） |
| 近距离本景标记收起，避免糊脸 | garden `minDist=18` 水平距离内收起本景标签 |

---

## 二、改前现状与问题（改前证据）

- **garden 页共 111 个世界标签**，构成为：**94 个景点标签 + 6 座宫门 + 1 个"三园交界" + 4 座码头 + 6 座桥梁**（`garden.js` L483 景点循环、L801 `GATE_DEFS`、L824 交界、L828 `DOCK_DEFS`、L851 `BRIDGE_DEFS`）。
- 旧逻辑只有 animate 内一段"距景点 18m 内隐藏"的**距离判断**，**没有任何屏幕空间避让**：总览机位下 111 个胶囊标签在西洋楼簇（万花阵 / 养雀笼 / 方外观 / 海晏堂 / 大水法 / 观水法等）与后湖九州簇互相压盖、文字叠成一团。
- **tour 页**有 10 个热点标签，但不进入任何数组、无显隐逻辑，宽景 / 高位下同样重叠。
- **map 页**仅 `status==='done'` 的 15 个已复原景建标签，无避让；放大机位时顶部标签压住副标题"金色为已复原景，灰色为待认领示意点位"。

---

## 三、落地清单（#113，7 文件，+120 / −16）

| 文件 | 增/删 | 改动 |
|---|---|---|
| `js/common.js` | +92 / −1 | 新增三页共享助手 `YMY.declutterLabels(o)`（L77–168），并在 `window.YMY` 暴露 |
| `js/garden.js` | +9 / −8 | 标签元数据补 `priority` 与 `sceneId`；`window.__DEBUG` 暴露 `labelMeta/labels`；animate 用助手替换旧 18m 块（L2278–2279） |
| `js/tour.js` | +8 / −1 | 新增 `tourLabels[]`，`addHotspot` 入列并标优先级；`__DEBUG` 暴露；animate 接入（L960–961） |
| `js/map.js` | +5 / −0 | 新增 `mapLabels[]`，done 分支入列；`window.__DEBUG={camera,controls,renderer,mapLabels}`；animate 接入（L211） |
| `garden.html` | +2 / −2 | `common.js?v=9→v10`、`garden.js?v=59→v60` |
| `tour.html` | +2 / −2 | `common.js?v=9→v10`、`tour.js?v=42→v43` |
| `map.html` | +2 / −2 | `common.js?v=9→v10`、`map.js?v=20→v21` |

### 当前版本链（#113 工作区）

| 入口 / 模块 | 版本 |
|---|---|
| `garden.html` → `garden.js` | `v60` |
| `tour.html` → `tour.js` | `v43` |
| `map.html` → `map.js` | `v21` |
| 三页共享 `common.js` | `v11`（收尾增量，见下） |
| 三页共享 `css/style.css` | `v26`（未动） |
| 两页共享 `js/fx.js`（garden.js / tour.js 内 import） | `v7`（未动） |
| 其余共享模块 | `nature.js v8`、`npc.js v13`、`buildings.js v38`、`scenes-data.js v14`、`gameplay.js v13`、`mobile.js v1`（均未动） |

### 收尾增量（v11，提交 `093b735`，4 文件 +6 / −4）

主体 `3ff5454` 推送后，最终目检（TAG=`q113f`）发现西洋楼密集簇机位右缘"线法画"等**宽标签被视口左右边缘半切**——原有 NDC 中心 1.12 余量只判断标签中心点，宽标签中心接近边缘时其矩形仍会出屏。遂在 `declutterLabels` 安全区判断后新增**左右视口缘矩形剔除**（`common.js` L130–131）：

```js
// 左右视口缘：标签实际矩形超出画面 >4px 即收起，避免宽标签被半切（对齐和平精英 POI 出屏处理）
if (sx - wPx / 2 < -4 || sx + wPx / 2 > W + 4) { sp.visible = false; continue; }
```

- 用**未加 pad 的原始标签宽** `wPx` 与 ±4px 容差，仅当矩形确实越界才收起，完整在屏的标签不受影响，避免过度隐藏。
- 三页 HTML 引用 `common.js?v=10→v=11`（`garden.html` L53、`tour.html` L59、`map.html` L45）；`garden.js/tour.js/map.js` 版本号不变。
- 该增量独立成提交 `093b735`（仅 `js/common.js` + 三 HTML，未含 `scratch_patch.py`），与主体 `3ff5454`、文档 `653355e` 分开，便于回溯。

---

## 四、共享助手 `declutterLabels` 算法

`YMY.declutterLabels({ camera, renderer, items, enabled, minDist, pad, maxLabels, safeTop, safeBottom })`，每帧对 `items=[{sprite, priority, always, minDist}]` 执行：

1. **总开关**：`enabled===false`（garden 行走模式）→ 全部 `visible=false` 并返回 0。
2. **父级可见性链**：沿 `sprite.parent` 向上，任一父级 `visible===false` 则隐藏（兼容分组 / 整组显隐）。
3. **距离剔除（可选）**：`minDist` 水平距离内的近景标签收起（garden=18m，避免本景标签糊脸）。
4. **相机空间 / 视锥剔除**：相机空间 `z>-0.5`（背后或过近）剔除；NDC `|x|>1.12 || |y|>1.12 || z>1` 剔除（留 12% 边距，避免边缘标签突然消失）。
5. **屏幕矩形**：由 `sprite.scale` 与"世界单位 / 像素"比 `wpp`（透视 `2·dist·tan(fov/2)/H`，正交分支另算）换算标签屏幕宽高，加 `pad` 外扩得到碰撞矩形。
6. **HUD 安全区**：矩形上沿 `< safeTop` 或下沿 `> H-safeBottom` 即隐藏，保证不压顶部标题 / 机位栏 / 天气栏与底部提示条。
7. **左右视口缘半切剔除（v11 新增）**：标签实际矩形（未加 pad）左沿 `< -4px` 或右沿 `> W+4px` 即隐藏，避免宽标签在屏幕左右缘被切掉一半；与第 4 步"中心点 NDC 余量"互补——后者管中心出屏，本步管"中心在屏内但矩形越界"。
8. **排序**：`always` 优先 → `priority` 降序 → 距相机近者优先。
9. **贪心避让**：普通标签**默认显示**，仅当与已占坑矩形相交、或超过 `maxLabels` 时收起；`always` 标签恒显。
10. **远小淡化**：屏高 `<20px` 的标签按 `0.62 + 0.38·clamp((hPx−9)/11)` 降低材质透明度（下限 0.62），避免总览一片标签糊成一团；隐藏标签不占坑。

性能：复用模块级临时 `Vector3`（`_lbW/_lbN/_lbC`）避免每帧分配；规模 n≤111，排序 O(n log n) + 贪心 O(n²) 最坏约 1.2 万次矩形比较 / 帧，实测对帧率无可感知影响（硬件总览 HUD 帧率与改前同档）。

---

## 五、关键缺陷定位与修复（含根因）

1. **【本轮最关键真 bug】贪心循环初值错误导致所有普通标签消失**
   - 现象：首版验收 garden / tour 全部标签 `visible=0`、`helperShown=0`，截图里场景正常但标签全没了。
   - 根因：循环写成 `let show = c.always`（普通标签初值为 `false`），且只在"重叠 / 超上限"时把 `show=false`，**从未在无重叠时置回 `true`**，于是普通标签永远为 false。
   - 修复：改为 `let show = true; if (!c.always) { 超上限或与已占坑矩形相交才 show=false }`。修复后 garden 默认 55/111、tour 4/10、map 10/15，计数与目检均恢复。

2. **map 就绪条件误写（验收脚本 bug，非产品 bug）**
   - 现象：脚本等待 `mapLabels.length>20`，但 map 只有 15 个 done 景，永远 NOT READY。
   - 修复：就绪条件改为 `Array.isArray(window.__DEBUG.mapLabels)`，以"数组已建立"为准。

3. **jsdelivr CDN 偶发 `ERR_CONNECTION_RESET`（环境坑，非代码缺陷）**
   - 现象：硬件 / 软渲染 Chrome 偶发一次加载时模块图未执行——`window.__DEBUG` 不存在、无 canvas、`window.THREE` 为 undefined；快速脚本未监听 `Log` 时 errors 为空，易误判为代码问题。
   - 处置：`Page.reload(ignoreCache)` 后即恢复；最终硬件验收脚本加入"最多 4 次导航 + reload"重试。软渲染回归另见 6.3。

4. **map 放大机位顶部标签压副标题（安全区调校）**
   - 现象：map 放大到 `(0,72,58)` 时，顶部一排标签（同乐园 / 舍卫城等）压在副标题上。
   - 修复：map 顶部栏较矮，设 `safeTop=72`；garden / tour 顶部有标题 + 机位 / 天气 / 操作栏，设 `safeTop=116`；三页底部统一 `safeBottom=54`（提示条 / 触控栏）。
   - 验证：CDP 诊断显示放大机位 9 个顶部标签 `visible=false`（投影 `sy=-19…11`、矩形上沿为负），仅 4 个标签可见；对顶部 150px 条带做 2× 裁剪截图 `crop_m01_top2x.png`，确认安全区内**无任何标签**，标题 / 副标题 / 右上三按钮均无遮挡；截图最上缘的灰色块经放大确认为北缘西洋楼**低模建筑体块**（3D 几何，非标签），不是漏网标签。

---

## 六、双后端回归证据（2026-12-15）

### 6.1 硬件 D3D11（Chrome 159，CDP 9223，`verify113final.mjs` / TAG=`q113f`，**EXC=0**）

| 页 / 机位 | 标签总数 | 可见 | 说明 |
|---|---:|---:|---|
| garden 默认总览 | 111 | **55** | 均匀分布、无重叠、远小近大 |
| garden 高位总览 | 111 | **56** | 与默认机位接近，干净 |
| garden 西洋楼密集簇 | 111 | **13** | 海晏堂 / 蓄水楼 / 万花阵 / 养雀笼 / 方外观 / 大水法 / 观水法 / 宝相寺 / 泽兰堂等互不重叠（加安全区后较无安全区版 14 少 1，顶部 1 个被安全区收起） |
| garden 海晏堂近景 | 111 | **3** | 本景标签按 `minDist=18` 收起，远处"五竹亭"等保留；十二兽首喷泉精模正常 |
| garden 行走模式 | 111 | **0** | `enabled=false` 全隐，主角蓝鞋 / 任务 HUD 正常 |
| tour 默认 | 10 | **4** | 宽景标签干净 |
| tour 宽景 | 10 | **5** | 万花阵 / 方外观 / 海晏堂 / 五竹亭等 |
| tour 高位 | 10 | **6** | 万花阵 / 养雀笼 / 方外观 / 海晏堂 / 五竹亭 / 远瀛观分布理想 |
| map 沙盘总览 | 15 | **10** | 金色 done 标签无重叠 |
| map 放大 | 15 | **4** | 万方安和 / 上下天光 / 蓬岛瑶台 / 海岳开襟；顶部压副标题标签被安全区收起 |

截图（仓库外 `new-chat/shots97/`，不提交）：`q113f_g00_default.png`、`g01_high.png`、`g02_xyl.png`、`g03_close.png`、`g04_walk.png`、`q113f_t00_default.png`、`t01_wide.png`、`t02_high.png`、`q113f_m00_overview.png`、`m01_zoom.png`，以及安全区前证据 `q113a_*`、`q113tm_*`、顶部 2× 裁剪 `crop_m01_top2x.png`。已逐张目检：标签无重叠、无压 HUD、近景不糊脸、行走模式全隐、笑脸主角与场景正常。

`node --check`（复制为 `.mjs` 后）对 `common.js / garden.js / tour.js / map.js` 全部 **OK**。

### 6.2 标签构成与 map 顶部安全区诊断（CDP 实测）

- garden `labelMeta.length=111`，构成见第二节（94 景 + 6 宫门 + 1 交界 + 4 码头 + 6 桥梁）。
- map 放大机位（相机 `(0,72,58)`，视口 1584×905）逐标签投影：`i=6/8/10/5/7/9/11/12/13` 共 9 个顶部标签 `visible=false`（`sy=-19…11`、`y0=-40…-10`，被屏外 / 安全区剔除）；可见的 `i=14/0/3/1` 四个标签 `sy=139/167/197/213`、矩形上沿 `y0=116/144/173/189`，均在 `safeTop=72` 之下。计数与截图一致。

### 6.3 SwiftShader 软件渲染（Chrome 159，CDP 9222，TAG=`q113sw`）

**首次回归的环境故障与处置（非代码问题）**：`verify113sw.mjs` 两次 150s 超时 exit 4。被动监听（`listen9222.mjs`）捕获到真正根因——长期跨会话运行的 chrome97sw 实例 **GPU 进程卡死，无法创建 WebGL 上下文**：

```
THREE.WebGLRenderer: A WebGL context could not be created.
Reason: Could not create a WebGL context, VENDOR=0x8086, DEVICE=0x9a49,
Sandboxed=yes, ErrorMessage=BindToCurrentSequence failed.
[EXC] Error: Error creating WebGL context.
    at new WebGLRenderer (three.module.js:28672)
    at garden.js?v=60:49:18
```

此时 jsdelivr 模块已正常加载（`netFail=0`，堆栈进入 `garden.js?v=60` 第 49 行 `new WebGLRenderer`），本地模块服务器日志全部 200——排除 CDN 与 #113 代码。处置：**仅**终止 `*chrome97sw*` 专用 profile 进程树（不碰 chrome97hw 与用户日常 Chrome），用原参数（`--headless=new --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --remote-debugging-port=9222 --user-data-dir=...\chrome97sw`）重启；重启后探针 `context=true`、renderer=`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) ...))`，上下文恢复。

**稳健脚本 `verify113sw2.mjs`（不绕 HTTP 缓存 + CDN 失败早停 + 多次导航重试 + 长超时）在新实例一次通过，exit 0、`SW_ASSERT true`、`EXC=0`、`NETFAIL_UNIQUE=0`：**

| 页 | ready | GPU 渲染器 | eff | bloom | sw | 标签 总/显 | NPC | mesh | 三角面 |
|---|---|---|---|---|---|---:|---:|---:|---:|
| garden | 67s | ANGLE Vulkan SwiftShader Subzero | low | **false** | true | 111 / **55** | 97 | 23379 | 5,637,294 |
| tour | 35s | 同上 | low | **false** | true | 10 / **4** | 8 | 1333 | 1,175,661 |
| map | 7s | 同上 | （无 postFX/quality） | — | — | 15 / **10** | — | — | — |

软渲染可见标签数（garden 55 / tour 4 / map 10）与硬件 D3D11 完全一致，证明避让逻辑与后端无关、结果确定。截图 `q113sw_garden.png`、`q113sw_tour.png`、`q113sw_map.png` 目检：**全屏无 UnrealBloom 黑带**（low 档自动关 Bloom），标签无重叠、无压 HUD；garden 总览果岭短草 / 后湖荷花 / 94 景建筑、tour 海晏堂兽首喷泉与方外观 / 五竹亭、map 沙盘湖体与金色标签均正常。HUD 瞬时 FPS 显示 0–1 为 SwiftShader 软渲染 563 万三角面的预期表现，不代表真机 GPU（与第七轮 5.3 节一致）。

### 6.4 v11 边缘剔除收尾回归 + 主角赤脚复核 + 黑色异物排查（2026-12-15）

**（1）v11 硬件回归**（Chrome 159 / CDP 9223 / `verify113final.mjs`，TAG=`q113g` 与 `q113j`，均 exit 0、**EXC=0**）：两次独立全量运行计数完全一致，结果确定。

| 页 / 机位 | v10（q113f）可见 | v11（q113g/q113j）可见 | 变化原因 |
|---|---:|---:|---|
| garden 默认总览 | 55 | **52** | 3 个左右缘半切标签收起 |
| garden 高位总览 | 56 | **53** | 同上 |
| garden 西洋楼密集簇 | 13 | **11** | 右缘"线法画"等 2 个半切标签收起，最右"方河"完整在屏 |
| garden 海晏堂近景 | 3 | **2** | 边缘标签收起 |
| garden 行走模式 | 0 | **0** | 不变（全隐） |
| tour 默认 | 4 | **4** | 不变 |
| tour 宽景 | 5 | **4** | 1 个右缘半切标签收起 |
| tour 高位 | 6 | **6** | 不变 |
| map 总览 / 放大 | 10 / 4 | **10 / 4** | 不变 |

目检 `q113g_g00_default.png`（52 个标签全部完整在屏、无半切）、`q113g_g02_xyl.png`（右缘半切消失、"方河"完整、无新空洞 / 重叠）、`q113g_t01_wide.png`（万花阵 / 方外观 / 海晏堂 3 标签干净，水面荷花 / 鸭 / 蝶正常）、`q113j_g02_xyl.png`（复跑同区域干净）。

**（2）主角赤脚复核**（`verifyfeet113.mjs`，TAG=`feet113`，garden 6 张 + tour 2 张，exit 0、EXC=0）：针对 g04 底部两个蓝色块状物疑似"鞋"的疑点，用 CDP 按 player 朝向拍前 / 侧 / 后低角度与俯卧视角，并读 `player.userData.parts.footL/footR` 世界坐标定位脚踝。结论：

- 主角哪吒由 `buildNezha`（`js/buildings.js` L2126 起）构建，双腿为蓝色灯笼裤（小腿底收窄露踝），**赤脚**为肤色 `SphereGeometry(0.085,14,10)` + 前端 5 趾（L2154–2160），脚底约 y−0.008 贴地；NPC（`js/npc.js`）才穿深色布鞋，二者不混用。
- 前侧低角度（`feet113_b_front.png`）清楚显示肤色赤脚、脚趾、无鞋；侧面（c）赤脚前伸；身后（d）仅见蓝裤腿与脚跟小边（脚朝前方，身后视角只见脚跟，物理正确）；俯卧（e/f）正面贴地、双臂前伸、双腿后翘、两只赤脚翘起清晰；tour 页（g/h）同一 `buildNezha`，同样赤脚。**g04 蓝块确认为蓝色裤腿 + 被弹窗 / 屏幕下缘裁切的赤脚脚跟，并非鞋**；赤脚需求在站立 / 前 / 侧 / 后 / 俯卧及两页均满足，未改码。

**（3）黑色折角状 3D 异物排查（任务 #114，结论：一次性 GPU/阴影瞬态伪影，非代码缺陷，无需改码）**：

- 现象：`q113f_g02_xyl.png` / `q113g_g02_xyl.png` 右上（约屏幕 x1290–1470、y255–400，大水法 / 方河以北、北灰墙上方）有一个**纯黑、巨大、折角 / 飘带状**形体（左侧宽四边形 + 右上细长刃）；放大裁剪 `crop_blackshape_3x.png` 确认是 3D 形体而非标签（标签为金描边深色胶囊带文字）。
- 排查链：① CDP 射线检测该区域，命中深色屋顶材质 `#495257`（DoubleSide：角楼锥顶约 10.2×1.9×10.2，及两条长 23.9 / 18.1 的压顶条）、灰墙 `#7e8588` 与树木，**无任何纯黑基础材质网格**；② 枚举屏幕区域全部深色网格的世界包围盒 / 父级链，最大件为角楼锥顶与压顶条，尺寸均不足以构成该折角面；③ 关阴影对比截图（`q113h_black_noshadow.png`）时该次运行黑块本就未出现；④ 精确复刻 verify 时序（先点 `[data-preset="4"]` 高位预设再 setCam）的 `q113i_g02_repro.png` 黑块不出现；⑤ 对昼夜时间做 12 / 15 / 17 / 18 点扫描（`q113i_t12/t15/t17/t18.png`，太阳由正午到低角度）黑块均不出现，排除"低角度长阴影 / 法线翻转"假设；⑥ 用已推送 v11 代码完整复跑 `verify113final`（TAG=`q113j`，exit 0、EXC=0），`q113j_g02_xyl.png` 同区域干净。
- 结论：黑块仅在跨会话长期运行的 chrome97hw 测试实例的 q113f / q113g 两次连续运行中出现，之后 q113h / q113i / q113j 三次全新页面加载（各自重建 WebGL 上下文、重传纹理）均不复现，且与 v11 标签改动无关（v11 只动 `declutterLabels` 显隐，不碰几何 / 材质 / 阴影）。判定为**长寿命测试 Chrome 的一次性 D3D11/GPU 阴影贴图或纹理上传瞬态伪影**（同机 chrome97sw 早前曾出现 GPU 进程卡死、WebGL 上下文创建失败，见 6.3，可佐证该测试机 GPU 进程在长会话下不稳定），非仓库代码缺陷，用户全新打开页面不会复现。已在 #114 留存排查证据，暂不为此引入额外代码改动；若后续在真机 / 新实例再次稳定复现，再按"射线命中对象 → 材质 / 法线 / 阴影相机"路径定位修复。

---

## 七、官网权威复核（以 `https://www.yuanmingyuanpark.cn/` 为准）

本轮为**标签 UI 技术对齐**，未改动任何景点坐标、建筑形制、水系与年代数据，因此**无需因官网信息改码**。标签优先级与官网权威格局一致：

- 海晏堂、谐奇趣是长春园北部西洋楼带状布局（约 850m×115m）的两大核心节点，且为两个真实 glb 精模，故设为最高优先级 `priority=2`，密集避让时优先保留（官网研究 34、86 期）。
- 六座宫门、"三园交界"、四座码头、六座桥梁标签，对应 #86/#87 已按官网《圆明园导览图》校准的三园边界、宫门、码头与桥梁设施。
- 94 景数据与三园格局、水系、西洋楼方位的对应关系沿用第七轮报告第六节的权威复核结论，来源 URL（首页、研究 32/34/86/02/55/65 期、文创指南 PDF、图片新闻索引）不再重复罗列。

---

## 八、与和平精英的对齐结论与剩余差距

**本轮已对齐**：POI 屏幕空间贪心避让、距离分级与远小淡化、关键 POI 优先级、HUD 安全区、行走 / 第一人称隐藏、近景本景收起；三页（garden / tour / map）同一套共享助手，行为一致。

**差距矩阵更新**：《和平精英技术对标差距矩阵.md》第七节第 5 条"世界标签重叠需避让 / 分级"由 #113 **闭环**，并在该矩阵新增"第八轮闭环状态（#113）"小节。

**诚实边界（不夸大）**：

1. 本项目标签是 Canvas 绘制的 Sprite，避让为**屏幕空间贪心算法**，并非和平精英引擎级的 HLOD / 标记系统；极端密集时会主动收起部分普通标签（设计上保证"可读优先于全显"）。
2. 标签未做引线 / 距离数字 / 点击聚焦等增强（列入下一轮）。
3. 其余结构性差距维持第七轮结论：性能合批 / 静态合并 / LOD / 遮挡剔除、人物 SkinnedMesh 骨骼表情与布料、水体真实折射 / 焦散 / 岸沫 / 反射探针、鱼群与水禽等生态 AI、雪 / 雷电 / 彩虹 / 夜间点光源等，均未在本轮范围。

---

## 九、推送与对账

- **代码主体提交**：`3ff5454e29b7ed3d8f0f652bfcb6ae8c78ef4d1b`（短 `3ff5454`），7 文件 +120/−16（三 HTML + common/garden/tour/map 四 JS）。
- **文档首版提交**：`653355ecd4207dfb56a6839dfd0f6399b89fae15`（短 `653355e`），仅两份 docs（本报告 + 差距矩阵）+230/−1。
- **代码收尾提交（v11 边缘剔除）**：`093b735cb7bf5da34cfad0fa2e46f4d477fa5c0b`（短 `093b735`），4 文件 +6/−4（`js/common.js` + 三 HTML 的 `common.js?v=11`）。
- **推送时间线**（一次性 PAT 经 `http.extraHeader=Authorization: Basic <base64(x-access-token:...)>`，**PAT 不写入仓库配置、提交历史、截图或本报告**；PS 把 git stderr 进度包成红色 NativeCommandError，以 exit code=0 + `<old>..<new> main -> main` 为准）：
  - `c889f8b..3ff5454  main -> main`（代码主体）；
  - `3ff5454..653355e  main -> main`（文档首版）；
  - `653355e..093b735  main -> main`（v11 收尾），三次 `PUSH_EXIT=0`。
- **对账（v11 推送后）**：`git fetch origin main`，`LOCAL = ORIGIN = 093b735cb7bf5da34cfad0fa2e46f4d477fa5c0b`，`git rev-list --left-right --count origin/main...HEAD = 0 0`，`git diff origin/main HEAD` 为空（0 行）；工作区仅剩未跟踪的 `scratch_patch.py`（永不提交）。
- **GitHub Pages 线上复核**（`https://chenqiwei123.github.io/yuanmingyuan-3d/`，`?nocache=` 绕缓存，HTTP 200，字节为线上实测）：

| 资源 | HTTP | 线上字节 | 关键标记 |
|---|---:|---:|---|
| `garden.html` | 200 | 2700 | `garden.js?v=60`、`common.js?v=11` |
| `tour.html` | 200 | 3125 | `tour.js?v=43`、`common.js?v=11` |
| `map.html` | 200 | 2075 | `map.js?v=21`、`common.js?v=11` |
| `js/common.js?v=11` | 200 | **8033** | `declutterLabels`、`safeTop`、左右缘剔除 `wPx / 2 < -4`（与本地 8033B 完全一致） |
| `js/garden.js?v=60` | 200 | 114091 | `declutterLabels`、`labelMeta` |
| `js/tour.js?v=43` | 200 | 42893 | `tourLabels`、`declutterLabels` |
| `js/map.js?v=21` | 200 | 8050 | `mapLabels`、`declutterLabels` |

> 说明：`map.html`（工作区 CRLF 2123B）与 `map.js`（CRLF 8270B）线上字节略小，是 Git 提交时 CRLF→LF 规范化所致（线上 2075B / 8050B），关键标记全部命中、内容一致；其余 LF 文件字节与工作区完全相同。`common.js` 为 LF，v11 线上 8033B 与本地逐字节一致。
- **文档提交**：本报告与《和平精英技术对标差距矩阵.md》第八节首版随 `653355e` 入库；本次 v11 补记（第三节增量、第四节第 7 步、第六节 6.4、第九节 v11 对账）为**仅改 docs 的后续提交**，提交哈希以 `git log --oneline -1` 为准（报告无法包含其自身所在提交哈希，沿用首版口径）；文档提交不动代码，代码内容与 `093b735` 完全一致。
- 提交纪律：代码主体提交仅含 7 个目标文件、v11 收尾提交仅含 4 个目标文件；文档提交仅含本报告 + 差距矩阵；**未 add 未跟踪的过时补丁 `scratch_patch.py`**（保持 untracked）。
- 截图与 CDP / 补丁脚本位于仓库外 `new-chat/shots97/`（`q113f_*`、`q113g_*`、`q113h_*`、`q113i_*`、`q113j_*`、`feet113_*`、`crop_blackshape_3x.png`、`contact_q113i.png`、`q113a_*`、`q113tm_*`、`q113sw_*`、`crop_m01_top2x.png`）与系统临时目录，均不提交。

---

## 十、下一轮建议（#115+）

> **临时任务 #114（西洋楼机位黑色折角异物）已闭环**：经射线 / 包围盒 / 关阴影 / 时序复刻 / 时间扫描 / 全量复跑六步排查，判定为长寿命测试 Chrome 的一次性 GPU/阴影瞬态伪影、非代码缺陷，三次全新加载不复现，详见 6.4（3）。若真机 / 新实例稳定复现再重开。

1. **性能专项（最高优先）**：同类建筑 / 草 / 树 `InstancedMesh` 合并、`BufferGeometryUtils.mergeGeometries` 静态合批、`THREE.LOD` 远距低模、视锥 + 区域 / 遮挡剔除，目标把 draw call 从约 2 万降到数千（软件渲染下 garden 约 2.3 万 mesh / 563 万三角面）。
2. **标签与 UI 增强**：标签引线 + 距离数字 + 点击聚焦、移动端安全区真机实测、`map.html` 顶栏三按钮包 `.top-actions` 统一横滑。
3. **人物 / NPC 专项**：`SkinnedMesh` 骨骼化、眨眼 / 口型表情、布料 / 裙摆摆动、NPC 行为树与更自然寻路。
4. **水体 / 生态**：折射 / 焦散、岸边泡沫、平面反射或反射探针、鱼群避让聚集、水禽潜水、蝶 / 蜓停落。
5. **工程稳健性**：评估把 Three.js 与 addons 本地化到 `js/vendor/`，消除本轮软渲染回归暴露的 jsdelivr 慢 / 抖动对验收与线上可用性的影响（线上 Pages 同样依赖该 CDN）。
6. **官网持续校准**：以官网新发布的全景预览图 / 研究期刊继续核对坐标与形制，并把结论回填本报告与飞书对比文档。
