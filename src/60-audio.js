/* ============ audio: small WebAudio synth, no files ============ */
const Snd = {
  ctx: null, master: null, on: true, nb: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
      const n = this.ctx.sampleRate, b = this.ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nb = b;
    } catch (e) { this.ctx = null; }
  },
  tone(f, dur, type = 'sine', vol = 0.3, to = null, delay = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol = 0.3, f0 = 2000, f1 = null, type = 'bandpass', delay = 0, q = 1) {
    const c = this.ctx; if (!c || !this.nb) return; const t = c.currentTime + delay, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); if (f1) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  play(n) {
    if (!this.ctx || !SAVE.set.sound) return; if (this.ctx.state === 'suspended') this.ctx.resume();
    switch (n) {
      case 'jump': this.tone(280, 0.16, 'triangle', 0.18, 560); break;
      case 'roll': this.noise(0.28, 0.2, 700, 2400); break;
      case 'land': this.noise(0.12, 0.2, 400, 120, 'lowpass'); break;
      case 'swing': this.noise(0.14, 0.2, 1800, 3600, 'bandpass', 0, 2); break;
      case 'whoosh': this.noise(0.3, 0.26, 600, 3000, 'bandpass', 0, 1.5); break;
      case 'hit': this.noise(0.1, 0.35, 900, 200, 'lowpass'); this.tone(160, 0.1, 'square', 0.18, 70); break;
      case 'hitbig': this.noise(0.22, 0.5, 700, 90, 'lowpass'); this.tone(110, 0.25, 'sawtooth', 0.3, 40); break;
      case 'ko': this.noise(0.6, 0.5, 500, 60, 'lowpass'); this.tone(220, 0.7, 'sawtooth', 0.28, 45); break;
      case 'slam': this.noise(0.45, 0.6, 400, 50, 'lowpass'); this.tone(90, 0.4, 'sine', 0.5, 35); break;
      case 'zap': this.tone(900, 0.18, 'sawtooth', 0.2, 200); this.noise(0.15, 0.2, 5000, 1500, 'highpass'); break;
      case 'thunder': this.noise(0.9, 0.55, 600, 70, 'lowpass'); this.tone(70, 0.8, 'sine', 0.4, 30); this.noise(0.1, 0.4, 6000, 3000, 'highpass'); break;
      case 'charge': this.tone(200, 0.6, 'sawtooth', 0.15, 1200); this.noise(0.6, 0.15, 800, 5000, 'bandpass', 0, 3); break;
      case 'gale': this.noise(0.4, 0.3, 1200, 4200, 'bandpass', 0, 3); break;
      case 'whirl': this.noise(1.2, 0.3, 500, 2500, 'bandpass', 0, 2); this.tone(220, 1.2, 'sine', 0.1, 440); break;
      case 'water': this.noise(0.35, 0.25, 900, 400, 'bandpass', 0, 1); this.tone(520, 0.2, 'sine', 0.12, 260); break;
      case 'heal': this.tone(523, 0.3, 'sine', 0.18); this.tone(659, 0.3, 'sine', 0.18, null, 0.1); this.tone(784, 0.5, 'sine', 0.18, null, 0.2); break;
      case 'metal': this.tone(1400, 0.2, 'square', 0.1, 900); this.noise(0.12, 0.25, 4000, 2500, 'highpass'); break;
      case 'armor': this.tone(180, 0.4, 'sawtooth', 0.2, 360); this.tone(1200, 0.25, 'square', 0.08, 1800, 0.1); break;
      case 'fight': this.tone(330, 0.12, 'square', 0.2); this.tone(660, 0.3, 'square', 0.22, null, 0.1); break;
      case 'ding': this.tone(880, 0.35, 'sine', 0.2); this.tone(1320, 0.4, 'sine', 0.1, null, 0.05); break;
      case 'ui': this.tone(660, 0.07, 'triangle', 0.15); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.22, null, i * 0.13)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => this.tone(f, 0.5, 'sawtooth', 0.16, null, i * 0.2)); break;
      default: break;
    }
  },
};
