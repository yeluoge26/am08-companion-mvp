import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHmac} from 'node:crypto';
import net from 'node:net';

test('Age approval and restricted-content access boundaries',async t=>{
 const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),data=mkdtempSync(path.join(tmpdir(),'candy-mvp-test-'));
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const origin=`http://127.0.0.1:${port}`,secret='test-webhook-secret-32-characters';
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),DATA_DIR:data,PUBLIC_ORIGIN:origin,ADMIN_EMAIL:'admin@example.test',ADMIN_PASSWORD:'test-admin-password-2026',BILLING_WEBHOOK_SECRET:secret,ALLOW_MANUAL_SETTLEMENT:'true',MAIL_MODE:'outbox'},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 t.after(async()=>{child.kill();await new Promise(r=>{if(child.exitCode!==null)r();else child.once('exit',r)});rmSync(data,{recursive:true,force:true})});
 for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/health')).ok)break}catch{}await new Promise(r=>setTimeout(r,50));if(i===99)throw Error(logs)}
 async function call(url,{actor,method='GET',body,headers={}}={}){const r=await fetch(origin+url,{method,headers:{Origin:origin,'Content-Type':'application/json',...(actor?{Cookie:actor.cookie,'X-CSRF-Token':actor.csrf}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});let b;try{b=await r.json()}catch{b=null}return {status:r.status,body:b,cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers}}
 async function signup(name){const r=await call('/api/auth/register',{method:'POST',body:{name,email:name+'@example.test',password:'a-test-password-2026',adult:true,role:'admin'}});assert.equal(r.status,201,JSON.stringify(r.body));return {cookie:r.cookie,csrf:r.body.csrf,user:r.body.user}}
 const a=await signup('age-alice'),b=await signup('age-bob');
 const login=await call('/api/auth/admin-login',{method:'POST',headers:{'X-Admin-Context':'1'},body:{email:'admin@example.test',password:'test-admin-password-2026'}});
 const admin={cookie:login.cookie,csrf:login.body.csrf},headers={'X-Admin-Context':'1'};
 const chars=(await call('/api/characters')).body.characters,c=chars[0],image='/'+c.image.replace(/^\//,'');
 const conv=(await call('/api/conversations',{actor:a,method:'POST',body:{characterId:c.id}})).body.conversation;
 await call('/api/conversations/'+conv.id+'/messages',{actor:a,method:'POST',body:{content:'Private role history'}});
 await call('/api/favorites/'+c.id,{actor:a,method:'PUT',body:{}});
 await t.test('only reviewers may classify; direct media and bootstrap are protected',async()=>{
  assert.equal((await call('/api/admin/content-ratings/'+c.id,{actor:a,method:'PATCH',body:{rating:'adult',version:0,reason:'test'}})).status,403);
  assert.equal((await call('/api/admin/content-ratings/'+c.id,{actor:admin,headers,method:'PATCH',body:{rating:'adult',version:0,reason:'Source flag alone'}})).status,400);
  assert.equal((await call('/api/admin/content-ratings/'+c.id,{actor:admin,headers,method:'PATCH',body:{rating:'adult',version:0,reason:'Verified adult-only fixture',evidence:{kind:'text',reference:'qa-fixture#review',description:'Synthetic test classification evidence',confirmedExplicit:true}}})).status,200);
  assert.ok(!(await call('/api/characters')).body.characters.some(x=>x.id===c.id));
  assert.equal((await call('/api/characters/'+c.id,{actor:a})).status,404);
  for(const url of [image,'/private-media/'+c.id+'/image'])for(const method of ['GET','HEAD'])assert.equal((await fetch(origin+url,{method,headers:{Cookie:a.cookie,Range:'bytes=0-20'}})).status,404);
  const bootstrap=await(await fetch(origin+'/data.js')).text();assert.ok(!JSON.parse(bootstrap.split('=').slice(1).join('=').trim().replace(/;$/,'')).characters.some(x=>x.id===c.id));
  assert.ok(!(await call('/catalog.json')).body.some(x=>x.id===c.id));
 });
 await t.test('old favorites, conversations, memory, exports and calls cannot bypass restrictions',async()=>{
  assert.ok(!(await call('/api/favorites',{actor:a})).body.characters.some(x=>x.id===c.id));
  assert.ok(!(await call('/api/conversations',{actor:a})).body.conversations.some(x=>x.id===conv.id));
  for(const suffix of ['', '/messages'])assert.equal((await call('/api/conversations/'+conv.id+suffix,{actor:a})).status,404);
  for(const suffix of ['memory','relationship'])assert.equal((await call('/api/characters/'+c.id+'/'+suffix,{actor:a})).status,404);
  const exported=(await call('/api/me/export',{actor:a})).body;assert.ok(!exported.messages.some(x=>x.conversation_id===conv.id));
 });
 await t.test('birthday and checkbox never approve access; exact 22nd birthday qualifies to request',async()=>{
  const today=new Date(),dob=new Date(Date.UTC(today.getUTCFullYear()-22,today.getUTCMonth(),today.getUTCDate())).toISOString().slice(0,10);
  const tomorrow=new Date(Date.parse(dob)+86400000).toISOString().slice(0,10);
  assert.equal((await call('/api/me/age-access',{actor:a,method:'POST',body:{birthDate:tomorrow,version:0,consent:true}})).status,403);
  const r=await call('/api/me/age-access',{actor:a,method:'POST',body:{birthDate:dob,version:0,consent:true,status:'approved'}});assert.equal(r.status,201);assert.equal(r.body.allowed,false);
  assert.equal((await call('/api/me/age-access',{actor:a,method:'PATCH',body:{version:1,enabled:true}})).status,403);
  const decision={status:'approved',version:1,verifiedBirthDate:dob,method:'manual_document',reference:'qa-proof-1',reason:'Verified fixture',verified:true};
  assert.equal((await call('/api/admin/age-access/'+a.user.id,{actor:admin,headers,method:'PATCH',body:{...decision,verified:false}})).status,400);
  assert.equal((await call('/api/admin/age-access/'+a.user.id,{actor:admin,headers,method:'PATCH',body:decision})).status,200);
  assert.equal((await call('/api/characters/'+c.id,{actor:a})).status,404,'approval alone does not opt in');
  assert.equal((await call('/api/me/age-access',{actor:a,method:'PATCH',body:{version:2,enabled:true}})).status,200);
  const role=await call('/api/characters/'+c.id,{actor:a});assert.equal(role.status,200);assert.equal(role.body.character.image,'/private-media/'+c.id+'/image');
  const media=await fetch(origin+role.body.character.image,{headers:{Cookie:a.cookie,Range:'bytes=0-20'}});assert.equal(media.status,206);assert.match(media.headers.get('cache-control'),/no-store/);await media.arrayBuffer();
  assert.equal((await fetch(origin+image,{headers:{Cookie:a.cookie}})).status,404,'old public URL remains blocked');
  assert.equal((await call('/api/characters/'+c.id,{actor:b})).status,404);
 });
 await t.test('revocation immediately hides history and media; stale approvals cannot overwrite it',async()=>{
  const r=await call('/api/admin/age-access/'+a.user.id,{actor:admin,headers,method:'PATCH',body:{status:'revoked',version:3,reason:'QA revocation'}});assert.equal(r.status,200);
  assert.equal((await call('/api/conversations/'+conv.id,{actor:a})).status,404);
  assert.equal((await fetch(origin+'/private-media/'+c.id+'/image',{headers:{Cookie:a.cookie}})).status,404);
  assert.equal((await call('/api/admin/age-access/'+a.user.id,{actor:admin,headers,method:'PATCH',body:{status:'approved',version:3,reason:'stale'}})).status,409);
 });
});
