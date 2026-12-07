/* ============ fx: soft volumetric puffs (billboards), rock debris, rings ============
   No more cube sparkles: every particle is a lumpy cloud sprite that grows, shifts colour along a ramp and fades. */
const FXK = {
  fire:  { ramp: ['#fff6c8', '#ffc24a', '#ff7a2a', '#a8203a'], s0: 0.8, s1: 2.6, op: 0.9, g: -1.6, life: 0.75, drag: 0.9, add: true, vary: 0.6 },
  spark: { ramp: ['#ffffff', '#bfe4ff', '#5a9cff'], s0: 0.22, s1: 0.05, op: 1, g: 4, life: 0.28, drag: 0.9, add: true },
  ice:   { ramp: ['#ffffff', '#d4f3ff', '#86cdf0'], s0: 0.35, s1: 0.9, op: 0.8, g: 1.5, life: 0.7, drag: 0.93, vary: 0.4 },
  ember: { ramp: ['#fffbe0', '#ffcf4a', '#ff7a1f'], s0: 0.14, s1: 0.04, op: 1, g: -1, life: 0.5, drag: 0.97 },
  smoke: { ramp: ['#7a716a', '#4d4742', '#26231f'], s0: 0.5, s1: 2.0, op: 0.42, g: -0.9, life: 1.2, drag: 0.95, vary: 0.3 },
  dust:  { ramp: ['#d8c8a8', '#bba98a', '#8c7f6a'], s0: 0.5, s1: 1.7, op: 0.7, g: 0.3, life: 0.8, drag: 0.93 },
  water: { ramp: ['#ffffff', '#a8dcff', '#5fb4f0'], s0: 0.4, s1: 1.2, op: 0.85, g: 3, life: 0.6, drag: 0.94 },
  drop:  { ramp: ['#e8f6ff', '#8fd0ff', '#4fa8e8'], s0: 0.16, s1: 0.08, op: 0.95, g: 16, life: 0.7, drag: 0.99 },
  mist:  { ramp: ['#ffffff', '#d8efff', '#b8dcf5'], s0: 0.6, s1: 2.0, op: 0.35, g: 0, life: 0.9, drag: 0.94 },
  wind:  { ramp: ['#ffffff', '#f2f6fa', '#dfe8f0'], s0: 0.5, s1: 1.8, op: 0.4, g: 0, life: 0.6, drag: 0.93 },
  glow:  { ramp: ['#ffffff', '#ffd98a', '#ff8a1f'], s0: 1.2, s1: 2.4, op: 0.5, g: 0, life: 0.25, drag: 0.9, add: true },
};
const _hexc = {}; const hexRGB = (h) => _hexc[h] || (_hexc[h] = (() => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; })());
const PUFF_TEX = [];
function puffTex(seed) {
  return canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); const n = 7;
    for (let k = 0; k < n; k++) {
      const a = srnd() * TAU, d = srnd() * 26, cx = 64 + Math.cos(a) * d, cy = 64 + Math.sin(a) * d, r = 22 + srnd() * 18, gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.65, 'rgba(255,255,255,0.92)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'source-atop';
    for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(0,0,0,${0.06 + srnd() * 0.1})`; g.beginPath(); g.arc(srnd() * w, srnd() * h, 3 + srnd() * 9, 0, TAU); g.fill(); }
    for (let k = 0; k < 10; k++) { g.fillStyle = `rgba(255,255,255,${0.1 + srnd() * 0.2})`; g.beginPath(); g.arc(srnd() * w * 0.8, srnd() * h * 0.6, 3 + srnd() * 8, 0, TAU); g.fill(); }
  });
}
const CHUNK_COLS = ['#7b7771', '#a39a8a', '#6a655f'];

const FX = {
  P: [], R: [], C: [], i: 0, ri: 0, ci: 0,
  init(scene) {
    this.initExtra(scene);
    for (let k = 0; k < 3; k++) PUFF_TEX.push(puffTex(k));
    for (let k = 0; k < 1400; k++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: PUFF_TEX[k % 3], transparent: true, depthWrite: false, fog: false })); m.visible = false; scene.add(m);
      this.P.push({ m, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, t: 0, max: 1, s0: 0.3, s1: 0.3, d: 1, sp: 0, op: 1, c: [1, 1, 1, 1, 1, 1, 1, 1, 1] });
    }
    const rg = new THREE.RingGeometry(0.84, 1, 40); rg.rotateX(-Math.PI / 2);
    for (let k = 0; k < 32; k++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.visible = false; scene.add(m);
      this.R.push({ m, on: false, t: 0, max: 1, r0: 1, r1: 2 });
    }
    for (let k = 0; k < 90; k++) {
      const m = new THREE.Mesh(GD, new THREE.MeshToonMaterial({ color: CHUNK_COLS[k % 3], gradientMap: gradTex() })); m.visible = false; m.castShadow = true; scene.add(m);
      this.C.push({ m, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.2, t: 0, max: 1, rx: 0, ry: 0 });
    }
  },
  bolts: [], bi: 0, lights: [], li: 0, cracks: [], ki: 0,
  initExtra(scene) {
    const BG = new THREE.BoxGeometry(1, 1, 1);
    for (let k = 0; k < 10; k++) {
      const segs = [];
      for (let q = 0; q < 18; q++) {
        const core = new THREE.Mesh(BG, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false })), glow = new THREE.Mesh(BG, new THREE.MeshBasicMaterial({ color: '#7ab8ff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        core.visible = glow.visible = false; scene.add(core); scene.add(glow); segs.push({ core, glow });
      }
      this.bolts.push({ segs, on: false, t: 0, max: 0.2, n: 0 });
    }
    for (let k = 0; k < 2; k++) { const l = new THREE.PointLight('#ffffff', 0, 20, 2); scene.add(l); this.lights.push({ l, on: false, t: 0, max: 1, i0: 0 }); }
    const ct = canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(20,14,10,0.95)'; g.lineCap = 'round';
      for (let b = 0; b < 9; b++) { let x = 128, y = 128, a = (b / 9) * TAU + srnd() * 0.4, wd = 5; for (let s = 0; s < 9; s++) { const nx = x + Math.cos(a) * (10 + srnd() * 12), ny = y + Math.sin(a) * (10 + srnd() * 12); g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (srnd() - 0.5) * 0.9; wd = Math.max(1, wd * 0.82); } }
    });
    const cg = new THREE.PlaneGeometry(1, 1); cg.rotateX(-Math.PI / 2);
    for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false })); m.visible = false; m.position.y = 0.045; scene.add(m); this.cracks.push({ m, on: false, t: 0, max: 1 }); }
  },
  /* jagged lightning: n segments from a to b, with a thin white core and a wide blue glow */
  bolt(x0, y0, z0, x1, y1, z1, life, col, w) {
    const b = this.bolts[this.bi]; this.bi = (this.bi + 1) % this.bolts.length; w = w || 0.1; const n = 14, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz) || 1, amp = Math.min(1.4, L * 0.09);
    let px = x0, py = y0, pz = z0; b.on = true; b.t = 0; b.max = life || 0.22; b.n = n;
    for (let i = 1; i <= n; i++) {
      const t = i / n, k = Math.sin(Math.PI * t) * amp, nx = i === n ? x1 : x0 + dx * t + (Math.random() - 0.5) * 2 * k, ny = i === n ? y1 : y0 + dy * t + (Math.random() - 0.5) * 2 * k, nz = i === n ? z1 : z0 + dz * t + (Math.random() - 0.5) * 2 * k;
      const sg = b.segs[i - 1], len = Math.hypot(nx - px, ny - py, nz - pz) || 0.01;
      for (const m of [sg.core, sg.glow]) { m.position.set((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2); m.lookAt(nx, ny, nz); m.visible = true; }
      sg.core.scale.set(w * 0.4, w * 0.4, len); sg.glow.scale.set(w * 1.6, w * 1.6, len); sg.glow.material.color.set(col || '#7ab8ff'); px = nx; py = ny; pz = nz;
    }
    for (let i = n; i < 18; i++) { b.segs[i].core.visible = b.segs[i].glow.visible = false; }
  },
  light(x, y, z, col, inten, life) { const o = this.lights[this.li]; this.li = (this.li + 1) % this.lights.length; o.on = true; o.t = 0; o.max = life || 0.3; o.i0 = inten || 4; o.l.color.set(col || '#ffffff'); o.l.position.set(x, y, z); o.l.intensity = o.i0; },
  crack(x, z, r, life) { const c = this.cracks[this.ki]; this.ki = (this.ki + 1) % this.cracks.length; c.on = true; c.t = 0; c.max = life || 4; c.m.visible = true; c.m.position.set(x, 0.045, z); c.m.scale.set(r * 2, 1, r * 2); c.m.rotation.y = Math.random() * TAU; c.m.material.opacity = 0.9; },
  clear() { for (const b of this.bolts) { b.on = false; for (const s of b.segs) s.core.visible = s.glow.visible = false; } for (const l of this.lights) { l.on = false; l.l.intensity = 0; } for (const c of this.cracks) { c.on = false; c.m.visible = false; }
    for (const p of this.P) { p.on = false; p.m.visible = false; } for (const r of this.R) { r.on = false; r.m.visible = false; } for (const c of this.C) { c.on = false; c.m.visible = false; } },
  /* o: kind, spd, spread, dx/dy/dz (base velocity), jit (spawn spread), size (multiplier), life (multiplier), col/col2 (override ramp) */
  emit(x, y, z, n, o) {
    const K = FXK[o.kind || 'dust'] || FXK.dust, spd = o.spd || 3, spr = o.spread == null ? 1 : o.spread, sz = o.size || 1, j = o.jit || 0;
    const r0 = hexRGB(o.col2 || o.col || K.ramp[0]), R1 = hexRGB(o.col || K.ramp[1]), r2 = hexRGB(o.col || K.ramp[2]);
    for (let k = 0; k < n; k++) {
      const vv = (K.vary || 0) * Math.random(), r1 = [lerp(R1[0], r0[0], vv), lerp(R1[1], r0[1], vv), lerp(R1[2], r0[2], vv)];
      const p = this.P[this.i]; this.i = (this.i + 1) % this.P.length;
      const rx = Math.random() - 0.5, ry = Math.random() - 0.5, rz = Math.random() - 0.5, l = Math.hypot(rx, ry, rz) || 1, s = spd * (0.3 + Math.random() * 0.7);
      p.on = true; p.x = x + (Math.random() - 0.5) * j; p.y = y + (Math.random() - 0.5) * j; p.z = z + (Math.random() - 0.5) * j;
      p.vx = rx / l * s * spr + (o.dx || 0); p.vy = ry / l * s * spr + (o.dy || 0); p.vz = rz / l * s * spr + (o.dz || 0);
      p.g = o.g == null ? K.g : o.g; p.max = K.life * (o.life || 1) * (0.7 + Math.random() * 0.6); p.t = 0; p.s0 = K.s0 * sz * (0.8 + Math.random() * 0.5); p.s1 = K.s1 * sz * (0.8 + Math.random() * 0.5);
      p.d = K.drag; p.sp = (Math.random() - 0.5) * 3; p.op = K.op; p.c = [r0[0], r0[1], r0[2], r1[0], r1[1], r1[2], r2[0], r2[1], r2[2]];
      const mt = p.m.material; mt.map = PUFF_TEX[(Math.random() * 3) | 0]; mt.blending = K.add ? THREE.AdditiveBlending : THREE.NormalBlending; mt.rotation = Math.random() * TAU; mt.opacity = 0; mt.color.setRGB(r0[0], r0[1], r0[2]);
      p.m.visible = true; p.m.position.set(p.x, p.y, p.z); p.m.scale.set(p.s0, p.s0, 1);
    }
  },
  chunks(x, y, z, n, spd, col) {
    for (let k = 0; k < n; k++) {
      const c = this.C[this.ci]; this.ci = (this.ci + 1) % this.C.length; const a = Math.random() * TAU, s = spd * (0.4 + Math.random() * 0.8);
      c.on = true; c.x = x + (Math.random() - 0.5) * 0.4; c.y = y; c.z = z + (Math.random() - 0.5) * 0.4; c.vx = Math.cos(a) * s; c.vz = Math.sin(a) * s; c.vy = 3 + Math.random() * spd * 0.8; c.s = 0.1 + Math.random() * 0.2;
      c.m.material.color.set(col || CHUNK_COLS[(Math.random() * 3) | 0]); c.t = 0; c.max = 1.2 + Math.random() * 0.8; c.rx = Math.random() * 8; c.ry = Math.random() * 8; c.m.visible = true; c.m.position.set(c.x, c.y, c.z); c.m.scale.setScalar(c.s);
    }
  },
  ring(x, y, z, r0, r1, life, col) {
    const r = this.R[this.ri]; this.ri = (this.ri + 1) % this.R.length;
    r.on = true; r.t = 0; r.max = life; r.r0 = r0; r.r1 = r1; r.m.material.color.set(col || '#ffffff'); r.m.position.set(x, y, z); r.m.visible = true; r.m.scale.set(r0, 1, r0);
  },
  update(dt) {
    for (const p of this.P) {
      if (!p.on) continue; p.t += dt; const u = p.t / p.max; if (u >= 1) { p.on = false; p.m.visible = false; continue; }
      const dr = Math.pow(p.d, dt * 60); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05 && p.g > 0) { p.y = 0.05; p.vy *= -0.25; p.vx *= 0.6; p.vz *= 0.6; }
      const s = lerp(p.s0, p.s1, Math.sqrt(u)), c = p.c, a = u < 0.5 ? u * 2 : (u - 0.5) * 2, o = u < 0.5 ? 0 : 3, mt = p.m.material;
      mt.color.setRGB(lerp(c[o], c[o + 3], a), lerp(c[o + 1], c[o + 4], a), lerp(c[o + 2], c[o + 5], a));
      mt.opacity = p.op * (u < 0.1 ? u / 0.1 : Math.pow(1 - (u - 0.1) / 0.9, 1.4)); mt.rotation += p.sp * dt;
      p.m.position.set(p.x, p.y, p.z); p.m.scale.set(s, s, 1);
    }
    for (const c of this.C) {
      if (!c.on) continue; c.t += dt; if (c.t >= c.max) { c.on = false; c.m.visible = false; continue; }
      c.vy -= 26 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < c.s * 0.5) { c.y = c.s * 0.5; c.vy *= -0.35; c.vx *= 0.6; c.vz *= 0.6; }
      c.m.position.set(c.x, c.y, c.z); c.m.rotation.x += c.rx * dt; c.m.rotation.y += c.ry * dt; c.m.scale.setScalar(c.s * Math.min(1, (c.max - c.t) * 2));
    }
    for (const b of this.bolts) {
      if (!b.on) continue; b.t += dt; const u = b.t / b.max; if (u >= 1) { b.on = false; for (const s of b.segs) s.core.visible = s.glow.visible = false; continue; }
      const vis = Math.random() > 0.18; for (let i = 0; i < b.n; i++) { b.segs[i].core.visible = vis; b.segs[i].glow.visible = vis; b.segs[i].glow.material.opacity = 0.55 * (1 - u); }
    }
    for (const l of this.lights) { if (!l.on) continue; l.t += dt; const u = l.t / l.max; if (u >= 1) { l.on = false; l.l.intensity = 0; continue; } l.l.intensity = l.i0 * (1 - u) * (1 - u) * (0.8 + Math.random() * 0.4); }
    for (const c of this.cracks) { if (!c.on) continue; c.t += dt; const u = c.t / c.max; if (u >= 1) { c.on = false; c.m.visible = false; continue; } c.m.material.opacity = 0.9 * Math.min(1, (1 - u) * 3); }
    for (const r of this.R) {
      if (!r.on) continue; r.t += dt; const u = r.t / r.max; if (u >= 1) { r.on = false; r.m.visible = false; continue; }
      const s = lerp(r.r0, r.r1, 1 - (1 - u) * (1 - u)); r.m.scale.set(s, 1, s); r.m.material.opacity = 0.85 * (1 - u);
    }
  },
};
/* power released along a swinging limb */
function fxTrail(el, h, s) {
  s = s || 1;
  if (el === 'fire') { FX.emit(h.x, h.y, h.z, 3, { kind: 'fire', spd: 0.5, size: 1.15 * s, life: 0.9, jit: 0.15 }); FX.emit(h.x, h.y, h.z, 1, { kind: 'ember', spd: 2.5 }); }
  else if (el === 'water') { FX.emit(h.x, h.y, h.z, 2, { kind: 'water', spd: 0.6, size: 1.1 * s, life: 0.8, jit: 0.1 }); FX.emit(h.x, h.y, h.z, 1, { kind: 'drop', spd: 2, dy: 1 }); }
  else if (el === 'earth') { FX.emit(h.x, h.y, h.z, 2, { kind: 'dust', spd: 0.6, size: 0.8 * s, life: 0.7 }); if (Math.random() < 0.5) FX.chunks(h.x, h.y, h.z, 1, 2.5); }
  else FX.emit(h.x, h.y, h.z, 3, { kind: 'wind', spd: 0.5, size: 1.3 * s, life: 0.7 });
}
/* element impact / burst helper (size is a multiplier, ~1) */
function fxEl(el, x, y, z, n, spd, size) {
  size = size || 1; spd = spd || 4;
  if (el === 'fire') { FX.emit(x, y, z, n * 2, { kind: 'fire', spd: spd * 0.45, dy: 1.6, size: size * 1.35, jit: 0.45 }); FX.emit(x, y, z, Math.ceil(n * 0.3), { kind: 'ember', spd: spd * 0.6, dy: 1.2, size: size * 0.5, jit: 0.6 }); FX.emit(x, y, z, Math.ceil(n * 0.5), { kind: 'ember', spd, dy: 2.5, size }); FX.emit(x, y + 0.3, z, Math.ceil(n * 0.35), { kind: 'smoke', spd: spd * 0.25, dy: 1.5, size, jit: 0.4 }); FX.light(x, y, z, '#ff9a3a', 3.5, 0.3); }
  else if (el === 'ice') { FX.emit(x, y, z, Math.ceil(n * 0.7), { kind: 'ice', spd: spd * 0.5, dy: 1.5, size, jit: 0.25 }); FX.chunks(x, y, z, Math.ceil(n * 0.5), spd, '#cfeeff'); }
  else if (el === 'earth') { FX.emit(x, y, z, Math.ceil(n * 0.7), { kind: 'dust', spd: spd * 0.45, dy: 1.2, size, jit: 0.25 }); FX.chunks(x, y, z, Math.ceil(n * 0.4), spd * 1.1); }
  else if (el === 'water') { FX.emit(x, y, z, Math.ceil(n * 0.7), { kind: 'water', spd: spd * 0.5, dy: 1.8, size, jit: 0.25 }); FX.emit(x, y, z, n, { kind: 'drop', spd: spd * 1.3, dy: 3, size }); }
  else { FX.emit(x, y, z, Math.ceil(n * 0.8), { kind: 'wind', spd: spd * 0.7, dy: 0.5, size, jit: 0.25 }); }
}
