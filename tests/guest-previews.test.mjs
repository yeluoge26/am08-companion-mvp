import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {readEvents} from '../openai.mjs';
test('public editorial review and isolated five-reply guest experience',async t=>{
 const data=mkdtempSync(path.join(tmpdir(),'am08-guest-'));const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));const origin=`http://127.0.0.1:${port}`;let child,logs='';
 async function start(){child=spawn(process.execPath,['--import','./tests/mock-openai.mjs','server.mjs'],{env:{...process.env,PORT:String(port),DATA_DIR:data,PUBLIC_ORIGIN:origin,OPENAI_API_KEY:'test-only',ADMIN_EMAIL:'guest-admin@example.test',ADMIN_PASSWORD:'guest-admin-password-2026'},stdio:['ignore','pipe','pipe']});child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);for(let n=0;n<100;n++){try{if((await fetch(origin+'/api/health')).ok)return}catch{}await new Promise(r=>setTimeout(r,30))}throw Error(logs)}
 async function stop(){if(child?.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
 t.after(async()=>{await stop();rmSync(data,{recursive:true,force:true})});await start();
 async function call(route,{actor,body,method=body?'POST':'GET',key,stream=false}={}){const res=await fetch(origin+route,{method,headers:{Origin:origin,'Content-Type':'application/json',...(actor?{Cookie:actor.cookie,'X-CSRF-Token':actor.csrf||'','X-Guest-CSRF':actor.csrf||''}:{}),...(key?{'Idempotency-Key':key}:{}),...(stream?{Accept:'text/event-stream'}:{})},body:body?JSON.stringify(body):undefined});if(stream&&res.headers.get('content-type')?.includes('text/event-stream'))return res;return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]}}
 const adminLogin=await call('/api/auth/login',{body:{email:'guest-admin@example.test',password:'guest-admin-password-2026'}}),admin={cookie:adminLogin.cookie,csrf:adminLogin.body.csrf};assert.equal(adminLogin.status,200);
 const chars=(await call('/api/characters')).body.characters,cid=chars[0].id,other=chars[1].id,preview='/api/admin/character-previews/'+cid;
 const turns=[{role:'user',content:'Hello'},{role:'assistant',content:'Welcome to the library'}];
 await t.test('drafts are hidden, submission required, stale review fails, edit unpublishes',async()=>{
  assert.equal((await call(preview,{method:'PUT',body:{title:'First meeting',turns,version:0}})).status,401);
  assert.equal((await call(preview,{actor:admin,method:'PUT',body:{title:'First meeting',turns,version:0}})).status,200);
  assert.equal((await call('/api/characters/'+cid+'/preview')).body.preview,null);
  assert.equal((await call(preview+'/review',{actor:admin,body:{action:'publish',version:1,reason:'skip'}})).status,409);
  assert.equal((await call(preview+'/review',{actor:admin,body:{action:'submit',version:1,reason:'Ready'}})).status,200);
  assert.equal((await call(preview+'/review',{actor:admin,body:{action:'publish',version:1,reason:'Stale'}})).status,409);
  assert.equal((await call(preview+'/review',{actor:admin,body:{action:'publish',version:2,reason:'Reviewed'}})).status,200);
  assert.equal((await call('/api/characters/'+cid+'/preview')).body.preview.turns.length,2);
  assert.equal((await call(preview,{actor:admin,method:'PUT',body:{title:'Revision',turns,version:3}})).status,200);
  assert.equal((await call('/api/characters/'+cid+'/preview')).body.preview,null);
  assert.equal((await call(preview+'/history',{actor:admin})).body.history.length,4);
 });
 await t.test('operations may edit/submit but cannot publish; reviewer may review but cannot edit',async()=>{
  const db=new DatabaseSync(path.join(data,'app.sqlite'));db.exec('PRAGMA busy_timeout=5000');db.prepare("UPDATE staff_roles SET role='operations' WHERE user_id=?").run(adminLogin.body.user.id);
  assert.equal((await call(preview+'/review',{actor:admin,body:{action:'submit',version:4,reason:'Submit'}})).status,200);
  assert.equal((await call(preview+'/review',{actor:admin,body:{action:'publish',version:5,reason:'Cannot'}})).status,403);
  db.prepare("UPDATE staff_roles SET role='reviewer' WHERE user_id=?").run(adminLogin.body.user.id);
  assert.equal((await call(preview,{actor:admin,method:'PUT',body:{title:'No',turns,version:5}})).status,403);
  assert.equal((await call(preview+'/review',{actor:admin,body:{action:'publish',version:5,reason:'Reviewed safe sample'}})).status,200);
  db.prepare("UPDATE staff_roles SET role='superadmin' WHERE user_id=?").run(adminLogin.body.user.id);db.close();
 });
 const config=(await call('/api/admin/config',{actor:admin})).body.config;assert.equal((await call('/api/admin/config',{actor:admin,method:'PUT',body:{...config,quotaEnabled:false,freeMessageLimit:100}})).status,200);
 const session=await call('/api/guest/session',{body:{adult:true}}),guest={cookie:session.cookie,csrf:session.body.csrf};assert.equal(session.status,201);
 const send=(content,key,extra={})=>call('/api/guest/characters/'+(extra.cid||cid)+'/messages',{actor:guest,body:{content},key,...extra});
 await t.test('guest namespace does not create a member or unlock private services',async()=>{
  assert.equal((await call('/api/me',{actor:guest})).body.user,null);
  for(const route of ['/api/wallet','/api/snippets','/api/admin/character-previews'])assert.equal((await call(route,{actor:guest})).status,401);
  assert.equal((await send('Hello','no-csrf',{actor:{cookie:guest.cookie}})).status,403);
  const db=new DatabaseSync(path.join(data,'app.sqlite'));db.exec('PRAGMA busy_timeout=5000');assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n,1);db.close();
 });
 await t.test('streaming, parallel request lock, replay and cross-character quota',async()=>{
  const response=await send('first','one',{stream:true});let checked=false,last;
  for await(const e of readEvents(response.body)){last=e;if(e.delta&&!checked){assert.equal((await send('concurrent','parallel',{cid:other})).status,409);checked=true}}
  assert.equal(last.access.used,1);assert.ok(checked);
  const replay=await send('first','one');assert.equal(replay.body.duplicate,true);assert.equal(replay.body.access.used,1);
  assert.equal((await send('changed','one')).status,409);
  const b=await call('/api/guest/session',{body:{adult:true}}),otherGuest={cookie:b.cookie,csrf:b.body.csrf};assert.equal((await call('/api/guest/characters/'+cid,{actor:otherGuest})).body.messages.length,0);
 });
 await t.test('failed and interrupted replies never consume the five free replies',async()=>{
  const failed=await send('FAIL_ONCE','failed');assert.ok(failed.body.replyError);assert.equal(failed.body.access.used,1);
  const interrupted=await send('INTERRUPTED','interrupted',{stream:true});let last;for await(const e of readEvents(interrupted.body))last=e;assert.ok(last.replyError);assert.equal(last.access.used,1);
 });
 await t.test('output moderation shares rules, logs hits and does not use guest quota',async()=>{
  const rule=await call('/api/admin/safety/rules',{actor:admin,body:{label:'Guest test output',kind:'keyword',mode:'contains',value:'流式测试',enabled:true,scope:'output',reason:'test'}});assert.equal(rule.status,201);
  const blocked=await send('blocked output','blocked');assert.equal(blocked.body.replyReplaced,true);assert.equal(blocked.body.access.used,1);
  const r=rule.body.rule;assert.equal((await call('/api/admin/safety/rules/'+r.id,{actor:admin,method:'PUT',body:{...r,enabled:false,reason:'clear test'}})).status,200);
  assert.ok((await call('/api/admin/safety/hits',{actor:admin})).body.hits.some(h=>h.direction==='output'));
 });
 await t.test('five successful replies across roles, refresh/restart persist limit',async()=>{
  for(let n=2;n<=5;n++){const r=await send('reply '+n,'key'+n,{cid:n%2?cid:other});assert.equal(r.body.access.used,n)}
  assert.equal((await send('six','six')).status,402);
  await stop();await start();assert.equal((await call('/api/guest/session',{actor:guest})).body.access.remaining,0);assert.equal((await send('six again','six-again',{cid:other})).status,402);
 });
 await t.test('guest conversation list is private and deletion does not reset quota',async()=>{
  assert.equal((await call('/api/guest/conversations')).body.conversations.length,0);
  const list=(await call('/api/guest/conversations',{actor:guest})).body;assert.equal(list.conversations.length,2);assert.equal(list.access.remaining,0);
  assert.equal((await call('/api/guest/characters/'+other,{actor:guest,method:'DELETE',body:{}})).status,200);
  assert.equal((await call('/api/guest/conversations',{actor:guest})).body.conversations.length,1);
  assert.equal((await call('/api/guest/session',{actor:guest})).body.access.remaining,0);
 });
 await t.test('comments require membership, remain private pending approval, support reports and deletion',async()=>{
  const signup=await call('/api/auth/register',{body:{name:'Comment author',email:'comment@example.test',password:'comment-test-password-2026',adult:true}});assert.equal(signup.status,201);const author={cookie:signup.cookie,csrf:signup.body.csrf};
  const path='/api/characters/'+other+'/comments';assert.equal((await call(path,{actor:guest,body:{content:'Guest post'}})).status,401);
  const posted=await call(path,{actor:author,key:'comment-one',body:{content:'The voice and setting make this character distinctive.'}});assert.equal(posted.status,201);const key=posted.body.comment.id;
  assert.equal((await call(path)).body.comments.length,0);assert.equal((await call(path)).body.mine.length,0);assert.equal((await call(path,{actor:author})).body.mine.length,1);
  assert.equal((await call(path,{actor:author,key:'comment-one',body:{content:'The voice and setting make this character distinctive.'}})).body.comment.id,key);
  assert.equal((await call('/api/admin/comments/'+key,{actor:author,method:'PATCH',body:{status:'published',version:1,reason:'Bypass'}})).status,403);
  assert.equal((await call('/api/admin/comments/'+key,{actor:admin,method:'PATCH',body:{status:'published',version:1,reason:'Reviewed appropriate feedback'}})).status,200);
  assert.equal((await call('/api/admin/comments/'+key,{actor:admin,method:'PATCH',body:{status:'rejected',version:1,reason:'Stale'}})).status,409);
  const published=(await call(path)).body.comments;assert.equal(published.length,1);assert.equal(published[0].user_id,undefined);assert.equal(published[0].email,undefined);
  const report=await call('/api/reports',{actor:author,key:'report-comment',body:{target_type:'comment',target_id:key,reason:'Please review this public comment'}});assert.equal(report.status,201,JSON.stringify(report.body));
  const rid=report.body.report?.id||report.body.id;const detail=(await call('/api/admin/reports/'+rid,{actor:admin})).body;const r=detail.report||detail;
  assert.equal((await call('/api/admin/reports/'+rid+'/resolve',{actor:admin,body:{status:'resolved',action:'hide',version:r.version,resolution:'Hide for test'}})).status,200);
  assert.equal((await call(path)).body.comments.length,0);
  assert.equal((await call('/api/comments/'+key,{actor:admin,method:'DELETE',body:{}})).status,404);
  assert.equal((await call('/api/comments/'+key,{actor:author,method:'DELETE',body:{}})).status,200);
  assert.equal((await call('/api/admin/comments/'+key,{actor:admin,method:'PATCH',body:{status:'published',version:3,reason:'Cannot restore deleted'}})).status,409);
  assert.equal((await call('/api/admin/comments/'+key+'/history',{actor:admin})).body.history.length,1);
 });
 await t.test('adult or archived characters hide both previews and guest access',async()=>{
  const rating=await call('/api/admin/content-ratings/'+cid,{actor:admin,method:'PATCH',body:{rating:'adult',version:0,reason:'test gating',evidence:{kind:'text',reference:'qa-fixture#review',description:'Synthetic test classification evidence',confirmedExplicit:true}}});assert.equal(rating.status,200);
  assert.equal((await call('/api/characters/'+cid+'/preview')).status,404);assert.equal((await call('/api/guest/characters/'+cid,{actor:guest})).status,404);
 });
});
