/* ============ shields: one SHIELD power per element (button X / touch shield icon) ============
   water  -> sphere of water around the avatar        wind -> sphere of swirling air around the avatar
   fire   -> wall of flame held in front of the avatar earth -> a gigantic boulder rises from the ground in front;
                                                       press attack to blast it at the enemy
   Ball shields block hits from every side, the flame wall and the boulder only block hits that come from their front. */
const SH_COL = { fire: '#ff9a2a', water: '#7fd0ff', wind: '#ffffff', earth: '#c4b49a' };

function _shMat(o) { return new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }, o)); }
function _shSpr(g, tex, col, sc, additive, op) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fxT(tex), color: col, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: op, fog: false }));
  s.scale.set(sc, sc, 1); g.add(s); return s;
}
function _shBall(g, rad, mat, y) { const m = new THREE.Mesh(GSH, mat); m.scale.setScalar(rad); m.position.y = y == null ? 1.0 : y; g.add(m); return m; }

/* ---- look + per-frame animation of each shield; each returns a tick(dt, t, s) ---- */
function buildShieldVisual(el, kind, g) {
  const ADD = THREE.AdditiveBlending, R = 1.6;
  if (kind === 'ball' && el === 'water') {
    const shell = _shBall(g, R, _shMat({ color: '#4db4ff', opacity: 0.2 })), flow = _shBall(g, R * 0.98, _shMat({ map: fxT('wtileO'), color: '#bfe6ff', opacity: 0.24 }));
    const rim = _shBall(g, R * 1.05, _shMat({ color: '#9fdcff', opacity: 0.14, side: THREE.BackSide, blending: ADD })), glint = _shSpr(g, 'glow', '#ffffff', 0.9, true, 0.9), glow = _shSpr(g, 'glow', '#3fb0ff', R * 2.6, true, 0.28), drops = [];
    glint.position.set(-0.55, 1.75, 0.9); glow.position.y = 1.0;
    for (let k = 0; k < 7; k++) drops.push(_shSpr(g, 'drop', '#9fdcff', 0.34, false, 0.95));
    return (dt, t) => {
      flow.rotation.y += dt * 1.6; fxT('wtileO').offset.x = (t * 0.3) % 1; shell.scale.setScalar(R * (1 + 0.03 * Math.sin(t * 7))); rim.scale.setScalar(R * (1.05 + 0.025 * Math.sin(t * 5 + 1))); glow.scale.setScalar(R * (2.5 + 0.2 * Math.sin(t * 6)));
      drops.forEach((d, k) => { const a = t * 2.6 + k * 0.9, h = 1.0 + Math.sin(t * 1.7 + k * 1.9) * 1.0; d.position.set(Math.cos(a) * R * Math.sqrt(Math.max(0.05, 1 - ((h - 1) / R) ** 2)), h, Math.sin(a) * R * Math.sqrt(Math.max(0.05, 1 - ((h - 1) / R) ** 2))); });
    };
  }
  if (kind === 'ball') { // wind
    const shell = _shBall(g, R, _shMat({ color: '#e9f7ff', opacity: 0.08, blending: ADD })), sw = _shBall(g, R * 0.99, _shMat({ map: fxT('streakO'), color: '#ffffff', opacity: 0.32, blending: ADD })), glow = _shSpr(g, 'glow', '#bfe6ff', R * 2.6, true, 0.25), rings = [], wisps = [];
    glow.position.y = 1.0;
    for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.TorusGeometry(R * 0.96, 0.03, 6, 48), _shMat({ color: '#ffffff', opacity: 0.5, blending: ADD })); m.position.y = 1.0; m.rotation.set(k * 1.05, k * 0.7, k * 0.4); g.add(m); rings.push(m); }
    for (let k = 0; k < 6; k++) wisps.push(_shSpr(g, k % 2 ? 'wispA' : 'wispB', '#ffffff', 1.5, true, 0.5));
    return (dt, t) => {
      sw.rotation.y += dt * 5; fxT('streakO').offset.y = -((t * 0.8) % 1); shell.scale.setScalar(R * (1 + 0.025 * Math.sin(t * 8)));
      rings.forEach((m, k) => { m.rotation.y += dt * (k % 2 ? -5.5 : 6.5); m.rotation.x += dt * (k + 1) * 0.6; });
      wisps.forEach((w, k) => { const a = t * 4.4 + k * 1.047, h = 1.0 + Math.sin(t * 2.5 + k * 2) * 0.9, rr = R * Math.sqrt(Math.max(0.05, 1 - ((h - 1) / R) ** 2)); w.position.set(Math.cos(a) * rr, h, Math.sin(a) * rr); w.material.rotation = t * 3 + k; });
    };
  }
  if (kind === 'front') { // fire wall, an open arc of flame in front of the avatar (+z is forward)
    const ARC = 2.1, wall = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 2.5, 20, 1, true, -ARC / 2, ARC), _shMat({ color: '#ff6a10', opacity: 0.16, blending: ADD })), core = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.66, 2.3, 20, 1, true, -ARC / 2, ARC), _shMat({ color: '#ffb43a', opacity: 0.08, blending: ADD })), fl = [];
    wall.position.y = 1.25; core.position.y = 1.2; g.add(wall); g.add(core);
    for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * ARC, s = _shSpr(g, k % 2 ? 'flameA' : 'flameB', ['#ff9a2a', '#ff7a1a', '#ffb43a'][k % 3], 1.6, true, 0.55); s.position.set(Math.sin(a) * 1.75, 1.0, Math.cos(a) * 1.75); fl.push({ s, a, ph: Math.random() * 6 }); }
    const halo = _shSpr(g, 'glow', '#ff6a14', 3.2, true, 0.12); halo.position.set(0, 1.2, 1.5);
    return (dt, t, s) => {
      wall.material.opacity = 0.15 + 0.05 * Math.sin(t * 13); halo.scale.setScalar(3.1 + 0.3 * Math.sin(t * 9));
      for (const f of fl) { const k = 1 + 0.22 * Math.sin(t * 14 + f.ph); f.s.scale.set(1.2 * k, 1.9 * k, 1); f.s.position.y = 1.1 + 0.18 * Math.sin(t * 10 + f.ph); f.s.material.rotation = Math.sin(t * 6 + f.ph) * 0.25; }
      if (Math.random() < 0.5) { const a = (Math.random() - 0.5) * ARC + s.yaw; FX.emit(s.px + Math.sin(a) * 1.7, s.py + 0.4 + Math.random() * 1.6, s.pz + Math.cos(a) * 1.7, 1, { kind: 'fire', spd: 0.4, dy: 1.6, size: 0.55, life: 0.6 }); }
    };
  }
  return () => {};
}

Fighter.prototype.dropShield = function (burst) {
  const s = this.sh; if (!s) return; this.sh = null;
  if (s.g) { W.scene.remove(s.g); if (burst) { const c = SH_COL[this.el]; FX.ring(this.x, this.y + 1.0, this.z, 0.6, 3.2, 0.35, c); fxEl(this.el, this.x, this.y + 1.0, this.z, 14, 6, 1.2); Snd.play(this.el === 'water' ? 'water' : this.el === 'fire' ? 'fire' : 'wind'); } }
};

Fighter.prototype.raiseShield = function (kind) {
  this.dropShield(false); const el = this.el, [fx, fz] = fwdOf(this.face);
  if (kind === 'boulder') {
    let x = clamp(this.x + fx * 3.4, -(CFG.HX - 1.8), CFG.HX - 1.8), z = clamp(this.z + fz * 3.4, -(CFG.HZ - 1.8), CFG.HZ - 1.8);
    const g = new THREE.Group(), body = solid(geoRock(0), toonMat('#86817a'), 1.9, 1.75, 1.9, 0.06);
    body.position.y = 1.35; g.add(body);
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.4, b = solid(geoRock(1 + (k % 2)), toonMat(k % 2 ? '#9a948b' : '#76716a'), 0.6, 0.5, 0.6, 0.04); b.position.set(Math.cos(a) * 1.7, 0.3, Math.sin(a) * 1.7); b.rotation.y = a; g.add(b); }
    g.position.set(x, 0, z); g.rotation.y = Math.random() * TAU; g.scale.y = 0.01; W.scene.add(g);
    const coll = addColl(x, z, 3.1, 3.1, 0, g); coll.hp = 95; coll.owner = this;
    const sp = { g, coll, h: 3.3, life: 12, rise: 0, speed: 3.4, owner: this, flash: 0, el: 'earth' }; M.spires.push(sp);
    const foe = foeOf(this); if (foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - x, foe.z - z) < 2.5 && foe.y < 1) foe.hurt(this, 8, (foe.x - x) * 4, (foe.z - z) * 4, { up: 9, stun: 0.4 });
    FX.crack(x, z, 3.6); FX.ring(x, 0.1, z, 0.6, 4, 0.45, '#c4b49a'); fxEl('earth', x, 0.3, z, 22, 6, 1.4); G.shake = Math.max(G.shake, 0.5); Snd.play('big');
    this.sh = { kind, el, sp, t: 0, life: 12, ang: this.face, cone: 1.25 }; return;
  }
  const g = new THREE.Group(); W.scene.add(g);
  this.sh = { kind, el, g, t: 0, life: kind === 'ball' ? 5.5 : 5, hp: kind === 'ball' ? 46 : 52, ang: this.face, yaw: this.face, cone: kind === 'ball' ? Math.PI : 1.4, px: this.x, py: this.y, pz: this.z };
  this.sh.tick = buildShieldVisual(el, kind, g); g.position.set(this.x, this.y, this.z); g.rotation.y = this.face;
  FX.ring(this.x, this.y + 0.2, this.z, 0.4, 2.8, 0.35, SH_COL[el]); if (el !== 'fire') fxEl(el, this.x, this.y + 1.0, this.z, 12, 5, 1.1); G.shake = Math.max(G.shake, 0.2); Snd.play(el === 'water' ? 'water' : el === 'fire' ? 'fire' : 'wind');
};

Fighter.prototype.updateShield = function (dt) {
  const s = this.sh; if (!s) return; s.t += dt;
  if (s.kind === 'boulder') { if (!M.spires.includes(s.sp) || (s.sp.coll && s.sp.coll.hp <= 0) || this.ko) this.sh = null; return; } // the spire system raises it, ages it and breaks it
  if (this.ko || s.t >= s.life) { this.dropShield(true); return; }
  s.yaw = dampAng(s.yaw, this.face, 14, dt); s.px = this.x; s.py = this.y; s.pz = this.z;
  const g = s.g, pop = Math.min(1, s.t / 0.22), out = Math.min(1, (s.life - s.t) / 0.35), sc = (1 - (1 - pop) * (1 - pop)) * (0.4 + 0.6 * out);
  g.position.set(this.x, this.y, this.z); g.rotation.y = s.kind === 'front' ? s.yaw : g.rotation.y; g.scale.setScalar(Math.max(0.01, sc)); s.tick(dt, G.t, s);
};

/* returns true when the shield took the hit (the fighter is not hurt) */
Fighter.prototype.shieldTake = function (src, dmg, kx, kz) {
  const s = this.sh; if (!s) return false;
  let ax = -kx, az = -kz; if (src && src !== this) { ax = src.x - this.x; az = src.z - this.z; }
  const a = Math.atan2(ax, az);
  if (s.kind !== 'ball' && Math.abs(angDiff(s.kind === 'front' ? s.yaw : s.ang, a)) > s.cone) return false; // came from behind the wall / boulder
  const l = Math.hypot(ax, az) || 1, hx = this.x + ax / l * 1.6, hz = this.z + az / l * 1.6, col = SH_COL[this.el];
  FX.ring(hx, this.y + 1.1, hz, 0.2, 1.5, 0.22, col); fxEl(this.el, hx, this.y + 1.1, hz, 7, 4, 0.9); G.shake = Math.max(G.shake, 0.15); G.hitstop = Math.max(G.hitstop, 0.02); Snd.play('hit');
  if (src && src.isP) M.hitMark = 0.1;
  if (s.kind === 'boulder') { const c = s.sp.coll; if (c) { c.hp -= dmg; c.flash = 0.15; } FX.chunks(hx, this.y + 1.2, hz, 3, 4, '#8a8479'); return true; }
  s.hp -= dmg; if (s.hp <= 0) this.dropShield(true);
  return true;
};

/* ---- earth: blast the boulder with the attack button ---- */
Fighter.prototype.boulderReady = function () { const s = this.sh; return !!(s && s.kind === 'boulder' && M.spires.includes(s.sp) && s.sp.rise > 0.8); };
Fighter.prototype.fireBoulder = function (I, fromNet) {
  if (!this.boulderReady()) return false;
  const sp = this.sh.sp, bx = sp.g.position.x, bz = sp.g.position.z, by = 1.9; this.sh = null;
  W.scene.remove(sp.g); if (sp.coll) killColl(sp.coll); const i = M.spires.indexOf(sp); if (i >= 0) M.spires.splice(i, 1);
  let d = I.aimDir; if (I.aimPt) { const px = I.aimPt.x - bx, py = I.aimPt.y - by, pz = I.aimPt.z - bz, pl = Math.hypot(px, py, pz); if (pl > 4) d = V3(px / pl, py / pl, pz / pl); }
  fxEl('earth', bx, 1.2, bz, 26, 7, 1.6); FX.chunks(bx, 1.2, bz, 10, 7); FX.ring(bx, 0.1, bz, 0.5, 4, 0.4, '#c4b49a'); FX.crack(bx, bz, 3); G.shake = Math.max(G.shake, 0.55); Snd.play('big');
  spawnProj({ owner: this, kind: 'rock', x: bx, y: by, z: bz, dx: d.x, dy: d.y, dz: d.z, spd: 34, g: 3, r: 1.5, dmg: 28, kb: 18, up: 8, heavy: true, splash: 3.2, life: 2.6 });
  if (this === M.p && Net.on && !fromNet) Net.send({ t: 'bld', ad: [d.x, d.y, d.z].map((v) => +v.toFixed(3)) });
  return true;
};
Fighter.prototype.remoteBoulder = function (m) { this.fireBoulder({ aimDir: V3(m.ad[0], m.ad[1], m.ad[2]) }, true); };

/* ---- the SHIELD power of every element ---- */
CAST.earth.s = { name: 'BOULDER SHIELD', cost: 30, cd: 12, anim: 'slam', dur: 0.55, fire: 0.25, slow: 0.3, go(f) { f.raiseShield('boulder'); } };
CAST.fire.s = { name: 'FLAME SHIELD', cost: 22, cd: 9, anim: 'push', dur: 0.5, fire: 0.2, slow: 0.4, go(f) { f.raiseShield('front'); } };
CAST.water.s = { name: 'WATER SPHERE', cost: 25, cd: 11, anim: 'armor', dur: 0.5, fire: 0.2, slow: 0.4, go(f) { f.raiseShield('ball'); } };
CAST.wind.s = { name: 'AIR SPHERE', cost: 25, cd: 11, anim: 'armor', dur: 0.5, fire: 0.2, slow: 0.4, go(f) { f.raiseShield('ball'); } };
delete CAST.earth.e; // the orbiting stone armour is gone: the boulder shield replaces it
