const PRICE = { Starter: 1499, Growth: 3999, Professional: 7999 };
const LIMIT = { Starter: 300, Growth: 1500, Professional: 5000 };
const CLIENTS = [
  { n: 'Pulo Home PH', owner: 'Kenneth R.', plan: 'Growth', orders: 1180, st: 'Active', last: '2 min ago' },
  { n: 'Kalye Kicks', owner: 'Rico A.', plan: 'Professional', orders: 3920, st: 'Active', last: 'Now' },
  { n: 'AutoGear PH', owner: 'Dan M.', plan: 'Starter', orders: 287, st: 'Active', last: '1 h ago' },
  { n: 'MetroPets Supply', owner: 'Joy C.', plan: 'Professional', orders: 2410, st: 'Active', last: '10 min ago' },
  { n: 'Bloom and Co.', owner: 'Faye D.', plan: 'Growth', orders: 640, st: 'Payment failed', last: 'Yesterday' },
  { n: 'Sari Snacks', owner: 'Leo B.', plan: 'Growth', orders: 1430, st: 'Active', last: '3 h ago' },
  { n: 'Habi Home', owner: 'Mika S.', plan: 'Starter', orders: 41, st: 'Inactive 12 days', last: 'Nov 30' },
  { n: 'Tindahan ni Nena', owner: 'Nena V.', plan: 'Starter', orders: 96, st: 'Trial, 9 days left', last: '5 h ago' }
];
const LOG = [['JP Reyes', 'Changed Sari Snacks from Starter to Growth', '2 days ago'], ['Ella T.', 'Viewed Bloom and Co. as client (reason: import help)', '3 days ago']];
const paying = c => !c.st.startsWith('Trial');
const risk = c => c.st !== 'Active' && !c.st.startsWith('Trial');
const stChip = s => s === 'Active' ? '<span class="chip v">Active</span>' : s.startsWith('Trial') ? `<span class="chip bot">${s}</span>` : `<span class="chip ${s.startsWith('Payment') || s === 'Suspended' ? 'b' : 'e'}">${s}</span>`;
function log(what) { LOG.unshift(['JP Reyes', what, 'just now']); drawAudit(); }

function drawOverview() {
  const pay = CLIENTS.filter(c => paying(c) && c.st !== 'Suspended');
  $('#mrr').textContent = peso(pay.reduce((s, c) => s + PRICE[c.plan], 0));
  $('#k-active').textContent = pay.length; $('#k-trial').textContent = CLIENTS.filter(c => c.st.startsWith('Trial')).length; $('#k-risk').textContent = CLIENTS.filter(risk).length;
  const max = Math.max(...Object.keys(PRICE).map(p => CLIENTS.filter(c => c.plan === p).length));
  $('#plans').innerHTML = Object.keys(PRICE).map(p => { const n = CLIENTS.filter(c => c.plan === p).length, r = CLIENTS.filter(c => c.plan === p && paying(c)).length * PRICE[p]; return `<div class="plan-row"><b style="font-weight:500">${p}</b><div class="bar"><i style="width:${n / max * 100}%;background:var(--brand)"></i></div><span>${n} clients</span><span class="r mu" style="text-align:right">${peso(r)}/mo</span></div>`; }).join('') + `<p class="mu" style="font-size:.78rem;margin-top:8px">Prices: Starter ₱1,499 · Growth ₱3,999 · Professional ₱7,999 · Enterprise custom</p>`;
  const sig = CLIENTS.filter(c => c.plan !== 'Professional' && c.orders / LIMIT[c.plan] >= .85);
  $('#signals').innerHTML = sig.length ? sig.map(c => `<div class="sig"><div><b>${c.n}</b><small>${c.plan} · ${c.orders.toLocaleString()} of ${LIMIT[c.plan].toLocaleString()} orders this month</small></div><div class="acts"><button class="btn sm" data-offer="${c.n}">Send upgrade offer</button></div></div>`).join('') : '<p class="mu">No clients near their limits.</p>';
  $('#attention').innerHTML = CLIENTS.filter(risk).map(c => `<div class="sig"><div><b>${c.n}</b><small>${c.st} · owner ${c.owner}</small></div><div class="acts">${c.st.startsWith('Payment') ? `<button class="btn sm" data-remind="${c.n}">Send payment reminder</button>` : c.st === 'Suspended' ? `<button class="btn sm ok" data-reactivate="${c.n}">Reactivate</button>` : `<button class="btn sm" data-checkin="${c.n}">Schedule check-in</button>`}</div></div>`).join('') || '<p class="mu">All clients look healthy.</p>';
}

let cf = 'all';
function drawClients() {
  const q = ($('#find').value || '').toLowerCase();
  const list = CLIENTS.filter(c => (cf === 'all' || c.plan === cf || (cf === 'risk' && risk(c))) && c.n.toLowerCase().includes(q));
  $('#clients').innerHTML = list.map(c => { const pct = Math.min(100, c.orders / LIMIT[c.plan] * 100); return `<tr><td><b style="font-weight:500">${c.n}</b><div class="mu" style="font-size:.76rem">${c.owner}</div></td><td>${c.plan}</td><td><div class="lim"><div class="bar"><i style="width:${pct}%;background:${pct >= 85 ? 'var(--cod)' : 'var(--brand)'}"></i></div><small>${c.orders.toLocaleString()} / ${LIMIT[c.plan].toLocaleString()}</small></div></td><td class="r">${paying(c) ? peso(PRICE[c.plan]) : '<span class="mu">₱0</span>'}</td><td>${stChip(c.st)}</td><td class="mu">${c.last}</td><td class="r"><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sm" data-view="${c.n}" data-ic="eye">View as client</button><button class="btn sm ghost" data-plan="${c.n}">Change plan</button>${c.st === 'Suspended' ? `<button class="btn sm ok" data-reactivate="${c.n}">Reactivate</button>` : `<button class="btn sm ghost" data-suspend="${c.n}">Suspend</button>`}</div></td></tr>`; }).join('') || '<tr><td colspan="7" class="mu" style="text-align:center;padding:30px">No clients match. Clear the search or pick another filter.</td></tr>';
  paintIcons($('#clients'));
}
$('#find').addEventListener('input', () => { go('clients'); drawClients(); });
$$('#cfilter .tab').forEach(b => b.onclick = () => { cf = b.dataset.f; $$('#cfilter .tab').forEach(x => x.classList.toggle('on', x === b)); drawClients(); });
function redraw() { drawOverview(); drawClients(); }
document.addEventListener('click', e => {
  const t = e.target.closest('button[data-view],[data-plan],[data-suspend],[data-reactivate],[data-offer],[data-remind],[data-checkin]'); if (!t) return;
  const name = Object.values(t.dataset)[0], c = CLIENTS.find(x => x.n === name);
  if (t.dataset.view) modal({ title: `View ${c.n} as client`, text: 'You will see their account exactly as they do, read-only. The client is notified and the visit is logged.', confirm: 'Open their account', body: `<label for="vr">Reason</label><input class="inp" id="vr" name="r" required placeholder="e.g. help with CSV import">`, onConfirm: d => { log(`Viewed ${c.n} as client (reason: ${d.r})`); toast(`Opened ${c.n} in read-only mode`); } });
  if (t.dataset.plan) modal({ title: `Change plan for ${c.n}`, text: `Currently on ${c.plan}. The new price starts on their next billing date.`, confirm: 'Change plan', body: `<label for="pl">New plan</label><select class="inp" id="pl" name="p">${Object.keys(PRICE).map(p => `<option ${p === c.plan ? 'selected' : ''} value="${p}">${p} · ${peso(PRICE[p])}/month</option>`).join('')}</select>`, onConfirm: d => { if (d.p === c.plan) return; log(`Changed ${c.n} from ${c.plan} to ${d.p}`); c.plan = d.p; redraw(); toast(`${c.n} moved to ${d.p}`); } });
  if (t.dataset.suspend) modal({ title: `Suspend ${c.n}?`, text: 'Their team loses access right away. Their data is kept and nothing is deleted.', confirm: 'Suspend account', danger: true, onConfirm: () => { c.st = 'Suspended'; log(`Suspended ${c.n}`); redraw(); toast(`${c.n} suspended`); } });
  if (t.dataset.reactivate) { c.st = 'Active'; log(`Reactivated ${c.n}`); redraw(); toast(`${c.n} reactivated`); }
  if (t.dataset.offer) { const next = c.plan === 'Starter' ? 'Growth' : 'Professional'; log(`Sent ${next} upgrade offer to ${c.n}`); t.disabled = true; t.textContent = 'Offer sent'; toast(`${next} offer sent to ${c.owner}`); }
  if (t.dataset.remind) { log(`Sent payment reminder to ${c.n}`); t.disabled = true; t.textContent = 'Reminder sent'; toast(`Payment reminder sent to ${c.owner}`); }
  if (t.dataset.checkin) { log(`Scheduled check-in with ${c.n}`); t.disabled = true; t.textContent = 'Check-in scheduled'; toast(`Check-in call with ${c.owner} added to the calendar`); }
});
function addClient() {
  modal({ title: 'Add a client', text: 'Creates the business account and emails the owner an invite. New clients start with a 14-day trial.', confirm: 'Create account', body: `<label for="cn">Business name</label><input class="inp" id="cn" name="n" required><label for="co">Owner email</label><input class="inp" id="co" name="o" type="email" required><label for="cp">Plan after trial</label><select class="inp" id="cp" name="p"><option>Starter</option><option>Growth</option><option>Professional</option></select>`,
    onConfirm: d => { CLIENTS.push({ n: d.n, owner: d.o, plan: d.p, orders: 0, st: 'Trial, 14 days left', last: 'Invited' }); log(`Created ${d.n}`); redraw(); toast(`${d.n} created. Invite sent.`); } });
}

/* support */
const TICKETS = [
  { id: 1, due: 45, c: 'Bloom and Co.', plan: 'Growth', sla: '45 min left', urgent: true, subj: 'Card was charged twice?', msgs: [['c', 'Hi, our card shows two charges this month. Can you check?']] },
  { id: 2, due: 1800, c: 'AutoGear PH', plan: 'Starter', sla: 'due tomorrow, 5 PM', subj: 'How do I import J&T remittance?', msgs: [['c', 'Where do I upload the J&T remittance file? The CSV has different columns.'], ['us', 'Hi Dan! Go to Data import and choose Remittance. I will send you our J&T template.']] },
  { id: 3, due: 22, c: 'Kalye Kicks', plan: 'Professional', sla: '22 min left', urgent: true, subj: 'Profit looks wrong for Dec 10', msgs: [['c', 'Dec 10 profit dropped to ₱2k but sales were normal. Can someone look today?']] },
  { id: 4, due: 4300, c: 'Tindahan ni Nena', plan: 'Starter', sla: 'due Mon, 9 AM', subj: 'Can my staff use their phones?', msgs: [['c', 'Pwede ba gamitin ng staff ko sa phone nila?']] }
];
let tk = 3;
function drawTickets() {
  const order = [...TICKETS].sort((a, b) => a.due - b.due);
  $('#tickets').innerHTML = order.map(t => `<button class="tk ${t.id === tk ? 'on' : ''}" data-tk="${t.id}"><b>${t.c}</b><span class="sla ${t.urgent ? 'bad' : 'mu'}">${t.sla}</span><small>${t.subj}</small><small style="text-align:right">${t.plan}</small></button>`).join('') || '<p class="mu">No open chats. Nice.</p>';
  const n = TICKETS.length; $('#n-support').textContent = n; $('#n-support').hidden = !n;
  const t = TICKETS.find(x => x.id === tk);
  if (!t) { $('#tk-title').textContent = 'No chat selected'; $('#tk-meta').textContent = ''; $('#tk-chat').innerHTML = ''; return; }
  $('#tk-title').textContent = t.subj; $('#tk-meta').textContent = `${t.c} · ${t.plan}`;
  $('#tk-chat').innerHTML = t.msgs.map(m => `<div class="bub ${m[0]}"><small>${m[0] === 'us' ? 'Verity support' : t.c}</small>${esc(m[1])}</div>`).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tk]'); if (b) { tk = +b.dataset.tk; drawTickets(); } });
$('#tk-form').onsubmit = e => { e.preventDefault(); const t = TICKETS.find(x => x.id === tk); const v = e.target.t.value.trim(); if (!t || !v) return; t.msgs.push(['us', v]); t.sla = 'waiting for client'; t.urgent = false; t.due = 99999; e.target.reset(); drawTickets(); toast(`Reply sent to ${t.c}`); };
$('#tk-solve').onclick = () => { const i = TICKETS.findIndex(x => x.id === tk); if (i < 0) return; const t = TICKETS.splice(i, 1)[0]; log(`Solved support chat with ${t.c}`); tk = TICKETS[0] ? TICKETS[0].id : 0; drawTickets(); toast(`Marked solved: ${t.subj}`); };

/* system */
$('#uptime').innerHTML = Array.from({ length: 30 }, (_, i) => `<i class="${i === 21 ? 'w' : ''}" title="Day ${i + 1}"></i>`).join('');
$('#svcs').innerHTML = [['Web app', 'Operational', 'var(--good)'], ['Database', 'Operational', 'var(--good)'], ['CSV imports', '3 in queue', 'var(--good)'], ['AI engine', 'Operational', 'var(--good)'], ['TikTok Shop connection', 'Waiting for API approval', 'var(--cod)'], ['Shopee connection', 'Not started', 'var(--dim)']].map(s => `<div class="svc"><span class="dot" style="background:${s[2]}"></span>${s[0]}<span class="mu">${s[1]}</span></div>`).join('');
function drawAudit() { $('#audit').innerHTML = LOG.slice(0, 7).map(l => `<div class="svc"><div><b style="font-weight:500">${esc(l[0])}</b> <span class="mu">${esc(l[1])}</span></div><span class="dim" style="white-space:nowrap">${l[2]}</span></div>`).join(''); }

/* integrations and scale */
const CONNS = [
  ['TikTok Shop', 5, '3 min ago', 0, 'Healthy'], ['Shopee', 6, '8 min ago', 2, 'Healthy'], ['Lazada', 2, '15 min ago', 0, 'Healthy'],
  ['Meta Ads', 7, '1 h ago', 0, 'Healthy'], ['J&T Express', 6, '30 min ago', 11, 'Degraded'], ['Flash Express', 4, '30 min ago', 0, 'Healthy'],
  ['Shopify', 0, '—', 0, 'In development'], ['Lazada Ads', 0, '—', 0, 'Planned']
];
function drawConns() {
  $('#conns').innerHTML = CONNS.map((c, i) => `<tr><td><b style="font-weight:500">${c[0]}</b></td><td>${c[1]}</td><td class="mu">${c[2]}</td><td class="r ${c[3] > 5 ? 'bad' : ''}">${c[3]}</td><td><span class="chip ${c[4] === 'Healthy' ? 'v' : c[4] === 'Degraded' ? 'b' : ''}">${c[4]}</span></td><td class="r">${c[4] === 'Degraded' ? `<button class="btn sm" data-retry="${i}">Retry failed syncs</button>` : ''}</td></tr>`).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-retry]'); if (!b) return; const c = CONNS[b.dataset.retry]; b.disabled = true; b.textContent = 'Retrying…'; setTimeout(() => { c[3] = 0; c[4] = 'Healthy'; c[2] = 'just now'; drawConns(); log(`Retried failed ${c[0]} syncs`); toast(`${c[0]}: 11 syncs retried, all succeeded`); }, 1500); });
const ENT = [['Glow Republic', '6 brands, about 12,000 orders a month', 'Needs API access and separate profit per brand'], ['PinoyGadget Hub', '3 warehouses, 8,000 orders a month', 'Needs stock per warehouse']];
$('#ent').innerHTML = ENT.map((x, i) => `<div class="sig"><div><b>${x[0]}</b><small>${x[1]} · ${x[2]}</small></div><div class="acts"><button class="btn sm pri" data-demo="${i}">Schedule demo</button></div></div>`).join('');
document.addEventListener('click', e => { const b = e.target.closest('[data-demo]'); if (!b) return; const x = ENT[b.dataset.demo]; modal({ title: `Demo with ${x[0]}`, confirm: 'Send invite', body: '<label for="dd">Date and time</label><input class="inp" id="dd" name="d" type="datetime-local" required>', onConfirm: () => { b.disabled = true; b.textContent = 'Demo scheduled'; log(`Scheduled enterprise demo with ${x[0]}`); toast(`Invite sent to ${x[0]}`); } }); });
drawConns();

paintIcons(); redraw(); drawTickets(); drawAudit();
/* ===== platform v2: owners and business types ===== */
Object.assign(ICONS, { cart: '<path d="M3 4h2l2.4 11h10.8L21 7H6.2"/><circle cx="9" cy="19" r="1.6"/><circle cx="17" cy="19" r="1.6"/>', plus: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>' });
const BT = { ecom: ['E-commerce', '#9a8bff', 'cart', 1], logi: ['Logistics', '#5ee6ff', 'truck', 0], clinic: ['Clinic', '#ff7eb6', 'plus', 0], realty: ['Real estate', '#ffb547', 'building', 0] };
const WAIT = { logi: 38, clinic: 21, realty: 17 };
const OWNERS = [
  { name: 'Kenneth Reyes', email: 'owner@example.test', ini: 'KR', biz: [['Pulo Home PH', 'ecom'], ['Pulo Clinic', 'clinic']], seats: 3, since: 'Mar 2026', login: '2 min ago' },
  { name: 'Rico Alonzo', email: 'member6@example.test', ini: 'RA', biz: [['Kalye Kicks', 'ecom']], seats: 9, since: 'Jan 2026', login: 'Now' },
  { name: 'Dan Mendoza', email: 'member7@example.test', ini: 'DM', biz: [['AutoGear PH', 'ecom'], ['Mendoza Trucking', 'logi']], seats: 2, since: 'Aug 2026', login: '1 h ago' },
  { name: 'Joy Cruz', email: 'member8@example.test', ini: 'JC', biz: [['MetroPets Supply', 'ecom']], seats: 7, since: 'Feb 2026', login: '10 min ago' },
  { name: 'Faye Dizon', email: 'member9@example.test', ini: 'FD', biz: [['Bloom and Co.', 'ecom']], seats: 4, since: 'May 2026', login: 'Yesterday' },
  { name: 'Leo Bautista', email: 'member10@example.test', ini: 'LB', biz: [['Sari Snacks', 'ecom']], seats: 5, since: 'Apr 2026', login: '3 h ago' },
  { name: 'Mika Sison', email: 'member11@example.test', ini: 'MS', biz: [['Habi Home', 'ecom']], seats: 1, since: 'Oct 2026', login: 'Nov 30' },
  { name: 'Nena Villar', email: 'member12@example.test', ini: 'NV', biz: [['Tindahan ni Nena', 'ecom']], seats: 1, since: 'Dec 2026', login: '5 h ago' },
  { name: 'Dr. Ana Lim', email: 'member13@example.test', ini: 'AL', biz: [['Lim Dental Care', 'clinic']], seats: 0, since: 'Nov 2026', login: 'Never' },
  { name: 'Paolo Garcia', email: 'member14@example.test', ini: 'PG', biz: [['Garcia Realty', 'realty']], seats: 0, since: 'Dec 2026', login: 'Never' },
  { name: 'Marco Tan', email: 'member15@example.test', ini: 'MT', biz: [['Swift Cargo PH', 'logi']], seats: 0, since: 'Nov 2026', login: 'Never' }
];
const cl = n => CLIENTS.find(c => c.n === n);
const oPays = o => o.biz.reduce((s, [n, t]) => { const c = cl(n); return s + (t === 'ecom' && c && paying(c) && c.st !== 'Suspended' ? PRICE[c.plan] : 0); }, 0);
function oHealth(o) {
  const cs = o.biz.filter(b => b[1] === 'ecom').map(b => cl(b[0])).filter(Boolean);
  if (!cs.length) return ['Waitlist', ''];
  if (cs.some(risk)) return ['Needs attention', 'b'];
  if (cs.some(c => c.st.startsWith('Trial'))) return ['On trial', 'bot'];
  return ['Healthy', 'v'];
}
const bChip = ([n, t]) => { const b = BT[t], c = cl(n); return `<span class="chip" style="border-color:color-mix(in srgb,${b[1]} 45%,transparent);color:${b[1]}">${ic(b[2])}${esc(n)}${b[3] ? (c ? ' · ' + c.plan : '') : ' · waitlist'}</span>`; };
let of = 'all';
function drawOwners() {
  const q = ($('#ofind').value || '').toLowerCase();
  const list = OWNERS.filter(o => (of === 'all' || (of === 'ecom' && o.biz.some(b => b[1] === 'ecom')) || (of === 'wait' && o.biz.some(b => !BT[b[1]][3])) || (of === 'multi' && o.biz.length > 1) || (of === 'risk' && oHealth(o)[0] === 'Needs attention')) && (o.name + o.email + o.biz.map(b => b[0]).join(' ')).toLowerCase().includes(q));
  $('#owners').innerHTML = list.map(o => { const h = oHealth(o), i = OWNERS.indexOf(o); return `<tr data-owner="${i}" style="cursor:pointer"><td><div class="row"><span class="avatar" style="background:linear-gradient(140deg,#a597ff,#6fd9ff)">${o.ini}</span><div><b style="font-weight:500">${esc(o.name)}</b><div class="mu" style="font-size:.74rem">${esc(o.email)}</div></div></div></td>
    <td><div class="row" style="flex-wrap:wrap;gap:5px">${o.biz.map(bChip).join('')}</div></td><td class="r">${oPays(o) ? peso(oPays(o)) : '<span class="mu">—</span>'}</td><td><span class="chip ${h[1]}">${h[0]}</span></td><td class="r">${o.seats}</td><td class="mu">${o.login}</td><td class="r"><button class="btn sm" data-owner="${i}">Open</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="mu">No owners match.</td></tr>';
  const ecomBiz = OWNERS.flatMap(o => o.biz).filter(b => b[1] === 'ecom');
  $('#own-kpis').innerHTML = `<div class="panel kpi"><span>Owner accounts</span><b>${OWNERS.length}</b><small class="mu">${OWNERS.flatMap(o => o.biz).length} businesses in total</small></div>
    <div class="panel kpi"><span>Paying owners</span><b class="good">${OWNERS.filter(o => oPays(o)).length}</b><small class="mu">${peso(OWNERS.reduce((s, o) => s + oPays(o), 0))} a month</small></div>
    <div class="panel kpi"><span>Own 2 or more businesses</span><b>${OWNERS.filter(o => o.biz.length > 1).length}</b><small class="mu">best candidates for new modules</small></div>
    <div class="panel kpi"><span>Need attention</span><b class="codc">${OWNERS.filter(o => oHealth(o)[0] === 'Needs attention').length}</b><small class="mu">payment failed or inactive</small></div>`;
  $('#btypes').innerHTML = Object.entries(BT).map(([k, b]) => `<div class="tile" style="--bc:${b[1]}"><div class="row"><span class="logo-sq" style="background:color-mix(in srgb,${b[1]} 18%,transparent);color:${b[1]}">${ic(b[2])}</span><b>${b[0]}</b><span class="spacer"></span><span class="chip ${b[3] ? 'v' : ''}">${b[3] ? 'Live' : 'Coming soon'}</span></div>
    <p>${b[3] ? `${ecomBiz.length} businesses · ${ecomBiz.filter(x => { const c = cl(x[0]); return c && paying(c); }).length} paying` : `${WAIT[k]} owners on the waitlist · ${OWNERS.filter(o => o.biz.some(x => x[1] === k)).length} are already Verity owners`}</p>
    ${b[3] ? '<button class="btn sm" data-go="clients">See e-commerce clients</button>' : `<button class="btn sm" data-notify="${k}">Email the waitlist</button>`}</div>`).join('');
  paintIcons($('#v-owners'));
}
$('#ofind').addEventListener('input', drawOwners);
document.addEventListener('click', e => {
  const f = e.target.closest('[data-of]'); if (f) { of = f.dataset.of; $$('[data-of]').forEach(x => x.classList.toggle('on', x === f)); drawOwners(); }
  const n = e.target.closest('[data-notify]'); if (n) { const b = BT[n.dataset.notify]; modal({ title: `Email the ${b[0]} waitlist`, text: `${WAIT[n.dataset.notify]} owners will get this email.`, confirm: 'Send email', body: '<label for="wm">Message</label><textarea class="inp" id="wm" name="m" rows="4">We are getting close! Reply to this email if you want to join the first pilot group.</textarea>', onConfirm: () => { log(`Emailed the ${b[0]} waitlist`); toast('Email sent to the waitlist'); } }); }
  const o = e.target.closest('[data-owner]'); if (o && !e.target.closest('button:not([data-owner])')) {
    const w = OWNERS[+o.dataset.owner], h = oHealth(w);
    modal({ title: w.name, text: `${w.email} · owner since ${w.since} · last login ${w.login}`, confirm: 'View as owner', body: `
      <div class="stack" style="gap:8px;margin-bottom:6px">${w.biz.map(([bn, t]) => { const c = cl(bn), b = BT[t]; return `<div class="row" style="padding:10px;border:1px solid var(--line);border-radius:12px"><span class="logo-sq" style="background:color-mix(in srgb,${b[1]} 18%,transparent);color:${b[1]}">${ic(b[2])}</span><div style="flex:1"><b style="font-weight:500">${esc(bn)}</b><div class="mu" style="font-size:.76rem">${b[0]}${c ? ` · ${c.plan} · ${c.orders.toLocaleString()} orders this month` : ' · on the waitlist'}</div></div>${c ? stChip(c.st) : '<span class="chip">Waitlist</span>'}</div>`; }).join('')}</div>
      <div class="row" style="justify-content:space-between;font-size:.84rem;margin:10px 0"><span class="mu">Pays per month</span><b>${oPays(w) ? peso(oPays(w)) : '—'}</b></div>
      <div class="row" style="justify-content:space-between;font-size:.84rem"><span class="mu">Health</span><span class="chip ${h[1]}">${h[0]}</span></div>
      <label for="or">Reason for viewing (logged, and the owner is notified)</label><input class="inp" id="or" name="r" required placeholder="e.g. Help with CSV import">`,
      onConfirm: d => { log(`Viewed ${w.name} as owner (reason: ${d.r})`); toast(`Opened ${w.name}'s account, read-only`); } });
  }
});
$('#v-overview .mrr').insertAdjacentHTML('afterend', `<div class="panel" style="margin-bottom:16px"><div class="panel-h"><h2>Owners and business types</h2><span class="mu">who we serve</span><div class="spacer"></div><button class="btn sm" data-go="owners">Open owners</button></div><div class="grid g4" id="bt-mini"></div></div>`);
$('#bt-mini').innerHTML = Object.entries(BT).map(([k, b]) => `<div class="row"><span class="logo-sq" style="background:color-mix(in srgb,${b[1]} 18%,transparent);color:${b[1]}">${ic(b[2])}</span><div><b style="font-weight:600">${b[3] ? OWNERS.flatMap(o => o.biz).filter(x => x[1] === k).length + ' businesses' : WAIT[k] + ' on waitlist'}</b><div class="mu" style="font-size:.76rem">${b[0]} · ${b[3] ? 'live' : 'coming soon'}</div></div></div>`).join('');
const _redraw = redraw; redraw = function () { _redraw(); drawOwners(); };
drawOwners();

/* ===== platform v4: Verity team login, new signups appear in Owners ===== */
const ME = NX.guard(['hq']) || { name: 'JP Reyes', ini: 'JP', role: 'hq', demo: true };
applyMe(ME, 'Verity team · platform admin');
askBar([
  { go: 'overview', name: 'Overview', ic: 'pulse', what: 'Revenue, clients and system health', k: 'overview mrr revenue', top: 1 },
  { go: 'owners', name: 'Owners', ic: 'team', what: 'Every owner and their businesses', k: 'owner signup waitlist user account', top: 1 },
  { go: 'clients', name: 'Clients', ic: 'building', what: 'Businesses, plans and payments', k: 'client plan billing trial', top: 1 },
  { go: 'support', name: 'Support', ic: 'ticket', what: 'Tickets from owners', k: 'support ticket help' },
  { go: 'scale', name: 'Integrations and scale', ic: 'plug', what: 'API limits and syncing', k: 'integration api sync scale' },
  { go: 'system', name: 'System and AI', ic: 'shield', what: 'Uptime and AI costs', k: 'system ai uptime cost' }
], 'Find a page: “owners”, “trial”, “tickets”…');
(function addSignups() {
  const db = NX.load(), seen = new Set(OWNERS.map(o => o.email.toLowerCase()));
  const fresh = db.users.filter(u => u.role === 'owner' && !u.demo && !seen.has(u.email.toLowerCase()));
  fresh.forEach(u => OWNERS.unshift({ name: u.name, email: u.email, ini: u.ini, biz: [[u.biz, 'ecom']], seats: 1, since: 'Dec 2026', login: 'Just now', fresh: 1 }));
  (db.waitlist || []).forEach(w => { if (!seen.has((w.email || '').toLowerCase())) OWNERS.unshift({ name: w.name || 'New owner', email: w.email || '—', ini: NX.ini(w.name || 'N O'), biz: [[w.biz, w.type]], seats: 0, since: 'Dec 2026', login: 'Never', fresh: 1 }); });
  const _h = oHealth; oHealth = o => o.fresh && o.biz[0][1] === 'ecom' ? ['New signup · trial', 'bot'] : _h(o);
  if (fresh.length || (db.waitlist || []).length) { drawOwners(); AI.add({ agent: 'Store Sync', status: 'done', text: `${fresh.length} new owner signup${fresh.length === 1 ? '' : 's'} and ${(db.waitlist || []).length} waitlist request${(db.waitlist || []).length === 1 ? '' : 's'} from this browser are now in Owners.`, acts: [{ k: 'o', label: 'Open Owners', result: 'Opened Owners', then: () => go('owners') }] }, true); }
})();
helpBanner('owners', 'Owners: everyone who uses Verity', 'Accounts made on the login page of this mockup show up here at the top, marked “New signup”.', ['Search an owner', 'Open to see their businesses']);
