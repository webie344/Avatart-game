/* ============ combat: fighters, movement, wall cling, 4 elements, projectiles, AI, rounds ============ */
const M = { p: null, e: null, projs: [], spires: [], runs: [], strips: [], vorts: [], temp: [], st: 'menu', stT: 0, round: 1, wins: [0, 0], roundT: 90, hitMark: 0, net: null };
const fwdOf = (yaw) => [Math.sin(yaw), Math.cos(yaw)];
const foeOf = (f) => (f === M.p ? M.e : M.p);
const GV = new THREE.ConeGeometry(1, 1, 18, 1, true), GTOR = new THREE.TorusGeometry(1, 0.08, 6, 22, Math.PI);
const WMAT = (op) => new THREE.MeshBasicMaterial({ color: '#6cc4ff', transparent: true, opacity: op || 0.6, side: THREE.DoubleSide, depthWrite: false });
const AMAT = (op) => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: op || 0.3, side: THREE.DoubleSide, depthWrite: false });
const ELS = ['earth', 'fire', 'water', 'wind'];
const GCONE = new THREE.ConeGeometry(1, 1, 6, 1), GSP = new THREE.CylinderGeometry(0.2, 0.58, 1, 5, 1); // GSP: tapered faceted rock shard
const ICEMAT = () => new THREE.MeshToonMaterial({ color: '#bfe9ff', gradientMap: gradTex(), emissive: new THREE.Color('#2a6a9a'), transparent: true, opacity: 0.88 });
function addTemp(g) { W.scene.add(g); M.temp.push(g); return g; }
function dropTemp(g) { W.scene.remove(g); const i = M.temp.indexOf(g); if (i >= 0) M.temp.splice(i, 1); }
function fadeGroup(g, k) { g.traverse((o) => { if (o.material) { if (o.userData.op === undefined) o.userData.op = o.material.opacity; o.material.opacity = o.userData.op * k; } }); }
function makeWave(w) { // side-profile of a breaking wave, extruded across its width
  const sh = new THREE.Shape(); sh.moveTo(-1.3, 0); sh.lineTo(-1.3, 0.8); sh.quadraticCurveTo(-0.9, 2.0, 0.1, 2.7); sh.quadraticCurveTo(1.0, 3.1, 1.5, 2.6); sh.quadraticCurveTo(1.7, 2.1, 1.1, 2.0);
  sh.quadraticCurveTo(0.7, 2.2, 0.55, 1.7); sh.quadraticCurveTo(0.45, 0.9, 0.7, 0); sh.lineTo(-1.3, 0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 10 }); geo.translate(0, 0, -w / 2);
  const g = new THREE.Group(), m = new THREE.Mesh(geo, WMAT(0.7)); m.rotation.y = -Math.PI / 2; g.add(m);
  const foam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true, fog: false })); foam.rotation.y = -Math.PI / 2; foam.scale.set(1.04, 1.04, 1.04); g.add(foam);
  return g;
}

/* ---------- world collision ---------- */
function collide(f) {
  const R = CFG.R; let floorY = 0, contact = null;
  for (const c of W.colls) {
    if (f.x <= c.minx - R || f.x >= c.maxx + R || f.z <= c.minz - R || f.z >= c.maxz + R) continue;
    const over = f.x > c.minx - R * 0.5 && f.x < c.maxx + R * 0.5 && f.z > c.minz - R * 0.5 && f.z < c.maxz + R * 0.5;
    if (f.y >= c.top - 0.3 && over) { floorY = Math.max(floorY, c.top); continue; }
    if (f.y < c.top - 0.02 && f.y + CFG.H > c.bot) {
      const dl = f.x - (c.minx - R), dr = (c.maxx + R) - f.x, db = f.z - (c.minz - R), df = (c.maxz + R) - f.z, m = Math.min(dl, dr, db, df);
      let nx = 0, nz = 0;
      if (m === dl) { f.x = c.minx - R; nx = -1; if (f.vx > 0) f.vx = 0; } else if (m === dr) { f.x = c.maxx + R; nx = 1; if (f.vx < 0) f.vx = 0; }
      else if (m === db) { f.z = c.minz - R; nz = -1; if (f.vz > 0) f.vz = 0; } else { f.z = c.maxz + R; nz = 1; if (f.vz < 0) f.vz = 0; }
      contact = { nx, nz, top: c.top, c };
    }
  }
  const bx = CFG.HX - R, bz = CFG.HZ - R;
  if (f.x > bx) { f.x = bx; if (f.vx > 0) f.vx = 0; contact = { nx: 1, nz: 0, top: 9, c: null }; } else if (f.x < -bx) { f.x = -bx; if (f.vx < 0) f.vx = 0; contact = { nx: -1, nz: 0, top: 9, c: null }; }
  if (f.z > bz) { f.z = bz; if (f.vz > 0) f.vz = 0; contact = { nx: 0, nz: 1, top: 9, c: null }; } else if (f.z < -bz) { f.z = -bz; if (f.vz < 0) f.vz = 0; contact = { nx: 0, nz: -1, top: 9, c: null }; }
  return { floorY, contact };
}

/* ---------- projectiles (rock, fire, water, air blade) ---------- */
function spawnProj(o) {
  const d = norm3(V3(o.dx, o.dy, o.dz)); const p = Object.assign({ age: 0, life: 2, g: 0, r: 0.5, spd: 28, dmg: 10, kb: 8, up: 0, heavy: false, splash: 0, kind: 'fire' }, o);
  p.vx = d.x * p.spd; p.vy = d.y * p.spd; p.vz = d.z * p.spd; let g;
  if (p.kind === 'rock') g = solid(GD, toonMat('#7f7a74'), p.r, p.r, p.r, 0.05);
  else if (p.kind === 'fire') { g = new THREE.Group(); const a = new THREE.Sprite(new THREE.SpriteMaterial({ map: PUFF_TEX[0], color: '#ff9a2a', transparent: true, depthWrite: false, fog: false })), b = new THREE.Sprite(new THREE.SpriteMaterial({ map: PUFF_TEX[1], color: '#fff2b0', transparent: true, depthWrite: false, fog: false })); a.scale.set(p.r * 4, p.r * 4, 1); b.scale.set(p.r * 2.4, p.r * 2.4, 1); g.add(a); g.add(b); }
  else if (p.kind === 'water') { g = new THREE.Group(); const a = new THREE.Mesh(GS, WMAT(0.72)), b = new THREE.Mesh(GS, AMAT(0.55)); a.scale.set(p.r * 0.9, p.r * 0.9, p.r * 2.6); b.scale.set(p.r * 0.5, p.r * 0.5, p.r * 1.8); g.add(a); g.add(b); }
  else if (p.kind === 'crescent') { const col = { fire: '#ff9a2a', water: '#6cc4ff', earth: '#d8c690', wind: '#ffffff' }[p.el] || '#ffffff'; g = new THREE.Group(); const tilt = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.4), mk = (sc, c, op) => { const m = new THREE.Mesh(GTOR, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.scale.set(sc, sc, sc * 0.5); m.rotation.z = tilt; g.add(m); }; mk(p.r * 2.6, col, 0.95); mk(p.r * 2.3, '#ffffff', 0.7); mk(p.r * 3.0, col, 0.35); }
  else { g = new THREE.Group(); const m = new THREE.Mesh(GTOR, AMAT(0.75)); m.rotation.x = Math.PI / 2; m.scale.set(p.r * 1.5, p.r * 1.5, p.r * 1.5); g.add(m); }
  g.position.set(p.x, p.y, p.z); if (p.kind === 'water' || p.kind === 'blade' || p.kind === 'crescent') g.lookAt(p.x + d.x, p.y + d.y, p.z + d.z);
  W.scene.add(g); p.mesh = g; M.projs.push(p); return p;
}
function endProj(p, explode) {
  const i = M.projs.indexOf(p); if (i >= 0) M.projs.splice(i, 1); W.scene.remove(p.mesh);
  if (!explode) return; const foe = foeOf(p.owner), k = p.kind;
  if (k === 'rock') { fxEl('earth', p.x, p.y, p.z, 20, 7, 1.2); FX.ring(p.x, Math.max(0.1, p.y), p.z, 0.4, p.splash + 0.8, 0.35, '#c4b49a'); Snd.play('rock'); }
  else if (k === 'fire') { fxEl('fire', p.x, p.y, p.z, 16, 6, 1.5); FX.emit(p.x, p.y, p.z, 2, { kind: 'glow', size: 2.2 }); FX.ring(p.x, Math.max(0.1, p.y), p.z, 0.4, p.splash + 1.2, 0.35, '#ffb02e'); Snd.play('fire'); }
  else if (k === 'water') { fxEl('water', p.x, p.y, p.z, 18, 6, 1.4); FX.ring(p.x, Math.max(0.1, p.y), p.z, 0.4, p.splash + 0.8, 0.35, '#9fe0ff'); Snd.play('water'); }
  else if (k === 'crescent') { fxEl(p.el, p.x, p.y, p.z, 20, 7, 1.5); FX.ring(p.x, Math.max(0.1, p.y), p.z, 0.4, p.splash + 1.2, 0.35, '#ffffff'); Snd.play('big'); }
  else { fxEl('wind', p.x, p.y, p.z, 10, 5, 1.1); FX.ring(p.x, Math.max(0.1, p.y), p.z, 0.3, 1.8, 0.25, '#ffffff'); }
  G.shake = Math.max(G.shake, 0.3);
  if (p.splash > 0 && foe && !foe.ko && !p.hitFoe) {
    const cy = clamp(p.y, foe.y + 0.2, foe.y + 1.6), d = Math.hypot(p.x - foe.x, cy - p.y, p.z - foe.z);
    if (d < p.splash + 0.5) { const l = Math.hypot(foe.x - p.x, foe.z - p.z) || 1; foe.hurt(p.owner, p.dmg * 0.7, (foe.x - p.x) / l * p.kb, (foe.z - p.z) / l * p.kb, { up: p.up, heavy: p.heavy }); }
  }
}
function updateProjs(dt) {
  for (let i = M.projs.length - 1; i >= 0; i--) {
    const p = M.projs[i]; if (!p) continue; p.age += dt; p.life -= dt; p.vy -= p.g * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.mesh.position.set(p.x, p.y, p.z);
    if (p.kind === 'rock') { p.mesh.rotation.x += 6 * dt; p.mesh.rotation.z += 4 * dt; FX.emit(p.x, p.y, p.z, 1, { kind: 'dust', spd: 0.8, size: 0.5, life: 0.6 }); if (Math.random() < 0.25) FX.chunks(p.x, p.y, p.z, 1, 2); }
    else if (p.kind === 'fire') { FX.emit(p.x, p.y, p.z, 2, { kind: 'fire', spd: 0.8, dx: -p.vx * 0.05, dy: 0.6, dz: -p.vz * 0.05, size: 1.1, life: 1.1 }); if (Math.random() < 0.5) FX.emit(p.x, p.y, p.z, 1, { kind: 'ember', spd: 2 }); }
    else if (p.kind === 'water') { FX.emit(p.x, p.y, p.z, 1, { kind: 'water', spd: 0.8, size: 0.8, life: 0.8 }); if (Math.random() < 0.6) FX.emit(p.x, p.y, p.z, 1, { kind: 'drop', spd: 1.5 }); }
    else if (p.kind === 'crescent') { for (let k = 0; k < 2; k++) fxTrail(p.el, { x: p.x + (Math.random() - 0.5) * p.r * 1.8, y: p.y + (Math.random() - 0.5) * p.r * 1.8, z: p.z + (Math.random() - 0.5) * p.r * 1.8 }, 1.1); }
    else FX.emit(p.x, p.y, p.z, 1, { kind: 'wind', spd: 0.6, size: 0.6, life: 0.7 });
    if (p.life <= 0 || p.y < p.r * 0.4 || Math.abs(p.x) > CFG.HX || Math.abs(p.z) > CFG.HZ || p.y > 14) { endProj(p, true); continue; }
    const c = hitsColl(p.x, p.y, p.z, p.r * 0.5);
    if (c && !(c.owner === p.owner && p.age < 0.35)) { if (c.hp != null) { c.hp -= p.dmg * 1.3; c.flash = 0.15; } endProj(p, true); continue; }
    const foe = foeOf(p.owner);
    if (foe && !foe.ko && !foe.rag.on) {
      const cy = clamp(p.y, foe.y + 0.2, foe.y + 1.6);
      if (Math.hypot(p.x - foe.x, p.y - cy, p.z - foe.z) < p.r + 0.5) { const l = Math.hypot(p.vx, p.vz) || 1; p.hitFoe = true; foe.hurt(p.owner, p.dmg, p.vx / l * p.kb, p.vz / l * p.kb, { up: p.up, heavy: p.heavy, stun: 0.35 }); endProj(p, true); }
    }
  }
}

/* ---------- solid constructions: rock spires, rock/water slabs ---------- */
function addSpire(owner, x, z, h, w, hp, life, o) {
  o = o || {}; const g = new THREE.Group(), cols = ['#7b7771', '#8f8a82', '#6e6a64', '#85807a'], sh = (c, sx, sy, sz, px, py, pz, rz, ry) => { const m = solid(GSP, toonMat(c), sx, sy, sz, 0.06); m.position.set(px, py, pz); m.rotation.set(0, ry || 0, rz || 0); g.add(m); return m; };
  // reference look: a tall main shard with 3 shorter jagged shards leaning off it, flat-shaded grey
  sh(cols[0], w * 1.1, h, w * 1.1, 0, h / 2, 0, (Math.random() - 0.5) * 0.12, Math.random() * 3);
  sh(cols[1], w * 0.7, h * 0.66, w * 0.7, w * 0.62, h * 0.33, w * 0.2, -0.3, Math.random() * 3);
  sh(cols[2], w * 0.6, h * 0.52, w * 0.6, -w * 0.55, h * 0.26, -w * 0.28, 0.34, Math.random() * 3);
  sh(cols[3], w * 0.5, h * 0.4, w * 0.5, w * 0.12, h * 0.2, -w * 0.62, -0.18, Math.random() * 3);
  g.position.set(x, 0, z); g.scale.y = 0.01; W.scene.add(g);
  let coll = null; if (!o.noColl) { const half = w * 0.8; coll = addColl(x, z, half * 2, half * 2, 0, g); coll.hp = hp; coll.owner = owner; }
  const s = { g, coll, h, life, rise: 0, speed: o.speed || 9, owner, flash: 0, el: 'earth' }; M.spires.push(s);
  const foe = foeOf(owner);
  if (coll && foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - x, foe.z - z) < w + 0.7 && foe.y < 1) foe.hurt(owner, 8, (foe.x - x) * 4, (foe.z - z) * 4, { up: 9, stun: 0.4 });
  fxEl('earth', x, 0.2, z, 8, 5, 1); return s;
}
function addSlab(owner, x, z, sx, sz, h, hp, life, kind) {
  const hold = new THREE.Group(); let m;
  if (kind === 'ice') { m = solid(GB, ICEMAT(), sx, h, sz, 0.05); } else if (kind === 'water') { m = new THREE.Group(); const a = new THREE.Mesh(GB, WMAT(0.55)), b = new THREE.Mesh(GB, AMAT(0.35)); a.scale.set(sx, h, sz); b.scale.set(sx * 0.7, h * 0.96, sz * 0.7); m.add(a); m.add(b); } else m = solid(GB, toonMat('#8a8479'), sx, h, sz, 0.06);
  m.position.y = h / 2; hold.add(m); hold.position.set(x, 0, z); hold.scale.y = 0.01; W.scene.add(hold);
  const coll = addColl(x, z, sx, sz, 0, hold); coll.hp = hp; coll.owner = owner;
  M.spires.push({ g: hold, coll, h, life, rise: 0, speed: 5, owner, flash: 0, el: kind === 'ice' ? 'ice' : kind === 'water' ? 'water' : 'earth' });
  fxEl(kind === 'ice' ? 'ice' : kind === 'water' ? 'water' : 'earth', x, 0.2, z, 16, 6, 1.2); FX.ring(x, 0.1, z, 0.5, 3, 0.4, kind === 'water' || kind === 'ice' ? '#9fe0ff' : '#c4b49a'); Snd.play(kind === 'water' || kind === 'ice' ? 'water' : 'rock'); if (kind !== 'water' && kind !== 'ice') FX.crack(x, z, Math.max(sx, sz) * 0.9);
}
function addIceSpike(owner, x, z, h, w, life, speed) {
  const g = new THREE.Group(), im = ICEMAT();
  const a = solid(GCONE, im, w, h, w, 0.035), b = solid(GCONE, im, w * 0.6, h * 0.66, w * 0.6, 0.03), c = solid(GCONE, im, w * 0.5, h * 0.5, w * 0.5, 0.03);
  a.position.y = h / 2; b.position.set(w * 0.7, h * 0.33, w * 0.2); b.rotation.z = -0.35; c.position.set(-w * 0.6, h * 0.25, -w * 0.3); c.rotation.z = 0.4; g.add(a); g.add(b); g.add(c); g.position.set(x, 0, z); g.scale.y = 0.01; W.scene.add(g);
  M.spires.push({ g, coll: null, h, life, rise: 0, speed: speed || 14, owner, flash: 0, el: 'ice' }); fxEl('ice', x, 0.3, z, 4, 3, 0.8);
}
function updateSpires(dt) {
  for (let i = M.spires.length - 1; i >= 0; i--) {
    const s = M.spires[i]; s.rise = Math.min(1, s.rise + dt * s.speed); s.g.scale.y = Math.max(0.01, s.rise); if (s.coll) s.coll.top = s.h * s.rise; s.life -= dt;
    if (s.coll && s.coll.flash > 0) { s.coll.flash -= dt; s.g.position.x += (Math.random() - 0.5) * 0.04; }
    if (s.life <= 0 || (s.coll && s.coll.hp <= 0)) { fxEl(s.el, s.g.position.x, 0.8, s.g.position.z, 18, 6, 1.3); W.scene.remove(s.g); if (s.coll) killColl(s.coll); M.spires.splice(i, 1); }
  }
}
/* flat water paths: the owner slides fast on them, the enemy gets slowed */
function addStrip(owner, x0, z0, x1, z1, w, life) {
  const lx = clamp(x1, -CFG.HX + 1, CFG.HX - 1), lz = clamp(z1, -CFG.HZ + 1, CFG.HZ - 1), dx = lx - x0, dz = lz - z0, len = Math.hypot(dx, dz) || 0.01;
  const t = waterTex().clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, len / 4), 1);
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, w), mat); m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.rotation.y = -Math.atan2(dz, dx); m.position.set((x0 + lx) / 2, 0.07, (z0 + lz) / 2); W.scene.add(m);
  M.strips.push({ m, mat, tex: t, x0, z0, x1: lx, z1: lz, w, life, max: life, owner });
}
function stripAt(x, z) {
  for (const s of M.strips) {
    const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz || 1, t = clamp(((x - s.x0) * dx + (z - s.z0) * dz) / l2, 0, 1), px = s.x0 + dx * t, pz = s.z0 + dz * t;
    if (Math.hypot(x - px, z - pz) < s.w / 2 + 0.25) return s;
  }
  return null;
}
function updateStrips(dt) {
  for (let i = M.strips.length - 1; i >= 0; i--) {
    const s = M.strips[i]; s.life -= dt; s.tex.offset.x -= dt * 0.8; s.mat.opacity = 0.8 * Math.min(1, s.life / 0.8);
    if (Math.random() < 0.25) { const t = Math.random(); FX.emit(lerp(s.x0, s.x1, t), 0.15, lerp(s.z0, s.z1, t), 1, { kind: 'mist', spd: 0.4, dy: 0.5, size: 0.5, life: 0.8 }); }
    if (s.life <= 0) { W.scene.remove(s.m); M.strips.splice(i, 1); }
  }
}
function updateVorts(dt) {
  for (let i = M.vorts.length - 1; i >= 0; i--) {
    const v = M.vorts[i]; v.life -= dt; spinVortex(v.g, dt, v.fly ? 11 : 7); if (v.follow) v.g.position.set(v.owner.x, v.owner.y, v.owner.z);
    if (v.fly) { const o = v.owner; v.foot.position.set(o.x, o.y + 0.25, o.z); for (const sd of ['L', 'R']) { const h = o.handPos(sd); v['h' + sd].position.set(h.x, h.y - 0.35, h.z); } }
    const gp = v.fly ? { x: v.owner.x, y: v.owner.y, z: v.owner.z } : v.g.position, a = Math.random() * TAU; FX.emit(gp.x + Math.cos(a) * 1.6, gp.y + Math.random() * 2.6, gp.z + Math.sin(a) * 1.6, 1, { kind: 'wind', spd: 0.6, dx: -Math.sin(a) * 4, dz: Math.cos(a) * 4, size: 0.7, life: 0.6 });
    if (v.life <= 0 || (v.cast && !(v.owner.act && v.owner.act.vort === v))) { dropTemp(v.g); M.vorts.splice(i, 1); }
  }
}
function clearField() {
  for (const p of M.projs.slice()) endProj(p, false); for (const s of M.spires) { W.scene.remove(s.g); if (s.coll) killColl(s.coll); }
  for (const s of M.strips) W.scene.remove(s.m); for (const g of M.temp.slice()) dropTemp(g);
  M.spires.length = 0; M.runs.length = 0; M.strips.length = 0; M.vorts.length = 0; FX.clear();
}
function updateRuns(dt) { for (let i = M.runs.length - 1; i >= 0; i--) { const r = M.runs[i]; r.t += dt; r.fn(Math.min(1, r.t / r.dur), dt); if (r.t >= r.dur) M.runs.splice(i, 1); } }
function clampArena(x, z, m) { return [clamp(x, -CFG.HX + m, CFG.HX - m), clamp(z, -CFG.HZ + m, CFG.HZ - m)]; }

/* ---------- the four elements: names, costs, cooldowns and effects ---------- */
/* SCYTHE: launch off the ground, arch back, then bend into a flying leg strike that throws a crescent of the element at the enemy */
function scythe(name, el) {
  return { name, cost: 28, cd: 7, anim: 'skystrike', dur: 0.8, fire: 0.34, slow: 1, launchAt: 0.15,
    launch(f, I) { const d = I.aimDir, hl = Math.hypot(d.x, d.z) || 1; f.vy = 13.5; f.grounded = false; f.coyote = 0; f.vx += d.x / hl * 10; f.vz += d.z / hl * 10; fxEl(el, f.x, f.y + 0.2, f.z, 8, 4, 1); FX.ring(f.x, f.y + 0.1, f.z, 0.3, 2.2, 0.3, '#ffffff'); Snd.play('jump'); G.fovK = 0.5; },
    go(f, I) { const h = f.swingPos(), d = I.aimDir; spawnProj({ owner: f, kind: 'crescent', el, x: h.x, y: h.y, z: h.z, dx: d.x, dy: d.y, dz: d.z, spd: 40, r: 1.0, dmg: 16, kb: 13, up: 5, heavy: true, splash: 1.6, life: 1.1 }); fxEl(el, h.x, h.y, h.z, 10, 5, 1.2); G.shake = Math.max(G.shake, 0.35); Snd.play(el === 'earth' ? 'rock' : el === 'fire' ? 'fire' : el === 'water' ? 'water' : 'wind'); } };
}

/* ---------- extra skills (key G): FIRE crescent kick, WIND sky flight, WATER / EARTH boxing ---------- */
const yawRot = (d, a) => { const c = Math.cos(a), s = Math.sin(a); return V3(d.x * c - d.z * s, d.y, d.x * s + d.z * c); };
/* one punch of the boxing flurry: melee when the foe is in reach, otherwise a small elemental shot from the fist */
function boxPunch(f, i, foe, el) {
  const I = f.I, side = ['L', 'R', 'L', 'L'][i], fin = i === 3, h = f.handPos(side), [fx, fz] = fwdOf(f.face), d = I.aimDir;
  f.vx += fx * (fin ? 7 : 4); f.vz += fz * (fin ? 7 : 4); fxEl(el, h.x + fx * 0.3, h.y, h.z + fz * 0.3, fin ? 8 : 4, 3, fin ? 1 : 0.7); FX.ring(h.x, h.y, h.z, 0.15, fin ? 1.5 : 0.9, 0.2, '#ffffff'); Snd.play(fin ? 'big' : 'swing');
  if (fin) G.shake = Math.max(G.shake, 0.35);
  const dmg = [4, 4, 5, 11][i], kb = [5, 5, 6, 15][i];
  if (foe && !foe.ko && !foe.rag.on) {
    const dx = foe.x - f.x, dz = foe.z - f.z, dist = Math.hypot(dx, dz);
    if (dist < 3.4 && (dx * fx + dz * fz) / (dist || 1) > 0.1 && Math.abs(foe.y - f.y) < 1.8) { foe.hurt(f, dmg, fx * kb, fz * kb, fin ? { up: 7, heavy: true } : { stun: 0.18, keep: true, gain: 4 }); return; }
  }
  spawnProj({ owner: f, kind: el === 'water' ? 'water' : 'rock', x: h.x, y: h.y, z: h.z, dx: d.x, dy: d.y, dz: d.z, spd: 50, g: el === 'water' ? 2 : 5, r: fin ? 0.65 : 0.38, dmg: dmg * 0.8, kb: kb * 0.8, up: fin ? 4 : 0, heavy: fin, splash: fin ? 1.6 : 0.8, life: 1.3 });
}
function boxing(name, el) {
  const times = [0.34, 0.54, 0.8, 1.2];                       // seconds into the 1.7 s move: scaled from the punch peaks of the Boxing clip
  return { name, cost: 26, cd: 8, anim: 'boxing', dur: 1.7, fire: 0.01, slow: 0.5, el,
    go(f) { f.act.hits = 0; Snd.play(el === 'water' ? 'water' : 'rock'); },
    tick(f, dt, a, foe) { f.face = dampAng(f.face, f.I.faceYaw, 10, dt); while (a.hits < times.length && a.t >= times[a.hits]) boxPunch(f, a.hits++, foe, el); } };
}
/* flight shots: LMB = quick air blade, RMB = big gale crescent. Online they are announced with a 'fs' message so the other machine spawns them too */
function flyShot(f, big, pos, d) {
  if (big) spawnProj({ owner: f, kind: 'crescent', el: 'wind', x: pos.x, y: pos.y, z: pos.z, dx: d.x, dy: d.y, dz: d.z, spd: 46, r: 0.95, dmg: 15, kb: 12, up: 4, heavy: true, splash: 1.5, life: 1.2 });
  else spawnProj({ owner: f, kind: 'blade', x: pos.x, y: pos.y, z: pos.z, dx: d.x, dy: d.y, dz: d.z, spd: 60, r: 0.45, dmg: 7, kb: 6, up: 1, splash: 0, life: 1.0 });
  Snd.play('wind');
}
const CAST = {
  earth: {
    names: ['STONE FIST', 'BOULDER KICK', 'SPIRE WALL', 'STONE ARMOR', 'ROCK RISE', 'QUAKE WAVE', 'STONE SCYTHE'],
    r: scythe('STONE SCYTHE', 'earth'),
    g: boxing('STONE BARRAGE', 'earth'),
    rmb: { name: 'BOULDER RISE', cost: 12, cd: 0.3, anim: 'lift', dur: 0.7, fire: 0.4, slow: 0.3, go(f) { f.raiseBoulder(); } }, // press once: pull a boulder out of the ground
    rmb2: { name: 'BOULDER KICK', cost: 0, cd: 1.1, anim: 'kick2', dur: 0.55, fire: 0.26, slow: 0.35, go(f, I) { f.launchBoulder(I); } }, // press again: kick it at your aim
    q: { name: 'SPIRE WALL', cost: 25, cd: 9, anim: 'slam', dur: 0.62, fire: 0.28, slow: 0.25,
      go(f) { for (let i = -2; i <= 2; i++) { const a = f.face + i * 0.42; addSpire(f, f.x + Math.sin(a) * 3.6, f.z + Math.cos(a) * 3.6, 3.4 - Math.abs(i) * 0.3 + (i === 0 ? 0.5 : 0), 1.0, 45, 9); } FX.ring(f.x, 0.1, f.z, 0.5, 4, 0.4, '#c4b49a'); FX.crack(f.x + Math.sin(f.face) * 3.2, f.z + Math.cos(f.face) * 3.2, 3.6); G.shake = Math.max(G.shake, 0.4); Snd.play('rock'); } },
    e: { name: 'STONE ARMOR', cost: 25, cd: 14, anim: 'armor', dur: 0.55, fire: 0.22, slow: 0.4, go(f) { f.armorT = 7; f.makeArmor(); fxEl('earth', f.x, f.y + 1.0, f.z, 14, 5, 1.2); FX.ring(f.x, f.y + 0.1, f.z, 0.4, 2.6, 0.4, '#c4b49a'); G.shake = Math.max(G.shake, 0.3); Snd.play('rock'); } },
    c: { name: 'ROCK RISE', cost: 20, cd: 9, anim: 'lift', dur: 0.7, fire: 0.4, slow: 0.2, go(f) { addSlab(f, f.x, f.z, 3.2, 3.2, 2.4, 70, 6, 'rock'); fxEl('earth', f.x, f.y + 0.2, f.z, 30, 7, 1.5); FX.ring(f.x, f.y + 0.1, f.z, 0.5, 3.4, 0.45, '#c4b49a'); FX.crack(f.x, f.z, 3.2); G.shake = Math.max(G.shake, 0.4); Snd.play('rock'); } },
    f: { name: 'QUAKE WAVE', cost: 40, cd: 11, anim: 'slam', dur: 0.7, fire: 0.3, slow: 0.2,
      go(f) {
        const [dx, dz] = fwdOf(f.face), ox = f.x + dx * 1.6, oz = f.z + dz * 1.6; let hit = false, next = 0; const foe = foeOf(f); Snd.play('big'); G.shake = Math.max(G.shake, 0.5);
        M.runs.push({ t: 0, dur: 0.65, fn: (u) => {
          const d = u * 17, px = ox + dx * d, pz = oz + dz * d;
          if (d >= next) { addSpire(f, px, pz, 1.0, 0.45, 1, 2.2, { noColl: true, speed: 12 }); if ((Math.round(next) & 1) === 0) for (const sd of [-0.95, 0.95]) addSpire(f, px - dz * sd, pz + dx * sd, 0.65, 0.34, 1, 2.0, { noColl: true, speed: 12 }); FX.crack(px, pz, 1.4, 3); next += 1.0; }
          FX.emit(px, 0.3, pz, 2, { kind: 'dust', spd: 2, dy: 2, size: 1.3 }); FX.chunks(px, 0.2, pz, 4, 4); for (const sd of [-0.8, 0.8]) FX.chunks(px - dz * sd, 0.15, pz + dx * sd, 2, 3, '#a39373'); // rock carpet: chunks on both sides of the wave
          if (!hit && foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - px, foe.z - pz) < 1.9 && foe.y < 2.2) { hit = true; foe.hurt(f, 18, dx * 7, dz * 7, { up: 10, heavy: true }); }
        } });
      } },
  },
  fire: {
    names: ['FIRE FIST', 'FIREBALL', 'FLAME STREAM', 'LIGHTNING', 'FIRE JET', 'FIRE PILLAR', 'FLAME SCYTHE'],
    r: scythe('FLAME SCYTHE', 'fire'),
    g: { name: 'CRESCENT KICK', cost: 30, cd: 8, anim: 'crescent', dur: 2.0, fire: 0.95, slow: 0, air: true, hover: true,
      pretick(f, dt, a) { a.rg = (a.rg || 0) - dt; if (a.rg <= 0 && a.t > 0.3) { a.rg = 0.2; a.rn = (a.rn || 0) + 1; swipeArc(f, 'fire', { y: 0.95, tilt: 0.45 * (a.rn % 2 ? 1 : -1), dir: a.rn % 2 ? 1 : -1, big: true }); FX.emit(f.x, f.y + 0.9, f.z, 1, { kind: 'fire', spd: 2.5, spread: 0.5, size: 0.7, life: 0.4 }); } },
      go(f, I) {
        const d = I.aimDir, h = f.swingPos(); Snd.play('fire'); G.shake = Math.max(G.shake, 0.45); G.hitstop = Math.max(G.hitstop, 0.04);
        spawnProj({ owner: f, kind: 'crescent', el: 'fire', x: h.x, y: h.y, z: h.z, dx: d.x, dy: d.y, dz: d.z, spd: 44, r: 1.3, dmg: 20, kb: 14, up: 6, heavy: true, splash: 2.1, life: 1.2 });
        for (const s of [-0.24, 0.24]) { const e = yawRot(d, s); spawnProj({ owner: f, kind: 'crescent', el: 'fire', x: h.x, y: h.y, z: h.z, dx: e.x, dy: e.y, dz: e.z, spd: 40, r: 0.8, dmg: 9, kb: 8, up: 3, splash: 1.4, life: 1.0 }); }
        fxEl('fire', h.x, h.y, h.z, 22, 7, 1.6); FX.emit(h.x, h.y, h.z, 2, { kind: 'glow', size: 3 }); FX.ring(h.x, h.y, h.z, 0.3, 3, 0.35, '#ffb02e'); FX.light(h.x, h.y, h.z, '#ff9a2a', 6, 0.3);
      },
      tick(f, dt, a) { f.face = dampAng(f.face, f.I.faceYaw, 12, dt); for (const s of ['ftL', 'ftR']) { const h = f.av.wp(s); FX.emit(h.x, h.y, h.z, 1, { kind: 'fire', spd: 0.5, dy: 1.2, size: 0.9, life: 0.6 }); } } },
    rmb: { name: 'FIREBALL', cost: 14, cd: 1.2, anim: 'sweep', dur: 0.38, fire: 0.16, slow: 0.4,
      go(f, I) { const h = f.swingPos(), d = I.aimDir; const big = f.act && f.act.i === 2; spawnProj({ owner: f, kind: 'fire', x: h.x, y: h.y, z: h.z, dx: d.x, dy: d.y, dz: d.z, spd: big ? 36 : 40, r: big ? 0.8 : 0.55, dmg: big ? 19 : 13, kb: big ? 14 : 10, up: 2, splash: big ? 3.2 : 2.4, life: 2.2 }); Snd.play('fire'); } },
    q: { name: 'FLAME STREAM', cost: 30, cd: 8, anim: 'stream', dur: 1.3, fire: 0.22, slow: 0.55, channel: true,
      go() { Snd.play('fire'); },
      tick(f, dt, a, foe) {
        const I = f.I, d = I.aimDir, h = f.handPos('R'), hL = f.handPos('L'); a.acc = (a.acc || 0) + dt;
        FX.emit(h.x, h.y, h.z, 3, { kind: 'fire', spd: 1.4, dx: d.x * 15, dy: d.y * 15, dz: d.z * 15, size: 1.5, jit: 0.3, life: 0.95 }); FX.emit(hL.x, hL.y, hL.z, 3, { kind: 'fire', spd: 1.4, dx: d.x * 15, dy: d.y * 15, dz: d.z * 15, size: 1.5, jit: 0.3, life: 0.95 }); FX.emit(h.x, h.y, h.z, 1, { kind: 'ember', spd: 2, dx: d.x * 12, dy: d.y * 12, dz: d.z * 12 });
        if (a.acc >= 0.07) {
          a.acc = 0; const hl = Math.hypot(d.x, d.z) || 1, ux = d.x / hl, uz = d.z / hl, rx = foe.x - f.x, rz = foe.z - f.z, along = rx * ux + rz * uz, perp = Math.abs(rx * uz - rz * ux);
          if (!foe.ko && !foe.rag.on && along > 0.5 && along < 11 && perp < 1.0 + 0.1 * along) foe.hurt(f, 2.4, ux * 2.5, uz * 2.5, { stun: 0, keep: true, gain: 0.5 });
        }
      } },
    e: { name: 'LIGHTNING', cost: 30, cd: 8, anim: 'spell', dur: 1.0, fire: 0.74, slow: 0.25, charge: true,
      pretick(f, dt, a) { if (a.t < 0.74) { a.sp = (a.sp || 0) + dt; const k = Math.min(1, a.t / 0.5); if (a.sp > 0.045) { a.sp = 0; const an = a.t * 14, y0 = f.y + 0.2 + ((a.t * 2.6) % 1.5), r = 0.7; FX.bolt(f.x + Math.cos(an) * r, y0, f.z + Math.sin(an) * r, f.x + Math.cos(an + 1.6) * r, y0 + 0.5, f.z + Math.sin(an + 1.6) * r, 0.08, '#9fd0ff', 0.07); } if (!a.ring) { a.ring = 1; FX.ring(f.x, f.y + 0.1, f.z, 0.4, 2.4, 0.5, '#9fd0ff'); } } },
      go(f, I) {
        const h = f.handPos('R'), d = I.aimDir; let R = 30, hit = null; const foe = foeOf(f);
        if (foe && !foe.ko) { const cx = foe.x - h.x, cy = foe.y + 1.1 - h.y, cz = foe.z - h.z, al = cx * d.x + cy * d.y + cz * d.z, px = cx - d.x * al, py = cy - d.y * al, pz = cz - d.z * al; if (al > 0.5 && al < 32 && Math.hypot(px, py, pz) < 1.8) { hit = foe; R = al; } }
        const ex = h.x + d.x * R, ey = Math.max(0.1, h.y + d.y * R), ez = h.z + d.z * R;
        for (let k = 0; k < 3; k++) FX.bolt(h.x, h.y, h.z, ex, ey, ez, 0.2 + k * 0.05, k === 0 ? '#9fd0ff' : '#6aa8ff', k === 0 ? 0.16 : 0.1);
        for (let k = 0; k < 4; k++) { const t = rnd(0.3, 0.9), bx = h.x + d.x * R * t, by = h.y + d.y * R * t, bz = h.z + d.z * R * t; FX.bolt(bx, by, bz, bx + rnd(-3, 3), Math.max(0.1, by + rnd(-2.5, 1.5)), bz + rnd(-3, 3), 0.15, '#7ab8ff', 0.06); }
        FX.emit(ex, ey, ez, 12, { kind: 'spark', spd: 9, dy: 3, size: 1.2 }); FX.emit(ex, ey, ez, 2, { kind: 'glow', size: 2.5, col: '#9fd0ff', col2: '#ffffff' }); FX.light(ex, ey, ez, '#8ac0ff', 8, 0.35); FX.light(h.x, h.y, h.z, '#8ac0ff', 5, 0.25); FX.ring(ex, Math.max(0.1, ey), ez, 0.3, 2.4, 0.3, '#9fd0ff');
        G.shake = Math.max(G.shake, 0.5); G.hitstop = Math.max(G.hitstop, 0.05); Snd.play('big');
        if (hit) hit.hurt(f, 17, d.x * 6, d.z * 6, { stun: 0.7, up: 3 });
      } },
    c: { name: 'FIRE JET', cost: 25, cd: 6, anim: 'jet', dur: 0.1, fire: 0, slow: 0,
      go(f, I) { const d = norm3(V3(I.aimDir.x, clamp(I.aimDir.y, -0.35, 0.6), I.aimDir.z)); f.act = { type: 'jet', t: 0, dur: 0.5, dir: d, hit: false }; FX.ring(f.x, f.y + 0.1, f.z, 0.4, 3, 0.4, '#ffb02e'); for (let k = 0; k < 4; k++) FX.emit(f.x, f.y + k * 0.45, f.z, 1, { kind: 'fire', spd: 1.2, dy: 1, size: 1.1, life: 0.55 }); if (d.y > 0.1) f.grounded = false; f.iT = Math.max(f.iT, 0.12); Snd.play('fire'); G.fovK = 0.6; } },
    f: { name: 'FIRE PILLAR', cost: 40, cd: 11, anim: 'spell', dur: 0.85, fire: 0.63, slow: 0.2,
      go(f, I) {
        let tx = I.aimPt.x, tz = I.aimPt.z; const l = Math.hypot(tx - f.x, tz - f.z); if (l > 28) { tx = f.x + (tx - f.x) / l * 28; tz = f.z + (tz - f.z) / l * 28; }
        [tx, tz] = clampArena(tx, tz, 2); const foe = foeOf(f); let done = false;
        M.runs.push({ t: 0, dur: 0.6, fn: (u, dt) => {
          const a = Math.random() * TAU; FX.emit(tx + Math.cos(a) * 2.2, 0.15, tz + Math.sin(a) * 2.2, 1, { kind: 'fire', spd: 0.5, dy: 2, size: 0.7 });
          if (!done && (u >= 0.999 || (u + dt / 0.6) >= 1)) {
            done = true; const col = makeVortex(1.5, 8, 5, 0.4, '#ff8a1f'); col.position.set(tx, 0, tz); addTemp(col); M.runs.push({ t: 0, dur: 1.2, fn: (u2) => { const k2 = Math.min(1, u2 * 6); col.scale.set(1 - 0.35 * u2, k2, 1 - 0.35 * u2); spinVortex(col, 1 / 60, 6); fadeGroup(col, u2 > 0.6 ? (1 - u2) / 0.4 : 1); FX.emit(tx, 0.5 + Math.random() * 6, tz, 2, { kind: 'fire', spd: 1.2, spread: 0.5, dy: 3, size: 1.2, jit: 1.2 }); if (u2 >= 1) dropTemp(col); } }); for (let k = 0; k < 9; k++) FX.emit(tx, 0.4 + k * 0.75, tz, 7, { kind: 'fire', spd: 2.5, spread: 0.7, dy: 7, size: 2.1, jit: 1.5, life: 1.3 });
            FX.emit(tx, 1.2, tz, 3, { kind: 'glow', size: 3.2 }); FX.ring(tx, 0.1, tz, 0.5, 4.5, 0.5, '#ffb02e'); G.shake = Math.max(G.shake, 0.6); Snd.play('big');
            if (foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - tx, foe.z - tz) < 2.5 && foe.y < 3) foe.hurt(f, 24, (foe.x - tx) * 3, (foe.z - tz) * 3, { up: 12, heavy: true });
          }
        } });
        FX.ring(tx, 0.08, tz, 2.6, 2.5, 0.6, '#ff8a1f');
      } },
  },
  water: {
    names: ['WATER FIST', 'WATER WHIP', 'ICE WALL', 'ICE SPIKES', 'WAVE RIDE', 'TSUNAMI', 'TIDE SCYTHE'],
    r: scythe('TIDE SCYTHE', 'water'),
    g: boxing('TIDAL FLURRY', 'water'),
    rmb: { name: 'WATER WHIP', cost: 12, cd: 1.1, anim: 'sweep', dur: 0.36, fire: 0.15, slow: 0.4,
      go(f, I) { const h = f.swingPos(), d = I.aimDir; spawnProj({ owner: f, kind: 'water', x: h.x, y: h.y, z: h.z, dx: d.x, dy: d.y, dz: d.z, spd: 46, g: 2, r: 0.5, dmg: 12, kb: 11, up: 2, splash: 1.7, life: 1.6 }); Snd.play('water'); } },
    q: { name: 'ICE WALL', cost: 25, cd: 9, anim: 'slam', dur: 0.55, fire: 0.24, slow: 0.25,
      go(f) { const [fx, fz] = fwdOf(f.face), ax = Math.abs(fx) > Math.abs(fz); addSlab(f, f.x + fx * 3.4, f.z + fz * 3.4, ax ? 0.9 : 6, ax ? 6 : 0.9, 3.2, 55, 7, 'ice'); G.shake = Math.max(G.shake, 0.25); } },
    e: { name: 'ICE SPIKES', cost: 28, cd: 9, anim: 'slam', dur: 0.6, fire: 0.26, slow: 0.25,
      go(f) {
        const [dx, dz] = fwdOf(f.face), ox = f.x + dx * 1.6, oz = f.z + dz * 1.6, foe = foeOf(f); let hit = false, next = 0; Snd.play('water'); G.shake = Math.max(G.shake, 0.35);
        M.runs.push({ t: 0, dur: 0.6, fn: (u) => {
          const d = u * 15, px = ox + dx * d, pz = oz + dz * d;
          if (d >= next) { for (const s of [-1, 0, 1]) { const q = s * 0.8 + (Math.random() - 0.5) * 0.3; addIceSpike(f, px + dz * q, pz - dx * q, 1.2 + Math.random() * 1.1 + (s === 0 ? 0.5 : 0), 0.38 + Math.random() * 0.12, 2.6); } next += 0.9; }
          if (!hit && foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - px, foe.z - pz) < 1.9 && foe.y < 1.8) { hit = true; foe.hurt(f, 12, dx * 3, dz * 3, { stun: 0, keep: true, gain: 3 }); foe.freeze(2.2); }
        } });
      } },
    c: { name: 'WAVE RIDE', cost: 22, cd: 7, anim: 'surf', dur: 0.1, fire: 0, slow: 0,
      go(f, I) { const [dx, dz] = fwdOf(I.faceYaw); f.act = { type: 'ride', t: 0, dur: 0.8, dx, dz, hit: false }; f.iT = Math.max(f.iT, 0.12); addStrip(f, f.x, f.z, f.x + dx * 17, f.z + dz * 17, 2.3, 6.5); Snd.play('water'); G.fovK = 0.6; } },
    f: { name: 'TSUNAMI', cost: 40, cd: 11, anim: 'slam', dur: 0.7, fire: 0.3, slow: 0.2,
      go(f) {
        const [dx, dz] = fwdOf(f.face), ox = f.x + dx * 1.8, oz = f.z + dz * 1.8, foe = foeOf(f); let hit = false;
        const g = makeWave(6.4); g.position.set(ox, 0, oz); g.rotation.y = Math.atan2(dx, dz); addTemp(g);
        Snd.play('water'); G.shake = Math.max(G.shake, 0.5);
        M.runs.push({ t: 0, dur: 0.85, fn: (u) => {
          const d = u * 22, px = ox + dx * d, pz = oz + dz * d; g.position.set(px, 0, pz);
          FX.emit(px + dx * 0.9, 2.6, pz + dz * 0.9, 5, { kind: 'water', spd: 2.5, dy: 2, size: 1.2, jit: 5 }); g.position.y = Math.sin(u * 40) * 0.05; fadeGroup(g, u > 0.8 ? (1 - u) * 5 : 1); FX.emit(px, 0.6, pz, 2, { kind: 'drop', spd: 4, dy: 4, jit: 5 });
          if (!hit && foe && !foe.ko && !foe.rag.on) { const rx = foe.x - px, rz = foe.z - pz, along = rx * dx + rz * dz, lat = Math.abs(rx * dz - rz * dx); if (Math.abs(along) < 1.9 && lat < 3.4 && foe.y < 2.2) { hit = true; foe.hurt(f, 20, dx * 18, dz * 18, { up: 7, heavy: true }); } }
          if (u >= 1) dropTemp(g);
        } });
      } },
  },
  wind: {
    names: ['AIR FIST', 'AIR BLADE', 'CYCLONE', 'GALE BLAST', 'GUST LEAP', 'TORNADO', 'GALE SCYTHE'],
    r: scythe('GALE SCYTHE', 'wind'),
    g: { name: 'SKY FLIGHT', cost: 35, cd: 14, anim: 'fly', dur: 6, fire: 0.05, slow: 1, flight: true,
      go(f) {
        const A = f.act, grp = new THREE.Group(), mk = (r, h, l) => { const v = makeVortex(r, h, l, 0.34); grp.add(v); return v; };
        const v = { g: grp, owner: f, life: A.dur + 0.3, follow: false, cast: true, fly: true, foot: mk(0.9, 1.7, 5), hL: mk(0.32, 0.8, 3), hR: mk(0.32, 0.8, 3) };
        v.foot.scale.y = -1; v.hL.scale.y = -1; v.hR.scale.y = -1; // narrow tip at the feet / hands, widening away from them
        addTemp(grp); M.vorts.push(v); A.vort = v; f.vy = Math.max(f.vy, 7); f.grounded = false; f.coyote = 0; f.glideT = 0;
        FX.ring(f.x, f.y + 0.1, f.z, 0.3, 3, 0.4, '#ffffff'); fxEl('wind', f.x, f.y + 0.3, f.z, 14, 6, 1.4); Snd.play('wind'); G.fovK = 0.6;
      },
      tick(f, dt, a) {
        const I = f.I; a.shot = (a.shot || 0) - dt; a.big = (a.big || 0) - dt; a.acc = (a.acc || 0) + dt; f.face = dampAng(f.face, I.faceYaw == null ? f.face : I.faceYaw, 10, dt);
        if (a.acc > 0.05) { a.acc = 0; FX.emit(f.x, f.y + 0.2, f.z, 2, { kind: 'wind', spd: 1.5, dy: -2, size: 1.1, life: 0.5, jit: 0.5 }); }
        if (f.remote) return;
        if (I.lmb && a.shot <= 0 && f.flow >= 3) { a.shot = 0.22; f.flow -= 3; f.flowIdle = 0.8; const h = f.handPos('R'), d = I.aimDir; flyShot(f, false, h, d); if (f === M.p && Net.on) Net.send({ t: 'fs', b: 0, p: [h.x, h.y, h.z], ad: [d.x, d.y, d.z] }); }
        if (I.rmb && a.big <= 0 && f.flow >= 10) { a.big = 0.8; f.flow -= 10; f.flowIdle = 0.8; const h = f.handPos('L'), d = I.aimDir; flyShot(f, true, h, d); if (f === M.p && Net.on) Net.send({ t: 'fs', b: 1, p: [h.x, h.y, h.z], ad: [d.x, d.y, d.z] }); }
        if ((I.g && a.t > 0.6) || f.flow < 1) { f.glideT = 1.4; f.act = null; return; }
        if (a.t >= a.dur - dt * 1.5) f.glideT = 1.4;
      } },
    rmb: { name: 'AIR BLADE', cost: 10, cd: 0.9, anim: 'sweep', dur: 0.34, fire: 0.14, slow: 0.45,
      go(f, I) { const h = f.swingPos(), d = I.aimDir; spawnProj({ owner: f, kind: 'blade', x: h.x, y: h.y, z: h.z, dx: d.x, dy: d.y, dz: d.z, spd: 52, r: 0.7, dmg: 11, kb: 8, up: 1.5, splash: 0, life: 1.2 }); Snd.play('wind'); } },
    q: { name: 'CYCLONE', cost: 30, cd: 9, anim: 'spin', dur: 2.0, fire: 0.1, slow: 0.5, spin: true,
      go(f) { const g = makeVortex(2.0, 3.6, 4, 0.3); g.position.set(f.x, f.y, f.z); addTemp(g); const v = { g, owner: f, life: 2.3, follow: true, cast: true }; M.vorts.push(v); f.act.vort = v; Snd.play('wind'); FX.ring(f.x, 0.1, f.z, 0.5, 4, 0.4, '#ffffff'); },
      tick(f, dt, a, foe) {
        f.face += dt * 14; a.acc = (a.acc || 0) + dt;
        for (const p of M.projs) if (p.owner !== f && Math.hypot(p.x - f.x, p.z - f.z) < 3.4 && Math.abs(p.y - (f.y + 1)) < 2.6) { p.vx = -p.vx * 1.1; p.vz = -p.vz * 1.1; p.vy = -p.vy; p.owner = f; p.age = 0; p.hitFoe = false; FX.ring(p.x, p.y, p.z, 0.2, 1.4, 0.25, '#ffffff'); }
        const d = Math.hypot(foe.x - f.x, foe.z - f.z) || 1;
        if (a.acc >= 0.18) { a.acc = 0; if (!foe.ko && !foe.rag.on && d < 3.6 && Math.abs(foe.y - f.y) < 2.6) foe.hurt(f, 3.5, (foe.x - f.x) / d * 8, (foe.z - f.z) / d * 8, { stun: 0, keep: true, gain: 0.5 }); }
      } },
    e: { name: 'GALE BLAST', cost: 22, cd: 7, anim: 'push', dur: 0.55, fire: 0.24, slow: 0.35,
      go(f, I) {
        const [fx, fz] = fwdOf(f.face), foe = foeOf(f); Snd.play('wind'); G.shake = Math.max(G.shake, 0.4); G.fovK = 0.5;
        for (let k = 0; k < 4; k++) FX.ring(f.x + fx * (1 + k * 1.4), f.y + 1.1, f.z + fz * (1 + k * 1.4), 0.5, 2.2 + k * 0.7, 0.35 + k * 0.05, '#ffffff');
        for (let k = 0; k < 26; k++) { const a = (Math.random() - 0.5) * 0.7, c = Math.cos(a), s = Math.sin(a), vx = fx * c - fz * s, vz = fx * s + fz * c; FX.emit(f.x + fx, f.y + 0.4 + Math.random() * 1.5, f.z + fz, 1, { kind: Math.random() < 0.6 ? 'wind' : 'dust', spd: 1, dx: vx * rnd(14, 26), dz: vz * rnd(14, 26), dy: rnd(0, 2), size: 1.2, life: 0.8 }); }
        for (const p of M.projs) { const rx = p.x - f.x, rz = p.z - f.z, d = Math.hypot(rx, rz); if (p.owner !== f && d < 11 && (rx * fx + rz * fz) / (d || 1) > 0.5) { const l = Math.hypot(p.vx, p.vz) || 1, s = Math.hypot(p.vx, p.vy, p.vz); p.vx = fx * s; p.vz = fz * s; p.vy = 0; p.owner = f; p.age = 0; p.hitFoe = false; } }
        if (foe && !foe.ko && !foe.rag.on) { const rx = foe.x - f.x, rz = foe.z - f.z, d = Math.hypot(rx, rz) || 1; if (d < 10 && (rx * fx + rz * fz) / d > 0.62 && Math.abs(foe.y - f.y) < 2.6) foe.hurt(f, 12, fx * 19, fz * 19, { up: 5, stun: 0.5, heavy: true }); }
      } },
    c: { name: 'GUST LEAP', cost: 18, cd: 5, anim: 'raise', dur: 0.16, fire: 0.02, slow: 1,
      go(f, I) { const [fx, fz] = fwdOf(I.faceYaw); f.vy = 15.5; f.grounded = false; f.coyote = 0; f.vx += fx * 9; f.vz += fz * 9; f.glideT = 1.9; fxEl('wind', f.x, f.y + 0.2, f.z, 10, 5, 1.3); FX.ring(f.x, f.y + 0.1, f.z, 0.3, 2.4, 0.3, '#ffffff'); Snd.play('wind'); G.fovK = 0.5; } },
    f: { name: 'TORNADO', cost: 40, cd: 11, anim: 'slam', dur: 0.7, fire: 0.26, slow: 0.2,
      go(f, I) {
        let tx = I.aimPt.x, tz = I.aimPt.z; const l = Math.hypot(tx - f.x, tz - f.z); if (l > 26) { tx = f.x + (tx - f.x) / l * 26; tz = f.z + (tz - f.z) / l * 26; }
        [tx, tz] = clampArena(tx, tz, 3); const foe = foeOf(f); const g = makeVortex(2.4, 7, 6, 0.3); g.position.set(tx, 0, tz); g.scale.set(0.1, 0.1, 0.1); addTemp(g); let done = false, acc = 0; Snd.play('wind');
        M.runs.push({ t: 0, dur: 2.0, fn: (u, dt) => {
          const k = Math.min(1, u * 7); g.scale.set(k, k, k); spinVortex(g, dt, 9); acc += dt;
          for (let q = 0; q < 2; q++) { const a = Math.random() * TAU, r = 1 + Math.random() * 2; FX.emit(tx + Math.cos(a) * r, 0.3 + Math.random() * 5, tz + Math.sin(a) * r, 1, { kind: Math.random() < 0.5 ? 'dust' : 'wind', spd: 0.5, dx: -Math.sin(a) * 7, dz: Math.cos(a) * 7, dy: 1.5, size: 1.1, life: 0.7 }); }
          if (foe && !foe.ko && !foe.rag.on) {
            const rx = tx - foe.x, rz = tz - foe.z, d = Math.hypot(rx, rz) || 1;
            if (d < 7.5 && foe.y < 4 && u < 0.92) { foe.x += rx / d * 9 * dt; foe.z += rz / d * 9 * dt; }
            if (acc >= 0.25) { acc = 0; if (d < 2.8 && u < 0.92) foe.hurt(f, 3, 0, 0, { stun: 0, keep: true, gain: 0.5 }); }
            if (!done && u >= 0.93) { done = true; if (d < 3.6) foe.hurt(f, 22, -rz / d * 8, rx / d * 8, { up: 14, heavy: true }); }
          }
          if (u >= 1) dropTemp(g);
        } });
      } },
  },
};

/* ARCHED SWIPE: a glowing arc of the element sweeps round the leg strike (the reference shows this on every leg swipe / crescent kick) */
function swipeArc(f, el, o) {
  o = o || {}; const col = { fire: '#ff9a2a', water: '#6cc4ff', earth: '#d8c690', wind: '#ffffff' }[el] || '#ffffff', arc = Math.PI * 1.15, ac = arc / 2;
  const outer = new THREE.Group(), inner = new THREE.Group(), mats = [], mk = (r, tube, c, op) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 36, arc), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.userData.op = op; mats.push(m.material); inner.add(m); };
  mk(1.7, 0.1, col, 0.95); mk(1.7, 0.032, '#ffffff', 0.9); mk(1.45, 0.05, col, 0.5); mk(1.95, 0.035, col, 0.4);
  inner.rotation.x = -Math.PI / 2 + (o.tilt || 0); outer.add(inner); outer.position.set(f.x, f.y + (o.y == null ? 0.6 : o.y), f.z); W.scene.add(outer);
  const base = f.face - Math.atan2(Math.cos(ac), -Math.sin(ac)), dir = o.dir || 1, sc = o.big ? 1.25 : 1;
  M.runs.push({ t: 0, dur: 0.3, fn: (u) => {
    outer.rotation.y = base + dir * (u - 0.5) * 2.4; outer.position.set(f.x, f.y + (o.y == null ? 0.6 : o.y), f.z); const k = (0.8 + 0.5 * u) * sc; outer.scale.set(k, k, k);
    for (const m of mats) m.opacity = (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85) * 0.95;
    if (u >= 1) { W.scene.remove(outer); for (const c of inner.children) { c.geometry.dispose(); c.material.dispose(); } }
  } });
}
/* ---------- the fighter ---------- */
class Fighter {
  constructor(isP, el, look, remote) { this.isP = isP; this.remote = !!remote; this.name = ''; this.maxHp = CFG.maxHp; this.dashMax = CFG.dashMax; this.flowMul = 1; this.dmgMul = 1; this.stance = 0; this.sweepI = 0; this.el = el; this.av = makeAvatar(look); W.scene.add(this.av.root); this.I = null; this.ai = null; this.reset(0, 0, 0); }
  reset(x, z, yaw) {
    Object.assign(this, { x, y: 0, z, vx: 0, vy: 0, vz: 0, face: yaw, hp: this.maxHp, flow: CFG.flowMax, flowIdle: 0, grounded: true, airJ: CFG.airJumps, coyote: 0, act: null, stunT: 0, iT: 0, dashCh: this.dashMax, dashRc: 0,
      cds: { rmb: 0, q: 0, e: 0, c: 0, f: 0, r: 0, g: 0 }, frozenT: 0, armorT: 0, flip: null, lean: 0, bank: 0, pvx: 0, pvz: 0, pface: yaw, combatT: 0, landT: 0, comboI: 0, comboT: 0, cling: null, clingCd: 0, mantle: null, ko: false, spd: 0, ai: null, glideT: 0, onStrip: null });
    this.rag = { on: false, t: 0, dur: 1, spin: 0, w: 6, up: false, ut: 0 }; this.av.snap = true; this.av.flash = 0; this.dropIce(false); this.dropArmor(false); this.dropBoulder();
  }
  handPos(side) { return this.av.wp('h' + side); }
  swingPos() { const a = this.act; if (a && a.def && (a.def.anim === 'skystrike' || a.def.anim === 'crescent')) return this.av.wp('ftR'); const i = a && a.i; return i === 0 ? this.av.wp('ftL') : i === 1 ? this.av.wp('ftR') : this.av.wp('hR'); }

  hurt(src, dmg, kx, kz, o) {
    o = o || {};
    if (this.remote) { if (M.st !== 'fight' || this.ko) return false; this.av.flash = 0.18; if (src && src.isP) M.hitMark = 0.15; if (!(o.stun === 0 || o.keep)) { fxEl(src ? src.el : 'earth', this.x, this.y + 1.1, this.z, o.heavy ? 18 : 9, o.heavy ? 8 : 5, o.heavy ? 1.4 : 1); FX.ring(this.x, this.y + 1.1, this.z, 0.2, o.heavy ? 2.2 : 1.2, 0.25, '#ffffff'); Snd.play(o.heavy ? 'big' : 'hit'); G.shake = Math.max(G.shake, o.heavy ? 0.6 : 0.25); G.hitstop = Math.max(G.hitstop, o.heavy ? 0.07 : 0.035); } return true; }
    if (this.ko || this.iT > 0 || this.rag.on || M.st !== 'fight') return false;
    if (src && src.dmgMul) dmg *= src.dmgMul;
    if (this.frozenT > 0) { dmg *= 1.5; this.dropIce(true); this.frozenT = 0; this.stunT = 0; o = Object.assign({}, o, { heavy: true, up: Math.max(o.up || 0, 5) }); }
    else if (this.armorT > 0) { dmg *= 0.45; o = Object.assign({}, o, { stun: 0, keep: true, heavy: false, up: 0 }); FX.chunks(this.x, this.y + 1.1, this.z, 3, 4, '#8a8479'); }
    this.combatT = 3;
    this.hp = Math.max(0, this.hp - dmg); this.av.flash = 0.18; if (src) src.flow = Math.min(CFG.flowMax, src.flow + (o.gain == null ? 3 : o.gain));
    if (src && src.isP) M.hitMark = 0.15;
    const soft = o.stun === 0 || o.keep; this.vx = soft ? this.vx * 0.5 + kx * 0.3 : kx; this.vz = soft ? this.vz * 0.5 + kz * 0.3 : kz;
    if (o.up) { this.vy = o.up; this.grounded = false; }
    if (!soft) { fxEl(src ? src.el : 'earth', this.x, this.y + 1.1, this.z, o.heavy ? 18 : 9, o.heavy ? 8 : 5, o.heavy ? 1.4 : 1); FX.ring(this.x, this.y + 1.1, this.z, 0.2, o.heavy ? 2.2 : 1.2, 0.25, '#ffffff'); Snd.play(o.heavy ? 'big' : 'hit'); G.shake = Math.max(G.shake, o.heavy ? 0.6 : 0.25); G.hitstop = Math.max(G.hitstop, o.heavy ? 0.07 : 0.035); }
    if (this.hp <= 0) { this.ko = true; this.act = null; this.cling = null; this.mantle = null; this.glideT = 0; this.startRag(1e9); Snd.play('ko'); G.hitstop = 0.18; G.shake = 0.8; return true; }
    if (!soft) { this.act = null; this.cling = null; this.mantle = null; this.glideT = 0; if (o.heavy) this.startRag(0.9); else this.stunT = o.stun == null ? 0.28 : o.stun; }
    return true;
  }
  freeze(t) {
    if (this.remote || this.ko || this.rag.on || this.armorT > 0) return; this.frozenT = t; this.act = null; this.cling = null; this.mantle = null; this.glideT = 0; this.vx = this.vz = 0; this.showIce(); Snd.play('hit');
  }
  showIce() {
    this.dropIce(false);
    const g = new THREE.Group(), im = ICEMAT(), body = solid(GB, im, 1.25, 2.05, 1.25, 0.04); body.position.y = 1.0; g.add(body); for (const s of [-1, 1]) { const c = solid(GCONE, im, 0.3, 0.8, 0.3, 0.03); c.position.set(s * 0.55, 2.0, 0.1); c.rotation.z = -s * 0.3; g.add(c); }
    g.position.set(this.x, this.y, this.z); W.scene.add(g); this.iceG = g; fxEl('ice', this.x, this.y + 1, this.z, 14, 5, 1.1);
  }
  dropIce(burst) { if (!this.iceG) return; W.scene.remove(this.iceG); this.iceG = null; if (burst) { fxEl('ice', this.x, this.y + 1.0, this.z, 22, 7, 1.3); FX.light(this.x, this.y + 1, this.z, '#bfe9ff', 3, 0.25); Snd.play('big'); } }
  makeArmor() {
    this.dropArmor(false); const g = new THREE.Group(); this.armorPl = [];
    for (let k = 0; k < 8; k++) { const m = solid(GD, toonMat('#8a8479'), 0.2 + Math.random() * 0.07, 0.17, 0.12, 0.03); g.add(m); this.armorPl.push({ m, a: k / 8 * TAU, y: 0.35 + (k % 4) * 0.4, r: 0.55 + (k % 2) * 0.1 }); }
    W.scene.add(g); this.armorG = g;
  }
  dropArmor(burst) { if (!this.armorG) return; W.scene.remove(this.armorG); this.armorG = null; if (burst) { FX.chunks(this.x, this.y + 1.1, this.z, 8, 5, '#8a8479'); FX.emit(this.x, this.y + 1, this.z, 6, { kind: 'dust', spd: 2, size: 1 }); } }
  startRag(dur) { this.rag = { on: true, t: 0, dur, spin: 0, w: 5.5 + Math.random() * 3, up: false, ut: 0 }; this.act = null; this.stunT = 0; }

  update(dt, I, foe) {
    if (this.remote) { this.pupUpdate(dt, foe); return; }
    this.I = I; for (const k in this.cds) if (this.cds[k] > 0) this.cds[k] -= dt;
    if (this.iT > 0) this.iT -= dt; if (this.comboT > 0) this.comboT -= dt; if (this.clingCd > 0) this.clingCd -= dt;
    if (this.dashCh < this.dashMax) { this.dashRc += dt; if (this.dashRc >= CFG.dashRecharge) { this.dashRc = 0; this.dashCh++; } } else this.dashRc = 0;
    if (this.flowIdle > 0) this.flowIdle -= dt; else this.flow = Math.min(CFG.flowMax, this.flow + CFG.flowRegen * this.flowMul * dt);
    if (this.combatT > 0) this.combatT -= dt; if (foe && Math.hypot(foe.x - this.x, foe.z - this.z) < 8 && M.st === 'fight') this.combatT = Math.max(this.combatT, 0.5);
    if (this.armorT > 0) { this.armorT -= dt; if (this.armorT <= 0) this.dropArmor(true); }
    if (this.frozenT > 0) { this.frozenT -= dt; this.stunT = Math.max(this.stunT, 0.06); if (this.frozenT <= 0) { this.dropIce(true); this.stunT = 0; } }
    if (this.rag.on || this.ko) this.ragStep(dt);
    else { if (this.stunT > 0 && !(this.frozenT > 0)) this.stunT -= dt; this.control(dt, I, foe); this.move(dt, I); }
    if (!this.ko) this.handFx();
    this.sync(dt);
  }
  /* ----- remote player: a puppet driven by snapshots + events; damage to ME is applied on my machine by their casts running here ----- */
  applySnap(s) {
    this.snap = s; if (this.tx == null) { this.tx = this.x = s.x; this.ty = this.y = s.y; this.tz = this.z = s.z; } else { this.tx = s.x; this.ty = s.y; this.tz = s.z; }
    this.vx = s.vx; this.vy = s.vy; this.vz = s.vz; this.grounded = !!s.g; this.hp = s.hp; this.flow = s.fl; this.dashCh = s.dc; this.stunT = s.sn ? 0.1 : 0; this.glideT = s.gl ? 1 : 0;
    if (s.ko) this.ko = true; const r = this.rag; r.on = !!s.rg || this.ko; r.spin = s.rs; r.up = !!s.ru; r.ut = s.rt; r.t = r.on ? 1 : 0; this.cling = s.cl ? { nx: s.cx, nz: s.cz } : null; this.mantle = s.mn ? {} : null;
    if (s.fz && !this.iceG) { this.frozenT = 1; this.showIce(); } else if (!s.fz && this.iceG) { this.frozenT = 0; this.dropIce(true); } else this.frozenT = s.fz ? 1 : 0;
    if (s.fd && !this.pfd) this.flip = { a: 0, dir: s.fd, rate: TAU / 0.62 }; if (!s.fd) this.flip = null; this.pfd = s.fd;
    if (!s.ac && this.act && this.act.t > 0.3 && this.act.type !== 'dash') this.act = null;
    this.face = s.f; this.maxHp = s.mh || CFG.maxHp; this.dmgMul = s.dm || 1; this.stance = s.sc | 0;
  }
  pupUpdate(dt, foe) {
    const s = this.snap; this.I = this.I || { mx: 0, mz: 0, faceYaw: this.face, aimDir: V3(0, 0, 1), aimPt: V3(), fwdIntent: false };
    if (s) {
      this.tx += s.vx * dt; this.tz += s.vz * dt; if (!s.g) this.ty += s.vy * dt; const k = 1 - Math.exp(-20 * dt);
      if (Math.hypot(this.tx - this.x, this.tz - this.z) > 7 || Math.abs(this.ty - this.y) > 5) { this.x = this.tx; this.y = this.ty; this.z = this.tz; } else { this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k; this.z += (this.tz - this.z) * k; }
    }
    if (this.armorT > 0) { this.armorT -= dt; if (this.armorT <= 0) this.dropArmor(true); }
    if (this.act) this.control(dt, this.I, foe);
    if (!this.ko) this.handFx(); this.sync(dt);
  }
  remoteCast(m) { const d = CAST[this.el][m.k]; if (!d) return; this.I = { mx: m.mx, mz: m.mz, faceYaw: m.fy, aimDir: V3(m.ad[0], m.ad[1], m.ad[2]), aimPt: V3(m.ap[0], m.ap[1], m.ap[2]), fwdIntent: false }; this.cds[m.k] = 0; this.flow = 999; this.combatT = 3; this.act = { type: 'cast', key: m.k, def: d, t: 0, dur: d.dur, fired: false, i: m.i || 0 }; this.tuneAct(d); }
  remoteFlyShot(m) { flyShot(this, !!m.b, { x: m.p[0], y: m.p[1], z: m.p[2] }, V3(m.ad[0], m.ad[1], m.ad[2])); }
  remoteAtk(m) { this.face = m.fy; this.combatT = 3; this.act = { type: 'atk', i: m.i, t: 0, dur: [0.24, 0.24, 0.4, 0.36][m.i] || 0.3, fired: false }; Snd.play('swing'); }
  remoteDash(m) { this.act = { type: 'dash', t: 0, dur: CFG.dashT, dx: m.dx, dz: m.dz }; FX.ring(this.x, this.y + 0.9, this.z, 0.3, 1.8, 0.25, '#ffffff'); FX.emit(this.x, this.y + 0.5, this.z, 4, { kind: 'wind', spd: 3, dx: -m.dx * 6, dz: -m.dz * 6, size: 0.9 }); Snd.play('dash'); }
  handFx() {
    const r = Math.random(); let h; const A = this.act;
    if (A && A.type === 'cast' && A.def.charge && !A.fired) { for (const S of ['L', 'R']) { h = this.handPos(S); FX.emit(h.x, h.y, h.z, 1, { kind: 'spark', spd: 4, size: 1 }); } if (Math.random() < 0.5) { h = this.handPos('R'); FX.bolt(h.x, h.y, h.z, h.x + rnd(-1.2, 1.2), h.y + rnd(-1, 1), h.z + rnd(-1.2, 1.2), 0.09, '#9fd0ff', 0.05); } FX.light(this.x, this.y + 1.2, this.z, '#8ac0ff', 2.5, 0.12); }
    if (A && A.type === 'cast' && A.def.anim === 'crescent') { const u = A.t / A.dur; if (u > 0.5 && u < 0.78) fxTrail('fire', this.swingPos(), 1.5); }
    if (A && A.type === 'cast' && (A.def.anim === 'sweep' || A.def.anim === 'skystrike')) { const u = A.t / A.dur; if (u > 0.3 && u < (A.def.anim === 'sweep' ? 0.72 : 0.8)) { if (A.def.anim === 'sweep' && (A.i | 0) === 2) { fxTrail(this.el, this.handPos('L'), 1); fxTrail(this.el, this.handPos('R'), 1); } else fxTrail(this.el, this.swingPos(), 1.2); } }
    if (this.armorG) { const t = G.t; for (const p of this.armorPl) { const a = p.a + t * 2.4, rr = p.r; p.m.position.set(this.x + Math.cos(a) * rr, this.y + p.y, this.z + Math.sin(a) * rr); p.m.rotation.set(t * 1.7 + p.a, -a, t); } }
    if (this.el === 'fire' && r < 0.6) { h = this.handPos(r < 0.3 ? 'L' : 'R'); FX.emit(h.x, h.y, h.z, 1, { kind: 'fire', spd: 0.4, dy: 1.3, size: 0.5, life: 0.7 }); }
    else if (this.el === 'water' && r < 0.12) { h = this.handPos(r < 0.06 ? 'L' : 'R'); FX.emit(h.x, h.y, h.z, 1, { kind: 'drop', spd: 0.3 }); }
    else if (this.el === 'wind' && r < 0.18) { h = this.handPos(r < 0.09 ? 'L' : 'R'); FX.emit(h.x, h.y, h.z, 1, { kind: 'wind', spd: 0.3, size: 0.4, life: 0.5 }); }
  }

  control(dt, I, foe) {
    const a = this.act, canAct = M.st === 'fight';
    if (canAct && I.dash && this.dashCh >= 1 && !(a && a.type === 'dash') && this.stunT <= 0 && !this.mantle) {
      let dx = I.mx, dz = I.mz; const l = Math.hypot(dx, dz); if (l < 0.1) { [dx, dz] = fwdOf(this.face); } else { dx /= l; dz /= l; }
      if (a && a.type === 'cast' && a.def.spin) { /* leaving the cyclone */ }
      this.act = { type: 'dash', t: 0, dur: CFG.dashT, dx, dz }; this.dashCh--; this.iT = Math.max(this.iT, 0.17); this.cling = null; this.face = Math.atan2(dx, dz);
      FX.ring(this.x, this.y + 0.9, this.z, 0.3, 1.8, 0.25, '#ffffff'); FX.emit(this.x, this.y + 0.5, this.z, 4, { kind: 'wind', spd: 3, dx: -dx * 6, dz: -dz * 6, size: 0.9 }); Snd.play('dash'); G.fovK = 0.8; if (this === M.p && Net.on) Net.send({ t: 'dash', dx, dz });
    }
    if (!this.act && !this.cling && !this.mantle && this.stunT <= 0 && canAct) {
      if (I.lmb) this.startAtk(I, foe);
      else for (const k of ['rmb', 'q', 'e', 'c', 'f', 'r', 'g']) if (I[k]) { if (this.cast(k, I)) break; }
    }
    const A = this.act; if (!A) return; A.t += dt;
    if (A.type === 'atk') {
      if (!A.fired && A.t >= A.dur * 0.42) { A.fired = true; this.meleeHit(A, foe); }
      if (A.t >= A.dur) this.act = null;
    } else if (A.type === 'cast') {
      const d = A.def; if (d.launchAt != null && !A.launched && A.t >= d.launchAt) { A.launched = true; d.launch(this, I); }
      if (!A.fired && A.t >= (A.fire != null ? A.fire : d.fire)) { A.fired = true; d.go(this, I, foe); if (d.anim === 'kick2' || (d.anim === 'sweep' && A.i < 2)) swipeArc(this, this.el, { y: 0.55, dir: A.i === 1 ? -1 : 1 }); if (this.act !== A) return; }
      if (!A.fired && d.pretick) d.pretick(this, dt, A, foe);
      if (A.fired && d.tick) { if (!d.spin) this.face = dampAng(this.face, I.faceYaw, 20, dt); d.tick(this, dt, A, foe); }
      if (A.t >= A.dur) this.act = null;
    } else if (A.type === 'dash') {
      if (A.t >= A.dur) { this.vx *= 0.45; this.vz *= 0.45; this.act = null; }
    } else if (A.type === 'jet') {
      FX.emit(this.x, this.y + 0.6, this.z, 3, { kind: 'fire', spd: 1, dx: -A.dir.x * 5, dy: -A.dir.y * 5, dz: -A.dir.z * 5, size: 1.7, life: 1.3, jit: 0.4 }); FX.emit(this.x, this.y + 0.6, this.z, 2, { kind: 'ember', spd: 2, dx: -A.dir.x * 6, dy: -A.dir.y * 6, dz: -A.dir.z * 6 });
      if (A.dir.y > 0.25) for (let k = 0; k < 4; k++) FX.emit(this.x, this.y - 0.3 - k * 0.8, this.z, 1, { kind: 'fire', spd: 0.6, dy: -2.5, size: 1.25 - k * 0.1, life: 0.7, jit: 0.2 }); // vertical fire column under the launch (reference)
      if (!A.hit && foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - this.x, foe.z - this.z) < 1.8 && Math.abs(foe.y - this.y) < 1.8) { A.hit = true; foe.hurt(this, 16, A.dir.x * 14, A.dir.z * 14, { up: 5, heavy: true }); }
      if (A.t >= A.dur) { this.vx *= 0.35; this.vy *= 0.35; this.vz *= 0.35; this.act = null; }
    } else if (A.type === 'ride') {
      FX.emit(this.x, 0.35, this.z, 3, { kind: 'water', spd: 2, dx: -A.dx * 4, dy: 2.5, dz: -A.dz * 4, size: 1.2, life: 0.8, jit: 0.4 }); FX.emit(this.x, 0.4, this.z, 1, { kind: 'drop', spd: 3, dy: 3 });
      if (!A.hit && foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - this.x, foe.z - this.z) < 1.8 && Math.abs(foe.y - this.y) < 1.8) { A.hit = true; foe.hurt(this, 14, A.dx * 14, A.dz * 14, { up: 7, heavy: true }); }
      if (A.t >= A.dur) { this.vx *= 0.6; this.vz *= 0.6; this.act = null; }
    }
  }
  startAtk(I, foe) {
    if (!this.grounded) { this.face = I.faceYaw; this.act = { type: 'atk', i: 3, t: 0, dur: 0.36, fired: false }; const [ax, az] = fwdOf(this.face); this.vx = ax * 11; this.vz = az * 11; this.vy = Math.max(this.vy, 3); this.combatT = 3; Snd.play('swing'); if (this === M.p && Net.on) Net.send({ t: 'atk', i: 3, fy: this.face }); return; }
    this.combatT = 3;
    const i = this.comboT > 0 ? (this.comboI + 1) % 3 : 0; this.comboI = i; this.comboT = 0.8;
    this.face = I.faceYaw; if (foe && !foe.ko) { const dx = foe.x - this.x, dz = foe.z - this.z, dist = Math.hypot(dx, dz); if (dist < 4.6 && Math.abs(angDiff(this.face, Math.atan2(dx, dz))) < 1.0) this.face = Math.atan2(dx, dz); }
    this.act = { type: 'atk', i, t: 0, dur: [0.24, 0.24, 0.4][i], fired: false }; const [fx, fz] = fwdOf(this.face), s = [9, 10, 13][i]; this.vx = fx * s; this.vz = fz * s; Snd.play('swing'); if (this === M.p && Net.on) Net.send({ t: 'atk', i, fy: this.face });
  }
  meleeHit(A, foe) {
    const i = A.i, [fx, fz] = fwdOf(this.face), h = this.handPos(i === 3 ? 'R' : i === 2 ? 'R' : (i === 0 ? 'L' : 'R'));
    fxEl(this.el, h.x + fx * 0.3, h.y, h.z + fz * 0.3, 4, 3, 0.7);
    if (!foe || foe.ko || foe.rag.on) return; const dx = foe.x - this.x, dz = foe.z - this.z, dist = Math.hypot(dx, dz);
    if (dist < (i === 3 ? 3.3 : 2.9) && (dx * fx + dz * fz) / (dist || 1) > 0.15 && Math.abs(foe.y - this.y) < (i === 3 ? 2.4 : 1.7)) {
      const dmg = [6, 6, 11, 9][i], kb = [5, 6, 14, 11][i];
      if (foe.hurt(this, dmg, fx * kb, fz * kb, { stun: 0.2, heavy: i === 2, up: i === 2 ? 4 : i === 3 ? 6 : 0, gain: 5 })) { this.vx *= 0.3; this.vz *= 0.3; }
    }
  }
  tuneAct(d) { // clip-specific timing so the effect lands on the clip's release frame (also run for remote players)
    const A = this.act; if (!A) return;
    if (d.anim === 'crescent') Object.assign(A, { anim: 'hurricane', dur: 1.6, fire: 1.16 }); // hurricane kick clip: kick lands at 1.16 s of 1.6 s
    if (d.anim === 'sweep' && A.i === 2) { const heavy = this.el === 'earth' || this.el === 'fire'; Object.assign(A, heavy ? { anim: 'hurl', dur: 0.85, fire: 0.57 } : { anim: 'disc', dur: 0.8, fire: 0.43 }); } // goalkeeper overhand throw / frisbee sidearm
  }
  /* EARTH BOULDER: RMB raises a boulder out of the ground in front of you (it hovers and follows you), RMB again kicks it at your aim point */
  raiseBoulder() {
    this.dropBoulder(); const [fx, fz] = fwdOf(this.face), g = new THREE.Group(), a = solid(GD, toonMat('#8a8479'), 0.8, 0.74, 0.8, 0.07), b = solid(GD, toonMat('#77726a'), 0.36, 0.32, 0.36, 0.05), c = solid(GD, toonMat('#938d82'), 0.3, 0.28, 0.3, 0.05);
    b.position.set(0.62, -0.25, 0.2); c.position.set(-0.5, 0.3, -0.35); g.add(a); g.add(b); g.add(c); g.position.set(this.x + fx * 1.5, this.y - 1, this.z + fz * 1.5); W.scene.add(g);
    const B = { g, t: 0, life: 7 }; this.boulder = B;
    fxEl('earth', this.x + fx * 1.5, this.y + 0.2, this.z + fz * 1.5, 22, 6, 1.4); FX.ring(this.x + fx * 1.5, this.y + 0.1, this.z + fz * 1.5, 0.4, 3, 0.4, '#c4b49a'); FX.crack(this.x + fx * 1.5, this.z + fz * 1.5, 2.6); G.shake = Math.max(G.shake, 0.3); Snd.play('rock');
    M.runs.push({ t: 0, dur: B.life, fn: (u, dt) => {
      if (this.boulder !== B) { W.scene.remove(g); return; }
      B.t += dt; const k = Math.min(1, B.t / 0.4), e = 1 - (1 - k) * (1 - k), [gx, gz] = fwdOf(this.face);
      g.position.set(this.x + gx * 1.5, this.y - 0.9 + e * 2.05 + Math.sin(B.t * 3) * 0.07, this.z + gz * 1.5); g.rotation.y += dt * 1.3; g.rotation.x += dt * 0.6;
      if (k < 1 && Math.random() < 0.7) FX.chunks(g.position.x, this.y + 0.2, g.position.z, 1, 2.5);
      if (u + dt / B.life >= 1) this.dropBoulder();
    } });
  }
  launchBoulder(I) {
    const B = this.boulder; if (!B) return; const p = B.g.position, d = I.aimDir;
    spawnProj({ owner: this, kind: 'rock', x: p.x, y: p.y, z: p.z, dx: d.x, dy: d.y, dz: d.z, spd: 46, g: 4, r: 1.0, dmg: 22, kb: 17, up: 4, heavy: true, splash: 2.6, life: 2.2 });
    fxEl('earth', p.x, p.y, p.z, 16, 6, 1.3); FX.ring(p.x, p.y, p.z, 0.3, 2.4, 0.3, '#c4b49a'); G.shake = Math.max(G.shake, 0.4); G.hitstop = Math.max(G.hitstop, 0.05); Snd.play('whoosh'); this.dropBoulder();
  }
  dropBoulder() { if (this.boulder) { W.scene.remove(this.boulder.g); this.boulder = null; } }
  cast(k, I) {
    let d = CAST[this.el][k]; if (k === 'rmb' && this.el === 'earth' && this.boulder) d = CAST.earth.rmb2; if (!d || this.cds[k] > 0 || this.flow < d.cost) return false; if (d.air && this.grounded) { this.vy = 8.5; this.grounded = false; this.glideT = 0; } // hurricane / crescent kick now works from the ground too: you hop up into it if (k === 'r' && this === M.p && !Prog.skillR()) { Net.toast('SCYTHE unlocks at level 3'); return false; }
    this.flow -= d.cost; this.flowIdle = 1.2; this.combatT = 3; this.cds[k] = d.cd; this.face = I.faceYaw; this.act = { type: 'cast', key: k, def: d, t: 0, dur: d.dur, fired: false };
    if (d.anim === 'sweep') { this.sweepI = (this.sweepI + 1) % 3; this.act.i = this.sweepI; }
    this.tuneAct(d);
    if (this === M.p && Net.on) Net.send({ t: 'cast', i: this.act.i || 0, k: d === CAST.earth.rmb2 ? 'rmb2' : k, mx: +I.mx.toFixed(2), mz: +I.mz.toFixed(2), fy: +I.faceYaw.toFixed(3), ad: [I.aimDir.x, I.aimDir.y, I.aimDir.z].map((v) => +v.toFixed(3)), ap: [I.aimPt.x, I.aimPt.y, I.aimPt.z].map((v) => +v.toFixed(2)) });
    return true;
  }

  /* ----- movement: fast, snappy, swift ----- */
  move(dt, I) {
    const a = this.act; let maxS = CFG.run, wx = I.mx, wz = I.mz, mv = Math.hypot(wx, wz);
    if (a && a.type === 'cast') maxS *= a.def.slow == null ? 0.4 : a.def.slow; if (a && a.type === 'atk') maxS *= 0.6;
    if (this.stunT > 0 || M.st !== 'fight') { wx = 0; wz = 0; }
    const cdef = a && a.type === 'cast' ? a.def : null, hov = !!(cdef && cdef.hover), fly = !!(cdef && cdef.flight), ghost = (a && (a.type === 'dash' || a.type === 'jet')) || hov || fly, riding = a && a.type === 'ride';
    if (this.mantle) { this.mantleStep(dt); return; }
    if (this.cling) { this.clingStep(dt, I); return; }
    const gl = this.glideT > 0 && !this.grounded; if (gl) { this.glideT -= dt; maxS *= 1.25; } else if (this.grounded) this.glideT = 0;
    const sp = this.grounded ? stripAt(this.x, this.z) : null; this.onStrip = sp; let slick = 1;
    if (sp) { if (sp.owner === this) { maxS *= 1.5; slick = 0.4; if (mv > 0.1 && Math.random() < 0.4) FX.emit(this.x, 0.3, this.z, 1, { kind: 'water', spd: 1.5, dy: 1.5, size: 0.8, life: 0.6 }); } else maxS *= 0.65; }
    if (a && a.type === 'dash') { this.vx = a.dx * CFG.dashSpd; this.vz = a.dz * CFG.dashSpd; this.vy = Math.max(0, this.vy) * 0.3; }
    else if (a && a.type === 'jet') { this.vx = a.dir.x * 24; this.vy = a.dir.y * 24; this.vz = a.dir.z * 24; }
    else if (riding) { this.vx = a.dx * 21; this.vz = a.dz * 21; this.vy = Math.max(this.vy, 0) * 0.3; }
    else if (fly) { // SKY FLIGHT: fly where you look. Forward + look up = climb, look down = dive; WASD strafes; jump = lift
      const S = 17, fw = I.fwdIntent ? 1 : 0, tvx = wx * S, tvz = wz * S, tvy = (fw ? clamp(I.aimDir.y, -0.8, 0.95) * S * 1.05 : Math.sin(G.t * 2.4) * 0.9) + (I.jump ? 6 : 0), kk = 1 - Math.exp(-6 * dt);
      this.vx += (tvx - this.vx) * kk; this.vz += (tvz - this.vz) * kk; this.vy += (tvy - this.vy) * kk;
    }
    else if (hov) { const kk = 1 - Math.exp(-9 * dt); this.vx *= 1 - kk; this.vz *= 1 - kk; this.vy += (0 - this.vy) * kk; } // hang in the air
    else {
      const tx = wx * maxS, tz = wz * maxS, k = (this.stunT > 0 ? 12 : (this.grounded ? CFG.accel * slick : (gl ? CFG.airAccel * 2 : CFG.airAccel))); let dvx = tx - this.vx, dvz = tz - this.vz; const dl = Math.hypot(dvx, dvz), step = k * dt;
      if (dl > step) { dvx *= step / dl; dvz *= step / dl; } this.vx += dvx; this.vz += dvz;
    }
    if (this.grounded) { this.coyote = 0.12; this.airJ = CFG.airJumps; } else if (this.coyote > 0) this.coyote -= dt;
    if (I.jump && M.st === 'fight' && !ghost && this.stunT <= 0) {
      if (this.grounded || this.coyote > 0) { this.vy = CFG.jumpV; this.grounded = false; this.coyote = 0; FX.emit(this.x, this.y + 0.1, this.z, 3, { kind: 'dust', spd: 2, size: 0.6 }); Snd.play('jump'); }
      else if (this.airJ > 0) { this.airJ--; this.vy = CFG.jumpV * 0.92; this.startFlip(mv > 0.2 ? 1 : -1, 0.62); FX.ring(this.x, this.y + 0.2, this.z, 0.2, 1.4, 0.25, '#ffffff'); Snd.play('jump'); }
    }
    if (!ghost) { this.vy -= CFG.gravity * (gl && this.vy < 3 ? CFG.glideG : 1) * dt; if (this.vy < -CFG.fallMax) this.vy = -CFG.fallMax; if (gl && this.vy < -4) this.vy = -4; }
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    const { floorY, contact } = collide(this); this.grounded = false; if (this.y > 8.4) { this.y = 8.4; if (this.vy > 0) this.vy = 0; }
    if (this.y <= floorY + 0.001 && this.vy <= 0.5) { if (this.vy < -10) { FX.emit(this.x, floorY + 0.1, this.z, 4, { kind: 'dust', spd: 3, size: 0.8 }); FX.ring(this.x, floorY + 0.05, this.z, 0.3, 1.6, 0.25, '#ffffff'); } this.y = floorY; this.vy = 0; this.grounded = true; }
    if (contact && !this.grounded && this.clingCd <= 0 && !ghost && !riding && this.stunT <= 0 && M.st === 'fight') {
      const into = -(wx * contact.nx + wz * contact.nz);
      if (into > 0.45 && contact.top > this.y + 1.3 && this.vy < 6) { this.cling = { nx: contact.nx, nz: contact.nz, top: contact.top, c: contact.c, px: this.x, pz: this.z, t: 0 }; this.act = null; this.glideT = 0; this.vx = this.vz = 0; this.vy = 0; Snd.play('rock'); }
    }
    this.spd = Math.hypot(this.vx, this.vz) / CFG.run;
  }
  startFlip(dir, dur) { this.flip = { a: 0, dir, rate: TAU / dur, side: false }; FX.emit(this.x, this.y + 0.9, this.z, 3, { kind: 'wind', spd: 1.5, size: 0.6, life: 0.4 }); }
  clingStep(dt, I) {
    const c = this.cling; c.t += dt; const into = -(I.mx * c.nx + I.mz * c.nz), climb = into > 0.3 && I.fwdIntent !== false;
    this.x = c.px; this.z = c.pz; this.vx = this.vz = 0;
    const maxY = c.c ? c.top : 6.5; this.vy = climb && this.y < maxY ? 5.8 : (climb ? 0 : -1.4); this.y += this.vy * dt;
    if (c.c && c.c.dead) { this.cling = null; this.clingCd = 0.2; return; }
    if (c.c && this.y + 1.55 >= c.top) { this.mantle = { t: 0, dur: 0.28, x0: this.x, y0: this.y, z0: this.z, x1: this.x - c.nx * 0.75, z1: this.z - c.nz * 0.75, y1: c.top }; this.cling = null; return; }
    if (I.jump) { this.cling = null; this.vx = c.nx * 12; this.vz = c.nz * 12; this.vy = CFG.jumpV * 1.05; this.airJ = CFG.airJumps; this.startFlip(1, 0.6); this.clingCd = 0.3; this.grounded = false; this.face = Math.atan2(c.nx, c.nz); Snd.play('jump'); return; }
    if (into < -0.3 || c.t > 4 || this.y <= 0.05) { this.cling = null; this.clingCd = 0.25; if (this.y <= 0.05) this.y = 0; }
    if (Math.random() < 0.3) FX.emit(this.x - c.nx * 0.4, this.y + 1.5, this.z - c.nz * 0.4, 1, { kind: 'dust', spd: 0.8, size: 0.4, life: 0.5 });
  }
  mantleStep(dt) {
    const m = this.mantle; m.t += dt; const u = sm01(m.t / m.dur);
    this.x = lerp(m.x0, m.x1, u); this.z = lerp(m.z0, m.z1, u); this.y = lerp(m.y0, m.y1, Math.min(1, u * 1.5)); this.vx = this.vz = this.vy = 0;
    if (m.t >= m.dur) { this.mantle = null; this.y = m.y1; this.grounded = true; this.clingCd = 0.2; }
  }
  ragStep(dt) {
    const r = this.rag; r.t += dt; this.vy -= CFG.gravity * dt; if (this.vy < -CFG.fallMax) this.vy = -CFG.fallMax;
    const k = this.grounded ? 7 : 0.5, dr = Math.exp(-k * dt); this.vx *= dr; this.vz *= dr; this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    const { floorY } = collide(this); this.grounded = false; if (this.y > 8.4) { this.y = 8.4; if (this.vy > 0) this.vy = 0; }
    if (this.y <= floorY + 0.001 && this.vy <= 0.5) { if (this.vy < -8) { FX.emit(this.x, floorY + 0.1, this.z, 5, { kind: 'dust', spd: 3, size: 1 }); G.shake = Math.max(G.shake, 0.3); } this.y = floorY; this.vy = 0; this.grounded = true; }
    if (!r.up) { if (!this.grounded) r.spin = Math.max(-Math.PI / 2, r.spin - r.w * dt); else r.spin = damp(r.spin, -Math.PI / 2, 14, dt); }
    if (!this.ko && r.t > r.dur && this.grounded && !r.up) { r.up = true; r.ut = 0; }
    if (r.up) { r.ut += dt; r.spin = lerp(-Math.PI / 2, 0, sm01(r.ut / 0.4)); if (r.ut >= 0.4) { r.on = false; r.up = false; r.spin = 0; this.iT = Math.max(this.iT, 0.3); } }
    this.spd = 0;
  }

  sync(dt) {
    const a = this.act, I = this.I || {}, busy = a && (a.type === 'atk' || a.type === 'cast'), spinning = a && a.type === 'cast' && a.def.spin;
    if (!this.ko && !this.rag.on && !this.cling && !this.mantle && !this.remote) {
      let tgt = this.face; if (this.isP) { if (busy) tgt = I.faceYaw; else if (Math.hypot(this.vx, this.vz) > 1.5) tgt = Math.atan2(this.vx, this.vz); else tgt = I.faceYaw == null ? this.face : I.faceYaw; } else tgt = I.faceYaw == null ? this.face : I.faceYaw;
      if (a && a.type === 'jet') this.face = Math.atan2(a.dir.x, a.dir.z);
      else if (a && (a.type === 'dash' || a.type === 'ride')) { /* keep dash/ride heading */ }
      else if (!spinning) this.face = dampAng(this.face, tgt, busy ? 34 : 18, dt);
    }
    if (this.cling) this.face = Math.atan2(-this.cling.nx, -this.cling.nz);
    let anim = 'guard', u = 0, i = 0, tumX = 0, lie = 0;
    if (this.rag.on || this.ko) { tumX = this.rag.spin; lie = clamp(-this.rag.spin / (Math.PI / 2), 0, 1); anim = this.rag.up ? 'getup' : (this.grounded && this.rag.t > 0.35 ? 'lie' : 'limp'); u = this.rag.up ? sm01(this.rag.ut / 0.4) : 0; if (this.ko && this.grounded) anim = 'lie'; }
    else if (M.st === 'ko' && !this.ko && ((M.winner === 0 && this === M.p) || (M.winner === 1 && this === M.e)) && this.grounded) anim = 'win';
    else if (this.stunT > 0) anim = 'hit';
    else if (this.mantle) anim = 'mantle';
    else if (this.cling) anim = 'cling';
    else if (a && a.type === 'atk') { anim = a.i < 2 ? 'lunge' : a.i === 2 ? 'highkick' : 'punch'; i = a.i; u = a.t / a.dur; }
    else if (a && a.type === 'cast') { anim = a.anim || a.def.anim; u = a.t / a.dur; i = a.i || 0; }
    else if (a && a.type === 'dash') anim = this.grounded ? 'slide' : 'dash';
    else if (a && a.type === 'jet') anim = 'jet';
    else if (a && a.type === 'ride') anim = 'surf';
    else if (this.glideT > 0 && !this.grounded) anim = 'glide';
    else if (!this.grounded) anim = 'air';
    else if (this.onStrip && this.onStrip.owner === this && Math.hypot(this.vx, this.vz) > 4) anim = 'surf';
    else if (this.landT > 0) { anim = 'crouch'; u = 1 - this.landT / 0.3; }
    else if (Math.hypot(this.vx, this.vz) > 0.8) anim = 'run';
    if (this.landT > 0) this.landT -= dt; if (this.grounded && !this.wasG && this.pvy < -7) this.landT = 0.3; this.wasG = this.grounded; this.pvy = this.vy;
    let flipX = 0;
    if (a && a.type === 'jet') { this.jetSpin = (this.jetSpin || 0) + dt; flipX = -1.2 * (1 - clamp(a.dir.y / 0.6, 0, 1)) * Math.min(1, this.jetSpin * 9); } else this.jetSpin = 0; // fire jet: lean flat when flying level, stay upright on a vertical launch (no somersault)
    if (this.flip) {
      const F = this.flip; if (this.grounded || this.cling || this.mantle || this.rag.on || this.ko || this.stunT > 0) { F.a = Math.min(TAU, F.a + F.rate * (this.grounded ? 3 : 1) * dt); if (F.a >= TAU - 0.05 || this.cling || this.rag.on || this.ko) this.flip = null; } else F.a = Math.min(TAU, F.a + F.rate * dt);
      if (this.flip) { flipX = F.dir * F.a; if (anim === 'air' || anim === 'glide') { anim = 'flip'; u = F.a / TAU; } if (F.a >= TAU) this.flip = null; }
    }
    if (a && a.type === 'atk' && a.i === 3) { anim = 'airkick'; u = a.t / a.dur; this.flip = null; flipX = 0; }
    const sp0 = Math.hypot(this.vx, this.vz), dtc = Math.max(dt, 1e-3), fwdA = ((this.vx - this.pvx) * Math.sin(this.face) + (this.vz - this.pvz) * Math.cos(this.face)) / dtc, turn = angDiff(this.pface, this.face) / dtc;
    this.lean = damp(this.lean, clamp(fwdA / CFG.accel * 0.9, -0.5, 0.6), 9, dt); this.bank = damp(this.bank, clamp(turn * 0.05 * Math.min(1, sp0 / 6), -0.5, 0.5), 8, dt);
    this.pvx = this.vx; this.pvz = this.vz; this.pface = this.face;
    const combat = !this.isP || this.combatT > 0;
    if (this.frozenT > 0 && this.iceG) this.iceG.position.set(this.x, this.y, this.z);
    this.av.root.position.set(this.x, this.y, this.z); this.av.root.rotation.y = this.face;
    this.av.update(this.frozenT > 0 ? 0 : dt, { anim, u, i, spd: Math.hypot(this.vx, this.vz) / CFG.run, vy: this.vy, tumX, lie, climb: this.cling && this.vy > 0.5 ? 1 : 0, combat, lean: this.lean, bank: this.bank, flipX, flipZ: 0, stance: this.stance, grounded: this.grounded });
  }
}

/* ---------- enemy AI: builds the same intent object the player input does ---------- */
function aiIntent(f, foe, dt) {
  const D = DIFFS[G.diff], ai = f.ai || (f.ai = { t: 0, str: 1, blk: 0, hold: 0, jumpT: 0 });
  const dx = foe.x - f.x, dz = foe.z - f.z, dist = Math.hypot(dx, dz) || 0.001, ang = Math.atan2(dx, dz), fx = dx / dist, fz = dz / dist, sx = -fz, sz = fx;
  ai.t -= dt; if (ai.t <= 0) { ai.t = D.react * rnd(1.2, 3.2); if (Math.random() < 0.6) ai.str = -ai.str; }
  ai.hold -= dt; ai.jumpT -= dt;
  const I = { mx: 0, mz: 0, faceYaw: ang, jump: false, dash: false, lmb: false, rmb: false, q: false, e: false, c: false, f: false, r: false, g: false, fwdIntent: true, aimDir: V3(), aimPt: V3() };
  const mvF = dist > 3.0 ? 1 : (dist < 1.6 ? -0.5 : 0.1), mvS = ai.str * (dist < 10 ? 0.55 : 0.15);
  I.mx = fx * mvF + sx * mvS; I.mz = fz * mvF + sz * mvS;
  const spdNow = Math.hypot(f.vx, f.vz); ai.blk = (spdNow < 1.2 && f.grounded && !f.act && f.stunT <= 0) ? ai.blk + dt : 0;
  if (ai.blk > 0.3 && ai.jumpT <= 0) { I.jump = true; ai.jumpT = 0.8; ai.blk = 0; I.mx = fx; I.mz = fz; }
  if (f.cling) { I.mx = -f.cling.nx; I.mz = -f.cling.nz; }
  if (!f.grounded && f.airJ > 0 && !f.act && !f.cling && dist > 4 && Math.random() < dt * 0.9) I.jump = true;
  const lead = dist / 40 * D.aim, tx = foe.x + foe.vx * lead + rnd(-1, 1) * (1 - D.aim) * 2.5, ty = foe.y + 1.05, tz = foe.z + foe.vz * lead + rnd(-1, 1) * (1 - D.aim) * 2.5;
  const o = { x: f.x, y: f.y + 1.2, z: f.z }; I.aimDir = norm3(V3(tx - o.x, ty - o.y, tz - o.z)); I.aimPt = V3(tx, ty, tz);
  const can = M.st === 'fight' && !f.act && !f.cling && !f.mantle && f.stunT <= 0 && !f.rag.on && !f.ko, CS = CAST[f.el], ready = (k) => f.cds[k] <= 0 && f.flow >= CS[k].cost;
  if (can) {
    if (dist < 2.7 && Math.random() < D.aggr * dt * 5) ai.hold = 0.55;
    if (ai.hold > 0 && dist < 3.6) I.lmb = true;
    else if ((f.el === 'water' || f.el === 'earth') && dist < 3.8 && ready('g') && Math.random() < D.abil * dt * 1.1) I.g = true;
    else if (f.el === 'fire' && !f.grounded && dist > 3 && dist < 22 && ready('g') && Math.random() < D.abil * dt * 1.6) I.g = true;
    else if (f.el === 'fire' && f.grounded && dist > 5 && dist < 20 && ready('g') && Math.random() < D.abil * dt * 0.5) I.jump = true;
    else if (dist > 4 && ready('rmb') && Math.random() < D.abil * dt * 1.8) I.rmb = true;
    else if (f.el === 'wind' && dist < 5 && ready('q') && Math.random() < D.abil * dt * 0.9) I.q = true;
    else if (dist > 3 && dist < 14 && ready('q') && Math.random() < D.abil * dt * 0.7) I.q = true;
    else if (f.el === 'fire' && dist > 4 && dist < 22 && ready('e') && Math.random() < D.abil * dt * 0.5) I.e = true;
    else if (f.el === 'water' && dist > 4 && dist < 15 && ready('e') && Math.random() < D.abil * dt * 0.5) I.e = true;
    else if (f.el === 'wind' && dist < 8 && ready('e') && Math.random() < D.abil * dt * 0.7) I.e = true;
    else if (f.el === 'earth' && f.armorT <= 0 && ready('e') && Math.random() < D.abil * dt * 0.4) I.e = true;
    else if (dist > 4 && dist < 18 && ready('r') && Math.random() < D.abil * dt * 0.4) I.r = true;
    else if (dist > 6 && ready('c') && Math.random() < D.abil * dt * 0.35) I.c = true;
    else if (dist > 5 && ready('f') && Math.random() < D.abil * dt * 0.45) I.f = true;
  }
  const fa = foe.act; if (f.dashCh >= 1 && M.st === 'fight' && fa && (fa.type === 'cast' || fa.type === 'jet' || fa.type === 'ride') && dist < 14 && Math.random() < D.dodge * dt * 3) { I.dash = true; I.mx = sx * ai.str; I.mz = sz * ai.str; }
  return I;
}

/* ---------- rounds ---------- */
function pickFoe(el) { const o = ELS.filter((e) => e !== el); return o[(Math.random() * o.length) | 0]; }
function applyProg(f) { const s = Prog.stats(); f.maxHp = s.hp; f.hp = s.hp; f.flowMul = s.flow; f.dmgMul = s.dmg; f.dashMax = s.dash; f.dashCh = s.dash; f.stance = Prog.stance; }
function xpMul() { return M.net ? 1.2 : [0.6, 1, 1.5][G.diff] || 1; }
function startMatch(el) {
  M.net = null;
  clearField(); for (const f of [M.p, M.e]) if (f) W.scene.remove(f.av.root);
  M.p = new Fighter(true, el, LOOKS[el]); applyProg(M.p); const eo = pickFoe(el); M.e = new Fighter(false, eo, Object.assign({}, LOOKS[eo], { skin: '#6b4228' })); M.e.stance = (Math.random() * 4) | 0;
  M.wins = [0, 0]; M.round = 1; beginRound();
}
function startNetMatch(el, foeEl, host, opp) {
  clearField(); for (const f of [M.p, M.e]) if (f) W.scene.remove(f.av.root);
  M.net = { host, opp, sentKo: false, peerR: 0, sentR: 0, over: false }; M.p = new Fighter(true, el, LOOKS[el]); M.e = new Fighter(false, foeEl, Object.assign({}, LOOKS[foeEl], { skin: '#6b4228' }), true); applyProg(M.p); M.e.name = opp.name || 'OPPONENT';
  M.wins = [0, 0]; M.round = 1; beginRound();
}
function beginRound() {
  clearField(); const hs = M.net && !M.net.host ? -1 : 1; M.p.reset(-14 * hs, 0, Math.PI / 2 * hs); M.e.reset(14 * hs, 0, -Math.PI / 2 * hs); if (M.net) { M.net.sentKo = false; M.e.snap = null; M.e.tx = null; M.e.pfd = 0; } CAM.yaw = Math.PI / 2 * hs; CAM.pitch = 0.18; CAM.snap = true; M.roundT = CFG.roundTime; M.st = 'intro'; M.stT = 0; UI.banner('ROUND ' + M.round, 1.6);
}
function roundOver(winner) {
  M.st = 'ko'; M.stT = 0; M.winner = winner; if (winner >= 0) M.wins[winner]++; { const lv = Prog.add((winner === 0 ? 25 : winner === 1 ? 8 : 12) * xpMul()); if (lv) UI.levelUp(lv); }
  UI.banner(winner === 0 ? 'YOU WIN THE ROUND' : winner === 1 ? 'ROUND LOST' : 'DRAW', 2.4); Snd.play(winner === 0 ? 'win' : 'ko');
}
function updateMatch(dt) {
  M.stT += dt; const p = M.p, e = M.e;
  if (M.hitMark > 0) M.hitMark -= dt;
  const idle = { mx: 0, mz: 0, faceYaw: p.face, aimDir: V3(0, 0, 1), aimPt: V3(), fwdIntent: false };
  if (M.st === 'intro' && M.stT > 2.2) { M.st = 'fight'; M.stT = 0; UI.banner('FIGHT!', 0.9); Snd.play('ui'); }
  const PI_ = (M.st === 'fight') ? playerIntent() : Object.assign({}, idle, { faceYaw: CAM.yaw }); if (M.st !== 'fight') IN.clear();
  const net = M.net, EI = net ? null : ((M.st === 'fight') ? aiIntent(e, p, dt) : Object.assign({}, idle, { faceYaw: e.face }));
  p.update(dt, PI_, e); e.update(dt, EI, p);
  if (net) { Net.tick(dt); if (p.ko && !net.sentKo) { net.sentKo = true; Net.send({ t: 'ko' }); } }
  updateProjs(dt); updateSpires(dt); updateRuns(dt); updateStrips(dt); updateVorts(dt);
  if (M.st === 'fight') {
    M.roundT -= dt;
    if (p.ko || e.ko) roundOver(p.ko && e.ko ? -1 : (e.ko ? 0 : 1));
    else if (M.roundT <= 0) { if (!net) roundOver(p.hp === e.hp ? -1 : (p.hp > e.hp ? 0 : 1)); else if (net.host) { const w = p.hp === e.hp ? -1 : (p.hp > e.hp ? 0 : 1); Net.send({ t: 'tu', w }); roundOver(w); } }
  } else if (M.st === 'ko' && M.stT > 2.8) {
    if (M.wins[0] >= 2 || M.wins[1] >= 2) { M.st = 'over'; UI.matchOver(M.wins[0] >= 2); }
    else if (!net) { M.round++; beginRound(); }
    else { if (net.sentR < M.round) { net.sentR = M.round; Net.send({ t: 'next', r: M.round }); } if (net.peerR >= M.round || M.stT > 9) { M.round++; beginRound(); } }
  }
}
