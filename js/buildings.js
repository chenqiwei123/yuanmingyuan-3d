import * as THREE from 'three';

/* ============================================================================
 * 程序化中式建筑构件库（考据级形制示意，非考古测绘）
 * 形制依据《圆明园四十景图咏》图咏、《西洋楼二十景》铜版画、样式雷图档
 * 与公开景区概述；只还原开间、台基、屋身、屋顶轮廓与院落关系，
 * 不刻画匾额、彩画、斗拱、内檐装修等细部。
 * ========================================================================== */

/* ---------- 共享材质（缓存复用，控制 draw call 与内存） ---------- */
export const M = {
  stone:  new THREE.MeshStandardMaterial({ color: 0xcfc8b6, roughness: 0.9 }),   // 汉白玉台基
  stoneDk:new THREE.MeshStandardMaterial({ color: 0xa99f8a, roughness: 0.95 }),  // 台明下层石
  wall:   new THREE.MeshStandardMaterial({ color: 0xeee7d6, roughness: 0.95 }),   // 白粉墙
  brick:  new THREE.MeshStandardMaterial({ color: 0x7d7263, roughness: 0.95 }),  // 青砖墙
  wood:   new THREE.MeshStandardMaterial({ color: 0x8a3327, roughness: 0.75 }),    // 朱红木柱
  woodDk: new THREE.MeshStandardMaterial({ color: 0x5a3a2c, roughness: 0.85 }),   // 深棕梁架门窗
  teal:   new THREE.MeshStandardMaterial({ color: 0x2f6b5e, roughness: 0.8 }),    // 青绿梁枋彩画
  gold:   new THREE.MeshStandardMaterial({ color: 0xc9a35c, roughness: 0.55, metalness: 0.25 }), // 琉璃剪边/脊饰
  door:   new THREE.MeshStandardMaterial({ color: 0x2c2019, roughness: 0.8 }),
  roofG:  new THREE.MeshStandardMaterial({ color: 0x495257, roughness: 0.75 }),  // 灰瓦
  roofGr: new THREE.MeshStandardMaterial({ color: 0x3f6b5d, roughness: 0.7 }),   // 绿琉璃
  roofY:  new THREE.MeshStandardMaterial({ color: 0xb0823a, roughness: 0.7 }),  // 黄琉璃
  roofB:  new THREE.MeshStandardMaterial({ color: 0x3a5f7d, roughness: 0.7 }),  // 蓝瓦
  roofBr: new THREE.MeshStandardMaterial({ color: 0x8a4a3a, roughness: 0.75 }), // 棕红二色瓦
  rock:   new THREE.MeshStandardMaterial({ color: 0x7d7466, roughness: 1 }),
  rockBank:new THREE.MeshStandardMaterial({ color: 0x8a8071, roughness: 1 }),    // 驳岸黄石
  path:   new THREE.MeshStandardMaterial({ color: 0xb9b09a, roughness: 1 }),     // 铺石步道
  trunk:  new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }),
  pine:   new THREE.MeshStandardMaterial({ color: 0x2f5138, roughness: 0.95 }),
  willow: new THREE.MeshStandardMaterial({ color: 0x55804a, roughness: 0.95 }),
  plane:  new THREE.MeshStandardMaterial({ color: 0x5d8a4e, roughness: 0.95 }),
  blossom:new THREE.MeshStandardMaterial({ color: 0xd9a7b3, roughness: 0.95 }),   // 桃杏粉花
  western:new THREE.MeshStandardMaterial({ color: 0xbdb6a6, roughness: 0.85 }),
  fence:  new THREE.MeshStandardMaterial({ color: 0x6b5a3e, roughness: 1 }),
  skin:   new THREE.MeshStandardMaterial({ color: 0xd9b48c, roughness: 0.85 }),
  hat:    new THREE.MeshStandardMaterial({ color: 0x2b2622, roughness: 0.8 }),
  robeOfficial: new THREE.MeshStandardMaterial({ color: 0x3a4150, roughness: 0.9 }), // 石青官袍
  robeAttendant:new THREE.MeshStandardMaterial({ color: 0x4a5a52, roughness: 0.9 }),  // 青褐侍从
  robeLady:  new THREE.MeshStandardMaterial({ color: 0x7a4652, roughness: 0.9 }),  // 枣红旗装
  robeGuest: new THREE.MeshStandardMaterial({ color: 0x6b563e, roughness: 0.9 })    // 褐灰游人长衫
};

// 屋顶双面渲染，避免檐下仰视与山面发黑
[M.roofG, M.roofGr, M.roofY, M.roofB, M.roofBr].forEach((m) => { m.side = THREE.DoubleSide; });

function shadowify(g) {
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/* 收集实体殿屋的行走阻挡 footprint（局部坐标）：只纳入标记 solid 的殿身，
   台基/屋顶挑檐/配殿间隙/游廊/坊表/山石/驳岸/桥/田畦不进阻挡盒。 */
function attachColliders(root) {
  const list = [];
  const pushSolid = (node, cx, cz) => {
    if (node.userData && node.userData.solid && node.userData.footprint) {
      const f = node.userData.footprint;
      let w = f.w, d = f.d;
      if (Math.abs(Math.sin(node.rotation.y)) > 0.5) { const t = w; w = d; d = t; }
      list.push({ cx, cz, w, d });
    }
    for (const ch of node.children) pushSolid(ch, cx + ch.position.x, cz + ch.position.z);
  };
  if (root.userData && root.userData.solid && root.userData.footprint) {
    list.push({ cx: 0, cz: 0, w: root.userData.footprint.w, d: root.userData.footprint.d });
  }
  for (const ch of root.children) pushSolid(ch, ch.position.x, ch.position.z);
  root.userData.colliders = list;
}

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
function cyl(r1, r2, h, mat, x, y, z, parent, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}

/* 一段台明石栏杆：望柱 + 栏板，沿 (x1,z1)->(x2,z2) 直线铺设 */
function railRun(parent, x1, z1, x2, z2, y, mat) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(1, Math.round(len / 1.3));
  const ang = Math.atan2(z2 - z1, x2 - x1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    box(0.18, 0.7, 0.18, mat, x1 + (x2 - x1) * t, y + 0.35, z1 + (z2 - z1) * t, parent);
  }
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const slab = box(len / n - 0.18, 0.42, 0.12, mat, x1 + (x2 - x1) * t, y + 0.3, z1 + (z2 - z1) * t, parent);
    slab.rotation.y = -ang;
  }
}

/* 两点连线细杆（戗脊/垂脊用）：圆柱沿方向对齐 */
function strut(parent, x1, y1, z1, x2, y2, z2, r, mat) {
  const a = new THREE.Vector3(x1, y1, z1);
  const b = new THREE.Vector3(x2, y2, z2);
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a).normalize();
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  parent.add(m);
  return m;
}

/* ---------- 四坡 / 歇山式屋顶几何（底面矩形 + 顶部一条正脊） ---------- */
function hipRoofGeo(w, d, h, ridge) {
  const A = [-w / 2, 0, -d / 2], B = [w / 2, 0, -d / 2];
  const C = [w / 2, 0, d / 2],  D = [-w / 2, 0, d / 2];
  const E = [-ridge / 2, h, 0], F = [ridge / 2, h, 0];
  const tris = [
    [A, B, F], [A, F, E],   // 前坡
    [C, D, E], [C, E, F],   // 后坡
    [A, E, D],               // 左山
    [B, C, F]                // 右山
  ];
  const pos = [];
  tris.forEach((t) => t.forEach((v) => pos.push(v[0], v[1], v[2])));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/* 攒尖顶（亭） */
function pyramidRoofGeo(w, d, h) {
  const A = [-w / 2, 0, -d / 2], B = [w / 2, 0, -d / 2];
  const C = [w / 2, 0, d / 2],  D = [-w / 2, 0, d / 2];
  const P = [0, h, 0];
  const tris = [[A, B, P], [B, C, P], [C, D, P], [D, A, P]];
  const pos = [];
  tris.forEach((t) => t.forEach((v) => pos.push(v[0], v[1], v[2])));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/* ============================================================================
 * 单体殿身：台基 + 墙体 + 前檐柱列 + 格扇门窗 + 屋顶（可重檐）
 * ========================================================================== */
export function createHall(opts = {}) {
  const {
    bays = 5, depth = 5, wallH = 3.1, roofH = 2.2,
    roofMat = M.roofG, wallMat = M.wall, scale = 1,
    roofType = 'hip', columns = true, doubleEave = false, plinth = true
  } = opts;

  const g = new THREE.Group();
  const w = bays * 1.7 + 1.6;
  const d = depth;
  const plinthH = plinth ? 0.8 : 0;

  // 两层石台基：下层驳岸石 + 上层台明（高出水线，柱脚立于台明）
  if (plinth) {
    box(w + 1.6, 0.35, d + 1.6, M.stoneDk, 0, 0.175, 0, g);
    box(w + 1.2, 0.45, d + 1.2, M.stone, 0, 0.35 + 0.225, 0, g);
    // 正面两级台阶
    box(3.2, 0.28, 1.1, M.stone, 0, 0.14, d / 2 + 0.9, g);
    box(2.4, 0.28, 0.8, M.stone, 0, 0.42, d / 2 + 0.55, g);
    // 台明四周石栏杆（正面留台阶口）
    if (columns) {
      const RW = (w + 1.2) / 2, RD = (d + 1.2) / 2;
      railRun(g, -RW, RD, -1.6, RD, plinthH, M.stone);
      railRun(g, 1.6, RD, RW, RD, plinthH, M.stone);
      railRun(g, -RW, -RD, RW, -RD, plinthH, M.stone);
      railRun(g, -RW, -RD, -RW, RD, plinthH, M.stone);
      railRun(g, RW, -RD, RW, RD, plinthH, M.stone);
    }
  }

  // 殿身墙
  box(w, wallH, d - 1.2, wallMat, 0, plinthH + wallH / 2, 0, g);

  // 前檐柱列 + 柱础
  if (columns) {
    const n = bays + 1;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / (n - 1)) * i;
      cyl(0.22, 0.24, 0.14, M.stoneDk, x, plinthH + 0.07, d / 2 - 0.5, g, 10); // 柱础
      cyl(0.16, 0.18, wallH, M.wood, x, plinthH + wallH / 2, d / 2 - 0.5, g);
    }
  }

  // 中央明间门板 + 两侧隔扇槛窗（不横贯全墙，保留白粉墙面）
  box(w * 0.24, wallH * 0.66, 0.12, M.woodDk, 0, plinthH + wallH * 0.4, (d - 1.2) / 2 + 0.02, g);
  [-1, 1].forEach((s) => {
    box(w * 0.2, wallH * 0.5, 0.1, M.wood, s * w * 0.28, plinthH + wallH * 0.38, (d - 1.2) / 2 + 0.02, g);
  });
  // 山面（左右墙）补槛窗暗示
  [-1, 1].forEach((s) => {
    box(0.1, wallH * 0.45, d * 0.3, M.wood, s * (w / 2 - 0.02), plinthH + wallH * 0.4, 0, g);
  });
  // 格扇棂条：门板中梃横闩 + 槛窗竖棂绦环（贴于贴面外侧，消除整块贴面感）
  const doorW = w * 0.24, doorH = wallH * 0.66, doorY = plinthH + wallH * 0.4;
  const zf = (d - 1.2) / 2 + 0.08;
  box(0.06, doorH, 0.06, M.wood, 0, doorY, zf, g);                       // 门板中缝竖梃
  [-1, 1].forEach((s) => box(doorW, 0.06, 0.06, M.wood, 0, doorY + s * doorH * 0.25, zf, g)); // 上下横闩
  [-1, 1].forEach((s) => {
    const cw = w * 0.2, ch = wallH * 0.5, cy = plinthH + wallH * 0.38, cx = s * w * 0.28;
    [-1, 1].forEach((v) => box(0.05, ch, 0.05, M.woodDk, cx + v * cw * 0.22, cy, zf, g));   // 竖棂
    box(cw, 0.05, 0.05, M.woodDk, cx, cy, zf, g);                        // 横绦环
  });
  // 青绿梁枋（檐下彩画带）+ 檐口板
  box(w + 0.5, 0.22, d + 0.5, M.teal, 0, plinthH + wallH - 0.12, 0, g);
  box(w + 1.2, 0.1, d + 1.2, M.stone, 0, plinthH + wallH - 0.02, 0, g);

  // 重檐：墙身中部一圈披檐
  if (doubleEave) {
    const lowerEave = new THREE.Mesh(hipRoofGeo(w + 1.6, d + 1.6, 0.9, w * 0.5), roofMat);
    lowerEave.position.y = plinthH + wallH * 0.62;
    g.add(lowerEave);
  }

  // 屋顶
  let roof;
  if (roofType === 'pyramid') {
    roof = new THREE.Mesh(pyramidRoofGeo(w + 1.4, d + 1.4, roofH), roofMat);
  } else {
    roof = new THREE.Mesh(hipRoofGeo(w + 1.4, d + 1.4, roofH, w * 0.5), roofMat);
  }
  roof.position.y = plinthH + wallH;
  g.add(roof);

  // 正脊 + 两端正吻（四坡顶）；琉璃瓦顶加金色剪边脊饰
  if (roofType === 'hip') {
    const ridgeMat = (roofMat === M.roofY || roofMat === M.roofGr || roofMat === M.roofB) ? M.gold : roofMat;
    box(w * 0.5, 0.18, 0.22, ridgeMat, 0, plinthH + wallH + roofH, 0, g);
    [-1, 1].forEach((s) => box(0.18, 0.34, 0.26, ridgeMat, s * w * 0.25, plinthH + wallH + roofH + 0.1, 0, g));
    // 四条戗脊：正脊两端斜连同侧檐角
    const hw = (w + 1.4) / 2, hd = (d + 1.4) / 2, rg = w * 0.5;
    const yE = plinthH + wallH, yR = yE + roofH;
    strut(g, -rg / 2, yR, 0, -hw, yE, -hd, 0.07, ridgeMat);
    strut(g, -rg / 2, yR, 0, -hw, yE,  hd, 0.07, ridgeMat);
    strut(g,  rg / 2, yR, 0,  hw, yE, -hd, 0.07, ridgeMat);
    strut(g,  rg / 2, yR, 0,  hw, yE,  hd, 0.07, ridgeMat);
  }

  g.userData.solid = true;
  g.userData.footprint = { w, d: Math.max(2, d - 1.2) };
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 附属构件 ---------- */

/* 一段院墙 */
function makeWall(len, h = 2.2, mat = M.brick) {
  const g = new THREE.Group();
  box(len, h, 0.4, mat, 0, h / 2, 0, g);
  const cap = new THREE.Mesh(hipRoofGeo(len + 0.4, 1.0, 0.5, len * 0.8), M.roofG);
  cap.position.y = h;
  g.add(cap);
  return shadowify(g);
}

/* 游廊（柱列 + 扁顶） */
function makeCorridor(len, mat = M.woodDk) {
  const g = new THREE.Group();
  box(0.8, 2.0, len, mat, 0, 1.0, 0, g);
  const roof = new THREE.Mesh(hipRoofGeo(1.5, len + 0.6, 0.7, len * 0.8), M.roofG);
  roof.position.y = 2.0;
  g.add(roof);
  return shadowify(g);
}

/* 垂花门 / 宫门 */
function makeGate(scale = 1) {
  const g = new THREE.Group();
  const body = createHall({ bays: 3, depth: 3.6, wallH: 2.4, roofH: 1.5, columns: true });
  g.add(body);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 石桥（带栏板） */
function makeBridge(len, scale = 1) {
  const g = new THREE.Group();
  box(2.2, 0.3, len, M.stone, 0, 0.15, 0, g);
  [-1, 1].forEach((s) => {
    box(0.16, 0.7, len, M.stone, s * 1.0, 0.6, 0, g);
    for (let i = 0; i <= 4; i++) {
      box(0.2, 0.9, 0.2, M.stone, s * 1.0, 0.55, -len / 2 + (len / 4) * i, g);
    }
  });
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 华表（祖庙标识） */
function makeHuabiao(scale = 1) {
  const g = new THREE.Group();
  cyl(0.16, 0.2, 3.2, M.stone, 0, 1.6, 0, g);
  box(0.9, 0.25, 0.9, M.stone, 0, 3.3, 0, g);
  cyl(0.12, 0.16, 0.5, M.stone, 0, 3.7, 0, g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 简化塔幢（寺观标识） */
function makePagoda(scale = 1) {
  const g = new THREE.Group();
  cyl(0.5, 0.6, 2.4, M.brick, 0, 1.2, 0, g);
  const cap = new THREE.Mesh(pyramidRoofGeo(1.6, 1.6, 1.0), M.roofGr);
  cap.position.y = 2.4;
  g.add(cap);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 牌坊（跨路三间） */
function makePaifang(scale = 1) {
  const g = new THREE.Group();
  [-2.4, 0, 2.4].forEach((x) => cyl(0.18, 0.2, 3.0, M.stone, x, 1.5, 0, g));
  box(5.6, 0.4, 0.4, M.stone, 0, 2.6, 0, g);
  const roof = new THREE.Mesh(hipRoofGeo(6.0, 1.2, 0.7, 4.5), M.roofY);
  roof.position.y = 3.0;
  g.add(roof);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ============================================================================
 * 组合形制生成器
 * ========================================================================== */

/* 标准院落：宫门 + 正殿 + 后殿 + 东西配殿 + 游廊 + 院墙 */
export function createCourtyard(spec = {}) {
  const g = new THREE.Group();
  const { bays = 5, scale = 1, roofMat = M.roofG, wallMat = M.wall, doubleEave = false, threeDeep = false } = spec;

  const main = createHall({ bays, roofMat, wallMat, doubleEave });
  main.position.set(0, 0, -2);
  g.add(main);

  // 后殿（小）
  const rear = createHall({ bays: bays - 1, depth: 4, wallH: 2.6, roofH: 1.5, roofMat, wallMat, columns: false });
  rear.position.set(0, 0, -6.5);
  g.add(rear);

  // 三进寝宫大岛：再北一进后殿
  if (threeDeep) {
    const rear2 = createHall({ bays: bays - 1, depth: 4, wallH: 2.6, roofH: 1.5, roofMat, wallMat, columns: false });
    rear2.position.set(0, 0, -10.5);
    g.add(rear2);
  }

  // 东西配殿（朝内）
  const sideL = createHall({ bays: 3, depth: 4, wallH: 2.6, roofH: 1.6, roofMat, wallMat, columns: false });
  sideL.rotation.y = Math.PI / 2;
  sideL.position.set(-(bays * 1.7) / 2 - 2.4, 0, -1);
  const sideR = sideL.clone();
  sideR.position.x = (bays * 1.7) / 2 + 2.4;
  g.add(sideL, sideR);

  // 前宫门
  const gate = makeGate(0.9);
  gate.position.set(0, 0, 4.6);
  g.add(gate);

  // 两侧游廊
  [-1, 1].forEach((s) => {
    const corr = makeCorridor(8);
    corr.position.set(s * ((bays * 1.7) / 2 + 1.6), 0, 1);
    g.add(corr);
  });

  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 两层 / 三层楼阁 */
export function createPavilionComplex(spec = {}) {
  const g = new THREE.Group();
  const { bays = 5, scale = 1, roofMat = M.roofG, wallMat = M.wall, levels = 2 } = spec;
  const lower = createHall({ bays, wallH: 3.0, roofH: 1.6, roofMat, wallMat, columns: true });
  g.add(lower);
  const upper = createHall({ bays: bays - 1, depth: 4, wallH: 2.6, roofH: 2.0, roofMat, wallMat, columns: true });
  upper.position.y = 4.4;
  g.add(upper);
  if (levels >= 3) {
    const top = createHall({ bays: bays - 2, depth: 3.6, wallH: 2.2, roofH: 1.8, roofMat, wallMat, columns: true });
    top.position.y = 8.0;
    g.add(top);
  }
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 寺院：山门 + 正殿 + 后楼 + 侧塔幢 */
export function createTempleComplex(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const main = createHall({ bays: 5, roofMat: M.roofGr, wallMat: M.wall, doubleEave: true });
  g.add(main);
  // 前月台
  box(7, 0.5, 3, M.stone, 0, 0.25, 4.2, g);
  // 后楼
  const rear = createHall({ bays: 4, depth: 4, wallH: 2.6, roofH: 1.6, roofMat: M.roofGr, wallMat: M.wall, columns: false });
  rear.position.set(0, 0, -6);
  g.add(rear);
  // 侧塔幢
  const pagoda = makePagoda(0.9);
  pagoda.position.set(5.5, 0, -1);
  g.add(pagoda);
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 临水榭 / 阁：挑台 + 殿或攒尖亭 */
export function createWatersideComplex(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1, pavilion = false } = spec;
  box(7, 0.3, 6, M.stone, 0, 0.15, 0, g);
  g.add(makeRockBank(7.6, 6.6, 0.9));
  if (pavilion) {
    const pav = createHall({ bays: 3, roofType: 'pyramid', wallH: 2.6, roofH: 1.8, columns: true });
    pav.position.y = 0.3;
    g.add(pav);
  } else {
    const hall = createHall({ bays: 4, depth: 4.5, wallH: 2.8, roofH: 1.8, columns: true });
    hall.position.y = 0.3;
    g.add(hall);
  }
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 田园村落：矮屋 + 疏篱 + 田畦 */
export function createVillage(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const h1 = createHall({ bays: 3, wallH: 2.5, roofH: 1.5, columns: false, wallMat: M.brick });
  h1.position.set(-1.5, 0, 0);
  const h2 = createHall({ bays: 2, wallH: 2.2, roofH: 1.3, columns: false, wallMat: M.wall });
  h2.position.set(2.2, 0, 1.6);
  h2.rotation.y = 0.4;
  g.add(h1, h2);
  // 疏篱
  for (let i = 0; i < 6; i++) box(0.12, 0.8, 0.12, M.fence, -3.5 + i * 1.4, 0.4, 3.2, g);
  box(7.0, 0.06, 0.1, M.fence, 0, 0.7, 3.2, g);
  // 田畦（浅绿方格）
  for (let i = 0; i < 3; i++) box(1.6, 0.05, 1.2, M.plane, -2.4 + i * 2.4, 0.03, -3.2, g);
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 山景：堆石假山 + 敞轩 */
export function createMountain(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const r1 = makeRock(1.6); r1.position.set(-1.6, 0.6, -0.6); g.add(r1);
  const r2 = makeRock(1.2); r2.position.set(1.8, 0.5, 0.8); g.add(r2);
  const r3 = makeRock(0.9); r3.position.set(0.4, 0.4, -1.8); g.add(r3);
  const xuan = createHall({ bays: 3, depth: 3.6, wallH: 2.4, roofH: 1.5, columns: true, roofType: 'pyramid' });
  xuan.position.set(1.2, 0, 1.4);
  g.add(xuan);
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 福海仙岛：石岛台基 + 重檐主殿 + 攒尖亭 + 曲桥 + 自然石驳岸 */
export function createIsland(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  box(11, 0.5, 11, M.stone, 0, 0.25, 0, g);
  const bank = makeRockBank(12.5, 12.5, 1);
  g.add(bank);
  const main = createHall({ bays: 5, roofMat: M.roofB, wallMat: M.wall, doubleEave: true });
  main.position.set(0, 0, -1.5);
  g.add(main);
  const pav = createHall({ bays: 2, roofType: 'pyramid', wallH: 2.4, roofH: 1.6, columns: true });
  pav.position.set(3.2, 0, 2.6);
  g.add(pav);
  const bridge = makeBridge(5, 0.8);
  bridge.position.set(-3.6, 0, 0);
  bridge.rotation.y = Math.PI / 2;
  g.add(bridge);
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 佛城（舍卫城）：围墙 + 角楼 + 南门楼 + 前后殿 */
export function createFortress(spec = {}) {
  const g = new THREE.Group();
  const wallMat = M.brick;
  const half = 7;
  const wallH = 3.6, thick = 0.6;
  const n = box(half * 2, wallH, thick, wallMat, 0, wallH / 2, -half, g);
  const s = n.clone(); s.position.z = half; g.add(s);
  const e = box(thick, wallH, half * 2, wallMat, half, wallH / 2, 0, g);
  const w = e.clone(); w.position.x = -half; g.add(w);
  // 墙顶压檐
  box(half * 2 + 0.4, 0.25, thick + 0.3, M.stone, 0, wallH + 0.12, -half, g);
  box(half * 2 + 0.4, 0.25, thick + 0.3, M.stone, 0, wallH + 0.12, half, g);
  box(thick + 0.3, 0.25, half * 2 + 0.4, M.stone, half, wallH + 0.12, 0, g);
  box(thick + 0.3, 0.25, half * 2 + 0.4, M.stone, -half, wallH + 0.12, 0, g);
  // 南门缺口两侧短墙
  box(3.5, wallH, thick, wallMat, -3.2, wallH / 2, half, g);
  box(3.5, wallH, thick, wallMat, 3.2, wallH / 2, half, g);
  const gateRoof = new THREE.Mesh(pyramidRoofGeo(3.2, 2.4, 1.4), M.roofG);
  gateRoof.position.set(0, wallH, half);
  g.add(gateRoof);
  // 四角角楼
  [[-half, -half], [half, -half], [-half, half], [half, half]].forEach(([x, z]) => {
    const turret = createHall({ bays: 1, depth: 2, wallH: 1.8, roofH: 1.0, columns: false, roofType: 'pyramid' });
    turret.position.set(x, wallH, z);
    g.add(turret);
  });
  // 内殿 + 前殿
  const inner = createHall({ bays: 4, wallH: 2.6, roofH: 1.6, columns: true });
  g.add(inner);
  const front = createHall({ bays: 3, depth: 3.6, wallH: 2.4, roofH: 1.4, columns: false });
  front.position.set(0, 0, -5);
  g.add(front);
  attachColliders(g);
  g.scale.setScalar(spec.scale || 0.9);
  return shadowify(g);
}

/* 卍字 / 田字水中殿：石基座 + 驳岸 + 中央殿 + 四向跨廊屋 */
export function createCrossHall(spec = {}) {
  const g = new THREE.Group();
  box(13, 0.6, 13, M.stone, 0, 0.3, 0, g);
  g.add(makeRockBank(14, 14, 1));
  const center = createHall({ bays: 4, wallH: 2.6, roofH: 1.6, columns: false });
  g.add(center);
  [[0, -4.6], [0, 4.6], [-4.6, 0], [4.6, 0]].forEach(([x, z]) => {
    const wing = createHall({ bays: 2, depth: 3.4, wallH: 2.2, roofH: 1.3, columns: false, wallMat: M.wall });
    wing.position.set(x, 0.6, z);
    g.add(wing);
  });
  attachColliders(g);
  g.scale.setScalar(spec.scale || 0.9);
  return shadowify(g);
}

/* 宫廷大戏楼：三层主楼 + 扮戏楼 + 对面看戏殿 + 游廊围合 */
export function createTheatre(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const main = createPavilionComplex({ bays: 5, levels: 3, roofMat: M.roofGr });
  g.add(main);
  // 后台扮戏楼（后贴）
  const back = createHall({ bays: 4, depth: 3.6, wallH: 2.6, roofH: 1.5, columns: false });
  back.position.set(0, 0, -5);
  g.add(back);
  // 对面看戏殿（前）
  const hall = createHall({ bays: 4, wallH: 2.8, roofH: 1.7, columns: true });
  hall.position.set(0, 0, 7);
  g.add(hall);
  // 东西游廊
  [-1, 1].forEach((s) => {
    const corr = makeCorridor(10);
    corr.position.set(s * 5, 0, 1);
    g.add(corr);
  });
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 藏书楼（天一阁式）：二层 + 前池 + 侧廊 */
export function createLibrary(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const lower = createHall({ bays: 6, wallH: 3.0, roofH: 1.5, columns: true });
  g.add(lower);
  const upper = createHall({ bays: 5, depth: 4, wallH: 2.6, roofH: 1.9, columns: true });
  upper.position.y = 4.2;
  g.add(upper);
  // 前方水池
  box(7, 0.15, 3, M.roofB, 0, 0.08, 4.5, g);
  // 侧廊
  [-1, 1].forEach((s) => {
    const corr = makeCorridor(7);
    corr.position.set(s * 4, 0, 0);
    g.add(corr);
  });
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 皇家祖庙：黄琉璃重檐九楹 + 月台 + 牌坊 + 华表 */
export function createMemorial(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const main = createHall({ bays: 9, roofMat: M.roofY, wallMat: M.wall, doubleEave: true });
  main.position.set(0, 0, -1);
  g.add(main);
  // 大月台
  box(13, 0.6, 5, M.stone, 0, 0.3, 3.6, g);
  // 牌坊 + 华表一对
  const paifang = makePaifang(0.9);
  paifang.position.set(0, 0, 6.5);
  g.add(paifang);
  [-1, 1].forEach((s) => {
    const hb = makeHuabiao(0.9);
    hb.position.set(s * 6.5, 0, 5);
    g.add(hb);
  });
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 西洋楼子类型：tower 蓄水楼 / hill 线法山 / wall 线法画 / pond 方河 / gate 花园门 */
export function createWesternComplex(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1, westSub = 'hall' } = spec;

  if (westSub === 'pond') {
    // 方河：长方形水池
    box(10, 0.15, 6, M.roofB, 0, 0.08, 0, g);
    g.scale.setScalar(scale);
    return shadowify(g);
  }

  if (westSub === 'hill') {
    // 线法山：堆土坡 + 顶亭
    const hill = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 8), M.rock);
    hill.scale.y = 0.7; hill.position.y = 0.4; g.add(hill);
    const pav = createHall({ bays: 2, roofType: 'pyramid', wallH: 2.0, roofH: 1.4, columns: false });
    pav.position.y = 2.2;
    g.add(pav);
    g.scale.setScalar(scale);
    return shadowify(g);
  }

  if (westSub === 'wall') {
    // 线法画：长屏障墙 + 墙面色块（透视画示意）
    box(12, 2.6, 0.6, M.wall, 0, 1.3, 0, g);
    box(12.6, 0.5, 0.9, M.western, 0, 2.8, 0, g);
    [-3, 0, 3].forEach((x) => box(1.6, 1.4, 0.1, M.western, x, 1.4, 0.32, g));
    g.scale.setScalar(scale);
    return shadowify(g);
  }

  if (westSub === 'gate') {
    // 花园门：门式牌坊 + 两侧短墙
    const gate = makePaifang(0.9);
    g.add(gate);
    box(5, 1.8, 0.4, M.brick, -4.5, 0.9, 0, g);
    box(5, 1.8, 0.4, M.brick, 4.5, 0.9, 0, g);
    g.scale.setScalar(scale);
    return shadowify(g);
  }

  // 默认：tower 蓄水楼 / 普通西洋楼体块：石砌台座 + 柱廊 + 平檐
  const base = box(10, 1.2, 6, M.western, 0, 0.6, 0, g);
  const wall = box(8.6, 3.0, 4.4, M.western, 0, 2.7, 0, g);
  for (let i = 0; i < 5; i++) {
    const x = -3.4 + i * 1.7;
    cyl(0.22, 0.22, 3.0, M.stone, x, 2.7, 2.4, g, 10);
  }
  box(10.4, 0.5, 6.4, M.western, 0, 4.4, 0, g);
  if (westSub === 'tower') {
    box(3.4, 1.4, 3.0, M.western, 0, 5.3, 0, g); // 顶部水箱方盒
  }
  g.userData.colliders = [{ cx: 0, cz: 0, w: 8.6, d: 4.4 }];
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 植被 ---------- */
export function makeTree(kind = 'pine', s = 1) {
  const g = new THREE.Group();
  cyl(0.16, 0.24, 1.4, M.trunk, 0, 0.7, 0, g);
  if (kind === 'willow') {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.4, 8), M.willow);
    crown.position.y = 2.8;
    crown.scale.y = 1.15;
    g.add(crown);
  } else if (kind === 'plane') {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), M.plane);
    crown.position.y = 2.6;
    crown.scale.y = 0.85;
    g.add(crown);
  } else if (kind === 'blossom') {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), M.blossom);
    crown.position.y = 2.6;
    crown.scale.y = 0.85;
    g.add(crown);
  } else {
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.2, 7), M.pine);
    c1.position.y = 2.0;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 7), M.pine);
    c2.position.y = 3.1;
    g.add(c1, c2);
  }
  g.scale.setScalar(s);
  return shadowify(g);
}

export function makeRock(s = 1) {
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), M.rock);
  r.scale.set(s, s * 0.7, s);
  r.rotation.set(Math.random(), Math.random(), Math.random());
  return shadowify(r);
}

/* 自然石驳岸：沿矩形岛/岸线一圈半埋黄石，避免台基直接泡入水中 */
export function makeRockBank(w, d, s = 1) {
  const g = new THREE.Group();
  const per = Math.max(5, Math.round(w / 1.6));
  const pts = [];
  for (let i = 0; i <= per; i++) {
    const x = -w / 2 + (w / per) * i;
    pts.push([x, -d / 2], [x, d / 2]);
  }
  const perD = Math.max(5, Math.round(d / 1.6));
  for (let i = 1; i < perD; i++) {
    const z = -d / 2 + (d / perD) * i;
    pts.push([-w / 2, z], [w / 2, z]);
  }
  pts.forEach(([x, z]) => {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + Math.random() * 0.35, 0), M.rockBank);
    r.scale.y = 0.6;
    r.position.set(x + (Math.random() - 0.5) * 0.4, 0.18, z + (Math.random() - 0.5) * 0.4);
    r.rotation.set(Math.random(), Math.random(), Math.random());
    g.add(r);
  });
  g.scale.setScalar(s);
  return shadowify(g);
}

/* ---------- 清代场景人物（低模示意，非写实复原） ---------- */
const ROBE = {
  official: M.robeOfficial,
  attendant: M.robeAttendant,
  lady: M.robeLady,
  guest: M.robeGuest
};

const EYE_MAT = new THREE.MeshStandardMaterial({ color: 0x1c1712, roughness: 0.4 });
const HAIR_MAT = new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 0.7 });
const EYE_WHITE_MAT = new THREE.MeshStandardMaterial({ color: 0xf3ead9, roughness: 0.5 });
const NEZHA_RED = new THREE.MeshStandardMaterial({ color: 0xd63a2a, roughness: 0.85 });
const NEZHA_ORANGE = new THREE.MeshStandardMaterial({ color: 0xe8872a, roughness: 0.85 });
const NEZHA_BLUE = new THREE.MeshStandardMaterial({ color: 0x3a5aa8, roughness: 0.9 });   // 蓝灯笼裤
const NEZHA_YELLOW = new THREE.MeshStandardMaterial({ color: 0xe8b83a, roughness: 0.75 }); // 黄腰边/胸腹纹

/* 哪吒式童子化身：双髻翘发、浓眉大眼、红肚兜黄纹、蓝灯笼裤、赤足、腕圈、混天绫；
   部件结构与通用角色一致，可复用 animatePerson。参照用户提供的哪吒立绘。 */
function buildNezha(g) {
  const body = new THREE.Group();
  g.add(body);

  // 双腿：蓝色灯笼裤 + 赤足（髋部 pivot，行走可摆腿）
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.1, 0.55, 0);
    body.add(pivot);
    cyl(0.08, 0.13, 0.5, NEZHA_BLUE, 0, -0.25, 0, pivot, 8);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), M.skin);
    foot.position.set(side * 0.02, -0.5, 0.05);
    foot.scale.set(1, 0.6, 1.3);
    pivot.add(foot);
    return pivot;
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // 躯干：红肚兜短衣 + 黄腰边 + 胸腹黄纹
  cyl(0.17, 0.2, 0.42, NEZHA_RED, 0, 0.78, 0, body, 10);
  box(0.34, 0.08, 0.26, NEZHA_YELLOW, 0, 0.56, 0, body);           // 黄腰带
  const crest = box(0.12, 0.14, 0.03, NEZHA_YELLOW, 0, 0.8, 0.17, body); // 胸口火莲纹
  crest.rotation.x = -0.15;

  // 手臂：赤肤，肩部 pivot 前后摆臂；左手腕套乾坤圈
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.22, 0.95, 0);
    body.add(pivot);
    const arm = cyl(0.05, 0.06, 0.5, M.skin, 0, -0.25, 0, pivot, 8);
    arm.rotation.z = side * 0.14;
    if (side === -1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 18), M.gold);
      ring.position.set(0, -0.46, 0);
      pivot.add(ring);
    }
    return pivot;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // 右手火尖枪：细杆 + 顶端红缨（随右臂摆动）
  const spear = new THREE.Group();
  const shaft = cyl(0.018, 0.018, 0.85, M.woodDk, 0, 0.35, 0, spear, 6);
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 7), NEZHA_RED);
  tassel.position.y = 0.82;
  spear.add(shaft, tassel);
  spear.position.set(0.1, -0.4, 0);
  spear.rotation.z = -0.5;
  armR.add(spear);

  // 头部节点（可转头 / 点头）
  const head = new THREE.Group();
  head.position.set(0, 1.18, 0);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), M.skin);
  head.add(skull);
  // 大眼睛：眼白 + 前凸黑瞳
  [-1, 1].forEach((s) => {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), EYE_WHITE_MAT);
    w.position.set(s * 0.075, 0.02, 0.155);
    head.add(w);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), EYE_MAT);
    pupil.position.set(s * 0.075, 0.015, 0.19);
    head.add(pupil);
    // 浓眉上挑
    const brow = box(0.09, 0.025, 0.02, EYE_MAT, s * 0.075, 0.1, 0.16, head);
    brow.rotation.z = -s * 0.35;
  });
  // 嘴
  const mouth = box(0.06, 0.02, 0.02, NEZHA_RED, 0, -0.06, 0.17, head);
  // 双丸子总角 + 红绳
  [-1, 1].forEach((s) => {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), HAIR_MAT);
    bun.position.set(s * 0.16, 0.15, 0);
    head.add(bun);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 14), NEZHA_RED);
    tie.position.set(s * 0.16, 0.15, 0);
    tie.rotation.y = Math.PI / 2;
    head.add(tie);
  });
  // 头顶一撮上翘发
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), HAIR_MAT);
  tuft.position.set(0.02, 0.22, 0);
  tuft.rotation.z = -0.25;
  head.add(tuft);

  // 混天绫：身后长飘带 + 腰侧短飘带
  const sashBack = box(0.06, 0.85, 0.3, NEZHA_RED, -0.1, 0.7, -0.22, body);
  sashBack.rotation.set(0.35, 0, 0.5);
  const sashSide = box(0.05, 0.5, 0.2, NEZHA_RED, 0.18, 0.5, -0.1, body);
  sashSide.rotation.set(0.2, 0, -0.7);

  g.scale.setScalar(0.92);
  g.userData.isPerson = true;
  g.userData.role = 'nezha';
  g.userData.parts = { body, head, armL, armR, legL, legR };
  return shadowify(g);
}

export function makePerson(role = 'guest') {
  const g = new THREE.Group();
  if (role === 'nezha') return buildNezha(g);
  const robe = ROBE[role] || M.robeGuest;

  // 躯干节点（呼吸 / 起伏 / 摇摆由动画驱动）
  const body = new THREE.Group();
  g.add(body);

  // 袍身（上窄下宽）
  cyl(0.2, 0.3, 1.25, robe, 0, 0.625, 0, body, 10);
  // 下摆暗边
  cyl(0.3, 0.3, 0.12, M.woodDk, 0, 0.06, 0, body, 10);

  // 手臂：肩部 pivot，便于前后摆臂
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, 1.12, 0);
    body.add(pivot);
    const arm = cyl(0.07, 0.08, 0.7, robe, 0, -0.32, 0, pivot, 8);
    arm.rotation.z = side * 0.12;
    return pivot;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // 头部节点（可转头 / 点头）
  const head = new THREE.Group();
  head.position.set(0, 1.36, 0);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), M.skin);
  head.add(skull);
  // 双眼（朝前 +Z，灵动神态）
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), EYE_MAT);
    eye.position.set(s * 0.07, 0.02, 0.155);
    head.add(eye);
  });

  // 冠帽 / 旗头
  if (role === 'lady') {
    box(0.42, 0.06, 0.16, M.hat, 0, 0.2, 0, head);
    [-1, 1].forEach((s) => {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), M.blossom);
      flower.position.set(s * 0.18, 0.24, 0);
      head.add(flower);
    });
  } else {
    cyl(0.17, 0.2, 0.16, M.hat, 0, 0.17, 0, head, 10);
    if (role === 'official') {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M.gold);
      bead.position.y = 0.29;
      head.add(bead);
    }
  }

  g.scale.setScalar(0.95);
  g.userData.isPerson = true;
  g.userData.role = role;
  g.userData.parts = { body, head, armL, armR };
  return shadowify(g);
}

/* 角色部件级动画：按姿态与时间驱动摆臂、呼吸、头部与躯干起伏。
   g 须由 makePerson 生成并带 userData.parts；缺部件时安全跳过。 */
export function animatePerson(g, pose, t) {
  const p = g.userData && g.userData.parts;
  if (!p) return;
  const { body, head, armL, armR } = p;
  const legL = p.legL, legR = p.legR;
  body.rotation.set(0, 0, 0);
  body.position.set(0, 0, 0);
  body.scale.set(1, 1, 1);
  head.rotation.set(0, 0, 0);
  armL.rotation.set(0, 0, 0);
  armR.rotation.set(0, 0, 0);
  if (legL) legL.rotation.set(0, 0, 0);
  if (legR) legR.rotation.set(0, 0, 0);

  const breathe = Math.sin(t * 1.7);

  if (pose === 'walk' || pose === 'run') {
    const run = pose === 'run';
    const freq = run ? 10.5 : 6.2;
    const amp = run ? 0.85 : 0.5;
    const ph = t * freq;
    const sw = Math.sin(ph);
    armL.rotation.x = sw * amp;
    armR.rotation.x = -sw * amp;
    if (legL) legL.rotation.x = -sw * amp * 0.8;
    if (legR) legR.rotation.x = sw * amp * 0.8;
    body.position.y = Math.abs(Math.sin(ph)) * (run ? 0.08 : 0.05);
    body.rotation.z = Math.sin(ph) * (run ? 0.05 : 0.035);
    if (run) body.rotation.x = 0.14;
    head.rotation.x = -Math.abs(Math.sin(ph)) * 0.05;
  } else if (pose === 'crouch') {
    body.scale.y = 0.78;
    body.position.y = -0.08;
    armL.rotation.x = 0.5;
    armR.rotation.x = 0.5;
    head.rotation.x = 0.12;
  } else if (pose === 'jump') {
    armL.rotation.x = -0.6;
    armR.rotation.x = -0.6;
    armL.rotation.z = 0.35;
    armR.rotation.z = -0.35;
    head.rotation.x = -0.1;
  } else if (pose === 'prone') {
    armL.rotation.x = 0.4;
    armR.rotation.x = 0.4;
  } else if (pose === 'attack') {
    // 出拳：左右拳交替前冲，身体微前倾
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
    // 匍匐爬行：躯干压低前倾，四肢交替支撑，身体贴地小起伏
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
  } else {
    // 待机：呼吸起伏 + 头部张望 + 手臂微摆
    body.position.y = breathe * 0.02;
    head.rotation.y = Math.sin(t * 0.7) * 0.18;
    head.rotation.x = Math.sin(t * 1.1) * 0.05;
    armL.rotation.x = breathe * 0.06;
    armR.rotation.x = -breathe * 0.06;
  }
}

/* ============================================================================
 * 形制分类：依据 category、名称与描述关键词推断建模规格（示意级）
 * ========================================================================== */

/* 显式专属形制覆盖（按景点 id） */
const ID_OVERRIDES = {
  jiuzhou:        { bays: 7, threeDeep: true },                 // 九洲清晏：中轴三进大殿，主殿七楹
  shangaoshuichang:{ bays: 9 },                                 // 山高水长楼：上下各九间两层楼
  louyuekaiyun:   { roofMat: M.roofBr },                        // 镂月开云：二色琉璃瓦
  hongciyonghu:   { variant: 'memorial', bays: 9,  roofMat: M.roofY },
  anyougong:      { variant: 'memorial', bays: 9,  roofMat: M.roofY },
  wenyuange:      { variant: 'library' },
  tongleyuan:     { variant: 'theatre' },
  sheweicheng:    { variant: 'fortress' },
  wanfang:        { variant: 'cross' },
  danbohingjing:  { variant: 'cross' },
  pengdao:        { variant: 'island' },
  fanghu:         { variant: 'island' },
  haiyuekaijin:   { variant: 'island' },
  xushuilou:      { variant: 'western', westSub: 'tower' },
  xianfashan:     { variant: 'western', westSub: 'hill' },
  xianfahua:      { variant: 'western', westSub: 'wall' },
  fanghe:         { variant: 'western', westSub: 'pond' },
  huayuanmen:     { variant: 'western', westSub: 'gate' },
  xinghuachunguan:{ variant: 'village' },
  duojiaruyun:    { variant: 'village' },
  beiyuanshancun: { variant: 'village' },
  xifengxiuse:    { variant: 'mountain' },
  wulingchunse:   { variant: 'mountain' },
  shizilin:       { variant: 'mountain' }
};

export function classifyScene(scene) {
  const cat = scene.category || '';
  const text = (scene.name || '') + (scene.description || '');
  const override = ID_OVERRIDES[scene.id] || {};

  let variant = 'hall';
  let levels = 1;
  let bays = 5;
  let waterside = false;
  let scale = 0.9;
  let roofMat = /寺|庙|祖庙|佛城|安佑|法慧|宝相|正觉/.test(cat + text) ? M.roofGr : M.roofG;
  let westSub = 'hall';

  if (override.variant) {
    variant = override.variant;
    roofMat = override.roofMat || roofMat;
    bays = override.bays || bays;
    westSub = override.westSub || westSub;
  } else if (cat === '西洋楼') {
    variant = 'western'; bays = 5;
  } else if (/寺|庙|祖庙|佛城/.test(cat)) {
    variant = 'temple';
  } else if (/楼阁|楼台|戏台|戏楼|藏书楼/.test(cat) || /楼|阁/.test(scene.name || '')) {
    variant = 'pavilion'; levels = 2; bays = 5;
  } else if (/湖景|福海|桥亭|流杯亭|桃源/.test(cat)) {
    variant = 'waterside'; waterside = true;
  } else if (/村景|山景|园林/.test(cat)) {
    variant = 'garden';
  } else {
    variant = 'hall';
  }

  // 开间按身份微调
  if (cat === '正殿') bays = 7;
  else if (/寝宫|堂/.test(cat)) bays = 5;
  else if (/书院|书屋|书斋|馆/.test(cat)) bays = 4;

  return { variant, bays, levels, roofMat, wallMat: M.wall, waterside, scale, westSub, threeDeep: !!override.threeDeep, watersidePavilion: /亭|榭/.test(text) };
}

/* 主入口：按规格生成建筑组 */
export function buildBuilding(scene) {
  const spec = classifyScene(scene);
  let g;
  switch (spec.variant) {
    case 'memorial': g = createMemorial(spec); break;
    case 'library': g = createLibrary(spec); break;
    case 'theatre':  g = createTheatre(spec); break;
    case 'fortress': g = createFortress(spec); break;
    case 'cross':    g = createCrossHall(spec); break;
    case 'island':   g = createIsland(spec); break;
    case 'village': g = createVillage(spec); break;
    case 'mountain': g = createMountain(spec); break;
    case 'temple':   g = createTempleComplex(spec); break;
    case 'pavilion': g = createPavilionComplex(spec); break;
    case 'waterside':g = createWatersideComplex({ ...spec, pavilion: spec.watersidePavilion }); break;
    case 'western':  g = createWesternComplex(spec); break;
    default:         g = createCourtyard(spec);
  }
  g.userData.sceneId = scene.id;
  return g;
}

/* ---------- 兼容旧导出名（供历史调用方） ---------- */
export const createPavilion = createPavilionComplex;
export const createTemple = createTempleComplex;
export const createWaterside = createWatersideComplex;
export const createGarden = createVillage;
export const createWestern = createWesternComplex;
