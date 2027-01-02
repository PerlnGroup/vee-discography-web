/* ═══════════════════════════════════════════════════════════════
 *  VEE DISCOGRAPHY — โหมด Car (จอรถยนต์)
 *  - จอแนวนอน ธีมมืด ปุ่มใหญ่ เบาเครื่อง (ไม่มีแอนิเมชัน/เงา/เบลอ)
 *  - สุ่มเล่นทั้งคลังแบบจัดลิสต์ล่วงหน้า + ปุ่มสุ่มใหม่
 *  - โหลดอัลบั้มเก็บในเครื่อง ฟังได้ไม่ต้องใช้เน็ต
 *  - ขอสิทธิ์ Google ครั้งเดียว/ชั่วโมง และโหลดเพลงล่วงหน้าก่อนสิทธิ์หมดอายุ
 *  ใช้ Music.api จาก music.js และ helper จาก index.html: esc, toast, S
 * ═══════════════════════════════════════════════════════════════ */
(function () {
  const AUTO_KEY = 'vee_car_auto', RECENT_KEY = 'vee_car_recent', OFFONLY_KEY = 'vee_car_offonly';
  const C = { open: false, tab: 'radio', radio: null, radioMode: false, filling: false, q: '', limit: 60,
    dl: { queue: [], cur: null, pct: 0, n: 0, i: 0 }, autoDone: false, lastTime: 0, renewAt: 0, timer: null };
  const A = () => Music.api;
  const M = () => Music.api.M;
  const ls = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const online = () => navigator.onLine !== false;
  const gb = b => (b / 1073741824).toFixed(b >= 10737418240 ? 0 : 1) + ' GB';
  const mbx = b => Math.round(b / 1048576) + ' MB';

  const css = `
  body.car-on{overflow:hidden}
  body.car-on #mp-bar{display:none!important}
  #car{position:fixed;inset:0;z-index:960;background:#0b0f17;color:#e8ecf3;display:none;font-size:16px;
    -webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
  body.car-on #car{display:grid;grid-template-columns:minmax(300px,40%) 1fr}
  #car button{font-family:inherit;color:inherit;cursor:pointer;touch-action:manipulation}
  .car-np{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px 18px;border-right:1px solid #1f2633;min-height:0}
  .car-cover{width:min(36vh,30vw);height:min(36vh,30vw);border-radius:12px;background:#161c28;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:64px;flex-shrink:0}
  .car-cover img{width:100%;height:100%;object-fit:cover}
  .car-title{font-size:22px;font-weight:800;text-align:center;line-height:1.25;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .car-sub{font-size:15px;color:#9aa4b5;text-align:center;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .car-prog{width:100%;display:flex;align-items:center;gap:10px;font-size:13px;color:#9aa4b5}
  .car-bar{flex:1;height:26px;display:flex;align-items:center;cursor:pointer}
  .car-bar i{display:block;width:100%;height:8px;border-radius:4px;background:#263042;overflow:hidden}
  .car-bar b{display:block;height:100%;width:0;background:var(--accent,#e94560)}
  .car-ctl{display:flex;align-items:center;justify-content:center;gap:18px}
  .car-ctl button{background:#1a2130;border:none;border-radius:50%;width:76px;height:76px;font-size:30px;display:flex;align-items:center;justify-content:center}
  .car-ctl button.big{width:96px;height:96px;font-size:40px;background:var(--accent,#e94560);color:#fff}
  .car-ctl button:active,.car-tab:active,.car-row:active,.car-act:active{filter:brightness(1.35)}
  .car-start{background:var(--accent,#e94560)!important;color:#fff;border:none;border-radius:16px;padding:18px 26px;font-size:22px;font-weight:800}
  .car-side{display:flex;flex-direction:column;min-width:0;min-height:0}
  .car-tabs{display:flex;gap:6px;padding:10px 10px 8px;border-bottom:1px solid #1f2633;align-items:center}
  .car-tab{flex:1;background:#151b27;border:none;border-radius:12px;height:54px;font-size:17px;font-weight:700;white-space:nowrap}
  .car-tab.on{background:#263042;color:#fff;box-shadow:inset 0 -3px 0 var(--accent,#e94560)}
  .car-x{flex:0 0 64px!important;font-size:22px!important}
  .car-body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 12px 20px}
  .car-row{display:flex;align-items:center;gap:12px;padding:8px 10px;border-radius:12px;background:#121825;margin-bottom:6px;min-height:64px}
  .car-row.on{background:#22304a}
  .car-row .th{width:52px;height:52px;border-radius:8px;background:#1c2433;overflow:hidden;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:22px}
  .car-row .th img{width:100%;height:100%;object-fit:cover}
  .car-row .tx{flex:1;min-width:0}
  .car-row .t1{font-weight:700;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .car-row .t2{font-size:13px;color:#9aa4b5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .car-row .no{width:30px;text-align:right;color:#6f7a8c;font-size:14px;flex-shrink:0}
  .car-act{background:#1d2535;border:none;border-radius:12px;min-width:58px;height:50px;font-size:20px;flex-shrink:0;padding:0 10px}
  .car-act.ok{color:#5fd38d}
  .car-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
  .car-btn{background:#1d2535;border:none;border-radius:12px;height:52px;padding:0 18px;font-size:17px;font-weight:700}
  .car-btn.pri{background:var(--accent,#e94560);color:#fff}
  .car-chk{display:flex;align-items:center;gap:10px;font-size:16px;padding:8px 4px}
  .car-chk input{width:26px;height:26px;accent-color:var(--accent,#e94560)}
  .car-h{font-size:14px;color:#9aa4b5;margin:14px 4px 8px;font-weight:700}
  .car-note{font-size:14px;color:#9aa4b5;line-height:1.6;padding:6px 4px}
  .car-search{flex:1;min-width:160px;height:52px;border-radius:12px;border:1px solid #263042;background:#121825;color:#e8ecf3;font-size:17px;padding:0 14px}
  .car-meter{height:12px;border-radius:6px;background:#263042;overflow:hidden;margin:6px 0 4px}
  .car-meter b{display:block;height:100%;background:#5fd38d}
  @media (max-aspect-ratio:1/1){
    body.car-on #car{grid-template-columns:1fr;grid-template-rows:auto 1fr}
    .car-np{border-right:none;border-bottom:1px solid #1f2633;flex-direction:row;flex-wrap:wrap}
    .car-cover{width:96px;height:96px;font-size:36px}
    .car-ctl button{width:60px;height:60px;font-size:24px}.car-ctl button.big{width:72px;height:72px;font-size:30px}
  }`;

  let root = null;
  function mount() {
    if (root) return;
    A().mount();
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'car';
    root.innerHTML = `<div class="car-np" id="car-np"></div>
      <div class="car-side">
        <div class="car-tabs">
          <button class="car-tab" data-tab="radio" onclick="Car.tab('radio')">🔀 สุ่มเพลง</button>
          <button class="car-tab" data-tab="albums" onclick="Car.tab('albums')">💿 อัลบั้ม</button>
          <button class="car-tab" data-tab="saved" onclick="Car.tab('saved')">⬇️ ในเครื่อง</button>
          <button class="car-tab car-x" onclick="Car.close()" title="ออกจากโหมด Car">✕</button>
        </div>
        <div class="car-body" id="car-body"></div>
      </div>`;
    document.body.appendChild(root);
    // แตะอะไรก็ได้ในโหมด Car ขณะสิทธิ์ Google ใกล้หมด → ต่ออายุสิทธิ์ (ต้องทำตอนแตะ ไม่งั้นป๊อปอัปโดนบล็อก)
    root.addEventListener('pointerdown', () => {
      const left = A().tokLeft();
      if (online() && A().clientId() && left < 15 * 60000 && Date.now() - C.renewAt > 60000 && M().idx >= 0) { C.renewAt = Date.now(); A().renewAuth(); }
    }, true);
  }

  // ── ข้อมูลอัลบั้ม (ออนไลน์จาก index · ออฟไลน์จากที่เก็บไว้) ──────────
  function recs() {
    const out = {};
    const off = A().offMeta();
    Object.keys(off).forEach(id => { const a = off[id]; out[id] = { artist: a.artist, album: a.album, image: a.image, year: a.year, rank: a.rank, tracks: (a.tracks || []).length, titles: (a.tracks || []).map(t => t.title) }; });
    const ix = M().index && M().index.records;
    if (ix) Object.keys(ix).forEach(id => { out[id] = Object.assign({}, out[id] || {}, ix[id]); });
    return out;
  }
  const rk = a => (a.rank == null ? 1e9 : a.rank);
  function albumList() {
    const r = recs();
    return Object.keys(r).filter(id => (r[id].tracks || 0) > 0).map(id => Object.assign({ id: id }, r[id]))
      .sort((a, b) => rk(a) - rk(b) || String(a.artist || '').localeCompare(String(b.artist || ''), 'th'));
  }
  const isSaved = id => !!A().offMeta()[id];

  // ── สุ่มทั้งคลัง (จัดลิสต์ล่วงหน้า) ─────────────────────────────────
  function buildRadio() {
    const offOnly = ls(OFFONLY_KEY, '0') === '1' || !online();
    const r = recs();
    const ids = Object.keys(r).filter(id => (r[id].tracks || 0) > 0 && (!offOnly || isSaved(id)));
    let items = [];
    ids.forEach(id => { for (let i = 0; i < r[id].tracks; i++) items.push({ id: id, i: i }); });
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    // ไม่ให้อัลบั้มเดียวกันมาติดกัน
    for (let k = 1; k < items.length; k++) {
      if (items[k].id !== items[k - 1].id) continue;
      for (let j = k + 1; j < items.length; j++) if (items[j].id !== items[k - 1].id) { [items[k], items[j]] = [items[j], items[k]]; break; }
    }
    items = items.slice(0, 400);
    C.radio = { list: items, ptr: 0, offOnly: offOnly };
    return items.length;
  }

  async function resolveNext() {
    const R = C.radio;
    while (R && R.ptr < R.list.length) {
      const it = R.list[R.ptr++];
      try {
        const q = await A().tracksOf(it.id);
        const t = q[it.i];
        if (!t) continue;
        const f = A().pickFile(t);
        if (!f) continue;
        if ((R.offOnly || !online()) && !M().off.has(f.id)) continue;
        return Object.assign({}, t);
      } catch (e) { if (!online()) continue; }
    }
    return null;
  }

  async function fill() {
    if (!C.radioMode || C.filling) return;
    C.filling = true;
    try {
      while (C.radioMode && M().queue === C.radioQueue && M().queue.length - M().idx <= 3) {
        const t = await resolveNext();
        if (!t) break;
        if (M().queue !== C.radioQueue) break;     // ระหว่างรอมีการเปิดอัลบั้มอื่น
        M().queue.push(t);
      }
    } finally { C.filling = false; }
    if (C.tab === 'radio') renderBody();
  }

  async function startRadio() {
    A().unlock(); if (online()) A().primeAuth();    // เรียกตอนแตะ (ก่อน await)
    if (!buildRadio()) { toast(C.radio && C.radio.offOnly ? 'ยังไม่มีอัลบั้มที่โหลดเก็บไว้ในเครื่อง' : 'ยังไม่มีเพลงในคลัง', 'info'); return; }
    C.radioMode = false;
    if (M().idx < 0) renderNP(true);
    const first = await resolveNext();
    if (!first) { toast('หาเพลงที่เล่นได้ไม่เจอ', 'error'); renderNP(); return; }
    C.radioQueue = [first]; C.radioQueue.externalFill = true; C.radioMode = true;
    A().playQueue(C.radioQueue, 0);
    fill();
    C.tab = 'radio'; renderTabs(); renderBody();
  }

  // ── เล่นอัลบั้ม ───────────────────────────────────────────────────
  async function playAlbum(id) {
    A().unlock(); if (online() && !isSaved(id)) A().primeAuth();
    C.radioMode = false;
    try {
      const q = await A().tracksOf(id);
      if (!q.length) { toast('อัลบั้มนี้ไม่มีไฟล์เพลง', 'info'); return; }
      A().playQueue(q.map(t => Object.assign({}, t)), 0);
      pushRecent(id);
    } catch (e) { toast((e && e.message) || 'เปิดอัลบั้มไม่ได้', 'error'); }
  }
  function pushRecent(id) {
    let r = []; try { r = JSON.parse(ls(RECENT_KEY, '[]')) || []; } catch (e) {}
    r = [id].concat(r.filter(x => x !== id)).slice(0, 8);
    lsSet(RECENT_KEY, JSON.stringify(r));
  }

  // ── โหลดเก็บในเครื่อง ─────────────────────────────────────────────
  function download(id) {
    if (isSaved(id) || C.dl.queue.indexOf(id) >= 0 || C.dl.cur === id) return;
    if (!online()) { toast('ต้องต่อเน็ตก่อนจึงจะโหลดได้', 'info'); return; }
    A().primeAuth();
    C.dl.queue.push(id);
    renderBody();
    runDl();
  }
  async function runDl() {
    if (C.dl.cur) return;
    const id = C.dl.queue.shift(); if (!id) return;
    C.dl.cur = id; C.dl.pct = 0;
    try {
      await A().downloadAlbum(id, p => { C.dl.pct = p.pct; C.dl.i = p.i; C.dl.n = p.n; updDl(); });
      const a = recs()[id] || {}; toast('⬇️ เก็บ "' + (a.album || id) + '" ไว้ในเครื่องแล้ว', 'success');
    } catch (e) {
      const m = (e && e.message) || '';
      toast(/quota/i.test(m) || (e && e.name === 'QuotaExceededError') ? 'พื้นที่ในเครื่องไม่พอ — ลบอัลบั้มที่ไม่ฟังแล้วก่อน' : 'โหลดไม่สำเร็จ: ' + (m === 'NEED_TAP' ? 'แตะ ⬇️ อีกครั้งเพื่อยืนยันสิทธิ์ Google' : m), 'error');
    }
    C.dl.cur = null;
    renderBody();
    runDl();
  }
  function updDl() { const el = root && root.querySelector('[data-dl="' + C.dl.cur + '"]'); if (el) el.textContent = C.dl.pct + '%'; }
  async function remove(id) {
    const a = recs()[id] || {};
    if (!confirm('ลบ "' + (a.album || id) + '" ออกจากเครื่อง?\n(ไฟล์ใน Google Drive ไม่หาย)')) return;
    await A().removeAlbum(id);
    renderBody();
  }

  // ── วาดหน้าจอ ─────────────────────────────────────────────────────
  function renderTabs() { root.querySelectorAll('.car-tab[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === C.tab)); }

  function renderNP(loading) {
    const el = document.getElementById('car-np'); if (!el) return;
    const m = M(), t = m.queue[m.idx];
    if (C.radioMode && m.queue !== C.radioQueue) C.radioMode = false;   // เปิดอัลบั้มจากที่อื่นแล้ว
    if (!t) {
      el.innerHTML = `<div class="car-cover">🚗</div>
        <div class="car-title">โหมด Car</div>
        <div class="car-sub">${loading ? 'กำลังเตรียมเพลง…' : 'แตะเพื่อเริ่มฟัง'}</div>
        <button class="car-start" onclick="Car.radio()" ${loading ? 'disabled' : ''}>🔀 เริ่มสุ่มเพลง</button>
        <div class="car-note" style="text-align:center">${online() ? '' : '📴 ออฟไลน์ — เล่นได้เฉพาะอัลบั้มที่โหลดเก็บไว้'}</div>`;
      return;
    }
    const au = A().audio();
    const busy = m.loadingId != null;
    el.innerHTML = `<div class="car-cover">${t.image ? `<img src="${esc(t.image)}" alt="">` : '🎵'}</div>
      <div class="car-title">${busy ? '⏳ ' : ''}${esc(t.title)}</div>
      <div class="car-sub">${esc([t.artist, t.album].filter(Boolean).join(' · '))}</div>
      <div class="car-prog"><span id="car-cur">0:00</span><div class="car-bar" id="car-bar"><i><b id="car-fill"></b></i></div><span id="car-dur">0:00</span></div>
      <div class="car-ctl">
        <button onclick="Music.prev()" title="ก่อนหน้า">⏮</button>
        <button class="big" id="car-play" onclick="Music.toggle()">${au && !au.paused && au.src && !au.src.startsWith('data:') ? '⏸' : '▶'}</button>
        <button onclick="Music.next()" title="ถัดไป">⏭</button>
      </div>
      <div class="car-sub">${C.radioMode ? '🔀 สุ่มทั้งคลัง' : '💿 ทั้งอัลบั้ม'} · เพลงที่ ${m.idx + 1}${C.radioMode ? '' : '/' + m.queue.length}</div>
      ${C.radioMode ? '' : `<div class="car-sub">ต่อไป: ${nextAlbumLabel()}</div>`}`;
    document.getElementById('car-bar').addEventListener('click', e => {
      const a = A().audio(); if (!a || !a.duration) return;
      const r = e.currentTarget.getBoundingClientRect();
      a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * a.duration;
    });
    updTime();
  }

  function nextAlbumLabel() {
    const aq = Music.albumQueue();
    if (aq.length) { const a = recs()[aq[0]] || {}; return '💿 ' + esc(a.album || aq[0]); }
    const m = Music.afterMode();
    return m === 'stop' ? '⏹ หยุดเมื่อจบอัลบั้ม' : m === 'catalog' ? '➡️ อัลบั้มถัดไปตาม Catalog' : '🔀 สุ่มอัลบั้มอื่น';
  }

  function updTime() {
    const a = A().audio(); if (!a) return;
    const f = document.getElementById('car-fill'); if (!f) return;
    const d = a.duration || 0, c = a.currentTime || 0;
    f.style.width = d ? (c / d * 100).toFixed(1) + '%' : '0';
    document.getElementById('car-cur').textContent = A().mmss(c);
    document.getElementById('car-dur').textContent = A().mmss(d);
  }

  function row(a, extra) {
    const saved = isSaved(a.id), dl = C.dl.cur === a.id, queued = C.dl.queue.indexOf(a.id) >= 0;
    const act = saved ? `<button class="car-act ok" onclick="event.stopPropagation()" title="อยู่ในเครื่องแล้ว">✓</button>`
      : dl ? `<button class="car-act" data-dl="${esc(a.id)}" onclick="event.stopPropagation()">${C.dl.pct}%</button>`
      : queued ? `<button class="car-act" onclick="event.stopPropagation()">⏳</button>`
      : online() ? `<button class="car-act" onclick="event.stopPropagation();Car.download('${esc(a.id)}')" title="โหลดเก็บในเครื่อง">⬇️</button>` : '';
    const t = M().queue[M().idx];
    const inQ = Music.albumQueue().indexOf(a.id) >= 0;
    const qb = extra ? '' : `<button class="car-act${inQ ? ' ok' : ''}" onclick="event.stopPropagation();Car.queue('${esc(a.id)}')" title="ต่อคิวเล่นหลังอัลบั้มนี้">${inQ ? '✓➕' : '➕'}</button>`;
    return `<div class="car-row${t && t.recordId === a.id ? ' on' : ''}" onclick="Car.play('${esc(a.id)}')">
      <div class="th">${a.image ? `<img loading="lazy" src="${esc(a.image)}" alt="">` : '💿'}</div>
      <div class="tx"><div class="t1">${esc(a.album || a.id)}</div><div class="t2">${esc([a.artist, a.year, (a.tracks || 0) + ' เพลง'].filter(Boolean).join(' · '))}</div></div>
      ${qb}${extra || act}</div>`;
  }

  function renderBody() {
    const body = document.getElementById('car-body'); if (!body) return;
    const keepScroll = body.dataset.tab === C.tab ? body.scrollTop : 0;
    body.dataset.tab = C.tab;
    if (C.tab === 'radio') body.innerHTML = radioHtml();
    else if (C.tab === 'albums') body.innerHTML = albumsHtml();
    else body.innerHTML = savedHtml();
    body.scrollTop = keepScroll;
    if (C.tab === 'saved') usage();
    const s = document.getElementById('car-q');
    if (s && C.focusQ) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); C.focusQ = false; }
  }

  function radioHtml() {
    const offOnly = ls(OFFONLY_KEY, '0') === '1';
    let h = `<div class="car-tools">
      <button class="car-btn pri" onclick="Car.radio()">🔀 ${C.radioMode ? 'สุ่มใหม่' : 'เริ่มสุ่มทั้งคลัง'}</button>
      <label class="car-chk"><input type="checkbox" ${offOnly ? 'checked' : ''} onchange="Car.offOnly(this.checked)"> เฉพาะที่โหลดไว้ในเครื่อง</label></div>`;
    if (!C.radioMode || !C.radio) return h + `<div class="car-note">กด 🔀 แล้วระบบจะสุ่มเพลงจากทุกอัลบั้มต่อกันไปเรื่อย ๆ ไม่ซ้ำอัลบั้มติดกัน · อยากเปลี่ยนชุดก็กด "สุ่มใหม่"</div>`;
    const m = M(), r = recs();
    const up = [];
    for (let k = m.idx + 1; k < m.queue.length && up.length < 30; k++) { const t = m.queue[k]; up.push({ title: t.title, sub: [t.artist, t.album].filter(Boolean).join(' · '), image: t.image, q: k }); }
    for (let p = C.radio.ptr; p < C.radio.list.length && up.length < 30; p++) {
      const it = C.radio.list[p], a = r[it.id] || {};
      if (C.radio.offOnly && !isSaved(it.id)) continue;
      up.push({ title: (a.titles && a.titles[it.i]) || ('เพลงที่ ' + (it.i + 1)), sub: [a.artist, a.album].filter(Boolean).join(' · '), image: a.image });
    }
    h += `<div class="car-h">ถัดไป (${Math.max(0, C.radio.list.length - C.radio.ptr) + Math.max(0, m.queue.length - m.idx - 1)} เพลงในลิสต์)</div>`;
    h += up.map((u, n) => `<div class="car-row"${u.q != null ? ` onclick="Car.jump(${u.q})"` : ''}>
      <span class="no">${n + 1}</span>
      <div class="th">${u.image ? `<img loading="lazy" src="${esc(u.image)}" alt="">` : '🎵'}</div>
      <div class="tx"><div class="t1">${esc(u.title)}</div><div class="t2">${esc(u.sub)}</div></div></div>`).join('');
    return h;
  }

  function albumsHtml() {
    const q = C.q.trim().toLowerCase();
    let list = albumList();
    if (!online()) list = list.filter(a => isSaved(a.id));
    if (q) list = list.filter(a => (String(a.album || '') + ' ' + String(a.artist || '')).toLowerCase().indexOf(q) >= 0);
    let h = `<div class="car-tools"><input class="car-search" id="car-q" placeholder="🔎 ค้นหาอัลบั้ม / ศิลปิน" value="${esc(C.q)}" oninput="Car.search(this.value)"></div>`;
    if (!q) h += afterHtml();
    if (!q) {
      let rec = []; try { rec = JSON.parse(ls(RECENT_KEY, '[]')) || []; } catch (e) {}
      const r = recs(); rec = rec.filter(id => r[id] && (online() || isSaved(id))).slice(0, 4);
      if (rec.length) h += `<div class="car-h">ฟังล่าสุด</div>` + rec.map(id => row(Object.assign({ id: id }, r[id]))).join('') + `<div class="car-h">ทุกอัลบั้ม (${list.length})</div>`;
    }
    h += list.slice(0, C.limit).map(a => row(a)).join('');
    if (list.length > C.limit) h += `<button class="car-btn" style="width:100%" onclick="Car.more()">แสดงเพิ่ม (${list.length - C.limit})</button>`;
    if (!list.length) h += `<div class="car-note">${online() ? 'ไม่พบอัลบั้ม' : '📴 ออฟไลน์ — ยังไม่มีอัลบั้มที่โหลดเก็บไว้'}</div>`;
    return h;
  }

  function afterHtml() {
    const m = Music.afterMode(), aq = Music.albumQueue(), r = recs();
    const b = (v, l) => `<button class="car-btn${m === v ? ' pri' : ''}" onclick="Music.setAfterMode('${v}')">${l}</button>`;
    let h = `<div class="car-h">เมื่อจบอัลบั้ม</div><div class="car-tools">${b('random', '🔀 สุ่มอัลบั้ม')}${b('catalog', '➡️ ตาม Catalog')}${b('stop', '⏹ หยุด')}</div>`;
    if (aq.length) {
      h += `<div class="car-h">คิวอัลบั้มถัดไป (${aq.length})</div>` + aq.map((id, i) => { const a = r[id] || {}; return `<div class="car-row">
        <span class="no">${i + 1}</span><div class="th">${a.image ? `<img loading="lazy" src="${esc(a.image)}" alt="">` : '💿'}</div>
        <div class="tx"><div class="t1">${esc(a.album || id)}</div><div class="t2">${esc(a.artist || '')}</div></div>
        ${i ? `<button class="car-act" onclick="Music.moveAlbum('${esc(id)}',-1)" title="เลื่อนขึ้น">▲</button>` : ''}
        <button class="car-act" onclick="Music.unqueueAlbum('${esc(id)}')" title="เอาออกจากคิว">✕</button></div>`; }).join('');
    } else h += `<div class="car-note">กด ➕ ที่อัลบั้มเพื่อต่อคิวฟังหลังอัลบั้มที่กำลังเล่น</div>`;
    return h;
  }

  function savedHtml() {
    const off = A().offMeta();
    const ids = Object.keys(off).sort((a, b) => rk(off[a]) - rk(off[b]));
    const total = ids.reduce((s, id) => s + (off[id].bytes || 0), 0);
    let h = `<div class="car-h">พื้นที่ในเครื่อง</div>
      <div class="car-note" id="car-usage">อัลบั้มที่เก็บไว้ ${ids.length} อัลบั้ม · ${mbx(total)}</div>
      <div class="car-meter"><b id="car-meter" style="width:0"></b></div>`;
    if (C.dl.cur || C.dl.queue.length) {
      const a = recs()[C.dl.cur] || {};
      h += `<div class="car-h">กำลังโหลด</div><div class="car-note">⬇️ ${esc(a.album || '')} — เพลง ${C.dl.i}/${C.dl.n || '?'} · <span data-dl="${esc(C.dl.cur || '')}">${C.dl.pct}%</span>${C.dl.queue.length ? ' · รออีก ' + C.dl.queue.length + ' อัลบั้ม' : ''}</div>`;
    }
    h += `<div class="car-tools" style="margin-top:10px">
      <button class="car-btn" onclick="Car.offOnly(true);Car.radio()">🔀 สุ่มเฉพาะที่โหลดไว้</button></div>`;
    h += ids.length ? ids.map(id => row(Object.assign({ id: id }, off[id], { tracks: (off[id].tracks || []).length }),
      `<span style="font-size:13px;color:#9aa4b5;flex-shrink:0">${mbx(off[id].bytes || 0)}</span><button class="car-act" onclick="event.stopPropagation();Car.remove('${esc(id)}')" title="ลบออกจากเครื่อง">🗑</button>`)).join('')
      : `<div class="car-note">ยังไม่มีอัลบั้มในเครื่อง — ไปที่แท็บ 💿 อัลบั้ม แล้วกด ⬇️ ที่อัลบั้มที่อยากฟังตอนไม่มีเน็ต (อัลบั้มละประมาณ 250–350 MB)</div>`;
    h += `<div class="car-h">ตั้งค่าเครื่องนี้</div>
      <label class="car-chk"><input type="checkbox" ${ls(AUTO_KEY, '0') === '1' ? 'checked' : ''} onchange="Car.setAuto(this.checked)"> เปิดโหมด Car อัตโนมัติเมื่อเปิดแอปในเครื่องนี้</label>
      <div class="car-note">สิทธิ์ Google อยู่ได้ครั้งละ 1 ชั่วโมง — แอปจำไว้ให้ ปิด/เปิดใหม่ไม่ต้องขอซ้ำ และจะโหลดเพลงถัดไปเก็บไว้ก่อนสิทธิ์หมด ถ้าหมดแล้ว แตะจอครั้งเดียวก็ต่ออายุได้ · อัลบั้มที่โหลดเก็บไว้ไม่ต้องใช้สิทธิ์เลย</div>`;
    return h;
  }

  async function usage() {
    try {
      if (!navigator.storage || !navigator.storage.estimate) return;
      const e = await navigator.storage.estimate();
      const el = document.getElementById('car-usage'), mt = document.getElementById('car-meter');
      if (!el || !e.quota) return;
      const off = A().offMeta(); const n = Object.keys(off).length;
      el.textContent = `อัลบั้มที่เก็บไว้ ${n} อัลบั้ม · ใช้ไป ${gb(e.usage || 0)} · เก็บเพิ่มได้อีกประมาณ ${gb(Math.max(0, e.quota - (e.usage || 0)))} (~${Math.floor(Math.max(0, e.quota - (e.usage || 0)) / (300 * 1048576))} อัลบั้ม)`;
      mt.style.width = Math.min(100, (e.usage || 0) / e.quota * 100).toFixed(1) + '%';
    } catch (err) {}
  }

  // ── เปิด/ปิด ──────────────────────────────────────────────────────
  function open() {
    if (!window.Music || !Music.api) return;
    mount();
    C.open = true;
    document.body.classList.add('car-on');
    try { if (!history.state || !history.state.car) history.pushState({ car: 1 }, ''); } catch (e) {}
    renderTabs(); renderNP(); renderBody();
    clearInterval(C.timer);
    C.timer = setInterval(tick, 30000);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  }
  function close(fromPop) {
    C.open = false; C.autoDone = true;
    document.body.classList.remove('car-on');
    clearInterval(C.timer);
    if (!fromPop) { try { if (history.state && history.state.car) history.back(); } catch (e) {} }
    const m = M(), t = m.queue[m.idx];
    if (t) { const bar = document.getElementById('mp-bar'); if (bar) bar.style.display = 'block'; }
  }
  window.addEventListener('popstate', () => { if (C.open) close(true); });

  // ทุก 30 วิ: สิทธิ์ Google ใกล้หมด → โหลดเพลงถัดไปเก็บไว้ก่อน ให้ฟังต่อได้แม้สิทธิ์หมด
  function tick() {
    const left = A().tokLeft(), au = A().audio();
    if (C.radioMode) fill();
    if (online() && left > 0 && left < 12 * 60000 && au && !au.paused) A().bufferAhead(4);
  }

  function setNav() {
    const nav = document.getElementById('nav-car');
    if (nav) nav.style.display = (A().canListen() || Object.keys(A().offMeta()).length) ? '' : 'none';
  }

  document.addEventListener('vee-music', e => {
    const ty = e.detail && e.detail.type;
    if (ty === 'index' || ty === 'index-failed') {
      setNav();
      const carParam = /[?&]car=1\b/.test(location.search);   // เปิดจากแอป .apk บนจอรถ → เข้าโหมด Car ทันที
      if ((carParam || ls(AUTO_KEY, '0') === '1') && !C.open && !C.autoDone && (ty === 'index' || Object.keys(A().offMeta()).length)) { C.autoDone = true; open(); }
      if (C.open) { renderNP(); renderBody(); }
      return;
    }
    if (!C.open) return;
    if (ty === 'time') { const now = Date.now(); if (now - C.lastTime > 900) { C.lastTime = now; updTime(); } return; }
    if (ty === 'state') { const b = document.getElementById('car-play'); const a = A().audio(); if (b && a) b.textContent = !a.paused && a.src && !a.src.startsWith('data:') ? '⏸' : '▶'; return; }
    if (ty === 'track') { renderNP(); return; }
    if (ty === 'started') { renderNP(); if (C.radioMode) fill(); else if (C.tab !== 'saved') renderBody(); return; }
    if (ty === 'offline') { renderBody(); setNav(); }
    if (ty === 'aq') { renderNP(); if (C.tab === 'albums') renderBody(); }
  });
  window.addEventListener('online', () => { if (C.open) { renderNP(); renderBody(); } });
  window.addEventListener('offline', () => { if (C.open) { renderNP(); renderBody(); } });

  window.Car = {
    _C: C,
    open: open, close: () => close(false),
    tab: t => { C.tab = t; C.limit = 60; renderTabs(); renderBody(); document.getElementById('car-body').scrollTop = 0; },
    radio: startRadio, play: playAlbum, download: download, remove: remove,
    queue: id => { if (Music.albumQueue().indexOf(id) >= 0) Music.unqueueAlbum(id); else Music.queueAlbum(id); },
    jump: k => { A().unlock(); A().primeAuth(); A().loadIdx(k); },
    offOnly: v => { lsSet(OFFONLY_KEY, v ? '1' : '0'); if (C.tab === 'radio') renderBody(); },
    search: v => { C.q = v; C.limit = 60; clearTimeout(C.st); C.st = setTimeout(() => { C.focusQ = true; renderBody(); }, 250); },
    more: () => { C.limit += 60; renderBody(); },
    setAuto: v => { lsSet(AUTO_KEY, v ? '1' : '0'); toast(v ? 'เครื่องนี้จะเปิดโหมด Car ให้อัตโนมัติ' : 'ปิดการเปิดอัตโนมัติแล้ว', 'info'); },
  };
})();
