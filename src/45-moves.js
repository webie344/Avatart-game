/* ============ moves: elemental ball mounts (jump + flight), ice slide, earth spike barrage ============ */
const SPIKE_ROWS = [{ n: 11, r: 3.4, step: 0.19, w: 0.5, h: 2.6 }, { n: 8, r: 4.4, step: 0.215, w: 0.62, h: 3.5 }]; // 11 + 8 = 19 spikes per Spire Wall
const RIDE_MAX = 14;       // seconds one ice slide can last
const RIDE_DRAIN = 5;      // flow per second while sliding

/* ---- cached procedural textures (built from 32-fx2.js maths) ---- */
const _fxTc = {};
function fxT(n) {
  if (_fxTc[n]) return _fxTc[n];
  const mk = {
    glow: () => fxTex(fxGlowPx(64), 64, 64), flameA: () => fxTex(fxFlamePx(3), 128, 128), flameB: () => fxTex(fxFlamePx(11), 128, 128),
    wispA: () => fxTex(fxWispPx(2), 128, 128), wispB: () => fxTex(fxWispPx(5), 128, 128), smoke: () => fxTex(fxSmokePx(4, 128, false), 128, 128), dust: () => fxTex(fxSmokePx(9, 128, true), 128, 128),
    water: () => fxTex(fxWaterPx(3), 128, 128), drop: () => fxTex(fxDropPx(64), 64, 64), spray: () => fxTex(fxSprayPx(5), 128, 128),
    streakO: () => { const t = fxTex(fxStreakPx(2, 128), 128, 128, true); t.repeat.set(3, 2); return t; }, wtileO: () => { const t = fxTex(fxWaterTilePx(3, 128), 128, 128, true); t.repeat.set(2, 1.5); return t; },
  };
  return (_fxTc[n] = mk[n]());
}
/* a rough boulder: displaced icosahedron, flat shaded */
const _rockGeo = [];
function geoRock(k) {
  if (_rockGeo[k]) return _rockGeo[k];
  try {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 0.76 + 0.5 * fxFbm(x * 1.7 + k * 7.3, y * 1.7 + z * 1.2, k + 3, 3); p.setXYZ(i, x * n, y * n * 0.9, z * n); }
    g.computeVertexNormals(); return (_rockGeo[k] = g);
  } catch (e) { return (_rockGeo[k] = GD); }
}

/* ---- the ball itself: one look per element ---- */
function makeOrb(el, r) {
  const g = new THREE.Group(), tick = [], add = THREE.AdditiveBlending;
  const spr = (tex, col, sc, additive, op) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fxT(tex), color: col, transparent: true, depthWrite: false, blending: additive ? add : THREE.NormalBlending, opacity: op, fog: false })); s.scale.set(sc, sc, 1); g.add(s); return s; };
  const ball = (rad, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat); m.scale.setScalar(rad); g.add(m); return m; };
  const bm = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, fog: false }, o));
  try {
    if (el === 'fire') {
      const halo = spr('glow', '#ff6a14', r * 5.4, true, 0.55), core = spr('glow', '#fff0a8', r * 2.7, true, 1), fl = [];
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU, s = spr(k % 2 ? 'flameA' : 'flameB', ['#ffb43a', '#ff8a22', '#ffd45e'][k % 3], r * 3.3, true, 0.95); s.position.set(Math.cos(a) * r * 0.55, r * 0.15, Math.sin(a) * r * 0.55); fl.push({ s, ph: Math.random() * 6 }); }
      tick.push((dt, t) => { halo.scale.setScalar(r * (5 + 0.7 * Math.sin(t * 9))); core.scale.setScalar(r * (2.5 + 0.35 * Math.sin(t * 17))); for (const f of fl) { const k = 1 + 0.22 * Math.sin(t * 14 + f.ph); f.s.scale.set(r * 3.1 * k, r * 3.8 * k, 1); f.s.material.rotation = Math.sin(t * 6 + f.ph) * 0.25; f.s.position.y = r * (0.12 + 0.18 * Math.sin(t * 11 + f.ph)); } });
    } else if (el === 'wind') {
      ball(r * 1.05, bm({ color: '#e9f7ff', opacity: 0.14, blending: add, side: THREE.DoubleSide }));
      const sw = ball(r, bm({ map: fxT('streakO'), color: '#ffffff', opacity: 0.8, blending: add, side: THREE.DoubleSide })), glow = spr('glow', '#bfe6ff', r * 3.4, true, 0.4), rings = [], wisps = [];
      for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(new THREE.TorusGeometry(r * 1.1, r * 0.03, 6, 40), bm({ color: '#ffffff', opacity: 0.55, blending: add })); m.rotation.set(k ? 1.1 : 0.4, 0, k ? 0.6 : -0.3); g.add(m); rings.push(m); }
      for (let k = 0; k < 4; k++) wisps.push(spr(k % 2 ? 'wispA' : 'wispB', '#ffffff', r * 2.7, true, 0.55));
      tick.push((dt, t) => { sw.rotation.y += dt * 4.5; fxT('streakO').offset.y = -((t * 0.9) % 1); glow.scale.setScalar(r * (3.3 + 0.2 * Math.sin(t * 7))); rings.forEach((m, k) => { m.rotation.y += dt * (k ? -6 : 7); }); wisps.forEach((w, k) => { const a = t * 5.2 + k * 1.571; w.position.set(Math.cos(a) * r * 1.2, Math.sin(t * 3 + k) * r * 0.38, Math.sin(a) * r * 1.2); w.material.rotation = a; }); });
    } else if (el === 'water') {
      const shell = ball(r * 1.05, bm({ color: '#4db4ff', opacity: 0.28, side: THREE.DoubleSide })), flow = ball(r * 0.97, bm({ map: fxT('wtileO'), color: '#bfe6ff', opacity: 0.62 }));
      const glint = spr('glow', '#ffffff', r * 0.9, true, 0.95), glow = spr('glow', '#3fb0ff', r * 3.2, true, 0.35), drops = [];
      glint.position.set(-r * 0.3, r * 0.5, r * 0.55);
      for (let k = 0; k < 6; k++) drops.push(spr('drop', '#9fdcff', r * 0.62, false, 0.95));
      tick.push((dt, t) => { flow.rotation.y += dt * 2.2; fxT('wtileO').offset.x = (t * 0.35) % 1; shell.scale.setScalar(r * (1.05 + 0.04 * Math.sin(t * 8))); glow.scale.setScalar(r * (3.1 + 0.25 * Math.sin(t * 6))); drops.forEach((d, k) => { const a = t * 3.4 + k * 1.047; d.position.set(Math.cos(a) * r * 1.22, Math.sin(t * 2.2 + k * 2) * r * 0.5, Math.sin(a) * r * 1.22); }); });
    } else { // earth
      const rock = solid(geoRock(0), toonMat('#86817a'), r * 1.05, r * 0.85, r * 1.05, 0.05); g.add(rock); const bits = [];
      for (let k = 0; k < 4; k++) { const b = solid(geoRock(1 + (k % 2)), toonMat(k % 2 ? '#9a948b' : '#76716a'), r * 0.3, r * 0.26, r * 0.3, 0.04); g.add(b); bits.push(b); }
      tick.push((dt, t) => { rock.rotation.x += dt * 1.3; rock.rotation.y += dt * 2; bits.forEach((b, k) => { const a = t * 3.1 + k * 1.571; b.position.set(Math.cos(a) * r * 1.3, Math.sin(t * 2.4 + k) * r * 0.4, Math.sin(a) * r * 1.3); b.rotation.x += dt * 5; b.rotation.z += dt * 3; }); });
    }
  } catch (e) { g.clear && g.clear(); ball(r, bm({ color: { fire: '#ff8a22', wind: '#e6f6ff', water: '#4db4ff', earth: '#86817a' }[el] || '#ffffff', opacity: 0.8 })); }
  g.userData.tick = (dt, t) => { for (const f of tick) f(dt, t); };
  return g;
}

/* ---- Fighter: ball mounts under the feet ---- */
Fighter.prototype.flyWant = function () { return !!((this.act && this.act.type === 'jet') || (this.glideT > 0 && !this.grounded && !this.cling && !this.mantle && !this.ride)); };
Fighter.prototype.setMount = function (kind) {
  this.dropMount(); const r = kind === 'fly' ? 0.7 : 0.56, g = makeOrb(this.el, r); g.position.set(this.x, this.y - 0.4, this.z); W.scene.add(g);
  this.mount = { g, kind, r, t: 0, y: this.y - 0.4, vy: 0, hold: kind === 'jump' ? 0.2 : 99 };
};
Fighter.prototype.dropMount = function () { if (!this.mount) return; W.scene.remove(this.mount.g); this.mount = null; };
Fighter.prototype.popMount = function () {
  const m = this.mount; if (!m) return; const x = this.x, y = m.y, z = this.z;
  if (this.el === 'fire') fxEl('fire', x, y, z, 10, 4, 1.1); else if (this.el === 'water') { fxEl('water', x, y, z, 12, 5, 1); FX.ring(x, y, z, 0.3, 1.8, 0.3, '#bfe6ff'); }
  else if (this.el === 'wind') { FX.ring(x, y, z, 0.3, 2.2, 0.3, '#e8f6ff'); FX.emit(x, y, z, 6, { kind: 'wind', spd: 3, size: 1 }); } else { FX.chunks(x, y, z, 7, 5); FX.emit(x, y, z, 5, { kind: 'dust', spd: 2.2, size: 1 }); }
  this.dropMount();
};
Fighter.prototype.mountUpdate = function (dt) {
  const want = this.flyWant(); let m = this.mount;
  if (want && (!m || m.kind !== 'fly')) { this.setMount('fly'); m = this.mount; }
  if (m && m.kind === 'fly' && !want) { this.popMount(); return; }
  if (!m) return; m.t += dt;
  let sc;
  if (m.kind === 'jump') {
    if (m.t < m.hold) { m.y = this.y - 0.36; sc = Math.min(1, 0.4 + m.t / 0.1); }
    else { m.vy -= 24 * dt; m.y += m.vy * dt; sc = Math.max(0.02, 1 - (m.t - m.hold) / 0.3); if (m.t >= m.hold + 0.3 || m.y < 0.05) { this.popMount(); return; } }
  } else { m.y = this.y - 0.46; sc = Math.min(1, 0.3 + m.t / 0.14); }
  m.g.position.set(this.x, m.y, this.z); m.g.scale.setScalar(sc); m.g.userData.tick(dt, m.t);
  const n = m.kind === 'fly' ? 1 : 0.6, ex = -this.vx * 0.08, ez = -this.vz * 0.08;
  if (this.el === 'fire') { FX.emit(this.x, m.y - 0.15, this.z, m.kind === 'fly' ? 3 : 2, { kind: 'fire', spd: 0.6, dx: ex, dy: -3.2, dz: ez, size: 1.2, life: 0.9, jit: 0.3 }); if (Math.random() < 0.5) FX.emit(this.x, m.y, this.z, 1, { kind: 'ember', spd: 2, dy: -1 }); }
  else if (this.el === 'water') { if (Math.random() < n) FX.emit(this.x, m.y - 0.1, this.z, 1, { kind: 'drop', spd: 2.2, dy: -1.5, dx: ex, dz: ez }); if (Math.random() < n * 0.6) FX.emit(this.x, m.y, this.z, 1, { kind: 'mist', spd: 0.8, dy: -0.8, size: 0.8, life: 0.7 }); }
  else if (this.el === 'wind') { if (Math.random() < n) FX.emit(this.x, m.y - 0.1, this.z, 1, { kind: 'wind', spd: 1.4, dx: ex, dy: -1.2, dz: ez, size: 0.9, life: 0.6 }); }
  else if (Math.random() < n) { FX.emit(this.x, m.y - 0.2, this.z, 1, { kind: 'dust', spd: 1, dy: -0.6, size: 0.7, life: 0.6 }); if (Math.random() < 0.3) FX.chunks(this.x, m.y - 0.2, this.z, 1, 2); }
};

/* ---- Water: ice slide you ride until you press the button again ---- */
function startRide() {} // holds the one-time hint flag
Fighter.prototype.startRide = function (I) {
  if (this.ride) return; if (this === M.p && !startRide.told) { startRide.told = 1; Net.toast('ICE SLIDE — AIM UP TO CLIMB · PRESS AGAIN TO STOP'); } const [fx, fz] = fwdOf(I.faceYaw);
  this.ride = { t: 0, hd: I.faceYaw, sp: 12, vy: 0, hit: 0, lx: this.x, lz: this.z, ly: this.y, n: 0, auto: !this.isP, puppet: !!this.remote, foe: foeOf(this) };
  this.act = null; this.glideT = 0; this.vx = fx * 12; this.vz = fz * 12; this.vy = 0; fxEl('water', this.x, this.y + 0.2, this.z, 12, 5, 1.1); FX.ring(this.x, this.y + 0.1, this.z, 0.4, 2.4, 0.3, '#bfe6ff'); Snd.play('water');
};
Fighter.prototype.stopRide = function (silent) {
  if (!this.ride) return; this.ride = null; this.vx *= 0.55; this.vz *= 0.55; fxEl('water', this.x, this.y + 0.1, this.z, 10, 4, 1);
  if (!silent && this === M.p && Net.on) Net.send({ t: 'ridestop' });
};
/* per-frame steering / climbing of the slide (local physics) */
Fighter.prototype.rideMove = function (dt, I, wx, wz, mv) {
  const R = this.ride; R.t += dt;
  const des = Math.atan2(wx, wz), diff = angDiff(R.hd, des), back = mv > 0.15 && Math.abs(diff) > 2.2;
  if (mv > 0.15 && !back) R.hd += clamp(diff, -3.1 * dt, 3.1 * dt);
  R.sp = damp(R.sp, back ? 7 : (mv > 0.15 ? 16 : 13), 4, dt);
  this.vx = Math.sin(R.hd) * R.sp; this.vz = Math.cos(R.hd) * R.sp;
  const ay = I.aimDir ? I.aimDir.y : 0; let climb = 0;
  if (ay > 0.12) climb = clamp((ay - 0.12) * 2.2, 0, 0.7) * R.sp; else if (ay < -0.14) climb = -clamp((-ay - 0.14) * 2.4, 0, 0.85) * R.sp;
  R.vy = damp(R.vy, climb, 6, dt); this.vy = R.vy; this.flow -= RIDE_DRAIN * dt;
  const foe = R.foe; if (R.hit > 0) R.hit -= dt;
  if (foe && !foe.ko && !foe.rag.on && R.hit <= 0 && Math.hypot(foe.x - this.x, foe.z - this.z) < 1.8 && Math.abs(foe.y - this.y) < 1.9) { R.hit = 0.7; foe.hurt(this, 8, Math.sin(R.hd) * 11, Math.cos(R.hd) * 11, { up: 5, stun: 0.35, gain: 6 }); }
  if (R.auto && R.t > 2) this.stopRide();
  else if (R.t > RIDE_MAX || this.flow <= 0 || this.stunT > 0 || this.ko || M.st !== 'fight') this.stopRide();
};
/* ice tiles laid under the rider (also runs for remote puppets, from their position) */
const _iceM = () => (_iceM.m = _iceM.m || ICEMAT()); // one shared ice material for every tile
const _tileGeo = () => (_tileGeo.g = _tileGeo.g || new THREE.BoxGeometry(2.1, 0.22, 1.25));
Fighter.prototype.rideVisual = function (dt) {
  const R = this.ride; if (!R) return; if (R.puppet) R.t += dt; const dx = this.x - R.lx, dz = this.z - R.lz, dist = Math.hypot(dx, dz);
  if (dist > 0.85) {
    const hd = Math.atan2(dx, dz), slope = Math.atan2(this.y - R.ly, dist); R.hd = R.puppet ? hd : R.hd;
    const t = new THREE.Group(), a = new THREE.Mesh(_tileGeo(), _iceM()), b = new THREE.Mesh(GK, _iceM());
    a.position.y = 0; b.scale.set(0.2, 0.5, 0.2); b.position.set(R.n % 2 ? 0.95 : -0.95, 0.3, 0); t.add(a); t.add(b);
    t.position.set(this.x, this.y, this.z); t.rotation.order = 'YXZ'; t.rotation.y = hd; t.rotation.x = -slope; t.scale.set(0.3, 0.3, 0.3); W.scene.add(t);
    if (this.y > 1.3 && R.n % 2 === 0) { const c = new THREE.Mesh(GC, _iceM()); c.scale.set(0.3, this.y - 0.3, 0.3); c.position.set(this.x, (this.y - 0.3) / 2, this.z); W.scene.add(c); (M.tiles = M.tiles || []).push({ g: c, t: 0, life: 2.3, grow: 0.2, col: true }); }
    (M.tiles = M.tiles || []).push({ g: t, t: 0, life: 2.4, grow: 0.12, col: false }); R.n++; R.lx = this.x; R.lz = this.z; R.ly = this.y;
    FX.emit(this.x, this.y - 0.05, this.z, 2, { kind: 'mist', spd: 1, dy: 0.8, size: 0.9, life: 0.7 }); if (Math.random() < 0.6) FX.emit(this.x + Math.cos(hd) * 0.8, this.y, this.z - Math.sin(hd) * 0.8, 1, { kind: 'drop', spd: 2, dy: 2 });
  }
};
function updateTiles(dt) {
  const T = M.tiles; if (!T) return;
  for (let i = T.length - 1; i >= 0; i--) {
    const o = T[i]; o.t += dt; const k = Math.min(1, o.t / o.grow), out = Math.max(0, (o.life - o.t) / 0.35);
    if (o.col) o.g.scale.set(0.3 * k * Math.min(1, out), o.g.scale.y, 0.3 * k * Math.min(1, out)); else o.g.scale.setScalar((0.3 + 0.7 * k) * Math.min(1, out));
    if (o.t >= o.life) { W.scene.remove(o.g); T.splice(i, 1); }
  }
}

/* ---- Earth: Spire Wall spikes can be fired one by one with the attack button ---- */
function spikeWall(f) {
  if (f === M.p && !spikeWall.told) { spikeWall.told = 1; Net.toast('19 SPIKES — HOLD ATTACK TO FIRE THEM'); }
  f.spikes = []; const hx = CFG.HX - 0.8, hz = CFG.HZ - 0.8;
  SPIKE_ROWS.forEach((row, ri) => {
    for (let i = 0; i < row.n; i++) {
      const off = i - (row.n - 1) / 2, a = f.face + off * row.step, x = clamp(f.x + Math.sin(a) * row.r, -hx, hx), z = clamp(f.z + Math.cos(a) * row.r, -hz, hz);
      const h = row.h * (1 - (Math.abs(off) / row.n) * 0.55) * (0.9 + Math.random() * 0.25), s = addSpire(f, x, z, h, row.w, 40, 12, { speed: 7 + Math.random() * 5 });
      s.delay = ri * 0.1 + Math.abs(off) * 0.035; s.off = off + ri * 0.5; f.spikes.push(s);
    }
  });
}
Fighter.prototype.spikeReady = function () { if (!this.spikes) return 0; this.spikes = this.spikes.filter((s) => M.spires.includes(s)); return this.spikes.length; };
Fighter.prototype.fireSpike = function (I, foe) {
  if (!this.spikeReady()) return false;
  const tgt = foe && !foe.ko ? foe : null, ang = tgt ? Math.atan2(tgt.x - this.x, tgt.z - this.z) : I.faceYaw;
  let best = null, bd = 1e9; // the spike closest to the direction of the target goes first, so the wall peels off from the front
  for (const s of this.spikes) { if (s.rise < 0.85) continue; const a = Math.abs(angDiff(ang, Math.atan2(s.g.position.x - this.x, s.g.position.z - this.z))); if (a < bd) { bd = a; best = s; } }
  if (!best) return false;
  const s = best, sx = s.g.position.x, sz = s.g.position.z;
  this.spikes.splice(this.spikes.indexOf(s), 1); const si = M.spires.indexOf(s); if (si >= 0) M.spires.splice(si, 1); if (s.coll) { killColl(s.coll); s.coll = null; }
  fxEl('earth', sx, 0.3, sz, 6, 4, 0.9); Snd.play('rock');
  const piv = new THREE.Group(); piv.rotation.order = 'YXZ'; piv.position.set(sx, 0, sz); s.g.position.set(0, 0, 0); piv.add(s.g); W.scene.add(piv); // pivot sits at the spike's base; the cone points along +y until it tilts over
  const dx = (tgt ? tgt.x : this.x + Math.sin(ang) * 20) - sx, dz = (tgt ? tgt.z : this.z + Math.cos(ang) * 20) - sz, dl = Math.hypot(dx, dz) || 1;
  (M.spk = M.spk || []).push({ g: piv, owner: this, x: sx, y: 0, z: sz, dx: dx / dl, dy: 0, dz: dz / dl, h: s.h, t: 0, sp: 0, hit: false });
  if (this === M.p && Net.on) Net.send({ t: 'spk', fy: +ang.toFixed(3) });
  return true;
};
function hitsOther(x, y, z, m, owner) { for (const c of W.colls) if (c.owner !== owner && x > c.minx - m && x < c.maxx + m && z > c.minz - m && z < c.maxz + m && y < c.top + m && y > c.bot - m) return c; return null; }
function updateSpikes(dt) {
  const L = M.spk; if (!L) return;
  for (let i = L.length - 1; i >= 0; i--) {
    const k = L[i]; k.t += dt; const foe = foeOf(k.owner), U = 0.17; let done = false;
    if (k.t < U) { // tear free: lift and tilt towards the target
      const u = k.t / U; k.y = 0.15 + 0.7 * u; k.g.rotation.y = Math.atan2(k.dx, k.dz); k.g.rotation.x = u * (Math.PI / 2); k.g.position.set(k.x, k.y, k.z);
    } else {
      k.sp = Math.min(40, (k.sp || 16) + 70 * dt);
      if (foe && !foe.ko) { // gentle homing so a moving target still gets hit
        let tx = foe.x - k.x, ty = foe.y + 0.85 - k.y, tz = foe.z - k.z; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl; const b = Math.min(1, 3.2 * dt);
        k.dx += (tx - k.dx) * b; k.dy += (ty - k.dy) * b; k.dz += (tz - k.dz) * b; const dl = Math.hypot(k.dx, k.dy, k.dz) || 1; k.dx /= dl; k.dy /= dl; k.dz /= dl;
      }
      k.x += k.dx * k.sp * dt; k.y = Math.max(0.45, k.y + k.dy * k.sp * dt); k.z += k.dz * k.sp * dt;
      k.g.rotation.y = Math.atan2(k.dx, k.dz); k.g.rotation.x = Math.PI / 2 - Math.asin(clamp(k.dy, -0.95, 0.95)); k.g.position.set(k.x, k.y, k.z);
      FX.emit(k.x, 0.2, k.z, 1, { kind: 'dust', spd: 0.8, size: 0.8, life: 0.6 }); if (Math.random() < 0.3) FX.chunks(k.x, 0.3, k.z, 1, 2);
      if (foe && !foe.ko && !foe.rag.on && !k.hit) {
        for (const f of [0.4, 0.75, 1]) {
          const px = k.x + k.dx * k.h * f, py = k.y + k.dy * k.h * f, pz = k.z + k.dz * k.h * f;
          if (Math.hypot(foe.x - px, foe.z - pz) < 1 && py > foe.y - 0.3 && py < foe.y + 2.1) {
            k.hit = true; foe.hurt(k.owner, 5, k.dx * 7, k.dz * 7, { up: 2, stun: 0.14, gain: 4 }); // 19 spikes x 5 = a big but not instant-KO barrage fxEl('earth', px, py, pz, 16, 7, 1.4); FX.ring(px, 0.1, pz, 0.4, 2.4, 0.3, '#d8c8a8'); FX.chunks(px, py, pz, 8, 7); Snd.play('rock'); done = true; break;
          }
        }
      }
      const tx2 = k.x + k.dx * k.h, tz2 = k.z + k.dz * k.h; if (!done && (k.t > 2.2 || Math.abs(tx2) > CFG.HX + 1 || Math.abs(tz2) > CFG.HZ + 1 || hitsOther(tx2, k.y, tz2, 0.25, k.owner))) { fxEl('earth', tx2, k.y, tz2, 10, 5, 1.1); FX.chunks(tx2, k.y, tz2, 5, 5); done = true; }
    }
    if (done) { W.scene.remove(k.g); L.splice(i, 1); }
  }
}

/* called once per frame from the main loop */
function updateMoves(dt) { updateTiles(dt); updateSpikes(dt); }
function clearMoves() { for (const t of (M.tiles || [])) W.scene.remove(t.g); M.tiles = []; for (const k of (M.spk || [])) W.scene.remove(k.g); M.spk = []; for (const f of [M.p, M.e]) { if (f) { f.dropMount && f.dropMount(); f.ride = null; f.spikes = []; } } }
