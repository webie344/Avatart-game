/* ============ avatar v3: athletic outlined fighter on a loose, spring-driven rig ============
   17 joints, each with 3 Euler targets + a hip-height offset. The pose function writes TARGETS every frame and every number
   chases its target on an under-damped spring, so the body overshoots and follows through instead of snapping (that is the "free" feel).
   Model faces +Z. Negative X swings a hanging limb FORWARD; positive X leans an upright part forward.
   The whole body hangs under a "tumble" pivot at the centre of mass so somersaults rotate about the belly, not the feet. */
const JN = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR'];
const IX = {}; JN.forEach((n, i) => { IX[n] = i * 3; });
const K_HY = JN.length * 3, NP = K_HY + 1;
const LOOKS = {
  earth: { skin: '#8a5a3b', pants: '#4a4f2c', shirt: '#8a7a45', trim: '#d6c07a', boot: '#2b2118', glow: '#c8b48a' },
  fire: { skin: '#7a4a2e', pants: '#2c1a1a', shirt: '#a02a22', trim: '#f08a1f', boot: '#1d1412', glow: '#ff9a2a' },
  water: { skin: '#8a5a3b', pants: '#1d3550', shirt: '#2f7fb0', trim: '#bfe8ff', boot: '#16222e', glow: '#6cc4ff' },
  wind: { skin: '#946245', pants: '#6b6552', shirt: '#e8e2d0', trim: '#e0b030', boot: '#3a3226', glow: '#ffffff' },
};
const _tv = new THREE.Vector3();
const _tg = {};
function tubeGeo(rt, rb, len) { const k = rt + '|' + rb + '|' + len; return _tg[k] || (_tg[k] = new THREE.CylinderGeometry(rt, rb, len, 18, 1)); }
/* tapered limb segment centred on y, with a thin ink outline */
function tube(parent, rt, rb, len, mat, x, y, z, zs, w) {
  const g = new THREE.Group(), m = new THREE.Mesh(tubeGeo(rt, rb, len), mat); m.castShadow = true; g.add(m);
  if (w > 0) g.add(new THREE.Mesh(tubeGeo(rt + w, rb + w, len + w * 1.6), OUT));
  g.position.set(x, y, z); g.scale.z = zs || 1; parent.add(g); return g;
}

class Avatar {
  constructor(look) {
    this.look = look; this.root = new THREE.Group(); this.tumble = new THREE.Group(); this.tumble.position.y = 0.95; this.body = new THREE.Group(); this.body.position.y = -0.95;
    this.root.add(this.tumble); this.tumble.add(this.body);
    const mk = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex(), emissive: new THREE.Color(0x000000) });
    const SK = mk(look.skin), PA = mk(look.pants), TR = mk(look.trim), SH = mk(look.shirt || look.pants), BO = mk(look.boot || '#222'); this.mats = [SK, PA, TR, SH, BO];
    const DK = new THREE.MeshBasicMaterial({ color: 0x140e0a });
    const J = this.J = {}, mkj = (n, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); J[n] = g; return g; };
    const part = (j, geo, mat, x, y, z, sx, sy, sz, w) => { const g = solid(geo, mat, sx, sy, sz, w == null ? 0.011 : w); g.position.set(x, y, z); j.add(g); return g; };
    mkj('hips', this.body, 0, 0.94, 0); mkj('spine', J.hips, 0, 0.07, 0); mkj('chest', J.spine, 0, 0.16, 0); mkj('neck', J.chest, 0, 0.38, 0); mkj('head', J.neck, 0, 0.09, 0);
    for (const s of [-1, 1]) {
      const S = s < 0 ? 'L' : 'R';
      mkj('ua' + S, J.chest, s * 0.235, 0.3, 0); mkj('fa' + S, J['ua' + S], 0, -0.29, 0); mkj('h' + S, J['fa' + S], 0, -0.27, 0);
      mkj('th' + S, J.hips, s * 0.095, -0.04, 0); mkj('sh' + S, J['th' + S], 0, -0.45, 0); mkj('ft' + S, J['sh' + S], 0, -0.43, 0);
    }
    for (const n of ['hips', 'spine', 'chest', 'neck', 'head']) J[n].rotation.order = 'YXZ';
    // pelvis, waist, chest: V-shaped athletic torso, sleeveless top over it
    part(J.hips, GSH, PA, 0, -0.02, 0, 0.155, 0.12, 0.115); tube(J.hips, 0.162, 0.162, 0.045, TR, 0, 0.09, 0, 0.74, 0.008);
    tube(J.spine, 0.14, 0.125, 0.24, SK, 0, 0.08, 0, 0.7, 0.01); tube(J.spine, 0.152, 0.136, 0.25, SH, 0, 0.1, 0, 0.74, 0.008);
    tube(J.chest, 0.205, 0.15, 0.3, SK, 0, 0.14, 0, 0.62, 0.01); tube(J.chest, 0.218, 0.16, 0.31, SH, 0, 0.14, 0, 0.66, 0.008);
    for (const s of [-1, 1]) { part(J.chest, GSH, SK, s * 0.085, 0.22, 0.095, 0.085, 0.065, 0.05, 0.006); part(J.chest, GSH, SK, s * 0.22, 0.3, 0, 0.075, 0.08, 0.08, 0.008); part(J.chest, GSH, SK, s * 0.13, 0.32, -0.02, 0.1, 0.045, 0.075, 0.006); }
    tube(J.neck, 0.052, 0.058, 0.12, SK, 0, 0.04, 0, 1, 0.008);
    // head with a face: skull, jaw, brow, nose, eyes, ears
    part(J.head, GSH, SK, 0, 0.1, 0, 0.098, 0.12, 0.108); part(J.head, GSH, SK, 0, 0.045, 0.03, 0.074, 0.07, 0.078, 0.006);
    part(J.head, GSH, SK, 0, 0.082, 0.104, 0.018, 0.034, 0.026, 0); part(J.head, GSH, DK, 0, 0.128, 0.097, 0.052, 0.011, 0.018, 0);
    for (const s of [-1, 1]) { part(J.head, GSH, DK, s * 0.04, 0.107, 0.1, 0.013, 0.011, 0.01, 0); part(J.head, GSH, SK, s * 0.097, 0.09, 0, 0.016, 0.032, 0.022, 0.004); }
    // arms: shoulder cap, tapered upper arm, elbow, forearm, wrist wrap, fist with thumb
    for (const s of [-1, 1]) {
      const S = s < 0 ? 'L' : 'R';
      tube(J['ua' + S], 0.062, 0.049, 0.29, SK, 0, -0.145, 0, 1, 0.009); part(J['fa' + S], GSH, SK, 0, 0, 0, 0.05, 0.05, 0.05, 0.006);
      tube(J['fa' + S], 0.047, 0.037, 0.27, SK, 0, -0.135, 0, 1, 0.009); tube(J['fa' + S], 0.042, 0.042, 0.06, TR, 0, -0.225, 0, 1, 0.006);
      part(J['h' + S], GSH, SK, 0, -0.05, 0.008, 0.052, 0.058, 0.06, 0.008); part(J['h' + S], GSH, SK, s * -0.03, -0.04, 0.045, 0.02, 0.022, 0.03, 0.004);
      tube(J['th' + S], 0.1, 0.073, 0.46, PA, 0, -0.225, 0, 1, 0.009); part(J['sh' + S], GSH, PA, 0, 0, 0, 0.076, 0.076, 0.076, 0.006);
      tube(J['sh' + S], 0.072, 0.056, 0.43, PA, 0, -0.215, 0, 1, 0.009); tube(J['sh' + S], 0.062, 0.062, 0.05, TR, 0, -0.36, 0, 1, 0.006);
      part(J['ft' + S], GSH, BO, 0, -0.035, 0.06, 0.06, 0.05, 0.13, 0.008);
    }
    this.S = new Float32Array(NP); this.V = new Float32Array(NP); this.T = new Float32Array(NP);
    this.t = Math.random() * 9; this.ph = 0; this.flash = 0; this.stiff = 1; this.lie = 0; this.snap = true;
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.03; this.root.add(this.blob);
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
    const guard = () => { // bouncy fighting stance
      T[K_HY] = -0.08 + 0.016 * bob;
      set('hips', 0.04, 0.32, 0.03 * sway); set('spine', 0.12, -0.22, 0); set('chest', 0.06 + 0.015 * br, -0.14, 0); set('neck', -0.1, 0.1, 0); set('head', 0, 0, 0);
      set('uaL', -1.1 + 0.05 * br, 0, -0.14); set('faL', -1.9 + 0.08 * bob, 0, 0); set('uaR', -0.9 + 0.05 * br, 0, 0.2); set('faR', -2.1 + 0.08 * bob, 0, 0);
      set('thL', -0.45 + 0.05 * bob, 0, -0.1); set('shL', 0.62, 0, 0); set('ftL', -0.12, 0, 0); set('thR', 0.35 - 0.05 * bob, 0, 0.1); set('shR', 0.5, 0, 0); set('ftR', -0.7, 0, 0);
    };
    const an = st.anim, u = st.u || 0;
    if (an === 'run') {
      const A = clamp(st.spd, 0, 1.2), p = this.ph, s = Math.sin(p), c = Math.cos(p), ln = 0.42 * A;
      T[K_HY] = -0.05 - 0.1 * A * Math.abs(c);
      set('hips', 0.03 * A, 0.26 * s * A, 0.09 * s * A); set('spine', ln * 0.6, -0.16 * s * A, -0.05 * s * A); set('chest', ln * 0.4, -0.34 * s * A, 0.04 * s * A); set('neck', -ln * 0.55, 0.22 * s * A, 0); set('head', 0, 0.06 * s * A, 0);
      set('thL', -s * 1.2 * A, 0, -0.05); set('thR', s * 1.2 * A, 0, 0.05);
      set('shL', Math.max(0, 0.12 + A * (0.5 + 0.7 * Math.sin(p + 1.3))), 0, 0); set('shR', Math.max(0, 0.12 + A * (0.5 + 0.7 * Math.sin(p + 1.3 + Math.PI))), 0, 0);
      set('ftL', -(T[IX.thL] + T[IX.shL]) * 0.6, 0, 0); set('ftR', -(T[IX.thR] + T[IX.shR]) * 0.6, 0, 0);
      set('uaL', s * 1.15 * A - 0.1, 0, -0.2); set('uaR', -s * 1.15 * A - 0.1, 0, 0.2); set('faL', -1.1 - 0.5 * s * A, 0, 0); set('faR', -1.1 + 0.5 * s * A, 0, 0);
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
    } else if (an === 'cling') { // hanging and swinging gently on the wall
      const cl = Math.sin(t * 6) * 0.25 * (st.climb || 0), sw = Math.sin(t * 2.2); T[K_HY] = -0.1; set('spine', -0.1, 0, 0.05 * sw); set('neck', 0.3, 0, 0);
      set('uaL', -2.8 + cl, 0, -0.35); set('uaR', -2.8 - cl, 0, 0.35); set('faL', -0.3, 0, 0); set('faR', -0.3, 0, 0);
      set('thL', -0.9 - cl + 0.22 * sw, 0, -0.2); set('shL', 1.5, 0, 0); set('thR', -0.6 + cl - 0.22 * sw, 0, 0.2); set('shR', 1.2, 0, 0); set('ftL', -0.4, 0, 0); set('ftR', -0.4, 0, 0);
    } else if (an === 'mantle') {
      T[K_HY] = -0.25; set('spine', 0.7, 0, 0); set('neck', -0.4, 0, 0); set('uaL', -0.5, 0, -0.2); set('uaR', -0.5, 0, 0.2); set('faL', -1.0, 0, 0); set('faR', -1.0, 0, 0);
      set('thL', -1.3, 0, -0.1); set('shL', 1.6, 0, 0); set('thR', -0.4, 0, 0.1); set('shR', 0.9, 0, 0);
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
    if (an === 'run' || an === 'guard' || an === 'air' || an === 'glide' || an === 'surf') { const ln = clamp(st.lean || 0, -0.5, 0.6), bk = clamp(st.bank || 0, -0.5, 0.5); add('spine', ln * 0.55, 0, -bk * 0.5); add('chest', ln * 0.3, 0, -bk * 0.3); add('hips', 0, 0, bk * 0.25); add('neck', -ln * 0.3, 0, bk * 0.2); }
  }

  update(dt, st) {
    dt = Math.min(dt, 0.033); this.t += dt; if (st.anim === 'run') this.ph += dt * (4 + st.spd * 8.5);
    this.setPose(st);
    const fast = ['punch', 'kick', 'throw', 'slam', 'dash', 'jet', 'surf', 'spin', 'push', 'airkick', 'charge'].indexOf(st.anim) >= 0;
    const w = (st.anim === 'limp' ? 9 : fast ? 42 : 26) * this.stiff, z = st.anim === 'limp' ? 0.4 : fast ? 0.64 : 0.58;
    const S = this.S, V = this.V, T = this.T;
    if (this.snap) { for (let i = 0; i < NP; i++) { S[i] = T[i]; V[i] = 0; } this.snap = false; }
    for (let i = 0; i < NP; i++) { const a = w * w * (T[i] - S[i]) - 2 * z * w * V[i]; V[i] += a * dt; S[i] += V[i] * dt; }
    for (const n of JN) { const i = IX[n]; this.J[n].rotation.set(S[i], S[i + 1], S[i + 2]); }
    this.J.hips.position.y = 0.94 + S[K_HY];
    if (this.flash > 0) this.flash -= dt;
    const f = Math.max(0, this.flash) * 4; for (const m of this.mats) m.emissive.setRGB(f * 0.9, f * 0.7, f * 0.6);
    this.tumble.rotation.set((st.tumX || 0) + (st.flipX || 0), 0, st.flipZ || 0); this.tumble.position.y = 0.95 - 0.73 * (st.lie || 0);
    this.blob.visible = (st.lie || 0) < 0.5 && !st.flipX && !st.flipZ; this.root.updateMatrixWorld(true);
  }
}
