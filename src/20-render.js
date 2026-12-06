/* ============ renderer, sky, arena ============ */
const R = { ready: false, shadow: false, shake: 0 };
let TOON = null, _glow = null;
function toonGrad() {
  if (TOON) return TOON;
  const d = new Uint8Array([70, 130, 200, 255]);
  TOON = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); TOON.minFilter = TOON.magFilter = THREE.NearestFilter; TOON.needsUpdate = true;
  return TOON;
}
function glowTex() {
  if (_glow) return _glow;
  _glow = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  return _glow;
}
function initRender() {
  const cv = $('gl');
  R.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !TOUCH, powerPreference: 'high-performance', alpha: false, stencil: false });
  R.renderer.outputColorSpace = THREE.SRGBColorSpace;
  R.renderer.toneMapping = THREE.ACESFilmicToneMapping; R.renderer.toneMappingExposure = 1.05;
  R.cam = new THREE.PerspectiveCamera(58, 1, 0.2, 800);
  R.scene = new THREE.Scene();
  buildArena();
  applyQuality();
  window.addEventListener('resize', () => resize());
  resize(); R.ready = true;
}
function applyQuality() {
  G.q = curQ(); const q = QUAL[G.q];
  R.renderer.shadowMap.enabled = q.shadows; R.renderer.shadowMap.type = THREE.PCFSoftShadowMap; R.shadow = q.shadows;
  R.cam.far = q.far; R.cam.updateProjectionMatrix();
  if (R.sun) R.sun.castShadow = q.shadows;
  if (R.clouds) R.clouds.forEach((c, i) => { c.visible = i < q.clouds; });
  resize();
}
// CAM_ZOOM: >1 = fighters look bigger (narrower lens). Try 1.2 - 1.8.
const CAM_ZOOM = 1.25;
function zoomFov(f) { return 2 * Math.atan(Math.tan(f * Math.PI / 360) / CAM_ZOOM) * 180 / Math.PI; }
function resize() {
  const q = QUAL[G.q || 'medium'], w = window.innerWidth, h = window.innerHeight;
  const pr = Math.max(0.55, Math.min(window.devicePixelRatio || 1, q.pr) * G.dyn);
  R.renderer.setPixelRatio(pr); R.renderer.setSize(w, h, false);
  R.cam.aspect = w / h; R.cam.fov = zoomFov(w / h < 1.2 ? 70 : 58); R.cam.updateProjectionMatrix();
}
function drawFrame() { if (R.ready) R.renderer.render(R.scene, R.cam); }

function skyTex() {
  return canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6f9fd6'); gr.addColorStop(0.45, '#b9d3ea'); gr.addColorStop(0.5, '#eadfc8'); gr.addColorStop(1, '#a98f78');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const rr = mulberry(77); g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 14; i++) { const x = rr() * w, y = h * (0.18 + rr() * 0.26); g.beginPath(); g.ellipse(x, y, 30 + rr() * 60, 6 + rr() * 8, 0, 0, TAU); g.fill(); }
  });
}
/* floor: orange half + blue-grey tile half, gold boundary, big yin-yang in the middle (1024px = 52m) */
function floorTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const cx = w / 2, cy = h / 2, px = 1024 / 52;
    g.fillStyle = '#8fa4bf'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,55,85,0.28)'; g.lineWidth = 2; for (let x = -26; x <= 26; x += 3) { g.beginPath(); g.moveTo(cx + x * px, 0); g.lineTo(cx + x * px, h); g.stroke(); g.beginPath(); g.moveTo(0, cy + x * px); g.lineTo(w, cy + x * px); g.stroke(); }
    const rr = mulberry(5); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${rr() < 0.5 ? '30,45,80' : '255,255,255'},${0.03 + rr() * 0.05})`; g.fillRect(rr() * w, rr() * h, 8 + rr() * 40, 8 + rr() * 40); }
    g.save(); g.beginPath(); g.moveTo(cx - 30 * px, cy + 6 * px); g.lineTo(cx + 30 * px, cy - 12 * px); g.lineTo(cx + 30 * px, cy - 30 * px); g.lineTo(cx - 30 * px, cy - 30 * px); g.closePath(); g.clip();
    g.fillStyle = '#f08a14'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(130,60,0,0.22)'; g.lineWidth = 2; for (let x = -26; x <= 26; x += 3) { g.beginPath(); g.moveTo(cx + x * px, 0); g.lineTo(cx + x * px, h); g.stroke(); g.beginPath(); g.moveTo(0, cy + x * px); g.lineTo(w, cy + x * px); g.stroke(); }
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${rr() < 0.5 ? '255,200,90' : '150,70,0'},${0.04 + rr() * 0.06})`; g.fillRect(rr() * w, rr() * h, 8 + rr() * 40, 8 + rr() * 40); }
    g.restore();
    g.strokeStyle = '#ffd24a'; g.lineWidth = 9; g.beginPath(); g.moveTo(cx - 30 * px, cy + 6 * px); g.lineTo(cx + 30 * px, cy - 12 * px); g.stroke();
    g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, 23.1 * px, 0, TAU); g.stroke();
    const R0 = 7.2 * px; g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(cx, cy, R0 + 14, 0, TAU); g.fill();
    g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy, R0, 0, TAU); g.fill();
    g.fillStyle = '#1b1612'; g.beginPath(); g.arc(cx, cy, R0, -Math.PI / 2, Math.PI / 2, false); g.closePath(); g.fill();
    g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy - R0 / 2, R0 / 2, 0, TAU); g.fill(); g.fillStyle = '#1b1612'; g.beginPath(); g.arc(cx, cy + R0 / 2, R0 / 2, 0, TAU); g.fill();
    g.fillStyle = '#1b1612'; g.beginPath(); g.arc(cx, cy - R0 / 2, R0 / 6, 0, TAU); g.fill(); g.fillStyle = '#f4ead4'; g.beginPath(); g.arc(cx, cy + R0 / 2, R0 / 6, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,214,90,0.9)'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 12 * px, 0, TAU); g.stroke();
  });
}
function glyphTex(kind, bg) {
  return canvasTex(64, 160, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#f2c14a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.translate(w / 2, h / 2);
    if (kind === 'fire') { g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(22, -4, 8, 20); g.quadraticCurveTo(0, 34, -10, 20); g.quadraticCurveTo(-24, 0, 0, -34); g.fill(); }
    else if (kind === 'water') { g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(-11, -16, 0, 0); g.quadraticCurveTo(11, 16, 22, 0); g.stroke(); }
    else if (kind === 'wind') { g.beginPath(); for (let a = 0; a < 12; a += 0.2) g.lineTo(Math.cos(a) * a * 2.2, Math.sin(a) * a * 2.2); g.stroke(); }
    else { g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(-8, 8); g.lineTo(0, -10); g.lineTo(8, 8); g.stroke(); }
  });
}
function wallTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b79a78'; g.fillRect(0, 0, w, h); const rr = mulberry(11);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${rr() < 0.5 ? '90,60,30' : '255,235,200'},${0.05 + rr() * 0.07})`; g.fillRect(rr() * w, rr() * h * 0.78, 6 + rr() * 30, 4 + rr() * 16); }
    g.fillStyle = '#4fa392'; g.fillRect(0, h * 0.8, w, h * 0.2); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, h * 0.79, w, 4);
  });
}
function crowdTex() {
  return canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#4b3a34'; g.fillRect(0, 0, w, h); const rr = mulberry(31), cols = ['#d94a3a', '#3a6fd9', '#f2c14a', '#3aa36b', '#e8e0d0', '#8a4fc0', '#e87a2a'];
    for (let y = 4; y < h; y += 8) for (let x = (y / 8 % 2) * 4; x < w; x += 8) { g.fillStyle = '#2a211e'; g.fillRect(x, y + 3, 6, 4); g.fillStyle = cols[(rr() * cols.length) | 0]; g.fillRect(x + 1, y, 4, 4); }
  });
}
function buildArena() {
  const sc = R.scene, rr = mulberry(21);
  sc.background = skyTex(); sc.background.mapping = THREE.EquirectangularReflectionMapping;
  sc.fog = new THREE.Fog('#d8c6ae', 60, 300);
  R.hemi = new THREE.HemisphereLight('#fff1dc', '#8a7a6a', 1.35); sc.add(R.hemi);
  R.sun = new THREE.DirectionalLight('#fff0d0', 2.1); R.sun.position.set(-16, 30, -10); R.sun.target.position.set(0, 0, 0);
  R.sun.shadow.mapSize.set(1024, 1024); const sh = R.sun.shadow.camera; sh.left = -16; sh.right = 16; sh.top = 16; sh.bottom = -16; sh.near = 5; sh.far = 70; R.sun.shadow.bias = -0.0006;
  sc.add(R.sun, R.sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(26, 72), new THREE.MeshLambertMaterial({ map: floorTex() }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
  const wt = wallTex(); wt.wrapS = THREE.RepeatWrapping; wt.repeat.set(10, 1);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(25.6, 25.6, 9, 64, 1, true), new THREE.MeshLambertMaterial({ map: wt, side: THREE.BackSide })); wall.position.y = 4.5; sc.add(wall);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(25.9, 25.9, 0.7, 64, 1, true), new THREE.MeshLambertMaterial({ color: '#6d5a48', side: THREE.DoubleSide })); cap.position.y = 9.1; sc.add(cap);
  const ct = crowdTex(); ct.wrapS = THREE.RepeatWrapping; ct.repeat.set(9, 1);
  const crowd = new THREE.Mesh(new THREE.CylinderGeometry(46, 27, 17, 64, 1, true), new THREE.MeshBasicMaterial({ map: ct, side: THREE.BackSide, color: '#d8c9bb' })); crowd.position.y = 17.6; sc.add(crowd);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(52, 47, 3, 48, 1, true), new THREE.MeshLambertMaterial({ color: '#2e2a30', side: THREE.BackSide })); roof.position.y = 27.5; sc.add(roof);
  const glyphs = [['fire', '#c43a22'], ['water', '#2a58c4'], ['wind', '#8a5ac0'], ['rock', '#3f7d4a']];
  for (let i = 0; i < 12; i++) {
    const g = glyphs[i % 4], a = i / 12 * TAU + 0.26, m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.9), new THREE.MeshBasicMaterial({ map: glyphTex(g[0], g[1]), fog: false }));
    m.position.set(Math.sin(a) * 25.45, 5.6, Math.cos(a) * 25.45); m.lookAt(0, 5.6, 0); sc.add(m);
  }
  // set dressing hugging the wall (outside the fighting circle): teal cover walls and crates, merged
  const gb = new GB(), teal = [0.31, 0.64, 0.57], tealD = [0.22, 0.48, 0.43], wood = [0.62, 0.45, 0.26], woodD = [0.45, 0.32, 0.18];
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * TAU + rr() * 0.1, d = 24.5; const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (i % 4 === 0) { gb.box(x, 0.9, z, 3.4, 1.8, 1.1, teal, a); gb.box(x, 1.85, z, 3.5, 0.2, 1.2, tealD, a); }
    else if (i % 4 === 2) { gb.box(x, 0.7, z, 1.4, 1.4, 1.4, wood, a + 0.3); gb.box(x + Math.cos(a) * 1.5, 0.55, z - Math.sin(a) * 1.5, 1.1, 1.1, 1.1, woodD, a); }
  }
  const dress = new THREE.Mesh(gb.build(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); dress.castShadow = true; dress.receiveShadow = true; sc.add(dress);
  R.clouds = []; R.braziers = [];
  const ring = new THREE.Mesh(new THREE.RingGeometry(23.2, 23.6, 96), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; sc.add(ring);
}
