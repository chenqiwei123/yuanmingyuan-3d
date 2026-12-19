// #136 资产检视页 v2：?m=Koi[&anim=1]
// 骨骼感知包围盒 + 三视近景 + 相机/骨骼诊断，定位 SkinnedMesh 归一化与朝向问题
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const q = new URLSearchParams(location.search);
const modelName = q.get('m') || 'Koi';
const wantAnim = q.get('anim') === '1';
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
camera.position.set(2.2, 1.4, 3.0);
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

// 骨骼感知世界包围盒：SkinnedMesh.computeBoundingBox 考虑骨骼，再乘 mesh 世界矩阵
function computeWorldBox(root) {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    let local = null;
    if (o.isSkinnedMesh) {
      try { o.computeBoundingBox(); local = o.boundingBox; } catch (e) { local = null; }
    } else {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      local = o.geometry.boundingBox;
    }
    if (local && !local.isEmpty()) box.union(local.clone().applyMatrix4(o.matrixWorld));
  });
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
window.__INSPECT = {
  setView,
  box: null,
  shot: () => {
    renderer.render(scene, camera);
    if (window.__INSPECT.box) window.__INSPECT.box.camera = camera.position.toArray().map((x) => +x.toFixed(2));
    return renderer.domElement.toDataURL('image/png');
  }
};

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

  const boxGeo = new THREE.Box3().setFromObject(root);
  const boxSkin0 = computeWorldBox(root);
  const sizeGeo = boxGeo.getSize(new THREE.Vector3());
  const sizeSkin0 = boxSkin0.getSize(new THREE.Vector3());

  // 用骨骼感知包围盒归一化到最大轴 2.2
  const maxAxis = Math.max(sizeSkin0.x, sizeSkin0.y, sizeSkin0.z) || 1;
  root.scale.setScalar(2.2 / maxAxis);
  root.updateMatrixWorld(true);

  const box = computeWorldBox(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y += (GROUND_Y - box.min.y);
  root.updateMatrixWorld(true);

  const box2 = computeWorldBox(root);
  const size2 = box2.getSize(new THREE.Vector3());
  const axis = ['X', 'Y', 'Z'][size2.x >= size2.y && size2.x >= size2.z ? 0 : size2.y >= size2.z ? 1 : 2];

  const skins = [];
  let meshes = 0, verts = 0, tris = 0;
  root.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      o.castShadow = true; o.receiveShadow = true;
      const g = o.geometry;
      if (g.attributes.position) verts += g.attributes.position.count;
      if (g.index) tris += g.index.count / 3;
      else if (g.attributes.position) tris += g.attributes.position.count / 3;
      if (o.isSkinnedMesh) skins.push({ bones: o.skeleton ? o.skeleton.bones.length : -1, bindMode: o.bindMode, boneInverses: o.skeleton ? o.skeleton.boneInverses.length : 0 });
    }
  });

  const boxInfo = {
    model: modelName,
    anim: wantAnim,
    size: { x: +size2.x.toFixed(3), y: +size2.y.toFixed(3), z: +size2.z.toFixed(3) },
    longAxis: axis,
    geoSizeBeforeScale: { x: +sizeGeo.x.toFixed(3), y: +sizeGeo.y.toFixed(3), z: +sizeGeo.z.toFixed(3) },
    skinSizeBeforeScale: { x: +sizeSkin0.x.toFixed(3), y: +sizeSkin0.y.toFixed(3), z: +sizeSkin0.z.toFixed(3) },
    scale: +(2.2 / maxAxis).toFixed(5),
    min: { x: +box2.min.x.toFixed(3), y: +box2.min.y.toFixed(3), z: +box2.min.z.toFixed(3) },
    max: { x: +box2.max.x.toFixed(3), y: +box2.max.y.toFixed(3), z: +box2.max.z.toFixed(3) },
    meshes, verts, tris: Math.round(tris), skins,
    clips: (gltf.animations || []).map((a) => a.name),
    camera: null
  };
  window.__INSPECT.box = boxInfo;
  info.textContent =
    `${modelName}.glb  anim=${wantAnim}\n` +
    `最终 size x=${boxInfo.size.x} y=${boxInfo.size.y} z=${boxInfo.size.z} 长轴=${axis}\n` +
    `缩放前 geoBox=${JSON.stringify(boxInfo.geoSizeBeforeScale)}\n` +
    `缩放前 skinBox=${JSON.stringify(boxInfo.skinSizeBeforeScale)}  scale=${boxInfo.scale}\n` +
    `min=${JSON.stringify(boxInfo.min)} max=${JSON.stringify(boxInfo.max)}\n` +
    `meshes=${meshes} verts=${verts} tris=${boxInfo.tris} skins=${JSON.stringify(skins)}\n` +
    `clips=${boxInfo.clips.join(' | ')}`;

  if (wantAnim && gltf.animations && gltf.animations.length) {
    const clip = gltf.animations.find((a) => /Swimming_Normal|Swimming/i.test(a.name)) || gltf.animations[0];
    mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
  }
  window.__INSPECT_READY__ = true;
  setView('persp');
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
