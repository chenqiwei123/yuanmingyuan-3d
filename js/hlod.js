/* ============================================================================
 * #120 建筑远距 HLOD（Hierarchical Level Of Detail，对齐和平精英人群/建筑远距代理）
 *
 * 背景：#115 静态合批后，garden 总览仍有 166 个静态根 / 4847 个 mesh（约占 80% draw call），
 *      其中 94 景建筑根在总览机位（相机高 64、水平距离约 90）普遍距相机 100–230m，
 *      单栋在屏幕上仅 20–60px，精模的多材质/细部完全不可辨。
 *
 * 做法（安全、形状零损失）：
 *  - 合批之后，对每个“白名单静态根”（userData.sceneId 或 staticRoot，与 merge.js 同口径）
 *    把根内【全部】mesh 的几何烘焙到根局部空间，按材质色写顶点色，再 mergeGeometries 成
 *    【单个 Mesh】远距代理（1 draw call / 根）。几何与精模完全相同（不做减面/不做方块化），
 *    仅把多材质在远距扁平化为顶点色，故远距视觉等价、近景自动切回精模。
 *  - 含 InstancedMesh / SkinnedMesh 的根（树木/石件实例、动画件）跳过，避免破坏实例/骨骼。
 *  - 距离迟滞切换（enter/exit 双阈值）防止临界距离来回跳变（pop）。
 *  - 只切换根内 mesh 的 visible，不重构层级、不碰碰撞/地面/标签/点击热区（热区是独立隐形球）。
 *  - 代理 castShadow=false（远距不投阴影，省阴影 pass），receiveShadow=true。
 *
 * 用法：
 *   import { buildSceneHlod, updateSceneHlod } from './hlod.js';
 *   const hlod = buildSceneHlod(scene, { enter: 105, exit: 92 });
 *   // 每帧（可节流）：updateSceneHlod(hlod.entries, camera);
 *   // 调试：window.__DEBUG.hlod.force('proxy'|'detail'|'auto')
 * ========================================================================== */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KEEP_ATTRS = ['position', 'normal', 'uv', 'color'];

/* 取一个 mesh 的代表色（多材质取第一个；无材质用白）。 */
function representativeColor(mesh, target) {
  target.setRGB(1, 1, 1);
  const m = mesh.material;
  if (!m) return target;
  if (Array.isArray(m)) { if (m[0] && m[0].color) target.copy(m[0].color); }
  else if (m.color) target.copy(m.color);
  return target;
}

/* 为整个场景构建远距 HLOD 代理。返回 { entries, stats, proxyMat }。 */
export function buildSceneHlod(scene, opts = {}) {
  const enter = opts.enter != null ? opts.enter : 105; // 精模→代理：距离 ≥ enter
  const exit = opts.exit != null ? opts.exit : 92;     // 代理→精模：距离 < exit（迟滞）
  const predicate = opts.predicate || ((c) =>
    c && c.isGroup && !(c.userData && c.userData.noMerge) &&
    (c.userData.sceneId || c.userData.staticRoot));
  // tour 等含真实 glb/PBR 贴图根的页面置 true：跳过任何带贴图材质的根，避免远距顶点色代理丢失贴图。
  // 默认 false（garden 程序化材质），行为与 #120a 已验证版本完全一致。
  const skipTextured = opts.skipTextured === true;

  const roots = scene.children.filter(predicate);
  scene.updateMatrixWorld(true);

  const proxyMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide
  });

  const entries = [];
  const stats = { roots: 0, proxies: 0, skipped: 0, meshesBaked: 0, tris: 0, failed: 0, enter, exit };
  const invRoot = new THREE.Matrix4();
  const col = new THREE.Color();

  for (const root of roots) {
    // 跳过含实例化/骨骼的根（树、石件、动画件），它们有独立的实例/动画管线；
    // skipTextured 时再跳过带 PBR 贴图的根（真实 glb 精模），保留其贴图细节。
    let hasInstanced = false, hasTextured = false;
    root.traverse((o) => {
      if (o.isInstancedMesh || o.isSkinnedMesh) hasInstanced = true;
      if (skipTextured && o.isMesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m && (m.map || m.normalMap || m.roughnessMap || m.metalnessMap || m.emissiveMap || m.aoMap)) { hasTextured = true; break; }
        }
      }
    });
    if (hasInstanced || hasTextured) { stats.skipped++; continue; }

    const detail = [];
    const geos = [];
    let tris = 0;
    let ok = true;
    invRoot.copy(root.matrixWorld).invert();

    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      if (o.userData && o.userData._hlodProxy) return;
      const g0 = o.geometry;
      if (!g0 || !g0.attributes || !g0.attributes.position) return;
      detail.push(o);
      try {
        let g = g0.index ? g0.toNonIndexed() : g0.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          const n0 = g.attributes.position.count;
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n0 * 2), 2));
        }
        // 世界空间 → 根局部空间
        g.applyMatrix4(o.matrixWorld);
        g.applyMatrix4(invRoot);
        // 顶点色 = 材质代表色（线性工作空间，与渲染一致）
        representativeColor(o, col);
        const n = g.attributes.position.count;
        const colors = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        for (const name of Object.keys(g.attributes)) {
          if (!KEEP_ATTRS.includes(name)) g.deleteAttribute(name);
        }
        g.groups = [];
        geos.push(g);
        tris += n / 3;
      } catch (e) {
        ok = false;
      }
    });

    if (!ok || geos.length === 0) {
      geos.forEach((g) => g.dispose());
      stats.failed++;
      continue;
    }

    let merged = null;
    try { merged = mergeGeometries(geos, false); } catch (e) { merged = null; }
    geos.forEach((g) => g.dispose());
    if (!merged) { stats.failed++; continue; }

    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const proxy = new THREE.Mesh(merged, proxyMat);
    proxy.userData._hlodProxy = true;
    proxy.castShadow = false;
    proxy.receiveShadow = true;
    proxy.visible = false;
    root.add(proxy);

    // 代理包围球中心（根局部 → 世界），用于距离判定
    const center = merged.boundingSphere.center.clone().applyMatrix4(root.matrixWorld);

    entries.push({ root, detail, proxy, center, mode: 'detail', enter, exit });
    stats.roots++;
    stats.proxies++;
    stats.meshesBaked += detail.length;
    stats.tris += Math.round(tris);
  }

  return { entries, stats, proxyMat };
}

/* 按相机距离切换每个根的精模/代理。force: 'auto' | 'proxy' | 'detail'（调试/截图用）。 */
export function updateSceneHlod(entries, camera, force = 'auto') {
  let proxied = 0, detailed = 0, changed = 0;
  const cp = camera.position;
  for (const e of entries) {
    const d = cp.distanceTo(e.center);
    let wantProxy;
    if (force === 'proxy') wantProxy = true;
    else if (force === 'detail') wantProxy = false;
    else if (e.mode === 'detail') wantProxy = d >= e.enter;
    else wantProxy = d >= e.exit; // 已在代理态：近到 exit 以内才切回，迟滞防抖

    if (wantProxy && e.mode !== 'proxy') {
      e.mode = 'proxy';
      e.proxy.visible = true;
      for (const m of e.detail) m.visible = false;
      changed++;
    } else if (!wantProxy && e.mode === 'proxy') {
      e.mode = 'detail';
      e.proxy.visible = false;
      for (const m of e.detail) m.visible = true;
      changed++;
    }
    if (e.mode === 'proxy') proxied++; else detailed++;
  }
  return { proxied, detailed, changed };
}
