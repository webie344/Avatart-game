/* ============ REMY: a real Mixamo character, driven by the procedural rig (retargeted) and by real Mixamo clips ============
   The old procedural body still runs invisibly underneath: its joints give us the pose for every move in the game.
   Each frame its joint directions are copied onto Remy's bones (direction retargeting for the limbs, delta rotations for the spine),
   then any real Mixamo clip that exists for the current move (REMY_MAP) is blended over the top.
   Assets live in assets/remy (made from the user's Mixamo FBX files by fbxtool). If they fail to load the game falls back to the old body. */
const REMY = { data: null, bin: null, clips: {}, tex: {}, ok: false };
const REMY_BASE = 'assets/remy/';
const REMY_CLIPS = ['roll', 'swing', 'jumpdown', 'run', 'legsweep', 'uppercut', 'zombie', 'runjump', 'downward'];
/* which game move plays which real clip (extend this table as more Mixamo clips are added) */
const REMY_MAP = { dash: 'roll', crouch: 'jumpdown', run: 'run', air: 'runjump', slam: 'downward', highkick: 'legsweep', sweep: ['legsweep', 'legsweep', 'swing'], lunge: ['zombie', 'uppercut'] };
const REMY_LOOP = { run: 1 }, REMY_NOY = { runjump: 1 }; // run follows the stride phase; the jump clip must not drive hip height (physics does)
function remyClipFor(st) { let c = REMY_MAP[st.anim]; if (Array.isArray(c)) c = c[st.i | 0] || c[0]; return c; }
function loadRemy() {
  const jf = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  return Promise.all([jf(REMY_BASE + 'remy.json'), fetch(REMY_BASE + 'remy.bin').then((r) => { if (!r.ok) throw new Error('remy.bin'); return r.arrayBuffer(); })]).then(([d, b]) => {
    REMY.data = d; REMY.bin = b; const tl = new THREE.TextureLoader();
    const jobs = d.meshes.filter((m) => m.tex).map((m) => new Promise((res) => tl.load(REMY_BASE + m.tex, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; REMY.tex[m.name] = t; res(); }, undefined, () => res())));
    const cj = REMY_CLIPS.map((n) => jf(REMY_BASE + 'clips/' + n + '.json').then((c) => { REMY.clips[n] = c; }).catch(() => {}));
    return Promise.all(jobs.concat(cj));
  }).then(() => { REMY.ok = true; }).catch((e) => { console.warn('Remy not loaded, using the built-in body', e); REMY.ok = false; });
}
function makeAvatar(look) { if (REMY.ok) { try { return new RemyAvatar(look); } catch (e) { console.error(e); } } return new Avatar(look); }

const _rq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0].map(() => new THREE.Quaternion()), _rv = [0, 0, 0, 0, 0].map(() => new THREE.Vector3()), _rDown = new THREE.Vector3(0, -1, 0);
class RemyAvatar {
  constructor(look) {
    this.look = look; this.root = new THREE.Group(); this.proc = new Avatar(look); this.flash = 0; this.snap = false; this.mats = [];
    const D = REMY.data, bin = REMY.bin, nb = D.bones.length; this.nb = nb;
    // skeleton
    this.bones = D.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.set(b.t[0], b.t[1], b.t[2]); o.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]); return o; });
    D.bones.forEach((b, i) => { if (b.p >= 0) this.bones[b.p].add(this.bones[i]); else this.root.add(this.bones[i]); });
    this.root.updateMatrixWorld(true);
    const inv = D.inv.map((a) => new THREE.Matrix4().fromArray(a)); this.skel = new THREE.Skeleton(this.bones, inv);
    this.ix = {}; D.bones.forEach((b, i) => { this.ix[b.n] = i; });
    // bind data (root space)
    this.QB = []; this.PB = []; this.LQ = D.bones.map((b) => new THREE.Quaternion(b.q[0], b.q[1], b.q[2], b.q[3]));
    for (let i = 0; i < nb; i++) { const m = inv[i].clone().invert(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); this.PB.push(p); this.QB.push(q); }
    this.W = D.bones.map(() => new THREE.Quaternion()); this.set = new Uint8Array(nb); this.RL = D.bones.map(() => new THREE.Quaternion());
    // proc side L sits at -x; Remy's Left bones may be on either side
    this.sideOf = { L: this.PB[this.ix.LeftUpLeg].x < 0 ? 'Left' : 'Right', R: this.PB[this.ix.LeftUpLeg].x < 0 ? 'Right' : 'Left' };
    const dir = (a, b) => this.PB[this.ix[b]].clone().sub(this.PB[this.ix[a]]).normalize(); this.dB = {};
    for (const r of ['Left', 'Right']) { this.dB[r + 'Arm'] = dir(r + 'Arm', r + 'ForeArm'); this.dB[r + 'ForeArm'] = dir(r + 'ForeArm', r + 'Hand'); this.dB[r + 'UpLeg'] = dir(r + 'UpLeg', r + 'Leg'); this.dB[r + 'Leg'] = dir(r + 'Leg', r + 'Foot'); }
    this.hipOff = this.PB[this.ix.Hips].y - 0.94; this.ankleH = Math.min(this.PB[this.ix.LeftFoot].y, this.PB[this.ix.RightFoot].y); this.toeH = this.PB[this.ix.LeftToeBase].y;
    // fists: curl every finger toward the palm (palms face down in the T-pose)
    this.curl = D.bones.map(() => new THREE.Quaternion());
    const FING = { Index: [1.15, 1.35, 1.0], Middle: [1.2, 1.4, 1.0], Ring: [1.25, 1.4, 1.0], Pinky: [1.3, 1.4, 1.0], Thumb: [1.0, 1.0, 0.8] };
    for (const r of ['Left', 'Right']) for (const f in FING) for (let k = 1; k <= 3; k++) {
      const n = r + 'Hand' + f + k, nx = r + 'Hand' + f + (k + 1); if (this.ix[n] == null || this.ix[nx] == null) continue;
      const i = this.ix[n], d = dir(n, nx);
      // fingers curl straight down into the palm; the thumb folds ACROSS the palm toward the pinky side (down + pinky direction)
      let tgt = _rDown;
      if (f === 'Thumb') { const pk = dir(r + 'HandIndex1', r + 'HandPinky1'), mf = dir(r + 'Hand', r + 'HandMiddle1'); pk.addScaledVector(mf, -pk.dot(mf)).normalize(); tgt = new THREE.Vector3().addScaledVector(_rDown, 0.55).addScaledVector(pk, 0.85).normalize(); }
      const ax = new THREE.Vector3().crossVectors(d, tgt).normalize().applyQuaternion(this.QB[i].clone().invert());
      this.curl[i].setFromAxisAngle(ax, FING[f][k - 1]);
    }
    // meshes
    const tintOf = (name) => {
      const c = new THREE.Color(0xffffff);
      if (name === 'Tops') { if (look.bare) { c.set(look.skin).multiplyScalar(1.05); } else c.set(look.shirt || look.pants).multiplyScalar(1.7); } else if (name === 'Bottoms') c.set(look.pants).multiplyScalar(1.7); else if (name === 'Shoes') { if (look.bare) c.set(look.skin).multiplyScalar(1.05); else c.set(look.boot || '#222222').multiplyScalar(1.7); }
      else if (name === 'Body' && D.meanSkin) { const mn = new THREE.Color().setRGB(D.meanSkin[0], D.meanSkin[1], D.meanSkin[2], THREE.SRGBColorSpace), sk = new THREE.Color(look.skin); c.setRGB(clamp(sk.r / mn.r, 0.35, 2.2), clamp(sk.g / mn.g, 0.35, 2.2), clamp(sk.b / mn.b, 0.35, 2.2)); }
      else if (name === 'Eyelashes') c.set(0x080605); else if (name === 'Hair') c.setRGB(0.42, 0.4, 0.4);
      return c;
    };
    const outM = new THREE.MeshBasicMaterial({ color: 0x140e0a, side: THREE.BackSide });
    this.meshes = [];
    for (const m of D.meshes) {
      const g = new THREE.BufferGeometry(), n = m.n, sw8 = new Uint8Array(bin, m.sw, n * 4), si8 = new Uint8Array(bin, m.si, n * 4), swf = new Float32Array(n * 4), si16 = new Uint16Array(n * 4);
      for (let k = 0; k < n * 4; k++) { swf[k] = sw8[k] / 255; si16[k] = si8[k]; }
      const pos = new Float32Array(bin, m.pos, n * 3);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bin, m.nrm, n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, m.uv, n * 2), 2));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si16, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(swf, 4)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, m.idx, m.ni), 1));
      const opt = { color: tintOf(m.name), gradientMap: gradTex(), emissive: new THREE.Color(0x000000) }; if (REMY.tex[m.name] && !(look.bare && (m.name === 'Tops' || m.name === 'Shoes'))) opt.map = REMY.tex[m.name];
      if (m.name === 'Hair') { opt.alphaTest = 0.4; opt.side = THREE.DoubleSide; }
      const mat = new THREE.MeshToonMaterial(opt); this.mats.push(mat);
      const sm = new THREE.SkinnedMesh(g, mat); sm.frustumCulled = false; sm.castShadow = true; sm.name = m.name; this.root.add(sm); sm.bind(this.skel, new THREE.Matrix4()); this.meshes.push(sm);
      if (!/Hair|Eyes|Eyelashes/.test(m.name)) {
        const og = g.clone(), po = new Float32Array(pos.length), nr = g.attributes.normal.array; for (let k = 0; k < pos.length; k++) po[k] = pos[k] + nr[k] * 0.0065; og.setAttribute('position', new THREE.BufferAttribute(po, 3));
        const o = new THREE.SkinnedMesh(og, outM); o.frustumCulled = false; this.root.add(o); o.bind(this.skel, new THREE.Matrix4()); o.userData.of = sm; this.meshes.push(o);
      }
    }
    this.cn = null; this.ct = 0; this.bw = 0; this.pin = 0; this.lowAvg = 0;
    // sole probes: heel / ball / toe-tip points taken from the real shoe mesh (stored in bone space), so the foot pin uses the true bottom of the shoe
    this.soles = [];
    { const sh = D.meshes.find((m) => m.name === 'Shoes');
      if (sh) {
        const n = sh.n, sp = new Float32Array(bin, sh.pos, n * 3), sw = new Uint8Array(bin, sh.sw, n * 4), si = new Uint8Array(bin, sh.si, n * 4); let minY = 1e9;
        for (let k = 0; k < n; k++) minY = Math.min(minY, sp[k * 3 + 1]);
        for (const side of [1, -1]) {
          const sole = []; let hz = 1e9, tz = -1e9;
          for (let k = 0; k < n; k++) if (sp[k * 3 + 1] < minY + 0.02 && sp[k * 3] * side > 0) { sole.push(k); hz = Math.min(hz, sp[k * 3 + 2]); tz = Math.max(tz, sp[k * 3 + 2]); }
          if (!sole.length) continue;
          const near = (zt) => { let b = sole[0]; for (const k of sole) if (Math.abs(sp[k * 3 + 2] - zt) < Math.abs(sp[b * 3 + 2] - zt)) b = k; return b; };
          for (const k of [near(hz), near(hz + (tz - hz) * 0.7), near(tz)]) {
            let bi = si[k * 4], bw = sw[k * 4]; for (let j = 1; j < 4; j++) if (sw[k * 4 + j] > bw) { bw = sw[k * 4 + j]; bi = si[k * 4 + j]; }
            this.soles.push({ bi, lp: new THREE.Vector3(sp[k * 3], sp[k * 3 + 1], sp[k * 3 + 2]).applyMatrix4(inv[bi]), y0: sp[k * 3 + 1] });
          }
        }
      } }
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; this.root.add(blob); this.blob = blob;
  }
  /* world position of a game joint name (hL, hR, ftL, ftR, head ...) */
  wp(name) { const v = this.proc.wp(name); const o = new THREE.Vector3(v.x, v.y, v.z).applyMatrix4(this.root.matrixWorld); return o; }
  update(dt, st) {
    const P = this.proc, J = P.J, ix = this.ix, W = this.W, QB = this.QB, set = this.set, nb = this.nb, D = REMY.data;
    if (this.snap) { P.snap = true; this.snap = false; }
    P.update(dt, st); set.fill(0);
    const [t1, t2, dS, dC, dQ, rU, rF] = _rq, [v1, v2, v3, dU, dF] = _rv, put = (i, q) => { W[i].copy(q); set[i] = 1; };
    // spine chain: world deltas of the procedural joints applied on top of Remy's bind orientation
    J.hips.getWorldQuaternion(dQ); put(ix.Hips, t1.copy(dQ).multiply(QB[ix.Hips]));
    J.spine.getWorldQuaternion(dS); J.chest.getWorldQuaternion(dC);
    put(ix.Spine, t1.copy(dS).multiply(QB[ix.Spine]));
    t2.copy(dS).invert().multiply(dC); t1.identity().slerp(t2, 0.5); t1.premultiply(dS); put(ix.Spine1, t1.multiply(QB[ix.Spine1]));
    put(ix.Spine2, t1.copy(dC).multiply(QB[ix.Spine2]));
    J.neck.getWorldQuaternion(dQ); put(ix.Neck, t1.copy(dQ).multiply(QB[ix.Neck])); J.head.getWorldQuaternion(dQ); put(ix.Head, t1.copy(dQ).multiply(QB[ix.Head]));
    // limbs: aim each Remy bone along the direction of the matching procedural bone
    for (const s of ['L', 'R']) {
      const r = this.sideOf[s], aim = (bone, from, to, scale) => { J[from].getWorldPosition(v1); J[to].getWorldPosition(v2); dU.subVectors(v2, v1).normalize(); rU.setFromUnitVectors(this.dB[r + bone], dU); put(ix[r + bone], t1.copy(rU).multiply(QB[ix[r + bone]])); return rU; };
      aim('Arm', 'ua' + s, 'fa' + s); const rf = aim('ForeArm', 'fa' + s, 'h' + s); put(ix[r + 'Hand'], t1.copy(rf).multiply(QB[ix[r + 'Hand']]));
      aim('UpLeg', 'th' + s, 'sh' + s); aim('Leg', 'sh' + s, 'ft' + s);
      J['ft' + s].getWorldQuaternion(dQ); put(ix[r + 'Foot'], t1.copy(dQ).multiply(QB[ix[r + 'Foot']]));
    }
    // world quats -> local quats (bones we did not drive keep their bind pose relative to their parent)
    for (let i = 0; i < nb; i++) {
      const p = D.bones[i].p;
      if (!set[i]) { W[i].copy(p >= 0 ? W[p] : t1.identity()).multiply(t2.copy(this.LQ[i]).multiply(this.curl[i])); }
      this.RL[i].copy(p >= 0 ? t1.copy(W[p]).invert() : t1.identity()).multiply(W[i]);
    }
    J.hips.getWorldPosition(v3); const hx = v3.x, hy = v3.y + this.hipOff, hz = v3.z;
    // real clip override
    const cname = remyClipFor(st), clip = cname && REMY.clips[cname];
    if (clip) { if (this.cn !== cname) { this.cn = cname; this.ct = 0; } this.ct += dt; this.bw = Math.min(1, this.bw + dt * 14); } else this.bw = Math.max(0, this.bw - dt * 8);
    let hyC = hy;
    if (this.bw > 0 && this.cn) {
      const c = REMY.clips[this.cn], prog = REMY_LOOP[this.cn] ? ((P.ph / TAU) % 1 + 1) % 1 : this.cn === 'runjump' ? 0.5 : st.u > 0 ? Math.min(1, st.u) : Math.min(1, this.ct / ((c.n - 1) / c.fps)), f = prog * (c.n - 1), f0 = Math.floor(f), f1 = Math.min(c.n - 1, f0 + 1), a = f - f0;
      for (const bn in c.rot) {
        const i = ix[bn], arr = c.rot[bn]; if (i == null) continue; t1.set(arr[f0 * 4], arr[f0 * 4 + 1], arr[f0 * 4 + 2], arr[f0 * 4 + 3]); t2.set(arr[f1 * 4], arr[f1 * 4 + 1], arr[f1 * 4 + 2], arr[f1 * 4 + 3]); t1.slerp(t2, a);
        const curl = this.curl[i]; if (curl.w !== 1) t1.multiply(curl); this.RL[i].slerp(t1, this.bw);
      }
      // clip hip height is only a small offset on top of physics: the roll/landing clips start 1.9-2.3 m up or dip to 0.12 m, which threw the body out of view
      const hp = REMY_NOY[this.cn] ? null : c.pos.Hips; if (hp) hyC = lerp(hy, hy + clamp(lerp(hp[f0 * 3 + 1], hp[f1 * 3 + 1], a) - 0.95, -0.5, 0.12), this.bw);
    }
    for (let i = 0; i < nb; i++) { const q = this.RL[i]; if (!(q.x === q.x && q.y === q.y && q.z === q.z && q.w === q.w)) q.copy(this.LQ[i]); this.bones[i].quaternion.copy(q); }
    const hb = this.bones[ix.Hips]; if (!isFinite(hx + hyC + hz)) { this.proc.snap = true; return; } hb.position.set(hx, hyC, hz);
    // plant the feet: lowest sole on the floor while grounded
    const pinOk = st.grounded && !st.flipX && !st.flipZ && !((st.lie || 0) > 0.05) && !st.tumX;
    this.root.updateMatrixWorld(true);
    if (pinOk) {
      const rp = this.root.position.y, fl = this.bones[ix.LeftFoot].getWorldPosition(v1).y, fr = this.bones[ix.RightFoot].getWorldPosition(v2).y, tl = this.bones[ix.LeftToeBase].getWorldPosition(v3).y, tr = this.bones[ix.RightToeBase].getWorldPosition(dU).y;
      let low = Math.min(fl - this.ankleH, fr - this.ankleH, tl - this.toeH, tr - this.toeH) - rp;
      if (this.soles.length) { low = 1e9; for (const so of this.soles) { v3.copy(so.lp).applyMatrix4(this.bones[so.bi].matrixWorld); low = Math.min(low, v3.y - so.y0); } low -= rp; }
      this.pin = isFinite(low) ? clamp(-low, -0.5, 0.5) : 0;
    } else this.pin = damp(this.pin, 0, 10, dt);
    hb.position.y = hyC + this.pin; this.root.updateMatrixWorld(true);
    if (this.flash > 0) this.flash -= dt; const f = Math.max(0, this.flash) * 4; for (const m of this.mats) m.emissive.setRGB(f * 0.9, f * 0.7, f * 0.6);
    this.blob.visible = (st.lie || 0) < 0.5 && !st.flipX && !st.flipZ;
  }
}
