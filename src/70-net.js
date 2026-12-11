/* ============ online: Firebase Auth + Firestore (profiles, search, ranking, challenges, signalling),
   Cloudinary (profile photos) and a WebRTC data channel for the real-time match itself ============ */
const NC = window.STONEFIRE_NET || {};
const FBV = '10.14.1';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICE_SERVERS = (NC.iceServers && NC.iceServers.length) ? NC.iceServers : [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const q2 = (v, d) => Math.round(v * Math.pow(10, d)) / Math.pow(10, d);

const Net = {
  ready: false, fb: null, user: null, me: null, on: false, host: false, pc: null, chId: null, opp: null, ch: {}, incoming: [], outgoing: [], gsubs: [], rsubs: [], watched: {}, iceQ: [], remoteSet: false,
  snapT: 0, seq: 0, began: false, done: false, helloSent: false, helloGot: false, gotOffer: false, gotAnswer: false, connT: 0, rank: null, lastIncoming: 0, resultTxt: '',
  configured() { const f = NC.firebase; return !!(f && f.apiKey && !/YOUR_/.test(f.apiKey) && f.projectId && !/YOUR_/.test(f.projectId)); },
  async init() {
    if (this.ready) return true; if (!this.configured()) return false;
    try {
      const b = `https://www.gstatic.com/firebasejs/${FBV}/`, [app, auth, fs] = await Promise.all([import(b + 'firebase-app.js'), import(b + 'firebase-auth.js'), import(b + 'firebase-firestore.js')]);
      const a = app.initializeApp(NC.firebase); this.fb = { auth, fs, A: auth.getAuth(a), D: fs.initializeFirestore(a, { experimentalAutoDetectLongPolling: true }) };
      auth.onAuthStateChanged(this.fb.A, (u) => this.onAuth(u)); this.ready = true;
      setInterval(() => { if (this.me && !document.hidden) this.fb.fs.updateDoc(this.fb.fs.doc(this.fb.D, 'users', this.user.uid), { seen: this.fb.fs.serverTimestamp() }).catch(() => {}); }, 30000);
      return true;
    } catch (e) { console.error(e); OUI.msg('Could not load Firebase: ' + (e.message || e)); return false; }
  },
  toast(t) { OUI.msg(t); const el = $('toast'); if (el) { el.textContent = t; el.classList.add('show'); clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('show'), 4000); } },

  /* ----- account ----- */
  async onAuth(u) {
    this.user = u; this.me = null; this.stopGlobal();
    if (u) {
      try { const { fs, D } = this.fb, s = await fs.getDoc(fs.doc(D, 'users', u.uid)); if (s.exists()) { this.me = s.data(); if ((this.me.xp | 0) > Prog.xp) { Prog.xp = this.me.xp | 0; } Prog.save(); this.startGlobal(); fs.updateDoc(s.ref, { seen: fs.serverTimestamp() }).catch(() => {}); } } catch (e) { this.toast('Profile load failed: ' + e.message); }
    }
    OUI.render();
  },
  fail(e) { const c = e && e.code || ''; this.toast(({ 'auth/invalid-credential': 'Wrong email or password.', 'auth/email-already-in-use': 'That email already has an account.', 'auth/weak-password': 'Password needs 6+ characters.', 'auth/invalid-email': 'Invalid email.', 'auth/popup-closed-by-user': 'Sign-in cancelled.' })[c] || (e && e.message) || 'Something went wrong.'); },
  async signUp(em, pw) { try { await this.fb.auth.createUserWithEmailAndPassword(this.fb.A, em, pw); } catch (e) { this.fail(e); } },
  async signIn(em, pw) { try { await this.fb.auth.signInWithEmailAndPassword(this.fb.A, em, pw); } catch (e) { this.fail(e); } },
  async google() { try { await this.fb.auth.signInWithPopup(this.fb.A, new this.fb.auth.GoogleAuthProvider()); } catch (e) { this.fail(e); } },
  async signOut() { this.leave(); await this.fb.auth.signOut(this.fb.A); },
  async createProfile(name) {
    name = String(name || '').trim(); if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) { this.toast('Name: 3-16 letters, numbers or _'); return; }
    const { fs, D } = this.fb, low = name.toLowerCase(), uid = this.user.uid;
    try {
      await fs.runTransaction(D, async (tx) => {
        const nref = fs.doc(D, 'usernames', low), n = await tx.get(nref); if (n.exists()) throw new Error('That name is taken.');
        tx.set(nref, { uid }); tx.set(fs.doc(D, 'users', uid), { uid, name, nameLower: low, photo: '', elo: 1000, wins: 0, losses: 0, element: G.element, created: fs.serverTimestamp(), seen: fs.serverTimestamp() });
      });
      await this.onAuth(this.user);
    } catch (e) { this.toast(e.message); }
  },
  async upload(file) {
    const c = NC.cloudinary || {}; if (!c.cloudName || /YOUR_/.test(c.cloudName)) throw new Error('Cloudinary is not configured (netconfig.js).');
    if (!/^image\//.test(file.type)) throw new Error('Pick an image file.'); if (file.size > 6e6) throw new Error('Image is over 6 MB.');
    const fd = new FormData(); fd.append('file', file); fd.append('upload_preset', c.uploadPreset); fd.append('folder', 'stonefire/avatars');
    const r = await fetch(`https://api.cloudinary.com/v1_1/${c.cloudName}/image/upload`, { method: 'POST', body: fd }), j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.message) || 'Upload failed'); return j.secure_url.replace('/upload/', '/upload/c_fill,w_200,h_200,g_face,f_auto,q_auto/');
  },
  async setPhoto(file) { try { this.toast('Uploading…'); const url = await this.upload(file); await this.fb.fs.updateDoc(this.fb.fs.doc(this.fb.D, 'users', this.user.uid), { photo: url }); this.me.photo = url; this.toast('Photo updated'); OUI.render(); } catch (e) { this.toast(e.message); } },

  /* ----- players, ranking ----- */
  async search(t) {
    const { fs, D } = this.fb, col = fs.collection(D, 'users'); t = String(t || '').trim().toLowerCase();
    const qy = t ? fs.query(col, fs.where('nameLower', '>=', t), fs.where('nameLower', '<=', t + ''), fs.limit(12)) : fs.query(col, fs.orderBy('seen', 'desc'), fs.limit(12));
    return (await fs.getDocs(qy)).docs.map((d) => d.data());
  },
  async leaderboard() { const { fs, D } = this.fb; return (await fs.getDocs(fs.query(fs.collection(D, 'users'), fs.orderBy('elo', 'desc'), fs.limit(25)))).docs.map((d) => d.data()); },
  async myRank() { try { const { fs, D } = this.fb; const c = await fs.getCountFromServer(fs.query(fs.collection(D, 'users'), fs.where('elo', '>', this.me.elo))); this.rank = c.data().count + 1; } catch (e) { this.rank = null; } },
  isOnline(u) { const s = u && u.seen && u.seen.toMillis ? u.seen.toMillis() : 0; return Date.now() - s < 75000; },

  /* ----- challenges ----- */
  recent(c) { const t = c.created && c.created.toMillis ? c.created.toMillis() : Date.now(); return Date.now() - t < 600000; },
  startGlobal() {
    const { fs, D } = this.fb, uid = this.user.uid, col = fs.collection(D, 'challenges');
    this.gsubs.push(fs.onSnapshot(fs.query(col, fs.where('to', '==', uid), fs.where('status', '==', 'pending')), (qs) => {
      this.incoming = qs.docs.map((d) => Object.assign({ id: d.id }, d.data())).filter((c) => this.recent(c));
      if (this.incoming.length > this.lastIncoming) this.toast(this.incoming[0].fromName + ' challenged you!'); this.lastIncoming = this.incoming.length; OUI.render(); OUI.badge();
    }, (e) => this.toast('Challenges: ' + e.message)));
    this.gsubs.push(fs.onSnapshot(fs.query(col, fs.where('from', '==', uid), fs.where('status', '==', 'pending')), (qs) => {
      this.outgoing = qs.docs.map((d) => Object.assign({ id: d.id }, d.data())).filter((c) => this.recent(c));
      for (const c of this.outgoing) this.watchHost(c.id); OUI.render();
    }, () => {}));
  },
  stopGlobal() { for (const u of this.gsubs) u(); this.gsubs = []; for (const k in this.watched) this.watched[k](); this.watched = {}; this.incoming = []; this.outgoing = []; this.lastIncoming = 0; OUI.badge(); },
  watchHost(id) {
    if (this.watched[id]) return; const { fs, D } = this.fb;
    this.watched[id] = fs.onSnapshot(fs.doc(D, 'challenges', id), (s) => {
      const d = s.data(); if (!d) return;
      if (d.status === 'accepted' && !this.pc && !this.on) { this.toast(d.toName + ' accepted. Connecting…'); this.startRTC(true, id); }
      if (d.status !== 'pending') { if (d.status === 'declined') this.toast(d.toName + ' declined.'); if (this.watched[id]) { this.watched[id](); delete this.watched[id]; } }
    });
  },
  async challenge(opp) {
    if (!this.me) return this.toast('Create your profile first.'); if (opp.uid === this.user.uid) return this.toast("You can't challenge yourself.");
    if (this.outgoing.some((c) => c.to === opp.uid)) return this.toast('Already challenged ' + opp.name + '.');
    const { fs, D } = this.fb;
    try { await fs.addDoc(fs.collection(D, 'challenges'), { from: this.user.uid, fromName: this.me.name, fromElo: this.me.elo, fromPhoto: this.me.photo || '', fromEl: G.element, to: opp.uid, toName: opp.name, status: 'pending', created: fs.serverTimestamp() }); this.toast('Challenge sent to ' + opp.name + '. Stay on this screen.'); } catch (e) { this.toast(e.message); }
  },
  async cancel(id) { const { fs, D } = this.fb; try { await fs.updateDoc(fs.doc(D, 'challenges', id), { status: 'cancelled' }); } catch (e) { this.toast(e.message); } },
  async accept(c) {
    if (this.pc || this.on) return this.toast('Already connecting.'); const { fs, D } = this.fb;
    try { await fs.updateDoc(fs.doc(D, 'challenges', c.id), { status: 'accepted', toEl: G.element, toElo: this.me.elo }); this.toast('Connecting to ' + c.fromName + '…'); this.startRTC(false, c.id); } catch (e) { this.toast(e.message); }
  },
  async decline(c) { const { fs, D } = this.fb; try { await fs.updateDoc(fs.doc(D, 'challenges', c.id), { status: 'declined' }); } catch (e) { this.toast(e.message); } },

  /* ----- WebRTC (Firestore is only the signalling channel) ----- */
  async startRTC(host, id) {
    this.cleanupRTC(); const { fs, D } = this.fb; Object.assign(this, { host, chId: id, began: false, helloSent: false, helloGot: false, done: false, iceQ: [], remoteSet: false, gotOffer: false, gotAnswer: false, opp: null });
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS }), uid = this.user.uid;
    pc.onicecandidate = (e) => { if (e.candidate) fs.addDoc(fs.collection(D, 'challenges', id, 'ice'), { from: uid, c: JSON.stringify(e.candidate.toJSON()) }).catch(() => {}); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.lost(); };
    const wire = (c) => { this.ch[c.label] = c; c.onmessage = (e) => this.recv(e.data); if (c.label === 'evt') { c.onopen = () => this.sayHello(); c.onclose = () => this.lost(); if (c.readyState === 'open') this.sayHello(); } };
    if (host) { wire(pc.createDataChannel('snap', { ordered: false, maxRetransmits: 0 })); wire(pc.createDataChannel('evt')); } else pc.ondatachannel = (e) => wire(e.channel);
    const ref = fs.doc(D, 'challenges', id), flush = () => { this.remoteSet = true; for (const c of this.iceQ) pc.addIceCandidate(c).catch(() => {}); this.iceQ = []; };
    this.rsubs.push(fs.onSnapshot(fs.collection(D, 'challenges', id, 'ice'), (qs) => qs.docChanges().forEach((ch) => { if (ch.type !== 'added') return; const d = ch.doc.data(); if (d.from === uid) return; const cand = JSON.parse(d.c); if (this.remoteSet) pc.addIceCandidate(cand).catch(() => {}); else this.iceQ.push(cand); })));
    this.connT = setTimeout(() => { if (!this.began) { this.toast('Could not connect (a strict network may need a TURN server).'); this.cleanupRTC(); } }, 25000);
    try {
      if (host) {
        const o = await pc.createOffer(); await pc.setLocalDescription(o); await fs.updateDoc(ref, { offer: { type: o.type, sdp: o.sdp } });
        this.rsubs.push(fs.onSnapshot(ref, (s) => { const d = s.data(); if (d && d.answer && !this.gotAnswer) { this.gotAnswer = true; pc.setRemoteDescription(d.answer).then(flush).catch(() => {}); } }));
      } else {
        this.rsubs.push(fs.onSnapshot(ref, async (s) => { const d = s.data(); if (d && d.offer && !this.gotOffer) { this.gotOffer = true; await pc.setRemoteDescription(d.offer); flush(); const a = await pc.createAnswer(); await pc.setLocalDescription(a); await fs.updateDoc(ref, { answer: { type: a.type, sdp: a.sdp } }); } }));
      }
    } catch (e) { this.toast('Connection error: ' + e.message); this.cleanupRTC(); }
  },
  cleanupRTC() {
    clearTimeout(this.connT); for (const u of this.rsubs) u(); this.rsubs = []; for (const k in this.ch) { try { this.ch[k].close(); } catch (e) { /* ignore */ } } this.ch = {}; if (this.pc) { try { this.pc.close(); } catch (e) { /* ignore */ } this.pc = null; } this.on = false;
  },
  sayHello() { if (this.helloSent) return; this.helloSent = true; this.send({ t: 'hello', el: G.element, name: this.me.name, elo: this.me.elo, photo: this.me.photo || '', uid: this.user.uid }); this.tryBegin(); },
  tryBegin() { if (this.began || !this.helloSent || !this.helloGot) return; this.began = true; clearTimeout(this.connT); this.on = true; OUI.close(); UI.startNet(G.element, this.opp.el, this.host, this.opp); },
  send(m) { const c = this.ch.evt; if (c && c.readyState === 'open') { try { c.send(JSON.stringify(m)); } catch (e) { /* ignore */ } } },
  tick(dt) {
    this.snapT += dt; if (this.snapT < 0.05 || !M.p || M.st === 'menu') return; this.snapT = 0; const m = JSON.stringify(this.snapOf(M.p));
    const ch = this.ch.snap && this.ch.snap.readyState === 'open' ? this.ch.snap : this.ch.evt; if (ch && ch.readyState === 'open') { try { ch.send(m); } catch (e) { /* ignore */ } }
  },
  snapOf(f) {
    const r = f.rag, c = f.cling;
    return { t: 's', n: ++this.seq, x: q2(f.x, 2), y: q2(f.y, 2), z: q2(f.z, 2), vx: q2(f.vx, 1), vy: q2(f.vy, 1), vz: q2(f.vz, 1), f: q2(f.face, 2), g: f.grounded ? 1 : 0, hp: Math.round(f.hp), fl: Math.round(f.flow), rg: r.on ? 1 : 0, rs: q2(r.spin, 2), ru: r.up ? 1 : 0, rt: q2(r.ut, 2),
      ko: f.ko ? 1 : 0, sn: f.stunT > 0 && !(f.frozenT > 0) ? 1 : 0, cl: c ? 1 : 0, cx: c ? c.nx : 0, cz: c ? c.nz : 0, mn: f.mantle ? 1 : 0, gl: f.glideT > 0 && !f.grounded ? 1 : 0, rd: f.ride ? 1 : 0, fz: f.frozenT > 0 ? 1 : 0, fd: f.flip ? f.flip.dir : 0, ac: f.act ? 1 : 0, dc: f.dashCh, mh: f.maxHp, dm: q2(f.dmgMul, 2), sc: f.stance | 0 };
  },
  recv(raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; } const e = M.e;
    if (m.t === 'hello') { this.opp = { el: ELS.includes(m.el) ? m.el : 'earth', name: String(m.name || 'Player').slice(0, 16), elo: +m.elo || 1000, photo: m.photo || '', uid: m.uid }; this.helloGot = true; this.tryBegin(); return; }
    if (!M.net || !e || !e.remote) return;
    if (m.t === 's') { if (m.n > (this.lastN || 0) || m.n < 20) { this.lastN = m.n; e.applySnap(m); } }
    else if (m.t === 'cast') e.remoteCast(m); else if (m.t === 'atk') e.remoteAtk(m); else if (m.t === 'dash') e.remoteDash(m); else if (m.t === 'spk') e.remoteSpike(m); else if (m.t === 'bld') e.remoteBoulder(m); else if (m.t === 'ridestop') e.stopRide(true);
    else if (m.t === 'ko') { e.ko = true; e.hp = 0; }
    else if (m.t === 'tu') { if (M.st === 'fight') roundOver(m.w === 0 ? 1 : m.w === 1 ? 0 : -1); }
    else if (m.t === 'next') M.net.peerR = Math.max(M.net.peerR, m.r);
    else if (m.t === 'bye') this.lost();
  },
  lost() {
    if (this.done) return; if (M.net && !M.net.over && M.st !== 'over' && G.mode === 'fight') { M.net.over = true; M.st = 'over'; UI.matchOver(true, 'Opponent left the match'); }
    else if (!this.began) this.toast('Connection lost.'); this.cleanupRTC();
  },
  leave() { if (M.net && !M.net.over && M.st !== 'over' && this.began) { this.send({ t: 'bye' }); M.net.over = true; this.finish(false); } this.cleanupRTC(); M.net = null; },
  /* ranking: each player updates only their own record (Elo, K=24). */
  async finish(won) {
    if (this.done || !this.me || !this.opp) return; this.done = true; const { fs, D } = this.fb, opp = this.opp, ref = fs.doc(D, 'users', this.user.uid);
    try {
      const res = await fs.runTransaction(D, async (tx) => {
        const cur = (await tx.get(ref)).data(), ex = 1 / (1 + Math.pow(10, (opp.elo - cur.elo) / 400)), d = Math.round(24 * ((won ? 1 : 0) - ex)), elo = Math.max(100, cur.elo + d);
        tx.update(ref, { elo, wins: cur.wins + (won ? 1 : 0), losses: cur.losses + (won ? 0 : 1), element: G.element, seen: fs.serverTimestamp() }); return { elo, d, wins: cur.wins + (won ? 1 : 0), losses: cur.losses + (won ? 0 : 1) };
      });
      Object.assign(this.me, { elo: res.elo, wins: res.wins, losses: res.losses }); this.resultTxt = `Ranking ${res.d >= 0 ? '+' : ''}${res.d}  ·  ${res.elo}`; const o = $('overS'); if (o) o.textContent += '  ·  ' + this.resultTxt;
      fs.updateDoc(fs.doc(D, 'challenges', this.chId), { status: 'done' }).catch(() => {});
    } catch (e) { console.error(e); }
  },
};

/* ============ online screens ============ */
const OUI = {
  tab: 'acct', open: false, cache: {},
  init() {
    $('btnOnline').onclick = () => { Snd.init(); Snd.play('ui'); this.show(); };
    $('olClose').onclick = () => this.close();
    document.querySelectorAll('#olTabs [data-tab]').forEach((b) => { b.onclick = () => { this.tab = b.dataset.tab; this.render(); }; });
    $('olBody').addEventListener('click', (e) => this.click(e));
    $('olBody').addEventListener('change', (e) => { if (e.target.id === 'olFile' && e.target.files[0]) Net.setPhoto(e.target.files[0]); });
    $('olBody').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'olQ') this.doSearch(); });
  },
  async show() { this.open = true; $('online').classList.add('show'); this.render(); if (await Net.init()) this.render(); },
  close() { this.open = false; $('online').classList.remove('show'); },
  msg(t) { const m = $('olMsg'); if (m) m.textContent = t || ''; },
  badge() { const b = $('btnOnline'); if (b) b.dataset.n = Net.incoming.length || ''; },
  av(u, cls) { return u && u.photo ? `<img class="${cls || 'pf'}" src="${esc(u.photo)}" alt="">` : `<span class="${cls || 'pf'} ph">${esc((u && u.name || '?')[0] || '?').toUpperCase()}</span>`; },
  row(u, extra) { return `<div class="pl">${this.av(u)}<div class="pn"><b>${esc(u.name)}</b><i>${esc((u.element || '').toUpperCase())} · ${u.wins || 0}W ${u.losses || 0}L</i></div><span class="elo">${u.elo || 1000}</span>${extra || ''}</div>`; },
  render() {
    if (!this.open) return; document.querySelectorAll('#olTabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const B = $('olBody'), keep = document.activeElement && document.activeElement.id; if (keep === 'olQ' || keep === 'olEm' || keep === 'olPw' || keep === 'olNm') return;
    if (!Net.configured()) { B.innerHTML = `<p class="note"><b>Online play is not set up yet.</b><br>Open <code>netconfig.js</code>, paste your Firebase web config and Cloudinary cloud name + unsigned upload preset, then reload. Rules for Firestore are in <code>firebase/firestore.rules</code>.</p>`; return; }
    if (!Net.ready) { B.innerHTML = '<p class="note">Loading…</p>'; return; }
    if (!Net.user) { if (this.tab !== 'acct') this.tab = 'acct'; B.innerHTML = `<div class="form"><input id="olEm" type="email" placeholder="Email" autocomplete="email"><input id="olPw" type="password" placeholder="Password (6+)" autocomplete="current-password"><div class="row2"><button data-a="signin">SIGN IN</button><button data-a="signup">CREATE ACCOUNT</button></div><button data-a="google" class="alt">CONTINUE WITH GOOGLE</button></div>`; return; }
    if (!Net.me) { B.innerHTML = `<div class="form"><p class="note">Pick the name other players will search for.</p><input id="olNm" placeholder="Username (3-16, letters/numbers/_)" maxlength="16"><button data-a="mkprofile">CREATE PROFILE</button><button data-a="signout" class="alt">SIGN OUT</button></div>`; return; }
    if (this.tab === 'acct') {
      B.innerHTML = `<div class="me">${this.av(Net.me, 'pf big')}<div><h3>${esc(Net.me.name)}</h3><p>Ranking <b>${Net.me.elo}</b>${Net.rank ? ' · #' + Net.rank : ''} · ${Net.me.wins}W ${Net.me.losses}L</p></div></div><label class="up">Change photo<input id="olFile" type="file" accept="image/*" hidden></label><button data-a="signout" class="alt">SIGN OUT</button>`; Net.myRank().then(() => { if (this.open && this.tab === 'acct' && Net.rank) { const p = B.querySelector('.me p'); if (p) p.innerHTML = `Ranking <b>${Net.me.elo}</b> · #${Net.rank} · ${Net.me.wins}W ${Net.me.losses}L`; } });
    } else if (this.tab === 'play') {
      B.innerHTML = `<div class="srch"><input id="olQ" placeholder="Search player name"><button data-a="search">SEARCH</button></div><div id="olRes">${this.cache.res || '<p class="note">Search a name, or press search with it empty to see recently active players.</p>'}</div>`;
    } else if (this.tab === 'rank') {
      B.innerHTML = '<p class="note">Loading…</p>'; Net.leaderboard().then((l) => { if (this.tab !== 'rank' || !this.open) return; B.innerHTML = l.map((u, i) => `<div class="pl ${u.uid === Net.user.uid ? 'self' : ''}"><span class="rk">${i + 1}</span>${this.av(u)}<div class="pn"><b>${esc(u.name)}</b><i>${u.wins || 0}W ${u.losses || 0}L</i></div><span class="elo">${u.elo || 1000}</span>${u.uid !== Net.user.uid ? `<button class="mini" data-a="ch" data-u="${esc(u.uid)}">⚔</button>` : ''}</div>`).join('') || '<p class="note">No players yet.</p>'; this.cache.users = Object.fromEntries(l.map((u) => [u.uid, u])); }).catch((e) => { B.innerHTML = `<p class="note">${esc(e.message)}</p>`; });
    } else {
      const inc = Net.incoming.map((c) => `<div class="pl">${this.av({ name: c.fromName, photo: c.fromPhoto })}<div class="pn"><b>${esc(c.fromName)}</b><i>${esc((c.fromEl || '').toUpperCase())} · ${c.fromElo || 1000}</i></div><button class="mini ok" data-a="acc" data-id="${esc(c.id)}">ACCEPT</button><button class="mini" data-a="dec" data-id="${esc(c.id)}">✕</button></div>`).join('');
      const out = Net.outgoing.map((c) => `<div class="pl"><div class="pn"><b>${esc(c.toName)}</b><i>waiting… keep this open</i></div><button class="mini" data-a="can" data-id="${esc(c.id)}">CANCEL</button></div>`).join('');
      B.innerHTML = `<h4>INCOMING</h4>${inc || '<p class="note">No challenges.</p>'}<h4>SENT</h4>${out || '<p class="note">None.</p>'}`;
    }
  },
  async doSearch() {
    const t = $('olQ').value; const res = $('olRes'); res.innerHTML = '<p class="note">Searching…</p>';
    try { const l = (await Net.search(t)).filter((u) => u.uid !== Net.user.uid); this.cache.users = Object.fromEntries(l.map((u) => [u.uid, u])); this.cache.res = l.map((u) => this.row(u, `<i class="dot ${Net.isOnline(u) ? 'on' : ''}"></i><button class="mini ok" data-a="ch" data-u="${esc(u.uid)}">CHALLENGE</button>`)).join('') || '<p class="note">No players found.</p>'; res.innerHTML = this.cache.res; } catch (e) { res.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
  },
  click(e) {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; Snd.play('ui');
    if (a === 'signin') Net.signIn($('olEm').value.trim(), $('olPw').value); else if (a === 'signup') Net.signUp($('olEm').value.trim(), $('olPw').value); else if (a === 'google') Net.google();
    else if (a === 'signout') Net.signOut(); else if (a === 'mkprofile') Net.createProfile($('olNm').value); else if (a === 'search') this.doSearch();
    else if (a === 'ch') { const u = (this.cache.users || {})[b.dataset.u]; if (u) Net.challenge(u); }
    else if (a === 'acc') Net.accept(Net.incoming.find((c) => c.id === b.dataset.id)); else if (a === 'dec') Net.decline(Net.incoming.find((c) => c.id === b.dataset.id)); else if (a === 'can') Net.cancel(b.dataset.id);
  },
};
