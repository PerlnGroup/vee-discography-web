/* ═══════════════════════════════════════════════════════════════
 *  VEE DISCOGRAPHY — Crate Digging (คุ้ยลังแผ่นเสียง)
 *  ใช้:  Crate.mount(element, records, { onDetails(id), title, canPlay(id), renderTracks(id, el, autoplay) })
 *        Crate.setRecords(records)
 *  records: [{ id, type, artist, album, year, image, condition, price, genre, category }]
 * ═══════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  const BEHIND = 14;   // จำนวนแผ่นด้านหลังที่วาด
  const AHEAD  = 3;    // จำนวนแผ่นที่พลิกมาด้านหน้าแล้ว
  const STEP_WHEEL = 70;
  const STEP_DRAG  = 46;

  let root, stage, cardsEl, letterEl, nowArtist, nowAlbum, counterEl, pullEl, emptyEl;
  let all = [], list = [], cur = 0, filter = '', opts = {};
  const pool = new Map();          // index → element
  let wheelAcc = 0, drag = null, shuffleTimer = null, rafPending = false;
  let tracksOpen = false;   // แผงรายชื่อเพลงด้านขวาเปิดอยู่ (คงไว้ตอนกดก่อนหน้า/ถัดไป)

  // ── utils ──────────────────────────────────────────────────────
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) | 0; return Math.abs(h); };
  const firstChar = s => { const t = String(s || '').trim(); return t ? Array.from(t)[0].toUpperCase() : '#'; };
  const buzz = () => { try { navigator.vibrate && navigator.vibrate(4); } catch (e) {} };

  function coverHtml(r) {
    if (r.image) return `<img src="${esc(r.image)}" alt="" loading="lazy" draggable="false" onerror="this.replaceWith(Crate._ph(this.parentElement.dataset.i))">`;
    return placeholderHtml(r);
  }
  function placeholderHtml(r) {
    const h = hash((r.artist || '') + (r.album || ''));
    const a = h % 360, b = (a + 40 + (h >> 3) % 80) % 360;
    return `<div class="crate-ph" style="background:linear-gradient(${h % 180}deg,hsl(${a} 55% 38%),hsl(${b} 60% 18%))">
      <div class="ph-art">${esc(r.album || '—')}</div><small>${esc(r.artist || '')}</small></div>`;
  }

  // ── build DOM ──────────────────────────────────────────────────
  function mount(el, records, options) {
    root = el; opts = options || {};
    root.classList.add('crate-wrap');
    root.innerHTML = `
      <div class="crate-toolbar">
        <div class="crate-seg" role="tablist">
          <button data-f="" class="active">ทั้งหมด</button>
          <button data-f="Vinyl">Vinyl</button>
          <button data-f="CD">CD</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="crate-counter"></span>
          <button class="btn btn-secondary btn-sm" data-act="shuffle" title="สุ่มแผ่น">🎲 สุ่ม</button>
        </div>
      </div>
      <div class="crate-stage" tabindex="0" aria-label="ลังแผ่นเสียง — ปัดขึ้นลงเพื่อคุ้ย">
        <div class="crate-scene"><div class="crate-cards"></div></div>
        <div class="crate-front"><span class="crate-label">Vee · Crate</span></div>
        <div class="crate-letter"></div>
        <div class="crate-now"><div class="n-artist"></div><div class="n-album"></div></div>
        <div class="crate-nav">
          <button data-act="prev" title="แผ่นก่อนหน้า">▲</button>
          <button data-act="pull" title="ดึงแผ่นออกมาดู">⤴</button>
          <button data-act="next" title="แผ่นถัดไป">▼</button>
        </div>
        <div class="crate-hint">ปัดขึ้น/ลง หรือเลื่อนเมาส์ เพื่อคุ้ย · แตะแผ่นหน้าสุดเพื่อดึงออกมา</div>
        <div class="crate-empty" style="display:none">ไม่มีแผ่นในลังนี้</div>
      </div>`;
    stage     = root.querySelector('.crate-stage');
    cardsEl   = root.querySelector('.crate-cards');
    letterEl  = root.querySelector('.crate-letter');
    nowArtist = root.querySelector('.n-artist');
    nowAlbum  = root.querySelector('.n-album');
    counterEl = root.querySelector('.crate-counter');
    emptyEl   = root.querySelector('.crate-empty');

    if (!pullEl) {
      pullEl = document.createElement('div');
      pullEl.className = 'crate-pull';
      pullEl.addEventListener('click', e => { if (e.target === pullEl) closePull(); });
      document.body.appendChild(pullEl);
    }

    root.querySelectorAll('.crate-seg button').forEach(b => b.addEventListener('click', () => {
      root.querySelectorAll('.crate-seg button').forEach(x => x.classList.toggle('active', x === b));
      setFilter(b.dataset.f);
    }));
    root.querySelector('[data-act="shuffle"]').addEventListener('click', shuffle);
    root.querySelector('[data-act="prev"]').addEventListener('click', e => { e.stopPropagation(); go(cur - 1); });
    root.querySelector('[data-act="next"]').addEventListener('click', e => { e.stopPropagation(); go(cur + 1); });
    root.querySelector('[data-act="pull"]').addEventListener('click', e => { e.stopPropagation(); openPull(); });

    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('keydown', onKey);

    setRecords(records || []);
  }

  function setRecords(records) {
    all = (records || []).slice();
    applyFilter(true);
  }

  function setFilter(f) { filter = f || ''; applyFilter(true); }

  function applyFilter(reset) {
    const keepId = list[cur] && list[cur].id;
    list = filter ? all.filter(r => r.type === filter) : all.slice();
    if (!reset && keepId) { const i = list.findIndex(r => r.id === keepId); cur = i >= 0 ? i : 0; }
    else cur = 0;
    pool.forEach(el => el.remove()); pool.clear();
    emptyEl.style.display = list.length ? 'none' : 'flex';
    render();
  }

  // ── render ─────────────────────────────────────────────────────
  function transformFor(d) {
    if (d === 0)  return 'translate3d(0,-28px,60px) rotateX(-6deg)';
    if (d < 0) {  // พลิกมาด้านหน้าแล้ว (ล้มเข้าหาคนดู)
      const k = -d;
      return `translate3d(0,${10 + k * 6}px,${90 + k * 22}px) rotateX(${-62 - k * 6}deg)`;
    }
    // ยังอยู่ในลัง (เอนไปด้านหลังเล็กน้อย)
    return `translate3d(0,${-d * 10}px,${-d * 24}px) rotateX(${8 + Math.min(d, 6) * 1.2}deg)`;
  }

  function render() {
    rafPending = false;
    if (!list.length) { letterEl.textContent = ''; nowArtist.textContent = ''; nowAlbum.textContent = ''; counterEl.textContent = '0 แผ่น'; return; }
    const lo = Math.max(0, cur - AHEAD), hi = Math.min(list.length - 1, cur + BEHIND);

    pool.forEach((el, i) => { if (i < lo || i > hi) { el.remove(); pool.delete(i); } });

    for (let i = hi; i >= lo; i--) {          // วาดจากหลังมาหน้า
      let el = pool.get(i);
      if (!el) {
        el = document.createElement('div');
        el.className = 'crate-card';
        el.dataset.i = i;
        el.innerHTML = coverHtml(list[i]);
        // วางในตำแหน่งตามลำดับ (หลัง = ก่อนใน DOM)
        const after = [...pool.keys()].filter(k => k < i).sort((a, b) => b - a)[0];
        if (after !== undefined) cardsEl.insertBefore(el, pool.get(after)); else cardsEl.appendChild(el);
        // เริ่มจากตำแหน่งลึกเพื่อให้มีแอนิเมชันเลื่อนเข้า
        el.style.transform = transformFor(i - cur + 1);
        el.style.opacity = '0';
        pool.set(i, el);
        el.getBoundingClientRect(); // force layout
      }
      const d = i - cur;
      el.style.transform = transformFor(d);
      el.style.opacity = d > BEHIND - 2 ? '0' : (d < -2 ? '0.35' : '1');
      el.style.filter = d > 0 ? `brightness(${Math.max(0.35, 1 - d * 0.06)})` : (d < 0 ? 'brightness(.55)' : 'none');
      el.style.zIndex = String(1000 - Math.abs(d));
      el.classList.toggle('is-current', d === 0);
    }
    // เรียง DOM ให้แผ่นหน้า (index น้อย) อยู่ท้ายสุด เพื่อให้ทับแผ่นหลังเสมอ
    const r = list[cur];
    letterEl.textContent = firstChar(r.artist);
    nowArtist.textContent = r.artist || '';
    nowAlbum.textContent  = r.album || '';
    counterEl.textContent = `${cur + 1} / ${list.length}`;
  }
  function schedule() { if (!rafPending) { rafPending = true; requestAnimationFrame(render); } }

  function go(i) {
    if (!list.length) return;
    const n = Math.max(0, Math.min(list.length - 1, i));
    if (n === cur) return;
    cur = n; buzz(); schedule();
  }

  // ── input ──────────────────────────────────────────────────────
  function onWheel(e) {
    e.preventDefault();
    wheelAcc += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    while (Math.abs(wheelAcc) >= STEP_WHEEL) {
      go(cur + (wheelAcc > 0 ? 1 : -1));
      wheelAcc -= Math.sign(wheelAcc) * STEP_WHEEL;
    }
  }
  function onDown(e) {
    if (e.target.closest('.crate-nav')) return;
    drag = { y: e.clientY, x: e.clientX, start: cur, moved: false, id: e.pointerId };
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onMove(e) {
    if (!drag) return;
    const dy = drag.y - e.clientY;               // ปัดขึ้น = คุ้ยลึกลงไป
    if (Math.abs(dy) > 6 || Math.abs(e.clientX - drag.x) > 6) drag.moved = true;
    go(drag.start + Math.trunc(dy / STEP_DRAG));
  }
  function onUp(e) {
    if (!drag) return;
    const wasTap = !drag.moved;
    try { stage.releasePointerCapture(drag.id); } catch (err) {}
    drag = null;
    if (wasTap) {
      const card = document.elementFromPoint(e.clientX, e.clientY);
      const c = card && card.closest && card.closest('.crate-card');
      if (!c) return;
      const i = Number(c.dataset.i);
      if (i === cur) openPull(); else go(i);
    }
  }
  function onKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); go(cur + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPull(); }
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
  }

  function shuffle() {
    if (list.length < 2) return;
    clearInterval(shuffleTimer);
    let target; do { target = Math.floor(Math.random() * list.length); } while (target === cur);
    let steps = 14;
    shuffleTimer = setInterval(() => {
      if (--steps <= 0) { clearInterval(shuffleTimer); go(target); setTimeout(openPull, 450); return; }
      go(Math.floor(Math.random() * list.length));
    }, 70);
  }

  // ── pull out ───────────────────────────────────────────────────
  function openPull() {
    const r = list[cur]; if (!r) return;
    const isCD = r.type === 'CD';
    const chips = [r.type, r.year, r.condition, r.category, r.genre].filter(Boolean)
      .map(x => `<span>${esc(x)}</span>`).join('');
    const price = r.price ? `<span>ซื้อ ฿${Number(r.price).toLocaleString('th')}</span>` : '';
    const playable = !!(opts.canPlay && opts.canPlay(r.id));
    pullEl.innerHTML = `
      <button class="pull-close" aria-label="ปิด">✕</button>
      <div class="pull-box">
       <div class="pull-left">
        <div class="pull-media">
          <div class="pull-disc"><div class="disc ${isCD ? 'cd' : 'vinyl'}">
            <div class="disc-label" ${!isCD && r.image ? `style="background-image:url('${esc(r.image)}')"` : ''}></div>
          </div></div>
          <div class="pull-sleeve" data-i="${cur}">${coverHtml(r)}</div>
        </div>
        <div class="pull-info">
          <div class="p-artist">${esc(r.artist)}</div>
          <div class="p-album">${esc(r.album)}</div>
          <div class="pull-chips">${chips}${price}<span style="opacity:.7">${esc(r.id)}</span></div>
          ${playable ? `<div class="pull-actions">
            <button class="btn btn-primary btn-sm" data-act="p-play">▶️ ฟังเพลง</button>
            <button class="btn btn-secondary btn-sm" data-act="p-pick">☰ เลือกเพลง</button>
          </div>` : ''}
          <div class="pull-actions">
            <button class="btn btn-ghost btn-sm" data-act="p-prev">‹ ก่อนหน้า</button>
            <button class="btn ${playable ? 'btn-ghost' : 'btn-primary'} btn-sm" data-act="p-detail">📄 ดูรายละเอียด</button>
            <button class="btn btn-ghost btn-sm" data-act="p-next">ถัดไป ›</button>
          </div>
        </div>
       </div>
       <div class="pull-tracks" hidden></div>
      </div>`;
    pullEl.querySelector('.pull-close').onclick = closePull;
    pullEl.querySelector('[data-act="p-prev"]').onclick = () => { go(cur - 1); openPull(); };
    pullEl.querySelector('[data-act="p-next"]').onclick = () => { go(cur + 1); openPull(); };
    pullEl.querySelector('[data-act="p-detail"]').onclick = () => { const id = r.id; closePull(); if (opts.onDetails) opts.onDetails(id); };
    if (playable) {
      // ฟังเพลง / เลือกเพลง → รายชื่อเพลงเลื่อนออกมาทางขวา ปกขยับไปซ้าย (ไม่เด้งหน้าต่างใหม่)
      pullEl.querySelector('[data-act="p-play"]').onclick = () => {
        showTracks(r.id, true);
        const d = pullEl.querySelector('.pull-disc'); d && d.classList.add('spinning');
      };
      pullEl.querySelector('[data-act="p-pick"]').onclick = () => { if (tracksOpen) hideTracks(); else showTracks(r.id, false); };
    }
    pullEl.classList.add('open');
    if (tracksOpen) { if (playable) showTracks(r.id, false, true); else setTracksLayout(false); }
    const disc = pullEl.querySelector('.pull-disc');
    setTimeout(() => disc && disc.classList.add('spinning'), 900);
    document.addEventListener('keydown', pullKey);
  }
  function setTracksLayout(on) {
    const box = pullEl.querySelector('.pull-box'), panel = pullEl.querySelector('.pull-tracks');
    if (box) box.classList.toggle('with-tracks', on);
    pullEl.classList.toggle('with-tracks', on);
    if (panel) panel.hidden = !on;
    const pick = pullEl.querySelector('[data-act="p-pick"]');
    if (pick) pick.textContent = on ? '✕ ซ่อนรายชื่อ' : '☰ เลือกเพลง';
  }
  function showTracks(id, autoplay, noAnim) {
    const panel = pullEl.querySelector('.pull-tracks');
    if (!panel || !opts.renderTracks) return;
    tracksOpen = true;
    if (noAnim) panel.style.animation = 'none';
    setTracksLayout(true);
    opts.renderTracks(id, panel, autoplay);
  }
  function hideTracks() { tracksOpen = false; setTracksLayout(false); }

  function closePull() {
    tracksOpen = false;
    pullEl.classList.remove('open', 'with-tracks'); pullEl.innerHTML = '';
    document.removeEventListener('keydown', pullKey);
    stage && stage.focus({ preventScroll: true });
  }
  function pullKey(e) {
    if (e.key === 'Escape') closePull();
    else if (e.key === 'ArrowRight') { go(cur + 1); openPull(); }
    else if (e.key === 'ArrowLeft')  { go(cur - 1); openPull(); }
  }

  global.Crate = {
    mount, setRecords, setFilter,
    close: () => pullEl && pullEl.classList.contains('open') && closePull(),
    _ph: i => { const d = document.createElement('div'); d.innerHTML = placeholderHtml(list[i] || {}); return d.firstElementChild; },
  };
})(window);
