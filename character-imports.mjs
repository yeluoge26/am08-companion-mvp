import fs from 'node:fs';
import path from 'node:path';
export function createCharacterImports({db,data,fail,now,audit,text,transaction}){
 const root=path.join(data,'cardland-preview');
 db.exec(`CREATE TABLE IF NOT EXISTS character_import_reviews(source_id TEXT PRIMARY KEY,status TEXT NOT NULL,reason TEXT NOT NULL,version INTEGER NOT NULL,updated TEXT NOT NULL);`);
 const reviews=id=>db.prepare('SELECT * FROM character_import_reviews WHERE source_id=?').get(id)||{status:'draft',reason:'',version:0};
 function list(){let source=[];try{source=JSON.parse(fs.readFileSync(path.join(root,'preview.json'),'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}return source.map(c=>({...c,review:reviews(c.sourceId)}))}
 function media(id){if(!/^[A-Za-z0-9_-]{1,80}$/.test(id)||!list().some(c=>c.sourceId===id))fail(404,'Preview not found');const file=path.join(root,'media',id+'.img');if(!fs.existsSync(file))fail(404,'Portrait not found');return file}
 function review(actor,id,b){if(!list().some(c=>c.sourceId===id))fail(404,'Preview not found');if(!['approved_sample','needs_revision'].includes(b.status))fail(400,'Invalid sample decision');const reason=text(b.reason,500);return transaction(()=>{const old=reviews(id);if(old.version!==b.version)fail(409,'Sample review changed');db.prepare('INSERT INTO character_import_reviews VALUES(?,?,?,1,?) ON CONFLICT(source_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,version=character_import_reviews.version+1,updated=excluded.updated').run(id,b.status,reason,now());audit(actor,'character.sample-reviewed',id,{status:b.status,reason});return reviews(id)})}
 return {list,media,review};
}
