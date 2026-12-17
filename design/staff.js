const CH = { m: ['Messenger', 'ch-m'], t: ['TikTok', 'ch-t'], i: ['Instagram', 'ch-i'], s: ['Shopee', 'mu'] };
const STAGES = [
  { k: 'confirm', name: 'To confirm', dot: 'var(--cod)', act: 'Confirm order', next: 'pack' },
  { k: 'pack', name: 'To pack', dot: 'var(--brand)', act: 'Mark packed', next: 'ship' },
  { k: 'ship', name: 'Ready to ship', dot: 'var(--brand2)', act: 'Hand to courier', next: 'done' },
  { k: 'rts', name: 'Returned to sender', dot: 'var(--bad)', act: 'Check return', next: 'done' }
];
const ORDERS = [
  { id: 'NX-10492', who: 'Jessa M.', ch: 'm', items: 'Vitamin C Serum × 2', total: 1380, pay: 'COD', area: 'Bacoor, Cavite', stage: 'confirm', risk: true, ai: 'High return risk area. AI sent a confirmation message 20 min ago; no reply yet.' },
  { id: 'NX-10491', who: 'Ramon D.', ch: 't', items: 'Hydra Cream 50g', total: 790, pay: 'COD', area: 'Quezon City', stage: 'confirm', ai: 'Customer replied YES to the AI confirmation.' },
  { id: 'NX-10490', who: 'Bea T.', ch: 's', items: 'Glow Toner × 3', total: 1440, pay: 'Prepaid', area: 'Cebu City', stage: 'pack' },
  { id: 'NX-10489', who: 'Carlo V.', ch: 'i', items: 'Lip Tint Duo, Vitamin C Serum', total: 1040, pay: 'COD', area: 'Pasig', stage: 'pack', ai: 'Confirmed by chat. Asked to deliver after 3 PM.' },
  { id: 'NX-10487', who: 'Liza P.', ch: 'm', items: 'Hydra Cream 50g × 2', total: 1580, pay: 'Prepaid', area: 'Davao City', stage: 'ship' },
  { id: 'NX-10486', who: 'Mark S.', ch: 't', items: 'Vitamin C Serum', total: 690, pay: 'COD', area: 'Imus, Cavite', stage: 'rts', ai: 'Refused at the door. Courier says buyer changed mind.' }
];
function card(o) {
  const st = STAGES.find(s => s.k === o.stage);
  return `<article class="oc ${o.fresh ? 'new' : ''}"><div class="oc-top"><b>${o.id}</b>${o.pay === 'COD' ? '<span class="chip e">COD</span>' : '<span class="chip">Prepaid</span>'}</div>
    <p>${esc(o.items)}</p><div class="meta"><span class="${CH[o.ch][1]}">${CH[o.ch][0]}</span> · ${esc(o.who)} · ${esc(o.area)} · ${peso(o.total)}${o.risk ? '<br><span class="chip b">Return risk</span>' : ''}</div>
    ${o.ai ? `<div class="note">${ic('spark')}<span>${esc(o.ai)}</span></div>` : ''}
    <div class="acts"><button class="btn sm ${o.stage === 'rts' ? '' : 'pri'}" data-adv="${o.id}">${st.act}</button>${o.stage === 'confirm' ? `<button class="btn sm ghost" data-cancel="${o.id}">Cancel</button>` : ''}</div></article>`;
}
function drawOrders() {
  $('#board').innerHTML = STAGES.map(s => { const list = ORDERS.filter(o => o.stage === s.k); return `<section class="col"><div class="col-h"><i style="background:${s.dot}"></i>${s.name}<span class="n">${list.length}</span></div>${list.map(card).join('') || '<p class="mu" style="font-size:.8rem;padding:8px 4px">All clear.</p>'}</section>`; }).join('');
  const c = k => ORDERS.filter(o => o.stage === k).length;
  $('#today').innerHTML = `<button data-scroll="confirm"><b>${c('confirm')}</b><span>COD orders to confirm</span></button><button data-scroll="pack"><b>${c('pack')}</b><span>To pack</span></button><button data-scroll="ship"><b>${c('ship')}</b><span>Waiting for courier pickup</span></button><button data-scroll="rts"><b class="bad">${c('rts')}</b><span>Returns to check</span></button>`;
  const open = ORDERS.filter(o => o.stage !== 'done').length; $('#n-orders').textContent = open; $('#n-orders').hidden = !open;
  ORDERS.forEach(o => o.fresh = false);
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-adv]');
  if (a) {
    const o = ORDERS.find(x => x.id === a.dataset.adv), st = STAGES.find(s => s.k === o.stage);
    if (o.stage === 'rts') return modal({ title: `Check return ${o.id}`, text: 'What condition is the item in? Resellable items go back into stock.', confirm: 'Save', body: `<label for="rc">Condition</label><select class="inp" id="rc" name="c"><option>Resellable</option><option>Damaged</option><option>Lost by courier</option></select>`,
      onConfirm: d => { o.stage = 'done'; if (d.c === 'Resellable') { INV[0].on += 1; drawInv(); } drawOrders(); toast(`${o.id} return saved as ${d.c.toLowerCase()}`); } });
    if (o.stage === 'confirm' && o.risk) return modal({ title: `Confirm ${o.id} without a reply?`, text: 'This buyer has not answered the AI confirmation, and Cavite has a 14% return rate this week. You can call them first.', confirm: 'Confirm anyway', onConfirm: () => { o.stage = st.next; o.risk = false; o.ai = 'Confirmed manually by Maria.'; o.fresh = true; drawOrders(); toast(`${o.id} confirmed`); } });
    o.stage = st.next; o.fresh = true; drawOrders();
    toast({ pack: `${o.id} confirmed`, ship: `${o.id} packed. Stock updated.`, done: `${o.id} handed to courier` }[st.next]);
    if (st.next === 'ship') { const p = INV.find(i => o.items.includes(i.n)); if (p) { p.on -= 1; drawInv(); } }
  }
  const c = e.target.closest('[data-cancel]');
  if (c) { const o = ORDERS.find(x => x.id === c.dataset.cancel); modal({ title: `Cancel ${o.id}?`, text: 'The buyer gets a message that the order was cancelled.', confirm: 'Cancel order', danger: true, body: `<label for="cr">Reason</label><select class="inp" id="cr" name="r"><option>Buyer asked to cancel</option><option>Out of stock</option><option>Could not confirm</option></select>`, onConfirm: d => { o.stage = 'cancelled'; drawOrders(); toast(`${o.id} cancelled: ${d.r.toLowerCase()}`); } }); }
  const s = e.target.closest('[data-scroll]'); if (s) { const i = STAGES.findIndex(x => x.k === s.dataset.scroll); $$('.col')[i].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); }
});

/* inbox */
const CONVOS = [
  { id: 1, who: 'Jessa M.', ch: 'm', col: '#64a8ff', mode: 'ai', unread: 0, msgs: [['c', 'Hi po, available pa Vitamin C Serum?'], ['ai', 'Hi Jessa! Yes, available po. ₱690 each, free shipping for orders over ₱1,500. Gusto niyo po bang mag-order?'], ['c', '2 po, COD. Bacoor Cavite'], ['ai', 'Noted po! Order NX-10492: 2 Vitamin C Serum, ₱1,380 COD to Bacoor, Cavite. Reply YES para ma-confirm po.']], order: 'NX-10492', orders: 1 },
  { id: 2, who: 'Ramon D.', ch: 't', col: '#ff5c8a', mode: 'you', unread: 1, msgs: [['c', 'Pwede ba palitan yung order ko ng 2 pcs instead of 1?'], ['ai', 'Sure po! Ipapasa ko po kayo sa team para ma-update ang order at ang COD amount.'], ['sys', 'AI handed this chat to you: order change needs a person'], ['c', 'Salamat. Same address lang']], order: 'NX-10491', orders: 3, suggest: 'Updated na po: NX-10491 is now 2 × Hydra Cream 50g, ₱1,580 COD. Same address.' },
  { id: 3, who: 'Carlo V.', ch: 'i', col: '#ffb547', mode: 'ai', unread: 0, msgs: [['c', 'Hello, pwede after 3pm i-deliver?'], ['ai', 'Hi Carlo! Noted po, nilagay ko sa order NX-10489 na after 3 PM ang delivery.']], order: 'NX-10489', orders: 2 },
  { id: 4, who: 'Grace L.', ch: 'm', col: '#3ddc97', mode: 'you', unread: 1, msgs: [['c', 'Nagka-rashes ako after gamitin yung toner 😢'], ['sys', 'AI handed this chat to you: possible product reaction'], ['c', 'Ano gagawin ko?']], order: 'NX-10450', orders: 1, suggest: 'Sorry to hear that po. Please stop using the toner muna. Can you send a photo? We will help with a refund or replacement.' }
];
let cur = 2;
function drawConvs() {
  $('#convs').innerHTML = CONVOS.map(c => `<button class="cv ${c.id === cur ? 'on' : ''}" data-cv="${c.id}"><span class="pfp" style="background:${c.col}">${c.who[0]}</span><div style="min-width:0"><b>${esc(c.who)}${c.unread ? '<span class="n" style="background:var(--bad);color:#06070b;border-radius:999px;padding:0 6px;font-size:.66rem">' + c.unread + '</span>' : ''}</b><small>${esc(c.msgs.filter(m => m[0] !== 'sys').at(-1)[1])}</small><div class="who"><span class="${CH[c.ch][1]}">${CH[c.ch][0]}</span> · ${c.mode === 'ai' ? '<span style="color:#5148a6">AI handling</span>' : '<span class="codc">Needs you</span>'}</div></div></button>`).join('');
  const n = CONVOS.filter(c => c.mode === 'you').length; $('#n-inbox').textContent = n; $('#n-inbox').hidden = !n;
}
function drawThread() {
  const c = CONVOS.find(x => x.id === cur);
  $('#thread').innerHTML = `<div class="th-h"><span class="pfp" style="background:${c.col}">${c.who[0]}</span><div><b style="font-weight:600">${esc(c.who)}</b><div class="mu" style="font-size:.76rem"><span class="${CH[c.ch][1]}">${CH[c.ch][0]}</span> · ${c.mode === 'ai' ? 'AI is replying' : 'You are replying'}</div></div><div class="spacer"></div>${c.mode === 'ai' ? '<button class="btn sm" data-mode="you">Take over</button>' : '<button class="btn sm" data-mode="ai" data-ic="spark">Hand back to AI</button>'}</div>
    <div class="msgs" id="msgs">${c.msgs.map(m => m[0] === 'sys' ? `<div class="m sys">${esc(m[1])}</div>` : `<div class="m ${m[0]}"><small>${m[0] === 'c' ? esc(c.who) : m[0] === 'ai' ? 'Verity AI' : 'You'}</small>${esc(m[1])}</div>`).join('')}</div>
    ${c.mode === 'you' && c.suggest ? `<div class="suggest"><span><b>AI suggestion:</b> ${esc(c.suggest)}</span><button class="btn sm" data-use>Use</button></div>` : ''}
    <form class="compose" id="compose"><input class="inp" name="t" placeholder="${c.mode === 'ai' ? 'Take over to reply yourself' : 'Type a reply'}" ${c.mode === 'ai' ? 'disabled' : ''} aria-label="Reply"><button class="btn pri" ${c.mode === 'ai' ? 'disabled' : ''}>Send</button></form>`;
  $('#cust').innerHTML = `<b style="font-size:.95rem">${esc(c.who)}</b><div class="mu">${CH[c.ch][0]} customer</div><h3>Current order</h3><div class="kv">Order <b>${c.order}</b></div>${(() => { const o = ORDERS.find(x => x.id === c.order); return o ? `<div class="kv">Items <b>${esc(o.items)}</b></div><div class="kv">Total <b>${peso(o.total)}</b></div><div class="kv">Payment <b>${o.pay}</b></div>` : '<div class="kv">Status <b>Delivered</b></div>'; })()}<h3>History</h3><div class="kv">Orders <b>${c.orders}</b></div><div class="kv">Returns <b>${c.id === 1 ? '1 refused' : 'None'}</b></div><div style="margin-top:14px"><button class="btn sm" style="width:100%" data-go="orders">Open in orders</button></div>`;
  const m = $('#msgs'); m.scrollTop = m.scrollHeight; paintIcons($('#thread'));
  $('#compose').onsubmit = e => { e.preventDefault(); const t = e.target.t.value.trim(); if (!t) return; c.msgs.push(['me', t]); c.unread = 0; drawThread(); drawConvs(); toast('Reply sent on ' + CH[c.ch][0]); };
}
document.addEventListener('click', e => {
  const v = e.target.closest('[data-cv]'); if (v) { cur = +v.dataset.cv; CONVOS.find(x => x.id === cur).unread = 0; drawConvs(); drawThread(); }
  const md = e.target.closest('[data-mode]'); if (md) { const c = CONVOS.find(x => x.id === cur); c.mode = md.dataset.mode; c.msgs.push(['sys', c.mode === 'ai' ? 'You handed this chat back to the AI' : 'You took over this chat']); drawConvs(); drawThread(); toast(c.mode === 'ai' ? 'AI is replying again' : 'You are now replying'); }
  if (e.target.closest('[data-use]')) { const c = CONVOS.find(x => x.id === cur); $('#compose').t.value = c.suggest; $('#compose').t.focus(); }
});

/* inventory */
const INV = [
  {n:'Linen Runner',sku:'PH-001',on:18,res:3,days:3},
  {n:'Woven Basket',sku:'PH-002',on:84,res:5,days:14},
  {n:'Ceramic Mug',sku:'PH-003',on:110,res:6,days:8},
  { n: 'Vitamin C Serum', sku: 'SKU-101', on: 236, res: 14, days: 21 },
  { n: 'Hydra Cream 50g', sku: 'SKU-117', on: 29, res: 6, days: 6 },
  { n: 'Glow Toner', sku: 'SKU-122', on: 88, res: 3, days: 18 },
  { n: 'Lip Tint Duo', sku: 'SKU-130', on: 0, res: 0, days: 0 }
];
function drawInv() {
  $('#inv').innerHTML = INV.map((p, i) => `<tr><td>${p.n}</td><td class="mu">${p.sku}</td><td class="r ${p.on === 0 ? 'bad' : p.days <= 7 ? 'codc' : ''}">${p.on}</td><td class="r mu">${p.res}</td><td>${p.on === 0 ? '<span class="chip b">Out of stock</span>' : p.days <= 7 ? `<span class="chip e">~${p.days} days</span>` : `<span class="mu">~${p.days} days</span>`}</td><td class="r"><button class="btn sm" data-adj="${i}">Adjust count</button></td></tr>`).join('');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-adj]'); if (!b) return; const p = INV[b.dataset.adj];
  modal({ title: `Adjust ${p.n}`, text: 'Every change is saved with a reason so counts can be traced.', confirm: 'Save count', body: `<label for="ac">New count on hand</label><input class="inp" id="ac" name="c" type="number" min="0" value="${p.on}" required><label for="ar">Reason</label><select class="inp" id="ar" name="r"><option>Stock count correction</option><option>New delivery from supplier</option><option>Damaged item</option></select>`,
    onConfirm: d => { const old = p.on; p.on = +d.c; const item=LOOK.find(row=>row[0]===p.n);if(item)item[2]=p.on;drawLook(); if (p.on > 0 && p.days === 0) p.days = 12; drawInv(); toast(`${p.n}: ${old} → ${p.on} (${d.r.toLowerCase()})`); } });
});

/* AI feed */
const min = m => Date.now() - m * 60000;
[
  { agent: 'Customer Service', status: 'done', t: min(48), text: 'Answered 38 chats this morning: prices, stock and delivery times.', why: 'Median reply time: 40 seconds.' },
  { agent: 'Customer Service', status: 'done', t: min(25), text: 'Confirmed <b>NX-10491</b> by TikTok chat. Buyer replied YES.' },
  { agent: 'Customer Service', status: 'wait', t: min(9), text: 'Handed <b>Grace L.</b> to you: she reports a rash after using Glow Toner.', why: 'Product reactions always go to a person.', acts: [{ k: 'open', label: 'Open chat', cls: 'ok', result: 'Opened the chat', then: () => { cur = 4; drawConvs(); drawThread(); go('inbox'); } }] },
  { agent: 'Ops Monitor', status: 'wait', t: min(4), text: '<b>NX-10492</b> is a COD order to Cavite with no reply to the confirmation.', why: 'Calling before packing saves about ₱160 in return shipping if they refuse.', acts: [{ k: 'call', label: 'I will call', cls: 'ok', result: 'Added to your call list' }, { k: 'wait', label: 'Wait 2 more hours', cls: 'ghost', result: 'AI will send one reminder at 11:45 AM' }] }
].forEach(i => AI.add(i));
let nextId = 10493;
AI.stream([
  { agent: 'Customer Service', working: 'Replying to a new Instagram chat…', text: 'New order from Instagram: <b>NX-10493</b>, Glow Toner × 2, prepaid by GCash. Added to To pack.', then: null },
  { agent: 'Inventory Monitor', working: 'Comparing stock with packed orders…', status: 'wait', text: 'Hydra Cream shows 29 on hand, but 31 were reserved this week. The count may be off.', why: 'Please do a quick shelf count.', acts: [{ k: 'ok', label: 'Count now', cls: 'ok', result: 'Opened inventory', then: () => go('inventory') }, { k: 'no', label: 'Later', cls: 'ghost', result: 'Reminder set for 3:00 PM' }] },
  { agent: 'Customer Service', working: 'Following up with Jessa M.…', text: 'Jessa M. replied YES. <b>NX-10492</b> is confirmed.' }
], 10000);
const _render = AI.render.bind(AI);
let seen = new Set();
AI.render = function (f) {
  _render(f);
  AI.items.forEach(i => {
    if (i.status !== 'done' || seen.has(i.id)) return; seen.add(i.id);
    if (i.text.includes('NX-10493') && !ORDERS.find(o => o.id === 'NX-10493')) { ORDERS.unshift({ id: 'NX-10493', who: 'Trish A.', ch: 'i', items: 'Glow Toner × 2', total: 960, pay: 'Prepaid', area: 'Makati', stage: 'pack', fresh: true, ai: 'Created by AI from an Instagram chat.' }); drawOrders(); }
    if (i.text.includes('Jessa M. replied YES')) { const o = ORDERS.find(x => x.id === 'NX-10492'); if (o && o.stage === 'confirm') { o.stage = 'pack'; o.risk = false; o.ai = 'Buyer confirmed by Messenger.'; o.fresh = true; drawOrders(); } const c = CONVOS[0]; c.msgs.push(['c', 'YES']); c.msgs.push(['ai', 'Salamat po! Confirmed na ang order niyo. Ipapadala po namin within 1 to 2 days.']); drawConvs(); if (cur === 1) drawThread(); }
  });
};

/* shipments */
const SHIPS = [
  { id: 'NX-10487', c: 'Flash Express', tr: 'FLX7781024PH', to: 'Davao City', d: 2, st: 'Arrived at Davao hub', k: 'ok', pay: 'Prepaid' },
  { id: 'NX-10485', c: 'J&T Express', tr: 'JT0045519832', to: 'Antipolo', d: 3, st: 'Delivery attempt failed: buyer not home', k: 'issue', pay: 'COD' },
  { id: 'NX-10481', c: 'LBC', tr: 'LBC33019284', to: 'Iloilo City', d: 6, st: 'In transit since Dec 7', k: 'late', pay: 'COD' },
  { id: 'NX-10480', c: 'J&T Express', tr: 'JT0045518720', to: 'Taguig', d: 1, st: 'Out for delivery', k: 'ok', pay: 'COD' },
  { id: 'NX-10478', c: 'Flash Express', tr: 'FLX7780991PH', to: 'Dasmariñas, Cavite', d: 2, st: 'Buyer refused: second attempt tomorrow', k: 'issue', pay: 'COD' }
];
let sf = 'all';
function drawShips() {
  const list = SHIPS.filter(x => sf === 'all' || x.k === sf);
  $('#ships').innerHTML = list.map(x => `<tr><td><b style="font-weight:500;white-space:nowrap">${x.id}</b><br>${x.pay === 'COD' ? '<span class="chip e">COD</span>' : '<span class="chip">Prepaid</span>'}</td><td>${x.c}<div class="mu" style="font-size:.76rem">${x.tr}</div></td><td>${esc(x.to)}</td><td class="${x.d >= 5 ? 'bad' : ''}">${x.d} ${x.d === 1 ? 'day' : 'days'}</td><td class="${x.k === 'issue' ? 'codc' : x.k === 'late' ? 'bad' : 'mu'}">${esc(x.st)}</td><td class="r"><div class="row" style="justify-content:flex-end;gap:6px">${x.k === 'ok' ? '' : `<button class="btn sm" data-msg="${x.id}">Message buyer</button>`}${x.k === 'late' ? `<button class="btn sm ghost" data-chase="${x.id}">Chase courier</button>` : ''}<button class="btn sm ghost" data-delivered="${x.id}">Mark delivered</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="mu" style="text-align:center;padding:24px">Nothing here. All shipments are moving.</td></tr>';
  const n = SHIPS.filter(x => x.k !== 'ok').length; $('#n-ship').textContent = n; $('#n-ship').hidden = !n;
}
$$('#sfilter .tab').forEach(b => b.onclick = () => { sf = b.dataset.sf; $$('#sfilter .tab').forEach(x => x.classList.toggle('on', x === b)); drawShips(); });
document.addEventListener('click', e => {
  const m = e.target.closest('[data-msg]'); if (m) { const x = SHIPS.find(s => s.id === m.dataset.msg); modal({ title: `Message the buyer of ${x.id}`, text: 'Sent on the channel they ordered from. AI drafted it; edit before sending.', confirm: 'Send message', body: `<textarea class="inp" name="t" rows="4" aria-label="Message">Hi po! Na-attempt po ng ${x.c} ang delivery ng order ${x.id} pero hindi po kayo naabutan. Ano pong oras kayo available bukas? Salamat po!</textarea>`, onConfirm: () => { x.st = 'Buyer messaged, waiting for reply'; drawShips(); toast('Message sent'); } }); }
  const c = e.target.closest('[data-chase]'); if (c) { c.disabled = true; c.textContent = 'Ticket filed'; toast('Follow-up ticket filed with LBC'); }
  const d = e.target.closest('[data-delivered]'); if (d) { const i = SHIPS.findIndex(s => s.id === d.dataset.delivered); const x = SHIPS.splice(i, 1)[0]; drawShips(); toast(`${x.id} marked delivered${x.pay === 'COD' ? '. COD will show as pending remittance.' : ''}`); }
});

/* product lookup */
const LOOK = [['Linen Runner',800,18,'Sage · linen table runner','#417766,#aec6ad'],['Woven Basket',800,84,'Natural · woven storage basket','#8c6141,#cdac85'],['Ceramic Mug',300,110,'Ivory · glazed ceramic','#a68e72,#777452'],['Vitamin C Serum', 690, 236, '30 ml · brightening, for all skin types', '#ffb36a,#ff6a88'], ['Hydra Cream 50g', 790, 29, '50 g · moisturizer for dry skin', '#8b7bff,#4de0ff'], ['Glow Toner', 480, 88, '100 ml · gentle exfoliating toner', '#3ddc97,#4de0ff'], ['Lip Tint Duo', 350, 0, 'Rose and Coral · restock Dec 18', '#ff6b81,#ffb547']];
function drawLook() { const q = ($('#pq').value || '').toLowerCase(); $('#plook').innerHTML = LOOK.filter(p => p[0].toLowerCase().includes(q)).map(p => `<div class="tile"><div class="row"><span class="logo-sq" style="background:linear-gradient(140deg,${p[4]})">${p[0][0]}</span><b>${p[0]}</b></div><p>${p[3]}</p><div class="row"><b style="font-size:1.2rem">${peso(p[1])}</b><div class="spacer"></div><span class="chip ${p[2] === 0 ? 'b' : p[2] < 50 ? 'e' : 'v'}">${p[2] === 0 ? 'Out of stock' : p[2] + ' in stock'}</span></div><button class="btn sm" data-copyp="${LOOK.indexOf(p)}">Copy price reply</button></div>`).join('') || '<p class="mu">No product matches.</p>'; }
$('#pq').addEventListener('input', drawLook);
document.addEventListener('click', e => { const b = e.target.closest('[data-copyp]'); if (!b) return; const p = LOOK[b.dataset.copyp]; const t = p[2] ? `Ang ${p[0]} po ay ${peso(p[1])}. Available po, may COD nationwide.` : `Out of stock po ang ${p[0]} ngayon, restock sa Dec 18.`; navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); toast('Copied: ' + t); });

paintIcons(); drawShips(); drawLook(); drawOrders(); drawConvs(); drawThread(); drawInv(); AI.render();
/* ===== staff v2 additions ===== */
document.body.dataset.page = 'staff';
setupRail(['Customer Service', 'Risk Checker', 'Inventory Monitor', 'Ops Monitor', 'Live Assistant', 'Trend Scout', 'Ads Analyst', 'Fee Watcher']);
$('.rail-h small').textContent = 'Handles routine work and asks you when unsure. You also see what the other AI helpers do.';
syncPill(() => sheet(`<h3>Sync health</h3><p class="mu" style="margin:6px 0 12px;font-size:.86rem">If a store is late, new orders may show up a few minutes later. Verity retries by itself.</p>${syncRows()}`, false));
AI.items.forEach(i => { if (/Answered 38 chats/.test(i.text)) i.undo = true; if (/NX-10492<\/b> is a COD order/.test(i.text)) i.impact = 'Saves about ₱160 if they refuse'; });

/* ---- shift card ---- */
const NOW = [['Customer Service', 'Answering 2 chats now'], ['Risk Checker', 'Watching 2 COD orders'], ['Inventory Monitor', 'Checking Hydra Cream count'], ['Live Assistant', 'Ready for the 8 PM live'], ['Trend Scout', '2 video tasks for you']];
function drawAgentsNow() {
  const el = $('#agents-now'); if (!el) return;
  el.innerHTML = NOW.map(([n, s]) => { const busy = AI.items.some(i => i.agent === n && i.status === 'run'); return `<div class="an">${agAv(n)}<b style="font-weight:500">${n}</b><span class="st">${busy ? 'Working on something new…' : s}</span><i class="${busy ? 'busy' : ''}"></i></div>`; }).join('');
}
let packCleared = false;
function drawShift() {
  const done = 14 + ORDERS.filter(o => o.stage === 'done').length, total = 14 + ORDERS.filter(o => o.stage !== 'cancelled').length, pct = Math.round(done / total * 100);
  $('#shift').innerHTML = `
    <div class="panel greet"><div class="row" style="gap:18px"><div class="ring" style="--p:${pct}"><b>${pct}%</b></div><div><div class="mini">Good morning, Maria</div><h2>${done} of ${total} orders done today.</h2><div class="mini" style="margin-top:4px">${total - done} to go. The AI answered 38 chats so you could focus on packing.</div></div></div>
      <div class="wins"><span class="win">Shipped on time 6 days in a row</span><span class="win">0 packing mistakes this week</span><span class="win">Fastest pack: 2 min</span></div></div>
    <div class="panel"><div class="panel-h" style="margin-bottom:10px"><h2>AI helpers on your shift</h2><div class="spacer"></div><span class="mini">live</span></div><div class="agents-now" id="agents-now"></div></div>
    <div class="panel"><div class="panel-h" style="margin-bottom:10px"><h2>Your 8 AM brief</h2></div>
      <div class="phone"><div class="ph-top"><span class="mark">N</span><b style="color:var(--text);font-weight:500">Viber</b><span style="margin-left:auto">8:00 AM</span></div>
      <div class="bubble">Good morning, Maria! <b>${ORDERS.filter(o => o.stage === 'pack').length} orders to pack</b> and ${ORDERS.filter(o => o.stage === 'confirm').length} COD to confirm.<br><span class="w">New price: Glow Toner on Shopee is ₱499.</span><br>Live selling tonight at 8 PM.</div></div></div>`;
  drawAgentsNow();
  const packs = ORDERS.filter(o => o.stage === 'pack').length;
  if (!packs && !packCleared) { packCleared = true; confetti(); toast('To pack is clear. Great work, Maria!'); }
}
const _drawOrders = drawOrders;
drawOrders = function () { _drawOrders(); drawShift(); };
drawOrders();

/* ---- trend radar for staff ---- */
const VT = [{ t: 'Film 3 unboxing clips of the Holiday gift set', due: 'Today, 3 PM', done: false }, { t: 'Take close-up photos of the gift box', due: 'Today, 5 PM', done: true }];
function drawVT() { $('#vtasks').innerHTML = VT.map((v, i) => `<div class="check"><div>${esc(v.t)}<small>${v.done ? 'Done' : 'Due ' + v.due}</small></div><button class="switch ${v.done ? 'on' : ''}" data-vt="${i}" aria-label="Mark done" aria-pressed="${v.done}"></button></div>`).join(''); }
document.addEventListener('click', e => { const b = e.target.closest('[data-vt]'); if (b) { const v = VT[+b.dataset.vt]; v.done = b.classList.contains('on'); toast(v.done ? 'Task done. Nice!' : 'Task reopened'); setTimeout(drawVT, 200); } });
filmTask = (orig => id => { orig(id); const t = TRENDS.find(x => x.id === id); VT.unshift({ t: `Film 3 clips for ${t.name}`, due: 'Tomorrow', done: false }); drawVT(); })(filmTask);
$('#radar').innerHTML = `
  <div class="panel" style="margin-bottom:6px"><div class="row" style="gap:14px;align-items:flex-start">${agAv('Trend Scout')}<div><b style="font-weight:600">What is trending this week</b><p class="mu" style="font-size:.86rem;margin-top:4px;max-width:70ch">The Trend Scout checks TikTok, Google and anonymous Verity sales every morning. Kenneth decides what the store sells. You can help by filming videos for the trends he picks. Tap a picture to watch the top video.</p></div></div></div>
  <div class="grid g21" style="margin-top:16px"><div><div class="sec-title" style="margin-top:0">Picked by Kenneth</div><div class="tgrid">${['t3', 't1'].map(id => trendCard(TRENDS.find(t => t.id === id), 'staff')).join('')}</div></div>
    <div><div class="sec-title" style="margin-top:0">My video tasks</div><div class="panel" id="vtasks"></div></div></div>
  <div class="sec-title">All trends this week <span class="mu">signals, not guarantees</span></div>
  <div class="tgrid">${TRENDS.filter(t => !['t3', 't1'].includes(t.id)).map(t => trendCard(t, 'staff')).join('')}</div>`;
drawVT();

/* ---- live selling ---- */
liveConsole('#live-console');

/* ---- what the other AI helpers are doing ---- */
setTimeout(() => AI.stream([
  { agent: 'Fee Watcher', working: 'Checking price changes…', fyi: true, text: 'Kenneth approved a new price: <b>Glow Toner on Shopee is now ₱499</b>. The chat AI already uses it. Use it too if a buyer calls.' },
  { agent: 'Risk Checker', working: 'Checking new COD orders…', status: 'wait', text: '<b>Mark S.</b> refused a parcel on Nov 28. I asked him to prepay by GCash before we ship.', why: 'If he calls asking for COD, please do not ship until he pays.', acts: [{ k: 'ok', label: 'Got it', cls: 'ok', result: 'Noted' }] },
  { agent: 'Ads Analyst', working: 'Reviewing ads…', fyi: true, text: 'Kenneth paused the ad <b>Glow Serum – Broad</b>. Expect fewer Glow Serum chats today.' },
  { agent: 'Trend Scout', working: 'Matching trends to the store…', status: 'wait', text: 'Kenneth picked <b>Holiday skincare gift set</b>. You have a video task due at 3 PM.', acts: [{ k: 'go', label: 'Open Trend Radar', cls: 'ok', result: 'Opened Trend Radar', then: () => go('radar') }] }
], 13000), 6000);
AI.render();

/* ===== staff v4: signed-in staff, help, Ask bar, Packing Proof before "Mark packed" ===== */
const ME = NX.guard(['staff']) || { name: 'Maria Santos', ini: 'MS', role: 'staff', biz: 'Pulo Home PH', demo: true };
applyMe(ME, `Staff · ${ME.biz}`);
$('.brand small') && ($('.brand small').textContent = ME.biz);
askBar([
  { go: 'orders', name: 'Orders', ic: 'orders', what: 'Confirm, pack and ship orders', k: 'order pack ship confirm cod', top: 1 },
  { go: 'inbox', name: 'Inbox', ic: 'chat', what: 'Customer chats the AI handed to you', k: 'chat message customer reply', top: 1 },
  { go: 'shipments', name: 'Shipments', ic: 'truck', what: 'Courier pickups and tracking', k: 'courier jnt flash tracking pickup' },
  { go: 'inventory', name: 'Inventory', ic: 'box', what: 'Stock on hand and counts', k: 'stock count inventory', top: 1 },
  { go: 'products', name: 'Product lookup', ic: 'tag', what: 'Prices, sizes and how to use', k: 'product price size' },
  { go: 'live', name: 'Live selling', ic: 'live', what: 'Run a live show', k: 'live selling' },
  { go: 'radar', name: 'Trend Radar', ic: 'radar', what: 'Trends and videos to film', k: 'trend video film' }
], 'Ask Verity: “pack”, “count stock”, “chat”…');
const SHELP = {
  orders: ['Your orders for today', 'Move each order from left to right: confirm, pack, then hand to the courier. Every packed order needs a short packing video.', ['Confirm COD orders', 'Record the packing proof', 'Mark packed', 'Hand to courier']],
  inbox: ['Customer chats', 'The AI answers easy questions. Chats it could not answer come here for you.', ['Open a chat', 'Reply or use a suggested answer']],
  shipments: ['Shipments', 'Orders waiting for pickup and on the way.', ['Check pickups', 'Follow up late ones']],
  inventory: ['Stock', 'When you count, you will not see the system number. Just count what is on the shelf.', ['Count the shelf', 'Type the number', 'Add a photo for damaged items']],
  products: ['Product lookup', 'Quick answers for buyers: price, size and how to use.', ['Search a product']],
  live: ['Live selling', 'Your product queue and live comments in one screen.', ['Pick the next product', 'Watch the comments']],
  radar: ['Trend Radar', 'Trends Kenneth wants videos for. Tap one to see the shot list.', ['Watch the sample video', 'Film 3 clips']]
};
Object.entries(SHELP).forEach(([id, h]) => helpBanner(id, ...h));

/* Packing Proof: a short video and weight check before an order can be marked packed */
const ARTMAP = [['Vitamin C', 'serum', 'peach'], ['Hydra', 'jar', 'lilac'], ['Glow Toner', 'toner', 'mint'], ['Lip Tint', 'lip', 'cherry']];
function proofFlow(o, done) {
  const a = ARTMAP.find(x => o.items.includes(x[0])) || ['', 'gift', 'sun'];
  const steps = [['Scan the order barcode', o.id], ['Show every item to the camera', o.items], ['Weigh the box', 'Expected weight matches'], ['Seal and label on camera', 'Tape and label visible']];
  sheet(`<h3>Packing proof · ${o.id}</h3><p class="mu" style="margin:4px 0 14px">${esc(o.items)} for ${esc(o.who)}. This protects you and the store if a buyer says something is missing.</p>
    <div class="grid g2"><div style="position:relative;border-radius:16px;overflow:hidden;background:#000;aspect-ratio:1">${art(a[1], a[2], true)}<span id="rec" style="position:absolute;top:10px;left:10px;font-size:.72rem;background:rgba(0,0,0,.6);padding:3px 8px;border-radius:6px">Camera ready</span></div>
    <div><div id="pf-steps">${steps.map((s, i) => `<div class="check" data-pfs="${i}"><span class="mu">○</span><div>${s[0]}<small>${esc(s[1])}</small></div></div>`).join('')}</div>
    <div class="row" style="margin-top:14px;flex-wrap:wrap"><button class="btn pri" id="pf-rec">${ic('camera')}Start recording</button><button class="btn" id="pf-done" disabled>Save proof and mark packed</button></div>
    <p class="mini" style="margin-top:10px">Mockup: no real camera is used.</p></div></div>`, false);
  $('#pf-rec').onclick = () => {
    $('#pf-rec').disabled = true; $('#rec').innerHTML = '<span style="color:#ff5a7a">●</span> REC 0:00';
    let s = 0; const t = setInterval(() => {
      const row = $(`[data-pfs="${s}"] span`); if (row) { row.className = 'good'; row.textContent = '✓'; }
      $('#rec') && ($('#rec').innerHTML = `<span style="color:#ff5a7a">●</span> REC 0:0${(s + 1) * 3}`); s++;
      if (s >= steps.length) { clearInterval(t); $('#rec').textContent = 'Saved · 0:12'; $('#pf-done').disabled = false; $('#pf-done').classList.add('pri'); }
    }, 650);
  };
  $('#pf-done').onclick = () => { closeSheet(); done(); AI.add({ agent: 'Ops Monitor', status: 'done', fyi: true, text: `Packing proof saved for <b>${o.id}</b>: 4 checks passed, 12-second video.` }, true); };
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-adv]'); if (!b || b._ok) return;
  const o = ORDERS.find(x => x.id === b.dataset.adv); if (!o || o.stage !== 'pack') return;
  e.stopImmediatePropagation(); e.preventDefault();
  proofFlow(o, () => { b._ok = true; b.click(); b._ok = false; });
}, true);
setTimeout(() => AI.add({ agent: 'Staff Checker', status: 'done', fyi: true, text: 'Reminder: every order needs a packing video before “Mark packed”. It protects you if a buyer says an item is missing.' }, true), 3000);
