import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {edgePurge} from '../edge-purge.mjs';

test('only committed removals purge both public thumbnail sizes, retry after rejection',async t=>{
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 const image='assets/cardland/'+'a'.repeat(64)+'.png';
 db.exec("CREATE TABLE characters(id,owner_id,image,settings);CREATE TABLE character_admin(character_id,status);CREATE TABLE character_ratings(character_id,rating);CREATE TABLE restricted_assets(path);CREATE TABLE reports(id,target_type,target_id);CREATE TABLE moderation_decisions(report_id,active,action);");
 db.prepare("INSERT INTO characters VALUES('cl-1',null,?,'{}')").run(image);
 const requests=[];
 const opts={zone:'1'.repeat(32),token:'test',origin:'https://am08.one',send:async(url,config)=>{
  assert.ok(url.endsWith('/purge_cache'));
  requests.push(JSON.parse(config.body));
  return {ok:requests.length>1,json:async()=>({success:true})};
 }};
 const worker=edgePurge(db,opts);
 assert.equal(worker.enabled,true);
 db.exec("BEGIN; DELETE FROM characters; ROLLBACK;");
 await worker.flush();assert.equal(requests.length,0);
 db.exec("INSERT INTO character_admin VALUES('cl-1','published');UPDATE character_admin SET status='draft';");
 await worker.flush();
 const url='https://am08.one/square-thumb/cl-1/'+image.split('/').pop();
 assert.deepEqual(requests,[{files:[url+'.webp',url+'.small.webp']}]);
 const count=()=>db.prepare('SELECT count(*) n FROM edge_invalidations').get().n;
 assert.equal(count(),1);
 await edgePurge(db,opts).flush();assert.equal(count(),0);
 db.exec("INSERT INTO character_ratings VALUES('cl-1','adult');INSERT INTO reports VALUES(1,'character','cl-1');INSERT INTO moderation_decisions VALUES(1,1,'hide');");
 db.prepare('INSERT INTO restricted_assets VALUES(?)').run('/'+image);
 db.exec("DELETE FROM characters");
 assert.equal(count(),4);
 await edgePurge(db,{...opts,token:''}).flush();assert.equal(count(),4);
 await edgePurge(db,opts).flush();
 assert.equal(count(),0);assert.deepEqual(requests[2],requests[0]);
});
