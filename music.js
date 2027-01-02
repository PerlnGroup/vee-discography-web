/* ═══════════════════════════════════════════════════════════════
 *  VEE DISCOGRAPHY — คลังเพลงส่วนตัว (เล่นไฟล์จาก Google Drive)
 *  - ฟังเพลง: Admin + ผู้ใช้ที่ Admin เปิดสิทธิ์ "ฟังเพลงได้" · จัดการคลังเพลง: Admin เท่านั้น
 *  - ไฟล์อยู่ใน Drive แบบส่วนตัว → เบราว์เซอร์ขอสิทธิ์ "อ่าน Drive อย่างเดียว" จาก Google เอง
 *    (Google Identity Services + OAuth Client ID ของผู้ใช้) แล้วดึงไฟล์ผ่าน Drive API
 *  ใช้ helper จาก index.html: google.script.run, S, esc, toast, handleErr, fmt
 * ═══════════════════════════════════════════════════════════════ */
(function () {
  const M = {
    index: null,            // { rootUrl, records: { id: {tracks, artist, album, image} } }
    tok: null, tokExp: 0, authWait: [], tokenClient: null, gisLoading: null,
    queue: [], idx: -1,
    blobs: new Map(),       // fileId → objectURL (เก็บไม่เกิน 3)
    loadingId: null,
    unlocked: false,
  };
  const isAdmin = () => S.user && S.user.role === 'Admin';          // จัดการคลังเพลงได้
  const canListen = () => isAdmin() || !!M.allowed;                 // ฟังเพลงได้
  const Q_KEY = 'vee_mq';                       // 'lossy' (ประหยัด) | 'lossless' (เต็ม)
  const quality = () => { try { return localStorage.getItem(Q_KEY) || 'lossy'; } catch (e) { return 'lossy'; } };
  const pickFile = t => (quality() === 'lossless' ? (t.lossless || t.lossy) : (t.lossy || t.lossless));
  const mmss = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const mb = b => (b / 1048576).toFixed(1) + ' MB';
  const run = () => google.script.run;

  // ── CSS + player bar ────────────────────────────────────────────
  const css = `
  #mp-bar{position:fixed;left:0;right:0;bottom:0;z-index:900;background:rgba(22,33,62,.97);backdrop-filter:blur(10px);
    border-top:1px solid var(--border);display:none;padding:8px 14px calc(8px + env(safe-area-inset-bottom));}
  body.mp-on{padding-bottom:calc(var(--mp-h,84px) + 8px)}
  #mp-bar .mp-row{display:flex;align-items:center;gap:12px;max-width:1100px;margin:0 auto}
  #mp-cover{width:48px;height:48px;border-radius:6px;object-fit:cover;background:var(--surface);flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:22px;overflow:hidden}
  #mp-cover img{width:100%;height:100%;object-fit:cover}
  .mp-info{flex:1;min-width:0}
  .mp-title{font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mp-sub{font-size:11px;color:var(--subtext);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mp-btn{background:none;border:none;color:var(--text);font-size:20px;cursor:pointer;padding:6px;border-radius:50%;line-height:1}
  .mp-btn:hover{background:var(--surface)}
  .mp-btn.big{font-size:26px}
  .mp-prog{display:flex;align-items:center;gap:8px;max-width:1100px;margin:4px auto 0;font-size:10px;color:var(--subtext)}
  .mp-prog input{flex:1;accent-color:var(--accent);height:4px}
  .mus-sec{margin-top:16px;border-top:1px solid var(--border);padding-top:14px}
  .mus-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}
  .mus-tracks{display:flex;flex-direction:column;gap:2px;max-height:300px;overflow:auto}
  .mus-tr{display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:8px;cursor:pointer;font-size:13px}
  .mus-tr:hover{background:var(--surface2)}
  .mus-tr.on{background:var(--surface2);color:var(--accent);font-weight:700}
  .mus-no{width:22px;text-align:right;color:var(--subtext);font-size:11px;flex-shrink:0}
  .mus-fmt{font-size:10px;color:var(--subtext);text-transform:uppercase;flex-shrink:0}
  .mus-badge{font-size:12px}
  .mus-tracks.tall{max-height:min(60vh,520px)}
  .mus-ahead{display:flex;gap:14px;align-items:center;margin-bottom:12px}
  .mus-ahead .im{width:84px;height:84px;border-radius:8px;overflow:hidden;background:var(--surface2);flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:32px}
  .mus-ahead .im img{width:100%;height:100%;object-fit:cover}
  .mus-tr .pi{width:16px;flex-shrink:0;text-align:center;font-size:11px}
  .mus-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 14px}
  .mus-bar select{width:auto}
  .mus-search{flex:1 1 260px;display:flex;align-items:center;gap:8px;background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:0 12px}
  .mus-search input{border:none;background:none;padding:10px 0;flex:1;min-width:0;outline:none}
  .mus-segs{display:flex;border:1px solid var(--border);border-radius:10px;overflow:hidden}
  .mus-seg{background:var(--surface);border:none;color:var(--subtext);padding:9px 14px;font-size:13px;cursor:pointer}
  .mus-seg.on{background:var(--accent);color:#fff;font-weight:700}
  .mus-songhits{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:10px;margin-bottom:18px;max-height:320px;overflow:auto}
  .mus-h{font-weight:700;font-size:13px;margin:2px 6px 8px}
  .mus-artist{margin-bottom:26px}
  .mus-ah{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border)}
  .mus-ah .nm{font-weight:800;font-size:17px}
  .mus-ah .ct{font-size:12px;color:var(--subtext);flex:1}
  .mus-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}
  .mus-al{cursor:pointer}
  .mus-al .im{aspect-ratio:1;border-radius:10px;overflow:hidden;background:var(--surface2);display:flex;align-items:center;justify-content:center;font-size:36px;position:relative}
  .mus-al .im img{width:100%;height:100%;object-fit:cover}
  .mus-al .pl{position:absolute;right:8px;bottom:8px;width:38px;height:38px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px;opacity:0;transition:.15s}
  .mus-al:hover .pl{opacity:1}
  @media (hover:none){.mus-al .pl{opacity:.92}}
  .mus-al .t{font-weight:700;font-size:13px;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mus-al .a{font-size:11px;color:var(--subtext);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  @media (max-width:768px){.mp-hide-sm{display:none}}`;

  let audio = null;
  function mount() {
    if (audio) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const bar = document.createElement('div');
    bar.id = 'mp-bar';
    bar.innerHTML = `
      <div class="mp-row">
        <div id="mp-cover">🎵</div>
        <div class="mp-info"><div class="mp-title" id="mp-title">—</div><div class="mp-sub" id="mp-sub"></div></div>
        <button class="mp-btn mp-hide-sm" onclick="Music.prev()" title="ก่อนหน้า">⏮</button>
        <button class="mp-btn big" id="mp-play" onclick="Music.toggle()" title="เล่น/หยุด">▶️</button>
        <button class="mp-btn" onclick="Music.next()" title="ถัดไป">⏭</button>
        <button class="mp-btn" onclick="Music.openQueue()" title="รายการเพลง / เลือกเพลง" style="font-size:18px">☰</button>
        <button class="mp-btn mp-hide-sm" onclick="Music.openCurrent()" title="ดูรายละเอียดแผ่น">💿</button>
        <button class="mp-btn" onclick="Music.stop()" title="ปิดเครื่องเล่น" style="font-size:15px">✕</button>
      </div>
      <div class="mp-prog"><span id="mp-cur">0:00</span><input type="range" id="mp-seek" min="0" max="1000" value="0"><span id="mp-dur">0:00</span></div>`;
    document.body.appendChild(bar);
    const md = document.createElement('div');
    md.className = 'modal-backdrop'; md.id = 'mus-modal';
    md.style.zIndex = '950';   // ให้อยู่เหนือหน้า Crate Digging (600) และแถบเครื่องเล่น (900)
    md.innerHTML = `<div class="modal" style="max-width:560px">
      <div class="modal-header"><span id="mus-modal-title">🎧</span><button class="modal-close" onclick="closeModal('mus-modal')">✕</button></div>
      <div class="modal-body" id="mus-modal-body"></div></div>`;
    md.addEventListener('click', e => { if (e.target === md) md.classList.remove('open'); });
    document.body.appendChild(md);
    audio = new Audio();
    audio.preload = 'auto';
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onTime);
    audio.addEventListener('play', () => setPlayIcon(true));
    audio.addEventListener('pause', () => setPlayIcon(false));
    // เสียงเงียบที่ใช้ปลดล็อกการเล่น (data:) จบเร็วมาก — ต้องไม่นับเป็น "เพลงจบ" ไม่งั้นจะข้ามเพลงระหว่างรอโหลด/รอสิทธิ์ Google
    audio.addEventListener('ended', () => { if (!audio.src || audio.src.startsWith('data:') || M.loadingId) return; next(true); });
    audio.addEventListener('playing', () => { M.streamTry = null; });
    audio.addEventListener('error', () => {
      // สตรีมตรงจาก Drive ไม่ได้ (เช่น สิทธิ์หมดอายุ/เบราว์เซอร์ไม่รองรับ) → กลับไปโหลดทั้งไฟล์แบบเดิม
      if (M.streamTry && audio.src.indexOf('access_token=') > 0) { M.streamTry = null; M.noStream = true; loadIdx(M.idx); return; }
      if (M.idx >= 0 && audio.src && !audio.src.startsWith('data:')) { toast('เล่นไฟล์นี้ไม่ได้ (เบราว์เซอร์อาจไม่รองรับไฟล์ชนิดนี้) — ข้ามไปเพลงถัดไป', 'error'); setTimeout(() => next(true), 1200); } });
    const seek = document.getElementById('mp-seek');
    seek.addEventListener('input', () => { if (audio.duration) audio.currentTime = seek.value / 1000 * audio.duration; });
    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      ms.setActionHandler('play', () => audio.play());
      ms.setActionHandler('pause', () => audio.pause());
      ms.setActionHandler('previoustrack', () => prev());
      ms.setActionHandler('nexttrack', () => next());
      try { ms.setActionHandler('seekto', d => { if (d.seekTime != null) audio.currentTime = d.seekTime; }); } catch (e) {}
    }
  }

  // แจ้งหน้าจออื่น (เช่น โหมด Car) ว่าสถานะเครื่องเล่นเปลี่ยน
  function emit(type) { try { document.dispatchEvent(new CustomEvent('vee-music', { detail: { type: type } })); } catch (e) {} }
  function setPlayIcon(p) { const b = document.getElementById('mp-play'); if (b) b.textContent = p ? '⏸' : '▶️'; emit('state'); }
  function onTime() {
    const d = audio.duration || 0, c = audio.currentTime || 0;
    document.getElementById('mp-cur').textContent = mmss(c);
    document.getElementById('mp-dur').textContent = mmss(d);
    document.getElementById('mp-seek').value = d ? Math.round(c / d * 1000) : 0;
    emit('time');
    if ('mediaSession' in navigator && d && navigator.mediaSession.setPositionState) {
      try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(c, d), playbackRate: 1 }); } catch (e) {}
    }
  }

  // iOS/Safari: ต้องเริ่ม play() ภายใน "การแตะ" — ปลดล็อกด้วยเสียงเงียบก่อนไปโหลดไฟล์จริง
  const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  function unlock() {
    mount();
    if (M.unlocked) return;
    M.unlocked = true;
    try { audio.src = SILENT; const p = audio.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }

  // ── สิทธิ์อ่าน Drive (Sign in with Google) ───────────────────────
  const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
  const clientId = () => (M.index && M.index.clientId) || '';

  // index.html มี const google (ตัวเรียก Apps Script) ชื่อซ้ำกับ Google Identity Services
  // → หา oauth2 จากทั้ง window.google และตัวแปร google แล้วรอจนพร้อมจริง
  function gis() {
    const w = window.google;
    if (w && w.accounts && w.accounts.oauth2) return w.accounts.oauth2;
    try { if (typeof google !== 'undefined' && google.accounts && google.accounts.oauth2) return google.accounts.oauth2; } catch (e) {}
    return null;
  }

  function loadGis() {
    if (gis()) return Promise.resolve(gis());
    if (M.gisLoading) return M.gisLoading;
    M.gisLoading = new Promise((res, rej) => {
      let tries = 0;
      const wait = () => {
        if (gis()) return res(gis());
        if (++tries > 100) { M.gisLoading = null; return rej(new Error('ระบบ Sign in with Google โหลดไม่เสร็จ — ลองใหม่อีกครั้ง')); }
        setTimeout(wait, 100);
      };
      if (!document.querySelector('script[src*="accounts.google.com/gsi/client"]')) {
        const sc = document.createElement('script');
        sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
        sc.onerror = () => { M.gisLoading = null; sc.remove(); rej(new Error('โหลดระบบ Sign in with Google ไม่ได้ (เช็กอินเทอร์เน็ต)')); };
        document.head.appendChild(sc);
      }
      wait();
    });
    return M.gisLoading;
  }

  function settleAuth(err, tok) {
    const w = M.authWait; M.authWait = [];
    w.forEach(p => (err ? p.rej(err) : p.res(tok)));
  }

  function tokenClient() {
    if (M.tokenClient) return M.tokenClient;
    const o2 = gis();
    if (!o2 || !clientId()) return null;
    M.tokenClient = o2.initTokenClient({
      client_id: clientId(), scope: SCOPE, prompt: '',
      login_hint: (S.user && S.user.email) || undefined,
      callback: r => {
        if (r && r.access_token) {
          M.tok = r.access_token; M.tokExp = Date.now() + ((Number(r.expires_in) || 3600) - 120) * 1000;
          saveTok();
          settleAuth(null, M.tok);
        } else settleAuth(new Error('Google ไม่อนุญาต' + (r && r.error ? ' (' + r.error + ')' : '')));
      },
      error_callback: e => {
        const t = e && e.type;
        settleAuth(new Error(t === 'popup_failed_to_open' ? 'NEED_TAP' : t === 'popup_closed' ? 'ปิดหน้าต่าง Google ก่อนอนุญาต' : 'ขอสิทธิ์ Google ไม่สำเร็จ'));
      },
    });
    return M.tokenClient;
  }

  /** เรียกตอน "แตะ" (ก่อน await ใด ๆ) เพื่อให้ป๊อปอัป Google ไม่โดนบล็อก */
  function primeAuth() {
    if (M.tok && Date.now() < M.tokExp) return;
    if (navigator.onLine === false) return;      // ออฟไลน์: เล่นจากที่เก็บในเครื่อง ไม่ต้องขอสิทธิ์
    const tc = tokenClient();
    if (!tc) return;
    // รอค้างนานเกิน 8 วิ (ป๊อปอัปหายไป/ถูกบล็อก) → แตะใหม่ให้ขอสิทธิ์ใหม่ได้ ไม่ค้างตลอดไป
    if (!M.authWait.length || Date.now() - (M.authAt || 0) > 8000) {
      M.authWait.push({ res: () => {}, rej: () => {} }); M.authAt = Date.now(); tc.requestAccessToken();
    }
  }

  /** ต่ออายุสิทธิ์ก่อนหมด (เรียกตอนผู้ใช้แตะเท่านั้น) */
  function renewAuth() {
    const tc = tokenClient(); if (!tc) return;
    if (M.authWait.length && Date.now() - (M.authAt || 0) < 8000) return;
    M.authWait.push({ res: () => {}, rej: () => {} }); M.authAt = Date.now(); tc.requestAccessToken();
  }

  function getToken(force) {
    if (force) { M.tok = null; M.tokExp = 0; }
    if (M.tok && Date.now() < M.tokExp) return Promise.resolve(M.tok);
    if (!clientId()) return Promise.reject(new Error('ยังไม่ได้ตั้งค่า Google Client ID — ไปที่หน้า 🎧 คลังเพลง'));
    return loadGis().then(() => new Promise((res, rej) => {
      const first = !M.authWait.length;
      M.authWait.push({ res, rej });
      if (first) { M.authAt = Date.now(); const tc = tokenClient(); if (tc) tc.requestAccessToken(); else settleAuth(new Error('ระบบ Google ยังไม่พร้อม — แตะ ▶️ อีกครั้ง')); }
    }));
  }

  // จำสิทธิ์ Google ไว้ในเครื่องนี้จนหมดอายุ (~1 ชม.) → ปิด/เปิดแอปใหม่ไม่ต้องขอซ้ำ
  const TOK_KEY = 'vee_gtok';
  function saveTok() { try { localStorage.setItem(TOK_KEY, JSON.stringify({ t: M.tok, e: M.tokExp, u: (S.user && S.user.email) || '' })); } catch (e) {} }
  function restoreTok() {
    try {
      const o = JSON.parse(localStorage.getItem(TOK_KEY) || 'null');
      if (o && o.t && o.e > Date.now() + 60000 && o.u === ((S.user && S.user.email) || '')) { M.tok = o.t; M.tokExp = o.e; }
    } catch (e) {}
  }
  function clearTok() { M.tok = null; M.tokExp = 0; try { localStorage.removeItem(TOK_KEY); } catch (e) {} }
  const tokLeft = () => (M.tok ? M.tokExp - Date.now() : 0);

  function signOutGoogle() {
    if (M.tok && gis()) gis().revoke(M.tok, () => {});
    clearTok();
    toast('ยกเลิกสิทธิ์อ่าน Drive แล้ว — ครั้งหน้าจะถามใหม่', 'info');
  }

  // สถานะระหว่างโหลดเพลงปัจจุบัน (แสดงบนแถบเล่น): 'auth' = รอสิทธิ์ Google, ตัวเลข = % ที่ดาวน์โหลดแล้ว
  function setLoadStatus(fileId, st) {
    if (M.loadingId !== fileId) return;
    const el = document.getElementById('mp-title'); const t = cur();
    if (!el || !t) return;
    el.textContent = '⏳ ' + (st === 'auth' ? '(รอสิทธิ์ Google) ' : typeof st === 'number' ? st + '% ' : '') + t.title;
  }

  async function readWithProgress(r, fileId) {
    const total = Number(r.headers.get('content-length')) || 0;
    if (!r.body || !r.body.getReader) return r.blob();
    const reader = r.body.getReader(); const parts = []; let got = 0, last = -1;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      const pct = total ? Math.min(99, Math.floor(got / total * 100)) : Math.floor(got / 1048576);
      if (pct !== last) { last = pct; setLoadStatus(fileId, total ? pct : undefined); if (!total) { const el = document.getElementById('mp-title'); if (el && M.loadingId === fileId && cur()) el.textContent = '⏳ ' + pct + ' MB ' + cur().title; } }
    }
    return new Blob(parts, { type: r.headers.get('content-type') || '' });
  }

  // ── เพลงที่เก็บในเครื่อง (Cache API) ─────────────────────────────
  const OFF_CACHE = 'vee-music-offline', TMP_CACHE = 'vee-music-buffer', OFF_KEY = 'vee_offline';
  const offKey = id => new URL('__music/' + encodeURIComponent(id), location.href).href;
  function offMeta() { try { return JSON.parse(localStorage.getItem(OFF_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function setOffMeta(m) { try { localStorage.setItem(OFF_KEY, JSON.stringify(m)); } catch (e) {} }
  function offFiles() { const s = new Set(); const m = offMeta(); Object.keys(m).forEach(a => (m[a].files || []).forEach(f => s.add(f))); return s; }
  M.off = offFiles();
  const hasCaches = () => typeof caches !== 'undefined';
  async function cachedBlobUrl(fileId) {
    if (!hasCaches()) return null;
    for (const name of [OFF_CACHE, TMP_CACHE]) {
      if (name === OFF_CACHE && !M.off.has(fileId)) continue;
      const c = await caches.open(name); const r = await c.match(offKey(fileId));
      if (r) { const u = URL.createObjectURL(await r.blob()); rememberBlob(fileId, u); return u; }
    }
    return null;
  }
  function rememberBlob(fileId, u) {
    M.blobs.set(fileId, u);
    while (M.blobs.size > 3) {
      const k = M.blobs.keys().next().value;
      if (cur() && pickFile(cur()).id === k) break;
      URL.revokeObjectURL(M.blobs.get(k)); M.blobs.delete(k);
    }
  }
  async function driveFetch(fileId, onPct) {
    let tok = await getToken();
    const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true';
    let r = await fetch(url, { headers: { Authorization: 'Bearer ' + tok } });
    if (r.status === 401) { tok = await getToken(true); r = await fetch(url, { headers: { Authorization: 'Bearer ' + tok } }); }
    if (!r.ok) throw new Error('ดึงไฟล์จาก Drive ไม่ได้ (HTTP ' + r.status + ')');
    const total = Number(r.headers.get('content-length')) || 0;
    if (!onPct || !r.body || !r.body.getReader) return r.blob();
    const reader = r.body.getReader(); const parts = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onPct(got, total); }
    return new Blob(parts, { type: r.headers.get('content-type') || 'audio/flac' });
  }
  async function putCache(name, fileId, blob) {
    const c = await caches.open(name);
    await c.put(offKey(fileId), new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/flac', 'Content-Length': String(blob.size) } }));
  }
  /** โหลดเพลงถัด ๆ ไปเก็บไว้ล่วงหน้า (ก่อนสิทธิ์ Google หมดอายุ) */
  async function bufferAhead(n) {
    if (!hasCaches() || M.buffering) return;
    M.buffering = true;
    try {
      const c = await caches.open(TMP_CACHE);
      for (let k = 1; k <= n; k++) {
        const t = M.queue[M.idx + k]; if (!t) break;
        const f = pickFile(t); if (!f || M.off.has(f.id) || await c.match(offKey(f.id))) continue;
        if (!(M.tok && Date.now() < M.tokExp)) break;
        await putCache(TMP_CACHE, f.id, await driveFetch(f.id));
      }
    } catch (e) {} finally { M.buffering = false; }
  }
  async function clearBuffer() { try { if (hasCaches()) await caches.delete(TMP_CACHE); } catch (e) {} }

  /** โหลดทั้งอัลบั้มเก็บในเครื่อง */
  async function downloadAlbum(id, onProgress) {
    if (!hasCaches()) throw new Error('เบราว์เซอร์นี้เก็บไฟล์ในเครื่องไม่ได้');
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    const q = await tracksOf(id);
    if (!q.length) throw new Error('อัลบั้มนี้ไม่มีไฟล์เพลง');
    const a = (M.index && M.index.records[id]) || {};
    const totalBytes = q.reduce((s, t) => s + ((pickFile(t) || {}).size || 0), 0);
    let doneBytes = 0; const files = [];
    for (let i = 0; i < q.length; i++) {
      const f = pickFile(q[i]); if (!f) continue;
      const c = await caches.open(OFF_CACHE);
      if (!(await c.match(offKey(f.id)))) {
        const blob = await driveFetch(f.id, got => onProgress && onProgress({ i: i, n: q.length, pct: totalBytes ? Math.min(99, Math.floor((doneBytes + got) / totalBytes * 100)) : 0 }));
        await putCache(OFF_CACHE, f.id, blob);
      }
      doneBytes += f.size || 0; files.push(f.id); M.off.add(f.id);
      if (onProgress) onProgress({ i: i + 1, n: q.length, pct: totalBytes ? Math.floor(doneBytes / totalBytes * 100) : 0 });
    }
    const m = offMeta();
    m[id] = { artist: a.artist || '', album: a.album || '', image: a.image || '', year: a.year || '', rank: a.rank, bytes: totalBytes, at: Date.now(), files: files,
      tracks: q.map(t => ({ title: t.title, no: t.no, disc: t.disc, lossless: t.lossless, lossy: t.lossy })) };
    setOffMeta(m);
    emit('offline');
  }
  async function removeAlbum(id) {
    const m = offMeta(); const a = m[id]; if (!a) return;
    delete m[id]; setOffMeta(m);
    const keep = offFiles();
    if (hasCaches()) { const c = await caches.open(OFF_CACHE); for (const f of a.files || []) if (!keep.has(f)) await c.delete(offKey(f)); }
    M.off = keep; emit('offline');
  }

  /** รายชื่อเพลงของอัลบั้ม (ออนไลน์: ถาม backend แล้วจำไว้ · ออฟไลน์: ใช้ที่เก็บไว้) → Promise */
  function tracksOf(id) {
    if (M.tcache[id]) return Promise.resolve(M.tcache[id]);
    const om = offMeta()[id];
    const mk = (list, a) => list.map((t, i) => Object.assign({}, t, { i: i, recordId: id, artist: a.artist, album: a.album, image: a.image }));
    if (om && (!navigator.onLine || !M.index)) return Promise.resolve(M.tcache[id] = mk(om.tracks, om));
    return new Promise((res, rej) => {
      const a = (M.index && M.index.records[id]) || om || {};
      run().withSuccessHandler(r => res(M.tcache[id] = mk((r && r.tracks) || [], a)))
        .withFailureHandler(err => (om ? res(M.tcache[id] = mk(om.tracks, om)) : rej(err))).getTracks(id, S.token);
    });
  }

  async function fetchBlobUrl(fileId) {
    if (M.blobs.has(fileId)) return M.blobs.get(fileId);
    const cu = await cachedBlobUrl(fileId); if (cu) return cu;
    if (!(M.tok && Date.now() < M.tokExp)) {
      setLoadStatus(fileId, 'auth');
      // ถ้ารอนานแล้วยังไม่ได้สิทธิ์ → บอกวิธีแก้ (หน้าต่าง Google อาจเปิดเป็นแท็บใหม่หรือถูกบล็อก)
      clearTimeout(M.authHint);
      M.authHint = setTimeout(() => { if (!(M.tok && Date.now() < M.tokExp) && M.loadingId === fileId) toast('ยังไม่ได้สิทธิ์ Google — ดูว่ามีแท็บ/หน้าต่าง Google เปิดค้างไหม หรือ Chrome บล็อกป๊อปอัป แล้วแตะ ▶️ อีกครั้ง', 'info'); }, 15000);
    }
    let tok = await getToken();
    clearTimeout(M.authHint);
    setLoadStatus(fileId, 0);
    const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true';
    let r = await fetch(url, { headers: { Authorization: 'Bearer ' + tok } });
    if (r.status === 401) { tok = await getToken(true); r = await fetch(url, { headers: { Authorization: 'Bearer ' + tok } }); }
    if (!r.ok) throw new Error('ดึงไฟล์จาก Drive ไม่ได้ (HTTP ' + r.status + ')');
    const u = URL.createObjectURL(await readWithProgress(r, fileId));
    rememberBlob(fileId, u);
    return u;
  }

  // ── queue / playback ───────────────────────────────────────────
  const cur = () => M.queue[M.idx];

  function playQueue(tracks, start) {
    unlock();
    const f0 = tracks[start || 0] && pickFile(tracks[start || 0]);
    if (!(f0 && M.off.has(f0.id))) primeAuth();   // เพลงแรกอยู่ในเครื่องแล้ว → ยังไม่ต้องขอสิทธิ์
    const rid = tracks[0] && tracks[0].recordId;
    if (rid && tracks.every(t => t.recordId === rid)) { pushRecentAlbum(rid); if (albumQueue().indexOf(rid) >= 0) unqueueAlbum(rid); }
    M.queue = tracks;
    M.idx = -1;
    loadIdx(start || 0);
  }

  async function loadIdx(i) {
    if (i < 0 || i >= M.queue.length) return;
    M.idx = i;
    const t = M.queue[i];
    const f = pickFile(t);
    showBar(t, true);
    const myId = f.id; M.loadingId = myId;
    try {
      let streaming = false;
      let u = M.blobs.get(f.id) || await cachedBlobUrl(f.id);
      if (!u && !M.noStream && navigator.onLine !== false) {
        // เล่นระหว่างดาวน์โหลด: ให้เครื่องเล่นดึงไฟล์จาก Drive เอง (เริ่มเล่นได้ทันที ไม่ต้องรอโหลดจบ)
        if (!(M.tok && Date.now() < M.tokExp)) setLoadStatus(myId, 'auth');
        const tok = await getToken();
        if (M.loadingId !== myId) return;
        u = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id) + '?alt=media&supportsAllDrives=true&access_token=' + encodeURIComponent(tok);
        M.streamTry = myId; streaming = true;
      }
      if (!u) u = await fetchBlobUrl(f.id);
      if (M.loadingId !== myId) return;          // ผู้ใช้กดเปลี่ยนเพลงระหว่างโหลด
      audio.src = u;
      M.loadingId = null;
      await audio.play().catch(e => { setPlayIcon(false); if (e && e.name === 'NotAllowedError') toast('แตะ ▶️ เพื่อเริ่มเล่น', 'info'); });
      showBar(t, false);
      markPlaying();
      if (!streaming) prefetch(i + 1);   // สตรีมได้แล้วไม่ต้องโหลดล่วงหน้า (ประหยัดเน็ต)
      emit('started');
    } catch (e) {
      if (M.loadingId !== myId) return;
      showBar(t, false);
      setPlayIcon(false);
      if (e && e.message === 'NEED_TAP') toast('แตะ ▶️ เพื่อยืนยันสิทธิ์ Google แล้วเล่นต่อ', 'info');
      else toast((e && e.message) || 'เล่นไม่ได้', 'error');
    }
  }

  function prefetch(i) {
    const t = M.queue[i];
    if (!t) return;
    setTimeout(() => fetchBlobUrl(pickFile(t).id).catch(() => {}), 1500);
  }

  function next(auto) {
    if (M.idx + 1 < M.queue.length) { if (!auto) { unlock(); primeAuth(); } loadIdx(M.idx + 1); }
    else { if (!auto) { unlock(); primeAuth(); } continueAlbum(auto); }
  }

  // ── จบอัลบั้มแล้วเล่นต่อ: คิวอัลบั้มก่อน → ไม่มีก็ตามโหมด (สุ่มอัลบั้ม / อัลบั้มถัดไปตาม Catalog / หยุด) ──
  const AQ_KEY = 'vee_albumq', AFTER_KEY = 'vee_after', RECENT_AL = 'vee_recent_al';
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsPut = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function albumQueue() { try { return JSON.parse(lsGet(AQ_KEY, '[]')) || []; } catch (e) { return []; } }
  function setAlbumQueue(q) { lsPut(AQ_KEY, JSON.stringify(q)); emit('aq'); }
  function queueAlbum(id) {
    const q = albumQueue().filter(x => x !== id); q.push(id); setAlbumQueue(q);
    const a = albumInfo(id); toast('➕ ต่อคิว: ' + (a.album || id) + ' (ลำดับที่ ' + q.length + ')', 'success');
  }
  function unqueueAlbum(id) { setAlbumQueue(albumQueue().filter(x => x !== id)); }
  function moveAlbum(id, d) { const q = albumQueue(); const i = q.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= q.length) return; [q[i], q[j]] = [q[j], q[i]]; setAlbumQueue(q); }
  const afterMode = () => lsGet(AFTER_KEY, 'random');           // 'random' | 'catalog' | 'stop'
  function setAfterMode(m) { lsPut(AFTER_KEY, m); emit('aq'); }
  function albumInfo(id) { return (M.index && M.index.records && M.index.records[id]) || offMeta()[id] || {}; }
  function playableAlbums() {
    const off = offMeta();
    const ids = new Set(Object.keys(off));
    if (M.index && M.index.records && navigator.onLine !== false) Object.keys(M.index.records).forEach(id => { if ((M.index.records[id].tracks || 0) > 0) ids.add(id); });
    const rk = id => { const a = albumInfo(id); return a.rank == null ? 1e9 : a.rank; };
    return [...ids].sort((a, b) => rk(a) - rk(b));
  }
  function pushRecentAlbum(id) {
    let r = []; try { r = JSON.parse(lsGet(RECENT_AL, '[]')) || []; } catch (e) {}
    lsPut(RECENT_AL, JSON.stringify([id].concat(r.filter(x => x !== id)).slice(0, 15)));
  }
  function pickNextAlbum(curId) {
    const all = playableAlbums().filter(id => navigator.onLine !== false || offMeta()[id]);
    let q = albumQueue();
    while (q.length) {
      const id = q.shift(); setAlbumQueue(q);
      if (all.indexOf(id) >= 0) return id;
    }
    const mode = afterMode();
    if (mode === 'stop' || !all.length) return null;
    if (mode === 'catalog') { const i = all.indexOf(curId); return all[(i + 1) % all.length]; }
    let recent = []; try { recent = JSON.parse(lsGet(RECENT_AL, '[]')) || []; } catch (e) {}
    let pool = all.filter(id => id !== curId && recent.indexOf(id) < 0);
    if (!pool.length) pool = all.filter(id => id !== curId);
    if (!pool.length) pool = all;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  async function continueAlbum(auto) {
    const t = cur();
    if (M.queue.externalFill) { setPlayIcon(false); return; }      // โหมดสุ่มทั้งคลังเติมเพลงเอง
    const id = pickNextAlbum(t && t.recordId);
    if (!id) { if (auto) setPlayIcon(false); return; }
    try {
      const q = await tracksOf(id);
      if (!q.length) { if (auto) setPlayIcon(false); return; }
      const a = albumInfo(id);
      toast('💿 ต่อด้วย: ' + (a.album || id) + (a.artist ? ' — ' + a.artist : ''), 'info');
      playQueue(q.map(x => Object.assign({}, x)), 0);
    } catch (e) { setPlayIcon(false); toast('เล่นอัลบั้มถัดไปไม่ได้: ' + ((e && e.message) || ''), 'error'); }
  }
  function prev() {
    if (audio && audio.currentTime > 4) { audio.currentTime = 0; return; }
    if (M.idx > 0) { primeAuth(); loadIdx(M.idx - 1); }
  }
  function toggle() {
    if (!audio || !audio.src || audio.src.startsWith('data:')) { if (M.idx >= 0) { unlock(); primeAuth(); loadIdx(M.idx); } return; }
    if (audio.paused) audio.play(); else audio.pause();
  }
  function stop() {
    if (!audio) return;
    audio.pause(); audio.removeAttribute('src'); audio.load();
    M.blobs.forEach(u => URL.revokeObjectURL(u)); M.blobs.clear();
    M.queue = []; M.idx = -1; M.loadingId = null;
    document.getElementById('mp-bar').style.display = 'none';
    document.body.classList.remove('mp-on');
    markPlaying();
  }

  function showBar(t, loading) {
    const bar = document.getElementById('mp-bar');
    bar.style.display = 'block';
    document.body.classList.add('mp-on');
    syncBarHeight();
    document.getElementById('mp-cover').innerHTML = t.image ? `<img src="${esc(t.image)}" alt="">` : '🎵';
    document.getElementById('mp-title').textContent = (loading ? '⏳ ' : '') + t.title;
    document.getElementById('mp-sub').textContent = [t.artist, t.album].filter(Boolean).join(' · ') + `  (${M.idx + 1}/${M.queue.length})`;
    emit('track');
    if ('mediaSession' in navigator && !loading) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: t.title, artist: t.artist || '', album: t.album || '',
          artwork: t.image ? [{ src: t.image, sizes: '512x512' }] : [],
        });
      } catch (e) {}
    }
  }

  // ความสูงจริงของแถบเล่นเพลง → ให้หน้าต่าง/Crate หยุดเหนือแถบพอดี (มือถือกับคอมสูงไม่เท่ากัน)
  function syncBarHeight() {
    const bar = document.getElementById('mp-bar');
    if (bar && bar.offsetHeight) document.body.style.setProperty('--mp-h', bar.offsetHeight + 'px');
  }
  window.addEventListener('resize', () => { if (document.body.classList.contains('mp-on')) syncBarHeight(); });

  function markPlaying() {
    const t = cur();
    document.querySelectorAll('.mus-tr').forEach(el => {
      const on = el.dataset.q != null ? (M.idx >= 0 && Number(el.dataset.q) === M.idx)
        : (!!t && el.dataset.rec === t.recordId && Number(el.dataset.i) === t.i);
      el.classList.toggle('on', on);
    });
  }

  // ── รายชื่อเพลง (ใช้ร่วมกัน: หน้ารายละเอียด / หน้าต่างอัลบั้ม / คิว) ──────
  M.lists = {};
  function rowsHtml(q, key) {
    let lastDisc = null;
    return q.map((t, i) => {
      const f = pickFile(t);
      const discHead = t.disc && t.disc !== lastDisc ? `<div style="font-size:11px;color:var(--subtext);margin:6px 10px 2px">${esc(t.disc)}</div>` : '';
      lastDisc = t.disc;
      const data = key === 'queue' ? `data-q="${i}"` : `data-rec="${esc(t.recordId)}" data-i="${t.i}"`;
      return discHead + `<div class="mus-tr" ${data} onclick="Music.playList('${key}',${i})">
        <span class="mus-no">${t.no != null ? t.no : i + 1}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.title)}${key === 'queue' && t.album ? `<span style="color:var(--subtext);font-size:11px"> · ${esc(t.album)}</span>` : ''}</span>
        <span class="mus-fmt">${f ? esc(f.ext) + ' · ' + mb(f.size) : ''}</span></div>`;
    }).join('');
  }

  /** แตะเพลงในรายการ → เล่นเพลงนั้น (ต่อด้วยเพลงถัดไปในรายการเดียวกัน) */
  function playList(key, i) {
    if (key === 'queue') { unlock(); primeAuth(); loadIdx(i); return; }
    const q = M.lists[key];
    if (q && q.length) playQueue(q.slice(), i);
  }

  function shuffleList(key) {
    const q = (M.lists[key] || []).slice();
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    if (q.length) playQueue(q, 0);
  }

  /** หน้าต่างอัลบั้ม: รายชื่อเพลงให้เลือก */
  function openAlbum(id) {
    mount();
    const a = (M.index && M.index.records[id]) || {};
    document.getElementById('mus-modal-title').textContent = a.album || id;
    const body = document.getElementById('mus-modal-body');
    body.innerHTML = '<div style="padding:30px;text-align:center"><div class="spinner spinner-dark"></div></div>';
    openModal('mus-modal');
    run().withSuccessHandler(res => {
      const tracks = (res && res.tracks) || [];
      const q = tracks.map((t, i) => Object.assign({}, t, { i: i, recordId: id, artist: a.artist, album: a.album, image: a.image }));
      M.lists.album = q;
      body.innerHTML = `<div class="mus-ahead">
          <div class="im">${a.image ? `<img src="${esc(a.image)}" alt="">` : '🎵'}</div>
          <div style="flex:1;min-width:0"><div style="font-weight:700;font-size:16px">${esc(a.album || id)}</div>
            <div style="color:var(--subtext);font-size:13px">${esc(a.artist || '')} · ${q.length} เพลง</div>
            <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
              <button class="btn btn-primary btn-sm" onclick="Music.playList('album',0)">▶️ เล่นทั้งอัลบั้ม</button>
              <button class="btn btn-ghost btn-sm" onclick="Music.shuffleList('album')">🔀 สุ่มเพลง</button>
              <button class="btn btn-ghost btn-sm" onclick="Music.queueAlbum('${esc(id)}')" title="เล่นต่อจากอัลบั้มที่กำลังเล่น">➕ ต่อคิว</button>
              <button class="btn btn-ghost btn-sm" onclick="closeModal('mus-modal');viewRecord('${esc(id)}')">💿 ดูแผ่น</button>
            </div></div></div>` +
        (q.length ? `<div class="mus-tracks tall">${rowsHtml(q, 'album')}</div>`
                  : '<div style="padding:20px;text-align:center;color:var(--subtext)">อัลบั้มนี้ยังไม่มีไฟล์เพลง</div>');
      markPlaying();
    }).withFailureHandler(err => { body.innerHTML = `<div style="color:var(--accent);padding:20px">❌ ${esc((err && err.message) || 'โหลดไม่ได้')}</div>`; })
      .getTracks(id, S.token);
  }

  /** แผงรายชื่อเพลงในหน้า Crate Digging (แสดงในกล่องที่ Crate ส่งมา) */
  M.tcache = {};
  function renderTrackPanel(id, el, autoplay) {
    mount();
    if (autoplay) { unlock(); primeAuth(); }      // ต้องเรียกตอนแตะ ก่อน await
    const a = (M.index && M.index.records[id]) || {};
    const draw = q => {
      if (!el.isConnected) return;
      M.lists.crate = q;
      el.innerHTML = q.length
        ? `<div class="mus-head"><b>🎧 ${q.length} เพลง</b>
             <div style="display:flex;gap:6px">
               <button class="btn btn-primary btn-sm" onclick="Music.playList('crate',0)">▶️ เล่นทั้งหมด</button>
               <button class="btn btn-ghost btn-sm" onclick="Music.shuffleList('crate')" title="สุ่มลำดับเพลง">🔀</button>
             </div></div>
           <div class="mus-tracks">${rowsHtml(q, 'crate')}</div>`
        : '<div style="padding:20px;text-align:center;color:var(--subtext)">แผ่นนี้ยังไม่มีไฟล์เพลง</div>';
      markPlaying();
      const on = el.querySelector('.mus-tr.on'); if (on) on.scrollIntoView({ block: 'nearest' });
      if (autoplay && q.length) { const t = cur(); if (!(t && t.recordId === id)) playQueue(q.slice(), 0); }
    };
    if (M.tcache[id]) { draw(M.tcache[id]); return; }
    el.innerHTML = '<div style="padding:30px;text-align:center"><div class="spinner spinner-dark"></div></div>';
    run().withSuccessHandler(res => {
      const q = ((res && res.tracks) || []).map((t, i) => Object.assign({}, t, { i: i, recordId: id, artist: a.artist, album: a.album, image: a.image }));
      M.tcache[id] = q;
      draw(q);
    }).withFailureHandler(err => { if (el.isConnected) el.innerHTML = `<div style="color:var(--accent);padding:14px">❌ ${esc((err && err.message) || 'โหลดไม่ได้')}</div>`; })
      .getTracks(id, S.token);
  }

  /** คิวที่กำลังเล่น */
  function openQueue() {
    mount();
    document.getElementById('mus-modal-title').textContent = '🎶 กำลังเล่น';
    const body = document.getElementById('mus-modal-body');
    body.innerHTML = (M.queue.length
      ? `<div style="font-size:12px;color:var(--subtext);margin-bottom:8px">แตะเพลงเพื่อข้ามไปเล่น</div><div class="mus-tracks" style="max-height:min(40vh,360px)">${rowsHtml(M.queue, 'queue')}</div>`
      : '<div style="padding:20px;text-align:center;color:var(--subtext)">ยังไม่มีเพลงในคิว</div>') + `<div id="mus-aq">${aqHtml()}</div>`;
    openModal('mus-modal');
    markPlaying();
    const on = body.querySelector('.mus-tr.on'); if (on) on.scrollIntoView({ block: 'center' });
  }

  function aqHtml() {
    const q = albumQueue(), m = afterMode();
    const seg = (v, l) => `<button class="mus-seg${m === v ? ' on' : ''}" onclick="Music.setAfterMode('${v}')">${l}</button>`;
    return `<div class="mus-sec"><div class="mus-head"><b>💿 เมื่อจบอัลบั้ม</b></div>
      <div class="mus-segs" style="display:inline-flex;margin-bottom:10px">${seg('random', '🔀 สุ่มอัลบั้ม')}${seg('catalog', '➡️ ถัดไปตาม Catalog')}${seg('stop', '⏹ หยุด')}</div>
      <div class="mus-head"><b>คิวอัลบั้มถัดไป (${q.length})</b></div>
      ${q.length ? q.map((id, i) => { const a = albumInfo(id); return `<div class="mus-tr" style="cursor:default">
          <span class="mus-no">${i + 1}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.album || id)}<span style="color:var(--subtext);font-size:11px"> · ${esc(a.artist || '')}</span></span>
          <button class="mp-btn" style="font-size:14px" onclick="Music.moveAlbum('${esc(id)}',-1)" title="เลื่อนขึ้น">▲</button>
          <button class="mp-btn" style="font-size:14px" onclick="Music.unqueueAlbum('${esc(id)}')" title="เอาออก">✕</button></div>`; }).join('')
        : `<div style="font-size:12px;color:var(--subtext)">ยังไม่มี — กด ➕ ต่อคิว ในหน้าอัลบั้ม ถ้าไม่ได้เลือกไว้ ระบบจะ${m === 'stop' ? 'หยุดเมื่อจบอัลบั้ม' : m === 'catalog' ? 'เล่นอัลบั้มถัดไปตามลำดับ Catalog' : 'สุ่มอัลบั้มอื่นต่อให้'}</div>`}</div>`;
  }
  document.addEventListener('vee-music', e => { if (e.detail && e.detail.type === 'aq') { const el = document.getElementById('mus-aq'); if (el) el.innerHTML = aqHtml(); } });

  function openCurrent() { const t = cur(); if (t && typeof viewRecord === 'function') viewRecord(t.recordId); }

  // ── index (ใครมีเพลง) ──────────────────────────────────────────
  function loadIndex(cb, onFail) {
    run().withSuccessHandler(ix => { M.index = ix; M.allowed = true; if (cb) cb(ix); refreshBadges(); })
      .withFailureHandler(err => { M.allowed = false; if (onFail) onFail(err); }).getMusicIndex(S.token);
  }
  function has(id) { return !!(M.index && M.index.records && M.index.records[id]); }
  function refreshBadges() {
    document.querySelectorAll('.record-card[data-id]').forEach(c => {
      const id = c.dataset.id;
      let b = c.querySelector('.mus-badge');
      if (has(id) && !b) { const span = document.createElement('span'); span.className = 'mus-badge'; span.title = 'มีไฟล์เพลง'; span.textContent = '🎧'; const m = c.querySelector('.record-card-meta'); if (m) m.appendChild(span); }
      else if (!has(id) && b) b.remove();
    });
  }

  // ── ในหน้ารายละเอียดแผ่น ────────────────────────────────────────
  function renderInDetail(r) {
    if (!canListen() || !r || !r.id) return;
    mount();
    const body = document.getElementById('view-modal-body');
    let sec = document.getElementById('mus-sec');
    if (!sec) { sec = document.createElement('div'); sec.id = 'mus-sec'; sec.className = 'mus-sec'; const g = body.querySelector('.view-grid'); if (g) g.after(sec); else body.appendChild(sec); }
    sec.dataset.rec = r.id;
    sec.innerHTML = `<div class="mus-head"><b>🎧 เพลง</b><span style="font-size:12px;color:var(--subtext)">กำลังตรวจ…</span></div>`;
    run().withSuccessHandler(res => {
      if (sec.dataset.rec !== r.id) return;
      const tracks = (res && res.tracks) || [];
      if (M.index && M.index.records) {
        if (tracks.length) M.index.records[r.id] = Object.assign(M.index.records[r.id] || {}, { tracks: tracks.length, artist: r.artist, album: r.album, image: r.image });
        else delete M.index.records[r.id];
        refreshBadges();
      }
      if (!tracks.length && !isAdmin()) { sec.remove(); return; }   // ผู้ฟัง: แผ่นที่ไม่มีเพลงไม่ต้องแสดงอะไร
      if (!tracks.length) {
        sec.innerHTML = `<div class="mus-head"><b>🎧 เพลง</b></div>
          <div style="font-size:12px;color:var(--subtext);line-height:1.7;margin-bottom:10px">
            ${res && res.folderId ? 'โฟลเดอร์ยังว่าง — ลากไฟล์เพลง (FLAC / MP3 / M4A) ใส่โฟลเดอร์ แล้วกด 🔄 ตรวจอีกครั้ง'
              : 'ยังไม่มีไฟล์เพลงของแผ่นนี้ — กดสร้างโฟลเดอร์ แล้วลากไฟล์เพลงใส่ใน Google Drive'}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${res && res.folderUrl ? `<a class="btn btn-secondary btn-sm" href="${esc(res.folderUrl)}" target="_blank" rel="noopener">📁 เปิดโฟลเดอร์</a>`
              : `<button class="btn btn-secondary btn-sm" onclick="Music.createFolder('${esc(r.id)}', this)">📁 สร้างโฟลเดอร์เพลง</button>`}
            <button class="btn btn-ghost btn-sm" onclick="Music.renderInDetail(Music._rec)">🔄 ตรวจอีกครั้ง</button>
          </div>`;
        M._rec = r;
        return;
      }
      M._rec = r;
      if (!clientId()) {
        sec.innerHTML = `<div class="mus-head"><b>🎧 เพลง (${tracks.length})</b></div><div style="font-size:12px;color:var(--subtext)">
          มีไฟล์เพลงแล้ว แต่ยังไม่ได้ตั้งค่าการเชื่อม Google Drive — ${isAdmin() ? `<a href="#" style="color:var(--accent)" onclick="closeModal('view-modal');navigate('music');return false">ไปตั้งค่าที่หน้า 🎧 คลังเพลง</a>` : 'ติดต่อ Admin'}</div>`;
        return;
      }
      const q = tracks.map((t, i) => Object.assign({}, t, { i: i, recordId: r.id, artist: r.artist, album: r.album, image: r.image }));
      M.lists.detail = q;
      const rows = rowsHtml(q, 'detail');
      sec.innerHTML = `<div class="mus-head"><b>🎧 เพลง (${q.length})</b>
          <div style="display:flex;gap:6px">
            <button class="btn btn-primary btn-sm" onclick="Music.playList('detail',0)">▶️ เล่นทั้งแผ่น</button>
            <button class="btn btn-ghost btn-sm" onclick="Music.shuffleList('detail')" title="สุ่มลำดับเพลง">🔀</button>
            ${isAdmin() ? `<a class="btn btn-ghost btn-sm" href="${esc(res.folderUrl)}" target="_blank" rel="noopener" title="เปิดโฟลเดอร์ใน Drive">📁</a>` : ''}
          </div></div><div class="mus-tracks">${rows}</div>`;
      markPlaying();
    }).withFailureHandler(err => {
      sec.innerHTML = `<div class="mus-head"><b>🎧 เพลง</b></div><div style="font-size:12px;color:var(--accent)">❌ ${esc((err && err.message) || 'โหลดไม่ได้')}</div>`;
    }).getTracks(r.id, S.token);
  }

  function playDetail(i) { playList('detail', i); }

  function createFolder(id, btn) {
    const w = window.open('about:blank', '_blank');   // เปิดแท็บไว้ก่อน (มือถือบล็อก popup หลัง await)
    btn.disabled = true; btn.textContent = 'กำลังสร้าง…';
    run().withSuccessHandler(f => {
      if (w) w.location.href = f.url; else window.open(f.url, '_blank');
      toast('สร้างโฟลเดอร์ "' + f.name + '" แล้ว — ลากไฟล์เพลงใส่ แล้วกด 🔄 ตรวจอีกครั้ง', 'success');
      renderInDetail(M._rec);
    }).withFailureHandler(err => { if (w) w.close(); btn.disabled = false; btn.textContent = '📁 สร้างโฟลเดอร์เพลง'; handleErr(err); })
      .createMusicFolder(id, S.token);
  }

  // ── หน้า "คลังเพลง" ─────────────────────────────────────────────
  function loadPage() {
    mount();
    const root = document.getElementById('music-root');
    root.innerHTML = header() + '<div style="padding:40px;text-align:center"><div class="spinner spinner-dark"></div></div>';
    loadIndex(renderPage, err => {
      root.innerHTML = header() + `<div style="padding:40px 20px;text-align:center;color:var(--subtext)">${(err && err.message) === 'NO_MUSIC_ACCESS' ? 'บัญชีนี้ยังไม่ได้รับสิทธิ์ฟังเพลง — ติดต่อ Admin' : '❌ ' + esc((err && err.message) || 'โหลดไม่ได้')}</div>`;
    });
  }

  function header() {
    const q = quality();
    return `<div class="top-bar">
      <div><div class="page-title">🎧 คลังเพลง</div><div class="page-subtitle" id="music-sub">ไฟล์เพลงของแผ่นในคอลเลกชัน เก็บใน Google Drive ของคุณ</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <select onchange="Music.setQuality(this.value)" style="width:auto" title="คุณภาพเสียง">
          <option value="lossy" ${q === 'lossy' ? 'selected' : ''}>🔋 ประหยัด (MP3/M4A ก่อน)</option>
          <option value="lossless" ${q === 'lossless' ? 'selected' : ''}>💎 เต็ม (FLAC ก่อน)</option>
        </select>
        <button class="btn btn-ghost btn-sm" onclick="Music.shuffle()">🔀 สุ่มอัลบั้ม</button>
        ${isAdmin() ? `<button class="btn btn-secondary btn-sm" id="mus-scan-btn" onclick="Music.scan()">🔄 สแกนคลังเพลง</button>
        ${M.index && M.index.rootUrl ? `<a class="btn btn-ghost btn-sm" href="${esc(M.index.rootUrl)}" target="_blank" rel="noopener">📁 เปิดใน Drive</a>` : ''}
        <button class="btn btn-ghost btn-sm" onclick="Music.setRoot()" title="เลือกโฟลเดอร์คลังเพลง">⚙️ โฟลเดอร์</button>` : `<button class="btn btn-ghost btn-sm" onclick="Music.loadPage()" title="โหลดใหม่">🔄</button>`}
        ${clientId() ? `<button class="btn btn-ghost btn-sm" onclick="Music.signOutGoogle()" title="ยกเลิกสิทธิ์อ่าน Drive ในเบราว์เซอร์นี้">🔓</button>` : ''}
      </div></div>`;
  }

  function albums() {
    const rec = (M.index && M.index.records) || {};
    return Object.keys(rec).map(id => Object.assign({ id: id }, rec[id]))
      .sort((a, b) => ((a.rank == null ? 1e9 : a.rank) - (b.rank == null ? 1e9 : b.rank)) || String(a.artist || '').localeCompare(String(b.artist || ''), 'th'));
  }

  function setupCard() {
    const origin = location.origin;
    return `<div class="card" style="margin-bottom:18px"><div class="card-body" style="line-height:1.8;font-size:13px">
      <div style="font-weight:700;font-size:15px;margin-bottom:6px">🔐 ตั้งค่าครั้งแรก: เชื่อม Google Drive แบบอ่านอย่างเดียว</div>
      <div style="color:var(--subtext)">สร้าง OAuth Client ID ใน <a href="https://console.cloud.google.com/" target="_blank" rel="noopener" style="color:var(--accent)">Google Cloud Console</a> (ฟรี) ด้วยบัญชีที่เก็บไฟล์เพลง:</div>
      <ol style="padding-left:20px;margin:6px 0">
        <li>สร้างโปรเจกต์ใหม่ เช่น <b>Vee Discography</b></li>
        <li>APIs &amp; Services → Library → เปิด <b>Google Drive API</b></li>
        <li>OAuth consent screen (Google Auth Platform) → External → ใส่ชื่อแอปและอีเมล → Audience: เพิ่มอีเมลตัวเองเป็น <b>Test user</b></li>
        <li>Data access → Add scope → <code>…/auth/drive.readonly</code></li>
        <li>Clients → Create client → <b>Web application</b> → Authorized JavaScript origins: <code>${esc(origin)}</code></li>
        <li>คัดลอก <b>Client ID</b> มาวางด้านล่าง</li>
      </ol>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        <input type="text" id="mus-client" placeholder="xxxxxxxx-xxxx.apps.googleusercontent.com" style="flex:1;min-width:240px">
        <button class="btn btn-primary btn-sm" onclick="Music.saveClientId()">💾 บันทึก</button>
      </div></div></div>`;
  }

  function saveClientId(clear) {
    const v = clear ? '' : (document.getElementById('mus-client') || {}).value || '';
    run().withSuccessHandler(r => {
      M.index = Object.assign(M.index || {}, { clientId: r.clientId }); M.tokenClient = null; M.tok = null;
      toast(r.clientId ? 'บันทึก Client ID แล้ว — ลองกดเล่นเพลงได้เลย' : 'ล้าง Client ID แล้ว', 'success');
      if (r.clientId) loadGis().catch(() => {});
      renderPage();
    }).withFailureHandler(handleErr).setMusicClientId(v.trim(), S.token);
  }

  // ── ตัวกรอง/ค้นหา/มุมมอง (จำค่าไว้ในเครื่อง) ─────────────────────────
  const F_KEY = 'vee_mus_filter';
  M.f = (() => { try { return (f => (f.sv !== 2 && (f.sort = 'catalog', f.sv = 2), f))(Object.assign({ q: '', view: 'albums', type: 'all', sort: 'catalog' }, JSON.parse(localStorage.getItem(F_KEY) || '{}'), { q: '' })); } catch (e) { return { q: '', view: 'albums', type: 'all', sort: 'catalog' }; } })();
  function saveF() { try { const { view, type, sort } = M.f; localStorage.setItem(F_KEY, JSON.stringify({ view, type, sort, sv: 2 })); } catch (e) {} }
  const norm = x => String(x == null ? '' : x).toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
  const cmpTh = (a, b) => String(a || '').localeCompare(String(b || ''), 'th', { numeric: true, sensitivity: 'base' });

  function filtered() {
    const q = norm(M.f.q);
    let list = albums().filter(a => M.f.type === 'all' || a.type === M.f.type);
    const songs = [];
    if (q) {
      list = list.filter(a => {
        const hitMeta = norm(a.artist).includes(q) || norm(a.album).includes(q) || norm(a.id).includes(q);
        let hitSong = false;
        (a.titles || []).forEach((t, i) => { if (norm(t).includes(q)) { hitSong = true; songs.push({ a: a, i: i, title: t }); } });
        return hitMeta || hitSong;
      });
    }
    const rk = x => (x.rank == null ? 1e9 : x.rank);
    const by = {
      catalog: (a, b) => rk(a) - rk(b) || cmpTh(a.artist, b.artist),                 // เหมือนหน้า Catalog: ศิลปิน → ลำดับอัลบั้มที่จัดไว้ → ปีที่ออก
      artist : (a, b) => cmpTh(a.artist, b.artist) || rk(a) - rk(b) || cmpTh(a.album, b.album),
      album  : (a, b) => cmpTh(a.album, b.album) || cmpTh(a.artist, b.artist),
      recent : (a, b) => String(b.updated || '').localeCompare(String(a.updated || '')) || cmpTh(a.artist, b.artist),
      tracks : (a, b) => (b.tracks || 0) - (a.tracks || 0) || cmpTh(a.artist, b.artist),
    }[M.f.sort] || ((a, b) => rk(a) - rk(b));
    list.sort(by);
    return { list: list, songs: songs.slice(0, 60) };
  }

  function albumCard(a) {
    return `<div class="mus-al" onclick="Music.openAlbum('${esc(a.id)}')">
      <div class="im">${a.image ? `<img src="${esc(a.image)}" loading="lazy" alt="">` : '🎵'}<div class="pl" title="เล่นทั้งอัลบั้ม" onclick="event.stopPropagation();Music.playAlbum('${esc(a.id)}')">▶</div></div>
      <div class="t">${esc(a.album || a.id)}</div><div class="a">${esc(a.artist || '')}${a.year ? ' · ' + esc(a.year) : ''} · ${a.tracks} เพลง${a.type ? ' · ' + esc(a.type) : ''}</div>
    </div>`;
  }

  function toolbar() {
    const f = M.f, seg = (v, label) => `<button class="mus-seg ${f.view === v ? 'on' : ''}" onclick="Music.setF('view','${v}')">${label}</button>`;
    return `<div class="mus-bar">
      <div class="mus-search"><span>🔍</span><input type="search" id="mus-q" placeholder="ค้นหาศิลปิน อัลบั้ม หรือชื่อเพลง…" value="${esc(f.q)}" oninput="Music.setQ(this.value)" autocomplete="off"></div>
      <div class="mus-segs">${seg('albums', '💿 อัลบั้ม')}${seg('artists', '👤 ศิลปิน')}</div>
      <select onchange="Music.setF('type',this.value)" title="ประเภท">
        <option value="all" ${f.type === 'all' ? 'selected' : ''}>ทุกประเภท</option>
        <option value="Vinyl" ${f.type === 'Vinyl' ? 'selected' : ''}>Vinyl</option>
        <option value="CD" ${f.type === 'CD' ? 'selected' : ''}>CD</option>
      </select>
      <select onchange="Music.setF('sort',this.value)" title="เรียงตาม">
        <option value="catalog" ${f.sort === 'catalog' ? 'selected' : ''}>เรียง: ตาม Catalog (ลำดับอัลบั้มจริง)</option>
        <option value="artist" ${f.sort === 'artist' ? 'selected' : ''}>เรียง: ศิลปิน ก–ฮ / A–Z</option>
        <option value="album" ${f.sort === 'album' ? 'selected' : ''}>เรียง: ชื่ออัลบั้ม</option>
        <option value="recent" ${f.sort === 'recent' ? 'selected' : ''}>เรียง: เพิ่มเพลงล่าสุด</option>
        <option value="tracks" ${f.sort === 'tracks' ? 'selected' : ''}>เรียง: จำนวนเพลงมากสุด</option>
      </select>
    </div>`;
  }

  function renderResults() {
    const box = document.getElementById('mus-results');
    if (!box) return;
    const all = albums();
    const { list, songs } = filtered();
    const total = list.reduce((s, a) => s + (a.tracks || 0), 0);
    const q = M.f.q.trim();
    let html = `<div style="font-size:12px;color:var(--subtext);margin-bottom:14px">${q || M.f.type !== 'all' ? `พบ ${fmt(list.length)} จาก ${fmt(all.length)} อัลบั้ม` : `${fmt(list.length)} อัลบั้ม`} · ${fmt(total)} เพลง${isAdmin() ? rootNote() : ''}${!isAdmin() && !q ? ' · ครั้งแรกที่กดเล่น Google จะถามสิทธิ์ — เลือกบัญชี Google ที่ได้รับแชร์โฟลเดอร์เพลง' : ''}</div>`;
    if (songs.length) {
      html += `<div class="mus-songhits"><div class="mus-h">🎵 เพลงที่ตรงกับ “${esc(q)}” (${songs.length})</div>
        ${songs.map(s => `<div class="mus-tr" onclick="Music.playAlbum('${esc(s.a.id)}',${s.i})">
          <span class="pi">▶</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title)}
          <span style="color:var(--subtext);font-size:11px"> · ${esc(s.a.artist || '')} — ${esc(s.a.album || '')}</span></span></div>`).join('')}</div>`;
    }
    if (!list.length) {
      html += `<div style="padding:40px 20px;text-align:center;color:var(--subtext)">ไม่พบอัลบั้มที่ตรงกับการค้นหา</div>`;
    } else if (M.f.view === 'artists') {
      const groups = new Map();
      list.forEach(a => { const k = norm(a.artist) || '—'; if (!groups.has(k)) groups.set(k, { name: a.artist || '—', items: [] }); groups.get(k).items.push(a); });
      // catalog: ลำดับกลุ่มตามที่เรียงมาแล้ว (อังกฤษก่อนไทย เหมือน Catalog) · แบบอื่น: เรียงชื่อศิลปิน
      const keys = M.f.sort === 'catalog' ? [...groups.keys()] : [...groups.keys()].sort((x, y) => cmpTh(groups.get(x).name, groups.get(y).name));
      html += keys.map(k => { const g = groups.get(k); const n = g.items.reduce((s, a) => s + (a.tracks || 0), 0);
        return `<div class="mus-artist">
          <div class="mus-ah"><span class="nm">${esc(g.name)}</span><span class="ct">${g.items.length} อัลบั้ม · ${n} เพลง</span>
            <button class="btn btn-ghost btn-sm" onclick="Music.playArtist('${esc(k).replace(/'/g, '&#39;')}')">🔀 สุ่มเพลงศิลปินนี้</button></div>
          <div class="mus-grid">${g.items.map(albumCard).join('')}</div></div>`; }).join('');
    } else {
      html += `<div class="mus-grid">${list.map(albumCard).join('')}</div>`;
    }
    box.innerHTML = html;
  }

  let qTimer = null;
  function setQ(v) { M.f.q = v; clearTimeout(qTimer); qTimer = setTimeout(renderResults, 180); }
  function setF(k, v) { M.f[k] = v; saveF(); if (k === 'view') { document.querySelectorAll('.mus-seg').forEach(b => b.classList.toggle('on', b.textContent.includes(v === 'albums' ? 'อัลบั้ม' : 'ศิลปิน'))); } renderResults(); }

  /** สุ่มเพลงทั้งหมดของศิลปิน (ทุกอัลบั้มที่มีเพลง) */
  function playArtist(key) {
    unlock(); primeAuth();
    const ids = albums().filter(a => (norm(a.artist) || '—') === key).map(a => a.id);
    if (!ids.length) return;
    toast('กำลังเตรียมเพลง…', 'info');
    const out = []; let left = ids.length;
    ids.forEach(id => {
      const a = M.index.records[id];
      run().withSuccessHandler(res => {
        ((res && res.tracks) || []).forEach((t, i) => out.push(Object.assign({}, t, { i: i, recordId: id, artist: a.artist, album: a.album, image: a.image })));
        if (--left === 0 && out.length) {
          for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
          playQueue(out, 0);
        }
      }).withFailureHandler(() => { --left; }).getTracks(id, S.token);
    });
  }

  function renderPage() {
    const root = document.getElementById('music-root');
    const list = albums();
    const noClient = !clientId()
      ? (isAdmin() ? setupCard() : '<div class="wl-box" style="margin-bottom:14px;padding:12px;border-radius:10px;background:var(--surface2);font-size:13px">ยังไม่ได้ตั้งค่าการเชื่อม Google Drive — ติดต่อ Admin</div>')
      : '';
    if (!list.length) {
      root.innerHTML = header() + noClient + (!isAdmin() ? '<div style="padding:40px 20px;text-align:center;color:var(--subtext)">ยังไม่มีไฟล์เพลงในคลัง</div>'
      : `<div style="padding:40px 20px;text-align:center;color:var(--subtext);line-height:1.9">
          ยังไม่มีไฟล์เพลงในคลัง<br>
          วิธีเพิ่ม: เปิดรายละเอียดแผ่น → <b>📁 สร้างโฟลเดอร์เพลง</b> → ลากไฟล์ใส่ใน Drive<br>
          หรือสร้างโฟลเดอร์เองใน "${esc((M.index && M.index.rootName) || 'Vee Discography Music')}" โดยตั้งชื่อขึ้นต้นด้วยรหัสแผ่น เช่น <b>VN00012 - ศิลปิน - อัลบั้ม</b> แล้วกด 🔄 สแกนคลังเพลง</div>`);
      return;
    }
    root.innerHTML = header() + noClient + toolbar() + '<div id="mus-results"></div>';
    renderResults();
  }

  function playAlbum(id, start) {
    unlock(); primeAuth();
    const a = M.index && M.index.records[id];
    run().withSuccessHandler(res => {
      const tracks = (res && res.tracks) || [];
      if (!tracks.length) { toast('อัลบั้มนี้ยังไม่มีไฟล์เพลง', 'error'); return; }
      playQueue(tracks.map((t, i) => Object.assign({}, t, { i: i, recordId: id, artist: a && a.artist, album: a && a.album, image: a && a.image })), Math.min(start || 0, tracks.length - 1));
    }).withFailureHandler(handleErr).getTracks(id, S.token);
  }

  function shuffle() {
    const list = albums();
    if (!list.length) { toast('ยังไม่มีอัลบั้มในคลังเพลง', 'error'); return; }
    playAlbum(list[Math.floor(Math.random() * list.length)].id);
  }

  function scan() {
    const btn = document.getElementById('mus-scan-btn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังสแกน…'; }
    run().withSuccessHandler(r => {
      M.tcache = {};
      toast(`พบ ${r.withTracks} อัลบั้ม · ${r.tracks} เพลง · ${fmt(r.sizeMB)} MB`, 'success');
      if (r.unmatched && r.unmatched.length) setTimeout(() => alert('โฟลเดอร์ที่ชื่อไม่ขึ้นต้นด้วยรหัสแผ่น (ระบบจับคู่ไม่ได้):\n\n' + r.unmatched.join('\n') + '\n\nเปลี่ยนชื่อให้ขึ้นต้นด้วยรหัส เช่น VN00012 - ...'), 300);
      loadPage();
    }).withFailureHandler(err => { if (btn) { btn.disabled = false; btn.textContent = '🔄 สแกนคลังเพลง'; } handleErr(err); })
      .scanMusicLibrary(S.token);
  }

  function rootNote() {
    const ix = M.index || {};
    return ix.rootName ? ` · โฟลเดอร์: <a href="${esc(ix.rootUrl)}" target="_blank" rel="noopener" style="color:var(--accent)">${esc(ix.rootName)}</a>${ix.rootCustom ? ' (แชร์มาจากบัญชีอื่น)' : ''}` : '';
  }

  function setRoot() {
    const cur = (M.index && M.index.rootCustom && M.index.rootUrl) || '';
    const v = prompt('วางลิงก์โฟลเดอร์ Google Drive ที่จะใช้เป็นคลังเพลง\n(โฟลเดอร์ต้องแชร์ให้บัญชีของระบบเป็น "ผู้แก้ไข" หรือเป็นสมาชิก Shared drive)\n\nเว้นว่าง = กลับไปใช้โฟลเดอร์เดิมในบัญชีของระบบ', cur);
    if (v === null) return;
    toast('กำลังตรวจสิทธิ์โฟลเดอร์…', 'info');
    run().withSuccessHandler(r => {
      M.index = Object.assign(M.index || {}, { rootId: r.rootId, rootUrl: r.rootUrl, rootName: r.rootName, rootCustom: r.rootCustom });
      toast(`ใช้โฟลเดอร์ "${r.rootName}" แล้ว · พบ ${r.scan.withTracks} อัลบั้ม`, 'success');
      loadPage();
    }).withFailureHandler(handleErr).setMusicRoot(v.trim(), S.token);
  }

  function setQuality(v) { try { localStorage.setItem(Q_KEY, v); } catch (e) {} toast(v === 'lossless' ? 'เล่นไฟล์ FLAC ก่อน (ใช้เน็ตมากขึ้น)' : 'เล่น MP3/M4A ก่อน (ประหยัดเน็ต)', 'info'); }

  function onLogin() {
    const nav = document.getElementById('nav-music');
    M.allowed = false; M.index = null; M.tcache = {}; M.tok = null; M.tokenClient = null;
    restoreTok();
    if (nav) nav.style.display = isAdmin() ? '' : 'none';
    if (isAdmin()) mount();
    // ทุกคนลองโหลด — ถ้าได้รับสิทธิ์ฟังเพลง เมนู 🎧 จะโผล่ขึ้นมา
    loadIndex(ix => {
      if (nav) nav.style.display = '';
      mount();
      if (ix && ix.clientId) loadGis().catch(() => {});
      emit('index');
    }, () => { if (nav && !isAdmin()) nav.style.display = 'none'; emit('index-failed'); });
  }

  window.Music = { onLogin, loadPage, renderInDetail, playDetail, playAlbum, createFolder, scan, shuffle, setQuality, saveClientId, signOutGoogle, setRoot, setQ, setF, playArtist, openAlbum, openQueue, playList, shuffleList, renderTrackPanel,
    has, refreshBadges, next, prev, toggle, stop, openCurrent, _rec: null,
    queueAlbum, unqueueAlbum, moveAlbum, setAfterMode, albumQueue, afterMode,
    // สำหรับโหมด Car
    api: { M: M, mount: mount, unlock: unlock, primeAuth: primeAuth, renewAuth: renewAuth, getToken: getToken, tokLeft: tokLeft, clearTok: clearTok,
      playQueue: playQueue, loadIdx: loadIdx, tracksOf: tracksOf, pickFile: pickFile, canListen: canListen, clientId: clientId,
      downloadAlbum: downloadAlbum, removeAlbum: removeAlbum, offMeta: offMeta, bufferAhead: bufferAhead, clearBuffer: clearBuffer,
      audio: () => audio, mmss: mmss, loadIndex: loadIndex } };
})();
