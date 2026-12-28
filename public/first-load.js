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
 }
 start('/api/me');start('/api/features');start('/api/plans');
 if(!id||!/^[\w-]+$/.test(id)||!['profile','guest','chat'].includes(page))return;
 const consent=start('/api/guest/session').then(r=>r?.ok?r.clone().json():null).catch(()=>null);
 if(page==='profile'){
  const url='/api/characters/'+id;
  const profile=start(url).then(r=>r?.ok?r.clone().json():null).catch(()=>null);
  Promise.all([consent,profile]).then(([s,d])=>{
   if(!s?.guest||hash!==location.hash)return;
   if(matchMedia('(max-width: 700px)').matches)preload(d?.character?.thumb);
   start(url+'/preview');
  });
 }else if(page==='guest'){
  consent.then(s=>{if(s?.guest&&hash===location.hash)start('/api/guest/characters/'+id)});
 }
})();
