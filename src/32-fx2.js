/* ============ fx2: realistic element effects ============
   Procedural textures (pure maths -> DataTexture, no canvas), real geometry for tornado / tsunami / rocks / ice crystals,
   flame / wisp / smoke / water sprites. Every builder is wrapped so a failure falls back to the old simple effect instead of breaking the game. */

/* ---- seeded value noise (optionally tileable) ---- */
const _fh = (x, y, s) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
function fxNoise(x, y, s, px, py) { // smooth value noise; px/py = lattice period for seamless tiling (0 = none)
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const w = (a, p) => (p ? ((a % p) + p) % p : a);
  const a = _fh(w(x0, px), w(y0, py), s), b = _fh(w(x0 + 1, px), w(y0, py), s), c = _fh(w(x0, px), w(y0 + 1, py), s), d = _fh(w(x0 + 1, px), w(y0 + 1, py), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fxFbm(x, y, s, oct, px, py) { let a = 0, amp = 0.5, f = 1, tot = 0; for (let o = 0; o < (oct || 4); o++) { a += amp * fxNoise(x * f, y * f, s + o * 17, px ? px * f : 0, py ? py * f : 0); tot += amp; amp *= 0.5; f *= 2; } return a / tot; }
const fxSm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* build RGBA pixel data; fn(u, v) with v = 0 at the BOTTOM of the image; returns [r, g, b, a] in 0..1 */
function fxPixels(w, h, fn) {
  const d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = fn((i + 0.5) / w, (j + 0.5) / h), o = (j * w + i) * 4;
    d[o] = Math.max(0, Math.min(255, c[0] * 255)); d[o + 1] = Math.max(0, Math.min(255, c[1] * 255)); d[o + 2] = Math.max(0, Math.min(255, c[2] * 255)); d[o + 3] = Math.max(0, Math.min(255, c[3] * 255));
  }
  return d;
}
function fxTex(data, w, h, tile) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

/* a licking flame tongue, tip up. Grey-white so the particle colour ramp tints it; the core is brighter than the edge */
function fxFlamePx(seed, S) {
  S = S || 128;
  return fxPixels(S, S, (x, v) => {
    const sway = (fxFbm(v * 2.4, 0.5, seed, 3) - 0.5) * 0.42 * v, cx = 0.5 + sway;
    const hw = 0.33 * Math.pow(Math.max(0, 1 - v * 0.96), 0.85) * fxSm(0.0, 0.2, v + 0.04);
    let d = Math.abs(x - cx) / Math.max(0.001, hw);
    d += (fxFbm(x * 7 + seed, v * 7 - seed, seed + 5, 4) - 0.5) * (0.35 + v * 0.9);
    const a = fxSm(1.0, 0.25, d) * fxSm(1.0, 0.8, v) * fxSm(0.0, 0.07, v);
    const lum = (0.55 + 0.45 * fxSm(0.95, 0.0, d)) * (1 - 0.25 * v);
    return [lum, lum, lum, a];
  });
}
/* a curved wisp of air: tapered streak with soft edges */
function fxWispPx(seed, S) {
  S = S || 128;
  return fxPixels(S, S, (x, y) => {
    const bend = 0.17 * Math.sin(x * 3.4 + seed * 1.7), cy = 0.5 + bend + (fxFbm(x * 3, seed, seed, 3) - 0.5) * 0.16;
    const th = 0.075 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, x))), 0.9) + 0.004, d = Math.abs(y - cy) / th;
    const along = 0.55 + 0.45 * fxFbm(x * 6, seed * 3, seed + 2, 3), a = Math.exp(-d * d * 1.4) * Math.pow(Math.sin(Math.PI * x), 0.7) * along;
    const th2 = th * 0.35, d2 = Math.abs(y - (cy + 0.1 * Math.sin(x * 5 + seed))) / th2, a2 = Math.exp(-d2 * d2) * 0.45 * Math.sin(Math.PI * x);
    const al = Math.min(1, a + a2), l = 0.88 + 0.12 * fxNoise(x * 9, y * 9, seed);
    return [l, l, l, al];
  });
}
/* billowing smoke / dust cloud: soft lumpy blob, lit from the top-left */
function fxSmokePx(seed, S, grit) {
  S = S || 128;
  return fxPixels(S, S, (x, y) => {
    const dx = x - 0.5, dy = y - 0.5, r = Math.hypot(dx, dy) * 2, n = fxFbm(x * 4 + seed, y * 4 - seed, seed, 5);
    let a = fxSm(1.0, 0.15, r + (n - 0.5) * 0.9); a = Math.pow(a, 1.15) * (0.55 + 0.6 * fxFbm(x * 9, y * 9, seed + 9, 3));
    if (grit) a *= 0.65 + 0.7 * fxNoise(x * 60, y * 60, seed + 3);
    const lit = 0.62 + 0.38 * Math.min(1, Math.max(0, 0.5 + (-dx + dy) * 0.9 + (n - 0.5) * 0.8));
    return [lit, lit, lit, Math.min(1, a)];
  });
}
/* water blob: translucent body, bright rim, specular glint */
function fxWaterPx(seed, S) {
  S = S || 128;
  return fxPixels(S, S, (x, y) => {
    const dx = x - 0.5, dy = y - 0.5, n = fxFbm(x * 5 + seed, y * 5, seed, 3), r = Math.hypot(dx, dy) * 2 + (n - 0.5) * 0.28;
    const a = fxSm(1.0, 0.82, r) * (0.55 + 0.4 * fxSm(0.35, 0.95, r)), glint = Math.exp(-(((x - 0.36) ** 2 + (y - 0.64) ** 2) * 160));
    const rim = fxSm(0.55, 0.93, r), l = Math.min(1, 0.62 + 0.3 * rim + 0.5 * glint);
    return [l, l, l, Math.min(1, a + glint * 0.6)];
  });
}
/* a falling drop with a highlight */
function fxDropPx(S) {
  S = S || 64;
  return fxPixels(S, S, (x, y) => {
    const t = y, hw = 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.04)), 0.6) * (0.3 + 0.7 * (1 - t * 0.6)), d = Math.abs(x - 0.5) / Math.max(0.01, hw);
    const a = fxSm(1.0, 0.7, d) * fxSm(0.02, 0.1, t) * fxSm(1.0, 0.9, t), g = Math.exp(-(((x - 0.44) ** 2 + (y - 0.4) ** 2) * 260));
    const l = Math.min(1, 0.7 + 0.5 * g); return [l, l, l, Math.min(1, a + g * 0.5)];
  });
}
/* foam / spray: a cluster of bubbles */
function fxSprayPx(seed, S) {
  S = S || 128; const bl = []; for (let k = 0; k < 16; k++) { const a = _fh(k, 1, seed) * 6.283, r = Math.sqrt(_fh(k, 2, seed)) * 0.3; bl.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.05 + _fh(k, 3, seed) * 0.1]); }
  return fxPixels(S, S, (x, y) => {
    let s = 0; for (const b of bl) { const d = Math.hypot(x - b[0], y - b[1]) / b[2]; s += Math.exp(-d * d * 1.6); }
    const a = fxSm(0.35, 0.9, s), l = 0.8 + 0.2 * fxNoise(x * 20, y * 20, seed); return [l, l, l, a];
  });
}
/* soft round glow (hot core / flash) */
function fxGlowPx(S) { S = S || 64; return fxPixels(S, S, (x, y) => { const r = Math.hypot(x - 0.5, y - 0.5) * 2, a = Math.pow(Math.max(0, 1 - r), 2.2); return [1, 1, 1, a]; }); }
/* tileable (around u) vertical-ish streaks for tornado layers: alpha = streak strength, fades at top and bottom */
function fxStreakPx(seed, S) {
  S = S || 256; const PX = 14, PY = 3;
  return fxPixels(S, S, (u, v) => {
    const n1 = fxFbm(u * PX, v * PY + u * 0.0, seed, 4, PX, PY), n2 = fxFbm(u * PX * 2, v * PY * 2, seed + 7, 3, PX * 2, PY * 2);
    const band = fxSm(0.36, 0.72, n1) * (0.55 + 0.6 * n2), edge = fxSm(0.0, 0.16, v) * fxSm(1.0, 0.72, v);
    const l = 0.5 + 0.5 * fxSm(0.3, 0.8, n2);
    return [l, l, l, Math.min(1, band * edge * 1.15)];
  });
}
/* tileable water surface: ridged caustic lines + foam streaks */
function fxWaterTilePx(seed, S) {
  S = S || 256; const P = 6;
  return fxPixels(S, S, (u, v) => {
    const n = fxFbm(u * P, v * P, seed, 4, P, P), ridge = 1 - Math.abs(2 * n - 1), line = Math.pow(ridge, 6), foam = fxSm(0.62, 0.9, fxFbm(u * P * 2, v * P * 2, seed + 4, 3, P * 2, P * 2));
    const t = Math.min(1, line * 0.9 + foam * 0.6);
    return [0.28 + 0.72 * t, 0.62 + 0.38 * t, 0.9 + 0.1 * t, 0.7 + 0.3 * t];
  });
}
