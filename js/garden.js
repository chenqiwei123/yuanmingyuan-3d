import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { buildBuilding, makeTree, makeRock, makePerson, classifyScene, animatePerson } from './buildings.js?v=19';
import { createTouchControls } from './mobile.js?v=1';
import { createGameplay } from './gameplay.js?v=4';

/* ---------- 数据 ---------- */
const SCENES = window.SCENES.scenes;
const byId = window.YMY.byId;

/* ---------- 渲染基础 ---------- */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfc9c4);
scene.fog = new THREE.Fog(0xbfc9c4, 150, 360);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 1200);
camera.position.set(0, 64, 92);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 6;
controls.maxDistance = 220;

/* ---------- 光照 ---------- */
const hemi = new THREE.HemisphereLight(0xd8e2ea, 0x5a5140, 0.95);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff1d6, 1.5);
sun.position.set(70, 95, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -120;
sun.shadow.camera.right = 120;
sun.shadow.camera.top = 120;
sun.shadow.camera.bottom = -120;
sun.shadow.camera.far = 300;
scene.add(sun);

/* ---------- 坐标映射（与沙盘一致） ---------- */
function toWorld(x, y) {
  return { X: (x - 535) * 0.28, Z: (y - 415) * 0.28 };
}

/* 布局校正：非同一组群、原始点位过窄的殿宇做小幅径向外推（世界坐标偏移）。
   同一连续序列（西洋楼轴线、含经堂-淳化轩、法慧-宝相、线法序列）保留紧邻。 */
const LAYOUT_FIX = {
  yuyueyuanfei:  { dz: -6 },   // 鱼跃鸢飞：最北面，北推
  xifengxiuse:    { dz: 3 },    // 西峰秀色：南移，与鱼跃鸢飞拉开（舍卫城北部组团，紧邻属组群）
  huifangshuyuan:{ dx: -3 },    // 汇芳书院：西移
  wenyuange:     { dx: 3 },    // 文源阁：东移，与汇芳书院错开
  ritianlinyu:    { dz: -3 },   // 日天琳宇：北移
  tongleyuan:    { dz: 3 },    // 同乐园：南移，与日天琳宇拉开
  zuoshilinliu:  { dx: 5 },   // 坐石临流：东偏出城垣，舍卫城佛城居中
  louyuekaiyun:  { dx: 7 },   // 镂月开云：后湖东南岸，东移出湖心
  kuorandagong:  { dx: -6, dz: -6 }, // 廓然大公：圆明园北部大池组团，北出福海
  hanqiuguan:    { dz: 12 },  // 涵秋馆：绮春湖南岸临水馆舍，移出湖心
  tiandiyijiachun:{ dx: -3 }  // 天地一家春：寝宫院落，西移临湖岸、不入水
};

/* ---------- 地面 / 水面 / 分区底色 ---------- */
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(280, 240),
  new THREE.MeshStandardMaterial({ color: 0x71805f, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function patch(cx, cz, w, d, color, op = 0.5) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, transparent: true, opacity: op })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(cx, 0.02, cz);
  scene.add(m);
}
patch(-40, -18, 110, 100, 0x55704a);   // 圆明园
patch(58, -28, 80, 90, 0x6b6a4a);      // 长春园
patch(24, 58, 90, 70, 0x6b5a44);       // 绮春园

/* ---------- 碰撞阻挡：建筑 AABB / 树木岩石圆 / 水面椭圆；移动分轴回退，可贴墙滑动 ---------- */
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

function water(x, z, r, sx = 1, sz = 1) {
  const w = new THREE.Mesh(
    new THREE.CircleGeometry(r, 40),
    new THREE.MeshStandardMaterial({ color: 0x3a666e, roughness: 0.15, metalness: 0.12, transparent: true, opacity: 0.88 })
  );
  w.rotation.x = -Math.PI / 2;
  w.position.set(x, 0.04, z);
  w.scale.set(sx, sz, 1);
  scene.add(w);
  addEllipse(x, z, r * sx * 0.92, r * sz * 0.92);
}
water(-60, 0, 13, 1.3, 1.0);     // 后湖（环绕九洲清晏大岛）
water(-4, -30, 20, 1.25, 1.0);    // 福海（圆明园东部大湖，蓬岛瑶台湖心）
water(46, -43, 11.5, 1.2, 1.0);  // 长春园西湖（海岳开襟圆形台基）
water(62, 36, 13.5, 1.35, 0.85);  // 绮春湖面（凤麟洲等水洲）

/* ---------- 真实 glb 模型 ---------- */
const draco = new DRACOLoader();
draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(draco);
const mixers = [];

function loadModel(id, url, targetHeight) {
  const s = byId(id);
  const { X, Z } = toWorld(s.x, s.y);
  gltfLoader.load(url, (gltf) => {
    const obj = gltf.scene;
    const groundY = targetHeight ? normalizeToHeight(obj, targetHeight) : 0;
    obj.position.set(X, groundY, Z);
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(obj);
    addModelCollider(obj);
    if (gltf.animations && gltf.animations.length) {
      const mixer = new THREE.AnimationMixer(obj);
      gltf.animations.forEach((c) => mixer.clipAction(c).play());
      mixers.push(mixer);
    }
  });
}
loadModel('haiyantang', 'assets/models/haiyantang.glb', 12);
loadModel('xieqiqu', 'assets/models/xieqiqu.glb');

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

  // 两个 glb 已单独加载，其余生成程序化建筑
  if (s.id !== 'haiyantang' && s.id !== 'xieqiqu') {
    const b = buildBuilding(s);
    b.position.set(X, 0, Z);
    scene.add(b);
    addBox(b);
  }

  // 热点标签 + 拾取体
  const label = makeLabelSprite(s.name);
  label.position.set(X, 7, Z);
  scene.add(label);
  labels.push(label);
  labelMeta.push({ sprite: label, X, Z });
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
  { x: -60, z: 0, r: 13, sx: 1.3, sz: 1.0 },
  { x: -4, z: -30, r: 20, sx: 1.25, sz: 1.0 },
  { x: 46, z: -43, r: 11.5, sx: 1.2, sz: 1.0 },
  { x: 62, z: 36, r: 13.5, sx: 1.35, sz: 0.85 }
];
function nearSpot(x, z, pad = 6) {
  return Object.values(spotPos).some((p) => Math.hypot(p.X - x, p.Z - z) < pad);
}
// 背景杂树（退离建筑立面；树冠在上，地面可穿行，不作行走阻挡）
for (let i = 0; i < 84; i++) {
  const x = (Math.random() - 0.5) * 240;
  const z = (Math.random() - 0.5) * 200;
  if (nearSpot(x, z, 8)) continue;
  const kind = Math.random() < 0.15 ? 'blossom' : ['pine', 'plane'][i % 2];
  const t = makeTree(kind, 0.7 + Math.random() * 0.6);
  t.position.set(x, 0, z);
  scene.add(t);
}
// 水岸垂柳环
waterBodies.forEach((wb) => {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
    const rr = wb.r * 1.12;
    const x = wb.x + Math.cos(a) * rr * wb.sx;
    const z = wb.z + Math.sin(a) * rr * wb.sz;
    if (nearSpot(x, z, 6)) continue;
    const t = makeTree('willow', 0.8 + Math.random() * 0.4);
    t.position.set(x, 0, z);
    scene.add(t);
  }
});
// 点位配树：寺/庙松柏，村/山杂树，临水垂柳；离建筑稍远，不遮正立面
SCENES.forEach((s) => {
  const p = spotPos[s.id];
  const sp = classifyScene(s);
  let kind = 'pine';
  if (['village', 'mountain', 'garden'].includes(sp.variant)) kind = 'plane';
  else if (sp.variant === 'waterside' || sp.variant === 'island') kind = 'willow';
  else if (['temple', 'memorial'].includes(sp.variant)) kind = 'pine';
  const ang = Math.random() * Math.PI * 2;
  const off = 7.5 + Math.random() * 2;
  const x = p.X + Math.cos(ang) * off;
  const z = p.Z + Math.sin(ang) * off;
  if (!nearSpot(x, z, 4)) {
    const t = makeTree(kind, 0.6 + Math.random() * 0.4);
    t.position.set(x, 0, z);
    scene.add(t);
  }
});
for (let i = 0; i < 26; i++) {
  const r = makeRock(0.6 + Math.random() * 0.9);
  r.position.set((Math.random() - 0.5) * 220, 0.3, (Math.random() - 0.5) * 180);
  scene.add(r);
  addCircle(r.position.x, r.position.z, 0.7 * r.scale.x);
}

/* ---------- 清代人物 NPC（管家 / 丫鬟 / 伙计 / 游人，沿街往返走动干活） ---------- */
function inWater(x, z) {
  return waterBodies.some((w) => {
    const ex = (x - w.x) / (w.r * w.sx), ez = (z - w.z) / (w.r * w.sz);
    return ex * ex + ez * ez < 0.9;
  });
}
function roleFor(sp) {
  // 管家 official：正殿/祠堂；丫鬟 lady：临水/岛屿；伙计 attendant：寺院/村落；其余游人 guest
  if (sp.variant === 'memorial' || sp.variant === 'hall') return Math.random() < 0.5 ? 'official' : 'attendant';
  if (sp.variant === 'temple') return 'attendant';
  if (sp.variant === 'waterside' || sp.variant === 'island') return Math.random() < 0.6 ? 'lady' : 'guest';
  if (['village', 'mountain', 'garden'].includes(sp.variant)) return Math.random() < 0.6 ? 'attendant' : 'guest';
  return 'guest';
}
const PEOPLE_SKIP_SUB = ['pond', 'hill', 'wall'];
const npcs = [];

function pickNpcTarget(home, r) {
  for (let t = 0; t < 6; t++) {
    const a = Math.random() * Math.PI * 2;
    const rr = r * (0.4 + Math.random() * 0.6);
    const x = home.X + Math.cos(a) * rr;
    const z = home.Z + Math.sin(a) * rr;
    if (!inWater(x, z) && !nearSpot(x, z, 1.6)) return { X: x, Z: z };
  }
  return { X: home.X, Z: home.Z };
}

SCENES.forEach((s) => {
  const p = spotPos[s.id];
  const sp = classifyScene(s);
  if (sp.variant === 'western' && PEOPLE_SKIP_SUB.includes(sp.westSub)) return;
  const crowd = ['memorial', 'theatre'].includes(sp.variant) ? 2 : 1;
  const roam = ['village', 'mountain', 'garden'].includes(sp.variant) ? 6.5 : 4.5;
  for (let i = 0; i < crowd; i++) {
    const home = { X: p.X, Z: p.Z };
    const start = pickNpcTarget(home, roam);
    const role = roleFor(sp);
    const person = makePerson(role);
    person.position.set(start.X, 0, start.Z);
    person.rotation.y = Math.random() * Math.PI * 2;
    scene.add(person);
    npcs.push({
      g: person, home, role, sceneId: s.id, target: pickNpcTarget(home, roam),
      state: 'idle', wait: 1 + Math.random() * 3,
      speed: 1.1 + Math.random() * 0.7, roam, t: Math.random() * 10, pose: 'stand'
    });
  }
});

/* NPC 巡逻状态机：停留张望 → 走向下一处 → 到达再停留；步行摆臂摆腿 */
function updateNpcs(dt) {
  for (const n of npcs) {
    n.t += dt;
    // 正在与玩家对话的 NPC 原地停留并面向玩家
    if (typeof gp !== 'undefined' && gp && gp.talkingNpc === n) {
      n.pose = 'stand';
      n.g.rotation.y = Math.atan2(playerState.pos.x - n.g.position.x, playerState.pos.z - n.g.position.z);
      animatePerson(n.g, 'stand', n.t);
      continue;
    }
    const dx = n.target.X - n.g.position.x;
    const dz = n.target.Z - n.g.position.z;
    const dist = Math.hypot(dx, dz);
    if (n.state === 'idle') {
      n.pose = 'stand';
      n.wait -= dt;
      if (n.wait <= 0) {
        n.target = pickNpcTarget(n.home, n.roam);
        n.state = 'walk';
      }
    } else {
      if (dist < 0.4) {
        n.state = 'idle';
        n.wait = 2 + Math.random() * 3.5;
        n.pose = 'stand';
      } else {
        n.pose = 'walk';
        const step = n.speed * dt;
        n.g.position.x += (dx / dist) * step;
        n.g.position.z += (dz / dist) * step;
        n.g.rotation.y = Math.atan2(dx, dz);
      }
    }
    animatePerson(n.g, n.pose, n.t);
  }
}

/* ---------- 第三人称行走漫游（玩家角色 + 动作姿态） ---------- */
const walk = { active: false, speed: 7, runSpeed: 12 };
const keys = {};
let yaw = Math.atan2(camera.position.x, camera.position.z);
let pitch = 0.35;
let dragging = false;
let lastX = 0, lastY = 0;

// 玩家角色 avatar（行走漫游时代表操控者）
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

/* 外层整体姿态：蹲压缩、趴伏低；摆臂/呼吸/起伏由 animatePerson 部件驱动 */
function applyPose(g, pose) {
  g.rotation.x = 0;
  g.scale.set(1, 1, 1);
  g.position.y = 0;
  if (pose === 'crouch') {
    g.scale.set(1, 0.72, 1);
  } else if (pose === 'prone') {
    g.rotation.x = Math.PI / 2;
    g.position.y = 0.22;
  }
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
    ix += tm.x; iz += tm.z;
  }
  ix = Math.max(-1, Math.min(1, ix));
  iz = Math.max(-1, Math.min(1, iz));

  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const move = new THREE.Vector3().addScaledVector(forward, iz).addScaledVector(right, ix);
  const moving = move.lengthSq() > 0;
  if (moving) move.normalize();

  const sprint = keys['shift'] && !st.prone && !st.crawl && gp.canSprint();
  let speed = walk.speed;
  if (st.prone) speed = 3.5;
  else if (st.crawl) speed = 2.2;
  else if (st.attackT > 0) speed = 3;
  else if (sprint) speed = walk.runSpeed;
  const dx = move.x * speed * dt, dz = move.z * speed * dt;
  const nx = Math.max(-118, Math.min(118, st.pos.x + dx));
  if (!blocked(nx, st.pos.z)) st.pos.x = nx;
  const nz = Math.max(-95, Math.min(95, st.pos.z + dz));
  if (!blocked(st.pos.x, nz)) st.pos.z = nz;

  // 跳跃重力与落地
  if (!st.grounded || st.pos.y > 0) {
    st.vy -= 18 * dt;
    st.pos.y += st.vy * dt;
    if (st.pos.y <= 0) { st.pos.y = 0; st.vy = 0; st.grounded = true; }
  }
  if (st.attackT > 0) { st.attackT -= dt; if (st.attackT < 0) st.attackT = 0; }

  // 姿态判定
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
  applyPose(player, st.pose);
  st.t = (st.t || 0) + dt;
  animatePerson(player, st.pose, st.t);

  // 第三人称相机：绕角色后上方球坐标跟随，始终看向角色
  const eyeH = st.pose === 'prone' ? 0.9 : st.pose === 'crawl' ? 0.85 : st.pose === 'crouch' ? 1.2 : 1.7;
  const camDist = st.pose === 'prone' ? 3.2 : 4.2;
  const camTarget = new THREE.Vector3(st.pos.x, st.pos.y + eyeH * 0.8, st.pos.z);
  const horiz = camDist * Math.cos(pitch);
  const camY = camTarget.y + camDist * Math.sin(pitch);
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
  walkHint.style.display = on ? 'block' : 'none';
  document.body.classList.toggle('walking', on); // 行走模式隐藏环绕专用 UI，避免与游戏 HUD 重叠
  labels.forEach((l) => { l.visible = !on; });
  player.visible = on;
  touch.setVisible(on);
  if (on) {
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
  const hits = pick(e);
  if (hits.length) window.YMY.openPanel(window.YMY.byId(hits[0].object.userData.sceneId));
});
renderer.domElement.addEventListener('pointermove', (e) => {
  renderer.domElement.style.cursor = pick(e).length ? 'pointer' : 'grab';
});

/* ---------- 自动巡游 ---------- */
function spotStop(id) {
  const p = spotPos[id];
  return { pos: [p.X, 7, p.Z + 14], target: [p.X, 3, p.Z] };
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
  { pos: [spotPos['zhengdaguangming'].X, 8, spotPos['zhengdaguangming'].Z + 16], target: [spotPos['zhengdaguangming'].X, 3, spotPos['zhengdaguangming'].Z] },
  { pos: [spotPos['jiuzhou'].X, 8, spotPos['jiuzhou'].Z + 16], target: [spotPos['jiuzhou'].X, 3, spotPos['jiuzhou'].Z] },
  { pos: [spotPos['shangxiatiantian'].X, 7, spotPos['shangxiatiantian'].Z + 15], target: [spotPos['shangxiatiantian'].X, 3, spotPos['shangxiatiantian'].Z] },
  { pos: [spotPos['hongciyonghu'].X, 8, spotPos['hongciyonghu'].Z + 15], target: [spotPos['hongciyonghu'].X, 3, spotPos['hongciyonghu'].Z] },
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
window.__DEBUG = { scene, camera, controls, mixers, THREE, walk, spotPos, classifyScene, makePerson, player, playerState, animatePerson, npcs, touch, colliders, gp };
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  mixers.forEach((m) => m.update(dt));
  updateNpcs(dt);
  if (walk.active) updateWalk(dt); else controls.update();
  gp.update(dt);
  // 环绕模式下，靠近某景时隐藏其标签，避免压顶遮挡建筑
  if (!walk.active) {
    labelMeta.forEach(({ sprite, X, Z }) => {
      const d = Math.hypot(camera.position.x - X, camera.position.z - Z);
      sprite.visible = d > 18;
    });
  }
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
