/* ===== v2 shared: icons, AI team, product art, video clips, trend radar, live console ===== */
Object.assign(ICONS, {
  play: '<path d="M7 4l13 8-13 8z"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/><circle cx="12" cy="12" r="1"/>',
  live: '<circle cx="12" cy="12" r="2.5"/><path d="M7.8 7.8a6 6 0 000 8.4M16.2 7.8a6 6 0 010 8.4M4.9 4.9a10 10 0 000 14.2M19.1 4.9a10 10 0 010 14.2"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9v.01M18 15v.01"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  gauge: '<path d="M4 18a8 8 0 1116 0"/><path d="M12 18l4-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>'
});

/* ---------- AI team: who does what, in plain words ---------- */
const AGENTS = {
  'Customer Service': { c: '#ff7eb6', ic: 'chat', role: 'Replies to buyers on chat' },
  'Ads Analyst': { c: '#9a8bff', ic: 'ads', role: 'Checks if ads make money' },
  'Financial Analyst': { c: '#3ddc97', ic: 'profit', role: 'Counts your real profit' },
  'Inventory Monitor': { c: '#ffb547', ic: 'box', role: 'Watches stock levels' },
  'Ops Monitor': { c: '#5ee6ff', ic: 'truck', role: 'Watches deliveries and returns' },
  'Trend Scout': { c: '#c08bff', ic: 'radar', role: 'Spots trends on social media' },
  'Product Research': { c: '#c08bff', ic: 'compass', role: 'Finds products to sell' },
  'Creative Assistant': { c: '#ffa26b', ic: 'wand', role: 'Drafts ads and videos' },
  'Risk Checker': { c: '#ff6b81', ic: 'shield', role: 'Spots risky COD orders' },
  'Fee Watcher': { c: '#ffd166', ic: 'tag', role: 'Watches platform fees' },
  'Cash Planner': { c: '#3ddcc0', ic: 'cash', role: 'Plans your cash' },
  'Live Assistant': { c: '#ff5a7a', ic: 'live', role: 'Helps during live selling' },
  'Store Sync': { c: '#6fb6ff', ic: 'plug', role: 'Keeps stores in sync' },
  'Data Checker': { c: '#a0a6bd', ic: 'upload', role: 'Checks imported files' }
};
const ag = n => AGENTS[n] || { c: '#9a8bff', ic: 'spark', role: 'Verity AI' };
const agAv = n => `<span class="ag-av" style="--ag:${ag(n).c}">${ic(ag(n).ic)}</span>`;

AI.agent = null;
AI.team = Object.keys(AGENTS);
AI.render = function (freshId) {
  const feed = $('#feed'); if (!feed) return;
  const list = this.items.filter(i => (this.filter === 'all' || (this.filter === 'wait' ? i.status === 'wait' : i.status !== 'wait')) && (!this.agent || i.agent === this.agent));
  const mode = i => i.status === 'wait' ? ['wait', 'Needs your OK'] : i.status === 'run' ? ['run', 'Working…'] : i.fyi ? ['fyi', 'For your info'] : ['done', 'Done by AI'];
  feed.innerHTML = list.length ? list.map(i => {
    const [m, ml] = mode(i), a = ag(i.agent);
    return `<article class="ai ${i.status === 'wait' ? 'wait' : ''} ${i.id === freshId ? 'new' : ''}" style="--ag:${a.c}">
      <div class="ai-head">${agAv(i.agent)}<div><b>${esc(i.agent)}</b><small>${esc(a.role)}</small></div><span class="mode ${m}">${ml}</span></div>
      <p>${i.text}</p>
      ${i.status === 'run' ? '<div class="steps"><span class="on">Reading data</span><span class="s2">Checking</span><span class="s3">Deciding</span></div>' : ''}
      ${i.impact ? `<span class="impact ${i.impactWarn ? 'warn' : ''}">${esc(i.impact)}</span>` : ''}
      ${i.why ? `<details><summary>Why?</summary><div class="why">${i.why}</div></details>` : ''}
      ${i.acts ? `<div class="acts">${i.acts.map(x => `<button class="btn sm ${x.cls || ''}" data-ai="${i.id}" data-k="${x.k}">${esc(x.label)}</button>`).join('')}</div>` : ''}
      ${i.result ? `<div class="res ${i.resultCls || 'good'}">✓ ${esc(i.result)}</div>` : ''}
      <div class="ai-foot"><time>${this.ago(i.t)}</time>${i.undo && i.status === 'done' && !i.undone ? `<button data-undo="${i.id}">Undo</button>` : ''}${i.undone ? '<span>Undone</span>' : ''}</div>
    </article>`;
  }).join('') : '<p class="mu" style="padding:20px;text-align:center;font-size:.84rem">Nothing here yet.</p>';
  const w = this.items.filter(i => i.status === 'wait').length;
  $('#ai-wait') && ($('#ai-wait').textContent = w);
  $('#ai-done') && ($('#ai-done').textContent = this.done + this.items.filter(i => i.status === 'done').length);
  $$('[data-ai-badge]').forEach(b => { b.textContent = w; b.hidden = !w; });
  $$('.ag-btn').forEach(b => { const busy = this.items.some(i => i.agent === b.dataset.agent && i.status === 'run'); b.querySelector('.live').classList.toggle('busy', busy); b.classList.toggle('on', this.agent === b.dataset.agent); });
  if (window.drawAgentsNow) window.drawAgentsNow();
};
function setupRail(team) {
  if (team) AI.team = team;
  const h = $('.rail-h'); if (!h || $('.ai-legend')) return;
  h.insertAdjacentHTML('beforeend', `<div class="ai-legend"><span><i style="background:var(--good)"></i>Done by AI, you can undo</span><span><i style="background:var(--brand)"></i>Needs your OK</span><span><i style="background:var(--brand2)"></i>Working now</span></div>`);
  $('.rail-filter').insertAdjacentHTML('afterend', `<div class="team-row" aria-label="Filter by AI helper">${AI.team.map(n => `<button class="ag-btn" data-agent="${esc(n)}" style="--ag:${ag(n).c}" title="${esc(n)}: ${esc(ag(n).role)}" aria-label="Show only ${esc(n)}">${ic(ag(n).ic)}<i class="live"></i></button>`).join('')}</div>`);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.ag-btn'); if (b) { AI.agent = AI.agent === b.dataset.agent ? null : b.dataset.agent; AI.render(); toast(AI.agent ? `Showing only ${AI.agent}` : 'Showing all AI helpers'); }
  const u = e.target.closest('[data-undo]'); if (u) { const it = AI.items.find(x => x.id === u.dataset.undo); if (it) { it.undone = true; AI.render(); toast(`Undone. ${it.agent} will ask you first next time.`); } }
});

/* ---------- product art: drawn product "photos" ---------- */
let artN = 0;
const PAL = {
  peach: ['#ffd8c2', '#ff9f7a', '#fff4ec', '#ff7a59'], rose: ['#ffd3e2', '#ff8fb8', '#fff0f5', '#e2457f'], mint: ['#ccf5e6', '#6fd8b3', '#f2fffa', '#1f9e74'],
  sky: ['#cfe8ff', '#7ab8ff', '#f2f8ff', '#2f6fd6'], lilac: ['#e5dcff', '#a58bff', '#f7f3ff', '#6b4fe0'], sun: ['#fff0bf', '#ffc94d', '#fffaf0', '#e09100'],
  cherry: ['#ffd0d6', '#ff5a74', '#fff1f3', '#c4143a'], sand: ['#f3e5d3', '#d6b48f', '#fffaf3', '#8a6236'], night: ['#d9ddff', '#6c75c9', '#eef0ff', '#2c337a']
};
function art(kind, pal = 'peach', slice = false) {
  const [b1, b2, w, a] = PAL[pal] || PAL.peach, id = 'g' + (++artN);
  const label = (x, y, wd, h) => `<rect x="${x}" y="${y}" width="${wd}" height="${h}" rx="4" fill="${w}" opacity=".92"/><rect x="${x + 6}" y="${y + 7}" width="${wd * .55}" height="4" rx="2" fill="${a}"/><rect x="${x + 6}" y="${y + 15}" width="${wd * .7}" height="3" rx="1.5" fill="${a}" opacity=".45"/>`;
  const shapes = {
    serum: `<rect x="86" y="52" width="28" height="22" rx="4" fill="#2b2b38"/><ellipse cx="100" cy="46" rx="11" ry="12" fill="#2b2b38"/><rect x="70" y="72" width="60" height="98" rx="14" fill="url(#${id}b)"/>${label(78, 110, 44, 26)}<rect x="74" y="78" width="8" height="70" rx="4" fill="#fff" opacity=".35"/>`,
    jar: `<rect x="52" y="86" width="96" height="24" rx="7" fill="${a}"/><rect x="48" y="106" width="104" height="62" rx="16" fill="url(#${id}b)"/>${label(70, 122, 60, 26)}<rect x="56" y="112" width="8" height="46" rx="4" fill="#fff" opacity=".35"/>`,
    tube: `<path d="M78 44h44l-4 106H82z" fill="url(#${id}b)"/><rect x="76" y="38" width="48" height="10" rx="3" fill="${a}" opacity=".7"/><rect x="72" y="148" width="56" height="26" rx="7" fill="${a}"/>${label(86, 82, 28, 34)}<rect x="84" y="50" width="6" height="90" rx="3" fill="#fff" opacity=".35"/>`,
    lip: `<g transform="rotate(-10 100 110)"><rect x="80" y="74" width="26" height="94" rx="9" fill="url(#${id}b)"/><rect x="79" y="38" width="28" height="40" rx="6" fill="#2b2b38"/><rect x="84" y="80" width="5" height="70" rx="2.5" fill="#fff" opacity=".4"/></g><g transform="rotate(12 120 120)"><rect x="112" y="86" width="22" height="82" rx="8" fill="${a}"/><rect x="111" y="56" width="24" height="34" rx="6" fill="#2b2b38"/></g>`,
    toner: `<rect x="86" y="34" width="28" height="28" rx="6" fill="${a}"/><rect x="70" y="58" width="60" height="112" rx="18" fill="url(#${id}b)"/>${label(78, 100, 44, 30)}<rect x="76" y="66" width="8" height="84" rx="4" fill="#fff" opacity=".35"/>`,
    mist: `<rect x="90" y="40" width="20" height="24" rx="4" fill="#2b2b38"/><rect x="108" y="46" width="12" height="6" rx="2" fill="#2b2b38"/><circle cx="132" cy="44" r="3" fill="${a}" opacity=".5"/><circle cx="142" cy="38" r="2.5" fill="${a}" opacity=".35"/><circle cx="140" cy="52" r="2" fill="${a}" opacity=".35"/><rect x="72" y="62" width="56" height="108" rx="12" fill="url(#${id}b)"/>${label(80, 104, 40, 28)}<rect x="78" y="70" width="7" height="80" rx="3.5" fill="#fff" opacity=".35"/>`,
    gift: `<rect x="46" y="92" width="108" height="76" rx="8" fill="url(#${id}b)"/><rect x="40" y="76" width="120" height="22" rx="6" fill="${a}"/><rect x="93" y="76" width="14" height="92" fill="${w}"/><path d="M100 76c-14-22-34-14-28-4 4 6 18 4 28 4zM100 76c14-22 34-14 28-4-4 6-18 4-28 4z" fill="${w}"/>`,
    patch: `<rect x="52" y="50" width="96" height="120" rx="12" fill="url(#${id}b)"/>${[0, 1, 2].map(r => [0, 1, 2].map(c => `<circle cx="${74 + c * 26}" cy="${82 + r * 28}" r="9" fill="${w}" opacity=".85"/>`).join('')).join('')}`,
    tumbler: `<rect x="66" y="40" width="64" height="18" rx="6" fill="${a}"/><rect x="104" y="22" width="6" height="24" rx="3" fill="${a}"/><path d="M68 56h60l-8 114H76z" fill="url(#${id}b)"/><path d="M128 74c22 0 22 50 0 50" stroke="${a}" stroke-width="9" fill="none"/><rect x="76" y="62" width="7" height="96" rx="3.5" fill="#fff" opacity=".35"/>`,
    fan: `<circle cx="100" cy="76" r="44" fill="url(#${id}b)"/><circle cx="100" cy="76" r="36" fill="${w}" opacity=".5"/>${[0, 72, 144, 216, 288].map(d => `<ellipse cx="100" cy="56" rx="8" ry="18" fill="${a}" opacity=".75" transform="rotate(${d} 100 76)"/>`).join('')}<circle cx="100" cy="76" r="7" fill="${a}"/><rect x="92" y="118" width="16" height="54" rx="7" fill="${a}"/>`,
    case: `<rect x="66" y="34" width="68" height="136" rx="16" fill="url(#${id}b)"/><rect x="74" y="42" width="30" height="34" rx="9" fill="#2b2b38"/><circle cx="83" cy="52" r="5" fill="#555"/><circle cx="95" cy="66" r="5" fill="#555"/><circle cx="100" cy="122" r="20" fill="none" stroke="${w}" stroke-width="4" opacity=".8"/>`
  };
  return `<svg viewBox="0 0 200 200" ${slice ? 'preserveAspectRatio="xMidYMid slice"' : ''} role="img" aria-label="${esc(kind)} product picture"><defs><linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${w}"/><stop offset=".55" stop-color="${b2}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><rect width="200" height="200" fill="url(#${id}a)"/><circle cx="150" cy="40" r="46" fill="#fff" opacity=".22"/><circle cx="34" cy="160" r="30" fill="#fff" opacity=".14"/><ellipse cx="100" cy="176" rx="56" ry="8" fill="#000" opacity=".12"/>${shapes[kind] || shapes.serum}</svg>`;
}
const artBox = (kind, pal, cls = '') => `<span class="art ${cls}">${art(kind, pal)}</span>`;
function clip(t, { paused = false, live = false } = {}) {
  return `<div class="clip ${paused ? 'paused' : ''}" data-clip="${t.id || ''}"><div class="stage">${art(t.kind, t.pal, true)}</div><div class="shade"></div>
    ${live ? '' : `<div class="who"><i></i>${esc(t.creator || '@creator')}<span style="margin-left:auto">${esc(t.views || '')} views</span></div><span class="tag">Top video for this trend · sample</span>
    <div class="cap">${(t.hooks || []).slice(0, 3).map(h => `<span>${esc(h)}</span>`).join('')}</div>
    <div class="meta"><span>♥ ${esc(t.likes || '')}</span><span>0:15</span></div><div class="prog"><i></i></div>`}
    <div class="play"><b>▶</b></div></div>`;
}
document.addEventListener('click', e => { const c = e.target.closest('.sheet .clip'); if (c) c.classList.toggle('paused'); });

/* ---------- sheet: big overlay for details and videos ---------- */
function sheet(html, wide) {
  let ov = $('#sheet'); if (!ov) { ov = document.createElement('div'); ov.id = 'sheet'; ov.className = 'sheet-ov'; document.body.appendChild(ov); ov.onclick = e => { if (e.target === ov) closeSheet(); }; }
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" style="${wide === false ? 'width:min(560px,100%)' : ''}"><button class="btn sm ghost x" onclick="closeSheet()" aria-label="Close">${ic('x')}</button>${html}</div>`;
  ov.classList.add('on'); paintIcons(ov);
}
function closeSheet() { const o = $('#sheet'); o && o.classList.remove('on'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

function confetti() {
  const w = document.createElement('div'); w.className = 'confetti';
  const cs = ['#9a8bff', '#5ee6ff', '#3ddc97', '#ff7eb6', '#ffb547'];
  w.innerHTML = Array.from({ length: 70 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${cs[i % 5]};animation-delay:${Math.random() * .5}s"></i>`).join('');
  document.body.appendChild(w); setTimeout(() => w.remove(), 2400);
}

/* ---------- sync health pill in the top bar ---------- */
function syncPill(onclick) {
  const top = $('.top .spacer'); if (!top) return;
  top.insertAdjacentHTML('afterend', `<button class="pill" id="sync-pill" title="Sync health"><i class="dot"></i>All connections healthy</button>`);
  $('#sync-pill').onclick = onclick;
}
const STORES = [
  ['TikTok Shop', '#ff2d6f', '4 min ago', 'ok', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ['Shopee', '#ff6a2b', '12 min ago', 'ok', [1, 1, 1, 1, 1, 1, 2, 1, 1, 3, 1, 1, 1, 1]],
  ['Messenger and Instagram', '#3b82f6', '1 min ago', 'ok', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ['J&T Express', '#ef4444', '30 min ago', 'ok', [1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1]]
];
const syncRows = () => STORES.map(s => `<div class="sync"><span class="logo-sq" style="background:${s[1]};color:#fff">${s[0][0]}</span><div style="min-width:150px"><b style="font-weight:500">${s[0]}</b><div class="mini">Last synced ${s[2]}</div></div><div class="uptime" title="Last 14 days">${s[4].map(x => `<i class="${x === 2 ? 'w' : x === 3 ? 'b' : ''}"></i>`).join('')}</div><span class="chip v" style="margin-left:auto">Healthy</span></div>`).join('');

/* ---------- Trend Radar data ---------- */
const TRENDS = [
  { id: 't1', name: 'Tinted sunscreen SPF 50', cat: 'Beauty', kind: 'tube', pal: 'peach', sig: 'strong', sl: 'Strong opportunity', up: 180, pts: [8, 9, 12, 15, 22, 30, 41, 55], price: 399, cost: 85, ads: 70, sellers: 42, comp: 24, fit: 1, moq: 200, sup: 'OEM supplier, Guangzhou', lead: '10 days', creator: '@sample.studio', views: '1.2M', likes: '84.1K', hooks: ['No white cast, even on morena skin', 'Sunscreen + light coverage in 1 step', 'Survived a commute in 34°C heat'], why: 'Searches tripled in 6 weeks and only 42 sellers carry it in the Philippines. It fits your beauty store and your buyers already buy Vitamin C Serum.', src: ['TikTok Creative Center', 'Google Trends', 'Verity sellers (anonymous)'] },
  { id: 't2', name: 'Vanilla body mist', cat: 'Beauty', kind: 'mist', pal: 'sand', sig: 'strong', sl: 'Strong opportunity', up: 120, pts: [10, 11, 13, 17, 21, 28, 34, 42], price: 299, cost: 60, ads: 60, sellers: 65, comp: 30, fit: 1, moq: 150, sup: 'Local fragrance maker, Laguna', lead: '5 days', creator: '@sample.studio', views: '860K', likes: '51.3K', hooks: ['Smell expensive for under ₱300', 'The "who is wearing that" scent', 'Layer it with your lotion'], why: 'Gift season boosts fragrance. A local supplier means a short wait and low risk.', src: ['TikTok Creative Center', 'Meta Ad Library'] },
  { id: 't3', name: 'Holiday skincare gift set', cat: 'Beauty', kind: 'gift', pal: 'rose', sig: 'season', sl: 'Seasonal: sell before Dec 20', up: 240, pts: [4, 5, 6, 9, 14, 24, 38, 52], price: 899, cost: 330, ads: 120, sellers: 150, comp: 48, fit: 1, moq: 60, sup: 'Bundle your own products', lead: '2 days', creator: '@sample.studio', views: '2.4M', likes: '132K', hooks: ['Last-minute gift that looks premium', 'Unboxing the Christmas set', 'Serum + cream + toner in one box'], why: 'You can bundle Vitamin C Serum, Hydra Cream and Glow Toner. No new supplier needed. Demand drops sharply after Dec 24.', src: ['Google Trends', 'Verity sellers (anonymous)'] },
  { id: 't4', name: 'Ceramide barrier cream', cat: 'Beauty', kind: 'jar', pal: 'sky', sig: 'good', sl: 'Good opportunity', up: 70, pts: [14, 15, 17, 18, 21, 24, 27, 30], price: 449, cost: 110, ads: 85, sellers: 90, comp: 40, fit: 1, moq: 200, sup: 'OEM supplier, Seoul', lead: '14 days', creator: '@sample.studio', views: '540K', likes: '29.8K', hooks: ['Fix a damaged skin barrier in 7 days', 'Dermatologist-style routine, drugstore price', 'Before and after: redness'], why: 'Steady growth for 8 weeks. Longer supplier wait, so order early.', src: ['Google Trends', 'TikTok Creative Center'] },
  { id: 't5', name: 'Rice water toner', cat: 'Beauty', kind: 'toner', pal: 'mint', sig: 'good', sl: 'Good opportunity', up: 60, pts: [18, 19, 20, 22, 24, 26, 28, 31], price: 329, cost: 80, ads: 70, sellers: 120, comp: 52, fit: 1, moq: 200, sup: 'OEM supplier, Guangzhou', lead: '10 days', creator: '@sample.studio', views: '410K', likes: '22.6K', hooks: ['The glass skin step you skip', 'Rice water, but make it skincare', '30 days of this toner'], why: 'Similar to your Glow Toner buyers. Medium competition.', src: ['TikTok Creative Center'] },
  { id: 't6', name: 'Cherry lip oil', cat: 'Beauty', kind: 'lip', pal: 'cherry', sig: 'crowd', sl: 'Crowded', up: 95, pts: [20, 24, 30, 38, 44, 48, 50, 51], price: 249, cost: 55, ads: 75, sellers: 310, comp: 82, fit: 1, moq: 300, sup: 'OEM supplier, Yiwu', lead: '12 days', creator: '@sample.studio', views: '3.1M', likes: '210K', hooks: ['Juicy lips in one swipe', 'Lip oil that does not feel sticky', 'Swatching 5 shades'], why: 'Very popular, but 310 sellers already compete and ads are expensive. Your profit per order would be small.', src: ['TikTok Creative Center', 'Meta Ad Library'] },
  { id: 't7', name: 'Pimple patches, 36 dots', cat: 'Beauty', kind: 'patch', pal: 'lilac', sig: 'crowd', sl: 'Crowded', up: 15, pts: [30, 31, 30, 32, 31, 33, 34, 34], price: 149, cost: 28, ads: 40, sellers: 210, comp: 75, fit: 1, moq: 500, sup: 'OEM supplier, Shenzhen', lead: '12 days', creator: '@sample.studio', views: '290K', likes: '14.2K', hooks: ['Overnight pimple rescue', 'Invisible under makeup', 'Peel-off satisfaction'], why: 'Steady but flat. Low price leaves little profit after fees and ads.', src: ['Google Trends'] },
  { id: 't8', name: '40 oz insulated tumbler', cat: 'Home', kind: 'tumbler', pal: 'night', sig: 'crowd', sl: 'Peaking now', up: 5, pts: [40, 46, 52, 55, 56, 55, 54, 53], price: 549, cost: 210, ads: 110, sellers: 380, comp: 86, fit: 0, moq: 100, sup: 'Factory, Zhejiang', lead: '20 days', creator: '@sample.studio', views: '1.8M', likes: '96K', hooks: ['Ice still there after 12 hours', 'Desk setup glow-up', 'The tumbler everyone asks about'], why: 'Interest has stopped growing. By the time stock arrives in 20 days, it may be fading.', src: ['Google Trends', 'TikTok Creative Center'] },
  { id: 't9', name: 'Mini neck fan', cat: 'Gadgets', kind: 'fan', pal: 'sky', sig: 'avoid', sl: 'Fading', up: -35, pts: [50, 48, 44, 40, 36, 33, 30, 28], price: 399, cost: 150, ads: 120, sellers: 540, comp: 92, fit: 0, moq: 100, sup: 'Factory, Shenzhen', lead: '15 days', creator: '@sample.studio', views: '700K', likes: '31K', hooks: ['Hands-free cooling', 'Commute must-have', 'Battery test: 8 hours'], why: 'Cooler months lower demand. Check again around March.', src: ['Google Trends'] },
  { id: 't10', name: 'Magnetic phone case', cat: 'Gadgets', kind: 'case', pal: 'lilac', sig: 'crowd', sl: 'Crowded', up: 10, pts: [44, 45, 45, 46, 46, 47, 47, 48], price: 199, cost: 45, ads: 60, sellers: 900, comp: 95, fit: 0, moq: 200, sup: 'Factory, Shenzhen', lead: '12 days', creator: '@sample.studio', views: '450K', likes: '18K', hooks: ['Snaps on, stays on', 'Drop test from 2 meters', 'Matches every outfit'], why: 'Too many sellers. Profit after ads is thin.', src: ['Meta Ad Library'] }
];
const tcalc = t => { const fees = Math.round(t.price * .12 + 5), ship = 20, rts = Math.round(t.price * .04), pack = 10; return { fees, ship, rts, pack, profit: t.price - t.cost - fees - ship - rts - t.ads - pack }; };
const SIGCLS = { strong: 'sig-strong', good: 'sig-good', season: 'sig-season', crowd: 'sig-crowd', avoid: 'sig-avoid' };
const compColor = c => c < 40 ? 'var(--good)' : c < 70 ? 'var(--cod)' : 'var(--bad)';
const tspark = (pts, col) => { const mx = Math.max(...pts), mn = Math.min(...pts), w = 90, h = 26; const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(i / (pts.length - 1) * w).toFixed(1)} ${(h - 2 - (p - mn) / ((mx - mn) || 1) * (h - 4)).toFixed(1)}`).join(' '); return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="8-week trend"><path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round"/></svg>`; };
function trendCard(t, mode = 'admin') {
  const c = tcalc(t);
  return `<article class="tcard"><div class="pic" data-watch="${t.id}" title="Watch the top video">${artBox(t.kind, t.pal)}<span class="sig"><span class="sig-chip ${SIGCLS[t.sig]}">${esc(t.sl)}</span></span><span class="watch">▶ Watch top video</span></div>
    <div class="body"><div class="row"><h4>${esc(t.name)}</h4><span class="spacer"></span>${tspark(t.pts, t.up >= 0 ? 'var(--good)' : 'var(--bad)')}</div>
    <div class="tm"><div>People looking<b class="${t.up >= 0 ? 'good' : 'bad'}">${t.up >= 0 ? '+' : ''}${t.up}%</b></div><div>You would keep<b class="${c.profit >= 80 ? 'good' : c.profit >= 40 ? '' : 'bad'}">${peso(c.profit)}<small class="mu" style="font-weight:400;font-size:.68rem"> /order</small></b></div></div>
    <div class="comp">Competition<div class="bar"><i style="width:${t.comp}%;background:${compColor(t.comp)}"></i></div>${t.sellers} sellers</div>
    <div class="row" style="margin-top:auto"><button class="btn sm" data-trend="${t.id}">Details</button>${mode === 'staff' ? `<button class="btn sm ghost" data-film="${t.id}">I can film this</button>` : `<button class="btn sm ghost" data-wl="${t.id}">${WATCH.has(t.id) ? '★ Watching' : '☆ Watchlist'}</button>`}</div></div></article>`;
}
const WATCH = new Set(['t3']);
function openTrend(id, mode = 'admin') {
  const t = TRENDS.find(x => x.id === id), c = tcalc(t);
  const rows = [['Selling price', t.price], ['Product cost', -t.cost], ['Platform fees (about 12% + ₱5)', -c.fees], ['Shipping you cover', -c.ship], ['Allowance for returns (RTS)', -c.rts], ['Ads per order', -t.ads], ['Packaging', -c.pack]];
  sheet(`<div class="feature" style="grid-template-columns:250px 1fr">
    <div class="stack" style="gap:12px">${clip(t)}<p class="mini" style="text-align:center">Tap the video to pause. Sample preview of the kind of video that is working.</p></div>
    <div>
      <span class="sig-chip ${SIGCLS[t.sig]}">${esc(t.sl)}</span>
      <h3 style="margin:10px 0 4px">${esc(t.name)}</h3><div class="mu" style="font-size:.84rem">${t.cat} · ${t.sellers} sellers in the Philippines · people looking ${t.up >= 0 ? '+' : ''}${t.up}% in 8 weeks</div>
      <div class="ai" style="--ag:${ag('Trend Scout').c};margin:14px 0"><div class="ai-head">${agAv('Trend Scout')}<div><b>Trend Scout says</b><small>${ag('Trend Scout').role}</small></div></div><p>${esc(t.why)}</p></div>
      <div class="grid g2" style="gap:14px">
        <div><div class="mini" style="margin-bottom:4px">What you would keep per order (estimate)</div><div class="breakdown">${rows.map(r => `<div class="pl"><span>${r[0]}</span><b class="${r[1] < 0 ? 'mu' : ''}">${r[1] < 0 ? '−' : ''}${peso(Math.abs(r[1]))}</b></div>`).join('')}<div class="pl total"><span>You keep</span><b class="${c.profit >= 40 ? 'good' : 'bad'}">${peso(c.profit)}</b></div></div></div>
        <div class="stack" style="gap:12px">
          <div><div class="mini">Competition</div><div class="comp" style="margin-top:6px"><div class="bar"><i style="width:${t.comp}%;background:${compColor(t.comp)}"></i></div>${t.comp < 40 ? 'Low' : t.comp < 70 ? 'Medium' : 'High'}</div></div>
          <div><div class="mini">Supplier</div><b style="font-weight:500;font-size:.86rem">${esc(t.sup)}</b><div class="mini">Minimum order ${t.moq} pcs · ${t.lead} · starting capital about ${peso(t.moq * t.cost)}</div></div>
          <div><div class="mini" style="margin-bottom:4px">Video ideas that work</div>${t.hooks.map(h => `<div style="font-size:.84rem;padding:3px 0">“${esc(h)}”</div>`).join('')}</div>
          <div><div class="mini" style="margin-bottom:6px">Where this signal comes from</div><div class="sources">${t.src.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div></div>
        </div>
      </div>
      <p class="mini" style="margin:14px 0">These are signals, not guarantees. Numbers are estimates from public trends and anonymous Verity data.</p>
      <div class="row" style="flex-wrap:wrap">${mode === 'staff'
      ? `<button class="btn pri" onclick="filmTask('${t.id}')">I can film this</button><button class="btn" onclick="askSample('${t.id}')">Ask owner to order a sample</button><span class="mini" data-ic="lock" style="display:inline-flex;gap:6px;align-items:center">Only the owner can add new products</span>`
      : `<button class="btn pri" onclick="draftFromTrend('${t.id}')">Create draft product</button><button class="btn" onclick="briefFromTrend('${t.id}')">Make content brief</button><button class="btn" onclick="quoteFromTrend('${t.id}')">Ask supplier for a quote</button><button class="btn ghost" data-wl="${t.id}">${WATCH.has(t.id) ? '★ Watching' : '☆ Add to watchlist'}</button>`}</div>
    </div></div>`);
}
function openClip(id) {
  const t = TRENDS.find(x => x.id === id);
  sheet(`<div class="feature" style="grid-template-columns:280px 1fr">${clip(t)}<div><span class="chip">Top video · ${esc(t.views)} views</span><h3 style="margin:10px 0 6px">${esc(t.name)}</h3>
    <div class="ai" style="--ag:${ag('Creative Assistant').c};margin:12px 0"><div class="ai-head">${agAv('Creative Assistant')}<div><b>Why this video works</b><small>${ag('Creative Assistant').role}</small></div></div>
    <p>1. The hook appears in the first second.<br>2. It shows the product on real skin, close up.<br>3. The price is in the caption, so buyers do not need to ask.</p></div>
    <div class="mini" style="margin-bottom:6px">Hooks you can reuse</div>${t.hooks.map(h => `<div class="row" style="padding:4px 0;font-size:.86rem"><span style="flex:1">“${esc(h)}”</span><button class="btn sm ghost" onclick="navigator.clipboard&&navigator.clipboard.writeText(this.dataset.h).catch(()=>{});toast('Hook copied')" data-h="${esc(h)}">Copy</button></div>`).join('')}
    <div class="row" style="margin-top:14px"><button class="btn" data-trend="${t.id}">See profit and supplier</button></div></div></div>`);
}
document.addEventListener('click', e => {
  const d = e.target.closest('[data-trend]'); if (d) openTrend(d.dataset.trend, document.body.dataset.page);
  const w = e.target.closest('[data-watch]'); if (w) openClip(w.dataset.watch);
  const l = e.target.closest('[data-wl]'); if (l) { const id = l.dataset.wl; WATCH.has(id) ? WATCH.delete(id) : WATCH.add(id); toast(WATCH.has(id) ? 'Added to watchlist. Trend Scout will alert you if it changes.' : 'Removed from watchlist'); window.drawRadar && drawRadar(); l.textContent = WATCH.has(id) ? '★ Watching' : '☆ Add to watchlist'; }
  const f = e.target.closest('[data-film]'); if (f) filmTask(f.dataset.film);
});
function filmTask(id) { const t = TRENDS.find(x => x.id === id); closeSheet(); toast(`Added to your tasks: film 3 clips for ${t.name}`); AI.add({ agent: 'Creative Assistant', status: 'done', text: `Made a shot list for Maria: 3 clips for <b>${esc(t.name)}</b>, using the hook “${esc(t.hooks[0])}”.`, why: 'Based on the top videos for this trend this week.' }, true); }
function askSample(id) { const t = TRENDS.find(x => x.id === id); closeSheet(); toast('Request sent to Kenneth'); AI.add({ agent: 'Trend Scout', status: 'done', fyi: true, text: `Maria asked Kenneth to order a sample of <b>${esc(t.name)}</b>. Kenneth decides.` }, true); }

/* ---------- live selling console (used by admin and staff) ---------- */
const LIVE_Q = [
  { n: 'Vitamin C Serum', kind: 'serum', pal: 'sun', price: 690, stock: 18, sold: 0 },
  { n: 'Hydra Cream 50g', kind: 'jar', pal: 'sky', price: 790, stock: 9, sold: 0 },
  { n: 'Glow Toner', kind: 'toner', pal: 'mint', price: 480, stock: 40, sold: 0 },
  { n: 'Holiday gift set', kind: 'gift', pal: 'rose', price: 1699, stock: 8, sold: 0 }
];
const LIVE = { on: false, sec: 0, viewers: 0, orders: [], cur: 0, timer: null };
function liveConsole(sel) {
  const el = $(sel); if (!el) return;
  el.innerHTML = `<div class="live">
    <div><div class="mini" style="margin-bottom:8px">Products in this live · tap to feature</div><div id="lq"></div></div>
    <div class="live-stage" id="lstage"></div>
    <div><div class="lstat"><div>Watching<b id="lv">0</b></div><div>Orders<b id="lo">0</b></div><div>Sales<b id="ls">₱0</b></div></div>
      <div class="ai-head" style="margin-bottom:8px">${agAv('Live Assistant')}<div><b>Live Assistant</b><small>Tells you what to say next</small></div></div>
      <div class="cue" id="cue">Press <b>Start live</b>. I will read comments, catch orders like “mine” and remind you what to say.</div>
      <div class="mini" style="margin:14px 0 6px">Orders caught from comments</div><div id="lorders" class="stack" style="gap:6px"><span class="mini">None yet.</span></div>
      <button class="btn pri" style="margin-top:14px;width:100%;justify-content:center" id="lbtn">Start live</button></div></div>`;
  $('#lbtn').onclick = () => LIVE.on ? stopLive() : startLive();
  drawLive();
}
function drawLive() {
  const p = LIVE_Q[LIVE.cur];
  $('#lq').innerHTML = LIVE_Q.map((q, i) => `<div class="qitem ${i === LIVE.cur ? 'on' : ''}" data-lq="${i}">${artBox(q.kind, q.pal)}<div style="min-width:0"><b>${q.n}</b><small>${peso(q.price)} · <span class="${q.stock <= 5 ? 'bad' : ''}">${q.stock} left</span> · ${q.sold} sold</small></div></div>`).join('');
  if (!$('#lstage .clip') || $('#lstage').dataset.k !== String(LIVE.cur)) { $('#lstage').dataset.k = LIVE.cur; $('#lstage').innerHTML = `${clip({ kind: p.kind, pal: p.pal }, { live: true, paused: !LIVE.on })}<div class="live-badge"><span class="${LIVE.on ? 'rec' : ''}">${LIVE.on ? '● LIVE' : 'Not live'}</span><span id="ltime">00:00</span></div><div class="comments" id="lcm"></div>`; }
  $('#lstage .clip').classList.toggle('paused', !LIVE.on);
  $('#lv').textContent = LIVE.viewers; $('#lo').textContent = LIVE.orders.length; $('#ls').textContent = peso(LIVE.orders.reduce((a, o) => a + o.total, 0));
}
document.addEventListener('click', e => { const q = e.target.closest('[data-lq]'); if (q) { LIVE.cur = +q.dataset.lq; drawLive(); if (LIVE.on) cue(`Now featuring <b>${LIVE_Q[LIVE.cur].n}</b>. Show the texture up close and say the price: ${peso(LIVE_Q[LIVE.cur].price)}.`); } });
const cue = h => { const c = $('#cue'); if (c) { c.innerHTML = h; c.animate([{ opacity: .3 }, { opacity: 1 }], 300); } };
const NAMES = ['Ana R.', 'Joy M.', 'Paolo S.', 'Kat D.', 'Rica L.', 'Jen P.', 'Mae T.', 'Ivy C.', 'Leo B.', 'Grace A.'];
const CHAT = ['Hello po!', 'How much po?', 'Pwede COD?', 'Is it good for oily skin?', 'Ganda!', 'Shipping to Cebu?', 'Legit seller po?', 'Ilang ml po?'];
function startLive() {
  LIVE.on = true; LIVE.viewers = 12; $('#lbtn').textContent = 'End live'; $('#lbtn').classList.replace('pri', 'no');
  $('#lstage').dataset.k = ''; drawLive();
  cue(`You are live. Start with a hello and tell viewers to type <b>“mine”</b> to order. Featuring <b>${LIVE_Q[LIVE.cur].n}</b>.`);
  LIVE.timer = setInterval(() => {
    LIVE.sec += 3; LIVE.viewers = Math.max(8, LIVE.viewers + Math.round(Math.random() * 9 - 2));
    const t = $('#ltime'); if (t) t.textContent = String(Math.floor(LIVE.sec / 60)).padStart(2, '0') + ':' + String(LIVE.sec % 60).padStart(2, '0');
    const who = NAMES[Math.floor(Math.random() * NAMES.length)], p = LIVE_Q[LIVE.cur];
    const isOrder = Math.random() < .42 && p.stock > 0, qty = Math.random() < .3 ? 2 : 1;
    const txt = isOrder ? (qty === 2 ? 'mine 2' : 'MINE po') : CHAT[Math.floor(Math.random() * CHAT.length)];
    const cm = $('#lcm'); if (cm) { cm.insertAdjacentHTML('beforeend', `<div class="cm ${isOrder ? 'order' : ''}"><b>${who}</b>${esc(txt)}${isOrder ? ' · order caught' : ''}</div>`); while (cm.children.length > 7) cm.firstChild.remove(); }
    if (isOrder) {
      const q = Math.min(qty, p.stock); p.stock -= q; p.sold += q;
      LIVE.orders.unshift({ who, item: p.n, q, total: p.price * q });
      $('#lorders').innerHTML = LIVE.orders.slice(0, 5).map(o => `<div class="row" style="font-size:.78rem;padding:6px 8px;border-radius:10px;background:rgba(61,220,151,.07)"><span style="flex:1"><b style="font-weight:600">${o.who}</b> · ${o.item} × ${o.q}</span><span class="good">${peso(o.total)}</span></div>`).join('');
      if (p.stock > 0 && p.stock <= 5) cue(`Only <b>${p.stock} left</b> of ${p.n}. Say it now: “Last ${p.stock} pieces!”`);
      else if (p.stock === 0) cue(`${p.n} is <b>sold out</b>. Switch to <b>${LIVE_Q[(LIVE.cur + 1) % 4].n}</b>. I marked it out of stock on all stores.`);
      else if (LIVE.orders.length % 3 === 0) cue(`${LIVE.orders.length} orders so far. I sent each buyer a checkout link in chat. Remind viewers: free shipping until 9 PM.`);
    } else if (/how much/i.test(txt)) cue(`${who} asked the price. Say it out loud: <b>${peso(p.price)}</b>. I already replied in comments.`);
    else if (/oily/i.test(txt)) cue(`${who} asked about oily skin. Say: “Lightweight, absorbs fast, okay for oily skin.”`);
    drawLive();
  }, 1500);
}
function stopLive() {
  LIVE.on = false; clearInterval(LIVE.timer); $('#lbtn').textContent = 'Start live'; $('#lbtn').classList.replace('no', 'pri'); drawLive();
  const sales = LIVE.orders.reduce((a, o) => a + o.total, 0);
  cue(`Live ended. ${LIVE.orders.length} orders, ${peso(sales)} in sales. All orders are in <b>To confirm</b>.`);
  if (LIVE.orders.length) AI.add({ agent: 'Live Assistant', status: 'done', text: `Live ended: <b>${LIVE.orders.length} orders</b>, ${peso(sales)} in sales. Sent checkout links and added the orders to To confirm.`, impact: `About ${peso(sales * .38)} profit`, undo: false }, true);
  if (LIVE.orders.length) confetti();
}
