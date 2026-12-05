import fs from 'node:fs';
import path from 'node:path';

// Private preparation is separate from the public characters table.
export function createCatalogPreparation({db,data,fail,text,now,audit,transaction}){
 db.exec(`CREATE TABLE IF NOT EXISTS catalog_preparation(source_id TEXT PRIMARY KEY,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending_review',note TEXT NOT NULL DEFAULT '',version INTEGER NOT NULL DEFAULT 1,updated TEXT NOT NULL);`);
 const file=path.join(data,'cardland-preparation','index.json');
 let loadedStamp='';
 function reload(){if(!fs.existsSync(file))return;const stat=fs.statSync(file),stamp=stat.mtimeMs+':'+stat.size;if(stamp===loadedStamp)return;
  const entries=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!Array.isArray(entries)||entries.length>100000)throw Error('Invalid preparation manifest');
  transaction(()=>{for(const row of entries){if(!/^[A-Za-z0-9_-]{1,80}$/.test(row.sourceId)||typeof row.name!=='string')throw Error('Invalid preparation record');db.prepare("INSERT INTO catalog_preparation(source_id,payload,updated) VALUES(?,?,?) ON CONFLICT(source_id) DO UPDATE SET payload=excluded.payload,version=catalog_preparation.version+1,status=CASE WHEN catalog_preparation.status='ready_for_editor' THEN 'pending_review' ELSE catalog_preparation.status END,updated=excluded.updated WHERE catalog_preparation.payload<>excluded.payload").run(row.sourceId,JSON.stringify(row),now())}});loadedStamp=stamp;
 }
 reload();
 const unpack=r=>({...JSON.parse(r.payload),review:{status:r.status,note:r.note,version:r.version,updated:r.updated}});
 function list(url){reload();const page=Math.max(1,Math.min(10000,Number(url.searchParams.get('page'))||1)),q=(url.searchParams.get('q')||'').slice(0,120),status=url.searchParams.get('status')||'';
  if(url.searchParams.get('export')==='evidence')return {entries:db.prepare('SELECT * FROM catalog_preparation ORDER BY source_id').all().map(unpack).map(c=>({sourceId:c.sourceId,name:c.name,published:!!c.publishedCharacterId,sourceR18:c.sourceR18,contentReview:c.contentReview,portraitReview:c.portraitReview,mediaPending:c.mediaPending,review:c.review}))};
  const scopes={content:"json_extract(payload,'$.metadataState')='directory_only'",portrait:"json_extract(payload,'$.metadataState')='archived' AND json_extract(payload,'$.publishedCharacterId') IS NULL AND NOT EXISTS(SELECT 1 FROM json_each(json_extract(payload,'$.media')) m WHERE json_extract(m.value,'$.field')='avatar_url')",published:"json_extract(payload,'$.publishedCharacterId') IS NOT NULL"};
  const where="WHERE (?='' OR status=?) AND (source_id LIKE ? OR json_extract(payload,'$.name') LIKE ?) AND ("+(scopes[url.searchParams.get('scope')]||'1=1')+")",args=[status,status,'%'+q+'%','%'+q+'%'];
  const total=db.prepare('SELECT COUNT(*) n FROM catalog_preparation '+where).get(...args).n;
  const rows=db.prepare('SELECT * FROM catalog_preparation '+where+' ORDER BY source_id LIMIT 20 OFFSET ?').all(...args,(page-1)*20).map(unpack);
  const counts=db.prepare("SELECT COUNT(*) total,SUM(json_extract(payload,'$.metadataState')='archived') archived,SUM(json_extract(payload,'$.promptState')='draft') drafts,SUM(json_extract(payload,'$.publishedCharacterId') IS NOT NULL) published FROM catalog_preparation").get();
  return {rows,total,page,pages:Math.max(1,Math.ceil(total/20)),counts};
 }
 function review(actor,id,b){reload();const old=db.prepare('SELECT * FROM catalog_preparation WHERE source_id=?').get(id);if(!old)fail(404,'Preparation record not found');if(!['pending_review','needs_materials','ready_for_editor'].includes(b.status))fail(400,'Invalid preparation status');const note=text(b.note,1000);return transaction(()=>{const result=db.prepare('UPDATE catalog_preparation SET status=?,note=?,version=version+1,updated=? WHERE source_id=? AND version=?').run(b.status,note,now(),id,b.version);if(!result.changes)fail(409,'Preparation record changed');audit(actor,'catalog.preparation-reviewed',id,{status:b.status,note});return unpack(db.prepare('SELECT * FROM catalog_preparation WHERE source_id=?').get(id))})}
 function media(id,index){reload();const row=db.prepare('SELECT payload FROM catalog_preparation WHERE source_id=?').get(id);if(!row||!Number.isSafeInteger(index)||index<0)fail(404,'Media not found');const item=JSON.parse(row.payload).media?.[index];if(!item?.path||!['.png','.jpg','.jpeg','.webp','.mp4','.webm','.mp3','.wav','.ogg','.m4a'].includes(path.extname(item.path).toLowerCase()))fail(404,'Media not found');let root,file;try{root=fs.realpathSync(path.join(data,'cardland-library','media'));file=fs.realpathSync(path.join(data,'cardland-library',item.path))}catch{fail(404,'Media not found')}if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile())fail(404,'Media not found');return file}
 return {list,review,media};
}
