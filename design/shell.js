// Shared navigation for the store, staff and platform workspaces.
(() => {
  const admin = document.body.dataset.page === 'admin';
  const nav = $('.nav'), top = $('.top'), rail = $('.rail');
  const role = ROLE_LABEL[ME.role];
  const footer = $('.nav-foot');
  const routes = new Map($$('.nav [data-go]').map(el=>[el.dataset.go,el]));
  const iconButton = (label, icon, action, cls='nl') => {
    const b = document.createElement('button');
    b.className=cls;
    b.setAttribute('data-ro-ok','');
    b.title=label;
    b.setAttribute('aria-label',label);
    b.innerHTML = ic(icon)+'<span>'+esc(label)+'</span>';
    b.onclick=action;
    return b;
  };
  function visit(key) {
    closeTools();
    go(key);
  }
  const drawer=document.createElement('dialog');
  drawer.className='directory';
  drawer.setAttribute('aria-label','Workspace menu');
  document.body.append(drawer);
  const originalMode = $('.mode-sw');
  const modes = originalMode || document.createElement('div');
  function closeTools(){drawer.close();$('.nav').classList.remove('open')}
  function menu(title,items){
    closeTools();
    drawer.innerHTML=`<header><h2>${esc(title)}</h2></header>`;
    $('header',drawer).append(iconButton('Close','x',closeTools,'icon-btn'));
    drawer.append(...items);
    drawer.showModal();
  }
  drawer.onclick=e=>{if(e.target===drawer && e.clientX<drawer.getBoundingClientRect().left) closeTools()};
  const openTools = (settings=false) => {
    const links=[];
    if(admin){
      if(!settings) links.push(modes);
      for (const [group,tools] of NAV){
        if(settings && !['Setup','Team and trust'].includes(group)) continue;
        const block=document.createElement('section');
        block.innerHTML='<h3>'+esc(group || 'Workspace')+'</h3>';
        tools.forEach(([key,label,icon])=>block.append(iconButton(label,icon,()=>visit(key))));
        links.push(block);
      }
      if(!settings && !IS_PARTNER) {
        links.push(iconButton('Store analytics','chart',()=>location.href='dashboard.html'));
      }
    } else {
      routes.forEach((b,id)=>links.push(iconButton(b.dataset.title,'arrow',()=>visit(id))));
    }
    menu(settings?'Settings':'All tools',links);
  };
  const brand=$('.brand',nav);
  brand.innerHTML=`<img src="assets/verity-mark.svg" alt="">Verity${ME.role==='hq'?' HQ':''}`;
  const toggle=iconButton('Toggle navigation','menu',()=>{
    if(matchMedia('(max-width: 900px)').matches) nav.classList.remove('open');
    else document.body.classList.toggle('compact');
  },'icon-btn collapse-nav');
  toggle.innerHTML='«';
  brand.append(toggle);
  const business=iconButton(ME.biz||'Verity HQ','building',()=>{
    const account=document.createElement('p');
    account.textContent=ME.name+' · '+role+' · '+(ME.biz||'Verity HQ');
    menu('Workspace',[account,iconButton('Switch profile','swap',()=>location.href='login.html'),
      iconButton('Log out','arrow',()=>{closeTools();footer.click()})]);
  },'workspace-select');
  business.querySelector('svg')?.remove();
  const group=(label,children)=>{
    const wrap=document.createElement('details');
    wrap.open=true;
    wrap.innerHTML='<summary>'+label+'</summary>';
    children.forEach(([id,title,icon])=>{
      const b=routes.get(id);
      b.innerHTML=ic(icon)+esc(title)+(id==='recover'?'<span id="n-recover">'+openClaims().length+'</span>':'');
      wrap.append(b);
    });
    nav.append(wrap);
  };
  const help=$('#helpbtn') || iconButton('Help','help',()=>{ showAllHelp();nav.classList.remove('open');toast('Page tips are visible') });
  help.className='nl';help.dataset.roOk='';
  const activity=iconButton('AI activity','spark',()=>toggleRail(true));
  activity.id='activity';
  if(admin){
    nav.replaceChildren(brand,business,routes.get('overview'),activity);
    group('Sell',[['orders','Orders','orders'],['products','Products','tag'],['inventory','Stock','box'],['service','Customer chats','chat']]);
    group('Money',[['profit','Profit','profit'],['recover','Money recovery','recover'],['cash','Cash flow','cash']]);
    group('Grow',[['ads','Ads','ads'],['research','Trend Radar','radar']]);
    const all=iconButton('All tools','menu',()=>openTools());
    all.id='all-tools';
    nav.append(all);
    navMode(NX.get('nav-mode','full'));
  } else {
    brand.after(business);
    if(rail) business.after(activity);
  }
  const bottom=document.createElement('div');
  bottom.className='nav-bottom';
  footer.setAttribute('role','button');footer.tabIndex=0;
  footer.innerHTML=`<span class="avatar">${esc(NX.ini(ME.biz || ME.name))}</span>${esc(role)}`;
  bottom.append(help,iconButton('Settings','gear',()=>openTools(true)),footer);
  nav.append(bottom);

  const ask=$('#ask');
  ask.placeholder='Ask Verity';
  const search=ask.closest('label');
  search.querySelector('svg')?.remove();
  search.insertAdjacentHTML('afterbegin',ic('search'));
  search.insertAdjacentHTML('beforeend','<kbd>⌘ K</kbd>');
  const sync=$('#sync-pill');
  if(sync) {
    ask.closest('.ask').after(sync);
    sync.innerHTML=ic('check')+'<span>Synced 9:40 AM</span>';
    sync.title='Sync health';sync.setAttribute('aria-label','Sync health');
  }
  const title=$('#page-title');
  const drawTitle=key=>{
    const r=routes.get(key);
    title.innerHTML=ic('home')+esc(r?.dataset.title||key);
    document.title=title.textContent+' · Verity';
    for(const [id,b] of routes){
      b.classList.toggle('on',id===key);
      if(id===key) {
        b.setAttribute('aria-current','page');
        const parent=b.closest('details');if(parent)parent.open=true;
      } else b.removeAttribute('aria-current');
    }
    document.body.dataset.view=key;
    if (rail) toggleRail(false);
    if(drawer.open) drawer.close();
  };
  function toggleRail(on){
    nav.classList.remove('open');
    rail.classList.toggle('shown',on);
    activity.setAttribute('aria-expanded',String(on));
    if(on) $('.icon-btn',rail).focus();
  }
  if(rail){
    const x=iconButton('Close activity','x',()=>toggleRail(false),'icon-btn');
    $('.rail-h',rail).append(x);
    const alertButton=iconButton('Notifications','bell',()=>{
      toggleRail(!rail.classList.contains('shown'));
    },'icon-btn');
    alertButton.id='alerts';
    top.querySelector('[onclick*="alerts"]')?.remove();
    top.append(alertButton);
  }
  const shade=document.createElement('button');
  shade.className='dismiss';shade.dataset.roOk='';shade.setAttribute('aria-label','Dismiss menu');
  document.body.append(shade);
  shade.onclick=()=>{ nav.classList.remove('open'); if(rail)toggleRail(false); };
  document.addEventListener('nx:view',e=>drawTitle(e.detail));
  drawTitle($('.view.on').id.slice(2));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape') {shade.click();ask.blur();$('.ask').classList.remove('on')}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();closeTools();ask.focus()}
    if((e.key==='Enter'||e.key===' ') && e.target.matches('.nav-foot,.cv,.tk,[role=button]:not(button)')){
      e.preventDefault();e.target.click();
    }
    if(e.key==='Tab'){
      const d=$('#ov.on') || $('#sheet.on') || $('.rail.shown') || $('.nav.open');
      if(!d)return;
      const list=$$('input,select,textarea,button:not(:disabled),[tabindex="0"],a[href]',d).filter(b=>b.offsetWidth);
      if(!d.contains(e.target) || e.target===(e.shiftKey?list[0]:list.at(-1))) {
        e.preventDefault(); (e.shiftKey?list.at(-1):list[0])?.focus();
      }
    }
  });
  // Give wide datasets independent scrolling without shrinking neighboring controls.
  function enhance(){
    $$('table').forEach(t=>{
      if(t.closest('.table-scroll,#snapshot'))return;
      const box=document.createElement('div');
      box.className='table-scroll'; box.tabIndex=0;
      box.setAttribute('aria-label','Scrollable table');
      t.before(box); box.append(t);
    });
    $$('.cv,.tk,.switch').forEach(b=>{
      if(b.tagName!=='BUTTON'){b.tabIndex=0;b.setAttribute('role','button')}
      if(b.matches('.switch'))b.setAttribute('aria-label',b.parentElement.innerText.trim());
    });
    $$('button:not([aria-label])').forEach(b=>{
      if(!b.textContent.trim() && b.title)b.setAttribute('aria-label',b.title);
    });
  }
  enhance();
  const observer=new MutationObserver(enhance);
  observer.observe(document.body,{childList:true,subtree:true});
})();

