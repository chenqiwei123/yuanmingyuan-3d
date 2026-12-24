/* ============================================================================
 * 清代人物（逼真化重构 v2）
 *  - 普通 NPC：自然头身比、双腿+布鞋（行走摆腿）、可摆动长袍下摆、
 *    贴脸杏仁眼/眉/鼻/嘴/耳、清代瓜皮帽/官帽暖帽/侍卫红缨帽/商贩头巾/
 *    旗头/双丫髻、交领/腰带/袖口层次、袍服竖向褶皱织纹。
 *  - 主角哪吒（nezha）复用 buildings.js 的 buildNezha，动画由本文件增强版驱动。
 *  所有部件共享材质、控制 mesh 数量，依赖视锥剔除控制每帧 draw call。
 * ========================================================================== */
import * as THREE from 'three';
import { M, box, cyl, shadowify, buildNezha } from './buildings.js?v=45'; // #94 与 garden/tour/map 统一 buildings 版本，避免同页按 query 加载两份模块实例
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; // #119b NPC 远距 LOD 代理合并
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; // #255 灰度 GLB NPC 模板加载
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js'; // #255 多副本克隆（保留骨架蒙皮）

const ROBE = {
  official: M.robeOfficial,
  attendant: M.robeAttendant,
  lady: M.robeLady,
  guest: M.robeGuest,
  vendor: M.robeVendor,
  guard: M.robeGuard,
  child: M.robeChild
};

/* —— 袍服竖向褶皱/织纹：一张共享灰白竖纹，与袍色相乘，零额外 draw call —— */
const FOLD_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 256);
  // 竖向褶皱：沿圆周 U 方向明暗交替（6 道/纹理，repeat 2 → 一圈 12 道）
  for (let i = 0; i < 6; i++) {
    const u = (i + 0.5) / 6 * 128;
    const g = x.createLinearGradient(u - 8, 0, u + 8, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(u - 8, 0, 16, 256);
  }
  // 织物细噪点
  for (let i = 0; i < 600; i++) {
    x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
    x.fillRect(Math.random() * 128, Math.random() * 256, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  t.anisotropy = 4;
  return t;
})();
const robeMats = {};
function robeMat(role) {
  if (robeMats[role]) return robeMats[role];
  const base = ROBE[role] || M.robeGuest;
  robeMats[role] = new THREE.MeshStandardMaterial({
    color: base.color, map: FOLD_TEX, roughness: 0.92, metalness: 0
  });
  return robeMats[role];
}

/* —— NPC 专用材质（共享复用） —— */
const SKIN = new THREE.MeshStandardMaterial({ color: 0xe0b48c, roughness: 0.82, emissive: 0x2a1d12, emissiveIntensity: 0.32 });
const SKIN_DK = new THREE.MeshStandardMaterial({ color: 0xc6956c, roughness: 0.86 });
const HAIR = new THREE.MeshStandardMaterial({ color: 0x171310, roughness: 0.62 });
const BROW = new THREE.MeshStandardMaterial({ color: 0x4a382a, roughness: 0.72 });
const LIP = new THREE.MeshStandardMaterial({ color: 0x96564a, roughness: 0.62 });
const EYE_W = new THREE.MeshStandardMaterial({ color: 0xf3ede3, roughness: 0.3, emissive: 0x2a241c, emissiveIntensity: 0.22 });
const IRIS = new THREE.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 0.24 });
const EYE_B = new THREE.MeshStandardMaterial({ color: 0x120b06, roughness: 0.18 });
const EYE_HI = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, emissive: 0xffffff, emissiveIntensity: 0.25 });
const EYELID = new THREE.MeshStandardMaterial({ color: 0x2c1d12, roughness: 0.7 });
const SHOE = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.82 });
const COLLAR = new THREE.MeshStandardMaterial({ color: 0xe9e1cd, roughness: 0.9 });
const BELT = new THREE.MeshStandardMaterial({ color: 0x2a211b, roughness: 0.8 });
const PANTS = {
  official: new THREE.MeshStandardMaterial({ color: 0x2c3140, roughness: 0.9 }),
  attendant: new THREE.MeshStandardMaterial({ color: 0x3a463e, roughness: 0.9 }),
  lady: new THREE.MeshStandardMaterial({ color: 0x5a3540, roughness: 0.9 }),
  guest: new THREE.MeshStandardMaterial({ color: 0x4a3d2c, roughness: 0.9 }),
  vendor: new THREE.MeshStandardMaterial({ color: 0x4a4034, roughness: 0.92 }),
  guard: new THREE.MeshStandardMaterial({ color: 0x242e3c, roughness: 0.88 }),
  child: new THREE.MeshStandardMaterial({ color: 0x8a3a2e, roughness: 0.9 })
};

/* ============================================================================
 * #267 NPC GLB 层已转正（默认启用；?npcglb=0 显式退回程序化代理）
 *  - 模板：七类 Blender 导出 GLB（assets/models/poc/npc_<role>.glb），模块级预加载缓存；
 *  - 副本：SkeletonUtils.clone 保留骨架蒙皮，每副本独立 AnimationMixer；
 *  - 动画：pose→clip 映射（walk/run→Walk，其余→Idle），mixer 自管 update，不依赖 garden 全局列表；
 *  - 远距仍复用 buildNpcProxy 顶点色代理；child 0.72、其余 0.95 缩放对齐程序化基线。
 *  - 模板未就绪期间 makeGlbPerson 返回 null，回退程序化占位。
 * ========================================================================== */
const _npcQ = (k) => new URLSearchParams(location.search).get(k);
// #267 转正：GLB 层默认启用；?npcglb=0/false/off 显式退回程序化低模代理。
const GLB_MODE = !/^(0|false|off)$/i.test(_npcQ('npcglb') || '1');
// #265 v2：复用主角 StylizedChar 骨架/蒙皮/13 clip 的换色变体；#267 起默认启用，
// ?npcv2=0/false/off 显式退回旧 v1 GLB（19 骨低模）。
const GLB_V2 = !/^(0|false|off)$/i.test(_npcQ('npcv2') || '1');
const GLB_ROLES = ['official', 'attendant', 'lady', 'guest', 'vendor', 'guard', 'child'];
const glbCache = {};
let glbLoading = null;

// #265 骨骼感知包围盒：母本系变体 rest 几何顶点有飞散离群，几何盒会撑大尺度导致归一化失真；
// 优先用骨骼世界位置定盒，无骨骼（纯几何）退回几何盒。
function _boneBox(r) {
  const box = new THREE.Box3();
  let n = 0;
  r.traverse((o) => { if (o.isBone) { box.expandByPoint(o.getWorldPosition(new THREE.Vector3())); n++; } });
  if (n === 0 || box.isEmpty()) {
    const g = new THREE.Box3().setFromObject(r);
    return g;
  }
  return box;
}

function _normalizeObj(r, h = 1.7) {
  r.updateMatrixWorld(true);
  const box = _boneBox(r);
  const size = box.getSize(new THREE.Vector3());
  const s = h / (size.y || 1);
  r.scale.setScalar(s);
  r.updateMatrixWorld(true);
  const b2 = _boneBox(r);
  const c = b2.getCenter(new THREE.Vector3());
  r.position.x -= c.x; r.position.z -= c.z; r.position.y -= b2.min.y;
}

function loadNpcGlbTemplates() {
  if (glbLoading) return glbLoading;
  const loader = new GLTFLoader();
  glbLoading = Promise.all(GLB_ROLES.map((role) => new Promise((res) => {
    const glbName = GLB_V2 ? `npc_${role}_v2.glb?v=267` : `npc_${role}.glb?v=258`;
    loader.load(`assets/models/poc/${glbName}`, (gltf) => {
      _normalizeObj(gltf.scene, 1.7);
      glbCache[role] = { scene: gltf.scene, clips: gltf.animations || [] };
      res();
    }, undefined, () => res()); // 单类失败不阻塞其余，回退程序化
  })));
  return glbLoading;
}
if (GLB_MODE) loadNpcGlbTemplates();

/* 供页面在创建 NPC 前等待模板就绪（非 GLB 模式立即 resolve） */
export function waitNpcGlbReady() {
  return GLB_MODE ? (glbLoading || Promise.resolve()) : Promise.resolve();
}

function makeGlbPerson(role) {
  const tpl = glbCache[role];
  if (!tpl) return null; // 模板加载中：回退程序化占位
  const root = skClone(tpl.scene);
  root.rotation.y = Math.PI; // GLB 导出正面朝 -Z，翻 180° 对齐程序化 +Z 朝向
  let headBone = null;
  const eyeMeshes = [];
  const eyeRe = /^(EyeW|Iris|Pupil|Hi)-?[01]$/;
  root.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (eyeRe.test(o.name)) eyeMeshes.push(o); }
    if (o.name === 'Head') headBone = o;
  });
  const mixer = new THREE.AnimationMixer(root);
  const clips = {};
  tpl.clips.forEach((c) => { clips[(c.name || '').toLowerCase()] = c; });
  // #265 v2 主角体系 clip 名归一到通道键：walk_cycle→walk、run_cycle→run、iddle→idle、chating/wave 兜底 idle
  const ALIAS = { walk_cycle: 'walk', run_cycle: 'run', iddle: 'idle', chating_01: 'idle', wave: 'idle' };
  Object.keys(ALIAS).forEach((k) => { if (clips[k] && !clips[ALIAS[k]]) clips[ALIAS[k]] = clips[k]; });
  const g = new THREE.Group();
  const lod = new THREE.LOD();
  lod.addLevel(root, 0);
  const proxy = buildNpcProxy(role);
  lod.addLevel(proxy, NPC_LOD_DIST);
  g.add(lod);
  g.scale.setScalar(role === 'child' ? 0.72 : 0.95);
  g.userData.isGlb = true;
  g.userData.role = role;
  g.userData.mixer = mixer;
  g.userData.clips = clips;
  g.userData.parts = null;
  g.userData.headBone = headBone;
  g.userData.eyeMeshes = eyeMeshes;
  g.userData.isPerson = true;
  return g;
}

function animateGlb(g, pose, dt) {
  const mixer = g.userData.mixer, clips = g.userData.clips;
  if (!mixer || !clips) return;
  const dtc = typeof dt === 'number' && dt > 0 ? dt : 0.016;
  const poseClip = { walk: 'walk', run: 'walk', guard: 'guard', work: 'work', shelter: 'shelter' };
  const want = poseClip[pose] || 'idle';
  const clip = clips[want] || clips.idle || clips.walk;
  if (!clip) return;
  if (g.userData._glbClip !== want) {
    const prev = g.userData._glbAction;
    const next = mixer.clipAction(clip);
    if (prev && prev !== next) prev.fadeOut(0.25);
    next.reset().fadeIn(0.25).play();
    g.userData._glbAction = next;
    g.userData._glbClip = want;
  }
  mixer.update(dtc);
  g.userData._glbTime = (g.userData._glbTime || 0) + dtc;
  // 眨眼：对齐程序化基线，约 4.4s 一次、闭合 0.16s；只压眼球部件，眉/眼线不动
  const eyes = g.userData.eyeMeshes;
  if (eyes && eyes.length) {
    if (typeof g.userData._blinkOff !== 'number') g.userData._blinkOff = Math.random() * 4.4;
    const cycle = 4.4;
    const bt = (g.userData._glbTime + g.userData._blinkOff) % cycle;
    let blink = 1;
    if (bt > cycle - 0.16) {
      const kk = Math.min(1, Math.max(0, (bt - (cycle - 0.16)) / 0.16));
      blink = 1 - Math.sin(kk * Math.PI) * 0.94;
    }
    eyes.forEach((e) => { e.scale.y = blink; });
  }
}


/* ============================================================================
 * #119b NPC 远距 LOD 代理（对齐和平精英 crowd LOD：近距精模 / 远距单 mesh 顶点色）
 *  - 远距把 41 件精模换成 1 个合并 mesh（1 draw call），配色与该角色一致；
 *  - 由 THREE.LOD 按相机距离自动切换，近景仍是完整表情/肢体/服饰；
 *  - 代理不投影（远距阴影无意义且避免阴影 pass 膨胀），接收阴影。
 *  代理与 body 同在 g 局部空间（脚在 y=0、面朝 +Z），随 g 移动/转向。
 * ========================================================================== */
const NPC_LOD_DIST = 58;
const proxyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
function _proxyGeo(geo, hex, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(m);
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
function buildNpcProxy(role) {
  const robeHex = (robeMat(role).color || new THREE.Color(0x6b4a3a)).getHex();
  const pantsHex = (PANTS[role] || PANTS.guest).color.getHex();
  const skinHex = SKIN.color.getHex();
  let headHex = HAIR.color.getHex();
  if (role === 'vendor') headHex = M.clothWhite.color.getHex();
  else if (role !== 'lady' && role !== 'child') headHex = M.hat.color.getHex();
  const beltHex = BELT.color.getHex();
  const isShort = (role === 'vendor' || role === 'guard' || role === 'child');
  const parts = [];
  if (isShort) {
    parts.push(_proxyGeo(new THREE.CylinderGeometry(0.20, 0.255, 0.34, 10), robeHex, 0, 0.98, 0)); // 短衣摆
    parts.push(_proxyGeo(new THREE.CylinderGeometry(0.215, 0.235, 0.46, 12), robeHex, 0, 1.23, 0)); // 上身
    parts.push(_proxyGeo(new THREE.CylinderGeometry(0.07, 0.088, 0.78, 8), pantsHex, -0.105, 0.45, 0)); // 左腿
    parts.push(_proxyGeo(new THREE.CylinderGeometry(0.07, 0.088, 0.78, 8), pantsHex, 0.105, 0.45, 0));  // 右腿
  } else {
    parts.push(_proxyGeo(new THREE.CylinderGeometry(0.215, 0.355, 0.94, 14), robeHex, 0, 0.55, 0)); // 长袍下摆（踝→腰）
    parts.push(_proxyGeo(new THREE.CylinderGeometry(0.215, 0.235, 0.46, 12), robeHex, 0, 1.23, 0)); // 上身
  }
  parts.push(_proxyGeo(new THREE.CylinderGeometry(0.246, 0.246, 0.08, 12), beltHex, 0, 1.0, 0)); // 腰带
  parts.push(_proxyGeo(new THREE.CylinderGeometry(0.07, 0.095, 0.6, 8), robeHex, -0.245, 1.12, 0, 0, 0, 0.08)); // 左臂
  parts.push(_proxyGeo(new THREE.CylinderGeometry(0.07, 0.095, 0.6, 8), robeHex, 0.245, 1.12, 0, 0, 0, -0.08));  // 右臂
  parts.push(_proxyGeo(new THREE.SphereGeometry(0.15, 14, 10), skinHex, 0, 1.57, 0, 0, 0, 0, 0.94, 1.06, 0.96)); // 头
  parts.push(_proxyGeo(new THREE.SphereGeometry(0.158, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), headHex, 0, 1.60, -0.004, 0, 0, 0, 0.98, 1.04, 0.98)); // 发/帽
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) { // 极端情况下合并失败则回退为单个胶囊，保证不缺人
    const fb = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.1, 4, 10), proxyMat);
    fb.position.y = 0.95; fb.castShadow = false; fb.receiveShadow = true; fb.userData.isNpcLodProxy = true;
    return fb;
  }
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, proxyMat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.isNpcLodProxy = true;
  return mesh;
}

/* ============================================================================
 * #123 NPC 刚性部件按材质无损合批（降主视角 draw call，不改变任何动画/外观）
 *  - 只合并指定动画 pivot（head/body/hem/四肢）的“直接 Mesh 子节点”：这些部件相对
 *    pivot 不独立运动（五官/发帽/躯干/衣领/袍摆等），按材质 UUID 分桶烘焙到 pivot 局部；
 *  - 绝不递归进 armL/armR/legL/legR/head/hem 等“动画子 pivot”，故摆臂/摆腿/转头/袍摆
 *    动画的层级与变换完全保留；
 *  - 合并体挂回原 pivot（继承其动画变换），保材质/贴图/阴影；失败桶原样保留；不 dispose 源几何；
 *  - 开关 ?npcmerge=0 回退到 #122 前的逐 mesh 形态（默认开）。
 * ========================================================================== */
const NPC_MERGE = !/^(0|false|off)$/i.test(new URLSearchParams(location.search).get('npcmerge') || '1');
function mergeRigidChildren(pivot) {
  const stats = { buckets: 0, meshesIn: 0, meshesOut: 0, failed: 0 };
  if (!pivot || !pivot.isGroup) return stats;
  pivot.updateMatrixWorld(true);
  const candidates = [];
  for (const ch of pivot.children) {
    if (!ch.isMesh || ch.isInstancedMesh || ch.isSkinnedMesh) continue;
    if (ch.children && ch.children.length) continue; // 有子节点的 mesh 不合并，避免孤儿
    const u = ch.userData || {};
    if (u.noMerge) continue;
    const m = ch.material;
    if (!m || Array.isArray(m) || m.transparent) continue;
    if (!(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial)) continue;
    if (!ch.visible) continue;
    const g = ch.geometry;
    if (!g || !g.attributes || !g.attributes.position) continue;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) continue;
    candidates.push(ch);
  }
  const buckets = new Map();
  for (const mesh of candidates) {
    const key = mesh.material.uuid;
    let b = buckets.get(key);
    if (!b) { b = { mat: mesh.material, items: [] }; buckets.set(key, b); }
    b.items.push(mesh);
  }
  buckets.forEach((b) => {
    if (b.items.length < 2) return; // 单 mesh 桶无收益
    const geos = [];
    let cast = false, recv = false, ok = true;
    for (const mesh of b.items) {
      try {
        mesh.updateMatrix();
        let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        if (!geo.attributes.normal) geo.computeVertexNormals();
        if (!geo.attributes.uv) {
          const n = geo.attributes.position.count;
          geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
        }
        // 只保留合并所需属性，删除 color/morph 等不一致属性（NPC 部件无顶点色）
        for (const name of Object.keys(geo.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
        }
        geo.groups = []; // 单材质合并，忽略源几何材质组
        geo.applyMatrix4(mesh.matrix); // 烘焙到 pivot 局部空间
        geos.push(geo);
        if (mesh.castShadow) cast = true;
        if (mesh.receiveShadow) recv = true;
      } catch (e) { ok = false; break; }
    }
    if (!ok || geos.length < 2) { geos.forEach((g) => g.dispose()); stats.failed++; return; }
    let mergedGeo = null;
    try { mergedGeo = mergeGeometries(geos, false); } catch (e) { mergedGeo = null; }
    geos.forEach((g) => g.dispose());
    if (!mergedGeo) { stats.failed++; return; }
    mergedGeo.computeBoundingBox();
    mergedGeo.computeBoundingSphere();
    const merged = new THREE.Mesh(mergedGeo, b.mat);
    merged.castShadow = cast;
    merged.receiveShadow = recv;
    merged.matrixAutoUpdate = true;
    merged.userData.npcMerged = true; // #123 调试/断言标记：该 mesh 为同材质刚性合并体（局部单位阵，几何已烘焙到 pivot 空间）
    pivot.add(merged);
    for (const mesh of b.items) { if (mesh.parent) mesh.parent.remove(mesh); }
    stats.buckets++;
    stats.meshesIn += b.items.length;
    stats.meshesOut++;
  });
  return stats;
}

export function makePerson(role = 'guest') {
  const g = new THREE.Group();
  if (role === 'nezha') return buildNezha(g);
  if (GLB_MODE) { const glb = makeGlbPerson(role); if (glb) return glb; }

  const robe = robeMat(role);
  const pants = PANTS[role] || PANTS.guest;
  const isLady = role === 'lady';
  const isChild = role === 'child';
  const isGuard = role === 'guard';
  const isVendor = role === 'vendor';
  const isOfficial = role === 'official';
  // 长袍：官/侍/女/游人；短打：商贩/侍卫/孩童（腿部更明显）
  const longRobe = !(isVendor || isGuard || isChild);

  const body = new THREE.Group();
  g.add(body);

  /* ---------- 双腿（髋 pivot，行走摆腿；裤腿 + 布鞋） ---------- */
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.105, 0.86, 0);
    body.add(pivot);
    cyl(0.07, 0.088, 0.74, pants, 0, -0.37, 0, pivot, 8);
    box(0.135, 0.09, 0.25, SHOE, 0, -0.815, 0.05, pivot);
    return pivot;
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  /* ---------- 袍摆 / 短衣摆（独立 pivot，行走时摆动，消除滑行感） ---------- */
  const hem = new THREE.Group();
  if (longRobe) {
    hem.position.set(0, 1.0, 0);
    body.add(hem);
    cyl(0.235, 0.355, 0.92, robe, 0, -0.46, 0, hem, 14);      // 长袍下摆（腰→踝，略宽松）
    cyl(0.36, 0.36, 0.07, robe, 0, -0.9, 0, hem, 14);         // 下摆宽边
  } else {
    hem.position.set(0, 0.88, 0);
    body.add(hem);
    cyl(0.21, 0.255, 0.3, robe, 0, -0.15, 0, hem, 10);         // 短打衣摆（到胯）
  }

  /* ---------- 上身（肩→腰） ---------- */
  cyl(0.215, 0.24, 0.46, robe, 0, 1.23, 0, body, 12);

  /* ---------- 腰带 ---------- */
  cyl(0.246, 0.246, 0.09, isVendor ? M.sashRed : BELT, 0, 1.0, 0, body, 12);

  /* ---------- 交领 / 斜襟（浅色领边 + 中襟） ---------- */
  const collarL = box(0.055, 0.42, 0.03, COLLAR, -0.075, 1.31, 0.222, body);
  collarL.rotation.z = 0.52;
  const collarR = box(0.055, 0.42, 0.03, COLLAR, 0.075, 1.31, 0.222, body);
  collarR.rotation.z = -0.52;
  box(0.045, 0.4, 0.03, robe, 0, 1.2, 0.232, body);

  /* ---------- 双臂（肩 pivot，宽袖 + 手） ---------- */
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.235, 1.42, 0);
    body.add(pivot);
    const sleeve = cyl(0.072, 0.1, 0.6, robe, 0, -0.3, 0, pivot, 10);
    sleeve.rotation.z = side * 0.04;
    // 马蹄袖缘（袖口一圈略宽的浅色袖头）
    cyl(0.104, 0.104, 0.075, COLLAR, 0, -0.585, 0, pivot, 10);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), SKIN);
    hand.position.set(0, -0.64, 0.012);
    pivot.add(hand);
    pivot.rotation.z = side * 0.1;
    return pivot;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  /* ---------- 颈 ---------- */
  cyl(0.055, 0.066, 0.1, SKIN, 0, 1.47, 0, body, 8);

  /* ---------- 头部（略收窄、脸略长，更接近真人比例） ---------- */
  const head = new THREE.Group();
  head.position.set(0, 1.57, 0);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.148, 20, 16), SKIN);
  skull.scale.set(0.94, 1.06, 0.96);
  head.add(skull);

  // 五官（朝前 +Z）：写实杏仁眼——窄眼白 + 大深棕虹膜（中远景以深色为主，避免熊猫眼）+ 瞳孔 + 眼神光 + 上眼睑线
  const eyeL = new THREE.Group(), eyeR = new THREE.Group();
  head.add(eyeL); head.add(eyeR);
  [-1, 1].forEach((s) => {
    const ex = s * 0.052;
    const eyeG = s < 0 ? eyeL : eyeR;
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 16, 12), EYE_W);
    w.scale.set(1.22, 0.58, 0.42);
    w.position.set(ex, 0.03, 0.134);
    eyeG.add(w);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0162, 14, 10), IRIS);
    iris.scale.set(1, 1, 0.55);
    iris.position.set(ex, 0.029, 0.1415);
    eyeG.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 10, 8), EYE_B);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.set(ex, 0.029, 0.1485);
    eyeG.add(pupil);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 6, 4), EYE_HI);
    hi.position.set(ex - s * 0.004, 0.034, 0.154);
    eyeG.add(hi);
    // 上眼睑/眼线：压住虹膜上缘，形成杏仁眼轮廓（留在 head，不随眨眼组缩放）
    const lid = box(0.054, 0.007, 0.009, EYELID, ex, 0.044, 0.146, head);
    lid.rotation.z = -s * 0.05;
    const brow = box(0.052, isLady ? 0.007 : 0.0085, 0.01, BROW, ex, 0.075, 0.126, head);
    brow.rotation.z = -s * (isLady ? 0.06 : 0.1);
  });
  // 鼻：小巧贴脸，弱化正面凸起
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 8, 6), SKIN);
  nose.position.set(0, -0.016, 0.141);
  nose.scale.set(0.6, 1.1, 0.6);
  head.add(nose);
  // 嘴：上扬微笑（两端高、唇中低的贝塞尔细管），让每位 NPC 都带笑意，替代平直薄唇
  const npcSmile = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.025, -0.066, 0.137),
      new THREE.Vector3(0, -0.083, 0.142),
      new THREE.Vector3(0.025, -0.066, 0.137)), 14, 0.0046, 6, false), LIP);
  head.add(npcSmile);
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), SKIN);
    ear.position.set(s * 0.14, 0.0, -0.002);
    ear.scale.set(0.55, 1, 0.78);
    head.add(ear);
  });

  // 发帽：只覆盖头顶与后脑，正面留缺口露出额头/脸（避免黑发压眼连成"黑面罩"）。
  // 清代男性剃发留辫、前额本就剃光；女性/孩童头顶由旗头板/双丫髻覆盖。
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 18, 12, Math.PI / 2 + 0.78, Math.PI * 2 - 1.56, 0, Math.PI * 0.54),
    HAIR
  );
  hairCap.scale.set(0.96, 1.04, 0.98);
  hairCap.position.set(0, 0.01, -0.004);
  head.add(hairCap);

  /* ---------- 身份发型 / 冠帽 ---------- */
  if (isLady) {
    // 旗头（两把头）：扁宽旗头板 + 底座 + 两侧绒花 + 耳坠
    box(0.34, 0.06, 0.13, M.hat, 0, 0.19, 0, head);
    box(0.16, 0.08, 0.12, M.hat, 0, 0.13, 0, head);
    [-1, 1].forEach((s) => {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), M.blossom);
      flower.position.set(s * 0.155, 0.225, 0);
      head.add(flower);
      const earring = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), M.gold);
      earring.position.set(s * 0.135, -0.075, 0.02);
      head.add(earring);
    });
  } else if (isChild) {
    // 孩童头顶发盖（只盖头顶，不压眉）+ 双丫髻 + 红绳
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.32), HAIR
    );
    crown.scale.set(0.96, 1, 0.98);
    crown.position.y = 0.02;
    head.add(crown);
    [-1, 1].forEach((s) => {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), HAIR);
      bun.scale.set(1, 0.92, 1);
      bun.position.set(s * 0.118, 0.152, 0);
      head.add(bun);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 6, 12), M.sashRed);
      tie.position.set(s * 0.118, 0.152, 0);
      tie.rotation.y = Math.PI / 2;
      head.add(tie);
    });
  } else if (isGuard) {
    // 侍卫帽：矮帽身 + 宽帽檐 + 红缨 + 脑后辫
    cyl(0.15, 0.172, 0.1, M.hat, 0, 0.155, 0, head, 14);
    cyl(0.18, 0.18, 0.03, M.hat, 0, 0.118, 0, head, 14);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.15, 8), M.sashRed);
    tassel.position.y = 0.275;
    head.add(tassel);
    const braid = cyl(0.019, 0.011, 0.32, HAIR, 0, -0.15, -0.145, head, 6);
    braid.rotation.x = 0.12;
  } else if (isVendor) {
    // 商贩布头巾：裹头扁帽 + 脑后结 + 白布围裙
    const wrap = new THREE.Mesh(
      new THREE.SphereGeometry(0.152, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), M.clothWhite);
    wrap.scale.set(1.02, 0.82, 1.02);
    wrap.position.y = 0.1;
    head.add(wrap);
    box(0.205, 0.03, 0.022, M.clothWhite, 0, 0.092, 0.126, head); // 额前束带
    box(0.085, 0.11, 0.05, M.clothWhite, 0, 0.07, -0.15, head);  // 脑后结
    box(0.3, 0.54, 0.03, M.apron, 0, 0.6, 0.245, body);
  } else {
    // 官员 / 侍从 / 游人
    if (isOfficial) {
      // 清代官帽（暖帽）：矮帽身 + 外翻檐 + 顶戴
      cyl(0.152, 0.168, 0.1, M.hat, 0, 0.155, 0, head, 16);
      cyl(0.182, 0.182, 0.034, M.hat, 0, 0.118, 0, head, 16);
      const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), M.hat);
      capTop.position.y = 0.205;
      head.add(capTop);
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), M.gold);
      bead.position.y = 0.232;
      head.add(bead);
    } else {
      // 平民瓜皮帽（小帽）：贴头半球 + 窄帽边 + 帽顶结
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.158, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        M.hat
      );
      cap.scale.set(1, 0.72, 1);
      cap.position.y = 0.108;
      head.add(cap);
      cyl(0.16, 0.16, 0.026, M.hat, 0, 0.108, 0, head, 16);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), M.hat);
      knob.position.y = 0.222;
      head.add(knob);
    }
    const braid = cyl(0.019, 0.011, 0.32, HAIR, 0, -0.15, -0.145, head, 6);
    braid.rotation.x = 0.12;
  }

  /* ---------- 身份随身物件 ---------- */
  if (isGuard) {
    // 左侧腰刀：刀鞘 + 刀柄 + 护手
    const sheath = box(0.05, 0.6, 0.05, M.woodDk, -0.24, 0.62, 0.05, body);
    sheath.rotation.z = 0.18;
    const hilt = box(0.04, 0.15, 0.04, M.blade, -0.3, 0.95, 0.05, body);
    hilt.rotation.z = 0.18;
    const guardBar = box(0.13, 0.03, 0.05, M.gold, -0.29, 0.88, 0.05, body);
    guardBar.rotation.z = 0.18;
  }

  g.scale.setScalar(isChild ? 0.72 : 0.95);
  g.userData.isPerson = true;
  g.userData.role = role;
  g.userData.parts = { body, head, armL, armR, legL, legR, hem, eyeL, eyeR };
  // #119b 远距 LOD：body 精模作为第 0 级（0m），58m 外切到单 mesh 顶点色代理（1 call）。
  // animatePerson 经 g.userData.parts 引用 body，层级调整不影响部件动画。
  const lod = new THREE.LOD();
  lod.addLevel(body, 0);
  const proxy = buildNpcProxy(role);
  lod.addLevel(proxy, NPC_LOD_DIST);
  g.add(lod);
  g.userData.lod = lod;
  // #123 刚性部件无损合批：只合并各动画 pivot 的直接 mesh 子节点，动画层级/变换完全保留
  if (NPC_MERGE) {
    g.userData.personMerge = {
      head: mergeRigidChildren(head),
      body: mergeRigidChildren(body),
      hem: mergeRigidChildren(hem),
      armL: mergeRigidChildren(armL),
      armR: mergeRigidChildren(armR),
      legL: mergeRigidChildren(legL),
      legR: mergeRigidChildren(legR)
    };
  }
  const out = shadowify(g);
  proxy.castShadow = false; // 远距代理不投影，避免阴影 pass 膨胀（近距精模仍由 shadowify 投影）
  return out;
}

/* ============================================================================
 * 部件级动画：走/跑（摆腿+摆臂+袍摆+起伏+重心）、蹲/跳/趴/攻击/爬行、
 * 劳作/站岗/待机。兼容无 hem 的主角哪吒。
 * ========================================================================== */
/* ============================================================================
 * NPC 健壮移动（#78 路线鲁棒性）
 *  - 分轴碰撞：x / z 分别试探，撞建筑/台基/栏杆/水面则该轴回退；
 *  - 局部绕行：直走推进不足期望 35%（撞上柱/栏杆/台基角等小障碍）时，
 *    沿目标方向的左右垂直方向与斜前方试探可达点，绕开障碍而非原地冻结；
 *  - 卡死计数按“实际位移”更新：修复旧实现中某轴速度分量≈0 时零位移仍被
 *    判为 moved、导致 stuck 永不累积、NPC 在轴对齐障碍前永久停住的问题。
 *  isBlocked(x,z) 由页面提供（碰撞盒 + 水面等），garden/tour 共用。
 *  返回本帧是否产生有效位移。
 * ========================================================================== */
export function moveNpc(n, vx, vz, dt, isBlocked) {
  const p = n.g.position;
  const wantX = vx * dt, wantZ = vz * dt;
  const bx = p.x, bz = p.z;
  if (!isBlocked(p.x + wantX, p.z)) p.x += wantX;
  if (!isBlocked(p.x, p.z + wantZ)) p.z += wantZ;
  let moved = Math.hypot(p.x - bx, p.z - bz);
  const wantLen = Math.hypot(wantX, wantZ);
  if (moved < wantLen * 0.35 && wantLen > 1e-5) {
    const vl = Math.hypot(vx, vz) || 1;
    const ux = vx / vl, uz = vz / vl;
    const px = -uz, pz = ux; // 目标方向的垂直向量（左右两侧）
    const step = Math.min(0.42, Math.max(0.12, wantLen * 2.6));
    // 候选方向：优先沿上一帧选定的绕行方向（墙跟随，避免左右振荡原地打转），再试左右垂直/斜前
    const dirs = [];
    if (n._avoidDir) dirs.push([n._avoidDir.x, n._avoidDir.z]);
    dirs.push([px, pz], [-px, -pz],
      [ux * 0.55 + px * 0.85, uz * 0.55 + pz * 0.85],
      [ux * 0.55 - px * 0.85, uz * 0.55 - pz * 0.85]);
    for (const [cx, cz] of dirs) {
      const cl = Math.hypot(cx, cz) || 1;
      const tx = p.x + (cx / cl) * step, tz = p.z + (cz / cl) * step;
      if (!isBlocked(tx, tz)) {
        p.x = tx; p.z = tz;
        n._avoidDir = { x: cx / cl, z: cz / cl }; // 记忆绕行方向，下一帧继续沿墙滑动
        moved = Math.hypot(p.x - bx, p.z - bz);
        break;
      }
    }
  } else if (moved >= wantLen * 0.35) {
    n._avoidDir = null; // 直走恢复，清除绕行记忆
  }
  if (moved > Math.max(0.004, wantLen * 0.3)) n.stuck = Math.max(0, (n.stuck || 0) - dt * 2.5);
  else n.stuck = (n.stuck || 0) + dt;
  return moved > 0.004;
}

/* 误入碰撞盒/水面时的解卡推出（#78）：从当前位置由近及远螺旋搜索第一个可达点并移出，
   优先小半径以减少瞬移感；用于出生点/被 NPC 挤入、或 glb 精模碰撞盒异步加入后纠正。
   isBlocked(x,z) 由页面提供（碰撞 + 水面）。返回是否成功推出。 */
export function rescueNpc(n, isBlocked, maxRad = 4.5) {
  const p = n.g.position;
  if (!isBlocked(p.x, p.z)) return false;
  for (let rad = 0.3; rad <= maxRad; rad += 0.3) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + rad * 0.7;
      const x = p.x + Math.cos(a) * rad, z = p.z + Math.sin(a) * rad;
      if (!isBlocked(x, z)) { p.x = x; p.z = z; n.stuck = 0; return true; }
    }
  }
  return false;
}

/* 渐进脱困（#78 防单帧瞬移）：NPC 误入碰撞盒/水面（含 glb 精模碰撞盒异步加入）时，
   先在 nearRad 内由近及远立即推出（第一个开阔点通常 <1m，视觉为小步挪出）；
   若近距无出口（身处大盒深处），则在 maxRad 内找一个开阔目标点存入 n._rescue，
   由 stepRescue 跨帧快步走出，避免旧实现单帧把 NPC 瞬移 4–9m（验收 maxStep 超标 / 视觉跳变）。
   返回 'ok'（已脱困）| 'walking'（已设渐进目标，需后续 stepRescue）| 'fail'（找不到出口）。 */
export function startRescue(n, isBlocked, maxRad = 9, nearRad = 2.2) {
  const p = n.g.position;
  if (!isBlocked(p.x, p.z)) { n._rescue = null; return 'ok'; }
  if (rescueNpc(n, isBlocked, nearRad)) { n._rescue = null; return 'ok'; }
  for (let rad = nearRad + 0.3; rad <= maxRad; rad += 0.35) {
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2 + rad * 0.7;
      const x = p.x + Math.cos(a) * rad, z = p.z + Math.sin(a) * rad;
      if (!isBlocked(x, z)) { n._rescue = { x, z, t: 0 }; n.stuck = 0; return 'walking'; }
    }
  }
  return 'fail';
}

/* 每帧推进渐进脱困：朝 n._rescue 目标以 1.5 倍速度移动（受 dt 限制，无瞬移）；
   到达 / 超时 / 已离开碰撞区且接近目标后清除目标。返回本帧是否产生位移。 */
export function stepRescue(n, isBlocked, dt, speed) {
  const r = n._rescue;
  if (!r) return false;
  const p = n.g.position;
  r.t += dt;
  const dx = r.x - p.x, dz = r.z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.45 || r.t > 8 || (!isBlocked(p.x, p.z) && d < 1.4)) { n._rescue = null; return false; }
  const sp = Math.max(speed || 1.2, 1.2) * 1.5;
  const moved = moveNpc(n, (dx / d) * sp, (dz / d) * sp, dt, isBlocked);
  // 盒内兜底：身处大盒深处时分轴移动的每个候选点都 blocked，moveNpc 第一步即被挡死；
  // 此时直接由近及远移到开阔点脱困（占位盒根治后正常不会走到这一步，仅作极端兜底，避免永久卡死）
  if (moved < 0.02 && isBlocked(p.x, p.z)) {
    if (rescueNpc(n, isBlocked, 14)) { n._rescue = null; return true; }
  }
  return moved;
}

/* ============================================================================
 * 健壮闭合环形路线生成（#78 根治“重复航点 / 穿障边 / 密集区无点”导致的 NPC 冻结）
 *  - 候选：在 center 周围多环带、按期望极角分扇区选 count 个互不过近(minGap)的开阔点；
 *  - 穿障边：相邻边(含闭合)0.55m 采样，穿障则在中点垂直方向插入开阔绕行点（最多 count*2 个）；
 *  - 去重：合并 <cleanGap 的近点；清洗后不足 2 点则从候选补回，绝不回退到含重复坐标的原始数组；
 *  - 密集区：主环带失败时逐轮扩大半径（最多 4 轮）+ 候选池补足，保证返回 ≥2 个不同航点。
 * isFree(x,z) 由页面提供（碰撞盒 + 水面 + 景点中心等）。统一用 {x,z}，页面可自行映射大写 X/Z。
 * ========================================================================== */
export function buildLoopRoute(center, radius, count, isFree, opts = {}) {
  const minGap = opts.minGap || 1.7;
  const cleanGap = opts.cleanGap || 1.4;
  const baseA = Math.random() * Math.PI * 2;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const free = (x, z) => { try { return !!isFree(x, z); } catch (e) { return false; } };
  const candAt = (wantA, rBase, rLo, rHi, spread) => {
    for (let t = 0; t < 22; t++) {
      const aa = wantA + (Math.random() - 0.5) * spread;
      const rr = rBase * (rLo + Math.random() * (rHi - rLo));
      const x = center.x + Math.cos(aa) * rr, z = center.z + Math.sin(aa) * rr;
      if (free(x, z)) return { x, z };
    }
    return null;
  };
  const genOnce = (R) => {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const wantA = baseA + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      let pt = null;
      for (let t = 0; t < 16 && !pt; t++) {
        const c = candAt(wantA, R, 0.55, 1.15, 1.0);
        if (c && pts.every((q) => dist(q, c) >= minGap)) pt = c;
      }
      for (let t = 0; t < 16 && !pt; t++) {
        const c = candAt(wantA, R * 1.2, 0.6, 1.4, 1.8);
        if (c && pts.every((q) => dist(q, c) >= minGap)) pt = c;
      }
      if (pt) pts.push(pt);
    }
    return pts;
  };

  // 1) 逐轮扩大半径生成，直到凑够 count（至少 3 个）
  let pts = [];
  for (let attempt = 0; attempt < 4 && pts.length < Math.min(3, count); attempt++) {
    pts = genOnce(radius * (1 + attempt * 0.45));
  }
  // 2) 仍不足：多环带候选池补足到至少 2 个不同点
  if (pts.length < 2) {
    const pool = [];
    for (let ring = 0; ring < 6 && pool.length < 48; ring++) {
      const R = radius * (0.5 + ring * 0.35);
      for (let k = 0; k < 24; k++) {
        const a = Math.random() * Math.PI * 2;
        const x = center.x + Math.cos(a) * R, z = center.z + Math.sin(a) * R;
        if (free(x, z)) pool.push({ x, z });
      }
    }
    for (const c of pool) {
      if (pts.every((q) => dist(q, c) >= minGap)) pts.push(c);
      if (pts.length >= Math.max(2, count)) break;
    }
  }
  // 3) 极端封闭兜底：调用方 center 为开阔出生点，理论上不会为空；为空时给中心单点（绝不构造 blocked 点）
  if (pts.length === 0) {
    pts = [{ x: center.x, z: center.z }];
  }

  // 4) 穿障边：在中点垂直方向插入开阔绕行点（每轮插入后重扫，最多 count*2 个）
  const edgeBlocked = (a, b) => {
    const seg = Math.max(4, Math.ceil(dist(a, b) / 0.55));
    for (let s = 1; s < seg; s++) {
      const x = a.x + (b.x - a.x) * s / seg, z = a.z + (b.z - a.z) * s / seg;
      if (!free(x, z)) return true;
    }
    return false;
  };
  const insertDetour = (a, b) => {
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    const px = -dz / L, pz = dx / L;
    for (const side of [1, -1]) {
      for (let t = 0; t < 10; t++) {
        const off = (0.8 + Math.random() * 1.4) * side;
        const along = (Math.random() - 0.5) * 0.5;
        const x = mx + px * off + (dx / L) * along, z = mz + pz * off + (dz / L) * along;
        if (free(x, z) && pts.every((q) => dist(q, { x, z }) >= cleanGap)) return { x, z };
      }
    }
    return null;
  };
  let inserts = 0;
  for (let pass = 0; pass < 3 && inserts < count * 2; pass++) {
    let changed = false;
    const m = pts.length;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % m];
      if (edgeBlocked(a, b)) {
        const d = insertDetour(a, b);
        if (d) { pts.splice(i + 1, 0, d); inserts++; changed = true; break; }
      }
    }
    if (!changed) break;
  }

  // 5) 去重合并近点（绝不回退到含重复坐标的原始数组）
  const cleaned = [];
  for (const pt of pts) {
    const last = cleaned[cleaned.length - 1];
    if (!last || dist(last, pt) >= cleanGap) cleaned.push(pt);
  }
  while (cleaned.length > 2 && dist(cleaned[0], cleaned[cleaned.length - 1]) < cleanGap) cleaned.pop();
  if (cleaned.length < 2) {
    // 极端密集区：在中心周围扩大环带找第二个“开阔且足够远”的点；
    // 找不到则保留单个开阔点（绝不构造 blocked 航点），由页面调用层重建大半径路线
    const base = cleaned[0] || { x: center.x, z: center.z };
    let second = null;
    for (let ring = 0; ring < 14 && !second; ring++) {
      const R = radius * (0.6 + ring * 0.4);
      for (let k = 0; k < 28; k++) {
        const a = Math.random() * Math.PI * 2;
        const x = center.x + Math.cos(a) * R, z = center.z + Math.sin(a) * R;
        if (dist({ x, z }, base) >= minGap && free(x, z)) { second = { x, z }; break; }
      }
    }
    if (second) { cleaned.length = 0; cleaned.push(base, second); }
  }
  return cleaned;
}

export function animatePerson(g, pose, t, dt) {
  if (g.userData && g.userData.isGlb) { animateGlb(g, pose, dt); return; }
  const p = g.userData && g.userData.parts;
  if (!p) return;
  const { body, head, armL, armR, legL, legR, hem, kneeL, kneeR, footL, footR, eyeL, eyeR } = p;
  const dtc = (typeof dt === 'number' && dt > 0) ? dt : 0.016;
  const role = g.userData.role || 'guest';

  body.rotation.set(0, 0, 0);
  body.position.set(0, 0, 0);
  body.scale.set(1, 1, 1);
  head.rotation.set(0, 0, 0);
  armL.rotation.set(0, 0, 0);
  armR.rotation.set(0, 0, 0);
  if (legL) legL.rotation.set(0, 0, 0);
  if (legR) legR.rotation.set(0, 0, 0);
  if (kneeL) kneeL.rotation.set(0, 0, 0);
  if (kneeR) kneeR.rotation.set(0, 0, 0);
  if (footL) footL.rotation.set(0, 0, 0);
  if (footR) footR.rotation.set(0, 0, 0);
  if (hem) hem.rotation.set(0, 0, 0);

  const breathe = Math.sin(t * 1.7);

  if (pose === 'walk' || pose === 'run') {
    const run = pose === 'run';
    let freq = run ? 10.5 : 6.2;
    let amp = run ? 0.85 : 0.5;
    if (!run) {
      // 身份步态：孩童轻快小步高频、官员从容慢稳、女眷小步含蓄
      if (role === 'child') { freq = 8.0; amp = 0.46; }
      else if (role === 'official') { freq = 5.2; amp = 0.5; }
      else if (role === 'lady') { freq = 5.4; amp = 0.38; }
    }
    const ph = t * freq;
    const sw = Math.sin(ph);
    armL.rotation.x = sw * amp;
    armR.rotation.x = -sw * amp;
    if (legL) legL.rotation.x = -sw * amp * 0.72;
    if (legR) legR.rotation.x = sw * amp * 0.72;
    if (hem) {
      hem.rotation.x = sw * (run ? 0.22 : 0.15);
      hem.rotation.z = Math.sin(ph) * (run ? 0.05 : 0.04);
    }
    body.position.y = Math.abs(Math.sin(ph)) * (run ? 0.08 : 0.05);
    body.rotation.z = Math.sin(ph) * (run ? 0.05 : 0.035);
    body.rotation.y = sw * 0.05; // 肩胯轻微扭转
    if (run) body.rotation.x = 0.14;
    head.rotation.x = -Math.abs(Math.sin(ph)) * 0.05;
  } else if (pose === 'crouch') {
    body.scale.y = 0.78;
    body.position.y = -0.08;
    armL.rotation.x = 0.5;
    armR.rotation.x = 0.5;
    if (legL) legL.rotation.x = 0.7;
    if (legR) legR.rotation.x = 0.7;
    head.rotation.x = 0.12;
  } else if (pose === 'jump') {
    armL.rotation.x = -0.6;
    armR.rotation.x = -0.6;
    armL.rotation.z = 0.35;
    armR.rotation.z = -0.35;
    if (legL) legL.rotation.x = 0.35;
    if (legR) legR.rotation.x = -0.2;
    head.rotation.x = -0.1;
  } else if (pose === 'prone') {
    // 俯卧姿态统一由函数末尾的“俯卧混合层”驱动（body 翻转 + 四肢/膝/脚），此处不设基础值
  } else if (pose === 'attack') {
    const ph = t * 7.5;
    const punchR = Math.max(0, Math.sin(ph));
    const punchL = Math.max(0, Math.sin(ph + Math.PI));
    armR.rotation.x = -1.35 * punchR;
    armL.rotation.x = -1.35 * punchL;
    armR.rotation.z = -0.15;
    armL.rotation.z = 0.15;
    body.rotation.x = 0.18;
    head.rotation.x = 0.1;
  } else if (pose === 'crawl') {
    const ph = t * 5;
    const sw = Math.sin(ph);
    body.scale.y = 0.58;
    body.position.y = -0.16 + Math.abs(Math.sin(ph)) * 0.04;
    body.rotation.x = 0.55;
    armL.rotation.x = 0.7 * sw;
    armR.rotation.x = -0.7 * sw;
    if (legL) legL.rotation.x = -sw * 0.7;
    if (legR) legR.rotation.x = sw * 0.7;
    head.rotation.x = 0.35;
  } else if (pose === 'work') {
    // 劳作：身体微前倾，双臂交替前伸下压，双腿分立站稳
    const ph = t * 4.4;
    const sw = Math.sin(ph);
    body.rotation.x = 0.2;
    armR.rotation.x = -0.95 + sw * 0.4;
    armL.rotation.x = -0.55 - sw * 0.3;
    armR.rotation.z = -0.18;
    armL.rotation.z = 0.12;
    if (legL) legL.rotation.x = 0.12;
    if (legR) legR.rotation.x = -0.12;
    body.position.y = Math.abs(Math.sin(ph)) * 0.02;
    head.rotation.x = 0.14;
  } else if (pose === 'guard') {
    // 站岗：挺胸直立、双臂贴体，头部缓慢左右扫视
    body.rotation.x = -0.04;
    armL.rotation.x = 0.06;
    armR.rotation.x = 0.06;
    head.rotation.y = Math.sin(t * 0.5) * 0.4;
    head.rotation.x = Math.sin(t * 0.8) * 0.04;
  } else if (pose === 'shelter') {
    // #109 檐下避雨：微微缩身、双臂在身前收拢、低头、轻微瑟缩抖动，偶尔抬头张望
    const shiver = Math.sin(t * 16) * 0.006;
    body.rotation.x = 0.1;
    body.position.y = -0.03 + shiver;
    body.scale.y = 0.97;
    armL.rotation.x = -1.22; armR.rotation.x = -1.22; // 双臂前抬至胸前
    // Euler XYZ 下，下垂臂(0,-1,0)的 x 分量=sin(z)：左臂在 -X 肩，z>0 才向 +X(身体中线)合拢；
    // 右臂在 +X 肩，z<0 向 -X 合拢。符号写反会变成双臂向两侧平张（T-pose）。
    armL.rotation.z = 0.5; armR.rotation.z = -0.5;
    head.rotation.x = 0.16;
    head.rotation.y = Math.sin(t * 0.6) * 0.12;
    if (legL) legL.rotation.x = 0.06;
    if (legR) legR.rotation.x = -0.06;
  } else {
    // 待机：呼吸起伏 + 重心轻微左右转移 + 头部张望 + 手臂微摆
    body.position.y = breathe * 0.02;
    body.position.x = Math.sin(t * 0.8) * 0.015;
    head.rotation.y = Math.sin(t * 0.7) * 0.18;
    head.rotation.x = Math.sin(t * 1.1) * 0.05;
    armL.rotation.x = breathe * 0.06;
    armR.rotation.x = -breathe * 0.06;
    // 身份贴合的侍立仪态（依据清代冠服/礼仪形制）：
    if (role === 'official') {
      // 官员：双手交叠腹前，躯干微挺，仪态从容端正
      body.rotation.x = -0.03;
      armL.rotation.x = -0.3; armR.rotation.x = -0.3;
      armL.rotation.z = 0.34; armR.rotation.z = -0.34;
      head.rotation.x = 0;
    } else if (role === 'lady') {
      // 女眷：拢袖身前、头微低含蓄，目光平视略垂
      body.rotation.x = 0.02;
      armL.rotation.x = -0.32; armR.rotation.x = -0.32;
      armL.rotation.z = 0.3; armR.rotation.z = -0.3;
      head.rotation.x = 0.07;
    } else if (role === 'vendor') {
      // 商贩：一手叉腰、一手前摊招揽，身体略松
      armL.rotation.z = 0.4; armL.rotation.x = -0.1;
      armR.rotation.x = -0.5; armR.rotation.z = -0.16;
    } else if (role === 'child') {
      // 孩童：双臂微张、轻快站立，身体随呼吸轻晃
      armL.rotation.z = 0.36; armR.rotation.z = -0.36;
      body.rotation.z = Math.sin(t * 1.6) * 0.03;
    }
  }

  /* ======================================================================
   * 俯卧混合层：整体翻转放在 body 层（body 是外层 g 的子节点，处于 g.rotation.y
   * 朝向坐标系内，故翻转方向跟随玩家朝向；避免旧版外层 g.rotation.x 与 yaw 耦合、
   * 翻转不跟朝向的问题）。pb 为 0→1 的平滑混合系数，趴下/起身均有过渡；
   * 躯干放平贴地、双臂前伸、双腿后伸、弯膝翘起小腿以露出赤脚、头微抬。
   * ==================================================================== */
  const ud = g.userData;
  const pbTarget = pose === 'prone' ? 1 : 0;
  ud._pb = THREE.MathUtils.damp(ud._pb || 0, pbTarget, 15, dtc);
  const pb = ud._pb;
  if (pb > 0.001) {
    const proneY = (typeof ud.proneY === 'number') ? ud.proneY : 0.2;
    // 躯干放平（正面朝下）并抬到贴地高度
    body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, Math.PI / 2, pb);
    body.position.y = THREE.MathUtils.lerp(body.position.y, proneY, pb);
    // 双臂向前下方伸直、手接近地面（α≈π+0.26 经 body 翻转后指向前下方），略外张
    armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, Math.PI + 0.22, pb);
    armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, Math.PI + 0.22, pb);
    armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, 0.17, pb);
    armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, -0.17, pb);
    // 双腿向后伸直、自然分开（略外八），避免双脚重叠
    if (legL) {
      legL.rotation.x = THREE.MathUtils.lerp(legL.rotation.x, 0, pb);
      legL.rotation.z = THREE.MathUtils.lerp(legL.rotation.z, 0.1, pb);
    }
    if (legR) {
      legR.rotation.x = THREE.MathUtils.lerp(legR.rotation.x, 0, pb);
      legR.rotation.z = THREE.MathUtils.lerp(legR.rotation.z, -0.1, pb);
    }
    // 膝盖弯曲：小腿自然上翘（放松俯卧），让赤脚在身后清晰露出
    if (kneeL) kneeL.rotation.x = THREE.MathUtils.lerp(kneeL.rotation.x, 1.0, pb);
    if (kneeR) kneeR.rotation.x = THREE.MathUtils.lerp(kneeR.rotation.x, 1.0, pb);
    // 脚踝补偿：脚面朝上、脚趾朝后（α≈π/2 经 body 翻转后脚掌平放），略绷直
    if (footL) footL.rotation.x = THREE.MathUtils.lerp(footL.rotation.x, Math.PI / 2 - 0.1, pb);
    if (footR) footR.rotation.x = THREE.MathUtils.lerp(footR.rotation.x, Math.PI / 2 - 0.1, pb);
    // 头抬起，脸朝前下方（能看到侧脸/眼睛），避免完全埋地
    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -0.72, pb);
  }

  /* —— #91 表情情绪层（仅主角哪吒：有 browL/innerMouth/teeth）：按姿态驱动眉/眼/嘴，
        配合眨眼，让主角有开心、兴奋、惊喜、专注、吃力等情绪；NPC 仅保留眨眼。 —— */
  const isHero = !!(p.browL || p.innerMouth || p.teeth);
  // 各姿态表情目标：eye=睁眼度(纵向) lift=眉抬高 angle=眉内八(专注) mouth=口腔张合
  const EXPR = {
    idle:   { eye: 1.0,  lift: 0.004, angle: 0.0,  mouth: 1.0 },
    walk:   { eye: 1.03, lift: 0.006, angle: 0.02, mouth: 1.05 },
    run:    { eye: 1.1,  lift: 0.012, angle: -0.02, mouth: 1.22 },
    jump:   { eye: 1.18, lift: 0.02,  angle: -0.05, mouth: 1.45 },
    attack: { eye: 0.82, lift: -0.006, angle: 0.16, mouth: 0.72 },
    crouch: { eye: 0.92, lift: -0.002, angle: 0.08, mouth: 0.9 },
    prone:  { eye: 0.9,  lift: -0.004, angle: 0.1,  mouth: 0.85 },
    crawl:  { eye: 0.92, lift: -0.002, angle: 0.08, mouth: 0.9 },
    work:   { eye: 0.95, lift: -0.002, angle: 0.06, mouth: 0.92 },
    guard:  { eye: 1.0,  lift: 0.0,   angle: 0.03, mouth: 0.95 }
  };
  if (isHero) {
    if (!g.userData._expr) g.userData._expr = { eye: 1, lift: 0, angle: 0, mouth: 1 };
    const ex = g.userData._expr;
    const tg = EXPR[pose] || EXPR.idle;
    const k = 1 - Math.exp(-10 * dtc);
    ex.eye += (tg.eye - ex.eye) * k;
    ex.lift += (tg.lift - ex.lift) * k;
    ex.angle += (tg.angle - ex.angle) * k;
    ex.mouth += (tg.mouth - ex.mouth) * k;
    if (p.browL) { p.browL.position.y = 0.108 + ex.lift; p.browL.rotation.z = -ex.angle; }
    if (p.browR) { p.browR.position.y = 0.108 + ex.lift; p.browR.rotation.z = ex.angle; }
    if (p.innerMouth) p.innerMouth.scale.set(1, ex.mouth, 1);
  }
  // 眨眼：约 4.4s 一次、闭合 0.16s；主角与 NPC 均生效（无眼组则跳过）
  if (eyeL || eyeR) {
    if (typeof g.userData._blinkOff !== 'number') g.userData._blinkOff = Math.random() * 4;
    const cycle = 4.4;
    const bt = (t + g.userData._blinkOff) % cycle;
    let blink = 1;
    if (bt > cycle - 0.16) {
      const kk = Math.min(1, Math.max(0, (bt - (cycle - 0.16)) / 0.16));
      blink = 1 - Math.sin(kk * Math.PI) * 0.94;
    }
    const eyeOpen = isHero ? g.userData._expr.eye : 1;
    if (eyeL) eyeL.scale.set(1, eyeOpen * blink, 1);
    if (eyeR) eyeR.scale.set(1, eyeOpen * blink, 1);
  }
}
