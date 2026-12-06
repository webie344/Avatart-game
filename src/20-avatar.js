/* ============ avatar: original outlined low-poly fighter on a procedural, spring-smoothed rig ============
   17 joints, each with 3 Euler targets + a hip-height offset. Every frame the pose function writes TARGETS and each
   number chases its target on a damped spring (that is where the smooth, snappy feel comes from).
   Model faces +Z. Negative X rotation swings a hanging limb FORWARD; positive X leans an upright part forward. */
const JN = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR'];
const IX = {}; JN.forEach((n, i) => { IX[n] = i * 3; });
const K_HY = JN.length * 3, NP = K_HY + 1;
const LOOKS = {
  earth: { skin: '#8a5a3b', pants: '#58602f', trim: '#d6c07a', glow: '#c8b48a' },
  fire: { skin: '#7a4a2e', pants: '#6a1d1d', trim: '#f08a1f', glow: '#ff9a2a' },
  water: { skin: '#8a5a3b', pants: '#1f5f8a', trim: '#bfe8ff', glow: '#6cc4ff' },
  wind: { skin: '#946245', pants: '#e4dcc6', trim: '#e0b030', glow: '#ffffff' },
};
const _tv = new THREE.Vector3();

class Avatar {
  constructor(look) {
    this.look = look; this.root = new THREE.Group(); this.tumble = new THREE.Group(); this.tumble.position.y = 0.95; this.body = new THREE.Group(); this.body.position.y = -0.95;
    this.root.add(this.tumble); this.tumble.add(this.body);
    const mk = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex(), emissive: new THREE.Color(0x000000) });
    this.mats = [mk(look.skin), mk(look.pants), mk(look.trim)]; const [SK, PA, TR] = this.mats;
    const J = this.J = {}, mkj = (n, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); J[n] = g; return g; };
    const part = (j, geo, mat, x, y, z, sx, sy, sz, w) => { const g = solid(geo, mat, sx, sy, sz, w == null ? 0.012 : w); g.position.set(x, y, z); j.add(g); return g; };
    mkj('hips', this.body, 0, 0.98, 0); mkj('spine', J.hips, 0, 0.07, 0); mkj('chest', J.spine, 0, 0.18, 0); mkj('neck', J.chest, 0, 0.4, 0); mkj('head', J.neck, 0, 0.1, 0);
    for (const s of [-1, 1]) {
      const S = s < 0 ? 'L' : 'R';
      mkj('ua' + S, J.chest, s * 0.215, 0.31, 0); mkj('fa' + S, J['ua' + S], 0, -0.3, 0); mkj('h' + S, J['fa' + S], 0, -0.28, 0);
      mkj('th' + S, J.hips, s * 0.088, -0.04, 0); mkj('sh' + S, J['th' + S], 0, -0.46, 0); mkj('ft' + S, J['sh' + S], 0, -0.44, 0);
    }
    for (const n of ['hips', 'spine', 'chest', 'neck', 'head']) J[n].rotation.order = 'YXZ';
    // slim, smooth body (high-res spheres, thin outline)
    part(J.hips, GSH, PA, 0, -0.02, 0, 0.155, 0.12, 0.115); part(J.hips, GC, TR, 0, 0.085, 0, 0.15, 0.03, 0.112, 0.008);
    part(J.spine, GSH, SK, 0, 0.04, 0, 0.125, 0.14, 0.092); part(J.chest, GSH, SK, 0, 0.15, 0, 0.185, 0.2, 0.113);
    for (const s of [-1, 1]) { part(J.chest, GSH, SK, s * 0.075, 0.2, 0.075, 0.08, 0.06, 0.045, 0.006); part(J.chest, GSH, SK, s * 0.2, 0.3, 0, 0.068, 0.07, 0.07, 0.008); part(J.chest, GSH, SK, s * 0.11, 0.3, -0.01, 0.1, 0.04, 0.07, 0.006); }
    part(J.neck, GC, SK, 0, 0.05, 0, 0.042, 0.1, 0.042, 0.008);
    part(J.head, GSH, SK, 0, 0.09, 0, 0.092, 0.115, 0.1); part(J.head, GSH, SK, 0, 0.04, 0.025, 0.07, 0.07, 0.075, 0.006);
    for (const s of [-1, 1]) part(J.head, GSH, SK, s * 0.092, 0.085, 0, 0.016, 0.03, 0.02, 0.005);
    for (const s of [-1, 1]) {
      const S = s < 0 ? 'L' : 'R';
      part(J['ua' + S], GSH, SK, 0, -0.15, 0, 0.058, 0.175, 0.058); part(J['fa' + S], GSH, SK, 0, -0.14, 0, 0.047, 0.16, 0.047); part(J['fa' + S], GC, TR, 0, -0.21, 0, 0.052, 0.035, 0.052, 0.006);
      part(J['h' + S], GSH, SK, 0, -0.055, 0.008, 0.056, 0.062, 0.062);
      part(J['th' + S], GSH, PA, 0, -0.22, 0, 0.1, 0.26, 0.1); part(J['sh' + S], GSH, PA, 0, -0.19, 0, 0.078, 0.245, 0.078); part(J['sh' + S], GC, TR, 0, -0.39, 0, 0.075, 0.03, 0.075, 0.006);
      part(J['ft' + S], GSH, SK, 0, -0.04, 0.065, 0.058, 0.042, 0.125);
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
    const br = Math.sin(t * 2.4), bob = Math.sin(t * 5);
    const guard = () => {
      T[K_HY] = -0.07 + 0.012 * bob;
      set('hips', 0.04, 0.32, 0); set('spine', 0.12, -0.22, 0); set('chest', 0.06 + 0.015 * br, -0.14, 0); set('neck', -0.1, 0.1, 0); set('head', 0, 0, 0);
      set('uaL', -1.1 + 0.03 * br, 0, -0.12); set('faL', -1.9 + 0.05 * bob, 0, 0); set('uaR', -0.9 + 0.03 * br, 0, 0.18); set('faR', -2.1 + 0.05 * bob, 0, 0);
      set('thL', -0.45, 0, -0.08); set('shL', 0.6, 0, 0); set('ftL', -0.12, 0, 0); set('thR', 0.35, 0, 0.08); set('shR', 0.5, 0, 0); set('ftR', -0.7, 0, 0);
    };
    const an = st.anim, u = st.u || 0;
    if (an === 'run') {
      const A = clamp(st.spd, 0, 1.15), p = this.ph, s = Math.sin(p), c = Math.cos(p), ln = 0.4 * A;
      T[K_HY] = -0.06 - 0.08 * A * Math.abs(c);
      set('hips', 0.03 * A, 0.22 * s * A, 0); set('spine', ln * 0.6, -0.15 * s * A, 0); set('chest', ln * 0.4, -0.28 * s * A, 0); set('neck', -ln * 0.5, 0.1 * s * A, 0);
      set('thL', -s * 1.15 * A, 0, -0.04); set('thR', s * 1.15 * A, 0, 0.04);
      set('shL', Math.max(0, 0.15 + A * (0.5 + 0.6 * Math.sin(p + 1.3))), 0, 0); set('shR', Math.max(0, 0.15 + A * (0.5 + 0.6 * Math.sin(p + 1.3 + Math.PI))), 0, 0);
      set('ftL', -(T[IX.thL] + T[IX.shL]) * 0.6, 0, 0); set('ftR', -(T[IX.thR] + T[IX.shR]) * 0.6, 0, 0);
      set('uaL', s * 0.95 * A - 0.25, 0, -0.14); set('uaR', -s * 0.95 * A - 0.25, 0, 0.14); set('faL', -1.5 - 0.35 * s * A, 0, 0); set('faR', -1.5 + 0.35 * s * A, 0, 0);
    } else if (an === 'air') {
      const up = st.vy > 0.5; T[K_HY] = up ? 0.03 : -0.02;
      set('spine', 0.1, 0, 0); set('chest', 0.05, 0, 0);
      set('thL', up ? -1.1 : -0.5, 0, -0.15); set('shL', up ? 1.3 : 0.5, 0, 0); set('ftL', -0.3, 0, 0); set('thR', up ? 0.15 : 0.3, 0, 0.15); set('shR', up ? 0.7 : 0.4, 0, 0); set('ftR', -0.3, 0, 0);
      set('uaL', up ? -2.1 : -0.5, 0, -0.9); set('uaR', up ? -2.1 : -0.5, 0, 0.9); set('faL', -0.5, 0, 0); set('faR', -0.5, 0, 0);
    } else if (an === 'dash') {
      T[K_HY] = -0.3; set('hips', 0.25, 0, 0); set('spine', 0.55, 0, 0); set('chest', 0.3, 0, 0); set('neck', -0.7, 0, 0);
      set('uaL', 1.0, 0, -0.1); set('uaR', 1.0, 0, 0.1); set('faL', -0.4, 0, 0); set('faR', -0.4, 0, 0);
      set('thL', 0.9, 0, -0.05); set('shL', 0.3, 0, 0); set('ftL', -0.9, 0, 0); set('thR', -0.6, 0, 0.05); set('shR', 0.2, 0, 0); set('ftR', 0.3, 0, 0);
    } else if (an === 'punch') {
      guard(); const w = seg(u, 0, 0.3) * (1 - seg(u, 0.3, 0.5)), k = seg(u, 0.3, 0.5) * (1 - seg(u, 0.62, 1));
      if (st.i === 0) { add('uaL', -0.4 * k + 0.3 * w, 0, 0); set('faL', lerp(-1.9, -0.12, k), 0, 0); add('chest', 0, -0.35 * k, 0); add('hips', 0.1 * k, -0.15 * k, 0); add('spine', 0.1 * k, 0, 0); }
      else if (st.i === 1) { add('uaR', -0.7 * k + 0.35 * w, 0, 0); set('faR', lerp(-2.1, -0.1, k), 0, 0); add('chest', 0.1 * k, 0.6 * k, 0); add('hips', 0, 0.5 * k, 0); add('spine', 0.14 * k, 0.2 * k, 0); set('thR', 0.35 - 0.3 * k, 0, 0.08); }
      else { set('thR', lerp(0.35, -1.75, k) + 0.5 * w, 0, 0.08); set('shR', lerp(0.5, 0.05, k) + 0.5 * w, 0, 0); set('ftR', lerp(-0.7, 0.4, k), 0, 0); add('spine', -0.4 * k, 0, 0); add('chest', -0.15 * k, 0.3 * k, 0); T[K_HY] += 0.08 * k; set('uaR', -0.5 - 0.5 * k, 0, 0.6); }
    } else if (an === 'kick') {
      guard(); const w = seg(u, 0, 0.35) * (1 - seg(u, 0.35, 0.55)), k = seg(u, 0.35, 0.55) * (1 - seg(u, 0.7, 1));
      set('thR', lerp(0.35, -1.6, k) + 0.6 * w, 0, 0.08); set('shR', lerp(0.5, 0.1, k) + 0.9 * w, 0, 0); add('spine', -0.35 * k, 0, 0); add('uaL', 0.6 * k, 0, -0.5 * k);
    } else if (an === 'throw') {
      guard(); const w = seg(u, 0, 0.4) * (1 - seg(u, 0.4, 0.6)), k = seg(u, 0.4, 0.6) * (1 - seg(u, 0.8, 1));
      for (const S of ['L', 'R']) { set('ua' + S, lerp(-1.1, -1.55, k) + 0.9 * w, 0, S === 'L' ? -0.15 : 0.15); set('fa' + S, lerp(-1.9, -0.1, k) + 0.4 * w, 0, 0); }
      add('spine', 0.15 * k - 0.15 * w, 0, 0); add('chest', 0, 0.2 * k - 0.3 * w, 0);
    } else if (an === 'slam') {
      T[K_HY] = -0.1; const up = seg(u, 0, 0.4), dn = seg(u, 0.4, 0.55), rec = seg(u, 0.7, 1);
      set('hips', 0.1, 0, 0); set('spine', lerp(-0.2, 0.55, dn) * (1 - rec), 0, 0); set('chest', lerp(-0.1, 0.3, dn) * (1 - rec), 0, 0); set('neck', -0.2, 0, 0);
      const arm = lerp(lerp(-1.1, -3.0, up), -0.35, dn); for (const S of ['L', 'R']) { set('ua' + S, arm, 0, S === 'L' ? -0.2 : 0.2); set('fa' + S, lerp(-1.9, -0.3, up), 0, 0); }
      T[K_HY] -= 0.2 * dn * (1 - rec); set('thL', -0.6 * dn - 0.2, 0, -0.2); set('shL', 0.9 * dn + 0.3, 0, 0); set('thR', -0.3 * dn + 0.2, 0, 0.2); set('shR', 0.7 * dn + 0.3, 0, 0); set('ftL', -0.2, 0, 0); set('ftR', -0.3, 0, 0);
    } else if (an === 'stream') {
      guard(); const k = seg(u, 0, 0.12), sh = Math.sin(t * 40) * 0.03;
      for (const S of ['L', 'R']) { set('ua' + S, lerp(-1.1, -1.45, k) + sh, 0, S === 'L' ? -0.12 : 0.12); set('fa' + S, lerp(-1.9, -0.15, k), 0, 0); }
      add('spine', 0.12 * k, 0, 0); T[K_HY] -= 0.05 * k;
    } else if (an === 'raise') {
      const dn = seg(u, 0, 0.3), up = seg(u, 0.3, 0.55); T[K_HY] = -0.3 * dn * (1 - up) + 0.04 * up; set('spine', 0.3 * dn * (1 - up), 0, 0);
      for (const S of ['L', 'R']) { set('ua' + S, lerp(0.4, -2.7, up), 0, S === 'L' ? -0.3 : 0.3); set('fa' + S, -0.3 * up, 0, 0); }
      set('thL', -0.6 * dn * (1 - up), 0, -0.2); set('shL', 1.1 * dn * (1 - up), 0, 0); set('thR', 0.3 * dn * (1 - up), 0, 0.2); set('shR', 1.0 * dn * (1 - up), 0, 0);
    } else if (an === 'jet') {
      T[K_HY] = -0.1; set('spine', 1.2, 0, 0); set('chest', 0.25, 0, 0); set('neck', -1.1, 0, 0); set('hips', 0.2, 0, 0);
      set('uaL', -2.9, 0, -0.1); set('uaR', -2.9, 0, 0.1); set('faL', -0.1, 0, 0); set('faR', -0.1, 0, 0);
      set('thL', 0.5, 0, -0.06); set('shL', 0.1, 0, 0); set('ftL', 0.3, 0, 0); set('thR', 0.6, 0, 0.06); set('shR', 0.15, 0, 0); set('ftR', 0.3, 0, 0);
    } else if (an === 'cling') {
      const cl = Math.sin(t * 6) * 0.25 * (st.climb || 0); T[K_HY] = -0.1; set('spine', -0.1, 0, 0); set('neck', 0.3, 0, 0);
      set('uaL', -2.8 + cl, 0, -0.35); set('uaR', -2.8 - cl, 0, 0.35); set('faL', -0.3, 0, 0); set('faR', -0.3, 0, 0);
      set('thL', -0.9 - cl, 0, -0.2); set('shL', 1.5, 0, 0); set('thR', -0.6 + cl, 0, 0.2); set('shR', 1.2, 0, 0); set('ftL', -0.4, 0, 0); set('ftR', -0.4, 0, 0);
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
    } else {
      guard();
    }
    if (st.fireFists) { /* flames drawn by FX */ }
  }

  update(dt, st) {
    dt = Math.min(dt, 0.033); this.t += dt; if (st.anim === 'run') this.ph += dt * (4 + st.spd * 8.5);
    this.setPose(st);
    const fast = st.anim === 'punch' || st.anim === 'kick' || st.anim === 'throw' || st.anim === 'slam' || st.anim === 'dash' || st.anim === 'jet' || st.anim === 'surf' || st.anim === 'spin';
    const w = (st.anim === 'limp' ? 9 : fast ? 52 : 34) * this.stiff, z = st.anim === 'limp' ? 0.45 : fast ? 0.62 : 0.78;
    const S = this.S, V = this.V, T = this.T;
    if (this.snap) { for (let i = 0; i < NP; i++) { S[i] = T[i]; V[i] = 0; } this.snap = false; }
    for (let i = 0; i < NP; i++) { const a = w * w * (T[i] - S[i]) - 2 * z * w * V[i]; V[i] += a * dt; S[i] += V[i] * dt; }
    for (const n of JN) { const i = IX[n]; this.J[n].rotation.set(S[i], S[i + 1], S[i + 2]); }
    this.J.hips.position.y = 0.98 + S[K_HY];
    if (this.flash > 0) this.flash -= dt;
    const f = Math.max(0, this.flash) * 4; for (const m of this.mats) m.emissive.setRGB(f * 0.9, f * 0.7, f * 0.6);
    this.tumble.rotation.x = st.tumX || 0; this.tumble.position.y = 0.95 - 0.73 * (st.lie || 0);
    this.blob.visible = (st.lie || 0) < 0.5; this.root.updateMatrixWorld(true);
  }
}
