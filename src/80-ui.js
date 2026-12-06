/* ============ UI: menus, HUD, banners ============ */
const UI = {
  sel: SAVE.fighter || 0, bannerT: 0,
  init() {
    const grid = $('cards'); grid.innerHTML = '';
    FIGHTERS.forEach((f, i) => {
      const d = document.createElement('button'); d.className = 'card'; d.dataset.i = i; d.style.setProperty('--c', f.col); d.style.setProperty('--c2', f.col2);
      d.innerHTML = `<b>${f.name}</b><i>${f.title}</i><span>${f.el}</span>`; d.onclick = () => { this.pick(i); Snd.init(); Snd.play('ui'); }; grid.appendChild(d);
    });
    const dg = $('diffs'); dg.innerHTML = ''; DIFFS.forEach((d, i) => { const b = document.createElement('button'); b.className = 'dbtn'; b.textContent = d.name; b.onclick = () => { SAVE.diff = i; save(); this.refresh(); Snd.init(); Snd.play('ui'); }; dg.appendChild(b); });
    $('play').onclick = () => { Snd.init(); Snd.play('ding'); this.start(); };
    $('btnPause').onclick = () => this.togglePause(); $('resume').onclick = () => this.setPause(false); $('quit').onclick = () => this.toMenu();
    $('again').onclick = () => this.start(); $('tomenu').onclick = () => this.toMenu();
    $('gear').onclick = () => { $('settings').classList.toggle('show'); Snd.init(); Snd.play('ui'); };
    $('setClose').onclick = () => $('settings').classList.remove('show');
    for (const [id, key] of [['sSound', 'sound'], ['sHaptic', 'haptic'], ['sLefty', 'lefty']]) $(id).onclick = () => { SAVE.set[key] = !SAVE.set[key]; save(); this.refresh(); };
    $('sQual').onclick = () => { const o = ['auto', 'low', 'medium', 'high']; SAVE.set.quality = o[(o.indexOf(SAVE.set.quality) + 1) % o.length]; save(); applyQuality(); this.refresh(); };
    this.pick(this.sel); this.refresh();
  },
  pick(i) { this.sel = i; SAVE.fighter = i; save(); this.refresh(); G.menuSwap = true; },
  refresh() {
    const f = FIGHTERS[this.sel]; document.querySelectorAll('.card').forEach((c) => c.classList.toggle('on', +c.dataset.i === this.sel));
    document.querySelectorAll('.dbtn').forEach((b, i) => b.classList.toggle('on', i === SAVE.diff));
    $('fname').textContent = f.name; $('ftitle').textContent = f.title + ' · ' + f.orisha;
    $('abilList').innerHTML = f.abil.map((a, i) => `<div class="ab"><b>${['U / 1', 'I / 2', 'O / 3'][i]}</b><span>${a.name}</span><em>${a.desc}</em></div>`).join('');
    $('stats').textContent = `Wins ${SAVE.wins}  ·  Losses ${SAVE.losses}  ·  Streak ${SAVE.streak} (best ${SAVE.best})`;
    $('sSound').textContent = 'Sound: ' + (SAVE.set.sound ? 'ON' : 'OFF'); $('sHaptic').textContent = 'Vibration: ' + (SAVE.set.haptic ? 'ON' : 'OFF'); $('sLefty').textContent = 'Left-handed layout: ' + (SAVE.set.lefty ? 'ON' : 'OFF'); $('sQual').textContent = 'Quality: ' + SAVE.set.quality.toUpperCase();
    document.body.classList.toggle('lefty', !!SAVE.set.lefty);
  },
  show(id, on) { $(id).classList.toggle('show', on); },
  start() { IN.clear(); this.show('menu', false); this.show('over', false); this.show('pause', false); this.show('hud', true); document.body.classList.add('fighting'); startMatch(this.sel, SAVE.diff); this.setNames(); },
  setNames() { $('nP').textContent = M.p.def.name; $('nB').textContent = M.b.def.name; $('nP').style.color = M.p.def.col; $('nB').style.color = M.b.def.col; document.querySelectorAll('.tb.ab').forEach((el, i) => { el.querySelector('i').textContent = M.p.def.abil[i].name.split(' ').slice(0, 2).join(' '); el.style.setProperty('--c', M.p.def.col); }); },
  toMenu() { this.show('pause', false); this.show('over', false); this.show('hud', false); this.show('menu', true); document.body.classList.remove('fighting'); endMatchCleanup(); G.mode = 'menu'; G.paused = false; G.menuSwap = true; this.refresh(); },
  togglePause() { if (G.mode === 'fight' && M.st !== 'over') this.setPause(!G.paused); },
  setPause(v) { if (G.mode !== 'fight' || M.st === 'over') return; G.paused = v; this.show('pause', v); IN.clear(); },
  banner(txt, sec) { const b = $('banner'); b.textContent = txt; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); b.style.display = 'block'; this.bannerT = sec; },
  matchOver(won) {
    SAVE.wins += won ? 1 : 0; SAVE.losses += won ? 0 : 1; SAVE.streak = won ? SAVE.streak + 1 : 0; SAVE.best = Math.max(SAVE.best, SAVE.streak); save();
    $('overT').textContent = won ? 'VICTORY' : 'DEFEATED'; $('overT').className = won ? 'win' : 'lose'; const st = M.stats;
    $('overS').textContent = `Damage dealt ${st.dealt}  ·  taken ${st.taken}  ·  ${Math.round(st.t)}s`; Snd.play(won ? 'win' : 'lose');
    setTimeout(() => { this.show('hud', false); this.show('over', true); }, 900); G.overDance = won;
  },
  hud(dt) {
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').style.display = 'none'; }
    if (!M.p) return; const p = M.p, b = M.b;
    $('hpP').style.width = (p.hp / p.maxHp * 100) + '%'; $('hpPg').style.width = (p.ghost / p.maxHp * 100) + '%'; $('hpB').style.width = (b.hp / b.maxHp * 100) + '%'; $('hpBg').style.width = (b.ghost / b.maxHp * 100) + '%';
    $('timer').textContent = Math.max(0, Math.ceil(M.roundT)); $('pipsP').textContent = '●'.repeat(M.wins[0]) + '○'.repeat(2 - Math.min(2, M.wins[0])); $('pipsB').textContent = '●'.repeat(M.wins[1]) + '○'.repeat(2 - Math.min(2, M.wins[1]));
    document.querySelectorAll('.tb.ab').forEach((el, i) => { const cd = Math.max(0, p.cds[i]), tot = p.def.abil[i].cd; el.style.setProperty('--cd', (cd / tot * 100).toFixed(0) + '%'); el.classList.toggle('cool', cd > 0); });
    $('hud').classList.toggle('armor', p.armorT > 0);
  },
};
