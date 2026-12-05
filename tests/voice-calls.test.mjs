import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createVoiceCalls} from '../voice-calls.mjs';
function fixture(t){
 const db=new DatabaseSync(':memory:');db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE users(id TEXT PRIMARY KEY);INSERT INTO users VALUES('a'),('b');
 CREATE TABLE conversations(id TEXT PRIMARY KEY,user_id TEXT,character_id TEXT);INSERT INTO conversations VALUES('ca','a','char'),('cb','b','char');
 CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,role TEXT,content TEXT);INSERT INTO messages VALUES('ma','ca','assistant','Reviewed reply'),('mb','cb','assistant','Private reply'),('user','ca','user','Unreviewed');
 CREATE TABLE chat_runs(assistant_id TEXT,status TEXT);INSERT INTO chat_runs VALUES('ma','completed'),('mb','completed');`);
 const requests=[],state={active:false,blocked:false,failStop:false,waitStart:null};let count=0;
 const api=createVoiceCalls({db,id:()=>String(++count),now:()=>new Date().toISOString(),fail:(status,message)=>{throw Object.assign(Error(message),{status})},audit(){},limit(){},operations:{access:()=>({allowed:true})},visibleCharacter:()=>({id:'char',image:'assets/test.jpg'}),community:{blocked:()=>state.blocked},origin:'https://am08.one',env:{DIGITAL_HUMAN_ENABLED:'true',DIGITAL_HUMAN_URL:'http://127.0.0.1:8796',DIGITAL_HUMAN_AUTH:'test-only'},fetchImpl:async(url,options)=>{
  const path=new URL(url).pathname;requests.push({path,body:options.body});
  if(path==='/api/live/status')return Response.json({active:state.active,speaking:false,live_id:'owned-room',transcripts:state.transcripts||[]});
  if(path==='/api/live/start'){if(state.waitStart)await state.waitStart;state.active=true;return Response.json({live_id:'owned-room',rtc:{provider:'trtc',channel_id:'room',token:'temporary'}})}
  if(path==='/api/live/stop'){if(state.failStop)return Response.json({}, {status:502});state.active=false;return Response.json({})}
  if(path==='/api/tts/preview'){if(state.waitSay)await state.waitSay;return new Response(Buffer.from('RIFF0000WAVEdata'))}
  if(path==='/api/call/transcribe')return Response.json({text:'Recognized speech'});
  return Response.json({accepted:true});
 }});
 t.after(()=>{api.close();db.close()});return {api,db,state,requests};
}
test('voice calls enforce consent, ownership and reviewed same-conversation speech without Vidu',async t=>{
 const {api,requests,state}=fixture(t);
 await assert.rejects(api.start({id:'a'},'cb',{consent:true}),e=>e.status===404);
 await assert.rejects(api.start({id:'a'},'ca',{}),e=>e.status===400);
 const c=await api.start({id:'a'},'ca',{consent:true});assert.equal(c.pricePerSecond,0);
 await assert.rejects(api.start({id:'a'},'ca',{consent:true}),e=>e.status===409);
 await assert.rejects(api.action({id:'b'},c.id,'status'),e=>e.status===404);
 for(const messageId of ['mb','user'])await assert.rejects(api.action({id:'a'},c.id,'speak',{messageId}),e=>e.status===404);
 state.blocked=true;await assert.rejects(api.action({id:'a'},c.id,'speak',{messageId:'ma'}),e=>e.status===404);state.blocked=false;
 assert.equal((await api.action({id:'a'},c.id,'speak',{messageId:'ma'})).mime,'audio/wav');
 assert.equal((await api.action({id:'a'},c.id,'transcribe',{audio:'YWJj',mime:'audio/webm'})).text,'Recognized speech');
 assert.equal((await api.action({id:'a'},c.id,'stop')).charged,0);
 await assert.rejects(api.action({id:'a'},c.id,'speak',{messageId:'ma'}),e=>e.status===409);
 assert.deepEqual(requests.map(r=>r.path),['/api/tts/preview','/api/call/transcribe']);
});
test('hangup or moderation during synthesis prevents delayed speech delivery',async t=>{
 const {api,state}=fixture(t);const c=await api.start({id:'a'},'ca',{consent:true});let release;state.waitSay=new Promise(r=>release=r);
 const pending=api.action({id:'a'},c.id,'speak',{messageId:'ma'});await new Promise(r=>setImmediate(r));
 await assert.rejects(api.action({id:'a'},c.id,'speak',{messageId:'ma'}),e=>e.status===409);
 await api.action({id:'a'},c.id,'stop');release();await assert.rejects(pending,e=>e.status===409);
 const next=await api.start({id:'a'},'ca',{consent:true});state.waitSay=new Promise(r=>release=r);const speech=api.action({id:'a'},next.id,'speak',{messageId:'ma'});await new Promise(r=>setImmediate(r));state.blocked=true;release();await assert.rejects(speech,e=>e.status===404);
});
test('abandoned voice sessions expire without renderer cleanup or credits',async t=>{
 const {api,db,requests}=fixture(t);const c=await api.start({id:'a'},'ca',{consent:true});db.prepare('UPDATE voice_calls SET heartbeat=? WHERE id=?').run('2000-01-01T00:00:00Z',c.id);api.maintenance();assert.equal(api.hasActive('a'),false);assert.equal(requests.length,0);
});
