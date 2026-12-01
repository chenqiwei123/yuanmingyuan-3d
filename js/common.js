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
        '<img class="ref-img" alt="复原参考图" />';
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
    panel.classList.add("open");
  }

  function closePanel() {
    const panel = document.getElementById("info-panel");
    if (panel) panel.classList.remove("open");
  }

  window.YMY = { data, byId, openPanel, closePanel };
})();
