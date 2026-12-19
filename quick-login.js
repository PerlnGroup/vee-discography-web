/* ═══════════════════════════════════════════════════════════════
 *  VEE DISCOGRAPHY — เข้าสู่ระบบด่วน (สแกนนิ้ว / Face ID + PIN สำรอง)
 *  ต้องมี: google.script.run (shim), S, onLoggedIn, showLogin, setToken, toast, esc
 * ═══════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  const KEY = 'vee_device';          // { token, id, name, email, pinLen, bioId, exp }
  const DISMISS = 'vee_quick_dismissed';
  let pinBuf = '', busy = false, autoTried = false;

  // ── storage ────────────────────────────────────────────────────
  function load() { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && d.token ? d : null; } catch (e) { return null; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  function clearLocal() { try { localStorage.removeItem(KEY); } catch (e) {} }
  const hasDevice = () => {
    const d = load();
    if (d && d.exp && Date.now() > d.exp) { clearLocal(); return false; }
    return !!d;
  };

  // ── WebAuthn helpers ───────────────────────────────────────────
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const rand = n => crypto.getRandomValues(new Uint8Array(n));

  async function bioAvailable() {
    try {
      return !!(global.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable
        && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
    } catch (e) { return false; }
  }
  async function bioCreate(user) {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rand(32),
      rp: { name: 'Vee Discography', id: location.hostname },
      user: { id: rand(16), name: user.email || 'user', displayName: user.name || user.email || 'Vee' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000, attestation: 'none',
    }});
    return b64u(cred.rawId);
  }
  async function bioVerify(credId) {
    await navigator.credentials.get({ publicKey: {
      challenge: rand(32), rpId: location.hostname, timeout: 60000, userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: unb64u(credId) }],
    }});
    return true;
  }

  function deviceLabel() {
    const ua = navigator.userAgent;
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad'
      : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'อุปกรณ์';
    const br = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    return os + (br ? ' · ' + br : '') + (standalone ? ' (แอป)' : '');
  }

  // ══ หน้าปลดล็อก ═══════════════════════════════════════════════
  function ensureUnlockPage() {
    let el = document.getElementById('unlock-page');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'unlock-page';
    el.style.cssText = 'display:none';
    document.body.insertBefore(el, document.body.firstChild);
    return el;
  }

  function showUnlock() {
    const d = load();
    if (!d) { showLogin(); return; }
    pinBuf = ''; busy = false;
    document.getElementById('login-page').style.display = 'none';
    document.getElementById('app').style.display = 'none';
    const el = ensureUnlockPage();
    const initial = esc((d.name || d.email || '?').trim().charAt(0).toUpperCase());
    const dots = Array.from({ length: d.pinLen || 4 }, () => '<span class="ql-dot"></span>').join('');
    const keys = ['1','2','3','4','5','6','7','8','9','bio','0','del'].map(k => {
      if (k === 'bio') return d.bioId ? '<button class="ql-key ql-key-bio" data-k="bio" title="สแกนนิ้ว / Face ID">🔓</button>' : '<span></span>';
      if (k === 'del') return '<button class="ql-key ql-key-fn" data-k="del" aria-label="ลบ">⌫</button>';
      return `<button class="ql-key" data-k="${k}">${k}</button>`;
    }).join('');
    el.innerHTML = `
      <div class="login-card ql-card">
        <div class="ql-avatar">${initial}</div>
        <div class="ql-hello">สวัสดี ${esc(d.name || '')}</div>
        <div class="ql-sub">${d.bioId ? 'สแกนนิ้ว / Face ID หรือใส่ PIN' : 'ใส่ PIN เพื่อเข้าสู่ระบบ'}</div>
        ${d.bioId ? '<button class="login-btn ql-bio-btn" data-k="bio">🔓 ปลดล็อกด้วยสแกนนิ้ว / Face ID</button>' : ''}
        <div class="ql-dots">${dots}</div>
        <div class="ql-err"></div>
        <div class="ql-pad">${keys}</div>
        <div class="ql-links">
          <a href="#" data-act="password">ใช้อีเมลและรหัสผ่านแทน</a>
          <a href="#" data-act="forget">ลืมเครื่องนี้</a>
        </div>
      </div>`;
    el.style.display = 'flex';
    el.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); onKey(b.dataset.k); }));
    el.querySelector('[data-act="password"]').onclick = e => { e.preventDefault(); hideUnlock(); showLogin(true); };
    el.querySelector('[data-act="forget"]').onclick = e => { e.preventDefault(); forgetThisDevice(true); };
    document.addEventListener('keydown', keyHandler);
    // ลองเปิดสแกนนิ้วอัตโนมัติครั้งแรก (บางเบราว์เซอร์ต้องแตะปุ่มก่อน — ถ้าไม่ได้ก็เงียบไว้)
    if (d.bioId && !autoTried) { autoTried = true; setTimeout(() => unlockBio(true), 350); }
  }
  function hideUnlock() {
    const el = document.getElementById('unlock-page');
    if (el) el.style.display = 'none';
    document.removeEventListener('keydown', keyHandler);
  }
  function keyHandler(e) {
    if (/^\d$/.test(e.key)) onKey(e.key);
    else if (e.key === 'Backspace') onKey('del');
  }
  function setErr(msg) { const e = document.querySelector('#unlock-page .ql-err'); if (e) e.textContent = msg || ''; }
  function paintDots(state) {
    document.querySelectorAll('#unlock-page .ql-dot').forEach((dot, i) => {
      dot.classList.toggle('on', i < pinBuf.length);
      dot.classList.toggle('bad', state === 'bad');
    });
  }
  function onKey(k) {
    if (busy) return;
    const d = load(); if (!d) return;
    if (k === 'bio') { unlockBio(false); return; }
    if (k === 'del') { pinBuf = pinBuf.slice(0, -1); setErr(''); paintDots(); return; }
    if (pinBuf.length >= (d.pinLen || 6)) return;
    pinBuf += k; setErr(''); paintDots();
    if (pinBuf.length === (d.pinLen || 4)) unlockPin();
  }

  async function unlockBio(silent) {
    const d = load(); if (!d || !d.bioId || busy) return;
    try {
      await bioVerify(d.bioId);
    } catch (e) {
      if (!silent) setErr('สแกนไม่สำเร็จหรือถูกยกเลิก — ใส่ PIN แทนได้');
      return;
    }
    doDeviceLogin('bio', null);
  }
  function unlockPin() { doDeviceLogin('pin', pinBuf); }

  function doDeviceLogin(method, pin) {
    const d = load(); if (!d) return;
    busy = true; setErr('กำลังเข้าสู่ระบบ…');
    google.script.run
      .withSuccessHandler(res => {
        busy = false;
        if (!res || !res.token) { setErr('เกิดข้อผิดพลาด ลองใหม่'); return; }
        d.name = res.user.name; d.email = res.user.email; save(d);
        setToken(res.token);
        hideUnlock(); setErr('');
        onLoggedIn(res.user);
      })
      .withFailureHandler(err => {
        busy = false;
        const msg = (err && err.message) || '';
        if (/^DEVICE_/.test(msg)) {
          clearLocal(); hideUnlock(); showLogin(true);
          const why = msg === 'DEVICE_LOCKED' ? 'ใส่ PIN ผิดหลายครั้ง' : msg === 'DEVICE_EXPIRED' ? 'การจำเครื่องหมดอายุแล้ว' : 'เครื่องนี้ถูกยกเลิกแล้ว';
          if (global.showLoginError) showLoginError(why + ' — กรุณาเข้าสู่ระบบด้วยรหัสผ่าน');
          return;
        }
        pinBuf = ''; paintDots('bad'); setTimeout(() => paintDots(), 600);
        setErr(msg || 'เข้าสู่ระบบไม่ได้');
      })
      .deviceLogin(d.token, method, pin == null ? '' : String(pin));
  }

  function forgetThisDevice(confirmFirst) {
    const d = load(); if (!d) return;
    if (confirmFirst && !confirm('ลืมเครื่องนี้? ครั้งต่อไปต้องเข้าสู่ระบบด้วยรหัสผ่าน')) return;
    try { google.script.run.forgetThisDevice(d.token); } catch (e) {}
    clearLocal();
    if (document.getElementById('unlock-page') && document.getElementById('unlock-page').style.display !== 'none') {
      hideUnlock(); showLogin(true);
    }
  }

  // ══ เปิดใช้ (หลังล็อกอินด้วยรหัสผ่าน) ═════════════════════════════
  function ensureSetupModal() {
    let m = document.getElementById('ql-modal');
    if (m) return m;
    m = document.createElement('div');
    m.className = 'modal-backdrop'; m.id = 'ql-modal';
    m.innerHTML = `
      <div class="modal" style="max-width:420px">
        <div class="modal-header"><span>🔐 เข้าสู่ระบบด่วนบนเครื่องนี้</span><button class="modal-close" data-act="close">✕</button></div>
        <div class="modal-body">
          <p style="font-size:13px;color:var(--subtext);line-height:1.6;margin-bottom:14px">
            ครั้งต่อไปเปิดแอปแล้วสแกนนิ้ว / Face ID หรือใส่ PIN ก็เข้าได้เลย ไม่ต้องพิมพ์อีเมลและรหัสผ่าน (จำไว้ 90 วัน)
          </p>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="form-group"><label class="form-label">ตั้ง PIN (ตัวเลข 4–6 หลัก)</label>
              <input type="password" id="ql-pin1" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="new-password" placeholder="••••"></div>
            <div class="form-group"><label class="form-label">ยืนยัน PIN อีกครั้ง</label>
              <input type="password" id="ql-pin2" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="new-password" placeholder="••••"></div>
            <label id="ql-bio-row" style="display:none;align-items:center;gap:10px;font-size:13px;cursor:pointer">
              <input type="checkbox" id="ql-bio" checked style="width:18px;height:18px"> ใช้สแกนนิ้ว / Face ID ด้วย
            </label>
            <div id="ql-setup-err" style="color:var(--accent);font-size:12px;min-height:16px"></div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" data-act="later">ไม่ตอนนี้</button>
          <button class="btn btn-primary" data-act="enable">เปิดใช้</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    m.querySelector('[data-act="close"]').onclick = () => m.classList.remove('open');
    m.querySelector('[data-act="later"]').onclick = () => { try { localStorage.setItem(DISMISS, '1'); } catch (e) {} m.classList.remove('open'); };
    m.querySelector('[data-act="enable"]').onclick = enable;
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
    return m;
  }

  async function openSetup() {
    const m = ensureSetupModal();
    m.querySelector('#ql-pin1').value = ''; m.querySelector('#ql-pin2').value = '';
    m.querySelector('#ql-setup-err').textContent = '';
    m.querySelector('#ql-bio-row').style.display = (await bioAvailable()) ? 'flex' : 'none';
    m.classList.add('open');
    setTimeout(() => m.querySelector('#ql-pin1').focus(), 100);
  }

  async function enable() {
    const m = document.getElementById('ql-modal');
    const errEl = m.querySelector('#ql-setup-err');
    const btn = m.querySelector('[data-act="enable"]');
    const p1 = m.querySelector('#ql-pin1').value.trim(), p2 = m.querySelector('#ql-pin2').value.trim();
    if (!/^\d{4,6}$/.test(p1)) { errEl.textContent = 'PIN ต้องเป็นตัวเลข 4–6 หลัก'; return; }
    if (p1 !== p2) { errEl.textContent = 'PIN ทั้งสองช่องไม่ตรงกัน'; return; }
    if (/^(\d)\1+$/.test(p1) || '0123456789'.includes(p1) || '9876543210'.includes(p1)) { errEl.textContent = 'PIN เดาง่ายเกินไป (เช่น 1111, 1234) ลองตัวอื่น'; return; }

    const wantBio = m.querySelector('#ql-bio-row').style.display !== 'none' && m.querySelector('#ql-bio').checked;
    let bioId = null;
    btn.disabled = true; errEl.textContent = '';
    if (wantBio) {   // ต้องเรียกทันทีหลังกดปุ่ม (ก่อนรอเน็ต) ไม่งั้น iPhone จะไม่ยอมเปิดสแกน
      try { bioId = await bioCreate(S.user || {}); }
      catch (e) { errEl.textContent = 'ลงทะเบียนสแกนนิ้วไม่สำเร็จ — จะใช้ PIN อย่างเดียว'; }
    }
    google.script.run
      .withSuccessHandler(res => {
        btn.disabled = false;
        save({ token: res.deviceToken, id: res.id, name: res.name, email: res.email, pinLen: p1.length, bioId: bioId, exp: res.exp });
        m.classList.remove('open');
        toast(bioId ? 'เปิดใช้สแกนนิ้ว / Face ID + PIN แล้ว' : 'เปิดใช้ PIN แล้ว', 'success');
        if (S.curPage === 'security') renderSecurityPage();
      })
      .withFailureHandler(err => { btn.disabled = false; errEl.textContent = (err && err.message) || 'เปิดใช้ไม่สำเร็จ'; })
      .registerDevice(p1, deviceLabel(), S.token);
  }

  /** เรียกหลังล็อกอินด้วยรหัสผ่าน — ชวนเปิดใช้ถ้ายังไม่เคยตอบ "ไม่ตอนนี้" */
  function offerAfterLogin() {
    if (hasDevice()) return;
    try { if (localStorage.getItem(DISMISS)) return; } catch (e) {}
    setTimeout(openSetup, 700);
  }

  // ══ หน้า "เข้าสู่ระบบด่วน" ในแอป ═══════════════════════════════════
  function renderSecurityPage() {
    const box = document.getElementById('security-root'); if (!box) return;
    const d = load();
    box.innerHTML = `
      <div class="card" style="max-width:620px">
        <div class="card-header">📱 เครื่องนี้</div>
        <div class="card-body">
          ${d ? `<div style="font-size:14px;margin-bottom:6px">✅ เปิดใช้อยู่ — ${d.bioId ? 'สแกนนิ้ว / Face ID + PIN' : 'PIN'} (${d.pinLen} หลัก)</div>
                 <div style="font-size:12px;color:var(--subtext);margin-bottom:14px">หมดอายุ ${new Date(d.exp).toLocaleDateString('th-TH', { dateStyle: 'medium' })}</div>
                 <div style="display:flex;gap:8px;flex-wrap:wrap">
                   <button class="btn btn-secondary btn-sm" data-act="redo">🔁 ตั้งค่าใหม่</button>
                   <button class="btn btn-danger btn-sm" data-act="off">ปิดบนเครื่องนี้</button>
                 </div>`
               : `<div style="font-size:14px;margin-bottom:12px">ยังไม่ได้เปิดใช้บนเครื่องนี้</div>
                 <button class="btn btn-primary btn-sm" data-act="on">🔐 เปิดใช้สแกนนิ้ว / PIN</button>`}
        </div>
      </div>
      <div class="card" style="max-width:620px">
        <div class="card-header">🗂️ อุปกรณ์ที่จำไว้ ${S.user && S.user.role === 'Admin' ? '(ทุกคน)' : ''}</div>
        <div class="card-body" id="ql-devices"><div class="spinner spinner-dark"></div></div>
      </div>`;
    const on = box.querySelector('[data-act="on"]'), redo = box.querySelector('[data-act="redo"]'), off = box.querySelector('[data-act="off"]');
    if (on) on.onclick = openSetup;
    if (redo) redo.onclick = () => { forgetThisDevice(false); openSetup(); setTimeout(renderSecurityPage, 300); };
    if (off) off.onclick = () => { if (!confirm('ปิดเข้าสู่ระบบด่วนบนเครื่องนี้?')) return; forgetThisDevice(false); toast('ปิดแล้ว', 'success'); setTimeout(renderSecurityPage, 300); };
    loadDevices();
  }

  function loadDevices() {
    const list = document.getElementById('ql-devices'); if (!list) return;
    const me = load();
    google.script.run
      .withSuccessHandler(rows => {
        if (!rows || !rows.length) { list.innerHTML = '<div style="color:var(--subtext);font-size:13px">ยังไม่มีอุปกรณ์</div>'; return; }
        const fmtD = t => new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
        list.innerHTML = rows.map(r => `
          <div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)">
            <div style="flex:1;min-width:0">
              <div style="font-weight:600;font-size:13px">${esc(r.label)} ${me && me.id === r.id ? '<span class="badge badge-ss">เครื่องนี้</span>' : ''}</div>
              <div style="font-size:11px;color:var(--subtext)">${r.mine ? '' : esc(r.email) + ' · '}ใช้ล่าสุด ${fmtD(r.lastUsed)}</div>
            </div>
            <button class="btn btn-ghost btn-sm" data-rev="${esc(r.id)}">ยกเลิก</button>
          </div>`).join('');
        list.querySelectorAll('[data-rev]').forEach(b => b.onclick = () => {
          if (!confirm('ยกเลิกอุปกรณ์นี้? เครื่องนั้นต้องเข้าสู่ระบบด้วยรหัสผ่านใหม่')) return;
          google.script.run
            .withSuccessHandler(() => {
              if (me && me.id === b.dataset.rev) clearLocal();
              toast('ยกเลิกแล้ว', 'success'); renderSecurityPage();
            })
            .withFailureHandler(handleErr)
            .revokeDevice(b.dataset.rev, S.token);
        });
      })
      .withFailureHandler(err => { list.innerHTML = `<div style="color:var(--accent);font-size:13px">❌ ${esc((err && err.message) || 'โหลดไม่ได้')}</div>`; })
      .listDevices(S.token);
  }

  global.QuickLogin = { hasDevice, showUnlock, hideUnlock, offerAfterLogin, openSetup, renderSecurityPage, forgetThisDevice, _load: load };
})(window);
