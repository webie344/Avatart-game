/* ============ volumetric tornado / fire column ============
   A funnel is a few nested, open, high-resolution surfaces drawn with a procedural shader (no textures):
   - the surface wobbles and sways (vertex noise) so the silhouette is ragged and alive, never a clean cone
   - swirling, vertically stretched fbm noise gives wispy streaks that spiral up the funnel
   - the edge fades by viewing angle, the base flares into a dust skirt, the top spreads into the storm cloud
   mode 0 = wind (grey-white, normal blending), 1 = fire (hot ramp, additive), 2 = ground dust ring.
   The GLSL and funnelArrays() above the marker line are plain JS (no THREE), so they can be tested standalone. */
const VORTEX_NOISE = `
float vh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vh(i), vh(i + vec2(1.0, 0.0)), f.x), mix(vh(i + vec2(0.0, 1.0)), vh(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;
const VORTEX_VS = `
uniform float uT; uniform float uSeed; uniform float uSpin; uniform float uTw; uniform float uMode; uniform float uRag;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
` + VORTEX_NOISE + `
void main() {
  vUv = uv; float t = uv.y; float ang = uv.x * 6.2831853;
  vec3 p = position;
  if (uMode < 1.5) {
    float a2 = ang + t * uTw + uT * uSpin;
    vec2 d = vec2(cos(a2), sin(a2));
    float n = vn(d * 2.2 + vec2(t * 3.5 - uT * 0.35, uSeed)) - 0.5;           // ragged, travelling silhouette
    float k = 1.0 + uRag * n * (0.35 + t);
    p.xz *= k;
    float sw = sin(t * 3.1 + uT * 1.7 + uSeed) * 0.10 + sin(t * 6.3 - uT * 2.3) * 0.04;     // the funnel snakes
    p.x += sw * length(position.xz) * 1.4 * t; p.z += cos(t * 2.7 + uT * 1.3 + uSeed) * 0.07 * t * length(position.xz) * 1.4;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const VORTEX_FS = `
precision highp float;
uniform float uT; uniform float uSeed; uniform float uSpin; uniform float uTw; uniform float uMode; uniform float uOp; uniform float uRise; uniform vec3 uCol;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
` + VORTEX_NOISE + `
void main() {
  float t = vUv.y; float ang = vUv.x * 6.2831853;
  if (uMode > 1.5) { // ground dust ring: swirling noise on a flat disc, thin at the centre and the rim
    vec2 q = vUv - 0.5; float r = length(q) * 2.0; float a = atan(q.y, q.x) + uT * uSpin + r * 2.5;
    vec2 d = vec2(cos(a), sin(a)) * (1.5 + r * 2.0);
    float n = fbm(d + vec2(r * 3.0 - uT * 0.5, uSeed)); float ring = smoothstep(0.08, 0.3, r) * smoothstep(1.0, 0.55, r);
    float al = smoothstep(0.3, 0.75, n) * ring;
    gl_FragColor = vec4(mix(uCol * 0.62, uCol, n), al * uOp); return;
  }
  float a2 = ang + t * uTw + uT * uSpin;
  vec2 d = vec2(cos(a2), sin(a2));
  float n1 = fbm(d * 3.0 + vec2(t * 2.0 - uT * uRise, uSeed));                 // long streaks climbing the funnel
  float n2 = fbm(d * 7.5 + vec2(t * 5.5 - uT * uRise * 1.7, uSeed + 9.0));      // finer wisps
  float dens = n1 * 0.62 + n2 * 0.48;
  vec3 N = normalize(vN); float fres = abs(dot(N, normalize(vV)));
  float edge = pow(fres, 0.62);
  if (uMode < 0.5) { // ---- wind
    float vert = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.8, t);
    float al = smoothstep(0.16, 0.56, dens) * (0.35 + 0.65 * edge) * vert;
    float dust = (1.0 - smoothstep(0.0, 0.4, t)) * 0.65;                          // darker, dirtier at the foot
    float lit = 0.62 + 0.38 * dot(N, normalize(vec3(0.35, 0.55, 0.75)));
    vec3 col = mix(vec3(0.30, 0.33, 0.38), vec3(0.95, 0.975, 1.0), smoothstep(0.30, 0.95, n1 * 0.75 + n2 * 0.45));
    col = mix(col, vec3(0.5, 0.45, 0.38), dust) * lit;
    gl_FragColor = vec4(col, al * uOp);
  } else { // ---- fire column
    float vert = smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.55, t);
    float heat = clamp(dens * 0.95 + (1.0 - t) * 0.2 - 0.12 + 0.18 * edge, 0.0, 1.0);
    float al = smoothstep(0.30, 0.70, dens + (1.0 - t) * 0.12) * (0.4 + 0.6 * edge) * vert;
    vec3 c1 = vec3(0.55, 0.06, 0.02), c2 = vec3(1.0, 0.42, 0.06), c3 = vec3(1.0, 0.86, 0.42), c4 = vec3(1.0, 0.98, 0.85);
    vec3 col = heat < 0.45 ? mix(c1, c2, heat / 0.45) : (heat < 0.85 ? mix(c2, c3, (heat - 0.45) / 0.4) : mix(c3, c4, (heat - 0.85) / 0.15));
    gl_FragColor = vec4(col * uCol, al * uOp);
  }
}`;
/* funnel surface as raw arrays. kind 0: tornado profile (thin rope at the foot, flared skirt, wide cloudy top); kind 1: fire column (full body, rounded, tapering tip) */
function funnelArrays(r, h, kind, segs, rings) {
  const pos = [], nrm = [], uvs = [], idx = [], prof = (t) => (kind === 1 ? r * (0.62 + 0.38 * Math.sin(Math.min(1, t * 2.2) * Math.PI / 2)) * (1 - 0.4 * t * t) : r * (0.1 + 0.9 * Math.pow(t, 1.75) + 0.3 * Math.exp(-t * 20)));
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, rr = prof(t), e = 0.002, dr = (prof(Math.min(1, t + e)) - prof(Math.max(0, t - e))) / ((Math.min(1, t + e) - Math.max(0, t - e)) * h);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nl = Math.hypot(1, dr);
      pos.push(c * rr, t * h, s * rr); nrm.push(c / nl, -dr / nl, s / nl); uvs.push(i / segs, t);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + segs + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  return { pos, nrm, uvs, idx };
}
/* --- three bindings --- */
function vortexMat(mode, o) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: o.t0 || 0 }, uSeed: { value: o.seed || 0 }, uSpin: { value: o.spin || 1 }, uTw: { value: o.tw == null ? 5 : o.tw }, uMode: { value: mode }, uOp: { value: o.op == null ? 1 : o.op }, uRise: { value: o.rise == null ? 0.7 : o.rise }, uCol: { value: new THREE.Color(o.col || '#ffffff') }, uRag: { value: o.rag == null ? 0.5 : o.rag } },
    vertexShader: VORTEX_VS, fragmentShader: VORTEX_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    blending: mode === 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  // fadeGroup() animates material.opacity; route it to the shader's opacity uniform
  Object.defineProperty(m, 'opacity', { get() { return this.uniforms.uOp.value; }, set(v) { if (this.uniforms) this.uniforms.uOp.value = v; }, configurable: true });
  return m;
}
const _vgeo = {};
function vortexGeo(kind) {
  if (_vgeo[kind]) return _vgeo[kind]; const a = funnelArrays(1, 1, kind, 56, 34), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(a.nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uvs, 2)); g.setIndex(a.idx);
  return (_vgeo[kind] = g);
}
/* r = radius at the top, h = height, levels = how dense (more nested layers), op = overall opacity (0.3-0.4 typical), col given = fire column */
function makeVortex(r, h, levels, op, col) {
  const g = new THREE.Group(), fire = !!col, o = op || 0.3, L = fire ? 3 : Math.min(4, Math.max(2, Math.round(levels / 1.6)));
  const lay = fire ? [[1.0, 1.0, 0.9], [0.72, 1.7, 1.0], [0.42, 2.6, 1.0]] : [[1.0, 1.0, 0.85], [0.74, 1.5, 0.8], [0.5, 2.2, 0.9], [0.3, 3.1, 1.0]];
  for (let i = 0; i < L; i++) {
    const [sc, spin, k] = lay[i], m = new THREE.Mesh(vortexGeo(fire ? 1 : 0), vortexMat(fire ? 1 : 0, { seed: i * 7.3, spin: spin * (i % 2 ? -1 : 1) * 0.7 + (i % 2 ? 0 : 0), tw: fire ? 3 : 5 + i * 1.4, op: Math.min(1, o * 2.6 * k), col: fire ? '#ffffff' : '#ffffff', rise: fire ? 2.4 : 0.7, rag: fire ? 0.18 : 0.55, t0: i * 3.1 }));
    m.scale.set(r * sc, h, r * sc); m.frustumCulled = false; m.renderOrder = 2 + i; g.add(m);
  }
  if (!fire) { // dust skirt on the ground
    const d = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), vortexMat(2, { seed: 3, spin: 1.4, op: Math.min(1, o * 2.2), col: '#b8a68a' })); d.rotation.x = -Math.PI / 2; d.position.y = 0.06; d.scale.set(r * 2.6, r * 2.6, 1); d.frustumCulled = false; d.renderOrder = 1; g.add(d);
  }
  return g;
}
function spinVortex(g, dt, sp) { g.traverse((o) => { const m = o.material; if (m && m.uniforms && m.uniforms.uT) m.uniforms.uT.value += dt * sp / 7; }); }
