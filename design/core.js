/* ===== fake accounts for the mockup: stored in this browser only ===== */
const NX = {
  key: 'verity-preview-1', skey: 'verity-preview-session-1', mem: null,
  seed() {
    return {
      users: [
        { id: 'u1', name: 'Kenneth Reyes', email: 'owner@example.test', role: 'owner', biz: 'Pulo Home PH', plan: 'Growth', ini: 'KR', demo: true, share: 60 },
        { id: 'u2', name: 'Maria Santos', email: 'staff@example.test', role: 'staff', biz: 'Pulo Home PH', ini: 'MS', demo: true },
        { id: 'u3', name: 'Liza Reyes', email: 'partner@example.test', role: 'partner', biz: 'Pulo Home PH', ini: 'LR', demo: true, share: 40 },
        { id: 'u4', name: 'JP Reyes', email: 'hq@example.test', role: 'hq', biz: 'Verity HQ', ini: 'JP', demo: true }
      ], waitlist: [], data: {}
    };
  },
  load() { try { const d = JSON.parse(localStorage.getItem(this.key)); if (d) return d; } catch (e) { } return this.mem || (this.mem = this.seed()); },
  save(db) { this.mem = db; try { localStorage.setItem(this.key, JSON.stringify(db)); } catch (e) { } },
  ini: n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'NX',
  find(email) { return this.load().users.find(u => u.email.toLowerCase() === String(email).trim().toLowerCase()); },
  addUser(u) { const db = this.load(); if (db.users.some(x => x.email.toLowerCase() === u.email.toLowerCase())) return null; u.id = 'u' + Date.now().toString(36); u.ini = u.ini || this.ini(u.name); u.created = new Date().toISOString(); db.users.push(u); this.save(db); return u; },
  sess(u, extra = {}) { return { uid: u.id, name: u.name, email: u.email, role: u.role, biz: u.biz, plan: u.plan || 'Growth', ini: u.ini, demo: !!u.demo, share: u.share || 0, ...extra }; },
  setSession(s) { this.cur = s; try { sessionStorage.setItem(this.skey, JSON.stringify(s)); if (s?.remember) localStorage.setItem(this.skey,JSON.stringify(s)); else localStorage.removeItem(this.skey); } catch (e) { } },
  session() {
    const m = location.hash.match(/s=([^&]+)/);
    if (m) { try { const s = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1]))))); this.setSession(s); history.replaceState(null, '', location.pathname); return s; } catch (e) { } }
    if (this.cur) return this.cur;
    try { return this.cur = JSON.parse(sessionStorage.getItem(this.skey) || localStorage.getItem(this.skey)); } catch (e) { return null; }
  },
  getShops(u) { return this.load().data['shops:'+u.id] || []; },
  home: r => ({ owner: 'admin.html', partner: 'admin.html', staff: 'staff.html', hq: 'platform.html' })[r] || 'login.html',
  open(page, s) { this.setSession(s); location.href = page + (location.protocol === 'file:' ? '#s=' + encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({...s,email:undefined}))))) : ''); },
  logout() { this.cur = null; try { sessionStorage.removeItem(this.skey); localStorage.removeItem(this.skey); } catch (e) { } location.href = 'login.html'; },
  guard(roles) { const s = this.session(); if (!s || !roles.includes(s.role)) { location.replace('login.html'); return null; } return s; },
  ns() { const s = this.cur || this.session() || {}; return (s.biz || '_') + ':'; },
  get(k, d) { const v = this.load().data[this.ns() + k]; return v === undefined ? d : v; },
  put(k, v) { const db = this.load(); db.data[this.ns() + k] = v; this.save(db); }
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const peso = n => '₱' + Math.round(n).toLocaleString('en-PH');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const ICONS = {
  home:'<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>',
  profit:'<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.6-.9-1.7-1.4-3-1.4-1.7 0-3 .8-3 2s1.2 1.7 3 2 3 .9 3 2.1-1.3 2-3 2c-1.3 0-2.4-.5-3-1.4M12 6v2M12 16v2"/>',
  ads:'<path d="M3 17l5-5 4 4 8-9"/><path d="M15 7h5v5"/>',
  orders:'<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
  box:'<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>',
  chat:'<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/>',
  team:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.6c2.8.2 5 2 5 4.9"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.8 1.2V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-2.9-1.2l-.1.1a2 2 0 11-2.8-2.8l.1-.1A1.7 1.7 0 003 15H3a2 2 0 110-4h.1a1.7 1.7 0 001.2-2.9l-.1-.1a2 2 0 112.8-2.8l.1.1A1.7 1.7 0 009 4.1V4a2 2 0 114 0v.1a1.7 1.7 0 002.9 1.2l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 001.2 2.9h.1a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  upload:'<path d="M12 15V3M7 8l5-5 5 5M4 21h16"/>',
  spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  bell:'<path d="M18 16V11a6 6 0 10-12 0v5l-2 2h16zM10 20a2 2 0 004 0"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  shield:'<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/>',
  pulse:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  card:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>',
  building:'<path d="M4 21V5l8-3v19M12 9h8v12M8 8v.01M8 12v.01M8 16v.01M16 13v.01M16 17v.01"/>',
  ticket:'<path d="M4 7h16v3a2 2 0 000 4v3H4v-3a2 2 0 000-4z"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  tag:'<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  wand:'<path d="M4 20L16 8M14 4v3M19 9h-3M18 5l-2 2M7 3l.6 1.6L9 5l-1.4.6L7 7l-.6-1.4L5 5l1.4-.4z"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  plug:'<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  truck:'<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
  eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
function paintIcons(root = document) { $$('[data-ic]', root).forEach(el => { el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)); el.removeAttribute('data-ic'); }); }

function toast(msg) {
  let w = $('.toast-wrap'); if (!w) { w = document.createElement('div'); w.className = 'toast-wrap'; w.setAttribute('role', 'status'); document.body.appendChild(w); }
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; w.appendChild(t);
  setTimeout(() => t.remove(), 2800);
}

function modal({ title, text = '', body = '', confirm = 'Confirm', danger = false, onConfirm }) {
  let ov = $('#ov'); if (!ov) { ov = document.createElement('div'); ov.id = 'ov'; ov.className = 'ov'; document.body.appendChild(ov); }
  ov.innerHTML = `<form class="modal" role="dialog" aria-modal="true" aria-labelledby="mt"><h3 id="mt">${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${body}<div class="acts"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'no' : 'pri'}">${esc(confirm)}</button></div></form>`;
  ov.classList.add('on');
  const f = $('form', ov); const first = $('input,select,textarea', f) || $('button.btn:not(.ghost)', f); setTimeout(() => first && first.focus(), 30);
  const close = () => ov.classList.remove('on');
  $('[data-close]', f).onclick = close;
  ov.onclick = e => { if (e.target === ov) close(); };
  f.onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); if (onConfirm && await onConfirm(d) === false) return; if (f.isConnected) close(); };
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const ov = $('#ov'); ov && ov.classList.remove('on'); } });

/* view switching: [data-go="name"] shows #v-name */
function go(name) {
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + name));
  $$('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === name && !b.classList.contains('btn')));
  const t = $(`[data-go="${name}"][data-title]`); if (t && $('#page-title')) $('#page-title').textContent = t.dataset.title;
  $('.nav') && $('.nav').classList.remove('open');
  window.scrollTo({ top: 0 });
  document.dispatchEvent(new CustomEvent('nx:view',{detail:name}));
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); }
  if (e.target.closest('[data-menu]')) $('.nav').classList.toggle('open');
});

/* AI activity rail */
const AI = {
  items: [], done: 0, waiting: 0, saved: 0, filter: 'all',
  ago(t) { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : Math.round(m / 60) + 'h ago'; },
  add(it, fresh) { it.id = it.id || Math.random().toString(36).slice(2); it.t = it.t || Date.now(); this.items.unshift(it); this.render(fresh ? it.id : null); },
  resolve(id, how) {
    const it = this.items.find(x => x.id === id); if (!it) return;
    const a = (it.acts || []).find(x => x.k === how); it.status = 'done'; it.result = a ? a.result : how; it.acts = null;
    this.render(); if (a && a.then) a.then(); toast(a ? a.toast || a.result : 'Done');
  },
  render(freshId) {
    const feed = $('#feed'); if (!feed) return;
    const list = this.items.filter(i => this.filter === 'all' || (this.filter === 'wait' ? i.status === 'wait' : i.status !== 'wait'));
    feed.innerHTML = list.length ? list.map(i => `<article class="ai ${i.status === 'wait' ? 'wait' : ''} ${i.id === freshId ? 'new' : ''}">
      <div class="ai-top"><span class="who">${esc(i.agent)}</span>${i.status === 'wait' ? '<span class="chip bot">Needs your OK</span>' : i.status === 'run' ? '<span class="typing"><i></i><i></i><i></i></span>' : ''}<time>${this.ago(i.t)}</time></div>
      <p>${i.text}</p>${i.why ? `<div class="why">${i.why}</div>` : ''}
      ${i.acts ? `<div class="acts">${i.acts.map(a => `<button class="btn sm ${a.cls || ''}" data-ai="${i.id}" data-k="${a.k}">${esc(a.label)}</button>`).join('')}</div>` : ''}
      ${i.result ? `<div class="res ${i.resultCls || 'good'}">${esc(i.result)}</div>` : ''}
    </article>`).join('') : '<p class="mu" style="padding:20px;text-align:center;font-size:.84rem">Nothing here yet.</p>';
    const w = this.items.filter(i => i.status === 'wait').length;
    $('#ai-wait') && ($('#ai-wait').textContent = w);
    $('#ai-done') && ($('#ai-done').textContent = this.done + this.items.filter(i => i.status === 'done').length);
    $$('[data-ai-badge]').forEach(b => { b.textContent = w; b.hidden = !w; });
  },
  stream(queue, every = 7000) {
    let i = 0; const orb = $('.orb');
    const tick = () => {
      if (i >= queue.length) return; const it = queue[i++];
      orb && orb.classList.add('busy');
      const run = { ...it, status: 'run', acts: null, text: it.working || it.text };
      this.add(run, true);
      setTimeout(() => { Object.assign(run, it, { status: it.status || 'done' }); this.render(); orb && orb.classList.remove('busy'); }, 1600);
    };
    setTimeout(function loop() { tick(); if (i < queue.length) setTimeout(loop, every); }, 3500);
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ai]'); if (b) AI.resolve(b.dataset.ai, b.dataset.k);
  const f = e.target.closest('[data-feed]'); if (f) { AI.filter = f.dataset.feed; $$('[data-feed]').forEach(x => x.classList.toggle('on', x === f)); AI.render(); }
});
setInterval(() => AI.render(), 60000);
document.addEventListener('click', e => { const w = e.target.closest('.switch'); if (!w) return; const on = w.classList.toggle('on'); w.setAttribute('aria-pressed', on); if (w.dataset.toast) toast(`${w.dataset.toast} ${on ? 'on' : 'off'}`); });
document.addEventListener('click', e => { const f = e.target.closest('.nav-foot'); if (f) modal({ title: 'Log out?', text: 'You will return to the login page.', confirm: 'Log out', onConfirm: () => { typeof NX !== 'undefined' ? NX.logout() : (location.href = 'login.html'); } }); });

// Only for fictional local profiles. Never persist the typed password.
async function demoDigest(value, email) {
  const encode = s => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey('raw',encode(value),'PBKDF2',false,['deriveBits']);
  const hash = await crypto.subtle.deriveBits({name:'PBKDF2',salt:encode(email.toLowerCase()),iterations:120000,hash:'SHA-256'},key,256);
  return Array.from(new Uint8Array(hash)).join('.');
}

