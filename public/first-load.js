// Start independent reads during download of the main UI. Never replay writes,
// cross a route or language change, or race Telegram's sign-in.
(()=>{
 if(location.pathname.startsWith('/telegram'))return;
 const hash=location.hash;
 const [page,id]=hash.slice(1).split('/');
 if(page&&!['home','profile','guest','chat','discover','explore'].includes(page))return;
 const prefix=navigator.language.split('-')[0];
 let lang=['vi','ko','ja'].includes(prefix)?prefix:'zh-CN';
 try{lang=localStorage.getItem('candy-language')||lang}catch{}
 if(!['zh-CN','en','vi','ko','ja'].includes(lang))return;
 window.routeAssets?.hint(page,lang);
 const reads=new Map();
 const start=url=>{
  const response=fetch(url,{credentials:'same-origin',cache:'no-store',headers:{'X-AM08-Locale':lang}}).catch(()=>null);
  reads.set(url,response);
  return response;
 };
 window.firstRead=url=>{
  const read=reads.get(url);
  reads.delete(url);
  if(location.hash===hash&&lang===(window.CandyI18n?.locale||lang))return read;
 };
 const clear=()=>reads.clear();
 addEventListener('hashchange',clear,{once:true});
 setTimeout(clear,8000);
 const preload=src=>{
  if(!src?.startsWith('/square-thumb/')||hash!==location.hash)return;
  const link=document.createElement('link');
  link.rel='preload';link.as='image';link.href=src;link.fetchPriority='high';
  document.head.append(link);
 };
 const template=document.querySelector('#guest-square');
 if(template&&template.dataset.language===lang&&['','home','explore','discover'].includes(page)&&(!id||id==='all')){
  const cards=JSON.parse(template.content.textContent).characters;
  cards.slice(0,4).forEach(c=>preload(c.small&&matchMedia("(max-width: 700px)").matches?c.small:c.thumb));
  template.dataset.started='true';
  // Only warm an existing guest's consent check. Never create a session here.
  if(template.dataset.consent==='1'){
   const check=fetch('/api/guest/session',{cache:'no-store'})
    .then(r=>r.ok?r.json():null).then(s=>Boolean(s?.guest)).catch(()=>false);
   window.takeGuestCheck=()=>{
    delete window.takeGuestCheck;
    return check;
   };
   setTimeout(()=>{delete window.takeGuestCheck},8000);
  }
 }
 const config=document.querySelector('#guest-config');
 if(config&&template?.dataset.language===lang){
  for(const [url,data] of Object.entries(JSON.parse(config.content.textContent))){
   reads.set(url,new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}}));
  }
  config.remove();
 }else{
  start('/api/me');start('/api/features');start('/api/plans');
 }
 if(!id||!/^[\w-]+$/.test(id)||!['profile','guest','chat'].includes(page))return;
 // A session hint only changes scheduling. Each read still checks access on the server.
 const known=template?.dataset.consent==='1';
 const consent=start('/api/guest/session').then(r=>r?.ok?r.clone().json():null).catch(()=>null);
 if(page==='profile'){
  const url='/api/characters/'+id;
  const response=start(known?url+'?preview=1':url);
  if(known)reads.set(url,response);
  const profile=response.then(r=>r?.ok?r.clone().json():null).catch(()=>null);
  if(known){
   reads.set(url+'/preview',profile.then(data=>data&&Object.hasOwn(data,'preview')?
    new Response(JSON.stringify({preview:data.preview}),{headers:{'Content-Type':'application/json'}}):null));
   const card=JSON.parse(template.content.textContent).characters.find(c=>c.id===id);
   if(card?.thumb&&matchMedia('(max-width: 700px)').matches)preload(card.thumb);
   else profile.then(d=>{if(matchMedia('(max-width: 700px)').matches)preload(d?.character?.thumb)});
   return;
  }
  Promise.all([consent,profile]).then(([s,d])=>{
   if(!s?.guest||hash!==location.hash)return;
   if(matchMedia('(max-width: 700px)').matches)preload(d?.character?.thumb);
   start(url+'/preview');
  });
 }else if(page==='guest'){
  if(known)start('/api/guest/characters/'+id);
  else consent.then(s=>{if(s?.guest&&hash===location.hash)start('/api/guest/characters/'+id)});
 }
})();
