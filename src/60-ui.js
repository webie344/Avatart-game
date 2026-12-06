/* ============ UI: menu, HUD, banners, pause, results ============ */
const AB_KEYS = ['lmb', 'rmb', 'q', 'e', 'dash', 'c', 'f', 'r'];
const _pv = new THREE.Vector3();
const UI = {
  preview: null, bannerT: 0, prevEl: null,
  init() {
    document.querySelectorAll('.el').forEach((b) => { b.onclick = () => { G.element = b.dataset.el; Snd.init(); Snd.play('ui'); this.refresh(); }; });
    const dg = $('diffs'); dg.innerHTML = ''; DIFFS.forEach((d, i) => { const b = document.createElement('button'); b.className = 'dbtn'; b.textContent = d.name; b.onclick = () => { G.diff = i; Snd.init(); Snd.play('ui'); this.refresh(); }; dg.appendChild(b); });
    $('play').onclick = () => { Snd.init(); Snd.play('ui'); this.start(); };
    $('btnPause').onclick = () => this.setPause(!G.paused); $('resume').onclick = () => { this.setPause(false); IN.lock(); }; $('quit').onclick = () => this.toMenu();
    $('again').onclick = () => this.start(); $('tomenu').onclick = () => this.toMenu();
    if (TOUCH) document.body.classList.add('touch');
    this.refresh();
  },
  refresh() {
    document.querySelectorAll('.el').forEach((b) => b.classList.toggle('on', b.dataset.el === G.element));
    document.querySelectorAll('.dbtn').forEach((b, i) => b.classList.toggle('on', i === G.diff));
    const C = CAST[G.element]; $('abilList').innerHTML = [['LMB', C.names[0]], ['RMB', C.names[1]], ['Q', C.names[2]], ['E', C.names[3]], ['C', C.names[4]], ['F / M4', C.names[5]], ['R', C.names[6] + (Prog.skillR() ? '' : ' 🔒 LV3')], ['SHIFT', 'DASH · 2 charges'], ['SPACE', 'JUMP · again = FLIP']].map((a) => `<div class="ab2"><b>${a[0]}</b><span>${a[1]}</span></div>`).join('');
    const lv = Prog.level; $('prog').innerHTML = `<b>LV ${lv}</b><span class="xpb"><i style="width:${Math.round(Prog.frac() * 100)}%"></i></span><em>${lv >= 20 ? 'MAX' : Prog.xp + ' / ' + Prog.need(lv + 1) + ' XP'}</em>`;
    $('stances').innerHTML = Prog.stanceNames.map((n, i) => `<button class="stb ${Prog.stance === i ? 'on' : ''} ${Prog.stanceOk(i) ? '' : 'lock'}" data-s="${i}">${n}${Prog.stanceOk(i) ? '' : ' 🔒' + Prog.stanceLv[i]}</button>`).join('');
    document.querySelectorAll('.stb').forEach((b) => { b.onclick = () => { const i = +b.dataset.s; if (!Prog.stanceOk(i)) return; Prog.stance = i; Prog.save(); Snd.play('ui'); this.refresh(); }; });
    this.buildPreview();
  },
  levelUp(l) { this.banner('LEVEL ' + l, 1.4); Net.toast('LEVEL ' + l + ' · ' + Prog.unlocks(l)); Snd.play('win'); },
  buildPreview() {
    if (this.preview && this.prevEl === G.element) return; if (this.preview) W.scene.remove(this.preview.root);
    this.preview = new Avatar(LOOKS[G.element]); this.prevEl = G.element; this.preview.root.position.set(0, 0, 0); W.scene.add(this.preview.root);
  },
  menuFrame(dt) {
    const t = G.t * 0.25; if (this.preview) { this.preview.root.rotation.y = Math.sin(G.t * 0.4) * 0.5 + 0.3; this.preview.update(dt, { anim: 'guard', spd: 0, vy: 0, combat: true, stance: Prog.stance, grounded: true }); }
    W.cam.position.set(Math.sin(t) * 5.6, 1.7, Math.cos(t) * 5.6 - 0); W.cam.lookAt(0, 1.15, 0); W.cam.fov = W.cam.aspect < 1.2 ? 60 : 45; W.cam.updateProjectionMatrix();
  },
  setNames() {
    const C = CAST[M.p.el], names = [C.names[0], C.rmb.name, C.q.name, C.e.name, 'DASH', C.c.name, C.f.name, C.r.name], keys = ['LMB', 'RMB', 'Q', 'E', 'SHIFT', 'C', 'F', 'R'];
    document.querySelectorAll('.ab').forEach((el, i) => { el.querySelector('small').textContent = TOUCH ? names[i] : keys[i]; el.title = names[i]; });
    $('glyphs').textContent = '';
  },
  startNet(el, foeEl, host, opp) {
    if (this.preview) { W.scene.remove(this.preview.root); this.preview = null; this.prevEl = null; }
    IN.clear(); G.paused = false; G.mode = 'fight'; this.show('menu', false); this.show('over', false); this.show('pause', false); this.show('hud', true); document.body.classList.add('fighting');
    startNetMatch(el, foeEl, host, opp); this.setNames(); IN.lock(); $('again').style.display = 'none'; if (!TOUCH) Net.toast('Click the game to capture the mouse');
  },
  start() {
    $('again').style.display = '';
    if (this.preview) { W.scene.remove(this.preview.root); this.preview = null; this.prevEl = null; }
    IN.clear(); G.paused = false; G.mode = 'fight'; this.show('menu', false); this.show('over', false); this.show('pause', false); this.show('hud', true); document.body.classList.add('fighting');
    startMatch(G.element); this.setNames(); IN.lock();
  },
  show(id, on) { $(id).classList.toggle('show', on); },
  banner(txt, sec) { const b = $('banner'); b.textContent = txt; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); b.style.display = 'block'; this.bannerT = sec; },
  setPause(v) {
    if (G.mode !== 'fight' || M.st === 'over') return; G.paused = M.net ? false : v; this.show('pause', v); IN.clear();
    if (v && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
  },
  toMenu() {
    Net.leave(); $('again').style.display = ''; this.show('pause', false); this.show('over', false); this.show('hud', false); this.show('menu', true); document.body.classList.remove('fighting');
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
    clearField(); if (M.p) W.scene.remove(M.p.av.root); if (M.e) W.scene.remove(M.e.av.root); M.p = M.e = null; M.st = 'menu'; G.mode = 'menu'; G.paused = false; this.buildPreview();
  },
  matchOver(won, note) {
    $('overT').textContent = won ? 'VICTORY' : 'DEFEATED'; $('overT').className = won ? 'win' : 'lose'; $('overS').textContent = note || `Rounds ${M.wins[0]} – ${M.wins[1]}`; { const lv = Prog.add((won ? 60 : 15) * xpMul()); if (lv) this.levelUp(lv); } if (M.net) Net.finish(won);
    setTimeout(() => { if (G.mode !== 'fight') return; this.show('over', true); if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } } }, 500);
  },
  hud(dt) {
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').style.display = 'none'; }
    const p = M.p, e = M.e; if (!p || !e) return;
    $('hpf').style.width = (p.hp / p.maxHp * 100) + '%'; $('hpt').textContent = Math.ceil(p.hp) + ' / ' + p.maxHp; $('lv').textContent = 'LV ' + Prog.level;
    const fl = p.flow / CFG.flowMax; $('flf').style.width = (fl * 100) + '%'; $('flt').textContent = Math.round(fl * 100) + '%'; $('low').textContent = fl < 0.35 ? 'LOW FLOW' : ''; $('flf').classList.toggle('low', fl < 0.35);
    $('timer').textContent = Math.max(0, Math.ceil(M.roundT)); $('rnd').textContent = 'ROUND ' + M.round + ' · BEST OF 3';
    $('pips').textContent = '●'.repeat(M.wins[0]) + '○'.repeat(2 - Math.min(2, M.wins[0])) + '   |   ' + '○'.repeat(2 - Math.min(2, M.wins[1])) + '●'.repeat(M.wins[1]);
    const C = CAST[p.el];
    document.querySelectorAll('.ab').forEach((el, i) => {
      const k = AB_KEYS[i]; let frac = 0, no = false, txt = '';
      if (k === 'dash') { frac = p.dashCh >= p.dashMax ? 0 : 1 - p.dashRc / CFG.dashRecharge; txt = String(p.dashCh); no = p.dashCh < 1; }
      else if (k !== 'lmb') { frac = Math.max(0, p.cds[k]) / C[k].cd; no = p.flow < C[k].cost; if (k === 'r' && !Prog.skillR()) { no = true; txt = 'LV3'; } }
      el.style.setProperty('--cd', (frac * 360).toFixed(0) + 'deg'); el.classList.toggle('nof', no && frac === 0); el.querySelector('em').textContent = txt;
    });
    $('hud').classList.toggle('hitm', M.hitMark > 0); document.body.classList.toggle('lowhp', p.hp / p.maxHp < 0.3);
    _pv.set(e.x, e.y + 2.15, e.z); _pv.project(W.cam); const fb = $('foebar'), fn = $('foename');
    if (_pv.z < 1 && !e.ko) { fb.style.display = 'block'; fb.style.left = ((_pv.x * 0.5 + 0.5) * window.innerWidth) + 'px'; fb.style.top = ((-_pv.y * 0.5 + 0.5) * window.innerHeight) + 'px'; fb.firstElementChild.style.width = (e.hp / e.maxHp * 100) + '%'; if (e.name) { fn.style.display = 'block'; fn.textContent = e.name; fn.style.left = fb.style.left; fn.style.top = fb.style.top; } else fn.style.display = 'none'; } else { fb.style.display = 'none'; fn.style.display = 'none'; }
  },
};
