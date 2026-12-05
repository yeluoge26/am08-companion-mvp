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
 const file=path.join(data,'cardland-preparation/index.json');
 fs.writeFileSync(file,JSON.stringify([{sourceId:'test-1',name:'Pending role',sourceR18:true,metadataState:'directory_only',promptState:'missing',publishedCharacterId:null}]));
 const deps={db,data,fail:(status,message)=>{throw Object.assign(Error(message),{status})},text:x=>{if(!x?.trim())throw Error('Note required');return x},now:()=>new Date().toISOString(),audit(){},transaction:f=>f()};
 let api=createCatalogPreparation(deps);const url=new URL('http://local/?q=Pending');
 const row=api.list(url).rows[0];assert.equal(row.review.status,'pending_review');assert.equal(row.sourceR18,true);
 assert.throws(()=>api.review('staff','test-1',{status:'published',note:'test',version:1}),e=>e.status===400);
 api.review('staff','test-1',{status:'needs_materials',note:'No independent evidence yet',version:1});
 api=createCatalogPreparation(deps);assert.equal(api.list(url).rows[0].review.status,'needs_materials');
 assert.throws(()=>api.review('staff','test-1',{status:'ready_for_editor',note:'stale',version:1}),e=>e.status===409);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM characters').get().n,0);
});
