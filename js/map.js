import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { classifyScene } from './buildings.js?v=45';

/* ---------- 基础场景 ---------- */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x18201d);
scene.fog = new THREE.Fog(0x18201d, 200, 420);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 125, 95);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // #119b 双显卡机型优先独显
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 30;
controls.maxDistance = 260;

/* ---------- 光照 ---------- */
scene.add(new THREE.HemisphereLight(0xcfd8e6, 0x4a4436, 0.8));
const sun = new THREE.DirectionalLight(0xfff2d8, 1.3);
sun.position.set(50, 80, 30);
sun.castShadow = true;
scene.add(sun);

/* ---------- 底盘与分区色块 ---------- */
const base = new THREE.Mesh(
  new THREE.PlaneGeometry(320, 320),
  new THREE.MeshStandardMaterial({ color: 0x3a4436, roughness: 1 })
);
base.rotation.x = -Math.PI / 2;
base.receiveShadow = true;
scene.add(base);

function patch(cx, cz, w, d, color) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, transparent: true, opacity: 0.42 }) // #94 降透明度，弱化沙盘硬边色块
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(cx, 0.02, cz);
  scene.add(m);
}
patch(-35, -15, 120, 110, 0x5d7d52); // 圆明园：柔和青绿
patch(55, -25, 85, 95, 0x6f7d4e);    // 长春园：柔和黄绿（去灰黄）
patch(20, 58, 95, 72, 0x5f7a4a);     // 绮春园：柔和草绿（去棕褐补丁感，与 garden 协调）

// 四块主要水面（与全园漫游页一致）：后湖、福海、长春园西湖、绮春湖
function water(cx, cz, r, sx, sz) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r, 40),
    new THREE.MeshStandardMaterial({ color: 0x4f8a96, roughness: 0.28, transparent: true, opacity: 0.82 }) // #94 提亮湖蓝绿，与 garden 水面协调
  );
  m.rotation.x = -Math.PI / 2;
  m.scale.set(sx, sz, 1);
  m.position.set(cx, 0.03, cz);
  scene.add(m);
}
water(-60, 0, 13, 1.3, 1.0);
water(-4, -30, 20, 1.25, 1.0);
water(46, -43, 11.5, 1.2, 1.0);
water(62, 36, 13.5, 1.35, 0.85);

/* ---------- 点位低模建筑 ---------- */
const pickTargets = [];
const byGarden = { '圆明园': [], '长春园': [], '绮春园': [] };

function toWorld(x, y) {
  return { X: (x - 535) * 0.28, Z: (y - 415) * 0.28 };
}

// 与全园漫游页一致的点位避让偏移
const LAYOUT_FIX = {
  yuyueyuanfei: { dz: -6 },
  xifengxiuse: { dz: 3 },
  huifangshuyuan: { dx: -3 },
  wenyuange: { dx: 3 },
  ritianlinyu: { dz: -3 },
  tongleyuan: { dz: 3 },
  zuoshilinliu: { dx: 5 },
  louyuekaiyun: { dx: 7 },
  kuorandagong: { dx: -6, dz: -6 },
  hanqiuguan: { dz: 12 },
  tiandiyijiachun: { dx: -3 },
};

const matStone = new THREE.MeshStandardMaterial({ color: 0xcfc8b6, roughness: 0.9 });
const matWall = new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.95 });
const matRoofG = new THREE.MeshStandardMaterial({ color: 0x495257, roughness: 0.75 });
const matRoofGr = new THREE.MeshStandardMaterial({ color: 0x3f6b5d, roughness: 0.7 });
const matWest = new THREE.MeshStandardMaterial({ color: 0xbdb6a6, roughness: 0.85 });

/* 简化体块：台基 + 墙身 + 屋顶轮廓 */
function makeBlock(spec) {
  const g = new THREE.Group();
  const plat = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 3.6), matStone);
  plat.position.y = 0.25;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.9, 2.8), matWall);
  wall.position.y = 1.45;
  const roofMat = spec.variant === 'temple' ? matRoofGr : matRoofG;
  let roof;
  if (spec.variant === 'western') {
    roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 3.2), matWest);
  } else if (spec.variant === 'pavilion') {
    roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.6, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
  } else {
    roof = new THREE.Mesh(new THREE.ConeGeometry(2.7, 1.5, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
  }
  roof.position.y = 2.9;
  g.add(plat, wall, roof);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function makeLabel(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(24,29,25,0.9)';
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(6, 10, 244, 60, 14);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e6cf9a';
  ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 40);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
  sprite.scale.set(10, 3.1, 1);
  return sprite;
}

const mapLabels = []; // #113 沙盘世界标签（供屏幕空间避让）
window.SCENES.scenes.forEach((s) => {
  const base = toWorld(s.x, s.y);
  const fix = LAYOUT_FIX[s.id] || {};
  const X = base.X + (fix.dx || 0);
  const Z = base.Z + (fix.dz || 0);
  const spec = classifyScene(s);
  const block = makeBlock(spec);
  block.position.set(X, 0, Z);
  block.userData.sceneId = s.id;
  scene.add(block);
  pickTargets.push(block);
  byGarden[s.garden].push(block);

  if (s.status === 'done') {
    const label = makeLabel(s.name);
    label.position.set(X, 5.5, Z);
    scene.add(label);
    mapLabels.push({ sprite: label });
  }
});

/* ---------- 点击 ---------- */
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function pick(e) {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(pointer, camera);
  return ray.intersectObjects(pickTargets, true);
}
renderer.domElement.addEventListener('click', (e) => {
  const hits = pick(e);
  if (hits.length) {
    let obj = hits[0].object;
    while (obj && !obj.userData.sceneId) obj = obj.parent;
    if (obj) window.YMY.openPanel(window.YMY.byId(obj.userData.sceneId));
  }
});
renderer.domElement.addEventListener('pointermove', (e) => {
  renderer.domElement.style.cursor = pick(e).length ? 'pointer' : 'grab';
});

/* ---------- 筛选 ---------- */
document.querySelectorAll('.filter-bar .btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-bar .btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const g = btn.dataset.garden;
    Object.values(byGarden).flat().forEach((m) => (m.visible = true));
    if (g !== 'all') {
      Object.entries(byGarden).forEach(([garden, list]) => {
        list.forEach((m) => (m.visible = garden === g));
      });
    }
  });
});

/* ---------- 循环与自适应 ---------- */
window.__DEBUG = { camera, controls, renderer, mapLabels };
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  // #113 标签屏幕空间避让（沙盘总览）
  if (window.YMY && YMY.declutterLabels) YMY.declutterLabels({ camera, renderer, items: mapLabels, pad: 10, safeTop: 72, safeBottom: 54 });
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
