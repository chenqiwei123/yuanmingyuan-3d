import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* ---------- 基础场景 ---------- */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x18201d);
scene.fog = new THREE.Fog(0x18201d, 200, 420);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 125, 95);

const renderer = new THREE.WebGLRenderer({ antialias: true });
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
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, transparent: true, opacity: 0.55 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(cx, 0.02, cz);
  scene.add(m);
}
patch(-35, -15, 120, 110, 0x55704a);   // 圆明园
patch(55, -25, 85, 95, 0x6b6a4a);      // 长春园
patch(20, 58, 95, 72, 0x6b5a44);       // 绮春园

/* ---------- 点位 ---------- */
const pickTargets = [];
const byGarden = { '圆明园': [], '长春园': [], '绮春园': [] };

function toWorld(x, y) {
  return { X: (x - 535) * 0.28, Z: (y - 415) * 0.28 };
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

window.SCENES.scenes.forEach((s) => {
  const { X, Z } = toWorld(s.x, s.y);
  const done = s.status === 'done';
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(done ? 1.7 : 1.0, 20),
    new THREE.MeshBasicMaterial({ color: done ? 0xc9a35c : 0x6b6350 })
  );
  dot.rotation.x = -Math.PI / 2;
  dot.position.set(X, 0.06, Z);
  dot.userData.sceneId = s.id;
  scene.add(dot);
  pickTargets.push(dot);
  byGarden[s.garden].push(dot);

  if (done) {
    const label = makeLabel(s.name);
    label.position.set(X, 4.5, Z);
    scene.add(label);
  }
});

/* ---------- 点击 ---------- */
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function pick(e) {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(pointer, camera);
  return ray.intersectObjects(pickTargets, false);
}
renderer.domElement.addEventListener('click', (e) => {
  const hits = pick(e);
  if (hits.length) YMY.openPanel(YMY.byId(hits[0].object.userData.sceneId));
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
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
