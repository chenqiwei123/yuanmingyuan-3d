/* ============================================================================
 * 静态合批（降 draw call，对齐和平精英静态物合批/HLOD 思路）
 *
 * 两层能力：
 *  1) mergeStaticGroup(root)：#115 同父同材质叶子 Mesh 兄弟合批（保守、保留层级）。
 *  2) mergeRootByMaterial(root)：#122 近场根级按材质合批——对一个白名单静态根收集全部
 *     可合并静态 mesh，按材质 UUID 分桶，几何烘焙到“根局部空间”，每材质合并为一个 mesh，
 *     保材质/贴图/阴影/sceneId/noGround；在 HLOD 之前执行。
 *  3) mergeGlbRoot(root)：#122 异步 glb 静态根的“动画安全”合批——先解析 glTF 动画实际
 *     驱动的节点并标 noMerge（剪枝整棵子树），其余静态 mesh 走根级合批，动画节点原样保留。
 *
 * 安全约束（与碰撞/地面/相机射线/动画系统解耦）：
 *  - 只替换叶子 Mesh，绝不删除/移动任何 Group，故 solid/footprint/noCamBlock/noGround
 *    等层级 userData、相机射线父链、碰撞与地面烘焙数据全部保留；
 *  - 跳过 InstancedMesh/SkinnedMesh/多材质/透明/Basic/Shader/不可见/带 morph/noMerge/
 *    交互件（poemId/checkinId/interactive/clickable/hotTarget/npcId/spotId/_hlodProxy）；
 *  - 几何统一转非索引并只保留 position/normal/uv（带 vertexColors 时保留 color），保证 mergeGeometries 一致；
 *  - 任一桶合并失败则原样保留（安全回退），不影响画面；不 dispose 原始几何（可能被共享）；
 *  - 仅对“白名单静态根”生效：userData.sceneId（94 景）、userData.staticRoot（全局静态物）
 *    或 userData.rootBatch（#122 空间分块根，如树 chunk；HLOD 谓词只认 sceneId/staticRoot，
 *    故 rootBatch 根不会被 HLOD 误代理），动态根（NPC/玩家/鱼/鸟/野生动物/GLB 动画件）天然不参与。
 *
 * 用法：
 *   import { mergeSceneRoots, markStatic, mergeGlbRoot } from './merge.js';
 *   markStatic(group);                 // 标记一个全局静态根
 *   const stats = mergeSceneRoots(scene, { rootBatch: true }); // 构建完成、首帧前调用一次
 *   mergeGlbRoot(glbRoot, { mixer, clips });                  // 异步 glb 加载后动画安全合批
 * ========================================================================== */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* 标记静态根（链式返回原对象，便于 scene.add(markStatic(g))） */
export function markStatic(root) {
  if (root && root.userData) root.userData.staticRoot = true;
  return root;
}

/* 标记动态根，使其在任何遍历中都被跳过（双保险） */
export function markNoMerge(root) {
  if (root && root.userData) root.userData.noMerge = true;
  return root;
}

/* 合并单个根内所有“同父同材质叶子 Mesh 兄弟”。返回统计对象。 */
export function mergeStaticGroup(root) {
  const stats = { roots: 0, groups: 0, buckets: 0, meshesIn: 0, meshesOut: 0, removed: 0, failed: 0 };
  if (!root || !root.isGroup) return stats;
  if (root.userData && root.userData.noMerge) return stats;

  const groups = [];
  root.traverse((o) => { if (o.isGroup && !(o.userData && o.userData.noMerge)) groups.push(o); });

  // 自底向上：先合并深层父节点的直接子 mesh，再处理上层；合并体是 Mesh 不会被重复收集
  for (let gi = groups.length - 1; gi >= 0; gi--) {
    const p = groups[gi];
    const buckets = new Map();
    const kids = p.children;
    for (let ci = 0; ci < kids.length; ci++) {
      const ch = kids[ci];
      if (!ch.isMesh || ch.isInstancedMesh || ch.isSkinnedMesh) continue;
      if (ch.children && ch.children.length) continue; // 有子节点的 mesh 不合并，避免孤儿
      const u = ch.userData || {};
      if (u.noMerge) continue;
      const m = ch.material;
      if (!m || Array.isArray(m)) continue;
      if (m.transparent || m.isMeshBasicMaterial || m.isMeshShaderMaterial) continue;
      if (!(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial)) continue;
      if (!ch.visible) continue;
      const g = ch.geometry;
      if (!g || !g.attributes || !g.attributes.position) continue;
      // 归一化后所有候选几何都只有 position/normal/uv 且非索引，故按材质 UUID 分桶即可
      const key = m.uuid;
      let b = buckets.get(key);
      if (!b) { b = { mat: m, items: [] }; buckets.set(key, b); }
      b.items.push(ch);
    }

    buckets.forEach((b) => {
      if (b.items.length < 2) return;
      const geos = [];
      let cast = false, recv = false, ok = true;
      for (const mesh of b.items) {
        try {
          if (mesh.matrixAutoUpdate) mesh.updateMatrix();
          let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
          if (!geo.attributes.normal) geo.computeVertexNormals();
          if (!geo.attributes.uv) {
            const n = geo.attributes.position.count;
            geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
          }
          // 只保留合并所需属性，删除 color/morph 等不一致属性，避免 mergeGeometries 失败
          for (const name of Object.keys(geo.attributes)) {
            if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
          }
          geo.groups = []; // 单材质合并，忽略源几何的材质组
          geo.applyMatrix4(mesh.matrix); // 烘焙到父节点局部空间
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
      p.add(merged);
      for (const mesh of b.items) p.remove(mesh);

      stats.buckets++;
      stats.removed += b.items.length;
      stats.meshesIn += b.items.length;
      stats.meshesOut += 1;
    });
    if (buckets.size) stats.groups++;
  }
  stats.roots++;
  return stats;
}

/* #122 近场根级按材质合批：把一个白名单静态根内“所有可合并静态 mesh”按材质 UUID 分桶，
 * 几何烘焙到根局部空间，每材质合并为一个 mesh（合并体挂回根）。返回统计对象。
 * 与 mergeStaticGroup 的区别：不要求同父，跨整个根收集，适合 94 景建筑根 / 树 chunk / glb 静态部分。 */
export function mergeRootByMaterial(root, opts = {}) {
  const stats = { roots: 1, buckets: 0, meshesIn: 0, meshesOut: 0, removed: 0, failed: 0 };
  if (!root || !root.isGroup) return stats;
  if (root.userData && root.userData.noMerge) return stats;

  const INTERACT_KEYS = ['poemId', 'checkinId', 'interactive', 'clickable', 'hotTarget', 'npcId', 'spotId', '_hlodProxy'];

  // 先刷新整棵子树世界矩阵，再求“世界 -> 根局部”的逆矩阵
  root.updateWorldMatrix(true, true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const candidates = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh || o.isSkinnedMesh) return;
    if (o.children && o.children.length) return; // 有子节点的 mesh 不合并，避免孤儿/动画层级
    const u = o.userData || {};
    if (u.noMerge) return;
    for (const k of INTERACT_KEYS) { if (u[k] != null) return; }
    if (!o.visible) return;
    const m = o.material;
    if (!m || Array.isArray(m)) return;
    if (m.transparent || m.isMeshBasicMaterial || m.isMeshShaderMaterial) return;
    if (!(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial)) return;
    const g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position) return;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    candidates.push(o);
  });

  const buckets = new Map();
  for (const mesh of candidates) {
    const key = mesh.material.uuid;
    let b = buckets.get(key);
    if (!b) { b = { mat: mesh.material, items: [] }; buckets.set(key, b); }
    b.items.push(mesh);
  }

  const rootSceneId = root.userData.sceneId;
  const rootStatic = !!(root.userData.staticRoot || root.userData.rootBatch);
  const rootNoGround = !!root.userData.noGround;

  buckets.forEach((b) => {
    if (b.items.length < 2) return; // 单 mesh 桶无收益，保留原样
    const geos = [];
    let cast = false, recv = false, ok = true, allNoGround = true;
    for (const mesh of b.items) {
      try {
        if (mesh.matrixAutoUpdate) mesh.updateMatrix();
        let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        if (!geo.attributes.normal) geo.computeVertexNormals();
        if (!geo.attributes.uv) {
          const n = geo.attributes.position.count;
          geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
        }
        // 只保留合并所需属性；带 vertexColors 时保留 color，其余（morph 等）删除避免不一致
        const keep = new Set(['position', 'normal', 'uv']);
        if (geo.attributes.color) keep.add('color');
        for (const name of Object.keys(geo.attributes)) {
          if (!keep.has(name)) geo.deleteAttribute(name);
        }
        geo.groups = []; // 单材质合并，忽略源几何材质组
        const toRoot = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
        geo.applyMatrix4(toRoot); // 烘焙到根局部空间
        geos.push(geo);
        if (mesh.castShadow) cast = true;
        if (mesh.receiveShadow) recv = true;
        if (!(mesh.userData && mesh.userData.noGround)) allNoGround = false;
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
    // 根标记透传，保持 HLOD/地面/点击口径一致
    if (rootSceneId != null) merged.userData.sceneId = rootSceneId;
    if (rootStatic) merged.userData.staticRoot = true;
    if (rootNoGround || allNoGround) merged.userData.noGround = true;
    root.add(merged);
    for (const mesh of b.items) { if (mesh.parent) mesh.parent.remove(mesh); }

    stats.buckets++;
    stats.removed += b.items.length;
    stats.meshesIn += b.items.length;
    stats.meshesOut += 1;
  });

  // 若根带相机阻挡球（addCameraBlocker 预计算），合批后用新包围盒刷新，避免阻挡球失配
  if (root.userData && root.userData._camSphere) {
    try {
      const box = new THREE.Box3().setFromObject(root);
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      root.userData._camSphere.center.copy(sphere.center);
      root.userData._camSphere.radius = sphere.radius;
    } catch (e) { /* 刷新失败不影响渲染 */ }
  }
  return stats;
}

/* #122 异步 glb 静态根的“动画安全”根级合批（海晏堂/谐奇趣等真实精模在首帧合批之后才异步加载，
 * 且自带 glTF 动画：谐奇趣含鱼/喷泉水柱/12 鸟+鸟颈共 26 个轨道）。
 * 做法：先解析动画实际驱动的节点（优先 AnimationMixer._actions 的 PropertyBinding.node，
 * 回退按 track 名匹配 node.name/uuid），把这些节点标记 noMerge（mergeRootByMaterial 会剪枝整棵子树），
 * 其余静态 mesh 仍按材质 UUID 分桶合并；动画节点原样保留、继续由 mixer 驱动。
 * opts.mixer：已 play 的 AnimationMixer（调用前可先 mixer.update(0.01) 强制填充绑定）；
 * opts.clips：gltf.animations（无 mixer 时按轨道名解析）。返回 {animNodes,animated,rootAnimated,stats,error}。 */
export function mergeGlbRoot(root, opts = {}) {
  const info = { animNodes: 0, animated: false, rootAnimated: false, stats: null, error: null };
  if (!root || !root.isGroup) return info;
  const animNodes = new Set();
  const resolveTracks = (clips) => {
    for (const clip of (clips || [])) {
      for (const tr of (clip.tracks || [])) {
        const nm = tr.name || '';
        const dot = nm.lastIndexOf('.');
        const target = dot >= 0 ? nm.slice(0, dot) : nm;
        if (!target) continue;
        root.traverse((o) => { if (o !== root && (o.name === target || o.uuid === target)) animNodes.add(o); });
      }
    }
  };
  if (opts.mixer && opts.mixer._actions) {
    for (const action of opts.mixer._actions) {
      const bindings = action._propertyBindings || [];
      for (const pb of bindings) { if (pb && pb.node) animNodes.add(pb.node); }
      if (action._clip) resolveTracks([action._clip]);
    }
  }
  if (animNodes.size === 0 && opts.clips) resolveTracks(opts.clips);
  info.animNodes = animNodes.size;
  if (animNodes.has(root)) { info.rootAnimated = true; return info; } // 根自身被动画驱动：整体跳过，避免冻结
  for (const n of animNodes) { if (n !== root && n.userData) n.userData.noMerge = true; }
  info.animated = animNodes.size > 0;
  try { info.stats = mergeRootByMaterial(root, opts); }
  catch (e) { info.error = String((e && e.message) || e); }
  return info;
}

/* 遍历 scene 直接子节点，对“白名单静态根”执行合批并汇总。
 * 默认白名单：userData.sceneId（94 景）、userData.staticRoot（显式标记的全局静态物）、
 * 或 userData.rootBatch（#122 空间分块根）。
 * opts.rootBatch !== false（默认 true）：sceneId / rootBatch 根走根级按材质合批；
 *   其余 staticRoot（includeStaticRoots 默认 false）走 #115 同父兄弟合批。
 * opts.includeStaticRoots === true 时 staticRoot 也走根级合批。 */
export function mergeSceneRoots(scene, opts = {}) {
  const total = {
    roots: 0, groups: 0, buckets: 0, meshesIn: 0, meshesOut: 0, removed: 0, failed: 0,
    rootBuckets: 0, rootMeshesIn: 0, rootMeshesOut: 0, rootRemoved: 0, rootFailed: 0,
    rootBatch: false, matchedRoots: 0,
  };
  if (!scene || !scene.children) return total;
  const rootBatch = opts.rootBatch !== false;
  const includeStaticRoots = opts.includeStaticRoots === true;
  const predicate = opts.predicate || ((c) =>
    c && c.isGroup && !(c.userData && c.userData.noMerge) &&
    (c.userData.sceneId || c.userData.staticRoot || c.userData.rootBatch));
  const roots = scene.children.filter(predicate);
  total.rootBatch = rootBatch;
  for (const r of roots) {
    let s;
    if (rootBatch && (r.userData.sceneId || includeStaticRoots || r.userData.rootBatch)) {
      s = mergeRootByMaterial(r, opts);
      total.rootBuckets += s.buckets;
      total.rootMeshesIn += s.meshesIn;
      total.rootMeshesOut += s.meshesOut;
      total.rootRemoved += s.removed;
      total.rootFailed += s.failed;
    } else {
      s = mergeStaticGroup(r);
    }
    total.roots++;
    total.groups += s.groups || 0;
    total.buckets += s.buckets;
    total.meshesIn += s.meshesIn;
    total.meshesOut += s.meshesOut;
    total.removed += s.removed;
    total.failed += s.failed;
  }
  total.matchedRoots = roots.length;
  return total;
}
