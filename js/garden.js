import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, box, buildBuilding, createHall, makeTree, makeRock, classifyScene, makeWall, makeCornerTower, makeGate, makePaifang, makeDock, makeBoat, makeBridge } from './buildings.js?v=45';
import { makePerson, animatePerson, moveNpc, rescueNpc, buildLoopRoute, startRescue, stepRescue, waitNpcGlbReady } from './npc.js?v=268';
import { makeGrassTexture, createGrassField, createAquaticPlants, makeWaterTexture, makeSkyDome, createShoreline, inShore, createPavingNetwork, inPaving, createRouteRibbon, createDayNight } from './nature.js?v=10';
import { createTouchControls } from './mobile.js?v=1';
import { createGameplay } from './gameplay.js?v=17';
// #96 和平精英式画面增强层：后处理/环境反射/天气/云与丁达尔/GPU草风/真实水面/生态小动物
import { createPostFX, createEnvironment, createWeather, createSkyExtras, applyGrassWind, updateGrassWind, createWaterMaterial, createWildlife, createQualityManager } from './fx.js?v=8';
// #115 静态合批：仅合并显式静态根（94 景 sceneId 根 + 墙/角楼/宫门/牌坊/码头/船/桥/岸线/湖中岛），动态件不参与
import { mergeSceneRoots, markStatic, mergeGlbRoot } from './merge.js?v=3';
// #120 建筑远距 HLOD：合批后为 94 景静态根生成单 mesh 远距代理（距离迟滞切换，?hlod=0 关闭）
import { buildSceneHlod, updateSceneHlod } from './hlod.js?v=1';
// #120 远距活动实体裁剪：蝶/蜓/鸭/锦鲤远距亚像素个体按距离迟滞隐藏（?cull=0 关闭）
import { createDistanceCuller } from './cull.js?v=1';

/* ---------- 数据 ---------- */
const SCENES = window.SCENES.scenes;
const byId = window.YMY.byId;

/* ---------- 渲染基础 ---------- */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfc9c4);
scene.fog = new THREE.Fog(0xc4d0ca, 210, 470); // #94 推远雾：高空总览不再灰蒙，同时保留地面边缘融入背景
const skyDomeA = makeSkyDome(0x8fb6d9, 0xd6ded4);
scene.add(skyDomeA);

// 渐变天空穹顶：天顶青蓝 → 中天浅青 → 地平线暖灰米（与雾色衔接）；BackSide 且不受雾影响
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(620, 32, 18),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      // #96 改为线性 THREE.Color 且命名 topColor/horizonColor，使 createDayNight.setSky 直接 copy 线性色，
      // 配合 OutputPass 只做一次 sRGB 编码（旧版 sRGB 字节直写会被二次编码导致天空发白、夜不黑）
      topColor: { value: new THREE.Color(0x7eafc9) },
      horizonColor: { value: new THREE.Color(0xcdd6cf) }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vDir; uniform vec3 topColor; uniform vec3 horizonColor; void main(){ float h = vDir.y; vec3 c = h >= 0.0 ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.62)) : mix(horizonColor, horizonColor * 0.8, clamp(-h * 3.2, 0.0, 1.0)); gl_FragColor = vec4(c, 1.0); }'
  })
);
skyDome.frustumCulled = false;
scene.add(skyDome);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.2, 1200); // #264 near 0.05→0.2：拉近深度缓冲精度分布，缓解俯瞰远距共面片 z-fighting（近景最近距离 6m，不受裁剪影响）
camera.position.set(0, 64, 92);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // #119b 双显卡机型优先独显
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.domElement.style.touchAction = 'none'; // 移动端右半屏拖拽转视角不被浏览器手势拦截
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 6;
controls.maxDistance = 220;

/* ---------- 光照 ---------- */
const hemi = new THREE.HemisphereLight(0xd8e2ea, 0x5a5140, 1.15);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff1d6, 1.35);
sun.position.set(70, 95, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); // #85 阴影贴图提精（原1024覆盖240单位，低角度长投影呈深色条纹）
sun.shadow.camera.left = -135;
sun.shadow.camera.right = 135;
sun.shadow.camera.top = 135;
sun.shadow.camera.bottom = -135;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0004;      // 消除阴影 acne/条纹
sun.shadow.normalBias = 0.03;   // 避免台基/曲面阴影自遮挡
scene.add(sun);

/* #81 昼夜系统：晨/午/昏/夜关键帧 + 太阳/月亮运动 + 自动循环（120s 一昼夜），兼容两个天空穹顶 */
const dayNight = createDayNight({
  scene, hemi, sun, fog: scene.fog, background: scene.background,
  skyMeshes: [skyDome, skyDomeA], dayLength: 120, start: 9.5
});
// #96 A2 程序化环境反射（PMREM 天空），让建筑/水面 PBR 材质获得柔和天光反射；envAPI 负责昼夜强度联动
let envAPI = null;
try { envAPI = createEnvironment(renderer, scene); } catch (e) { console.warn('environment 生成失败', e); }
// #96 A1 后处理链（Bloom + 色彩分级/暗角）；控制台 __DEBUG.postFX.setEnabled(false) 可关闭
const postFX = createPostFX(renderer, scene, camera);
// #96 A4 体积云 + 太阳光晕/丁达尔
const skyExtras = createSkyExtras(scene, sun, dayNight);

/* ---------- 坐标映射（与沙盘一致） ---------- */
function toWorld(x, y) {
  return { X: (x - 535) * 0.28, Z: (y - 415) * 0.28 };
}

/* 布局校正：非同一组群、原始点位过窄的殿宇做小幅径向外推（世界坐标偏移）。
   同一连续序列（西洋楼轴线、含经堂-淳化轩、法慧-宝相、线法序列）保留紧邻。 */
const LAYOUT_FIX = {
  // —— 西北/北部组团（历史校正，保留）——
  yuyueyuanfei:  { dz: -6 },   // 鱼跃鸢飞：最北面，北推
  xifengxiuse:    { dz: 3 },    // 西峰秀色：南移，与鱼跃鸢飞拉开（舍卫城北部组团，紧邻属组群）
  huifangshuyuan:{ dx: -3 },    // 汇芳书院：西移
  wenyuange:     { dx: 3 },    // 文源阁：东移，与汇芳书院错开
  ritianlinyu:    { dz: -3 },   // 日天琳宇：北移
  tongleyuan:    { dz: 3 },    // 同乐园：南移，与日天琳宇拉开
  zuoshilinliu:  { dx: 5 },   // 坐石临流：东偏出城垣，舍卫城佛城居中
  kuorandagong:  { dx: -6, dz: -6 }, // 廓然大公：圆明园北部大池组团，北出福海
  tiandiyijiachun:{ dx: -3 },  // 天地一家春：寝宫院落，西移临湖岸、不入水

  // —— #85 依官网《圆明园导览图》校准·福海四岸（蓬岛瑶台在湖西部小岛）——
  hanxulangjian: { dx: -40.2, dz: 4.2 },  // 涵虚朗鉴：福海西岸中部（拾光买卖街旁），原误在东岸
  jiexiushanfang:{ dx: -29, dz: -0.2 },   // 接秀山房：福海西岸偏南，原误在湖中
  pinghuqiuyue:  { dx: 51.8, dz: -51 },   // 平湖秋月：福海西北岸（四宜书屋西），原误在后湖南
  zaoshenyude:   { dx: 47.8, dz: -16.2 }, // 澡身浴德：福海西南岸
  jiajingmingqin:{ dx: 22.2, dz: -14.2 }, // 夹镜鸣琴：福海南岸
  bieyoudongtian:{ dx: 9.8, dz: -2.2 },   // 别有洞天：福海东南岸

  // —— #85 后湖环湖（九洲清晏在南岸大岛，近圆湖）——
  ciyunpuhu:     { dx: 13.8, dz: 14.6 },  // 慈云普护：后湖北岸偏东
  xinghuachunguan:{ dx: 10.6, dz: 14.6 }, // 杏花春馆：后湖北岸偏西
  bitongshuyuan: { dx: -13.2, dz: -9.8 }, // 碧桐书院：后湖东北岸
  tianrantuhua:  { dx: -1, dz: -12.2 },   // 天然图画：后湖东岸
  louyuekaiyun:  { dx: 5, dz: -6.2 },     // 镂月开云：后湖东南岸（替换旧 dx7）
  changchunxianguan:{ dx: 17.8, dz: 10.8 },// 长春仙馆：前湖西南岸

  // —— #88 长春园湖 v2（官网总览单图仿射校准 + 精确 AABB 校验：0 重叠、岛全在水中、不越南墙 z=-8/东墙 x=120）——
  // 官网格局：含经堂—淳化轩在湖中南大岛（共享石岛平台 28×17）；玉玲珑馆在东岛、映清斋在其东南水岛；
  // 思永斋在西南岛、海岳开襟在西湖湾圆岛；鉴园在极东缘贴墙半岛；澹怀堂/如园/蒨园/浩然亭/涵月楼在南岸单行。
  hanjingtang:   { dx: 2.5, dz: 9.4 },     // 含经堂：共享大岛西部（65.5,-34），scale0.50
  chunhuaxuan:   { dx: 7.6, dz: 9.4 },    // 淳化轩：共享大岛东部（79,-34），scale0.45，与含经同岛
  yulinglongguan:{ dx: 17, dz: -6.8 },     // 玉玲珑馆：湖东独立岛（94,-39），scale0.50
  yingqingzhai:  { dx: 17.1, dz: 6.1 },   // 映清斋：玉玲珑东南水岛（107,-32），scale0.48
  jianyuan:      { dx: 12.8, dz: 5 },      // 鉴园：极东缘贴墙半岛（115.8,-21），scale0.26
  danhuaitang:   { dx: -1.9, dz: 5.5 },    // 澹怀堂：宫门(92,-8)正北偏西（88,-15.5），九楹 scale0.45
  ruyuan:        { dx: 4.1, dz: 1.5 },     // 如园：澹怀堂东南、贴南墙（106,-14.5），scale0.45
  haoranting:    { dx: -10.1, dz: -12 },  // 浩然亭：蒨园东、澹怀西（70,-12）
  siyongzhai:    { dx: -1.1, dz: 0 },     // 思永斋：湖西南岛（51,-28），island scale0.70
  haiyuekaijin:  { dx: 4.8, dz: 0.4 },    // 海岳开襟：西湖湾圆岛（51,-43），东移避开谐奇趣喷泉池东缘，island scale0.70
  hanyuelou:     { dx: 4.4, dz: 8.5 },    // 涵月楼：西南岸（45,-14.5），scale0.40
  // #88c 北岸寺群依官网《西洋楼遗址区》详图重排：西→东 法慧寺→宝相寺→泽兰堂→转湘帆→狮子林，
  // 均在西洋楼（z-78..-83）南侧、长春园湖北岸（岸线 z≈-48..-50）以北的陆地上；
  // 法慧寺在方外观(68.6)正南、宝相寺在海晏堂(78.4)正南、泽兰堂在大水法(93.8)正南、狮子林在方河(110.5)正南。
  // 东移后 x≥71，与归一化后的谐奇趣 glb（x≤49.5）完全分离，消除黄弧/喷泉压寺；scale 收小后 AABB 互不叠压。
  fahuisi:       { dx: -31.2, dz: -1.6 }, // 法慧寺（71,-59）scale0.6
  baoxiangsi:    { dx: -27.8, dz: -6.2 }, // 宝相寺（80,-58）scale0.6
  zelantang:     { dx: -1.8, dz: -15.1 }, // 泽兰堂（92,-58.5）scale0.5，南移避开观水法石屏
  shizilin:      { dx: 25.4, dz: -6.2 },   // 狮子林（108,-58）scale0.65
  // #88c 西洋楼中轴遗址按官网南北序列拉开（远瀛观北→大水法中→观水法南），scale0.65 后实测 AABB 不叠压
  yuanyingguan:  { dx: 6.0, dz: -1.3 },    // 远瀛观（94.2,-82.5）高台残壁
  dashuifa:      { dx: 0, dz: 2.9 },       // 大水法（93.8,-75.5）残拱
  guanshuifa:    { dx: 1.8, dz: 6.7 },     // 观水法（97,-67.5）石屏柱廊
  xianfashan:    { dx: -2.1, dz: 0 },      // 线法山（101.5,-79.8）scale0.7，夹在大水法与方河之间
  fanghe:        { dx: 2.7, dz: 0 },       // 方河（110.5,-77.6）东西长条水池 scale0.85
  xianfahua:     { dx: 0.4, dz: 3.1 },      // 线法画（111,-72.5）scale0.8，方河南岸长墙
  // #88c 西部西洋楼依 glb 精模实测 AABB 重排（谐奇趣主殿 x22.7-47.3/z-90.3..-72.1、海晏堂 x67.6-89.2/z-93.9..-72.4）：
  // 原锚点把蓄水楼/万花阵/花园门压进谐奇趣主殿、方外观压进海晏堂喷泉台。按官网“蓄水楼在谐奇趣北、
  // 万花阵/五竹亭在北排、养雀笼/方外观在南排”做南北错动，全部移出 glb 包围盒并留 ≥0.8m 间隙。
  xushuilou:     { dx: 0.2, dz: -12.4 },   // 蓄水楼（31,-93.6）谐奇趣主殿正北、北墙 z-97 之内
  huayuanmen:    { dx: -24.2, dz: -2.2 },  // 花园门（15,-87）谐奇趣西侧入口墙
  wanhuazhen:    { dx: 9.4, dz: -4.8 },    // 万花阵（52.8,-88）北排迷宫，主殿东 5.5m
  wuzhuting:     { dx: 0.8, dz: -4.8 },    // 五竹亭（61,-88）北排，万花阵东
  yangquelong:   { dx: 2.7, dz: 6.7 },     // 养雀笼（54.5,-74.5）南排，避开谐奇趣弧形游廊与方外观
  fangwaiguan:   { dx: -6.1, dz: -0.8 },   // 方外观（62.5,-82）海晏堂 glb 正西，移出喷泉台

  // —— #85 绮春园凤麟洲湖（敷春堂在东岸）；#86 依官网导览图校正涵秋馆/展诗应律/茜园方位 ——
  fuchuntang:    { dx: 52.8, dz: 3.8 },  // 敷春堂：凤麟洲湖东岸（原误在西岸）
  hanqiuguan:    { dx: 31, dz: -22.5 },     // 涵秋馆：官网在湖东北岸（仙人承露台南），世界(93,10)
  zhanshiyinglv: { dx: -10.8, dz: -34.5 }, // 展诗应律：官网在湖西北岸（春泽斋东、松风萝月南），世界(68,4)
  yinghuidian:   { dx: 47.8, dz: -19 },   // 迎晖殿：敷春堂正南
  zhengjuesi:    { dx: 38.8, dz: -5 },    // 正觉寺：绮春园东南（绮春园宫门旁）
  qianyuan:      { dx: -44.2, dz: 17.7 }  // 蒨园=官网茜园：长春园南缘单行西端（58,-14.5）（#88 v2 校准）
};

/* ---------- 地面 / 水面 / 分区底色 ---------- */
const grassTex = makeGrassTexture();
grassTex.repeat.set(58, 48); // #87 地面扩至 460×380，每 tile 约 8m，边缘推到雾中
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(460, 380),
  new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function patch(cx, cz, w, d, color, op = 0.38) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, transparent: true, opacity: op })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(cx, 0.02, cz);
  scene.add(m);
}
// #94 移除三园硬边矩形底色 patch：半透明纯色大平面会盖住割草条纹、形成笔直深色边界
// （总览南部中央那块“深色矩形地块”即绮春园 patch(24,58,90,70)）。三园分界改由围墙(#87)、
// 水系(#85)、游览主路与院落铺装(#87c/#79)自然承担，全园统一为短密高尔夫草坪。
// 若日后确需微妙色调差异，必须用径向羽化 alpha 纹理且 opacity≤0.15，禁止硬边 Plane 色块。
// patch(-40, -18, 110, 100, 0x5a734c);
// patch(58, -28, 80, 90, 0x62734c);
// patch(24, 58, 90, 70, 0x5f7048);

/* ---------- 碰撞阻挡：建筑 AABB / 树木岩石圆 / 水面椭圆；移动分轴回退，可贴墙滑动 ---------- */
const colliders = [];
const PLAYER_R = 0.35;
/* 水中岛屿的陆地排除区：水面碰撞/水域判定在此椭圆内不生效（岛台基/驳岸可站立、NPC 可活动）。
   岛与湖岸之间仍由完整水面椭圆阻挡，保持“隔水仙岛”设定；殿身/陈设盒不受影响。 */
const waterHoles = [];
function inWaterHole(x, z) {
  for (const h of waterHoles) {
    const ex = (x - h.x) / h.rx, ez = (z - h.z) / h.rz;
    if (ex * ex + ez * ez < 1) return true;
  }
  return false;
}
function addBox(obj, pad = 0.08) {
  obj.updateMatrixWorld(true);
  const coll = obj.userData && obj.userData.colliders;
  if (coll && coll.length) {
    const s = obj.scale.x || 1;
    const px = obj.position.x, pz = obj.position.z;
    for (const c of coll) {
      const cx = px + c.cx * s, cz = pz + c.cz * s;
      const hw = (c.w / 2) * s + pad, hd = (c.d / 2) * s + pad;
      colliders.push({ kind: 'box', minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
    }
    return;
  }
  const box = new THREE.Box3().setFromObject(obj);
  colliders.push({ kind: 'box', minX: box.min.x - pad, maxX: box.max.x + pad, minZ: box.min.z - pad, maxZ: box.max.z + pad });
}
/* glb 模型碰撞：只取实体墙身，排除铺地/水池/台基/檐部/栏杆/假山装饰；超大盒截断 */
const MODEL_SKIP = /apron|pool|tiles?|plinth|eave|cornice|balustrade|roof|paving|ground|step|stair|basin|fountain|statue|decor|fence/i;
function addModelCollider(obj, pad = 0.1) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let has = false;
  obj.traverse((o) => {
    if (!o.isMesh || MODEL_SKIP.test(o.name || '')) return;
    const b = new THREE.Box3().setFromObject(o);
    if (!b.isEmpty()) { box.union(b); has = true; }
  });
  if (!has) box.setFromObject(obj);
  const sz = box.getSize(new THREE.Vector3());
  const MAX = 13;
  if (sz.x > MAX || sz.z > MAX) {
    const c = box.getCenter(new THREE.Vector3());
    const h = MAX / 2;
    colliders.push({ kind: 'box', minX: c.x - h, maxX: c.x + h, minZ: c.z - h, maxZ: c.z + h });
    return;
  }
  colliders.push({ kind: 'box', minX: box.min.x - pad, maxX: box.max.x + pad, minZ: box.min.z - pad, maxZ: box.max.z + pad });
}
// 将模型按目标高度等比缩放，底部接地、水平居中（用于坐标被归一化的 AI 生成 GLB）
function normalizeToHeight(obj, targetH) {
  obj.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = targetH / (size.y || 1);
  obj.scale.multiplyScalar(s);
  obj.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.x -= c.x;
  obj.position.z -= c.z;
  obj.position.y -= box.min.y;
  return obj.position.y;
}
function addCircle(x, z, r) { colliders.push({ kind: 'circle', x, z, r }); }
function addEllipse(x, z, rx, rz) { colliders.push({ kind: 'ellipse', x, z, rx, rz }); }
function blocked(x, z) {
  for (const c of colliders) {
    if (c.kind === 'box') {
      if (x > c.minX - PLAYER_R && x < c.maxX + PLAYER_R && z > c.minZ - PLAYER_R && z < c.maxZ + PLAYER_R) return true;
    } else if (c.kind === 'circle') {
      const dx = x - c.x, dz = z - c.z, rr = c.r + PLAYER_R;
      if (dx * dx + dz * dz < rr * rr) return true;
    } else {
      const ex = (x - c.x) / (c.rx + PLAYER_R), ez = (z - c.z) / (c.rz + PLAYER_R);
      if (ex * ex + ez * ez < 1) {
        // 水面不阻挡陆地：①岛屿排除洞 ②该点落在台基/铺地等可站立地面上（临水院落台基伸入水面椭圆时放行，
        // 殿身/陈设/栏杆等 box/circle 仍会继续判定并阻挡）；仅开阔水面(gh=0)阻挡，保持隔水观景设定
        if (inWaterHole(x, z) || groundHeightAt(x, z) > 0.05) continue;
        return true;
      }
    }
  }
  return false;
}

/* ---------- 可站立地面（台基/台阶/平台）高度区 + 相机防穿模阻挡集合 ----------
   台基/台阶刻意不进水平碰撞盒（#55 只挡墙身），这里用世界 AABB 启发式扫描
   矮大水平盒得到可站立高度，供角色自动上下台阶/台基；cameraBlockers 供相机射线防穿模。 */
const groundZones = [];
const cameraBlockers = [];
/* 注册相机阻挡物并预计算世界包围球（供每帧射线粗筛，避免对全部建筑递归求交） */
function addCameraBlocker(obj) {
  cameraBlockers.push(obj);
  try {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    obj.userData._camSphere = box.getBoundingSphere(new THREE.Sphere());
  } catch (_) {}
}
function collectGroundZones(obj) {
  obj.updateMatrixWorld(true);
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (o.userData && o.userData.noGround) return; // 陈设（桌/缸/摊/井圈/香炉等）不作为可站立地面
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) return;
    const sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
    const topY = b.max.y;
    // 矮（台基/台阶/铺地/桥面）、水平面积足够、顶面在合理高度；排除栏杆/望柱/墙身/屋顶/檐板
    if (sy >= 0.08 && sy <= 0.7 && sx >= 1.0 && sz >= 0.7 && topY >= 0.12 && topY <= 1.6) {
      groundZones.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z, h: topY });
    }
  });
}
function groundHeightAt(x, z) {
  let h = 0;
  for (let i = 0; i < groundZones.length; i++) {
    const g = groundZones[i];
    if (x >= g.minX && x <= g.maxX && z >= g.minZ && z <= g.maxZ && g.h > h) h = g.h;
  }
  return h;
}
const damp = (cur, tgt, lambda, dt) => cur + (tgt - cur) * (1 - Math.exp(-lambda * dt));
function dampAngle(cur, tgt, lambda, dt) {
  let d = tgt - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * (1 - Math.exp(-lambda * dt));
}

const waterTex = makeWaterTexture();
waterTex.repeat.set(5, 5);
// #96 D2 真实水面 Shader 材质集合（菲涅尔/波纹/深度色/高光/雨涟漪/雾）
const waterMats = [];
function water(x, z, r, sx = 1, sz = 1) {
  const w = new THREE.Mesh(
    new THREE.CircleGeometry(r, 40),
    // #94 水面提亮：原 color 0x3a666e 过深，与近白波纹纹理相乘后整体发暗；改为通透湖蓝绿、
    // 降粗糙度增强天光高光、略降不透明度以透出岸线/水下层次。无 envMap 时 metalness 不宜高（否则金属反射缺环境而发黑）。
    (() => { const __wm = createWaterMaterial({ shallow: 0x4f9aa6, deep: 0x1f5d72, sky: 0xbfe0ee, opacity: 0.9, sunDir: sun.position.clone().normalize() }); waterMats.push(__wm.material); return __wm.material; })()
  );
  w.rotation.x = -Math.PI / 2;
  w.position.set(x, 0.04, z);
  w.scale.set(sx, sz, 1);
  scene.add(w);
  addEllipse(x, z, r * sx * 0.92, r * sz * 0.92);
  scene.add(markStatic(createShoreline(x, z, r, sx, sz))); // #80 石砌水线+岸坡滩地+石块，清晰水陆分界（#115 静态合批）
}
water(-58, -22, 19, 1.18, 1.0);    // 后湖（官网近圆湖，九洲清晏在南岸大岛；西移收紧，与福海留陆地间隔）
water(-62, 16, 12, 1.3, 0.75);     // 前湖（#85新增：九洲清晏与正大光明之间，官网“前湖”）
water(6, -28, 27, 1.12, 1.08);     // 福海（圆明园最大不规则湖；蓬岛瑶台在湖西部小岛，故中心东移）
// #88 长春园湖 v2 依官网导览图 + 总览单图校准为不规则大湖（三椭圆并集，AABB 校验岛全在水中、南岸建筑不进水）：
// 主湖（含经堂—淳化轩共享大岛、思永斋西南岛）+ 西湖湾（海岳开襟圆岛）+ 东湾（玉玲珑馆/映清斋水岛）。
water(70, -35, 20, 1.2, 0.725);    // 长春园主湖（视觉半宽24/半深14.5）
water(50, -38, 13, 1.0, 1.385);    // 西湖湾（半宽13/半深18，海岳开襟圆岛）
water(100, -36, 17, 1.0, 0.824);   // 长春园东湾（半宽17/半深14，玉玲珑馆/映清斋）
water(76, 22, 18, 1.15, 1.05);     // 绮春园凤麟洲湖（凤麟洲岛居中，依官网重塑）

// #96 A3 天气系统（晴/多云/阴/雨/雾），与昼夜叠加；waterMats 已就绪
const weather = createWeather({ scene, camera, sun, hemi, fog: scene.fog, skyMeshes: [skyDome, skyDomeA], waterMats });

/* #88 独立湖中石岛平台（世界坐标，不随院落 scale 缩放）：
   用于含经堂—淳化轩共享大岛（官网导览图：二者同在长春园湖中南大岛）。
   台基顶 y=lift（露出水面 y=0.04），四周完整黄石驳岸，登记可站立地面与水面排除洞。 */
function addLakeIsland(x, z, w, d, lift = 0.15) {
  const g = new THREE.Group();
  box(w, 0.7, d, M.stone, 0, -0.35, 0, g);
  const bankX = w / 2 + 0.5, bankZ = d / 2 + 0.5;
  for (let zz = -d / 2 + 1.2; zz <= d / 2 - 1.2; zz += 1.6) {
    [-1, 1].forEach((sx) => {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46 + Math.random() * 0.3, 0), M.rockBank);
      r.scale.y = 0.6;
      r.position.set(sx * bankX + (Math.random() - 0.5) * 0.3, 0.16, zz + (Math.random() - 0.5) * 0.3);
      r.rotation.set(Math.random(), Math.random(), Math.random());
      g.add(r);
    });
  }
  for (let xx = -w / 2 + 1.2; xx <= w / 2 - 1.2; xx += 1.6) {
    [-1, 1].forEach((sz) => {
      // #88c 长春桥在岛南缘正中（世界 x72=岛心 x72，局部 xx≈0）登岛，留出桥宽缺口，避免环石落在桥面
      if (sz === 1 && Math.abs(xx) < 2.9) return;
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46 + Math.random() * 0.3, 0), M.rockBank);
      r.scale.y = 0.6;
      r.position.set(xx + (Math.random() - 0.5) * 0.3, 0.16, sz * bankZ + (Math.random() - 0.5) * 0.3);
      r.rotation.set(Math.random(), Math.random(), Math.random());
      g.add(r);
    });
  }
  g.position.set(x, lift, z);
  scene.add(markStatic(g)); // #115 静态合批（湖中石岛平台，碰撞/地面已在下方烘焙）
  collectGroundZones(g);
  waterHoles.push({ x, z, rx: w / 2 + 0.7, rz: d / 2 + 0.7 });
  return g;
}
// 含经堂—淳化轩共享大岛（官网：长春园湖中南大岛，紫建筑群被水环绕）
addLakeIsland(72, -34, 28, 17, 0.15);  // #88 v2 含经堂(65.5)-淳化轩(79)共享大岛平台（x58..86 / z-42.5..-25.5）

/* ---------- 真实 glb 模型 ---------- */
const draco = new DRACOLoader();
draco.setDecoderPath(new URL('./vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href); // #119a 本地化 decoder（兼容 Pages 子路径）
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(draco);
const mixers = [];
let glbPending = 2; // #78 两个精模异步加载计数，全部就绪后开放验收/校正
function markGlbDone() { glbPending -= 1; if (glbPending <= 0) window.__glbReady = true; }

function loadModel(id, url, targetHeight) {
  const s = byId(id);
  const { X, Z } = toWorld(s.x, s.y);
  // #78 精模异步加载期间先注册保守占位碰撞圆（addModelCollider 对超大盒截断到半宽 6.5，r=10 可全覆盖），
  // 让 NPC 初始化选点/路线从一开始就避开未来 glb footprint，避免盒加入后 NPC 被困盒内
  colliders.push({ kind: 'circle', x: X, z: Z, r: 10, _glbPlaceholder: id });
  gltfLoader.load(url, (gltf) => {
    const obj = gltf.scene;
    const groundY = targetHeight ? normalizeToHeight(obj, targetHeight) : 0;
    obj.position.set(X, groundY, Z);
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(obj);
    addModelCollider(obj);
    // #226 正殿已改用程序化单檐七间殿（buildMainHall），原 GLB 伪字匾/背面素板/二层竖牌遮盖分支随之移除。
    // 精确盒已加入（半宽≤6.5 < 占位 r=10），移除该 glb 的占位圆，避免长期挡住院落
    for (let k = colliders.length - 1; k >= 0; k--) {
      if (colliders[k]._glbPlaceholder === id) colliders.splice(k, 1);
    }
    addCameraBlocker(obj);
    collectGroundZones(obj);
    let __glbMixer = null;
    if (gltf.animations && gltf.animations.length) {
      __glbMixer = new THREE.AnimationMixer(obj);
      gltf.animations.forEach((c) => __glbMixer.clipAction(c).play());
      mixers.push(__glbMixer);
    }
    // #122 异步 glb 静态根动画安全合批（与首帧 mergeSceneRoots 同一套根级按材质合批）。
    // ?nomerge=1 全关；?rootmerge=0 回退旧兄弟合批（glb 也不合）；?glbmerge=0 单独关 glb 合批。
    const __gmp = new URLSearchParams(location.search);
    const __gRootV = __gmp.get('rootmerge');
    const __gRootBatch = __gRootV === null ? true : !(/^(0|false|off)$/i.test(__gRootV));
    const __gDoGlbMerge = !__gmp.has('nomerge') && __gRootBatch && !/^(0|false|off)$/i.test(__gmp.get('glbmerge') || '1');
    if (__gDoGlbMerge) {
      try {
        if (__glbMixer) __glbMixer.update(0.01); // 强制激活并填充 _propertyBindings，供动画目标解析
        const __gm = mergeGlbRoot(obj, { mixer: __glbMixer, clips: gltf.animations || [] });
        if (window.__DEBUG) {
          window.__DEBUG.glbMergeStats = window.__DEBUG.glbMergeStats || [];
          window.__DEBUG.glbMergeStats.push({ id, animNodes: __gm.animNodes, animated: __gm.animated, rootAnimated: __gm.rootAnimated, stats: __gm.stats, error: __gm.error });
        }
        console.info('[#122] garden glb root merge', id, JSON.stringify({ animNodes: __gm.animNodes, stats: __gm.stats, error: __gm.error }));
      } catch (e) { console.warn('[#122] garden glb merge failed, keep original', id, e); }
    }
    reconcileGardenNpcs(); // #78 精模碰撞盒异步加入后，渐进救出盒内 NPC 并重建穿盒路线
    markGlbDone();
  }, undefined, (err) => {
    console.warn('glb 加载失败，按已就绪处理：', url, err);
    markGlbDone(); // 失败也计数，避免验收永久等待
  });
}
loadModel('haiyantang', 'assets/models/haiyantang.glb', 12);
// #88c 谐奇趣 glb 原生 46×49m、高17.4m（529 节点，含黄色琉璃弧形游廊与南端喷泉），
// 未归一化时南延到 z=-46 与北岸寺群重叠（黄弧压宝相寺、喷泉棕蛋落西湖湾）。统一压到高 11m
// （scale≈0.63，占地 x20.5..49.5 / z-90.3..-59.1），与海晏堂 12m 同尺度，且与东移后的寺群 x≥70 分离。
loadModel('xieqiqu', 'assets/models/xieqiqu.glb', 11);

/* #226 正殿本体：按史料程序化生成单檐七间、前后出廊、灰瓦卷棚歇山（hip 近似）大殿，
   取代原混元重檐两层 GLB（形制与史料单檐七间不符）。挂碰撞/相机阻挡/地面分区，纳入 #115 静态合批。 */
(function buildMainHall() {
  const s = byId('zhengdaguangming');
  const { X, Z } = toWorld(s.x, s.y);
  const ref = createHall({
    bays: 7, depth: 5, wallH: 3.4, roofH: 1.9,
    columns: true, backDoor: true, doubleEave: false,
    roofType: 'hip', roofMat: M.roofG, wallMat: M.wall,
    name: '正大光明'
  });
  const holder = new THREE.Group();
  holder.add(ref);
  holder.position.set(X, 0, Z);
  markStatic(holder); // #115 静态合批
  scene.add(holder);
  ref.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  addBox(holder);
  collectGroundZones(holder);
  addCameraBlocker(holder);
})();

/* #149 哪吒观景位（B1 对照）：混元精模静态落地 + 踏莲轻浮动，独立展示，
   不挂建筑碰撞/相机阻挡/地面分区/标签/合批；不影响程序化主角行走系统。
   精模无骨骼动画，body 包层做整体起伏/轻摆/微转身。 */
const heroDisplay = [];
/* #149 哪吒观景位（本地对照）：混元哪吒精模静态无骨骼，body 包层做踏莲轻浮动。
   排查结论（已更正）：资产/贴图/透明/接地/剔除/HLOD/cull/合批/渲染链路全部正常；
   相机前方注入对照盒正常绘制，先前近景机位看不到系贴脸低机位 + 近景松树遮挡 + 出画所致，非模型问题。
   不挂碰撞/阻挡/地面分区/标签；样板浮动驱动见下方 animate 循环与 js/poc.js L334-341 / L457-468。 */
// #232 原 #149 哪吒观景位静态展示件（nazha_opt.glb）已下线：其落点与可操作主角锚点重合，
// 会与新主角 StylizedChar 叠压；主角位统一由 playerAvatar 承载。heroDisplay 数组保留供导出/空循环兼容。
(function loadHeroDisplay() {})();

/* #150 四株混元植物精模对照位（本地 A/B）：独立 holder 静态落地，不进程序化树合批、
   不挂碰撞/阻挡/地面分区/标签。松/柳/槐/桃 opt GLB 无骨骼无动画，归一化高度接地。
   分区归位：柳靠前湖岸（水景基调）、桃伴殿南岸院落、松/槐陪祖庙松林；锚点 + 偏移定位。 */
const heroPlants = [];
(function loadHeroPlants() {
  // 落点：直坐标 x/z 优先；否则按锚点 + 偏移。归位候选已过空地/密度核验（探针 diagTreeSlots.check）。
  const slots = [
    { url: 'assets/models/poc/willow_opt.glb',  name: 'willowH', x: -50.7, z: 7.7,  h: 3.6, crownK: 0.90, rot: 0.5 },
    { url: 'assets/models/poc/peach_opt.glb',  name: 'peachH',  x: -10.8, z: -90.0, h: 3.0, crownK: 0.75, rot: -0.3 },
    { url: 'assets/models/poc/pine_opt.glb',    name: 'pineH',   x: -39.2, z: -89.6, h: 5.0, crownK: 0.62, rot: 0.4 },
    // #222 Blender 程序化低模塔松（1884 tris）：近距对照位，针簇分层小锥成簇，不拆合批主树
    { url: 'assets/models/poc/pine_prog.glb',   name: 'pineProgH', x: -43.2, z: -85.6, h: 4.6, crownK: 0.85, rot: 0.9 },
    // 槐：暂留正殿对照位。西洋楼/海晏堂片区建筑与外墙未全量入 collider，探针南北双侧射线核验均被封死
    // （北侧 1.5m 撞建筑合批几何；南侧被横亘灰墙挡住、槐不入画）；待片区开放林缘点出现再迁入。
    { url: 'assets/models/poc/locust_opt.glb', name: 'locustH', anchor: 'zhengdaguangming', dx: 18,  dz: 14,  h: 4.2, crownK: 0.80, rot: 0.2 },
  ];
  slots.forEach((sl) => {
    gltfLoader.load(sl.url, (gltf) => {
      // 避让校验 + 锚点解析放异步回调：waterBodies/avoidZones/spotPos 在本段之后才初始化
      let x, z;
      if (Number.isFinite(sl.x) && Number.isFinite(sl.z)) { x = sl.x; z = sl.z; }
      else { const ap = spotPos[sl.anchor]; if (!ap) return; x = ap.X + sl.dx; z = ap.Z + sl.dz; }
      if (inWater(x, z) || nearBuilding(x, z, 1.5)) {
        console.warn('[#150] 点位避让跳过', sl.name, x.toFixed(1), z.toFixed(1)); return;
      }
      const root = gltf.scene;
      const holder = new THREE.Group();
      holder.add(root); scene.add(holder);
      normalizeToHeight(root, sl.h);
      // 冠幅收窄：精模型原生冠幅偏宽，按程序化同类树冠幅/高比压 x/z（高度不动）
      if (sl.crownK && sl.crownK < 1) { root.scale.x *= sl.crownK; root.scale.z *= sl.crownK; }
      holder.position.set(x, groundHeightAt(x, z), z);
      holder.rotation.y = sl.rot;
      root.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m && 'envMapIntensity' in m) m.envMapIntensity = 1.2; });
        }
      });
      heroPlants.push({ holder, root, name: sl.name, x, z });
    }, undefined, (err) => console.warn('[#150] 植物加载失败', sl.name, err));
  });
})();

/* #169 混元 flash 写实绿头鸭对照位（主站 A/B）：静态站立落地，独立 holder 不挂碰撞/
   阻挡/地面分区/标签/合批。定稿 mallard_opt 40k 面/887KB，无骨骼；岸边草地站立姿态，
   不进水面游鸭群（程序化游鸭仍承担水面动态点缀）。落点按前湖/后湖岸线草地，避让校验跳过。 */
const heroDucks = [];
(function loadHeroDucks() {
  const slots = [
    { name: 'duckH1', x: -57.0, z: 15.0, h: 0.85, rot: -Math.PI / 2 },
    { name: 'duckH2', x: -54.0, z: 12.0, h: 0.72, rot: -Math.PI / 2 }
  ];
  slots.forEach((sl) => {
    gltfLoader.load('assets/models/poc/mallard_opt.glb', (gltf) => {
      if (inWater(sl.x, sl.z) || nearBuilding(sl.x, sl.z, 1.5)) {
        console.warn('[#169] 写实鸭点位避让跳过', sl.name, sl.x.toFixed(1), sl.z.toFixed(1)); return;
      }
      const root = gltf.scene;
      const holder = new THREE.Group();
      const body = new THREE.Group();
      holder.add(body); body.add(root);
      scene.add(holder);
      normalizeToHeight(root, sl.h);
      holder.position.set(sl.x, groundHeightAt(sl.x, sl.z), sl.z);
      holder.rotation.y = sl.rot;
      root.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m && 'envMapIntensity' in m) m.envMapIntensity = 1.6; });
        }
      });
      heroDucks.push({ holder, body, root, name: sl.name, phase: Math.random() * 6.28 });
    }, undefined, (err) => console.warn('[#169] 写实鸭加载失败', sl.name, err));
  });
})();

/* ---------- 其余景点：程序化建筑 ---------- */
const hotTargets = [];
const labels = [];
const labelMeta = [];
const spotPos = {};

function makeLabelSprite(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(24,29,25,0.92)';
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 12, 240, 72, 16);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e6cf9a';
  ctx.font = 'bold 32px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true, opacity: 0.88 }));
  sprite.scale.set(8.5, 3.2, 1);
  return sprite;
}

SCENES.forEach((s) => {
  const base = toWorld(s.x, s.y);
  const fix = LAYOUT_FIX[s.id] || {};
  const X = base.X + (fix.dx || 0);
  const Z = base.Z + (fix.dz || 0);
  spotPos[s.id] = { X, Z };

  // 水中仙岛（蓬岛瑶台/方壶胜境/海岳开襟）：为岛台基/驳岸开水面排除洞，
  // 使岛上陆地不被完整水面椭圆误判为水，NPC 可在台基/院落正常活动
  const spIsland = classifyScene(s);
  // #88 长春园湖中岛（官网导览图）：含经堂大岛、淳化轩、玉玲珑馆、映清斋均为水中岛，
  // 用显式岛洞（世界坐标 + 半宽/半深）覆盖院落台基与驳岸，岛体整体抬升 0.18 露出水面。
  const ISLAND_HOLES = {
    // 含经堂/淳化轩共用 addLakeIsland(72,-34,28,17) 大岛洞；此处仅给院落抬升高度（岛基 false，落在共享平台上）
    hanjingtang:    { rx: 7.5, rz: 7.5, lift: 0.15 },   // (65.5,-34)
    chunhuaxuan:    { rx: 6.5, rz: 6.5, lift: 0.15 },   // (79,-34)
    yulinglongguan: { rx: 8.0, rz: 8.5, lift: 0.15 },   // (94,-39) 自动岛基约 12.6×13.3
    yingqingzhai:   { rx: 7.5, rz: 8.5, lift: 0.15 }    // (107,-32) 自动岛基约 11.3×12.8
  };
  const islandHole = ISLAND_HOLES[s.id];
  if (islandHole) {
    waterHoles.push({ x: X, z: Z, rx: islandHole.rx, rz: islandHole.rz });
  } else if (spIsland.variant === 'island') {
    const hs = spIsland.scale || 0.9;
    waterHoles.push({ x: X, z: Z, rx: 10 * hs, rz: 9.5 * hs });
  } else if (spIsland.islandBase) {
    // 九洲清晏：后湖环绕的大岛；岛基局部 29×32、中心 z=-3.8，scale0.9（世界中心 z=Z-3.42）
    const hs = spIsland.scale || 0.9;
    waterHoles.push({ x: X, z: Z - 3.8 * hs, rx: 15 * hs, rz: 17 * hs });
  }

  // 海晏堂/谐奇趣为单独加载的 GLB；正殿由 buildMainHall 程序化单檐七间殿生成；三者均不走常规 buildBuilding
  if (s.id !== 'haiyantang' && s.id !== 'xieqiqu' && s.id !== 'zhengdaguangming') {
    const b = buildBuilding(s);
    // 水中大岛（九洲清晏）整体抬升 0.15，使岛基顶(局部 y=0)露出后湖水面(y=0.04)；
    // #88 长春园湖中岛抬升 0.18，使石岛台基/驳岸露出主湖/东湾水面。
    const liftY = spIsland.islandBase ? 0.15 : (islandHole ? islandHole.lift : 0);
    b.position.set(X, liftY, Z);
    scene.add(b);
    addBox(b);
    collectGroundZones(b);
    addCameraBlocker(b);
  }

  // 热点标签 + 拾取体
  const label = makeLabelSprite(s.name);
  label.position.set(X, 7, Z);
  scene.add(label);
  labels.push(label);
  label.userData.sceneId = s.id;
  // #113 两个真实 glb 模型地标优先级更高，密集避让时优先保留
  labelMeta.push({ sprite: label, X, Z, priority: (s.id === 'haiyantang' || s.id === 'xieqiqu' || s.id === 'zhengdaguangming') ? 2 : 0 });
  const hit = new THREE.Mesh(
    new THREE.SphereGeometry(3.0, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hit.position.set(X, 3, Z);
  hit.userData.sceneId = s.id;
  scene.add(hit);
  hotTargets.push(hit);
});

/* ---------- 植被与山石（按水岸 / 寺院 / 村落分区配植，避让建筑） ---------- */
const waterBodies = [
  { x: -58, z: -22, r: 19, sx: 1.18, sz: 1.0 },    // 后湖
  { x: -62, z: 16, r: 12, sx: 1.3, sz: 0.75 },    // 前湖
  { x: 6, z: -28, r: 27, sx: 1.12, sz: 1.08 },    // 福海
  { x: 70, z: -35, r: 20, sx: 1.2, sz: 0.725 },  // 长春园主湖（#88 v2 半宽24/半深14.5）
  { x: 50, z: -38, r: 13, sx: 1.0, sz: 1.385 },  // 长春园西湖湾（海岳开襟，半宽13/半深18）
  { x: 100, z: -36, r: 17, sx: 1.0, sz: 0.824 }, // 长春园东湾（玉玲珑馆/映清斋，半宽17/半深14）
  { x: 76, z: 22, r: 18, sx: 1.15, sz: 1.05 }     // 绮春园凤麟洲湖
];
// #96 D3 生态小动物（蝴蝶/蜻蜓/游鸭/鱼群），沿湖岸与花丛布置
const wildlife = createWildlife({
  waterBodies,
  flowerCenters: [
    { x: -58, z: -8 }, { x: -64, z: 24 }, { x: -30, z: -30 }, { x: 2, z: -12 },
    { x: 60, z: -18 }, { x: 84, z: -44 }, { x: 74, z: 34 }, { x: 92, z: 12 }
  ]
});
scene.add(wildlife.group);
function nearSpot(x, z, pad = 6) {
  return Object.values(spotPos).some((p) => Math.hypot(p.X - x, p.Z - z) < pad);
}
// 各景点按建筑类型/规模估算避让半径（大院落退远、村舍/山景贴近），避免树贴殿身/遮立面
const avoidZones = SCENES.map((s) => {
  const p = spotPos[s.id];
  const sp = classifyScene(s);
  const b = sp.bays || 5;
  let r;
  if (sp.variant === 'island') r = 10.5;
  else if (sp.variant === 'village') r = 7.0;
  else if (sp.variant === 'mountain') r = 7.6;
  else if (['memorial', 'temple', 'library', 'theatre', 'fortress'].includes(sp.variant)) r = 6.2 + b * 0.85;
  else r = 5.4 + b * 0.9; // hall / courtyard / garden / waterside / cross / western
  return { X: p.X, Z: p.Z, r };
});
function nearBuilding(x, z, extra = 0) {
  return avoidZones.some((a) => Math.hypot(a.X - x, a.Z - z) < a.r + extra);
}
/* #79 院落石板铺装 + 景点间石板甬道：形成“石板院/路 vs 草地”的清晰分界（纯视觉，不进碰撞）。
   院落半径取植被退距的 0.62 并收敛到 4.2~8.5m，聚焦建筑台基外的院落/月台，避免铺满整个园林。 */
const pavingPoints = avoidZones.map((a) => ({ x: a.X, z: a.Z, r: Math.max(4.2, Math.min(8.5, a.r * 0.62)) }));
const pavingNetwork = createPavingNetwork(pavingPoints, {
  isBlocked: (x, z) => blocked(x, z),
  connectK: 2, pathW: 2.6, color: 0xb3ab99
});
scene.add(pavingNetwork);

/* #87c 规划游览主路：依官网《圆明园导览图》黄色步行线走线，把宫门/码头/三园交界与主要景点
   按官网格局串成连续路网（世界坐标 X 东/Z 南）。采样遇开阔水面自动断开，避免穿湖。
   主路宽 3.2/3.0 暖浅米，支路宽 2.2~2.6；与景点院落石板（pavingNetwork）形成层级。 */
const ROUTE_MAIN = 0xc9c0ac, ROUTE_BRANCH = 0xbdb4a0;
const ROUTES = [
  // R1 南部主轴：藻园门—长春仙馆南—正大光明—勤政亲贤—曲院风荷—洞天深处—别有洞天—三园交界
  { width: 3.2, color: ROUTE_MAIN, points: [
    [-120, 86], [-104, 78], [-88, 70], [-66, 40], [-51.8, 29.4], [-29.4, 29.4], [7, 29.4], [28, 2], [43, -8] ] },
  // R2 西部—后湖环线：藻园门—山高水长—澹泊宁静—坦坦荡荡—杏花春馆—慈云普护—上下天光—碧桐书院—天然图画—镂月开云—九洲清晏—茹古涵今—长春仙馆
  { width: 3.0, color: ROUTE_MAIN, points: [
    [-120, 86], [-107.8, -4.2], [-82.6, -15.4], [-82.6, -26.6], [-72, -40], [-52, -40], [-40.6, -37.8],
    [-37, -14], [-36, -8], [-44, -2], [-65.8, 4.2], [-79.8, -4.2], [-76, 15] ] },
  // R3a 福海西岸：平湖秋月—涵虚朗鉴—福海码头—接秀山房—澡身浴德—夹镜鸣琴
  { width: 3.0, color: ROUTE_MAIN, points: [
    [-28, -44], [-22, -28], [-22.4, -18], [-22, -10], [-18, 2], [-10, 4] ] },
  // R3b 福海北岸—西洋楼：四宜书屋—方壶胜境—谐奇趣
  { width: 2.6, color: ROUTE_BRANCH, points: [
    [-18.2, -54.6], [7, -54.6], [35, -81.2] ] },
  // R3c 西洋楼东西主轴：谐奇趣—（绕弧形游廊南侧）养雀笼/方外观—海晏堂—观水法—大水法—远瀛观—线法山—方河北岸—线法画—东门
  // #88c 西排 glb 避让重排后同步：主路走北排建筑与海晏堂 glb 南侧 z≈-69，再沿遗址南北轴北上，方河从北岸绕到东门
  { width: 3.2, color: ROUTE_MAIN, points: [
    [35, -81.2], [43, -76], [48, -71], [54, -69.5], [61, -69], [68, -68.5], [76, -68.5], [84, -69], [89, -70],
    [97, -67.5], [93.8, -75.5], [94.2, -82.5], [101.5, -79.8], [105, -82], [112, -81.5], [117, -81.5], [119, -77], [120, -72] ] },
  // R3d 长春园北/东：方外观—绕寺群西侧—沿湖北岸（寺群南侧岸线步道 z≈-51）—转湘帆—狮子林—湖东岸—东侧门
  // #88c 寺群缩尺度并沿湖岸西东排列，道路走寺群与湖岸之间的岸线步道，不穿殿身；转湘帆为临水榭，步道贴岸绕过
  { width: 2.8, color: ROUTE_MAIN, points: [
    [62.5, -82], [60, -74], [59, -66], [60, -60], [63, -55], [68, -52.5], [74, -51.5], [82, -51.2],
    [88, -50.8], [92, -50.8], [97, -50.6], [101, -50.8], [105, -51.5], [109, -52.5], [113, -55], [120, -40] ] },
  // R3e 长春园南缘中轴：长春园宫门—澹怀堂—河岸—长春桥(72,-23)—含经堂共享大岛（官网中轴，桥跨水入岛）
  { width: 3.2, color: ROUTE_MAIN, points: [
    [92, -8], [88, -15.5], [82, -18], [76, -20.5], [72, -22.5], [72, -27], [72, -31], [72, -34] ] },
  // R3e2 含经堂—淳化轩（共享大岛东西两院落，岛上石板路）
  { width: 2.8, color: ROUTE_BRANCH, points: [
    [65.5, -34], [72, -34], [79, -34] ] },
  // R3e3 含经大岛—玉玲珑馆（东水道桥接）
  { width: 2.6, color: ROUTE_BRANCH, points: [
    [79, -34], [86, -36], [94, -39] ] },
  // R3e4 玉玲珑馆—映清斋（东南水岛，桥接）—鉴园（东缘半岛）
  { width: 2.6, color: ROUTE_BRANCH, points: [
    [94, -39], [100, -35], [107, -32], [112, -27], [115.8, -21] ] },
  // R3e5 宫门—如园（东南岸）
  { width: 2.6, color: ROUTE_BRANCH, points: [
    [92, -8], [99, -10], [106, -14.5] ] },
  // R3g 长春园湖西岸：法慧寺—湖西堤—涵月楼—蒨园（#88c 法慧寺东移至(71,-59)，先沿西湖湾北岸西下再接西堤）
  { width: 2.8, color: ROUTE_MAIN, points: [
    [71, -59], [62, -58], [54, -58], [47, -57], [40, -52], [35, -45], [34, -40], [37, -32], [41, -24], [45, -14.5], [52, -14.5], [58, -14.5] ] },
  // R3g2 湖西堤—思永斋岛（桥接）
  { width: 2.4, color: ROUTE_BRANCH, points: [
    [41, -30], [46, -29], [51, -28] ] },
  // R3h 长春园湖东岸：狮子林—湖东北岸（#88c 狮子林东移至(108,-58)，岸线外至玉玲珑由 R3e3 桥接）
  { width: 2.8, color: ROUTE_MAIN, points: [
    [108, -58], [112, -53], [113, -48], [110, -44], [104, -42] ] },
  // R3f 长春园宫门两侧（分界墙 A 沿 z=-8，道路退到墙两侧；宫门为前后贯通穿堂门）
  { width: 3.0, color: ROUTE_MAIN, points: [
    [92, -8], [84, -9], [70, -12], [64, -13], [58, -14.5] ] },
  { width: 3.0, color: ROUTE_MAIN, points: [
    [92, -6.2], [60, -6.2], [43, -6] ] },
  // 长春园码头支线（南缘岸线，接 R3f/R3e）
  { width: 2.2, color: ROUTE_BRANCH, points: [
    [70, -13], [72, -17], [72, -19.8] ] },
  // R4a 绮春园湖东南岸—宫门：敷春堂—迎晖殿—凌虚阁—绮春园宫门（展诗应律在西北岸，见 R4b/R4d）
  { width: 3.0, color: ROUTE_MAIN, points: [
    [99, 22], [96, 32], [94, 44], [91, 51.8], [99, 78] ] },
  // R4b 三园交界—松风萝月—春泽斋（绮春园北岸/西北岸；涵秋馆在东北岸，由院落石板连接）
  { width: 2.8, color: ROUTE_MAIN, points: [
    [43, -8], [52, -7.5], [58, -6.2], [60, -3], [59, 1], [57, 5], [54.5, 11.5] ] },
  // R4c 绮春园宫门—正觉寺
  { width: 2.6, color: ROUTE_BRANCH, points: [
    [99, 78], [85, 72] ] },
  // R4d 绮春园环湖西/西南/南岸（官网环湖黄线；串联春泽斋—生冬室—庄严法界—蘋香榭—滴远—天心水面—鉴碧亭—迎晖殿）
  { width: 2.8, color: ROUTE_MAIN, points: [
    [54.5, 11.5], [54, 15.3], [52.9, 23.5], [55.6, 32.1], [60.6, 38], [67.4, 41.9], [73.6, 43.3], [75.2, 43.4], [83.9, 42.1], [89.2, 39.6], [94, 44] ] },
  // 码头短支线（接入主路）
  { width: 2.2, color: ROUTE_BRANCH, points: [[-82.6, -26.6], [-80.4, -22]] },  // 后湖码头
  { width: 2.2, color: ROUTE_BRANCH, points: [[99, 22], [94.8, 30]] }          // 绮春码头
  // 长春园码头支线已并入 R3f 块（[70,-13]→[72,-19.8]），避免重复
];
const routeNetwork = createRouteRibbon(ROUTES, { isBlocked: (x, z) => inWater(x, z) });
scene.add(routeNetwork);
/* #122 散落静态杂树空间分块：随机/垂柳/点位配树/外环树原本各自 scene.add（每棵仅树干+树冠 2 mesh，
 * 跨树共享 M.trunk/M.pine/M.plane/M.blossom/M.willow 材质却因分属不同父组合不到一起）。
 * 按 40m 网格归入 identity 变换的 chunk 根（树保持世界坐标），chunk 仅打 rootBatch 标记
 * （不打 staticRoot，避免被 HLOD 当建筑根生成代理），由 mergeSceneRoots 首帧前对每个 chunk
 * 做根级按材质合批；分块保留视锥裁剪粒度，避免全局大包围球导致移动端 overdraw。
 * ?treechunk=0 关闭分块（树保持独立，用于 A/B）；?rootmerge=0/?nomerge=1 时也不建块。 */
const __treeChunkParams = new URLSearchParams(location.search);
const __treeChunkRootV = __treeChunkParams.get('rootmerge');
const __treeChunkRootBatch = __treeChunkRootV === null ? true : !(/^(0|false|off)$/i.test(__treeChunkRootV));
const __treeChunkOn = !__treeChunkParams.has('nomerge') && __treeChunkRootBatch && !/^(0|false|off)$/i.test(__treeChunkParams.get('treechunk') || '1');
const __treeChunks = new Map();
/* #136 固定点位注册表：每棵程序化树记录元数据（kind/世界坐标/scale），供探针读取与精模归位选点。
 * 注意：树在首帧前被 mergeSceneRoots 合批进 chunk 合并几何，运行时不可单独移除；
 * 精模归位须在配植阶段通过 reservedSlots 预留点位（跳过该处程序化树），而非事后删节点。 */
const treeSlots = [];
// 精模归位保留位：程序化配植跳过该半径内同类树，精模事后占据同一坐标。{ kind, x, z, r, note }
const reservedSlots = [
  { kind: 'willow', x: -50.7, z: 7.7, r: 4, clearR: 5, clearKinds: ['peach', 'cypress', 'pine', 'locust'], note: '柳归位 · 九洲清晏后湖岛缘；清场半径内桃/柏/松/槐高大伴生跳过，避免压冠' },
  { kind: 'peach', x: -10.8, z: -90.0, r: 4, clearR: 6.5, clearKinds: ['willow', 'cypress', 'pine', 'locust'], note: '桃归位 · 北远山村南缘林缘；清场半径内高大伴生柳/柏/松/槐跳过，避免压冠' },
  { kind: 'pine',  x: -39.2, z: -89.6, r: 4, clearR: 6, clearKinds: ['peach', 'willow', 'cypress', 'locust', 'plane'], note: '松归位 · 西峰秀色南缘林缘；清场半径内桃/柳/柏/槐/梧桐高大伴生跳过，避免压冠' },
  { kind: 'locust', x: -47.9, z: 43.5, r: 4, clearR: 6, clearKinds: ['peach', 'willow', 'cypress', 'pine', 'plane'], note: '槐归位 · 勤政亲贤东侧；清场半径内桃/柳/柏/松/梧桐高大伴生跳过，避免压冠' },
];
function addTreeToChunk(t, x, z) {
  if (!__treeChunkOn) { scene.add(t); return; }
  const CELL = 40;
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  const key = cx + ',' + cz;
  let ch = __treeChunks.get(key);
  if (!ch) {
    ch = new THREE.Group();
    ch.name = 'treeChunk_' + key;
    ch.userData.rootBatch = true; // merge.js 识别并根级合批；HLOD 谓词只认 sceneId/staticRoot，故不被代理
    scene.add(ch);
    __treeChunks.set(key, ch);
  }
  ch.add(t);
}
/* ============================================================================
 * #124 历史格局配植（依用户给定的圆明园植物分布考据重做）：
 *  水畔=旱柳/绦柳 + 碧桃（桃柳相间、枝条拂水）；山体=油松/侧柏/圆柏片植；
 *  纪念与寺庙（安佑宫/鸿慈永祜/正觉寺等）=油松+柏成片、古树偏大；
 *  西洋楼=国槐骨干 + 柏/松规整行列；庭院=玉兰/海棠/丁香/梧桐/石榴精细孤植；
 *  村落=桃/柳/槐；背景与墙外=松柏常绿基调 + 槐/桃点缀。
 *  全部走 addTreeToChunk 根级合批（#122），不进碰撞、不遮正立面。
 * ========================================================================== */
function plantTree(kind, x, z, s) {
  // 跨树种清场：精模点位 clearR 内指定的高大伴生树种跳过，避免压冠（同类再按 r 跳过）
  const clear = reservedSlots.find((rs) => rs.clearR > 0 && Math.hypot(x - rs.x, z - rs.z) <= rs.clearR
    && (!rs.clearKinds || rs.clearKinds.includes(kind)));
  if (clear) return null;
  // 保留位跳过：与预留点位同类且在半径内的程序化树不创建，留给精模
  const reserved = reservedSlots.find((rs) => rs.kind === kind && Math.hypot(x - rs.x, z - rs.z) <= rs.r);
  if (reserved) return null;
  const t = makeTree(kind, s);
  t.position.set(x, 0, z);
  t.rotation.y = Math.random() * Math.PI * 2;
  addTreeToChunk(t, x, z);
  treeSlots.push({ kind, x, z, s: +s.toFixed(3) });
  return t;
}
function avoidROf(p) {
  const z = avoidZones.find((a) => a.X === p.X && a.Z === p.Z);
  return z ? z.r : 9;
}
// 以景点为中心的环形簇植；kindFn 可为字符串或 ()=>kind；自动避让建筑/水面。
// clearFront=true 时避开正南（+Z，主立面/标准机位方向）±56° 中轴视廊，避免大树遮挡正殿/喷泉。
function ringPlant(p, count, kindFn, rMin, rMax, sMin, sMax, pad = 0, clearFront = false) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    if (clearFront && Math.sin(a) > 0.55 && Math.abs(Math.cos(a)) < 0.83) continue;
    const rr = avoidROf(p) + rMin + Math.random() * (rMax - rMin);
    const x = p.X + Math.cos(a) * rr, z = p.Z + Math.sin(a) * rr;
    if (nearBuilding(x, z, pad) || inWater(x, z)) continue;
    const kind = typeof kindFn === 'function' ? kindFn() : kindFn;
    plantTree(kind, x, z, sMin + Math.random() * (sMax - sMin));
  }
}

/* —— ① 湖岸桃柳带：每水体一圈，柳为主、桃相间，种在石驳岸外陆地（桃柳相间）—— */
waterBodies.forEach((wb) => {
  const n = Math.round(wb.r * 1.05);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.24;
    const rr = wb.r * (1.16 + Math.random() * 0.15); // 石岸外缘(≈1.18r)之外
    const x = wb.x + Math.cos(a) * rr * wb.sx;
    const z = wb.z + Math.sin(a) * rr * wb.sz;
    if (nearBuilding(x, z, 0.3) || inWater(x, z)) continue;
    const kind = Math.random() < 0.3 ? 'peach' : 'willow';
    plantTree(kind, x, z, (kind === 'willow' ? 0.85 : 0.72) + Math.random() * 0.42);
  }
});

/* —— ② 山体松柏群植（西峰秀色/武陵春色/狮子林/线法山），片植群植表现山石高耸 —— */
['xifengxiuse', 'wulingchunse', 'shizilin', 'xianfashan'].forEach((id) => {
  const p = spotPos[id];
  if (!p) return;
  ringPlant(p, 16, () => (Math.random() < 0.55 ? 'pine' : 'cypress'), 5, 20, 0.95, 1.6, 0.1, true);
});

/* —— ③ 纪念/寺庙/佛城：松柏成片，古树偏大（安佑宫/鸿慈永祜/正觉寺为重点）—— */
SCENES.forEach((s) => {
  const sp = classifyScene(s);
  const p = spotPos[s.id];
  if (!p) return;
  const isMem = sp.variant === 'memorial';
  const isTemple = sp.variant === 'temple' || sp.variant === 'fortress';
  if (isMem || isTemple) {
    const major = ['hongciyonghu', 'anyougong', 'zhengjuesi'].includes(s.id);
    ringPlant(p, major ? 22 : 12, () => (Math.random() < 0.5 ? 'pine' : 'cypress'),
      2.5, major ? 12 : 8, major ? 0.95 : 0.8, major ? 1.7 : 1.35, 0, true);
    if (major) ringPlant(p, 6, () => (Math.random() < 0.5 ? 'cypress' : 'pine'), 3, 10, 1.5, 2.0, 0, true);
  }
});
// 安佑宫/鸿慈永祜 南侧（+Z）大片松林，庄严肃穆；分植正殿中轴两侧（|dx|>15），
// 既成“南部松林”之势，又留正南中轴视廊，不遮挡正殿与御道。
['anyougong', 'hongciyonghu'].forEach((id) => {
  const p = spotPos[id];
  if (!p) return;
  for (let i = 0; i < 24; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = p.X + side * (15 + Math.random() * 18);
    const z = p.Z + 8 + Math.random() * 26;
    if (nearBuilding(x, z, 0) || inWater(x, z)) continue;
    plantTree(Math.random() < 0.6 ? 'pine' : 'cypress', x, z, 0.95 + Math.random() * 0.65);
  }
});

/* —— ④ 西洋楼：国槐骨干 + 柏/松规整行列（西洋楼景区推测国槐为骨干树种）—— */
SCENES.forEach((s) => {
  const sp = classifyScene(s);
  const p = spotPos[s.id];
  if (!p || sp.variant !== 'western') return;
  const major = ['haiyantang', 'xieqiqu', 'dashuifa', 'yuanyingguan'].includes(s.id);
  ringPlant(p, major ? 10 : 6, () => {
    const r = Math.random();
    return r < 0.6 ? 'locust' : (r < 0.82 ? 'cypress' : 'pine');
  }, 2.5, 8, 0.85, 1.4, 0, true);
});
// 西洋楼片区北侧（X 55–108 / Z -95–-80，殿宇后方）补国槐/柏作背景骨干林，避免在正南机位前景挡喷泉
for (let i = 0; i < 30; i++) {
  const x = 55 + Math.random() * 53;
  const z = -95 + Math.random() * 15;
  if (nearBuilding(x, z, 0.6) || inWater(x, z)) continue;
  const r = Math.random();
  plantTree(r < 0.55 ? 'locust' : (r < 0.8 ? 'cypress' : 'pine'), x, z, 0.9 + Math.random() * 0.6);
}

/* —— ⑤ 村落：桃/柳/槐（北远山村“万柳”水溪意象、杏花春馆、多稼如云）—— */
['beiyuanshancun', 'xinghuachunguan', 'duojiaruyun'].forEach((id) => {
  const p = spotPos[id];
  if (!p) return;
  ringPlant(p, 14, () => {
    const r = Math.random();
    return r < 0.3 ? 'peach' : (r < 0.7 ? 'willow' : 'locust');
  }, 3.2, 11, 0.78, 1.15, 0.2, true);
});

/* —— ⑥ 水畔/岛景点：岛上与岸畔补柳+桃（九洲清晏/蓬岛瑶台/海岳开襟等）—— */
const FRONT_OPEN_WATERSIDE = new Set(['yingshuilanxiang', 'zuoshilinliu']);
SCENES.forEach((s) => {
  const sp = classifyScene(s);
  const p = spotPos[s.id];
  if (!p || !['waterside', 'island'].includes(sp.variant)) return;
  ringPlant(p, 4, () => (Math.random() < 0.62 ? 'willow' : 'peach'), 2.8, 7, 0.72, 1.1, 0, FRONT_OPEN_WATERSIDE.has(s.id));
});

/* —— ⑦ 庭院：玉兰/海棠/丁香/梧桐/石榴精细孤植；碧桐书院专种梧桐 —— */
const COURT_VARIANTS = ['hall', 'garden', 'pavilion', 'library', 'theatre', 'cross'];
const COURT_PALETTE = ['magnolia', 'crabapple', 'lilac', 'phoenix', 'pomegranate', 'locust'];
SCENES.forEach((s) => {
  const sp = classifyScene(s);
  const p = spotPos[s.id];
  if (!p || !COURT_VARIANTS.includes(sp.variant)) return;
  const n = sp.variant === 'garden' ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2 + k * 2.3;
    if (Math.sin(a) > 0.55 && Math.abs(Math.cos(a)) < 0.83) continue; // 留正南中轴视廊
    const rr = avoidROf(p) + 2.6 + Math.random() * 2.6;
    const x = p.X + Math.cos(a) * rr, z = p.Z + Math.sin(a) * rr;
    if (nearBuilding(x, z, 0) || inWater(x, z)) continue;
    const kind = s.id === 'bitongshuyuan' ? 'phoenix'
      : COURT_PALETTE[(Math.random() * COURT_PALETTE.length) | 0];
    plantTree(kind, x, z, 0.65 + Math.random() * 0.35);
  }
});

/* —— ⑧ 背景杂树：近水偏柳桃、其余松柏/槐/阔叶，退离建筑与水面 —— */
function nearestWaterDist(x, z) {
  let d = Infinity;
  for (const wb of waterBodies) {
    const ex = (x - wb.x) / wb.sx, ez = (z - wb.z) / wb.sz;
    d = Math.min(d, Math.sqrt(ex * ex + ez * ez) - wb.r);
  }
  return d;
}
for (let i = 0; i < 120; i++) {
  const x = (Math.random() - 0.5) * 240;
  const z = (Math.random() - 0.5) * 200;
  if (nearBuilding(x, z, 1.2) || inWater(x, z)) continue;
  const dW = nearestWaterDist(x, z);
  let kind;
  if (dW < 12) kind = Math.random() < 0.55 ? 'willow' : 'peach';
  else {
    const r = Math.random();
    kind = r < 0.34 ? 'pine' : r < 0.5 ? 'cypress' : r < 0.72 ? 'locust' : r < 0.88 ? 'plane' : 'blossom';
  }
  plantTree(kind, x, z, 0.7 + Math.random() * 0.6);
}
for (let i = 0; i < 26; i++) {
  const r = makeRock(0.6 + Math.random() * 0.9);
  r.position.set((Math.random() - 0.5) * 220, 0.3, (Math.random() - 0.5) * 180);
  scene.add(r);
  addCircle(r.position.x, r.position.z, 0.7 * r.scale.x);
}

/* ---------- #87 外围皇家围墙 + 墙外林带（遮挡地面边缘、营造园林延伸感；纯视觉无碰撞，位于 world 边界外） ---------- */
const WALL_X = 120, WALL_Z = 97, WALL_H = 2.8, WALL_SEG = 24, WALL_CORNER = 5;
/* 沿轴铺院墙：axis='x' 时墙沿 X、fixed=z；axis='z' 时墙沿 Z、fixed=x。
   gates=[{at,half}] 在墙轴上开洞（门洞宽 2*half），墙段在门洞两侧整齐收头。纯视觉无碰撞。 */
function runWall(axis, fixed, range, gates = []) {
  const [a, b] = range;
  const holes = gates.map((g) => [Math.max(a, g.at - g.half), Math.min(b, g.at + g.half)])
    .filter((h) => h[1] > h[0] + 0.01).sort((p, q) => p[0] - q[0]);
  const spans = [];
  let cur = a;
  for (const [h0, h1] of holes) {
    if (h0 > cur + 0.01) spans.push([cur, h0]);
    cur = Math.max(cur, h1);
  }
  if (cur < b - 0.01) spans.push([cur, b]);
  for (const [s0, s1] of spans) {
    const total = s1 - s0;
    const n = Math.max(1, Math.round(total / WALL_SEG));
    const seg = total / n;
    for (let i = 0; i < n; i++) {
      const c = s0 + seg * (i + 0.5);
      const w = makeWall(seg, WALL_H);
      if (axis === 'x') { w.position.set(c, 0, fixed); w.rotation.y = 0; }
      else { w.position.set(fixed, 0, c); w.rotation.y = Math.PI / 2; }
      scene.add(markStatic(w)); // #115 静态合批（围墙段，纯视觉）
    }
  }
}
(function addBoundaryWall() {
  const hx = WALL_X - WALL_CORNER / 2; // 117.5
  const hz = WALL_Z - WALL_CORNER / 2; // 94.5
  // 南墙（z=+97，沿 X）：大宫门 x=-66（正大光明正南，官网标注“未开放”）
  runWall('x',  WALL_Z, [-hx, hx], [{ at: -66, half: 5.4 }]);
  // 北墙（z=-97）：无门
  runWall('x', -WALL_Z, [-hx, hx], []);
  // 西墙（x=-120，沿 Z）：藻园门 z=86（西南角）
  runWall('z', -WALL_X, [-hz, hz], [{ at: 86, half: 4.8 }]);
  // 东墙（x=+120，沿 Z）：东门 z=-72（方河/线法山东）、东侧门 z=-40（狮子林东）
  runWall('z',  WALL_X, [-hz, hz], [{ at: -72, half: 4.8 }, { at: -40, half: 4.8 }]);
  // 四角角楼（更楼）盖住两段墙的转角交接
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const t = makeCornerTower(WALL_CORNER, WALL_H);
    t.position.set(sx * WALL_X, 0, sz * WALL_Z);
    scene.add(markStatic(t)); // #115 静态合批（角楼）
  }
})();
// 墙外林带：环绕围墙外侧的高大乔木，遮挡空旷草地与地面边缘（纯视觉，不进碰撞）
(function addOuterForest() {
  let placed = 0, guard = 0;
  while (placed < 150 && guard < 3000) {
    guard++;
    const x = (Math.random() - 0.5) * 410; // ±205
    const z = (Math.random() - 0.5) * 340;  // ±170
    if (Math.abs(x) < 126 && Math.abs(z) < 103) continue; // 仅围墙外侧环带
    if (Math.abs(x) > 222 || Math.abs(z) > 182) continue; // 地面 460×380 内
    // #124 墙外林带以松柏常绿为基调，间杂国槐/阔叶与少量桃，形成深绿背景林
    const rk = Math.random();
    const kind = rk < 0.42 ? 'pine' : rk < 0.62 ? 'cypress' : rk < 0.82 ? 'locust' : rk < 0.92 ? 'plane' : 'peach';
    const t = makeTree(kind, 1.0 + Math.random() * 0.9);
    t.position.set(x, 0, z);
    t.rotation.y = Math.random() * Math.PI * 2;
    addTreeToChunk(t, x, z);
    placed++;
  }
})();

/* —— ⑨ 历史点名“苍松”点景（依用户给定考据，追加在①–⑧之后，不改变既有分区布局）：
 *  廓然大公（双鹤斋，北部大池园林）、海岳开襟（长春园圆岛，松柳相间）、
 *  含经堂（长春园中心大岛殿组外围）、凤麟洲东山（绮春园水洲）——
 *  这几景在形制分类上属湖景/岛/寝宫，常规分区以柳桃或庭院花树为主，此处补油松/侧柏/圆柏，
 *  还原“……廓然大公、月地云居，以及长春园的海岳开襟、含经堂，绮春园的凤麟洲东山、问月楼等处，
 *  也是种植苍松的典型区域”。月地云居为寺庙已由③覆盖；问月楼无独立景 id，其苍松意象由
 *  凤麟洲东山与月地云居一带松柏群就近承载。仍走 addTreeToChunk 合批、避让建筑水面、留正南中轴视廊。 —— */
[
  { id: 'kuorandagong', n: 14, rMin: 4, rMax: 14, sMin: 0.95, sMax: 1.5 },
  { id: 'haiyuekaijin', n: 12, rMin: 2, rMax: 8,  sMin: 0.9,  sMax: 1.45 },
  { id: 'hanjingtang',   n: 12, rMin: 4, rMax: 12, sMin: 0.9,  sMax: 1.4 },
  { id: 'fenglinzhou',  n: 14, rMin: 4, rMax: 14, sMin: 0.95, sMax: 1.5 }
].forEach((cfg) => {
  const p = spotPos[cfg.id];
  if (!p) return;
  ringPlant(p, cfg.n, () => (Math.random() < 0.6 ? 'pine' : 'cypress'),
    cfg.rMin, cfg.rMax, cfg.sMin, cfg.sMax, 0.2, true);
});

/* ============================================================================
 * #259/#260/#261 环境框架补强：内侧过渡林缘 / 河渠溪涧 / 背景岗阜
 * 原则：不移动既有锚点与建筑尺度；林缘/溪涧/岗阜均避让建筑与水面；
 * 岗阜为围墙外背景纯视觉件，不进碰撞盒与可站立地面分区，不抬升主地块。
 * ========================================================================== */

/* ① #259 围墙内侧过渡林缘：距墙 6–16m 环带，四面墙均衡分配，松柏基调 + 阔叶/桃点缀，避让建筑/水面/视廊 */
(function addInnerRimForest() {
  const rings = [
    { axis: 'x', fixed: 97,   a: -112, b: 112 },  // 南墙内侧
    { axis: 'x', fixed: -97,  a: -112, b: 112 },  // 北墙内侧
    { axis: 'z', fixed: -120, a: -88,  b: 88 },   // 西墙内侧
    { axis: 'z', fixed: 120,   a: -88,  b: 88 }    // 东墙内侧
  ];
  const perRing = 24; // 四面各补一轮，避免随机分配导致某面墙空荡
  rings.forEach((rg) => {
    let placed = 0, guard = 0;
    while (placed < perRing && guard < 1200) {
      guard++;
      const along = rg.a + Math.random() * (rg.b - rg.a);
      const off = 6 + Math.random() * 10;
      let x, z;
      if (rg.axis === 'x') { x = along; z = rg.fixed - Math.sign(rg.fixed) * off; }
      else { z = along; x = rg.fixed - Math.sign(rg.fixed) * off; }
      if (nearBuilding(x, z, 0.4) || inWater(x, z)) continue;
      const rk = Math.random();
      const kind = rk < 0.4 ? 'pine' : rk < 0.62 ? 'cypress' : rk < 0.84 ? 'locust' : rk < 0.93 ? 'plane' : 'peach';
      plantTree(kind, x, z, 0.85 + Math.random() * 0.6);
      placed++;
    }
  });
})();

/* ② #260 河渠溪涧：长春三湾（主湖/西湖湾/东湾）本为被大岛分割的连通水域，主湖椭圆已居中覆盖其间；
   穿岛补渠会压含经堂/淳化轩殿组，且平地地形下无溪涧落差，故不另造穿岛渠。既有 7 片湖水面成网，
   溪涧连通待后续地形起伏方案一并处理。 */

/* ③ #261 背景岗阜：围墙外林带后方缓丘土山，纯视觉，不进碰撞/地面分区；丘体加高、外缘坡脚圆盘缓坡过渡 */
(function addBackgroundHills() {
  const hills = [
    { x: -170, z: -120, r: 26, h: 5.2 }, { x: -150, z: 120, r: 22, h: 4.2 },
    { x: 170,  z: -128, r: 28, h: 5.6 }, { x: 160, z: 120, r: 24, h: 4.4 },
    { x: 0,    z: -150, r: 30, h: 5.0 }, { x: 0,   z: 148, r: 26, h: 4.0 }
  ];
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x6b7d52, roughness: 1 });
  const footMat = new THREE.MeshStandardMaterial({ color: 0x63774a, roughness: 1 });
  hills.forEach((h) => {
    const geo = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const v = 0.06 * Math.sin(pos.getX(i) * 7 + pos.getZ(i) * 5);
      pos.setY(i, pos.getY(i) + v);
    }
    geo.computeVertexNormals();
    const hill = new THREE.Mesh(geo, hillMat);
    hill.scale.set(h.r, h.h, h.r * 0.8);
    hill.position.set(h.x, 0, h.z);
    hill.receiveShadow = true;
    scene.add(markStatic(hill));
    // 坡脚缓坡圆盘：与主丘同色偏深，外缘压平弱化半球切面圆盘边界
    const foot = new THREE.Mesh(new THREE.CircleGeometry(h.r * 1.35, 28), footMat);
    foot.rotation.x = -Math.PI / 2;
    foot.position.set(h.x, 0.04, h.z); // #264 0.02→0.04：与主地面错开，避免共面 z-fighting
    foot.scale.set(1, 0.8, 1);
    scene.add(markStatic(foot));
    // 丘上错落栽松/柏，避让建筑水面
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2, rr = h.r * (0.2 + Math.random() * 0.4);
      const tx = h.x + Math.cos(a) * rr, tz = h.z + Math.sin(a) * rr;
      if (!nearBuilding(tx, tz, 0) && !inWater(tx, tz)) {
        plantTree(Math.random() < 0.6 ? 'pine' : 'cypress', tx, tz, 1.0 + Math.random() * 0.6);
      }
    }
  });
})();

/* ---------- #87b 宫门 / 三园分界 / 码头（依官网《圆明园导览图》定位；纯视觉，不进碰撞） ---------- */
function addGateLabel(name, x, z, y = 8.8) {
  const lb = makeLabelSprite(name);
  lb.position.set(x, y, z);
  scene.add(lb);
  labels.push(lb);
  labelMeta.push({ sprite: lb, X: x, Z: z, priority: 1 }); // #113 宫门标签次优先
}
// 六座宫门：外郭四门（大宫门/藻园门/东门/东侧门）+ 园内两门（长春园宫门/绮春园宫门）
const GATE_DEFS = [
  { name: '圆明园大宫门', x: -66, z: 97,  rot: 0,              s: 1.3 },
  { name: '藻园门',       x: -120, z: 86,  rot: -Math.PI / 2,  s: 1.05 },
  { name: '东门',         x: 120,  z: -72, rot: Math.PI / 2,   s: 1.05 },
  { name: '东侧门',       x: 120,  z: -40, rot: Math.PI / 2,   s: 0.95 },
  { name: '长春园宫门',   x: 92,   z: -8,  rot: 0,             s: 1.15 },
  { name: '绮春园宫门',   x: 99,   z: 78,  rot: 0,             s: 1.15 }
];
for (const g of GATE_DEFS) {
  const gate = makeGate(g.s, M.roofY);
  gate.position.set(g.x, 0, g.z);
  gate.rotation.y = g.rot;
  scene.add(markStatic(gate)); // #115 静态合批（宫门）
  addGateLabel(g.name, g.x, g.z);
}
// 三园分界墙：A 长春园(北)↔绮春园(南) 东西向 z=-8（长春园宫门在 x=92）；
// B 圆明园本园(西)↔绮春园(东) 南北向 x=43，与 A 在“三园交界”交汇
runWall('x', -8, [44, 120], [{ at: 92, half: 5.4 }]);
runWall('z', 43, [-8, 97], []);
// 三园交界牌坊（A/B 交汇枢纽，对应官网“三园交界”节点）
const jiaojie = makePaifang(1.7);
jiaojie.position.set(43, 0, -8);
scene.add(markStatic(jiaojie)); // #115 静态合批（三园交界牌坊）
addGateLabel('三园交界', 43, -8, 8.8);

// 临水码头（木栈桥 + 游船），贴主要湖岸，呼应官网观光船线路与码头图标。
// 码头局部 -z 为临水端；rot 使临水端朝向水面（西岸 -π/2、南岸 0、东岸 +π/2）。
const DOCK_DEFS = [
  { name: '福海码头',   x: -22.4, z: -18,   rot: -Math.PI / 2, ds: 1.2 },
  { name: '后湖码头',   x: -80.4, z: -22,   rot: -Math.PI / 2, ds: 1.2 },
  { name: '长春园码头', x: 72,    z: -19.8, rot: 0,            ds: 1.2 },
  { name: '绮春码头',   x: 94.8,  z: 30,    rot: Math.PI / 2,  ds: 1.2 }
];
for (const d of DOCK_DEFS) {
  const dock = makeDock(d.ds);
  dock.position.set(d.x, 0, d.z);
  dock.rotation.y = d.rot;
  scene.add(markStatic(dock)); // #115 静态合批（码头栈桥）
  const boat = makeBoat(1.05);
  // 码头临水端（局部 -z）半长 2.6*ds，船停在端外约 1.7m
  const off = 2.6 * d.ds + 1.7;
  const bx = d.x - off * Math.sin(d.rot);
  const bz = d.z - off * Math.cos(d.rot);
  boat.position.set(bx, 0.05, bz);
  boat.rotation.y = d.rot;
  scene.add(markStatic(boat)); // #115 静态合批（游船）
  addGateLabel(d.name, d.x, d.z, 4.2);
}

/* #86 绮春园遗址石桥（官网导览图：会心桥、残桥）。桥身沿局部 Z 轴，rot 使其横跨湖岸水际。 */
const BRIDGE_DEFS = [
  { name: '会心桥', x: 58, z: 12.6, rot: -2.13, len: 6.5, ds: 0.9 },
  { name: '残桥',   x: 74, z: 41, rot: -0.1,  len: 7.5, ds: 0.95 },
  // #88 v2 长春园湖中岛桥（官网导览图：长春桥十孔跨南长河接含经堂；玉玲珑馆—映清斋有桥相连；思永斋西堤桥）
  // #88c 长春桥移到中轴水隙：共享岛南缘 z=-25.5 与主湖南岸 z≈-20.5 在 x≈72 间有约5m水面，
  // 桥(72,-23)南北向（rot0，长轴沿Z）len9 跨 z-27.5..-18.5，北段登岛、南段接岸，桥身不再被岸线吞没。
  { name: '长春桥', x: 72, z: -23, rot: 0, len: 9, ds: 1.15 },  // 南缘河岸→含经堂共享大岛正中（中轴长桥）
  { name: '含经玉玲珑桥', x: 87, z: -36.5, rot: -0.33, len: 6, ds: 0.85 }, // 共享大岛东缘→玉玲珑馆岛
  { name: '玉玲珑映清桥', x: 101, z: -35.5, rot: 0.16, len: 7, ds: 0.85 }, // 玉玲珑馆岛→映清斋岛
  { name: '思永桥', x: 43, z: -29, rot: 1.09, len: 5, ds: 0.8 }     // 湖西堤→思永斋岛
];
for (const br of BRIDGE_DEFS) {
  const bridge = makeBridge(br.len, br.ds);
  bridge.position.set(br.x, 0.02, br.z);
  bridge.rotation.y = br.rot;
  scene.add(markStatic(bridge)); // #115 静态合批（石桥）
  addGateLabel(br.name, br.x, br.z, 3.4);
}

/* ---------- #66 草坪草簇（实例化，避让建筑/水面/台基/路径） ---------- */
/* 出生点（初始相机 (0,64,92) 前方约 3m ≈ (0,89)，面朝 -z）前方扇形预置簇生草丛斑块，
   玩家进入行走即可穿过成片草丛；其余斑块全园随机散布。斑块与全局草同一实例网格、同一倒伏交互。 */
const spawnGrassCenters = [];
for (let i = 0; i < 14; i++) {
  const ang = (Math.random() - 0.5) * 1.7;          // 相对 -z 行进方向 ±0.85rad
  const dist = 4 + Math.random() * 24;              // 出生点前方 4~28m
  spawnGrassCenters.push({ x: Math.sin(ang) * dist, z: 89 - Math.cos(ang) * dist, r: 2.3 + Math.random() * 0.9 });
}
const grassField = createGrassField({
  // #90 二轮精修：果岭式极短密绒面——草叶 3–6cm、每簇 12 叶，全局加密到 140000 簇，
  // 配合地面割草条纹纹理，远景为平整绒面、近景为细密短叶；另保留 58 个簇生斑块（每块 320 簇）
  // 作为玩家穿越时成片倒伏/拨开的“高草区”，兼顾高尔夫短草观感与 #73 穿越触感。
  // 内部按 20m 网格分块 InstancedMesh（视锥剔除 + 局部更新 + 增量上传），加密后仍流畅不晕。
  count: 140000, halfW: 138, halfD: 118,
  patchCount: 58, patchPer: 320, patchRadius: 2.8, patchCenters: spawnGrassCenters,
  canPlace: (x, z) => !blocked(x, z) && !nearBuilding(x, z, 0.8) && groundHeightAt(x, z) < 0.1 && !inShore(x, z) && !inPaving(x, z)
});
scene.add(grassField);
// #96 D1 GPU 草风动（共享材质一次注入，覆盖所有分块；与玩家穿越倒伏叠加）
const grassWindMat = (grassField.userData.chunks && grassField.userData.chunks[0]) ? grassField.userData.chunks[0].mesh.material : null;
if (grassWindMat) applyGrassWind(grassWindMat, { amp: 0.055 });
// #108 画质档位（自动/高/中/低）：像素比/阴影/Bloom/草密度/雨粒子，localStorage 记忆；控制台 __DEBUG.quality
const quality = createQualityManager({ renderer, scene, postFX, grassField, weather, sun });

/* ---------- #67 荷塘水生植物（荷叶/荷花/浮萍/莲藕，沿湖岸线与浅水区） ----------
   #124 应需求移除池塘边过高的芦苇/香蒲（1.5–2.2m，压石驳岸、显突兀），reed:0；
   低矮的荷叶/荷花/浮萍/莲藕保留，岸线整洁。 */
const aquaticPlants = createAquaticPlants(waterBodies, {
  inHole: inWaterHole,
  nearBuilding,
  lotus: 16, leaf: 50, reed: 0, duck: 280, root: 4
});
scene.add(aquaticPlants);

/* ---------- 清代人物 NPC（管家 / 丫鬟 / 伙计 / 游人，沿街往返走动干活） ---------- */
function inWater(x, z) {
  if (inWaterHole(x, z)) return false; // 岛上陆地/台基不算水域
  // 台基/岛基/铺地等可站立地面（gh>0.05）即使伸入水面椭圆也不算水域，
  // 与 blocked() 水面分支的放行保持一致（如九洲清晏后湖大岛的矩形岛基角部）。
  if (groundHeightAt(x, z) > 0.05) return false;
  return waterBodies.some((w) => {
    const ex = (x - w.x) / (w.r * w.sx), ez = (z - w.z) / (w.r * w.sz);
    return ex * ex + ez * ez < 0.9;
  });
}
/* 按景点形制分配清代角色：官员/伙计/宫女/游人/商贩/侍卫/孩童，形成生活群像 */
function pickRole(sp) {
  const r = Math.random();
  switch (sp.variant) {
    case 'memorial':
      return r < 0.45 ? 'official' : r < 0.8 ? 'attendant' : 'guard';
    case 'temple':
      return r < 0.55 ? 'attendant' : r < 0.8 ? 'guard' : 'guest';
    case 'western':
      // #269 西洋楼遗址区：游园者/护卫，不产商贩/孩童/宫女，避免市井叫卖穿帮遗址
      return r < 0.5 ? 'guest' : r < 0.8 ? 'attendant' : 'guard';
    case 'theatre':
      return r < 0.45 ? 'vendor' : r < 0.8 ? 'guest' : 'attendant';
    case 'village':
      return r < 0.38 ? 'attendant' : r < 0.66 ? 'child' : r < 0.88 ? 'vendor' : 'guest';
    case 'waterside':
    case 'island':
      return r < 0.6 ? 'lady' : 'guest';
    case 'fortress':
      return r < 0.7 ? 'guard' : 'attendant';
    case 'library':
      return r < 0.5 ? 'attendant' : 'guest';
    case 'mountain':
    case 'garden':
      return r < 0.4 ? 'attendant' : 'guest';
    default: // hall
      return r < 0.35 ? 'official' : r < 0.6 ? 'attendant' : r < 0.85 ? 'guest' : 'vendor';
  }
}
/* 角色 → 行为模式：侍卫站岗、商贩劳作、孩童奔跑、宫女/游人驻足观景、其余巡行 */
function behaviorFor(role, sp) {
  if (role === 'guard') return 'guard';
  if (role === 'vendor') return 'work';
  if (role === 'child') return 'play';
  if (role === 'lady') return 'browse';
  if (role === 'attendant') return ['village', 'temple', 'library'].includes(sp.variant) ? 'work' : 'patrol';
  if (role === 'official') return 'patrol';
  return Math.random() < 0.5 ? 'browse' : 'patrol';
}
const PEOPLE_SKIP_SUB = ['pond', 'hill', 'wall'];
const npcs = [];

function pickNpcTarget(home, r) {
  for (let t = 0; t < 8; t++) {
    const a = Math.random() * Math.PI * 2;
    const rr = r * (0.4 + Math.random() * 0.6);
    const x = home.X + Math.cos(a) * rr;
    const z = home.Z + Math.sin(a) * rr;
    // 避开水面、建筑中心与新增陈设碰撞盒（blocked 含建筑/陈设/树/水椭圆）
    if (!inWater(x, z) && !nearSpot(x, z, 1.6) && !blocked(x, z)) return { X: x, Z: z };
  }
  // 兜底：螺旋扩大搜索，避免 fallback 到可能落在殿身/陈设盒内的 home 中心
  for (let rad = r * 0.5; rad <= r + 4; rad += 0.8) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + rad;
      const x = home.X + Math.cos(a) * rad, z = home.Z + Math.sin(a) * rad;
      if (!inWater(x, z) && !nearSpot(x, z, 1.2) && !blocked(x, z)) return { X: x, Z: z };
    }
  }
  return { X: home.X, Z: home.Z };
}

/* #78 保证 NPC 出生/锚点开阔：pickNpcTarget 兜底可能返回殿身中心（blocked），
   逐级扩大半径螺旋搜索非碰撞/非水面/非景点中心的落点，避免“出生即在盒内”导致 inBad 与救援瞬移 */
function pickOpenSpawn(home, roam) {
  const s = pickNpcTarget(home, roam);
  if (!blocked(s.X, s.Z) && !inWater(s.X, s.Z)) return s;
  for (let r = roam + 2; r <= 16; r += 2) {
    for (let k = 0; k < 24; k++) {
      const a = Math.random() * Math.PI * 2;
      const x = home.X + Math.cos(a) * r, z = home.Z + Math.sin(a) * r;
      if (!blocked(x, z) && !inWater(x, z) && !nearSpot(x, z, 1.0)) return { X: x, Z: z };
    }
  }
  return s;
}

/* #78 为 NPC 生成以 center 为中心、按极角排序的闭合环形可行路线：
   每个航点在基准方向附近避障搜索，相邻边采样校验，保证沿环行走时不穿殿身/水面，
   让 NPC 沿明确路线持续运动（而非随机乱点、长时间呆站）。 */
function buildNpcRoute(center, radius, count) {
  // #78 统一走共享健壮闭合环生成（候选池 + 扇区选点 + 穿障边绕行插入 + 去重后绝不回退重复点），
  // 开阔度要求航点及周围 1.15m 八方向无碰撞/水面/景点中心，避免落在回廊/台基窄缝；
  // 密集小环（如 browse 3.2m）找不到足够开阔点时会自动扩大半径并补足 ≥2 个不同航点，根治同点冻结。
  const isFree = (x, z) => {
    if (blocked(x, z) || inWater(x, z) || nearSpot(x, z, 1.5)) return false;
    for (let k = 0; k < 8; k++) {
      const aa = (k / 8) * Math.PI * 2;
      const sx = x + Math.cos(aa) * 1.15, sz = z + Math.sin(aa) * 1.15;
      if (blocked(sx, sz) || inWater(sx, sz)) return false;
    }
    return true;
  };
  const arr = buildLoopRoute({ x: center.X, z: center.Z }, radius, count, isFree);
  return arr.map((p) => ({ X: p.x, Z: p.z }));
}
/* 沿闭合路线推进到下一航点；路线缺失时回退随机选点（兼容 guard/异常） */
function nextWaypoint(n) {
  if (n.route && n.route.length) {
    n.wpIndex = (n.wpIndex + 1) % n.route.length;
    return n.route[n.wpIndex];
  }
  return pickNpcTarget(n.home, n.roam || 4.5);
}

/* 解卡：NPC 出生/被挤入碰撞盒时，用共享 rescueNpc 由近及远推出（#78，限 4.5m 减少瞬移） */
function unstickNpc(n) {
  return rescueNpc(n, (x, z) => blocked(x, z) || inWater(x, z), 4.5);
}

/* #109 雨天躲雨：同一景点建筑共享一圈“檐下/台明可行走候选点”（按 sceneId 缓存，
   只在首次下雨时计算一次）。候选点取建筑中心外 2~8m、八方向邻域均可行走，
   且排除水面；blocked 已含 PLAYER_R 膨胀并放行台基/岛基，故落点贴近墙根即檐下/廊下。 */
const shelterRingCache = new Map();
function shelterRing(n) {
  if (shelterRingCache.has(n.sceneId)) return shelterRingCache.get(n.sceneId);
  const h = n.home, arr = [];
  for (let rad = 2.0; rad <= 8.0; rad += 0.8) {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + rad * 0.31;
      const x = h.X + Math.cos(a) * rad, z = h.Z + Math.sin(a) * rad;
      if (blocked(x, z) || inWater(x, z)) continue;
      let clear = true;
      for (let q = 0; q < 8; q++) {
        const aa = (q / 8) * Math.PI * 2;
        if (blocked(x + Math.cos(aa) * 0.9, z + Math.sin(aa) * 0.9)) { clear = false; break; }
      }
      if (clear) arr.push({ X: x, Z: z, rad });
    }
  }
  shelterRingCache.set(n.sceneId, arr);
  return arr;
}
/* 为单个 NPC 选躲雨落点：兼顾“离当前位置近”和“贴近建筑檐下”；
   候选为空（临水/密集院落）时回退到其锚点或开阔出生点，保证永不返回非法点。 */
function pickShelterPoint(n) {
  const p = n.g.position;
  let best = null, bs = Infinity;
  for (const c of shelterRing(n)) {
    const d = Math.hypot(c.X - p.x, c.Z - p.z);
    const score = d + c.rad * 0.8;
    if (score < bs) { bs = score; best = c; }
  }
  if (best) return { X: best.X, Z: best.Z };
  if (n.anchor && !blocked(n.anchor.X, n.anchor.Z) && !inWater(n.anchor.X, n.anchor.Z)) {
    return { X: n.anchor.X, Z: n.anchor.Z };
  }
  return pickOpenSpawn(n.home, n.roam || 4.5);
}

/* #78 glb 精模碰撞盒异步加入后的校正（对齐 tour）：
   1) 身处新盒/水面的 NPC 用渐进脱困（近距小挪、远距跨帧走出，不做单帧大跳）；
   2) 路线任一航点落入新碰撞盒/水面，则围绕开阔出生点重建闭合环线并重设最近航点。幂等。 */
function reconcileGardenNpcs() {
  if (!npcs || !npcs.length) return;
  const isB = (x, z) => blocked(x, z) || inWater(x, z);
  for (const n of npcs) {
    const p = n.g.position;
    if (isB(p.x, p.z)) startRescue(n, isB, 14, 2.2);
    if (n.route && n.route.length && n.route.some((w) => isB(w.X, w.Z))) {
      const center = n.start || pickOpenSpawn(n.home, n.roam || 4.5);
      const rr = n.behavior === 'work' ? 1.7 : n.behavior === 'play' ? 3.0
        : n.behavior === 'browse' ? 3.2 : Math.max(6, (n.roam || 4.5) + 1.5);
      const cnt = n.behavior === 'work' ? 3 : n.behavior === 'play' ? 4 : n.behavior === 'browse' ? 4 : 5;
      const routeOk = (r) => r.length >= 2 && r.every((w) => !blocked(w.X, w.Z) && !inWater(w.X, w.Z));
      let route = buildNpcRoute(center, rr, cnt);
      if (!routeOk(route)) route = buildNpcRoute(center, Math.max(8, (n.roam || 4.5) + 2), 5);
      if (!routeOk(route)) {
        const b2 = pickOpenSpawn(center, Math.max(6, n.roam || 4.5));
        route = [{ X: center.X, Z: center.Z }, { X: b2.X, Z: b2.Z }];
      }
      n.route = route;
      let best = 0, bd = Infinity;
      route.forEach((w, k) => { const d = Math.hypot(w.X - p.x, w.Z - p.z); if (d < bd) { bd = d; best = k; } });
      n.wpIndex = best;
      n.target = route[best];
      n.state = 'idle'; n.wait = 0.4;
    }
  }
}

async function spawnNpcs() {
  await waitNpcGlbReady();
SCENES.forEach((s) => {
  const p = spotPos[s.id];
  const sp = classifyScene(s);
  if (sp.variant === 'western' && PEOPLE_SKIP_SUB.includes(sp.westSub)) return;
  // 祖庙/戏台/村落多一人，营造热闹生活气；其余 1 人
  const crowd = ['memorial', 'theatre', 'village'].includes(sp.variant) ? 2 : 1;
  const roam = ['village', 'mountain', 'garden'].includes(sp.variant) ? 6.5 : 4.5;
  for (let i = 0; i < crowd; i++) {
    const home = { X: p.X, Z: p.Z };
    const start = pickOpenSpawn(home, roam); // #78 出生点必须开阔，避免落在殿身盒/水面内
    const role = pickRole(sp);
    const behavior = behaviorFor(role, sp);
    const person = makePerson(role);
    person.position.set(start.X, groundHeightAt(start.X, start.Z), start.Z);
    person.rotation.y = Math.random() * Math.PI * 2;
    scene.add(person);
    // 站岗/劳作的固定锚点：出生点附近找一个无碰撞点（可在台明/月台）
    const anchor = (behavior === 'guard' || behavior === 'work') ? pickOpenSpawn(home, 3.2) : null;
    const speed = role === 'child' ? 2.4 + Math.random() * 0.8
      : role === 'official' ? 0.95 + Math.random() * 0.3
      : role === 'guard' ? 0
      : 1.05 + Math.random() * 0.7;
    // #78 为非站岗 NPC 生成闭合环形路线（按行为决定中心/半径/点数），沿明确路线持续运动
    let route = [], wpIndex = 0;
    if (behavior !== 'guard') {
      // #78 路线围绕“开阔出生点/劳作锚点”而非殿身中心 home 生成，避免密集院落环带全是碰撞盒导致单点/穿障
      const rc = behavior === 'work' ? (anchor || start) : start;
      // #78 巡行环半径取 roam+1.5（至少 6m），让航点落在建筑外围开阔甬道/广场，避开回廊台基窄缝
      const rr = behavior === 'work' ? 1.7 : behavior === 'play' ? 3.0 : behavior === 'browse' ? 3.2 : Math.max(6, roam + 1.5);
      const cnt = behavior === 'work' ? 3 : behavior === 'play' ? 4 : behavior === 'browse' ? 4 : (5 + Math.floor(Math.random() * 2));
      route = buildNpcRoute(rc, rr, cnt);
      // #78 极端密集区双保险：路线过短(<2)或含 blocked/水面航点时，围绕开阔出生点用更大巡逻环重建；
      // 仍失败则用两个开阔点往返，保证每条路线都由可行走航点组成（验收 badWp/adjDup 归零）
      const routeOk = (r) => r.length >= 2 && r.every((w) => !blocked(w.X, w.Z) && !inWater(w.X, w.Z));
      if (!routeOk(route)) {
        route = buildNpcRoute(start, Math.max(8, roam + 2), 5);
      }
      if (!routeOk(route)) {
        const b2 = pickOpenSpawn(start, Math.max(6, roam));
        route = [{ X: start.X, Z: start.Z }, { X: b2.X, Z: b2.Z }];
      }
      let best = 0, bd = Infinity;
      route.forEach((w, i) => { const d = Math.hypot(w.X - start.X, w.Z - start.Z); if (d < bd) { bd = d; best = i; } });
      // #78 wpIndex 始终等于当前 target 航点索引：首次即走向离出生点最近的航点，
      // 到达后 nextWaypoint 直接推进到下一点（修复旧版 best-1 导致到点后多停一个 idle 周期）
      wpIndex = best;
    }
    npcs.push({
      g: person, home, start, role, sceneId: s.id, variant: sp.variant, behavior,
      anchor: anchor || { X: start.X, Z: start.Z },
      route, wpIndex,
      target: route.length ? route[wpIndex] : pickOpenSpawn(home, roam),
      state: behavior === 'guard' ? 'guard' : 'idle',
      wait: 0.6 + Math.random() * 1.6, // #78 初始短停，尽快进入路线运动
      speed, roam, t: Math.random() * 10,
      pose: behavior === 'guard' ? 'guard' : 'stand',
      stuck: 0, lookAtPlayer: false, bubbleT: 2 + Math.random() * 6,
      faceYaw: person.rotation.y, _bubble: null
    });
  }
});
}
spawnNpcs();

/* ---------- NPC 行为树：站岗/劳作/奔跑/观景/巡行 + 碰撞避让 + 玩家视线 ---------- */

/* NPC 分轴碰撞移动：撞建筑/陈设/水面则该轴回退，累计卡住时间用于重选目标 */
function npcMove(n, vx, vz, dt) {
  // #78 统一走共享健壮移动：分轴碰撞 + 撞障绕行 + 按实际位移计 stuck（isBlocked 用本页 blocked）
  return moveNpc(n, vx, vz, dt, blocked);
}

/* NPC 之间软分离，避免重叠扎堆（O(n²)，n≈80 可接受） */
function separateNpcs() {
  const minD = 0.72;
  for (let i = 0; i < npcs.length; i++) {
    const a = npcs[i].g.position;
    for (let j = i + 1; j < npcs.length; j++) {
      const b = npcs[j].g.position;
      const dx = a.x - b.x, dz = a.z - b.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 1e-4 && d2 < minD * minD) {
        const d = Math.sqrt(d2), push = (minD - d) / 2, ux = dx / d, uz = dz / d;
        const ax = a.x + ux * push, az = a.z + uz * push;
        if (!blocked(ax, az)) { a.x = ax; a.z = az; }
        const bx = b.x - ux * push, bz = b.z - uz * push;
        if (!blocked(bx, bz)) { b.x = bx; b.z = bz; }
      }
    }
  }
}

/* 商贩吆喝气泡（canvas sprite 池，头顶短暂显示） */
const BUBBLE_LINES = ['热茶——滚烫的热茶！', '糖葫芦——又甜又酸！', '刚出锅的包子嘞——', '桂花糕——香甜软糯！', '绣花帕子，瞧一瞧！', '卖花嘞——新鲜的花！', '热汤面——', '新鲜果子嘞！'];
// #269 遗址/庙宇/祖庙/堡垒/书院/山景片区不弹市井小吃叫卖（双保险：角色分配已规避 vendor）
const NO_BUBBLE_VARIANTS = ['western', 'temple', 'memorial', 'fortress', 'library', 'mountain'];
const bubblePool = [];
function getBubble() {
  let b = bubblePool.find((x) => !x.sp.visible);
  if (b) return b;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 96;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(3.4, 1.28, 1);
  sp.visible = false;
  scene.add(sp);
  b = { sp, cv, ctx: cv.getContext('2d'), tex, life: 0 };
  bubblePool.push(b);
  return b;
}
function showBubble(n, text) {
  const b = getBubble();
  const ctx = b.ctx;
  ctx.clearRect(0, 0, 256, 96);
  ctx.fillStyle = 'rgba(255,250,238,0.96)';
  ctx.strokeStyle = '#a83a2c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 14, 240, 68, 18);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5a2a1e';
  ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 49);
  b.tex.needsUpdate = true;
  b.sp.visible = true;
  b.sp.material.opacity = 1;
  b.life = 2.6;
  b.sp.position.set(n.g.position.x, 2.15, n.g.position.z);
  n._bubble = b;
}
function updateBubbles(dt) {
  for (const b of bubblePool) {
    if (!b.sp.visible) continue;
    b.life -= dt;
    if (b.life <= 0) { b.sp.visible = false; continue; }
    b.sp.material.opacity = Math.min(1, b.life / 0.5);
  }
}

/* NPC 行为树主循环 */
function updateNpcs(dt) {
  const px = playerState.pos.x, pz = playerState.pos.z;
  const rainAmt = (weather && typeof weather.rainLevel === 'number') ? weather.rainLevel : 0; // #109
  for (const n of npcs) {
    n.t += dt;
    // 探针锁定：测试取景用，不移动、不被行为覆写，固定 stand 姿态（业务运行不置位）
    if (n.g.userData._probeLock) {
      n.pose = 'stand';
      animatePerson(n.g, 'stand', n.t, dt);
      continue;
    }
    const p = n.g.position;
    const dPlayer = Math.hypot(px - p.x, pz - p.z);
    const isB = (x, z) => blocked(x, z) || inWater(x, z);

    // #78 渐进脱困优先：glb 异步盒/被挤入后，朝脱困目标快步走出（跨帧、受速度限制，无单帧瞬移）
    if (n._rescue) {
      const moved = stepRescue(n, isB, dt, n.speed);
      n.pose = 'walk';
      if (moved) n.g.rotation.y = dampAngle(n.g.rotation.y, Math.atan2(n._rescue.x - p.x, n._rescue.z - p.z), 10, dt);
      animatePerson(n.g, 'walk', n.t);
      continue;
    }

    // 正在与玩家对话：原地停留并面向玩家（最高优先）
    if (typeof gp !== 'undefined' && gp && gp.talkingNpc === n) {
      n.pose = 'stand';
      n.g.rotation.y = Math.atan2(px - p.x, pz - p.z);
      animatePerson(n.g, 'stand', n.t);
      continue;
    }

    // 玩家靠近：视线跟随；过近时停下让路（玩家可绕行，NPC 不与玩家硬碰撞）
    n.lookAtPlayer = dPlayer < 5.5;
    const yieldToPlayer = dPlayer < 1.7;

    // #109 雨天躲雨：雨势明显（>0.55，迟滞阈值避免临界抖动）时，非侍卫 NPC 就近到所属
    // 建筑檐下/台明避雨；雨停后清除躲雨状态并回到常规行为。侍卫在岗不动（锚点本就在檐下）。
    const wantShelter = rainAmt > 0.55 && n.behavior !== 'guard';
    if (wantShelter && !n._shelter) n._shelter = pickShelterPoint(n);
    if (!wantShelter && n._shelter) {
      n._shelter = null;
      n.state = 'idle'; n.wait = 0.5 + Math.random() * 0.9;
    }

    if (n._shelter) {
      // 檐下避雨：快步前往落点，到点拢袖缩身伫立（shelter 姿态），面向所属建筑
      const s = n._shelter;
      if (blocked(s.X, s.Z) || inWater(s.X, s.Z)) {
        n._shelter = null; n.pose = 'stand'; // 落点因异步 glb 碰撞盒失效：下帧重选
      } else {
        const sdx = s.X - p.x, sdz = s.Z - p.z, sdist = Math.hypot(sdx, sdz);
        if (sdist > 0.55) {
          n.pose = 'walk';
          if (!yieldToPlayer) {
            if (npcMove(n, sdx / sdist * n.speed * 1.25, sdz / sdist * n.speed * 1.25, dt)) {
              n.g.rotation.y = dampAngle(n.g.rotation.y, Math.atan2(sdx, sdz), 12, dt);
            }
          } else { n.pose = 'stand'; }
        } else {
          n.pose = 'shelter';
          n.g.rotation.y = dampAngle(n.g.rotation.y, Math.atan2(n.home.X - p.x, n.home.Z - p.z), 5, dt);
        }
      }
    } else if (n.behavior === 'guard') {
      // 站岗：固定锚点，玩家靠近时转身注视
      n.pose = 'guard';
      const targetYaw = n.lookAtPlayer ? Math.atan2(px - p.x, pz - p.z) : n.faceYaw;
      n.g.rotation.y = dampAngle(n.g.rotation.y, targetYaw, 8, dt);
    } else if (n.behavior === 'work') {
      // 劳作：沿锚点周围小环路线往返，到点做劳作姿态
      if (n.state === 'idle') {
        n.pose = 'work';
        n.wait -= dt;
        if (n.wait <= 0) { n.target = nextWaypoint(n); n.state = 'walk'; } // #78 沿劳作小环顺序走
      } else {
        const dx = n.target.X - p.x, dz = n.target.Z - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.35 || n.stuck > 0.8) {
          n.state = 'idle'; n.wait = n.stuck > 0.8 ? 0.25 : 1.8 + Math.random() * 1.6; n.pose = 'work';
        } else if (!yieldToPlayer) {
          n.pose = 'walk';
          if (npcMove(n, dx / dist * n.speed, dz / dist * n.speed, dt)) {
            n.g.rotation.y = dampAngle(n.g.rotation.y, Math.atan2(dx, dz), 10, dt);
          }
        } else { n.pose = 'work'; }
      }
      if (n.role === 'vendor' && !NO_BUBBLE_VARIANTS.includes(n.variant)) {
        n.bubbleT -= dt;
        if (n.bubbleT <= 0) {
          showBubble(n, BUBBLE_LINES[Math.floor(Math.random() * BUBBLE_LINES.length)]);
          n.bubbleT = 7 + Math.random() * 6;
        }
      }
    } else if (n.behavior === 'play') {
      // 孩童：沿家周围小环快速奔跑，短停
      if (n.state === 'idle') {
        n.pose = 'stand';
        n.wait -= dt;
        if (n.wait <= 0) { n.target = nextWaypoint(n); n.state = 'walk'; } // #78 沿小环奔跑
      } else {
        const dx = n.target.X - p.x, dz = n.target.Z - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.4 || n.stuck > 0.7) {
          n.state = 'idle'; n.wait = n.stuck > 0.7 ? 0.2 : 0.5 + Math.random() * 1.0; n.pose = 'stand';
        } else if (!yieldToPlayer) {
          n.pose = 'run';
          if (npcMove(n, dx / dist * n.speed, dz / dist * n.speed, dt)) {
            n.g.rotation.y = dampAngle(n.g.rotation.y, Math.atan2(dx, dz), 12, dt);
          }
        } else { n.pose = 'stand'; }
      }
    } else if (n.behavior === 'browse') {
      // 驻足观景：沿观景环依次走到观景点，停留较久并面向景点中心
      if (n.state === 'idle') {
        n.pose = 'stand';
        n.wait -= dt;
        if (n.wait <= 0) { n.target = nextWaypoint(n); n.state = 'walk'; } // #78 沿观景环依次驻足
      } else {
        const dx = n.target.X - p.x, dz = n.target.Z - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.4 || n.stuck > 0.8) {
          n.state = 'idle'; n.wait = n.stuck > 0.8 ? 0.25 : 2.6 + Math.random() * 2.4; n.pose = 'stand';
          n.faceYaw = Math.atan2(n.home.X - p.x, n.home.Z - p.z);
        } else if (!yieldToPlayer) {
          n.pose = 'walk';
          if (npcMove(n, dx / dist * n.speed * 0.7, dz / dist * n.speed * 0.7, dt)) {
            n.g.rotation.y = dampAngle(n.g.rotation.y, Math.atan2(dx, dz), 8, dt);
          }
        } else { n.pose = 'stand'; }
      }
    } else {
      // patrol 巡行/闲逛（官员/游人/伙计）：沿闭合环线顺序巡逻，到点短暂驻足后继续
      if (n.state === 'idle') {
        n.pose = 'stand';
        n.wait -= dt;
        if (n.wait <= 0) { n.target = nextWaypoint(n); n.state = 'walk'; } // #78 沿闭合环线顺序巡逻
      } else {
        const dx = n.target.X - p.x, dz = n.target.Z - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.4 || n.stuck > 0.9) {
          n.state = 'idle';
          n.wait = n.stuck > 0.9 ? 0.25 : 0.8 + Math.random() * 1.4; // #78 呆站由 2–5.5s 缩短到 0.8–2.2s
          n.pose = 'stand';
        } else if (!yieldToPlayer) {
          n.pose = 'walk';
          if (npcMove(n, dx / dist * n.speed, dz / dist * n.speed, dt)) {
            n.g.rotation.y = dampAngle(n.g.rotation.y, Math.atan2(dx, dz), 10, dt);
          }
        } else { n.pose = 'stand'; }
      }
    }

    animatePerson(n.g, n.pose, n.t);

    // 玩家靠近：头部转向玩家（覆盖动画内置的头部摆动）；程序化走 parts.head，GLB 走缓存 headBone
    if (n.lookAtPlayer) {
      const parts = n.g.userData.parts;
      const head = (parts && parts.head) || n.g.userData.headBone;
      if (head) {
        const worldYaw = Math.atan2(px - p.x, pz - p.z);
        let local = worldYaw - n.g.rotation.y;
        while (local > Math.PI) local -= Math.PI * 2;
        while (local < -Math.PI) local += Math.PI * 2;
        // 限制转颈幅度，避免整身已面向玩家后头部过度偏转
        local = THREE.MathUtils.clamp(local, -0.55, 0.55);
        head.rotation.y = damp(head.rotation.y, local, 12, dt);
      }
    }

    // 误入碰撞盒/水面（出生点/被挤/glb 异步盒）时渐进推出：近距小挪、远距跨帧走出，杜绝单帧瞬移；
    // 被建筑/陈设挡住卡住时主动绕障挪到附近可达点并跳到下一航点，避免窄缝原地空转（#78 路线鲁棒性）
    if (blocked(p.x, p.z) || inWater(p.x, p.z)) {
      const rr = startRescue(n, isB, 9, 2.2);
      if (rr === 'walking') {
        stepRescue(n, isB, dt, n.speed); // 本帧立即推进一次，后续由循环开头的 _rescue 分支继续
      } else if (rr === 'fail') {
        n.stuck = 0;
        if (n.route && n.route.length) n.target = nextWaypoint(n);
      }
    } else if (n.stuck > 0.55) {
      // 卡在障碍前（当前点并不在碰撞盒内）：只在 1.0m 内做朝目标方向的小幅侧移，
      // 避免大半径瞬间传送（maxStep 受控、视觉不跳变）；仍不通则放弃该航点、跳到下一航点，
      // 由 moveNpc 的绕障继续推进，保证 NPC 持续运动而非冻结（#78）
      let rescued = false;
      const tryFree = (x, z) => !blocked(x, z) && !inWater(x, z);
      const tx = n.target.X, tz = n.target.Z;
      const baseAng = Math.atan2(tz - p.z, tx - p.x);
      for (let rad = 0.3; rad <= 1.0 && !rescued; rad += 0.25) {
        for (let k = 0; k < 12; k++) {
          const a = baseAng + (k - 5.5) * 0.3;
          const x = p.x + Math.cos(a) * rad, z = p.z + Math.sin(a) * rad;
          if (tryFree(x, z)) {
            p.x = x; p.z = z; n.stuck = 0; rescued = true;
            if (n.route && n.route.length) n.target = nextWaypoint(n);
            break;
          }
        }
      }
      if (!rescued) { n.stuck = 0; if (n.route && n.route.length) n.target = nextWaypoint(n); }
    }

    // 脚下贴合台基/台阶高度（NPC 可自然上下台明，不陷地）
    const gh = groundHeightAt(p.x, p.z);
    p.y = damp(p.y, gh, 16, dt);

    // 吆喝气泡跟随头顶
    if (n._bubble && n._bubble.sp.visible) {
      n._bubble.sp.position.set(p.x, 2.15, p.z);
    }
  }
  separateNpcs();
  updateBubbles(dt);
}

/* ---------- 第三人称行走漫游（玩家角色 + 动作姿态） ---------- */
const walk = { active: false, speed: 7, runSpeed: 12 };
const camRay = new THREE.Raycaster(); // 第三人称相机防穿模射线
/* 相机碰撞射线：返回从 origin 沿 dir 到最近“大遮挡”（墙/屋顶/门/大台基）的距离；
   细柱/望柱等细长构件与脚下台基忽略，避免相机被细构件拉到贴脸。Infinity=无遮挡。 */
function camHitDistance(origin, dir, far) {
  camRay.set(origin, dir);
  camRay.far = far;
  const candidates = [];
  for (let i = 0; i < cameraBlockers.length; i++) {
    const b = cameraBlockers[i];
    const s = b.userData && b.userData._camSphere;
    if (s && camRay.ray.intersectsSphere(s)) candidates.push(b);
  }
  if (!candidates.length) return Infinity;
  const hits = camRay.intersectObjects(candidates, true);
  let nearest = Infinity;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    if (h.point.y < origin.y - 0.25) continue; // 脚下台基/地面不挡相机
    const ob = h.object;
    if (ob && ob.isMesh) {
      // 陈设（桌/缸/摊/井圈/香炉等）标记 noCamBlock：不参与相机拉近，避免矮大物件把相机拽到贴脸
      let noBlock = false;
      for (let p = ob; p; p = p.parent) {
        if (p.userData && p.userData.noCamBlock) { noBlock = true; break; }
      }
      if (noBlock) continue;
      const bb = new THREE.Box3().setFromObject(ob);
      const horiz = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
      const vert = bb.max.y - bb.min.y;
      if (horiz < 0.45 && vert > 1.2) continue; // 细柱/望柱不硬挡
    }
    if (h.distance < nearest) nearest = h.distance;
  }
  return nearest;
}
const keys = {};
let yaw = Math.atan2(camera.position.x, camera.position.z);
let pitch = 0.35;

// 玩家角色 avatar（行走漫游时代表操控者）：#232 换绑定完善、自带走跑待机 clip 的人形精模 StylizedChar
// （69 骨 / 待机·走·跑·跳·左右拳击·踢腿·挥手·趴地 等 14 动画；蒙皮权重完整，肢体动作可见）；
// stand/walk/run/jump/attack/wave/crawl/prone 按姿态状态机命中 clip，crouch 无专用动作由外层压扁 + idle 兜底。
// holder 承载位置/朝向/落地挤压，body 层承载呼吸起伏，精模根挂 body 下；骨骼动作由 mixer 按姿态状态机驱动。
const player = new THREE.Group();
scene.add(player);
const playerBody = new THREE.Group();
player.add(playerBody);
const playerAvatar = { root: null, body: null, ready: false, mixer: null, clips: {}, action: null, clipName: '', bones: {} };
gltfLoader.load('assets/models/poc/StylizedChar.glb?v=233', (gltf) => {
  const root = gltf.scene;
  normalizeToHeight(root, 1.7);
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      // #233-1 现代卡通配色 → 国风古装（仅改材质颜色，蒙皮/几何/动画不动）：朱红上衣 / 墨青下裳 / 皂黑靴 / 乌黑发
      // #235 五官提亮：肤色提亮健康、唇自然淡红、牙齿亮白；眉眼/瞳孔/舌不改
      const GF = {
        shirt_01: 0x9c3226, shorts_01: 0x1f2f38, boots_01: 0x33271f,
        brown_hair_01: 0x241a12, darkbrown_hair_01: 0x1a120c,
        skin: 0xffd2a8, lips: 0xc9725f, teeth: 0xf4f4f0,
      };
      mats.forEach((m) => {
        if (m && 'envMapIntensity' in m) m.envMapIntensity = 1.6;
        if (m && m.name) { const c = GF[m.name.toLowerCase()]; if (c != null) m.color.setHex(c); }
      });
    }
  });
  // #235 缓存带 morph 表情的面部网格（Face mesh 5 个 morph 目标）
  const faceMeshes = [];
  root.traverse((o) => { if (o.isMesh && o.morphTargetInfluences && o.morphTargetInfluences.length === 5) faceMeshes.push(o); });
  playerBody.add(root);
  const mixer = new THREE.AnimationMixer(root);
  const clips = {};
  gltf.animations.forEach((a) => { clips[(a.name || '').split('|').pop().toLowerCase()] = a; });
  playerAvatar.root = root; playerAvatar.body = playerBody;
  playerAvatar.mixer = mixer; playerAvatar.clips = clips; playerAvatar.ready = true;
  playerAvatar.faceMeshes = faceMeshes;
  // #233-3 蹲姿屈腿：缓存新模型髋/膝/踝骨节点（加载后节点名点号被去除：UpperLegL/LowerLegL/FootL 左右）
  const B = {};
  ['UpperLegL', 'LowerLegL', 'FootL', 'UpperLegR', 'LowerLegR', 'FootR'].forEach((n) => { B[n] = root.getObjectByName(n); });
  playerAvatar.bones = B;
  mixers.push(mixer);
}, undefined, (err) => console.warn('[#211] 主角带骨角色加载失败', err));
const playerState = {
  pos: new THREE.Vector3(camera.position.x, 0, camera.position.z),
  vel: new THREE.Vector3(),          // 水平速度（加速度/阻尼模型）
  vy: 0, grounded: true, prone: false, crawl: false, attackT: 0, pose: 'stand',
  groundY: 0,                        // 当前脚下地面高度（台基/台阶）
  faceYaw: 0,                        // 角色当前朝向（平滑转向）
  camDistCur: 4.6,                   // 相机当前距离（防穿模平滑）
  camTargetCur: new THREE.Vector3(), // 相机目标点（平滑）
  landT: 0,                          // 落地压缩计时
  landCount: 0,                      // 落地次数（自检/统计）
  camShake: 0                        // 落地相机震动强度
};

/* 移动端触屏控件：摇杆移动 + 跳/趴/爬/打按钮 */
const touch = createTouchControls({
  onJump: () => {
    if (walk.active && playerState.grounded && !playerState.prone && !playerState.crawl && !(gp && gp.inputBlocked())) {
      playerState.vy = 6.2; playerState.grounded = false;
    }
  },
  onToggleProne: () => {
    if (!walk.active || (gp && gp.inputBlocked())) return;
    playerState.prone = !playerState.prone;
    if (playerState.prone) playerState.crawl = false;
  },
  onToggleCrawl: () => {
    if (!walk.active || (gp && gp.inputBlocked())) return;
    playerState.crawl = !playerState.crawl;
    if (playerState.crawl) playerState.prone = false;
  },
  onAttack: () => {
    if (walk.active && playerState.grounded && !(gp && gp.inputBlocked())) playerState.attackT = 0.6;
  },
});

/* ---------- 游戏化体验层：HUD / 任务 / 打卡 / 对话 / 小地图 / 体力 / 音效 ---------- */
const gp = createGameplay({
  scene, camera, player, playerState, walk, keys, touch,
  colliders, spotPos, npcs, waterBodies,
  world: { minX: -118, maxX: 118, minZ: -95, maxZ: 95 },
  totalScenes: SCENES.length,
  getYaw: () => yaw,
  onOpenPanel: (id) => window.YMY.openPanel(window.YMY.byId(id)),
});
SCENES.forEach((s) => gp.addCheckin(s.id, s.name, spotPos[s.id].X, spotPos[s.id].Z));
npcs.forEach((n) => gp.addNpc(n, n.role || 'guest', n.sceneId));

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (!walk.active) return;
  if (gp.inputBlocked()) return; // 对话 / 引导遮罩期间屏蔽行走动作
  // 行走模式下空格归游戏（跳跃）：阻止浏览器把 Space 当作“点击当前聚焦按钮”。
  // 否则鼠标点过“行走漫游”后按钮保持焦点，按空格会在 keyup 再次触发该按钮、退出行走并
  // 把 player.visible 置 false，表现为“人物一跳起来就消失”。
  if (k === ' ') e.preventDefault();
  if (k === 'z') playerState.prone = !playerState.prone;
  if (k === 'x') { playerState.crawl = !playerState.crawl; if (playerState.crawl) playerState.prone = false; }
  if (k === 'f') playerState.attackT = 0.6;
  if (k === ' ' && playerState.grounded && !playerState.prone) {
    playerState.vy = 6.2; playerState.grounded = false;
  }
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

/* 视角拖拽：按 pointerId 跟踪，支持移动端左摇杆 + 右半屏视角双指；触屏灵敏度略高。
   downX/downT 在任何模式都记录，供 click 区分「点标记」与「拖视角」。 */
let lookPointerId = null, lookLastX = 0, lookLastY = 0;
let downX = 0, downY = 0, downT = 0;
function onPointerDown(e) {
  downX = e.clientX; downY = e.clientY; downT = performance.now();
  if (!walk.active) return;
  if (lookPointerId === null) {
    lookPointerId = e.pointerId;
    lookLastX = e.clientX; lookLastY = e.clientY;
  }
}
window.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', (e) => {
  if (!walk.active || e.pointerId !== lookPointerId) return;
  const sens = e.pointerType === 'touch' ? 0.0044 : 0.0032;
  yaw -= (e.clientX - lookLastX) * sens;
  pitch -= (e.clientY - lookLastY) * sens;
  // #170 俯仰放开：负 pitch 为相机压到角色脚下仰视看天（仰天），正 pitch 为拉高俯视；上限保留防穿模
  pitch = Math.max(-0.85, Math.min(1.1, pitch));
  lookLastX = e.clientX; lookLastY = e.clientY;
});
function endLook(e) { if (e.pointerId === lookPointerId) lookPointerId = null; }
window.addEventListener('pointerup', endLook);
window.addEventListener('pointercancel', endLook);

/* 外层整体姿态：蹲压缩、趴伏低；根节点 y 必须叠加地面高度（台基/台阶），
   不能写死 0，否则上台基后模型仍沉在台基里。scale/rotation 平滑过渡，落地有挤压。 */
function applyPose(g, pose, st, dt) {
  const landK = st.landT > 0 ? st.landT / 0.22 : 0; // 1→0
  const squashY = 1 - 0.16 * landK;
  const squashXZ = 1 + 0.1 * landK;
  const targetSY = (pose === 'crouch' ? 0.72 : 1) * squashY;
  // 俯卧的整体翻转与贴地抬升已移到 animatePerson 的 body 层（跟随朝向 yaw）；
  // 外层 g 只负责朝向 rotation.y、地面高度与落地挤压，故 rotation.x 始终平滑回 0。
  g.scale.x = damp(g.scale.x, squashXZ, 18, dt);
  g.scale.y = damp(g.scale.y, targetSY, 18, dt);
  g.scale.z = damp(g.scale.z, squashXZ, 18, dt);
  g.rotation.x = damp(g.rotation.x, 0, 16, dt);
  g.position.y = st.pos.y;
}

// #232 主角换绑定完善角色（StylizedChar）：自带 clip 归一化名 iddle/walk_cycle/run_cycle/
// jump/punch_l/punch_r/kick_l/kick_r/wave/falling/grag_on_ground/chating_01；骨骼由 mixer 驱动。
const AVATAR_CLIP = {
  stand: 'iddle', walk: 'walk_cycle', run: 'run_cycle', jump: 'jump', fall: 'falling',
  attack: 'punch_l', crouch: 'iddle', crawl: 'grag_on_ground', prone: 'grag_on_ground',
  wave: 'wave', greet: 'chating_01'
};
function applyAvatarAnim(st) {
  const av = playerAvatar;
  if (!av.mixer) return;
  const fallback = av.clips.iddle || av.clips[Object.keys(av.clips)[0]];
  const clip = av.clips[AVATAR_CLIP[st.pose] || 'iddle'] || fallback;
  if (!clip) return;
  if (av.clipName === clip.name) return;
  const next = av.mixer.clipAction(clip);
  if (av.action) { av.action.fadeOut(0.12); next.reset().fadeIn(0.12).play(); }
  else { next.reset().play(); }
  av.action = next; av.clipName = clip.name;
}

// #233-3 蹲姿程序化屈腿：新模型髋/膝/踝屈曲轴均为局部 Z（探针逐轴判定：X=扭转、Y=外展、Z=屈伸），左右镜像反号；rest 为首帧 idle 基准角。
const CROUCH_POSE = {
  UpperLegL:  { axis: 'z', d:  0.55 },
  LowerLegL:  { axis: 'z', d: -0.75 },
  FootL:      { axis: 'z', d:  0.18 },
  UpperLegR:  { axis: 'z', d: -0.55 },
  LowerLegR:  { axis: 'z', d:  0.75 },
  FootR:      { axis: 'z', d: -0.18 },
};
function applyCrouchBones(st, dt) {
  const b = playerAvatar.bones;
  if (!b['UpperLegL']) return;
  if (!playerAvatar.restPose) {
    playerAvatar.restPose = {};
    for (const n of Object.keys(CROUCH_POSE)) {
      const cfg = CROUCH_POSE[n];
      playerAvatar.restPose[n] = b[n].rotation[cfg.axis];
    }
  }
  if (st.pose !== 'crouch') return; // 非蹲姿交回 mixer，不干预腿骨
  const k = 1 - Math.exp(-24 * dt);
  for (const [name, cfg] of Object.entries(CROUCH_POSE)) {
    const node = b[name];
    if (!node) continue;
    const target = playerAvatar.restPose[name] + cfg.d;
    node.rotation[cfg.axis] += (target - node.rotation[cfg.axis]) * k;
  }
}

// #235 面部 morph 表情：模型自带 5 个形态（0 中性露齿 / 1 生气 / 2 困倦 / 3 惊讶 / 4 紧张），无上扬微笑 morph。
// 常态友善姿态挂 0 号轻露齿表情，攻击/坠落/趴爬等激烈窘迫姿态归 0；权重逐帧阻尼平滑过渡，避免表情瞬切。
const FACE_SMILE_INDEX = 0;
const FACE_FRIENDLY = new Set(['stand', 'walk', 'run', 'crouch', 'wave', 'greet']);
function applyFaceMorph(st, dt) {
  const av = playerAvatar;
  if (!av.faceMeshes || !av.faceMeshes.length) return;
  const target = FACE_FRIENDLY.has(st.pose) ? 0.55 : 0;
  const k = 1 - Math.exp(-10 * dt);
  av.faceMeshes.forEach((mesh) => {
    mesh.morphTargetInfluences.forEach((_, i) => {
      const cur = mesh.morphTargetInfluences[i];
      const t = i === FACE_SMILE_INDEX ? target : 0;
      mesh.morphTargetInfluences[i] = cur + (t - cur) * k;
    });
  });
}

// #188 带骨角色由骨骼驱动四肢与步态；body 包层只保留待机呼吸微起伏，平滑回正，避免与骨骼叠加穿模。
function animatePlayerAvatar(body, st, dt) {
  const t = st.t || 0;
  const py = st.pose === 'stand' ? Math.sin(t * 1.7) * 0.015 : 0;
  const k = 1 - Math.exp(-16 * dt);
  body.position.y += (py - body.position.y) * k;
  body.rotation.x += (0 - body.rotation.x) * k;
  body.rotation.y += (0 - body.rotation.y) * k;
  body.rotation.z += (0 - body.rotation.z) * k;
}

function updateWalk(dt) {
  const st = playerState;
  const blockedInput = gp.inputBlocked();
  let ix = 0, iz = 0;
  if (!blockedInput) {
    if (keys['w'] || keys['arrowup']) iz += 1;
    if (keys['s'] || keys['arrowdown']) iz -= 1;
    if (keys['a'] || keys['arrowleft']) ix -= 1;
    if (keys['d'] || keys['arrowright']) ix += 1;
    const tm = touch.getMove();
    // 摇杆死区，避免轻推漂移
    let tx = tm.x, tz = tm.z;
    if (Math.hypot(tx, tz) < 0.14) { tx = 0; tz = 0; }
    ix += tx; iz += tz;
  }
  ix = Math.max(-1, Math.min(1, ix));
  iz = Math.max(-1, Math.min(1, iz));

  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const move = new THREE.Vector3().addScaledVector(forward, iz).addScaledVector(right, ix);
  const hasInput = move.lengthSq() > 0.0001;
  if (hasInput) move.normalize();

  const sprint = keys['shift'] && !st.prone && !st.crawl && gp.canSprint();
  let speed = walk.speed;
  if (st.prone) speed = 3.5;
  else if (st.crawl) speed = 2.2;
  else if (st.attackT > 0) speed = 3;
  else if (sprint) speed = walk.runSpeed;

  // —— 加速度 / 阻尼：起步与停步平滑过渡（和平精英式手感）——
  const tvx = hasInput ? move.x * speed : 0;
  const tvz = hasInput ? move.z * speed : 0;
  const resp = hasInput ? 15 : 19;
  const kVel = 1 - Math.exp(-resp * dt);
  st.vel.x += (tvx - st.vel.x) * kVel;
  st.vel.z += (tvz - st.vel.z) * kVel;
  if (!hasInput && Math.hypot(st.vel.x, st.vel.z) < 0.06) st.vel.set(0, 0, 0);

  // —— 分轴碰撞位移（撞墙该轴速度清零，可贴墙滑动）——
  const nx = Math.max(-118, Math.min(118, st.pos.x + st.vel.x * dt));
  if (!blocked(nx, st.pos.z)) st.pos.x = nx; else st.vel.x = 0;
  const nz = Math.max(-95, Math.min(95, st.pos.z + st.vel.z * dt));
  if (!blocked(st.pos.x, nz)) st.pos.z = nz; else st.vel.z = 0;

  // —— 地面高度（台基/台阶）与垂直运动 ——
  const gh = groundHeightAt(st.pos.x, st.pos.z);
  if (!st.grounded) {
    st.vy -= 18 * dt;
    st.pos.y += st.vy * dt;
    if (st.vy <= 0 && st.pos.y <= gh) {
      const impact = -st.vy;
      st.pos.y = gh; st.vy = 0; st.grounded = true;
      st.landT = 0.22;
      st.landCount = (st.landCount || 0) + 1;
      st.camShake = Math.min(0.16, 0.04 + impact * 0.018);
      try { gp.playSfx('land', impact); } catch (_) {}
    }
  } else {
    const dy = gh - st.pos.y;
    if (dy > 0.001) {
      // 上台基/台阶：快速平滑抬升（自动台阶吸附）
      st.pos.y = damp(st.pos.y, gh, 20, dt);
      if (gh - st.pos.y < 0.02) st.pos.y = gh;
    } else if (dy < -0.35) {
      // 走出高台基边缘：转为重力下落，避免悬空
      st.grounded = false; st.vy = 0;
    } else if (dy < -0.001) {
      // 下小台阶：平滑落下
      st.pos.y = damp(st.pos.y, gh, 22, dt);
      if (st.pos.y - gh < 0.02) st.pos.y = gh;
    }
  }
  st.groundY = gh;
  if (st.landT > 0) st.landT = Math.max(0, st.landT - dt);
  if (st.attackT > 0) { st.attackT -= dt; if (st.attackT < 0) st.attackT = 0; }

  const speedH = Math.hypot(st.vel.x, st.vel.z);

  // —— 姿态判定 ——
  const crouch = keys['c'] && st.grounded && !st.prone && !st.crawl;
  if (st.prone) st.pose = 'prone';
  else if (!st.grounded) st.pose = st.vy > 0 ? 'jump' : 'fall';
  else if (st.attackT > 0) st.pose = 'attack';
  else if (st.crawl) st.pose = 'crawl';
  else if (crouch) st.pose = 'crouch';
  else if (speedH > 0.6) st.pose = sprint ? 'run' : 'walk';
  else st.pose = 'stand';
  // 探针/调试钩子：注入 forcePose 强制姿态（无注入不干预状态机）
  if (window.__DEBUG && window.__DEBUG.forcePose) st.pose = window.__DEBUG.forcePose;

  // —— 角色朝向平滑转向（最短弧插值，避免瞬切）——
  if (speedH > 0.6) {
    const targetFace = Math.atan2(st.vel.x, st.vel.z);
    player.rotation.y = dampAngle(player.rotation.y, targetFace, 14, dt);
  }

  player.position.copy(st.pos);
  applyPose(player, st.pose, st, dt);
  st.t = (st.t || 0) + dt;
  animatePerson(player, st.pose, st.t, dt);
  animatePlayerAvatar(playerBody, st, dt);
  applyAvatarAnim(st);
  applyFaceMorph(st, dt);
  applyCrouchBones(st, dt);
  // 草丛穿越：玩家经过时附近草簇沿行进方向/向两侧倒伏拨开，离开后回弹
  if (grassField && grassField.updateGrass) grassField.updateGrass(player.position.x, player.position.z, dt);

  // —— 第三人称相机：目标点平滑 + 射线防穿模 + 距离阻尼 + 奔跑 FOV + 落地震动 ——
  const eyeH = st.pose === 'prone' ? 0.9 : st.pose === 'crawl' ? 0.85 : st.pose === 'crouch' ? 1.2 : 1.7;
  const camDistBase = st.pose === 'prone' ? 3.2 : 4.6;
  const camTarget = new THREE.Vector3(st.pos.x, st.pos.y + eyeH * 0.8, st.pos.z);
  st.camTargetCur.lerp(camTarget, 1 - Math.exp(-24 * dt));
  const tgt = st.camTargetCur;

  // —— 相机碰撞求解：沿身后方向找遮挡，距离硬约束绝不穿墙；空间局促时自动抬高俯视 ——
  const dirFromPitch = (p) => {
    const c = Math.cos(p), s = Math.sin(p);
    return new THREE.Vector3(-forward.x * c, s, -forward.z * c).normalize();
  };
  let effPitch = pitch;
  let finalHit = camHitDistance(tgt, dirFromPitch(effPitch), camDistBase + 0.6);
  let safeDist = camDistBase;
  if (finalHit !== Infinity) {
    safeDist = Math.min(camDistBase, Math.max(0.3, finalHit - 0.32));
    // 身后空间不足（<1.7m）：逐步抬高俯视，尝试越过檐口/墙，最多 3 次
    for (let it = 0; it < 3 && safeDist < 1.7 && effPitch < 1.12; it++) {
      effPitch = Math.min(1.12, effPitch + 0.24);
      const h2 = camHitDistance(tgt, dirFromPitch(effPitch), camDistBase + 0.6);
      if (h2 === Infinity) { safeDist = camDistBase; finalHit = Infinity; break; }
      const sd2 = Math.min(camDistBase, Math.max(0.3, h2 - 0.32));
      finalHit = h2;
      if (sd2 > safeDist) safeDist = sd2;
    }
  }
  const distLambda = safeDist < st.camDistCur ? 26 : 11; // 拉近快、拉远缓
  st.camDistCur = damp(st.camDistCur, safeDist, distLambda, dt);
  // 硬上限：实际相机距离不得超过最近遮挡面（留 0.12m 安全余量），防止平滑过渡帧穿墙黑屏
  const hardLimit = finalHit === Infinity ? camDistBase : Math.max(0.25, finalHit - 0.12);
  const useDist = Math.min(st.camDistCur, hardLimit);
  const camDir = dirFromPitch(effPitch);
  const camPos = tgt.clone().addScaledVector(camDir, useDist);
  const camGround = groundHeightAt(camPos.x, camPos.z);
  const groundMin = effPitch < 0 ? 0.15 : 0.55; // #170 仰视贴地时放低相机下限，保留朝天视角
  if (camPos.y < camGround + groundMin) camPos.y = camGround + groundMin;
  if (st.camShake > 0) {
    st.camShake = Math.max(0, st.camShake - dt * 0.85);
    const s = st.camShake;
    camPos.x += (Math.random() - 0.5) * s;
    camPos.y += (Math.random() - 0.5) * s;
    camPos.z += (Math.random() - 0.5) * s;
  }
  camera.position.copy(camPos);
  controls.target.copy(tgt);
  camera.lookAt(tgt);

  // 奔跑 FOV 微增，强化速度感
  const targetFov = (sprint && speedH > 1) ? 62 : 55;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = damp(camera.fov, targetFov, 8, dt);
    camera.updateProjectionMatrix();
  }
}

const btnMode = document.getElementById('btn-mode');
const walkHint = document.getElementById('walk-hint');
function setWalkMode(on) {
  walk.active = on;
  controls.enabled = !on;
  btnMode.textContent = on ? '● 行走漫游' : '○ 环绕观察';
  btnMode.classList.toggle('primary', on);
  walkHint.style.display = on ? 'block' : 'none';
  document.body.classList.toggle('walking', on); // 行走模式隐藏环绕专用 UI，避免与游戏 HUD 重叠
  labels.forEach((l) => { l.visible = !on; });
  player.visible = on;
  touch.setVisible(on);
  if (on) {
    btnMode.blur(); // 进入行走即移除按钮焦点，避免空格/回车误触“行走漫游”按钮而退出、隐藏玩家
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
    let px = camera.position.x + dir.x * 3, pz = camera.position.z + dir.z * 3;
    if (blocked(px, pz)) { px = camera.position.x; pz = camera.position.z; }
    const d = new THREE.Vector3(); camera.getWorldDirection(d);
    yaw = Math.atan2(d.x, d.z); pitch = 0.35;
    const gy = groundHeightAt(px, pz);
    playerState.pos.set(px, gy, pz);
    playerState.vel.set(0, 0, 0);
    playerState.vy = 0; playerState.grounded = true;
    playerState.groundY = gy;
    playerState.prone = false; playerState.crawl = false; playerState.attackT = 0;
    playerState.faceYaw = yaw;
    player.rotation.y = yaw;
    playerState.camDistCur = 4.6;
    playerState.camTargetCur.set(px, gy + 1.36, pz);
    playerState.landT = 0; playerState.camShake = 0;
    camera.fov = 55; camera.updateProjectionMatrix();
  } else {
    camera.fov = 55; camera.updateProjectionMatrix();
    lookPointerId = null;
  }
  gp.setWalkMode(on);
}
btnMode.addEventListener('click', () => setWalkMode(!walk.active));

/* ---------- 拾取 / 信息卡 ---------- */
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function pick(e) {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(pointer, camera);
  return ray.intersectObjects(hotTargets, false);
}
renderer.domElement.addEventListener('click', (e) => {
  // 拖拽转视角后松手也会触发 click，用位移/时长阈值区分「点标记」与「拖视角」
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moved > 7 || performance.now() - downT > 600) return;
  const hits = pick(e);
  if (hits.length) window.YMY.openPanel(window.YMY.byId(hits[0].object.userData.sceneId));
});
renderer.domElement.addEventListener('pointermove', (e) => {
  renderer.domElement.style.cursor = pick(e).length ? 'pointer' : 'grab';
});

/* ---------- 自动巡游 ---------- */
function spotStop(id) {
  const p = spotPos[id];
  return { pos: [p.X, 9, p.Z + 18], target: [p.X, 3, p.Z] };
}
const stops = [
  spotStop('zhengdaguangming'),
  spotStop('jiuzhou'),
  spotStop('shangxiatiantian'),
  spotStop('hongciyonghu'),
  { pos: [0, 70, 92], target: [0, 0, 0] }
];
let touring = false;
let stopIndex = 0;
let stopTimer = null;
const btnTour = document.getElementById('btn-tour');

function flyTo(stop) {
  const fromPos = camera.position.clone();
  const fromTgt = controls.target.clone();
  const toPos = new THREE.Vector3(...stop.pos);
  const toTgt = new THREE.Vector3(...stop.target);
  const t0 = performance.now();
  (function step(now) {
    const k = Math.min((now - t0) / 1400, 1);
    const e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(fromPos, toPos, e);
    controls.target.lerpVectors(fromTgt, toTgt, e);
    if (k < 1 && touring) requestAnimationFrame(step);
  })(t0);
}
function nextStop() { flyTo(stops[stopIndex % stops.length]); stopIndex++; }
btnTour.addEventListener('click', () => {
  touring = !touring;
  btnTour.textContent = touring ? '■ 停止巡游' : '▶ 自动巡游';
  if (touring) { nextStop(); stopTimer = setInterval(nextStop, 6000); }
  else { clearInterval(stopTimer); }
});

/* ---------- 机位预设 ---------- */
const presets = [
  { pos: [spotPos['zhengdaguangming'].X, 10, spotPos['zhengdaguangming'].Z + 19], target: [spotPos['zhengdaguangming'].X, 3, spotPos['zhengdaguangming'].Z] },
  { pos: [spotPos['jiuzhou'].X, 10, spotPos['jiuzhou'].Z + 19], target: [spotPos['jiuzhou'].X, 3, spotPos['jiuzhou'].Z] },
  { pos: [spotPos['shangxiatiantian'].X, 9, spotPos['shangxiatiantian'].Z + 18], target: [spotPos['shangxiatiantian'].X, 3, spotPos['shangxiatiantian'].Z] },
  { pos: [spotPos['hongciyonghu'].X, 10, spotPos['hongciyonghu'].Z + 18], target: [spotPos['hongciyonghu'].X, 3, spotPos['hongciyonghu'].Z] },
  { pos: [0, 70, 92], target: [0, 0, 0] }
];
function flyToPos(pos, target, dur = 1400) {
  const fromPos = camera.position.clone();
  const fromTgt = controls.target.clone();
  const toPos = new THREE.Vector3(...pos);
  const toTgt = new THREE.Vector3(...target);
  const t0 = performance.now();
  (function step(now) {
    const k = Math.min((now - t0) / dur, 1);
    const e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(fromPos, toPos, e);
    controls.target.lerpVectors(fromTgt, toTgt, e);
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}
document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = presets[Number(btn.dataset.preset)];
    flyToPos(p.pos, p.target);
  });
});

/* ---------- 纯净模式 ---------- */
const btnCinema = document.getElementById('btn-cinema');
function toggleCinema() {
  document.body.classList.toggle('cinema');
  btnCinema.textContent = document.body.classList.contains('cinema') ? '显示界面' : '隐藏界面';
}
btnCinema.addEventListener('click', toggleCinema);
window.addEventListener('keydown', (e) => { if (e.key === 'h' || e.key === 'H') toggleCinema(); });

/* ---------- 循环与自适应 ---------- */
window.__DEBUG = {
  freezeCamera: false, // 探针静态机位冻结：true 时主循环不再覆写相机位置/朝向
  scene, camera, controls, renderer, mixers, THREE, walk, spotPos, classifyScene, makePerson, dayNight, heroDisplay, heroPlants, heroDucks, playerAvatar,
  treeSlots, reservedSlots,
  postFX, weather, skyExtras, wildlife, grassWindMat, waterMats,
  quality,
  labelMeta, labels,
  player, playerState, animatePerson, applyAvatarAnim, applyFaceMorph, applyCrouchBones, npcs, touch, colliders, gp, grassField, waterBodies,
  keys, groundZones, cameraBlockers, groundHeightAt, blocked, inWater, nearBuilding, camHitDistance,
  unstickNpc, pickNpcTarget, updateNpcs, buildNpcRoute,
  getYaw: () => yaw, setYaw: (v) => { yaw = v; },
  setPitch: (v) => { pitch = v; },
};
/* ================= 氛围层（#65）：涟漪 / 游鱼 / 落英 / 飞鸟 / 炊烟 ================= */
let atmT = 0;

// 通用软圆点粒子材质：逐粒子大小 + 透明度；uniform 直接给 sRGB 数值，避免自定义 shader 色彩空间偏差
function makeDotMaterial(color, scale) {
  const r = ((color >> 16) & 255) / 255, g = ((color >> 8) & 255) / 255, b = (color & 255) / 255;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { uColor: { value: new THREE.Vector3(r, g, b) }, uScale: { value: scale } },
    vertexShader: [
      'attribute float aSize;',
      'attribute float aAlpha;',
      'varying float vAlpha;',
      'uniform float uScale;',
      'void main(){',
      '  vAlpha = aAlpha;',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  gl_PointSize = min(aSize * uScale / max(0.1, -mv.z), 80.0);',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'varying float vAlpha;',
      'uniform vec3 uColor;',
      'void main(){',
      '  float d = length(gl_PointCoord - 0.5);',
      '  float a = smoothstep(0.5, 0.12, d) * vAlpha;',
      '  if (a < 0.01) discard;',
      '  gl_FragColor = vec4(uColor, a);',
      '}'
    ].join('\n')
  });
}

/* ---- 水面涟漪：每湖若干扩散环 ---- */
const ripples = [];
const rippleGeo = new THREE.RingGeometry(0.93, 1.0, 40);
function resetRipple(rp) {
  const a = Math.random() * Math.PI * 2;
  const rr = Math.sqrt(Math.random()) * 0.72;
  rp.cx = rp.wb.x + Math.cos(a) * rp.wb.r * rp.wb.sx * rr;
  rp.cz = rp.wb.z + Math.sin(a) * rp.wb.r * rp.wb.sz * rr;
  rp.mesh.position.x = rp.cx;
  rp.mesh.position.z = rp.cz;
}
waterBodies.forEach((wb) => {
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xeaf6f7, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.075;
    scene.add(mesh);
    const rp = { mesh, wb, phase: Math.random(), speed: 0.16 + Math.random() * 0.12, maxR: 1.5 + Math.random() * 1.7, cx: 0, cz: 0 };
    resetRipple(rp);
    ripples.push(rp);
  }
});

/* ---- 游鱼：#93 锦鲤按真实图片精细化（纺锤流线身 + 红白绯斑/鳞纹 + 背/胸/腹/臀/尾鳍 + 黑亮小眼） ---- */
const fishes = [];

// 锦鲤体表纹理：底色 + 不规则大红绯斑 + 细密鳞片网格（3 变体：红白 / 三色 / 黄金）
function makeKoiTexture(variant) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = variant === 2 ? '#f2d49a' : '#f8f3ea';
  x.fillRect(0, 0, 256, 256);
  // 鳞片网格（交错小弧，低对比）
  x.strokeStyle = variant === 2 ? 'rgba(150,110,50,0.16)' : 'rgba(120,100,80,0.13)';
  x.lineWidth = 1;
  for (let row = 0; row < 22; row++) {
    const y = row * 12 + 6, off = (row % 2) * 7;
    for (let col = -1; col < 20; col++) {
      const cx = col * 14 + off;
      x.beginPath(); x.arc(cx, y, 7, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
    }
  }
  // 不规则绯斑（左右 wrap，保证 U 向无缝）
  const blob = (cx, cy, r, color) => {
    for (const shift of [-256, 0, 256]) {
      x.fillStyle = color;
      x.beginPath();
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = r * (0.72 + 0.4 * Math.abs(Math.sin(i * 2.3 + cx)));
        const px = cx + shift + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.82;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.closePath(); x.fill();
    }
  };
  const red = variant === 2 ? '#e8862e' : '#d83a22';
  const orange = variant === 2 ? '#f0a848' : '#e8743c';
  const spots = variant === 1
    ? [[70, 70, 52, red], [180, 150, 46, red], [120, 210, 34, orange], [212, 58, 26, '#2b2b2b']]
    : variant === 2
      ? [[80, 80, 56, orange], [185, 170, 50, red], [120, 220, 30, orange]]
      : [[75, 75, 58, red], [185, 140, 52, red], [120, 215, 34, orange]];
  spots.forEach(([sx, sy, sr, col]) => blob(sx, sy, sr, col));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}
const koiBodyMats = [0, 1, 2].map((v) => new THREE.MeshStandardMaterial({ map: makeKoiTexture(v), roughness: 0.3, metalness: 0.06 }));

// 纺锤流线鱼身（Lathe 旋转剖面，轴沿 Z，头朝 +Z）
function makeKoiBodyGeometry() {
  const profile = [
    [0.026, -0.30], [0.05, -0.26], [0.085, -0.18], [0.115, -0.06],
    [0.128, 0.04], [0.12, 0.14], [0.095, 0.23], [0.06, 0.30], [0.02, 0.34]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(profile, 22);
  g.rotateX(Math.PI / 2);
  g.scale(0.8, 0.92, 1);
  g.computeVertexNormals();
  return g;
}
const koiBodyGeo = makeKoiBodyGeometry();

// 一片鳍：2D 轮廓 → ShapeGeometry → 变换到指定位置/朝向
function finGeo(points, pos, rot) {
  const sh = new THREE.Shape();
  sh.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) sh.lineTo(points[i][0], points[i][1]);
  sh.closePath();
  const g = new THREE.ShapeGeometry(sh, 10);
  if (rot) { g.rotateX(rot[0] || 0); g.rotateY(rot[1] || 0); g.rotateZ(rot[2] || 0); }
  if (pos) g.translate(pos[0], pos[1], pos[2]);
  return g;
}
// 背鳍 + 胸鳍一对 + 腹鳍一对 + 臀鳍（合并为一个半透明鳍几何）
function makeKoiFinsGeometry() {
  const geos = [];
  geos.push(finGeo([[-0.13, 0], [-0.06, 0.1], [0.02, 0.115], [0.1, 0.02], [0.1, 0]], [0, 0.095, 0], [0, Math.PI / 2, 0])); // 背鳍
  for (const s of [-1, 1]) {
    geos.push(finGeo([[0, 0], [0.1, 0.05], [0.16, -0.02], [0.05, -0.05]], [s * 0.075, -0.02, 0.13], [0, s * 0.9, s * 0.5])); // 胸鳍
    geos.push(finGeo([[0, 0], [0.07, -0.03], [0.1, -0.09], [0.02, -0.06]], [s * 0.045, -0.09, 0.02], [0, s * 0.5, s * 0.2])); // 腹鳍
  }
  geos.push(finGeo([[-0.06, 0], [0.02, -0.08], [0.08, -0.02], [0.06, 0]], [0, -0.085, -0.16], [0, Math.PI / 2, 0])); // 臀鳍
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return m;
}
const koiFinsGeo = makeKoiFinsGeometry();
const koiFinMat = new THREE.MeshStandardMaterial({ color: 0xffc7a3, roughness: 0.34, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });

// 叉形尾鳍（独立 pivot 摆动）：Shape 用正 x，rotateY(π/2) 后向 -Z（尾后）展开
function makeKoiTailGeometry() {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.quadraticCurveTo(0.14, 0.15, 0.21, 0.13);
  sh.quadraticCurveTo(0.15, 0.04, 0.12, 0);
  sh.quadraticCurveTo(0.15, -0.04, 0.21, -0.13);
  sh.quadraticCurveTo(0.14, -0.15, 0, 0);
  const g = new THREE.ShapeGeometry(sh, 12);
  g.rotateY(Math.PI / 2);
  return g;
}
const koiTailGeo = makeKoiTailGeometry();

// 黑亮小眼（左右合并，贴在头侧）
function makeKoiEyesGeometry() {
  const geos = [];
  for (const s of [-1, 1]) {
    const e = new THREE.SphereGeometry(0.019, 8, 6);
    e.translate(s * 0.072, 0.03, 0.24);
    geos.push(e);
  }
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return m;
}
const koiEyesGeo = makeKoiEyesGeometry();
const koiEyeMat = new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 0.16 });

waterBodies.forEach((wb) => {
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const swim = new THREE.Group(); // 身体波动层（身体/鳍/眼/尾都在其内，避免错位）
    g.add(swim);
    const body = new THREE.Mesh(koiBodyGeo, koiBodyMats[(Math.random() * koiBodyMats.length) | 0]);
    swim.add(body);
    swim.add(new THREE.Mesh(koiFinsGeo, koiFinMat));
    swim.add(new THREE.Mesh(koiEyesGeo, koiEyeMat));
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.3);
    tailPivot.add(new THREE.Mesh(koiTailGeo, koiFinMat));
    swim.add(tailPivot);
    const sc = 0.82 + Math.random() * 0.32;
    g.scale.setScalar(sc);
    scene.add(g);
    fishes.push({
      g, swim, tailPivot, wb,
      cx: wb.x, cz: wb.z,
      rx: wb.r * wb.sx * (0.25 + Math.random() * 0.45),
      rz: wb.r * wb.sz * (0.25 + Math.random() * 0.45),
      a: Math.random() * Math.PI * 2,
      sp: (0.12 + Math.random() * 0.12) * (Math.random() < 0.5 ? 1 : -1),
      ph: Math.random() * 6.28
    });
  }
});
window.__DEBUG.fishes = fishes; // #93 验收钩子：暴露锦鲤用于近景截图

/* ---- 落英：粉白花瓣随风飘落 ---- */
const PETAL_N = 230;
const petalGeo = new THREE.BufferGeometry();
const petalPos = new Float32Array(PETAL_N * 3);
const petalSize = new Float32Array(PETAL_N);
const petalAlpha = new Float32Array(PETAL_N);
const petalData = [];
for (let i = 0; i < PETAL_N; i++) {
  const d = { x: (Math.random() - 0.5) * 190, z: (Math.random() - 0.5) * 150, y: 1 + Math.random() * 13, ph: Math.random() * 6.28, sp: 0.25 + Math.random() * 0.35, sw: 0.3 + Math.random() * 0.5 };
  petalData.push(d);
  petalPos[i * 3] = d.x; petalPos[i * 3 + 1] = d.y; petalPos[i * 3 + 2] = d.z;
  petalSize[i] = 0.6 + Math.random() * 0.5;
  petalAlpha[i] = 0.55 + Math.random() * 0.35;
}
petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
petalGeo.setAttribute('aSize', new THREE.BufferAttribute(petalSize, 1));
petalGeo.setAttribute('aAlpha', new THREE.BufferAttribute(petalAlpha, 1));
const petals = new THREE.Points(petalGeo, makeDotMaterial(0xf2b3c4, 260));
petals.frustumCulled = false;
scene.add(petals);

/* ---- 飞鸟：高空盘旋剪影，振翅 ---- */
const birds = [];
const birdMat = new THREE.MeshBasicMaterial({ color: 0x33383c, side: THREE.DoubleSide });
const wingGeo = new THREE.PlaneGeometry(0.85, 0.24);
for (let i = 0; i < 11; i++) {
  const g = new THREE.Group();
  const wl = new THREE.Group();
  wl.add(new THREE.Mesh(wingGeo.clone().translate(0.42, 0, 0), birdMat));
  const wr = new THREE.Group();
  wr.add(new THREE.Mesh(wingGeo.clone().translate(-0.42, 0, 0), birdMat));
  g.add(wl, wr);
  scene.add(g);
  birds.push({
    g, wl, wr,
    cx: (Math.random() - 0.5) * 30, cz: -10 + (Math.random() - 0.5) * 30,
    rx: 55 + Math.random() * 35, rz: 40 + Math.random() * 25,
    y: 38 + Math.random() * 16,
    a: Math.random() * Math.PI * 2,
    sp: (0.05 + Math.random() * 0.05) * (Math.random() < 0.5 ? 1 : -1),
    ph: Math.random() * 6.28, flap: 7 + Math.random() * 4
  });
}

/* ---- 炊烟：村落与核心院落屋顶升起的灶烟（多源粒子） ---- */
const smokeIds = ['xinghuachunguan', 'duojiaruyun', 'beiyuanshancun', 'jiuzhou', 'shangxiatiantian'];
const smokeSources = smokeIds.filter((id) => spotPos[id]).map((id, i) => ({
  x: spotPos[id].X + (Math.random() - 0.5) * 2.5,
  z: spotPos[id].Z + (Math.random() - 0.5) * 2.5,
  y: 4.0 + (i % 3) * 0.9,
  wind: 0.5 + Math.random() * 0.4
}));
const SMOKE_PER = 40;
const SMOKE_N = smokeSources.length * SMOKE_PER;
const smokeGeo = new THREE.BufferGeometry();
const smokePos = new Float32Array(SMOKE_N * 3);
const smokeSize = new Float32Array(SMOKE_N);
const smokeAlpha = new Float32Array(SMOKE_N);
const smokeData = [];
for (let i = 0; i < SMOKE_N; i++) {
  const si = i % smokeSources.length;
  const d = { si, age: Math.random() * 3, life: 3.4 + Math.random() * 2.2, seed: Math.random() * 6.28 };
  smokeData.push(d);
  smokePos[i * 3] = smokeSources[si].x; smokePos[i * 3 + 1] = smokeSources[si].y; smokePos[i * 3 + 2] = smokeSources[si].z;
  smokeSize[i] = 0.8; smokeAlpha[i] = 0;
}
smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
smokeGeo.setAttribute('aSize', new THREE.BufferAttribute(smokeSize, 1));
smokeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(smokeAlpha, 1));
const smoke = new THREE.Points(smokeGeo, makeDotMaterial(0xc9c6bb, 340));
smoke.frustumCulled = false;
scene.add(smoke);

function updateAtmosphere(dt) {
  atmT += dt;
  // 水面波纹缓慢流动
  waterTex.offset.x += dt * 0.012;
  waterTex.offset.y += dt * 0.004;
  // 涟漪扩散
  for (const rp of ripples) {
    rp.phase += dt * rp.speed;
    if (rp.phase >= 1) { rp.phase = 0; resetRipple(rp); }
    const p = rp.phase;
    const s = 0.4 + p * rp.maxR;
    rp.mesh.scale.set(s, s, 1);
    rp.mesh.material.opacity = (1 - p) * 0.2;
  }
  // 游鱼巡游 + 摆尾（#93 身体随摆尾轻微波动，尾鳍大幅摆动）
  for (const f of fishes) {
    f.a += f.sp * dt;
    const x = f.cx + Math.cos(f.a) * f.rx;
    const z = f.cz + Math.sin(f.a) * f.rz;
    const dx = -Math.sin(f.a) * f.rx * f.sp;
    const dz = Math.cos(f.a) * f.rz * f.sp;
    const wag = Math.sin(atmT * 8 + f.ph);
    f.g.position.set(x, 0.085 + Math.sin(atmT * 2 + f.ph) * 0.015, z);
    f.g.rotation.y = Math.atan2(dx, dz);
    if (f.swim) f.swim.rotation.y = wag * 0.05;
    f.tailPivot.rotation.y = wag * 0.55;
  }
  // 落英飘落
  const pa = petalGeo.attributes.position.array;
  for (let i = 0; i < PETAL_N; i++) {
    const d = petalData[i];
    d.y -= d.sp * dt;
    d.x += (Math.sin(atmT * 1.3 + d.ph) * d.sw + 0.12) * dt;
    d.z += Math.cos(atmT * 1.1 + d.ph) * d.sw * 0.7 * dt;
    if (d.y < 0.15) { d.y = 11 + Math.random() * 4; d.x = (Math.random() - 0.5) * 190; d.z = (Math.random() - 0.5) * 150; }
    pa[i * 3] = d.x; pa[i * 3 + 1] = d.y; pa[i * 3 + 2] = d.z;
  }
  petalGeo.attributes.position.needsUpdate = true;
  // 飞鸟盘旋振翅
  for (const b of birds) {
    b.a += b.sp * dt;
    const x = b.cx + Math.cos(b.a) * b.rx;
    const z = b.cz + Math.sin(b.a) * b.rz;
    const dx = -Math.sin(b.a) * b.rx * b.sp;
    const dz = Math.cos(b.a) * b.rz * b.sp;
    b.g.position.set(x, b.y + Math.sin(atmT * 0.8 + b.ph) * 1.2, z);
    b.g.rotation.y = Math.atan2(dx, dz);
    const flap = Math.sin(atmT * b.flap + b.ph) * 0.6;
    b.wl.rotation.z = flap;
    b.wr.rotation.z = -flap;
  }
  // 炊烟上升扩散
  const sa = smokeGeo.attributes.position.array;
  const ss = smokeGeo.attributes.aSize.array;
  const sal = smokeGeo.attributes.aAlpha.array;
  for (let i = 0; i < SMOKE_N; i++) {
    const d = smokeData[i];
    const src = smokeSources[d.si];
    d.age += dt;
    if (d.age > d.life) { d.age = 0; d.life = 3.4 + Math.random() * 2.2; d.seed = Math.random() * 6.28; }
    const p = d.age / d.life;
    sa[i * 3] = src.x + Math.sin(d.age * 1.1 + d.seed) * 0.5 * p + src.wind * p * 2.4;
    sa[i * 3 + 1] = src.y + p * (3.4 + d.life * 0.9);
    sa[i * 3 + 2] = src.z + Math.cos(d.age * 0.9 + d.seed) * 0.4 * p;
    sal[i] = Math.sin(Math.min(p, 1) * Math.PI) * 0.22;
    ss[i] = 1.0 + p * 3.4;
  }
  smokeGeo.attributes.position.needsUpdate = true;
  smokeGeo.attributes.aSize.needsUpdate = true;
  smokeGeo.attributes.aAlpha.needsUpdate = true;
}

const clock = new THREE.Clock();
// #120 HLOD 运行态（合批后构建；animate 内按 0.12s 节流评估，避免每帧遍历 166 根）
let __hlod = null, __hlodAcc = 0, __hlodForce = 'auto';
let __cull = null, __cullAcc = 0, __cullForce = 'auto';
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  mixers.forEach((m) => m.update(dt));
  if (!(window.__DEBUG && window.__DEBUG.pauseNpc)) updateNpcs(dt); // #78 验收钩子：手动固定步长驱动时暂停主循环 NPC 更新
  if (window.__DEBUG && window.__DEBUG.freezeCamera) { /* 探针静态机位冻结：跳过相机跟随/阻尼覆写 */ }
  else if (walk.active) updateWalk(dt); else controls.update();
  gp.update(dt);
  updateAtmosphere(dt);
  dayNight.update(dt); // #81 昼夜自动循环
  // #96 天气叠加（在昼夜写入的光强/雾色之上做系数混合）+ 水面/云/生态/草风动
  weather.update(dt, { sun: sun.intensity, hemi: hemi.intensity, fogColor: scene.fog.color });
  // #96 环境反射强度随昼夜/云量衰减：白天柔和补光、夜晚近乎关闭，避免 PMREM 白天环境把夜景照亮
  if (envAPI) {
    const __envK = THREE.MathUtils.clamp(0.62 * (1 - dayNight.night * 0.92) * (1 - weather.cloud * 0.35), 0.05, 0.62);
    envAPI.setIntensity(__envK);
    weather.__envAcc = (weather.__envAcc || 0) + dt;
    if (weather.__envAcc > 0.5) { weather.__envAcc = 0; envAPI.refresh(); }
  }
  postFX.bloom.strength = weather.bloom;
  const __wt = clock.elapsedTime;
  for (const __wm of waterMats) {
    if (__wm.uniforms) {
      if (__wm.uniforms.uTime) __wm.uniforms.uTime.value = __wt;
      if (__wm.uniforms.uSunDir) __wm.uniforms.uSunDir.value.copy(sun.position).normalize();
      if (__wm.uniforms.uDayK) __wm.uniforms.uDayK.value = 1 - dayNight.night * 0.92;
    }
  }
  updateGrassWind(grassWindMat, __wt);
  skyExtras.update(dt, __wt, weather);
  wildlife.update(dt, __wt);
  // #149 哪吒观景位踏莲轻浮动：莲花座起伏 + 身体轻摆 + 缓慢微转身（无骨骼，整体驱动 body）
  for (const h of heroDisplay) {
    h.body.position.y = Math.sin(__wt * 1.5 + h.phase) * 0.04;
    h.body.rotation.z = Math.sin(__wt * 1.05 + h.phase) * 0.022;
    h.body.rotation.y = Math.sin(__wt * 0.45 + h.phase) * 0.07;
  }
  // #169 岸边写实鸭站立轻摆：贴地不浮动，仅身体小幅左右摆/缓慢微转身（无骨骼整体驱动 body）
  for (const d of heroDucks) {
    d.body.rotation.z = Math.sin(__wt * 1.0 + d.phase) * 0.015;
    d.body.rotation.y = Math.sin(__wt * 0.4 + d.phase) * 0.05;
  }
  // #120 建筑远距 HLOD：按相机距离迟滞切换精模/代理（节流评估；force 供调试/截图）
  if (__hlod) {
    __hlodAcc += dt;
    if (__hlodAcc >= 0.12) {
      __hlodAcc = 0;
      const __hr = updateSceneHlod(__hlod.entries, camera, __hlodForce);
      if (window.__DEBUG && window.__DEBUG.hlod) window.__DEBUG.hlod.last = __hr;
    }
  }
  // #120 远距活动实体裁剪（蝶/蜓/鸭/锦鲤）：节流评估，只切 visible、不停止运动更新
  if (__cull) {
    __cullAcc += dt;
    if (__cullAcc >= 0.15) {
      __cullAcc = 0;
      const __cr = __cull.update(camera, __cullForce);
      if (window.__DEBUG && window.__DEBUG.cull) window.__DEBUG.cull.last = __cr;
    }
  }
  // #113 世界标签屏幕空间避让 + 距离分级（对齐和平精英 POI 标记）：
  // 近景 18m 内收起避免压顶、屏幕矩形重叠按优先级贪心避让、屏外/背后剔除、远小降透明度；行走模式全隐
  if (window.YMY && YMY.declutterLabels) {
    YMY.declutterLabels({ camera, renderer, items: labelMeta, enabled: !walk.active, minDist: 18, pad: 10, safeTop: 116, safeBottom: 54 });
  }
  // #94 水面波纹缓慢流动（waterTex 为五湖共享，offset 同步；速率低，避免视觉眩晕）
  waterTex.offset.x = clock.elapsedTime * 0.006;
  waterTex.offset.y = Math.sin(clock.elapsedTime * 0.12) * 0.012;
  postFX.render(); // #96 A1 后处理链（Bloom/色彩分级/暗角/OutputPass）
}
/* #122 静态合批（首帧前）：94 景 sceneId 根 + 树 chunk 走“根级按材质合批”（mergeRootByMaterial），
   其余 markStatic 全局静态根走 #115 同父兄弟合批；异步 glb 在 loadModel 内做动画安全合批。
   动态根（NPC/玩家/鱼/鸟/野生动物/玩法件）无标记天然不参与。
   ?nomerge=1 全关；?rootmerge=0 回退旧兄弟合批（glb/树 chunk 也关）；?treechunk=0 关树分块；?glbmerge=0 关 glb 合批。 */
if (!new URLSearchParams(location.search).has('nomerge')) {
  try {
    const __mp = new URLSearchParams(location.search);
    const __rmv = __mp.get('rootmerge');
    const __rootBatch = __rmv === null ? true : !(/^(0|false|off)$/i.test(__rmv));
    const __mergeStats = mergeSceneRoots(scene, { rootBatch: __rootBatch });
    window.__DEBUG.mergeStats = __mergeStats;
    console.info('[#122] garden static merge', JSON.stringify(__mergeStats));
  } catch (e) { console.warn('[#122] garden merge failed, fallback to unmerged', e); }
}
/* #120 建筑远距 HLOD（首帧前）：合批之后为白名单静态根生成单 mesh 顶点色代理，远距降 draw call；
   ?hlod=0 关闭；?hlodDist=105 调进入阈值（退出阈值=进入-13 迟滞，防临界跳变）。 */
if (!new URLSearchParams(location.search).has('hlod')) {
  try {
    const __hlodParams = new URLSearchParams(location.search);
    const __enter = parseFloat(__hlodParams.get('hlodDist')) || 105;
    __hlod = buildSceneHlod(scene, { enter: __enter, exit: Math.max(20, __enter - 13) });
    if (window.__DEBUG) {
      window.__DEBUG.hlod = {
        stats: __hlod.stats,
        entries: __hlod.entries,
        last: null,
        force: (m) => { __hlodForce = m; const __r = updateSceneHlod(__hlod.entries, camera, m); window.__DEBUG.hlod.last = __r; return __r; },
        update: () => { const __r = updateSceneHlod(__hlod.entries, camera, __hlodForce); window.__DEBUG.hlod.last = __r; return __r; }
      };
    }
    console.info('[#120] garden HLOD', JSON.stringify(__hlod.stats));
  } catch (e) { console.warn('[#120] garden hlod failed, keep detailed', e); __hlod = null; }
}
/* #120 远距活动实体裁剪（首帧前）：收集野生动物 37 组 + 锦鲤 21 组，按距离迟滞隐藏远距亚像素个体；
   ?cull=0 关闭；?cullDist=165 调进入阈值（退出=进入-17）。 */
if (!new URLSearchParams(location.search).has('cull')) {
  try {
    const __cullParams = new URLSearchParams(location.search);
    const __cEnter = parseFloat(__cullParams.get('cullDist')) || 165;
    const __entities = [];
    if (wildlife && wildlife.group) __entities.push(...wildlife.group.children);
    if (Array.isArray(fishes)) __entities.push(...fishes.map((f) => f.g));
    __cull = createDistanceCuller(__entities, { enter: __cEnter, exit: Math.max(30, __cEnter - 17) });
    if (window.__DEBUG) {
      window.__DEBUG.cull = {
        stats: { entities: __cull.items.length, enter: __cull.enter, exit: __cull.exit },
        last: null,
        force: (m) => { __cullForce = m; const __r = __cull.update(camera, m); window.__DEBUG.cull.last = __r; return __r; },
        update: () => { const __r = __cull.update(camera, __cullForce); window.__DEBUG.cull.last = __r; return __r; }
      };
    }
    console.info('[#120] garden distance cull', JSON.stringify(window.__DEBUG.cull.stats));
  } catch (e) { console.warn('[#120] garden cull failed, keep all visible', e); __cull = null; }
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  postFX.setSize(window.innerWidth, window.innerHeight);
});
