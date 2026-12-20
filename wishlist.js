/* ═══════════════════════════════════════════════════════════════
 *  VEE DISCOGRAPHY — Wishlist
 *  แผ่นที่อยากได้ + เช็กราคา Discogs / ค้นเว็บด้วย Gemini ทุกวัน
 *  ใช้ helper จาก index.html: google.script.run, S, esc, toast, handleErr,
 *  openModal, closeModal, setVal, navigate, setImagePreview, doDiscogsSearch
 * ═══════════════════════════════════════════════════════════════ */
(function () {
  const W = { data: null, filter: 'กำลังหา', editId: null, mounted: false };
  const STATUSES = ['กำลังหา', 'พักไว้', 'ซื้อแล้ว'];
  const baht = n => (n == null || n === '' ? '' : Number(n).toLocaleString('th') + ' ฿');
  const isAdmin = () => S.user && S.user.role === 'Admin';

  // ── CSS ─────────────────────────────────────────────────────────
  const css = `
  .wl-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}
  .wl-tab{padding:6px 14px;border-radius:20px;border:1px solid var(--border);background:var(--surface);color:var(--subtext);font-size:13px;cursor:pointer}
  .wl-tab.on{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:700}
  .wl-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}
  .wl-card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:10px}
  .wl-card.hit{border-color:var(--green);box-shadow:0 0 0 1px var(--green) inset}
  .wl-top{display:flex;gap:12px}
  .wl-cover{width:72px;height:72px;border-radius:8px;flex-shrink:0;background:var(--surface2);overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:28px}
  .wl-cover img{width:100%;height:100%;object-fit:cover}
  .wl-artist{font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .wl-album{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .wl-meta{font-size:11px;color:var(--subtext);margin-top:4px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .wl-box{background:var(--surface2);border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.55}
  .wl-box a{color:var(--accent);text-decoration:none}
  .wl-good{color:var(--green);font-weight:700}
  .wl-actions{display:flex;gap:6px;flex-wrap:wrap}
  .wl-actions .btn{flex:1;min-width:0;justify-content:center}
  .wl-empty{padding:50px 20px;text-align:center;color:var(--subtext)}
  .wl-banner{background:var(--surface);border:1px dashed var(--border);border-radius:10px;padding:10px 14px;font-size:12px;color:var(--subtext);margin-bottom:14px;line-height:1.6}
  .wl-switch{display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer}
  .wl-switch input{width:18px;height:18px}
  @media (max-width:768px){.wl-list{grid-template-columns:1fr}}`;

  // ── markup ──────────────────────────────────────────────────────
  function mount() {
    if (W.mounted) return;
    W.mounted = true;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const wrap = document.createElement('div');
    wrap.innerHTML = `
<div class="modal-backdrop" id="wl-modal">
  <div class="modal" style="max-width:560px">
    <div class="modal-header"><span id="wl-modal-title">เพิ่มใน Wishlist</span><button class="modal-close" onclick="closeModal('wl-modal')">✕</button></div>
    <div class="modal-body">
      <button class="btn btn-secondary btn-sm" type="button" style="width:100%;margin-bottom:14px" onclick="Wishlist.pickDiscogs()">🔍 ค้นจาก Discogs (แนะนำ — จะเช็กราคาได้)</button>
      <div id="wl-f-preview" style="display:none;align-items:center;gap:10px;margin-bottom:12px"></div>
      <div class="form-grid">
        <div class="form-group"><label class="form-label">ศิลปิน <span class="req">*</span></label><input type="text" id="wl-f-artist"></div>
        <div class="form-group"><label class="form-label">อัลบั้ม <span class="req">*</span></label><input type="text" id="wl-f-album"></div>
        <div class="form-group"><label class="form-label">ประเภท</label>
          <select id="wl-f-type"><option value="">ได้ทั้งคู่</option><option>Vinyl</option><option>CD</option></select></div>
        <div class="form-group"><label class="form-label">งบสูงสุด (฿)</label><input type="number" id="wl-f-budget" min="0" placeholder="ว่าง = แจ้งทุกครั้งที่เจอ"></div>
        <div class="form-group"><label class="form-label">Discogs Release ID</label><input type="text" id="wl-f-discogs" inputmode="numeric" placeholder="เติมอัตโนมัติเมื่อค้นจาก Discogs"></div>
        <div class="form-group" id="wl-f-status-wrap"><label class="form-label">สถานะ</label>
          <select id="wl-f-status">${STATUSES.map(s => `<option>${s}</option>`).join('')}</select></div>
        <div class="form-group full"><label class="form-label">หมายเหตุ / สิ่งที่ต้องการ</label>
          <textarea id="wl-f-note" rows="2" placeholder="เช่น ขอ press แรก, สีม่วง, ปั๊มไทย"></textarea></div>
        <input type="hidden" id="wl-f-image">
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal('wl-modal')">ยกเลิก</button>
      <button class="btn btn-primary" id="wl-save-btn" onclick="Wishlist.save()">💾 บันทึก</button>
    </div>
  </div>
</div>
<div class="modal-backdrop" id="wl-set-modal">
  <div class="modal" style="max-width:560px">
    <div class="modal-header"><span>⚙️ ตั้งค่า Wishlist</span><button class="modal-close" onclick="closeModal('wl-set-modal')">✕</button></div>
    <div class="modal-body" id="wl-set-body"></div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal('wl-set-modal')">ปิด</button>
      <button class="btn btn-primary" id="wl-set-save" onclick="Wishlist.saveSettings()">💾 บันทึก</button>
    </div>
  </div>
</div>`;
    document.body.appendChild(wrap);
  }

  // ── load / render ───────────────────────────────────────────────
  function load() {
    mount();
    const root = document.getElementById('wishlist-root');
    if (!W.data) root.innerHTML = header() + '<div style="padding:40px;text-align:center"><div class="spinner spinner-dark"></div></div>';
    google.script.run
      .withSuccessHandler(d => { W.data = d || { items: [] }; render(); })
      .withFailureHandler(err => {
        handleErr(err);
        root.innerHTML = header() + `<div class="wl-empty">❌ โหลดไม่สำเร็จ: ${esc((err && err.message) || '')}<br><br><button class="btn btn-ghost btn-sm" onclick="Wishlist.load()">ลองใหม่</button></div>`;
      })
      .getWishlist(S.token);
  }

  function header() {
    return `<div class="top-bar">
      <div><div class="page-title">🎯 Wishlist</div><div class="page-subtitle">แผ่นที่อยากได้ — ระบบเช็กราคาให้ทุกวัน แล้วแจ้งเมื่อเจอของ</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${isAdmin() ? `<button class="btn btn-ghost btn-sm" onclick="Wishlist.openSettings()">⚙️ ตั้งค่า</button>
        <button class="btn btn-secondary btn-sm" id="wl-check-all" onclick="Wishlist.check()">🔄 เช็กตอนนี้</button>` : ''}
        <button class="btn btn-primary btn-sm" onclick="Wishlist.openForm()">➕ เพิ่ม</button>
      </div></div>`;
  }

  function banner() {
    const s = W.data && W.data.settings;
    if (!s) return '';
    const parts = [];
    parts.push(s.daily === true ? `⏰ เช็กอัตโนมัติทุกวัน ${s.runHour}:00 น. → แจ้งที่ <b>${esc(s.email)}</b>`
      : s.daily === null ? '⏰ ยังไม่ได้อนุญาตสิทธิ์ตั้งเวลา/ส่งอีเมล — กด ⚙️ ตั้งค่า เพื่อดูวิธี'
      : '⏸ ยังไม่ได้เปิดเช็กอัตโนมัติ — กด ⚙️ ตั้งค่า');
    parts.push(s.hasDiscogs ? '💿 Discogs ✓' : '💿 ยังไม่มี Discogs token');
    parts.push(s.hasGemini ? '🔎 ค้น Google ผ่าน Gemini ✓' : '🔎 ค้น Google: ยังไม่ใส่ Gemini API key');
    if (s.lastRun) parts.push(`เช็กล่าสุด ${esc(s.lastRun.at)} · ${s.lastRun.checked} รายการ · เจอ ${s.lastRun.alerts}`);
    return `<div class="wl-banner">${parts.join(' &nbsp;·&nbsp; ')}</div>`;
  }

  function render() {
    const root = document.getElementById('wishlist-root');
    const items = W.data.items || [];
    const count = s => items.filter(i => i.status === s).length;
    const tabs = STATUSES.concat(['ทั้งหมด']).map(s =>
      `<button class="wl-tab ${W.filter === s ? 'on' : ''}" onclick="Wishlist.setFilter('${s}')">${s} (${s === 'ทั้งหมด' ? items.length : count(s)})</button>`).join('');
    const shown = W.filter === 'ทั้งหมด' ? items : items.filter(i => i.status === W.filter);
    root.innerHTML = header() + banner() + `<div class="wl-tabs">${tabs}</div>` +
      (shown.length ? `<div class="wl-list">${shown.map(card).join('')}</div>`
        : `<div class="wl-empty">${items.length ? 'ไม่มีรายการในหมวดนี้' : 'ยังไม่มีแผ่นใน Wishlist<br><br><button class="btn btn-primary btn-sm" onclick="Wishlist.openForm()">➕ เพิ่มแผ่นแรก</button>'}</div>`);
  }

  function underBudget(it) {
    return it.discogsCount > 0 && it.discogsThb != null && (!it.budget || it.discogsThb <= it.budget);
  }

  function card(it) {
    const id = esc(it.id);
    let disc = '';
    if (it.discogsId) {
      const link = `https://www.discogs.com/sell/release/${encodeURIComponent(it.discogsId)}`;
      if (!it.lastCheck) disc = `💿 Discogs: รอเช็กรอบแรก · <a href="${link}" target="_blank" rel="noopener">ดูหน้าขาย</a>`;
      else if (!it.discogsCount) disc = `💿 Discogs: ตอนนี้ยังไม่มีคนลงขาย · <a href="${link}" target="_blank" rel="noopener">ดู</a>`;
      else disc = `💿 Discogs: ${it.discogsCount} ชิ้น · ต่ำสุด <span class="${underBudget(it) ? 'wl-good' : ''}">~${baht(it.discogsThb)}</span> ($${esc(it.discogsUsd)})` +
        `${underBudget(it) && it.budget ? ' ✓ ต่ำกว่างบ' : ''} · <a href="${link}" target="_blank" rel="noopener">ดูหน้าขาย</a>`;
    } else {
      disc = `💿 ยังไม่ได้ผูกกับ Discogs — <a href="#" onclick="Wishlist.openForm('${id}');return false">แก้ไขเพื่อค้น</a>`;
    }
    let web = '';
    if (it.web && (it.web.items || []).length) {
      web = `<div class="wl-box">🔎 เว็บ (${esc(it.web.at || '')}): ${esc(it.web.summary || '')}<br>` +
        it.web.items.slice(0, 3).map(w =>
          `• ${w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener">` : ''}${esc(w.shop ? w.shop + ' — ' : '')}${esc(w.title)}${w.url ? '</a>' : ''}` +
          `${w.price ? ` <b>${baht(w.price)}</b>` : ''}`).join('<br>') +
        (it.web.items.length > 3 ? `<br><span style="color:var(--subtext)">และอีก ${it.web.items.length - 3} รายการ</span>` : '') + '</div>';
    } else if (it.web) {
      web = `<div class="wl-box" style="color:var(--subtext)">🔎 เว็บ (${esc(it.web.at || '')}): ยังไม่เจอประกาศขาย</div>`;
    }
    const hit = it.status === 'กำลังหา' && (underBudget(it) || (it.web && (it.web.items || []).length));
    return `<div class="wl-card ${hit ? 'hit' : ''}">
      <div class="wl-top">
        <div class="wl-cover">${it.image ? `<img src="${esc(it.image)}" loading="lazy" onerror="this.parentElement.textContent='🎵'">` : '🎵'}</div>
        <div style="flex:1;min-width:0">
          <div class="wl-artist">${esc(it.artist)}</div>
          <div class="wl-album">${esc(it.album)}</div>
          <div class="wl-meta">${it.type ? typeBadge(it.type) : '<span class="badge badge-other">Vinyl/CD</span>'}
            ${it.budget ? `<span>งบ ${baht(it.budget)}</span>` : ''}
            ${it.status !== 'กำลังหา' ? `<span class="badge badge-other">${esc(it.status)}</span>` : ''}
            <span>${esc(it.id)}</span></div>
          ${it.note ? `<div class="wl-meta" style="font-style:italic">${esc(it.note)}</div>` : ''}
        </div>
      </div>
      <div class="wl-box">${disc}${it.lastCheck ? `<br><span style="color:var(--subtext)">เช็กล่าสุด ${esc(it.lastCheck)}</span>` : ''}</div>
      ${web}
      <div class="wl-actions">
        ${it.status !== 'ซื้อแล้ว' ? `<button class="btn btn-success btn-sm" onclick="Wishlist.gotIt('${id}')">✓ ได้แล้ว</button>` : ''}
        ${isAdmin() && it.status === 'กำลังหา' ? `<button class="btn btn-secondary btn-sm" onclick="Wishlist.check('${id}', this)">🔄 เช็ก</button>` : ''}
        <button class="btn btn-ghost btn-sm" onclick="Wishlist.openForm('${id}')">✏️ แก้ไข</button>
        <button class="btn btn-ghost btn-sm" onclick="Wishlist.remove('${id}')" title="ลบ">🗑</button>
      </div>
    </div>`;
  }

  function find(id) { return (W.data && W.data.items || []).find(i => i.id === id); }

  // ── form ────────────────────────────────────────────────────────
  function openForm(id) {
    mount();
    const it = id ? find(id) : null;
    W.editId = it ? it.id : null;
    document.getElementById('wl-modal-title').textContent = it ? 'แก้ไข ' + it.id : 'เพิ่มใน Wishlist';
    setVal('wl-f-artist', it ? it.artist : '');
    setVal('wl-f-album', it ? it.album : '');
    setVal('wl-f-type', it ? it.type : '');
    setVal('wl-f-budget', it && it.budget ? it.budget : '');
    setVal('wl-f-discogs', it ? it.discogsId : '');
    setVal('wl-f-note', it ? it.note : '');
    setVal('wl-f-image', it ? it.image : '');
    setVal('wl-f-status', it ? it.status : 'กำลังหา');
    document.getElementById('wl-f-status-wrap').style.display = it ? '' : 'none';
    preview();
    openModal('wl-modal');
  }

  function preview() {
    const img = document.getElementById('wl-f-image').value;
    const id = document.getElementById('wl-f-discogs').value;
    const box = document.getElementById('wl-f-preview');
    if (!img && !id) { box.style.display = 'none'; return; }
    box.style.display = 'flex';
    box.innerHTML = (img ? `<img src="${esc(img)}" style="width:48px;height:48px;border-radius:6px;object-fit:cover">` : '') +
      `<div style="font-size:12px;color:var(--subtext)">${id ? 'ผูกกับ Discogs release #' + esc(id) : ''}</div>`;
  }

  function pickDiscogs() {
    window._discogsPick = rel => {
      if (rel.artist) setVal('wl-f-artist', rel.artist);
      if (rel.album) setVal('wl-f-album', rel.album);
      if (rel.discogsId) setVal('wl-f-discogs', rel.discogsId);
      if (rel.image) setVal('wl-f-image', rel.image);
      const f = String(rel.format || '').toLowerCase();
      if (f.includes('vinyl') || f.includes('lp')) setVal('wl-f-type', 'Vinyl');
      else if (f.includes('cd')) setVal('wl-f-type', 'CD');
      preview();
      if (rel.lowestPrice) toast('Discogs ตอนนี้มีราคาต่ำสุด ~' + rel.lowestPrice, 'info');
    };
    const q = (document.getElementById('wl-f-artist').value + ' ' + document.getElementById('wl-f-album').value).trim();
    document.getElementById('discogs-query').value = q;
    document.getElementById('discogs-results').innerHTML =
      '<div style="padding:30px;text-align:center;color:var(--subtext)">พิมพ์ชื่อศิลปิน/อัลบั้ม แล้วเลือก pressing ที่อยากได้</div>';
    openModal('discogs-modal');
    if (typeof updateDiscogsMode === 'function') updateDiscogsMode();
    if (q) doDiscogsSearch();
  }

  function save() {
    const data = {
      artist: document.getElementById('wl-f-artist').value.trim(),
      album: document.getElementById('wl-f-album').value.trim(),
      type: document.getElementById('wl-f-type').value,
      budget: document.getElementById('wl-f-budget').value,
      discogsId: document.getElementById('wl-f-discogs').value.trim(),
      note: document.getElementById('wl-f-note').value.trim(),
      image: document.getElementById('wl-f-image').value,
    };
    if (!data.artist || !data.album) { toast('กรุณากรอกศิลปินและอัลบั้ม', 'error'); return; }
    if (W.editId) data.status = document.getElementById('wl-f-status').value;
    const btn = document.getElementById('wl-save-btn');
    btn.disabled = true; btn.textContent = 'กำลังบันทึก…';
    const done = () => { btn.disabled = false; btn.textContent = '💾 บันทึก'; };
    const run = google.script.run
      .withSuccessHandler(() => { done(); closeModal('wl-modal'); toast(W.editId ? 'แก้ไขแล้ว' : 'เพิ่มใน Wishlist แล้ว', 'success'); load(); })
      .withFailureHandler(err => { done(); handleErr(err); });
    if (W.editId) run.updateWishlist(W.editId, data, S.token); else run.addWishlist(data, S.token);
  }

  function remove(id) {
    const it = find(id);
    if (!it || !confirm(`ลบ "${it.artist} — ${it.album}" ออกจาก Wishlist?`)) return;
    google.script.run
      .withSuccessHandler(() => { toast('ลบแล้ว', 'success'); load(); })
      .withFailureHandler(handleErr)
      .deleteWishlist(id, S.token);
  }

  // ✓ ได้แล้ว → เปลี่ยนสถานะ แล้วถามว่าจะเพิ่มเข้าคอลเลกชันเลยไหม
  function gotIt(id) {
    const it = find(id);
    if (!it) return;
    google.script.run
      .withSuccessHandler(() => {
        toast('ย้ายไป "ซื้อแล้ว" 🎉', 'success');
        load();
        if (confirm('เพิ่ม "' + it.album + '" เข้าคอลเลกชันเลยไหม?\n(จะเปิดฟอร์มเพิ่มแผ่นพร้อมข้อมูลให้)')) toCollection(it);
      })
      .withFailureHandler(handleErr)
      .updateWishlist(id, { status: 'ซื้อแล้ว' }, S.token);
  }

  function toCollection(it) {
    S.editId = null;
    navigate('add');
    setVal('f-artist', it.artist);
    setVal('f-album', it.album);
    if (it.type) setVal('f-type', it.type);
    setVal('f-dateBuy', new Date().toISOString().slice(0, 10));
    if (it.image) { setVal('f-image', it.image); setVal('f-image-url', it.image); if (typeof setImagePreview === 'function') setImagePreview(it.image); }
    if (it.discogsId) {
      google.script.run
        .withSuccessHandler(rel => {
          if (rel.year) setVal('f-year', rel.year);
          if (rel.label) setVal('f-label', rel.label);
          const g = [rel.genre, rel.style].filter(Boolean).join(', ');
          if (g) setVal('f-genre', g);
          toast('เติมข้อมูลจาก Discogs แล้ว — ใส่สภาพแผ่นและราคาที่ซื้อ แล้วกดบันทึก', 'info');
        })
        .withFailureHandler(() => {})
        .getDiscogsRelease(it.discogsId, S.token);
    } else {
      toast('ใส่สภาพแผ่นและราคาที่ซื้อ แล้วกดบันทึก', 'info');
    }
  }

  // ── check now (admin) ───────────────────────────────────────────
  function check(id, btnEl) {
    const btn = btnEl || document.getElementById('wl-check-all');
    const old = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังเช็ก…'; }
    google.script.run
      .withSuccessHandler(r => {
        if (btn) { btn.disabled = false; btn.textContent = old; }
        let msg = `เช็ก ${r.checked} รายการ · เจอ ${r.alerts}` + (r.mailed ? ' · ส่งอีเมลแล้ว' : '');
        if (r.noDiscogs && r.noGemini) msg += ' (ยังไม่มีทั้ง Discogs token และ Gemini key)';
        toast(msg, r.errors && r.errors.length ? 'info' : 'success');
        if (r.errors && r.errors.length) setTimeout(() => alert('มีบางรายการเช็กไม่สำเร็จ:\n\n' + r.errors.join('\n')), 300);
        load();
      })
      .withFailureHandler(err => { if (btn) { btn.disabled = false; btn.textContent = old; } handleErr(err); })
      .checkWishlistNow(id || '', S.token);
  }

  // ── settings (admin) ────────────────────────────────────────────
  function openSettings() {
    mount();
    const s = (W.data && W.data.settings) || {};
    document.getElementById('wl-set-body').innerHTML = `
      <div class="form-group"><label class="form-label">อีเมลรับแจ้งเตือน</label>
        <input type="email" id="wl-s-email" value="${esc(s.emailCustom ? s.email : '')}" placeholder="${esc(s.email || 'อีเมล')} (ค่าเริ่มต้น)"></div>
      <label class="wl-switch" style="margin:14px 0">
        <input type="checkbox" id="wl-s-daily" ${s.daily ? 'checked' : ''} ${s.daily === null ? 'disabled' : ''}>
        เช็กอัตโนมัติทุกวันเวลา ${esc(s.runHour || 8)}:00 น.</label>
      ${s.daily === null ? `<div class="wl-box" style="margin-bottom:14px">⚠️ ยังไม่ได้อนุญาตสิทธิ์ส่งอีเมล/ตั้งเวลา — เปิด Apps Script → ไฟล์ <b>WishlistService.gs</b> → เลือกฟังก์ชัน <b>authorizeWishlist</b> → กด เรียกใช้ → อนุญาต (ทำครั้งเดียว)</div>` : ''}
      <div class="card" style="margin-top:6px"><div class="card-body">
        <div style="font-weight:700;margin-bottom:6px">🔎 ค้น Google ผ่าน Gemini</div>
        <div style="font-size:12px;color:var(--subtext);line-height:1.6;margin-bottom:10px">
          สร้าง API key ได้ที่ <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="color:var(--accent)">aistudio.google.com/apikey</a>
          — สถานะ: ${s.hasGemini ? '<span class="wl-good">✓ ใส่ key แล้ว</span>' : 'ยังไม่ได้ใส่'}</div>
        <div class="form-group"><label class="form-label">Gemini API key ${s.hasGemini ? '(เว้นว่าง = ใช้ key เดิม)' : ''}</label>
          <input type="password" id="wl-s-key" autocomplete="off" placeholder="วาง API key ที่นี่"></div>
        <div class="form-grid" style="margin-top:10px">
          <div class="form-group"><label class="form-label">โมเดล</label><input type="text" id="wl-s-model" value="${esc(s.model || '')}"></div>
          <div class="form-group"><label class="form-label">ค้นสูงสุด (ครั้ง/วัน)</label><input type="number" id="wl-s-max" min="0" max="200" value="${esc(s.maxAiPerDay)}"></div>
        </div>
        ${s.hasGemini ? `<label class="wl-switch" style="margin-top:10px"><input type="checkbox" id="wl-s-clear"> ลบ Gemini API key ออก</label>` : ''}
      </div></div>
      ${s.lastRun ? `<div class="wl-box" style="margin-top:12px">รอบล่าสุด ${esc(s.lastRun.at)} · เช็ก ${s.lastRun.checked} · เจอ ${s.lastRun.alerts}${(s.lastRun.errors || []).length ? '<br>⚠️ ' + s.lastRun.errors.map(esc).join('<br>⚠️ ') : ''}</div>` : ''}`;
    openModal('wl-set-modal');
  }

  function saveSettings() {
    const s = (W.data && W.data.settings) || {};
    const v = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    const payload = { email: v('wl-s-email'), model: v('wl-s-model'), maxAiPerDay: v('wl-s-max') };
    const daily = document.getElementById('wl-s-daily');
    if (daily && !daily.disabled && daily.checked !== !!s.daily) payload.daily = daily.checked;
    if (v('wl-s-key')) payload.geminiKey = v('wl-s-key');
    const clr = document.getElementById('wl-s-clear');
    if (clr && clr.checked) payload.clearGemini = true;
    const btn = document.getElementById('wl-set-save');
    btn.disabled = true; btn.textContent = payload.geminiKey ? 'กำลังทดสอบ key…' : 'กำลังบันทึก…';
    google.script.run
      .withSuccessHandler(r => {
        btn.disabled = false; btn.textContent = '💾 บันทึก';
        if (W.data) W.data.settings = r.settings;
        closeModal('wl-set-modal'); toast(r.message || 'บันทึกแล้ว', 'success'); render();
      })
      .withFailureHandler(err => { btn.disabled = false; btn.textContent = '💾 บันทึก'; handleErr(err); })
      .setWishlistSettings(payload, S.token);
  }

  function setFilter(f) { W.filter = f; render(); }

  window.Wishlist = { load, openForm, pickDiscogs, save, remove, gotIt, check, openSettings, saveSettings, setFilter };
})();
