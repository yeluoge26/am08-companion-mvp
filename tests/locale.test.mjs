import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {loadTranslations,requestLocale,withLocale,translated,fieldName} from '../locale.mjs';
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
