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
  VERSION: '0.2.0',
  HX: 34, HZ: 22,            // arena half size (68 x 44 m hall)
  gravity: 34, fallMax: 38, glideG: 0.22,
  run: 11.2, accel: 95, airAccel: 30, jumpV: 12.4, airJumps: 1,
  dashSpd: 34, dashT: 0.2, dashMax: 2, dashRecharge: 2.2,
  flowMax: 100, flowRegen: 9,
  R: 0.45, H: 1.8, maxHp: 150, roundTime: 90,
};
const DIFFS = [
  { name: 'EASY', react: 0.6, aggr: 0.4, abil: 0.35, dodge: 0.1, aim: 0.6 },
  { name: 'NORMAL', react: 0.4, aggr: 0.65, abil: 0.6, dodge: 0.3, aim: 0.8 },
  { name: 'HARD', react: 0.25, aggr: 0.85, abil: 0.9, dodge: 0.6, aim: 0.95 },
];
const G = { mode: 'menu', t: 0, paused: false, hitstop: 0, shake: 0, fovK: 0, diff: 1, element: 'earth' };

/* ---------- tiny synth audio ---------- */
const Snd = {
  ctx: null,
  init() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(f0, f1, d, type, v) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    g.gain.setValueAtTime(v || 0.1, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.02);
  },
  noise(d, v, freq) {
    const c = this.ctx; if (!c) return; const n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq || 800; g.gain.value = v || 0.15;
    s.connect(f); f.connect(g); g.connect(c.destination); s.start();
  },
  play(k) {
    if (!this.ctx) return;
    if (k === 'swing') this.noise(0.12, 0.1, 1800);
    else if (k === 'hit') { this.tone(160, 50, 0.14, 'square', 0.14); this.noise(0.1, 0.18, 600); }
    else if (k === 'big') { this.tone(110, 30, 0.3, 'sawtooth', 0.2); this.noise(0.25, 0.25, 300); }
    else if (k === 'whoosh') this.noise(0.3, 0.12, 900);
    else if (k === 'fire') { this.noise(0.4, 0.14, 1400); this.tone(300, 120, 0.3, 'sawtooth', 0.05); }
    else if (k === 'rock') { this.noise(0.35, 0.22, 220); this.tone(90, 40, 0.3, 'square', 0.12); }
    else if (k === 'dash') this.noise(0.18, 0.12, 2400);
    else if (k === 'water') { this.noise(0.35, 0.12, 1200); this.tone(420, 240, 0.25, 'sine', 0.06); }
    else if (k === 'wind') { this.noise(0.45, 0.1, 2800); this.tone(600, 900, 0.3, 'triangle', 0.03); }
    else if (k === 'jump') this.tone(260, 520, 0.12, 'triangle', 0.06);
    else if (k === 'ui') this.tone(520, 780, 0.08, 'triangle', 0.08);
    else if (k === 'ko') { this.tone(200, 40, 0.8, 'sawtooth', 0.2); this.noise(0.6, 0.2, 400); }
    else if (k === 'win') { this.tone(520, 520, 0.15, 'triangle', 0.1); setTimeout(() => this.tone(780, 780, 0.3, 'triangle', 0.1), 150); }
  },
};
