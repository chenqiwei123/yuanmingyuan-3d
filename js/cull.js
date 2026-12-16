/* ============================================================================
 * #120 远距活动实体裁剪（Distance Culling，对齐和平精英远距实体/生态粒子裁剪）
 *
 * 用途：蝶/蜻蜓/鸭/锦鲤等“独立活动小实体”在远距时仅占 1–3px，却各自带多个 mesh
 *      （每只蝶约 5 个、每条锦鲤约 6 个），总览/远景会贡献数百 draw call。
 *      本模块按“相机到实体世界坐标的距离 + 迟滞双阈值”切换其 Object3D.visible，
 *      远距不渲染（省 draw call），近距自动恢复；不停止其运动更新（数学开销极小，
 *      且恢复瞬间位置连续、无跳变）。
 *
 * 安全边界：
 *  - 只切 visible，不删对象、不改层级/碰撞/拾取（这些实体不参与点击热区）。
 *  - 阈值保守（默认 enter=165 / exit=148），只裁真正亚像素的最远个体；
 *    近景/中景的“生活气息”全部保留。NPC 已有 #119b LOD 代理，不在此重复裁剪。
 *  - force: 'auto' | 'hide' | 'show' 供调试/截图 A/B。
 * ========================================================================== */
import * as THREE from 'three';

export function createDistanceCuller(objects, opts = {}) {
  const enter = opts.enter != null ? opts.enter : 165; // 距离 ≥ enter：隐藏
  const exit = opts.exit != null ? opts.exit : 148;    // 距离 < exit：恢复（迟滞）
  const items = (objects || []).map((o) => ({ o, state: 'on', center: new THREE.Vector3() }));

  return {
    items, enter, exit,
    update(camera, force = 'auto') {
      const cp = camera.position;
      let hidden = 0, shown = 0, changed = 0;
      for (const it of items) {
        it.o.getWorldPosition(it.center);
        const d = cp.distanceTo(it.center);
        let hide;
        if (force === 'hide') hide = true;
        else if (force === 'show') hide = false;
        else if (it.state === 'on') hide = d >= enter;
        else hide = d >= exit; // 已隐藏：近到 exit 以内才恢复，防临界抖动
        if (hide && it.state !== 'off') { it.state = 'off'; it.o.visible = false; changed++; }
        else if (!hide && it.state === 'off') { it.state = 'on'; it.o.visible = true; changed++; }
        if (it.state === 'off') hidden++; else shown++;
      }
      return { hidden, shown, changed };
    }
  };
}
