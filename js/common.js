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

  window.YMY = { data, byId, openPanel, closePanel };
})();
