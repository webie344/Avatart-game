/* ============ world: renderer, toon materials, outlined meshes, arena, colliders ============ */
const W = { scene: null, cam: null, ren: null, colls: [], sun: null, ready: false };
let _gradT = null;
function gradTex() {
  if (_gradT) return _gradT;
  _gradT = new THREE.DataTexture(new Uint8Array([105, 150, 195, 232, 255]), 5, 1, THREE.RedFormat);
  _gradT.minFilter = _gradT.magFilter = THREE.NearestFilter; _gradT.needsUpdate = true;
  return _gradT;
}
const _mc = {};
function toonMat(col, o) {
  const key = col + (o ? JSON.stringify(o) : ''); if (_mc[key]) return _mc[key];
  return (_mc[key] = new THREE.MeshToonMaterial(Object.assign({ color: col, gradientMap: gradTex() }, o || {})));
}
const OUT = new THREE.MeshBasicMaterial({ color: 0x120d0a, side: THREE.BackSide });
const GB = new THREE.BoxGeometry(1, 1, 1), GS = new THREE.SphereGeometry(1, 16, 12), GC = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
const GK = new THREE.ConeGeometry(1, 1, 7, 1), GD = new THREE.DodecahedronGeometry(1, 0), GSH = new THREE.SphereGeometry(1, 28, 20);

/* a mesh plus an inverted-hull outline (the thick ink line) */
function solid(geo, mat, sx, sy, sz, w, noShadow) {
  const g = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); if (!noShadow) { m.castShadow = true; m.receiveShadow = true; } g.add(m);
  if (w > 0) {
    const h = new THREE.Mesh(geo, OUT), bx = geo === GB, cy = geo === GC;
    h.scale.set(sx + (bx ? 2 * w : w), sy + (bx || cy ? 2 * w : w), sz + (bx ? 2 * w : w)); g.add(h);
  }
  return g;
}
function canvasTex(w, h, draw, rep) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
let _seed = 7; const srnd = () => { _seed = (_seed * 16807) % 2147483647; return _seed / 2147483647; };

function floorTex() {
  return canvasTex(1088, 704, (g, w, h) => {
    const px = 16; g.fillStyle = '#93a2bb'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(55,70,100,0.35)'; g.lineWidth = 2;
    for (let x = 0; x <= 68; x += 3) { g.beginPath(); g.moveTo(x * px, 0); g.lineTo(x * px, h); g.stroke(); }
    for (let z = 0; z <= 44; z += 3) { g.beginPath(); g.moveTo(0, z * px); g.lineTo(w, z * px); g.stroke(); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${srnd() < 0.5 ? '30,45,80' : '255,255,255'},${0.03 + srnd() * 0.05})`; g.fillRect(srnd() * w, srnd() * h, 8 + srnd() * 40, 8 + srnd() * 40); }
    const zone = (pts) => {
      g.save(); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] * px, p[1] * px) : g.moveTo(p[0] * px, p[1] * px))); g.closePath(); g.clip();
      g.fillStyle = '#f08a14'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(130,60,0,0.25)';
      for (let x = 0; x <= 68; x += 3) { g.beginPath(); g.moveTo(x * px, 0); g.lineTo(x * px, h); g.stroke(); }
      for (let z = 0; z <= 44; z += 3) { g.beginPath(); g.moveTo(0, z * px); g.lineTo(w, z * px); g.stroke(); }
      g.restore(); g.strokeStyle = '#ffd24a'; g.lineWidth = 7; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] * px, p[1] * px) : g.moveTo(p[0] * px, p[1] * px))); g.closePath(); g.stroke();
    };
    zone([[0, 0], [24, 0], [16, 22], [0, 28]]); zone([[68, 44], [46, 44], [52, 26], [68, 24]]);
    const cx = 34 * px, cy = 22 * px, R0 = 5 * px;
    g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(cx, cy, R0 + 10, 0, TAU); g.fill();
    g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy, R0, 0, TAU); g.fill();
    g.fillStyle = '#1b1612'; g.beginPath(); g.arc(cx, cy, R0, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill();
    g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy - R0 / 2, R0 / 2, 0, TAU); g.fill();
    g.fillStyle = '#1b1612'; g.beginPath(); g.arc(cx, cy + R0 / 2, R0 / 2, 0, TAU); g.fill();
    g.beginPath(); g.arc(cx, cy - R0 / 2, R0 / 6, 0, TAU); g.fill(); g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy + R0 / 2, R0 / 6, 0, TAU); g.fill();
  });
}
function glyphTex(kind, bg) {
  return canvasTex(64, 160, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#f2c14a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.translate(w / 2, h / 2);
    if (kind === 0) { g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(22, -4, 8, 20); g.quadraticCurveTo(0, 34, -10, 20); g.quadraticCurveTo(-24, 0, 0, -34); g.fill(); }
    else if (kind === 1) { g.beginPath(); g.moveTo(-22, -6); g.quadraticCurveTo(-11, -22, 0, -6); g.quadraticCurveTo(11, 10, 22, -6); g.stroke(); g.beginPath(); g.moveTo(-22, 12); g.quadraticCurveTo(-11, -4, 0, 12); g.quadraticCurveTo(11, 28, 22, 12); g.stroke(); }
    else if (kind === 2) { g.beginPath(); g.moveTo(-24, 24); g.lineTo(-8, -26); g.lineTo(4, 4); g.lineTo(12, -12); g.lineTo(26, 24); g.closePath(); g.fill(); }
    else { g.beginPath(); g.arc(0, 0, 22, 0.4, 5.4); g.stroke(); g.beginPath(); g.arc(2, 0, 11, 0.6, 5.2); g.stroke(); }
  });
}
function crowdTex() {
  return canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#2a2430'; g.fillRect(0, 0, w, h); const cols = ['#c0392b', '#2e86c1', '#d4ac0d', '#27ae60', '#8e44ad', '#e5e7e9', '#e67e22'];
    for (let y = 4; y < h; y += 8) for (let x = (y / 8) % 2 ? 2 : 6; x < w; x += 8) { g.fillStyle = cols[Math.floor(srnd() * cols.length)]; g.fillRect(x, y, 5, 5); }
  }, [3, 1]);
}


let _wt = null;
function waterTex() {
  if (_wt) return _wt;
  _wt = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#7cc8ff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,255,255,${0.25 + srnd() * 0.5})`; g.lineWidth = 2 + srnd() * 5; const y = srnd() * h, x = srnd() * w; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 40, y - 12, x + 80, y + 12, x + 130, y - 4); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,130,220,${0.12 + srnd() * 0.2})`; g.beginPath(); g.arc(srnd() * w, srnd() * h, 4 + srnd() * 16, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
  }, [1, 1]);
  return _wt;
}
function plankTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b4572b'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = x % 32 ? '#a64d24' : '#c0632f'; g.fillRect(x + 1, 0, 14, h); g.fillStyle = 'rgba(70,25,5,0.5)'; g.fillRect(x, 0, 2, h); }
    g.fillStyle = '#8c3f1c'; g.fillRect(0, 18, w, 7); g.fillRect(0, h - 26, w, 7);
  });
}

function addColl(cx, cz, sx, sz, h, mesh) {
  const c = { minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2, top: h, bot: 0, hp: null, owner: null, dead: false, mesh };
  W.colls.push(c); return c;
}
function killColl(c) { c.dead = true; const i = W.colls.indexOf(c); if (i >= 0) W.colls.splice(i, 1); }
function hitsColl(x, y, z, m) {
  m = m || 0;
  for (const c of W.colls) if (x > c.minx - m && x < c.maxx + m && z > c.minz - m && z < c.maxz + m && y < c.top + m && y > c.bot - m) return c;
  return null;
}

function buildWorld() {
  const cv = $('gl'), HX = CFG.HX, HZ = CFG.HZ;
  W.ren = new THREE.WebGLRenderer({ canvas: cv, antialias: !TOUCH, powerPreference: 'high-performance' });
  W.ren.outputColorSpace = THREE.SRGBColorSpace; W.ren.shadowMap.enabled = !TOUCH; W.ren.shadowMap.type = THREE.PCFSoftShadowMap;
  W.scene = new THREE.Scene(); W.scene.background = new THREE.Color('#5c5566'); W.scene.fog = new THREE.Fog('#6a6272', 50, 130);
  W.cam = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
  W.scene.add(new THREE.HemisphereLight('#e6ecfa', '#8a7f6a', 1.2));
  W.sun = new THREE.DirectionalLight('#fff0d2', 1.7); W.sun.position.set(-16, 34, 12); W.sun.castShadow = !TOUCH;
  W.sun.shadow.mapSize.set(2048, 2048); const sc = W.sun.shadow.camera; sc.left = -42; sc.right = 42; sc.top = 28; sc.bottom = -28; sc.near = 5; sc.far = 90; W.sun.shadow.bias = -0.0005;
  W.scene.add(W.sun);

  const fl = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), new THREE.MeshToonMaterial({ map: floorTex(), gradientMap: gradTex() }));
  fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; W.scene.add(fl);

  const wallM = toonMat('#7a6e82'), WH = 9;
  const wall = (x, z, sx, sz) => { const m = solid(GB, wallM, sx, WH, sz, 0.05); m.position.set(x, WH / 2, z); W.scene.add(m); };
  wall(0, -HZ - 1, HX * 2 + 4, 2); wall(0, HZ + 1, HX * 2 + 4, 2); wall(-HX - 1, 0, 2, HZ * 2); wall(HX + 1, 0, 2, HZ * 2);
  const crowdM = new THREE.MeshBasicMaterial({ map: crowdTex() });
  const strip = (x, z, ry, len) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 3), crowdM); m.position.set(x, 7.4, z); m.rotation.y = ry; W.scene.add(m); };
  strip(0, -HZ + 0.03, 0, HX * 2); strip(0, HZ - 0.03, Math.PI, HX * 2); strip(-HX + 0.03, 0, Math.PI / 2, HZ * 2); strip(HX - 0.03, 0, -Math.PI / 2, HZ * 2);
  const bcols = ['#a5281b', '#1f5fa6', '#2f8f5a', '#c79a1a'];
  const banner = (x, z, ry, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.75), new THREE.MeshBasicMaterial({ map: glyphTex(i % 4, bcols[i % 4]) })); m.position.set(x, 4.2, z); m.rotation.y = ry; W.scene.add(m); };
  [-27, -18, -9, 0, 9, 18, 27].forEach((x, i) => { banner(x, -HZ + 0.06, 0, i); banner(x, HZ - 0.06, Math.PI, i + 2); });
  [-12, 0, 12].forEach((z, i) => { banner(-HX + 0.06, z, Math.PI / 2, i + 1); banner(HX - 0.06, z, -Math.PI / 2, i + 3); });

  const box = (x, z, sx, sz, h, col) => { const m = solid(GB, toonMat(col), sx, h, sz, 0.05); m.position.set(x, h / 2, z); W.scene.add(m); addColl(x, z, sx, sz, h, m); };
  const KH = '#bba97a', OL = '#4b4d32', TL = '#2f8f7f';
  for (const x of [-28, -14, 0, 14, 28]) { box(x, -HZ + 1.0, 1.4, 1.4, 6.5, TL); box(x, HZ - 1.0, 1.4, 1.4, 6.5, TL); }
  box(-13, -7, 8, 5, 4.4, OL); box(15, 9, 7, 6, 3.8, KH);
  box(-5, 13, 11, 1.1, 1.6, KH); box(7, -13, 11, 1.1, 1.6, KH);
  box(24, -6, 1.6, 11, 5, OL); box(-24, 9, 1.6, 11, 5, OL);
  box(-9, -13, 1.4, 1.4, 1.2, KH); box(11, 14, 1.4, 1.4, 1.2, KH); box(-20, 0, 2.2, 2.2, 2.4, OL); box(21, 2, 2.2, 2.2, 2.4, OL);
  box(-6, -2.5, 1.6, 1.6, 2.0, TL); box(6, 2.5, 1.6, 1.6, 2.0, TL);
  const pl = (x, z, sx, sz, h) => { const g = new THREE.Mesh(GB, new THREE.MeshToonMaterial({ map: plankTex(), gradientMap: gradTex() })); g.scale.set(sx, h, sz); g.position.set(x, h / 2, z); g.castShadow = g.receiveShadow = true; W.scene.add(g); addColl(x, z, sx, sz, h, g); };
  pl(10, -4, 0.7, 7, 3.4); pl(-18, -14, 7, 0.7, 3.4); pl(20, 15, 6, 0.7, 2.6);
  W.ready = true; resizeWorld(); window.addEventListener('resize', resizeWorld);
}
function resizeWorld() {
  const w = window.innerWidth, h = window.innerHeight, pr = Math.min(window.devicePixelRatio || 1, TOUCH ? 1.5 : 2);
  W.ren.setPixelRatio(pr); W.ren.setSize(w, h, false); W.cam.aspect = w / h; W.cam.updateProjectionMatrix();
}
