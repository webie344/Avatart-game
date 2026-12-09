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
    } else if (an === 'boxing') { // 4-punch flurry: jab, cross, hook, heavy finisher. Peaks match boxing() in 40-combat.js (0.34 0.54 0.80 1.20 s of 1.7 s)
      guard(); const tt = u * 1.7, TP = [0.34, 0.54, 0.8, 1.2], ex = (n) => seg(tt, TP[n] - 0.11, TP[n]) * (1 - seg(tt, TP[n] + 0.03, TP[n] + 0.22));
      const a0 = ex(0), a1 = ex(1), a2 = ex(2), a3 = ex(3), any = Math.max(a0, a1, a2, a3), push = seg(tt, 0.1, 0.34) * (1 - seg(tt, 1.2, 1.65));
      T[K_HY] -= 0.1 * push + 0.12 * a3; add('spine', 0.1 * push + 0.12 * a1 + 0.3 * a3, 0, 0); set('neck', -0.1 - 0.15 * any, 0.1, 0);
      // 1 jab (left, straight)
      add('uaL', -0.5 * a0, 0, 0.05 * a0); set('faL', lerp(-1.9, -0.1, a0), 0, 0); add('chest', 0, -0.35 * a0, 0); add('hips', 0.04 * a0, -0.2 * a0, 0);
      // 2 cross (right, full hip + shoulder rotation)
      add('uaR', -0.75 * a1, 0, -0.1 * a1); set('faR', lerp(T[IX.faR], -0.08, a1), 0, 0); add('chest', 0.05 * a1, 0.9 * a1, 0); add('hips', 0, 0.75 * a1, 0); add('spine', 0, 0.3 * a1, 0); add('thR', -0.35 * a1, 0, 0.1 * a1);
      // 3 hook (left, elbow out and swinging round)
      add('uaL', -0.35 * a2, 0, -1.15 * a2); set('faL', lerp(T[IX.faL], -1.55, a2), 0, 0); add('chest', 0, -0.8 * a2, 0); add('hips', 0, -0.35 * a2, 0); add('spine', 0, -0.3 * a2, 0);
      // 4 finisher (right overhand, lunging step, left hand drawn back)
      add('uaR', -0.95 * a3, 0, -0.2 * a3); set('faR', lerp(T[IX.faR], -0.05, a3), 0, 0); add('chest', 0.1 * a3, 1.0 * a3, 0); add('hips', 0.1 * a3, 0.8 * a3, 0); add('spine', 0, 0.35 * a3, 0);
      add('thL', -0.75 * a3, 0, -0.1 * a3); add('shL', 0.7 * a3, 0, 0); add('thR', 0.4 * a3, 0, 0); add('shR', 0.2 * a3, 0, 0); add('uaL', 0.45 * a3, 0, -0.1 * a3); set('faL', lerp(T[IX.faL], -1.5, a3), 0, 0);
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
    } else if (an === 'mantle') { // vault: planted hand, hips thrown high, legs swing over to the side
      const sw = Math.sin(t * 7) * 0.1; T[K_HY] = -0.05; set('hips', 0.15, 0, 0.35); set('spine', 0.9, 0, -0.25); set('chest', 0.3, 0.3, -0.2); set('neck', -0.7, 0, 0);
      set('uaL', -2.4, 0, -0.25); set('faL', -0.2, 0, 0); set('uaR', -1.7 + sw, 0, 0.6); set('faR', -0.4, 0, 0);
      set('thL', -1.5, 0, -0.45); set('shL', 1.7, 0, 0); set('ftL', -0.3, 0, 0); set('thR', -0.6, 0, 0.8); set('shR', 0.6, 0, 0); set('ftR', 0.3, 0, 0);
    } else if (an === 'surf') {
      T[K_HY] = -0.28; set('hips', 0.05, 0.5, 0); set('spine', 0.2, -0.4, 0); set('chest', 0.1, -0.3, 0);
      set('uaL', -0.6, 0, -1.1); set('uaR', -0.3, 0, 1.2); set('faL', -0.3, 0, 0); set('faR', -0.3, 0, 0);
      set('thL', -0.9, 0, -0.35); set('shL', 1.5, 0, 0); set('ftL', -0.5, 0, 0); set('thR', 0.2, 0, 0.35); set('shR', 0.9, 0, 0); set('ftR', -0.5, 0, 0);
    } else if (an === 'fly') { // airbender flight: standing UPRIGHT on a cushion of air (never horizontal). Leans a little into climbs/dives, arms flowing out, toes pointed, one knee softly bent
      const pv = clamp(-(st.vy || 0) * 0.02, -0.3, 0.3), sw = Math.sin(t * 2.3), sw2 = Math.sin(t * 1.7 + 1);
      T[K_HY] = -0.04 + 0.012 * sw; set('hips', 0.1 + pv * 0.6, 0.12, 0.03 * sw); set('spine', 0.08 + pv * 0.5, -0.1, 0); set('chest', 0.05 + pv * 0.3, -0.08, 0); set('neck', -0.08 - pv * 0.5, 0.05, 0); set('head', 0, 0, 0);
      set('uaL', -0.55 + 0.1 * sw, 0, -1.0 + 0.06 * sw2); set('faL', -0.45, 0, 0); set('uaR', -0.35 - 0.1 * sw, 0, 1.0 - 0.06 * sw2); set('faR', -0.55, 0, 0);
      set('thL', -0.32, 0, -0.07); set('shL', 0.55, 0, 0); set('ftL', 0.75, 0, 0); set('thR', 0.12, 0, 0.07); set('shR', 0.3, 0, 0); set('ftR', 0.75, 0, 0);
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
    if (an === 'run' || an === 'guard' || an === 'air' || an === 'glide' || an === 'surf') { const ln = clamp((st.lean || 0) * TUNE.lean, -0.6, 0.7), bk = clamp((st.bank || 0) * TUNE.lean, -0.6, 0.6); add('spine', ln * 0.55, 0, -bk * 0.5); add('chest', ln * 0.3, 0, -bk * 0.3); add('hips', 0, 0, bk * 0.25); add('neck', -ln * 0.3, 0, bk * 0.2); }
  }

  update(dt, st) {
    dt = Math.min(dt, 0.033); this.t += dt; if (st.anim === 'run') this.ph += dt * (4 + st.spd * 8.5) * TUNE.stride;
    this.setPose(st);
    const fast = ['punch', 'kick', 'throw', 'slam', 'dash', 'jet', 'surf', 'spin', 'push', 'airkick', 'charge', 'sweep', 'skystrike', 'lunge', 'highkick', 'slide', 'crescent', 'boxing', 'fly'].indexOf(st.anim) >= 0;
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
    const f = Math.min(1.5, Math.max(0, this.flash) * 9); for (const m of this.mats) m.emissive.setRGB(f, f, f * 0.95); // white-out flash on hit (reference)
    this.tumble.rotation.set((st.tumX || 0) + (st.flipX || 0), 0, st.flipZ || 0); this.tumble.position.y = 0.95 - 0.73 * (st.lie || 0);
    // plant the feet: keep the lowest boot on the floor so legs never sink in (walking, standing, landing, crouching)
    const pinOk = st.grounded && !st.flipX && !st.flipZ && !((st.lie || 0) > 0.05) && !st.tumX; this.body.position.y = -0.95 + this.pin;
    if (pinOk) { const a = this.wp('ftL'), b = this.wp('ftR'); let low = Math.min(a.y, b.y) - this.root.position.y; if (!isFinite(low)) low = 0.085; this.pin = clamp(this.pin + (0.085 - low), -0.4, 0.3); } else this.pin = damp(this.pin, 0, 10, dt);
    this.body.position.y = -0.95 + this.pin;
    this.blob.visible = (st.lie || 0) < 0.5 && !st.flipX && !st.flipZ; this.root.updateMatrixWorld(true);
    if (dt > 0) this.clothStep(dt);
  }
}
