import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createCatalogPreparation} from '../catalog-preparation.mjs';

test('private catalog staging preserves human reviews and never publishes source flags',t=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'am08-preparation-'));
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE characters(id TEXT PRIMARY KEY)');
 t.after(()=>{db.close();assert.ok(path.resolve(data).startsWith(path.resolve(os.tmpdir())+path.sep+'am08-preparation-'));fs.rmSync(data,{recursive:true,force:true})});
 fs.mkdirSync(path.join(data,'cardland-preparation'));
 fs.mkdirSync(path.join(data,'cardland-library/media'),{recursive:true});fs.writeFileSync(path.join(data,'cardland-library/media/portrait.png'),'fixture');fs.writeFileSync(path.join(data,'outside.png'),'private');
 const file=path.join(data,'cardland-preparation/index.json');
 fs.writeFileSync(file,JSON.stringify([{sourceId:'test-1',name:'Pending role',sourceR18:true,metadataState:'directory_only',promptState:'missing',publishedCharacterId:null,media:[{path:'media/portrait.png'},{path:'../outside.png'},{path:'media/untrusted.svg'}]}]));
 const deps={db,data,fail:(status,message)=>{throw Object.assign(Error(message),{status})},text:x=>{if(!x?.trim())throw Error('Note required');return x},now:()=>new Date().toISOString(),audit(){},transaction:f=>f()};
 let api=createCatalogPreparation(deps);const url=new URL('http://local/?q=Pending');
 const row=api.list(url).rows[0];assert.equal(row.review.status,'pending_review');assert.equal(row.sourceR18,true);
 assert.throws(()=>api.review('staff','test-1',{status:'published',note:'test',version:1}),e=>e.status===400);
 api.review('staff','test-1',{status:'needs_materials',note:'No independent evidence yet',version:1});
 api=createCatalogPreparation(deps);assert.equal(api.list(url).rows[0].review.status,'needs_materials');
 assert.throws(()=>api.review('staff','test-1',{status:'ready_for_editor',note:'stale',version:1}),e=>e.status===409);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM characters').get().n,0);
 const before=api.list(url).rows[0];api.review('staff','test-1',{status:'ready_for_editor',note:'Review completed',version:before.review.version});
 const changed=JSON.parse(fs.readFileSync(file,'utf8'));changed[0].promptState='draft';fs.writeFileSync(file,JSON.stringify(changed));const refreshed=api.list(url).rows[0];assert.equal(refreshed.promptState,'draft');assert.equal(refreshed.review.status,'pending_review');assert.equal(refreshed.review.note,'Review completed');
 assert.equal(fs.readFileSync(api.media('test-1',0),'utf8'),'fixture');assert.throws(()=>api.media('test-1',1),e=>e.status===404);assert.throws(()=>api.media('test-1',2),e=>e.status===404);
});
