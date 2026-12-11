/* ============ input (keyboard + mouse look, touch) and the third-person over-the-shoulder camera ============ */
const CAM = { yaw: Math.PI / 2, pitch: 0.2, dist: 4.0, sh: 0.8, x: 0, y: 3, z: 0, snap: true, fov: 62 };
const camFwd = () => { const cp = Math.cos(CAM.pitch); return V3(Math.sin(CAM.yaw) * cp, Math.sin(CAM.pitch), Math.cos(CAM.yaw) * cp); };

const IN = {
  keys: {}, held: { lmb: false }, q: {}, joy: { id: -1, ox: 0, oy: 0, x: 0, y: 0 }, look: { id: -1, x: 0, y: 0 }, locked: false,
  press(k) { this.q[k] = performance.now() + 160; },
  take(k) { if (this.q[k] > performance.now()) { this.q[k] = 0; return true; } return false; },
  clear() { this.q = {}; this.held.lmb = false; },
  lock() { if (TOUCH) return; const cv = $('gl'); try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ } },
  init() {
    const map = { Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyQ: 'q', KeyC: 'c', KeyF: 'f', KeyE: 'e', KeyR: 'r', KeyX: 's' };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) { if (map[e.code]) e.preventDefault(); return; } this.keys[e.code] = true; Snd.init();
      const a = map[e.code]; if (a) { this.press(a); e.preventDefault(); }
      if (e.code === 'KeyP' && G.mode === 'fight') UI.setPause(!G.paused);
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.held.lmb = false; });
    document.addEventListener('mousedown', (e) => {
      if (G.mode !== 'fight' || G.paused || TOUCH) return; Snd.init();
      if (!document.pointerLockElement) { this.lock(); return; }
      if (e.button === 0) { this.held.lmb = true; this.press('lmb'); } else if (e.button === 2) this.press('rmb'); else if (e.button === 3) { this.press('f'); e.preventDefault(); } else if (e.button === 1) e.preventDefault();
    });
    document.addEventListener('mouseup', (e) => { if (e.button === 0) this.held.lmb = false; });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      if (!document.pointerLockElement || G.mode !== 'fight' || G.paused) return;
      CAM.yaw -= e.movementX * 0.0024; CAM.pitch = clamp(CAM.pitch - e.movementY * 0.0024, -0.85, 1.15);
    });
    document.addEventListener('pointerlockchange', () => { this.locked = !!document.pointerLockElement; if (!this.locked && G.mode === 'fight' && M.st !== 'over' && !G.paused) UI.setPause(true); });
    if (TOUCH) this.initTouch();
  },
  initTouch() {
    const zone = $('joyzone'), base = $('joybase'), knob = $('joyknob'), J = this.joy, L = this.look, cv = $('gl');
    zone.addEventListener('pointerdown', (e) => { if (J.id >= 0) return; Snd.init(); J.id = e.pointerId; zone.setPointerCapture(e.pointerId); J.ox = e.clientX; J.oy = e.clientY; J.x = J.y = 0; base.style.display = 'block'; base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; knob.style.transform = 'translate(-50%,-50%)'; e.preventDefault(); });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== J.id) return; let dx = e.clientX - J.ox, dy = e.clientY - J.oy; const R0 = 54, l = Math.hypot(dx, dy); if (l > R0) { dx *= R0 / l; dy *= R0 / l; }
      J.x = dx / R0; J.y = dy / R0; knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; e.preventDefault();
    });
    const end = (e) => { if (e.pointerId !== J.id) return; J.id = -1; J.x = J.y = 0; base.style.display = 'none'; };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    cv.addEventListener('pointerdown', (e) => { if (L.id >= 0) return; L.id = e.pointerId; L.x = e.clientX; L.y = e.clientY; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (e.pointerId !== L.id) return; CAM.yaw -= (e.clientX - L.x) * 0.0055; CAM.pitch = clamp(CAM.pitch - (e.clientY - L.y) * 0.0045, -0.85, 1.15); L.x = e.clientX; L.y = e.clientY; });
    const lend = (e) => { if (e.pointerId === L.id) L.id = -1; }; cv.addEventListener('pointerup', lend); cv.addEventListener('pointercancel', lend);
    for (const el of document.querySelectorAll('[data-btn]')) {
      const k = el.dataset.btn;
      el.addEventListener('pointerdown', (e) => { Snd.init(); this.press(k); if (k === 'lmb') this.held.lmb = true; el.classList.add('down'); e.preventDefault(); if (navigator.vibrate) { try { navigator.vibrate(5); } catch (er) { /* ignore */ } } });
      const up = () => { el.classList.remove('down'); if (k === 'lmb') this.held.lmb = false; };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up); el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  },
};

/* ---------- aim: ray from the camera through the crosshair, to the first thing it hits ---------- */
function computeAim() {
  const f = camFwd(), ox = CAM.x, oy = CAM.y, oz = CAM.z; let pt = V3(ox + f.x * 70, oy + f.y * 70, oz + f.z * 70); const e = M.e;
  for (let t = 3; t < 70; t += 0.7) {
    const x = ox + f.x * t, y = oy + f.y * t, z = oz + f.z * t;
    if (y < 0.05) { pt = V3(x, 0.05, z); break; }
    if (Math.abs(x) > CFG.HX || Math.abs(z) > CFG.HZ || hitsColl(x, y, z, 0)) { pt = V3(x, y, z); break; }
    if (e && !e.ko && Math.abs(x - e.x) < 0.75 && Math.abs(z - e.z) < 0.75 && y > e.y && y < e.y + 1.9) { pt = V3(x, y, z); break; }
  }
  return pt;
}
function playerIntent() {
  const k = IN.keys; let sx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), sy = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
  if (IN.joy.id >= 0) { sx += IN.joy.x; sy += -IN.joy.y; } const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
  const fy = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw), rx = -Math.cos(CAM.yaw), rz = Math.sin(CAM.yaw), mx = fy * sy + rx * sx, mz = fz * sy + rz * sx;
  const p = M.p, e = M.e; let pt = computeAim(); const o = { x: p.x, y: p.y + 1.25, z: p.z };
  const dd = Math.hypot(pt.x - o.x, pt.y - o.y, pt.z - o.z); let dir = dd < 3 ? camFwd() : norm3(V3(pt.x - o.x, pt.y - o.y, pt.z - o.z));
  if (e && !e.ko) { // soft aim assist: snap to the enemy's chest when the crosshair is already close
    const ex = e.x - o.x, ey = e.y + 1.1 - o.y, ez = e.z - o.z, el = Math.hypot(ex, ey, ez) || 1;
    if (el > 3 && (dir.x * ex + dir.y * ey + dir.z * ez) / el > Math.cos(0.11)) { dir = V3(ex / el, ey / el, ez / el); pt = V3(e.x, e.y + 1.1, e.z); }
  }
  return { mx, mz, faceYaw: CAM.yaw, aimDir: dir, aimPt: pt, jump: IN.take('jump'), dash: IN.take('dash'), lmb: IN.held.lmb || IN.take('lmb'), rmb: IN.take('rmb'), q: IN.take('q'), s: IN.take('s'), e: IN.take('e'), r: IN.take('r'), c: IN.take('c'), f: IN.take('f'), fwdIntent: sy > 0.2 };
}

function updateCamera(dt) {
  const p = M.p, f = camFwd(), rx = -Math.cos(CAM.yaw), rz = Math.sin(CAM.yaw), px = p.x, py = p.y + 1.55 - (p.rag.on || p.ko ? 0.6 : 0), pz = p.z;
  const tx = px - f.x * CAM.dist + rx * CAM.sh, ty = py - f.y * CAM.dist + 0.1, tz = pz - f.z * CAM.dist + rz * CAM.sh;
  const sx0 = px + rx * CAM.sh * 0.6, sz0 = pz + rz * CAM.sh * 0.6; let tm = 1;
  for (let i = 1; i <= 14; i++) { const t = i / 14, x = lerp(sx0, tx, t), y = lerp(py, ty, t), z = lerp(sz0, tz, t); if (y < 0.3 || y > 8.6 || Math.abs(x) > CFG.HX - 0.3 || Math.abs(z) > CFG.HZ - 0.3 || hitsColl(x, y, z, 0.25)) { tm = (i - 1) / 14; break; } }
  const gx = lerp(sx0, tx, tm), gy = lerp(py, ty, tm), gz = lerp(sz0, tz, tm);
  if (CAM.snap) { CAM.x = gx; CAM.y = gy; CAM.z = gz; CAM.snap = false; } else { CAM.x = damp(CAM.x, gx, 38, dt); CAM.y = damp(CAM.y, gy, 38, dt); CAM.z = damp(CAM.z, gz, 38, dt); }
  const sh = G.shake * 0.12; W.cam.position.set(CAM.x + rnd(-sh, sh), CAM.y + rnd(-sh, sh), CAM.z + rnd(-sh, sh));
  W.cam.lookAt(CAM.x + f.x * 20, CAM.y + f.y * 20, CAM.z + f.z * 20);
  G.shake *= Math.exp(-9 * dt); G.fovK = Math.max(0, G.fovK - dt * 2.4);
  const fov = (W.cam.aspect < 1.2 ? 72 : 62) + G.fovK * 12 + Math.min(1, Math.hypot(p.vx, p.vz) / CFG.run) * 3; if (Math.abs(fov - CAM.fov) > 0.05) { CAM.fov = fov; W.cam.fov = fov; W.cam.updateProjectionMatrix(); }
}
