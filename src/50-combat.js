/* ============ combat: fighters, abilities, projectiles, bot, match ============ */
const MODELS = {};
function getModel(def) { if (!MODELS[def.id]) MODELS[def.id] = new Model(def); return MODELS[def.id]; }
const M = { st: 'none', p: null, b: null, projs: [], timers: [], camYaw: 0, camR: 0, wins: [0, 0], round: 1, roundT: 0, introT: 0, koT: 0, bot: null, diff: 1, stats: null, fovK: 0, camLook: new THREE.Vector3(), camPos: new THREE.Vector3() };
const elName = (f) => f.def.el.toLowerCase();
const approach = (v, t, s) => (v < t ? Math.min(t, v + s) : Math.max(t, v - s));

/* ---------- projectiles ---------- */
let _pid = 1;
function spawnProj(o) {
  const p = Object.assign({ id: _pid++, vy: 0, r: 0.5, dmg: 8, life: 1.2, el: 'hit', col: '#fff', glow: null, home: 0, pierce: false, stun: 0.28, kb: 7, up: 0, big: false, sx: 0.4, sy: 0.4, sz: 0.4, low: false, hit: false, trail: 1 }, o);
  p.mesh = p.rock ? rockHold('boulder') : projMesh(p.col, p.glow || p.col, p.el); if (p.mesh) { p.mesh.scale.set(p.sx, p.sy, p.sz); if (p.mesh.userData.gl) p.mesh.userData.gl.scale.set(2 + p.r * 2.4, 2 + p.r * 2.4, 1); }
  M.projs.push(p); return p;
}
function updateProjs(dt) {
  for (let i = M.projs.length - 1; i >= 0; i--) {
    const p = M.projs[i], foe = p.owner === M.p ? M.b : M.p; let dead = false;
    if (p.home > 0 && !foe.ko) { const sp = Math.hypot(p.vx, p.vz), want = Math.atan2(foe.x - p.x, foe.z - p.z), cur = Math.atan2(p.vx, p.vz), a = cur + clamp(angDiff(cur, want), -p.home * dt, p.home * dt); p.vx = Math.sin(a) * sp; p.vz = Math.cos(a) * sp; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.life -= dt;
    if (p.mesh) { p.mesh.position.set(p.x, p.y, p.z); if (p.rock) { p.mesh.rotation.x += dt * 7; p.mesh.rotation.y += dt * 4; } else p.mesh.rotation.y = Math.atan2(p.vx, p.vz); const u = p.mesh.userData; if (u && u.rA && u.rA.visible) { u.rA.rotation.z += dt * 9; u.rB.rotation.x += dt * 12; } }
    if (p.trail && FX.add) fxTrail(p);
    if (!foe.ko && !p.hit) {
      const dx = foe.x - p.x, dz = foe.z - p.z, hr = p.r + PH.hitR, yOk = p.y > foe.y - 0.4 - p.r && p.y < foe.y + 2.0 + p.r && (!p.low || foe.y < 1.5);
      if (dx * dx + dz * dz < hr * hr && yOk) {
        const l = Math.hypot(p.vx, p.vz) || 1;
        if (foe.hurt(p.owner, p.dmg, p.vx / l * p.kb, p.vz / l * p.kb, { stun: p.stun, big: p.big, up: p.up, el: p.el, ptx: p.x, pty: p.y, ptz: p.z })) { fxHit(p.x, p.y, p.z, p.el, p.big); if (p.splash) fxRing(p.x, 0, p.z, 0.5, p.splash, 0.35, p.col, 0.8, true, true); if (!p.pierce) dead = true; p.hit = p.pierce; } else if (foe.iT > 0) { /* dodged: keep flying */ }
      }
    }
    if (p.life <= 0 || Math.hypot(p.x, p.z) > ARENA_R + 3 || p.y < -1) dead = true;
    if (dead) { if (p.mesh) { if (p.rock) rockBreak(p.mesh); else p.mesh.visible = false; } M.projs.splice(i, 1); }
  }
}
function clearProjs() { for (const p of M.projs) if (p.mesh) p.mesh.visible = false; M.projs.length = 0; M.timers.length = 0; }
function later(t, fn) { M.timers.push({ t, fn }); }
/* gun-game style aim: a player facing within ~35deg of the foe gets lock-on, otherwise abilities go where they are looking */
function lockAim(f) { const diff = Math.abs(angDiff(f.face, f.toFoe)); f.aimLock = !f.isP || diff < 0.6; if (f.aimLock) f.face = f.toFoe; }
function aimPoint(f, foe, rng) { return f.aimLock === false ? [f.x + Math.sin(f.face) * rng, f.z + Math.cos(f.face) * rng] : [foe.x + foe.vx * 0.3 * f.aimSkill, foe.z + foe.vz * 0.3 * f.aimSkill]; }
function aimDir(f, foe, speed, skill) {
  if (f.aimLock === false) return [Math.sin(f.face), Math.cos(f.face)];
  const dx = foe.x - f.x, dz = foe.z - f.z, d = Math.hypot(dx, dz), tt = d / speed * skill;
  let tx = foe.x + foe.vx * tt - f.x, tz = foe.z + foe.vz * tt - f.z; const l = Math.hypot(tx, tz) || 1; return [tx / l, tz / l];
}
function handOrigin(f, side) { const p = f.m.wp(side === 'l' ? 'hand_l' : 'hand_r'); if (!Number.isFinite(p.x + p.y + p.z)) return V3(f.x, f.y + 1.3, f.z); return p; }

/* ---------- abilities (kind -> behaviour) ---------- */
function mkSurge(el, o) {
  return { dur: o.dur || 1.25, fire: 0.22, anim: 'Spell_Simple_Shoot', speed: 0.5, pose: 'surge', snd: o.snd || 'gale',
    tick(f, foe, dt, a) {
      if (a.t < 0.2 || a.t > a.dur - 0.12) return;
      const l = handOrigin(f, 'l'), r = handOrigin(f, 'r'), mx = (l.x + r.x) / 2, my = (l.y + r.y) / 2, mz = (l.z + r.z) / 2, [dx, dz] = aimDir(f, foe, 40, 0.25);
      fxSurge(el, mx, my, mz, dx, dz, o.len); R.shake = Math.max(R.shake, 0.12);
      a.hk = (a.hk || 0) - dt; const last = a.t > a.dur - 0.3 && !a.fin;
      if (a.hk <= 0 || last) {
        a.hk = 0.17; const rx = foe.x - mx, rz = foe.z - mz, sd = rx * dx + rz * dz, lat = Math.abs(rx * -dz + rz * dx);
        if (!foe.ko && sd > 0.4 && sd < o.len + 1 && lat < 1.0 + sd * 0.1 && Math.abs(foe.y - f.y) < 2.6) {
          if (last) { a.fin = true; foe.hurt(f, o.fin, dx * o.kb * 1.7, dz * o.kb * 1.7, { stun: 0.6, big: true, up: 5, el }); fxHit(foe.x, foe.y + 1, foe.z, el, true); R.shake = Math.max(R.shake, 0.6); G.hitstop = Math.max(G.hitstop, 0.05); }
          else { foe.hurt(f, o.dmg, dx * o.kb, dz * o.kb, { stun: 0.2, el }); fxHit(foe.x, foe.y + 1, foe.z, el, false); }
        }
      }
    } };
}
/* ---- attack button chain: intense elemental strike -> elemental ball -> big finisher ---- */
const ATK_KINDS = ['atkstrike', 'atkball', 'atkbig'];
function elStrike(f, foe, big) {
  const el = elName(f), [dx, dz] = aimDir(f, foe, 34, f.aimSkill), o = handOrigin(f, 'r'), cols = { fire: ['#fff0b8', '#ff7a1a'], water: ['#2a9fff', '#9fe3ff'], wind: ['#ffffff', '#d9c8ff'] };
  if (el === 'earth') {
    const n = big ? 6 : 4; let hit = false;
    for (let i = 0; i < n; i++) {
      const dist = 2.1 + i * 1.5, sx = f.x + dx * dist + rnd2(-0.3, 0.3), sz = f.z + dz * dist + rnd2(-0.3, 0.3);
      fxSpike(sx, sz, 2.4 + Math.random() * 1.4 + i * 0.15, 1.0 + Math.random() * 0.5, i * 0.045, 0.4, { tx: -dz, tz: dx });
      later(i * 0.045 + 0.08, () => { const t = f === M.p ? M.b : M.p; if (!hit && !t.ko && Math.hypot(t.x - sx, t.z - sz) < 1.9 && t.y < 1.9) { hit = true; t.hurt(f, big ? 14 : 9, dx * (big ? 9 : 6), dz * (big ? 9 : 6), { stun: big ? 0.7 : 0.4, big: true, up: big ? 8 : 5, el: 'earth' }); fxHit(t.x, t.y + 1, t.z, 'earth', true); G.hitstop = Math.max(G.hitstop, 0.05); } });
    }
    fxCrater(f.x + dx * 4, f.z + dz * 4, 3.4, '#0a0806'); fxRockBurst(f.x + dx * 2, 0.1, f.z + dz * 2, 8, 6, 0.4, 0.8, 4); R.shake = Math.max(R.shake, big ? 0.7 : 0.4); return;
  }
  const c = cols[el] || cols.fire;
  spawnProj({ owner: f, x: o.x + dx * 0.5, y: o.y, z: o.z + dz * 0.5, vx: dx * 38, vz: dz * 38, r: big ? 2.0 : 1.5, dmg: big ? 14 : 8, life: big ? 0.42 : 0.34, el, col: c[0], glow: c[1], sx: 0.05, sy: 0.05, sz: 0.05, kb: big ? 12 : 8, stun: big ? 0.6 : 0.3, up: big ? 6 : 2, big: true, strike: true });
  fxExplode(el, o.x + dx * 0.6, o.y, o.z + dz * 0.6, big ? 0.7 : 0.5); R.shake = Math.max(R.shake, big ? 0.5 : 0.25);
}
function elBall(f, foe) {
  const el = elName(f), [dx, dz] = aimDir(f, foe, 26, f.aimSkill), o = handOrigin(f, 'r'), sp = 27;
  const P = { fire: { col: '#fff0b8', glow: '#ff7a1a', s: 0.85 }, water: { col: '#2a9fff', glow: '#9fe3ff', s: 0.95 }, wind: { col: '#ffffff', glow: '#d9c8ff', s: 0.8 }, earth: { col: '#7c8088', glow: '#7c8088', s: 1.3 } }[el] || { col: '#fff', glow: '#fff', s: 0.8 };
  spawnProj({ owner: f, x: o.x + dx * 0.5, y: o.y, z: o.z + dz * 0.5, vx: dx * sp, vz: dz * sp, r: 1.0, dmg: 12, life: 1.3, el, rock: el === 'earth', col: P.col, glow: P.glow, sx: P.s, sy: P.s * (el === 'earth' ? 0.85 : 1), sz: P.s, kb: 9, stun: 0.4, big: true, splash: 4, home: el === 'water' ? 1.2 : 0 });
  fxExplode(el, o.x + dx * 0.6, o.y, o.z + dz * 0.6, 0.5); R.shake = Math.max(R.shake, 0.2);
}
const ABIL = {
  atkstrike: { dur: 0.5, fire: 0.14, anim: 'Punch_Cross', speed: 1.7, snd: 'swing', fire(f, foe) { elStrike(f, foe, false); } },
  atkball: { dur: 0.62, fire: 0.2, anim: 'Spell_Simple_Shoot', speed: 1.1, snd: 'zap', fire(f, foe) { elBall(f, foe); } },
  atkbig: { dur: 0.78, fire: 0.27, anim: 'Punch_Cross', speed: 1.15, snd: 'whoosh', fire(f, foe) { elStrike(f, foe, true); } },
  flamesurge: mkSurge('fire', { len: 13, dmg: 3.2, fin: 9, kb: 5, snd: 'zap' }),
  watersurge: mkSurge('water', { len: 14, dmg: 3, fin: 9, kb: 6, snd: 'gale' }),
  windsurge: mkSurge('wind', { len: 14, dmg: 2.6, fin: 8, kb: 7, snd: 'gale' }),
  airswipe: { dur: 0.5, fire: 0.16, anim: 'Jump_Loop', speed: 1, pose: 'kick', snd: 'whoosh', keepV: true,
    tick(f, foe, dt, a) { f.m.spin = clamp(a.t / 0.42, 0, 1) * TAU; },
    fire(f, foe) { const el = elName(f), [dx, dz] = aimDir(f, foe, 26, f.aimSkill), o = f.m.wp('foot_r'), y = Math.max(0.9, (Number.isFinite(o.y) ? o.y : f.y + 1) + 0.2);
      spawnProj({ owner: f, x: f.x + dx * 0.8, y, z: f.z + dz * 0.8, vx: dx * 24, vz: dz * 24, r: 1.7, dmg: 10, life: 0.8, el, col: '#ffffff', glow: '#ffffff', sx: 0.05, sy: 0.05, sz: 0.05, kb: 9, pierce: true, stun: 0.35, up: 3, cres: true, big: true }); R.shake = Math.max(R.shake, 0.2); },
    end(f) { f.m.spin = 0; } },
  bolt: { dur: 0.5, fire: 0.2, anim: 'Spell_Simple_Shoot', speed: 1.05, snd: 'zap',
    fire(f, foe) { const o = handOrigin(f, 'r'), [dx, dz] = aimDir(f, foe, 36, f.aimSkill); spawnProj({ owner: f, x: o.x, y: o.y, z: o.z, vx: dx * 30, vz: dz * 30, r: 0.55, dmg: 14, life: 1.1, el: 'fire', col: '#fff0b8', glow: '#ff7a1a', sx: 0.38, sy: 0.38, sz: 0.38, kb: 6, stun: 0.3, big: true }); fxFlame(o.x, o.y, o.z, 10, 0.2, dx * 4, 1, dz * 4, 0.9, 0.4); fxEl('hit', o.x, o.y, o.z, 6, 5, 1, 0.3, 0.2); } },
  strike: { dur: 0.85, fire: 0.3, anim: 'Spell_Simple_Enter', speed: 1.0, pose: 'skyup', snd: 'charge',
    fire(f, foe) {
      const [ax, az] = aimPoint(f, foe, 11), tx = ax, tz = az, R_ = 3.4;
      fxRing(tx, 0, tz, R_, R_ + 0.1, 1.0, '#ff9a3c', 0.9, false); fxRing(tx, 0, tz, 0.3, R_, 1.0, '#ffd27a', 0.9, true, true); Snd.play('charge');
      for (let i = 0; i < 14; i++) later(i * 0.07, () => fxFlame(tx + Math.cos(i / 14 * TAU) * R_, 0.1, tz + Math.sin(i / 14 * TAU) * R_, 4, 0.18, 0, 2.8, 0, 1.0, 0.5));
      for (let i = 0; i < 22; i++) later(0.85 + i * 0.026, () => fxFirePillar(tx, tz, R_));
      later(0.9, () => {
        fxBolt(tx, tz, 34); fxEl('lightning', tx, 0.3, tz, 30, 12, 5, 0.8, 0.4); fxFireBlast(tx, tz, R_); Snd.play('thunder'); R.shake = Math.max(R.shake, 1.1); G.hitstop = Math.max(G.hitstop, 0.07);
        const t = f === M.p ? M.b : M.p; if (!t.ko && Math.hypot(t.x - tx, t.z - tz) < R_ + 0.7 && t.y < 2.4) { const l = Math.hypot(t.x - tx, t.z - tz) || 1; t.hurt(f, 24, (t.x - tx) / l * 10, (t.z - tz) / l * 10, { stun: 0.7, big: true, up: 8, el: 'fire' }); }
      });
    } },
  charge: { dur: 0.55, fire: 0.0, anim: 'Sprint_Loop', speed: 1.8, pose: 'dash', snd: 'whoosh', keepV: true,
    start(f) { f.act.dirx = Math.sin(f.face); f.act.dirz = Math.cos(f.face); f.iT = Math.max(f.iT, 0.15); },
    tick(f, foe, dt, a) {
      if (a.t < 0.42) { const sp = 27; f.vx = a.dirx * sp; f.vz = a.dirz * sp; fxFlame(f.x - a.dirx * 0.5, f.y + 0.9, f.z - a.dirz * 0.5, 5, 0.38, -a.dirx * 5, 0.4, -a.dirz * 5, 1.25, 0.5); if (Math.random() < 0.35) fxEl('lightning', f.x, f.y + 0.9, f.z, 2, 3, 0, 0.35, 0.25); } else { f.vx *= 0.8; f.vz *= 0.8; }
      if (!a.hit && a.t < 0.45 && !foe.ko && Math.hypot(foe.x - f.x, foe.z - f.z) < 1.7 && Math.abs(foe.y - f.y) < 1.6) { a.hit = true; foe.hurt(f, 13, a.dirx * 11, a.dirz * 11, { stun: 0.45, big: true, up: 3, el: 'fire' }); fxHit(foe.x, foe.y + 1, foe.z, 'fire', true); a.t = Math.max(a.t, 0.42); }
    } },
  gale: { dur: 0.45, fire: 0.17, anim: 'Spell_Simple_Shoot', speed: 1.2, snd: 'gale',
    fire(f, foe) { const o = handOrigin(f, 'r'), [dx, dz] = aimDir(f, foe, 32, f.aimSkill); spawnProj({ owner: f, x: o.x, y: Math.max(0.9, o.y - 0.2), z: o.z, vx: dx * 32, vz: dz * 32, r: 0.65, dmg: 11, life: 1.0, el: 'wind', col: '#c9b0ff', glow: '#ffffff', sx: 1.3, sy: 0.12, sz: 0.5, kb: 8, pierce: true, stun: 0.25 }); fxEl('wind', o.x, o.y, o.z, 12, 6, 0, 0.5, 0.35); } },
  cyclone: { dur: 1.7, fire: 99, anim: 'Jump_Loop', speed: 1.4, pose: 'twirl', snd: 'whirl', noGrav: true, keepV: true,
    start(f) { f.act.tk = 0; f.vy = 4.5; },
    tick(f, foe, dt, a) {
      f.m.spin = (f.m.spin || 0) + dt * 17; f.vy = approach(f.vy, a.t < 1.5 ? (f.y < 1.3 ? 3 : 0) : -6, 30 * dt);
      const steer = f.inp && (Math.abs(f.inp.mx) + Math.abs(f.inp.mz)) > 0.1; const dx = foe.x - f.x, dz = foe.z - f.z, d = Math.hypot(dx, dz) || 1;
      if (steer) { f.vx = damp(f.vx, f.inp.mx * 5, 4, dt); f.vz = damp(f.vz, f.inp.mz * 5, 4, dt); } else { f.vx = damp(f.vx, dx / d * 3.5, 3, dt); f.vz = damp(f.vz, dz / d * 3.5, 3, dt); }
      fxWind(f.x, f.y + Math.random() * 2.3, f.z, 6, 0.9 + Math.random() * 2, 12, 0.9, 1.0, 0.7); if (Math.random() < 0.5) fxDust(f.x + rnd2(-2.5, 2.5), f.z + rnd2(-2.5, 2.5), 1, 3);
      a.tk -= dt; if (a.tk <= 0 && a.t < 1.5) { a.tk = 0.22; fxRing(f.x, f.y + 0.1, f.z, 0.6, 3.6, 0.35, '#d9c8ff', 0.7, true, true); if (!foe.ko && d < 3.6 && Math.abs(foe.y - f.y) < 2.2) { foe.hurt(f, 4, -dx / d * 2, -dz / d * 2, { stun: 0.12, el: 'wind', pull: true }); } }
      if (!foe.ko && d < 8 && d > 1.2 && a.t < 1.5) { foe.vx += -dx / d * 14 * dt * (d < 4 ? 1 : 0.6); foe.vz += -dz / d * 14 * dt * (d < 4 ? 1 : 0.6); }
      if (a.t > 1.55 && !a.burst) { a.burst = true; fxRing(f.x, f.y, f.z, 0.5, 6, 0.4, '#fff', 0.9, true, true); fxEl('wind', f.x, f.y + 1, f.z, 30, 12, 2, 0.6, 0.5); Snd.play('gale'); if (!foe.ko && d < 4.6) foe.hurt(f, 9, dx / d * 13, dz / d * 13, { stun: 0.5, big: true, up: 5, el: 'wind' }); }
    },
    end(f) { f.m.spin = 0; } },
  windkick: { dur: 0.75, fire: 0.0, anim: 'Jump_Loop', speed: 1.0, pose: 'kick', snd: 'whoosh', keepV: true, noGrav: true,
    start(f) { f.act.dirx = Math.sin(f.face); f.act.dirz = Math.cos(f.face); f.vy = 5; fxRing(f.x, f.y + 0.1, f.z, 0.3, 2.4, 0.4, '#e8dcff', 0.8, true, true); fxEl('wind', f.x, f.y + 0.2, f.z, 20, 8, 1, 0.5, 0.45); },
    tick(f, foe, dt, a) {
      if (a.t < 0.45) { f.vx = a.dirx * 21; f.vz = a.dirz * 21; f.vy = approach(f.vy, a.t < 0.18 ? 4 : -1, 40 * dt); fxEl('wind', f.x, f.y + 0.3, f.z, 3, 2, 0, 0.5, 0.35); fxEl('wind', f.x, f.y + 0.9, f.z, 1, 2, 0, 0.7, 0.35); } else { f.vx *= 0.9; f.vz *= 0.9; f.vy = approach(f.vy, -9, 40 * dt); }
      if (!a.hit && a.t < 0.5 && !foe.ko && Math.hypot(foe.x - f.x, foe.z - f.z) < 2.1 && Math.abs(foe.y - f.y) < 1.8) { a.hit = true; foe.hurt(f, 13, a.dirx * 12, a.dirz * 12, { stun: 0.45, big: true, up: 4, el: 'wind' }); fxHit(foe.x, foe.y + 1, foe.z, 'wind', true); a.t = 0.5; f.vx *= 0.2; f.vz *= 0.2; f.vy = 4; }
    } },
  orb: { dur: 0.55, fire: 0.24, anim: 'Spell_Simple_Shoot', speed: 0.95, snd: 'water',
    fire(f, foe) { const o = handOrigin(f, 'r'), [dx, dz] = aimDir(f, foe, 17, f.aimSkill * 0.6); spawnProj({ owner: f, x: o.x, y: o.y, z: o.z, vx: dx * 17, vz: dz * 17, r: 0.8, dmg: 13, life: 2.3, el: 'water', col: '#38b6ff', glow: '#9fe3ff', sx: 0.85, sy: 0.85, sz: 0.85, home: 1.7, kb: 8, stun: 0.35, big: true, splash: 3 }); fxEl('water', o.x, o.y, o.z, 14, 5, 2, 0.5, 0.4); } },
  wave: { dur: 0.85, fire: 0.32, anim: 'Spell_Simple_Enter', speed: 0.9, pose: 'overhead', snd: 'water',
    fire(f, foe) {
      const dx = Math.sin(f.face), dz = Math.cos(f.face); fxRing(f.x, 0, f.z, 0.5, 4, 0.4, '#9fe3ff', 0.8, true, true);
      spawnProj({ owner: f, x: f.x + dx * 1.5, y: 0.9, z: f.z + dz * 1.5, vx: dx * 15, vz: dz * 15, r: 2.7, dmg: 17, life: 1.9, el: 'water', col: '#2f8fe0', glow: '#9fe3ff', sx: 3.0, sy: 0.85, sz: 0.9, kb: 13, stun: 0.55, big: true, pierce: true, low: true, up: 3, wave: true });
      for (let i = 0; i < 24; i++) later(i * 0.07, () => { const pr = M.projs.find((q) => q.kind === 'wavefx'); });
    } },
  spring: { dur: 0.9, fire: 0.3, anim: 'Spell_Simple_Enter', speed: 0.9, pose: 'spring', snd: 'heal',
    fire(f) { f.springT = 4; f.healLeft = 22; fxRing(f.x, 0, f.z, 0.5, 3.2, 0.7, '#9fe3ff', 0.85, true, true); fxWater(f.x, 0.2, f.z, 36, 2.5, 7, 0.3, 1.1); } },
  rockhurl: { dur: 0.75, fire: 0.42, anim: 'Spell_Simple_Shoot', speed: 0.85, snd: 'metal',
    start(f) { const dx = Math.sin(f.face), dz = Math.cos(f.face); f.act.rx = f.x + dx * 1.7; f.act.rz = f.z + dz * 1.7; f.act.rock = rockHold('boulder'); fxRockBurst(f.act.rx, 0.1, f.act.rz, 14, 5, 0.4, 0.8, 4); R.shake = Math.max(R.shake, 0.25); },
    tick(f, foe, dt, a) { const r = a.rock; if (!r) return; const u = clamp(a.t / 0.4, 0, 1), e = 1 - Math.pow(1 - u, 3); r.position.set(a.rx, 0.2 + e * 1.35 + Math.sin(a.t * 9) * 0.03, a.rz); r.scale.set(1.5, 1.3, 1.5).multiplyScalar(0.35 + 0.65 * e); r.rotation.y += dt * 2.2; r.rotation.x = Math.sin(a.t * 5) * 0.25; if (Math.random() < 0.6) fxRockBurst(a.rx, 0.2, a.rz, 1, 1.5, 0.18, 0.5, 1); },
    fire(f, foe, a) { const [dx, dz] = aimDir(f, foe, 26, f.aimSkill), r = a.rock, ox = r ? r.position.x : f.x, oy = r ? r.position.y : 1.4, oz = r ? r.position.z : f.z; if (r) { rockPut(r); a.rock = null; }
      spawnProj({ owner: f, x: ox, y: oy, z: oz, vx: dx * 26, vz: dz * 26, r: 1.1, dmg: 15, life: 1.2, el: 'earth', rock: true, sx: 1.35, sy: 1.15, sz: 1.35, kb: 9, stun: 0.4, big: true, splash: 2.6 }); fxRockBurst(ox, oy, oz, 10, 6, 0.3, 0.6, 2); },
    end(f) { if (f.act && f.act.rock) { rockBreak(f.act.rock); f.act.rock = null; } } },
  quake: { dur: 0.95, fire: 0.34, anim: 'Spell_Simple_Enter', speed: 0.95, pose: 'overhead', snd: 'whoosh',
    fire(f, foe) {
      const [ex0, ez0] = aimPoint(f, foe, 12), tx = ex0 - f.x, tz = ez0 - f.z, d = Math.hypot(tx, tz) || 1, dx = tx / d, dz = tz / d, len = clamp(d, 6, 17), n = Math.ceil(len / 1.35); let hit = false;
      const ex = f.x + dx * len, ez = f.z + dz * len;
      for (let i = 0; i < n; i++) {
        const dist = 1.5 + i * 1.35, delay = i * 0.05, sx = f.x + dx * dist - dz * rnd2(-0.8, 0.8), sz = f.z + dz * dist + dx * rnd2(-0.8, 0.8), h = 2.4 + Math.random() * 1.8 + i * 0.12, w = 0.95 + Math.random() * 0.6;
        fxSpike(sx, sz, h, w, delay, 0.5, { tx: -dz, tz: dx });
        later(delay + 0.08, () => { const t = f === M.p ? M.b : M.p; if (!hit && !t.ko && Math.hypot(t.x - sx, t.z - sz) < 1.6 && t.y < 1.8) { hit = true; t.hurt(f, 16, dx * 6, dz * 6, { stun: 0.8, big: true, up: 8, el: 'earth' }); fxHit(t.x, t.y + 1, t.z, 'earth', true); R.shake = Math.max(R.shake, 0.7); G.hitstop = Math.max(G.hitstop, 0.05); } });
      }
      // finale: the ground bursts open where you aimed
      later(n * 0.05 + 0.1, () => {
        for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, rr = k ? 1.5 : 0; fxSpike(ex + Math.cos(a) * rr, ez + Math.sin(a) * rr, k ? 3.2 + Math.random() * 1.5 : 5.4, k ? 1.0 : 1.7, k * 0.02, 0.5, { tx: Math.cos(a), tz: Math.sin(a) }); }
        fxRockBurst(ex, 0.1, ez, 36, 12, 0.6, 1.1, 10); fxCrater(ex, ez, 5, '#0a0806'); fxCrater(f.x + dx * len * 0.5, f.z + dz * len * 0.5, 3, '#0a0806'); fxRing(ex, 0, ez, 0.4, 5.5, 0.5, '#c9b99a', 0.8, true, true); R.shake = Math.max(R.shake, 0.9); Snd.play('slam');
        const t = f === M.p ? M.b : M.p; if (!hit && !t.ko && Math.hypot(t.x - ex, t.z - ez) < 2.8 && t.y < 2) { hit = true; t.hurt(f, 14, dx * 5, dz * 5, { stun: 0.9, big: true, up: 11, el: 'earth' }); fxHit(t.x, t.y + 1, t.z, 'earth', true); G.hitstop = Math.max(G.hitstop, 0.06); }
      });
      Snd.play('slam'); R.shake = Math.max(R.shake, 0.3);
    } },
  rocksurf: { dur: 0.85, fire: 0.0, anim: 'Idle_Loop', speed: 1, snd: 'whoosh', keepV: true,
    start(f) { f.act.dirx = Math.sin(f.face); f.act.dirz = Math.cos(f.face); f.iT = Math.max(f.iT, 0.15); const s = f.act.slab = rockHold('boulder'); if (s) { s.scale.set(1.25, 0.26, 0.95); s.position.set(f.x, -0.4, f.z); } fxRockBurst(f.x, 0.1, f.z, 16, 6, 0.4, 0.8, 5); R.shake = Math.max(R.shake, 0.3); },
    tick(f, foe, dt, a) {
      if (a.t < 0.62) { f.vx = a.dirx * 23; f.vz = a.dirz * 23; } else { f.vx *= 0.85; f.vz *= 0.85; }
      const s = a.slab, u = clamp(a.t / 0.12, 0, 1); if (s) { s.position.set(f.x, f.y - 0.2 - (1 - u) * 0.5, f.z); s.rotation.set(0, f.face, 0); }
      if (a.t < 0.66) { fxRockBurst(f.x - a.dirx * 0.8, 0.1, f.z - a.dirz * 0.8, 1, 3, 0.3, 0.5, 2.5); if (Math.random() < 0.6) FX.nrm.emit(f.x - a.dirx * 0.6, 0.2, f.z - a.dirz * 0.6, -a.dirx * 2, 0.8, -a.dirz * 2, 0.6, 0.4, 1.3, 0.55, 0.47, 0.36, 0.4, -0.2, 2, 4); }
      if (!a.hit && a.t < 0.66 && !foe.ko && Math.hypot(foe.x - f.x, foe.z - f.z) < 1.9 && Math.abs(foe.y - f.y) < 1.6) { a.hit = true; foe.hurt(f, 15, a.dirx * 12, a.dirz * 12, { stun: 0.5, big: true, up: 4, el: 'earth' }); fxHit(foe.x, foe.y + 1, foe.z, 'earth', true); a.t = Math.max(a.t, 0.62); }
    },
    end(f) { if (f.act && f.act.slab) { rockBreak(f.act.slab); f.act.slab = null; } } },
};
const MELEE = {
  fist: [
    { anim: 'Punch_Jab', speed: 2.5, dur: 0.34, fire: 0.12, dmg: 6, rng: 2.3, kb: 5, stun: 0.22, snd: 'swing' },
    { anim: 'Punch_Cross', speed: 2.5, dur: 0.37, fire: 0.14, dmg: 6, rng: 2.4, kb: 6, stun: 0.24, snd: 'swing' },
    { anim: 'Jump_Loop', speed: 1.4, dur: 0.52, fire: 0.2, dmg: 9, rng: 2.7, kb: 11, stun: 0.42, up: 2.5, pose: 'kick', spin: true, snd: 'whoosh', big: true },
  ],
  sword: [
    { anim: 'Sword_Attack', speed: 3.3, dur: 0.46, fire: 0.17, dmg: 8, rng: 3.0, kb: 6, stun: 0.24, snd: 'swing' },
    { anim: 'Sword_Attack', speed: 3.5, dur: 0.44, fire: 0.16, dmg: 8, rng: 3.0, kb: 7, stun: 0.25, snd: 'swing', start: 0.05 },
    { anim: 'Sword_Attack', speed: 2.5, dur: 0.62, fire: 0.25, dmg: 13, rng: 3.2, kb: 12, stun: 0.45, up: 2, snd: 'whoosh', big: true },
  ],
};

/* ---------- fighter ---------- */
class Fighter {
  constructor(def, isPlayer) { this.def = def; this.isP = isPlayer; this.m = getModel(def); this.maxHp = def.hp; this.aimSkill = 0.6; this.inp = null; this.reset(0, 0, 0); R.scene.add(this.m.root, this.m.blob); }
  reset(x, z, face) {
    if (this.gRocks) glideRocksRelease(this);
    Object.assign(this, { x, z, y: 0, vx: 0, vz: 0, vy: 0, face, hp: this.maxHp, ghost: this.maxHp, grounded: true, airJ: this.def.airJumps, gliding: false, act: null, stun: 0, iT: 0, rollCd: 0, cds: [1.2, 1.2, 1.2], swipeCd: 0, aimLock: true, armorT: 0, springT: 0, healLeft: 0, ko: false, combo: 0, comboT: 0, queued: false, landT: 0, jumpHeld: false, auraT: 0, dist: 9, toFoe: 0, hitsIn: 0, won: false });
    const m = this.m; m.spin = 0; m.flash = 0; m.setPose(null); m.poseW = 0; m.lean = 0; m.cur = ''; m.play('Idle_Loop', { fade: 0 }); m.root.visible = true; m.blob.visible = true; this.syncVisual();
  }
  syncVisual() { const m = this.m; m.root.position.set(this.x, this.y, this.z); m.root.rotation.y = this.face + (m.spin || 0); m.blob.position.set(this.x, 0.04, this.z); const s = 1.5 / (1 + this.y * 0.35); m.blob.scale.set(s, s, 1); }
  tryJump() {
    if (this.grounded) { this.vy = PH.jumpV; this.grounded = false; this.landT = 0; this.m.play('Jump_Start', { once: true, speed: 1.9, fade: 0.08 }); fxDust(this.x, this.z, 6, 3); Snd.play('jump'); }
    else if (this.airJ > 0) { this.airJ--; this.vy = PH.airJumpV; this.gliding = false; this.m.play('Jump_Start', { once: true, speed: 2.2, fade: 0.06, restart: true }); fxRing(this.x, this.y + 0.05, this.z, 0.3, 1.8, 0.35, '#' + new THREE.Color(this.def.col).getHexString(), 0.8, true, true); fxEl(elName(this), this.x, this.y + 0.2, this.z, 12, 4, 1, 0.4, 0.4); Snd.play('jump'); }
  }
  startRoll(inp) {
    let dx = inp.mx, dz = inp.mz; const l = Math.hypot(dx, dz); if (l < 0.2) { dx = Math.sin(this.face); dz = Math.cos(this.face); } else { dx /= l; dz /= l; }
    this.act = { type: 'roll', t: 0, dur: PH.rollT, dx, dz }; this.rollCd = PH.rollCd; this.iT = PH.iFrames; this.gliding = false; this.face = Math.atan2(dx, dz);
    this.m.play('Roll', { once: true, speed: 1.47 / PH.rollT, fade: 0.05 }); this.m.setPose(null); fxDust(this.x, this.z, 8, 4); Snd.play('roll');
  }
  startAttack(foe) {
    this.gliding = false; const s = 'fist';
    if (!this.grounded && this.y > 0.5 && this.swipeCd <= 0) { this.swipeCd = 0.85; lockAim(this); this.act = { type: 'ab', i: -1, kind: 'airswipe', A: ABIL.airswipe, t: 0, dur: ABIL.airswipe.dur, fire: ABIL.airswipe.fire, fired: false, noGrav: false, keepV: true }; this.m.play('Jump_Loop', { restart: true }); this.m.setPose('kick'); Snd.play('whoosh'); return; }
    if (!this.grounded && this.y > 0.9) { this.act = { type: 'dive', t: 0, dur: 2, noGrav: true, keepV: true }; this.vy = -24; this.m.play('Jump_Loop', {}); this.m.setPose('kick'); Snd.play('whoosh'); return; }
    this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0; this.comboT = 1.2; lockAim(this);
    const kind = ATK_KINDS[this.combo], A = ABIL[kind]; this.act = { type: 'ab', i: -1, kind, A, t: 0, dur: A.dur, fire: A.fire, fired: false, noGrav: false, keepV: false };
    this.m.play(A.anim, { speed: A.speed, once: true, fade: 0.05, restart: true }); this.m.setPose(A.pose || null); Snd.play(A.snd);
  }
  startAbility(i, foe) {
    const ab = this.def.abil[i], A = ABIL[ab.kind], k = this.armorT > 0 ? 1.2 : 1; if (!A) return;
    this.cds[i] = ab.cd; this.gliding = false; lockAim(this);
    this.act = { type: 'ab', i, kind: ab.kind, A, t: 0, dur: A.dur / k, fire: A.fire / k, fired: false, noGrav: !!A.noGrav, keepV: !!A.keepV };
    this.m.play(A.anim, { speed: (A.speed || 1) * k, once: A.anim.startsWith('Spell') || A.anim === 'Sword_Attack', fade: 0.06, restart: true }); this.m.setPose(A.pose || null);
    if (A.start) A.start(this, foe); Snd.play(A.snd || 'whoosh');
  }
  hurt(src, dmg, kx, kz, o = {}) {
    if (this.ko || this.iT > 0 || M.st !== 'fight') return false;
    let d = dmg * src.def.dmg * (this.armorT > 0 ? 0.5 : 1) * (this.springT > 0 ? 0.65 : 1); d = Math.max(1, Math.round(d));
    this.hp = Math.max(0, this.hp - d); const sa = this.armorT > 0, kb = sa ? 0.35 : 1;
    this.vx += kx * kb; this.vz += kz * kb; if (o.up && !sa) { this.vy = Math.max(this.vy, o.up); this.grounded = false; }
    const stun = sa ? 0 : (o.stun == null ? 0.28 : o.stun);
    if (stun > 0.1) { if (this.act && this.act.A && this.act.A.end) this.act.A.end(this); this.act = { type: 'hit', t: 0, dur: stun }; this.gliding = false; this.m.spin = 0; this.m.setPose(null); this.m.play('Hit_Chest', { once: true, speed: 1.3, fade: 0.04, restart: true }); }
    this.m.flash = 0.2; const big = !!o.big;
    fxHit(o.ptx != null ? o.ptx : this.x, o.pty != null ? o.pty : this.y + 1.2, o.ptz != null ? o.ptz : this.z, o.el, big);
    dmgNum(this.x, this.y + 2.1, this.z, '-' + d, big ? 'big' : (src === M.p ? 'mine' : 'theirs')); Snd.play(big ? 'hitbig' : 'hit');
    G.hitstop = Math.max(G.hitstop, big ? 0.085 : 0.045); R.shake = Math.max(R.shake, big ? 0.5 : 0.22);
    if (this.isP && SAVE.set.haptic && navigator.vibrate) { try { navigator.vibrate(big ? 28 : 12); } catch (e) { /* ignore */ } }
    M.stats && (src === M.p ? (M.stats.dealt += d) : (M.stats.taken += d));
    if (this.hp <= 0) this.die(src); return true;
  }
  die(src) {
    this.ko = true; if (this.act && this.act.A && this.act.A.end) this.act.A.end(this); this.act = null; this.gliding = false; this.m.spin = 0; this.m.setPose(null); this.vy = Math.max(this.vy, 4); this.grounded = false;
    this.m.play('Death01', { once: true, speed: 1.25, fade: 0.05, restart: true }); Snd.play('ko'); fxEl('hit', this.x, this.y + 1.2, this.z, 30, 10, 3, 0.6, 0.6);
  }
  update(dt, foe, inp) {
    const m = this.m; this.inp = inp;
    for (let i = 0; i < 3; i++) if (this.cds[i] > 0) this.cds[i] -= dt;
    if (this.swipeCd > 0) this.swipeCd -= dt; if (this.rollCd > 0) this.rollCd -= dt; if (this.iT > 0) this.iT -= dt; if (this.armorT > 0) this.armorT -= dt; if (this.comboT > 0) this.comboT -= dt; if (this.landT > 0) this.landT -= dt;
    if (this.springT > 0) { this.springT -= dt; const h = Math.min(this.healLeft, 5.5 * dt); this.hp = Math.min(this.maxHp, this.hp + h); this.healLeft -= h; if (Math.random() < 0.5) fxEl('water', this.x + rnd(-0.5, 0.5), this.y + rnd(0, 1.8), this.z + rnd(-0.5, 0.5), 1, 0.5, 2.5, 0.35, 0.6); }
    this.ghost = this.ghost > this.hp ? Math.max(this.hp, this.ghost - 22 * dt) : this.hp;
    if (!Number.isFinite(this.x + this.z + this.y)) { this.x = this.z = this.y = 0; this.vx = this.vz = this.vy = 0; }
    const dx = foe.x - this.x, dz = foe.z - this.z; this.dist = Math.hypot(dx, dz); this.toFoe = Math.atan2(dx, dz);
    if (this.ko) { this.vx = damp(this.vx, 0, 4, dt); this.vz = damp(this.vz, 0, 4, dt); } else if (this.act) this.actTick(dt, foe, inp); else this.free(dt, foe, inp);
    this.physics(dt); this.visual(dt);
  }
  free(dt, foe, inp) {
    const d = this.def, m = this.m;
    if (inp) {
      if (inp.roll && this.rollCd <= 0 && this.grounded) { this.startRoll(inp); return; }
      for (let i = 0; i < 3; i++) if (inp.ab[i] && this.cds[i] <= 0) { this.startAbility(i, foe); return; }
      if (inp.atk) { this.startAttack(foe); if (this.act) return; }
      if (inp.jump) this.tryJump();
    }
    const held = !!(inp && inp.jumpHeld);
    this.gliding = !this.grounded && held && this.vy <= 1.2 && this.y > 0.5;
    let mx = inp ? inp.mx : 0, mz = inp ? inp.mz : 0; const mag = Math.min(1, Math.hypot(mx, mz));
    if (mag > 0.01) { mx /= Math.hypot(mx, mz); mz /= Math.hypot(mx * 0 + mx, mz) || 1; }
    let tx = 0, tz = 0, acc = PH.accel;
    if (this.gliding) { const gs = PH.glideSpeed * (0.8 + 0.2 * d.glideK); if (mag > 0.15) { tx = mx * gs; tz = mz * gs; } else { tx = Math.sin(this.face) * gs * 0.85; tz = Math.cos(this.face) * gs * 0.85; } acc = 22 * (0.7 + 0.3 * d.glideK); }
    else if (this.grounded) { const sp = (mag > 0.85 ? PH.sprintMax : PH.runMax) * d.spd * Math.min(1, mag * 1.15); tx = mx * sp; tz = mz * sp; acc = mag > 0.01 ? PH.accel : PH.fric * 3; }
    else { tx = mx * 7.4 * d.spd * mag; tz = mz * 7.4 * d.spd * mag; acc = mag > 0.01 ? PH.airAccel : 2; }
    let ex = tx - this.vx, ez = tz - this.vz; const el = Math.hypot(ex, ez), st = acc * dt; if (el > st) { ex *= st / el; ez *= st / el; } this.vx += ex; this.vz += ez;
    const sp = Math.hypot(this.vx, this.vz);
    if (sp > 0.8 && (mag > 0.05 || this.gliding)) this.face = dampAng(this.face, Math.atan2(this.vx, this.vz), this.gliding ? 7 : 15, dt); else this.face = dampAng(this.face, this.toFoe, 6, dt);
    // pose + anim selection
    if (this.gliding) { m.setPose('glide'); m.play('Jump_Loop', { fade: 0.2 }); glideFX(this); }
    else { if (m.poseT) m.setPose(null);
      if (!this.grounded) { if (this.vy > 0.5) { if (m.cur !== 'Jump_Start') m.play('Jump_Start', { once: true, speed: 1.9, fade: 0.08 }); } else m.play('Jump_Loop', { fade: 0.18 }); }
      else if (this.landT > 0 && sp < 3) m.play('Jump_Land', { once: true, speed: 3.2, fade: 0.05 });
      else if (sp > 6.4) m.play('Sprint_Loop', { fade: 0.12 }); else if (sp > 0.9) m.play('Jog_Fwd_Loop', { fade: 0.12 });
      else m.play('Idle_Loop', { fade: 0.18 });
      const a = m.cur === 'Sprint_Loop' ? sp / 8.4 : m.cur === 'Jog_Fwd_Loop' ? sp / 5.2 : 1; if (m.acts[m.cur] && (m.cur === 'Sprint_Loop' || m.cur === 'Jog_Fwd_Loop')) m.acts[m.cur].setEffectiveTimeScale(clamp(a, 0.7, 1.45));
    }
    m.runLean = this.grounded ? clamp(sp / 8.8, 0, 1) * 0.16 : 0;
  }
  actTick(dt, foe, inp) {
    const a = this.act, m = this.m; a.t += dt; m.runLean = 0;
    if (a.type === 'roll') { const k = 1 - a.t / a.dur; this.vx = a.dx * PH.rollSpd * (0.35 + 0.65 * k); this.vz = a.dz * PH.rollSpd * (0.35 + 0.65 * k); if (a.t >= a.dur) { this.act = null; } return; }
    if (a.type === 'hit') { this.vx = damp(this.vx, 0, 7, dt); this.vz = damp(this.vz, 0, 7, dt); if (a.t >= a.dur) this.act = null; return; }
    if (a.type === 'dive') {
      this.vy = -26; this.vx = damp(this.vx, Math.sin(this.face) * 4, 6, dt); this.vz = damp(this.vz, Math.cos(this.face) * 4, 6, dt); fxEl(elName(this), this.x, this.y + 1, this.z, 2, 2, 0, 0.4, 0.3);
      if (this.y <= 0.05 || a.t > 1.6) { this.act = null; m.setPose(null); fxRing(this.x, 0, this.z, 0.4, 2.8, 0.35, '#fff', 0.8, true, true); fxDust(this.x, this.z, 12, 5); Snd.play('slam'); R.shake = Math.max(R.shake, 0.35); const l = Math.hypot(foe.x - this.x, foe.z - this.z) || 1; if (!foe.ko && l < 2.9 && foe.y < 1.5) foe.hurt(this, 9, (foe.x - this.x) / l * 8, (foe.z - this.z) / l * 8, { stun: 0.4, big: true, up: 3, el: elName(this) }); }
      return;
    }
    if (a.type === 'melee') {
      const c = a.c; this.face = dampAng(this.face, this.toFoe, 24, dt);
      if (m.cur !== c.anim && false) m.play(c.anim);
      if (c.spin) { m.spin = (a.t / a.dur) * TAU; }
      if (a.t < a.fire + 0.06 && this.dist > 1.3) { this.vx = damp(this.vx, Math.sin(this.face) * 5.5, 14, dt); this.vz = damp(this.vz, Math.cos(this.face) * 5.5, 14, dt); } else { this.vx = damp(this.vx, 0, 10, dt); this.vz = damp(this.vz, 0, 10, dt); }
      if (!a.fired && a.t >= a.fire) {
        a.fired = true; const rng = c.rng + (foe.ko ? 0 : 0.35);
        if (!foe.ko && this.dist < rng && Math.abs(foe.y - this.y) < 1.7 && Math.abs(angDiff(this.face, this.toFoe)) < PH.comboArc / 2 + 0.3) {
          const l = this.dist || 1; foe.hurt(this, c.dmg, (foe.x - this.x) / l * c.kb, (foe.z - this.z) / l * c.kb, { stun: c.stun, big: !!c.big, up: c.up, el: this.def.id === 'ogun' ? 'earth' : 'hit' });
        } else Snd.play('swing');
        if (c.spin) fxEl(elName(this), this.x, this.y + 0.9, this.z, 14, 6, 0, 0.5, 0.3);
      }
      if (inp && inp.atk && a.t > a.dur * 0.25) a.queued = true;
      if (a.fired && inp && inp.atk && ATK_KINDS.includes(a.kind) && a.t > a.fire + 0.12) { m.spin = 0; this.act = null; this.startAttack(foe); if (this.act) return; }
      if (a.fired && inp) { if (inp.roll && this.rollCd <= 0 && this.grounded) { m.spin = 0; this.act = null; this.startRoll(inp); return; } for (let i = 0; i < 3; i++) if (inp.ab[i] && this.cds[i] <= 0) { m.spin = 0; this.act = null; this.startAbility(i, foe); return; } }
      if (a.t >= a.dur) { m.spin = 0; this.comboT = 0.5; if (a.queued && !foe.ko) { this.act = null; this.startAttack(foe); } else { this.act = null; m.setPose(null); } }
      return;
    }
    if (a.type === 'ab') {
      const A = a.A; this.face = a.keepV ? this.face : dampAng(this.face, this.toFoe, 22, dt);
      if (!A.keepV) { this.vx = damp(this.vx, 0, 9, dt); this.vz = damp(this.vz, 0, 9, dt); }
      if (A.tick) A.tick(this, foe, dt, a);
      if (!a.fired && a.t >= a.fire) { a.fired = true; A.fire && A.fire(this, foe, a); }
      if (a.t >= a.dur) { A.end && A.end(this); this.act = null; m.setPose(null); m.spin = 0; this.comboT = 0; }
    }
  }
  physics(dt) {
    const a = this.act, was = this.grounded;
    if (!(a && a.noGrav)) { if (this.gliding && this.vy < 0) this.vy = Math.max(this.vy - PH.gravity * dt * 0.3, -PH.glideFall / this.def.glideK); else this.vy = Math.max(this.vy - PH.gravity * dt, -PH.fallMax); }
    this.y += this.vy * dt;
    if (this.y <= 0) { this.y = 0; if (this.vy < 0) this.vy = 0; this.grounded = true; } else this.grounded = false;
    if (!was && this.grounded) { this.airJ = this.def.airJumps; this.gliding = false; if (!this.ko && !this.act) { this.landT = 0.28; fxDust(this.x, this.z, 8, 3.5); Snd.play('land'); } }
    this.x += this.vx * dt; this.z += this.vz * dt;
    const r = Math.hypot(this.x, this.z); if (r > ARENA_R) { const k = ARENA_R / r; this.x *= k; this.z *= k; const nx = this.x / ARENA_R, nz = this.z / ARENA_R, vo = this.vx * nx + this.vz * nz; if (vo > 0) { this.vx -= nx * vo; this.vz -= nz * vo; } }
    if (this.grounded && !(a && a.keepV) && !this.ko) { /* ground friction handled in free() */ }
  }
  visual(dt) {
    const m = this.m; m.vy = this.vy; m.grounded = this.grounded; m.look = this.ko ? 0 : angDiff(this.face, this.toFoe) * (this.act && this.act.type === 'roll' ? 0 : 1); m.update(dt); this.syncVisual();
    if (!this.gliding && this.gRocks) glideRocksRelease(this);
    this.auraT -= dt;
    if (this.auraT <= 0 && !this.ko) { this.auraT = this.armorT > 0 ? 0.04 : 0.07; const h = m.wp(Math.random() < 0.5 ? 'hand_l' : 'hand_r'); if (Number.isFinite(h.x)) fxEl(this.armorT > 0 ? 'fire' : elName(this), h.x, h.y, h.z, 1, 0.8, 0.6, 0.28, 0.5); }
  }
}

/* ---------- bot ---------- */
class Bot {
  constructor(f, diff) { this.f = f; this.d = DIFFS[diff]; this.t = rnd(0.2, 0.6); this.mode = 'approach'; this.str = Math.random() < 0.5 ? 1 : -1; this.atkT = 0; this.mx = 0; this.mz = 0; this.pending = null; this.jumpHold = 0; this.dodgeT = 0; f.aimSkill = this.d.aim; }
  think(dt, foe) {
    const f = this.f, d = this.d, inp = { mx: this.mx, mz: this.mz, jump: false, jumpHeld: this.jumpHold > 0, atk: false, roll: false, ab: [false, false, false] };
    this.t -= dt; this.atkT -= dt; this.jumpHold -= dt; this.dodgeT -= dt;
    if (f.ko || foe.ko || f.act && (f.act.type === 'hit')) { return inp; }
    const dx = foe.x - f.x, dz = foe.z - f.z, dist = f.dist, nx = dx / (dist || 1), nz = dz / (dist || 1);
    // threat reaction
    if (this.dodgeT <= 0 && f.grounded) {
      let threat = false, jumpOver = false;
      for (const p of M.projs) { if (p.owner === f) continue; const rx = f.x - p.x, rz = f.z - p.z, sp = Math.hypot(p.vx, p.vz) || 1, along = (rx * p.vx + rz * p.vz) / sp; if (along > 0 && along < 9) { const side = Math.abs(rx * p.vz - rz * p.vx) / sp; if (side < p.r + 1.1) { threat = true; if (p.low) jumpOver = true; } } }
      if (foe.act && ((foe.act.type === 'melee' && dist < 3.2) || (foe.act.type === 'ab' && (foe.act.kind === 'charge' || foe.act.kind === 'windkick' || foe.act.kind === 'rocksurf') && dist < 11) || (foe.act.type === 'ab' && foe.act.kind === 'strike' && foe.act.fired))) threat = true;
      if (threat && Math.random() < d.dodge * dt * 9) {
        this.dodgeT = d.react + 0.4;
        if (jumpOver) { inp.jump = true; this.jumpHold = 0.2; } else if (f.rollCd <= 0) { inp.roll = true; const px = -nz * this.str, pz = nx * this.str; inp.mx = px; inp.mz = pz; if (Math.random() < 0.4) this.str *= -1; return inp; }
      }
    }
    if (this.t <= 0) {
      this.t = d.react * rnd(0.6, 1.4); this.pending = null;
      const r = Math.hypot(f.x, f.z), edge = r > 19;
      if (dist > 2.4) { this.mode = (dist > 7 && Math.random() < 0.5) ? 'approach' : (Math.random() < 0.65 - d.aggr * 0.3 ? 'orbit' : 'approach'); } else this.mode = Math.random() < d.aggr ? 'melee' : (Math.random() < 0.5 ? 'retreat' : 'orbit');
      // ability choice
      if (Math.random() < d.abil) {
        const k = [0, 1, 2].filter((i) => f.cds[i] <= 0); if (k.length) { const i = k[Math.floor(Math.random() * k.length)], kind = f.def.abil[i].kind;
          const ok = { bolt: dist > 4 && dist < 18, strike: dist < 20, charge: dist > 5 && dist < 13, gale: dist > 3.5 && dist < 18, cyclone: dist < 5.5, windkick: dist > 3 && dist < 10, orb: dist > 4 && dist < 17, wave: dist > 6 && dist < 16 && foe.grounded, spring: f.hp < f.maxHp * 0.62, flamesurge: dist > 2.5 && dist < 12, watersurge: dist > 2.5 && dist < 13, windsurge: dist > 2.5 && dist < 13, rockhurl: dist > 3.5 && dist < 16, quake: dist > 3 && dist < 14, rocksurf: dist > 4 && dist < 14 }[kind];
          if (ok) this.pending = i; }
      }
      let mx = 0, mz = 0;
      if (this.mode === 'approach') { mx = nx; mz = nz; } else if (this.mode === 'orbit') { mx = -nz * this.str * 0.9 + nx * 0.25; mz = nx * this.str * 0.9 + nz * 0.25; if (Math.random() < 0.3) this.str *= -1; } else if (this.mode === 'retreat') { mx = -nx; mz = -nz; } else { mx = nx * 0.4; mz = nz * 0.4; }
      if (edge) { mx = mx * 0.3 - f.x / r * 0.9; mz = mz * 0.3 - f.z / r * 0.9; }
      const l = Math.hypot(mx, mz) || 1; this.mx = mx / l * (this.mode === 'melee' ? 0.4 : 1); this.mz = mz / l * (this.mode === 'melee' ? 0.4 : 1);
      if (this.mode === 'approach' && dist > 9 && d.aggr > 0.5 && Math.random() < 0.3) { inp.jump = true; this.jumpHold = rnd(0.5, 1.4); }
      if (f.def.id === 'oya' && !f.grounded && Math.random() < 0.6) this.jumpHold = 0.8;
    }
    if (this.pending != null && !f.act) { inp.ab[this.pending] = true; this.pending = null; }
    else if (!f.act && dist < 7.5 && this.atkT <= 0 && f.grounded) { inp.atk = true; this.atkT = (0.55 + (1 - d.aggr) * 0.9) * rnd(0.8, 1.3); }
    else if (f.act && f.act.type === 'melee' && dist < 3 && Math.random() < d.aggr * dt * 7) inp.atk = true;
    inp.mx = this.mx; inp.mz = this.mz; inp.jumpHeld = this.jumpHold > 0;
    return inp;
  }
}

/* ---------- match ---------- */
function bodiesApart() {
  const a = M.p, b = M.b; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (d < 1.0 && Math.abs(a.y - b.y) < 1.7) { const push = (1.0 - d) / 2, nx = d > 0.001 ? dx / d : 1, nz = d > 0.001 ? dz / d : 0; a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push; }
}
function startMatch(pIdx, diff) {
  endMatchCleanup();
  const pd = FIGHTERS[pIdx]; let oi; do { oi = Math.floor(Math.random() * FIGHTERS.length); } while (oi === pIdx);
  M.diff = diff; M.p = new Fighter(pd, true); M.b = new Fighter(FIGHTERS[oi], false); M.p.aimSkill = 0.55; M.bot = new Bot(M.b, diff);
  M.wins = [0, 0]; M.round = 1; M.stats = { dealt: 0, taken: 0, t: 0 }; M.camYaw = 0; beginRound(); G.mode = 'fight'; G.paused = false;
}
function endMatchCleanup() {
  clearProjs(); for (const k in MODELS) { MODELS[k].root.visible = false; MODELS[k].blob.visible = false; }
  M.p = M.b = null; M.st = 'none';
}
function beginRound() {
  clearProjs(); M.p.reset(0, -8, 0); M.b.reset(0, 8, Math.PI); M.p.m.root.visible = M.b.m.root.visible = true; M.p.m.blob.visible = M.b.m.blob.visible = true;
  M.bot = new Bot(M.b, M.diff); M.st = 'intro'; M.introT = PH.introT; M.roundT = PH.roundTime; M.camYaw = 0; G.slow = 1; M.fought = false;
  UI.banner('ROUND ' + M.round, 1.3); Snd.play('ding');
  M.camPos.set(0, 4, -15); M.camLook.set(0, 1.4, 0);
}
function roundOver(winner) {
  M.st = 'ko'; M.koT = PH.koT; M.winner = winner; if (winner) { M.wins[winner === M.p ? 0 : 1]++; winner.won = true; }
  UI.banner(winner ? (winner === M.p ? 'K.O.!' : 'K.O.') : 'DRAW', 1.6); G.slow = 0.35; M.fovK = 0.2;
}
function updateMatch(rdt) {
  if (!M.p) return;
  if (G.hitstop > 0) { G.hitstop -= rdt; }
  const dt = G.hitstop > 0 ? 0 : rdt * G.slow;
  for (let i = M.timers.length - 1; i >= 0; i--) { const t = M.timers[i]; t.t -= dt; if (t.t <= 0) { M.timers.splice(i, 1); try { t.fn(); } catch (e) { console.error(e); } } }
  const p = M.p, b = M.b;
  if (dt > 0) {
    let pin = null, bin = null;
    if (M.st === 'fight') { pin = IN.get(M.camYaw); bin = M.bot.think(dt, p); M.stats.t += dt; M.roundT -= dt; }
    p.update(dt, b, pin); b.update(dt, p, bin); bodiesApart(); updateProjs(dt);
    if (M.st === 'intro') { M.introT -= dt; if (M.introT <= 0) { M.st = 'fight'; UI.banner('FIGHT!', 0.8); Snd.play('fight'); } }
    else if (M.st === 'fight') {
      if (p.ko || b.ko) roundOver(b.ko && !p.ko ? p : b.ko && p.ko ? null : b);
      else if (M.roundT <= 0) { const pp = p.hp / p.maxHp, bp = b.hp / b.maxHp; roundOver(Math.abs(pp - bp) < 0.001 ? null : pp > bp ? p : b); if (M.winner === null) UI.banner('TIME!', 1.2); }
    } else if (M.st === 'ko') {
      M.koT -= rdt; if (M.koT < PH.koT - 1.1) G.slow = Math.min(1, G.slow + rdt * 1.5);
      if (M.winner && !M.winner.ko && !M.winner.act) { M.winner.m.play('Dance_Loop', { fade: 0.2 }); M.winner.m.setPose(null); }
      if (M.koT <= 0) { if (M.wins[0] >= 2 || M.wins[1] >= 2) { M.st = 'over'; G.slow = 1; UI.matchOver(M.wins[0] > M.wins[1]); } else { M.round++; beginRound(); } }
    }
  }
  fxUpdate(rdt); dnumUpdate(rdt); updateCamera(rdt);
}
let _bk = 0; function dampBank(p, dt) { const w = (p.vx || 0) * Math.cos(M.camYaw) - (p.vz || 0) * Math.sin(M.camYaw); _bk += (-w * 0.012 - _bk) * Math.min(1, dt * 5); return _bk; }
function updateCamera(dt) {
  const p = M.p, b = M.b, cam = R.cam; if (!p) return;
  const yawT = Math.atan2(b.x - p.x, b.z - p.z); M.camYaw = dampAng(M.camYaw, yawT, M.st === 'intro' ? 2.5 : 5.5, dt);
  const fx = Math.sin(M.camYaw), fz = Math.cos(M.camYaw), sep = p.dist || 8;
  const zk = (typeof CFG !== 'undefined' && CFG.camDist) || 1, back = (4.2 + clamp(sep * 0.1, 0, 2.6) + (p.gliding ? 1.0 : 0)) * zk, up = 2.3 + clamp(p.y * 0.35, 0, 2.2) + clamp(sep * 0.04, 0, 0.7);
  let tx = p.x - fx * back + (-fz) * 1.1, tz = p.z - fz * back + fx * 1.1, ty = up + (p.y > 1 ? p.y * 0.4 : 0);
  const r = Math.hypot(tx, tz); if (r > 29) { tx *= 29 / r; tz *= 29 / r; }
  const k = 1 - Math.exp(-11 * dt); M.camPos.x += (tx - M.camPos.x) * k; M.camPos.y += (ty - M.camPos.y) * k; M.camPos.z += (tz - M.camPos.z) * k;
  const lx = lerp(p.x, b.x, 0.42), lz = lerp(p.z, b.z, 0.42), ly = lerp(p.y, b.y, 0.4) + 1.35;
  M.camLook.x += (lx - M.camLook.x) * k; M.camLook.y += (ly - M.camLook.y) * k; M.camLook.z += (lz - M.camLook.z) * k;
  R.shake = Math.max(0, R.shake - dt * 2.2); const s = R.shake * 0.6;
  cam.position.set(M.camPos.x + (Math.random() - 0.5) * s, M.camPos.y + (Math.random() - 0.5) * s, M.camPos.z + (Math.random() - 0.5) * s); cam.lookAt(M.camLook); { const bank = clamp(dampBank(p, dt), -0.07, 0.07); cam.rotation.z += bank + (Math.random() - 0.5) * R.shake * 0.02; }
  const wantF = zoomFov((R.cam.aspect < 1.2 ? 70 : 58) + (p.act && p.act.kind === 'charge' ? 8 : 0) + (p.gliding ? 4 : 0) + M.fovK * 20 + R.shake * 5 + (p.sprinting ? 3 : 0)); M.fovK = Math.max(0, M.fovK - dt * 0.3);
  if (Math.abs(cam.fov - wantF) > 0.05) { cam.fov += (wantF - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }
}
