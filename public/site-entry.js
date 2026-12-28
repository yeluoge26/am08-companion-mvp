window.SiteEntry=(()=>{
 const key='am08.site-entry.v1';let pending=null,blocked=true;
 const read=()=>{try{return sessionStorage.getItem(key)==='adult'}catch{return false}};
 const save=()=>{try{sessionStorage.setItem(key,'adult')}catch{}};
 async function guest(){const r=await fetch('/api/guest/session',{cache:'no-store'});if(!r.ok)throw Error('无法确认访问状态，请刷新重试。');return r.json()}
 async function ensure({staticMode=false,force=false}={}){
  if(pending)return pending;
  if(!force&&read()&&(staticMode||(await guest()).guest)){blocked=false;return}
  blocked=true;
  pending=new Promise(resolve=>{
   document.body.classList.remove('h5-conversation','mobile-menu');
   document.querySelector('#app').innerHTML=`<main class="site-entry"><section class="entry-card" aria-labelledby="entry-title"><span class="entry-brand">AM08 · AI Companion</span><select id="language-select" class="language-select" aria-label="Language" translate="no"><option value="zh-CN">简体中文</option><option value="en">English</option><option value="vi">Tiếng Việt</option><option value="ja">日本語</option><option value="ko">한국어</option></select><span class="entry-age" aria-hidden="true">18+</span><h1 id="entry-title">进入前，请确认你的年龄</h1><p>本站仅向年满 18 周岁的用户开放。</p><p>访客只能浏览普通内容。成人限定内容始终隐藏，仅向满 22 周岁、通过独立年龄核验审批并主动开启的账号开放。</p><p class="muted">此次确认仅用于进入网站，不等于成人限定内容审批。进入后无需在每次聊天前重复确认。</p><details><summary>条款与隐私摘要</summary><p>角色与对话由 AI 驱动，不代表真人。请勿提交敏感个人信息。访客聊天使用当前浏览器的安全 Cookie 保存，最多保留 30 天；可在“我的对话”删除记录。选择进入表示同意年龄要求及上述处理方式。</p></details><p class="form-error" role="alert"></p><button class="btn wide" id="entry-accept">我已满 18 岁，同意并进入</button><button class="btn secondary wide" id="entry-decline">未满 18 岁 / 离开网站</button></section></main>`;
   window.CandyI18n?.apply();
   document.querySelector('#entry-decline').onclick=()=>{try{sessionStorage.removeItem(key)}catch{}location.replace('about:blank')};
   document.querySelector('#entry-accept').onclick=async e=>{const btn=e.currentTarget;btn.disabled=true;try{if(!staticMode){const r=await fetch('/api/guest/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({adult:true})});if(!r.ok){const d=await r.json();throw Error(d.error||'无法进入，请稍后重试。')}}save();blocked=false;pending=null;resolve()}catch(err){document.querySelector('.site-entry .form-error').textContent=err.message;btn.disabled=false}};
  });return pending;
 }
 return {ensure,get blocked(){return blocked}};
})();
