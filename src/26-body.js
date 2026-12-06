/* =====================================================================================
   ORISHA BODIES: anatomy (muscle groups, hands with fingers, face) + a costume per fighter.
   Joint-local space, character faces -Z (the Model turns it to +Z), hips stand at y = 0.98.
   ===================================================================================== */
const LOOKS = {
  sango: { b: 1.16, fem: false, cloth: '#c8321a', cloth2: '#7d1c10', trim: '#f2a31f', trimL: '#ffe27a', glow: '#ff8a1f', hair: '#120d0b', eye: '#2a170c', beard: 'goatee' },
  oya: { b: 1.08, fem: false, cloth: '#5b2c9e', cloth2: '#3f1d73', trim: '#e0b050', trimL: '#f4d98a', glow: '#b48cff', white: '#efe6ff', hair: '#100b10', eye: '#2a170c' },
  yemoja: { b: 1.13, fem: false, cloth: '#1f78c8', cloth2: '#164f8a', trim: '#c9d6e0', trimL: '#ffffff', glow: '#38b6ff', white: '#e6f6ff', hair: '#0e0a0c', eye: '#2a170c', shell: '#f4efe4', beard: 'goatee' },
  ogun: { b: 1.27, fem: false, cloth: '#6f5230', cloth2: '#463220', trim: '#9a8a74', trimL: '#c9b99a', glow: '#d9a24c', stone: '#7d746a', stoneD: '#4d4741', stoneL: '#a69c8e', hair: '#0c0908', eye: '#22140a', beard: 'full' },
};

/* ---------- face ---------- */
function anatHead(T, L, def) {
  const c = T.c, sk = new THREE.Color(def.skin), skD = shade(sk, 0.8), skL = shade(sk, 1.1), skDD = shade(sk, 0.62), hc = L.hair, fem = L.fem;
  c.E(sk, 0, 0.012, 0.004, 0.1, 0.118, 0.108); c.E(sk, 0, -0.058, -0.02, fem ? 0.08 : 0.088, 0.08, 0.088); c.E(sk, 0, -0.1, -0.05, fem ? 0.036 : 0.047, 0.032, 0.04);
  for (const s of [-1, 1]) {
    c.E(skL, s * 0.06, -0.015, -0.078, 0.032, 0.024, 0.024);                       // cheekbones
    c.E(sk, s * 0.07, -0.07, -0.05, 0.04, 0.045, 0.05);                              // jaw muscle
    c.E(skD, s * 0.104, -0.005, 0.0, 0.016, 0.038, 0.026); c.E(skDD, s * 0.108, -0.005, -0.002, 0.007, 0.022, 0.014);   // ears
    c.E('#f4f2ee', s * 0.04, 0.022, -0.097, 0.022, 0.0135, 0.01); c.E(L.eye, s * 0.04, 0.022, -0.105, 0.0112, 0.0118, 0.006); c.E('#050403', s * 0.04, 0.022, -0.1085, 0.0055, 0.006, 0.003);
    c.E(skD, s * 0.04, 0.037, -0.097, 0.026, 0.007, 0.011); c.E(skD, s * 0.04, 0.009, -0.096, 0.022, 0.005, 0.01);         // lids
    c.B(hc, s * 0.042, 0.054, -0.1, fem ? 0.04 : 0.052, fem ? 0.007 : 0.011, 0.012, [0, 0, -s * (fem ? 0.2 : 0.1)]);        // brows
    c.E(skDD, s * 0.022, -0.049, -0.109, 0.008, 0.007, 0.01);                                                                // nostrils
  }
  c.E(skD, 0, -0.02, -0.098, 0.017, 0.034, 0.026); c.E(skL, 0, -0.046, -0.114, 0.02, 0.017, 0.019); c.E(skD, 0, 0.034, -0.087, 0.088, 0.028, 0.03);
  c.E(fem ? '#8f4a44' : '#7a423a', 0, -0.07, -0.098, 0.036, 0.0095, 0.012); c.E(fem ? '#a45a52' : '#8a4a40', 0, -0.082, -0.096, 0.03, 0.009, 0.012); c.B(skDD, 0, -0.0765, -0.103, 0.05, 0.0035, 0.006);
  if (L.beard === 'full') { const bd = shade(hc, 1.1); c.E(bd, 0, -0.08, -0.03, 0.094, 0.07, 0.092); c.B(bd, 0, -0.056, -0.104, 0.07, 0.016, 0.012); c.E(bd, 0, -0.118, -0.062, 0.05, 0.04, 0.04); }
  if (L.beard === 'goatee') { const bd = shade(hc, 1.1); c.E(bd, 0, -0.108, -0.054, 0.034, 0.036, 0.03); c.B(bd, 0, -0.058, -0.104, 0.05, 0.011, 0.01); c.E(shade(hc, 1.4), 0, -0.07, -0.06, 0.088, 0.06, 0.092); }
}
function hairCap(T, L, th = 1.75, lift = 0) { T.c.S(L.hair, 0, 0.014 + lift, 0.006, 0.106, 0.124, 0.114, th, [-0.26, 0, 0]); }

/* ---------- torso, pelvis, limbs ---------- */
function anatChest(T, L, def) {
  const c = T.c, b = L.b, sk = new THREE.Color(def.skin), skD = shade(sk, 0.8), skL = shade(sk, 1.12), fem = L.fem, w = fem ? 0.93 : 1;
  c.E(sk, 0, -0.05, 0, 0.165 * b * (fem ? 0.84 : 1), 0.17, 0.105 * b); c.E(sk, 0, 0.2, -0.005, 0.2 * b * w, 0.25, 0.13 * b);
  for (const s of [-1, 1]) {
    c.E(sk, s * 0.15 * b, 0.17, 0.035, 0.06 * b, 0.15, 0.07 * b, [0, 0, -s * 0.12]);
    c.E(sk, s * 0.225 * b, 0.335, 0, 0.092 * b, 0.092, 0.092 * b);
    c.E(sk, s * 0.11 * b, 0.4, 0.0, 0.1 * b, 0.05, 0.085 * b, [0, 0, -s * 0.35]);
    c.Y(skL, s * 0.07 * b, 0.388, -0.06, 0.011, 0.14, 0.011, [0, 0, PI / 2 - s * 0.22]);
    if (fem) c.E(skL, s * 0.07 * b, 0.255, -0.095, 0.07, 0.065, 0.06, [0.2, 0, 0]);
    else {
      c.E(skL, s * 0.078 * b, 0.275, -0.09 * b, 0.092 * b, 0.065, 0.055, [0.18, 0, 0]); c.E(skD, s * 0.078 * b, 0.218, -0.1 * b, 0.085 * b, 0.01, 0.04);
      for (let r = 0; r < 3; r++) c.E(skL, s * 0.034, 0.135 - r * 0.07, -0.098 * b, 0.032, 0.03, 0.024);
      c.E(sk, s * 0.2 * b, 0.0, -0.03, 0.04, 0.09, 0.07, [0, 0, s * 0.3]);
    }
  }
  if (!fem) { c.B(skD, 0, 0.06, -0.108 * b, 0.005, 0.2, 0.006); c.B(skD, 0, 0.27, -0.14 * b, 0.006, 0.1, 0.006); }
  c.Y(sk, 0, 0.445, 0, 0.052, 0.11, 0.052); c.E(sk, 0, 0.5, -0.012, 0.046, 0.04, 0.05); if (!fem) c.E(skD, 0, 0.46, -0.05, 0.016, 0.02, 0.012);
}
function anatHips(T, L, def) {
  const c = T.c, b = L.b, sk = new THREE.Color(def.skin), fem = L.fem;
  c.E(sk, 0, 0, 0, (fem ? 0.2 : 0.185) * b, 0.115, 0.125 * b);
  for (const s of [-1, 1]) { c.E(sk, s * 0.085 * b, -0.04, 0.085, 0.09 * b, 0.105, 0.085 * b); c.E(shade(sk, 0.9), s * 0.16 * b, 0.04, -0.02, 0.04, 0.07, 0.07); }
}
function anatArm(T, F, H, L, def, sg) {
  const b = L.b, sk = new THREE.Color(def.skin), skD = shade(sk, 0.82), skL = shade(sk, 1.1), fem = L.fem, m = fem ? 0.88 : 1, u = T.c, f = F.c, h = H.c;
  u.E(sk, 0, 0, 0, 0.088 * b * m, 0.088, 0.088 * b * m); u.C(sk, 0, -0.15, 0, 0.054 * b * m, 0.19); u.E(skL, 0, -0.11, -0.026, 0.056 * b * m, 0.1, 0.05 * b * m); u.E(sk, 0, -0.115, 0.026, 0.054 * b * m, 0.095, 0.05 * b * m); u.E(sk, 0, -0.3, 0, 0.05 * b * m, 0.05, 0.05 * b * m);
  f.E(sk, 0, 0, 0, 0.052 * b * m, 0.052, 0.052 * b * m); f.F(sk, 0, -0.14, 0, 0.052 * b * m, 0.036 * b, 0.26); f.E(skL, 0, -0.07, -0.012, 0.054 * b * m, 0.1, 0.048 * b * m); f.E(skD, 0, -0.07, 0.016, 0.046 * b * m, 0.09, 0.04 * b * m); f.E(sk, 0, -0.272, 0, 0.038 * b, 0.032, 0.036 * b);
  h.E(sk, 0, -0.055, -0.004, 0.044, 0.06, 0.024); h.E(skD, 0, -0.088, -0.02, 0.046, 0.024, 0.02);
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.0175, len = i === 0 || i === 3 ? 0.9 : 1; h.E(sk, x, -0.106, -0.014, 0.0092, 0.026 * len, 0.0105); h.E(skD, x, -0.123, -0.032, 0.0088, 0.0185 * len, 0.0098, [0.95, 0, 0]); h.E(sk, x, -0.112, -0.046, 0.0085, 0.012, 0.009); }
  h.E(sk, -sg * 0.034, -0.05, -0.02, 0.0145, 0.03, 0.0145, [0, 0, sg * 0.35]); h.E(skD, -sg * 0.036, -0.075, -0.034, 0.012, 0.016, 0.012, [0.7, 0, 0]);
}
function anatLeg(T, S, Ft, L, def, sg, shoe) {
  const b = L.b, sk = new THREE.Color(def.skin), skD = shade(sk, 0.82), skL = shade(sk, 1.1), fem = L.fem, th = T.c, sh = S.c, ft = Ft.c, m = fem ? 0.93 : 1;
  th.E(sk, 0, 0, 0, 0.098 * b * m, 0.098, 0.098 * b * m); th.C(sk, 0, -0.225, 0, 0.088 * b * m, 0.28); th.E(skL, 0, -0.2, -0.036, 0.082 * b * m, 0.15, 0.068 * b * m); th.E(skD, 0, -0.2, 0.034, 0.078 * b * m, 0.14, 0.058 * b * m); th.E(sk, 0, -0.44, -0.004, 0.074 * b * m, 0.074, 0.074 * b * m);
  sh.E(sk, 0, 0, 0, 0.07 * b * m, 0.07, 0.07 * b * m); sh.F(sk, 0, -0.22, 0, 0.066 * b * m, 0.044 * b, 0.4); sh.E(skL, 0, -0.12, 0.034, 0.064 * b * m, 0.13, 0.058 * b * m); sh.B(skL, 0, -0.22, -0.058 * b * m, 0.018, 0.28, 0.01); sh.E(sk, 0, -0.43, 0, 0.046 * b, 0.05, 0.046 * b);
  ft.E(sk, 0, -0.04, 0.032, 0.05 * b, 0.05, 0.056); ft.E(sk, 0, -0.056, -0.05, 0.054 * b, 0.036, 0.118);
  if (!shoe) { for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.0225 * b, r = 0.012 + (i === 2 ? 0 : 0) - Math.abs(i - 1) * 0.0004; ft.E(sk, x - sg * 0.004, -0.066, -0.158 + Math.abs(i - 1.2) * 0.008, 0.0125, 0.012, 0.016 + (i === 1 ? 0.004 : 0)); } ft.E(skD, 0, -0.08, -0.05, 0.05 * b, 0.014, 0.12); }
}
function dim(a, f) { return shade(a, f); }
/* ring of beads / disc around a vertical axis at (0,y,0) */
function ring(pb, col, y, rx, rz, n, r, z0 = 0, col2) { for (let i = 0; i < n; i++) { const a = i / n * PI * 2; pb.E(col2 && i % 2 ? col2 : col, Math.sin(a) * rx, y, z0 + Math.cos(a) * rz, r, r, r); } }
function band(pb, col, y, rx, rz, h) { pb.Y(col, 0, y, 0, rx, h, rz); }


/* fitted trousers over both legs: tapered cloth, hem trim, optional side stripe */
function trousers(J, L, cl, trim, stripe, flare = 0) {
  const b = L.b;
  for (const s of [-1, 1]) {
    const T = s < 0 ? J.thL : J.thR, S = s < 0 ? J.shL : J.shR;
    T.c.E(cl, 0, -0.03, 0, 0.112 * b, 0.1, 0.108 * b); T.c.F(cl, 0, -0.235, 0, 0.108 * b, 0.084 * b, 0.47, 0.1 * b); T.c.E(cl, 0, -0.44, -0.004, 0.084 * b, 0.08, 0.082 * b);
    T.c.E(shade(cl, 1.1), 0, -0.2, -0.04, 0.09 * b, 0.15, 0.07 * b); T.c.B(shade(cl, 0.75), 0, -0.23, 0.0, 0.01, 0.44, 0.22 * b, [0, 0, 0]);
    S.c.E(cl, 0, 0, 0, 0.082 * b, 0.075, 0.08 * b); S.c.F(cl, 0, -0.215, 0, 0.082 * b, (0.062 + flare) * b, 0.43, 0.08 * b); S.c.E(shade(cl, 0.92), 0, -0.12, 0.035, 0.07 * b, 0.12, 0.062 * b);
    if (stripe) { T.c.B(stripe, s * 0.1 * b, -0.23, 0.0, 0.014, 0.44, 0.05); S.c.B(stripe, s * 0.075 * b, -0.215, 0.0, 0.014, 0.42, 0.045); }
    S.c.Y(trim, 0, -0.4, 0, (0.064 + flare) * b, 0.04, (0.064 + flare) * b);
  }
}

/* ---------- the bodies ---------- */
function buildOrisha(def) {
  const L = LOOKS[def.id], b = L.b, fem = L.fem, id = def.id, sk = new THREE.Color(def.skin);
  const J = {}; for (const n of ['hips', 'chest', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR']) J[n] = new Trio();
  const strands = [], X = { sword: null };
  anatHips(J.hips, L, def); anatChest(J.chest, L, def); anatHead(J.head, L, def);
  anatArm(J.uaL, J.faL, J.hL, L, def, -1); anatArm(J.uaR, J.faR, J.hR, L, def, 1);
  anatLeg(J.thL, J.shL, J.ftL, L, def, -1, false); anatLeg(J.thR, J.shR, J.ftR, L, def, 1, false);
  const skirt = (n, r0, y0, segs, cols, w, flare, o = {}) => {
    for (let i = 0; i < n; i++) {
      const a = i / n * PI * 2, sx = Math.sin(a), cz = -Math.cos(a);
      strands.push({ joint: 'hips', anchor: [sx * r0, y0, cz * r0 * 0.92], seg: segs.map((len, k) => ({ len, build: (T) => {
        const last = k === segs.length - 1, col = cols[(i + k) % cols.length], ww = w * (1 + 0.16 * k);
        T.c.B(col, 0, -len / 2, 0, ww, len * 1.03, 0.016); if (o.trim && last) T.c.B(o.trim, 0, -len + 0.02, 0.003, ww * 1.02, 0.04, 0.02); if (o.trim2 && k === 0) T.c.B(o.trim2, 0, -0.012, 0.004, ww * 1.02, 0.026, 0.02);
      } })), kind: 'skirt', phi: a, flare, kv: o.kv == null ? 0.045 : o.kv, om: o.om || 11, zeta: o.zeta || 0.5, leg: o.leg == null ? 1 : o.leg, seed: i });
    }
  };
  /* ===== all four: bare-chested muscular men in shorts, bare feet ===== */
  const shorts = (cl, cd, trim, glow) => {
    const H = J.hips.c;
    H.E(cl, 0, -0.02, 0, 0.205 * b, 0.13, 0.148 * b); H.Y(trim, 0, 0.075, 0, 0.208 * b, 0.05, 0.15 * b); H.Y(cd, 0, 0.115, 0, 0.2 * b, 0.02, 0.14 * b);
    H.E(trim, 0, 0.065, -0.155 * b, 0.04, 0.04, 0.016); J.hips.g.E(glow, 0, 0.065, -0.162 * b, 0.026, 0.026, 0.01);
    for (const s of [-1, 1]) {
      const T = s < 0 ? J.thL : J.thR;
      T.c.E(cl, 0, -0.03, 0, 0.114 * b, 0.1, 0.11 * b); T.c.F(cl, 0, -0.15, 0, 0.11 * b, 0.1 * b, 0.28, 0.106 * b);
      T.c.E(shade(cl, 1.12), 0, -0.14, -0.04 * b, 0.1 * b, 0.12, 0.07 * b); T.c.Y(trim, 0, -0.29, 0, 0.102 * b, 0.03, 0.098 * b);
    }
    for (const s of [-1, 1]) strands.push({ joint: 'hips', anchor: [s * 0.1 * b, 0.05, 0.14 * b], seg: [0.24, 0.22].map((len, k) => ({ len, build: (T) => { T.c.B(k ? cd : cl, 0, -len / 2, 0, 0.085, len * 1.03, 0.014); if (k) T.c.B(trim, 0, -len + 0.02, 0.003, 0.087, 0.035, 0.018); } })), kind: 'ribbon', kv: 0.07, om: 8, zeta: 0.4, seed: s > 0 ? 3 : 7 });
  };
  const wraps = (col, col2, big) => {
    for (const s of [-1, 1]) {
      const F = s < 0 ? J.faL : J.faR, U = s < 0 ? J.uaL : J.uaR;
      F.c.Y(col, 0, -0.2, 0, 0.05 * b, 0.07, 0.05 * b); F.c.Y(col2, 0, -0.245, 0, 0.047 * b, 0.016, 0.047 * b);
      U.c.Y(col2, 0, -0.17, 0, 0.062 * b, 0.034, 0.062 * b);
      if (big) F.c.E(col, 0, -0.1, -0.02, 0.058 * b, 0.065, 0.05 * b);
    }
  };
  const Hd = J.head, C = J.chest;
  /* ======= SANGO: fire & thunder ======= */
  if (id === 'sango') {
    shorts(L.cloth, L.cloth2, L.trim, L.glow); wraps(L.trim, L.cloth2, false);
    ring(C.c, L.trim, 0.425, 0.092, 0.092, 14, 0.011, -0.012, L.trimL); C.g.E(L.glow, 0, 0.36, -0.125, 0.02, 0.028, 0.01); C.c.E(L.trim, 0, 0.372, -0.12, 0.028, 0.028, 0.014);
    hairCap(Hd, L, 1.7); Hd.c.Y(L.cloth, 0, 0.09, 0.004, 0.112, 0.03, 0.118); Hd.c.E(L.trim, 0, 0.09, -0.118, 0.022, 0.022, 0.012); Hd.g.E(L.glow, 0, 0.09, -0.124, 0.014, 0.014, 0.008);
  }
  /* ======= OYA: wind ======= */
  if (id === 'oya') {
    shorts(L.cloth, L.cloth2, L.white, L.glow); wraps(L.white, L.trim, false);
    ring(C.c, L.trim, 0.43, 0.09, 0.09, 12, 0.011, -0.012, L.white); C.g.E(L.glow, 0, 0.352, -0.125, 0.016, 0.024, 0.01);
    hairCap(Hd, L, 1.5, -0.01); Hd.c.E(L.hair, 0, 0.17, 0.02, 0.07, 0.07, 0.07); Hd.c.Y(L.white, 0, 0.1, 0.004, 0.112, 0.016, 0.118);
    for (let k = 0; k < 3; k++) strands.push({ joint: 'head', anchor: [(k - 1) * 0.05, 0.02, 0.1], seg: [0.14, 0.12].map((len, q) => ({ len, build: (T) => { T.c.C(L.hair, 0, -len / 2, 0, 0.02 - q * 0.003, len * 0.7); } })), kind: 'ribbon', kv: 0.06, om: 9, zeta: 0.4, seed: 20 + k });
  }
  /* ======= YEMOJA: water ======= */
  if (id === 'yemoja') {
    shorts(L.cloth, L.cloth2, L.white, L.glow); wraps(L.white, L.cloth2, false);
    for (let k = 0; k < 2; k++) ring(C.c, k ? L.shell : L.white, 0.43 - k * 0.022, 0.09 + k * 0.014, 0.09 + k * 0.01, 12 + k * 3, 0.012, -0.012 - k * 0.012);
    C.c.E(L.shell, 0, 0.35, -0.135, 0.022, 0.03, 0.013); C.g.E(L.glow, 0, 0.31, -0.135, 0.012, 0.018, 0.008);
    hairCap(Hd, L, 1.6, -0.005); Hd.c.Y(L.white, 0, 0.09, 0.004, 0.113, 0.014, 0.119);
    for (const s of [-1, 1]) { Hd.c.E(L.shell, s * 0.11, -0.05, 0, 0.016, 0.024, 0.016); }
  }
  /* ======= OGUN: earth bender ======= */
  if (id === 'ogun') {
    shorts(L.cloth, L.cloth2, L.trim, L.glow); wraps(L.stone, L.stoneD, true);
    // stone shoulder studs, clay war-paint on the bare chest, rune glow
    for (const s of [-1, 1]) { C.c.E(L.stone, s * 0.225 * b, 0.4, 0.0, 0.052, 0.04, 0.052); C.c.E(L.stoneD, s * 0.25 * b, 0.385, 0.02, 0.03, 0.03, 0.03); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) C.c.B(L.trimL, s * (0.04 + k * 0.05) * b, 0.31 - k * 0.012, -0.132 * b, 0.016, 0.07, 0.006, [0, 0, s * 0.6]);
    C.g.E(L.glow, 0, 0.3, -0.14 * b, 0.014, 0.014, 0.01);
    for (const s of [-1, 1]) { const Fo = s < 0 ? J.ftL : J.ftR; Fo.c.E(L.stone, 0, -0.045, -0.04, 0.052 * b, 0.03, 0.07); }
    hairCap(Hd, L, 1.5, -0.01); Hd.c.Y(L.stoneD, 0, 0.088, 0.004, 0.114, 0.018, 0.12);
  }
  return { J, strands, X, L };
}
