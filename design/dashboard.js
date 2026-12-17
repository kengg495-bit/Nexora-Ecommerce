/* ================= helpers ================= */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const peso=n=>'₱'+Math.round(n).toLocaleString('en-US');
const fmtK=n=>n>=1e6?'₱'+(n/1e6).toFixed(2)+'M':n>=1e4?'₱'+(n/1e3).toFixed(0)+'K':'₱'+Math.round(n).toLocaleString('en-US');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function rng(seed){return()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646}}
const sum=(a,k)=>a.reduce((s,x)=>s+x[k],0);
const rand=(a,b)=>Math.floor(Math.random()*(b-a+1))+a;
function toast(m,err){const t=document.createElement('div');t.className='toast'+(err?' err':'');t.textContent=m;$('#toasts').appendChild(t);setTimeout(()=>{t.style.opacity=0;t.style.transition='.3s';setTimeout(()=>t.remove(),300)},2800)}
function dl(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)}
const gradDot=g=>`<div class="th" style="background:linear-gradient(135deg,${g})"></div>`;
const today=new Date(2026,11,11);
const dstr=o=>{const d=new Date(today);d.setDate(d.getDate()-o);return d.toLocaleDateString('en-US',{month:'short',day:'numeric'})};

/* ================= fake database ================= */
const S={
  period:30,bizName:'Pulo Home PH',otab:'All',oq:'',itab:'All',iq:'',sort:{k:'net',d:-1},chat:1,verified:8214,total:13000,
  products:[
   {sku:'SKU-101',name:'Vitamin C Serum',cost:180,price:690,stock:240,reorder:60,g:'#ffb36a,#ff6a88',share:.29,margin:.36},
   {sku:'SKU-117',name:'Hydra Cream 50g',cost:210,price:790,stock:29,reorder:50,g:'#8b7bff,#4de0ff',share:.23,margin:.31},
   {sku:'SKU-310',name:'Sunscreen SPF50',cost:150,price:520,stock:34,reorder:40,g:'#3df5a8,#4de0ff',share:.18,margin:.29},
   {sku:'SKU-204',name:'Glow Serum 30ml',cost:260,price:640,stock:12,reorder:40,g:'#ff6aa2,#8b7bff',share:.15,margin:.08},
   {sku:'SKU-422',name:'Lip Tint Set',cost:90,price:350,stock:410,reorder:80,g:'#ffc15e,#ff6a88',share:.09,margin:.22},
   {sku:'SKU-508',name:'Cleansing Balm',cost:140,price:480,stock:0,reorder:30,g:'#4de0ff,#3df5a8',share:.06,margin:.2}],
  orders:[],
  campaigns:[
   {id:1,name:'Vitamin C – Lookalike 1%',status:'active',budget:1500,spend:21400,rev:84200,purch:122,ctr:2.8},
   {id:2,name:'Hydra Cream – Retargeting',status:'active',budget:800,spend:9800,rev:51300,purch:74,ctr:3.9},
   {id:3,name:'Glow Serum – Broad',status:'active',budget:1200,spend:18200,rev:25500,purch:38,ctr:1.1},
   {id:4,name:'Sunscreen – Summer UGC',status:'active',budget:1000,spend:12600,rev:38900,purch:61,ctr:2.4},
   {id:5,name:'Lip Tint – Interest Stack',status:'paused',budget:500,spend:4100,rev:6200,purch:19,ctr:1.6}],
  expenses:[{id:1,cat:'Staff salaries',amt:45000},{id:2,cat:'Packaging',amt:12000},{id:3,cat:'Software',amt:6500}],
  library:[],
  convos:[
   {id:1,name:'Maria Santos',ch:'Messenger',unread:1,human:false,msgs:[{f:'c',t:'Hi! Magkano po yung Vitamin C Serum?'},{f:'ai',t:'Hi Maria! The Vitamin C Serum is ₱690. Free shipping on orders over ₱1,500. Would you like to order?'},{f:'c',t:'Meron po bang stock?'}]},
   {id:2,name:'Paolo Garcia',ch:'Instagram',unread:0,human:false,msgs:[{f:'c',t:'Where is my order NX-10477?'},{f:'ai',t:'Your order NX-10477 is currently Shipped and should arrive in 1–2 days.'}]},
   {id:3,name:'Bea Villanueva',ch:'Website chat',unread:2,human:true,msgs:[{f:'c',t:'My cream arrived damaged. I want a refund.'},{f:'sys',t:'AI escalated this chat to a human agent'},{f:'ai',t:'I\'m sorry about that, Bea. I\'ve passed this to our team and they will contact you shortly.'}]},
   {id:4,name:'Carlo Mendoza',ch:'Messenger',unread:0,human:false,msgs:[{f:'c',t:'Do you have sunscreen for oily skin?'},{f:'ai',t:'Yes! Our Sunscreen SPF50 is lightweight and non-greasy. It is ₱520. Want me to add it to your cart?'}]}],
  team:[{id:1,name:'Juan Reyes',email:'member17@example.test',role:'Owner'},{id:2,name:'Maria Lopez',email:'staff@example.test',role:'Admin'},{id:3,name:'Paolo Cruz',email:'member18@example.test',role:'Staff'}],
  ints:[{id:'shopify',n:'Shopify',c:'#3df5a8',on:true,d:'Orders, products and inventory sync'},{id:'meta',n:'Meta Ads',c:'#4de0ff',on:true,d:'Campaign and spend data'},{id:'msgr',n:'Messenger',c:'#8b7bff',on:true,d:'AI customer conversations'},{id:'ig',n:'Instagram',c:'#ff6aa2',on:false,d:'DMs and comments'},{id:'woo',n:'WooCommerce',c:'#b3a8ff',on:false,d:'Orders and products sync'},{id:'pay',n:'PayMongo / GCash',c:'#4de0ff',on:false,d:'Payment and refund data'},{id:'jt',n:'J&T Express',c:'#ff6a88',on:false,d:'Shipping status and COD remittance'},{id:'ga',n:'Google Analytics',c:'#ffc15e',on:false,d:'Traffic and conversion tracking'}],
  notifs:[{t:'Glow Serum is low on stock',s:'12 units left · SKU-204',r:'inventory',u:true},{t:'Campaign below break-even',s:'Glow Serum – Broad · ROAS 1.4x',r:'ads',u:true},{t:'New escalated chat',s:'Bea Villanueva needs a human agent',r:'assistant',u:true},{t:'CSV import complete',s:'482 orders imported',r:'import',u:false}],
  imports:[{n:'orders_nov.csv',type:'Orders',rows:482,when:'12 min ago',st:'Verified'},{n:'meta_ads_nov.csv',type:'Ad spend',rows:30,when:'Yesterday',st:'Verified'}]
};
(function seedOrders(){
  const r=rng(42),names=['Maria Santos','Jose Reyes','Ana Cruz','Paolo Garcia','Bea Villanueva','Mark Dela Cruz','Liza Ramos','Carlo Mendoza','Joy Bautista','Kim Aquino','Rhea Navarro','Dan Flores','Gina Lopez','Nico Torres','Tessa Rivera','Ella Domingo'],
  cities=['Quezon City','Cebu City','Davao City','Makati','Pasig','Olongapo','Iloilo City','Baguio'],pays=['COD','GCash','Card','Maya','COD','COD'],
  sts=['Pending','Pending','Pending','Processing','Processing','Shipped','Shipped','Shipped','Delivered','Delivered','Delivered','Delivered','Delivered','Returned','Cancelled','Delivered'];
  for(let i=0;i<16;i++){const p=S.products[Math.floor(r()*5)],q=1+Math.floor(r()*3);
    S.orders.push({id:'NX-'+(10484-i),c:names[i],city:cities[Math.floor(r()*8)],pid:p.sku,qty:q,total:p.price*q,pay:pays[Math.floor(r()*6)],st:sts[i],day:Math.floor(i/2)})}
})();

/* ================= metrics ================= */
function build(days,seed,opEx){
  const r=rng(seed),o=[];
  for(let i=0;i<days;i++){
    const trend=1+i/days*.28,wk=1+.18*Math.sin(i/7*Math.PI*2),rev=52000*trend*wk*(.85+r()*.3);
    const cg=.34+r()*.03,ad=.19+r()*.04,sh=.09,rf=.04+r()*.02,fe=.045;
    o.push({rev,ads:rev*ad,cogs:rev*cg,ship:rev*sh,ref:rev*rf,fees:rev*fe,net:rev*(1-cg-ad-sh-rf-fe)-opEx/days,orders:Math.round(rev/820)});
  }return o;
}
const opExFor=d=>sum(S.expenses,'amt')*d/30;
function metrics(days){
  const ox=opExFor(days),cur=build(days,days*7+3,ox),prev=build(days,days*7+99,ox).map(d=>({...d,rev:d.rev*.87,net:d.net*.82,ads:d.ads*.9,orders:Math.round(d.orders*.9)}));
  const T=k=>sum(cur,k),P=k=>sum(prev,k);
  return{cur,prev,days,ox,rev:T('rev'),net:T('net'),ads:T('ads'),cogs:T('cogs'),ship:T('ship'),ref:T('ref'),fees:T('fees'),orders:T('orders'),pRev:P('rev'),pNet:P('net'),pAds:P('ads'),pOrd:P('orders')}
}
const delta=(a,b)=>{const p=(a-b)/b*100;return(p>=0?'▲ ':'▼ ')+Math.abs(p).toFixed(1)+'%'};
const bucket=(arr,k,n=14)=>{const s=Math.ceil(arr.length/n),o=[];for(let i=0;i<arr.length;i+=s)o.push(arr.slice(i,i+s).reduce((a,x)=>a+x[k],0));return o};
function sparkSVG(vals,color){const w=70,h=28,mx=Math.max(...vals),mn=Math.min(...vals);const p=vals.map((v,i)=>[(i/(vals.length-1)*w).toFixed(1),(h-2-(v-mn)/(mx-mn||1)*(h-4)).toFixed(1)]);return`<svg class="spark" viewBox="0 0 70 28"><path d="M${p.map(x=>x.join(',')).join('L')}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`}
function prodRows(M){return S.products.map(p=>{const rev=M.rev*p.share,net=rev*p.margin;return{...p,units:Math.round(rev/p.price),rev,net}})}
const marginCol=m=>m<.12?'var(--red)':m<.25?'var(--amber)':'var(--green)';
const marginPill=m=>m<.12?'p-r':m<.25?'p-a':'p-g';
const prodBy=sku=>S.products.find(p=>p.sku===sku);
const stockSt=p=>p.stock===0?['Out of stock','p-r']:p.stock<=p.reorder?['Low stock','p-a']:['In stock','p-g'];
function ph(t,s,a=''){return`<div class="ph"><div><h1>${t}</h1><p>${s}</p></div><div class="acts">${a}</div></div>`}
function periodSeg(){return`<div class="seg">${[7,30,90].map(d=>`<button data-a="period" data-v="${d}" class="${S.period===d?'on':''}">${d}D</button>`).join('')}</div>`}

/* ================= chart ================= */
function drawChart(M){
  const svg=$('#chart');if(!svg)return;const data=M.cur,days=M.days,W=svg.clientWidth||800,H=270,p={l:48,r:12,t:12,b:26};
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const max=Math.max(...data.map(d=>d.rev))*1.1,iw=W-p.l-p.r,ih=H-p.t-p.b,X=i=>p.l+i/(data.length-1)*iw,Y=v=>p.t+ih-Math.max(v,0)/max*ih;
  const line=k=>data.map((d,i)=>`${i?'L':'M'}${X(i).toFixed(1)},${Y(d[k]).toFixed(1)}`).join('');
  const lab=i=>{const d=new Date(today);d.setDate(d.getDate()-(days-1-i));return d.toLocaleDateString('en-US',{month:'short',day:'numeric'})};
  let g='';for(let i=0;i<=4;i++){const v=max/4*i,y=Y(v);g+=`<line x1="${p.l}" x2="${W-p.r}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.06)"/><text x="${p.l-10}" y="${y+4}" fill="#55555d" font-size="10" text-anchor="end" font-family="Geist Mono">${fmtK(v).replace('₱','')}</text>`}
  const step=Math.ceil(data.length/7);data.forEach((d,i)=>{if(i%step===0)g+=`<text x="${X(i)}" y="${H-6}" fill="#55555d" font-size="10" text-anchor="middle" font-family="Geist Mono">${lab(i)}</text>`});
  svg.innerHTML=`<defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b7bff" stop-opacity=".35"/><stop offset="1" stop-color="#8b7bff" stop-opacity="0"/></linearGradient><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4de0ff" stop-opacity=".25"/><stop offset="1" stop-color="#4de0ff" stop-opacity="0"/></linearGradient></defs>${g}
  <path d="${line('rev')}L${X(data.length-1)},${Y(0)}L${X(0)},${Y(0)}Z" fill="url(#g1)"/><path d="${line('net')}L${X(data.length-1)},${Y(0)}L${X(0)},${Y(0)}Z" fill="url(#g2)"/>
  <path d="${line('rev')}" fill="none" stroke="#8b7bff" stroke-width="2" stroke-linejoin="round"/><path d="${line('net')}" fill="none" stroke="#4de0ff" stroke-width="2" stroke-linejoin="round"/>
  <line id="vl" y1="${p.t}" y2="${p.t+ih}" stroke="rgba(255,255,255,.25)" stroke-dasharray="3 3" opacity="0"/><circle id="c1" r="4.5" fill="#000" stroke="#8b7bff" stroke-width="2" opacity="0"/><circle id="c2" r="4.5" fill="#000" stroke="#4de0ff" stroke-width="2" opacity="0"/>
  <rect x="${p.l}" y="${p.t}" width="${iw}" height="${ih}" fill="transparent" id="hit"/>`;
  const tt=$('#tt'),vl=$('#vl'),c1=$('#c1'),c2=$('#c2'),hit=$('#hit');
  hit.onmousemove=e=>{const rc=svg.getBoundingClientRect(),mx=(e.clientX-rc.left)*(W/rc.width),i=Math.max(0,Math.min(data.length-1,Math.round((mx-p.l)/iw*(data.length-1)))),d=data[i];
    vl.setAttribute('x1',X(i));vl.setAttribute('x2',X(i));vl.setAttribute('opacity',1);c1.setAttribute('cx',X(i));c1.setAttribute('cy',Y(d.rev));c1.setAttribute('opacity',1);c2.setAttribute('cx',X(i));c2.setAttribute('cy',Y(d.net));c2.setAttribute('opacity',1);
    tt.innerHTML=`<b>${lab(i)}</b><div><span>Revenue</span><span>${peso(d.rev)}</span></div><div><span>Net (est.)</span><span>${peso(d.net)}</span></div><div><span>Orders</span><span>${d.orders}</span></div>`;tt.style.opacity=1;tt.style.left=Math.min(X(i)/W*rc.width+14,rc.width-170)+'px';tt.style.top='24px'};
  hit.onmouseleave=()=>{tt.style.opacity=0;vl.setAttribute('opacity',0);c1.setAttribute('opacity',0);c2.setAttribute('opacity',0)};
}
function animateBars(){requestAnimationFrame(()=>$$('#wf .bar i').forEach(b=>b.style.width=b.dataset.w+'%'))}
function chartCard(title){return`<div class="card"><div class="ch"><h3>${title}</h3><div class="legend"><span><i style="background:var(--accent)"></i>Revenue</span><span><i style="background:var(--accent2)"></i>Net profit (est.)</span></div></div><div style="position:relative"><svg id="chart"></svg><div class="tt" id="tt"></div></div></div>`}
function wfCard(M){const rows=[['Product costs',M.cogs,'#8b7bff'],['Advertising',M.ads,'#ff6a88'],['Shipping & COD',M.ship,'#ffc15e'],['Returns & refunds',M.ref,'#ff9f6a'],['Platform fees',M.fees,'#55555d'],['Operating expenses',M.ox,'#4de0ff']];
  return`<div class="card"><div class="ch"><h3>Where revenue goes</h3><small>% of ${fmtK(M.rev)}</small></div><div class="wf" id="wf">${rows.map(([n,v,c])=>`<div class="wr"><span>${n}</span><div class="bar"><i style="background:${c}" data-w="${Math.min(v/M.rev*100*2.4,100).toFixed(1)}"></i></div><b>${fmtK(v)}</b></div>`).join('')}</div><div class="net"><span class="mu">Estimated net profit</span><strong class="${M.net>=0?'up':'dn'}">${fmtK(M.net)}</strong></div><p class="note">COD failures and courier fees are estimated until remittance reports are imported.</p></div>`}

/* ================= PAGES ================= */
const pages={},after={};

/* --- dashboard --- */
pages.dashboard=()=>{const M=S.M=metrics(S.period),pr=prodRows(M).sort((a,b)=>b.net-a.net).slice(0,5);
  const kp=(l,v,d,bad,bd,sp,hl)=>`<div class="card kpi ${hl?'hl':''}"><div class="l">${l}<span class="badge ${bd}">${bd==='b-v'?'Verified':'Estimated'}</span></div><div class="v">${v}</div><div class="d"><span class="${bad?'dn':'up'}">${d}</span><span class="vs">vs prev.</span></div>${sp||''}</div>`;
  const c3=S.campaigns.find(c=>c.id===3),low=S.products.filter(p=>p.stock<=p.reorder).slice(0,3);
  return ph('Store analytics',`Here's how ${esc(S.bizName)} is performing.`,periodSeg())+
  `<div class="kpis">${kp('Revenue',fmtK(M.rev),delta(M.rev,M.pRev),0,'b-v',sparkSVG(bucket(M.cur,'rev'),'#8b7bff'))}${kp('Est. net profit',fmtK(M.net),delta(M.net,M.pNet),0,'b-e',sparkSVG(bucket(M.cur,'net'),'#4de0ff'),1)}${kp('Ad spend',fmtK(M.ads),delta(M.ads,M.pAds),1,'b-v')}${kp('ROAS',(M.rev/M.ads).toFixed(2)+'x',delta(M.rev/M.ads,M.pRev/M.pAds),0,'b-v')}${kp('Orders',Math.round(M.orders).toLocaleString(),delta(M.orders,M.pOrd),0,'b-v')}</div>
  <div class="g2">${chartCard('Revenue vs. estimated net profit')}${wfCard(M)}</div>
  <div class="g3">
   <div class="card"><div class="ch"><h3>Product profitability</h3><a class="mu" href="#/profit" style="font-size:.76rem">View all →</a></div><div class="tbl"><table><thead><tr><th>Product</th><th class="r">Units</th><th class="r">Revenue</th><th class="r">Net profit</th><th class="r">Margin</th></tr></thead><tbody>${pr.map(p=>`<tr><td><div class="pn">${gradDot(p.g)}${p.name}</div></td><td class="r">${p.units.toLocaleString()}</td><td class="r">${fmtK(p.rev)}</td><td class="r" style="color:${marginCol(p.margin)}">${fmtK(p.net)}</td><td class="r"><div class="mg"><div class="mb"><i style="width:${Math.min(p.margin*220,100)}%;background:${marginCol(p.margin)}"></i></div><span class="pill ${marginPill(p.margin)}">${(p.margin*100).toFixed(0)}%</span></div></td></tr>`).join('')}</tbody></table></div></div>
   <div class="card"><div class="ch"><h3>AI insights</h3><span class="aihead">✦ AI · reads verified data</span></div><div class="ins">
     <div class="in"><div class="ic r">!</div><div><b>"Glow Serum – Broad" is below break-even</b>ROAS ${(c3.rev/c3.spend).toFixed(1)}x vs 2.3x needed to cover costs.${c3.status==='active'?`<br><button class="btn btn-sm" data-a="ins-pause">Pause campaign</button>`:`<br><span class="pill p-g" style="margin-top:8px">Paused ✓</span>`}</div></div>
     <div class="in"><div class="ic g">↗</div><div><b>Vitamin C Serum margin up 6 pts</b>Lower shipping cost per order after the courier rate change.<br><a class="btn btn-sm" href="#/inventory" style="margin-top:8px">View product</a></div></div>
     <div class="in"><div class="ic a">◔</div><div><b>COD refusals trending up</b>Metro Manila refusals rose to 11%.</div></div></div></div>
   <div class="card"><div class="ch"><h3>Inventory alerts</h3><small>${low.length} need action</small></div><div class="al">${low.length?low.map(p=>`<div class="alr">${gradDot(p.g)}<div><b>${p.name}</b><small>${p.sku}</small></div><span class="${p.stock===0?'dn':p.stock<=15?'dn':'am'}" style="font-size:.74rem">${p.stock} left</span><button class="btn btn-sm" data-a="restock" data-id="${p.sku}">Restock</button></div>`).join(''):'<div class="empty">All stock levels healthy ✓</div>'}</div>
     <div class="ch" style="margin:22px 0 14px"><h3>Recent activity</h3></div><div class="feed">${S.imports.slice(0,1).map(i=>`<div class="fr"><i style="background:var(--green)"></i><div><b>CSV import complete</b> · ${i.rows} rows<small>${i.when}</small></div></div>`).join('')}<div class="fr"><i style="background:var(--accent)"></i><div><b>Daily profit report</b> generated<small>Today, 8:00 AM</small></div></div><div class="fr"><i style="background:var(--amber)"></i><div><b>Teammate invited</b> · Maria (Admin)<small>Yesterday</small></div></div></div></div>
  </div>`};
after.dashboard=()=>{drawChart(S.M);animateBars()};

/* --- profit --- */
pages.profit=()=>{const M=S.M=metrics(S.period),gp=M.rev-M.cogs,cod=M.ship*.3,shp=M.ship*.7;
  const pr=prodRows(M),k=S.sort.k;pr.sort((a,b)=>(a[k]>b[k]?1:-1)*S.sort.d);
  const L=(n,v,b,neg,bold)=>`<tr><td ${bold?'style="font-weight:600"':''}>${n}</td><td class="r ${neg?'dn':bold?'up':''}" ${bold?'style="font-weight:600"':''}>${neg?'− ':''}${peso(v)}</td><td class="r">${b?`<span class="badge ${b==='V'?'b-v':'b-e'}">${b==='V'?'Verified':'Estimated'}</span>`:''}</td><td class="r mu">${(v/M.rev*100).toFixed(1)}%</td></tr>`;
  const th=(l,key,r=1)=>`<th class="s ${r?'r':''}" data-a="sort" data-k="${key}">${l}${S.sort.k===key?(S.sort.d>0?' ↑':' ↓'):''}</th>`;
  return ph('Profit intelligence','Revenue is not profit. This is what you actually keep.',periodSeg()+`<button class="btn" data-a="profit-export">Export CSV</button>`)+
  `<div class="kpis c4"><div class="card kpi"><div class="l">Revenue<span class="badge b-v">Verified</span></div><div class="v">${fmtK(M.rev)}</div></div><div class="card kpi"><div class="l">Gross profit<span class="badge b-v">Verified</span></div><div class="v">${fmtK(gp)}</div><div class="d mu">${(gp/M.rev*100).toFixed(1)}% margin</div></div><div class="card kpi hl"><div class="l">Est. net profit<span class="badge b-e">Estimated</span></div><div class="v">${fmtK(M.net)}</div><div class="d mu">${(M.net/M.rev*100).toFixed(1)}% margin</div></div><div class="card kpi"><div class="l">Profit per order<span class="badge b-e">Estimated</span></div><div class="v">${peso(M.net/M.orders)}</div></div></div>
  <div class="g2">${chartCard('Daily trend')}<div class="card"><div class="ch"><h3>Profit &amp; loss statement</h3><small>${S.period} days</small></div><div class="tbl"><table><tbody>${L('Revenue',M.rev,'V')}${L('Product costs',M.cogs,'V',1)}${L('Gross profit',gp,0,0,1)}${L('Advertising',M.ads,'V',1)}${L('Shipping',shp,'E',1)}${L('COD failures & fees',cod,'E',1)}${L('Returns & refunds',M.ref,'V',1)}${L('Platform fees',M.fees,'V',1)}${L('Operating expenses',M.ox,'V',1)}${L('Net profit',M.net,'E',0,1)}</tbody></table></div></div></div>
  <div class="g2e"><div class="card"><div class="ch"><h3>Product profitability</h3><small>Click headers to sort</small></div><div class="tbl"><table><thead><tr><th class="s" data-a="sort" data-k="name">Product${S.sort.k==='name'?(S.sort.d>0?' ↑':' ↓'):''}</th>${th('Units','units')}${th('Revenue','rev')}${th('Net','net')}${th('Margin','margin')}</tr></thead><tbody>${pr.map(p=>`<tr><td><div class="pn">${gradDot(p.g)}${p.name}</div></td><td class="r">${p.units.toLocaleString()}</td><td class="r">${fmtK(p.rev)}</td><td class="r" style="color:${marginCol(p.margin)}">${fmtK(p.net)}</td><td class="r"><span class="pill ${marginPill(p.margin)}">${(p.margin*100).toFixed(0)}%</span></td></tr>`).join('')}</tbody></table></div></div>
  <div class="card"><div class="ch"><h3>Operating expenses <small>(monthly)</small></h3><button class="btn btn-sm" data-a="exp-add">+ Add expense</button></div>${S.expenses.length?`<div class="tbl"><table><tbody>${S.expenses.map(e=>`<tr><td>${esc(e.cat)}</td><td class="r">${peso(e.amt)}</td><td class="r"><button class="btn btn-sm btn-d" data-a="exp-del" data-id="${e.id}">Remove</button></td></tr>`).join('')}<tr><td style="font-weight:600">Total</td><td class="r" style="font-weight:600">${peso(sum(S.expenses,'amt'))}</td><td></td></tr></tbody></table></div>`:'<div class="empty">No expenses yet. Add one to see its effect on profit.</div>'}<p class="note">Adding or removing an expense updates net profit everywhere in the app.</p></div></div>`};
after.profit=()=>drawChart(S.M);

/* --- orders --- */
const ST={Pending:'p-a',Processing:'p-v',Shipped:'p-c',Delivered:'p-g',Returned:'p-r',Cancelled:'p-m'};
function orderRows(){const q=S.oq.toLowerCase();return S.orders.filter(o=>(S.otab==='All'||o.st===S.otab)&&(!q||(o.id+o.c+o.city).toLowerCase().includes(q)))}
function ordersBody(){const r=orderRows();return r.length?r.map(o=>`<tr class="cl" data-a="order-open" data-id="${o.id}"><td class="mono">${o.id}</td><td>${esc(o.c)}<div class="mu" style="font-size:.72rem">${o.city}</div></td><td>${prodBy(o.pid).name} ×${o.qty}</td><td>${o.pay}</td><td class="r">${peso(o.total)}</td><td>${dstr(o.day)}</td><td><span class="pill ${ST[o.st]}">${o.st}</span></td></tr>`).join(''):`<tr><td colspan="7" class="empty">No orders match.</td></tr>`}
pages.orders=()=>{const c=s=>s==='All'?S.orders.length:S.orders.filter(o=>o.st===s).length;
  return ph('Orders','Track every order from checkout to delivery.',`<button class="btn" data-a="orders-export">Export CSV</button><button class="btn btn-p" data-a="order-new">+ New order</button>`)+
  `<div class="card"><div class="tbar"><div class="tabs">${['All','Pending','Processing','Shipped','Delivered','Returned','Cancelled'].map(t=>`<button data-a="otab" data-v="${t}" class="${S.otab===t?'on':''}">${t}<b>${c(t)}</b></button>`).join('')}</div><input class="inp" style="max-width:240px" placeholder="Search orders…" data-in="oq" value="${esc(S.oq)}"></div><div class="tbl"><table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Payment</th><th class="r">Total</th><th>Date</th><th>Status</th></tr></thead><tbody id="otb">${ordersBody()}</tbody></table></div></div>`};
function openOrder(id){const o=S.orders.find(x=>x.id===id),p=prodBy(o.pid),flow=['Pending','Processing','Shipped','Delivered'],idx=flow.indexOf(o.st),next=flow[idx+1];
  const acts=[];if(next)acts.push(`<button class="btn btn-p" data-a="ostatus" data-id="${o.id}" data-v="${next}">Mark as ${next}</button>`);
  if(['Pending','Processing'].includes(o.st))acts.push(`<button class="btn btn-d" data-a="ostatus" data-id="${o.id}" data-v="Cancelled">Cancel order</button>`);
  if(['Shipped','Delivered'].includes(o.st))acts.push(`<button class="btn btn-d" data-a="ostatus" data-id="${o.id}" data-v="Returned">Mark returned / refund</button>`);
  $('#dov').innerHTML=`<div class="drawer"><div class="mh"><h3>${o.id} <span class="pill ${ST[o.st]}" style="margin-left:8px">${o.st}</span></h3><button class="x" data-a="close">✕</button></div><div class="mb2">
   <div class="kv"><span>Customer</span><b>${esc(o.c)}</b></div><div class="kv"><span>Ship to</span><b>${o.city}, PH</b></div><div class="kv"><span>Item</span><b>${p.name} ×${o.qty}</b></div><div class="kv"><span>Payment</span><b>${o.pay}${o.pay==='COD'?' · collect on delivery':''}</b></div><div class="kv"><span>Total</span><b>${peso(o.total)}</b></div><div class="kv"><span>Est. profit</span><b class="${p.margin<.12?'dn':'up'}">${peso(o.total*p.margin)}</b></div>
   <h4 class="mono mu" style="font-size:.66rem;letter-spacing:.14em;margin:22px 0 12px">TIMELINE</h4><div class="tl">${flow.map((s,i)=>`<div class="${idx>=i&&!['Cancelled','Returned'].includes(o.st)||(o.st==='Returned'&&i<4)?'done':''}"><i></i>${s}</div>`).join('')}${['Cancelled','Returned'].includes(o.st)?`<div class="done"><i style="border-color:var(--red);background:var(--red)"></i>${o.st}</div>`:''}</div>
   <div class="acts" style="margin-top:24px">${acts.join('')||'<span class="mu">No further actions.</span>'}</div></div></div>`;
  $('#dov').classList.add('show')}

/* --- inventory --- */
function invBody(){const q=S.iq.toLowerCase(),r=S.products.filter(p=>(S.itab==='All'||(S.itab==='Low stock'&&p.stock>0&&p.stock<=p.reorder)||(S.itab==='Out of stock'&&p.stock===0))&&(!q||(p.name+p.sku).toLowerCase().includes(q)));
  return r.length?r.map(p=>{const[s,c]=stockSt(p);return`<tr><td><div class="pn">${gradDot(p.g)}<div>${p.name}<div class="mu" style="font-size:.72rem">${p.sku}</div></div></div></td><td class="r">${peso(p.cost)}</td><td class="r">${peso(p.price)}</td><td class="r">${p.stock}</td><td class="r mu">${p.reorder}</td><td><span class="pill ${c}">${s}</span></td><td class="r"><button class="btn btn-sm" data-a="restock" data-id="${p.sku}">Restock</button></td></tr>`}).join(''):`<tr><td colspan="7" class="empty">No products match.</td></tr>`}
pages.inventory=()=>{const c=t=>t==='All'?S.products.length:t==='Out of stock'?S.products.filter(p=>p.stock===0).length:S.products.filter(p=>p.stock>0&&p.stock<=p.reorder).length;
  return ph('Inventory','Monitor stock levels and never miss a sale.',`<button class="btn btn-p" data-a="inv-add">+ Add product</button>`)+
  `<div class="kpis c4"><div class="card kpi"><div class="l">Products</div><div class="v">${S.products.length}</div></div><div class="card kpi"><div class="l">Units in stock</div><div class="v">${sum(S.products,'stock').toLocaleString()}</div></div><div class="card kpi"><div class="l">Stock value (cost)</div><div class="v">${fmtK(S.products.reduce((s,p)=>s+p.stock*p.cost,0))}</div></div><div class="card kpi"><div class="l">Needs attention</div><div class="v ${c('Low stock')+c('Out of stock')?'dn':''}">${c('Low stock')+c('Out of stock')}</div></div></div>
  <div class="card"><div class="tbar"><div class="tabs">${['All','Low stock','Out of stock'].map(t=>`<button data-a="itab" data-v="${t}" class="${S.itab===t?'on':''}">${t}<b>${c(t)}</b></button>`).join('')}</div><input class="inp" style="max-width:240px" placeholder="Search products…" data-in="iq" value="${esc(S.iq)}"></div><div class="tbl"><table><thead><tr><th>Product</th><th class="r">Cost</th><th class="r">Price</th><th class="r">Stock</th><th class="r">Reorder at</th><th>Status</th><th></th></tr></thead><tbody id="itb">${invBody()}</tbody></table></div></div>`};

/* --- ads --- */
const roas=c=>c.spend?c.rev/c.spend:0;
function rec(c){const r=roas(c);if(c.status==='paused')return{t:'Resume with a fresh creative',a:'resume',b:'Resume'};if(r<1.8)return{t:`ROAS ${r.toFixed(1)}x is below break-even (2.3x)`,a:'pause',b:'Pause'};if(r>3.5)return{t:`Strong ROAS ${r.toFixed(1)}x — room to scale`,a:'scale',b:'Raise budget 20%'};return{t:'Performing steadily',a:null}}
pages.ads=()=>{const A=S.campaigns,act=A.filter(c=>c.status==='active'),sp=sum(A,'spend'),rv=sum(A,'rev'),pu=sum(A,'purch');
  return ph('Ads Intelligence','Meta Ads performance with AI recommendations.',`<button class="btn" data-a="ads-sync">↻ Sync Meta Ads</button>`)+
  `<div class="kpis c4"><div class="card kpi"><div class="l">Total spend<span class="badge b-v">Verified</span></div><div class="v">${fmtK(sp)}</div></div><div class="card kpi"><div class="l">Blended ROAS</div><div class="v">${(rv/sp).toFixed(2)}x</div></div><div class="card kpi"><div class="l">Avg. CPA</div><div class="v">${peso(sp/pu)}</div></div><div class="card kpi"><div class="l">Active campaigns</div><div class="v">${act.length}<span class="mu" style="font-size:1rem"> / ${A.length}</span></div></div></div>
  <div class="card"><div class="tbl"><table><thead><tr><th>Campaign</th><th>Status</th><th class="r">Budget/day</th><th class="r">Spend</th><th class="r">Revenue</th><th class="r">ROAS</th><th class="r">CPA</th><th class="r">CTR</th><th>AI recommendation</th></tr></thead><tbody>${A.map(c=>{const r=roas(c),k=rec(c);return`<tr><td>${c.name}</td><td><span class="sw ${c.status==='active'?'on':''}" data-a="camp-toggle" data-id="${c.id}" title="Toggle"></span></td><td class="r"><button class="btn btn-sm" data-a="budget" data-id="${c.id}" data-v="-100">−</button> <span style="display:inline-block;min-width:54px;text-align:center">${peso(c.budget)}</span> <button class="btn btn-sm" data-a="budget" data-id="${c.id}" data-v="100">+</button></td><td class="r">${peso(c.spend)}</td><td class="r">${peso(c.rev)}</td><td class="r"><span class="pill ${r<1.8?'p-r':r<2.8?'p-a':'p-g'}">${r.toFixed(2)}x</span></td><td class="r">${peso(c.spend/c.purch)}</td><td class="r">${c.ctr}%</td><td style="white-space:normal;min-width:230px"><span class="mu" style="font-size:.78rem">${k.t}</span>${k.a?` <button class="btn btn-sm" data-a="camp-apply" data-id="${c.id}">${k.b}</button>`:''}</td></tr>`}).join('')}</tbody></table></div></div>`};

/* --- creatives --- */
const GEN={
 'Facebook ad copy':(p,t,a)=>[`🔥 ${p} — the glow-up your routine has been missing.\n\n${t==='Friendly'?'Your skin deserves a little love today.':t==='Bold'?'Stop settling for dull skin.':'Dermatologist-approved results you can see.'} Thousands of happy customers. Pay on delivery.\n\n👉 Order now and get free shipping on ₱1,500+.`,`${a} are switching to ${p} — here's why.\n\n✔ Visible results in 14 days\n✔ Gentle, daily-use formula\n✔ Cash on delivery available\n\nTap "Shop now" before stocks run out.`,`Real talk: ${p} changed my skin.\n\nNo filters. No tricks. Just consistency.\n\n${t==='Bold'?'Try it. Or keep wondering.':'Ready to see the difference?'} 💜`],
 'Video script':(p,t,a)=>[`[0-3s] HOOK: "I stopped wasting money on skincare — here's what actually worked."\n[3-10s] Show ${p} close-up, apply on skin.\n[10-20s] "${a} love it because it's simple and it works."\n[20-28s] Before/after, customer reviews on screen.\n[28-30s] CTA: "Tap the link — COD available!"`,`[0-2s] HOOK: "POV: you finally found a product that works."\n[2-12s] Morning routine with ${p}.\n[12-22s] Texture shot + 3 benefits as text overlay.\n[22-30s] "Limited stock — order today."`],
 'Hooks':(p,t,a)=>[`"I wish I found ${p} sooner."`,`"3 things I stopped doing after ${p}."`,`"${a}, this is your sign."`,`"Why is nobody talking about ${p}?"`,`"I tested ${p} for 14 days. Here's what happened."`,`"Don't buy skincare until you watch this."`],
 'UGC brief':(p,t,a)=>[`UGC BRIEF — ${p}\n\nCreator: ${a}, 22–35, relatable and natural\nLength: 20–30 seconds, vertical 9:16\nTone: ${t}\n\nMust include:\n• Show the product in the first 3 seconds\n• Apply on camera, one honest reaction\n• Mention 1 benefit + cash on delivery\n\nAvoid: medical claims, filters, heavy editing.\nDeliverables: 2 raw takes + 1 edited.`]};
pages.creatives=()=>{const o=S.cg||{},lib=S.library;
  return ph('Creatives','Generate ad copy, hooks and scripts in seconds.','')+
  `<div class="g2e" style="grid-template-columns:380px 1fr"><div class="card"><div class="ch"><h3>Generator</h3><span class="aihead">✦ AI</span></div><form id="gf">
   <div class="fld"><label>Product</label><select class="inp" name="p">${S.products.map(p=>`<option ${o.p===p.name?'selected':''}>${p.name}</option>`).join('')}</select></div>
   <div class="fld"><label>Content type</label><select class="inp" name="type">${Object.keys(GEN).map(k=>`<option ${o.type===k?'selected':''}>${k}</option>`).join('')}</select></div>
   <div class="row2c"><div class="fld"><label>Tone</label><select class="inp" name="tone">${['Friendly','Bold','Professional'].map(k=>`<option ${o.tone===k?'selected':''}>${k}</option>`).join('')}</select></div><div class="fld"><label>Audience</label><select class="inp" name="aud">${['Women 25–40','Students','Busy moms','Skincare beginners'].map(k=>`<option ${o.aud===k?'selected':''}>${k}</option>`).join('')}</select></div></div>
   <button class="btn btn-a" style="width:100%;padding:11px" type="submit">✦ Generate</button></form></div>
  <div><div class="card" style="margin-bottom:14px"><div class="ch"><h3>Results</h3>${S.gen?`<small>${S.gen.length} variations</small>`:''}</div>${S.gen?S.gen.map((v,i)=>`<div class="var"><div class="vt"><span class="pill p-v">Variation ${i+1}</span><span><button class="btn btn-sm" data-a="copy" data-i="${i}">Copy</button> <button class="btn btn-sm" data-a="savelib" data-i="${i}">Save</button></span></div>${esc(v)}</div>`).join(''):'<div class="empty">Choose a product and click Generate.</div>'}</div>
  <div class="card"><div class="ch"><h3>Content library</h3><small>${lib.length} saved</small></div>${lib.length?lib.map(l=>`<div class="var"><div class="vt"><span><span class="pill p-m">${l.type}</span> <span class="mu" style="font-size:.74rem">${l.p}</span></span><span><button class="btn btn-sm" data-a="copylib" data-id="${l.id}">Copy</button> <button class="btn btn-sm btn-d" data-a="dellib" data-id="${l.id}">Delete</button></span></div>${esc(l.t)}</div>`).join(''):'<div class="empty">Saved creatives will appear here.</div>'}</div></div></div>`};

/* --- assistant --- */
function chatThread(){const c=S.convos.find(x=>x.id===S.chat);return`<div class="cth"><div style="display:flex;align-items:center;gap:11px"><div class="av" style="border-radius:50%">${c.name[0]}</div><div><b>${esc(c.name)}</b><div class="mu" style="font-size:.72rem">${c.ch} · ${c.human?'<span class="am">Human agent</span>':'<span class="up">AI handling</span>'}</div></div></div>${c.human?`<button class="btn btn-sm" data-a="chat-ai">Hand back to AI</button>`:`<button class="btn btn-sm btn-d" data-a="chat-esc">Escalate to human</button>`}</div>
 <div class="msgs" id="msgs">${c.msgs.map(m=>m.f==='sys'?`<div class="bub sys">— ${esc(m.t)} —</div>`:m.typing?`<div class="bub ai"><div class="typing"><i></i><i></i><i></i></div></div>`:`<div class="bub ${m.f}"><small>${m.f==='c'?esc(c.name):m.f==='ai'?'VERITY AI':'You (agent)'}</small>${esc(m.t)}</div>`).join('')}</div>
 <div class="cf"><div class="chips mu">${c.human?'':'Simulate customer: '}${c.human?'':['How much is the Glow Serum?','Is Sunscreen in stock?','Where is my order?','I want a refund'].map(q=>`<button data-a="chat-quick" data-q="${q}">${q}</button>`).join('')}</div><form id="cf" class="sendr"><input class="inp" id="ci" autocomplete="off" placeholder="${c.human?'Reply as human agent…':'Type as the customer to test the AI…'}"><button class="btn btn-p" type="submit">Send</button></form></div>`}
pages.assistant=()=>{const rep=S.convos.reduce((s,c)=>s+c.msgs.filter(m=>m.f==='ai').length,0);
  return ph('AI Assistant','Customer conversations across Messenger, Instagram and web chat.','')+
  `<div class="kpis c4"><div class="card kpi"><div class="l">Conversations today</div><div class="v">${S.convos.length*31}</div></div><div class="card kpi"><div class="l">Handled by AI</div><div class="v">${Math.round(100-S.convos.filter(c=>c.human).length/S.convos.length*100)}%</div></div><div class="card kpi"><div class="l">Avg. response time</div><div class="v">4s</div></div><div class="card kpi"><div class="l">Escalated</div><div class="v ${S.convos.some(c=>c.human)?'am':''}">${S.convos.filter(c=>c.human).length}</div></div></div>
  <div class="chat"><div class="cl">${S.convos.map(c=>`<div class="ci ${c.id===S.chat?'on':''}" data-a="chat-sel" data-id="${c.id}"><div class="av" style="border-radius:50%">${c.name[0]}</div><div><b>${esc(c.name)}${c.unread?`<span class="ct">${c.unread}</span>`:''}</b><small>${esc((c.msgs.filter(m=>m.f!=='sys').slice(-1)[0]||{}).t||'')}</small></div></div>`).join('')}</div><div class="ct2" id="thread">${chatThread()}</div></div>`};
after.assistant=()=>{const m=$('#msgs');if(m)m.scrollTop=m.scrollHeight};
function aiReply(c,text){const t=text.toLowerCase();
  let p=S.products.find(p=>t.includes(p.name.toLowerCase().split(' ')[0]))||null;
  if(/refund|return|damage|complain|scam|angry|galit/.test(t)){c.human=true;c.msgs.push({f:'sys',t:'AI escalated this chat to a human agent'});return"I'm really sorry about that. I've passed this to our team and they will contact you shortly."}
  if(/stock|available|avail|meron/.test(t)){p=p||S.products[2];return p.stock===0?`Sorry, ${p.name} is out of stock right now. I can notify you when it's back!`:`Yes! ${p.name} is in stock (${p.stock} left). Want me to reserve one for you?`}
  if(/price|how much|magkano|cost/.test(t)){p=p||S.products[0];return`${p.name} is ${peso(p.price)}. Free shipping on orders over ₱1,500, and COD is available.`}
  if(/order|track|status|where|asan/.test(t)){const o=S.orders.find(o=>o.c===c.name)||S.orders[3];return`Your order ${o.id} is currently ${o.st}. ${o.st==='Shipped'?'It should arrive in 1–2 days.':o.st==='Delivered'?'It has been delivered — enjoy!':'We\'ll update you as soon as it moves.'}`}
  if(/thank|salamat/.test(t))return"You're welcome! Let me know if you need anything else 💜";
  return"I can help with prices, stock, order tracking and product recommendations. What would you like to know?"}
function sendChat(text){const c=S.convos.find(x=>x.id===S.chat);if(!text.trim())return;
  if(c.human){c.msgs.push({f:'ag',t:text});$('#thread').innerHTML=chatThread();after.assistant();return}
  c.msgs.push({f:'c',t:text});const ty={typing:true};c.msgs.push(ty);$('#thread').innerHTML=chatThread();after.assistant();
  setTimeout(()=>{c.msgs.splice(c.msgs.indexOf(ty),1);const r=aiReply(c,text);c.msgs.push({f:'ai',t:r});if(S.chat===c.id&&location.hash==='#/assistant'){$('#thread').innerHTML=chatThread();after.assistant();const l=$('.cl');if(l)l.innerHTML=S.convos.map(c=>`<div class="ci ${c.id===S.chat?'on':''}" data-a="chat-sel" data-id="${c.id}"><div class="av" style="border-radius:50%">${c.name[0]}</div><div><b>${esc(c.name)}${c.unread?`<span class="ct">${c.unread}</span>`:''}</b><small>${esc((c.msgs.filter(m=>m.f!=='sys').slice(-1)[0]||{}).t||'')}</small></div></div>`).join('')}},900)}

/* --- import --- */
pages.import=()=>{const f=S.file;
  return ph('Data import','Upload CSV files. Imported rows are marked verified.',`<button class="btn" data-a="imp-sample">Download sample CSV</button>`)+
  `<div class="g2e" style="grid-template-columns:1.4fr 1fr"><div class="card"><div class="ch"><h3>Upload CSV</h3></div><label class="zone" id="zone" for="file"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg><b>${f?esc(f.name):'Drop a CSV here or click to browse'}</b>${f?`${f.rows.length} rows detected · looks like <span class="up">${f.type}</span>`:'Orders, ad spend or expenses'}</label><input type="file" id="file" accept=".csv,text/csv" hidden>
  ${f?`<div class="tbl" style="margin-top:18px"><table><thead><tr>${f.head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${f.rows.slice(0,5).map(r=>`<tr>${f.head.map((h,i)=>`<td>${esc(r[i]||'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Showing first 5 of ${f.rows.length} rows.${f.type==='Expenses'?' Expenses will be added to your profit calculations.':''}</p><div class="acts" style="margin-top:14px"><button class="btn btn-p" data-a="imp-run">Import ${f.rows.length} rows</button><button class="btn" data-a="imp-clear">Cancel</button></div>`:''}</div>
  <div class="card"><div class="ch"><h3>Import history</h3></div>${S.imports.map(i=>`<div class="setrow"><div><b>${esc(i.n)}</b><small>${i.type} · ${i.rows} rows · ${i.when}</small></div><span class="pill p-g">${i.st}</span></div>`).join('')}</div></div>`};

/* --- settings --- */
pages.settings=()=>ph('Settings','Manage your business, team and integrations.','<button class="btn btn-d" data-a="signout">Sign out</button>')+
 `<div class="g2e"><div class="card"><div class="ch"><h3>Business</h3></div><form id="bf"><div class="fld"><label>Business name</label><input class="inp" name="n" value="${esc(S.bizName)}" required></div><div class="row2c"><div class="fld"><label>Currency</label><select class="inp"><option>PHP (₱)</option><option>USD ($)</option></select></div><div class="fld"><label>Timezone</label><select class="inp"><option>Asia/Manila</option></select></div></div><button class="btn btn-p" type="submit">Save changes</button></form>
  <div class="setrow" style="margin-top:20px"><div><b>Daily profit email</b><small>Receive a summary every morning</small></div><span class="sw on" data-a="sw"></span></div><div class="setrow"><div><b>Low-stock alerts</b><small>Notify when stock hits reorder level</small></div><span class="sw on" data-a="sw"></span></div><div class="setrow"><div><b>AI auto-pause campaigns</b><small>Requires your approval each time</small></div><span class="sw" data-a="sw"></span></div></div>
 <div class="card"><div class="ch"><h3>Team</h3><button class="btn btn-sm" data-a="team-invite">+ Invite</button></div>${S.team.map(m=>`<div class="setrow"><div style="display:flex;gap:11px;align-items:center"><div class="av" style="border-radius:50%">${m.name[0]}</div><div><b>${esc(m.name)}</b><small>${esc(m.email)}</small></div></div><div class="acts">${m.role==='Owner'?'<span class="pill p-v">Owner</span>':`<select class="inp" style="width:100px;padding:5px 8px" data-ch="role" data-id="${m.id}">${['Admin','Staff'].map(r=>`<option ${m.role===r?'selected':''}>${r}</option>`).join('')}</select><button class="btn btn-sm btn-d" data-a="team-del" data-id="${m.id}">✕</button>`}</div></div>`).join('')}</div></div>
 <div class="card"><div class="ch"><h3>Integrations</h3><small>${S.ints.filter(i=>i.on).length} connected</small></div><div class="fgrid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${S.ints.map(i=>`<div class="card" style="padding:16px;background:var(--s2)"><div style="display:flex;gap:12px;align-items:center;margin-bottom:12px"><div class="il" style="background:${i.c}22;color:${i.c}">${i.n[0]}</div><div><b style="font-weight:500">${i.n}</b><div class="mu" style="font-size:.72rem">${i.d}</div></div></div><button class="btn btn-sm ${i.on?'':'btn-p'}" data-a="int-toggle" data-id="${i.id}" style="width:100%">${i.on?'✓ Connected · Disconnect':'Connect'}</button></div>`).join('')}</div></div>
 <div class="card" style="margin-top:14px;border-color:rgba(255,106,136,.25)"><div class="setrow"><div><b class="dn">Delete business</b><small>Permanently remove all data. This cannot be undone.</small></div><button class="btn btn-d" data-a="del-biz">Delete…</button></div></div>`;

/* ================= router ================= */
function badges(){const p=S.orders.filter(o=>o.st==='Pending').length,l=S.products.filter(x=>x.stock<=x.reorder).length,u=S.convos.reduce((s,c)=>s+c.unread,0);
  [['oc',p],['ic',l],['cc',u]].forEach(([id,n])=>{const e=$('#'+id);e.textContent=n||'';e.style.display=n?'':'none'});
  $('#ndot').style.display=S.notifs.some(n=>n.u)?'':'none';
  $('#bname').textContent=S.bizName;$('#bav').textContent=S.bizName.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
  const pct=Math.min(S.verified/S.total*100,100);$('#vtxt').textContent=`${S.verified.toLocaleString()} of ${S.total.toLocaleString()} rows verified`;$('#vbar').style.width=pct+'%'}
function route(keep){let n=location.hash.replace('#/','')||'dashboard';if(!Object.hasOwn(pages,n))n='dashboard';const y=scrollY;
  $$('.nav').forEach(a=>a.classList.toggle('on',a.dataset.r===n));$('#view').innerHTML=pages[n]();after[n]&&after[n]();badges();$('#sb').classList.remove('open');
  if(!keep)scrollTo(0,0);else scrollTo(0,y)}
addEventListener('hashchange',()=>{closeAll();if(location.hash==='#/assistant'){const c=S.convos.find(x=>x.id===S.chat);if(c)c.unread=0}route()});
const rr=()=>route(true);

/* ================= overlays ================= */
function closeAll(){$('#ov').classList.remove('show');$('#dov').classList.remove('show');$('#nd').classList.remove('show');$('#ud').classList.remove('show')}
function modal({title,body,submit='Save',wide,onSubmit,cancel=true}){
  $('#ov').innerHTML=`<form class="modal ${wide?'wide':''}" id="mf"><div class="mh"><h3>${title}</h3><button type="button" class="x" data-a="close">✕</button></div><div class="mb2">${body}</div><div class="mf">${cancel?'<button type="button" class="btn" data-a="close">Cancel</button>':''}<button class="btn btn-p" type="submit">${submit}</button></div></form>`;
  $('#ov').classList.add('show');const f=$('#mf');f.onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f));if(onSubmit(d)!==false)$('#ov').classList.remove('show')};const i=f.querySelector('input,select,textarea');i&&setTimeout(()=>i.focus(),50)}
const F=(l,n,v='',t='text',x='')=>`<div class="fld"><label>${l}</label><input class="inp" name="${n}" type="${t}" value="${esc(v)}" ${x} required></div>`;
const SEL=(l,n,opts,v)=>`<div class="fld"><label>${l}</label><select class="inp" name="${n}">${opts.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select></div>`;
function palette(){const items=[...[['Dashboard','dashboard'],['Profit','profit'],['Orders','orders'],['Inventory','inventory'],['Ads Intelligence','ads'],['Creatives','creatives'],['AI Assistant','assistant'],['Data import','import'],['Settings','settings']].map(([n,r])=>({n,t:'Page',go:r})),...S.orders.map(o=>({n:`${o.id} · ${o.c}`,t:'Order',go:'orders',o:o.id})),...S.products.map(p=>({n:p.name,t:'Product',go:'inventory'}))];
  $('#ov').innerHTML=`<div class="pal"><input id="pq" placeholder="Search pages, orders, products…" autocomplete="off"><div class="res" id="pr"></div></div>`;$('#ov').classList.add('show');
  const draw=()=>{const q=$('#pq').value.toLowerCase(),r=items.filter(i=>i.n.toLowerCase().includes(q)).slice(0,9);window._pr=r;$('#pr').innerHTML=r.length?r.map((i,k)=>`<div class="ri ${k?'':'sel'}" data-a="pal-go" data-k="${k}">${esc(i.n)}<small>${i.t}</small></div>`).join(''):'<div class="empty">No results</div>'};
  $('#pq').oninput=draw;$('#pq').onkeydown=e=>{if(e.key==='Enter'&&window._pr[0])goPal(0)};draw();setTimeout(()=>$('#pq').focus(),30)}
function goPal(k){const i=window._pr[k];closeAll();location.hash='#/'+i.go;if(i.o)setTimeout(()=>openOrder(i.o),60)}

/* ================= actions ================= */
const A={
 menu:()=>$('#sb').classList.toggle('open'),
 close:()=>closeAll(),
 palette:()=>palette(),'pal-go':a=>goPal(+a.dataset.k),
 period:a=>{S.period=+a.dataset.v;rr()},
 notif:()=>{const d=$('#nd');$('#ud').classList.remove('show');if(d.classList.contains('show'))return d.classList.remove('show');
   d.innerHTML=`<h4>Notifications<a data-a="readall">Mark all read</a></h4>${S.notifs.map((n,i)=>`<div class="di ${n.u?'':'read'}" data-a="notif-go" data-i="${i}"><i></i><div><b>${n.t}</b><small>${n.s}</small></div></div>`).join('')}`;d.classList.add('show')},
 readall:()=>{S.notifs.forEach(n=>n.u=false);badges();$('#nd').classList.remove('show');toast('All notifications marked as read')},
 'notif-go':a=>{const n=S.notifs[+a.dataset.i];n.u=false;closeAll();location.hash='#/'+n.r;badges()},
 user:()=>{const d=$('#ud');$('#nd').classList.remove('show');if(d.classList.contains('show'))return d.classList.remove('show');
   d.innerHTML=`<div style="padding:12px 10px 8px"><b>Juan Reyes</b><div class="mu" style="font-size:.74rem">member17@example.test</div></div><a class="di" href="#/settings"><div><b>Settings</b></div></a><div class="di" data-a="switch"><div><b>Switch business</b></div></div><div class="di" data-a="signout"><div><b class="dn">Sign out</b></div></div>`;d.classList.add('show')},
 switch:()=>{closeAll();modal({title:'Switch business',body:`<div class="setrow"><div><b>${esc(S.bizName)}</b><small>Current</small></div><span class="pill p-g">Active</span></div><div class="setrow"><div><b>Manila Home Goods</b><small>Admin</small></div><button type="button" class="btn btn-sm" data-a="close">Switch</button></div>`,submit:'Done',cancel:false,onSubmit:()=>{}})},
 signout:()=>{closeAll();$('#login').classList.add('show')},
 sw:a=>a.classList.toggle('on'),
 /* dashboard */
 'ins-pause':()=>{S.campaigns.find(c=>c.id===3).status='paused';toast('Campaign "Glow Serum – Broad" paused');rr()},
 /* profit */
 sort:a=>{const k=a.dataset.k;S.sort=S.sort.k===k?{k,d:-S.sort.d}:{k,d:-1};rr()},
 'profit-export':()=>{const M=S.M;dl('verity-profit-report.csv',`Line,Amount\nRevenue,${M.rev.toFixed(0)}\nProduct costs,${M.cogs.toFixed(0)}\nAdvertising,${M.ads.toFixed(0)}\nShipping & COD,${M.ship.toFixed(0)}\nReturns,${M.ref.toFixed(0)}\nPlatform fees,${M.fees.toFixed(0)}\nOperating expenses,${M.ox.toFixed(0)}\nEstimated net profit,${M.net.toFixed(0)}\n`);toast('Report downloaded')},
 'exp-add':()=>modal({title:'Add monthly expense',body:SEL('Category','cat',['Staff salaries','Packaging','Software','Rent','Utilities','Other'])+F('Monthly amount (₱)','amt','','number','min="1"'),submit:'Add expense',onSubmit:d=>{S.expenses.push({id:Date.now(),cat:d.cat,amt:+d.amt});toast('Expense added — profit updated');rr()}}),
 'exp-del':a=>{S.expenses=S.expenses.filter(e=>e.id!=a.dataset.id);toast('Expense removed');rr()},
 /* orders */
 otab:a=>{S.otab=a.dataset.v;rr()},
 'order-open':a=>openOrder(a.dataset.id),
 ostatus:a=>{const o=S.orders.find(x=>x.id===a.dataset.id);o.st=a.dataset.v;toast(`${o.id} marked as ${o.st}`);if(o.st==='Delivered'){}rr();openOrder(o.id)},
 'order-new':()=>modal({title:'New order',body:F('Customer name','c','','text','placeholder="e.g. Ella Domingo"')+SEL('Product','pid',S.products.map(p=>p.sku+' · '+p.name))+`<div class="row2c">${F('Quantity','q','1','number','min="1" max="20"')}${SEL('Payment','pay',['COD','GCash','Card','Maya'])}</div>`+SEL('City','city',['Quezon City','Cebu City','Davao City','Makati','Pasig','Olongapo','Baguio']),submit:'Create order',onSubmit:d=>{const sku=d.pid.split(' · ')[0],p=prodBy(sku),id='NX-'+(Math.max(...S.orders.map(o=>+o.id.slice(3)))+1);S.orders.unshift({id,c:d.c,city:d.city,pid:sku,qty:+d.q,total:p.price*+d.q,pay:d.pay,st:'Pending',day:0});p.stock=Math.max(0,p.stock-+d.q);toast(`Order ${id} created`);rr()}}),
 'orders-export':()=>{dl('verity-orders.csv','order_id,customer,city,product,qty,total,payment,status\n'+S.orders.map(o=>[o.id,`"${o.c}"`,o.city,prodBy(o.pid).name,o.qty,o.total,o.pay,o.st].join(',')).join('\n'));toast('Orders exported')},
 /* inventory */
 itab:a=>{S.itab=a.dataset.v;rr()},
 restock:a=>{const p=prodBy(a.dataset.id);modal({title:'Restock '+p.name,body:`<p class="mu" style="margin-bottom:14px;font-size:.84rem">Current stock: <b style="color:var(--text)">${p.stock}</b> · Reorder level: ${p.reorder}</p>`+F('Units to add','q','100','number','min="1"'),submit:'Add stock',onSubmit:d=>{p.stock+=+d.q;toast(`${p.name}: +${d.q} units (now ${p.stock})`);rr()}})},
 'inv-add':()=>modal({title:'Add product',body:F('Product name','n')+F('SKU','sku','SKU-'+rand(600,999))+`<div class="row2c">${F('Unit cost (₱)','cost','','number','min="0"')}${F('Selling price (₱)','price','','number','min="1"')}</div><div class="row2c">${F('Starting stock','stock','50','number','min="0"')}${F('Reorder level','re','20','number','min="0"')}</div>`,submit:'Add product',onSubmit:d=>{const gs=['#ff9f6a,#ff5fa2','#8b7bff,#4de0ff','#3df5a8,#8b7bff','#ffc15e,#ff6a88'];S.products.push({sku:d.sku,name:d.n,cost:+d.cost,price:+d.price,stock:+d.stock,reorder:+d.re,g:gs[rand(0,3)],share:.03,margin:Math.max(.05,(d.price-d.cost)/d.price*.5)});toast(`${d.n} added`);rr()}}),
 /* ads */
 'camp-toggle':a=>{const c=S.campaigns.find(x=>x.id==a.dataset.id);c.status=c.status==='active'?'paused':'active';toast(`${c.name} ${c.status==='active'?'resumed':'paused'}`);rr()},
 budget:a=>{const c=S.campaigns.find(x=>x.id==a.dataset.id);c.budget=Math.max(100,c.budget+ +a.dataset.v);rr()},
 'camp-apply':a=>{const c=S.campaigns.find(x=>x.id==a.dataset.id),k=rec(c).a;if(k==='pause')c.status='paused';if(k==='resume')c.status='active';if(k==='scale')c.budget=Math.round(c.budget*1.2/50)*50;toast(`Applied: ${rec({...c,status:c.status}).a?'':'done'} ${c.name}`.replace('Applied:  ','Applied: '));toast(`Recommendation applied to "${c.name}"`);rr()},
 'ads-sync':a=>{a.disabled=true;a.textContent='Syncing…';setTimeout(()=>{S.campaigns.forEach(c=>{if(c.status==='active'){c.spend+=rand(300,900);c.rev+=rand(600,3000);c.purch+=rand(0,3)}});toast('Meta Ads synced');rr()},900)},
 /* creatives */
 copy:a=>{navigator.clipboard&&navigator.clipboard.writeText(S.gen[+a.dataset.i]);toast('Copied to clipboard')},
 savelib:a=>{S.library.unshift({id:Date.now(),type:S.cg.type,p:S.cg.p,t:S.gen[+a.dataset.i]});toast('Saved to library');rr()},
 copylib:a=>{navigator.clipboard&&navigator.clipboard.writeText(S.library.find(l=>l.id==a.dataset.id).t);toast('Copied to clipboard')},
 dellib:a=>{S.library=S.library.filter(l=>l.id!=a.dataset.id);toast('Removed from library');rr()},
 /* assistant */
 'chat-sel':a=>{S.chat=+a.dataset.id;S.convos.find(c=>c.id===S.chat).unread=0;rr()},
 'chat-quick':a=>sendChat(a.dataset.q),
 'chat-esc':()=>{const c=S.convos.find(x=>x.id===S.chat);c.human=true;c.msgs.push({f:'sys',t:'Escalated to a human agent by you'});toast('Chat escalated to human agent');rr()},
 'chat-ai':()=>{const c=S.convos.find(x=>x.id===S.chat);c.human=false;c.msgs.push({f:'sys',t:'Handed back to AI'});toast('AI is handling this chat again');rr()},
 /* import */
 'imp-sample':()=>{dl('verity-sample-expenses.csv','date,category,amount,description\n2026-12-01,Software,2500,Canva Pro\n2026-12-03,Packaging,8000,Boxes and tape\n2026-12-05,Other,1500,Photoshoot props\n');toast('Sample CSV downloaded — try importing it!')},
 'imp-clear':()=>{S.file=null;rr()},
 'imp-run':()=>{const f=S.file;let n=0;if(f.type==='Expenses'){const ci=f.head.findIndex(h=>/categ/i.test(h)),ai=f.head.findIndex(h=>/amount/i.test(h));f.rows.forEach(r=>{const amt=parseFloat(r[ai]);if(amt>0){S.expenses.push({id:Date.now()+n++,cat:r[ci]||'Other',amt})}})}
   S.verified=Math.min(S.total,S.verified+f.rows.length);S.imports.unshift({n:f.name,type:f.type,rows:f.rows.length,when:'Just now',st:'Verified'});S.notifs.unshift({t:'CSV import complete',s:`${f.rows.length} rows imported from ${f.name}`,r:'import',u:true});S.file=null;toast(f.type==='Expenses'?`Imported ${f.rows.length} rows — expenses added to profit`:`Imported ${f.rows.length} rows`);rr()},
 /* settings */
 'team-invite':()=>modal({title:'Invite teammate',body:F('Email','e','','email','placeholder="member19@example.test"')+SEL('Role','r',['Admin','Staff']),submit:'Send invite',onSubmit:d=>{S.team.push({id:Date.now(),name:d.e.split('@')[0].replace(/^./,c=>c.toUpperCase()),email:d.e,role:d.r});toast(`Invite sent to ${d.e}`);rr()}}),
 'team-del':a=>{S.team=S.team.filter(m=>m.id!=a.dataset.id);toast('Member removed');rr()},
 'int-toggle':a=>{const i=S.ints.find(x=>x.id===a.dataset.id);if(i.on){i.on=false;toast(`${i.n} disconnected`);return rr()}
   modal({title:'Connect '+i.n,body:`<p class="mu" style="font-size:.86rem;line-height:1.6">VERITY will request read access to <b style="color:var(--text)">${i.d.toLowerCase()}</b>. You can disconnect anytime.</p>`,submit:'Authorize',onSubmit:()=>{setTimeout(()=>{i.on=true;toast(`${i.n} connected`);rr()},500)}})},
 'del-biz':()=>modal({title:'Delete business?',body:`<p class="mu" style="margin-bottom:14px">Type <b style="color:var(--text)">${esc(S.bizName)}</b> to confirm. (Demo only — nothing is deleted.)</p>`+F('Business name','c'),submit:'Delete',onSubmit:d=>{if(d.c!==S.bizName){toast('Name does not match',1);return false}toast('Demo mode: nothing was deleted')}})
};

/* ================= global listeners ================= */
document.addEventListener('click',e=>{
  if(!e.target.closest('.dd')&&!e.target.closest('[data-a="notif"]')&&!e.target.closest('[data-a="user"]')){$('#nd').classList.remove('show');$('#ud').classList.remove('show')}
  if(e.target.id==='ov'||e.target.id==='dov'){closeAll();return}
  const a=e.target.closest('[data-a]');if(!a)return;
  const fn=A[a.dataset.a];if(fn){if(a.tagName==='A'&&a.getAttribute('href'))return;fn(a,e)}
});
document.addEventListener('input',e=>{const k=e.target.dataset.in;if(!k)return;
  if(k==='oq'){S.oq=e.target.value;$('#otb').innerHTML=ordersBody()}
  if(k==='iq'){S.iq=e.target.value;$('#itb').innerHTML=invBody()}});
document.addEventListener('change',e=>{
  if(e.target.dataset.ch==='role'){S.team.find(m=>m.id==e.target.dataset.id).role=e.target.value;toast('Role updated')}
  if(e.target.id==='file'&&e.target.files[0])readFile(e.target.files[0])});
document.addEventListener('submit',e=>{
  const id=e.target.id;
  if(id==='gf'){e.preventDefault();const d=Object.fromEntries(new FormData(e.target));S.cg=d;S.gen=GEN[d.type](d.p,d.tone,d.aud);toast(`${S.gen.length} variations generated`);rr()}
  if(id==='cf'){e.preventDefault();const i=$('#ci');sendChat(i.value);}
  if(id==='bf'){e.preventDefault();S.bizName=new FormData(e.target).get('n').trim()||S.bizName;toast('Business settings saved');badges();rr()}
  if(id==='lf'){e.preventDefault();$('#login').classList.remove('show');toast('Signed in as member17@example.test')}
});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();palette()}
  if(e.key==='Escape'){closeAll();$('#sb').classList.remove('open')}});
['dragover','dragleave','drop'].forEach(ev=>document.addEventListener(ev,e=>{const z=e.target.closest&&e.target.closest('#zone');if(!z)return;e.preventDefault();z.classList.toggle('drag',ev==='dragover');if(ev==='drop'&&e.dataTransfer.files[0])readFile(e.dataTransfer.files[0])}));
function parseCSV(t){return t.trim().split(/\r?\n/).map(l=>{const o=[];let c='',q=false;for(const ch of l){if(ch==='"')q=!q;else if(ch===','&&!q){o.push(c);c=''}else c+=ch}o.push(c);return o.map(x=>x.trim())})}
function readFile(f){const r=new FileReader();r.onload=()=>{const rows=parseCSV(r.result);if(rows.length<2){toast('That CSV looks empty',1);return}const head=rows[0],low=head.join(',').toLowerCase();
  S.file={name:f.name,head,rows:rows.slice(1),type:/categ/.test(low)?'Expenses':/campaign|spend/.test(low)?'Ad spend':'Orders'};rr()};r.readAsText(f)}

route();
