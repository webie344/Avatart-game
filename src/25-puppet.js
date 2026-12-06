/* =====================================================================================
   PUPPET KIT: merged vertex-coloured primitives (no GLB, no skinning), shared by every fighter.
   Each fighter body is ~25 merged meshes on a joint hierarchy, animated procedurally.
   ===================================================================================== */
const PI = Math.PI;
const shade = (c, f) => { const k = new THREE.Color(c); k.multiplyScalar(f); return k; };
const mixc = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const _m4 = new THREE.Matrix4(), _qq = new THREE.Quaternion(), _ee = new THREE.Euler(), _ss = new THREE.Vector3(), _pp = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _vv = new THREE.Vector3(), _cc = new THREE.Color();
const GCACHE = {};
function prim(kind, a = 0, b = 0) {
  const k = kind + '|' + a + '|' + b; if (GCACHE[k]) return GCACHE[k]; let g;
  if (kind === 's') g = new THREE.SphereGeometry(1, 22, 15);
  else if (kind === 'h') g = new THREE.SphereGeometry(1, 22, 12, 0, PI * 2, 0, a);
  else if (kind === 'b') g = new THREE.BoxGeometry(1, 1, 1);
  else if (kind === 'y') g = new THREE.CylinderGeometry(1, 1, 1, 22, 1);
  else if (kind === 'f') g = new THREE.CylinderGeometry(1, a, 1, 22, 1);           // frustum: top radius 1, bottom radius a
  else if (kind === 'k') g = new THREE.ConeGeometry(1, 1, 12, 1);
  else if (kind === 't') g = new THREE.TorusGeometry(1, a || 0.12, 8, 28);
  else g = new THREE.CapsuleGeometry(a, b, 6, 18);                                   // 'c'
  return (GCACHE[k] = g);
}
class PB {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.v = 0; }
  add(g, col, x, y, z, sx, sy, sz, rot) {
    _ee.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0); _qq.setFromEuler(_ee); _pp.set(x, y, z); _ss.set(sx, sy, sz); _m4.compose(_pp, _qq, _ss); _n3.getNormalMatrix(_m4); _cc.set(col);
    const pa = g.attributes.position, na = g.attributes.normal, n = pa.count;
    for (let k = 0; k < n; k++) { _vv.fromBufferAttribute(pa, k).applyMatrix4(_m4); this.p.push(_vv.x, _vv.y, _vv.z); _vv.fromBufferAttribute(na, k).applyMatrix3(_n3).normalize(); this.n.push(_vv.x, _vv.y, _vv.z); this.c.push(_cc.r, _cc.g, _cc.b); }
    const ix = g.index; if (ix) for (let k = 0; k < ix.count; k++) this.i.push(ix.getX(k) + this.v); else for (let k = 0; k < n; k++) this.i.push(k + this.v);
    this.v += n; return this;
  }
  E(col, x, y, z, rx, ry, rz, rot) { return this.add(prim('s'), col, x, y, z, rx, ry, rz, rot); }
  S(col, x, y, z, rx, ry, rz, th, rot) { return this.add(prim('h', th), col, x, y, z, rx, ry, rz, rot); }
  B(col, x, y, z, sx, sy, sz, rot) { return this.add(prim('b'), col, x, y, z, sx, sy, sz, rot); }
  Y(col, x, y, z, rx, h, rz, rot) { return this.add(prim('y'), col, x, y, z, rx, h, rz == null ? rx : rz, rot); }
  F(col, x, y, z, rTop, rBot, h, rz, rot) { return this.add(prim('f', +(rBot / rTop).toFixed(3)), col, x, y, z, rTop, h, rz == null ? rTop : rz * (1), rot); }
  K(col, x, y, z, r, h, rot) { return this.add(prim('k'), col, x, y, z, r, h, r, rot); }
  T(col, x, y, z, rx, ry, rz, tube, rot) { return this.add(prim('t', tube), col, x, y, z, rx, ry, rz, rot); }
  C(col, x, y, z, r, len, sx = 1, sz = 1, rot) { return this.add(prim('c', r, len), col, x, y, z, sx, 1, sz, rot); }
  get empty() { return this.v === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.v > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
/* a joint's geometry comes in three flavours: cloth/skin (c), polished metal (m) and self-lit accents (g) */
class Trio { constructor() { this.c = new PB(); this.m = new PB(); this.g = new PB(); } }
