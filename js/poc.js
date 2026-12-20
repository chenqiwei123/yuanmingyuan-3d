// #136 视觉升级样板 v21：GLB 精模 + PBR + 骨骼动画 + 卡通描边
// 共享工具（骨骼感知包围盒/归一化接地/中心对齐/描边开关/材质收集/加载器）已抽至 js/glbkit.js；本文件只保留 PoC 场景搭建与动作驱动
// 模型/许可：Koi 锦鲤(CC0,骨骼游泳,长轴Z/头朝+Z)、Stork 白鹳(MIT,扇翅)、Mallard 绿头鸭/Duckling 小黄鸭/Goose 加拿大雁(CC-BY 需署名,静态,代码驱动游动/踱步)、
//   gazebo_q 凉亭(CC0)、lantern_g 灯笼/willow_g 垂柳(CC-BY)、pine_q 油松(CC0)；哪吒·殿宇·油松·垂柳·古槐·碧桃为混元3D 免费额度 PBR 精模（接入压缩 opt 版，几何量化 + WebP 贴图，无需外部 decoder）
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { noOutline, collectMaterials, createPlacer } from './glbkit.js';

const app = document.getElementById('app');
const statusText = document.getElementById('statusText');
const dot = document.getElementById('dot');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xaed8ee);
scene.fog = new THREE.Fog(0xcfe6f0, 75, 190);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 600);
camera.position.set(22, 14, 30);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 3, -2);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 3.2; // PoC 允许近景特写（hero/fish 机位距离可 <5）；转正主站由主站 controls 自行设定
controls.maxDistance = 90;
controls.autoRotateSpeed = 0.7;

// ---------- 灯光 ----------
const hemi = new THREE.HemisphereLight(0xdff3ff, 0x8a9a6b, 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 3.0);
sun.position.set(-20, 30, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -46; sun.shadow.camera.right = 46;
sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 110;
sun.shadow.bias = -0.00035; sun.shadow.normalBias = 0.03;
scene.add(sun);
const fill = new THREE.DirectionalLight(0xcfe0ff, 0.55);
fill.position.set(22, 14, -18);
scene.add(fill);

// 池塘参数（草地挖洞 / 水体 / 鱼鸟运动共用）
const WATER = { x: 11, z: 9, rx: 12.5, rz: 8.2, bottomY: -0.85, surfaceY: -0.06 };

// ---------- 草地（带池塘椭圆洞，形成真正凹陷的水面） ----------
const groundShape = new THREE.Shape();
groundShape.absarc(0, 0, 110, 0, Math.PI * 2, false);
const pondHole = new THREE.Path();
// Shape 经 rotation.x=-PI/2 后 (sx,sy)->世界(sx,0,-sy)，故 hole 中心 sy=-WATER.z
pondHole.absellipse(WATER.x, -WATER.z, WATER.rx, WATER.rz, 0, Math.PI * 2, true);
groundShape.holes.push(pondHole);
const ground = new THREE.Mesh(
  new THREE.ShapeGeometry(groundShape, 72),
  noOutline(new THREE.MeshStandardMaterial({ color: 0x86b563, roughness: 0.96 }))
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// 池底（深色，加深到 -0.85 以容纳卡通锦鲤的大背鳍）
const pondBottom = new THREE.Mesh(
  new THREE.CircleGeometry(1, 72),
  noOutline(new THREE.MeshStandardMaterial({ color: 0x3a6157, roughness: 1 }))
);
pondBottom.rotation.x = -Math.PI / 2;
pondBottom.scale.set(WATER.rx, WATER.rz, 1);
pondBottom.position.set(WATER.x, WATER.bottomY, WATER.z);
pondBottom.receiveShadow = true;
scene.add(pondBottom);

// 池壁（椭圆浅盆侧壁，从池底到岸面 y=0）
const wallH = -WATER.bottomY;
const pondWall = new THREE.Mesh(
  new THREE.CylinderGeometry(1, 1, wallH, 72, 1, true),
  noOutline(new THREE.MeshStandardMaterial({ color: 0x6b5a44, roughness: 1, side: THREE.DoubleSide }))
);
pondWall.scale.set(WATER.rx, 1, WATER.rz);
pondWall.position.set(WATER.x, WATER.bottomY + wallH / 2, WATER.z);
scene.add(pondWall);

// 水面（更透更浅，让水下锦鲤显色；depthWrite 关闭以便看到水下鱼）
const waterMat = noOutline(new THREE.MeshStandardMaterial({
  color: 0x5cb6d4, roughness: 0.08, metalness: 0.1,
  transparent: true, opacity: 0.45, envMapIntensity: 1.6, depthWrite: false
}));
const water = new THREE.Mesh(new THREE.CircleGeometry(1, 72), waterMat);
water.rotation.x = -Math.PI / 2;
water.scale.set(WATER.rx, WATER.rz, 1);
water.position.set(WATER.x, WATER.surfaceY, WATER.z);
water.receiveShadow = true;
scene.add(water);

const glint = new THREE.Mesh(
  new THREE.CircleGeometry(1, 48),
  noOutline(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, depthWrite: false }))
);
glint.rotation.x = -Math.PI / 2;
glint.scale.set(3.0, 1.0, 1);
glint.position.set(WATER.x - 2, WATER.surfaceY + 0.02, WATER.z - 1);
scene.add(glint);

// ---------- 树（柳/松/桃，圆润卡通） ----------
function makeTree(x, z, s, kind) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 1.7 * s, 8),
    new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.9 })
  );
  trunk.position.y = 0.85 * s; trunk.castShadow = true; trunk.receiveShadow = true;
  g.add(trunk);
  const palette = {
    willow: [0x74b84f, 0x86c85e, 0x67a847],
    pine: [0x3f7a4a, 0x356b41, 0x4a8a55],
    peach: [0xf2a7c3, 0xf6bdd2, 0xee93b6]
  }[kind] || [0x74b84f, 0x86c85e, 0x67a847];
  if (kind === 'pine') {
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry((1.25 - i * 0.28) * s, 1.5 * s, 10),
        new THREE.MeshStandardMaterial({ color: palette[i], roughness: 0.9 })
      );
      cone.position.y = (1.7 + i * 0.85) * s; cone.castShadow = true; cone.receiveShadow = true;
      g.add(cone);
    }
  } else {
    const blobs = [[0, 2.35, 0, 1.25], [-0.75, 2.05, 0.2, 0.85], [0.75, 2.1, -0.15, 0.9], [0.1, 2.75, 0.1, 0.8]];
    blobs.forEach((b, i) => {
      const sph = new THREE.Mesh(
        new THREE.SphereGeometry(b[3] * s, 14, 12),
        new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.85 })
      );
      sph.position.set(b[0] * s, b[1] * s, b[2] * s);
      sph.castShadow = true; sph.receiveShadow = true;
      g.add(sph);
    });
    if (kind === 'willow') {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const tw = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02 * s, 0.03 * s, 1.1 * s, 5),
          new THREE.MeshStandardMaterial({ color: 0x6fae4e, roughness: 0.9 })
        );
        tw.position.set(Math.cos(a) * 1.0 * s, 1.75 * s, Math.sin(a) * 1.0 * s);
        tw.rotation.z = Math.cos(a) * 0.18; tw.rotation.x = -Math.sin(a) * 0.18;
        g.add(tw);
      }
    }
  }
  g.position.set(x, 0, z);
  scene.add(g);
  return g;
}
// 全部布置在池塘洞外（椭圆归一化距离 >1），塘边留垂柳拂水
// 外围/远景程序化树（圆润卡通，作 LOD 背景）；塘边近景柳/松/柏用 GLB 精模（见 boot tasks）
// 东北塘边保留程序化桃树，与 GLB 垂柳形成“桃柳相间”（cherry_g 花树树冠/树干比例失衡，弃用）
[
  [-9.5, -9, 1.25, 'pine'], [-13, -1, 1.1, 'willow'],
  [21.2, 1.6, 1.05, 'peach'], [2.0, 18.2, 1.0, 'willow'], [23.5, 15.5, 1.15, 'willow'],
  [-4, 13, 0.95, 'peach'], [22, 4, 1.0, 'pine'], [-16, 8, 1.0, 'willow']
].forEach((t) => makeTree(t[0], t[1], t[2], t[3]));

// ---------- 石头（移到塘外草地上；南岸观景位附近不放抢戏大石） ----------
function makeRock(x, z, s) {
  const r = new THREE.Mesh(
    new THREE.DodecahedronGeometry(s, 0),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.95, flatShading: true })
  );
  r.position.set(x, s * 0.45, z);
  r.rotation.set(Math.random() * 0.6, Math.random() * Math.PI, Math.random() * 0.4);
  r.castShadow = true; r.receiveShadow = true;
  scene.add(r);
}
[
  [WATER.x - WATER.rx - 0.7, WATER.z + 2, 0.7], [WATER.x + WATER.rx + 0.7, WATER.z - 2.5, 0.55],
  [WATER.x + 4.5, WATER.z + WATER.rz + 0.5, 0.5]
].forEach((r) => makeRock(r[0], r[1], r[2]));

// 凉亭八角石台基（承托 gazebo_q；简单基座，非建筑样式拼装）
const gazeboBase = new THREE.Mesh(
  new THREE.CylinderGeometry(2.35, 2.55, 0.35, 8),
  new THREE.MeshStandardMaterial({ color: 0xc9c2b2, roughness: 0.92 })
);
gazeboBase.position.set(-3.8, 0.175, 4.2);
gazeboBase.castShadow = true; gazeboBase.receiveShadow = true;
scene.add(gazeboBase);

// ---------- 荷叶 + 荷花（贴水面） ----------
const lotusGroup = new THREE.Group();
const leafMat = noOutline(new THREE.MeshStandardMaterial({ color: 0x4f9e4a, roughness: 0.8, side: THREE.DoubleSide }));
const petalMat = noOutline(new THREE.MeshStandardMaterial({ color: 0xf7a8c8, roughness: 0.6 }));
const coreMat = noOutline(new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.5 }));
for (let i = 0; i < 16; i++) {
  const a = Math.random() * Math.PI * 2;
  const rr = Math.sqrt(Math.random()) * 0.82;
  const x = WATER.x + Math.cos(a) * WATER.rx * rr;
  const z = WATER.z + Math.sin(a) * WATER.rz * rr;
  const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.42 + Math.random() * 0.22, 18), leafMat);
  leaf.rotation.x = -Math.PI / 2; leaf.position.set(x, WATER.surfaceY + 0.03, z); leaf.receiveShadow = true;
  lotusGroup.add(leaf);
  if (i % 4 === 0) {
    const fg = new THREE.Group();
    for (let p = 0; p < 7; p++) {
      const pa = (p / 7) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), petalMat);
      petal.scale.set(1, 0.55, 1.7);
      petal.position.set(Math.cos(pa) * 0.15, 0.06, Math.sin(pa) * 0.15);
      petal.rotation.y = -pa;
      fg.add(petal);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), coreMat);
    core.position.y = 0.1; fg.add(core);
    fg.position.set(x, WATER.surfaceY + 0.11, z);
    fg.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    lotusGroup.add(fg);
  }
}
scene.add(lotusGroup);

// ---------- GLB 精模加载 ----------
const loader = new GLTFLoader();
const mixers = [];
const loaded = {};
const clock = new THREE.Clock();
const swimmers = [];  // 锦鲤运动参数
const flyers = [];    // 白鹳运动参数
const heroActors = [];// 主角观景位 Idle/Wave 状态机（骨骼动画角色，如蓝兔占位）
const idleChars = []; // 无骨骼精模主角（哪吒）：包 body 做踏莲浮动/轻摆/微转身
const floaters = [];  // 水面鸭群（静态 GLB，代码驱动游动 + 摇摆）
const landbirds = []; // 岸边鹅（落地踱步 + 颠簸）

const placeModel = createPlacer(loader, scene, mixers, loaded);

const VIEWS = {
  overview: { pos: [22, 22, 40], tgt: [10, 1.5, 3] },
  hall: { pos: [11, 4.8, 12.8], tgt: [11, 3.4, -5.6] },
  hero: { pos: [10, 1.68, 25.0], tgt: [10, 1.08, 20.8] },
  birds: { pos: [15.5, 5.2, 17.5], tgt: [11, 3.6, 9] },
  pond: { pos: [15.5, 7.5, 16.5], tgt: [11, -0.35, 9] },
  // fish 南岸外中近景低角度：相机在池塘南缘外(z=18.2)，距最近鸭路径(z≈14.7)约4.6m不贴脸；低俯角(约12°)让背景殿宇屋脊少裁切，目标略抬(y=0.15)兼顾水面鱼群
  fish: { pos: [13.0, 2.0, 18.2], tgt: [11.0, 0.15, 9.6] },
  // #168 混元写实鸭样板岸边近景：东南岸外朝西看 duckH1 与 goose1 并排
  duckH: { pos: [24.5, 1.7, 22.8], tgt: [20.8, 0.5, 19.2] }
};
function setView(name) {
  const v = VIEWS[name]; if (!v) return;
  camera.position.set(...v.pos);
  controls.target.set(...v.tgt);
  controls.update();
}

async function boot() {
  const tasks = [
    // 主建筑：腾讯混元3D 免费额度生成的清代重檐歇山官式大殿（PBR 贴图高模，PoC 直载；转正主站需 Draco/Meshopt+KTX2+LOD）
    // 原始盒 2.2(x)×1.286(y)×1.571(z)，正面朝 +Z（inspect front 相机在 +Z 见正立面）；targetH=7.2 → 宽约12.3/深约8.8
    // 落位池塘正北中轴 (11,-5.6)，台基南缘 z≈-1.2，与池塘北缘 z=0.8 留约2.0岸线；正面朝南(+Z)隔水望南岸主角
    placeModel('assets/models/poc/qingdian_opt.glb', { name: 'hall', x: 11, z: -5.6, targetH: 7.2, rotY: 0, noOutline: true }),
    // 塘边红瓦木构凉亭(CC0)作水榭，落于八角石台基上；红灯笼(CC-BY)置于亭下
    placeModel('assets/models/poc/gazebo_q.glb', { name: 'gazebo', x: -3.8, y: 0.35, z: 4.2, targetH: 3.6, rotY: 0.9 }),
    placeModel('assets/models/poc/lantern_g.glb', { name: 'lantern1', x: -3.0, y: 0.35, z: 4.9, targetH: 1.4, rotY: 0 }),
    // 近景 GLB 树（描边统一风格）：嫩绿垂柳×2(CC-BY)；深绿油松×3(CC0)按历史格局环列殿宇东西两侧（矮松在高殿后方会被挡，故置两侧）
    placeModel('assets/models/poc/willow_g.glb', { name: 'willow1', x: -2.7, z: 10.5, targetLen: 5.0, lenAxis: 'x', rotY: 0.3 }),
    placeModel('assets/models/poc/willow_g.glb', { name: 'willow2', x: 24.5, z: 8.0, targetLen: 4.6, lenAxis: 'x', rotY: -0.4 }),
    placeModel('assets/models/poc/pine_q.glb', { name: 'pine1', x: 19.8, z: -8.8, targetH: 4.8, rotY: 0.3, noOutline: true }),
    placeModel('assets/models/poc/pine_q.glb', { name: 'pine2', x: 19.6, z: -3.6, targetH: 4.2, rotY: 1.1, noOutline: true }),
    placeModel('assets/models/poc/pine_q.glb', { name: 'pine3', x: 2.6, z: -6.2, targetH: 4.5, rotY: 0.6, noOutline: true }),
    // 混元3D 免费额度生成油松（PBR 高模压缩 opt 版，74,868 面/1.84MB，无蒙皮无动画，落地对齐）；与 pine_q 低模松做 A/B 对照，置殿宇西北侧塘外
    placeModel('assets/models/poc/pine_opt.glb', { name: 'pineH1', x: -2.5, z: -7.5, targetH: 4.6, rotY: 0.4, noOutline: true }),
    // 混元3D 免费额度生成垂柳（Express 极速版 PBR，压缩 opt 版 43,283 面/1.32MB，无蒙皮无动画，落地对齐）；与 willow_g 低模柳做 A/B 对照，置池南岸水边
    placeModel('assets/models/poc/willow_opt.glb', { name: 'willowH1', x: 5.0, z: 15.5, targetH: 4.2, rotY: 0.5, noOutline: true }),
    // 混元3D 免费额度生成古槐（Express PBR，压缩 opt 版 47,506 面/1.36MB，阔叶落叶乔木伞形冠，无蒙皮无动画，落地对齐）；补阔叶伴生树，置殿北草地
    placeModel('assets/models/poc/locust_opt.glb', { name: 'locustH1', x: 16.5, z: -9.0, targetH: 4.8, rotY: 0.2, noOutline: true }),
    // 混元3D 免费额度生成碧桃（Express PBR，压缩 opt 版 46,172 面/1.50MB，粉白花簇花树，无蒙皮无动画，落地对齐）；补花树伴生，置东南岸草地
    placeModel('assets/models/poc/peach_opt.glb', { name: 'peachH1', x: 22.0, z: 13.5, targetH: 3.8, rotY: -0.3, noOutline: true }),
    // 白鹳：中心对齐，翼展 1.7，盘旋于池塘上空
    placeModel('assets/models/poc/Stork.glb', { name: 'stork1', x: WATER.x, y: 4.6, z: WATER.z, targetLen: 1.7, center: true, glossy: true, anim: 'storkFly_B_' }),
    // 锦鲤：骨骼感知包围盒，长轴 Z（头朝 +Z），中心对齐，体长错落，置于水体中上部
    placeModel('assets/models/poc/Koi.glb', { name: 'koi1', x: WATER.x, y: -0.40, z: WATER.z, targetLen: 1.0, lenAxis: 'z', center: true, glossy: true, anim: 'Swimming_Normal' }),
    placeModel('assets/models/poc/Koi.glb', { name: 'koi2', x: WATER.x, y: -0.44, z: WATER.z, targetLen: 0.8, lenAxis: 'z', center: true, glossy: true, anim: 'Swimming_Normal' }),
    placeModel('assets/models/poc/Koi.glb', { name: 'koi3', x: WATER.x, y: -0.38, z: WATER.z, targetLen: 1.25, lenAxis: 'z', center: true, glossy: true, anim: 'Swimming_Fast' }),
    // Q 版主角：腾讯混元3D 哪吒精模（PBR 纹理，双髻红绸莲花袍+莲花祥云座，脸朝 +Z，落地对齐；无骨骼→代码踏莲浮动）
    // 原始盒 1.334(x)×2.2(y)×0.757(z)（含莲花座），正面朝 +Z；targetH=1.9 含座，人物本体约 1.5
    placeModel('assets/models/poc/nazha_opt.glb', { name: 'nazha1', x: 10, y: 0, z: 20.8, targetH: 1.9, center: false, glossy: true }),
    // 水面鸭群（静态 CC-BY，中心对齐；绿头鸭长轴 Z/头朝 +Z，小黄鸭按高度归一化），代码驱动游动
    placeModel('assets/models/poc/Mallard.glb', { name: 'duck1', x: WATER.x, y: -0.01, z: WATER.z, targetLen: 1.1, lenAxis: 'z', center: true, glossy: true }),
    placeModel('assets/models/poc/Mallard.glb', { name: 'duck2', x: WATER.x, y: -0.01, z: WATER.z, targetLen: 0.92, lenAxis: 'z', center: true, glossy: true }),
    placeModel('assets/models/poc/Duckling.glb', { name: 'duck3', x: WATER.x, y: -0.02, z: WATER.z, targetH: 0.82, center: true, glossy: true }),
    // 岸边加拿大雁（CC-BY，落地对齐，踱于塘东南岸草地）
    placeModel('assets/models/poc/Goose.glb', { name: 'goose1', x: 19.5, y: 0, z: 18.7, targetH: 1.25, center: false, glossy: true }),
    // 混元 flash 写实绿头鸭样板（#168，压缩 opt 40k 面/887KB，静态站立，落地对齐；与 Q 版 Mallard 做 A/B 对照，暂不接入主站）
    placeModel('assets/models/poc/mallard_opt.glb', { name: 'duckH1', x: 21.2, y: 0, z: 19.4, targetH: 0.9, rotY: Math.PI / 2, center: false, glossy: true })
  ];
  const results = await Promise.all(tasks);
  const koiCfg = {
    koi1: { rx: 7.6, rz: 4.8, speed: 0.22, phase: 0.0, y: -0.40, face: 0 },
    koi2: { rx: 5.8, rz: 3.6, speed: 0.17, phase: 2.1, y: -0.44, face: 0 },
    koi3: { rx: 8.6, rz: 5.4, speed: 0.30, phase: 4.0, y: -0.38, face: 0 }
  };
  const duckCfg = {
    duck1: { rx: 9.4, rz: 5.7, speed: 0.12, phase: 0.5, y: -0.01, face: 0, bob: 0.045, sway: 0.07 },
    duck2: { rx: 7.0, rz: 4.2, speed: 0.15, phase: 3.0, y: -0.01, face: 0, bob: 0.04, sway: 0.06 },
    duck3: { rx: 5.0, rz: 3.0, speed: 0.19, phase: 5.1, y: -0.02, face: 0, bob: 0.05, sway: 0.08 }
  };
  const gooseCfg = { cx: 19.5, cz: 18.7, rx: 1.6, rz: 0.6, speed: 0.10, phase: 1.7, face: 0 };
  results.forEach((r) => {
    if (!r) return;
    const nm = r.info.name;
    if (koiCfg[nm]) swimmers.push({ holder: r.holder, ...koiCfg[nm] });
    if (nm === 'stork1') flyers.push({ holder: r.holder, cx: WATER.x, cz: WATER.z, r: 5.6, y: 4.6, speed: 0.2, phase: 1.2, face: 0 });
    if (nm === 'hero1') {
      // 主角观景位 Idle/Wave 状态机（placeModel 已播 Idle，这里取同一 action 并建 Wave）
      const mixer = r.mixer;
      const findClip = (kw) => (r.clips || []).find((c) => c.name === kw)
        || (r.clips || []).find((c) => c.name && c.name.includes(kw));
      const idleAct = mixer ? mixer.clipAction(findClip('Idle')) : null;
      const waveAct = mixer ? mixer.clipAction(findClip('Wave')) : null;
      if (idleAct) idleAct.play();
      heroActors.push({ mixer, idleAct, waveAct, mode: 'idle', t: 0, idleDur: 3.4, waveDur: 2.4 });
    }
    if (nm === 'nazha1') {
      // 哪吒无骨骼动画：holder→body→root，浮动/摇摆只作用 body，不破坏 placeModel 的落地对齐
      const body = new THREE.Group();
      r.holder.add(body); body.add(r.root);
      // 收集 PBR 材质供远景描边 LOD（复杂曲面远景描边壳会糊成黑团，故远距离关描边）
      const mats = collectMaterials(r.root);
      idleChars.push({ holder: r.holder, body, phase: 0.7, mats });
    }
    // 静态水鸟：在 holder 与 root 之间包一层 body，摇摆只作用于 body，不覆盖模型根变换
    if (duckCfg[nm]) {
      const body = new THREE.Group();
      r.holder.add(body); body.add(r.root);
      floaters.push({ holder: r.holder, body, ...duckCfg[nm] });
    }
    if (nm === 'goose1') {
      const body = new THREE.Group();
      r.holder.add(body); body.add(r.root);
      landbirds.push({ holder: r.holder, body, ...gooseCfg });
    }
  });

  const okCount = Object.values(loaded).filter((m) => m.ok).length;
  dot.className = 'dot ok';
  statusText.innerHTML = Object.values(loaded)
    .map((m) => m.ok
      ? `<b style="color:#8ff0b4">${m.name}</b> · ${m.tris.toLocaleString()} 面 · 尺寸 ${m.size.x}/${m.size.y}/${m.size.z} · 动画 ${m.clips.length}`
      : `<b style="color:#ff9a9a">${m.name} 加载失败</b> ${m.error || ''}`)
    .join('<br>') + `<br><span style="color:#9fc6dd">${okCount}/${Object.keys(loaded).length} 精模就绪 · 哪吒踏莲（混元3D精模·描边LOD） · 锦鲤×3 · 绿头鸭×2/小黄鸭/加拿大雁 · 白鹳盘旋</span>`;
  window.__POC_READY__ = true;
  window.__POC = {
    scene, camera, renderer, controls, mixers, loaded, setView,
    swimmers, flyers, heroActors, floaters, landbirds,
    setPaused: (p) => mixers.forEach((m) => { m.timeScale = p ? 0 : 1; }),
    setAutoRotate: (v) => { controls.autoRotate = v; },
    shot: () => { if (toonOn && outlineEffect) outlineEffect.render(scene, camera); else renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); }
  };
  renderer.render(scene, camera);
}
boot();

// ---------- 交互 ----------
document.querySelectorAll('#views button').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#views button').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    setView(b.dataset.v);
  });
});
let paused = false;
document.getElementById('btn-pause').addEventListener('click', (e) => {
  paused = !paused;
  window.__POC && window.__POC.setPaused(paused);
  e.target.classList.toggle('active', paused);
  e.target.textContent = paused ? '继续动画' : '暂停动画';
});
document.getElementById('btn-rot').addEventListener('click', (e) => {
  controls.autoRotate = !controls.autoRotate;
  e.target.classList.toggle('active', controls.autoRotate);
});

// 卡通描边：保留 PBR 贴图，仅用 OutlineEffect 加描边（地面/水面/池壁已关闭描边）
let toonOn = false;
let outlineEffect = null;
function applyToon(on) {
  toonOn = on;
  if (on && !outlineEffect) {
    outlineEffect = new OutlineEffect(renderer, {
      defaultThickness: 0.0055, defaultColor: [0.07, 0.05, 0.04], defaultAlpha: 0.92
    });
  }
}
document.getElementById('btn-style').addEventListener('click', (e) => {
  applyToon(!toonOn);
  e.target.classList.toggle('active', toonOn);
  e.target.textContent = toonOn ? '切回 PBR 写实' : '切换卡通描边';
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (outlineEffect && outlineEffect.setSize) outlineEffect.setSize(window.innerWidth, window.innerHeight);
});

// ---------- 主循环 ----------
function tick() {
  requestAnimationFrame(tick);
  const dt = clock.getDelta();
  const t = clock.elapsedTime;
  for (const m of mixers) m.update(dt);

  // 锦鲤沿椭圆游动，朝向切线（模型头朝 +Z，atan2(dx,dz) 使 +Z 对齐运动方向）
  for (const f of swimmers) {
    const a = t * f.speed + f.phase;
    const x = WATER.x + Math.cos(a) * f.rx;
    const z = WATER.z + Math.sin(a) * f.rz;
    f.holder.position.set(x, f.y + Math.sin(t * 1.4 + f.phase) * 0.03, z);
    const dx = -f.rx * Math.sin(a), dz = f.rz * Math.cos(a);
    f.holder.rotation.y = Math.atan2(dx, dz) + f.face;
  }
  // 白鹳在池塘上空盘旋
  for (const f of flyers) {
    const a = t * f.speed + f.phase;
    const x = f.cx + Math.cos(a) * f.r;
    const z = f.cz + Math.sin(a) * f.r;
    f.holder.position.set(x, f.y + Math.sin(t * 0.8 + f.phase) * 0.3, z);
    const dx = -Math.sin(a), dz = Math.cos(a);
    f.holder.rotation.y = Math.atan2(dx, dz) + f.face;
  }
  // 主角观景位：Idle 呼吸 3.4s → Wave 挥手 2.4s 循环（淡入淡出），面向 +Z（镜头）
  for (const h of heroActors) {
    h.t += dt;
    if (h.mode === 'idle' && h.t >= h.idleDur) {
      h.mode = 'wave'; h.t = 0;
      if (h.idleAct) h.idleAct.fadeOut(0.35);
      if (h.waveAct) h.waveAct.reset().fadeIn(0.35).play();
    } else if (h.mode === 'wave' && h.t >= h.waveDur) {
      h.mode = 'idle'; h.t = 0;
      if (h.waveAct) h.waveAct.fadeOut(0.35);
      if (h.idleAct) h.idleAct.reset().fadeIn(0.35).play();
    }
  }
  // 哪吒踏莲：莲花祥云座轻微起伏 + 身体轻摆 + 缓慢微转身（无骨骼，整体驱动，仙气灵动）
  for (const c of idleChars) {
    c.body.position.y = Math.sin(t * 1.5 + c.phase) * 0.04;
    c.body.rotation.z = Math.sin(t * 1.05 + c.phase) * 0.022;
    c.body.rotation.y = Math.sin(t * 0.45 + c.phase) * 0.07;
    // 描边距离 LOD：近景(<16m)保留卡通描边，远景(overview 约44m)关闭，避免复杂曲面小尺寸描边壳糊成黑团
    const dist = camera.position.distanceTo(c.holder.position);
    const wantOutline = dist < 16;
    for (const m of c.mats) {
      if (!m.userData.outlineParameters) m.userData.outlineParameters = {};
      if (m.userData.outlineParameters.visible !== wantOutline) m.userData.outlineParameters.visible = wantOutline;
    }
  }
  // 水面鸭群：椭圆游动 + 上下起伏 + 身体左右摇摆/点头（静态 GLB，整体驱动）
  for (const d of floaters) {
    const a = t * d.speed + d.phase;
    const x = WATER.x + Math.cos(a) * d.rx;
    const z = WATER.z + Math.sin(a) * d.rz;
    d.holder.position.set(x, d.y + Math.sin(t * 1.6 + d.phase) * d.bob, z);
    const dx = -d.rx * Math.sin(a), dz = d.rz * Math.cos(a);
    d.holder.rotation.y = Math.atan2(dx, dz) + d.face;
    d.body.rotation.z = Math.sin(t * 1.3 + d.phase) * d.sway;
    d.body.rotation.x = Math.sin(t * 1.1 + d.phase) * 0.03;
  }
  // 岸边加拿大雁：草地小椭圆踱步 + 轻微颠簸与摇摆（落地）
  for (const g of landbirds) {
    const a = t * g.speed + g.phase;
    const x = g.cx + Math.cos(a) * g.rx;
    const z = g.cz + Math.sin(a) * g.rz;
    g.holder.position.set(x, Math.abs(Math.sin(t * 2.2 + g.phase)) * 0.03, z);
    const dx = -g.rx * Math.sin(a), dz = g.rz * Math.cos(a);
    g.holder.rotation.y = Math.atan2(dx, dz) + g.face;
    g.body.rotation.z = Math.sin(t * 2.2 + g.phase) * 0.045;
  }

  glint.position.x = WATER.x - 2 + Math.sin(t * 0.25) * 2.2;
  glint.material.opacity = 0.045 + Math.sin(t * 0.8) * 0.02;
  lotusGroup.rotation.y = Math.sin(t * 0.12) * 0.02;
  controls.update();
  if (toonOn && outlineEffect) outlineEffect.render(scene, camera);
  else renderer.render(scene, camera);
}
tick();
