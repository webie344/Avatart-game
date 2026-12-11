import * as THREE from 'three';

/* ============ STONEFIRE ARENA · core ============ */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
const rnd = (a, b) => a + Math.random() * (b - a);
const sm01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const seg = (u, a, b) => sm01((u - a) / (b - a));
const $ = (id) => document.getElementById(id);
const TOUCH = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
const V3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const norm3 = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; v.x /= l; v.y /= l; v.z /= l; return v; };

const CFG = {
  VERSION: '0.9.8',
  HX: 34, HZ: 22,            // arena half size (68 x 44 m hall)
  gravity: 34, fallMax: 38, glideG: 0.22,
  run: 11.2, accel: 80, airAccel: 36, jumpV: 12.4, airJumps: 1,
  dashSpd: 34, dashT: 0.2, dashMax: 2, dashRecharge: 2.2,
  flowMax: 100, flowRegen: 9,
  R: 0.45, H: 1.8, maxHp: 150, roundTime: 90,
};
const DIFFS = [
  { name: 'EASY', react: 0.6, aggr: 0.4, abil: 0.35, dodge: 0.1, aim: 0.6 },
  { name: 'NORMAL', react: 0.4, aggr: 0.65, abil: 0.6, dodge: 0.3, aim: 0.8 },
  { name: 'HARD', react: 0.25, aggr: 0.85, abil: 0.9, dodge: 0.6, aim: 0.95 },
];
/* ---------- progression: XP, levels, unlocks (saved locally, and to the online profile when signed in) ---------- */
const Prog = {
  xp: 0, stance: 0, stanceLv: [1, 2, 4, 6], stanceNames: ['BOXER', 'HORSE', 'LOW BEND', 'MONK'],
  load() { try { const j = JSON.parse(localStorage.getItem('stonefire.prog') || '{}'); this.xp = j.xp | 0; this.stance = j.stance | 0; } catch (e) { /* ignore */ } },
  save() { try { localStorage.setItem('stonefire.prog', JSON.stringify({ xp: this.xp, stance: this.stance })); } catch (e) { /* ignore */ } if (typeof Net !== 'undefined' && Net.me && Net.fb && Net.user) Net.fb.fs.updateDoc(Net.fb.fs.doc(Net.fb.D, 'users', Net.user.uid), { xp: this.xp }).catch(() => {}); },
  need(l) { return 50 * (l - 1) * l; },
  get level() { let l = 1; while (l < 20 && this.xp >= this.need(l + 1)) l++; return l; },
  frac() { const l = this.level; return l >= 20 ? 1 : (this.xp - this.need(l)) / (this.need(l + 1) - this.need(l)); },
  add(n) { const a = this.level; this.xp += Math.round(n); this.save(); const b = this.level; return b > a ? b : 0; },
  stats() { const l = this.level; return { hp: CFG.maxHp + 6 * (l - 1), flow: 1 + 0.03 * (l - 1), dmg: 1 + 0.02 * (l - 1), dash: l >= 5 ? 3 : 2 }; },
  skillR() { return this.level >= 3; },
  stanceOk(i) { return this.level >= this.stanceLv[i]; },
  unlocks(l) { return ({ 2: 'HORSE stance unlocked', 3: 'SCYTHE skill (R) unlocked', 4: 'LOW BEND stance unlocked', 5: 'Third dash charge', 6: 'MONK stance unlocked' })[l] || '+6 HP, +3% flow, +2% damage'; },
};
Prog.load();
const G = { mode: 'menu', t: 0, paused: false, hitstop: 0, shake: 0, fovK: 0, diff: 1, element: 'earth' };

/* ---------- layered noise synth: every element is built from shaped noise, grains, sub thumps and a small room reverb ---------- */
const Snd = {
  ctx: null, out: null, rev: null, nb: null, last: {},
  init() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    if (this.ctx && !this.out) this.build();
  },
  build() {
    const c = this.ctx, sr = c.sampleRate, comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    const mg = c.createGain(); mg.gain.value = 1.9; mg.connect(comp); comp.connect(c.destination); this.out = mg;
    // generated room impulse (decaying stereo noise) for a bit of arena air
    const L = Math.floor(sr * 1.3), ir = c.createBuffer(2, L, sr); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1); }
    const cv = c.createConvolver(); cv.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.32; cv.connect(rg); rg.connect(mg); this.rev = cv;
    // looping noise sources: white and brown (low rumble)
    const N = sr * 2, mk = (f) => { const b = c.createBuffer(1, N, sr), d = b.getChannelData(0); f(d); return b; };
    let lp = 0; this.nb = { white: mk((d) => { for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; }), brown: mk((d) => { for (let i = 0; i < N; i++) { lp = (lp + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = lp * 3.2; } }) };
  },
  /* shaped noise burst: filter sweeps f0 -> f1, attack a, total d, volume v, reverb send r, optional pan */
  nz(o) {
    const c = this.ctx; if (!c || !this.out) return; const t = c.currentTime + (o.at || 0), d = o.d, a = o.a == null ? 0.01 : o.a;
    const s = c.createBufferSource(); s.buffer = this.nb[o.src || 'white']; s.loop = true; s.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q == null ? 0.8 : o.q; f.frequency.setValueAtTime(o.f0, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t + d);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); let last = g; if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); last = p; }
    last.connect(this.out); if (o.r) { const rs = c.createGain(); rs.gain.value = o.r; last.connect(rs); rs.connect(this.rev); }
    s.start(t, Math.random() * 1.5); s.stop(t + d + 0.05);
  },
  /* sine thump with a pitch drop (impacts, sub body) */
  th(f0, f1, d, v, at, r) {
    const c = this.ctx; if (!c || !this.out) return; const t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.out); if (r) { const rs = c.createGain(); rs.gain.value = r; g.connect(rs); rs.connect(this.rev); } o.start(t); o.stop(t + d + 0.02);
  },
  /* n short grains scattered over span seconds (crackle, gravel, debris) */
  grains(n, span, o) { for (let i = 0; i < n; i++) { const f = o.f0 * (0.6 + Math.random() * 1.2); this.nz({ at: Math.pow(Math.random(), o.skew || 1) * span, d: o.d * (0.6 + Math.random() * 0.8), a: 0.002, f0: f, f1: f * 0.55, q: o.q || 2, v: o.v * (0.3 + Math.random() * 0.7), type: o.type || 'bandpass', pan: (Math.random() - 0.5) * 0.8, r: o.r || 0 }); } },
  /* water droplets / bubbles: quick rising sine chirps */
  drops(n, span, v) { const c = this.ctx; if (!c || !this.out) return; for (let i = 0; i < n; i++) { const t = c.currentTime + Math.random() * span, f = 380 + Math.random() * 900, d = 0.05 + Math.random() * 0.07, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * (0.4 + Math.random() * 0.6), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.out); const rs = c.createGain(); rs.gain.value = 0.5; g.connect(rs); rs.connect(this.rev); o.start(t); o.stop(t + d + 0.02); } },
  play(k) {
    if (!this.ctx || !this.out) return; const now = this.ctx.currentTime; if (this.last[k] && now - this.last[k] < 0.045) return; this.last[k] = now;
    if (k === 'swing') { this.nz({ d: 0.2, a: 0.05, f0: 500, f1: 2600, q: 1.1, v: 0.7, pan: (Math.random() - 0.5) * 0.4 }); this.nz({ d: 0.24, a: 0.05, f0: 500, f1: 180, type: 'lowpass', v: 0.4, src: 'brown' }); }
    else if (k === 'hit') { this.th(150, 48, 0.18, 0.8, 0, 0.1); this.nz({ d: 0.1, a: 0.002, f0: 2600, f1: 600, q: 0.6, type: 'lowpass', v: 0.5 }); this.nz({ d: 0.16, a: 0.003, f0: 420, f1: 200, q: 1.2, v: 0.35, r: 0.15 }); this.nz({ d: 0.03, a: 0.001, f0: 4200, type: 'highpass', v: 0.25 }); }
    else if (k === 'big') { this.th(95, 26, 0.55, 0.85, 0, 0.3); this.nz({ d: 0.6, a: 0.004, f0: 1400, f1: 140, type: 'lowpass', q: 0.7, v: 0.6, r: 0.35, src: 'brown' }); this.nz({ d: 0.05, a: 0.001, f0: 3000, type: 'highpass', v: 0.4 }); this.grains(8, 0.3, { f0: 700, d: 0.05, v: 0.3, r: 0.2 }); }
    else if (k === 'whoosh') { this.nz({ d: 0.45, a: 0.12, f0: 300, f1: 1800, q: 1.4, v: 0.2, r: 0.2 }); }
    else if (k === 'fire') { // ignition whoomp, roaring body, crackle
      this.nz({ d: 0.12, a: 0.01, f0: 900, f1: 200, type: 'lowpass', v: 0.5, src: 'brown' }); this.th(110, 55, 0.25, 0.3, 0, 0.2);
      this.nz({ d: 0.9, a: 0.08, f0: 450, f1: 1300, q: 0.9, v: 0.33, r: 0.3, src: 'brown', rate: 1.6 }); this.nz({ d: 0.8, a: 0.06, f0: 1800, f1: 700, q: 0.6, v: 0.16, r: 0.2 });
      this.grains(16, 0.8, { f0: 3200, d: 0.018, v: 0.4, type: 'highpass', q: 0.7 }); }
    else if (k === 'rock') { // deep impact, rumble, falling gravel
      this.th(75, 30, 0.5, 0.9, 0, 0.3); this.nz({ d: 0.9, a: 0.03, f0: 220, f1: 90, type: 'lowpass', q: 0.9, v: 0.75, src: 'brown', r: 0.3 });
      this.nz({ d: 0.07, a: 0.002, f0: 1800, f1: 400, type: 'lowpass', v: 0.6 }); this.grains(22, 0.55, { f0: 900, d: 0.045, v: 0.5, q: 3, skew: 0.8, r: 0.25 }); }
    else if (k === 'dash') { this.nz({ d: 0.26, a: 0.03, f0: 3200, f1: 1100, q: 1.6, v: 0.8, pan: (Math.random() - 0.5) * 0.5 }); this.nz({ d: 0.3, a: 0.02, f0: 400, f1: 150, type: 'lowpass', v: 0.6, src: 'brown' }); this.th(90, 50, 0.15, 0.3); }
    else if (k === 'water') { // splash crest + swell + bubbles
      this.nz({ d: 0.35, a: 0.008, f0: 3800, f1: 2200, type: 'highpass', q: 0.5, v: 0.28, r: 0.3 }); this.nz({ d: 0.7, a: 0.1, f0: 1100, f1: 380, q: 1.0, v: 0.3, r: 0.3 }); this.nz({ d: 0.5, a: 0.02, f0: 260, f1: 140, type: 'lowpass', v: 0.3, src: 'brown' });
      this.drops(9, 0.5, 0.2); }
    else if (k === 'wind') { // two slow resonant sweeps: a gust
      this.nz({ d: 1.0, a: 0.32, f0: 350, f1: 1500, q: 4.5, v: 0.34, r: 0.4, pan: -0.3 }); this.nz({ d: 0.95, a: 0.28, f0: 1700, f1: 600, q: 5.5, v: 0.26, r: 0.4, pan: 0.3 }); this.nz({ d: 0.8, a: 0.2, f0: 2400, f1: 3600, q: 2, v: 0.05, type: 'highpass' }); this.nz({ d: 1.0, a: 0.3, f0: 260, f1: 120, type: 'lowpass', v: 0.6, src: 'brown', r: 0.3 }); }
    else if (k === 'jump') { this.nz({ d: 0.16, a: 0.03, f0: 400, f1: 1300, q: 1.2, v: 0.5 }); this.th(120, 70, 0.08, 0.15); }
    else if (k === 'ui') { this.th(900, 1100, 0.05, 0.12); this.nz({ d: 0.03, a: 0.001, f0: 4000, type: 'highpass', v: 0.06 }); }
    else if (k === 'ko') { this.th(80, 24, 1.0, 0.9, 0, 0.4); this.nz({ d: 1.2, a: 0.02, f0: 700, f1: 90, type: 'lowpass', v: 0.6, src: 'brown', r: 0.5 }); this.grains(14, 0.7, { f0: 800, d: 0.05, v: 0.35, q: 3, r: 0.3 }); }
    else if (k === 'win') { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { const c = this.ctx, t = c.currentTime + i * 0.11, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.connect(g); g.connect(this.out); const rs = c.createGain(); rs.gain.value = 0.6; g.connect(rs); rs.connect(this.rev); o.start(t); o.stop(t + 0.95); }); }
  },
};
/* ============ world: renderer, toon materials, outlined meshes, arena, colliders ============ */
const W = { scene: null, cam: null, ren: null, colls: [], sun: null, ready: false };
let _gradT = null;
function gradTex() {
  if (_gradT) return _gradT;
  _gradT = new THREE.DataTexture(new Uint8Array([105, 150, 195, 232, 255]), 5, 1, THREE.RedFormat);
  _gradT.minFilter = _gradT.magFilter = THREE.NearestFilter; _gradT.needsUpdate = true;
  return _gradT;
}
const _mc = {};
function toonMat(col, o) {
  const key = col + (o ? JSON.stringify(o) : ''); if (_mc[key]) return _mc[key];
  return (_mc[key] = new THREE.MeshToonMaterial(Object.assign({ color: col, gradientMap: gradTex() }, o || {})));
}
const OUT = new THREE.MeshBasicMaterial({ color: 0x120d0a, side: THREE.BackSide });
const GB = new THREE.BoxGeometry(1, 1, 1), GS = new THREE.SphereGeometry(1, 16, 12), GC = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
const GK = new THREE.ConeGeometry(1, 1, 7, 1), GD = new THREE.DodecahedronGeometry(1, 0), GSH = new THREE.SphereGeometry(1, 28, 20);

/* a mesh plus an inverted-hull outline (the thick ink line) */
function solid(geo, mat, sx, sy, sz, w, noShadow) {
  const g = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); if (!noShadow) { m.castShadow = true; m.receiveShadow = true; } g.add(m);
  if (w > 0) {
    const h = new THREE.Mesh(geo, OUT), bx = geo === GB, cy = geo === GC;
    h.scale.set(sx + (bx ? 2 * w : w), sy + (bx || cy ? 2 * w : w), sz + (bx ? 2 * w : w)); g.add(h);
  }
  return g;
}
function canvasTex(w, h, draw, rep) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
let _seed = 7; const srnd = () => { _seed = (_seed * 16807) % 2147483647; return _seed / 2147483647; };

function floorTex() {
  return canvasTex(1088, 704, (g, w, h) => {
    const px = 16; g.fillStyle = '#93a2bb'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(55,70,100,0.35)'; g.lineWidth = 2;
    for (let x = 0; x <= 68; x += 3) { g.beginPath(); g.moveTo(x * px, 0); g.lineTo(x * px, h); g.stroke(); }
    for (let z = 0; z <= 44; z += 3) { g.beginPath(); g.moveTo(0, z * px); g.lineTo(w, z * px); g.stroke(); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${srnd() < 0.5 ? '30,45,80' : '255,255,255'},${0.03 + srnd() * 0.05})`; g.fillRect(srnd() * w, srnd() * h, 8 + srnd() * 40, 8 + srnd() * 40); }
    const zone = (pts) => {
      g.save(); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] * px, p[1] * px) : g.moveTo(p[0] * px, p[1] * px))); g.closePath(); g.clip();
      g.fillStyle = '#f08a14'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(130,60,0,0.25)';
      for (let x = 0; x <= 68; x += 3) { g.beginPath(); g.moveTo(x * px, 0); g.lineTo(x * px, h); g.stroke(); }
      for (let z = 0; z <= 44; z += 3) { g.beginPath(); g.moveTo(0, z * px); g.lineTo(w, z * px); g.stroke(); }
      g.restore(); g.strokeStyle = '#ffd24a'; g.lineWidth = 7; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] * px, p[1] * px) : g.moveTo(p[0] * px, p[1] * px))); g.closePath(); g.stroke();
    };
    zone([[0, 0], [24, 0], [16, 22], [0, 28]]); zone([[68, 44], [46, 44], [52, 26], [68, 24]]);
    const cx = 34 * px, cy = 22 * px, R0 = 5 * px;
    g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(cx, cy, R0 + 10, 0, TAU); g.fill();
    g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy, R0, 0, TAU); g.fill();
    g.fillStyle = '#1b1612'; g.beginPath(); g.arc(cx, cy, R0, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill();
    g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy - R0 / 2, R0 / 2, 0, TAU); g.fill();
    g.fillStyle = '#1b1612'; g.beginPath(); g.arc(cx, cy + R0 / 2, R0 / 2, 0, TAU); g.fill();
    g.beginPath(); g.arc(cx, cy - R0 / 2, R0 / 6, 0, TAU); g.fill(); g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy + R0 / 2, R0 / 6, 0, TAU); g.fill();
  });
}
function glyphTex(kind, bg) {
  return canvasTex(64, 160, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#f2c14a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.translate(w / 2, h / 2);
    if (kind === 0) { g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(22, -4, 8, 20); g.quadraticCurveTo(0, 34, -10, 20); g.quadraticCurveTo(-24, 0, 0, -34); g.fill(); }
    else if (kind === 1) { g.beginPath(); g.moveTo(-22, -6); g.quadraticCurveTo(-11, -22, 0, -6); g.quadraticCurveTo(11, 10, 22, -6); g.stroke(); g.beginPath(); g.moveTo(-22, 12); g.quadraticCurveTo(-11, -4, 0, 12); g.quadraticCurveTo(11, 28, 22, 12); g.stroke(); }
    else if (kind === 2) { g.beginPath(); g.moveTo(-24, 24); g.lineTo(-8, -26); g.lineTo(4, 4); g.lineTo(12, -12); g.lineTo(26, 24); g.closePath(); g.fill(); }
    else { g.beginPath(); g.arc(0, 0, 22, 0.4, 5.4); g.stroke(); g.beginPath(); g.arc(2, 0, 11, 0.6, 5.2); g.stroke(); }
  });
}
function crowdTex() {
  return canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#2a2430'; g.fillRect(0, 0, w, h); const cols = ['#c0392b', '#2e86c1', '#d4ac0d', '#27ae60', '#8e44ad', '#e5e7e9', '#e67e22'];
    for (let y = 4; y < h; y += 8) for (let x = (y / 8) % 2 ? 2 : 6; x < w; x += 8) { g.fillStyle = cols[Math.floor(srnd() * cols.length)]; g.fillRect(x, y, 5, 5); }
  }, [3, 1]);
}


let _wt = null;
function waterTex() {
  if (_wt) return _wt;
  _wt = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#7cc8ff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,255,255,${0.25 + srnd() * 0.5})`; g.lineWidth = 2 + srnd() * 5; const y = srnd() * h, x = srnd() * w; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 40, y - 12, x + 80, y + 12, x + 130, y - 4); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,130,220,${0.12 + srnd() * 0.2})`; g.beginPath(); g.arc(srnd() * w, srnd() * h, 4 + srnd() * 16, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
  }, [1, 1]);
  return _wt;
}
function plankTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b4572b'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = x % 32 ? '#a64d24' : '#c0632f'; g.fillRect(x + 1, 0, 14, h); g.fillStyle = 'rgba(70,25,5,0.5)'; g.fillRect(x, 0, 2, h); }
    g.fillStyle = '#8c3f1c'; g.fillRect(0, 18, w, 7); g.fillRect(0, h - 26, w, 7);
  });
}

function addColl(cx, cz, sx, sz, h, mesh) {
  const c = { minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2, top: h, bot: 0, hp: null, owner: null, dead: false, mesh };
  W.colls.push(c); return c;
}
function killColl(c) { c.dead = true; const i = W.colls.indexOf(c); if (i >= 0) W.colls.splice(i, 1); }
function hitsColl(x, y, z, m) {
  m = m || 0;
  for (const c of W.colls) if (x > c.minx - m && x < c.maxx + m && z > c.minz - m && z < c.maxz + m && y < c.top + m && y > c.bot - m) return c;
  return null;
}

function buildWorld() {
  const cv = $('gl'), HX = CFG.HX, HZ = CFG.HZ;
  W.ren = new THREE.WebGLRenderer({ canvas: cv, antialias: !TOUCH, powerPreference: 'high-performance' });
  W.ren.outputColorSpace = THREE.SRGBColorSpace; W.ren.shadowMap.enabled = !TOUCH; W.ren.shadowMap.type = THREE.PCFSoftShadowMap;
  W.scene = new THREE.Scene(); W.scene.background = new THREE.Color('#5c5566'); W.scene.fog = new THREE.Fog('#6a6272', 50, 130);
  W.cam = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
  W.scene.add(new THREE.HemisphereLight('#e6ecfa', '#8a7f6a', 1.2));
  W.sun = new THREE.DirectionalLight('#fff0d2', 1.7); W.sun.position.set(-16, 34, 12); W.sun.castShadow = !TOUCH;
  W.sun.shadow.mapSize.set(2048, 2048); const sc = W.sun.shadow.camera; sc.left = -42; sc.right = 42; sc.top = 28; sc.bottom = -28; sc.near = 5; sc.far = 90; W.sun.shadow.bias = -0.0005;
  W.scene.add(W.sun);

  const fl = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), new THREE.MeshToonMaterial({ map: floorTex(), gradientMap: gradTex() }));
  fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; W.scene.add(fl);

  const wallM = toonMat('#7a6e82'), WH = 9;
  const wall = (x, z, sx, sz) => { const m = solid(GB, wallM, sx, WH, sz, 0.05); m.position.set(x, WH / 2, z); W.scene.add(m); };
  wall(0, -HZ - 1, HX * 2 + 4, 2); wall(0, HZ + 1, HX * 2 + 4, 2); wall(-HX - 1, 0, 2, HZ * 2); wall(HX + 1, 0, 2, HZ * 2);
  const crowdM = new THREE.MeshBasicMaterial({ map: crowdTex() });
  const strip = (x, z, ry, len) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 3), crowdM); m.position.set(x, 7.4, z); m.rotation.y = ry; W.scene.add(m); };
  strip(0, -HZ + 0.03, 0, HX * 2); strip(0, HZ - 0.03, Math.PI, HX * 2); strip(-HX + 0.03, 0, Math.PI / 2, HZ * 2); strip(HX - 0.03, 0, -Math.PI / 2, HZ * 2);
  const bcols = ['#a5281b', '#1f5fa6', '#2f8f5a', '#c79a1a'];
  const banner = (x, z, ry, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.75), new THREE.MeshBasicMaterial({ map: glyphTex(i % 4, bcols[i % 4]) })); m.position.set(x, 4.2, z); m.rotation.y = ry; W.scene.add(m); };
  [-27, -18, -9, 0, 9, 18, 27].forEach((x, i) => { banner(x, -HZ + 0.06, 0, i); banner(x, HZ - 0.06, Math.PI, i + 2); });
  [-12, 0, 12].forEach((z, i) => { banner(-HX + 0.06, z, Math.PI / 2, i + 1); banner(HX - 0.06, z, -Math.PI / 2, i + 3); });

  const box = (x, z, sx, sz, h, col) => { const m = solid(GB, toonMat(col), sx, h, sz, 0.05); m.position.set(x, h / 2, z); W.scene.add(m); addColl(x, z, sx, sz, h, m); };
  const KH = '#bba97a', OL = '#4b4d32', TL = '#2f8f7f';
  for (const x of [-28, -14, 0, 14, 28]) { box(x, -HZ + 1.0, 1.4, 1.4, 6.5, TL); box(x, HZ - 1.0, 1.4, 1.4, 6.5, TL); }
  box(-13, -7, 8, 5, 4.4, OL); box(15, 9, 7, 6, 3.8, KH);
  box(-5, 13, 11, 1.1, 1.6, KH); box(7, -13, 11, 1.1, 1.6, KH);
  box(24, -6, 1.6, 11, 5, OL); box(-24, 9, 1.6, 11, 5, OL);
  box(-9, -13, 1.4, 1.4, 1.2, KH); box(11, 14, 1.4, 1.4, 1.2, KH); box(-20, 0, 2.2, 2.2, 2.4, OL); box(21, 2, 2.2, 2.2, 2.4, OL);
  box(-6, -2.5, 1.6, 1.6, 2.0, TL); box(6, 2.5, 1.6, 1.6, 2.0, TL);
  const pl = (x, z, sx, sz, h) => { const g = new THREE.Mesh(GB, new THREE.MeshToonMaterial({ map: plankTex(), gradientMap: gradTex() })); g.scale.set(sx, h, sz); g.position.set(x, h / 2, z); g.castShadow = g.receiveShadow = true; W.scene.add(g); addColl(x, z, sx, sz, h, g); };
  pl(10, -4, 0.7, 7, 3.4); pl(-18, -14, 7, 0.7, 3.4); pl(20, 15, 6, 0.7, 2.6);
  W.ready = true; resizeWorld(); window.addEventListener('resize', resizeWorld);
}
function resizeWorld() {
  const w = window.innerWidth, h = window.innerHeight, pr = Math.min(window.devicePixelRatio || 1, TOUCH ? 1.5 : 2);
  W.ren.setPixelRatio(pr); W.ren.setSize(w, h, false); W.cam.aspect = w / h; W.cam.updateProjectionMatrix();
}
/* ============ avatar v3: athletic outlined fighter on a loose, spring-driven rig ============
   17 joints, each with 3 Euler targets + a hip-height offset. The pose function writes TARGETS every frame and every number
   chases its target on an under-damped spring, so the body overshoots and follows through instead of snapping (that is the "free" feel).
   Model faces +Z. Negative X swings a hanging limb FORWARD; positive X leans an upright part forward.
   The whole body hangs under a "tumble" pivot at the centre of mass so somersaults rotate about the belly, not the feet. */
const JN = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR'];
const IX = {}; JN.forEach((n, i) => { IX[n] = i * 3; });
const K_HY = JN.length * 3, NP = K_HY + 1;
const LOOKS = {
  earth: { skin: '#8a5a3b', pants: '#5a6034', shirt: '#8a7a45', trim: '#3f4526', boot: '#7a4f33', glow: '#c8b48a', bare: true, capri: true },
  fire: { skin: '#7a4a2e', pants: '#2a1a1c', shirt: '#8e2420', trim: '#f08a1f', boot: '#1b1416', glow: '#ff9a2a' },
  water: { skin: '#8a5a3b', pants: '#1d3550', shirt: '#2f7fb0', trim: '#bfe8ff', boot: '#16222e', glow: '#6cc4ff' },
  wind: { skin: '#946245', pants: '#6b6552', shirt: '#e8e2d0', trim: '#e0b030', boot: '#3a3226', glow: '#ffffff' },
};
/* follow-through: parts further from the hips are springier and lag behind the ones below them */
const LK = 1.26, fy = (y) => (y >= 0.9 ? y : 0.9 - (0.9 - y) * LK); /* longer legs: everything below the hip joint is stretched downward; the foot-pin lifts the body */
const WJ = [], ZJ = [];
{ const m = { hips: [1, 1], spine: [0.92, 0.95], chest: [0.85, 0.9], neck: [0.75, 0.85], head: [0.65, 0.8], ua: [0.85, 0.85], fa: [0.75, 0.8], h: [0.6, 0.7], th: [1, 1], sh: [0.95, 0.95], ft: [0.9, 0.9] };
  JN.forEach((n, i) => { const k = n.replace(/[LR]$/, ''); WJ[i] = (m[k] || [1, 1])[0]; ZJ[i] = (m[k] || [1, 1])[1]; }); }
const _tv = new THREE.Vector3(), _ta = new THREE.Vector3(), _tb = new THREE.Vector3(), _tq = new THREE.Quaternion(), _tq2 = new THREE.Quaternion(), _DOWN = new THREE.Vector3(0, -1, 0);

/* ---- live tuning (sliders in the TUNE panel, saved on the device) ---- */
const TUNE_DEF = [
  ['spring', 'Joint stiffness', 0.5, 1.6, 1], ['damp', 'Joint damping (low = more overshoot)', 0.4, 1.6, 1], ['lean', 'Lean / bank into motion', 0, 2, 1.5], ['stride', 'Stride speed', 0.6, 1.6, 1.2],
  ['bob', 'Run bounce', 0, 2, 1], ['cloth', 'Cloth stiffness', 0.3, 2, 1], ['clothDamp', 'Cloth damping (low = swingier)', 0.3, 2, 1], ['clothSway', 'Cloth hangs with gravity', 0, 2, 1],
];
const TUNE = {}; TUNE_DEF.forEach((d) => { TUNE[d[0]] = d[4]; });
try { const j = JSON.parse(localStorage.getItem('stonefire.tune') || '{}'); for (const k in j) if (k in TUNE && isFinite(j[k])) TUNE[k] = +j[k]; } catch (e) { /* ignore */ }

/* ---- smooth body: one skinned mesh built from swept elliptical rings, weights blended across the joints ---- */
const BONES = JN.concat(['clL', 'clR', 'clH']), BI = {}; BONES.forEach((n, i) => { BI[n] = i; });
const sstep = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const col3 = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const shade3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
/* weights for a vertical chain: bones from top to bottom, bounds = joint heights between them (descending), hw = blend half-width */
function chainW(y, bones, bounds, hw) {
  const nb = bones.length, u = bounds.map((b, j) => sstep((y - (b - hw[j])) / (2 * hw[j]))), out = []; let rest = 1;
  for (let k = 0; k < nb; k++) { const w = (k < nb - 1 ? u[k] : 1) * rest; out.push([BI[bones[k]], w]); rest *= (k < nb - 1 ? 1 - u[k] : 1); }
  return out;
}
function densify(rings, step) {
  const out = [], g = (i) => rings[Math.max(0, Math.min(rings.length - 1, i))];
  for (let i = 0; i < rings.length - 1; i++) {
    const r1 = rings[i], r2 = rings[i + 1], dy = r1.y - r2.y; out.push(r1); if (dy < 0.004) continue;
    const n = Math.floor(dy / step); const r0 = g(i - 1), r3 = g(i + 2);
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1), cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      const sm = (r0.y - r1.y < 0.004 || r2.y - r3.y < 0.004);
      out.push({ y: r1.y - dy * t, rx: sm ? lerp(r1.rx, r2.rx, t) : Math.max(0.004, cr(r0.rx, r1.rx, r2.rx, r3.rx)), rz: sm ? lerp(r1.rz, r2.rz, t) : Math.max(0.004, cr(r0.rz, r1.rz, r2.rz, r3.rz)), c: r1.c });
    }
  }
  out.push(rings[rings.length - 1]); return out;
}
class SkinB {
  constructor() { this.P = []; this.C = []; this.SI = []; this.SW = []; this.I = []; this.n = 0; }
  /* rings: top to bottom, {y, rx, rz, c:[r,g,b]}; opt: cx, cz, N, wf(y)->[[bone,w]...], mod(x,y,z,a)->[dx,dz,shade], caps */
  chain(rings, opt) {
    const N = opt.N || 20, cx = opt.cx || 0, cz = opt.cz || 0, base = this.n;
    for (const r of rings) {
      const ws = opt.wf(r.y); let sum = 0; for (const w of ws) sum += w[1]; ws.sort((p, q) => q[1] - p[1]); while (ws.length < 4) ws.push([0, 0]);
      for (let k = 0; k < N; k++) {
        const a = k / N * TAU; let x = cx + r.rx * Math.cos(a), z = cz + r.rz * Math.sin(a), sh = 1;
        if (opt.mod) { const m = opt.mod(x - cx, r.y, z - cz, a, r); x += m[0]; z += m[1]; sh = m[2]; }
        this.P.push(x, r.y, z); this.C.push(r.c[0] * sh, r.c[1] * sh, r.c[2] * sh);
        for (let q = 0; q < 4; q++) { this.SI.push(ws[q][0]); this.SW.push(sum > 0 ? ws[q][1] / sum : 0); }
      }
    }
    this.n += rings.length * N;
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N, A = base + i * N + k, A1 = base + i * N + k1, B = base + (i + 1) * N + k, B1 = base + (i + 1) * N + k1;
      this.I.push(A, A1, B, A1, B1, B);
    }
    if (opt.caps !== false) for (const top of [true, false]) {
      const ri = top ? 0 : rings.length - 1, r = rings[ri], pi = this.n++, ws = opt.wf(r.y); let sum = 0; for (const w of ws) sum += w[1]; ws.sort((p, q) => q[1] - p[1]); while (ws.length < 4) ws.push([0, 0]);
      this.P.push(cx, r.y + (top ? 0.002 : -0.002), cz); this.C.push(r.c[0], r.c[1], r.c[2]); for (let q = 0; q < 4; q++) { this.SI.push(ws[q][0]); this.SW.push(sum > 0 ? ws[q][1] / sum : 0); }
      for (let k = 0; k < N; k++) { const a = base + ri * N + k, b = base + ri * N + (k + 1) % N; if (top) this.I.push(pi, b, a); else this.I.push(pi, a, b); }
    }
  }
  /* ellipsoid blob, all weight on one bone (or wf) */
  blob(c, r, col, bone, N, M, wf) {
    const rings = []; M = M || 10; for (let i = 0; i <= M; i++) { const ph = i / M * Math.PI, sr = Math.max(0.004, Math.sin(ph)); rings.push({ y: c[1] + r[1] * Math.cos(ph), rx: r[0] * sr, rz: r[2] * sr, c: col }); }
    this.chain(rings, { cx: c[0], cz: c[2], N: N || 16, wf: wf || (() => [[BI[bone], 1]]), caps: false });
  }
  build(mat, outlineMat, thick) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.SW, 4)); g.setIndex(this.I); g.computeVertexNormals();
    const og = g.clone(), po = og.attributes.position, no = og.attributes.normal; for (let i = 0; i < po.count; i++) po.setXYZ(i, po.getX(i) + no.getX(i) * thick, po.getY(i) + no.getY(i) * thick, po.getZ(i) + no.getZ(i) * thick);
    const m = new THREE.SkinnedMesh(g, mat), o = new THREE.SkinnedMesh(og, outlineMat); m.frustumCulled = o.frustumCulled = false; m.castShadow = true; return [m, o];
  }
}

class Avatar {
  constructor(look) {
    this.look = look; this.root = new THREE.Group(); this.tumble = new THREE.Group(); this.tumble.position.y = 0.95; this.body = new THREE.Group(); this.body.position.y = -0.95;
    this.root.add(this.tumble); this.tumble.add(this.body);
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradTex(), emissive: new THREE.Color(0x000000) }); this.mats = [mat];
    const mk = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex(), emissive: new THREE.Color(0x000000) }), SK = mk(look.skin), DK = new THREE.MeshBasicMaterial({ color: 0x140e0a }); this.mats.push(SK);
    const OUTL = new THREE.MeshBasicMaterial({ color: 0x140e0a, side: THREE.BackSide });
    // skeleton: the same 17 joints, as real bones, plus 3 cloth bones that swing on their own
    const J = this.J = {}, mkj = (n, parent, x, y, z) => { const g = new THREE.Bone(); g.position.set(x, y, z); parent.add(g); J[n] = g; return g; };
    mkj('hips', this.body, 0, 0.94, 0); mkj('spine', J.hips, 0, 0.07, 0); mkj('chest', J.spine, 0, 0.16, 0); mkj('neck', J.chest, 0, 0.38, 0); mkj('head', J.neck, 0, 0.09, 0);
    for (const s of [-1, 1]) {
      const S = s < 0 ? 'L' : 'R';
      mkj('ua' + S, J.chest, s * 0.2, 0.3, 0); mkj('fa' + S, J['ua' + S], 0, -0.29, 0); mkj('h' + S, J['fa' + S], 0, -0.27, 0);
      mkj('th' + S, J.hips, s * 0.105, -0.04, 0); mkj('sh' + S, J['th' + S], 0, -0.45 * LK, 0); mkj('ft' + S, J['sh' + S], 0, -0.43 * LK, 0); mkj('cl' + S, J['sh' + S], 0, 0, 0);
    }
    mkj('clH', J.hips, 0, 0, 0);
    for (const n of ['hips', 'spine', 'chest', 'neck', 'head']) J[n].rotation.order = 'YXZ';
    // colours
    const SKc = col3(look.skin), DKc = shade3(SKc, 0.8), PAc = col3(look.pants), SHc = col3(look.shirt || look.pants), TRc = col3(look.trim), BOc = col3(look.boot || '#222'), bare = !!look.bare, TOP = bare ? SKc : SHc;
    const B = new SkinB(), G = (v) => Math.exp(-v * v);
    // torso: V-shaped, pecs, ab grooves, lats; shirt hem hangs on a cloth bone
    const tw = (y) => { const w = chainW(y, ['neck', 'chest', 'spine', 'hips'], [1.52, 1.17, 1.01], [0.04, 0.08, 0.06]); if (!bare && y < 0.97) { const c = sstep((0.97 - y) / 0.13) * 0.9; for (const q of w) q[1] *= (1 - c); w.push([BI.clH, c]); } return w; };
    const tr = []; const R = (y, rx, rz, c) => tr.push({ y, rx, rz, c });
    R(1.545, 0.062, 0.062, SKc); R(1.51, 0.115, 0.085, SKc); R(1.48, 0.17, 0.105, SKc); R(1.478, 0.17, 0.105, TOP); R(1.43, 0.19, 0.118, TOP); R(1.36, 0.19, 0.128, TOP); R(1.28, 0.178, 0.128, TOP); R(1.2, 0.16, 0.118, TOP); R(1.12, 0.145, 0.108, TOP); R(1.04, 0.136, 0.1, TOP);
    if (bare) { R(0.985, 0.138, 0.1, TOP); R(0.984, 0.14, 0.102, TRc); R(0.93, 0.148, 0.108, TRc); R(0.929, 0.15, 0.11, PAc); R(0.86, 0.158, 0.118, PAc); R(0.8, 0.135, 0.1, PAc); R(0.77, 0.06, 0.05, PAc); }
    else { R(0.95, 0.145, 0.106, TOP); R(0.86, 0.165, 0.122, TOP); R(0.8, 0.17, 0.13, TOP); R(0.799, 0.12, 0.1, PAc); R(0.77, 0.06, 0.05, PAc); }
    B.chain(densify(tr, 0.022), { N: 32, wf: tw, mod: (x, y, z, a) => {
      let dz = 0, sh = 1; if (z > 0) { dz += 0.032 * G((Math.abs(x) - 0.1) / 0.075) * G((y - 1.27) / 0.065); }                         // pecs
      if (y > 1.3 && y < 1.5) dz -= 0.012 * G((Math.abs(x) - 0.12) / 0.09);                                                            // traps / upper back mass
      if (z < 0) dz -= 0.02 * G((Math.abs(x) - 0.13) / 0.08) * G((y - 1.2) / 0.1);                                                      // lats / back
      if (bare && z > 0) { sh -= 0.2 * G((y - 1.208) / 0.014) * (Math.abs(x) < 0.19 ? 1 : 0); sh -= 0.18 * G(x / 0.011) * (y < 1.205 && y > 1.0 ? 1 : 0); for (const ay of [1.14, 1.075, 1.01]) sh -= 0.15 * G((y - ay) / 0.011) * (Math.abs(x) < 0.07 ? 1 : 0); }
      return [0, dz, Math.max(0.6, sh)]; } });
    // neck + head (bald): skull and jaw blobs, face features are small separate meshes
    const nr = []; nr.push({ y: 1.71, rx: 0.045, rz: 0.045, c: SKc }, { y: 1.66, rx: 0.062, rz: 0.06, c: SKc }, { y: 1.6, rx: 0.07, rz: 0.066, c: SKc }, { y: 1.55, rx: 0.08, rz: 0.072, c: SKc }, { y: 1.5, rx: 0.1, rz: 0.085, c: SKc });
    nr.forEach((q) => { q.rx *= 1.3; q.rz *= 1.3; }); B.chain(densify(nr, 0.025), { N: 18, wf: (y) => chainW(y, ['head', 'neck', 'chest'], [1.64, 1.55], [0.04, 0.05]), caps: false });
    B.blob([0, 1.75, 0], [0.115, 0.14, 0.125], SKc, 'head', 22, 14); B.blob([0, 1.684, 0.032], [0.083, 0.074, 0.084], SKc, 'head', 18, 10);
    for (const s of [-1, 1]) {
      const S = s < 0 ? 'L' : 'R', cx = s * 0.2, other = s * -1;
      // arm: deltoid, bicep/tricep, elbow, forearm bulge, wrist wrap
      const aw = (y) => { const w = chainW(y, ['ua' + S, 'fa' + S, 'h' + S], [1.18, 0.91], [0.06, 0.04]); const c = sstep((y - 1.4) / 0.12) * 0.55; if (c > 0) { for (const q of w) q[1] *= (1 - c); w.push([BI.chest, c]); } return w; };
      const ar = []; const A = (y, rx, rz, c) => ar.push({ y, rx, rz, c: c || SKc });
      A(1.545, 0.04, 0.04); A(1.52, 0.07, 0.068); A(1.49, 0.085, 0.08); A(1.44, 0.078, 0.078); A(1.37, 0.068, 0.07); A(1.3, 0.058, 0.06); A(1.22, 0.05, 0.052); A(1.17, 0.048, 0.05); A(1.1, 0.056, 0.054); A(1.03, 0.05, 0.048); A(0.99, 0.04, 0.04);
      A(0.97, 0.04, 0.04, TRc); A(0.93, 0.039, 0.039, TRc); A(0.929, 0.032, 0.032); A(0.9, 0.028, 0.028);
      B.chain(densify(ar, 0.025), { N: 20, cx, wf: aw, mod: (x, y, z) => [0, (y > 1.28 && y < 1.42 ? 0.014 * G((y - 1.34) / 0.05) : 0) + (y > 1.0 && y < 1.15 ? 0.006 : 0), 1] });
      B.blob([cx, 0.855, 0.006], [0.059, 0.066, 0.068], SKc, 'h' + S, 16, 10); B.blob([cx + other * 0.034, 0.865, 0.048], [0.024, 0.026, 0.034], SKc, 'h' + S, 10, 8);
      // legs: skin, then baggy pants whose lower part swings on a cloth bone, then boots
      const cxl = s * 0.105, lw = (y) => chainW(y, ['hips', 'th' + S, 'sh' + S, 'ft' + S], [0.9, fy(0.45), fy(0.02)], [0.05, 0.05, 0.035 * LK]);
      const lr = []; const Lr = (y, rx, rz) => lr.push({ y: fy(y), rx, rz, c: SKc });
      Lr(0.98, 0.1, 0.1); Lr(0.9, 0.1, 0.1); Lr(0.78, 0.092, 0.095); Lr(0.66, 0.082, 0.09); Lr(0.55, 0.07, 0.075); Lr(0.47, 0.058, 0.064); Lr(0.42, 0.056, 0.062); Lr(0.34, 0.06, 0.07); Lr(0.22, 0.046, 0.05); Lr(0.1, 0.036, 0.04); Lr(0.05, 0.032, 0.035);
      B.chain(densify(lr, 0.03), { N: 18, cx: cxl, wf: lw, mod: (x, y) => [0, (y > 0.58 && y < 0.78 ? 0.014 * G((y - 0.68) / 0.08) : 0) - (y > 0.25 && y < 0.42 ? 0.016 * G((y - 0.33) / 0.06) : 0), 1] });
      const cb = 'cl' + S, pw = (y) => { const w = chainW(y, ['hips', 'th' + S, 'sh' + S], [0.9, fy(0.47)], [0.05, 0.06]), c = sstep((fy(0.47) - y) / (0.3 * LK)) * 0.96; for (const q of w) if (q[0] === BI['sh' + S]) { w.push([BI[cb], q[1] * c]); q[1] *= (1 - c); } return w; };
      const pr = []; const P = (y, rx, rz, c) => pr.push({ y: fy(y), rx, rz, c: c || PAc });
      P(1.0, 0.14, 0.13); P(0.93, 0.138, 0.128); P(0.85, 0.135, 0.126); P(0.7, 0.122, 0.118); P(0.56, 0.108, 0.108); P(0.47, 0.1, 0.1);
      if (look.capri) { P(0.4, 0.097, 0.097); P(0.365, 0.092, 0.092); P(0.364, 0.092, 0.092, TRc); P(0.335, 0.088, 0.088, TRc); P(0.334, 0.088, 0.088); P(0.31, 0.075, 0.075); P(0.295, 0.05, 0.05); }
      else { P(0.36, 0.098, 0.098); P(0.27, 0.1, 0.1); P(0.21, 0.098, 0.098); P(0.19, 0.094, 0.094); P(0.189, 0.098, 0.098, TRc); P(0.165, 0.092, 0.092, TRc); P(0.164, 0.09, 0.09); P(0.14, 0.075, 0.075); P(0.115, 0.058, 0.058); P(0.1, 0.03, 0.03); }
      B.chain(densify(pr, 0.03), { N: 22, cx: cxl, wf: pw, mod: (x, y, z) => [0, 0, 1] });
      if (!bare) { const br = []; br.push({ y: fy(0.25), rx: 0.074, rz: 0.078, c: BOc }, { y: fy(0.225), rx: 0.076, rz: 0.08, c: BOc }, { y: fy(0.224), rx: 0.079, rz: 0.083, c: TRc }, { y: fy(0.2), rx: 0.079, rz: 0.083, c: TRc }, { y: fy(0.199), rx: 0.076, rz: 0.08, c: BOc }, { y: fy(0.1), rx: 0.07, rz: 0.075, c: BOc }, { y: fy(0.03), rx: 0.06, rz: 0.07, c: BOc });
        B.chain(densify(br, 0.03), { N: 16, cx: cxl, wf: (y) => chainW(y, ['sh' + S, 'ft' + S], [fy(0.02)], [0.05]) }); }
      B.blob([cxl, fy(-0.005), 0.062], [0.067, 0.064, 0.148], bare ? DKc : BOc, 'ft' + S, 18, 12);
    }
    const [m, o] = B.build(mat, OUTL, 0.0135); this.body.add(m); this.body.add(o); this.root.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(BONES.map((n) => J[n])); m.bind(sk); o.bind(sk); this.skin = m;
    // face features (small, un-skinned, parented to the head bone)
    const part = (j, geo, mt, x, y, z, sx, sy, sz, w) => { const g = solid(geo, mt, sx, sy, sz, w == null ? 0.008 : w); g.position.set(x, y, z); j.add(g); return g; };
    part(J.head, GSH, SK, 0, 0.082, 0.106, 0.019, 0.036, 0.028, 0); part(J.head, GSH, DK, 0, 0.13, 0.099, 0.056, 0.012, 0.02, 0);
    for (const s of [-1, 1]) { part(J.head, GSH, DK, s * 0.042, 0.108, 0.102, 0.013, 0.011, 0.01, 0); part(J.head, GSH, SK, s * 0.1, 0.09, 0, 0.016, 0.034, 0.024, 0.004); }
    // cloth: hanging chains that lag behind the body in world space
    const mkc = (bone, L, mx) => ({ bone, L, mx, p: new THREE.Vector3(), v: new THREE.Vector3(), init: false });
    this.cloth = [mkc(J.clL, 0.4, 0.75), mkc(J.clR, 0.4, 0.75), mkc(J.clH, 0.14, 0.8)];
    this.pin = 0; this.t = Math.random() * 9; this.ph = 0; this.flash = 0; this.stiff = 1; this.lie = 0; this.snap = true;
    this.S = new Float32Array(NP); this.V = new Float32Array(NP); this.T = new Float32Array(NP);
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.03; this.root.add(this.blob);
  }
  /* loose clothing: each chain is a spring-damped point hanging from its bone; the bone is rotated toward it */
  clothStep(dt) {
    const k = 150 * TUNE.cloth, c = 9 * TUNE.clothDamp * Math.sqrt(TUNE.cloth), gm = clamp(0.3 * TUNE.clothSway, 0, 0.9), n = 2, h = dt / n;
    for (const cl of this.cloth) {
      const b = cl.bone, par = b.parent; b.getWorldPosition(_ta); par.getWorldQuaternion(_tq); _tb.copy(_DOWN).applyQuaternion(_tq);
      const tx = _ta.x + (_tb.x * (1 - gm) + _DOWN.x * gm) * cl.L, ty = _ta.y + (_tb.y * (1 - gm) + _DOWN.y * gm) * cl.L, tz = _ta.z + (_tb.z * (1 - gm) + _DOWN.z * gm) * cl.L;
      if (!cl.init || Math.hypot(cl.p.x - tx, cl.p.y - ty, cl.p.z - tz) > 1.5 || this.snap) { cl.p.set(tx, ty, tz); cl.v.set(0, 0, 0); cl.init = true; }
      for (let i = 0; i < n; i++) {
        cl.v.x += (k * (tx - cl.p.x) - c * cl.v.x) * h; cl.v.y += (k * (ty - cl.p.y) - c * cl.v.y) * h; cl.v.z += (k * (tz - cl.p.z) - c * cl.v.z) * h;
        cl.p.x += cl.v.x * h; cl.p.y += cl.v.y * h; cl.p.z += cl.v.z * h;
        let dx = cl.p.x - _ta.x, dy = cl.p.y - _ta.y, dz = cl.p.z - _ta.z; const l = Math.hypot(dx, dy, dz) || 1; cl.p.set(_ta.x + dx / l * cl.L, _ta.y + dy / l * cl.L, _ta.z + dz / l * cl.L);
      }
      _tb.set(cl.p.x - _ta.x, cl.p.y - _ta.y, cl.p.z - _ta.z).normalize(); _tq2.copy(_tq).invert(); _tb.applyQuaternion(_tq2);
      const q = b.quaternion.setFromUnitVectors(_DOWN, _tb), ang = 2 * Math.acos(clamp(q.w, -1, 1));
      if (ang > cl.mx) { _tq.identity(); _tq.slerp(q, cl.mx / ang); q.copy(_tq); }
      b.quaternion.copy(q); b.updateMatrixWorld(true);
    }
  }
  wp(name) { this.J[name].getWorldPosition(_tv); return { x: _tv.x, y: _tv.y, z: _tv.z }; }

  /* write target pose for the current state */
  setPose(st) {
    const T = this.T, t = this.t; T.fill(0);
    const set = (n, x, y, z) => { const i = IX[n]; T[i] = x; T[i + 1] = y; T[i + 2] = z; };
    const add = (n, x, y, z) => { const i = IX[n]; T[i] += x; T[i + 1] += y; T[i + 2] += z; };
    const mix = (n, x, y, z, k) => { const i = IX[n]; T[i] = lerp(T[i], x, k); T[i + 1] = lerp(T[i + 1], y, k); T[i + 2] = lerp(T[i + 2], z, k); };
    const br = Math.sin(t * 2.2), sway = Math.sin(t * 1.3), bob = Math.sin(t * 5);
    const relaxed = () => { // loose, weight-shifting idle
      T[K_HY] = -0.025 + 0.008 * br; set('hips', 0.02, 0.12 * sway, 0.04 * sway); set('spine', 0.05 + 0.02 * br, -0.06 * sway, 0); set('chest', 0.03 + 0.015 * br, 0.04 * sway, -0.025 * sway); set('neck', -0.05, 0.1 * sway, 0); set('head', 0, -0.05 * sway, 0);
      set('uaL', 0.1 + 0.05 * sway, 0, -0.13); set('faL', -0.3 + 0.04 * br, 0, 0); set('uaR', 0.06 - 0.05 * sway, 0, 0.13); set('faR', -0.34 + 0.04 * br, 0, 0);
      set('thL', -0.05 + 0.03 * sway, 0, -0.06); set('shL', 0.08, 0, 0); set('thR', 0.06 - 0.03 * sway, 0, 0.06); set('shR', 0.1, 0, 0); set('ftL', -0.05, 0, 0); set('ftR', -0.08, 0, 0);
    };
    const stance = st.stance | 0;
    const guard = () => { // bouncy fighting stance, with unlockable variants
      T[K_HY] = -0.08 + 0.016 * bob;
      set('hips', 0.04, 0.32, 0.03 * sway); set('spine', 0.12, -0.22, 0); set('chest', 0.06 + 0.015 * br, -0.14, 0); set('neck', -0.1, 0.1, 0); set('head', 0, 0, 0);
      set('uaL', -1.1 + 0.05 * br, 0, -0.14); set('faL', -1.9 + 0.08 * bob, 0, 0); set('uaR', -0.9 + 0.05 * br, 0, 0.2); set('faR', -2.1 + 0.08 * bob, 0, 0);
      set('thL', -0.45 + 0.05 * bob, 0, -0.1); set('shL', 0.62, 0, 0); set('ftL', -0.12, 0, 0); set('thR', 0.35 - 0.05 * bob, 0, 0.1); set('shR', 0.5, 0, 0); set('ftR', -0.7, 0, 0);
      if (stance === 1) { // wide horse stance, fists at the ribs
        T[K_HY] = -0.24 + 0.012 * bob; set('hips', 0, 0.12, 0); set('spine', 0.05, -0.1, 0); set('chest', 0.02, -0.06, 0); set('uaL', -0.5, 0, -0.35); set('faL', -2.3, 0, 0); set('uaR', -1.0, 0, 0.3); set('faR', -1.9, 0, 0);
        set('thL', -0.35, 0, -0.62); set('shL', 0.85, 0, 0); set('ftL', -0.45, 0, 0.3); set('thR', -0.35, 0, 0.62); set('shR', 0.85, 0, 0); set('ftR', -0.45, 0, -0.3);
      } else if (stance === 2) { // low bending stance: lead arm out, rear arm drawn back, deep staggered legs
        T[K_HY] = -0.3 + 0.014 * bob; set('hips', 0.06, 0.5, 0); set('spine', 0.3, -0.38, 0); set('chest', 0.1, -0.3, 0); set('neck', -0.28, 0.2, 0); set('uaL', -1.5, 0, -0.2); set('faL', -0.25 + 0.05 * br, 0, 0); set('uaR', 0.35, 0, 0.55); set('faR', -1.5, 0, 0);
        set('thL', -1.0, 0, -0.22); set('shL', 1.15, 0, 0); set('ftL', -0.15, 0, 0); set('thR', 0.55, 0, 0.3); set('shR', 0.7, 0, 0); set('ftR', -0.35, 0, 0);
      } else if (stance === 3) { // upright monk guard, open palms
        T[K_HY] = -0.05 + 0.01 * bob; set('hips', 0, 0.2, 0); set('spine', 0.02, -0.1, 0); set('chest', 0, -0.08, 0); set('neck', -0.02, 0.05, 0); set('uaL', -1.25, 0, -0.35); set('faL', -1.25, 0, 0); set('uaR', -1.0, 0, 0.45); set('faR', -1.5, 0, 0);
        set('thL', -0.28, 0, -0.1); set('shL', 0.4, 0, 0); set('ftL', -0.1, 0, 0); set('thR', 0.28, 0, 0.1); set('shR', 0.4, 0, 0); set('ftR', -0.3, 0, 0);
      }
    };
    const an = st.anim, u = st.u || 0;
    if (an === 'run') { // hunched sprint: deep forward lean, wide arm pumps, high knee drive, counter-twisting shoulders
      const A = st.spd > 0.05 ? clamp(Math.pow(st.spd, 0.75) * 1.0 + 0.1, 0, 1.2) : 0, p = this.ph, s = Math.sin(p), c = Math.cos(p), ln = 0.5 * A;
      T[K_HY] = -0.1 - 0.16 * A * Math.abs(c) * TUNE.bob;
      set('hips', 0.1 * A, 0.42 * s * A, 0.16 * s * A); set('spine', ln * 0.65, -0.28 * s * A, -0.08 * s * A); set('chest', ln * 0.45, -0.5 * s * A, 0.06 * s * A); set('neck', -ln * 0.7, 0.3 * s * A, 0); set('head', 0, 0.08 * s * A, 0);
      set('thL', -s * 1.8 * A - 0.14 * A, 0, -0.1); set('thR', s * 1.8 * A - 0.14 * A, 0, 0.1);
      set('shL', Math.max(0, 0.1 + A * (0.5 + 1.45 * Math.sin(p + 1.1))), 0, 0); set('shR', Math.max(0, 0.1 + A * (0.5 + 1.45 * Math.sin(p + 1.1 + Math.PI))), 0, 0);
      set('ftL', -(T[IX.thL] + T[IX.shL]) * 0.6, 0, 0); set('ftR', -(T[IX.thR] + T[IX.shR]) * 0.6, 0, 0);
      set('uaL', s * 1.6 * A - 0.15, 0, -0.3); set('uaR', -s * 1.6 * A - 0.15, 0, 0.3); set('faL', -1.2 - 0.6 * s * A, 0, 0); set('faR', -1.2 + 0.6 * s * A, 0, 0);
    } else if (an === 'crouch') { // landing / low ready: very wide, hips almost on heels, fingertips toward the floor
      const k = 1 - seg(u, 0.55, 1); T[K_HY] = -0.5 * k; set('hips', 0.2 * k, 0, 0); set('spine', 0.6 * k, 0, 0); set('chest', 0.25 * k, 0, 0); set('neck', -0.5 * k, 0, 0);
      set('uaL', 0.2 * k, 0, -0.75 * k); set('faL', -0.5 * k, 0, 0); set('uaR', 0.2 * k, 0, 0.75 * k); set('faR', -0.5 * k, 0, 0);
      set('thL', -1.35 * k, 0, -0.62 * k); set('shL', 2.1 * k, 0, 0); set('ftL', -0.6 * k, 0, 0); set('thR', -1.35 * k, 0, 0.62 * k); set('shR', 2.1 * k, 0, 0); set('ftR', -0.6 * k, 0, 0);
    } else if (an === 'slide') { // low ground slide: one hand down, lead leg out straight, rear leg folded under
      T[K_HY] = -0.58; set('hips', 0.25, 0.25, 0); set('spine', 0.5, -0.2, 0); set('chest', 0.3, -0.25, 0); set('neck', -0.6, 0.1, 0);
      set('uaL', 0.3, 0, -0.7); set('faL', -0.2, 0, 0); set('uaR', -1.0, 0, 0.5); set('faR', -1.5, 0, 0);
      set('thL', -1.55, 0, -0.18); set('shL', 0.05, 0, 0); set('ftL', 0.5, 0, 0); set('thR', -0.9, 0, 0.35); set('shR', 2.3, 0, 0); set('ftR', -0.4, 0, 0);
    } else if (an === 'lunge') { // wide-legged lunge strike (front arm drives out)
      const w = seg(u, 0, 0.3) * (1 - seg(u, 0.3, 0.5)), k = seg(u, 0.3, 0.5) * (1 - seg(u, 0.7, 1)), S = st.i === 1 ? 'R' : 'L', O = S === 'L' ? 'R' : 'L', sg = S === 'L' ? 1 : -1;
      T[K_HY] = -0.3 * (0.4 + k) - 0.05 * w; set('hips', 0.1, sg * (0.5 * k - 0.3 * w), 0); set('spine', 0.25 * k - 0.1 * w, sg * (-0.4 * k + 0.3 * w), 0); set('chest', 0.15 * k, sg * -0.5 * k, 0); set('neck', -0.2, 0, 0);
      set('th' + S, -1.15 * (0.5 + k), 0, -sg * 0.3 * (0.5 + k)); set('sh' + S, 1.6 * (0.5 + k), 0, 0); set('ft' + S, -0.3, 0, 0); set('th' + O, 0.7 * (0.4 + k), 0, sg * 0.25); set('sh' + O, 0.15, 0, 0); set('ft' + O, -0.5, 0, 0);
      set('ua' + S, lerp(-1.1, -1.55, k) + 0.8 * w, 0, -sg * 0.15); set('fa' + S, lerp(-1.9, -0.1, k), 0, 0); set('ua' + O, 0.5 * k - 0.3, 0, sg * 0.6); set('fa' + O, -1.0, 0, 0);
    } else if (an === 'highkick') { // spinning high kick: hips whip around, leg whips overhead
      guard(); const w = seg(u, 0, 0.3) * (1 - seg(u, 0.3, 0.45)), k = seg(u, 0.3, 0.45) * (1 - seg(u, 0.7, 1));
      T[K_HY] = -0.1 + 0.08 * k; set('hips', -0.1 * k, 1.9 * k - 0.9 * w, 0); set('spine', -0.55 * k + 0.2 * w, 0.7 * k, 0.15 * k); set('chest', -0.3 * k, 0.5 * k, 0); set('neck', 0.15 * k, 0, 0);
      set('thR', lerp(0.3, -2.3, k) + 0.9 * w, 0, 0.2 * k); set('shR', lerp(0.5, 0.05, k) + 1.4 * w, 0, 0); set('ftR', 0.7 * k, 0, 0); set('thL', -0.35, 0, -0.1); set('shL', 0.5 + 0.5 * k, 0, 0);
      set('uaL', -0.2, 0, -1.4 * k - 0.2 * w); set('uaR', -0.3, 0, 1.4 * k); set('faL', -0.3, 0, 0); set('faR', -0.3, 0, 0);
    } else if (an === 'air') {
      const up = st.vy > 0.5; T[K_HY] = up ? 0.03 : -0.02; set('spine', 0.1, 0, 0); set('chest', 0.05, 0, 0); set('neck', -0.1, 0, 0);
      set('thL', up ? -1.15 : -0.5, 0, -0.15); set('shL', up ? 1.35 : 0.5, 0, 0); set('ftL', -0.3, 0, 0); set('thR', up ? 0.15 : 0.3, 0, 0.15); set('shR', up ? 0.7 : 0.4, 0, 0); set('ftR', -0.3, 0, 0);
      set('uaL', up ? -2.2 : -0.5, 0, -0.95); set('uaR', up ? -2.2 : -0.5, 0, 0.95); set('faL', -0.5, 0, 0); set('faR', -0.5, 0, 0);
    } else if (an === 'flip') {
      T[K_HY] = 0.02; set('spine', 0.2, 0, 0); set('uaL', -2.2, 0, -0.6); set('uaR', -2.2, 0, 0.6); set('thL', -0.8, 0, -0.1); set('shL', 1.0, 0, 0); set('thR', -0.4, 0, 0.1); set('shR', 0.7, 0, 0);
      const k = seg(u, 0.04, 0.22) * (1 - seg(u, 0.78, 0.96)); // tuck in the middle of the somersault, open to land
      mix('spine', 0.6, 0, 0, k); mix('chest', 0.3, 0, 0, k); mix('neck', 0.35, 0, 0, k); mix('uaL', -1.1, 0, -0.3, k); mix('uaR', -1.1, 0, 0.3, k); mix('faL', -2.0, 0, 0, k); mix('faR', -2.0, 0, 0, k);
      mix('thL', -1.8, 0, -0.12, k); mix('thR', -1.7, 0, 0.12, k); mix('shL', 2.1, 0, 0, k); mix('shR', 2.0, 0, 0, k); mix('ftL', -0.5, 0, 0, k); mix('ftR', -0.5, 0, 0, k);
    } else if (an === 'airkick') {
      const k = seg(u, 0, 0.3); set('spine', -0.3 * k, 0, 0); set('hips', -0.1 * k, 0, 0); T[K_HY] = 0.02;
      set('thR', lerp(0.2, -1.55, k), 0, 0.1); set('shR', lerp(0.4, 0.1, k), 0, 0); set('ftR', 0.5 * k, 0, 0); set('thL', lerp(-0.2, -0.3, k), 0, -0.1); set('shL', lerp(0.5, 1.6, k), 0, 0);
      set('uaL', -0.5, 0, -1.05); set('uaR', -0.7, 0, 1.05); set('faL', -0.7, 0, 0); set('faR', -0.7, 0, 0);
    } else if (an === 'sweep') { // bending sweep: a leg arcs through (i 0 left, 1 right) or both arms swing overhead and down (i 2); the power leaves along the arc
      guard(); const i = st.i | 0, w = seg(u, 0, 0.38) * (1 - seg(u, 0.38, 0.55)), k = seg(u, 0.38, 0.55) * (1 - seg(u, 0.7, 1));
      if (i < 2) {
        const L = i === 0, S = L ? 'L' : 'R', O = L ? 'R' : 'L', out = L ? -1 : 1, sg = L ? 1 : -1;
        T[K_HY] = -0.06 - 0.22 * (w + k); set('hips', 0.04, sg * (0.6 * w - 1.0 * k), 0); set('spine', 0.1 + 0.25 * w - 0.4 * k, sg * (-0.3 * w + 0.5 * k), sg * 0.12 * k); set('chest', 0.05, sg * (-0.4 * w + 0.7 * k), 0); set('neck', -0.1 + 0.2 * k, 0, 0);
        set('th' + S, lerp(0.35, -1.75, k) + 1.1 * w, 0, out * lerp(0.5 * w + 0.1, -0.3, k)); set('sh' + S, lerp(0.5, 0.1, k) + 1.3 * w, 0, 0); set('ft' + S, 0.5 * k - 0.5 * w, 0, 0);
        set('th' + O, -0.3 - 0.1 * (w + k), 0, -out * 0.1); set('sh' + O, 0.9 * (w + k) + 0.2, 0, 0); set('ft' + O, -0.2, 0, 0);
        set('ua' + O, lerp(-1.1, 0.5, k) - 0.4 * w, 0, -out * lerp(0.3, 0.9, k)); set('fa' + O, -0.8, 0, 0); set('ua' + S, lerp(-1.2, -1.9, k), 0, out * 0.2); set('fa' + S, -1.1, 0, 0);
      } else {
        T[K_HY] = -0.08 - 0.2 * k; set('spine', -0.3 * w + 0.7 * k, 0, 0); set('chest', -0.15 * w + 0.35 * k, 0, 0); set('neck', -0.2 * w, 0, 0); set('hips', 0.05, 0, 0);
        for (const S of ['L', 'R']) { const o = S === 'L' ? -1 : 1; set('ua' + S, lerp(-3.0 * w - 1.1 * (1 - w), -0.45, k), 0, o * (0.25 + 0.6 * k)); set('fa' + S, lerp(-0.6, -0.15, k), 0, 0); }
        set('thL', -0.35 - 0.5 * k, 0, -0.15); set('shL', 0.5 + 0.7 * k, 0, 0); set('thR', 0.4 * k, 0, 0.15); set('shR', 0.5 + 0.4 * k, 0, 0); set('ftR', -0.5, 0, 0);
      }
    } else if (an === 'skystrike') { // launch, arch back, then bend forward into a flying leg strike with arms flung out
      const c = seg(u, 0, 0.12) * (1 - seg(u, 0.14, 0.26)), w = seg(u, 0.14, 0.34) * (1 - seg(u, 0.34, 0.46)), k = seg(u, 0.34, 0.46) * (1 - seg(u, 0.78, 1));
      T[K_HY] = -0.32 * c + 0.05 * k; set('hips', 0.1 * c - 0.1 * w, 0.2 * k, 0); set('spine', 0.3 * c - 0.45 * w + 0.5 * k, 0.25 * k, 0); set('chest', 0.1 * c - 0.25 * w + 0.35 * k, 0.4 * k, 0); set('neck', -0.2 * k, 0, 0);
      set('thR', lerp(0.3 * c, -1.9, k) + 0.9 * w, 0, 0.1 + 0.25 * k); set('shR', lerp(0.6 * c, 0.05, k) + 1.4 * w, 0, 0); set('ftR', 0.6 * k, 0, 0); set('thL', -1.4 * c - 0.6 * k + 0.2, 0, -0.1); set('shL', 1.7 * c + 0.9 * k, 0, 0); set('ftL', -0.4, 0, 0);
      set('uaL', -0.4 * c - 0.5 * w + 0.2 * k, 0, -0.5 - 0.9 * k - 0.4 * w); set('faL', -0.4, 0, 0); set('uaR', -1.0 * c + 0.3 * w - 1.5 * k, 0, 0.5 + 0.2 * k); set('faR', -0.6 + 0.5 * k, 0, 0);
    } else if (an === 'win') { // victory flex
      const f = Math.sin(t * 3) * 0.04; T[K_HY] = -0.02; set('spine', -0.12, 0, 0); set('chest', -0.15 + f, 0, 0); set('neck', -0.15, 0, 0); set('head', -0.05, 0, 0);
      set('uaL', -2.5, 0, -0.9 + f); set('faL', -2.1, 0, 0); set('uaR', -2.5, 0, 0.9 - f); set('faR', -2.1, 0, 0); set('thL', -0.05, 0, -0.2); set('thR', 0.05, 0, 0.2); set('shL', 0.1, 0, 0); set('shR', 0.15, 0, 0);
    } else if (an === 'dash') {
      T[K_HY] = -0.3; set('hips', 0.25, 0, 0); set('spine', 0.55, 0, 0); set('chest', 0.3, 0, 0); set('neck', -0.7, 0, 0);
      set('uaL', 1.0, 0, -0.1); set('uaR', 1.0, 0, 0.1); set('faL', -0.4, 0, 0); set('faR', -0.4, 0, 0);
      set('thL', 0.9, 0, -0.05); set('shL', 0.3, 0, 0); set('ftL', -0.9, 0, 0); set('thR', -0.6, 0, 0.05); set('shR', 0.2, 0, 0); set('ftR', 0.3, 0, 0);
    } else if (an === 'punch') {
      guard(); const w = seg(u, 0, 0.3) * (1 - seg(u, 0.3, 0.5)), k = seg(u, 0.3, 0.5) * (1 - seg(u, 0.62, 1));
      if (st.i === 0) { add('uaL', -0.4 * k + 0.4 * w, 0, 0); set('faL', lerp(-1.9, -0.12, k), 0, 0); add('chest', 0, -0.4 * k, 0); add('hips', 0.1 * k, -0.2 * k, 0); add('spine', 0.12 * k, 0, 0); }
      else if (st.i === 1) { add('uaR', -0.7 * k + 0.45 * w, 0, 0); set('faR', lerp(-2.1, -0.1, k), 0, 0); add('chest', 0.1 * k, 0.7 * k, 0); add('hips', 0, 0.6 * k, 0); add('spine', 0.16 * k, 0.25 * k, 0); set('thR', 0.35 - 0.35 * k, 0, 0.08); }
      else { const sp = seg(u, 0.1, 0.7); set('thR', lerp(0.35, -1.55, k) + 0.5 * w, 0, lerp(0.08, 0.7, k)); set('shR', lerp(0.5, 0.05, k) + 0.5 * w, 0, 0); set('ftR', lerp(-0.7, 0.4, k), 0, 0); add('spine', -0.3 * k, 0, 0); add('chest', -0.1 * k, 0.3 * k * (1 - sp), 0); T[K_HY] += 0.1 * k; set('uaR', -0.5 - 0.3 * k, 0, 0.9 * k + 0.2); set('uaL', -0.6, 0, -0.9 * k - 0.1); }
    } else if (an === 'kick') {
      guard(); const w = seg(u, 0, 0.35) * (1 - seg(u, 0.35, 0.55)), k = seg(u, 0.35, 0.55) * (1 - seg(u, 0.7, 1));
      set('thR', lerp(0.35, -1.6, k) + 0.6 * w, 0, 0.08); set('shR', lerp(0.5, 0.1, k) + 0.9 * w, 0, 0); add('spine', -0.35 * k, 0, 0); add('uaL', 0.6 * k, 0, -0.5 * k);
    } else if (an === 'throw') {
      guard(); const w = seg(u, 0, 0.4) * (1 - seg(u, 0.4, 0.6)), k = seg(u, 0.4, 0.6) * (1 - seg(u, 0.8, 1));
      for (const S of ['L', 'R']) { set('ua' + S, lerp(-1.1, -1.55, k) + 0.9 * w, 0, S === 'L' ? -0.15 : 0.15); set('fa' + S, lerp(-1.9, -0.1, k) + 0.4 * w, 0, 0); }
      add('spine', 0.15 * k - 0.15 * w, 0, 0); add('chest', 0, 0.2 * k - 0.3 * w, 0);
    } else if (an === 'push') {
      guard(); const w = seg(u, 0, 0.35) * (1 - seg(u, 0.35, 0.5)), k = seg(u, 0.35, 0.5) * (1 - seg(u, 0.8, 1));
      for (const S of ['L', 'R']) { set('ua' + S, lerp(-0.9, -1.5, k) + 1.2 * w, 0, S === 'L' ? -0.3 : 0.3); set('fa' + S, lerp(-1.6, -0.05, k), 0, 0); }
      add('spine', 0.3 * k - 0.2 * w, 0, 0); T[K_HY] -= 0.1 * k; set('thL', -0.7 * k - 0.3, 0, -0.1); set('shL', 0.8 * k + 0.4, 0, 0);
    } else if (an === 'slam') {
      T[K_HY] = -0.1; const up = seg(u, 0, 0.4), dn = seg(u, 0.4, 0.55), rec = seg(u, 0.7, 1);
      set('hips', 0.1, 0, 0); set('spine', lerp(-0.2, 0.55, dn) * (1 - rec), 0, 0); set('chest', lerp(-0.1, 0.3, dn) * (1 - rec), 0, 0); set('neck', -0.2, 0, 0);
      const arm = lerp(lerp(-1.1, -3.0, up), -0.35, dn); for (const S of ['L', 'R']) { set('ua' + S, arm, 0, S === 'L' ? -0.2 : 0.2); set('fa' + S, lerp(-1.9, -0.3, up), 0, 0); }
      T[K_HY] -= 0.2 * dn * (1 - rec); set('thL', -0.6 * dn - 0.2, 0, -0.2); set('shL', 0.9 * dn + 0.3, 0, 0); set('thR', -0.3 * dn + 0.2, 0, 0.2); set('shR', 0.7 * dn + 0.3, 0, 0); set('ftL', -0.2, 0, 0); set('ftR', -0.3, 0, 0);
    } else if (an === 'stream') {
      guard(); const k = seg(u, 0, 0.12), sh = Math.sin(t * 40) * 0.03;
      for (const S of ['L', 'R']) { set('ua' + S, lerp(-1.1, -1.45, k) + sh, 0, S === 'L' ? -0.12 : 0.12); set('fa' + S, lerp(-1.9, -0.15, k), 0, 0); }
      add('spine', 0.12 * k, 0, 0); T[K_HY] -= 0.05 * k;
    } else if (an === 'charge') { // crouched, arms out: lightning gathers
      const k = seg(u, 0, 0.25), tr = Math.sin(t * 55) * 0.03;
      T[K_HY] = -0.4 * k; set('spine', 0.25 * k, 0, 0); set('chest', 0.1 * k, 0, 0); set('neck', -0.35 * k, 0, 0); set('uaL', -0.5 * k + tr, 0, -1.0 * k); set('uaR', -0.5 * k - tr, 0, 1.0 * k); set('faL', -1.2 * k, 0, 0); set('faR', -1.2 * k, 0, 0);
      set('thL', -1.2 * k, 0, -0.5 * k); set('shL', 1.9 * k, 0, 0); set('thR', -1.2 * k, 0, 0.5 * k); set('shR', 1.9 * k, 0, 0); set('ftL', -0.5 * k, 0, 0); set('ftR', -0.5 * k, 0, 0);
      const rel = seg(u, 0.55, 0.7); mix('uaR', -1.5, 0, 0.1, rel); mix('faR', -0.1, 0, 0, rel); mix('uaL', -1.4, 0, -0.1, rel); mix('faL', -0.1, 0, 0, rel); T[K_HY] += 0.25 * rel;
    } else if (an === 'armor') { // flex: stone plates form
      const k = seg(u, 0, 0.5); T[K_HY] = -0.12 * k; set('spine', -0.1 * k, 0, 0); set('chest', -0.12 * k, 0, 0); set('uaL', -0.25 * k, 0, -1.25 * k); set('faL', -2.5 * k, 0, 0); set('uaR', -0.25 * k, 0, 1.25 * k); set('faR', -2.5 * k, 0, 0);
      set('thL', -0.2 * k, 0, -0.4 * k); set('shL', 0.4 * k, 0, 0); set('thR', 0.2 * k, 0, 0.4 * k); set('shR', 0.4 * k, 0, 0);
    } else if (an === 'raise') {
      const dn = seg(u, 0, 0.3), up = seg(u, 0.3, 0.55); T[K_HY] = -0.3 * dn * (1 - up) + 0.04 * up; set('spine', 0.3 * dn * (1 - up), 0, 0);
      for (const S of ['L', 'R']) { set('ua' + S, lerp(0.4, -2.7, up), 0, S === 'L' ? -0.3 : 0.3); set('fa' + S, -0.3 * up, 0, 0); }
      set('thL', -0.6 * dn * (1 - up), 0, -0.2); set('shL', 1.1 * dn * (1 - up), 0, 0); set('thR', 0.3 * dn * (1 - up), 0, 0.2); set('shR', 1.0 * dn * (1 - up), 0, 0);
    } else if (an === 'jet') {
      T[K_HY] = -0.1; set('spine', 1.2, 0, 0); set('chest', 0.25, 0, 0); set('neck', -1.1, 0, 0); set('hips', 0.2, 0, 0);
      set('uaL', -2.9, 0, -0.1); set('uaR', -2.9, 0, 0.1); set('faL', -0.1, 0, 0); set('faR', -0.1, 0, 0);
      set('thL', 0.5, 0, -0.06); set('shL', 0.1, 0, 0); set('ftL', 0.3, 0, 0); set('thR', 0.6, 0, 0.06); set('shR', 0.15, 0, 0); set('ftR', 0.3, 0, 0);
    } else if (an === 'fly') { // riding an elemental ball: firm wide stance, knees soft, torso leaning into the flight, arms out for balance
      const wob = Math.sin(t * 3.1) * 0.025; T[K_HY] = -0.09 + wob; set('hips', 0.07, 0.1, 0); set('spine', 0.3, -0.05, 0); set('chest', 0.12, -0.04, 0); set('neck', -0.34, 0, 0);
      set('uaL', -0.5, 0, -1.0 + wob); set('faL', -0.5, 0, 0); set('uaR', -0.5, 0, 1.0 - wob); set('faR', -0.5, 0, 0);
      set('thL', -0.3, 0, -0.3); set('shL', 0.55, 0, 0); set('ftL', -0.2, 0, 0); set('thR', -0.3, 0, 0.3); set('shR', 0.55, 0, 0); set('ftR', -0.2, 0, 0);
    } else if (an === 'cling') { // hanging and swinging gently on the wall
      const cl = Math.sin(t * 6) * 0.25 * (st.climb || 0), sw = Math.sin(t * 2.2); T[K_HY] = -0.1; set('spine', -0.1, 0, 0.05 * sw); set('neck', 0.3, 0, 0);
      set('uaL', -2.8 + cl, 0, -0.35); set('uaR', -2.8 - cl, 0, 0.35); set('faL', -0.3, 0, 0); set('faR', -0.3, 0, 0);
      set('thL', -0.9 - cl + 0.22 * sw, 0, -0.2); set('shL', 1.5, 0, 0); set('thR', -0.6 + cl - 0.22 * sw, 0, 0.2); set('shR', 1.2, 0, 0); set('ftL', -0.4, 0, 0); set('ftR', -0.4, 0, 0);
    } else if (an === 'mantle') { // vault: planted hand, hips thrown high, legs swing over to the side
      const sw = Math.sin(t * 7) * 0.1; T[K_HY] = -0.05; set('hips', 0.15, 0, 0.35); set('spine', 0.9, 0, -0.25); set('chest', 0.3, 0.3, -0.2); set('neck', -0.7, 0, 0);
      set('uaL', -2.4, 0, -0.25); set('faL', -0.2, 0, 0); set('uaR', -1.7 + sw, 0, 0.6); set('faR', -0.4, 0, 0);
      set('thL', -1.5, 0, -0.45); set('shL', 1.7, 0, 0); set('ftL', -0.3, 0, 0); set('thR', -0.6, 0, 0.8); set('shR', 0.6, 0, 0); set('ftR', 0.3, 0, 0);
    } else if (an === 'surf') {
      T[K_HY] = -0.28; set('hips', 0.05, 0.5, 0); set('spine', 0.2, -0.4, 0); set('chest', 0.1, -0.3, 0);
      set('uaL', -0.6, 0, -1.1); set('uaR', -0.3, 0, 1.2); set('faL', -0.3, 0, 0); set('faR', -0.3, 0, 0);
      set('thL', -0.9, 0, -0.35); set('shL', 1.5, 0, 0); set('ftL', -0.5, 0, 0); set('thR', 0.2, 0, 0.35); set('shR', 0.9, 0, 0); set('ftR', -0.5, 0, 0);
    } else if (an === 'spin') {
      T[K_HY] = -0.06; set('spine', 0.1, 0, 0); set('uaL', 0, 0, -1.45); set('uaR', 0, 0, 1.45); set('faL', -0.1, 0, 0); set('faR', -0.1, 0, 0);
      set('thL', -0.2, 0, -0.3); set('shL', 0.4, 0, 0); set('thR', 0.2, 0, 0.3); set('shR', 0.4, 0, 0);
    } else if (an === 'glide') {
      set('spine', 0.35, 0, 0); set('chest', 0.15, 0, 0); set('neck', -0.4, 0, 0); set('uaL', -0.3, 0, -1.3); set('uaR', -0.3, 0, 1.3); set('faL', -0.2, 0, 0); set('faR', -0.2, 0, 0);
      set('thL', 0.35, 0, -0.1); set('shL', 0.15, 0, 0); set('thR', 0.25, 0, 0.1); set('shR', 0.1, 0, 0);
    } else if (an === 'hit') {
      T[K_HY] = -0.1; set('spine', -0.5, 0, 0); set('chest', -0.2, 0, 0); set('neck', 0.4, 0, 0); set('head', 0.2, 0, 0);
      set('uaL', -0.4, 0, -1.0); set('uaR', -0.4, 0, 1.0); set('faL', -0.6, 0, 0); set('faR', -0.6, 0, 0); set('thL', -0.3, 0, -0.1); set('shL', 0.4, 0, 0); set('thR', 0.3, 0, 0.1); set('shR', 0.3, 0, 0);
    } else if (an === 'limp') {
      const a = t * 9; T[K_HY] = 0;
      for (const n of JN) { const i = IX[n], q = i * 1.7; T[i] = Math.sin(a + q) * 0.5; T[i + 1] = Math.sin(a * 0.7 + q) * 0.2; T[i + 2] = Math.sin(a * 0.9 + q) * 0.3; }
      set('uaL', -0.3, 0, -1.2 + Math.sin(a) * 0.3); set('uaR', -0.3, 0, 1.2 - Math.sin(a) * 0.3); set('thL', 0.3, 0, -0.5); set('thR', -0.2, 0, 0.5); set('shL', 0.6, 0, 0); set('shR', 0.3, 0, 0);
    } else if (an === 'lie') {
      set('uaL', 0.1, 0, -0.45); set('uaR', 0.1, 0, 0.45); set('faL', -0.2, 0, 0); set('faR', -0.2, 0, 0); set('thL', 0.1, 0, -0.25); set('thR', 0.0, 0, 0.25); set('shL', 0.1, 0, 0); set('shR', 0.15, 0, 0); set('neck', 0.2, 0, 0);
    } else if (an === 'getup') {
      T[K_HY] = -0.35 * (1 - u); set('spine', 0.5 * (1 - u), 0, 0); set('uaL', -0.5, 0, -0.5); set('uaR', -0.5, 0, 0.5); set('thL', -1.2 * (1 - u), 0, -0.2); set('shL', 1.6 * (1 - u), 0, 0); set('thR', -0.4 * (1 - u), 0, 0.2); set('shR', 1.0 * (1 - u), 0, 0);
    } else if (st.combat) guard(); else relaxed();
    // momentum: the body leans into acceleration and banks into turns (spring-smoothed, so it feels weighty and loose)
    if (an === 'run' || an === 'guard' || an === 'air' || an === 'glide' || an === 'surf' || an === 'fly') { const ln = clamp((st.lean || 0) * TUNE.lean, -0.6, 0.7), bk = clamp((st.bank || 0) * TUNE.lean, -0.6, 0.6); add('spine', ln * 0.55, 0, -bk * 0.5); add('chest', ln * 0.3, 0, -bk * 0.3); add('hips', 0, 0, bk * 0.25); add('neck', -ln * 0.3, 0, bk * 0.2); }
  }

  update(dt, st) {
    dt = Math.min(dt, 0.033); this.t += dt; if (st.anim === 'run') this.ph += dt * (4 + st.spd * 8.5) * TUNE.stride;
    this.setPose(st);
    const fast = ['punch', 'kick', 'throw', 'slam', 'dash', 'jet', 'surf', 'spin', 'push', 'airkick', 'charge', 'sweep', 'skystrike', 'lunge', 'highkick', 'slide', 'fly'].indexOf(st.anim) >= 0;
    const w = (st.anim === 'limp' ? 9 : fast ? 72 : 40) * this.stiff * TUNE.spring, z = (st.anim === 'limp' ? 0.4 : fast ? 0.68 : 0.5) * TUNE.damp;
    const S = this.S, V = this.V, T = this.T;
    if (this.snap) { for (let i = 0; i < NP; i++) { S[i] = T[i]; V[i] = 0; } this.snap = false; }
    // sub-stepped so the stiff 'fast move' springs stay stable at any frame rate (one big step per frame blew the thighs up to 1e11 during punches/kicks/lunges and the body vanished)
    const nSub = clamp(Math.ceil(dt * w / 0.35), 1, 16), hs = dt / nSub;
    for (let sI = 0; sI < nSub; sI++) for (let i = 0; i < NP; i++) { const j = i >= K_HY ? 0 : (i / 3) | 0, wj = w * WJ[j], zj = z * ZJ[j], a = wj * wj * (T[i] - S[i]) - 2 * zj * wj * V[i]; V[i] += a * hs; S[i] += V[i] * hs; }
    for (let i = 0; i < NP; i++) if (!(Math.abs(S[i]) < 8) || !(Math.abs(V[i]) < 400)) { S[i] = T[i]; V[i] = 0; } // runaway / NaN guard
    for (const n of JN) { const i = IX[n]; this.J[n].rotation.set(S[i], S[i + 1], S[i + 2]); }
    this.J.hips.position.y = 0.94 + S[K_HY];
    if (this.flash > 0) this.flash -= dt;
    const f = Math.max(0, this.flash) * 4; for (const m of this.mats) m.emissive.setRGB(f * 0.9, f * 0.7, f * 0.6);
    this.tumble.rotation.set((st.tumX || 0) + (st.flipX || 0), 0, st.flipZ || 0); this.tumble.position.y = 0.95 - 0.73 * (st.lie || 0);
    // plant the feet: keep the lowest boot on the floor so legs never sink in (walking, standing, landing, crouching)
    const pinOk = st.grounded && !st.flipX && !st.flipZ && !((st.lie || 0) > 0.05) && !st.tumX; this.body.position.y = -0.95 + this.pin;
    if (pinOk) { const a = this.wp('ftL'), b = this.wp('ftR'); let low = Math.min(a.y, b.y) - this.root.position.y; if (!isFinite(low)) low = 0.085; this.pin = clamp(this.pin + (0.085 - low), -0.4, 0.3); } else this.pin = damp(this.pin, 0, 10, dt);
    this.body.position.y = -0.95 + this.pin;
    this.blob.visible = (st.lie || 0) < 0.5 && !st.flipX && !st.flipZ; this.root.updateMatrixWorld(true);
    if (dt > 0) this.clothStep(dt);
  }
}
/* ============ REMY: a real Mixamo character, driven by the procedural rig (retargeted) and by real Mixamo clips ============
   The old procedural body still runs invisibly underneath: its joints give us the pose for every move in the game.
   Each frame its joint directions are copied onto Remy's bones (direction retargeting for the limbs, delta rotations for the spine),
   then any real Mixamo clip that exists for the current move (REMY_MAP) is blended over the top.
   Assets live in assets/remy (made from the user's Mixamo FBX files by fbxtool). If they fail to load the game falls back to the old body. */
const REMY = { data: null, bin: null, clips: {}, tex: {}, ok: false };
const REMY_BASE = 'assets/remy/';
const REMY_CLIPS = ['roll', 'swing', 'jumpdown', 'run', 'legsweep', 'uppercut', 'zombie', 'runjump', 'downward'];
/* which game move plays which real clip (extend this table as more Mixamo clips are added) */
const REMY_MAP = { dash: 'roll', crouch: 'jumpdown', run: 'run', air: 'runjump', slam: 'downward', highkick: 'legsweep', sweep: ['legsweep', 'legsweep', 'swing'], lunge: ['zombie', 'uppercut'] };
const REMY_LOOP = { run: 1 }, REMY_NOY = { runjump: 1 }; // run follows the stride phase; the jump clip must not drive hip height (physics does)
function remyClipFor(st) { let c = REMY_MAP[st.anim]; if (Array.isArray(c)) c = c[st.i | 0] || c[0]; return c; }
function loadRemy() {
  const jf = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  return Promise.all([jf(REMY_BASE + 'remy.json'), fetch(REMY_BASE + 'remy.bin').then((r) => { if (!r.ok) throw new Error('remy.bin'); return r.arrayBuffer(); })]).then(([d, b]) => {
    REMY.data = d; REMY.bin = b; const tl = new THREE.TextureLoader();
    const jobs = d.meshes.filter((m) => m.tex).map((m) => new Promise((res) => tl.load(REMY_BASE + m.tex, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; REMY.tex[m.name] = t; res(); }, undefined, () => res())));
    const cj = REMY_CLIPS.map((n) => jf(REMY_BASE + 'clips/' + n + '.json').then((c) => { REMY.clips[n] = c; }).catch(() => {}));
    return Promise.all(jobs.concat(cj));
  }).then(() => { REMY.ok = true; }).catch((e) => { console.warn('Remy not loaded, using the built-in body', e); REMY.ok = false; });
}
function makeAvatar(look) { if (REMY.ok) { try { return new RemyAvatar(look); } catch (e) { console.error(e); } } return new Avatar(look); }

const _rq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0].map(() => new THREE.Quaternion()), _rv = [0, 0, 0, 0, 0].map(() => new THREE.Vector3()), _rDown = new THREE.Vector3(0, -1, 0); const _rZ = new THREE.Vector3(0, 0, 1);
class RemyAvatar {
  constructor(look) {
    this.look = look; this.root = new THREE.Group(); this.proc = new Avatar(look); this.flash = 0; this.snap = false; this.mats = [];
    const D = REMY.data, bin = REMY.bin, nb = D.bones.length; this.nb = nb;
    // skeleton
    this.bones = D.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.set(b.t[0], b.t[1], b.t[2]); o.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]); return o; });
    D.bones.forEach((b, i) => { if (b.p >= 0) this.bones[b.p].add(this.bones[i]); else this.root.add(this.bones[i]); });
    this.root.updateMatrixWorld(true);
    const inv = D.inv.map((a) => new THREE.Matrix4().fromArray(a)); this.skel = new THREE.Skeleton(this.bones, inv);
    this.ix = {}; D.bones.forEach((b, i) => { this.ix[b.n] = i; });
    // bind data (root space)
    this.QB = []; this.PB = []; this.LQ = D.bones.map((b) => new THREE.Quaternion(b.q[0], b.q[1], b.q[2], b.q[3]));
    for (let i = 0; i < nb; i++) { const m = inv[i].clone().invert(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); this.PB.push(p); this.QB.push(q); }
    this.W = D.bones.map(() => new THREE.Quaternion()); this.set = new Uint8Array(nb); this.RL = D.bones.map(() => new THREE.Quaternion());
    // proc side L sits at -x; Remy's Left bones may be on either side
    this.sideOf = { L: this.PB[this.ix.LeftUpLeg].x < 0 ? 'Left' : 'Right', R: this.PB[this.ix.LeftUpLeg].x < 0 ? 'Right' : 'Left' };
    const dir = (a, b) => this.PB[this.ix[b]].clone().sub(this.PB[this.ix[a]]).normalize(); this.dB = {};
    for (const r of ['Left', 'Right']) { this.dB[r + 'Arm'] = dir(r + 'Arm', r + 'ForeArm'); this.dB[r + 'ForeArm'] = dir(r + 'ForeArm', r + 'Hand'); this.dB[r + 'UpLeg'] = dir(r + 'UpLeg', r + 'Leg'); this.dB[r + 'Leg'] = dir(r + 'Leg', r + 'Foot'); }
    this.hipOff = this.PB[this.ix.Hips].y - 0.94; this.ankleH = Math.min(this.PB[this.ix.LeftFoot].y, this.PB[this.ix.RightFoot].y); this.toeH = this.PB[this.ix.LeftToeBase].y;
    // fists: curl every finger toward the palm (palms face down in the T-pose)
    this.curl = D.bones.map(() => new THREE.Quaternion());
    const FING = { Index: [1.15, 1.35, 1.0], Middle: [1.2, 1.4, 1.0], Ring: [1.25, 1.4, 1.0], Pinky: [1.3, 1.4, 1.0], Thumb: [0.06, 0.87, 0.55] };
    for (const r of ['Left', 'Right']) for (const f in FING) for (let k = 1; k <= 3; k++) {
      const n = r + 'Hand' + f + k, nx = r + 'Hand' + f + (k + 1); if (this.ix[n] == null || this.ix[nx] == null) continue;
      const i = this.ix[n], d = dir(n, nx);
      // fingers curl straight down into the palm; the thumb tucks over the curled index/middle fingers (pinky side + along the fingers)
      let tgt = _rDown;
      if (f === 'Thumb') { const pk = dir(r + 'HandIndex1', r + 'HandPinky1'), mf = dir(r + 'Hand', r + 'HandMiddle1'); pk.addScaledVector(mf, -pk.dot(mf)).normalize(); tgt = new THREE.Vector3().addScaledVector(pk, 0.97).addScaledVector(mf, 1.0).normalize(); } // thumb lies over the curled index/middle fingers (fitted to the real mesh)
      const ax = new THREE.Vector3().crossVectors(d, tgt).normalize().applyQuaternion(this.QB[i].clone().invert());
      this.curl[i].setFromAxisAngle(ax, FING[f][k - 1]);
    }
    // meshes
    const tintOf = (name) => {
      const c = new THREE.Color(0xffffff);
      if (name === 'Tops') { if (look.bare) { c.set(look.skin).multiplyScalar(1.05); } else c.set(look.shirt || look.pants).multiplyScalar(1.7); } else if (name === 'Bottoms') c.set(look.pants).multiplyScalar(1.7); else if (name === 'Shoes') { if (look.bare) c.set(look.skin).multiplyScalar(1.05); else c.set(look.boot || '#222222').multiplyScalar(1.7); }
      else if (name === 'Body' && D.meanSkin) { const mn = new THREE.Color().setRGB(D.meanSkin[0], D.meanSkin[1], D.meanSkin[2], THREE.SRGBColorSpace), sk = new THREE.Color(look.skin); c.setRGB(clamp(sk.r / mn.r, 0.35, 2.2), clamp(sk.g / mn.g, 0.35, 2.2), clamp(sk.b / mn.b, 0.35, 2.2)); }
      else if (name === 'Eyelashes') c.set(0x080605); else if (name === 'Hair') c.setRGB(0.42, 0.4, 0.4);
      return c;
    };
    const outM = new THREE.MeshBasicMaterial({ color: 0x140e0a, side: THREE.BackSide });
    this.meshes = [];
    for (const m of D.meshes) {
      const g = new THREE.BufferGeometry(), n = m.n, sw8 = new Uint8Array(bin, m.sw, n * 4), si8 = new Uint8Array(bin, m.si, n * 4), swf = new Float32Array(n * 4), si16 = new Uint16Array(n * 4);
      for (let k = 0; k < n * 4; k++) { swf[k] = sw8[k] / 255; si16[k] = si8[k]; }
      const pos = new Float32Array(bin, m.pos, n * 3);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bin, m.nrm, n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, m.uv, n * 2), 2));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si16, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(swf, 4)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, m.idx, m.ni), 1));
      const opt = { color: tintOf(m.name), gradientMap: gradTex(), emissive: new THREE.Color(0x000000) }; if (REMY.tex[m.name] && !(look.bare && (m.name === 'Tops' || m.name === 'Shoes'))) opt.map = REMY.tex[m.name];
      if (m.name === 'Hair') { opt.alphaTest = 0.4; opt.side = THREE.DoubleSide; }
      const mat = new THREE.MeshToonMaterial(opt); this.mats.push(mat);
      const sm = new THREE.SkinnedMesh(g, mat); sm.frustumCulled = false; sm.castShadow = true; sm.name = m.name; this.root.add(sm); sm.bind(this.skel, new THREE.Matrix4()); this.meshes.push(sm);
      if (!/Hair|Eyes|Eyelashes/.test(m.name)) {
        const og = g.clone(), po = new Float32Array(pos.length), nr = g.attributes.normal.array; for (let k = 0; k < pos.length; k++) po[k] = pos[k] + nr[k] * 0.0065; og.setAttribute('position', new THREE.BufferAttribute(po, 3));
        const o = new THREE.SkinnedMesh(og, outM); o.frustumCulled = false; this.root.add(o); o.bind(this.skel, new THREE.Matrix4()); o.userData.of = sm; this.meshes.push(o);
      }
    }
    this.cn = null; this.ct = 0; this.bw = 0; this.pin = 0; this.lowAvg = 0;
    // sole probes: ~100 real points across the shoe soles (skinned every frame), so the foot pin plants the TRUE lowest part of the shoe, not just the ankle/toe joints
    this.soleV = []; this.soleB = []; this.yRow = {}; this.inv = inv; this._skm = new THREE.Matrix4();
    { const sh = D.meshes.find((m) => m.name === 'Shoes');
      if (sh) {
        const n = sh.n, sp = new Float32Array(bin, sh.pos, n * 3), sw = new Uint8Array(bin, sh.sw, n * 4), si = new Uint8Array(bin, sh.si, n * 4), used = new Set(); let minY = 1e9, c = 0;
        for (let k = 0; k < n; k++) minY = Math.min(minY, sp[k * 3 + 1]);
        for (let k = 0; k < n; k++) if (sp[k * 3 + 1] < minY + 0.03 && (c++ % 5) === 0) {
          const bi = [], w = []; for (let j = 0; j < 4; j++) if (sw[k * 4 + j] > 0) { bi.push(si[k * 4 + j]); w.push(sw[k * 4 + j] / 255); used.add(si[k * 4 + j]); }
          this.soleV.push({ x: sp[k * 3], y: sp[k * 3 + 1], z: sp[k * 3 + 2], b: bi, w });
        }
        this.soleB = [...used]; for (const bi of this.soleB) this.yRow[bi] = [0, 0, 0, 0];
      } }
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; this.root.add(blob); this.blob = blob;
  }
  /* world position of a game joint name (hL, hR, ftL, ftR, head ...) */
  wp(name) { const v = this.proc.wp(name); const o = new THREE.Vector3(v.x, v.y, v.z).applyMatrix4(this.root.matrixWorld); return o; }
  update(dt, st) {
    const P = this.proc, J = P.J, ix = this.ix, W = this.W, QB = this.QB, set = this.set, nb = this.nb, D = REMY.data;
    if (this.snap) { P.snap = true; this.snap = false; }
    P.update(dt, st); set.fill(0);
    const [t1, t2, dS, dC, dQ, rU, rF] = _rq, [v1, v2, v3, dU, dF] = _rv, put = (i, q) => { W[i].copy(q); set[i] = 1; };
    // spine chain: world deltas of the procedural joints applied on top of Remy's bind orientation
    J.hips.getWorldQuaternion(dQ); put(ix.Hips, t1.copy(dQ).multiply(QB[ix.Hips]));
    J.spine.getWorldQuaternion(dS); J.chest.getWorldQuaternion(dC);
    put(ix.Spine, t1.copy(dS).multiply(QB[ix.Spine]));
    t2.copy(dS).invert().multiply(dC); t1.identity().slerp(t2, 0.5); t1.premultiply(dS); put(ix.Spine1, t1.multiply(QB[ix.Spine1]));
    put(ix.Spine2, t1.copy(dC).multiply(QB[ix.Spine2]));
    J.neck.getWorldQuaternion(dQ); put(ix.Neck, t1.copy(dQ).multiply(QB[ix.Neck])); J.head.getWorldQuaternion(dQ); put(ix.Head, t1.copy(dQ).multiply(QB[ix.Head]));
    // limbs: aim each Remy bone along the direction of the matching procedural bone
    for (const s of ['L', 'R']) {
      const r = this.sideOf[s], aim = (bone, from, to, scale) => { J[from].getWorldPosition(v1); J[to].getWorldPosition(v2); dU.subVectors(v2, v1).normalize(); rU.setFromUnitVectors(this.dB[r + bone], dU); put(ix[r + bone], t1.copy(rU).multiply(QB[ix[r + bone]])); return rU; };
      aim('Arm', 'ua' + s, 'fa' + s); const rf = aim('ForeArm', 'fa' + s, 'h' + s); put(ix[r + 'Hand'], t1.copy(rf).multiply(QB[ix[r + 'Hand']]));
      // wrist roll: aiming alone gives the hand no twist, so in guard/punch poses the palm faced the wrong way (thumbs out sideways, fingers 'backwards').
      // Take the hand's full orientation from the hidden rig (arms-down there, T-pose here -> rotate by 90deg), and share the twist between forearm and wrist.
      { dF.copy(dU); const hn = ix[r + 'Hand'], sg = this.PB[hn].x > 0 ? 1 : -1; J['h' + s].getWorldQuaternion(dQ);
        dS.setFromAxisAngle(_rZ, -sg * Math.PI / 2).premultiply(dQ).multiply(QB[hn]);
        dC.copy(t1.copy(rf).multiply(QB[hn])).invert().premultiply(dS); if (dC.w < 0) dC.set(-dC.x, -dC.y, -dC.z, -dC.w);
        const tw = 2 * Math.atan2(dC.x * dF.x + dC.y * dF.y + dC.z * dF.z, dC.w);
        if (isFinite(tw) && dS.x === dS.x && dS.w === dS.w) { rF.setFromAxisAngle(dF, tw * 0.5); put(ix[r + 'ForeArm'], t1.copy(rF).multiply(rf).multiply(QB[ix[r + 'ForeArm']])); put(hn, dS); } }
      aim('UpLeg', 'th' + s, 'sh' + s); aim('Leg', 'sh' + s, 'ft' + s);
      J['ft' + s].getWorldQuaternion(dQ); put(ix[r + 'Foot'], t1.copy(dQ).multiply(QB[ix[r + 'Foot']]));
    }
    // world quats -> local quats (bones we did not drive keep their bind pose relative to their parent)
    for (let i = 0; i < nb; i++) {
      const p = D.bones[i].p;
      if (!set[i]) { W[i].copy(p >= 0 ? W[p] : t1.identity()).multiply(t2.copy(this.LQ[i]).multiply(this.curl[i])); }
      this.RL[i].copy(p >= 0 ? t1.copy(W[p]).invert() : t1.identity()).multiply(W[i]);
    }
    J.hips.getWorldPosition(v3); const hx = v3.x, hy = v3.y + this.hipOff - P.pin, hz = v3.z; // minus the hidden rig's own foot-pin: Remy plants her own feet below, and the two pins fought (Remy's saturated at its 0.5 m clamp while running)
    // real clip override
    const cname = remyClipFor(st), clip = cname && REMY.clips[cname];
    if (clip) { if (this.cn !== cname) { this.cn = cname; this.ct = 0; } this.ct += dt; this.bw = Math.min(1, this.bw + dt * 14); } else this.bw = Math.max(0, this.bw - dt * 8);
    let hyC = hy;
    if (this.bw > 0 && this.cn) {
      const c = REMY.clips[this.cn], prog = REMY_LOOP[this.cn] ? ((P.ph / TAU) % 1 + 1) % 1 : this.cn === 'runjump' ? 0.5 : st.u > 0 ? Math.min(1, st.u) : Math.min(1, this.ct / ((c.n - 1) / c.fps)), f = prog * (c.n - 1), f0 = Math.floor(f), f1 = Math.min(c.n - 1, f0 + 1), a = f - f0;
      for (const bn in c.rot) {
        const i = ix[bn], arr = c.rot[bn]; if (i == null) continue; t1.set(arr[f0 * 4], arr[f0 * 4 + 1], arr[f0 * 4 + 2], arr[f0 * 4 + 3]); t2.set(arr[f1 * 4], arr[f1 * 4 + 1], arr[f1 * 4 + 2], arr[f1 * 4 + 3]); t1.slerp(t2, a);
        const curl = this.curl[i]; if (curl.w !== 1) t1.multiply(curl); this.RL[i].slerp(t1, this.bw);
      }
      // clip hip height is only a small offset on top of physics: the roll/landing clips start 1.9-2.3 m up or dip to 0.12 m, which threw the body out of view
      const hp = REMY_NOY[this.cn] ? null : c.pos.Hips; if (hp) hyC = lerp(hy, hy + clamp(lerp(hp[f0 * 3 + 1], hp[f1 * 3 + 1], a) - 0.95, -0.3, 0.12), this.bw);
    }
    for (let i = 0; i < nb; i++) { const q = this.RL[i]; if (!(q.x === q.x && q.y === q.y && q.z === q.z && q.w === q.w)) q.copy(this.LQ[i]); this.bones[i].quaternion.copy(q); }
    const hb = this.bones[ix.Hips]; if (!isFinite(hx + hyC + hz)) { this.proc.snap = true; return; } hb.position.set(hx, hyC, hz);
    // plant the feet: lowest sole on the floor while grounded
    const pinOk = st.grounded && !st.flipX && !st.flipZ && !((st.lie || 0) > 0.05) && !st.tumX;
    this.root.updateMatrixWorld(true);
    if (pinOk) {
      const rp = this.root.position.y, fl = this.bones[ix.LeftFoot].getWorldPosition(v1).y, fr = this.bones[ix.RightFoot].getWorldPosition(v2).y, tl = this.bones[ix.LeftToeBase].getWorldPosition(v3).y, tr = this.bones[ix.RightToeBase].getWorldPosition(dU).y;
      let low = Math.min(fl - this.ankleH, fr - this.ankleH, tl - this.toeH, tr - this.toeH) - rp;
      if (this.soleV.length) {
        const km = this._skm; for (const bi of this.soleB) { km.multiplyMatrices(this.bones[bi].matrixWorld, this.inv[bi]); const e = km.elements, r = this.yRow[bi]; r[0] = e[1]; r[1] = e[5]; r[2] = e[9]; r[3] = e[13]; }
        low = 1e9; for (const v of this.soleV) { let y = 0; for (let j = 0; j < v.b.length; j++) { const r = this.yRow[v.b[j]]; y += v.w[j] * (r[0] * v.x + r[1] * v.y + r[2] * v.z + r[3]); } if (y < low) low = y; } low -= rp;
      }
      this.pin = isFinite(low) ? clamp(-low, -0.5, 0.5) : 0;
    } else this.pin = damp(this.pin, 0, 10, dt);
    hb.position.y = hyC + this.pin; this.root.updateMatrixWorld(true);
    if (this.flash > 0) this.flash -= dt; const f = Math.max(0, this.flash) * 4; for (const m of this.mats) m.emissive.setRGB(f * 0.9, f * 0.7, f * 0.6);
    this.blob.visible = (st.lie || 0) < 0.5 && !st.flipX && !st.flipZ;
  }
}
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
/* ============ fx2: realistic element effects ============
   Procedural textures (pure maths -> DataTexture, no canvas), real geometry for tornado / tsunami / rocks / ice crystals,
   flame / wisp / smoke / water sprites. Every builder is wrapped so a failure falls back to the old simple effect instead of breaking the game. */

/* ---- seeded value noise (optionally tileable) ---- */
const _fh = (x, y, s) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
function fxNoise(x, y, s, px, py) { // smooth value noise; px/py = lattice period for seamless tiling (0 = none)
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const w = (a, p) => (p ? ((a % p) + p) % p : a);
  const a = _fh(w(x0, px), w(y0, py), s), b = _fh(w(x0 + 1, px), w(y0, py), s), c = _fh(w(x0, px), w(y0 + 1, py), s), d = _fh(w(x0 + 1, px), w(y0 + 1, py), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fxFbm(x, y, s, oct, px, py) { let a = 0, amp = 0.5, f = 1, tot = 0; for (let o = 0; o < (oct || 4); o++) { a += amp * fxNoise(x * f, y * f, s + o * 17, px ? px * f : 0, py ? py * f : 0); tot += amp; amp *= 0.5; f *= 2; } return a / tot; }
const fxSm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* build RGBA pixel data; fn(u, v) with v = 0 at the BOTTOM of the image; returns [r, g, b, a] in 0..1 */
function fxPixels(w, h, fn) {
  const d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = fn((i + 0.5) / w, (j + 0.5) / h), o = (j * w + i) * 4;
    d[o] = Math.max(0, Math.min(255, c[0] * 255)); d[o + 1] = Math.max(0, Math.min(255, c[1] * 255)); d[o + 2] = Math.max(0, Math.min(255, c[2] * 255)); d[o + 3] = Math.max(0, Math.min(255, c[3] * 255));
  }
  return d;
}
function fxTex(data, w, h, tile) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

/* a licking flame tongue, tip up. Grey-white so the particle colour ramp tints it; the core is brighter than the edge */
function fxFlamePx(seed, S) {
  S = S || 128;
  return fxPixels(S, S, (x, v) => {
    const sway = (fxFbm(v * 2.4, 0.5, seed, 3) - 0.5) * 0.42 * v, cx = 0.5 + sway;
    const hw = 0.33 * Math.pow(Math.max(0, 1 - v * 0.96), 0.85) * fxSm(0.0, 0.2, v + 0.04);
    let d = Math.abs(x - cx) / Math.max(0.001, hw);
    d += (fxFbm(x * 7 + seed, v * 7 - seed, seed + 5, 4) - 0.5) * (0.35 + v * 0.9);
    const a = fxSm(1.0, 0.25, d) * fxSm(1.0, 0.8, v) * fxSm(0.0, 0.07, v);
    const lum = (0.55 + 0.45 * fxSm(0.95, 0.0, d)) * (1 - 0.25 * v);
    return [lum, lum, lum, a];
  });
}
/* a curved wisp of air: tapered streak with soft edges */
function fxWispPx(seed, S) {
  S = S || 128;
  return fxPixels(S, S, (x, y) => {
    const bend = 0.17 * Math.sin(x * 3.4 + seed * 1.7), cy = 0.5 + bend + (fxFbm(x * 3, seed, seed, 3) - 0.5) * 0.16;
    const th = 0.075 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, x))), 0.9) + 0.004, d = Math.abs(y - cy) / th;
    const along = 0.55 + 0.45 * fxFbm(x * 6, seed * 3, seed + 2, 3), a = Math.exp(-d * d * 1.4) * Math.pow(Math.sin(Math.PI * x), 0.7) * along;
    const th2 = th * 0.35, d2 = Math.abs(y - (cy + 0.1 * Math.sin(x * 5 + seed))) / th2, a2 = Math.exp(-d2 * d2) * 0.45 * Math.sin(Math.PI * x);
    const al = Math.min(1, a + a2), l = 0.88 + 0.12 * fxNoise(x * 9, y * 9, seed);
    return [l, l, l, al];
  });
}
/* billowing smoke / dust cloud: soft lumpy blob, lit from the top-left */
function fxSmokePx(seed, S, grit) {
  S = S || 128;
  return fxPixels(S, S, (x, y) => {
    const dx = x - 0.5, dy = y - 0.5, r = Math.hypot(dx, dy) * 2, n = fxFbm(x * 4 + seed, y * 4 - seed, seed, 5);
    let a = fxSm(1.0, 0.15, r + (n - 0.5) * 0.9); a = Math.pow(a, 1.15) * (0.55 + 0.6 * fxFbm(x * 9, y * 9, seed + 9, 3));
    if (grit) a *= 0.65 + 0.7 * fxNoise(x * 60, y * 60, seed + 3);
    const lit = 0.62 + 0.38 * Math.min(1, Math.max(0, 0.5 + (-dx + dy) * 0.9 + (n - 0.5) * 0.8));
    return [lit, lit, lit, Math.min(1, a)];
  });
}
/* water blob: translucent body, bright rim, specular glint */
function fxWaterPx(seed, S) {
  S = S || 128;
  return fxPixels(S, S, (x, y) => {
    const dx = x - 0.5, dy = y - 0.5, n = fxFbm(x * 5 + seed, y * 5, seed, 3), r = Math.hypot(dx, dy) * 2 + (n - 0.5) * 0.28;
    const a = fxSm(1.0, 0.82, r) * (0.55 + 0.4 * fxSm(0.35, 0.95, r)), glint = Math.exp(-(((x - 0.36) ** 2 + (y - 0.64) ** 2) * 160));
    const rim = fxSm(0.55, 0.93, r), l = Math.min(1, 0.62 + 0.3 * rim + 0.5 * glint);
    return [l, l, l, Math.min(1, a + glint * 0.6)];
  });
}
/* a falling drop with a highlight */
function fxDropPx(S) {
  S = S || 64;
  return fxPixels(S, S, (x, y) => {
    const t = y, hw = 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.04)), 0.6) * (0.3 + 0.7 * (1 - t * 0.6)), d = Math.abs(x - 0.5) / Math.max(0.01, hw);
    const a = fxSm(1.0, 0.7, d) * fxSm(0.02, 0.1, t) * fxSm(1.0, 0.9, t), g = Math.exp(-(((x - 0.44) ** 2 + (y - 0.4) ** 2) * 260));
    const l = Math.min(1, 0.7 + 0.5 * g); return [l, l, l, Math.min(1, a + g * 0.5)];
  });
}
/* foam / spray: a cluster of bubbles */
function fxSprayPx(seed, S) {
  S = S || 128; const bl = []; for (let k = 0; k < 16; k++) { const a = _fh(k, 1, seed) * 6.283, r = Math.sqrt(_fh(k, 2, seed)) * 0.3; bl.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.05 + _fh(k, 3, seed) * 0.1]); }
  return fxPixels(S, S, (x, y) => {
    let s = 0; for (const b of bl) { const d = Math.hypot(x - b[0], y - b[1]) / b[2]; s += Math.exp(-d * d * 1.6); }
    const a = fxSm(0.35, 0.9, s), l = 0.8 + 0.2 * fxNoise(x * 20, y * 20, seed); return [l, l, l, a];
  });
}
/* soft round glow (hot core / flash) */
function fxGlowPx(S) { S = S || 64; return fxPixels(S, S, (x, y) => { const r = Math.hypot(x - 0.5, y - 0.5) * 2, a = Math.pow(Math.max(0, 1 - r), 2.2); return [1, 1, 1, a]; }); }
/* tileable (around u) vertical-ish streaks for tornado layers: alpha = streak strength, fades at top and bottom */
function fxStreakPx(seed, S) {
  S = S || 256; const PX = 14, PY = 3;
  return fxPixels(S, S, (u, v) => {
    const n1 = fxFbm(u * PX, v * PY + u * 0.0, seed, 4, PX, PY), n2 = fxFbm(u * PX * 2, v * PY * 2, seed + 7, 3, PX * 2, PY * 2);
    const band = fxSm(0.36, 0.72, n1) * (0.55 + 0.6 * n2), edge = fxSm(0.0, 0.16, v) * fxSm(1.0, 0.72, v);
    const l = 0.5 + 0.5 * fxSm(0.3, 0.8, n2);
    return [l, l, l, Math.min(1, band * edge * 1.15)];
  });
}
/* tileable water surface: ridged caustic lines + foam streaks */
function fxWaterTilePx(seed, S) {
  S = S || 256; const P = 6;
  return fxPixels(S, S, (u, v) => {
    const n = fxFbm(u * P, v * P, seed, 4, P, P), ridge = 1 - Math.abs(2 * n - 1), line = Math.pow(ridge, 6), foam = fxSm(0.62, 0.9, fxFbm(u * P * 2, v * P * 2, seed + 4, 3, P * 2, P * 2));
    const t = Math.min(1, line * 0.9 + foam * 0.6);
    return [0.28 + 0.72 * t, 0.62 + 0.38 * t, 0.9 + 0.1 * t, 0.7 + 0.3 * t];
  });
}
/* ============ combat: fighters, movement, wall cling, 4 elements, projectiles, AI, rounds ============ */
const M = { p: null, e: null, projs: [], spires: [], runs: [], strips: [], vorts: [], temp: [], st: 'menu', stT: 0, round: 1, wins: [0, 0], roundT: 90, hitMark: 0, net: null };
const fwdOf = (yaw) => [Math.sin(yaw), Math.cos(yaw)];
const foeOf = (f) => (f === M.p ? M.e : M.p);
const GV = new THREE.ConeGeometry(1, 1, 18, 1, true), GTOR = new THREE.TorusGeometry(1, 0.08, 6, 22, Math.PI);
const WMAT = (op) => new THREE.MeshBasicMaterial({ color: '#6cc4ff', transparent: true, opacity: op || 0.6, side: THREE.DoubleSide, depthWrite: false });
const AMAT = (op) => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: op || 0.3, side: THREE.DoubleSide, depthWrite: false });
const ELS = ['earth', 'fire', 'water', 'wind'];
const GCONE = new THREE.ConeGeometry(1, 1, 6, 1);
const ICEMAT = () => new THREE.MeshToonMaterial({ color: '#bfe9ff', gradientMap: gradTex(), emissive: new THREE.Color('#2a6a9a'), transparent: true, opacity: 0.88 });
function addTemp(g) { W.scene.add(g); M.temp.push(g); return g; }
function dropTemp(g) { W.scene.remove(g); const i = M.temp.indexOf(g); if (i >= 0) M.temp.splice(i, 1); }
function makeVortex(r, h, levels, op, col) { // funnel of curling air streaks: helical ribbons that widen upward, spun by spinVortex
  const g = new THREE.Group(), n = levels * 3 + 4, o = op || 0.3;
  for (let i = 0; i < n; i++) {
    const ph = (i / n) * Math.PI * 2, turns = 1.6 + (i % 3) * 0.45, wob = 0.78 + 0.3 * ((i * 7) % 5) / 4, pts = [];
    for (let k = 0; k <= 28; k++) { const t = k / 28, rr = r * (0.18 + 0.82 * Math.pow(t, 0.85)) * wob, an = ph + t * turns * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(an) * rr, t * h, Math.sin(an) * rr)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.035 * r * (1 + (i % 3) * 0.5), 4, false),
      new THREE.MeshBasicMaterial({ color: col || (i % 4 === 0 ? '#cfe8ff' : '#ffffff'), transparent: true, opacity: Math.min(0.9, o * 2.4), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    g.add(m);
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.2, h, 20, 1, true), new THREE.MeshBasicMaterial({ color: col || '#dfeeff', transparent: true, opacity: o * 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  core.position.y = h / 2; g.add(core);
  return g;
}
function fadeGroup(g, k) { g.traverse((o) => { if (o.material) { if (o.userData.op === undefined) o.userData.op = o.material.opacity; o.material.opacity = o.userData.op * k; } }); }
function makeWave(w) { // side-profile of a breaking wave, extruded across its width
  const sh = new THREE.Shape(); sh.moveTo(-1.3, 0); sh.lineTo(-1.3, 0.8); sh.quadraticCurveTo(-0.9, 2.0, 0.1, 2.7); sh.quadraticCurveTo(1.0, 3.1, 1.5, 2.6); sh.quadraticCurveTo(1.7, 2.1, 1.1, 2.0);
  sh.quadraticCurveTo(0.7, 2.2, 0.55, 1.7); sh.quadraticCurveTo(0.45, 0.9, 0.7, 0); sh.lineTo(-1.3, 0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 10 }); geo.translate(0, 0, -w / 2);
  const g = new THREE.Group(), m = new THREE.Mesh(geo, WMAT(0.7)); m.rotation.y = -Math.PI / 2; g.add(m);
  const foam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true, fog: false })); foam.rotation.y = -Math.PI / 2; foam.scale.set(1.04, 1.04, 1.04); g.add(foam);
  return g;
}
function spinVortex(g, dt, sp) { const ch = g.children || []; for (let i = 0; i < ch.length; i++) ch[i].rotation.y += dt * (sp + (i % 5) * 1.6); }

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
  o = o || {}; const g = new THREE.Group(), body = solid(GK, toonMat('#7b7771'), w, h, w, 0.06), side = solid(GK, toonMat('#8f8a82'), w * 0.55, h * 0.6, w * 0.55, 0.05), side2 = solid(GK, toonMat('#6e6a64'), w * 0.4, h * 0.45, w * 0.4, 0.05);
  body.position.y = h / 2; side.position.set(w * 0.55, h * 0.3, w * 0.2); side.rotation.z = -0.25; side2.position.set(-w * 0.45, h * 0.22, -w * 0.25); side2.rotation.z = 0.3; g.add(body); g.add(side); g.add(side2); g.position.set(x, 0, z); g.scale.y = 0.01; W.scene.add(g);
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
    const s = M.spires[i]; if (s.delay > 0) { s.delay -= dt; continue; } s.rise = Math.min(1, s.rise + dt * s.speed); s.g.scale.y = Math.max(0.01, s.rise); if (s.coll) s.coll.top = s.h * s.rise; s.life -= dt;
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
    const v = M.vorts[i]; v.life -= dt; spinVortex(v.g, dt, 7); if (v.follow) v.g.position.set(v.owner.x, v.owner.y, v.owner.z);
    const a = Math.random() * TAU; FX.emit(v.g.position.x + Math.cos(a) * 1.6, v.g.position.y + Math.random() * 2.6, v.g.position.z + Math.sin(a) * 1.6, 1, { kind: 'wind', spd: 0.6, dx: -Math.sin(a) * 4, dz: Math.cos(a) * 4, size: 0.7, life: 0.6 });
    if (v.life <= 0 || (v.cast && !(v.owner.act && v.owner.act.vort === v))) { dropTemp(v.g); M.vorts.splice(i, 1); }
  }
}
function clearField() {
  for (const p of M.projs.slice()) endProj(p, false); for (const s of M.spires) { W.scene.remove(s.g); if (s.coll) killColl(s.coll); }
  for (const s of M.strips) W.scene.remove(s.m); for (const g of M.temp.slice()) dropTemp(g);
  M.spires.length = 0; M.runs.length = 0; M.strips.length = 0; M.vorts.length = 0; FX.clear(); clearMoves();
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
const CAST = {
  earth: {
    names: ['STONE FIST', 'BOULDER KICK', 'SPIRE WALL', 'STONE ARMOR', 'ROCK RISE', 'QUAKE WAVE', 'STONE SCYTHE'],
    r: scythe('STONE SCYTHE', 'earth'),
    rmb: { name: 'BOULDER KICK', cost: 12, cd: 1.3, anim: 'sweep', dur: 0.5, fire: 0.24, slow: 0.35,
      go(f, I) { const [fx, fz] = fwdOf(f.face), d = I.aimDir; spawnProj({ owner: f, kind: 'rock', x: f.x + fx * 0.9, y: f.y + 0.9, z: f.z + fz * 0.9, dx: d.x, dy: d.y, dz: d.z, spd: 44, g: 6, r: 0.62, dmg: 15, kb: 13, up: 3, heavy: true, splash: 1.8, life: 2 }); fxEl('earth', f.x + fx, f.y + 0.3, f.z + fz, 8, 5, 1); Snd.play('whoosh'); G.shake = Math.max(G.shake, 0.2); } },
    q: { name: 'SPIRE WALL', cost: 25, cd: 9, anim: 'slam', dur: 0.62, fire: 0.28, slow: 0.25,
      go(f) { spikeWall(f); FX.ring(f.x, 0.1, f.z, 0.5, 4, 0.4, '#c4b49a'); FX.crack(f.x + Math.sin(f.face) * 3.2, f.z + Math.cos(f.face) * 3.2, 3.6); G.shake = Math.max(G.shake, 0.4); Snd.play('rock'); } },
    e: { name: 'STONE ARMOR', cost: 25, cd: 14, anim: 'armor', dur: 0.55, fire: 0.22, slow: 0.4, go(f) { f.armorT = 7; f.makeArmor(); fxEl('earth', f.x, f.y + 1.0, f.z, 14, 5, 1.2); FX.ring(f.x, f.y + 0.1, f.z, 0.4, 2.6, 0.4, '#c4b49a'); G.shake = Math.max(G.shake, 0.3); Snd.play('rock'); } },
    c: { name: 'ROCK RISE', cost: 20, cd: 9, anim: 'raise', dur: 0.45, fire: 0.16, slow: 0.2, go(f) { addSlab(f, f.x, f.z, 3.2, 3.2, 2.4, 70, 6, 'rock'); G.shake = Math.max(G.shake, 0.3); } },
    f: { name: 'QUAKE WAVE', cost: 40, cd: 11, anim: 'slam', dur: 0.7, fire: 0.3, slow: 0.2,
      go(f) {
        const [dx, dz] = fwdOf(f.face), ox = f.x + dx * 1.6, oz = f.z + dz * 1.6; let hit = false, next = 0; const foe = foeOf(f); Snd.play('big'); G.shake = Math.max(G.shake, 0.5);
        M.runs.push({ t: 0, dur: 0.65, fn: (u) => {
          const d = u * 17, px = ox + dx * d, pz = oz + dz * d;
          if (d >= next) { addSpire(f, px, pz, 1.0, 0.45, 1, 2.2, { noColl: true, speed: 12 }); FX.crack(px, pz, 1.4, 3); next += 1.0; }
          FX.emit(px, 0.3, pz, 2, { kind: 'dust', spd: 2, dy: 2, size: 1.3 }); FX.chunks(px, 0.2, pz, 1, 4);
          if (!hit && foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - px, foe.z - pz) < 1.9 && foe.y < 2.2) { hit = true; foe.hurt(f, 18, dx * 7, dz * 7, { up: 10, heavy: true }); }
        } });
      } },
  },
  fire: {
    names: ['FIRE FIST', 'FIREBALL', 'FLAME STREAM', 'LIGHTNING', 'FIRE BOOST', 'FIRE PILLAR', 'FLAME SCYTHE'],
    r: scythe('FLAME SCYTHE', 'fire'),
    rmb: { name: 'FIREBALL', cost: 14, cd: 1.2, anim: 'sweep', dur: 0.38, fire: 0.16, slow: 0.4,
      go(f, I) { const h = f.swingPos(), d = I.aimDir; spawnProj({ owner: f, kind: 'fire', x: h.x, y: h.y, z: h.z, dx: d.x, dy: d.y, dz: d.z, spd: 40, r: 0.55, dmg: 13, kb: 10, up: 2, splash: 2.4, life: 2.2 }); Snd.play('fire'); } },
    q: { name: 'FLAME STREAM', cost: 30, cd: 8, anim: 'stream', dur: 1.3, fire: 0.22, slow: 0.55, channel: true,
      go() { Snd.play('fire'); },
      tick(f, dt, a, foe) {
        const I = f.I, d = I.aimDir, h = f.handPos('R'); a.acc = (a.acc || 0) + dt;
        FX.emit(h.x, h.y, h.z, 4, { kind: 'fire', spd: 1.4, dx: d.x * 15, dy: d.y * 15, dz: d.z * 15, size: 1.5, jit: 0.3, life: 0.95 }); FX.emit(h.x, h.y, h.z, 1, { kind: 'ember', spd: 2, dx: d.x * 12, dy: d.y * 12, dz: d.z * 12 });
        if (a.acc >= 0.07) {
          a.acc = 0; const hl = Math.hypot(d.x, d.z) || 1, ux = d.x / hl, uz = d.z / hl, rx = foe.x - f.x, rz = foe.z - f.z, along = rx * ux + rz * uz, perp = Math.abs(rx * uz - rz * ux);
          if (!foe.ko && !foe.rag.on && along > 0.5 && along < 11 && perp < 1.0 + 0.1 * along) foe.hurt(f, 2.4, ux * 2.5, uz * 2.5, { stun: 0, keep: true, gain: 0.5 });
        }
      } },
    e: { name: 'LIGHTNING', cost: 30, cd: 8, anim: 'charge', dur: 0.95, fire: 0.5, slow: 0.25, charge: true,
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
    c: { name: 'FIRE BOOST', cost: 25, cd: 6, anim: 'jet', dur: 0.1, fire: 0, slow: 0,
      go(f, I) { const d = norm3(V3(I.aimDir.x, clamp(I.aimDir.y, 0.3, 0.75), I.aimDir.z)); f.act = { type: 'jet', t: 0, dur: 0.7, dir: d, hit: false }; f.grounded = false; f.y += 0.06; f.iT = Math.max(f.iT, 0.12); Snd.play('fire'); G.fovK = 0.6; } },
    f: { name: 'FIRE PILLAR', cost: 40, cd: 11, anim: 'slam', dur: 0.75, fire: 0.26, slow: 0.2,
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
    names: ['WATER FIST', 'WATER WHIP', 'ICE WALL', 'ICE SPIKES', 'ICE SLIDE', 'TSUNAMI', 'TIDE SCYTHE'],
    r: scythe('TIDE SCYTHE', 'water'),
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
    c: { name: 'ICE SLIDE', cost: 22, cd: 7, anim: 'surf', dur: 0.1, fire: 0, slow: 0,
      go(f, I) { f.startRide(I); f.iT = Math.max(f.iT, 0.12); Snd.play('water'); G.fovK = 0.6; } },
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
      go(f, I) { const [fx, fz] = fwdOf(I.faceYaw); f.vy = 15.5; f.grounded = false; f.coyote = 0; f.vx += fx * 9; f.vz += fz * 9; f.glideT = 2.3; fxEl('wind', f.x, f.y + 0.2, f.z, 10, 5, 1.3); FX.ring(f.x, f.y + 0.1, f.z, 0.3, 2.4, 0.3, '#ffffff'); Snd.play('wind'); G.fovK = 0.5; } },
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

/* ---------- the fighter ---------- */
class Fighter {
  constructor(isP, el, look, remote) { this.isP = isP; this.remote = !!remote; this.name = ''; this.maxHp = CFG.maxHp; this.dashMax = CFG.dashMax; this.flowMul = 1; this.dmgMul = 1; this.stance = 0; this.sweepI = 0; this.el = el; this.av = makeAvatar(look); W.scene.add(this.av.root); this.I = null; this.ai = null; this.reset(0, 0, 0); }
  reset(x, z, yaw) {
    Object.assign(this, { x, y: 0, z, vx: 0, vy: 0, vz: 0, face: yaw, hp: this.maxHp, flow: CFG.flowMax, flowIdle: 0, grounded: true, airJ: CFG.airJumps, coyote: 0, act: null, ride: null, mount: null, spikes: [], spkCd: 0, stunT: 0, iT: 0, dashCh: this.dashMax, dashRc: 0,
      cds: { rmb: 0, q: 0, e: 0, c: 0, f: 0, r: 0, s: 0 }, frozenT: 0, armorT: 0, flip: null, lean: 0, bank: 0, pvx: 0, pvz: 0, pface: yaw, combatT: 0, landT: 0, comboI: 0, comboT: 0, cling: null, clingCd: 0, mantle: null, ko: false, spd: 0, ai: null, glideT: 0, onStrip: null });
    this.rag = { on: false, t: 0, dur: 1, spin: 0, w: 6, up: false, ut: 0 }; this.av.snap = true; this.av.flash = 0; this.dropIce(false); this.dropArmor(false); this.dropShield(false);
  }
  handPos(side) { return this.av.wp('h' + side); }
  swingPos() { const a = this.act; if (a && a.def && a.def.anim === 'skystrike') return this.av.wp('ftR'); const i = a && a.i; return i === 0 ? this.av.wp('ftL') : i === 1 ? this.av.wp('ftR') : this.av.wp('hR'); }

  hurt(src, dmg, kx, kz, o) {
    o = o || {};
    if (this.remote) { if (M.st !== 'fight' || this.ko) return false; this.av.flash = 0.18; if (src && src.isP) M.hitMark = 0.15; if (!(o.stun === 0 || o.keep)) { fxEl(src ? src.el : 'earth', this.x, this.y + 1.1, this.z, o.heavy ? 18 : 9, o.heavy ? 8 : 5, o.heavy ? 1.4 : 1); FX.ring(this.x, this.y + 1.1, this.z, 0.2, o.heavy ? 2.2 : 1.2, 0.25, '#ffffff'); Snd.play(o.heavy ? 'big' : 'hit'); G.shake = Math.max(G.shake, o.heavy ? 0.6 : 0.25); G.hitstop = Math.max(G.hitstop, o.heavy ? 0.07 : 0.035); } return true; }
    if (this.ko || this.iT > 0 || this.rag.on || M.st !== 'fight') return false;
    if (src && src.dmgMul) dmg *= src.dmgMul;
    if (this.sh && this.shieldTake(src, dmg, kx, kz)) return false;
    if (this.frozenT > 0) { dmg *= 1.5; this.dropIce(true); this.frozenT = 0; this.stunT = 0; o = Object.assign({}, o, { heavy: true, up: Math.max(o.up || 0, 5) }); }
    else if (this.armorT > 0) { dmg *= 0.45; o = Object.assign({}, o, { stun: 0, keep: true, heavy: false, up: 0 }); FX.chunks(this.x, this.y + 1.1, this.z, 3, 4, '#8a8479'); }
    this.combatT = 3;
    this.hp = Math.max(0, this.hp - dmg); this.av.flash = 0.18; if (src) src.flow = Math.min(CFG.flowMax, src.flow + (o.gain == null ? 3 : o.gain));
    if (src && src.isP) M.hitMark = 0.15;
    const soft = o.stun === 0 || o.keep; this.vx = soft ? this.vx * 0.5 + kx * 0.3 : kx; this.vz = soft ? this.vz * 0.5 + kz * 0.3 : kz;
    if (o.up) { this.vy = o.up; this.grounded = false; }
    if (!soft) { fxEl(src ? src.el : 'earth', this.x, this.y + 1.1, this.z, o.heavy ? 18 : 9, o.heavy ? 8 : 5, o.heavy ? 1.4 : 1); FX.ring(this.x, this.y + 1.1, this.z, 0.2, o.heavy ? 2.2 : 1.2, 0.25, '#ffffff'); Snd.play(o.heavy ? 'big' : 'hit'); G.shake = Math.max(G.shake, o.heavy ? 0.6 : 0.25); G.hitstop = Math.max(G.hitstop, o.heavy ? 0.07 : 0.035); }
    if (this.hp <= 0) { this.stopRide(); this.ko = true; this.act = null; this.cling = null; this.mantle = null; this.glideT = 0; this.startRag(1e9); Snd.play('ko'); G.hitstop = 0.18; G.shake = 0.8; return true; }
    if (!soft) { this.act = null; this.cling = null; this.mantle = null; this.glideT = 0; this.stopRide(); if (o.heavy) this.startRag(0.9); else this.stunT = o.stun == null ? 0.28 : o.stun; }
    return true;
  }
  freeze(t) {
    if (this.remote || this.ko || this.rag.on || this.armorT > 0) return; this.frozenT = t; this.stopRide(); this.act = null; this.cling = null; this.mantle = null; this.glideT = 0; this.vx = this.vz = 0; this.showIce(); Snd.play('hit');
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
    if (this.armorT > 0) { this.armorT -= dt; if (this.armorT <= 0) this.dropArmor(true); } this.updateShield(dt);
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
    if (!s.rd && this.ride && this.ride.t > 0.4) this.stopRide(true);
    this.face = s.f; this.maxHp = s.mh || CFG.maxHp; this.dmgMul = s.dm || 1; this.stance = s.sc | 0;
  }
  pupUpdate(dt, foe) {
    const s = this.snap; this.I = this.I || { mx: 0, mz: 0, faceYaw: this.face, aimDir: V3(0, 0, 1), aimPt: V3(), fwdIntent: false };
    if (s) {
      this.tx += s.vx * dt; this.tz += s.vz * dt; if (!s.g) this.ty += s.vy * dt; const k = 1 - Math.exp(-20 * dt);
      if (Math.hypot(this.tx - this.x, this.tz - this.z) > 7 || Math.abs(this.ty - this.y) > 5) { this.x = this.tx; this.y = this.ty; this.z = this.tz; } else { this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k; this.z += (this.tz - this.z) * k; }
    }
    if (this.armorT > 0) { this.armorT -= dt; if (this.armorT <= 0) this.dropArmor(true); } this.updateShield(dt);
    if (this.act) this.control(dt, this.I, foe);
    if (!this.ko) this.handFx(); this.sync(dt);
  }
  remoteCast(m) { const d = CAST[this.el][m.k]; if (!d) return; this.I = { mx: m.mx, mz: m.mz, faceYaw: m.fy, aimDir: V3(m.ad[0], m.ad[1], m.ad[2]), aimPt: V3(m.ap[0], m.ap[1], m.ap[2]), fwdIntent: false }; this.cds[m.k] = 0; this.flow = 999; this.combatT = 3; this.act = { type: 'cast', key: m.k, def: d, t: 0, dur: d.dur, fired: false, i: m.i || 0 }; }
  remoteAtk(m) { this.face = m.fy; this.combatT = 3; this.act = { type: 'atk', i: m.i, t: 0, dur: [0.24, 0.24, 0.4, 0.36][m.i] || 0.3, fired: false }; Snd.play('swing'); }
  remoteSpike(m) { this.spikes = (this.spikes || []).filter((s) => M.spires.includes(s)); this.fireSpike({ faceYaw: m.fy }, foeOf(this)); }
  remoteDash(m) { this.act = { type: 'dash', t: 0, dur: CFG.dashT, dx: m.dx, dz: m.dz }; FX.ring(this.x, this.y + 0.9, this.z, 0.3, 1.8, 0.25, '#ffffff'); FX.emit(this.x, this.y + 0.5, this.z, 4, { kind: 'wind', spd: 3, dx: -m.dx * 6, dz: -m.dz * 6, size: 0.9 }); Snd.play('dash'); }
  handFx() {
    const r = Math.random(); let h; const A = this.act;
    if (A && A.type === 'cast' && A.def.charge && !A.fired) { for (const S of ['L', 'R']) { h = this.handPos(S); FX.emit(h.x, h.y, h.z, 1, { kind: 'spark', spd: 4, size: 1 }); } if (Math.random() < 0.5) { h = this.handPos('R'); FX.bolt(h.x, h.y, h.z, h.x + rnd(-1.2, 1.2), h.y + rnd(-1, 1), h.z + rnd(-1.2, 1.2), 0.09, '#9fd0ff', 0.05); } FX.light(this.x, this.y + 1.2, this.z, '#8ac0ff', 2.5, 0.12); }
    if (A && A.type === 'cast' && (A.def.anim === 'sweep' || A.def.anim === 'skystrike')) { const u = A.t / A.dur; if (u > 0.3 && u < (A.def.anim === 'sweep' ? 0.72 : 0.8)) { if (A.def.anim === 'sweep' && (A.i | 0) === 2) { fxTrail(this.el, this.handPos('L'), 1); fxTrail(this.el, this.handPos('R'), 1); } else fxTrail(this.el, this.swingPos(), 1.2); } }
    if (this.armorG) { const t = G.t; for (const p of this.armorPl) { const a = p.a + t * 2.4, rr = p.r; p.m.position.set(this.x + Math.cos(a) * rr, this.y + p.y, this.z + Math.sin(a) * rr); p.m.rotation.set(t * 1.7 + p.a, -a, t); } }
    if (this.el === 'fire' && r < 0.6) { h = this.handPos(r < 0.3 ? 'L' : 'R'); FX.emit(h.x, h.y, h.z, 1, { kind: 'fire', spd: 0.4, dy: 1.3, size: 0.5, life: 0.7 }); }
    else if (this.el === 'water' && r < 0.12) { h = this.handPos(r < 0.06 ? 'L' : 'R'); FX.emit(h.x, h.y, h.z, 1, { kind: 'drop', spd: 0.3 }); }
    else if (this.el === 'wind' && r < 0.18) { h = this.handPos(r < 0.09 ? 'L' : 'R'); FX.emit(h.x, h.y, h.z, 1, { kind: 'wind', spd: 0.3, size: 0.4, life: 0.5 }); }
  }

  control(dt, I, foe) {
    const a = this.act, canAct = M.st === 'fight';
    if (this.ride && canAct && I.c && !this.ride.puppet && this.ride.t > 0.3) { this.stopRide(); I.c = false; } // press the slide button again to stop
    if (canAct && I.dash && this.dashCh >= 1 && !(a && a.type === 'dash') && this.stunT <= 0 && !this.mantle) {
      if (this.ride) this.stopRide();
      let dx = I.mx, dz = I.mz; const l = Math.hypot(dx, dz); if (l < 0.1) { [dx, dz] = fwdOf(this.face); } else { dx /= l; dz /= l; }
      if (a && a.type === 'cast' && a.def.spin) { /* leaving the cyclone */ }
      this.act = { type: 'dash', t: 0, dur: CFG.dashT, dx, dz }; this.dashCh--; this.iT = Math.max(this.iT, 0.17); this.cling = null; this.face = Math.atan2(dx, dz);
      FX.ring(this.x, this.y + 0.9, this.z, 0.3, 1.8, 0.25, '#ffffff'); FX.emit(this.x, this.y + 0.5, this.z, 4, { kind: 'wind', spd: 3, dx: -dx * 6, dz: -dz * 6, size: 0.9 }); Snd.play('dash'); G.fovK = 0.8; if (this === M.p && Net.on) Net.send({ t: 'dash', dx, dz });
    }
    if (!this.act && !this.cling && !this.mantle && this.stunT <= 0 && canAct) {
      if (I.lmb) { if (this.boulderReady()) { if (this.fireBoulder(I)) { this.face = I.faceYaw; this.act = { type: 'spk', t: 0, dur: 0.28 }; } } else if (this.spikeReady() && this.spkCd > 0) { /* next spike is coming */ } else if (this.spikeReady() && this.fireSpike(I, foe)) { this.spkCd = 0.13; this.face = I.faceYaw; this.act = { type: 'spk', t: 0, dur: 0.14 }; } else this.startAtk(I, foe); }
      else for (const k of ['rmb', 'q', 'e', 'c', 'f', 'r', 's']) if (I[k]) { if (this.cast(k, I)) break; }
    }
    if (this.spkCd > 0) this.spkCd -= dt;
    const A = this.act; if (!A) return; A.t += dt;
    if (A.type === 'spk') { if (A.t >= A.dur) this.act = null; }
    else if (A.type === 'atk') {
      if (!A.fired && A.t >= A.dur * 0.42) { A.fired = true; this.meleeHit(A, foe); }
      if (A.t >= A.dur) this.act = null;
    } else if (A.type === 'cast') {
      const d = A.def; if (d.launchAt != null && !A.launched && A.t >= d.launchAt) { A.launched = true; d.launch(this, I); }
      if (!A.fired && A.t >= d.fire) { A.fired = true; d.go(this, I, foe); if (this.act !== A) return; }
      if (A.fired && d.tick) { if (!d.spin) this.face = dampAng(this.face, I.faceYaw, 20, dt); d.tick(this, dt, A, foe); }
      if (A.t >= A.dur) this.act = null;
    } else if (A.type === 'dash') {
      if (A.t >= A.dur) { this.vx *= 0.45; this.vz *= 0.45; this.act = null; }
    } else if (A.type === 'jet') {
      if (!A.hit && foe && !foe.ko && !foe.rag.on && Math.hypot(foe.x - this.x, foe.z - this.z) < 1.8 && Math.abs(foe.y - this.y) < 1.8) { A.hit = true; foe.hurt(this, 16, A.dir.x * 14, A.dir.z * 14, { up: 5, heavy: true }); }
      if (A.t >= A.dur) { this.vx *= 0.35; this.vy *= 0.35; this.vz *= 0.35; this.act = null; }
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
  cast(k, I) {
    const d = CAST[this.el][k]; if (!d || this.cds[k] > 0 || this.flow < d.cost) return false; if (k === 'r' && this === M.p && !Prog.skillR()) { Net.toast('SCYTHE unlocks at level 3'); return false; }
    this.flow -= d.cost; this.flowIdle = 1.2; this.combatT = 3; this.cds[k] = d.cd; this.face = I.faceYaw; this.act = { type: 'cast', key: k, def: d, t: 0, dur: d.dur, fired: false };
    if (d.anim === 'sweep') { this.sweepI = (this.sweepI + 1) % 3; this.act.i = this.sweepI; }
    if (this === M.p && Net.on) Net.send({ t: 'cast', i: this.act.i || 0, k, mx: +I.mx.toFixed(2), mz: +I.mz.toFixed(2), fy: +I.faceYaw.toFixed(3), ad: [I.aimDir.x, I.aimDir.y, I.aimDir.z].map((v) => +v.toFixed(3)), ap: [I.aimPt.x, I.aimPt.y, I.aimPt.z].map((v) => +v.toFixed(2)) });
    return true;
  }

  /* ----- movement: fast, snappy, swift ----- */
  move(dt, I) {
    const a = this.act; let maxS = CFG.run, wx = I.mx, wz = I.mz, mv = Math.hypot(wx, wz);
    if (a && a.type === 'cast') maxS *= a.def.slow == null ? 0.4 : a.def.slow; if (a && a.type === 'atk') maxS *= 0.6;
    if (this.stunT > 0 || M.st !== 'fight') { wx = 0; wz = 0; }
    const ghost = a && (a.type === 'dash' || a.type === 'jet'), riding = !!this.ride; if (this.ride && I.jump && M.st === 'fight') this.stopRide();
    if (this.mantle) { this.mantleStep(dt); return; }
    if (this.cling) { this.clingStep(dt, I); return; }
    const gl = this.glideT > 0 && !this.grounded; if (gl) { this.glideT -= dt; maxS *= 1.25; } else if (this.grounded) this.glideT = 0;
    const sp = this.grounded ? stripAt(this.x, this.z) : null; this.onStrip = sp; let slick = 1;
    if (sp) { if (sp.owner === this) { maxS *= 1.5; slick = 0.4; if (mv > 0.1 && Math.random() < 0.4) FX.emit(this.x, 0.3, this.z, 1, { kind: 'water', spd: 1.5, dy: 1.5, size: 0.8, life: 0.6 }); } else maxS *= 0.65; }
    if (a && a.type === 'dash') { this.vx = a.dx * CFG.dashSpd; this.vz = a.dz * CFG.dashSpd; this.vy = Math.max(0, this.vy) * 0.3; }
    else if (a && a.type === 'jet') { this.vx = a.dir.x * 22; this.vy = a.dir.y * 22; this.vz = a.dir.z * 22; }
    else if (this.ride && !this.ride.puppet) this.rideMove(dt, I, wx, wz, mv);
    else {
      const tx = wx * maxS, tz = wz * maxS, k = (this.stunT > 0 ? 12 : (this.grounded ? CFG.accel * slick : (gl ? CFG.airAccel * 2 : CFG.airAccel))); let dvx = tx - this.vx, dvz = tz - this.vz; const dl = Math.hypot(dvx, dvz), step = k * dt;
      if (dl > step) { dvx *= step / dl; dvz *= step / dl; } this.vx += dvx; this.vz += dvz;
    }
    if (this.grounded) { this.coyote = 0.12; this.airJ = CFG.airJumps; } else if (this.coyote > 0) this.coyote -= dt;
    if (I.jump && M.st === 'fight' && !ghost && this.stunT <= 0) {
      if (this.grounded || this.coyote > 0) { this.vy = CFG.jumpV * 1.12; this.grounded = false; this.coyote = 0; this.setMount('jump'); FX.emit(this.x, this.y + 0.1, this.z, 3, { kind: 'dust', spd: 2, size: 0.6 }); Snd.play('jump'); }
      else if (this.airJ > 0) { this.airJ--; this.vy = CFG.jumpV * 0.98; this.setMount('jump'); this.startFlip(mv > 0.2 ? 1 : -1, 0.62); FX.ring(this.x, this.y + 0.2, this.z, 0.2, 1.4, 0.25, '#ffffff'); Snd.play('jump'); }
    }
    if (!ghost && !(this.ride && !this.ride.puppet)) { this.vy -= CFG.gravity * (gl && this.vy < 3 ? CFG.glideG : 1) * dt; if (this.vy < -CFG.fallMax) this.vy = -CFG.fallMax; if (gl && this.vy < -4) this.vy = -4; }
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    const { floorY, contact } = collide(this); this.grounded = false; if (this.y > 8.4) { this.y = 8.4; if (this.vy > 0) this.vy = 0; }
    if (this.y <= floorY + 0.001 && this.vy <= 0.5) { if (this.vy < -10) { FX.emit(this.x, floorY + 0.1, this.z, 4, { kind: 'dust', spd: 3, size: 0.8 }); FX.ring(this.x, floorY + 0.05, this.z, 0.3, 1.6, 0.25, '#ffffff'); } this.y = floorY; this.vy = 0; this.grounded = true; if (this.ride) this.ride.vy = Math.min(0, this.ride.vy) * 0; }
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
      else if (a && a.type === 'dash') { /* keep dash heading */ }
      else if (this.ride && !busy) this.face = dampAng(this.face, this.ride.puppet ? Math.atan2(this.vx, this.vz) : this.ride.hd, 16, dt);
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
    else if (a && a.type === 'cast') { anim = a.def.anim; u = a.t / a.dur; i = a.i || 0; }
    else if (a && a.type === 'dash') anim = this.grounded ? 'slide' : 'dash';
    else if (a && a.type === 'spk') { anim = 'push'; u = a.t / a.dur; }
    else if (a && a.type === 'jet') anim = 'fly';
    else if (this.ride) anim = 'surf';
    else if (this.glideT > 0 && !this.grounded) anim = 'fly';
    else if (!this.grounded) anim = 'air';
    else if (this.onStrip && this.onStrip.owner === this && Math.hypot(this.vx, this.vz) > 4) anim = 'surf';
    else if (this.landT > 0) { anim = 'crouch'; u = 1 - this.landT / 0.3; }
    else if (Math.hypot(this.vx, this.vz) > 0.8) anim = 'run';
    const wasGr = this.wasG; if (this.remote && wasGr && !this.grounded && this.vy > 5 && !this.flyWant() && !this.ride) this.setMount('jump');
    if (this.landT > 0) this.landT -= dt; if (this.grounded && !this.wasG && this.pvy < -7) this.landT = 0.3; this.wasG = this.grounded; this.pvy = this.vy;
    let flipX = 0;
    this.jetSpin = 0;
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
    this.mountUpdate(dt); if (this.ride) this.rideVisual(dt);
    this.av.update(this.frozenT > 0 ? 0 : dt, { anim, u, i, spd: Math.hypot(this.vx, this.vz) / CFG.run, vy: this.vy, tumX, lie, climb: this.cling && this.vy > 0.5 ? 1 : 0, combat, lean: this.lean, bank: this.bank, flipX, flipZ: 0, stance: this.stance, grounded: this.grounded });
  }
}

/* ---------- enemy AI: builds the same intent object the player input does ---------- */
function aiIntent(f, foe, dt) {
  const D = DIFFS[G.diff], ai = f.ai || (f.ai = { t: 0, str: 1, blk: 0, hold: 0, jumpT: 0 });
  const dx = foe.x - f.x, dz = foe.z - f.z, dist = Math.hypot(dx, dz) || 0.001, ang = Math.atan2(dx, dz), fx = dx / dist, fz = dz / dist, sx = -fz, sz = fx;
  ai.t -= dt; if (ai.t <= 0) { ai.t = D.react * rnd(1.2, 3.2); if (Math.random() < 0.6) ai.str = -ai.str; }
  ai.hold -= dt; ai.jumpT -= dt;
  const I = { mx: 0, mz: 0, faceYaw: ang, jump: false, dash: false, lmb: false, rmb: false, q: false, e: false, c: false, f: false, r: false, fwdIntent: true, aimDir: V3(), aimPt: V3() };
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
    else if (dist > 4 && ready('rmb') && Math.random() < D.abil * dt * 1.8) I.rmb = true;
    else if (f.el === 'wind' && dist < 5 && ready('q') && Math.random() < D.abil * dt * 0.9) I.q = true;
    else if (dist > 3 && dist < 14 && ready('q') && Math.random() < D.abil * dt * 0.7) I.q = true;
    else if (f.el === 'fire' && dist > 4 && dist < 22 && ready('e') && Math.random() < D.abil * dt * 0.5) I.e = true;
    else if (f.el === 'water' && dist > 4 && dist < 15 && ready('e') && Math.random() < D.abil * dt * 0.5) I.e = true;
    else if (f.el === 'wind' && dist < 8 && ready('e') && Math.random() < D.abil * dt * 0.7) I.e = true;
    else if (dist < 10 && !f.sh && ready('s') && Math.random() < D.abil * dt * 0.3) I.s = true;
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
  updateProjs(dt); updateSpires(dt); updateRuns(dt); updateStrips(dt); updateVorts(dt); updateMoves(dt);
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
/* a spike can only be fired when it is close to you and in front of you, and it flies straight where you are facing (no auto-aim) */
const SPIKE_RANGE = 7.5, SPIKE_ARC = 1.0;
Fighter.prototype.fireSpike = function (I, foe) {
  if (!this.spikeReady()) return false;
  const ang = I.faceYaw; let best = null, bd = 1e9;
  for (const s of this.spikes) {
    if (s.rise < 0.85) continue; const sx = s.g.position.x, sz = s.g.position.z; if (Math.hypot(sx - this.x, sz - this.z) > SPIKE_RANGE) continue;
    const a = Math.abs(angDiff(ang, Math.atan2(sx - this.x, sz - this.z))); if (a > SPIKE_ARC) continue; if (a < bd) { bd = a; best = s; }
  }
  if (!best) return false;
  const s = best, sx = s.g.position.x, sz = s.g.position.z;
  this.spikes.splice(this.spikes.indexOf(s), 1); const si = M.spires.indexOf(s); if (si >= 0) M.spires.splice(si, 1); if (s.coll) { killColl(s.coll); s.coll = null; }
  fxEl('earth', sx, 0.3, sz, 6, 4, 0.9); Snd.play('rock');
  const piv = new THREE.Group(); piv.rotation.order = 'YXZ'; piv.position.set(sx, 0, sz); s.g.position.set(0, 0, 0); piv.add(s.g); W.scene.add(piv); // pivot sits at the spike's base; the cone points along +y until it tilts over
  const dx = Math.sin(ang), dz = Math.cos(ang);
  (M.spk = M.spk || []).push({ g: piv, owner: this, x: sx, y: 0, z: sz, dx, dy: 0, dz, h: s.h, t: 0, sp: 0, hit: false });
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
/* ============ UI: menu, HUD, banners, pause, results ============ */
const AB_KEYS = ['lmb', 'rmb', 'q', 'e', 'dash', 'c', 'f', 'r', 's'];
const _pv = new THREE.Vector3();
const UI = {
  preview: null, bannerT: 0, prevEl: null,
  init() {
    document.querySelectorAll('.el').forEach((b) => { b.onclick = () => { G.element = b.dataset.el; Snd.init(); Snd.play('ui'); this.refresh(); }; });
    const dg = $('diffs'); dg.innerHTML = ''; DIFFS.forEach((d, i) => { const b = document.createElement('button'); b.className = 'dbtn'; b.textContent = d.name; b.onclick = () => { G.diff = i; Snd.init(); Snd.play('ui'); this.refresh(); }; dg.appendChild(b); });
    $('play').onclick = () => { Snd.init(); Snd.play('ui'); this.start(); };
    $('btnPause').onclick = () => this.setPause(!G.paused); $('resume').onclick = () => { this.setPause(false); IN.lock(); }; $('quit').onclick = () => this.toMenu();
    $('again').onclick = () => this.start(); $('tomenu').onclick = () => this.toMenu();
    if (TOUCH) document.body.classList.add('touch');
    this.initTune(); this.refresh();
  },
  refresh() {
    document.querySelectorAll('.el').forEach((b) => b.classList.toggle('on', b.dataset.el === G.element));
    document.querySelectorAll('.dbtn').forEach((b, i) => b.classList.toggle('on', i === G.diff));
    const C = CAST[G.element]; $('abilList').innerHTML = [['LMB', C.names[0]], ['RMB', C.names[1]], ['Q', C.names[2]], ...(C.e ? [['E', C.e.name]] : []), ['C', C.names[4]], ['F / M4', C.names[5]], ['R', C.names[6] + (Prog.skillR() ? '' : ' 🔒 LV3')], ['X', C.s.name + ' (shield)'], ['SHIFT', 'DASH · 2 charges'], ['SPACE', 'JUMP · again = FLIP']].map((a) => `<div class="ab2"><b>${a[0]}</b><span>${a[1]}</span></div>`).join('');
    const lv = Prog.level; $('prog').innerHTML = `<b>LV ${lv}</b><span class="xpb"><i style="width:${Math.round(Prog.frac() * 100)}%"></i></span><em>${lv >= 20 ? 'MAX' : Prog.xp + ' / ' + Prog.need(lv + 1) + ' XP'}</em>`;
    $('stances').innerHTML = Prog.stanceNames.map((n, i) => `<button class="stb ${Prog.stance === i ? 'on' : ''} ${Prog.stanceOk(i) ? '' : 'lock'}" data-s="${i}">${n}${Prog.stanceOk(i) ? '' : ' 🔒' + Prog.stanceLv[i]}</button>`).join('');
    document.querySelectorAll('.stb').forEach((b) => { b.onclick = () => { const i = +b.dataset.s; if (!Prog.stanceOk(i)) return; Prog.stance = i; Prog.save(); Snd.play('ui'); this.refresh(); }; });
    this.buildPreview();
  },
  levelUp(l) { this.banner('LEVEL ' + l, 1.4); Net.toast('LEVEL ' + l + ' · ' + Prog.unlocks(l)); Snd.play('win'); },
  buildPreview() {
    if (this.preview && this.prevEl === G.element) return; if (this.preview) W.scene.remove(this.preview.root);
    this.preview = makeAvatar(LOOKS[G.element]); this.prevEl = G.element; this.preview.root.position.set(0, 0, 0); W.scene.add(this.preview.root);
  },
  tuneOpen: false, tsp: 0,
  initTune() {
    const box = $('tuneList'); box.innerHTML = TUNE_DEF.map((d) => `<label>${d[1]}<b id="tv_${d[0]}">${(+TUNE[d[0]]).toFixed(2)}</b><input type="range" min="${d[2]}" max="${d[3]}" step="0.01" value="${TUNE[d[0]]}" data-k="${d[0]}"></label>`).join('');
    box.oninput = (e) => { const k = e.target.dataset.k; if (!k) return; TUNE[k] = +e.target.value; $('tv_' + k).textContent = (+e.target.value).toFixed(2); try { localStorage.setItem('stonefire.tune', JSON.stringify(TUNE)); } catch (er) { /* ignore */ } };
    const open = () => { this.tuneOpen = true; $('tune').classList.add('show'); this.buildPreview(); };
    $('btnTune').onclick = open; $('tuneClose').onclick = () => { this.tuneOpen = false; $('tune').classList.remove('show'); };
    $('tuneReset').onclick = () => { TUNE_DEF.forEach((d) => { TUNE[d[0]] = d[4]; }); try { localStorage.removeItem('stonefire.tune'); } catch (er) { /* ignore */ } this.initTune(); };
    $('tuneCopy').onclick = () => { const t = JSON.stringify(TUNE); $('tuneOut').value = t; try { navigator.clipboard.writeText(t); } catch (er) { /* ignore */ } $('tuneOut').select(); };
  },
  menuFrame(dt) {
    const t = G.t * 0.25; if (this.preview) { this.preview.root.rotation.y = Math.sin(G.t * 0.4) * 0.5 + 0.3; if (this.tuneOpen) { // jog / stop cycle so the swing, lean and cloth follow-through can be judged
        const want = Math.sin(G.t * 1.1) > -0.2 ? 1 : 0, prev = this.tsp; this.tsp = damp(this.tsp, want, 3.5, dt); const acc = (this.tsp - prev) / Math.max(dt, 1e-3); this.preview.root.rotation.y = 0.5;
        this.preview.update(dt, { anim: this.tsp > 0.12 ? 'run' : 'guard', spd: this.tsp, vy: 0, combat: this.tsp < 0.12, stance: Prog.stance, grounded: true, lean: clamp(acc * 0.12, -0.5, 0.6), bank: Math.sin(G.t * 0.9) * 0.25 * this.tsp });
      } else this.preview.update(dt, { anim: 'guard', spd: 0, vy: 0, combat: true, stance: Prog.stance, grounded: true }); }
    W.cam.position.set(Math.sin(t) * 5.6, 1.7, Math.cos(t) * 5.6 - 0); W.cam.lookAt(0, 1.15, 0); W.cam.fov = W.cam.aspect < 1.2 ? 60 : 45; W.cam.updateProjectionMatrix();
  },
  setNames() {
    const C = CAST[M.p.el], names = [C.names[0], C.rmb.name, C.q.name, C.e ? C.e.name : '', 'DASH', C.c.name, C.f.name, C.r.name, C.s.name], keys = ['LMB', 'RMB', 'Q', 'E', 'SHIFT', 'C', 'F', 'R', 'X'];
    document.querySelectorAll('.ab').forEach((el, i) => { el.querySelector('small').textContent = TOUCH ? names[i] : keys[i]; el.title = names[i]; });
    $('glyphs').textContent = '';
  },
  startNet(el, foeEl, host, opp) {
    if (this.preview) { W.scene.remove(this.preview.root); this.preview = null; this.prevEl = null; }
    IN.clear(); G.paused = false; G.mode = 'fight'; this.show('menu', false); this.show('over', false); this.show('pause', false); this.show('hud', true); document.body.classList.add('fighting');
    startNetMatch(el, foeEl, host, opp); this.setNames(); IN.lock(); $('again').style.display = 'none'; if (!TOUCH) Net.toast('Click the game to capture the mouse');
  },
  start() {
    $('again').style.display = '';
    if (this.preview) { W.scene.remove(this.preview.root); this.preview = null; this.prevEl = null; }
    IN.clear(); G.paused = false; G.mode = 'fight'; this.show('menu', false); this.show('over', false); this.show('pause', false); this.show('hud', true); document.body.classList.add('fighting');
    startMatch(G.element); this.setNames(); IN.lock();
  },
  show(id, on) { $(id).classList.toggle('show', on); },
  banner(txt, sec) { const b = $('banner'); b.textContent = txt; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); b.style.display = 'block'; this.bannerT = sec; },
  setPause(v) {
    if (G.mode !== 'fight' || M.st === 'over') return; G.paused = M.net ? false : v; this.show('pause', v); IN.clear();
    if (v && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
  },
  toMenu() {
    Net.leave(); $('again').style.display = ''; this.show('pause', false); this.show('over', false); this.show('hud', false); this.show('menu', true); document.body.classList.remove('fighting');
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
    clearField(); if (M.p) W.scene.remove(M.p.av.root); if (M.e) W.scene.remove(M.e.av.root); M.p = M.e = null; M.st = 'menu'; G.mode = 'menu'; G.paused = false; this.buildPreview();
  },
  matchOver(won, note) {
    $('overT').textContent = won ? 'VICTORY' : 'DEFEATED'; $('overT').className = won ? 'win' : 'lose'; $('overS').textContent = note || `Rounds ${M.wins[0]} – ${M.wins[1]}`; { const lv = Prog.add((won ? 60 : 15) * xpMul()); if (lv) this.levelUp(lv); } if (M.net) Net.finish(won);
    setTimeout(() => { if (G.mode !== 'fight') return; this.show('over', true); if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } } }, 500);
  },
  hud(dt) {
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').style.display = 'none'; }
    const p = M.p, e = M.e; if (!p || !e) return;
    $('hpf').style.width = (p.hp / p.maxHp * 100) + '%'; $('hpt').textContent = Math.ceil(p.hp) + ' / ' + p.maxHp; $('lv').textContent = 'LV ' + Prog.level;
    const fl = p.flow / CFG.flowMax; $('flf').style.width = (fl * 100) + '%'; $('flt').textContent = Math.round(fl * 100) + '%'; $('low').textContent = fl < 0.35 ? 'LOW FLOW' : ''; $('flf').classList.toggle('low', fl < 0.35);
    $('timer').textContent = Math.max(0, Math.ceil(M.roundT)); $('rnd').textContent = 'ROUND ' + M.round + ' · BEST OF 3';
    $('pips').textContent = '●'.repeat(M.wins[0]) + '○'.repeat(2 - Math.min(2, M.wins[0])) + '   |   ' + '○'.repeat(2 - Math.min(2, M.wins[1])) + '●'.repeat(M.wins[1]);
    const C = CAST[p.el];
    document.querySelectorAll('.ab').forEach((el, i) => {
      const k = AB_KEYS[i]; let frac = 0, no = false, txt = ''; if (k !== 'lmb' && k !== 'dash' && !C[k]) { el.style.display = 'none'; return; } el.style.display = '';
      if (k === 'dash') { frac = p.dashCh >= p.dashMax ? 0 : 1 - p.dashRc / CFG.dashRecharge; txt = String(p.dashCh); no = p.dashCh < 1; }
      else if (k !== 'lmb') { frac = Math.max(0, p.cds[k]) / C[k].cd; no = p.flow < C[k].cost; if (k === 'r' && !Prog.skillR()) { no = true; txt = 'LV3'; } }
      if (k === 'c' && p.ride) { frac = 0; no = false; txt = 'STOP'; } // the slide is running: this button now stops it
      if (k === 'lmb' && p.boulderReady && p.boulderReady()) txt = '1'; else if (k === 'lmb' && p.spikeReady && p.spikeReady() > 0) txt = String(p.spikes.length); // spikes left to fire
      el.style.setProperty('--cd', (frac * 360).toFixed(0) + 'deg'); el.classList.toggle('nof', no && frac === 0); el.classList.toggle('act', (k === 'c' && !!p.ride) || (k === 'lmb' && txt !== '')); el.querySelector('em').textContent = txt;
    });
    $('hud').classList.toggle('hitm', M.hitMark > 0); document.body.classList.toggle('lowhp', p.hp / p.maxHp < 0.3);
    _pv.set(e.x, e.y + 2.15, e.z); _pv.project(W.cam); const fb = $('foebar'), fn = $('foename');
    if (_pv.z < 1 && !e.ko) { fb.style.display = 'block'; fb.style.left = ((_pv.x * 0.5 + 0.5) * window.innerWidth) + 'px'; fb.style.top = ((-_pv.y * 0.5 + 0.5) * window.innerHeight) + 'px'; fb.firstElementChild.style.width = (e.hp / e.maxHp * 100) + '%'; if (e.name) { fn.style.display = 'block'; fn.textContent = e.name; fn.style.left = fb.style.left; fn.style.top = fb.style.top; } else fn.style.display = 'none'; } else { fb.style.display = 'none'; fn.style.display = 'none'; }
  },
};
/* ============ online: Firebase Auth + Firestore (profiles, search, ranking, challenges, signalling),
   Cloudinary (profile photos) and a WebRTC data channel for the real-time match itself ============ */
const NC = window.STONEFIRE_NET || {};
const FBV = '10.14.1';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICE_SERVERS = (NC.iceServers && NC.iceServers.length) ? NC.iceServers : [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const q2 = (v, d) => Math.round(v * Math.pow(10, d)) / Math.pow(10, d);

const Net = {
  ready: false, fb: null, user: null, me: null, on: false, host: false, pc: null, chId: null, opp: null, ch: {}, incoming: [], outgoing: [], gsubs: [], rsubs: [], watched: {}, iceQ: [], remoteSet: false,
  snapT: 0, seq: 0, began: false, done: false, helloSent: false, helloGot: false, gotOffer: false, gotAnswer: false, connT: 0, rank: null, lastIncoming: 0, resultTxt: '',
  configured() { const f = NC.firebase; return !!(f && f.apiKey && !/YOUR_/.test(f.apiKey) && f.projectId && !/YOUR_/.test(f.projectId)); },
  async init() {
    if (this.ready) return true; if (!this.configured()) return false;
    try {
      const b = `https://www.gstatic.com/firebasejs/${FBV}/`, [app, auth, fs] = await Promise.all([import(b + 'firebase-app.js'), import(b + 'firebase-auth.js'), import(b + 'firebase-firestore.js')]);
      const a = app.initializeApp(NC.firebase); this.fb = { auth, fs, A: auth.getAuth(a), D: fs.initializeFirestore(a, { experimentalAutoDetectLongPolling: true }) };
      auth.onAuthStateChanged(this.fb.A, (u) => this.onAuth(u)); this.ready = true;
      setInterval(() => { if (this.me && !document.hidden) this.fb.fs.updateDoc(this.fb.fs.doc(this.fb.D, 'users', this.user.uid), { seen: this.fb.fs.serverTimestamp() }).catch(() => {}); }, 30000);
      return true;
    } catch (e) { console.error(e); OUI.msg('Could not load Firebase: ' + (e.message || e)); return false; }
  },
  toast(t) { OUI.msg(t); const el = $('toast'); if (el) { el.textContent = t; el.classList.add('show'); clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('show'), 4000); } },

  /* ----- account ----- */
  async onAuth(u) {
    this.user = u; this.me = null; this.stopGlobal();
    if (u) {
      try { const { fs, D } = this.fb, s = await fs.getDoc(fs.doc(D, 'users', u.uid)); if (s.exists()) { this.me = s.data(); if ((this.me.xp | 0) > Prog.xp) { Prog.xp = this.me.xp | 0; } Prog.save(); this.startGlobal(); fs.updateDoc(s.ref, { seen: fs.serverTimestamp() }).catch(() => {}); } } catch (e) { this.toast('Profile load failed: ' + e.message); }
    }
    OUI.render();
  },
  fail(e) { const c = e && e.code || ''; this.toast(({ 'auth/invalid-credential': 'Wrong email or password.', 'auth/email-already-in-use': 'That email already has an account.', 'auth/weak-password': 'Password needs 6+ characters.', 'auth/invalid-email': 'Invalid email.', 'auth/popup-closed-by-user': 'Sign-in cancelled.' })[c] || (e && e.message) || 'Something went wrong.'); },
  async signUp(em, pw) { try { await this.fb.auth.createUserWithEmailAndPassword(this.fb.A, em, pw); } catch (e) { this.fail(e); } },
  async signIn(em, pw) { try { await this.fb.auth.signInWithEmailAndPassword(this.fb.A, em, pw); } catch (e) { this.fail(e); } },
  async google() { try { await this.fb.auth.signInWithPopup(this.fb.A, new this.fb.auth.GoogleAuthProvider()); } catch (e) { this.fail(e); } },
  async signOut() { this.leave(); await this.fb.auth.signOut(this.fb.A); },
  async createProfile(name) {
    name = String(name || '').trim(); if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) { this.toast('Name: 3-16 letters, numbers or _'); return; }
    const { fs, D } = this.fb, low = name.toLowerCase(), uid = this.user.uid;
    try {
      await fs.runTransaction(D, async (tx) => {
        const nref = fs.doc(D, 'usernames', low), n = await tx.get(nref); if (n.exists()) throw new Error('That name is taken.');
        tx.set(nref, { uid }); tx.set(fs.doc(D, 'users', uid), { uid, name, nameLower: low, photo: '', elo: 1000, wins: 0, losses: 0, element: G.element, created: fs.serverTimestamp(), seen: fs.serverTimestamp() });
      });
      await this.onAuth(this.user);
    } catch (e) { this.toast(e.message); }
  },
  async upload(file) {
    const c = NC.cloudinary || {}; if (!c.cloudName || /YOUR_/.test(c.cloudName)) throw new Error('Cloudinary is not configured (netconfig.js).');
    if (!/^image\//.test(file.type)) throw new Error('Pick an image file.'); if (file.size > 6e6) throw new Error('Image is over 6 MB.');
    const fd = new FormData(); fd.append('file', file); fd.append('upload_preset', c.uploadPreset); fd.append('folder', 'stonefire/avatars');
    const r = await fetch(`https://api.cloudinary.com/v1_1/${c.cloudName}/image/upload`, { method: 'POST', body: fd }), j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.message) || 'Upload failed'); return j.secure_url.replace('/upload/', '/upload/c_fill,w_200,h_200,g_face,f_auto,q_auto/');
  },
  async setPhoto(file) { try { this.toast('Uploading…'); const url = await this.upload(file); await this.fb.fs.updateDoc(this.fb.fs.doc(this.fb.D, 'users', this.user.uid), { photo: url }); this.me.photo = url; this.toast('Photo updated'); OUI.render(); } catch (e) { this.toast(e.message); } },

  /* ----- players, ranking ----- */
  async search(t) {
    const { fs, D } = this.fb, col = fs.collection(D, 'users'); t = String(t || '').trim().toLowerCase();
    const qy = t ? fs.query(col, fs.where('nameLower', '>=', t), fs.where('nameLower', '<=', t + ''), fs.limit(12)) : fs.query(col, fs.orderBy('seen', 'desc'), fs.limit(12));
    return (await fs.getDocs(qy)).docs.map((d) => d.data());
  },
  async leaderboard() { const { fs, D } = this.fb; return (await fs.getDocs(fs.query(fs.collection(D, 'users'), fs.orderBy('elo', 'desc'), fs.limit(25)))).docs.map((d) => d.data()); },
  async myRank() { try { const { fs, D } = this.fb; const c = await fs.getCountFromServer(fs.query(fs.collection(D, 'users'), fs.where('elo', '>', this.me.elo))); this.rank = c.data().count + 1; } catch (e) { this.rank = null; } },
  isOnline(u) { const s = u && u.seen && u.seen.toMillis ? u.seen.toMillis() : 0; return Date.now() - s < 75000; },

  /* ----- challenges ----- */
  recent(c) { const t = c.created && c.created.toMillis ? c.created.toMillis() : Date.now(); return Date.now() - t < 600000; },
  startGlobal() {
    const { fs, D } = this.fb, uid = this.user.uid, col = fs.collection(D, 'challenges');
    this.gsubs.push(fs.onSnapshot(fs.query(col, fs.where('to', '==', uid), fs.where('status', '==', 'pending')), (qs) => {
      this.incoming = qs.docs.map((d) => Object.assign({ id: d.id }, d.data())).filter((c) => this.recent(c));
      if (this.incoming.length > this.lastIncoming) this.toast(this.incoming[0].fromName + ' challenged you!'); this.lastIncoming = this.incoming.length; OUI.render(); OUI.badge();
    }, (e) => this.toast('Challenges: ' + e.message)));
    this.gsubs.push(fs.onSnapshot(fs.query(col, fs.where('from', '==', uid), fs.where('status', '==', 'pending')), (qs) => {
      this.outgoing = qs.docs.map((d) => Object.assign({ id: d.id }, d.data())).filter((c) => this.recent(c));
      for (const c of this.outgoing) this.watchHost(c.id); OUI.render();
    }, () => {}));
  },
  stopGlobal() { for (const u of this.gsubs) u(); this.gsubs = []; for (const k in this.watched) this.watched[k](); this.watched = {}; this.incoming = []; this.outgoing = []; this.lastIncoming = 0; OUI.badge(); },
  watchHost(id) {
    if (this.watched[id]) return; const { fs, D } = this.fb;
    this.watched[id] = fs.onSnapshot(fs.doc(D, 'challenges', id), (s) => {
      const d = s.data(); if (!d) return;
      if (d.status === 'accepted' && !this.pc && !this.on) { this.toast(d.toName + ' accepted. Connecting…'); this.startRTC(true, id); }
      if (d.status !== 'pending') { if (d.status === 'declined') this.toast(d.toName + ' declined.'); if (this.watched[id]) { this.watched[id](); delete this.watched[id]; } }
    });
  },
  async challenge(opp) {
    if (!this.me) return this.toast('Create your profile first.'); if (opp.uid === this.user.uid) return this.toast("You can't challenge yourself.");
    if (this.outgoing.some((c) => c.to === opp.uid)) return this.toast('Already challenged ' + opp.name + '.');
    const { fs, D } = this.fb;
    try { await fs.addDoc(fs.collection(D, 'challenges'), { from: this.user.uid, fromName: this.me.name, fromElo: this.me.elo, fromPhoto: this.me.photo || '', fromEl: G.element, to: opp.uid, toName: opp.name, status: 'pending', created: fs.serverTimestamp() }); this.toast('Challenge sent to ' + opp.name + '. Stay on this screen.'); } catch (e) { this.toast(e.message); }
  },
  async cancel(id) { const { fs, D } = this.fb; try { await fs.updateDoc(fs.doc(D, 'challenges', id), { status: 'cancelled' }); } catch (e) { this.toast(e.message); } },
  async accept(c) {
    if (this.pc || this.on) return this.toast('Already connecting.'); const { fs, D } = this.fb;
    try { await fs.updateDoc(fs.doc(D, 'challenges', c.id), { status: 'accepted', toEl: G.element, toElo: this.me.elo }); this.toast('Connecting to ' + c.fromName + '…'); this.startRTC(false, c.id); } catch (e) { this.toast(e.message); }
  },
  async decline(c) { const { fs, D } = this.fb; try { await fs.updateDoc(fs.doc(D, 'challenges', c.id), { status: 'declined' }); } catch (e) { this.toast(e.message); } },

  /* ----- WebRTC (Firestore is only the signalling channel) ----- */
  async startRTC(host, id) {
    this.cleanupRTC(); const { fs, D } = this.fb; Object.assign(this, { host, chId: id, began: false, helloSent: false, helloGot: false, done: false, iceQ: [], remoteSet: false, gotOffer: false, gotAnswer: false, opp: null });
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS }), uid = this.user.uid;
    pc.onicecandidate = (e) => { if (e.candidate) fs.addDoc(fs.collection(D, 'challenges', id, 'ice'), { from: uid, c: JSON.stringify(e.candidate.toJSON()) }).catch(() => {}); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.lost(); };
    const wire = (c) => { this.ch[c.label] = c; c.onmessage = (e) => this.recv(e.data); if (c.label === 'evt') { c.onopen = () => this.sayHello(); c.onclose = () => this.lost(); if (c.readyState === 'open') this.sayHello(); } };
    if (host) { wire(pc.createDataChannel('snap', { ordered: false, maxRetransmits: 0 })); wire(pc.createDataChannel('evt')); } else pc.ondatachannel = (e) => wire(e.channel);
    const ref = fs.doc(D, 'challenges', id), flush = () => { this.remoteSet = true; for (const c of this.iceQ) pc.addIceCandidate(c).catch(() => {}); this.iceQ = []; };
    this.rsubs.push(fs.onSnapshot(fs.collection(D, 'challenges', id, 'ice'), (qs) => qs.docChanges().forEach((ch) => { if (ch.type !== 'added') return; const d = ch.doc.data(); if (d.from === uid) return; const cand = JSON.parse(d.c); if (this.remoteSet) pc.addIceCandidate(cand).catch(() => {}); else this.iceQ.push(cand); })));
    this.connT = setTimeout(() => { if (!this.began) { this.toast('Could not connect (a strict network may need a TURN server).'); this.cleanupRTC(); } }, 25000);
    try {
      if (host) {
        const o = await pc.createOffer(); await pc.setLocalDescription(o); await fs.updateDoc(ref, { offer: { type: o.type, sdp: o.sdp } });
        this.rsubs.push(fs.onSnapshot(ref, (s) => { const d = s.data(); if (d && d.answer && !this.gotAnswer) { this.gotAnswer = true; pc.setRemoteDescription(d.answer).then(flush).catch(() => {}); } }));
      } else {
        this.rsubs.push(fs.onSnapshot(ref, async (s) => { const d = s.data(); if (d && d.offer && !this.gotOffer) { this.gotOffer = true; await pc.setRemoteDescription(d.offer); flush(); const a = await pc.createAnswer(); await pc.setLocalDescription(a); await fs.updateDoc(ref, { answer: { type: a.type, sdp: a.sdp } }); } }));
      }
    } catch (e) { this.toast('Connection error: ' + e.message); this.cleanupRTC(); }
  },
  cleanupRTC() {
    clearTimeout(this.connT); for (const u of this.rsubs) u(); this.rsubs = []; for (const k in this.ch) { try { this.ch[k].close(); } catch (e) { /* ignore */ } } this.ch = {}; if (this.pc) { try { this.pc.close(); } catch (e) { /* ignore */ } this.pc = null; } this.on = false;
  },
  sayHello() { if (this.helloSent) return; this.helloSent = true; this.send({ t: 'hello', el: G.element, name: this.me.name, elo: this.me.elo, photo: this.me.photo || '', uid: this.user.uid }); this.tryBegin(); },
  tryBegin() { if (this.began || !this.helloSent || !this.helloGot) return; this.began = true; clearTimeout(this.connT); this.on = true; OUI.close(); UI.startNet(G.element, this.opp.el, this.host, this.opp); },
  send(m) { const c = this.ch.evt; if (c && c.readyState === 'open') { try { c.send(JSON.stringify(m)); } catch (e) { /* ignore */ } } },
  tick(dt) {
    this.snapT += dt; if (this.snapT < 0.05 || !M.p || M.st === 'menu') return; this.snapT = 0; const m = JSON.stringify(this.snapOf(M.p));
    const ch = this.ch.snap && this.ch.snap.readyState === 'open' ? this.ch.snap : this.ch.evt; if (ch && ch.readyState === 'open') { try { ch.send(m); } catch (e) { /* ignore */ } }
  },
  snapOf(f) {
    const r = f.rag, c = f.cling;
    return { t: 's', n: ++this.seq, x: q2(f.x, 2), y: q2(f.y, 2), z: q2(f.z, 2), vx: q2(f.vx, 1), vy: q2(f.vy, 1), vz: q2(f.vz, 1), f: q2(f.face, 2), g: f.grounded ? 1 : 0, hp: Math.round(f.hp), fl: Math.round(f.flow), rg: r.on ? 1 : 0, rs: q2(r.spin, 2), ru: r.up ? 1 : 0, rt: q2(r.ut, 2),
      ko: f.ko ? 1 : 0, sn: f.stunT > 0 && !(f.frozenT > 0) ? 1 : 0, cl: c ? 1 : 0, cx: c ? c.nx : 0, cz: c ? c.nz : 0, mn: f.mantle ? 1 : 0, gl: f.glideT > 0 && !f.grounded ? 1 : 0, rd: f.ride ? 1 : 0, fz: f.frozenT > 0 ? 1 : 0, fd: f.flip ? f.flip.dir : 0, ac: f.act ? 1 : 0, dc: f.dashCh, mh: f.maxHp, dm: q2(f.dmgMul, 2), sc: f.stance | 0 };
  },
  recv(raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; } const e = M.e;
    if (m.t === 'hello') { this.opp = { el: ELS.includes(m.el) ? m.el : 'earth', name: String(m.name || 'Player').slice(0, 16), elo: +m.elo || 1000, photo: m.photo || '', uid: m.uid }; this.helloGot = true; this.tryBegin(); return; }
    if (!M.net || !e || !e.remote) return;
    if (m.t === 's') { if (m.n > (this.lastN || 0) || m.n < 20) { this.lastN = m.n; e.applySnap(m); } }
    else if (m.t === 'cast') e.remoteCast(m); else if (m.t === 'atk') e.remoteAtk(m); else if (m.t === 'dash') e.remoteDash(m); else if (m.t === 'spk') e.remoteSpike(m); else if (m.t === 'bld') e.remoteBoulder(m); else if (m.t === 'ridestop') e.stopRide(true);
    else if (m.t === 'ko') { e.ko = true; e.hp = 0; }
    else if (m.t === 'tu') { if (M.st === 'fight') roundOver(m.w === 0 ? 1 : m.w === 1 ? 0 : -1); }
    else if (m.t === 'next') M.net.peerR = Math.max(M.net.peerR, m.r);
    else if (m.t === 'bye') this.lost();
  },
  lost() {
    if (this.done) return; if (M.net && !M.net.over && M.st !== 'over' && G.mode === 'fight') { M.net.over = true; M.st = 'over'; UI.matchOver(true, 'Opponent left the match'); }
    else if (!this.began) this.toast('Connection lost.'); this.cleanupRTC();
  },
  leave() { if (M.net && !M.net.over && M.st !== 'over' && this.began) { this.send({ t: 'bye' }); M.net.over = true; this.finish(false); } this.cleanupRTC(); M.net = null; },
  /* ranking: each player updates only their own record (Elo, K=24). */
  async finish(won) {
    if (this.done || !this.me || !this.opp) return; this.done = true; const { fs, D } = this.fb, opp = this.opp, ref = fs.doc(D, 'users', this.user.uid);
    try {
      const res = await fs.runTransaction(D, async (tx) => {
        const cur = (await tx.get(ref)).data(), ex = 1 / (1 + Math.pow(10, (opp.elo - cur.elo) / 400)), d = Math.round(24 * ((won ? 1 : 0) - ex)), elo = Math.max(100, cur.elo + d);
        tx.update(ref, { elo, wins: cur.wins + (won ? 1 : 0), losses: cur.losses + (won ? 0 : 1), element: G.element, seen: fs.serverTimestamp() }); return { elo, d, wins: cur.wins + (won ? 1 : 0), losses: cur.losses + (won ? 0 : 1) };
      });
      Object.assign(this.me, { elo: res.elo, wins: res.wins, losses: res.losses }); this.resultTxt = `Ranking ${res.d >= 0 ? '+' : ''}${res.d}  ·  ${res.elo}`; const o = $('overS'); if (o) o.textContent += '  ·  ' + this.resultTxt;
      fs.updateDoc(fs.doc(D, 'challenges', this.chId), { status: 'done' }).catch(() => {});
    } catch (e) { console.error(e); }
  },
};

/* ============ online screens ============ */
const OUI = {
  tab: 'acct', open: false, cache: {},
  init() {
    $('btnOnline').onclick = () => { Snd.init(); Snd.play('ui'); this.show(); };
    $('olClose').onclick = () => this.close();
    document.querySelectorAll('#olTabs [data-tab]').forEach((b) => { b.onclick = () => { this.tab = b.dataset.tab; this.render(); }; });
    $('olBody').addEventListener('click', (e) => this.click(e));
    $('olBody').addEventListener('change', (e) => { if (e.target.id === 'olFile' && e.target.files[0]) Net.setPhoto(e.target.files[0]); });
    $('olBody').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'olQ') this.doSearch(); });
  },
  async show() { this.open = true; $('online').classList.add('show'); this.render(); if (await Net.init()) this.render(); },
  close() { this.open = false; $('online').classList.remove('show'); },
  msg(t) { const m = $('olMsg'); if (m) m.textContent = t || ''; },
  badge() { const b = $('btnOnline'); if (b) b.dataset.n = Net.incoming.length || ''; },
  av(u, cls) { return u && u.photo ? `<img class="${cls || 'pf'}" src="${esc(u.photo)}" alt="">` : `<span class="${cls || 'pf'} ph">${esc((u && u.name || '?')[0] || '?').toUpperCase()}</span>`; },
  row(u, extra) { return `<div class="pl">${this.av(u)}<div class="pn"><b>${esc(u.name)}</b><i>${esc((u.element || '').toUpperCase())} · ${u.wins || 0}W ${u.losses || 0}L</i></div><span class="elo">${u.elo || 1000}</span>${extra || ''}</div>`; },
  render() {
    if (!this.open) return; document.querySelectorAll('#olTabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const B = $('olBody'), keep = document.activeElement && document.activeElement.id; if (keep === 'olQ' || keep === 'olEm' || keep === 'olPw' || keep === 'olNm') return;
    if (!Net.configured()) { B.innerHTML = `<p class="note"><b>Online play is not set up yet.</b><br>Open <code>netconfig.js</code>, paste your Firebase web config and Cloudinary cloud name + unsigned upload preset, then reload. Rules for Firestore are in <code>firebase/firestore.rules</code>.</p>`; return; }
    if (!Net.ready) { B.innerHTML = '<p class="note">Loading…</p>'; return; }
    if (!Net.user) { if (this.tab !== 'acct') this.tab = 'acct'; B.innerHTML = `<div class="form"><input id="olEm" type="email" placeholder="Email" autocomplete="email"><input id="olPw" type="password" placeholder="Password (6+)" autocomplete="current-password"><div class="row2"><button data-a="signin">SIGN IN</button><button data-a="signup">CREATE ACCOUNT</button></div><button data-a="google" class="alt">CONTINUE WITH GOOGLE</button></div>`; return; }
    if (!Net.me) { B.innerHTML = `<div class="form"><p class="note">Pick the name other players will search for.</p><input id="olNm" placeholder="Username (3-16, letters/numbers/_)" maxlength="16"><button data-a="mkprofile">CREATE PROFILE</button><button data-a="signout" class="alt">SIGN OUT</button></div>`; return; }
    if (this.tab === 'acct') {
      B.innerHTML = `<div class="me">${this.av(Net.me, 'pf big')}<div><h3>${esc(Net.me.name)}</h3><p>Ranking <b>${Net.me.elo}</b>${Net.rank ? ' · #' + Net.rank : ''} · ${Net.me.wins}W ${Net.me.losses}L</p></div></div><label class="up">Change photo<input id="olFile" type="file" accept="image/*" hidden></label><button data-a="signout" class="alt">SIGN OUT</button>`; Net.myRank().then(() => { if (this.open && this.tab === 'acct' && Net.rank) { const p = B.querySelector('.me p'); if (p) p.innerHTML = `Ranking <b>${Net.me.elo}</b> · #${Net.rank} · ${Net.me.wins}W ${Net.me.losses}L`; } });
    } else if (this.tab === 'play') {
      B.innerHTML = `<div class="srch"><input id="olQ" placeholder="Search player name"><button data-a="search">SEARCH</button></div><div id="olRes">${this.cache.res || '<p class="note">Search a name, or press search with it empty to see recently active players.</p>'}</div>`;
    } else if (this.tab === 'rank') {
      B.innerHTML = '<p class="note">Loading…</p>'; Net.leaderboard().then((l) => { if (this.tab !== 'rank' || !this.open) return; B.innerHTML = l.map((u, i) => `<div class="pl ${u.uid === Net.user.uid ? 'self' : ''}"><span class="rk">${i + 1}</span>${this.av(u)}<div class="pn"><b>${esc(u.name)}</b><i>${u.wins || 0}W ${u.losses || 0}L</i></div><span class="elo">${u.elo || 1000}</span>${u.uid !== Net.user.uid ? `<button class="mini" data-a="ch" data-u="${esc(u.uid)}">⚔</button>` : ''}</div>`).join('') || '<p class="note">No players yet.</p>'; this.cache.users = Object.fromEntries(l.map((u) => [u.uid, u])); }).catch((e) => { B.innerHTML = `<p class="note">${esc(e.message)}</p>`; });
    } else {
      const inc = Net.incoming.map((c) => `<div class="pl">${this.av({ name: c.fromName, photo: c.fromPhoto })}<div class="pn"><b>${esc(c.fromName)}</b><i>${esc((c.fromEl || '').toUpperCase())} · ${c.fromElo || 1000}</i></div><button class="mini ok" data-a="acc" data-id="${esc(c.id)}">ACCEPT</button><button class="mini" data-a="dec" data-id="${esc(c.id)}">✕</button></div>`).join('');
      const out = Net.outgoing.map((c) => `<div class="pl"><div class="pn"><b>${esc(c.toName)}</b><i>waiting… keep this open</i></div><button class="mini" data-a="can" data-id="${esc(c.id)}">CANCEL</button></div>`).join('');
      B.innerHTML = `<h4>INCOMING</h4>${inc || '<p class="note">No challenges.</p>'}<h4>SENT</h4>${out || '<p class="note">None.</p>'}`;
    }
  },
  async doSearch() {
    const t = $('olQ').value; const res = $('olRes'); res.innerHTML = '<p class="note">Searching…</p>';
    try { const l = (await Net.search(t)).filter((u) => u.uid !== Net.user.uid); this.cache.users = Object.fromEntries(l.map((u) => [u.uid, u])); this.cache.res = l.map((u) => this.row(u, `<i class="dot ${Net.isOnline(u) ? 'on' : ''}"></i><button class="mini ok" data-a="ch" data-u="${esc(u.uid)}">CHALLENGE</button>`)).join('') || '<p class="note">No players found.</p>'; res.innerHTML = this.cache.res; } catch (e) { res.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
  },
  click(e) {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; Snd.play('ui');
    if (a === 'signin') Net.signIn($('olEm').value.trim(), $('olPw').value); else if (a === 'signup') Net.signUp($('olEm').value.trim(), $('olPw').value); else if (a === 'google') Net.google();
    else if (a === 'signout') Net.signOut(); else if (a === 'mkprofile') Net.createProfile($('olNm').value); else if (a === 'search') this.doSearch();
    else if (a === 'ch') { const u = (this.cache.users || {})[b.dataset.u]; if (u) Net.challenge(u); }
    else if (a === 'acc') Net.accept(Net.incoming.find((c) => c.id === b.dataset.id)); else if (a === 'dec') Net.decline(Net.incoming.find((c) => c.id === b.dataset.id)); else if (a === 'can') Net.cancel(b.dataset.id);
  },
};
/* ============ boot + main loop ============ */
let _last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(0.05, (now - _last) / 1000); _last = now; G.t += dt;
  if (G.hitstop > 0) { G.hitstop -= dt; dt *= 0.1; }
  if (G.mode === 'fight') { if (!G.paused) { updateMatch(dt); updateCamera(dt); UI.hud(dt); FX.update(dt); } }
  else { UI.menuFrame(dt); FX.update(dt); }
  W.ren.render(W.scene, W.cam);
}
function boot() {
  try {
    buildWorld(); FX.init(W.scene); IN.init(); UI.init(); OUI.init();
    const ld = $('loading'); if (ld) ld.style.display = 'none';
    requestAnimationFrame(frame);
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch (err) {
    const ld = $('loading'); if (ld) { ld.style.display = 'flex'; ld.innerHTML = 'Could not start<small>' + String(err && err.message || err) + '</small>'; }
    console.error(err);
  }
}
loadRemy().then(boot, boot);
