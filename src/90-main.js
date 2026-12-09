/* ============ boot + main loop ============ */
let _last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(0.05, (now - _last) / 1000); _last = now; G.t += dt;
  if (G.hitstop > 0) { G.hitstop -= dt; dt *= 0.1; }
  if (G.mode === 'fight') { if (!G.paused) { updateMatch(dt); updateCamera(dt); UI.hud(dt); FX.update(dt); } }
  else { UI.menuFrame(dt); FX.update(dt); }
  W.ren.render(W.scene, W.cam);
}
function boot() {
  try {
    buildWorld(); FX.init(W.scene); IN.init(); UI.init(); OUI.init();
    const ld = $('loading'); if (ld) ld.style.display = 'none';
    requestAnimationFrame(frame);
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch (err) {
    const ld = $('loading'); if (ld) { ld.style.display = 'flex'; ld.innerHTML = 'Could not start<small>' + String(err && err.message || err) + '</small>'; }
    console.error(err);
  }
}
loadRemy().then(() => { const v = document.getElementById('ver'); if (v) v.textContent = 'BUILD v' + CFG.VERSION + ' · body: ' + (REMY.ok ? 'Remy' : 'BASIC (Remy failed to load)') + ' · clips ' + Object.keys(REMY.clips).length + '/' + REMY_CLIPS.length; }).then(boot, boot);
