/* ============================================================================
 * 清代人物（逼真化重构 v2）
 *  - 普通 NPC：自然头身比、双腿+布鞋（行走摆腿）、可摆动长袍下摆、
 *    贴脸杏仁眼/眉/鼻/嘴/耳、清代瓜皮帽/官帽暖帽/侍卫红缨帽/商贩头巾/
 *    旗头/双丫髻、交领/腰带/袖口层次、袍服竖向褶皱织纹。
 *  - 主角哪吒（nezha）复用 buildings.js 的 buildNezha，动画由本文件增强版驱动。
 *  所有部件共享材质、控制 mesh 数量，依赖视锥剔除控制每帧 draw call。
 * ========================================================================== */
import * as THREE from 'three';
import { M, box, cyl, shadowify, buildNezha } from './buildings.js?v=24';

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

export function makePerson(role = 'guest') {
  const g = new THREE.Group();
  if (role === 'nezha') return buildNezha(g);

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
  [-1, 1].forEach((s) => {
    const ex = s * 0.052;
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 16, 12), EYE_W);
    w.scale.set(1.22, 0.58, 0.42);
    w.position.set(ex, 0.03, 0.134);
    head.add(w);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0162, 14, 10), IRIS);
    iris.scale.set(1, 1, 0.55);
    iris.position.set(ex, 0.029, 0.1415);
    head.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 10, 8), EYE_B);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.set(ex, 0.029, 0.1485);
    head.add(pupil);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 6, 4), EYE_HI);
    hi.position.set(ex - s * 0.004, 0.034, 0.154);
    head.add(hi);
    // 上眼睑/眼线：压住虹膜上缘，形成杏仁眼轮廓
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
  // 嘴：薄唇片，颜色柔和
  box(0.042, 0.0055, 0.009, LIP, 0, -0.073, 0.134, head);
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
  g.userData.parts = { body, head, armL, armR, legL, legR, hem };
  return shadowify(g);
}

/* ============================================================================
 * 部件级动画：走/跑（摆腿+摆臂+袍摆+起伏+重心）、蹲/跳/趴/攻击/爬行、
 * 劳作/站岗/待机。兼容无 hem 的主角哪吒。
 * ========================================================================== */
export function animatePerson(g, pose, t, dt) {
  const p = g.userData && g.userData.parts;
  if (!p) return;
  const { body, head, armL, armR, legL, legR, hem, kneeL, kneeR, footL, footR } = p;
  const dtc = (typeof dt === 'number' && dt > 0) ? dt : 0.016;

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
    const freq = run ? 10.5 : 6.2;
    const amp = run ? 0.85 : 0.5;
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
  } else {
    // 待机：呼吸起伏 + 重心轻微左右转移 + 头部张望 + 手臂微摆
    body.position.y = breathe * 0.02;
    body.position.x = Math.sin(t * 0.8) * 0.015;
    head.rotation.y = Math.sin(t * 0.7) * 0.18;
    head.rotation.x = Math.sin(t * 1.1) * 0.05;
    armL.rotation.x = breathe * 0.06;
    armR.rotation.x = -breathe * 0.06;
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
}
