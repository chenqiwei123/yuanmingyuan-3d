/* 共享数据与信息卡逻辑 */
(function () {
  const data = window.SCENES || { meta: {}, scenes: [] };

  function byId(id) {
    return data.scenes.find((s) => s.id === id);
  }

  function ensurePanel() {
    let panel = document.getElementById("info-panel");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "info-panel";
      panel.className = "info-panel";
      panel.innerHTML =
        '<button class="close" aria-label="关闭">×</button>' +
        '<span class="tag"></span>' +
        '<h2></h2><div class="en"></div>' +
        '<div class="role"></div>' +
        '<p class="desc"></p>' +
        '<div class="evidence"></div>' +
        '<img class="ref-img" alt="复原参考图" />' +
        '<div class="d3" hidden>' +
        '  <div class="d3-head"><span class="d3-title">三维底稿</span><span class="d3-tool"></span></div>' +
        '  <img class="d3-hero" alt="三维模型渲染图" />' +
        '  <div class="d3-views"></div>' +
        '  <p class="d3-basis"></p>' +
        '</div>';
      document.body.appendChild(panel);
      panel.querySelector(".close").addEventListener("click", closePanel);
    }
    return panel;
  }

  function openPanel(scene) {
    const panel = ensurePanel();
    panel.querySelector(".tag").textContent = scene.garden + " · " + scene.category;
    panel.querySelector("h2").textContent = scene.name;
    panel.querySelector(".en").textContent = scene.en || "";
    panel.querySelector(".role").textContent = scene.role ? "历史作用：" + scene.role : "";
    panel.querySelector(".desc").textContent = scene.description || "";
    panel.querySelector(".evidence").innerHTML =
      "<b>考据依据：</b>" + (scene.evidence || "未标注") +
      (scene.ref ? "<br><b>参照图像：</b>" + scene.ref : "");
    const img = panel.querySelector(".ref-img");
    if (scene.image) {
      img.src = scene.image;
      img.style.display = "block";
    } else {
      img.style.display = "none";
    }
    const d3 = panel.querySelector(".d3");
    const m3 = scene.model3d;
    if (d3 && m3 && (m3.hero || (m3.views && m3.views.length))) {
      d3.hidden = false;
      const hero = d3.querySelector(".d3-hero");
      if (m3.hero) { hero.src = m3.hero; hero.style.display = "block"; } else { hero.style.display = "none"; }
      d3.querySelector(".d3-tool").textContent = m3.tool ? m3.tool : "";
      const viewsBox = d3.querySelector(".d3-views");
      const labels = ["正立面", "侧面", "斜俯视"];
      viewsBox.innerHTML = (m3.views || []).map((v, i) =>
        '<a class="d3-view" href="' + v + '" target="_blank" rel="noopener" title="' + (labels[i] || ("图 " + (i + 1))) + '">' +
        '<img src="' + v + '" alt="' + (labels[i] || "") + '" /><span>' + (labels[i] || ("图 " + (i + 1))) + '</span></a>'
      ).join("");
      d3.querySelector(".d3-basis").textContent = m3.basis ? "建模依据：" + m3.basis : "";
    } else if (d3) {
      d3.hidden = true;
    }
    panel.classList.add("open");
  }

  function closePanel() {
    const panel = document.getElementById("info-panel");
    if (panel) panel.classList.remove("open");
  }

  /* ---------- #113 世界标签屏幕空间避让 + 距离分级（对齐和平精英 POI 标记） ----------
     零额外依赖（复用 sprite 自带的 Vector3 方法，common.js 为经典脚本不 import THREE）。
     items: [{ sprite, id?, priority?(越大越优先), always?(恒显), minDist?(水平距离内收起) }]
     规则：① 行走/隐藏模式 enabled=false 全隐；② 相机背后/屏外/父级隐藏/左右缘半切剔除；
           ③ minDist 内近景收起（避免标签压顶遮挡建筑）；④ 屏幕矩形重叠按 优先级→距离 贪心避让；
           ⑤ 远处/过小标签轻微降透明度。返回实际显示数量。 */
  let _lbW = null, _lbN = null, _lbC = null;
  function declutterLabels(o) {
    const camera = o && o.camera, renderer = o && o.renderer, items = o && o.items;
    if (!camera || !renderer || !items || !items.length) return 0;
    const W = renderer.domElement.clientWidth || window.innerWidth;
    const H = renderer.domElement.clientHeight || window.innerHeight;
    if (o.enabled === false) {
      for (const it of items) if (it.sprite) it.sprite.visible = false;
      return 0;
    }
    if (!_lbW) { const v = items[0].sprite.position; _lbW = v.clone(); _lbN = v.clone(); _lbC = v.clone(); }
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const isOrtho = !!camera.isOrthographicCamera;
    const fovRad = (camera.fov || 50) * Math.PI / 180;
    const pad = o.pad == null ? 10 : o.pad;
    const maxLabels = o.maxLabels || 0;
    const defMinDist = o.minDist || 0;
    const cands = [];
    for (const it of items) {
      const sp = it.sprite;
      if (!sp) continue;
      let par = sp.parent, parentOk = true;
      while (par) { if (par.visible === false) { parentOk = false; break; } par = par.parent; }
      if (!parentOk) { sp.visible = false; continue; }
      sp.getWorldPosition(_lbW);
      const minDist = it.minDist != null ? it.minDist : defMinDist;
      if (minDist) {
        const hd = Math.hypot(_lbW.x - camera.position.x, _lbW.z - camera.position.z);
        if (hd < minDist) { sp.visible = false; continue; }
      }
      _lbC.copy(_lbW).applyMatrix4(camera.matrixWorldInverse);
      if (_lbC.z > -0.5) { sp.visible = false; continue; } // 相机背后或过近
      _lbN.copy(_lbW).project(camera);
      if (_lbN.z > 1 || Math.abs(_lbN.x) > 1.12 || Math.abs(_lbN.y) > 1.12) { sp.visible = false; continue; }
      const sx = (_lbN.x * 0.5 + 0.5) * W;
      const sy = (-_lbN.y * 0.5 + 0.5) * H;
      const distV = -_lbC.z;
      const wpp = isOrtho
        ? (camera.top - camera.bottom) / ((camera.zoom || 1) * H)
        : (2 * distV * Math.tan(fovRad / 2)) / H;
      const hPx = sp.scale.y / wpp;
      const wPx = sp.scale.x / wpp;
      const rect = { x0: sx - wPx / 2 - pad, y0: sy - hPx / 2 - pad, x1: sx + wPx / 2 + pad, y1: sy + hPx / 2 + pad };
      // #113 避开顶部标题/机位栏与底部提示条等 DOM HUD 安全区，防止标签压在界面文字上
      const sTop = o.safeTop || 0, sBottom = o.safeBottom || 0;
      if (rect.y0 < sTop || rect.y1 > H - sBottom) { sp.visible = false; continue; }
      // #113 左右视口缘：标签实际矩形超出画面 >4px 即收起，避免宽标签被半切（对齐和平精英 POI 出屏处理）
      if (sx - wPx / 2 < -4 || sx + wPx / 2 > W + 4) { sp.visible = false; continue; }
      if (sp.userData._baseOp == null && sp.material) sp.userData._baseOp = sp.material.opacity;
      cands.push({
        sp, rect, dist: distV,
        priority: it.priority || 0, always: !!it.always, hPx,
        baseOp: sp.userData._baseOp == null ? 1 : sp.userData._baseOp
      });
    }
    cands.sort((a, b) => (b.always - a.always) || (b.priority - a.priority) || (a.dist - b.dist));
    const occ = [];
    let shown = 0;
    for (const c of cands) {
      // 普通标签默认显示，仅在与已占坑矩形重叠或超过 maxLabels 时收起；always 恒显
      let show = true;
      if (!c.always) {
        if (maxLabels && shown >= maxLabels) show = false;
        else {
          for (const r of occ) {
            if (c.rect.x0 < r.x1 && c.rect.x1 > r.x0 && c.rect.y0 < r.y1 && c.rect.y1 > r.y0) { show = false; break; }
          }
        }
      }
      if (show) {
        c.sp.visible = true;
        occ.push(c.rect);
        shown++;
        if (c.sp.material) {
          // 远处/过小标签轻微降透明度（下限 0.62），避免总览一片标签糊成一团
          let fade = 1;
          if (c.hPx < 20) fade = 0.62 + 0.38 * Math.max(0, Math.min(1, (c.hPx - 9) / 11));
          c.sp.material.opacity = c.baseOp * fade;
        }
      } else {
        c.sp.visible = false;
      }
    }
    return shown;
  }

  window.YMY = { data, byId, openPanel, closePanel, declutterLabels };
})();
