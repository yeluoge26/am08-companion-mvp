import fs from 'node:fs';
import path from 'node:path';

export function loadCatalog(root,data){
 const privateFile=path.join(data,'cardland-public/site.json');
 const source=fs.existsSync(privateFile)?JSON.parse(fs.readFileSync(privateFile,'utf8')):JSON.parse(fs.readFileSync(path.join(root,'public/data.js'),'utf8').split('=').slice(1).join('=').trim().replace(/;$/,''));
 if(!Array.isArray(source.characters)||!Array.isArray(source.slides)||!Array.isArray(source.videos))throw Error('Invalid asset catalogue');
 const safe=p=>typeof p==='string'&&/^assets\/(cardland|demo)\/[A-Za-z0-9_.-]+$/.test(p);
 if(source.characters.some(c=>!safe(c.image)||c.video&&!safe(c.video)))throw Error('Unapproved catalogue media path');
 return {source,private:fs.existsSync(privateFile),personas:fs.existsSync(privateFile)?JSON.parse(fs.readFileSync(path.join(data,'cardland-public/personas.json'),'utf8')):{}};
}

// Preserve account/conversation IDs and messages; retire old source identities.
export function migrateCatalog(db,source,at,personas={}){
 db.exec('CREATE TABLE IF NOT EXISTS asset_migrations(id TEXT PRIMARY KEY,created TEXT NOT NULL)');
 const already=db.prepare("SELECT 1 FROM asset_migrations WHERE id='cardland-v1'").get();
 db.exec('BEGIN IMMEDIATE');
 try{
  const current=new Set(source.characters.map(c=>c.id));
  for(const c of already?[]:db.prepare('SELECT * FROM characters').all()){
   if(current.has(c.id))continue;
   if(!c.owner_id){
    db.prepare("UPDATE characters SET name='Retired character',description='Original character assets have been retired.',image='assets/demo/retired.svg',video=NULL,route=NULL,settings=? WHERE id=?").run(JSON.stringify({assetRetired:true,ageKnown:false}),c.id);
    db.prepare("INSERT INTO character_admin(character_id,status) VALUES(?,'archived') ON CONFLICT(character_id) DO UPDATE SET status='archived',greeting='',persona_fields='{}',tags='',seo_title='',seo_description='',version=version+1").run(c.id);
   }else if(!c.image.startsWith('assets/cardland/')){
    db.prepare("UPDATE characters SET image='assets/demo/retired.svg',video=NULL WHERE id=?").run(c.id);
   }
  }
  for(const c of source.characters){
   const p=personas[c.id];if(!p||db.prepare('SELECT 1 FROM character_admin WHERE character_id=?').get(c.id))continue;
   const settings=JSON.parse(db.prepare('SELECT settings FROM characters WHERE id=?').get(c.id).settings);settings.prompt=p.prompt;
   db.prepare('UPDATE characters SET settings=? WHERE id=?').run(JSON.stringify(settings),c.id);
   db.prepare("INSERT INTO character_admin(character_id,status,tags,persona_status,greeting,persona_fields) VALUES(?,'published',?,?,?,?)").run(c.id,c.tags||'',p.reviewStatus==='edited_sample'?'refined':'draft',p.greeting,JSON.stringify(p.fields));
  }
  db.prepare('INSERT OR IGNORE INTO asset_migrations VALUES(?,?)').run('cardland-v1',at);
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
}
