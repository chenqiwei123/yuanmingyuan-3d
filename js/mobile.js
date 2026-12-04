/* 移动端触屏控件：左下虚拟摇杆 + 右下动作按钮（跳 / 趴 / 爬 / 打）。
 * - getMove() 返回 { x: -1..1 左右, z: -1..1 前后，前为正 }，与键盘 WASD 同构；
 * - handlers: onJump / onToggleProne / onToggleCrawl / onAttack；
 * - 仅触屏设备创建可见控件，桌面端隐藏但接口保留；
 * - 控件内 pointer 事件 stopPropagation，避免触发场景视角拖拽。 */

export function createTouchControls(handlers = {}) {
  const isTouch =
    window.matchMedia && window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;

  const ui = document.createElement('div');
  ui.className = 'touch-ui';
  ui.style.display = 'none';

  /* ---- 左下摇杆 ---- */
  const stick = document.createElement('div');
  stick.className = 'joy-stick';
  const knob = document.createElement('div');
  knob.className = 'joy-knob';
  stick.appendChild(knob);
  ui.appendChild(stick);

  /* ---- 右下动作按钮 ---- */
  const actions = document.createElement('div');
  actions.className = 'action-btns';
  const btnDefs = [
    { id: 'jump', label: '跳' },
    { id: 'prone', label: '趴' },
    { id: 'crawl', label: '爬' },
    { id: 'attack', label: '打' },
  ];
  const btns = {};
  btnDefs.forEach(({ id, label }) => {
    const b = document.createElement('button');
    b.className = 'tbtn';
    b.textContent = label;
    b.dataset.action = id;
    actions.appendChild(b);
    btns[id] = b;
  });
  ui.appendChild(actions);
  document.body.appendChild(ui);

  const move = { x: 0, z: 0 };
  const R = 48; // 摇杆有效半径（px）
  let stickId = null;

  function setKnob(dx, dy) {
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  function resetStick() {
    stickId = null;
    move.x = 0; move.z = 0;
    setKnob(0, 0);
  }
  function updateStick(e) {
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    setKnob(dx, dy);
    move.x = dx / R;
    move.z = -dy / R; // 上推为前进
  }
  function endStick(e) {
    if (e.pointerId === stickId) resetStick();
  }

  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    stickId = e.pointerId;
    try { stick.setPointerCapture(e.pointerId); } catch (_) {}
    updateStick(e);
  });
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    e.preventDefault(); e.stopPropagation();
    updateStick(e);
  });
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);

  /* ---- 动作按钮 ---- */
  const handlerMap = {
    jump: handlers.onJump,
    prone: handlers.onToggleProne,
    crawl: handlers.onToggleCrawl,
    attack: handlers.onAttack,
  };
  Object.entries(btns).forEach(([id, b]) => {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const fn = handlerMap[id];
      if (fn) fn();
    });
    b.addEventListener('click', (e) => e.stopPropagation());
  });

  /* 显隐由页面在行走模式切换时控制；非触屏始终隐藏 */
  function setVisible(v) {
    ui.style.display = v && isTouch ? 'flex' : 'none';
  }

  return {
    isTouch,
    getMove: () => ({ x: move.x, z: move.z }),
    setVisible,
    el: ui,
    buttons: btns,
  };
}
