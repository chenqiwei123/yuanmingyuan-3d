// #136 GLB 精模管线共享工具（沉淀自 PoC v20，主站转正复用）
// 职责：纯几何/材质/加载归一化工具 + placeModel 加载器；不含场景搭建与动作循环（各页按场景自行驱动）
import * as THREE from 'three';

// 关闭某材质的卡通描边（地面/水面/池壁等大平面，或高模 PBR 建筑在 OutlineEffect 下避免黑团）
export function noOutline(m) {
  if (m) m.userData.outlineParameters = { visible: false };
  return m;
}

// 收集模型内全部材质（去重），供远景描边 LOD 等遍历使用
export function collectMaterials(root) {
  const mats = [];
  root.traverse((o) => {
    if (o.isMesh) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) if (m && !mats.includes(m)) mats.push(m);
    }
  });
  return mats;
}

// 统计三角面数
export function countTris(root) {
  let n = 0;
  root.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry;
      if (g.index) n += g.index.count / 3;
      else if (g.attributes.position) n += g.attributes.position.count / 3;
    }
  });
  return Math.round(n);
}

// 骨骼感知世界包围盒：SkinnedMesh 用 computeBoundingBox（考虑骨骼蒙皮），普通 Mesh 用 geometry box
export function computeWorldBox(root) {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    let local = null;
    if (o.isSkinnedMesh) {
      try { o.computeBoundingBox(); local = o.boundingBox; } catch (e) { local = null; }
    } else {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      local = o.geometry.boundingBox;
    }
    if (local && !local.isEmpty()) box.union(local.clone().applyMatrix4(o.matrixWorld));
  });
  return box;
}

// 创建 GLB 模型加载器：归一化缩放 / 接地或中心对齐 / 描边与光泽开关 / 骨骼动画挂载
// loader: GLTFLoader 实例；scene: 场景；mixers: 全局 AnimationMixer 数组；loaded: 状态字典（外部持有，便于状态文本读取）
export function createPlacer(loader, scene, mixers, loaded) {
  function placeModel(url, opt) {
    return new Promise((resolve) => {
      loader.load(url, (gltf) => {
        const root = gltf.scene;
        const holder = new THREE.Group();
        holder.add(root);
        scene.add(holder);
        root.updateMatrixWorld(true);
        let box = computeWorldBox(root);
        let size = box.getSize(new THREE.Vector3());
        // 归一化参考轴：targetLen 按 lenAxis（默认最大轴），targetH 按 Y
        let ref;
        if (opt.targetLen) {
          const ax = opt.lenAxis || 'max';
          ref = ax === 'x' ? size.x : ax === 'y' ? size.y : ax === 'z' ? size.z : Math.max(size.x, size.y, size.z);
        } else if (opt.targetH) {
          ref = size.y;
        } else {
          ref = 1;
        }
        const s = opt.targetLen ? opt.targetLen / ref : opt.targetH ? opt.targetH / size.y : (opt.scale || 1);
        root.scale.setScalar(s);
        root.updateMatrixWorld(true);
        box = computeWorldBox(root);
        if (opt.center) {
          // 中心对齐 holder 原点（鱼/鸟/鸭等悬空或浮水模型）
          const c = box.getCenter(new THREE.Vector3());
          root.position.x -= c.x; root.position.y -= c.y; root.position.z -= c.z;
        } else {
          // 落地对齐：最低点到 holder 原点（建筑/树/站立角色与鹅）
          root.position.y -= box.min.y;
        }
        holder.position.set(opt.x || 0, opt.y || 0, opt.z || 0);
        holder.rotation.y = opt.rotY || 0;
        root.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true; o.receiveShadow = true;
            if (opt.glossy) {
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              mats.forEach((m) => { if (m && 'envMapIntensity' in m) m.envMapIntensity = 1.6; });
            }
            // 高模 PBR 建筑在 OutlineEffect 下因复杂重叠/doubleSided 会被黑色描边覆盖，单独关闭描边保持写实
            if (opt.noOutline) {
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              mats.forEach((m) => { if (m) m.userData.outlineParameters = { visible: false }; });
            }
          }
        });
        let mixer = null;
        if (gltf.animations && gltf.animations.length) {
          mixer = new THREE.AnimationMixer(root);
          const clip = gltf.animations.find((a) => a.name === opt.anim)
            || gltf.animations.find((a) => a.name && a.name.includes(opt.anim || ''))
            || gltf.animations[0];
          mixer.clipAction(clip).play();
          mixers.push(mixer);
        }
        box = computeWorldBox(root);
        size = box.getSize(new THREE.Vector3());
        const info = {
          name: opt.name, ok: true, tris: countTris(root),
          clips: (gltf.animations || []).map((a) => a.name || '(unnamed)'),
          size: { x: +size.x.toFixed(2), y: +size.y.toFixed(2), z: +size.z.toFixed(2) },
          height: +size.y.toFixed(2), length: +Math.max(size.x, size.z).toFixed(2)
        };
        loaded[opt.name] = info;
        resolve({ holder, root, mixer, info, clips: gltf.animations || [] });
      }, undefined, (err) => {
        loaded[opt.name] = { name: opt.name, ok: false, error: String((err && err.message) || err) };
        resolve(null);
      });
    });
  }
  return placeModel;
}
