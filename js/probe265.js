// #265 样板目检探针：骨骼感知归一化 + 自动播 idle，规避 rest 飞散顶点撑大包围盒
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const q = new URLSearchParams(location.search);
const modelName = q.get('m') || 'StylizedChar';
const app = document.getElementById('app');
const info = document.getElementById('info');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeef2f5);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.01, 200);
camera.position.set(0, 0.15, 3.4);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.15));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -4; sun.shadow.camera.right = 4;
sun.shadow.camera.top = 4; sun.shadow.camera.bottom = -4;
scene.add(sun);

const GROUND_Y = -1.2;
const grid = new THREE.GridHelper(10, 20, 0x99aabb, 0xccddee);
grid.position.y = GROUND_Y;
scene.add(grid);
const ground = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshStandardMaterial({ color: 0xdfe7ee, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = GROUND_Y;
ground.receiveShadow = true;
scene.add(ground);

// 骨骼世界位置包围盒（蒙皮人物应以骨骼为准，避免 rest 几何顶点飞散）
function boneWorldBox(root) {
  const box = new THREE.Box3();
  let n = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o.isBone) {
      box.expandByPoint(o.getWorldPosition(new THREE.Vector3()));
      n++;
    }
  });
  if (n === 0 || box.isEmpty()) {
    root.traverse((o) => {
      if (o.isMesh) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
      }
    });
  }
  return box;
}

function setView(v) {
  if (v === 'front') camera.position.set(0, 0.15, 3.4);
  else if (v === 'side') camera.position.set(3.4, 0.15, 0);
  else if (v === 'top') camera.position.set(0.001, 3.2, 0.001);
  else camera.position.set(2.2, 1.4, 3.0);
  controls.target.set(0, 0, 0);
  controls.update();
}
window.__INSPECT = { setView, shot: () => { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); } };

const loader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath(new URL('./vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href);
loader.setDRACOLoader(draco);
const clock = new THREE.Clock();
let mixer = null;

loader.load(`assets/models/poc/${modelName}.glb`, (gltf) => {
  const root = gltf.scene;
  scene.add(root);
  root.updateMatrixWorld(true);

  const box0 = boneWorldBox(root);
  const size0 = box0.getSize(new THREE.Vector3());
  const maxAxis = Math.max(size0.x, size0.y, size0.z) || 1;
  root.scale.setScalar(2.2 / maxAxis);
  root.updateMatrixWorld(true);

  const box = boneWorldBox(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y += (GROUND_Y - box.min.y);
  root.updateMatrixWorld(true);

  let meshes = 0, verts = 0, tris = 0, bones = 0;
  root.traverse((o) => {
    if (o.isBone) bones++;
    if (o.isMesh) {
      meshes++;
      o.castShadow = true; o.receiveShadow = true;
      const g = o.geometry;
      if (g.attributes.position) verts += g.attributes.position.count;
      if (g.index) tris += g.index.count / 3;
      else if (g.attributes.position) tris += g.attributes.position.count / 3;
    }
  });

  const infoLines = [
    `${modelName}.glb`,
    `bones=${bones} meshes=${meshes} verts=${verts} tris=${Math.round(tris)}`,
    `clips=${(gltf.animations || []).map((a) => a.name).join(' | ')}`,
  ];
  info.textContent = infoLines.join('\n');

  if (gltf.animations && gltf.animations.length) {
    const clip = gltf.animations.find((a) => /Iddle|Idle|Chating|Wave|Stand/i.test(a.name)) || gltf.animations[0];
    mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
  }
  window.__INSPECT_READY__ = true;
  setView('front');
}, undefined, (e) => {
  info.textContent = `LOAD FAIL: ${(e && e.message) || e}`;
  window.__INSPECT_READY__ = true;
});

document.querySelectorAll('#views button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.v)));

function tick() {
  requestAnimationFrame(tick);
  const dt = clock.getDelta();
  if (mixer) mixer.update(dt);
  controls.update();
  renderer.render(scene, camera);
}
tick();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
