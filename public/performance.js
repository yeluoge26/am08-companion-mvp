// Anonymous timing samples only. Do not include URLs, text, identifiers or user agent.
(()=>{
 if(navigator.webdriver||navigator.doNotTrack==='1'||navigator.globalPrivacyControl||
    document.querySelector('meta[name=app-mode]')?.content!=='server')return;
 const classify=()=>{
  const page=location.hash.slice(1).split('/')[0];
  if(['','home','discover','explore'].includes(page))return 'home';
  if(page==='profile')return page;
  return ['guest','chat'].includes(page)?'chat':'other';
 };
 let hidden=document.hidden,epoch=0,timer,queue=[];
 const initial=location.hash;
 function flush(){
  clearTimeout(timer);
  if(!queue.length)return;
  const samples=queue;queue=[];
  fetch('/api/performance',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
   keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({samples})}).catch(()=>{});
 }
 function track(page,metric,ms){
  if(document.hidden||!Number.isFinite(ms)||ms<=0||ms>120000)return;
  queue.push([page,metric,Math.ceil(ms)]);
  if(queue.length===1)timer=setTimeout(flush,4000);
  if(queue.length>=24)flush();
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hidden=true;epoch++;flush()}
 });
 addEventListener('pagehide',flush);
 addEventListener('hashchange',()=>{epoch++;hidden=true});
 if(window.PerformanceObserver){
  try{
   new PerformanceObserver(list=>{
    for(const entry of list.getEntries()){
     const url=new URL(entry.name);
     if(entry.initiatorType!=='fetch'||url.origin!==location.origin||!url.pathname.startsWith('/api/')||
       /^\/api\/(?:admin|performance|calls|voice-calls|chat)(\/|$)/.test(url.pathname)||
       /\/messages(\/|$)/.test(url.pathname)||entry.responseStatus>=400)continue;
     track(classify(),'api',entry.duration);
    }
   }).observe({type:'resource',buffered:true});
  }catch{}
 }
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 async function screen(){
  const page=classify();
  if(hidden||initial!==location.hash||page==='other'||document.querySelector('.error-page,#entry-accept'))return;
  const target={home:'#square-results .card img',profile:'.role-cover',chat:'#guest-message-form textarea,#message-form textarea'}[page];
  const nodes=[...document.querySelectorAll(target)].filter(el=>{
   const r=el.getBoundingClientRect();return r.width>0&&r.top<innerHeight&&r.bottom>0;
  });
  if(!nodes.length||page==='chat'&&nodes[0].disabled)return;
  await Promise.all(nodes.map(el=>el.decode?.()));
  await frame();await frame();
  if(!hidden&&nodes.every(el=>el.isConnected))track(page,'screen',performance.now());
 }
 window.AM08Timing={
  ready:()=>screen().catch(()=>{}),
  startReply(){
   const start=performance.now(),turn=epoch;
   let sent=document.hidden;
   return text=>{
    if(sent||turn!==epoch||!text?.trim())return;
    sent=true;
    track('chat','first',performance.now()-start);
   };
  }
 };
})();
