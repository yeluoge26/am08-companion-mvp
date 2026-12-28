(() => {
 const app=window.Telegram?.WebApp;
 if(!app?.initData){location.replace('/#home');return}
 app.ready();app.expand();
 const route=()=>{if(!location.hash||location.hash==='#home')app.BackButton?.hide();else app.BackButton?.show()};
 app.BackButton?.onClick(()=>{if(location.hash.startsWith('#chat/'))location.hash='chat';else location.hash='home'});
 window.addEventListener('hashchange',route);
 const fit=()=>{
  const inset=app.contentSafeAreaInset||{};
  document.body.style.paddingTop=(inset.top||0)+'px';
  document.body.style.paddingBottom=(inset.bottom||0)+'px';
 };
 app.onEvent('contentSafeAreaChanged',fit);fit();
 const launch=app.initData;
 const ticket=new URLSearchParams(location.search).get('launch');
 const recall=new URLSearchParams(location.search).get('recall');
 history.replaceState(null,'',location.pathname+'#home');
 route();
 window.telegramBootstrap=async(adult=false)=>{
  const me=await (await fetch('/api/me',{cache:'no-store'})).json();
  const response=await fetch('/api/telegram/login',{method:'POST',headers:{'Content-Type':'application/json',...(me.csrf?{'X-CSRF-Token':me.csrf}:{})},body:JSON.stringify({initData:launch,launch:ticket,recall,adult,existingOnly:!adult})});
  if(response.ok){
   window.telegramNeedsConsent=!!(await response.json()).needsConsent;
   if(!window.telegramNeedsConsent && /^[a-f0-9]{32}$/.test(recall)){
     const features=await fetch('/api/features').then(r=>r.json()).catch(()=>null);
     if(features) history.replaceState(null,'',location.pathname+(features.betaMode?'#beta':'#premium'));
   }
   return;
  }
  if(!response.ok){
   const result=await response.json();
   const main=document.querySelector('#app');main.replaceChildren();
   const card=document.createElement('section');card.className='entry-card';
   const message=document.createElement('p');message.textContent=result.error||'登录失败，请重新打开小程序。';
   const back=document.createElement('a');back.className='btn';back.href='/#home';back.textContent='使用网页版';
   card.append(message,back);main.append(card);
   await new Promise(()=>{});
  }
 };
})();
