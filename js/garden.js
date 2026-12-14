import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBuildings, makePerson, animatePerson, updateNpcs, buildNature, buildGrassField, classifyScene } from './buildings.js?v=36';
import { createNpcManager, makePerson as makeNpcPerson, animatePerson as animateNpcPerson, moveNpc, rescueNpc, buildLoopRoute, startRescue, stepRescue } from './npc.js?v=10';
import { buildNature as buildNature2 } from './nature.js?v=7';
import { createGameplay } from './gameplay.js?v=12';
import { createMobileControls } from './mobile.js?v=1';

/* ================= 基础场景 ================= */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc6e8);
scene.fog = new THREE.Fog(0xbcd6ea, 180, 460);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1200);
camera.position.set(0, 70, 120);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, -10);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 12;
controls.maxDistance = 320;

/* ================= 光照（昼夜） ================= */
const hemi = new THREE.HemisphereLight(0xdfeeff, 0x5a5240, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 1.35);
sun.position.set(60, 90, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -150; sun.shadow.camera.right = 150;
sun.shadow.camera.top = 150; sun.shadow.camera.bottom = -150;
sun.shadow.camera.far = 400;
scene.add(sun);
const moon = new THREE.DirectionalLight(0x9fb8e8, 0.0);
moon.position.set(-50, 80, -30);
scene.add(moon);

/* ================= 地面与水系 ================= */
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(360, 360),
  new THREE.MeshStandardMaterial({ color: 0x6f8f5a, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// 水面（后湖/福海/长春园湖/绮春湖）
const waters = [];
function addWater(cx, cz, rx, rz, color = 0x3f7f96) {
  const w = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.86 })
  );
  w.rotation.x = -Math.PI / 2;
  w.scale.set(rx, rz, 1);
  w.position.set(cx, 0.04, cz);
  w.receiveShadow = true;
  scene.add(w);
  waters.push({ mesh: w, base: color });
  return w;
}
addWater(-58, 4, 15, 11);
addWater(-6, -34, 24, 18);
addWater(48, -46, 13, 10);
addWater(64, 38, 16, 11);

/* ================= 坐标换算（官网 tile 535,415 原点，0.28 缩放） ================= */
function toWorld(x, y) {
  return { X: (x - 535) * 0.28, Z: (y - 415) * 0.28 };
}

/* ================= 点位避让微调（与 map.js 一致） ================= */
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

/* ================= 建筑 ================= */
const buildings = createBuildings(scene, THREE, { toWorld, LAYOUT_FIX });
const { group: bGroup, byId, walkSpots, buildAll } = buildings;
buildAll(window.SCENES.scenes);

/* ================= 自然（树/花/石/桥/岸） ================= */
const nature = buildNature(scene, THREE, { toWorld, LAYOUT_FIX, waters });

/* ================= 果岭短密草（#94） ================= */
const grassField = buildGrassField(scene, THREE, { toWorld, LAYOUT_FIX, waters });

/* ================= NPC 管理器（#97 全园巡游） ================= */
const npcMgr = createNpcManager(scene, THREE, { byId, walkSpots, waters, toWorld, LAYOUT_FIX });

/* ================= 玩法（救援/收集/昼夜） ================= */
const gameplay = createGameplay(scene, THREE, { camera, renderer, controls, byId, walkSpots, npcMgr, waters, toWorld, LAYOUT_FIX });

/* ================= 移动端摇杆 ================= */
const mobile = createMobileControls(camera, renderer.domElement, { controls, gameplay });

/* ================= 昼夜循环 ================= */
const dayNight = { t: 0.32, speed: 1 / 120 };
function applyDayNight() {
  const t = dayNight.t;
  const ang = t * Math.PI * 2 - Math.PI / 2;
  const elev = Math.sin(ang);
  const day = THREE.MathUtils.clamp(elev * 1.4 + 0.25, 0, 1);
  sun.position.set(Math.cos(ang) * 120, Math.max(10, elev * 120), 40);
  sun.intensity = 0.15 + day * 1.25;
  moon.intensity = (1 - day) * 0.35;
  hemi.intensity = 0.25 + day * 0.65;
  const sky = new THREE.Color(0x0b1026).lerp(new THREE.Color(0x9fc6e8), day);
  scene.background.copy(sky);
  scene.fog.color.copy(sky);
  renderer.toneMappingExposure = 0.75 + day * 0.35;
}
applyDayNight();

/* ================= 主循环 ================= */
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;
  dayNight.t = (dayNight.t + dt * dayNight.speed) % 1;
  applyDayNight();
  controls.update();
  npcMgr.update(dt, time);
  gameplay.update(dt, time);
  grassField.update(dt, time);
  nature.update(dt, time);
  renderer.render(scene, camera);
}
animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ================= 调试/验收钩子 ================= */
window.__DEBUG = { scene, camera, controls, renderer, THREE, walkSpots, dayNight, npcMgr, gameplay, grassField, nature, byId };
window.__glbReady = true;
