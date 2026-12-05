import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {migrateCatalog} from '../catalog-source.mjs';

test('asset migration retires old official media, preserves private history and operator edits',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE characters(id TEXT PRIMARY KEY,owner_id TEXT,name TEXT,description TEXT,image TEXT,video TEXT,route TEXT,settings TEXT);
 CREATE TABLE character_admin(character_id TEXT PRIMARY KEY,status TEXT,tags TEXT DEFAULT '',seo_title TEXT DEFAULT '',seo_description TEXT DEFAULT '',version INTEGER DEFAULT 1,greeting TEXT DEFAULT '',persona_fields TEXT DEFAULT '{}',persona_status TEXT DEFAULT 'draft');
 CREATE TABLE messages(id TEXT,content TEXT);INSERT INTO messages VALUES('m','Private conversation to preserve');
 INSERT INTO characters VALUES('old',NULL,'Old source','Old description','assets/old.jpg','assets/old.mp4',NULL,'{"prompt":"Old persona"}'),('own','u','My character','My writing','assets/old.jpg',NULL,NULL,'{}'),('new',NULL,'New source','New summary','assets/cardland/new.jpg',NULL,NULL,'{}');`);
 const source={characters:[{id:'new',tags:'source tags'}]},personas={new:{prompt:'Distinct source-grounded prompt',greeting:'Unique greeting',fields:{speech:'Short concrete sentences'},reviewStatus:'generated_draft'}};
 migrateCatalog(db,source,'2026-12-05',personas);
 assert.equal(db.prepare("SELECT status FROM character_admin WHERE character_id='old'").get().status,'archived');
 assert.equal(db.prepare("SELECT image FROM characters WHERE id='old'").get().image,'assets/demo/retired.svg');
 assert.equal(db.prepare("SELECT description FROM characters WHERE id='own'").get().description,'My writing');
 assert.equal(db.prepare('SELECT content FROM messages').get().content,'Private conversation to preserve');
 assert.equal(JSON.parse(db.prepare("SELECT settings FROM characters WHERE id='new'").get().settings).prompt,personas.new.prompt);
 db.prepare("UPDATE character_admin SET greeting='Operator revised greeting' WHERE character_id='new'").run();
 migrateCatalog(db,source,'2026-12-06',personas);
 assert.equal(db.prepare("SELECT greeting FROM character_admin WHERE character_id='new'").get().greeting,'Operator revised greeting');
 db.close();
});
