import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {roleTranslation,loadTranslations,documentLocale,requestLocale,withLocale,translated,fieldName} from '../locale.mjs';
import {generateReply,updateMemory,generateScene} from '../ai-provider.mjs';

test('validated locale, isolation, exact-source fallback and all three provider requests',async t=>{
 assert.equal(requestLocale({headers:{cookie:'id=1; am08_locale=ja-JP'}}),'ja');
 assert.equal(requestLocale({headers:{cookie:'am08_locale=../'}}),'zh-CN');
 const dir=mkdtempSync(join(tmpdir(),'am08-lang-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=createHash('sha256').update('角色').digest('hex');
 const locales={vi:{[key]:'Nhân vật'},ko:{[key]:'캐릭터'},ja:{[key]:'人物'}};
 writeFileSync(join(dir,'prompt-locales.json'),JSON.stringify({version:1,locales}));
 loadTranslations(dir);
 await Promise.all(Object.entries(locales).map(([lang,pack])=>withLocale(lang,async()=>{
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(translated('角色'),pack[key]);
  assert.equal(translated('修改角色'),'修改角色');
  assert.notEqual(fieldName('speech'),'speech');
  const payloads=[];
  const fetchImpl=async(_,req)=>{
   const body=JSON.parse(req.body);
   payloads.push(body);
   const text=JSON.stringify({summary:'ok',title:'test',prompt:'ok'});
   return Response.json({output:[{type:'message',content:[{type:'output_text',text}]}]});
  };
  await generateReply({name:'A',settings:{prompt:translated('角色')}},[{role:'user',content:'原始消息'}],{fetchImpl,config:{systemPrompt:'角色'}});
  await updateMemory('','原始消息',{fetchImpl});
  await generateScene({character:{},recentDialogue:[]},{fetchImpl});
  assert.equal(payloads.length,3);
  assert.equal(payloads[0].input[0].content,'原始消息');
  assert.ok(payloads[0].instructions.includes(pack[key]));
  for(const {instructions} of payloads){
   assert.match(instructions,{vi:/[ạệưứ]/,ja:/[ぁ-ん]/,ko:/[가-힣]/}[lang]);
   assert.ok(!instructions.includes('角色'));
  }
  assert.match(payloads[1].instructions,/summary/);
  assert.match(payloads[2].instructions,/prompt/);
 })));
 assert.equal(translated('角色'),'角色');
});

test('orientation filters have distinct reviewed labels in each locale',async()=>{
 const window={};
 const {runInNewContext}=await import('node:vm');
 const {readFileSync}=await import('node:fs');
 runInNewContext(readFileSync(new URL('../public/locales.js',import.meta.url),'utf8'),{window});
 for(const [lang,labels] of Object.entries({
  vi:['Dị tính','Đồng tính nam','Đồng tính nữ','Song tính','Toàn tính','Vô tính'],
  ja:['異性愛','ゲイ','レズビアン','バイセクシュアル','パンセクシュアル','アセクシュアル'],
  ko:['이성애','게이','레즈비언','양성애','범성애','무성애']
 })){
  const dict=window.AM08Locales[lang];
  assert.deepEqual(['异性恋','男同性恋','女同性恋','双性恋','泛性恋','无性恋'].map(k=>dict[k]),labels);
  assert.equal(dict.Heterosexual,labels[0]);
 }
});

test('scoped catalog matches only the same role, exact field and unchanged source',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'am08-catalog-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const hash=s=>createHash('sha256').update(s).digest('hex');
 const source='同一句话';
 const locales={};
 for(const lang of ['en','vi','ja','ko']){
  locales[lang]={[hash(source)]:'legacy'};
  for(const id of ['roleA','roleB']){
   for(const field of ['greeting','description','background','shortPersonality','personality','speech','prompt','level1','level2','level3','level4','level5']){
    locales[lang][hash(JSON.stringify([id,field,source]))]=[lang,id,field].join('/');
   }
  }
 }
 writeFileSync(join(dir,'prompt-locales.json'),JSON.stringify({version:1,scopedIds:['roleA','roleB'],locales}));
 loadTranslations(dir);
 for(const lang of Object.keys(locales))withLocale(lang,()=>{
  for(const id of ['roleA','roleB']){
   for(const key of ['greeting','description','background','shortPersonality','personality','speech','prompt','level1','level2','level3','level4','level5']){
    assert.equal(roleTranslation(id,key,source),[lang,id,key].join('/'));
    assert.equal(roleTranslation(id,key,source+'!'),source+'!');
   }
  }
  assert.equal(roleTranslation('roleA','other',source),source);
  assert.equal(roleTranslation('legacy','description',source),'legacy');
 });
 assert.equal(roleTranslation('roleA','greeting',source),source);
});

test('system text preserves numeric values and matches complete system messages only',async()=>{
 const {runInNewContext}=await import('node:vm');
 const {readFileSync}=await import('node:fs');
 const window={dispatchEvent(){}},document={addEventListener(){}};
 const context={window,document,Event,MutationObserver:class{observe(){} disconnect(){}}};
 for(const name of ['locales','i18n'])runInNewContext(readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8'),context);
 const ui=window.CandyI18n;
 for(const lang of ['zh-CN','en','vi','ja','ko']){
  ui.setLanguage(lang);
  for(const [source,labels] of Object.entries(window.AM08System)){
   const fill=text=>text.replace(/\{(\d+)\}/g,(_,n)=>String(11+Number(n)));
   assert.ok(labels[lang]?.trim(),source);
   assert.equal(ui.t(fill(source)),fill(labels[lang]),source);
   if(['vi','en','ko'].includes(lang))assert.doesNotMatch(labels[lang],/\p{Script=Han}/u);
  }
  assert.equal(ui.t('My note: 剩余 2 / 5 次成功回复 ·'),'My note: 剩余 2 / 5 次成功回复 ·');
  assert.match(ui.t('视频 2.5 积分/秒 · 接通后计费'),/2\.5/);
 }
});
test('English system safety reply and Telegram labels do not fall back to Chinese',async()=>{
 const {safetyReply,choose}=await import('../locale.mjs');
 withLocale('en',()=>{
  assert.equal(choose('菜单','Menu','メニュー','메뉴','Menu'),'Menu');
  assert.doesNotMatch(safetyReply('这部分内容不适合继续，我们换个安全的话题吧。'),/\p{Script=Han}/u);
 });
});

test('entry language follows the primary browser locale only on first visit',()=>{
 for(const [header,expected] of [['ja-JP,en;q=0.8','ja'],['KO','ko'],['vi-VN','vi'],['en-US,ja','zh-CN']]){
  const headers={'accept-language':header};
  assert.equal(documentLocale({headers}),expected);
  assert.equal(requestLocale({headers}),'zh-CN');
  headers.cookie='other=1; am08_locale=en';
  assert.equal(documentLocale({headers}),'en');
  headers['x-am08-locale']='vi';
  assert.equal(documentLocale({headers}),'vi');
 }
});

test('entry preloads only the selected pack and pins the bootstrap script',async()=>{
 const {webBundles}=await import('../web-bundles.mjs');
 const {fileURLToPath}=await import('node:url');
 const web=webBundles(fileURLToPath(new URL('../public/',import.meta.url)));
 const packs=new Set();
 for(const lang of ['vi','ja','ko']){
  const html=web.entry(lang,'<template id="guest-square"></template>');
  const early=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.equal(web.earlyHash,"'sha256-"+createHash('sha256').update(early).digest('base64')+"'");
  assert.ok(html.indexOf('guest-square')<html.indexOf('<script>'));
  const scripts=[...html.matchAll(/rel="preload" as="script" href="([^"]+)"/g)];
  assert.equal(scripts.length,1);
  packs.add(scripts[0][1]);
  assert.ok(!web.html.includes(early));
  const first=web.firstVisit(lang,'<template id="guest-square">test</template>');
  assert.ok(first.html.includes('<style>'));
  assert.ok(!first.html.includes('<script defer src='));
  const inline=[...first.html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(inline.length,2);
  for(const [index,match] of inline.entries()){
   assert.equal([web.earlyHash,first.hash][index],"'sha256-"+createHash('sha256').update(match[1]).digest('base64')+"'");
   assert.doesNotThrow(()=>new Function(match[1]));
  }
  assert.equal(first.hash,web.firstVisit(lang,'<template>other</template>').hash);
  assert.ok(!first.html.includes('const creativeEnglish={'));
  assert.ok(!first.html.includes('const zh = Object.fromEntries'));
 }
 assert.equal(packs.size,3);
});
