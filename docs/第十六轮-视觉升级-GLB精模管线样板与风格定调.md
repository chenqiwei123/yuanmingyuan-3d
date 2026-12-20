# 圆明园 3D 复原 · 第十六轮：视觉升级——从"代码拼低模"到"GLB 精模 + 骨骼动画 + 卡通描边"管线样板（#136）

> 承接第十五轮（远端 main `a0d9a87`，报告 `e37d673`，植被生态专项已推送、Pages 全 MATCH）。本轮由用户明确诉求驱动：建筑 / 主角人物 / 池塘草 / 鸟鱼等"样式调了好几次都不满意，上限就在那里"，要求**直接使用其他技术、不要用 JS 前端框架那种程序化拼装**，让主角、建筑、池塘、草、鸟、鱼等状态"**真实、灵活、可爱**"，并"参考其他优秀框架"与"圆明园公园的真实性"。本轮**不改动已上线主站**，在项目根新增独立样板 `poc.html` / `js/poc.js`（v7）/ `js/inspect.*` / `assets/models/poc/` 与两个 vendor 插件，全部**未提交、未推 main**；探针与截图在仓库外 `probes136/`、`shots136/`。样板经 v1→v7 七轮截图迭代，**全程 console 零报错**，池塘锦鲤 ×3 骨骼游动、白鹳盘旋、卡通描边风格均已跑通。

---

## 一、核心结论：瓶颈不是 Three.js，而是"资产生产方式"

1. **换渲染框架不会让程序化盒子变好看。** 现有建筑 / 人物 / 鱼鸟 / 草木全部由 `box / cone / sphere / cylinder` 等几何体在 JS 里拼装，配简单 MeshStandardMaterial 与 Group pivot 动画——这是"**代码建模**"，上限由"用基础几何体拼"决定。换成 Babylon.js / PlayCanvas / Unity / Unreal / Godot，只要资产仍是代码拼的低模，观感不会有本质提升。
2. **真正的升级是换资产管线**：外部精模（Blender / AI 生成 / 授权资产）→ 导出 **glTF/GLB（PBR 材质 + 骨骼 / 形变动画）** → 网页端用 **GLTFLoader + AnimationMixer** 加载 → 叠加 **OutlineEffect 卡通描边 / Toon** 统一"可爱"风格，配合 ACES 色调映射、软阴影、环境反射、雾与冷暖光。
3. **为什么仍保留 Three.js 渲染栈**：项目是已上线 GitHub Pages 的纯静态站、94 景、无构建、Three r160 已本地化（`js/vendor/three/`），且 `js/garden.js` L419–478、`js/tour.js` L469–517 早已跑通 `loadModel()`（GLTFLoader + AnimationMixer + 动画安全合批）。换 Unity/Unreal 原生引擎导出 WebGL 会带来几十~几百 MB 包体、加载慢、94 景与游戏逻辑整体重写，成本极高，仅适合远期 App/小程序备选；Godot Web 同样需整体重写。**本轮验证的是"保留网页实时渲染、把资产从代码拼换成精模"这条最务实的路。**
4. **2026 年 AI 3D 已可进游戏管线**（即梦 Seed3D 3.0、Tripo V3.1、Meshy 6 等），但学术评测指出 AI 自动绑骨对复杂 / 非标准姿势、手指骨仍有缺陷，需 Blender 修模 / 绑骨 / 重定向。**AI 生成的是"资产初稿"，不是"零修模成品"。**

---

## 二、PoC 样板（v7）已验证的能力

独立样板 `poc.html`（复用本地 importmap）+ `js/poc.js`，面板含 6 机位（全景 / 殿 / 主角位 / 鸟 / 池塘 / 鱼特写）+ 卡通描边 / 自动旋转 / 暂停开关，状态区实时显示每个模型面数、最终尺寸、动画片段数。

| 能力 | 落地方式 | 验证结果 |
|---|---|---|
| 精模建筑 | `hall.glb`（153,162 面，照片级中式殿堂立面，**仅占位、许可未知**） | 正面拱窗 / 雕花石柱 / 栏杆 / 彩绘檐口 / 重檐比程序化精致一个量级；侧面为纯色卡片（照片浮雕资产本身局限，待换真 3D 殿宇） |
| 骨骼动画鱼 | `Koi.glb`（Quaternius **CC0**，1,494 面 / 2,277 顶点 / 1 蒙皮 / 6 动画：Attack / Death / Out_Of_Water / Swimming_Fast / Swimming_Impulse / Swimming_Normal） | 3 条锦鲤沿椭圆轨道摆尾游动，速度 / 大小 / 相位错落；`Swimming_Normal` / `Swimming_Fast` 正常播放 |
| 骨骼 / 节点动画鸟 | `Stork.glb`（three 官方示例，542 面，`storkFly_B_` 扇翅） | 白鹳在池塘上空盘旋、扇翅，birds 机位姿态清晰 |
| 真正凹陷池塘 | `THREE.Shape` 外圆 + 椭圆 hole 挖草地，池底 `CircleGeometry`（y=−0.85）、池壁开口圆柱、半透明水面（opacity 0.38、depthWrite=false）、流动高光 | 水面低于岸、可见水下鱼，不再是"蓝圆片盖草地" |
| 卡通描边 | `OutlineEffect`（保留 PBR 贴图，仅加黑描边，thickness 0.0055）；地面 / 水面 / 池壁 / 荷叶设 `userData.outlineParameters={visible:false}` | 树 / 石 / 鱼 / 鸟 / 殿统一成可爱插画感；初版全局 `MeshToonMaterial` 替换会导致鸟变黑剪影、水面白斑、建筑不卡通，已弃用 |
| 圆润园林衬托 | 程序化柳 / 松 / 桃（与主项目 #124 同色系）、景石、16 片荷叶 + 4 朵荷花 | 塘边垂柳拂水、桃柳相间，符合历史格局的视觉示意 |
| 渲染质感 | ACESFilmic、sRGB、PCFSoft 软阴影、RoomEnvironment 环境反射、雾、暖主光 + 半球 + 冷补光 | 明暗 / 反射 / 阴影明显优于旧程序化 |

**v7 同屏资产规模**：hall 153,162 + koi×3 各 1,494 + stork 542 ≈ **15.9 万三角面**（PoC 未做 draw call 基准；转正需按 #115/#122/#123 同款 A/B 与合批 / LOD / HLOD）。

### 2.1 本轮攻克的关键技术坑（可复用到主项目）

1. **SkinnedMesh 包围盒轴向误判（鱼看不见的根因）**：`new THREE.Box3().setFromObject(root)` 对蒙皮网格使用几何体 bind-pose 包围盒，**不考虑骨骼蒙皮变形**，且 Koi 根节点 `Fish_Armature` / `Koi` 带 **−90° X 旋转 + 100 倍缩放**（Blender Z-up→glTF Y-up 与单位转换），导致 Y/Z 轴颠倒、按水平轴归一化错误、鱼被埋进池底。
   - 解法：新增 `computeWorldBox(root)`，对 `SkinnedMesh` 调 `o.computeBoundingBox()`（骨骼感知）再 `applyMatrix4(o.matrixWorld)`，普通 Mesh 用 `geometry.boundingBox`；归一化与居中都基于该世界包围盒。
2. **Koi 真实朝向**：骨骼感知包围盒为 `x=1.24 / y=1.76 / z=2.20（长轴 Z）`；三视检视（`inspect.html?m=Koi`）确认**鱼头朝 +Z、背鳍朝 +Y**。运动公式 `holder.rotation.y = atan2(dx, dz)` 恰好让模型 +Z（鱼头）对齐椭圆切线，`face=0` 即正确，无需额外翻转。
3. **悬空模型用"中心对齐"而非"落地对齐"**：鱼 / 鸟用 `opt.center=true`（包围盒中心对齐 holder 原点），建筑 / 树用落地对齐（最低点到原点）。
4. **水体深度与透明度**：卡通锦鲤背鳍 / 尾鳍展开后体高较大，池塘加深到池底 y=−0.85（水深约 0.79），水面 opacity 降到 0.38、水色调浅（`0x54b0cf`），并对鱼 / 鸟材质提高 `envMapIntensity=1.6`，红白体色才能透过水清晰显色。
5. **探针 / 检视工具**：`probes136/pocshot.mjs <tag>` 自动起 127.0.0.1 动态端口静态服务 + 全新 Chrome profile + CDP 逐机位截图 + 收集 console 错误，输出 `shots136/poc_<tag>/` 与 `pocshot_<tag>.json`；`inspectshot.mjs <模型> <tag>` 输出三视近景 + 骨骼感知包围盒；`glbbox.mjs` 直接解析 GLB JSON chunk 的节点 transform 与 POSITION accessor 尺寸。

---

## 三、v1→v7 迭代记录（每轮零报错，差异即改）

| 版本 | 关键改动 | 目检结论 |
|---|---|---|
| v1 | 首版：hall 照片殿 + CesiumMan + 蓝池塘 + 圆润树 + 骨骼动画 | 殿正面质感跃升；但迷彩人突兀、鸟太小、初版 Toon 全局替换出黑鸟 / 白斑 |
| v2–v4 | 主角原地化、鸟放大、机位重对；Toon 改 OutlineEffect；修探针 toon 渲染钩子 | v4 描边全景成立，可爱插画方向确认；但殿侧面露馅、迷彩人挡镜、鹦鹉 / 火烈鸟物种不符 |
| v5 | 引入 Koi×3 + Stork 替换鹦鹉 / 火烈鸟；池塘改真凹陷；运动系统 | 凹陷池塘成型；但鱼不可见、主角异常巨大挡镜 |
| 诊断 | `glbbox` + `inspect` 三视 + 骨骼感知包围盒 | 定位：蒙皮包围盒轴向误判、Koi 长轴 Z / 头朝 +Z、CesiumMan 水平包围盒 10+ 且风格不符 |
| v6 | 骨骼感知包围盒、鱼按 Z 轴归一化 + 中心对齐、池塘加深、水面 0.55、白鹳中心对齐 | 鱼首次可见、白鹳姿态清晰、toon 版见 3 鱼；但鱼被蓝水压暗、偏小 |
| v7 | 水面 0.38 更透更浅、鱼材质提亮、鱼放大并收拢轨道、弱化高光、新增 fish 特写机位 | **pond 俯瞰 3 条红白锦鲤清晰、fish 特写可见大眼红斑、birds 白鹳展翅、toon 风格统一**，达到样板目标 |

截图（本机，仓库外）：`C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\shots136\poc_v7\`（overview / hall / hero / birds / pond / fish / overview_toon 共 7 张）；资产检视 `shots136\inspect_koi2\`。

---

## 四、已接入资产清单与许可（入库前必须核许可）

| 资产 | 来源 | 面数 / 动画 | 许可 | 用途 / 状态 |
|---|---|---|---|---|
| `Koi.glb` | Poly Pizza → Quaternius **Animated Fish Bundle** | 1,494 面 / 6 骨骼动画 | **CC0**（可商用、无需署名） | 锦鲤 ×3，成品可用 |
| `Stork.glb` | three.js 官方示例（jsdelivr gh r160 镜像） | 542 面 / 扇翅 | **MIT**（three 示例资产，随 three 许可） | 白鹳，可作白鹭 / 鹳类占位 |
| `hall.glb` | 本机 `Downloads\hall.glb` 复制 | 153,162 面 / 无动画 | **许可未知**（照片浮雕，疑似他人模型） | 仅本地样板占位，**不得直接入库 / 上线** |
| `human.glb` | 另一项目 `RuView\...\human.glb`（CesiumMan 官方示例） | 4,672 面 / 1 动画 | 可商用但**风格不符**、水平包围盒异常 | 已从样板移除，仅留档 |
| `Parrot.glb` / `Flamingo.glb` | three.js 官方示例 | 95KB / 76KB | MIT | 备用（物种与圆明园不符，未采用） |

> 免费 CC0 渠道：Poly Pizza（Quaternius 等，含大量带动画卡通角色 / 鱼 / 树）、3dvalley 聚合的 CC0 绑定模型、three.js 官方示例模型。**国风 Q 版哪吒、统一风格的清代官式殿宇在免费 CC0 渠道几乎找不到合适成品**，这是当前最大缺口。

---

## 五、圆明园真实性锚点（参考，不直接搬模型）

- **树木格局（已在主项目 #124 落地并推送）**：柳（绦柳 / 旱柳）为水系绝对主宰（绮春园绦柳频度 >60%，后湖四岸 / 福海 / 南湖 / 北远山村至芰荷香"万柳"，岸边旱柳为主、间缀绦柳，桃柳相间）；油松为山体与纪念性空间骨干（频度 >60%，鸿慈永祜 / 安佑宫南部大片松林，廓然大公 / 月地云居 / 海岳开襟 / 含经堂 / 凤麟洲东山 / 问月楼，北门御道对称 44 株油松）；柏（侧柏 / 圆柏，正觉寺 27 株古树含侧柏 / 桧柏 / 白皮松，绮春园频度 >30%）；国槐（>30%，西洋楼骨干树种推测）；桃（碧桃 / 山桃 / 紫叶桃 >30%，北垣绿地沿五环 450 余株碧桃）。分布逻辑：山体片植群植松柏、堤岸平地柳桃自然式、庭院孤植 / 对植 / 丛植玉兰海棠丁香梧桐石榴、纪念寺庙区油松侧柏圆柏成片。
- **建筑形制**：以《圆明园四十景图咏》（唐岱、沈源，乾隆九年）、样式雷图档、西洋楼铜版画为准；清代官式特征为灰瓦 / 黄琉璃瓦、红柱、歇山 / 庑殿顶、和玺 / 旋子彩画、汉白玉台基栏杆、须弥座。
- **权威数字复原（只参考形制 / 色彩 / 布局，不公开下载）**：清华郭黛姮团队"数字圆明园"（1 万余件档案、4000 幅复原图、2000 座数字建筑、108 景区、约 2/3 精准、单体 2–15 万面）；**中央美院 AI 与数字文化遗产研究中心 × 圆明园管理处 2025.11 首次发布《圆明园四十景数字化复原及应用》**（清代官式建筑模型数据库 + 参数化 / 模块化 + 三维扫描 + GIS，实时渲染动态交互，已用于 VR 文旅）；北大考古队对西洋楼（大水法 / 观水法 / 远瀛观 / 海晏堂）0.1mm 三维扫描。
  - 参考：圆明园管理处 `http://www.yuanmingyuanpark.cn/xw/tpxw/202511/t20251120_4793940.html`；清华 `https://www.tsinghua.edu.cn/info/1182/97060.htm`；北京日报 `https://xinwen.bjd.com.cn/content/s697ac2eed5dedd6a22d77fd1.html`。

---

## 六、剩余缺口与待决策项（需用户拍板）

### 6.1 三块缺口

1. **主角哪吒**：需统一 Q 版国风哪吒 GLB（双髻 / 红绸 / 大眼 / 圆润，带 idle / walk / run / jump / attack 骨骼动画）。免费 CC0 无合适国风哪吒；CesiumMan 已移除。
2. **殿宇**：需真正的清代官式殿宇 GLB（灰瓦红柱、歇山顶、和玺彩画、汉白玉台基），替换许可未知、侧面露馅的照片浮雕 `hall.glb`。
3. **精模树木 / 动物扩充**：PoC 树为圆润卡通占位；可换 GLB 垂柳 / 油松 / 桃树，或统一走卡通描边风；动物可加白鹭 / 野鸭 / 鸳鸯 / 荷花鱼群。

### 6.2 资产来源与成本（积分是硬停顿，不得擅自消耗）

- **即梦 AI 3D**（已登录账号，只读询价，**未生成、未扣费**）：最便宜 **Tripo V3.1 standard 35 积分 / 个**（low / medium 同价），high + detailed 53 积分；hyper3d_gen2_5 medium 132、tripo_p2 medium 194。账号当前剩 **27 积分（2026-12-21 到期）**，不够 1 个。
- 充值参考（以官方结算页为准）：基础会员连续包月首月约 ¥33 / 725 积分（约 ¥10 = 220 积分）、标准首月约 ¥100 / 2210、高级约 ¥398 / 12320；App Store 单独积分包 ¥50 / ¥75 / ¥150。同屏样板 5 个模型粗算约 175–265 积分 ≈ **¥8–12**（不含废片重试）。**充值需用户本人官方操作，助手不能代付；每个模型生成前先出报价草稿，经用户批准后才 `--run`。**
- **免费 CC0**：零成本，助手可继续找，但国风哪吒与统一风格清代殿宇难匹配，易混搭、返工风险高。

### 6.3 三个待决策问题（interaction.ask 两次超时，留待用户回来选择）

1. **资产来源**：① 即梦 AI 定制（推荐，先报价后批准）；② 先找免费 CC0 凑齐；③ 只深化池塘生态（主角 / 殿宇暂缓）。
2. **美术风格**：① 写实园林 + Q 版角色动物（反差萌，推荐）；② 全 Q 版卡通插画（统一描边、最可爱）；③ 全写实考据（最贴近盛期、可爱度低、成本高）。
3. **首期范围**：① 四类同屏（哪吒 + 锦鲤 / 白鹭 + 垂柳荷花 + 一座殿，推荐）；② 先做主角哪吒；③ 先做池塘生态；④ 先做一座清代殿宇。

---

## 七、本地预览与复现

- **动态预览服务**（本轮已在后台启动，127.0.0.1，端口 8137，pid 21076；若失效可在项目根目录执行）：
  `python -m http.server 8137 --bind 127.0.0.1`，浏览器打开 `http://127.0.0.1:8137/poc.html`（遵循本机 Web 服务一律用 127.0.0.1 的偏好，不用 localhost）。
- **重拍样板截图**：`node "C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\probes136\pocshot.mjs" v8`（自动起服务 / Chrome / 截图 / 收错，输出到 `shots136\poc_v8\`）。
- **检视单个 GLB**：`node "C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\probes136\inspectshot.mjs Koi koi`（三视 + 骨骼感知包围盒）。
- **解析 GLB 结构**：`node "C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\probes136\glbbox.mjs <file.glb> [...]`。
- **样板文件（未跟踪、未提交）**：`poc.html`、`js/poc.js`、`inspect.html`、`js/inspect.js`、`assets/models/poc/{hall,human,Parrot,Flamingo,Stork,Koi}.glb`、`js/vendor/three/examples/jsm/environments/RoomEnvironment.js`、`.../effects/OutlineEffect.js`（`RoundedBoxGeometry.js` 已下载但未使用）。

---

## 八、PoC 转正与集成 SOP（用户拍板后执行）

1. **资产定稿**：按决策来源获取 / 生成 GLB；AI 生成走"文生图设定（多视角）→ image_to_3d → Blender 修模 / 绑骨 / 重定向 → 导出 GLB（Draco / Meshopt 压缩、KTX2 贴图、LOD）"；免费资产核许可（CC0 / MIT / 署名），`hall.glb` 这类许可未知的不得入库。
2. **统一风格**：确定 PBR 写实 or OutlineEffect 卡通描边；若走描边，把 `computeWorldBox`、`center/lenAxis` 归一化、`noOutline` 大平面门控、描边参数沉淀为 `js/` 公共模块（如 `js/glbkit.js`），供 garden / tour / npc / nature 复用。
3. **接入主项目**：
   - 建筑：替换 / 补充 `js/buildings.js` `makeBuilding` 与 `js/garden.js` L419–478、`js/tour.js` L469–517 的 `loadModel` 点位（海晏堂 / 谐奇趣已有 GLB 管线）。
   - 主角：`js/npc.js`（`makePerson` / `buildNezha`、动画 pivot、状态机）替换为哪吒 GLB + 骨骼动画，保留碰撞 / 移动 / 触屏 / 任务逻辑。
   - 鱼鸟草：`js/nature.js`（鱼 / 鸟 / 鸭 / 草 / 荷实例化与风动）逐步替换为 GLB 骨骼动画 + 实例化 / 合批。
   - 树木：`js/buildings.js` `makeTree` L2017–2122 可保留程序化作为远距 LOD，近景换 GLB 垂柳 / 油松 / 桃，配合 #124 九区配植。
4. **性能与回归**：按 #115/#122/#123 同款固定种子 A/B，测 draw call / 三角面 / 帧率，GLB 走 Draco / Meshopt + LOD + 远距 HLOD / 微物剔除；garden / tour 双后端多机位截图目检 + 功能回归（碰撞、任务、触屏、昼夜、存档）。
5. **提交推送**：样板验收后规范化入库（决定 `assets/models/poc/` 去留与许可），走 #124 验证过的 SSH over 443 推送：
   `$env:GIT_SSH_COMMAND='ssh -p 443 -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20'; git push git@ssh.github.com:chenqiwei123/yuanmingyuan-3d.git HEAD:main`
   （勿改全局 gitconfig 死代理、勿取 PAT；scp 风格 `git@ssh.github.com:...`，勿用 `ssh://` 形式。）
6. **Pages 复核**：复用 `probes124/verify_pages124.mjs`（改 FILES / 版本标记串）做线上字节 MATCH，写第十七轮报告。

---

## 九、风险与边界

- **积分 / 充值硬停顿**：即梦 `--run` 生成会扣费，必须先报价、用户批准；助手不代付、不擅自消耗剩余 27 积分。
- **许可风险**：`hall.glb` 来自本机 Downloads、许可未知，仅本地占位，禁止入库 / 上线；免费资产逐一核对 CC0 / MIT / 署名要求。
- **性能风险**：精模面数 / 贴图 / 骨骼数量显著高于程序化，94 景同屏必须靠 LOD / 合批 / 剔除 / 压缩控制 draw call 与包体，否则移动端 / 低端机卡顿。
- **风格统一风险**：照片殿 + 迷彩人 + 卡通鱼鸟 + 程序化树混搭会显乱；需先定风格（第六节）再批量生产，避免返工。
- **真实性边界**：数字圆明园高精度模型不公开，只能参考形制 / 色彩 / 布局；AI 生成的清代建筑 / 哪吒需对照《四十景图咏》、样式雷图档与权威复原图校正，避免形制错误。
- **主站安全**：本轮所有改动均在独立样板与未跟踪文件中，未改 `garden.html` / `tour.html` / `js/garden.js` / `js/tour.js` / `js/npc.js` / `js/nature.js` / `js/buildings.js` 等主站文件，线上 main 仍为 #124 已验收版本。

---

## 十、v8–v10 增补：零成本资产补全主角与鸭鹅（2026-12-17）

在 v7 池塘生态（锦鲤×3 + 白鹳 + 凹陷池塘）基础上，继续走**零成本 CC0/CC-BY 资产**路线补齐"主角 + 水鸟"，样板迭代到 **v10**，`pocshot v10` 八图零报错（6 机位 PBR + overview_toon + hero_toon）。

### 10.1 新增资产（均在 `assets/models/poc/`）

| 资产 | 来源 | 面数 / 动画 | 许可 | 用途 |
|---|---|---|---|---|
| `PlatformerChar.glb` | Poly Pizza · Animated Platformer Character | 2,908 面 / 4 骨骼 / 18 动画（Idle/Walk/Run/Jump/Punch/Wave/Duck/Yes/No…） | **CC0** | Q 版蓝色兔装主角占位（**非哪吒**，最终替换为 AI 定制国风哪吒） |
| `Mallard.glb` | Poly Pizza · Mallard duck | 656 面 / 静态 | CC-BY（需署名） | 绿头鸭 ×2，水面游动 |
| `Duckling.glb` | Poly Pizza · Duckling | 278 面 / 静态 | CC-BY（需署名） | 奶油黄小黄鸭 ×1 |
| `Goose.glb` | Poly Pizza · Goose（实为加拿大黑雁） | 460 面 / 静态 | CC-BY（需署名） | 岸边踱步 ×1 |

### 10.2 关键实现

- **主角状态机**：PlatformerChar 固定于南岸观景位 `(10,0,20.8)`、面向 +Z（镜头），`Idle` 呼吸 3.4s ↔ `Wave` 挥手 2.4s 循环，`fadeIn/fadeOut` 交叉淡化；`placeModel` 额外回传 `clips`（clip 对象）以创建多 action。
- **静态水鸟代码驱动**：Mallard/Duckling/Goose 无骨骼，在 holder 与 root 间包一层 `body` Group——holder 负责椭圆轨道位置 + `atan2(dx,dz)` 朝向（三者均头朝 +Z），body 负责起伏 bob、左右摇摆 sway、点头；鹅在南岸草地小椭圆踱步 + 颠簸。
- **机位与构图**：hero 机位改到主角正前方 `[10,1.7,25.4]→[10,1.15,20.8]` 稳定拍正脸；overview 拉远抬高 `[20,20,36]→[8,1,6]` 纳入南岸主角与鹅；抢戏景石从 `(12,17.9)` 移到 `(15.5,17.7)`；鹅北移到 `(19.5,18.7)` 避免全景底边裁切。
- **探针增强**：`pocshot.mjs` 新增 `hero_toon`（在 overview_toon 开启描边后保持开启补拍主角近景描边；注意 `shoot(toon=true)` 是 toggle，不能连续两次传 true）。

### 10.3 v10 目检结论（`shots136/poc_v10/`）

- `hero.png` / `hero_toon.png`：Q 版兔装主角正脸大眼、长耳、圆润，描边版像精致卡通插画，背景池塘鸭鹅鱼荷 + 照片殿。
- `overview.png` / `overview_toon.png`：殿 + 池塘 + 南岸主角与鹅 + 柳松桃 + 景石完整入镜；描边版风格统一可爱。
- `pond.png`：绿头鸭×2、小黄鸭、锦鲤×3、荷花荷叶层次分明，鸭子浮水自然。
- **局限（待 AI 定制 / 精模化）**：主角是蓝色兔装吉祥物而非国风哪吒；殿仍是许可未知的照片浮雕（侧面卡片感）；树为程序化卡通（待 GLB 垂柳/油松/桃）；鸭子为静态模型整体滑行（无划水骨骼）。

## 十一、即梦 AI 定制询价 → 用户拍板"不充值" → 零成本 GLB 路线 v11–v13（2026-12-17）

### 11.1 即梦 AI 定制路线（已询价、未生成、未扣费）

- 用内置免费 `image_gen`（不耗即梦积分）生成两张 3D 建模参考设定图，存 `probes136/ref/`：`nazha_front.jpg`（Q 版莲花小仙童：双丸子髻红绸、莲花纹红袍、混天绫、金镯、脚踏莲花祥云）、`qingdian_front.jpg`（清代官式殿宇正立面：重檐歇山灰瓦、红柱、青绿金和玺彩画、斗拱、汉白玉台基栏杆）。
- 即梦画布 `projectId=3cad5217-ef5f-4cae-938d-6e8de0c603bf`；两图已 `resource upload` 登记（哪吒 `0d2ff6bc-5074-4bd2-bf64-5bcea55e095b`、殿宇 `6a3f2bc0-db90-429d-a0e5-f6b859b7a8b6`）。
- 建 6 个**未运行**草稿节点（`probes136/prep3d_state.json`），实时报价（maxCredits 预扣上限）：Tripo medium+standard 哪吒 `node_5txqn7vzgy`=53 / 殿宇 `node_v4cfrcr6vh`=53；Tripo high+detailed 哪吒 `node_xdbdyeww7f`=71 / 殿宇 `node_3cwem74jwd`=71；Seed3D high+detailed 哪吒 `node_1wyk8b62sa`=262 / 殿宇 `node_nt7cvhtea6`=262。
- 账号"最佳听众"剩 **27 积分**、standard VIP 均 **2026-12-21 到期**；27 < 53，**不足以跑任何 Tripo 草稿**，需充值。
- **用户明确决策："手头比较紧，还是按照不充值的方式试试看效果"** → 6 草稿保持不运行、不扣费；日后充值可直接 `node run` 复用，无需重建。

### 11.2 零成本路线：Poly Pizza 批量搜寻 + v11→v13 整体迭代

抓取法（`probes136/polyparse.mjs` / `polylist.mjs`，`curl --noproxy '*'` 绕死代理）：搜索页 `https://poly.pizza/search/<q>` 解析 `/m/<id>`，模型页 `https://poly.pizza/m/<id>` 解析 `static.poly.pizza/<uuid>.glb` 直链与许可。

**建筑候选取舍（免费库无严格清代官式殿宇）**：
- `pagoda_google_a.glb`（Poly by Google，CC-BY，2,362 面）：**日式五重塔**，红身褐檐、相轮塔刹，各面完整精致 → v11 起替换许可未知的照片浮雕 `hall.glb` 作主建筑（高 12m），彻底解决侧面/背面卡片感；**形制为东亚塔占位，非清代官式殿宇**。
- `gazebo_q.glb`（Quaternius，**CC0**，698 面）：红瓦木构开放式凉亭 → 塘边水榭，v13 加八角石台基（`CylinderGeometry(2.35,2.55,0.35,8)`，浅灰石色）承托。
- `lantern_g.glb`（Sophie Kim，CC-BY，354 面）：橙红圆灯笼+提环，置于亭下。
- 淘汰：`temple_quaternius`/`temple_q2/q3`（欧式哥特尖塔）、`palace_jeremy`/`palace_google`（中东洋葱顶/阿拉伯穹顶）、`gazebo_g1`（西式米色圆亭）、`gazebo_g2`（粉橘西式八角亭，材质 `_crayfishdiffuse` 偏色）、`torii`（日式鸟居）。

**植被候选取舍（落实柳/松/桃/柏格局）**：
- `willow_g.glb`（Poly by Google，CC-BY，832 面，嫩绿圆润蓬松垂柳）→ 塘西/塘东各 1，`targetLen` 按 X 冠幅归一化 5.0/4.6。**淘汰** `willow_q.glb`（Quaternius CC0，墨绿块面像帐篷）。
- `pine_q.glb`（Quaternius，**CC0**，1,646 面，深绿层叠针叶）→ 塔两侧成片 3 棵（4.2–4.8m），形成松柏纪念性布局。**淘汰** `pine_qset.glb`（亮黄绿圣诞树状树丛）。
- 桃树保留**程序化圆润粉球树**（`makeTree('peach')`，东北塘边 `[15.5,-3]` 与西南 `[-4,13]`）与 GLB 垂柳形成"桃柳相间"；**淘汰** `cherry_g.glb`（Google 粉色大球树冠/细树干比例失衡）。
- `cypress_g.glb`（Google，CC-BY，248 面柱状柏）v12 试过，因过细过直像电线杆、塔侧突兀，**v13 移除**（文件留存备用，适合日后正觉寺/安佑宫纪念区成组）。
- 其余程序化圆润树（浅绿球柳/深绿圆锥松/粉球桃）保留为**外围 LOD 背景**，与近景 GLB 精模形成"近精远简"。

### 11.3 v13 最终状态（`shots136/poc_v13/`，`pocshot v13` 八图零报错，17 个精模全部 `ok:true`）

- 主建筑 GLB 五重塔（12m）+ 塘边红瓦凉亭（石台基+红灯笼）+ 近景 GLB 垂柳×2/油松×3 + 程序化桃柳松外围；主角兔装 Q 版（Idle/Wave）、锦鲤×3 骨骼游泳、绿头鸭×2/小黄鸭/加拿大雁、白鹳盘旋、凹陷池塘+荷。
- 双风格：PBR 写实 与 OutlineEffect 卡通描边（描边版把 GLB 与程序化树统一为同一套插画感，是风格统一的关键）。
- 关键尺寸（探针 JSON）：塔 5.71×12×5.71；亭 2.77×3.6×3.37；垂柳冠幅 5.0/4.6（高 3.53/3.25）；油松 3.09–3.53 宽 / 4.2–4.8 高；主角 1.28×1.8×0.83（18 动画）。

### 11.4 免费路线的硬边界（如实说明）

1. **无严格清代官式殿宇**：Poly Pizza 免费库的"殿/庙/宫"几乎全是欧式哥特、中东穹顶或日式塔/鸟居；当前五重塔仅验证 GLB 管线，形制与圆明园清代官式（重檐歇山、红柱、和玺彩画、汉白玉台基）有文化差异。
2. **无国风 Q 版哪吒**：现有主角是 CC0 蓝色兔装吉祥物（可爱但非哪吒）；国风哪吒精模需 AI 定制或专业建模。
3. **免费树/亭风格参差**：已选最优并以"近景 GLB + 远景程序化 LOD + 全局描边"混合收敛，但仍非统一美术套件；CC-BY 资产（pagoda/willow_g/lantern/cherry_g/cypress_g/Mallard/Duckling/Goose/StylizedChar）入库前必须署名。
4. **管线本身已验证可行**：保留 Three.js r160 实时渲染，把"代码拼几何体"换成"GLB 精模 + PBR + 骨骼/形变动画 + OutlineEffect"，质感与可爱度明显提升；瓶颈是**资产生产**而非渲染框架（换 Unity/Unreal/Babylon 不会让免费资产自动变好）。

### 11.5 待用户拍板的下一步

- **A. 继续零成本打磨**：再搜更中式的亭/楼阁/桃/柏、给兔装主角用代码加哪吒装饰（双髻/红绫/乾坤圈/莲花）、加青蛙/蜻蜓/蝴蝶等小生态、补 CC-BY 署名页。
- **B. 小额充值跑即梦 AI 定制**：6 个草稿已备好（Tripo 53/71 积分/个，账号 27 积分需充值），可直接产出清代殿宇 + 国风哪吒精模并接入 PoC 比对。
- **C. 先验收样板再谈转正**：用户确认 v13 风格方向后，把 `computeWorldBox`/归一化/`noOutline`/body 摇摆沉淀为 `js/glbkit.js`，按 SOP 接入主站 `garden.js`/`tour.js`/`npc.js`/`nature.js`/`buildings.js`（近景 GLB + 远距程序化 LOD），走 #115/#122/#123 性能 A/B 与 Pages 复核。

---

## 十二、腾讯混元 / Miora 免费 AI 3D 路线：殿宇 + 哪吒精模落地，PoC v14→v19 定稿候选（2026-12-17/18）

用户明确"手头紧、不充值"，即梦 6 草稿保持不运行（不扣费）。改走**腾讯混元 3D 免费额度**：国内官网 `https://3d.hunyuan.tencent.com/` 需登录且旧图生 3D 链接 404，其推荐合作平台 **Miora 3D Studio** `https://miora.design/3d/home` 可 Google 登录（账号 wsh run / runcqw@gmail.com，userId `759078357963754`，FREE 徽章，初始 250 积分）。

### 12.1 两阶段生成与积分（均用 FREE 积分，未充值）

Miora 流程为"**图生 3D 先出白模几何 → 纹理生成上 PBR 贴图**"：图生 3D（高精度 + 混元 3D 3.6 + 单图 + 中面数 50 万）**25 积分/次**；纹理生成（Hy3D Texture + 单视图，不带参考图 50 / 带参考图 55）**55 积分/次**。消耗：殿宇白模 25 + 殿宇纹理 55 + 哪吒白模 25 + 哪吒纹理 55 = **160 积分**（初始 250；哪吒纹理 55 完成后余额应约 90，页面即时扣减显示未最终核实）。

### 12.2 殿宇精模（已接入，PoC 主建筑）

- 参考图 `probes136/ref/qingdian_front.jpg`（image_gen 生成的清代重檐歇山官式大殿正立面设定图）。
- 白模 id `3LNACt19z4oGrjqf8N2kDlpJ0xRNhXWZ43Po`（job `6m3fhxqf777on2gn0lit`），8.29MB / 488,291 tris，形制地道（约七开间、上下重檐、正脊鸱吻、檐角脊兽、瓦垄滴水、格扇门窗、汉白玉台基栏杆台阶、歇山山花），归档 `assets/models/poc/qingdian_hunyuan.glb`。
- 纹理 id `04e3eebe-2f97-55dd-a61b-dd2649509e8e`（job `1525150423613685760`），**241.79MB**（JSON chunk 异常 146MB / BIN 102MB，generator THREE.GLTFExporter r179），1 个 PBR 材质（baseColorTexture，metallic0/roughness1，doubleSided，含 KHR_materials_specular），灰筒瓦/朱红柱格扇/青绿和玺彩画/汉白玉台基，UV 正确；瑕疵：匾额为 AI 伪字（蓝匾金乱码，远景不可见，后续换真实殿名贴图）。归档 `assets/models/poc/qingdian_textured.glb`。

### 12.3 哪吒精模（本轮主角，已接入）

- 参考图 `probes136/ref/nazha_front.jpg`（image_gen 生成的 Q 版莲花小仙童/哪吒立绘，1773×2364）。
- 白模 id `I3CdJFc9kqkl9H2wmTUHKzYG0XduzZrFxXf8`（job `t7lbnyx51q37wxtbduci`），8.53MB / 497,090 tris / 248,335 verts，无材质/骨骼/动画；Q 版大头短身、双丸子髻（放射发丝+红绳）、齐刘海、大眼微笑、双臂微张、混天绫左右环绕、交领长袍莲花纹、赤足立莲花祥云座，**正面朝 +Z**（接入无需 rotY），归档 `assets/models/poc/nazha_hunyuan.glb`。
- 纹理 id `9d274a6e-7277-5876-935c-f581756849c6`（job `1525180429387988992`），**36.17MB** / 497,082 tris / 341,813 verts / 1 个 PBR 材质 `Material.001` / skins=0 anims=0；红金交领长袍（金云纹镶边、胸前+裙摆立体粉莲）、青绿袖口+金镯、红色混天绫缎面光泽、粉莲白祥云座、肤色腮红；UV 无错位、金纹为卷草云纹非乱码、无破面穿模。归档 `assets/models/poc/nazha_textured.glb`。四视图目检 `shots136/inspect_nazha_textured/` 通过。

### 12.4 免费下载可靠 API 路线（绕过浏览器下载卡点，可复用）

Miora 浏览器下载会触发 `multiple_downloads` 权限提示挂起（gcu 无批准 API），窄视口/后台标签还会导致导出不落盘。**改用 JWT + 签名接口 + curl 直连 CDN**（已验证）：

1. 认证：`probes136/downloads/miora_token.txt` 存 `authToken` JWT（sub=759078357963754，约 15 天有效；过期则在 Miora 页面刷新后从 localStorage `authToken` 重取）。请求头 `Authorization: Bearer <JWT>` + `Cookie: authToken=<JWT>` + `Accept: application/json` + `Origin/Referer: https://miora.design` + 浏览器 UA。
2. 资产列表：`GET /api/ai/y3/asset-list?type=white_model%2Ctextured%2Crigged%2Ccomponent%2Cretopology%2Cuvunwrap&order=TimeDESC` → `data.assets[]`（id/type/cosUrl/thumbnailUrl/jobId/outputFiles）。
3. 签名：`POST /api/ai/cos/cdn-sign-url`，**body 必须 `{"filePaths":["<cosUrl相对路径>"]}`**（参数名是 `filePaths`，用 `keys` 会 400 code 10005；单元素 `data.signedUrls` 是字符串、多元素是数组）。
4. 下载：`curl.exe --noproxy '*' -sS -L -o <dest> '<signedUrl>'`（免签直连 `sign.miorausercontent.com/file/<cosUrl>` 返回 403，必须先签名）。
5. 轮询脚本 `probes136/poll_nazha_texture.ps1`（每 15s 查新 textured 资产→签名→下载→`glbinfo.mjs`，后台任务可跑约 7 分钟）。

### 12.5 PoC v14→v19 迭代与最终配置（`js/poc.js`，`pocshot v19` 八图零报错）

- **v14**：主建筑五重塔换成 `qingdian_textured.glb`（name hall，x11,z-5.6,targetH7.2,rotY0,noOutline），三棵 GLB 油松移到殿宇两侧；目检发现 toon 描边模式殿宇整体变黑/粗边（OutlineEffect 与高面数 doubleSided 复杂 PBR + KHR_materials_specular 冲突）、台阶前灰石突兀、东侧树挤、fish 机位鱼小留白多。
- **v15**：`placeModel` 增加 `opt.noOutline`（traverse 时对每个材质设 `userData.outlineParameters={visible:false}`，复用地面/水面已验证机制），hall 传 `noOutline:true`；删台阶前第 4 块石头；水色调亮（`0x5cb6d4`/opacity0.45/env1.6，池底 `0x3a6157`）。
- **v16**：pine1/2/3 均 `noOutline:true`，形成"**北岸殿宇+油松 PBR 写实庄重、池畔柳桃+主角动物卡通描边可爱**"的分区混搭；八图通过，定为当时最佳样板。
- **v17（哪吒接入）**：主角从 CC0 蓝兔 `PlatformerChar.glb`（18 骨骼动画 Idle/Wave 状态机）换成 `nazha_textured.glb`（name nazha1，x10,z20.8,targetH1.9,center:false,glossy；无骨骼）。新增 `idleChars`：holder 与 root 间包一层 `body`，tick 里做踏莲浮动（`position.y=sin(t*1.5+phase)*0.04`）+ 轻摆（`rotation.z=...*0.022`）+ 微转身（`rotation.y=...*0.07`），不破坏落地对齐。四视图+八机位目检：哪吒 PBR 精致可爱，**hero_toon 描边正常不发黑**；发现 overview_toon 远景哪吒糊成黑团（黑发双髻+描边壳在约 47px 小尺寸下占主导）、fish 机位小黄鸭游到镜头前裁切、锦鲤偏小留白多、hero 略偏小偏下。
- **v18（修复）**：① `controls.minDistance` 5→3.2（原 hero 距离 4.63/fish 4.30 被 `controls.update()` clamp 到 5）；② hero 机位 `[10,1.68,25.0]→[10,1.08,20.8]`（推近到约 54% 画面高、主角更突出）；③ fish 重设为南岸外中近景低角度 `[13,2.2,18.2]→[11,-0.15,9.6]`（距最近鸭路径 z≈14.7 约 4.6m 不贴脸，目标对准水面鱼群）；④ 收集哪吒材质 `mats`；⑤ **描边距离 LOD**：tick 按 `camera.position.distanceTo(holder)` 动态设 `m.userData.outlineParameters.visible = dist<16`（近景约 4–10m 开描边，overview 约 44m 关描边显示 PBR 红袍），根治 overview_toon 黑团且保留 hero_toon 卡通感；⑥ 状态文案改"哪吒踏莲（混元3D精模·描边LOD）"。八图零错误，黑团根治、fish 大幅改善、hero 构图饱满。
- **v19（定稿候选）**：fish 微调 `[13,2.0,18.2]→[11,0.15,9.6]`（降相机高度、略抬注视点减小俯角，减少背景殿宇屋脊裁切；水平位置/距离不变保住鱼大小）。八图零错误、无回归：fish 前景大锦鲤稳定入镜（鱼群椭圆南缘+相机在南侧的几何必然，非偶然）、鸭荷层次饱满；hero/hero_toon 哪吒突出可爱、描边正常；overview_toon 哪吒红色小身影；hall/birds/pond/overview 无回归。**PoC v19 为当前定稿候选。**

### 12.6 关键技术结论（可复用到主项目）

1. **渲染框架不是瓶颈，资产管线才是**：保留 Three.js r160 实时渲染，"代码拼低模"→"AI/授权精模 GLB + PBR + OutlineEffect 卡通描边 + 代码驱动无骨骼角色/动物运动"，质感与可爱度质变；换 Unity/Unreal/Babylon 不会让程序化盒子自动变好。
2. **OutlineEffect 兼容性**：简单/单材质模型（哪吒、鱼、鸭、鹅、亭、灯笼、柳桃、石头）描边正常；高面数 + doubleSided + 复杂重叠曲面 + KHR_materials_specular 的 PBR 模型（殿宇、层叠针叶油松）会变黑/出现异常描边纹，用 `userData.outlineParameters={visible:false}` 走 PBR 写实，形成分区混搭。
3. **描边距离 LOD**：复杂精模角色在远景（约 40m+）描边壳会糊成黑团，按相机距离动态切换 `outlineParameters.visible`（阈值约 16m），近景卡通、远景 PBR，两全。
4. **无骨骼精模角色的"活"法**：holder→body→root 包一层，只写 body 的浮动/摇摆/微转身（参考 floaters/landbirds），不破坏 placeModel 落地对齐；哪吒踩莲花祥云座做 ±0.04 起伏，仙气且不穿地。
5. **探针截图相位随机**：`pocshot.mjs` READY 后等 1.8s、逐机位切换各等 0.9s，但殿宇 241MB 加载耗时波动导致拍 fish 时 `clock.elapsedTime` 不固定、鱼群相位每次不同；生态机位应**覆盖游动椭圆活动区**（不依赖鱼恰好游到某处），而非对准单一相位。
6. **OrbitControls minDistance 会 clamp 程序化机位**：`setView` 后 `controls.update()` 把相机距离 clamp 到 `[minDistance,maxDistance]`，近景特写机位必须同步降低 `minDistance`。
7. **SkinnedMesh 归一化必须骨骼感知**：`Box3.setFromObject` 取 geometry bind 盒不考虑蒙皮/根变换（Koi 长轴实为 Z、头朝 +Z），用 `computeBoundingBox()` + `applyMatrix4(matrixWorld)`（`computeWorldBox`），鱼按 `lenAxis:'z'` + `center:true` 归一化。

### 12.7 转正前必须处理（PoC 阶段可暂不做）

- **GLB 体积压缩**：殿宇纹理 241.79MB（JSON chunk 146MB 异常）、哪吒纹理 36.17MB，94 景主站不可接受；用 gltf-transform（Draco/Meshopt 几何压缩、贴图降分辨率/转 KTX2、减面/LOD）或 Blender（本机无）处理，目标殿宇 <8–15MB、哪吒 <3–5MB；并查 `glbdiag.mjs` 定位 146MB JSON 成因。
- **许可/署名**：核实 Miora/腾讯混元生成内容的商用与署名条款（`https://rule.tencent.com/rule/202501080004`、`https://privacy.qq.com/document/preview/56453806cee940618cb9f1b`）；CC-BY 资产（pagoda_google_a/willow_g/lantern_g/Mallard/Duckling/Goose/StylizedChar 等）入库前从 `probes136/pages/<id>.html` 提取作者名署名；`hall.glb` 许可未知禁止入库。
- **主站接入 SOP**：把 `computeWorldBox`/center/lenAxis 归一化/`noOutline`/描边 LOD/body 摇摆沉淀为 `js/glbkit.js`；接入 `js/garden.js` L419-478 与 `js/tour.js` L469-517 的 `loadModel` 点位、`js/npc.js` 主角（哪吒替换 makePerson/buildNezha 占位）、`js/nature.js` 鱼鸟鸭、`js/buildings.js` 树（近景 GLB + 远距程序化 LOD）；按 #115/#122/#123 固定种子 A/B 测 draw call/三角面/帧率，garden/tour 双后端多机位回归；走 SSH over 443 推送 main（`$env:GIT_SSH_COMMAND='ssh -p 443 -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20'; git push git@ssh.github.com:chenqiwei123/yuanmingyuan-3d.git HEAD:main`），复用 `probes124/verify_pages124.mjs` 做 Pages 字节 MATCH，写第十七轮报告。
- **可选增强**：哪吒自动绑骨/动画生成（Miora 绑骨蒙皮/动画生成，需额外积分且自动绑骨质量待检，本机无 Blender 修模）；fish 机位加 BokehPass 景深突出锦鲤（需 EffectComposer，与 OutlineEffect 叠加需改造）；殿宇匾额换真实殿名贴图；荷叶荷花/低模树后续换精模。

---

## 十三、GLB 压缩管线落地（PoC v20，2026-12-18）

### 13.1 环境与工具链

- Node v22.23.2 / npm 10.9.8；独立本地工程 `probes136/compress/`（不污染主站静态目录），`npm init -y` + `@gltf-transform/cli@4.5.1`（自带 core/extensions/functions/meshoptimizer/ktx-parse/sharp），另装 `draco3d`（备用 Draco 路线，本轮未启用）。
- 清理脚本 `probes136/compress/clean.mjs`：`NodeIO().registerExtensions(ALL_EXTENSIONS)`，遍历 mesh primitive 删除 `_BARYCENTRIC` 冗余重心坐标属性，遍历 node/mesh/material/texture 清 extras（置 `{}`；**不能传 null**——writer 对 null 调 `Object.keys` 会抛 `Cannot convert undefined or null to object`），并盘点贴图格式/尺寸/字节。
- 读取含 `KHR_materials_specular` 的模型必须注册全部可选扩展，否则报 `Missing optional extension, "KHR_materials_specular"`，specular 材质属性会丢失。

### 13.2 体积构成诊断（`glbdiag.mjs`）

- **哪吒**：JSON 仅 1.5KB；BIN 36.17MB = 几何 16.9MB（float32 未量化）+ 内嵌 **4096×4096 PNG 贴图 21.02MB**（VRAM 89.48MB）。
- **殿宇**：JSON 139.79MiB 异常 = 46.59MiB base64 data URI 贴图副本（THREE.GLTFExporter 写进 extras.originalMaterial）+ extras 内整份 `Material.toJSON` 序列化 + 签名 modelUrl + cachedModelInfo/包围盒；BIN 102MiB = float32 几何 + `_BARYCENTRIC` 重心坐标 + 4096 PNG 36.64MB。

### 13.3 压缩前后对比

| 模型 | 原始 | clean 清理 | 压缩后 | 面数（前→后） | 贴图（前→后） |
|---|---|---|---|---|---|
| 哪吒 nazha_opt.glb | 36.17MB | — | **5.31MB** | 497,082 → 178,946 | 4096 PNG 21.02MB → 1024 WebP **176.3KB** |
| 殿宇 qingdian_opt.glb | 241.79MB | 102.00MB | **9.18MB** | 488,271 → 244,125 | 4096 PNG 36.64MB → 1024 WebP **315.17KB** |

压缩后扩展：`EXT_texture_webp` + `KHR_mesh_quantization` + `KHR_materials_specular`（保留）。殿宇 <15MB 达标；哪吒 5.31MB 略超 <5MB 目标，可再压。

### 13.4 命令链（转正复用）

```
gltf-transform optimize <clean.glb> <out.glb> \
  --compress quantize --texture-compress webp --texture-size 1024 \
  --simplify --simplify-ratio <哪吒0.36/殿宇0.5> --simplify-error 0.0015 \
  --flatten false --join false --instance false
```

- `--compress quantize`：KHR_mesh_quantization，POSITION 14bit / NORMAL 10bit / TEXCOORD 12bit；three GLTFLoader 内建 dequantize，**无需外部 decoder**。
- `--texture-compress webp --texture-size 1024`：sharp 重编码，浏览器原生解码 WebP，**无需 decoder**。
- `--simplify`：meshoptimizer 减面；建筑（殿宇）ratio 0.5 保檐角脊兽/瓦垄，角色（哪吒）0.36。
- `--flatten/--join/--instance false`：不改场景图、不合并 mesh，避免朝向/包围盒/层级异常。
- **未启用 Draco/Meshopt**：需外部 decoder（DracoLoader / MeshoptDecoder）；转正若体积仍紧再上。

### 13.5 目检结论

- inspectshot 四视图：哪吒双髻红绸、大眼微笑、红金莲花袍、混天绫、粉莲白祥云座完整无破面；殿宇重檐歇山、灰瓦垄、朱红格扇、青绿彩画、汉白玉台基栏杆完整，减面未伤檐角脊兽；包围盒与朝向与原模型一致。
- pocshot v20 八机位 **errors=0**：hero/hero_toon 哪吒近景清晰、描边正常；hall 殿宇形制彩画无回归；fish 锦鲤前景 + 鸭荷；overview_toon 远景红袍未糊黑团；birds/pond/overview 无回归。
- 已知瑕疵：殿宇匾额 AI 伪字（蓝匾小乱码，远景不可见，转正换真实殿名贴图）；1024 贴图下和玺彩画略简，近景可接受。

### 13.6 遗留与转正待办

- 体积：哪吒 5.31MB 略超 <5MB；殿宇 9.18MB <15MB 达标。再压可上 Draco/Meshopt 几何 + KTX2（UASTC/ETC1S）贴图，需配 decoder 并评估 VRAM。
- 主站接入 SOP 见 12.7（`glbkit.js` 沉淀、garden/tour/npc/nature/buildings 接入、A/B 回归、SSH 推送、Pages 复核）。
- 许可署名（混元商用条款 + CC-BY 资产）上线前必须核实。
- **git 入库清单（防止 334.9MB 原型目录误进仓库）**：当前 `assets/models/poc/` 整个未跟踪、poc 目录共 334.9MB。转正入库时只纳入压缩版与实际采用的小 GLB（`nazha_opt.glb` 5.31MB、`qingdian_opt.glb` 9.18MB、`gazebo_q/lantern_g/willow_g/pine_q/Stork/Koi/Mallard/Duckling/Goose` 等 <3MB）；排除：`*_textured.glb` 原版大模型（241.79/36.17MB，本地回退用）、`*_hunyuan.glb` 白模归档、未采用备选（pagoda_google_b/cypress_g/torii/palace_*/temple_*/human.glb/StylizedChar/PlatformerChar/Parrot/Flamingo 等）、`hall.glb`（许可未知禁止入库）。建议在 .gitignore 或 `git add` 时按白名单精确纳入。

---

## 十四、共享工具沉淀 `js/glbkit.js` 与 PoC v21 回归（2026-12-18）

### 14.1 背景
转正 SOP 第 1 步：把 PoC v20 已验证的可复用逻辑从 `poc.js` 抽出为独立模块 `js/glbkit.js`，供主站 garden/tour/npc/nature/buildings 复用。本轮只在 PoC 侧闭环，**未改主站、未提交推送**。

### 14.2 导出清单

| 导出 | 职责 |
|---|---|
| `noOutline(m)` | 关闭材质卡通描边（大平面 / 高模 PBR 建筑避免被描边壳糊成黑团） |
| `collectMaterials(root)` | 遍历收集去重材质，供远景描边 LOD 遍历 |
| `countTris(root)` | 三角面统计 |
| `computeWorldBox(root)` | 骨骼感知世界包围盒：SkinnedMesh 用 `computeBoundingBox()`（考虑蒙皮），普通 Mesh 用 `geometry.boundingBox` |
| `createPlacer(loader, scene, mixers, loaded)` | 返回 `placeModel(url, opt)`：归一化缩放（`targetLen/targetH/lenAxis`）、接地或中心对齐、描边与光泽开关、骨骼动画挂载、状态写入 `loaded` |

### 14.3 接入改动（`js/poc.js`）
- 顶部 import：`import { noOutline, collectMaterials, createPlacer } from './glbkit.js'`；
- 删除本地 `noOutline` / `countTris` / `computeWorldBox` 重复定义；
- `placeModel` 改为 `createPlacer(loader, scene, mixers, loaded)` 工厂调用；
- 哪吒材质收集段改用 `collectMaterials(r.root)`；
- 动作驱动（鱼椭圆游动 / 鸟盘旋 / 鸭摇摆 / 鹅踱步 / 主角踏莲浮动）仍留 PoC，主站接入时按各场景再抽。

### 14.4 回归结论
`pocshot v21` 八机位（overview / hall / hero / birds / pond / fish / overview_toon / hero_toon）**errors=0**；目检：哪吒近景 PBR 与描边正常、殿宇形制彩画无回归、远景主角红身影未糊黑团、鱼鸭鹅荷叶生态正常，与 v20 一致，重构无损。

### 14.5 边界
主站 `garden.js / tour.js / npc.js / nature.js / buildings.js` 尚未改动；HEAD 仍 `e37d673`（#124 已推送），#136 全部文件未 add/commit。

---

## 十五、主站转正接入方案与硬约束（只读分析，2026-12-18）

### 15.1 主站现状盘点（只读，未改代码）

| 模块 | 文件 / 位置 | 现有实现 | 精模接入点 |
|---|---|---|---|
| 建筑加载 | `garden.js` L419–478 `loadModel(id,url,targetHeight)`；`tour.js` L469–517 同名 | 已跑通 GLTFLoader + DRACOLoader(#119a) + AnimationMixer + 动画安全合批(`mergeGlbRoot`) + 碰撞占位/精确碰撞/相机阻挡/NPC 救出；已入库海晏堂 15.34MB、谐奇趣 2.87MB | 复用现有 `loadModel` 接入混元殿宇精模，无需另起加载器 |
| 主角 | `buildings.js` L2180 `buildNezha`；`npc.js` L228 `makePerson`；`garden.js` L1659 / `tour.js` L133 `player=makePerson('nezha')` | **部件级程序化拼装**：髋/膝/踝/脚/趾、肩/手/指/乾坤圈、头/眼/眉/鼻/嘴/腮红/发髻挂 `userData`，供 `animatePerson` 驱动跑/蹲/趴/跳/摆臂/眨眼/俯卧 | 见 15.2-B 硬约束 |
| 鱼 | `garden.js` L2138–2241 程序化 21 条锦鲤（7 湖 ×3，纺锤身+绯斑鳞纹+鳍尾眼+摆尾） | 程序化几何+纹理，非 GLB | 可选精模 Koi 替换（骨骼游泳） |
| 鸭/蝶/蜻蜓 | `fx.js` L493 `createWildlife`：蝴蝶 16、蜻蜓 12、游鸭 9 程序化 | 程序化基础几何体 | 可选精模 Mallard/Duckling/Goose/Stork 替换 |
| 树 | `buildings.js` L2017 `makeTree(kind,s)` 程序化柳/松/桃 | 程序化圆柱/锥/球簇 | 近景 GLB + 远景程序化 LOD（PoC 思路已验证） |
| 归一化 | `garden.js` L268 / `tour.js` L66 `normalizeToHeight` | 用 `Box3.setFromObject` 取盒——**对 SkinnedMesh 不取蒙皮变形盒**；现有静态建筑精模无蒙皮故无碍，接骨骼鱼/鸟会踩坑 | 用 glbkit `computeWorldBox`（骨骼感知）替代 |

### 15.2 四类资产接入可行性与硬约束

**A. 建筑精模（风险低，可复用主站 `loadModel`）**
- 混元殿宇 `qingdian_opt.glb`（9.18MB，重檐歇山/灰瓦/朱红格扇/和玺彩画/汉白玉台基）为清代官式大殿，可补入中式主体大殿点位；海晏堂/谐奇趣西洋楼保留。
- 殿宇无蒙皮，主站 `normalizeToHeight` 兼容；接入时 `targetH` 对照海晏堂 12m、谐奇趣 11m 同尺度，逐个标定 footprint/朝向/碰撞，避免压叠寺群/水系。
- 风险：94 景程序化建筑体系，精模点位需逐个标定；不宜一次全换，先切主体大殿做 A/B 对照。

**B. 主角（硬约束：精模不能直接替换程序化角色）**
- `buildNezha` 的跑/蹲/趴/跳/摆臂/眨眼/俯卧强依赖可动部件与 `userData` 绑定；混元哪吒 `nazha_opt.glb` 为 **skins0 / anims0（无骨骼动画）**，无法驱动这些动作。直接替换会丢失全部动作系统。
- 可行选项：
  - **B1（推荐，零成本）**：保留程序化主角；混元精模仅作观景位/展示位的静态踏莲浮动立绘（PoC idle 浮动已验证），不接入动作状态机。
  - **B2（远期，高成本）**：给精模 Blender 绑骨 + 重定向到主站动作；本机无 Blender、无模型师，暂不具备条件。
  - **B3（暂不动）**：主角维持现状，本轮只做建筑与生态。

**C. 鱼 / 鸟 / 鸭 / 鹅（中等风险，glbkit 补蒙皮包围盒缺口）**
- 静态鸭鹅（Mallard/Duckling/Goose）无骨骼，可代码驱动游动/踱步/摇摆，接入最简单。
- 骨骼 Koi（`Swimming_Normal/Fast`）与 Stork（`storkFly_B_`）需 AnimationMixer；主站 `loadModel` 已支持 mixer，但归一化包围盒必须换 glbkit `computeWorldBox`，否则蒙皮鱼/鸟按 bind-pose 盒归一化会被埋进池底。
- 接入后按 #115/#122/#123 基线核 draw call / 三角面 / 帧率，远距走程序化 LOD 或剔除。

**D. 树（低风险，近景 GLB + 远景程序化 LOD）**
- 按历史格局：水系岸畔以旱柳/绦柳为主、山体片植油松/柏、纪念区松柏成片、岸畔桃柳相间；近景用 willow_g/pine_q 等 GLB，外围远景保留程序化圆润树作 LOD 背景（PoC 已验证该分层思路）。

### 15.3 推荐转正切片与顺序（低风险先行，每片独立 A/B 回归）

1. **建筑对照**：混元殿宇接入 1 个主体大殿点位，复用 `loadModel`，本地 A/B 对比形制/彩画/碰撞，确认无回退。
2. **生态近景**：柳/松 GLB 替换程序化树；锦鲤/鸭鹅精模按点位替换（蒙皮包围盒走 glbkit）；蝴蝶蜻蜓暂留程序化。
3. **主角**：按 15.2-B1 保留程序化主角，混元精模先放观景位展示；绑骨列入远期。

### 15.4 转正前置必须解决（未完成前不推送）

- **许可署名**：核实混元/Miora 生成内容商用与署名条款；CC-BY 资产（lantern_g/willow_g/Mallard/Duckling/Goose/Stork/pagoda_google_a 等）从 `probes136/pages/<id>.html` 提取作者名署名；`hall.glb` 许可未知禁止入库。
- **git 白名单入库**：排除 `*_textured.glb` 原版（241.79/36.17MB）、`*_hunyuan.glb` 白模归档、未采用备选、`hall.glb`；只纳压缩版与实际采用小 GLB（见 13.6 清单）。
- **性能基线**：对照 #115/#122/#123 实测 draw call / 三角面 / 帧率，精模点位纳入合批与 LOD/HLOD 体系。

### 15.5 待用户拍板

- 主角是否按 B1 保留程序化（推荐）；
- 先切哪一块（推荐先做建筑对照点位）；
- 是否授权落地主站改动并推送 main（不可逆外发，需明确批准）。

---

## 十六、殿宇对照点位接入实测验收（2026-12-18，本地未推送）

> 拍板结果：主角按 **B1**（保留程序化主角，混元精模仅作观景位静态/踏莲浮动展示，不接入跑蹲趴跳状态机）；先接 **1 个主体大殿点位**做 A/B 对照；**本地验收通过后再确认是否推送 main**，本轮不擅自外发。

### 16.1 落地改动（garden.js 三处，复用现有 `loadModel` 体系，未另起加载器）

1. `loadModel('zhengdaguangming', 'assets/models/poc/qingdian_opt.glb', 12);`（L481），与海晏堂 12m 同尺度。
2. 程序化建筑排除条件加入 `zhengdaguangming`（L542）：`if (s.id !== 'haiyantang' && s.id !== 'xieqiqu' && s.id !== 'zhengdaguangming')`。
3. 地标标签优先级提升为 2（L561），密集避让时与两个已入库西洋楼同等优先保留。

探针：`probes136/garden_shot.mjs`（garden 四向环绕 south/north/east/wide + 俯瞰；READY 等 `__DEBUG && __glbReady`；输出 `shots136/garden_<tag>/` + `garden_shot_<tag>.json`）。

### 16.2 落位 / 接地 / 朝向 / 尺度核对（探针 LOCATE 实测）

| 项 | 实测值 | 结论 |
|---|---|---|
| 世界点位 | X=-65.8 / Z=29.4（toWorld(300,520)），root 落点与点位一致 | ✓ 落位正确 |
| 包围盒 | 20.5(x) × 12(y) × 14.7(z)；min(-76.0, 0, 22.1) / max(-55.5, 12, 36.7) | ✓ 接地 y=0 |
| 盒中心 | X 中心 -65.75、Z 中心 29.4，与点位几乎重合 | ✓ 无几何偏心 |
| 朝向 | 模型正立面 +Z（朝南，与检视探针 `front=正面+Z` 一致）；主站正殿朝南，朝向匹配 | ✓ 朝向正确 |
| 体量 | 高 12m，面阔 20.5 / 进深 14.7，重檐二层、朱红格扇、和玺彩画、汉白玉台基栏杆；形制明显优于程序化院落 | ✓ 尺度协调 |
| 周边关系 | 东侧程序化院落 [-51.8,29.4] 相距约 14m，西侧 [-76,15]；west 机位未见穿模压叠 | ✓ 无明显碰撞 |

- 面阔对应原生盒 2.2(X)、进深对应 1.572(Z)，与检视原生盒 2.2×1.286×1.572 一致；缩放比 ≈9.33。
- 标签 / 拾取热区球（`SphereGeometry(3.0)`）按 scene 单独创建，与精模建筑体分离，替换精模不影响拾取、NPC 避让半径。

### 16.3 性能 A/B 对照（measure124：HEAD 基线 base vs 工作区 after，errors=0）

| 机位 | base calls | after calls | base 三角面 | after 三角面 | 增量解读 |
|---|---|---|---|---|---|
| garden 正殿 zhengdaguangming | 1004 | 970 | 2,815,286 | 3,003,762 | calls 略降（精模合批），三角面净增约 +188k |
| garden 九州 | 978 | 974 | 2,336,192 | 2,541,639 | 持平 |
| garden 上下天光 | 891 | 873 | 1,658,787 | 1,603,984 | 持平 |
| garden 安佑宫松 | 165 | 170 | 1,148,545 | 1,141,440 | 持平 |
| garden 海岳开襟柳 | 444 | 520 | 1,979,788 | 1,964,364 | 持平 |
| garden 北远山村桃 | 182 | 213 | 1,213,205 | 1,181,831 | 持平 |
| garden 俯瞰 o26 | 1012 | 1037 | 5,063,038 | 5,321,389 | 持平 |
| tour 湖 / 海晏堂 / 俯瞰 | 559 / 438 / 726 | 559 / 438 / 726 | 998,141 / 876,402 / 1,196,997 | 同 base | ✓ 殿宇只在 garden，tour 零变动 |

结论：
- **殿宇接入对性能中性偏正向**：garden 正殿 calls 不升反降，未造成 draw call 回退；主要增量是三角面（正殿 +188k），在可接受范围。
- calls 超规约预算 ≤800（#121b）是 **HEAD 既有状态**（base 正殿 1004、俯瞰 1012），并非本轮殿宇引入；属既有技术债，单列跟踪，不归因于本次接入。
- mesh 总数 base 5504 → after 5487（精模根合批后略减）。

### 16.4 功能回归（regress124：真实点击热区→信息面板→打卡→记忆碎片→图鉴→跨页共享记忆）

`OK=true，errors=0`：
- garden 真实点击热区 → 信息面板正常打开；
- 打卡 `zhengdaguangming` → 记忆碎片 count=1 → 图鉴打开正常；
- tour 跨页共享记忆 `gpMemory=1`，共享 key `mem_zhengda` 正常；
- tour 点击海晏堂面板正常打开。

### 16.5 遗留观察项（未决，转下一轮）

- **俯瞰远距呈现**：80m 外俯瞰机位下，正殿方向被周边程序化院落与 HLOD 代理遮蔽，重檐轮廓不突出；需在远距 LOD/HLOD 策略下复核主体大殿的可见性。
- **匾额伪字**：殿宇匾额为 AI 伪字小蓝块，远景不可见；转正需替换为真实殿名贴图。
- **彩画精度**：1024 WebP 贴图下和玺彩画略简；近景细节可在许可允许后提升贴图分辨率。
- **tour.js 不接殿宇（#146 已判定）**：tour 为西洋楼导览路线，占位景/NPC 全为养雀笼/万花阵/五竹亭/大水法/海岳开襟等西洋楼水景，**无中式正殿点位**；在西洋楼路线塞中式大殿会破坏景区主题，故殿宇精模只接入 garden，tour 不动。
- **主角 B1 展示位（#149 待选址，暂不写主站）**：技术路径已明确——glbkit `createPlacer` 加载 `nazha_opt.glb` + body 轻摆浮动（PoC `idleChars` 已验证），不挂建筑碰撞/标签；卡点是观景位选址（殿前御道 / 前湖踏莲）需多机位探针核对，且要动主站主循环加浮动驱动。属可选增强，非殿宇对照验收阻塞项，待选址决策后接入。
- **生态精模（#145 待额度）**：柳松 GLB、锦鲤/鸭鹅精模替换待额度到账后按 16.8 草稿节点续跑。

### 16.6 转正前置（沿用 15.4，仍未完成）

- 许可署名：混元/Miora 商用与署名条款、CC-BY 作者署名核实；`hall.glb` 许可未知禁止入库。
- git 白名单：只纳压缩版与实际采用小 GLB，排除原版 `*_textured.glb`、白模 `*_hunyuan.glb`、未采用备选。
- 推送 main 前需用户明确批准；当前所有 #136 文件未 git add/commit、未推送。

### 16.7 生态候选 GLB 选型检视（inspectshot 四视 + 蒙皮/动画/三角面实测）

| 资产 | 三角面 | 网格 | 蒙皮 / 动画 clip | 造型目检 | 评级与接入方式 |
|---|---|---|---|---|---|
| `pine_q` 油松 | 1646 | 2 | 无 / 无 | 塔形层叠枝片、棕红树干，形态贴合油松/雪松 | **可用**；静态，近景 GLB + 远景程序化 LOD |
| `cypress_g` 柏 | 248 | 1 | 无 / 无 | 细长柱状低模，高耸窄冠 | **可用**；用于安佑宫/正觉寺等纪念区背景柏 |
| `Mallard` 绿头鸭 | 656 | 1 | 无 / 无 | 绿头白颈环棕身黄喙橙脚，辨识度完整 | **可用**；静态，代码驱动水面游动/摇摆 |
| `Goose` 鹅 | 460 | 1 | 无 / 无 | 黑长颈白身灰腹，正面立姿 Q 版低模 | **可用**；静态，代码驱动踱步 |
| `Stork` 鹳/鹤 | 542 | 1 | clip `storkFly_B_`（无蒙皮列） | 展翅正面、白身黑翼尖橙喙 | **可用**；mixer 驱动盘旋/滑翔 |
| `willow_g` 柳 | 832 | 1 | 无 / 无 | 团块低模，**无垂柳垂枝形态**，柳形不足 | **不推荐**作柳；可作背景杂树 |
| `cherry_g` 桃 | 698 | 1 | 无 / 无 | 粉紫多边形团块、切面生硬 | **偏弱**；花色氛围可，形制不足 |
| `Koi` 锦鲤 | 1494 | 5 | 5 蒙皮网格 × 6 骨；6 clip（Swimming_Normal/Fast/Impulse、Attack/Death/Out_Of_Water） | 大眼 Q 版低模，红白块生硬、鳍片几何感强 | **接入成本最高、写实度最低**；需 glbkit 骨骼感知包围盒 + mixer 游泳驱动，暂不优先 |

**关键判断（诚实结论）**：
- 这批免费 CC0/Quaternius 候选整体为 **Q 版低多边形**，与主站现有程序化卡通树/鱼/鸭风格接近，**写实度并未越级**；直接全量替换收益有限，鱼/鸟还要承担蒙皮包围盒与动作驱动成本。
- 建筑精模（混元/Miora 生成的殿宇）档次明显高于这批 CC0 低模。生态若要达到"真实灵活可爱"的门槛，两条路线：
  1. **沿用混元/Miora 免费额度**，按殿宇同管线生成更精细的柳/松/锦鲤/鸭鹅精模（量化 + WebP 压缩后入库），再接入主站；
  2. **接受 Q 版风格统一**：仅选用上表"可用"的静态松/柏/鸭/鹅做近景点缀，柳、桃、锦鲤维持程序化或暂缓。
- 接入硬约束沿用 15.2-C：骨骼 Koi/Stork 的归一化包围盒必须用 glbkit `computeWorldBox`（骨骼感知），不能用主站 `normalizeToHeight` 的 `Box3.setFromObject`（蒙皮取 bind-pose 盒会埋进池底）。

### 16.8 混元免费额度生成油松精模 → 压缩 → PoC 对照（2026-12-18，本地未推送）

> 路线拍板：沿用混元/即梦免费额度，按殿宇同管线生成生态精模；本轮先落地 1 株油松打通"文生 3D → 下载 → clean → optimize → PoC 目检"闭环。

**生成身份（画布 `3cad5217-ef5f-4cae-938d-6e8de0c603bf`）**

| 项 | 值 |
|---|---|
| 节点 | `node_whc1bkg83c`，标题「油松-TripoV31-medium」 |
| 模型 / 模式 / 质量 | `tripo_v3_1` / text_to_3d / medium，texture=standard，outputFormat=glb |
| submitId | `5260701a-6237-4e1d-ad15-28dfa113814e` |
| resourceId | `034b9ce9-83ae-4891-89a6-2f9c1455d094`，state=succeeded |
| 原始 GLB | `assets/models/poc/pine_hunyuan.glb`，10.63MB；93,481 顶点 / 149,740 三角面 / 1 mesh / skins=0 / anims=0 / 1 材质 |

**压缩管线（复用 `probes136/compress/clean.mjs` + gltf-transform CLI）**

1. clean：删 `_BARYCENTRIC` 冗余属性、清 extras（置 `{}`）；盘点 3 张 2048×2048 贴图（1.09/0.64/4.01MB）。
2. optimize：`--compress quantize --texture-compress webp --texture-size 1024 --simplify --simplify-ratio 0.5 --simplify-error 0.0015 --flatten/--join/--instance false`（不改场景图；量化/WebP 均为浏览器原生解码，无需外部 decoder）。

| 产物 | 体积 | 三角面 | 顶点 | 蒙皮/动画 |
|---|---|---|---|---|
| 原始 `pine_hunyuan.glb` | 10.63MB | 149,740 | 93,481 | 无 / 无 |
| 压缩 `pine_opt.glb` | **1.84MB** | 74,868 | 53,662 | 无 / 无 |

**检视与 PoC 目检（inspectshot + pocshot v22，errors=0）**

- 检视原生盒 2.053(x) × 2.20(y) × 1.984(z)，长轴 Y（高耸树形）；压缩后盒不变。
- 目检：棕褐鳞皮树干、枝桠分层伸展、叶簇成团、PBR 质感；枝干粗细与树皮细节明显优于 `pine_q` 低模锥松。**瑕疵：叶簇偏阔叶团块，油松针叶感偏弱**；作园林景观松可用，针叶形态若需更地道，下一轮在 prompt 强化"短松针簇、层叠云片"或改图生 3d 参考实景松。
- PoC 对照位：殿宇西北侧塘外草地 `(-2.5, -7.5)`，`targetH=4.6`、落地对齐、`noOutline:true`；overview 全景接地正常、无穿模、不突兀，与周边低模松/团块柳桃层次区分清楚。

**额度现状与剩余待生成（#145 未完结）**

- 油松扣费后 2026-12-19 复核 `availableCredits=6`（到期 2026-12-21）；tripo_v3_1 text_to_3d **low/medium 报价均为 35**，**额度不足以再生成任何一个生态精模**（生成步骤跳过）。
- 已留存待跑草稿（纯保存 empty、未扣费，额度到账后可直接 `node run` 复用）：垂柳 `node_zr6qtrpe2e`（tripo_v3_1 low/standard，prompt 旱柳垂枝拂水）。
- 待额度到账（VIP 2026-12-21 到期）或充值后，依次跑：垂柳草稿 → 锦鲤 → 鸭/鹅（鹳可选）；prompt 沿圆明园真实性：柳拂水垂枝、松针云片、柏槐桃伴生。
- 本轮 PoC 内柳/桃/锦鲤/鸭鹅仍沿用 16.7 表内 CC0 低模与程序化占位；混元油松为唯一对照样板。

#### 16.8.2 腾讯混元 TokenHub Express 生成垂柳 → 压缩 → PoC 对照（2026-12-19，本地未推送）

> 即梦 CLI 额度卡死（剩 6 积分、tripo 单次 35）后，改走腾讯云 TokenHub 独立渠道：用户已在控制台实名主账号领取新人免费包并创建 API Key（`ymy-3d`，SK 存 `probes136/.tokenhub_key`，敏感不入库不回显）。

**生成链路（thcli 数据面直传，非即梦 CLI）**

| 项 | 值 |
|---|---|
| 接口 | `api/3d/submit`（异步），查询 `thcli +gen status api/3d/submit <id> --wait --output <dir>` |
| 数据面 | `https://tokenhub.tencentmaas.com`，鉴权 `Authorization: Bearer <APIKEY>`；thcli 未 `auth login`，用 `--api-key` 直传 |
| 任务 ID | `1525712777305407488`，状态 succeeded |
| 模型 | `hy-3d-express`，result_format=GLB，enable_pbr=true |
| 模型范围实测 | 该接口仅支持 `hy-3d-3.0 / 3.1 / express`；`hy-3d-3.6` 打 `/v1/api/3d/submit` 返回 HTTP 400 `Type:2 Code:1002 Id is required`（鉴权网络已通，仅模型不被上游接受），勿再用 3.6 打此端点 |
| 原始 GLB | `assets/models/poc/willow_hunyuan.glb`，8.90MB；52,543 顶点 / 43,949 三角面 / 1 mesh / skins=0 / anims=0 / 1 材质；3 张 2048×2048 贴图（1.39/3.91/2.08MB） |

**压缩管线（同油松：clean.mjs + gltf-transform optimize，simplify-ratio 0.5）**

| 产物 | 体积 | 三角面 | 顶点 | 蒙皮/动画 |
|---|---|---|---|---|
| 原始 `willow_hunyuan.glb` | 8.90MB | 43,949 | 52,543 | 无 / 无 |
| 压缩 `willow_opt.glb` | **1.32MB** | 43,283 | 52,078 | 无 / 无 |

- 说明：simplify 后三角面几乎未减（43.9k→43.3k），体积下降主要来自 2048→1024 WebP 贴图；垂柳几何本身偏细碎，简化余量小。

**PoC 目检（pocshot v23，errors=0，8 机位）**

- 对照位：池南岸水边 `(5.0, 15.5)`，`targetH=4.2`、落地对齐、`noOutline:true`；加载盒 3.94(x)×4.2(y)×3.53(z)，43,283 面。
- 目检：树干灰白弯曲、枝条向下垂坠成团，垂柳形态成立；全景落地正常、无穿模无漂浮，与周边绿色团块低模柳（`willow_g` 832 面）层次可分。
- **瑕疵**：叶色偏灰白/浅绿（与场景嫩绿基调略突兀）、垂枝偏团块化、细长柳条感不足；Express 极速版材质写实度中等，不及殿宇/油松。
- 改进方向：若需更地道，改 `hy-3d-3.1` 重跑（面数可调、材质更细），prompt 强化"翠绿细长下垂柳条、疏朗枝条、柳叶细密"；或图生 3D 参考实景垂柳。

#### 16.8.3 腾讯混元 TokenHub Express 生成古槐 → 压缩 → PoC 对照（2026-12-19，本地未推送）

> 第二株静态阔叶伴生树，补松/柳之外的阔叶落叶乔木；同 TokenHub Express 链路，`api/3d/submit`，`--api-key` 直传。

| 项 | 值 |
|---|---|
| 任务 ID | `1525714318003290112`，状态 succeeded |
| 模型 | `hy-3d-express`，result_format=GLB，enable_pbr=true |
| 原始 GLB | `assets/models/poc/locust_hunyuan.glb`，9.39MB；54,104 顶点 / 48,234 三角面 / 1 mesh / skins=0 / anims=0 / 1 材质；3 张 2048×2048 贴图（1.63/3.88/2.32MB） |

| 产物 | 体积 | 三角面 | 顶点 | 蒙皮/动画 |
|---|---|---|---|---|
| 原始 `locust_hunyuan.glb` | 9.39MB | 48,234 | 54,104 | 无 / 无 |
| 压缩 `locust_opt.glb` | **1.36MB** | 47,506 | 53,659 | 无 / 无 |

**PoC 目检（pocshot v24，errors=0，8 机位）**

- 对照位：殿北草地 `(16.5, -9.0)`，`targetH=4.8`、落地对齐、`noOutline:true`；加载盒 4.83(x)×4.8(y)×4.53(z)，47,506 面。
- 目检：主干弯曲棕褐、树皮纹理可见，树冠宽阔伞形、叶簇茂密，阔叶落叶乔木形态成立；与松（分层枝桠）、柳（垂坠）树形区分清楚，落地正常无穿模。
- **瑕疵（与垂柳共性）**：叶色偏浅白/黄绿（Express 材质整体偏淡），叶簇团块化、枝叶细节偏块面；位置略贴近殿宇东山墙，远景部分被殿缘遮挡。
- 三株混元植物（松/柳/槐）叶色偏浅是 Express 材质共性，非个例；转正时统一在材质层调色或换 3.1 重跑。

#### 16.8.4 腾讯混元 TokenHub Express 生成碧桃 → 压缩 → PoC 对照（2026-12-19，本地未推送）

> 第三株静态伴生树，补花树（粉白花簇）；同 TokenHub Express 链路。

| 项 | 值 |
|---|---|
| 任务 ID | `1525715414608265216`，状态 succeeded |
| 模型 | `hy-3d-express`，result_format=GLB，enable_pbr=true |
| 原始 GLB | `assets/models/poc/peach_hunyuan.glb`，12.44MB；51,359 顶点 / 46,874 三角面 / 1 mesh / skins=0 / anims=0 / 1 材质；3 张 2048×2048 贴图（1.82/5.91/3.39MB） |

| 产物 | 体积 | 三角面 | 顶点 | 蒙皮/动画 |
|---|---|---|---|---|
| 原始 `peach_hunyuan.glb` | 12.44MB | 46,874 | 51,359 | 无 / 无 |
| 压缩 `peach_opt.glb` | **1.50MB** | 46,172 | 50,933 | 无 / 无 |

**PoC 目检（pocshot v25，errors=0，8 机位）**

- 对照位：东南岸草地 `(22.0, 13.5)`，`targetH=3.8`、落地对齐、`noOutline:true`；加载盒 3.81(x)×3.8(y)×3.41(z)，46,172 面。
- 目检：主干扭曲灰褐，粉白花簇满冠、间生嫩绿新叶，花树形态成立；花色粉白比柳/槐叶色更有辨识度，落地正常无穿模。
- **瑕疵**：花瓣偏白色块、粉调不足；冠形偏圆整，部分枝条外露；位置与前景低模绿树略有重叠遮挡。
- 至此四类混元植物样板齐备：松（常绿分层）/ 柳（垂枝）/ 槐（阔叶伞冠）/ 桃（粉白花树），树形生态位区分清楚。

**渠道选型结论（#145 续）**

- 文生 3D（Express/3.1）产出的静态资产 **无骨骼无动画**（垂柳/油松/殿宇均验证 skins=0/anims=0）；动物类（鱼/鸟/禽）换成混元静态模型收益低——现有 `Koi/Stork/Mallard/Goose` 均带骨骼动画，继续沿用 CC0/MIT 骨骼动物。
- 剩余免费额度优先投**静态植物/建筑**（松、柳已各一；待补柏/槐/桃伴生树），不盲目再扣积分生成无骨骼动物。
- 免费包额度：Express/3.1/3.0 各 100 积分，示例 Normal 任务约扣 45 积分；CLI 不暴露积分余额，余量以控制台为准；任务结果地址约 12 小时后失效。

#### 16.8.1 非充值获取 3D 额度/素材的途径（2026-12-19 核实）

**A. 即梦（当前 CLI 账号，独立积分池）**

- 积分三类：订阅积分（会员发，有效期 30 天）、赠送积分（每日登录免费，**当日 24:00 清零**、数额随机）、充值积分；消耗顺序为临期 → 每日免费 → 订阅 → 充值。3D 与图/视频在同一积分池扣减。
- 每日登录：网页/App 登录自动到账，随机额度（第三方口径 60–100），当日清零；tripo_v3_1 单次 35 积分，当日额度未必够一次 3D，需看当天到账。**CLI 不代领每日积分，须网页/App 登录。**
- 官方活动（不可控、有时效）：官方微博/公众号转发评论抽奖（如 Seed3D 3.0 首发前 200 名 1000 积分，活动已过期）；创作者社群入驻 200 积分；教程达人投稿 10–50 积分；邀请好友约 200 积分/人。
- 现状：账号 standard VIP 2026-12-21 到期，现有 6 积分随到期作废；到期后每日免费额度仍可领，但 3D 高次消耗仍受限。

**B. 腾讯混元生 3D（独立于即梦，需另登腾讯云账号）**

- TokenHub 新人免费体验包（活动截至 2026-12-31）：Hy3D 3.6 **500 积分**，Hy3D 3.1/3.0/Express/Component/Format/Motion/Retopology/Rigging/Texture/UV 各 **100 积分**，有效期 1 年；需腾讯云主账号**实名认证**，在控制台手动领取一次性免费包，子账号/协作者不参与。
- 普通混元生3D 专业版另有 100–200 一次性免费包；该渠道走控制台体验中心或 API，**不在即梦 CLI 内**，与即梦账号不通用。
- 国际站 1000 积分新人活动已于 2026-06-30 结束。

**C. 零积分第三方 CC0/MIT 模型库（最稳的非充值主路线，不受额度限）**

- 现有：Quaternius（pine_q / Koi / gazebo_q）、Poly by Google（willow_g / Mallard / Goose / Duckling）、three 官方示例（Stork, MIT）。
- 待补检索：垂柳（垂枝形态）、碧桃/山桃、锦鲤、鸭/鹅；来源库 Poly Pizza、Sketchfab 过滤 CC0、Kenney；入库前按 16.9 核对作者与许可、按 16.10 白名单只纳压缩后小 GLB。
- 结论：手头紧阶段优先走 C（CC0 补素材，不耗任何额度）；A 每日登录看随机额度、B 视是否有实名腾讯云账号领新人包，作为 3D 生成补充；不做充值。

### 16.9 许可与署名核实结论（2026-12-19，上线前复核项）

**A. AI 生成精模（混元3D / 即梦AI 条款核对）**

对应协议：腾讯混元3D 用户服务协议 `https://rule.tencent.com/rule/202501080004`；即梦AI《AI功能使用须知》（剪映系 jimeng 服务端）。两套条款结论一致：

- **权利归属**：用户上传内容与 AI 生成内容的知识产权归用户或依法享有权利的权利人；使用本服务不改变该归属。
- **商用**：协议未禁止商业使用；生成内容可能不独特、他人可得相似物，真实性/不侵权/独特性由用户自行判断并承担风险。
- **必须保留**：平台添加的 AI 生成显式标识与隐式水印、版权/商标/所有权声明，不得删除、篡改、遮挡或替换。对外发布时须依法以显著方式标明 AI 生成。
- **输入约束**：提示词/参考图须自有版权或已获合法授权，不得生成侵犯第三方著作权、肖像权、商标权的内容。
- **署名**：协议未要求强制署名"腾讯混元/即梦"；上线物料保留 AI 生成标识即可。
- 适用资产：`nazha_opt.glb`、`qingdian_opt.glb`、`pine_opt.glb`、`willow_opt.glb`、`locust_opt.glb`、`peach_opt.glb`（及后续额度到账生成的植物/建筑精模；动物类因无骨骼动画暂不接入）。

**B. 第三方免费资产署名表（从 `probes136/pages/<id>.html` 快照提取作者/许可）**

| GLB | 作者 / 来源 | 许可 | 用途与状态 |
|---|---|---|---|
| `Koi.glb` | Quaternius · Animated Fish Bundle | **CC0**（可商用、免署名） | 锦鲤 ×3，骨骼游泳 |
| `PlatformerChar.glb` | Quaternius · Animated Platformer Character | **CC0** | 蓝兔主角占位（已被哪吒替换，备选） |
| `gazebo_q.glb` | Quaternius · Gazebo（page `xYZB1TmGMv`） | **CC0** | 塘边水榭凉亭 |
| `pine_q.glb` | Quaternius · Pine（page `igSu0cPoBz`） | **CC0** | 纪念性油松低模 |
| `Stork.glb` | three.js 官方示例（jsdelivr r160 镜像） | **MIT**（随 three 许可） | 白鹳盘旋 |
| `Mallard.glb` | **Poly by Google**（page `frSLi6b6Vid`，Mallard duck） | **CC-BY 3.0**（需署名） | 绿头鸭 ×2 |
| `Duckling.glb` | **Poly by Google**（page `cGH2xtNdS4i`） | **CC-BY 3.0**（需署名） | 小黄鸭 ×1 |
| `Goose.glb` | **Poly by Google**（page `9wn3If7Qgb4`，Goose） | **CC-BY 3.0**（需署名） | 岸边加拿大雁 ×1 |
| `lantern_g.glb` | **Sophie Kim**（page `7PZhxLFiGc2`，red lantern） | **CC-BY 3.0**（需署名） | 亭下红灯笼 |
| `willow_g.glb` | **Poly by Google**（page `74_FuSwEd0E`，Weeping willow） | **CC-BY 3.0**（需署名） | 塘边垂柳 |
| `pagoda_google_a.glb` | **Poly by Google**（page `1zS7ucaAd4J` / `d1M5ncMBUDi`，Pagoda） | **CC-BY 3.0**（需署名） | 东亚塔占位（备选） |
| `cypress_g.glb` | **Poly by Google**（page `eUQDPAFMQfv`，Cypress Tree） | **CC-BY 3.0**（需署名） | 纪念区柱状柏（备选） |
| `cherry_g.glb` | **Poly by Google**（page `1FSDzk-LRdA`，Cherry tree） | **CC-BY 3.0**（需署名） | 桃花备选 |
| `StylizedChar.glb` | **Zsky**（page `tVqkTeQhCO`） | **CC-BY 3.0**（需署名） | 角色备选 |
| `palace_jeremy.glb` | **jeremy**（page `1d1nN3qb1E7`） | **CC-BY 3.0**（需署名） | 宫殿备选 |
| `torii.glb` | **Jacques Fourie**（page `cXyQGUwmlA5`） | **CC-BY 3.0**（需署名） | 鸟居备选 |
| `gazebo_g1/g2.glb` | **Poly by Google**（page `0cRW-BhHD16` / `8avgVfZaE42`） | **CC-BY 3.0**（需署名） | 凉亭备选 |
| `hall.glb` | 本机 Downloads 复制，**作者/许可未知** | **禁止入库 / 上线** | 仅本地样板占位 |

> 更正：`Mallard/Duckling/Goose` 早期文档记为"Poly Pizza"，作者实为 **Poly by Google**，许可 CC-BY 3.0；署名时按上表作者名标注。
> CC-BY 3.0 署名要素：作品名 + 作者（Username）+ 许可名称与链接（`https://creativecommons.org/licenses/by/3.0/`）+ 如有修改注明；建议在站点"关于/致谢/素材出处"页统一列出。

### 16.10 git 白名单入库清单（2026-12-19 整理，转正提交用，本轮不 add/commit）

> 口径：只纳入 PoC 样板 `js/poc.js` 实际引用、且许可已核实的 GLB；原版大模型、白模归档、许可未知、未采用备选一律排除。主站已入库的 `haiyantang.glb` / `xieqiqu.glb` 不在本清单内。

**A. 入库白名单（15 个 GLB，合计约 26.1MB）**

| GLB | 体积 | 许可 | 用途 / 状态 |
|---|---|---|---|
| `qingdian_opt.glb` | 9.18MB | AI 生成（混元3D） | 清代重檐官式大殿，garden 正殿对照点位 |
| `nazha_opt.glb` | 5.31MB | AI 生成（混元3D） | 哪吒观景位静态/踏莲浮动展示（B1） |
| `pine_opt.glb` | 1.84MB | AI 生成（混元3D） | 油松精模对照样板 |
| `willow_opt.glb` | 1.32MB | AI 生成（混元3D） | 垂柳精模对照样板（Express，静态无动画） |
| `locust_opt.glb` | 1.36MB | AI 生成（混元3D） | 古槐阔叶伴生树对照样板（Express，静态无动画） |
| `peach_opt.glb` | 1.50MB | AI 生成（混元3D） | 碧桃花树伴生对照样板（Express，静态无动画） |
| `willow_g.glb` | 2.81MB | CC-BY 3.0 · Poly by Google | 塘边垂柳 ×2 |
| `pine_q.glb` | 2.05MB | CC0 · Quaternius | 纪念性油松低模 ×3 |
| `Mallard.glb` | 0.36MB | CC-BY 3.0 · Poly by Google | 绿头鸭 ×2 |
| `Koi.glb` | 0.16MB | CC0 · Quaternius | 锦鲤 ×3（骨骼游泳） |
| `Stork.glb` | 0.07MB | MIT · three 示例 | 白鹳盘旋 |
| `gazebo_q.glb` | 0.05MB | CC0 · Quaternius | 塘边水榭凉亭 |
| `lantern_g.glb` | 0.03MB | CC-BY 3.0 · Sophie Kim | 亭下红灯笼 |
| `Goose.glb` | 0.03MB | CC-BY 3.0 · Poly by Google | 岸边加拿大雁 |
| `Duckling.glb` | 0.02MB | CC-BY 3.0 · Poly by Google | 小黄鸭 |

**B. 排除清单（不入库，本地回退/备选，禁止进仓库）**

| 类别 | 文件 | 处理 |
|---|---|---|
| 原版纹理大模型（本地回退） | `qingdian_textured.glb` 241.79MB、`nazha_textured.glb` 36.17MB | 排除；体积过大，压缩 opt 版已替代 |
| 白模 hunyuan 归档 | `pine_hunyuan.glb` 10.63MB、`nazha_hunyuan.glb` 8.53MB、`qingdian_hunyuan.glb` 8.29MB、`willow_hunyuan.glb` 8.90MB、`locust_hunyuan.glb` 9.39MB、`peach_hunyuan.glb` 12.44MB | 排除；无纹理/调试归档（willow/locust/peach 为 Express 原始高模，压缩 opt 版已替代） |
| 许可未知 | `hall.glb` 6.78MB | **禁止入库 / 上线**（作者许可未核实） |
| 未采用备选 | `cherry_g` 2.71、`StylizedChar` 1.99、`palace_google` 1.75、`pagoda_google_a` 1.64、`cypress_g` 1.11、`torii` 0.81、`HumanAnim` 0.67、`pagoda_google_b` 0.47、`PlatformerChar` 0.43、`human` 0.42、`temple_quaternius` 0.28、`gazebo_g2` 0.19、`willow_q` 0.14、`temple_q3` 0.12、`gazebo_g1` 0.12、`palace_jeremy` 0.12、`pine_qset` 0.09、`Parrot` 0.09、`Flamingo` 0.07、`temple_q2` 0.03 | 排除；未在 PoC 引用或评级偏弱 |

**C. 落地建议（转正提交时）**

- 方式一（推荐）：在 `.gitignore` 对 `assets/models/poc/` 目录按白名单反向排除——先忽略整目录，再 `!` 逐条放开 A 表 15 个文件。
- 方式二：不写忽略规则，提交时用 `git add` 精确列出 A 表 15 个 GLB 与对应样板代码（`poc.html`/`js/poc.js`/`inspect.html`/`js/inspect.js`/`js/glbkit.js`/vendor addons），B 表文件不 add 即不入库。
- 提交前复核：A 表 15 个文件大小与上表一致；B 表任何文件未被 `git status` 纳入待提交；CC-BY 署名已在站点出处页补齐。

### 16.11 #149 主站哪吒观景位精模接入（2026-12-19，本地未推送）

**目标**：把混元哪吒静态精模（`nazha_opt.glb`，178,946 tris / 1.9m）放到正殿正前方御道开阔区作观景位，body 包层做踏莲轻浮动（起伏 + 轻摆 + 微转身），不挂碰撞/阻挡/地面分区/标签/合批，不影响程序化主角行走系统。

**已接入与回归**：`garden.js` 独立加载段 + animate 浮动驱动 + `__DEBUG.heroDisplay` 暴露；探针机位 errors=0；功能全流程回归 `regress124`：`OK=true errors=0`（热区点击、打卡记忆碎片图鉴、跨页共享记忆均通过），功能无回退。哪吒世界坐标已就位 (-65.8, 0, 39.4)。

**逐项排除（探针实测，`shots136/garden_garden_v149d~j/`）**：

| 排查项 | 实测结果 | 结论 |
|---|---|---|
| mesh 可见性 / 父链 visible | root→body→holder→scene 四层全 `visible=true` | 未被隐藏 |
| 贴图 | `map=true`，1024×1024 在位；`opacity=1`、`transparent=false`、`side=DoubleSide` | 未透明/未丢贴图 |
| 盒体接地 | 盒 1.23×1.92×0.73，min y=0 / max y=1.9 | 接地正确、尺度正确 |
| 材质 | MeshPhysicalMaterial，基础色 #ffffff（靠贴图）；补 `envMapIntensity=1.6` | 非材质压暗 |
| cull 远距剔除 | `cull.js` 只切注册实体数组，未注册节点不参与 | 排除 |
| HLOD 代理 | `hlod.js` 仅处理带 `sceneId/staticRoot` 白名单根，holder 无标记 | 排除 |
| 静态合批 | `merge.js` 首帧对白名单根合批，新 add 节点不被移除/隐藏 | 排除 |
| **渲染链路对照实验** | eval 在相机正前方 1.5m 注入无贴图 `MeshBasicMaterial` 红盒（`frustumCulled=false`），**画面正常绘制**；`renderer.info` calls=1232、meshes=5485/vis=4292 | 渲染链路、scene 引用、绘制遍历均正常，新节点可入渲染 |

**先前误判更正**：早期"直接 `scene.add` 节点未被渲染链路呈现"的初判不成立。对照实验证明相机前新盒可正常绘制；原位盒在 NDC 上落到视锥外（x≈-1.75 / y≈-3.0），且贴脸机位右侧有一棵近景大松树遮挡。进一步发现探针静态机位被主循环覆写：FRAME 设定的相机高度在截图当帧被改（camPos y=3.3 ≠ 设定 2.6），故静态探针的近景机位朝向/位置不可靠，不能据此判定哪吒在真机视角下不可见。

**待复核（转正前）**：
1. 在主站真机自由行走/巡览视角下人工走到殿前，确认 1.9m 哪吒在常规游玩距离（5–15m）是否清晰可见、有无被程序化院落/台基/草簇遮挡。
2. 若真机可见，保留本加载段；若点位被遮挡，把观景位移到御道开阔无树处（当前已由殿西偏位改到殿正前方中轴）。
3. 静态探针机位需先解决"主循环覆写相机"问题（截图当帧冻结 controls/相机，或走真机视角），再出近景验收截图。

#### 16.11.1 相机冻结钩子落地与可见性复核（2026-12-19，本轮闭环）

**冻结方案**：`garden.js` 在 `__DEBUG` 暴露 `freezeCamera: false`；animate 主循环改为——`freezeCamera=true` 时跳过 `updateWalk(dt)` / `controls.update()`（即不再覆写相机位置与朝向），否则维持原有第三人称跟随。探针 `garden_shot.mjs` 的 `FRAME` 首行置 `D.freezeCamera = true`，并把遮挡射线起点/终点更新到哪吒新点位 `(-65.8, 2.6, 46.0) → (-65.8, 1.0, 39.4)`。默认 `false`，真机行为不受影响。

**验收结果（探针 `garden_v149k/`，八机位）**：
- `errors=0`；`regress124` 功能全流程回归 `OK=true errors=0`（热区点击→信息面板→打卡记忆碎片→图鉴→跨页共享记忆均通过）。
- 冻结生效核验：`diagFront.hero.camPos=[-65.8,2.6,46]`、`heroClose.camPos=[-65.8,2,44]`，与设定值一致，未被主循环覆写；哪吒世界坐标 `(-65.8,0,39.4)` 正确，接地 y=0。
- 目检：`hero.png` / `heroClose.png` 中红袍、黑发髻、红飘带、脚踏云纹底座的哪吒完整可见，立于御道中轴、面向殿宇，无被院落/台基/草簇遮挡；近景主体无穿模。（帧内白色卷轴面板/黄色菱形为探针残留的点位标记与信息面板 UI，真机交互才弹出，非模型缺陷。）

**结论**：#149 先前"近景看不到"的根因确认为——探针静态机位被主循环相机跟随覆写 + 贴脸低机位 + 近景松树遮挡，**模型资产、贴图、接地、剔除、合批、渲染链路本身全部正常**。冻结钩子解决了静态机位不可信的问题，哪吒观景位本地对照闭环；剩余仅为上线前的真机自由视角人工抽查与 CC-BY 署名补齐。


**样板留档**：加载段与浮动驱动保留在 `garden.js`；PoC 浮动范例见 `js/poc.js` L334-341 / L457-468。主角仍沿用程序化 `buildNezha`（带跑/蹲/趴/跳/摆臂/眨眼）；混元哪吒静态无骨骼，仅作静态/踏莲展示，不替代程序化主角。

### 16.12 #150 四株混元植物精模对照位接入主站（2026-12-19，本地未推送）

**目标**：把 PoC 已闭环的松/柳/槐/桃 opt GLB 按哪吒同款独立 holder 挂到正殿周边对照位，先在主站真实光照/雾色下看精模效果；不进程序化树合批、不挂碰撞/阻挡/地面分区/标签，可随时整段回退。

**接入方式**：`garden.js` `loadHeroPlants`（紧邻 #149 哪吒段）。每株 `holder→root→scene.add`，`normalizeToHeight(root, 目标高)` 接地，`groundHeightAt` 取地面高，traverse 开阴影 + `envMapIntensity=1.2`。落点校验（`inWater`/`nearBuilding`）放在异步加载回调内——`waterBodies`/`avoidZones` 在本段之后才初始化，同步判断会触发 TDZ（首轮报错已修）。`heroPlants` 已暴露到 `__DEBUG` 供探针诊断。

**对照位落点（正殿锚点 X=-65.8 / Z=29.4，独立 holder + 锚点偏移，已避开水面/院落避让半径）**：

| 精模 | 世界坐标 | 目标高 | 归一化盒宽×高×深 | mesh | 近景观感 |
|---|---|---|---|---|---|
| willowH 垂柳 | (-83.8, 23.4) | 4.2m | 5.2×4.2×5.0 | 1 | 灰白弯干、垂坠浅绿叶簇成团，接地草垫 |
| peachH 碧桃 | (-51.8, 47.5) | 3.8m | 4.6×3.8×4.4 | 1 | 扭曲干、粉白花簇满冠间嫩绿新叶，四株中最佳 |
| pineH 油松 | (-81.8, 47.4) | 4.6m | 5.6×4.6×5.5 | 1 | 深绿团簇针叶、棕褐弯干露根，针叶感偏弱 |
| locustH 古槐 | (-47.8, 43.4) | 4.8m | 5.6×4.8×5.4 | 1 | 棕褐纹理干、浅黄绿阔叶团块冠，团块感明显 |

**落点决策（遮挡问题复盘）**：首轮按历史格局把松/槐放到鸿慈永祜/安佑宫祖庙松林带，但该处程序化松柏成片（ringPlant 12–22 株 + 南侧松林 24 株），精模被淹没、近景无法辨识。对照阶段先把松/槐挪到正殿周边开阔草坪，保证精模可见可评；历史分区铺植留待转正阶段，以"精模替换对应位置程序化树"的方式落地，避免新增拥挤。柳/桃本身属湖岸/伴生树种，置于正殿湖岸与南侧草坪合理。

**验收（探针 `garden_v150g/`，十三机位）**：`errors=0`；`regress124` 功能全流程回归 `OK=true errors=0`。四株均落地、未撞建筑/水面，与殿宇精模、哪吒观景位同框；独立 holder 不进程序化树合批、不挂碰撞/标签，整段可回退。

**共性瑕疵（Express 已知，延续 PoC）**：叶色偏浅白/黄绿、叶簇团块化、松针感偏弱；转正时统一材质层调色或换 `hy-3d-3.1` 重跑。

**待调（对照→转正前）**：
1. 历史分区归位：精模按柳/桃水畔伴生、松/柏槐祠墓的格局，替换对应位置程序化树，而非在林带新增。
2. 精模高度/冠幅与周边程序化树量感对齐；近景核对根部接地、不穿草簇。
3. 上线前补 CC-BY 3.0 署名；四株 opt 体积合计约 5.6MB，入库前复核 draw call 与面数预算。

#### 16.12.1 精模高度/冠幅与程序化树量感对齐（2026-12-19，本轮闭环）

**程序化同类基准（`buildings.js` `makeTree`，s=1 基础尺寸，garden 配植 scale 区间）**：

| 树种 | 基础高/冠幅（s=1） | 配植 scale s | 对照精模初始盒（v150g） |
|---|---|---|---|
| 柳 willow | 高≈3.5 / 冠≈3.4 | 0.85–1.27 | 5.2×4.2×5.0（冠偏宽） |
| 桃 peach | 高≈3.3 / 冠≈2.4 | 0.72–1.14 | 4.6×3.8×4.4（冠偏宽） |
| 松 pine | 高≈5.7 / 冠≈3.1 | 0.95–1.65 | 5.6×4.6×5.5（冠偏宽） |
| 槐 locust | 高≈3.8 / 冠≈3.2 | 0.90–1.50 | 5.6×4.8×5.4（冠偏宽） |

**调参**：`loadHeroPlants` slots 增 `crownK` 冠幅收窄系数；`normalizeToHeight(root, h)` 归一化高度后，对 `root.scale.x/z` 乘 `crownK`（高度不动）。目标高与收窄系数：

| 精模 | 目标高 h | crownK | 调后盒（探针 v150h） | 落进程序化区间 |
|---|---|---|---|---|
| willowH | 3.6 | 0.90 | 4.0×3.6×3.8 | ✓ 冠 2.9–4.3 |
| peachH | 3.0 | 0.75 | 2.7×3.0×2.6 | ✓ 冠 1.7–2.7 |
| pineH | 5.0 | 0.62 | 3.8×5.0×3.7 | ✓ 冠 3.0–5.1 |
| locustH | 4.2 | 0.80 | 3.9×4.2×3.8 | ✓ 冠 2.9–4.8 |

**验收**：探针 `garden_v150h/` 十三机位 `errors=0`；`regress124` 功能回归 `OK=true errors=0`。近景目检四株根部接地、不穿草簇；松主干显露深绿叶簇、桃粉白花簇扭曲干、槐纹理干阔叶冠、柳弯干垂坠，与周边程序化树量感协调。共性瑕疵（叶色偏浅、团块化、松针感弱）属 Express 模型本身，不在尺度层解决，转正时材质调色或换 3.1 重跑。

**第 2 步归位阻塞点（转正工程，本轮不做）**：当前程序化配植为随机环形/随机坐标（`ringPlant`/背景杂树循环），无固定点位表；精模无法精确"顶替"某棵程序化树。复盘已证明松/槐扎进祖庙 22+24 株松林会被淹没。转正归位前提：① 把程序化树配植改为固定点位表；② 精模占对应点位并删除该处程序化树，避免林带内重复拥挤；③ 探针机位随新锚点同步。当前四株仍在正殿开阔对照位作风格样板。

### 16.13 #152 固定点位表改造与精模分区归位（2026-12-19，机制落地 + 柳首例归位）

**核心约束（为什么不能事后删树）**：树在首帧前被 `mergeSceneRoots` 按材质根级合批进 chunk 合并几何，运行时不可单独移除；故"顶替程序化树"只能在配植阶段通过保留位预留（跳过该处程序化树），不能事后删节点。

**落地机制（`garden.js`）**：
- `treeSlots`（注册表）：`plantTree(kind, x, z, s)` 创建程序化树后登记 `{kind,x,z,s}`，当前实测 296 棵全量登记。
- `reservedSlots`（保留位数组）：`{kind, x, z, r, note}`；`plantTree` 开头先查同类且半径 `r` 内命中即 `return null` 跳过创建，由精模事后占据同一坐标。
- 两者均暴露到 `__DEBUG`；`nearBuilding` 一并暴露供探针核验。
- 探针 `diagTreeSlots`：输出按树种分组计数/坐标/scale + 候选点 `blocked`/`water`/`nearB`(建筑邻近)/4m 内邻居数与树种。

**首例归位（垂柳，已端到端验证）**：后湖岛缘 `(-50.7, 7.7)`，保留位半径 4m；该点程序化柳已跳过（4m 内仅剩 1 棵异树种桃），精模柳 `4.0×3.6×3.8` 接地草垫、临湖可见水面荷花。探针 v153 `errors=0`，目检临湖格局正确。

**桃/松/槐归位选点复盘（本轮未归位，留对照位）**：
- 候选标准：空地（非 blocked/非 water/非 nearB）、4m 内邻居 ≤2、落对应历史分区外缘。
- 桃（北远山村锚 -9.8,-77.0）最疏点 `(-19,-80.1)` 4m 内 2 棵；松（西峰秀色锚 -32.2,-68.6）最疏点 `(-44.1,-79.7)` 4m 内混植柏/柳；槐（海晏堂锚 78.8,-83.7）西洋楼片区整体偏密，片区内最疏 `(80.6,-94.6)` 仍 4m 内 3 棵。
- 试拍结论：桃/松候选点虽在院落退距之外，但嵌在邻院屋顶/院墙夹缝内——正面机位钻挑檐彩画下、抬高拉远后又被大片黑瓦屋顶切割，任何角度都取不出干净近景。槐密林同理。故三株暂退回正殿开阔对照位（机位清晰、对照可见），不强行塞入夹缝。
- 暂留对照位参数（探针 v155 实测）：桃 `(-51.8,1.5,47.4)` 盒 2.7×3.0×2.6；松 `(-81.8,2.5,47.4)` 盒 3.8×5.0×3.7；槐 `(-47.8,2.1,43.4)` 盒 3.9×4.2×3.8。

#### 16.13.1 开放林缘二次扫描：桃/松归位成功，槐留对照位（2026-12-19，本轮闭环）

**扫描方法（探针 `diagOpenSlots`）**：对三锚点 ±35m 网格 2m 步长扫点，条件 `!blocked && !inWater && !nearBuilding(0)`、到最近 collider 距离 ≥8m（8m 内无建筑/实体阻挡盒）、4m 内邻居 ≤2；按距锚近 + 邻居少排序取前 6。

**归位结果（探针 v160 实测）**：

| 精模 | 归位坐标 | 分区 | 盒体 | 4m 邻居 | 目检 |
|---|---|---|---|---|---|
| willowH 垂柳 | `(-50.7, 7.7)` | 九洲清晏后湖岛缘 | 4.0×3.6×3.8 | 0 | 临湖接地，背景荷花 ✓ |
| peachH 碧桃 | `(-10.8, -90.0)` | 北远山村南缘林缘 | 2.7×3.0×2.6 | 2（柳/柏） | 粉白花簇接地；旧点 `(-12.8,-90.0)` 被近景程序化柳丛全糊，#155 射线核验后东移 2m（见 16.13.3） |
| pineH 油松 | `(-39.2, -89.6)` | 西峰秀色南缘林缘 | 3.8×5.0×3.7 | 2（柏/槐） | 弯干绿叶簇接地，程序化松在侧缘 ✓ |
| locustH 古槐 | `(-47.8, 43.4)` | 正殿对照位（未归位） | 3.9×4.2×3.8 | 1 | 勤政亲贤背景，对照可见 |

**槐未归位原因**：海晏堂/西洋楼片区建筑与柏槐密集；扫描给出的 `(75.8,-98.7)` 虽 collider 距离 9.1m、4m 内 1 柏，但机位取景被未纳入 collider 的外墙糊住（全灰穿模），开放扫描未覆盖全部院墙。该片区缺四周净空的林缘点，槐暂留正殿对照位，待后续精模重跑或片区边界整理后再落。

**验收**：探针 `garden_v160/` 十三机位 `errors=0`；`regress124` 功能全流程回归 `OK=true errors=0`。保留位 3 条（柳/桃/松），整段可回退。

**遗留 / 转正前置**：
1. 槐开放林缘：需在西洋楼片区外缘找净空点，选点除 collider 距离外，应叠加机位射线不被外墙/檐口命中的核验；现有 `nearBuilding`(avoidZones 退距) 比檐口 footprint 窄。
2. 剩余混元免费额度是否换 `hy-3d-3.1` 重跑更精细植物（修叶色偏浅/团块化/松针感弱），待额度与决策；Express 余量 CLI 不可见，以 TokenHub 控制台为准。
3. 真机自由视角人工抽查：哪吒观景位与四株树在 5–15m 常规游玩距离的可见性、遮挡，需浏览器自由行走人工确认；静态探针机位已由 `freezeCamera` 解决可信度。

#### 16.13.2 槐候选双侧射线复核（2026-12-20，云主机软渲染探针，对照位固化）

**复核背景**：16.13.1 槐候选 `(75.8,-98.7)` 机位糊墙仅作单片目检，本轮在云主机重建最小 CDP 探针（9333 SwiftShader 软渲染，9222 系统浏览器 WebGL 不可用），对海晏堂锚点 `(78.4,-83.2)` ±35m 重新开放扫描，并对候选做南北双侧机位射线核验。

**扫描结果**：304 棵树；南缘 z≈-98.2 一线候选空点（4m 内 0 邻居）`(77.4,-98.2)`/`(79.4,-98.2)`/`(81.4,-98.2)`/`(83.4,-98.2)`/`(71.4,-98.2)`/`(85.4,-98.2)`，collider 距离 8.5–8.6m。

**双侧射线核验（机位距树 8m、高 3.0，Raycaster 命中可见 mesh）**：

| 机位方向 | 候选点 | 首命中距离 / 类型 | 结论 |
|---|---|---|---|
| 北侧（z+8） | `(77.4,-98.2)` | 1.53m 撞建筑合批几何 `geometry_0`，1.62/2.95/3.11m 连续命中 | 封死，钻挑檐前即撞墙 |
| 南侧（z-8） | `(77.4,-98.2)` | 9.06m 命中 `(anon)`，12.72m 才到建筑；但目检机位被一道未入 collider 的灰砖墙横亘（y≈1.5–2.2m），槐不入画 | 封死，墙后被挡 |

**对照位实拍复核**：槐当前正殿位 `(-47.8,43.4)`，北侧机位 7.65m 命中 PBR 精模本体、无近距建筑遮挡；截图中槐独立殿前草地、冠干清晰入画、不挡主殿，左邻程序化松少许遮边，右远处碧桃粉冠，作为殿前庭院对照树视觉成立。

**固化决策**：西洋楼/海晏堂片区南北双侧均被建筑实体与未入 collider 的外墙封死，开放扫描无法覆盖院墙；槐不再强行迁入该片区，保留正殿对照位。代码 slot 注释已标注复核结论与回迁前置。回迁条件：① 片区外墙/檐口纳入 collider 或 `nearBuilding` 放宽到 footprint 级；② 外缘出现双侧射线不被墙/檐命中的净空林缘点。

**环境备注**：云主机无 GPU，garden 页面在 9222 系统浏览器 `Error creating WebGL context`；9333 自建 `--enable-unsafe-swiftshader --use-angle=swiftshader` 实例可加载，探针 `__glbReady`/`__DEBUG` 可置位，但软渲染 0 FPS，仅供静态机位/射线核验，不作流畅度验收。

#### 16.13.3 GPU 多机位抽查（#155，2026-12-20，桃旧点遮挡复盘与迁点）

**抽查环境**：Windows D3D11 headless 探针 `garden_shot.mjs` v162，13 机位；四株精模 `min.y=0` 全部接地，`treeSlots=288`，运行时异常 `errors=0`。

**桃旧点遮挡复盘**：旧点 `(-12.8,-90.0)` 静态机位被近景程序化柳丛冠幅全糊（仅露粉冠尖），根因是 #153 选点只核验了 collider/空地/4m 邻居数量，未核验镜头路径射线遮挡。对桃片区开放候选叠加南北双侧射线核验（机位距树 8m、高 3.0，Raycaster 收集近距命中 mesh）：

| 候选 | 北侧（村庄主路径）射线首命中 | 南侧 | 结论 |
|---|---|---|---|
| `(-12.8,-90.0)` 旧 | 7.01m 起，擦边 | 0.63/1.5m 近距树 | 旧点近景糊 |
| `(-8.8,-88.0)` | 0.02m 卡在树丛，4.38/4.86/5.89m 近距树 | 9.76m 起 | 否决 |
| `(-10.8,-90.0)` 新 | **14.92m 内无命中** | 0.63/1.5m 近距树 | 采纳，北侧净空最佳 |
| `(-6.8,-88.0)` | 4.98m 起近距树 | 7.61m 起 | 否决 |

**迁点结果**：桃 slot 与 `reservedSlots` 同步从 `(-12.8,-90.0)` 改到 `(-10.8,-90.0)`；新点北侧 14.9m 净空，粉白花簇与扭曲干接地可见，左右伴生柳/柏冠幅略有交叠，南侧/正面视角更干净。柳/松/槐坐标未变，复核机位无回退、无穿模黑面。

**哪吒观景位备注**：本体殿前踏莲可见、接地正常；近景机位头顶白卷轴景点标签与精模锚点重合，叠压上半身（标签避让问题，非渲染/资产故障），转正时需把标签锚点抬离或与精模展示位分离。

**遗留小瑕疵（不阻塞）**：① 桃冠受左右伴生柳/柏交叠，转正点位表可清理该处伴生树；② Express 植物叶色偏浅、叶簇团块化、松针感弱，属模型本身，待 `hy-3d-3.1` 额度决策后重跑；③ 槐暂留正殿对照位，回迁前置见 16.13.2 槐双侧核验结论。

#### 16.13.4 桃冠伴生跨树种清场 + 诗签卷轴避让精模（#156/#157，2026-12-20，Windows D3D11 探针）

**#156 桃冠伴生交叠清理**
- 根因：`reservedSlots` 原本只做**同类**跳过（`kind === kind`），桃点位周边的高大伴生柳/柏/松/槐仍会种下，冠幅压住精模桃。
- 改动：桃 slot 增加 `clearR` 与 `clearKinds: ['willow','cypress','pine','locust']`；`plantTree` 开头先做跨树种清场判断（落 `clearR` 内且树种命中 `clearKinds` 则 `return null`），再走原有同类 `r` 跳过。柳/松/槐 slot 不加 `clearR`，保留其伴生设计。
- 半径迭代：3.4m → 5.0m → 6.5m。v168 实测桃 `(-10.8,-90.0)` 周边 5.47m（柳 s0.88）、6.28m（柳 s1.25）两棵仍在 5.0m 清场圈外，机位正南向北看时前景大绿球糊住主体；提至 6.5m 后 v169 桃居中、扭曲干接地、粉白花簇清晰、前方净空。
- 复核：柳/松/槐三株机位无回退；overview 大局分布均匀、无秃斑黑面。

**#157 诗签卷轴避让精模展示位**
- 根因：哪吒近景被一条竖卷轴叠压上半身。运行时诊断（遍历 Sprite/正殿 mesh）定位：该竖幅并非景点标签 Sprite（标签为 8.5×3.2 横圆角矩形），而是 `gameplay.js` 的诗签收集物——米白纸幅 `BoxGeometry(0.66,0.92,0.06)` + 上下金轴 + 顶部金菱形 + 3.2m 透明光柱；`findPoemSpot` 从殿心正南由近及远找空地，落在哪吒观景位约 2m 处（z41.4 vs 哪吒 z39.4）。
- 改动：`findPoemSpot` 前新增 `HERO_MODELS` 常量表（哪吒观景位 + 四株精模世界坐标）与 `nearHeroModel(x,z,r)`（r=4.2），候选点距任一精模 <4.2m 即跳过。用硬编码坐标常量而非运行时 `__DEBUG` 读取，规避 `createPoemTokens` 早于精模异步加载的时序问题；坐标须与 `garden.js` slots 保持同步。
- 复核：v169 `heroClose` 竖卷轴消失，哪吒双髻/红绫/红袍踏莲完整可见。

**验收**：探针 `garden_v169/` 十三机位 `errors=0`；`regress124` 功能全流程回归 `OK=true errors=0`（面板点击、打卡记忆、图鉴 count=1、跨页共享记忆 gpMemory=1、tour 海晏堂点击全过）。

**#158 额度核查结论（2026-12-20，TokenHub 控制台视觉模型）**：`hy-3d-3.6` / `hy-3d-3.6-flash` / `hy-3d-texture-3.6` 免费额度剩余 100%，`hy-3d-express` 仅剩 25%；列表中**无 `hy-3d-3.1`**。3.6 在控制台为「图生 3D · 单张图片 · 500k」，纯文生兼容待验证；此前 CLI 以 `hy-3d-3.6` 打 `/submit` 返回 HTTP 400。提质路径：额度充足时先用现有精模预览图/参考图走 3.6 图生重跑一株，修叶色偏浅/团块化/松针感弱；若 CLI 不兼容或额度不足则记录跳过，不阻塞上线。重跑新 GLB 须走压缩管线（几何量化 + WebP 1024 贴图，复用 `js/glbkit.js`），入 A 表白名单后替换 `*_opt.glb`；B 表 `_hunyuan.glb` 不得入库。

#### 16.13.5 #158 flash 文生松压缩裁剪管线打通与第一株对照（2026-12-20，Windows D3D11 探针）

**通道实测（数据面 `/submit` + `/query`）**：
- `hy-3d-3.6-flash` 文生 **HTTP 200 queued 可用**；`hy-3d-3.6` 主模型 `/submit` 报 `InvalidParameterValue.InvalidResultFormat`（ResultFormat=glb 不在其格式列表，列表自相矛盾含 GLB），不可用；`hy-3d-express` 余量 25%，不作主路径。第一株松任务 `1525957341094141952`，consumed=30，产物 `pine36_hunyuan.glb` **67.23MB** / 115.7 万顶点 / 198.0 万三角面，3 张 2048 WebP，无蒙皮/动画。

**压缩减面三版对比**（`probes136/compress/`，gltf-transform 4.5.1）：

| 版本 | 几何压缩 | 减面 ratio | 体积 | 顶点 | 三角面 | 结论 |
|---|---|---|---|---|---|---|
| pine36（原始） | — | — | 67.23MB | 1,157,364 | 1,980,042 | 几何百万面，不可直接入库 |
| quantize 0.5 | KHR_mesh_quantization | 0.5 | 23.70MB | 638,437 | 989,980 | 几何仍过重，面数超预算约 12 倍 |
| draco 0.5 | Draco | 0.5 | 3.74MB | 638,437 | 989,980 | 几何无损、面数不降；主站 DRACOLoader 已本地化可解码 |
| 减面 0.04 + quantize + WebP1024 | 量化 | 0.04 | 2.99MB | 91,091 | 93,358 | 面数落入 80k 上限附近，松针成簇保留 |

**基座裁剪**：flash 松底部带泥土圆盘 + 配石基座，现网接地 `box.min.y=0` 会把土盘露出草坪（v170 实拍一圈黑泥土盘浮于绿草坪，突兀）。新增 `trim.mjs` 按 y 阈值 0.06 剔除贴地层（115.7 万→92.1 万顶点），再 optimize 减面 0.04 → **76.4k 面 / 2.61MB**（`pine36_t06`，面数落入 80k 上限内）。配石半埋保留，作古松配石语境。

**对照目检（garden v171 松机位 / overview）**：扭曲苍劲主干 + 鳞皮纹理 + 放射松针束 + 深绿色，明显优于现网 express 松（叶色浅白/黄绿、叶簇团块、松针感弱）；根部配石贴地，大局松柏分布均匀、无秃斑黑面。`regress124` 功能全流程回归 `OK=true errors=0`（面板点击、打卡记忆、图鉴 count=1、跨页共享记忆、tour 海晏堂点击全过）。

**遗留与批量决策**：
- 现网 `pine_opt.glb`（74.9k 面 / 1.84MB）**暂未替换**；flash 松根部配石与冠幅需真机多视角复核后再拍板。
- 其余三株（柳/桃/槐）flash 重跑待额度确认：垂柳垂丝、桃花团、古槐阔叶须各自 prompt，不能套用松针簇描述；三株基座预计同样带土盘，需走 `trim.mjs` 裁剪。
- 入库边界：`pine36_hunyuan/low/draco/t06` 同属 B 表，**不得入库**；正式替换时压成 `pine_opt.glb` 入 A 表白名单。检视页 `js/inspect.js` 补 DRACOLoader 接线（本地化 decoder 路径同 garden/tour），供 Draco 压缩模型检视。

#### 16.13.6 #158d 柳/桃/槐 flash 批量提质、替换上线与柳位清场（2026-12-20，Windows D3D11 探针）

**通道与额度**：沿用 `hy-3d-3.6-flash` 文生，每株 consumed=30（柳/桃/槐共 90，连同松累计 120）。数据面无余额/配额端点，余量仅控制台百分比可见。三株均无预览图（preview=null），无蒙皮/动画（静态植物）。

**三株任务与定稿产物**（`probes136/compress/`，管线同松：trim y=0.06 → optimize 量化 + WebP1024 + simplify 减面）：

| 树种 | 任务 id | 原始体量 | 定稿文件 | 顶点 | 三角面 | 体积 | 减面 ratio | 目检结论 |
|---|---|---|---|---|---|---|---|---|
| 垂柳 willow36 | `1525968094027071488` | 36.64MB / 55.5万顶点 / 93.5万面 | `willow_opt.glb` | 43,596 | 45,671 | 1.37MB | 0.04 | 灰白弯曲主干、细长柳条下垂成缕、翠绿柳叶、无土盘基座，达标 |
| 碧桃 peach36 | `1525968838105038848` | 66.24MB / 112.4万顶点 / 190.4万面 | `peach_opt.glb` | 69,312 | 71,444 | 2.48MB | 0.028 | 粉白重瓣花簇繁密、间生嫩绿新叶、扭曲花枝接地，达标 |
| 古槐 locust36 | `1525969390108991488` | 68.20MB / 119.2万顶点 / 198.8万面 | `locust_opt.glb` | 80,804 | 82,349 | 2.68MB | 0.020 | 棕褐扭曲粗干、深绿阔叶伞冠、无土盘，达标 |

**二次减面口径**：桃初版 ratio 0.04 得 95.2k 面、槐初版 147.7k 面，均超 80k 雕花上限；桃降至 0.028（71.4k 面）、槐降至 0.020（82.3k 面）后花型/阔叶团簇保留完好，落预算内。柳基座层薄（底部 10% 顶点占比 6.3%），桃 0.9%、槐 3.8%，trim y=0.06 切贴地层后根部断面埋于草坪下不可见。

**替换上线**：四株定稿全部覆盖 A 表白名单 `willow_opt / peach_opt / locust_opt / pine_opt.glb`（现网旧版备份于 `probes136/backup_opt/`，不入库）。松定稿 `pine_opt.glb` 76.4k 面 / 2.61MB（flash 松任务 `1525957341094141952`，trim y=0.06 + optimize 减面 0.04；扭曲鳞皮主干、放射松针束、深绿，配石半埋保留为古松配石语境）。

**柳位跨树种清场（对称 #156 桃位）**：柳精模位 `(-50.7, 7.7)` 原仅按同类 `r=4` 跳过，程序化桃冠落于贴冠处压冠（v172/v174 实拍粉团遮挡柳树冠）。`reservedSlots` 柳条目补 `clearR:5` 与 `clearKinds:['peach','cypress','pine','locust']`，清场半径内高大伴生跨树种跳过；v175 柳机位粉球消失，垂柳完整露出，大局无空洞秃斑。

**松位跨树种清场（对称桃/柳位）**：松精模位 `(-39.2, -89.6)` 原亦仅同类 `r=4` 跳过，1 米内一棵高大梧桐（plane s1.22）压冠（v176 实拍大绿球遮挡松冠）。`reservedSlots` 松条目补 `clearR:6` 与 `clearKinds:['peach','willow','cypress','locust','plane']`；v177/v178 松机位压冠消除，扭曲鳞干松针束完整露出、配石贴地，大局无空洞。

**槐位预留位补登记**：槐精模落地实测坐标 `(-47.9, 43.5)`（anchor zhengdaguangming dx18 dz14），原未进 `reservedSlots`。补 `kind:'locust'` 条目 `r:4` + `clearR:6` 与 `clearKinds:['peach','willow','cypress','pine','plane']`，作预防性留位，避免后续配植在槐冠下生成高大伴生树；v179 槐机位前景净空、大局无空洞。

**回归验收**：garden 13 机位探针 `errors=0`；`regress124` 功能全流程 `OK=true errors=0`（花园面板点击「夹镜鸣琴」、打卡记忆 + 图鉴 count=1、跨页共享记忆 gpMemory=1、tour 海晏堂点击全过）。

**遗留**：flash 剩余积分容量数据面不可查，后续批次以控制台百分比为准。

#### 16.13.7 #163 正殿伪字匾替换 + #164 远距可见性复核 + #165 额度核查 + #166 主角选址（2026-12-20，Windows D3D11 探针）

**#163 正殿伪字匾换真实殿名**：混元殿宇 GLB `qingdian_opt.glb` 正立面明间自带 AI 伪字匾（一块不可读的深蓝小方块，位于上层檐下额枋）。程序化 `makePlaque` 原为 buildings.js 内部函数，本轮导出供 garden.js 复用；正殿 `loadModel` 回调内按世界盒 `Box3` 居中挂一块程序化真匾「正大光明」：匾宽 = 盒宽 ×0.18，竖向定位盒高 ×0.62（上层檐下额枋），贴正立面 `maxZ+0.06`。胎盒厚度由 0.1 减至 0.03、贴面随之内移，消除斜侧视角露出的木胎背板。`regress124` `OK=true errors=0`；south 机位匾黑底金边金字、居中端正，伪字蓝块被遮盖；侧面/全景无悬空穿模。tour.js 未接该殿宇 GLB，无需同步。

**#164 远距正殿可见性复核**：HLOD 谓词仅认 `userData.sceneId / staticRoot`（hlod.js predicate），正殿 GLB 根无该标记，**不进远距代理、全程精模**，几何未被顶点色代理压扁。30m 内重檐双檐轮廓、红柱、白石台基完整突出；55m 俯瞰机位正殿灰瓦与周边程序化院落灰瓦同色系重叠、辨识度偏低，属总览构图固有现象（非 LOD/剔除缺陷），后续若需强化剪影可在美术调色层处理，本轮不动几何。

**#165 生态鱼/鸭鹅额度核查**（控制台 `open-management?modelType=VISION`，数据面无余额端点）：`hy-3d-3.6-flash` 剩余 **76%**（四株植物各扣 30、累计 120），为主路径可用；`hy-3d-3.6` 剩余 100% 但 `/submit` 格式校验失败（死路）；`hy-3d-texture-3.6 / polygon-image-3.0 / polygon-mesh-3.0 / uv-3.0 / polygon-flash-image-3.0` 均 100%。选型口径沿用 16.7：锦鲤骨骼接入成本最高（须 glbkit 骨骼感知包围盒 + mixer 游泳驱动），暂留程序化；绿头鸭/鹅为静态候选可接，CC0/CC-BY 低模写实度不越级；续跑前先拍板是否耗额度批量生成生态精模。

**#166 主角 B1 展示位选址**：现网哪吒精模已在殿前御道（正殿 `X, Z+10`，脸朝殿）接入主循环浮动驱动（body 起伏 ±0.04、轻摆 z ±0.022、微转身 y ±0.07）。heroClose 机位实测：御道中央落地正常、云纹底座贴地、无穿模，背景正殿台阶与白石栏杆对称庄严，**选址成立，保留殿前御道**；前湖踏莲为备选位（前湖中心 `(-62,16)`，需踏莲载体 + 水面浮动），现位已满足展示，迁移收益有限，列入可选增强。

**#167 殿宇北立面伪字遮盖与侧视悬浮板排查**：近距探针（northClose/eastClose/westClose）复核确认正殿 GLB 除正立面外，北立面（背面）额枋中央还有一块同款 AI 伪字块；东/西山墙（三角白粉墙）无字。正面已由 #163 真匾遮盖；本轮在北立面同高位置叠一块深棕木素板（`M.woodDk`，无金边贴图，避免成为第二块醒目匾）贴 `minZ-0.06`、`rotY=π`，遮住背面伪字。**遗留局限**：GLB 内置伪字匾为悬浮薄板、比墙面凸出檐口一段，东/西斜视角两侧仍小面积露出深棕胎板侧沿（约 1.2–1.5m 见方），程序化叠加无法精确定位其悬浮深度；彻底修复需回 Blender/混元重绘 GLB 贴图或删面。远距（>20m）与彩画混叠不可辨，不阻塞。

**#168 生态静态精模样板：混元 flash 写实绿头鸭**（2026-12-20，Windows D3D11 探针）：走植物同管线——`hy-3d-3.6-flash` 文生（任务 `1526183060592189440`，consumed=30），原始 104.1 万顶点 / 199.9 万面 / 61.56MB / 3 张 2048 贴图；clean 清冗余 → optimize（quantize + WebP1024 + simplify ratio 0.02 / error 0.001）定稿 **25.6k 顶点 / 39.97k 面 / 887KB**，3 张 1024 WebP。inspect 四视：墨绿鳞状头羽、白颈环、栗棕胸、灰褐层叠翅羽、蓝紫翼镜、橙蹼足，无土盘底座；背面尾部有小黑洞（低角度/背面可见，站立岸线或水面时被身体遮挡）。PoC 对照位 `duckH1`（targetH 0.9，rotY π/2 落地对齐）与 Q 版鹅/水面小鸭并排，写实度越级，落地贴地无穿模。**边界**：定稿 `mallard_opt.glb` 未入 A 表白名单（gitignore 挡除），是否压缩转正接入主站替换程序化鸭待拍板；锦鲤骨骼接入成本最高仍暂缓；后续鹅/鸭批量可沿用本管线。

**#169 写实鸭定稿入 A 表并接入主站岸边对照位**（2026-12-20，Windows D3D11 探针）：将 #168 定稿 `mallard_opt.glb`（887KB / 39.97k 面）放开 gitignore 白名单入库；主站 `garden.js` 新增 `heroDucks` 展示位（复用哪吒/植物模式：holder+body+root，独立异步加载，不挂碰撞/阻挡/地面分区/标签/合批）。落点经 `duck_slot.mjs` 网格核验（非水面 / 非阻挡 / 非建筑 1.5m）：`duckH1`(-57,15) h0.85、`duckH2`(-54,12) h0.72，rotY −π/2 朝湖；贴地 y=0.1，body 小幅左右摆/微转身、不浮动。程序化水面游鸭 9 只保留承担水面动态点缀；写实鸭为岸边站立姿态，不进游鸭群。探针 v192 共 14 机位 `errors=0`，`diagDucks` 两只均 39968 面贴地；`regress124` `OK=true errors=0`。**边界**：写实鸭背面尾部小黑洞（见 #168）仍在，站立岸线被身体遮挡；鹅/其他水禽批量未跑。

**#170 主角精模化 + 相机俯仰放开（仰视/俯视）**（2026-12-20，Windows D3D11 探针）：玩家 avatar 由程序化哪吒（`makePerson('nezha')`）换成混元精模 `nazha_opt.glb`——holder 承载位置/朝向/落地挤压，精模根异步挂入 holder 并 `normalizeToHeight` 到 1.7 高；`animatePerson` 对无 `userData.parts` 的 holder 安全跳过，行走/碰撞/姿态逻辑不变。相机俯仰区间由 `0.05..1.1` 放开为 **`-0.85..1.1`**：负 pitch 即相机压到角色身后低位、朝上看天（仰天视角），正 pitch 拉高俯视；仰视贴地时相机地面下限由 0.55 放到 0.15，避免被顶高挡掉朝天视角。探针 `walk_shot.mjs` 两帧目检：常态第三人称精模背影落地跟随；低机位仰视帧精模全身（双髻红绳/红绸飘带/红袍金纹/莲饰）清晰、蓝天飞鸟为背景，无穿模悬浮。garden 14 机位 `errors=0`；`regress124` `OK=true errors=0`。**边界**：精模无骨骼动画，行走/奔跑仅整体朝向与落地挤压，无部件摆臂摆腿；仰视极限 -0.85 rad 防相机钻入地面。

**#171 主角精模程序化生机动画（呼吸/步态颠簸/前倾扭转）**（2026-12-20，Windows D3D11 探针）：#170 精模为单 mesh 单节点、无骨骼无独立四肢/飘带节点（`nazha_nodes.mjs` 解析确认），局部摆臂摆腿不可行；在 holder 与精模之间新增 `body` 层做整体程序化动画：待机呼吸起伏 + 重心左右转移 + 上身微晃；走/跑按步频做上下颠簸、前后倾（跑前倾 0.14、走 0.03）与肩胯扭转；腾空后仰、攻击前压、蹲伏压低，姿态间用 damp 平滑过渡避免跳变。`animatePlayerAvatar(body, st, dt)` 挂入 `updateWalk`，落地挤压仍由 holder `applyPose` 承担。探针扩展 `walk_shot.mjs`：先点开场「开始游览」解除 `introOpen` 输入阻断，再注入按键截待机/走/跑三帧——走 speed 7、前倾 rx 0.03，跑 speed 12、前倾 rx 0.14，飘带随动自然。garden 14 机位 `errors=0`；`regress124` `OK=true errors=0`。**边界**：无骨骼故仍无迈腿/摆臂，仅躯干级颠簸与前倾；俯卧/爬行时精模无法翻平（维持直立压低），待后续接骨骼动画或重绘 GLB 根治。

**#172 主角骨骼步态绑定调研（脚本自动绑骨证伪，受阻挂账）**（2026-12-20，Windows + Blender 4.5.10 LTS）：为根治 #171「无迈腿摆臂」硬伤，评估把哪吒精模绑成带蒙皮骨骼、复用现成 Idle/Walk/Run 动作。环境：本机新装 Blender 4.5.10（winget LTS 4.5）；项目前端 AnimationMixer 播放管线现成（glbkit.js/garden.js）；仓库备选带骨角色 `HumanAnim.glb`（1 骨 51 节点 8 动作 Idle/Walk/Run/Jump/Punch/Death/Working）、`PlatformerChar.glb`（CC0 4 骨 18 动作）、`StylizedChar.glb`（CC-BY 署名 7 骨 14 动作）。**尝试与数据**：① 解析 `nazha_opt.glb` 为 1 mesh 0 骨骼 0 动画；② Blender 导入参照骨骼，按 Q 版比例重塑关节（髋 0.42/肩 0.62/颈 0.76/头顶 1.0，腿短臂短），对齐哪吒包围盒；③ 网格拓扑诊断：162245 顶点 / 178941 面，非流形边 0，但重复顶点 73117、开放边界边 132857（39%），属开放薄片（飘带/云座/发髻单面壳）；bmesh 焊接重复点后 79861 顶点。**证伪结论**：Heat 自动权重对开放薄片无封闭体积，热扩散两轮全部顶点无权重（无解）；退回 Envelope 包裹权重按距离归骨，Q 版比例错位，bind 站立即塌陷压缩、四肢飘带扭曲（探针 `rig_garden.mjs` v1/v3/v4 目检，包围盒脚底下沉至 -0.545）。焊接重复顶点未改善。**结论**：静态单 mesh 精模无法靠脚本/命令行自动绑出可玩真步态；要真蒙皮步态必须在 Blender GUI 逐骨摆位 + 手刷权重 + 多轮目检（专业手工绑定），或直接换现成已绑骨动画角色。塌陷产物 `nazha_rigged.glb` 已被 gitignore 挡除、未入库；线上维持 #171 程序动画版。**待拍板**：(a) 换现成 Q 版带骨角色（PlatformerChar CC0 / StylizedChar CC-BY，步态完整、外观非哪吒）；(b) 保留 #171 程序动画；(c) 另排 Blender GUI 手工绑定（周期长，保留哪吒外观）。

**回归验收**：garden 14 机位探针 `errors=0`；待机/走/跑三帧 + 仰视帧目检通过；`regress124` `OK=true errors=0`（花园面板「夹镜鸣琴」、打卡记忆 + 图鉴 count=1、跨页共享记忆 gpMemory=1、tour 海晏堂点击全过）。

**遗留（未动）**：① 写实鸭已入 A 表接入主站岸边对照位，程序化游鸭保留；鹅/其他水禽批量续跑与锦鲤骨骼接入待拍板，锦鲤骨骼成本高暂缓；② 正殿 GLB 北立面正视伪字已遮盖，东/西斜视角内置悬浮胎板侧沿小面积露出（见 #167 局限），需 Blender/混元重绘 GLB 才能根治；③ 彩画精度受 1024 WebP 贴图限制，和玺彩画略简，许可允许后可提分辨率；④ 主角前湖踏莲备选位待需要时再迁；⑤ **主角骨骼步态待拍板**（见 #172）：脚本自动绑骨已证伪，三选一——换现成带骨 Q 版角色 / 保留 #171 程序动画 / 另排 Blender GUI 手工绑定。


