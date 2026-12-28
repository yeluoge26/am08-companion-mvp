(() => {
'use strict';
// Exact UI phrases only. User-authored content is explicitly marked translate="no".
const zh=window.am08Zh??={};
const available=['zh-CN','en','vi','ja','ko'];
const preferred=(window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||window.navigator?.language||'').split('-')[0];
let language=['vi','ja','ko'].includes(preferred)?preferred:'zh-CN';
try { language=localStorage.getItem('candy-language')||language; } catch {}
if(!available.includes(language))language='zh-CN';
function syncLocale(){try{document.cookie='am08_locale='+language+'; Path=/; SameSite=Lax; Max-Age=31536000'+(window.location?.protocol==='https:'?'; Secure':'')}catch{}}
syncLocale();
const creativeEnglish=window.am08En??={};
const system=window.AM08System||{};
const templates=Object.entries(system).filter(([key])=>key.includes('{0}')).map(([key,labels])=>{
 const literal=part=>part.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&');
 return [new RegExp('^'+key.split(/\{\d+\}/).map(literal).join('(\\d+(?:\\.\\d+)?)')+'$'),labels];
});
function t(text) {
 const token=text.trim();
 const level=token.match(/^Lv\.([1-5]) · Relationship prompt$/);
 if(level)return 'Lv.'+level[1]+' · '+({'zh-CN':'关系提示词',en:'Relationship prompt',vi:'Lời nhắc quan hệ',ja:'関係性プロンプト',ko:'관계 프롬프트'})[language];
 if(Object.hasOwn(system,token))return text.replace(token,()=>system[token][language]);
 if(/\d/.test(token)&&/[一-龥]/.test(token)){
  for(const [pattern,labels] of templates){
   const match=pattern.exec(token);
   if(match)return text.replace(token,()=>labels[language].replace(/\{(\d+)\}/g,(_,i)=>match[Number(i)+1]));
  }
 }

 if(language==='en'){
  const k=text.trim(),dict=window.AM08Locales?.en||{};
  const value=Object.hasOwn(creativeEnglish,k)?creativeEnglish[k]:Object.hasOwn(dict,k)?dict[k]:null;
  return value?text.replace(k,()=>value):text.replace(/^(\d+) 岁$/,'$1 years');
 }
 const key=text.trim();
 const pack=window.AM08Locales?.[language];
 if(pack){
  const free=key.match(/^(\d+) \/ (\d+) free replies remaining$/);
  const age=key.match(/^(\d+) (?:years|岁)$/);
  const value=free?({vi:'Lượt trả lời miễn phí còn lại',ja:'残りの無料返信',ko:'남은 무료 답변'})[language]+' '+free[1]+' / '+free[2]:
   age?age[1]+({vi:' tuổi',ja:'歳',ko:'세'})[language]:Object.hasOwn(pack,key)?pack[key]:null;
  return value?text.replace(key,()=>value):text;
 }
 let translated=zh[key];
 if(!translated){
  const rules=[[/^(\d+) years$/,(_,n)=>`${n} 岁`],[/^Banner (\d+)$/,(_,n)=>`横幅 ${n}`],[/^Choose (.+) portrait$/,(_,n)=>`选择 ${n} 的头像`],[/^(Realistic|Anime) character style$/,(_,s)=>`${zh[s]}角色风格`],[/^(\d+) public preview videos · assets served locally$/,(_,n)=>`${n} 个公开预览视频 · 本地素材`],[/^Access until (.+)$/,(_,d)=>`有效期至 ${d}`],[/^(monthly|quarterly|annual) · (active|cancelled)$/,(_,p,s)=>`${zh[p]} · ${zh[s]}`],[/^([^·]+) total · (\d+) tokens$/,(_,v,n)=>`合计 ${v} · ${n} 额度`],[/^(12 Months|3 Months|1 Month) · (.+) total · (\d+) tokens$/,(_,p,v,n)=>`${zh[p]} · 合计 ${v} · ${n} 额度`]];
  rules.unshift([/^(\d+) records · (\d+) \/ (\d+)$/,(_,n,p,t)=>`${n} 条记录 · 第 ${p} / ${t} 页`],[/^(\d+) (month|week) · (\d+) tokens$/,(_,n,u,t)=>`${n} ${zh[u]} · ${t} 代币`],[/^(\d+) \/ (\d+) free replies remaining$/,(_,a,b)=>`剩余 ${a} / ${b} 次免费回复`],[/^Character preview (\d+)$/,(_,n)=>`角色预览 ${n}`],[/^total · (\d+) tokens$/,(_,n)=>`合计 · ${n} 额度`],[/^· (\d+) tokens$/,(_,n)=>`· ${n} 额度`],[/^(12 Months|3 Months|1 Month) ·$/,(_,p)=>`${zh[p]} ·`]);
  for(const [re,fn] of rules)if(re.test(key)){translated=key.replace(re,fn);break;}
 }
 return translated?text.replace(key,translated):text;
}
const originals=new WeakMap(), attributes=new WeakMap();
function apply(root=document.body){
 if(!root)return;
 const blocked=el=>el?.closest('script,style,textarea,[translate="no"]');
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 let node;while((node=walker.nextNode())){
  if(blocked(node.parentElement))continue;
  const last=originals.get(node),source=last&&node.nodeValue===last.output?last.source:node.nodeValue;
  // Option values must stay canonical even when their displayed labels change.
  if(node.parentElement?.tagName==='OPTION'&&!node.parentElement.hasAttribute('value'))node.parentElement.value=node.parentElement.textContent;
  const output=t(source);originals.set(node,{source,output});if(node.nodeValue!==output)node.nodeValue=output;
 }
 for(const el of root.querySelectorAll('[placeholder],[aria-label],[title],[alt]')){
  if(el.closest('script,style,[translate="no"]'))continue;
  const saved=attributes.get(el)||{};
  for(const attr of ['placeholder','aria-label','title','alt'])if(el.hasAttribute(attr)){
   const value=el.getAttribute(attr),old=saved[attr],source=old&&value===old.output?old.source:value,output=t(source);
   saved[attr]={source,output};if(value!==output)el.setAttribute(attr,output);
  }
  attributes.set(el,saved);
 }
 for(const el of root.querySelectorAll('[data-locale-date]')){
  const d=new Date(el.dataset.localeDate);el.textContent=el.dataset.dateKind==='time'?d.toLocaleTimeString(language,{hour:'2-digit',minute:'2-digit'}):el.dataset.dateKind==='datetime'?d.toLocaleString(language):d.toLocaleDateString(language);
 }
 for(const el of root.querySelectorAll('[data-locale-money]'))el.textContent=new Intl.NumberFormat(language,{style:'currency',currency:el.dataset.currency||'USD'}).format(Number(el.dataset.localeMoney)/(10**new Intl.NumberFormat('en',{style:'currency',currency:el.dataset.currency||'USD'}).resolvedOptions().maximumFractionDigits));
 document.documentElement.lang=language;
 document.title=document.body.classList.contains('admin-app')?(language==='zh-CN'?'AM08 — 运营后台':'AM08 — Administration'):(language==='zh-CN'?'AM08 — AI 伙伴':'AM08 — Companion');
 if(['vi','ja','ko'].includes(language))document.title='AM08 — '+(document.body.classList.contains('admin-app')?{vi:'Quản trị',ja:'管理画面',ko:'관리자'}:{vi:'Bạn đồng hành AI',ja:'AIパートナー',ko:'AI 친구'})[language];
 const select=document.getElementById('language-select');if(select)select.value=language;
}
const observer=new MutationObserver(()=>{observer.disconnect();apply();observe()});
function observe(){observer.observe(document.body,{subtree:true,childList:true,characterData:true})}
const pendingPacks=new Map();
function loadPack(lang){
 const url=window.AM08LanguageFiles?.[lang];
 if(!url||window.AM08Locales?.[lang])return null;
 if(!pendingPacks.has(lang)){
  const task=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=url;script.onload=resolve;script.onerror=reject;
   document.head.append(script);
  }).finally(()=>pendingPacks.delete(lang));
  pendingPacks.set(lang,task);
 }
 return pendingPacks.get(lang);
}
let switchId=0;
function activate(value,notify){
 language=value;syncLocale();
 if(notify)try{localStorage.setItem('candy-language',value)}catch{}
 observer.disconnect();apply();observe();
 if(notify)window.dispatchEvent(new Event('am08-language'));
}
const ready=loadPack(language)?.then(()=>activate(language,false),()=>activate('zh-CN',false));
window.CandyI18n={t,apply,ready,get locale(){return language},async setLanguage(value){
 if(!available.includes(value))return;
 const id=++switchId,task=loadPack(value);
 if(task)try{await task}catch{if(id===switchId)apply();return}
 if(id===switchId)activate(value,true);
}};
document.addEventListener('change',e=>{if(e.target.id==='language-select')window.CandyI18n.setLanguage(e.target.value)});
apply();observe();
})();
