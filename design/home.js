// The daily brief, original cost waterfall, courier and ad details live below the summary.
(() => {
  const view = $('#v-overview');
  const detail=document.createElement('details');
  detail.id='daily-detail';
  detail.innerHTML='<summary>Daily brief, checklist & sales breakdown</summary>';
  detail.append(...view.children);
  const main=document.createElement('div');
  main.id='snapshot';
  view.append(main,detail);
  if(!ME.demo || IS_PARTNER) view.prepend($('#ten-wrap'));
  const picker=document.createElement('select');
  picker.id='range';
  picker.setAttribute('aria-label','Performance period');
  picker.innerHTML='<option value="today">Today</option><option selected value="week">This week</option><option value="month">This month</option>';
  $('#sync-pill').before(picker);
  picker.hidden=!view.classList.contains('on');
  picker.onchange=()=>$(`[data-period="${picker.value}"]`).click();
  $$('[data-period]').forEach(b=>b.addEventListener('click',()=>{picker.value=period;render()}));
  // Comparative sample ledger: prior sales, prior costs, prior orders, current orders.
  const windows={
    today:[20800,14600,42,46,'yesterday'],
    week:[120000,92000,200,218,'previous week to date'],
    month:[573000,446000,1216,1288,'previous month to date']
  };
  const pictures=['linen','basket','mug'];
  let sort=3, order=-1, expanded=true;
  function delta(now,old){
    const n=(now/old-1)*100;
    return (n<0?'↓ ':'↑ ')+Math.abs(n).toFixed(1)+'%';
  }
  function spark(canvas,values){
    const ctx=canvas.getContext('2d');
    ctx.strokeStyle=getComputedStyle(canvas).color;
    ctx.lineWidth=3;ctx.lineJoin='round';
    values.forEach((v,i)=>ctx.lineTo(2+i*14,34-v));
    ctx.stroke();
  }
  function showProducts(){
    const list=PRODUCTS.map(([name,n,s,p],i)=>{
      const units=period==='week'?n:period==='today'?[12,9,25][i]:[375,200,713][i];
      const revenue=period==='week'?s:period==='today'?[8900,6150,6400][i]:[298000,169000,131400][i];
      const profit=period==='week'?p:period==='today'?[3250,2760,1100][i]:[88700,42400,14000][i];
      return [CAT[i].n,units,revenue,profit,profit/revenue*100,i];
    });
    $('#sort-products').value=sort;
    $('#direction').textContent=order===1?'↑ Ascending':'↓ Descending';
    list.sort((a,b)=>order*(sort===0?a[0].localeCompare(b[0]):a[sort]-b[sort]));
    $('#rank').innerHTML=`<thead><tr>${['Product','Units','Sales','Net profit','Margin'].map((n,i)=>`<th ${sort===i?'aria-sort="'+(order===1?'ascending':'descending')+'"':''}><button data-sort="${i}" data-ro-ok>${n} ${i===sort?order===1?'↑':'↓':''}</button></th>`).join('')}<th aria-label="Actions"></th></tr></thead>
    <tbody>${list.map(([name,n,s,p,m,i])=>`<tr><td><button class="product-name" data-info="${i}" data-ro-ok><img src="assets/${pictures[i]}.png" alt="">${esc(name)}</button></td><td>${n}</td><td>${peso(s)}</td><td class="good">${peso(p)}</td><td>${m.toFixed(1)}%</td><td><button class="more" aria-label="Details for ${name}" data-info="${i}" data-ro-ok>•••</button></td></tr>`).join('')}</tbody>`;
  }
  function render(){
    const [base,expenses,count,orders,comparison]=windows[period];
    const {sales,parts}=P[period], costs=parts.reduce((a,b)=>a+b,0), net=sales-costs;
    const claims=CLAIMS.filter(c=>c.st!=='won');
    const tasks=[];
    const claim=openClaims().find(c=>c.id==='NX-10412');
    if(claim) tasks.push(['clock','Unpaid COD from J&T','₱1,450 · Est. deadline Dec 18','Review claim','claim']);
    if(CAT[0].stock<=18) tasks.push(['box',esc(CAT[0].n)+' is running low',Math.ceil(CAT[0].stock/6)+' days of stock left','Check stock','inventory']);
    if(ADS[2].on) tasks.push(['ads','Ceramic Mug ad is losing money','₱620 loss this week','Review ad','ads']);
    main.innerHTML=`
      <section id="performance">
        <div class="section-bar"><h2>Store performance</h2><span>vs. ${comparison}</span></div>
        <div class="figures">
          <div>Est. net profit<strong>${peso(net)} <small class="good">${Math.round(net/sales*100)}% margin</small></strong><span class="good">${delta(net,base-expenses)} <canvas width="146" height="36" aria-hidden="true"></canvas></span></div>
          <div>Sales <small class="verified">${ic('check')} Verified</small><strong>${peso(sales)}</strong><span>${delta(sales,base)} <canvas width="146" height="36" aria-hidden="true"></canvas></span></div>
          <div>Total costs<strong>${peso(costs)}</strong>${delta(costs,expenses)}</div>
          <div>Orders<strong>${orders.toLocaleString()}</strong>${delta(orders,count)}</div>
        </div>
      </section>
      <section id="attention">
        <div class="section-bar"><h2><button id="toggle-tasks" data-ro-ok aria-expanded="${expanded}">Needs attention <small>${tasks.length}　${expanded?'⌄':'›'}</small></button></h2><span>Thu, Dec 17</span></div>
        <div id="task-list" ${expanded?'':'hidden'}>${tasks.map(([icon,name,note,action,key])=>`<div class="priority">${ic(icon)}<b>${name}</b><span>${note}</span><button data-task="${key}" ${key==='claim'?'class="btn pri"':'data-ro-ok'}>${action}${key==='claim'?'':' →'}</button></div>`).join('')||'<p>All priority items cleared.</p>'}</div>
      </section>
      <section>
        <div class="section-bar"><h2>Profit by product</h2><button data-go="profit">View profit →</button></div>
        <label class="mobile-sort">Sort by <select id="sort-products">${['Product','Units','Sales','Net profit','Margin'].map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')}</select><button data-ro-ok id="direction" aria-label="Reverse sort order"></button></label>
        <table id="rank"  aria-label="Product profit"></table>
      </section>
      <section>
        <div class="section-bar"><h2>Payments</h2></div>
        <button id="transit" class="payment" data-ro-ok>${ic('truck')}COD in transit <b>₱18,750</b> ›</button>
        <button class="payment" data-go="recover">${ic('box')}${claims.length} ${claims.length===1?'open claim':'open claims'} <b>${peso(toRecover())}</b> ›</button>
      </section>`;
    const lines=$$('canvas',main);
    spark(lines[0],[6,6,6,14,13,16,20,27,28,31,31]);
    spark(lines[1],[4,5,11,16,14,10,11,22,24,22,31]);
    showProducts();
  }
  main.onchange=e=>{
    if(e.target.id==='sort-products'){sort=+e.target.value;order=sort?-1:1;showProducts()}
  };
  main.onclick=e=>{
    if(e.target.closest('#direction')){order=-order;showProducts();return}
    const b=e.target.closest('button'); if(!b)return;
    if(b.id==='toggle-tasks'){
      expanded=!expanded;render();$('#toggle-tasks').focus();
    }
    if(b.id==='transit')sheet('<h3>COD in transit</h3><p>Collected by couriers, pending remittance.</p>'+$('#couriers').innerHTML,false);
    if(b.dataset.task==='claim'){
      cf='todo';drawClaims();
      const btn=$('[data-claim="NX-10412"]');
      if(btn)btn.click();else go('recover');
    } else if(b.dataset.task)go(b.dataset.task);
    if(b.hasAttribute('data-sort')){
      const key=+b.dataset.sort;order=sort===key?-order:key? -1:1;sort=key;showProducts();$(`[data-sort="${key}"]`).focus();
    }
    if(b.hasAttribute('data-info')){
      const i=+b.dataset.info,p=CAT[i];
      sheet(`<h3>${esc(p.n)}</h3><div class="pl">Stock<b>${p.stock}</b></div><div class="pl">Unit price<b>${peso(p.price)}</b></div>
        <div class="row"><button data-sheetgo="inventory" class="btn" data-ro-ok>Check stock</button>${IS_PARTNER?'':'<button class="btn pri" id="edit-home">Edit product</button>'}</div>`,false);
      if(!IS_PARTNER)$('#edit-home').onclick=()=>{closeSheet();productForm(p)};
    }
  };
  document.addEventListener('nx:changed',render);
  document.addEventListener('nx:view',e=>{picker.hidden=e.detail!=='overview';if(!picker.hidden)render()});
  render();
})();
