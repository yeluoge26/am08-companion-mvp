import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {createTokenEconomy} from '../token-economy.mjs';
import {createCallPool} from '../call-pool.mjs';
function fixture(t){
 const db=new DatabaseSync(':memory:');db.exec(`PRAGMA foreign_keys=ON;CREATE TABLE users(id TEXT PRIMARY KEY);INSERT INTO users VALUES('a'),('b'),('c');CREATE TABLE conversations(id TEXT PRIMARY KEY,user_id TEXT,character_id TEXT);INSERT INTO conversations VALUES('ca','a','char'),('cb','b','char'),('cc','c','char');CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,role TEXT,content TEXT);CREATE TABLE chat_runs(assistant_id TEXT,status TEXT);CREATE TABLE ledger(id TEXT PRIMARY KEY,user_id TEXT,delta INTEGER,reason TEXT,external_key TEXT UNIQUE,created TEXT);INSERT INTO ledger SELECT id,id,1000,'seed',id,'2026-01-01' FROM users;`);
 const fail=(status,message)=>{throw Object.assign(Error(message),{status})},now=()=>new Date().toISOString(),transaction=f=>{db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}},audit=()=>{};
 const economy=createTokenEconomy({db,transaction,fail,id:randomUUID,now,audit});economy.saveRule({action:'call_second',cost:2,active:true,version:1,reason:'test'},'admin');
 const state=[{active:false},{active:false}],revoked=new Set();
 const deps={db,transaction,fail,id:randomUUID,now,audit,economy,text:(v)=>{if(typeof v!=='string'||!v.trim())fail(400,'Required');return v},limit(){},operations:{access:()=>({allowed:true})},community:{blocked:()=>false},visibleCharacter:(cid,user)=>{if(revoked.has(user.id))fail(404,'Content hidden');return {id:cid,image:'assets/test.jpg'}},origin:'https://am08.one',env:{DIGITAL_HUMAN_NODES:JSON.stringify([{url:'https://n0.example',auth:'test'},{url:'https://n1.example',auth:'test'}])},fetchImpl:async(url,options)=>{const u=new URL(url),n=Number(u.hostname[1]),s=state[n];if(u.pathname==='/api/live/status')return Response.json({active:s.active,live_id:'room'+n});if(u.pathname==='/api/live/start'){if(s.wait)await s.wait;s.active=true;return Response.json({live_id:'room'+n,avatar_binding:{image_uri:JSON.parse(options.body).image_uri,provider:'vidu'},rtc:{provider:'trtc',channel_id:'room'+n,token:'temporary-'+n}})}if(u.pathname==='/api/live/stop'){s.active=false;return Response.json({})}return Response.json({text:'hello'})}};
 let pool=createCallPool(deps);
 pool.saveConfig('admin',{...pool.config(),enabled:true,estimatedUsdPerMinute:1,dailyBudgetUsd:100,reason:'test costs only'});
 const start=u=>pool.start({id:u},'c'+u,{consent:true,acceptPrice:2,maxSeconds:30,requestKey:randomUUID()});
 async function active(u,id){for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,2));const s=await pool.action({id:u},id,'status');if(s.status==='active')return s}throw Error('Call did not connect')}
 t.after(()=>{pool.close();db.close()});return {get pool(){return pool},db,economy,state,start,active,revoked,restart(){pool.close();pool=createCallPool(deps);return pool}};
}
test('two isolated rooms, third waits; cancellation refunds the reservation',async t=>{
 const {pool,start,active,economy,state}=fixture(t);const a=await start('a');const ar=await active('a',a.id),b=await start('b'),br=await active('b',b.id);
 assert.notEqual(ar.rtc.channel_id,br.rtc.channel_id);assert.deepEqual(state.map(s=>s.active),[true,true]);
 const c=await start('c');assert.equal(c.status,'queued');assert.equal(economy.balance('c').held,60);
 await assert.rejects(pool.action({id:'b'},a.id,'stop'),e=>e.status===404);
 await pool.action({id:'c'},c.id,'stop');assert.equal(economy.balance('c').balance,1000);assert.equal(economy.balance('c').held,0);
 await pool.action({id:'a'},a.id,'stop');assert.deepEqual(state.map(s=>s.active),[false,true]);
 await pool.action({id:'b'},b.id,'stop');
});
test('charge exactly 2 credits per complete connected second, never queue/startup time',async t=>{
 const {pool,start,active,economy,db}=fixture(t);const a=await start('a');await active('a',a.id);assert.equal(economy.balance('a').balance,1000);
 await pool.action({id:'a'},a.id,'ready');db.prepare('UPDATE call_requests SET ready_at=? WHERE id=?').run(new Date(Date.now()-5500).toISOString(),a.id);
 const end=await pool.action({id:'a'},a.id,'stop');assert.equal(end.charged,10);await pool.action({id:'a'},a.id,'stop');assert.equal(economy.balance('a').balance,990);assert.equal(economy.balance('a').held,0);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM ledger WHERE external_key LIKE 'hold:%'").get().n,1);
});
test('revocation shuts down only the affected room and releases unconsumed credits',async t=>{
 const {pool,start,active,economy,revoked,state}=fixture(t);const a=await start('a');await active('a',a.id);revoked.add('a');await assert.rejects(pool.action({id:'a'},a.id,'status'),e=>e.status===404);assert.equal(economy.balance('a').held,0);assert.equal(state[0].active,false);
});
test('cancel during startup retains the slot until late renderer startup is cleaned',async t=>{
 const {pool,start,economy,state,db}=fixture(t);let release;state[0].wait=new Promise(r=>release=r);const a=await start('a');await new Promise(r=>setImmediate(r));assert.equal((await pool.action({id:'a'},a.id,'stop')).status,'ending');assert.equal(economy.balance('a').held,60);release();for(let i=0;i<40;i++){await new Promise(r=>setTimeout(r,2));if(db.prepare('SELECT status FROM call_requests WHERE id=?').get(a.id).status==='ended')break}assert.equal(state[0].active,false);assert.equal(economy.balance('a').held,0);
});


test('restart closes persisted rooms and bills only to the last confirmed heartbeat',async t=>{
 const f=fixture(t);const a=await f.start('a');await f.active('a',a.id);await f.pool.action({id:'a'},a.id,'ready');
 f.db.prepare('UPDATE call_requests SET ready_at=?,last_seen=? WHERE id=?').run(new Date(Date.now()-25000).toISOString(),new Date(Date.now()-20000).toISOString(),a.id);
 const pool=f.restart();await pool.maintenance();assert.equal(f.state[0].active,false);assert.equal(f.economy.balance('a').held,0);assert.equal(f.economy.balance('a').balance,990);await pool.maintenance();assert.equal(f.economy.balance('a').balance,990);
});

test('restart retries persisted settlement without a second ledger debit',async t=>{
 const f=fixture(t);const a=await f.start('a');await f.active('a',a.id);
 const h=f.db.prepare('SELECT hold_id FROM call_requests WHERE id=?').get(a.id).hold_id;f.economy.settle(h,8);f.state[0].active=false;
 f.db.prepare("UPDATE call_requests SET status='ending',charged=8,finished=?,reason='hangup' WHERE id=?").run(new Date().toISOString(),a.id);
 await f.restart().maintenance();assert.equal(f.economy.balance('a').balance,992);assert.equal(f.db.prepare('SELECT status FROM call_requests WHERE id=?').get(a.id).status,'ended');
});

test('unknown supplier cost cannot enable service; budget and monthly limits reject before renderer work',async t=>{
 const f=fixture(t);assert.throws(()=>f.pool.saveConfig('admin',{...f.pool.config(),estimatedUsdPerMinute:null,reason:'test'}),e=>e.status===400);
 f.pool.saveConfig('admin',{...f.pool.config(),dailyBudgetUsd:0.01,reason:'test'});await assert.rejects(f.start('a'),e=>e.status===429);assert.equal(f.economy.balance('a').held,0);
 f.pool.saveConfig('admin',{...f.pool.config(),dailyBudgetUsd:100,reason:'test'});f.economy.saveSettings('a',{monthly_token_limit:10,version:1});await assert.rejects(f.start('a'),e=>e.status===409);assert.deepEqual(f.state.map(s=>s.active),[false,false]);
});

test('queued user advances when one room ends without sharing RTC credentials',async t=>{
 const f=fixture(t);const a=await f.start('a');await f.active('a',a.id);const b=await f.start('b');await f.active('b',b.id);const c=await f.start('c');assert.equal(c.status,'queued');
 await f.pool.action({id:'a'},a.id,'stop');await f.pool.maintenance();await f.active('c',c.id);assert.deepEqual(f.state.map(s=>s.active),[true,true]);
});


test('queue and heartbeat timeouts release credits or stop at last heartbeat',async t=>{
 const f=fixture(t);const a=await f.start('a');await f.active('a',a.id);const b=await f.start('b');await f.active('b',b.id);const c=await f.start('c');
 f.db.prepare('UPDATE call_requests SET created=? WHERE id=?').run(new Date(Date.now()-61000).toISOString(),c.id);await f.pool.maintenance();assert.equal(f.economy.balance('c').held,0);assert.equal(f.economy.balance('c').balance,1000);
 await f.pool.action({id:'a'},a.id,'ready');f.db.prepare('UPDATE call_requests SET ready_at=?,last_seen=? WHERE id=?').run(new Date(Date.now()-22000).toISOString(),new Date(Date.now()-17000).toISOString(),a.id);await f.pool.maintenance();assert.equal(f.economy.balance('a').balance,990);assert.equal(f.state[0].active,false);
});


test('media-ready timestamp is stable for billing display and cannot be read by another user',async t=>{
 const f=fixture(t);const a=await f.start('a');await f.active('a',a.id);
 const ready=await f.pool.action({id:'a'},a.id,'ready');assert.ok(ready.readyAt);assert.equal(ready.readyAt,f.db.prepare('SELECT ready_at FROM call_requests WHERE id=?').get(a.id).ready_at);
 assert.equal((await f.pool.action({id:'a'},a.id,'ready')).readyAt,ready.readyAt);
 await assert.rejects(f.pool.action({id:'b'},a.id,'status'),e=>e.status===404);
 await f.pool.action({id:'a'},a.id,'stop');
});
