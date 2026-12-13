/* ============================================================================
 * 自然植被增强（#66 草坪 / #67 水生植物）
 *  - 草地 Canvas 纹理（零外部资源，无缝噪点 + 草叶笔触）
 *  - 交叉草叶簇 InstancedMesh（1 draw call，顶点色 + 每簇色差）
 *  - 荷塘：带缺口荷叶、多层荷花（花瓣/莲蓬/花梗三实例）、岸线芦苇、
 *    水面浮萍、浅滩莲藕。全部实例化，控制 draw call。
 *  避让（建筑/水面/岛洞/台基）由调用方通过 canPlace / inHole / nearBuilding 回调传入。
 * ========================================================================== */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------------- 草地纹理 ---------------- */
export function makeGrassTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#6f8a52';
  x.fillRect(0, 0, 256, 256);
  // 大尺度明暗斑块（模拟草地疏密/湿度变化）
  for (let i = 0; i < 46; i++) {
    const px = Math.random() * 256, py = Math.random() * 256, r = 18 + Math.random() * 52;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const dark = Math.random() < 0.5;
    g.addColorStop(0, dark ? 'rgba(52,74,36,0.20)' : 'rgba(150,180,104,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  }
  // 草叶笔触（细碎、方向略随机，边缘 wrap 保证平铺接缝不明显）
  const greens = ['#5a7a3e', '#7fa05a', '#8aa860', '#6b8a48', '#76964f', '#93a85f', '#a89a5e'];
  for (let i = 0; i < 9000; i++) {
    x.strokeStyle = greens[(Math.random() * greens.length) | 0];
    x.globalAlpha = 0.22 + Math.random() * 0.5;
    const px = Math.random() * 256, py = Math.random() * 256;
    const len = 2 + Math.random() * 4, a = -Math.PI / 2 + (Math.random() - 0.5) * 0.9;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
    x.stroke();
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/* ---------------- 水面波纹纹理（近白浅底 × 水面基色，横向细波纹，左右无缝） ---------------- */
export function makeWaterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#eef4f2'; x.fillRect(0, 0, 256, 256);
  // 大面积柔和明暗（水流深浅）
  for (let i = 0; i < 26; i++) {
    const px = Math.random() * 256, py = Math.random() * 256, r = 20 + Math.random() * 60;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, Math.random() < 0.5 ? 'rgba(120,150,150,0.10)' : 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 6.283); x.fill();
  }
  // 横向细波纹：频率取基频整数倍，保证左右平铺无缝；y 避开上下边缘
  for (let row = 0; row < 20; row++) {
    const y0 = 10 + (row / 19) * 236;
    const amp = 2 + Math.random() * 4;
    const k = 1 + ((Math.random() * 3) | 0);
    const freq = (Math.PI * 2 / 256) * k;
    const ph = Math.random() * 6.28;
    const trace = (dy, style, lw) => {
      x.beginPath();
      for (let px = 0; px <= 256; px += 4) {
        const py = y0 + dy + Math.sin(px * freq + ph) * amp;
        if (px === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.strokeStyle = style; x.lineWidth = lw; x.stroke();
    };
    trace(0, `rgba(255,255,255,${0.10 + Math.random() * 0.16})`, 1 + Math.random() * 1.6);
    trace(2.4, 'rgba(70,100,104,0.10)', 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/* ---------------- 荷叶径向叶脉纹理（圆心对齐 CircleGeometry UV 中心） ---------------- */
function makeLotusLeafTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, '#f4f8ec'); g.addColorStop(0.72, '#e9f1dc'); g.addColorStop(1, '#dce8cc');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    x.strokeStyle = 'rgba(72,112,52,0.32)'; x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(128, 128);
    x.lineTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124); x.stroke();
    for (let r = 42; r < 118; r += 26) {
      const px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r;
      x.strokeStyle = 'rgba(72,112,52,0.16)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(px, py);
      x.lineTo(px + Math.cos(a + 0.5) * 14, py + Math.sin(a + 0.5) * 14);
      x.moveTo(px, py);
      x.lineTo(px + Math.cos(a - 0.5) * 14, py + Math.sin(a - 0.5) * 14);
      x.stroke();
    }
  }
  x.fillStyle = 'rgba(92,132,62,0.5)';
  x.beginPath(); x.arc(128, 128, 6, 0, 6.283); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}
const LOTUS_LEAF_TEX = makeLotusLeafTexture();

/* ---------------- 草叶簇几何（3 片交叉草叶，顶点色） ---------------- */
function paintVertexColor(geo, color) {
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
function makeTuftGeometry() {
  const pos = [], col = [], idx = [];
  // 灰度渐变系数（与 instanceColor 相乘）：草根略暗、草尖亮，避免深顶点色 × 实例色后整体发黑
  const base = new THREE.Color(0.6, 0.65, 0.54), mid = new THREE.Color(0.82, 0.86, 0.72), tip = new THREE.Color(1, 1, 0.92);
  const blades = 5;
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const w = 0.085, h = 0.3 + Math.random() * 0.16;
    const bend = (Math.random() - 0.5) * 0.14; // 叶尖自然弯曲
    const local = [
      [-w / 2, 0, 0], [w / 2, 0, 0],
      [bend * 0.3 - w * 0.22, h * 0.55, 0], [bend, h, 0], [bend * 0.3 + w * 0.22, h * 0.55, 0]
    ];
    const colors = [base, base, mid, tip, mid];
    const bi = pos.length / 3;
    local.forEach(([px, py, pz], i) => {
      pos.push(px * ca + pz * sa, py, -px * sa + pz * ca);
      col.push(colors[i].r, colors[i].g, colors[i].b);
    });
    idx.push(bi, bi + 1, bi + 2, bi, bi + 2, bi + 4, bi + 4, bi + 2, bi + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/* 草簇实例场：count 个实例，canPlace(x,z) 为 false 则跳过；1 draw call。
   返回的 InstancedMesh 附带 updateGrass(px,pz,dt)：玩家经过时草簇沿行进方向并向两侧倒伏/拨开，
   离开后阻尼回弹，形成“穿越草丛”的触感。 */
export function createGrassField({
  count = 4000, halfW = 140, halfD = 120, canPlace = null, y = 0,
  patchCount = 0, patchPer = 0, patchRadius = 2.8, patchCenters = null
} = {}) {
  const geo = makeTuftGeometry();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  // 每簇基础变换 + 当前弯曲强度（CPU 交互用，避免每帧重建对象）
  const tufts = [];
  // 先收集全部簇（全局均匀 + 簇生斑块），再一次性建 InstancedMesh，
  // 使斑块草与全局草共用同一个实例网格与同一套 updateGrass 倒伏交互（单 draw call）。
  const items = [];
  const addTuft = (x, z) => {
    if (canPlace && !canPlace(x, z)) return false;
    const rotY = Math.random() * Math.PI * 2;
    const s = 0.72 + Math.random() * 0.55; // 草簇整体放大（叶高约 0.4–0.65m），第三人称远景下穿越更明显
    items.push({
      x, z, rotY,
      sx: s * (0.85 + Math.random() * 0.3),
      sy: s * (0.9 + Math.random() * 0.35),
      sz: s * (0.85 + Math.random() * 0.3),
      hue: 0.24 + Math.random() * 0.08,
      sat: 0.45 + Math.random() * 0.18,
      lit: 0.42 + Math.random() * 0.16
    });
    return true;
  };
  // 1) 全局均匀草簇（草地底色）
  let placed = 0, tries = 0;
  while (placed < count && tries < count * 12) {
    tries++;
    const x = (Math.random() - 0.5) * 2 * halfW;
    const z = (Math.random() - 0.5) * 2 * halfD;
    if (addTuft(x, z)) placed++;
  }
  // 2) 簇生草丛斑块：真实草丛本就簇生/斑块状分布（非均匀地毯），局部高密度让玩家穿过时
  //    成片倒伏、向两侧拨开，形成《和平精英》式“穿越草丛”的触感；斑块中心须落在可放置草坪。
  const centers = [];
  const pushCenter = (cx, cz, r) => {
    if (canPlace && !canPlace(cx, cz)) return false;
    centers.push({ x: cx, z: cz, r });
    return true;
  };
  if (Array.isArray(patchCenters)) {
    for (const pc of patchCenters) {
      if (pc && typeof pc.x === 'number' && typeof pc.z === 'number') {
        pushCenter(pc.x, pc.z, typeof pc.r === 'number' ? pc.r : patchRadius);
      }
    }
  }
  let guard = 0;
  while (centers.length < patchCount && guard < patchCount * 20) {
    guard++;
    const cx = (Math.random() - 0.5) * 2 * halfW;
    const cz = (Math.random() - 0.5) * 2 * halfD;
    pushCenter(cx, cz, patchRadius * (0.8 + Math.random() * 0.5));
  }
  for (const ct of centers) {
    let n = 0, t = 0;
    while (n < patchPer && t < patchPer * 16) {
      t++;
      const ang = Math.random() * Math.PI * 2;
      const rr = ct.r * Math.sqrt(Math.random()); // 圆盘采样
      // 边缘柔化：中心约 60% 半径内满密度，向外到边缘接受率线性降到 0，
      // 使斑块由密到疏自然过渡（真实草丛边缘有零星草），避免整齐的硬圆边
      const edge = rr / ct.r;
      const accept = edge < 0.6 ? 1 : Math.max(0, 1 - (edge - 0.6) / 0.4);
      if (Math.random() > accept) continue;
      if (addTuft(ct.x + Math.cos(ang) * rr, ct.z + Math.sin(ang) * rr)) n++;
    }
  }
  // 一次性创建实例网格并填充
  const total = items.length;
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(total, 1));
  for (let i = 0; i < total; i++) {
    const it = items[i];
    dummy.position.set(it.x, y, it.z);
    dummy.rotation.set(0, it.rotY, 0);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    c.setHSL(it.hue, it.sat, it.lit);
    mesh.setColorAt(i, c);
    tufts.push({ x: it.x, z: it.z, rotY: it.rotY, sx: it.sx, sy: it.sy, sz: it.sz, bend: 0 });
  }
  mesh.count = total;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.patchCenters = centers; // 实际生效的斑块中心（供验收/调试定位）

  // —— 玩家穿越交互：附近草簇倒伏/拨开，离开回弹 ——
  const R = 4.6;                 // 影响半径（米）：第三人称远景下扩大响应范围，保证玩家周围一圈草被拨开
  const MAX_ANGLE = 1.05;        // 最大倒伏角（弧度，约 60°，穿越时明显拨开）
  const axis = new THREE.Vector3();
  const qBase = new THREE.Quaternion();
  const qBend = new THREE.Quaternion();
  const qFinal = new THREE.Quaternion();
  const eul = new THREE.Euler();
  let lastX = 0, lastZ = 0, hasLast = false, velX = 0, velZ = 0;
  mesh.updateGrass = function (px, pz, dt) {
    dt = Math.min(Math.max(dt, 0.001), 0.05);
    if (hasLast) {
      const ivx = (px - lastX) / dt, ivz = (pz - lastZ) / dt;
      velX += (ivx - velX) * 0.25;
      velZ += (ivz - velZ) * 0.25;
    }
    lastX = px; lastZ = pz; hasLast = true;
    const speed = Math.hypot(velX, velZ);
    const moving = speed > 0.6;
    const dirX = moving ? velX / speed : 0, dirZ = moving ? velZ / speed : 0;
    const moveK = Math.min(speed / 4.5, 1);
    let dirty = false;
    for (let i = 0; i < tufts.length; i++) {
      const t = tufts[i];
      const dx = t.x - px, dz = t.z - pz;
      const dist = Math.hypot(dx, dz);
      let target = 0;
      if (dist < R) {
        const near = 1 - dist / R;
        // 行进方向倒伏 + 向两侧/前方拨开；静止站在草中时身体半径内轻微压弯
        const staticK = dist < 0.75 ? 0.42 : 0;
        target = Math.max(near * moveK * 0.95, staticK);
      }
      const prev = t.bend;
      t.bend += (target - t.bend) * (1 - Math.exp(-14 * dt));
      if (t.bend < 0.002 && target === 0) t.bend = 0;
      if (Math.abs(t.bend - prev) > 0.0008 || t.bend > 0.002) {
        dirty = true;
        if (t.bend > 0.002) {
          // 弯曲方向 = 行进方向*0.8 + 远离玩家径向*0.6（正前方顺倒、两侧向外分开）
          let bx = dirX * 0.8, bz = dirZ * 0.8;
          if (dist > 1e-4) { bx += (dx / dist) * 0.6; bz += (dz / dist) * 0.6; }
          const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
          // 旋转轴 = Y × bendDir = (bz, 0, -bx)，绕此轴倾斜使草尖倒向 bendDir
          axis.set(bz, 0, -bx);
          qBend.setFromAxisAngle(axis, t.bend * MAX_ANGLE);
          eul.set(0, t.rotY, 0);
          qBase.setFromEuler(eul);
          qFinal.copy(qBend).multiply(qBase);
          dummy.position.set(t.x, y, t.z);
          dummy.quaternion.copy(qFinal);
          dummy.scale.set(t.sx, t.sy, t.sz);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        } else {
          // 回弹到基础矩阵
          dummy.position.set(t.x, y, t.z);
          dummy.rotation.set(0, t.rotY, 0);
          dummy.scale.set(t.sx, t.sy, t.sz);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
      }
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}

/* ---------------- 荷塘构件几何 ---------------- */
// 荷叶：带楔形缺口的圆片（浮于水面）
function makeLotusLeafGeometry() {
  const g = new THREE.CircleGeometry(0.5, 22, 0.35, Math.PI * 2 - 0.7);
  g.rotateX(-Math.PI / 2);
  return g;
}
// 荷花花瓣：两层花瓣合并，以植株底部为原点
function makeLotusPetalGeometry() {
  const geos = [];
  const layers = [
    { n: 9, r: 0.17, h: 0.24, tilt: 0.95, y: 0.40 },
    { n: 7, r: 0.11, h: 0.19, tilt: 0.5, y: 0.46 }
  ];
  layers.forEach((L) => {
    for (let i = 0; i < L.n; i++) {
      const a = (i / L.n) * Math.PI * 2;
      const p = new THREE.SphereGeometry(0.075, 8, 6);
      p.scale(0.72, 1.55, 0.34);
      p.translate(0, L.h * 0.5, 0);
      p.rotateX(L.tilt);
      p.translate(0, L.y, 0);
      p.rotateY(a);
      geos.push(p);
    }
  });
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return m;
}
// 芦苇丛：多根直立茎 + 顶部穗，顶点色
function makeReedGeometry() {
  const geos = [];
  const stemC = new THREE.Color(0x8a9a4a), headC = new THREE.Color(0x8a6a3a);
  for (let i = 0; i < 7; i++) {
    const h = 0.7 + Math.random() * 0.55;
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.13;
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    const stem = new THREE.CylinderGeometry(0.012, 0.02, h, 5);
    stem.translate(ox, h / 2, oz);
    paintVertexColor(stem, stemC);
    geos.push(stem);
    const head = new THREE.CylinderGeometry(0.024, 0.034, 0.17, 6);
    head.translate(ox, h + 0.06, oz);
    paintVertexColor(head, headC);
    geos.push(head);
  }
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return m;
}
// 莲藕：四段横放藕节 + 节环，浅黄褐
function makeLotusRootGeometry() {
  const geos = [];
  const c1 = new THREE.Color(0xd8c08a), c2 = new THREE.Color(0xcbb27a), nodeC = new THREE.Color(0xb89a62);
  const n = 4;
  for (let i = 0; i < n; i++) {
    const seg = new THREE.CylinderGeometry(0.075, 0.075, 0.17, 8);
    seg.rotateZ(Math.PI / 2);
    seg.translate(i * 0.155 - 0.23, 0.07, 0);
    paintVertexColor(seg, i % 2 ? c1 : c2);
    geos.push(seg);
    const node = new THREE.CylinderGeometry(0.088, 0.088, 0.032, 8);
    node.rotateZ(Math.PI / 2);
    node.translate(i * 0.155 - 0.15, 0.07, 0);
    paintVertexColor(node, nodeC);
    geos.push(node);
  }
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return m;
}

/* 通用实例填充：place(i) 返回 {x,y,z,ry,s,color} 或 null；返回实际数量 */
function fillInstances(mesh, total, place) {
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let placed = 0, tries = 0;
  while (placed < total && tries < total * 14) {
    tries++;
    const p = place(placed);
    if (!p) continue;
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
    const s = p.s || 1;
    dummy.scale.set(p.sx || s, p.sy || s, p.sz || s);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    if (p.color) { c.set(p.color); mesh.setColorAt(placed, c); }
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return placed;
}

/* 荷塘水生植物总散布。
   waterBodies: [{x,z,r,sx,sz}]；inHole(x,z) 排除岛洞陆地；nearBuilding(x,z,pad) 岸线避让。 */
export function createAquaticPlants(waterBodies, {
  inHole = null, nearBuilding = null,
  lotus = 16, leaf = 48, reed = 34, duck = 260, root = 4
} = {}) {
  const group = new THREE.Group();
  const valid = (x, z, pad = 0.4) =>
    !(inHole && inHole(x, z)) && !(nearBuilding && nearBuilding(x, z, pad));
  const point = (wb, rMin, rMax) => {
    const a = Math.random() * Math.PI * 2;
    const rr = Math.sqrt(Math.random() * (rMax * rMax - rMin * rMin) + rMin * rMin);
    return { x: wb.x + Math.cos(a) * rr * wb.sx, z: wb.z + Math.sin(a) * rr * wb.sz };
  };

  /* —— 荷叶（浮水，水面中内区） —— */
  const leafGeo = makeLotusLeafGeometry();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5c9a4e, roughness: 0.72, side: THREE.DoubleSide, map: LOTUS_LEAF_TEX });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, waterBodies.length * leaf);
  fillInstances(leafMesh, waterBodies.length * leaf, () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.18, wb.r * 0.92);
    if (!valid(p.x, p.z, 0.2)) return null;
    return { x: p.x, y: 0.06, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.6 + Math.random() * 0.9, color: new THREE.Color().setHSL(0.29 + Math.random() * 0.05, 0.42, 0.32 + Math.random() * 0.12).getHex() };
  });
  leafMesh.receiveShadow = true;
  group.add(leafMesh);

  /* —— 浮萍（极小圆片，密集浮于水面） —— */
  const duckGeo = new THREE.CircleGeometry(0.09, 6);
  duckGeo.rotateX(-Math.PI / 2);
  const duckMat = new THREE.MeshStandardMaterial({ color: 0x6f9a4a, roughness: 0.9, side: THREE.DoubleSide });
  const duckMesh = new THREE.InstancedMesh(duckGeo, duckMat, waterBodies.length * duck);
  fillInstances(duckMesh, waterBodies.length * duck, () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.1, wb.r * 0.95);
    if (!valid(p.x, p.z, 0.1)) return null;
    return { x: p.x, y: 0.055, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.6 + Math.random() * 1.1, color: new THREE.Color().setHSL(0.26 + Math.random() * 0.06, 0.45, 0.36 + Math.random() * 0.12).getHex() };
  });
  group.add(duckMesh);

  /* —— 荷花（花瓣 / 莲蓬 / 花梗 三实例共享矩阵） —— */
  const flowerTotal = waterBodies.length * lotus;
  const petalGeo = makeLotusPetalGeometry();
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xe88aa8, roughness: 0.55, side: THREE.DoubleSide });
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, flowerTotal);
  const podGeo = new THREE.CylinderGeometry(0.07, 0.05, 0.09, 10);
  podGeo.translate(0, 0.5, 0);
  const podMat = new THREE.MeshStandardMaterial({ color: 0x9aa84a, roughness: 0.7 });
  const podMesh = new THREE.InstancedMesh(podGeo, podMat, flowerTotal);
  const stemGeo = new THREE.CylinderGeometry(0.016, 0.024, 0.5, 6);
  stemGeo.translate(0, 0.25, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4a7a3a, roughness: 0.8 });
  const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, flowerTotal);
  const flowerPlace = () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.5, wb.r * 0.9);
    if (!valid(p.x, p.z, 0.3)) return null;
    return { x: p.x, y: 0.02, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.8 + Math.random() * 0.5, color: new THREE.Color().setHSL(0.93 + Math.random() * 0.04, 0.55, 0.66 + Math.random() * 0.1).getHex() };
  };
  fillInstances(petalMesh, flowerTotal, flowerPlace);
  // 莲蓬/花梗复用同一批矩阵：直接复制 petalMesh 的矩阵与数量
  podMesh.count = petalMesh.count; stemMesh.count = petalMesh.count;
  podMesh.instanceMatrix.array.set(petalMesh.instanceMatrix.array);
  stemMesh.instanceMatrix.array.set(petalMesh.instanceMatrix.array);
  podMesh.instanceMatrix.needsUpdate = true;
  stemMesh.instanceMatrix.needsUpdate = true;
  petalMesh.receiveShadow = true;
  group.add(stemMesh, podMesh, petalMesh);

  /* —— 芦苇（岸线浅水） —— */
  const reedGeo = makeReedGeometry();
  const reedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  const reedMesh = new THREE.InstancedMesh(reedGeo, reedMat, waterBodies.length * reed);
  fillInstances(reedMesh, waterBodies.length * reed, () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.9, wb.r * 1.08);
    if (!valid(p.x, p.z, 0.6)) return null;
    return { x: p.x, y: 0.02, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.8 + Math.random() * 0.7 };
  });
  reedMesh.receiveShadow = true;
  group.add(reedMesh);

  /* —— 莲藕（浅滩半埋，横放藕节） —— */
  const rootGeo = makeLotusRootGeometry();
  const rootMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const rootMesh = new THREE.InstancedMesh(rootGeo, rootMat, waterBodies.length * root);
  fillInstances(rootMesh, waterBodies.length * root, () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.92, wb.r * 1.02);
    if (!valid(p.x, p.z, 0.5)) return null;
    return { x: p.x, y: 0.0, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.8 + Math.random() * 0.5 };
  });
  group.add(rootMesh);

  return group;
}

/* ---------------- 柔和日间渐变天空穹顶（顶部淡青蓝 → 地平线暖灰白，与雾色衔接） ---------------- */
export function makeSkyDome(topHex, horizonHex, radius = 620) {
  const geo = new THREE.SphereGeometry(radius, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(topHex) },
      horizonColor: { value: new THREE.Color(horizonHex) },
      offset: { value: 24 },
      exponent: { value: 0.72 }
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPosition = wp.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 horizonColor;
      uniform float offset; uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        float t = pow(max(h, 0.0), exponent);
        gl_FragColor = vec4(mix(horizonColor, topColor, t), 1.0);
      }`
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
