import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createDigitalHuman} from '../digital-human.mjs';
function fixture(t){
 const db=new DatabaseSync(':memory:');db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE users(id TEXT PRIMARY KEY);INSERT INTO users VALUES('a'),('b');
 CREATE TABLE conversations(id TEXT PRIMARY KEY,user_id TEXT,character_id TEXT);INSERT INTO conversations VALUES('ca','a','char'),('cb','b','char');
 CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,role TEXT,content TEXT);INSERT INTO messages VALUES('ma','ca','assistant','Reviewed reply'),('mb','cb','assistant','Private reply'),('user','ca','user','Unreviewed');
 CREATE TABLE chat_runs(assistant_id TEXT,status TEXT);INSERT INTO chat_runs VALUES('ma','completed'),('mb','completed');`);
 const requests=[],state={active:false,blocked:false,failStop:false,waitStart:null};let count=0;
 const api=createDigitalHuman({db,id:()=>String(++count),now:()=>new Date().toISOString(),fail:(status,message)=>{throw Object.assign(Error(message),{status})},audit(){},limit(){},operations:{access:()=>({allowed:true})},visibleCharacter:()=>({id:'char',image:'assets/test.jpg'}),community:{blocked:()=>state.blocked},origin:'https://am08.one',env:{DIGITAL_HUMAN_ENABLED:'true',DIGITAL_HUMAN_URL:'http://127.0.0.1:8796',DIGITAL_HUMAN_AUTH:'test-only'},fetchImpl:async(url,options)=>{
  const path=new URL(url).pathname;requests.push({path,body:options.body});
  if(path==='/api/live/status')return Response.json({active:state.active,speaking:false,live_id:'owned-room',transcripts:state.transcripts||[]});
  if(path==='/api/live/start'){if(state.waitStart)await state.waitStart;state.active=true;return Response.json({live_id:'owned-room',avatar_binding:{image_uri:state.wrongImage?'https://wrong.example/image.jpg':JSON.parse(options.body).image_uri,provider:'vidu'},rtc:{provider:'trtc',channel_id:'room',token:'temporary'}})}
  if(path==='/api/live/stop'){if(state.failStop)return Response.json({}, {status:502});state.active=false;return Response.json({})}
  if(path==='/api/say'&&state.waitSay)await state.waitSay;
  if(path==='/api/call/transcribe')return Response.json({text:'Recognized speech'});
  return Response.json({accepted:true});
 }});
 t.after(()=>{api.close();db.close()});return {api,db,state,requests};
}
test('digital calls enforce ownership, consent, a single slot and approved playback',async t=>{
 const {api,state,requests}=fixture(t);
 await assert.rejects(api.start({id:'a'},'cb',{consent:true}),e=>e.status===404);
 await assert.rejects(api.start({id:'a'},'ca',{}),e=>e.status===400);
 const c=await api.start({id:'a'},'ca',{consent:true});
 await assert.rejects(api.start({id:'b'},'cb',{consent:true}),e=>e.status===409);
 await assert.rejects(api.action({id:'b'},c.id,'status',{}),e=>e.status===404);
 await assert.rejects(api.action({id:'a'},c.id,'speak',{messageId:'mb'}),e=>e.status===404);
 await assert.rejects(api.action({id:'a'},c.id,'speak',{messageId:'user'}),e=>e.status===404);
 state.blocked=true;await assert.rejects(api.action({id:'a'},c.id,'speak',{messageId:'ma'}),e=>e.status===404);state.blocked=false;
 await api.action({id:'a'},c.id,'speak',{messageId:'ma'});assert.equal((await api.action({id:'a'},c.id,'speak',{messageId:'ma'})).duplicate,true);
 assert.equal(requests.filter(x=>x.path==='/api/say').length,1);
 state.transcripts=[{role:'sys',ts:Date.now()/1000+1,text:'开口失败: private provider details'}];
 const status=await api.action({id:'a'},c.id,'status',{});assert.equal(status.speechFailed,true);assert.equal(JSON.stringify(status).includes('private'),false);
 await assert.rejects(api.action({id:'a'},c.id,'transcribe',{audio:'abc',mime:'video/mp4'}),e=>e.status===415);
 assert.equal((await api.action({id:'a'},c.id,'transcribe',{audio:'YWJj',mime:'audio/webm'})).text,'Recognized speech');
 await api.action({id:'a'},c.id,'stop',{});assert.equal(state.active,false);
 await assert.rejects(api.action({id:'a'},c.id,'speak',{messageId:'ma'}),e=>e.status===409);
});
test('cancel while connecting cannot release the slot before late startup is stopped',async t=>{
 const {api,state,db}=fixture(t);let resolve;state.waitStart=new Promise(r=>resolve=r);
 const pending=api.start({id:'a'},'ca',{consent:true});await new Promise(r=>setImmediate(r));
 const cid=db.prepare('SELECT id FROM avatar_calls').get().id;assert.equal((await api.action({id:'a'},cid,'stop',{})).stopping,true);
 await assert.rejects(api.start({id:'b'},'cb',{consent:true}),e=>e.status===409);
 resolve();await assert.rejects(pending,e=>e.status===409);assert.equal(state.active,false);assert.equal(api.hasActive('a'),false);
});
test('failed hangup keeps the slot locked; abandoned calls are reclaimed',async t=>{
 const {api,state,db}=fixture(t);const c=await api.start({id:'a'},'ca',{consent:true});
 state.failStop=true;await assert.rejects(api.action({id:'a'},c.id,'stop',{}),e=>e.status===502);assert.equal(api.hasActive('a'),true);
 state.failStop=false;await api.maintenance();assert.equal(api.hasActive('a'),false);
 const next=await api.start({id:'b'},'cb',{consent:true});db.prepare('UPDATE avatar_calls SET heartbeat=? WHERE id=?').run('2000-01-01T00:00:00Z',next.id);
 await api.maintenance();assert.equal(state.active,false);
});

test('hangup holds the slot until pending speech completes',async t=>{
 const {api,state,requests}=fixture(t);const c=await api.start({id:'a'},'ca',{consent:true});
 let release;state.waitSay=new Promise(r=>release=r);
 const speech=api.action({id:'a'},c.id,'speak',{messageId:'ma'});await new Promise(r=>setImmediate(r));
 const hangup=api.action({id:'a'},c.id,'stop',{});
 await assert.rejects(api.start({id:'b'},'cb',{consent:true}),e=>e.status===409);
 assert.equal(requests.filter(r=>r.path==='/api/live/stop').length,0);
 release();await speech;await hangup;assert.equal(state.active,false);
 assert.equal(requests.at(-1).path,'/api/live/stop');
});

test('wrong renderer source-image binding stops startup',async t=>{const {api,state}=fixture(t);state.wrongImage=true;await assert.rejects(api.start({id:'a'},'ca',{consent:true}),e=>e.status===502);assert.equal(state.active,false);assert.equal(api.hasActive('a'),false)});
