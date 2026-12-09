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
  VERSION: '0.9.12',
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
