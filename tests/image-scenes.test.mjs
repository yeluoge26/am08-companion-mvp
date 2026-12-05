import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createImageScenes} from '../image-scenes.mjs';

test('scene drafts isolate members, characters and guests, mask removals, and never charge chat quota',async()=>{
 const db=new DatabaseSync(':memory:');db.exec(`CREATE TABLE conversations(id TEXT,user_id TEXT,character_id TEXT,updated TEXT);
 INSERT INTO conversations VALUES('a','u','c','2'),('other-user','v','c','3'),('other-role','u','d','4');
 CREATE TABLE messages(id TEXT,conversation_id TEXT,role TEXT,content TEXT);
 INSERT INTO messages VALUES('1','a','user','We are at a rainy library'),('2','a','assistant','A book by the window'),('3','other-user','user','OTHER USER SECRET'),('4','other-role','user','OTHER ROLE SECRET'),('removed','a','user','REMOVED SECRET');
 CREATE TABLE guest_messages(id TEXT,guest_id TEXT,character_id TEXT,role TEXT,content TEXT);
 INSERT INTO guest_messages VALUES('g1','g','c','user','Guest at a garden'),('g2','other','c','user','OTHER GUEST SECRET'),('g3','g','d','user','OTHER ROLE SECRET');
 CREATE TABLE ledger(delta INTEGER);CREATE TABLE guest_sessions(id TEXT,used INTEGER);INSERT INTO guest_sessions VALUES('g',2);`);
 const fail=(status,message)=>{throw Object.assign(Error(message),{status})};let input,hidden=false,blocked=false,calls=0;
 const api=createImageScenes({db,fail,visibleCharacter:id=>{if(hidden)fail(404,'Hidden');return {id,name:'Library keeper',description:'Loves old books'}},mask:m=>m.id==='removed'?{...m,content:'[removed]',moderated:true}:m,personaPrompt:()=> 'Quiet, precise speech',generate:async c=>{input=c;calls++;return {title:'Library',prompt:'Rain and books'}},config:()=>({}),safety:{evaluate:()=>({rules:blocked?[{}]:[]})},limit:()=>{}});
 const result=await api.compose({uid:'u',characterId:'c'});assert.equal(result.contextMessages,2);assert.equal(result.conversationId,'a');assert.equal(result.charged,0);assert.equal(result.providerAvailable,false);assert.match(JSON.stringify(input),/rainy library/);assert.doesNotMatch(JSON.stringify(input),/SECRET/);
 await assert.rejects(api.compose({uid:'u',characterId:'c',conversationId:'other-user'}),e=>e.status===404);
 await assert.rejects(api.compose({uid:'u',characterId:'c',conversationId:'other-role'}),e=>e.status===404);
 const guest=await api.compose({guestId:'g',characterId:'c'});assert.equal(guest.contextMessages,1);assert.match(JSON.stringify(input),/Guest at a garden/);assert.doesNotMatch(JSON.stringify(input),/SECRET/);
 await assert.rejects(api.compose({guestId:'g',characterId:'c',conversationId:'a'}),e=>e.status===400);
 const before=calls;blocked=true;await assert.rejects(api.compose({uid:'u',characterId:'c'}),e=>e.status===422);assert.equal(calls,before);blocked=false;hidden=true;await assert.rejects(api.compose({uid:'u',characterId:'c'}),e=>e.status===404);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM ledger').get().n,0);assert.equal(db.prepare('SELECT used FROM guest_sessions').get().used,2);db.close();
});
