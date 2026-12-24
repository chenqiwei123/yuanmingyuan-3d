import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { makePerson, animatePerson, moveNpc, rescueNpc, buildLoopRoute, startRescue, stepRescue } from './npc.js?v=269';
import { makeGrassTexture, createGrassField, createAquaticPlants, makeSkyDome, createShoreline, inShore, createPavingNetwork, inPaving, createDayNight } from './nature.js?v=10';
import { createTouchControls } from './mobile.js?v=1';
import { createGameplay } from './gameplay.js?v=17';
import { makeTree } from './buildings.js?v=46';
// #111 多页对齐：与全园页同一套和平精英式画面增强层
import { createPostFX, createEnvironment, createWeather, createSkyExtras, applyGrassWind, updateGrassWind, createWaterMaterial, createWildlife, createQualityManager } from './fx.js?v=8';
// #115 静态合批：仅合并显式静态根（岸线/松树/占位建筑/铺装），glb/草实例/NPC/野生动物/玩法件不参与
import { mergeSceneRoots, markStatic, mergeGlbRoot } from './merge.js?v=3';
// #120 建筑远距 HLOD + 远距活动实体裁剪（与 garden 同一套模块；tour 含真实 glb，HLOD 跳过带贴图根）
import { buildSceneHlod, updateSceneHlod } from './hlod.js?v=1';
import { createDistanceCuller } from './cull.js?v=1';
let gp = null;

const draco = new DRACOLoader();
draco.setDecoderPath(new URL('./vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href); // #119a 本地化 decoder（兼容 Pages 子路径）
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(draco);

/* ---------- 碰撞阻挡：建筑 AABB / 树木圆 / 湖体椭圆；移动分轴回退 ---------- */
const colliders = [];
const PLAYER_R = 0.35;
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
      if (ex * ex + ez * ez < 1) return true;
    }
  }
  return false;
}

/* ---------- 基础场景 ---------- */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb6c4c6);
scene.fog = new THREE.Fog(0xb6c4c6, 210, 470); // #94 推远雾，与 garden 一致，漫游远景不再灰蒙
const skyDome = makeSkyDome(0x93b8d6, 0xd4ddda);
scene.add(skyDome);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(30, 18, 38);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // #119b 双显卡机型优先独显
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-5, 5, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 8;
controls.maxDistance = 170;

/* ---------- 第三人称行走漫游（玩家角色 + 动作姿态） ---------- */
const walk = { active: false, speed: 7, runSpeed: 12 };
const keys = {};
let yaw = Math.atan2(camera.position.x, camera.position.z);
let pitch = 0.35;
let dragging = false;
let lastX = 0, lastY = 0;

const player = makePerson('nezha');
player.visible = false;
scene.add(player);
const playerState = {
  pos: new THREE.Vector3(camera.position.x, 0, camera.position.z),
  vy: 0, grounded: true, prone: false, crawl: false, attackT: 0, pose: 'stand'
};

/* 移动端触屏控件：摇杆移动 + 跳/趴/爬/打按钮 */
const touch = createTouchControls({
  onJump: () => {
    if (walk.active && playerState.grounded && !playerState.prone && !playerState.crawl) {
      playerState.vy = 6.2; playerState.grounded = false;
    }
  },
  onToggleProne: () => {
    if (!walk.active) return;
    playerState.prone = !playerState.prone;
    if (playerState.prone) playerState.crawl = false;
  },
  onToggleCrawl: () => {
    if (!walk.active) return;
    playerState.crawl = !playerState.crawl;
    if (playerState.crawl) playerState.prone = false;
  },
  onAttack: () => {
    if (walk.active && playerState.grounded) playerState.attackT = 0.6;
  },
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (!walk.active) return;
  if (gp && gp.inputBlocked()) return; // 对话/引导遮罩期间屏蔽姿态与跳跃
  // 行走模式下空格归游戏（跳跃）：阻止 Space 激活聚焦按钮（鼠标点过“行走漫游”后按钮留焦，
  // 按空格会再次触发按钮退出行走、player.visible=false，表现为跳起即消失）。
  if (k === ' ') e.preventDefault();
  if (k === 'z') playerState.prone = !playerState.prone;
  if (k === 'x') { playerState.crawl = !playerState.crawl; if (playerState.crawl) playerState.prone = false; }
  if (k === 'f') playerState.attackT = 0.6;
  if (k === ' ' && playerState.grounded && !playerState.prone) {
    playerState.vy = 6.2; playerState.grounded = false;
  }
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

function onPointerDown(e) {
  if (!walk.active) return;
  dragging = true; lastX = e.clientX; lastY = e.clientY;
}
renderer.domElement.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('pointermove', (e) => {
  if (!walk.active || !dragging) return;
  yaw -= (e.clientX - lastX) * 0.003;
  pitch -= (e.clientY - lastY) * 0.003;
  pitch = Math.max(0.05, Math.min(1.1, pitch));
  lastX = e.clientX; lastY = e.clientY;
});

function applyPose(g, pose, st) {
  // 俯卧翻转/贴地由 animatePerson 的 body 层处理（跟随朝向）；外层只做蹲压缩。
  // 外层 y 必须跟随物理高度 st.pos.y（跳跃/台基），不能写死 0：否则 updateWalk 里
  // player.position.copy(st.pos) 刚赋上跳跃高度，这里又清零，模型留在地面而相机升高，
  // 第三人称下表现为“一跳起来人就消失”。
  g.rotation.x = 0;
  g.scale.set(1, 1, 1);
  if (st) g.position.y = st.pos.y;
  if (pose === 'crouch') {
    g.scale.set(1, 0.72, 1);
  }
}

function updateWalk(dt) {
  const st = playerState;
  const blockedInput = gp ? gp.inputBlocked() : false;
  let ix = 0, iz = 0;
  if (!blockedInput) {
    if (keys['w'] || keys['arrowup']) iz += 1;
    if (keys['s'] || keys['arrowdown']) iz -= 1;
    if (keys['a'] || keys['arrowleft']) ix -= 1;
    if (keys['d'] || keys['arrowright']) ix += 1;
    const tm = touch.getMove();
    ix += tm.x; iz += tm.z;
  }
  ix = Math.max(-1, Math.min(1, ix));
  iz = Math.max(-1, Math.min(1, iz));

  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const move = new THREE.Vector3().addScaledVector(forward, iz).addScaledVector(right, ix);
  const moving = move.lengthSq() > 0;
  if (moving) move.normalize();

  const sprint = keys['shift'] && !st.prone && !st.crawl && (!gp || gp.canSprint());
  let speed = walk.speed;
  if (st.prone) speed = 3.5;
  else if (st.crawl) speed = 2.2;
  else if (st.attackT > 0) speed = 3;
  else if (sprint) speed = walk.runSpeed;
  const dx = move.x * speed * dt, dz = move.z * speed * dt;
  const nx = Math.max(-130, Math.min(130, st.pos.x + dx));
  if (!blocked(nx, st.pos.z)) st.pos.x = nx;
  const nz = Math.max(-130, Math.min(130, st.pos.z + dz));
  if (!blocked(st.pos.x, nz)) st.pos.z = nz;

  if (!st.grounded || st.pos.y > 0) {
    st.vy -= 18 * dt;
    st.pos.y += st.vy * dt;
    if (st.pos.y <= 0) { st.pos.y = 0; st.vy = 0; st.grounded = true; }
  }
  if (st.attackT > 0) { st.attackT -= dt; if (st.attackT < 0) st.attackT = 0; }

  const crouch = keys['c'] && st.grounded && !st.prone && !st.crawl;
  if (st.prone) st.pose = 'prone';
  else if (!st.grounded) st.pose = 'jump';
  else if (st.attackT > 0) st.pose = 'attack';
  else if (st.crawl) st.pose = 'crawl';
  else if (crouch) st.pose = 'crouch';
  else if (moving) st.pose = sprint ? 'run' : 'walk';
  else st.pose = 'stand';

  if (moving) player.rotation.y = Math.atan2(move.x, move.z);
  player.position.copy(st.pos);
  applyPose(player, st.pose, st);
  st.t = (st.t || 0) + dt;
  animatePerson(player, st.pose, st.t, dt);
  // 草丛穿越：玩家经过时附近草簇倒伏拨开，离开后回弹
  if (grassFieldTour && grassFieldTour.updateGrass) grassFieldTour.updateGrass(player.position.x, player.position.z, dt);

  const eyeH = st.pose === 'prone' ? 0.9 : st.pose === 'crawl' ? 0.85 : st.pose === 'crouch' ? 1.2 : 1.7;
  const camDist = st.pose === 'prone' ? 3.2 : 4.2;
  const camTarget = new THREE.Vector3(st.pos.x, st.pos.y + eyeH * 0.8, st.pos.z);
  // 相机防穿墙：沿玩家身后方向由远及近步进，取第一个不落入建筑碰撞体的距离，避免贴柱/穿模
  const camBlocked = (cx, cz) => {
    for (const c of colliders) {
      if (c.kind === 'circle') { if (Math.hypot(cx - c.x, cz - c.z) < c.r + 0.15) return true; }
      else if (c.kind === 'box' || !c.kind) { if (cx > c.minX - 0.15 && cx < c.maxX + 0.15 && cz > c.minZ - 0.15 && cz < c.maxZ + 0.15) return true; }
    }
    return false;
  };
  let useDist = camDist;
  for (let d = camDist; d >= 0.8; d -= 0.4) {
    const tx = camTarget.x - forward.x * (d * Math.cos(pitch));
    const tz = camTarget.z - forward.z * (d * Math.cos(pitch));
    if (!camBlocked(tx, tz)) { useDist = d; break; }
    useDist = d;
  }
  const horiz = useDist * Math.cos(pitch);
  const camY = camTarget.y + useDist * Math.sin(pitch);
  camera.position.set(camTarget.x - forward.x * horiz, camY, camTarget.z - forward.z * horiz);
  controls.target.copy(camTarget);
  camera.lookAt(camTarget);
}

const btnMode = document.getElementById('btn-mode');
const walkHint = document.getElementById('walk-hint');
function setWalkMode(on) {
  walk.active = on;
  controls.enabled = !on;
  btnMode.textContent = on ? '● 行走漫游' : '○ 环绕观察';
  btnMode.classList.toggle('primary', on);
  document.body.classList.toggle('walking', on); // 行走模式隐藏机位条/图例/环绕提示，避免与游戏 HUD 重叠
  walkHint.style.display = on ? 'block' : 'none';
  player.visible = on;
  touch.setVisible(on);
  if (on) {
    btnMode.blur(); // 进入行走即移除按钮焦点，避免空格/回车误触按钮退出、隐藏玩家
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
    let px = camera.position.x + dir.x * 3, pz = camera.position.z + dir.z * 3;
    if (blocked(px, pz)) { px = camera.position.x; pz = camera.position.z; }
    playerState.pos.set(px, 0, pz);
    playerState.vy = 0; playerState.grounded = true;
    playerState.prone = false; playerState.crawl = false; playerState.attackT = 0;
    const d = new THREE.Vector3(); camera.getWorldDirection(d);
    yaw = Math.atan2(d.x, d.z); pitch = 0.35;
  }
  if (gp) gp.setWalkMode(on);
}
btnMode.addEventListener('click', () => setWalkMode(!walk.active));

/* ---------- 光照 ---------- */
const hemi = new THREE.HemisphereLight(0xd8e2ea, 0x5a5140, 1.05);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff2d8, 1.4);
sun.position.set(45, 70, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); // #85 阴影提精，消除低角度长投影条纹
sun.shadow.camera.left = -100;
sun.shadow.camera.right = 100;
sun.shadow.camera.top = 100;
sun.shadow.camera.bottom = -100;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0004;      // 消除阴影 acne/条纹
sun.shadow.normalBias = 0.03;   // 避免台基/曲面阴影自遮挡
scene.add(sun);

/* #81 昼夜系统（西洋楼）：晨/午/昏/夜 + 太阳/月亮 + 自动循环（120s 一昼夜） */
const dayNight = createDayNight({
  scene, hemi, sun, fog: scene.fog, background: scene.background,
  skyMeshes: [skyDome], dayLength: 120, start: 9.5
});
// #111 多页对齐：PMREM 环境反射 / Bloom+色彩分级后处理 / 体积云与太阳光晕
let envAPITour = null;
try { envAPITour = createEnvironment(renderer, scene); } catch (e) { console.warn('tour environment 生成失败', e); }
const postFXTour = createPostFX(renderer, scene, camera);
const skyExtrasTour = createSkyExtras(scene, sun, dayNight);

/* ---------- 地面与水面 ---------- */
const grassTexTour = makeGrassTexture();
grassTexTour.repeat.set(52, 52); // 420×420 地面，每 tile 约 8m；color 压暗以协调西洋楼偏暗氛围
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(420, 420),
  new THREE.MeshStandardMaterial({ map: grassTexTour, color: 0xd6dec6, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// #111 真实水面 Shader（菲涅尔/波纹/深度色/太阳高光/雨涟漪/雾），与 garden 同一套；waterMatsTour 供天气驱动
const waterMatsTour = [];
const lake = new THREE.Mesh(
  new THREE.CircleGeometry(34, 48),
  (() => { const __wm = createWaterMaterial({ shallow: 0x4f9aa6, deep: 0x1f5d72, sky: 0xbfe0ee, opacity: 0.9, sunDir: sun.position.clone().normalize() }); waterMatsTour.push(__wm.material); return __wm.material; })()
);
lake.rotation.x = -Math.PI / 2;
lake.position.set(-22, 0.04, 48); // 与 garden 水面 y=0.04 对齐
scene.add(lake);
addEllipse(-22, 48, 30, 30);
scene.add(markStatic(createShoreline(-22, 48, 34, 1, 1, { stones: 26 }))); // #80 西洋楼大湖石砌驳岸+滩地+石块（#115 静态合批）
// #111 天气系统（晴/多云/阴/雨/雾），与昼夜叠加；HUD 由 fx.js 注入（右侧 top:52）
const weatherTour = createWeather({ scene, camera, sun, hemi, fog: scene.fog, skyMeshes: [skyDome], waterMats: waterMatsTour });

/* 建筑/模型落位：植被退距参照（只作避让，不改变考据布局） */
const buildingSpots = [
  { x: 0, z: 0, clear: 9 },          // 海晏堂
  { x: -58, z: 12, clear: 9 },       // 谐奇趣
  { x: -34, z: -10, clear: 7 },      // 养雀笼
  { x: -52, z: -16, clear: 7 },       // 万花阵
  { x: 22, z: -18, clear: 7 },       // 五竹亭
  { x: -20, z: 6, clear: 7 },        // 方外观
  { x: 56, z: -16, clear: 7 },       // 远瀛观
  { x: 66, z: 4, clear: 7 },         // 大水法
  { x: 66, z: 24, clear: 7 },        // 观水法
  { x: -22, z: 46, clear: 7 },       // 海岳开襟
];
function nearBuilding(x, z) {
  return buildingSpots.some((b) => Math.hypot(x - b.x, z - b.z) < b.clear);
}
function inLake(x, z) {
  const ex = (x + 22) / 34, ez = (z - 48) / 34;
  return ex * ex + ez * ez < 1;
}
// 距 tour 湖中心的归一化半径（1.0=水际线，1.18~1.34=柳桃岸带）
function lakeN(x, z) {
  const ex = (x + 22) / 34, ez = (z - 48) / 34;
  return Math.sqrt(ex * ex + ez * ez);
}

/* #124 西洋楼配植（与 garden 同一套历史格局树种模型 makeTree）：
   湖岸桃柳带（柳为主、桃相间）；西洋楼建筑群周边国槐骨干 + 柏/松；外围松柏常绿背景林。
   树冠在上、地面可穿行，不作行走阻挡。
   合批：与 garden addTreeToChunk 同一套 #122 40m 网格 rootBatch 分块——每棵树若各自
   scene.add(markStatic)，mergeSceneRoots 只按顶层根逐个合批、不跨根，树数翻倍后
   static-other draw call 线性上涨；归入 chunk 后块内跨树按共享材质合并，并保留视锥裁剪粒度。
   chunk 只打 rootBatch、不打 staticRoot，避免被 HLOD 当建筑根生成代理。 */
const __tourTreeChunks = new Map();
function addTourTreeToChunk(t, x, z) {
  const CELL = 40;
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  const key = cx + ',' + cz;
  let ch = __tourTreeChunks.get(key);
  if (!ch) {
    ch = new THREE.Group();
    ch.name = 'tourTreeChunk_' + key;
    ch.userData.rootBatch = true;
    scene.add(ch);
    __tourTreeChunks.set(key, ch);
  }
  ch.add(t);
}
function plantTourTree(kind, x, z, s) {
  const t = makeTree(kind, s);
  t.position.set(x, 0, z);
  t.rotation.y = Math.random() * Math.PI * 2;
  addTourTreeToChunk(t, x, z);
}
// ① 湖岸桃柳带（tour 湖中心 -22,48、半径 34；种在石驳岸外）
for (let i = 0; i < 46; i++) {
  const a = (i / 46) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
  const rr = 34 * (1.18 + Math.random() * 0.16);
  const x = -22 + Math.cos(a) * rr;
  const z = 48 + Math.sin(a) * rr;
  if (nearBuilding(x, z) || inLake(x, z)) continue;
  const kind = Math.random() < 0.3 ? 'peach' : 'willow';
  plantTourTree(kind, x, z, (kind === 'willow' ? 0.9 : 0.75) + Math.random() * 0.4);
}
// ② 西洋楼建筑群周边：国槐骨干 + 柏/松规整点缀（按 buildingSpots 数据驱动）
buildingSpots.forEach((b) => {
  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2;
    const rr = b.clear + 2 + Math.random() * 10;
    const x = b.x + Math.cos(a) * rr, z = b.z + Math.sin(a) * rr;
    if (nearBuilding(x, z) || inLake(x, z)) continue;
    const r = Math.random();
    plantTourTree(r < 0.6 ? 'locust' : (r < 0.82 ? 'cypress' : 'pine'), x, z, 0.85 + Math.random() * 0.5);
  }
});
// ③ 外围背景林：松柏常绿基调 + 国槐/阔叶/少量桃
let planted = 0, guard = 0;
while (planted < 90 && guard < 1200) {
  guard++;
  const a = Math.random() * Math.PI * 2;
  const r = 24 + Math.random() * 120;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  // 湖岸 n<1.6（水际+柳桃岸带+岸外缓冲）留给柳/桃，松柏背景林退到岸线之外，
  // 符合“堤岸平地=柳桃、山体背景=松柏”的历史格局，也避免低机位岸线被近景松柏遮挡。
  if (nearBuilding(x, z) || inLake(x, z) || lakeN(x, z) < 1.6) continue;
  const rk = Math.random();
  const kind = rk < 0.4 ? 'pine' : rk < 0.6 ? 'cypress' : rk < 0.8 ? 'locust' : rk < 0.9 ? 'plane' : 'peach';
  plantTourTree(kind, x, z, 0.8 + Math.random() * 0.8);
  planted++;
}

/* ---------- 真实 glb 模型 ---------- */
const mixers = [];
let glbPending = 2; // #78 两个精模异步加载计数，全部就绪后开放验收/校正
function markGlbDone() {
  glbPending -= 1;
  if (glbPending <= 0) window.__glbReady = true;
}
function loadModel(url, x, z, targetHeight) {
  // #78 精模异步加载期间先注册保守占位碰撞圆（addModelCollider 截断半宽 6.5，r=10 全覆盖），
  // 让 NPC 选点/路线从一开始就避开未来 glb footprint
  colliders.push({ kind: 'circle', x, z, r: 10, _glbPlaceholder: url });
  gltfLoader.load(url, (gltf) => {
    const obj = gltf.scene;
    const groundY = targetHeight ? normalizeToHeight(obj, targetHeight) : 0;
    obj.position.set(x, groundY, z);
    obj.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    scene.add(obj);
    addModelCollider(obj);
    // 精确盒已加入（半宽≤6.5 < 占位 r=10），移除该 glb 占位圆
    for (let k = colliders.length - 1; k >= 0; k--) {
      if (colliders[k]._glbPlaceholder === url) colliders.splice(k, 1);
    }
    if (gp) gp.refreshPoemSpots(); // glb 碰撞体就绪后重算诗签落点，避开异步模型
    reconcileTourNpcs(); // #78 精模碰撞盒加入后，把被困 NPC 渐进救出并重建穿盒路线
    let __glbMixer = null;
    if (gltf.animations && gltf.animations.length) {
      __glbMixer = new THREE.AnimationMixer(obj);
      gltf.animations.forEach((clip) => __glbMixer.clipAction(clip).play());
      mixers.push(__glbMixer);
    }
    // #122 tour 页 glb（海晏堂/谐奇趣，西洋楼主内容、机位更近）动画安全根级合批，口径同 garden。
    const __gmp = new URLSearchParams(location.search);
    const __gRootV = __gmp.get('rootmerge');
    const __gRootBatch = __gRootV === null ? true : !(/^(0|false|off)$/i.test(__gRootV));
    const __gDoGlbMerge = !__gmp.has('nomerge') && __gRootBatch && !/^(0|false|off)$/i.test(__gmp.get('glbmerge') || '1');
    if (__gDoGlbMerge) {
      try {
        if (__glbMixer) __glbMixer.update(0.01);
        const __gm = mergeGlbRoot(obj, { mixer: __glbMixer, clips: gltf.animations || [] });
        if (window.__DEBUG) {
          window.__DEBUG.glbMergeStats = window.__DEBUG.glbMergeStats || [];
          window.__DEBUG.glbMergeStats.push({ id: url, animNodes: __gm.animNodes, animated: __gm.animated, rootAnimated: __gm.rootAnimated, stats: __gm.stats, error: __gm.error });
        }
        console.info('[#122] tour glb root merge', url, JSON.stringify({ animNodes: __gm.animNodes, stats: __gm.stats, error: __gm.error }));
      } catch (e) { console.warn('[#122] tour glb merge failed, keep original', url, e); }
    }
    markGlbDone();
  }, undefined, (err) => {
    console.warn('glb 加载失败，按已就绪处理：', url, err);
    markGlbDone(); // 失败也计数，避免验收永久等待
  });
}
loadModel('assets/models/haiyantang.glb', 0, 0, 12); // 海晏堂
loadModel('assets/models/xieqiqu.glb', -58, 12);     // 谐奇趣

/* ---------- 占位建筑 ---------- */
function makePlaceholder(wallColor) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(9, 1, 7),
    new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.9 })
  );
  base.position.y = 0.5;
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 3.2, 4.5),
    new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 })
  );
  wall.position.y = 2.6;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5.2, 2.4, 4),
    new THREE.MeshStandardMaterial({ color: 0x2f6b5e, roughness: 0.7 })
  );
  roof.position.y = 5.4;
  roof.rotation.y = Math.PI / 4;
  g.add(base, wall, roof);
  g.userData.colliders = [{ cx: 0, cz: 0, w: 6.5, d: 4.5 }];
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/* 占位景布置：id -> [x, z, 墙体色] */
const placeholders = [
  ['yangquelong', -34, -10, 0xd9b8a4],
  ['wanhuazhen', -52, -16, 0xd9b8a4],
  ['wuzhuting', 22, -18, 0xc9b79a],
  ['fangwaiguan', -20, 6, 0xd9b8a4],
  ['yuanyingguan', 56, -16, 0xd9b8a4],
  ['dashuifa', 66, 4, 0xd8d2c2],
  ['guanshuifa', 66, 24, 0xd8d2c2],
  ['haiyuekaijin', -22, 46, 0xc9b79a],
];
placeholders.forEach(([id, x, z, color]) => {
  const p = makePlaceholder(color);
  p.position.set(x, 0, z);
  scene.add(markStatic(p)); // #115 静态合批标记（碰撞盒已在 addBox 烘焙）
  addBox(p);
});

/* ---------- #66 草坪草簇（实例化，避让建筑/湖面） ---------- */
/* 出生点（初始相机 (30,18,38) 前方约 3m ≈ (28,36)）周围环形预置斑块，其余全园随机；
   西洋楼建筑/湖面多，斑块数量与密度收敛，总量与原 18000 基本持平。 */
const tourSpawnCenters = [];
for (let i = 0; i < 8; i++) {
  const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
  const dist = 5 + Math.random() * 13;
  tourSpawnCenters.push({ x: 28 + Math.cos(ang) * dist, z: 36 + Math.sin(ang) * dist, r: 2.2 + Math.random() * 0.7 });
}
const grassFieldTour = createGrassField({
  // #77 加密：全局 19000 + 24 斑块×190；内部分块 InstancedMesh（视锥剔除+局部更新+增量上传），加密仍流畅
  count: 19000, halfW: 205, halfD: 205,
  patchCount: 24, patchPer: 190, patchRadius: 2.6, patchCenters: tourSpawnCenters,
  canPlace: (x, z) => !blocked(x, z) && !nearBuilding(x, z) && !inLake(x, z) && !inShore(x, z) && !inPaving(x, z)
});
scene.add(grassFieldTour);
// #111 GPU 草风动（与 garden 同一套：根部固定、叶尖摆动）
const grassWindMatTour = (grassFieldTour.userData.chunks && grassFieldTour.userData.chunks[0]) ? grassFieldTour.userData.chunks[0].mesh.material : null;
if (grassWindMatTour) applyGrassWind(grassWindMatTour, { amp: 0.055 });

/* ---------- #67 荷塘水生植物（西洋楼湖，规模较小） ---------- */
const tourWaterBodies = [{ x: -22, z: 48, r: 34, sx: 1, sz: 1 }];
const aquaticPlantsTour = createAquaticPlants(tourWaterBodies, {
  inHole: null,
  nearBuilding: (x, z) => nearBuilding(x, z),
  lotus: 10, leaf: 36, reed: 0, duck: 180, root: 3 // #124 移除过高芦苇/香蒲，保留低矮荷/萍
});
scene.add(aquaticPlantsTour);

// #111 生态小动物（蝴蝶/蜻蜓/游鸭），沿西洋楼湖岸与殿宇花丛布置
const wildlifeTour = createWildlife({
  waterBodies: tourWaterBodies,
  flowerCenters: [
    { x: -22, z: 12 }, { x: -58, z: 12 }, { x: 0, z: 6 }, { x: -34, z: -10 },
    { x: 22, z: -18 }, { x: -52, z: -16 }, { x: -48, z: 24 }, { x: 12, z: 24 }
  ]
});
scene.add(wildlifeTour.group);

// #111 画质档位（自动/高/中/低）：像素比/阴影/Bloom/草密度/雨粒子，localStorage 记忆；HUD 注入右侧 top:94
const qualityTour = createQualityManager({ renderer, scene, postFX: postFXTour, grassField: grassFieldTour, weather: weatherTour, sun });

/* ---------- 西洋楼侍从 NPC（伙计 / 丫鬟，建筑外围往返走动） ---------- */
const npcs = [];
const npcSpots = [
  { id: 'haiyantang', x: 0, z: 0, roles: ['attendant', 'lady'] },
  { id: 'xieqiqu', x: -58, z: 12, roles: ['attendant'] },
  { id: 'fangwaiguan', x: -20, z: 6, roles: ['lady'] },
  { id: 'dashuifa', x: 66, z: 4, roles: ['attendant'] },
];
function pickTourNpc(home) {
  // #78 用精确碰撞 blocked（含 NPC 半径）+ 湖面选点；nearBuilding 是植被避让大半径(clear)，不适合做 NPC 移动/选点硬约束
  for (let t = 0; t < 16; t++) {
    const a = Math.random() * Math.PI * 2;
    const rr = 4 + Math.random() * 9;
    const x = home.x + Math.cos(a) * rr;
    const z = home.z + Math.sin(a) * rr;
    if (!blocked(x, z) && !inLake(x, z)) return { x, z };
  }
  // 兜底：螺旋扩大搜索，避免落在建筑碰撞盒/湖面内
  for (let rad = 4; rad <= 18; rad += 0.8) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + rad;
      const x = home.x + Math.cos(a) * rad, z = home.z + Math.sin(a) * rad;
      if (!blocked(x, z) && !inLake(x, z)) return { x, z };
    }
  }
  return { x: home.x + 6, z: home.z + 2 };
}
/* #78 西洋楼侍从闭合环形路线（避建筑/湖面，相邻边采样防穿模），沿明确路线持续走动 */
function buildTourRoute(home, radius, count) {
  // #78 统一走共享健壮闭合环生成（西洋楼空间开阔，仍复用同一套扇区选点/穿障绕行/去重不回退/扩半径逻辑，
  // 避免随机种子下偶发重复航点或穿障边导致 NPC 冻结）；tour 航点字段为小写 x/z，与共享函数一致。
  return buildLoopRoute(home, radius, count, (x, z) => !blocked(x, z) && !inLake(x, z));
}
function nextTourWaypoint(n) {
  if (n.route && n.route.length) {
    n.wpIndex = (n.wpIndex + 1) % n.route.length;
    return n.route[n.wpIndex];
  }
  return pickTourNpc(n.home);
}
npcSpots.forEach((sp) => {
  for (let i = 0; i < 2; i++) {
    const role = sp.roles[Math.floor(Math.random() * sp.roles.length)];
    const home = { x: sp.x, z: sp.z };
    const start = pickTourNpc(home);
    const person = makePerson(role);
    person.position.set(start.x, 0, start.z);
    person.rotation.y = Math.random() * Math.PI * 2;
    scene.add(person);
    // #78 闭合环形路线：首次推进即走向离出生点最近的航点
    const route = buildTourRoute(home, 6.5, 5);
    let best = 0, bd = Infinity;
    route.forEach((w, k) => { const d = Math.hypot(w.x - start.x, w.z - start.z); if (d < bd) { bd = d; best = k; } });
    npcs.push({
      g: person, role, sceneId: sp.id, home, route,
      // #78 wpIndex 始终等于当前 target 索引，到达后 nextTourWaypoint 直接推进（修复 best-1 多停一周期）
      wpIndex: best,
      target: route[best],
      state: 'idle', wait: 0.6 + Math.random() * 1.6,
      speed: 1.1 + Math.random() * 0.6, t: Math.random() * 10, pose: 'stand', stuck: 0
    });
  }
});
/* #79 西洋楼四大建筑间石板甬道 + 院落铺装（纯视觉，不进碰撞）；glb 大盒/湖面由 isBlocked 采样避开，
   遇建筑/水面自动断开，形成“石板路连接各建筑、草地相间”的清晰分界。 */
const tourPavingPoints = npcSpots.map((sp) => ({ x: sp.x, z: sp.z, r: 6.2 }));
const tourPaving = createPavingNetwork(tourPavingPoints, {
  isBlocked: (x, z) => blocked(x, z) || inLake(x, z),
  connectK: 1, pathW: 2.8, color: 0xb8b09e
});
scene.add(markStatic(tourPaving)); // #115 静态合批标记（纯视觉铺装）

/* #112 雨天躲雨（对齐 garden #109）：按 sceneId 缓存建筑檐下/台明可行走候选点（建筑中心外 2~8m、
   八方向邻域可行走、排除湖面），落点贴近墙根即檐下/廊下；候选为空回退开阔出生点，保证不返回非法点。 */
const tourShelterCache = new Map();
function tourShelterRing(n) {
  if (tourShelterCache.has(n.sceneId)) return tourShelterCache.get(n.sceneId);
  const h = n.home, arr = [];
  for (let rad = 2.0; rad <= 8.0; rad += 0.8) {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + rad * 0.31;
      const x = h.x + Math.cos(a) * rad, z = h.z + Math.sin(a) * rad;
      if (blocked(x, z) || inLake(x, z)) continue;
      let clear = true;
      for (let q = 0; q < 8; q++) {
        const aa = (q / 8) * Math.PI * 2;
        if (blocked(x + Math.cos(aa) * 0.9, z + Math.sin(aa) * 0.9)) { clear = false; break; }
      }
      if (clear) arr.push({ x, z, rad });
    }
  }
  tourShelterCache.set(n.sceneId, arr);
  return arr;
}
function pickTourShelter(n) {
  const p = n.g.position;
  let best = null, bs = Infinity;
  for (const c of tourShelterRing(n)) {
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    const score = d + c.rad * 0.8;
    if (score < bs) { bs = score; best = c; }
  }
  if (best) return { x: best.x, z: best.z };
  return pickTourNpc(n.home);
}
function updateNpcs(dt) {
  for (const n of npcs) {
    n.t += dt;
    const p = n.g.position;
    const isB = (x, z) => blocked(x, z) || inLake(x, z);
    // #78 渐进脱困优先：glb 异步盒/被挤入后，朝脱困目标快步走出（跨帧、受速度限制，无单帧瞬移）
    if (n._rescue) {
      const moved = stepRescue(n, isB, dt, n.speed);
      n.pose = 'walk';
      if (moved) n.g.rotation.y = Math.atan2(n._rescue.x - p.x, n._rescue.z - p.z);
      animatePerson(n.g, 'walk', n.t);
      continue;
    }
    // #78 误入碰撞盒/湖面（含 glb 精模 collider 异步加入后）渐进推出：近距小挪、远距跨帧走出，杜绝单帧瞬移
    if (blocked(p.x, p.z) || inLake(p.x, p.z)) {
      const rr = startRescue(n, isB, 9, 2.2);
      if (rr === 'walking') stepRescue(n, isB, dt, n.speed);
      else if (rr === 'fail') {
        n.stuck = 0;
        if (n.route && n.route.length) n.target = nextTourWaypoint(n);
      }
    }
    // #112 雨天躲雨（对齐 garden #109）：雨势明显(>0.55 迟滞)时就近到所属建筑檐下/台明，到点拢袖缩身(shelter)；雨停恢复巡逻
    const rainAmtT = (weatherTour && typeof weatherTour.rainLevel === 'number') ? weatherTour.rainLevel : 0;
    const wantShelterT = rainAmtT > 0.55;
    if (wantShelterT && !n._shelter) n._shelter = pickTourShelter(n);
    if (!wantShelterT && n._shelter) { n._shelter = null; n.state = 'idle'; n.wait = 0.5 + Math.random() * 0.9; }
    if (n._shelter) {
      const s = n._shelter;
      if (blocked(s.x, s.z) || inLake(s.x, s.z)) { n._shelter = null; n.pose = 'stand'; }
      else {
        const sdx = s.x - p.x, sdz = s.z - p.z, sdist = Math.hypot(sdx, sdz);
        if (sdist > 0.55) {
          n.pose = 'walk';
          const movedS = moveNpc(n, (sdx / sdist) * n.speed * 1.25, (sdz / sdist) * n.speed * 1.25, dt, isB);
          if (movedS) n.g.rotation.y = Math.atan2(sdx, sdz);
        } else {
          n.pose = 'shelter';
          n.g.rotation.y = Math.atan2(n.home.x - p.x, n.home.z - p.z);
        }
      }
      animatePerson(n.g, n.pose, n.t);
      continue;
    }
    const dx = n.target.x - p.x;
    const dz = n.target.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (n.state === 'idle') {
      n.pose = 'stand';
      n.wait -= dt;
      if (n.wait <= 0) { n.target = nextTourWaypoint(n); n.state = 'walk'; } // #78 沿闭合环线顺序走
    } else if (dist < 0.4) {
      n.state = 'idle';
      n.wait = 0.8 + Math.random() * 1.6; // #78 短停后继续，避免长时间呆站
      n.pose = 'stand';
    } else {
      n.pose = 'walk';
      // #78 共享健壮移动：分轴碰撞（建筑/台基/湖面）+ 撞障绕行 + 按实际位移计 stuck
      const isBlocked = (x, z) => blocked(x, z) || inLake(x, z);
      const moved = moveNpc(n, (dx / dist) * n.speed, (dz / dist) * n.speed, dt, isBlocked);
      if (n.stuck > 0.9) { n.state = 'idle'; n.wait = 0.2; n.stuck = 0; } // 卡住快速跳到下一航点
      else if (moved) n.g.rotation.y = Math.atan2(dx, dz);
    }
    animatePerson(n.g, n.pose, n.t);
  }
}

/* #78 glb 精模碰撞盒异步加入后的校正：
   1) 身处盒内/湖面的 NPC 用 14m 大半径螺旋救出（海晏堂盒半宽可达 6.5m，4.5m 逃不出深处）；
   2) 路线任一航点落入新碰撞盒/湖面，则按当前 home 重建闭合环线并重设最近航点。幂等。 */
function reconcileTourNpcs() {
  tourShelterCache.clear(); // #112 glb 碰撞盒异步到位后重建檐下候选点
  if (!npcs || !npcs.length) return;
  const isBlocked = (x, z) => blocked(x, z) || inLake(x, z);
  for (const n of npcs) {
    const p = n.g.position;
    if (isBlocked(p.x, p.z)) startRescue(n, isBlocked, 14, 2.2); // 渐进脱困：设目标跨帧走出，不做 14m 单帧瞬移
    if (n.route && n.route.length && n.route.some((w) => isBlocked(w.x, w.z))) {
      n.route = buildTourRoute(n.home, 6.5, 5);
      let best = 0, bd = Infinity;
      n.route.forEach((w, k) => { const d = Math.hypot(w.x - p.x, w.z - p.z); if (d < bd) { bd = d; best = k; } });
      n.wpIndex = best;
      n.target = n.route[best];
      n.state = 'idle'; n.wait = 0.4;
    }
  }
}

/* ---------- 热点标记 ---------- */
const hotTargets = [];
const tourLabels = []; // #113 世界标签（供屏幕空间避让）

function makeLabelSprite(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(24,29,25,0.92)';
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 4;
  roundRect(ctx, 8, 12, 240, 72, 16);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e6cf9a';
  ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(11, 4.1, 1);
  return sprite;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function addHotspot(id, x, z, y = 4) {
  const label = makeLabelSprite(YMY.byId(id).name);
  label.position.set(x, y + 5, z);
  scene.add(label);
  label.userData.sceneId = id;
  tourLabels.push({ sprite: label, id, priority: (id === 'haiyantang' || id === 'xieqiqu') ? 2 : 0 });
  const hit = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hit.position.set(x, y + 3, z);
  hit.userData.sceneId = id;
  scene.add(hit);
  hotTargets.push(hit);
}

/* 两个真实模型热点 */
addHotspot('haiyantang', 0, 0, 6);
addHotspot('xieqiqu', -58, 12, 5);
/* 占位景热点 */
placeholders.forEach(([id, x, z]) => addHotspot(id, x, z));

/* ---------- 游戏化体验层（与全园漫游共用 gameplay，独立存档） ---------- */
const tourSpotPos = {
  haiyantang: { X: 0, Z: 0 }, xieqiqu: { X: -58, Z: 12 },
  yangquelong: { X: -34, Z: -10 }, wanhuazhen: { X: -52, Z: -16 },
  wuzhuting: { X: 22, Z: -18 }, fangwaiguan: { X: -20, Z: 6 },
  yuanyingguan: { X: 56, Z: -16 }, dashuifa: { X: 66, Z: 4 },
  guanshuifa: { X: 66, Z: 24 }, haiyuekaijin: { X: -22, Z: 46 },
};
const TOUR_MAIN_QUEST = [
  { id: 'xieqiqu', name: '谐奇趣', hint: '西洋楼第一座欧式宫殿，水法初现' },
  { id: 'haiyantang', name: '海晏堂', hint: '水力钟十二兽首，按时辰喷水' },
  { id: 'dashuifa', name: '大水法', hint: '西洋楼喷泉奇观，大水法' },
  { id: 'haiyuekaijin', name: '海岳开襟', hint: '湖畔仙岛，海岳开襟' },
];
const TOUR_POEM_TOKENS = [
  { sceneId: 'xieqiqu', title: '谐奇趣', poem: '谐奇开异趣，水法喷珠玑。' },
  { sceneId: 'haiyantang', title: '海晏堂', poem: '海晏河清日，兽首报时辰。' },
  { sceneId: 'dashuifa', title: '大水法', poem: '水法喷珠玉，声喧大水法。' },
  { sceneId: 'yuanyingguan', title: '远瀛观', poem: '远瀛观高处，西洋楼外天。' },
  { sceneId: 'haiyuekaijin', title: '海岳开襟', poem: '海岳开襟处，湖光接远天。' },
];
gp = createGameplay({
  scene, camera, player, playerState, walk, keys, touch,
  colliders, spotPos: tourSpotPos, npcs,
  waterBodies: [{ x: -22, z: 48, r: 34, sx: 1, sz: 1 }],
  world: { minX: -130, maxX: 130, minZ: -130, maxZ: 130 },
  getYaw: () => yaw,
  onOpenPanel: (id) => window.YMY.openPanel(window.YMY.byId(id)),
  saveKey: 'ymy_game_save_tour_v1',
  mainQuest: TOUR_MAIN_QUEST,
  poemTokens: TOUR_POEM_TOKENS,
  totalScenes: 10,
});
Object.entries(tourSpotPos).forEach(([id, p]) => gp.addCheckin(id, window.YMY.byId(id).name, p.X, p.Z));
npcs.forEach((n) => gp.addNpc(n, n.role || 'guest', n.sceneId));

/* ---------- 点击 / 悬停 ---------- */
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function pick(e) {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(pointer, camera);
  return ray.intersectObjects(hotTargets, false);
}
renderer.domElement.addEventListener('click', (e) => {
  const hits = pick(e);
  if (hits.length) YMY.openPanel(YMY.byId(hits[0].object.userData.sceneId));
});
renderer.domElement.addEventListener('pointermove', (e) => {
  const hits = pick(e);
  renderer.domElement.style.cursor = hits.length ? 'pointer' : 'grab';
});

/* ---------- 自动巡游 ---------- */
const stops = [
  { pos: [0, 10, 36], target: [0, 4, 0] },
  { pos: [-58, 9, 32], target: [-58, 3, 12] },
  { pos: [66, 10, 32], target: [66, 4, 10] },
  { pos: [-22, 15, 58], target: [-22, 2, 46] },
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

function nextStop() {
  flyTo(stops[stopIndex % stops.length]);
  stopIndex++;
}
btnTour.addEventListener('click', () => {
  touring = !touring;
  btnTour.textContent = touring ? '■ 停止巡游' : '▶ 自动巡游';
  if (touring) {
    nextStop();
    stopTimer = setInterval(nextStop, 6000);
  } else {
    clearInterval(stopTimer);
  }
});

/* ---------- 录屏机位预设 ---------- */
const presets = [
  { pos: [-5, 4, 20], target: [-8, 4, 0] },      // 镜01 水池低角度特写
  { pos: [20, 15, 24], target: [-8, 5, 0] },   // 镜02 大殿环绕全景
  { pos: [-30, 7, 10], target: [-8, 4, 0] },     // 镜03 石台横移位
  { pos: [2, 4, 12], target: [-8, 4, 0] },     // 镜04 兽首近景
  { pos: [-8, 30, 60], target: [-8, 2, 0] },    // 镜14 高位拉远全景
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

/* ---------- 纯净录屏模式 ---------- */
const btnCinema = document.getElementById('btn-cinema');
function toggleCinema() {
  document.body.classList.toggle('cinema');
  btnCinema.textContent = document.body.classList.contains('cinema') ? '显示界面' : '隐藏界面';
}
btnCinema.addEventListener('click', toggleCinema);
window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') toggleCinema();
});

window.__DEBUG = { scene, camera, controls, renderer, mixers, THREE, walk, player, playerState, animatePerson, npcs, updateNpcs, blocked, nearBuilding, inLake, touch, colliders, grassFieldTour, getYaw: () => yaw, getDragging: () => dragging, gp, dayNight,
  postFX: postFXTour, weather: weatherTour, skyExtras: skyExtrasTour, wildlife: wildlifeTour, waterMats: waterMatsTour, quality: qualityTour, envAPI: envAPITour, grassWindMat: grassWindMatTour, tourLabels };
const clock = new THREE.Clock();
// #120 tour HLOD/裁剪运行态（首帧前构建；animate 内节流评估，避免每帧遍历静态根）
let __tHlod = null, __tHlodAcc = 0, __tHlodForce = 'auto';
let __tCull = null, __tCullAcc = 0, __tCullForce = 'auto';
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  mixers.forEach((m) => m.update(dt));
  if (!(window.__DEBUG && window.__DEBUG.pauseNpc)) updateNpcs(dt); // #78 验收钩子：手动固定步长驱动时暂停主循环 NPC 更新
  if (walk.active) updateWalk(dt); else controls.update();
  if (gp) gp.update(dt);
  dayNight.update(dt); // #81 昼夜自动循环
  // #111 天气叠加 + 环境反射昼夜联动 + 水面/草风/云/生态（与 garden 同一套 fx 管线）
  weatherTour.update(dt, { sun: sun.intensity, hemi: hemi.intensity, fogColor: scene.fog.color });
  if (envAPITour) {
    const __envK = THREE.MathUtils.clamp(0.62 * (1 - dayNight.night * 0.92) * (1 - weatherTour.cloud * 0.35), 0.05, 0.62);
    envAPITour.setIntensity(__envK);
    weatherTour.__envAcc = (weatherTour.__envAcc || 0) + dt;
    if (weatherTour.__envAcc > 0.5) { weatherTour.__envAcc = 0; envAPITour.refresh(); }
  }
  postFXTour.bloom.strength = weatherTour.bloom;
  const __wt = clock.elapsedTime;
  for (const __wm of waterMatsTour) {
    if (__wm.uniforms) {
      if (__wm.uniforms.uTime) __wm.uniforms.uTime.value = __wt;
      if (__wm.uniforms.uSunDir) __wm.uniforms.uSunDir.value.copy(sun.position).normalize();
      if (__wm.uniforms.uDayK) __wm.uniforms.uDayK.value = 1 - dayNight.night * 0.92;
    }
  }
  updateGrassWind(grassWindMatTour, __wt);
  skyExtrasTour.update(dt, __wt, weatherTour);
  wildlifeTour.update(dt, __wt);
  // #120 建筑远距 HLOD（tour 片区紧凑、机位更近，阈值更保守；0.12s 节流）
  if (__tHlod) {
    __tHlodAcc += dt;
    if (__tHlodAcc >= 0.12) {
      __tHlodAcc = 0;
      const __hr = updateSceneHlod(__tHlod.entries, camera, __tHlodForce);
      if (window.__DEBUG && window.__DEBUG.hlod) window.__DEBUG.hlod.last = __hr;
    }
  }
  // #120 远距活动实体裁剪（tour 仅野生动物：蝶/蜓/鸭；0.15s 节流，只切 visible、不停运动）
  if (__tCull) {
    __tCullAcc += dt;
    if (__tCullAcc >= 0.15) {
      __tCullAcc = 0;
      const __cr = __tCull.update(camera, __tCullForce);
      if (window.__DEBUG && window.__DEBUG.cull) window.__DEBUG.cull.last = __cr;
    }
  }
  // #113 标签屏幕空间避让（与 garden 共用 common.js 助手）；行走模式隐藏
  if (window.YMY && YMY.declutterLabels) {
    YMY.declutterLabels({ camera, renderer, items: tourLabels, enabled: !walk.active, pad: 10, safeTop: 116, safeBottom: 54 });
  }
  postFXTour.render();
}
/* #122 静态合批（tour 西洋楼页）：sceneId/rootBatch 根走根级按材质合批，其余静态根走 #115 兄弟合批；
   异步 glb（海晏堂/谐奇趣）在 loadModel 内做动画安全合批。
   ?nomerge=1 全关；?rootmerge=0 回退旧兄弟合批；?glbmerge=0 关 glb 合批。 */
if (!new URLSearchParams(location.search).has('nomerge')) {
  try {
    const __tmp = new URLSearchParams(location.search);
    const __trmv = __tmp.get('rootmerge');
    const __tRootBatch = __trmv === null ? true : !(/^(0|false|off)$/i.test(__trmv));
    const __tourMerge = mergeSceneRoots(scene, { rootBatch: __tRootBatch });
    window.__DEBUG.mergeStats = __tourMerge;
    console.info('[#122] tour static merge', JSON.stringify(__tourMerge));
  } catch (e) { console.warn('[#122] tour merge failed, fallback to unmerged', e); }
}
/* #120 tour 建筑远距 HLOD：与 garden 同模块。tour 机位更近（最远预设约 66m、自由环绕 maxDistance=170），
   阈值更保守 enter=78/exit=65；skipTextured 跳过带 PBR 贴图材质的根（真实 glb 海晏堂/谐奇趣本就未打标，双保险）。
   ?hlod=0 关闭；?hlodDist=78 调进入阈值（退出=进入-13 迟滞，防临界跳变）。 */
if (!new URLSearchParams(location.search).has('hlod')) {
  try {
    const __tHlodParams = new URLSearchParams(location.search);
    const __tEnter = parseFloat(__tHlodParams.get('hlodDist')) || 78;
    __tHlod = buildSceneHlod(scene, { enter: __tEnter, exit: Math.max(20, __tEnter - 13), skipTextured: true });
    if (window.__DEBUG) {
      window.__DEBUG.hlod = {
        stats: __tHlod.stats,
        entries: __tHlod.entries,
        last: null,
        force: (m) => { __tHlodForce = m; const __r = updateSceneHlod(__tHlod.entries, camera, m); window.__DEBUG.hlod.last = __r; return __r; },
        update: () => { const __r = updateSceneHlod(__tHlod.entries, camera, __tHlodForce); window.__DEBUG.hlod.last = __r; return __r; }
      };
    }
    console.info('[#120] tour HLOD', JSON.stringify(__tHlod.stats));
  } catch (e) { console.warn('[#120] tour hlod failed, keep detailed', e); __tHlod = null; }
}
/* #120 tour 远距活动实体裁剪：野生动物组（蝶/蜓/鸭）；tour 无锦鲤。?cull=0 关闭；?cullDist=165 调阈值。 */
if (!new URLSearchParams(location.search).has('cull')) {
  try {
    const __tCullParams = new URLSearchParams(location.search);
    const __tCEnter = parseFloat(__tCullParams.get('cullDist')) || 165;
    const __tEntities = [];
    if (wildlifeTour && wildlifeTour.group) __tEntities.push(...wildlifeTour.group.children);
    __tCull = createDistanceCuller(__tEntities, { enter: __tCEnter, exit: Math.max(30, __tCEnter - 17) });
    if (window.__DEBUG) {
      window.__DEBUG.cull = {
        stats: { entities: __tCull.items.length, enter: __tCull.enter, exit: __tCull.exit },
        last: null,
        force: (m) => { __tCullForce = m; const __r = __tCull.update(camera, m); window.__DEBUG.cull.last = __r; return __r; },
        update: () => { const __r = __tCull.update(camera, __tCullForce); window.__DEBUG.cull.last = __r; return __r; }
      };
    }
    console.info('[#120] tour distance cull', JSON.stringify(window.__DEBUG.cull.stats));
  } catch (e) { console.warn('[#120] tour cull failed, keep all visible', e); __tCull = null; }
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  postFXTour.setSize(window.innerWidth, window.innerHeight);
});
