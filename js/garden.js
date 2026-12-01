import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { buildBuilding, makeTree, makeRock, classifyScene } from './buildings.js?v=4';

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

function water(x, z, r, sx = 1, sz = 1) {
  const w = new THREE.Mesh(
    new THREE.CircleGeometry(r, 40),
    new THREE.MeshStandardMaterial({ color: 0x3f6d76, roughness: 0.18, metalness: 0.1 })
  );
  w.rotation.x = -Math.PI / 2;
  w.position.set(x, 0.04, z);
  w.scale.set(sx, sz, 1);
  scene.add(w);
}
water(-18, 6, 26, 1.25, 0.9);    // 后湖
water(40, -40, 20, 1.2, 0.9);    // 福海水面
water(58, 48, 16, 1.3, 0.8);     // 绮春湖面

/* ---------- 真实 glb 模型 ---------- */
const draco = new DRACOLoader();
draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(draco);
const mixers = [];

function loadModel(id, url) {
  const s = byId(id);
  const { X, Z } = toWorld(s.x, s.y);
  gltfLoader.load(url, (gltf) => {
    const obj = gltf.scene;
    obj.position.set(X, 0, Z);
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(obj);
    if (gltf.animations && gltf.animations.length) {
      const mixer = new THREE.AnimationMixer(obj);
      gltf.animations.forEach((c) => mixer.clipAction(c).play());
      mixers.push(mixer);
    }
  });
}
loadModel('haiyantang', 'assets/models/haiyantang.glb');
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
  const { X, Z } = toWorld(s.x, s.y);
  spotPos[s.id] = { X, Z };

  // 两个 glb 已单独加载，其余生成程序化建筑
  if (s.id !== 'haiyantang' && s.id !== 'xieqiqu') {
    const b = buildBuilding(s);
    b.position.set(X, 0, Z);
    scene.add(b);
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

/* ---------- 植被与山石点缀（避开点位） ---------- */
const treeKinds = ['pine', 'willow', 'plane'];
for (let i = 0; i < 90; i++) {
  const x = (Math.random() - 0.5) * 240;
  const z = (Math.random() - 0.5) * 200;
  const near = Object.values(spotPos).some((p) => Math.hypot(p.X - x, p.Z - z) < 7);
  if (near) continue;
  const t = makeTree(treeKinds[i % 3], 0.7 + Math.random() * 0.7);
  t.position.set(x, 0, z);
  scene.add(t);
}
for (let i = 0; i < 26; i++) {
  const r = makeRock(0.6 + Math.random() * 0.9);
  r.position.set((Math.random() - 0.5) * 220, 0.3, (Math.random() - 0.5) * 180);
  scene.add(r);
}

/* ---------- 第一人称行走漫游 ---------- */
const walk = { active: false, speed: 9, height: 1.7 };
const keys = {};
let yaw = Math.atan2(camera.position.x, camera.position.z);
let pitch = 0;
let dragging = false;
let lastX = 0, lastY = 0;

window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; });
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
  pitch = Math.max(-1.2, Math.min(1.2, pitch));
  lastX = e.clientX; lastY = e.clientY;
});

function updateWalk(dt) {
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0; forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const step = walk.speed * dt * (keys['shift'] ? 1.8 : 1);
  if (keys['w'] || keys['arrowup']) camera.position.addScaledVector(forward, step);
  if (keys['s'] || keys['arrowdown']) camera.position.addScaledVector(forward, -step);
  if (keys['a'] || keys['arrowleft']) camera.position.addScaledVector(right, -step);
  if (keys['d'] || keys['arrowright']) camera.position.addScaledVector(right, step);
  camera.position.x = Math.max(-118, Math.min(118, camera.position.x));
  camera.position.z = Math.max(-95, Math.min(95, camera.position.z));
  camera.position.y = walk.height;
  camera.rotation.order = 'YXZ';
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;
}

const btnMode = document.getElementById('btn-mode');
const walkHint = document.getElementById('walk-hint');
function setWalkMode(on) {
  walk.active = on;
  controls.enabled = !on;
  btnMode.textContent = on ? '● 行走漫游' : '○ 环绕观察';
  btnMode.classList.toggle('primary', on);
  walkHint.style.display = on ? 'block' : 'none';
  labels.forEach((l) => { l.visible = !on; });
  if (on) {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    yaw = Math.atan2(dir.x, dir.z);
    pitch = Math.asin(dir.y);
  }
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
window.__DEBUG = { scene, camera, controls, mixers, THREE, walk, spotPos, classifyScene };
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  mixers.forEach((m) => m.update(dt));
  if (walk.active) updateWalk(dt); else controls.update();
  // 环绕模式下，靠近某景时隐藏其标签，避免压顶遮挡建筑
  if (!walk.active) {
    labelMeta.forEach(({ sprite, X, Z }) => {
      const d = Math.hypot(camera.position.x - X, camera.position.z - Z);
      sprite.visible = d > 16;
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
