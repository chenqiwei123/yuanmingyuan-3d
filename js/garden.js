import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBuildings, makePerson, animatePerson, updateNpcs, pickNpcTarget, buildNpcRoute, setNpcRoute, updateNpcRoute, classifyScene, makeDayNight, buildNature, buildGrassField, buildWaterBodies, buildGroundZones, buildColliders, buildCameraBlockers, groundHeightAt, blocked, inWater, unstickNpc, getYaw, setYaw, setPitch } from './buildings.js?v32';
import { createNpcManager } from './npc.js?v6';
import { createMobileControls } from './mobile.js?v1';
import { createGameplay } from './gameplay.js?v10';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe3f2);
scene.fog = new THREE.Fog(0xbfe3f2, 120, 320);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 600);
camera.position.set(0, 12, 40);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI / 2.05;
controls.minDistance = 4;
controls.maxDistance = 160;

const hemi = new THREE.HemisphereLight(0xdff3ff, 0x6b7d5a, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
sun.position.set(40, 60, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -120;
sun.shadow.camera.right = 120;
sun.shadow.camera.top = 120;
sun.shadow.camera.bottom = -120;
sun.shadow.camera.far = 260;
scene.add(sun);

// 地面：按官网总平面图还原的多区域地形（#85 分区，#87 铺装/游路）
const groundMat = new THREE.MeshStandardMaterial({ color: 0x86a868, roughness: 1 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 220), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// 地形分区（#85 按官网总平面图：西部宫苑/中部后湖/东部福海/东北长春园/东南绮春园）
const zones = [
  { name: '西部宫苑区', x: -70, z: -10, w: 70, d: 90, color: 0x7fa060 },
  { name: '中部后湖区', x: -58, z: -22, w: 50, d: 46, color: 0x8fae6c },
  { name: '东部福海区', x: 6, z: -28, w: 70, d: 60, color: 0x86a868 },
  { name: '东北长春园区', x: 60, z: -38, w: 60, d: 50, color: 0x8aa86a },
  { name: '东南绮春园区', x: 76, z: 22, w: 56, d: 44, color: 0x82a264 }
];
const zoneMeshes = [];
for (const z of zones) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(z.w, z.d), new THREE.MeshStandardMaterial({ color: z.color, roughness: 1, transparent: true, opacity: 0.55 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(z.x, 0.01, z.z);
  m.receiveShadow = true;
  scene.add(m);
  zoneMeshes.push(m);
}

// 建筑（#86 全园 87 景；#87 后湖/福海/长春园/绮春园四组核心景群）
const buildings = createBuildings(scene, THREE);
const colliders = buildings.colliders;
const npcs = buildings.npcs;
const buildingGroups = buildings.buildingGroups;
const spotPos = buildings.spotPos;
const walk = buildings.walk;

// 自然景观（#80 岸线/植被/水面，#87 游路，#90 短密草坪，#92 真实荷花，#93 锦鲤，#94 树石写实）
const nature = buildNature(scene, THREE, { colliders, walk, spotPos, buildingGroups });
const waterBodies = nature.waterBodies;
const grassField = nature.grassField;
const groundZones = nature.groundZones;
const cameraBlockers = nature.cameraBlockers;
const fishes = nature.fishes;

// 昼夜系统（#81）
const dayNight = makeDayNight(scene, THREE, { sun, hemi, groundMat, zoneMeshes, waterBodies, grassField });

// 玩家（#91 哪吒：显示手脚、缩小眼睛、嘴露牙齿、笑脸情绪）
const player = makePerson(THREE, { isPlayer: true });
player.position.set(0, 0, 30);
scene.add(player);
const playerState = {
  speed: 6,
  runSpeed: 11,
  radius: 0.45,
  height: 1.7,
  onGround: true,
  vy: 0,
  yaw: Math.PI,
  pitch: 0,
  walkPhase: 0,
  moving: false,
  running: false,
  crouching: false,
  prone: false,
  jumping: false,
  emotion: 'happy',
  blink: 0
};

// NPC 管理器（#82 行为/路线/情绪，#91 表情层）
const npcManager = createNpcManager(scene, THREE, {
  npcs, colliders, walk, spotPos, groundHeightAt, blocked, inWater, unstickNpc,
  pickNpcTarget, buildNpcRoute, updateNpcs, animatePerson, getYaw, setYaw, setPitch
});

// 移动端控制（#84）
const touch = createMobileControls(canvas, camera, controls, THREE, player, playerState, {
  groundHeightAt, blocked, inWater, colliders, cameraBlockers
});

// 玩法（#83 任务/收集/交互）
const gp = createGameplay(scene, THREE, player, playerState, {
  colliders, walk, spotPos, npcs, npcManager, buildings, waterBodies, groundZones, dayNight
});

// 主循环
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // 玩家移动
  const move = touch.getMove();
  const sprint = touch.isSprinting();
  const crouch = touch.isCrouching();
  const prone = touch.isProne();
  const jump = touch.consumeJump();

  let ix = move.x, iz = move.y;
  const len = Math.hypot(ix, iz);
  if (len > 1) { ix /= len; iz /= len; }

  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0; forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const wish = new THREE.Vector3()
    .addScaledVector(forward, -iz)
    .addScaledVector(right, ix);
  if (wish.lengthSq() > 0) wish.normalize();

  const speed = prone ? 1.6 : crouch ? 2.6 : sprint ? playerState.runSpeed : playerState.speed;
  const dx = wish.x * speed * dt;
  const dz = wish.z * speed * dt;

  // 碰撞移动（分轴）
  const tryMove = (nx, nz) => {
    if (!blocked(nx, player.position.z, playerState.radius, colliders, waterBodies)) player.position.x = nx;
    if (!blocked(player.position.x, nz, playerState.radius, colliders, waterBodies)) player.position.z = nz;
  };
  tryMove(player.position.x + dx, player.position.z + dz);

  // 跳跃/重力
  const gh = groundHeightAt(player.position.x, player.position.z, groundZones, waterBodies);
  if (jump && playerState.onGround) {
    playerState.vy = 6.2;
    playerState.onGround = false;
    playerState.jumping = true;
  }
  if (!playerState.onGround) {
    playerState.vy -= 18 * dt;
    player.position.y += playerState.vy * dt;
    if (player.position.y <= gh) {
      player.position.y = gh;
      playerState.vy = 0;
      playerState.onGround = true;
      playerState.jumping = false;
    }
  } else {
    player.position.y = gh;
  }

  // 朝向
  if (wish.lengthSq() > 0.01) {
    const targetYaw = Math.atan2(wish.x, wish.z);
    playerState.yaw = getYaw(playerState.yaw, targetYaw, dt * 12);
  }
  setYaw(player, playerState.yaw);

  // 姿态
  playerState.crouching = crouch;
  playerState.prone = prone;
  playerState.moving = wish.lengthSq() > 0.01;
  playerState.running = sprint && playerState.moving;
  playerState.walkPhase += dt * (playerState.running ? 13 : playerState.moving ? 8 : 0);

  // 玩家动画（#91 手脚/表情/眨眼）
  animatePerson(player, THREE, {
    moving: playerState.moving,
    running: playerState.running,
    crouching: playerState.crouching,
    prone: playerState.prone,
    jumping: playerState.jumping,
    walkPhase: playerState.walkPhase,
    emotion: playerState.emotion,
    blink: playerState.blink,
    t
  });

  // 表情情绪更新
  playerState.blink += dt;
  if (playerState.blink > 3.2) playerState.blink = 0;
  if (playerState.moving && playerState.running) playerState.emotion = 'excited';
  else if (playerState.prone) playerState.emotion = 'happy';
  else playerState.emotion = 'happy';

  // NPC 更新
  npcManager.update(dt, t);

  // 玩法更新
  gp.update(dt, t);

  // 昼夜
  dayNight.update(dt, t);

  // 水面/鱼/草动画
  if (waterBodies) {
    for (const w of waterBodies) {
      if (w.mesh && w.mesh.material) {
        const mat = w.mesh.material;
        if (mat.map) {
          mat.map.offset.x = (mat.map.offset.x + dt * 0.01) % 1;
          mat.map.offset.y = (mat.map.offset.y + dt * 0.006) % 1;
        }
      }
    }
  }
  if (fishes) {
    for (const f of fishes) {
      if (f.userData && f.userData.swim) {
        const s = f.userData.swim;
        s.phase += dt * s.speed;
        f.position.x = s.cx + Math.cos(s.phase) * s.rx;
        f.position.z = s.cz + Math.sin(s.phase) * s.rz;
        f.rotation.y = -s.phase + Math.PI / 2;
        f.position.y = s.y + Math.sin(s.phase * 2) * 0.15;
      }
    }
  }
  if (grassField && grassField.update) grassField.update(dt, t);

  controls.update();
  renderer.render(scene, camera);
}
animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// 调试接口（验收用）
window.__DEBUG = {
  scene, camera, controls, renderer, THREE, walk, spotPos, classifyScene,
  makePerson, dayNight, player, playerState, animatePerson, npcs, touch,
  colliders, gp, grassField, waterBodies, keys: touch.keys,
  groundZones, cameraBlockers, groundHeightAt, blocked, inWater, unstickNpc,
  pickNpcTarget, updateNpcs, buildNpcRoute, getYaw, setYaw, setPitch, fishes
};
