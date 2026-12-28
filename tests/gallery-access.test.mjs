import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createAgeAccess} from '../age-access.mjs';
test('adult classification also protects gallery images and greeting audio',()=>{
 const db=new DatabaseSync(':memory:');db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY);INSERT INTO users VALUES('u');CREATE TABLE characters(id TEXT PRIMARY KEY,owner_id TEXT,image TEXT,video TEXT,settings TEXT);`);
 db.prepare('INSERT INTO characters VALUES(?,NULL,?,?,?)').run('c','assets/cardland/main.jpg','assets/cardland/clip.mp4',JSON.stringify({gallery:['assets/cardland/extra.webp'],greetingAudio:'assets/cardland/hello.mp3'}));
 const access=createAgeAccess({db,transaction:f=>f(),fail:(status,message)=>{throw Object.assign(Error(message),{status})},now:()=> '2026-12-05T00:00:00Z',audit(){},text:v=>String(v)});
 assert.equal(access.restrictedPaths().has('/assets/cardland/main.jpg'),false);
 access.classify('admin','c',{rating:'adult',version:0,reason:'test',evidence:{kind:'image',reference:'fixture/main.jpg#review',description:'Synthetic fixture evidence',confirmedExplicit:true}});
 const snapshot=access.restrictedPaths();
 assert.equal(snapshot.has('/assets/cardland/other.jpg'),false);
 for(const p of ['main.jpg','clip.mp4','extra.webp','hello.mp3'])assert.ok(snapshot.has('/assets/cardland/'+p));
 for(const p of ['main.jpg','clip.mp4','extra.webp','hello.mp3'])assert.equal(access.assetRestricted('/assets/cardland/'+p),true);
 for(const kind of ['gallery-0','greeting'])assert.throws(()=>access.media('c',kind,'u'),e=>e.status===404);
 db.prepare("INSERT INTO age_access(user_id,birth_date,status,enabled,verified_birth_date,expires,updated) VALUES('u','1990-01-01','approved',1,'1990-01-01','2027-01-01','2026-12-05')").run();
 assert.equal(access.media('c','gallery-0','u'),'/assets/cardland/extra.webp');assert.equal(access.media('c','greeting','u'),'/assets/cardland/hello.mp3');
 assert.throws(()=>access.media('c','gallery-99','u'),e=>e.status===404);db.close();
});
