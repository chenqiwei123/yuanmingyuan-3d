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

/* ---------------- 草地纹理（#90 短密高尔夫草坪：鲜亮翠绿 + 割草条纹 + 细密短笔触） ---------------- */
export function makeGrassTexture() {
  const S = 1024; // #90 三轮：纹理 256→1024，近景短草绒面清晰不糊（tile 仍约 7.9m）
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  // 基底：修剪整齐的草坪翠绿（参考高尔夫球道/果岭，鲜亮而不荧光）
  x.fillStyle = '#5f8f3c';
  x.fillRect(0, 0, S, S);

  // ① 割草条纹（mowing stripes）：8 条等宽竖带、偶数交替，tile 边界无缝；
  //    低对比明暗模拟割草机往复使草叶倒伏方向不同而产生的深浅条带（高尔夫球场标志性质感）。
  const STRIPES = 8, sw = S / STRIPES;
  for (let i = 0; i < STRIPES; i++) {
    x.fillStyle = i % 2 === 0 ? 'rgba(255,255,235,0.06)' : 'rgba(18,54,14,0.08)';
    x.fillRect(i * sw, 0, sw, S);
  }
  // 条纹边界柔化过渡，避免硬边
  for (let i = 0; i <= STRIPES; i++) {
    const bx = i * sw;
    const g = x.createLinearGradient(bx - 28, 0, bx + 28, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,255,235,0.05)' : 'rgba(18,54,14,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(bx - 28, 0, 56, S);
  }

  // ② 大尺度柔和明暗（轻微湿度/疏密，压低对比，避免旧版脏斑块感）
  for (let i = 0; i < 46; i++) {
    const px = Math.random() * S, py = Math.random() * S, r = 60 + Math.random() * 170;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const dark = Math.random() < 0.5;
    g.addColorStop(0, dark ? 'rgba(40,74,28,0.09)' : 'rgba(160,198,110,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  }

  // ③ 细密短草叶笔触（1024 画布上 1.5–5px ≈ 地面 1–4cm，密而短，近看呈绒面而非长草）
  const greens = ['#4f7d31', '#6ba044', '#79ad4e', '#5d8c38', '#74a64a', '#86b356', '#568534', '#6f9c40'];
  x.lineCap = 'round';
  for (let i = 0; i < 72000; i++) {
    x.strokeStyle = greens[(Math.random() * greens.length) | 0];
    x.globalAlpha = 0.12 + Math.random() * 0.34;
    x.lineWidth = 0.8 + Math.random() * 1.1;
    const px = Math.random() * S, py = Math.random() * S;
    const len = 1.5 + Math.random() * 3.6, a = -Math.PI / 2 + (Math.random() - 0.5) * 1.2;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
    x.stroke();
  }
  // ④ 极细亮草尖（绒面高光，模拟逆光下的短草尖，让近景有细密绒感）
  for (let i = 0; i < 16000; i++) {
    x.strokeStyle = Math.random() < 0.5 ? '#9ccb6a' : '#b6dd84';
    x.globalAlpha = 0.10 + Math.random() * 0.22;
    x.lineWidth = 0.7;
    const px = Math.random() * S, py = Math.random() * S;
    const len = 1 + Math.random() * 2.2, a = -Math.PI / 2 + (Math.random() - 0.5) * 1.0;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
    x.stroke();
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16; // 提高各向异性，近景短草与远景条纹都更清晰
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

/* ---------------- 荷叶纹理（#92 真实荷叶：翠绿径向渐变 + 蜡质高光 + 放射叶脉） ---------------- */
function makeLotusLeafTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  // 基底：中心浅黄绿 → 边缘深翠绿（盾状叶，叶柄处略浅）
  const g = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, '#82b45c'); g.addColorStop(0.55, '#5d9a45');
  g.addColorStop(0.9, '#487f36'); g.addColorStop(1, '#3a6b2c');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  // 蜡质高光：左上柔和亮斑（荷叶蜡质反光）
  const hl = x.createRadialGradient(94, 86, 4, 94, 86, 96);
  hl.addColorStop(0, 'rgba(236,255,222,0.30)'); hl.addColorStop(1, 'rgba(236,255,222,0)');
  x.fillStyle = hl; x.fillRect(0, 0, 256, 256);
  // 放射状主叶脉（22 条）+ 侧脉
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    x.strokeStyle = 'rgba(222,242,192,0.42)'; x.lineWidth = 1.8;
    x.beginPath(); x.moveTo(128, 128);
    x.lineTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124); x.stroke();
    for (let r = 40; r < 118; r += 24) {
      const px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r;
      x.strokeStyle = 'rgba(212,236,182,0.22)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(px, py);
      x.lineTo(px + Math.cos(a + 0.5) * 13, py + Math.sin(a + 0.5) * 13);
      x.moveTo(px, py);
      x.lineTo(px + Math.cos(a - 0.5) * 13, py + Math.sin(a - 0.5) * 13);
      x.stroke();
    }
  }
  // 中心叶柄点 + 边缘深绿细边
  x.fillStyle = 'rgba(58,98,38,0.6)';
  x.beginPath(); x.arc(128, 128, 5, 0, 6.283); x.fill();
  x.strokeStyle = 'rgba(38,68,26,0.5)'; x.lineWidth = 3;
  x.beginPath(); x.arc(128, 128, 125, 0, 6.283); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}
const LOTUS_LEAF_TEX = makeLotusLeafTexture();

/* ---------------- 草叶簇几何（#90 短密草坪：8 片细短叶，顶点色） ---------------- */
function paintVertexColor(geo, color) {
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
function makeTuftGeometry() {
  const pos = [], col = [], idx = [];
  // 短草顶点色：草根略暗、草尖亮（整体偏翠绿，避免深顶点色 × 实例色后发黑）
  // #90 二轮精修：高尔夫果岭式极短密绒面——叶更细更短、每簇 12 片，顶点色压暗以与地面绒面融合
  const base = new THREE.Color(0.46, 0.58, 0.32), mid = new THREE.Color(0.62, 0.74, 0.46), tip = new THREE.Color(0.80, 0.90, 0.64);
  const blades = 12; // 每簇 12 片细叶，短而密，近看呈绒面
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const w = 0.010 + Math.random() * 0.008;   // 细叶宽 1.0–1.8cm
    const h = 0.032 + Math.random() * 0.032;   // 叶高 3.2–6.4cm（高尔夫果岭短草）
    const bend = (Math.random() - 0.5) * 0.02; // 短草较直，仅叶尖微弯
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
  // 先收集全部簇（全局均匀 + 簇生斑块），再按空间网格分块建 InstancedMesh（见下方分块构建），
  // 斑块草与全局草共用同一套 updateGrass 倒伏交互。
  const items = [];
  const addTuft = (x, z) => {
    if (canPlace && !canPlace(x, z)) return false;
    const rotY = Math.random() * Math.PI * 2;
    // #90 二轮：几何仅 3.2–6.4cm，缩放收敛到 0.70–1.02，最终叶高约 2–7cm（果岭绒面）
    const s = 0.70 + Math.random() * 0.32;
    items.push({
      x, z, rotY,
      sx: s * (0.9 + Math.random() * 0.22),
      sy: s * (0.90 + Math.random() * 0.20),
      sz: s * (0.9 + Math.random() * 0.22),
      hue: 0.26 + Math.random() * 0.07,   // 翠绿（色相 0.26–0.33）
      sat: 0.52 + Math.random() * 0.14,
      lit: 0.30 + Math.random() * 0.10    // 略压暗，与地面割草纹理融合，避免一根根亮苗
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
  // —— 空间分块（#77 流畅度）：按 CELL 米网格把草簇拆成多个 InstancedMesh（chunk）。
  // 每块独立包围球 + 视锥剔除（视野外不渲染）；updateGrass 只遍历玩家附近 3×3 块与仍在回弹的块，
  // 且仅上传发生变化块的 instanceMatrix，避免旧版“每帧全量遍历 3.5 万簇 + 全量上传约 2MB + 全量渲染”
  // 造成的缺帧/卡顿/眩晕。对外仍返回带 updateGrass 的 Object3D（Group），scene.add / .visible 兼容。
  const CELL = 20;
  const group = new THREE.Group();
  group.name = 'grassField';
  // 共享草叶几何：把包围球设为单个 cell 的局部球（chunk mesh 定位到 cell 中心、实例用局部坐标），
  // Three r160 的视锥剔除用 geometry.boundingSphere，故按 cell 尺寸保守设置，保证不被错误剔除。
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.05, 0), CELL * 0.78);
  const bucketMap = new Map();
  for (const it of items) {
    const cx = Math.floor(it.x / CELL), cz = Math.floor(it.z / CELL);
    const key = cx + ',' + cz;
    let b = bucketMap.get(key);
    if (!b) { b = { cx, cz, list: [] }; bucketMap.set(key, b); }
    b.list.push(it);
  }
  const chunks = [];
  const chunkByKey = new Map();
  for (const b of bucketMap.values()) {
    const n = b.list.length;
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.position.set(b.cx * CELL, 0, b.cz * CELL);
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    const tufts = [];
    for (let i = 0; i < n; i++) {
      const it = b.list[i];
      const lx = it.x - b.cx * CELL, lz = it.z - b.cz * CELL;
      dummy.position.set(lx, y, lz);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      c.setHSL(it.hue, it.sat, it.lit);
      mesh.setColorAt(i, c);
      tufts.push({ x: it.x, z: it.z, lx, lz, rotY: it.rotY, sx: it.sx, sy: it.sy, sz: it.sz, bend: 0 });
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    const ch = { mesh, tufts, cx: b.cx, cz: b.cz, active: false, maxBend: 0 };
    chunks.push(ch);
    chunkByKey.set(b.cx + ',' + b.cz, ch);
  }
  group.patchCenters = centers; // 实际生效的斑块中心（供验收/调试定位）
  group.userData.chunks = chunks;
  group.userData.cell = CELL;
  group.userData.tuftCount = items.length;

  // —— 玩家穿越交互：附近草簇倒伏/拨开，离开后阻尼回弹（分块局部更新）——
  const R = 4.6;                 // 影响半径（米）：第三人称远景下扩大响应范围，保证玩家周围一圈草被拨开
  const MAX_ANGLE = 0.85;        // #90 短草最大倒伏角（弧度，约 49°）：短草压弯更克制，仍保留穿越拨开感
  const axis = new THREE.Vector3();
  const qBase = new THREE.Quaternion();
  const qBend = new THREE.Quaternion();
  const qFinal = new THREE.Quaternion();
  const eul = new THREE.Euler();
  let lastX = 0, lastZ = 0, hasLast = false, velX = 0, velZ = 0;

  // 更新单个 chunk；返回是否有矩阵变化
  function updateChunk(ch, px, pz, dt, dirX, dirZ, moveK) {
    const { mesh, tufts } = ch;
    let dirty = false, maxBend = 0;
    for (let i = 0; i < tufts.length; i++) {
      const t = tufts[i];
      const dx = t.x - px, dz = t.z - pz;
      const dist = Math.hypot(dx, dz);
      let target = 0;
      if (dist < R) {
        const near = 1 - dist / R;
        // 行进方向倒伏 + 向两侧/前方拨开；静止站在草中时身体半径内轻微压弯
        const staticK = dist < 0.75 ? 0.32 : 0;
        target = Math.max(near * moveK * 0.95, staticK);
      }
      const prev = t.bend;
      t.bend += (target - t.bend) * (1 - Math.exp(-14 * dt));
      if (t.bend < 0.002 && target === 0) t.bend = 0;
      if (t.bend > maxBend) maxBend = t.bend;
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
          dummy.position.set(t.lx, y, t.lz);
          dummy.quaternion.copy(qFinal);
          dummy.scale.set(t.sx, t.sy, t.sz);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        } else {
          // 回弹到基础矩阵
          dummy.position.set(t.lx, y, t.lz);
          dummy.rotation.set(0, t.rotY, 0);
          dummy.scale.set(t.sx, t.sy, t.sz);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
      }
    }
    ch.maxBend = maxBend;
    ch.active = maxBend > 0.002;
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
    return dirty;
  }

  group.updateGrass = function (px, pz, dt) {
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

    // 玩家所在 cell 及周围 3×3（R=4.6 < CELL=20，3×3 足以覆盖玩家在 cell 边缘时伸入相邻块的草）
    const pcx = Math.floor(px / CELL), pcz = Math.floor(pz / CELL);
    const set = new Set();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const ch = chunkByKey.get((pcx + dx) + ',' + (pcz + dz));
        if (ch) set.add(ch);
      }
    }
    // 仍在回弹的块也要继续更新，直到草完全恢复直立
    for (const ch of chunks) if (ch.active) set.add(ch);
    for (const ch of set) updateChunk(ch, px, pz, dt, dirX, dirZ, moveK);
  };
  return group;
}

/* ---------------- 荷塘构件几何 ---------------- */
// 荷叶：带楔形缺口的盾状圆片，叶缘波浪、叶面微起伏（浮于水面）
function makeLotusLeafGeometry() {
  const g = new THREE.CircleGeometry(0.5, 40, 0.35, Math.PI * 2 - 0.7);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i);
    const r = Math.hypot(px, py);
    const a = Math.atan2(py, px);
    const edge = THREE.MathUtils.smoothstep(r, 0.26, 0.5); // 越靠叶缘起伏越大
    const rr = r + Math.sin(a * 9 + 0.6) * 0.022 * edge;   // 叶缘径向波浪
    pos.setX(i, Math.cos(a) * rr);
    pos.setY(i, Math.sin(a) * rr);
    pos.setZ(i, Math.sin(a * 7) * 0.03 * edge + Math.sin(r * 15) * 0.012 * edge); // 叶面起伏
  }
  g.computeVertexNormals();
  g.rotateX(-Math.PI / 2);
  return g;
}

// 单片花瓣：基部原点、沿 +Y 生长的长卵形勺状瓣，顶点色 根白→中粉→尖深粉
function makePetalBlade(length, width, cup) {
  const NV = 9, NU = 6; // #92 二轮：加密网格，花瓣曲面更圆润（旧版 7×4 偏硬、呈星形）
  const pos = [], col = [], idx = [];
  const cBase = new THREE.Color(0xfdf2f7), cMid = new THREE.Color(0xf3a6c2), cTip = new THREE.Color(0xe25f8c);
  const tmp = new THREE.Color();
  for (let iv = 0; iv <= NV; iv++) {
    const v = iv / NV;
    // 饱满钝尖：中前段宽、近尖才快速收拢，避免柳叶状锐尖
    const halfW = width * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(v, 1), 0.92)), 0.5);
    for (let iu = 0; iu <= NU; iu++) {
      const u = (iu / NU) * 2 - 1;
      const x = u * halfW;
      const y = v * length;
      const z = cup * v * v * length - Math.abs(u) * cup * 0.55 * halfW; // 尖端外弯 + 两侧内卷成勺
      pos.push(x, y, z);
      if (v < 0.5) tmp.copy(cBase).lerp(cMid, v / 0.5);
      else tmp.copy(cMid).lerp(cTip, (v - 0.5) / 0.5);
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  const row = NU + 1;
  for (let iv = 0; iv < NV; iv++) {
    for (let iu = 0; iu < NU; iu++) {
      const a = iv * row + iu, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 荷花：三层花瓣（外展/中斜/内抱）+ 中心黄色雄蕊环，合并为一个几何、顶点色
function makeLotusPetalGeometry() {
  const geos = [];
  const layers = [
    { n: 11, len: 0.30, wid: 0.128, tilt: 1.02, y: 0.33, cup: 0.62 },
    { n: 9,  len: 0.245, wid: 0.108, tilt: 0.62, y: 0.40, cup: 0.56 },
    { n: 7,  len: 0.185, wid: 0.088, tilt: 0.26, y: 0.46, cup: 0.48 }
  ];
  layers.forEach((L) => {
    for (let i = 0; i < L.n; i++) {
      const a = (i / L.n) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      const p = makePetalBlade(L.len * (0.92 + Math.random() * 0.16), L.wid, L.cup);
      // 顺序关键：先绕花瓣基部倾斜，再抬到花托高度，最后绕竖直轴分布方位；
      // 若先 translate 再 rotateX，会绕水面原点旋转，导致花瓣基部外飘、与莲蓬错位
      p.rotateX(L.tilt);
      p.translate(0, L.y, 0);
      p.rotateY(a);
      geos.push(p);
    }
  });
  // 雄蕊环：14 根黄色花丝 + 顶端花药，围绕花心
  const stamenC = new THREE.Color(0xf2c94c), antherC = new THREE.Color(0xe0a52e);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 0.052 + Math.random() * 0.012;
    const sx = Math.cos(a) * r, sz = Math.sin(a) * r;
    const fil = new THREE.CylinderGeometry(0.004, 0.005, 0.07, 5);
    fil.translate(sx, 0.50, sz);
    paintVertexColor(fil, stamenC);
    geos.push(fil);
    const an = new THREE.SphereGeometry(0.012, 6, 5);
    an.translate(sx, 0.535, sz);
    paintVertexColor(an, antherC);
    geos.push(an);
  }
  // 花瓣（makePetalBlade）无 uv，而花丝/花药（Cylinder/Sphere）带 uv；
  // mergeGeometries 要求所有几何属性集合一致，统一删除 uv（本几何用顶点色，不需要 uv）
  geos.forEach((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); });
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return m;
}

// 花苞：纺锤形（下部绿萼、上部粉瓣）+ 5 片包裹基部的绿色萼片，顶点色
function makeBudGeometry() {
  const geos = [];
  const g = new THREE.SphereGeometry(0.085, 14, 12);
  g.scale(0.78, 1.75, 0.78);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const green = new THREE.Color(0x5d8a3c), pink = new THREE.Color(0xf08ab0), tip = new THREE.Color(0xe25f8c);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const v = THREE.MathUtils.clamp((y + 0.15) / 0.30, 0, 1);
    if (v < 0.45) tmp.copy(green).lerp(pink, v / 0.45);
    else tmp.copy(pink).lerp(tip, (v - 0.45) / 0.55);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.translate(0, 0.5, 0);
  geos.push(g);
  // 5 片绿色萼片：扁锥从花苞基部向上包裹、顶端微外张
  const sepalC = new THREE.Color(0x557f33);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const s = new THREE.ConeGeometry(0.024, 0.17, 5);
    s.scale(1, 1, 0.35);
    s.translate(0, 0.085, 0);
    s.rotateX(0.32);
    s.rotateY(a);
    s.translate(Math.sin(a) * 0.045, 0.33, Math.cos(a) * 0.045);
    paintVertexColor(s, sepalC);
    geos.push(s);
  }
  geos.forEach((x) => { if (x.attributes.uv) x.deleteAttribute('uv'); });
  const m = mergeGeometries(geos, false);
  geos.forEach((x) => x.dispose());
  return m;
}

// 莲蓬顶面纹理：浅绿底 + 放射状莲子孔（中心 1 + 两圈 6/12）
function makePodTopTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, '#c4da80'); g.addColorStop(0.7, '#9cc05e'); g.addColorStop(1, '#7ca446');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const holes = [[64, 64, 6]];
  for (let ring = 1; ring <= 2; ring++) {
    const n = ring === 1 ? 6 : 12, rr = ring === 1 ? 22 : 42;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.3;
      holes.push([64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr, ring === 1 ? 5 : 4.4]);
    }
  }
  holes.forEach(([hx, hy, hr]) => {
    x.fillStyle = '#e8d98a'; x.beginPath(); x.arc(hx, hy, hr + 1.4, 0, 6.283); x.fill();
    x.fillStyle = '#5e7d33'; x.beginPath(); x.arc(hx, hy, hr, 0, 6.283); x.fill();
    x.fillStyle = 'rgba(40,60,20,0.55)'; x.beginPath(); x.arc(hx - 1, hy - 1, hr * 0.45, 0, 6.283); x.fill();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}
const POD_TOP_TEX = makePodTopTexture();
// 芦苇丛（#110 写实重做）：多根细茎 + 剑形长叶 + 香蒲绒棒/芦苇穗，顶点色。
// 旧版仅“光茎 + 棕色圆柱”，近看像火柴棍插香肠；新版按真实香蒲/芦苇形态补齐叶片、
// 圆润绒质蒲棒（深巧克力棕 + 顶端细茎尖）与枯金黄芦苇穗，混合生长更自然。
function makeReedGeometry() {
  const geos = [];
  const stemA = new THREE.Color(0x7c8f42), stemB = new THREE.Color(0x8fa24e);
  const leafA = new THREE.Color(0x5d7c31), leafB = new THREE.Color(0x71913c);
  const spikeA = new THREE.Color(0x6a4322), spikeB = new THREE.Color(0x7d522b); // 香蒲绒棒
  const plumeA = new THREE.Color(0xbda672), plumeB = new THREE.Color(0xa38a58); // 芦苇穗（成熟枯金黄，略压暗避免纸感）
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(),
        V = new THREE.Vector3(), AX = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  const add = (geo, color, mat4) => {
    paintVertexColor(geo, color);
    if (mat4) geo.applyMatrix4(mat4);
    geos.push(geo);
  };
  // 茎 + 顶穗（约 55% 香蒲棒 / 45% 芦苇穗）
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const rr = Math.random() * 0.16;
    const ox = Math.cos(a) * rr, oz = Math.sin(a) * rr;
    const h = 1.02 + Math.random() * 0.62;
    const td = Math.random() * Math.PI * 2;                 // 倾斜方向
    const tilt = (Math.random() - 0.5) * 0.20;
    AX.set(-Math.sin(td), 0, Math.cos(td));
    Q.setFromAxisAngle(AX, tilt);
    M.compose(V.set(ox, 0, oz), Q, ONE);
    const stem = new THREE.CylinderGeometry(0.010, 0.020, h, 5, 1);
    stem.translate(0, h / 2, 0);
    add(stem, i % 2 ? stemA : stemB, M);
    if (Math.random() < 0.78) {
      // 香蒲（蒲棒）：细长圆润绒质胶囊 + 顶端细茎尖
      const sh = 0.19 + Math.random() * 0.07;
      const sr = 0.040 + Math.random() * 0.012;
      const spike = new THREE.CapsuleGeometry(sr, sh, 4, 8);
      spike.translate(0, h + sh / 2 + sr * 0.5, 0);
      add(spike, Math.random() < 0.5 ? spikeA : spikeB, M);
      const tip = new THREE.CylinderGeometry(0.005, 0.008, 0.10, 4);
      tip.translate(0, h + sh + sr + 0.05, 0);
      add(tip, stemA, M);
    } else {
      // 芦苇穗（#110c 羽状圆锥花序）：弃用实心锥面（近看像纸折箭头/冰淇淋筒），
      // 改为细穗轴 + 24 枚放射状细枝，枝长下长上短，形成蓬松、不规则的羽状穗轮廓。
      const L = 0.34 + Math.random() * 0.14;
      const baseY = h - 0.02;
      const rachis = new THREE.CylinderGeometry(0.005, 0.008, L, 4, 1);
      rachis.translate(0, baseY + L / 2, 0);
      add(rachis, plumeB, M);
      const K = 24;
      for (let k = 0; k < K; k++) {
        const tt = k / (K - 1);
        const yy = baseY + tt * L;
        const ang = k * 2.399963 + (Math.random() - 0.5) * 0.5;
        const bl = (0.135 * (1 - tt * 0.7)) * (0.75 + Math.random() * 0.5);
        const br = new THREE.ConeGeometry(0.006 + Math.random() * 0.004, bl, 4, 1);
        br.translate(0, bl / 2, 0);
        const el = 0.72 + Math.random() * 0.5;
        AX.set(-Math.sin(ang), 0, Math.cos(ang));
        Q.setFromAxisAngle(AX, el);
        br.applyQuaternion(Q);
        br.translate(Math.cos(ang) * 0.008, yy, Math.sin(ang) * 0.008);
        add(br, Math.random() < 0.5 ? plumeA : plumeB, M);
      }
      const plumeTip = new THREE.ConeGeometry(0.008, 0.07, 4, 1);
      plumeTip.translate(0, baseY + L + 0.035, 0);
      add(plumeTip, plumeA, M);
    }
  }
  // 剑形长叶（香蒲叶）：基部抽出、向外弯垂；压扁的四棱锥模拟扁平叶片
  const leaves = 10;
  for (let b = 0; b < leaves; b++) {
    const ang = (b / leaves) * Math.PI * 2 + (Math.random() - 0.5) * 0.7;
    const len = 0.78 + Math.random() * 0.62;
    const w = 0.045 + Math.random() * 0.022;
    const blade = new THREE.ConeGeometry(w, len, 4, 1);
    blade.scale(1, 1, 0.16);
    blade.translate(0, len / 2, 0);
    const tilt = 0.22 + Math.random() * 0.52;
    AX.set(-Math.sin(ang), 0, Math.cos(ang));
    Q.setFromAxisAngle(AX, tilt);
    M.compose(V.set((Math.random() - 0.5) * 0.12, 0, (Math.random() - 0.5) * 0.12), Q, ONE);
    add(blade, Math.random() < 0.5 ? leafA : leafB, M);
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}
// 莲藕：四段横放藕节 + 节环，浅黄褐
function makeLotusRootGeometry() {
  const geos = [];
  const c1 = new THREE.Color(0xb39a68), c2 = new THREE.Color(0x9c8254), nodeC = new THREE.Color(0x7d653c);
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

  /* —— 荷叶（浮水，水面中内区；#92 蜡质绿叶 + 波浪边 + 清晰叶脉） —— */
  const leafGeo = makeLotusLeafGeometry();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, side: THREE.DoubleSide, map: LOTUS_LEAF_TEX });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, waterBodies.length * leaf);
  fillInstances(leafMesh, waterBodies.length * leaf, () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.18, wb.r * 0.92);
    if (!valid(p.x, p.z, 0.2)) return null;
    // 实例色仅做轻微明暗差异（纹理本身已含翠绿渐变），避免相乘发灰
    return { x: p.x, y: 0.06, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.7 + Math.random() * 0.85, color: new THREE.Color().setHSL(0.29 + Math.random() * 0.04, 0.3, 0.86 + Math.random() * 0.12).getHex() };
  });
  leafMesh.receiveShadow = true;
  leafMesh.userData.kind = 'lotusLeaf'; // #92 验收标记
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

  /* —— 荷花（三层花瓣+雄蕊 / 碗状莲蓬+莲子孔顶面 / 花梗，共享矩阵）；另加纺锤花苞 —— */
  const flowerTotal = waterBodies.length * lotus;
  const petalGeo = makeLotusPetalGeometry();
  const petalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide });
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, flowerTotal);
  // 莲蓬主体：上宽下窄的碗状绿托
  const podGeo = new THREE.CylinderGeometry(0.085, 0.05, 0.1, 14);
  podGeo.translate(0, 0.5, 0);
  const podMat = new THREE.MeshStandardMaterial({ color: 0x8fae4e, roughness: 0.68 });
  const podMesh = new THREE.InstancedMesh(podGeo, podMat, flowerTotal);
  // 莲蓬顶面：带放射状莲子孔的圆盘
  const podTopGeo = new THREE.CircleGeometry(0.085, 20);
  podTopGeo.rotateX(-Math.PI / 2);
  podTopGeo.translate(0, 0.553, 0);
  const podTopMat = new THREE.MeshStandardMaterial({ map: POD_TOP_TEX, roughness: 0.62, side: THREE.DoubleSide });
  const podTopMesh = new THREE.InstancedMesh(podTopGeo, podTopMat, flowerTotal);
  // 花梗
  const stemGeo = new THREE.CylinderGeometry(0.018, 0.026, 0.52, 6);
  stemGeo.translate(0, 0.26, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4a7a3a, roughness: 0.8 });
  const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, flowerTotal);
  const flowerPlace = () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.5, wb.r * 0.9);
    if (!valid(p.x, p.z, 0.3)) return null;
    // 顶点色已含根白→尖粉渐变；实例色仅做极轻微的粉白差异
    return { x: p.x, y: 0.02, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.85 + Math.random() * 0.5, color: new THREE.Color().setHSL(0.95 + Math.random() * 0.03, 0.22, 0.93 + Math.random() * 0.06).getHex() };
  };
  fillInstances(petalMesh, flowerTotal, flowerPlace);
  // 莲蓬主体/莲蓬顶面/花梗复用同一批矩阵：直接复制 petalMesh 的矩阵与数量
  [podMesh, podTopMesh, stemMesh].forEach((m) => {
    m.count = petalMesh.count;
    m.instanceMatrix.array.set(petalMesh.instanceMatrix.array);
    m.instanceMatrix.needsUpdate = true;
  });
  petalMesh.receiveShadow = true;
  petalMesh.userData.kind = 'lotusFlower'; // #92 验收标记
  podTopMesh.userData.kind = 'lotusPod';
  group.add(stemMesh, podMesh, podTopMesh, petalMesh);

  /* —— 花苞（纺锤形，独立散布，配细梗） —— */
  const budTotal = Math.floor(flowerTotal * 0.55);
  const budGeo = makeBudGeometry();
  const budMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  const budMesh = new THREE.InstancedMesh(budGeo, budMat, budTotal);
  const budStemGeo = new THREE.CylinderGeometry(0.014, 0.02, 0.44, 6);
  budStemGeo.translate(0, 0.22, 0);
  const budStemMesh = new THREE.InstancedMesh(budStemGeo, stemMat, budTotal);
  fillInstances(budMesh, budTotal, () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.42, wb.r * 0.88);
    if (!valid(p.x, p.z, 0.3)) return null;
    return { x: p.x, y: 0.02, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.8 + Math.random() * 0.45 };
  });
  budStemMesh.count = budMesh.count;
  budStemMesh.instanceMatrix.array.set(budMesh.instanceMatrix.array);
  budStemMesh.instanceMatrix.needsUpdate = true;
  budMesh.userData.kind = 'lotusBud'; // #92 验收标记
  group.add(budStemMesh, budMesh);

  /* —— 芦苇（岸线浅水；#110 写实穗/叶 + GPU 风动，根部固定、穗尖轻摆）。
     #124 应需求默认关闭：池塘边 1.5–2.2m 的高芦苇/香蒲在整洁石驳岸与荷花间显突兀、格格不入，
     garden/tour 均传 reed:0；几何与风动代码保留，需要时传正数即可恢复。 —— */
  if (reed > 0) {
  const reedGeo = makeReedGeometry();
  const reedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  reedMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWindAmp = { value: 0.10 };
    shader.vertexShader = 'uniform float uTime; uniform float uWindAmp;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec3 rPos = (modelMatrix * instanceMatrix[3]).xyz;
       #else
         vec3 rPos = vec3(0.0);
       #endif
       float rh = clamp(position.y / 1.75, 0.0, 1.0);
       float rph = rPos.x * 0.31 + rPos.z * 0.23;
       float rsway = sin(uTime * 1.5 + rph) * 0.62 + sin(uTime * 2.6 + rph * 1.6) * 0.38;
       transformed.x += rsway * uWindAmp * rh * rh;
       transformed.z += cos(uTime * 1.2 + rph * 0.8) * uWindAmp * 0.72 * rh * rh;`
    );
    reedMat.userData.shader = shader;
  };
  reedMat.customProgramCacheKey = () => 'reedWind_v1';
  const reedMesh = new THREE.InstancedMesh(reedGeo, reedMat, waterBodies.length * reed);
  fillInstances(reedMesh, waterBodies.length * reed, () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.9, wb.r * 1.08);
    if (!valid(p.x, p.z, 0.6)) return null;
    return { x: p.x, y: 0.02, z: p.z, ry: Math.random() * Math.PI * 2, s: 0.75 + Math.random() * 0.5 };
  });
  reedMesh.receiveShadow = true;
  // 自更新风动时间：该实例网格每帧渲染时刷新 uTime，garden/tour 两页无需额外接线
  reedMesh.onBeforeRender = () => {
    const sh = reedMat.userData.shader;
    if (sh) sh.uniforms.uTime.value = performance.now() * 0.001;
  };
  group.add(reedMesh);
  }

  /* —— 莲藕（浅滩半埋，横放藕节） —— */
  const rootGeo = makeLotusRootGeometry();
  const rootMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const rootMesh = new THREE.InstancedMesh(rootGeo, rootMat, waterBodies.length * root);
  fillInstances(rootMesh, waterBodies.length * root, () => {
    const wb = waterBodies[(Math.random() * waterBodies.length) | 0];
    const p = point(wb, wb.r * 0.84, wb.r * 0.94);
    if (!valid(p.x, p.z, 0.5)) return null;
    return { x: p.x, y: -0.055, z: p.z, ry: Math.random() * Math.PI * 2,
      rx: (Math.random() - 0.5) * 0.18, rz: (Math.random() - 0.5) * 0.28, s: 0.8 + Math.random() * 0.5 };
  });
  rootMesh.receiveShadow = true;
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

/* ============================================================================
 * #80 水陆分界线：石砌水线环 + 岸坡滩地环 + 沿水线随机石块；登记 shoreZones
 * 供草簇/植被避让（inShore），让“水面—驳岸—陆地”三层边界清晰、真实。
 * 注意：岸线只做视觉与植被避让，不加入 NPC blocked，避免阻断巡逻路线。
 * ========================================================================== */
export const shoreZones = [];
export function inShore(x, z) {
  for (const s of shoreZones) {
    const dx = (x - s.x) / s.rx, dz = (z - s.z) / s.rz;
    if (dx * dx + dz * dz < 1.24 * 1.24) return true; // 岸坡外环 r*1.18 + 余量
  }
  return false;
}
export function createShoreline(x, z, r, sx = 1, sz = 1, opts = {}) {
  const g = new THREE.Group();
  g.userData.isShoreline = true;
  const stoneColor = opts.stone || 0x9c968a;
  const bankColor = opts.bank || 0x857d5e;
  // ① 岸坡滩地环（土色 r*1.00~r*1.18），缓坡过渡到草地
  const bank = new THREE.Mesh(
    new THREE.RingGeometry(r * 1.0, r * 1.18, 64, 1),
    new THREE.MeshStandardMaterial({ color: bankColor, roughness: 0.98, side: THREE.DoubleSide })
  );
  bank.rotation.x = -Math.PI / 2;
  bank.position.set(x, 0.026, z);
  bank.scale.set(sx, sz, 1);
  bank.receiveShadow = true;
  g.add(bank);
  // ② 石砌水线环（灰石 r*0.92~r*1.03），压在水陆交界，形成清晰硬边
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.92, r * 1.03, 64, 1),
    new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.92, side: THREE.DoubleSide })
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(x, 0.052, z);
  rim.scale.set(sx, sz, 1);
  rim.receiveShadow = true;
  g.add(rim);
  // ③ 沿水线随机散布的半埋石块（低模十二面体，非均匀缩放）；大小分级（约 1/3 大石、2/3 中小），
  //    半径分布拉开到滩地外缘，形成石砌水线→岸坡草地的自然退台过渡。
  const n = opts.stones || 24;
  const rockGeo = new THREE.DodecahedronGeometry(0.42, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.95, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
        v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const rr = r * (0.95 + Math.random() * 0.31);
    const px = x + Math.cos(a) * rr * sx;
    const pz = z + Math.sin(a) * rr * sz;
    e.set(Math.random() * 0.6, Math.random() * Math.PI * 2, Math.random() * 0.6);
    q.setFromEuler(e);
    const s = Math.random() < 0.34 ? 0.9 + Math.random() * 0.4 : 0.45 + Math.random() * 0.4;
    sc.set(s * (0.8 + Math.random() * 0.5), s * (0.55 + Math.random() * 0.4), s * (0.8 + Math.random() * 0.5));
    v.set(px, 0.05 + Math.random() * 0.08, pz);
    m4.compose(v, q, sc);
    rocks.setMatrixAt(i, m4);
  }
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  g.add(rocks);
  shoreZones.push({ x, z, rx: r * sx, rz: r * sz });
  return g;
}

/* ============================================================================
 * #79 建筑之间明显分界线：院落石板铺装 + 景点间石板甬道（纯视觉，不进碰撞）
 *  - 院落：每个景点周围按网格铺石板，仅在 isBlocked 为 false 处放置，天然避开殿身/水面/树石
 *  - 甬道：每个点连最近的 connectK 个邻居（去重无向边），沿连线每 gap 铺横向双列石板，遇障断开
 *  - 全部石板合并为一个 InstancedMesh（扁平 Box），单次绘制；石板微随机旋转/尺寸，避免机械感
 *  - pavingYards 登记院落圆，供草簇避让（inPaving），防止草从石板下穿出
 * points: [{x,z,r?}]；opts: {yardR,pathW,gap,color,isBlocked,connectK,y}
 * ========================================================================== */
export const pavingYards = [];
export function inPaving(x, z) {
  for (const y of pavingYards) {
    const dx = x - y.x, dz = z - y.z;
    if (dx * dx + dz * dz < (y.r + 0.4) * (y.r + 0.4)) return true;
  }
  return false;
}
export function createPavingNetwork(points, opts = {}) {
  const y = opts.y ?? 0.024;
  const color = opts.color ?? 0xb3ab99;
  const yardR = opts.yardR ?? 6.5;
  const pathW = opts.pathW ?? 2.6;
  const gap = opts.gap ?? 1.15;
  const connectK = opts.connectK ?? 2;
  const isBlocked = opts.isBlocked || (() => false);
  const slabs = [];
  const ok = (x, z) => !isBlocked(x, z);
  // ① 院落铺装：景点周围网格（间距 1.35m），圆内、非障碍处放石板
  const grid = 1.35;
  for (const pt of points) {
    const R = pt.r || yardR;
    pavingYards.push({ x: pt.x, z: pt.z, r: R });
    for (let gx = -R; gx <= R; gx += grid) {
      for (let gz = -R; gz <= R; gz += grid) {
        const x = pt.x + gx, z = pt.z + gz;
        if (gx * gx + gz * gz > R * R) continue;
        if (!ok(x, z)) continue;
        slabs.push({ x, z, ry: (Math.random() - 0.5) * 0.12, sx: 1.16 + Math.random() * 0.14, sz: 1.16 + Math.random() * 0.14 });
      }
    }
  }
  // ② 甬道：每个点连最近的 connectK 个邻居（去重无向边），沿连线铺横向双列石板
  const edges = new Set();
  const ekey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (let i = 0; i < points.length; i++) {
    const near = points.map((p, j) => ({ j, d: Math.hypot(p.x - points[i].x, p.z - points[i].z) }))
      .filter((o) => o.j !== i).sort((a, b) => a.d - b.d).slice(0, connectK);
    for (const o of near) edges.add(ekey(i, o.j));
  }
  for (const ek of edges) {
    const [i, j] = ek.split('_').map(Number);
    const a = points[i], b = points[j];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
    const steps = Math.floor(len / gap);
    for (let s = 1; s < steps; s++) {
      const cx = a.x + ux * (s * gap), cz = a.z + uz * (s * gap);
      for (const side of [-1, 1]) {
        const x = cx + px * side * pathW * 0.25, z = cz + pz * side * pathW * 0.25;
        if (!ok(x, z)) continue;
        slabs.push({ x, z, ry: Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.08, sx: 1.04, sz: gap * 0.92 });
      }
    }
  }
  // ③ 合并为一个 InstancedMesh（石板顶约 y=0.054，略高于草地/分区色，低于水面 0.04 附近的岸线石环）
  const geo = new THREE.BoxGeometry(1, 0.06, 1);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.97 });
  const mesh = new THREE.InstancedMesh(geo, mat, slabs.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
        v = new THREE.Vector3(), sc = new THREE.Vector3();
  slabs.forEach((s, i) => {
    e.set(0, s.ry || 0, 0); q.setFromEuler(e);
    v.set(s.x, y, s.z); sc.set(s.sx, 1, s.sz);
    m4.compose(v, q, sc);
    mesh.setMatrixAt(i, m4);
  });
  mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  const group = new THREE.Group();
  group.add(mesh);
  group.userData.slabCount = slabs.length;
  return group;
}

/* ============================================================================
 * #87c 规划游览主路（按官网导览图黄线/车行线手工折线）：沿折线以固定步长铺
 * 连续薄盒路面（InstancedMesh，按颜色分组）；采样点遇 isBlocked（开阔水面等）
 * 即断开，避免路面穿湖/穿障碍。routes: [{ points:[[x,z]...], width, color }]
 * ========================================================================== */
export function createRouteRibbon(routes, opts = {}) {
  const step = opts.step ?? 1.2;
  const thickness = opts.thickness ?? 0.07;
  const y = opts.y ?? 0.055;
  const isBlocked = opts.isBlocked || (() => false);
  const byColor = new Map();
  let count = 0;
  for (const r of routes) {
    const w = r.width ?? 3.0;
    const col = r.color ?? 0xc9c0ac;
    const pts = r.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      const ry = Math.atan2(dx, dz);
      const n = Math.max(1, Math.floor(len / step));
      for (let s = 0; s < n; s++) {
        const t = (s + 0.5) / n;
        const x = ax + dx * t, z = az + dz * t;
        if (isBlocked(x, z)) continue;
        if (!byColor.has(col)) byColor.set(col, []);
        byColor.get(col).push({ x, z, ry, sx: w, sz: (len / n) * 1.18 });
        count++;
      }
    }
  }
  const group = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
        v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (const [col, arr] of byColor) {
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.96 });
    const mesh = new THREE.InstancedMesh(geo, mat, arr.length);
    arr.forEach((it, i) => {
      e.set(0, it.ry, 0); q.setFromEuler(e);
      v.set(it.x, y, it.z); sc.set(it.sx, thickness, it.sz);
      m4.compose(v, q, sc);
      mesh.setMatrixAt(i, m4);
    });
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  group.userData.slabCount = count;
  return group;
}

/* ============================================================================
 * #81 昼夜系统：一天内晨/午/昏/夜的天空、雾、半球光、太阳光（夜晚转月光）连续变化
 *  - 关键帧颜色 smoothstep 插值；太阳沿天穹弧运动，入夜后切换为对侧月亮
 *  - 兼容两种天空：makeSkyDome 的 topColor/horizonColor(Color) 与 garden 自定义
 *    skyDome 的 uTop/uMid/uLow(Vector3, sRGB 直写)
 *  - 自带可折叠时段面板（晨/午/昏/夜 + 自动循环），无需改 HTML
 *  返回控制器 { time, auto, night, setTime, setAuto, update }
 * ========================================================================== */
const DAY_KEYS = [
  { t: 0,    top: 0x0d1530, hor: 0x26325a, fog: 0x1c2748, hs: 0x4a5c92, hg: 0x26201a, hi: 0.62, sc: 0xaec4f0, si: 0.5 },
  { t: 5,    top: 0x16224a, hor: 0x4a4468, fog: 0x2c3050, hs: 0x46588a, hg: 0x221d18, hi: 0.55, sc: 0xaec4f0, si: 0.42 },
  { t: 6.2,  top: 0x5a7ab8, hor: 0xf0a06a, fog: 0xd8a888, hs: 0xc8b0a0, hg: 0x4a3a2e, hi: 0.80, sc: 0xffb070, si: 0.90 },
  { t: 8,    top: 0x5a9bd8, hor: 0xd6e4ee, fog: 0xc8d4dc, hs: 0xd8e2ea, hg: 0x5a5140, hi: 1.10, sc: 0xfff1d6, si: 1.30 },
  { t: 12,   top: 0x4f93d6, hor: 0xd8e6f0, fog: 0xcdd8e0, hs: 0xd8e2ea, hg: 0x5a5140, hi: 1.20, sc: 0xfff6e0, si: 1.45 },
  { t: 16,   top: 0x5a9bd8, hor: 0xdce6ee, fog: 0xcdd8e0, hs: 0xd8e2ea, hg: 0x5a5140, hi: 1.10, sc: 0xfff1d6, si: 1.30 },
  { t: 17.8, top: 0x4a6aa8, hor: 0xf0a060, fog: 0xd8a078, hs: 0xd0b098, hg: 0x4a3a2e, hi: 0.85, sc: 0xffa860, si: 0.95 },
  { t: 19,   top: 0x2a3568, hor: 0xc06048, fog: 0x6a4a58, hs: 0x4a4a70, hg: 0x1e1818, hi: 0.50, sc: 0xd07050, si: 0.40 },
  { t: 20.5, top: 0x0d1530, hor: 0x26325a, fog: 0x1c2748, hs: 0x4a5c92, hg: 0x26201a, hi: 0.62, sc: 0xaec4f0, si: 0.5 },
  { t: 24,   top: 0x0d1530, hor: 0x26325a, fog: 0x1c2748, hs: 0x4a5c92, hg: 0x26201a, hi: 0.62, sc: 0xaec4f0, si: 0.5 }
];
export function createDayNight(opts) {
  const { scene, hemi, sun, fog, background, skyMeshes = [], dayLength = 120, start = 9.5 } = opts;
  if (sun && sun.target) scene.add(sun.target);
  const tmpTop = new THREE.Color(), tmpHor = new THREE.Color(), tmpMid = new THREE.Color();
  const tmpFog = new THREE.Color(), tmpHs = new THREE.Color(), tmpHg = new THREE.Color(), tmpSc = new THREE.Color();
  const vecFromColor = (c, v) => { const h = c.getHex(); v.set(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255); };
  function setSky(sky, top, hor) {
    const u = sky.material && sky.material.uniforms;
    if (!u) return;
    if (u.topColor && u.horizonColor) { u.topColor.value.copy(top); u.horizonColor.value.copy(hor); }
    if (u.uTop && u.uMid && u.uLow) {
      tmpMid.copy(top).lerp(hor, 0.5);
      vecFromColor(top, u.uTop.value); vecFromColor(tmpMid, u.uMid.value); vecFromColor(hor, u.uLow.value);
    }
  }
  function sample(time) {
    let a = DAY_KEYS[0], b = DAY_KEYS[DAY_KEYS.length - 1];
    for (let i = 0; i < DAY_KEYS.length - 1; i++) {
      if (time >= DAY_KEYS[i].t && time <= DAY_KEYS[i + 1].t) { a = DAY_KEYS[i]; b = DAY_KEYS[i + 1]; break; }
    }
    let u = (time - a.t) / Math.max(1e-4, b.t - a.t);
    u = u * u * (3 - 2 * u);
    const mix = (hexA, hexB, out) => out.set(hexA).lerp(new THREE.Color(hexB), u);
    mix(a.top, b.top, tmpTop); mix(a.hor, b.hor, tmpHor); mix(a.fog, b.fog, tmpFog);
    mix(a.hs, b.hs, tmpHs); mix(a.hg, b.hg, tmpHg); mix(a.sc, b.sc, tmpSc);
    return { hi: a.hi + (b.hi - a.hi) * u, si: a.si + (b.si - a.si) * u };
  }
  const ctrl = {
    time: start, auto: true, night: 0,
    setTime(t) { this.time = ((t % 24) + 24) % 24; this.apply(); },
    setAuto(on) { this.auto = !!on; if (ui.autoBtn) ui.autoBtn.textContent = this.auto ? '⏸ 暂停自动' : '▶ 自动循环'; },
    update(dt) { if (this.auto) this.time = (this.time + dt * 24 / dayLength) % 24; this.apply(); },
    apply() {
      const k = sample(this.time);
      const ang = ((this.time - 6) / 12) * Math.PI;
      const elev = Math.sin(ang);
      this.night = THREE.MathUtils.clamp((-elev + 0.12) / 0.5, 0, 1);
      const R = 130;
      if (sun) {
        if (elev > -0.08) { sun.position.set(Math.cos(ang) * R, Math.max(elev, 0.06) * R, 42); }
        else { sun.position.set(-Math.cos(ang) * R, Math.max(-elev, 0.06) * R, -28); }
        sun.intensity = k.si; sun.color.copy(tmpSc);
      }
      if (hemi) { hemi.color.copy(tmpHs); hemi.groundColor.copy(tmpHg); hemi.intensity = k.hi; }
      for (const sky of skyMeshes) setSky(sky, tmpTop, tmpHor);
      if (background) background.copy(tmpFog);
      if (fog) fog.color.copy(tmpFog);
      if (ui.timeEl) {
        const hh = Math.floor(this.time), mm = Math.floor((this.time - hh) * 60);
        ui.timeEl.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
        ui.icoEl.textContent = this.night > 0.6 ? '🌙' : (this.time < 7.5 || this.time > 17.5 ? '🌇' : '☀️');
      }
    }
  };
  // —— 可折叠时段面板（默认收起为小胶囊，避免遮挡游戏 HUD）——
  const btnStyle = 'padding:6px 0;border-radius:8px;border:1px solid rgba(201,163,92,.5);background:rgba(201,163,92,.16);color:#f0e6cf;cursor:pointer;font-size:13px;';
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;top:10px;right:10px;z-index:99999;font-family:"Microsoft YaHei",sans-serif;user-select:none;';
  const pill = document.createElement('div');
  pill.style.cssText = 'display:flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;background:rgba(20,24,32,.72);color:#f0e6cf;border:1px solid rgba(201,163,92,.6);cursor:pointer;font-size:13px;backdrop-filter:blur(6px);box-shadow:0 2px 10px rgba(0,0,0,.35);';
  pill.innerHTML = '<span id="dn-ico">☀️</span><span id="dn-time">09:30</span><span style="opacity:.72">昼夜</span>';
  const panel = document.createElement('div');
  panel.style.cssText = 'display:none;margin-top:8px;padding:10px;border-radius:12px;background:rgba(20,24,32,.85);border:1px solid rgba(201,163,92,.5);backdrop-filter:blur(6px);min-width:168px;';
  const row = document.createElement('div');
  row.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;';
  [['晨', 6.3], ['午', 12], ['昏', 18], ['夜', 22]].forEach(([label, t]) => {
    const b = document.createElement('button');
    b.textContent = label; b.style.cssText = btnStyle;
    b.onclick = (e) => { e.stopPropagation(); ctrl.setTime(t); ctrl.setAuto(false); };
    row.appendChild(b);
  });
  panel.appendChild(row);
  const autoBtn = document.createElement('button');
  autoBtn.textContent = '⏸ 暂停自动'; autoBtn.style.cssText = btnStyle + 'margin-top:6px;width:100%;';
  autoBtn.onclick = (e) => { e.stopPropagation(); ctrl.setAuto(!ctrl.auto); };
  panel.appendChild(autoBtn);
  pill.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; };
  wrap.appendChild(pill); wrap.appendChild(panel);
  document.body.appendChild(wrap);
  const ui = { timeEl: pill.querySelector('#dn-time'), icoEl: pill.querySelector('#dn-ico'), autoBtn };
  ctrl.apply();
  return ctrl;
}
