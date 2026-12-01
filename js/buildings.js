import * as THREE from 'three';

/* ============================================================================
 * 程序化中式建筑构件库（考据级形制示意，非考古测绘）
 * 形制依据《圆明园四十景图咏》图咏、样式雷图档与公开景区概述；
 * 只还原开间、台基、屋身、屋顶轮廓与院落关系，不刻画匾额彩画斗拱等细节。
 * ========================================================================== */

/* ---------- 共享材质（缓存复用，控制 draw call 与内存） ---------- */
export const M = {
  stone:  new THREE.MeshStandardMaterial({ color: 0xcfc8b6, roughness: 0.9 }),   // 汉白玉台基
  wall:   new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.95 }),   // 白粉墙
  brick:  new THREE.MeshStandardMaterial({ color: 0x8b8172, roughness: 0.95 }),  // 青砖墙
  wood:   new THREE.MeshStandardMaterial({ color: 0x7a3b2e, roughness: 0.8 }),    // 朱红木柱
  woodDk: new THREE.MeshStandardMaterial({ color: 0x453226, roughness: 0.85 }),   // 深棕梁架门窗
  door:   new THREE.MeshStandardMaterial({ color: 0x2c2019, roughness: 0.8 }),
  roofG:  new THREE.MeshStandardMaterial({ color: 0x495257, roughness: 0.75 }),  // 灰瓦
  roofGr: new THREE.MeshStandardMaterial({ color: 0x3f6b5d, roughness: 0.7 }),   // 绿琉璃
  roofY:  new THREE.MeshStandardMaterial({ color: 0xb0823a, roughness: 0.7 }),  // 黄琉璃
  rock:   new THREE.MeshStandardMaterial({ color: 0x7d7466, roughness: 1 }),
  trunk:  new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }),
  pine:   new THREE.MeshStandardMaterial({ color: 0x2f5138, roughness: 0.95 }),
  willow: new THREE.MeshStandardMaterial({ color: 0x4a7a4a, roughness: 0.95 }),
  plane:  new THREE.MeshStandardMaterial({ color: 0x5d8a4e, roughness: 0.95 }),
  western:new THREE.MeshStandardMaterial({ color: 0xbdb6a6, roughness: 0.85 })
};

// 屋顶双面渲染，避免檐下仰视与山面发黑
[M.roofG, M.roofGr, M.roofY].forEach((m) => { m.side = THREE.DoubleSide; });

function shadowify(g) {
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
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

/* ---------- 单体殿身：台基 + 墙体 + 前檐柱列 + 门窗 + 屋顶 ---------- */
export function createHall(opts = {}) {
  const {
    bays = 5, depth = 5, wallH = 3.1, roofH = 2.2,
    roofMat = M.roofG, wallMat = M.wall, scale = 1,
    roofType = 'hip', columns = true
  } = opts;

  const g = new THREE.Group();
  const w = bays * 1.7 + 1.6;
  const d = depth;

  // 台基
  const plat = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.8, d + 1.2), M.stone);
  plat.position.y = 0.4;
  g.add(plat);
  // 正面台阶
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 1.1), M.stone);
  step1.position.set(0, 0.14, d / 2 + 0.9);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 0.8), M.stone);
  step2.position.set(0, 0.42, d / 2 + 0.55);
  g.add(step1, step2);

  // 殿身墙
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d - 1.2), wallMat);
  wall.position.y = 0.8 + wallH / 2;
  g.add(wall);

  // 前檐柱列
  if (columns) {
    const n = bays + 1;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / (n - 1)) * i;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, wallH, 8), M.wood);
      col.position.set(x, 0.8 + wallH / 2, d / 2 - 0.5);
      g.add(col);
    }
  }

  // 中央明间门板 + 两侧隔扇（不横贯全墙，保留白粉墙面）
  const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.24, wallH * 0.66, 0.12), M.woodDk);
  door.position.set(0, 0.8 + wallH * 0.4, (d - 1.2) / 2 + 0.02);
  g.add(door);
  [-1, 1].forEach((s) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, wallH * 0.5, 0.1), M.wood);
    panel.position.set(s * w * 0.28, 0.8 + wallH * 0.38, (d - 1.2) / 2 + 0.02);
    g.add(panel);
  });
  // 檐口浅色板
  const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.16, d + 0.5), M.stone);
  eave.position.y = 0.8 + wallH - 0.05;
  g.add(eave);

  // 屋顶
  let roof;
  if (roofType === 'pyramid') {
    roof = new THREE.Mesh(pyramidRoofGeo(w + 1.4, d + 1.4, roofH), roofMat);
  } else {
    roof = new THREE.Mesh(hipRoofGeo(w + 1.4, d + 1.4, roofH, w * 0.5), roofMat);
  }
  roof.position.y = 0.8 + wallH;
  g.add(roof);
  // 正脊（四坡顶）
  if (roofType === 'hip') {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.18, 0.22), roofMat);
    ridge.position.y = 0.8 + wallH + roofH;
    g.add(ridge);
  }

  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 两层楼阁 ---------- */
export function createPavilion(opts = {}) {
  const { bays = 5, scale = 1, roofMat = M.roofG, wallMat = M.wall } = opts;
  const g = new THREE.Group();
  const lower = createHall({ bays, wallH: 3.0, roofH: 1.6, roofMat, wallMat, columns: true });
  g.add(lower);
  const upper = createHall({ bays: bays - 1, depth: 4, wallH: 2.6, roofH: 2.0, roofMat, wallMat, columns: true });
  upper.position.y = 4.4;
  g.add(upper);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 院落：主殿 + 东西配殿 + 两侧游廊 + 院墙 ---------- */
export function createCourtyard(spec) {
  const g = new THREE.Group();
  const { bays = 5, scale = 1, roofMat = M.roofG, wallMat = M.wall, waterside = false } = spec;

  const main = createHall({ bays, roofMat, wallMat });
  main.position.set(0, 0, -2);
  g.add(main);

  // 东西配殿
  const sideL = createHall({ bays: 3, depth: 4, wallH: 2.6, roofH: 1.6, roofMat, wallMat, columns: false });
  sideL.rotation.y = Math.PI / 2;
  sideL.position.set(-(bays * 1.7) / 2 - 2.4, 0, 0);
  const sideR = sideL.clone();
  sideR.position.x = (bays * 1.7) / 2 + 2.4;
  g.add(sideL, sideR);

  // 游廊（细长条）
  const corrMat = M.woodDk;
  [-1, 1].forEach((s) => {
    const corr = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.2, 8), corrMat);
    corr.position.set(s * (bays * 1.7) / 2 - s * 0.4, 1.1, 2.5);
    g.add(corr);
    const corrRoof = new THREE.Mesh(hipRoofGeo(1.4, 8.6, 0.8, 6), roofMat);
    corrRoof.position.set(corr.position.x, 2.2, 2.5);
    g.add(corrRoof);
  });

  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 寺庙：殿身 + 前月台 + 塔幢变体 ---------- */
export function createTemple(spec) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const main = createHall({ bays: 5, roofMat: M.roofGr, wallMat: M.wall });
  g.add(main);
  // 前月台
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(7, 0.5, 3), M.stone);
  terrace.position.set(0, 0.25, 4.2);
  g.add(terrace);
  // 简化塔幢（寺观标识）
  const pagoda = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 2.4, 8), M.brick);
  body.position.y = 1.2;
  const cap = new THREE.Mesh(pyramidRoofGeo(1.6, 1.6, 1.0), M.roofGr);
  cap.position.y = 2.4;
  pagoda.add(body, cap);
  pagoda.position.set(5.5, 0, -1);
  g.add(pagoda);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 临水榭亭：挑出平台 + 攒尖亭 ---------- */
export function createWaterside(spec) {
  const g = new THREE.Group();
  const { scale = 1, pavilion = false } = spec;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(7, 0.3, 6), M.stone);
  deck.position.y = 0.15;
  g.add(deck);
  if (pavilion) {
    const pav = createHall({ bays: 3, roofType: 'pyramid', wallH: 2.6, roofH: 1.8, columns: true });
    pav.position.y = 0.3;
    g.add(pav);
  } else {
    const hall = createHall({ bays: 4, depth: 4.5, wallH: 2.8, roofH: 1.8, columns: true });
    hall.position.y = 0.3;
    g.add(hall);
  }
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 田园/山林院落：散屋 + 疏篱 + 树木山石 ---------- */
export function createGarden(spec) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const h1 = createHall({ bays: 3, wallH: 2.5, roofH: 1.5, columns: false, wallMat: M.brick });
  h1.position.set(-1.5, 0, 0);
  const h2 = createHall({ bays: 2, wallH: 2.2, roofH: 1.3, columns: false, wallMat: M.wall });
  h2.position.set(2.2, 0, 1.6);
  h2.rotation.y = 0.4;
  g.add(h1, h2);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 西洋楼：石砌台座 + 柱廊 + 平檐（除已提供 glb 外的简化体块） ---------- */
export function createWestern(spec) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  const base = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 6), M.western);
  base.position.y = 0.6;
  g.add(base);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.0, 4.4), M.western);
  wall.position.y = 2.7;
  g.add(wall);
  // 西式柱廊
  for (let i = 0; i < 5; i++) {
    const x = -3.4 + i * 1.7;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.0, 10), M.stone);
    col.position.set(x, 2.7, 2.4);
    g.add(col);
  }
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.5, 6.4), M.western);
  cornice.position.y = 4.4;
  g.add(cornice);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 佛城（舍卫城）：方形围墙 + 城门 + 内殿 ---------- */
export function createFortress(spec = {}) {
  const g = new THREE.Group();
  const wallMat = M.brick;
  const half = 7;
  const wallH = 3.0, thick = 0.6;
  // 四面围墙
  const n = new THREE.Mesh(new THREE.BoxGeometry(half * 2, wallH, thick), wallMat);
  n.position.set(0, wallH / 2, -half);
  const s = n.clone(); s.position.z = half;
  const e = new THREE.Mesh(new THREE.BoxGeometry(thick, wallH, half * 2), wallMat);
  e.position.set(half, wallH / 2, 0);
  const w = e.clone(); w.position.x = -half;
  g.add(n, s, e, w);
  // 南墙城门缺口两侧短墙 + 门楼
  const gateL = new THREE.Mesh(new THREE.BoxGeometry(3.5, wallH, thick), wallMat);
  gateL.position.set(-3.2, wallH / 2, half);
  const gateR = gateL.clone(); gateR.position.x = 3.2;
  g.add(gateL, gateR);
  const gateRoof = new THREE.Mesh(pyramidRoofGeo(3.2, 2.4, 1.4), M.roofG);
  gateRoof.position.set(0, wallH, half);
  g.add(gateRoof);
  // 内殿
  const inner = createHall({ bays: 4, wallH: 2.6, roofH: 1.6, columns: true });
  inner.position.y = 0;
  g.add(inner);
  g.scale.setScalar(spec.scale || 0.9);
  return shadowify(g);
}

/* ---------- 卍字 / 田字水中殿：中央殿 + 四向跨廊屋 ---------- */
export function createCrossHall(spec = {}) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(13, 0.6, 13), M.stone);
  base.position.y = 0.3;
  g.add(base);
  const center = createHall({ bays: 4, wallH: 2.6, roofH: 1.6, columns: false });
  g.add(center);
  // 四向跨屋
  [[0, -4.6], [0, 4.6], [-4.6, 0], [4.6, 0]].forEach(([x, z]) => {
    const wing = createHall({ bays: 2, depth: 3.4, wallH: 2.2, roofH: 1.3, columns: false, wallMat: M.wall });
    wing.position.set(x, 0.6, z);
    g.add(wing);
  });
  g.scale.setScalar(spec.scale || 0.9);
  return shadowify(g);
}

/* ---------- 植被 ---------- */
export function makeTree(kind = 'pine', s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6), M.trunk);
  trunk.position.y = 0.7;
  g.add(trunk);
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

/* ============================================================================
 * 形制分类：依据 category 与名称/描述关键词，推断建模规格（示意级）
 * ========================================================================== */
export function classifyScene(scene) {
  const cat = scene.category || '';
  const text = (scene.name || '') + (scene.description || '');
  const roofMat = /寺|庙|祖庙|佛城|安佑|法慧|宝相|正觉/.test(cat + text) ? M.roofGr : M.roofG;

  let type = 'courtyard';
  let levels = 1;
  let bays = 5;
  let waterside = false;
  let scale = 0.9;

  if (cat === '西洋楼' || cat === '水法') {
    type = 'western'; bays = 5;
  } else if (/寺|庙|祖庙|佛城/.test(cat)) {
    type = 'temple';
  } else if (/楼阁|楼台|戏台|戏楼|藏书楼|碑林/.test(cat) || /楼|阁/.test(scene.name || '')) {
    type = 'pavilion'; levels = 2; bays = 5;
  } else if (/湖景|福海|桥亭|流杯亭|桃源/.test(cat)) {
    type = 'waterside'; waterside = true;
  } else if (/村景|山景|园林|田字殿|卍字殿/.test(cat)) {
    type = 'garden';
  } else if (/正殿|寝宫|堂|馆|书屋|书斋|书院/.test(cat)) {
    type = 'courtyard';
  } else {
    type = 'courtyard';
  }

  // 开间按身份微调
  if (cat === '正殿') bays = 7;
  else if (/寝宫|堂/.test(cat)) bays = 5;
  else if (/书院|书屋|书斋|馆/.test(cat)) bays = 4;

  return { type, bays, levels, roofMat, wallMat: M.wall, waterside, scale, watersidePavilion: /亭|榭/.test(text) };
}

/* 主入口：按规格生成建筑组 */
export function buildBuilding(scene) {
  // 特殊平面形制优先
  if (scene.id === 'sheweicheng') return createFortress();
  if (scene.id === 'wanfang' || scene.id === 'danbohingjing') return createCrossHall();
  const spec = classifyScene(scene);
  let g;
  switch (spec.type) {
    case 'pavilion': g = createPavilion({ bays: spec.bays, scale: spec.scale, roofMat: spec.roofMat }); break;
    case 'temple':   g = createTemple({ scale: spec.scale }); break;
    case 'waterside':g = createWaterside({ scale: spec.scale, pavilion: spec.watersidePavilion }); break;
    case 'garden':   g = createGarden({ scale: spec.scale }); break;
    case 'western':  g = createWestern({ scale: spec.scale }); break;
    default:         g = createCourtyard({ bays: spec.bays, scale: spec.scale, roofMat: spec.roofMat });
  }
  g.userData.sceneId = scene.id;
  return g;
}
