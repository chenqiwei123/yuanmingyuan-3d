/* ============================================================================
 * #115 静态合批（降 draw call，对齐和平精英静态物合批/HLOD 思路）
 *
 * 核心：在“同一父节点下、同材质 + 同几何属性集、无子女的静态 Mesh 兄弟”之间
 * 合并为一个 Mesh（各几何烘焙到父节点局部空间，合并体仍挂在原父节点下）。
 *
 * 安全约束（与碰撞/地面/相机射线/动画系统解耦）：
 *  - 只替换叶子 Mesh，绝不删除/移动任何 Group，故 solid/footprint/noCamBlock/noGround
 *    等层级 userData、相机射线父链、碰撞与地面烘焙数据全部保留；
 *  - 跳过 InstancedMesh/SkinnedMesh/多材质/透明/Basic/Shader/不可见/带 noMerge 的件；
 *  - 几何统一转非索引并只保留 position/normal/uv（缺 normal/uv 补全），保证 mergeGeometries 一致；
 *  - 任一桶合并失败则原样保留（安全回退），不影响画面；不 dispose 原始几何（可能被共享）；
 *  - 仅对“白名单静态根”生效：userData.sceneId（94 景）或 userData.staticRoot（全局静态物），
 *    动态根（NPC/玩家/鱼/鸟/野生动物/GLB/玩法件）一律不打标，天然不参与。
 *
 * 用法：
 *   import { mergeSceneRoots, markStatic } from './merge.js';
 *   markStatic(group);                 // 标记一个全局静态根
 *   const stats = mergeSceneRoots(scene); // 构建完成、首帧前调用一次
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

/* 遍历 scene 直接子节点，对“白名单静态根”执行合批并汇总。
 * 默认白名单：userData.sceneId（94 景）或 userData.staticRoot（显式标记的全局静态物）。
 * 可通过 opts.predicate 自定义；opts.skipNoMerge 默认为 true。 */
export function mergeSceneRoots(scene, opts = {}) {
  const total = { roots: 0, groups: 0, buckets: 0, meshesIn: 0, meshesOut: 0, removed: 0, failed: 0 };
  if (!scene || !scene.children) return total;
  const predicate = opts.predicate || ((c) =>
    c && c.isGroup && !(c.userData && c.userData.noMerge) &&
    (c.userData.sceneId || c.userData.staticRoot));
  const roots = scene.children.filter(predicate);
  for (const r of roots) {
    const s = mergeStaticGroup(r);
    total.roots++;
    total.groups += s.groups;
    total.buckets += s.buckets;
    total.meshesIn += s.meshesIn;
    total.meshesOut += s.meshesOut;
    total.removed += s.removed;
    total.failed += s.failed;
  }
  total.matchedRoots = roots.length;
  return total;
}
