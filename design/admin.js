const P = {
  today:{label:'Today you kept',sales:21450,parts:[6900,3100,1890,1520,640,290]},
  week:{label:'This week you kept',sales:126400,parts:[32580,24300,14900,10600,8480,3940]},
  month:{label:'This month you kept',sales:598400,parts:[190500,104800,61200,44900,36100,15800]}
};
const PARTS = [['Product costs','#4b5170'],['Ads','#8b7bff'],['Shipping and COD fees','#4de0ff'],['Platform fees','#5d6a8f'],['Returns to sender','#ff6b81'],['Packaging and other','#363b52']];
let period = 'week';
function drawHero() {
  const p = P[period], cost = p.parts.reduce((a, b) => a + b, 0), kept = p.sales - cost;
  $('#hero-line').innerHTML = `${p.label} <span class="kept">${peso(kept)}</span> <span class="of">of ${peso(p.sales)} in sales.</span>`;
  const segs = [...p.parts.map((v, i) => [PARTS[i][0], PARTS[i][1], v]), ['You kept', 'var(--good)', kept]];
  $('#flow').innerHTML = segs.map((s, i) => `<div data-seg="${i}" style="flex:${s[2]};background:${s[1]}" title="${s[0]}: ${peso(s[2])}"></div>`).join('');
  $('#legend').innerHTML = segs.map((s, i) => `<div class="lg" data-seg="${i}"><i style="background:${s[1]}"></i>${s[0]}<b>${peso(s[2])}</b></div>`).join('');
  const k = { today: [46, '87%', '8.1%', '3.4x'], week: [218, '86%', '9.4%', '3.1x'], month: [1288, '85%', '10.2%', '2.9x'] }[period];
  $('#kpis').innerHTML = `
    <div class="panel kpi"><span>Orders</span><b>${k[0].toLocaleString()}</b><small class="good">${({today:'+9.5%',week:'+9.0%',month:'+5.9%'})[period]} vs previous ${period==='today'?'day':period}</small></div>
    <div class="panel kpi"><span>COD delivered</span><b>${k[1]}</b><small class="mu">of shipped COD orders</small></div>
    <div class="panel kpi"><span>Returned to sender</span><b class="codc">${k[2]}</b><small class="bad">up 1.6 pts · Cavite and Laguna</small></div>
    <div class="panel kpi"><span>ROAS</span><b>${k[3]}</b><small class="mu">break-even is 2.4x</small></div>`;
}
document.addEventListener('mouseover', e => { const s = e.target.closest('[data-seg]'); $$('[data-seg]').forEach(x => x.classList.toggle('hl', !!s && x.dataset.seg === s.dataset.seg)); });
$$('[data-period]').forEach(b => b.onclick = () => { period = b.dataset.period; $$('[data-period]').forEach(x => x.classList.toggle('on', x === b)); drawHero(); });

const PRODUCTS = [['Linen Runner',80,64000,19200],['Woven Basket',42,33600,8400],['Ceramic Mug',96,28800,4000]];
$('#prod').innerHTML = PRODUCTS.map(p => { const m = p[3] / p[2] * 100; return `<tr><td>${p[0]}</td><td class="r">${p[1]}</td><td class="r">${peso(p[2])}</td><td class="r ${p[3] < 0 ? 'bad' : 'good'}">${p[3] < 0 ? '−' : ''}${peso(Math.abs(p[3]))}</td><td style="width:120px"><div class="bar"><i style="width:${Math.max(3, Math.abs(m) * 2.5)}%;background:${m < 0 ? 'var(--bad)' : 'var(--good)'}"></i></div><small class="mu">${m.toFixed(0)}%</small></td></tr>`; }).join('');

$('#couriers').innerHTML = [['J&T Express', '61 orders', 8400, 'due Fri'], ['Flash Express', '38 orders', 6800, 'due Mon'], ['LBC', '22 orders', 3550, '2 days late']].map(c => `<div class="courier"><div><b>${c[0]}</b><small>${c[1]}</small></div><div class="amt"><b>${peso(c[2])}</b><small class="${c[3].includes('late') ? 'bad' : 'mu'}">${c[3]}</small></div></div>`).join('');

const ADS = [
  { id: 1, n: 'Vitamin C – Lookalike 3%', pf: 'Meta', spend: 9800, sales: 41200, profit: 9350, on: true },
  { id: 2, n: 'Hydra Cream – Live Selling', pf: 'TikTok', spend: 7400, sales: 25900, profit: 3120, on: true },
  { id: 3, n: 'Ceramic Mug – Broad', pf: 'Meta', spend: 8200, sales: 15600, profit: -620, on: true },
  { id: 4, n: 'Lip Tint – Shopee Search', pf: 'Shopee', spend: 2100, sales: 6300, profit: -240, on: false }
];
function adRow(a, full) {
  const roas = (a.sales / a.spend).toFixed(1);
  return `<tr><td>${a.n}</td>${full ? `<td class="mu">${a.pf}</td>` : ''}<td class="r">${peso(a.spend)}</td>${full ? `<td class="r">${peso(a.sales)}</td>` : ''}<td class="r ${roas < 2.4 ? 'bad' : ''}">${roas}x</td><td class="r ${a.profit < 0 ? 'bad' : 'good'}">${a.profit < 0 ? '−' : ''}${peso(Math.abs(a.profit))}</td><td><span class="chip ${a.on ? 'v' : ''}">${a.on ? 'Running' : 'Paused'}</span></td><td class="r"><button class="btn sm ${a.on ? '' : 'ok'}" data-ad="${a.id}" data-ic="${a.on ? 'pause' : 'arrow'}">${a.on ? 'Pause' : 'Resume'}</button></td></tr>`;
}
function drawAds() { $('#ads-mini').innerHTML = ADS.slice(0, 3).map(a => adRow(a, false)).join(''); $('#ads-full').innerHTML = ADS.map(a => adRow(a, true)).join(''); paintIcons(); }
function setAd(id, on) { const a = ADS.find(x => x.id === id); a.on = on; drawAds(); document.dispatchEvent(new Event('nx:changed')); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ad]'); if (!b) return; const a = ADS.find(x => x.id == b.dataset.ad);
  if (a.on) modal({ title: `Pause "${a.n}"?`, text: `It spent ${peso(a.spend)} this week. Verity will pause it on ${a.pf}. You can resume it anytime.`, confirm: 'Pause campaign', danger: true, onConfirm: () => { setAd(a.id, false); toast(`Paused "${a.n}"`); } });
  else { setAd(a.id, true); toast(`Resumed "${a.n}"`); }
});
function askAI() {
  AI.add({ agent: 'Ads Analyst', status: 'done', text: 'Reviewed 4 campaigns. Only <b>Vitamin C – Lookalike 3%</b> clears break-even with room to scale.', why: 'Moving ₱3,000/week from Ceramic Mug – Broad to it would add about ₱2,800 profit, based on the last 14 days.' }, true);
  toast('AI review added to the activity feed');
}

$('#pl').innerHTML = [
  ['Sales', 126400, 'v'], ['Product costs', -32580, 'v'], ['Ads', -24300, 'v'], ['Shipping and COD fees', -14900, 'v'], ['Platform fees', -10600, 'v'], ['Returns to sender', -8480, 'e'], ['Packaging and other costs', -3940, 'v']
].map(r => `<div class="pl">${r[0]} <span class="chip ${r[2]}">${r[2] === 'v' ? 'Verified' : 'Estimated'}</span><b class="${r[1] < 0 ? '' : ''}">${r[1] < 0 ? '−' : ''}${peso(Math.abs(r[1]))}</b></div>`).join('') + `<div class="pl total">Net profit <b class="good">${peso(126400 - 32580 - 24300 - 14900 - 10600 - 8480 - 3940)}</b></div>`;
$('#ord-profit').innerHTML = [['NX-10488', 'COD', 'Delivered', 312], ['NX-10487', 'Prepaid', 'Shipped', 268], ['NX-10486', 'COD', 'Returned', -146], ['NX-10485', 'COD', 'In transit', 221], ['NX-10484', 'Prepaid', 'Delivered', 405]].map(o => `<tr><td>${o[0]}</td><td>${o[1] === 'COD' ? '<span class="chip e">COD</span>' : '<span class="chip">Prepaid</span>'}</td><td class="mu">${o[2]}</td><td class="r ${o[3] < 0 ? 'bad' : 'good'}">${o[3] < 0 ? '−' : ''}${peso(Math.abs(o[3]))}</td></tr>`).join('');

const TEAM = [['Kenneth R.', 'Owner', 'Everything', 'Now'], ['Maria Santos', 'Staff', 'Orders, inventory, inbox', '5 min ago'], ['Paolo Cruz', 'Staff', 'Orders, inventory, inbox', '1 h ago'], ['Ana Lim', 'Viewer', 'Reports only', 'Yesterday']];
function drawTeam() {
  $('#team-count').textContent = TEAM.length + ' members';
  $('#team').innerHTML = TEAM.map((m, i) => `<tr><td><b style="font-weight:500">${esc(m[0])}</b></td><td>${i === 0 ? '<span class="chip bot">Owner</span>' : `<select class="inp" style="width:auto;padding:4px 8px" data-role="${i}">${['Admin', 'Staff', 'Viewer'].map(r => `<option ${r === m[1] ? 'selected' : ''}>${r}</option>`).join('')}</select>`}</td><td class="mu">${m[2]}</td><td class="mu">${m[3]}</td><td class="r">${i ? `<button class="btn sm ghost" data-remove="${i}">Remove</button>` : ''}</td></tr>`).join('');
}
const CAN = { Admin: 'Everything except billing', Staff: 'Orders, inventory, inbox', Viewer: 'Reports only' };
document.addEventListener('change', e => { const s = e.target.closest('[data-role]'); if (s) { const m = TEAM[s.dataset.role]; m[1] = s.value; m[2] = CAN[s.value]; drawTeam(); toast(`${m[0]} is now ${s.value}`); } });
document.addEventListener('click', e => { const r = e.target.closest('[data-remove]'); if (r) { const m = TEAM[r.dataset.remove]; modal({ title: `Remove ${m[0]}?`, text: 'They lose access right away. Their past actions stay in the audit log.', confirm: 'Remove member', danger: true, onConfirm: () => { TEAM.splice(r.dataset.remove, 1); drawTeam(); toast(`Removed ${m[0]}`); } }); } });
function invite() {
  modal({ title: 'Invite a team member', confirm: 'Send invite', body: `<label for="ie">Email</label><input class="inp" id="ie" name="email" type="email" required placeholder="member4@example.test"><label for="ir">Role</label><select class="inp" id="ir" name="role"><option>Staff</option><option>Admin</option><option>Viewer</option></select>`,
    onConfirm: d => { TEAM.push([d.email, d.role, CAN[d.role], 'Invited']); drawTeam(); toast(`Invite sent to ${d.email}`); } });
}

const IMPORTS = [['J&T remittance, Dec 10', '41 rows', 'Matched'], ['Shopee orders, Dec 9', '128 rows', 'Matched'], ['Meta ad spend, Dec 9', '12 rows', 'Matched']];
function drawImports() { $('#imports').innerHTML = IMPORTS.map(i => `<div class="courier"><div><b>${i[0]}</b><small>${i[1]}</small></div><div class="amt"><span class="chip ${i[2] === 'Matched' ? 'v' : 'e'}">${i[2]}</span></div></div>`).join(''); }
function fakeImport() {
  IMPORTS.unshift(['Flash Express delivery statuses', '96 rows', 'Processing']); drawImports(); toast('Upload received: processing 96 rows');
  setTimeout(() => { IMPORTS[0][2] = 'Matched'; drawImports(); AI.add({ agent: 'Data Checker', status: 'done', text: 'Matched 93 of 96 delivery statuses to your orders. 3 tracking numbers were not found.', acts: [{ k: 'see', label: 'Show the 3 rows', result: 'Opened the 3 unmatched rows', cls: '' }] }, true); }, 2200);
}
$('.zone').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fakeImport(); } });

/* AI feed */
const min = m => Date.now() - m * 60000;
[
  { agent: 'Customer Service', status: 'done', t: min(95), text: 'Answered 46 chats on Messenger, TikTok and Instagram overnight. Handed 3 to Maria.' },
  { agent: 'Financial Analyst', status: 'done', t: min(70), text: 'Your weekly profit report is ready. Net profit is up 12% but ad cost per order rose to ₱78.', acts: [{ k: 'open', label: 'Open profit', result: 'Opened the profit page', then: () => go('profit') }] },
  { agent: 'Inventory Monitor', status: 'wait', t: min(32), text: '<b>Hydra Cream 50g</b> will run out in about 6 days at the current pace.', why: 'Supplier lead time is 7 days. Suggested reorder: 120 units (₱25,200).', acts: [{ k: 'ok', label: 'Create reorder', cls: 'ok', result: 'Reorder draft for 120 units sent to Maria' }, { k: 'no', label: 'Not now', cls: 'ghost', result: 'Dismissed. I will remind you in 2 days.' }] },
  { agent: 'Ads Analyst', status: 'wait', t: min(12), text: 'Pause <b>Ceramic Mug – Broad</b>? It spent ₱8,200 this week and lost ₱620 after product cost, fees and returns.', why: 'ROAS 1.9x is below your 2.4x break-even for 5 days in a row.', acts: [{ k: 'ok', label: 'Pause campaign', cls: 'ok', result: 'Paused on Meta. Saving about ₱1,170 a day.', then: () => setAd(3, false) }, { k: 'no', label: 'Keep running', cls: 'ghost', result: 'Kept running. I will check again tomorrow.' }] }
].forEach(i => AI.add(i));
AI.stream([
  { agent: 'Financial Analyst', working: 'Matching J&T remittance to orders…', text: 'J&T remitted ₱18,450. Matched to 41 COD orders; 41 profits are now verified.' },
  { agent: 'Ops Monitor', working: 'Checking delivery results by area…', status: 'wait', text: 'Returns to sender in Cavite reached 14% this week.', why: 'Sellers who confirm COD orders by chat before shipping usually cut refusals. Turn on auto-confirmation for Cavite?', acts: [{ k: 'ok', label: 'Turn on confirmation', cls: 'ok', result: 'AI will confirm Cavite COD orders before they ship' }, { k: 'no', label: 'Not now', cls: 'ghost', result: 'Okay. No change.' }] },
  { agent: 'Product Research', working: 'Checking competitor prices…', text: 'A competitor lowered their Vitamin C serum to ₱649. Your ₱690 still sells; no change suggested.' },
  { agent: 'Creative Assistant', working: 'Drafting video hooks…', status: 'wait', text: 'Drafted 5 TikTok hooks for Hydra Cream based on this week\'s best-selling ad.', acts: [{ k: 'ok', label: 'Send to Creatives', cls: 'ok', result: 'Saved to your creative library' }, { k: 'no', label: 'Discard', cls: 'ghost', result: 'Discarded' }] }
], 9000);

/* ---------- 2. products ---------- */
const CAT = [
  { n:'Linen Runner', sku:'PH-001', v:'Sage', cost:280, price:800, stock:18, ch:['Shopee','Lazada'], st:'Active', g:'#417766,#aec6ad' },
  { n:'Woven Basket', sku:'PH-002', v:'Natural', cost:320, price:800, stock:84, ch:['Shopee'], st:'Active', g:'#8c6141,#cdac85' },
  { n:'Ceramic Mug', sku:'PH-003', v:'Ivory', cost:120, price:300, stock:110, ch:['TikTok Shop'], st:'Active', g:'#a68e72,#777452' },
  { n: 'Vitamin C Serum', sku: 'SKU-101', v: '30 ml', cost: 180, price: 690, stock: 236, ch: ['TikTok Shop', 'Shopee', 'Lazada', 'Messenger'], st: 'Active', g: '#ffb36a,#ff6a88' },
  { n: 'Hydra Cream 50g', sku: 'SKU-117', v: '50 g', cost: 210, price: 790, stock: 29, ch: ['TikTok Shop', 'Shopee', 'Messenger'], st: 'Active', g: '#8b7bff,#4de0ff' },
  { n: 'Glow Toner', sku: 'SKU-122', v: '100 ml', cost: 150, price: 480, stock: 88, ch: ['Shopee', 'Lazada'], st: 'Active', g: '#3ddc97,#4de0ff' },
  { n: 'Lip Tint Duo', sku: 'SKU-130', v: 'Rose, Coral', cost: 120, price: 350, stock: 0, ch: ['TikTok Shop', 'Shopee'], st: 'Active', g: '#ff6b81,#ffb547' },
  { n: 'Sunscreen SPF 50', sku: 'SKU-140', v: '50 ml', cost: 170, price: 599, stock: 0, ch: [], st: 'Draft', g: '#ffd36a,#ff9f6a' }
];
let pf = 'all';
function drawCatalog() {
  const list = CAT.filter(p => pf === 'all' || p.st === pf || (pf === 'low' && p.st === 'Active' && p.stock < 50));
  $('#catalog').innerHTML = list.map(p => { const i = CAT.indexOf(p), m = (p.price - p.cost) / p.price * 100; return `<tr><td><div class="row"><span class="logo-sq" style="background:linear-gradient(140deg,${p.g})">${p.n[0]}</span><b style="font-weight:500">${esc(p.n)}</b></div></td><td class="mu">${p.sku}<br><small>${esc(p.v)}</small></td><td class="r">${peso(p.cost)}</td><td class="r">${peso(p.price)}</td><td class="r">${m.toFixed(0)}%</td><td>${p.ch.length ? p.ch.map(c => `<span class="chip" style="margin:1px">${c}</span>`).join('') : '<span class="mu">Not listed</span>'}</td><td class="r ${p.stock === 0 && p.st === 'Active' ? 'bad' : p.stock < 50 && p.st === 'Active' ? 'codc' : ''}">${p.stock}</td><td><span class="chip ${p.st === 'Active' ? 'v' : ''}">${p.st}</span></td><td class="r"><button class="btn sm ghost" data-edit="${i}">Edit</button></td></tr>`; }).join('') || '<tr><td colspan="9" class="mu" style="text-align:center;padding:24px">No products here.</td></tr>';
}
$$('#pfilter .tab').forEach(b => b.onclick = () => { pf = b.dataset.pf; $$('#pfilter .tab').forEach(x => x.classList.toggle('on', x === b)); drawCatalog(); });
const ALLCH = ['TikTok Shop', 'Shopee', 'Lazada', 'Shopify', 'Messenger'];
function productForm(p) {
  const isNew = !p; p = p || { n: '', sku: 'SKU-' + (150 + CAT.length), v: '', cost: '', price: '', stock: 0, ch: [], st: 'Draft', g: '#8b7bff,#ff6a88' };
  modal({ title: isNew ? 'Add product' : `Edit ${p.n}`, confirm: isNew ? 'Save product' : 'Save changes',
    body: `<div class="grid g2" style="gap:0 12px"><div><label for="fn">Name</label><input class="inp" id="fn" name="n" required value="${esc(p.n)}"></div><div><label for="fs">SKU</label><input class="inp" id="fs" name="sku" required value="${esc(p.sku)}"></div>
      <div><label for="fv">Variant</label><input class="inp" id="fv" name="v" value="${esc(p.v)}" placeholder="e.g. 30 ml"></div><div><label for="fk">Stock</label><input class="inp" id="fk" name="stock" type="number" min="0" value="${p.stock}"></div>
      <div><label for="fc">Cost per unit (₱)</label><input class="inp" id="fc" name="cost" type="number" min="0" required value="${p.cost}"></div><div><label for="fp">Selling price (₱)</label><input class="inp" id="fp" name="price" type="number" min="1" required value="${p.price}"></div></div>
      <p id="fm" class="mu" style="margin:8px 0 0;font-size:.8rem"></p>
      <label>Sell on</label><div class="row" style="flex-wrap:wrap;gap:12px;font-size:.84rem">${ALLCH.map(c => `<label style="margin:0;display:flex;gap:6px;align-items:center;color:var(--text)"><input type="checkbox" name="ch_${c}" ${p.ch.includes(c) ? 'checked' : ''}>${c}</label>`).join('')}</div>
      <label for="fd">Description</label><textarea class="inp" id="fd" name="d" rows="3" placeholder="Write one, or let AI draft it"></textarea>
      <button type="button" class="btn sm" id="fai" style="margin-top:8px">${ic('wand')}Write with AI</button>`,
    onConfirm: d => { Object.assign(p, { d:d.d, n: d.n, sku: d.sku, v: d.v, cost: +d.cost, price: +d.price, stock: +d.stock, ch: ALLCH.filter(c => d['ch_' + c]) }); if (isNew) CAT.push(p); drawCatalog(); document.dispatchEvent(new Event('nx:changed')); toast(isNew ? `Added ${p.n}` : `Saved ${p.n}. Changes sent to ${p.ch.length} channels.`); } });
  const upd = () => { const c = +$('#fc').value, pr = +$('#fp').value; $('#fm').textContent = pr ? `Margin before fees and ads: ${peso(pr - c)} per unit (${((pr - c) / pr * 100).toFixed(0)}%)` : ''; };
  $('#fd').value=p.d||'';
  $('#fc').oninput = $('#fp').oninput = upd; upd();
  $('#fai').onclick = () => { const n = $('#fn').value || 'this product'; if(CAT.indexOf(p)>=0 && CAT.indexOf(p)<3){$('#fd').value=n+' · '+['Soft sage linen for a relaxed table setting.','Natural woven storage for shelves and side tables.','A glazed ivory mug for everyday coffee or tea.'][CAT.indexOf(p)];return} $('#fd').value = `${n} — lightweight, fast-absorbing and made for humid Philippine weather. Dermatologist-tested and gentle enough for daily use. Free shipping on orders over ₱1,500; COD available nationwide.`; toast('Draft written. Edit it before saving.'); };
}
document.addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) productForm(CAT[b.dataset.edit]); });
function syncAll() { toast('Syncing products to TikTok Shop, Shopee and Lazada…'); setTimeout(() => AI.add({ agent: 'Store Sync', status: 'done', text: 'Synced 4 active products to TikTok Shop, Shopee and Lazada. Lip Tint Duo was marked out of stock on all 3.' }, true), 1200); }

/* ---------- 3. orders and inventory ---------- */
const ORD = [
  ['NX-10492', 'Dec 12', 'Jessa M.', 'Messenger', 1380, 'COD', 'Confirmed', null, 'Flash Express'],
  ['NX-10491', 'Dec 12', 'Ramon D.', 'TikTok Shop', 790, 'COD', 'Packed', null, 'J&T Express'],
  ['NX-10488', 'Dec 11', 'Ella G.', 'Shopee', 1380, 'COD', 'Delivered', 312, 'J&T Express'],
  ['NX-10487', 'Dec 11', 'Liza P.', 'Messenger', 1580, 'Prepaid', 'In transit', 268, 'Flash Express'],
  ['NX-10486', 'Dec 10', 'Mark S.', 'TikTok Shop', 690, 'COD', 'Returned', -146, 'J&T Express'],
  ['NX-10485', 'Dec 10', 'Nico F.', 'Shopee', 1170, 'COD', 'In transit', 221, 'J&T Express'],
  ['NX-10484', 'Dec 10', 'Pia R.', 'Lazada', 1580, 'Prepaid', 'Delivered', 405, 'LBC'],
  ['NX-10483', 'Dec 9', 'Joel A.', 'Instagram', 830, 'COD', 'Delivered', 198, 'Flash Express']
];
const STEPS = ['Ordered', 'Confirmed', 'Packed', 'Shipped', 'Out for delivery', 'Delivered'];
let of = 'all';
function drawOrders() {
  const list = ORD.filter(o => of === 'all' || o[5] === of || o[6] === of);
  $('#orders').innerHTML = list.map(o => `<tr style="cursor:pointer" data-ord="${o[0]}" tabindex="0"><td><b style="font-weight:500">${o[0]}</b></td><td class="mu">${o[1]}</td><td>${o[2]}</td><td class="mu">${o[3]}</td><td class="r">${peso(o[4])}</td><td>${o[5] === 'COD' ? '<span class="chip e">COD</span>' : '<span class="chip">Prepaid</span>'}</td><td><span class="chip ${o[6] === 'Delivered' ? 'v' : o[6] === 'Returned' ? 'b' : ''}">${o[6]}</span></td><td class="r ${o[7] == null ? 'mu' : o[7] < 0 ? 'bad' : 'good'}">${o[7] == null ? 'pending' : (o[7] < 0 ? '−' : '') + peso(Math.abs(o[7]))}</td></tr>`).join('');
}
$$('#ofilter .tab').forEach(b => b.onclick = () => { of = b.dataset.of; $$('#ofilter .tab').forEach(x => x.classList.toggle('on', x === b)); drawOrders(); });
function openOrder(id) {
  const o = ORD.find(x => x[0] === id), ret = o[6] === 'Returned';
  const reached = { Confirmed: 1, Packed: 2, 'In transit': 3, Delivered: 5, Returned: 4 }[o[6]];
  const steps = ret ? [...STEPS.slice(0, 5), 'Refused at the door', 'Returned to sender'] : STEPS;
  const tl = steps.map((s, i) => `<li class="${ret && i >= 5 ? 'bad' : i <= reached ? 'ok' : ''}">${s}<small>${i <= reached || (ret && i >= 5) ? `Dec ${10 + Math.min(i, 2)}, ${8 + i}:${i % 2 ? '15' : '40'} ${i < 4 ? 'AM' : 'PM'}` : 'waiting'}</small></li>`).join('');
  modal({ title: `${o[0]} · ${o[2]}`, confirm: 'Message customer', text: `${o[3]} · ${peso(o[4])} ${o[5]} · ${o[8]}, tracking ${o[8].slice(0, 3).toUpperCase()}${o[0].slice(3)}PH`, body: `<ul class="timeline">${tl}</ul>${o[7] != null ? `<p style="margin:6px 0 0;font-size:.84rem">Profit on this order: <b class="${o[7] < 0 ? 'bad' : 'good'}">${o[7] < 0 ? '−' : ''}${peso(Math.abs(o[7]))}</b></p>` : ''}`, onConfirm: () => toast(`Opened chat with ${o[2]} on ${o[3]}`) });
}
document.addEventListener('click', e => { const r = e.target.closest('[data-ord]'); if (r) openOrder(r.dataset.ord); });
document.addEventListener('keydown', e => { const r = e.target.closest && e.target.closest('[data-ord]'); if (r && e.key === 'Enter') openOrder(r.dataset.ord); });
$('#moves').innerHTML = [['Today 9:12', 'Hydra Cream 50g', -2, 'Packed NX-10489', 'Maria'], ['Today 8:50', 'Vitamin C Serum', -1, 'Packed NX-10490', 'Maria'], ['Yesterday', 'Vitamin C Serum', +1, 'Return checked: resellable', 'Paolo'], ['Dec 10', 'Glow Toner', +120, 'Delivery from PureSkin Manila', 'Paolo'], ['Dec 8', 'Hydra Cream 50g', -3, 'Count correction', 'Maria']].map(m => `<tr><td class="mu">${m[0]}</td><td>${m[1]}</td><td class="r ${m[2] < 0 ? 'bad' : 'good'}">${m[2] > 0 ? '+' : ''}${m[2]}</td><td class="mu">${m[3]}</td><td>${m[4]}</td></tr>`).join('');
$('#reorders').innerHTML = [['Linen Runner','80 units from Pulo Textiles',22400,'3 days of stock left'],['Hydra Cream 50g', '120 units from PureSkin Manila', 25200, 'Runs out in ~6 days'], ['Lip Tint Duo', '200 units from ColorPop OEM', 24000, 'Out of stock since Dec 9']].map((r, i) => `<div class="sig" style="display:block;padding:10px 0;border-bottom:1px solid var(--line)"><b style="font-weight:500">${r[0]}</b><div class="mu" style="font-size:.78rem">${r[3]} · ${r[1]} · ${peso(r[2])}</div><button class="btn sm ok" style="margin-top:8px" data-po="${i}">Create purchase order</button></div>`).join('');
document.addEventListener('click', e => { const b = e.target.closest('[data-po]'); if (b) { b.disabled = true; b.textContent = 'Purchase order sent'; toast('Purchase order emailed to the supplier'); } });

/* ---------- 4. expenses ---------- */
const EXP = [['Staff salaries', 45000, 'Monthly'], ['Rent and storage', 8000, 'Monthly'], ['Packaging', 12000, 'Monthly'], ['Software (incl. Verity)', 6500, 'Monthly']];
function drawExp() { $('#exp').innerHTML = EXP.map(x => `<tr><td>${esc(x[0])}</td><td class="mu">${x[2]}</td><td class="r">${peso(x[1])}</td></tr>`).join('') + `<tr><td><b>Total</b></td><td></td><td class="r"><b>${peso(EXP.reduce((s, x) => s + x[1], 0))}</b></td></tr>`; }
function addExpense() { modal({ title: 'Add an expense', confirm: 'Add expense', body: `<label for="en">What is it for?</label><input class="inp" id="en" name="n" required placeholder="e.g. Photoshoot"><label for="ea">Amount (₱)</label><input class="inp" id="ea" name="a" type="number" min="1" required><label for="ef">How often</label><select class="inp" id="ef" name="f"><option>Monthly</option><option>One time</option><option>Weekly</option></select>`, onConfirm: d => { EXP.push([d.n, +d.a, d.f]); drawExp(); toast(`Added ${d.n}. Profit reports now include it.`); } }); }
$('#fees').innerHTML = [['Shopee', 6180, '10.5% of Shopee sales'], ['TikTok Shop', 3790, '9.9% of TikTok sales'], ['Lazada', 630, '8.9% of Lazada sales']].map(f => `<div class="pl">${f[0]}<span class="mu" style="font-size:.78rem">${f[2]}</span><b>${peso(f[1])}</b></div>`).join('') + `<div class="pl total">Platform fees this week<b>${peso(10600)}</b></div>`;

/* ---------- 5. reports ---------- */
const WK = [['Oct 20', 98400, 21900], ['Oct 27', 104200, 23800], ['Nov 3', 111800, 25100], ['Nov 10', 109300, 22400], ['Nov 17', 118600, 27300], ['Nov 24', 126400, 29800], ['Dec 1', 133700, 30750], ['Dec 8', 126400, 31600]];
function drawTrend() {
  const W = 720, H = 220, L = 56, R = 20, T = 14, B = 30, max = 160000, x = i => L + i * (W - L - R) / (WK.length - 1), y = v => T + (1 - v / max) * (H - T - B);
  const line = k => WK.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(w[k]).toFixed(1)}`).join('');
  const grid = [0, 40000, 80000, 120000, 160000].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--dim)">₱${v / 1000}k</text>`).join('');
  const xl = WK.map((w, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--dim)">${w[0]}</text>`).join('');
  const last = WK.at(-1), n = WK.length - 1;
  $('#trend').innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Sales and net profit rose for 8 weeks">${grid}${xl}<path d="${line(1)}" fill="none" stroke="var(--brand)" stroke-width="2.5"/><path d="${line(2)}" fill="none" stroke="var(--good)" stroke-width="2.5"/>${WK.map((w, i) => `<circle cx="${x(i)}" cy="${y(w[1])}" r="3.5" fill="var(--brand)"><title>${w[0]}: sales ${peso(w[1])}</title></circle><circle cx="${x(i)}" cy="${y(w[2])}" r="3.5" fill="var(--good)"><title>${w[0]}: profit ${peso(w[2])}</title></circle>`).join('')}<text x="${x(n) - 6}" y="${y(last[1]) - 10}" text-anchor="end" font-size="12" fill="var(--text)">${peso(last[1])}</text><text x="${x(n) - 6}" y="${y(last[2]) - 10}" text-anchor="end" font-size="12" fill="var(--good)">${peso(last[2])}</text></svg>`;
}
const CHS = [['Shopee', 51800], ['TikTok Shop', 34130], ['Messenger', 22750], ['Instagram', 11360], ['Lazada', 6360]];
$('#channels').innerHTML = CHS.map(c => `<div class="plan-row" style="display:grid;grid-template-columns:110px 1fr 90px;gap:12px;align-items:center;padding:8px 0;font-size:.86rem"><span>${c[0]}</span><div class="bar" style="height:10px"><i style="width:${c[1] / CHS[0][1] * 100}%;background:var(--brand)"></i></div><span style="text-align:right">${peso(c[1])}</span></div>`).join('');
const SUMS = [
  '<p>Sales grew for the third week in a row to <b>₱126,400</b>, and net profit rose faster, to <b>₱31,600</b> (25% of sales).</p><p style="margin-top:8px">Most of the gain came from <b>Vitamin C Serum</b> on Shopee. The one weak spot is returns: refusals in Cavite and Laguna cost ₱8,480 this week. Turning on COD confirmation for those areas is the quickest fix.</p>',
  '<p>A strong week: <b>₱31,600</b> net profit on <b>₱126,400</b> sales, up from ₱28,000.</p><p style="margin-top:8px">Watch two things next week: Hydra Cream stock runs out in about 6 days, and the Ceramic Mug – Broad campaign is still below break-even. Both have suggested actions waiting in the AI feed.</p>'];
let sumI = 0; const regen = () => { sumI = 1 - sumI; $('#summary').innerHTML = SUMS[sumI]; toast('Summary rewritten'); };

/* ---------- 6. customer service ---------- */
const CHANS = [['Messenger', '#64a8ff', 'Pulo Home PH page', true], ['Instagram', '#ffb547', '@pulo.demo', true], ['TikTok', '#ff5c8a', 'TikTok Shop chat', true], ['Shopee chat', '#ff7a45', 'Not offered by Shopee yet', null]];
function drawChans() { $('#chanlist').innerHTML = CHANS.map((c, i) => `<div class="check"><span class="logo-sq" style="background:${c[1]}">${c[0][0]}</span><div>${c[0]}<small>${c[2]}</small></div>${c[3] === null ? '<span class="chip" style="margin-left:auto">Coming later</span>' : `<span class="chip ${c[3] ? 'v' : ''}" style="margin-left:auto">${c[3] ? 'Connected' : 'Off'}</span><button class="btn sm ghost" data-chan="${i}">${c[3] ? 'Disconnect' : 'Connect'}</button>`}</div>`).join(''); }
document.addEventListener('click', e => { const b = e.target.closest('[data-chan]'); if (!b) return; const c = CHANS[b.dataset.chan]; c[3] = !c[3]; drawChans(); toast(`${c[0]} ${c[3] ? 'connected' : 'disconnected'}`); });
const RULES = ['Skin reactions or health complaints', 'Refund and return requests', 'Order changes after confirmation', 'Angry or abusive messages', 'Anything the AI is not sure about'];
function drawRules() { $('#handoff').innerHTML = RULES.map((r, i) => `<div class="check">${esc(r)}<button class="btn sm ghost" style="margin-left:auto" data-rule="${i}" aria-label="Remove rule">${ic('x')}</button></div>`).join(''); }
document.addEventListener('click', e => { const b = e.target.closest('[data-rule]'); if (b) { const r = RULES.splice(b.dataset.rule, 1)[0]; drawRules(); toast(`Removed: ${r}`); } });
function addRule() { modal({ title: 'Always hand to a person when…', confirm: 'Add rule', body: '<input class="inp" name="r" required placeholder="e.g. Bulk orders over 20 pieces" aria-label="Rule">', onConfirm: d => { RULES.push(d.r); drawRules(); toast('Rule added'); } }); }
function botReply(q) {
  const s = q.toLowerCase();
  if (/rash|rashes|kati|allergy|reklamo|refund/.test(s)) return [null, 'Handed to staff: health complaint. The customer is told a person will reply within 15 minutes.'];
  if (/stock|available/.test(s)) return /lip/.test(s) ? ['Out of stock po ang Lip Tint Duo ngayon, restock sa Dec 18. Gusto niyo po ba ma-notify?'] : ['Available po! May 236 pcs pa ng Vitamin C Serum.'];
  if (/magkano|price|how much|presyo/.test(s)) return ['Ang Vitamin C Serum po ay ₱690 (30 ml). Free shipping sa orders over ₱1,500, at may COD po. Ilang piraso po?'];
  if (/deliver|days|cebu|davao|ship/.test(s)) return ['3 to 5 days po sa Visayas at Mindanao, 1 to 3 days sa Metro Manila. May COD po nationwide.'];
  return [null, 'Not sure, so the AI handed it to staff with a summary.'];
}
function ask(q) { const [a, sys] = botReply(q); $('#botlog').innerHTML += `<div class="bub" style="align-self:flex-start;max-width:85%;padding:8px 12px;border-radius:12px;background:var(--panel2)">${esc(q)}</div>` + (a ? `<div style="align-self:flex-end;max-width:85%;padding:8px 12px;border-radius:12px;background:rgba(139,123,255,.14);border:1px solid rgba(139,123,255,.3)"><small style="display:block;font-size:.68rem;color:#5148a6">Verity AI</small>${esc(a)}</div>` : '') + (sys ? `<div class="mu" style="align-self:center;font-size:.76rem">${esc(sys)}</div>` : ''); }
$('#botform').onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) { ask(q); e.target.reset(); } };
document.addEventListener('click', e => { const b = e.target.closest('[data-ask]'); if (b) ask(b.dataset.ask); });

/* ---------- 7. creative studio ---------- */
const GEN = {
  'Video hooks': p => [`"Hindi ko in-expect na ganito kabilis mag-glow ang skin ko…" (show before/after with ${p})`, `"Stop scrolling kung oily ka pero dry din sa cheeks." Cut to ${p} texture close-up`, `"₱${p.includes('Cream') ? 790 : 690} lang pero pang-derma ang results?" Unbox ${p} in 3 seconds`],
  'Video script': p => [`0–3s: Hook, mirror selfie, dull skin.\n3–10s: Apply ${p}, show texture.\n10–20s: Day 7 result, natural light.\n20–25s: "COD available, free shipping over ₱1,500." Tap Shop now.`, `0–3s: "3 mistakes sa morning skincare mo."\n3–15s: Mistake 3 is skipping ${p}.\n15–25s: How to use, 2 drops.\n25–30s: Offer and Shop now.`, `0–5s: Customer review read aloud.\n5–20s: Routine with ${p}.\n20–30s: Price, COD, link.`],
  'Captions': p => [`Glow na pang-araw-araw, hindi lang pang-event ✨ ${p}, COD nationwide. Order na!`, `Humid weather, happy skin. ${p} absorbs in seconds, walang lagkit.`, `Your 30-second routine starts with ${p}. Free shipping over ₱1,500 🚚`],
  'Image ideas': p => [`${p} on wet stone with water droplets, morning light, text "Glow in 7 days"`, `Flat lay: ${p} with calamansi slices and a white towel, price badge top right`, `Split image: before and after cheek close-up, ${p} bottle in the middle`]
};
const LIB = [{ t: 'Video hooks', p: 'Vitamin C Serum', x: '"Akala ko scam, pero…" honest review hook', perf: 'CTR 3.4% · best this month' }, { t: 'Captions', p: 'Hydra Cream 50g', x: 'Tulog ka na, nagwo-work pa rin ang Hydra Cream mo 😴', perf: 'CTR 2.1%' }];
function drawLib() { $('#libcount').textContent = LIB.length + ' saved'; $('#library').innerHTML = LIB.map((l, i) => `<div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="row" style="gap:6px"><span class="chip">${l.t}</span><span class="mu" style="font-size:.76rem">${l.p}</span></div><p style="font-size:.84rem;margin:6px 0 2px;white-space:pre-line">${esc(l.x)}</p><small class="${l.perf ? 'good' : 'mu'}" style="font-size:.74rem">${l.perf || 'Not used in an ad yet'}</small></div>`).join(''); }
$('#genform').onsubmit = e => {
  e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const out = GEN[d.t](d.p);
  $('#gens').innerHTML = `<div class="panel"><div class="row"><span class="typing"><i></i><i></i><i></i></span><span class="mu">Writing ${d.t.toLowerCase()} for ${d.p}…</span></div></div>`;
  setTimeout(() => { $('#gens').innerHTML = `<div class="stack">${out.map((x, i) => `<div class="panel"><div class="row"><span class="chip bot">Option ${i + 1}</span><span class="mu" style="font-size:.76rem">${d.t} · ${d.l}</span><div class="spacer"></div><button class="btn sm ghost" data-copy="${i}">Copy</button><button class="btn sm ok" data-save="${i}">Save to library</button></div><p style="margin-top:10px;font-size:.88rem;white-space:pre-line">${esc(x)}</p></div>`).join('')}</div>`; window._gen = { d, out }; }, 1100);
};
document.addEventListener('click', e => {
  const s = e.target.closest('[data-save]'); if (s) { const g = window._gen; LIB.unshift({ t: g.d.t, p: g.d.p, x: g.out[s.dataset.save] }); drawLib(); s.disabled = true; s.textContent = 'Saved'; toast('Saved to library'); }
  const c = e.target.closest('[data-copy]'); if (c) { navigator.clipboard && navigator.clipboard.writeText(window._gen.out[c.dataset.copy]).catch(() => {}); toast('Copied'); }
});

/* ---------- 8. product research ---------- */
const OPPS = [['Niacinamide serum', [3, 4, 4, 5, 6, 7, 8, 9], '₱299–₱599', 95, 'High'], ['Sunscreen stick SPF 50', [4, 4, 5, 5, 6, 6, 7, 8], '₱349–₱699', 140, 'High'], ['Lip and cheek tint', [7, 7, 6, 7, 6, 6, 6, 5], '₱199–₱399', 55, 'Medium'], ['Hair growth serum', [2, 2, 3, 3, 3, 4, 4, 4], '₱399–₱899', 160, 'Medium'], ['Collagen drink', [6, 5, 5, 4, 4, 4, 3, 3], '₱499–₱1,299', 380, 'Low']];
const spark = a => { const m = Math.max(...a); return `<svg viewBox="0 0 80 24" width="80" height="24" role="img" aria-label="${a.at(-1) >= a[0] ? 'Rising' : 'Falling'} demand" style="stroke:${a.at(-1) >= a[0] ? 'var(--good)' : 'var(--bad)'};stroke-width:2;fill:none"><path d="${a.map((v, i) => `${i ? 'L' : 'M'}${i * 11 + 2} ${22 - v / m * 18}`).join('')}"/></svg>`; };
const mid = r => { const n = r.replace(/[₱,]/g, '').split('–').map(Number); return (n[0] + n[1]) / 2; };
$('#opps').innerHTML = OPPS.map((o, i) => { const price = Math.round(mid(o[2]) / 10) * 10 - 1; return `<tr><td><b style="font-weight:500">${o[0]}</b></td><td>${spark(o[1])}</td><td class="mu">${o[2]}</td><td class="r">${peso(o[3])}</td><td class="r">${Math.round((price - o[3]) / price * 100)}%</td><td><span class="chip ${o[4] === 'High' ? 'v' : o[4] === 'Medium' ? 'e' : ''}">${o[4]}</span></td><td class="r"><button class="btn sm" data-opp="${i}">Analyze</button></td></tr>`; }).join('');
document.addEventListener('click', e => { const b = e.target.closest('[data-opp]'); if (!b) return; const o = OPPS[b.dataset.opp], price = Math.round(mid(o[2]) / 10) * 10 - 1;
  modal({ title: o[0], confirm: 'Add to watchlist', text: `Demand is ${o[1].at(-1) > o[1][0] ? 'rising' : 'falling'} over 8 weeks. Competitors sell at ${o[2]}.`, body: `<div class="pl">Suggested price<b>${peso(price)}</b></div><div class="pl">Estimated supplier cost<b>${peso(o[3])}</b></div><div class="pl">Margin before fees and ads<b class="good">${peso(price - o[3])}</b></div><div class="pl">Fits your store<b>${o[4] === 'Low' ? 'Weak: different buyers' : 'Yes: same buyers as Vitamin C Serum'}</b></div>`, onConfirm: () => toast(`${o[0]} added to watchlist`) }); });
$('#comp').innerHTML = [['Vitamin C Serum', 690, 649, 'Dropped ₱40 this week', 'bad'], ['Hydra Cream 50g', 790, 820, 'No change', 'mu'], ['Glow Toner', 480, 455, 'Dropped ₱25', 'bad'], ['Lip Tint Duo', 350, 299, 'No change', 'mu']].map(c => `<tr><td>${c[0]}</td><td class="r">${peso(c[1])}</td><td class="r">${peso(c[2])}</td><td class="${c[4]}" style="font-size:.8rem">${c[3]}</td></tr>`).join('');
const SUP = [['GlowLab Supply', 'Vitamin C Serum', 180, '7 days'], ['PureSkin Manila', 'Hydra Cream 50g', 210, '4 days'], ['ColorPop OEM', 'Lip Tint Duo', 120, '14 days']];
function drawSup() { $('#suppliers').innerHTML = SUP.map((s, i) => `<tr><td>${esc(s[0])}</td><td class="mu">${esc(s[1])}</td><td class="r">${peso(s[2])}</td><td class="mu">${esc(s[3])}</td><td class="r"><button class="btn sm ghost" data-quote="${i}">Request quote</button></td></tr>`).join(''); }
document.addEventListener('click', e => { const b = e.target.closest('[data-quote]'); if (b) { b.disabled = true; b.textContent = 'Requested'; toast(`Quote request sent to ${SUP[b.dataset.quote][0]}`); } });
function addSupplier() { modal({ title: 'Add supplier', confirm: 'Add supplier', body: `<label for="sn">Supplier name</label><input class="inp" id="sn" name="n" required><label for="sp">Product</label><input class="inp" id="sp" name="p" required><label for="sc">Unit cost (₱)</label><input class="inp" id="sc" name="c" type="number" min="1" required><label for="sl">Lead time</label><input class="inp" id="sl" name="l" placeholder="e.g. 10 days">`, onConfirm: d => { SUP.push([d.n, d.p, +d.c, d.l || '—']); drawSup(); toast(`Added ${d.n}`); } }); }

/* ---------- 9. integrations and billing ---------- */
const INTS = [
  ['stores', 'TikTok Shop', '#ff5c8a', 'Orders, products, payouts', 'on', 'Synced 4 min ago'], ['stores', 'Shopee', '#ff7a45', 'Orders, products, payouts, ads', 'on', 'Synced 12 min ago'],
  ['stores', 'Lazada', '#5c6bff', 'Orders, products, payouts', 'off', ''], ['stores', 'Shopify', '#3ddc97', 'Your own website orders', 'off', ''],
  ['other', 'Meta Ads', '#64a8ff', 'Facebook and Instagram ad spend', 'on', 'Synced 1 h ago'], ['other', 'TikTok Ads', '#ff5c8a', 'Ad spend and results', 'on', 'Synced 1 h ago'],
  ['other', 'J&T Express', '#ff6b81', 'Delivery status and COD remittance', 'on', 'Synced 30 min ago'], ['other', 'Flash Express', '#ffd36a', 'Delivery status and COD remittance', 'on', 'Synced 30 min ago'],
  ['other', 'LBC', '#ff6b81', 'CSV upload for now', 'csv', 'Last upload Dec 9'], ['other', 'GCash and Maya', '#4de0ff', 'Prepaid payment records', 'soon', '']
];
function drawInts() {
  const tile = (x, i) => `<div class="tile"><div class="row"><span class="logo-sq" style="background:${x[2]}">${x[1][0]}</span><b>${x[1]}</b></div><p>${x[3]}${x[5] ? `<br><span class="dim">${x[5]}</span>` : ''}</p><div class="row">${x[4] === 'on' ? '<span class="chip v">Connected</span><div class="spacer"></div><button class="btn sm ghost" data-int="' + i + '">Disconnect</button>' : x[4] === 'csv' ? '<span class="chip e">CSV only</span>' : x[4] === 'soon' ? '<span class="chip">Coming soon</span>' : `<button class="btn sm pri" data-int="${i}">Connect</button>`}</div></div>`;
  $('#int-stores').innerHTML = INTS.map((x, i) => x[0] === 'stores' ? tile(x, i) : '').join('');
  $('#int-other').innerHTML = INTS.map((x, i) => x[0] === 'other' ? tile(x, i) : '').join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-int]'); if (!b) return; const x = INTS[b.dataset.int];
  if (x[4] === 'on') return modal({ title: `Disconnect ${x[1]}?`, text: 'New data stops coming in. Everything already imported stays.', confirm: 'Disconnect', danger: true, onConfirm: () => { x[4] = 'off'; x[5] = ''; drawInts(); toast(`${x[1]} disconnected`); } });
  modal({ title: `Connect ${x[1]}`, text: `You will log in to ${x[1]} and allow Verity to read ${x[3].toLowerCase()}. Verity never changes your store without your approval.`, confirm: `Log in to ${x[1]}`, onConfirm: () => { x[4] = 'on'; x[5] = 'Importing the last 90 days…'; drawInts(); toast(`${x[1]} connected`); setTimeout(() => { x[5] = 'Synced just now'; drawInts(); AI.add({ agent: 'Store Sync', status: 'done', text: `Imported 90 days of data from <b>${x[1]}</b>. Profit reports now include it.` }, true); }, 2500); } }); });
const PLANS = [['Starter', 1499, ['Up to 300 orders a month', '2 channels, 2 users', 'Profit per order', 'Monthly AI report', 'Chat support, 1 business day']], ['Growth', 3999, ['Up to 1,500 orders a month', '5 channels, 5 users with roles', 'Profit per product, ad and courier', 'Weekly AI reports and alerts', 'Chat support, within 4 hours']], ['Professional', 7999, ['Up to 5,000 orders a month', 'Unlimited channels, 15 users', 'Several brands and stores', 'Daily AI reports and approvals', 'Priority support and monthly review']]];
let myPlan = 'Growth';
function drawBilling() {
  $('#usage').innerHTML = [['Orders', 1180, 1500], ['Team members', 4, 5], ['Connected channels', 3, 5]].map(u => `<div class="meter"><div class="row"><span>${u[0]}</span><span class="mu">${u[1].toLocaleString()} of ${u[2].toLocaleString()}</span></div><div class="bar"><i style="width:${u[1] / u[2] * 100}%;background:${u[1] / u[2] > .85 ? 'var(--cod)' : 'var(--brand)'}"></i></div></div>`).join('') + '<p class="mu" style="font-size:.78rem">At this pace you will reach 1,500 orders around Dec 27.</p>';
  $('#invoices').innerHTML = ['Dec 5', 'Nov 5', 'Oct 5'].map(d => `<div class="pl">${d}<span class="chip v">Paid</span><b>${peso(3999)}</b></div>`).join('');
  $('#plancards').innerHTML = PLANS.map(p => `<div class="panel" style="${p[0] === myPlan ? 'border-color:var(--brand)' : ''}"><div class="row"><h2 style="font-size:1rem;font-weight:600">${p[0]}</h2>${p[0] === myPlan ? '<span class="chip bot">Your plan</span>' : ''}</div><div style="font-size:1.6rem;font-weight:600;margin:8px 0">${peso(p[1])}<span class="mu" style="font-size:.85rem;font-weight:400"> / month</span></div><ul style="list-style:none;font-size:.84rem;display:grid;gap:6px;margin-bottom:16px">${p[2].map(f => `<li class="row" style="gap:8px;align-items:flex-start"><span class="good">${ic('check')}</span>${f}</li>`).join('')}</ul>${p[0] === myPlan ? '<button class="btn" disabled style="width:100%;justify-content:center">Current plan</button>' : `<button class="btn ${p[1] > 3999 ? 'pri' : ''}" style="width:100%;justify-content:center" data-plan="${p[0]}">${p[1] > PLANS.find(x => x[0] === myPlan)[1] ? 'Upgrade' : 'Switch'} to ${p[0]}</button>`}</div>`).join('') + '<p class="mu" style="font-size:.78rem;grid-column:1/-1">Enterprise: custom limits, API access and a dedicated contact. Talk to us.</p>';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (!b) return; const p = PLANS.find(x => x[0] === b.dataset.plan); modal({ title: `Switch to ${p[0]}?`, text: `${peso(p[1])} a month, starting on your next billing date (Jan 5). Your data stays exactly as it is.`, confirm: `Switch to ${p[0]}`, onConfirm: () => { myPlan = p[0]; drawBilling(); $('.nav-foot small').textContent = `Owner · ${p[0]} plan`; toast(`You are now on ${p[0]}`); } }); });

drawCatalog(); drawOrders(); drawExp(); drawTrend(); $('#summary').innerHTML = SUMS[0]; drawChans(); drawRules(); drawLib(); drawSup(); drawInts(); drawBilling();

paintIcons(); drawHero(); drawAds(); drawTeam(); drawImports();
/* ===== admin v2 additions ===== */
document.body.dataset.page = 'admin';
setupRail(['Customer Service', 'Ads Analyst', 'Financial Analyst', 'Inventory Monitor', 'Ops Monitor', 'Trend Scout', 'Risk Checker', 'Fee Watcher', 'Cash Planner', 'Creative Assistant', 'Live Assistant']);
$('.rail-h small').textContent = '11 AI helpers watching your store';
syncPill(() => go('integrations'));
AI.items.forEach(i => {
  if (/Pause <b>Ceramic Mug/.test(i.text)) i.impact = 'Saves about ₱620 a week';
  if (/Hydra Cream 50g<\/b> will run out/.test(i.text)) { i.impact = 'Avoids 6 days with no stock'; i.impactWarn = true; }
  if (/Answered 46 chats/.test(i.text)) i.undo = true;
});

/* ---- today strip ---- */
const NOW = [
  ['Customer Service', 'Answering 3 chats now'], ['Ads Analyst', 'Waiting for your OK on 1 ad'], ['Trend Scout', 'Found 2 new trends today'],
  ['Risk Checker', 'Checked 14 COD orders'], ['Inventory Monitor', 'Watching 4 products'], ['Cash Planner', 'Sees a cash dip on Dec 22']
];
function drawAgentsNow() {
  const el = $('#agents-now'); if (!el) return;
  el.innerHTML = NOW.map(([n, s]) => { const busy = AI.items.some(i => i.agent === n && i.status === 'run'); return `<div class="an">${agAv(n)}<b style="font-weight:500">${n}</b><span class="st">${busy ? 'Working on something new…' : s}</span><i class="${busy ? 'busy' : ''}"></i></div>`; }).join('');
}
$('#today-strip').innerHTML = `
  <div class="panel greet"><div class="row" style="gap:18px"><div class="ring" style="--p:78"><b>78%</b></div><div><div class="mini">Good morning, Kenneth</div><h2>Yesterday you kept <em>₱5,940</em>.</h2><div class="mini" style="margin-top:4px">You are 78% of the way to this week's profit goal of ₱44,000.</div></div></div>
    <div class="wins"><span class="win">Profit up 12% this week</span><span class="win">Returns down to 6%</span><span class="win">46 chats answered overnight</span><span class="win">Shipped on time 6 days in a row</span></div></div>
  <div class="panel"><div class="panel-h" style="margin-bottom:10px"><h2>Your AI team right now</h2><div class="spacer"></div><span class="mini">live</span></div><div class="agents-now" id="agents-now"></div></div>
  <div class="panel"><div class="panel-h" style="margin-bottom:10px"><h2>Daily brief</h2><span class="chip bot">“Kita kahapon”</span></div>
    <div class="phone"><div class="ph-top"><span class="mark">N</span><b id="brief-ch" style="color:var(--text);font-weight:500">Messenger</b><span style="margin-left:auto">8:00 AM</span></div>
      <div class="bubble">Good morning, Kenneth! Yesterday you kept <b class="g">₱5,940</b> from 31 orders.<br><span class="w">Hydra Cream runs out in 6 days.</span><br>2 things need your OK.</div></div>
    <div class="row" style="margin-top:10px;flex-wrap:wrap"><div class="tabs" style="padding:3px"><button class="tab on" data-brief="Messenger">Messenger</button><button class="tab" data-brief="Viber">Viber</button><button class="tab" data-brief="Email">Email</button></div><button class="btn sm ghost" onclick="toast('Test brief sent to your Messenger')">Send test</button></div></div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-brief]'); if (b) { $$('[data-brief]').forEach(x => x.classList.toggle('on', x === b)); $('#brief-ch').textContent = b.dataset.brief; toast(`Daily brief will arrive on ${b.dataset.brief} at 8:00 AM`); } });
drawAgentsNow();

/* ---- trend radar ---- */
let rf = 'all';
function drawRadar() {
  const top = TRENDS[0], c = tcalc(top);
  const list = TRENDS.filter(t => rf === 'all' || (rf === 'fit' && t.fit && ['strong', 'good', 'season'].includes(t.sig)) || (rf === 'rise' && t.up >= 60) || (rf === 'low' && t.comp < 45) || (rf === 'watch' && WATCH.has(t.id)));
  $('#radar').innerHTML = `
    <div class="how">
      <div>${agAv('Trend Scout')}<span><b>People looking</b>How fast searches and views grow on TikTok, Google and Facebook.</span></div>
      <div>${agAv('Financial Analyst')}<span><b>You would keep</b>Profit per order after fees, shipping, returns and ads.</span></div>
      <div>${agAv('Risk Checker')}<span><b>Competition</b>How many Philippine sellers already sell it. Fewer is better.</span></div>
    </div>
    <div class="panel" style="margin-bottom:18px"><div class="feature">${clip(top)}
      <div><div class="row" style="flex-wrap:wrap"><span class="sig-chip sig-strong">Top pick for you this week</span><span class="mini">Updated today, 6:00 AM</span></div>
        <h2 style="font-size:1.7rem;font-weight:600;letter-spacing:-.02em;margin:12px 0 6px">${top.name}</h2>
        <p class="mu" style="max-width:56ch">${top.why}</p>
        <div class="grid g3" style="margin:18px 0;max-width:560px"><div class="kpi"><span>People looking</span><b class="good">+${top.up}%</b><small class="mu">in 8 weeks</small></div><div class="kpi"><span>You would keep</span><b class="good">${peso(c.profit)}</b><small class="mu">per order, estimate</small></div><div class="kpi"><span>Competition</span><b>Low</b><small class="mu">${top.sellers} sellers</small></div></div>
        <div class="row" style="flex-wrap:wrap"><button class="btn pri" data-trend="t1">See full details</button><button class="btn" data-watch="t1">▶ Watch top video</button><button class="btn ghost" data-wl="t1">${WATCH.has('t1') ? '★ Watching' : '☆ Add to watchlist'}</button></div></div></div></div>
    <div class="row" style="margin-bottom:14px;flex-wrap:wrap"><div class="tabs" id="rfilter">${[['all', 'All trends'], ['fit', 'Best for your store'], ['rise', 'Rising fast'], ['low', 'Low competition'], ['watch', `Watchlist <span class="n">${WATCH.size}</span>`]].map(([k, l]) => `<button class="tab ${rf === k ? 'on' : ''}" data-rf="${k}">${l}</button>`).join('')}</div><div class="spacer"></div><span class="mini">Signals, not guarantees · top 10 this week</span></div>
    <div class="tgrid">${list.map(t => trendCard(t)).join('') || '<p class="mu">Nothing here yet. Add trends to your watchlist.</p>'}</div>
    <div class="sec-title">More research tools <span class="mu">competitor prices and suppliers</span></div>`;
}
document.addEventListener('click', e => { const f = e.target.closest('[data-rf]'); if (f) { rf = f.dataset.rf; drawRadar(); } });
function draftFromTrend(id) { const t = TRENDS.find(x => x.id === id); closeSheet(); toast(`Draft product created: ${t.name}`); AI.add({ agent: 'Trend Scout', status: 'done', text: `Created a draft product for <b>${esc(t.name)}</b> with suggested price ${peso(t.price)}. It is not live on any store yet.`, why: 'Drafts stay hidden until you publish them in Products.', undo: true }, true); }
function briefFromTrend(id) { const t = TRENDS.find(x => x.id === id); closeSheet(); go('creative'); toast('Content brief opened in Creative Studio'); AI.add({ agent: 'Creative Assistant', status: 'done', text: `Wrote a content brief for <b>${esc(t.name)}</b>: 3 video ideas and captions, based on the top videos this week.` }, true); }
function quoteFromTrend(id) { const t = TRENDS.find(x => x.id === id); closeSheet(); toast('Quote request sent'); AI.add({ agent: 'Trend Scout', status: 'wait', text: `Quote request ready for <b>${esc(t.sup)}</b>: ${t.moq} pcs of ${esc(t.name)}.`, why: `Estimated cost ${peso(t.moq * t.cost)}. Nothing is paid until you approve the quote.`, acts: [{ k: 'ok', label: 'Send request', cls: 'ok', result: 'Request sent. Replies usually take 1 to 2 days.' }, { k: 'no', label: 'Not now', cls: 'ghost', result: 'Saved for later' }] }, true); }
drawRadar();

/* ---- fee watch (profit) ---- */
$('#feewatch').innerHTML = `<div class="panel-h">${agAv('Fee Watcher')}<h2>Fee watch</h2><span class="mu">we track every platform fee change so your profit stays correct</span></div>
  <div class="ai wait" style="--ag:${ag('Fee Watcher').c};margin-bottom:12px"><div class="ai-head">${agAv('Fee Watcher')}<div><b>New: Shopee adds 12% VAT on ad credits from Nov 1, 2026</b><small>Already counted in your profit</small></div><span class="mode wait">Needs your OK</span></div>
    <p>Your Shopee ads now cost about <b>₱2,900 more a month</b>. Glow Toner on Shopee drops from ₱96 to ₱71 profit per order.</p>
    <span class="impact">Suggested: raise Glow Toner on Shopee from ₱480 to ₱499. Keeps ₱90 per order.</span>
    <div class="acts" id="fee-acts"><button class="btn sm ok" onclick="feeApply(true)">Apply ₱499 on Shopee</button><button class="btn sm ghost" onclick="feeApply(false)">Keep ₱480</button></div></div>
  <table><thead><tr><th>Fee</th><th>Latest change</th><th>Effect on you</th><th></th></tr></thead><tbody>
    <tr><td>Shopee VAT on ad credits</td><td>Nov 1, 2026</td><td class="bad">−₱2,900 a month</td><td><span class="chip v">Counted</span></td></tr>
    <tr><td>TikTok Shop order processing fee</td><td>Dec 1, 2025</td><td class="bad">−₱3 per order</td><td><span class="chip v">Counted</span></td></tr>
    <tr><td>Shopee and Lazada order processing fee</td><td>Sep 3, 2025</td><td class="bad">−₱5 per order</td><td><span class="chip v">Counted</span></td></tr>
  </tbody></table>`;
function feeApply(ok) { $('#fee-acts').innerHTML = `<span class="res good">✓ ${ok ? 'New price ₱499 sent to Shopee. Undo anytime in Products.' : 'Kept at ₱480. Fee Watcher will remind you next month.'}</span>`; toast(ok ? 'Glow Toner is now ₱499 on Shopee' : 'Price kept'); }

/* ---- COD risk (orders) ---- */
const RISKY = [
  { id: 'NX-10492', who: 'Jessa M.', area: 'Bacoor, Cavite', total: 1380, lvl: 'High', why: ['Area returns 14%', 'First order', 'No reply to confirmation'] },
  { id: 'NX-10495', who: 'Mark S.', area: 'Imus, Cavite', total: 690, lvl: 'High', why: ['Refused a parcel on Nov 28', 'Ordered at 2 AM'] },
  { id: 'NX-10496', who: 'Ella G.', area: 'Quezon City', total: 2360, lvl: 'Medium', why: ['First order', 'Large order: 4 items'] }
];
function drawRisk() {
  $('#codrisk').innerHTML = `<div class="panel-h">${agAv('Risk Checker')}<h2>COD risk check</h2><span class="mu">stop returns before you ship</span><div class="spacer"></div><span class="chip v">Saved about ₱4,320 this month</span></div>
    <div class="grid g21" style="gap:18px"><div>${RISKY.map((r, i) => `<div style="padding:12px 0;border-bottom:1px solid var(--line)"><div class="row" style="flex-wrap:wrap"><span class="chip ${r.lvl === 'High' ? 'b' : 'e'}">${r.lvl} risk</span><b style="font-weight:600">${r.id} · ${r.who}</b><span class="mini">${r.area} · COD ${peso(r.total)}</span></div>
      <div class="sources" style="margin:7px 0 9px">${r.why.map(w => `<span class="chip">${w}</span>`).join('')}</div>
      <div class="row" style="flex-wrap:wrap">${r.done ? `<span class="res good">✓ ${r.done}</span>` : `<button class="btn sm ok" data-risk="${i}" data-a="prepay">Ask to prepay by GCash</button><button class="btn sm" data-risk="${i}" data-a="call">Call first</button><button class="btn sm ghost" data-risk="${i}" data-a="ship">Ship anyway</button>`}</div></div>`).join('')}</div>
    <div><div class="mini" style="margin-bottom:4px">Rules for the Risk Checker</div>
      <div class="check">Send a confirmation chat for every COD order<button class="switch on" aria-pressed="true" data-toast="Auto confirmation"></button></div>
      <div class="check">Ask for prepayment after 2 refusals<button class="switch on" aria-pressed="true" data-toast="Prepay rule"></button></div>
      <div class="check">Hold high-risk orders until confirmed<button class="switch" aria-pressed="false" data-toast="Hold rule"></button></div></div></div>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-risk]'); if (!b) return; const r = RISKY[+b.dataset.risk]; r.done = { prepay: 'GCash payment link sent by chat', call: 'Added to Maria’s call list', ship: 'Marked to ship' }[b.dataset.a]; drawRisk(); toast(r.done); });
drawRisk();

/* ---- restock forecast (inventory) ---- */
const FC = [['Linen Runner','#2866a7',18,6,'Dec 20'],['Hydra Cream 50g', '#ffb547', 29, 4.2, 'Dec 18'], ['Lip Tint Duo', '#ff6b81', 0, 0, 'now (out of stock since Dec 9)'], ['Vitamin C Serum', '#9a8bff', 64, 4.1, 'Dec 27'], ['Glow Toner', '#3ddc97', 88, 2.1, 'after Jan 10']];
(function drawForecast() {
  const W = 640, H = 200, days = 21, mx = 90, x = d => 36 + d / days * (W - 50), y = v => H - 24 - Math.max(0, v) / mx * (H - 40);
  const lines = FC.map(([n, c, s, r]) => { let v = s; const pts = []; for (let d = 0; d <= days; d++) { pts.push(`${d ? 'L' : 'M'}${x(d).toFixed(1)} ${y(v).toFixed(1)}`); v -= r * (d >= 3 && d <= 11 ? 1.6 : 1); } return `<path d="${pts.join(' ')}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`; }).join('');
  $('#forecast').innerHTML = `<div class="panel-h">${agAv('Inventory Monitor')}<h2>Restock forecast</h2><span class="mu">next 3 weeks, including the Christmas rush</span></div>
    <div class="grid g21" style="gap:18px"><div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Projected stock for 4 products">
      <rect x="${x(3)}" y="10" width="${x(11) - x(3)}" height="${H - 34}" fill="rgba(255,126,182,.07)"/><text x="${x(3) + 6}" y="24" fill="#ff7eb6" font-size="11">Christmas rush</text>
      <line x1="36" x2="${W - 14}" y1="${y(15)}" y2="${y(15)}" stroke="#5b6176" stroke-dasharray="4 4"/><text x="40" y="${y(15) - 5}" fill="#8a90a6" font-size="10">Reorder point</text>
      ${[0, 7, 14, 21].map(d => `<text x="${x(d)}" y="${H - 6}" fill="#5b6176" font-size="10" text-anchor="middle">${['Today', 'Dec 19', 'Dec 26', 'Jan 2'][d / 7]}</text>`).join('')}${lines}</svg></div>
    <div>${FC.map(([n, c, s, r, out]) => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line);font-size:.84rem"><i style="width:10px;height:10px;border-radius:3px;background:${c}"></i><div style="flex:1"><b style="font-weight:500">${n}</b><div class="mini">Runs out ${out}</div></div>${/Dec 1|now/.test(out) ? `<button class="btn sm ok" onclick="this.outerHTML='<span class=&quot;res good&quot;>✓ PO drafted</span>';toast('Purchase order drafted for ${n}')">Order now</button>` : '<span class="chip v">OK</span>'}</div>`).join('')}</div></div>`;
})();

/* ---- benchmark and BIR export (reports) ---- */
const BM = [['Profit margin', 24, 18, 40, '%', 1], ['Returns to sender', 6, 11, 25, '%', 0], ['Chat reply time', .7, 12, 20, ' min', 0], ['Repeat buyers', 22, 17, 40, '%', 1], ['Ad cost per order', 78, 64, 120, '', 0]];
$('#bench').innerHTML = `<div class="panel-h"><h2>How you compare</h2><span class="mu">vs beauty sellers on Verity · anonymous</span></div>
  ${BM.map(([n, you, avg, max, u, hi]) => { const good = hi ? you >= avg : you <= avg; return `<div class="bench"><span>${n}</span><div class="track"><i class="avg" style="left:${avg / max * 100}%" title="Average ${avg}${u}"></i><i class="you" style="left:${Math.min(98, you / max * 100)}%;background:${good ? 'var(--good)' : 'var(--cod)'}"></i></div><b class="${good ? 'good' : 'codc'}" style="font-weight:600;text-align:right">${u === '' ? peso(you) : you + u}</b></div>`; }).join('')}
  <p class="mini" style="margin-top:10px">Dot is you, line is the average. Your ad cost per order is higher than average. Ads Analyst has 1 suggestion.</p>`;
$('#bir').innerHTML = `<div class="panel-h"><h2>BIR-ready records</h2><span class="mu">for you and your accountant</span></div>
  <div class="row" style="margin-bottom:10px"><select class="inp" style="width:auto" aria-label="Month"><option>November 2026</option><option>October 2026</option><option>Q3 2026</option></select></div>
  <div class="pl"><span>Gross sales</span><b>₱598,400</b></div><div class="pl"><span>Withheld by platforms (1% on half of sales)</span><b>₱2,180</b></div><div class="pl"><span>Recorded expenses</span><b>₱412,700</b></div><div class="pl"><span>Missing receipts</span><b class="codc">3</b></div>
  <div class="row" style="margin-top:12px;flex-wrap:wrap"><button class="btn pri" onclick="toast('Exported for JuanTax')">Export to JuanTax</button><button class="btn" onclick="toast('Exported for Taxumo')">Export to Taxumo</button><button class="btn ghost" onclick="toast('CSV downloaded')">CSV</button></div>
  <p class="mini" style="margin-top:10px">Verity prepares your records. Your accountant or tax app files with the BIR.</p>`;

/* ---- sync health (integrations) ---- */
$('#synchealth').innerHTML = `<div class="panel-h">${agAv('Store Sync')}<h2>Sync health</h2><span class="mu">last 14 days</span><div class="spacer"></div><span class="chip v">99.8% of syncs on time</span><button class="btn sm ghost" onclick="toast('Opens status.verity.ph')">Status page</button></div>${syncRows()}
  <p class="mini" style="margin-top:8px">Yellow: delayed over 15 minutes. Red: the platform was down. Verity retries by itself and tells you if numbers may be late.</p>`;

/* ---- live selling ---- */
liveConsole('#live-console');

/* ---- cash flow ---- */
const CASH_START = 64000, SAFE = 10000;
const CEV = { 12: [['Shopee payout', 22400]], 13: [['Facebook ads', -3500]], 15: [['Payroll', -24000], ['J&T COD', 18450]], 16: [['Supplier: Hydra Cream', -25200]], 17: [['TikTok payout', 16800]], 18: [['Rent', -15000]], 19: [['Supplier: Lip Tint', -14400], ['Facebook ads', -3500]], 20: [['Christmas bonus', -20000]], 22: [['Packaging', -6000], ['Facebook ads', -3500]], 23: [['Flash COD', 9800]], 26: [['Shopee payout', 28600]], 29: [['J&T COD', 21300]], 30: [['Payroll', -24000]] };
function drawCash() {
  let bal = CASH_START; const bals = {}; for (let d = 12; d <= 31; d++) { (CEV[d] || []).forEach(e => bal += e[1]); bals[d] = bal; }
  const minD = Object.keys(bals).reduce((a, b) => bals[b] < bals[a] ? b : a), minV = bals[minD];
  const inn = Object.entries(CEV).filter(([d]) => d <= 26).flatMap(([, e]) => e).filter(e => e[1] > 0).reduce((a, e) => a + e[1], 0);
  const out = Object.entries(CEV).filter(([d]) => d <= 26).flatMap(([, e]) => e).filter(e => e[1] < 0).reduce((a, e) => a - e[1], 0);
  const low = minV < SAFE;
  $('#cash-kpis').innerHTML = `<div class="panel kpi"><span>Cash today</span><b>${peso(bals[12])}</b><small class="mu">after today's Shopee payout</small></div><div class="panel kpi"><span>Coming in, next 14 days</span><b class="good">${peso(inn)}</b><small class="mu">payouts and COD remittances</small></div><div class="panel kpi"><span>Going out, next 14 days</span><b class="bad">${peso(out)}</b><small class="mu">suppliers, payroll, ads, rent</small></div><div class="panel kpi"><span>Lowest point</span><b class="${low ? 'bad' : 'good'}">${peso(minV)}</b><small class="mu">on Dec ${minD}</small></div>`;
  $('#cash-ai').innerHTML = low ? `<div class="ai wait" style="--ag:${ag('Cash Planner').c}"><div class="ai-head">${agAv('Cash Planner')}<div><b>Cash Planner</b><small>${ag('Cash Planner').role}</small></div><span class="mode wait">Needs your OK</span></div><p>Your cash drops to <b>${peso(minV)}</b> on Dec ${minD}, below your ${peso(SAFE)} safety line.</p><details><summary>Why?</summary><div class="why">Payroll, the Christmas bonus and two supplier payments land before the next Shopee payout on Dec 26.</div></details><span class="impact">Move the Lip Tint supplier payment to Dec 26 and you stay above ${peso(SAFE)}.</span><div class="acts"><button class="btn sm ok" onclick="moveSupplier()">Move it to Dec 26</button><button class="btn sm ghost" onclick="toast('Okay. I will remind you on Dec 20.')">Keep the date</button></div></div>`
    : `<div class="ai" style="--ag:${ag('Cash Planner').c}"><div class="ai-head">${agAv('Cash Planner')}<div><b>Cash Planner</b><small>${ag('Cash Planner').role}</small></div><span class="mode done">Done by AI</span></div><p>You now stay above your ${peso(SAFE)} safety line all month. Lowest point: ${peso(minV)} on Dec ${minD}.</p></div>`;
  const W = 640, H = 170, xs = d => 30 + (d - 12) / 19 * (W - 44), mxv = 95000, ys = v => H - 22 - v / mxv * (H - 36);
  const path = Object.entries(bals).map(([d, v], i) => `${i ? 'L' : 'M'}${xs(+d).toFixed(1)} ${ys(v).toFixed(1)}`).join(' ');
  $('#cash-chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cash balance, Dec 12 to 31"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3ddcc0" stop-opacity=".35"/><stop offset="1" stop-color="#3ddcc0" stop-opacity="0"/></linearGradient></defs>
    <line x1="30" x2="${W - 14}" y1="${ys(SAFE)}" y2="${ys(SAFE)}" stroke="#ff6b81" stroke-dasharray="4 4"/><text x="34" y="${ys(SAFE) - 5}" fill="#ff6b81" font-size="10">Safety line ${peso(SAFE)}</text>
    <path d="${path} L${xs(31)} ${H - 22} L${xs(12)} ${H - 22}Z" fill="url(#cg)"/><path d="${path}" fill="none" stroke="#3ddcc0" stroke-width="2.4"/>
    <circle cx="${xs(+minD)}" cy="${ys(minV)}" r="5" fill="${low ? '#ff6b81' : '#3ddcc0'}"/>${[12, 17, 22, 27, 31].map(d => `<text x="${xs(d)}" y="${H - 5}" fill="#5b6176" font-size="10" text-anchor="middle">Dec ${d}</text>`).join('')}</svg>`;
  const cells = []; for (let i = 0; i < 2; i++) cells.push('<div class="d blank"></div>');
  for (let d = 1; d <= 31; d++) cells.push(`<div class="d ${d === 12 ? 'today' : ''} ${d >= 12 && bals[d] < SAFE ? 'low' : ''}"><span>${d}${d === 12 ? ' · today' : ''}</span>${(CEV[d] || []).map(e => `<div class="ev ${e[1] > 0 ? 'in' : 'out'}" title="${e[0]} ${peso(Math.abs(e[1]))}">${e[1] > 0 ? '+' : '−'}${peso(Math.abs(e[1]))} ${e[0]}</div>`).join('')}</div>`);
  $('#cash-cal').innerHTML = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="dh">${d}</div>`).join('') + cells.join('');
}
function moveSupplier() { CEV[19] = CEV[19].filter(e => !/Lip Tint/.test(e[0])); CEV[26] = [...CEV[26], ['Supplier: Lip Tint', -14400]]; drawCash(); toast('Supplier payment moved to Dec 26'); AI.add({ agent: 'Cash Planner', status: 'done', text: 'Moved the Lip Tint supplier payment to <b>Dec 26</b> and sent the supplier a note.', impact: 'Cash stays above ₱10,000', undo: true }, true); }
drawCash();

/* ---- sale planner ---- */
const SP_PROD = [['Linen Runner',800,280],['Woven Basket',800,320],['Ceramic Mug',300,120],['Vitamin C Serum', 690, 180], ['Hydra Cream 50g', 790, 210], ['Glow Toner', 480, 150], ['Lip Tint Duo', 350, 120]];
const SP = { p: 0, d: 15, c: 4, ads: 1500, days: 3, opd: 40, ev: '12.12 Sale' };
const perOrder = (d, s = SP) => { const [, price, cost] = SP_PROD[s.p], sp = price * (1 - d / 100), fees = sp * (.12 + s.c / 100) + 5, rts = sp * .05, ads = s.ads / s.opd; return { sp, cost, fees, ship: 20, rts, pack: 12, ads, profit: sp - cost - fees - 20 - rts - 12 - ads }; };
function drawSale() {
  const r = perOrder(SP.d), orders = SP.opd * SP.days; let be = 0; while (be < 90 && perOrder(be).profit > 0) be++;
  $$('#sale [data-s]').forEach(i => { const o = i.parentElement.querySelector('output'); o.textContent = ({ d: SP.d + '%', c: SP.c + '%', ads: peso(SP.ads), days: SP.days + ' days', opd: SP.opd + ' orders' })[i.dataset.s]; });
  const v = r.profit <= 0 ? ['bad', `At ${SP.d}% off you <b>lose ${peso(-r.profit)}</b> on every order. Stay under <b>${be - 1}% off</b>, or lower your ad budget.`]
    : r.profit < 60 ? ['warn', `At ${SP.d}% off you keep only <b>${peso(r.profit)}</b> per order. It works if the sale brings new repeat buyers. Above <b>${be - 1}%</b> you lose money.`]
      : ['ok', `Good plan. At ${SP.d}% off you still keep <b>${peso(r.profit)}</b> per order, about <b>${peso(r.profit * orders)}</b> for the whole sale. You can go up to <b>${be - 1}% off</b> before you lose money.`];
  const bars = Array.from({ length: 11 }, (_, i) => i * 5).map(d => { const p = perOrder(d).profit; return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px"><div style="height:110px;display:flex;align-items:flex-end;width:100%"><i style="display:block;width:100%;border-radius:5px 5px 0 0;height:${Math.max(3, Math.abs(p) / 400 * 110)}px;background:${p > 0 ? (d === Math.round(SP.d / 5) * 5 ? 'var(--brand)' : 'rgba(61,220,151,.55)') : 'var(--bad)'}"></i></div><span class="mini">${d}%</span></div>`; }).join('');
  $('#sale-out').innerHTML = `<div class="verdict ${v[0]}"><div class="ai-head" style="margin-bottom:6px">${agAv('Financial Analyst')}<b>What this sale means for you</b></div>${v[1]}</div>
    <div class="grid g3" style="margin:16px 0"><div class="kpi"><span>Expected sales</span><b>${peso(r.sp * orders)}</b><small class="mu">${orders} orders</small></div><div class="kpi"><span>You keep per order</span><b class="${r.profit > 0 ? 'good' : 'bad'}">${peso(r.profit)}</b></div><div class="kpi"><span>Total profit</span><b class="${r.profit > 0 ? 'good' : 'bad'}">${peso(r.profit * orders)}</b></div></div>
    <div class="breakdown">${[['Sale price', r.sp], ['Product cost', -r.cost], ['Platform and campaign fees', -r.fees], ['Shipping you cover', -r.ship], ['Returns allowance (higher on sale days)', -r.rts], ['Packaging', -r.pack], ['Ads per order', -r.ads]].map(x => `<div class="pl"><span>${x[0]}</span><b class="${x[1] < 0 ? 'mu' : ''}">${x[1] < 0 ? '−' : ''}${peso(Math.abs(x[1]))}</b></div>`).join('')}</div>
    <div class="mini" style="margin:16px 0 6px">Profit per order at each discount</div><div style="display:flex;gap:6px">${bars}</div>`;
}
document.addEventListener('input', e => { const s = e.target.dataset.s; if (s) { SP[s] = +e.target.value; drawSale(); } if (e.target.id === 'sp-prod') { SP.p = +e.target.value; drawSale(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-ev]'); if (b) { SP.ev = b.dataset.ev; $$('[data-ev]').forEach(x => x.classList.toggle('on', x === b)); drawSale(); } });
$('#sp-prod').innerHTML = SP_PROD.map((p, i) => `<option value="${i}">${p[0]} · ${peso(p[1])}</option>`).join('');
function savePlan() { const r = perOrder(SP.d); toast('Sale plan saved'); AI.add({ agent: 'Financial Analyst', status: 'done', text: `Saved your <b>${SP.ev}</b> plan: ${SP_PROD[SP.p][0]} at ${SP.d}% off, ${peso(r.profit)} profit per order. I will warn you if real results drop below plan.` }, true); }
drawSale();

/* ---- more AI activity ---- */
setTimeout(() => AI.stream([
  { agent: 'Trend Scout', working: 'Scanning TikTok and Google trends…', status: 'wait', text: '<b>Tinted sunscreen SPF 50</b> searches tripled in 6 weeks. Only 42 sellers in the Philippines.', impact: 'About ₱145 profit per order', why: 'It fits your beauty store, and your Vitamin C Serum buyers often buy sunscreen too.', acts: [{ k: 'see', label: 'See in Trend Radar', cls: 'ok', result: 'Opened Trend Radar', then: () => { go('research'); setTimeout(() => openTrend('t1'), 300); } }, { k: 'no', label: 'Not for me', cls: 'ghost', result: 'Noted. I will show fewer sunscreen ideas.' }] },
  { agent: 'Risk Checker', working: 'Checking new COD orders…', text: 'Sent a confirmation chat to 3 new COD buyers. <b>Mark S.</b> refused a parcel before, so I asked him to prepay by GCash.', impact: 'Could save ₱160 in return shipping', undo: true },
  { agent: 'Fee Watcher', working: 'Reading platform announcements…', fyi: true, text: 'No new fee changes today on Shopee, Lazada or TikTok Shop. Your profit numbers are up to date.' },
  { agent: 'Cash Planner', working: 'Projecting cash for 3 weeks…', status: 'wait', text: 'Your cash dips below ₱10,000 on <b>Dec 22</b>.', why: 'Payroll, the Christmas bonus and two supplier payments land before the Dec 26 payout.', acts: [{ k: 'see', label: 'Open cash flow', cls: 'ok', result: 'Opened cash flow', then: () => go('cash') }] }
], 12000), 5000);
AI.render();

/* ===== admin v4, part A: account, simple menu, home, help ===== */
const ME = NX.guard(['owner', 'partner']) || { name: 'Guest', ini: 'G', role: 'owner', biz: 'Pulo Home PH', plan: 'Growth', demo: true };
const IS_PARTNER = ME.role === 'partner';
const FIRST = ME.name.split(' ')[0];
const TODAY = new Date(2026, 11, 17);
const dayDiff = d => Math.round((d - TODAY) / 864e5);
const fmtD = d => d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
const fmtDY = d => d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
const inDays = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 ? `${-n} days ago` : `in ${n} days`;

/* ---------- 1. new menu: plain words, grouped, with a Simple / Full switch ---------- */
const NAV = [
  ['', [['overview', 'Home', 'home', '#9a8bff', 'Profit, what needs you, money to get back', 'today dashboard overview summary', 0, 1]]],
  ['Sell', [
    ['products', 'Products', 'tag', '#6fb6ff', 'Everything you sell, cost, price and stock', 'product item catalog sku'],
    ['price', 'Price helper', 'tag', '#ffd166', 'How much to sell a product for', 'price presyo magkano ibebenta selling price markup margin', 1],
    ['orders', 'Orders', 'truck', '#5ee6ff', 'Orders from all your stores', 'order cod shipment delivery'],
    ['inventory', 'Stock', 'box', '#ffb547', 'How many you have left', 'stock inventory out of stock reorder'],
    ['live', 'Live selling', 'live', '#ff5a7a', 'Sell on TikTok and Facebook live', 'live selling mine', 0, 0, 1]]],
  ['Money', [
    ['profit', 'Profit', 'profit', '#3ddc97', 'What you really keep after every cost', 'profit kita tubo net expenses fees'],
    ['recover', 'Money recovery', 'recover', '#7cf29a', 'Money couriers and platforms still owe you', 'unpaid cod remittance claim refund overcharge underpaid return recover missing money', 1],
    ['cash', 'Cash flow', 'cash', '#3ddcc0', 'Will you have enough cash this month', 'cash flow pera bills supplier', 0, 0, 1],
    ['sale', 'Sale days', 'cal', '#ffd166', '12.12, paydays and sale planning', 'sale 12.12 11.11 payday double day calendar discount voucher', 1],
    ['tax', 'Tax season', 'receipt', '#a0e7ff', 'Tax dates and your accountant pack', 'tax bir 2551q 1701q 2307 buwis accountant', 1],
    ['reports', 'Reports', 'chart', '#6fb6ff', 'Weekly and monthly reports', 'report export pdf', 0, 0, 1]]],
  ['Grow', [
    ['research', 'Trend Radar', 'radar', '#c08bff', 'What people want to buy right now', 'trend winning product idea tiktok', 0, 0, 1],
    ['ads', 'Ads and scale check', 'ads', '#9a8bff', 'Which ads make money, and if it is safe to add budget', 'ads scale budget roas meta tiktok boost'],
    ['creative', 'Creative Studio', 'wand', '#ffa26b', 'Make ad pictures and videos', 'creative video caption ad copy', 0, 0, 1]]],
  ['Customers', [['service', 'Customer chats', 'chat', '#ff7eb6', 'Chats from Messenger, TikTok and Instagram', 'chat customer inbox reply message']]],
  ['Team and trust', [
    ['team', 'Team and roles', 'team', '#a0a6bd', 'Who can see and do what', 'team staff role permission invite'],
    ['checks', 'Staff checks', 'eye', '#ff9f6b', 'Packing proof, stock counts and who did what', 'staff packing proof audit log who count nawawala leak mistake', 1],
    ['partner', 'Partner view', 'users2', '#ff7eb6', 'One record that every owner can read', 'partner family co-owner share draw statement trust', 1]]],
  ['Setup', [
    ['switch', 'Switch to Verity', 'swap', '#5ee6ff', 'Move your data from Excel or another system', 'switch move migrate excel sheets bigseller ginee old system import', 1],
    ['integrations', 'Connections', 'plug', '#6fb6ff', 'Connect Shopee, TikTok Shop, couriers and ads', 'connect integration shopee tiktok lazada jnt'],
    ['import', 'Import files', 'upload', '#a0a6bd', 'Upload a CSV file', 'csv upload import file', 0, 0, 1],
    ['billing', 'Plan and billing', 'card', '#a0a6bd', 'Your Verity plan and invoices', 'plan billing subscription bayad invoice', 0, 0, 1]]]
];
const PAGES = NAV.flatMap(g => g[1]).map(x => ({ go: x[0], name: x[1], ic: x[2], what: x[4], k: x[5], top: ['recover', 'price', 'sale', 'tax', 'checks', 'switch'].includes(x[0]) }));
(function buildNav() {
  const nav = $('.nav'), brand = $('.brand', nav), foot = $('.nav-foot', nav);
  brand.querySelector('small').textContent = ME.biz;
  nav.innerHTML = ''; nav.append(brand);
  nav.insertAdjacentHTML('beforeend', `<div class="mode-sw" role="group" aria-label="Menu size"><button data-navmode="simple">Simple menu</button><button data-navmode="full">All tools</button></div>`);
  NAV.forEach(([sec, items]) => {
    if (sec) nav.insertAdjacentHTML('beforeend', `<div class="nav-sec">${sec}</div>`);
    items.forEach(([id, name, icn, c, what, , isNew, , adv]) => nav.insertAdjacentHTML('beforeend', `<button class="nl ${id === 'overview' ? 'on' : ''}" data-go="${id}" data-title="${name}" style="--nc:${c}" title="${esc(what)}" ${adv ? 'data-adv' : ''}>${ic(icn)}${name}${id === 'recover' ? '<span class="cnt" id="n-recover"></span>' : isNew ? '<span class="new">NEW</span>' : ''}</button>`));
  });
  nav.append(foot);
})();
function navMode(m) { document.body.classList.toggle('simple', m === 'simple'); $$('[data-navmode]').forEach(b => b.classList.toggle('on', b.dataset.navmode === m)); NX.put('nav-mode', m); }
document.addEventListener('click', e => { const b = e.target.closest('[data-navmode]'); if (b) { navMode(b.dataset.navmode); toast(b.dataset.navmode === 'simple' ? 'Simple menu: only the tools most owners use' : 'Showing all tools'); } });
navMode(NX.get('nav-mode', ME.demo ? 'full' : 'simple'));
applyMe(ME, IS_PARTNER ? `Partner · ${ME.share || 40}% owner · read-only` : `Owner · ${ME.plan || 'Growth'} plan`);
$('.top .sub').textContent = `${IS_PARTNER ? 'Partner view, read-only' : 'Owner view'} · updated 9:40 AM`;
$$('.mini').forEach(m => { if (m.textContent.includes('Good morning, Kenneth')) m.textContent = `Good morning, ${FIRST}`; });

/* ---------- 2. Ask bar and Help ---------- */
askBar(PAGES, 'Ask Verity: “unpaid COD”, “magkano ibebenta”, “tax”…');
$$('.top button').find(b => b.textContent.includes('Alerts')).insertAdjacentHTML('beforebegin', `<button class="btn sm" id="helpbtn">${ic('help')}Help</button>`);
$('#helpbtn').onclick = () => sheet(`<h3>Need help?</h3><p class="mu" style="margin:6px 0 16px">Everything in Verity uses plain words. If you are lost, try one of these.</p>
  <div class="opts"><button data-help-do="tour"><b>Take the 1-minute tour</b><small>We show you where everything is</small></button><button data-help-do="tips"><b>Show tips on every page</b><small>The purple boxes at the top of each page</small></button><button data-help-do="ask"><b>Ask Verity</b><small>Type what you need, like “unpaid COD” · shortcut: /</small></button><button data-help-do="chat"><b>Chat with a person</b><small>Verity support replies within 4 hours</small></button></div>`, false);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-help-do]'); if (!b) return; closeSheet();
  ({ tour: () => startTour(), tips: () => { showAllHelp(); toast('Tips are back on every page'); }, ask: () => $('#ask').focus(), chat: () => toast('Support chat opened (mockup)') })[b.dataset.helpDo]();
});

/* ---------- 3. Home: today in 10 seconds ---------- */
const CLAIMS_SEED = [
  { id: 'NX-10412', who: 'J&T Express', ty: 'cod', what: 'COD collected but not paid to you', amt: 1450, dl: new Date(2026, 11, 18), ev: ['Proof of delivery, Nov 28', 'J&T remittance reports Dec 1 to 10', 'Buyer chat: “received na po”'], st: 'open' },
  { id: 'NX-10398', who: 'Shopee', ty: 'fee', what: 'Fee charged higher than your rate (16.4% instead of 14%)', amt: 330, dl: new Date(2026, 11, 26), ev: ['Shopee payout statement, Dec 8', 'Your fee rate on file', 'Order price ₱499'], st: 'open' },
  { id: 'NX-10377', who: 'Flash Express', ty: 'ret', what: 'Marked “returned” but never arrived back', amt: 790, dl: new Date(2026, 11, 21), ev: ['Return tracking: “delivered to seller” Nov 30', 'Stock count Dec 5: item missing', 'Packing proof video'], st: 'open' },
  { id: 'NX-10370', who: 'TikTok Shop', ty: 'dup', what: 'Shipping fee charged twice', amt: 45, dl: new Date(2027, 0, 10), ev: ['Settlement report: 2 shipping lines', 'Order detail'], st: 'won' },
  { id: 'NX-10355', who: 'Lazada', ty: 'dmg', what: 'Return came back damaged', amt: 690, dl: new Date(2026, 11, 22), ev: ['Unboxing video of the return', 'Packing proof photo when shipped', 'Photo of the damage'], st: 'open' },
  { id: 'NX-10340', who: 'Shopee', ty: 'ref', what: 'Refunded to buyer, but item never returned', amt: 480, dl: new Date(2026, 11, 22), ev: ['Refund record, Dec 2', 'Return tracking: no pickup scan', 'Chat history with buyer'], st: 'won' }
];
let CLAIMS = NX.get('claims', null);
CLAIMS = CLAIMS ? CLAIMS.map(c => ({ ...c, dl: new Date(c.dl) })) : CLAIMS_SEED.map(c => ({ ...c }));
const saveClaims = () => NX.put('claims', CLAIMS);
const openClaims = () => CLAIMS.filter(c => c.st === 'open' || c.st === 'more');
const toRecover = () => CLAIMS.filter(c => c.st !== 'won').reduce((s, c) => s + c.amt, 0);

const TODO = [
  ['File the Flash Express return claim by Dec 21 (₱790)', 'recover', 'File claim'],
  ['Ceramic Mug ad loses money on every order. Fix it before adding budget', 'ads', 'See why'],
  ['Set a selling price for Sunscreen SPF 50 (still a draft)', 'price', 'Set price'],
  ['Check stock and prices for the next sale', 'sale', 'Check'],
  ['Get the missing Form 2307 from Lazada for your taxes', 'tax', 'Open']
];
const TODO_DONE = NX.get('todo', {});
function drawTen() {
  let box = $('#ten-wrap'); if (!box) { box = document.createElement('div'); box.id = 'ten-wrap'; $('#v-overview').prepend(box); }
  const waits = AI.items.filter(i => i.status === 'wait').length + openClaims().filter(c => dayDiff(c.dl) <= 7).length;
  const left = TODO.filter((t, i) => !TODO_DONE[i]).length;
  box.innerHTML = `
    ${!ME.demo && !IS_PARTNER ? `<div class="banner new">${ic('spark')}<div><b>Welcome to Verity, ${esc(FIRST)}!</b> This is sample data from a demo store, so you can click everything safely. When you are ready, move your own data in.</div><div class="spacer"></div><button class="btn sm pri" data-go="switch">Move my data</button></div>` : ''}
    ${IS_PARTNER ? `<div class="banner ro">${ic('lock')}<div><b>You are viewing as a partner (${ME.share || 40}% owner).</b> You see the same numbers as every owner, but you cannot change anything. Owner withdrawals still need your OK in Partner view.</div><div class="spacer"></div><button class="btn sm" data-go="partner">Open Partner view</button></div>` : ''}
    <div class="sec-title" style="margin-top:0">Today in 10 seconds <span class="mu">tap a card to open it</span></div>
    <div class="ten" id="ten">
      <button data-go="profit" style="--c:var(--good)"><span class="k">${ic('profit')}You kept this week</span><span class="v">₱31,600</span><small>of ₱126,400 in sales, after every cost</small><span class="go">See where the rest went →</span></button>
      <button data-scrollto="todo" style="--c:var(--cod)"><span class="k">${ic('bell')}Needs you today</span><span class="v">${waits + left}</span><small>${left} to-dos and ${waits} AI questions or deadlines</small><span class="go">Show me →</span></button>
      <button data-go="recover" style="--c:#7cf29a"><span class="k">${ic('recover')}Money you can get back</span><span class="v">${peso(toRecover())}</span><small>${CLAIMS.filter(c => c.st !== 'won').length} claims from couriers and platforms</small><span class="go">Get it back →</span></button>
    </div>
    <div class="panel" id="todo" style="margin-bottom:22px"><div class="panel-h"><h2>Do these today</h2><span class="mu">${TODO.length - left} of ${TODO.length} done</span><div class="spacer"></div><div class="bar" style="width:120px"><i style="width:${(TODO.length - left) / TODO.length * 100}%;background:var(--good)"></i></div></div>
      <div class="todo">${TODO.map((t, i) => `<label class="${TODO_DONE[i] ? 'done' : ''}"><input type="checkbox" data-todo="${i}" ${TODO_DONE[i] ? 'checked' : ''}><span>${t[0]}</span><button class="btn sm" data-go="${t[1]}">${t[2]}</button></label>`).join('')}</div></div>
    <div class="sec-title">More about today</div>`;
  const n = $('#n-recover'); if (n) { const c = openClaims().length; n.textContent = c; n.hidden = !c; }
}
document.addEventListener('change', e => {
  const t = e.target.closest('[data-todo]'); if (!t) return;
  if (IS_PARTNER) { t.checked = !t.checked; return toast('Read-only: partners cannot tick to-dos'); }
  TODO_DONE[t.dataset.todo] = t.checked; NX.put('todo', TODO_DONE); drawTen();
  if (TODO.every((x, i) => TODO_DONE[i])) { confetti(); toast('All done for today. Nice!'); }
});
document.addEventListener('click', e => { const s = e.target.closest('[data-scrollto]'); if (s) $('#' + s.dataset.scrollto).scrollIntoView({ behavior: 'smooth', block: 'center' }); });
drawTen();

/* ---------- 4. Money recovery ---------- */
const CTY = { cod: ['Unpaid COD', '#ffb547', 'cash'], fee: ['Wrong fee', '#ffd166', 'tag'], ret: ['Lost return', '#ff6b81', 'box'], dup: ['Charged twice', '#c08bff', 'receipt'], dmg: ['Damaged return', '#ff9f6b', 'shield'], ref: ['Refund, no return', '#5ee6ff', 'undo'], under: ['Underpaid COD', '#ffb547', 'cash'] };
const CST = { open: ['Ready to file', 'e'], filed: ['Filed, waiting', 'bot'], more: ['They need more proof', 'b'], won: ['Won, money back', 'v'] };
let cf = 'todo', scanned = NX.get('scanned', false);
function sectionHTML(id, html) { const s = document.createElement('section'); s.className = 'view'; s.id = 'v-' + id; s.innerHTML = html; $('.main').append(s); return s; }
sectionHTML('recover', `<div class="grid g21" style="margin-bottom:16px">
  <div class="panel"><div class="mini">Money you can still get back</div><div class="big-n good" id="rc-total"></div><p class="mu" style="font-size:.84rem;margin-top:4px">Verity compared every order with courier remittances and platform payouts. These did not match.</p>
    <div class="row" style="margin-top:14px;flex-wrap:wrap"><button class="btn pri" id="rc-fileall">File all ready claims</button><button class="btn" id="rc-scan">${ic('search')}Scan again</button></div></div>
  <div class="panel"><div class="mini">Already won back this year</div><div class="big-n" id="rc-won"></div><p class="mu" style="font-size:.84rem;margin-top:4px">That is more than 3 months of your Growth plan.</p><div class="row" style="margin-top:10px;gap:6px;flex-wrap:wrap" id="rc-types"></div></div></div>
  <div class="row" style="margin-bottom:12px;flex-wrap:wrap"><div class="tabs"><button class="tab on" data-cf="todo">To do</button><button class="tab" data-cf="filed">Filed</button><button class="tab" data-cf="won">Won</button><button class="tab" data-cf="all">All</button></div><div class="spacer"></div><span class="mini">Sorted by deadline, nearest first</span></div>
  <div class="claims" id="claims"></div>
  <p class="mini" style="margin-top:14px">Deadlines are estimates. Each courier and platform has its own claim window: check their seller rules. Verity never files without your OK.</p>`);
function drawClaims() {
  const list = CLAIMS.filter(c => cf === 'all' || (cf === 'todo' ? c.st === 'open' || c.st === 'more' : c.st === cf)).sort((a, b) => a.dl - b.dl);
  $('#rc-total').textContent = peso(toRecover());
  $('#rc-won').textContent = peso(12640 + CLAIMS.filter(c => c.st === 'won').reduce((s, c) => s + c.amt, 0));
  $('#rc-types').innerHTML = Object.entries(CLAIMS.reduce((m, c) => (c.st !== 'won' && (m[c.ty] = (m[c.ty] || 0) + 1), m), {})).map(([t, n]) => `<span class="chip" style="color:${CTY[t][1]};border-color:${CTY[t][1]}55">${CTY[t][0]} · ${n}</span>`).join('') || '<span class="chip v">Nothing left to claim</span>';
  $('#claims').innerHTML = list.map(c => { const t = CTY[c.ty], d = dayDiff(c.dl), s = CST[c.st];
    return `<div class="claim" style="--c:${t[1]}"><span class="ty">${ic(t[2])}</span><div style="min-width:0"><div class="row" style="gap:8px;flex-wrap:wrap"><b>${c.who} · ${c.id}</b><span class="chip ${s[1]}">${s[0]}</span>${c.st !== 'won' ? `<span class="dl ${d <= 3 ? 'bad' : d <= 7 ? 'codc' : 'mu'}">${ic('clock')} File by ${fmtD(c.dl)} (${inDays(d)})</span>` : ''}</div><div style="font-size:.88rem;margin-top:3px">${t[0]}: ${c.what}</div><div class="ev">${c.ev.map(x => `<span>${x}</span>`).join('')}</div></div>
    <div class="amt"><b class="${c.st === 'won' ? 'good' : ''}">${peso(c.amt)}</b>${c.st === 'open' ? `<button class="btn sm pri" data-claim="${c.id}">File claim</button>` : c.st === 'more' ? `<button class="btn sm" data-claim="${c.id}">Send proof</button>` : c.st === 'filed' ? '<span class="mini">They usually reply in 2 to 5 days</span>' : '<span class="mini good">Added to your payout</span>'}</div></div>`; }).join('') || `<div class="panel" style="text-align:center;padding:34px"><b>Nothing here.</b><p class="mu" style="font-size:.86rem">Verity checks again every night.</p></div>`;
  drawTen();
}
document.addEventListener('click', e => { const t = e.target.closest('[data-cf]'); if (t) { cf = t.dataset.cf; $$('[data-cf]').forEach(x => x.classList.toggle('on', x === t)); drawClaims(); } });
function letter(c) {
  return `Hello ${c.who} Seller Support,\n\nOrder ${c.id}: ${c.what.toLowerCase()}. The amount is ${peso(c.amt)}.\nAttached: ${c.ev.join('; ')}.\n\nPlease review and credit ${peso(c.amt)} to our account.\n\nThank you,\n${ME.name}, ${ME.biz}`;
}
function fileClaim(c, quiet) {
  c.st = 'filed'; saveClaims(); drawClaims(); document.dispatchEvent(new Event('nx:changed'));
  if (!quiet) toast(`Claim for ${c.id} sent to ${c.who}`);
  setTimeout(() => {
    if (c.ty === 'dmg' && !c.asked) {
      c.st = 'more'; c.asked = true; saveClaims(); drawClaims(); document.dispatchEvent(new Event('nx:changed'));
      AI.add({ agent: 'Recovery Agent', status: 'wait', text: `${c.who} asked for one more photo for <b>${c.id}</b>: the outer box when it was shipped.`, why: 'Your Packing Proof for this order has that photo.', impact: `${peso(c.amt)} at stake`, acts: [{ k: 'ok', label: 'Send Packing Proof photo', cls: 'ok', result: 'Photo sent. Waiting for their answer.', then: () => fileClaim(c, true) }] }, true);
    } else {
      c.st = 'won'; saveClaims(); drawClaims(); document.dispatchEvent(new Event('nx:changed')); confetti();
      AI.add({ agent: 'Recovery Agent', status: 'done', text: `${c.who} approved the claim for <b>${c.id}</b>. ${peso(c.amt)} will be in your next payout.`, impact: `+${peso(c.amt)} recovered` }, true);
    }
  }, 4200 + Math.random() * 1500);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-claim]'); if (!b) return; const c = CLAIMS.find(x => x.id === b.dataset.claim);
  if (c.st === 'more') { fileClaim(c); return; }
  modal({ title: `File claim: ${c.id} (${peso(c.amt)})`, confirm: 'File claim', text: `Verity wrote the message and attached the proof. Read it, then press File claim.`,
    body: `<label for="cl-msg">Message to ${c.who}</label><textarea class="inp" id="cl-msg" name="m" rows="9" style="font-size:.8rem;line-height:1.45">${esc(letter(c))}</textarea><div class="mini" style="margin-top:8px">Proof attached: ${c.ev.map(esc).join(' · ')}</div>`,
    onConfirm: () => fileClaim(c) });
});
$('#rc-fileall').onclick = () => { const r = CLAIMS.filter(c => c.st === 'open'); if (!r.length) return toast('No claims ready to file'); modal({ title: `File ${r.length} claims?`, text: `Total ${peso(r.reduce((s, c) => s + c.amt, 0))}. Each one goes to the right courier or platform with its proof.`, confirm: `File ${r.length} claims`, onConfirm: () => { r.forEach((c, i) => setTimeout(() => fileClaim(c, true), i * 500)); toast(`${r.length} claims filed`); } }); };
$('#rc-scan').onclick = () => {
  const run = { agent: 'Recovery Agent', status: 'run', text: 'Checking 1,180 orders against 14 remittance files and 6 payout statements…' }; AI.add(run, true); toast('Scanning…');
  setTimeout(() => {
    run.status = 'done';
    if (!scanned) { scanned = true; NX.put('scanned', true); CLAIMS.push({ id: 'NX-10301', who: 'Flash Express', ty: 'under', what: 'Paid ₱570 for a ₱690 COD order', amt: 120, dl: new Date(2026, 11, 28), ev: ['Flash remittance, Dec 11', 'Order total ₱690', 'Proof of delivery'], st: 'open' }); saveClaims(); run.text = 'Found 1 new claim: Flash Express paid ₱120 less for <b>NX-10301</b>.'; run.impact = '+₱120 to recover'; }
    else run.text = 'Checked everything again. No new problems found.';
    AI.render(); drawClaims();
  }, 2200);
};
drawClaims();

/* ===== admin v4, part B: price helper, sale days, tax season, scale check ===== */

/* ---------- 5. Price helper ---------- */
const FEES = { 'TikTok Shop': [.12, 5], 'Shopee': [.14, 5], 'Lazada': [.13, 5], 'Facebook or own site': [.03, 0] };
const COMP = { 'Vitamin C Serum': [649, 749], 'Hydra Cream 50g': [699, 899], 'Glow Toner': [399, 520], 'Lip Tint Duo': [249, 349], 'Sunscreen SPF 50': [349, 499] };
const PACK = 12;
const SAVED_PRICES = NX.get('prices', {});
CAT.forEach(p => { if (SAVED_PRICES[p.n]) p.price = SAVED_PRICES[p.n]; }); drawCatalog();
const PH = { p: CAT.findIndex(p => p.n === 'Sunscreen SPF 50'), cost: 170, ch: 'Shopee', m: 25, ads: 40, ret: 5 };
const end9 = x => { const r = Math.ceil((x + 1) / 10) * 10 - 1; return r; };
function priceFor(ch, o = PH) {
  const [fee, flat] = FEES[ch], base = o.cost + flat + PACK + o.ads, price = end9(base / (1 - fee - o.ret / 100 - o.m / 100));
  const feeAmt = Math.round(price * fee + flat), retAmt = Math.round(price * o.ret / 100);
  return { price, feeAmt, retAmt, keep: price - o.cost - feeAmt - o.ads - PACK - retAmt, be: end9(base / (1 - fee - o.ret / 100)) };
}
sectionHTML('price', `<div class="grid g2">
  <div class="panel"><div class="panel-h"><h2>1. What are you selling?</h2></div>
    <label class="mini" for="ph-prod">Product</label><select class="inp" id="ph-prod" style="margin-top:4px">${CAT.map((p, i) => `<option value="${i}">${esc(p.n)}${p.st === 'Draft' ? ' (draft, no price yet)' : ''}</option>`).join('')}<option value="new">A new product…</option></select>
    <label class="mini" for="ph-cost" style="display:block;margin-top:12px">What it costs you per piece (₱)</label><input class="inp" id="ph-cost" type="number" min="1" style="margin-top:4px">
    <div class="panel-h" style="margin-top:20px"><h2>2. Where will you sell it?</h2></div>
    <div class="tabs" id="ph-ch">${Object.keys(FEES).map(c => `<button class="tab ${c === PH.ch ? 'on' : ''}" data-phch="${c}" data-ro-ok>${c}</button>`).join('')}</div>
    <div class="panel-h" style="margin-top:20px"><h2>3. How much profit do you want?</h2></div>
    <div class="slider"><label for="ph-m">Profit you keep from each sale</label><output id="ph-mo"></output><input type="range" id="ph-m" min="5" max="50" value="${PH.m}"></div>
    <div class="slider"><label for="ph-ads">Ad cost per order (₱)</label><output id="ph-adso"></output><input type="range" id="ph-ads" min="0" max="150" step="5" value="${PH.ads}"></div>
    <div class="slider"><label for="ph-ret">Returns you expect</label><output id="ph-reto"></output><input type="range" id="ph-ret" min="0" max="15" value="${PH.ret}"></div>
    <p class="mini">Packaging is ₱${PACK} per order. Platform fees are estimates: check your seller center for your exact rate.</p>
  </div>
  <div class="panel" style="border-color:rgba(61,220,151,.35)"><div class="mini">Verity suggests you sell it for</div><div class="bigprice" id="ph-price"></div>
    <div id="ph-keep" style="margin-top:8px;font-size:.95rem"></div>
    <div class="stack-bar" id="ph-bar"></div><div class="seg-l" id="ph-leg"></div>
    <div class="verdict" id="ph-verdict" style="margin-top:14px"></div>
    <div class="row" style="margin-top:14px;flex-wrap:wrap"><button class="btn pri" id="ph-use"></button><button class="btn" data-go="sale">Plan a sale with it</button></div>
    <div class="sec-title" style="margin-top:20px">Same product on every channel</div>
    <table><thead><tr><th>Channel</th><th class="r">Sell for</th><th class="r">You keep</th><th class="r">Lowest safe price</th></tr></thead><tbody id="ph-chs"></tbody></table>
  </div></div>`);
function drawPrice() {
  const r = priceFor(PH.ch), p = CAT[PH.p], comp = p ? COMP[p.n] : null;
  $('#ph-mo').textContent = PH.m + '%'; $('#ph-adso').textContent = peso(PH.ads); $('#ph-reto').textContent = PH.ret + '%';
  $('#ph-price').textContent = peso(r.price);
  $('#ph-keep').innerHTML = `You keep <b class="good">${peso(r.keep)}</b> per sale. Never go below <b>${peso(r.be)}</b>: under that you lose money.`;
  const segs = [['Product cost', PH.cost, '#4b5170'], ['Platform fee', r.feeAmt, '#5d6a8f'], ['Ads', PH.ads, '#8b7bff'], ['Returns', r.retAmt, '#ff6b81'], ['Packaging', PACK, '#363b52'], ['You keep', r.keep, 'var(--good)']];
  $('#ph-bar').innerHTML = segs.map(s => `<i style="flex:${Math.max(s[1], 0)};background:${s[2]}" title="${s[0]}: ${peso(s[1])}"></i>`).join('');
  $('#ph-leg').innerHTML = segs.map(s => `<span><i style="background:${s[2]}"></i>${s[0]} <b style="margin-left:auto;font-weight:500">${peso(s[1])}</b></span>`).join('');
  const v = $('#ph-verdict');
  if (!comp) { v.className = 'verdict warn'; v.innerHTML = '<b>No market data yet for a new product.</b> Trend Radar can check what others charge once you add it.'; }
  else if (r.price > comp[1]) { v.className = 'verdict warn'; v.innerHTML = `<b>Higher than most sellers (${peso(comp[0])} to ${peso(comp[1])}).</b> Lower your profit target, cut ad cost, or show buyers why yours is better.`; }
  else if (r.price < comp[0]) { v.className = 'verdict warn'; v.innerHTML = `<b>Cheaper than other sellers (${peso(comp[0])} to ${peso(comp[1])}).</b> You could charge more and still sell. Try a higher profit target.`; }
  else { v.className = 'verdict ok'; v.innerHTML = `<b>Good price.</b> Other sellers charge ${peso(comp[0])} to ${peso(comp[1])}, and you still keep ${PH.m}% of every sale.`; }
  $('#ph-use').textContent = p ? `Use ${peso(r.price)} for ${p.n}` : `Save ${peso(r.price)} as a new product`;
  $('#ph-chs').innerHTML = Object.keys(FEES).map(c => { const x = priceFor(c); return `<tr class="${c === PH.ch ? 'hl' : ''}"><td>${c === PH.ch ? '<b style="font-weight:550">' + c + '</b>' : c}</td><td class="r">${peso(x.price)}</td><td class="r good">${peso(x.keep)}</td><td class="r mu">${peso(x.be)}</td></tr>`; }).join('');
}
function pickPhProduct(v) {
  if (v === 'new') { PH.p = -1; PH.cost = PH.cost || 150; } else { PH.p = +v; PH.cost = CAT[PH.p].cost; }
  $('#ph-prod').value = v; $('#ph-cost').value = PH.cost; drawPrice();
}
$('#ph-prod').onchange = e => pickPhProduct(e.target.value);
$('#ph-cost').oninput = e => { PH.cost = Math.max(1, +e.target.value || 1); drawPrice(); };
[['ph-m', 'm'], ['ph-ads', 'ads'], ['ph-ret', 'ret']].forEach(([id, k]) => $('#' + id).oninput = e => { PH[k] = +e.target.value; drawPrice(); });
document.addEventListener('click', e => { const b = e.target.closest('[data-phch]'); if (b) { PH.ch = b.dataset.phch; $$('[data-phch]').forEach(x => x.classList.toggle('on', x === b)); drawPrice(); } });
$('#ph-use').onclick = () => {
  const r = priceFor(PH.ch), p = CAT[PH.p];
  if (!p) return modal({ title: 'Save as a new product', confirm: 'Save product', body: `<label for="np">Product name</label><input class="inp" id="np" name="n" required placeholder="e.g. Aloe Gel 100ml">`, onConfirm: d => { CAT.push({ n: d.n, sku: 'SKU-' + (150 + CAT.length), v: '—', cost: PH.cost, price: r.price, stock: 0, ch: [], st: 'Draft', g: '#3ddc97,#4de0ff' }); drawCatalog(); toast(`${d.n} saved at ${peso(r.price)}`); } });
  const old = p.price; p.price = r.price; SAVED_PRICES[p.n] = r.price; NX.put('prices', SAVED_PRICES); drawCatalog();
  const it = { agent: 'Price Helper', status: 'done', undo: true, text: `Set <b>${esc(p.n)}</b> to ${peso(r.price)} on ${PH.ch} (was ${peso(old)}). You keep ${peso(r.keep)} per sale.`, impact: `${PH.m}% profit per sale` };
  AI.add(it, true); toast(`${p.n} now sells for ${peso(r.price)}`);
  const t = TODO.findIndex(x => x[1] === 'price'); if (p.n === 'Sunscreen SPF 50' && !TODO_DONE[t]) { TODO_DONE[t] = true; NX.put('todo', TODO_DONE); drawTen(); }
};
pickPhProduct(String(PH.p));

/* ---------- 6. Sale days calendar ---------- */
const EVK = { double: ['Double-day sale', '#c08bff'], pay: ['Payday', '#3ddc97'], holiday: ['Holiday sale', '#ff7eb6'] };
const EVENTS = [
  [new Date(2026, 11, 12), '12.12 sale', 'double'], [new Date(2026, 11, 15), 'Mid-month payday', 'pay'], [new Date(2026, 11, 25), 'Christmas sale', 'holiday'],
  [new Date(2026, 11, 30), 'End-of-month payday', 'pay'], [new Date(2027, 0, 1), '1.1 New Year sale', 'double'], [new Date(2027, 0, 15), 'Mid-month payday', 'pay'],
  [new Date(2027, 0, 30), 'End-of-month payday', 'pay'], [new Date(2027, 1, 2), '2.2 sale', 'double'], [new Date(2027, 1, 14), "Valentine's sale", 'holiday']
];
const vs = $('#v-sale'), evp = document.createElement('div');
evp.innerHTML = `<div class="panel" style="margin-bottom:16px"><div class="panel-h"><h2>Sale days coming up</h2><span class="mu">tap one to see what to prepare</span><div class="spacer"></div><span class="row mini" style="gap:12px">${Object.values(EVK).map(k => `<span class="row" style="gap:5px"><i style="width:9px;height:9px;border-radius:3px;background:${k[1]}"></i>${k[0]}</span>`).join('')}</span></div>
  <div class="evts">${EVENTS.map((e, i) => { const d = dayDiff(e[0]), k = EVK[e[2]]; return `<button class="evt" data-evt="${i}" data-ro-ok style="--c:${k[1]}${d === 0 ? ';border-color:' + k[1] + ';background:color-mix(in srgb,' + k[1] + ' 10%,var(--panel2))' : ''}"><div class="d">${fmtD(e[0])}</div><b style="font-weight:550;font-size:.88rem">${e[1]}</b><small>${k[0]}</small><div class="cd">${d === 0 ? '● Happening today' : '⏳ ' + inDays(d)}</div></button>`; }).join('')}</div>
  <div class="sec-title" style="margin-top:18px;font-size:.9rem">Double-day sales this year</div>
  <div class="row" style="flex-wrap:wrap;gap:6px">${Array.from({ length: 12 }, (_, i) => `<span class="chip ${i === 11 ? 'bot' : ''}" style="${i < 11 ? 'opacity:.5' : ''}">${i + 1}.${i + 1}${i === 10 ? ' · biggest of the year' : i === 11 ? ' · today' : ''}</span>`).join('')}</div>
  <p class="mini" style="margin-top:12px">General knowledge, not checked: platforms usually run sales on double days (like 11.11 and 12.12) and around paydays (15th and 30th). Confirm dates and vouchers in each seller center.</p></div>
  <div class="sec-title">Plan a sale <span class="mu">see your profit before you give a discount</span></div>`;
vs.prepend(evp);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-evt]'); if (!b) return; const ev = EVENTS[b.dataset.evt], d = dayDiff(ev[0]);
  const chk = [['bad', 'Hydra Cream 50g: only 29 left', 'Runs out in about 2 days at sale pace. Reorder now or leave it out of the sale.', 'inventory', 'Open stock'],
    ['good', 'Vitamin C Serum: 236 in stock', 'Enough for about 9 days, even at sale pace.'],
    ['warn', 'Check that your sale price still makes profit', 'At 15% off, Vitamin C still keeps about ₱150 per order. Glow Toner does not.', 'price', 'Open Price helper'],
    ['warn', 'Set your ad budget for the day', 'Only add budget to ads that make money per order.', 'ads', 'Open scale check'],
    ['good', 'Vouchers ready on Shopee and TikTok Shop', 'Set by Kenneth on Dec 10.'],
    ['good', 'Live selling at 8 PM', 'Maria hosts. 4 products in the queue.']];
  sheet(`<span class="chip" style="color:${EVK[ev[2]][1]}">${EVK[ev[2]][0]}</span><h3 style="margin-top:8px">${ev[1]} · ${fmtDY(ev[0])}</h3><p class="mu" style="margin:4px 0 16px">${d === 0 ? 'Today. Here is your checklist.' : `Starts ${inDays(d)}. Get these ready before then.`}</p>
    ${chk.map(c => `<div class="check"><span class="${c[0] === 'bad' ? 'bad' : c[0] === 'warn' ? 'codc' : 'good'}" style="font-size:1.1rem">${c[0] === 'good' ? '✓' : '!'}</span><div>${c[1]}<small>${c[2]}</small></div>${c[3] ? `<button class="btn sm" data-sheetgo="${c[3]}" data-ro-ok>${c[4]}</button>` : ''}</div>`).join('')}
    <div class="row" style="margin-top:16px"><button class="btn pri" data-sheetgo="sale" data-ro-ok>Plan this sale</button><button class="btn" onclick="closeSheet()">Close</button></div>`, false);
});
document.addEventListener('click', e => { const b = e.target.closest('[data-sheetgo]'); if (!b) return; closeSheet(); go(b.dataset.sheetgo); if (b.dataset.sheetgo === 'sale') setTimeout(() => $('#sale').scrollIntoView({ behavior: 'smooth' }), 80); });

/* ---------- 7. Tax season ---------- */
const TAXD = [
  [new Date(2027, 0, 25), 'Quarterly percentage tax (Form 2551Q)', 'For October to December 2026. Usually for non-VAT sellers not on the 8% option.'],
  [new Date(2027, 3, 15), 'Annual income tax return (Form 1701 or 1701A)', 'For all of 2026.'],
  [new Date(2027, 4, 15), 'Quarterly income tax (Form 1701Q)', 'For January to March 2027.'],
  [new Date(2027, 7, 15), 'Quarterly income tax (Form 1701Q)', 'For April to June 2027.'],
  [new Date(2027, 10, 15), 'Quarterly income tax (Form 1701Q)', 'For July to September 2027.']
];
const TAXC = NX.get('taxc', { rec: false, f2307: false, pack: false });
sectionHTML('tax', `<div class="grid g21" style="margin-bottom:16px">
  <div class="panel" id="tax-next"></div>
  <div class="panel"><div class="panel-h"><h2>Are you ready?</h2></div><div class="row" style="gap:16px"><div class="ring" id="tax-ring"><b></b></div><div class="mini" id="tax-ready"></div></div></div></div>
  <div class="grid g2">
    <div class="panel"><div class="panel-h"><h2>Checklist</h2><span class="mu">Verity fills most of this for you</span></div><div id="tax-check"></div></div>
    <div class="panel"><div class="panel-h"><h2>October to December 2026</h2><span class="chip e">Estimate until Dec 31</span></div><div id="tax-sum"></div>
      <div class="row" style="margin-top:14px"><button class="btn pri" id="tax-pack">${ic('upload')}Make accountant pack</button></div><div class="prog" id="tax-prog" style="margin-top:12px" hidden><i style="width:0"></i></div></div></div>
  <div class="panel" style="margin-top:16px"><div class="panel-h"><h2>Tax dates</h2></div><table><tbody>${TAXD.map(t => `<tr><td style="width:120px"><b style="font-weight:550">${fmtDY(t[0])}</b><div class="mini">${inDays(dayDiff(t[0]))}</div></td><td>${t[1]}<div class="mini">${t[2]}</div></td></tr>`).join('')}</tbody></table>
  <p class="mini" style="margin-top:12px">General guide only. Which forms you file depends on how you are registered (VAT or non-VAT, 8% option or not). Your accountant confirms. Verity does not file with the BIR for you.</p></div>`);
function drawTax() {
  const n = TAXD[0], d = dayDiff(n[0]);
  $('#tax-next').innerHTML = `<div class="mini">Next tax deadline</div><div class="big-n" style="font-size:1.9rem">${fmtDY(n[0])}</div><div style="margin:4px 0 2px">${n[1]}</div><div class="mini">${n[2]}</div><div class="chip ${d < 30 ? 'e' : ''}" style="margin-top:10px">${inDays(d)}</div>`;
  const items = [
    ['Sales from all stores recorded', 'Shopee, TikTok Shop and Messenger: 3,912 orders', true],
    ['Courier and platform fees recorded', 'Taken from payouts and remittances', true],
    ['Receipts for expenses', TAXC.rec ? '52 of 52 have a photo' : '41 of 52 have a photo. 11 are missing.', TAXC.rec, 'rec', 'Add 11 receipts'],
    ['Form 2307 from each platform', TAXC.f2307 ? 'Shopee, TikTok Shop and Lazada: all collected' : 'Shopee ✓ · TikTok Shop ✓ · Lazada missing', TAXC.f2307, 'f2307', 'Ask Lazada'],
    ['Pack sent to your accountant', TAXC.pack ? 'Sent to accountant (mockup)' : 'One file with everything they need', TAXC.pack, 'pack', 'Make pack']];
  $('#tax-check').innerHTML = items.map(i => `<div class="check"><span class="${i[2] ? 'good' : 'codc'}" style="font-size:1.1rem">${i[2] ? '✓' : '!'}</span><div>${i[0]}<small>${i[1]}</small></div>${!i[2] && i[3] ? `<button class="btn sm" data-taxdo="${i[3]}">${i[4]}</button>` : ''}</div>`).join('');
  const done = items.filter(i => i[2]).length, pct = Math.round(done / items.length * 100);
  $('#tax-ring').style.setProperty('--p', pct); $('#tax-ring b').textContent = pct + '%';
  $('#tax-ready').innerHTML = pct === 100 ? '<b class="good" style="font-size:.95rem">All set for this quarter.</b><br>Your accountant has everything.' : `<b style="font-size:.95rem">${items.length - done} things left.</b><br>Do them now so tax season is not a rush.`;
  $('#tax-sum').innerHTML = [['Total sales', 1742300], ['Refunds and returns', -96400], ['Product costs', -552800], ['Fees, shipping and ads', -517600], ['Other expenses (with receipts)', -118000], ['Tax already withheld by platforms (Form 2307)', 8210, 1]].map(r => `<div class="pl">${r[0]}<b class="${r[2] ? 'good' : ''}">${r[1] < 0 ? '−' : ''}${peso(Math.abs(r[1]))}</b></div>`).join('') + `<div class="pl total">Income before tax (estimate)<b>${peso(1742300 - 96400 - 552800 - 517600 - 118000)}</b></div>`;
}
const taxDo = k => {
  if (k === 'pack') return makePack();
  const run = { agent: 'Tax Helper', status: 'run', text: k === 'rec' ? 'Matching 11 receipt photos to expenses…' : 'Requesting Form 2307 from Lazada Seller Center…' }; AI.add(run, true);
  setTimeout(() => { TAXC[k] = true; NX.put('taxc', TAXC); run.status = 'done'; run.text = k === 'rec' ? 'Matched 11 receipt photos from your phone to their expenses.' : 'Downloaded Lazada Form 2307 for Q4 (₱1,940 withheld).'; AI.render(); drawTax(); }, 1800);
};
function makePack() {
  const pr = $('#tax-prog'), bar = $('i', pr); pr.hidden = false; let w = 0;
  const t = setInterval(() => { w += 20; bar.style.width = w + '%'; if (w >= 100) { clearInterval(t); TAXC.pack = true; NX.put('taxc', TAXC); drawTax(); toast('verity-tax-pack-Q4-2026.zip is ready (mockup)'); AI.add({ agent: 'Tax Helper', status: 'done', text: 'Made your accountant pack: sales by month, fees, expenses with receipts and all Form 2307s.', impact: 'Saves about 2 days of sorting' }, true); } }, 300);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-taxdo]'); if (b) taxDo(b.dataset.taxdo); });
$('#tax-pack').onclick = makePack;
drawTax();

/* ---------- 8. Scale check: profit per order before you add budget ---------- */
const AVGP = { 1: 690, 2: 790, 3: 480, 4: 350 };
const adStats = a => { const orders = Math.max(1, Math.round(a.sales / AVGP[a.id])); return { orders, ppo: Math.round(a.profit / orders), contrib: (a.profit + a.spend) / orders }; };
const SC = { id: 3, m: 2, d: 0 };
const adsSec = $('#v-ads'), scp = document.createElement('div');
scp.innerHTML = `<div class="panel" style="margin-bottom:16px"><div class="panel-h"><h2>Before you add budget: profit per order</h2><span class="mu">after product cost, fees, shipping, returns and the ad itself</span></div>
  <table><thead><tr><th>Ad</th><th class="r">Orders this week</th><th class="r">Profit per order</th><th>Is it safe to scale?</th><th></th></tr></thead><tbody id="sc-rows"></tbody></table>
  <div class="verdict warn" style="margin-top:14px"><b>Why this matters:</b> ads and discounts bring more orders. If each order loses money, more orders means a bigger loss, not a smaller one.</div></div>
  <div class="grid g2" style="margin-bottom:16px"><div class="panel"><div class="panel-h"><h2>What if I spend more?</h2></div>
    <div class="tabs" id="sc-tabs" style="margin-bottom:10px">${ADS.map(a => `<button class="tab ${a.id === SC.id ? 'on' : ''}" data-scid="${a.id}" data-ro-ok>${esc(a.n.split(' – ')[0])}</button>`).join('')}</div>
    <div class="slider"><label for="sc-m">Ad budget</label><output id="sc-mo"></output><input type="range" id="sc-m" min="1" max="3" step=".25" value="${SC.m}"></div>
    <div class="slider"><label for="sc-d">Discount</label><output id="sc-do"></output><input type="range" id="sc-d" min="0" max="30" step="5" value="${SC.d}"></div>
    <p class="mini">More budget brings fewer new buyers per peso as you spend more. Verity uses your last 14 days to estimate this.</p></div>
    <div class="panel"><div class="panel-h"><h2>Result for one week</h2></div><div id="sc-out"></div></div></div>
  <div class="panel" style="margin-bottom:16px"><div class="panel-h"><h2>Profit per order by product</h2><span class="mu">check this before any promo</span></div><table><thead><tr><th>Product</th><th class="r">Orders</th><th class="r">Profit per order</th><th>Promo advice</th></tr></thead><tbody>${PRODUCTS.map(p => { const ppo = Math.round(p[3] / p[1]); return `<tr><td>${p[0]}</td><td class="r">${p[1]}</td><td class="r ${ppo < 0 ? 'bad' : ppo < 120 ? 'codc' : 'good'}">${ppo < 0 ? '−' : ''}${peso(Math.abs(ppo))}</td><td class="mini">${ppo < 0 ? 'Do not promote. Fix price or cost first.' : ppo < 120 ? 'Small discounts only (up to 10%).' : 'Safe to promote.'}</td></tr>`; }).join('')}</tbody></table></div>`;
adsSec.prepend(scp);
function drawScale() {
  $('#sc-rows').innerHTML = ADS.map(a => { const s = adStats(a), v = s.ppo < 0 ? ['b', 'No: loses money on every order'] : s.ppo < 100 ? ['e', 'Slowly: thin profit'] : ['v', 'Yes: safe to scale'];
    return `<tr><td>${esc(a.n)}<div class="mini">${a.pf}${a.on ? '' : ' · paused'}</div></td><td class="r">${s.orders}</td><td class="r ${s.ppo < 0 ? 'bad' : 'good'}"><b style="font-weight:600">${s.ppo < 0 ? '−' : ''}${peso(Math.abs(s.ppo))}</b></td><td><span class="chip ${v[0]}">${v[1]}</span></td><td class="r"><button class="btn sm" data-scale="${a.id}">Add budget</button></td></tr>`; }).join('');
  const a = ADS.find(x => x.id === SC.id), s = adStats(a), price = AVGP[a.id];
  const orders = Math.round(s.orders * Math.pow(SC.m, .8) * (1 + SC.d / 100 * 1.5)), per = s.contrib - price * SC.d / 100, spend = a.spend * SC.m, profit = Math.round(orders * per - spend);
  $('#sc-mo').textContent = `${peso(spend)} (${SC.m}×)`; $('#sc-do').textContent = SC.d + '%';
  const worse = profit < a.profit, mx = Math.max(Math.abs(profit), Math.abs(a.profit), 1);
  $('#sc-out').innerHTML = `<div class="pl">Orders<b>${s.orders} → ${orders}</b></div><div class="pl">Ad spend<b>${peso(a.spend)} → ${peso(spend)}</b></div><div class="pl">Profit per order<b class="${per - spend / orders < 0 ? 'bad' : 'good'}">${peso(Math.round(per - spend / orders))}</b></div>
    ${[['Now', a.profit], ['After', profit]].map(r => `<div style="margin-top:10px"><div class="row mini"><span>${r[0]}</span><div class="spacer"></div><b class="${r[1] < 0 ? 'bad' : 'good'}" style="font-size:1rem">${r[1] < 0 ? '−' : ''}${peso(Math.abs(r[1]))}</b></div><div class="bar" style="height:12px"><i style="width:${Math.abs(r[1]) / mx * 100}%;background:${r[1] < 0 ? 'var(--bad)' : 'var(--good)'}"></i></div></div>`).join('')}
    <div class="verdict ${worse ? 'bad' : 'ok'}" style="margin-top:14px">${worse ? (profit < 0 ? `<b>Do not scale this yet.</b> You would get ${orders - s.orders} more orders but ${a.profit < 0 ? 'lose even more' : 'make less'}: ${peso(Math.abs(profit))} ${profit < 0 ? 'loss' : 'profit'} a week. Fix the price, product cost or ad first.` : `<b>More orders, less profit.</b> The extra budget costs more than it brings in.`) : `<b>Safe to scale.</b> Profit goes from ${peso(a.profit)} to ${peso(profit)} a week.`}</div>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-scid]'); if (t) { SC.id = +t.dataset.scid; $$('[data-scid]').forEach(x => x.classList.toggle('on', x === t)); drawScale(); }
  const b = e.target.closest('[data-scale]'); if (!b) return; const a = ADS.find(x => x.id == b.dataset.scale), s = adStats(a);
  if (s.ppo < 0) modal({ title: 'Wait: this ad loses money', danger: true, confirm: 'Add budget anyway', text: `Every order from “${a.n}” loses ${peso(-s.ppo)}. Doubling the budget would turn a ${peso(-a.profit)} weekly loss into about ${peso(-Math.round(Math.round(s.orders * Math.pow(2, .8)) * s.contrib - a.spend * 2))}.`, body: `<div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap"><button type="button" class="btn ok" onclick="$('#ov').classList.remove('on');go('price')">Fix the price first</button><button type="button" class="btn" onclick="$('#ov').classList.remove('on');SC.id=${a.id};$$('[data-scid]').forEach(x=>x.classList.toggle('on',x.dataset.scid==${a.id}));drawScale();$('#sc-out').scrollIntoView({behavior:'smooth'})">Show me the numbers</button></div>`, onConfirm: () => { toast(`Budget raised on ${a.n}. Verity will warn you daily.`); AI.add({ agent: 'Ads Analyst', status: 'done', fyi: true, text: `Owner raised the budget on <b>${esc(a.n)}</b> after a loss warning. I will report the result every morning.` }, true); } });
  else modal({ title: `Add 25% budget to “${a.n}”?`, text: `It makes ${peso(s.ppo)} per order. Verity raises the budget slowly and stops if profit per order drops below ₱50.`, confirm: 'Add 25% budget', onConfirm: () => { a.spend = Math.round(a.spend * 1.25); drawAds(); drawScale(); toast(`Budget raised on ${a.n}`); } });
});
$('#sc-m').oninput = e => { SC.m = +e.target.value; drawScale(); };
$('#sc-d').oninput = e => { SC.d = +e.target.value; drawScale(); };
drawScale();

/* ===== admin v4, part C: switch to Verity, staff checks, partner view, help, tour ===== */

/* ---------- 9. Switch to Verity with the Move-in Assistant ---------- */
const MV = { step: NX.get('moved', false) ? 6 : 1, from: null };
const FROMS = [['Excel or Google Sheets', 'Your own spreadsheets'], ['Seller center exports', 'Shopee, TikTok Shop, Lazada files'], ['BigSeller or Ginee', 'Another multi-store tool'], ['Another POS or inventory app', 'Any app that can export CSV'], ['Notebook or receipts', 'Take photos, we read them']];
const MAP = [['Order #', 'Order number', 99], ['Date', 'Order date', 97], ['Cust name', 'Buyer name', 95], ['Item', 'Product', 92], ['Qty', 'Quantity', 99], ['Amt', 'Total price', 88], ['COD?', 'Payment type', 71], ['Rider/courier', 'Courier', 64], ['Remarks', 'Notes', 80]];
const FIELDS = ['Order number', 'Order date', 'Buyer name', 'Product', 'Quantity', 'Total price', 'Payment type', 'Courier', 'Notes', 'Do not import'];
const FIX = [['dup', '14 orders appear twice', 'Same order number on two rows. I will keep one of each.', 'Merge them'], ['cost', '9 products have no cost', 'Without cost, profit cannot be counted. I found costs in your supplier list.', 'Use supplier costs'], ['date', 'Dates are written 2 ways', '“12/01/2026” and “01-12-2026”. I changed all to one format.', 'Done'], ['name', '3 orders say “Serum VC”', 'Looks like Vitamin C Serum (93% sure).', 'Match to Vitamin C Serum']];
const FIXED = {};
sectionHTML('switch', `<div class="stepper" id="mv-steps"></div><div class="grid g21"><div class="panel" id="mv-main"></div>
  <div class="panel"><div class="panel-h">${agAv('Move-in Assistant')}<div><h2>Move-in Assistant</h2><span class="mini">AI that moves your data for you</span></div></div><div class="chatbox" id="mv-chat"></div></div></div>`);
const mvSay = (t, me) => { const c = $('#mv-chat'); c.insertAdjacentHTML('beforeend', `<div class="msg ${me ? 'me' : 'bot'}">${t}</div>`); c.scrollTop = c.scrollHeight; };
function mvStep(n) {
  MV.step = n;
  $('#mv-steps').innerHTML = ['Where from', 'Your files', 'Match columns', 'Fix problems', 'Move', 'Done'].map((s, i) => `<span class="${i + 1 === n ? 'on' : i + 1 < n ? 'ok' : ''}">${i + 1 < n ? '✓ ' : ''}${i + 1}. ${s}</span>`).join('');
  const m = $('#mv-main');
  if (n === 1) m.innerHTML = `<h2 style="font-size:1.1rem;font-weight:600">Where is your business data now?</h2><p class="mu" style="margin:4px 0 16px;font-size:.88rem">Pick one. You can add more later.</p><div class="opts">${FROMS.map((f, i) => `<button data-from="${i}"><b>${f[0]}</b><small>${f[1]}</small></button>`).join('')}</div>`;
  if (n === 2) m.innerHTML = `<h2 style="font-size:1.1rem;font-weight:600">Add your files</h2><p class="mu" style="margin:4px 0 16px;font-size:.88rem">Orders, products and expenses. Any format: XLSX, CSV, or photos.</p><div class="zone" role="button" tabindex="0" id="mv-drop">${ic('upload')}<b>Drop files here or click to choose</b>Nothing leaves this browser in the mockup</div><div class="row" style="margin-top:14px"><span class="mini">No files handy?</span><button class="btn pri" id="mv-sample">Use sample files</button></div><div id="mv-files" style="margin-top:12px"></div>`;
  if (n === 3) m.innerHTML = `<h2 style="font-size:1.1rem;font-weight:600">I matched your columns</h2><p class="mu" style="margin:4px 0 12px;font-size:.88rem">From <b>orders_2026.xlsx</b>. Yellow means please check. Change any that are wrong.</p><table><thead><tr><th>Your column</th><th>Goes into</th><th>Sure?</th></tr></thead><tbody>${MAP.map((r, i) => `<tr><td><code>${r[0]}</code></td><td><select class="inp" style="padding:4px 8px;width:auto" data-map="${i}">${FIELDS.map(f => `<option ${f === r[1] ? 'selected' : ''}>${f}</option>`).join('')}</select></td><td><span class="conf ${r[2] >= 85 ? 'hi' : 'lo'}">${r[2]}%${r[2] < 85 ? ' · check' : ''}</span></td></tr>`).join('')}</tbody></table><div class="row" style="margin-top:14px"><button class="btn ghost" data-mv="2">Back</button><div class="spacer"></div><button class="btn pri" data-mv="4">These look right</button></div>`;
  if (n === 4) { const left = FIX.filter(f => !FIXED[f[0]]).length;
    m.innerHTML = `<h2 style="font-size:1.1rem;font-weight:600">I found ${FIX.length} problems. ${left ? `${left} left.` : 'All fixed!'}</h2><p class="mu" style="margin:4px 0 12px;font-size:.88rem">These usually take hours by hand. Press each button, or fix them later.</p>${FIX.map(f => `<div class="check"><span class="${FIXED[f[0]] ? 'good' : 'codc'}" style="font-size:1.1rem">${FIXED[f[0]] ? '✓' : '!'}</span><div>${f[1]}<small>${f[2]}</small></div>${FIXED[f[0]] ? '<span class="chip v">Fixed</span>' : `<button class="btn sm" data-fix="${f[0]}">${f[3]}</button>`}</div>`).join('')}<div class="row" style="margin-top:14px"><button class="btn ghost" data-mv="3">Back</button><div class="spacer"></div><button class="btn ${left ? '' : 'pri'}" data-mv="5">${left ? 'Fix the rest later and move' : 'Move my data'}</button></div>`; }
  if (n === 5) { m.innerHTML = `<h2 style="font-size:1.1rem;font-weight:600">Moving your data…</h2><p class="mu" style="margin:4px 0 16px;font-size:.88rem">You can leave this page. I will tell you when it is done.</p><div class="prog"><i id="mv-bar" style="width:0"></i></div><div class="mini" id="mv-lbl" style="margin-top:8px">Starting</div>`;
    const lbl = ['Products: 46', 'Orders: 2,126', 'Expenses: 210', 'Counting profit for every order', 'Checking totals against your file']; let w = 0;
    const t = setInterval(() => { w += 10; $('#mv-bar') && ($('#mv-bar').style.width = w + '%'); $('#mv-lbl') && ($('#mv-lbl').textContent = lbl[Math.min(4, Math.floor(w / 21))]); if (w >= 100) { clearInterval(t); NX.put('moved', true); mvStep(6); confetti(); mvSay('All done! Totals match your file to the peso. 🎉'); AI.add({ agent: 'Move-in Assistant', status: 'done', text: 'Moved <b>2,126 orders, 46 products and 210 expenses</b> from your old files. Profit history now goes back to January 2026.', impact: 'About 2 days of work saved' }, true); } }, 260); }
  if (n === 6) m.innerHTML = `<div style="text-align:center;padding:10px 0"><div class="big-n good">You moved in!</div><p class="mu" style="margin:6px 0 18px">Took 3 minutes 40 seconds. By hand this usually takes 2 to 3 days.</p></div>
    <div class="grid g4" style="margin-bottom:14px">${[['Orders', '2,126'], ['Products', '46'], ['Expenses', '210'], ['Months of history', '12']].map(k => `<div class="panel kpi"><span>${k[0]}</span><b>${k[1]}</b></div>`).join('')}</div>
    <div class="check"><div>Run both systems for 7 days<small>Keep using your old sheet. Every night I compare totals and tell you if anything is different.</small></div><button class="switch on" aria-pressed="true" data-toast="Side-by-side check"></button></div>
    <div class="check"><div>Connect your stores so new orders come in by themselves<small>Shopee, TikTok Shop, J&T and more</small></div><button class="btn sm pri" data-go="integrations">Connect stores</button></div>
    <div class="row" style="margin-top:14px"><button class="btn" data-go="profit">See my profit</button><div class="spacer"></div><button class="btn ghost" id="mv-again">Move more data</button></div>`;
  paintIcons(m);
}
document.addEventListener('click', e => {
  const f = e.target.closest('[data-from]'); if (f) { MV.from = FROMS[f.dataset.from][0]; mvSay(MV.from, true); mvSay(`Great. From ${MV.from}, most owners bring 3 files: <b>orders, products and expenses</b>. Add them, or try my sample files first.`); mvStep(2); }
  const s = e.target.closest('#mv-sample, #mv-drop'); if (s) {
    const files = [['orders_2026.xlsx', '2,140 rows'], ['products.csv', '46 rows'], ['expenses_2026.xlsx', '210 rows']];
    $('#mv-files').innerHTML = files.map(x => `<div class="courier"><div><b>${x[0]}</b><small>${x[1]}</small></div><div class="amt"><span class="chip e">Reading…</span></div></div>`).join('');
    mvSay('Reading your files…');
    files.forEach((x, i) => setTimeout(() => { const c = $$('#mv-files .chip')[i]; if (c) { c.className = 'chip v'; c.textContent = 'Read'; } if (i === 2) { mvSay('I read 3 files: <b>2,140 orders, 46 products and 210 expenses</b>. I matched your columns to Verity. Please check the yellow ones.'); setTimeout(() => mvStep(3), 600); } }, 500 + i * 500));
  }
  const b = e.target.closest('[data-mv]'); if (b) { const n = +b.dataset.mv; if (n === 4) mvSay('Looks right', true), mvSay(`I found <b>${FIX.length} problems</b> while reading. I can fix them for you.`); if (n === 5) mvSay('Move my data', true), mvSay('Moving now. This takes a few minutes.'); mvStep(n); }
  const x = e.target.closest('[data-fix]'); if (x) { FIXED[x.dataset.fix] = 1; mvSay(FIX.find(f => f[0] === x.dataset.fix)[3], true); mvSay('Fixed ✓'); mvStep(4); }
  if (e.target.closest('#mv-again')) { NX.put('moved', false); Object.keys(FIXED).forEach(k => delete FIXED[k]); $('#mv-chat').innerHTML = ''; mvSay(`Hi ${esc(FIRST)}! I am your Move-in Assistant. I move your orders, products and expenses from your old system. You only check and approve.`); mvStep(1); }
});
document.addEventListener('change', e => { const s = e.target.closest('[data-map]'); if (s) { MAP[s.dataset.map][1] = s.value; MAP[s.dataset.map][2] = 100; mvSay(`${MAP[s.dataset.map][0]} → ${s.value}`, true); mvSay('Got it. I will remember this for next time.'); mvStep(3); } });
mvSay(MV.step === 6 ? 'Your data is already moved in. Want to move more?' : `Hi ${esc(FIRST)}! I am your Move-in Assistant. I move your orders, products and expenses from your old system. You only check and approve. Where is your data now?`);
mvStep(MV.step);

/* ---------- 10. Staff checks: packing proof, blind counts, audit log ---------- */
const PROOFS = [
  ['NX-10488', 'Maria Santos', '9:12 AM', 'Vitamin C Serum × 2', 'serum', 'peach', 'ok', '182 g', '0:14'], ['NX-10487', 'Maria Santos', '9:20 AM', 'Hydra Cream 50g', 'jar', 'lilac', 'ok', '96 g', '0:11'],
  ['NX-10471', 'Paolo Cruz', '9:31 AM', 'Glow Toner × 3', 'toner', 'mint', 'weight', '180 g (should be 240 g)', '0:09'], ['NX-10486', 'Paolo Cruz', '9:40 AM', 'Lip Tint Duo', 'lip', 'cherry', 'ok', '44 g', '0:12'],
  ['NX-10462', 'Paolo Cruz', '10:02 AM', 'Hydra Cream 50g', 'jar', 'lilac', 'miss', '—', '—'], ['NX-10484', 'Maria Santos', '10:15 AM', 'Holiday gift set', 'gift', 'sun', 'ok', '410 g', '0:18']
];
const COUNTS = [['Vitamin C Serum', 'Paolo Cruz', 'Dec 11', 236, 233], ['Hydra Cream 50g', 'Maria Santos', 'Dec 11', 29, 29], ['Glow Toner', 'Maria Santos', 'Dec 10', 88, 86], ['Lip Tint Duo', 'Paolo Cruz', 'Dec 9', 0, 0]];
const AUDIT = [
  ['Today 10:02 AM', 'Paolo Cruz', 'Marked an order packed without proof', 'NX-10462 · Hydra Cream 50g', 'No packing proof'],
  ['Today 9:47 AM', 'Maria Santos', 'Changed a price', 'Glow Toner ₱480 → ₱380 on Shopee', 'Below safe price of ₱429'],
  ['Today 9:40 AM', 'AI · Ads Analyst', 'Paused an ad', 'Lip Tint – Shopee Search (you approved)', ''],
  ['Yesterday 6:15 PM', 'Paolo Cruz', 'Took stock out', 'Vitamin C Serum −3 · reason “damaged”, no photo', 'No photo for stock change'],
  ['Yesterday 4:30 PM', 'Kenneth R.', 'Approved a refund', 'NX-10340 · ₱480', ''],
  ['Yesterday 2:05 PM', 'Maria Santos', 'Gave a discount', 'NX-10455 · 10% (limit is 10%)', ''],
  ['Dec 10, 11:20 AM', 'Ana Lim', 'Downloaded a report', 'Weekly profit report', ''],
  ['Dec 10, 9:00 AM', 'Paolo Cruz', 'Cancelled an order', 'NX-10431 · “buyer asked”', '']
];
let af = 'all', onlyFlags = false; const ASKED = {};
sectionHTML('checks', `<div class="grid g4" style="margin-bottom:16px" id="ck-kpis"></div>
  <div class="panel" style="margin-bottom:16px"><div class="panel-h"><h2>Packing proof</h2><span class="mu">a short video and the weight of every order before it ships</span><div class="spacer"></div><span class="mini">Tap one to watch</span></div><div class="proofs" id="ck-proofs"></div></div>
  <div class="grid g2" style="margin-bottom:16px">
    <div class="panel"><div class="panel-h"><h2>Blind stock counts</h2><div class="spacer"></div><button class="btn sm pri" id="ck-count">Start a count</button></div><p class="mini" style="margin-bottom:6px">The counter does not see the system number, so they count what is really on the shelf.</p>
      <table><thead><tr><th>Product</th><th>Counted by</th><th class="r">System</th><th class="r">Counted</th><th class="r">Difference</th></tr></thead><tbody id="ck-counts"></tbody></table></div>
    <div class="panel"><div class="panel-h"><h2>Rules for staff</h2></div>
      ${[['Packing proof before “Packed”', 'Staff cannot mark an order packed without a video', 1], ['Stock changes need a reason and a photo', 'For damaged, lost or sample items', 1], ['Price below the safe price needs your OK', 'Safe price comes from Price helper', 1], ['Staff discounts up to 10%', 'Higher needs your OK', 1], ['Refunds over ₱500 need your OK', 'Smaller refunds are saved in the log', 1]].map(r => `<div class="check"><div>${r[0]}<small>${r[1]}</small></div><button class="switch ${r[2] ? 'on' : ''}" aria-pressed="${!!r[2]}" aria-label="${r[0]}" data-toast="${r[0]}"></button></div>`).join('')}
      <div class="row" style="margin-top:12px"><button class="btn" id="ck-login">${ic('team')}Give a team member a login</button></div></div></div>
  <div class="panel"><div class="panel-h"><h2>Who did what</h2><span class="mu">every change is saved. Nobody can delete it, even the owner.</span></div>
    <div class="row" style="flex-wrap:wrap;margin-bottom:10px"><div class="tabs">${['all', 'Maria Santos', 'Paolo Cruz', 'Kenneth R.', 'AI'].map(p => `<button class="tab ${p === 'all' ? 'on' : ''}" data-af="${p}">${p === 'all' ? 'Everyone' : p}</button>`).join('')}</div><div class="spacer"></div><label class="row mini" style="gap:6px;cursor:pointer"><input type="checkbox" id="ck-flags" data-ro-ok> Only show problems</label></div>
    <table><thead><tr><th>When</th><th>Who</th><th>What happened</th><th>Problem</th><th></th></tr></thead><tbody id="ck-audit"></tbody></table></div>`);
function drawChecks() {
  const flags = AUDIT.filter(a => a[4]).length, diff = COUNTS.reduce((s, c) => s + Math.abs(c[4] - c[3]), 0);
  $('#ck-kpis').innerHTML = `<div class="panel kpi"><span>Orders with packing proof today</span><b>${PROOFS.filter(p => p[6] !== 'miss').length + 32} of ${PROOFS.length + 32}</b><small class="bad">1 order has no proof</small></div><div class="panel kpi"><span>Stock count differences</span><b class="codc">${diff} pieces</b><small class="mu">worth ${peso(diff * 168)} at cost</small></div><div class="panel kpi"><span>Changes with a problem</span><b class="bad">${flags}</b><small class="mu">this week</small></div><div class="panel kpi"><span>Money at risk this week</span><b>${peso(1560)}</b><small class="mu">from the 3 problems above</small></div>`;
  $('#ck-proofs').innerHTML = PROOFS.map((p, i) => `<button class="proof ${p[6] === 'miss' ? 'miss' : ''}" data-proof="${i}">${p[6] === 'miss' ? '<span class="art" style="display:grid;place-items:center;color:var(--bad);font-size:.8rem">No video</span>' : artBox(p[4], p[5])}<div><b>${p[0]}</b>${p[1].split(' ')[0]} · ${p[2]}<br>${p[6] === 'ok' ? '<span class="good">✓ Weight matches</span>' : p[6] === 'weight' ? '<span class="codc">! Weight is low</span>' : '<span class="bad">✕ No proof</span>'}</div></button>`).join('');
  $('#ck-counts').innerHTML = COUNTS.map(c => { const d = c[4] == null ? null : c[4] - c[3]; return `<tr><td>${c[0]}</td><td class="mu">${c[1]}<div class="mini">${c[2]}</div></td><td class="r">${c[3]}</td><td class="r">${c[4] == null ? '<span class="chip e">Counting…</span>' : c[4]}</td><td class="r ${d ? 'bad' : 'good'}">${d == null ? '' : d ? d : '✓ 0'}</td></tr>`; }).join('');
  $('#ck-audit').innerHTML = AUDIT.filter(a => (af === 'all' || (af === 'AI' ? a[1].startsWith('AI') : a[1] === af)) && (!onlyFlags || a[4])).map(a => { const i = AUDIT.indexOf(a); return `<tr class="${a[4] ? 'flagrow' : ''}"><td class="mini">${a[0]}</td><td>${a[1]}</td><td>${a[2]}<div class="mini">${a[3]}</div></td><td>${a[4] ? `<span class="chip b">${ic('flag')}${a[4]}</span>` : '<span class="mini">—</span>'}</td><td class="r">${a[4] && !a[1].startsWith('Kenneth') ? (ASKED[i] ? '<span class="chip">Asked</span>' : `<button class="btn sm" data-askstaff="${i}">Ask about it</button>`) : ''}</td></tr>`; }).join('') || '<tr><td colspan="5" class="mu">Nothing to show.</td></tr>';
  paintIcons($('#v-checks'));
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-af]'); if (t) { af = t.dataset.af; $$('[data-af]').forEach(x => x.classList.toggle('on', x === t)); drawChecks(); }
  const p = e.target.closest('[data-proof]'); if (p) { const x = PROOFS[p.dataset.proof];
    sheet(`<h3>Packing proof · ${x[0]}</h3><p class="mu" style="margin:4px 0 14px">${x[3]} · packed by ${x[1]} at ${x[2]}</p>${x[6] === 'miss' ? `<div class="verdict bad"><b>No packing proof.</b> ${x[1]} marked this order packed without a video. If the buyer says an item is missing, you cannot prove it.</div>` : `<div class="grid g2"><div>${clip({ kind: x[4], pal: x[5], creator: 'Packing station 1 · ' + x[1].split(' ')[0], views: x[2], hooks: ['Scan ' + x[0], x[3], 'Seal and label'], likes: x[7] }).replace('Top video for this trend · sample', 'Packing proof video · sample').replace(' views<', '<')}</div><div>${[['Order scanned', 'Barcode matched ' + x[0], 1], ['Items shown to camera', x[3], 1], ['Weight', x[7], x[6] === 'ok'], ['Video length', x[8], 1], ['Box sealed on camera', 'Tape and label visible', 1]].map(c => `<div class="check"><span class="${c[2] ? 'good' : 'codc'}">${c[2] ? '✓' : '!'}</span><div>${c[0]}<small>${c[1]}</small></div></div>`).join('')}${x[6] === 'weight' ? '<div class="verdict warn" style="margin-top:10px">Weight is 60 g low: one Glow Toner may be missing. Verity told Paolo to check before pickup.</div>' : ''}</div></div>`}`, false);
  }
  const a = e.target.closest('[data-askstaff]'); if (a) { const i = +a.dataset.askstaff, x = AUDIT[i];
    modal({ title: `Ask ${x[1].split(' ')[0]} about this`, confirm: 'Send message', body: `<label for="am">Message</label><textarea class="inp" id="am" name="m" rows="4">Hi ${x[1].split(' ')[0]}, about “${x[2].toLowerCase()}” (${x[3]}): can you tell me what happened? Thanks!</textarea>`, onConfirm: () => { ASKED[i] = 1; drawChecks(); toast(`Sent to ${x[1]} in the staff app`); } }); }
});
$('#ck-flags').onchange = e => { onlyFlags = e.target.checked; drawChecks(); };
$('#ck-count').onclick = () => modal({ title: 'Start a blind count', text: 'The person counts without seeing the system number. Verity compares after.', confirm: 'Send to staff', body: `<label for="cp">Product</label><select class="inp" id="cp" name="p">${CAT.filter(p => p.st === 'Active').map(p => `<option>${p.n}</option>`).join('')}</select><label for="cw">Who counts</label><select class="inp" id="cw" name="w"><option>Maria Santos</option><option>Paolo Cruz</option></select>`,
  onConfirm: d => { const sys = (CAT.find(p => p.n === d.p) || {}).stock || 0, row = [d.p, d.w, 'Today', sys, null]; COUNTS.unshift(row); drawChecks(); toast(`Count sent to ${d.w}`);
    setTimeout(() => { row[4] = sys; drawChecks(); AI.add({ agent: 'Staff Checker', status: 'done', text: `${d.w.split(' ')[0]} counted <b>${esc(d.p)}</b>: ${sys} on the shelf. Matches the system.` }, true); }, 3000); } });
$('#ck-login').onclick = () => staffLogin();
function staffLogin() {
  modal({ title: 'Give a team member a login', text: 'They can log in right away on the login page. Staff never see profit, costs or ad spend.', confirm: 'Create login',
    body: `<label for="tn">Name</label><input class="inp" id="tn" name="n" required placeholder="e.g. Joy Ramos"><label for="te">Email</label><input class="inp" id="te" name="e" type="email" required placeholder="member5@example.test"><label for="tp">Password for their first login</label><input class="inp" id="tp" name="p" required minlength="8" type="password" placeholder="Fictional details only">`,
    onConfirm: async d => { const u = NX.addUser({ name: d.n, email: d.e, digest: await demoDigest(d.p,d.e), role: 'staff', biz: ME.biz }); if (!u) { toast('That email already has a login'); return false; }
      TEAM.push([d.n, 'Staff', CAN.Staff, 'Not yet']); drawTeam(); AUDIT.unshift(['Just now', ME.name, 'Gave a login', `${d.n} (${d.e}) as Staff`, '']); drawChecks();
      sheet(`<h3>Login created</h3><p class="mu" style="margin:6px 0 14px">${esc(d.n)} can log in now. Send them these details.</p><div class="pl">Email<b>${esc(d.e)}</b></div><div class="pl">Opens<b>Staff app: orders, packing, stock, chats</b></div><div class="row" style="margin-top:14px"><button class="btn pri" onclick="closeSheet();toast('Copied (mockup)')">Copy details</button></div>`, false); } });
}
const ib = $$('#v-team .btn').find(b => b.textContent.includes('Invite member')); if (ib) { ib.textContent = 'Give a login'; ib.onclick = staffLogin; ib.removeAttribute('onclick'); }
drawChecks();

/* ---------- 11. Partner view: one verified record for every owner ---------- */
const owners = () => { const us = NX.load().users.filter(u => u.biz === ME.biz && (u.role === 'owner' || u.role === 'partner')); return us.length ? us : [{ name: ME.name, share: 100, role: 'owner' }]; };
const DRAWS_SEED = [['Dec 16','Kenneth Reyes',5000,'Personal','pending'],['Dec 10', 'Kenneth Reyes', 15000, 'Personal', 'ok'], ['Dec 5', 'Liza Reyes', 10000, 'Tuition', 'ok'], ['Nov 28', 'Kenneth Reyes', 20000, 'Personal', 'ok'], ['Nov 15', 'Liza Reyes', 20000, 'Personal', 'ok']];
let DRAWS = NX.get('draws', DRAWS_SEED);
const STMT = {
  nov: { name: 'November 2026', lock: 'Locked on Dec 3 by Kenneth and Liza', locked: 1, lines: [['Sales', 612300, 'v', 'Shopee, TikTok Shop and Messenger'], ['Product costs', -196400, 'v', 'Supplier invoices'], ['Ads', -108200, 'v', 'Meta and TikTok ad bills'], ['Shipping and COD fees', -63100, 'v', 'J&T and Flash remittances'], ['Platform fees', -45900, 'v', 'Shopee and TikTok payouts'], ['Returns', -36800, 'v', 'Courier return reports'], ['Packaging and other', -16200, 'v', 'Receipts'], ['Rent, salaries and tools', -38000, 'v', 'Receipts']] },
  dec: { name: 'December 2026 so far', lock: 'Locks on Jan 3 after every owner approves', locked: 0, lines: [['Sales', 598400, 'v', 'Shopee, TikTok Shop and Messenger'], ['Product costs', -190500, 'v', 'Supplier invoices'], ['Ads', -104800, 'v', 'Meta and TikTok ad bills'], ['Shipping and COD fees', -61200, 'e', '₱18,750 COD still with couriers'], ['Platform fees', -44900, 'v', 'Shopee and TikTok payouts'], ['Returns', -36100, 'e', 'Some returns still on the way'], ['Packaging and other', -15800, 'v', 'Receipts']] }
};
let stm = 'nov';
const CHANGES = [['Dec 4', 'Kenneth Reyes', 'Hydra Cream cost ₱200 → ₱210', 'Supplier raised price. Invoice attached.'], ['Dec 3', 'Kenneth and Liza', 'Locked November', 'Both owners approved'], ['Nov 30', 'AI · Financial Analyst', 'Added J&T remittance of ₱24,180', 'Matched to 61 orders'], ['Nov 22', 'Maria Santos', 'Added expense: packaging ₱3,200', 'Receipt attached']];
sectionHTML('partner', `<div class="grid g21" style="margin-bottom:16px">
  <div class="panel"><div class="panel-h"><h2>Who owns the business</h2><div class="spacer"></div><button class="btn sm ro-hide" id="pt-invite">Invite a partner</button></div><div id="pt-owners"></div></div>
  <div class="panel"><div class="mini">Why owners trust this page</div><div style="display:grid;gap:9px;margin-top:10px;font-size:.86rem">${['Numbers come from real payouts, remittances and bills', 'Every owner reads the exact same page', 'Closed months are locked. Fixes are added as new lines', 'Owner withdrawals need the other owner’s OK', 'Every change shows who made it'].map(t => `<div class="lockline">${ic('check')}${t}</div>`).join('')}</div></div></div>
  <div class="grid g2" style="margin-bottom:16px">
    <div class="panel"><div class="panel-h"><h2>Monthly statement</h2><div class="spacer"></div><div class="tabs"><button class="tab on" data-stm="nov">November</button><button class="tab" data-stm="dec">December</button></div></div><div id="pt-stmt"></div></div>
    <div class="panel"><div class="panel-h"><h2>Owner withdrawals</h2><div class="spacer"></div><button class="btn sm pri ro-hide" id="pt-draw">Record a withdrawal</button></div><table><thead><tr><th>Date</th><th>Who</th><th>Note</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody id="pt-draws"></tbody></table></div></div>
  <div class="panel"><div class="panel-h"><h2>Change history</h2><span class="mu">who changed which number, and why</span></div><table><tbody>${CHANGES.map(c => `<tr><td class="mini" style="width:90px">${c[0]}</td><td style="width:180px">${c[1]}</td><td>${c[2]}<div class="mini">${c[3]}</div></td></tr>`).join('')}</tbody></table></div>`);
function drawPartner() {
  const os = owners(), cols = ['#9a8bff', '#ff7eb6', '#5ee6ff', '#ffb547'];
  $('#pt-owners').innerHTML = `<div class="owners2">${os.map((o, i) => `<i style="flex:${o.share || 0};background:${cols[i % 4]}"></i>`).join('')}</div>${os.map((o, i) => `<div class="pl"><span class="row" style="gap:8px"><i style="width:10px;height:10px;border-radius:3px;background:${cols[i % 4]}"></i>${esc(o.name)}${o.email === ME.email ? ' <span class="chip">you</span>' : ''}</span><span class="chip">${o.role === 'owner' ? 'Main owner' : 'Partner, read-only'}</span><b>${o.share || 0}%</b></div>`).join('')}`;
  const s = STMT[stm], net = s.lines.reduce((a, l) => a + l[1], 0);
  const drawsBy = n => DRAWS.filter(d => d[4] === 'ok' && (stm === 'nov' ? d[0].startsWith('Nov') : d[0].startsWith('Dec')) && d[1] === n).reduce((a, d) => a + d[2], 0);
  $('#pt-stmt').innerHTML = `<div class="lockline" style="margin-bottom:8px">${ic(s.locked ? 'lock' : 'clock')}${s.lock}</div>${s.lines.map(l => `<div class="pl" style="font-size:.86rem">${l[0]} <span class="chip ${l[2]}" title="${esc(l[3])}">${l[2] === 'v' ? 'Verified' : 'Estimated'}</span><b>${l[1] < 0 ? '−' : ''}${peso(Math.abs(l[1]))}</b></div>`).join('')}<div class="pl total">Net profit<b class="good">${peso(net)}</b></div>
    <table style="margin-top:10px"><thead><tr><th>Owner</th><th class="r">Share</th><th class="r">Already taken</th><th class="r">Still theirs</th></tr></thead><tbody>${os.map(o => { const sh = Math.round(net * (o.share || 0) / 100), tk = drawsBy(o.name); return `<tr><td>${esc(o.name.split(' ')[0])} (${o.share || 0}%)</td><td class="r">${peso(sh)}</td><td class="r">${peso(tk)}</td><td class="r good">${peso(sh - tk)}</td></tr>`; }).join('')}</tbody></table>`;
  $('#pt-draws').innerHTML = DRAWS.map((d, i) => `<tr><td class="mini">${d[0]}</td><td>${esc(d[1].split(' ')[0])}</td><td class="mu">${esc(d[3])}</td><td class="r">${peso(d[2])}</td><td>${d[4] === 'ok' ? '<span class="chip v">Approved</span>' : d[1] === ME.name ? `<span class="chip e">Waiting for ${d[1].startsWith('Liza') ? 'Kenneth' : 'Liza'}</span>` : `<button class="btn sm ok" data-approve="${i}" data-ro-ok>Approve</button>`}</td></tr>`).join('');
  paintIcons($('#v-partner'));
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-stm]'); if (t) { stm = t.dataset.stm; $$('[data-stm]').forEach(x => x.classList.toggle('on', x === t)); drawPartner(); }
  const a = e.target.closest('[data-approve]'); if (a) { const d = DRAWS[a.dataset.approve]; d[4] = 'ok'; NX.put('draws', DRAWS); drawPartner(); toast(`Approved ${peso(d[2])} for ${d[1].split(' ')[0]}`); AI.add({ agent: 'Financial Analyst', status: 'done', fyi: true, text: `${esc(ME.name.split(' ')[0])} approved a withdrawal of ${peso(d[2])} by ${esc(d[1].split(' ')[0])}. Both owners can see it.` }, true); }
});
$('#pt-draw').onclick = () => modal({ title: 'Record an owner withdrawal', text: 'The other owner gets a request to approve it. Until then it shows as waiting.', confirm: 'Send for approval', body: `<label for="da">Amount (₱)</label><input class="inp" id="da" name="a" type="number" min="1" required value="5000"><label for="dn">Note</label><input class="inp" id="dn" name="n" placeholder="e.g. Personal" value="Personal">`,
  onConfirm: d => { DRAWS.unshift(['Dec 12', ME.name, +d.a, d.n || '—', 'wait']); NX.put('draws', DRAWS); drawPartner(); toast('Sent to your partner for approval'); } });
$('#pt-invite').onclick = () => modal({ title: 'Invite a partner or family owner', text: 'They see every number, but cannot change anything. They approve owner withdrawals.', confirm: 'Create partner login',
  body: `<label for="pn">Name</label><input class="inp" id="pn" name="n" required><label for="pe">Email</label><input class="inp" id="pe" name="e" type="email" required><label for="ps">Their share (%)</label><input class="inp" id="ps" name="s" type="number" min="1" max="99" value="20"><label for="pp">Password for their first login</label><input class="inp" id="pp" name="p" required minlength="8" type="password" placeholder="Fictional details only">`,
  onConfirm: async d => { const u = NX.addUser({ name: d.n, email: d.e, digest: await demoDigest(d.p,d.e), role: 'partner', biz: ME.biz, share: +d.s }); if (!u) { toast('That email already has a login'); return false; } drawPartner(); toast(`${d.n} can now log in as a partner`); } });
drawPartner();

/* ---------- 12. help on every page, new AI helpers, tour, partner mode ---------- */
const HELP = {
  overview: ['This is your home page', 'See what you kept, what needs you, and money you can still get back. Green is good. Red or yellow needs a look.', ['Read the 3 big cards', 'Tick off “Do these today”', 'See what your AI team did on the right']],
  products: ['Your products', 'Everything you sell, with what it costs you, its price and stock.', ['Add a product', 'Type its cost', 'Use Price helper to pick a price']],
  price: ['Price helper: how much should I sell it for?', 'Type what the product costs you. Verity adds platform fees, ads, returns and packaging, then suggests a price that still leaves you profit.', ['Pick a product or type a cost', 'Pick where you sell', 'Move the profit slider', 'Press “Use this price”']],
  orders: ['Orders from all your stores', 'Shopee, TikTok Shop and chat orders in one list, with the profit of each one.', ['Find an order', 'Open it to see its profit']],
  inventory: ['Stock: how many you have', 'Stock goes down when staff pack an order and up when good returns come back.', ['Check what is low', 'Reorder before it runs out']],
  profit: ['Profit: what you really keep', 'Sales minus every cost. “Verified” means the number came from a real payout or remittance, not a guess.', ['Read the profit and loss', 'Add your rent and salaries as expenses']],
  recover: ['Money recovery: money that is owed to you', 'Verity checks every order against courier remittances and platform payouts. If you were not paid, paid less, or charged wrongly, it shows here with proof.', ['Open a claim', 'Check the message and proof', 'Press “File claim”', 'Watch it turn to Won']],
  cash: ['Cash flow: will I have enough cash?', 'Shows money coming in and going out each day, so you are never short when a bill is due.', ['Look for the lowest point', 'Move a payment if cash gets tight']],
  sale: ['Sale days: plan before the big sales', 'Double-day sales like 12.12 and paydays bring many orders. Check stock, price and ads before each one.', ['Tap a sale day', 'Do the checklist', 'Plan your discount below']],
  tax: ['Tax season: get ready without stress', 'Verity keeps sales, costs and receipts together, so your accountant gets one complete file. Dates are a general guide.', ['Finish the checklist', 'Make the accountant pack', 'Your accountant files']],
  ads: ['Ads and scale check', 'Which ads make money after every cost. Before adding budget, look at profit per order: if it is negative, more sales means a bigger loss.', ['Check profit per order', 'Try the “what if” slider', 'Only scale the green ones']],
  research: ['Trend Radar: what people want to buy', 'Products that are rising on TikTok, Shopee and Google, with a profit check before you order stock.', ['Watch the video', 'Check the profit', 'Order a sample']],
  service: ['Customer chats', 'The AI answers common questions. It hands hard ones to your staff.', ['Read new chats', 'Teach the AI new answers']],
  team: ['Team and roles', 'Give each person a login with only what they need. Staff never see your profit or costs.', ['Give a login', 'Pick a role']],
  checks: ['Staff checks: who did what', 'Every packed order has a video and a weight, stock is counted without seeing the system number, and every change is saved with a name.', ['Look for red boxes', 'Tap to watch the proof', 'Ask your staff about problems']],
  partner: ['Partner view: one record for every owner', 'All owners see the same verified numbers. Closed months are locked and owner withdrawals need the other owner’s OK.', ['Read the monthly statement', 'Check withdrawals', 'Approve or ask']],
  switch: ['Switch to Verity: move from your old system', 'The Move-in Assistant reads your old files, matches the columns and fixes problems. You only check and approve.', ['Pick where your data is', 'Add files', 'Check and approve']],
  integrations: ['Connections', 'Connect your stores, couriers and ad accounts once. New data then comes in by itself.', ['Press Connect', 'Log in to that platform']],
  live: ['Live selling', 'Run your live show with a product queue, comments and orders in one screen.', ['Add products to the queue', 'Press Go live']],
  creative: ['Creative Studio', 'Make ad pictures, captions and short videos from your products.', ['Pick a product', 'Pick a style']],
  reports: ['Reports', 'Weekly and monthly summaries you can download or get by email.', ['Pick a period', 'Download or schedule']],
  import: ['Import files', 'Upload a CSV from a courier, platform or spreadsheet.', ['Drop a file', 'Check what was matched']],
  billing: ['Plan and billing', 'Your Verity plan, usage and invoices.', ['Check your usage', 'Change plan anytime']]
};
Object.entries(HELP).forEach(([id, h]) => helpBanner(id, ...h));
const tr = $('.team-row'); if (tr) { ['Recovery Agent', 'Price Helper', 'Tax Helper', 'Staff Checker', 'Move-in Assistant'].forEach(n => { AI.team.push(n); tr.insertAdjacentHTML('beforeend', `<button class="ag-btn" data-agent="${n}" style="--ag:${ag(n).c}" title="${n}: ${ag(n).role}" aria-label="Show only ${n}">${ic(ag(n).ic)}<i class="live"></i></button>`); }); }
$('.rail-h small') && ($('.rail-h small').textContent = `${AI.team.length} AI helpers working for ${ME.biz}`);
setTimeout(() => AI.add({ agent: 'Recovery Agent', status: 'wait', text: `Found <b>${openClaims().length} claims worth ${peso(toRecover())}</b> that couriers and platforms owe you. The Flash Express one must be filed by Dec 21.`, impact: `${peso(toRecover())} to get back`, acts: [{ k: 'ok', label: 'Show claims', cls: 'ok', result: 'Opened Money recovery', then: () => go('recover') }] }, true), 2500);
setTimeout(() => AI.add({ agent: 'Staff Checker', status: 'wait', text: '<b>NX-10462</b> was marked packed by Paolo with no packing video, and NX-10471 weighs 60 g less than it should.', why: 'A missing item is the most common cause of refund claims.', acts: [{ k: 'ok', label: 'Open staff checks', cls: 'ok', result: 'Opened Staff checks', then: () => go('checks') }] }, true), 9000);

function startTour() {
  go('overview');
  document.querySelector('#daily-detail').open=true;
  tour([
    { el: '.top', title: 'Everything is grouped', text: 'Sell, Money, Grow, Team and Setup. Open All tools to see every page or change the menu size.' },
    { el: '.ask', title: 'Not sure where something is?', text: 'Type it here in your own words, like “unpaid COD” or “magkano ibebenta”. Press / anytime.' },
    { el: '#performance', title: 'Today in 10 seconds', text: 'What you kept, what needs you, and money you can still get back. Tap any card.' },
    { el: '#attention', title: 'Your to-do list', text: 'Verity picks the most important things each morning. Tick them off.' },
    { el: '#alerts', title: 'Your AI team', text: 'Each helper has a color. Green “Done” cards can be undone. Purple “Needs your OK” cards wait for you.' }
  ], () => NX.put('toured', true));
}
if (IS_PARTNER) { readOnly('Partners'); go('partner'); }
else if (!ME.demo && !NX.get('toured', false)) setTimeout(startTour, 800);
