import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  brick:  new THREE.MeshStandardMaterial({ color: 0x7e8588, roughness: 0.95 }),  // 青砖墙（冷灰）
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
  /* #124 历史格局树种材质（柳/松为基调，柏/槐/桃伴生，庭院花树） */
  cypress:  new THREE.MeshStandardMaterial({ color: 0x2c4a38, roughness: 0.96 }), // 侧柏/圆柏：深墨绿、柱状常绿
  locust:   new THREE.MeshStandardMaterial({ color: 0x4c7a3c, roughness: 0.95 }), // 国槐：浓绿阔冠（西洋楼骨干）
  peach:    new THREE.MeshStandardMaterial({ color: 0xe793ab, roughness: 0.95 }), // 碧桃/山桃：艳粉（桃柳相间）
  magnolia: new THREE.MeshStandardMaterial({ color: 0xf3ecdd, roughness: 0.92 }), // 玉兰：白
  crabapple:new THREE.MeshStandardMaterial({ color: 0xd86a78, roughness: 0.94 }), // 海棠：粉红
  lilac:    new THREE.MeshStandardMaterial({ color: 0x9a7cc0, roughness: 0.94 }), // 丁香：紫
  phoenix:  new THREE.MeshStandardMaterial({ color: 0x86b35c, roughness: 0.95 }), // 梧桐：浅绿大叶（碧桐书院）
  pomegranate:new THREE.MeshStandardMaterial({ color: 0x5f8a44, roughness: 0.95 }),// 石榴：深绿（庭院寓意树）
  western:new THREE.MeshStandardMaterial({ color: 0xbdb6a6, roughness: 0.85 }),
  fence:  new THREE.MeshStandardMaterial({ color: 0x6b5a3e, roughness: 1 }),
  skin:   new THREE.MeshStandardMaterial({ color: 0xd9b48c, roughness: 0.85 }),
  hat:    new THREE.MeshStandardMaterial({ color: 0x2b2622, roughness: 0.8 }),
  robeOfficial: new THREE.MeshStandardMaterial({ color: 0x3a4150, roughness: 0.9 }), // 石青官袍
  robeAttendant:new THREE.MeshStandardMaterial({ color: 0x4a5a52, roughness: 0.9 }),  // 青褐侍从
  robeLady:  new THREE.MeshStandardMaterial({ color: 0x7a4652, roughness: 0.9 }),  // 枣红旗装
  robeGuest: new THREE.MeshStandardMaterial({ color: 0x6b563e, roughness: 0.9 }),   // 褐灰游人长衫
  robeVendor:new THREE.MeshStandardMaterial({ color: 0x5c5142, roughness: 0.92 }),  // 青褐商贩短打
  robeGuard: new THREE.MeshStandardMaterial({ color: 0x2e3a48, roughness: 0.88 }),  // 藏青侍卫服
  robeChild: new THREE.MeshStandardMaterial({ color: 0xb5483a, roughness: 0.9 }),   // 朱红孩童小袄
  apron:     new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.95 }), // 白布围裙
  sashRed:   new THREE.MeshStandardMaterial({ color: 0x9e2f24, roughness: 0.85 }), // 红腰带/帽缨
  blade:     new THREE.MeshStandardMaterial({ color: 0xb9c0c4, roughness: 0.3, metalness: 0.7 }), // 腰刀刀身
  /* —— 生活陈设专用材质 —— */
  bronze:  new THREE.MeshStandardMaterial({ color: 0x7a5a34, roughness: 0.42, metalness: 0.55 }), // 铜香炉/鹤/狮
  iron:    new THREE.MeshStandardMaterial({ color: 0x3c3a36, roughness: 0.55, metalness: 0.5 }), // 铁/辘轳/炭盆
  porcelain:new THREE.MeshStandardMaterial({ color: 0xe9e3d4, roughness: 0.28, metalness: 0.05 }), // 瓷缸/花盆
  vatWater:new THREE.MeshStandardMaterial({ color: 0x27424a, roughness: 0.12, metalness: 0.25 }), // 缸内水
  poolWater:new THREE.MeshStandardMaterial({ color: 0x2f6f7a, roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.82 }), // 泮池/水池水面
  lantern: new THREE.MeshStandardMaterial({ color: 0xd23b2a, roughness: 0.5, emissive: 0x8a1c10, emissiveIntensity: 0.75 }), // 红纱宫灯
  clothRed:new THREE.MeshStandardMaterial({ color: 0xa83a2c, roughness: 0.9 }),  // 红布（轿围/幡/棚）
  clothBlue:new THREE.MeshStandardMaterial({ color: 0x33506e, roughness: 0.9 }), // 蓝布
  clothYellow:new THREE.MeshStandardMaterial({ color: 0xc79a3e, roughness: 0.9 }), // 黄布
  clothWhite:new THREE.MeshStandardMaterial({ color: 0xe6ddc8, roughness: 0.95 }), // 白布/幡
  straw:   new THREE.MeshStandardMaterial({ color: 0xb39a5e, roughness: 1 }),   // 草囤/筐/帘
  grain:   new THREE.MeshStandardMaterial({ color: 0xd8c07a, roughness: 1 }),   // 粮/谷
  flowerR: new THREE.MeshStandardMaterial({ color: 0xd9534f, roughness: 0.8 }), // 红花
  flowerY: new THREE.MeshStandardMaterial({ color: 0xe3c64b, roughness: 0.8 }),  // 黄花
  flowerP: new THREE.MeshStandardMaterial({ color: 0xe79ab0, roughness: 0.8 }), // 粉花
  darkWood:new THREE.MeshStandardMaterial({ color: 0x3f2c1e, roughness: 0.85 })  // 深色木器（桌椅/摊架）
};

// 屋顶双面渲染，避免檐下仰视与山面发黑
[M.roofG, M.roofGr, M.roofY, M.roofB, M.roofBr].forEach((m) => { m.side = THREE.DoubleSide; });

/* ============================================================================
 * 程序化 Canvas 纹理（零外部资源，全园共享复用；UV 按世界尺度铺设）
 * ========================================================================== */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* 筒瓦垄：中性明暗（近白底 + 垄沟暗/垄脊亮），与各屋顶基色相乘，一套纹理通用 */
const roofTileTex = canvasTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#f3f3ee'; ctx.fillRect(0, 0, w, h);
  const cols = 4, cw = w / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * cw;
    const g = ctx.createLinearGradient(x, 0, x + cw, 0);
    g.addColorStop(0.00, '#a6a69e');
    g.addColorStop(0.18, '#dcdcd4');
    g.addColorStop(0.50, '#fdfdf8');
    g.addColorStop(0.82, '#d2d2ca');
    g.addColorStop(1.00, '#9c9c94');
    ctx.fillStyle = g; ctx.fillRect(x, 0, cw, h);
  }
  // 横向瓦当搭接缝（上下边缘各一道，保证平铺连续）
  for (let y = 0; y <= h; y += 64) {
    ctx.strokeStyle = 'rgba(70,70,64,0.42)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, y + 1.5); ctx.lineTo(w, y + 1.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, y + 5); ctx.lineTo(w, y + 5); ctx.stroke();
  }
});

/* 旋子彩画梁枋：青绿底 + 朱红/金线 + 枋心团花（横向连续，拉伸后仍为彩画带） */
const caihuaTex = canvasTex(512, 128, (ctx, w, h) => {
  ctx.fillStyle = '#27604f'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c9a35c'; ctx.fillRect(0, 0, w, 10); ctx.fillRect(0, h - 10, w, 10);
  ctx.fillStyle = '#7a2e22'; ctx.fillRect(0, 10, w, 6); ctx.fillRect(0, h - 16, w, 6);
  const units = 4, uw = w / units;
  for (let i = 0; i < units; i++) {
    const cx = i * uw + uw / 2, cy = h / 2;
    ctx.fillStyle = '#1f3f57';
    rr(ctx, cx - uw * 0.32, cy - 26, uw * 0.64, 52, 8); ctx.fill();
    ctx.strokeStyle = '#d8b86a'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#d8b86a';
    ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a2e22';
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d8b86a'; ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * uw * 0.30, cy, 12, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5);
      ctx.stroke();
    }
  }
});

/* 檐下斗拱带：暗底 + 连续栌斗/拱/昂剪影（青绿朱红金） */
const dougongTex = canvasTex(512, 96, (ctx, w, h) => {
  ctx.fillStyle = '#241a14'; ctx.fillRect(0, 0, w, h);
  const n = 10, uw = w / n;
  for (let i = 0; i < n; i++) {
    const cx = i * uw + uw / 2;
    ctx.fillStyle = '#8a3327'; // 栌斗
    ctx.beginPath();
    ctx.moveTo(cx - 10, h - 6); ctx.lineTo(cx + 10, h - 6);
    ctx.lineTo(cx + 7, h - 24); ctx.lineTo(cx - 7, h - 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2f6b5e'; ctx.fillRect(cx - uw * 0.36, h - 33, uw * 0.72, 10); // 拱
    ctx.fillStyle = '#c9a35c';
    ctx.fillRect(cx - uw * 0.36, h - 33, 6, 10); ctx.fillRect(cx + uw * 0.36 - 6, h - 33, 6, 10);
    ctx.fillStyle = '#8a3327'; ctx.fillRect(cx - uw * 0.27, h - 47, uw * 0.54, 9);
    ctx.fillStyle = '#c9a35c';
    ctx.fillRect(cx - uw * 0.27, h - 47, 5, 9); ctx.fillRect(cx + uw * 0.27 - 5, h - 47, 5, 9);
    ctx.strokeStyle = '#c9a35c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 3, h - 47); ctx.lineTo(cx - 13, h - 62); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 3, h - 47); ctx.lineTo(cx + 13, h - 62); ctx.stroke();
  }
});

/* 汉白玉/青石肌理：近白中性底 + 细噪点 + 浅云纹，与石材基色相乘 */
const stoneTex = canvasTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#f1efe8'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const g = 175 + (Math.random() * 60 | 0);
    ctx.fillStyle = `rgba(${g},${g - 4},${g - 12},${0.08 + Math.random() * 0.12})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
  }
  ctx.strokeStyle = 'rgba(150,142,124,0.22)'; ctx.lineWidth = 2;
  for (let k = 0; k < 5; k++) {
    const y = 32 + k * 48;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const yy = y + Math.sin(x / 22 + k) * 7;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
});

// 屋顶瓦垄（map + 凹凸），石材肌理；彩画/斗拱为独立材质（自带完整配色）
[M.roofG, M.roofGr, M.roofY, M.roofB, M.roofBr].forEach((m) => {
  m.map = roofTileTex; m.bumpMap = roofTileTex; m.bumpScale = 0.05; m.needsUpdate = true;
});
[M.stone, M.stoneDk].forEach((m) => {
  m.map = stoneTex; m.bumpMap = stoneTex; m.bumpScale = 0.02; m.needsUpdate = true;
});
M.caihua = new THREE.MeshStandardMaterial({ map: caihuaTex, roughness: 0.72 });
M.dougong = new THREE.MeshStandardMaterial({ map: dougongTex, roughness: 0.82 });

/* ---- 自然物肌理（近白中性底 × 材质基色，一套纹理通用；零外部资源） ---- */
// 树皮：纵向裂纹 + 细噪点
const barkTex = canvasTex(128, 256, (ctx, w, h) => {
  ctx.fillStyle = '#f4f0e6'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 48; i++) {
    const x = Math.random() * w;
    ctx.strokeStyle = `rgba(74,54,34,${0.12 + Math.random() * 0.22})`;
    ctx.lineWidth = 1 + Math.random() * 2.4;
    ctx.beginPath(); ctx.moveTo(x, 0);
    for (let y = 0; y <= h; y += 16) ctx.lineTo(x + Math.sin(y / 22 + i) * 4 + (Math.random() - 0.5) * 3, y);
    ctx.stroke();
  }
  for (let i = 0; i < 1100; i++) {
    const g = 150 + (Math.random() * 70 | 0);
    ctx.fillStyle = `rgba(${g},${g - 12},${g - 26},0.10)`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.4, 2.4);
  }
});
barkTex.repeat.set(1, 2);

// 树叶：斑驳叶簇（中性灰绿，与松/柳/桐/花树基色相乘）
const leafTex = canvasTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#f4f6ee'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const g = 150 + (Math.random() * 80 | 0);
    ctx.fillStyle = `rgba(${g - 10},${g + 6},${g - 20},${0.10 + Math.random() * 0.16})`;
    ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.6, 0, 6.283); ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 10 + Math.random() * 22;
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(90,110,70,0.16)');
    grd.addColorStop(1, 'rgba(90,110,70,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
});
leafTex.repeat.set(2, 2);

// 岩石：灰褐斑驳 + 裂纹 + 少量苔藓
const rockTex = canvasTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#f1ede3'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 3200; i++) {
    const g = 140 + (Math.random() * 80 | 0);
    ctx.fillStyle = `rgba(${g},${g - 6},${g - 16},${0.08 + Math.random() * 0.16})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
  }
  ctx.strokeStyle = 'rgba(80,72,60,0.28)'; ctx.lineWidth = 1.6;
  for (let k = 0; k < 9; k++) {
    let x = Math.random() * w, y = Math.random() * h;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (Math.random() - 0.5) * 46; y += (Math.random() - 0.5) * 46; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 20;
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(96,120,64,0.20)');
    grd.addColorStop(1, 'rgba(96,120,64,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
});
rockTex.repeat.set(1, 1);

[M.trunk].forEach((m) => { m.map = barkTex; m.bumpMap = barkTex; m.bumpScale = 0.04; m.needsUpdate = true; });
[M.pine, M.willow, M.plane, M.blossom].forEach((m) => { m.map = leafTex; m.needsUpdate = true; });
[M.rock, M.rockBank].forEach((m) => { m.map = rockTex; m.bumpMap = rockTex; m.bumpScale = 0.03; m.needsUpdate = true; });

/* ============================================================================
 * 第七轮 #107：建筑 PBR 程序化纹理（颜色 + 粗糙度 + 凹凸）
 * 设计原则：
 *  - 颜色图一律“近白中性底 × 材质基色”，与 M 中既有 color 相乘，一套纹理全园复用；
 *  - 粗糙度/凹凸图为线性数据贴图（NoColorSpace），不做 sRGB；
 *  - 砖缝/石板缝等硬图案在一张纹理内排布足够多的砖/板，BoxGeometry 每面 0..1 UV
 *    也能呈现成比例的缝格；噪点/木纹/灰泥类为尺度宽容纹理，任意 UV 拉伸都自然；
 *  - 全部零外部资源、Canvas 生成、RepeatWrapping、各向异性拉满。
 * ========================================================================== */
function dataTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t; // 默认 NoColorSpace，作为 roughness/bump 数据贴图
}
function grayNoise(ctx, w, h, base, amp, dots = 2600) {
  ctx.fillStyle = `rgb(${base},${base},${base})`; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < dots; i++) {
    const g = Math.max(0, Math.min(255, base + (Math.random() - 0.5) * 2 * amp | 0));
    ctx.fillStyle = `rgba(${g},${g},${g},0.5)`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

/* 白粉墙灰泥：近白灰泥底 + 细颗粒 + 竖向雨痕 + 底部返潮泛灰（颜色图） */
const plasterTex = canvasTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#f6f3ea'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 3400; i++) {
    const g = 205 + (Math.random() * 45 | 0);
    ctx.fillStyle = `rgba(${g},${g - 3},${g - 12},${0.05 + Math.random() * 0.1})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
  }
  for (let i = 0; i < 22; i++) { // 竖向雨痕
    const x = Math.random() * w, len = 40 + Math.random() * 150, y0 = Math.random() * h * 0.5;
    const grd = ctx.createLinearGradient(0, y0, 0, y0 + len);
    grd.addColorStop(0, 'rgba(120,112,96,0.10)'); grd.addColorStop(1, 'rgba(120,112,96,0)');
    ctx.fillStyle = grd; ctx.fillRect(x, y0, 1 + Math.random() * 2.4, len);
  }
  const bg = ctx.createLinearGradient(0, h * 0.72, 0, h); // 墙脚返潮
  bg.addColorStop(0, 'rgba(120,110,92,0)'); bg.addColorStop(1, 'rgba(110,100,82,0.20)');
  ctx.fillStyle = bg; ctx.fillRect(0, h * 0.72, w, h * 0.28);
});
const plasterRough = dataTex(256, 256, (ctx, w, h) => grayNoise(ctx, w, h, 232, 16, 3000));
const plasterBump = dataTex(256, 256, (ctx, w, h) => grayNoise(ctx, w, h, 128, 40, 3600));

/* 青砖墙：错缝砖行（颜色图，近白砖面 × 青灰基色，深灰砂浆缝） */
const brickTex = canvasTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#aeb6b8'; ctx.fillRect(0, 0, w, h); // 青灰砂浆缝底色
  const rows = 10, bh = h / rows, cols = 5, bw = w / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) ? bw / 2 : 0;
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + off, y = r * bh;
      const v = 226 + (Math.random() * 22 | 0);
      ctx.fillStyle = `rgb(${v - 2},${v},${v + 3})`; // 冷灰砖面
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      for (let k = 0; k < 10; k++) { // 砖面轻微色差与颗粒
        const g = v - 20 + (Math.random() * 30 | 0);
        ctx.fillStyle = `rgba(${g},${g - 4},${g - 12},0.18)`;
        ctx.fillRect(x + 3 + Math.random() * (bw - 8), y + 3 + Math.random() * (bh - 8), 2, 2);
      }
    }
  }
});
const brickRough = dataTex(256, 256, (ctx, w, h) => {
  grayNoise(ctx, w, h, 224, 14, 2600);
  ctx.strokeStyle = 'rgb(250,250,250)'; ctx.lineWidth = 3; // 砂浆缝更糙（亮=高糙）
  const rows = 10, bh = h / rows, cols = 5, bw = w / cols;
  for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(w, r * bh); ctx.stroke(); }
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) ? bw / 2 : 0;
    for (let c = -1; c <= cols; c++) { const x = c * bw + off; ctx.beginPath(); ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh); ctx.stroke(); }
  }
});
const brickBump = dataTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = 'rgb(150,150,150)'; ctx.fillRect(0, 0, w, h); // 砖面中灰
  ctx.strokeStyle = 'rgb(40,40,40)'; ctx.lineWidth = 4;          // 缝凹（暗=低高度）
  const rows = 10, bh = h / rows, cols = 5, bw = w / cols;
  for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(w, r * bh); ctx.stroke(); }
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) ? bw / 2 : 0;
    for (let c = -1; c <= cols; c++) { const x = c * bw + off; ctx.beginPath(); ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh); ctx.stroke(); }
  }
});

/* 朱漆木纹：竖向细木纹 + 漆面微光（颜色图，近白木底 × 朱红基色） */
const woodGrainTex = canvasTex(128, 256, (ctx, w, h) => {
  ctx.fillStyle = '#f3ece2'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * w;
    ctx.strokeStyle = `rgba(120,52,38,${0.08 + Math.random() * 0.16})`;
    ctx.lineWidth = 0.8 + Math.random() * 2;
    ctx.beginPath(); ctx.moveTo(x, 0);
    for (let y = 0; y <= h; y += 14) ctx.lineTo(x + Math.sin(y / 20 + i) * 3 + (Math.random() - 0.5) * 2, y);
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) { // 木节
    const x = Math.random() * w, y = Math.random() * h;
    ctx.strokeStyle = 'rgba(96,40,28,0.22)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(x, y, 3 + Math.random() * 3, 7 + Math.random() * 6, 0, 0, 6.283); ctx.stroke();
  }
});
const woodRough = dataTex(128, 256, (ctx, w, h) => {
  grayNoise(ctx, w, h, 205, 22, 1800); // 漆面中等偏糙，木纹处略糙
  for (let i = 0; i < 30; i++) {
    const x = Math.random() * w;
    ctx.strokeStyle = 'rgba(235,235,235,0.5)'; ctx.lineWidth = 1 + Math.random() * 1.6;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (Math.random() - 0.5) * 6, h); ctx.stroke();
  }
});
const woodBump = dataTex(128, 256, (ctx, w, h) => {
  ctx.fillStyle = 'rgb(128,128,128)'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * w;
    const g = 90 + (Math.random() * 40 | 0);
    ctx.strokeStyle = `rgba(${g},${g},${g},0.6)`;
    ctx.lineWidth = 0.8 + Math.random() * 1.6;
    ctx.beginPath(); ctx.moveTo(x, 0);
    for (let y = 0; y <= h; y += 16) ctx.lineTo(x + Math.sin(y / 22 + i) * 3, y);
    ctx.stroke();
  }
});

/* 铺地石板：错缝大板 + 板缝 + 石面颗粒（颜色图） */
const slabTex = canvasTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#a8a294'; ctx.fillRect(0, 0, w, h); // 板缝底色
  const rows = 4, bh = h / rows, cols = 3, bw = w / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) ? bw / 2 : 0;
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + off, y = r * bh;
      const v = 224 + (Math.random() * 18 | 0);
      ctx.fillStyle = `rgb(${v},${v - 4},${v - 14})`;
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      for (let k = 0; k < 26; k++) {
        const g = v - 24 + (Math.random() * 34 | 0);
        ctx.fillStyle = `rgba(${g},${g - 4},${g - 12},0.16)`;
        ctx.fillRect(x + 4 + Math.random() * (bw - 10), y + 4 + Math.random() * (bh - 10), 1.8, 1.8);
      }
    }
  }
});
const slabRough = dataTex(256, 256, (ctx, w, h) => {
  grayNoise(ctx, w, h, 230, 14, 3000);
  ctx.strokeStyle = 'rgb(252,252,252)'; ctx.lineWidth = 4;
  const rows = 4, bh = h / rows, cols = 3, bw = w / cols;
  for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(w, r * bh); ctx.stroke(); }
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) ? bw / 2 : 0;
    for (let c = -1; c <= cols; c++) { const x = c * bw + off; ctx.beginPath(); ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh); ctx.stroke(); }
  }
});
const slabBump = dataTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = 'rgb(150,150,150)'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgb(36,36,36)'; ctx.lineWidth = 5;
  const rows = 4, bh = h / rows, cols = 3, bw = w / cols;
  for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(w, r * bh); ctx.stroke(); }
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) ? bw / 2 : 0;
    for (let c = -1; c <= cols; c++) { const x = c * bw + off; ctx.beginPath(); ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh); ctx.stroke(); }
  }
});

/* 鎏金：暗金斑驳 + 细微锤揲（颜色图，近白金底 × 鎏金基色） */
const goldTex = canvasTex(128, 128, (ctx, w, h) => {
  ctx.fillStyle = '#f2e6c4'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) {
    const g = 200 + (Math.random() * 55 | 0);
    ctx.fillStyle = `rgba(${g},${g - 24},${g - 70},${0.06 + Math.random() * 0.12})`;
    ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 0.8 + Math.random() * 2.2, 0, 6.283); ctx.fill();
  }
});
const goldRough = dataTex(128, 128, (ctx, w, h) => grayNoise(ctx, w, h, 150, 40, 1600)); // 金属面偏光滑，斑驳处略糙

/* 通用石材粗糙度（台基/驳岸） */
const stoneRough = dataTex(256, 256, (ctx, w, h) => grayNoise(ctx, w, h, 236, 12, 3200));
/* 瓦垄粗糙度：垄沟略糙、垄脊略光（与 roofTileTex 同构，纵向条带） */
const roofRough = dataTex(256, 256, (ctx, w, h) => {
  ctx.fillStyle = 'rgb(214,214,214)'; ctx.fillRect(0, 0, w, h);
  const cols = 4, cw = w / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * cw;
    const g = ctx.createLinearGradient(x, 0, x + cw, 0);
    g.addColorStop(0, 'rgb(246,246,246)'); g.addColorStop(0.5, 'rgb(196,196,196)'); g.addColorStop(1, 'rgb(246,246,246)');
    ctx.fillStyle = g; ctx.fillRect(x, 0, cw, h);
  }
  for (let i = 0; i < 1400; i++) { const v = 190 + (Math.random() * 50 | 0); ctx.fillStyle = `rgba(${v},${v},${v},0.4)`; ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
});

/* —— 挂载到共享材质（map 颜色 / roughnessMap / bumpMap / envMapIntensity） —— */
function applyPBR(mat, { map, rough, bump, bumpScale = 0.02, env = 0.6 } = {}) {
  if (map) mat.map = map;
  if (rough) { mat.roughnessMap = rough; mat.roughness = 1.0; } // 粗糙度由贴图绿通道决定
  if (bump) { mat.bumpMap = bump; mat.bumpScale = bumpScale; }
  mat.envMapIntensity = env;
  mat.needsUpdate = true;
}
applyPBR(M.wall,   { map: plasterTex, rough: plasterRough, bump: plasterBump, bumpScale: 0.012, env: 0.45 });
applyPBR(M.brick,  { map: brickTex,   rough: brickRough,   bump: brickBump,   bumpScale: 0.03,  env: 0.4 });
applyPBR(M.wood,   { map: woodGrainTex, rough: woodRough, bump: woodBump, bumpScale: 0.018, env: 0.75 });
applyPBR(M.woodDk, { map: woodGrainTex, rough: woodRough, bump: woodBump, bumpScale: 0.018, env: 0.6 });
applyPBR(M.door,   { map: woodGrainTex, rough: woodRough, bump: woodBump, bumpScale: 0.016, env: 0.55 });
applyPBR(M.path,   { map: slabTex, rough: slabRough, bump: slabBump, bumpScale: 0.025, env: 0.4 });
applyPBR(M.gold,   { map: goldTex, rough: goldRough, bump: goldTex, bumpScale: 0.01, env: 1.25 });
M.gold.metalness = 0.62; M.gold.roughness = 1.0; // 由 goldRough 决定（金属反射更强）
applyPBR(M.stone,    { rough: stoneRough, bump: stoneTex, bumpScale: 0.02, env: 0.45 });
applyPBR(M.stoneDk,  { rough: stoneRough, bump: stoneTex, bumpScale: 0.02, env: 0.4 });
applyPBR(M.rock,     { rough: stoneRough, env: 0.35 });
applyPBR(M.rockBank, { rough: stoneRough, env: 0.35 });
[M.roofG, M.roofGr, M.roofY, M.roofB, M.roofBr].forEach((m) => applyPBR(m, { rough: roofRough, env: 0.55 }));
applyPBR(M.porcelain, { env: 1.05 }); M.porcelain.roughness = 0.24;
applyPBR(M.bronze, { env: 1.15 }); M.bronze.metalness = 0.72; M.bronze.roughness = 0.4;
applyPBR(M.iron, { env: 0.9 }); M.iron.metalness = 0.55;
applyPBR(M.western, { rough: stoneRough, bump: stoneTex, bumpScale: 0.02, env: 0.5 });
applyPBR(M.fence, { map: woodGrainTex, rough: woodRough, bump: woodBump, bumpScale: 0.012, env: 0.4 });
// 硬图案纹理按米制尺度平铺（box() 读取 userData.uvTile）：
// 青砖 5列×10行/tile≈2.1×1.1m → 单砖约 0.42×0.11m；石板 3列×4行/tile≈2.4×2.4m → 单板约 0.8×0.6m
M.brick.userData.uvTile = [2.1, 1.1];
M.path.userData.uvTile = [2.4, 2.4];

// 供 tour 等页面复用的自然物纹理（同一 CanvasTexture 单例，避免重复生成）
export const natureTextures = { bark: barkTex, leaf: leafTex, rock: rockTex };

/* 匾额：黑底金边金字，按字数自适应字号；画布 640×200（3.2:1），mesh 同比例，文字不变形 */
export function makePlaque(text, width = 2.0) {
  const g = new THREE.Group();
  const CW = 640, CH = 200;
  const c = document.createElement('canvas');
  c.width = CW; c.height = CH;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#17110c'; ctx.fillRect(0, 0, CW, CH);
  ctx.strokeStyle = '#c9a35c'; ctx.lineWidth = 14; ctx.strokeRect(14, 14, CW - 28, CH - 28);
  ctx.lineWidth = 3; ctx.strokeRect(34, 34, CW - 68, CH - 68);
  const len = (text || '').length;
  const fs = len <= 3 ? 132 : len <= 4 ? 108 : len <= 5 ? 88 : len <= 6 ? 72 : 60;
  ctx.fillStyle = '#e9c978';
  ctx.font = `bold ${fs}px "KaiTi","STKaiti","Kaiti SC","SimSun","Noto Serif CJK SC",serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  ctx.fillText(text || '', CW / 2, CH / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const h = width * (CH / CW);
  const board = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.03), M.woodDk);
  g.add(board);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.96, h * 0.9),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.08 })
  );
  face.position.z = 0.018;
  g.add(face);
  return g;
}

/* 待挂匾名：buildBuilding 每个场景开始时写入，由该场景第一个够规格的主殿消费一次 */
let pendingPlaqueName = '';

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

/* #107 按世界尺寸重排 BoxGeometry 每面 UV，使硬图案纹理（青砖/石板）以固定米制尺度平铺，
   避免长墙/大台基上纹理被拉伸成巨砖。6 面顺序同 three.js BoxGeometry：px,nx,py,ny,pz,nz，每面 4 顶点。 */
function scaleBoxUV(mesh, w, h, d, tileW, tileH) {
  const uv = mesh.geometry.attributes.uv;
  if (!uv) return;
  const faceDim = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const su = faceDim[f][0] / tileW, sv = faceDim[f][1] / tileH;
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
}
function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  // 材质可通过 userData.uvTile=[米宽,米高] 指定硬图案纹理的世界平铺尺度
  if (mat && mat.userData && mat.userData.uvTile) {
    const tw = mat.userData.uvTile[0], th = mat.userData.uvTile[1];
    scaleBoxUV(m, w, h, d, tw, th);
  }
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

/* 一段台明石栏杆：望柱（带方斗柱头+宝珠座）+ 栏板，沿 (x1,z1)->(x2,z2) 铺设。
   全部构件按材质合并为单个 mesh，避免全园数千根望柱产生大量 draw call。 */
function railRun(parent, x1, z1, x2, z2, y, mat) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(1, Math.round(len / 1.3));
  const ang = Math.atan2(z2 - z1, x2 - x1);
  const geos = [];
  const pushBox = (w, h, d, x, yy, z, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, yy, z), q, new THREE.Vector3(1, 1, 1)));
    geos.push(g);
  };
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
    pushBox(0.18, 0.7, 0.18, x, y + 0.35, z);   // 望柱身
    pushBox(0.28, 0.12, 0.28, x, y + 0.76, z);  // 柱头方斗
    pushBox(0.2, 0.1, 0.2, x, y + 0.87, z);     // 柱头宝珠座
  }
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    pushBox(len / n - 0.18, 0.42, 0.12, x1 + (x2 - x1) * t, y + 0.3, z1 + (z2 - z1) * t, -ang);
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, mat);
  parent.add(mesh);
  return mesh;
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

/* ---------- 四坡 / 歇山式屋顶几何（底面矩形 + 顶部一条正脊） ----------
   非索引几何，逐三角形按坡面投影 UV：u 沿檐口横向（瓦垄排列方向），
   v 沿坡向（檐口→脊），UV 以世界尺度铺设，配合 roofTileTex 形成等距筒瓦垄。 */
const ROOF_TILE = 1.12; // 一个纹理单元对应的世界长度（纹理内含 4 垄）
function hipRoofGeo(w, d, h, ridge) {
  const A = [-w / 2, 0, -d / 2], B = [w / 2, 0, -d / 2];
  const C = [w / 2, 0, d / 2],  D = [-w / 2, 0, d / 2];
  const E = [-ridge / 2, h, 0], F = [ridge / 2, h, 0];
  const Lf = Math.hypot(h, d / 2);
  const Ls = Math.hypot(h, (w - ridge) / 2);
  const uvBack  = (p) => [p[0] / ROOF_TILE, ((p[2] + d / 2) / (d / 2)) * Lf / ROOF_TILE];
  const uvFront = (p) => [p[0] / ROOF_TILE, ((d / 2 - p[2]) / (d / 2)) * Lf / ROOF_TILE];
  const uvLeft  = (p) => [p[2] / ROOF_TILE, ((p[0] + w / 2) / (w / 2 - ridge / 2)) * Ls / ROOF_TILE];
  const uvRight = (p) => [p[2] / ROOF_TILE, ((w / 2 - p[0]) / (w / 2 - ridge / 2)) * Ls / ROOF_TILE];
  const tris = [
    { v: [A, B, F], uv: uvBack }, { v: [A, F, E], uv: uvBack },  // z=-d/2 后坡
    { v: [C, D, E], uv: uvFront }, { v: [C, E, F], uv: uvFront }, // z=+d/2 前坡
    { v: [A, E, D], uv: uvLeft },                                 // 左山
    { v: [B, C, F], uv: uvRight }                                 // 右山
  ];
  const pos = [], uvs = [];
  tris.forEach((t) => t.v.forEach((p) => {
    pos.push(p[0], p[1], p[2]);
    const uv = t.uv(p);
    uvs.push(uv[0], uv[1]);
  }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/* 攒尖顶（亭） */
function pyramidRoofGeo(w, d, h) {
  const A = [-w / 2, 0, -d / 2], B = [w / 2, 0, -d / 2];
  const C = [w / 2, 0, d / 2],  D = [-w / 2, 0, d / 2];
  const P = [0, h, 0];
  const Lf = Math.hypot(h, d / 2);
  const Ls = Math.hypot(h, w / 2);
  const uvBack  = (p) => [p[0] / ROOF_TILE, ((p[2] + d / 2) / (d / 2)) * Lf / ROOF_TILE];
  const uvFront = (p) => [p[0] / ROOF_TILE, ((d / 2 - p[2]) / (d / 2)) * Lf / ROOF_TILE];
  const uvLeft  = (p) => [p[2] / ROOF_TILE, ((p[0] + w / 2) / (w / 2)) * Ls / ROOF_TILE];
  const uvRight = (p) => [p[2] / ROOF_TILE, ((w / 2 - p[0]) / (w / 2)) * Ls / ROOF_TILE];
  const tris = [
    { v: [A, B, P], uv: uvBack },
    { v: [B, C, P], uv: uvRight },
    { v: [C, D, P], uv: uvFront },
    { v: [D, A, P], uv: uvLeft }
  ];
  const pos = [], uvs = [];
  tris.forEach((t) => t.v.forEach((p) => {
    pos.push(p[0], p[1], p[2]);
    const uv = t.uv(p);
    uvs.push(uv[0], uv[1]);
  }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/* ============================================================================
 * 单体殿身：台基 + 墙体 + 前檐柱列 + 格扇门窗 + 屋顶（可重檐）
 * ========================================================================== */
export function createHall(opts = {}) {
  let {
    bays = 5, depth = 5, wallH = 3.6, roofH = 2.2,
    roofMat = M.roofG, wallMat = M.wall, scale = 1,
    roofType = 'hip', columns = true, doubleEave = false, plinth = true,
    backDoor = false, name = null
  } = opts;

  const g = new THREE.Group();
  const w = bays * 1.7 + 1.6;
  const d = depth;
  const plinthH = plinth ? 0.8 : 0;

  // 重檐大殿拉高墙身，给“下层门窗 → 腰檐 → 上层檐墙/斗拱 → 大屋顶”留出真实层次，避免腰檐压门、穿柱
  if (doubleEave && wallH < 4.6) wallH = 4.8;
  const Y0 = plinthH + wallH;
  const doorTop0 = plinthH + wallH * 0.73;
  const lowRoofH = doubleEave ? 0.55 : 0;
  const eaveLow = doubleEave ? doorTop0 + 0.16 : 0;      // 腰檐檐口高度（门顶之上）
  const hdL = (d + 1.6) / 2;
  const zCol = d / 2 - 0.5;                               // 前檐柱列 z
  const slopeCol = doubleEave
    ? eaveLow + lowRoofH * Math.max(0, (hdL - zCol) / hdL) // 腰檐坡面在柱位处高度
    : Y0;
  const colTop = doubleEave ? slopeCol - 0.06 : Y0;       // 柱顶略低于坡面，不穿腰檐
  const colH = Math.max(0.6, colTop - plinthH);
  // 脊饰材质：琉璃瓦顶用金色剪边，腰檐与大屋顶共用
  const ridgeMat = (roofMat === M.roofY || roofMat === M.roofGr || roofMat === M.roofB) ? M.gold : roofMat;

  // 匾额名：显式 name 优先；否则消费当前场景待挂名（仅第一个够规格的主殿，配殿/角楼/村屋不挂）
  let plaqueName = name;
  if (plaqueName === null || plaqueName === undefined) {
    if (pendingPlaqueName && bays >= 3 && wallH >= 2.3) {
      plaqueName = pendingPlaqueName;
      pendingPlaqueName = '';
    } else {
      plaqueName = '';
    }
  }

  // 两层石台基：下层驳岸石 + 上层台明（高出水线，柱脚立于台明）
  if (plinth) {
    box(w + 1.6, 0.35, d + 1.6, M.stoneDk, 0, 0.175, 0, g);
    box(w + 1.2, 0.45, d + 1.2, M.stone, 0, 0.35 + 0.225, 0, g);
    // 正面两级台阶
    box(3.2, 0.28, 1.1, M.stone, 0, 0.14, d / 2 + 0.9, g);
    box(2.4, 0.28, 0.8, M.stone, 0, 0.42, d / 2 + 0.55, g);
    // 穿堂宫门：背面同样两级台阶
    if (backDoor) {
      box(3.2, 0.28, 1.1, M.stone, 0, 0.14, -d / 2 - 0.9, g);
      box(2.4, 0.28, 0.8, M.stone, 0, 0.42, -d / 2 - 0.55, g);
    }
    // 台明四周石栏杆（正面留台阶口；穿堂门背面也留口）
    if (columns) {
      const RW = (w + 1.2) / 2, RD = (d + 1.2) / 2;
      railRun(g, -RW, RD, -1.6, RD, plinthH, M.stone);
      railRun(g, 1.6, RD, RW, RD, plinthH, M.stone);
      if (backDoor) {
        railRun(g, -RW, -RD, -1.6, -RD, plinthH, M.stone);
        railRun(g, 1.6, -RD, RW, -RD, plinthH, M.stone);
      } else {
        railRun(g, -RW, -RD, RW, -RD, plinthH, M.stone);
      }
      railRun(g, -RW, -RD, -RW, RD, plinthH, M.stone);
      railRun(g, RW, -RD, RW, RD, plinthH, M.stone);
    }
  }

  // 殿身墙
  box(w, wallH, d - 1.2, wallMat, 0, plinthH + wallH / 2, 0, g);

  // 前檐柱列 + 柱础（穿堂宫门背面同样一列）
  if (columns) {
    const n = bays + 1;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / (n - 1)) * i;
      cyl(0.22, 0.24, 0.14, M.stoneDk, x, plinthH + 0.07, d / 2 - 0.5, g, 10); // 柱础
      cyl(0.16, 0.18, colH, M.wood, x, plinthH + colH / 2, d / 2 - 0.5, g);    // 重檐时柱止于腰檐下
      if (backDoor) {
        cyl(0.22, 0.24, 0.14, M.stoneDk, x, plinthH + 0.07, -d / 2 + 0.5, g, 10);
        cyl(0.16, 0.18, colH, M.wood, x, plinthH + colH / 2, -d / 2 + 0.5, g);
      }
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
  // 穿堂宫门背面：中央门板 + 中缝/横闩（与正面对称，形成前后贯通的门道）
  if (backDoor) {
    const zb = -(d - 1.2) / 2 - 0.02;
    box(w * 0.24, wallH * 0.66, 0.12, M.woodDk, 0, plinthH + wallH * 0.4, zb, g);
    box(0.06, doorH, 0.06, M.wood, 0, doorY, zb - 0.06, g);
    [-1, 1].forEach((s) => box(doorW, 0.06, 0.06, M.wood, 0, doorY + s * doorH * 0.25, zb - 0.06, g));
  }
  // 檐下分层：四面旋子彩画额枋 + 出挑斗拱带 + 檐口板（薄构件分层，避免实心大盒与匾额穿插）
  box(w + 0.4, 0.22, 0.2, M.caihua, 0, Y0 - 0.17,  d / 2 - 0.5, g);
  box(w + 0.4, 0.22, 0.2, M.caihua, 0, Y0 - 0.17, -d / 2 + 0.5, g);
  box(0.2, 0.22, d - 0.6, M.caihua,  w / 2 - 0.5, Y0 - 0.17, 0, g);
  box(0.2, 0.22, d - 0.6, M.caihua, -w / 2 + 0.5, Y0 - 0.17, 0, g);
  box(w + 0.8, 0.2, 0.16, M.dougong, 0, Y0 - 0.37,  d / 2 - 0.36, g);
  box(w + 0.8, 0.2, 0.16, M.dougong, 0, Y0 - 0.37, -d / 2 + 0.36, g);
  box(0.16, 0.2, d + 0.2, M.dougong,  w / 2 - 0.36, Y0 - 0.37, 0, g);
  box(0.16, 0.2, d + 0.2, M.dougong, -w / 2 + 0.36, Y0 - 0.37, 0, g);
  box(w + 1.2, 0.1, d + 1.2, M.stone, 0, Y0 - 0.02, 0, g);
  // 匾额：单檐嵌在明间门顶与斗拱带之间；重檐挂在上层檐墙（腰檐坡面之上、斗拱之下）。
  // 均按可用高度反推宽度，空间不足则收窄，绝不与檐口/斗拱穿插。
  if (plaqueName) {
    let yLo, yHi, zP;
    if (doubleEave) {
      zP = d / 2 - 0.42;
      const slopeAt = eaveLow + lowRoofH * Math.max(0, (hdL - zP) / hdL); // 腰檐坡面在匾 z 处高度
      yLo = slopeAt + 0.06;
      yHi = Y0 - 0.47; // 上层斗拱带下沿
    } else {
      yLo = plinthH + wallH * 0.73; // 与门板/棂条顶一致
      yHi = Y0 - 0.47;               // 斗拱带下沿
      zP = d / 2 - 0.40;
    }
    const avail = yHi - yLo;
    if (avail >= 0.22) {
      let pw = Math.min(1.9, Math.max(1.4, (w / bays) * 0.92));
      const maxByH = (avail * 0.92) / (200 / 640); // 高度约束反推最大宽度
      pw = Math.min(pw, maxByH);
      if (pw >= 0.9) {
        const plaque = makePlaque(plaqueName, pw);
        plaque.position.set(0, (yLo + yHi) / 2, zP);
        g.add(plaque);
      }
    }
  }

  // 重檐：墙身中部一圈披檐（扁坡 + 四角起翘蹲兽），檐口在门顶之上，不压门窗、不穿柱
  if (doubleEave) {
    const lowerEave = new THREE.Mesh(hipRoofGeo(w + 1.6, d + 1.6, lowRoofH, w * 0.5), roofMat);
    lowerEave.position.y = eaveLow;
    g.add(lowerEave);
    const hwL = (w + 1.6) / 2;
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sz]) => {
      const ex = sx * hwL, ez = sz * hdL;
      strut(g, ex, eaveLow, ez, ex + sx * 0.3, eaveLow + 0.24, ez + sz * 0.3, 0.045, ridgeMat);
      box(0.12, 0.12, 0.16, ridgeMat, ex - sx * 0.2, eaveLow + 0.1, ez - sz * 0.2, g);
      box(0.09, 0.09, 0.09, M.gold, ex - sx * 0.2, eaveLow + 0.2, ez - sz * 0.2, g);
    });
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

  // 檐椽头：沿前后檐口一排短方木（深棕木），出挑承檐、消除檐口实心板感；
  // 随殿身根级按木材质合批（#122），不新增独立 draw call。
  {
    const n = bays + 1;
    const rafY = Y0 - 0.16;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / (n - 1)) * i;
      box(0.09, 0.12, 0.34, M.woodDk, x, rafY,  d / 2 + 0.32, g);  // 前檐
      box(0.09, 0.12, 0.34, M.woodDk, x, rafY, -d / 2 - 0.32, g);  // 后檐
    }
  }

  // 正脊 + 两端正吻（四坡顶）；琉璃瓦顶加金色剪边脊饰
  if (roofType === 'hip') {
    box(w * 0.5, 0.18, 0.22, ridgeMat, 0, plinthH + wallH + roofH, 0, g);
    [-1, 1].forEach((s) => box(0.18, 0.34, 0.26, ridgeMat, s * w * 0.25, plinthH + wallH + roofH + 0.1, 0, g));
    // 四条戗脊：正脊两端斜连同侧檐角
    const hw = (w + 1.4) / 2, hd = (d + 1.4) / 2, rg = w * 0.5;
    const yE = plinthH + wallH, yR = yE + roofH;
    strut(g, -rg / 2, yR, 0, -hw, yE, -hd, 0.07, ridgeMat);
    strut(g, -rg / 2, yR, 0, -hw, yE,  hd, 0.07, ridgeMat);
    strut(g,  rg / 2, yR, 0,  hw, yE, -hd, 0.07, ridgeMat);
    strut(g,  rg / 2, yR, 0,  hw, yE,  hd, 0.07, ridgeMat);
    // 檐角起翘 + 戗脊蹲兽（每角一翘一兽，金/脊色点缀，强化轮廓）
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sz]) => {
      const ex = sx * hw, ez = sz * hd;
      strut(g, ex, yE, ez, ex + sx * 0.4, yE + 0.32, ez + sz * 0.4, 0.055, ridgeMat);
      box(0.15, 0.15, 0.2, ridgeMat, ex - sx * 0.28, yE + 0.13, ez - sz * 0.28, g);
      box(0.11, 0.11, 0.11, M.gold, ex - sx * 0.28, yE + 0.26, ez - sz * 0.28, g);
    });
  }

  g.userData.solid = true;
  g.userData.footprint = { w, d: Math.max(2, d - 1.2) };
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* ---------- 附属构件 ---------- */

/* 一段院墙 */
export function makeWall(len, h = 2.2, mat = M.brick) {
  const g = new THREE.Group();
  box(len, h, 0.4, mat, 0, h / 2, 0, g);
  const cap = new THREE.Mesh(hipRoofGeo(len + 0.4, 1.0, 0.5, len * 0.8), M.roofG);
  cap.position.y = h;
  g.add(cap);
  return shadowify(g);
}

/* 围墙角楼（更楼）：方形青砖墩台 + 平座檐 + 四棱攒尖顶 + 宝顶。
   用于四角盖住两段院墙的转角交接，避免两个四坡瓦顶在角点交叉穿插形成黑 V；纯视觉无碰撞。 */
export function makeCornerTower(size = 5, wallH = 2.8) {
  const g = new THREE.Group();
  const baseH = wallH + 0.7;
  box(size, baseH, size, M.brick, 0, baseH / 2, 0, g);
  box(size + 0.7, 0.28, size + 0.7, M.stoneDk, 0, baseH + 0.14, 0, g); // 平座檐
  const roof = new THREE.Mesh(new THREE.ConeGeometry(size * 0.72, 1.9, 4), M.roofG);
  roof.rotation.y = Math.PI / 4; // 四棱边与方形墩台对齐
  roof.position.y = baseH + 0.28 + 0.95;
  g.add(roof);
  cyl(0.08, 0.12, 0.55, M.roofG, 0, baseH + 0.28 + 1.9 + 0.27, 0, g, 8); // 宝顶
  return shadowify(g);
}

/* 游廊（通透廊：石条基 + 两列檐柱 + 梁枋 + 美人靠栏杆 + 瓦顶），沿局部 z 轴铺设 len。
   不设 solid/footprint，故不进碰撞盒；仅作院落围合与可站立台基。 */
function makeCorridor(len, mat = M.woodDk) {
  const g = new THREE.Group();
  box(2.1, 0.22, len + 0.5, M.stone, 0, 0.11, 0, g); // 石条基
  const n = Math.max(2, Math.round(len / 1.35));
  for (let i = 0; i <= n; i++) {
    const z = -len / 2 + (len / n) * i;
    [-1, 1].forEach((s) => {
      cyl(0.11, 0.13, 0.12, M.stoneDk, s * 0.78, 0.28, z, g, 8);   // 柱础
      cyl(0.09, 0.11, 2.05, M.wood, s * 0.78, 1.365, z, g, 10);    // 檐柱（0.34~2.39）
    });
  }
  [-1, 1].forEach((s) => {
    box(0.16, 0.2, len, mat, s * 0.78, 2.42, 0, g);   // 檐梁枋
    box(0.1, 0.42, len, M.wood, s * 0.92, 0.43, 0, g); // 美人靠矮栏（落于石基顶 0.22）
    box(0.16, 0.09, len, mat, s * 0.92, 0.68, 0, g);  // 扶手
  });
  // 瓦顶：hipRoofGeo 正脊沿 x，先按“长 len 沿 x”建再转 90°，使脊沿廊长 z
  const roof = new THREE.Mesh(hipRoofGeo(len + 0.7, 2.1, 0.62, len * 0.84), M.roofG);
  roof.rotation.y = Math.PI / 2;
  roof.position.y = 2.5;
  g.add(roof);
  return shadowify(g);
}

/* 垂花门 / 宫门（roofMat 可传 M.roofY 皇家黄瓦） */
export function makeGate(scale = 1, roofMat = M.roofG) {
  const g = new THREE.Group();
  const body = createHall({ bays: 3, depth: 3.6, wallH: 2.4, roofH: 1.5, columns: true, backDoor: true, roofMat });
  g.add(body);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 石桥（带栏板） */
export function makeBridge(len, scale = 1) {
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
export function makePaifang(scale = 1) {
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
 * 清代生活陈设构件库（香炉/缸/灯/狮/井/磨/桌椅/摊位/轿/车/幡等）
 * 约定：① 全部不标 solid（不进碰撞，可穿行，避免挡路卡模）；
 *      ② 每个 mesh 打 noGround（不被误判为可站立地面）；
 *      ③ 内部按材质合并几何，控制 draw call；作为院落 group 子节点自动跟随。
 * ========================================================================== */

/* 陈设收尾：把直接子 mesh 按材质合并（Box/Cylinder/Sphere/Cone/Torus 均 indexed，可合并），
   再给所有 mesh 打 noGround；合并后仅保留少量 draw call。 */
function finalizeDecor(g) {
  g.updateMatrixWorld(true);
  const byMat = new Map();
  const kids = [];
  g.children.forEach((c) => { if (c.isMesh) kids.push(c); });
  for (const m of kids) {
    const mat = m.material;
    const geo = m.geometry.clone();
    // 用 matrixWorld 烘焙（含陈设自身 scale s）；随后把 group scale 归 1，
    // 这样 attachColliders 只需在顶层建筑 scale 上统一变换，footprint 直接写“基准尺寸*s”。
    geo.applyMatrix4(m.matrixWorld);
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(geo);
    g.remove(m);
  }
  byMat.forEach((geos, mat) => {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) geos.forEach((x) => x.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.noGround = true;
    g.add(mesh);
  });
  g.scale.setScalar(1); // 缩放已烘焙进合并几何
  g.traverse((o) => { if (o.isMesh) o.userData.noGround = true; });
  return g;
}
/* 陈设统一入口：建组 → 调 build → 合并打标 */
function decor(build) {
  const g = new THREE.Group();
  build(g);
  return finalizeDecor(g);
}
function sph(r, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1, seg = 12) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 2)), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
function tor(r, tube, mat, x, y, z, parent, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 18), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
}

/* 鼎式香炉（铜）：三足 + 圆腹 + 双耳 + 盖钮，置于殿前台明 */
export function makeIncenseBurner(s = 1) {
  return decor((g) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      cyl(0.07, 0.09, 0.5, M.bronze, Math.cos(a) * 0.34, 0.25, Math.sin(a) * 0.34, g, 8);
    }
    sph(0.46, M.bronze, 0, 0.62, 0, g, 1, 0.82, 1);
    cyl(0.4, 0.46, 0.16, M.bronze, 0, 0.92, 0, g, 14);
    cyl(0.34, 0.4, 0.12, M.bronze, 0, 1.04, 0, g, 14);
    sph(0.1, M.gold, 0, 1.16, 0, g);
    [-1, 1].forEach((sx) => {
      tor(0.16, 0.035, M.bronze, sx * 0.46, 0.86, 0, g, 0, Math.PI / 2, 0);
    });
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.95 * s, d: 0.95 * s };
  });
}

/* 太平缸 / 吉祥缸（瓷或铜）：圆腹大缸 + 缸沿 + 水面 */
export function makeVat(s = 1, mat = M.porcelain) {
  return decor((g) => {
    cyl(0.42, 0.34, 0.72, mat, 0, 0.36, 0, g, 16);
    tor(0.42, 0.05, mat, 0, 0.72, 0, g, Math.PI / 2, 0, 0);
    cyl(0.36, 0.36, 0.03, M.vatWater, 0, 0.7, 0, g, 16);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.85 * s, d: 0.85 * s };
  });
}

/* 立式宫灯：石座 + 木杆 + 红纱灯罩（自发光）+ 顶盖 + 流苏 */
export function makeLanternPost(s = 1) {
  return decor((g) => {
    box(0.4, 0.18, 0.4, M.stone, 0, 0.09, 0, g);
    cyl(0.06, 0.08, 2.1, M.darkWood, 0, 1.15, 0, g, 10);
    box(0.5, 0.08, 0.5, M.darkWood, 0, 2.2, 0, g);
    box(0.42, 0.5, 0.42, M.lantern, 0, 1.92, 0, g);
    box(0.5, 0.08, 0.5, M.gold, 0, 2.2, 0, g);
    box(0.5, 0.08, 0.5, M.gold, 0, 1.64, 0, g);
    cyl(0.02, 0.02, 0.22, M.clothRed, 0, 1.5, 0, g, 6);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.45 * s, d: 0.45 * s };
  });
}

/* 挂式宫灯（檐下）：短链 + 红纱灯身 + 流苏，原点在挂点 */
export function makeLanternHang(s = 1) {
  return decor((g) => {
    cyl(0.015, 0.015, 0.3, M.iron, 0, -0.15, 0, g, 6);
    box(0.34, 0.42, 0.34, M.lantern, 0, -0.52, 0, g);
    box(0.4, 0.06, 0.4, M.gold, 0, -0.3, 0, g);
    box(0.4, 0.06, 0.4, M.gold, 0, -0.74, 0, g);
    cyl(0.02, 0.02, 0.2, M.clothRed, 0, -0.86, 0, g, 6);
    g.scale.setScalar(s);
  });
}

/* 石狮（宫门/殿前）：须弥座 + 蹲坐狮身 + 头 + 鬃毛 + 绣球 */
export function makeLion(s = 1) {
  return decor((g) => {
    box(0.9, 0.2, 0.9, M.stoneDk, 0, 0.1, 0, g);
    box(0.72, 0.18, 0.72, M.stone, 0, 0.29, 0, g);
    sph(0.34, M.stone, 0, 0.66, -0.05, g, 0.95, 1.15, 1.1);   // 蹲坐身
    sph(0.27, M.stone, 0, 1.02, 0.12, g);                     // 头
    for (let i = 0; i < 8; i++) {                             // 鬃毛球
      const a = (i / 8) * Math.PI * 2;
      sph(0.09, M.stoneDk, Math.cos(a) * 0.24, 1.04 + Math.sin(a) * 0.2, 0.06, g, 1, 1, 1, 8);
    }
    sph(0.07, M.stoneDk, 0, 1.0, 0.36, g);                    // 吻
    sph(0.16, M.stone, 0.3, 0.42, 0.28, g);                   // 绣球
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.95 * s, d: 0.95 * s };
  });
}

/* 盆景：石盆 + 造型松/花 */
export function makeBonsai(s = 1, flower = false) {
  return decor((g) => {
    cyl(0.34, 0.26, 0.34, M.porcelain, 0, 0.17, 0, g, 14);
    cyl(0.3, 0.3, 0.04, M.darkWood, 0, 0.35, 0, g, 14);
    cyl(0.05, 0.07, 0.5, M.trunk, 0, 0.6, 0, g, 7);
    if (flower) {
      sph(0.26, M.plane, 0, 0.92, 0, g, 1, 0.8, 1);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        sph(0.07, i % 2 ? M.flowerP : M.flowerR, Math.cos(a) * 0.2, 0.95 + Math.sin(i) * 0.12, Math.sin(a) * 0.2, g, 1, 1, 1, 8);
      }
    } else {
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 8), M.pine); c1.position.set(0, 0.82, 0); g.add(c1);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 8), M.pine); c2.position.set(0, 1.08, 0); g.add(c2);
    }
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.70 * s, d: 0.70 * s };
  });
}

/* 幡旗 / 酒旗：旗杆 + 横杆 + 布幡（可带字），原点在杆底 */
export function makeBanner(text = '酒', s = 1, clothMat = M.clothRed) {
  const g = new THREE.Group();
  cyl(0.05, 0.07, 3.2, M.darkWood, 0, 1.6, 0, g, 8);
  box(1.1, 0.07, 0.07, M.darkWood, 0.5, 3.05, 0, g);
  // 布幡（Canvas 文字）
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3e6c8'; ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#8a2a1e'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 116, 244);
  ctx.fillStyle = '#7a1f16'; ctx.font = 'bold 84px "KaiTi","STKaiti","SimSun",serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.5), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
  flag.position.set(0.5, 2.25, 0.02); g.add(flag);
  // 幡下飘带
  box(0.12, 0.5, 0.02, clothMat, 0.28, 1.35, 0, g);
  box(0.12, 0.5, 0.02, clothMat, 0.72, 1.35, 0, g);
  g.scale.setScalar(s);
  g.userData.solid = true; g.userData.footprint = { w: 0.28 * s, d: 0.28 * s };
  finalizeDecor(g);
  return g;
}

/* 水井：石井圈 + 井台 + 辘轳架 + 绳 + 水桶 */
export function makeWell(s = 1) {
  return decor((g) => {
    cyl(0.62, 0.68, 0.5, M.stoneDk, 0, 0.25, 0, g, 16);
    tor(0.6, 0.09, M.stone, 0, 0.5, 0, g, Math.PI / 2, 0, 0);
    cyl(0.46, 0.46, 0.04, M.vatWater, 0, 0.48, 0, g, 16);
    [-1, 1].forEach((sx) => cyl(0.07, 0.09, 1.7, M.darkWood, sx * 0.55, 1.1, 0, g, 8));
    box(1.3, 0.1, 0.1, M.darkWood, 0, 1.92, 0, g);
    cyl(0.05, 0.05, 0.5, M.iron, 0, 1.7, 0, g, 8);
    cyl(0.16, 0.13, 0.24, M.woodDk, 0, 1.35, 0, g, 10); // 吊桶
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 1.35 * s, d: 1.35 * s };
  });
}

/* 石磨：磨盘 + 磨扇 + 木柄 + 磨架 */
export function makeMill(s = 1) {
  return decor((g) => {
    cyl(0.7, 0.78, 0.28, M.stoneDk, 0, 0.14, 0, g, 18);
    cyl(0.62, 0.62, 0.16, M.stone, 0, 0.36, 0, g, 18);
    cyl(0.12, 0.12, 0.12, M.stoneDk, 0, 0.5, 0, g, 10);
    box(0.9, 0.08, 0.08, M.darkWood, 0.55, 0.5, 0, g); // 推磨柄
    box(0.12, 0.5, 0.12, M.darkWood, -0.5, 0.25, 0.4, g);
    box(0.12, 0.5, 0.12, M.darkWood, -0.5, 0.25, -0.4, g);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 1.50 * s, d: 1.50 * s };
  });
}

/* 方桌 + 四凳（品茶/下棋），原点在桌心地面 */
export function makeTableSet(s = 1) {
  return decor((g) => {
    box(1.1, 0.08, 1.1, M.darkWood, 0, 0.72, 0, g);
    [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]].forEach(([x, z]) =>
      box(0.1, 0.7, 0.1, M.darkWood, x, 0.35, z, g));
    // 桌上茶壶 + 两盏
    sph(0.12, M.porcelain, 0, 0.86, 0, g, 1, 0.85, 1);
    cyl(0.03, 0.03, 0.1, M.porcelain, 0.12, 0.86, 0, g, 8);
    [[0.28, 0.2], [-0.28, -0.2]].forEach(([x, z]) => cyl(0.06, 0.05, 0.08, M.porcelain, x, 0.8, z, g, 10));
    // 四凳
    [[0, 0.95], [0, -0.95], [0.95, 0], [-0.95, 0]].forEach(([x, z]) => {
      box(0.42, 0.08, 0.42, M.woodDk, x, 0.45, z, g);
      box(0.08, 0.42, 0.08, M.darkWood, x - 0.15, 0.21, z - 0.15, g);
      box(0.08, 0.42, 0.08, M.darkWood, x + 0.15, 0.21, z + 0.15, g);
    });
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 2.10 * s, d: 2.10 * s };
  });
}

/* 市集摊位：木台 + 布棚（彩条）+ 货物（坛/筐/蔬果），原点在台心 */
export function makeStall(s = 1, clothMat = M.clothRed) {
  return decor((g) => {
    box(2.2, 0.12, 1.1, M.darkWood, 0, 0.7, 0, g);
    [[-1, -0.45], [1, -0.45], [-1, 0.45], [1, 0.45]].forEach(([x, z]) =>
      cyl(0.06, 0.07, 2.0, M.darkWood, x, 1.0, z, g, 8));
    // 布棚顶（略坡，用薄盒）
    const top = box(2.5, 0.08, 1.5, clothMat, 0, 2.05, 0, g);
    top.rotation.x = 0.12;
    box(2.5, 0.22, 0.06, clothMat, 0, 1.9, 0.72, g); // 前檐垂布
    // 货物：坛、筐、蔬果
    cyl(0.2, 0.16, 0.4, M.porcelain, -0.7, 0.96, 0.1, g, 12);
    cyl(0.22, 0.18, 0.34, M.straw, 0.1, 0.93, 0.15, g, 12);
    for (let i = 0; i < 6; i++) sph(0.1, i % 2 ? M.flowerR : M.grain, 0.55 + (i % 3) * 0.18, 0.86, -0.2 + Math.floor(i / 3) * 0.22, g, 1, 1, 1, 8);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 2.30 * s, d: 1.30 * s };
  });
}

/* 酒坛 / 陶罐（封口布） */
export function makeJar(s = 1, mat = M.porcelain) {
  return decor((g) => {
    sph(0.28, mat, 0, 0.3, 0, g, 1, 1.15, 1);
    cyl(0.14, 0.18, 0.18, mat, 0, 0.62, 0, g, 12);
    cyl(0.16, 0.16, 0.06, M.clothRed, 0, 0.72, 0, g, 12);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.55 * s, d: 0.55 * s };
  });
}

/* 竹筐 / 粮筐（可装货） */
export function makeBasket(s = 1, filled = true) {
  return decor((g) => {
    cyl(0.34, 0.26, 0.4, M.straw, 0, 0.2, 0, g, 14);
    tor(0.34, 0.03, M.darkWood, 0, 0.4, 0, g, Math.PI / 2, 0, 0);
    if (filled) sph(0.3, M.grain, 0, 0.42, 0, g, 1, 0.5, 1);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.70 * s, d: 0.70 * s };
  });
}

/* 轿子（肩舆）：轿身布围 + 轿顶 + 两根轿杆，原点在轿底中心 */
export function makeSedan(s = 1, clothMat = M.clothRed) {
  return decor((g) => {
    box(1.1, 1.1, 1.0, clothMat, 0, 1.05, 0, g);          // 轿身
    box(1.2, 0.12, 1.1, M.gold, 0, 1.66, 0, g);           // 轿顶檐
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.5, 4), clothMat);
    roof.position.set(0, 1.95, 0); roof.rotation.y = Math.PI / 4; g.add(roof);
    box(0.5, 0.7, 0.06, M.darkWood, 0, 1.0, 0.52, g);     // 轿门
    [-1, 1].forEach((sx) => box(0.08, 0.08, 2.6, M.darkWood, sx * 0.62, 0.7, 0, g)); // 轿杆
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 1.20 * s, d: 2.60 * s };
  });
}

/* 木轮推车：车箱 + 两轮 + 车辕 */
export function makeCart(s = 1) {
  return decor((g) => {
    box(1.3, 0.5, 0.9, M.darkWood, 0, 0.7, 0, g);
    box(1.3, 0.1, 0.9, M.woodDk, 0, 0.98, 0, g);
    [-1, 1].forEach((sx) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16), M.darkWood);
      w.rotation.z = Math.PI / 2; w.position.set(sx * 0.72, 0.42, 0); g.add(w);
      tor(0.42, 0.04, M.iron, sx * 0.72, 0.42, 0, g, 0, Math.PI / 2, 0);
    });
    [-1, 1].forEach((sx) => box(0.08, 0.08, 1.6, M.darkWood, sx * 0.4, 0.55, 1.1, g)); // 车辕
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 1.60 * s, d: 2.00 * s };
  });
}

/* 石灯笼（园林）：石座 + 柱 + 灯室 + 攒尖顶 */
export function makeStoneLantern(s = 1) {
  return decor((g) => {
    box(0.5, 0.16, 0.5, M.stoneDk, 0, 0.08, 0, g);
    cyl(0.12, 0.16, 0.7, M.stone, 0, 0.5, 0, g, 10);
    box(0.42, 0.34, 0.42, M.stone, 0, 0.98, 0, g);
    box(0.26, 0.2, 0.26, M.lantern, 0, 0.98, 0, g);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.28, 4), M.stoneDk);
    cap.position.set(0, 1.28, 0); cap.rotation.y = Math.PI / 4; g.add(cap);
    sph(0.08, M.stone, 0, 1.46, 0, g, 1, 1, 1, 8);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.55 * s, d: 0.55 * s };
  });
}

/* 火盆 / 炭盆：盆 + 炭（暖光在氛围层加） */
export function makeFireBasin(s = 1) {
  return decor((g) => {
    cyl(0.4, 0.3, 0.34, M.iron, 0, 0.3, 0, g, 14);
    tor(0.4, 0.04, M.iron, 0, 0.47, 0, g, Math.PI / 2, 0, 0);
    for (let i = 0; i < 5; i++) sph(0.09, M.darkWood, (Math.random() - 0.5) * 0.4, 0.48, (Math.random() - 0.5) * 0.4, g, 1, 0.7, 1, 8);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 0.80 * s, d: 0.80 * s };
  });
}

/* 粮囤（村落圆顶草囤） */
export function makeGranary(s = 1) {
  return decor((g) => {
    cyl(0.7, 0.78, 1.1, M.straw, 0, 0.55, 0, g, 16);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.7, 16), M.straw);
    roof.position.y = 1.45; g.add(roof);
    tor(0.72, 0.03, M.darkWood, 0, 0.4, 0, g, Math.PI / 2, 0, 0);
    tor(0.7, 0.03, M.darkWood, 0, 0.85, 0, g, Math.PI / 2, 0, 0);
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 1.60 * s, d: 1.60 * s };
  });
}

/* 花坛 / 花圃：矮石围 + 花丛 */
export function makeFlowerBed(s = 1) {
  return decor((g) => {
    box(1.8, 0.28, 0.9, M.stoneDk, 0, 0.14, 0, g);
    box(1.6, 0.1, 0.7, M.plane, 0, 0.3, 0, g);
    for (let i = 0; i < 10; i++) {
      const x = -0.7 + (i % 5) * 0.35, z = -0.2 + Math.floor(i / 5) * 0.4;
      sph(0.09, [M.flowerR, M.flowerY, M.flowerP][i % 3], x, 0.42, z, g, 1, 1, 1, 8);
    }
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 1.80 * s, d: 0.90 * s };
  });
}

/* 小船（水面）：船身 + 篷 + 桨，原点在船底 */
export function makeBoat(s = 1) {
  return decor((g) => {
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.34, 2.6, 12, 1, false, 0, Math.PI), M.darkWood);
    hull.rotation.z = Math.PI / 2; hull.rotation.y = Math.PI / 2; hull.position.y = 0.28; g.add(hull);
    box(0.9, 0.12, 1.8, M.woodDk, 0, 0.42, 0, g);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12, 1, true, 0, Math.PI), M.clothBlue);
    canopy.rotation.z = Math.PI / 2; canopy.rotation.y = Math.PI / 2; canopy.position.set(0, 0.75, -0.2); g.add(canopy);
    box(0.06, 0.06, 1.8, M.darkWood, 0.7, 0.5, 0.3, g); // 桨
    g.scale.setScalar(s);
    g.userData.solid = true; g.userData.footprint = { w: 1.10 * s, d: 2.60 * s };
  });
}

/* 临水码头（木平台 + 木桩 + 系船柱 + 靠岸矮栏），沿局部 Z 轴长 5.2、宽 2.4；纯视觉。
   调用方按岸线旋转，并在临水端另放 makeBoat。 */
export function makeDock(s = 1) {
  return decor((g) => {
    box(2.4, 0.18, 5.2, M.woodDk, 0, 0.34, 0, g);
    for (let i = -2; i <= 2; i++) box(2.42, 0.05, 0.07, M.darkWood, 0, 0.45, i * 1.0, g);
    [[-1.05, -2.3], [1.05, -2.3], [-1.05, 2.3], [1.05, 2.3]].forEach(([x, z]) => {
      cyl(0.13, 0.16, 1.25, M.darkWood, x, 0.1, z, g, 8);
    });
    cyl(0.1, 0.13, 0.75, M.darkWood, 0.85, 0.82, -1.9, g, 8);
    cyl(0.1, 0.13, 0.75, M.darkWood, -0.85, 0.82, -1.9, g, 8);
    [-1.05, 1.05].forEach((x) => {
      box(0.12, 0.55, 0.12, M.wood, x, 0.78, 2.35, g);
      box(0.1, 0.1, 1.5, M.wood, x, 1.0, 1.65, g);
    });
    g.scale.setScalar(s);
  });
}

/* ============================================================================
 * 组合形制生成器
 * ========================================================================== */

/* 标准院落：宫门 + 正殿 + 后殿 + 东西配殿 + 游廊 + 院墙 */
export function createCourtyard(spec = {}) {
  const g = new THREE.Group();
  const { bays = 5, scale = 1, roofMat = M.roofG, wallMat = M.wall, doubleEave = false, threeDeep = false, islandBase = false, islandW = null, islandD = null, islandCZ = null, islandCX = 0, ringBank = false } = spec;

  // —— 平面参数（院落 g 局部坐标，y=0 地面；整体再由 scale 等比缩放）——
  const zMain = -3;                       // 主殿中心 z
  const zGate = 8.0;                      // 宫门中心 z（拉开前院，留出陈设/甬路空间）
  const main = createHall({ bays, roofMat, wallMat, doubleEave });
  main.position.set(0, 0, zMain);
  g.add(main);

  // 主殿尺度
  const wMain = bays * 1.7 + 1.6;
  const rwMain = (wMain + 1.4) / 2;      // 主殿屋顶半宽
  const tdMain = (5 + 1.6) / 2;         // 主殿台基半深（depth 默认 5）
  const twMain = (wMain + 1.2) / 2;     // 主殿台基半宽
  const zMainNorth = zMain - tdMain;     // 主殿台基北缘
  const zMainSouth = zMain + tdMain;    // 主殿台基南缘（前廊前缘）

  // 后殿（小）：北移至与主殿台基留 0.4 缝
  const rearZ = zMainNorth - 2.8 - 0.4;  // 后殿台基半深 2.8
  const rear = createHall({ bays: bays - 1, depth: 4, wallH: 2.6, roofH: 1.5, roofMat, wallMat, columns: false });
  rear.position.set(0, 0, rearZ);
  g.add(rear);

  // 三进寝宫大岛：再北一进后殿（同样留缝）
  if (threeDeep) {
    const rear2 = createHall({ bays: bays - 1, depth: 4, wallH: 2.6, roofH: 1.5, roofMat, wallMat, columns: false });
    rear2.position.set(0, 0, rearZ - 2.8 - 0.4 - 2.8);
    g.add(rear2);
  }

  // 东西配殿（旋转 90°，台基 x 半宽 2.6 / z 半宽 3.95）：外移到主殿屋顶之外
  const sideX = rwMain + 2.7 + 0.6;
  const zSide = -2;
  const sideL = createHall({ bays: 3, depth: 4, wallH: 2.6, roofH: 1.6, roofMat, wallMat, columns: false });
  sideL.rotation.y = Math.PI / 2;
  sideL.position.set(-sideX, 0, zSide);
  const sideR = sideL.clone();
  sideR.position.x = sideX;
  g.add(sideL, sideR);
  const zSideSouth = zSide + 3.95;        // 配殿台基南端

  // 前宫门（scale0.9：台基半宽 3.56、半深 2.16）
  const gate = makeGate(0.9);
  gate.position.set(0, 0, zGate);
  g.add(gate);
  const zGateNorth = zGate - 2.16;       // 宫门台基北缘

  // 抄手游廊：南北向（沿 z）贴东西配殿内侧，连接配殿南端与宫门台基北缘
  const corrX = sideX - 2.6 - 1.05;       // 廊中心 x（廊宽 2.1，外缘贴配殿台基内缘）
  const corrLen = Math.max(2.2, zGateNorth - zSideSouth + 0.8);
  const corrCZ = (zSideSouth + zGateNorth) / 2;
  [-1, 1].forEach((s) => {
    const corr = makeCorridor(corrLen);
    corr.position.set(s * corrX, 0, corrCZ);
    g.add(corr);
  });

  /* —— 生活陈设（大件带 footprint 碰撞；坐标为院落 g 局部，随 group 整体缩放）——
     主殿局部坐标换算：主殿中心 zMain=-3；台明顶 y=0.8；前檐柱 z=2.0、门 z=1.92、
     上级台阶 z∈[2.65,3.45]、下级台阶 z∈[2.85,3.95]、台明前缘 z=3.1（局部）。 */
  const big = bays >= 7;
  const mid = bays >= 5;
  const plinthY = 0.8;                    // 主殿台明顶面
  const zHallPorch = 2.35;               // 主殿局部：前廊（门/柱之外、台阶之前）
  const zPorch = zMain + zHallPorch;      // 换算到院落 g 局部
  // 香炉：置于台阶正前方庭院地面（避开台阶盒），中轴御道上，玩家可绕行
  const burner = makeIncenseBurner(big ? 1.1 : 0.9);
  burner.position.set(0, 0, zMain + 4.55); g.add(burner);
  // 台明前廊两侧：太平缸（靠栏杆）+ 盆景（缸内侧），x 远离中央台阶口
  [-1, 1].forEach((s) => {
    const vat = makeVat(big ? 1.05 : 0.85, big ? M.bronze : M.porcelain);
    vat.position.set(s * (twMain - 1.15), plinthY, zPorch); g.add(vat);
    const bonsai = makeBonsai(0.8, false);
    bonsai.position.set(s * (twMain - 2.6), plinthY, zPorch + 0.05); g.add(bonsai);
  });
  // 殿檐下挂宫灯（檐口 g 局部 z≈zMain+2.1，挂点 y≈3.85）
  [-1, 1].forEach((s) => {
    const hl = makeLanternHang(0.9);
    hl.position.set(s * wMain * 0.28, 3.85, zMain + 2.1); g.add(hl);
  });
  // 前院甬路两侧立式宫灯（香炉南侧、宫门台基北缘 zGateNorth=5.84 以北）
  const lampN = big ? 4 : mid ? 2 : 0;
  for (let i = 0; i < lampN; i++) {
    const z = zMain + 5.7 + (i % 2) * 1.7;   // g 局部 2.7 / 4.4
    const sx = i < 2 ? -1 : 1;
    const lp = makeLanternPost(0.95);
    lp.position.set(sx * 2.7, 0, z); g.add(lp);
  }
  // 前院两侧花坛（游廊内侧、宫灯之外；x 避开游廊内缘 corrX-1.05）
  if (big) {
    [-1, 1].forEach((s) => {
      const fb = makeFlowerBed(0.9);
      fb.position.set(s * 4.7, 0, zMain + 6.4); g.add(fb);
    });
  }
  // 宫门外侧（z>宫门台基南缘）：一对石狮 + 两杆幡旗
  const zGateSouth = zGate + 2.16;
  [-1, 1].forEach((s) => {
    const lion = makeLion(0.95);
    lion.position.set(s * 3.3, 0, zGateSouth + 0.55); g.add(lion);
    const ban = makeBanner(big ? '御' : '园', 0.9, s < 0 ? M.clothRed : M.clothBlue);
    ban.position.set(s * 4.9, 0, zGate + 1.2); g.add(ban);
  });

  // 九洲清晏：后湖在院落东侧（东缘中段临水），西/北/南为陆地（邻院/草地）。
  // 补覆盖全院落的石质岛基（顶与院落地面 y=0 齐平，garden.js 装配时整体抬升 0.15 露出水面）；
  // 岛基本身无 solid/footprint，不进水平碰撞（groundZones 提供可站立高度）。
  if (islandBase) {
    // #88 岛基尺寸：显式指定优先（含经堂-淳化轩共享大岛），否则按院落实际占地自动适配
    // （局部单位，随 group.scale 整体缩放）。岛基顶与院落地面 y=0 齐平，garden.js 装配时整体抬升露出水面；
    // 岛基本身无 solid/footprint，不进水平碰撞（groundZones 提供可站立高度）。
    const halfW = sideX + 2.7;                                   // 东西到配殿外檐
    const zNorthEdge = threeDeep ? rear.position.z - 8.7 : rear.position.z - 2.7; // 后殿北檐
    const zSouthEdge = zGateSouth + 0.9;                         // 宫门石狮南缘
    const fitCZ = (zNorthEdge + zSouthEdge) / 2;
    const fitW = 2 * (halfW + 1.7);
    const fitD = 2 * ((zSouthEdge - zNorthEdge) / 2 + 1.7);
    const iW = islandW ?? fitW;
    const iD = islandD ?? fitD;
    const iCZ = islandCZ ?? fitCZ;
    const iCX = islandCX || 0;
    box(iW, 0.7, iD, M.stone, iCX, -0.35, iCZ, g);

    // 沿岛基东缘（+x，朝水面）布黄石驳岸；陆地侧不设整环石岸，避免圆石压在草地/邻院台基上。
    const bankX = iCX + iW / 2 + 0.55;
    const zLo = iCZ - iD / 2 + 1.2, zHi = iCZ + iD / 2 - 1.2;
    for (let z = zLo; z <= zHi; z += 1.55) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.32, 0), M.rockBank);
      r.scale.y = 0.6;
      r.position.set(bankX + (Math.random() - 0.5) * 0.35, 0.16, z + (Math.random() - 0.5) * 0.35);
      r.rotation.set(Math.random(), Math.random(), Math.random());
      g.add(r);
    }
    // #88 长春园湖中岛（ringBank）/小岛（iW<24）补西/南/北三缘驳岸，形成完整环岛石岸；
    // 大岛（九洲清晏，iW≥24 且未标 ringBank）保持仅东缘。
    if (ringBank || iW < 24) {
      const bankW = iCX + iW / 2 + 0.5;
      for (let z = zLo; z <= zHi; z += 1.7) {
        [-1, 1].forEach((sx) => {
          if (sx === 1) return; // 东缘已布
          const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46 + Math.random() * 0.3, 0), M.rockBank);
          r.scale.y = 0.6;
          r.position.set(iCX + sx * (iW / 2 + 0.5) + (Math.random() - 0.5) * 0.3, 0.16, z + (Math.random() - 0.5) * 0.3);
          r.rotation.set(Math.random(), Math.random(), Math.random());
          g.add(r);
        });
      }
      const bankZ = iCZ + iD / 2 + 0.5;
      for (let x = iCX - iW / 2 + 1.2; x <= iCX + iW / 2 - 1.2; x += 1.7) {
        [-1, 1].forEach((sz) => {
          const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46 + Math.random() * 0.3, 0), M.rockBank);
          r.scale.y = 0.6;
          r.position.set(x + (Math.random() - 0.5) * 0.3, 0.16, iCZ + sz * (iD / 2 + 0.5) + (Math.random() - 0.5) * 0.3);
          r.rotation.set(Math.random(), Math.random(), Math.random());
          g.add(r);
        });
      }
    }

    // 东西跨院空带对称补生活陈设（花坛/石灯/石桌凳），均在岛基内、避开配殿/游廊/中轴御道。
    // 仅大岛（iW≥24）布置；小岛岛基窄，跨院陈设会落到水中。
    if (iW >= 24) {
      [-1, 1].forEach((s) => {
        const fb1 = makeFlowerBed(0.9); fb1.position.set(s * 11.6, 0, 4.6); g.add(fb1);
        const sl1 = makeStoneLantern(0.9); sl1.position.set(s * 12.2, 0, 7.4); g.add(sl1);
        const ts = makeTableSet(0.8); ts.position.set(s * 11.4, 0, -9.2); g.add(ts);
        const fb2 = makeFlowerBed(0.85); fb2.position.set(s * 11.8, 0, -14.2); g.add(fb2);
      });
    }
  }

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
  // 寺院陈设：月台香炉/缸、山门前石狮与幡
  const tb = makeIncenseBurner(1.0); tb.position.set(0, 0.5, 4.2); g.add(tb);
  [-1, 1].forEach((s) => {
    const tv = makeVat(0.9, M.bronze); tv.position.set(s * 2.6, 0.5, 4.2); g.add(tv);
    const tl = makeLion(0.9); tl.position.set(s * 2.7, 0, 6.4); g.add(tl);
    const tban = makeBanner('佛', 0.85, M.clothYellow); tban.position.set(s * 4.2, 0, 5.6); g.add(tban);
  });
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
    // 流杯亭曲水：亭周一圈折槽（石岸+薄水），示意兰亭曲水流杯
    const chan = (x, z, w, d) => {
      box(w, 0.14, d, M.stoneDk, x, 0.07, z, g);
      box(w - 0.18, 0.08, d - 0.18, M.poolWater, x, 0.1, z, g);
    };
    chan(0, 2.9, 6.0, 0.5); chan(0, -2.9, 6.0, 0.5);
    chan(3.2, 0, 0.5, 5.4); chan(-3.2, 0, 0.5, 5.4);
  } else {
    const hall = createHall({ bays: 4, depth: 4.5, wallH: 2.8, roofH: 1.8, columns: true });
    hall.position.y = 0.3;
    g.add(hall);
  }
  // 水榭陈设：台基上茶桌椅、盆景、石灯（台基顶 y=0.3）
  const wts = makeTableSet(0.8); wts.position.set(0, 0.3, 2.0); g.add(wts);
  [-1, 1].forEach((s) => {
    const wb = makeBonsai(0.75, true); wb.position.set(s * 2.6, 0.3, 1.8); g.add(wb);
    const wsl = makeStoneLantern(0.85); wsl.position.set(s * 3.0, 0.3, -2.2); g.add(wsl);
  });
  attachColliders(g);
  g.scale.setScalar(scale);
  return shadowify(g);
}

/* 田园村落：矮屋 + 疏篱 + 田畦 */
export function createVillage(spec = {}) {
  const g = new THREE.Group();
  const { scale = 1 } = spec;
  // 主屋（砖）居左后，次屋（白）居右前并斜置、缩小；两屋台基/屋顶留缝，杜绝穿插
  const h1 = createHall({ bays: 3, wallH: 2.5, roofH: 1.5, columns: false, wallMat: M.brick });
  h1.position.set(-2.6, 0, -0.8);
  const h2 = createHall({ bays: 2, wallH: 2.2, roofH: 1.3, columns: false, wallMat: M.wall, scale: 0.85 });
  h2.position.set(5.8, 0, 2.8);
  h2.rotation.y = -0.4;
  g.add(h1, h2);
  // 疏篱（主屋南侧院落边界，只围西段，东端收在 x≈-0.36，给东侧桌椅留位）
  for (let i = 0; i < 5; i++) box(0.12, 0.8, 0.12, M.fence, -5.8 + i * 1.36, 0.4, 3.4, g);
  box(5.4, 0.06, 0.1, M.fence, -3.08, 0.7, 3.4, g);
  // 田畦（主屋北侧屋后，浅绿方格）
  for (let i = 0; i < 3; i++) box(1.6, 0.05, 1.2, M.plane, -4.5 + i * 2.4, 0.03, -5.2, g);
  // 村舍花树（杏花/杂树），置于台基/屋檐之外的屋旁篱边，随院落定位
  const vt1 = makeTree('blossom', 0.85); vt1.position.set(-8.8, 0, 0.5); g.add(vt1);
  const vt2 = makeTree('plane', 0.8); vt2.position.set(-0.8, 0, 5.0); g.add(vt2);
  const vt3 = makeTree('blossom', 0.7); vt3.position.set(10.8, 0, 6.8); g.add(vt3);
  // 农家生活陈设（坐标已避让 h1 台基南缘 z≈2.3、h2 旋转台基、篱笆 z3.4）：
  // 井在 h1 西南村道、磨在篱外南侧、桌椅在篱笆东端外、粮囤在屋后西北、坛筐在两屋之间
  const well = makeWell(0.95); well.position.set(-6.9, 0, 3.5); g.add(well);
  const mill = makeMill(0.9); mill.position.set(-4.2, 0, 4.7); g.add(mill);
  const table = makeTableSet(0.85); table.position.set(1.3, 0, 4.0); g.add(table);
  const granary = makeGranary(0.95); granary.position.set(-6.9, 0, -5.0); g.add(granary);
  const jar1 = makeJar(0.9); jar1.position.set(2.7, 0, 0.4); g.add(jar1);
  const jar2 = makeJar(0.8); jar2.position.set(3.3, 0, 1.0); g.add(jar2);
  const basket = makeBasket(0.9, true); basket.position.set(2.2, 0, 1.2); g.add(basket);
  const basket2 = makeBasket(0.8, false); basket2.position.set(-3.4, 0, 2.9); g.add(basket2);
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
  // 加大石岛台基与驳岸，容纳重檐主殿（台基 11.7 宽）+ 东南攒尖亭，避免台基/殿身重叠
  box(16, 0.5, 15, M.stone, 0, 0.25, 0, g);
  const bank = makeRockBank(17.5, 16.5, 1);
  g.add(bank);
  const main = createHall({ bays: 5, roofMat: M.roofB, wallMat: M.wall, doubleEave: true });
  main.position.set(0, 0, -1.5);
  g.add(main);
  // 攒尖亭移至岛东南、缩小，与主殿台基留缝
  const pav = createHall({ bays: 2, roofType: 'pyramid', wallH: 2.4, roofH: 1.6, columns: true, scale: 0.8 });
  pav.position.set(5.2, 0, 4.6);
  g.add(pav);
  const bridge = makeBridge(5, 0.8);
  bridge.position.set(-5.5, 0, 0);
  bridge.rotation.y = Math.PI / 2;
  g.add(bridge);
  // 仙岛陈设：主殿台明前廊香炉/盆景（主殿中心 z=-1.5，局部前廊 z≈2.35 → g 局部 0.85）、
  // 岛台基（16×15，顶 y0.5，x±8/z±7.5）内的石灯与花坛
  const ib = makeIncenseBurner(0.9); ib.position.set(0, 0.8, 0.85); g.add(ib);
  [-1, 1].forEach((s) => {
    const bn = makeBonsai(0.8, true); bn.position.set(s * 3.6, 0.8, 0.85); g.add(bn);
    const sl = makeStoneLantern(0.9); sl.position.set(s * 6.9, 0.5, 5.9); g.add(sl);
    const fb = makeFlowerBed(0.85); fb.position.set(s * 6.6, 0.5, -5.4); g.add(fb);
  });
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
  // 田字殿：四面围廊 + 中间十字廊。四角短廊连接翼端，围成田字外框（史料四面各七间、33 间、中作十字廊）。
  [-1, 1].forEach((s) => {
    const ns = makeCorridor(4.4); ns.rotation.y = Math.PI / 2; ns.position.set(s * 2.3, 0.6, 4.6); g.add(ns);
    const ns2 = makeCorridor(4.4); ns2.rotation.y = Math.PI / 2; ns2.position.set(s * 2.3, 0.6, -4.6); g.add(ns2);
    const ew = makeCorridor(4.4); ew.position.set(4.6, 0.6, s * 2.3); g.add(ew);
    const ew2 = makeCorridor(4.4); ew2.position.set(-4.6, 0.6, s * 2.3); g.add(ew2);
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
  // 对面看戏殿（前）：南移到 z=11.5，与主楼台基南缘 z≈3.1 留出约 5m 庭院放桌椅/摊位
  const hall = createHall({ bays: 4, wallH: 2.8, roofH: 1.7, columns: true });
  hall.position.set(0, 0, 11.5);
  g.add(hall);
  // 东西游廊（沿 z，外移至主楼/看戏殿台基之外，连接前后）
  [-1, 1].forEach((s) => {
    const corr = makeCorridor(13);
    corr.position.set(s * 7.6, 0, 4.6);
    g.add(corr);
  });
  // 戏楼庭院陈设（地面 y=0）：御道两侧品茶桌椅、游廊内侧茶摊、近主楼灯笼
  [-1, 1].forEach((s) => {
    const ts = makeTableSet(0.8); ts.position.set(s * 2.6, 0, 5.6); g.add(ts);
    const st = makeStall(0.85, s < 0 ? M.clothRed : M.clothBlue); st.position.set(s * 5.0, 0, 7.0); g.add(st);
    const lp = makeLanternPost(0.9); lp.position.set(s * 4.3, 0, 4.2); g.add(lp);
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
  // 前方泮池（薄盒水面，打 noGround 避免被误判为可站立地面）
  const pool = box(7, 0.12, 3, M.poolWater, 0, 0.06, 4.5, g);
  pool.userData.noGround = true;
  // 侧廊（外移至藏书楼台基之外，避免穿楼）
  [-1, 1].forEach((s) => {
    const corr = makeCorridor(7);
    corr.position.set(s * 8.05, 0, 0);
    g.add(corr);
  });
  // 书斋陈设：台明前廊香炉/盆景（主殿局部前廊 z≈2.35）、池畔石灯、廊下桌椅（廊石基顶 y0.22）
  const lb = makeIncenseBurner(0.85); lb.position.set(0, 0.8, 2.35); g.add(lb);
  [-1, 1].forEach((s) => {
    const bn = makeBonsai(0.8, true); bn.position.set(s * 3.4, 0.8, 2.35); g.add(bn);
    const sl = makeStoneLantern(0.9); sl.position.set(s * 4.3, 0, 4.5); g.add(sl);
    const ts = makeTableSet(0.7); ts.position.set(s * 8.05, 0.22, 1.4); g.add(ts);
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
    hb.position.set(s * 5.9, 0.6, 4.6); // 立于大月台顶面（月台顶 y0.6，x±6.5 内）
    g.add(hb);
  });
  // 祖庙陈设：月台上大香炉/铜缸、牌坊前石狮与幡旗
  const mb = makeIncenseBurner(1.3); mb.position.set(0, 0.6, 3.4); g.add(mb);
  [-1, 1].forEach((s) => {
    const mv = makeVat(1.1, M.bronze); mv.position.set(s * 4.6, 0.6, 3.2); g.add(mv);
    const ml = makeLion(1.0); ml.position.set(s * 3.4, 0, 7.4); g.add(ml);
    const mban = makeBanner('祖', 1.0, s < 0 ? M.clothRed : M.clothYellow);
    mban.position.set(s * 5.6, 0, 6.6); g.add(mban);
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
    // 方河：线法山东侧东西向长条水池（官网导览图为长矩形蓝水面；#88c 原误用 M.roofB 深色盒体，改为石岸+通透水面）
    box(15.6, 0.32, 5.4, M.stone, 0, 0.12, 0, g);                 // 石砌池岸（略大于水面形成压边）
    const pondMat = new THREE.MeshStandardMaterial({
      color: 0x4f93a3, roughness: 0.16, metalness: 0.06,
      transparent: true, opacity: 0.9, side: THREE.DoubleSide
    });
    const pondWater = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 4.4), pondMat);
    pondWater.rotation.x = -Math.PI / 2;
    pondWater.position.y = 0.3;
    pondWater.receiveShadow = true;
    g.add(pondWater);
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

  if (westSub === 'maze') {
    // 万花阵（黄花阵）：史料南北 89m、东西 59m，墙高约 1.2m 卍字雕花，中心八方西式石亭、两石狮驮宝瓶喷水。
    // 缩略比例下外框 16×10.6m，矮墙 0.9m；外圈+内回字+内部隔墙交错留口，形成迂回迷宫路网。
    const W = 16, D = 10.6, T = 0.35, H = 0.9;
    box(W, 0.24, D, M.stone, 0, 0.12, 0, g); // 平地台基
    const seg = (x, z, w, d) => box(w, H, d, M.brick, x, H / 2, z, g);
    // 外圈（南留东口、北留西口、东留南口、西留北口）
    seg(-4.5, D / 2 - T / 2, 6.6, T); seg(2.6, D / 2 - T / 2, 2.8, T);
    seg(3.3, -D / 2 + T / 2, 9.0, T); seg(-2.6, -D / 2 + T / 2, 2.8, T);
    seg(W / 2 - T / 2, -2.55, T, 5.1); seg(W / 2 - T / 2, 1.0, T, 2.0);
    seg(-W / 2 + T / 2, 2.55, T, 5.1); seg(-W / 2 + T / 2, -1.0, T, 2.0);
    // 内回字四边（中部留口，与外圈口位错开）
    seg(-3.2, 2.9, 3.2, T); seg(3.2, 2.9, 3.2, T);
    seg(-3.2, -2.9, 3.2, T); seg(3.2, -2.9, 3.2, T);
    seg(4.82, -1.45, T, 2.9); seg(4.82, 1.45, T, 2.9);
    seg(-4.82, -1.45, T, 2.9); seg(-4.82, 1.45, T, 2.9);
    // 内部隔墙（避开中心亭 x∈[-1.7,1.7]、z∈[-1.6,1.6]，口位交错迂回）
    seg(-1.2, -2.25, T, 1.3); seg(1.2, 2.25, T, 1.3);
    seg(-3.0, 0, 3.6, T); seg(3.0, 0, 3.6, T);
    // 中心八方西式亭
    const pav = createHall({ bays: 2, depth: 3.2, roofType: 'pyramid', columns: true, wallH: 1.9, roofH: 1.3, wallMat: M.western });
    pav.position.y = 0.24;
    g.add(pav);
    // 两石狮驮宝瓶（喷水铜管示意）
    [-1, 1].forEach((s) => {
      const lion = makeLion(0.7); lion.position.set(s * 2.2, 0.24, 0.5); g.add(lion);
      cyl(0.14, 0.1, 0.34, M.gold, s * 2.2, 0.24 + 0.95, 0.5, g, 10);
    });
    g.userData.colliders = [{ cx: 0, cz: 0, w: 3.4, d: 3.2 }];
    g.scale.setScalar(scale);
    return shadowify(g);
  }

  // #88c 西洋楼遗址：大水法（残拱）/远瀛观（高台残壁）。原默认分支是完整白色平顶盒，
  // 与“遗址”史实不符；改为石砌台基 + 断柱 + 残缺拱券 + 散落石块，呈现巴洛克残迹。
  if (westSub === 'ruins' || westSub === 'ruinsTall') {
    const tall = westSub === 'ruinsTall';
    const platH = tall ? 1.7 : 0.8;
    box(11.5, platH, 7.2, M.western, 0, platH / 2, 0, g);                 // 石砌台基
    box(6.4, 0.32, 1.4, M.stone, 0, 0.16, 4.1, g);                       // 前台阶
    box(5.4, 0.32, 1.2, M.stone, 0, 0.48, 3.7, g);
    const colH = tall ? 5.2 : 4.2;
    [-3.4, 3.4].forEach((cx) => {                                         // 两根主柱（带柱础/柱头）
      box(0.9, 0.4, 0.9, M.stone, cx, platH + 0.2, 0, g);
      cyl(0.34, 0.4, colH, M.western, cx, platH + 0.4 + colH / 2, 0, g, 14);
      box(0.95, 0.4, 0.95, M.stone, cx, platH + 0.4 + colH + 0.2, 0, g);
    });
    // 残缺拱券：半圆环（Torus 弧段），一侧完整、一侧断裂下垂
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.34, 10, 28, Math.PI * 0.72), M.western);
    arch.position.set(0, platH + 0.4 + colH + 0.1, 0);
    arch.rotation.z = Math.PI * 0.14;
    arch.castShadow = true; arch.receiveShadow = true;
    g.add(arch);
    // 断裂的额枋残段（错位、微倾）
    const frag = box(2.6, 0.7, 1.1, M.western, 2.6, platH + 0.4 + colH - 0.2, 0.2, g);
    frag.rotation.z = -0.12;
    if (tall) {                                                           // 远瀛观：高台之上残壁 + 壁龛
      box(8.4, 2.6, 0.8, M.western, 0, platH + 1.3, -2.6, g);
      [-2.4, 0, 2.4].forEach((nx) => box(1.1, 1.5, 0.2, M.stoneDk, nx, platH + 1.3, -2.15, g));
    }
    // 散落碎石（台基上与台前）
    for (let i = 0; i < 14; i++) {
      const s = 0.22 + Math.random() * 0.4;
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.western);
      const onPlat = i < 8;
      r.position.set((Math.random() - 0.5) * (onPlat ? 9.5 : 12), onPlat ? platH + s * 0.4 : s * 0.4,
        onPlat ? (Math.random() - 0.5) * 5.6 : 3.6 + Math.random() * 2.4);
      r.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      r.castShadow = true; r.receiveShadow = true;
      g.add(r);
    }
    g.userData.colliders = [{ cx: 0, cz: 0, w: 10.5, d: 6.4 }];
    g.scale.setScalar(scale);
    return shadowify(g);
  }

  // #88c 观水法：石屏（雕花屏风墙）+ 前柱廊 + 台基（皇帝观水法座处）
  if (westSub === 'screen') {
    box(10.5, 0.7, 6.4, M.western, 0, 0.35, 0, g);
    box(8.6, 3.6, 0.7, M.western, 0, 2.5, -1.6, g);                      // 石屏墙
    [-2.6, 0, 2.6].forEach((px) => {                                     // 三块浮雕屏心
      box(1.9, 2.4, 0.16, M.stoneDk, px, 2.5, -1.2, g);
      box(1.5, 2.0, 0.1, M.western, px, 2.5, -1.1, g);
    });
    [-3.6, -1.2, 1.2, 3.6].forEach((cx) => {                             // 屏前四根石柱
      cyl(0.26, 0.3, 3.4, M.stone, cx, 0.7 + 1.7, 1.4, g, 12);
      box(0.7, 0.3, 0.7, M.stone, cx, 4.25, 1.4, g);
    });
    box(9.2, 0.5, 1.0, M.stone, 0, 4.5, 1.4, g);                         // 柱廊额枋
    g.userData.colliders = [{ cx: 0, cz: 0, w: 9.6, d: 5.6 }];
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
// #94 几何顶点微扰：打破完美圆锥/圆球/十二面体的规则轮廓，模拟自然树冠与山石的不规则形态。
// 用顶点坐标+种子做确定性伪随机（几何只生成一次，不随帧变化）；indexed 几何共享顶点只处理一次，不会开裂。
function jitterGeo(geo, amt = 0.1, seed = 1) {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719 + seed * 4.13) * 43758.5453;
    const r = (n - Math.floor(n) - 0.5) * 2; // -1..1
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    const k = 1 + r * amt;
    pos.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// 确定性伪随机（种子固定 → 同一树种每次加载形态一致，避免布局/帧漂移）
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeTree(kind = 'pine', s = 1) {
  const g = new THREE.Group();
  // #124 历史格局树种：柳/松为绝对基调，柏/槐/桃为伴生，庭院玉兰/海棠/丁香/梧桐/石榴
  const tallTrunk = kind === 'willow' || kind === 'locust' || kind === 'phoenix';
  const trunkH = tallTrunk ? 1.9 : 1.45;
  cyl(0.15, 0.27, trunkH, M.trunk, 0, trunkH / 2, 0, g, 10);
  // 根盘：主干基部 4 根短粗楔锥外倾贴地，补强树干体积感与扎根感（干材同 M.trunk 合批，不增桶）
  let _hs = 0; for (const _ch of kind) _hs = (_hs * 31 + _ch.charCodeAt(0)) | 0;
  const rootRng = mulberry32(_hs >>> 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rootRng() * 0.5;
    const tilt = 0.62;
    const dir = new THREE.Vector3(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt));
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.11, 0.62, 6), M.trunk);
    root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    root.position.set(dir.x * 0.26, 0.26, dir.z * 0.26);
    g.add(root);
  }

  const finish = (geos, mat) => {
    let merged = null;
    try { merged = mergeGeometries(geos, false); } catch (e) { merged = null; }
    if (merged) {
      g.add(new THREE.Mesh(merged, mat));
      geos.forEach((x) => x.dispose());
    } else {
      // 合并失败兜底：逐几何独立成同材质 mesh，保证树不崩、不出现空 mesh
      geos.forEach((geo) => g.add(new THREE.Mesh(geo, mat)));
    }
  };
  const addBall = (geos, r, x, y, z, sy, seed, jit = 0.13) => {
    const geo = new THREE.SphereGeometry(r, 12, 8);
    jitterGeo(geo, jit, seed);
    geo.scale(1, sy, 1);
    geo.translate(x, y, z);
    geos.push(geo);
  };
  const addCone = (geos, r, h, x, y, z, seed, opts = {}) => {
    const geo = new THREE.ConeGeometry(r, h, opts.seg || 10, 1);
    jitterGeo(geo, opts.jit ?? 0.09, seed);
    if (opts.sx || opts.sz) geo.scale(opts.sx || 1, 1, opts.sz || 1);
    if (opts.ry) geo.rotateY(opts.ry);
    if (opts.rotX) geo.rotateX(opts.rotX);
    geo.translate(x, y, z);
    geos.push(geo);
  };
  // 松针束：沿锥冠外缘错落探出的细短锥（实心几何，无面片背面剔除问题），打断连续锥面；
  // 几何并入既有冠部合批数组，复用松/柏材质，不新增材质桶、不增 draw call。
  const addNeedleSpike = (geos, x, y, z, r, h, seed, ry) => {
    addCone(geos, r, h, x, y, z, seed, { ry, jit: 0.06, seg: 6 });
  };

  if (kind === 'willow') {
    // 绦柳/旱柳：圆润伞冠（扁球簇，避免生硬锥板）+ 一圈细密下垂枝条（枝条拂水），浅绿。
    // 冠与枝分两个同材质 mesh，根级合批时仍按 M.willow 合并，不增加 draw call。
    const dome = [];
    addBall(dome, 1.72, 0, 2.95, 0, 0.78, 31, 0.12);
    addBall(dome, 1.18, 0.92, 2.7, 0.28, 0.8, 32, 0.12);
    addBall(dome, 1.18, -0.92, 2.7, -0.22, 0.8, 33, 0.12);
    addBall(dome, 1.02, 0.12, 3.5, -0.12, 0.82, 34, 0.12);
    addBall(dome, 0.95, 0.3, 2.62, -0.85, 0.78, 35, 0.12);
    addBall(dome, 0.9, -0.35, 2.66, 0.82, 0.78, 36, 0.12);
    addBall(dome, 0.85, -0.1, 3.18, 0.6, 0.8, 37, 0.12);
    finish(dome, M.willow);
    const strands = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + (i % 2) * 0.1;
      const rr = 1.28 + (i % 4) * 0.15;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const len = 1.0 + ((i * 53) % 10) / 10 * 0.62;
      // 细锥尖朝下（rotateX(PI)），宽端接伞缘、细端垂向水面；半径小、数量多，呈柔垂丝缕
      addCone(strands, 0.095, len, x, 2.78 - len / 2, z, 40 + i, { rotX: Math.PI, jit: 0.04, seg: 6 });
    }
    finish(strands, M.willow);
  } else if (kind === 'cypress') {
    // 侧柏/圆柏（桧柏）：细高柱状常绿，深墨绿；寺庙/山体/古树群
    const geos = [];
    const rng = mulberry32(60);
    const layers = [
      { r: 0.95, h: 1.7, y: 1.75 },
      { r: 0.82, h: 1.6, y: 2.75 },
      { r: 0.66, h: 1.5, y: 3.70 },
      { r: 0.48, h: 1.35, y: 4.55 },
      { r: 0.30, h: 1.1, y: 5.25 }
    ];
    layers.forEach((L, li) => {
      const rr = L.r * (1 + (rng() - 0.5) * 0.18);
      const hh = L.h * (1 + (rng() - 0.5) * 0.14);
      const ox = (rng() - 0.5) * 0.3;
      const oz = (rng() - 0.5) * 0.3;
      addCone(geos, rr, hh, ox, L.y, oz, 60 + li, { sx: 0.95 + rng() * 0.1, sz: 0.95 + rng() * 0.1, ry: rng() * Math.PI, jit: 0.09, seg: 8 });
      if (li < 3) {
        const ca = rng() * Math.PI * 2;
        addCone(geos, rr * 0.3, hh * 0.45, ox + Math.cos(ca) * rr * 0.8, L.y + hh * 0.1, oz + Math.sin(ca) * rr * 0.8, 70 + li, { ry: rng() * Math.PI, jit: 0.08, seg: 7 });
      }
      // 外缘松针束：短细锥贴柱，随层错位探出
      const spikeN = li < 3 ? 4 : 3;
      for (let p = 0; p < spikeN; p++) {
        const pa = rng() * Math.PI * 2;
        const pr = rr * (0.8 + rng() * 0.2);
        const py = L.y + hh * 0.12 + (rng() - 0.5) * 0.25;
        addNeedleSpike(geos, ox + Math.cos(pa) * pr, py, oz + Math.sin(pa) * pr,
          0.13 + rng() * 0.05, 0.34 + rng() * 0.12, 120 + li * 10 + p, rng() * Math.PI);
      }
    });
    finish(geos, M.cypress);
  } else if (kind === 'pine') {
    // 油松：五层不规则塔冠 + 中下冠外缘松针团簇，主干明显、深绿；山体与纪念性空间骨干
    const geos = [];
    const rng = mulberry32(70);
    const layers = [
      { r: 1.55, h: 1.7, y: 1.95 },
      { r: 1.32, h: 1.6, y: 2.85 },
      { r: 1.08, h: 1.5, y: 3.70 },
      { r: 0.84, h: 1.35, y: 4.45 },
      { r: 0.58, h: 1.2, y: 5.10 }
    ];
    layers.forEach((L, li) => {
      const rr = L.r * (1 + (rng() - 0.5) * 0.22);
      const hh = L.h * (1 + (rng() - 0.5) * 0.18);
      const ox = (rng() - 0.5) * 0.45;
      const oz = (rng() - 0.5) * 0.45;
      const sx = 0.92 + rng() * 0.16;
      const sz = 0.92 + rng() * 0.16;
      addCone(geos, rr, hh, ox, L.y + (rng() - 0.5) * 0.1, oz, 70 + li, { sx, sz, ry: rng() * Math.PI, jit: 0.12, seg: 8 });
      // 中下冠外缘松针团簇：小锥错落挑出，半嵌锥面半探出，打断平直锥面
      if (li < 3) {
        const ca = rng() * Math.PI * 2;
        const cr = rr * (0.72 + rng() * 0.18);
        addCone(geos, cr * 0.34, hh * 0.55, ox + Math.cos(ca) * rr * 0.78, L.y + hh * 0.12, oz + Math.sin(ca) * rr * 0.78, 80 + li, { sx: 0.95, sz: 0.95, ry: rng() * Math.PI, jit: 0.1, seg: 7 });
      }
      // 外缘松针束：细短锥错落探出，打断锥面连续轮廓
      const spikeN = li < 3 ? 5 : 4;
      for (let p = 0; p < spikeN; p++) {
        const pa = rng() * Math.PI * 2;
        const pr = rr * (0.8 + rng() * 0.2);
        const py = L.y + hh * 0.12 + (rng() - 0.5) * 0.3;
        addNeedleSpike(geos, ox + Math.cos(pa) * pr, py, oz + Math.sin(pa) * pr,
          0.15 + rng() * 0.06, 0.4 + rng() * 0.16, 130 + li * 10 + p, rng() * Math.PI);
      }
    });
    finish(geos, M.pine);
  } else {
    // 阔叶/花树：主冠 + 错落侧冠 + 顶冠，按树种调冠幅、高度与颜色
    const cfg = {
      plane:       { mat: M.plane,       R: 1.40, y: 2.75, sy: 0.92, seed: 21 },
      blossom:     { mat: M.blossom,     R: 1.25, y: 2.70, sy: 0.95, seed: 22 },
      locust:      { mat: M.locust,      R: 1.60, y: 3.00, sy: 0.82, seed: 23 }, // 国槐：宽平浓绿
      peach:       { mat: M.peach,       R: 1.20, y: 2.70, sy: 0.95, seed: 24 }, // 碧桃/山桃：艳粉
      magnolia:    { mat: M.magnolia,    R: 1.10, y: 2.75, sy: 0.90, seed: 25 }, // 玉兰：白
      crabapple:   { mat: M.crabapple,   R: 1.12, y: 2.70, sy: 0.92, seed: 26 }, // 海棠：粉红
      lilac:       { mat: M.lilac,       R: 1.00, y: 2.55, sy: 0.95, seed: 27 }, // 丁香：紫，偏小
      phoenix:     { mat: M.phoenix,     R: 1.60, y: 3.05, sy: 0.85, seed: 28 }, // 梧桐：浅绿大冠
      pomegranate: { mat: M.pomegranate, R: 1.05, y: 2.60, sy: 0.95, seed: 29 }  // 石榴：紧凑深绿
    }[kind] || { mat: M.plane, R: 1.4, y: 2.75, sy: 0.92, seed: 21 };
    const { mat, R, y, sy, seed } = cfg;
    const geos = [];
    const rng = mulberry32(seed);
    // 主冠略压扁
    addBall(geos, R, 0, y, 0, sy * 0.9, seed, 0.14);
    // 环绕侧冠簇：方位/半径/高低/压扁错落，去标准球拼接感
    const sideN = 6;
    for (let i = 0; i < sideN; i++) {
      const a = (i / sideN) * Math.PI * 2 + rng() * 0.5;
      const rr = R * (0.55 + rng() * 0.18);
      const cr = R * (0.58 + rng() * 0.16);
      const cy = y + (rng() - 0.5) * 0.55;
      const csy = 0.82 + rng() * 0.14;
      addBall(geos, cr, Math.cos(a) * rr, cy, Math.sin(a) * rr, csy, seed + 1 + i, 0.15);
    }
    // 外缘破碎小簇：打断球冠外缘的连贯轮廓
    for (let i = 0; i < 2; i++) {
      const a = rng() * Math.PI * 2;
      const rr = R * (0.72 + rng() * 0.2);
      addBall(geos, R * (0.3 + rng() * 0.1), Math.cos(a) * rr, y + (rng() - 0.5) * 0.4, Math.sin(a) * rr, 0.85, seed + 6 + i, 0.16);
    }
    finish(geos, mat);
  }
  // 侧枝骨架：主干上段斜向挑出 2-3 根枝条托住冠层，消除“树冠悬空直筒”的低模感；
  // M.trunk 材质，随根级按干材合批，不新增 draw call。垂柳已有弯干垂丝，跳过。
  if (kind !== 'willow') {
    const branchCount = (kind === 'pine' || kind === 'cypress') ? 3 : 2;
    const y0 = trunkH * 0.72;
    const len = kind === 'pine' ? 1.05 : (kind === 'cypress' ? 0.85 : 1.0);
    for (let i = 0; i < branchCount; i++) {
      const a = (i / branchCount) * Math.PI * 2 + (kind === 'cypress' ? 0.5 : 0);
      const up = 0.62; // 仰角约 35°
      const dir = new THREE.Vector3(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.085, len, 6), M.trunk);
      br.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      br.position.set(dir.x * len / 2, y0 + dir.y * len / 2, dir.z * len / 2);
      g.add(br);
      // 二级细枝：自主枝上段挑出，上扬偏折，承托外缘冠簇，消除“主枝一杆托整冠”的骨架感
      const a2 = a + 0.55;
      const up2 = 0.95;
      const dir2 = new THREE.Vector3(Math.cos(a2) * Math.cos(up2), Math.sin(up2), Math.sin(a2) * Math.cos(up2));
      const len2 = len * 0.55;
      const p0 = dir.clone().multiplyScalar(len * 0.72);
      const br2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.045, len2, 5), M.trunk);
      br2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir2);
      br2.position.set(p0.x + dir2.x * len2 / 2, y0 + p0.y + dir2.y * len2 / 2, p0.z + dir2.z * len2 / 2);
      g.add(br2);
    }
  }
  g.scale.setScalar(s);
  shadowify(g);
  g.traverse((o) => { if (o.isMesh) o.userData.noGround = true; }); // 树冠/树干不作为可站立地面
  return g;
}

export function makeRock(s = 1) {
  // #94 细分提升 + 顶点扰动，打破低模十二面体的生硬多面感；非均匀缩放让每块山石形态不同
  const geo = jitterGeo(new THREE.DodecahedronGeometry(1, 1), 0.16, (Math.random() * 1000) | 0);
  const r = new THREE.Mesh(geo, M.rock);
  r.scale.set(s * (0.9 + Math.random() * 0.3), s * (0.62 + Math.random() * 0.18), s * (0.9 + Math.random() * 0.3));
  r.rotation.set(Math.random() * 0.6, Math.random() * Math.PI, Math.random() * 0.6);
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
    const rGeo = jitterGeo(new THREE.DodecahedronGeometry(0.55 + Math.random() * 0.35, 1), 0.14, (Math.random() * 1000) | 0);
    const r = new THREE.Mesh(rGeo, M.rockBank);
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
  guest: M.robeGuest,
  vendor: M.robeVendor,
  guard: M.robeGuard,
  child: M.robeChild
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

  // 双腿：蓝色灯笼裤（大腿+小腿两段，膝部可弯）+ 赤足（脚掌+脚趾，脚踝可补偿）。
  // 髋部 pivot 作为 legL/legR 供行走摆腿；knee/ankle 挂在 userData 供俯卧弯膝/摆脚。
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1, 0.55, 0);
    body.add(hip);
    // 大腿（髋→膝，长 0.27）
    cyl(0.1, 0.12, 0.27, NEZHA_BLUE, 0, -0.135, 0, hip, 8);
    // 膝盖节点
    const knee = new THREE.Group();
    knee.position.set(0, -0.27, 0);
    hip.add(knee);
    // 小腿（膝→踝，长 0.23）；#91 裤脚收窄（底半径 0.082），露出脚踝与赤脚
    cyl(0.11, 0.082, 0.23, NEZHA_BLUE, 0, -0.115, 0, knee, 8);
    // 脚踝节点（赤脚挂其下，俯卧时可单独旋转使脚掌平放/绷直）
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.23, 0);
    knee.add(ankle);
    // 赤脚：脚掌（前掌宽、脚跟圆，略长），#91 略放大更醒目
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), M.skin);
    foot.scale.set(1.05, 0.52, 1.62);
    foot.position.set(side * 0.015, -0.014, 0.06);
    ankle.add(foot);
    // 脚趾：前端 5 趾（中间趾略大），强化“赤脚”辨识度
    for (let i = 0; i < 5; i++) {
      const toeR = 0.022 - Math.abs(i - 2) * 0.0025;
      const toe = new THREE.Mesh(new THREE.SphereGeometry(toeR, 8, 6), M.skin);
      toe.position.set(side * 0.015 + (i - 2) * 0.028, -0.026, 0.172);
      toe.scale.set(1, 0.82, 1.35);
      ankle.add(toe);
    }
    hip.userData.knee = knee;
    hip.userData.ankle = ankle;
    return hip;
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  const kneeL = legL.userData.knee, kneeR = legR.userData.knee;
  const footL = legL.userData.ankle, footR = legR.userData.ankle;

  // 躯干：红肚兜短衣 + 黄腰边 + 胸腹黄纹
  cyl(0.17, 0.2, 0.42, NEZHA_RED, 0, 0.78, 0, body, 10);
  box(0.34, 0.08, 0.26, NEZHA_YELLOW, 0, 0.56, 0, body);           // 黄腰带
  // 胸口火莲纹：金色莲花徽章（中心珠 + 6 瓣），替代旧版方块（贴在圆柱弧面上远看像字母 M）
  const crest = new THREE.Group();
  crest.position.set(0, 0.8, 0.186);
  const crestCore = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), NEZHA_YELLOW);
  crestCore.scale.set(1, 1, 0.5);
  crest.add(crestCore);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), NEZHA_YELLOW);
    petal.scale.set(0.62, 1.35, 0.38);
    petal.position.set(Math.sin(a) * 0.046, Math.cos(a) * 0.046, 0);
    petal.rotation.z = -a;
    crest.add(petal);
  }
  body.add(crest);

  // 手臂：赤肤，肩部 pivot 前后摆臂；左手腕套乾坤圈
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.22, 0.95, 0);
    body.add(pivot);
    const arm = cyl(0.05, 0.062, 0.5, M.skin, 0, -0.25, 0, pivot, 8);
    arm.rotation.z = side * 0.14;
    // #91 手掌（圆润略扁）+ 四指 + 拇指，让“手”在摆臂时清晰可见（旧版手臂末端无手）
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), M.skin);
    palm.scale.set(0.92, 1.15, 0.62);
    palm.position.set(0, -0.545, 0.012);
    pivot.add(palm);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.034, 4, 6), M.skin);
      finger.position.set((f - 1.5) * 0.022, -0.604, 0.014);
      pivot.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.028, 4, 6), M.skin);
    thumb.position.set(side * 0.046, -0.56, 0.02);
    thumb.rotation.z = -side * 0.7;
    pivot.add(thumb);
    if (side === -1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 8, 18), M.gold);
      ring.position.set(0, -0.47, 0);
      pivot.add(ring);
    }
    return pivot;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // 右手火尖枪已按需求移除（手中不再持械，右臂保留自然摆动）

  // 头部节点（可转头 / 点头）
  const head = new THREE.Group();
  head.position.set(0, 1.18, 0);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), M.skin);
  head.add(skull);
  // —— 面部：Q 版大眼（眼白/虹膜/瞳孔/双高光/上眼线）+ 弯笑眉 + 鼻 + 张嘴笑 + 腮红 ——
  const EYE_HI_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const IRIS_NEZHA = new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.28 });
  const MOUTH_DARK = new THREE.MeshStandardMaterial({ color: 0x7c2a20, roughness: 0.6 });
  const TONGUE_MAT = new THREE.MeshStandardMaterial({ color: 0xe98b8b, roughness: 0.65 });
  const BLUSH_MAT = new THREE.MeshBasicMaterial({ color: 0xf39a9a, transparent: true, opacity: 0.5, depthWrite: false });

  // 每只眼一个 Group（原点在眼中心），眨眼/表情时整体缩放，避免眼白/瞳孔/高光错位
  const eyeL = new THREE.Group();
  const eyeR = new THREE.Group();
  eyeL.position.set(-0.074, 0.03, 0.152);
  eyeR.position.set(0.074, 0.03, 0.152);
  head.add(eyeL, eyeR);
  [-1, 1].forEach((s) => {
    const eye = s < 0 ? eyeL : eyeR;
    // #91 眼睛缩小到合理头身比（眼白半径 0.046，旧版 0.062 过大）
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 12), EYE_WHITE_MAT);
    w.scale.set(1, 1.06, 0.5);
    eye.add(w);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.029, 14, 10), IRIS_NEZHA);
    iris.scale.set(1, 1, 0.5);
    iris.position.set(0, -0.003, 0.02);
    eye.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8), EYE_MAT);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.set(0, -0.005, 0.032);
    eye.add(pupil);
    // 双眼神光（一大一小、偏左上），让眼神灵动活泼
    const hi1 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), EYE_HI_MAT);
    hi1.position.set(-0.01, 0.012, 0.04);
    eye.add(hi1);
    const hi2 = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 4), EYE_HI_MAT);
    hi2.position.set(0.009, -0.009, 0.041);
    eye.add(hi2);
    // 上眼线：沿眼白上缘的细弧，强化笑眼轮廓
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.007, 6, 18, Math.PI), EYE_MAT);
    lid.position.set(0, 0.005, 0.022);
    eye.add(lid);
  });
  // 弯笑眉（∩ 形弧，眉尾外端略上扬）；browL/browR 为 Group，供表情层驱动抬高/下压/角度
  const browL = new THREE.Group();
  const browR = new THREE.Group();
  browL.position.set(-0.074, 0.108, 0.16);
  browR.position.set(0.074, 0.108, 0.16);
  head.add(browL, browR);
  [-1, 1].forEach((s) => {
    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 14, Math.PI), EYE_MAT);
    brow.rotation.z = s * 0.1;
    (s < 0 ? browL : browR).add(brow);
  });
  // 小巧鼻子（Q 版弱化凸起）
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), M.skin);
  nose.scale.set(0.8, 1, 0.7);
  nose.position.set(0, -0.014, 0.176);
  head.add(nose);
  // 开心大笑（笑脸强化）：口腔内组（深色口腔+舌头+上排牙）随表情张合，红唇笑线固定
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.058, 0.166);
  head.add(mouth);
  const innerMouth = new THREE.Group();
  mouth.add(innerMouth);
  const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), MOUTH_DARK);
  cavity.scale.set(1.32, 0.66, 0.34);
  cavity.position.set(0, -0.01, 0);
  innerMouth.add(cavity);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), TONGUE_MAT);
  tongue.scale.set(1.32, 0.52, 0.32);
  tongue.position.set(0, -0.026, 0.012);
  innerMouth.add(tongue);
  // #91 上排牙齿（露齿笑）：5 颗小白牙沿微笑弧排列，位于口腔上缘
  const teeth = new THREE.Group();
  teeth.position.set(0, 0.006, 0.016);
  innerMouth.add(teeth);
  const TOOTH_MAT = new THREE.MeshStandardMaterial({ color: 0xfffbf2, roughness: 0.32 });
  for (let i = 0; i < 5; i++) {
    const tx = (i - 2) * 0.0125;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.0115, 0.013, 0.008), TOOTH_MAT);
    tooth.position.set(tx, Math.abs(i - 2) * 0.0022, 0);
    tooth.rotation.z = -(i - 2) * 0.06;
    teeth.add(tooth);
  }
  // 上扬红唇：嘴角明显高于唇中，弧度更大，一眼可见的笑容
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.056, 0.014, 0.02),
    new THREE.Vector3(0, -0.04, 0.026),
    new THREE.Vector3(0.056, 0.014, 0.02)
  );
  const smileTube = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 22, 0.0092, 8, false), NEZHA_RED);
  mouth.add(smileTube);
  // 嘴角笑纹（两小段上扬细弧），强化笑意
  [-1, 1].forEach((s) => {
    const dimple = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(s * 0.052, 0.012, 0.02),
        new THREE.Vector3(s * 0.067, 0.021, 0.022),
        new THREE.Vector3(s * 0.072, 0.035, 0.02)), 10, 0.0042, 6, false), NEZHA_RED);
    mouth.add(dimple);
  });
  // 淡粉腮红（孩童感、活泼可爱）
  [-1, 1].forEach((s) => {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), BLUSH_MAT);
    blush.scale.set(1, 0.62, 0.3);
    blush.position.set(s * 0.118, -0.038, 0.142);
    head.add(blush);
  });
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

  // 背部两条刚性红飘带（混天绫）已按需求移除：它们在背后交叉成 X 形“背带”，俯卧时还会翘起成红板。

  g.scale.setScalar(0.92);
  g.userData.isPerson = true;
  g.userData.role = 'nezha';
  // proneY：俯卧时 body 抬升高度（body 局部，按躯干半径贴地）；knee/foot 供俯卧弯膝与赤脚姿态补偿
  g.userData.proneY = 0.18;
  g.userData.parts = { body, head, armL, armR, legL, legR, kneeL, kneeR, footL, footR, eyeL, eyeR, browL, browR, mouth, innerMouth, teeth };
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

  // 冠帽 / 旗头 / 头巾 / 发髻（按身份区分，强化清代生活群像）
  if (role === 'lady') {
    box(0.42, 0.06, 0.16, M.hat, 0, 0.2, 0, head);
    [-1, 1].forEach((s) => {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), M.blossom);
      flower.position.set(s * 0.18, 0.24, 0);
      head.add(flower);
    });
  } else if (role === 'child') {
    // 孩童双丫髻 + 红绳
    [-1, 1].forEach((s) => {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), HAIR_MAT);
      bun.position.set(s * 0.15, 0.16, 0);
      head.add(bun);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12), M.sashRed);
      tie.position.set(s * 0.15, 0.16, 0);
      tie.rotation.y = Math.PI / 2;
      head.add(tie);
    });
  } else if (role === 'guard') {
    // 侍卫帽：黑帽 + 红缨顶 + 帽檐
    cyl(0.17, 0.2, 0.15, M.hat, 0, 0.17, 0, head, 10);
    cyl(0.21, 0.21, 0.03, M.hat, 0, 0.11, 0, head, 12);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 8), M.sashRed);
    tassel.position.y = 0.32;
    head.add(tassel);
  } else if (role === 'vendor') {
    // 商贩布头巾：裹头扁帽 + 脑后结
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 8), M.clothWhite);
    wrap.scale.set(1, 0.62, 1);
    wrap.position.y = 0.16;
    head.add(wrap);
    box(0.08, 0.12, 0.06, M.clothWhite, 0, 0.12, -0.17, head);
  } else {
    cyl(0.17, 0.2, 0.16, M.hat, 0, 0.17, 0, head, 10);
    if (role === 'official') {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M.gold);
      bead.position.y = 0.29;
      head.add(bead);
    }
  }

  // 身份随身物件
  if (role === 'vendor') {
    // 白布围裙（身前）+ 红腰带
    box(0.34, 0.62, 0.03, M.apron, 0, 0.62, 0.27, body);
    cyl(0.215, 0.215, 0.07, M.sashRed, 0, 0.98, 0, body, 10);
  } else if (role === 'guard') {
    // 左侧腰刀：刀鞘 + 刀柄 + 护手（随身体，不随手臂摆动）
    const sheath = box(0.05, 0.62, 0.05, M.woodDk, -0.24, 0.62, 0.05, body);
    sheath.rotation.z = 0.18;
    const hilt = box(0.04, 0.16, 0.04, M.blade, -0.30, 0.98, 0.05, body);
    hilt.rotation.z = 0.18;
    const guardBar = box(0.14, 0.03, 0.05, M.gold, -0.29, 0.9, 0.05, body);
    guardBar.rotation.z = 0.18;
  }

  g.scale.setScalar(role === 'child' ? 0.72 : 0.95);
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
  } else if (pose === 'work') {
    // 劳作（扫地/擦拭/摆摊）：身体微前倾，双臂交替前伸下压
    const ph = t * 4.4;
    const sw = Math.sin(ph);
    body.rotation.x = 0.2;
    armR.rotation.x = -0.95 + sw * 0.4;
    armL.rotation.x = -0.55 - sw * 0.3;
    armR.rotation.z = -0.18;
    armL.rotation.z = 0.12;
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
  jiuzhou:        { bays: 7, threeDeep: true, islandBase: true }, // 九洲清晏：后湖大岛，中轴三进大殿，主殿七楹，补全院落石岛基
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
  xushuilou:      { variant: 'western', westSub: 'tower', scale: 0.7 },
  // #88c 西部西洋楼西排：谐奇趣/海晏堂 glb 为真实尺度大组团，相邻程序化建筑收尺度并由 garden.js LAYOUT_FIX 错动避让
  wanhuazhen:     { variant: 'western', westSub: 'maze', scale: 0.8 },   // 万花阵迷宫（北排）：矩阵矮墙+中心八方亭
  yangquelong:    { variant: 'western', scale: 0.85 },   // 养雀笼（南排长廊）
  wuzhuting:      { variant: 'western', scale: 0.8 },    // 五竹亭（北排）
  fangwaiguan:    { variant: 'western', scale: 0.85 },   // 方外观（海晏堂正西）
  xianfashan:     { variant: 'western', westSub: 'hill', scale: 0.7 },
  xianfahua:      { variant: 'western', westSub: 'wall', scale: 0.8 },
  fanghe:         { variant: 'western', westSub: 'pond', scale: 0.85 },
  // #88c 西洋楼遗址形制：大水法残拱、远瀛观高台残壁、观水法石屏柱廊（替代完整白盒）；
  // 缩到 0.65 并由 garden.js LAYOUT_FIX 沿南北轴拉开，避免三处遗址 AABB 叠压
  dashuifa:       { variant: 'western', westSub: 'ruins', scale: 0.65 },
  yuanyingguan:   { variant: 'western', westSub: 'ruinsTall', scale: 0.65 },
  guanshuifa:     { variant: 'western', westSub: 'screen', scale: 0.65 },
  huayuanmen:     { variant: 'western', westSub: 'gate' },
  xinghuachunguan:{ variant: 'village' },
  duojiaruyun:    { variant: 'village' },
  beiyuanshancun: { variant: 'village' },
  xifengxiuse:    { variant: 'mountain' },
  wulingchunse:   { variant: 'mountain' },
  shizilin:       { variant: 'mountain', scale: 0.65 },
  // #86a 绮春园西岸/北岸密集景点：缩开间，避免院落屋顶穿插、道路压殿身
  chunzezhai:      { bays: 3 },
  shengdongshi:    { bays: 3 },
  zhuangyanfajie:  { bays: 3 },
  tianxinshuimian: { bays: 3 },
  zhanshiyinglv:   { bays: 3 },
  xianrenchenglu:  { bays: 3 },
  // #86b/#88 v2 长春园南缘与湖中岛群（官网总览单图校准 + AABB 校验：0 重叠、岛全在水中）
  danhuaitang:    { bays: 9, scale: 0.45 }, // 澹怀堂：宫门内九楹正殿（九开间灰瓦卷棚歇山），收尺度贴南缘
  ruyuan:         { bays: 5, scale: 0.45 }, // 如园：仿南京瞻园，正殿延清堂五间
  jianyuan:       { bays: 4, scale: 0.26, waterside: true }, // 鉴园：极东缘贴墙狭长半岛
  siyongzhai:     { variant: 'island', scale: 0.7 },  // 思永斋：湖西南岛（工字殿十七楹形制留 #88 细化）
  haiyuekaijin:   { variant: 'island', scale: 0.7 },   // 海岳开襟：西湖湾圆岛
  hanyuelou:      { bays: 3, scale: 0.4 },  // 涵月楼：西南岸临水楼阁
  qianyuan:       { bays: 3, scale: 0.42 }, // 蒨园（茜园）：南缘单行西端
  haoranting:     { bays: 3, scale: 0.8 }, // 浩然亭：蒨园东、澹怀西临水亭
  // 北岸寺群（湖外半岛，#88c 按实测 AABB 缩尺度：寺庙 0.6、泽兰堂院落 0.5，避免屋顶连片穿插）
  fahuisi:        { scale: 0.6 },
  baoxiangsi:     { scale: 0.6 },
  zelantang:      { scale: 0.5 },
  // shizilin 见上方 #86a 块（variant:'mountain'），此处不重复；其 scale 在原条目补 0.65
  // #88c 转湘帆：泽兰堂与狮子林之间的临水帆形水榭（官网寺群带）
  zhuanxiangfan:  { variant: 'waterside', scale: 0.55 },
  // #88 含经堂—淳化轩共用 garden.js addLakeIsland(72,-34,28,17) 大岛平台（故此处 islandBase:false，
  // 院落由 ISLAND_HOLES 抬升 0.15 落在共享石岛台上）；玉玲珑馆/映清斋为独立水中岛，自动岛基+完整环驳岸。
  hanjingtang:    { bays: 5, scale: 0.5 },  // 含经堂：共享大岛西部，五楹正殿
  chunhuaxuan:    { bays: 4, scale: 0.45 },  // 淳化轩：共享大岛东部（淳化阁帖）
  yulinglongguan: { bays: 4, scale: 0.5, islandBase: true, ringBank: true }, // 玉玲珑馆：湖东独立岛
  yingqingzhai:   { bays: 3, scale: 0.48, islandBase: true, ringBank: true }   // 映清斋：玉玲珑东南水岛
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
  if (override.bays) bays = override.bays; // #86a ID_OVERRIDES 显式开间优先（含仅指定 bays 的密集点）
  if (override.scale) scale = override.scale; // #86b 显式缩放（九楹正殿/小院落收尺度，避免压道路邻园）

  return { variant, bays, levels, roofMat, wallMat: M.wall, waterside, scale, westSub, threeDeep: !!override.threeDeep, islandBase: !!override.islandBase, islandW: override.islandW ?? null, islandD: override.islandD ?? null, islandCZ: override.islandCZ ?? null, islandCX: override.islandCX ?? 0, ringBank: !!override.ringBank, watersidePavilion: /亭|榭/.test(text) };
}

/* 主入口：按规格生成建筑组 */
export function buildBuilding(scene) {
  const spec = classifyScene(scene);
  pendingPlaqueName = scene.name || ''; // 本场景第一个够规格的主殿挂殿名匾额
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

/* 供 npc.js 等独立人物/植被模块复用的基础工具 */
export { box, cyl, shadowify, buildNezha };
