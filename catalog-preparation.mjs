import fs from 'node:fs';
import path from 'node:path';

// Private preparation is separate from the public characters table.
export function createCatalogPreparation({db,data,fail,text,now,audit,transaction}){
 db.exec(`CREATE TABLE IF NOT EXISTS catalog_preparation(source_id TEXT PRIMARY KEY,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending_review',note TEXT NOT NULL DEFAULT '',version INTEGER NOT NULL DEFAULT 1,updated TEXT NOT NULL);`);
 const file=path.join(data,'cardland-preparation','index.json');
 if(fs.existsSync(file)){
  const entries=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!Array.isArray(entries)||entries.length>100000)throw Error('Invalid preparation manifest');
  transaction(()=>{for(const row of entries){if(!/^[A-Za-z0-9_-]{1,80}$/.test(row.sourceId)||typeof row.name!=='string')throw Error('Invalid preparation record');db.prepare("INSERT INTO catalog_preparation(source_id,payload,updated) VALUES(?,?,?) ON CONFLICT(source_id) DO UPDATE SET payload=excluded.payload").run(row.sourceId,JSON.stringify(row),now())}});
 }
 const unpack=r=>({...JSON.parse(r.payload),review:{status:r.status,note:r.note,version:r.version,updated:r.updated}});
 function list(url){const page=Math.max(1,Math.min(10000,Number(url.searchParams.get('page'))||1)),q=(url.searchParams.get('q')||'').slice(0,120),status=url.searchParams.get('status')||'';
  const where="WHERE (?='' OR status=?) AND (source_id LIKE ? OR json_extract(payload,'$.name') LIKE ?)",args=[status,status,'%'+q+'%','%'+q+'%'];
  const total=db.prepare('SELECT COUNT(*) n FROM catalog_preparation '+where).get(...args).n;
  const rows=db.prepare('SELECT * FROM catalog_preparation '+where+' ORDER BY source_id LIMIT 20 OFFSET ?').all(...args,(page-1)*20).map(unpack);
  const counts=db.prepare("SELECT COUNT(*) total,SUM(json_extract(payload,'$.metadataState')='archived') archived,SUM(json_extract(payload,'$.promptState')='draft') drafts,SUM(json_extract(payload,'$.publishedCharacterId') IS NOT NULL) published FROM catalog_preparation").get();
  return {rows,total,page,pages:Math.max(1,Math.ceil(total/20)),counts};
 }
 function review(actor,id,b){const old=db.prepare('SELECT * FROM catalog_preparation WHERE source_id=?').get(id);if(!old)fail(404,'Preparation record not found');if(!['pending_review','needs_materials','ready_for_editor'].includes(b.status))fail(400,'Invalid preparation status');const note=text(b.note,1000);return transaction(()=>{const result=db.prepare('UPDATE catalog_preparation SET status=?,note=?,version=version+1,updated=? WHERE source_id=? AND version=?').run(b.status,note,now(),id,b.version);if(!result.changes)fail(409,'Preparation record changed');audit(actor,'catalog.preparation-reviewed',id,{status:b.status,note});return unpack(db.prepare('SELECT * FROM catalog_preparation WHERE source_id=?').get(id))})}
 return {list,review};
}
