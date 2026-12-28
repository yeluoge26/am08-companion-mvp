(() => {
'use strict';
const D=window.CANDY_DATA||{characters:[],slides:[],videos:[]}, STATIC=document.querySelector('meta[name=app-mode]')?.content==='static';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const image=p=>esc(p||D.characters[0]?.image||'');
const key=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const date=s=>`<span translate="no" data-locale-date="${esc(s)}">${new Date(s).toLocaleDateString(window.CandyI18n.locale)}</span>`;
const money=(v,c='USD')=>`<span translate="no" data-locale-money="${v}" data-currency="${esc(c)}">${new Intl.NumberFormat(window.CandyI18n.locale,{style:'currency',currency:c}).format(v/(10**new Intl.NumberFormat('en',{style:'currency',currency:c}).resolvedOptions().maximumFractionDigits))}</span>`;
let plans=[{id:'annual',name:'12 Months',months:12,amount:4788,currency:'USD',tokens:1200},{id:'quarterly',name:'3 Months',months:3,amount:2697,currency:'USD',tokens:300},{id:'monthly',name:'1 Month',months:1,amount:999,currency:'USD',tokens:100}];
const paths={home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',discover:'M3 5h18v14H3z M10 9l5 3-5 3z',shorts:'M7 2v20M17 2v20M3 6h18M3 18h18M10 9l5 3-5 3z',chat:'M21 11a9 9 0 0 1-9 9H4l-2 2V11a9 9 0 0 1 19 0Z M7 11h.01M12 11h.01M17 11h.01',collection:'M3 4h18v16H3z M3 15l5-5 4 4 3-3 6 5',create:'m4 20 13-13 3 3L7 23z M5 2v5M2 4h6M16 1v4M14 3h5',myai:'M12 21S2 15 2 8c0-5 7-6 10-1 3-5 10-4 10 1 0 7-10 13-10 13Z',premium:'m3 8 4-5h10l4 5-9 14Z M3 8h18M7 3l5 19 5-19',wallet:'M3 5h16v15H3z M14 10h8v6h-8z',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',library:'M4 3h16v18H4z M7 7h10M7 11h10M7 15h5',admin:'M12 2 3 6v6c0 6 9 10 9 10s9-4 9-10V6Z'};
function icon(n){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]||paths.home}"/></svg>`}
let featureState={betaMode:false,features:{shorts:false,collection:false,premium:true,wallet:true,createCharacter:true,voice:false,image:false}};
const featureRoutes={shorts:'shorts',library:'shorts',collection:'collection',premium:'premium',tokens:'wallet',wallet:'wallet',create:'createCharacter',voice:'voice'};
const routeEnabled=page=>!featureRoutes[page]||featureState.features[featureRoutes[page]];
let modelEnabled=false,activeChatController=null,billingMode=STATIC?'offline':'unavailable';
let me=null,csrf=null,characters=D.characters,favorites=new Set(),renderId=0,search='',category='all';
let entryReady=false;
let orientationFilter='all',visualFilter='all';
let draft={step:0,style:'Realistic',gender:'female',orientation:'unspecified',name:'',age:25,description:'',personality:'Friendly',voice:'Not connected',image:D.characters[0]?.image};
let offline={user:null,characters:[],favorites:[],conversations:[],messages:[],orders:[]};try{offline={...offline,...JSON.parse(localStorage.getItem('candy-offline-v2')||'{}')}}catch{}
function persist(){localStorage.setItem('candy-offline-v2',JSON.stringify(offline))}
function requireOffline(){if(!offline.user)throw Error('Please enter the offline demo first')}
async function localApi(url,options={}){
 const method=options.method||'GET',b=options.body||{},u=new URL(url,'http://local');
 if(u.pathname==='/api/me')return {user:offline.user,csrf:'offline',balance:0,subscription:null,modelEnabled:false};
 if(u.pathname==='/api/plans')return {plans,billingMode:'offline',recurring:false};
 if(u.pathname==='/api/characters'&&method==='GET')return {characters:[...D.characters,...offline.characters]};
 if(['/api/auth/login','/api/auth/register'].includes(u.pathname)){offline.user={id:'offline-demo',email:b.email||'demo@local.test',name:b.name||'Local demo',role:'user'};persist();return {user:offline.user,csrf:'offline'}}
 if(u.pathname==='/api/auth/logout'){offline.user=null;persist();return {ok:true}}
 if(['/api/auth/forgot','/api/auth/reset'].includes(u.pathname))throw Error('The offline demo has no stored passwords. Password recovery is available only on the MVP server with email configured.');
 requireOffline();
 if(u.pathname==='/api/me/export')return offline;
 if(u.pathname==='/api/auth/password')throw Error('Offline preview has no password authentication. Use the MVP server for account security.');
 if(u.pathname==='/api/characters'&&method==='POST'){const character={...b,id:key(),owner_id:offline.user.id,settings:{personality:b.personality,orientation:b.orientation||'unspecified'},created:new Date().toISOString()};offline.characters.push(character);persist();return {character}}
 if(u.pathname.startsWith('/api/characters/')&&method==='DELETE'){const id=u.pathname.split('/').pop();offline.characters=offline.characters.filter(c=>c.id!==id);persist();return {ok:true}}
 if(u.pathname==='/api/favorites')return {characters:[...D.characters,...offline.characters].filter(c=>offline.favorites.includes(c.id))};
 if(u.pathname.startsWith('/api/favorites/')){const id=u.pathname.split('/').pop();offline.favorites=offline.favorites.filter(x=>x!==id);if(method==='PUT')offline.favorites.push(id);persist();return {ok:true}}
 if(u.pathname==='/api/conversations'&&method==='GET')return {conversations:offline.conversations.map(c=>{const ch=characters.find(x=>x.id===c.character_id);return {...c,character_name:ch?.name,image:ch?.image}})};
 if(u.pathname==='/api/conversations'&&method==='POST'){let conversation=offline.conversations.find(c=>c.character_id===b.characterId);if(!conversation){const c=characters.find(c=>c.id===b.characterId);conversation={id:key(),user_id:offline.user.id,character_id:c.id,title:c.name,created:new Date().toISOString(),updated:new Date().toISOString()};offline.conversations.push(conversation);persist()}return {conversation}}
 if(u.pathname.startsWith('/api/conversations/')){const cid=u.pathname.split('/')[3],conversation=offline.conversations.find(c=>c.id===cid);if(!conversation)throw Error('Conversation not found');if(method==='DELETE'){offline.conversations=offline.conversations.filter(c=>c.id!==cid);offline.messages=offline.messages.filter(m=>m.conversation_id!==cid);persist();return {ok:true}}if(method==='POST'){const message={id:key(),conversation_id:cid,role:'user',content:b.content,created:new Date().toISOString()};offline.messages.push(message);persist();return {message,modelEnabled:false}}return {conversation,messages:offline.messages.filter(m=>m.conversation_id===cid),character:characters.find(c=>c.id===conversation.character_id),modelEnabled:false}}
 if(u.pathname==='/api/orders'&&method==='GET')return {orders:offline.orders};
 if(u.pathname==='/api/orders'&&method==='POST'){const p=plans.find(p=>p.id===b.plan);const order={id:key(),plan:p.id,amount:p.amount,currency:p.currency,status:'pending',created:new Date().toISOString()};offline.orders.push(order);persist();return {order,notice:'Offline demonstration order only. No payment was collected.'}}
 if(/\/api\/orders\/[^/]+\/cancel/.test(u.pathname)){offline.orders.find(o=>o.id===u.pathname.split('/')[3]).status='cancelled';persist();return {ok:true}}
 if(u.pathname==='/api/wallet')return {balance:0,ledger:[]};
 if(u.pathname==='/api/subscription/cancel')return {ok:true};
 if(u.pathname==='/api/generate')throw Error('Model API is not connected. No credits have been deducted.');
 throw Error('This action requires the MVP server.');
}
async function api(url,options={}){if(STATIC)return localApi(url,options);const headers={'Content-Type':'application/json','X-AM08-Locale':window.CandyI18n?.locale||'zh-CN',...options.headers};if(csrf)headers['X-CSRF-Token']=csrf;const response=(!options.method&&await window.firstRead?.(url))||await fetch(url,{...options,headers,credentials:'same-origin',body:options.body?JSON.stringify(options.body):undefined});if(!(response.headers.get('content-type')||'').includes('application/json'))throw Object.assign(Error(response.status===413?'录音请求超过服务限制，请缩短语音后重试':'服务暂时不可用，请稍后重试'),{status:response.status});const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error||'Request failed'),{status:response.status});if(data.csrf&&!url.startsWith('/api/guest/'))csrf=data.csrf;return data}
window.addEventListener('am08-language',async()=>{
 if(STATIC||!entryReady||window.SiteEntry?.blocked)return;
 const [page]=route();
 if(!['home','guest','chat','profile','discover','myai','generate'].includes(page))return;
 const draftInput=document.querySelector('textarea');
 const draftValue=draftInput?.value;
 const currentRoute=location.href;
 try{await refresh();if(location.href!==currentRoute)return;await render();if(draftValue&&location.href===currentRoute&&document.querySelector("textarea"))document.querySelector("textarea").value=draftValue}catch{ /* Keep the current view on network errors. */ }
});
let singleProfile=null,squareData=null,sortNames=false,squareObserver,searchTimer;
const squareRoutes=['home','explore','discover'];
const squareCategory=value=>['all','girls','anime','guys','other'].includes(value)?value:'all';
function squareKey(cat){
 return new URLSearchParams({category:cat,orientation:orientationFilter,style:visualFilter,q:search,sort:sortNames?'name':'rank',limit:18}).toString()
}
async function fetchSquare(key,page=1){
 const result=await api('/api/square?'+key+'&page='+page);
 return {...result,key}
}
function initialSquare(key){
 const template=$('#guest-square');
 template?.remove();
 const defaults=new URLSearchParams(key);
 if(!template||template.dataset.language!==window.CandyI18n.locale||
   ['category','orientation','style'].some(k=>defaults.get(k)!=='all')||defaults.get('q')||defaults.get('sort')!=='rank')return fetchSquare(key);
 const data=JSON.parse(template.content.textContent);
 // Let visible portraits download alongside account and plan requests.
 if(!template.dataset.started)for(const card of data.characters.slice(0,4)){
  if(!card.thumb)continue;
  const link=document.createElement('link');
  link.rel='preload';link.as='image';link.href=card.small&&matchMedia("(max-width: 700px)").matches?card.small:card.thumb;link.fetchPriority='high';
  document.head.append(link)
 }
 return {...data,key}
}
async function refresh(){
 const [page,id]=route();
 const profileId=!STATIC&&page==='profile'&&id?id:null;
 const squareRequest=!STATIC&&squareRoutes.includes(page)?squareKey(squareCategory(id)):null;
 const conversation=!STATIC&&['guest','chat'].includes(page);
 const catalog=conversation?[]:squareRequest?initialSquare(squareRequest):profileId?api('/api/characters/'+encodeURIComponent(profileId)).then(
  ({character})=>[character],err=>{if(err.status===404)return [];throw err}
 ):api('/api/characters').then(r=>r.characters);
 const [features,result,productData,list]=await Promise.all([
  STATIC?featureState:api('/api/features'),api('/api/me'),api('/api/plans'),catalog
 ]);
 featureState=features;me=result.user;csrf=result.csrf;modelEnabled=!!result.modelEnabled;
 billingMode=productData.billingMode;plans=productData.plans;
 squareData=squareRequest?list:null;
 characters=squareRequest?[]:list;singleProfile=squareRequest||conversation?'*':profileId;
 favorites=new Set(me?(await api('/api/favorites')).characters.map(c=>c.id):[]);
 return result
}
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>el.classList.remove('show'),4000)}
function modal(title,content){const dialog=$('#modal');dialog.innerHTML=`<button class="close" data-action="close-modal" aria-label="Close">×</button><h2>${esc(title)}</h2>${content}`;dialog.showModal();wireMemory()}
async function feedbackPage(page=1,messageId=''){page=Math.max(1,Number(page)||1);const d=await api('/api/feedback?page='+page);return `<h1>意见反馈与客服 / Feedback & support</h1><form id="feedback-form" class="panel stack"><label>分类 / Category<select name="category">${[['general','一般反馈'],['repetition','回复重复'],['memory','记忆错误'],['persona','人设不符'],['irrelevant','答非所问'],['account','账号问题'],['bug','功能故障']].map(([k,l])=>`<option value="${k}">${l} / ${k}</option>`).join('')}</select></label><label>消息编号（可选） / Message ID<input name="messageId" maxlength="64" value="${esc(messageId)}"></label><label>问题描述 / Description<textarea name="content" maxlength="2000" required></textarea></label><p>请勿填写密码、验证码或支付信息。/ Do not include secrets.</p><p class="form-error" role="alert"></p><button class="btn">提交 / Submit</button></form><h2>我的反馈 / My feedback</h2>${d.items.map(x=>`<article class="panel section"><small>${esc(x.category)} · ${esc(x.status)}</small><p>${esc(x.content)}</p><p>${esc(x.reply||'等待处理 / Awaiting review')}</p></article>`).join('')||'<p>暂无反馈 / No feedback yet</p>'}<nav>${page>1?`<a class="btn" href="#feedback/${page-1}">上一页 / Previous</a>`:''}${page*50<d.total?`<a class="btn" href="#feedback/${page+1}">下一页 / Next</a>`:''}</nav>`}
function route(){const aliases={'/ai-anime':'explore/anime','/ai-boyfriend':'explore/guys','/ai-girlfriend':'explore/girls','/home/discover':'discover','/candy-shorts':'shorts','/characters/new2':'create','/characters/new4':'create','/characters/new':'create','/characters':'my-ai','/collection':'collection','/conversations/none':'chat','/generate-image':'generate','/subscriptions':'premium','/users/sign_in':'login','/users/sign_up':'register','/legal-information':'legal','/affiliate-program':'affiliate'};const c=characters.find(c=>c.route===location.pathname);const raw=location.hash.slice(1)||aliases[location.pathname]||(c?'profile/'+c.id:'home');return raw.split('/').map(decodeURIComponent)}
function go(s){if(location.hash==='#'+s)render();else location.hash=s}
function needUser(){if(me)return true;go('login');return false}
function shell(page,content){const nav=[['home','角色广场','home'],['chat','我的对话','chat'],['collection','Collection','collection'],['samples','片段广场','chat'],['snippets','我的私密片段','collection'],['generate','生图工作台','create'],['create','Create Character','create'],['my-ai','My AI','myai']];$('#app').innerHTML=`<header class="header"><button class="menu-button" data-action="menu" aria-label="Toggle navigation">☰</button><a class="brand" href="#home">AM08<span> Companion</span></a><nav class="header-tabs" aria-label="Categories">${[['all','All'],['girls','♀ Girls'],['anime','◎ Anime'],['guys','♂ Guys'],['other','Other']].map(([c,t])=>`<a href="#home/${c}" class="${category===c&&['home','discover','explore'].includes(page)?'active':''}">${t}</a>`).join('')}</nav><form class="header-search" id="header-search"><span>⌕</span><input aria-label="Search characters" placeholder="Search characters and tags…" name="query"></form><div class="header-right"><select id="language-select" class="language-select" aria-label="Language / 语言" translate="no"><option value="zh-CN">简体中文</option><option value="en">English</option><option value="vi">Tiếng Việt</option><option value="ja">日本語</option><option value="ko">한국어</option></select><a href="#${me?'settings':'login'}" class="avatar" aria-label="${me?'Account settings':'Sign in'}">${me?esc(me.name.slice(0,1).toUpperCase()):'♙'}</a></div></header><button class="h5-menu-backdrop" data-action="menu" aria-label="Close navigation"></button><aside class="sidebar">${nav.map(([r,t,i])=>`<a class="navlink ${(page===r||r==='home'&&['discover','explore'].includes(page))?'active':''} ${r==='premium'?'premium':''}" href="#${r}">${icon(i)}<span class="navlabel">${t}</span></a>`).join('')}<div class="sidebar-bottom">${me&&!STATIC?`<a href="#moderation" class="navlink">${icon('settings')}<span class="navlabel">Reports and appeals</span></a>`:''}<a href="#wallet" class="navlink">${icon('wallet')}<span class="navlabel">Tokens & orders</span></a><a href="#settings" class="navlink">${icon('settings')}<span class="navlabel">${me?'Settings':'Sign in'}</span></a>${me?.role==='admin'?`<a href="/admin/" class="navlink">${icon('admin')}<span class="navlabel">Administration</span></a>`:''}<div class="sidebar-note"><a href="#legal">Legal Terms</a> · <a href="#help">Help Center</a><br>${modelEnabled?'AM08 companion · AI chat enabled':'AM08 companion · AI not connected'}</div></div></aside><main class="main">${STATIC?'<div class="offline-ribbon">Offline static preview · data stays in this browser · no real account or payment</div>':''}<div class="content">${content}${!['chat','login','register','create'].includes(page)?footer():''}</div></main><nav class="mobile-nav" aria-label="Mobile navigation">${[['home','角色广场','home'],['samples','片段广场','collection'],['chat','我的对话','chat'],['create','Create','create'],['settings','Settings','settings']].map(([r,t,i])=>`<a href="#${r}" class="${(page===r.split('/')[0]||r==='home'&&['discover','explore'].includes(page))?'active':''}" ${(page===r.split('/')[0]||r==='home'&&['discover','explore'].includes(page))?'aria-current="page"':''}>${icon(i)}<span>${t}</span></a>`).join('')}</nav>`;for(const a of $$('#app a[href^="#"]'))if(!routeEnabled(a.hash.slice(1).split('/')[0]))a.remove();if(featureState.betaMode){$('.sidebar-bottom').insertAdjacentHTML('afterbegin','<a class="navlink" href="#beta">Redeem invitation</a>')}document.body.classList.remove('mobile-menu');wire();window.CandyI18n.apply();}
function footer(){return `<footer class="footer"><div><a class="brand" href="#home">AM08<span> Companion</span></a><span class="brand-note">${modelEnabled?'Independent companion platform · AI chat enabled':'Independent companion platform · model API disabled'}</span></div><div><a href="#legal">Terms & privacy</a><a href="#help">Help center</a></div></footer>`}
function card(c,index,defer=false){return `<a href="#profile/${encodeURIComponent(c.id)}" class="card" data-character="${esc(c.id)}"><img ${defer===true&&index>=4&&window.IntersectionObserver?'data-portrait':'src'}="${image(c.small&&matchMedia('(max-width: 700px)').matches?c.small:c.thumb||c.image)}" alt="${esc(c.name)}" loading="${index<4?'eager':'lazy'}" fetchpriority="${index<2?'high':'auto'}" decoding="async">${c.video?`<video src="${image(c.video)}" poster="${image(c.image)}" muted loop playsinline preload="none"></video>`:''}<span class="card-badge">${c.owner_id?'MY AI':c.style==='Anime'?'ANIME':'FEATURED'}</span><button class="card-save" data-action="favorite" data-id="${esc(c.id)}" aria-label="${favorites.has(c.id)?'Remove from':'Add to'} collection">${favorites.has(c.id)?'♥':'♡'}</button><div class="card-info"><h3><span translate="no">${esc(c.name)}</span> <small>${esc(c.age)}</small></h3><small>${esc(c.style)}</small></div></a>`}
function grid(list,defer=false){return list.length?`<div class="cards" id="character-grid">${list.map((c,i)=>card(c,i,defer)).join('')}</div>`:empty('No characters yet','Create a character or browse the collection.','create','Create Character')}
function empty(title,body,target='',label=''){return `<div class="empty">${icon('myai')}<h2>${esc(title)}</h2><p>${esc(body)}</p>${target?`<a href="#${target}" class="btn">${esc(label)}</a>`:''}</div>`}
function filtered(){return characters.filter(c=>!c.owner_id&&(category==='all'?true:category==='anime'?c.style==='Anime':category==='guys'?c.gender==='male':category==='other'?!['male','female'].includes(c.gender):c.gender==='female')).filter(c=>orientationFilter==='all'||(c.settings?.orientation||'unspecified')===orientationFilter).filter(c=>visualFilter==='all'||c.style===visualFilter).filter(c=>(c.name+' '+(c.originalName||'')+' '+(c.tags||'')).toLowerCase().includes(search.toLowerCase()))}
 const orientationLabels=window.orientationLabels={unspecified:'未说明',heterosexual:'异性恋',gay:'男同性恋',lesbian:'女同性恋',bisexual:'双性恋',pansexual:'泛性恋',asexual:'无性恋',other:'其他'};
 const orientationOptions=(value='unspecified')=>Object.entries(orientationLabels).map(([k,v])=>`<option value="${k}" ${value===k?'selected':''}>${v}</option>`).join('');
function toolbar(base='explore'){return `<section class="character-filters" aria-label="角色筛选"><div class="filter-search"><input type="search" id="character-search" aria-label="Search characters" placeholder="搜索角色与标签" value="${esc(search)}"><button class="chip" data-action="sort">Sort by name</button><button class="chip filters-toggle" type="button" aria-expanded="false" aria-controls="extra-filters">角色筛选</button></div><div id="extra-filters"><div class="filter-line"><strong>性别</strong>${[['all','全部'],['girls','女角色'],['guys','男角色'],['other','其他 / 未说明']].map(([c,t])=>`<a class="chip ${category===c?'active':''}" href="#${base}/${c}">${t}</a>`).join('')}</div><div class="filter-line"><strong>性取向</strong><select id="orientation-filter" aria-label="性取向"><option value="all">全部性取向</option>${orientationOptions(orientationFilter)}</select><span class="muted tiny">仅展示明确填写的信息</span></div><div class="filter-line"><strong>画风</strong><select id="visual-filter" aria-label="画风"><option value="all">全部画风</option>${['Anime','Realistic','Illustration','Other'].map(v=>`<option value="${v}" ${v===visualFilter?'selected':''}>${v}</option>`).join('')}</select></div></div></section>`}
function results(){
 if(STATIC)return grid(filtered());
 const {characters:items,page,pages,total}=squareData;
 const next=({'zh-CN':'下一页',en:'Next',vi:'Trang sau',ja:'次へ',ko:'다음 페이지'})[window.CandyI18n.locale];
 const controls='<div class="square-pagination"><button type="button" class="chip" data-step="-1" '+(page<=1?'disabled':'')+'>Previous</button><span aria-live="polite">'+page+' / '+pages+' · '+total+'</span><button type="button" class="chip" data-step="1" '+(page>=pages?'disabled':'')+'><span translate="no">'+next+'</span></button></div>';
 return items.length?grid(items,true)+controls:'<p class="muted">No matching characters.</p>'
}
let portraits;
function watchSquare(){
 portraits?.disconnect();

 squareObserver?.disconnect();
 const root=$('#square-results'),ctrl=$('.square-pagination');
 if(!root||STATIC||!ctrl)return;
 if(window.IntersectionObserver){
  portraits=new IntersectionObserver((entries,observer)=>{
   for(const {target,isIntersecting} of entries){
    if(!isIntersecting)continue;
    observer.unobserve(target);
    target.src=target.dataset.portrait;
    delete target.dataset.portrait;
   }
  },{rootMargin:'150px'});
  for(const img of $$('img[data-portrait]',root))portraits.observe(img);
 }
 const state=squareData;
 let busy=false;
 async function move(step,append=false){
  const next=state.page+step;
  if(busy||next<1||next>state.pages)return;
  busy=true;squareObserver?.disconnect();ctrl.setAttribute('aria-busy','true');
  try{
   const data=await fetchSquare(state.key,next);
   if(!root.isConnected||state!==squareData||state.key!==squareKey(category))return;
   squareData=data;
   if(append){
    const ids=new Set($$('.card',root).map(el=>el.dataset.character));
    $('#character-grid',root).insertAdjacentHTML('beforeend',data.characters.filter(c=>!ids.has(c.id)).map((c,i)=>card(c,i,true)).join(''));
    ctrl.querySelector('span').textContent=data.page+' / '+data.pages+' · '+data.total;
    ctrl.querySelector('[data-step="-1"]').disabled=false;
    ctrl.querySelector('[data-step="1"]').disabled=data.page>=data.pages;
   }else{
    root.innerHTML=results();root.scrollIntoView({block:'start'});
   }
   watchSquare()
  }catch(e){toast(e.message)}finally{busy=false;ctrl.removeAttribute('aria-busy')}
 }
 ctrl.onclick=e=>{const button=e.target.closest('[data-step]');if(button)move(Number(button.dataset.step))};
 if(state.page<state.pages&&window.IntersectionObserver){
  squareObserver=new IntersectionObserver(entries=>{
   if(entries.some(e=>e.isIntersecting)&&ctrl.isConnected&&state===squareData)move(1,true)
  },{rootMargin:'320px 0px'});
  squareObserver.observe(ctrl)
 }
}
function square(base='home'){return `<section class="square-heading"><div><p class="square-eyebrow">AM08 · Character Square</p><h1>角色广场</h1><p class="subtitle">寻找合拍的角色，先读聊天片段，再开始你的故事。</p></div><a class="btn secondary" href="#create">Create Character</a></section><nav class="studio-tabs square-tabs" aria-label="广场导航"><a class="chip active" href="#home">角色</a><a class="chip" href="#samples">片段广场</a><a class="chip" href="#generate">生图工作台</a><a class="chip" href="#chat">我的对话</a></nav>${!me?'<p class="notice">无需登录即可试聊，免费体验 5 次回复。</p>':''}${toolbar(base)}<div id="square-results">${results()}</div>`}
function faq(){return [['What is included in this version?','You can browse local characters and previews, create a profile, save favorites, and store conversations.'],['Are AI replies connected?',modelEnabled?'AI text replies are enabled. Image, voice and video generation are not connected.':'Not yet. Your messages are saved, but this version does not generate replies, images, voice, or video.'],['Are the videos stored locally?','Yes. The included public preview videos, images, icons and fonts are served from the local asset directory.'],['Will selecting a plan charge me?','No payment is collected by this MVP itself. An order remains pending until an operator confirms settlement or a configured billing adapter sends a verified event.'],['Who operates this platform?','AM08 is operated independently. Authorized character sources are identified on character profiles.']].map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
function videoGrid(videos){if(!videos.length)return '<p class="muted">No reviewed video previews are available.</p>';return `<div class="video-grid">${videos.map(v=>`<article class="video-tile"><video controls playsinline preload="none" poster="${image(v.poster)}" src="${image(v.src)}" aria-label="${esc(v.title)}"></video><div class="video-caption"><h3>${esc(v.title)}</h3><a href="${image(v.src)}" download>Save MP4</a></div></article>`).join('')}</div>`}
async function profile(c,preview){return RoleDetailUI.page(c,{api,previewData:preview,user:me,tab:route()[2]||'about',commentPage:Number(route()[3]||1),favorite:favorites.has(c.id),staticMode:STATIC})}

function auth(register){return `<div class="auth panel"><a class="brand" href="#home">AM08<span> Companion</span></a><h1>${register?'Create your account':'Welcome back'}</h1><div class="tabs"><a href="#login" class="${!register?'active':''}">Log in</a><a href="#register" class="${register?'active':''}">Sign up</a></div>${STATIC?'<div class="notice">This is an offline demo. No real account is created and no password is stored.</div>':''}<form id="auth-form" class="stack" data-register="${register}">${register?'<label class="form-field">Name<input name="name" autocomplete="nickname" required maxlength="60"></label>':''}<label class="form-field">Email<input type="email" name="email" autocomplete="email" required></label><label class="form-field">Password<input name="password" type="password" autocomplete="${register?'new-password':'current-password'}" minlength="${STATIC?'1':'12'}" maxlength="128" required><small>${STATIC?'Use any demo value; it will not be saved.':'At least 12 characters.'}</small></label>${register?'<label class="checkline"><input type="checkbox" name="adult" required><span>I am at least 18 and agree to the <a class="pink" href="#legal">terms and privacy notice</a>.</span></label>':''}<p class="form-error" role="alert"></p><button class="btn wide" type="submit">${STATIC?'Enter offline demo':register?'Create account':'Log in'}</button></form><p class="muted tiny" style="margin-top:20px">${STATIC?'Browser-local demo data is separate from MVP accounts.':'Need account recovery? Contact the deployment operator. Email recovery is not configured in this build.'}</p></div>`}
function create(){const styleCharacters=characters.filter(c=>!c.owner_id&&c.style===draft.style&&c.gender===draft.gender);return `<div class="wizard"><h1>Create my AI Character</h1><p class="subtitle">Make a character that is uniquely yours</p><div class="stepper">${[0,1,2,3].map(i=>`<span class="${i<=draft.step?'active':''}"></span>`).join('')}</div>${draft.step===0?`<div class="row" style="justify-content:center"><button class="chip ${draft.gender==='female'?'active':''}" data-action="choose-gender" data-value="female">♀ Girls</button><button class="chip ${draft.gender==='male'?'active':''}" data-action="choose-gender" data-value="male">♂ Guys</button><button class="chip ${draft.gender==='other'?'active':''}" data-action="choose-gender" data-value="other">其他</button><button class="chip ${draft.gender==='unspecified'?'active':''}" data-action="choose-gender" data-value="unspecified">未说明</button></div><div class="identity-fields"><label class="form-field">性取向<select id="draft-orientation">${orientationOptions(draft.orientation)}</select></label><small class="muted">可选择未说明，不根据性别或外貌推断。</small></div><div class="style-options">${['Realistic','Anime','Illustration','Other'].map(style=>{const c=characters.find(c=>c.style===style&&c.gender===draft.gender)||characters.find(c=>c.style===style);return `<button class="style-choice ${draft.style===style?'selected':''}" data-action="choose-style" data-value="${style}"><img src="${image(c?.image)}" alt="${style} character style"><span>${style}</span></button>`}).join('')}</div>`:draft.step===1?`<div class="panel stack"><h2>Appearance</h2><p class="muted">Choose a portrait from the local library. Image generation will be connected later.</p><div class="portrait-options">${(styleCharacters.length?styleCharacters:characters.filter(c=>!c.owner_id)).slice(0,24).map(c=>`<button class="${draft.image===c.image?'selected':''}" data-action="choose-image" data-value="${image(c.image)}" aria-label="Choose ${esc(c.name)} portrait"><img src="${image(c.image)}" alt="${esc(c.name)}"></button>`).join('')}</div><label class="form-field">Age<input type="number" id="draft-age" min="18" max="100" value="${draft.age}"></label></div>`:draft.step===2?`<form id="character-details" class="panel stack"><h2>Personality</h2><label class="form-field">Name<input id="draft-name" name="name" maxlength="60" required placeholder="Give your character a name" value="${esc(draft.name)}"></label><label class="form-field">Personality<select id="draft-personality">${['Friendly','Creative','Thoughtful','Adventurous','Playful','Calm'].map(p=>`<option value="${p}" ${draft.personality===p?'selected':''}>${p}</option>`).join('')}</select></label><label class="form-field">About your character<textarea id="draft-description" maxlength="1000" placeholder="Interests, background and conversation style">${esc(draft.description)}</textarea></label><div class="notice">Voice generation is not connected in this version.</div></form>`:`<div class="profile-layout"><img class="profile-photo" src="${image(draft.image)}" alt="Character preview"><div class="profile-details"><h2><span translate="no">${esc(draft.name)}</span></h2><div class="tags"><span class="tag">${draft.style}</span><span class="tag">${draft.age} years</span><span class="tag">性取向：${esc(orientationLabels[draft.orientation]||'未说明')}</span><span class="tag">${esc(draft.personality)}</span></div><p class="muted">${esc(draft.description||'Your new companion.')}</p><div class="notice">Your character will be private to your account. The selected portrait comes from the existing local library.</div></div></div>`}<div class="wizard-actions">${draft.step>0?'<button class="btn secondary" data-action="wizard-back">Back</button>':''}<button class="btn" data-action="${draft.step===3?'save-character':'wizard-next'}">${draft.step===3?'Create Character':'Next'}</button></div></div>`}
async function tokenStore(){const data=STATIC?{rules:[]}:await api('/api/pricing/actions');return `<h1>Token store</h1>${premium(true)}${plans.some(p=>p.kind==='tokens')?'':'<p class="notice">No token packs are currently on sale.</p>'}<section class="panel section"><h2>Token consumption rules</h2><p>Image generation is not connected. Digital-human calls are charged per connected second; confirm the price and maximum reservation in the call dialog.</p><div class="toolbar">${data.rules.map(r=>`<button class="btn secondary" disabled><span>${({image:'Image generation',voice_msg:'Voice message',avatar:'Avatar generation',call_second:'Digital human / second'})[r.action]}</span> · ${r.cost} <span>Tokens</span></button>`).join('')}</div></section>`}
function premium(tokenOnly=false){return `${billingMode==='unavailable'?'<div class="notice">Payments are not configured. Free chat is available; paid subscriptions are not yet on sale.</div>':''}<h1>Plans and pricing</h1><p class="subtitle">Choose membership or additional tokens. Prices apply to this purchase only.</p><div class="plans">${plans.filter(p=>!tokenOnly||p.kind==='tokens').map(p=>`<article class="plan ${p.recommended?'featured':''}"><div class="deal">${p.kind==='tokens'?'Token pack':'Subscription'}${p.recommended?' · Recommended':''}</div><h2 translate="no">${esc(p.name)}</h2><div class="price">${money(p.amount,p.currency)}</div><p>${p.kind==='tokens'?'Token pack':`${p.cycleCount||p.months} ${p.cycleUnit||'month'}`} · ${p.tokens} tokens</p><p translate="no">${esc(p.benefits||'')}</p><button class="btn wide" data-action="checkout" data-plan="${p.id}" ${billingMode==='unavailable'?'disabled':''}>${billingMode==='unavailable'?'Payment unavailable':'Get Started'}</button></article>`).join('')}</div><p class="notice">No recurring payment is automatically collected. Token packs do not include membership.</p>`}

function orderTable(orders,admin=false){return orders.length?`<div class="table-wrap"><table><thead><tr><th>Order</th>${admin?'<th>Customer</th>':''}<th>Plan</th><th>Total</th><th>Status</th><th>Action</th></tr></thead><tbody>${orders.map(o=>`<tr><td>${esc(o.id.slice(0,10))}<br><span class="muted">${date(o.created)}</span></td>${admin?`<td><span translate="no">${esc(o.email)}</span></td>`:''}<td>${esc(o.plan)}</td><td>${money(o.amount,o.currency)}</td><td><span class="status ${esc(o.status)}">${esc(o.status)}</span></td><td>${o.status==='pending'?`<button class="btn secondary small" data-action="${admin?'settle-order':'cancel-order'}" data-id="${esc(o.id)}">${admin?'Confirm settlement':'Cancel'}</button>`:'—'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No orders yet.</p>'}
async function wallet(){const [wallet,orders,account]=await Promise.all([api('/api/wallet'),api('/api/orders'),api('/api/me')]);return `<h1>Tokens & orders</h1><div class="grid-two"><div class="panel"><span class="muted">Available tokens</span><div class="price">${wallet.available??wallet.balance}</div><p><span>Reserved tokens</span>: ${wallet.held||0}</p><p class="muted">Text chat uses your free trial or membership, not your token balance.</p><a href="#tokens" class="btn">Token store</a></div><div class="panel"><h2>Membership</h2><p>${account.subscription?`${esc(account.subscription.plan)} · ${esc(account.subscription.status)}<br>Access until ${date(account.subscription.expires)}`:'No active membership'}</p>${account.subscription?'<button class="btn secondary" data-action="cancel-subscription">Disable renewal</button>':'<p class="muted">Pending orders do not activate membership.</p>'}</div></div><section class="section panel"><h2>Orders</h2>${orderTable(orders.orders)}</section><section class="section panel"><h2>Token history</h2>${wallet.ledger.length?`<div class="table-wrap"><table><thead><tr><th>Date</th><th>Change</th><th>Reason</th></tr></thead><tbody>${wallet.ledger.map(l=>`<tr><td>${date(l.created)}</td><td>${l.delta>0?'+':''}${l.delta}</td><td>${l.reason==='Subscription allocation'?'Subscription allocation':`<span translate="no">${esc(l.reason)}</span>`}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No token transactions.</p>'}</section>`}
async function chat(cid){const [callCapabilities,{conversations:list},data]=await Promise.all([STATIC?{available:false}:api('/api/calls/capabilities'),api('/api/conversations'),cid?api('/api/conversations/'+encodeURIComponent(cid)):null]);return `<div class="chat-layout ${data?'has-conversation':''}"><aside class="chat-list"><div class="section-heading"><h2>Chats</h2><a href="#explore/girls">New chat</a></div>${list.length?list.map(c=>`<a class="chat-person ${c.id===cid?'active':''}" href="#chat/${c.id}"><img src="${image(c.image)}" alt=""><div><strong><span translate="no">${esc(c.character_name)}</span></strong><small>Saved conversation</small></div></a>`).join(''):'<p class="muted">Your conversations will appear here.</p><a class="btn small" href="#explore/girls">Explore characters</a>'}</aside><section class="chat-window">${data?`<header class="chat-header"><a href="#chat" class="pink" aria-label="Back to chats">‹</a><img src="${image(data.character.image)}" alt=""><div><strong><span translate="no">${esc(data.character.name)}</span></strong><small>Conversation saved locally on the server</small></div><a class="btn secondary small" href="#snippets/${esc(cid)}">收藏片段</a><button class="btn secondary small" data-action="delete-chat" data-id="${cid}">Delete</button></header>${ChatMediaUI.panel({...data.character,image:image(data.character.image)},{conversationId:cid,capabilities:callCapabilities})}<details class="chat-context"><summary>Relationship &amp; memory</summary><div class="notice">${data.modelEnabled?'AI replies use OpenAI. Recent messages, character details and enabled memory are sent to OpenAI. Successful free replies count toward your trial; members are subject to daily fair-use and service capacity limits.':'Model API is not connected. Messages are saved; no AI reply or credit charge is generated.'}</div>${STATIC?'':`<div id="chat-access" class="notice">${accessText(data.access)}</div>`}${!STATIC&&data.relationshipMemory?`<div id="character-memory" data-character="${esc(data.character.id)}" data-name="${esc(data.character.name)}">${characterMemoryCard(data.relationshipMemory,data.character.name)}</div>`:''}${!STATIC&&data.relationship?`<div id="relationship-card" data-character="${esc(data.character.id)}">${relationshipCard(data.relationship)}</div>`:''}</details><div class="messages" id="messages">${data.messages.length?data.messages.map(m=>message(m)+failureNotice(data.failures?.find(f=>f.message_id===m.id))).join(''):'<p class="chat-empty">Start your conversation.<br>Your messages will stay here.</p>'}</div><form id="message-form" class="composer" data-id="${cid}"><textarea name="content" placeholder="Write a message…" aria-label="Message" maxlength="4000" required></textarea><button class="btn" type="submit">Send</button></form>`:'<div class="chat-empty"><h2>Your conversations</h2><p>Select a character to get started.</p><a class="btn" href="#explore/girls">Explore characters</a></div>'}</section>${data?ChatMediaUI.info({...data.character,image:image(data.character.image)}):''}</div>`}
function failureNotice(f){return f?`<div class="notice" role="alert"><p>${esc(f.error)}</p><button class="btn secondary small" data-action="retry-reply" data-message-id="${esc(f.message_id)}" data-content="${esc(f.content)}">Retry reply</button></div>`:''}
function message(m){return `<div data-message-id="${esc(m.id)}" class="bubble ${m.role==='assistant'?'assistant':'user'}"><span translate="no">${esc(m.content)}</span><small><span translate="no" data-locale-date="${esc(m.created)}" data-date-kind="time">${new Date(m.created).toLocaleTimeString(window.CandyI18n.locale,{hour:'2-digit',minute:'2-digit'})}</span>${!STATIC&&m.role==='assistant'?`<button class="btn secondary small" data-action="report-message" data-id="${esc(m.id)}">Report content</button><button class="btn secondary small" data-action="reply-feedback" data-id="${esc(m.id)}">反馈 / Feedback</button>`:''}</small></div>`}
function recovery(token){return `<div class="auth panel"><h1>${token?'Set a new password':'Reset your password'}</h1><p class="muted">${token?'Reset links expire after 15 minutes and can only be used once.':'Enter your account email to request a reset link.'}</p><form id="recovery-form" class="stack" data-token="${esc(token||'')}">${token?'<label class="form-field">New password<input type="password" name="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>':'<label class="form-field">Email<input type="email" name="email" autocomplete="email" required></label>'}<p class="form-error" role="alert"></p><button class="btn">${token?'Reset password':'Send reset link'}</button></form><p style="margin-top:20px"><a class="pink" href="#login">Back to login</a></p></div>`}
async function moderationPage(){const d=await api('/api/me/moderation');return `<h1>Reports and appeals</h1><p>Latest 100 reports and content decisions affecting your account. One appeal per person per report.</p>${d.reports.length?d.reports.map(r=>`<section class="panel section"><p>${esc(r.target_type)} · <span translate="no">${esc(r.target_id.slice(0,12))}</span> · ${date(r.created)} · <span>${r.status==='open'?'Awaiting review':esc(r.status)}</span></p>${r.reason?`<p translate="no">${esc(r.reason)}</p>`:''}<p translate="no">${esc(r.resolution||'')}</p>${r.action&&r.action!=='none'?`<p>Content action: <span>${esc(r.action)}</span> · <span>${r.active?'active':'Withdrawn'}</span></p>`:''}${r.appeal?`<h3>Your appeal</h3><p translate="no">${esc(r.appeal.reason)}</p><p>${r.appeal.status==='pending'?'Awaiting appeal review':esc(r.appeal.status)}</p><p translate="no">${esc(r.appeal.resolution)}</p>`:r.status!=='open'?`<button class="btn secondary" data-action="appeal-report" data-id="${esc(r.id)}">Submit appeal</button>`:'<p>Waiting for review</p>'}</section>`).join(''):'<p>No records found</p>'}`}
let ageUI;
async function settings(){ageUI ||= window.createAgeAccessUI({api,esc,refresh:async()=>{await refresh();await render()},toast});const agePanel=STATIC?'':await ageUI.member();const spending=STATIC?null:await api('/api/me/settings');const memoryData=STATIC?null:await api('/api/me/memory');return `<h1>Account settings</h1>${agePanel}<p><a class="btn secondary" href="#moderation">Reports and appeals</a></p>${spending?spendingPanel(spending):''}${memoryData?memoryPanel(memoryData):''}<div class="grid-two"><form id="profile-form" class="panel stack"><h2>Profile</h2><label class="form-field">Name<input name="name" maxlength="60" value="${esc(me.name)}" required></label><label class="form-field">Email<input value="${esc(me.email)}" disabled></label><p class="form-error" role="alert"></p><button class="btn">Save changes</button></form><form id="password-form" class="panel stack"><h2>Security</h2><label class="form-field">Current password<input name="currentPassword" type="password" autocomplete="current-password" required></label><label class="form-field">New password<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><p class="form-error" role="alert"></p><button class="btn secondary">Change password</button></form></div><section class="section panel"><h2>Your data</h2><p class="muted">Export your profile, characters, conversations, messages and billing records.</p><div class="row"><button class="btn secondary" data-action="export">Export my data</button><button class="btn danger" data-action="logout">Log out</button>${STATIC?'':'<button class="btn danger" data-action="delete-account">Delete account</button>'}</div></section>`}
let callUI,voiceUI;
async function prepareCalls(){
 await window.routeAssets?.ensure('calls',window.CandyI18n.locale);
callUI??=window.createDigitalHumanUI?.({api,esc,onError:toast,onTranscript:async content=>{const f=$('#message-form');if(!f||$('button',f).disabled)return null;f.elements.content.value=content;return await sendChat({preventDefault(){},currentTarget:f})}});
voiceUI??=window.createVoiceCallUI?.({api,esc,onError:toast,onTranscript:async content=>{const f=$('#message-form');if(!f||$('button',f).disabled)return null;f.elements.content.value=content;return await sendChat({preventDefault(){},currentTarget:f})}});
}

function accessText(a){if(!a)return '';if(!a.chatEnabled)return 'Companion chat is currently unavailable.';if(a.unlimited)return 'Unlimited text chat';return `${a.remaining} / ${a.limit} free replies remaining`}
function betaForm(){return `<form id="beta-redeem" class="stack"><p>Enter an invitation code to receive membership and tokens.</p><label class="form-field">Invitation code<input name="code" required maxlength="80" autocomplete="off"></label><p class="form-error" role="alert"></p><button class="btn" type="submit">Redeem invitation</button></form>`}
document.addEventListener('submit',async e=>{if(e.target.id!=='beta-redeem')return;e.preventDefault();if(!needUser())return;const f=e.target,b=f.querySelector('button');b.disabled=true;try{await api('/api/beta/redeem',{method:'POST',body:{code:f.elements.code.value}});if($('#modal').open)$('#modal').close();await refresh();await render();toast('Invitation redeemed')}catch(err){$('.form-error',f).textContent=err.message}finally{b.disabled=false}});
function showPaywall(){if(featureState.betaMode){modal('Beta access',betaForm());return}if(!routeEnabled('premium')){modal('Free trial completed','<p>Please contact the operator for access.</p>');return}modal('Free trial completed','<p>You have used your free replies. Subscribe for unlimited text chat. Unpaid orders do not unlock access.</p><a class="btn" href="#premium" data-action="close-modal">View subscription plans</a>');const link=$('#modal a');link.addEventListener('click',()=>{go('premium')})}
async function sendChat(e){
 e.preventDefault();const form=e.currentTarget,input=$('textarea',form),button=$('button',form),content=input.value.trim();if(!content||button.disabled)return;
 if(form.dataset.requestContent!==content){delete form.dataset.requestKey;delete form.dataset.retryMessageId}form.dataset.requestContent=content;
 const box=$('#messages'),requestKey=form.dataset.requestKey||key(),retryMessageId=form.dataset.retryMessageId;
 form.dataset.requestKey=requestKey;button.disabled=true;button.textContent=modelEnabled?'Generating reply…':'Saving…';
 const firstText=window.AM08Timing?.startReply();
 let bubble=null,saved=false,finished=false,lastSaved=null,lastAssistant=null;
 const setAccess=a=>{const el=$('#chat-access');if(el)el.textContent=accessText(a)};
 const savedMessage=m=>{if(!m)return;lastSaved=m;if(!saved){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))}saved=true;delete form.dataset.requestKey;delete form.dataset.retryMessageId;$('.chat-empty',box)?.remove();if(!box.querySelector(`[data-message-id="${m.id}"]`)){box.insertAdjacentHTML('beforeend',message(m));box.lastElementChild.dataset.messageId=m.id}};
 const failReply=(error,m)=>{bubble?.remove();bubble=null;const el=document.createElement('div');el.className='notice';el.setAttribute('role','alert');const label=document.createElement('p');label.textContent=error;el.append(label);if(m){const retry=document.createElement('button');retry.className='btn secondary small';retry.dataset.action='retry-reply';retry.dataset.messageId=m.id;retry.dataset.content=m.content;retry.textContent='Retry reply';el.append(retry)}box.append(el)};
 const handle=(type,data)=>{
  if(data.relationship)updateRelationshipCard(data.relationship);
  if(type==='message'){savedMessage(data.message);setAccess(data.access)}
  if(type==='reply_replaced'){if(!bubble){bubble=document.createElement('div');bubble.className='bubble assistant';bubble.setAttribute('translate','no');box.append(bubble)}bubble.textContent=data.content}
  if(type==='delta'){if(!bubble){bubble=document.createElement('div');bubble.className='bubble assistant';bubble.setAttribute('translate','no');box.append(bubble)}bubble.textContent+=data.delta;firstText?.(data.delta)}
  if(type==='reply'){lastAssistant=data.assistantMessage||null;$$('[data-action=retry-reply]',box).forEach(b=>{if(b.dataset.messageId===lastSaved?.id)b.parentElement.remove()});bubble?.remove();bubble=null;if(data.assistantMessage){box.insertAdjacentHTML('beforeend',message(data.assistantMessage));box.lastElementChild.dataset.messageId=data.assistantMessage.id;firstText?.(data.assistantMessage.content)}setAccess(data.access)}
  if(type==='done'||type==='error'){finished=true;savedMessage(data.message);if(data.replyError)failReply(data.replyError,data.message);if(data.memoryWarning)toast(data.memoryWarning);if(data.relationshipMemory)updateMemoryCard(data.relationshipMemory);setAccess(data.access)}
  box.scrollTop=box.scrollHeight;
 };
 try{
  if(STATIC){const data=await api('/api/conversations/'+form.dataset.id+'/messages',{method:'POST',body:{content}});savedMessage(data.message);finished=true;return}
  activeChatController=new AbortController();
  const response=await fetch('/api/conversations/'+form.dataset.id+'/messages',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf,'Idempotency-Key':requestKey,Accept:'text/event-stream'},body:JSON.stringify({content,...(retryMessageId?{retryMessageId}:{})}),signal:activeChatController.signal});
  if(!response.ok){const data=await response.json();if(response.status===402){delete form.dataset.requestKey;showPaywall();return}throw Error(data.error||'Request failed')}
  if(!(response.headers.get('content-type')||'').includes('text/event-stream')){const data=await response.json();savedMessage(data.message);if(data.assistantMessage)handle('reply',data);handle(data.replyError?'error':'done',data);return data.assistantMessage||null}
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let split;while((split=buffer.indexOf('\n\n'))>=0){const block=buffer.slice(0,split);buffer=buffer.slice(split+2);const type=block.split('\n').find(l=>l.startsWith('event:'))?.slice(6).trim();const raw=block.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');if(type&&raw)handle(type,JSON.parse(raw))}}
  if(!finished)throw Error('Connection interrupted. Reload the conversation to check saved messages.');
 }catch(err){lastAssistant=null;if(err.name!=='AbortError'){if(saved)failReply(err.message,lastSaved);else toast(err.message)}}
 finally{activeChatController=null;button.disabled=false;button.textContent='Send';if(form.isConnected&&!document.querySelector('dialog.digital-call[open]'))input.focus()}
 return lastAssistant;
}

const {spendingPanel,relationshipCard,updateRelationshipCard,anniversaryRow,relationshipDetails,memoryFacts,characterMemoryCard,updateMemoryCard,memoryCards,characterMemoryEditor,memoryPanel,wireMemory}=window.createRelationshipUI({$,$$,esc,date,api,toast});
function legal(){
 const timing={
  'zh-CN':'我们按国家或地区、网络节点和页面类型汇总首屏、接口和聊天首字耗时，最多保留 93 个 UTC 日。性能统计不包含聊天内容或账号标识。可开启浏览器 DNT 或 GPC 停止上报。',
  en:'We aggregate page, API and first reply timings by country, network edge and page type for up to 93 UTC days. Measurements exclude chat content and account identifiers. Enable DNT or GPC to opt out.',
  vi:'Thống kê tốc độ tải trang, API và phản hồi đầu tiên theo quốc gia, điểm mạng và loại trang trong tối đa 93 ngày UTC. Không ghi nội dung trò chuyện hay mã tài khoản. Bật DNT hoặc GPC để từ chối.',
  ja:'初期表示、API、最初の応答の時間を国・配信拠点・ページ別に最長93日間（UTC）集計します。チャット内容やアカウントIDは含みません。DNT または GPC で停止できます。',
  ko:'국가, 네트워크 거점, 페이지별로 첫 화면과 API 및 첫 응답 시간을 최대 93일간(UTC) 집계합니다. 대화 내용 및 계정 ID는 제외되며 DNT 또는 GPC를 켜면 수집하지 않습니다.'
 };
 return `<h1>Terms & privacy</h1><div class="panel stack"><h2>Independent companion platform</h2><p>This independent platform uses card.land character assets under authorization supplied by the operator. Third-party characters and media remain the property of their respective owners.</p><h2>Accounts and data</h2><p translate="no">${timing[window.CandyI18n.locale]}</p><p>On the MVP server, account details, password hashes, sessions, characters, messages, favorites, orders and audit records are stored in a local SQLite database. Passwords are salted and hashed; they are not stored in plain text. On the static preview, demo data is stored in your browser only.</p><h2>AI and billing</h2><p>${modelEnabled?'AI chat uses OpenAI. Recent conversation messages and character metadata are sent to OpenAI to generate replies. API response storage is disabled. Local messages and replies remain in SQLite. Image, voice and video generation are not connected.':'Model APIs are disabled. Messages are stored without an AI response. Demonstration prices are configurable and no payment is collected by this app itself. An external payment provider and verified callback must be configured before taking payments.'}</p><h2>Before public launch</h2><p>The deployment operator must supply their legal entity, contact details, applicable terms, privacy notices, retention policy and payment terms. This page documents the current build; it is not a substitute for those operator-specific documents.</p><h2>Help</h2><p>Account recovery and data deletion requests should be directed to the deployment operator. No external support team is connected.</p></div>`}
async function render(initial=false){if(!entryReady)return;const rid=++renderId;const [page,arg]=route();let previewData,guestData;
 const assets=Promise.all([window.routeAssets?.ensure(page,window.CandyI18n.locale),
  page==='profile'&&route()[2]==='generate'?window.routeAssets?.ensure('generate',window.CandyI18n.locale):null]);
 assets.catch(()=>{}); // A canceled age dialog can end this render early.
 window.routeAssets?.idle(page);
 if(arg&&['profile','guest','chat','generate'].includes(page)&&window.SiteEntry){
  try{
   const accepted=await SiteEntry.ensure({staticMode:STATIC,force:!!window.telegramNeedsConsent});
   if(rid!==renderId)return;
   if(!accepted){location.replace('#home');return}
   if(window.telegramNeedsConsent){await window.telegramBootstrap(true);await refresh();if(rid!==renderId)return}
  }catch(e){shell('home','<p role="alert">'+esc(e.message)+'</p><a href="#home">Go home</a>');return}
 }
if(!STATIC){try{
 const key=squareRoutes.includes(page)?squareKey(squareCategory(arg)):null;
 const direct=page==='profile'&&arg&&singleProfile&&arg!==singleProfile;
 const needList=!['guest','chat'].includes(page)&&!key&&singleProfile&&!direct&&(page!=='profile'||arg!==singleProfile);
 const request=key?(initial===true&&squareData?.key===key?squareData:fetchSquare(key)):
  direct?api('/api/characters/'+encodeURIComponent(arg)):needList?api('/api/characters'):null;
 const detail=page==='profile'&&arg&&(direct||characters.some(c=>c.id===arg));
 if(detail&&initial!==true&&matchMedia('(max-width: 700px)').matches){
  const thumb=squareData?.characters.find(c=>c.id===arg)?.thumb;
  if(thumb){
   const link=document.createElement('link');
   link.rel='preload';link.as='image';link.href=thumb;link.fetchPriority='high';
   document.head.append(link);setTimeout(()=>link.remove(),5000)
  }
 }
 const [features,catalog,preview,guest]=await Promise.all([
  initial===true?featureState:api('/api/features'),request,
  detail?api('/api/characters/'+encodeURIComponent(arg)+'/preview'):null,
  page==='guest'&&!me&&arg&&initial!==true?api('/api/guest/characters/'+encodeURIComponent(arg)).catch(err=>({error:err})):null,assets
 ]);
 guestData=guest;
 previewData=preview;
 if(rid!==renderId)return;
 featureState=features;
 if(key)squareData=catalog;
 else if(direct){characters=[catalog.character];singleProfile=arg}
 else if(catalog){characters=catalog.characters;singleProfile=null}
 if(['shorts','library'].includes(page)&&routeEnabled(page)){
  const response=await fetch('/catalog.json',{cache:'no-store'});
  if(!response.ok)throw Error('Unable to load character catalog');
  D.videos=(await response.json()).videos||[];
  if(rid!==renderId)return;
 }
}catch(e){shell('home',`<p role="alert">${esc(e.message)}</p>`);return}}if(!routeEnabled(page)||page==='beta'&&!featureState.betaMode){go('home');return}let content='';if(page==='admin'){location.replace('/admin/#admin/'+(arg||'overview'));return}try{if(['snippets','collection','my-ai','wallet','settings','moderation','admin'].includes(page)&&!me){shell('login',auth(false));return}switch(page){case 'samples':{const examples=STATIC?[]:(await api('/api/character-previews')).previews;const ids=new Set(examples.map(p=>p.characterId));content='<h1>先读一段，再开始聊天</h1><p class="subtitle">官方编写的角色示例 · 不包含用户私密聊天</p>'+grid(characters.filter(c=>ids.has(c.id)));break}case 'guest':if(me){go('profile/'+arg);return}content=await GuestChatUI.page(arg,guestData);break;case 'beta':if(!needUser())return;content='<h1>Beta access</h1>'+betaForm();break;case 'home':category=['all','girls','anime','guys','other'].includes(arg)?arg:'all';content=square('home');break;case 'explore':category=['all','girls','anime','guys','other'].includes(arg)?arg:'all';content=square('explore');break;case 'profile':{const c=characters.find(c=>c.id===arg);content=c?await profile(c,previewData):empty('Character not found','This profile is unavailable.','home','Go home');break}case 'discover':category=['all','girls','anime','guys','other'].includes(arg)?arg:'all';content=square('discover');break;case 'shorts':content=`<h1>Candy <span class="pink">Shorts</span></h1><p class="subtitle">Public preview clips · stored locally</p>${videoGrid(D.videos)}`;break;case 'collection':content=`<h1>Your collection</h1><p class="subtitle">All your saved companions, in one place</p>${favorites.size?grid(characters.filter(c=>favorites.has(c.id))):empty('Your collection is waiting','Tap the heart on a character to save it here.','explore/girls','Explore characters')}`;break;case 'create':content=create();break;case 'my-ai':{const list=characters.filter(c=>c.owner_id===me.id);content=`<div class="section-heading"><h1>My AI</h1><a class="btn" href="#create">Create Character</a></div>${list.length?grid(list):empty('Create your first companion','Choose a style and make it your own.','create','Create Character')}`;break}case 'tokens':content=await tokenStore();break;case 'premium':content=premium();break;case 'wallet':content=await wallet();break;case 'chat':content=me?await chat(arg):await GuestChatUI.list();break;case 'settings':content=await settings();break;case 'moderation':content=await moderationPage();break;case 'forgot':content=recovery();break;case 'reset':content=recovery(arg);break;case 'login':case 'register':content=auth(page==='register');break;case 'legal':content=legal();break;case 'feedback':if(!needUser())return;content=await feedbackPage(arg,route()[2]);break;case 'help':content=`<h1>Help center</h1>${faq()}<div class="panel section"><h2>Account support</h2><a class="btn" href="#feedback">意见反馈与客服 / Feedback &amp; support</a><p class="muted">Contact the operator of this installation for account recovery, data export or deletion requests. Original-site customer support is not connected to this installation.</p></div>`;break;case 'affiliate':content=`<h1>AM08 <span class="pink">Affiliate</span></h1><div class="panel"><h2>Partner program</h2><p class="muted">No external affiliate program is connected. This MVP does not run an affiliate program or pay commissions.</p><a class="btn secondary" href="#home">Explore the platform</a></div>`;break;case 'generate':case 'snippets':content=STATIC?'<div class="notice">此功能需要登录 MVP 服务器；静态预览不保存服务器任务。</div>':await CreativeUI.page(page,arg,{api,characters,user:me});break;case 'library':content=`<h1>Local media library</h1><p class="subtitle">${D.videos.length} public preview videos · assets served locally</p><div class="toolbar"><a class="chip active" href="#library">Videos</a><a class="chip" href="#explore/girls">Character portraits</a></div>${videoGrid(D.videos)}`;break;default:content=empty('Page not found','Choose a page from the sidebar.','home','Go home')}
 if(rid!==renderId)return;shell(page,content);if(initial===true)window.AM08Timing?.ready();if(page==='chat'){const box=$('#messages');if(box)box.scrollTop=box.scrollHeight}window.scrollTo(0,0);
 }catch(e){if(rid===renderId)shell(page,`<div class="error-page"><h1>Unable to load this page</h1><p class="muted">${esc(e.message)}</p><button class="btn" data-action="retry">Try again</button></div>`)}}
function wire(){
 window.CharacterCommentsUI?.wire({api,render,toast});
 window.GuestChatUI?.wire(render);
 window.CreativeUI?.wire({api,render,toast});
 window.ChatMediaUI?.wire({api,user:me});
 $('#draft-orientation')?.addEventListener('change',e=>draft.orientation=e.target.value);
 $('#feedback-form')?.addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;f.dataset.key ||= key();try{const body=Object.fromEntries(new FormData(f));if(!body.messageId)delete body.messageId;await api('/api/feedback',{method:'POST',headers:{'Idempotency-Key':f.dataset.key},body});await render();toast('反馈已提交 / Feedback submitted')}catch(err){$('.form-error',f).textContent=err.message}finally{b.disabled=false}});

 wireMemory();
 $('#spending-form')?.addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget;try{const raw=f.elements.monthly_token_limit.value;await api('/api/me/settings',{method:'PATCH',body:{monthly_token_limit:raw===''?null:Number(raw),version:Number(f.dataset.version)}});await render();toast('Spending limit saved')}catch(err){$('.form-error',f).textContent=err.message}});


 $('#character-details')?.addEventListener('submit',e=>{e.preventDefault();$('[data-action=wizard-next]')?.click()});
 if(route()[0]==='login'){const note=$('.auth>.muted');if(note)note.innerHTML='<a class="pink" href="#forgot">Forgot your password?</a>'}
 $('#recovery-form')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=$('button',form);button.disabled=true;try{const payload=Object.fromEntries(new FormData(form));if(form.dataset.token)payload.token=form.dataset.token;const result=await api(form.dataset.token?'/api/auth/reset':'/api/auth/forgot',{method:'POST',body:payload});if(form.dataset.token){me=null;csrf=null;go('login');toast('Password reset. Please sign in with your new password.')}else{toast(result.notice);form.reset()}}catch(err){$('.form-error',form).textContent=err.message}finally{button.disabled=false}});
 $$('.card').forEach(c=>{const v=$('video',c);if(v){c.addEventListener('mouseenter',()=>v.play().catch(()=>{}));c.addEventListener('mouseleave',()=>v.pause())}});
 for(const [selector,set] of [['#orientation-filter',v=>orientationFilter=v],['#visual-filter',v=>visualFilter=v]])$(selector)?.addEventListener('change',e=>{set(e.target.value);render()});
 watchSquare();
 $('.filters-toggle')?.addEventListener('click',e=>e.currentTarget.setAttribute('aria-expanded',String($('#extra-filters').classList.toggle('expanded'))));
 $('#character-search')?.addEventListener('input',e=>{
  const input=e.target;search=input.value;clearTimeout(searchTimer);
  searchTimer=setTimeout(async()=>{
   if(!input.isConnected)return;
   const key=squareKey(category);
   try{
    const result=STATIC?null:await fetchSquare(key);
    if(!input.isConnected||key!==squareKey(category))return;
    squareData=result;$('#square-results').innerHTML=results();watchSquare();
   }catch(err){toast(err.message)}
  },200)
 });
 $('#header-search')?.addEventListener('submit',e=>{e.preventDefault();search=new FormData(e.currentTarget).get('query');go((['home','discover','explore'].includes(route()[0])?route()[0]:'home')+'/'+category)});
 $('#auth-form')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=$('button[type=submit]',form);button.disabled=true;try{const b=Object.fromEntries(new FormData(form));b.adult=!!b.adult;const register=form.dataset.register==='true';await api('/api/auth/'+(register?'register':'login'),{method:'POST',body:b});await refresh();go('home');toast(STATIC?'Offline demo entered':'Signed in successfully')}catch(err){$('.form-error',form).textContent=err.message}finally{button.disabled=false}});
 $('#message-form')?.addEventListener('submit',sendChat);
 $('#profile-form')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{const name=new FormData(form).get('name');if(STATIC){offline.user.name=name;persist()}else await api('/api/me',{method:'PATCH',body:{name}});await refresh();toast('Profile updated')}catch(err){$('.form-error',form).textContent=err.message}});
 $('#password-form')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await api('/api/auth/password',{method:'POST',body:Object.fromEntries(new FormData(form))});form.reset();toast('Password changed; other sessions have been signed out')}catch(err){$('.form-error',form).textContent=err.message}});
}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;e.preventDefault();e.stopPropagation();const action=b.dataset.action,cid=b.dataset.id;try{
 if(action==='retry-reply'){const form=$('#message-form');form.dataset.retryMessageId=b.dataset.messageId;form.dataset.requestContent=b.dataset.content;form.elements.content.value=b.dataset.content;form.requestSubmit();return}
 if(action==='relationship'){const d=await api('/api/characters/'+cid+'/relationship');modal('Relationship card',relationshipDetails(d.relationship));return}
 if(action==='add-anniversary'){const rows=$('#anniversary-rows');if($$('[data-anniversary-row]',rows).length>=10){toast('At most 10 anniversaries');return}rows.insertAdjacentHTML('beforeend',anniversaryRow());return}
 if(action==='remove-anniversary'){b.closest('[data-anniversary-row]').remove();return}
 if(action==='character-memory'||action==='reload-character-memory'){const data=await api('/api/characters/'+cid+'/memory');if($('#modal').open)$('#modal').close();modal('She remembers you',characterMemoryEditor(data,cid));return}
 if(action==='remove-memory-fact'){const f=$('#memory-form'),facts=memoryFacts(f.elements.summary.value);facts.splice(Number(b.dataset.index),1);f.elements.summary.value=facts.join('\n');f.requestSubmit();return}
 if(action==='clear-memory'){const f=$('#memory-form');f.elements.summary.value='';f.requestSubmit();return}
 if(action==='menu'){document.body.classList.toggle(innerWidth<=900?'mobile-menu':'collapsed');return}
 if(action==='close-modal'){$('#modal').close();return}
 if(action==='retry'){await render();return}
 if(action==='sort'){sortNames=true;characters.sort((a,b)=>a.name.localeCompare(b.name));await render();return}
 if(action==='guest-call'){modal('视频通话','<p>视频通话需登录后使用账户积分，访客的 5 次免费额度仅用于文字聊天。</p><p>通话开始前会显示价格和最长时长，并由你确认。</p><a class="btn" href="#login" data-action="close-modal">登录后继续</a>');return}
 if(action==='voice-call'){await prepareCalls();await callUI?.stop();await voiceUI.open(cid,b.dataset.name,b.dataset.image);return}
 if(action==='digital-call'){await prepareCalls();await voiceUI?.stop();await callUI.open(cid,b.dataset.name,b.dataset.image);return}
 if(action==='reply-feedback'){go('feedback/1/'+encodeURIComponent(cid));return}
 if(action==='report-message'){if(!needUser())return;modal('Report content',`<p>Only the reported content will be shared with reviewers, not your full conversation.</p><label class="form-field">Reason<textarea id="report-reason" maxlength="1000"></textarea></label><button class="btn" data-action="submit-report" data-type="${b.dataset.type==='character'?'character':'message'}" data-id="${esc(cid)}" data-key="${key()}">Submit report</button>`);return}
 if(action==='appeal-report'){modal('Submit appeal',`<label class="form-field">Appeal reason<textarea id="appeal-reason" maxlength="2000" required></textarea></label><button class="btn" data-action="submit-appeal" data-id="${esc(cid)}">Submit appeal</button>`);return}
 if(action==='submit-appeal'){b.disabled=true;try{await api('/api/reports/'+cid+'/appeals',{method:'POST',body:{reason:$('#appeal-reason').value}});$('#modal').close();await render();toast('Appeal submitted')}finally{b.disabled=false}return}
 if(action==='submit-report'){await api('/api/reports',{method:'POST',headers:{'Idempotency-Key':b.dataset.key},body:{target_type:b.dataset.type||'message',target_id:cid,reason:$('#report-reason').value}});$('#modal').close();toast('Report submitted');go('moderation');return}
 if(action==='delete-account'){modal('Delete account',`<p>This permanently deletes your account, conversations, memories, characters and local order records. Any unused balance is lost. This does not issue a refund. Export your data first.</p><label class="form-field">Current password<input id="delete-password" type="password" autocomplete="current-password"></label><label class="checkline"><input id="delete-confirm" type="checkbox"><span>I understand this cannot be undone</span></label><button class="btn danger" data-action="confirm-delete-account">Delete account</button>`);return}
 if(action==='confirm-delete-account'){await api('/api/me',{method:'DELETE',body:{password:$('#delete-password').value,confirm:$('#delete-confirm').checked}});$('#modal').close();me=null;csrf=null;await refresh();go('register');toast('Account deleted');return}
 if(action==='favorite'){if(!needUser())return;const saved=favorites.has(cid);await api('/api/favorites/'+cid,{method:saved?'DELETE':'PUT',body:{}});if(saved)favorites.delete(cid);else favorites.add(cid);b.textContent=saved?'♡':'♥';toast(saved?'Removed from collection':'Saved to collection');if(route()[0]==='collection')await render();return}
 if(action==='show-preview'){document.querySelector('.profile-examples')?.scrollIntoView({behavior:'smooth',block:'start'});return}
 if(action==='start-chat'){if(!me){go('guest/'+cid);return;}const result=await api('/api/conversations',{method:'POST',body:{characterId:cid}});go('chat/'+result.conversation.id);return}
 if(action==='choose-style'){draft.style=b.dataset.value;const c=characters.find(c=>c.style===draft.style&&c.gender===draft.gender)||characters.find(c=>c.style===draft.style);draft.image=c?.image||draft.image;await render();return}
 if(action==='choose-gender'){draft.gender=b.dataset.value;const c=characters.find(c=>!c.owner_id&&c.style===draft.style&&c.gender===draft.gender);draft.image=c?.image||draft.image;await render();return}
 if(action==='choose-image'){draft.image=b.dataset.value;$$('.portrait-options button').forEach(x=>x.classList.toggle('selected',x===b));return}
 if(action==='wizard-back'){if(draft.step===1)draft.age=Number($('#draft-age').value);if(draft.step===2){draft.name=$('#draft-name').value;draft.description=$('#draft-description').value;draft.personality=$('#draft-personality').value}draft.step--;await render();return}
 if(action==='wizard-next'){if(draft.step===1){draft.age=Number($('#draft-age').value);if(!Number.isInteger(draft.age)||draft.age<18||draft.age>100)throw Error('Choose an age between 18 and 100')}if(draft.step===2){draft.name=$('#draft-name').value.trim();draft.description=$('#draft-description').value.trim();draft.personality=$('#draft-personality').value;if(!draft.name)throw Error('Give your character a name')}draft.step++;await render();return}
 if(action==='save-character'){if(!needUser())return;b.disabled=true;const result=await api('/api/characters',{method:'POST',body:draft});await refresh();draft.step=0;go('profile/'+result.character.id);toast('Your character has been created');return}
 if(action==='delete-character'){modal('Delete character?',`<p>This will also delete the character’s conversations. This cannot be undone.</p><button class="btn danger" data-action="confirm-delete-character" data-id="${cid}">Delete character</button>`);return}
 if(action==='confirm-delete-character'){await api('/api/characters/'+cid,{method:'DELETE',body:{}});$('#modal').close();await refresh();go('my-ai');return}
 if(action==='delete-chat'){modal('Delete this conversation?',`<p>All messages in this conversation will be deleted.</p><button class="btn danger" data-action="confirm-delete-chat" data-id="${cid}">Delete conversation</button>`);return}
 if(action==='confirm-delete-chat'){await api('/api/conversations/'+cid,{method:'DELETE',body:{}});$('#modal').close();go('chat');return}
 if(action==='checkout'){if(!needUser())return;const p=plans.find(p=>p.id===b.dataset.plan);modal('Review your order',`<p><span translate="no">${esc(p.name)}</span> · ${money(p.amount,p.currency)} total · ${p.tokens} tokens</p><div class="notice">This creates an unpaid order. No card details are collected and no payment is taken here.</div><button class="btn wide" data-action="create-order" data-plan="${p.id}" data-version="${p.version||1}" data-key="${key()}">Create order</button>`);return}
 if(action==='create-order'){b.disabled=true;const result=await api('/api/orders',{method:'POST',headers:{'Idempotency-Key':b.dataset.key},body:{plan:b.dataset.plan,planVersion:Number(b.dataset.version)}});$('#modal').close();go('wallet');toast(result.notice||'Order created');if(result.checkoutUrl)modal('Continue to payment',`<p>Your order is pending. Continue to the configured payment provider.</p><a class="btn" href="${esc(result.checkoutUrl)}" rel="noopener noreferrer">Open checkout</a>`);return}
 if(action==='cancel-order'){await api('/api/orders/'+cid+'/cancel',{method:'POST',body:{}});await render();return}
 if(action==='cancel-subscription'){await api('/api/subscription/cancel',{method:'POST',body:{}});await render();toast('Renewal disabled');return}
 if(action==='logout'){await api('/api/auth/logout',{method:'POST',body:{}});await refresh();go('login');return}
 if(action==='export'){const data=await api('/api/me/export');const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='my-companion-data.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return}
}catch(err){toast(err.message);b.disabled=false}});
$('#modal').addEventListener('click',e=>{if(e.target===$('#modal')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}});
window.addEventListener('hashchange',()=>{activeChatController?.abort();render()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('mobile-menu')});
(async()=>{try{await window.CandyI18n?.ready;await window.telegramBootstrap?.();if(STATIC&&!window.CANDY_DATA)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/data.js';script.onload=resolve;script.onerror=()=>reject(Error('Unable to load character catalog'));document.head.append(script)});if(STATIC)Object.assign(D,window.CANDY_DATA);if(!squareRoutes.includes(route()[0]))$('#guest-square')?.remove();await refresh();entryReady=true;await render(true)}catch(e){$('#app').innerHTML=`<div class="error-page"><h1>Unable to connect</h1><p>${esc(e.message)}</p><p>Start the MVP server with <code>npm start</code>, or open the separate offline static version.</p></div>`}})();
})();
