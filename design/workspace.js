/* ===== v4 shared: signed-in user, plain-language help, Ask bar, tour, read-only mode ===== */
Object.assign(ICONS, {
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.2-1.5 2.5M12 17v.01"/>',
  recover: '<path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7L4 9"/><path d="M4 4v5h5"/><path d="M12 8v8M14.5 9.5c-.5-.6-1.4-1-2.5-1-1.4 0-2.5.7-2.5 1.7s1 1.4 2.5 1.7 2.5.8 2.5 1.8-1.1 1.7-2.5 1.7c-1.1 0-2-.4-2.5-1"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  users2: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c0-3 2.7-5 6-5s6 2 6 5M14 15.2c.6-.1 1.3-.2 2-.2 3.3 0 6 2 6 5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
});
if (typeof AGENTS !== 'undefined') Object.assign(AGENTS, {
  'Recovery Agent': { c: '#7cf29a', ic: 'recover', role: 'Finds money owed to you' },
  'Move-in Assistant': { c: '#5ee6ff', ic: 'swap', role: 'Moves you from your old system' },
  'Price Helper': { c: '#ffd166', ic: 'tag', role: 'Suggests selling prices' },
  'Tax Helper': { c: '#a0e7ff', ic: 'receipt', role: 'Gets your tax records ready' },
  'Staff Checker': { c: '#ff9f6b', ic: 'eye', role: 'Checks packing, counts and changes' }
});

/* ---------- who is signed in ---------- */
const ROLE_LABEL = { owner: 'Owner', partner: 'Partner', staff: 'Staff', hq: 'Verity team' };
function applyMe(me, sub) {
  const f = $('.nav-foot'); if (!f || !me) return;
  f.innerHTML = `<span class="avatar">${esc(me.ini || 'NX')}</span><div style="min-width:0"><b>${esc(me.name)}</b><small>${esc(sub)}</small></div><span class="mini" style="margin-left:auto;flex:none" aria-hidden="true">${ic('arrow')}</span>`;
  f.title = 'Log out'; f.style.cursor = 'pointer';
}

/* ---------- plain-language help at the top of each page ---------- */
const HELP_OFF = NX.get('help-off', {});
function helpBanner(id, title, text, steps) {
  const v = $('#v-' + id); if (!v || $('.help', v)) return;
  const d = document.createElement('div'); d.className = 'help'; d.dataset.help = id; if (HELP_OFF[id]) d.hidden = true;
  d.innerHTML = `<span class="hi">${ic('help')}</span><div style="min-width:0"><b class="t">${title}</b><p>${text}</p>${steps ? `<ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>` : ''}</div><button class="btn sm ghost x" data-helpx="${id}">Got it</button>`;
  v.prepend(d);
}
document.addEventListener('click', e => {
  const x = e.target.closest('[data-helpx]'); if (!x) return;
  HELP_OFF[x.dataset.helpx] = 1; NX.put('help-off', HELP_OFF); x.closest('.help').hidden = true; toast('Hidden. Press Help at the top to show tips again.');
});
function showAllHelp() { Object.keys(HELP_OFF).forEach(k => delete HELP_OFF[k]); NX.put('help-off', HELP_OFF); $$('.help').forEach(h => h.hidden = false); }

/* ---------- Ask Verity: type what you need, go there ---------- */
function askBar(pages, placeholder) {
  const old = $('.top .search'); if (!old) return;
  const w = document.createElement('div'); w.className = 'ask';
  w.innerHTML = `<label class="search">${ic('spark')}<input id="ask" placeholder="${esc(placeholder)}" aria-label="Ask Verity" autocomplete="off"></label><div class="ask-drop" id="ask-drop"></div>`;
  if (old.querySelector('#find')) old.before(w); else old.replaceWith(w);
  const inp = $('#ask', w), drop = $('#ask-drop', w); let sel = 0, hits = [];
  const score = (p, q) => { if (!q) return p.top ? 1 : 0; const t = (p.name + ' ' + p.what + ' ' + p.k).toLowerCase(); return q.split(/\s+/).filter(Boolean).reduce((s, word) => s + (t.includes(word) ? (p.name.toLowerCase().includes(word) ? 3 : 1) : 0), 0); };
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    hits = pages.map(p => [score(p, q), p]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 6).map(x => x[1]);
    sel = 0;
    drop.innerHTML = (q ? '' : '<div class="hint">Try: “unpaid COD”, “magkano ibebenta”, “tax”, “who packed”</div>') + (hits.length ? hits.map((p, i) => `<button data-askgo="${p.go}" class="${i === 0 ? 'on' : ''}">${ic(p.ic || 'arrow')}<span><b style="font-weight:500">${p.name}</b><small>${p.what}</small></span></button>`).join('') : '<div class="hint">No page matches. Try a simpler word like “profit” or “stock”.</div>');
  };
  inp.addEventListener('focus', () => { w.classList.add('on'); draw(); });
  inp.addEventListener('input', draw);
  inp.addEventListener('keydown', e => {
    const bs = $$('button', drop);
    if (!bs.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % Math.max(bs.length, 1); bs.forEach((b, i) => b.classList.toggle('on', i === sel)); }
    if (e.key === 'Enter' && hits[sel]) { go(hits[sel].go); inp.value = ''; inp.blur(); w.classList.remove('on'); }
    if (e.key === 'Escape') { inp.blur(); w.classList.remove('on'); }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.ask')) w.classList.remove('on'); const b = e.target.closest('[data-askgo]'); if (b) { go(b.dataset.askgo); inp.value = ''; w.classList.remove('on'); } });
  document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); inp.focus(); } });
}

/* ---------- guided tour with a spotlight ---------- */
function tour(steps, onEnd) {
  let i = 0; const spot = document.createElement('div'), card = document.createElement('div');
  spot.className = 'tour-spot'; card.className = 'tour-card'; card.setAttribute('role', 'dialog'); document.body.append(spot, card);
  const end = () => { spot.remove(); card.remove(); onEnd && onEnd(); };
  const show = () => {
    const s = steps[i]; if (s.before) s.before();
    const el = $(s.el); if (!el) { i++; return i < steps.length ? show() : end(); }
    el.scrollIntoView({ block: 'nearest' });
    setTimeout(() => {
      const r = el.getBoundingClientRect(), pad = 6;
      Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      card.innerHTML = `<span class="mini">Step ${i + 1} of ${steps.length}</span><b>${s.title}</b><p>${s.text}</p><div class="row"><button class="btn sm ghost" data-tour="skip">Skip tour</button><div class="spacer"></div><button class="btn sm pri" data-tour="next">${i === steps.length - 1 ? 'Start using Verity' : 'Next'}</button></div>`;
      const cw = 320, left = r.right + 16 + cw < innerWidth ? r.right + 16 : r.left - cw - 16 > 0 ? r.left - cw - 16 : Math.max(12, Math.min(innerWidth - cw - 12, r.left));
      const top = left === Math.max(12, Math.min(innerWidth - cw - 12, r.left)) && !(r.right + 16 + cw < innerWidth) && !(r.left - cw - 16 > 0) ? Math.min(innerHeight - 200, r.bottom + 14) : Math.max(12, Math.min(innerHeight - 200, r.top));
      Object.assign(card.style, { left: left + 'px', top: top + 'px' });
      $('[data-tour=next]', card).focus();
    }, 120);
  };
  card.addEventListener('click', e => { const b = e.target.closest('[data-tour]'); if (!b) return; if (b.dataset.tour === 'skip') return end(); i++; if (i >= steps.length) { end(); confetti(); toast('You are ready. Tips stay at the top of each page.'); } else show(); });
  show();
}

/* ---------- read-only mode for partners and viewers ---------- */
function readOnly(who) {
  document.body.classList.add('ro');
  const allow = '[data-go],.tab,[data-feed],.ag-btn,[data-close],.nav-foot,[data-menu],[data-helpx],[data-askgo],[data-tour],[data-ro-ok],.x,[data-period],[data-brief],[data-pf],[data-rf],[data-trend],[data-clip],[data-of],[data-cf],[data-af],[data-ev],[data-proof],summary,.mode-sw button,[data-owner]';
  document.addEventListener('click', e => {
    const b = e.target.closest('button,.switch,[role=button],a.btn'); if (!b || b.closest(allow) || b.matches(allow)) return;
    if (b.matches('[data-approve]')) return;
    if (b.closest('#ov') && ($('#mt') || {}).textContent === 'Log out?') return;
    e.preventDefault(); e.stopImmediatePropagation(); toast(`Read-only: ${who} can see everything but cannot change anything.`);
  }, true);
  document.addEventListener('change', e => { if (e.target.matches('select[data-role]')) { e.stopImmediatePropagation(); toast('Read-only'); } }, true);
}
