// #272 树种程序化几何目检探针：并排摆放各树种，统计三角形数，复核冠形/枝干补强
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeTree } from './buildings.js?v=46';

const app = document.getElementById('app');
const info = document.getElementById('info');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeef2f5);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 10, 19);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 1.6, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.15));
const sun = new THREE.DirectionalLight(0xffffff, 2.0);
sun.position.set(5, 9, 6);
sun.castShadow = true;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({ color: 0xdfe7ee, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const qk = new URLSearchParams(location.search).get('k');
const kinds = (qk ? [qk] : ['willow', 'pine', 'cypress', 'locust', 'peach', 'plane', 'blossom', 'magnolia', 'crabapple', 'phoenix', 'lilac', 'pomegranate']);
const COLS = 4, GAP = 4.4;
const lines = [];
kinds.forEach((k, i) => {
  const t = makeTree(k, 1);
  const col = i % COLS, row = Math.floor(i / COLS);
  t.position.set(kinds.length === 1 ? 0 : (col - (COLS - 1) / 2) * GAP, 0, kinds.length === 1 ? 0 : (row - 1.5) * GAP);
  scene.add(t);
  let tris = 0, meshes = 0;
  t.traverse(o => { if (o.isMesh) { meshes++; const g = o.geometry; tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3; } });
  lines.push(`${k}: meshes=${meshes} tris=${Math.round(tris)}`);
});
info.textContent = `树种预览（${kinds.length}）\n` + lines.join('\n');
if (kinds.length === 1) { camera.position.set(0, 2.4, 5.4); controls.target.set(0, 1.7, 0); }

window.__INSPECT_READY__ = true;
function tick() {
  requestAnimationFrame(tick);
  controls.update();
  renderer.render(scene, camera);
}
tick();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
