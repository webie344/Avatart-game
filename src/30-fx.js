/* ============ fx: soft volumetric puffs (billboards), rock debris, rings ============
   No more cube sparkles: every particle is a lumpy cloud sprite that grows, shifts colour along a ramp and fades. */
const FXK = {
  fire:  { ramp: ['#fff6c2', '#ffae2b', '#b8321a'], s0: 0.55, s1: 1.5, op: 0.95, g: -2.2, life: 0.55, drag: 0.93 },
  ember: { ramp: ['#fffbe0', '#ffcf4a', '#ff7a1f'], s0: 0.14, s1: 0.04, op: 1, g: -1, life: 0.5, drag: 0.97 },
  smoke: { ramp: ['#6b625c', '#4d4742', '#2c2926'], s0: 0.5, s1: 1.6, op: 0.5, g: -0.6, life: 1.0, drag: 0.95 },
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
    for (let k = 0; k < 3; k++) PUFF_TEX.push(puffTex(k));
    for (let k = 0; k < 900; k++) {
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
  clear() { for (const p of this.P) { p.on = false; p.m.visible = false; } for (const r of this.R) { r.on = false; r.m.visible = false; } for (const c of this.C) { c.on = false; c.m.visible = false; } },
  /* o: kind, spd, spread, dx/dy/dz (base velocity), jit (spawn spread), size (multiplier), life (multiplier), col/col2 (override ramp) */
  emit(x, y, z, n, o) {
    const K = FXK[o.kind || 'dust'] || FXK.dust, spd = o.spd || 3, spr = o.spread == null ? 1 : o.spread, sz = o.size || 1, j = o.jit || 0;
    const r0 = hexRGB(o.col2 || o.col || K.ramp[0]), r1 = hexRGB(o.col || K.ramp[1]), r2 = hexRGB(o.col || K.ramp[2]);
    for (let k = 0; k < n; k++) {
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
      c.t = 0; c.max = 1.2 + Math.random() * 0.8; c.rx = Math.random() * 8; c.ry = Math.random() * 8; c.m.visible = true; c.m.position.set(c.x, c.y, c.z); c.m.scale.setScalar(c.s);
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
    for (const r of this.R) {
      if (!r.on) continue; r.t += dt; const u = r.t / r.max; if (u >= 1) { r.on = false; r.m.visible = false; continue; }
      const s = lerp(r.r0, r.r1, 1 - (1 - u) * (1 - u)); r.m.scale.set(s, 1, s); r.m.material.opacity = 0.85 * (1 - u);
    }
  },
};
/* element impact / burst helper (size is a multiplier, ~1) */
function fxEl(el, x, y, z, n, spd, size) {
  size = size || 1; spd = spd || 4;
  if (el === 'fire') { FX.emit(x, y, z, n, { kind: 'fire', spd: spd * 0.45, dy: 1.6, size, jit: 0.25 }); FX.emit(x, y, z, Math.ceil(n * 0.5), { kind: 'ember', spd, dy: 2.5, size }); }
  else if (el === 'earth') { FX.emit(x, y, z, Math.ceil(n * 0.7), { kind: 'dust', spd: spd * 0.45, dy: 1.2, size, jit: 0.25 }); FX.chunks(x, y, z, Math.ceil(n * 0.4), spd * 1.1); }
  else if (el === 'water') { FX.emit(x, y, z, Math.ceil(n * 0.7), { kind: 'water', spd: spd * 0.5, dy: 1.8, size, jit: 0.25 }); FX.emit(x, y, z, n, { kind: 'drop', spd: spd * 1.3, dy: 3, size }); }
  else { FX.emit(x, y, z, Math.ceil(n * 0.8), { kind: 'wind', spd: spd * 0.7, dy: 0.5, size, jit: 0.25 }); }
}
