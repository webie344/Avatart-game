/* ============ input: keyboard, gamepad, touch (joystick + buttons) ============ */
const IN = {
  keys: {}, mv: { x: 0, y: 0 }, held: { jump: false }, q: { jump: 0, atk: 0, roll: 0, a0: 0, a1: 0, a2: 0 }, joy: { id: -1, ox: 0, oy: 0, x: 0, y: 0 }, tbtn: {}, pad: null,
  press(k) { this.q[k] = performance.now() + 140; },
  init() {
    const map = { Space: 'jump', KeyJ: 'atk', KeyK: 'roll', ShiftLeft: 'roll', ShiftRight: 'roll', KeyU: 'a0', KeyI: 'a1', KeyO: 'a2', Digit1: 'a0', Digit2: 'a1', Digit3: 'a2' };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) { if (map[e.code]) e.preventDefault(); return; } this.keys[e.code] = true; Snd.init();
      const a = map[e.code]; if (a) { this.press(a); if (a === 'jump') this.held.jump = true; e.preventDefault(); }
      if (e.code === 'Escape' || e.code === 'KeyP') UI.togglePause();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; if (e.code === 'Space') this.held.jump = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.held.jump = false; if (G.mode === 'fight') UI.setPause(true); });
    const cv = $('gl'); cv.addEventListener('mousedown', (e) => { if (e.button === 0 && !TOUCH) { Snd.init(); this.press('atk'); } if (e.button === 2) this.press('roll'); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    if (TOUCH) this.initTouch();
  },
  initTouch() {
    const zone = $('joyzone'), base = $('joybase'), knob = $('joyknob'), J = this.joy;
    zone.addEventListener('pointerdown', (e) => { if (J.id >= 0) return; Snd.init(); J.id = e.pointerId; zone.setPointerCapture(e.pointerId); J.ox = e.clientX; J.oy = e.clientY; J.x = J.y = 0; base.style.display = 'block'; base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; knob.style.transform = 'translate(-50%,-50%)'; e.preventDefault(); });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== J.id) return; let dx = e.clientX - J.ox, dy = e.clientY - J.oy; const R0 = 56, l = Math.hypot(dx, dy);
      if (l > R0) { const k = R0 / l; dx *= k; dy *= k; } J.x = dx / R0; J.y = dy / R0; knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; e.preventDefault();
    });
    const end = (e) => { if (e.pointerId !== J.id) return; J.id = -1; J.x = J.y = 0; base.style.display = 'none'; };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    for (const el of document.querySelectorAll('[data-btn]')) {
      const k = el.dataset.btn;
      el.addEventListener('pointerdown', (e) => { Snd.init(); this.press(k); if (k === 'jump') this.held.jump = true; el.classList.add('down'); e.preventDefault(); if (SAVE.set.haptic && navigator.vibrate) { try { navigator.vibrate(6); } catch (er) { /* ignore */ } } });
      const up = () => { el.classList.remove('down'); if (k === 'jump') this.held.jump = false; };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  },
  poll() {
    const gp = (navigator.getGamepads && navigator.getGamepads()) || []; let p = null; for (const g of gp) if (g && g.connected) { p = g; break; }
    if (!p) { this.pad = null; return; }
    if (!this.pad) this.pad = { b: [] }; const bt = (i) => !!(p.buttons[i] && p.buttons[i].pressed), edge = (i, k) => { const v = bt(i); if (v && !this.pad.b[i]) this.press(k); this.pad.b[i] = v; };
    edge(0, 'jump'); edge(2, 'atk'); edge(1, 'roll'); edge(3, 'a0'); edge(4, 'a1'); edge(5, 'a2'); edge(7, 'atk'); edge(6, 'roll'); this.padJump = bt(0);
    this.padX = Math.abs(p.axes[0]) > 0.15 ? p.axes[0] : 0; this.padY = Math.abs(p.axes[1]) > 0.15 ? p.axes[1] : 0;
  },
  get(camYaw) {
    this.poll(); const k = this.keys; let sx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), sy = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    if (this.joy.id >= 0) { sx += this.joy.x; sy += -this.joy.y; } if (this.pad) { sx += this.padX; sy += -this.padY; }
    const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw), now = performance.now(), take = (n) => { if (this.q[n] > now) { this.q[n] = 0; return true; } return false; };
    return { mx: fx * sy - fz * sx, mz: fz * sy + fx * sx, jump: take('jump'), jumpHeld: this.held.jump || !!(this.pad && this.padJump), atk: take('atk'), roll: take('roll'), ab: [take('a0'), take('a1'), take('a2')] };
  },
  clear() { for (const n in this.q) this.q[n] = 0; },
};
