Object.assign(ICONS, { cart: '<path d="M3 4h2l2.4 11h10.8L21 7H6.2"/><circle cx="9" cy="19" r="1.6"/><circle cx="17" cy="19" r="1.6"/>', plus: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>' });
const BTYPES = [
  ['ecom', 'E-commerce', 'Shopee, TikTok Shop, Lazada and social selling', '#9a8bff', 'cart', 1],
  ['logi', 'Logistics', 'Couriers, delivery fleets and trucking', '#5ee6ff', 'truck', 0],
  ['clinic', 'Clinic', 'Dental, medical and aesthetic clinics', '#ff7eb6', 'plus', 0],
  ['realty', 'Real estate', 'Brokers, agents and property managers', '#ffb547', 'building', 0]
];
const NEEDS = { logi: ['Track deliveries', 'Riders and drivers', 'COD remittance', 'Billing clients'], clinic: ['Appointments', 'Patient records', 'Billing and HMO', 'Reminders by SMS or Messenger'], realty: ['Leads from Facebook', 'Property listings', 'Commissions', 'Payment schedules'] };
const CHS = ['TikTok Shop', 'Shopee', 'Lazada', 'Facebook', 'Instagram', 'Own website'];
const VOL = [['Under 300', 'Starter', 1499], ['300 to 1,500', 'Growth', 3999], ['1,500 to 5,000', 'Professional', 7999], ['Over 5,000', 'Enterprise', 0]];
document.body.innerHTML = document.body.innerHTML
  .replace('${CHANNELS}', CHS.map((c, i) => `<input type="checkbox" id="c${i}" name="ch" value="${c}" ${i < 2 ? 'checked' : ''}><label for="c${i}">${c}</label>`).join(''))
  .replace('${TYPES}', BTYPES.map((t, i) => `<label class="type" style="--bc:${t[3]}"><input type="radio" name="btype" value="${t[0]}" ${i === 0 ? 'checked' : ''}><span class="tb"><span class="bicon" data-ic="${t[4]}"></span><b>${t[1]}</b><small>${t[2]}</small><span class="${t[5] ? 'tag-live' : 'tag-soon'}">${t[5] ? 'Available now' : 'Coming soon · join waitlist'}</span></span></label>`).join(''))
  .replace('${VOLUMES}', VOL.map((v, i) => `<input type="radio" id="v${i}" name="vol" value="${i}" ${i === 1 ? 'checked' : ''}><label for="v${i}">${v[0]}</label>`).join(''));
function rec() { const v = VOL[+($('#signup [name=vol]:checked') || {}).value || 0]; $('#rec').innerHTML = v[2] ? `Suggested plan: <b>${v[1]}</b> · ${peso(v[2])} a month after your trial. You can change it anytime.` : 'Suggested: <b>Enterprise</b>. We will contact you to set up custom limits.'; return v; }
document.addEventListener('change', e => { if (e.target.name === 'vol') rec(); });
$$('[data-mode]').forEach(b => b.onclick = () => { const s = b.dataset.mode === 'signup'; if(addingFor){addingFor=null;step(1,true);$('#back1').style.display=''} $$('[data-mode]').forEach(x => x.classList.toggle('on', x === b)); $('#login').hidden = s; $('#signup').hidden = !s; $('#pickrole').hidden = true; });
$('#login').onsubmit = async e => { e.preventDefault(); $('#login').hidden = true; $('#pickrole').hidden = false; toast('Logged in'); };
let addingFor = null;
function step(n, force) {
  const cur = $$('[data-step]').find(x => !x.hidden);
  const order = { 1: 1, 2: 2, w: 3, 3: 3, 4: 4 };
  if (!force && order[n] > order[cur.dataset.step]) { const bad = $$('input[required]', cur).find(i => !i.checkValidity()); if (bad) { bad.reportValidity(); return; } }
  $$('[data-step]').forEach(x => x.hidden = x.dataset.step != n);
  $$('.steps i').forEach((x, i) => x.classList.toggle('on', i < order[n]));
  if (n == 4) { const v = rec(); $('#done-text').textContent = `${$('#sb').value} is ready. We set up your dashboard for ${$$('[name=ch]:checked').map(x => x.value).join(', ') || 'your channels'}.`; $('#done-plan').textContent = v[2] ? `Then ${v[1]} at ${peso(v[2])} a month` : 'We will contact you about Enterprise'; }
  const f = $('[data-step="' + n + '"] input:not([type=radio]):not([type=checkbox])'); f && f.focus();
}
function pickType() {
  const t = BTYPES.find(x => x[0] === $('[name=btype]:checked').value);
  if (t[5]) return step(3);
  $('#w-title').textContent = `Verity for ${({ logi: 'logistics', clinic: 'clinics', realty: 'real estate' })[t[0]]} is coming soon`;
  $('#wneeds').innerHTML = NEEDS[t[0]].map((n, i) => `<input type="checkbox" id="wn${i}" value="${n}"><label for="wn${i}">${n}</label>`).join('');
  $('#wdone').hidden = true; $('#wjoin').disabled = false; step('w');
}
function joinWait() {
  const t = BTYPES.find(x => x[0] === $('[name=btype]:checked').value), name = $('#wb').value || 'Your business';
  $('#wdone').hidden = false; $('#wjoin').disabled = true;
  $('#wdone').innerHTML = `<b>${esc(name)} is on the ${t[1]} waitlist.</b> We will email you when it opens. If you also sell online, you can set up an e-commerce business now.<div class="row" style="margin-top:10px"><button type="button" class="btn sm" onclick="document.querySelector('[name=btype]').checked=true;step(3)">Set up e-commerce too</button></div>`;
  toast(`Added to the ${t[1]} waitlist`);
}
function addBiz() { $$('[data-mode]')[1].click(); addingFor=NX.find($('#le').value); step(2, true); $('#back1').style.display = 'none'; toast('Add a business to your account'); }
document.addEventListener('click', e => { const s = e.target.closest('[data-soon]'); if (s) { e.preventDefault(); toast(`Verity for ${s.dataset.soon.toLowerCase()} is coming soon. You are on the waitlist.`); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-next]'); if (b) step(+b.dataset.next); });
$('#signup').onsubmit = e => e.preventDefault();
rec(); paintIcons();

/* ===== login v4: working fake accounts saved in this browser ===== */
(function () {
  const st = document.createElement('style');
  st.textContent = `.demo-acc{margin-top:18px;border:1px dashed var(--line2);border-radius:14px;padding:12px}
  .demo-acc b.h{font-size:.8rem;font-weight:600;display:block;margin-bottom:8px}
  .demo-acc button{all:unset;cursor:pointer;display:flex;gap:10px;align-items:center;width:100%;box-sizing:border-box;padding:8px;border-radius:10px;font-size:.82rem}
  .demo-acc button:hover,.demo-acc button:focus-visible{background:rgba(139,123,255,.12)}
  .demo-acc small{display:block;color:var(--muted);font-size:.72rem}
  .demo-acc .r{margin-left:auto;font-size:.7rem;color:var(--muted)}
  .err{color:var(--bad);font-size:.82rem;margin-top:8px;min-height:1em}
  .resume{display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid rgba(61,220,151,.35);background:rgba(61,220,151,.07);border-radius:12px;margin-bottom:14px;font-size:.84rem}`;
  document.head.appendChild(st);
})();
$('.fine').textContent = 'Mockup: accounts you create are saved only in this browser. Use fictional details only.';
$('#le').value = ''; $('#lp').value = ''; $('#le').placeholder = 'member16@example.test'; $('#lp').placeholder = 'Your password';
$('#login button.pri').insertAdjacentHTML('beforebegin', '<div class="err" id="lerr" role="alert"></div>');
const DEMO = [['owner@example.test', 'Kenneth', 'Owner', 'Sees everything, approves AI actions', 'linear-gradient(140deg,#a597ff,#6fd9ff)', 'KR'],
  ['staff@example.test', 'Maria', 'Staff', 'Packs orders, answers chats, counts stock', 'linear-gradient(140deg,#6ee7c8,#4de0ff)', 'MS'],
  ['partner@example.test', 'Liza', 'Partner, 40% owner', 'Reads every number, cannot change anything', 'linear-gradient(140deg,#ff7eb6,#ffb547)', 'LR'],
  ['hq@example.test', 'JP', 'Verity team', 'Sees all owners and businesses', 'linear-gradient(140deg,#ffb547,#ff6b81)', 'JP']];
$('#login').insertAdjacentHTML('beforeend', `<div class="demo-acc"><b class="h">Demo profiles · select to fill</b>${DEMO.map(d => `<button type="button" data-demo="${d[0]}"><span class="avatar" style="background:${d[4]}">${d[5]}</span><span><b style="font-weight:500">${d[1]} · ${d[2]}</b><small>${d[3]}</small></span><span class="r">Tap to fill</span></button>`).join('')}</div>`);
document.addEventListener('click', e => { const b = e.target.closest('[data-demo]'); if (!b) return; $('#le').value = b.dataset.demo; $('#lp').value = 'sample-only'; $('#lerr').textContent = ''; $('#login button.pri').focus(); toast('Filled in. Press Log in.'); });

/* already logged in? */
const cur = NX.session();
if (cur) $('#login').insertAdjacentHTML('afterbegin', `<div class="resume"><span class="avatar">${esc(cur.ini || 'NX')}</span><div style="flex:1">Still logged in as <b>${esc(cur.name)}</b></div><button type="button" class="btn sm pri" id="resume">Continue</button><button type="button" class="btn sm ghost" id="signout">Log out</button></div>`);
$('#resume') && ($('#resume').onclick = () => NX.open(NX.home(cur.role), cur));
$('#signout') && ($('#signout').onclick = () => { NX.setSession(null); try { localStorage.removeItem(NX.skey); } catch (e) { } $('.resume').remove(); toast('Logged out'); });

function openFor(u, extra) { const s = NX.sess(u, {remember:$('#login input[type=checkbox]').checked,...extra}); toast(`Welcome, ${u.name.split(' ')[0]}!`); setTimeout(() => NX.open(NX.home(u.role), s), 400); }
$('#login').onsubmit = async e => {
  e.preventDefault();
  const u = NX.find($('#le').value), err = $('#lerr');
  if (!u) { err.textContent = 'No account with that email. Check the spelling, or create an account.'; return; }
  if ((u.demo ? $('#lp').value !== 'sample-only' : u.digest !== await demoDigest($('#lp').value,u.email))) { err.textContent = 'Incorrect entry. Select a demo profile below to fill both fields.'; $('#lp').select(); return; }
  err.textContent = '';
  if (u.role !== 'owner') return openFor(u);
  const shops=NX.getShops(u);
  const others = u.email === 'owner@example.test' ? [['Pulo Clinic', 'Clinic · on the waitlist']] : (NX.load().waitlist || []).filter(w => w.email === u.email).map(w => [w.biz, `${w.typeName} · on the waitlist`]);
  $('#pickrole h2 + p').textContent = others.length+shops.length ? `You own ${others.length + shops.length + 1} businesses. Pick one to open.` : 'Pick a business to open.';
  const roles = $('#pickrole .roles');
  roles.innerHTML = `<a href="#" data-openbiz><span class="bicon" style="--bc:#9a8bff">${ic('cart')}</span><div><b>${esc(u.biz)}</b><small>E-commerce · ${esc(u.plan || 'Growth')} plan</small></div><span class="chip v">Open</span></a>` + others.map(o => `<a href="#" data-soon="${esc(o[1].split(' ')[0])}"><span class="bicon" style="--bc:#ff7eb6">${ic('plus')}</span><div><b>${esc(o[0])}</b><small>${esc(o[1])}</small></div><span class="chip">Coming soon</span></a>`).join('');
  $('[data-openbiz]').onclick = ev => { ev.preventDefault(); openFor(u); };
  for(const shop of shops){
    const link=$('[data-openbiz]').cloneNode(true);
    link.removeAttribute('data-openbiz');
    $('b',link).textContent=shop.biz;
    $('small',link).textContent='E-commerce · '+shop.plan+' plan';
    link.onclick=e=>{e.preventDefault();openFor({...u,...shop})};
    roles.append(link);
  }
  const sc = $$('#pickrole .roles')[1]; if (sc) { sc.previousElementSibling.remove(); sc.remove(); }
  $('#login').hidden = true; $('#pickrole').hidden = false; toast('Logged in');
};

/* signup: real (fake) account */
const _step = step;
step = async function (n, force) {
  const cur = $$('[data-step]').find(x => !x.hidden);
  if (n == 2 && cur && cur.dataset.step === '1' && !force) {
    const bad = $$('input[required]', cur).find(i => !i.checkValidity()); if (bad) { bad.reportValidity(); return; }
    if (NX.find($('#se').value)) { $('#se').setCustomValidity('This email already has an account. Log in instead.'); $('#se').reportValidity(); $('#se').oninput = () => $('#se').setCustomValidity(''); return; }
  }
  _step(n, force);
  if (n == 4 && !$('[data-step="4"]').hidden) {
    const v = rec(), name = $('#sn').value || 'New Owner', email = $('#se').value, biz = $('#sb').value || 'My Store';
    if(addingFor) {
      const db=NX.load(), shops=NX.getShops(addingFor);
      const shop={biz,plan:v[1],demo:false,share:100};
      if(addingFor.biz===biz||shops.some(s=>s.biz===biz)){step(3,true);toast('Choose a different business name');return}
      db.data['shops:'+addingFor.id]=[...shops,shop];NX.save(db);
      $('[data-step="4"] a.btn.pri').onclick=e=>{e.preventDefault();openFor({...addingFor,...shop},{isNew:true})};
      return;
    }
    if (!email) return;
    let u = NX.find(email);
    if (!u) u = NX.addUser({ name, email, digest: await demoDigest($('#sp').value,email), role: 'owner', biz, plan: v[1] === 'Enterprise' ? 'Professional' : v[1], share: 100, cat: $('[name=cat]').value, channels: $$('[name=ch]:checked').map(x => x.value) });
    $('#done-text').textContent = `${biz} is ready, ${name.split(' ')[0]}. Your login is ${email}. We loaded sample data so you can try everything first.`;
    const a = $('[data-step="4"] a.btn.pri'); a.textContent = 'Open my dashboard'; a.onclick = ev => { ev.preventDefault(); openFor(u, { isNew: true }); };
  }
};
const _join = joinWait;
joinWait = function () {
  _join();
  const t = BTYPES.find(x => x[0] === $('[name=btype]:checked').value), db = NX.load();
  db.waitlist.push({ name: addingFor?.name || $('#sn').value, email: addingFor?.email || $('#se').value, biz: $('#wb').value || 'New business', city: $('#wc').value, type: t[0], typeName: t[1], needs: $$('#wneeds input:checked').map(x => x.value) });
  NX.save(db);
};
