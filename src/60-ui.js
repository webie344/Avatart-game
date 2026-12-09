/* ============ UI: menu, HUD, banners, pause, results ============ */
const AB_KEYS = ['lmb', 'rmb', 'q', 'e', 'dash', 'c', 'f', 'r', 'g'];
/* ---- SVG icons for the ability buttons (24x24, stroke style; .f = filled part) ---- */
const SVG = (b) => `<svg viewBox="0 0 24 24" aria-hidden="true">${b}</svg>`;
const ICONS = {
  fist: SVG('<path d="M6 12v-2a1.6 1.6 0 0 1 3.2 0V8.6a1.6 1.6 0 0 1 3.2 0V8a1.6 1.6 0 0 1 3.2 0v1a1.6 1.6 0 0 1 3.2 0v6c0 3-2.5 5-5.5 5h-1C8 20 6 18 6 15z"/>'),
  glove: SVG('<path d="M6 11a5 5 0 0 1 5-5h3a4 4 0 0 1 4 4v3a6 6 0 0 1-6 6H9a3 3 0 0 1-3-3z"/><path d="M9 19v2h7v-2M10.5 12.5c1.2 1 3 1 4.2 0"/>'),
  orb: SVG('<circle cx="15" cy="12" r="4.5"/><path d="M3 8h6M2 12h9M3 16h6"/>'),
  fireball: SVG('<path class="f" d="M16 5c.6 2.5 3 3.6 3 6.6a4.6 4.6 0 0 1-9.2 0c0-1.5.7-2.5 1.6-3.3.2 1 .8 1.6 1.6 1.6-.2-2.2.2-3.6 3-4.9z"/><path d="M2 9h5M2 13h6M3 17h4"/>'),
  flame: SVG('<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.2 1 2 2 2 0-3-.5-5 1-8z"/>'),
  drop: SVG('<path d="M12 3c3 4 6 7 6 10.5a6 6 0 0 1-12 0C6 10 9 7 12 3z"/>'),
  boulder: SVG('<path d="M4 15l2.5-6L12 6l6 3 2 6-4 4H9z"/><path d="M9 11l3 2 4-3M12 13l-1 6"/>'),
  wall: SVG('<path d="M4 20v-8l2.5-4L9 12v8M10 20V8l2.5-5L15 8v12M16 20v-7l2-3 2 3v7M3 20h18"/>'),
  shield: SVG('<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>'),
  rise: SVG('<path d="M12 12V3M8 7l4-4 4 4M4 15h16v5H4z"/>'),
  quake: SVG('<path d="M3 13l4 2 3-4 3 5 3-3 5 2M4 20h16"/>'),
  scythe: SVG('<path d="M4 5a14 14 0 0 1 16 13 10 10 0 0 0-16-13z"/>'),
  bolt: SVG('<path class="f" d="M13 2L5 13.5h6L10 22l8-11.5h-6z"/>'),
  jet: SVG('<path d="M12 3c3 2 5 6 5 10l-3 3h-4l-3-3c0-4 2-8 5-10z"/><circle cx="12" cy="10" r="1.6"/><path d="M9 17l-2 4M15 17l2 4"/>'),
  pillar: SVG('<path d="M12 2c1 2 3 3 3 6H9c0-3 2-4 3-6zM9 8v13M15 8v13M6 21h12"/>'),
  whip: SVG('<path d="M4 18c4-1 3-6 6-7s4 3 6 1 3-6 4-7M4 18h2"/>'),
  spikes: SVG('<path d="M4 20l3-10 3 10M10 20l3-14 3 14M16 20l2-8 2 8M3 20h18"/>'),
  surf: SVG('<path d="M3 14c3-5 7-5 9-1s5 4 9-1M4 19h16"/>'),
  wave: SVG('<path d="M3 19c2-8 8-12 14-10-3 0-4 3-2 5 1 1 3 1 6 0 0 3-3 6-8 6z"/>'),
  blade: SVG('<path d="M4 19C8 9 14 5 20 5c-3 3-4 9-4 14z"/>'),
  cyclone: SVG('<path d="M20 12a8 8 0 1 1-3-6.2M17 2v4h-4"/>'),
  gale: SVG('<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7"/>'),
  leap: SVG('<path d="M6 12l6-6 6 6M6 19l6-6 6 6"/>'),
  tornado: SVG('<path d="M4 5h16M6 9h12M8 13h8M10 17h4M12 21h0"/>'),
  kick: SVG('<path d="M3 13a9 9 0 0 1 11-9"/><path d="M8 21l3-8 5 1 3 4v3z"/><path d="M16 4l3 1-1 3"/>'),
  wings: SVG('<path d="M12 8v12M12 10C9 6 5 6 2 8c1 5 5 7 10 5M12 10c3-4 7-4 10-2-1 5-5 7-10 5"/>'),
  dash: SVG('<path d="M5 6l6 6-6 6M12 6l6 6-6 6"/>'),
};
const ICON_OF = {
  earth: { lmb: 'fist', rmb: 'boulder', q: 'wall', e: 'shield', c: 'rise', f: 'quake', r: 'scythe', g: 'glove', dash: 'dash' },
  fire: { lmb: 'fist', rmb: 'fireball', q: 'flame', e: 'bolt', c: 'jet', f: 'pillar', r: 'scythe', g: 'kick', dash: 'dash' },
  water: { lmb: 'fist', rmb: 'whip', q: 'wall', e: 'spikes', c: 'surf', f: 'wave', r: 'scythe', g: 'glove', dash: 'dash' },
  wind: { lmb: 'fist', rmb: 'blade', q: 'cyclone', e: 'gale', c: 'leap', f: 'tornado', r: 'scythe', g: 'wings', dash: 'dash' },
};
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
    this.initTune(); this.refresh();
  },
  refresh() {
    document.querySelectorAll('.el').forEach((b) => b.classList.toggle('on', b.dataset.el === G.element));
    document.querySelectorAll('.dbtn').forEach((b, i) => b.classList.toggle('on', i === G.diff));
    const C = CAST[G.element]; $('abilList').innerHTML = [['LMB', C.names[0]], ['RMB', C.names[1]], ['Q', C.names[2]], ['E', C.names[3]], ['C', C.names[4]], ['F / M4', C.names[5]], ['R', C.names[6] + (Prog.skillR() ? '' : ' 🔒 LV3')], ['G', C.g.name + (C.g.air ? ' · in the air' : C.g.flight ? ' · fly' : '')], ['SHIFT', 'DASH · 2 charges'], ['SPACE', 'JUMP · again = FLIP']].map((a) => `<div class="ab2"><b>${a[0]}</b><span>${a[1]}</span></div>`).join('');
    const lv = Prog.level; $('prog').innerHTML = `<b>LV ${lv}</b><span class="xpb"><i style="width:${Math.round(Prog.frac() * 100)}%"></i></span><em>${lv >= 20 ? 'MAX' : Prog.xp + ' / ' + Prog.need(lv + 1) + ' XP'}</em>`;
    $('stances').innerHTML = Prog.stanceNames.map((n, i) => `<button class="stb ${Prog.stance === i ? 'on' : ''} ${Prog.stanceOk(i) ? '' : 'lock'}" data-s="${i}">${n}${Prog.stanceOk(i) ? '' : ' 🔒' + Prog.stanceLv[i]}</button>`).join('');
    document.querySelectorAll('.stb').forEach((b) => { b.onclick = () => { const i = +b.dataset.s; if (!Prog.stanceOk(i)) return; Prog.stance = i; Prog.save(); Snd.play('ui'); this.refresh(); }; });
    this.buildPreview();
  },
  levelUp(l) { this.banner('LEVEL ' + l, 1.4); Net.toast('LEVEL ' + l + ' · ' + Prog.unlocks(l)); Snd.play('win'); },
  buildPreview() {
    if (this.preview && this.prevEl === G.element) return; if (this.preview) W.scene.remove(this.preview.root);
    this.preview = makeAvatar(LOOKS[G.element]); this.prevEl = G.element; this.preview.root.position.set(0, 0, 0); W.scene.add(this.preview.root);
  },
  tuneOpen: false, tsp: 0,
  initTune() {
    const box = $('tuneList'); box.innerHTML = TUNE_DEF.map((d) => `<label>${d[1]}<b id="tv_${d[0]}">${(+TUNE[d[0]]).toFixed(2)}</b><input type="range" min="${d[2]}" max="${d[3]}" step="0.01" value="${TUNE[d[0]]}" data-k="${d[0]}"></label>`).join('');
    box.oninput = (e) => { const k = e.target.dataset.k; if (!k) return; TUNE[k] = +e.target.value; $('tv_' + k).textContent = (+e.target.value).toFixed(2); try { localStorage.setItem('stonefire.tune', JSON.stringify(TUNE)); } catch (er) { /* ignore */ } };
    const open = () => { this.tuneOpen = true; $('tune').classList.add('show'); this.buildPreview(); };
    $('btnTune').onclick = open; $('tuneClose').onclick = () => { this.tuneOpen = false; $('tune').classList.remove('show'); };
    $('tuneReset').onclick = () => { TUNE_DEF.forEach((d) => { TUNE[d[0]] = d[4]; }); try { localStorage.removeItem('stonefire.tune'); } catch (er) { /* ignore */ } this.initTune(); };
    $('tuneCopy').onclick = () => { const t = JSON.stringify(TUNE); $('tuneOut').value = t; try { navigator.clipboard.writeText(t); } catch (er) { /* ignore */ } $('tuneOut').select(); };
  },
  menuFrame(dt) {
    const t = G.t * 0.25; if (this.preview) { this.preview.root.rotation.y = Math.sin(G.t * 0.4) * 0.5 + 0.3; if (this.tuneOpen) { // jog / stop cycle so the swing, lean and cloth follow-through can be judged
        const want = Math.sin(G.t * 1.1) > -0.2 ? 1 : 0, prev = this.tsp; this.tsp = damp(this.tsp, want, 3.5, dt); const acc = (this.tsp - prev) / Math.max(dt, 1e-3); this.preview.root.rotation.y = 0.5;
        this.preview.update(dt, { anim: this.tsp > 0.12 ? 'run' : 'guard', spd: this.tsp, vy: 0, combat: this.tsp < 0.12, stance: Prog.stance, grounded: true, lean: clamp(acc * 0.12, -0.5, 0.6), bank: Math.sin(G.t * 0.9) * 0.25 * this.tsp });
      } else this.preview.update(dt, { anim: 'guard', spd: 0, vy: 0, combat: true, stance: Prog.stance, grounded: true }); }
    W.cam.position.set(Math.sin(t) * 5.6, 1.7, Math.cos(t) * 5.6 - 0); W.cam.lookAt(0, 1.15, 0); W.cam.fov = W.cam.aspect < 1.2 ? 60 : 45; W.cam.updateProjectionMatrix();
  },
  setNames() {
    const C = CAST[M.p.el], nm = { lmb: C.names[0], dash: 'DASH' }, ic = ICON_OF[M.p.el]; $('hud').dataset.el = M.p.el;
    document.querySelectorAll('.ab').forEach((el) => { const k = el.dataset.btn; el.title = nm[k] || (C[k] && C[k].name) || k; el.querySelector('i').innerHTML = ICONS[ic[k]] || ''; });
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
    const hpf = p.hp / p.maxHp; $('vig').style.opacity = hpf < 0.35 ? String(Math.min(1, (0.35 - hpf) / 0.35 * 0.9 + 0.25 + 0.2 * Math.sin(G.t * 6))) : '0'; // red screen edge at low HP
    const fl = p.flow / CFG.flowMax; $('flf').style.width = (fl * 100) + '%'; $('flt').textContent = Math.round(fl * 100) + '%'; $('low').textContent = fl < 0.35 ? 'LOW FLOW' : ''; $('flf').classList.toggle('low', fl < 0.35);
    $('timer').textContent = Math.max(0, Math.ceil(M.roundT)); $('rnd').textContent = 'ROUND ' + M.round + ' · BEST OF 3';
    $('pips').textContent = '●'.repeat(M.wins[0]) + '○'.repeat(2 - Math.min(2, M.wins[0])) + '   |   ' + '○'.repeat(2 - Math.min(2, M.wins[1])) + '●'.repeat(M.wins[1]);
    const C = CAST[p.el];
    document.querySelectorAll('.ab').forEach((el) => {
      const k = el.dataset.btn; let frac = 0, no = false, txt = '';
      if (k === 'dash') { frac = p.dashCh >= p.dashMax ? 0 : 1 - p.dashRc / CFG.dashRecharge; txt = String(p.dashCh); no = p.dashCh < 1; }
      else if (k !== 'lmb') { frac = Math.max(0, p.cds[k]) / C[k].cd; no = p.flow < C[k].cost; if (k === 'r' && !Prog.skillR()) { no = true; txt = 'LV3'; } }
      el.style.setProperty('--cd', (frac * 360).toFixed(0) + 'deg'); el.classList.toggle('nof', no && frac === 0); el.querySelector('em').textContent = txt;
    });
    $('hud').classList.toggle('hitm', M.hitMark > 0); document.body.classList.toggle('lowhp', p.hp / p.maxHp < 0.3);
    _pv.set(e.x, e.y + 2.15, e.z); _pv.project(W.cam); const fb = $('foebar'), fn = $('foename');
    if (_pv.z < 1 && !e.ko) { fb.style.display = 'block'; fb.style.left = ((_pv.x * 0.5 + 0.5) * window.innerWidth) + 'px'; fb.style.top = ((-_pv.y * 0.5 + 0.5) * window.innerHeight) + 'px'; fb.firstElementChild.style.width = (e.hp / e.maxHp * 100) + '%'; if (e.name) { fn.style.display = 'block'; fn.textContent = e.name; fn.style.left = fb.style.left; fn.style.top = fb.style.top; } else fn.style.display = 'none'; } else { fb.style.display = 'none'; fn.style.display = 'none'; }
  },
};
