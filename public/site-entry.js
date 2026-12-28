window.SiteEntry=(()=>{
 let pending=null,confirmed=false;
 async function check(staticMode,force){
  if(!force){
   if(confirmed)return true;
   if(staticMode){
    try{if(sessionStorage.getItem('am08.site-entry.v1')==='adult')return confirmed=true}catch{}
   }else{
    if(await window.takeGuestCheck?.())return confirmed=true;
    const response=await window.firstRead?.('/api/guest/session')||await fetch('/api/guest/session',{cache:'no-store'});
    if(response.ok&&(await response.json()).guest)return confirmed=true;
   }
  }
  return new Promise(resolve=>{
   const dialog=document.createElement('dialog');
   dialog.className='role-consent';
   dialog.setAttribute('aria-labelledby','entry-title');
   dialog.innerHTML=`<main class="site-entry"><section class="entry-card" aria-labelledby="entry-title"><span class="entry-brand">AM08 · AI Companion</span><span class="entry-age" aria-hidden="true">18+</span><h1 id="entry-title">查看角色前，请确认年龄</h1><p>查看角色详情和聊天需年满 18 周岁。</p><p>访客只能浏览普通内容。成人限定内容始终隐藏，仅向满 22 周岁、通过独立年龄核验审批并主动开启的账号开放。</p><p class="muted">本次确认不授予成人限定内容访问权限。</p><details><summary>条款与隐私摘要</summary><p>角色与对话由 AI 驱动，不代表真人。请勿提交敏感个人信息。访客聊天使用当前浏览器的安全 Cookie 保存，最多保留 30 天；可在“我的对话”删除记录。选择继续表示同意年龄要求及上述处理方式。</p></details><p class="form-error" role="alert"></p><button class="btn wide" id="entry-accept">我已满 18 岁，同意并继续</button><button class="btn secondary wide" id="entry-decline">取消并返回广场</button></section></main>`;
   document.body.append(dialog);
   const accept=dialog.querySelector('#entry-accept'),decline=dialog.querySelector('#entry-decline');
   function finish(ok){
    confirmed=ok;
    dialog.close();dialog.remove();resolve(ok);
   }
   dialog.oncancel=e=>{e.preventDefault();if(!accept.disabled)finish(false)};
   decline.onclick=()=>finish(false);
   accept.onclick=async()=>{
    accept.disabled=decline.disabled=true;
    try{
     if(staticMode){try{sessionStorage.setItem('am08.site-entry.v1','adult')}catch{}}
     else{
      // Telegram can restore a signed-in session before the first guest cookie exists.
      const session=await fetch('/api/me',{cache:'no-store'});
      if(!session.ok)throw Error('Please try again');
      const {csrf}=await session.json();
      const headers={'Content-Type':'application/json'};
      if(csrf)headers['X-CSRF-Token']=csrf;
      const r=await fetch('/api/guest/session',{method:'POST',headers,body:JSON.stringify({adult:true})});
      if(!r.ok)throw Error((await r.json()).error||'Please try again');
     }
     finish(true);
    }catch(err){dialog.querySelector('.form-error').textContent=err.message;accept.disabled=decline.disabled=false}
   };
   if(window.telegramNeedsConsent)dialog.querySelector('.muted').textContent='同意后将创建 Telegram 专属账号，聊天记录由 AM08 保存并交给 AI 处理。';
   window.CandyI18n?.apply();
   dialog.showModal();
  });
 }
 function ensure({staticMode=false,force=false}={}){
  return pending??=check(staticMode,force).finally(()=>{pending=null});
 }
 return {ensure,get blocked(){return !!pending}};
})();
