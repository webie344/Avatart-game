/* ============ fighter models: procedural Orisha avatars ============
   Pose = 57 numbers (joint Euler angles + body offsets). Every clip writes a TARGET pose; each number then
   chases its target on its own damped spring, so blends are smooth, strikes snap with a little overshoot, and
   limbs follow through. Cloth, braids and ribbons are separate spring chains that react to real motion. */
function loadAssets(prog) { prog && prog(1); return Promise.resolve(); }
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const JN = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR'];
const IX = {}; JN.forEach((n, i) => { IX[n] = i * 3; });
const K_HY = 51, K_PVX = 52, K_PVZ = 53, K_PVY = 54, K_PVR = 55, K_PZ = 56, NP = 57;
const H0 = 0.98;
const sm01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const seg = (u, a, b) => sm01((u - a) / (b - a));
const setJ = (P, n, x, y, z) => { const i = IX[n]; P[i] = x; P[i + 1] = y; P[i + 2] = z; };
const addJ = (P, n, x, y, z) => { const i = IX[n]; P[i] += x; P[i + 1] += y; P[i + 2] += z; };
const arm = (P, s, x, z, fx, hx = 0, y = 0) => { const sg = s === 'R' ? 1 : -1; setJ(P, 'ua' + s, x, y, z * sg); setJ(P, 'fa' + s, fx, 0, 0); setJ(P, 'h' + s, hx, 0, 0); };
const leg = (P, s, th, sh, z = 0, ft = null) => { const sg = s === 'R' ? 1 : -1; setJ(P, 'th' + s, th, 0, z * sg); setJ(P, 'sh' + s, sh, 0, 0); setJ(P, 'ft' + s, ft == null ? -(th + sh) : ft, 0, 0); };
/* rotate the whole body about the hips (th>0 falls back, th<0 leans forward) */
const about = (P, th, cy = 0.95, drop = 0) => { P[K_PVX] = th; P[K_PZ] = -cy * Math.sin(th); P[K_PVY] = cy * (1 - Math.cos(th)) - drop * Math.abs(Math.sin(th)); };
const lean = (P, k) => { addJ(P, 'spine', -k, 0, 0); addJ(P, 'chest', -k * 0.5, 0, 0); addJ(P, 'neck', k * 0.75, 0, 0); addJ(P, 'head', k * 0.25, 0, 0); };
const yaw = (P, hips, spine, chest) => { addJ(P, 'hips', 0, hips, 0); addJ(P, 'spine', 0, spine, 0); addJ(P, 'chest', 0, chest, 0); addJ(P, 'neck', 0, -(hips + spine + chest) * 0.5, 0); addJ(P, 'head', 0, -(hips + spine + chest) * 0.3, 0); };

/* fight-ready stance: weight on the front leg, fists up, breathing + a light bounce */
function stance(P, t, sword) {
  const br = Math.sin(t * 2.6), bob = Math.sin(t * 5.2 + 0.6), sw = Math.sin(t * 1.1);
  P.fill(0); P[K_HY] = -0.2 + 0.02 * bob;
  setJ(P, 'hips', 0.06, -0.42 + 0.03 * sw, 0.03 * Math.sin(t * 2.1)); setJ(P, 'spine', -0.22 + 0.015 * br, 0.26, 0); setJ(P, 'chest', -0.12 + 0.02 * br, 0.2, 0.02 * Math.sin(t * 1.7));
  setJ(P, 'neck', 0.26, 0.08, 0); setJ(P, 'head', 0.06, 0.03 * Math.sin(t * 0.7), 0);
  leg(P, 'L', 0.82 + 0.03 * bob, -1.15, 0.1); leg(P, 'R', -0.28, -0.78 - 0.03 * bob, 0.2);
  if (sword) { arm(P, 'L', 0.85, 0.5, 1.6, 0.0); arm(P, 'R', 0.7 + 0.03 * br, 0.28, 1.45, -0.5); } else {
    // coiled boxer guard: elbows tucked, fists at chin/ribs, shoulders pulse with the breath
    arm(P, 'L', 1.0 + 0.04 * br, 0.3, 1.9 + 0.06 * bob, 0.1); arm(P, 'R', 0.7 + 0.04 * br, 0.16, 2.15 + 0.06 * bob, 0.1);
    addJ(P, 'chest', 0, 0.03 * sw, 0); addJ(P, 'head', 0, -0.03 * sw, 0);
  }
}
/* two-beat run cycle: A = amplitude, lean = forward lean */
function runCycle(P, ph, A, ln, t, sword) {
  P.fill(0); const c2 = Math.cos(2 * ph);
  P[K_HY] = -0.1 - 0.08 * A * (0.55 + 0.45 * c2) - 0.03 * A;
  setJ(P, 'hips', 0.03 * A, -0.3 * A * Math.sin(ph), 0.05 * A * Math.sin(ph)); setJ(P, 'spine', -ln, 0.18 * A * Math.sin(ph), -0.03 * A * Math.sin(ph)); setJ(P, 'chest', -ln * 0.4, 0.4 * A * Math.sin(ph), 0.03 * A * Math.sin(ph)); setJ(P, 'neck', ln * 0.8, 0, 0); setJ(P, 'head', 0.02, -0.12 * A * Math.sin(ph), 0);
  for (const s of ['L', 'R']) {
    const R = s === 'R', p = ph + (R ? PI : 0), sn = Math.sin(p), cs = Math.cos(p), sg = R ? 1 : -1;
    const th = A * 0.95 * sn + 0.18 * A, flex = Math.max(0, Math.cos(p + 0.45)), sh = -(0.22 + A * 1.45 * flex * flex);
    leg(P, s, th, sh, 0.04 + 0.06 * A * (0.5 + 0.5 * sn) * 0, -(th + sh) * 0.92 + 0.2 * A * Math.sin(p + 1.3));
    const sw = -A * 1.0 * sn, elb = 1.35 + A * 0.45 - 0.35 * sw * 0.3;
    if (sword && R) { arm(P, s, 0.9 + 0.25 * sw, 0.2, 1.5, -0.5); } else arm(P, s, sw + 0.15, 0.2 + 0.05 * A, elb, 0.05);
    P[IX['ua' + s] + 1] = sg * -0.12 * sw * 0;
  }
}

/* ---------- clips: fn(P, u, m) writes a target pose. u = 0..1 for one-shots, phase for loops ---------- */
const CLIPS = {};
const ST = (P, m) => stance(P, m.t, m.isSword);
CLIPS.Idle_Loop = { loop: true, stiff: 1, fn(P, u, m) { ST(P, m); } };
CLIPS.Sword_Idle = { loop: true, stiff: 1, fn(P, u, m) { stance(P, m.t, true); } };
CLIPS.Jog_Fwd_Loop = { loop: true, stiff: 1.15, freq: 2.6, fn(P, ph, m) { runCycle(P, ph, 0.92, 0.42, m.t, m.isSword); } };
CLIPS.Sprint_Loop = { loop: true, stiff: 1.2, freq: 3.1, fn(P, ph, m) { runCycle(P, ph, 1.25, 0.6, m.t, m.isSword); const A = 1.25; for (const s of ['L', 'R']) addJ(P, 'fa' + s, 0.25, 0, 0); } };
CLIPS.Jump_Loop = { loop: true, stiff: 1.1, fn(P, u, m) {
  const t = m.t, rise = clamp(m.vy / 10, -1, 1), up = Math.max(0, rise), dn = Math.max(0, -rise), flo = Math.sin(t * 3.2);
  P.fill(0); P[K_HY] = 0.0; setJ(P, 'hips', -0.05 * up + 0.04 * dn, -0.15, 0.02 * flo); setJ(P, 'spine', -0.06 + 0.1 * dn, 0.06, 0); setJ(P, 'chest', 0.02, 0.05, 0); setJ(P, 'neck', 0.12, 0, 0); setJ(P, 'head', 0.0, 0, 0);
  leg(P, 'L', 0.35 + 0.75 * up - 0.2 * dn, -0.35 - 0.95 * up + 0.1 * dn, 0.06); leg(P, 'R', -0.05 + 0.35 * up - 0.1 * dn, -0.25 - 0.55 * up + 0.05 * dn, 0.1);
  P[IX.ftL] += 0.15 * dn; P[IX.ftR] -= 0.4 * up;
  arm(P, 'L', 0.5 + 0.9 * up - 0.3 * dn, 0.9 + 0.5 * dn + 0.05 * flo, 0.45 + 0.2 * up); arm(P, 'R', 0.35 + 0.9 * up - 0.3 * dn, 0.9 + 0.5 * dn - 0.05 * flo, 0.45 + 0.2 * up);
} };
CLIPS.Jump_Start = { len: 0.6, stiff: 1.6, fn(P, u, m) {
  const c = 1 - seg(u, 0, 0.22), e = seg(u, 0.12, 0.5), tk = seg(u, 0.3, 0.85); P.fill(0); P[K_HY] = -0.3 * c - 0.02;
  setJ(P, 'hips', 0, -0.15, 0); setJ(P, 'spine', -0.35 * c + 0.08 * e, 0.05, 0); setJ(P, 'chest', -0.1 * c, 0.05, 0); setJ(P, 'neck', 0.15, 0, 0);
  leg(P, 'L', 1.05 * c + 0.55 * tk, -1.6 * c - 0.7 * tk, 0.06); leg(P, 'R', 0.6 * c + 0.1 * tk, -1.0 * c - 0.35 * tk, 0.1); P[IX.ftL] -= 0.5 * e * (1 - tk); P[IX.ftR] -= 0.6 * e * (1 - tk);
  arm(P, 'L', lerp(-0.9, 1.9, e) * 1.0, 0.5 + 0.4 * e, lerp(0.3, 0.5, e)); arm(P, 'R', lerp(-0.9, 1.9, e), 0.5 + 0.4 * e, lerp(0.3, 0.5, e));
} };
CLIPS.Jump_Land = { len: 0.9, stiff: 1.8, fn(P, u, m) {
  const d = u < 0.3 ? seg(u, 0, 0.3) : 1 - seg(u, 0.35, 0.95); stance(P, m.t, m.isSword); P[K_HY] -= 0.2 * d;
  addJ(P, 'thL', 0.55 * d, 0, 0); addJ(P, 'shL', -0.9 * d, 0, 0); addJ(P, 'ftL', 0.35 * d, 0, 0); addJ(P, 'thR', 0.7 * d, 0, 0); addJ(P, 'shR', -1.0 * d, 0, 0); addJ(P, 'ftR', 0.3 * d, 0, 0); lean(P, 0.28 * d);
  addJ(P, 'uaL', -0.2 * d, 0.25 * d, 0); addJ(P, 'uaR', -0.2 * d, 0, 0.25 * d);
} };
CLIPS.Roll = { len: 1.47, stiff: 2.4, fn(P, u, m) {
  const tuck = Math.pow(Math.sin(clamp(u * 1.15, 0, 1) * PI), 0.6), ang = seg(u, 0, 1) * PI * 2; P.fill(0);
  P[K_PVX] = -ang; P[K_PVY] = 0.52 * tuck; P[K_HY] = -0.5 * tuck;
  for (const s of ['L', 'R']) { leg(P, s, 1.95 * tuck, -2.35 * tuck, 0.04, 0.2 * tuck); arm(P, s, 1.25 * tuck, 0.3 * tuck, 1.7 * tuck, 0.2 * tuck); }
  setJ(P, 'spine', -0.85 * tuck, 0, 0); setJ(P, 'chest', -0.2 * tuck, 0, 0); setJ(P, 'neck', 0.35 * tuck, 0, 0); setJ(P, 'head', 0.25 * tuck, 0, 0);
} };
CLIPS.Hit_Chest = { len: 0.6, stiff: 2.3, fn(P, u, m) {
  const k = u < 0.1 ? seg(u, 0, 0.1) : Math.exp(-(u - 0.1) * 4.6), sd = m.hitSide; stance(P, m.t, m.isSword);
  addJ(P, 'chest', 0.45 * k, 0.15 * sd * k, 0.22 * sd * k); addJ(P, 'spine', 0.2 * k, 0, 0); addJ(P, 'neck', -0.1 * k, 0, 0); addJ(P, 'head', 0.5 * k, 0.2 * sd * k, 0);
  addJ(P, 'hips', 0.12 * k, 0.1 * sd * k, 0); P[K_HY] -= 0.05 * k; addJ(P, 'thL', -0.2 * k, 0, 0); addJ(P, 'shL', -0.2 * k, 0, 0); addJ(P, 'thR', 0.15 * k, 0, 0);
  addJ(P, 'uaL', -0.7 * k, 0, 0.5 * k); addJ(P, 'uaR', -0.6 * k, 0, 0.6 * k); addJ(P, 'faL', -0.5 * k, 0, 0); addJ(P, 'faR', -0.4 * k, 0, 0); about(P, 0.1 * k, 0.95);
} };
CLIPS.Death01 = { len: 2.0, stiff: 1.0, fn(P, u, m) {
  const sd = m.hitSide, f = seg(u, 0, 0.6), over = Math.sin(seg(u, 0.55, 0.8) * PI) * 0.06, fl = Math.exp(-u * 7);
  P.fill(0); about(P, 1.5 * f + over, 0.95, 0.78); P[K_PVR] = 0.3 * sd * f; P[K_PVZ] = 0.12 * sd * f; P[K_HY] = -0.05 * f;
  setJ(P, 'chest', 0.5 * fl, 0.2 * sd * fl, 0.15 * sd * f); setJ(P, 'spine', 0.15 * f + 0.2 * fl, 0, 0); setJ(P, 'neck', -0.25 * f, 0.2 * sd * f, 0); setJ(P, 'head', -0.3 * f + 0.4 * fl, 0.3 * sd * f, 0.2 * sd * f);
  leg(P, 'L', 0.25 * f + 0.2, -0.5 * f - 0.2, 0.2 * f, 0.4 * f); leg(P, 'R', 0.1 * f - 0.1, -0.15 * f - 0.3, 0.3 * f, 0.5 * f);
  arm(P, 'L', -0.3 * f - 0.5 * fl, 1.15 * f + 0.4 * fl, 0.3 * f, 0.2); arm(P, 'R', -0.15 * f - 0.4 * fl, 1.0 * f + 0.4 * fl, 0.4 * f, 0.2);
} };
CLIPS.Dance_Loop = { loop: true, stiff: 1.1, freq: 0.9, fn(P, ph, m) {
  const s = Math.sin(ph * 2), c = Math.cos(ph * 2), t = m.t; P.fill(0); P[K_HY] = -0.06 + 0.04 * Math.abs(s);
  setJ(P, 'hips', 0, 0.35 * s, 0.12 * c); setJ(P, 'spine', -0.05, -0.2 * s, -0.08 * c); setJ(P, 'chest', 0.05, -0.25 * s, -0.1 * c); setJ(P, 'neck', 0.05, 0.2 * s, 0); setJ(P, 'head', 0.1, 0.1 * s, 0.12 * c);
  leg(P, 'L', 0.3 + 0.3 * Math.max(0, s), -0.5 - 0.4 * Math.max(0, s), 0.12); leg(P, 'R', 0.3 + 0.3 * Math.max(0, -s), -0.5 - 0.4 * Math.max(0, -s), 0.12);
  arm(P, 'L', 2.2 + 0.5 * s, 0.7 + 0.2 * c, 0.5, 0); arm(P, 'R', 2.2 - 0.5 * s, 0.7 - 0.2 * c, 0.5, 0);
} };
/* melee: windup w, strike s (contact ~ u 0.36), recover r */
const wsr = (u) => { const w = seg(u, 0, 0.2), s = seg(u, 0.2, 0.36), r = seg(u, 0.46, 0.95); return [w, s, r, s * (1 - r), w * (1 - s)]; };
CLIPS.Punch_Jab = { len: 0.85, stiff: 2.0, fn(P, u, m) {
  const [, , , a, ld] = wsr(u); stance(P, m.t, false);
  yaw(P, -0.12 * a, -0.1 * a + 0.08 * ld, -0.3 * a + 0.12 * ld); P[K_HY] -= 0.03 * a; addJ(P, 'thL', 0.18 * a, 0, 0); addJ(P, 'shL', -0.1 * a, 0, 0); about(P, -0.1 * a, 0.95);
  arm(P, 'L', lerp(0.95, 1.52, a) - 0.25 * ld, lerp(0.34, 0.06, a), lerp(1.95, 0.05, a) + 0.4 * ld, 0.1); addJ(P, 'uaR', 0.15 * a, 0, 0); addJ(P, 'faR', -0.1 * a, 0, 0);
} };
CLIPS.Punch_Cross = { len: 0.93, stiff: 2.0, fn(P, u, m) {
  const [, , , a, ld] = wsr(u); stance(P, m.t, false);
  yaw(P, 0.5 * a - 0.16 * ld, 0.18 * a, 0.5 * a - 0.2 * ld); P[K_HY] -= 0.04 * a; addJ(P, 'thL', 0.22 * a, 0, 0); addJ(P, 'thR', 0.35 * a, 0, 0); addJ(P, 'shR', -0.7 * a, 0, 0); addJ(P, 'ftR', 0.5 * a, 0, 0); about(P, -0.14 * a, 0.95);
  arm(P, 'R', lerp(0.75, 1.55, a) - 0.3 * ld, lerp(0.2, 0.03, a), lerp(2.1, 0.04, a) + 0.5 * ld, 0.1); addJ(P, 'uaL', 0.1 * a, 0, 0);
} };
CLIPS.Sword_Attack = { len: 1.5, stiff: 2.0, fn(P, u, m) {
  stance(P, m.t, true);
  if (m.poseName === 'overhead') {
    const slam = m.speed < 1.5, up = slam ? seg(u, 0.05, 0.5) : seg(u, 0, 0.22), dn = slam ? seg(u, 0.52, 0.66) : seg(u, 0.22, 0.38), rc = seg(u, 0.55, 0.95), a = up * (1 - dn);
    arm(P, 'R', lerp(0.62, 2.7, a) + 0.7 * dn * (1 - rc), 0.15 + 0.25 * a, lerp(1.35, 0.6, a) - 0.2 * dn, -0.9 * a + 0.8 * dn); arm(P, 'L', lerp(0.75, 2.45, a) + 0.7 * dn * (1 - rc), 0.1, lerp(1.5, 0.9, a), 0);
    lean(P, -0.25 * a + 0.55 * dn * (1 - rc)); P[K_HY] -= 0.18 * dn * (1 - rc); addJ(P, 'thL', 0.35 * dn, 0, 0); addJ(P, 'shL', -0.5 * dn, 0, 0); addJ(P, 'thR', 0.2 * dn, 0, 0); about(P, -0.2 * dn * (1 - rc) + 0.1 * a, 0.95);
    return;
  }
  const [w, s, r, a, ld] = wsr(u);
  if (m.variant === 0) { // forehand: high right -> low left
    yaw(P, lerp(-0.1, -0.05, a) + 0.35 * a - 0.35 * ld, 0.2 * a - 0.25 * ld, 0.62 * a - 0.62 * ld); about(P, -0.12 * a, 0.95); P[K_HY] -= 0.04 * a;
    arm(P, 'R', lerp(0.62, 2.1, ld) * (1 - s) + 1.15 * s * (1 - r) + 0.62 * r, 0.28 + 0.9 * ld * (1 - s) - 0.7 * s * (1 - r), lerp(1.35, 1.1, ld) * (1 - s) + 0.25 * s * (1 - r) + 1.35 * r, -0.5 - 0.8 * ld + 0.8 * a); arm(P, 'L', 0.75 - 0.3 * a, 0.5 + 0.6 * a, 1.5 - 0.3 * a, 0);
    addJ(P, 'thL', 0.28 * a, 0, 0); addJ(P, 'shL', -0.2 * a, 0, 0);
  } else { // backhand: low left -> high right
    yaw(P, 0.2 * ld - 0.3 * a, -0.2 * ld, -0.55 * ld - 0.35 * a); about(P, -0.1 * a, 0.95); P[K_HY] -= 0.04 * a;
    arm(P, 'R', 0.62 + (0.5 * ld) * (1 - s) + 1.45 * a, 0.28 - 0.9 * ld * (1 - s) + 1.25 * a, 1.35 - 0.3 * ld * (1 - s) - 0.7 * a, -0.5 + 0.2 * ld + 0.5 * a); arm(P, 'L', 0.75 + 0.2 * a, 0.5 - 0.3 * a, 1.5, 0);
    addJ(P, 'thR', 0.25 * a, 0, 0); addJ(P, 'shR', -0.25 * a, 0, 0);
  }
} };
CLIPS.Spell_Simple_Shoot = { len: 0.53, stiff: 2.0, fn(P, u, m) {
  const w = seg(u, 0, 0.24), s = seg(u, 0.24, 0.4), r = seg(u, 0.5, 1), a = s * (1 - r), ld = w * (1 - s); stance(P, m.t, false);
  yaw(P, 0.25 * a - 0.08 * ld, 0.1 * a, 0.35 * a - 0.15 * ld); lean(P, -0.05 * a + 0.12 * r * (1 - r) * 3); about(P, -0.05 * a, 0.95); addJ(P, 'thL', 0.12 * a, 0, 0); P[K_HY] -= 0.03 * a;
  arm(P, 'R', lerp(0.75, 1.5, a) - 0.4 * ld, lerp(0.2, 0.08, a), lerp(2.1, 0.12, a) + 0.3 * ld, lerp(0.1, -0.35, a)); arm(P, 'L', lerp(0.95, 1.4, w) - 0.2 * a, 0.3 + 0.4 * a, lerp(1.95, 0.9, w) + 0.5 * a, 0.1);
  addJ(P, 'head', -0.05 * a, 0, 0);
} };
CLIPS.Spell_Simple_Enter = { len: 0.85, stiff: 1.5, fn(P, u, m) {
  const w = seg(u, 0, 0.35), s = seg(u, 0.35, 0.5), r = seg(u, 0.75, 1), a = s * (1 - r); stance(P, m.t, m.isSword);
  P[K_HY] -= 0.1 * w * (1 - s) - 0.0; addJ(P, 'thL', 0.25 * w * (1 - s), 0, 0); addJ(P, 'shL', -0.4 * w * (1 - s), 0, 0); addJ(P, 'thR', 0.25 * w * (1 - s), 0, 0); addJ(P, 'shR', -0.4 * w * (1 - s), 0, 0); lean(P, 0.28 * w * (1 - s) - 0.15 * a);
  arm(P, 'L', lerp(0.95, 0.9, w) - 1.0 * a, 0.3 + 1.0 * a, lerp(1.95, 2.5, w) - 2.2 * a, 0.0); arm(P, 'R', lerp(0.75, 0.8, w) - 1.0 * a, 0.2 + 1.1 * a, lerp(2.1, 2.5, w) - 2.3 * a, 0.0);
  addJ(P, 'chest', 0.2 * a, 0, 0); addJ(P, 'head', -0.22 * a, 0, 0);
} };

/* intensity pass: every strike coils (anticipation squash), lunges into the hit and is held a beat */
for (const n of ['Punch_Jab', 'Punch_Cross', 'Sword_Attack', 'Spell_Simple_Shoot']) {
  const c = CLIPS[n], f0 = c.fn, hit = n === 'Spell_Simple_Shoot' ? 0.32 : 0.38;
  c.fn = function (P, u, m) {
    f0(P, u, m); if (m.poseName === 'overhead') return;
    const wind = seg(u, 0, hit - 0.12) * (1 - seg(u, hit - 0.12, hit)), str = seg(u, hit - 0.1, hit) * (1 - seg(u, hit + 0.12, hit + 0.45));
    P[K_HY] -= 0.12 * wind + 0.1 * str; addJ(P, 'thL', 0.25 * str, 0, 0); addJ(P, 'shL', -0.2 * str, 0, 0); addJ(P, 'spine', 0, -0.25 * wind + 0.3 * str, 0); addJ(P, 'chest', 0, -0.3 * wind + 0.35 * str, 0);
    P[K_PVX] += -0.16 * str + 0.08 * wind; P[K_PZ] += 0.38 * str - 0.12 * wind; lean(P, -0.14 * str + 0.1 * wind);
  };
}
/* ---------- full-body poses layered over a clip (elemental powers). fn(Q, pt, m) fills Q (zeros elsewhere) ---------- */
const POSE_DEF = {
  glide: { mask: JN, extra: true, fn(Q, pt, m) { const e = seg(pt, 0, 0.3); about(Q, -1.1 * e, 0.95); Q[K_HY] = 0; setJ(Q, 'hips', 0, 0, 0); setJ(Q, 'neck', 0.9 * e, 0, 0); setJ(Q, 'head', 0.1, 0, 0); leg(Q, 'L', -0.15 + 0.08 * Math.sin(m.t * 5), -0.3, 0.08); leg(Q, 'R', -0.1 - 0.08 * Math.sin(m.t * 5), -0.4, 0.1); arm(Q, 'L', -0.1 + 0.1 * Math.sin(m.t * 4), 1.15, 0.12); arm(Q, 'R', -0.1 - 0.1 * Math.sin(m.t * 4), 1.15, 0.12); } },
  twirl: { mask: JN, extra: true, fn(Q, pt, m) { const e = seg(pt, 0, 0.2); Q[K_HY] = -0.03; about(Q, -0.08, 0.95); leg(Q, 'L', 0.04, -0.1, 0.05); leg(Q, 'R', 0.95 * e, -1.35 * e, 0.12); arm(Q, 'L', 0.05, 1.5 * e + 0.2, 0.08, 0.1); arm(Q, 'R', 0.05, 1.5 * e + 0.2, 0.08, 0.1); addJ(Q, 'chest', 0, 0, 0.1 * Math.sin(m.t * 6)); } },
  kick: { mask: JN, extra: true, fn(Q, pt, m) { const e = seg(pt, 0.02, 0.2); about(Q, 0.4 * e, 0.95); setJ(Q, 'spine', 0.18 * e, 0, 0); setJ(Q, 'neck', -0.1, 0, 0); leg(Q, 'R', lerp(0.7, 1.58, e), lerp(-1.4, -0.08, e), 0.05); leg(Q, 'L', 0.35 * e + 0.2, -1.5 * e - 0.2, 0.15); Q[IX.ftR] = 0.2 * e; arm(Q, 'L', -0.1, 1.3, 0.3); arm(Q, 'R', 0.3, 1.1, 0.3); } },
  skyup: { mask: ['spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR'], fn(Q, pt, m) { const e = seg(pt, 0, 0.32); setJ(Q, 'spine', 0.12 * e, 0, 0); setJ(Q, 'chest', 0.2 * e, 0, 0); setJ(Q, 'neck', 0.1, 0, 0); setJ(Q, 'head', 0.35 * e, 0, 0); leg(Q, 'L', 0.2, -0.35, 0.08); leg(Q, 'R', -0.05, -0.3, 0.1); Q[IX.ftL] = -0.25 * e; Q[IX.ftR] = -0.25 * e; arm(Q, 'L', 3.0 * e + 0.5 * (1 - e), 0.28 * e + 0.3 * (1 - e), 0.15 * e + 1.4 * (1 - e), -0.3); arm(Q, 'R', 3.0 * e + 0.5 * (1 - e), 0.28 * e + 0.3 * (1 - e), 0.15 * e + 1.4 * (1 - e), -0.3); } },
  spring: { mask: ['spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR'], fn(Q, pt, m) { const e = seg(pt, 0, 0.4), sw = Math.sin(m.t * 3.2); setJ(Q, 'spine', 0.05 * e, 0, 0); setJ(Q, 'chest', 0.12 * e, 0, 0.05 * sw); setJ(Q, 'neck', 0.0, 0, 0); setJ(Q, 'head', 0.25 * e, 0, 0); arm(Q, 'L', 0.4 * e, 2.25 * e + 0.05 * sw, 0.35 * e, -0.5 * e); arm(Q, 'R', 0.4 * e, 2.25 * e - 0.05 * sw, 0.35 * e, -0.5 * e); } },
  overhead: { mask: ['spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR'], fn(Q, pt, m) { const e = seg(pt, 0, 0.3); setJ(Q, 'chest', 0.15 * e, 0, 0); setJ(Q, 'head', 0.25 * e, 0, 0); arm(Q, 'L', 2.95 * e, 0.25 * e, 0.35 * e, -0.3); arm(Q, 'R', 2.95 * e, 0.25 * e, 0.35 * e, -0.3); } },
  dash: { mask: ['spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR'], fn(Q, pt, m) { const e = seg(pt, 0, 0.25); setJ(Q, 'spine', -0.4 * e, 0, 0); setJ(Q, 'chest', -0.2 * e, 0, 0); setJ(Q, 'neck', 0.55 * e, 0, 0); arm(Q, 'L', -1.15 * e, 0.3, 0.35 * e, 0); arm(Q, 'R', -1.15 * e, 0.3, 0.35 * e, 0); } },
  surge: { mask: ['spine', 'chest', 'neck', 'head', 'uaL', 'uaR', 'faL', 'faR', 'hL', 'hR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR'], fn(Q, pt, m) { const e = seg(pt, 0, 0.18), sh = Math.sin(m.t * 38) * 0.02 * e;
    setJ(Q, 'spine', -0.14 * e, 0, 0); setJ(Q, 'chest', 0.06 * e, 0, 0); setJ(Q, 'neck', 0.06, 0, 0); setJ(Q, 'head', 0, 0, 0);
    arm(Q, 'L', 1.55 * e + sh, 0.2 * e, 0.12 * e, -0.2 * e); arm(Q, 'R', 1.55 * e - sh, 0.2 * e, 0.12 * e, -0.2 * e);
    leg(Q, 'L', 0.6 * e, -0.85 * e, 0.12 * e); leg(Q, 'R', -0.38 * e, -0.5 * e, 0.15 * e); } },
  cheer: { mask: JN, extra: true, fn(Q, pt, m) { const e = seg(pt, 0, 0.3), hop = Math.abs(Math.sin(m.t * 6)) * 0.06; Q[K_HY] = hop; setJ(Q, 'neck', 0.1, 0, 0); setJ(Q, 'head', 0.25 * e, 0.1 * Math.sin(m.t * 3), 0); leg(Q, 'L', 0.1, -0.2, 0.1); leg(Q, 'R', 0.05, -0.15, 0.12); arm(Q, 'L', 2.6 * e, 0.9 * e + 0.15, 0.3 * e, 0); arm(Q, 'R', 2.6 * e, 0.9 * e + 0.15, 0.3 * e, 0); } },
};
const _Q = new Float32Array(NP);

/* ---------- cloth / hair / ribbon chains ---------- */
const _lq = new THREE.Quaternion(), _jq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _sq = new THREE.Quaternion(), _wp = V3(0, 0, 0), _o = V3(0, 0, 0), _tg = V3(0, 0, 0), _t1 = V3(0, 0, 0), _t2 = V3(0, 0, 0), _DN = V3(0, -1, 0), _YA = V3(0, 1, 0);
class Strand {
  constructor(model, sp) {
    this.sp = sp; this.joint = model.j[sp.joint]; this.root = new THREE.Group(); this.root.position.set(sp.anchor[0], sp.anchor[1], sp.anchor[2]); this.joint.add(this.root);
    this.phi = sp.phi || 0; this.segs = []; this.prev = null; this.vel = V3(0, 0, 0); let par = this.root;
    sp.seg.forEach((s, k) => {
      const g = new THREE.Group(); if (k > 0) g.position.set(0, -sp.seg[k - 1].len, 0); par.add(g);
      const T = new Trio(); s.build(T); model.attach(g, T);
      this.segs.push({ g, d: V3(0, -1, 0), v: V3(0, 0, 0), len: s.len }); par = g;
    });
    this.ph0 = (sp.seed || 0) * 1.7;
  }
  update(dt, m) {
    const sp = this.sp, n = this.segs.length; this.joint.getWorldQuaternion(_jq); _bq.setFromAxisAngle(_YA, -this.phi); _bq.premultiply(_jq);
    this.root.getWorldPosition(_wp);
    if (this.prev) { _t1.copy(_wp).sub(this.prev).divideScalar(dt); const l = _t1.length(); if (l > 45) _t1.set(0, 0, 0); this.vel.lerp(_t1, 1 - Math.exp(-14 * dt)); } this.prev = (this.prev || V3(0, 0, 0)).copy(_wp);
    const sc = this.joint.getWorldScale(_t2).x || 1, vel = this.vel; let prevD = null; const rq = _rq.copy(_bq);
    const legF = Math.max(0, m.S[IX.thL], m.S[IX.thR]), legB = Math.max(0, -m.S[IX.thL], -m.S[IX.thR]), legS = Math.max(Math.abs(m.S[IX.thL + 2]), Math.abs(m.S[IX.thR + 2]));
    let cf = 0, sf = 0; if (sp.kind === 'skirt') { cf = Math.cos(this.phi); sf = Math.abs(Math.sin(this.phi)); _o.set(Math.sin(this.phi), 0, -Math.cos(this.phi)).applyQuaternion(_jq); }
    for (let k = 0; k < n; k++) {
      const S = this.segs[k]; _tg.copy(_DN);
      if (sp.kind === 'skirt') { const push = sp.leg * (0.55 * (legF * Math.max(0, cf) + legB * Math.max(0, -cf)) + 0.4 * legS * sf); _tg.addScaledVector(_o, (sp.flare * (1 + 0.8 * k) + push * (1 + 0.5 * k))); }
      _tg.addScaledVector(vel, -sp.kv / sc * (1 + 0.5 * k));
      const sw = Math.sin(m.t * (2.2 + k * 0.5) + this.ph0 + k), sw2 = Math.cos(m.t * (1.7 + k * 0.4) + this.ph0 * 1.3);
      if (sp.kind !== 'skirt') { _t1.set(sw * 0.07 * (k + 1), 0, sw2 * 0.07 * (k + 1)); _tg.add(_t1); }
      _tg.normalize(); if (prevD) { _tg.multiplyScalar(0.55).addScaledVector(prevD, 0.45).normalize(); }
      const om = sp.om * (1 - 0.1 * k), z = sp.zeta, steps = Math.max(1, Math.ceil(dt / 0.01)), h = dt / steps;
      for (let q = 0; q < steps; q++) { S.v.x += (om * om * (_tg.x - S.d.x) - 2 * z * om * S.v.x) * h; S.v.y += (om * om * (_tg.y - S.d.y) - 2 * z * om * S.v.y) * h; S.v.z += (om * om * (_tg.z - S.d.z) - 2 * z * om * S.v.z) * h; S.d.addScaledVector(S.v, h); }
      S.d.normalize(); if (S.d.y > 0.6) S.d.y = 0.6, S.d.normalize();
      _t1.copy(_DN).applyQuaternion(rq); _sq.setFromUnitVectors(_t1, S.d); _sq.multiply(rq);   // swing from this frame's rest-down to the spring direction, keeping the body's twist
      const pw = k === 0 ? _jq : this.segs[k - 1].wq; _lq.copy(pw).invert(); S.g.quaternion.copy(_lq.multiply(_sq));   // local = inverse(parent world) * target world
      S.wq = S.wq || new THREE.Quaternion(); S.wq.copy(_sq); rq.copy(_sq); prevD = S.d;
    }
  }
}

/* ---------- the model ---------- */
const _gp = V3(0, 0, 0);
const CLIP_GROUND = { Idle_Loop: 1, Sword_Idle: 1, Jog_Fwd_Loop: 1, Sprint_Loop: 1, Jump_Land: 1, Punch_Jab: 1, Punch_Cross: 1, Sword_Attack: 1, Spell_Simple_Shoot: 1, Spell_Simple_Enter: 1, Hit_Chest: 1 };
const JW = { hips: 26, spine: 21, chest: 21, neck: 18, head: 17, ua: 28, fa: 30, h: 30, th: 26, sh: 28, ft: 30 }, JZ = { hips: 1.0, spine: 1.0, chest: 1.0, neck: 0.95, head: 0.95, ua: 0.92, fa: 0.9, h: 0.88, th: 1.0, sh: 1.0, ft: 0.95 };
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: '#0b0705', side: THREE.BackSide });
OUTLINE_MAT.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + normalize(normal) * 0.014;'); };
class Model {
  constructor(def) {
    this.def = def; this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.rig = new THREE.Group(); this.rig.rotation.y = PI; this.root.add(this.rig); this.pivot = new THREE.Group(); this.rig.add(this.pivot);
    this.flash = 0; this.spin = 0; this.runLean = 0; this.cur = ''; this.acts = {}; this.t = Math.random() * 10; this.ph = 0; this.ct = 0; this.speed = 1; this.once = false; this.variant = 0; this.hitSide = 1; this.vy = 0; this.look = 0; this.grounded = true;
    this.pose = null; this.poseName = ''; this.poseT = 0; this.poseOn = 0; this.isSword = false;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.03 }); this.matM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.55 });
    this.matG = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.0, emissive: new THREE.Color(LOOKS[def.id].glow), emissiveIntensity: 0.9 });
    const j = this.j = {}, mk = (n, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); j[n] = g; return g; }, b = LOOKS[def.id].b;
    mk('hips', this.pivot, 0, H0, 0); mk('spine', j.hips, 0, 0.06, 0); mk('chest', j.spine, 0, 0.1, 0); mk('neck', j.chest, 0, 0.44, 0); mk('head', j.neck, 0, 0.14, 0);
    mk('uaL', j.chest, -0.235 * b, 0.335, 0); mk('uaR', j.chest, 0.235 * b, 0.335, 0); mk('faL', j.uaL, 0, -0.3, 0); mk('faR', j.uaR, 0, -0.3, 0); mk('hL', j.faL, 0, -0.28, 0); mk('hR', j.faR, 0, -0.28, 0);
    mk('thL', j.hips, -0.1 * b, -0.02, 0); mk('thR', j.hips, 0.1 * b, -0.02, 0); mk('shL', j.thL, 0, -0.46, 0); mk('shR', j.thR, 0, -0.46, 0); mk('ftL', j.shL, 0, -0.44, 0); mk('ftR', j.shR, 0, -0.44, 0);
    const built = buildOrisha(def); for (const n in built.J) this.attach(j[n], built.J[n]);
    if (built.X.sword) { const g = new THREE.Group(); g.rotation.x = 0.55; g.position.set(0, -0.07, -0.03); j.hR.add(g); this.attach(g, built.X.sword); this.sword = g; }
    this.strands = built.strands.map((s) => new Strand(this, s));
    this.S = new Float32Array(NP); this.V = new Float32Array(NP); this.T = new Float32Array(NP); this.W = new Float32Array(NP); this.Z = new Float32Array(NP);
    for (const n of JN) { const base = n.replace(/[LR]$/, ''); for (let k = 0; k < 3; k++) { this.W[IX[n] + k] = JW[base]; this.Z[IX[n] + k] = JZ[base]; } }
    for (const k of [K_HY, K_PVX, K_PVZ, K_PVY, K_PVR, K_PZ]) { this.W[k] = 22; this.Z[k] = 1.0; }
    this.gy = 0; this.root.scale.setScalar(def.scale);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.55, fog: false }));
    this.blob.rotation.x = -PI / 2; this.blob.position.y = 0.04; this.blob.renderOrder = 2;
    this.play('Idle_Loop', { fade: 0 }); this.update(0.016); this.snap = false;
  }
  attach(parent, T) {
    for (const [k, mat] of [['c', this.mat], ['m', this.matM], ['g', this.matG]]) { if (T[k].empty) continue; const m = new THREE.Mesh(T[k].build(), mat); m.frustumCulled = false; m.castShadow = k !== 'g'; parent.add(m); if (k !== 'g') { const o = new THREE.Mesh(m.geometry, OUTLINE_MAT); o.frustumCulled = false; parent.add(o); } }
  }
  /* world position of a named point on the body (FX origins) */
  wp(name) {
    const map = { hand_l: ['hL', 0, -0.1, -0.03], hand_r: ['hR', 0, -0.1, -0.03], foot_l: ['ftL', 0, -0.07, -0.05], foot_r: ['ftR', 0, -0.07, -0.05], head: ['head', 0, 0, 0], pelvis: ['hips', 0, 0, 0], spine_03: ['chest', 0, 0.2, 0] }, e = map[name] || map.pelvis, jt = this.j[e[0]];
    jt.updateWorldMatrix(true, false); return jt.localToWorld(V3(e[1], e[2], e[3]));
  }
  play(name, o = {}) {
    const C = CLIPS[name]; if (!C) return; if (this.cur === name && !o.restart) return;
    this.cur = name; this.C = C; this.speed = o.speed || 1; this.once = !!o.once; this.variant = (o.start || 0) > 0 ? 1 : 0; this.hitSide = Math.random() < 0.5 ? -1 : 1;
    if (!this.acts[name]) this.acts[name] = { ts: 1, setEffectiveTimeScale(v) { this.ts = v; } };
    if (!C.loop || o.restart) this.ct = 0; if (o.fade === 0) this.snap = true;
  }
  setPose(name) {
    if (name) { if (this.poseName !== name || !this.poseOn) this.poseT = 0; this.pose = POSE_DEF[name]; this.poseName = name; this.poseOn = 1; } else { this.poseOn = 0; }
  }
  update(dt) {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.05); this.t += dt; this.poseT += dt; const C = this.C, ts = this.acts[this.cur] ? this.acts[this.cur].ts : 1, P = this.T;
    let u;
    if (C.loop) { this.ph += dt * PI * 2 * (C.freq || 1) * ts; u = this.ph; } else { this.ct += dt * this.speed; u = clamp(this.ct / C.len, 0, 1); }
    C.fn(P, u, this);
    if (this.poseOn && this.pose && !(this.cur === 'Sword_Attack' && this.poseName === 'overhead')) {
      const Q = _Q; Q.fill(0); this.pose.fn(Q, this.poseT, this); const w = sm01(this.poseT / 0.12);
      for (const n of this.pose.mask) { const i = IX[n]; for (let k = 0; k < 3; k++) P[i + k] = lerp(P[i + k], Q[i + k], w); }
      if (this.pose.extra) for (let k = 51; k < NP; k++) P[k] = lerp(P[k], Q[k], w);
    }
    // look at the opponent: neck + head lead, chest follows a little
    const lk = clamp(this.look, -1.2, 1.2); P[IX.neck + 1] += lk * 0.4; P[IX.head + 1] += lk * 0.35; P[IX.chest + 1] += lk * 0.12;
    P[K_PVX] += this.runLean * 0.3;
    // springs
    const S = this.S, V = this.V, W = this.W, Z = this.Z, boost = this.snap ? 99 : 1, k0 = C.stiff || 1;
    if (this.snap) { for (let i = 0; i < NP; i++) { S[i] = P[i]; V[i] = 0; } } else {
      const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
      for (let q = 0; q < steps; q++) for (let i = 0; i < NP; i++) { const om = W[i] * k0, a = om * om * (P[i] - S[i]) - 2 * Z[i] * om * V[i]; V[i] += a * h; S[i] += V[i] * h; }
    }
    const j = this.j; for (const n of JN) { const i = IX[n]; j[n].rotation.set(S[i], S[i + 1], S[i + 2]); }
    j.hips.position.y = H0 + S[K_HY]; this.pivot.rotation.set(S[K_PVX], S[K_PVR], S[K_PVZ]); this.pivot.position.set(0, S[K_PVY] + this.gy, S[K_PZ]);
    // plant the feet on the floor
    const sc = this.root.scale.y;
    if (this.grounded && CLIP_GROUND[this.cur] && !this.poseOn) {
      this.root.updateMatrixWorld(true); j.ftL.getWorldPosition(_gp); const yl = _gp.y; j.ftR.getWorldPosition(_gp); const yr = _gp.y, low = Math.min(yl, yr) - 0.1 * sc - this.root.position.y;
      this.gy = clamp(this.gy - low / sc, -0.16, 0.16);
    } else this.gy = damp(this.gy, 0, 12, dt);
    this.pivot.position.y = S[K_PVY] + this.gy; this.root.rotation.x = this.runLean * 0.7;
    this.root.updateMatrixWorld(true);
    if (this.strands.length) for (const s of this.strands) s.update(dt, this);
    this.snap = false;
    if (this.flash > 0) { this.flash -= dt; const k = Math.max(0, this.flash) * 3.2; this.mat.emissive.setRGB(k, k * 0.9, k * 0.8); this.matM.emissive.copy(this.mat.emissive); }
  }
  dispose() { this.root.parent && this.root.parent.remove(this.root); this.blob.parent && this.blob.parent.remove(this.blob); }
}
let _blob = null;
function blobTex() {
  if (_blob) return _blob;
  _blob = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }, false);
  return _blob;
}
