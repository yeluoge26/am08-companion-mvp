// Installed by the hashed bootstrap, or by the main script in Telegram.
(function install(manifest){
 if(window.routeAssets)return;
 const {scripts,packs}=manifest;
 const pending=new Map(),hinted=new Set();
 const group=page=>({profile:'detail',guest:'chat',chat:'chat',calls:'calls',settings:'account',generate:'studio',snippets:'studio'})[page];
 const square=page=>['','home','discover','explore'].includes(page);
 function files(page,lang){
  const key=group(page);
  const combined=['detail','chat'].includes(key)&&packs[lang]?.[key];
  const urls=[combined?null:scripts[key],packs[lang]?.[key]];
  if(!square(page)&&!['detail','chat','calls'].includes(key))urls.push(packs[lang]?.account);
  return [...new Set(urls.filter(Boolean))];
 }
 function load(url){
  if(!pending.has(url))pending.set(url,new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=url;
   script.onload=resolve;
   script.onerror=()=>{pending.delete(url);script.remove();reject(Error('Unable to load page resources'))};
   document.head.append(script);
  }));
  return pending.get(url);
 }
 function hint(page,lang,speculative=false){
  if(speculative){
   const net=navigator.connection;
   if(document.hidden||net?.saveData||/2g|3g/.test(net?.effectiveType)||net?.downlink<2||net?.rtt>300)return;
  }
  for(const url of files(page,lang)){
   if(hinted.has(url)||pending.has(url))continue;
   hinted.add(url);
   const link=document.createElement('link');
   link.rel=speculative?'prefetch':'preload';link.as='script';link.href=url;
   if(speculative)link.fetchPriority='low';
   document.head.append(link);
  }
 }
 let timer;
 function idle(page){
  clearTimeout(timer);
  const next=square(page)?'profile':page==='profile'?'chat':null;
  if(!next)return;
  const hash=location.hash;
  timer=setTimeout(()=>{
   const run=()=>{if(hash===location.hash)hint(next,window.CandyI18n.locale,true)};
   if(window.requestIdleCallback)requestIdleCallback(run);else run();
  },900);
 }
 window.routeAssets={hint,idle,ensure:(page,lang)=>Promise.all(files(page,lang).map(load))};
})
